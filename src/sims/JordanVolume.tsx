/**
 * Lesson 9.4's live figure: integration over bounded sets via the indicator function χ_C,
 * Darboux sums L(χ_C, P_n) and U(χ_C, P_n) on an n×n grid, Jordan measurability vs ℚ² ∩ [0, 1]²,
 * box-size invariance of ∫_{Q_s} χ_C, and inclusion-exclusion additivity v(C ∪ D) = v(C) + v(D) − v(C ∩ D).
 *
 * Two modes:
 * - 'indicator'  (fig-9-4a): n×n grid classification (inside / boundary / outside) over [0, 1]²
 *   for disc, triangle, L-shape, and ℚ² ∩ [0, 1]².
 * - 'additivity' (fig-9-4b): adjustable enclosing box Q_s = [0, s]² and horizontally shiftable D
 *   showing box-independence of ∫_{Q_s} χ_C and additivity with vs without overlap.
 *
 * All mathematics comes from src/math/jordan-volume.ts. Static canvas (animate: false),
 * theme colours from Palette, no English words on canvas or UI.
 */

import { useEffect, useState } from 'preact/hooks';
import { scripted } from './core/scripted';
import {
  DISC_CX,
  DISC_CY,
  DISC_R,
  INDICATOR_PRESETS,
  evaluateAdditivity,
  evaluateGrid,
  fmtNum,
  type IndicatorPresetId,
} from '~/math/jordan-volume';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo, type Palette } from './core/canvas';
import { withAlpha } from './core/ink';
import { drawAxes, insetBox, makePlot, type Plot } from './core/plot';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'disc-refine': `בעיגול ${ltr('D')}: הגדילו את ${ltr('n')} עד שסכום שטחי תיבות השפה ${ltr('U − L < 0.15')} (למשל ${ltr('n ≥ 24')}).`,
  'tri-squeeze': `במשולש ${ltr('T')}: הגדילו ל-${ltr('n ≥ 10')} וראו כיצד ${ltr('L(χ_T, P_n)')} ו-${ltr('U(χ_T, P_n)')} לוחצים את ${ltr('1/2')} משני הצדדים.`,
  'rationals-stuck': `בקבוצה ${ltr('ℚ² ∩ [0, 1]²')}: העלו ל-${ltr('n ≥ 8')} ובדקו ש-${ltr('L = 0')} ו-${ltr('U = 1')} (לכן ${ltr('U − L = 1')}) נשארים קבועים.`,
  'box-invariant': `הגדילו את גודל התיבה העוטפת ל-${ltr('s ≥ 1.4')} וראו שהאינטגרל ${ltr('∫_{Q_s} χ_C = 0.2')} אינו משתנה אף ששטח ${ltr('Q_s')} גדל.`,
  'disjoint-add': `הזיזו את ${ltr('D')} ימינה עד ש-${ltr('v(C ∩ D) = 0')} וראו ש-${ltr('v(C ∪ D) = v(C) + v(D) = 0.4')}.`,
};

const N_MIN = 2;
const N_MAX = 40;
const S_MIN = 1.0;
const S_MAX = 1.6;
const DX_MIN = 0.0;
const DX_MAX = 0.45;

export type JordanMode = 'indicator' | 'additivity';

interface State {
  preset: IndicatorPresetId;
  n: number;
  boxSize: number;
  dx: number;
}

