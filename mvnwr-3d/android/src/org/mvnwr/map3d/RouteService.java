package org.mvnwr.map3d;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;

import java.io.File;
import java.io.IOException;
import java.util.Locale;

/**
 * Records a route. It goes on while the screen is off or another app is open; as long as it runs, Android shows its
 * message with the distance and the time. It ends only when the person ends it.
 */
public final class RouteService extends Service implements LocationListener {

    static final String START = "start";
    static final String PAUSE = "pause";
    static final String RESUME = "resume";
    static final String FINISH = "finish";
    static final String KIND = "kind";

    private static final String CHANNEL = "route";
    private static final int NOTICE = 7;
    private static final String PREFS = "route";
    private static final String CURRENT = "current";

    /** The route that is being recorded, or the last one that was. The page reads it through MainActivity. */
    static volatile RouteLog route;
    /** Why a route could not go on, for the page: "permission", "off", "storage", or null. */
    static volatile String trouble;
    /** Positions are coming in, or the recording is paused by the person and still in front. */
    static volatile boolean running;

    /** The phone's clock when this program was started; a clock that is set anew in the middle of a route changes nothing. */
    private static final long CLOCK = System.currentTimeMillis() - SystemClock.elapsedRealtime();

    static long now() {
        return CLOCK + SystemClock.elapsedRealtime();
    }

