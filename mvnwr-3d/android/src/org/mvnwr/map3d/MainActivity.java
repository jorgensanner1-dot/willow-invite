package org.mvnwr.map3d;

import android.Manifest;
import android.annotation.SuppressLint;
import android.annotation.TargetApi;
import android.app.Activity;
import android.app.UiModeManager;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.os.SystemClock;
import android.provider.DocumentsContract;
import android.provider.Settings;
import android.util.Log;
import android.view.DisplayCutout;
import android.view.HapticFeedbackConstants;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The whole app: one full-screen WebView that shows the map page stored in the APK.
 *
 * What the page gets from here, and what it can do:
 *  - navigator.userAgent ends with " MVNWRApp/1.0".
 *  - CSS variables --inset-top, --inset-right, --inset-bottom and --inset-left on the root element: the space taken by the
 *    system bars and the camera cut-out, in CSS pixels. After each change the window gets an "insetschange" event.
 *    --letters is the letter size chosen on the phone (1 = normal, up to 1.3); all letters of the page grow with it.
 *    While the keyboard is open the page is shorter and --inset-bottom is 0.
 *  - window.appBack(): called for the back button and the back gesture. Return true when the page has used it (closed a
 *    panel); with anything else the app goes to the background.
 *  - navigator.geolocation: always ask with enableHighAccuracy: true, otherwise Android may use only mobile and Wi-Fi
 *    networks, and newer WebViews may answer with an error. Error code 1 means refused, or location is turned off.
 *  - Links: http, https, geo and tel leave the app; every other foreign address does nothing.
 *  - @media (prefers-color-scheme: dark) and matchMedia follow the phone's dark mode, also while the page is open.
 *  - <meta name="theme-color" content="#rrggbb">: light colour, dark clock and battery signs; dark colour, light ones.
 *    The page may change the colour at any time.
 *  - Optional: fetch('/shell?icons=light') or ('/shell?icons=dark') sets those signs without the colour.
 *  - Optional: fetch('/shell?back=0') while there is nothing to close, fetch('/shell?back=1') as soon as there is.
 *    Android 13 and later can then show its own preview of the home screen during the back gesture. A page that never
 *    does this is simply asked through appBack() each time.
 *  - Optional: fetch('/shell?awake=1') keeps the screen on, fetch('/shell?awake=0') lets it go dark again as usual.
 *  - Optional: fetch('/shell?look=dark'), light or auto: the look chosen in the page, so that the opening screen and the
 *    app's own windows have it too.
 *  - Optional: fetch('/shell?slider=top,bottom'), in CSS pixels, empty when there is none: across the screen at this height
 *    a finger moves a slider, and Android does not take the movement for its back gesture.
 *  - window.Keeper: keeps what the person makes, saves and sends files, see Keeper.java.
 *  - /photos/state, /photos/points and /photos/picture?id=…&video=0&size=320: the photos on this phone, see PhotoIndex.java.
 *    fetch('/shell?photos=ask') shows Android's question, photos=refresh looks for new ones, photos=settings opens the
 *    phone's page about this app, photo=ID&video=0 opens one in the phone's own gallery.
 *  - /route/state?from=N: the route that is being recorded, see RouteService.java. fetch('/shell?route=start&kind=walk'),
 *    then pause, resume and finish. /route/left lists finished routes that the page has not taken over yet,
 *    /route/read?id=… gives one of them, /shell?route=forget&id=… deletes it here, route=location opens the phone's settings for location.
 *  - fetch('/shell?buzz=1'): a short tremble, as an answer to a long press.
 *  - fetch('/shell?online=1') or 0: the person has switched maps from the internet on or off; /online/... gives pieces of them, see OnlineMaps.java.
 *  - The address ends with #calm after the map has stopped several times: the page should start with its simplest view.
 *  - Save what matters (map position, choices) in localStorage or after the # of the address: Android may stop the page
 *    while the app is in the background. The app then loads it again, with the same part after the #.
 */
public final class MainActivity extends Activity {

    static final String TAG = "MVNWR";

    private static final String USER_AGENT_SUFFIX = " MVNWRApp/1.0";
    private static final String STATE_URL = "url";
    private static final String STATE_EVEN_IF_OLD = "evenIfOld";
    private static final String STATE_SECOND_TRY = "secondTry";
    private static final String STATE_LETTER = "letter";
    private static final String STATE_KIND = "kind";

    private static final String PREFS = "app";
    private static final String LOOK = "look";

    private static final int ASK_ROUTE = 3;
    private static final int PICK_FILE = 4;
    private static final int SAVE_FILE = 5;
    private static final int ASK_NOTICE = 6;

    /** Address of the optional messages from the page, see above. */
    private static final String SHELL_PATH = "/shell";

    /**
     * A page that has not appeared by then never will. This happens when Android kills the page's process while it is
     * still starting it, for example because memory is short: WebView may not be told, and then it waits for ever.
     */
    private static final long APPEAR_MS = 30_000;

