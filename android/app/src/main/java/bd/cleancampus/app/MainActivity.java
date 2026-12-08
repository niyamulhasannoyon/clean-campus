package bd.cleancampus.app;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {
    private static final String TAG = "CleanCampusWebView";

    @Override
    protected void load() {
        // Register after BridgeActivity loads capacitor.plugins.json so our guarded
        // plugin overrides the stock PushNotificationsPlugin entry cleanly.
        registerPlugin(SafePushNotificationsPlugin.class);
        super.load();
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            webView.setVerticalScrollBarEnabled(false);
            webView.setHorizontalScrollBarEnabled(false);

            WebSettings settings = webView.getSettings();
            settings.setCacheMode(WebSettings.LOAD_DEFAULT);

            final boolean isDebugBuild = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
            final String serverUrl = this.bridge.getServerUrl();
            WebViewHardeningPolicy.applyPolicy(createWebSettingsAdapter(settings), isDebugBuild, serverUrl);

            this.bridge.setWebViewClient(new BridgeWebViewClient(this.bridge) {
                @Override
                public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    if (request == null || request.getUrl() == null) {
                        Log.w(TAG, "Blocked WebView navigation: <empty>");
                        return true;
                    }

                    String url = request.getUrl().toString();
                    boolean isMainFrame = request.isForMainFrame();
                    WebViewHardeningPolicy.NavigationDecision decision =
                        WebViewHardeningPolicy.evaluateNavigation(url, serverUrl, isDebugBuild, isMainFrame);

                    switch (decision) {
                        case ALLOW_IN_WEBVIEW:
                            return super.shouldOverrideUrlLoading(view, request);
                        case OPEN_EXTERNAL:
                            openExternalUri(url);
                            return true;
                        case BLOCK:
                        default:
                            Log.w(
                                TAG,
                                "Blocked WebView navigation (mainFrame="
                                    + isMainFrame
                                    + "): "
                                    + WebViewHardeningPolicy.sanitizeUrlForLog(url)
                            );
                            return true;
                    }
                }
            });
        }
    }

    private void openExternalUri(String url) {
        Uri uri = Uri.parse(url);
        Intent intent = new Intent(Intent.ACTION_VIEW, uri);
        if ("https".equalsIgnoreCase(uri.getScheme())) {
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
        }
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException | SecurityException e) {
            Log.w(TAG, "No handler for external URI: " + WebViewHardeningPolicy.sanitizeUrlForLog(url), e);
        }
    }

    @SuppressWarnings("deprecation")
    private static WebViewHardeningPolicy.WebSettingsAdapter createWebSettingsAdapter(final WebSettings settings) {
        return new WebViewHardeningPolicy.WebSettingsAdapter() {
            @Override
            public void setAllowFileAccess(boolean allow) {
                settings.setAllowFileAccess(allow);
            }

            @Override
            public void setAllowContentAccess(boolean allow) {
                settings.setAllowContentAccess(allow);
            }

            @Override
            public void setAllowFileAccessFromFileURLs(boolean allow) {
                settings.setAllowFileAccessFromFileURLs(allow);
            }

            @Override
            public void setAllowUniversalAccessFromFileURLs(boolean allow) {
                settings.setAllowUniversalAccessFromFileURLs(allow);
            }

            @Override
            public void setMixedContentMode(int mode) {
                settings.setMixedContentMode(mode);
            }

            @Override
            public void setSafeBrowsingEnabled(boolean enabled) {
                settings.setSafeBrowsingEnabled(enabled);
            }

            @Override
            public void setDomStorageEnabled(boolean enabled) {
                settings.setDomStorageEnabled(enabled);
            }

            @Override
            public void setMediaPlaybackRequiresUserGesture(boolean require) {
                settings.setMediaPlaybackRequiresUserGesture(require);
            }

            @Override
            public void setWebContentsDebuggingEnabled(boolean enabled) {
                WebView.setWebContentsDebuggingEnabled(enabled);
            }
        };
    }
}
