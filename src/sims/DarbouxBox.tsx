/**
 * Lesson 9.1's live figure: 2D boxes, partitions, Darboux lower/upper sums, and common refinement.
 *
 * Two modes (driven by props.mode):
 * - 'sums'   (fig-9-1a): partitions Q = [0, 1]² into n_x × n_y closed subboxes, shading each subbox
 *   by oscillation (M_S − m_S), upper value (M_S), or lower value (m_S), alongside a live bar
 *   comparison of L(f, P), U(f, P), and the gap U − L. Highlights closed-subbox sharing for the
 *   single-point spike at (1/2, 1/2), non-corner extrema for (x − 1/2)² + y, and the stuck gap
 *   U − L = 1 for the Dirichlet function χ_{ℚ²}.
 * - 'refine' (fig-9-1b): overlays two independent partitions P₁ (n₁ × m₁) and P₂ (n₂ × m₂) together
 *   with their common refinement P₁ ∪ P₂, displaying the live inequality chain
 *   L(f, P₁) ≤ L(f, P₁ ∪ P₂) ≤ U(f, P₁ ∪ P₂) ≤ U(f, P₂).
 *
 * All mathematics comes from src/math/darboux-box.ts. Static canvas (animate: false),
 * theme colours from readPalette (via useFigureCanvas), no English words on canvas or UI.
 */

import { useEffect, useState } from 'preact/hooks';
import {
  PRESETS,
  UNIT_BOX,
  comparePartitions,
  darbouxSums,
  fmtNum,
  isRefinement,
  uniformPartition2D,
  type PresetId,
} from '~/math/darboux-box';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo, type Palette } from './core/canvas';
import { withAlpha } from './core/ink';
import { drawAxes, insetBox, makePlot } from './core/plot';
import { scripted } from './core/scripted';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

type Mode = 'sums' | 'refine';
type ViewMode = 'osc' | 'upper' | 'lower';

const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'xy-gap': `ב-${ltr('f(x, y) = xy')}: עדנו את החלוקה עד שההפרש ${ltr('U(f, P) − L(f, P) < 0.25')} (למשל ${ltr('5 × 5')}).`,
  'spike-four': `בפונקציית הנקודה (${ltr('1')} ב-${ltr('(½, ½)')} ו-${ltr('0')} אחרת): בחרו ${ltr('nₓ')} ו-${ltr('nᵧ')} זוגיים (למשל ${ltr('4 × 4')} או ${ltr('10 × 10')}) וראו ש-${ltr('(½, ½)')} שייכת ל-${ltr('4')} תת-תיבות סגורות.`,
  'dirichlet-stuck': `בפונקציית דיריכלה על ${ltr('ℚ²')}: הגדילו ל-${ltr('nₓ, nᵧ ≥ 8')} ובדקו שההפרש ${ltr('U − L')} נשאר ${ltr('1')}.`,
  'non-nested': `בחרו חלוקות ${ltr('P₁')} ו-${ltr('P₂')} שאף אחת אינה מעדנת את השנייה (למשל ${ltr('2 × 3')} ו-${ltr('3 × 2')}) ובדקו שהשרשרת נשמרת דרך ${ltr('P₁ ∪ P₂')}.`,
  'refine-bowl': `עברו ל-${ltr('(x − ½)² + y')} ועדנו את החלוקות עד שההפרש בעידון המשותף ${ltr('U − L < 0.2')}.`,
};

const SUMS_MIN = 1;
const SUMS_MAX = 12;
const REFINE_MIN = 1;
const REFINE_MAX = 10;

interface State {
  preset: PresetId;
  viewMode: ViewMode;
  nx: number;
  ny: number;
  n1: number;
  m1: number;
  n2: number;
  m2: number;
}

