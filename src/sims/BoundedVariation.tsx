/**
 * Lesson 8.1's live figure: functions of bounded variation, partition variation sums V(f, P),
 * harmonic divergence of x sin(π/(2x)), and the Jordan decomposition f(x) = g(x) − h(x).
 *
 * - Top (or sole) panel: graph of f(x) on [a, b], partition points x₀ < … < xₙ, polygonal secants,
 *   and vertical jump segments showing each |f(x_i) − f(x_{i−1})| summed in V(f, P).
 * - Optional bottom panel (when showJordan is enabled): the two non-decreasing Jordan curves
 *   g(x) = V_a^x(f) (solid) and h(x) = g(x) − f(x) (dashed). For the non-BV preset x sin(π/(2x)),
 *   shows the discrete partition cumulative curves g_P and h_P growing without bound.
 *
 * All mathematics comes from src/math/bounded-variation.ts. Static canvas (animate: false),
 * theme colours from readPalette, no English words on canvas or UI.
 */

import { useEffect, useState } from 'preact/hooks';
import { scripted } from './core/scripted';
import {
  PRESETS,
  TWO_PI,
  fmtNum,
  partitionCumulative,
  peakPartitionXSin,
  uniformPartition,
  variationSum,
  type Preset,
  type PresetId,
} from '~/math/bounded-variation';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo, type Palette } from './core/canvas';
import { withAlpha } from './core/ink';
import { drawAxes, insetBox, makePlot, type Plot } from './core/plot';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'sin-exact': `ב-${ltr('f(x) = sin x')} על ${ltr('[0, 2π]')}: הגדילו את ${ltr('n')} עד שסכום ההשתנות ${ltr('V(f, P)')} יגיע ל-${ltr('4')} (למשל ${ltr('n = 4')}).`,
  'xsin-grow': `ב-${ltr('f(x) = x sin(π/(2x))')}: עברו לחלוקת השיאים והגדילו את ${ltr('n')} עד ש-${ltr('V(f, P) > 3.5')}.`,
  'x2sin-bound': `ב-${ltr('f(x) = x² sin(1/x)')}: הגדילו ל-${ltr('n ≥ 40')} ובדקו ש-${ltr('V(f, P)')} נשאר מתחת לחסם הליפשיצי ${ltr('3')}.`,
  'jordan-sin': `הציגו את פירוק ז׳ורדן של ${ltr('sin x')} ובדקו ש-${ltr('g')} ו-${ltr('h')} עולות עם ${ltr('g(2π) = 4')}.`,
  'jordan-sqrt': `הציגו את פירוק ז׳ורדן של ${ltr('√x')} וראו ש-${ltr('g(x) = √x')} ו-${ltr('h(x) = 0')} זהותית.`,
};

const N_MIN = 1;
const N_MAX = 120;

interface State {
  preset: PresetId;
  n: number;
  showJordan: boolean;
  peakMode: boolean;
}

export interface BoundedVariationProps {
  id: string;
  preset?: PresetId;
  presets?: PresetId[];
  n?: number;
  showJordan?: boolean;
  peakMode?: boolean;
  tasks?: string[];
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const num = (x: number) => {
  if (!Number.isFinite(x)) return '∞';
  const v = Math.abs(x) < 1e-9 ? 0 : Number(x.toFixed(3));
  return fmtNum(v);
};

function fresh(p: BoundedVariationProps): State {
  const preset: PresetId = p.preset && p.preset in PRESETS ? p.preset : 'sin';
  return {
    preset,
    n: Math.round(clamp(typeof p.n === 'number' ? p.n : 1, N_MIN, N_MAX)),
    showJordan: Boolean(p.showJordan),
    peakMode: Boolean(p.peakMode) && preset === 'xsin',
  };
}

const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{scripted(p.children)}</bdi>
  </b>
);

function xTicksFor(pr: Preset): { ticks?: number[]; format?: (v: number) => string } {
  if (pr.id === 'sin') {
    return {
      ticks: [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2, TWO_PI],
      format: (v: number) => {
        if (Math.abs(v) < 1e-6) return '0';
        if (Math.abs(v - Math.PI / 2) < 1e-6) return 'π/2';
        if (Math.abs(v - Math.PI) < 1e-6) return 'π';
        if (Math.abs(v - (3 * Math.PI) / 2) < 1e-6) return '3π/2';
        if (Math.abs(v - TWO_PI) < 1e-6) return '2π';
        return num(v);
      },
    };
  }
  if (pr.id === 'cubic') {
    return { ticks: [-2, -1, 0, 1, 2], format: (v) => fmtNum(v) };
  }
  return { ticks: [0, 0.25, 0.5, 0.75, 1], format: (v) => fmtNum(v) };
}

