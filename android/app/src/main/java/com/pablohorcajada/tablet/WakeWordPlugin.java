package com.pablohorcajada.tablet;

import android.Manifest;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;

@CapacitorPlugin(
    name = "WakeWord",
    permissions = { @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO }) }
)
public class WakeWordPlugin extends Plugin {
    private final WakeWordListener.Callback callback = () -> notifyListeners("wakeWord", new JSObject());

    @Override
    public void load() {
        WakeWordListener listener = WakeWordListener.get(getContext());
        listener.setCallback(callback);
        listener.resume();
    }

    @PluginMethod
    public void setEnabled(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        if (enabled && getPermissionState("microphone") != PermissionState.GRANTED) {
            call.reject(AppLocale.text(getContext(), R.string.error_voice_microphone_permission));
            return;
        }
        WakeWordListener.get(getContext()).setEnabled(enabled);
        call.resolve();
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        WakeWordListener.get(getContext()).setForeground(false);
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        WakeWordListener.get(getContext()).setForeground(true);
    }

    @Override
    protected void handleOnDestroy() {
        WakeWordListener listener = WakeWordListener.get(getContext());
        if (listener.clearCallback(callback)) listener.setEnabled(false);
        super.handleOnDestroy();
    }
}
