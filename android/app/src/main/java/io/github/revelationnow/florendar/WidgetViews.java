package io.github.revelationnow.florendar;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Paint;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Turns the planner's data into the views of one widget, at one size in dp. */
final class WidgetViews {

    static final String OPEN = "florendar.open";
    static final String TAP = "florendar.tap";
    static final String NEXT = "florendar.next";
    private static final String[] FACES = { "😞", "😕", "😐", "🙂", "😄" };
    private static final String[] MOODS = { "Rough", "Low", "Okay", "Good", "Great" };

    private final Context context;
    private final WidgetStore store;
    private final JSONObject data;
    private final String day;
    private final Map<String, Bitmap> pictures = new HashMap<>();
    private int card = 0xff1b1c24;
    private int ink = 0xfff2f0ec;
    private int soft = 0xffcfcfdc;
    private int accent = 0xffa9b4ff;
    private int onAccent = 0xff181a2b;

    WidgetViews(Context context, WidgetStore store, JSONObject data, String day) {
        this.context = context;
        this.store = store;
        this.data = data;
        this.day = day;
        JSONObject c = data == null ? null : data.optJSONObject("colors");
        if (c == null) return;
        card = Color.parseColor(c.optString("card"));
        ink = Color.parseColor(c.optString("ink"));
        soft = Color.parseColor(c.optString("soft"));
        accent = Color.parseColor(c.optString("accent"));
        onAccent = Color.parseColor(c.optString("onAccent"));
    }

    RemoteViews build(String kind, int id, float w, float h) throws JSONException {
        if (data == null || !data.optBoolean("ready")) return message(kind, "Open Florendar to get started", "today");
        JSONObject now = data.getJSONObject("days").optJSONObject(day);
        if (now == null) return message(kind, "Open Florendar to see today", "today");
        return switch (kind) {
            case "habits" -> habits(now, id, w, h);
            case "tasks" -> tasks(now, w, h);
            case "water" -> water(w, h);
            case "sleep" -> sleep(w, h);
            case "mood" -> mood(w, h);
            case "goals" -> goals(w, h);
            case "vision" -> vision(id, w, h);
            default -> breathe(h);
        };
    }

    /* ---------- the widgets ---------- */

    private RemoteViews habits(JSONObject now, int id, float w, float h) throws JSONException {
        JSONArray ids = now.getJSONArray("habits");
        int total = ids.length();
        if (total == 0) return message("habits", "No habits planned today", "today");
        int done = 0;
        for (int i = 0; i < total; i++) if (isDone(habit(ids.getString(i)))) done++;
        RemoteViews v = frame("Habits", done == total ? "All in bloom" : done + " of " + total + " done", "today/habits");
        boolean head = h >= 150;
        if (!head) v.setViewVisibility(R.id.head, View.GONE);
        int cols = Math.max(2, (int) ((w - 24) / 82));
        int rows = Math.max(1, (int) ((h - (head ? 60 : 24)) / 86));
        if (total <= cols * (rows - 1)) rows = (total + cols - 1) / cols;
        if (total < cols) cols = total;
        int fit = rows * cols;
        int from = 0;
        if (total > fit && head) {
            from = store.turn(id) % ((total + fit - 1) / fit) * fit;
            v.setViewVisibility(R.id.action, View.VISIBLE);
            v.setImageViewResource(R.id.action, R.drawable.widget_ic_next);
            v.setInt(R.id.action, "setColorFilter", ink);
            v.setContentDescription(R.id.action, "More habits");
            v.setOnClickPendingIntent(R.id.action, send(NEXT, String.valueOf(id)));
        }
        for (int r = 0; r < rows; r++) {
            RemoteViews row = part(R.layout.widget_row);
            for (int c = 0; c < cols; c++) {
                int i = from + r * cols + c;
                if (i < total) row.addView(R.id.row, habitCell(ids.getString(i)));
                else {
                    RemoteViews gap = part(R.layout.widget_habit);
                    gap.setViewVisibility(R.id.cell, View.INVISIBLE);
                    row.addView(R.id.row, gap);
                }
            }
            v.addView(R.id.body, row);
        }
        return v;
    }

