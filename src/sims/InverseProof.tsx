/**
 * Lesson 7.2's live figure: the Banach contraction proof of the Inverse Function Theorem,
 * and the 1D C¹-necessity counterexample f(x) = ½x + x² sin(1/x).
 *
 * 2D presets (`quad-id`, `quad-mat`):
 *   - Upper-left panel: domain B[0, r] (solid boundary: closed ball, complete!) and Banach iterates
 *     x_{j+1} = Φ_y(x_j) = x_j + A⁻¹(y − F(x_j)) starting from x₀ = (0, 0). Dragging adjusts r.
 *   - Upper-right panel: codomain with image boundary F(∂B[0, r]), guaranteed open target ball
 *     B(0, r/(2‖A⁻¹‖_op)) (dashed boundary when L(r) ≤ ½), draggable target y = (y₁, y₂), and F(x_k).
 *   - Lower panel: log-scale residual ‖F(x_j) − y‖₂ and a-priori Banach error bound vs. step j.
 *
 * 1D counterexample preset (`counter-c1`):
 *   - Upper panel: graph of f(x) = ½x + x² sin(1/x) on [−r, r], tangent line ½x, and two distinct points
 *     0 < x_a < x_b ≤ r sharing the same value f(x_a) = f(x_b).
 *   - Lower panel: graph of f'(x) on [−r, r] oscillating between −½ and 3/2, marking f'(x_a) = −½ < 0.
 *
 * Every computation comes from src/math/inverseproof.ts. All colours come from Palette.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import {
  COUNTER_FORMULA,
  K_MAX,
  K_MIN,
  PRESETS_2D,
  PRESET_IDS,
  R_MAX,
  R_MIN,
  Y_MAX,
  Y_MIN,
  banachOrbit,
  counterContractionLowerBound,
  counterDF,
  counterF,
  findCounterPair,
  fmtNum,
  imageCircle,
  norm2,
  type PresetId,
  type Vec2,
} from '~/math/inverseproof';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo } from './core/canvas';
import { arrow, withAlpha } from './core/ink';
import { drawAxes, drawCurve, drawMarker, insetBox, makePlot } from './core/plot';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

/** Left-to-right island inside Hebrew text (U+2066 … U+2069) with non-breaking spaces. */
const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'banach-converge': `בהעתקה ${ltr('F₁ (A = I)')}: קבעו רדיוס ${ltr('r')} שבו ${ltr('L(r) ≤ 0.5')}, מקמו את ${ltr('y')} בתוך כדור היעד המובטח, והעלו את ${ltr('k')} עד ש-${ltr('‖F(x_k) − y‖₂ < 0.001')}.`,
  'matrix-ball': `בהעתקה ${ltr('F₂ (A = [[2,1],[0,1]])')}: הקטינו את ${ltr('r')} עד ש-${ltr('L(r) ≤ 0.5')}, ודאו ש-${ltr('y')} בתוך כדור היעד המובטח, והעלו את ${ltr('k')} עד ש-${ltr('‖F(x_k) − y‖₂ < 0.001')}.`,
  'counter-zoom': `בדוגמה הנגדית ${ltr('f(x) = ½x + x² sin(1/x)')}: הקטינו את הרדיוס ${ltr('r ≤ 0.1')} ובדקו ש-${ltr("f'")} עדיין מגיעה ל-${ltr('−0.5')} ושקיים זוג נקודות שונות ב-${ltr('(0, r]')} עם אותו ערך.`,
};

const PRESET_LABEL: Record<PresetId, string> = {
  'quad-id': 'F₁ (A = I)',
  'quad-mat': 'F₂ (A ≠ I)',
  'counter-c1': 'f(x) = ½x + x²sin(1/x)',
};

interface State {
  preset: PresetId;
  r: number;
  y1: number;
  y2: number;
  k: number;
}

