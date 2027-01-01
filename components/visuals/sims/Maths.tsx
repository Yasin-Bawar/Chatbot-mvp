"use client";

import { useEffect, useMemo, useRef } from "react";
import { niceStep } from "@/lib/board/expr";
import { combine, graphFn, simplest, slopeAt, type Fraction } from "@/lib/visuals/shapes";
import { fmt } from "../format";
import { arrow, C, dot, grid, text, useAnimatedCanvas } from "./canvas";
import type { Readout, SimProps } from "./types";

/* ---------- graph with a moving point ---------- */

const valueOf = (fn: string, p: Record<string, number>) => {
  const f = graphFn(fn);
  return f ? f.at(p.x, p) : NaN;
};

export function graphReadouts(p: Record<string, number>, fn = "x^2"): Readout[] {
  const f = graphFn(fn);
  const slope = f ? slopeAt((x) => f.at(x, p), p.x) : NaN;
  return [
    { label: "x", value: fmt(p.x) },
    { label: "y", value: fmt(valueOf(fn, p), 2), tone: "accent" },
    { label: "میل", value: fmt(slope, 2) },
  ];
}

const HALF = 6.5; // x goes from −6.5 to 6.5

export function GraphCanvas({ p, fn = "x^2", accent }: SimProps) {
  const f = useMemo(() => graphFn(fn), [fn]);
  // The height of the picture is chosen once per formula, so that moving a slider really moves the curve.
  const tall = useMemo(() => {
    if (!f) return 1;
    const start: Record<string, number> = { a: 1, b: 1, c: 1, d: 1 };
    const ys = Array.from({ length: 53 }, (_, i) => Math.abs(f.at(-HALF + (i / 52) * 2 * HALF, start)))
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
    const typical = ys[Math.floor(ys.length * 0.6)] ?? 1;
    return Math.max(1, typical / HALF);
  }, [f]);

  const ref = useAnimatedCanvas((ctx, w, h) => {
    const ux = w / (2 * HALF);
    const stretch = niceStep(tall * 8) / 1;
    const uy = ux / (tall > 1.5 ? stretch : 1);
    const ox = w / 2;
    const oy = h * 0.55;
    const X = (x: number) => ox + x * ux;
    const Y = (y: number) => oy - y * uy;

    const stepY = niceStep(h / uy, 9);
    ctx.lineWidth = 1;
    ctx.strokeStyle = C.grid;
    ctx.beginPath();
    for (let x = -6; x <= 6; x++) {
      ctx.moveTo(X(x), 0);
      ctx.lineTo(X(x), h);
    }
    const top = Math.floor(oy / uy / stepY);
    const bottom = Math.floor((h - oy) / uy / stepY);
    for (let k = -bottom; k <= top; k++) {
      ctx.moveTo(0, Y(k * stepY));
      ctx.lineTo(w, Y(k * stepY));
    }
    ctx.stroke();
    arrow(ctx, 0, oy, w - 6, oy, C.ink, 1.5);
    arrow(ctx, ox, h, ox, 6, C.ink, 1.5);
    text(ctx, "x", w - 14, oy - 14, { size: 14, weight: 700 });
    text(ctx, "y", ox + 14, 14, { size: 14, weight: 700 });
    for (let x = -6; x <= 6; x += ux < 34 ? 2 : 1) if (x) text(ctx, fmt(x), X(x), oy + 13, { size: 11.5, color: C.muted });
    for (let k = -bottom; k <= top; k++) if (k) text(ctx, fmt(k * stepY, stepY < 1 ? 1 : 0), ox - 8, Y(k * stepY), { size: 11.5, color: C.muted, align: "right" });
    if (!f) return;

    const at = (x: number) => f.at(x, p);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    ctx.beginPath();
    let pen = false;
    let last = 0;
    for (let px = 0; px <= w; px += 1.5) {
      const y = Y(at((px - ox) / ux));
      const ok = Number.isFinite(y) && y > -h * 3 && y < h * 4;
      // No line across a jump, as in 1/x and tan x.
      if (!ok || (pen && Math.abs(y - last) > h * 1.5)) pen = false;
      if (ok) {
        if (pen) ctx.lineTo(px, y);
        else ctx.moveTo(px, y);
        pen = true;
        last = y;
      }
    }
    ctx.stroke();

    const y = at(p.x);
    if (!Number.isFinite(y)) {
      text(ctx, "در این نقطه تعریف نشده", X(p.x), 34, { size: 13, color: "#b91c1c", bg: "#fff" });
      return;
    }
    const [px, py] = [X(p.x), Y(y)];
    // The tangent shows the slope.
    const m = slopeAt(at, p.x);
    if (Number.isFinite(m)) {
      const run = 1.6 / Math.hypot(1, (m * uy) / ux);
      ctx.strokeStyle = C.warm;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(X(p.x - run), Y(y - m * run));
      ctx.lineTo(X(p.x + run), Y(y + m * run));
      ctx.stroke();
    }
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = C.muted;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(px, oy);
    ctx.lineTo(px, py);
    ctx.lineTo(ox, py);
    ctx.stroke();
    ctx.setLineDash([]);
    dot(ctx, px, py, 7, C.warm);
    const ly = Math.min(h - 20, Math.max(20, py - 24));
    text(ctx, `(${fmt(p.x)} , ${fmt(y, 2)})`, Math.min(w - 60, Math.max(60, px)), ly, { size: 13.5, weight: 700, bg: "rgba(255,255,255,0.92)" });
  });
  return <canvas ref={ref} />;
}