    private RemoteViews habitCell(String id) throws JSONException {
        JSONObject x = habit(id);
        boolean done = isDone(x);
        boolean count = x.getString("kind").equals("count");
        double was = value(x);
        double target = x.getDouble("target");
        RemoteViews v = part(R.layout.widget_habit);
        v.setInt(R.id.cell_bg, "setColorFilter", Color.parseColor(x.getString("tile")));
        v.setImageViewBitmap(R.id.flower, picture(x.getString("art") + (done ? "-open" : "")));
        v.setTextViewText(R.id.name, x.getString("name"));
        v.setTextViewText(R.id.status, status(x));
        String tap = done ? "Tap to clear" : count ? "Tap to add " + number(x.getDouble("step")) : "Tap to mark as done";
        // A finished count or timer holds more than a tick, so a stray tap must not wipe it.
        boolean opens = done && (!x.getString("kind").equals("check") || locked(x));
        v.setContentDescription(R.id.cell, x.getString("name") + ", " + status(x) + ". " + (opens ? "Opens Florendar" : tap));
        v.setOnClickPendingIntent(R.id.cell, opens ? open("today/habits")
            : count ? tap(new JSONObject().put("type", "add").put("id", id).put("value", Math.min(x.getDouble("step"), target - was)))
            : tap(new JSONObject().put("type", "set").put("id", id).put("value", done ? 0 : target)));
        return v;
    }

    private RemoteViews tasks(JSONObject now, float w, float h) throws JSONException {
        JSONArray all = now.getJSONArray("tasks");
        List<JSONObject> list = new ArrayList<>();
        int left = 0;
        for (int i = 0; i < all.length(); i++) {
            JSONObject t = all.getJSONObject(i);
            if (t.optBoolean("gone")) continue;
            list.add(t);
            if (!t.getBoolean("done")) left++;
        }
        RemoteViews v = frame("To do", list.isEmpty() || w < 150 ? "" : left == 0 ? "All done" : left + " left", "tasks");
        v.setViewVisibility(R.id.action, View.VISIBLE);
        v.setInt(R.id.action, "setColorFilter", ink);
        v.setContentDescription(R.id.action, "Add a task");
        v.setOnClickPendingIntent(R.id.action, open("add"));
        if (list.isEmpty()) return empty(v, "Nothing for today");
        int rows = Math.max(1, (int) ((h - 60) / 48));
        for (int i = 0; i < Math.min(rows, list.size()); i++) {
            JSONObject t = list.get(i);
            boolean done = t.getBoolean("done");
            RemoteViews row = part(R.layout.widget_task);
            row.setImageViewBitmap(R.id.check, WidgetArt.check(done, t.getInt("priority") == 3 ? color("warm") : soft, accent, onAccent));
            row.setContentDescription(R.id.check, (done ? "Reopen " : "Finish ") + t.getString("title"));
            row.setOnClickPendingIntent(R.id.check, tap(new JSONObject().put("type", "task").put("id", t.getString("id")).put("done", !done)));
            row.setTextViewText(R.id.name, t.getString("title"));
            row.setTextColor(R.id.name, done ? soft : ink);
            if (done) row.setInt(R.id.name, "setPaintFlags", Paint.STRIKE_THRU_TEXT_FLAG | Paint.ANTI_ALIAS_FLAG);
            String meta = t.getString("meta");
            row.setViewVisibility(R.id.status, meta.isEmpty() ? View.GONE : View.VISIBLE);
            row.setTextViewText(R.id.status, meta);
            row.setTextColor(R.id.status, t.getBoolean("late") && !done ? color("warm") : soft);
            row.setOnClickPendingIntent(R.id.text, open("tasks"));
            v.addView(R.id.body, row);
        }
        return v;
    }

