package org.mvnwr.map3d;

import android.content.Context;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.net.Uri;
import android.util.Log;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Answers https://appassets.androidplatform.net/assets/... from the files inside the APK, and refuses everything else.
 * Google reserves that host name for this purpose; nothing is ever fetched from it.
 *
 * The map of all Minnesota comes in a second package without any program (see map/ and build_map.sh), because one file with
 * everything would be too large to hand over. When it is installed, files of data/ that this app does not have are read there.
 *
 * WebView calls answer() on its own background threads, several at a time.
 */
final class AssetSite {

    static final String HOST = "appassets.androidplatform.net";
    static final String ORIGIN = "https://" + HOST;
    static final String START = ORIGIN + "/assets/index.html";

    private static final String URL_ROOT = "/assets/";

    /**
     * Folder inside the APK's assets that holds the web app. WebView adds its own files to the same asset space, in front
     * of ours; in a folder of our own no file of WebView can hide one of ours or be served by mistake.
     */
    private static final String APK_ROOT = "www/";

    /** The page may only use files from here; maps from the internet reach it through OnlineMaps.java. */
    private static final String PAGE_MAY = "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; "
            + "style-src 'self' 'unsafe-inline'; connect-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; form-action 'none'; base-uri 'none'";

    private static final Map<String, String> TYPES = new HashMap<>();

    static {
        String[] t = {
            "html", "text/html", "htm", "text/html", "js", "text/javascript", "mjs", "text/javascript", "css", "text/css",
            "json", "application/json", "map", "application/json", "geojson", "application/geo+json",
            "webmanifest", "application/manifest+json", "txt", "text/plain", "md", "text/plain", "csv", "text/csv",
            "xml", "text/xml", "svg", "image/svg+xml", "webp", "image/webp", "png", "image/png", "jpg", "image/jpeg",
            "jpeg", "image/jpeg", "gif", "image/gif", "avif", "image/avif", "ico", "image/x-icon",
            "woff2", "font/woff2", "woff", "font/woff", "ttf", "font/ttf", "otf", "font/otf", "wasm", "application/wasm",
            "pbf", "application/x-protobuf", "mvt", "application/x-protobuf", "pdf", "application/pdf",
        };
        for (int i = 0; i < t.length; i += 2) TYPES.put(t[i], t[i + 1]);
    }

    /** The second package. */
    private static final String MAP = "org.mvnwr.map3d.minnesota";

    private final Context context;
    private final AssetManager assets;
    private volatile AssetManager map; // the files of the second package, or null
    private long mapDate; // when that was installed, 0 without it

    AssetSite(Context context) {
        this.context = context.getApplicationContext();
        assets = context.getAssets();
        findMap();
    }

    /** Looks for the second package. True when it has come, gone or changed since the last look. */
    boolean findMap() {
        long date = 0;
        AssetManager files = null;
        try {
            PackageManager all = context.getPackageManager();
            // only from the same maker: somebody else's package of this name is left alone
            if (all.checkSignatures(context.getPackageName(), MAP) == PackageManager.SIGNATURE_MATCH) {
                date = all.getPackageInfo(MAP, 0).lastUpdateTime;
                files = date == mapDate ? map : context.createPackageContext(MAP, 0).getAssets();
            }
        } catch (PackageManager.NameNotFoundException e) {
            date = 0; // it is not installed
        }
        boolean changed = date != mapDate;
        mapDate = date;
        map = date == 0 ? null : files;
        return changed;
    }

    private InputStream open(String path) throws IOException {
        try {
            return assets.open(APK_ROOT + path, AssetManager.ACCESS_STREAMING);
        } catch (IOException e) {
            AssetManager second = map;
            if (second == null || !path.startsWith("data/")) throw e;
            return second.open(APK_ROOT + path, AssetManager.ACCESS_STREAMING);
        }
    }

    /** True for https://appassets.androidplatform.net only: not http, not another port, no user name in front. */
    static boolean isOurs(Uri u) {
        return u != null && "https".equalsIgnoreCase(u.getScheme()) && HOST.equalsIgnoreCase(u.getEncodedAuthority());
    }

    /** True when the address is one of our files. */
    boolean has(Uri u) {
        String path = isOurs(u) ? filePath(u) : null;
        if (path == null) return false;
        try (InputStream in = open(path)) {
            return true;
        } catch (IOException e) {
            return false;
        }
    }

    /** Always returns an answer, so WebView never goes to the network. */
    WebResourceResponse answer(WebResourceRequest request) {
        try {
            Uri u = request.getUrl();
            if (!isOurs(u)) return status(403, "Forbidden");
            String method = request.getMethod();
            if (!"GET".equals(method) && !"HEAD".equals(method)) return status(405, "Method Not Allowed");
            String path = filePath(u);
            if (path == null) return status(404, "Not Found");
            InputStream in;
            try {
                in = open(path);
            } catch (IOException e) {
                return status(404, "Not Found");
            }
            return file(path, in, header(request, "Range"));
        } catch (RuntimeException | IOException e) {
            Log.e(MainActivity.TAG, "could not answer a request", e);
            return status(500, "Internal Error");
        }
    }

