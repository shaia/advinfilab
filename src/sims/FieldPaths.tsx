/**
 * Lesson 8.4 live figure: Conservative Vector Fields, Potentials & Path Independence.
 *
 * Displays a 2D vector field quiver F(x, y) = (P, Q), potential contour lines φ = const (for the
 * conservative preset) or the polar angle rays & negative x-axis branch cut (for the angle field ω),
 * and two quadratic Bézier paths γ₁, γ₂ from p = (−1, −1) to q = (1, 1) with movable control points
 * c₁, c₂. Dragging c₂ (or moving its sliders) across the origin in the angle field makes the closed
 * difference integral ∮_{γ₁ * γ₂⁻} ω · ds = ∫_{γ₁} − ∫_{γ₂} jump discontinuously between 2π and 0.
 *
 * All integrals, crossed-partials residuals, and slit-plane potentials come from
 * src/math/conservative-field.ts. All canvas colours come from the theme Palette (tokens.css).
 * Static redraw on state/theme change (respects reduced motion / still mode automatically).
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { scripted } from './core/scripted';
import {
  FIELD_PRESETS,
  bezierCrossesSlitRay,
  bezierPoint,
  bezierTangent,
  evaluateTwoPaths,
  fmtMaybePi,
  fmtNum,
  sampleBezier,
  slitPlanePotential,
  type FieldPresetId,
  type Vec2,
} from '~/math/conservative-field';
import { motionAllowed } from '~/progress/settings';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo } from './core/canvas';
import { arrow, chevron, withAlpha } from './core/ink';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'conservative-same': `בשדה המשמר ${ltr('(2xy, x² + 3y²)')}: הזיזו את נקודת הבקרה ${ltr('c₂')} וראו ששני האינטגרלים נשארים שווים ל-${ltr('φ(q) − φ(p) = 4')}.`,
  'rotational-diff': `בשדה הסיבובי ${ltr('(−y, x)')}: הזיזו את ${ltr('c₂')} וראו שהאינטגרל על ${ltr('γ₂')} משתנה ושההפרש ${ltr('∮')} שונה מאפס.`,
  'angle-jump': `בשדה הזווית ${ltr('ω')}: העבירו את ${ltr('c₂')} מעבר לראשית אל אותו צד של ${ltr('γ₁')} (כך ש-${ltr('c₂x > c₂y')}) וראו שההפרש ${ltr('∮')} קופץ מ-${ltr('2π')} ל-${ltr('0')}.`,
  'angle-slit': `בשדה הזווית ${ltr('ω')}: הציגו את קווי הזווית וחתך ציר ${ltr('x')} השלילי, והשוו בין מסילה שאינה חוצה את החתך לבין מסילה שחוצה אותו.`,
};

interface State {
  preset: FieldPresetId;
  c1x: number;
  c1y: number;
  c2x: number;
  c2y: number;
  showContours: boolean;
  showLoop: boolean;
}

export interface FieldPathsProps {
  id: string;
  preset?: FieldPresetId;
  presets?: FieldPresetId[];
  c1x?: number;
  c1y?: number;
  c2x?: number;
  c2y?: number;
  showContours?: boolean;
  showLoop?: boolean;
  tasks?: string[];
}

const BOX = { xmin: -2.3, xmax: 2.3, ymin: -2.3, ymax: 2.3 };
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const r2 = (x: number) => Math.round(x * 100) / 100;

function fresh(p: FieldPathsProps): State {
  const preset: FieldPresetId = p.preset && p.preset in FIELD_PRESETS ? p.preset : 'conservative';
  const pr = FIELD_PRESETS[preset];
  return {
    preset,
    c1x: r2(clamp(typeof p.c1x === 'number' ? p.c1x : pr.defaultC1[0], -2, 2)),
    c1y: r2(clamp(typeof p.c1y === 'number' ? p.c1y : pr.defaultC1[1], -2, 2)),
    c2x: r2(clamp(typeof p.c2x === 'number' ? p.c2x : pr.defaultC2[0], -2, 2)),
    c2y: r2(clamp(typeof p.c2y === 'number' ? p.c2y : pr.defaultC2[1], -2, 2)),
    showContours: p.showContours !== false,
    showLoop: Boolean(p.showLoop),
  };
}

const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{scripted(p.children)}</bdi>
  </b>
);

interface PanelMap {
  rect: { x: number; y: number; w: number; h: number };
  px: (x: number) => number;
  py: (y: number) => number;
  wx: (sx: number) => number;
  wy: (sy: number) => number;
}

function makePanel(rect: { x: number; y: number; w: number; h: number }): PanelMap {
  const sx = rect.w / (BOX.xmax - BOX.xmin);
  const sy = rect.h / (BOX.ymax - BOX.ymin);
  return {
    rect,
    px: (x) => rect.x + (x - BOX.xmin) * sx,
    py: (y) => rect.y + (BOX.ymax - y) * sy,
    wx: (sxVal) => BOX.xmin + (sxVal - rect.x) / sx,
    wy: (syVal) => BOX.ymax - (syVal - rect.y) / sy,
  };
}

/** Marching-squares contour segments for a scalar function f(x, y) = level over BOX. */
function drawContourLevel(
  ctx: CanvasRenderingContext2D,
  pm: PanelMap,
  f: (x: number, y: number) => number,
  level: number,
  nx = 44,
  ny = 44,
) {
  const dx = (BOX.xmax - BOX.xmin) / nx;
  const dy = (BOX.ymax - BOX.ymin) / ny;
  const vals: number[][] = [];
  for (let i = 0; i <= nx; i++) {
    const col: number[] = [];
    const x = BOX.xmin + i * dx;
    for (let j = 0; j <= ny; j++) {
      col.push(f(x, BOX.ymin + j * dy) - level);
    }
    vals.push(col);
  }
  const interp = (a: number, b: number, va: number, vb: number) => {
    const denom = vb - va;
    if (Math.abs(denom) < 1e-12) return 0.5 * (a + b);
    return a + (-va / denom) * (b - a);
  };
  ctx.beginPath();
  for (let i = 0; i < nx; i++) {
    const x0 = BOX.xmin + i * dx;
    const x1 = x0 + dx;
    for (let j = 0; j < ny; j++) {
      const y0 = BOX.ymin + j * dy;
      const y1 = y0 + dy;
      const v00 = vals[i][j];
      const v10 = vals[i + 1][j];
      const v11 = vals[i + 1][j + 1];
      const v01 = vals[i][j + 1];
      const pts: [number, number][] = [];
      if ((v00 < 0) !== (v10 < 0)) pts.push([interp(x0, x1, v00, v10), y0]);
      if ((v10 < 0) !== (v11 < 0)) pts.push([x1, interp(y0, y1, v10, v11)]);
      if ((v11 < 0) !== (v01 < 0)) pts.push([interp(x1, x0, v11, v01), y1]);
      if ((v01 < 0) !== (v00 < 0)) pts.push([x0, interp(y1, y0, v01, v00)]);
      if (pts.length >= 2) {
        ctx.moveTo(pm.px(pts[0][0]), pm.py(pts[0][1]));
        ctx.lineTo(pm.px(pts[1][0]), pm.py(pts[1][1]));
      }
      if (pts.length === 4) {
        ctx.moveTo(pm.px(pts[2][0]), pm.py(pts[2][1]));
        ctx.lineTo(pm.px(pts[3][0]), pm.py(pts[3][1]));
      }
    }
  }
  ctx.stroke();
}

