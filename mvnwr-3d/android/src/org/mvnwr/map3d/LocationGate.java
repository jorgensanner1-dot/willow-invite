package org.mvnwr.map3d;

import static android.Manifest.permission.ACCESS_COARSE_LOCATION;
import static android.Manifest.permission.ACCESS_FINE_LOCATION;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;
import android.webkit.GeolocationPermissions;

import java.util.ArrayList;
import java.util.List;

/**
 * Decides, each time the page calls navigator.geolocation, whether it gets the position.
 *
 * The page always gets an answer: the position, or error code 1 (refused, or location is turned off on the phone).
 * Nothing is remembered inside WebView (retain = false), so a change made in the phone's settings counts at the next try.
 */
final class LocationGate {

    static final int REQUEST = 1;

    private static final String[] BOTH = {ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION};
    private static final String PREFS = "location";
    private static final String REFUSED_FOR_GOOD = "refused_for_good";

    /** Android answers without showing its question when the user has refused for good; nobody can tap that fast. */
    private static final long TOO_FAST_FOR_A_PERSON_MS = 800;

    private final Activity activity;
    private final List<String> origins = new ArrayList<>();
    private final List<GeolocationPermissions.Callback> waiting = new ArrayList<>();
    private boolean asking;
    private boolean askedForPrecise;
    private boolean mayExplainBefore;
    private long askedAt;
    private AlertDialog dialog;

    LocationGate(Activity activity) {
        this.activity = activity;
    }

    /** The page asks for a position. */
    void ask(String origin, GeolocationPermissions.Callback callback) {
        if (!AssetSite.isOurs(Uri.parse(origin))) {
            callback.invoke(origin, false, false);
            return;
        }
        origins.add(origin);
        waiting.add(callback);
        if (asking) return; // the question is on the screen already; its answer serves both

        boolean precise = granted(ACCESS_FINE_LOCATION);
        boolean approximate = granted(ACCESS_COARSE_LOCATION);
        if (precise || (approximate && askedForPrecise)) {
            finish(true);
            return;
        }
        // With "approximate" only, Android draws a position anywhere within about 2 km. Ask once per start whether the
        // precise one is allowed; Android itself stops showing that question after two refusals.
        askedForPrecise = approximate;
        asking = true;
        mayExplainBefore = mayExplain();
        askedAt = SystemClock.elapsedRealtime();
        activity.requestPermissions(BOTH, REQUEST);
    }

    /** The user, or Android in the user's name, has answered. */
    void onAnswer() {
        if (!asking) return;
        asking = false;
        boolean quick = SystemClock.elapsedRealtime() - askedAt < TOO_FAST_FOR_A_PERSON_MS;
        boolean allowed = granted(ACCESS_FINE_LOCATION) || granted(ACCESS_COARSE_LOCATION);
        SharedPreferences prefs = activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (allowed) {
            askedForPrecise = true; // "approximate" is what the user wants: do not ask again before the next start
            prefs.edit().remove(REFUSED_FOR_GOOD).apply();
            finish(true);
            return;
        }
        boolean mayExplainNow = mayExplain();
        boolean wasRefusedForGood = !mayExplainNow && !mayExplainBefore && (quick || prefs.getBoolean(REFUSED_FOR_GOOD, false));
        // From "may still be asked" to "may not": the user has just refused for the last time. Do not argue now, but
        // remember it, because from the next try on Android shows nothing and the user would see a button without effect.
        if (mayExplainBefore && !mayExplainNow) prefs.edit().putBoolean(REFUSED_FOR_GOOD, true).apply();
        finish(false);
        if (wasRefusedForGood) {
            show(R.string.location_refused_title, R.string.location_refused_text,
                    new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", activity.getPackageName(), null)));
        }
    }

    /** The page was closed or loaded again; WebView no longer waits for an answer. */
    void forget() {
        origins.clear();
        waiting.clear();
    }

    void close() {
        forget();
        if (dialog != null) dialog.dismiss();
        dialog = null;
    }

    private void finish(boolean allowed) {
        if (allowed && !switchedOn()) {
            // Without this the page would wait for a position that never comes.
            allowed = false;
            if (!waiting.isEmpty()) {
                show(R.string.location_off_title, R.string.location_off_text, new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS));
            }
        }
        List<String> o = new ArrayList<>(origins);
        List<GeolocationPermissions.Callback> w = new ArrayList<>(waiting);
        forget();
        for (int i = 0; i < w.size(); i++) w.get(i).invoke(o.get(i), allowed, false);
    }

    private boolean granted(String permission) {
        return activity.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean mayExplain() {
        return activity.shouldShowRequestPermissionRationale(ACCESS_FINE_LOCATION)
                || activity.shouldShowRequestPermissionRationale(ACCESS_COARSE_LOCATION);
    }

    @SuppressWarnings("deprecation")
    private boolean switchedOn() {
        if (Build.VERSION.SDK_INT >= 28) {
            LocationManager m = activity.getSystemService(LocationManager.class);
            return m != null && m.isLocationEnabled();
        }
        return Settings.Secure.getInt(activity.getContentResolver(), Settings.Secure.LOCATION_MODE,
                Settings.Secure.LOCATION_MODE_OFF) != Settings.Secure.LOCATION_MODE_OFF;
    }

    private void show(int title, int text, Intent settings) {
        if (activity.isFinishing() || (dialog != null && dialog.isShowing())) return;
        boolean light = MainActivity.inLook(activity).getResources().getBoolean(R.bool.light);
        dialog = new AlertDialog.Builder(activity, light
                ? android.R.style.Theme_DeviceDefault_Light_Dialog_Alert : android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle(title)
                .setMessage(text)
                .setPositiveButton(R.string.open_settings, (d, which) -> MainActivity.open(activity, settings))
                .setNegativeButton(R.string.not_now, null)
                .show();
    }
}
