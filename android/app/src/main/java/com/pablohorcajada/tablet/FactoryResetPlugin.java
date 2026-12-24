package com.pablohorcajada.tablet;

import android.app.ActivityManager;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Deja la aplicación como recién instalada. No se puede deshacer. */
@CapacitorPlugin(name = "FactoryReset")
public class FactoryResetPlugin extends Plugin {
    private static final long LEAVE_KIOSK_MS = 180;

    @PluginMethod
    public void reset(PluginCall call) {
        MainActivity activity = (MainActivity) getActivity();
        activity.runOnUiThread(() -> {
            // Con la pantalla fijada, Android puede impedir que la aplicación se cierre.
            activity.prepareForExternalActivity();
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                // El sistema borra datos, credenciales, alarmas y permisos, y cierra el proceso:
                // si se acepta la petición, la llamada ya no se resuelve.
                if (eraseApplicationData(getContext())) return;
                activity.enterKioskMode();
                call.reject(AppLocale.text(getContext(), R.string.error_factory_reset));
            }, LEAVE_KIOSK_MS);
        });
    }

    static boolean eraseApplicationData(Context context) {
        ActivityManager manager = (ActivityManager) context.getSystemService(Context.ACTIVITY_SERVICE);
        return manager != null && manager.clearApplicationUserData();
    }
}
