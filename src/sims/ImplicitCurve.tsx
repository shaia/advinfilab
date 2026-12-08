/**
 * Lesson 7.3's figure: the Implicit Function Theorem on four plane curves F(x, y) = 0.
 *
 * Upper panel: the level curve F(x, y) = 0, movable point (x₀, y₀) on the curve, singular / vertical-tangent points
 * where F_y = 0 (hollow rings), local uniqueness rectangle U × V (green solid when a unique C¹ branch y = g(x) exists,
 * amber dashed when only a continuous non-C¹ branch exists as in y³ − x = 0 at the origin, red dashed when uniqueness
 * or existence fails), tangent line y = y₀ + g'(x₀)(x − x₀) with slope −F_x/F_y, and optional second-order osculating
 * parabola using g''(x₀). Dragging on the plane snaps to the nearest curve point.
 *
 * Lower panel: F_y, g' = −F_x/F_y, and g'' plotted along the curve parameter u ∈ [0, 1], with vertical guides at
 * singular points (F_y = 0) and markers at the current u.
 *
 * Every number comes from src/math/implicitcurve.ts. No animation.
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  PRESETS,
  PRESET_IDS,
  R_MAX,
  R_MIN,
  U_MAX,
  U_MIN,
  checkRectangle,
  evalAt,
  fmtNum,
  nearestParameter,
  osculatingY,
  tangentY,
  type BoxReason,
  type PresetId,
} from '~/math/implicitcurve';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo } from './core/canvas';
import { withAlpha } from './core/ink';
import { drawAxes, insetBox, makePlot } from './core/plot';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

/** a left-to-right island inside Hebrew text (U+2066 … U+2069), with no-break spaces so it never wraps */
const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'valid-box': `במעגל ${ltr('x² + y² − 1 = 0')}: הקטינו את המלבן בנקודה עם ${ltr('F_y ≠ 0')} עד שתתקבל סביבת יחידות תקינה ל-${ltr('y = g(x)')}.`,
  'find-vertical': `באליפסה ${ltr('x² + xy + y² − 3 = 0')}: הזיזו את הנקודה אל משיק אנכי (${ltr('|F_y| < 0.2')}), שם תנאי המשפט נכשל.`,
  'cubic-c0': `בעקום ${ltr('y³ − x = 0')}: הזיזו אל הראשית ${ltr('(0, 0)')} עם מלבן ${ltr('r ≥ 0.75')} וראו שיש ${ltr('g')} רציפה ויחידה אף ש-${ltr('F_y = 0')}.`,
};

const BOX_MSG: Record<BoxReason, string> = {
  ok: 'מלבן יחידות תקין: קיימת פונקציה סתומה יחידה וגזירה y = g(x)',
  'continuous-not-c1': 'פונקציה רציפה יחידה בלבד (לא גזירה): F_y = 0 בתוך המלבן',
  'vertical-tangent': 'המלבן נכשל: משיק אנכי (F_y = 0), אין פונקציה y = g(x)',
  'non-unique': 'המלבן נכשל: יותר מפתרון אחד ל-y עבור אותו x בתוך U × V',
  'exits-vertical': 'המלבן נכשל: העקום יוצא דרך השפה העליונה או התחתונה (הקטינו את r)',
};

interface State {
  preset: PresetId;
  u: number;
  r: number;
  showOsc: boolean;
}

export interface ImplicitCurveProps {
  id: string;
  preset?: PresetId;
  presets?: PresetId[];
  u?: number;
  r?: number;
  showOsc?: boolean;
  tasks?: string[];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const sig3 = (v: number) => (Number.isFinite(v) ? (Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(3))) : v);
const num = (v: number) => (Number.isFinite(v) ? fmtNum(sig3(v)) : '—');

