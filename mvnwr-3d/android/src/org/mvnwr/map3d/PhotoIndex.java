package org.mvnwr.map3d;

import android.Manifest;
import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Context;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.ImageDecoder;
import android.media.ExifInterface;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;
import android.os.ParcelFileDescriptor;
import android.os.Process;
import android.provider.MediaStore;
import android.util.Log;
import android.util.Size;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.EOFException;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Where the photos and videos on this phone were taken: the camera writes the position into each file, and this class
 * reads it from there. The result stays in the app's own folder; the part of the app that uses the internet, OnlineMaps.java, never sees it.
 *
 * Every file is opened once; later only new and changed ones are.
 */
final class PhotoIndex {

    static final int REQUEST = 2;

    private static final int FORMAT = 1;

    /** One photo or video. lat is NaN when the file has no position. */
    private static final class Shot {
        final long id;
        final long stamp; // changes when the file does
        final double lat;
        final double lon;
        final long time;
        final boolean video;

        Shot(long id, long stamp, double lat, double lon, long time, boolean video) {
            this.id = id;
            this.stamp = stamp;
            this.lat = lat;
            this.lon = lon;
            this.time = time;
            this.video = video;
        }
    }

    private final Context context;
    private final File file;
    private final Map<Long, Shot> shots = new ConcurrentHashMap<>();
    private final AtomicInteger done = new AtomicInteger();
    private volatile int all;
    private volatile int version; // grows whenever there is something new to draw
    private volatile boolean running;
    private volatile boolean again;
    private volatile boolean loaded;

    PhotoIndex(Context context) {
        this.context = context.getApplicationContext();
        file = new File(context.getFilesDir(), "photos.bin");
    }

    // ---- permission ----

    static String[] permissions() {
        if (Build.VERSION.SDK_INT >= 34) {
            return new String[] {Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.READ_MEDIA_VIDEO,
                    Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED, Manifest.permission.ACCESS_MEDIA_LOCATION};
        }
        if (Build.VERSION.SDK_INT == 33) {
            return new String[] {Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.READ_MEDIA_VIDEO, Manifest.permission.ACCESS_MEDIA_LOCATION};
        }
        if (Build.VERSION.SDK_INT >= 29) {
            return new String[] {Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.ACCESS_MEDIA_LOCATION};
        }
        return new String[] {Manifest.permission.READ_EXTERNAL_STORAGE};
    }

    private boolean granted(String permission) {
        return context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    /** "yes", "some" (Android 14 and later: only the photos that were picked), or "no". */
    String allowed() {
        boolean place = Build.VERSION.SDK_INT < 29 || granted(Manifest.permission.ACCESS_MEDIA_LOCATION);
        boolean read = granted(Build.VERSION.SDK_INT >= 33 ? Manifest.permission.READ_MEDIA_IMAGES : Manifest.permission.READ_EXTERNAL_STORAGE);
        if (read && place) return "yes";
        if (Build.VERSION.SDK_INT >= 34 && place && granted(Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED)) return "some";
        return "no";
    }

    void ask(Activity activity) {
        activity.requestPermissions(permissions(), REQUEST);
    }

    // ---- reading ----

    String state() {
        int found = 0;
        for (Shot s : shots.values()) if (!Double.isNaN(s.lat)) found++;
        return String.format(Locale.ROOT, "{\"allowed\":\"%s\",\"running\":%b,\"done\":%d,\"all\":%d,\"found\":%d,\"version\":%d}",
                allowed(), running, done.get(), all, found, version);
    }

    /** [[lon, lat, seconds since 1970, id, 1 for a video], ...] */
    String points() {
        load();
        StringBuilder b = new StringBuilder("[");
        for (Shot s : shots.values()) {
            if (Double.isNaN(s.lat)) continue;
            if (b.length() > 1) b.append(',');
            b.append('[').append(Math.round(s.lon * 1e6) / 1e6).append(',').append(Math.round(s.lat * 1e6) / 1e6).append(',')
                    .append(s.time / 1000).append(',').append(s.id).append(',').append(s.video ? 1 : 0).append(']');
        }
        return b.append(']').toString();
    }

    /** Looks for new, changed and deleted files, on threads of its own. */
    synchronized void refresh() {
        if ("no".equals(allowed())) return;
        if (running) {
            again = true;
            return;
        }
        running = true;
        done.set(0);
        all = 0;
        Thread t = new Thread(() -> {
            Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND);
            do {
                again = false;
                try {
                    load();
                    read();
                } catch (RuntimeException e) { // the permission was taken away meanwhile, or the media store is not there
                    Log.w(MainActivity.TAG, "could not read the photos", e);
                }
            } while (again);
            running = false;
        }, "photos");
        t.start();
    }