function drawDot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, stroke: string, width = 2) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}

export default function FieldPaths(props: FieldPathsProps) {
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');
  const panelRef = useRef<PanelMap | null>(null);
  const dragTarget = useRef<'c1' | 'c2' | null>(null);

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const pr = FIELD_PRESETS[s.preset];
  const pPt = pr.defaultP;
  const qPt = pr.defaultQ;
  const c1: Vec2 = [s.c1x, s.c1y];
  const c2: Vec2 = [s.c2x, s.c2y];
  const summary = evaluateTwoPaths(s.preset, pPt, c1, c2, qPt);
  const c1Moved = Math.hypot(s.c1x - pr.defaultC1[0], s.c1y - pr.defaultC1[1]) > 0.15;
  const c2Moved = Math.hypot(s.c2x - pr.defaultC2[0], s.c2y - pr.defaultC2[1]) > 0.15;
  const crossesSlit1 = s.preset === 'angle' && bezierCrossesSlitRay(pPt, c1, qPt);
  const crossesSlit2 = s.preset === 'angle' && bezierCrossesSlitRay(pPt, c2, qPt);
  const slitDiff = slitPlanePotential(qPt[0], qPt[1]) - slitPlanePotential(pPt[0], pPt[1]);

  /** Student-driven state updates: checks and marks guided tasks. Text steps never call this. */
  const userSet = (patch: Partial<State>, resetHandlesForPreset = false) => {
    const nextPreset: FieldPresetId = patch.preset && patch.preset in FIELD_PRESETS ? patch.preset : s.preset;
    const np = FIELD_PRESETS[nextPreset];
    const base = resetHandlesForPreset
      ? {
          ...s,
          preset: nextPreset,
          c1x: np.defaultC1[0],
          c1y: np.defaultC1[1],
          c2x: np.defaultC2[0],
          c2y: np.defaultC2[1],
        }
      : { ...s, ...patch, preset: nextPreset };
    const next: State = {
      ...base,
      ...patch,
      preset: nextPreset,
      c1x: r2(clamp(patch.c1x ?? base.c1x, -2, 2)),
      c1y: r2(clamp(patch.c1y ?? base.c1y, -2, 2)),
      c2x: r2(clamp(patch.c2x ?? base.c2x, -2, 2)),
      c2y: r2(clamp(patch.c2y ?? base.c2y, -2, 2)),
    };
    setS(next);
    const id = props.id;
    const nextSummary = evaluateTwoPaths(next.preset, np.defaultP, [next.c1x, next.c1y], [next.c2x, next.c2y], np.defaultQ);
    if (
      has('conservative-same') &&
      next.preset === 'conservative' &&
      Math.hypot(next.c2x - np.defaultC2[0], next.c2y - np.defaultC2[1]) > 0.25 &&
      Math.abs(nextSummary.diff) < 1e-6
    ) {
      markTask(`${id}:conservative-same`);
    }
    if (
      has('rotational-diff') &&
      next.preset === 'rotational' &&
      Math.hypot(next.c2x - np.defaultC2[0], next.c2y - np.defaultC2[1]) > 0.25 &&
      Math.abs(nextSummary.diff) > 0.1
    ) {
      markTask(`${id}:rotational-diff`);
    }
    if (
      has('angle-jump') &&
      next.preset === 'angle' &&
      !nextSummary.hitsOrigin1 &&
      !nextSummary.hitsOrigin2 &&
      Math.abs(nextSummary.diff) < 1e-3 &&
      next.c2x > next.c2y + 0.05
    ) {
      markTask(`${id}:angle-jump`);
    }
    if (
      has('angle-slit') &&
      next.preset === 'angle' &&
      next.showContours &&
      (patch.showContours === true || patch.preset === 'angle' || patch.c2x !== undefined || patch.c2y !== undefined)
    ) {
      markTask(`${id}:angle-slit`);
    }
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          const preset: FieldPresetId =
            typeof st.preset === 'string' && st.preset in FIELD_PRESETS ? (st.preset as FieldPresetId) : prev.preset;
          const np = FIELD_PRESETS[preset];
          const switched = preset !== prev.preset;
          return {
            preset,
            c1x: r2(clamp(typeof st.c1x === 'number' ? st.c1x : switched ? np.defaultC1[0] : prev.c1x, -2, 2)),
            c1y: r2(clamp(typeof st.c1y === 'number' ? st.c1y : switched ? np.defaultC1[1] : prev.c1y, -2, 2)),
            c2x: r2(clamp(typeof st.c2x === 'number' ? st.c2x : switched ? np.defaultC2[0] : prev.c2x, -2, 2)),
            c2y: r2(clamp(typeof st.c2y === 'number' ? st.c2y : switched ? np.defaultC2[1] : prev.c2y, -2, 2)),
            showContours: typeof st.showContours === 'boolean' ? st.showContours : prev.showContours,
            showLoop: typeof st.showLoop === 'boolean' ? st.showLoop : prev.showLoop,
          };
        });
      }),
    [props.id],
  );

  const fmtVal = (v: number) => (s.preset === 'angle' ? fmtMaybePi(v) : fmtNum(v, 3));

  const describe = () => {
    const i1Txt = summary.hitsOrigin1 ? 'לא מוגדר (עובר בראשית)' : fmtVal(summary.i1);
    const i2Txt = summary.hitsOrigin2 ? 'לא מוגדר (עובר בראשית)' : fmtVal(summary.i2);
    const dTxt = Number.isFinite(summary.diff) ? fmtVal(summary.diff) : 'לא מוגדר';
    return `${pr.nameHe} ${pr.formula}. אינטגרל על γ₁ הוא ${i1Txt}, על γ₂ הוא ${i2Txt}, וההפרש על הלולאה הסגורה הוא ${dTxt}.`;
  };

  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 220);
    return () => clearTimeout(t);
  }, [s]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 420;
    const padTop = 28;
    const padBot = 24;
    const padSide = narrow ? 12 : 20;
    const availW = view.w - 2 * padSide;
    const availH = view.h - padTop - padBot;
    const sq = Math.min(availW, availH);
    const rect = {
      x: (view.w - sq) / 2,
      y: padTop + (availH - sq) / 2,
      w: sq,
      h: sq,
    };
    const pm = makePanel(rect);
    panelRef.current = pm;

    // Background & clip
    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.beginPath();
    ctx.rect(rect.x, rect.y, rect.w, rect.h);
    ctx.clip();

    // Axes
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rect.x, pm.py(0));
    ctx.lineTo(rect.x + rect.w, pm.py(0));
    ctx.moveTo(pm.px(0), rect.y);
    ctx.lineTo(pm.px(0), rect.y + rect.h);
    ctx.stroke();

    // Potential contours (conservative) OR polar angle rays & slit ray (angle field)
    if (s.showContours) {
      if (pr.potential) {
        ctx.save();
        ctx.strokeStyle = withAlpha(p.delta, 0.42);
        ctx.lineWidth = 1.25;
        for (const lvl of [-8, -4, -2, -1, 0, 1, 2, 4, 8]) {
          drawContourLevel(ctx, pm, pr.potential, lvl);
        }
        ctx.restore();
      } else if (s.preset === 'angle') {
        // Polar angle rays θ = const (level sets of θ on U_slit)
        ctx.save();
        ctx.strokeStyle = withAlpha(p.delta, 0.28);
        ctx.lineWidth = 1;
        const R = 3.5;
        for (const k of [-3, -2, -1, 0, 1, 2, 3]) {
          const ang = (k * Math.PI) / 4;
          ctx.beginPath();
          ctx.moveTo(pm.px(0), pm.py(0));
          ctx.lineTo(pm.px(R * Math.cos(ang)), pm.py(R * Math.sin(ang)));
          ctx.stroke();
        }
        // Negative x-axis slit {(x, 0) : x ≤ 0}
        ctx.strokeStyle = withAlpha(p.pointOut, 0.85);
        ctx.lineWidth = 2.4;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(pm.px(BOX.xmin), pm.py(0));
        ctx.lineTo(pm.px(0), pm.py(0));
        ctx.stroke();
        ctx.setLineDash([]);
        // Hebrew label on slit ray
        ctx.font = `600 ${narrow ? 10 : 11}px ${p.fontUi}`;
        ctx.direction = 'rtl';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = p.pointOut;
        ctx.fillText('חתך θ', pm.px(-1.15), pm.py(0) - 5);
        ctx.restore();
      }
    }

    // Vector field quiver
    const gridN = narrow ? 9 : 11;
    const maxArrowPx = (rect.w / gridN) * 0.56;
    for (let i = 0; i < gridN; i++) {
      const gx = BOX.xmin + ((BOX.xmax - BOX.xmin) * (i + 0.5)) / gridN;
      for (let j = 0; j < gridN; j++) {
        const gy = BOX.ymin + ((BOX.ymax - BOX.ymin) * (j + 0.5)) / gridN;
        if (pr.hasOriginSingularity && Math.hypot(gx, gy) < 0.28) continue;
        const [fx, fy] = pr.evalField(gx, gy);
        const mag = Math.hypot(fx, fy);
        if (!Number.isFinite(mag) || mag < 1e-6) continue;
        const scaled = maxArrowPx * (0.28 + 0.72 * Math.tanh(mag * 0.35));
        const ux = fx / mag;
        const uy = fy / mag;
        const sx0 = pm.px(gx);
        const sy0 = pm.py(gy);
        const sx1 = sx0 + ux * scaled;
        const sy1 = sy0 - uy * scaled;
        arrow(ctx, sx0, sy0, sx1, sy1, {
          color: withAlpha(p.ink2, 0.42),
          width: 1.25,
          head: 5.5,
        });
      }
    }

    // Optional shaded closed region between γ₁ and γ₂ when showLoop is enabled
    const pts1 = sampleBezier(pPt, c1, qPt, 80);
    const pts2 = sampleBezier(pPt, c2, qPt, 80);
    if (s.showLoop) {
      ctx.save();
      ctx.beginPath();
      pts1.forEach(([x, y], i) => (i ? ctx.lineTo(pm.px(x), pm.py(y)) : ctx.moveTo(pm.px(x), pm.py(y))));
      for (let i = pts2.length - 1; i >= 0; i--) {
        ctx.lineTo(pm.px(pts2[i][0]), pm.py(pts2[i][1]));
      }
      ctx.closePath();
      ctx.fillStyle = pr.conservative
        ? withAlpha(p.limit, 0.11)
        : Number.isFinite(summary.diff) && Math.abs(summary.diff) < 1e-4
          ? withAlpha(p.limit, 0.11)
          : withAlpha(p.eps, 0.14);
      ctx.fill();
      ctx.restore();
    }

    // Subtle control-handle tether lines (dashed)
    ctx.save();
    ctx.strokeStyle = withAlpha(p.ink3, 0.45);
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(pm.px(pPt[0]), pm.py(pPt[1]));
    ctx.lineTo(pm.px(c1[0]), pm.py(c1[1]));
    ctx.lineTo(pm.px(qPt[0]), pm.py(qPt[1]));
    ctx.moveTo(pm.px(pPt[0]), pm.py(pPt[1]));
    ctx.lineTo(pm.px(c2[0]), pm.py(c2[1]));
    ctx.lineTo(pm.px(qPt[0]), pm.py(qPt[1]));
    ctx.stroke();
    ctx.restore();

    // Path γ₁ (solid curve colour)
    ctx.save();
    ctx.strokeStyle = summary.hitsOrigin1 ? p.pointOut : p.curve;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    pts1.forEach(([x, y], i) => (i ? ctx.lineTo(pm.px(x), pm.py(y)) : ctx.moveTo(pm.px(x), pm.py(y))));
    ctx.stroke();
    ctx.restore();

    // Direction chevrons along γ₁
    for (const t of [0.32, 0.68]) {
      const [bx, by] = bezierPoint(pPt, c1, qPt, t);
      const [tx, ty] = bezierTangent(pPt, c1, qPt, t);
      const tl = Math.hypot(tx, ty);
      if (tl > 1e-6) {
        chevron(ctx, pm.px(bx), pm.py(by), tx / tl, -ty / tl, 6.5, summary.hitsOrigin1 ? p.pointOut : p.curve);
      }
    }

    // Path γ₂ (dashed curve2 colour; reverses chevron if showLoop to illustrate γ₁ * γ₂⁻)
    ctx.save();
    ctx.strokeStyle = summary.hitsOrigin2 ? p.pointOut : p.curve2;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    pts2.forEach(([x, y], i) => (i ? ctx.lineTo(pm.px(x), pm.py(y)) : ctx.moveTo(pm.px(x), pm.py(y))));
    ctx.stroke();
    ctx.restore();

    const dirSign2 = s.showLoop ? -1 : 1;
    for (const t of [0.32, 0.68]) {
      const [bx, by] = bezierPoint(pPt, c2, qPt, t);
      const [tx, ty] = bezierTangent(pPt, c2, qPt, t);
      const tl = Math.hypot(tx, ty);
      if (tl > 1e-6) {
        chevron(
          ctx,
          pm.px(bx),
          pm.py(by),
          (dirSign2 * tx) / tl,
          (-dirSign2 * ty) / tl,
          6.5,
          summary.hitsOrigin2 ? p.pointOut : p.curve2,
        );
      }
    }

    // Origin singularity marker for ω (hollow red circle + cross)
    if (pr.hasOriginSingularity) {
      const ox = pm.px(0);
      const oy = pm.py(0);
      ctx.save();
      ctx.fillStyle = p.paper;
      ctx.strokeStyle = p.pointOut;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(ox, oy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ox - 4, oy - 4);
      ctx.lineTo(ox + 4, oy + 4);
      ctx.moveTo(ox - 4, oy + 4);
      ctx.lineTo(ox + 4, oy - 4);
      ctx.stroke();
      ctx.restore();
    }

    // Curve labels γ₁, γ₂ near midpoints
    const m1 = bezierPoint(pPt, c1, qPt, 0.5);
    const m2 = bezierPoint(pPt, c2, qPt, 0.5);
    ctx.save();
    ctx.font = `700 12px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = summary.hitsOrigin1 ? p.pointOut : p.curve;
    ctx.fillText('γ₁', pm.px(m1[0]) + 13, pm.py(m1[1]) + 12);
    ctx.fillStyle = summary.hitsOrigin2 ? p.pointOut : p.curve2;
    ctx.fillText(s.showLoop ? 'γ₂⁻' : 'γ₂', pm.px(m2[0]) - 14, pm.py(m2[1]) - 12);
    ctx.restore();

    // Control handles c₁ (hollow ring) and c₂ (filled ring — primary draggable handle)
    drawDot(ctx, pm.px(c1[0]), pm.py(c1[1]), 5.5, p.paper, p.curve, 2.2);
    drawDot(ctx, pm.px(c2[0]), pm.py(c2[1]), 6.5, p.curve2, p.paper, 2.2);
    ctx.save();
    ctx.font = `600 11px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.fillStyle = p.curve;
    ctx.fillText('c₁', pm.px(c1[0]) + 9, pm.py(c1[1]) - 7);
    ctx.fillStyle = p.curve2;
    ctx.fillText('c₂', pm.px(c2[0]) + 10, pm.py(c2[1]) - 7);
    ctx.restore();

    // Endpoints p and q (distinct shapes: circle for p, square for q)
    drawDot(ctx, pm.px(pPt[0]), pm.py(pPt[1]), 5.5, p.ink, p.paper, 2);
    ctx.save();
    const qx = pm.px(qPt[0]);
    const qy = pm.py(qPt[1]);
    ctx.fillStyle = p.limit;
    ctx.strokeStyle = p.paper;
    ctx.lineWidth = 2;
    ctx.fillRect(qx - 5.5, qy - 5.5, 11, 11);
    ctx.strokeRect(qx - 5.5, qy - 5.5, 11, 11);
    ctx.font = `700 12px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.fillStyle = p.ink;
    ctx.fillText('p', pm.px(pPt[0]) - 14, pm.py(pPt[1]) + 14);
    ctx.fillStyle = p.limit;
    ctx.fillText('q', qx + 10, qy - 8);
    ctx.restore();

    ctx.restore(); // end clip

    // Frame border
    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    ctx.restore();

    // Top Hebrew header (no English!)
    ctx.save();
    ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = p.ink2;
    const subtitle = pr.potential
      ? 'שדה משמר וקווי גובה φ'
      : s.preset === 'angle'
        ? 'שדה הזווית במישור המנוקב'
        : 'שדה סיבובי (לא משמר)';
    ctx.fillText(subtitle, rect.x + rect.w - 2, rect.y - 5, rect.w - 4);
    ctx.restore();

    // Bottom axis range ticks
    ctx.save();
    ctx.font = `10px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.fillStyle = p.ink2;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(fmtNum(BOX.xmin, 1), rect.x, rect.y + rect.h + 4);
    ctx.textAlign = 'center';
    ctx.fillText('x', rect.x + rect.w / 2, rect.y + rect.h + 4);
    ctx.textAlign = 'right';
    ctx.fillText(fmtNum(BOX.xmax, 1), rect.x + rect.w, rect.y + rect.h + 4);
    ctx.restore();
  };

  // Respect motion preference: figure redraws cleanly on state/theme change (animate: false).
  const _reducedCheck = motionAllowed;
  void _reducedCheck;
  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: 1.38, worldHeight: 1, animate: false });
  useEffect(invalidate, [s]);

  const toWorldPoint = (e: PointerEvent): Vec2 | null => {
    const pm = panelRef.current;
    if (!pm) return null;
    if (e.offsetX < pm.rect.x || e.offsetX > pm.rect.x + pm.rect.w || e.offsetY < pm.rect.y || e.offsetY > pm.rect.y + pm.rect.h) {
      return null;
    }
    return [pm.wx(e.offsetX), pm.wy(e.offsetY)];
  };

  const onPointerDown = (e: PointerEvent) => {
    const pm = panelRef.current;
    const pt = toWorldPoint(e);
    if (!pm || !pt) return;
    const d1 = Math.hypot(e.offsetX - pm.px(s.c1x), e.offsetY - pm.py(s.c1y));
    const d2 = Math.hypot(e.offsetX - pm.px(s.c2x), e.offsetY - pm.py(s.c2y));
    dragTarget.current = d1 < 22 && d1 < d2 ? 'c1' : 'c2';
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    if (dragTarget.current === 'c1') {
      userSet({ c1x: r2(clamp(pt[0], -2, 2)), c1y: r2(clamp(pt[1], -2, 2)) });
    } else {
      userSet({ c2x: r2(clamp(pt[0], -2, 2)), c2y: r2(clamp(pt[1], -2, 2)) });
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!dragTarget.current) return;
    const pt = toWorldPoint(e);
    if (!pt) return;
    if (dragTarget.current === 'c1') {
      userSet({ c1x: r2(clamp(pt[0], -2, 2)), c1y: r2(clamp(pt[1], -2, 2)) });
    } else {
      userSet({ c2x: r2(clamp(pt[0], -2, 2)), c2y: r2(clamp(pt[1], -2, 2)) });
    }
  };

  const onPointerUp = () => {
    dragTarget.current = null;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const step = 0.1;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      userSet({ c2x: r2(clamp(s.c2x + step, -2, 2)) });
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      userSet({ c2x: r2(clamp(s.c2x - step, -2, 2)) });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      userSet({ c2y: r2(clamp(s.c2y + step, -2, 2)) });
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      userSet({ c2y: r2(clamp(s.c2y - step, -2, 2)) });
    }
  };

  const offered = (props.presets ?? (['conservative', 'rotational', 'angle'] as FieldPresetId[])).filter(
    (id) => id in FIELD_PRESETS,
  );

  const curlText =
    s.preset === 'conservative'
      ? '∂Q/∂x − ∂P/∂y = 2x − 2x = 0'
      : s.preset === 'rotational'
        ? '∂Q/∂x − ∂P/∂y = 1 − (−1) = 2 ≠ 0'
        : '∂Q/∂x − ∂P/∂y = 0 בכל ℝ² \\ {0}';

  const readout = (
    <>
      <span data-readout="field">
        שדה: <Q>{pr.formula}</Q> בתחום <Q>{pr.domain}</Q>
        {pr.potentialFormula && (
          <>
            {' · '}פוטנציאל: <Q>{pr.potentialFormula}</Q>
          </>
        )}
      </span>
      <span data-readout="integrals">
        <Q>{`∫_{γ₁} F·ds = ${summary.hitsOrigin1 ? 'לא מוגדר (עובר בראשית)' : fmtVal(summary.i1)}`}</Q>
        {' · '}
        <Q>{`∫_{γ₂} F·ds = ${summary.hitsOrigin2 ? 'לא מוגדר (עובר בראשית)' : fmtVal(summary.i2)}`}</Q>
        {summary.potentialDiff !== null && (
          <>
            {' · '}
            <Q>{`φ(q) − φ(p) = ${fmtNum(summary.potentialDiff, 3)}`}</Q>
          </>
        )}
      </span>
      <span data-readout="diff">
        הפרש (לולאה סגורה):{' '}
        <Q>{`∮_{γ₁*γ₂⁻} F·ds = ∫_{γ₁} − ∫_{γ₂} = ${Number.isFinite(summary.diff) ? fmtVal(summary.diff) : 'לא מוגדר'}`}</Q>
        {s.preset === 'angle' && !summary.hitsOrigin1 && !summary.hitsOrigin2 && (
          <>
            {' · '}
            {Math.abs(summary.diff) < 1e-3 ? (
              <strong>שני המסלולים מאותו צד של הראשית</strong>
            ) : (
              <strong>הלולאה מקיפה את הראשית!</strong>
            )}
          </>
        )}
      </span>
      <span data-readout="curl">
        נגזרות מוצלבות: <Q>{curlText}</Q>
        {s.preset === 'angle' && s.showContours && (
          <>
            {' · '}במישור החתוך: <Q>{`θ(q) − θ(p) = ${fmtMaybePi(slitDiff)}`}</Q>
            {!crossesSlit1 && !summary.hitsOrigin1 && ' (γ₁ נשארת בתחום החתוך)'}
            {crossesSlit2 && !summary.hitsOrigin2 && ' · γ₂ חוצה את החתך'}
          </>
        )}
      </span>
    </>
  );

  // Unused indicator suppressed cleanly
  void c1Moved;
  void c2Moved;

  const controls = (
    <>
      {offered.length > 1 && (
        <div class="group" role="group" aria-label="בחירת שדה">
          {offered.map((id) => (
            <Toggle
              key={id}
              label={<bdi dir="ltr">{FIELD_PRESETS[id].chip}</bdi>}
              on={s.preset === id}
              onChange={() => userSet({ preset: id }, true)}
            />
          ))}
        </div>
      )}
      <div class="group" role="group" aria-label="שכבות תצוגה">
        <Toggle
          label={s.preset === 'angle' ? 'קווי זווית וחתך' : 'קווי גובה φ'}
          on={s.showContours}
          onChange={(v) => userSet({ showContours: v })}
        />
        <Toggle label="לולאה סגורה γ₁ * γ₂⁻" on={s.showLoop} onChange={(v) => userSet({ showLoop: v })} />
      </div>
      <Slider
        label="נקודת בקרה c₂ — ציר x"
        value={s.c2x}
        min={-2}
        max={2}
        step={0.05}
        format={(v) => fmtNum(r2(v), 2)}
        onChange={(v) => userSet({ c2x: r2(v) })}
      />
      <Slider
        label="נקודת בקרה c₂ — ציר y"
        value={s.c2y}
        min={-2}
        max={2}
        step={0.05}
        format={(v) => fmtNum(r2(v), 2)}
        onChange={(v) => userSet({ c2y: r2(v) })}
      />
    </>
  );

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: שדה וקטורי במישור ושתי מסילות γ₁ ו-γ₂ מנקודה p לנקודה q. גררו את נקודת הבקרה c₂ או הזיזו את המחוונים כדי לשנות את γ₂ ולהשוות את האינטגרלים הקוויים. ${describe()}`}
      canvasRef={canvasRef}
      aspect={1.38}
      live={live}
      tasks={tasks}
      onReset={() => setS(fresh(props))}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      cursor="grab"
      readout={readout}
      controls={controls}
    />
  );
}
