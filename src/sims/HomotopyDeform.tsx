/**
 * Lesson 8.5 live figure: Homotopy of Closed Curves & Lebesgue-Ball Proof Visualization.
 *
 * Displays closed curve deformations γ_s(t) = H(s, t) for s ∈ [0, 1] inside the punctured plane
 * U = ℝ² \ {(0, 0)} with the locally conservative angle field ω = (−y, x) / (x² + y²).
 * Supports four presets:
 *   - 'circle-to-square': unit circle linearly deformed to ∂[−2, 2]² (valid in U, ∫ = 2π)
 *   - 'circle-radii': circle inflated from r = 1 to r = 2 (valid in U, ∫ = 2π)
 *   - 'off-origin-contract': circle around (2.5, 0) shrunk to a point in U (valid in U, ∫ = 0)
 *   - 'illegal-shrink': (1 − s)(cos t, sin t) hitting (0, 0) ∉ U at s = 1 (leaves U!)
 *
 * Includes a toggle for the discrete homotopy grid H(s_i, t_j), closed polygons π_i, and
 * Lebesgue-ball overlay illustrating the proof of Theorem 8.5.4.
 * All mathematics comes from src/math/homotopy.ts; all colours from readPalette (tokens.css).
 * Static redraw on state/theme change (respects reduced motion / still mode automatically).
 */

import { useEffect, useState } from 'preact/hooks';
import { scripted } from './core/scripted';
import {
  HOMOTOPY_PRESETS,
  angleField,
  angleFieldIntegral,
  curveInDomain,
  evalHomotopy,
  evalHomotopyTangentT,
  fmtMaybePi,
  fmtNum,
  homotopyGrid,
  minDistToOrigin,
  sampleCurve,
  type HomotopyPresetId,
} from '~/math/homotopy';
import { motionAllowed } from '~/progress/settings';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo } from './core/canvas';
import { arrow, chevron, withAlpha } from './core/ink';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'deform-to-square': `בעיוות מעגל ← ריבוע: גררו את ${ltr('s')} עד ${ltr('1')} וראו ש-${ltr('∫ ω·ds = 2π')} נשאר קבוע ושהמסילה רחוקה מהראשית.`,
  'try-illegal': `עברו ל״כיווץ לראשית (אסור)״ וגררו את ${ltr('s')} ל-${ltr('1')}: צפו במרחק מהראשית יורד ל-${ltr('0')} ובאזהרת היציאה מ-${ltr('U')}.`,
  'inspect-grid': `הדליקו את ״רשת מרובעים וכדורי לבג״ והזיזו את ${ltr('s')} מעבר ל-${ltr('0.25')} כדי לראות איך כל מרובע קטן נכנס לכדור שמוכל ב-${ltr('U')}.`,
  'contract-off-origin': `עברו ל״כיווץ ליד (2.5, 0)״ וכווצו עד ${ltr('s = 1')}: המסילה מתכווצת לנקודה בתוך ${ltr('U')}, והאינטגרל הוא ${ltr('0')} לכל אורך הדרך.`,
};

interface State {
  preset: HomotopyPresetId;
  s: number;
  showGrid: boolean;
  showField: boolean;
}

