package com.pablohorcajada.tablet;

import android.content.Context;
import android.content.Intent;
import android.provider.Settings;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.shadows.ShadowAlarmManager;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
public class SystemPermissionsPluginTest {
    private final Context context = RuntimeEnvironment.getApplication();

    @Test
    public void informaDeCadaPermiso() {
        for (boolean granted : new boolean[] { false, true }) {
            ShadowAlarmManager.setCanScheduleExactAlarms(granted);
            shadowOf(context.getPackageManager()).setCanRequestPackageInstalls(granted);
            assertEquals(granted, SystemPermissionsPlugin.status(context).optBoolean("exactAlarm"));
            assertEquals(granted, SystemPermissionsPlugin.status(context).optBoolean("installUpdates"));
        }
    }

    @Test
    public void abreLaPantallaDeAndroidDeEstaAplicacion() {
        assertScreen(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, "exactAlarm");
        assertScreen(Settings.ACTION_MANAGE_WRITE_SETTINGS, "writeSettings");
        assertScreen(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, "installUpdates");
        assertScreen(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, "application");
        assertNull(SystemPermissionsPlugin.settingsIntent(context, "otro"));
    }

    private void assertScreen(String action, String permission) {
        Intent intent = SystemPermissionsPlugin.settingsIntent(context, permission);
        assertEquals(action, intent.getAction());
        assertEquals("package:" + context.getPackageName(), intent.getDataString());
    }
}