export interface InverseProofProps {
  id: string;
  preset?: PresetId;
  presets?: PresetId[];
  r?: number;
  y1?: number;
  y2?: number;
  k?: number;
  tasks?: string[];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const fmtSig = (v: number) => {
  if (!Number.isFinite(v)) return '—';
  if (v === 0) return '0';
  if (Math.abs(v) < 1e-4) return v.toExponential(2);
  return fmtNum(Number(v.toPrecision(3)));
};

function fresh(p: InverseProofProps): State {
  const validPreset = p.preset && PRESET_IDS.includes(p.preset) ? p.preset : 'quad-id';
  return {
    preset: validPreset,
    r: r2(clamp(typeof p.r === 'number' ? p.r : 1.4, R_MIN, R_MAX)),
    y1: r2(clamp(typeof p.y1 === 'number' ? p.y1 : 0.35, Y_MIN, Y_MAX)),
    y2: r2(clamp(typeof p.y2 === 'number' ? p.y2 : 0.2, Y_MIN, Y_MAX)),
    k: Math.round(clamp(typeof p.k === 'number' ? p.k : 2, K_MIN, K_MAX)),
  };
}

const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{p.children}</bdi>
  </b>
);

interface PlaneGeom {
  cx: number;
  cy: number;
  ppu: number;
  box: { x: number; y: number; w: number; h: number };
}

