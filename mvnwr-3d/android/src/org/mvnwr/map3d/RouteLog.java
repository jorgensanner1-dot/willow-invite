package org.mvnwr.map3d;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.RandomAccessFile;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * One recorded route: its points, its length and its times. Every point is written to a file at once, so that nothing is
 * lost when the phone runs out of power or Android ends the app.
 *
 * The file is plain text. First line: "1,walk,1798380000000" (format, kind, begin). Then one line for each point,
 * "time,lat,lon,height,accuracy,speed", and lines "P,time" and "R,time" for a pause and its end, "J,time" where the phone
 * found itself somewhere else at once, and "F,time" at the finish.
 */
final class RouteLog {

    /** Positions that are less certain than this are not used. */
    private static final double WORST = 35;

    static final class Point {
        final long time;
        final double lat;
        final double lon;
        final double height; // metres above sea level as the phone knows it, NaN when it does not
        final float accuracy;
        final float speed;
        final int part; // grows after every pause, so that no line is drawn across one

        Point(long time, double lat, double lon, double height, float accuracy, float speed, int part) {
            this.time = time;
            this.lat = lat;
            this.lon = lon;
            this.height = height;
            this.accuracy = accuracy;
            this.speed = speed;
            this.part = part;
        }
    }

    final String id;
    final String kind;
    final long begin;
    private final File file;
    private final List<Point> points = new ArrayList<>();
    private int part;
    private double metres;
    private long moving; // milliseconds in which the person was under way
    private long paused; // milliseconds of finished pauses
    private long pausedAt; // 0 when not paused
    private long finishedAt;
    private float lastAccuracy = Float.NaN;
    private long lastHeard; // when the last position came, used or not
    private Point jump; // a position far away, waiting for a second one that agrees with it
    private int era; // grows when a wrong beginning is thrown away, so that the page forgets it too
    private Point heard; // the last position that was believed, also when it was not kept because the person stood still
    private boolean lossy; // something could not be written: the route is complete only in memory
    private double smoothLat; // the way with the trembling of the positions taken out
    private double smoothLon;
    private double doubt; // how uncertain the smoothed position is, in square metres; 0 at the beginning of a part
    private long smoothTime;
    private float lately = Float.NaN; // the speed of the last few seconds

    private RouteLog(File file, String id, String kind, long begin) {
        this.file = file;
        this.id = id;
        this.kind = kind;
        this.begin = begin;
    }

    static File folder(File filesDir) {
        File f = new File(filesDir, "routes");
        if (!f.isDirectory() && !f.mkdirs()) throw new IllegalStateException("no folder for the routes");
        return f;
    }

    static RouteLog create(File folder, String kind, long now) throws IOException {
        String k = kind == null || !kind.matches("[a-z]{1,12}") ? "walk" : kind;
        String id = "r" + now;
        RouteLog r = new RouteLog(new File(folder, id + ".csv"), id, k, now);
        r.write("1," + k + "," + now);
        if (r.lossy) throw new IOException("no room for a route");
        return r;
    }

    /** Reads a route back, for example after Android has ended the app in the middle of it. Lines that were cut short are left out. */
    static RouteLog open(File file) throws IOException {
        try (BufferedReader in = new BufferedReader(new InputStreamReader(new FileInputStream(file), StandardCharsets.UTF_8))) {
            String first = in.readLine();
            String[] h = first == null ? new String[0] : first.split(",");
            if (h.length < 3 || !"1".equals(h[0])) throw new IOException("not a route: " + file.getName());
            String name = file.getName();
            RouteLog r = new RouteLog(file, name.substring(0, name.length() - 4), h[1], Long.parseLong(h[2]));
            String line;
            while ((line = in.readLine()) != null) {
                String[] p = line.split(",");
                try {
                    if (p.length == 2 && "P".equals(p[0])) r.pause(Long.parseLong(p[1]), false);
                    else if (p.length == 2 && "R".equals(p[0])) r.resume(Long.parseLong(p[1]), false);
                    else if (p.length == 2 && "J".equals(p[0])) r.elsewhere();
                    else if (p.length == 2 && "F".equals(p[0])) r.finish(Long.parseLong(p[1]), false);
                    else if (p.length == 6) {
                        r.take(new Point(Long.parseLong(p[0]), Double.parseDouble(p[1]), Double.parseDouble(p[2]),
                                Double.parseDouble(p[3]), Float.parseFloat(p[4]), Float.parseFloat(p[5]), r.part));
                    }
                } catch (NumberFormatException e) {
                    continue; // the last line of a file that was cut short
                }
            }
            if (!endsWithNewLine(file)) r.write(""); // the last line was cut short: what follows gets a line of its own
            return r;
        }
    }

