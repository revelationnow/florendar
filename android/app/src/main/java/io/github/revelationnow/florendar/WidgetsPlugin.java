package io.github.revelationnow.florendar;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.util.List;
import org.json.JSONException;

/** The planner's side of the home screen widgets. See src/widgets/home.ts. */
@CapacitorPlugin(name = "Widgets")
public class WidgetsPlugin extends Plugin {

    private WidgetStore store;
    private String target;
    private final Runnable tell = () -> notifyListeners("tap", new JSObject());

    @Override
    public void load() {
        store = new WidgetStore(getContext());
        Widgets.onTap = tell;
        take(getActivity().getIntent());
    }

    @Override
    protected void handleOnDestroy() {
        if (Widgets.onTap == tell) Widgets.onTap = null;
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        if (take(intent)) notifyListeners("open", new JSObject());
    }

    /** Reopening from the list of recent apps hands over the old intent again, which must not count. */
    private boolean take(Intent intent) {
        if (intent == null || (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return false;
        String to = intent.getStringExtra(WidgetViews.OPEN);
        if (to == null) return false;
        intent.removeExtra(WidgetViews.OPEN);
        target = to;
        return true;
    }

    @PluginMethod
    public void opened(PluginCall call) {
        JSObject o = new JSObject();
        o.put("target", target == null ? JSObject.NULL : target);
        target = null;
        call.resolve(o);
    }

    @PluginMethod
    public void taps(PluginCall call) {
        call.resolve(new JSObject().put("taps", store.taps().toString()));
    }

    @PluginMethod
    public void update(PluginCall call) {
        try {
            store.update(call.getString("data"), call.getInt("done", 0));
        } catch (JSONException e) {
            call.reject("Widgets not updated", e);
            return;
        }
        Widgets.show(getContext());
        call.resolve();
    }

    @PluginMethod
    public void pictures(PluginCall call) {
        JSArray keys = new JSArray();
        for (String k : store.pictures()) keys.put(k);
        call.resolve(new JSObject().put("keys", keys));
    }

    @PluginMethod
    public void savePicture(PluginCall call) {
        try {
            store.savePicture(call.getString("key", ""), call.getString("data", ""));
            call.resolve();
        } catch (IOException | IllegalArgumentException e) {
            call.reject("Picture not saved", e);
        }
    }

    @PluginMethod
    public void keepPictures(PluginCall call) {
        try {
            List<String> keep = call.getArray("keys").toList();
            for (String k : store.pictures()) if (!keep.contains(k)) store.deletePicture(k);
            call.resolve();
        } catch (JSONException e) {
            call.reject("Pictures not cleared", e);
        }
    }

    @PluginMethod
    public void add(PluginCall call) {
        Context context = getContext();
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        Class<?> kind = Widgets.KINDS.get(call.getString("kind", ""));
        boolean asked = kind != null && manager != null && manager.isRequestPinAppWidgetSupported()
            && manager.requestPinAppWidget(new ComponentName(context, kind), null, null);
        call.resolve(new JSObject().put("asked", asked));
    }
}
