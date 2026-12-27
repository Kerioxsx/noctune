package app.noctune.player;

import android.app.ActivityOptions;
import android.app.Presentation;
import android.content.Intent;
import android.content.Context;
import android.hardware.display.DisplayManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Display;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewAssetLoader;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/**
 * Dual-screen handhelds (AYN Thor and similar) have a second display. This shows Noctune's
 * companion page there (controls, lyrics, up next) while the main screen keeps the player.
 * The companion page only ever loads Noctune's own bundled files.
 */
@CapacitorPlugin(name = "SecondScreen")
public class SecondScreenPlugin extends Plugin {

    private static final String PAGE = "https://appassets.androidplatform.net/assets/public/companion.html";
    private static final Set<String> COMMANDS = new HashSet<>(Arrays.asList("toggle", "next", "prev", "seek", "jump", "shuffle", "swap"));

    private DisplayManager displays;
    private Presentation presentation;
    private WebView companion;
    private boolean wanted = false;
    private String lastState = "{}";

    private final DisplayManager.DisplayListener listener = new DisplayManager.DisplayListener() {
        @Override public void onDisplayAdded(int id) { refresh(); }
        @Override public void onDisplayRemoved(int id) { refresh(); }
        @Override public void onDisplayChanged(int id) { }
    };

