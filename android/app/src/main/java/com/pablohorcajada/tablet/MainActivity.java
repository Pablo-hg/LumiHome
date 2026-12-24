package com.pablohorcajada.tablet;

import android.app.ActivityManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    private static final long SPLASH_MAX_MS = 4_000;

    private boolean kioskExitRequested = false;
    private boolean interfaceVisible = false;
    private final OnBackPressedCallback kioskBackCallback = new OnBackPressedCallback(true) {
        @Override
        public void handleOnBackPressed() {
            if (!kioskExitRequested) return;

            setEnabled(false);
            getOnBackPressedDispatcher().onBackPressed();
        }
    };

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // El icono de Android sigue visible hasta que la web pinta su pantalla de carga, idéntica.
        SplashScreen.installSplashScreen(this).setKeepOnScreenCondition(() -> !interfaceVisible);
        new Handler(Looper.getMainLooper()).postDelayed(() -> interfaceVisible = true, SPLASH_MAX_MS);
        bridgeBuilder.addWebViewListener(new WebViewListener() {
            @Override
            public void onPageCommitVisible(WebView view, String url) {
                interfaceVisible = true;
            }
        });
        registerPlugin(AlarmSoundsPlugin.class);
        registerPlugin(DeviceSettingsPlugin.class);
        registerPlugin(KioskPlugin.class);
        registerPlugin(GalleryPlugin.class);
        registerPlugin(AppStoragePlugin.class);
        registerPlugin(MobileAdminPlugin.class);
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(AssistantVoicePlugin.class);
        registerPlugin(WakeWordPlugin.class);
        registerPlugin(CalendarSecretsPlugin.class);
        registerPlugin(AppLocalePlugin.class);
        registerPlugin(FactoryResetPlugin.class);
        registerPlugin(SystemPermissionsPlugin.class);
        super.onCreate(savedInstanceState);
        getOnBackPressedDispatcher().addCallback(this, kioskBackCallback);
        // En DEV se puede salir normalmente con Atrás y cambiar a la app estable.
        kioskBackCallback.setEnabled(!BuildConfig.DEBUG);
        MobileAdminServiceController.reconcile(this);
        getWindow().getDecorView().setOnSystemUiVisibilityChangeListener((visibility) -> {
            if (!BuildConfig.DEBUG && !kioskExitRequested && (visibility & View.SYSTEM_UI_FLAG_FULLSCREEN) == 0) {
                new Handler(Looper.getMainLooper()).postDelayed(this::enableImmersiveMode, 80);
            }
        });
        if (!BuildConfig.DEBUG) enterKioskMode();
    }

    @Override
    public void onResume() {
        super.onResume();
        if (!BuildConfig.DEBUG && !kioskExitRequested) {
            enterKioskMode();
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (!BuildConfig.DEBUG && hasFocus && !kioskExitRequested) {
            enableImmersiveMode();
        }
    }

    public void enterKioskMode() {
        if (BuildConfig.DEBUG) return; // Evitar bloqueo táctil durante pruebas.
        kioskExitRequested = false;
        kioskBackCallback.setEnabled(true);
        enableImmersiveMode();
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            if (!isInLockTaskMode()) {
                try {
                    startLockTask();
                } catch (IllegalStateException ignored) {
                    // Immersive mode remains active when lock task is unavailable.
                }
            }
        }, 350);
    }

    public void exitKioskMode() {
        kioskExitRequested = true;
        leaveKioskMode();

        new Handler(Looper.getMainLooper()).postDelayed(() -> finishAndRemoveTask(), 180);
    }

    public void prepareForExternalActivity() {
        kioskExitRequested = true;
        leaveKioskMode();
    }

    private void leaveKioskMode() {
        if (isInLockTaskMode()) {
            try {
                stopLockTask();
            } catch (IllegalStateException ignored) {
                // The activity may already have left lock task mode.
            }
        }

        WindowCompat.setDecorFitsSystemWindows(getWindow(), true);
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.show(WindowInsetsCompat.Type.systemBars());
        }
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
    }

    private boolean isInLockTaskMode() {
        ActivityManager manager = (ActivityManager) getSystemService(ACTIVITY_SERVICE);
        return manager != null && manager.getLockTaskModeState() != ActivityManager.LOCK_TASK_MODE_NONE;
    }

    private void enableImmersiveMode() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            getWindow().setNavigationBarContrastEnforced(false);
        }
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
        );
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            controller.hide(WindowInsetsCompat.Type.systemBars());
        }
    }
}
