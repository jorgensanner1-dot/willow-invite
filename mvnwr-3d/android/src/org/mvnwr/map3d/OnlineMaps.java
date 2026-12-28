package org.mvnwr.map3d;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.SystemClock;
import android.util.Log;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import java.util.Calendar;
import java.util.Collections;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.Semaphore;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

/**
 * Maps from the internet, only while the person has switched them on. This is the only class of the app that uses the network:
 * the page itself has none (see WebSettings.setBlockNetworkLoads in MainActivity). The page asks for /online/..., and here an
 * address of one of the few servers below is made from numbers and short names that are checked first. So nothing but the place of
 * a map square can leave the phone; no photo, no note and no route.
 *
 * Squares that were loaded stay in the cache folder of the app, so that they can be seen again without a connection. Outdoors the
 * signal is often weak: the phone counts as connected, but nothing arrives. So a stored square never waits for the network, no
 * question lasts longer than PATIENCE, and a server that gave no answer is left alone for a moment.
 */
final class OnlineMaps {

    private static final String AGENT = "AndroidMapApp/1.4"; // nothing about the person or the place

    // The servers. Everything behind these names is a number, or a name that fits LAYER.
    private static final String TOPO = "https://%s.tile.opentopomap.org/%d/%d/%d.png";
    private static final String USGS = "https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/%d/%d/%d";
    private static final String PHOTO = "https://imageserver.gisdata.mn.gov/cgi-bin/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&STYLES="
            + "&CRS=EPSG:26915&FORMAT=image/jpeg&LAYERS=%s&WIDTH=%d&HEIGHT=%d&BBOX=%.2f,%.2f,%.2f,%.2f";
    private static final String MICROSOFT = "https://atlas.microsoft.com/map/tile?api-version=2024-04-01&tilesetId=microsoft.imagery&zoom=%d&x=%d&y=%d&tileSize=%d";
    private static final String MICROSOFT_CREDIT = "https://atlas.microsoft.com/map/attribution?api-version=2024-04-01&tilesetId=microsoft.imagery&zoom=%d&bounds=%.4f,%.4f,%.4f,%.4f";

    private static final Pattern LAYER = Pattern.compile("[a-z][a-z0-9_]{2,11}");
    private static final Pattern KEY = Pattern.compile("[A-Za-z0-9_-]{30,120}");
    private static final Pattern NUMBER = Pattern.compile("[0-9-]{1,30}");

    /** Azure Maps gives 1,000 imagery transactions a month for nothing, and 15 squares are one transaction. The app stops before that. */
    static final int MICROSOFT_MONTH = 14_000;

    private static final long DAY = 24 * 3600_000L;
    private static final long ROOM = 400L << 20; // bytes in the cache folder
    private static final int AT_ONCE = 12; // questions to all servers together
    private static final int PATIENCE = 20; // seconds for one question, from the start to the last byte

    private final Context context;
    private final SharedPreferences kept;
    private final File folder;
    private long used = -1; // bytes in the folder, -1 before it was measured

    private final Semaphore places = new Semaphore(AT_ONCE, true);
    private final Map<String, HttpURLConnection> running = new ConcurrentHashMap<>(); // the page's number for a question, and its connection
    private final Set<String> stopped = ConcurrentHashMap.newKeySet(); // numbers of questions that the page gave up before they had begun
    private final Map<String, Integer> failed = new ConcurrentHashMap<>(); // questions in a row to which a server has given no answer
    private final Map<String, Long> quiet = new ConcurrentHashMap<>(); // until when a server is left alone, because it gave none
    private final ScheduledExecutorService clock = Executors.newSingleThreadScheduledExecutor(OnlineMaps::helper);
    private final ThreadPoolExecutor renewal = new ThreadPoolExecutor(1, 1, 30, TimeUnit.SECONDS, new ArrayBlockingQueue<>(60),
            OnlineMaps::helper, new ThreadPoolExecutor.DiscardPolicy());

    OnlineMaps(Context context) {
        this.context = context;
        kept = context.getSharedPreferences("online", Context.MODE_PRIVATE);
        folder = new File(context.getCacheDir(), "online");
        renewal.allowCoreThreadTimeOut(true);
    }

    private static Thread helper(Runnable work) {
        Thread t = new Thread(work, "online maps");
        t.setDaemon(true);
        return t;
    }

    boolean allowed() {
        return kept.getBoolean("on", false);
    }

    void allow(boolean on) {
        kept.edit().putBoolean("on", on).apply();
        quiet.clear();
        failed.clear();
        if (!on) for (String n : running.keySet()) stop(n);
    }

