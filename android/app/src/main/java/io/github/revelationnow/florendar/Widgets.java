package io.github.revelationnow.florendar;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.util.Log;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.Map;
import org.json.JSONException;
import org.json.JSONObject;

/** The home screen widgets. Android wants a class for each, so that each is listed by itself. */
public final class Widgets {

    public static class Habits extends Provider {}
    public static class Tasks extends Provider {}
    public static class Water extends Provider {}
    public static class Sleep extends Provider {}
    public static class Mood extends Provider {}
    public static class Goals extends Provider {}
    public static class Vision extends Provider {}
    public static class Breathe extends Provider {}

    static final Map<String, Class<? extends Provider>> KINDS = new LinkedHashMap<>();
    static {
        KINDS.put("habits", Habits.class);
        KINDS.put("tasks", Tasks.class);
        KINDS.put("water", Water.class);
        KINDS.put("sleep", Sleep.class);
        KINDS.put("mood", Mood.class);
        KINDS.put("goals", Goals.class);
        KINDS.put("vision", Vision.class);
        KINDS.put("breathe", Breathe.class);
    }

    /** Set while the app is running, so that it can pick a tap up right away. */
    static volatile Runnable onTap;

    abstract static class Provider extends AppWidgetProvider {

        @Override
        public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
            show(context);
        }

        @Override
        public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
            show(context);
        }

        @Override
        public void onDeleted(Context context, int[] ids) {
            new WidgetStore(context).forget(ids);
        }
    }

    /** Taps, midnight, and changes to the clock. */
    public static class Taps extends BroadcastReceiver {

        @Override
        public void onReceive(Context context, Intent intent) {
            WidgetStore store = new WidgetStore(context);
            String tap = intent.getStringExtra(WidgetViews.TAP);
            String next = intent.getStringExtra(WidgetViews.NEXT);
            try {
                if (tap != null) store.addTap(new JSONObject(tap));
                if (next != null) store.nextTurn(Integer.parseInt(next));
            } catch (JSONException e) {
                Log.w("Widgets", "Tap not kept", e);
            }
            show(context);
            Runnable tell = onTap;
            if (tap != null && tell != null) tell.run();
        }
    }

    static void show(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;
        WidgetStore store = new WidgetStore(context);
        WidgetViews views = null;
        for (Map.Entry<String, Class<? extends Provider>> kind : KINDS.entrySet()) {
            for (int id : manager.getAppWidgetIds(new ComponentName(context, kind.getValue()))) {
                if (views == null) views = new WidgetViews(context, store, store.data(), LocalDate.now().toString());
                try {
                    manager.updateAppWidget(id, sized(views, kind.getKey(), id, manager.getAppWidgetOptions(id)));
                } catch (JSONException | RuntimeException e) {
                    // One widget that fails keeps its last look, and doesn't stop the others.
                    Log.w("Widgets", "Could not show " + kind.getKey(), e);
                }
            }
        }
        if (views != null) wakeAtMidnight(context);
    }

    private static RemoteViews sized(WidgetViews views, String kind, int id, Bundle o) throws JSONException {
        int minW = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
        int maxW = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH);
        int minH = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT);
        int maxH = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
        if (minW <= 0 || maxH <= 0) return views.build(kind, id, 250, 180);
        RemoteViews upright = views.build(kind, id, minW, maxH);
        if (maxW <= 0 || minH <= 0 || (minW == maxW && minH == maxH)) return upright;
        return new RemoteViews(views.build(kind, id, maxW, minH), upright);
    }

    /** Android refreshes widgets every half hour by itself; this one is for the change of day. */
    private static void wakeAtMidnight(Context context) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        long at = LocalDate.now().plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli() + 2000;
        Intent i = new Intent(context, Taps.class).setAction("florendar.midnight");
        alarms.set(AlarmManager.RTC, at, PendingIntent.getBroadcast(context, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
    }

    private Widgets() {}
}
