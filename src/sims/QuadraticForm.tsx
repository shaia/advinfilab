/**
 * Lesson 6.3's interactive figure: a 2×2 symmetric matrix A = [[a, b], [b, c]] and its quadratic form
 * Q_A(x, y) = a x² + 2b xy + c y².
 *
 * Upper panel: the plane [−1.5, 1.5]² shaded by Q (p.pos above 0, p.neg below), its level curves (solid for Q > 0,
 * dashed for Q < 0, dotted for Q = 0), the unit circle S¹, principal axes (eigenvectors v_min, v_max), and the
 * draggable test unit vector v(θ) = (cos θ, sin θ).
 * Lower panel: θ ↦ Q(cos θ, sin θ) on [0, 2π], with horizontal reference lines at λ_min and λ_max and the current θ.
 *
 * All numbers come from closed-form formulas in src/math/quadform.ts. No hardcoded hex colours.
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  CLASSIFICATION_HE,
  ENTRY_MAX,
  ENTRY_MIN,
  PRESETS,
  PRESET_IDS,
  THETA_MAX,
  THETA_MIN,
  classify,
  eigensystem,
  evalOnCircle,
  evalQ,
  fmtNum,
  formatForm,
  invariants,
  levelScale,
  type PresetId,
} from '~/math/quadform';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo } from './core/canvas';
import { contourLines } from './core/contour';
import { withAlpha } from './core/ink';
import { drawAxes, drawCurve, drawMarker, insetBox, makePlot } from './core/plot';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

/** a left-to-right island inside Hebrew text (U+2066 … U+2069), with no-break spaces so it never wraps */
const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'break-pd': `שמרו על ${ltr('a > 0')} ו-${ltr('c > 0')}, והגדילו את ${ltr('|b|')} עד ש-${ltr('Δ₂ < 0')} (התבנית מפסיקה להיות חיובית מוגדרת והופכת ללא מוגדרת).`,
  'make-nd': `בנו מטריצה שלילית מוגדרת (${ltr('Δ₁ < 0')} וגם ${ltr('Δ₂ > 0')}).`,
  'find-lmin': `סובבו את הווקטור ${ltr('v(θ)')} (בגרירה על המעגל או במחוון) עד ש-${ltr('Q(v(θ))')} נמצא במרחק קטן מ-${ltr('0.05')} מ-${ltr('λ_min')} (במטריצה לא סקלרית).`,
  'zero-minors-nsd': `בנו מטריצה שלילית חצי מוגדרת (שאינה אפס) עם מינורים מובילים ${ltr('Δ₁ = 0')} ו-${ltr('Δ₂ = 0')}.`,
  'psd-boundary': `בנו מטריצה חיובית חצי מוגדרת עם ${ltr('a > 0')} ו-${ltr('Δ₂ = 0')} (כך ש-${ltr('λ_min = 0')}).`,
};

interface State {
  a: number;
  b: number;
  c: number;
  theta: number;
}

export interface QuadraticFormProps {
  id: string;
  preset?: PresetId;
  presets?: PresetId[];
  a?: number;
  b?: number;
  c?: number;
  theta?: number;
  tasks?: string[];
}

const PLANE_HALF = 1.5;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r2 = (v: number) => Math.round(v * 100) / 100;
const rStep = (v: number) => Math.round(v * 4) / 4;
const sig3 = (v: number) => (Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(3)));
const num = (v: number) => fmtNum(sig3(v));
const wrapTheta = (t: number) => r2(((t % THETA_MAX) + THETA_MAX) % THETA_MAX);

function fresh(p: QuadraticFormProps): State {
  const base = p.preset && p.preset in PRESETS ? PRESETS[p.preset] : PRESETS.pd;
  return {
    a: rStep(clamp(typeof p.a === 'number' ? p.a : base.a, ENTRY_MIN, ENTRY_MAX)),
    b: rStep(clamp(typeof p.b === 'number' ? p.b : base.b, ENTRY_MIN, ENTRY_MAX)),
    c: rStep(clamp(typeof p.c === 'number' ? p.c : base.c, ENTRY_MIN, ENTRY_MAX)),
    theta: wrapTheta(typeof p.theta === 'number' ? p.theta : base.theta),
  };
}

const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{p.children}</bdi>
  </b>
);