    /** The map has moved on: this square is not needed any more. */
    private void stop(String number) {
        HttpURLConnection c = running.remove(number);
        if (c != null) {
            c.disconnect(); // the thread that waits for it gets an exception
        } else if (NUMBER.matcher(number).matches()) {
            if (stopped.size() > 500) stopped.clear();
            stopped.add(number);
        }
    }

    /** The person's own key for Microsoft's maps; an empty text removes it. True when it can be a key. */
    boolean setKey(String key) {
        String k = key.trim();
        if (k.isEmpty()) {
            kept.edit().remove("key").apply();
            return true;
        }
        if (!KEY.matcher(k).matches()) return false;
        kept.edit().putString("key", k).apply();
        return true;
    }

    /** What the page needs to know: is the switch on, is there a connection, is there a key, how many of Microsoft's squares this month, bytes in the cache folder. */
    String state() {
        return "{\"on\":" + allowed() + ",\"connected\":" + connected() + ",\"key\":" + (kept.getString("key", null) != null)
                + ",\"month\":" + count(0) + ",\"most\":" + MICROSOFT_MONTH + ",\"kept\":" + size() + "}";
    }

    private boolean connected() {
        try {
            ConnectivityManager m = context.getSystemService(ConnectivityManager.class);
            Network n = m == null ? null : m.getActiveNetwork();
            NetworkCapabilities c = n == null ? null : m.getNetworkCapabilities(n);
            return c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        } catch (RuntimeException e) { // some phones throw a SecurityException here
            return true;
        }
    }

    /** Answers /online/... on one of WebView's threads; null when the address is not one of these. */
    WebResourceResponse answer(Uri u) {
        String path = String.valueOf(u.getPath());
        if (!path.startsWith("/online/")) return null;
        String[] p = path.substring(8).split("/");
        boolean onlyKept = "1".equals(u.getQueryParameter("kept")); // the page looks for a coarser piece when the right one cannot be loaded
        String n = u.getQueryParameter("n"); // the page's number for this question, for "stop"
        if (n != null && !NUMBER.matcher(n).matches()) n = null;
        try {
            switch (p[0]) {
                case "stop":
                    for (String number : String.valueOf(u.getQueryParameter("n")).split(",")) stop(number);
                    return AssetSite.status(204, "No Content");
                case "state":
                    return AssetSite.json(state());
                case "clear":
                    clear();
                    return AssetSite.json(state());
                case "key":
                    return AssetSite.json("{\"ok\":" + setKey(String.valueOf(u.getQueryParameter("is"))) + "}");
                case "topo": {
                    int[] t = square(p, 17);
                    return get(String.format(Locale.ROOT, TOPO, "abc".charAt((t[1] + t[2]) % 3), t[0], t[1], t[2]), 30, onlyKept, n);
                }
                case "usgs": {
                    int[] t = square(p, 16);
                    return get(String.format(Locale.ROOT, USGS, t[0], t[2], t[1]), 180, onlyKept, n);
                }
                case "photo": {
                    String layer = String.valueOf(u.getQueryParameter("l"));
                    String[] b = String.valueOf(u.getQueryParameter("b")).split(",");
                    int w = Integer.parseInt(String.valueOf(u.getQueryParameter("w")));
                    int h = Integer.parseInt(String.valueOf(u.getQueryParameter("h")));
                    if (!LAYER.matcher(layer).matches() || b.length != 4 || w < 1 || h < 1 || w > 2048 || h > 2048) return AssetSite.status(404, "Not Found");
                    double[] d = new double[4];
                    for (int i = 0; i < 4; i++) {
                        d[i] = Double.parseDouble(b[i]);
                        if (!(Math.abs(d[i]) < 1e7)) return AssetSite.status(404, "Not Found");
                    }
                    return get(String.format(Locale.ROOT, PHOTO, layer, w, h, d[0], d[1], d[2], d[3]), 365, onlyKept, n);
                }
                case "microsoft": {
                    if (p.length == 2 && p[1].equals("credit")) return microsoftCredit(u);
                    int[] t = square(p, 19);
                    if (kept.getString("key", null) == null) return AssetSite.status(401, "No Key");
                    return load(String.format(Locale.ROOT, MICROSOFT, t[0], t[1], t[2], "512".equals(u.getQueryParameter("size")) ? 512 : 256), null, true, true, n);
                }
                default:
                    return AssetSite.status(404, "Not Found");
            }
        } catch (RuntimeException e) {
            return AssetSite.status(404, "Not Found");
        }
    }