export interface DarbouxBoxProps {
  id: string;
  mode?: Mode;
  preset?: PresetId;
  presets?: PresetId[];
  viewMode?: ViewMode;
  nx?: number;
  ny?: number;
  n1?: number;
  m1?: number;
  n2?: number;
  m2?: number;
  tasks?: string[];
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const num = (x: number) => {
  const v = Math.abs(x) < 1e-9 ? 0 : Number(x.toFixed(4));
  return fmtNum(v);
};

function fresh(p: DarbouxBoxProps): State {
  const preset: PresetId = p.preset && p.preset in PRESETS ? p.preset : 'xy';
  const viewMode: ViewMode =
    p.viewMode === 'osc' || p.viewMode === 'upper' || p.viewMode === 'lower' ? p.viewMode : 'osc';
  return {
    preset,
    viewMode,
    nx: Math.round(clamp(typeof p.nx === 'number' ? p.nx : 2, SUMS_MIN, SUMS_MAX)),
    ny: Math.round(clamp(typeof p.ny === 'number' ? p.ny : 2, SUMS_MIN, SUMS_MAX)),
    n1: Math.round(clamp(typeof p.n1 === 'number' ? p.n1 : 2, REFINE_MIN, REFINE_MAX)),
    m1: Math.round(clamp(typeof p.m1 === 'number' ? p.m1 : 2, REFINE_MIN, REFINE_MAX)),
    n2: Math.round(clamp(typeof p.n2 === 'number' ? p.n2 : 4, REFINE_MIN, REFINE_MAX)),
    m2: Math.round(clamp(typeof p.m2 === 'number' ? p.m2 : 4, REFINE_MIN, REFINE_MAX)),
  };
}

const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{scripted(p.children)}</bdi>
  </b>
);

function drawPanelTitle(
  ctx: CanvasRenderingContext2D,
  box: { x: number; y: number; w: number; h: number },
  text: string,
  p: Palette,
  narrow: boolean,
  avoidTools = false,
) {
  ctx.save();
  ctx.font = `600 ${narrow ? 10.5 : 11.5}px ${p.fontUi}`;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = p.ink;
  const inset = avoidTools ? 82 : 0;
  ctx.fillText(text, box.x + box.w - inset, box.y - 5, Math.max(40, box.w - inset));
  ctx.restore();
}

