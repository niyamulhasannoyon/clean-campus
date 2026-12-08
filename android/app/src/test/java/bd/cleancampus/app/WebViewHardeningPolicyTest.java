package bd.cleancampus.app;

import static org.junit.Assert.*;

import android.webkit.WebSettings;
import org.junit.Test;

public class WebViewHardeningPolicyTest {

    private static final String PROD_URL = "https://cleancampus360.vercel.app";

    private static final class RecordingWebSettingsAdapter implements WebViewHardeningPolicy.WebSettingsAdapter {
        Boolean allowFileAccess;
        Boolean allowContentAccess;
        Boolean allowFileAccessFromFileURLs;
        Boolean allowUniversalAccessFromFileURLs;
        Integer mixedContentMode;
        Boolean safeBrowsingEnabled;
        Boolean domStorageEnabled;
        Boolean mediaPlaybackRequiresUserGesture;
        Boolean webContentsDebuggingEnabled;

        @Override
        public void setAllowFileAccess(boolean allow) {
            this.allowFileAccess = allow;
        }

        @Override
        public void setAllowContentAccess(boolean allow) {
            this.allowContentAccess = allow;
        }

        @Override
        public void setAllowFileAccessFromFileURLs(boolean allow) {
            this.allowFileAccessFromFileURLs = allow;
        }

        @Override
        public void setAllowUniversalAccessFromFileURLs(boolean allow) {
            this.allowUniversalAccessFromFileURLs = allow;
        }

        @Override
        public void setMixedContentMode(int mode) {
            this.mixedContentMode = mode;
        }

        @Override
        public void setSafeBrowsingEnabled(boolean enabled) {
            this.safeBrowsingEnabled = enabled;
        }

        @Override
        public void setDomStorageEnabled(boolean enabled) {
            this.domStorageEnabled = enabled;
        }

        @Override
        public void setMediaPlaybackRequiresUserGesture(boolean require) {
            this.mediaPlaybackRequiresUserGesture = require;
        }

        @Override
        public void setWebContentsDebuggingEnabled(boolean enabled) {
            this.webContentsDebuggingEnabled = enabled;
        }
    }

    @Test
    public void appliesStrictReleasePolicyAndPrintsSummary() {
        RecordingWebSettingsAdapter adapter = new RecordingWebSettingsAdapter();

        WebViewHardeningPolicy.applyPolicy(adapter, false, PROD_URL);

        assertEquals(Boolean.FALSE, adapter.allowFileAccess);
        assertEquals(Boolean.FALSE, adapter.allowContentAccess);
        assertEquals(Boolean.FALSE, adapter.allowFileAccessFromFileURLs);
        assertEquals(Boolean.FALSE, adapter.allowUniversalAccessFromFileURLs);
        assertEquals(Integer.valueOf(WebSettings.MIXED_CONTENT_NEVER_ALLOW), adapter.mixedContentMode);
        assertEquals(Boolean.TRUE, adapter.safeBrowsingEnabled);
        assertEquals(Boolean.TRUE, adapter.domStorageEnabled);
        assertEquals(Boolean.FALSE, adapter.mediaPlaybackRequiresUserGesture);
        assertEquals(Boolean.FALSE, adapter.webContentsDebuggingEnabled);

        System.out.println(
            "[Release Policy Summary] "
                + "allowFileAccess=" + adapter.allowFileAccess
                + ", allowContentAccess=" + adapter.allowContentAccess
                + ", allowFileAccessFromFileURLs=" + adapter.allowFileAccessFromFileURLs
                + ", allowUniversalAccessFromFileURLs=" + adapter.allowUniversalAccessFromFileURLs
                + ", mixedContentMode=" + adapter.mixedContentMode
                + ", safeBrowsingEnabled=" + adapter.safeBrowsingEnabled
                + ", domStorageEnabled=" + adapter.domStorageEnabled
                + ", mediaPlaybackRequiresUserGesture=" + adapter.mediaPlaybackRequiresUserGesture
                + ", webContentsDebuggingEnabled=" + adapter.webContentsDebuggingEnabled
        );
    }

    @Test
    public void appliesStrictReleaseDefaultsWhenServerUrlIsNullOrHttp() {
        RecordingWebSettingsAdapter nullServerAdapter = new RecordingWebSettingsAdapter();
        WebViewHardeningPolicy.applyPolicy(nullServerAdapter, false, null);

        assertEquals(Integer.valueOf(WebSettings.MIXED_CONTENT_NEVER_ALLOW), nullServerAdapter.mixedContentMode);
        assertEquals(Boolean.FALSE, nullServerAdapter.webContentsDebuggingEnabled);
        assertEquals(Boolean.FALSE, nullServerAdapter.allowFileAccess);
        assertEquals(Boolean.FALSE, nullServerAdapter.allowUniversalAccessFromFileURLs);
        assertEquals(Boolean.TRUE, nullServerAdapter.safeBrowsingEnabled);

        RecordingWebSettingsAdapter httpReleaseAdapter = new RecordingWebSettingsAdapter();
        WebViewHardeningPolicy.applyPolicy(httpReleaseAdapter, false, "http://10.0.2.2:3000");

        assertEquals(Integer.valueOf(WebSettings.MIXED_CONTENT_NEVER_ALLOW), httpReleaseAdapter.mixedContentMode);
        assertEquals(Boolean.FALSE, httpReleaseAdapter.webContentsDebuggingEnabled);
    }