    /** {zoom, x, y} from "/online/name/zoom/x/y". */
    private static int[] square(String[] p, int finest) {
        if (p.length != 4) throw new IllegalArgumentException("not a square");
        int z = Integer.parseInt(p[1]);
        int x = Integer.parseInt(p[2]);
        int y = Integer.parseInt(p[3]);
        if (z < 0 || z > finest || x < 0 || y < 0 || x >= 1 << z || y >= 1 << z) throw new IllegalArgumentException("no such square");
        return new int[] {z, x, y};
    }

    private WebResourceResponse microsoftCredit(Uri u) {
        String[] b = String.valueOf(u.getQueryParameter("b")).split(",");
        if (b.length != 4 || kept.getString("key", null) == null) return AssetSite.status(404, "Not Found");
        return load(String.format(Locale.ROOT, MICROSOFT_CREDIT, Integer.parseInt(String.valueOf(u.getQueryParameter("z"))),
                Double.parseDouble(b[0]), Double.parseDouble(b[1]), Double.parseDouble(b[2]), Double.parseDouble(b[3])), null, true, false, null); // Microsoft does not count these
    }

    /** A square from the cache folder, else from the internet. {@code days}: how long a copy counts as fresh; an older one is shown too, and replaced behind it. */
    private WebResourceResponse get(String address, int days, boolean onlyKept, String number) {
        if (!allowed()) return AssetSite.status(403, "Switched Off");
        File f = new File(folder, name(address));
        if (f.length() > 0) {
            if (!onlyKept && System.currentTimeMillis() - f.lastModified() > days * DAY) renewal.execute(() -> load(address, f, false, false, null));
            WebResourceResponse r = picture(f);
            if (r != null) return r;
        }
        return onlyKept ? AssetSite.status(404, "Not Kept") : load(address, f, false, false, number);
    }

    /**
     * One file from the internet; {@code f} is where a copy of it is kept, or null. The page hears: 200, 403 switched off,
     * 401 Microsoft does not take the key, 429 enough of Microsoft's squares this month, 404 there is nothing at this place,
     * 502 the server has a problem, 503 too many questions at once, 504 no connection.
     */
    private WebResourceResponse load(String address, File f, boolean microsoft, boolean counted, String number) {
        if (!allowed()) return AssetSite.status(403, "Switched Off");
        if (counted && count(0) >= MICROSOFT_MONTH) return AssetSite.status(429, "Enough For This Month");
        String server = Uri.parse(address).getHost();
        Long until = quiet.get(server);
        if (until != null && SystemClock.elapsedRealtime() < until) return AssetSite.status(504, "No Connection");
        boolean place = false;
        long begin = 0;
        HttpURLConnection c = null;
        ScheduledFuture<?> end = null;
        try {
            place = places.tryAcquire(6, TimeUnit.SECONDS);
            if (!place) return AssetSite.status(503, "Busy");
            if (number != null && stopped.remove(number)) return AssetSite.status(504, "Not Needed");
            begin = SystemClock.elapsedRealtime();
            HttpURLConnection h = (HttpURLConnection) new URL(address).openConnection();
            c = h;
            if (number != null) running.put(number, h);
            end = clock.schedule(h::disconnect, PATIENCE, TimeUnit.SECONDS);
            h.setConnectTimeout(12_000);
            h.setReadTimeout(PATIENCE * 1000);
            h.setInstanceFollowRedirects(false);
            h.setRequestProperty("User-Agent", AGENT);
            if (microsoft) h.setRequestProperty("subscription-key", kept.getString("key", ""));
            h.connect();
            if (!allowed()) return AssetSite.status(403, "Switched Off"); // while the connection was made; nothing has been asked yet
            int code = h.getResponseCode();
            failed.remove(server);
            if (counted && code < 500 && code != 401 && code != 403 && code != 408 && code != 429) count(1); // the others are free, says Microsoft
            if (code != 200) {
                Log.w(MainActivity.TAG, "a map server answered " + code);
                drain(h.getErrorStream());
                return AssetSite.status(microsoft && (code == 401 || code == 403) ? 401 : code == 400 || code == 404 || code == 410 ? 404 : 502, "Map Server");
            }
            String type = String.valueOf(h.getContentType()).split(";")[0].trim();
            byte[] all = read(h.getInputStream());
            if (!type.startsWith("image/") && !(f == null && type.endsWith("json"))) return AssetSite.status(502, "Map Server"); // a page with an error message
            if (f != null) keep(f, all);
            return new WebResourceResponse(type, null, 200, "OK", Collections.singletonMap("Cache-Control", "no-store"), new ByteArrayInputStream(all));
        } catch (InterruptedException | IOException | RuntimeException e) {
            boolean givenUp = number != null && !running.containsKey(number); // by the page, which says nothing about the server
            if (begin > 0 && !givenUp) leaveAlone(server, begin);
            return AssetSite.status(504, "No Connection");
        } finally {
            if (end != null) end.cancel(false);
            if (number != null) running.remove(number);
            if (c != null) c.disconnect();
            if (place) places.release();
        }
    }