    private static boolean endsWithNewLine(File file) throws IOException {
        try (RandomAccessFile f = new RandomAccessFile(file, "r")) {
            if (f.length() == 0) return true;
            f.seek(f.length() - 1);
            return f.read() == '\n';
        }
    }

    // ---- what happens on the way ----

    /** A new position; height and speed are NaN when the phone does not know them. Returns true when it belongs to the route. */
    synchronized boolean add(long time, double lat, double lon, double height, float accuracy, float speed) {
        lastAccuracy = accuracy;
        if (!(accuracy <= WORST)) return false;
        lastHeard = time;
        if (pausedAt != 0 || finishedAt != 0 || time <= begin - 5000) return false;
        Point last = lastOfPart();
        Point raw = new Point(time, lat, lon, height, accuracy, speed, part);
        if (last != null) {
            Point from = heard != null && heard.part == part && heard.time >= last.time ? heard : last;
            if (time <= from.time) return false;
            // A single position far away is an error of the phone. When the next one agrees with it, it was true.
            double leap = distance(from, raw);
            if (leap / ((time - from.time) / 1000.0) > fastest() && leap > 3 * accuracy) {
                Point before = jump;
                jump = raw;
                if (before == null || time <= before.time || distance(before, raw) / ((time - before.time) / 1000.0) > fastest()) return false;
                elsewhere();
                write("J," + time);
                last = null;
            }
        }
        jump = null;
        heard = new Point(time, lat, lon, height, accuracy, speed, part);
        smooth(raw);
        if (!Float.isNaN(speed)) lately = Float.isNaN(lately) ? speed : lately * 0.7f + speed * 0.3f;
        else if (!Float.isNaN(lately)) lately *= 0.7f; // some phones give no speed at all while they stand still
        Point now = new Point(time, smoothLat, smoothLon, height, accuracy, speed, part);
        if (last != null) {
            double d = distance(last, now);
            // Standing still, a position wanders by a few metres; that is not a way. The speed comes from the satellites' signal itself and knows better.
            boolean rests = lately < 0.4 && d < Math.max(15, accuracy * 2);
            if (rests || d < 3) return false;
        }
        take(now);
        write(String.format(Locale.ROOT, "%d,%.7f,%.7f,%.1f,%.1f,%.2f", time, now.lat, now.lon, height, accuracy, speed));
        return true;
    }

    /**
     * The phone is somewhere else at once, which nobody can be: one of the two places was wrong. The way between them does not count.
     * Right after the start it was the first place, for example the one where the phone was used the last time.
     */
    private void elsewhere() {
        if (part == 0 && points.size() < 15) {
            points.clear();
            metres = 0;
            moving = 0;
            era++;
        } else {
            part++;
        }
        doubt = 0;
    }

    /** A Kalman filter for a position: an uncertain new one moves the point less than a certain one. */
    private void smooth(Point p) {
        double r = Math.max(9, p.accuracy * p.accuracy);
        if (doubt == 0) {
            smoothLat = p.lat;
            smoothLon = p.lon;
            doubt = r;
        } else {
            double pace = Float.isNaN(p.speed) ? 2 : Math.max(1, p.speed); // metres a second that the person may have gone since
            doubt += (p.time - smoothTime) / 1000.0 * pace * pace * 2;
            double k = doubt / (doubt + r);
            smoothLat += k * (p.lat - smoothLat);
            smoothLon += k * (p.lon - smoothLon);
            doubt *= 1 - k;
        }
        smoothTime = p.time;
    }

