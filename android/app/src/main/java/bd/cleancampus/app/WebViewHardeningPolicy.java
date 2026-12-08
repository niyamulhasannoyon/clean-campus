package bd.cleancampus.app;

import android.webkit.WebSettings;
import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;

/**
 * Pure, testable WebView security hardening policy for Capacitor Android.
 */
public final class WebViewHardeningPolicy {

    /**
     * Minimal abstraction over {@link android.webkit.WebSettings} and
     * {@link android.webkit.WebView#setWebContentsDebuggingEnabled(boolean)}
     * so policy behavior can be unit-tested with JUnit 4 without framework mocks.
     */
    interface WebSettingsAdapter {
        void setAllowFileAccess(boolean allow);

        void setAllowContentAccess(boolean allow);

        void setAllowFileAccessFromFileURLs(boolean allow);

        void setAllowUniversalAccessFromFileURLs(boolean allow);

        void setMixedContentMode(int mode);

        void setSafeBrowsingEnabled(boolean enabled);

        void setDomStorageEnabled(boolean enabled);

        void setMediaPlaybackRequiresUserGesture(boolean require);

        void setWebContentsDebuggingEnabled(boolean enabled);
    }

    private WebViewHardeningPolicy() {}

    /**
     * Applies strict WebView security settings via {@link WebSettingsAdapter}.
     *
     * @param adapter target settings adapter (no-op if null)
     * @param isDebugBuild whether the app is running in a debuggable build
     * @param serverUrl configured Capacitor server URL, or null for bundled shell
     */
    public static void applyPolicy(WebSettingsAdapter adapter, boolean isDebugBuild, String serverUrl) {
        if (adapter == null) {
            return;
        }

        // Unconditionally disable dangerous file and universal URL access.
        adapter.setAllowFileAccess(false);
        adapter.setAllowContentAccess(false);
        adapter.setAllowFileAccessFromFileURLs(false);
        adapter.setAllowUniversalAccessFromFileURLs(false);

        // Enforce strict mixed-content blocking in release; allow compatibility mode
        // only in debug builds explicitly targeting an http:// dev server.
        int mixedContentMode =
            (isDebugBuild && isHttpUrl(serverUrl))
                ? WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                : WebSettings.MIXED_CONTENT_NEVER_ALLOW;
        adapter.setMixedContentMode(mixedContentMode);

        adapter.setSafeBrowsingEnabled(true);
        adapter.setDomStorageEnabled(true);
        adapter.setMediaPlaybackRequiresUserGesture(false);
        adapter.setWebContentsDebuggingEnabled(isDebugBuild);
    }

    /**
     * Validates whether a navigation URL belongs to an allowed origin.
     *
     * <p>Permits {@code https://localhost} for Capacitor's offline shell and
     * {@code https} URLs whose host (and explicit port, if any) strictly match
     * {@code serverUrl}. In debug builds only, {@code http} is also permitted
     * when {@code serverUrl} itself uses {@code http://}. Rejects
     * {@code javascript:}, {@code file://}, {@code data:}, protocol downgrades,
     * subdomain/suffix spoofing, userinfo-bearing URLs, and malformed inputs.
     */
    public static boolean isAllowedOrigin(String url, String serverUrl, boolean isDebugBuild) {
        URI targetUri = parseAbsoluteUri(url);
        if (targetUri == null) {
            return false;
        }

        String targetScheme = normalizeLower(targetUri.getScheme());
        String targetHost = normalizeLower(targetUri.getHost());
        if (targetScheme == null || targetHost == null || targetUri.getRawUserInfo() != null) {
            return false;
        }

        // Only http and https are ever valid navigation schemes.
        if (!"https".equals(targetScheme) && !"http".equals(targetScheme)) {
            return false;
        }

        // Always permit Capacitor's local https://localhost shell (including offline errorPath).
        if ("https".equals(targetScheme) && "localhost".equals(targetHost) && targetUri.getPort() == -1) {
            return true;
        }

        URI serverUri = parseAbsoluteUri(serverUrl);
        if (serverUri == null) {
            return false;
        }

        String serverScheme = normalizeLower(serverUri.getScheme());
        String serverHost = normalizeLower(serverUri.getHost());
        if (serverScheme == null || serverHost == null || serverUri.getRawUserInfo() != null) {
            return false;
        }

        boolean schemeAllowed =
            "https".equals(targetScheme) || (isDebugBuild && "http".equals(targetScheme) && "http".equals(serverScheme));
        if (!schemeAllowed) {
            return false;
        }

        if (!targetHost.equals(serverHost)) {
            return false;
        }

        return effectivePort(targetScheme, targetUri.getPort()) == effectivePort(serverScheme, serverUri.getPort());
    }

    private static boolean isHttpUrl(String url) {
        URI uri = parseAbsoluteUri(url);
        return uri != null && "http".equals(normalizeLower(uri.getScheme())) && uri.getHost() != null;
    }

    private static URI parseAbsoluteUri(String rawUrl) {
        if (rawUrl == null) {
            return null;
        }
        String trimmed = rawUrl.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        try {
            URI uri = new URI(trimmed);
            return uri.isAbsolute() ? uri : null;
        } catch (URISyntaxException e) {
            return null;
        }
    }

    private static String normalizeLower(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed.toLowerCase(Locale.ROOT);
    }

    private static int effectivePort(String scheme, int port) {
        if (port != -1) {
            return port;
        }
        return "https".equals(scheme) ? 443 : 80;
    }
}