    /** A page that does not answer the back button within this time is stuck; then back leaves the app. */
    private static final long BACK_ANSWER_MS = 4000;

    /** Does nothing after the given time: the app has been left by then, and the page must not close anything as well. */
    private static final String ASK_BACK =
            "(function(until){try{return Date.now()<until&&typeof window.appBack==='function'&&window.appBack()===true}"
            + "catch(e){console.error(e);return false}})(%d)";

    private static final String PUT_INSETS =
            "(function(t,r,b,l,z){function put(){var e=document.documentElement;if(!e)return false;var s=e.style;"
            + "s.setProperty('--inset-top',t+'px');s.setProperty('--inset-right',r+'px');"
            + "s.setProperty('--inset-bottom',b+'px');s.setProperty('--inset-left',l+'px');s.setProperty('--letters',z);"
            + "window.dispatchEvent(new Event('insetschange'));return true}"
            + "if(!put())new MutationObserver(function(m,o){if(put())o.disconnect()}).observe(document,{childList:true})})(%s,%s,%s,%s,%s)";

    private static final String READ_THEME_COLOR =
            "(function(){var m=document.querySelector('meta[name=\"theme-color\"]');return m?m.content:''})()";

    /** Once per page: tells the app each time the page changes its theme colour. */
    private static final String WATCH_THEME_COLOR =
            "(function(){var m=document.querySelector('meta[name=\"theme-color\"]');if(!m||m.watched)return;m.watched=true;"
            + "new MutationObserver(function(){fetch('" + SHELL_PATH + "?color='+encodeURIComponent(m.content)).catch(function(){})})"
            + ".observe(m,{attributes:true,attributeFilter:['content']})})()";

    private final Handler ui = new Handler(Looper.getMainLooper());
    private AssetSite site;
    private OnlineMaps online;
    private LocationGate location;
    private PhotoIndex photos;
    private Keeper keeper;
    private volatile boolean askingForPhotos;
    private volatile boolean askingForRoute;
    private String routeKind; // what the person wants to record, while Android asks for the permission
    private String letter; // the file that waits for a place to be saved, see ShareProvider
    private ValueCallback<Uri[]> picked; // the page waits for a file
    private FrameLayout root;

    /** Null while there is no page: before the first start, after its process was killed, or when WebView is missing. */
    private WebView web;
    private boolean appeared; // the page in "web" has been seen
    private long startedAt; // when "web" was made
    private String url = AssetSite.START;
    private boolean evenIfOld; // the user has pressed "Try anyway"
    private boolean secondTry; // the app has started itself again, because no page had appeared
    private boolean visible;
    private boolean inFront;
    private Runnable message; // shows the message again that takes the place of the page now

    private int insetTop, insetRight, insetBottom, insetLeft;
    private Object backHook; // android.window.OnBackInvokedCallback, which only exists on Android 13 and later
    private boolean backHooked;
    private Runnable backTimeout;
    private final long[] lastLosses = new long[3];