export interface JordanVolumeProps {
  id: string;
  mode?: JordanMode;
  preset?: IndicatorPresetId;
  presets?: IndicatorPresetId[];
  n?: number;
  boxSize?: number;
  dx?: number;
  tasks?: string[];
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function fresh(p: JordanVolumeProps): State {
  const preset: IndicatorPresetId = p.preset && p.preset in INDICATOR_PRESETS ? p.preset : 'disc';
  return {
    preset,
    n: Math.round(clamp(typeof p.n === 'number' ? p.n : 6, N_MIN, N_MAX)),
    boxSize: Number(clamp(typeof p.boxSize === 'number' ? p.boxSize : 1.0, S_MIN, S_MAX).toFixed(2)),
    dx: Number(clamp(typeof p.dx === 'number' ? p.dx : 0.2, DX_MIN, DX_MAX).toFixed(2)),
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
  ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = p.ink;
  const inset = avoidTools ? 82 : 0;
  ctx.fillText(text, box.x + box.w - inset, box.y - 6, Math.max(40, box.w - inset));
  ctx.restore();
}

/** Draws the geometric boundary curve ∂C on top of the n×n grid in indicator mode. */
function drawSetOutline(
  ctx: CanvasRenderingContext2D,
  plot: Plot,
  preset: IndicatorPresetId,
  p: Palette,
) {
  ctx.save();
  ctx.strokeStyle = p.curve;
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';

  if (preset === 'disc') {
    const cx = plot.px(DISC_CX);
    const cy = plot.py(DISC_CY);
    const rx = Math.abs(plot.px(DISC_CX + DISC_R) - cx);
    const ry = Math.abs(plot.py(DISC_CY + DISC_R) - cy);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (preset === 'triangle') {
    ctx.beginPath();
    ctx.moveTo(plot.px(0), plot.py(0));
    ctx.lineTo(plot.px(1), plot.py(0));
    ctx.lineTo(plot.px(0), plot.py(1));
    ctx.closePath();
    ctx.stroke();
  } else if (preset === 'lshape') {
    ctx.beginPath();
    ctx.moveTo(plot.px(0), plot.py(0));
    ctx.lineTo(plot.px(1), plot.py(0));
    ctx.lineTo(plot.px(1), plot.py(0.5));
    ctx.lineTo(plot.px(0.5), plot.py(0.5));
    ctx.lineTo(plot.px(0.5), plot.py(1));
    ctx.lineTo(plot.px(0), plot.py(1));
    ctx.closePath();
    ctx.stroke();
  } else {
    // rationals: dense sample of rational points p/q in [0, 1]²
    ctx.fillStyle = withAlpha(p.curve, 0.72);
    const dens = 16;
    for (let i = 1; i < dens; i++) {
      for (let j = 1; j < dens; j++) {
        const sx = plot.px(i / dens);
        const sy = plot.py(j / dens);
        ctx.beginPath();
        ctx.arc(sx, sy, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Outer square boundary ∂A = [0, 1]²
    ctx.strokeStyle = withAlpha(p.eps, 0.9);
    ctx.lineWidth = 2;
    ctx.strokeRect(
      plot.px(0),
      plot.py(1),
      plot.px(1) - plot.px(0),
      plot.py(0) - plot.py(1),
    );
  }
  ctx.restore();
}

/** Draws a small right-side summary bar showing L, U − L, and 1 − U (total = 1) plus Hebrew legend. */
function drawLegendBar(
  ctx: CanvasRenderingContext2D,
  barBox: { x: number; y: number; w: number; h: number },
  lower: number,
  diff: number,
  exactVolume: number | null,
  p: Palette,
  narrow: boolean,
) {
  const barW = Math.min(30, barBox.w * 0.28);
  const barX = barBox.x + 8;
  const barY = barBox.y + 4;
  const barH = barBox.h - 8;

  // Background frame representing total area 1 of Q = [0, 1]²
  ctx.save();
  ctx.fillStyle = withAlpha(p.paper2, 0.55);
  ctx.fillRect(barX, barY, barW, barH);

  // Inside portion L at bottom
  const hInside = lower * barH;
  if (hInside > 0.5) {
    ctx.fillStyle = withAlpha(p.pointIn, 0.55);
    ctx.fillRect(barX, barY + barH - hInside, barW, hInside);
  }

  // Boundary portion U - L stacked directly on top of L
  const hBound = diff * barH;
  if (hBound > 0.5) {
    ctx.fillStyle = withAlpha(p.eps, 0.52);
    ctx.fillRect(barX, barY + barH - hInside - hBound, barW, hBound);
  }

  // Border
  ctx.strokeStyle = p.ink3;
  ctx.lineWidth = 1;
  ctx.strokeRect(barX, barY, barW, barH);

  // Exact area marker line
  if (exactVolume !== null) {
    const ey = barY + barH * (1 - exactVolume);
    ctx.strokeStyle = p.curve;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(barX - 4, ey);
    ctx.lineTo(barX + barW + 4, ey);
    ctx.stroke();
  }

  // Legend items to the right of the bar
  const lx = barX + barW + 10;
  const maxW = Math.max(40, barBox.x + barBox.w - lx - 2);
  const items = [
    { color: withAlpha(p.pointIn, 0.7), label: `פנים: L = ${fmtNum(lower)}` },
    { color: withAlpha(p.eps, 0.65), label: `שפה: U−L = ${fmtNum(diff)}` },
    { color: withAlpha(p.paper2, 0.9), label: `חוץ: ${fmtNum(Math.max(0, 1 - lower - diff))}` },
  ];

  ctx.font = `${narrow ? 10 : 11}px ${p.fontUi}`;
  ctx.textBaseline = 'middle';
  const rowStep = Math.min(26, barH / 4.2);
  const startY = barY + 24;

  items.forEach((it, idx) => {
    const ry = startY + idx * rowStep;
    ctx.fillStyle = it.color;
    ctx.fillRect(lx, ry - 5, 10, 10);
    ctx.strokeStyle = p.ink3;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(lx, ry - 5, 10, 10);

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = p.ink;
    ctx.fillText(it.label, barBox.x + barBox.w - 2, ry, Math.max(30, maxW - 14));
  });

  // Exact value line below legend
  const exactY = startY + 3.4 * rowStep;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.font = `600 ${narrow ? 10 : 11}px ${p.fontUi}`;
  ctx.fillStyle = exactVolume !== null ? p.curve : p.eps;
  ctx.fillText(
    exactVolume !== null ? `שטח מדויק: ${fmtNum(exactVolume)}` : 'אין נפח!',
    barBox.x + barBox.w - 2,
    exactY,
    maxW,
  );

  ctx.restore();
}

export default function JordanVolume(props: JordanVolumeProps) {
  const mode: JordanMode = props.mode ?? 'indicator';
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const grid = evaluateGrid(s.preset, s.n);
  const presetInfo = INDICATOR_PRESETS[s.preset];
  const addEval = evaluateAdditivity(s.dx, s.boxSize);

  /** Student-driven updates only: checks and marks guided tasks. Text steps never call this. */
  const userSet = (patch: Partial<State>) => {
    const next: State = {
      preset: patch.preset && patch.preset in INDICATOR_PRESETS ? patch.preset : s.preset,
      n: Math.round(clamp(patch.n ?? s.n, N_MIN, N_MAX)),
      boxSize: Number(clamp(patch.boxSize ?? s.boxSize, S_MIN, S_MAX).toFixed(2)),
      dx: Number(clamp(patch.dx ?? s.dx, DX_MIN, DX_MAX).toFixed(2)),
    };
    setS(next);

    const id = props.id;
    if (mode === 'indicator') {
      const ng = evaluateGrid(next.preset, next.n);
      if (has('disc-refine') && next.preset === 'disc' && ng.diff < 0.15) {
        markTask(`${id}:disc-refine`);
      }
      if (has('tri-squeeze') && next.preset === 'triangle' && next.n >= 10) {
        markTask(`${id}:tri-squeeze`);
      }
      if (has('rationals-stuck') && next.preset === 'rationals' && next.n >= 8) {
        markTask(`${id}:rationals-stuck`);
      }
    } else {
      const na = evaluateAdditivity(next.dx, next.boxSize);
      if (has('box-invariant') && next.boxSize >= 1.4 - 1e-6) {
        markTask(`${id}:box-invariant`);
      }
      if (has('disjoint-add') && na.disjointVolume) {
        markTask(`${id}:disjoint-add`);
      }
    }
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => ({
          preset:
            typeof st.preset === 'string' && st.preset in INDICATOR_PRESETS
              ? (st.preset as IndicatorPresetId)
              : prev.preset,
          n: typeof st.n === 'number' ? Math.round(clamp(st.n, N_MIN, N_MAX)) : prev.n,
          boxSize:
            typeof st.boxSize === 'number'
              ? Number(clamp(st.boxSize, S_MIN, S_MAX).toFixed(2))
              : prev.boxSize,
          dx: typeof st.dx === 'number' ? Number(clamp(st.dx, DX_MIN, DX_MAX).toFixed(2)) : prev.dx,
        }));
      }),
    [props.id],
  );

  const describe = () => {
    if (mode === 'indicator') {
      const exactStr = presetInfo.hasVolume
        ? `שטח מדויק ${fmtNum(presetInfo.exactVolume!)}`
        : 'אין נפח';
      return `${presetInfo.title}, חלוקה ${s.n}×${s.n}: סכום תחתון ${fmtNum(grid.lower)}, סכום עליון ${fmtNum(grid.upper)}, הפרש שפה ${fmtNum(grid.diff)}, ${exactStr}.`;
    }
    return `תיבה עוטפת Q_s = [0, ${fmtNum(addEval.boxSize, 2)}]² בשטח ${fmtNum(addEval.boxVolume)}. v(C) = ${fmtNum(addEval.vC)}, v(D) = ${fmtNum(addEval.vD)}, v(C ∩ D) = ${fmtNum(addEval.vInter)}, v(C ∪ D) = ${fmtNum(addEval.vUnion)}.`;
  };

  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 250);
    return () => clearTimeout(t);
  }, [s]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 460;
    const leftPad = narrow ? 36 : 42;
    const topMargin = 26;
    const botMargin = 24;

    if (mode === 'indicator') {
      const rightPanelW = narrow ? Math.min(138, view.w * 0.36) : Math.min(176, view.w * 0.34);
      const availW = Math.max(80, view.w - leftPad - rightPanelW - 14);
      const availH = Math.max(80, view.h - topMargin - botMargin);
      const side = Math.min(availW, availH);
      const sqBox = {
        x: leftPad,
        y: topMargin + (availH - side) / 2,
        w: side,
        h: side,
      };
      const plot = makePlot(
        sqBox,
        { min: 0, max: 1, ticks: [0, 0.25, 0.5, 0.75, 1], format: (v) => fmtNum(v, 2) },
        { min: 0, max: 1, ticks: [0, 0.25, 0.5, 0.75, 1], format: (v) => fmtNum(v, 2) },
      );

      // Fill classified subboxes
      for (const cell of grid.cells) {
        const sx0 = plot.px(cell.x0);
        const sx1 = plot.px(cell.x1);
        const sy1 = plot.py(cell.y1);
        const sy0 = plot.py(cell.y0);
        const cw = sx1 - sx0;
        const ch = sy0 - sy1;

        if (cell.kind === 'inside') {
          ctx.fillStyle = withAlpha(p.pointIn, 0.36);
        } else if (cell.kind === 'boundary') {
          ctx.fillStyle = withAlpha(p.eps, 0.34);
        } else {
          ctx.fillStyle = withAlpha(p.paper2, 0.22);
        }
        ctx.fillRect(sx0, sy1, cw, ch);
      }

      // Draw n×n partition grid lines
      ctx.save();
      ctx.strokeStyle = withAlpha(p.ink3, s.n <= 20 ? 0.55 : 0.32);
      ctx.lineWidth = s.n <= 20 ? 0.9 : 0.6;
      ctx.beginPath();
      for (let k = 0; k <= s.n; k++) {
        const t = k / s.n;
        const sx = plot.px(t);
        const sy = plot.py(t);
        ctx.moveTo(sx, sqBox.y);
        ctx.lineTo(sx, sqBox.y + sqBox.h);
        ctx.moveTo(sqBox.x, sy);
        ctx.lineTo(sqBox.x + sqBox.w, sy);
      }
      ctx.stroke();
      ctx.restore();

      // Exact set outline ∂C
      drawSetOutline(ctx, plot, s.preset, p);

      // Axes frame & ticks (without double-drawing grid)
      drawAxes(ctx, plot, p, { grid: false });

      drawPanelTitle(
        ctx,
        { x: sqBox.x, y: topMargin, w: view.w - sqBox.x - 10, h: availH },
        `חלוקת [0,1]² ל-${s.n}×${s.n} תת-תיבות: פנים (ירוק) ושפה (אדום)`,
        p,
        narrow,
        true,
      );

      // Right-side summary bar & legend
      drawLegendBar(
        ctx,
        { x: sqBox.x + sqBox.w + 8, y: sqBox.y, w: view.w - (sqBox.x + sqBox.w + 14), h: sqBox.h },
        grid.lower,
        grid.diff,
        grid.exactVolume,
        p,
        narrow,
      );
      return;
    }

    // ---- MODE: ADDITIVITY & BOX INVARIANCE ----
    const availW = Math.max(80, view.w - leftPad - 18);
    const availH = Math.max(80, view.h - topMargin - botMargin);
    const side = Math.min(availW, availH);
    const sqBox = insetBox(
      {
        x: leftPad + (availW - side) / 2,
        y: topMargin + (availH - side) / 2,
        w: side,
        h: side,
      },
      { l: 0, r: 0, t: 0, b: 0 },
    );
    const plot = makePlot(
      sqBox,
      { min: 0, max: 1.65, ticks: [0, 0.4, 0.8, 1.2, 1.6], format: (v) => fmtNum(v, 1) },
      { min: 0, max: 1.65, ticks: [0, 0.4, 0.8, 1.2, 1.6], format: (v) => fmtNum(v, 1) },
    );

    // Subtle canvas background
    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.25);
    ctx.fillRect(sqBox.x, sqBox.y, sqBox.w, sqBox.h);
    ctx.restore();