    private RemoteViews water(float w, float h) throws JSONException {
        String id = linked("water");
        if (id == null) return message("water", "Add a water habit in Florendar", "today/water");
        JSONObject x = habit(id);
        double v = value(x);
        double target = x.getDouble("target");
        RemoteViews dial = dial(WidgetArt.glass((float) (v / target)), number(v) + " of " + number(target), "today/water");
        step(dial, R.id.less, id, "Take one back", v > 0 ? -1 : 0, true);
        step(dial, R.id.more, id, "Add one", 1, true);
        // Too narrow for both buttons and the number.
        if (w < 150) dial.setViewVisibility(R.id.less, View.GONE);
        dial.setContentDescription(R.id.art, number(v) + " of " + number(target) + " " + x.getString("unit"));
        return around("water", x.getString("name"), v >= target ? "Glass full" : "", "today/water", h >= 190, dial);
    }

    private RemoteViews sleep(float w, float h) throws JSONException {
        String id = linked("sleep");
        if (id == null) return message("sleep", "Add a sleep habit in Florendar", "today/sleep");
        JSONObject x = habit(id);
        double v = value(x);
        double target = x.getDouble("target");
        String hours = (int) v + "h" + (v % 1 > 0 ? " 30m" : "");
        RemoteViews dial = dial(WidgetArt.moon(v, target, hours), v == 0 ? "Last night?" : v < target ? number(target - v) + "h short" : "Well rested", "today/sleep");
        // The first tap starts from the usual night instead of from nothing.
        step(dial, R.id.less, id, "Half an hour less", v == 0 ? target - 0.5 : v - 0.5, false);
        step(dial, R.id.more, id, "Half an hour more", v == 0 ? target : Math.min(12, v + 0.5), false);
        if (w < 150) dial.setViewVisibility(R.id.status, View.GONE);
        dial.setContentDescription(R.id.art, v == 0 ? "Sleep not logged yet" : hours + " of sleep");
        return around("sleep", "Sleep", "", "today/sleep", h >= 190, dial);
    }

    private void step(RemoteViews v, int button, String id, String label, double value, boolean add) throws JSONException {
        v.setContentDescription(button, label);
        if (add && value == 0) v.setOnClickPendingIntent(button, open("today"));
        else v.setOnClickPendingIntent(button, tap(new JSONObject().put("type", add ? "add" : "set").put("id", id).put("value", value)));
    }

    private RemoteViews mood(float w, float h) throws JSONException {
        JSONObject moods = data.getJSONObject("moods");
        int now = moods.isNull(day) ? -1 : moods.getInt(day);
        RemoteViews v = frame("Mood", now < 0 ? "How do you feel?" : MOODS[now], "today/mood");
        if (h < 116) v.setViewVisibility(R.id.head, View.GONE);
        RemoteViews row = part(R.layout.widget_row);
        for (int i = 0; i < FACES.length; i++) {
            RemoteViews face = part(R.layout.widget_mood);
            face.setTextViewText(R.id.name, FACES[i]);
            if (w < 220) face.setTextViewTextSize(R.id.name, TypedValue.COMPLEX_UNIT_SP, 20);
            face.setInt(R.id.cell_bg, "setColorFilter", i == now ? blend(card, accent, 0.45f) : card);
            face.setContentDescription(R.id.cell, MOODS[i] + (i == now ? ", chosen" : ""));
            face.setOnClickPendingIntent(R.id.cell, tap(new JSONObject().put("type", "mood").put("value", i == now ? JSONObject.NULL : i)));
            row.addView(R.id.row, face);
        }
        v.addView(R.id.body, row);
        return v;
    }