    private final Handler ui = new Handler(Looper.getMainLooper());
    private LocationManager locations;
    private PowerManager.WakeLock awake;
    private boolean listening;
    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            show();
            ui.postDelayed(this, 10_000);
        }
    };

    static void send(Context c, String what, String kind) {
        Intent i = new Intent(c, RouteService.class).setAction(what).putExtra(KIND, kind);
        if (START.equals(what)) c.startForegroundService(i);
        else c.startService(i);
    }

    /** The unfinished route after the app was ended in the middle of it, if there is one. For the page, which may be opened long afterwards. */
    static RouteLog unfinished(Context c) {
        return unfinished(c, false);
    }

    /** `atOnce`: Android itself has started the recording again, a moment after it was ended. */
    private static synchronized RouteLog unfinished(Context c, boolean atOnce) {
        RouteLog r = route;
        if (r != null) return r.isFinished() ? null : r;
        String id = c.getSharedPreferences(PREFS, MODE_PRIVATE).getString(CURRENT, null);
        File f = id == null ? null : new File(RouteLog.folder(c.getFilesDir()), id + ".csv");
        if (f == null || !f.isFile()) return null;
        try {
            r = RouteLog.open(f);
        } catch (IOException e) {
            Log.w(MainActivity.TAG, "could not read the route " + id, e);
            return null;
        }
        if (r.isFinished()) return null;
        // The phone was off, or Android has ended the app long ago: the route stopped with its last position. The person decides how it goes on.
        if (!atOnce && !r.isPaused() && now() - r.lastTime() > 30 * 60_000L) r.pause(r.lastTime() + 1000);
        route = r;
        return r;
    }

    /** Up to Android 11 the battery saver stops the satellites when the screen goes dark. */
    static boolean saves(Context c) {
        PowerManager p = c.getSystemService(PowerManager.class);
        if (Build.VERSION.SDK_INT >= 31 || !p.isPowerSaveMode()) return false;
        if (Build.VERSION.SDK_INT < 28) return true;
        int mode = p.getLocationPowerSaveMode();
        return mode == PowerManager.LOCATION_MODE_GPS_DISABLED_WHEN_SCREEN_OFF || mode == PowerManager.LOCATION_MODE_ALL_DISABLED_WHEN_SCREEN_OFF
                || mode == PowerManager.LOCATION_MODE_THROTTLE_REQUESTS_WHEN_SCREEN_OFF;
    }

    static boolean allowed(Context c) {
        return c.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        locations = getSystemService(LocationManager.class);
        NotificationChannel ch = new NotificationChannel(CHANNEL, getString(R.string.route_channel), NotificationManager.IMPORTANCE_LOW);
        ch.setShowBadge(false);
        getSystemService(NotificationManager.class).createNotificationChannel(ch);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String what = intent == null ? START : intent.getAction(); // without an intent, Android has started the service again
        long now = now();
        try {
            if (START.equals(what) && intent != null) goInFront(); // first of all: Android ends an app that does not do this after a start
            RouteLog r = unfinished(this, intent == null);
            if (START.equals(what)) {
                if (r == null) {
                    if (intent == null) return stop();
                    r = RouteLog.create(RouteLog.folder(getFilesDir()), intent.getStringExtra(KIND), now);
                    getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(CURRENT, r.id).apply();
                    route = r;
                } else if (!running && !r.isPaused() && now - r.lastTime() > 120_000) { // nothing was recorded in between
                    r.pause(r.lastTime() + 1000);
                    r.resume(now);
                }
                trouble = null;
                goInFront();
                if (r.isPaused()) running = true;
                else listen();
            } else if (r == null) {
                return stop();
            } else if (PAUSE.equals(what)) {
                r.pause(now);
                quiet(); // no need for the satellites during a pause
                show();
            } else if (RESUME.equals(what)) {
                r.resume(now);
                goInFront();
                listen();
            } else if (FINISH.equals(what)) {
                r.finish(now);
                getSharedPreferences(PREFS, MODE_PRIVATE).edit().remove(CURRENT).apply();
                return stop();
            }
        } catch (SecurityException e) { // the permission is gone, or Android does not let the service start from the background
            Log.w(MainActivity.TAG, "the route cannot go on now", e);
            trouble = allowed(this) ? null : "permission"; // without a trouble the page starts it again as soon as the app is in front
            return stop();
        } catch (IOException | IllegalStateException e) {
            Log.e(MainActivity.TAG, "the route cannot go on now", e);
            trouble = e instanceof IOException ? "storage" : null;
            return stop();
        }
        return START_STICKY;
    }

    private int stop() {
        quiet();
        running = false;
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        quiet();
        running = false;
        super.onDestroy();
    }

    private void goInFront() {
        Notification n = notice();
        if (Build.VERSION.SDK_INT >= 29) startForeground(NOTICE, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
        else startForeground(NOTICE, n);
    }

    private void listen() {
        if (listening) return;
        if (!allowed(this)) throw new SecurityException("no permission for the exact position");
        String by = locations.getAllProviders().contains(LocationManager.GPS_PROVIDER) ? LocationManager.GPS_PROVIDER : LocationManager.NETWORK_PROVIDER;
        locations.requestLocationUpdates(by, 1000, 0, this, Looper.getMainLooper());
        listening = running = true;
        if (!locations.isProviderEnabled(by)) trouble = "off";
        if (awake == null) {
            awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "MNValley:route");
            awake.setReferenceCounted(false);
        }
        awake.acquire(24 * 3600_000L);
        ui.removeCallbacks(tick);
        ui.postDelayed(tick, 3000);
    }

    private void quiet() {
        ui.removeCallbacks(tick);
        if (listening) locations.removeUpdates(this);
        listening = false;
        if (awake != null && awake.isHeld()) awake.release();
    }

    // ---- positions ----

    @Override
    public void onLocationChanged(Location l) {
        RouteLog r = route;
        if (r == null || r.isFinished()) return;
        double height = Double.NaN;
        if (Build.VERSION.SDK_INT >= 34 && l.hasMslAltitude()) height = l.getMslAltitudeMeters();
        else if (l.hasAltitude()) height = l.getAltitude() + 28; // the satellites count from a smooth model of the earth, which in Minnesota lies about 28 m above sea level
        // The satellites have a clock of their own; the time since the phone was switched on is the same for all.
        r.add(CLOCK + l.getElapsedRealtimeNanos() / 1_000_000, l.getLatitude(), l.getLongitude(), height, l.hasAccuracy() ? l.getAccuracy() : 20, l.hasSpeed() ? l.getSpeed() : Float.NaN);
        trouble = r.isLossy() ? "storage" : null; // without room the way goes on in memory; the page says so
    }

    @Override
    public void onProviderEnabled(String provider) {
        if ("off".equals(trouble)) trouble = null;
    }

    @Override
    public void onProviderDisabled(String provider) {
        trouble = "off";
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onStatusChanged(String provider, int status, Bundle extras) { // Android 8 and 9 still call this
    }

    // ---- the message ----

    private void show() {
        if (route != null && !route.isFinished()) getSystemService(NotificationManager.class).notify(NOTICE, notice());
    }

    private Notification notice() {
        RouteLog r = route;
        boolean paused = r != null && r.isPaused();
        double miles = r == null ? 0 : r.metres() / 1609.344;
        long minutes = r == null ? 0 : r.elapsed(now()) / 60_000;
        String time = minutes < 60 ? getResources().getQuantityString(R.plurals.route_minutes, (int) minutes, (int) minutes) : String.format(Locale.US, "%d:%02d", minutes / 60, minutes % 60);
        String words = getString(R.string.route_words, String.format(Locale.US, miles < 10 ? "%.2f" : "%.1f", miles), time);
        if ("off".equals(trouble)) words = getString(R.string.route_location_off);
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_route)
                .setContentTitle(getString(paused ? R.string.route_paused : R.string.route_running))
                .setContentText(words)
                .setContentIntent(open)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setCategory(Notification.CATEGORY_SERVICE)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .addAction(button(paused ? RESUME : PAUSE, paused ? R.string.route_resume : R.string.route_pause))
                .build();
    }

    private Notification.Action button(String what, int words) {
        PendingIntent p = PendingIntent.getService(this, what.hashCode(), new Intent(this, RouteService.class).setAction(what), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Action.Builder(Icon.createWithResource(this, R.drawable.ic_route), getString(words), p).build();
    }
}
