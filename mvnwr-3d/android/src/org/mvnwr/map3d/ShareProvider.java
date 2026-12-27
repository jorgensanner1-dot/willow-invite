package org.mvnwr.map3d;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

/**
 * Hands one file to the app that the person has chosen in Android's own "send" window. No other app can ask for it: the
 * provider is not exported, and Android gives the chosen app the right to read this one address only.
 */
public final class ShareProvider extends ContentProvider {

    private static final String AUTHORITY = "org.mvnwr.map3d.share";

    /** Writes the text into a file that can be handed over, and returns its name. */
    static String put(Context c, String name, String text) throws IOException {
        File folder = folder(c);
        File[] old = folder.listFiles();
        if (old != null) for (File f : old) if (System.currentTimeMillis() - f.lastModified() > 3600_000 && !f.delete()) break;
        String safe = name.replaceAll("[^A-Za-z0-9._ -]", "_");
        try (FileOutputStream out = new FileOutputStream(new File(folder, safe))) {
            out.write(text.getBytes(StandardCharsets.UTF_8));
        }
        return safe;
    }

    static Uri address(String name) {
        return new Uri.Builder().scheme("content").authority(AUTHORITY).appendPath(name).build();
    }

    static File file(Context c, String name) throws IOException {
        return new File(folder(c), name);
    }

    private static File folder(Context c) throws IOException {
        File f = new File(c.getCacheDir(), "send");
        if (!f.isDirectory() && !f.mkdirs()) throw new IOException("no folder for files to send");
        return f;
    }

    private File file(Uri u) throws FileNotFoundException {
        String name = u.getLastPathSegment();
        try {
            if (name != null && name.matches("[A-Za-z0-9._ -]+") && !name.startsWith(".") && getContext() != null) {
                File f = new File(folder(getContext()), name);
                if (f.isFile()) return f;
            }
        } catch (IOException e) {
            throw new FileNotFoundException(e.getMessage());
        }
        throw new FileNotFoundException(String.valueOf(name));
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) throw new FileNotFoundException("read only");
        return ParcelFileDescriptor.open(file(u), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public String getType(Uri u) {
        String name = String.valueOf(u.getLastPathSegment());
        return name.endsWith(".gpx") ? "application/gpx+xml" : "application/octet-stream";
    }

    @Override
    public Cursor query(Uri u, String[] projection, String selection, String[] args, String order) {
        MatrixCursor c = new MatrixCursor(new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        try {
            File f = file(u);
            c.addRow(new Object[] {f.getName(), f.length()});
        } catch (FileNotFoundException e) {
            return c;
        }
        return c;
    }

    @Override
    public Uri insert(Uri u, ContentValues v) {
        return null;
    }

    @Override
    public int delete(Uri u, String s, String[] a) {
        return 0;
    }

    @Override
    public int update(Uri u, ContentValues v, String s, String[] a) {
        return 0;
    }
}