/** Draws y = f(x) with quadratic node density near a when the function oscillates near a (xsin, x2sin). */
function drawDenseFunction(
  ctx: CanvasRenderingContext2D,
  plot: Plot,
  pr: Preset,
  color: string,
  width: number,
) {
  const { box } = plot;
  const denseNearZero = pr.id === 'xsin' || pr.id === 'x2sin';
  const samples = denseNearZero ? 900 : 320;
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y - 2, box.w, box.h + 4);
  ctx.clip();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const frac = denseNearZero ? u * u : u;
    const xv = pr.a + (pr.b - pr.a) * frac;
    const yv = pr.f(xv);
    const sx = plot.px(xv);
    const sy = plot.py(yv);
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.stroke();
  ctx.restore();
}

function drawPolyline(
  ctx: CanvasRenderingContext2D,
  plot: Plot,
  xs: readonly number[],
  ys: readonly number[],
  color: string,
  width: number,
  dash: number[] = [],
) {
  const { box } = plot;
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y - 2, box.w, box.h + 4);
  ctx.clip();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.setLineDash(dash);
  ctx.beginPath();
  for (let i = 0; i < xs.length; i++) {
    const sx = plot.px(xs[i]);
    const sy = plot.py(ys[i]);
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.stroke();
  ctx.restore();
}

function drawPanelTitle(
  ctx: CanvasRenderingContext2D,
  box: { x: number; y: number; w: number; h: number },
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
  const inset = avoidTools ? 82 : 0;
  ctx.fillText(text, box.x + box.w - inset, box.y - 5, Math.max(40, box.w - inset));
  ctx.restore();
}

