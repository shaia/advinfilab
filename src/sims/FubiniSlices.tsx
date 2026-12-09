/**
 * Lesson 9.5 live figure: Fubini's theorem — slicing 2D domains in both orders ('slices' mode)
 * and visualizing the two classic subtleties of Fubini's theorem ('edge' mode):
 *   1. 'unbounded': f(x, y) = (x² − y²)/(x² + y²)² on (0, 1]² where both iterated integrals
 *      exist (+π/4 vs −π/4) because f is unbounded near (0, 0).
 *   2. 'badslice': f(1/2, y) = χ_Q(y), 0 elsewhere on [0, 1]², where the inner integral fails
 *      at x = 1/2 (L(1/2) = 0 < 1 = U(1/2)), yet f is integrable with ∫ L = ∫ U = 0.
 *
 * All mathematics comes from src/math/fubini.ts. Static canvas (animate: false),
 * theme colours from readPalette, no English words on canvas or UI.
 */

import { useEffect, useState } from 'preact/hooks';
import {
  BAD_SLICE_OUTER_LOWER,
  BAD_SLICE_OUTER_UPPER,
  DOMAIN_PRESETS,
  badSliceLowerSum,
  badSliceUpperSum,
  evaluateSlice,
  fmtNum,
  unboundedInnerX,
  unboundedInnerY,
  unboundedOuterDxDy,
  unboundedOuterDyDx,
  unboundedSupFromOrigin,
  type DomainPresetId,
  type EdgePresetId,
  type SliceOrder,
} from '~/math/fubini';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo, type Palette } from './core/canvas';
import { withAlpha } from './core/ink';
import { drawAxes, insetBox, makePlot, type Box, type Plot } from './core/plot';
import { scripted } from './core/scripted';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'swap-to-dydx': `במשולש עם ${ltr('e⁻ˣ²')}: החליפו את סדר החיתוך ל-${ltr('dy dx')} וראו שהאינטגרל הפנימי הופך לפונקציה הפשוטה ${ltr('x·e⁻ˣ²')}.`,
  'slide-triangle': `הזיזו את מיקום החתך ${ltr('x₀ ≥ 0.7')} וראו כיצד קטע החתך ${ltr('[0, x₀]')} ושטח החתך ${ltr('A(x₀)')} משתנים.`,
  'parabola-both': `עברו לתחום הפרבולה ${ltr('x² ≤ y ≤ x')} ובדקו חיתוך אופקי (${ltr('dx dy')}): שני הסדרים נותנים אותו ערך ${ltr('13/60')}.`,
  'unbounded-small-delta': `בדוגמה הלא-חסומה: הקטינו את ${ltr('δ ≤ 0.05')} וראו כיצד ${ltr('|f|')} גדל כ-${ltr('1/δ²')} בעוד שני האינטגרלים הנשנים שואפים ל-${ltr('+π/4')} ול-${ltr('−π/4')}.`,
  'inspect-badslice': `עברו לדוגמת "חתך רע" (${ltr('x = 1/2')}) והקטינו את ${ltr('δ ≤ 0.08')} כדי לראות ש-${ltr('U(f, P) = 2δ → 0')} אף ש-${ltr('L(1/2) = 0 < 1 = U(1/2)')}.`,
};

const S_MIN = 0.02;
const S_MAX = 0.98;
const DELTA_MIN = 0.02;
const DELTA_MAX = 0.45;

export type FubiniMode = 'slices' | 'edge';

interface State {
  preset: DomainPresetId;
  order: SliceOrder;
  s: number;
  edgePreset: EdgePresetId;
  delta: number;
}

