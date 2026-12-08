/**
 * Lesson 7.5's figure: Lagrange multipliers for one constraint g(x, y) = 0 in ℝ².
 *
 * Upper panel: level curves and shading of f(x, y), the constraint curve S = {g = 0}, the active level curve
 * f(x, y) = f(p(t)) (drawn analytically so tangency at critical points is exact), the movable point p(t) ∈ S,
 * and the two gradient vectors ∇f(p) and ∇g(p). Critical points of f|_S are marked on S.
 *
 * Lower panel: graph of t ↦ f(p(t)) along the constraint, with all critical points marked and the current
 * point (t, f(p(t))) highlighted with dashed guides.
 *
 * Every number comes from src/math/lagrangeone.ts. Text steps drive the figure through subscribeSteps and
 * never tick a task; student interaction calls userSet and marks tasks.
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  PRESETS,
  PRESET_IDS,
  clampT,
  evalAt,
  fmtNum,
  fmtParam,
  fmtVec,
  nearestT,
  type PresetId,
} from '~/math/lagrangeone';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo } from './core/canvas';
import { contourLines } from './core/contour';
import { arrow, withAlpha } from './core/ink';
import { drawAxes, drawCurve, drawMarker, insetBox, makePlot } from './core/plot';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

/** Left-to-right island inside Hebrew text (U+2066 … U+2069) with no-break spaces. */
const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const DEFAULT_T: Record<PresetId, number> = {
  xy: 0.25,
  ellipse: 0.15,
  line: 0.9,
  cusp: 0.75,
};

const TASK_LABEL: Record<string, string> = {
  'xy-max': `ב-${ltr('xy')} על המעגל ${ltr('x² + y² = 2')}: הזיזו את ${ltr('p(t)')} לנקודת מקסימום שבה ${ltr('∇f ∥ ∇g')} ו-${ltr('f = 1')}.`,
  'ellipse-max': `ב-${ltr('x + 2y')} על האליפסה ${ltr('x² + 4y² = 8')}: מצאו את נקודת המקסימום ${ltr('(2, 1)')} שבה קו הגובה משיק לאליפסה.`,
  'cusp-min': `ב-${ltr('x')} על החוד ${ltr('y² − x³ = 0')}: הביאו את ${ltr('p(t)')} למינימום בראשית ${ltr('(0, 0)')}, וראו ש-${ltr('∇g = (0, 0)')}.`,
  'line-min': `ב-${ltr('x² + y²')} על הישר ${ltr('x + 2y = 5')}: מצאו את הנקודה הקרובה ביותר לראשית ${ltr('(1, 2)')} שבה ${ltr('det(∇f, ∇g) = 0')}.`,
  'xy-min': `ב-${ltr('xy')} על המעגל ${ltr('x² + y² = 2')}: הביאו את ${ltr('p(t)')} לנקודת מינימום שבה ${ltr('f = −1')} ו-${ltr('λ = −0.5')}.`,
};

interface State {
  preset: PresetId;
  t: number;
}

export interface LagrangeOneProps {
  id: string;
  preset?: PresetId;
  presets?: PresetId[];
  t?: number;
  tasks?: string[];
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const num2 = (v: number) => fmtNum(r2(Math.abs(v) < 1e-9 ? 0 : v));

function fresh(p: LagrangeOneProps): State {
  const preset: PresetId = p.preset && p.preset in PRESETS ? p.preset : 'xy';
  const pr = PRESETS[preset];
  const t = typeof p.t === 'number' ? clampT(pr, p.t) : DEFAULT_T[preset];
  return { preset, t: r2(t) };
}

const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{p.children}</bdi>
  </b>
);