/* ---------- fractions ---------- */

const show = ([n, d]: Fraction) => `${fmt(n)}/${fmt(d)}`;
/** Left-to-right, so that 3/4 never turns into 4/3 inside Dari text. */
const ltr = (s: string) => `\u2066${s}\u2069`;
const fractions = (p: Record<string, number>) => ({
  op: Math.round(p.op),
  x: [Math.round(p.n1), Math.round(p.d1)] as Fraction,
  y: [Math.round(p.n2), Math.round(p.d2)] as Fraction,
});

export function fractionReadouts(p: Record<string, number>): Readout[] {
  const { op, x, y } = fractions(p);
  const vx = x[0] / x[1];
  const vy = y[0] / y[1];
  if (op === 0) return [{ label: "عدد اعشاری", value: fmt(vx, 2), tone: "accent" }, { label: "فیصد", value: fmt(vx * 100), unit: "٪" }, { label: "ساده‌شده", value: ltr(show(simplest(x))) }];
  if (op === 1) return [{ label: "مقایسه", value: ltr(`${show(x)} ${vx > vy ? ">" : vx < vy ? "<" : "="} ${show(y)}`), tone: "accent" }];
  const sum = combine(x, y, op === 3);
  return [
    { label: "مخرج مشترک", value: fmt(sum.pieces) },
    { label: "جواب", value: ltr(show(sum.result)), tone: "accent" },
    { label: "ساده‌شده", value: ltr(show(simplest(sum.result))) },
  ];
}

const FIRST = "#4f46e5";
const SECOND = "#f59e0b";
const SUM = "#16a34a";