    /** After three questions in a row without an answer the next ones are not even tried for a moment. */
    private void leaveAlone(String server, long begin) {
        long now = SystemClock.elapsedRealtime();
        if (failed.merge(server, 1, Integer::sum) >= 3) quiet.put(server, now + (now - begin > 5_000 ? 15_000 : 3_000));
    }

    /** Reads the words of an error to their end; then the connection can be used again. */
    private static void drain(InputStream words) {
        try {
            if (words != null) read(words);
        } catch (IOException e) {
            Log.w(MainActivity.TAG, "an error message broke off");
        }
    }

    private static byte[] read(InputStream from) throws IOException {
        try (InputStream in = from) {
            ByteArrayOutputStream out = new ByteArrayOutputStream(1 << 16);
            byte[] part = new byte[1 << 14];
            for (int n; (n = in.read(part)) > 0; ) {
                out.write(part, 0, n);
                if (out.size() > 8 << 20) throw new IOException("too large for a piece of a map");
            }
            return out.toByteArray();
        }
    }

    private static WebResourceResponse picture(File f) {
        try (InputStream in = new FileInputStream(f)) {
            byte[] all = read(in);
            boolean png = all.length > 1 && (all[0] & 255) == 0x89;
            return new WebResourceResponse(png ? "image/png" : "image/jpeg", null, 200, "OK", Collections.singletonMap("Cache-Control", "no-store"), new ByteArrayInputStream(all));
        } catch (IOException e) { // Android may have emptied the folder in this moment
            return null;
        }
    }

    // ---- the cache folder ----

    private static String name(String address) {
        try {
            byte[] h = MessageDigest.getInstance("SHA-256").digest(address.getBytes(StandardCharsets.UTF_8));
            StringBuilder b = new StringBuilder();
            for (int i = 0; i < 16; i++) b.append(String.format(Locale.ROOT, "%02x", h[i]));
            return b.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private void keep(File f, byte[] all) {
        try {
            if (!folder.isDirectory() && !folder.mkdirs()) return;
            File half = File.createTempFile("half", null, folder);
            try (FileOutputStream out = new FileOutputStream(half)) {
                out.write(all);
            }
            if (!half.renameTo(f) && !half.delete()) Log.w(MainActivity.TAG, "a file stays half written");
            makeRoom(all.length);
        } catch (IOException | RuntimeException e) {
            Log.w(MainActivity.TAG, "a piece of the map was not kept", e); // the phone may be full; the map goes on without
        }
    }

    /** When the folder gets too large, the oldest third goes. */
    private synchronized void makeRoom(long more) {
        if (used >= 0 && (used += more) < ROOM) return;
        if (size() < ROOM) return;
        File[] all = folder.listFiles();
        if (all == null) return;
        long[][] byAge = new long[all.length][];
        for (int i = 0; i < all.length; i++) byAge[i] = new long[] {all[i].lastModified(), i};
        Arrays.sort(byAge, (a, b) -> Long.compare(a[0], b[0]));
        for (long[] one : byAge) {
            if (used < ROOM * 2 / 3) break;
            File f = all[(int) one[1]];
            long size = f.length();
            if (f.delete()) used -= size;
        }
    }

    /** Bytes in the folder. Android may empty it too when the phone runs out of room, so it is measured anew. */
    private synchronized long size() {
        File[] all = folder.listFiles();
        used = 0;
        if (all != null) for (File f : all) used += f.length();
        return used;
    }

    /** Deletes all pieces of maps that were kept. */
    private synchronized void clear() {
        File[] all = folder.listFiles();
        if (all != null) for (File f : all) if (!f.delete()) Log.w(MainActivity.TAG, "a piece of a map stays");
    }

    /** Counts Microsoft's squares of this month. */
    private synchronized int count(int more) {
        Calendar c = Calendar.getInstance();
        String month = "month" + (c.get(Calendar.YEAR) * 12 + c.get(Calendar.MONTH));
        int n = kept.getInt(month, 0) + more;
        if (more > 0) kept.edit().putInt(month, n).apply();
        return n;
    }
}
