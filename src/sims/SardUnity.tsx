/**
 * Lesson 9.7's live figure ("משפט סארד וחלוקת יחידה") supporting two modes:
 *
 * - mode = 'sard' (fig-9-7a): Side-by-side domain (x, y) and image (u, v) = f(x, y) panels
 *   for three 2D maps ('fold', 'cusp', 'quad'). Visualizes the critical set C_f (det J_f = 0),
 *   a small square S of side s around a critical or regular point a, the mapped image f(S),
 *   and the thin Sard slab around f(a) + Df(a)(ℝ²), with live readout of s², v(f(S)), and v(f(S))/s².
 *
 * - mode = 'pou' (fig-9-7b): Smooth bump function φ(t) = e^{−1/t} (t > 0), raw overlapping
 *   box bumps ψ_k (whose sum s(x) ≠ 1), and normalized partition of unity η_k = ψ_k / s
 *   (whose sum ∑ η_k ≡ 1 on [0, 4]) with a draggable probe x₀.
 *
 * All mathematics comes from src/math/sard-unity.ts. Static canvas (animate: false),
 * theme colours from readPalette, no English words in UI or canvas, and text <Step> updates
 * never call markTask.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import {
  POU_INTERVALS,
  SARD_PRESETS,
  analyzeSquare,
  centeredSquare,
  cornerBump,
  fmtNum,
  imagePolygonOfRect,
  partitionOfUnityValues,
  phi,
  phiDeriv1,
  rawCoverBump,
  rawCoverSum,
  type SardPresetId,
} from '~/math/sard-unity';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo, type Palette } from './core/canvas';
import { withAlpha } from './core/ink';
import { drawAxes, drawCurve, insetBox, makePlot, type Box, type Plot } from './core/plot';
import { scripted } from './core/scripted';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

export type Mode = 'sard' | 'pou';
export type PouPresetId = 'phi' | 'bumps' | 'pou';

const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'shrink-fold': `בהעתקת הקיפול ${ltr('(x², y)')} בנקודה הקריטית: הקטינו את ${ltr('s ≤ 0.15')} וראו שיחס השטחים ${ltr('v(f(S)) / s²')} קטן לאפס.`,
  'compare-regular': `עברו לנקודה רגולרית ובדקו שיחס השטחים נשאר קרוב ל-${ltr('|det J_f(a)| > 0')}.`,
  'try-cusp': `עברו להעתקת החוד ${ltr('(x³ − xy, y)')} וצפו בעקום הערכים הקריטיים ${ltr('4v³ = 27u²')} (ממידה אפס).`,
  'compare-corner': `בתצוגת ${ltr('φ(t)')}: הפעילו את ההשוואה עם ${ltr('max(0, 1 − t²)')} וראו את הפינה החדה לעומת ההדבקה החלקה ב-${ltr('t = 0')}.`,
  'verify-pou': `עברו לחלוקת יחידה והזיזו את נקודת הדגימה ${ltr('x₀')} לתחום החפיפה (${ltr('0.6 ≤ x₀ ≤ 3.4')}) כדי לבדוק ש-${ltr('∑ η_k(x₀) = 1')}.`,
};

const POU_LABELS: Record<PouPresetId, string> = {
  phi: 'φ(t) ונגזרתה',
  bumps: 'בליטות גולמיות ψ_k',
  pou: 'חלוקת יחידה η_k',
};

const S_MIN = 0.05;
const S_MAX = 0.6;
const X0_MIN = 0;
const X0_MAX = 4;

interface State {
  sardPreset: SardPresetId;
  s: number;
  atCritical: boolean;
  pouPreset: PouPresetId;
  showCorner: boolean;
  x0: number;
}

export interface SardUnityProps {
  id: string;
  mode: Mode;
  preset?: SardPresetId;
  presets?: SardPresetId[];
  s?: number;
  atCritical?: boolean;
  pouPreset?: PouPresetId;
  pouPresets?: PouPresetId[];
  showCorner?: boolean;
  x0?: number;
  tasks?: string[];
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{scripted(p.children)}</bdi>
  </b>
);

function fresh(p: SardUnityProps): State {
  const sardPreset: SardPresetId = p.preset && p.preset in SARD_PRESETS ? p.preset : 'fold';
  const pouPreset: PouPresetId =
    p.pouPreset === 'phi' || p.pouPreset === 'bumps' || p.pouPreset === 'pou' ? p.pouPreset : 'phi';
  return {
    sardPreset,
    s: clamp(typeof p.s === 'number' ? p.s : 0.4, S_MIN, S_MAX),
    atCritical: typeof p.atCritical === 'boolean' ? p.atCritical : true,
    pouPreset,
    showCorner: Boolean(p.showCorner),
    x0: clamp(typeof p.x0 === 'number' ? p.x0 : 0.25, X0_MIN, X0_MAX),
  };
}

function drawPanelTitle(ctx: CanvasRenderingContext2D, box: Box, text: string, p: Palette, narrow: boolean, avoidTools = false) {
  ctx.save();
  ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = p.ink;
  const inset = avoidTools ? 76 : 0;
  ctx.fillText(text, box.x + box.w - inset, box.y - 5, Math.max(40, box.w - inset));
  ctx.restore();
}

function drawZeroLines(ctx: CanvasRenderingContext2D, plot: Plot, p: Palette) {
  ctx.save();
  ctx.strokeStyle = withAlpha(p.ink3, 0.55);
  ctx.lineWidth = 1;
  if (plot.x.min < 0 && plot.x.max > 0) {
    const sx = plot.px(0);
    ctx.beginPath();
    ctx.moveTo(sx, plot.box.y);
    ctx.lineTo(sx, plot.box.y + plot.box.h);
    ctx.stroke();
  }
  if (plot.y.min < 0 && plot.y.max > 0) {
    const sy = plot.py(0);
    ctx.beginPath();
    ctx.moveTo(plot.box.x, sy);
    ctx.lineTo(plot.box.x + plot.box.w, sy);
    ctx.stroke();
  }
  ctx.restore();
}

export default function SardUnity(props: SardUnityProps) {
  const [st, setSt] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');
  const draggingRef = useRef(false);
  const pouPlotRef = useRef<Plot | null>(null);

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const pr = SARD_PRESETS[st.sardPreset];
  const anchor = st.atCritical ? pr.critAnchor : pr.regAnchor;
  const geom = analyzeSquare(st.sardPreset, anchor, st.s, true);
  const pouVals = partitionOfUnityValues(st.x0);
  const rawVals = POU_INTERVALS.map((_, k) => rawCoverBump(k, st.x0));
  const rawSumAtX0 = rawCoverSum(st.x0);

  /** Student-driven state updates only: checks and ticks guided tasks. Steps never call this. */
  const userSet = (patch: Partial<State>) => {
    const next: State = {
      sardPreset: patch.sardPreset && patch.sardPreset in SARD_PRESETS ? patch.sardPreset : st.sardPreset,
      s: clamp(patch.s ?? st.s, S_MIN, S_MAX),
      atCritical: patch.atCritical ?? st.atCritical,
      pouPreset: patch.pouPreset ?? st.pouPreset,
      showCorner: patch.showCorner ?? st.showCorner,
      x0: clamp(patch.x0 ?? st.x0, X0_MIN, X0_MAX),
    };
    setSt(next);

    const id = props.id;
    if (props.mode === 'sard') {
      if (has('shrink-fold') && next.sardPreset === 'fold' && next.atCritical && next.s <= 0.15 + 1e-9) {
        markTask(`${id}:shrink-fold`);
      }
      if (has('compare-regular') && !next.atCritical) {
        markTask(`${id}:compare-regular`);
      }
      if (has('try-cusp') && next.sardPreset === 'cusp') {
        markTask(`${id}:try-cusp`);
      }
    } else {
      if (has('compare-corner') && next.pouPreset === 'phi' && next.showCorner) {
        markTask(`${id}:compare-corner`);
      }
      if (has('verify-pou') && next.pouPreset === 'pou' && next.x0 >= 0.6 && next.x0 <= 3.4) {
        markTask(`${id}:verify-pou`);
      }
    }
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (step) => {
        setSt((prev) => ({
          sardPreset:
            typeof step.preset === 'string' && step.preset in SARD_PRESETS ? (step.preset as SardPresetId) : prev.sardPreset,
          s: typeof step.s === 'number' ? clamp(step.s, S_MIN, S_MAX) : prev.s,
          atCritical: typeof step.atCritical === 'boolean' ? step.atCritical : prev.atCritical,
          pouPreset:
            step.pouPreset === 'phi' || step.pouPreset === 'bumps' || step.pouPreset === 'pou'
              ? (step.pouPreset as PouPresetId)
              : prev.pouPreset,
          showCorner: typeof step.showCorner === 'boolean' ? step.showCorner : prev.showCorner,
          x0: typeof step.x0 === 'number' ? clamp(step.x0, X0_MIN, X0_MAX) : prev.x0,
        }));
      }),
    [props.id],
  );

  const describe = () => {
    if (props.mode === 'sard') {
      const kind = st.atCritical ? 'נקודה קריטית' : 'נקודה רגולרית';
      return `ההעתקה ${pr.formula}, ריבוע בצלע s = ${fmtNum(st.s, 2)} סביב ${kind}. שטח הריבוע ${fmtNum(geom.domainArea, 4)}, שטח התמונה ${fmtNum(geom.imageArea, 4)}, יחס השטחים ${fmtNum(geom.areaRatio, 4)}.`;
    }
    if (st.pouPreset === 'phi') {
      return `גרף פונקציית המעבר החלקה φ(t) = e^(−1/t) ונגזרתה הראשונה${st.showCorner ? ', בהשוואה לפונקציה max(0, 1 − t²) בעלת פינות' : ''}.`;
    }
    if (st.pouPreset === 'bumps') {
      return `ארבע בליטות גולמיות על הקטעים המכסים את [0, 4]. בנקודה x₀ = ${fmtNum(st.x0, 2)} סכומן s(x₀) = ${fmtNum(rawSumAtX0, 3)}.`;
    }
    return `חלוקת יחידה חלקה על [0, 4]. בנקודה x₀ = ${fmtNum(st.x0, 2)} סכום הערכים ∑ η_k(x₀) = 1.`;
  };

  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 250);
    return () => clearTimeout(t);
  }, [st]);

  const drawSard = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 460;
    const leftPad = narrow ? 32 : 38;
    const rightPad = 12;
    const topMargin = 24;
    const botMargin = 24;
    const gap = narrow ? 10 : 18;
    const halfW = (view.w - gap) / 2;

    const domBox = insetBox({ x: 0, y: 0, w: halfW, h: view.h }, { l: leftPad, r: rightPad, t: topMargin, b: botMargin });
    const imgBox = insetBox(
      { x: halfW + gap, y: 0, w: halfW, h: view.h },
      { l: leftPad, r: rightPad, t: topMargin, b: botMargin },
    );

    const domPlot = makePlot(domBox, { min: pr.domX[0], max: pr.domX[1] }, { min: pr.domY[0], max: pr.domY[1] });
    const imgPlot = makePlot(imgBox, { min: pr.imgU[0], max: pr.imgU[1] }, { min: pr.imgV[0], max: pr.imgV[1] });

    // Panel backgrounds
    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(domBox.x, domBox.y, domBox.w, domBox.h);
    ctx.fillRect(imgBox.x, imgBox.y, imgBox.w, imgBox.h);
    ctx.restore();

    drawAxes(ctx, domPlot, p);
    drawAxes(ctx, imgPlot, p);
    drawZeroLines(ctx, domPlot, p);
    drawZeroLines(ctx, imgPlot, p);

    // ---- LEFT PANEL: DOMAIN (x, y) ----
    ctx.save();
    ctx.beginPath();
    ctx.rect(domBox.x, domBox.y, domBox.w, domBox.h);
    ctx.clip();

    // Critical set C_f
    ctx.strokeStyle = p.eps;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    const Ncurve = 140;
    const [t0, t1] = pr.critParamRange;
    for (let i = 0; i <= Ncurve; i++) {
      const t = t0 + ((t1 - t0) * i) / Ncurve;
      const [cx, cy] = pr.critCurve(t);
      const sx = domPlot.px(cx);
      const sy = domPlot.py(cy);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();

    // Small square S centered at anchor
    const sq = centeredSquare(anchor, st.s);
    const sx1 = domPlot.px(sq.xMin);
    const sx2 = domPlot.px(sq.xMax);
    const sy1 = domPlot.py(sq.yMax);
    const sy2 = domPlot.py(sq.yMin);
    ctx.fillStyle = withAlpha(p.delta, 0.22);
    ctx.fillRect(sx1, sy1, sx2 - sx1, sy2 - sy1);
    ctx.strokeStyle = p.delta;
    ctx.lineWidth = 2;
    ctx.strokeRect(sx1, sy1, sx2 - sx1, sy2 - sy1);

    // Anchor dot a
    ctx.fillStyle = st.atCritical ? p.eps : p.limit;
    ctx.strokeStyle = p.paper;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(domPlot.px(anchor[0]), domPlot.py(anchor[1]), 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    drawPanelTitle(ctx, domBox, 'תחום (x, y) והקבוצה הקריטית', p, narrow, false);

    // ---- RIGHT PANEL: IMAGE (u, v) = f(x, y) ----
    ctx.save();
    ctx.beginPath();
    ctx.rect(imgBox.x, imgBox.y, imgBox.w, imgBox.h);
    ctx.clip();

    // Thin Sard slab around f(a) + Df(a)(ℝ²) when at critical point
    if (st.atCritical) {
      const [ou, ov] = geom.origin;
      const [tu, tv] = geom.tangent;
      const [nu, nv] = geom.normal;
      const padT = Math.max(0.18, st.s * 0.35);
      const aMin = geom.tMin - padT;
      const aMax = geom.tMax + padT;
      const hw = Math.max(geom.actualHalfWidth, Math.min(geom.sardHalfWidth, 0.45));

      // Shaded thin slab
      const c1: [number, number] = [ou + aMin * tu - hw * nu, ov + aMin * tv - hw * nv];
      const c2: [number, number] = [ou + aMax * tu - hw * nu, ov + aMax * tv - hw * nv];
      const c3: [number, number] = [ou + aMax * tu + hw * nu, ov + aMax * tv + hw * nv];
      const c4: [number, number] = [ou + aMin * tu + hw * nu, ov + aMin * tv + hw * nv];

      ctx.fillStyle = withAlpha(p.eps, 0.12);
      ctx.beginPath();
      ctx.moveTo(imgPlot.px(c1[0]), imgPlot.py(c1[1]));
      ctx.lineTo(imgPlot.px(c2[0]), imgPlot.py(c2[1]));
      ctx.lineTo(imgPlot.px(c3[0]), imgPlot.py(c3[1]));
      ctx.lineTo(imgPlot.px(c4[0]), imgPlot.py(c4[1]));
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = withAlpha(p.eps, 0.65);
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(imgPlot.px(c1[0]), imgPlot.py(c1[1]));
      ctx.lineTo(imgPlot.px(c2[0]), imgPlot.py(c2[1]));
      ctx.moveTo(imgPlot.px(c4[0]), imgPlot.py(c4[1]));
      ctx.lineTo(imgPlot.px(c3[0]), imgPlot.py(c3[1]));
      ctx.stroke();
      ctx.setLineDash([]);

      // Tangent affine line f(a) + Df(a)(ℝ²)
      const l1: [number, number] = [ou + (aMin - 0.15) * tu, ov + (aMin - 0.15) * tv];
      const l2: [number, number] = [ou + (aMax + 0.15) * tu, ov + (aMax + 0.15) * tv];
      ctx.strokeStyle = withAlpha(p.limit, 0.8);
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(imgPlot.px(l1[0]), imgPlot.py(l1[1]));
      ctx.lineTo(imgPlot.px(l2[0]), imgPlot.py(l2[1]));
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Critical value curve f(C_f)
    ctx.strokeStyle = p.eps;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i <= Ncurve; i++) {
      const t = t0 + ((t1 - t0) * i) / Ncurve;
      const [cx, cy] = pr.critCurve(t);
      const [fu, fv] = pr.f(cx, cy);
      const sx = imgPlot.px(fu);
      const sy = imgPlot.py(fv);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();

    // Image polygon f(S)
    const poly = imagePolygonOfRect(st.sardPreset, sq, 44);
    ctx.fillStyle = withAlpha(p.curve, 0.32);
    ctx.strokeStyle = p.curve;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i < poly.length; i++) {
      const sx = imgPlot.px(poly[i][0]);
      const sy = imgPlot.py(poly[i][1]);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Mapped anchor f(a)
    ctx.fillStyle = st.atCritical ? p.eps : p.limit;
    ctx.strokeStyle = p.paper;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(imgPlot.px(geom.origin[0]), imgPlot.py(geom.origin[1]), 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    drawPanelTitle(ctx, imgBox, 'טווח (u, v) = f(x, y) והפרוסה הדקה', p, narrow, true);
  };

  const drawPou = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 460;
    const leftPad = narrow ? 36 : 44;
    const rightPad = narrow ? 14 : 18;
    const topMargin = 26;
    const botMargin = st.pouPreset === 'phi' ? 28 : 42;

    const box = insetBox({ x: 0, y: 0, w: view.w, h: view.h }, { l: leftPad, r: rightPad, t: topMargin, b: botMargin });

    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.restore();

    if (st.pouPreset === 'phi') {
      const plot = makePlot(box, { min: -1.4, max: 2.2 }, { min: -0.15, max: 1.25 });
      pouPlotRef.current = null;
      drawAxes(ctx, plot, p);
      drawZeroLines(ctx, plot, p);

      // φ(t)
      drawCurve(ctx, plot, phi, { color: p.curve, width: 2.6, samples: 280 });
      // φ'(t)
      drawCurve(ctx, plot, phiDeriv1, { color: p.delta, width: 2.0, dash: [6, 4], samples: 280 });

      // Optional comparison with cornerBump max(0, 1 − t²)
      if (st.showCorner) {
        drawCurve(ctx, plot, cornerBump, { color: p.eps, width: 2.1, dash: [3, 3], samples: 260 });
        // Mark sharp corners at t = ±1
        ctx.save();
        ctx.fillStyle = p.paper;
        ctx.strokeStyle = p.eps;
        ctx.lineWidth = 2.2;
        for (const cx of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(plot.px(cx), plot.py(0), 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      // Mark smooth gluing point t = 0
      ctx.save();
      ctx.fillStyle = p.limit;
      ctx.strokeStyle = p.paper;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(plot.px(0), plot.py(0), 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Direct curve labels (LTR math)
      ctx.font = `600 ${narrow ? 10 : 11}px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = p.curve;
      ctx.fillText('φ(t)', plot.px(1.55), plot.py(phi(1.55)) - 6);
      ctx.fillStyle = p.delta;
      ctx.fillText("φ'(t)", plot.px(0.52), plot.py(phiDeriv1(0.52)) - 6);
      if (st.showCorner) {
        ctx.fillStyle = p.eps;
        ctx.fillText('max(0, 1 − t²)', plot.px(-0.55), plot.py(cornerBump(-0.55)) - 8);
      }
      ctx.restore();

      drawPanelTitle(ctx, box, 'הדבקה חלקה φ(t) = e^(−1/t) בנקודה t = 0', p, narrow, true);
      return;
    }

    const isPou = st.pouPreset === 'pou';
    const yMax = isPou ? 1.25 : 1.95;
    const plot = makePlot(box, { min: -0.7, max: 4.7, ticks: [0, 1, 2, 3, 4] }, { min: -0.1, max: yMax });
    pouPlotRef.current = plot;

    drawAxes(ctx, plot, p);
    drawZeroLines(ctx, plot, p);

    // Highlight covered interval [0, 4]
    ctx.save();
    ctx.fillStyle = withAlpha(p.limit, 0.06);
    ctx.fillRect(plot.px(0), box.y, plot.px(4) - plot.px(0), box.h);

    // Reference y = 1 line
    ctx.strokeStyle = withAlpha(p.ink2, 0.65);
    ctx.lineWidth = 1.3;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(box.x, plot.py(1));
    ctx.lineTo(box.x + box.w, plot.py(1));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    const colors = [p.curve, p.delta, p.curve2, p.force];

    // Draw individual bumps ψ_k or partition functions η_k
    for (let k = 0; k < POU_INTERVALS.length; k++) {
      const col = colors[k % colors.length];
      drawCurve(
        ctx,
        plot,
        (x) => (isPou ? partitionOfUnityValues(x)[k] : rawCoverBump(k, x)),
        { color: col, width: 2.1, samples: 260 },
      );
    }

    // Draw sum curve: s(x) in 'bumps' mode, or ∑ η_k ≡ 1 on [0, 4] in 'pou' mode
    if (isPou) {
      ctx.save();
      ctx.strokeStyle = p.limit;
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(plot.px(0), plot.py(1));
      ctx.lineTo(plot.px(4), plot.py(1));
      ctx.stroke();
      ctx.restore();
    } else {
      drawCurve(ctx, plot, rawCoverSum, { color: p.eps, width: 2.8, samples: 280 });
    }

    // Support bars for I_1..I_4 below the x axis
    ctx.save();
    for (let k = 0; k < POU_INTERVALS.length; k++) {
      const iv = POU_INTERVALS[k];
      const barY = box.y + box.h + 22 + (k % 2) * 8;
      ctx.strokeStyle = colors[k % colors.length];
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(Math.max(box.x, plot.px(iv.a)), barY);
      ctx.lineTo(Math.min(box.x + box.w, plot.px(iv.b)), barY);
      ctx.stroke();
    }
    ctx.restore();

    // Vertical draggable probe at x0
    const px0 = plot.px(st.x0);
    ctx.save();
    ctx.strokeStyle = withAlpha(p.ink, 0.75);
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(px0, box.y);
    ctx.lineTo(px0, box.y + box.h);
    ctx.stroke();
    ctx.setLineDash([]);

    const vals = isPou ? pouVals : rawVals;
    for (let k = 0; k < vals.length; k++) {
      if (vals[k] <= 1e-6) continue;
      ctx.fillStyle = colors[k % colors.length];
      ctx.strokeStyle = p.paper;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(px0, plot.py(vals[k]), 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Sum marker at x0
    const sumY = isPou ? 1 : rawSumAtX0;
    ctx.fillStyle = isPou ? p.limit : p.eps;
    ctx.strokeStyle = p.paper;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(px0, plot.py(sumY), 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    drawPanelTitle(
      ctx,
      box,
      isPou ? 'חלוקת יחידה η_k = ψ_k / s וסכומן השווה ל-1' : 'בליטות גולמיות ψ_k וסכומן s(x) ≠ 1',
      p,
      narrow,
      true,
    );
  };

  const draw = (f: FrameInfo) => {
    if (props.mode === 'sard') drawSard(f);
    else drawPou(f);
  };

  const aspect = props.mode === 'sard' ? 1.75 : 1.5;
  const { canvasRef, invalidate } = useFigureCanvas(draw, {
    worldWidth: aspect,
    worldHeight: 1,
    animate: false,
  });
  useEffect(invalidate, [st, props.mode]);

  const updateX0FromPointer = (e: PointerEvent) => {
    const plot = pouPlotRef.current;
    const canvas = canvasRef.current;
    if (!plot || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const frac = (sx - plot.box.x) / plot.box.w;
    const xVal = plot.x.min + frac * (plot.x.max - plot.x.min);
    userSet({ x0: Math.round(clamp(xVal, X0_MIN, X0_MAX) * 20) / 20 });
  };

  const onPointerDown = (e: PointerEvent) => {
    if (props.mode !== 'pou' || st.pouPreset === 'phi') return;
    draggingRef.current = true;
    (e.currentTarget as HTMLCanvasElement)?.setPointerCapture?.(e.pointerId);
    updateX0FromPointer(e);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!draggingRef.current) return;
    updateX0FromPointer(e);
  };

  const onPointerUp = () => {
    draggingRef.current = false;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (props.mode === 'sard') {
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault();
        userSet({ s: Math.round(clamp(st.s + 0.02, S_MIN, S_MAX) * 100) / 100 });
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault();
        userSet({ s: Math.round(clamp(st.s - 0.02, S_MIN, S_MAX) * 100) / 100 });
      }
    } else if (st.pouPreset !== 'phi') {
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault();
        userSet({ x0: Math.round(clamp(st.x0 + 0.1, X0_MIN, X0_MAX) * 100) / 100 });
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault();
        userSet({ x0: Math.round(clamp(st.x0 - 0.1, X0_MIN, X0_MAX) * 100) / 100 });
      }
    }
  };

  const sardOffered = (props.presets ?? (['fold', 'cusp', 'quad'] as SardPresetId[])).filter((id) => id in SARD_PRESETS);
  const pouOffered = props.pouPresets ?? (['phi', 'bumps', 'pou'] as PouPresetId[]);

  const readout =
    props.mode === 'sard' ? (
      <>
        <span data-readout="map">
          <Q>{pr.formula}</Q> | קבוצה קריטית <Q>{pr.critSetFormula}</Q>, ערכים קריטיים <Q>{pr.critValFormula}</Q>
        </span>
        <span data-readout="det">
          בנקודה <Q>{`a = (${fmtNum(anchor[0], 2)}, ${fmtNum(anchor[1], 2)})`}</Q>:{' '}
          <Q>{`|det J_f(a)| = ${fmtNum(geom.absDetAtAnchor, 3)}`}</Q> ({st.atCritical ? 'נקודה קריטית' : 'נקודה רגולרית'})
        </span>
        <span data-readout="areas">
          שטח הריבוע <Q>{`s² = ${fmtNum(geom.domainArea, 4)}`}</Q> | שטח התמונה{' '}
          <Q>{`v(f(S)) = ${fmtNum(geom.imageArea, 4)}`}</Q>
        </span>
        <span data-readout="ratio">
          יחס השטחים: <Q>{`v(f(S)) / s² = ${fmtNum(geom.areaRatio, 4)}`}</Q>
        </span>
      </>
    ) : st.pouPreset === 'phi' ? (
      <>
        <span data-readout="phi-info">
          <Q>{'φ(t) = e^(−1/t)'}</Q> עבור <Q>{'t > 0'}</Q>, ו-<Q>{'0'}</Q> עבור <Q>{'t ≤ 0'}</Q> — כל הנגזרות ב-<Q>{'t = 0'}</Q> שוות ל-<Q>{'0'}</Q>
        </span>
        {st.showCorner && (
          <span data-readout="corner-info">
            בהשוואה ל-<Q>{'max(0, 1 − t²)'}</Q>: פינה חדה ב-<Q>{'t = ±1'}</Q> (נגזרת שמאלית <Q>{'−2'}</Q>, ימנית <Q>{'0'}</Q>)
          </span>
        )}
      </>
    ) : st.pouPreset === 'bumps' ? (
      <>
        <span data-readout="x0">
          נקודת דגימה <Q>{`x₀ = ${fmtNum(st.x0, 2)}`}</Q>
        </span>
        <span data-readout="sum">
          סכום הבליטות הגולמיות: <Q>{`s(x₀) = ∑ ψ_k(x₀) = ${fmtNum(rawSumAtX0, 3)}`}</Q> (אינו שווה ל-<Q>{'1'}</Q>!)
        </span>
      </>
    ) : (
      <>
        <span data-readout="x0">
          נקודת דגימה <Q>{`x₀ = ${fmtNum(st.x0, 2)}`}</Q>
        </span>
        <span data-readout="etas">
          ערכים:{' '}
          <Q>{`η₁=${fmtNum(pouVals[0], 3)}, η₂=${fmtNum(pouVals[1], 3)}, η₃=${fmtNum(pouVals[2], 3)}, η₄=${fmtNum(pouVals[3], 3)}`}</Q>
        </span>
        <span data-readout="sum">
          סכום חלוקת היחידה: <Q>{`∑ η_k(x₀) = ${fmtNum(pouVals.reduce((a, b) => a + b, 0), 3)}`}</Q>
        </span>
      </>
    );

  const controls =
    props.mode === 'sard' ? (
      <>
        {sardOffered.length > 1 && (
          <div class="group" role="group" aria-label="העתקה">
            {sardOffered.map((id) => (
              <Toggle
                key={id}
                label={<bdi dir="ltr">{SARD_PRESETS[id].chip}</bdi>}
                on={st.sardPreset === id}
                onChange={() => userSet({ sardPreset: id })}
              />
            ))}
          </div>
        )}
        <div class="group" role="group" aria-label="מיקום הריבוע">
          <Toggle label="נקודה קריטית" on={st.atCritical} onChange={() => userSet({ atCritical: true })} />
          <Toggle label="נקודה רגולרית" on={!st.atCritical} onChange={() => userSet({ atCritical: false })} />
        </div>
        <Slider
          label="צלע הריבוע s"
          value={st.s}
          min={S_MIN}
          max={S_MAX}
          step={0.01}
          format={(v) => fmtNum(v, 2)}
          onChange={(v) => userSet({ s: v })}
        />
      </>
    ) : (
      <>
        {pouOffered.length > 1 && (
          <div class="group" role="group" aria-label="תצוגה">
            {pouOffered.map((id) => (
              <Toggle key={id} label={POU_LABELS[id]} on={st.pouPreset === id} onChange={() => userSet({ pouPreset: id })} />
            ))}
          </div>
        )}
        {st.pouPreset === 'phi' ? (
          <div class="group" role="group" aria-label="השוואה">
            <Toggle
              label={<>השווה עם <bdi dir="ltr">max(0, 1 − t²)</bdi></>}
              on={st.showCorner}
              onChange={(v) => userSet({ showCorner: v })}
            />
          </div>
        ) : (
          <Slider
            label="נקודת דגימה x₀"
            value={st.x0}
            min={X0_MIN}
            max={X0_MAX}
            step={0.05}
            format={(v) => fmtNum(v, 2)}
            onChange={(v) => userSet({ x0: v })}
          />
        )}
      </>
    );

  return (
    <SimShell
      fig={props.id}
      label={
        props.mode === 'sard'
          ? `איור חי של משפט סארד במישור: תחום עם הקבוצה הקריטית וריבוע קטן מול טווח עם עקום הערכים הקריטיים והפרוסה הדקה. ${describe()}`
          : `איור חי של פונקציות בליטה חלקות וחלוקת יחידה. ${describe()}`
      }
      canvasRef={canvasRef}
      aspect={aspect}
      live={live}
      tasks={tasks}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      cursor={props.mode === 'pou' && st.pouPreset !== 'phi' ? 'ew-resize' : 'default'}
      onReset={() => setSt(fresh(props))}
      readout={readout}
      controls={controls}
    />
  );
}