export function FractionCanvas({ p }: SimProps) {
  const ref = useAnimatedCanvas((ctx, w, h) => {
    grid(ctx, w, h);
    const { op, x, y } = fractions(p);

    /** n/d as one or more round breads, cut into d pieces. */
    const breads = (cx: number, cy: number, r: number, [n, d]: Fraction, color: string, width: number) => {
      const count = Math.max(1, Math.ceil(n / d));
      const each = Math.min(r, width / (count * 2.2));
      for (let i = 0; i < count; i++) {
        const mx = cx + (i - (count - 1) / 2) * each * 2.2;
        for (let k = 0; k < d; k++) {
          const a0 = -Math.PI / 2 + (k / d) * Math.PI * 2;
          const a1 = -Math.PI / 2 + ((k + 1) / d) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(mx, cy);
          ctx.arc(mx, cy, each, a0, a1);
          ctx.closePath();
          ctx.fillStyle = i * d + k < n ? color : "#fff";
          ctx.fill();
          ctx.strokeStyle = i * d + k < n ? "#fff" : C.faint;
          ctx.lineWidth = 2;
          if (d > 1) ctx.stroke();
        }
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(mx, cy, each, 0, 7);
        ctx.stroke();
      }
      return each;
    };
    /** n/d written the school way. */
    const written = (cx: number, cy: number, [n, d]: Fraction, color: string, size = 26) => {
      text(ctx, fmt(n), cx, cy - size * 0.62, { size, weight: 800, color });
      text(ctx, fmt(d), cx, cy + size * 0.68, { size, weight: 800, color });
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx - size * 0.62, cy);
      ctx.lineTo(cx + size * 0.62, cy);
      ctx.stroke();
    };
    /** Coloured pieces of a bar that is one whole long (longer when there is more than one whole). */
    const bar = (top: number, pieces: number, parts: { from: number; n: number; color: string }[], wholes: number) => {
      const bw = Math.min(w - 60, 640);
      const left = (w - bw) / 2;
      const size = bw / (pieces * wholes);
      const tall = Math.min(38, h * 0.085);
      for (const q of parts) {
        ctx.fillStyle = q.color;
        ctx.fillRect(left + q.from * size, top, q.n * size, tall);
      }
      ctx.strokeStyle = "rgba(30, 41, 59, 0.35)";
      ctx.lineWidth = 1;
      if (size > 3)
        for (let i = 1; i < pieces * wholes; i++) {
          ctx.beginPath();
          ctx.moveTo(left + i * size, top);
          ctx.lineTo(left + i * size, top + tall);
          ctx.stroke();
        }
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2;
      for (let i = 0; i < wholes; i++) ctx.strokeRect(left + i * pieces * size, top, pieces * size, tall);
      return tall;
    };

    if (op === 0) {
      const r = Math.min(h * 0.26, w * 0.28);
      breads(w / 2, h * 0.36, r, x, FIRST, w * 0.9);
      written(w / 2, h * 0.76, x, FIRST, 32);
      text(ctx, "صورت: چند تکه داریم", w / 2 + 40, h * 0.76 - 20, { size: 13, color: C.muted, align: "left" });
      text(ctx, "مخرج: یک کل چند تکه شده", w / 2 + 40, h * 0.76 + 22, { size: 13, color: C.muted, align: "left" });
      return;
    }
    const r = Math.min(h * 0.17, w * 0.17);
    const [lx, rx] = [w * 0.27, w * 0.73];
    breads(lx, h * 0.22, r, x, FIRST, w * 0.42);
    breads(rx, h * 0.22, r, y, SECOND, w * 0.42);
    written(lx, h * 0.5, x, FIRST);
    written(rx, h * 0.5, y, "#b45309");
    const diff = x[0] / x[1] - y[0] / y[1];
    text(ctx, op === 1 ? (diff > 0 ? ">" : diff < 0 ? "<" : "=") : op === 2 ? "+" : "−", w / 2, h * 0.5, { size: 34, weight: 800 });
    const sum = combine(x, y, op === 3);
    const wholes = Math.max(1, Math.ceil(Math.max(sum.x, sum.y, op === 2 ? sum.result[0] : 0) / sum.pieces));
    const top = h * 0.64;
    if (op === 1) {
      const tall = bar(top, sum.pieces, [{ from: 0, n: sum.x, color: FIRST }], wholes);
      bar(top + tall + 14, sum.pieces, [{ from: 0, n: sum.y, color: SECOND }], wholes);
      text(ctx, `هر کل را ${fmt(sum.pieces)} تکه می‌سازیم: ${fmt(sum.x)} تکه و ${fmt(sum.y)} تکه`, w / 2, top + tall * 2 + 36, { size: 13.5, color: C.muted });
      return;
    }
    const minus = op === 3;
    const parts = minus
      ? [
          { from: 0, n: Math.max(0, sum.result[0]), color: SUM },
          { from: Math.max(0, sum.result[0]), n: Math.min(sum.x, sum.y), color: "#fde68a" },
        ]
      : [
          { from: 0, n: sum.x, color: FIRST },
          { from: sum.x, n: sum.y, color: SECOND },
        ];
    const tall = bar(top, sum.pieces, parts, wholes);
    const line = `${fmt(sum.x)}/${fmt(sum.pieces)} ${minus ? "−" : "+"} ${fmt(sum.y)}/${fmt(sum.pieces)} = ${fmt(sum.result[0])}/${fmt(sum.pieces)}`;
    text(ctx, line, w / 2, top + tall + 26, { size: 19, weight: 800, color: SUM });
    text(ctx, `مخرج مشترک: ${fmt(sum.pieces)}`, w / 2, top + tall + 52, { size: 13.5, color: C.muted });
  });
  return <canvas ref={ref} />;
}