/** Draw the exact active level curve f(x, y) = c inside the clipped world box. */
function drawActiveLevel(
  ctx: CanvasRenderingContext2D,
  preset: PresetId,
  c: number,
  X: (x: number) => number,
  Y: (y: number) => number,
  ppu: number,
) {
  const box = PRESETS[preset].box;
  ctx.beginPath();
  if (preset === 'xy') {
    if (Math.abs(c) < 1e-4) {
      ctx.moveTo(X(box.xmin), Y(0));
      ctx.lineTo(X(box.xmax), Y(0));
      ctx.moveTo(X(0), Y(box.ymin));
      ctx.lineTo(X(0), Y(box.ymax));
    } else {
      const eps = Math.max(Math.abs(c) / (Math.max(Math.abs(box.ymin), Math.abs(box.ymax)) * 1.1), 0.02);
      for (const sgn of [-1, 1]) {
        let started = false;
        const N = 160;
        for (let i = 0; i <= N; i++) {
          const x = sgn * (eps + ((box.xmax - eps) * i) / N);
          const y = c / x;
          if (y < box.ymin - 0.5 || y > box.ymax + 0.5) {
            started = false;
            continue;
          }
          if (started) ctx.lineTo(X(x), Y(y));
          else ctx.moveTo(X(x), Y(y));
          started = true;
        }
      }
    }
  } else if (preset === 'ellipse') {
    // x + 2y = c => y = (c - x) / 2
    ctx.moveTo(X(box.xmin), Y((c - box.xmin) / 2));
    ctx.lineTo(X(box.xmax), Y((c - box.xmax) / 2));
  } else if (preset === 'line') {
    // x² + y² = c
    if (c > 1e-6) {
      ctx.arc(X(0), Y(0), Math.sqrt(c) * ppu, 0, 2 * Math.PI);
    }
  } else {
    // cusp: f(x, y) = x = c
    ctx.moveTo(X(c), Y(box.ymin));
    ctx.lineTo(X(c), Y(box.ymax));
  }
  ctx.stroke();
}