    private void read() {
        List<Shot> todo = new ArrayList<>();
        Set<Long> there = new HashSet<>();
        list(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, false, there, todo);
        list(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, true, there, todo);
        if (shots.keySet().retainAll(there)) version++;
        all = todo.size();
        done.set(0);
        if (todo.isEmpty()) return;

        ExecutorService pool = Executors.newFixedThreadPool(4, r -> new Thread(() -> {
            Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND);
            r.run();
        }, "photo"));
        long[] shown = {System.nanoTime()};
        for (Shot s : todo) {
            pool.execute(() -> {
                Shot full = open(s);
                shots.put(full.id, full);
                int n = done.incrementAndGet();
                synchronized (shown) { // the page draws what is there already, every other second
                    long now = System.nanoTime();
                    if (now - shown[0] > 2_000_000_000L) {
                        shown[0] = now;
                        version++;
                        if (n % 4 == 0) save();
                    }
                }
            });
        }
        pool.shutdown();
        try {
            while (!pool.awaitTermination(10, TimeUnit.MINUTES)) Log.i(MainActivity.TAG, "still reading photos");
        } catch (InterruptedException e) {
            pool.shutdownNow();
        }
        save();
        version++;
    }

    private void list(Uri table, boolean video, Set<Long> there, List<Shot> todo) {
        String[] columns = {MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DATE_MODIFIED, MediaStore.MediaColumns.SIZE, "datetaken"};
        try (Cursor c = context.getContentResolver().query(table, columns, null, null, null)) {
            if (c == null) return;
            while (c.moveToNext()) {
                long id = c.getLong(0);
                long stamp = c.getLong(1) * 31 + c.getLong(2);
                long time = c.getLong(3) > 0 ? c.getLong(3) : c.getLong(1) * 1000;
                there.add(id);
                Shot old = shots.get(id);
                if (old == null || old.stamp != stamp) todo.add(new Shot(id, stamp, Double.NaN, Double.NaN, time, video));
            }
        }
    }

    static Uri uri(long id, boolean video) {
        return ContentUris.withAppendedId(video ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id);
    }

    private Shot open(Shot s) {
        double[] at = null;
        Uri u = uri(s.id, s.video);
        if (Build.VERSION.SDK_INT >= 29) u = MediaStore.setRequireOriginal(u); // otherwise Android takes the position out
        try {
            if (s.video) {
                MediaMetadataRetriever r = new MediaMetadataRetriever();
                try {
                    r.setDataSource(context, u);
                    at = parseIso6709(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_LOCATION));
                } finally {
                    r.release();
                }
            } else {
                try (ParcelFileDescriptor f = context.getContentResolver().openFileDescriptor(u, "r")) {
                    if (f != null) at = position(new ExifInterface(f.getFileDescriptor()));
                }
            }
        } catch (IOException | RuntimeException e) { // a damaged file, a format without such data, or a file that has just been deleted
            Log.d(MainActivity.TAG, "no position in " + s.id + ": " + e);
        }
        return at == null ? s : new Shot(s.id, s.stamp, at[0], at[1], s.time, s.video);
    }

    private static double[] position(ExifInterface e) {
        Double lat = degrees(e.getAttribute(ExifInterface.TAG_GPS_LATITUDE), e.getAttribute(ExifInterface.TAG_GPS_LATITUDE_REF));
        Double lon = degrees(e.getAttribute(ExifInterface.TAG_GPS_LONGITUDE), e.getAttribute(ExifInterface.TAG_GPS_LONGITUDE_REF));
        return lat == null || lon == null ? null : valid(lat, lon);
    }

    /** "44/1,50/1,4776/100" and "N" */
    static Double degrees(String dms, String side) {
        if (dms == null) return null;
        String[] p = dms.split(",");
        double v = 0;
        double unit = 1;
        try {
            for (String part : p) {
                String[] q = part.trim().split("/");
                double n = Double.parseDouble(q[0]);
                double d = q.length > 1 ? Double.parseDouble(q[1]) : 1;
                if (d != 0) v += n / d / unit;
                else if (n != 0) return null;
                unit *= 60;
            }
        } catch (NumberFormatException e) {
            return null;
        }
        return side != null && (side.startsWith("S") || side.startsWith("W")) ? -v : v;
    }

    /** "+44.8466-093.2366+212.0/" */
    static double[] parseIso6709(String s) {
        if (s == null || s.length() < 4) return null;
        int second = -1;
        for (int i = 1; i < s.length(); i++) {
            if (s.charAt(i) == '+' || s.charAt(i) == '-') {
                second = i;
                break;
            }
        }
        if (second < 0) return null;
        int end = second + 1;
        while (end < s.length() && (Character.isDigit(s.charAt(end)) || s.charAt(end) == '.')) end++;
        try {
            return valid(Double.parseDouble(s.substring(0, second)), Double.parseDouble(s.substring(second, end)));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static double[] valid(double lat, double lon) {
        boolean nowhere = Math.abs(lat) < 1e-4 && Math.abs(lon) < 1e-4; // some cameras write 0, 0 when they do not know
        return nowhere || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180) ? null : new double[] {lat, lon};
    }

    // ---- the file with the results ----

    private synchronized void load() {
        if (loaded) return;
        loaded = true;
        try (DataInputStream in = new DataInputStream(new BufferedInputStream(new FileInputStream(file), 1 << 16))) {
            if (in.readInt() != FORMAT) return;
            int n = in.readInt();
            for (int i = 0; i < n; i++) {
                Shot s = new Shot(in.readLong(), in.readLong(), in.readDouble(), in.readDouble(), in.readLong(), in.readBoolean());
                shots.put(s.id, s);
            }
            version++;
        } catch (EOFException e) {
            Log.w(MainActivity.TAG, "the list of photos was cut short; the rest is read again");
        } catch (IOException e) { // the first time there is none
            Log.i(MainActivity.TAG, "no list of photos yet");
        }
    }

    private synchronized void save() {
        Shot[] list = shots.values().toArray(new Shot[0]);
        File part = new File(file.getPath() + ".part");
        try (DataOutputStream out = new DataOutputStream(new BufferedOutputStream(new FileOutputStream(part), 1 << 16))) {
            out.writeInt(FORMAT);
            out.writeInt(list.length);
            for (Shot s : list) {
                out.writeLong(s.id);
                out.writeLong(s.stamp);
                out.writeDouble(s.lat);
                out.writeDouble(s.lon);
                out.writeLong(s.time);
                out.writeBoolean(s.video);
            }
        } catch (IOException e) {
            Log.w(MainActivity.TAG, "could not keep the list of photos", e);
            return;
        }
        if (!part.renameTo(file)) Log.w(MainActivity.TAG, "could not keep the list of photos");
    }

    // ---- pictures for the page ----

    /** A small or large JPEG picture of a photo or video, or null. Called on WebView's own threads. */
    @SuppressWarnings("deprecation")
    byte[] picture(long id, boolean video, int size) {
        ContentResolver r = context.getContentResolver();
        Bitmap b = null;
        try {
            if (Build.VERSION.SDK_INT >= 29 && (video || size <= 512)) {
                b = r.loadThumbnail(uri(id, video), new Size(size, size), null);
            } else if (Build.VERSION.SDK_INT >= 28 && !video) {
                b = ImageDecoder.decodeBitmap(ImageDecoder.createSource(r, uri(id, false)), (decoder, info, source) -> {
                    int longest = Math.max(info.getSize().getWidth(), info.getSize().getHeight());
                    decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                    if (longest > size) decoder.setTargetSampleSize(Math.max(1, longest / size));
                });
            } else if (video) {
                b = MediaStore.Video.Thumbnails.getThumbnail(r, id, MediaStore.Video.Thumbnails.MINI_KIND, null);
            } else {
                b = MediaStore.Images.Thumbnails.getThumbnail(r, id, MediaStore.Images.Thumbnails.MINI_KIND, null);
            }
            if (b == null) return null;
            ByteArrayOutputStream out = new ByteArrayOutputStream(1 << 16);
            b.compress(Bitmap.CompressFormat.JPEG, 86, out);
            return out.toByteArray();
        } catch (IOException | RuntimeException e) {
            Log.d(MainActivity.TAG, "no picture of " + id + ": " + e);
            return null;
        } finally {
            if (b != null) b.recycle();
        }
    }
}
