package io.github.revelationnow.florendar;

import android.graphics.Bitmap;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;

/** The app's drawings that change with a number, drawn again for the widgets. */
final class WidgetArt {

    private static Paint fill(int color) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(color);
        return p;
    }

    private static Paint line(int color, float width) {
        Paint p = fill(color);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(width);
        p.setStrokeCap(Paint.Cap.ROUND);
        return p;
    }

    private static Path cup() {
        Path p = new Path();
        p.moveTo(62, 52);
        p.lineTo(76, 202);
        p.quadTo(77, 210, 85, 210);
        p.lineTo(155, 210);
        p.quadTo(163, 210, 164, 202);
        p.lineTo(178, 52);
        return p;
    }

    /** A glass, `share` full. */
    static Bitmap glass(float share) {
        float by = 2;
        Bitmap b = Bitmap.createBitmap((int) (128 * by), (int) (172 * by), Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        c.scale(by, by);
        c.translate(-56, -41);
        share = Math.max(0, Math.min(1, share));
        if (share > 0) {
            float top = 206 - share * 132;
            c.save();
            c.clipPath(cup());
            Path wave = new Path();
            wave.moveTo(0, top + 4);
            wave.quadTo(30, top - 4, 60, top + 4);
            wave.quadTo(90, top + 12, 120, top + 4);
            wave.quadTo(150, top - 4, 180, top + 4);
            wave.lineTo(180, 230);
            wave.lineTo(0, 230);
            wave.close();
            Paint water = fill(Color.WHITE);
            water.setShader(new LinearGradient(0, top, 0, 210, 0xffa9dcfa, 0xff3d86c4, Shader.TileMode.CLAMP));
            c.drawPath(wave, water);
            float[][] ice = { { 90, -7, 21, 19, -12 }, { 114, -9, 20, 19, 9 }, { 136, -6, 18, 17, -6 } };
            for (float[] i : ice) {
                RectF r = new RectF(i[0], top + i[1], i[0] + i[2], top + i[1] + i[3]);
                c.save();
                c.rotate(i[4], r.centerX(), r.centerY());
                c.drawRoundRect(r, 4, 4, fill(0x80ffffff));
                c.drawRoundRect(r, 4, 4, line(0xb3ffffff, 1));
                c.restore();
            }
            c.restore();
        }
        c.drawPath(cup(), fill(0x0dffffff));
        c.drawPath(cup(), line(0x80ffffff, 2.5f));
        c.drawOval(62, 45, 178, 59, line(0x8cffffff, 2));
        c.drawLine(76, 72, 84, 180, line(0x66ffffff, 5));
        for (int t = 88; t <= 160; t += 24) c.drawLine(171 - (t - 52) * 0.093f, t, 162 - (t - 52) * 0.093f, t, line(0x73ffffff, 2));
        return b;
    }

    /** The night's arc with the moon at `hours`. */
    static Bitmap moon(double hours, double target, String label) {
        float by = 2;
        Bitmap b = Bitmap.createBitmap((int) (236 * by), (int) (132 * by), Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        c.scale(by, by);
        c.translate(-12, -2);
        for (int[] s : new int[][] { { 20, 20 }, { 60, 12 }, { 230, 30 }, { 243, 80 }, { 14, 70 }, { 180, 10 } }) c.drawCircle(s[0], s[1], 1.2f, fill(0xb3ffffff));
        RectF arc = new RectF(40, 28, 220, 208);
        c.drawArc(arc, 180, 180, false, line(0x29ffffff, 9));
        float turn = (float) (Math.min(12, hours) / 12 * 180);
        if (hours > 0) {
            Paint p = line(Color.WHITE, 9);
            p.setShader(new LinearGradient(40, 0, 220, 0, 0xffa78bf0, 0xffffe3cf, Shader.TileMode.CLAMP));
            c.drawArc(arc, 180, turn, false, p);
        }
        for (int i = 0; i <= 12; i++) {
            double a = Math.PI * (1 - i / 12.0);
            c.drawCircle((float) (130 + Math.cos(a) * 74), (float) (118 - Math.sin(a) * 74), i == Math.round(target) ? 2.4f : 1.1f, fill(0x99ffffff));
        }
        double a = Math.PI - Math.toRadians(turn);
        float x = (float) (130 + Math.cos(a) * 90);
        float y = (float) (118 - Math.sin(a) * 90);
        c.drawCircle(x, y, 23, fill(0x21ffffff));
        c.drawCircle(x, y, 15, fill(0xfffdf8ee));
        c.drawCircle(x - 4, y - 4, 3, fill(0xffe4dccb));
        c.drawCircle(x + 5, y + 4, 4, fill(0xffe9e2d2));
        Paint text = fill(0xffffffff);
        text.setTextAlign(Paint.Align.CENTER);
        text.setTypeface(Typeface.SERIF);
        text.setTextSize(36);
        c.drawText(label, 130, 114, text);
        return b;
    }

    static Bitmap lotus() {
        Bitmap b = Bitmap.createBitmap(360, 360, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        c.translate(180, 180);
        for (int i = 0; i < 8; i++) {
            c.save();
            c.rotate(i * 45);
            c.drawCircle(0, -68, 104, fill(0x338fd0dc));
            c.drawCircle(0, -68, 104, line(0x40ffffff, 2));
            c.restore();
        }
        c.drawCircle(0, 0, 58, fill(0x8c1d3546));
        Paint text = fill(0xffffffff);
        text.setTextAlign(Paint.Align.CENTER);
        text.setTypeface(Typeface.SERIF);
        text.setTextSize(40);
        c.drawText("Begin", 0, 13, text);
        return b;
    }

    static Bitmap check(boolean done, int ring, int accent, int onAccent) {
        Bitmap b = Bitmap.createBitmap(72, 72, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        if (!done) {
            c.drawCircle(36, 36, 32, line(ring, 5));
            return b;
        }
        c.drawCircle(36, 36, 34, fill(accent));
        Paint tick = line(onAccent, 7);
        tick.setStrokeJoin(Paint.Join.ROUND);
        Path p = new Path();
        p.moveTo(21, 37);
        p.lineTo(32, 48);
        p.lineTo(52, 26);
        c.drawPath(p, tick);
        return b;
    }

    static Bitmap bar(float share, int width, int back, int color) {
        int h = 14;
        int w = Math.max(h, Math.min(width, 600));
        Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        c.drawRoundRect(0, 0, w, h, 7, 7, fill(back));
        if (share > 0) c.drawRoundRect(0, 0, Math.max(h, w * Math.min(1, share)), h, 7, 7, fill(color));
        return b;
    }

    /** Fills w by h with the picture, with round corners. The part a little above the middle stays in view. */
    static Bitmap cover(Bitmap from, float w, float h, float corner) {
        float by = Math.min(2, 640 / Math.max(w, h));
        int bw = Math.max(1, Math.round(w * by));
        int bh = Math.max(1, Math.round(h * by));
        Bitmap b = Bitmap.createBitmap(bw, bh, Bitmap.Config.ARGB_8888);
        float scale = Math.max((float) bw / from.getWidth(), (float) bh / from.getHeight());
        Matrix m = new Matrix();
        m.setScale(scale, scale);
        m.postTranslate((bw - from.getWidth() * scale) / 2, (bh - from.getHeight() * scale) * 0.4f);
        BitmapShader shader = new BitmapShader(from, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        shader.setLocalMatrix(m);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        p.setShader(shader);
        new Canvas(b).drawRoundRect(0, 0, bw, bh, corner * by, corner * by, p);
        return b;
    }

    private WidgetArt() {}
}