    private RemoteViews goals(float w, float h) throws JSONException {
        JSONArray all = data.getJSONArray("goals");
        if (all.length() == 0) return message("goals", "Add a goal for this year", "goals");
        int done = 0;
        for (int i = 0; i < all.length(); i++) if (all.getJSONObject(i).getDouble("share") >= 1) done++;
        RemoteViews v = frame("Goals", done > 0 ? done + " of " + all.length() + " reached" : "", "goals");
        int rows = Math.max(1, (int) ((h - 60) / 50));
        for (int i = 0; i < Math.min(rows, all.length()); i++) {
            JSONObject g = all.getJSONObject(i);
            RemoteViews row = part(R.layout.widget_goal);
            row.setTextViewText(R.id.name, g.getString("title"));
            row.setTextColor(R.id.name, ink);
            row.setTextViewText(R.id.status, g.getString("label"));
            row.setTextColor(R.id.status, soft);
            row.setImageViewBitmap(R.id.bar, WidgetArt.bar((float) g.getDouble("share"), (int) (w - 32) * 2, blend(card, ink, 0.16f), accent));
            v.addView(R.id.body, row);
        }
        return v;
    }

    private RemoteViews vision(int id, float w, float h) throws JSONException {
        JSONArray all = data.getJSONArray("visions");
        if (all.length() == 0) return message("vision", "Add a picture to your vision board", "vision");
        // One further each day, and on each tap of the arrow.
        int at = (int) ((LocalDate.parse(day).toEpochDay() + store.turn(id)) % all.length());
        JSONObject x = all.getJSONObject(at);
        Bitmap from = picture(x.getString("key"));
        if (from == null) return message("vision", x.getString("caption"), "vision");
        RemoteViews v = part(R.layout.widget_vision);
        v.setImageViewBitmap(R.id.art, WidgetArt.cover(from, w, h, 22));
        v.setContentDescription(R.id.art, "Vision board: " + x.getString("caption"));
        v.setTextViewText(R.id.name, x.getString("caption"));
        v.setOnClickPendingIntent(R.id.art, open("vision"));
        v.setViewVisibility(R.id.action, all.length() > 1 ? View.VISIBLE : View.GONE);
        v.setContentDescription(R.id.action, "Next picture");
        v.setOnClickPendingIntent(R.id.action, send(NEXT, String.valueOf(id)));
        return v;
    }

    private RemoteViews breathe(float h) throws JSONException {
        RemoteViews dial = dial(WidgetArt.lotus(), "", "today/breathe");
        dial.setViewVisibility(R.id.controls, View.GONE);
        dial.setContentDescription(R.id.art, "Begin breathing exercise");
        String id = linked("breathe");
        double min = id == null ? 0 : value(habit(id));
        return around("breathe", "Breathe", min > 0 ? number(min) + " min today" : "", "today/breathe", h >= 140, dial);
    }

    /* ---------- pieces ---------- */

    private RemoteViews part(int layout) {
        return new RemoteViews(context.getPackageName(), layout);
    }

    private RemoteViews frame(String title, String sub, String target) {
        return blank(R.drawable.widget_card, card, title, ink, sub, soft, target);
    }

    /**
     * The home screen keeps a widget's views and applies each update on top of them. So this empties the
     * widget and sets everything that any state changes, or the last look would shine through.
     */
    private RemoteViews blank(int back, int tint, String title, int titleColor, String sub, int subColor, String target) {
        RemoteViews v = part(R.layout.widget_frame);
        v.removeAllViews(R.id.body);
        v.setViewVisibility(R.id.body, View.VISIBLE);
        v.setViewVisibility(R.id.empty, View.GONE);
        v.setViewVisibility(R.id.head, View.VISIBLE);
        v.setViewVisibility(R.id.action, View.GONE);
        v.setImageViewResource(R.id.action, R.drawable.widget_ic_plus);
        v.setImageViewResource(R.id.bg, back);
        v.setInt(R.id.bg, "setColorFilter", tint);
        v.setTextViewText(R.id.title, title);
        v.setTextColor(R.id.title, titleColor);
        v.setTextViewText(R.id.sub, sub);
        v.setTextColor(R.id.sub, subColor);
        v.setOnClickPendingIntent(android.R.id.background, open(target));
        return v;
    }

