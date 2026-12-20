package com.vadensoftware.airportchaos.nativeauth;

import android.Manifest;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;
import java.lang.ref.WeakReference;

@CapacitorPlugin(name = "AirportPush", permissions = {
    @Permission(alias = "alerts", strings = { Manifest.permission.POST_NOTIFICATIONS })
})
public final class NativePushPlugin extends Plugin {
    static volatile boolean foreground;
    static volatile WeakReference<NativePushPlugin> current = new WeakReference<>(null);
    static final String CHANNEL = "airport_alerts";

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("airport_push", Context.MODE_PRIVATE);
    }

    @Override public void load() {
        current = new WeakReference<>(this);
        handleOnNewIntent(getActivity().getIntent());
    }

    void changed() { notifyListeners("changed", new JSObject()); }

    @Override protected void handleOnResume() {
        foreground = true;
        changed();
    }

    @Override protected void handleOnStop() {
        foreground = false;
        changed();
    }

    @Override protected void handleOnNewIntent(Intent intent) {
        if (intent == null) return;
        String event = intent.getStringExtra("airportEvent");
        if (event == null || !event.matches("[a-f0-9-]{36}")) return;
        prefs(getContext()).edit().putString("event", event).apply();
        intent.removeExtra("airportEvent");
        changed();
    }

    @PluginMethod public void status(PluginCall call) {
        Context context = getContext();
        SharedPreferences store = prefs(context);
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        boolean allowed = manager.areNotificationsEnabled();
        if (Build.VERSION.SDK_INT >= 26 && manager.getNotificationChannel(CHANNEL) != null &&
            manager.getNotificationChannel(CHANNEL).getImportance() == NotificationManager.IMPORTANCE_NONE) allowed = false;
        boolean prompt = Build.VERSION.SDK_INT >= 33 && !store.getBoolean("requested", false) &&
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED;
        boolean configured = !FirebaseApp.getApps(context).isEmpty();
        JSObject result = new JSObject();
        result.put("configured", configured);
        result.put("bound", !store.getString("binding", "").isEmpty());
        result.put("permission", allowed ? "granted" : prompt ? "prompt" : "denied");
        result.put("event", store.getString("event", ""));
        result.put("foreground", foreground);
        if (configured && allowed && call.getBoolean("register", false)) {
            FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
                if (task.isSuccessful()) result.put("token", task.getResult());
                call.resolve(result);
            });
        } else call.resolve(result);
    }

    @PluginMethod public void authorize(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && !prefs(getContext()).getBoolean("requested", false)) {
            prefs(getContext()).edit().putBoolean("requested", true).apply();
            requestPermissionForAlias("alerts", call, "authorized");
        } else call.resolve();
    }

    @PermissionCallback private void authorized(PluginCall call) { call.resolve(); }

    @PluginMethod public void bind(PluginCall call) {
        SharedPreferences store = prefs(getContext());
        String binding = call.getString("binding", "");
        if (!binding.equals(store.getString("binding", ""))) {
            getContext().getSystemService(NotificationManager.class).cancelAll();
            store.edit().putString("binding", binding).apply();
        }
        call.resolve();
    }

    @PluginMethod public void ack(PluginCall call) {
        SharedPreferences store = prefs(getContext());
        if (store.getString("event", "").equals(call.getString("event")))
            store.edit().remove("event").apply();
        call.resolve();
    }

    @PluginMethod public void settings(PluginCall call) {
        String name = getContext().getPackageName();
        Intent intent = Build.VERSION.SDK_INT >= 26 ?
            new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, name) :
            new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + name));
        getActivity().startActivity(intent);
        call.resolve();
    }
}