    static WebResourceResponse json(String text) {
        return new WebResourceResponse("application/json", "utf-8", 200, "OK", Collections.singletonMap("Cache-Control", "no-store"),
                new ByteArrayInputStream(text.getBytes(StandardCharsets.UTF_8)));
    }

    static WebResourceResponse status(int code, String reason) {
        return new WebResourceResponse("text/plain", "utf-8", code, reason, headers(), new ByteArrayInputStream(new byte[0]));
    }

    private static WebResourceResponse file(String path, InputStream in, String range) throws IOException {
        String type = TYPES.get(path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT));
        if (type == null) type = "application/octet-stream";
        boolean text = type.startsWith("text/") || type.endsWith("json") || type.endsWith("+xml");
        Map<String, String> h = headers();
        if (type.equals("text/html") || type.equals("text/javascript")) h.put("Content-Security-Policy", PAGE_MAY); // a worker follows the rules of its own file
        h.put("Accept-Ranges", "bytes");

        // For an asset this is the full unpacked size. WebView reads it as well and sets Content-Length from it; a second
        // Content-Length from here would reach the page as "123, 123".
        long size = in.available();
        long[] part = parseRange(range, size);
        if (part != null) {
            // WebView itself skips to the first byte, so the stream must begin at the start of the file.
            h.put("Content-Range", "bytes " + part[0] + "-" + part[1] + "/" + size);
            return new WebResourceResponse(type, text ? "utf-8" : null, 206, "Partial Content", h, new UpTo(in, part[1] + 1));
        }
        return new WebResourceResponse(type, text ? "utf-8" : null, 200, "OK", h, in);
    }

    /** The first bytes of a stream. WebView takes the Content-Length of a partial answer from available(). */
    private static final class UpTo extends FilterInputStream {
        private long left;

        UpTo(InputStream in, long length) {
            super(in);
            left = length;
        }

        @Override
        public int available() throws IOException {
            return (int) Math.min(left, super.available());
        }

        @Override
        public int read() throws IOException {
            int b = left > 0 ? super.read() : -1;
            if (b >= 0) left--;
            return b;
        }

        @Override
        public int read(byte[] b, int off, int len) throws IOException {
            if (len == 0) return 0;
            int n = left > 0 ? super.read(b, off, (int) Math.min(left, len)) : -1;
            if (n > 0) left -= n;
            return n;
        }

        @Override
        public long skip(long n) throws IOException {
            long done = super.skip(Math.min(left, n));
            left -= done;
            return done;
        }

        @Override
        public boolean markSupported() {
            return false;
        }
    }

    private static Map<String, String> headers() {
        Map<String, String> h = new HashMap<>();
        h.put("X-Content-Type-Options", "nosniff");
        h.put("Cache-Control", "no-cache"); // the files are already on the phone; after an update no old copy may be used
        return h;
    }

    /** The file's path below our folder, or null when the address cannot name one of our files. */
    private static String filePath(Uri u) {
        String p = u.getPath(); // percent signs already decoded, query and fragment left out
        if (p == null || !p.startsWith(URL_ROOT)) return null;
        p = p.substring(URL_ROOT.length());
        if (p.isEmpty() || p.endsWith("/")) p += "index.html";
        for (String part : p.split("/", -1)) {
            if (part.isEmpty() || part.equals(".") || part.equals("..")) return null;
        }
        return p.indexOf('\0') >= 0 || p.indexOf('\\') >= 0 ? null : p;
    }

    private static String header(WebResourceRequest request, String name) {
        Map<String, String> all = request.getRequestHeaders();
        if (all != null) {
            for (Map.Entry<String, String> e : all.entrySet()) {
                if (name.equalsIgnoreCase(e.getKey())) return e.getValue();
            }
        }
        return null;
    }

    /** {first, last} for "bytes=5-9", "bytes=5-" and "bytes=-5"; null when the whole file is to be sent. */
    static long[] parseRange(String range, long size) {
        if (range == null || !range.startsWith("bytes=") || range.indexOf(',') >= 0) return null;
        int dash = range.indexOf('-');
        if (dash < 0) return null;
        String a = range.substring(6, dash).trim();
        String b = range.substring(dash + 1).trim();
        try {
            long first;
            long last = size - 1;
            if (a.isEmpty()) {
                first = Math.max(0, size - Long.parseLong(b));
            } else {
                first = Long.parseLong(a);
                if (!b.isEmpty()) last = Math.min(last, Long.parseLong(b));
            }
            return first <= last ? new long[] {first, last} : null;
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