    /** A frame with the tile's own night sky, water or dusk behind it, which has light text in every color scheme. */
    private RemoteViews around(String kind, String title, String sub, String target, boolean head, RemoteViews inside) {
        int back = kind.equals("water") ? R.drawable.widget_water : kind.equals("sleep") ? R.drawable.widget_sleep : R.drawable.widget_breathe;
        // A see-through tint leaves the picture as it is.
        RemoteViews v = blank(back, Color.TRANSPARENT, title, 0xfff2f0ec, sub, 0xffcfcfdc, target);
        v.setViewVisibility(R.id.head, head ? View.VISIBLE : View.GONE);
        v.addView(R.id.body, inside);
        return v;
    }

    private RemoteViews dial(Bitmap art, String status, String target) {
        RemoteViews v = part(R.layout.widget_dial);
        v.setImageViewBitmap(R.id.art, art);
        v.setTextViewText(R.id.status, status);
        v.setOnClickPendingIntent(R.id.art, open(target));
        return v;
    }

    private RemoteViews empty(RemoteViews v, String text) {
        v.setViewVisibility(R.id.body, View.GONE);
        v.setViewVisibility(R.id.empty, View.VISIBLE);
        v.setTextViewText(R.id.empty, text);
        v.setTextColor(R.id.empty, soft);
        return v;
    }

    private RemoteViews message(String kind, String text, String target) {
        int name = context.getResources().getIdentifier("widget_" + kind, "string", context.getPackageName());
        return empty(frame(context.getString(name), "", target), text);
    }

    private PendingIntent open(String target) {
        Intent i = new Intent(context, MainActivity.class).setAction(OPEN + ":" + target).putExtra(OPEN, target);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private PendingIntent tap(JSONObject what) throws JSONException {
        return send(TAP, what.put("day", day).toString());
    }

    /** The action holds the details too, because Android treats intents that differ only in extras as one. */
    private PendingIntent send(String action, String detail) {
        Intent i = new Intent(context, Widgets.Taps.class).setAction(action + ":" + detail).putExtra(action, detail);
        return PendingIntent.getBroadcast(context, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /* ---------- the data ---------- */

    private JSONObject habit(String id) throws JSONException {
        return data.getJSONObject("habits").getJSONObject(id);
    }

    private String linked(String widget) throws JSONException {
        String id = data.getJSONObject("linked").optString(widget);
        return id.isEmpty() ? null : id;
    }

    private double value(JSONObject habit) throws JSONException {
        return habit.getJSONObject("values").optDouble(day, 0);
    }

    private boolean isDone(JSONObject habit) throws JSONException {
        return value(habit) >= habit.getDouble("target");
    }

    private boolean locked(JSONObject habit) throws JSONException {
        JSONArray days = habit.getJSONArray("locked");
        for (int i = 0; i < days.length(); i++) if (days.getString(i).equals(day)) return true;
        return false;
    }

    private String status(JSONObject x) throws JSONException {
        double v = value(x);
        double target = x.getDouble("target");
        boolean done = v >= target;
        return switch (x.getString("kind")) {
            case "check" -> done ? "Done" : x.getBoolean("weekly") ? "Once a week" : "Not yet";
            case "minutes" -> done ? minutes(v) : minutes(v) + " / " + minutes(target);
            default -> done ? number(v) + " " + x.getString("unit") : number(v) + " / " + number(target);
        };
    }

    private static String number(double n) {
        return NumberFormat.getInstance().format(n);
    }

    private static String minutes(double n) {
        int h = (int) (n / 60);
        long m = Math.round(n % 60);
        return h == 0 ? m + "m" : m == 0 ? h + "h" : h + "h " + m + "m";
    }

    private int color(String name) {
        return Color.parseColor(data.optJSONObject("colors").optString(name));
    }

    private static int blend(int a, int b, float share) {
        return Color.rgb(
            Math.round(Color.red(a) + (Color.red(b) - Color.red(a)) * share),
            Math.round(Color.green(a) + (Color.green(b) - Color.green(a)) * share),
            Math.round(Color.blue(a) + (Color.blue(b) - Color.blue(a)) * share)
        );
    }

    private Bitmap picture(String key) {
        if (!pictures.containsKey(key)) pictures.put(key, store.picture(key));
        return pictures.get(key);
    }
}
