package il.petach.app;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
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

/**
 * פתיח for Android: a full-screen WebView around the deployed web app.
 * - Screenshots and screen recording are blocked (FLAG_SECURE) to protect unpublished texts.
 * - The site address comes from Config.APP_URL; if empty, the app asks for it once (pilot builds).
 */
public class MainActivity extends Activity {
    private static final int FILE_REQUEST = 1;
    private static final String PREFS = "petach";
    private static final String KEY_URL = "app_url";

    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private String baseUrl;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
        getWindow().setStatusBarColor(Color.parseColor("#fbf7f0"));
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);

        baseUrl = Config.APP_URL;
        if (baseUrl == null || baseUrl.isEmpty()) {
            baseUrl = getSharedPreferences(PREFS, MODE_PRIVATE).getString(KEY_URL, "");
        }
        if (baseUrl.isEmpty()) showSetup(null);
        else showWeb(saved);
    }

    private void showWeb(Bundle saved) {
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#fbf7f0"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setAllowFileAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setUserAgentString(s.getUserAgentString() + " PetachAndroid/" + Config.VERSION);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                Uri u = Uri.parse(url);
                if ("petach".equals(u.getScheme())) { showSetup(baseUrl); return true; }
                if (sameHost(u)) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) view.loadDataWithBaseURL(null, offlineHtml(), "text/html", "utf-8", null);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                CookieManager.getInstance().flush();
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                try {
                    startActivityForResult(params.createIntent(), FILE_REQUEST);
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });

        setContentView(web);
        if (saved != null) web.restoreState(saved);
        else web.loadUrl(startUrl(getIntent()));
    }

    private String startUrl(Intent intent) {
        Uri data = intent != null ? intent.getData() : null;
        if (data != null && "petach".equals(data.getScheme()) && "auth".equals(data.getHost())) {
            String code = data.getQueryParameter("code");
            String next = data.getQueryParameter("next");
            if (next == null || !next.startsWith("/") || next.startsWith("//")) next = "/read";
            return baseUrl + "/auth/callback?code=" + Uri.encode(code == null ? "" : code) + "&next=" + Uri.encode(next);
        }
        if (data != null && sameHost(data)) return data.toString();
        return baseUrl + "/read";
    }

    private boolean sameHost(Uri u) {
        Uri base = Uri.parse(baseUrl);
        return u.getHost() != null && u.getHost().equalsIgnoreCase(base.getHost());
    }

    /** One-time setup screen (only when the build has no fixed address). */
    private void showSetup(String current) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        box.setGravity(Gravity.CENTER_VERTICAL);
        box.setBackgroundColor(Color.parseColor("#fbf7f0"));
        int pad = (int) (24 * getResources().getDisplayMetrics().density);
        box.setPadding(pad, pad, pad, pad);

        TextView title = new TextView(this);
        title.setText("פתיח");
        title.setTextSize(32);
        title.setTextColor(Color.parseColor("#221e1a"));
        title.setGravity(Gravity.START);
        box.addView(title);

        TextView hint = new TextView(this);
        hint.setText("מה הכתובת של האתר? (למשל https://petach.vercel.app)");
        hint.setTextColor(Color.parseColor("#6b6259"));
        hint.setPadding(0, pad / 2, 0, pad / 2);
        box.addView(hint);

        final EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_TEXT_VARIATION_URI);
        input.setTextDirection(View.TEXT_DIRECTION_LTR);
        input.setText(current != null ? current : "https://");
        box.addView(input);

        Button go = new Button(this);
        go.setText("שמירה ופתיחה");
        go.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                String url = input.getText().toString().trim();
                while (url.endsWith("/")) url = url.substring(0, url.length() - 1);
                if (!url.startsWith("https://") || url.length() < 12) {
                    input.setError("כתובת שמתחילה ב-https://");
                    return;
                }
                getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(KEY_URL, url).apply();
                baseUrl = url;
                showWeb(null);
            }
        });
        box.addView(go);
        setContentView(box);
    }

    private String offlineHtml() {
        String change = (Config.APP_URL == null || Config.APP_URL.isEmpty())
            ? "<p><a href='petach://settings' style='color:#8a5432'>שינוי כתובת האתר</a></p>" : "";
        return "<html dir='rtl' lang='he'><body style='background:#fbf7f0;color:#221e1a;font-family:sans-serif;"
            + "display:flex;align-items:center;justify-content:center;height:90vh;text-align:center;padding:16px'>"
            + "<div><h2>אין חיבור</h2><p>פתיח צריך חיבור לאינטרנט. מטעמי סודיות, טקסטים לא נשמרים במכשיר.</p>"
            + "<p><a href='" + baseUrl + "/read' style='color:#8a5432;font-weight:bold'>לנסות שוב</a></p>" + change
            + "</div></body></html>";
    }

    @Override
    protected void onActivityResult(int req, int result, Intent data) {
        if (req == FILE_REQUEST && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileCallback = null;
            return;
        }
        super.onActivityResult(req, result, data);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (web != null && intent.getData() != null) web.loadUrl(startUrl(intent));
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && web != null && web.canGoBack()) {
            web.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }
}