function fresh(p: ImplicitCurveProps): State {
  return {
    preset: p.preset && p.preset in PRESETS ? p.preset : 'circle',
    u: r3(clamp(typeof p.u === 'number' ? p.u : 0.25, U_MIN, U_MAX)),
    r: r2(clamp(typeof p.r === 'number' ? p.r : 1.1, R_MIN, R_MAX)),
    showOsc: Boolean(p.showOsc),
  };
}

const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{p.children}</bdi>
  </b>
);

export default function ImplicitCurve(props: ImplicitCurveProps) {
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');
  const planeRef = useRef<{ cx: number; cy: number; ppu: number; bound: number } | null>(null);
  const dragging = useRef(false);
  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const pr = PRESETS[s.preset];
  const ev = useMemo(() => evalAt(pr, s.u), [pr, s.u]);
  const box = useMemo(() => checkRectangle(pr, ev, s.r), [pr, ev, s.r]);

  // pre-sample the full curve and lower-panel functions whenever preset changes
  const curvePts = useMemo(() => {
    const pts: [number, number][] = [];
    const N = 400;
    for (let i = 0; i <= N; i++) pts.push(pr.point(i / N));
    return pts;
  }, [pr]);

  const profile = useMemo(() => {
    const N = 320;
    const out: { u: number; Fy: number; g1: number; g2: number }[] = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const e = evalAt(pr, u);
      out.push({ u, Fy: e.Fy, g1: e.g1, g2: e.g2 });
    }
    return out;
  }, [pr]);

  /** The student's own change. A text step sets state through subscribeSteps and never ticks a task. */
  const userSet = (patch: Partial<State>) => {
    const next = { ...s, ...patch };
    setS(next);
    const id = props.id;
    const P = PRESETS[next.preset];
    const E = evalAt(P, next.u);
    const B = checkRectangle(P, E, next.r);
    if (has('valid-box') && next.preset === 'circle' && B.status === 'valid') markTask(`${id}:valid-box`);
    if (has('find-vertical') && next.preset === 'ellipse' && Math.abs(E.Fy) < 0.2) markTask(`${id}:find-vertical`);
    if (has('cubic-c0') && next.preset === 'cubic' && B.status === 'continuous-only') markTask(`${id}:cubic-c0`);
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          const next = { ...prev };
          if (typeof st.preset === 'string' && st.preset in PRESETS) next.preset = st.preset as PresetId;
          if (typeof st.u === 'number') next.u = r3(clamp(st.u, U_MIN, U_MAX));
          if (typeof st.r === 'number') next.r = r2(clamp(st.r, R_MIN, R_MAX));
          if (typeof st.showOsc === 'boolean') next.showOsc = st.showOsc;
          return next;
        });
      }),
    [props.id],
  );

  const describe = () => {
    const derivStr = ev.regular
      ? `הנגזרת הסתומה g' = ${num(ev.g1)}, והנגזרת השנייה g'' = ${num(ev.g2)}.`
      : 'F_y מתאפסת בנקודה זו, ולכן הנגזרת הסתומה אינה מוגדרת.';
    return `העקום ${pr.formula}. נקודה (${num(ev.x)}, ${num(ev.y)}), F_y = ${num(ev.Fy)}. ${derivStr} ${BOX_MSG[box.reason]}.`;
  };
  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 300);
    return () => clearTimeout(t);
  }, [s]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 420;
    const splitY = view.h * 0.62;

    // ---------------- upper panel: the plane with F(x, y) = 0, U x V, tangent, osculating parabola
    const outer = insetBox({ x: 0, y: 0, w: view.w, h: splitY }, { l: narrow ? 28 : 34, r: 10, t: narrow ? 46 : 10, b: 22 });
    const side = Math.min(outer.w, outer.h);
    const pbox = { x: outer.x + (outer.w - side) / 2, y: outer.y + (outer.h - side) / 2, w: side, h: side };
    const B = pr.bound;
    const ppu = side / (2 * B);
    const cx = pbox.x + side / 2;
    const cy = pbox.y + side / 2;
    planeRef.current = { cx, cy, ppu, bound: B };
    const X = (x: number) => cx + x * ppu;
    const Y = (y: number) => cy - y * ppu;

    ctx.save();
    ctx.beginPath();
    ctx.rect(pbox.x, pbox.y, pbox.w, pbox.h);
    ctx.clip();

    // faint grid and axes
    ctx.strokeStyle = withAlpha(p.rule, 0.7);
    ctx.lineWidth = 1;
    const stepGrid = B <= 1.6 ? 0.5 : 1;
    for (let g = -Math.floor(B); g <= Math.floor(B); g += stepGrid) {
      if (Math.abs(g) < 1e-9) continue;
      ctx.beginPath();
      ctx.moveTo(X(g), pbox.y);
      ctx.lineTo(X(g), pbox.y + side);
      ctx.moveTo(pbox.x, Y(g));
      ctx.lineTo(pbox.x + side, Y(g));
      ctx.stroke();
    }
    ctx.strokeStyle = p.ink3;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(pbox.x, cy);
    ctx.lineTo(pbox.x + side, cy);
    ctx.moveTo(cx, pbox.y);
    ctx.lineTo(cx, pbox.y + side);
    ctx.stroke();

    // local rectangle U x V
    const bx1 = X(box.xmin);
    const bx2 = X(box.xmax);
    const by1 = Y(box.ymax);
    const by2 = Y(box.ymin);
    const boxFill =
      box.status === 'valid'
        ? withAlpha(p.pointIn, 0.14)
        : box.status === 'continuous-only'
          ? p.epsBand
          : withAlpha(p.pointOut, 0.13);
    const boxStroke =
      box.status === 'valid' ? p.pointIn : box.status === 'continuous-only' ? p.eps : p.pointOut;
    ctx.fillStyle = boxFill;
    ctx.fillRect(bx1, by1, bx2 - bx1, by2 - by1);
    ctx.strokeStyle = boxStroke;
    ctx.lineWidth = 1.8;
    ctx.setLineDash(box.status === 'valid' ? [] : [6, 4]);
    ctx.strokeRect(bx1, by1, bx2 - bx1, by2 - by1);
    ctx.setLineDash([]);

    // full level curve F(x, y) = 0
    ctx.strokeStyle = p.ink2;
    ctx.lineWidth = 2.1;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    curvePts.forEach(([x, y], i) => {
      if (i === 0) ctx.moveTo(X(x), Y(y));
      else ctx.lineTo(X(x), Y(y));
    });
    ctx.stroke();

    // highlighted unique implicit branch y = g(x) inside U x V
    if (box.branch.length > 1) {
      ctx.strokeStyle = box.status === 'valid' ? p.curve : p.eps;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      box.branch.forEach(([x, y], i) => {
        if (i === 0) ctx.moveTo(X(x), Y(y));
        else ctx.lineTo(X(x), Y(y));
      });
      ctx.stroke();
    }

    // tangent line (or vertical tangent line when F_y = 0, F_x != 0)
    if (ev.regular) {
      ctx.strokeStyle = p.limit;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(X(-B), Y(tangentY(ev, -B)));
      ctx.lineTo(X(B), Y(tangentY(ev, B)));
      ctx.stroke();
    } else if (Math.abs(ev.Fx) > 1e-3) {
      ctx.strokeStyle = p.pointOut;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(X(ev.x), pbox.y);
      ctx.lineTo(X(ev.x), pbox.y + side);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // optional second-order osculating parabola
    if (s.showOsc && ev.regular) {
      ctx.strokeStyle = p.curve2;
      ctx.lineWidth = 2.0;
      ctx.setLineDash([6, 3]);
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= 200; i++) {
        const x = -B + (2 * B * i) / 200;
        const y = osculatingY(ev, x);
        if (!Number.isFinite(y) || Math.abs(y) > B * 2.5) {
          started = false;
          continue;
        }
        if (started) ctx.lineTo(X(x), Y(y));
        else ctx.moveTo(X(x), Y(y));
        started = true;
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // singular / vertical-tangent points where F_y = 0
    for (const sp of pr.singularPoints) {
      const sx = X(sp.x);
      const sy = Y(sp.y);
      ctx.beginPath();
      ctx.arc(sx, sy, 5.8, 0, 2 * Math.PI);
      ctx.fillStyle = p.paper;
      ctx.fill();
      ctx.strokeStyle = p.pointOut;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      if (sp.kind === 'singular') {
        ctx.beginPath();
        ctx.moveTo(sx - 3.2, sy - 3.2);
        ctx.lineTo(sx + 3.2, sy + 3.2);
        ctx.moveTo(sx - 3.2, sy + 3.2);
        ctx.lineTo(sx + 3.2, sy - 3.2);
        ctx.stroke();
      }
    }

    // movable point (x₀, y₀)
    const px0 = X(ev.x);
    const py0 = Y(ev.y);
    ctx.beginPath();
    ctx.arc(px0, py0, 7.2, 0, 2 * Math.PI);
    ctx.fillStyle = withAlpha(p.paper, 0.85);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px0, py0, 5.2, 0, 2 * Math.PI);
    ctx.fillStyle = ev.regular ? p.curve : p.pointOut;
    ctx.fill();

    // U x V label
    ctx.font = `600 11px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = boxStroke;
    const lxBox = clamp(bx1 + 4, pbox.x + 4, pbox.x + side - 38);
    const lyBox = clamp(by1 - 3, pbox.y + 14, pbox.y + side - 4);
    ctx.fillText('U × V', lxBox, lyBox);

    ctx.restore();

    // frame and ticks of upper panel
    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.strokeRect(pbox.x, pbox.y, pbox.w, pbox.h);
    ctx.fillStyle = p.ink2;
    ctx.font = `11px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const ticks = B <= 1.6 ? [-1, 0, 1] : [-2, -1, 0, 1, 2];
    for (const v of ticks) ctx.fillText(String(v), X(v), pbox.y + side + 4);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const v of ticks) ctx.fillText(String(v), pbox.x - 5, Y(v));
    ctx.restore();

    // legend on upper panel
    ctx.save();
    ctx.font = `600 ${narrow ? 11 : 12.5}px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const toolsW = 2 * 34 + 6 + 16;
    const lx = narrow ? 8 : pbox.x + 8;
    const ly = narrow ? 14 : pbox.y + 14;
    const room = narrow ? Math.max(60, view.w - toolsW - lx) : side - 16;
    const line1 = `F: ${pr.formula}`;
    const line2 = `(x₀, y₀) = (${num(ev.x)}, ${num(ev.y)})`;
    if (!narrow) {
      const wText = Math.min(room, Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width));
      ctx.fillStyle = withAlpha(p.paper, 0.86);
      ctx.fillRect(lx - 4, ly - 10, wText + 8, 36);
    }
    ctx.fillStyle = p.ink;
    ctx.fillText(line1, lx, ly, room);
    ctx.fillStyle = ev.regular ? p.curve : p.pointOut;
    ctx.fillText(line2, lx, ly + 17, room);
    ctx.restore();

    // ---------------- lower panel: F_y(u), g'(u), g''(u) along parameter u in [0, 1]
    const box2 = insetBox(
      { x: 0, y: splitY, w: view.w, h: view.h - splitY },
      { l: narrow ? 34 : 42, r: 12, t: narrow ? 24 : 18, b: 24 },
    );
    const yLim = 4.5;
    const plot = makePlot(
      box2,
      { min: 0, max: 1, ticks: [0, 0.25, 0.5, 0.75, 1], format: fmtNum },
      { min: -yLim, max: yLim, ticks: [-4, -2, 0, 2, 4], format: fmtNum },
    );
    drawAxes(ctx, plot, p);

    ctx.save();
    ctx.beginPath();
    ctx.rect(box2.x, box2.y, box2.w, box2.h);
    ctx.clip();

    // emphasized y = 0 line
    ctx.strokeStyle = p.ink3;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(box2.x, plot.py(0));
    ctx.lineTo(box2.x + box2.w, plot.py(0));
    ctx.stroke();

    // vertical markers at singular parameters (F_y = 0)
    ctx.strokeStyle = withAlpha(p.pointOut, 0.55);
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    for (const sp of pr.singularPoints) {
      const sx = plot.px(sp.u);
      ctx.beginPath();
      ctx.moveTo(sx, box2.y);
      ctx.lineTo(sx, box2.y + box2.h);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    const plotSeries = (
      getY: (pt: { u: number; Fy: number; g1: number; g2: number }) => number,
      color: string,
      width: number,
      dash: number[],
      maxJump: number,
    ) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.setLineDash(dash);
      ctx.beginPath();
      let prevY = NaN;
      for (const pt of profile) {
        const yv = getY(pt);
        if (!Number.isFinite(yv) || Math.abs(yv) > yLim * 1.4 || (Number.isFinite(prevY) && Math.abs(yv - prevY) > maxJump)) {
          prevY = NaN;
          continue;
        }
        const sx = plot.px(pt.u);
        const sy = plot.py(yv);
        if (Number.isFinite(prevY)) ctx.lineTo(sx, sy);
        else ctx.moveTo(sx, sy);
        prevY = yv;
      }
      ctx.stroke();
      ctx.setLineDash([]);
    };

    // F_y(u) in p.delta, g'(u) in p.curve, g''(u) dashed in p.curve2
    plotSeries((pt) => pt.Fy, p.delta, 2.2, [], 4);
    plotSeries((pt) => (Math.abs(pt.Fy) < 0.04 ? NaN : pt.g1), p.curve, 2.0, [], 3.5);
    plotSeries((pt) => (Math.abs(pt.Fy) < 0.08 ? NaN : pt.g2), p.curve2, 1.5, [5, 3], 3.5);

    // vertical guide at current u
    const su = plot.px(s.u);
    ctx.strokeStyle = p.ink2;
    ctx.lineWidth = 1.1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(su, box2.y);
    ctx.lineTo(su, box2.y + box2.h);
    ctx.stroke();
    ctx.setLineDash([]);

    const dotAt = (yv: number, color: string) => {
      if (!Number.isFinite(yv) || Math.abs(yv) > yLim) return;
      ctx.beginPath();
      ctx.arc(su, plot.py(yv), 4.5, 0, 2 * Math.PI);
      ctx.fillStyle = color;
      ctx.fill();
    };
    dotAt(ev.Fy, p.delta);
    if (ev.regular) {
      dotAt(ev.g1, p.curve);
      dotAt(ev.g2, p.curve2);
    }
    ctx.restore();

    // lower-panel legend
    ctx.save();
    ctx.font = `600 ${narrow ? 10.5 : 11.5}px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const ly2 = box2.y - 9;
    let curX = box2.x;
    const drawKey = (text: string, color: string) => {
      ctx.fillStyle = color;
      ctx.fillText(text, curX, ly2);
      curX += ctx.measureText(text).width + 12;
    };
    drawKey('— F_y', p.delta);
    drawKey("— g' = −F_x/F_y", p.curve);
    drawKey("-- g''", p.curve2);
    ctx.restore();
  };

  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: 1, worldHeight: 1.2, animate: false });
  useEffect(invalidate, [s, curvePts, profile]);

  const worldFromPointer = (e: PointerEvent): [number, number] | null => {
    const pl = planeRef.current;
    if (!pl) return null;
    const x = (e.offsetX - pl.cx) / pl.ppu;
    const y = (pl.cy - e.offsetY) / pl.ppu;
    if (Math.abs(x) > pl.bound * 1.05 || Math.abs(y) > pl.bound * 1.05) return null;
    return [x, y];
  };
  const fromPoint = (pt: [number, number]) => {
    const u = nearestParameter(pr, pt[0], pt[1]);
    userSet({ u });
  };
  const onPointerDown = (e: PointerEvent) => {
    const pt = worldFromPointer(e);
    if (!pt) return;
    dragging.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    fromPoint(pt);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging.current) return;
    const pt = worldFromPointer(e);
    if (pt) fromPoint(pt);
  };
  const onPointerUp = () => {
    dragging.current = false;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const d = e.key === 'ArrowRight' ? 0.01 : -0.01;
      userSet({ u: r3(clamp(s.u + d, U_MIN, U_MAX)) });
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const d = e.key === 'ArrowUp' ? 0.05 : -0.05;
      userSet({ r: r2(clamp(s.r + d, R_MIN, R_MAX)) });
    }
  };

  const offered = (props.presets && props.presets.length ? props.presets : PRESET_IDS).filter((id) => id in PRESETS);

  const readout = (
    <>
      <span data-readout="preset">
        <Q>{pr.formula}</Q>
      </span>
      <span data-readout="point">
        נקודה: <Q>{`(${num(ev.x)}, ${num(ev.y)})`}</Q>
      </span>
      <span data-readout="fy">
        נגזרות חלקיות: <Q>{`F_x = ${num(ev.Fx)}`}</Q>, <Q>{`F_y = ${num(ev.Fy)}`}</Q>
      </span>
      <span data-readout="derivs">
        {ev.regular ? (
          <>
            נגזרות סתומות: <Q>{`g' = ${num(ev.g1)}`}</Q>, <Q>{`g'' = ${num(ev.g2)}`}</Q>
          </>
        ) : (
          <>
            נגזרת סתומה: <Q>{'F_y = 0'}</Q> (לא מוגדרת)
          </>
        )}
      </span>
      <span data-readout="box">{BOX_MSG[box.reason]}</span>
    </>
  );

  const controls = (
    <>
      {offered.length > 1 && (
        <div class="group" role="group" aria-label="העקום הסתום">
          {offered.map((id) => (
            <Toggle key={id} label={<bdi dir="ltr">{PRESETS[id].formula}</bdi>} on={s.preset === id} onChange={() => userSet({ preset: id })} />
          ))}
        </div>
      )}
      <div class="group" role="group" aria-label="תצוגה">
        <Toggle label="פרבולת קירוב (סדר שני)" on={s.showOsc} onChange={(v) => userSet({ showOsc: v })} />
      </div>
      <Slider
        label="פרמטר הנקודה u"
        value={s.u}
        min={U_MIN}
        max={U_MAX}
        step={0.005}
        format={(v) => fmtNum(r3(v))}
        onChange={(v) => userSet({ u: r3(v) })}
      />
      <Slider
        label="גודל המלבן r"
        value={s.r}
        min={R_MIN}
        max={R_MAX}
        step={0.05}
        format={(v) => fmtNum(r2(v))}
        onChange={(v) => userSet({ r: r2(v) })}
      />
    </>
  );

  return (
    <SimShell
      fig={props.id}
      label={`איור חי למשפט הפונקציה הסתומה: עקום הגובה F(x, y) = 0, נקודה נעה (x₀, y₀), מלבן יחידות מקומי U × V, ישר משיק ופרבולת קירוב מסדר שני, וסימון נקודות שבהן F_y = 0. למטה: גרפים של F_y, g' ו-g'' לאורך פרמטר העקום. גררו על המישור כדי להזיז את הנקודה; במקלדת, חצים ימינה ושמאלה לנקודה, למעלה ולמטה לגודל המלבן. ${describe()}`}
      canvasRef={canvasRef}
      aspect={1 / 1.2}
      live={live}
      tasks={tasks}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      cursor="crosshair"
      onReset={() => {
        setS(fresh(props));
        setLive('האיור אופס.');
      }}
      readout={readout}
      controls={controls}
    />
  );
}
