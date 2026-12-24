package com.pablohorcajada.tablet;

import android.app.AlarmManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Permisos que Android no concede con un aviso, sino en una pantalla de sus ajustes. */
@CapacitorPlugin(name = "SystemPermissions")
public class SystemPermissionsPlugin extends Plugin {
    private static final long LEAVE_KIOSK_MS = 180;

    @PluginMethod
    public void check(PluginCall call) {
        call.resolve(status(getContext()));
    }

    /** Abre la pantalla del permiso y responde con el estado al volver. */
    @PluginMethod
    public void open(PluginCall call) {
        Intent intent = settingsIntent(getContext(), call.getString("permission", ""));
        if (intent == null) {
            call.resolve(status(getContext()));
            return;
        }
        MainActivity activity = (MainActivity) getActivity();
        activity.runOnUiThread(() -> {
            // Con la pantalla fijada, Android no deja abrir sus ajustes.
            activity.prepareForExternalActivity();
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                try {
                    startActivityForResult(call, intent, "returned");
                } catch (RuntimeException error) {
                    activity.enterKioskMode();
                    call.reject(AppLocale.text(getContext(), R.string.error_open_android_settings), error);
                }
            }, LEAVE_KIOSK_MS);
        });
    }

    @ActivityCallback
    private void returned(PluginCall call, ActivityResult result) {
        ((MainActivity) getActivity()).enterKioskMode();
        if (call != null) call.resolve(status(getContext()));
    }

    static JSObject status(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        JSObject status = new JSObject();
        status.put("exactAlarm", Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms());
        status.put("writeSettings", Settings.System.canWrite(context));
        status.put("installUpdates", Build.VERSION.SDK_INT < Build.VERSION_CODES.O || context.getPackageManager().canRequestPackageInstalls());
        return status;
    }

    /** Devuelve null si esta versión de Android no tiene una pantalla para el permiso. */
    static Intent settingsIntent(Context context, String permission) {
        String action = null;
        if ("exactAlarm".equals(permission) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) action = Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM;
        if ("writeSettings".equals(permission)) action = Settings.ACTION_MANAGE_WRITE_SETTINGS;
        if ("installUpdates".equals(permission) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) action = Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES;
        if ("application".equals(permission)) action = Settings.ACTION_APPLICATION_DETAILS_SETTINGS;
        return action == null ? null : new Intent(action, Uri.parse("package:" + context.getPackageName()));
    }
}
