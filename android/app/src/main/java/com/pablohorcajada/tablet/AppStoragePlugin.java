package com.pablohorcajada.tablet;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "AppStorage")
public class AppStoragePlugin extends Plugin {
    private PabloTabletDatabase database;

    @Override
    public void load() {
        database = PabloTabletDatabase.get(getContext());
    }

    @PluginMethod
    public void get(PluginCall call) {
        String key = requiredKey(call);
        if (key == null) return;

        try {
            PabloTabletDatabase.StorageRecord record = database.readStorage(key);
            JSObject result = new JSObject();
            if (record.value != null) {
                result.put("value", record.value);
                result.put("updatedAt", record.updatedAt);
            } else {
                result.put("value", JSObject.NULL);
                result.put("updatedAt", JSObject.NULL);
            }
            call.resolve(result);
        } catch (Exception error) {
            call.reject(AppLocale.text(getContext(), R.string.error_storage_read), error);
        }
    }

    @PluginMethod
    public void set(PluginCall call) {
        String key = requiredKey(call);
        if (key == null) return;
        String value = call.getString("value");
        if (value == null) {
            call.reject(AppLocale.text(getContext(), R.string.error_storage_value_missing));
            return;
        }

        try {
            Long updatedAt;
            if (call.getData().has("expectedUpdatedAt")) {
                Long expected = call.getData().isNull("expectedUpdatedAt") ? null : call.getData().getLong("expectedUpdatedAt");
                updatedAt = database.writeStorageIfUnchanged(key, value, expected);
                if (updatedAt == null) {
                    PabloTabletDatabase.StorageRecord current = database.readStorage(key);
                    JSObject conflict = new JSObject();
                    conflict.put("conflict", true);
                    conflict.put("value", current.value == null ? JSObject.NULL : current.value);
                    conflict.put("updatedAt", current.updatedAt == null ? JSObject.NULL : current.updatedAt);
                    call.resolve(conflict);
                    return;
                }
            } else {
                updatedAt = database.writeStorage(key, value);
            }
            MobileAdminManager.get(getContext()).broadcastStateChanged(updatedAt);
            JSObject result = new JSObject();
            result.put("updatedAt", updatedAt);
            call.resolve(result);
        } catch (Exception error) {
            call.reject(AppLocale.text(getContext(), R.string.error_storage_write), error);
        }
    }

    @PluginMethod
    public void remove(PluginCall call) {
        String key = requiredKey(call);
        if (key == null) return;
        try {
            database.removeStorage(key);
            call.resolve();
        } catch (Exception error) {
            call.reject(AppLocale.text(getContext(), R.string.error_storage_remove), error);
        }
    }

    private String requiredKey(PluginCall call) {
        String key = call.getString("key");
        if (key == null || key.trim().isEmpty() || key.length() > 100) {
            call.reject(AppLocale.text(getContext(), R.string.error_storage_key_invalid));
            return null;
        }
        return key;
    }
}
