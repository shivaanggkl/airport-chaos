package com.vadensoftware.airportchaos.nativeauth;

import android.annotation.SuppressLint;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Calendar;
import java.util.Map;

public final class AirportMessagingService extends FirebaseMessagingService {
    @Override public void onNewToken(String token) {
        NativePushPlugin plugin = NativePushPlugin.current.get();
        if (plugin != null) plugin.changed();
    }

    // Data-only FCM lets Android check local state again at delivery time.
    @SuppressLint("MissingPermission")
    @Override public void onMessageReceived(RemoteMessage message) {
        Map<String, String> data = message.getData();
        String event = data.get("event");
        String binding = NativePushPlugin.prefs(this).getString("binding", "");
        int hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        if (NativePushPlugin.foreground || hour < 9 || hour >= 21 || binding.isEmpty() ||
            !binding.equals(data.get("binding")) || event == null || !event.matches("[a-f0-9-]{36}")) return;
        long remaining;
        try { remaining = Long.parseLong(data.get("expires")) - System.currentTimeMillis(); }
        catch (NumberFormatException invalid) { return; }
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (!manager.areNotificationsEnabled() || remaining <= 0) return;
        String channel = NativePushPlugin.CHANNEL;
        if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(
            new NotificationChannel(channel, "Airport Chaos", NotificationManager.IMPORTANCE_DEFAULT));
        Intent intent = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (intent == null) return;
        intent.putExtra("airportEvent", event).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent tap = PendingIntent.getActivity(this, event.hashCode(), intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        manager.notify(data.get("collapse"), 0, new NotificationCompat.Builder(this, channel)
            .setSmallIcon(R.drawable.ic_airport_push).setContentTitle(data.get("title")).setContentText(data.get("body"))
            .setStyle(new NotificationCompat.BigTextStyle().bigText(data.get("body")))
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setTimeoutAfter(remaining)
            .setAutoCancel(true).setContentIntent(tap).build());
    }
}
