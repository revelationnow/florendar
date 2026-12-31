package io.github.revelationnow.florendar;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.Iterator;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * What the widgets know: the planner's latest copy of its data (see src/data/widgets.ts), the taps the
 * planner hasn't picked up yet, and pictures. Shown is always the copy with those taps on top.
 */
final class WidgetStore {

    private static final Object LOCK = new Object();
    private final Context context;
    private final SharedPreferences prefs;

    WidgetStore(Context context) {
        this.context = context;
        prefs = context.getSharedPreferences("widgets", Context.MODE_PRIVATE);
    }

    JSONArray taps() {
        try {
            return new JSONArray(prefs.getString("taps", "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    void addTap(JSONObject tap) throws JSONException {
        synchronized (LOCK) {
            int n = prefs.getInt("n", 0) + 1;
            tap.put("n", n).put("at", System.currentTimeMillis());
            prefs.edit().putInt("n", n).putString("taps", taps().put(tap).toString()).commit();
        }
    }

    void update(String data, int done) throws JSONException {
        synchronized (LOCK) {
            JSONArray left = new JSONArray();
            JSONArray all = taps();
            for (int i = 0; i < all.length(); i++) if (all.getJSONObject(i).getInt("n") > done) left.put(all.get(i));
            prefs.edit().putString("data", data).putString("taps", left.toString()).commit();
        }
    }

    /** Null until the app has been opened once. */
    JSONObject data() {
        synchronized (LOCK) {
            String text = prefs.getString("data", null);
            if (text == null) return null;
            try {
                JSONObject data = new JSONObject(text);
                JSONArray taps = taps();
                for (int i = 0; i < taps.length(); i++) apply(data, taps.getJSONObject(i));
                return data;
            } catch (JSONException e) {
                return null;
            }
        }
    }

    /** The same change the planner will make when it picks the tap up. */
    static void apply(JSONObject data, JSONObject tap) throws JSONException {
        String day = tap.getString("day");
        JSONObject days = data.getJSONObject("days");
        switch (tap.getString("type")) {
            case "mood" -> data.getJSONObject("moods").put(day, tap.isNull("value") ? null : tap.getInt("value"));
            case "task" -> {
                boolean done = tap.getBoolean("done");
                for (Iterator<String> it = days.keys(); it.hasNext(); ) {
                    String d = it.next();
                    JSONArray tasks = days.getJSONObject(d).getJSONArray("tasks");
                    for (int i = 0; i < tasks.length(); i++) {
                        JSONObject t = tasks.getJSONObject(i);
                        if (!t.getString("id").equals(tap.getString("id"))) continue;
                        // Later days don't show what was finished before them.
                        if (d.equals(day)) t.put("done", done);
                        else if (d.compareTo(day) > 0) t.put("gone", done);
                    }
                }
            }
            default -> {
                JSONObject habit = data.getJSONObject("habits").optJSONObject(tap.getString("id"));
                if (habit == null) return;
                JSONObject values = habit.getJSONObject("values");
                double value = tap.getDouble("value");
                if (tap.getString("type").equals("add")) value += values.optDouble(day, 0);
                value = Math.max(0, Math.round(value * 100) / 100.0);
                values.put(day, value);
                if (!habit.getBoolean("weekly") || !days.has(day)) return;
                // Once a week counts for the days after it too.
                String week = days.getJSONObject(day).getString("week");
                boolean done = value >= habit.getDouble("target");
                JSONArray locked = new JSONArray();
                for (Iterator<String> it = days.keys(); it.hasNext(); ) {
                    String d = it.next();
                    if (d.equals(day) || !days.getJSONObject(d).getString("week").equals(week)) continue;
                    values.put(d, value);
                    if (done) locked.put(d);
                }
                habit.put("locked", locked);
            }
        }
    }

    int turn(int widget) {
        return prefs.getInt("turn-" + widget, 0);
    }

    void nextTurn(int widget) {
        prefs.edit().putInt("turn-" + widget, turn(widget) + 1).commit();
    }

    void forget(int[] widgets) {
        SharedPreferences.Editor e = prefs.edit();
        for (int id : widgets) e.remove("turn-" + id);
        e.apply();
    }

    private File folder() {
        File f = new File(context.getFilesDir(), "widgets");
        f.mkdirs();
        return f;
    }

    private File file(String key) {
        if (!key.matches("[\\w-]{1,120}")) throw new IllegalArgumentException("Not a picture name");
        return new File(folder(), key);
    }

    String[] pictures() {
        String[] names = folder().list((dir, name) -> !name.endsWith(".new"));
        return names == null ? new String[0] : names;
    }

    void savePicture(String key, String base64) throws IOException {
        File to = file(key);
        File part = new File(folder(), key + ".new");
        try (FileOutputStream out = new FileOutputStream(part)) {
            out.write(Base64.decode(base64, Base64.DEFAULT));
        }
        if (!part.renameTo(to)) throw new IOException("Picture not saved");
    }

    void deletePicture(String key) {
        file(key).delete();
    }

    Bitmap picture(String key) {
        return BitmapFactory.decodeFile(file(key).getPath());
    }
}