/* ---------- circle and π ---------- */

export function circleReadouts(p: Record<string, number>): Readout[] {
  return [
    { label: "محیط", value: fmt(2 * Math.PI * p.r, 1), unit: "cm", tone: "accent" },
    { label: "مساحت", value: fmt(Math.PI * p.r * p.r, 1), unit: "cm²" },
    { label: "محیط ÷ قطر", value: fmt(Math.PI, 2) },
  ];
}

export function CircleCanvas({ p, accent }: SimProps) {
  const ref = useAnimatedCanvas((ctx, w, h) => {
    grid(ctx, w, h);
    // One full turn of the wheel must fit, also for a large radius.
    const most = Math.max(4, p.r);
    const unit = Math.min((w - 50) / (2 * Math.PI * most + 2 * most), (h * 0.5) / (2 * most));
    const r = p.r * unit;
    const ground = h * 0.62;
    const length = 2 * Math.PI * r;
    const start = (w - length) / 2;
    const t = p.roll / 100;
    const cx = start + length * t;
    ctx.strokeStyle = C.groundLine;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, ground);
    ctx.lineTo(w, ground);
    ctx.stroke();
    // The rim is laid out on the ground.
    ctx.strokeStyle = C.warm;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(start, ground);
    ctx.lineTo(cx, ground);
    ctx.stroke();

    const turn = t * Math.PI * 2;
    ctx.fillStyle = `${accent}1f`;
    ctx.beginPath();
    ctx.arc(cx, ground - r, r, 0, 7);
    ctx.fill();
    ctx.strokeStyle = C.faint;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = C.warm;
    ctx.lineWidth = 4;
    if (t < 0.999) {
      ctx.beginPath();
      ctx.arc(cx, ground - r, r, Math.PI / 2 + turn, Math.PI / 2 + Math.PI * 2, false);
      ctx.stroke();
    }
    const ex = cx + Math.cos(Math.PI / 2 + turn) * r;
    const ey = ground - r + Math.sin(Math.PI / 2 + turn) * r;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, ground - r);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    dot(ctx, cx, ground - r, 4, accent);
    dot(ctx, ex, ey, 5, C.warm);
    text(ctx, `r = ${fmt(p.r)}`, cx, ground - r - r * 0.32 - 6, { size: 14, weight: 800, color: accent, bg: "rgba(255,255,255,0.85)" });

    // How many diameters fit in the rim: three, and a little more.
    const y = ground + 30;
    for (let i = 0; i < 4; i++) {
      const x0 = start + i * 2 * r;
      const x1 = Math.min(start + length, x0 + 2 * r);
      const shown = cx >= x1 - 0.5;
      ctx.globalAlpha = shown ? 1 : 0.18;
      ctx.fillStyle = i < 3 ? accent : "#dc2626";
      ctx.beginPath();
      ctx.roundRect(x0 + 1, y, Math.max(2, x1 - x0 - 2), 9, 4);
      ctx.fill();
      if (i < 3) text(ctx, `قطر ${fmt(i + 1)}`, (x0 + x1) / 2, y + 24, { size: 12.5, color: accent });
      else text(ctx, "+ ۰٫۱۴", x1 + 4, y + 24, { size: 12.5, color: "#dc2626" });
    }
    ctx.globalAlpha = 1;
    if (t > 0.97) text(ctx, `محیط = ${fmt(2 * Math.PI * p.r)} cm`, w / 2, y + 54, { size: 16, weight: 800, color: "#b45309" });
  });
  return <canvas ref={ref} />;
}