export default function LagrangeOne(props: LagrangeOneProps) {
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');
  const planeRef = useRef<{ box: { x: number; y: number; side: number }; ppu: number; preset: PresetId } | null>(null);
  const dragging = useRef(false);
  const shade = useRef<HTMLCanvasElement | null>(null);

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const pr = PRESETS[s.preset];
  const ev = evalAt(pr, s.t);

  const levels = useMemo(
    () =>
      contourLines(pr.f, pr.box, {
        nx: 72,
        ny: 72,
        step: pr.contourStep,
        offset: 0.5,
        maxLevelsPerCell: 8,
      }),
    [s.preset],
  );

  /** Student-driven state change: marks tasks when conditions are satisfied. */
  const userSet = (patch: Partial<State>) => {
    const nextPreset = patch.preset ?? s.preset;
    const nextPr = PRESETS[nextPreset];
    const rawT = patch.t !== undefined ? patch.t : patch.preset && patch.preset !== s.preset ? DEFAULT_T[nextPreset] : s.t;
    const next: State = { preset: nextPreset, t: r2(clampT(nextPr, rawT)) };
    setS(next);

    const e = evalAt(nextPr, next.t);
    const id = props.id;
    if (has('xy-max') && next.preset === 'xy' && Math.abs(e.det) < 0.25 && e.f > 0.98) markTask(`${id}:xy-max`);
    if (has('xy-min') && next.preset === 'xy' && Math.abs(e.det) < 0.25 && e.f < -0.98) markTask(`${id}:xy-min`);
    if (has('ellipse-max') && next.preset === 'ellipse' && Math.abs(e.det) < 0.35 && e.f > 3.96) markTask(`${id}:ellipse-max`);
    if (has('line-min') && next.preset === 'line' && Math.abs(e.det) < 0.35 && e.f < 5.05) markTask(`${id}:line-min`);
    if (has('cusp-min') && next.preset === 'cusp' && Math.abs(e.t) <= 0.05 && e.f <= 0.005) markTask(`${id}:cusp-min`);
  };

  /** Text steps drive the figure without ever ticking a task. */
  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          const preset: PresetId =
            typeof st.preset === 'string' && st.preset in PRESETS ? (st.preset as PresetId) : prev.preset;
          const targetPr = PRESETS[preset];
          const t =
            typeof st.t === 'number'
              ? r2(clampT(targetPr, st.t))
              : preset !== prev.preset
                ? DEFAULT_T[preset]
                : prev.t;
          return { preset, t };
        });
      }),
    [props.id],
  );

  const statusText = ev.singular
    ? 'נקודה סינגולרית: ∇g = (0, 0), אין כופל λ'
    : ev.parallel && ev.lambda !== null
      ? `∇f ∥ ∇g, כופל לגרנז' λ = ${num2(ev.lambda)}`
      : 'הגרדיאנטים אינם מקבילים';

  const describe = () =>
    `${pr.fFormula} תחת האילוץ ${pr.gFormula}. בנקודה p = ${fmtVec(ev.p)}: ערך f = ${num2(ev.f)}, ∇f = ${fmtVec(ev.gradF)}, ∇g = ${fmtVec(ev.gradG)}, det(∇f, ∇g) = ${num2(ev.det)}. ${statusText}.`;

  useEffect(() => {
    const timer = setTimeout(() => setLive(describe()), 300);
    return () => clearTimeout(timer);
  }, [s]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 420;
    const splitY = view.h * 0.64;

    // ---------------- upper panel: plane with level curves, constraint S, point p(t) and gradients
    const outer = insetBox(
      { x: 0, y: 0, w: view.w, h: splitY },
      { l: narrow ? 28 : 34, r: 10, t: narrow ? 44 : 10, b: 22 },
    );
    const side = Math.min(outer.w, outer.h);
    const box = { x: outer.x + (outer.w - side) / 2, y: outer.y + (outer.h - side) / 2, w: side, h: side };
    const wb = pr.box;
    const span = wb.xmax - wb.xmin;
    const ppu = side / span;
    planeRef.current = { box: { x: box.x, y: box.y, side }, ppu, preset: s.preset };
    const X = (x: number) => box.x + (x - wb.xmin) * ppu;
    const Y = (y: number) => box.y + (wb.ymax - y) * ppu;

    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x, box.y, box.w, box.h);
    ctx.clip();

    // Background shading by f(x, y)
    const N = narrow ? 64 : 88;
    const off = (shade.current ??= document.createElement('canvas'));
    off.width = N;
    off.height = N;
    const oc = off.getContext('2d');
    if (oc) {
      oc.clearRect(0, 0, N, N);
      for (let i = 0; i < N; i++) {
        for (let j = 0; j < N; j++) {
          const x = wb.xmin + (span * (i + 0.5)) / N;
          const y = wb.ymax - (span * (j + 0.5)) / N;
          const v = pr.f(x, y);
          if (!Number.isFinite(v) || v === 0) continue;
          oc.fillStyle = withAlpha(v > 0 ? p.pos : p.neg, 0.34 * Math.min(1, Math.abs(v) / pr.shadeScale));
          oc.fillRect(i, j, 1, 1);
        }
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, box.x, box.y, side, side);
      ctx.imageSmoothingEnabled = true;
    }

    // Background level curves of f: solid for positive, dashed for negative
    ctx.lineWidth = 1;
    ctx.lineJoin = 'round';
    for (const c of levels) {
      ctx.strokeStyle = p.ink3;
      ctx.setLineDash(c.k < 0 ? [4, 3] : []);
      ctx.beginPath();
      c.points.forEach(([x, y], idx) => (idx ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
      if (c.closed) ctx.closePath();
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Coordinate axes
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(box.x, Y(0));
    ctx.lineTo(box.x + side, Y(0));
    ctx.moveTo(X(0), box.y);
    ctx.lineTo(X(0), box.y + side);
    ctx.stroke();

    // Active level curve f(x, y) = f(p(t))
    ctx.save();
    ctx.strokeStyle = ev.parallel ? p.pointIn : p.limit;
    ctx.lineWidth = ev.parallel ? 2.6 : 2.0;
    ctx.setLineDash(ev.parallel ? [] : [6, 3]);
    drawActiveLevel(ctx, s.preset, ev.f, X, Y, ppu);
    ctx.restore();

    // Constraint curve S = {g(x, y) = 0}
    ctx.save();
    ctx.strokeStyle = p.curve;
    ctx.lineWidth = 2.8;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const samples = 240;
    for (let i = 0; i <= samples; i++) {
      const tt = pr.tMin + ((pr.tMax - pr.tMin) * i) / samples;
      const [cx, cy] = pr.param(tt);
      if (i === 0) ctx.moveTo(X(cx), Y(cy));
      else ctx.lineTo(X(cx), Y(cy));
    }
    if (pr.periodic) ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Critical points on S
    for (const cp of pr.criticalPoints) {
      const sx = X(cp.p[0]);
      const sy = Y(cp.p[1]);
      ctx.save();
      if (cp.kind === 'singular-min') {
        ctx.beginPath();
        ctx.arc(sx, sy, 6, 0, 2 * Math.PI);
        ctx.fillStyle = p.paper;
        ctx.fill();
        ctx.strokeStyle = p.pointOut;
        ctx.lineWidth = 2.2;
        ctx.stroke();
      } else {
        // Small diamond marker for Lagrange candidates
        const d = 5.5;
        ctx.beginPath();
        ctx.moveTo(sx, sy - d);
        ctx.lineTo(sx + d, sy);
        ctx.lineTo(sx, sy + d);
        ctx.lineTo(sx - d, sy);
        ctx.closePath();
        ctx.fillStyle = p.paper;
        ctx.fill();
        ctx.strokeStyle = cp.kind === 'max' ? p.pos : p.neg;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Current point p(t) and gradient vectors ∇f(p), ∇g(p)
    const px = X(ev.p[0]);
    const py = Y(ev.p[1]);

    const drawGrad = (vec: [number, number], color: string, label: string, offsetSign: number) => {
      const mag = Math.hypot(vec[0], vec[1]);
      if (mag < 1e-6) return;
      // Scale into pixels, capping length so arrows stay legible inside the panel
      const rawPx = mag * pr.gradScale * ppu;
      const lenPx = Math.min(Math.max(rawPx, 18), side * 0.28);
      const ux = vec[0] / mag;
      const uy = vec[1] / mag;
      const x2 = px + ux * lenPx;
      const y2 = py - uy * lenPx;
      arrow(ctx, px, py, x2, y2, { color, width: 2.5, head: 9 });
      ctx.save();
      ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const lx = x2 + ux * 13 - uy * 8 * offsetSign;
      const ly = y2 - uy * 13 - ux * 8 * offsetSign;
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = withAlpha(p.paper, 0.84);
      ctx.fillRect(lx - tw / 2 - 2, ly - 7, tw + 4, 14);
      ctx.fillStyle = color;
      ctx.fillText(label, lx, ly);
      ctx.restore();
    };

    drawGrad(ev.gradG, p.delta, '∇g', 1);
    drawGrad(ev.gradF, p.eps, '∇f', -1);

    // Highlight halo when parallel or singular
    if (ev.parallel || ev.singular) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, 11, 0, 2 * Math.PI);
      ctx.strokeStyle = ev.singular ? p.pointOut : p.pointIn;
      ctx.lineWidth = 2;
      ctx.setLineDash(ev.singular ? [3, 3] : []);
      ctx.stroke();
      ctx.restore();
    }

    // Point p(t)
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, 5.5, 0, 2 * Math.PI);
    ctx.fillStyle = ev.singular ? p.pointOut : ev.parallel ? p.pointIn : p.ink;
    ctx.fill();
    ctx.strokeStyle = p.paper;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    if (ev.singular) {
      ctx.save();
      ctx.font = `600 11px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      const tx = px - 12;
      const ty = py - 14;
      ctx.fillStyle = withAlpha(p.paper, 0.88);
      ctx.fillRect(tx - 46, ty - 8, 50, 16);
      ctx.fillStyle = p.pointOut;
      ctx.fillText('∇g = 0', tx, ty);
      ctx.restore();
    }

    ctx.restore(); // end plane clip

    // Frame and tick labels of the plane
    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.strokeRect(box.x, box.y, box.w, box.h);
    ctx.fillStyle = p.ink2;
    ctx.font = `11px ${p.fontUi}`;
    ctx.direction = 'ltr';
    const xTicks = [Math.ceil(wb.xmin), 0, Math.floor(wb.xmax)].filter((v, i, a) => a.indexOf(v) === i);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const v of xTicks) ctx.fillText(fmtNum(v), X(v), box.y + side + 4);
    const yTicks = [Math.ceil(wb.ymin), 0, Math.floor(wb.ymax)].filter((v, i, a) => a.indexOf(v) === i);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const v of yTicks) ctx.fillText(fmtNum(v), box.x - 5, Y(v));
    ctx.restore();

    // Legend (LTR)
    ctx.save();
    ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const toolsW = 3 * 34 + 2 * 6 + 16;
    const line1 = `${pr.fFormula}  |  ${pr.gFormula}`;
    const line2 = ev.singular
      ? '∇g = 0 (singular)'
      : ev.parallel && ev.lambda !== null
        ? `∇f ∥ ∇g,  λ = ${num2(ev.lambda)}`
        : `det(∇f, ∇g) = ${num2(ev.det)}`;
    const lx = narrow ? 8 : box.x + 8;
    const ly = narrow ? 14 : box.y + 14;
    const room = narrow ? Math.max(60, view.w - toolsW - lx) : side - 16;
    if (!narrow) {
      const wText = Math.min(room, Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width));
      ctx.fillStyle = withAlpha(p.paper, 0.86);
      ctx.fillRect(lx - 4, ly - 10, wText + 8, 36);
    }
    ctx.fillStyle = p.ink;
    ctx.fillText(line1, lx, ly, room);
    ctx.fillStyle = ev.singular ? p.pointOut : ev.parallel ? p.pointIn : p.ink2;
    ctx.fillText(line2, lx, ly + 17, room);
    ctx.restore();

    // ---------------- lower panel: t ↦ f(p(t)) along the constraint
    const box2 = insetBox(
      { x: 0, y: splitY, w: view.w, h: view.h - splitY },
      { l: narrow ? 36 : 44, r: 14, t: narrow ? 22 : 14, b: 24 },
    );
    const xTickVals = pr.periodic
      ? [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2, 2 * Math.PI]
      : [pr.tMin, 0, pr.tMax];
    const xFmt = pr.periodic
      ? (v: number) => {
          const q = Math.round((2 * v) / Math.PI);
          if (q === 0) return '0';
          if (q === 1) return 'π/2';
          if (q === 2) return 'π';
          if (q === 3) return '3π/2';
          return '2π';
        }
      : fmtNum;
    const [fLo, fHi] = pr.fRange;
    const plot = makePlot(
      box2,
      { min: pr.tMin, max: pr.tMax, ticks: xTickVals, format: xFmt },
      { min: fLo, max: fHi, ticks: narrow ? [fLo, r2((fLo + fHi) / 2), fHi] : undefined, format: fmtNum },
    );
    drawAxes(ctx, plot, p);
    drawCurve(ctx, plot, (t) => pr.f(...pr.param(t)), { color: p.curve, width: 2.2, samples: 260 });

    // Mark critical points on t ↦ f(p(t))
    for (const cp of pr.criticalPoints) {
      const sx = plot.px(cp.t);
      const sy = plot.py(cp.f);
      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, 4.5, 0, 2 * Math.PI);
      if (cp.kind === 'singular-min') {
        ctx.fillStyle = p.paper;
        ctx.fill();
        ctx.strokeStyle = p.pointOut;
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        ctx.fillStyle = cp.kind === 'max' ? p.pos : p.neg;
        ctx.fill();
      }
      ctx.restore();
    }

    // Current parameter marker
    drawMarker(ctx, plot, ev.t, ev.f, ev.singular ? p.pointOut : ev.parallel ? p.pointIn : p.limit, {
      guides: true,
      radius: 5.5,
    });

    // Lower panel title
    ctx.save();
    ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = p.curve;
    const lab = `t ↦ f(p(t))  |  f = ${num2(ev.f)}`;
    if (narrow) ctx.fillText(lab, box2.x, box2.y - 11, box2.w);
    else ctx.fillText(lab, box2.x + 8, box2.y + 10);
    ctx.restore();
  };

  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: 1, worldHeight: 1.2, animate: false });
  useEffect(invalidate, [s, levels]);

  const worldFromPointer = (e: PointerEvent): [number, number] | null => {
    const pl = planeRef.current;
    if (!pl) return null;
    const { box, ppu, preset } = pl;
    const wb = PRESETS[preset].box;
    if (e.offsetX < box.x - 10 || e.offsetX > box.x + box.side + 10 || e.offsetY < box.y - 10 || e.offsetY > box.y + box.side + 10)
      return null;
    const x = wb.xmin + (e.offsetX - box.x) / ppu;
    const y = wb.ymax - (e.offsetY - box.y) / ppu;
    return [x, y];
  };

  const snapFromPointer = (pt: [number, number]) => {
    const t = nearestT(pr, pt[0], pt[1]);
    userSet({ t });
  };

  const onPointerDown = (e: PointerEvent) => {
    const pt = worldFromPointer(e);
    if (!pt) return;
    dragging.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    snapFromPointer(pt);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging.current) return;
    const pt = worldFromPointer(e);
    if (pt) snapFromPointer(pt);
  };
  const onPointerUp = () => {
    dragging.current = false;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1;
    userSet({ t: s.t + d * pr.tStep * 3 });
  };

  const offered = (props.presets ?? PRESET_IDS).filter((id): id is PresetId => id in PRESETS);

  const readout = (
    <>
      <span data-readout="preset">
        <Q>{`${pr.fFormula}`}</Q> על <Q>{pr.gFormula}</Q>
      </span>
      <span data-readout="point">
        נקודה: <Q>{`p = ${fmtVec(ev.p)}`}</Q>, ערך: <Q>{`f(p) = ${num2(ev.f)}`}</Q>
      </span>
      <span data-readout="grads">
        גרדיאנטים: <Q>{`∇f = ${fmtVec(ev.gradF)}`}</Q>, <Q>{`∇g = ${fmtVec(ev.gradG)}`}</Q>
      </span>
      <span data-readout="collinear">
        מדד הקבלה: <Q>{`det(∇f, ∇g) = ${num2(ev.det)}`}</Q> —{' '}
        {ev.singular ? (
          <strong>נקודה סינגולרית (<Q>{'∇g = 0'}</Q>, אין <Q>{'λ'}</Q>)</strong>
        ) : ev.parallel && ev.lambda !== null ? (
          <strong>מקבילים (<Q>{`λ = ${num2(ev.lambda)}`}</Q>)</strong>
        ) : (
          'לא מקבילים'
        )}
      </span>
    </>
  );

  const controls = (
    <>
      {offered.length > 1 && (
        <div class="group" role="group" aria-label="בחירת בעיה">
          {offered.map((id) => (
            <Toggle key={id} label={PRESETS[id].label} on={s.preset === id} onChange={() => userSet({ preset: id })} />
          ))}
        </div>
      )}
      <Slider
        label="הפרמטר t על האילוץ"
        value={s.t}
        min={pr.tMin}
        max={pr.tMax}
        step={pr.tStep}
        format={(v) => fmtParam(pr, v)}
        onChange={(v) => userSet({ t: r2(v) })}
      />
    </>
  );

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: קווי הגובה של f, עקום האילוץ g = 0, הנקודה p(t) עליו, הגרדיאנטים ∇f ו-∇g, והגרף של f לאורך האילוץ. גררו ליד עקום האילוץ או הזיזו את הסרגל כדי להזיז את הנקודה; במקלדת, חצים. ${describe()}`}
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