export default function BoundedVariation(props: BoundedVariationProps) {
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const pr = PRESETS[s.preset];
  const usePeaks = s.preset === 'xsin' && s.peakMode;
  const partition = usePeaks ? peakPartitionXSin(s.n) : uniformPartition(pr.a, pr.b, s.n);
  const vSum = variationSum(pr.f, partition);
  const cum = partitionCumulative(pr.f, partition);
  const gEnd = pr.isBV ? pr.g(pr.b) : cum.gs[cum.gs.length - 1];
  const hEnd = pr.isBV ? pr.h(pr.b) : cum.hs[cum.hs.length - 1];

  /** Student-driven updates only: checks and marks guided tasks. Text steps never call this. */
  const userSet = (patch: Partial<State>) => {
    const nextPreset: PresetId = patch.preset && patch.preset in PRESETS ? patch.preset : s.preset;
    const nextN = Math.round(clamp(patch.n ?? s.n, N_MIN, N_MAX));
    const nextShowJordan = patch.showJordan ?? s.showJordan;
    const nextPeakMode =
      nextPreset === 'xsin' ? (patch.peakMode ?? (patch.preset && patch.preset !== s.preset ? false : s.peakMode)) : false;
    const next: State = {
      preset: nextPreset,
      n: nextN,
      showJordan: nextShowJordan,
      peakMode: nextPeakMode,
    };
    setS(next);

    const np = PRESETS[next.preset];
    const nextPart = next.preset === 'xsin' && next.peakMode ? peakPartitionXSin(next.n) : uniformPartition(np.a, np.b, next.n);
    const nextV = variationSum(np.f, nextPart);
    const id = props.id;

    if (has('sin-exact') && next.preset === 'sin' && Math.abs(nextV - 4) < 0.01) {
      markTask(`${id}:sin-exact`);
    }
    if (has('xsin-grow') && next.preset === 'xsin' && next.peakMode && nextV > 3.5) {
      markTask(`${id}:xsin-grow`);
    }
    if (has('x2sin-bound') && next.preset === 'x2sin' && next.n >= 40 && nextV < 3) {
      markTask(`${id}:x2sin-bound`);
    }
    if (has('jordan-sin') && next.preset === 'sin' && next.showJordan) {
      markTask(`${id}:jordan-sin`);
    }
    if (has('jordan-sqrt') && next.preset === 'sqrt' && next.showJordan) {
      markTask(`${id}:jordan-sqrt`);
    }
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          const preset: PresetId =
            typeof st.preset === 'string' && st.preset in PRESETS ? (st.preset as PresetId) : prev.preset;
          const n = typeof st.n === 'number' ? Math.round(clamp(st.n, N_MIN, N_MAX)) : prev.n;
          const showJordan = typeof st.showJordan === 'boolean' ? st.showJordan : prev.showJordan;
          const peakMode =
            preset === 'xsin'
              ? typeof st.peakMode === 'boolean'
                ? st.peakMode
                : preset === prev.preset
                  ? prev.peakMode
                  : false
              : false;
          return { preset, n, showJordan, peakMode };
        });
      }),
    [props.id],
  );

  const describe = () => {
    const exactStr = pr.isBV
      ? pr.exactClosedForm
        ? `ההשתנות המדויקת היא ${num(pr.exactVariation)}`
        : `ההשתנות סופית (בערך ${num(pr.exactVariation)}, חסומה על ידי ${pr.analyticalBound})`
      : 'ההשתנות אינסופית (אינה בעלת השתנות חסומה)';
    const modeStr = usePeaks ? 'חלוקת שיאים' : 'חלוקה אחידה';
    const jordanStr = s.showJordan
      ? pr.isBV
        ? ` מוצג פירוק ז׳ורדן: g(${num(pr.b)}) = ${num(gEnd)}, h(${num(pr.b)}) = ${num(hEnd)}.`
        : ' מוצגות העקומות המצטברות לחלוקה (אין פירוק ז׳ורדן סופי).'
      : '';
    return `הפונקציה ${pr.formula} על ${pr.domainText}. ${modeStr} עם n = ${s.n}: V(f, P) = ${num(vSum)}. ${exactStr}.${jordanStr}`;
  };

  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 250);
    return () => clearTimeout(t);
  }, [s]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 460;
    const xt = xTicksFor(pr);
    const leftPad = narrow ? 38 : 46;
    const rightPad = narrow ? 12 : 16;
    const topMargin = 24;
    const botMargin = 24;

    const topOuter = s.showJordan
      ? { x: 0, y: 0, w: view.w, h: view.h * 0.52 }
      : { x: 0, y: 0, w: view.w, h: view.h };

    const topBox = insetBox(topOuter, {
      l: leftPad,
      r: rightPad,
      t: topMargin,
      b: s.showJordan ? 22 : botMargin,
    });
    const topPlot = makePlot(
      topBox,
      { min: pr.a, max: pr.b, ...xt },
      { min: pr.yRange[0], max: pr.yRange[1] },
    );

    // Panel background
    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(topBox.x, topBox.y, topBox.w, topBox.h);
    ctx.restore();

    drawAxes(ctx, topPlot, p);

    // Zero baseline if inside range
    if (pr.yRange[0] < 0 && pr.yRange[1] > 0) {
      ctx.save();
      ctx.strokeStyle = withAlpha(p.ink3, 0.7);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(topBox.x, topPlot.py(0));
      ctx.lineTo(topBox.x + topBox.w, topPlot.py(0));
      ctx.stroke();
      ctx.restore();
    }

    // Exact function curve f(x)
    drawDenseFunction(ctx, topPlot, pr, p.curve, 2.2);

    // Vertical variation jumps |f(x_i) - f(x_{i-1})| and polygonal chords
    ctx.save();
    ctx.beginPath();
    ctx.rect(topBox.x, topBox.y - 2, topBox.w, topBox.h + 4);
    ctx.clip();

    const showSteps = partition.length <= 65;
    for (let i = 1; i < partition.length; i++) {
      const x0 = partition[i - 1];
      const x1 = partition[i];
      const y0 = cum.fs[i - 1];
      const y1 = cum.fs[i];
      const sx0 = topPlot.px(x0);
      const sx1 = topPlot.px(x1);
      const sy0 = topPlot.py(y0);
      const sy1 = topPlot.py(y1);

      if (showSteps && Math.abs(sy1 - sy0) > 0.5) {
        // Vertical bar at x1 showing |f(x_i) - f(x_{i-1})|: upward in limit, downward in eps
        ctx.strokeStyle = y1 >= y0 ? withAlpha(p.limit, 0.7) : withAlpha(p.eps, 0.75);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx1, sy0);
        ctx.lineTo(sx1, sy1);
        ctx.stroke();

        // Thin horizontal guide from (x_{i-1}, f(x_{i-1})) to (x_i, f(x_{i-1}))
        ctx.strokeStyle = withAlpha(p.ink3, 0.45);
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(sx0, sy0);
        ctx.lineTo(sx1, sy0);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Polygonal secant line along partition P
    ctx.strokeStyle = withAlpha(p.curve2, 0.85);
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    for (let i = 0; i < partition.length; i++) {
      const sx = topPlot.px(partition[i]);
      const sy = topPlot.py(cum.fs[i]);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Partition nodes (hollow/filled dots)
    const dotR = partition.length <= 25 ? 4 : partition.length <= 60 ? 2.6 : 1.7;
    ctx.fillStyle = p.curve2;
    ctx.strokeStyle = p.paper;
    ctx.lineWidth = 1.2;
    for (let i = 0; i < partition.length; i++) {
      const sx = topPlot.px(partition[i]);
      const sy = topPlot.py(cum.fs[i]);
      ctx.beginPath();
      ctx.arc(sx, sy, dotR, 0, TWO_PI);
      ctx.fill();
      if (dotR >= 2.5) ctx.stroke();
    }
    ctx.restore();

    drawPanelTitle(
      ctx,
      topBox,
      usePeaks ? 'גרף f(x) וחלוקת שיאים P' : 'גרף f(x) וחלוקה P',
      p,
      narrow,
      true,
    );

    // ---- BOTTOM PANEL: JORDAN DECOMPOSITION ----
    if (s.showJordan) {
      const botOuter = { x: 0, y: view.h * 0.52, w: view.w, h: view.h * 0.48 };
      const botBox = insetBox(botOuter, { l: leftPad, r: rightPad, t: 22, b: botMargin });

      // For xsin, auto-scale y max to fit current discrete g_P and h_P cleanly
      let yMin = pr.jordanRange[0];
      let yMax = pr.jordanRange[1];
      if (!pr.isBV) {
        const peakY = Math.max(2.5, gEnd, hEnd);
        yMin = -1.2;
        yMax = Math.ceil(peakY * 1.15);
      }

      const botPlot = makePlot(botBox, { min: pr.a, max: pr.b, ...xt }, { min: yMin, max: yMax });

      ctx.save();
      ctx.fillStyle = withAlpha(p.paper2, 0.35);
      ctx.fillRect(botBox.x, botBox.y, botBox.w, botBox.h);
      ctx.restore();

      drawAxes(ctx, botPlot, p);

      if (yMin < 0 && yMax > 0) {
        ctx.save();
        ctx.strokeStyle = withAlpha(p.ink3, 0.7);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(botBox.x, botPlot.py(0));
        ctx.lineTo(botBox.x + botBox.w, botPlot.py(0));
        ctx.stroke();
        ctx.restore();
      }

      if (pr.isBV) {
        // Exact Jordan curves g(x) = V_a^x(f) (solid limit) and h(x) = g(x) - f(x) (dashed delta)
        const samples = pr.id === 'x2sin' ? 400 : 280;
        const xs: number[] = [];
        const gs: number[] = [];
        const hs: number[] = [];
        for (let i = 0; i <= samples; i++) {
          const u = i / samples;
          const frac = pr.id === 'x2sin' ? u * u : u;
          const xv = pr.a + (pr.b - pr.a) * frac;
          xs.push(xv);
          gs.push(pr.g(xv));
          hs.push(pr.h(xv));
        }
        drawPolyline(ctx, botPlot, xs, gs, p.limit, 2.3);
        drawPolyline(ctx, botPlot, xs, hs, p.delta, 2.2, [6, 4]);

        // Direct curve end labels (LTR math)
        ctx.save();
        ctx.font = `600 ${narrow ? 10 : 11}px ${p.fontUi}`;
        ctx.direction = 'ltr';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = p.limit;
        const gyEnd = clamp(botPlot.py(pr.g(pr.b)) - 4, botBox.y + 12, botBox.y + botBox.h - 4);
        ctx.fillText('g(x)', botBox.x + botBox.w - 4, gyEnd);

        ctx.fillStyle = p.delta;
        const rawHy = botPlot.py(pr.h(pr.b)) + 13;
        const hyEnd =
          Math.abs(rawHy - gyEnd) < 14
            ? clamp(gyEnd + 15, botBox.y + 12, botBox.y + botBox.h - 2)
            : clamp(rawHy, botBox.y + 12, botBox.y + botBox.h - 2);
        ctx.fillText('h(x)', botBox.x + botBox.w - 4, hyEnd);
        ctx.restore();

        drawPanelTitle(ctx, botBox, 'פירוק ז׳ורדן: g (קו מלא) ו-h (מקווקו)', p, narrow);
      } else {
        // Non-BV: discrete cumulative curves g_P and h_P growing without bound
        drawPolyline(ctx, botPlot, cum.xs, cum.gs, p.limit, 2.2);
        drawPolyline(ctx, botPlot, cum.xs, cum.hs, p.delta, 2.0, [6, 4]);
        drawPanelTitle(ctx, botBox, 'מצטבר לחלוקה P — אין פירוק ז׳ורדן סופי (V = ∞)', p, narrow);
      }
    }
  };

  const aspect = s.showJordan ? 1.15 : 1.55;
  const { canvasRef, invalidate } = useFigureCanvas(draw, {
    worldWidth: aspect,
    worldHeight: 1,
    animate: false,
  });
  useEffect(invalidate, [s]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      userSet({ n: Math.min(N_MAX, s.n + 1) });
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      userSet({ n: Math.max(N_MIN, s.n - 1) });
    }
  };

  const offered = (props.presets ?? (['sin', 'cubic', 'sqrt', 'xsin', 'x2sin'] as PresetId[])).filter(
    (id) => id in PRESETS,
  );

  const readout = (
    <>
      <span data-readout="preset">
        <Q>{pr.formula}</Q> על <Q>{pr.domainText}</Q>
      </span>
      <span data-readout="vsum">
        סכום ההשתנות (<Q>{`n = ${s.n}`}</Q>): <Q>{`V(f, P) = ${num(vSum)}`}</Q>
      </span>
      <span data-readout="exact">
        {pr.isBV ? (
          pr.exactClosedForm ? (
            <>
              השתנות מדויקת: <Q>{`V_a^b(f) = ${num(pr.exactVariation)}`}</Q> (בעלת השתנות חסומה)
            </>
          ) : (
            <>
              השתנות סופית: <Q>{`V_0^1(f) ≈ ${num(pr.exactVariation)} ≤ ${pr.analyticalBound}`}</Q> (חסם ליפשיצי{' '}
              <Q>{`M = ${pr.analyticalBound}`}</Q>)
            </>
          )
        ) : (
          <>
            השתנות: <Q>{'V_0^1(f) = ∞'}</Q> (<strong>אינה</strong> בעלת השתנות חסומה)
          </>
        )}
      </span>
      {s.showJordan && (
        <span data-readout="jordan">
          {pr.isBV ? (
            <>
              פירוק ז׳ורדן בקצה הימני: <Q>{`g(${num(pr.b)}) = ${num(gEnd)}`}</Q>,{' '}
              <Q>{`h(${num(pr.b)}) = ${num(hEnd)}`}</Q>,{' '}
              <Q>{`g − h = ${num(gEnd - hEnd)} = f(${num(pr.b)})`}</Q>
            </>
          ) : (
            <>
              מצטבר לחלוקה <Q>{`P`}</Q>: <Q>{`g_P(1) = ${num(gEnd)}`}</Q>,{' '}
              <Q>{`h_P(1) = ${num(hEnd)}`}</Q> (מתבדר עם עידון החלוקה)
            </>
          )}
        </span>
      )}
    </>
  );

  const controls = (
    <>
      {offered.length > 1 && (
        <div class="group" role="group" aria-label="פונקציה">
          {offered.map((id) => (
            <Toggle
              key={id}
              label={<bdi dir="ltr">{PRESETS[id].chip}</bdi>}
              on={s.preset === id}
              onChange={() => userSet({ preset: id })}
            />
          ))}
        </div>
      )}
      <div class="group" role="group" aria-label="אפשרויות תצוגה">
        <Toggle
          label="פירוק ז׳ורדן g, h"
          on={s.showJordan}
          onChange={(v) => userSet({ showJordan: v })}
        />
        {s.preset === 'xsin' && (
          <Toggle
            label="חלוקת שיאים"
            on={s.peakMode}
            onChange={(v) => userSet({ peakMode: v })}
          />
        )}
      </div>
      <Slider
        label={usePeaks ? 'מספר שיאים n' : 'מספר תת-קטעים n'}
        value={s.n}
        min={N_MIN}
        max={N_MAX}
        step={1}
        format={(v) => String(Math.round(v))}
        onChange={(v) => userSet({ n: Math.round(v) })}
      />
    </>
  );

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: גרף הפונקציה, חלוקת הקטע וסכום ההשתנות V(f, P), עם אפשרות להצגת פירוק ז׳ורדן g ו-h. השתמשו במחוונים, בכפתורים או בחצים. ${describe()}`}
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