/* ---------- Pythagoras ---------- */

export function pythagorasReadouts(p: Record<string, number>): Readout[] {
  return [
    { label: "a²", value: fmt(p.a * p.a) },
    { label: "b²", value: fmt(p.b * p.b) },
    { label: "c²", value: fmt(p.a * p.a + p.b * p.b), tone: "accent" },
    { label: "وتر c", value: fmt(Math.hypot(p.a, p.b), 2), unit: "cm" },
  ];
}

export function PythagorasCanvas({ p, playing, run }: SimProps) {
  const state = useRef({ t: 0 });
  useEffect(() => {
    state.current.t = 0;
  }, [run]);
  const ref = useAnimatedCanvas((ctx, w, h, dt) => {
    // The two small squares pour into the large one, wait, and start again.
    if (playing) state.current.t = (state.current.t + dt / 5) % 1.6;
    const pour = Math.min(1, Math.max(0, (state.current.t - 0.15) / 0.75));
    grid(ctx, w, h);
    const { a, b } = p;
    const c2 = a * a + b * b;
    // Square of a on the left, of b below, of c up to the right.
    const unit = Math.min((w - 50) / (2 * a + b), (h - 50) / (a + 2 * b));
    const A = a * unit;
    const B = b * unit;
    // The right angle is here; a goes up, b goes right.
    const x0 = (w - B) / 2;
    const y0 = (h + A) / 2;
    const fill = (pts: [number, number][], color: string, level: number, up: [number, number]) => {
      ctx.save();
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = `${color}22`;
      ctx.fill();
      ctx.clip();
      // pts[0] and pts[1] are the bottom edge for the "water".
      const [p0, p1] = pts;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(p1[0], p1[1]);
      ctx.lineTo(p1[0] + up[0] * level, p1[1] + up[1] * level);
      ctx.lineTo(p0[0] + up[0] * level, p0[1] + up[1] * level);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.stroke();
    };
    fill([[x0 - A, y0], [x0, y0], [x0, y0 - A], [x0 - A, y0 - A]], "#4f46e5", 1 - pour, [0, -A]);
    fill([[x0, y0 + B], [x0 + B, y0 + B], [x0 + B, y0], [x0, y0]], "#f59e0b", 1 - pour, [0, -B]);
    // On the long side, away from the triangle.
    fill([[x0, y0 - A], [x0 + B, y0], [x0 + B + A, y0 - B], [x0 + A, y0 - A - B]], "#16a34a", pour, [A, -B]);
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0, y0 - A);
    ctx.lineTo(x0 + B, y0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    const k = Math.min(12, A * 0.25, B * 0.25);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x0, y0 - k, k, k);
    const big = Math.max(12, Math.min(18, unit * 0.9));
    const label = (s: string, x: number, y: number) => text(ctx, s, x, y, { size: big, weight: 800, bg: "rgba(255,255,255,0.88)" });
    label(`a² = ${fmt(a * a)}`, x0 - A / 2, y0 - A / 2);
    label(`b² = ${fmt(b * b)}`, x0 + B / 2, y0 + B / 2);
    label(`c² = ${fmt(c2)}`, x0 + (A + B) / 2, y0 - (A + B) / 2);
    if (unit > 16) {
      text(ctx, "a", x0 + 11, y0 - A / 2, { size: 15, weight: 800, color: "#4338ca" });
      text(ctx, "b", x0 + B / 2, y0 - 11, { size: 15, weight: 800, color: "#b45309" });
    }
  });
  return <canvas ref={ref} />;
}

/* ---------- sine and cosine ---------- */

const rad = (deg: number) => (deg * Math.PI) / 180;

export function trigReadouts(p: Record<string, number>): Readout[] {
  const a = rad(p.angle);
  return [
    { label: "sin", value: fmt(Math.sin(a), 2), tone: "warn" },
    { label: "cos", value: fmt(Math.cos(a), 2), tone: "accent" },
    { label: "tan", value: Math.abs(Math.cos(a)) < 1e-6 ? "—" : fmt(Math.tan(a), 2) },
  ];
}