function formatPiTick(v: number): string {
  const k = Math.round((2 * v) / Math.PI);
  if (k === 0) return '0';
  if (k === 1) return 'π/2';
  if (k === 2) return 'π';
  if (k === 3) return '3π/2';
  return '2π';
}

function drawArrow(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, head = 8) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  const ang = Math.atan2(y1 - y0, x1 - x0);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - head * Math.cos(ang - 0.42), y1 - head * Math.sin(ang - 0.42));
  ctx.lineTo(x1 - head * Math.cos(ang + 0.42), y1 - head * Math.sin(ang + 0.42));
  ctx.closePath();
  ctx.fill();
}

export default function QuadraticForm(props: QuadraticFormProps) {
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');
  const planeRef = useRef<{ cx: number; cy: number; ppu: number } | null>(null);
  const dragging = useRef(false);
  const shade = useRef<HTMLCanvasElement | null>(null);
  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const inv = invariants(s.a, s.b, s.c);
  const es = eigensystem(s.a, s.b, s.c);
  const cls = classify(s.a, s.b, s.c);
  const qVal = evalOnCircle(s.a, s.b, s.c, s.theta);
  const formText = formatForm(s.a, s.b, s.c);
  const scale = levelScale(s.a, s.b, s.c);

  const levels = useMemo(() => {
    const step = Math.max(0.35, scale * 0.55);
    return contourLines(
      (x, y) => evalQ(s.a, s.b, s.c, x, y),
      { xmin: -PLANE_HALF, xmax: PLANE_HALF, ymin: -PLANE_HALF, ymax: PLANE_HALF },
      { nx: 73, ny: 73, step, offset: 0, maxLevelsPerCell: 6 },
    );
  }, [s.a, s.b, s.c, scale]);

  /** Student's own change: updates state and checks guided tasks. Text steps never call this. */
  const userSet = (patch: Partial<State>) => {
    const next: State = { ...s, ...patch };
    setS(next);
    const id = props.id;
    const nInv = invariants(next.a, next.b, next.c);
    const nEs = eigensystem(next.a, next.b, next.c);
    const nCls = classify(next.a, next.b, next.c);
    const nQ = evalOnCircle(next.a, next.b, next.c, next.theta);

    if (has('break-pd') && next.a > 0 && next.c > 0 && nInv.delta2 < -1e-9) markTask(`${id}:break-pd`);
    if (has('make-nd') && nCls === 'nd') markTask(`${id}:make-nd`);
    if (has('find-lmin') && nEs.lambdaMax - nEs.lambdaMin > 0.2 && Math.abs(nQ - nEs.lambdaMin) < 0.05) markTask(`${id}:find-lmin`);
    if (has('zero-minors-nsd') && nCls === 'nsd' && Math.abs(nInv.delta1) < 1e-9 && Math.abs(nInv.delta2) < 1e-9)
      markTask(`${id}:zero-minors-nsd`);
    if (has('psd-boundary') && nCls === 'psd' && next.a > 0 && Math.abs(nInv.delta2) < 1e-9) markTask(`${id}:psd-boundary`);
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          let next = { ...prev };
          if (typeof st.preset === 'string' && st.preset in PRESETS) {
            const pr = PRESETS[st.preset as PresetId];
            next = { a: pr.a, b: pr.b, c: pr.c, theta: pr.theta };
          }
          if (typeof st.a === 'number') next.a = rStep(clamp(st.a, ENTRY_MIN, ENTRY_MAX));
          if (typeof st.b === 'number') next.b = rStep(clamp(st.b, ENTRY_MIN, ENTRY_MAX));
          if (typeof st.c === 'number') next.c = rStep(clamp(st.c, ENTRY_MIN, ENTRY_MAX));
          if (typeof st.theta === 'number') next.theta = wrapTheta(st.theta);
          return next;
        });
      }),
    [props.id],
  );

  const describe = () =>
    `התבנית Q(x, y) = ${formText}. מינורים מובילים: Δ₁ = ${num(inv.delta1)}, Δ₂ = ${num(inv.delta2)}, עקבה ${num(inv.trace)}. ערכים עצמיים: ${num(es.lambdaMin)} ו-${num(es.lambdaMax)}. סיווג: ${CLASSIFICATION_HE[cls]}. בזווית θ = ${fmtNum(r2(s.theta))}, Q(v(θ)) = ${num(qVal)}.`;

  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 300);
    return () => clearTimeout(t);
  }, [s]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 420;
    const splitY = view.h * 0.62;

    // ---------------- upper panel: level curves, S¹, principal axes, test vector v(θ)
    const outer = insetBox({ x: 0, y: 0, w: view.w, h: splitY }, { l: narrow ? 28 : 34, r: 10, t: narrow ? 46 : 10, b: 22 });
    const side = Math.min(outer.w, outer.h);
    const box = { x: outer.x + (outer.w - side) / 2, y: outer.y + (outer.h - side) / 2, w: side, h: side };
    const ppu = side / (2 * PLANE_HALF);
    const cx = box.x + side / 2;
    const cy = box.y + side / 2;
    planeRef.current = { cx, cy, ppu };
    const X = (x: number) => cx + x * ppu;
    const Y = (y: number) => cy - y * ppu;

    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x, box.y, box.w, box.h);
    ctx.clip();

    // Sign shading on offscreen canvas
    const N = narrow ? 68 : 92;
    const off = (shade.current ??= document.createElement('canvas'));
    off.width = N;
    off.height = N;
    const oc = off.getContext('2d');
    if (oc) {
      oc.clearRect(0, 0, N, N);
      const shadeScale = scale * 1.8;
      for (let i = 0; i < N; i++) {
        for (let j = 0; j < N; j++) {
          const x = -PLANE_HALF + (2 * PLANE_HALF * (i + 0.5)) / N;
          const y = PLANE_HALF - (2 * PLANE_HALF * (j + 0.5)) / N;
          const v = evalQ(s.a, s.b, s.c, x, y);
          if (!Number.isFinite(v) || Math.abs(v) < 1e-9) continue;
          oc.fillStyle = withAlpha(v > 0 ? p.pos : p.neg, 0.36 * Math.min(1, Math.abs(v) / shadeScale));
          oc.fillRect(i, j, 1, 1);
        }
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, box.x, box.y, side, side);
      ctx.imageSmoothingEnabled = true;
    }

    // Level curves: solid for Q > 0, dashed for Q < 0, dotted/accented for Q = 0
    ctx.lineJoin = 'round';
    for (const c of levels) {
      if (c.k === 0) {
        ctx.strokeStyle = p.ink2;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([2, 3]);
      } else {
        ctx.strokeStyle = p.ink3;
        ctx.lineWidth = 1;
        ctx.setLineDash(c.k < 0 ? [4, 3] : []);
      }
      ctx.beginPath();
      c.points.forEach(([x, y], n) => (n ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
      if (c.closed) ctx.closePath();
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Coordinate axes
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(box.x, cy);
    ctx.lineTo(box.x + side, cy);
    ctx.moveTo(cx, box.y);
    ctx.lineTo(cx, box.y + side);
    ctx.stroke();

    // Unit circle S¹
    ctx.strokeStyle = p.delta;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(cx, cy, ppu, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.setLineDash([]);

    // Principal axes (eigenvectors) when A is not a scalar multiple of I
    if (!es.scalar) {
      const drawAxis = (v: [number, number], color: string, label: string) => {
        const len = 1.28;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(X(-len * v[0]), Y(-len * v[1]));
        ctx.lineTo(X(len * v[0]), Y(len * v[1]));
        ctx.stroke();
        ctx.setLineDash([]);
        // Small dots on S¹ along the eigenvector direction
        for (const sgn of [1, -1]) {
          ctx.beginPath();
          ctx.arc(X(sgn * v[0]), Y(sgn * v[1]), 3.5, 0, 2 * Math.PI);
          ctx.fill();
        }
        // Label near the positive tip
        ctx.font = `600 11px ${p.fontUi}`;
        ctx.direction = 'ltr';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const lx = X(1.22 * v[0]);
        const ly = Y(1.22 * v[1]);
        ctx.fillStyle = withAlpha(p.paper, 0.85);
        ctx.fillRect(lx - 18, ly - 8, 36, 16);
        ctx.fillStyle = color;
        ctx.fillText(label, lx, ly);
        ctx.restore();
      };
      drawAxis(es.vMin, p.limit, 'λmin');
      drawAxis(es.vMax, p.curve2, 'λmax');
    }

    // Test vector v(θ) = (cos θ, sin θ)
    const vx = Math.cos(s.theta);
    const vy = Math.sin(s.theta);
    ctx.strokeStyle = p.curve;
    ctx.fillStyle = p.curve;
    ctx.lineWidth = 2.6;
    drawArrow(ctx, cx, cy, X(vx), Y(vy), 9);

    // Handle dot at v(θ)
    ctx.beginPath();
    ctx.arc(X(vx), Y(vy), 5.5, 0, 2 * Math.PI);
    ctx.fillStyle = p.paper;
    ctx.fill();
    ctx.strokeStyle = p.curve;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Origin dot
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, 2 * Math.PI);
    ctx.fillStyle = p.ink;
    ctx.fill();

    ctx.restore();

    // Frame and ticks of upper plane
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

    // Legend (LTR)
    ctx.save();
    ctx.font = `600 ${narrow ? 11 : 12.5}px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const toolsW = 3 * 34 + 2 * 6 + 16;
    const line1 = `A = [[${fmtNum(s.a)}, ${fmtNum(s.b)}], [${fmtNum(s.b)}, ${fmtNum(s.c)}]]`;
    const line2 = `Q = ${formText}`;
    const lx = narrow ? 8 : box.x + 8;
    const ly = narrow ? 14 : box.y + 14;
    const room = narrow ? Math.max(60, view.w - toolsW - lx) : side - 16;
    if (!narrow) {
      const wText = Math.min(room, Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width));
      ctx.fillStyle = withAlpha(p.paper, 0.85);
      ctx.fillRect(lx - 4, ly - 10, wText + 8, 38);
    }
    ctx.fillStyle = p.ink;
    ctx.fillText(line1, lx, ly, room);
    ctx.fillStyle = p.curve;
    ctx.fillText(line2, lx, ly + 18, room);
    ctx.restore();

    // ---------------- lower panel: θ ↦ Q(cos θ, sin θ) on [0, 2π]
    const box2 = insetBox({ x: 0, y: splitY, w: view.w, h: view.h - splitY }, { l: narrow ? 36 : 44, r: 12, t: narrow ? 22 : 14, b: 24 });
    const yLoRaw = Math.min(es.lambdaMin, 0);
    const yHiRaw = Math.max(es.lambdaMax, 0);
    const span = Math.max(1, yHiRaw - yLoRaw);
    const pad = Math.max(0.45, span * 0.2);
    const yMin = yLoRaw - pad;
    const yMax = yHiRaw + pad;

    const plot = makePlot(
      box2,
      { min: THETA_MIN, max: THETA_MAX, ticks: [0, Math.PI / 2, Math.PI, 1.5 * Math.PI, 2 * Math.PI], format: formatPiTick },
      { min: yMin, max: yMax, format: num },
    );
    drawAxes(ctx, plot, p);

    // Zero baseline y = 0
    ctx.save();
    ctx.strokeStyle = p.ink2;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(box2.x, plot.py(0));
    ctx.lineTo(box2.x + box2.w, plot.py(0));
    ctx.stroke();

    // Horizontal lines at λ_min and λ_max
    const drawRef = (val: number, color: string, label: string, above: boolean) => {
      const sy = plot.py(val);
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(box2.x, sy);
      ctx.lineTo(box2.x + box2.w, sy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = `600 11px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'right';
      ctx.textBaseline = above ? 'bottom' : 'top';
      ctx.fillStyle = color;
      ctx.fillText(`${label} = ${num(val)}`, box2.x + box2.w - 4, above ? sy - 2 : sy + 2);
      ctx.restore();
    };
    drawRef(es.lambdaMin, p.limit, 'λmin', false);
    if (!es.scalar) drawRef(es.lambdaMax, p.curve2, 'λmax', true);
    ctx.restore();

    // Curve θ ↦ Q(cos θ, sin θ)
    drawCurve(ctx, plot, (th) => evalOnCircle(s.a, s.b, s.c, th), { color: p.curve, width: 2.3, samples: 240 });

    // Current point marker
    drawMarker(ctx, plot, s.theta, qVal, p.curve, { guides: true, radius: 5.5 });

    // Lower panel title
    ctx.save();
    ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = p.curve;
    const lab = 'θ ↦ Q(cos θ, sin θ)  on S¹';
    if (narrow) ctx.fillText(lab, box2.x, box2.y - 11, box2.w);
    else ctx.fillText(lab, box2.x + 8, box2.y + 10);
    ctx.restore();
  };

  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: 1, worldHeight: 1.24, animate: false });
  useEffect(invalidate, [s, levels]);

  const thetaFromPointer = (e: PointerEvent): number | null => {
    const pl = planeRef.current;
    if (!pl) return null;
    const x = (e.offsetX - pl.cx) / pl.ppu;
    const y = (pl.cy - e.offsetY) / pl.ppu;
    if (Math.abs(x) > PLANE_HALF + 0.1 || Math.abs(y) > PLANE_HALF + 0.1) return null;
    if (Math.hypot(x, y) < 1e-3) return null;
    return wrapTheta(Math.atan2(y, x));
  };

  const onPointerDown = (e: PointerEvent) => {
    const th = thetaFromPointer(e);
    if (th === null) return;
    dragging.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    userSet({ theta: th });
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging.current) return;
    const th = thetaFromPointer(e);
    if (th !== null) userSet({ theta: th });
  };
  const onPointerUp = () => {
    dragging.current = false;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const d = e.key === 'ArrowRight' ? 1 : -1;
    userSet({ theta: wrapTheta(s.theta + d * 0.06) });
  };

  const offered = (props.presets ?? PRESET_IDS).filter((id) => id in PRESETS);
  const activePreset = offered.find((id) => {
    const pr = PRESETS[id];
    return Math.abs(s.a - pr.a) < 1e-9 && Math.abs(s.b - pr.b) < 1e-9 && Math.abs(s.c - pr.c) < 1e-9;
  });

  const readout = (
    <>
      <span data-readout="form">
        <Q>{`Q(x, y) = ${formText}`}</Q>
      </span>
      <span data-readout="invariants">
        מינורים ועקבה: <Q>{`Δ₁ = ${num(inv.delta1)}`}</Q>, <Q>{`Δ₂ = ${num(inv.delta2)}`}</Q>, <Q>{`tr A = ${num(inv.trace)}`}</Q>
      </span>
      <span data-readout="eigs">
        ערכים עצמיים: <Q>{`λ_min = ${num(es.lambdaMin)}`}</Q>, <Q>{`λ_max = ${num(es.lambdaMax)}`}</Q>
      </span>
      <span data-readout="class">
        סיווג: <b class="q">{CLASSIFICATION_HE[cls]}</b>
      </span>
      <span data-readout="val">
        על מעגל היחידה (<Q>{`θ = ${fmtNum(r2(s.theta))}`}</Q>): <Q>{`Q(v(θ)) = ${num(qVal)}`}</Q>
      </span>
    </>
  );

  const controls = (
    <>
      {offered.length > 0 && (
        <div class="group" role="group" aria-label="מטריצות לדוגמה">
          {offered.map((id) => {
            const pr = PRESETS[id];
            return (
              <Toggle
                key={id}
                label={pr.label}
                on={activePreset === id}
                onChange={() => userSet({ a: pr.a, b: pr.b, c: pr.c, theta: pr.theta })}
              />
            );
          })}
        </div>
      )}
      <Slider label="a (איבר (1,1))" value={s.a} min={ENTRY_MIN} max={ENTRY_MAX} step={0.25} format={fmtNum} onChange={(v) => userSet({ a: rStep(v) })} />
      <Slider label="b (איבר חוץ-אלכסוני)" value={s.b} min={ENTRY_MIN} max={ENTRY_MAX} step={0.25} format={fmtNum} onChange={(v) => userSet({ b: rStep(v) })} />
      <Slider label="c (איבר (2,2))" value={s.c} min={ENTRY_MIN} max={ENTRY_MAX} step={0.25} format={fmtNum} onChange={(v) => userSet({ c: rStep(v) })} />
      <Slider
        label="זווית θ על מעגל היחידה"
        value={s.theta}
        min={THETA_MIN}
        max={6.28}
        step={0.02}
        format={(v) => `${fmtNum(r2(v))} rad`}
        onChange={(v) => userSet({ theta: wrapTheta(v) })}
      />
    </>
  );

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: קווי הגובה של התבנית הריבועית במישור, מעגל היחידה, הצירים הראשיים (הוקטורים העצמיים) והווקטור v(θ), ולמטה הגרף של Q(cos θ, sin θ) עם הקווים האופקיים של λ_min ו-λ_max. גררו על המישור כדי לסובב את v(θ); במקלדת, חצים שמאלה וימינה. ${describe()}`}
      canvasRef={canvasRef}
      aspect={1 / 1.24}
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