    private final Runnable noPage = () -> {
        Log.w(TAG, "no page has appeared");
        if (secondTry) showStopped();
        else restart(true);
    };

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Bundle before = state != null ? state : getIntent().getExtras(); // from Android, or from restart()
        if (before != null) {
            url = ownPage(before.getString(STATE_URL));
            evenIfOld = before.getBoolean(STATE_EVEN_IF_OLD);
            secondTry = before.getBoolean(STATE_SECOND_TRY);
            letter = before.getString(STATE_LETTER);
            routeKind = before.getString(STATE_KIND);
        }
        site = new AssetSite(this);
        location = new LocationGate(this);
        photos = new PhotoIndex(this);
        online = new OnlineMaps(this);
        keeper = new Keeper(getFilesDir(), l -> ui.post(() -> handOver(l)));
        root = new FrameLayout(this);
        root.setOnApplyWindowInsetsListener((v, insets) -> onInsets(insets));
        setContentView(root);
        drawBehindSystemBars();
        paintBackground();
        if (Build.VERSION.SDK_INT >= 33) backHook = Api33.newHook(this);
        hookBack(true);
    }

    @Override
    protected void onStart() {
        super.onStart();
        visible = true;
        boolean other = site.findMap(); // the map of all Minnesota may have been installed in the meantime
        if (web != null) {
            web.onResume();
            if (other) web.reload();
        } else root.post(this::startMapIfNeeded); // the first start, or the page's process was killed while the app was in the background
    }

    @Override
    protected void onResume() {
        super.onResume();
        inFront = true;
        waitForPage();
    }

    @Override
    protected void onPause() {
        inFront = false;
        ui.removeCallbacks(noPage);
        super.onPause();
    }

    @Override
    protected void onStop() {
        visible = false;
        // Stops drawing, animations and position updates. Not in onPause: there the map can still be in view, for
        // example behind the permission question or beside another app on a split screen.
        if (web != null) web.onPause();
        super.onStop();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        rememberPage();
        out.putString(STATE_URL, url);
        out.putBoolean(STATE_EVEN_IF_OLD, evenIfOld);
        out.putBoolean(STATE_SECOND_TRY, secondTry);
        out.putString(STATE_LETTER, letter);
        out.putString(STATE_KIND, routeKind);
    }

    @Override
    protected void onDestroy() {
        location.close();
        dropPage();
        super.onDestroy();
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c); // rotation, folding, split screen, display size, dark mode: the page stays and adapts
        paintBackground();
        if (web != null) web.getSettings().setTextZoom(textZoom(c));
        if (message != null) message.run();
        root.requestApplyInsets();
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        if (request == LocationGate.REQUEST) location.onAnswer();
        else if (request == PhotoIndex.REQUEST) {
            askingForPhotos = false;
            photos.refresh();
        } else if (request == ASK_ROUTE) {
            askingForRoute = false;
            if (RouteService.allowed(this)) startRoute(routeKind);
            else RouteService.trouble = "permission";
        }
    }

    // ---- photos, routes and files --------------------------------------------------------------------------------------

    private void onPhotos(String what) {
        switch (what) {
            case "ask":
                if ("yes".equals(photos.allowed())) {
                    photos.refresh();
                } else {
                    askingForPhotos = true;
                    photos.ask(this);
                }
                break;
            case "refresh":
                photos.refresh();
                break;
            case "settings":
                open(this, new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null)));
                break;
            default:
        }
    }

    private void openPhoto(String id, boolean video) {
        try {
            open(this, new Intent(Intent.ACTION_VIEW).setDataAndType(PhotoIndex.uri(Long.parseLong(id), video), video ? "video/*" : "image/*")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        } catch (NumberFormatException e) {
            Log.w(TAG, "no such photo");
        }
    }

    private void onRoute(String what, String kind, String id) {
        if (RouteService.START.equals(what)) {
            startRoute(kind);
        } else if ("location".equals(what)) {
            open(this, new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS));
        } else if ("forget".equals(what)) {
            File f = id == null || !id.matches("r[0-9]+") ? null : new File(RouteLog.folder(getFilesDir()), id + ".csv");
            if (f != null && f.isFile() && !f.delete()) Log.w(TAG, "could not delete " + id);
        } else if (RouteService.unfinished(this) != null) {
            try {
                RouteService.send(this, what, null);
            } catch (IllegalStateException e) { // not from the background
                Log.w(TAG, "the route was not told to " + what, e);
            }
        }
    }

    private void startRoute(String kind) {
        SharedPreferences asked = getSharedPreferences("asked", MODE_PRIVATE);
        String notice = "android.permission.POST_NOTIFICATIONS"; // the message with the distance; the route is recorded without it too
        if (RouteService.allowed(this)) {
            RouteService.trouble = null;
            RouteService.send(this, RouteService.START, kind);
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(notice) != PackageManager.PERMISSION_GRANTED && !asked.getBoolean("notice", false)) {
                asked.edit().putBoolean("notice", true).apply();
                requestPermissions(new String[] {notice}, ASK_NOTICE);
            }
            return;
        }
        asked.edit().putBoolean("notice", true).apply();
        routeKind = kind;
        askingForRoute = true;
        String[] place = {Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION};
        String[] both = {place[0], place[1], notice};
        requestPermissions(Build.VERSION.SDK_INT >= 33 ? both : place, ASK_ROUTE);
    }

    /** Called on WebView's own threads. */
    private WebResourceResponse data(Uri u) {
        String path = String.valueOf(u.getPath());
        try {
            switch (path) {
                case "/photos/state":
                    return AssetSite.json(photos.state().replaceFirst("\\{", "{\"asking\":" + askingForPhotos + ","));
                case "/photos/points":
                    return AssetSite.json(photos.points());
                case "/photos/picture": {
                    byte[] b = photos.picture(Long.parseLong(u.getQueryParameter("id")), "1".equals(u.getQueryParameter("video")), Integer.parseInt(u.getQueryParameter("size")));
                    return b == null ? AssetSite.status(404, "Not Found") : new WebResourceResponse("image/jpeg", null, 200, "OK",
                            Collections.singletonMap("Cache-Control", "private, max-age=86400"), new ByteArrayInputStream(b));
                }
                case "/route/state": {
                    String from = u.getQueryParameter("from");
                    RouteLog r = RouteService.route != null ? RouteService.route : RouteService.unfinished(this);
                    String trouble = RouteService.trouble;
                    return AssetSite.json("{\"asking\":" + askingForRoute + ",\"running\":" + RouteService.running + ",\"trouble\":" + (trouble == null ? "null" : "\"" + trouble + "\"")
                            + ",\"route\":" + (r == null ? "null" : r.json(from == null ? 0 : Integer.parseInt(from), RouteService.now())) + ",\"saver\":" + RouteService.saves(this) + "}");
                }
                case "/route/left": {
                    String[] names = RouteLog.folder(getFilesDir()).list((folder, name) -> name.matches("r[0-9]+\\.csv"));
                    RouteLog now = RouteService.unfinished(this);
                    StringBuilder b = new StringBuilder("[");
                    for (String name : names == null ? new String[0] : names) {
                        String id = name.substring(0, name.length() - 4);
                        if (now == null || !now.id.equals(id)) b.append(b.length() > 1 ? "," : "").append('"').append(id).append('"');
                    }
                    return AssetSite.json(b.append(']').toString());
                }
                case "/route/read": {
                    String id = String.valueOf(u.getQueryParameter("id"));
                    if (!id.matches("r[0-9]+")) return AssetSite.status(404, "Not Found");
                    return AssetSite.json(RouteLog.open(new File(RouteLog.folder(getFilesDir()), id + ".csv")).json(0, RouteService.now()));
                }
                default:
                    return null;
            }
        } catch (IOException | RuntimeException e) {
            Log.w(TAG, "no answer to " + path, e);
            return AssetSite.status(404, "Not Found");
        }
    }

    /** A copy of notes and routes: into a file of the person's choice, or to another app. */
    private void handOver(Keeper.Letter l) {
        try {
            String name = ShareProvider.put(this, l.name, l.text); // in a file, because Android may end this app while its own window is open
            if (l.save) {
                if (letter != null) return; // the window to choose the place is open already
                letter = name;
                startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, l.name), SAVE_FILE);
            } else {
                Uri u = ShareProvider.address(name);
                Intent i = new Intent(Intent.ACTION_SEND).setType("application/gpx+xml").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                i.setClipData(ClipData.newRawUri(l.name, u));
                startActivity(Intent.createChooser(i, l.name));
            }
        } catch (IOException | RuntimeException e) {
            Log.w(TAG, "could not hand over " + l.name, e);
            if (l.save) letter = null;
            Toast.makeText(this, e instanceof IOException ? R.string.not_saved : R.string.no_app_for_link, Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent back) {
        super.onActivityResult(request, result, back);
        if (request == PICK_FILE && picked != null) {
            picked.onReceiveValue(result == RESULT_OK && back != null ? files(back) : null);
            picked = null;
        } else if (request == SAVE_FILE) {
            String name = letter;
            letter = null;
            Uri u = result == RESULT_OK && back != null ? back.getData() : null;
            if (u == null) return;
            new Thread(() -> { // the place may be somewhere slow, such as a memory card
                int words = R.string.not_saved;
                try {
                    if (name == null) throw new IOException("the text is gone");
                    try (InputStream in = new FileInputStream(ShareProvider.file(this, name)); OutputStream out = getContentResolver().openOutputStream(u, "wt")) {
                        byte[] part = new byte[1 << 16];
                        for (int n; (n = in.read(part)) > 0; ) out.write(part, 0, n);
                    }
                    words = R.string.saved;
                } catch (IOException | RuntimeException e) {
                    Log.w(TAG, "could not save " + name, e);
                    try { // Android has made the file already; an empty one would look like a copy of everything
                        DocumentsContract.deleteDocument(getContentResolver(), u);
                    } catch (IOException | RuntimeException f) {
                        Log.w(TAG, "the empty file stays", f);
                    }
                }
                int say = words;
                ui.post(() -> Toast.makeText(this, say, Toast.LENGTH_LONG).show());
            }).start();
        }
    }

    /** All files that were chosen; WebView's own parseResult() finds none when there are several. */
    private static Uri[] files(Intent back) {
        ClipData c = back.getClipData();
        if (c == null) return back.getData() == null ? null : new Uri[] {back.getData()};
        Uri[] u = new Uri[c.getItemCount()];
        for (int i = 0; i < u.length; i++) u[i] = c.getItemAt(i).getUri();
        return u;
    }

    // ---- the page ----------------------------------------------------------------------------------------------------

    /**
     * Comes through root.post(), so that Android draws the empty window in the colour of the page first. Making the WebView
     * takes a moment, and Android may remove its opening picture before that is done: the window would be black until then.
     */
    private void startMapIfNeeded() {
        if (visible && web == null && message == null) startMap();
    }

    private void startMapAnyway() {
        evenIfOld = true;
        startMap();
    }

    private void startMap() {
        root.removeAllViews();
        message = null;
        setBarIcons(inLook(this).getResources().getBoolean(R.bool.light)); // until the page says otherwise
        WebView w;
        try {
            w = new WebView(this);
        } catch (RuntimeException e) { // the WebView package is missing, turned off or being replaced
            Log.e(TAG, "no WebView", e);
            showMessage(getString(R.string.web_view_missing_text), R.string.open_play_store, this::openWebViewInStore,
                    R.string.try_anyway, this::startMapAnyway);
            return;
        }
        int have = chromeVersion(w.getSettings().getUserAgentString());
        int need = getResources().getInteger(R.integer.oldest_web_view);
        if (have > 0 && have < need && !evenIfOld) {
            w.destroy();
            showMessage(getString(R.string.web_view_old_text, have, need), R.string.open_play_store, this::openWebViewInStore,
                    R.string.try_anyway, this::startMapAnyway);
            return;
        }
        web = w;
        root.requestApplyInsets(); // the page fills the whole window, a message does not
        prepare(w);
        root.addView(w, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        w.loadUrl(url);
        w.requestFocus();
        startedAt = SystemClock.elapsedRealtime();
        waitForPage();
    }

    /** Only while the app is in front: it must not come back by itself when the user has left it. */
    private void waitForPage() {
        if (web == null || appeared || !inFront) return;
        long until = startedAt + (secondTry ? 3 * APPEAR_MS : APPEAR_MS); // more after a restart, in case the phone is just slow
        ui.removeCallbacks(noPage);
        ui.postDelayed(noPage, until - SystemClock.elapsedRealtime()); // at once when that time is over
    }

    @SuppressLint("SetJavaScriptEnabled")
    @SuppressWarnings("deprecation")
    private void prepare(WebView w) {
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setGeolocationEnabled(true);
        s.setUserAgentString(s.getUserAgentString() + USER_AGENT_SUFFIX);

        // Only the APK's own files. Maps from the internet are fetched by OnlineMaps.java; the page itself has no network.
        s.setBlockNetworkLoads(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSafeBrowsingEnabled(false);

        s.setUseWideViewPort(true); // obey <meta name="viewport">
        s.setLoadWithOverviewMode(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setTextZoom(textZoom(getResources().getConfiguration()));
        s.setSupportMultipleWindows(false); // links with target="_blank" then arrive in shouldOverrideUrlLoading too
        s.setJavaScriptCanOpenWindowsAutomatically(false);

        w.setBackgroundColor(inLook(this).getColor(R.color.paper));
        w.setOverScrollMode(View.OVER_SCROLL_NEVER);
        w.setVerticalScrollBarEnabled(false);
        w.setHorizontalScrollBarEnabled(false);
        w.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        w.addJavascriptInterface(keeper, "Keeper");
        w.setWebViewClient(new PageClient());
        w.setWebChromeClient(new PageChrome());
    }

    /** The letter size chosen in the phone's settings. Beyond 130 % the words of the page would no longer fit their places. */
    private static int textZoom(Configuration c) {
        return Math.max(85, Math.min(130, Math.round(100 * c.fontScale)));
    }

    private void rememberPage() {
        String now = web == null ? null : web.getUrl();
        if (now != null) url = ownPage(now);
    }

    /** The start page, with the part after # kept (a map position, for example), and never any other address. */
    private static String ownPage(String u) {
        int hash = u == null ? -1 : u.indexOf('#');
        return hash > 0 && u.startsWith(AssetSite.START) ? AssetSite.START + u.substring(hash) : AssetSite.START;
    }

    private void dropPage() {
        ui.removeCallbacks(noPage);
        appeared = false;
        location.forget();
        keepScreenOn(false);
        WebView w = web;
        web = null;
        if (w != null) {
            root.removeView(w);
            w.destroy();
        }
    }

    /** The page's process was killed: start it again, but not for ever. */
    private void pageLost() {
        rememberPage();
        dropPage();
        long now = SystemClock.elapsedRealtime();
        boolean tooOften = lastLosses[0] != 0 && now - lastLosses[0] < 120_000; // the fourth time within two minutes
        System.arraycopy(lastLosses, 1, lastLosses, 0, lastLosses.length - 1);
        lastLosses[lastLosses.length - 1] = now;
        if (tooOften) showStopped();
        else if (visible) startMap(); // else onStart does it, when the user comes back
    }

    private void showStopped() {
        dropPage();
        url = AssetSite.START + "#calm"; // the view that was open may have been too much for this phone
        showMessage(getString(R.string.stopped_text), R.string.start_again, () -> restart(false), 0, null);
    }

    /**
     * Starts the app anew, in a new process. A new WebView in this process would not do: all of them share one process for
     * their pages, and WebView keeps that one for the next WebView, even when it has died without WebView being told.
     */
    private void restart(boolean second) {
        rememberPage();
        startActivity(Intent.makeRestartActivityTask(getComponentName()).putExtra(STATE_URL, url)
                .putExtra(STATE_EVEN_IF_OLD, evenIfOld).putExtra(STATE_SECOND_TRY, second));
        Process.killProcess(Process.myPid());
    }

    private void pageAppeared(WebView w) {
        if (w == web) {
            appeared = true;
            secondTry = false;
            ui.removeCallbacks(noPage);
        }
        putInsets(w);
        w.evaluateJavascript(WATCH_THEME_COLOR, null);
    }

    private static int chromeVersion(String userAgent) {
        Matcher m = Pattern.compile("Chrome/(\\d+)").matcher(userAgent == null ? "" : userAgent);
        return m.find() ? Integer.parseInt(m.group(1)) : 0;
    }

    private final class PageClient extends WebViewClient {

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (AssetSite.isOurs(u) && SHELL_PATH.equals(u.getPath())) {
                String back = u.getQueryParameter("back");
                String icons = u.getQueryParameter("icons");
                String awake = u.getQueryParameter("awake");
                String color = u.getQueryParameter("color");
                String look = u.getQueryParameter("look");
                String slider = u.getQueryParameter("slider");
                String photo = u.getQueryParameter("photo");
                String about = u.getQueryParameter("photos");
                String route = u.getQueryParameter("route");
                String internet = u.getQueryParameter("online");
                if (internet != null) online.allow("1".equals(internet)); // at once: the page asks for the first pieces of a map right after this
                boolean video = "1".equals(u.getQueryParameter("video"));
                boolean buzz = u.getQueryParameter("buzz") != null;
                ui.post(() -> {
                    if (about != null) onPhotos(about);
                    if (photo != null) openPhoto(photo, video);
                    if (route != null) onRoute(route, u.getQueryParameter("kind"), u.getQueryParameter("id"));
                    if (buzz) root.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS);
                    onHint(back, icons, awake, color);
                    if (look != null) onLook(look);
                    if (slider != null) onSlider(slider);
                });
                return AssetSite.status(204, "No Content");
            }
            WebResourceResponse mine = AssetSite.isOurs(u) ? data(u) : null;
            if (mine == null && AssetSite.isOurs(u)) mine = online.answer(u);
            return mine != null ? mine : site.answer(request);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (AssetSite.isOurs(u)) return !site.has(u); // a broken link inside the app does nothing, instead of an empty page
            if (request.isForMainFrame()) openOutside(u);
            return true;
        }

        @Override
        public void onPageStarted(WebView v, String u, Bitmap icon) {
            location.forget();
            hookBack(true);
            keepScreenOn(false);
            onSlider("");
            putInsets(v);
        }

        @Override
        public void onPageCommitVisible(WebView v, String u) {
            pageAppeared(v);
        }

        @Override
        public void onPageFinished(WebView v, String u) {
            pageAppeared(v);
            v.evaluateJavascript(READ_THEME_COLOR, json -> {
                if (json != null) onThemeColor(json.replace("\"", ""));
            });
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
            Log.w(TAG, detail.didCrash() ? "the page's process crashed" : "the page's process was stopped to free memory");
            if (v == web) pageLost();
            return true;
        }
    }

    private final class PageChrome extends WebChromeClient {

        @Override
        public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
            location.ask(origin, callback);
        }

        @Override
        public void onGeolocationPermissionsHidePrompt() {
            location.forget();
        }

        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> callback, FileChooserParams wanted) {
            if (picked != null) picked.onReceiveValue(null);
            picked = callback;
            try {
                startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*") // Android does not know the type of a .gpx file
                        .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, wanted.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE), PICK_FILE);
            } catch (RuntimeException e) {
                Log.w(TAG, "no window to choose a file", e);
                picked = null;
                callback.onReceiveValue(null);
            }
            return true;
        }
    }

    private void onHint(String back, String icons, String awake, String color) {
        if (back != null) hookBack(!"0".equals(back));
        if (icons != null) setBarIcons(!"light".equals(icons));
        if (awake != null) keepScreenOn("1".equals(awake));
        if (color != null) onThemeColor(color);
    }

    private void onThemeColor(String css) {
        Boolean light = isLight(css);
        if (light != null) setBarIcons(light);
    }

    /** The look chosen in the page: "light", "dark", or "auto" for the one of the phone. */
    private void onLook(String look) {
        if (!"light".equals(look) && !"dark".equals(look)) look = "auto";
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(LOOK, look).apply();
        if (Build.VERSION.SDK_INT >= 31) {
            UiModeManager m = getSystemService(UiModeManager.class);
            if (m != null) {
                m.setApplicationNightMode("dark".equals(look) ? UiModeManager.MODE_NIGHT_YES
                        : "light".equals(look) ? UiModeManager.MODE_NIGHT_NO : UiModeManager.MODE_NIGHT_AUTO); // here "auto" means: as the phone
            }
        }
        paintBackground();
    }

    /** The resources in the look chosen in the page; before Android 12 the phone does not know about that choice. */
    static Context inLook(Activity a) {
        String look = a.getSharedPreferences(PREFS, MODE_PRIVATE).getString(LOOK, "auto");
        if ("auto".equals(look)) return a;
        Configuration c = new Configuration(a.getResources().getConfiguration());
        c.uiMode = (c.uiMode & ~Configuration.UI_MODE_NIGHT_MASK)
                | ("dark".equals(look) ? Configuration.UI_MODE_NIGHT_YES : Configuration.UI_MODE_NIGHT_NO);
        return a.createConfigurationContext(c);
    }

    /** "top,bottom" in CSS pixels, or empty. */
    private void onSlider(String band) {
        if (Build.VERSION.SDK_INT < 29) return;
        List<Rect> none = Collections.emptyList();
        try {
            String[] at = band.split(",");
            float dp = getResources().getDisplayMetrics().density;
            root.setSystemGestureExclusionRects(at.length != 2 ? none : Collections.singletonList(
                    new Rect(0, Math.round(Float.parseFloat(at[0]) * dp), root.getWidth(), Math.round(Float.parseFloat(at[1]) * dp))));
        } catch (NumberFormatException e) {
            root.setSystemGestureExclusionRects(none);
        }
    }

    /** For the time in which the map moves by itself. A page that starts again gives this up. In the background it has no effect. */
    private void keepScreenOn(boolean on) {
        if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    // ---- links -------------------------------------------------------------------------------------------------------

    private void openOutside(Uri u) {
        String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
        switch (scheme) {
            case "http":
            case "https":
                if (AssetSite.HOST.equalsIgnoreCase(u.getHost())) return;
                open(this, new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE));
                break;
            case "geo":
                open(this, new Intent(Intent.ACTION_VIEW, u));
                break;
            case "tel":
                open(this, new Intent(Intent.ACTION_DIAL, u)); // shows the number; the user presses "call"
                break;
            default:
                Log.i(TAG, "link of type " + scheme + " not opened");
        }
    }

    static void open(Activity from, Intent i) {
        try {
            from.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (RuntimeException e) { // no such app, or it may not be started
            Log.w(TAG, "nothing opened " + i.getAction(), e);
            Toast.makeText(from, R.string.no_app_for_link, Toast.LENGTH_LONG).show();
        }
    }

    private void openWebViewInStore() {
        PackageInfo p = WebView.getCurrentWebViewPackage();
        open(this, new Intent(Intent.ACTION_VIEW,
                Uri.parse("market://details?id=" + (p != null ? p.packageName : "com.google.android.webview"))));
    }

    // ---- back --------------------------------------------------------------------------------------------------------

    /** Android 13 and later: back button and back gesture arrive in a registered callback. */
    private void hookBack(boolean on) {
        if (Build.VERSION.SDK_INT < 33 || on == backHooked) return;
        backHooked = on;
        Api33.hook(this, backHook, on);
    }

    /** Android 8 to 12. */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        onBack();
    }

    private void onBack() {
        if (backTimeout != null) return; // still waiting for the page's answer to the last one
        if (web == null) {
            leave();
            return;
        }
        backTimeout = () -> {
            backTimeout = null;
            leave();
        };
        ui.postDelayed(backTimeout, BACK_ANSWER_MS);
        String ask = String.format(Locale.ROOT, ASK_BACK, System.currentTimeMillis() + BACK_ANSWER_MS - 300);
        web.evaluateJavascript(ask, handled -> {
            if (backTimeout == null) return; // too late, the app has been left
            ui.removeCallbacks(backTimeout);
            backTimeout = null;
            if (!"true".equals(handled)) leave();
        });
    }

    /** As Android 12 and later do for the last screen of an app: it goes to the background and is there again at once. */
    private void leave() {
        if (!moveTaskToBack(true)) finish();
    }

    @TargetApi(33)
    private static final class Api33 {
        static Object newHook(MainActivity a) {
            return (OnBackInvokedCallback) a::onBack;
        }

        static void hook(Activity a, Object hook, boolean on) {
            OnBackInvokedDispatcher d = a.getOnBackInvokedDispatcher();
            if (on) d.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, (OnBackInvokedCallback) hook);
            else d.unregisterOnBackInvokedCallback((OnBackInvokedCallback) hook);
        }
    }

    // ---- system bars, camera cut-out, keyboard -----------------------------------------------------------------------

    @SuppressWarnings("deprecation")
    private void drawBehindSystemBars() {
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            w.setDecorFitsSystemWindows(false);
        } else {
            w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
        w.setStatusBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= 29) w.setNavigationBarColor(Color.TRANSPARENT); // before, setBarIcons gives it a shade
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams p = w.getAttributes();
            p.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            w.setAttributes(p);
        }
    }

    /** What can be seen before the page has drawn itself, and beside it while the window changes its size. */
    private void paintBackground() {
        int paper = inLook(this).getColor(R.color.paper);
        root.setBackgroundColor(paper);
        if (web != null) web.setBackgroundColor(paper);
    }

    /** Dark clock and battery signs for a light page, light ones for a dark page. */
    @SuppressWarnings("deprecation")
    private void setBarIcons(boolean dark) {
        View decor = getWindow().getDecorView();
        int bars = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        int now = decor.getSystemUiVisibility();
        decor.setSystemUiVisibility(dark ? now | bars : now & ~bars);
        if (Build.VERSION.SDK_INT < 29) getWindow().setNavigationBarColor(getColor(dark ? R.color.shade_light : R.color.shade_dark));
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            int both = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (c != null) c.setSystemBarsAppearance(dark ? both : 0, both);
        }
    }

    @SuppressWarnings("deprecation")
    private WindowInsets onInsets(WindowInsets in) {
        int left;
        int top;
        int right;
        int bottom;
        int keyboard;
        if (Build.VERSION.SDK_INT >= 30) {
            Insets bars = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            left = bars.left;
            top = bars.top;
            right = bars.right;
            bottom = bars.bottom;
            keyboard = in.getInsets(WindowInsets.Type.ime()).bottom;
        } else {
            left = in.getSystemWindowInsetLeft();
            top = in.getSystemWindowInsetTop();
            right = in.getSystemWindowInsetRight();
            keyboard = in.getSystemWindowInsetBottom(); // the navigation bar or, when it is open, the keyboard
            // The navigation bar alone. "in" no longer has this value: the window's own frame has taken it out.
            WindowInsets whole = root.getRootWindowInsets();
            bottom = whole == null ? keyboard : Math.min(keyboard, whole.getStableInsetBottom());
            DisplayCutout cut = Build.VERSION.SDK_INT >= 28 ? in.getDisplayCutout() : null;
            if (cut != null) {
                left = Math.max(left, cut.getSafeInsetLeft());
                top = Math.max(top, cut.getSafeInsetTop());
                right = Math.max(right, cut.getSafeInsetRight());
                bottom = Math.max(bottom, cut.getSafeInsetBottom());
            }
        }
        boolean typing = keyboard > bottom;
        if (web != null) root.setPadding(0, 0, 0, typing ? keyboard : 0); // the page ends where the keyboard begins
        else root.setPadding(left, top, right, bottom); // a plain message keeps clear of the bars
        insetLeft = left;
        insetTop = top;
        insetRight = right;
        insetBottom = typing ? 0 : bottom;
        if (web != null) putInsets(web);
        if (!typing) return in;
        // The keyboard and the bar below it are dealt with here; newer WebViews must not make room for them a second time.
        if (Build.VERSION.SDK_INT >= 30) {
            Insets nav = in.getInsets(WindowInsets.Type.navigationBars());
            return new WindowInsets.Builder(in)
                    .setInsets(WindowInsets.Type.ime(), Insets.NONE)
                    .setInsets(WindowInsets.Type.navigationBars(), Insets.of(nav.left, nav.top, nav.right, 0))
                    .build();
        }
        return in.replaceSystemWindowInsets(left, top, right, 0);
    }

    private void putInsets(WebView w) {
        float dp = getResources().getDisplayMetrics().density; // one CSS pixel is one dp here
        w.evaluateJavascript(String.format(Locale.ROOT, PUT_INSETS,
                css(insetTop / dp), css(insetRight / dp), css(insetBottom / dp), css(insetLeft / dp),
                css(textZoom(getResources().getConfiguration()) / 100f)), null);
    }

    private static String css(float v) {
        return String.format(Locale.ROOT, "%.2f", v);
    }

    /** Is this CSS colour (#rgb or #rrggbb) light? Null when it is something else. */
    private static Boolean isLight(String css) {
        Matcher m = Pattern.compile("#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})").matcher(css);
        if (!m.matches()) return null;
        String h = m.group(1);
        if (h.length() == 3) h = "" + h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
        return Color.luminance(Color.parseColor("#" + h)) > 0.4;
    }

    // ---- plain message instead of the map ----------------------------------------------------------------------------

    private void showMessage(String text, int button1, Runnable action1, int button2, Runnable action2) {
        message = () -> showMessage(text, button1, action1, button2, action2);
        setBarIcons(inLook(this).getResources().getBoolean(R.bool.light));
        root.removeAllViews();
        int dp = Math.round(getResources().getDisplayMetrics().density);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(32 * dp, 32 * dp, 32 * dp, 32 * dp);
        TextView t = new TextView(this);
        t.setText(text);
        t.setTextSize(18);
        t.setTextColor(inLook(this).getColor(R.color.ink));
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, 0, 0, 24 * dp);
        box.addView(t);
        box.addView(button(button1, action1));
        if (action2 != null) box.addView(button(button2, action2));
        root.addView(box);
        root.requestApplyInsets();
    }

    private Button button(int text, Runnable action) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextColor(getColor(R.color.on_button));
        b.setBackgroundTintList(ColorStateList.valueOf(getColor(R.color.button)));
        b.setOnClickListener(v -> action.run());
        b.setLayoutParams(new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return b;
    }
}