export function TrigCanvas({ p, accent }: SimProps) {
  const ref = useAnimatedCanvas((ctx, w, h) => {
    grid(ctx, w, h);
    const tall = h > w;
    const r = tall ? Math.min(w * 0.3, h * 0.19) : Math.min(h * 0.34, w * 0.19);
    const cx = tall ? w / 2 : r + 46;
    const cy = tall ? r + 44 : h / 2;
    const a = rad(p.angle);
    const x = cx + Math.cos(a) * r;
    const y = cy - Math.sin(a) * r;
    const sin = "#d97706";

    ctx.strokeStyle = C.groundLine;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - r - 16, cy);
    ctx.lineTo(cx + r + 16, cy);
    ctx.moveTo(cx, cy - r - 16);
    ctx.lineTo(cx, cy + r + 16);
    ctx.stroke();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, 7);
    ctx.stroke();
    ctx.fillStyle = `${accent}22`;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r * 0.28, 0, -a, true);
    ctx.fill();
    const line = (x1: number, y1: number, x2: number, y2: number, color: string, width = 4) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };
    line(cx, cy, x, y, C.ink, 2.5);
    line(cx, cy, x, cy, accent);
    line(x, cy, x, y, sin);
    dot(ctx, x, y, 6.5, C.warm);
    text(ctx, "cos", (cx + x) / 2, cy + (y < cy ? 15 : -15), { size: 13.5, weight: 800, color: accent, bg: "rgba(255,255,255,0.85)" });
    text(ctx, "sin", x + (x >= cx ? 20 : -20), (cy + y) / 2, { size: 13.5, weight: 800, color: "#b45309", bg: "rgba(255,255,255,0.85)" });
    text(ctx, `${fmt(p.angle, 0)}°`, cx + Math.cos(a / 2) * r * 0.45, cy - Math.sin(a / 2) * r * 0.45, { size: 13, weight: 800 });
    text(ctx, "شعاع = ۱", cx, cy + r + 28, { size: 12.5, color: C.muted });

    // The height of the point, drawn out: the sine wave.
    const gx = tall ? 34 : cx + r + 56;
    const gw = tall ? w - 54 : w - gx - 22;
    const gy = tall ? cy + r + 62 + Math.min(r, (h - cy - r - 90) / 2) : cy;
    const gh = tall ? Math.min(r, (h - cy - r - 100) / 2) : r;
    if (gw < 80 || gh < 20) return;
    line(gx, gy, gx + gw, gy, C.groundLine, 1.5);
    for (const d of [90, 180, 270, 360]) {
      const px = gx + (d / 360) * gw;
      line(px, gy - 4, px, gy + 4, C.groundLine, 1.5);
      text(ctx, `${fmt(d)}°`, px, gy + 16, { size: 11.5, color: C.muted });
    }
    const wave = (fn: (t: number) => number, color: string, until: number, alpha: number) => {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let d = 0; d <= until; d += 2) {
        const px = gx + (d / 360) * gw;
        const py = gy - fn(rad(d)) * gh;
        if (d) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    };
    wave(Math.cos, accent, 360, 0.15);
    wave(Math.sin, sin, 360, 0.18);
    wave(Math.cos, accent, p.angle, 0.55);
    wave(Math.sin, sin, p.angle, 1);
    const px = gx + (p.angle / 360) * gw;
    const py = gy - Math.sin(a) * gh;
    if (!tall) {
      ctx.setLineDash([4, 5]);
      line(x, y, px, py, C.muted, 1.2);
      ctx.setLineDash([]);
    }
    dot(ctx, px, py, 6, C.warm);
    text(ctx, "sin", gx + gw * 0.25, gy - gh - 12, { size: 13, weight: 800, color: "#b45309" });
    text(ctx, "cos", gx + 14, gy - gh - 12, { size: 13, weight: 800, color: accent });
  });
  return <canvas ref={ref} />;
}
