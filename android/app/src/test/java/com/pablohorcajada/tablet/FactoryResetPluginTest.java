package com.pablohorcajada.tablet;

import android.app.ActivityManager;
import android.content.Context;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
public class FactoryResetPluginTest {
    @Test
    public void asksAndroidToEraseAllApplicationData() {
        Context context = RuntimeEnvironment.getApplication();
        ActivityManager manager = (ActivityManager) context.getSystemService(Context.ACTIVITY_SERVICE);
        assertFalse(shadowOf(manager).isApplicationUserDataCleared());
        assertTrue(FactoryResetPlugin.eraseApplicationData(context));
        assertTrue(shadowOf(manager).isApplicationUserDataCleared());
    }
}
