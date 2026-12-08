/**
 * Lesson 6.2's interactive figure: contours, gradient vector ∇f(p), critical points, saddle points,
 * Peano's surface and the non-differentiable cone, paired with a 1D slice (straight line at angle θ
 * or the parabola y = 1.5x²).
 *
 * Upper panel: [−1.5, 1.5]² shaded by f(x, y) (pos above 0, neg below 0) with level curves (solid for ≥ 0,
 * dashed for < 0), markers for critical/special points, the draggable point p, the gradient arrow ∇f(p),
 * and the chosen slice curve.
 * Lower panel: 1D slice g(t) = f(p + t u_θ) with tangent line of slope g'(0) = ∇f(p)·u_θ at t = 0,
 * or the parabola slice h(t) = f(t, 1.5t²) through the origin (showing −¼t⁴ < 0 for Peano's surface).
 *
 * Every number comes from src/math/critical.ts. No hardcoded colours (all from Palette). No animation.
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  COORD_MAX,
  COORD_MIN,
  PARABOLA_K,
  PRESETS,
  SLICE_T,
  THETA_MAX,
  THETA_MIN,
  degToRad,
  directionalDerivative,
  fmtNum,
  gradNorm,
  kindLabelHe,
  lineSlicePoint,
  lineSliceValue,
  nearbySpecial,
  parabolaSlicePoint,
  parabolaSliceValue,
  peanoLinePositiveRadius,
  unitDir,
  type PresetId,
} from '~/math/critical';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo } from './core/canvas';
import { contourLines } from './core/contour';
import { arrow, withAlpha } from './core/ink';
import { drawAxes, drawCurve, insetBox, makePlot } from './core/plot';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

/** Left-to-right island inside Hebrew text (U+2066 … U+2069), with no-break spaces. */
const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'find-cubic-crit': `בפונקציה ${ltr('x³ + y³ − 3xy')}: הזיזו את הנקודה p אל הנקודה הקריטית שאינה הראשית (שבה ${ltr('∇f(p) = 0')}).`,
  'saddle-flip': `באוכף ${ltr('x² − y²')} בראשית: סובבו את זווית הפרוסה θ כך שהפרוסה הישרה תהיה שלילית (קרוב ל-${ltr('90°')}).`,
  'peano-parabola': `במשטח פאנו ${ltr('(y − x²)(y − 2x²)')}: עברו לפרוסת הפרבולה ${ltr('y = 1.5x²')} וצפו בערכים השליליים ליד הראשית.`,
};

interface State {
  preset: PresetId;
  x: number;
  y: number;
  thetaDeg: number;
  parabola: boolean;
}

export interface CriticalLandscapeProps {
  id: string;
  preset?: PresetId;
  presets?: PresetId[];
  x?: number;
  y?: number;
  thetaDeg?: number;
  parabola?: boolean;
  tasks?: string[];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r2 = (v: number) => Math.round(v * 100) / 100;
const snap05 = (v: number) => Math.round(v * 20) / 20;
const sig3 = (v: number) => {
  if (!Number.isFinite(v)) return v;
  if (Math.abs(v) < 1e-12) return 0;
  return Number(v.toPrecision(3));
};
const num = (v: number) => fmtNum(sig3(v));

function fresh(p: CriticalLandscapeProps): State {
  return {
    preset: p.preset && p.preset in PRESETS ? p.preset : 'cubic',
    x: r2(clamp(typeof p.x === 'number' ? p.x : 0.5, COORD_MIN, COORD_MAX)),
    y: r2(clamp(typeof p.y === 'number' ? p.y : -0.4, COORD_MIN, COORD_MAX)),
    thetaDeg: Math.round(clamp(typeof p.thetaDeg === 'number' ? p.thetaDeg : 0, THETA_MIN, THETA_MAX)),
    parabola: Boolean(p.parabola),
  };
}

const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{p.children}</bdi>
  </b>
);

