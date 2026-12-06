package bd.cleancampus.app;

import static org.junit.Assert.*;

import android.Manifest;
import com.capacitorjs.plugins.pushnotifications.PushNotificationsPlugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import java.lang.reflect.Method;
import org.junit.Test;

public class SafePushNotificationsPluginTest {

    @Test
    public void overridesPushNotificationsPluginWithMatchingAnnotation() {
        assertTrue(PushNotificationsPlugin.class.isAssignableFrom(SafePushNotificationsPlugin.class));

        CapacitorPlugin annotation = SafePushNotificationsPlugin.class.getAnnotation(CapacitorPlugin.class);
        assertNotNull(annotation);
        assertEquals("PushNotifications", annotation.name());

        Permission[] permissions = annotation.permissions();
        assertEquals(1, permissions.length);
        assertEquals("receive", permissions[0].alias());
        assertArrayEquals(new String[] { Manifest.permission.POST_NOTIFICATIONS }, permissions[0].strings());
    }

    @Test
    public void exposesGuardedPluginMethods() throws NoSuchMethodException {
        Method isConfigured = SafePushNotificationsPlugin.class.getMethod("isConfigured", PluginCall.class);
        assertNotNull(isConfigured.getAnnotation(PluginMethod.class));

        Method register = SafePushNotificationsPlugin.class.getMethod("register", PluginCall.class);
        assertNotNull(register.getAnnotation(PluginMethod.class));

        Method unregister = SafePushNotificationsPlugin.class.getMethod("unregister", PluginCall.class);
        assertNotNull(unregister.getAnnotation(PluginMethod.class));
    }

    @Test
    public void validatesNonBlankStrings() {
        assertFalse(SafePushNotificationsPlugin.isNonBlank(null));
        assertFalse(SafePushNotificationsPlugin.isNonBlank(""));
        assertFalse(SafePushNotificationsPlugin.isNonBlank("   \t\n "));
        assertTrue(SafePushNotificationsPlugin.isNonBlank("1:743125251273:android:9f0e5589151b14d1e7c918"));
    }
}