    private void take(Point p) {
        Point last = lastOfPart();
        if (last != null) {
            double d = distance(last, p);
            long t = p.time - last.time;
            double mean = (last.speed + p.speed) / 2; // NaN when one of them is not known
            // On short stretches speed times time is more exact than the distance of two trembling points, as long as both roughly agree.
            metres += mean > 0.5 && t <= 10_000 ? Math.max(0.6 * d, Math.min(1.25 * d + 2, mean * t / 1000)) : d;
            moving += t <= 15_000 ? t : Math.min(t, (long) (d / (mean > 0.5 ? mean : 1.2) * 1000)); // a longer rest is not moving time
        }
        points.add(p);
        lastHeard = Math.max(lastHeard, p.time);
        lastAccuracy = p.accuracy;
    }

    private Point lastOfPart() {
        Point p = points.isEmpty() ? null : points.get(points.size() - 1);
        return p != null && p.part == part ? p : null;
    }

    /** Metres a second that nobody exceeds this way. */
    private double fastest() {
        return "bike".equals(kind) ? 28 : "other".equals(kind) ? 60 : 11;
    }

    synchronized void pause(long now) {
        pause(now, true);
    }

    private void pause(long now, boolean keep) {
        if (pausedAt != 0 || finishedAt != 0) return;
        pausedAt = now;
        if (keep) write("P," + now);
    }

    synchronized void resume(long now) {
        resume(now, true);
    }

    private void resume(long now, boolean keep) {
        if (pausedAt == 0 || finishedAt != 0) return;
        paused += Math.max(0, now - pausedAt);
        pausedAt = 0;
        part++;
        jump = null;
        doubt = 0;
        if (keep) write("R," + now);
    }

    synchronized void finish(long now) {
        finish(now, true);
    }

    private void finish(long now, boolean keep) {
        if (finishedAt != 0) return;
        finishedAt = pausedAt != 0 ? pausedAt : now; // a pause at the end does not belong to the route
        pausedAt = 0;
        if (keep) write("F," + now);
    }

    // ---- numbers ----

    synchronized boolean isPaused() {
        return pausedAt != 0;
    }

    synchronized boolean isFinished() {
        return finishedAt != 0;
    }

    /** The time of the last position, or of the beginning when none has come. */
    synchronized long lastTime() {
        return points.isEmpty() ? begin : points.get(points.size() - 1).time;
    }

    synchronized double metres() {
        return metres;
    }

    /** Milliseconds since the beginning, without the pauses. */
    synchronized long elapsed(long now) {
        long end = finishedAt != 0 ? finishedAt : pausedAt != 0 ? pausedAt : now;
        return Math.max(0, end - begin - paused);
    }

    synchronized int size() {
        return points.size();
    }

    /** Everything the page needs. `from` is the number of points that it has already. */
    synchronized String json(int from, long now) {
        StringBuilder b = new StringBuilder(256 + Math.max(0, points.size() - from) * 60);
        b.append(String.format(Locale.ROOT,
                "{\"id\":\"%s\",\"kind\":\"%s\",\"begin\":%d,\"metres\":%.1f,\"moving\":%d,\"elapsed\":%d,\"paused\":%b,\"finished\":%d,\"era\":%d,\"count\":%d,\"accuracy\":%s,\"silent\":%d,\"points\":[",
                id, kind, begin, metres, moving, elapsed(now), pausedAt != 0, finishedAt, era, points.size(),
                Float.isNaN(lastAccuracy) ? "null" : String.format(Locale.ROOT, "%.0f", lastAccuracy), lastHeard == 0 ? now - begin : Math.max(0, now - lastHeard)));
        for (int i = Math.max(0, from); i < points.size(); i++) {
            Point p = points.get(i);
            if (i > from) b.append(',');
            b.append(String.format(Locale.ROOT, "[%.7f,%.7f,%s,%d,%d]", p.lon, p.lat, Double.isNaN(p.height) ? "null" : String.format(Locale.ROOT, "%.1f", p.height), p.time, p.part));
        }
        return b.append("]}").toString();
    }

    static double distance(Point a, Point b) {
        double rad = Math.PI / 180;
        double x = (b.lon - a.lon) * Math.cos((a.lat + b.lat) / 2 * rad);
        return Math.hypot(x, b.lat - a.lat) * 111_195;
    }

    private void write(String line) {
        try (Writer w = new OutputStreamWriter(new FileOutputStream(file, true), StandardCharsets.UTF_8)) {
            w.write(line + "\n");
        } catch (IOException e) { // no space left, for example; the route goes on in memory
            lossy = true;
        }
    }

    synchronized boolean isLossy() {
        return lossy;
    }
}
