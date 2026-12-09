/**
 * Lesson 9.2 live figure: sets of measure zero vs content zero (mode = 'sets')
 * and covering continuous graphs by finitely many rectangles (mode = 'graph').
 *
 * - mode 'sets' (fig-9-2a):
 *   * 'rationals': Q ∩ [0, 1] covered by open intervals of lengths ε / 2^k, optional comparison
 *     panel showing that any finite closed cover covers all of [0, 1] (length >= 1).
 *   * 'cantor': Cantor set stages C_0 ... C_k showing 2^k intervals of total length (2/3)^k -> 0.
 *   * 'segment2d': [0, 1] × {0} ⊂ ℝ² inside single rectangle [0, 1] × [-ε/2, ε/2] (area ε),
 *     with optional toggle expanding to the unbounded line ℝ × {0} (measure zero, not content zero).
 * - mode 'graph' (fig-9-2b):
 *   * Covers the graph of g on [0, 1] (or (0, 1] for sin(1/x) with left strip [0, δ] × [-1, 1])
 *     by rectangles I_k × [m_k, M_k] and displays the exact total area Σ v(R_k).
 *
 * All mathematics comes from src/math/measure-zero.ts. Static canvas (animate: false),
 * theme colours from Palette (readPalette via useFigureCanvas), no English words on canvas or UI.
 * Text <Step> subscriptions never call markTask.
 */

import { useEffect, useState } from 'preact/hooks';
import {
  GRAPH_PRESETS,
  cantorStage,
  fmtNum,
  geometricCoverRationals,
  graphBoxCover,
  lineCover2D,
  segmentCover2D,
  type GraphPresetId,
} from '~/math/measure-zero';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo, type Palette } from './core/canvas';
import { withAlpha } from './core/ink';
import { drawAxes, insetBox, makePlot } from './core/plot';
import { scripted } from './core/scripted';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

export type Mode = 'sets' | 'graph';
export type SetPresetId = 'rationals' | 'cantor' | 'segment2d';
export type AnyPresetId = SetPresetId | GraphPresetId;

const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'cantor-shrink': `בקבוצת קנטור: הגדילו את השלב ${ltr('k')} עד שסכום האורכים ${ltr('(2/3)^k')} ירד מתחת ל-${ltr('0.15')} (שלב ${ltr('k ≥ 5')}).`,
  'rationals-cover': `ב-${ltr('ℚ ∩ [0, 1]')}: קבעו ${ltr('ε ≤ 0.3')} ו-${ltr('N ≥ 10')} ובדקו שסכום האורכים נשאר קטן מ-${ltr('ε')}.`,
  'segment-thin': `בקטע ${ltr('[0, 1] × {0}')} במישור: הקטינו את שטח המלבן המכסה ל-${ltr('0.2')} ומטה.`,
  'graph-shrink': `בגרף של ${ltr('½sin(2πx) + ½')} או ${ltr('√x')}: הגדילו את ${ltr('n')} עד שסכום שטחי המלבנים ירד מתחת ל-${ltr('0.1')}.`,
  'sin1x-strip': `בגרף של ${ltr('sin(1/x)')}: הקטינו את ${ltr('δ')} והגדילו את ${ltr('n')} עד שהשטח הכולל ירד מתחת ל-${ltr('0.25')}.`,
};

const SET_PRESETS: readonly SetPresetId[] = ['rationals', 'cantor', 'segment2d'];
const GRAPH_PRESET_IDS: readonly GraphPresetId[] = ['parabola', 'sin2pi', 'sqrt', 'sin1x'];

const isSetPreset = (x: unknown): x is SetPresetId =>
  typeof x === 'string' && (SET_PRESETS as readonly string[]).includes(x);
const isGraphPreset = (x: unknown): x is GraphPresetId =>
  typeof x === 'string' && (GRAPH_PRESET_IDS as readonly string[]).includes(x);

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

interface State {
  preset: AnyPresetId;
  eps: number;
  count: number;
  k: number;
  showFiniteCover: boolean;
  showLine: boolean;
  n: number;
  delta: number;
}

export interface MeasureZeroProps {
  id: string;
  mode?: Mode;
  preset?: AnyPresetId;
  presets?: AnyPresetId[];
  eps?: number;
  count?: number;
  k?: number;
  showFiniteCover?: boolean;
  showLine?: boolean;
  n?: number;
  delta?: number;
  tasks?: string[];
}

