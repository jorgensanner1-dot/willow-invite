import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TreeMap;
import java.util.stream.Stream;
import java.util.zip.CRC32;
import java.util.zip.Deflater;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import java.util.zip.ZipOutputStream;

/**
 * java Pack.java base.apk classes.dex webFolder out.apk
 *
 * Copies base.apk (from aapt2), adds the program code and puts every file of the web folder below assets/www/.
 * With "-" in place of classes.dex the package gets no program, only files (the map of all Minnesota).
 * Files that are already compressed, and files that would hardly get smaller, are stored as they are: the phone can then
 * read them directly, also from the middle. Everything else is compressed. Same input, same output (fixed dates, sorted).
 */
public class Pack {
    private static final String ROOT = "assets/www/";
    private static final Set<String> STORED = Set.of("webp", "png", "jpg", "jpeg", "gif", "avif", "ico", "woff2", "woff",
            "gz", "br", "zst", "zip", "pmtiles", "mbtiles", "mp3", "ogg", "opus", "mp4", "webm", "ktx2");
    private static final LocalDateTime DATE = LocalDateTime.of(1981, 1, 1, 1, 1, 2);

    public static void main(String[] a) throws IOException {
        Path web = Paths.get(a[2]).toRealPath();
        TreeMap<String, Path> files = new TreeMap<>();
        List<String> skipped = new ArrayList<>();
        try (Stream<Path> all = Files.walk(web)) {
            all.filter(Files::isRegularFile).forEach(p -> {
                String name = web.relativize(p).toString().replace('\\', '/');
                boolean hidden = false;
                for (String part : name.split("/")) hidden |= part.startsWith(".") || part.equalsIgnoreCase("Thumbs.db") || part.endsWith("~");
                if (name.indexOf('\ufffd') >= 0) throw new IllegalStateException("file name not readable, is LC_ALL a UTF-8 locale? " + name);
                if (hidden) skipped.add(name);
                else files.put(name, p);
            });
        }
        boolean program = !a[1].equals("-");
        if (program && !files.containsKey("index.html")) throw new IOException("no index.html in " + web);

        long raw = 0, packed = 0;
        int stored = 0;
        try (ZipFile base = new ZipFile(a[0]);
                ZipOutputStream out = new ZipOutputStream(new BufferedOutputStream(Files.newOutputStream(Paths.get(a[3])), 1 << 20))) {
            for (var e : java.util.Collections.list(base.entries())) {
                try (InputStream in = base.getInputStream(e)) {
                    add(out, e.getName(), in.readAllBytes(), e.getMethod() == ZipEntry.STORED ? 0 : 9);
                }
            }
            if (program) add(out, "classes.dex", Files.readAllBytes(Paths.get(a[1])), 9);
            for (var f : files.entrySet()) {
                String name = f.getKey();
                byte[] data = Files.readAllBytes(f.getValue());
                boolean store = STORED.contains(name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT)) || data.length == 0;
                if (!store) {
                    int small = deflatedSize(data);
                    store = small > data.length * 0.95; // hardly smaller, so not worth unpacking on the phone
                }
                long size = add(out, ROOT + name, data, store ? 0 : 9);
                raw += data.length;
                packed += size;
                if (store) stored++;
            }
        }
        System.out.printf(Locale.ROOT, "web app: %d files, %.1f MB, %.1f MB inside the APK (%d stored as they are, %d compressed)%n",
                files.size(), raw / 1e6, packed / 1e6, stored, files.size() - stored);
        for (String s : skipped) System.out.println("left out (hidden or leftover file): " + s);
    }

    private static int deflatedSize(byte[] data) {
        Deflater d = new Deflater(6, true);
        d.setInput(data);
        d.finish();
        byte[] buf = new byte[1 << 16];
        int n = 0;
        while (!d.finished()) n += d.deflate(buf);
        d.end();
        return n;
    }

    private static long add(ZipOutputStream out, String name, byte[] data, int level) throws IOException {
        ZipEntry e = new ZipEntry(name);
        e.setTimeLocal(DATE);
        if (level == 0) {
            CRC32 crc = new CRC32();
            crc.update(data);
            e.setMethod(ZipEntry.STORED);
            e.setSize(data.length);
            e.setCompressedSize(data.length);
            e.setCrc(crc.getValue());
        } else {
            e.setMethod(ZipEntry.DEFLATED);
            out.setLevel(level);
        }
        out.putNextEntry(e);
        out.write(data);
        out.closeEntry();
        return e.getCompressedSize();
    }
}
