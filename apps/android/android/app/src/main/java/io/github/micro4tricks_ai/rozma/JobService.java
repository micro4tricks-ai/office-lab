package io.github.micro4tricks_ai.rozma;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

/**
 * While a long job runs (a large conversion, many files) this keeps the app alive when the person
 * looks at something else, and shows the progress with a cancel button. The work itself stays in
 * the page; this only holds the door open and tells the page when "cancel" is pressed.
 */
public class JobService extends Service {

    static final String CANCEL = "io.github.micro4tricks_ai.rozma.CANCEL_JOB";
    private static final String CHANNEL = "jobs";
    private static final int ID = 1;

    static Notification notice(Context context, String title, String text, int percent, String cancel) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, context.getString(R.string.jobs_channel), NotificationManager.IMPORTANCE_LOW);
            channel.setShowBadge(false);
            manager.createNotificationChannel(channel);
        }
        Intent open = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        PendingIntent back = PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent stop = PendingIntent.getBroadcast(context, 0, new Intent(CANCEL).setPackage(context.getPackageName()), PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_job)
            .setContentTitle(title)
            .setContentText(text)
            .setProgress(100, percent, percent < 0)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(back)
            .addAction(new Notification.Action.Builder(null, cancel, stop).build())
            .build();
    }

    static void update(Context context, String title, String text, int percent, String cancel) {
        context.getSystemService(NotificationManager.class).notify(ID, notice(context, title, text, percent, cancel));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String title = intent == null ? "" : intent.getStringExtra("title");
        String cancel = intent == null ? "" : intent.getStringExtra("cancel");
        Notification n = notice(this, title == null ? "" : title, "", -1, cancel == null ? "" : cancel);
        if (Build.VERSION.SDK_INT >= 35) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROCESSING);
        else if (Build.VERSION.SDK_INT >= 29) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        else startForeground(ID, n);
        return START_NOT_STICKY; // the work lives in the page: if the app is closed there is nothing to go on with
    }

    /** The system's time limit for this kind of service ran out: stop cleanly; the page goes on while it is in front. */
    @Override
    public void onTimeout(int startId, int fgsType) {
        stopSelf();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
