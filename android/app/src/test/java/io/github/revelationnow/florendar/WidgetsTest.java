package io.github.revelationnow.florendar;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.app.Application;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.RemoteViews;
import android.widget.TextView;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Iterator;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;

/** Shows the real widgets with the app's example data, and taps them. */
@RunWith(RobolectricTestRunner.class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = 35, application = Application.class, qualifiers = "w411dp-h891dp-xhdpi")
public class WidgetsTest {

    private static final float DP = 2;
    private Application context;
    private WidgetStore store;
    private final String today = LocalDate.now().toString();

    @Before
    public void load() throws Exception {
        context = RuntimeEnvironment.getApplication();
        store = new WidgetStore(context);
        JSONObject all;
        try (InputStream in = getClass().getResourceAsStream("/widgets.json")) {
            all = new JSONObject(new String(in.readAllBytes(), StandardCharsets.UTF_8));
        }
        JSONObject pictures = all.getJSONObject("pictures");
        for (Iterator<String> it = pictures.keys(); it.hasNext(); ) {
            String k = it.next();
            store.savePicture(k, pictures.getString(k));
        }
        store.update(moved(all.getJSONObject("data")), 0);
    }

    /** The example week, starting today. */
    private static String moved(JSONObject data) throws Exception {
        String first = null;
        for (Iterator<String> it = data.getJSONObject("days").keys(); it.hasNext(); ) {
            String d = it.next();
            if (first == null || d.compareTo(first) < 0) first = d;
        }
        String text = data.toString();
        for (int i = 6; i >= 0; i--) text = text.replace(LocalDate.parse(first).plusDays(i).toString(), "@" + i);
        for (int i = 0; i < 7; i++) text = text.replace("@" + i, LocalDate.now().plusDays(i).toString());
        return text;
    }

