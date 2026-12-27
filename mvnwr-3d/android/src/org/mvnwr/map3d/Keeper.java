package org.mvnwr.map3d;

import android.util.Log;
import android.webkit.JavascriptInterface;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.function.Consumer;

/**
 * window.Keeper in the page: keeps what the person makes (notes, routes) as files in the app's own folder, and hands
 * texts to the phone. Only pages from inside the APK are ever loaded, so nobody else can call this.
 */
final class Keeper {

    /** A text that the person wants to keep outside the app: saved as a file, or sent to another app. */
    static final class Letter {
        final boolean save;
        final String name;
        final String text;

        Letter(boolean save, String name, String text) {
            this.save = save;
            this.name = name;
            this.text = text;
        }
    }

    private final File folder;
    private final Consumer<Letter> out;

    Keeper(File filesDir, Consumer<Letter> out) {
        folder = new File(filesDir, "mine");
        this.out = out;
    }

    /** The text kept under this name, or null. */
    @JavascriptInterface
    public synchronized String load(String name) {
        File f = file(name);
        if (f == null) return null;
        if (!f.isFile()) f = new File(f.getPath() + ".old"); // the phone went off between the two steps of save()
        try (InputStream in = new FileInputStream(f)) {
            ByteArrayOutputStream b = new ByteArrayOutputStream((int) Math.max(1024, f.length()));
            byte[] part = new byte[1 << 16];
            for (int n; (n = in.read(part)) > 0; ) b.write(part, 0, n);
            return new String(b.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            return null;
        }
    }

    /** Keeps a text, or forgets it when it is null. The earlier text stays until the new one is complete. */
    @JavascriptInterface
    public synchronized boolean save(String name, String text) {
        File f = file(name);
        if (f == null || !folder.isDirectory() && !folder.mkdirs()) return false;
        File old = new File(f.getPath() + ".old");
        if (text == null) return (!f.exists() || f.delete()) & (!old.exists() || old.delete());
        File part = new File(f.getPath() + ".part");
        try (FileOutputStream o = new FileOutputStream(part)) {
            o.write(text.getBytes(StandardCharsets.UTF_8));
            o.getFD().sync();
        } catch (IOException e) {
            Log.e(MainActivity.TAG, "could not keep " + name, e);
            return false;
        }
        return part.renameTo(f);
    }

    @JavascriptInterface
    public void saveFile(String name, String text) {
        out.accept(new Letter(true, name, text));
    }

    @JavascriptInterface
    public void send(String name, String text) {
        out.accept(new Letter(false, name, text));
    }

    private File file(String name) {
        return name != null && name.matches("[a-z0-9-]{1,60}") ? new File(folder, name + ".json") : null;
    }
}
