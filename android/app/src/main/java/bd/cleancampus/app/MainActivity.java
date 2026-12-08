package bd.cleancampus.app;

import android.content.pm.ApplicationInfo;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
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

            boolean isDebugBuild = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
            String serverUrl = this.bridge.getServerUrl();
            WebViewHardeningPolicy.applyPolicy(createWebSettingsAdapter(settings), isDebugBuild, serverUrl);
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
