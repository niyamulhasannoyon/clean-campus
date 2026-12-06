package bd.cleancampus.app;

import android.Manifest;
import android.content.Context;
import android.content.res.Resources;
import com.capacitorjs.plugins.pushnotifications.PushNotificationsPlugin;
import com.getcapacitor.JSObject;
import com.getcapacitor.Logger;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;

/**
 * Guards FCM registration calls when an Android build (such as CI builds without
 * google-services.json) omits Firebase configuration, preventing uncaught
 * IllegalStateException crashes on the Capacitor plugin thread.
 */
@CapacitorPlugin(
    name = "PushNotifications",
    permissions = @Permission(
        strings = { Manifest.permission.POST_NOTIFICATIONS },
        alias = "receive"
    )
)
public class SafePushNotificationsPlugin extends PushNotificationsPlugin {

    private static final String LOG_TAG = "SafePushNotifications";
    static final String MISSING_FIREBASE_REASON = "MISSING_GOOGLE_SERVICES";
    static final String MISSING_FIREBASE_MESSAGE = "Push notifications are not configured in this build.";

    @PluginMethod
    public void isConfigured(PluginCall call) {
        JSObject result = new JSObject();
        boolean configured = isFirebasePushAvailable();
        result.put("configured", configured);
        if (!configured) {
            result.put("reason", MISSING_FIREBASE_REASON);
        }
        call.resolve(result);
    }

    @Override
    @PluginMethod
    public void register(PluginCall call) {
        if (!isFirebasePushAvailable()) {
            sendError(MISSING_FIREBASE_MESSAGE);
            call.reject(MISSING_FIREBASE_MESSAGE, "UNAVAILABLE");
            return;
        }

        try {
            FirebaseMessaging messaging = FirebaseMessaging.getInstance();
            messaging.setAutoInitEnabled(true);
            messaging
                .getToken()
                .addOnCompleteListener((task) -> {
                    if (!task.isSuccessful()) {
                        Exception ex = task.getException();
                        String message = ex != null && ex.getLocalizedMessage() != null && !ex.getLocalizedMessage().trim().isEmpty()
                            ? ex.getLocalizedMessage()
                            : "Unable to obtain FCM registration token.";
                        sendError(message);
                        return;
                    }

                    String token = task.getResult();
                    if (token == null || token.trim().isEmpty()) {
                        sendError("FCM returned an empty registration token.");
                        return;
                    }
                    sendToken(token);
                });
            call.resolve();
        } catch (Throwable t) {
            String message = t.getLocalizedMessage() != null && !t.getLocalizedMessage().trim().isEmpty()
                ? t.getLocalizedMessage()
                : MISSING_FIREBASE_MESSAGE;
            Logger.warn(LOG_TAG, "Push registration failed safely: " + message);
            sendError(message);
            call.reject(message, "UNAVAILABLE");
        }
    }

    @Override
    @PluginMethod
    public void unregister(PluginCall call) {
        if (!isFirebasePushAvailable()) {
            call.resolve();
            return;
        }

        try {
            super.unregister(call);
        } catch (Throwable t) {
            String message = t.getLocalizedMessage() != null && !t.getLocalizedMessage().trim().isEmpty()
                ? t.getLocalizedMessage()
                : "Unable to unregister push notifications.";
            Logger.warn(LOG_TAG, "Push unregister failed safely: " + message);
            call.reject(message, "UNAVAILABLE");
        }
    }

    private boolean isFirebasePushAvailable() {
        Context context = getContext();
        if (context == null) {
            return false;
        }

        try {
            if (FirebaseApp.getApps(context).isEmpty()) {
                if (!hasRequiredFirebaseResources(context)) {
                    return false;
                }
                if (FirebaseApp.initializeApp(context) == null) {
                    return false;
                }
            }
            return FirebaseMessaging.getInstance() != null;
        } catch (Throwable t) {
            Logger.warn(LOG_TAG, "Firebase push unavailable in this build: " + t.getMessage());
            return false;
        }
    }

    static boolean hasRequiredFirebaseResources(Context context) {
        return hasNonEmptyStringResource(context, "google_app_id") && hasNonEmptyStringResource(context, "gcm_defaultSenderId");
    }

    static boolean hasNonEmptyStringResource(Context context, String resourceName) {
        if (context == null || resourceName == null || resourceName.trim().isEmpty()) {
            return false;
        }
        try {
            int resId = context.getResources().getIdentifier(resourceName, "string", context.getPackageName());
            if (resId == 0) {
                return false;
            }
            return isNonBlank(context.getString(resId));
        } catch (Resources.NotFoundException ex) {
            return false;
        }
    }

    static boolean isNonBlank(String value) {
        return value != null && !value.trim().isEmpty();
    }
}
