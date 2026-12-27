package uk.quizshowdown.tv;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.os.SystemClock;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.speech.tts.TextToSpeech;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.URL;
import java.util.Collections;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Quiz Showdown launcher for Android TV / Nvidia Shield.
 * Opens the game's TV screen full-screen from the server on your NAS.
 */
public class MainActivity extends Activity {
    private static final String PREFS = "quiz";
    private static final String KEY_SERVER = "server";
    private static final int DEFAULT_PORT = 8899;
    /** Your NAS. The app goes straight here; change it from the Back-button menu if it ever moves. */
    private static final String DEFAULT_SERVER = "192.168.1.22:8899";

    private WebView web;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private ExecutorService scanPool;
    private TextView setupStatus;
    private EditText setupInput;
    private boolean loadFailed = false;
    private TextToSpeech tts;
    private volatile boolean ttsReady = false;

    /** Lets the game speak out loud with the Shield's own voice (window.ShieldTTS.speak). */
    public class TtsBridge {
        @JavascriptInterface public boolean ready() { return ttsReady; }
        @JavascriptInterface public boolean speak(String text) {
            if (!ttsReady || text == null) return false;
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "qs");
            return true;
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        tts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                int r = tts.setLanguage(Locale.UK);
                if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) tts.setLanguage(Locale.ENGLISH);
                tts.setSpeechRate(0.92f);
                ttsReady = true;
            }
        });
        showGame(currentServer());
    }

    private String appVersion() {
        try { return "v" + getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return ""; }
    }

    private SharedPreferences prefs() { return getSharedPreferences(PREFS, MODE_PRIVATE); }

    private String currentServer() {
        String s = prefs().getString(KEY_SERVER, "");
        return s.isEmpty() ? DEFAULT_SERVER : s;
    }

    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) immersive();
    }

    // ------------------------------------------------------------------ game
    private void showGame(String server) {
        stopScan();
        errorShowing = false;
        ui.removeCallbacks(retryTick);
        loadFailed = false;
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#090418"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false); // allow game sounds without a tap
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new TtsBridge(), "ShieldTTS");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) failed(server);
            }
            @Override
            public void onPageFinished(WebView view, String url) {
                // browsers only allow sound after a tap or key press, so give the page a harmless tap in the corner
                ui.postDelayed(MainActivity.this::tapToUnlockSound, 1200);
                ui.postDelayed(MainActivity.this::tapToUnlockSound, 4000);
            }
        });
        setContentView(web);
        web.setFocusable(true);
        web.requestFocus();
        web.loadUrl("http://" + server + "/tv");
        immersive();
    }

    private void tapToUnlockSound() {
        if (web == null) return;
        long t = SystemClock.uptimeMillis();
        MotionEvent down = MotionEvent.obtain(t, t, MotionEvent.ACTION_DOWN, 2, 2, 0);
        MotionEvent up = MotionEvent.obtain(t, t + 40, MotionEvent.ACTION_UP, 2, 2, 0);
        web.dispatchTouchEvent(down); web.dispatchTouchEvent(up);
        down.recycle(); up.recycle();
    }

    private void failed(String server) {
        if (loadFailed) return;
        loadFailed = true;
        ui.post(() -> showError(server));
    }

    private final Runnable retryTick = new Runnable() {
        @Override public void run() {
            final String server = currentServer();
            new Thread(() -> {
                boolean up = probe(server);
                ui.post(() -> {
                    if (web != null) return;
                    if (up) showGame(server);
                    else if (setupStatus != null && errorShowing) { setupStatus.setText("Still trying " + server + "…"); ui.postDelayed(retryTick, 5000); }
                });
            }).start();
        }
    };
    private boolean errorShowing = false;

    private void showError(String server) {
        if (web != null) { web.destroy(); web = null; }
        errorShowing = true;
        LinearLayout root = baseLayout();
        root.addView(text("📡", 64, Color.WHITE, false));
        root.addView(text("Can't reach the quiz", 40, Color.parseColor("#ffe14d"), true));
        TextView sub = text("Is the quiz-showdown container running on the NAS?\nThe game will open by itself as soon as it's back.", 20, Color.WHITE, false);
        sub.setPadding(0, dp(12), 0, dp(24));
        root.addView(sub);
        Button retry = new Button(this);
        retry.setText("Try again now");
        styleButton(retry, Color.parseColor("#2bd9a5"), Color.parseColor("#053d2c"));
        retry.setOnClickListener(v -> { ui.removeCallbacks(retryTick); setupStatus.setText("Connecting…"); ui.post(retryTick); });
        root.addView(retry, buttonParams(0));
        Button change = new Button(this);
        change.setText("Change address");
        styleButton(change, Color.parseColor("#33ffffff"), Color.WHITE);
        change.setOnClickListener(v -> { errorShowing = false; ui.removeCallbacks(retryTick); showSetup(null); });
        root.addView(change, buttonParams(8));
        setupStatus = text("Trying " + server + "…", 18, Color.parseColor("#22e1ff"), false);
        setupStatus.setPadding(0, dp(16), 0, 0);
        root.addView(setupStatus);
        setContentView(root);
        immersive();
        retry.requestFocus();
        ui.removeCallbacks(retryTick);
        ui.postDelayed(retryTick, 5000);
    }

    private LinearLayout baseLayout() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{Color.parseColor("#1c2a8a"), Color.parseColor("#0b0f3a")}));
        int pad = dp(48);
        root.setPadding(pad, pad, pad, pad);
        return root;
    }

    private TextView text(String t, int size, int colour, boolean bold) {
        TextView v = new TextView(this);
        v.setText(t);
        v.setTextSize(size);
        v.setTextColor(colour);
        v.setGravity(Gravity.CENTER);
        if (bold) v.setTypeface(Typeface.DEFAULT_BOLD);
        return v;
    }

    private LinearLayout.LayoutParams buttonParams(int topDp) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(340), LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(topDp);
        return lp;
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int k = e.getKeyCode();
        if (web != null && k == KeyEvent.KEYCODE_BACK) {
            // let the game handle Back first (during a game it offers "End game?"); otherwise show the app menu
            if (e.getAction() == KeyEvent.ACTION_UP) {
                web.evaluateJavascript("(window.qsBack && window.qsBack()) ? 'yes' : 'no'", r -> {
                    if (r == null || !r.contains("yes")) showMenu();
                });
            }
            return true; // swallow so Back doesn't quit mid-game
        }
        if (web != null && k == KeyEvent.KEYCODE_MENU) {
            if (e.getAction() == KeyEvent.ACTION_UP) showMenu();
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    private void showMenu() {
        String[] items = {"Back to the game", "End the game / back to the main menu", "Reload", "Change server address (now " + currentServer() + ")", "Exit"};
        new AlertDialog.Builder(this)
                .setTitle("Quiz Showdown " + appVersion())
                .setItems(items, (d, which) -> {
                    if (which == 1) web.evaluateJavascript("window.qsEndGame && window.qsEndGame()", null);
                    if (which == 0 || which == 1) web.requestFocus();
                    else if (which == 2) web.reload();
                    else if (which == 3) { web.destroy(); web = null; showSetup(null); }
                    else if (which == 4) finish();
                })
                .show();
    }

    // ----------------------------------------------------------------- setup
    private void showSetup(String message) {
        if (web != null) { web.destroy(); web = null; }
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{Color.parseColor("#1c2a8a"), Color.parseColor("#0b0f3a")}));
        int pad = dp(48);
        root.setPadding(pad, pad, pad, pad);

        TextView title = new TextView(this);
        title.setText("QUIZ SHOWDOWN");
        title.setTextColor(Color.parseColor("#ffe14d"));
        title.setTextSize(48);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setGravity(Gravity.CENTER);
        root.addView(title);

        TextView sub = new TextView(this);
        sub.setText(message != null ? message : "Quiz server address (normally " + DEFAULT_SERVER + ")");
        sub.setTextColor(message != null ? Color.parseColor("#ffb4b4") : Color.WHITE);
        sub.setTextSize(20);
        sub.setGravity(Gravity.CENTER);
        sub.setPadding(0, dp(16), 0, dp(24));
        root.addView(sub);

        setupInput = new EditText(this);
        setupInput.setSingleLine(true);
        setupInput.setTextSize(28);
        setupInput.setTextColor(Color.parseColor("#0b0f3a"));
        setupInput.setHintTextColor(Color.parseColor("#7a7f9a"));
        setupInput.setHint("192.168.1.50:" + DEFAULT_PORT);
        setupInput.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        setupInput.setImeOptions(EditorInfo.IME_ACTION_GO);
        setupInput.setText(currentServer());
        setupInput.setGravity(Gravity.CENTER);
        setupInput.setPadding(dp(16), dp(12), dp(16), dp(12));
        setupInput.setBackground(rounded(Color.WHITE, Color.parseColor("#ffe14d")));
        setupInput.setOnEditorActionListener((v, actionId, ev) -> { connect(); return true; });
        root.addView(setupInput, new LinearLayout.LayoutParams(dp(520), LinearLayout.LayoutParams.WRAP_CONTENT));

        Button go = new Button(this);
        go.setText("Connect");
        go.setTextSize(22);
        go.setOnClickListener(v -> connect());
        styleButton(go, Color.parseColor("#2bd9a5"), Color.parseColor("#053d2c"));
        LinearLayout.LayoutParams gp = new LinearLayout.LayoutParams(dp(320), LinearLayout.LayoutParams.WRAP_CONTENT);
        gp.topMargin = dp(16);
        root.addView(go, gp);

        Button scan = new Button(this);
        scan.setText("Search my network");
        scan.setTextSize(18);
        scan.setOnClickListener(v -> startScan());
        styleButton(scan, Color.parseColor("#33ffffff"), Color.WHITE);
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(dp(320), LinearLayout.LayoutParams.WRAP_CONTENT);
        sp.topMargin = dp(8);
        root.addView(scan, sp);

        setupStatus = new TextView(this);
        setupStatus.setTextColor(Color.parseColor("#3fe6ff"));
        setupStatus.setTextSize(18);
        setupStatus.setGravity(Gravity.CENTER);
        setupStatus.setPadding(0, dp(16), 0, 0);
        root.addView(setupStatus);

        setContentView(root);
        immersive();
        go.requestFocus();
    }

    private void connect() {
        String v = setupInput.getText().toString().trim()
                .replaceFirst("^https?://", "").replaceAll("/.*$", "");
        if (v.isEmpty()) { setupStatus.setText("Type the address first"); return; }
        if (!v.contains(":")) v = v + ":" + DEFAULT_PORT;
        prefs().edit().putString(KEY_SERVER, v).apply();
        showGame(v);
    }

    private GradientDrawable rounded(int fill, int stroke) {
        GradientDrawable d = new GradientDrawable();
        d.setCornerRadius(dp(14));
        d.setColor(fill);
        if (stroke != 0) d.setStroke(dp(3), stroke);
        return d;
    }

    private void styleButton(Button b, int fill, int text) {
        StateListDrawable s = new StateListDrawable();
        s.addState(new int[]{android.R.attr.state_focused}, rounded(fill, Color.WHITE));
        s.addState(new int[]{}, rounded(fill, 0));
        b.setBackground(s);
        b.setTextColor(text);
        b.setAllCaps(false);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setPadding(dp(16), dp(14), dp(16), dp(14));
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    // ------------------------------------------------------- network search
    private void startScan() {
        stopScan();
        String base = localSubnet();
        if (base == null) { setupStatus.setText("Couldn't work out the network. Type the address instead."); return; }
        setupStatus.setText("Searching " + base + "x for the game…");
        scanPool = Executors.newFixedThreadPool(32);
        AtomicBoolean found = new AtomicBoolean(false);
        final ExecutorService pool = scanPool;
        for (int i = 1; i < 255; i++) {
            final String host = base + i + ":" + DEFAULT_PORT;
            pool.execute(() -> {
                if (found.get()) return;
                if (probe(host) && found.compareAndSet(false, true)) {
                    ui.post(() -> {
                        if (setupInput == null) return;
                        setupInput.setText(host);
                        setupStatus.setText("Found it at " + host + ". Press Connect!");
                    });
                }
            });
        }
        pool.shutdown();
        new Thread(() -> {
            try { pool.awaitTermination(60, TimeUnit.SECONDS); } catch (InterruptedException ignored) {}
            if (!found.get()) ui.post(() -> { if (setupStatus != null && pool == scanPool) setupStatus.setText("Not found. Check the container is running, or type the address."); });
        }).start();
    }

    private void stopScan() { if (scanPool != null) { scanPool.shutdownNow(); scanPool = null; } }

    private static boolean probe(String host) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL("http://" + host + "/healthz").openConnection();
            c.setConnectTimeout(600);
            c.setReadTimeout(800);
            if (c.getResponseCode() != 200) return false;
            BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream()));
            String line = r.readLine();
            return line != null && line.contains("\"phase\"");
        } catch (Exception e) {
            return false;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private static String localSubnet() {
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (a instanceof Inet4Address && a.isSiteLocalAddress()) {
                        String ip = a.getHostAddress();
                        return ip.substring(0, ip.lastIndexOf('.') + 1);
                    }
                }
            }
        } catch (Exception ignored) {}
        return null;
    }

    @Override
    protected void onDestroy() {
        stopScan();
        ui.removeCallbacks(retryTick);
        if (web != null) web.destroy();
        if (tts != null) tts.shutdown();
        super.onDestroy();
    }
}