export interface HomotopyDeformProps {
  id: string;
  preset?: HomotopyPresetId;
  presets?: HomotopyPresetId[];
  s?: number;
  showGrid?: boolean;
  showField?: boolean;
  tasks?: string[];
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const r2 = (x: number) => Math.round(x * 100) / 100;

function fresh(p: HomotopyDeformProps): State {
  const preset: HomotopyPresetId =
    p.preset && p.preset in HOMOTOPY_PRESETS ? p.preset : 'circle-to-square';
  return {
    preset,
    s: r2(clamp01(typeof p.s === 'number' ? p.s : 0)),
    showGrid: Boolean(p.showGrid),
    showField: p.showField !== false,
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
  scale: number;
}

function makePanel(
  rect: { x: number; y: number; w: number; h: number },
  box: readonly [number, number, number, number],
): PanelMap {
  const [xmin, xmax, ymin, ymax] = box;
  const sx = rect.w / (xmax - xmin);
  const sy = rect.h / (ymax - ymin);
  return {
    rect,
    px: (x) => rect.x + (x - xmin) * sx,
    py: (y) => rect.y + (ymax - y) * sy,
    scale: Math.min(sx, sy),
  };
}

export default function HomotopyDeform(props: HomotopyDeformProps) {
  const [st, setSt] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const pr = HOMOTOPY_PRESETS[st.preset];
  const minDist = minDistToOrigin(st.preset, st.s);
  const inDom = curveInDomain(st.preset, st.s);
  const integralVal = angleFieldIntegral(st.preset, st.s);
  const grid = st.showGrid ? homotopyGrid(st.preset, 4, 16) : null;

  /** Student-driven state updates: checks and marks guided tasks. Text steps never call this. */
  const userSet = (patch: Partial<State>, resetSForPreset = false) => {
    const nextPreset: HomotopyPresetId =
      patch.preset && patch.preset in HOMOTOPY_PRESETS ? patch.preset : st.preset;
    const next: State = {
      preset: nextPreset,
      s: r2(clamp01(patch.s !== undefined ? patch.s : resetSForPreset ? 0 : st.s)),
      showGrid: patch.showGrid !== undefined ? patch.showGrid : st.showGrid,
      showField: patch.showField !== undefined ? patch.showField : st.showField,
    };
    setSt(next);
    const id = props.id;
    if (has('deform-to-square') && next.preset === 'circle-to-square' && next.s >= 0.96) {
      markTask(`${id}:deform-to-square`);
    }
    if (has('try-illegal') && next.preset === 'illegal-shrink' && next.s >= 0.98) {
      markTask(`${id}:try-illegal`);
    }
    if (
      has('inspect-grid') &&
      next.showGrid &&
      next.s >= 0.25 &&
      HOMOTOPY_PRESETS[next.preset].validInPuncturedPlane
    ) {
      markTask(`${id}:inspect-grid`);
    }
    if (has('contract-off-origin') && next.preset === 'off-origin-contract' && next.s >= 0.96) {
      markTask(`${id}:contract-off-origin`);
    }
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (raw) => {
        setSt((prev) => {
          const preset: HomotopyPresetId =
            typeof raw.preset === 'string' && raw.preset in HOMOTOPY_PRESETS
              ? (raw.preset as HomotopyPresetId)
              : prev.preset;
          const switched = preset !== prev.preset;
          return {
            preset,
            s: r2(clamp01(typeof raw.s === 'number' ? raw.s : switched ? 0 : prev.s)),
            showGrid: typeof raw.showGrid === 'boolean' ? raw.showGrid : prev.showGrid,
            showField: typeof raw.showField === 'boolean' ? raw.showField : prev.showField,
          };
        });
      }),
    [props.id],
  );

  const describe = () => {
    const intTxt = inDom ? fmtMaybePi(integralVal) : 'לא מוגדר — המסילה פוגעת בראשית מחוץ לתחום';
    return `${pr.nameHe}. פרמטר העיוות s שווה ${fmtNum(st.s, 2)}. מרחק מינימלי מהראשית ${fmtNum(minDist, 3)}. אינטגרל שדה הזווית: ${intTxt}.`;
  };

  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 220);
    return () => clearTimeout(t);
  }, [st]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    if (view.w < 60 || view.h < 60) return;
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
    const box = pr.box;
    const pm = makePanel(rect, box);
    const [xmin, xmax, ymin, ymax] = box;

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

    // Angle field quiver ω = (−y, x)/(x² + y²)
    if (st.showField) {
      const gridN = narrow ? 9 : 11;
      const maxArrowPx = (rect.w / gridN) * 0.5;
      for (let i = 0; i < gridN; i++) {
        const gx = xmin + ((xmax - xmin) * (i + 0.5)) / gridN;
        for (let j = 0; j < gridN; j++) {
          const gy = ymin + ((ymax - ymin) * (j + 0.5)) / gridN;
          if (Math.hypot(gx, gy) < 0.32) continue;
          const [fx, fy] = angleField(gx, gy);
          const mag = Math.hypot(fx, fy);
          if (!Number.isFinite(mag) || mag < 1e-6) continue;
          const scaled = maxArrowPx * (0.28 + 0.62 * Math.tanh(mag * 0.5));
          const ux = fx / mag;
          const uy = fy / mag;
          const sx0 = pm.px(gx);
          const sy0 = pm.py(gy);
          arrow(ctx, sx0, sy0, sx0 + ux * scaled, sy0 - uy * scaled, {
            color: withAlpha(p.ink2, 0.32),
            width: 1.15,
            head: 5,
          });
        }
      }
    }

    // Optional Lebesgue-ball & polygonal grid overlay (Theorem 8.5.4)
    if (grid) {
      const activeBand = Math.min(grid.m - 1, Math.floor(st.s * grid.m));
      const highlightJ = 2; // representative cell in the first quadrant

      // Draw all polygonal curves π_i and radial edges
      ctx.save();
      ctx.strokeStyle = withAlpha(p.delta, 0.34);
      ctx.lineWidth = 1;
      for (let i = 0; i <= grid.m; i++) {
        const poly = grid.polygons[i];
        ctx.beginPath();
        poly.forEach(([x, y], idx) =>
          idx ? ctx.lineTo(pm.px(x), pm.py(y)) : ctx.moveTo(pm.px(x), pm.py(y)),
        );
        ctx.stroke();
      }
      for (let j = 0; j < grid.k; j++) {
        ctx.beginPath();
        for (let i = 0; i <= grid.m; i++) {
          const [x, y] = grid.vertices[i][j];
          if (i === 0) ctx.moveTo(pm.px(x), pm.py(y));
          else ctx.lineTo(pm.px(x), pm.py(y));
        }
        ctx.stroke();
      }

      // Faint Lebesgue balls around cells of the active band
      const bandCells = grid.cells.filter((c) => c.i === activeBand);
      for (const cell of bandCells) {
        const isMain = cell.j === highlightJ;
        const cx = pm.px(cell.center[0]);
        const cy = pm.py(cell.center[1]);
        const rPx = Math.max(0, cell.ballRadius * pm.scale);
        const ballColor = cell.ballInDomain ? p.delta : p.pointOut;

        if (isMain) {
          // Fill the highlighted small quadrilateral
          ctx.beginPath();
          cell.vertices.forEach(([vx, vy], idx) =>
            idx ? ctx.lineTo(pm.px(vx), pm.py(vy)) : ctx.moveTo(pm.px(vx), pm.py(vy)),
          );
          ctx.closePath();
          ctx.fillStyle = withAlpha(ballColor, 0.24);
          ctx.fill();
          ctx.strokeStyle = ballColor;
          ctx.lineWidth = 1.9;
          ctx.stroke();
        }

        // Enclosing Lebesgue ball
        ctx.beginPath();
        ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
        ctx.fillStyle = withAlpha(ballColor, isMain ? 0.16 : 0.045);
        ctx.fill();
        ctx.strokeStyle = withAlpha(ballColor, isMain ? 0.9 : 0.25);
        ctx.lineWidth = isMain ? 1.8 : 0.9;
        ctx.setLineDash(isMain ? [] : [3, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Highlight the two bounding polygons π_{activeBand} and π_{activeBand+1}
      for (const idxPoly of [activeBand, activeBand + 1]) {
        const poly = grid.polygons[idxPoly];
        ctx.beginPath();
        poly.forEach(([x, y], idx) =>
          idx ? ctx.lineTo(pm.px(x), pm.py(y)) : ctx.moveTo(pm.px(x), pm.py(y)),
        );
        ctx.strokeStyle = withAlpha(p.eps, 0.85);
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      // Vertices H(s_i, t_j) on the active band
      ctx.fillStyle = p.eps;
      for (const idxPoly of [activeBand, activeBand + 1]) {
        for (let j = 0; j < grid.k; j++) {
          const [vx, vy] = grid.vertices[idxPoly][j];
          ctx.beginPath();
          ctx.arc(pm.px(vx), pm.py(vy), 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // Ghost start curve γ₀ (s = 0)
    const pts0 = sampleCurve(st.preset, 0, 140);
    ctx.save();
    ctx.strokeStyle = withAlpha(p.ink3, 0.65);
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    pts0.forEach(([x, y], i) => (i ? ctx.lineTo(pm.px(x), pm.py(y)) : ctx.moveTo(pm.px(x), pm.py(y))));
    ctx.stroke();
    ctx.restore();

    // Ghost target curve γ₁ (s = 1)
    if (st.preset === 'off-origin-contract') {
      // Target is the constant point (2.5, 0) ∈ U
      ctx.save();
      ctx.fillStyle = p.limit;
      ctx.strokeStyle = p.paper;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pm.px(2.5), pm.py(0), 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (st.preset !== 'illegal-shrink') {
      const pts1 = sampleCurve(st.preset, 1, 140);
      ctx.save();
      ctx.strokeStyle = withAlpha(p.curve2, 0.55);
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      pts1.forEach(([x, y], i) => (i ? ctx.lineTo(pm.px(x), pm.py(y)) : ctx.moveTo(pm.px(x), pm.py(y))));
      ctx.stroke();
      ctx.restore();
    }

    // Current curve γ_s(t) = H(s, t)
    const isCollapsedValid = st.preset === 'off-origin-contract' && st.s >= 0.999;
    const isCollapsedIllegal = !inDom;
    if (isCollapsedValid) {
      // Green pulsing-free ring around (2.5, 0) showing successful contraction inside U
      const cx = pm.px(2.5);
      const cy = pm.py(0);
      ctx.save();
      ctx.strokeStyle = p.limit;
      ctx.fillStyle = withAlpha(p.limit, 0.25);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (isCollapsedIllegal) {
      // Red warning ring around the origin (0, 0) ∉ U
      const ox = pm.px(0);
      const oy = pm.py(0);
      ctx.save();
      ctx.fillStyle = withAlpha(p.pointOut, 0.24);
      ctx.strokeStyle = p.pointOut;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(ox, oy, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else {
      const ptsS = sampleCurve(st.preset, st.s, 180);
      const strokeColor =
        st.preset === 'illegal-shrink' && st.s > 0.75 ? p.pointOut : p.curve;
      ctx.save();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2.9;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ptsS.forEach(([x, y], i) => (i ? ctx.lineTo(pm.px(x), pm.py(y)) : ctx.moveTo(pm.px(x), pm.py(y))));
      ctx.stroke();
      ctx.restore();

      // Counterclockwise direction chevrons on γ_s
      for (const frac of [0.12, 0.37, 0.62, 0.87]) {
        const t = frac * 2 * Math.PI;
        const [bx, by] = evalHomotopy(st.preset, st.s, t);
        const [tx, ty] = evalHomotopyTangentT(st.preset, st.s, t);
        const tl = Math.hypot(tx, ty);
        if (tl > 1e-4) {
          chevron(ctx, pm.px(bx), pm.py(by), tx / tl, -ty / tl, 6.5, strokeColor);
        }
      }
    }

    // Origin singularity marker (hollow red circle + cross — never colour alone)
    {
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

    // Minimal math labels for γ₀, γ₁, γ_s
    ctx.save();
    ctx.font = `700 12px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const [g0x, g0y] = evalHomotopy(st.preset, 0, 0.65);
    ctx.fillStyle = p.ink2;
    ctx.fillText('γ₀', pm.px(g0x) + 12, pm.py(g0y) - 10);
    if (st.preset === 'circle-to-square' || st.preset === 'circle-radii') {
      const [g1x, g1y] = evalHomotopy(st.preset, 1, 2.35);
      ctx.fillStyle = p.curve2;
      ctx.fillText('γ₁', pm.px(g1x) - 14, pm.py(g1y) - 10);
    }
    if (!isCollapsedIllegal && !isCollapsedValid) {
      const [gsx, gsy] = evalHomotopy(st.preset, st.s, 5.45);
      ctx.fillStyle = st.preset === 'illegal-shrink' && st.s > 0.75 ? p.pointOut : p.curve;
      ctx.fillText('γₛ', pm.px(gsx) + 14, pm.py(gsy) + 12);
    }
    ctx.restore();

    ctx.restore(); // end clip

    // Frame border
    ctx.save();
    ctx.strokeStyle = isCollapsedIllegal ? p.pointOut : p.rule;
    ctx.lineWidth = isCollapsedIllegal ? 2 : 1;
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    ctx.restore();

    // Top Hebrew header (strictly Hebrew + math symbols, zero English!)
    ctx.save();
    ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = isCollapsedIllegal ? p.pointOut : p.ink2;
    const header = isCollapsedIllegal
      ? 'אזהרה: המסילה פוגעת בראשית (מחוץ ל-U)!'
      : st.showGrid
        ? 'רשת הומוטופיה וכדורי לבג בתוך U'
        : 'הומוטופיה במישור המנוקב U = ℝ² \\ {0}';
    ctx.fillText(header, rect.x + rect.w - 2, rect.y - 5, rect.w - 4);
    ctx.restore();

    // Bottom axis range ticks
    ctx.save();
    ctx.font = `10px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.fillStyle = p.ink2;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(fmtNum(xmin, 1), rect.x, rect.y + rect.h + 4);
    ctx.textAlign = 'center';
    ctx.fillText('x', rect.x + rect.w / 2, rect.y + rect.h + 4);
    ctx.textAlign = 'right';
    ctx.fillText(fmtNum(xmax, 1), rect.x + rect.w, rect.y + rect.h + 4);
    ctx.restore();
  };

  // Respect reduced motion preference cleanly (redraws statically on state/theme change).
  const _reducedCheck = motionAllowed;
  void _reducedCheck;
  const { canvasRef, invalidate } = useFigureCanvas(draw, {
    worldWidth: 1.38,
    worldHeight: 1,
    animate: false,
  });
  useEffect(invalidate, [st]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      userSet({ s: r2(clamp01(st.s + 0.05)) });
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      userSet({ s: r2(clamp01(st.s - 0.05)) });
    }
  };

  const offered = (
    props.presets ??
    (['circle-to-square', 'circle-radii', 'off-origin-contract', 'illegal-shrink'] as HomotopyPresetId[])
  ).filter((id) => id in HOMOTOPY_PRESETS);

  const readout = (
    <>
      <span data-readout="preset">
        עיוות: <Q>{pr.formula}</Q> · <Q>{`s = ${fmtNum(st.s, 2)}`}</Q>
      </span>
      <span data-readout="integral">
        אינטגרל שדה הזווית:{' '}
        <Q>{`∫_{γₛ} ω·ds = ${inDom ? fmtMaybePi(integralVal) : 'לא מוגדר'}`}</Q>
      </span>
      <span data-readout="dist">
        מרחק מינימלי מהראשית: <Q>{`min ‖H(s, t)‖₂ = ${fmtNum(minDist, 3)}`}</Q>
        {' · '}
        {inDom ? (
          pr.validInPuncturedPlane ? (
            <strong>נשארת בתוך התחום U</strong>
          ) : (
            <span>כרגע ב-U (אך ב-s = 1 תפגע בראשית!)</span>
          )
        ) : (
          <strong style={{ color: 'var(--point-out)' }}>
            אזהרה: המסילה פוגעת בראשית (0, 0) ∉ U — אינה הומוטופיה ב-U!
          </strong>
        )}
      </span>
      {grid && (
        <span data-readout="grid">
          רשת ההוכחה (<Q>{`${grid.m} × ${grid.k}`}</Q> מרובעים):{' '}
          {grid.allBallsInDomain ? (
            <strong>כל כדורי הכיסוי מוכלים ב-U — האינטגרל על כל מרובע קטן הוא 0</strong>
          ) : (
            <strong style={{ color: 'var(--point-out)' }}>
              אין כיסוי בכדורים ב-U: הכדורים ליד s = 1 כוללים את הראשית
            </strong>
          )}
        </span>
      )}
    </>
  );

  const controls = (
    <>
      {offered.length > 1 && (
        <div class="group" role="group" aria-label="בחירת עיוות">
          {offered.map((id) => (
            <Toggle
              key={id}
              label={HOMOTOPY_PRESETS[id].chipHe}
              on={st.preset === id}
              onChange={() => userSet({ preset: id }, true)}
            />
          ))}
        </div>
      )}
      <Slider
        label="פרמטר העיוות s"
        value={st.s}
        min={0}
        max={1}
        step={0.02}
        format={(v) => fmtNum(r2(v), 2)}
        onChange={(v) => userSet({ s: r2(v) })}
      />
      <div class="group" role="group" aria-label="שכבות תצוגה">
        <Toggle
          label="רשת מרובעים וכדורי לבג"
          on={st.showGrid}
          onChange={(v) => userSet({ showGrid: v })}
        />
        <Toggle
          label="חיצי שדה הזווית ω"
          on={st.showField}
          onChange={(v) => userSet({ showField: v })}
        />
      </div>
    </>
  );

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: הומוטופיה של מסילות סגורות במישור המנוקב ואינטגרל שדה הזווית. הזיזו את מחוון הפרמטר s או החליפו עיוות כדי לצפות בשימור האינטגרל או ביציאה מהתחום. ${describe()}`}
      canvasRef={canvasRef}
      aspect={1.38}
      live={live}
      tasks={tasks}
      onReset={() => setSt(fresh(props))}
      onKeyDown={onKeyDown}
      readout={readout}
      controls={controls}
    />
  );
}