    drawAxes(ctx, plot, p, { grid: true });

    // Enclosing box Q_s = [0, s]²
    const qx0 = plot.px(0);
    const qx1 = plot.px(addEval.boxSize);
    const qy1 = plot.py(addEval.boxSize);
    const qy0 = plot.py(0);

    ctx.save();
    ctx.fillStyle = withAlpha(p.limit, 0.1);
    ctx.fillRect(qx0, qy1, qx1 - qx0, qy0 - qy1);
    ctx.strokeStyle = p.limit;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(qx0, qy1, qx1 - qx0, qy0 - qy1);
    ctx.setLineDash([]);

    // Label Q_s at top-right inside box
    ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = p.limit;
    ctx.fillText(`Q_s = [0, ${fmtNum(addEval.boxSize, 2)}]²`, qx1 - 5, qy1 + 5);

    if (addEval.boxSize >= 1.15) {
      ctx.font = `${narrow ? 10 : 11}px ${p.fontUi}`;
      ctx.fillStyle = p.ink2;
      ctx.fillText('χ = 0', qx1 - 6, qy1 + 22);
    }
    ctx.restore();

    const drawRect = (
      r: { x0: number; x1: number; y0: number; y1: number },
      fill: string,
      stroke: string,
      label: string,
      labelPos: 'tl' | 'tr' | 'center',
    ) => {
      const rx = plot.px(r.x0);
      const ry = plot.py(r.y1);
      const rw = plot.px(r.x1) - rx;
      const rh = plot.py(r.y0) - ry;
      ctx.save();
      ctx.fillStyle = fill;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(rx, ry, rw, rh);

      ctx.font = `700 ${narrow ? 11 : 12}px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.fillStyle = stroke;
      if (labelPos === 'tl') {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(label, rx + 5, ry + 5);
      } else if (labelPos === 'tr') {
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillText(label, rx + rw - 5, ry + 5);
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, rx + rw / 2, ry + rh / 2);
      }
      ctx.restore();
    };

    drawRect(addEval.rectC, withAlpha(p.curve, 0.28), p.curve, 'C', 'tl');
    drawRect(addEval.rectD, withAlpha(p.delta, 0.28), p.delta, 'D', 'tr');

    if (addEval.intersection) {
      const inter = addEval.intersection;
      const ix = plot.px(inter.x0);
      const iy = plot.py(inter.y1);
      const iw = plot.px(inter.x1) - ix;
      const ih = plot.py(inter.y0) - iy;

      ctx.save();
      ctx.fillStyle = withAlpha(p.eps, 0.44);
      ctx.fillRect(ix, iy, iw, ih);
      // Diagonal hatch inside C ∩ D
      ctx.beginPath();
      ctx.rect(ix, iy, iw, ih);
      ctx.clip();
      ctx.strokeStyle = withAlpha(p.eps, 0.75);
      ctx.lineWidth = 1.2;
      for (let d = -ih; d < iw + ih; d += 8) {
        ctx.beginPath();
        ctx.moveTo(ix + d, iy + ih);
        ctx.lineTo(ix + d + ih, iy);
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = p.eps;
      ctx.lineWidth = 2;
      ctx.strokeRect(ix, iy, iw, ih);
      if (iw > 28) {
        ctx.font = `700 ${narrow ? 10 : 11}px ${p.fontUi}`;
        ctx.direction = 'ltr';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = p.ink;
        ctx.fillText('C ∩ D', ix + iw / 2, iy + ih / 2);
      }
      ctx.restore();
    }

    drawPanelTitle(
      ctx,
      { x: leftPad, y: topMargin, w: view.w - leftPad - 10, h: availH },
      'אי-תלות בתיבה העוטפת Q_s ואדיטיביות v(C ∪ D)',
      p,
      narrow,
      true,
    );
  };

  const aspect = mode === 'indicator' ? 1.48 : 1.2;
  const { canvasRef, invalidate } = useFigureCanvas(draw, {
    worldWidth: aspect,
    worldHeight: 1,
    animate: false,
  });
  useEffect(invalidate, [s, mode]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (mode === 'indicator') {
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault();
        userSet({ n: Math.min(N_MAX, s.n + 1) });
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault();
        userSet({ n: Math.max(N_MIN, s.n - 1) });
      }
    } else {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        userSet({ dx: Math.min(DX_MAX, s.dx + 0.02) });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        userSet({ dx: Math.max(DX_MIN, s.dx - 0.02) });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        userSet({ boxSize: Math.min(S_MAX, s.boxSize + 0.05) });
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        userSet({ boxSize: Math.max(S_MIN, s.boxSize - 0.05) });
      }
    }
  };

  const offered = (
    props.presets ?? (['disc', 'triangle', 'lshape', 'rationals'] as IndicatorPresetId[])
  ).filter((id) => id in INDICATOR_PRESETS);

  const readout =
    mode === 'indicator' ? (
      <>
        <span data-readout="preset">
          {presetInfo.title}: <Q>{presetInfo.formula}</Q>
        </span>
        <span data-readout="sums">
          חלוקה <Q>{`${s.n}×${s.n}`}</Q>: <Q>{`L(χ_C, P_${s.n}) = ${fmtNum(grid.lower)}`}</Q>,{' '}
          <Q>{`U(χ_C, P_${s.n}) = ${fmtNum(grid.upper)}`}</Q>, תיבות שפה:{' '}
          <Q>{`U − L = ${fmtNum(grid.diff)}`}</Q>
        </span>
        <span data-readout="exact">
          {presetInfo.hasVolume ? (
            <>
              נפח (שטח) מדויק: <Q>{`v(C) = ${presetInfo.exactLabel}`}</Q> (בעלת נפח)
            </>
          ) : (
            <>
              <strong>אין נפח</strong> — לכל חלוקה <Q>{'L = 0'}</Q> ו-<Q>{'U = 1'}</Q> (השפה היא כל{' '}
              <Q>{'[0, 1]²'}</Q>)
            </>
          )}
        </span>
      </>
    ) : (
      <>
        <span data-readout="box">
          תיבה עוטפת <Q>{`Q_s = [0, ${fmtNum(addEval.boxSize, 2)}]²`}</Q> (שטח{' '}
          <Q>{`v(Q_s) = ${fmtNum(addEval.boxVolume)}`}</Q>):{' '}
          <Q>{`∫_{Q_s} χ_C = ${fmtNum(addEval.integralCInBox)}`}</Q> (בלתי תלוי ב-<Q>{'s'}</Q>!)
        </span>
        <span data-readout="additivity">
          <Q>{`v(C) = ${fmtNum(addEval.vC)}`}</Q>, <Q>{`v(D) = ${fmtNum(addEval.vD)}`}</Q>,{' '}
          <Q>{`v(C ∩ D) = ${fmtNum(addEval.vInter)}`}</Q> ⇒{' '}
          <Q>{`v(C ∪ D) = ${fmtNum(addEval.vUnion)}`}</Q>
          {addEval.disjointVolume ? ' (אדיטיביות מלאה: החיתוך בעל שטח 0)' : ' (הכלה והדחה)'}
        </span>
      </>
    );

  const controls =
    mode === 'indicator' ? (
      <>
        {offered.length > 1 && (
          <div class="group" role="group" aria-label="קבוצה">
            {offered.map((id) => (
              <Toggle
                key={id}
                label={
                  id === 'rationals' ? (
                    <bdi dir="ltr">{INDICATOR_PRESETS[id].chip}</bdi>
                  ) : (
                    INDICATOR_PRESETS[id].chip
                  )
                }
                on={s.preset === id}
                onChange={() => userSet({ preset: id })}
              />
            ))}
          </div>
        )}
        <Slider
          label="גודל הרשת n (חלוקה ל-n×n תת-תיבות)"
          value={s.n}
          min={N_MIN}
          max={N_MAX}
          step={1}
          format={(v) => String(Math.round(v))}
          onChange={(v) => userSet({ n: Math.round(v) })}
        />
      </>
    ) : (
      <>
        <Slider
          label="גודל התיבה העוטפת s"
          value={s.boxSize}
          min={S_MIN}
          max={S_MAX}
          step={0.05}
          format={(v) => fmtNum(v, 2)}
          onChange={(v) => userSet({ boxSize: v })}
        />
        <Slider
          label="הזזה אופקית של D"
          value={s.dx}
          min={DX_MIN}
          max={DX_MAX}
          step={0.01}
          format={(v) => fmtNum(v, 2)}
          onChange={(v) => userSet({ dx: v })}
        />
      </>
    );

  const ariaLabel =
    mode === 'indicator'
      ? `איור חי: סכומי דרבו של הפונקציה המציינת על רשת n×n בריבוע היחידה. השתמשו בכפתורי הקבוצה, במחוון או בחצים. ${describe()}`
      : `איור חי: אי-תלות האינטגרל בתיבה העוטפת Q_s ואדיטיביות נפח של איחוד שני מלבנים C ו-D. השתמשו במחוונים או בחצים. ${describe()}`;

  return (
    <SimShell
      fig={props.id}
      label={ariaLabel}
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