export default function InverseProof(props: InverseProofProps) {
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');
  const domGeom = useRef<PlaneGeom | null>(null);
  const codGeom = useRef<PlaneGeom | null>(null);
  const dragMode = useRef<'none' | 'domain' | 'codomain'>('none');

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const is2D = s.preset !== 'counter-c1';
  const p2d = is2D ? PRESETS_2D[s.preset as 'quad-id' | 'quad-mat'] : null;
  const yVec: Vec2 = [s.y1, s.y2];
  const trace = p2d ? banachOrbit(p2d, yVec, s.r, s.k) : null;
  const L2d = p2d ? p2d.contractionFactor(s.r) : 0;
  const rhoThm = p2d ? p2d.guaranteedTargetRadius(s.r) : 0;
  const counterPair = !is2D ? findCounterPair(s.r) : null;

  /** Student-initiated state update: checks and marks guided tasks. */
  const userSet = (patch: Partial<State>) => {
    const next = { ...s, ...patch };
    setS(next);
    const id = props.id;
    if (next.preset === 'quad-id' || next.preset === 'quad-mat') {
      const pr = PRESETS_2D[next.preset];
      const L = pr.contractionFactor(next.r);
      const targetR = pr.guaranteedTargetRadius(next.r);
      const y: Vec2 = [next.y1, next.y2];
      const tr = banachOrbit(pr, y, next.r, next.k);
      const res = tr.residuals[tr.residuals.length - 1];
      const ok = L <= 0.5 + 1e-9 && norm2(y) <= targetR + 1e-9 && res < 1e-3 && tr.allInBall;
      if (has('banach-converge') && next.preset === 'quad-id' && ok) markTask(`${id}:banach-converge`);
      if (has('matrix-ball') && next.preset === 'quad-mat' && ok) markTask(`${id}:matrix-ball`);
    } else if (next.preset === 'counter-c1') {
      if (has('counter-zoom') && next.r <= 0.1 + 1e-9) markTask(`${id}:counter-zoom`);
    }
  };

  /** Text steps drive the figure without ever ticking a task. */
  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          const next = { ...prev };
          if (typeof st.preset === 'string' && PRESET_IDS.includes(st.preset as PresetId)) next.preset = st.preset as PresetId;
          if (typeof st.r === 'number') next.r = r2(clamp(st.r, R_MIN, R_MAX));
          if (typeof st.y1 === 'number') next.y1 = r2(clamp(st.y1, Y_MIN, Y_MAX));
          if (typeof st.y2 === 'number') next.y2 = r2(clamp(st.y2, Y_MIN, Y_MAX));
          if (typeof st.k === 'number') next.k = Math.round(clamp(st.k, K_MIN, K_MAX));
          return next;
        });
      }),
    [props.id],
  );

  const describe = () => {
    if (p2d && trace) {
      const res = trace.residuals[trace.residuals.length - 1];
      return `ההעתקה ${p2d.formula}. כדור סגור ברדיוס r = ${fmtNum(s.r)}, מקדם הכיווץ L(r) = ${fmtSig(L2d)}, רדיוס כדור היעד המובטח ${fmtSig(rhoThm)}. יעד y = (${fmtNum(s.y1)}, ${fmtNum(s.y2)}), צעד k = ${s.k}, שגיאת תמונה ${fmtSig(res)}.`;
    }
    if (counterPair) {
      return `הדוגמה הנגדית ${COUNTER_FORMULA} על הקטע [−${fmtNum(s.r)}, ${fmtNum(s.r)}]. הנגזרת באפס היא 0.5, אך בנקודה ${fmtSig(counterPair.xa)} הנגזרת היא −0.5, ושתי הנקודות ${fmtSig(counterPair.xa)} ו-${fmtSig(counterPair.xb)} מקבלות אותו ערך ${fmtSig(counterPair.y)}.`;
    }
    return '';
  };

  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 250);
    return () => clearTimeout(t);
  }, [s]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 440;

    if (p2d && trace) {
      const splitY = view.h * 0.62;
      const topPad = narrow ? 44 : 26;
      const midGap = narrow ? 14 : 20;
      const halfW = (view.w - midGap - 24) / 2;
      const side = Math.max(40, Math.min(halfW - 14, splitY - topPad - 28));
      const yTop = topPad + (splitY - topPad - 28 - side) / 2;
      const leftX = (view.w - (2 * side + midGap)) / 2;
      const rightX = leftX + side + midGap;

      const domSpan = 1.65;
      const codSpan = p2d.id === 'quad-id' ? 1.65 : 2.4;
      const domPpu = side / (2 * domSpan);
      const codPpu = side / (2 * codSpan);

      const dBox = { x: leftX, y: yTop, w: side, h: side };
      const cBox = { x: rightX, y: yTop, w: side, h: side };
      const dCx = dBox.x + side / 2;
      const dCy = dBox.y + side / 2;
      const cCx = cBox.x + side / 2;
      const cCy = cBox.y + side / 2;
      domGeom.current = { cx: dCx, cy: dCy, ppu: domPpu, box: dBox };
      codGeom.current = { cx: cCx, cy: cCy, ppu: codPpu, box: cBox };

      const dX = (x: number) => dCx + x * domPpu;
      const dY = (y: number) => dCy - y * domPpu;
      const cX = (x: number) => cCx + x * codPpu;
      const cY = (y: number) => cCy - y * codPpu;

      const drawPlaneFrame = (box: { x: number; y: number; w: number; h: number }, cx: number, cy: number, ppu: number, title: string, ticks: number[]) => {
        ctx.save();
        ctx.strokeStyle = p.rule;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(box.x, cy);
        ctx.lineTo(box.x + box.w, cy);
        ctx.moveTo(cx, box.y);
        ctx.lineTo(cx, box.y + box.h);
        ctx.stroke();
        ctx.strokeRect(box.x, box.y, box.w, box.h);
        ctx.fillStyle = p.ink2;
        ctx.font = `10px ${p.fontUi}`;
        ctx.direction = 'ltr';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        for (const v of ticks) ctx.fillText(String(v), cx + v * ppu, box.y + box.h + 3);
        ctx.font = `600 ${narrow ? 10 : 11}px ${p.fontUi}`;
        ctx.fillStyle = p.ink;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(title, box.x, box.y - 4, box.w);
        ctx.restore();
      };

      // ---- Upper-left: Domain B[0, r] and Banach iterates ----
      ctx.save();
      ctx.beginPath();
      ctx.rect(dBox.x, dBox.y, dBox.w, dBox.h);
      ctx.clip();
      // Closed ball B[0, r]
      ctx.fillStyle = p.deltaBand;
      ctx.beginPath();
      ctx.arc(dCx, dCy, s.r * domPpu, 0, 2 * Math.PI);
      ctx.fill();
      ctx.strokeStyle = L2d <= 0.5 + 1e-9 ? p.delta : p.pointOut;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Banach orbit polyline & arrows
      const pts = trace.points;
      if (pts.length > 1) {
        ctx.strokeStyle = p.curve;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(dX(pts[0][0]), dY(pts[0][1]));
        for (let j = 1; j < pts.length; j++) ctx.lineTo(dX(pts[j][0]), dY(pts[j][1]));
        ctx.stroke();
        for (let j = 0; j < Math.min(pts.length - 1, 4); j++) {
          const x1 = dX(pts[j][0]);
          const y1 = dY(pts[j][1]);
          const x2 = dX(pts[j + 1][0]);
          const y2 = dY(pts[j + 1][1]);
          if (Math.hypot(x2 - x1, y2 - y1) > 10) arrow(ctx, x1, y1, x2, y2, { color: p.curve, width: 1.6, head: 7 });
        }
      }
      // Intermediate dots
      for (let j = 0; j < pts.length; j++) {
        const px = dX(pts[j][0]);
        const py = dY(pts[j][1]);
        const isLast = j === pts.length - 1;
        const inBall = norm2(pts[j]) <= s.r + 1e-9;
        ctx.beginPath();
        ctx.arc(px, py, isLast ? 5 : 2.6, 0, 2 * Math.PI);
        if (j === 0 && !isLast) {
          ctx.fillStyle = p.paper;
          ctx.fill();
          ctx.strokeStyle = p.ink;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        } else {
          ctx.fillStyle = isLast ? (inBall ? p.pointIn : p.pointOut) : p.curve;
          ctx.fill();
          if (isLast) {
            ctx.strokeStyle = p.paper;
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
        }
      }
      ctx.restore();
      drawPlaneFrame(dBox, dCx, dCy, domPpu, `B[0, r],  L(r) = ${fmtSig(L2d)}`, [-1, 0, 1]);

      // ---- Upper-right: Codomain F(B[0, r]), guaranteed ball B(0, ρ), target y, F(x_k) ----
      ctx.save();
      ctx.beginPath();
      ctx.rect(cBox.x, cBox.y, cBox.w, cBox.h);
      ctx.clip();

      // Image of B[0, r]
      const imgPts = imageCircle(p2d, s.r, 128);
      ctx.beginPath();
      imgPts.forEach(([x, y], idx) => (idx ? ctx.lineTo(cX(x), cY(y)) : ctx.moveTo(cX(x), cY(y))));
      ctx.closePath();
      ctx.fillStyle = withAlpha(p.curve2, 0.14);
      ctx.fill();
      ctx.strokeStyle = p.curve2;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Guaranteed open target ball B(0, r / (2 ‖A⁻¹‖))
      const contractive = L2d <= 0.5 + 1e-9;
      ctx.beginPath();
      ctx.arc(cCx, cCy, rhoThm * codPpu, 0, 2 * Math.PI);
      ctx.fillStyle = contractive ? p.epsBand : withAlpha(p.ink3, 0.08);
      ctx.fill();
      ctx.strokeStyle = contractive ? p.eps : p.ink3;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Current image F(x_k) and residual segment to y
      const xk = pts[pts.length - 1];
      const fxk = p2d.F(xk);
      ctx.strokeStyle = p.ink2;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(cX(fxk[0]), cY(fxk[1]));
      ctx.lineTo(cX(yVec[0]), cY(yVec[1]));
      ctx.stroke();
      ctx.setLineDash([]);

      // F(x_k) dot
      ctx.beginPath();
      ctx.arc(cX(fxk[0]), cY(fxk[1]), 4.2, 0, 2 * Math.PI);
      ctx.fillStyle = p.pointIn;
      ctx.fill();
      ctx.strokeStyle = p.paper;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Target y dot (draggable)
      const yInTarget = contractive && norm2(yVec) <= rhoThm + 1e-9;
      ctx.beginPath();
      ctx.arc(cX(yVec[0]), cY(yVec[1]), 6, 0, 2 * Math.PI);
      ctx.fillStyle = yInTarget ? p.limit : p.pointOut;
      ctx.fill();
      ctx.strokeStyle = p.paper;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.restore();
      const codTicks = p2d.id === 'quad-id' ? [-1, 0, 1] : [-2, -1, 0, 1, 2];
      drawPlaneFrame(cBox, cCx, cCy, codPpu, `F(B[0, r]),  ρ = ${fmtSig(rhoThm)}`, codTicks);

      // ---- Lower panel: log-scale convergence plot of ‖F(x_j) − y‖₂ ----
      const fullTrace = banachOrbit(p2d, yVec, s.r, K_MAX);
      const box2 = insetBox({ x: 0, y: splitY, w: view.w, h: view.h - splitY }, { l: narrow ? 42 : 52, r: 14, t: 18, b: 24 });
      const plot = makePlot(
        box2,
        { min: 0, max: K_MAX, ticks: [0, 2, 4, 6, 8, 10, 12], format: (v) => String(Math.round(v)) },
        { min: 1e-6, max: 2, scale: 'log', ticks: [1e-6, 1e-4, 1e-2, 1] },
      );
      drawAxes(ctx, plot, p);

      // A-priori Banach error curve when L < 1
      if (L2d < 1) {
        const step1 = fullTrace.stepSizes[0] ?? 0;
        if (step1 > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(box2.x, box2.y, box2.w, box2.h);
          ctx.clip();
          ctx.strokeStyle = p.eps;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          for (let j = 0; j <= K_MAX; j++) {
            const bnd = Math.max(1e-7, (L2d ** j / (1 - L2d)) * step1);
            const sx = plot.px(j);
            const sy = plot.py(bnd);
            if (j === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          }
          ctx.stroke();
          ctx.restore();
        }
      }

      // Residual curve ‖F(x_j) − y‖₂
      ctx.save();
      ctx.beginPath();
      ctx.rect(box2.x, box2.y, box2.w, box2.h);
      ctx.clip();
      ctx.strokeStyle = p.curve;
      ctx.lineWidth = 2;
      ctx.beginPath();
      fullTrace.residuals.forEach((res, j) => {
        const sx = plot.px(j);
        const sy = plot.py(Math.max(1e-7, res));
        if (j === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
      fullTrace.residuals.forEach((res, j) => {
        ctx.beginPath();
        ctx.arc(plot.px(j), plot.py(Math.max(1e-7, res)), j === s.k ? 5.2 : 2.6, 0, 2 * Math.PI);
        ctx.fillStyle = j === s.k ? p.limit : p.curve;
        ctx.fill();
      });
      ctx.restore();

      // Label inside lower panel
      ctx.save();
      ctx.font = `600 ${narrow ? 10 : 11}px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = p.curve;
      ctx.fillText('‖F(x_j) − y‖₂ (log)   —   j = 0…12', box2.x + 2, box2.y - 3, box2.w);
      ctx.restore();
    } else if (counterPair) {
      domGeom.current = null;
      codGeom.current = null;
      const splitY = view.h * 0.54;
      const r = s.r;
      const topPad = narrow ? 44 : 20;

      // ---- Upper panel: f(x) = ½x + x² sin(1/x) on [−r, r] ----
      const yMax = Math.max(0.03, 0.55 * r + r * r);
      const box1 = insetBox({ x: 0, y: 0, w: view.w, h: splitY }, { l: narrow ? 44 : 52, r: 14, t: topPad, b: 22 });
      const plot1 = makePlot(
        box1,
        { min: -r, max: r, ticks: [-r, 0, r], format: fmtSig },
        { min: -yMax, max: yMax, ticks: [-yMax, 0, yMax], format: fmtSig },
      );
      drawAxes(ctx, plot1, p);
      // Tangent line y = 0.5 x
      drawCurve(ctx, plot1, (x) => 0.5 * x, { color: p.ink3, width: 1.4, dash: [5, 4], samples: 60 });
      // Function f(x)
      drawCurve(ctx, plot1, counterF, { color: p.curve, width: 2, samples: 650 });

      // Horizontal colliding line y = f(xa) = f(xb)
      ctx.save();
      ctx.strokeStyle = p.pointOut;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(box1.x, plot1.py(counterPair.y));
      ctx.lineTo(box1.x + box1.w, plot1.py(counterPair.y));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      drawMarker(ctx, plot1, counterPair.xa, counterPair.y, p.pointOut, { guides: false, radius: 5.5 });
      drawMarker(ctx, plot1, counterPair.xb, counterPair.y, p.pointOut, { guides: false, radius: 5.5 });

      ctx.save();
      ctx.font = `600 ${narrow ? 10 : 12}px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = p.curve;
      ctx.fillText(`f(x) = ½x + x² sin(1/x)  on [−${fmtNum(r)}, ${fmtNum(r)}]`, box1.x, box1.y - 4, box1.w);
      ctx.restore();

      // ---- Lower panel: f'(x) = ½ + 2x sin(1/x) − cos(1/x) ----
      const box2 = insetBox({ x: 0, y: splitY, w: view.w, h: view.h - splitY }, { l: narrow ? 44 : 52, r: 14, t: 22, b: 24 });
      const plot2 = makePlot(
        box2,
        { min: -r, max: r, ticks: [-r, 0, r], format: fmtSig },
        { min: -1.0, max: 2.0, ticks: [-0.5, 0, 0.5, 1.5], format: fmtNum },
      );
      drawAxes(ctx, plot2, p);
      // Zero line and f'(0) = 0.5 line
      ctx.save();
      ctx.strokeStyle = p.ink2;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(box2.x, plot2.py(0));
      ctx.lineTo(box2.x + box2.w, plot2.py(0));
      ctx.stroke();
      ctx.strokeStyle = p.limit;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(box2.x, plot2.py(0.5));
      ctx.lineTo(box2.x + box2.w, plot2.py(0.5));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      drawCurve(ctx, plot2, (x) => (Math.abs(x) < 1e-6 ? NaN : counterDF(x)), { color: p.curve2, width: 1.8, samples: 700 });
      drawMarker(ctx, plot2, 0, 0.5, p.limit, { guides: false, radius: 4.5 });
      drawMarker(ctx, plot2, counterPair.negDerivX, counterPair.negDerivVal, p.pointOut, { guides: true, radius: 5.5 });

      ctx.save();
      ctx.font = `600 ${narrow ? 10 : 12}px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = p.curve2;
      ctx.fillText("f'(x) = ½ + 2x sin(1/x) − cos(1/x),   f'(x_a) = −0.5 < 0", box2.x, box2.y - 4, box2.w);
      ctx.restore();
    }
  };

  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: 1, worldHeight: 1.15, animate: false });
  useEffect(invalidate, [s]);

  const hitBox = (g: PlaneGeom | null, sx: number, sy: number) =>
    g !== null && sx >= g.box.x && sx <= g.box.x + g.box.w && sy >= g.box.y && sy <= g.box.y + g.box.h;

  const applyPointer = (mode: 'domain' | 'codomain', sx: number, sy: number) => {
    if (mode === 'domain' && domGeom.current) {
      const g = domGeom.current;
      const wx = (sx - g.cx) / g.ppu;
      const wy = (g.cy - sy) / g.ppu;
      userSet({ r: r2(clamp(Math.hypot(wx, wy), R_MIN, R_MAX)) });
    } else if (mode === 'codomain' && codGeom.current) {
      const g = codGeom.current;
      const wx = (sx - g.cx) / g.ppu;
      const wy = (g.cy - sy) / g.ppu;
      userSet({ y1: r2(clamp(wx, Y_MIN, Y_MAX)), y2: r2(clamp(wy, Y_MIN, Y_MAX)) });
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    if (!is2D) return;
    if (hitBox(codGeom.current, e.offsetX, e.offsetY)) {
      dragMode.current = 'codomain';
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      applyPointer('codomain', e.offsetX, e.offsetY);
    } else if (hitBox(domGeom.current, e.offsetX, e.offsetY)) {
      dragMode.current = 'domain';
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      applyPointer('domain', e.offsetX, e.offsetY);
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    if (dragMode.current === 'none') return;
    applyPointer(dragMode.current, e.offsetX, e.offsetY);
  };

  const onPointerUp = () => {
    dragMode.current = 'none';
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const d = e.key === 'ArrowRight' ? 1 : -1;
      if (is2D) userSet({ k: clamp(s.k + d, K_MIN, K_MAX) });
      else userSet({ r: r2(clamp(s.r + d * 0.05, R_MIN, R_MAX)) });
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const d = e.key === 'ArrowUp' ? 1 : -1;
      userSet({ r: r2(clamp(s.r + d * 0.05, R_MIN, R_MAX)) });
    }
  };

  const offered = (props.presets ?? PRESET_IDS).filter((id) => PRESET_IDS.includes(id));

  const readout = (
    <>
      <span data-readout="preset">
        <Q>{p2d ? p2d.formula : COUNTER_FORMULA}</Q>
      </span>
      {p2d && trace ? (
        <>
          <span data-readout="contraction">
            רדיוס <Q>{`r = ${fmtNum(s.r)}`}</Q>, מקדם כיווץ <Q>{`L(r) = ${fmtSig(L2d)}`}</Q>{' '}
            ({L2d <= 0.5 + 1e-9 ? '≤ 0.5, מכווצת!' : '> 0.5, הקטינו r'}), <Q>{`‖A⁻¹‖ = ${fmtSig(p2d.normAinv)}`}</Q>, כדור יעד מובטח{' '}
            <Q>{`ρ = ${fmtSig(rhoThm)}`}</Q>
          </span>
          <span data-readout="iterate">
            יעד <Q>{`y = (${fmtNum(s.y1)}, ${fmtNum(s.y2)})`}</Q>, צעד <Q>{`k = ${s.k}`}</Q>,{' '}
            <Q>{`x_k = (${fmtSig(trace.points[trace.points.length - 1][0])}, ${fmtSig(trace.points[trace.points.length - 1][1])})`}</Q>, שגיאה{' '}
            <Q>{`‖F(x_k) − y‖₂ = ${fmtSig(trace.residuals[trace.residuals.length - 1])}`}</Q>
          </span>
        </>
      ) : (
        counterPair && (
          <span data-readout="counter">
            על <Q>{`[−${fmtNum(s.r)}, ${fmtNum(s.r)}]`}</Q>: <Q>{"f'(0) = 0.5"}</Q>, אך ב-<Q>{`x_a = ${fmtSig(counterPair.xa)}`}</Q> מתקיים{' '}
            <Q>{"f'(x_a) = −0.5"}</Q> (ולכן <Q>{`L(r) ≥ ${fmtNum(r3(counterContractionLowerBound(s.r)))}`}</Q>), ו-<Q>{`f(${fmtSig(counterPair.xa)}) = f(${fmtSig(counterPair.xb)}) = ${fmtSig(counterPair.y)}`}</Q>
          </span>
        )
      )}
    </>
  );

  const controls = (
    <>
      {offered.length > 1 && (
        <div class="group" role="group" aria-label="בחירת דוגמה">
          {offered.map((id) => (
            <Toggle key={id} label={<bdi dir="ltr">{PRESET_LABEL[id]}</bdi>} on={s.preset === id} onChange={() => userSet({ preset: id })} />
          ))}
        </div>
      )}
      <Slider label="רדיוס הכדור הסגור r" value={s.r} min={R_MIN} max={R_MAX} step={0.01} format={(v) => fmtNum(r2(v))} onChange={(v) => userSet({ r: r2(v) })} />
      {is2D && (
        <>
          <Slider label="יעד y₁" value={s.y1} min={Y_MIN} max={Y_MAX} step={0.01} format={(v) => fmtNum(r2(v))} onChange={(v) => userSet({ y1: r2(v) })} />
          <Slider label="יעד y₂" value={s.y2} min={Y_MIN} max={Y_MAX} step={0.01} format={(v) => fmtNum(r2(v))} onChange={(v) => userSet({ y2: r2(v) })} />
          <Slider label="צעד איטרציית בנך k" value={s.k} min={K_MIN} max={K_MAX} step={1} format={(v) => String(Math.round(v))} onChange={(v) => userSet({ k: Math.round(v) })} />
        </>
      )}
    </>
  );

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: המחשת הוכחת משפט הפונקציה ההפוכה בעזרת איטרציות בנך על הכדור הסגור B[0, r], והדוגמה הנגדית לנחיצות C¹. גררו בלוח הימני כדי להזיז את y ובשמאלי כדי לשנות את r; במקלדת, חצים לשליטה ב-r וב-k. ${describe()}`}
      canvasRef={canvasRef}
      aspect={1 / 1.15}
      live={live}
      tasks={tasks}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      cursor={is2D ? 'crosshair' : 'default'}
      onReset={() => {
        setS(fresh(props));
        setLive('האיור אופס.');
      }}
      readout={readout}
      controls={controls}
    />
  );
}