export interface FubiniSlicesProps {
  id: string;
  mode?: FubiniMode;
  preset?: DomainPresetId;
  presets?: DomainPresetId[];
  order?: SliceOrder;
  s?: number;
  edgePreset?: EdgePresetId;
  edgePresets?: EdgePresetId[];
  delta?: number;
  tasks?: string[];
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function fresh(p: FubiniSlicesProps): State {
  const preset: DomainPresetId = p.preset && p.preset in DOMAIN_PRESETS ? p.preset : 'triangle';
  const order: SliceOrder = p.order === 'dydx' || p.order === 'dxdy' ? p.order : 'dxdy';
  const edgePreset: EdgePresetId = p.edgePreset === 'badslice' ? 'badslice' : 'unbounded';
  return {
    preset,
    order,
    s: clamp(typeof p.s === 'number' ? p.s : 0.45, S_MIN, S_MAX),
    edgePreset,
    delta: clamp(typeof p.delta === 'number' ? p.delta : 0.25, DELTA_MIN, DELTA_MAX),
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
  ctx.font = `600 ${narrow ? 10.5 : 11.5}px ${p.fontUi}`;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = p.ink;
  const inset = avoidTools ? 78 : 0;
  ctx.fillText(text, box.x + box.w - inset, box.y - 5, Math.max(40, box.w - inset));
  ctx.restore();
}

function drawAxisCornerLabel(ctx: CanvasRenderingContext2D, plot: Plot, xLabel: string, yLabel: string, p: Palette) {
  const { box } = plot;
  ctx.save();
  ctx.font = `600 11px ${p.fontUi}`;
  ctx.direction = 'ltr';
  ctx.fillStyle = p.ink2;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText(xLabel, box.x + box.w - 2, box.y + box.h - 3);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(yLabel, box.x + 4, box.y + 3);
  ctx.restore();
}

function drawSlicesMode(ctx: CanvasRenderingContext2D, view: { w: number; h: number }, p: Palette, s: State) {
  const pr = DOMAIN_PRESETS[s.preset];
  const sl = evaluateSlice(s.preset, s.order, s.s);
  const stacked = view.w < 430;
  const narrow = view.w < 500;
  const ticks01 = [0, 0.25, 0.5, 0.75, 1];
  const fmt01 = (v: number) => fmtNum(v, 2);

  const leftOuter: Box = stacked
    ? { x: 0, y: 0, w: view.w, h: view.h * 0.5 }
    : { x: 0, y: 0, w: view.w * 0.48, h: view.h };
  const rightOuter: Box = stacked
    ? { x: 0, y: view.h * 0.5, w: view.w, h: view.h * 0.5 }
    : { x: view.w * 0.48, y: 0, w: view.w * 0.52, h: view.h };

  const leftBox = insetBox(leftOuter, { l: 38, r: 14, t: 24, b: 24 });
  const rightBox = insetBox(rightOuter, { l: 42, r: 16, t: 24, b: 24 });

  const domPlot = makePlot(
    leftBox,
    { min: 0, max: 1, ticks: ticks01, format: fmt01 },
    { min: 0, max: 1, ticks: ticks01, format: fmt01 },
  );

  // ---- LEFT PANEL: 2D domain E + active slice ----
  ctx.save();
  ctx.fillStyle = withAlpha(p.paper2, 0.35);
  ctx.fillRect(leftBox.x, leftBox.y, leftBox.w, leftBox.h);
  ctx.restore();

  drawAxes(ctx, domPlot, p);

  // Fill region E = {(x,y) : yMin(x) <= y <= yMax(x), x in [0,1]}
  ctx.save();
  ctx.beginPath();
  ctx.rect(leftBox.x, leftBox.y, leftBox.w, leftBox.h);
  ctx.clip();

  const N = 120;
  ctx.beginPath();
  for (let i = 0; i <= N; i++) {
    const x = i / N;
    const [, yHi] = pr.yBounds(x);
    const sx = domPlot.px(x);
    const sy = domPlot.py(yHi);
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  for (let i = N; i >= 0; i--) {
    const x = i / N;
    const [yLo] = pr.yBounds(x);
    ctx.lineTo(domPlot.px(x), domPlot.py(yLo));
  }
  ctx.closePath();
  ctx.fillStyle = withAlpha(p.curve, 0.16);
  ctx.fill();
  ctx.strokeStyle = p.curve;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Faint guide line across [0, 1] at slice position s
  ctx.strokeStyle = withAlpha(p.ink3, 0.55);
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  if (s.order === 'dydx') {
    const sx = domPlot.px(sl.s);
    ctx.moveTo(sx, leftBox.y);
    ctx.lineTo(sx, leftBox.y + leftBox.h);
  } else {
    const sy = domPlot.py(sl.s);
    ctx.moveTo(leftBox.x, sy);
    ctx.lineTo(leftBox.x + leftBox.w, sy);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Highlighted slice segment inside E
  ctx.strokeStyle = p.limit;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  let p0x: number;
  let p0y: number;
  let p1x: number;
  let p1y: number;
  if (s.order === 'dydx') {
    p0x = domPlot.px(sl.s);
    p0y = domPlot.py(sl.lo);
    p1x = domPlot.px(sl.s);
    p1y = domPlot.py(sl.hi);
  } else {
    p0x = domPlot.px(sl.lo);
    p0y = domPlot.py(sl.s);
    p1x = domPlot.px(sl.hi);
    p1y = domPlot.py(sl.s);
  }
  ctx.moveTo(p0x, p0y);
  ctx.lineTo(p1x, p1y);
  ctx.stroke();

  // Endpoints of the slice segment
  ctx.fillStyle = p.limit;
  ctx.strokeStyle = p.paper;
  ctx.lineWidth = 1.5;
  for (const [ex, ey] of [
    [p0x, p0y],
    [p1x, p1y],
  ]) {
    ctx.beginPath();
    ctx.arc(ex, ey, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  drawAxisCornerLabel(ctx, domPlot, 'x', 'y', p);
  drawPanelTitle(
    ctx,
    leftBox,
    s.order === 'dydx' ? 'תחום E וחתך אנכי (x₀ קבוע)' : 'תחום E וחתך אופקי (y₀ קבוע)',
    p,
    narrow,
    stacked,
  );

  // ---- RIGHT PANEL: 1D slice function + shaded area A(s) ----
  const slicePlot = makePlot(
    rightBox,
    { min: 0, max: 1, ticks: ticks01, format: fmt01 },
    { min: pr.fRange[0], max: pr.fRange[1] },
  );

  ctx.save();
  ctx.fillStyle = withAlpha(p.paper2, 0.35);
  ctx.fillRect(rightBox.x, rightBox.y, rightBox.w, rightBox.h);
  ctx.restore();

  drawAxes(ctx, slicePlot, p);

  ctx.save();
  ctx.beginPath();
  ctx.rect(rightBox.x, rightBox.y - 2, rightBox.w, rightBox.h + 4);
  ctx.clip();

  // Full reference curve across [0, 1] (dashed faint)
  ctx.strokeStyle = withAlpha(p.curve2, 0.35);
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  for (let i = 0; i <= 120; i++) {
    const t = i / 120;
    const sx = slicePlot.px(t);
    const sy = slicePlot.py(sl.sliceFn(t));
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Shaded slice area A(s) on [lo, hi]
  if (sl.hi > sl.lo + 1e-6) {
    const M = 80;
    const yBase = slicePlot.py(0);
    ctx.beginPath();
    ctx.moveTo(slicePlot.px(sl.lo), yBase);
    for (let i = 0; i <= M; i++) {
      const t = sl.lo + ((sl.hi - sl.lo) * i) / M;
      ctx.lineTo(slicePlot.px(t), slicePlot.py(sl.sliceFn(t)));
    }
    ctx.lineTo(slicePlot.px(sl.hi), yBase);
    ctx.closePath();
    ctx.fillStyle = withAlpha(p.limit, 0.24);
    ctx.fill();

    // Solid curve over [lo, hi]
    ctx.strokeStyle = p.limit;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i <= M; i++) {
      const t = sl.lo + ((sl.hi - sl.lo) * i) / M;
      const sx = slicePlot.px(t);
      const sy = slicePlot.py(sl.sliceFn(t));
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();

    // Vertical boundary drops at lo and hi
    ctx.strokeStyle = withAlpha(p.limit, 0.8);
    ctx.lineWidth = 1.5;
    for (const bound of [sl.lo, sl.hi]) {
      ctx.beginPath();
      ctx.moveTo(slicePlot.px(bound), yBase);
      ctx.lineTo(slicePlot.px(bound), slicePlot.py(sl.sliceFn(bound)));
      ctx.stroke();
    }
  }

  // Area badge in upper-left of right panel (LTR math)
  const badge = s.order === 'dydx' ? `A(x₀) = ${fmtNum(sl.area, 3)}` : `A(y₀) = ${fmtNum(sl.area, 3)}`;
  ctx.font = `600 ${narrow ? 10.5 : 11.5}px ${p.fontUi}`;
  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = p.limit;
  ctx.fillText(badge, rightBox.x + 8, rightBox.y + 7);
  ctx.restore();

  drawAxisCornerLabel(ctx, slicePlot, s.order === 'dydx' ? 'y' : 'x', 'f', p);
  drawPanelTitle(
    ctx,
    rightBox,
    s.order === 'dydx' ? 'פרופיל f(x₀, y) ושטח A(x₀)' : 'פרופיל f(x, y₀) ושטח A(y₀)',
    p,
    narrow,
    !stacked,
  );
}

function drawEdgeMode(ctx: CanvasRenderingContext2D, view: { w: number; h: number }, p: Palette, s: State) {
  const stacked = view.w < 430;
  const narrow = view.w < 500;
  const ticks01 = [0, 0.25, 0.5, 0.75, 1];
  const fmt01 = (v: number) => fmtNum(v, 2);

  const leftOuter: Box = stacked
    ? { x: 0, y: 0, w: view.w, h: view.h * 0.5 }
    : { x: 0, y: 0, w: view.w * 0.5, h: view.h };
  const rightOuter: Box = stacked
    ? { x: 0, y: view.h * 0.5, w: view.w, h: view.h * 0.5 }
    : { x: view.w * 0.5, y: 0, w: view.w * 0.5, h: view.h };

  const leftBox = insetBox(leftOuter, { l: 42, r: 14, t: 24, b: 24 });
  const rightBox = insetBox(rightOuter, { l: 42, r: 16, t: 24, b: 24 });

  if (s.edgePreset === 'unbounded') {
    const yAxis = { min: -1.15, max: 1.15, ticks: [-1, -0.5, 0, 0.5, 1], format: (v: number) => fmtNum(v, 1) };
    const plotG = makePlot(leftBox, { min: 0, max: 1, ticks: ticks01, format: fmt01 }, yAxis);
    const plotH = makePlot(rightBox, { min: 0, max: 1, ticks: ticks01, format: fmt01 }, yAxis);

    const drawSide = (
      plot: Plot,
      box: Box,
      fn: (t: number) => number,
      color: string,
      title: string,
      axisVar: string,
      areaVal: number,
      limitLabel: string,
      avoidTools: boolean,
    ) => {
      ctx.save();
      ctx.fillStyle = withAlpha(p.paper2, 0.35);
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.restore();

      drawAxes(ctx, plot, p);

      ctx.save();
      ctx.beginPath();
      ctx.rect(box.x, box.y, box.w, box.h);
      ctx.clip();

      // Zero baseline
      const y0 = plot.py(0);
      ctx.strokeStyle = withAlpha(p.ink2, 0.7);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(box.x, y0);
      ctx.lineTo(box.x + box.w, y0);
      ctx.stroke();

      // Excluded near-singularity strip [0, δ]
      const xDelta = plot.px(s.delta);
      ctx.fillStyle = withAlpha(p.delta, 0.14);
      ctx.fillRect(box.x, box.y, xDelta - box.x, box.h);

      // Shaded area on [δ, 1]
      const M = 100;
      ctx.beginPath();
      ctx.moveTo(xDelta, y0);
      for (let i = 0; i <= M; i++) {
        const t = s.delta + ((1 - s.delta) * i) / M;
        ctx.lineTo(plot.px(t), plot.py(fn(t)));
      }
      ctx.lineTo(plot.px(1), y0);
      ctx.closePath();
      ctx.fillStyle = withAlpha(color, 0.24);
      ctx.fill();

      // Dashed curve on (0, δ]
      ctx.strokeStyle = withAlpha(color, 0.45);
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      for (let i = 0; i <= 30; i++) {
        const t = (s.delta * i) / 30;
        const sx = plot.px(t);
        const sy = plot.py(fn(t));
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Solid curve on [δ, 1]
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i <= M; i++) {
        const t = s.delta + ((1 - s.delta) * i) / M;
        const sx = plot.px(t);
        const sy = plot.py(fn(t));
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();

      // Cutoff line at δ
      ctx.strokeStyle = p.delta;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(xDelta, box.y);
      ctx.lineTo(xDelta, box.y + box.h);
      ctx.stroke();
      ctx.setLineDash([]);

      // Value label (LTR math)
      ctx.font = `600 ${narrow ? 10 : 11}px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'right';
      ctx.fillStyle = color;
      const badgeY = areaVal >= 0 ? box.y + box.h - 14 : box.y + 18;
      ctx.fillText(`∫_δ¹ = ${fmtNum(areaVal, 3)} → ${limitLabel}`, box.x + box.w - 6, badgeY);
      ctx.restore();

      drawAxisCornerLabel(ctx, plot, axisVar, '', p);
      drawPanelTitle(ctx, box, title, p, narrow, avoidTools);
    };

    drawSide(
      plotG,
      leftBox,
      unboundedInnerY,
      p.limit,
      'קודם dy: g(x) = 1/(1+x²)',
      'x',
      unboundedOuterDyDx(s.delta),
      '+π/4',
      stacked,
    );
    drawSide(
      plotH,
      rightBox,
      unboundedInnerX,
      p.eps,
      'קודם dx: h(y) = −1/(1+y²)',
      'y',
      unboundedOuterDxDy(s.delta),
      '−π/4',
      !stacked,
    );
    return;
  }

  // ---- BADSLICE MODE ----
  const domPlot = makePlot(
    leftBox,
    { min: 0, max: 1, ticks: ticks01, format: fmt01 },
    { min: 0, max: 1, ticks: ticks01, format: fmt01 },
  );

  ctx.save();
  ctx.fillStyle = withAlpha(p.paper2, 0.35);
  ctx.fillRect(leftBox.x, leftBox.y, leftBox.w, leftBox.h);
  ctx.restore();

  drawAxes(ctx, domPlot, p);

  ctx.save();
  ctx.beginPath();
  ctx.rect(leftBox.x, leftBox.y, leftBox.w, leftBox.h);
  ctx.clip();

  // Strip [1/2 - δ, 1/2 + δ] × [0, 1]
  const sxL = domPlot.px(Math.max(0, 0.5 - s.delta));
  const sxR = domPlot.px(Math.min(1, 0.5 + s.delta));
  ctx.fillStyle = withAlpha(p.eps, 0.18);
  ctx.fillRect(sxL, leftBox.y, sxR - sxL, leftBox.h);
  ctx.strokeStyle = withAlpha(p.eps, 0.75);
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(sxL, leftBox.y);
  ctx.lineTo(sxL, leftBox.y + leftBox.h);
  ctx.moveTo(sxR, leftBox.y);
  ctx.lineTo(sxR, leftBox.y + leftBox.h);
  ctx.stroke();
  ctx.setLineDash([]);

  // Dotted bad slice x = 1/2 (1 on rationals, 0 on irrationals)
  const sxMid = domPlot.px(0.5);
  ctx.strokeStyle = withAlpha(p.eps, 0.45);
  ctx.lineWidth = 1.2;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(sxMid, leftBox.y);
  ctx.lineTo(sxMid, leftBox.y + leftBox.h);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = p.eps;
  for (let k = 1; k <= 19; k++) {
    const sy = domPlot.py(k / 20);
    ctx.beginPath();
    ctx.arc(sxMid, sy, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  drawAxisCornerLabel(ctx, domPlot, 'x', 'y', p);
  drawPanelTitle(ctx, leftBox, 'הריבוע [0,1]² ורצועת הכיסוי 2δ', p, narrow, stacked);

  // Right panel: L(x) ≡ 0 and U(x) = χ_{1/2}(x)
  const luPlot = makePlot(
    rightBox,
    { min: 0, max: 1, ticks: ticks01, format: fmt01 },
    { min: -0.1, max: 1.2, ticks: [0, 0.5, 1], format: (v: number) => fmtNum(v, 1) },
  );

  ctx.save();
  ctx.fillStyle = withAlpha(p.paper2, 0.35);
  ctx.fillRect(rightBox.x, rightBox.y, rightBox.w, rightBox.h);
  ctx.restore();

  drawAxes(ctx, luPlot, p);

  ctx.save();
  ctx.beginPath();
  ctx.rect(rightBox.x, rightBox.y - 2, rightBox.w, rightBox.h + 4);
  ctx.clip();

  // Strip [1/2 - δ, 1/2 + δ] covering the spike of U(x)
  const rxL = luPlot.px(Math.max(0, 0.5 - s.delta));
  const rxR = luPlot.px(Math.min(1, 0.5 + s.delta));
  const ry0 = luPlot.py(0);
  const ry1 = luPlot.py(1);
  ctx.fillStyle = withAlpha(p.eps, 0.15);
  ctx.fillRect(rxL, ry1, rxR - rxL, ry0 - ry1);

  // L(x) ≡ 0 (solid limit line)
  ctx.strokeStyle = p.limit;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(luPlot.px(0), ry0);
  ctx.lineTo(luPlot.px(1), ry0);
  ctx.stroke();

  // U(x) spike at x = 1/2
  const rxMid = luPlot.px(0.5);
  ctx.strokeStyle = p.eps;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(rxMid, ry0);
  ctx.lineTo(rxMid, ry1);
  ctx.stroke();
  ctx.setLineDash([]);

  // Hollow circle for U(1/2) not being 0, filled dot at (1/2, 1), filled dot for L(1/2) = 0
  ctx.fillStyle = p.limit;
  ctx.beginPath();
  ctx.arc(rxMid, ry0, 4.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = p.eps;
  ctx.strokeStyle = p.paper;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(rxMid, ry1, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Labels for U(1/2) = 1 and L(x) = 0
  ctx.font = `600 ${narrow ? 10 : 11}px ${p.fontUi}`;
  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = p.eps;
  ctx.fillText('U(1/2) = 1', rxMid + 8, ry1);
  ctx.fillStyle = p.limit;
  ctx.fillText('L(x) ≡ 0', rightBox.x + 8, ry0 - 12);
  ctx.restore();

  drawAxisCornerLabel(ctx, luPlot, 'x', '', p);
  drawPanelTitle(ctx, rightBox, 'אינטגרל תחתון L(x) ועליון U(x)', p, narrow, !stacked);
}

export default function FubiniSlices(props: FubiniSlicesProps) {
  const mode: FubiniMode = props.mode === 'edge' ? 'edge' : 'slices';
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const pr = DOMAIN_PRESETS[s.preset];
  const sl = evaluateSlice(s.preset, s.order, s.s);

  /** Student-driven updates only: checks and marks guided tasks. Text steps never call this. */
  const userSet = (patch: Partial<State>) => {
    const next: State = {
      preset: patch.preset && patch.preset in DOMAIN_PRESETS ? patch.preset : s.preset,
      order: patch.order === 'dydx' || patch.order === 'dxdy' ? patch.order : s.order,
      s: clamp(patch.s ?? s.s, S_MIN, S_MAX),
      edgePreset: patch.edgePreset === 'badslice' || patch.edgePreset === 'unbounded' ? patch.edgePreset : s.edgePreset,
      delta: clamp(patch.delta ?? s.delta, DELTA_MIN, DELTA_MAX),
    };
    setS(next);

    const id = props.id;
    if (mode === 'slices') {
      if (has('swap-to-dydx') && next.preset === 'triangle' && next.order === 'dydx') {
        markTask(`${id}:swap-to-dydx`);
      }
      if (has('slide-triangle') && next.preset === 'triangle' && next.order === 'dydx' && next.s >= 0.7) {
        markTask(`${id}:slide-triangle`);
      }
      if (has('parabola-both') && next.preset === 'parabola' && next.order === 'dxdy') {
        markTask(`${id}:parabola-both`);
      }
    } else {
      if (has('unbounded-small-delta') && next.edgePreset === 'unbounded' && next.delta <= 0.05) {
        markTask(`${id}:unbounded-small-delta`);
      }
      if (has('inspect-badslice') && next.edgePreset === 'badslice' && next.delta <= 0.08) {
        markTask(`${id}:inspect-badslice`);
      }
    }
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => ({
          preset:
            typeof st.preset === 'string' && st.preset in DOMAIN_PRESETS ? (st.preset as DomainPresetId) : prev.preset,
          order: st.order === 'dydx' || st.order === 'dxdy' ? st.order : prev.order,
          s: typeof st.s === 'number' ? clamp(st.s, S_MIN, S_MAX) : prev.s,
          edgePreset: st.edgePreset === 'badslice' || st.edgePreset === 'unbounded' ? st.edgePreset : prev.edgePreset,
          delta: typeof st.delta === 'number' ? clamp(st.delta, DELTA_MIN, DELTA_MAX) : prev.delta,
        }));
      }),
    [props.id],
  );

  const describe = () => {
    if (mode === 'slices') {
      const orderStr = s.order === 'dydx' ? 'חיתוך אנכי (dy dx)' : 'חיתוך אופקי (dx dy)';
      const varName = s.order === 'dydx' ? 'x₀' : 'y₀';
      return `${pr.formula} על ${pr.domainText}. ${orderStr}, ${varName} = ${fmtNum(sl.s, 2)}, קטע החתך [${fmtNum(sl.lo, 2)}, ${fmtNum(sl.hi, 2)}], שטח החתך ${fmtNum(sl.area, 3)}, אינטגרל כולל ${pr.exactText} ≈ ${fmtNum(pr.exactValue, 3)}.`;
    }
    if (s.edgePreset === 'unbounded') {
      return `דוגמה לא-חסומה (x²−y²)/(x²+y²)² עם חיתוך δ = ${fmtNum(s.delta, 2)}: אינטגרל ראשון ${fmtNum(unboundedOuterDyDx(s.delta), 3)} (שואף ל-π/4), אינטגרל שני ${fmtNum(unboundedOuterDxDy(s.delta), 3)} (שואף ל-−π/4), חסם |f| מגיע ל-${fmtNum(unboundedSupFromOrigin(s.delta), 1)}.`;
    }
    return `דוגמת חתך רע ב-x = 1/2: L(1/2) = 0, U(1/2) = 1, סכום דרבו עליון לרצועה 2δ = ${fmtNum(badSliceUpperSum(s.delta), 2)}, ושני האינטגרלים החיצוניים שווים ל-0.`;
  };

  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 250);
    return () => clearTimeout(t);
  }, [s]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    if (mode === 'slices') drawSlicesMode(ctx, view, p, s);
    else drawEdgeMode(ctx, view, p, s);
  };

  const aspect = 1.65;
  const { canvasRef, invalidate } = useFigureCanvas(draw, {
    worldWidth: aspect,
    worldHeight: 1,
    animate: false,
  });
  useEffect(invalidate, [s, mode]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (mode === 'slices') userSet({ s: clamp(s.s + 0.02, S_MIN, S_MAX) });
      else userSet({ delta: clamp(s.delta + 0.01, DELTA_MIN, DELTA_MAX) });
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (mode === 'slices') userSet({ s: clamp(s.s - 0.02, S_MIN, S_MAX) });
      else userSet({ delta: clamp(s.delta - 0.01, DELTA_MIN, DELTA_MAX) });
    }
  };

  const offeredDomains = (props.presets ?? (['triangle', 'parabola'] as DomainPresetId[])).filter(
    (id) => id in DOMAIN_PRESETS,
  );
  const offeredEdge: EdgePresetId[] = props.edgePresets ?? ['unbounded', 'badslice'];

  const readout =
    mode === 'slices' ? (
      <>
        <span data-readout="domain">
          <Q>{pr.formula}</Q> על <Q>{pr.domainText}</Q> |{' '}
          <Q>{s.order === 'dydx' ? pr.iteratedDyDx : pr.iteratedDxDy}</Q>
        </span>
        <span data-readout="slice">
          {s.order === 'dydx' ? (
            <>
              חתך אנכי <Q>{`x₀ = ${fmtNum(sl.s, 2)}`}</Q>: <Q>{`y ∈ [${fmtNum(sl.lo, 2)}, ${fmtNum(sl.hi, 2)}]`}</Q>,
              שטח החתך <Q>{`A(x₀) = ${fmtNum(sl.area, 3)}`}</Q>
            </>
          ) : (
            <>
              חתך אופקי <Q>{`y₀ = ${fmtNum(sl.s, 2)}`}</Q>: <Q>{`x ∈ [${fmtNum(sl.lo, 2)}, ${fmtNum(sl.hi, 2)}]`}</Q>,
              שטח החתך <Q>{`A(y₀) = ${fmtNum(sl.area, 3)}`}</Q>
            </>
          )}
        </span>
        <span data-readout="total">
          ערך האינטגרל הכפול (זהה בשני הסדרים): <Q>{`${pr.exactText} ≈ ${fmtNum(pr.exactValue, 4)}`}</Q>
          {(s.order === 'dydx' ? !pr.dyInnerElementary : !pr.dxInnerElementary)
            ? ' — לאינטגרל הפנימי בסדר זה אין קדומה אלמנטרית!'
            : ' — האינטגרל הפנימי אלמנטרי ונוח לחישוב.'}
        </span>
      </>
    ) : s.edgePreset === 'unbounded' ? (
      <>
        <span data-readout="inner">
          קודם <Q>dy</Q>: <Q>{`∫_δ¹ g(x) dx = ${fmtNum(unboundedOuterDyDx(s.delta), 3)}`}</Q> (גבול{' '}
          <Q>+π/4 ≈ 0.785</Q>) | קודם <Q>dx</Q>: <Q>{`∫_δ¹ h(y) dy = ${fmtNum(unboundedOuterDxDy(s.delta), 3)}`}</Q>{' '}
          (גבול <Q>−π/4 ≈ −0.785</Q>)
        </span>
        <span data-readout="bound">
          אי-חסימות ליד <Q>(0, 0)</Q>: כבר ב-<Q>{`δ = ${fmtNum(s.delta, 2)}`}</Q> מגיעים ל-
          <Q>{`sup |f| = 1/δ² = ${fmtNum(unboundedSupFromOrigin(s.delta), 1)}`}</Q> (מתפוצץ כ-<Q>1/δ²</Q>)
        </span>
        <span data-readout="cut">
          על הריבוע החסום <Q>[δ, 1]²</Q> הפונקציה רציפה וחסומה, ושני הסדרים שווים בדיוק ל-<Q>0</Q> (פוביני חל).
        </span>
      </>
    ) : (
      <>
        <span data-readout="inner">
          ב-<Q>x = 1/2</Q>: <Q>L(1/2) = 0 ≠ 1 = U(1/2)</Q> (האינטגרל הפנימי אינו קיים); לכל <Q>x ≠ 1/2</Q>:{' '}
          <Q>L(x) = U(x) = 0</Q>
        </span>
        <span data-readout="bound">
          סכומי דרבו לחלוקה עם רצועה ברוחב <Q>2δ</Q>: <Q>{`L(f, P) = ${badSliceLowerSum()}`}</Q>,{' '}
          <Q>{`U(f, P) = 2δ = ${fmtNum(badSliceUpperSum(s.delta), 2)}`}</Q> (שואף ל-<Q>0</Q>)
        </span>
        <span data-readout="cut">
          אינטגרלים חיצוניים: <Q>{`∫₀¹ L = ${BAD_SLICE_OUTER_LOWER}`}</Q>,{' '}
          <Q>{`∫₀¹ U = ${BAD_SLICE_OUTER_UPPER}`}</Q> — שניהם שווים ל-<Q>∫ f = 0</Q>.
        </span>
      </>
    );

  const controls =
    mode === 'slices' ? (
      <>
        {offeredDomains.length > 1 && (
          <div class="group" role="group" aria-label="תחום ופונקציה">
            {offeredDomains.map((id) => (
              <Toggle
                key={id}
                label={<bdi dir="ltr">{DOMAIN_PRESETS[id].chip}</bdi>}
                on={s.preset === id}
                onChange={() => userSet({ preset: id })}
              />
            ))}
          </div>
        )}
        <div class="group" role="group" aria-label="סדר האינטגרציה">
          <Toggle
            label={
              <>
                חיתוך אנכי (<bdi dir="ltr">dy dx</bdi>)
              </>
            }
            on={s.order === 'dydx'}
            onChange={() => userSet({ order: 'dydx' })}
          />
          <Toggle
            label={
              <>
                חיתוך אופקי (<bdi dir="ltr">dx dy</bdi>)
              </>
            }
            on={s.order === 'dxdy'}
            onChange={() => userSet({ order: 'dxdy' })}
          />
        </div>
        <Slider
          label={s.order === 'dydx' ? 'מיקום החתך x₀' : 'מיקום החתך y₀'}
          value={s.s}
          min={S_MIN}
          max={S_MAX}
          step={0.02}
          format={(v) => fmtNum(v, 2)}
          onChange={(v) => userSet({ s: v })}
        />
      </>
    ) : (
      <>
        {offeredEdge.length > 1 && (
          <div class="group" role="group" aria-label="מקרה קצה">
            <Toggle
              label={
                <>
                  לא חסומה: <bdi dir="ltr">(x²−y²)/(x²+y²)²</bdi>
                </>
              }
              on={s.edgePreset === 'unbounded'}
              onChange={() => userSet({ edgePreset: 'unbounded' })}
            />
            <Toggle
              label={
                <>
                  חתך רע: <bdi dir="ltr">x = 1/2</bdi>
                </>
              }
              on={s.edgePreset === 'badslice'}
              onChange={() => userSet({ edgePreset: 'badslice' })}
            />
          </div>
        )}
        <Slider
          label={s.edgePreset === 'unbounded' ? 'סביבת הראשית δ' : 'חצי רוחב הרצועה δ'}
          value={s.delta}
          min={DELTA_MIN}
          max={DELTA_MAX}
          step={0.01}
          format={(v) => fmtNum(v, 2)}
          onChange={(v) => userSet({ delta: v })}
        />
      </>
    );

  return (
    <SimShell
      fig={props.id}
      label={
        mode === 'slices'
          ? `איור חי: חיתוך תחום דו-ממדי לחתכים אנכיים או אופקיים והצגת האינטגרל הפנימי A(s). ${describe()}`
          : `איור חי: מקרי הקצה של משפט פוביני — פונקציה לא חסומה ופונקציה עם חתך לא אינטגרבילי. ${describe()}`
      }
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
