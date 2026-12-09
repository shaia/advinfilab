/**
 * Lesson 9.3's live figure: oscillation o(f, a) and Lebesgue's criterion for Riemann integrability.
 *
 * Supports two modes:
 *  - 'osc'   (fig-9-3a): Interactive 2D box Q = [0, 1]² with draggable probe point a = (x, y)
 *            and radius slider δ, displaying B(a, δ) ∩ Q, sup, inf, ω(f, a, δ), f(a), and exact o(f, a)
 *            for presets ['parabola', 'spike', 'thomae', 'dirichlet'].
 *  - 'proof' (fig-9-3b): Lebesgue's proof partition decomposition on the n×n grid P_n of Q = [0, 1]²,
 *            shading "bad" subboxes intersecting B_ε = { o(f, x) ≥ ε } vs "good" subboxes (osc < ε),
 *            with live readout of bad-box area, good-box bound, and U − L = badSum + goodSum.
 *
 * All mathematics comes from src/math/lebesgue-osc.ts. Static canvas (animate: false),
 * theme colours from readPalette, no English words in UI or canvas.
 * Step updates via subscribeSteps NEVER call markTask.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import {
  PRESETS,
  ballOscillation,
  fmtNum,
  lebesgueDecomposition,
  recognizeRational,
  type PresetId,
} from '~/math/lebesgue-osc';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo, type Palette } from './core/canvas';
import { withAlpha } from './core/ink';
import { drawAxes, makePlot, type Box, type Plot } from './core/plot';
import { scripted } from './core/scripted';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'parabola-osc': `בפונקציית הפרבולה: מקמו את ${ltr('a')} על העקומה ${ltr('y = x²')} והקטינו את ${ltr('δ ≤ 0.05')} כדי לראות ש-${ltr('ω(f, a, δ) = o(f, a) = 1')}.`,
  'spike-center': `בקפיצה בנקודה: עברו לנקודה ${ltr('a = (0.5, 0.5)')} וראו ש-${ltr('o(f, a) = 1')} אף שהגבול סביבה הוא ${ltr('0')}.`,
  'thomae-compare': `בפונקציית רימן ${ltr('t(x)')}: בדקו גם נקודה רציונלית (למשל ${ltr('x = ½')}) וגם נקודה אי-רציונלית והשוו את ${ltr('o(f, a)')}.`,
  'thomae-shrink': `בפונקציית רימן ${ltr('t(x)')}: קבעו ${ltr('ε ≤ 0.25')} והגדילו את ${ltr('n')} עד ש-${ltr('U − L < 0.35')}.`,
  'dirichlet-stuck': `בפונקציית דיריכלה: הגדילו ל-${ltr('n ≥ 20')} וראו שכל התיבות נשארות רעות ו-${ltr('U − L = 1')}.`,
};

const DELTA_MIN = 0.01;
const DELTA_MAX = 0.4;
const N_MIN = 2;
const N_MAX = 40;
const EPS_MIN = 0.1;
const EPS_MAX = 0.6;

export type FigureMode = 'osc' | 'proof';

export interface LebesgueOscProps {
  id: string;
  mode?: FigureMode;
  preset?: PresetId;
  presets?: PresetId[];
  ax?: number;
  ay?: number;
  delta?: number;
  n?: number;
  eps?: number;
  tasks?: string[];
}

interface State {
  preset: PresetId;
  ax: number;
  ay: number;
  delta: number;
  n: number;
  eps: number;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function fresh(p: LebesgueOscProps): State {
  const fallback: PresetId = 'parabola';
  const preset: PresetId = p.preset && p.preset in PRESETS ? p.preset : fallback;
  return {
    preset,
    ax: clamp(typeof p.ax === 'number' ? p.ax : 0.35, 0, 1),
    ay: clamp(typeof p.ay === 'number' ? p.ay : 0.6, 0, 1),
    delta: clamp(typeof p.delta === 'number' ? p.delta : 0.18, DELTA_MIN, DELTA_MAX),
    n: Math.round(clamp(typeof p.n === 'number' ? p.n : 8, N_MIN, N_MAX)),
    eps: clamp(typeof p.eps === 'number' ? p.eps : 0.3, EPS_MIN, EPS_MAX),
  };
}

const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{scripted(p.children)}</bdi>
  </b>
);

function drawPanelTitle(
  ctx: CanvasRenderingContext2D,
  box: Box,
  text: string,
  p: Palette,
  narrow: boolean,
  avoidTools = false,
) {
  ctx.save();
  ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = p.ink;
  const inset = avoidTools ? 80 : 0;
  ctx.fillText(text, box.x + box.w - inset, box.y - 5, Math.max(40, box.w - inset));
  ctx.restore();
}

function drawPresetBackground(
  ctx: CanvasRenderingContext2D,
  plot: Plot,
  preset: PresetId,
  p: Palette,
) {
  const { box } = plot;
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();

  // Base fill (f = 0 region)
  ctx.fillStyle = withAlpha(p.paper2, 0.38);
  ctx.fillRect(box.x, box.y, box.w, box.h);

  if (preset === 'parabola') {
    // Region { y <= x² } where f = 1
    ctx.fillStyle = withAlpha(p.curve, 0.16);
    ctx.beginPath();
    ctx.moveTo(plot.px(0), plot.py(0));
    for (let i = 0; i <= 120; i++) {
      const xv = i / 120;
      ctx.lineTo(plot.px(xv), plot.py(xv * xv));
    }
    ctx.lineTo(plot.px(1), plot.py(0));
    ctx.closePath();
    ctx.fill();

    // Discontinuity arc y = x²
    ctx.strokeStyle = p.curve;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const xv = i / 120;
      const sx = plot.px(xv);
      const sy = plot.py(xv * xv);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();

    // Region labels (pure math)
    ctx.font = `600 11px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = p.curve;
    ctx.fillText('f = 1', plot.px(0.76), plot.py(0.22));
    ctx.fillStyle = p.ink2;
    ctx.fillText('f = 0', plot.px(0.26), plot.py(0.76));
  } else if (preset === 'spike') {
    // Zero everywhere except (1/2, 1/2)
    ctx.font = `600 11px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = p.ink2;
    ctx.fillText('f = 0', plot.px(0.2), plot.py(0.8));

    const cx = plot.px(0.5);
    const cy = plot.py(0.5);
    ctx.fillStyle = withAlpha(p.eps, 0.18);
    ctx.beginPath();
    ctx.arc(cx, cy, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.eps;
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.eps;
    ctx.fillText('f(½,½) = 1', cx, cy - 18);
  } else if (preset === 'thomae') {
    // Draw vertical lines x = p/q for q = 1..10, weighted by 1/q
    for (let q = 10; q >= 1; q--) {
      for (let num = 0; num <= q; num++) {
        // Check reduced
        let a = num;
        let b = q;
        while (b !== 0) {
          const t = a % b;
          a = b;
          b = t;
        }
        if (a !== 1) continue;
        const xv = num / q;
        const sx = plot.px(xv);
        const alpha = clamp(0.14 + 0.72 / q, 0.14, 0.88);
        ctx.strokeStyle = withAlpha(p.curve, alpha);
        ctx.lineWidth = q <= 2 ? 2.1 : q <= 4 ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(sx, box.y);
        ctx.lineTo(sx, box.y + box.h);
        ctx.stroke();
      }
    }
  } else if (preset === 'dirichlet') {
    // Dense lattice indicating 0 and 1 in every neighborhood
    ctx.fillStyle = withAlpha(p.eps, 0.14);
    ctx.fillRect(box.x, box.y, box.w, box.h);
    const step = 11;
    ctx.fillStyle = withAlpha(p.eps, 0.42);
    for (let sx = box.x + 5; sx < box.x + box.w; sx += step) {
      for (let sy = box.y + 5; sy < box.y + box.h; sy += step) {
        ctx.fillRect(sx - 1, sy - 1, 2, 2);
      }
    }
  }

  ctx.restore();
}

function drawOscGauge(
  ctx: CanvasRenderingContext2D,
  gaugeBox: Box,
  sup: number,
  inf: number,
  valA: number,
  exactOsc: number,
  p: Palette,
  narrow: boolean,
) {
  const gPlot = makePlot(
    gaugeBox,
    { min: 0, max: 1, ticks: [] },
    { min: -0.05, max: 1.05, ticks: [0, 0.25, 0.5, 0.75, 1], format: (v) => fmtNum(v, 2) },
  );

  ctx.save();
  ctx.fillStyle = withAlpha(p.paper2, 0.35);
  ctx.fillRect(gaugeBox.x, gaugeBox.y, gaugeBox.w, gaugeBox.h);

  // Horizontal grid + y ticks
  ctx.strokeStyle = p.rule;
  ctx.lineWidth = 1;
  ctx.font = `10px ${p.fontUi}`;
  ctx.direction = 'ltr';
  ctx.fillStyle = p.ink2;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const v of [0, 0.25, 0.5, 0.75, 1]) {
    const sy = gPlot.py(v);
    ctx.beginPath();
    ctx.moveTo(gaugeBox.x, sy);
    ctx.lineTo(gaugeBox.x + gaugeBox.w, sy);
    ctx.stroke();
    ctx.fillText(fmtNum(v, 2), gaugeBox.x - 5, sy);
  }

  // Border frame
  ctx.strokeStyle = p.ink2;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(gaugeBox.x, gaugeBox.y, gaugeBox.w, gaugeBox.h);

  const cx = gaugeBox.x + gaugeBox.w * 0.5;
  const barW = Math.min(28, gaugeBox.w * 0.42);
  const ySup = gPlot.py(sup);
  const yInf = gPlot.py(inf);
  const barH = Math.max(2, yInf - ySup);

  // Interval [inf, sup] on B(a, δ) ∩ Q
  ctx.fillStyle = withAlpha(sup - inf > 1e-6 ? p.eps : p.limit, 0.32);
  ctx.strokeStyle = sup - inf > 1e-6 ? p.eps : p.limit;
  ctx.lineWidth = 2;
  ctx.fillRect(cx - barW / 2, ySup, barW, barH);
  ctx.strokeRect(cx - barW / 2, ySup, barW, barH);

  // Point value f(a) marker (diamond)
  const yA = gPlot.py(valA);
  ctx.fillStyle = p.accent;
  ctx.strokeStyle = p.paper;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx, yA - 6);
  ctx.lineTo(cx + 6, yA);
  ctx.lineTo(cx, yA + 6);
  ctx.lineTo(cx - 6, yA);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Exact o(f, a) label at bottom of gauge
  ctx.font = `600 ${narrow ? 10 : 11}px ${p.fontUi}`;
  ctx.direction = 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = exactOsc > 1e-6 ? p.eps : p.limit;
  ctx.fillText(`o = ${fmtNum(exactOsc)}`, cx, gaugeBox.y + gaugeBox.h + 6);

  ctx.restore();
  drawPanelTitle(ctx, gaugeBox, 'טווח הערכים בכדור', p, narrow, false);
}

function drawProofBars(
  ctx: CanvasRenderingContext2D,
  barBox: Box,
  badArea: number,
  goodArea: number,
  badSum: number,
  goodSum: number,
  proofBound: number,
  p: Palette,
  narrow: boolean,
) {
  const bPlot = makePlot(
    barBox,
    { min: 0, max: 1, ticks: [] },
    { min: 0, max: 1.05, ticks: [0, 0.25, 0.5, 0.75, 1], format: (v) => fmtNum(v, 2) },
  );

  ctx.save();
  ctx.fillStyle = withAlpha(p.paper2, 0.35);
  ctx.fillRect(barBox.x, barBox.y, barBox.w, barBox.h);

  ctx.strokeStyle = p.rule;
  ctx.lineWidth = 1;
  ctx.font = `10px ${p.fontUi}`;
  ctx.direction = 'ltr';
  ctx.fillStyle = p.ink2;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const v of [0, 0.25, 0.5, 0.75, 1]) {
    const sy = bPlot.py(v);
    ctx.beginPath();
    ctx.moveTo(barBox.x, sy);
    ctx.lineTo(barBox.x + barBox.w, sy);
    ctx.stroke();
    ctx.fillText(fmtNum(v, 2), barBox.x - 5, sy);
  }

  ctx.strokeStyle = p.ink2;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(barBox.x, barBox.y, barBox.w, barBox.h);

  const colW = Math.min(34, barBox.w * 0.28);
  const c1 = barBox.x + barBox.w * 0.3;
  const c2 = barBox.x + barBox.w * 0.72;
  const y0 = bPlot.py(0);

  // Column 1: Area breakdown (badArea in eps, goodArea in delta)
  const yBadA = bPlot.py(badArea);
  ctx.fillStyle = withAlpha(p.eps, 0.55);
  ctx.fillRect(c1 - colW / 2, yBadA, colW, y0 - yBadA);
  const yTotA = bPlot.py(badArea + goodArea);
  ctx.fillStyle = withAlpha(p.delta, 0.3);
  ctx.fillRect(c1 - colW / 2, yTotA, colW, yBadA - yTotA);
  ctx.strokeStyle = p.ink2;
  ctx.lineWidth = 1;
  ctx.strokeRect(c1 - colW / 2, yTotA, colW, y0 - yTotA);

  // Column 2: U - L breakdown (badSum in eps, goodSum in delta) + proofBound tick
  const yBadS = bPlot.py(badSum);
  ctx.fillStyle = withAlpha(p.eps, 0.75);
  ctx.fillRect(c2 - colW / 2, yBadS, colW, y0 - yBadS);
  const yDiff = bPlot.py(badSum + goodSum);
  ctx.fillStyle = withAlpha(p.delta, 0.65);
  ctx.fillRect(c2 - colW / 2, yDiff, colW, yBadS - yDiff);
  ctx.strokeStyle = p.ink2;
  ctx.strokeRect(c2 - colW / 2, yDiff, colW, y0 - yDiff);

  // Theoretical proof bound horizontal marker on column 2
  const yBound = bPlot.py(Math.min(1.04, proofBound));
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(c2 - colW * 0.72, yBound);
  ctx.lineTo(c2 + colW * 0.72, yBound);
  ctx.stroke();
  ctx.setLineDash([]);

  // Bottom column captions
  ctx.font = `600 ${narrow ? 10 : 11}px ${p.fontUi}`;
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = p.ink;
  ctx.fillText('שטח', c1, barBox.y + barBox.h + 6);
  ctx.direction = 'ltr';
  ctx.fillText('U − L', c2, barBox.y + barBox.h + 6);

  ctx.restore();
  drawPanelTitle(ctx, barBox, 'פיצול רעות / טובות', p, narrow, false);
}

export default function LebesgueOsc(props: LebesgueOscProps) {
  const mode: FigureMode = props.mode === 'proof' ? 'proof' : 'osc';
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');
  const [dragging, setDragging] = useState(false);

  // Track user-only Thomae rational & irrational visits for the comparison task
  const thomaeVisits = useRef<{ rat: boolean; irr: boolean }>({ rat: false, irr: false });
  // Keep latest main plot box for pointer hit-testing & coordinate mapping
  const mainPlotRef = useRef<Plot | null>(null);

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const pr = PRESETS[s.preset];
  const oscRes = mode === 'osc' ? ballOscillation(s.preset, s.ax, s.ay, s.delta) : null;
  const decomp = mode === 'proof' ? lebesgueDecomposition(s.preset, s.n, s.eps) : null;

  /** Student-driven updates only: checks and marks guided tasks. Text steps NEVER call this. */
  const userSet = (patch: Partial<State>) => {
    const nextPreset: PresetId =
      patch.preset && patch.preset in PRESETS ? patch.preset : s.preset;
    const next: State = {
      preset: nextPreset,
      ax: clamp(patch.ax ?? s.ax, 0, 1),
      ay: clamp(patch.ay ?? s.ay, 0, 1),
      delta: clamp(patch.delta ?? s.delta, DELTA_MIN, DELTA_MAX),
      n: Math.round(clamp(patch.n ?? s.n, N_MIN, N_MAX)),
      eps: clamp(patch.eps ?? s.eps, EPS_MIN, EPS_MAX),
    };
    setS(next);

    const id = props.id;
    if (mode === 'osc') {
      const res = ballOscillation(next.preset, next.ax, next.ay, next.delta);
      if (
        has('parabola-osc') &&
        next.preset === 'parabola' &&
        res.exactOsc === 1 &&
        next.delta <= 0.05 + 1e-9
      ) {
        markTask(`${id}:parabola-osc`);
      }
      if (has('spike-center') && next.preset === 'spike' && res.exactOsc === 1) {
        markTask(`${id}:spike-center`);
      }
      if (has('thomae-compare') && next.preset === 'thomae') {
        if (res.exactOsc > 0) thomaeVisits.current.rat = true;
        else thomaeVisits.current.irr = true;
        if (thomaeVisits.current.rat && thomaeVisits.current.irr) {
          markTask(`${id}:thomae-compare`);
        }
      }
    } else {
      const dec = lebesgueDecomposition(next.preset, next.n, next.eps);
      if (
        has('thomae-shrink') &&
        next.preset === 'thomae' &&
        next.eps <= 0.25 + 1e-9 &&
        dec.diff < 0.35
      ) {
        markTask(`${id}:thomae-shrink`);
      }
      if (
        has('dirichlet-stuck') &&
        next.preset === 'dirichlet' &&
        next.n >= 20 &&
        Math.abs(dec.diff - 1) < 1e-6
      ) {
        markTask(`${id}:dirichlet-stuck`);
      }
    }
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          const preset: PresetId =
            typeof st.preset === 'string' && st.preset in PRESETS
              ? (st.preset as PresetId)
              : prev.preset;
          return {
            preset,
            ax: typeof st.ax === 'number' ? clamp(st.ax, 0, 1) : prev.ax,
            ay: typeof st.ay === 'number' ? clamp(st.ay, 0, 1) : prev.ay,
            delta: typeof st.delta === 'number' ? clamp(st.delta, DELTA_MIN, DELTA_MAX) : prev.delta,
            n: typeof st.n === 'number' ? Math.round(clamp(st.n, N_MIN, N_MAX)) : prev.n,
            eps: typeof st.eps === 'number' ? clamp(st.eps, EPS_MIN, EPS_MAX) : prev.eps,
          };
        });
      }),
    [props.id],
  );

  const describe = () => {
    if (mode === 'osc' && oscRes) {
      return `הפונקציה ${pr.formula} על [0,1]². נקודת הבדיקה a = (${fmtNum(s.ax)}, ${fmtNum(s.ay)}), רדיוס δ = ${fmtNum(s.delta, 2)}. ערך בנקודה f(a) = ${fmtNum(oscRes.valueAtA)}, סופרמום ${fmtNum(oscRes.sup)}, אינפימום ${fmtNum(oscRes.inf)}, תנודה מקומית ω = ${fmtNum(oscRes.omega)}, תנודה בנקודה o(f, a) = ${fmtNum(oscRes.exactOsc)}.`;
    }
    if (decomp) {
      return `הפונקציה ${pr.formula} בחלוקה ${s.n}×${s.n} עם סף ε = ${fmtNum(s.eps, 2)}. ${decomp.badCount} תיבות רעות (שטח ${fmtNum(decomp.badArea)}), ${decomp.goodCount} תיבות טובות (שטח ${fmtNum(decomp.goodArea)}). U − L = ${fmtNum(decomp.diff)} = ${fmtNum(decomp.badSum)} + ${fmtNum(decomp.goodSum)}.`;
    }
    return '';
  };

  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 250);
    return () => clearTimeout(t);
  }, [s]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 460;
    const leftPad = narrow ? 34 : 42;
    const topPad = 24;
    const botPad = 26;
    const gap = narrow ? 34 : 46;
    const sideW = narrow ? 78 : 112;
    const rightPad = narrow ? 10 : 16;

    // Make main Q = [0, 1]² box as square as possible so circles look circular
    const availW = Math.max(120, view.w - leftPad - gap - sideW - rightPad);
    const availH = Math.max(120, view.h - topPad - botPad);
    const side = Math.min(availW, availH);
    const mainBox: Box = {
      x: leftPad,
      y: topPad + (availH - side) / 2,
      w: side,
      h: side,
    };

    const ticks = [0, 0.25, 0.5, 0.75, 1];
    const mainPlot = makePlot(
      mainBox,
      { min: 0, max: 1, ticks, format: (v) => fmtNum(v, 2) },
      { min: 0, max: 1, ticks, format: (v) => fmtNum(v, 2) },
    );
    mainPlotRef.current = mainPlot;

    const sideBox: Box = {
      x: mainBox.x + mainBox.w + gap,
      y: mainBox.y,
      w: Math.max(54, view.w - (mainBox.x + mainBox.w + gap) - rightPad),
      h: mainBox.h,
    };

    if (mode === 'osc' && oscRes) {
      drawPresetBackground(ctx, mainPlot, s.preset, p);
      drawAxes(ctx, mainPlot, p, { grid: false });

      // Close top & right border of Q = [0, 1]²
      ctx.save();
      ctx.strokeStyle = p.ink2;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(mainBox.x, mainBox.y, mainBox.w, mainBox.h);

      // Draw open ball B(a, δ) ∩ Q clipped to Q
      ctx.beginPath();
      ctx.rect(mainBox.x, mainBox.y, mainBox.w, mainBox.h);
      ctx.clip();

      const sx = mainPlot.px(s.ax);
      const sy = mainPlot.py(s.ay);
      const radPx = s.delta * mainBox.w;

      ctx.fillStyle = withAlpha(p.delta, 0.18);
      ctx.beginPath();
      ctx.arc(sx, sy, radPx, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = p.delta;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(sx, sy, radPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Probe point a = (ax, ay)
      const handleColor = oscRes.exactOsc > 1e-6 ? p.eps : p.limit;
      ctx.save();
      ctx.fillStyle = withAlpha(handleColor, 0.25);
      ctx.beginPath();
      ctx.arc(sx, sy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = handleColor;
      ctx.strokeStyle = p.paper;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Label 'a' near probe point
      ctx.font = `700 12px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = sx > mainBox.x + mainBox.w - 28 ? 'right' : 'left';
      ctx.textBaseline = sy < mainBox.y + 22 ? 'top' : 'bottom';
      ctx.fillStyle = p.ink;
      const dxLabel = sx > mainBox.x + mainBox.w - 28 ? -10 : 10;
      const dyLabel = sy < mainBox.y + 22 ? 8 : -8;
      ctx.fillText('a', sx + dxLabel, sy + dyLabel);
      ctx.restore();

      drawPanelTitle(ctx, mainBox, 'התיבה Q = [0,1]² והכדור B(a, δ)', p, narrow, true);
      drawOscGauge(
        ctx,
        sideBox,
        oscRes.sup,
        oscRes.inf,
        oscRes.valueAtA,
        oscRes.exactOsc,
        p,
        narrow,
      );
    } else if (decomp) {
      // Proof mode: draw all subboxes of P_n shaded as bad (eps) or good (delta)
      ctx.save();
      ctx.beginPath();
      ctx.rect(mainBox.x, mainBox.y, mainBox.w, mainBox.h);
      ctx.clip();

      for (const b of decomp.boxes) {
        const rx = mainPlot.px(b.x0);
        const ry = mainPlot.py(b.y1);
        const rw = mainPlot.px(b.x1) - rx;
        const rh = mainPlot.py(b.y0) - ry;
        ctx.fillStyle = b.isBad ? withAlpha(p.eps, 0.3) : withAlpha(p.delta, 0.14);
        ctx.fillRect(rx, ry, rw, rh);

        ctx.strokeStyle = b.isBad ? withAlpha(p.eps, 0.65) : withAlpha(p.rule, 0.85);
        ctx.lineWidth = b.isBad ? 1.1 : 0.65;
        ctx.strokeRect(rx, ry, rw, rh);
      }

      // Overlay B_ε cleanly
      if (s.preset === 'parabola') {
        ctx.strokeStyle = p.ink;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let i = 0; i <= 120; i++) {
          const xv = i / 120;
          const sx = mainPlot.px(xv);
          const sy = mainPlot.py(xv * xv);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      } else if (s.preset === 'thomae') {
        ctx.strokeStyle = p.eps;
        ctx.lineWidth = 2;
        for (const ln of decomp.thomaeLines) {
          const sx = mainPlot.px(ln.x);
          ctx.beginPath();
          ctx.moveTo(sx, mainBox.y);
          ctx.lineTo(sx, mainBox.y + mainBox.h);
          ctx.stroke();
        }
      } else if (s.preset === 'dirichlet') {
        ctx.strokeStyle = withAlpha(p.eps, 0.45);
        ctx.lineWidth = 1;
        for (let k = -mainBox.h; k < mainBox.w; k += 14) {
          ctx.beginPath();
          ctx.moveTo(mainBox.x + k, mainBox.y);
          ctx.lineTo(mainBox.x + k + mainBox.h, mainBox.y + mainBox.h);
          ctx.stroke();
        }
      }
      ctx.restore();

      drawAxes(ctx, mainPlot, p, { grid: false });
      ctx.save();
      ctx.strokeStyle = p.ink2;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(mainBox.x, mainBox.y, mainBox.w, mainBox.h);
      ctx.restore();

      drawPanelTitle(ctx, mainBox, 'חלוקת Q לתיבות רעות וטובות', p, narrow, true);
      drawProofBars(
        ctx,
        sideBox,
        decomp.badArea,
        decomp.goodArea,
        decomp.badSum,
        decomp.goodSum,
        decomp.proofBound,
        p,
        narrow,
      );
    }
  };

  const aspect = 1.48;
  const { canvasRef, invalidate } = useFigureCanvas(draw, {
    worldWidth: aspect,
    worldHeight: 1,
    animate: false,
  });
  useEffect(invalidate, [s, mode]);

  /** Maps a pointer event on the canvas to (ax, ay) ∈ [0, 1]² with gentle landmark snapping. */
  const moveProbeFromPointer = (e: PointerEvent) => {
    const plot = mainPlotRef.current;
    const canvas = canvasRef.current;
    if (!plot || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const { box } = plot;
    let x = clamp((sx - box.x) / box.w, 0, 1);
    let y = clamp(1 - (sy - box.y) / box.h, 0, 1);

    // Gentle magnetic snap to key landmarks so dragging lands cleanly on exact discontinuities
    if (s.preset === 'parabola') {
      if (Math.abs(y - x * x) < 0.03) y = x * x;
    } else if (s.preset === 'spike') {
      if (Math.hypot(x - 0.5, y - 0.5) < 0.05) {
        x = 0.5;
        y = 0.5;
      }
    } else if (s.preset === 'thomae') {
      const snaps = [0, 0.25, 1 / 3, 0.375, 0.5, 2 / 3, 0.75, 1];
      for (const qx of snaps) {
        if (Math.abs(x - qx) < 0.018) {
          x = qx;
          break;
        }
      }
    }
    userSet({ ax: x, ay: y });
  };

  const onPointerDown = (e: PointerEvent) => {
    if (mode !== 'osc') return;
    const plot = mainPlotRef.current;
    const canvas = canvasRef.current;
    if (!plot || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const { box } = plot;
    if (sx < box.x - 12 || sx > box.x + box.w + 12 || sy < box.y - 12 || sy > box.y + box.h + 12) {
      return;
    }
    setDragging(true);
    canvas.setPointerCapture?.(e.pointerId);
    moveProbeFromPointer(e);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (mode !== 'osc' || !dragging) return;
    moveProbeFromPointer(e);
  };

  const onPointerUp = () => {
    if (dragging) setDragging(false);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (mode === 'osc') {
      const step = 0.02;
      if (e.shiftKey && (e.key === 'ArrowRight' || e.key === 'ArrowUp')) {
        e.preventDefault();
        userSet({ delta: clamp(s.delta + 0.01, DELTA_MIN, DELTA_MAX) });
      } else if (e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowDown')) {
        e.preventDefault();
        userSet({ delta: clamp(s.delta - 0.01, DELTA_MIN, DELTA_MAX) });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        userSet({ ax: clamp(s.ax + step, 0, 1) });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        userSet({ ax: clamp(s.ax - step, 0, 1) });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        userSet({ ay: clamp(s.ay + step, 0, 1) });
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        userSet({ ay: clamp(s.ay - step, 0, 1) });
      }
    } else {
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault();
        userSet({ n: Math.min(N_MAX, s.n + 1) });
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault();
        userSet({ n: Math.max(N_MIN, s.n - 1) });
      }
    }
  };

  const defaultPresets: PresetId[] =
    mode === 'osc' ? ['parabola', 'spike', 'thomae', 'dirichlet'] : ['parabola', 'thomae', 'dirichlet'];
  const offered = (props.presets ?? defaultPresets).filter((id) => id in PRESETS);

  const ratX = s.preset === 'thomae' ? recognizeRational(s.ax) : null;
  const axText = ratX ? `${ratX.p}/${ratX.q}` : fmtNum(s.ax, 3);

  const readout =
    mode === 'osc' && oscRes ? (
      <>
        <span data-readout="preset">
          <Q>{pr.formula}</Q> — {pr.discSummaryHe}
        </span>
        <span data-readout="point">
          נקודה <Q>{`a = (${axText}, ${fmtNum(s.ay, 2)})`}</Q>, רדיוס{' '}
          <Q>{`δ = ${fmtNum(s.delta, 2)}`}</Q>, ערך בנקודה <Q>{`f(a) = ${fmtNum(oscRes.valueAtA)}`}</Q>
        </span>
        <span data-readout="ball">
          בכדור <Q>{'B(a, δ) ∩ Q'}</Q>: <Q>{`sup = ${fmtNum(oscRes.sup)}`}</Q>,{' '}
          <Q>{`inf = ${fmtNum(oscRes.inf)}`}</Q>, תנודה מקומית{' '}
          <Q>{`ω(f, a, δ) = ${fmtNum(oscRes.omega)}`}</Q>
        </span>
        <span data-readout="osc">
          תנודה מדויקת בנקודה: <Q>{`o(f, a) = ${fmtNum(oscRes.exactOsc)}`}</Q> (
          {oscRes.exactOsc === 0 ? 'רציפה בנקודה' : 'אי-רציפה בנקודה'})
        </span>
      </>
    ) : decomp ? (
      <>
        <span data-readout="preset">
          <Q>{pr.formula}</Q> —{' '}
          {pr.isIntegrable ? 'אינטגרבילית לפי משפט לבג' : 'אינה אינטגרבילית לפי משפט לבג'}
        </span>
        <span data-readout="bad">
          תיבות רעות (פוגשות ב-<Q>{'B_ε'}</Q>): <Q>{`${decomp.badCount}/${decomp.totalCount}`}</Q>,
          שטח <Q>{fmtNum(decomp.badArea)}</Q>, תרומה <Q>{fmtNum(decomp.badSum)}</Q>
        </span>
        <span data-readout="good">
          תיבות טובות (תנודה <Q>{`< ${fmtNum(s.eps, 2)}`}</Q>):{' '}
          <Q>{`${decomp.goodCount}/${decomp.totalCount}`}</Q>, שטח{' '}
          <Q>{fmtNum(decomp.goodArea)}</Q>, תרומה <Q>{fmtNum(decomp.goodSum)}</Q>
        </span>
        <span data-readout="diff">
          <Q>{`U(f, P_{${s.n}}) − L(f, P_{${s.n}}) = ${fmtNum(decomp.badSum)} + ${fmtNum(decomp.goodSum)} = ${fmtNum(decomp.diff)}`}</Q>{' '}
          (חסם ההוכחה: <Q>{fmtNum(decomp.proofBound)}</Q>)
        </span>
      </>
    ) : null;

  const controls =
    mode === 'osc' ? (
      <>
        {offered.length > 1 && (
          <div class="group" role="group" aria-label="פונקציה">
            {offered.map((id) => (
              <Toggle
                key={id}
                label={PRESETS[id].chip}
                on={s.preset === id}
                onChange={() => userSet({ preset: id })}
              />
            ))}
          </div>
        )}
        <div class="group" role="group" aria-label="נקודות לדוגמה">
          {s.preset === 'parabola' && (
            <>
              <Toggle
                label="על הפרבולה (0.5, 0.25)"
                on={Math.abs(s.ay - s.ax * s.ax) < 1e-6}
                onChange={() => userSet({ ax: 0.5, ay: 0.25 })}
              />
              <Toggle
                label="מחוץ לפרבולה (0.35, 0.6)"
                on={Math.abs(s.ax - 0.35) < 1e-6 && Math.abs(s.ay - 0.6) < 1e-6}
                onChange={() => userSet({ ax: 0.35, ay: 0.6 })}
              />
            </>
          )}
          {s.preset === 'spike' && (
            <>
              <Toggle
                label="מרכז (0.5, 0.5)"
                on={Math.hypot(s.ax - 0.5, s.ay - 0.5) < 1e-6}
                onChange={() => userSet({ ax: 0.5, ay: 0.5 })}
              />
              <Toggle
                label="מחוץ למרכז (0.25, 0.6)"
                on={Math.hypot(s.ax - 0.25, s.ay - 0.6) < 1e-6}
                onChange={() => userSet({ ax: 0.25, ay: 0.6 })}
              />
            </>
          )}
          {s.preset === 'thomae' && (
            <>
              <Toggle
                label="רציונלי x = ½"
                on={Math.abs(s.ax - 0.5) < 1e-6}
                onChange={() => userSet({ ax: 0.5, ay: 0.5 })}
              />
              <Toggle
                label="רציונלי x = ⅜"
                on={Math.abs(s.ax - 0.375) < 1e-6}
                onChange={() => userSet({ ax: 0.375, ay: 0.5 })}
              />
              <Toggle
                label="אי-רציונלי x = √2/2"
                on={Math.abs(s.ax - Math.SQRT1_2) < 1e-6}
                onChange={() => userSet({ ax: Math.SQRT1_2, ay: 0.5 })}
              />
            </>
          )}
          {s.preset === 'dirichlet' && (
            <>
              <Toggle
                label="נקודה רציונלית (½, ½)"
                on={Math.abs(s.ax - 0.5) < 1e-6 && Math.abs(s.ay - 0.5) < 1e-6}
                onChange={() => userSet({ ax: 0.5, ay: 0.5 })}
              />
              <Toggle
                label="נקודה אי-רציונלית"
                on={Math.abs(s.ax - Math.SQRT1_2) < 1e-6}
                onChange={() => userSet({ ax: Math.SQRT1_2, ay: Math.PI / 4 })}
              />
            </>
          )}
        </div>
        <Slider
          label="רדיוס הכדור δ"
          value={s.delta}
          min={DELTA_MIN}
          max={DELTA_MAX}
          step={0.01}
          format={(v) => fmtNum(v, 2)}
          onChange={(v) => userSet({ delta: v })}
        />
      </>
    ) : (
      <>
        {offered.length > 1 && (
          <div class="group" role="group" aria-label="פונקציה">
            {offered.map((id) => (
              <Toggle
                key={id}
                label={PRESETS[id].chip}
                on={s.preset === id}
                onChange={() => userSet({ preset: id })}
              />
            ))}
          </div>
        )}
        <Slider
          label="מספר חלוקות בכל ציר n"
          value={s.n}
          min={N_MIN}
          max={N_MAX}
          step={1}
          format={(v) => String(Math.round(v))}
          onChange={(v) => userSet({ n: Math.round(v) })}
        />
        <Slider
          label="סף התנודה ε"
          value={s.eps}
          min={EPS_MIN}
          max={EPS_MAX}
          step={0.05}
          format={(v) => fmtNum(v, 2)}
          onChange={(v) => userSet({ eps: v })}
        />
      </>
    );

  return (
    <SimShell
      fig={props.id}
      label={
        mode === 'osc'
          ? `איור חי: מדידת התנודה המקומית ω(f, a, δ) והתנודה הנקודתית o(f, a) על התיבה [0,1]². גררו את הנקודה a, בחרו פונקציה או שנו את הרדיוס δ. ${describe()}`
          : `איור חי: פירוק החלוקה בהוכחת משפט לבג לתיבות רעות (הפוגשות ב-B_ε) ולתיבות טובות (בעלות תנודה קטנה מ-ε). ${describe()}`
      }
      canvasRef={canvasRef}
      aspect={aspect}
      live={live}
      tasks={tasks}
      cursor={mode === 'osc' ? (dragging ? 'grabbing' : 'grab') : 'default'}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onReset={() => {
        thomaeVisits.current = { rat: false, irr: false };
        setS(fresh(props));
      }}
      readout={readout}
      controls={controls}
    />
  );
}