export default function CriticalLandscape(props: CriticalLandscapeProps) {
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');
  const planeRef = useRef<{ cx: number; cy: number; ppu: number } | null>(null);
  const dragging = useRef(false);
  const shade = useRef<HTMLCanvasElement | null>(null);

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const pr = PRESETS[s.preset];
  const fVal = pr.f(s.x, s.y);
  const gVec = pr.grad(s.x, s.y);
  const gNorm = gradNorm(pr, s.x, s.y);
  const dDeriv = directionalDerivative(pr, s.x, s.y, s.thetaDeg);
  const near = nearbySpecial(pr, s.x, s.y, 0.08);

  const levels = useMemo(
    () =>
      contourLines(
        (x, y) => pr.f(x, y),
        { xmin: COORD_MIN, xmax: COORD_MAX, ymin: COORD_MIN, ymax: COORD_MAX },
        { nx: 84, ny: 84, step: pr.contourStep, offset: 0.5, maxLevelsPerCell: 8 },
      ),
    [s.preset],
  );

  /** Student-initiated change; only this path ticks guided tasks. */
  const userSet = (patch: Partial<State>) => {
    const next = { ...s, ...patch };
    setS(next);
    const id = props.id;
    if (has('find-cubic-crit') && next.preset === 'cubic' && Math.hypot(next.x - 1, next.y - 1) <= 0.08) {
      markTask(`${id}:find-cubic-crit`);
    }
    if (
      has('saddle-flip') &&
      next.preset === 'saddle' &&
      Math.hypot(next.x, next.y) <= 0.08 &&
      !next.parabola &&
      Math.cos(2 * degToRad(next.thetaDeg)) < -0.5
    ) {
      markTask(`${id}:saddle-flip`);
    }
    if (has('peano-parabola') && next.preset === 'peano' && next.parabola) {
      markTask(`${id}:peano-parabola`);
    }
  };

  /** Text <Step> subscriptions never tick tasks. */
  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          const next = { ...prev };
          if (typeof st.preset === 'string' && st.preset in PRESETS) next.preset = st.preset as PresetId;
          if (typeof st.x === 'number') next.x = r2(clamp(st.x, COORD_MIN, COORD_MAX));
          if (typeof st.y === 'number') next.y = r2(clamp(st.y, COORD_MIN, COORD_MAX));
          if (typeof st.thetaDeg === 'number') next.thetaDeg = Math.round(clamp(st.thetaDeg, THETA_MIN, THETA_MAX));
          if (typeof st.parabola === 'boolean') next.parabola = st.parabola;
          return next;
        });
      }),
    [props.id],
  );

  const describe = () => {
    const gradDesc = gVec
      ? `הגרדיאנט (${num(gVec[0])}, ${num(gVec[1])}), אורכו ${num(gNorm ?? 0)}.`
      : 'הגרדיאנט אינו קיים בנקודה זו (לא דיפרנציאבילית).';
    const sliceDesc = s.parabola
      ? `פרוסת הפרבולה y = 1.5x²: ב-t = 0.5 הערך ${num(parabolaSliceValue(pr, 0.5))}.`
      : `פרוסה ישרה בזווית ${s.thetaDeg}°: הנגזרת הכיוונית ${dDeriv !== null ? num(dDeriv) : 'אינה קיימת'}.`;
    return `הפונקציה ${pr.formula}. הנקודה (${num(s.x)}, ${num(s.y)}), ערך הפונקציה ${num(fVal)}. ${gradDesc} ${sliceDesc}`;
  };

  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 250);
    return () => clearTimeout(t);
  }, [s]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 420;
    const splitY = view.h * 0.62;

    // ---------------- upper panel: contour plane + gradient + slice
    const outer = insetBox({ x: 0, y: 0, w: view.w, h: splitY }, { l: narrow ? 28 : 34, r: 10, t: narrow ? 44 : 10, b: 22 });
    const side = Math.min(outer.w, outer.h);
    const box = { x: outer.x + (outer.w - side) / 2, y: outer.y + (outer.h - side) / 2, w: side, h: side };
    const span = COORD_MAX - COORD_MIN;
    const ppu = side / span;
    const cx = box.x + side / 2;
    const cy = box.y + side / 2;
    planeRef.current = { cx, cy, ppu };
    const X = (x: number) => cx + x * ppu;
    const Y = (y: number) => cy - y * ppu;

    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x, box.y, box.w, box.h);
    ctx.clip();

    // Offscreen shading canvas: pos above 0, neg below 0
    const N = narrow ? 72 : 96;
    const off = (shade.current ??= document.createElement('canvas'));
    off.width = N;
    off.height = N;
    const oc = off.getContext('2d');
    if (oc) {
      oc.clearRect(0, 0, N, N);
      for (let i = 0; i < N; i++) {
        for (let j = 0; j < N; j++) {
          const x = COORD_MIN + (span * (i + 0.5)) / N;
          const y = COORD_MAX - (span * (j + 0.5)) / N;
          const v = pr.f(x, y);
          if (!Number.isFinite(v) || v === 0) continue;
          const sc = v > 0 ? pr.scalePos : pr.scaleNeg;
          const intensity = Math.tanh(Math.abs(v) / sc);
          oc.fillStyle = withAlpha(v > 0 ? p.pos : p.neg, 0.42 * intensity);
          oc.fillRect(i, j, 1, 1);
        }
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, box.x, box.y, side, side);
      ctx.imageSmoothingEnabled = true;
    }

    // Level curves: solid for positive levels, dashed for negative
    ctx.lineWidth = 1;
    ctx.lineJoin = 'round';
    for (const c of levels) {
      ctx.strokeStyle = p.ink3;
      ctx.setLineDash(c.k < 0 ? [4, 3] : []);
      ctx.beginPath();
      c.points.forEach(([x, y], n) => (n ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
      if (c.closed) ctx.closePath();
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // For Peano's surface, draw the exact zero-level curves y = x² and y = 2x² so the negative tongue is crisp
    if (s.preset === 'peano') {
      ctx.strokeStyle = p.neg;
      ctx.lineWidth = 1.25;
      ctx.setLineDash([3, 3]);
      for (const a of [1, 2]) {
        ctx.beginPath();
        for (let i = 0; i <= 160; i++) {
          const xv = COORD_MIN + (span * i) / 160;
          const yv = a * xv * xv;
          if (i === 0) ctx.moveTo(X(xv), Y(yv));
          else ctx.lineTo(X(xv), Y(yv));
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // Coordinate axes
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(box.x, cy);
    ctx.lineTo(box.x + side, cy);
    ctx.moveTo(cx, box.y);
    ctx.lineTo(cx, box.y + side);
    ctx.stroke();

    // Slice curve on the plane
    if (!s.parabola) {
      const [x1, y1] = lineSlicePoint(s.x, s.y, s.thetaDeg, -SLICE_T);
      const [x2, y2] = lineSlicePoint(s.x, s.y, s.thetaDeg, SLICE_T);
      ctx.strokeStyle = p.curve;
      ctx.lineWidth = 2.0;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(X(x1), Y(y1));
      ctx.lineTo(X(x2), Y(y2));
      ctx.stroke();
      ctx.setLineDash([]);
      // Small directional arrow at +u_θ side
      const [ux, uy] = unitDir(s.thetaDeg);
      arrow(ctx, X(s.x + 0.55 * ux), Y(s.y + 0.55 * uy), X(s.x + 0.8 * ux), Y(s.y + 0.8 * uy), {
        color: p.curve,
        width: 1.8,
        head: 7,
      });
    } else {
      ctx.strokeStyle = p.curve2;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i <= 200; i++) {
        const t = -SLICE_T + (2 * SLICE_T * i) / 200;
        const [px, py] = parabolaSlicePoint(t);
        if (i === 0) ctx.moveTo(X(px), Y(py));
        else ctx.lineTo(X(px), Y(py));
      }
      ctx.stroke();
    }

    // Special points (critical points / non-differentiable point)
    for (const sp of pr.specialPoints) {
      const sx = X(sp.x);
      const sy = Y(sp.y);
      ctx.save();
      if (sp.kind === 'min' || sp.kind === 'max') {
        ctx.fillStyle = p.pointIn;
        ctx.strokeStyle = p.paper;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(sx, sy, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (sp.kind === 'saddle') {
        const d = 5.5;
        ctx.strokeStyle = p.pointOut;
        ctx.fillStyle = p.paper;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy - d);
        ctx.lineTo(sx + d, sy);
        ctx.lineTo(sx, sy + d);
        ctx.lineTo(sx - d, sy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // non-differentiable corner: hollow ring
        ctx.fillStyle = p.paper;
        ctx.strokeStyle = p.pointOut;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // Gradient vector ∇f(p) at current point p
    const px = X(s.x);
    const py = Y(s.y);
    if (gVec && gNorm !== null && gNorm > 1e-6) {
      // Smoothly cap visual length so the arrow stays legible across the domain
      const visLen = 0.62 * Math.tanh(gNorm / 2.0);
      const gx = (gVec[0] / gNorm) * visLen;
      const gy = (gVec[1] / gNorm) * visLen;
      arrow(ctx, px, py, X(s.x + gx), Y(s.y + gy), {
        color: p.accent,
        width: 2.6,
        head: 9,
      });
      ctx.save();
      ctx.font = `600 11px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.fillStyle = p.accent;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('∇f', X(s.x + gx) + 5, Y(s.y + gy) - 4);
      ctx.restore();
    }

    // Draggable point p
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.fillStyle = gVec === null ? p.paper : p.ink;
    ctx.fill();
    ctx.strokeStyle = gVec === null ? p.pointOut : p.paper;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // Frame and tick labels of the plane
    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.strokeRect(box.x, box.y, box.w, box.h);
    ctx.fillStyle = p.ink2;
    ctx.font = `11px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const v of [-1, 0, 1]) ctx.fillText(String(v), X(v), box.y + side + 4);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const v of [-1, 0, 1]) ctx.fillText(String(v), box.x - 5, Y(v));
    ctx.restore();

    // Upper legend
    ctx.save();
    ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const toolsW = 2 * 34 + 6 + 16;
    const leg1 = `f = ${pr.formula}`;
    const leg2 = s.parabola ? `y = ${PARABOLA_K}x²` : `p = (${num(s.x)}, ${num(s.y)}), θ = ${s.thetaDeg}°`;
    const lx = narrow ? 8 : box.x + 8;
    const ly = narrow ? 13 : box.y + 13;
    const room = narrow ? Math.max(60, view.w - toolsW - lx) : side - 16;
    if (!narrow) {
      const wText = Math.min(room, Math.max(ctx.measureText(leg1).width, ctx.measureText(leg2).width));
      ctx.fillStyle = withAlpha(p.paper, 0.86);
      ctx.fillRect(lx - 4, ly - 9, wText + 8, 35);
    }
    ctx.fillStyle = p.ink;
    ctx.fillText(leg1, lx, ly, room);
    ctx.fillStyle = s.parabola ? p.curve2 : p.curve;
    ctx.fillText(leg2, lx, ly + 17, room);
    ctx.restore();

    // ---------------- lower panel: 1D slice plot
    const box2 = insetBox({ x: 0, y: splitY, w: view.w, h: view.h - splitY }, { l: narrow ? 36 : 44, r: 12, t: narrow ? 22 : 12, b: 24 });
    const [yMinBase, yMaxBase] = s.parabola ? pr.parabolaYRange : pr.sliceYRange;
    const centerVal = s.parabola ? pr.f(0, 0) : fVal;
    const yMin = Math.min(yMinBase, centerVal - 0.6);
    const yMax = Math.max(yMaxBase, centerVal + 0.6);

    const plot = makePlot(
      box2,
      { min: -SLICE_T, max: SLICE_T, ticks: [-1, -0.5, 0, 0.5, 1], format: fmtNum },
      { min: yMin, max: yMax, ticks: narrow ? [r2(yMin), 0, r2(yMax)] : undefined, format: fmtNum },
    );
    drawAxes(ctx, plot, p);

    // Reference horizontal line at f(p) (or f(0,0) for parabola slice)
    ctx.save();
    ctx.beginPath();
    ctx.rect(box2.x, box2.y, box2.w, box2.h);
    ctx.clip();
    ctx.strokeStyle = p.ink3;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(box2.x, plot.py(centerVal));
    ctx.lineTo(box2.x + box2.w, plot.py(centerVal));
    ctx.stroke();
    ctx.setLineDash([]);

    // Vertical line at t = 0
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plot.px(0), box2.y);
    ctx.lineTo(plot.px(0), box2.y + box2.h);
    ctx.stroke();

    // Draw the 1D slice curve
    if (!s.parabola) {
      drawCurve(ctx, plot, (t) => lineSliceValue(pr, s.x, s.y, s.thetaDeg, t), {
        color: p.curve,
        width: 2.3,
        samples: 320,
      });
      // Tangent line at t = 0 when differentiable
      if (dDeriv !== null) {
        const dt = 0.45;
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 1.7;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.moveTo(plot.px(-dt), plot.py(fVal - dDeriv * dt));
        ctx.lineTo(plot.px(dt), plot.py(fVal + dDeriv * dt));
        ctx.stroke();
        ctx.setLineDash([]);
      }
    } else {
      drawCurve(ctx, plot, (t) => parabolaSliceValue(pr, t), {
        color: p.curve2,
        width: 2.4,
        samples: 320,
      });
    }

    // Center marker at t = 0
    ctx.beginPath();
    ctx.arc(plot.px(0), plot.py(centerVal), 5, 0, Math.PI * 2);
    ctx.fillStyle = !s.parabola && dDeriv === null ? p.paper : p.limit;
    ctx.fill();
    ctx.strokeStyle = !s.parabola && dDeriv === null ? p.pointOut : p.paper;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();

    // Lower panel label
    ctx.save();
    ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = s.parabola ? p.curve2 : p.curve;
    const lab = s.parabola
      ? s.preset === 'peano'
        ? 't ↦ f(t, 1.5t²) = −0.25t⁴'
        : `t ↦ f(t, ${PARABOLA_K}t²)`
      : `t ↦ f(p + t u_θ),  g'(0) = ${dDeriv !== null ? num(dDeriv) : 'undefined'}`;
    if (narrow) ctx.fillText(lab, box2.x, box2.y - 11, box2.w);
    else ctx.fillText(lab, box2.x + 8, box2.y + 11, box2.w - 16);
    ctx.restore();
  };

  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: 1, worldHeight: 1.2, animate: false });
  useEffect(invalidate, [s, levels]);

  const worldFromPointer = (e: PointerEvent): [number, number] | null => {
    const pl = planeRef.current;
    if (!pl) return null;
    const x = (e.offsetX - pl.cx) / pl.ppu;
    const y = (pl.cy - e.offsetY) / pl.ppu;
    if (x < COORD_MIN - 0.1 || x > COORD_MAX + 0.1 || y < COORD_MIN - 0.1 || y > COORD_MAX + 0.1) return null;
    return [clamp(x, COORD_MIN, COORD_MAX), clamp(y, COORD_MIN, COORD_MAX)];
  };

  const setPointFromPointer = (pt: [number, number]) => {
    let [x, y] = pt;
    const sp = nearbySpecial(pr, x, y, 0.08);
    if (sp) {
      x = sp.x;
      y = sp.y;
    } else {
      x = r2(snap05(x));
      y = r2(snap05(y));
    }
    userSet({ x, y });
  };

  const onPointerDown = (e: PointerEvent) => {
    const pt = worldFromPointer(e);
    if (!pt) return;
    dragging.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setPointFromPointer(pt);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging.current) return;
    const pt = worldFromPointer(e);
    if (pt) setPointFromPointer(pt);
  };
  const onPointerUp = () => {
    dragging.current = false;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = 0.05;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      userSet({ x: r2(clamp(s.x + step, COORD_MIN, COORD_MAX)) });
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      userSet({ x: r2(clamp(s.x - step, COORD_MIN, COORD_MAX)) });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      userSet({ y: r2(clamp(s.y + step, COORD_MIN, COORD_MAX)) });
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      userSet({ y: r2(clamp(s.y - step, COORD_MIN, COORD_MAX)) });
    }
  };

  const offered = (props.presets ?? ['bowl', 'saddle', 'cubic', 'peano', 'cone']).filter((id) => id in PRESETS);
  const peanoRad = s.preset === 'peano' && Math.hypot(s.x, s.y) < 1e-6 ? peanoLinePositiveRadius(s.thetaDeg) : null;

  const readout = (
    <>
      <span data-readout="preset">
        <Q>{`f = ${pr.formula}`}</Q>
      </span>
      <span data-readout="point">
        נקודה <Q>{`p = (${num(s.x)}, ${num(s.y)})`}</Q>, ערך <Q>{`f(p) = ${num(fVal)}`}</Q>
        {near ? ` — ${kindLabelHe(near.kind)}` : ''}
      </span>
      <span data-readout="grad">
        {gVec && gNorm !== null ? (
          <>
            גרדיאנט <Q>{`∇f(p) = (${num(gVec[0])}, ${num(gVec[1])})`}</Q>, גודל <Q>{`‖∇f(p)‖₂ = ${num(gNorm)}`}</Q>
            {gNorm < 1e-6 ? ' (נקודה קריטית)' : ''}
          </>
        ) : (
          <>
            <Q>{'∇f(0, 0)'}</Q> אינו קיים (לא דיפרנציאבילית בראשית)
          </>
        )}
      </span>
      <span data-readout="slice">
        {!s.parabola ? (
          <>
            פרוסה ישרה בזווית <Q>{`θ = ${s.thetaDeg}°`}</Q>:{' '}
            {dDeriv !== null ? (
              <>
                שיפוע <Q>{`g'(0) = ${num(dDeriv)}`}</Q>
              </>
            ) : (
              'אין נגזרת ב-t = 0 (פינה חדה)'
            )}
            {peanoRad !== null && (
              <>
                ; חיובית על הישר עבור <Q>{Number.isFinite(peanoRad) ? `0 < |t| < ${num(peanoRad)}` : 'כל t ≠ 0'}</Q>
              </>
            )}
          </>
        ) : (
          <>
            פרוסת פרבולה <Q>{`y = ${PARABOLA_K}x²`}</Q>: ב-<Q>{'t = 0.5'}</Q> הערך{' '}
            <Q>{num(parabolaSliceValue(pr, 0.5))}</Q>
            {s.preset === 'peano' ? ' (< 0: לא מינימום!)' : ''}
          </>
        )}
      </span>
    </>
  );

  const controls = (
    <>
      {offered.length > 1 && (
        <div class="group" role="group" aria-label="הפונקציה">
          {offered.map((id) => (
            <Toggle
              key={id}
              label={<bdi dir="ltr">{PRESETS[id].formula}</bdi>}
              on={s.preset === id}
              onChange={() => userSet({ preset: id })}
            />
          ))}
        </div>
      )}
      <div class="group" role="group" aria-label="סוג הפרוסה">
        <Toggle label="פרוסה ישרה" on={!s.parabola} onChange={() => userSet({ parabola: false })} />
        <Toggle
          label={
            <>
              פרבולה <bdi dir="ltr">y = 1.5x²</bdi>
            </>
          }
          on={s.parabola}
          onChange={() => userSet({ parabola: true })}
        />
      </div>
      <Slider label="x" value={s.x} min={COORD_MIN} max={COORD_MAX} step={0.05} format={(v) => num(r2(v))} onChange={(v) => userSet({ x: r2(v) })} />
      <Slider label="y" value={s.y} min={COORD_MIN} max={COORD_MAX} step={0.05} format={(v) => num(r2(v))} onChange={(v) => userSet({ y: r2(v) })} />
      <Slider
        label="זווית הפרוסה θ"
        value={s.thetaDeg}
        min={THETA_MIN}
        max={THETA_MAX}
        step={5}
        format={(v) => `${Math.round(v)}°`}
        onChange={(v) => userSet({ thetaDeg: Math.round(v) })}
      />
    </>
  );

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: קווי הגובה של הפונקציה במישור, וקטור הגרדיאנט בנקודה הנבחרת, ולמטה פרוסה חד-ממדית לאורך ישר בזווית θ או לאורך הפרבולה y = 1.5x². גררו על המישור או השתמשו במקשי החצים להזזת הנקודה. ${describe()}`}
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