    @Test
    public void allowsMixedContentCompatibilityOnlyInDebugWithHttpServerUrl() {
        RecordingWebSettingsAdapter debugHttpAdapter = new RecordingWebSettingsAdapter();
        WebViewHardeningPolicy.applyPolicy(debugHttpAdapter, true, "http://10.0.2.2:3000");

        assertEquals(Integer.valueOf(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE), debugHttpAdapter.mixedContentMode);
        assertEquals(Boolean.TRUE, debugHttpAdapter.webContentsDebuggingEnabled);
        assertEquals(Boolean.FALSE, debugHttpAdapter.allowFileAccess);
        assertEquals(Boolean.FALSE, debugHttpAdapter.allowContentAccess);
        assertEquals(Boolean.FALSE, debugHttpAdapter.allowFileAccessFromFileURLs);
        assertEquals(Boolean.FALSE, debugHttpAdapter.allowUniversalAccessFromFileURLs);

        RecordingWebSettingsAdapter debugHttpsAdapter = new RecordingWebSettingsAdapter();
        WebViewHardeningPolicy.applyPolicy(debugHttpsAdapter, true, PROD_URL);

        assertEquals(Integer.valueOf(WebSettings.MIXED_CONTENT_NEVER_ALLOW), debugHttpsAdapter.mixedContentMode);
        assertEquals(Boolean.TRUE, debugHttpsAdapter.webContentsDebuggingEnabled);
    }

    @Test
    public void allowsMatchingHttpsServerAndOfflineLocalhost() {
        assertTrue(WebViewHardeningPolicy.isAllowedOrigin(
            "https://cleancampus360.vercel.app/dashboard/member",
            PROD_URL,
            false
        ));
        assertTrue(WebViewHardeningPolicy.isAllowedOrigin(
            "https://CLEANCAMPUS360.VERCEL.APP/login",
            PROD_URL,
            false
        ));
        assertTrue(WebViewHardeningPolicy.isAllowedOrigin(
            "https://localhost/index.html",
            PROD_URL,
            false
        ));
        assertTrue(WebViewHardeningPolicy.isAllowedOrigin(
            "https://localhost/",
            null,
            false
        ));
    }

    @Test
    public void rejectsProtocolDowngradeAndSubdomainSpoofing() {
        assertFalse(WebViewHardeningPolicy.isAllowedOrigin(
            "http://cleancampus360.vercel.app/login",
            PROD_URL,
            false
        ));
        assertFalse(WebViewHardeningPolicy.isAllowedOrigin(
            "http://cleancampus360.vercel.app/login",
            PROD_URL,
            true
        ));
        assertFalse(WebViewHardeningPolicy.isAllowedOrigin(
            "https://cleancampus360.vercel.app.evil.com/phish",
            PROD_URL,
            false
        ));
        assertFalse(WebViewHardeningPolicy.isAllowedOrigin(
            "https://evil-cleancampus360.vercel.app/phish",
            PROD_URL,
            false
        ));
        assertFalse(WebViewHardeningPolicy.isAllowedOrigin(
            "https://cleancampus360.vercel.app@evil.com/phish",
            PROD_URL,
            false
        ));
    }

    @Test
    public void allowsDebugHttpOnlyWhenServerUrlIsHttp() {
        String localDev = "http://10.0.2.2:3000";
        assertTrue(WebViewHardeningPolicy.isAllowedOrigin("http://10.0.2.2:3000/dashboard", localDev, true));
        assertFalse(WebViewHardeningPolicy.isAllowedOrigin("http://10.0.2.2:3000/dashboard", localDev, false));
        assertFalse(WebViewHardeningPolicy.isAllowedOrigin("http://10.0.2.2:4000/dashboard", localDev, true));
    }

    @Test
    public void rejectsDangerousSchemesThirdPartyAndMalformedInputs() {
        assertFalse(WebViewHardeningPolicy.isAllowedOrigin("javascript:alert(1)", PROD_URL, true));
        assertFalse(WebViewHardeningPolicy.isAllowedOrigin("file:///android_asset/public/index.html", PROD_URL, true));
        assertFalse(WebViewHardeningPolicy.isAllowedOrigin("data:text/html,<script>alert(1)</script>", PROD_URL, true));
        assertFalse(WebViewHardeningPolicy.isAllowedOrigin("http://example.com/", PROD_URL, true));
        assertFalse(WebViewHardeningPolicy.isAllowedOrigin("https://example.com/", PROD_URL, false));
        assertFalse(WebViewHardeningPolicy.isAllowedOrigin(null, PROD_URL, false));
        assertFalse(WebViewHardeningPolicy.isAllowedOrigin("", PROD_URL, false));
        assertFalse(WebViewHardeningPolicy.isAllowedOrigin("   \t\n ", PROD_URL, false));
        assertFalse(WebViewHardeningPolicy.isAllowedOrigin("://malformed url", PROD_URL, true));
        assertFalse(WebViewHardeningPolicy.isAllowedOrigin("https://cleancampus360.vercel.app", null, false));
    }
}
