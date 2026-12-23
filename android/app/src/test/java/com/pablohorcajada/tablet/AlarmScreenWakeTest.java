package com.pablohorcajada.tablet;

import android.os.PowerManager;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

@RunWith(RobolectricTestRunner.class)
public class AlarmScreenWakeTest {
    @Test
    public void ringingAlertTurnsTheScreenOnAndCanReleaseIt() {
        PowerManager.WakeLock lock = AlarmSoundsPlugin.wakeScreen(RuntimeEnvironment.getApplication());
        assertNotNull(lock);
        assertTrue(lock.isHeld());
        lock.release();
        assertFalse(lock.isHeld());
    }
}