    /** The other screen: a presentation display if there is one, else any display that is not the one the app is on. */
    @SuppressWarnings("deprecation")
    private Display findSecondDisplay() {
        Display mine = getActivity().getWindowManager().getDefaultDisplay();
        int myId = mine != null ? mine.getDisplayId() : Display.DEFAULT_DISPLAY;
        for (Display d : displays.getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION)) {
            if (d.getDisplayId() != myId && d.getState() != Display.STATE_OFF) return d;
        }
        for (Display d : displays.getDisplays()) {
            if (d.getDisplayId() != myId && d.getState() != Display.STATE_OFF) return d;
        }
        return null;
    }

    private void refresh() {
        getActivity().runOnUiThread(() -> {
            if (!wanted) { hide(); return; }
            Display d = findSecondDisplay();
            if (d == null) { hide(); notifyListeners("screen", new JSObject().put("available", false)); return; }
            if (presentation != null && presentation.getDisplay().getDisplayId() == d.getDisplayId()) return;
            hide();
            try {
                presentation = new CompanionPresentation(getActivity(), d);
                presentation.show();
                notifyListeners("screen", new JSObject().put("available", true));
            } catch (Exception e) {
                presentation = null;
                notifyListeners("screen", new JSObject().put("available", false));
            }
        });
    }

    private void hide() {
        if (presentation != null) {
            try { presentation.dismiss(); } catch (Exception ignored) { }
            presentation = null;
        }
        if (companion != null) {
            companion.destroy();
            companion = null;
        }
    }

    @SuppressWarnings("deprecation")
    private int myDisplayId() {
        return getActivity().getWindowManager().getDefaultDisplay().getDisplayId();
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (displays == null) {
            displays = (DisplayManager) getContext().getSystemService(Context.DISPLAY_SERVICE);
            displays.registerDisplayListener(listener, null);
        }
        call.resolve(new JSObject()
            .put("available", findSecondDisplay() != null)
            .put("onSecond", myDisplayId() != Display.DEFAULT_DISPLAY));
    }

    /**
     * both: the player on the main screen and the companion page on the other one.
     * top: the player on the main screen only.
     * bottom: the whole app on the other screen, which is where the app is moved to (and back again for the other modes).
     */
    @PluginMethod
    public void setMode(PluginCall call) {
        boolean bottom = "bottom".equals(call.getString("main", "top"));
        wanted = !Boolean.FALSE.equals(call.getBoolean("companion", true));
        boolean user = Boolean.TRUE.equals(call.getBoolean("user", false));
        boolean onSecond = myDisplayId() != Display.DEFAULT_DISPLAY;
        // a copy that was just moved never moves again by itself (that would loop); the user's own choice always may
        android.content.SharedPreferences prefs = getActivity().getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE);
        boolean unfinished = prefs.getBoolean(MainActivity.PENDING_MOVE, false) && !user;
        if (unfinished) prefs.edit().putBoolean(MainActivity.PENDING_MOVE, false).apply(); // forgive it once, never loop
        boolean guard = (getActivity().getIntent().getBooleanExtra("noctune.moved", false) || unfinished) && !user;
        Display other = findSecondDisplay();
        if (bottom && !onSecond && other != null && !guard) {
            relaunchOn(other.getDisplayId());
        } else if (!bottom && onSecond && !guard) {
            relaunchOn(Display.DEFAULT_DISPLAY);
        } else {
            refresh();
        }
        call.resolve(new JSObject().put("onSecond", onSecond));
    }

    /**
     * Starts a fresh copy of the app on another display. This copy keeps running until the new one is confirmed up
     * (a move Android refuses or a copy that fails to start must never leave the user with no app), and the attempt
     * is written down first, so a move that went wrong is not tried again by itself on the next launch.
     */
    private void relaunchOn(int displayId) {
        getActivity().runOnUiThread(() -> {
            final android.content.SharedPreferences prefs = getActivity().getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE);
            prefs.edit().putBoolean(MainActivity.PENDING_MOVE, true).apply();
            MainActivity.movedCopyAlive = false;
            Intent i = new Intent(getActivity(), MainActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_MULTIPLE_TASK);
            i.putExtra("noctune.moved", true);
            ActivityOptions o = ActivityOptions.makeBasic();
            o.setLaunchDisplayId(displayId);
            try {
                getActivity().startActivity(i, o.toBundle());
            } catch (Exception e) {
                prefs.edit().putBoolean(MainActivity.PENDING_MOVE, false).apply();
                notifyListeners("moveFailed", new JSObject());
                return;
            }
            final Handler h = new Handler(Looper.getMainLooper());
            final long until = System.currentTimeMillis() + 8000;
            h.post(new Runnable() {
                @Override public void run() {
                    if (MainActivity.movedCopyAlive) {
                        hide();
                        getActivity().finishAndRemoveTask();
                    } else if (System.currentTimeMillis() < until) {
                        h.postDelayed(this, 250);
                    } else {
                        // the other screen did not take the app: stay right here
                        prefs.edit().putBoolean(MainActivity.PENDING_MOVE, false).apply();
                        notifyListeners("moveFailed", new JSObject());
                        refresh();
                    }
                }
            });
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        wanted = false;
        refresh();
        call.resolve();
    }

    /** The app's current state as a JSON string, forwarded to the companion page. */
    @PluginMethod
    public void push(PluginCall call) {
        String json = call.getString("state", "{}");
        if (json.length() > 200_000) { call.resolve(); return; }
        lastState = json;
        getActivity().runOnUiThread(() -> sendState());
        call.resolve();
    }

    private void sendState() {
        if (companion == null) return;
        // the JSON is embedded as a JavaScript string literal, so escape it first
        String lit = org.json.JSONObject.quote(lastState);
        companion.evaluateJavascript("window.noctuneState&&window.noctuneState(" + lit + ")", null);
    }

    @Override
    protected void handleOnDestroy() {
        wanted = false;
        if (displays != null) displays.unregisterDisplayListener(listener);
        hide();
    }

    private class CompanionPresentation extends Presentation {
        CompanionPresentation(Context context, Display display) { super(context, display); }

        @Override
        protected void onCreate(Bundle savedInstanceState) {
            super.onCreate(savedInstanceState);
            WebView view = new WebView(getContext());
            WebSettings s = view.getSettings();
            s.setJavaScriptEnabled(true);
            s.setAllowFileAccess(false);
            s.setAllowContentAccess(false);
            s.setDomStorageEnabled(false);
            s.setMediaPlaybackRequiresUserGesture(true);
            final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(getContext()))
                .build();
            view.setWebViewClient(new WebViewClient() {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                    return loader.shouldInterceptRequest(request.getUrl());
                }
                @Override
                public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) { return true; }
                @Override
                public void onPageFinished(WebView v, String url) { sendState(); }
            });
            view.addJavascriptInterface(new Object() {
                @JavascriptInterface
                public void send(String json) {
                    if (json == null || json.length() > 2000) return;
                    try {
                        org.json.JSONObject o = new org.json.JSONObject(json);
                        String cmd = o.optString("cmd");
                        if (!COMMANDS.contains(cmd)) return;
                        JSObject out = new JSObject().put("cmd", cmd);
                        if (o.has("value")) out.put("value", o.optDouble("value", 0));
                        notifyListeners("command", out);
                    } catch (Exception ignored) { }
                }
            }, "NoctuneHost");
            view.setBackgroundColor(0xFF0B0D09);
            setContentView(view, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            companion = view;
            view.loadUrl(PAGE);
        }
    }
}