export default function DarbouxBox(props: DarbouxBoxProps) {
  const mode: Mode = props.mode === 'refine' ? 'refine' : 'sums';
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const pr = PRESETS[s.preset];
  const sumsPart = uniformPartition2D(UNIT_BOX, s.nx, s.ny);
  const sumsRes = darbouxSums(s.preset, sumsPart);

  const p1 = uniformPartition2D(UNIT_BOX, s.n1, s.m1);
  const p2 = uniformPartition2D(UNIT_BOX, s.n2, s.m2);
  const cmp = comparePartitions(s.preset, p1, p2);
  const p1RefP2 = isRefinement(p2, p1);
  const p2RefP1 = isRefinement(p1, p2);
  const nonNested = !p1RefP2 && !p2RefP1;

  /** Student-driven updates only: checks and marks guided tasks. Text steps never call this. */
  const userSet = (patch: Partial<State>) => {
    const next: State = {
      preset: patch.preset && patch.preset in PRESETS ? patch.preset : s.preset,
      viewMode: patch.viewMode ?? s.viewMode,
      nx: Math.round(clamp(patch.nx ?? s.nx, SUMS_MIN, SUMS_MAX)),
      ny: Math.round(clamp(patch.ny ?? s.ny, SUMS_MIN, SUMS_MAX)),
      n1: Math.round(clamp(patch.n1 ?? s.n1, REFINE_MIN, REFINE_MAX)),
      m1: Math.round(clamp(patch.m1 ?? s.m1, REFINE_MIN, REFINE_MAX)),
      n2: Math.round(clamp(patch.n2 ?? s.n2, REFINE_MIN, REFINE_MAX)),
      m2: Math.round(clamp(patch.m2 ?? s.m2, REFINE_MIN, REFINE_MAX)),
    };
    setS(next);

    const id = props.id;
    if (mode === 'sums') {
      const res = darbouxSums(next.preset, uniformPartition2D(UNIT_BOX, next.nx, next.ny));
      if (has('xy-gap') && next.preset === 'xy' && res.gap < 0.25 - 1e-12) {
        markTask(`${id}:xy-gap`);
      }
      if (has('spike-four') && next.preset === 'spike' && res.spikeCount === 4) {
        markTask(`${id}:spike-four`);
      }
      if (has('dirichlet-stuck') && next.preset === 'dirichlet' && next.nx >= 8 && next.ny >= 8) {
        markTask(`${id}:dirichlet-stuck`);
      }
    } else {
      const np1 = uniformPartition2D(UNIT_BOX, next.n1, next.m1);
      const np2 = uniformPartition2D(UNIT_BOX, next.n2, next.m2);
      const nCmp = comparePartitions(next.preset, np1, np2);
      if (has('non-nested') && !isRefinement(np1, np2) && !isRefinement(np2, np1)) {
        markTask(`${id}:non-nested`);
      }
      if (has('refine-bowl') && next.preset === 'bowl' && nCmp.rRef.gap < 0.2 - 1e-12) {
        markTask(`${id}:refine-bowl`);
      }
    }
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => ({
          preset: typeof st.preset === 'string' && st.preset in PRESETS ? (st.preset as PresetId) : prev.preset,
          viewMode:
            st.viewMode === 'osc' || st.viewMode === 'upper' || st.viewMode === 'lower'
              ? st.viewMode
              : prev.viewMode,
          nx: typeof st.nx === 'number' ? Math.round(clamp(st.nx, SUMS_MIN, SUMS_MAX)) : prev.nx,
          ny: typeof st.ny === 'number' ? Math.round(clamp(st.ny, SUMS_MIN, SUMS_MAX)) : prev.ny,
          n1: typeof st.n1 === 'number' ? Math.round(clamp(st.n1, REFINE_MIN, REFINE_MAX)) : prev.n1,
          m1: typeof st.m1 === 'number' ? Math.round(clamp(st.m1, REFINE_MIN, REFINE_MAX)) : prev.m1,
          n2: typeof st.n2 === 'number' ? Math.round(clamp(st.n2, REFINE_MIN, REFINE_MAX)) : prev.n2,
          m2: typeof st.m2 === 'number' ? Math.round(clamp(st.m2, REFINE_MIN, REFINE_MAX)) : prev.m2,
        }));
      }),
    [props.id],
  );

  const describe = () => {
    if (mode === 'sums') {
      const spikeNote =
        s.preset === 'spike' ? ` הנקודה (½, ½) שייכת ל-${sumsRes.spikeCount} תת-תיבות סגורות.` : '';
      return `הפונקציה ${pr.formula} על [0, 1]². חלוקה ל-${s.nx}×${s.ny} = ${sumsRes.count} תת-תיבות: L(f, P) = ${num(sumsRes.lower)}, U(f, P) = ${num(sumsRes.upper)}, הפרש U − L = ${num(sumsRes.gap)}.${spikeNote}`;
    }
    return `השוואת חלוקות עבור ${pr.formula}: P₁ בגודל ${s.n1}×${s.m1}, P₂ בגודל ${s.n2}×${s.m2}, עידון משותף P₁ ∪ P₂ עם ${cmp.rRef.count} תת-תיבות. השרשרת: L(P₁) = ${num(cmp.r1.lower)} ≤ L(P₁∪P₂) = ${num(cmp.rRef.lower)} ≤ U(P₁∪P₂) = ${num(cmp.rRef.upper)} ≤ U(P₂) = ${num(cmp.r2.upper)}.`;
  };

  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 250);
    return () => clearTimeout(t);
  }, [s]);

  const drawSumsMode = (ctx: CanvasRenderingContext2D, view: { w: number; h: number }, p: Palette) => {
    const narrow = view.w < 460;
    const splitX = view.w * (narrow ? 0.62 : 0.6);
    const maxVal = pr.valueRange[1];

    // Left square panel: Q = [0, 1]²
    const leftOuter = { x: 0, y: 0, w: splitX, h: view.h };
    const availW = leftOuter.w - (narrow ? 42 : 52);
    const availH = leftOuter.h - 48;
    const side = Math.max(80, Math.min(availW, availH));
    const gridX = (narrow ? 34 : 42) + (availW - side) / 2;
    const gridY = 24 + (availH - side) / 2;
    const gridBox = { x: gridX, y: gridY, w: side, h: side };

    const gridPlot = makePlot(
      gridBox,
      { min: 0, max: 1, ticks: [0, 0.5, 1], format: (v) => fmtNum(v) },
      { min: 0, max: 1, ticks: [0, 0.5, 1], format: (v) => fmtNum(v) },
    );

    // Fill subboxes
    const fillBase =
      s.viewMode === 'osc' ? p.eps : s.viewMode === 'upper' ? p.curve : p.limit;

    for (const sub of sumsRes.subboxes) {
      const sx0 = gridPlot.px(sub.box.x0);
      const sx1 = gridPlot.px(sub.box.x1);
      const sy0 = gridPlot.py(sub.box.y1);
      const sy1 = gridPlot.py(sub.box.y0);
      const w = sx1 - sx0;
      const h = sy1 - sy0;

      const raw =
        s.viewMode === 'osc' ? sub.osc : s.viewMode === 'upper' ? sub.max : sub.min;
      const frac = clamp(maxVal > 0 ? raw / maxVal : 0, 0, 1);

      ctx.save();
      ctx.fillStyle = p.paper;
      ctx.fillRect(sx0, sy0, w, h);
      if (frac > 1e-6) {
        ctx.fillStyle = withAlpha(fillBase, 0.12 + 0.58 * frac);
        ctx.fillRect(sx0, sy0, w, h);
      }

      // Dirichlet texture: dense rational/irrational dots in every subbox
      if (s.preset === 'dirichlet') {
        ctx.fillStyle = withAlpha(p.ink2, 0.22);
        const step = Math.max(5, Math.min(w, h) / 3);
        for (let dx = step * 0.5; dx < w - 1; dx += step) {
          for (let dy = step * 0.5; dy < h - 1; dy += step) {
            ctx.fillRect(sx0 + dx - 0.8, sy0 + dy - 0.8, 1.6, 1.6);
          }
        }
      }

      // Grid cell border
      ctx.strokeStyle = withAlpha(p.ink3, 0.65);
      ctx.lineWidth = 1;
      ctx.strokeRect(sx0, sy0, w, h);

      // Numeric cell value when grid is coarse enough to stay legible
      if (s.nx <= 4 && s.ny <= 4 && w >= 36 && h >= 24) {
        ctx.font = `600 ${narrow ? 9.5 : 10.5}px ${p.fontUi}`;
        ctx.direction = 'ltr';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = p.ink;
        ctx.fillText(num(raw), sx0 + w / 2, sy0 + h / 2);
      }
      ctx.restore();
    }

    // Special visual markers
    if (s.preset === 'spike') {
      // Bold highlight around every closed subbox containing (1/2, 1/2)
      ctx.save();
      ctx.strokeStyle = p.eps;
      ctx.lineWidth = 2.4;
      for (const sub of sumsRes.subboxes) {
        if (!sub.containsSpike) continue;
        const sx0 = gridPlot.px(sub.box.x0);
        const sx1 = gridPlot.px(sub.box.x1);
        const sy0 = gridPlot.py(sub.box.y1);
        const sy1 = gridPlot.py(sub.box.y0);
        ctx.strokeRect(sx0 + 1, sy0 + 1, sx1 - sx0 - 2, sy1 - sy0 - 2);
      }
      // Spike point marker at (1/2, 1/2)
      const cx = gridPlot.px(0.5);
      const cy = gridPlot.py(0.5);
      ctx.fillStyle = p.eps;
      ctx.strokeStyle = p.paper;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (s.preset === 'bowl' && s.nx <= 4 && s.ny <= 4) {
      // Mark attained max (eps) and min (limit) locations inside each subbox
      ctx.save();
      for (const sub of sumsRes.subboxes) {
        if (sub.maxAt) {
          ctx.fillStyle = p.eps;
          ctx.strokeStyle = p.paper;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(gridPlot.px(sub.maxAt[0]), gridPlot.py(sub.maxAt[1]), 3.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        if (sub.minAt) {
          ctx.fillStyle = p.limit;
          ctx.strokeStyle = p.paper;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(gridPlot.px(sub.minAt[0]), gridPlot.py(sub.minAt[1]), 3.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    drawAxes(ctx, gridPlot, p);

    const viewTitle =
      s.viewMode === 'osc'
        ? 'התיבה Q ותנודה M_S − m_S'
        : s.viewMode === 'upper'
          ? 'התיבה Q וסופרמום M_S'
          : 'התיבה Q ואינפימום m_S';
    drawPanelTitle(ctx, gridBox, viewTitle.replace('M_S', 'M').replace('m_S', 'm'), p, narrow, false);

    // Right panel: vertical comparison of L(f, P), U(f, P), and exact integral
    const rightOuter = { x: splitX, y: 0, w: view.w - splitX, h: view.h };
    const rightBox = insetBox(rightOuter, {
      l: narrow ? 36 : 44,
      r: narrow ? 12 : 18,
      t: 26,
      b: 32,
    });

    const yMax = Math.max(1.05, maxVal * 1.05);
    const barPlot = makePlot(
      rightBox,
      { min: 0, max: 3, ticks: [] },
      { min: 0, max: yMax, ticks: maxVal > 1.1 ? [0, 0.25, 0.5, 0.75, 1, 1.25] : [0, 0.25, 0.5, 0.75, 1], format: (v) => fmtNum(v) },
    );

    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(rightBox.x, rightBox.y, rightBox.w, rightBox.h);
    ctx.restore();

    drawAxes(ctx, barPlot, p);

    // Bars for L and U
    const barW = Math.min(34, rightBox.w * 0.24);
    const xL = barPlot.px(0.85);
    const xU = barPlot.px(2.15);
    const y0 = barPlot.py(0);
    const yL = barPlot.py(sumsRes.lower);
    const yU = barPlot.py(sumsRes.upper);

    // Shaded gap band between L and U across panel
    if (sumsRes.gap > 1e-9) {
      ctx.save();
      ctx.fillStyle = withAlpha(p.eps, 0.14);
      ctx.fillRect(rightBox.x, yU, rightBox.w, yL - yU);
      ctx.restore();
    }

    // Exact integral dashed line (when integrable)
    if (pr.integrable) {
      const yInt = barPlot.py(pr.lowerIntegral);
      ctx.save();
      ctx.strokeStyle = p.ink2;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(rightBox.x, yInt);
      ctx.lineTo(rightBox.x + rightBox.w, yInt);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Draw L bar
    ctx.save();
    ctx.fillStyle = withAlpha(p.limit, 0.78);
    ctx.strokeStyle = p.limit;
    ctx.lineWidth = 1.4;
    ctx.fillRect(xL - barW / 2, yL, barW, Math.max(2, y0 - yL));
    ctx.strokeRect(xL - barW / 2, yL, barW, Math.max(2, y0 - yL));

    // Draw U bar
    ctx.fillStyle = withAlpha(p.curve, 0.72);
    ctx.strokeStyle = p.curve;
    ctx.fillRect(xU - barW / 2, yU, barW, Math.max(2, y0 - yU));
    ctx.strokeRect(xU - barW / 2, yU, barW, Math.max(2, y0 - yU));

    // Vertical gap arrow in the center
    const xMid = barPlot.px(1.5);
    if (yL - yU > 8) {
      ctx.strokeStyle = p.eps;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(xMid, yU + 2);
      ctx.lineTo(xMid, yL - 2);
      ctx.stroke();
    }

    // Bar labels below x-axis (LTR math)
    ctx.font = `600 ${narrow ? 10 : 11}px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = p.limit;
    ctx.fillText('L(f, P)', xL, y0 + 6);
    ctx.fillStyle = p.curve;
    ctx.fillText('U(f, P)', xU, y0 + 6);

    // Value labels above bars
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = p.ink;
    ctx.fillText(num(sumsRes.lower), xL, Math.max(rightBox.y + 12, yL - 3));
    ctx.fillText(num(sumsRes.upper), xU, Math.max(rightBox.y + 12, yU - 3));
    ctx.restore();

    drawPanelTitle(ctx, rightBox, 'סכומי דרבו', p, narrow, true);
  };

  const drawRefineMode = (ctx: CanvasRenderingContext2D, view: { w: number; h: number }, p: Palette) => {
    const narrow = view.w < 460;
    const splitX = view.w * (narrow ? 0.56 : 0.55);
    const maxVal = pr.valueRange[1];

    // Left square: overlaid P₁ (solid curve) and P₂ (dashed eps) forming P₁ ∪ P₂
    const leftOuter = { x: 0, y: 0, w: splitX, h: view.h };
    const availW = leftOuter.w - (narrow ? 42 : 52);
    const availH = leftOuter.h - 48;
    const side = Math.max(80, Math.min(availW, availH));
    const gridX = (narrow ? 34 : 42) + (availW - side) / 2;
    const gridY = 24 + (availH - side) / 2;
    const gridBox = { x: gridX, y: gridY, w: side, h: side };

    const gridPlot = makePlot(
      gridBox,
      { min: 0, max: 1, ticks: [0, 0.5, 1], format: (v) => fmtNum(v) },
      { min: 0, max: 1, ticks: [0, 0.5, 1], format: (v) => fmtNum(v) },
    );

    // Shade common refinement subboxes lightly by oscillation
    for (const sub of cmp.rRef.subboxes) {
      const sx0 = gridPlot.px(sub.box.x0);
      const sx1 = gridPlot.px(sub.box.x1);
      const sy0 = gridPlot.py(sub.box.y1);
      const sy1 = gridPlot.py(sub.box.y0);
      const frac = clamp(maxVal > 0 ? sub.osc / maxVal : 0, 0, 1);
      ctx.save();
      ctx.fillStyle = p.paper;
      ctx.fillRect(sx0, sy0, sx1 - sx0, sy1 - sy0);
      ctx.fillStyle = withAlpha(p.limit, 0.08 + 0.34 * frac);
      ctx.fillRect(sx0, sy0, sx1 - sx0, sy1 - sy0);
      ctx.restore();
    }

    // Draw P₁ grid lines (solid p.curve)
    ctx.save();
    ctx.strokeStyle = p.curve;
    ctx.lineWidth = 2;
    for (const x of p1.xs) {
      const sx = gridPlot.px(x);
      ctx.beginPath();
      ctx.moveTo(sx, gridBox.y);
      ctx.lineTo(sx, gridBox.y + gridBox.h);
      ctx.stroke();
    }
    for (const y of p1.ys) {
      const sy = gridPlot.py(y);
      ctx.beginPath();
      ctx.moveTo(gridBox.x, sy);
      ctx.lineTo(gridBox.x + gridBox.w, sy);
      ctx.stroke();
    }

    // Draw P₂ grid lines (dashed p.eps)
    ctx.strokeStyle = p.eps;
    ctx.lineWidth = 1.9;
    ctx.setLineDash([6, 4]);
    for (const x of p2.xs) {
      const sx = gridPlot.px(x);
      ctx.beginPath();
      ctx.moveTo(sx, gridBox.y);
      ctx.lineTo(sx, gridBox.y + gridBox.h);
      ctx.stroke();
    }
    for (const y of p2.ys) {
      const sy = gridPlot.py(y);
      ctx.beginPath();
      ctx.moveTo(gridBox.x, sy);
      ctx.lineTo(gridBox.x + gridBox.w, sy);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();

    drawAxes(ctx, gridPlot, p);
    drawPanelTitle(ctx, gridBox, 'רשת P₁ (מלא) ו-P₂ (מקווקו)', p, narrow, false);

    // Right panel: vertical ladder of the 4-link inequality chain
    const rightOuter = { x: splitX, y: 0, w: view.w - splitX, h: view.h };
    const rightBox = insetBox(rightOuter, {
      l: narrow ? 38 : 46,
      r: narrow ? 12 : 16,
      t: 26,
      b: 28,
    });

    const yMax = Math.max(1.05, maxVal * 1.05);
    const chainPlot = makePlot(
      rightBox,
      { min: 0, max: 4, ticks: [] },
      { min: 0, max: yMax, ticks: maxVal > 1.1 ? [0, 0.25, 0.5, 0.75, 1, 1.25] : [0, 0.25, 0.5, 0.75, 1], format: (v) => fmtNum(v) },
    );

    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(rightBox.x, rightBox.y, rightBox.w, rightBox.h);
    ctx.restore();

    drawAxes(ctx, chainPlot, p);

    // Shaded interval [L(P₁∪P₂), U(P₁∪P₂)] inside [L(P₁), U(P₂)]
    const yL1 = chainPlot.py(cmp.r1.lower);
    const yLR = chainPlot.py(cmp.rRef.lower);
    const yUR = chainPlot.py(cmp.rRef.upper);
    const yU2 = chainPlot.py(cmp.r2.upper);

    ctx.save();
    ctx.fillStyle = withAlpha(p.curve, 0.1);
    ctx.fillRect(rightBox.x, yU2, rightBox.w, Math.max(0, yL1 - yU2));
    ctx.fillStyle = withAlpha(p.limit, 0.18);
    ctx.fillRect(rightBox.x, yUR, rightBox.w, Math.max(0, yLR - yUR));

    // Exact integral dashed line
    const yInt = chainPlot.py(pr.lowerIntegral);
    ctx.strokeStyle = p.ink2;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(rightBox.x, yInt);
    ctx.lineTo(rightBox.x + rightBox.w, yInt);
    ctx.stroke();
    ctx.setLineDash([]);

    // 4 vertical columns for the monotone chain
    const entries = [
      { x: 0.65, val: cmp.r1.lower, label: 'L(P₁)', color: p.curve },
      { x: 1.55, val: cmp.rRef.lower, label: 'L(∪)', color: p.limit },
      { x: 2.45, val: cmp.rRef.upper, label: 'U(∪)', color: p.limit },
      { x: 3.35, val: cmp.r2.upper, label: 'U(P₂)', color: p.eps },
    ];

    // Step polyline connecting the 4 dots to emphasize monotonicity left→right
    ctx.strokeStyle = withAlpha(p.ink2, 0.6);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    entries.forEach((e, idx) => {
      const sx = chainPlot.px(e.x);
      const sy = chainPlot.py(e.val);
      if (idx === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.stroke();

    const yBase = chainPlot.py(0);
    for (const e of entries) {
      const sx = chainPlot.px(e.x);
      const sy = chainPlot.py(e.val);

      // Drop stem
      ctx.strokeStyle = withAlpha(e.color, 0.55);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(sx, yBase);
      ctx.lineTo(sx, sy);
      ctx.stroke();

      // Node dot
      ctx.fillStyle = e.color;
      ctx.strokeStyle = p.paper;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Bottom label
      ctx.font = `600 ${narrow ? 9.5 : 10.5}px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = e.color;
      ctx.fillText(e.label, sx, yBase + 6);

      // Value above dot
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = p.ink;
      ctx.fillText(num(e.val), sx, Math.max(rightBox.y + 12, sy - 6));
    }
    ctx.restore();

    drawPanelTitle(ctx, rightBox, 'שרשרת העידון המשותף', p, narrow, true);
  };

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    if (mode === 'sums') drawSumsMode(ctx, view, p);
    else drawRefineMode(ctx, view, p);
  };

  const aspect = 1.48;
  const { canvasRef, invalidate } = useFigureCanvas(draw, {
    worldWidth: aspect,
    worldHeight: 1,
    animate: false,
  });
  useEffect(invalidate, [s, mode]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (mode === 'sums') {
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault();
        userSet({ nx: Math.min(SUMS_MAX, s.nx + 1), ny: Math.min(SUMS_MAX, s.ny + 1) });
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault();
        userSet({ nx: Math.max(SUMS_MIN, s.nx - 1), ny: Math.max(SUMS_MIN, s.ny - 1) });
      }
    } else {
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault();
        userSet({ n2: Math.min(REFINE_MAX, s.n2 + 1), m2: Math.min(REFINE_MAX, s.m2 + 1) });
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault();
        userSet({ n2: Math.max(REFINE_MIN, s.n2 - 1), m2: Math.max(REFINE_MIN, s.m2 - 1) });
      }
    }
  };

  const defaultPresets: PresetId[] = mode === 'sums' ? ['xy', 'bowl', 'spike', 'dirichlet'] : ['xy', 'bowl'];
  const offered = (props.presets ?? defaultPresets).filter((id) => id in PRESETS);

  const readout =
    mode === 'sums' ? (
      <>
        <span data-readout="preset">
          <Q>{pr.formula}</Q> על <Q>{'[0, 1]^2'}</Q> | תת-תיבות: <Q>{`${s.nx} · ${s.ny} = ${sumsRes.count}`}</Q>
        </span>
        <span data-readout="sums">
          <Q>{`L(f, P) = ${num(sumsRes.lower)}`}</Q>, <Q>{`U(f, P) = ${num(sumsRes.upper)}`}</Q>,{' '}
          <Q>{`U − L = ${num(sumsRes.gap)}`}</Q>
        </span>
        <span data-readout="info">
          {s.preset === 'spike' ? (
            <>
              הנקודה <Q>{'(½, ½)'}</Q> שייכת ל-<Q>{String(sumsRes.spikeCount)}</Q> תת-תיבות סגורות (
              <Q>{`U = ${sumsRes.spikeCount}/${sumsRes.count}`}</Q>)
            </>
          ) : s.preset === 'dirichlet' ? (
            <>
              בכל תת-תיבה <Q>{'m_S = 0, M_S = 1'}</Q> — לא אינטגרבילית (<Q>{'U − L = 1'}</Q> תמיד)
            </>
          ) : s.preset === 'bowl' ? (
            <>
              אינטגרל מדויק: <Q>{'∫_Q f = 7/12 ≈ 0.5833'}</Q> (בשמאל <Q>{'M_S'}</Q> בפינה השמאלית העליונה)
            </>
          ) : (
            <>
              אינטגרל מדויק: <Q>{'∫_Q f = 1/4 = 0.25'}</Q> (לרשת <Q>{'n × n'}</Q> מתקיים <Q>{'U − L = 1/n'}</Q>)
            </>
          )}
        </span>
      </>
    ) : (
      <>
        <span data-readout="chain">
          <Q>{`L(f, P_1) = ${num(cmp.r1.lower)} ≤ L(f, P_1 ∪ P_2) = ${num(cmp.rRef.lower)} ≤ U(f, P_1 ∪ P_2) = ${num(cmp.rRef.upper)} ≤ U(f, P_2) = ${num(cmp.r2.upper)}`}</Q>
        </span>
        <span data-readout="refine-info">
          תת-תיבות: <Q>{`P_1: ${cmp.r1.count}`}</Q>, <Q>{`P_2: ${cmp.r2.count}`}</Q>,{' '}
          <Q>{`P_1 ∪ P_2: ${cmp.rRef.count}`}</Q> | הפרש בעידון המשותף: <Q>{`U − L = ${num(cmp.rRef.gap)}`}</Q> (
          {nonNested
            ? 'אף חלוקה אינה מעדנת את השנייה'
            : p2RefP1 && p1RefP2
              ? 'שתי החלוקות זהות'
              : p2RefP1
                ? 'P₂ מעדנת את P₁'
                : 'P₁ מעדנת את P₂'}
          )
        </span>
      </>
    );

  const controls =
    mode === 'sums' ? (
      <>
        {offered.length > 1 && (
          <div class="group" role="group" aria-label="פונקציה">
            {offered.map((id) => (
              <Toggle
                key={id}
                label={<bdi dir="ltr">{scripted(PRESETS[id].chip)}</bdi>}
                on={s.preset === id}
                onChange={() => userSet({ preset: id })}
              />
            ))}
          </div>
        )}
        <div class="group" role="group" aria-label="תצוגת צבע">
          <Toggle label="תנודה M − m" on={s.viewMode === 'osc'} onChange={() => userSet({ viewMode: 'osc' })} />
          <Toggle label="עליון M" on={s.viewMode === 'upper'} onChange={() => userSet({ viewMode: 'upper' })} />
          <Toggle label="תחתון m" on={s.viewMode === 'lower'} onChange={() => userSet({ viewMode: 'lower' })} />
        </div>
        <Slider
          label="קטעים בציר x"
          value={s.nx}
          min={SUMS_MIN}
          max={SUMS_MAX}
          step={1}
          format={(v) => `n_x = ${Math.round(v)}`.replace('n_x', 'nₓ')}
          onChange={(v) => userSet({ nx: Math.round(v) })}
        />
        <Slider
          label="קטעים בציר y"
          value={s.ny}
          min={SUMS_MIN}
          max={SUMS_MAX}
          step={1}
          format={(v) => `n_y = ${Math.round(v)}`.replace('n_y', 'nᵧ')}
          onChange={(v) => userSet({ ny: Math.round(v) })}
        />
      </>
    ) : (
      <>
        {offered.length > 1 && (
          <div class="group" role="group" aria-label="פונקציה">
            {offered.map((id) => (
              <Toggle
                key={id}
                label={<bdi dir="ltr">{scripted(PRESETS[id].chip)}</bdi>}
                on={s.preset === id}
                onChange={() => userSet({ preset: id })}
              />
            ))}
          </div>
        )}
        <Slider
          label="חלוקה P₁ ב-x"
          value={s.n1}
          min={REFINE_MIN}
          max={REFINE_MAX}
          step={1}
          format={(v) => `n₁ = ${Math.round(v)}`}
          onChange={(v) => userSet({ n1: Math.round(v) })}
        />
        <Slider
          label="חלוקה P₁ ב-y"
          value={s.m1}
          min={REFINE_MIN}
          max={REFINE_MAX}
          step={1}
          format={(v) => `m₁ = ${Math.round(v)}`}
          onChange={(v) => userSet({ m1: Math.round(v) })}
        />
        <Slider
          label="חלוקה P₂ ב-x"
          value={s.n2}
          min={REFINE_MIN}
          max={REFINE_MAX}
          step={1}
          format={(v) => `n₂ = ${Math.round(v)}`}
          onChange={(v) => userSet({ n2: Math.round(v) })}
        />
        <Slider
          label="חלוקה P₂ ב-y"
          value={s.m2}
          min={REFINE_MIN}
          max={REFINE_MAX}
          step={1}
          format={(v) => `m₂ = ${Math.round(v)}`}
          onChange={(v) => userSet({ m2: Math.round(v) })}
        />
      </>
    );

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: תיבה, חלוקות וסכומי דרבו. השתמשו במחוונים, בכפתורים או בחצים. ${describe()}`}
      canvasRef={canvasRef}
      aspect={aspect}
      live={live}
      tasks={tasks}
      onKeyDown={onKeyDown}
      onReset={() => setS(fresh(props))}
      readout={readout}
      controls={controls}
    />
  );
}