    private View show(String kind, float w, float h) throws Exception {
        WidgetViews views = new WidgetViews(context, store, store.data(), today);
        Activity a = Robolectric.buildActivity(Activity.class).setup().get();
        FrameLayout parent = new FrameLayout(a);
        a.setContentView(parent);
        View v = views.build(kind, 1, w, h).apply(a, parent);
        parent.addView(v, new FrameLayout.LayoutParams((int) (w * DP), (int) (h * DP)));
        v.measure(View.MeasureSpec.makeMeasureSpec((int) (w * DP), View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec((int) (h * DP), View.MeasureSpec.EXACTLY));
        v.layout(0, 0, (int) (w * DP), (int) (h * DP));
        return v;
    }

    private static View find(View v, String label) {
        if (v.getContentDescription() != null && v.getContentDescription().toString().startsWith(label)) return v;
        if (v instanceof ViewGroup g) for (int i = 0; i < g.getChildCount(); i++) {
            View f = find(g.getChildAt(i), label);
            if (f != null) return f;
        }
        return null;
    }

    private static boolean says(View v, String text) {
        if (v instanceof TextView t && t.getText().toString().equals(text)) return true;
        if (v instanceof ViewGroup g) for (int i = 0; i < g.getChildCount(); i++) if (says(g.getChildAt(i), text)) return true;
        return false;
    }

    private void press(View v) {
        assertNotNull(v);
        assertTrue(v.performClick());
        shadowOf(android.os.Looper.getMainLooper()).idle();
    }

    @Test
    public void waterCountsUpAndDown() throws Exception {
        View v = show("water", 170, 200);
        assertTrue(says(v, "5 of 8"));
        press(find(v, "Add one"));
        press(find(v, "Add one"));
        press(find(v, "Take one back"));
        assertTrue(says(show("water", 170, 200), "6 of 8"));
        JSONArray taps = store.taps();
        assertEquals(3, taps.length());
        assertEquals(today, taps.getJSONObject(0).getString("day"));
        assertEquals(1, taps.getJSONObject(0).getInt("n"));
    }

    @Test
    public void tapsStayUntilThePlannerHasThem() throws Exception {
        String before = context.getSharedPreferences("widgets", 0).getString("data", "");
        press(find(show("water", 170, 200), "Add one"));
        press(find(show("water", 170, 200), "Add one"));
        store.update(before, 1);
        assertEquals(1, store.taps().length());
        assertTrue(says(show("water", 170, 200), "6 of 8"));
    }

    @Test
    public void sleepStartsFromTheUsualNight() throws Exception {
        JSONObject data = store.data();
        data.getJSONObject("habits").getJSONObject(data.getJSONObject("linked").getString("sleep")).put("values", new JSONObject());
        store.update(data.toString(), 0);
        press(find(show("sleep", 250, 200), "Half an hour more"));
        press(find(show("sleep", 250, 200), "Half an hour less"));
        assertNotNull(find(show("sleep", 250, 200), "7h 30m of sleep"));
    }

    @Test
    public void tasksAndMoodFlip() throws Exception {
        press(find(show("tasks", 320, 260), "Finish Reply to landlord"));
        press(find(show("tasks", 320, 260), "Reopen Reply to landlord"));
        press(find(show("tasks", 320, 260), "Finish Reply to landlord"));
        assertNotNull(find(show("tasks", 320, 260), "Reopen Reply to landlord"));
        press(find(show("mood", 320, 100), "Good"));
        assertNotNull(find(show("mood", 320, 100), "Good, chosen"));
        press(find(show("mood", 320, 100), "Good"));
        assertEquals(null, find(show("mood", 320, 100), "Good, chosen"));
    }

    @Test
    public void aHabitBloomsAndClears() throws Exception {
        View cell = find(show("habits", 700, 500), "Skincare PM, Not yet");
        press(cell);
        View done = find(show("habits", 700, 500), "Skincare PM, Done");
        press(done);
        assertNotNull(find(show("habits", 700, 500), "Skincare PM, Not yet"));
    }

    @Test
    public void theArrowShowsTheOtherHabits() throws Exception {
        assertEquals(null, find(show("habits", 320, 200), "Read, "));
        press(find(show("habits", 320, 200), "More habits"));
        assertNotNull(find(show("habits", 320, 200), "Read, "));
    }

    @Test
    public void onceAWeekCountsForTheRestOfTheWeek() throws Exception {
        JSONObject x = new JSONObject("{\"weekly\":true,\"target\":1,\"values\":{},\"locked\":[]}");
        JSONObject data = new JSONObject().put("habits", new JSONObject().put("h", x)).put("days", new JSONObject()
            .put("2026-12-26", new JSONObject().put("week", "a")).put("2026-12-27", new JSONObject().put("week", "a")).put("2026-12-28", new JSONObject().put("week", "b")));
        WidgetStore.apply(data, new JSONObject("{\"type\":\"set\",\"id\":\"h\",\"value\":1,\"day\":\"2026-12-26\"}"));
        assertEquals(1, x.getJSONObject("values").getInt("2026-12-27"));
        assertFalse(x.getJSONObject("values").has("2026-12-28"));
        assertEquals("[\"2026-12-27\"]", x.getJSONArray("locked").toString());
    }

    @Test
    public void openingLeadsToTheRightPage() throws Exception {
        press(find(show("breathe", 170, 170), "Begin"));
        Intent i = shadowOf(context).getNextStartedActivity();
        assertEquals("today/breathe", i.getStringExtra(WidgetViews.OPEN));
        press(find(show("tasks", 320, 260), "Add a task"));
        assertEquals("add", shadowOf(context).getNextStartedActivity().getStringExtra(WidgetViews.OPEN));
    }

    @Test
    public void saysWhatToDoWithoutData() throws Exception {
        store.update("{\"ready\":false}", 0);
        for (String kind : Widgets.KINDS.keySet()) assertTrue(kind, says(show(kind, 200, 150), "Open Florendar to get started"));
        WidgetViews late = new WidgetViews(context, store, new JSONObject("{\"ready\":true,\"days\":{}}"), today);
        assertNotNull(late.build("water", 1, 200, 200));
    }

    /** The whole way through Android: placed, resized, tapped, and the arrow on the vision board. */
    @Test
    public void placedWidgetsRefresh() throws Exception {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int id = shadowOf(manager).createWidget(Widgets.Water.class, R.layout.widget_start);
        Bundle size = new Bundle();
        size.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 170);
        size.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 300);
        size.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 120);
        size.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 200);
        manager.updateAppWidgetOptions(id, size);
        assertEquals(1, manager.getAppWidgetIds(new ComponentName(context, Widgets.Water.class)).length);
        Widgets.show(context);
        View v = shadowOf(manager).getViewFor(id);
        assertTrue(says(v, "5 of 8"));
        press(find(v, "Add one"));
        assertTrue(says(shadowOf(manager).getViewFor(id), "6 of 8"));
        context.sendBroadcast(new Intent(context, Widgets.Taps.class).putExtra(WidgetViews.NEXT, "9"));
        shadowOf(android.os.Looper.getMainLooper()).idle();
        assertEquals(1, store.turn(9));
    }

    /** A launcher keeps the views it has and applies each update to them, so nothing may be left over or pile up. */
    @Test
    public void anUpdateLooksLikeAFreshWidget() throws Exception {
        JSONObject full = store.data();
        JSONObject none = new JSONObject("{\"ready\":false}");
        JSONObject bare = new JSONObject(full.toString()).put("linked", new JSONObject()).put("goals", new JSONArray()).put("visions", new JSONArray());
        bare.getJSONObject("days").getJSONObject(today).put("habits", new JSONArray()).put("tasks", new JSONArray());
        JSONObject[] states = { none, full, full, bare, full, none, full, full };
        float[][] sizes = { { 320, 200 }, { 320, 200 }, { 320, 330 }, { 320, 200 }, { 250, 110 }, { 320, 330 }, { 170, 190 }, { 320, 330 } };
        StringBuilder wrong = new StringBuilder();
        for (String kind : Widgets.KINDS.keySet()) {
            Activity a = Robolectric.buildActivity(Activity.class).setup().get();
            FrameLayout parent = new FrameLayout(a);
            a.setContentView(parent);
            View kept = null;
            int layout = 0;
            for (int i = 0; i < states.length; i++) {
                float w = sizes[i][0];
                float h = sizes[i][1];
                WidgetViews views = new WidgetViews(context, store, states[i], today);
                RemoteViews next = views.build(kind, 1, w, h);
                if (kept != null && layout == next.getLayoutId()) next.reapply(a, kept);
                else kept = next.apply(a, parent);
                layout = next.getLayoutId();
                if (!picture(kept, w, h).sameAs(picture(views.build(kind, 1, w, h).apply(a, parent), w, h))) wrong.append(kind).append(" at ").append(i).append(", ");
            }
        }
        assertEquals("", wrong.toString());
    }

    private static Bitmap picture(View v, float w, float h) {
        v.measure(View.MeasureSpec.makeMeasureSpec((int) (w * DP), View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec((int) (h * DP), View.MeasureSpec.EXACTLY));
        v.layout(0, 0, (int) (w * DP), (int) (h * DP));
        Bitmap b = Bitmap.createBitmap((int) (w * DP), (int) (h * DP), Bitmap.Config.ARGB_8888);
        v.draw(new Canvas(b));
        return b;
    }

    /** Saves pictures to look at: ./gradlew testDebugUnitTest -PwidgetPictures=/some/folder */
    @Test
    public void everyKindFitsEverySize() throws Exception {
        String to = System.getProperty("widget.pictures", "");
        float[][] sizes = { { 110, 110 }, { 170, 190 }, { 250, 110 }, { 320, 200 }, { 320, 330 }, { 600, 260 } };
        for (String kind : Widgets.KINDS.keySet()) for (float[] s : sizes) {
            View v = show(kind, s[0], s[1]);
            Bitmap b = Bitmap.createBitmap((int) (s[0] * DP), (int) (s[1] * DP), Bitmap.Config.ARGB_8888);
            v.draw(new Canvas(b));
            if (to.isEmpty()) continue;
            new File(to).mkdirs();
            try (FileOutputStream out = new FileOutputStream(new File(to, kind + "-" + (int) s[0] + "x" + (int) s[1] + ".png"))) {
                b.compress(Bitmap.CompressFormat.PNG, 100, out);
            }
        }
    }
}