function fresh(p: MeasureZeroProps): State {
  const mode: Mode = p.mode === 'graph' ? 'graph' : 'sets';
  const defaultPreset: AnyPresetId =
    mode === 'graph'
      ? isGraphPreset(p.preset)
        ? p.preset
        : 'sin2pi'
      : isSetPreset(p.preset)
        ? p.preset
        : 'rationals';
  return {
    preset: defaultPreset,
    eps: Number(clamp(typeof p.eps === 'number' ? p.eps : 0.5, 0.05, 0.8).toFixed(2)),
    count: Math.round(clamp(typeof p.count === 'number' ? p.count : 6, 1, 30)),
    k: Math.round(clamp(typeof p.k === 'number' ? p.k : 2, 0, 6)),
    showFiniteCover: Boolean(p.showFiniteCover),
    showLine: Boolean(p.showLine),
    n: Math.round(clamp(typeof p.n === 'number' ? p.n : 6, 2, 120)),
    delta: Number(clamp(typeof p.delta === 'number' ? p.delta : 0.16, 0.02, 0.3).toFixed(2)),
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
  ctx.fillText(text, box.x + box.w - inset, box.y - 5, Math.max(40, box.w - inset));
  ctx.restore();
}

export default function MeasureZero(props: MeasureZeroProps) {
  const mode: Mode = props.mode === 'graph' ? 'graph' : 'sets';
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const setPreset: SetPresetId = isSetPreset(s.preset) ? s.preset : 'rationals';
  const graphPreset: GraphPresetId = isGraphPreset(s.preset) ? s.preset : 'sin2pi';

  const ratCover = geometricCoverRationals(s.count, s.eps);
  const cantor = cantorStage(s.k);
  const segBox = segmentCover2D(s.eps);
  const lineCov = lineCover2D(4, s.eps);
  const graphCov = graphBoxCover(graphPreset, s.n, s.delta);

  /** Direct user actions only: evaluates and marks guided tasks. Text steps never call this. */
  const userSet = (patch: Partial<State>) => {
    const nextPreset: AnyPresetId =
      mode === 'graph'
        ? isGraphPreset(patch.preset)
          ? patch.preset
          : graphPreset
        : isSetPreset(patch.preset)
          ? patch.preset
          : setPreset;

    const next: State = {
      preset: nextPreset,
      eps: Number(clamp(patch.eps ?? s.eps, 0.05, 0.8).toFixed(2)),
      count: Math.round(clamp(patch.count ?? s.count, 1, 30)),
      k: Math.round(clamp(patch.k ?? s.k, 0, 6)),
      showFiniteCover: patch.showFiniteCover ?? s.showFiniteCover,
      showLine: patch.showLine ?? s.showLine,
      n: Math.round(clamp(patch.n ?? s.n, 2, 120)),
      delta: Number(clamp(patch.delta ?? s.delta, 0.02, 0.3).toFixed(2)),
    };
    setS(next);

    const id = props.id;
    if (mode === 'sets') {
      if (has('cantor-shrink') && next.preset === 'cantor' && cantorStage(next.k).totalLength < 0.15) {
        markTask(`${id}:cantor-shrink`);
      }
      if (has('rationals-cover') && next.preset === 'rationals' && next.eps <= 0.3001 && next.count >= 10) {
        markTask(`${id}:rationals-cover`);
      }
      if (has('segment-thin') && next.preset === 'segment2d' && !next.showLine && next.eps <= 0.2001) {
        markTask(`${id}:segment-thin`);
      }
    } else {
      const gp: GraphPresetId = isGraphPreset(next.preset) ? next.preset : 'sin2pi';
      const cov = graphBoxCover(gp, next.n, next.delta);
      if (has('graph-shrink') && gp !== 'sin1x' && cov.totalArea < 0.1) {
        markTask(`${id}:graph-shrink`);
      }
      if (has('sin1x-strip') && gp === 'sin1x' && cov.totalArea < 0.25) {
        markTask(`${id}:sin1x-strip`);
      }
    }
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          const preset: AnyPresetId =
            mode === 'graph'
              ? isGraphPreset(st.preset)
                ? st.preset
                : prev.preset
              : isSetPreset(st.preset)
                ? st.preset
                : prev.preset;
          return {
            preset,
            eps: typeof st.eps === 'number' ? Number(clamp(st.eps, 0.05, 0.8).toFixed(2)) : prev.eps,
            count: typeof st.count === 'number' ? Math.round(clamp(st.count, 1, 30)) : prev.count,
            k: typeof st.k === 'number' ? Math.round(clamp(st.k, 0, 6)) : prev.k,
            showFiniteCover: typeof st.showFiniteCover === 'boolean' ? st.showFiniteCover : prev.showFiniteCover,
            showLine: typeof st.showLine === 'boolean' ? st.showLine : prev.showLine,
            n: typeof st.n === 'number' ? Math.round(clamp(st.n, 2, 120)) : prev.n,
            delta: typeof st.delta === 'number' ? Number(clamp(st.delta, 0.02, 0.3).toFixed(2)) : prev.delta,
          };
        });
      }),
    [props.id, mode],
  );

  const describe = () => {
    if (mode === 'sets') {
      if (setPreset === 'rationals') {
        return `כיסוי בן מנייה של ℚ ∩ [0, 1]: מוצגים ${s.count} קטעים ראשונים באורכים ε/2^k עבור ε = ${fmtNum(s.eps, 2)}, סכום האורכים ${fmtNum(ratCover.totalLength, 4)} < ${fmtNum(s.eps, 2)}.${s.showFiniteCover ? ' מוצגת השוואה לכיסוי סופי סגור שסכומו לפחות 1.' : ''}`;
      }
      if (setPreset === 'cantor') {
        return `קבוצת קנטור בשלב k = ${s.k}: ${cantor.count} קטעים סגורים באורך 3^(-${s.k}) = ${fmtNum(cantor.intervalLength, 4)}, סכום האורכים (2/3)^${s.k} = ${fmtNum(cantor.totalLength, 4)}.`;
      }
      if (s.showLine) {
        return `ציר x במישור ℝ × {0}: כיסוי בן מנייה במלבנים שסכום שטחיהם קטן מ-ε = ${fmtNum(s.eps, 2)}. ממידה אפס אך לא בעל תכולה אפס כי אינו חסום.`;
      }
      return `הקטע [0, 1] × {0} במישור מכוסה במלבן יחיד [0, 1] × [-ε/2, ε/2] בשטח ε = ${fmtNum(segBox.area, 2)}. בעל תכולה אפס.`;
    }
    const pr = GRAPH_PRESETS[graphPreset];
    if (graphPreset === 'sin1x') {
      return `הגרף של ${pr.formula} על ${pr.domainText}: פס שמאלי [0, ${fmtNum(s.delta, 2)}] × [-1, 1] בשטח ${fmtNum(graphCov.stripArea, 3)} ועוד ${s.n} מלבנים על [${fmtNum(s.delta, 2)}, 1] בשטח ${fmtNum(graphCov.rectArea, 3)}, סה״כ שטח ${fmtNum(graphCov.totalArea, 3)}.`;
    }
    return `הגרף של ${pr.formula} על ${pr.domainText}: ${s.n} מלבנים I_k × [m_k, M_k] שסכום שטחיהם ${fmtNum(graphCov.totalArea, 4)}.`;
  };

  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 250);
    return () => clearTimeout(t);
  }, [s]);

  const drawSets = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 460;

    if (setPreset === 'rationals') {
      const topOuter = s.showFiniteCover
        ? { x: 0, y: 0, w: view.w, h: view.h * 0.66 }
        : { x: 0, y: 0, w: view.w, h: view.h };
      const topBox = insetBox(topOuter, { l: narrow ? 28 : 38, r: narrow ? 16 : 22, t: 26, b: 30 });

      // Background
      ctx.save();
      ctx.fillStyle = withAlpha(p.paper2, 0.35);
      ctx.fillRect(topBox.x, topBox.y, topBox.w, topBox.h);
      ctx.restore();

      const xMin = -0.15;
      const xMax = 1.15;
      const toX = (v: number) => topBox.x + ((v - xMin) / (xMax - xMin)) * topBox.w;
      const axisY = topBox.y + topBox.h - 14;

      // Unit interval [0, 1] guide band
      ctx.save();
      ctx.strokeStyle = p.rule;
      ctx.lineWidth = 1;
      for (const tick of [0, 0.25, 0.5, 0.75, 1]) {
        const sx = toX(tick);
        ctx.beginPath();
        ctx.moveTo(sx, topBox.y);
        ctx.lineTo(sx, axisY);
        ctx.stroke();
      }

      // Base axis line
      ctx.strokeStyle = p.ink2;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(topBox.x, axisY);
      ctx.lineTo(topBox.x + topBox.w, axisY);
      ctx.stroke();

      // Thick [0, 1] segment on axis
      ctx.strokeStyle = p.ink;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(toX(0), axisY);
      ctx.lineTo(toX(1), axisY);
      ctx.stroke();

      // Axis ticks
      ctx.font = `11px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = p.ink2;
      for (const tick of [0, 0.25, 0.5, 0.75, 1]) {
        ctx.fillText(fmtNum(tick, 2), toX(tick), axisY + 5);
      }

      // Stacked open intervals (q_k - ε/2^{k+1}, q_k + ε/2^{k+1})
      const shown = ratCover.intervals;
      const maxRows = Math.min(shown.length, 14);
      const availH = axisY - topBox.y - 12;
      const rowH = Math.min(15, availH / Math.max(1, maxRows));

      // Clip to box horizontally
      ctx.save();
      ctx.beginPath();
      ctx.rect(topBox.x, topBox.y, topBox.w, topBox.h);
      ctx.clip();

      for (let i = 0; i < shown.length; i++) {
        const it = shown[i];
        const sxA = toX(it.a);
        const sxB = toX(it.b);
        const sxC = toX(it.center);

        // Projection onto the axis
        ctx.fillStyle = withAlpha(p.delta, 0.28);
        ctx.fillRect(sxA, axisY - 4, Math.max(1.5, sxB - sxA), 8);

        // Stacked bar for first 14 intervals
        if (i < maxRows) {
          const y = axisY - 12 - i * rowH;
          const barH = Math.max(4, rowH * 0.55);
          ctx.fillStyle = withAlpha(p.delta, 0.35);
          ctx.strokeStyle = p.delta;
          ctx.lineWidth = 1.4;
          ctx.fillRect(sxA, y - barH / 2, Math.max(2, sxB - sxA), barH);
          ctx.strokeRect(sxA, y - barH / 2, Math.max(2, sxB - sxA), barH);

          // Rational center dot
          ctx.fillStyle = p.curve;
          ctx.beginPath();
          ctx.arc(sxC, y, 2.5, 0, Math.PI * 2);
          ctx.fill();

          // Label for first 6 rationals
          if (i < 6 && !narrow) {
            ctx.font = `10px ${p.fontUi}`;
            ctx.direction = 'ltr';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = p.ink2;
            const lbl = `${it.num}/${it.den}`;
            ctx.fillText(lbl, Math.min(topBox.x + topBox.w - 28, sxB + 4), y);
          }
        }

        // Point on axis
        ctx.fillStyle = p.curve;
        ctx.beginPath();
        ctx.arc(sxC, axisY, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.restore();

      drawPanelTitle(ctx, topBox, 'כיסוי בן מנייה של ℚ ∩ [0, 1] בקטעים באורך ε/2ᵏ', p, narrow, true);

      // Optional bottom panel: finite closed cover covers closure [0, 1]
      if (s.showFiniteCover) {
        const botOuter = { x: 0, y: view.h * 0.66, w: view.w, h: view.h * 0.34 };
        const botBox = insetBox(botOuter, { l: narrow ? 28 : 38, r: narrow ? 16 : 22, t: 22, b: 22 });
        ctx.save();
        ctx.fillStyle = withAlpha(p.paper2, 0.35);
        ctx.fillRect(botBox.x, botBox.y, botBox.w, botBox.h);

        const midY = botBox.y + botBox.h * 0.55;
        ctx.strokeStyle = p.ink2;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(botBox.x, midY);
        ctx.lineTo(botBox.x + botBox.w, midY);
        ctx.stroke();

        // Illustrate 3 overlapping closed intervals whose union covers [0, 1]
        const fin = [
          { a: -0.02, b: 0.38 },
          { a: 0.33, b: 0.72 },
          { a: 0.68, b: 1.02 },
        ];
        fin.forEach((it, idx) => {
          const sxA = toX(it.a);
          const sxB = toX(it.b);
          const yOff = idx % 2 === 0 ? -9 : 2;
          ctx.fillStyle = withAlpha(p.eps, 0.25);
          ctx.strokeStyle = p.eps;
          ctx.lineWidth = 1.6;
          ctx.fillRect(sxA, midY + yOff, sxB - sxA, 8);
          ctx.strokeRect(sxA, midY + yOff, sxB - sxA, 8);
        });

        // Show closure [0, 1] covered completely
        ctx.strokeStyle = p.eps;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(toX(0), midY);
        ctx.lineTo(toX(1), midY);
        ctx.stroke();

        ctx.font = `11px ${p.fontUi}`;
        ctx.direction = 'ltr';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = p.ink2;
        ctx.fillText('0', toX(0), midY + 12);
        ctx.fillText('1', toX(1), midY + 12);
        ctx.restore();

        drawPanelTitle(ctx, botBox, 'כיסוי סופי סגור מכסה גם את הסגור [0, 1] ⇒ סכום האורכים ≥ 1', p, narrow);
      }
      return;
    }

    if (setPreset === 'cantor') {
      const box = insetBox({ x: 0, y: 0, w: view.w, h: view.h }, {
        l: narrow ? 36 : 44,
        r: narrow ? 50 : 64,
        t: 28,
        b: 28,
      });

      ctx.save();
      ctx.fillStyle = withAlpha(p.paper2, 0.35);
      ctx.fillRect(box.x, box.y, box.w, box.h);

      const toX = (v: number) => box.x + v * box.w;
      const stages = s.k + 1;
      const rowPitch = box.h / Math.max(stages, 3);
      const barH = Math.min(20, rowPitch * 0.48);

      for (let j = 0; j <= s.k; j++) {
        const st = cantorStage(j);
        const cy = box.y + (j + 0.5) * (box.h / stages);
        const isCurrent = j === s.k;

        // Draw faint track [0, 1] showing removed middle thirds
        ctx.fillStyle = withAlpha(p.eps, isCurrent ? 0.12 : 0.06);
        ctx.fillRect(toX(0), cy - barH / 2, box.w, barH);

        // Draw kept closed intervals of C_j
        ctx.fillStyle = isCurrent ? p.curve : withAlpha(p.curve, 0.55);
        for (const it of st.intervals) {
          const sx = toX(it.a);
          const sw = Math.max(1.2, (it.b - it.a) * box.w);
          ctx.fillRect(sx, cy - barH / 2, sw, barH);
        }

        // Left label: C_j
        ctx.font = `${isCurrent ? 700 : 500} ${narrow ? 10 : 11}px ${p.fontUi}`;
        ctx.direction = 'ltr';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isCurrent ? p.ink : p.ink2;
        const subDigits = '₀₁₂₃₄₅₆₇₈₉';
        ctx.fillText(`C${subDigits[j] ?? j}`, box.x - 6, cy);

        // Right label: total length (2/3)^j
        ctx.textAlign = 'left';
        ctx.fillStyle = isCurrent ? p.curve : p.ink2;
        ctx.fillText(fmtNum(st.totalLength, 3), box.x + box.w + 6, cy);
      }

      // Bottom ticks 0, 1/3, 2/3, 1
      ctx.strokeStyle = p.ink2;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(box.x, box.y + box.h);
      ctx.lineTo(box.x + box.w, box.y + box.h);
      ctx.stroke();

      ctx.font = `11px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = p.ink2;
      for (const [val, txt] of [
        [0, '0'],
        [1 / 3, '1/3'],
        [2 / 3, '2/3'],
        [1, '1'],
      ] as const) {
        ctx.fillText(txt, toX(val), box.y + box.h + 5);
      }
      ctx.restore();

      drawPanelTitle(ctx, box, `בניית קבוצת קנטור עד שלב k = ${s.k} (2ᵏ קטעים, אורך כולל (2/3)ᵏ)`, p, narrow, true);
      return;
    }

    // segment2d (single box vs unbounded line in ℝ²)
    const box = insetBox({ x: 0, y: 0, w: view.w, h: view.h }, {
      l: narrow ? 40 : 48,
      r: narrow ? 14 : 18,
      t: 28,
      b: 26,
    });
    const xRange: [number, number] = s.showLine ? [-4, 4] : [-0.2, 1.2];
    const yRange: [number, number] = [-0.6, 0.6];
    const plot = makePlot(
      box,
      {
        min: xRange[0],
        max: xRange[1],
        ticks: s.showLine ? [-4, -2, 0, 2, 4] : [0, 0.25, 0.5, 0.75, 1],
        format: (v) => fmtNum(v, 2),
      },
      { min: yRange[0], max: yRange[1], ticks: [-0.5, -0.25, 0, 0.25, 0.5], format: (v) => fmtNum(v, 2) },
    );

    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.restore();

    drawAxes(ctx, plot, p);

    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x, box.y, box.w, box.h);
    ctx.clip();

    if (!s.showLine) {
      // Single rectangle [0, 1] × [-ε/2, ε/2]
      const x1 = plot.px(segBox.xMin);
      const x2 = plot.px(segBox.xMax);
      const yTop = plot.py(segBox.yMax);
      const yBot = plot.py(segBox.yMin);
      ctx.fillStyle = withAlpha(p.delta, 0.28);
      ctx.strokeStyle = p.delta;
      ctx.lineWidth = 1.8;
      ctx.fillRect(x1, yTop, x2 - x1, yBot - yTop);
      ctx.strokeRect(x1, yTop, x2 - x1, yBot - yTop);

      // The segment [0, 1] × {0}
      ctx.strokeStyle = p.curve;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(x1, plot.py(0));
      ctx.lineTo(x2, plot.py(0));
      ctx.stroke();

      // Endpoints
      ctx.fillStyle = p.curve;
      for (const ex of [x1, x2]) {
        ctx.beginPath();
        ctx.arc(ex, plot.py(0), 4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Countably many boxes covering [-4, 4] × {0} (part of unbounded line ℝ × {0})
      for (const b of lineCov.boxes) {
        const x1 = plot.px(b.xMin);
        const x2 = plot.px(b.xMax);
        const yTop = plot.py(b.yMax);
        const yBot = plot.py(b.yMin);
        ctx.fillStyle = withAlpha(p.delta, 0.28);
        ctx.strokeStyle = p.delta;
        ctx.lineWidth = 1.3;
        ctx.fillRect(x1, yTop, x2 - x1, Math.max(2, yBot - yTop));
        ctx.strokeRect(x1, yTop, x2 - x1, Math.max(2, yBot - yTop));
      }

      // Infinite line ℝ × {0}
      const y0 = plot.py(0);
      ctx.strokeStyle = p.curve;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(box.x + 6, y0);
      ctx.lineTo(box.x + box.w - 6, y0);
      ctx.stroke();

      // Arrows at both ends indicating unboundedness
      ctx.fillStyle = p.curve;
      ctx.beginPath();
      ctx.moveTo(box.x + 2, y0);
      ctx.lineTo(box.x + 11, y0 - 4.5);
      ctx.lineTo(box.x + 11, y0 + 4.5);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(box.x + box.w - 2, y0);
      ctx.lineTo(box.x + box.w - 11, y0 - 4.5);
      ctx.lineTo(box.x + box.w - 11, y0 + 4.5);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();

    drawPanelTitle(
      ctx,
      box,
      s.showLine
        ? 'ציר x במישור ℝ²: כיסוי בן מנייה בסכום שטחים < ε (לא חסום ⇒ אין תכולה אפס)'
        : 'הקטע [0, 1] × {0} במישור ℝ² בתוך מלבן יחיד בשטח ε',
      p,
      narrow,
      true,
    );
  };

  const drawGraph = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 460;
    const pr = GRAPH_PRESETS[graphPreset];
    const box = insetBox({ x: 0, y: 0, w: view.w, h: view.h }, {
      l: narrow ? 40 : 48,
      r: narrow ? 14 : 18,
      t: 28,
      b: 26,
    });
    const yTicks = graphPreset === 'sin1x' ? [-1, -0.5, 0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1];
    const plot = makePlot(
      box,
      { min: 0, max: 1, ticks: [0, 0.25, 0.5, 0.75, 1], format: (v) => fmtNum(v, 2) },
      { min: pr.yRange[0], max: pr.yRange[1], ticks: yTicks, format: (v) => fmtNum(v, 2) },
    );

    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.restore();

    drawAxes(ctx, plot, p);

    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x, box.y - 2, box.w, box.h + 4);
    ctx.clip();

    // Zero baseline for sin1x
    if (pr.yRange[0] < 0 && pr.yRange[1] > 0) {
      ctx.strokeStyle = withAlpha(p.ink3, 0.65);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(box.x, plot.py(0));
      ctx.lineTo(box.x + box.w, plot.py(0));
      ctx.stroke();
    }

    // Strip box [0, δ] × [-1, 1] for sin(1/x)
    if (graphCov.stripBox) {
      const sb = graphCov.stripBox;
      const x1 = plot.px(sb.xMin);
      const x2 = plot.px(sb.xMax);
      const yTop = plot.py(sb.yMax);
      const yBot = plot.py(sb.yMin);
      ctx.fillStyle = withAlpha(p.eps, 0.22);
      ctx.strokeStyle = p.eps;
      ctx.lineWidth = 1.6;
      ctx.fillRect(x1, yTop, x2 - x1, yBot - yTop);
      ctx.strokeRect(x1, yTop, x2 - x1, yBot - yTop);

      // Vertical limit segment {0} × [-1, 1] in closure
      ctx.strokeStyle = withAlpha(p.eps, 0.85);
      ctx.lineWidth = 2.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(x1, yTop);
      ctx.lineTo(x1, yBot);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Covering rectangles I_k × [m_k, M_k]
    ctx.fillStyle = withAlpha(p.delta, 0.26);
    ctx.strokeStyle = withAlpha(p.delta, 0.82);
    ctx.lineWidth = graphCov.boxes.length <= 40 ? 1.2 : 0.7;
    for (const b of graphCov.boxes) {
      const x1 = plot.px(b.xMin);
      const x2 = plot.px(b.xMax);
      const yTop = plot.py(b.yMax);
      const yBot = plot.py(b.yMin);
      const h = Math.max(1.5, yBot - yTop);
      ctx.fillRect(x1, yTop, Math.max(1, x2 - x1), h);
      ctx.strokeRect(x1, yTop, Math.max(1, x2 - x1), h);
    }

    // Graph curve y = g(x)
    ctx.strokeStyle = p.curve;
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    if (graphPreset === 'sin1x') {
      const samples = 1400;
      const xStart = 0.005;
      for (let i = 0; i <= samples; i++) {
        // Dense sampling near 0 via u^2 mapping
        const u = i / samples;
        const xv = xStart + (1 - xStart) * u * u;
        const yv = pr.f(xv);
        const sx = plot.px(xv);
        const sy = plot.py(yv);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
    } else {
      const samples = 360;
      for (let i = 0; i <= samples; i++) {
        const u = i / samples;
        const xv = graphPreset === 'sqrt' ? u * u : u;
        const yv = pr.f(xv);
        const sx = plot.px(xv);
        const sy = plot.py(yv);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
    }
    ctx.stroke();

    ctx.restore();

    drawPanelTitle(
      ctx,
      box,
      graphPreset === 'sin1x'
        ? `כיסוי גרף sin(1/x): פס [0, δ] × [-1, 1] + ${s.n} מלבנים`
        : `כיסוי הגרף של ${pr.formula} ב-${s.n} מלבנים Iₖ × [mₖ, Mₖ]`,
      p,
      narrow,
      true,
    );
  };

  const aspect = mode === 'sets' && setPreset === 'rationals' && s.showFiniteCover ? 1.25 : 1.55;
  const { canvasRef, invalidate } = useFigureCanvas(mode === 'sets' ? drawSets : drawGraph, {
    worldWidth: aspect,
    worldHeight: 1,
    animate: false,
  });
  useEffect(invalidate, [s, mode]);

  const onKeyDown = (e: KeyboardEvent) => {
    const inc = e.key === 'ArrowRight' || e.key === 'ArrowUp';
    const dec = e.key === 'ArrowLeft' || e.key === 'ArrowDown';
    if (!inc && !dec) return;
    e.preventDefault();
    const dir = inc ? 1 : -1;
    if (mode === 'graph') {
      userSet({ n: clamp(s.n + dir, 2, 120) });
    } else if (setPreset === 'cantor') {
      userSet({ k: clamp(s.k + dir, 0, 6) });
    } else if (setPreset === 'rationals') {
      userSet({ count: clamp(s.count + dir, 1, 30) });
    } else {
      userSet({ eps: Number(clamp(s.eps + dir * 0.05, 0.05, 0.8).toFixed(2)) });
    }
  };

  const offeredSets: SetPresetId[] = (props.presets ?? SET_PRESETS).filter(isSetPreset);
  const offeredGraphs: GraphPresetId[] = (props.presets ?? (['sin2pi', 'sqrt', 'sin1x'] as GraphPresetId[])).filter(
    isGraphPreset,
  );

  const readout =
    mode === 'sets' ? (
      setPreset === 'rationals' ? (
        <>
          <span data-readout="set">
            קבוצה: <Q>{'ℚ ∩ [0, 1]'}</Q> (בת מנייה וצפופה)
          </span>
          <span data-readout="cover">
            סכום <Q>{`N = ${s.count}`}</Q> הקטעים הראשונים:{' '}
            <Q>{`${fmtNum(ratCover.totalLength, 4)} < ε = ${fmtNum(s.eps, 2)}`}</Q>
          </span>
          <span data-readout="status">
            <strong>ממידה אפס</strong> (כיסוי בן מנייה); <strong>ללא תכולה אפס</strong> (כיסוי סופי סגור מכסה את{' '}
            <Q>{'[0, 1]'}</Q> ולכן סכומו <Q>{'≥ 1'}</Q>)
          </span>
        </>
      ) : setPreset === 'cantor' ? (
        <>
          <span data-readout="set">
            קבוצת קנטור בשלב <Q>{`k = ${s.k}`}</Q>: <Q>{`2^{${s.k}} = ${cantor.count}`}</Q> קטעים באורך{' '}
            <Q>{`3^{-${s.k}} = ${fmtNum(cantor.intervalLength, 4)}`}</Q>
          </span>
          <span data-readout="cover">
            סכום האורכים: <Q>{`(2/3)^{${s.k}} = ${fmtNum(cantor.totalLength, 4)}`}</Q>
          </span>
          <span data-readout="status">
            <strong>אינה בת מנייה</strong>, קומפקטית, ובעלת <strong>תכולה אפס</strong> (ולכן גם ממידה אפס)
          </span>
        </>
      ) : (
        <>
          <span data-readout="set">
            {s.showLine ? (
              <>
                קבוצה במישור <Q>{'ℝ²'}</Q>: ציר <Q>{'x'}</Q>, כלומר <Q>{'ℝ × {0}'}</Q> (לא חסום)
              </>
            ) : (
              <>
                קבוצה במישור <Q>{'ℝ²'}</Q>: הקטע <Q>{'[0, 1] × {0}'}</Q> (חסום וסגור)
              </>
            )}
          </span>
          <span data-readout="cover">
            {s.showLine ? (
              <>
                סכום שטחי <Q>{'8'}</Q> המלבנים המוצגים:{' '}
                <Q>{`${fmtNum(lineCov.totalArea, 4)} < ε = ${fmtNum(s.eps, 2)}`}</Q>
              </>
            ) : (
              <>
                שטח המלבן היחיד <Q>{`[0, 1] × [-${fmtNum(s.eps / 2, 3)}, ${fmtNum(s.eps / 2, 3)}]`}</Q>:{' '}
                <Q>{`v(R) = ${fmtNum(segBox.area, 2)}`}</Q>
              </>
            )}
          </span>
          <span data-readout="status">
            {s.showLine ? (
              <>
                <strong>ממידה אפס</strong> (איחוד בן מנייה של קטעים), אך <strong>ללא תכולה אפס</strong> (אינו חסום)
              </>
            ) : (
              <>
                במישור <Q>{'ℝ²'}</Q>: <strong>בעל תכולה אפס</strong> (בישר <Q>{'ℝ'}</Q> הקטע <Q>{'[0, 1]'}</Q> אינו
                ממידה אפס!)
              </>
            )}
          </span>
        </>
      )
    ) : (
      <>
        <span data-readout="preset">
          גרף של <Q>{GRAPH_PRESETS[graphPreset].formula}</Q> על <Q>{GRAPH_PRESETS[graphPreset].domainText}</Q>
        </span>
        <span data-readout="boxes">
          {graphPreset === 'sin1x' ? (
            <>
              פס <Q>{`[0, ${fmtNum(s.delta, 2)}] × [-1, 1]`}</Q> (שטח <Q>{fmtNum(graphCov.stripArea, 3)}</Q>) +{' '}
              <Q>{`${s.n}`}</Q> מלבנים (שטח <Q>{fmtNum(graphCov.rectArea, 3)}</Q>)
            </>
          ) : (
            <>
              מספר מלבנים: <Q>{`n = ${s.n}`}</Q>
            </>
          )}
        </span>
        <span data-readout="area">
          סכום שטחי כל המלבנים: <Q>{`∑ v(R_k) = ${fmtNum(graphCov.totalArea, 4)}`}</Q>
        </span>
      </>
    );

  const controls =
    mode === 'sets' ? (
      <>
        {offeredSets.length > 1 && (
          <div class="group" role="group" aria-label="קבוצה">
            {offeredSets.map((id) => (
              <Toggle
                key={id}
                label={
                  id === 'rationals' ? (
                    <bdi dir="ltr">ℚ ∩ [0, 1]</bdi>
                  ) : id === 'cantor' ? (
                    'קבוצת קנטור'
                  ) : (
                    <>
                      קטע ב-<bdi dir="ltr">ℝ²</bdi>
                    </>
                  )
                }
                on={setPreset === id}
                onChange={() => userSet({ preset: id })}
              />
            ))}
          </div>
        )}
        {setPreset === 'rationals' && (
          <>
            <div class="group" role="group" aria-label="תצוגת השוואה">
              <Toggle
                label="השוואה לכיסוי סופי סגור"
                on={s.showFiniteCover}
                onChange={(v) => userSet({ showFiniteCover: v })}
              />
            </div>
            <Slider
              label="תקציב אורך ε"
              value={s.eps}
              min={0.05}
              max={0.8}
              step={0.05}
              format={(v) => fmtNum(v, 2)}
              onChange={(v) => userSet({ eps: v })}
            />
            <Slider
              label="מספר רציונליים מוצגים N"
              value={s.count}
              min={1}
              max={30}
              step={1}
              format={(v) => String(Math.round(v))}
              onChange={(v) => userSet({ count: Math.round(v) })}
            />
          </>
        )}
        {setPreset === 'cantor' && (
          <Slider
            label="שלב הבנייה k"
            value={s.k}
            min={0}
            max={6}
            step={1}
            format={(v) => String(Math.round(v))}
            onChange={(v) => userSet({ k: Math.round(v) })}
          />
        )}
        {setPreset === 'segment2d' && (
          <>
            <div class="group" role="group" aria-label="מצב הקבוצה">
              <Toggle
                label="הרחבה לישר שלם"
                on={s.showLine}
                onChange={(v) => userSet({ showLine: v })}
              />
            </div>
            <Slider
              label={s.showLine ? 'תקציב שטח כולל ε' : 'שטח המלבן ε'}
              value={s.eps}
              min={0.05}
              max={0.8}
              step={0.05}
              format={(v) => fmtNum(v, 2)}
              onChange={(v) => userSet({ eps: v })}
            />
          </>
        )}
      </>
    ) : (
      <>
        {offeredGraphs.length > 1 && (
          <div class="group" role="group" aria-label="פונקציה">
            {offeredGraphs.map((id) => (
              <Toggle
                key={id}
                label={<bdi dir="ltr">{GRAPH_PRESETS[id].chip}</bdi>}
                on={graphPreset === id}
                onChange={() => userSet({ preset: id })}
              />
            ))}
          </div>
        )}
        <Slider
          label="מספר מלבנים n"
          value={s.n}
          min={2}
          max={120}
          step={1}
          format={(v) => String(Math.round(v))}
          onChange={(v) => userSet({ n: Math.round(v) })}
        />
        {graphPreset === 'sin1x' && (
          <Slider
            label="רוחב הפס השמאלי δ"
            value={s.delta}
            min={0.02}
            max={0.3}
            step={0.02}
            format={(v) => fmtNum(v, 2)}
            onChange={(v) => userSet({ delta: v })}
          />
        )}
      </>
    );

  return (
    <SimShell
      fig={props.id}
      label={
        mode === 'sets'
          ? `איור חי: השוואה בין קבוצות ממידה אפס לקבוצות בעלות תכולה אפס — הרציונליים בקטע, קבוצת קנטור, וקטע לעומת ישר במישור. ${describe()}`
          : `איור חי: כיסוי גרף של פונקציה רציפה במספר סופי של מלבנים וחישוב סכום שטחיהם. ${describe()}`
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
