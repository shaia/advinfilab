/**
 * Lesson 7.4's figure: level sets L_c(F), regular vs critical values, local graph solvability (IFT),
 * the linear tangent subspace T_p = ker DF(p) through the origin vs the affine tangent line p + T_p,
 * the normal gradient vector ∇F(p), and singular points where ∇F(p) = 0.
 *
 * Upper panel: [-2, 2]² with faint background contours of F, the highlighted level set L_c(F), all
 * critical points of F (prominently marked when they lie on L_c(F), muted when off L_c(F)), a movable
 * point p(t) ∈ L_c(F), the gradient normal vector ∇F(p), the affine tangent line p + T_p, and the
 * linear tangent subspace T_p = ker DF(p) through the origin.
 * Lower panel: graphs along t ∈ [0, 1] of ‖∇F(p(t))‖₂, F_x(p(t)), and F_y(p(t)), with the active t marked.
 *
 * Every geometric quantity comes from src/math/leveltangent.ts. No animation.
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  C_STEP,
  PRESETS,
  PRESET_IDS,
  T_MAX,
  T_MIN,
  T_STEP,
  analyzePoint,
  fmtNum,
  nearestParam,
  type LocalGraph,
  type PresetId,
  type TangentView,
} from '~/math/leveltangent';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo } from './core/canvas';
import { contourLines } from './core/contour';
import { arrow, withAlpha } from './core/ink';
import { drawAxes, drawCurve, insetBox, makePlot } from './core/plot';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

/** Left-to-right island inside Hebrew text (U+2066 … U+2069) with no-break spaces. */
const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'vertical-tangent': `באליפסה ${ltr('x² + 4y² = c')} (${ltr('c > 0')}): הזיזו את ${ltr('p')} לנקודה שבה ${ltr('F_y(p) = 0')}, כך שרק ${ltr('x = h(y)')} מובטח מקומית (ולא ${ltr('y = g(x)')}).`,
  'compare-tangent': `בנקודה רגולרית שבה הישר המשיק אינו עובר בראשית: הציגו יחד את תת-המרחב ${ltr('T_p = ker DF(p)')} (דרך הראשית) ואת הישר האפיני ${ltr('p + T_p')}.`,
  'hit-singularity': `בחרו ערך קריטי (${ltr('c = 0')} בהיפרבולה, בחוד או בלמניסקטה) והזיזו את ${ltr('p')} לנקודה הסינגולרית שבה ${ltr('∇F(p) = (0, 0)')}.`,
};

interface State {
  preset: PresetId;
  c: number;
  t: number;
  tangentView: TangentView;
}

export interface LevelTangentProps {
  id: string;
  preset?: PresetId;
  presets?: PresetId[];
  c?: number;
  t?: number;
  tangentView?: TangentView;
  tasks?: string[];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r2 = (v: number) => Math.round(v * 100) / 100;
const snapZero = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);
const fmt2 = (v: number) => fmtNum(r2(snapZero(v)));

function fresh(p: LevelTangentProps): State {
  const preset: PresetId = p.preset && p.preset in PRESETS ? p.preset : 'ellipse';
  const pr = PRESETS[preset];
  const cRaw = typeof p.c === 'number' ? p.c : pr.cDefault;
  const tRaw = typeof p.t === 'number' ? p.t : 0.12;
  const tv: TangentView = p.tangentView === 'linear' || p.tangentView === 'both' ? p.tangentView : 'affine';
  return {
    preset,
    c: r2(clamp(cRaw, pr.cMin, pr.cMax)),
    t: r2(clamp(tRaw, T_MIN, T_MAX)),
    tangentView: tv,
  };
}

const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{p.children}</bdi>
  </b>
);

function localGraphHebrew(g: LocalGraph): string {
  switch (g) {
    case 'both':
      return `גם ${ltr('y = g(x)')} וגם ${ltr('x = h(y)')} (${ltr('F_x ≠ 0, F_y ≠ 0')})`;
    case 'y-of-x':
      return `רק ${ltr('y = g(x)')} מובטח (${ltr('F_y ≠ 0, F_x = 0')}, משיק אופקי)`;
    case 'x-of-y':
      return `רק ${ltr('x = h(y)')} מובטח (${ltr('F_x ≠ 0, F_y = 0')}, משיק אנכי)`;
    default:
      return `משפט הפונקציה הסתומה אינו חל (${ltr('∇F = 0')})`;
  }
}

function localGraphShort(g: LocalGraph): string {
  switch (g) {
    case 'both':
      return 'y=g(x) ✓  |  x=h(y) ✓';
    case 'y-of-x':
      return 'y=g(x) ✓  |  x=h(y) ✗';
    case 'x-of-y':
      return 'y=g(x) ✗  |  x=h(y) ✓';
    default:
      return 'IFT ✗  (∇F = 0)';
  }
}

function formatLinearEq(fx: number, fy: number, rhs: number, vars: [string, string]): string {
  const a = r2(snapZero(fx));
  const b = r2(snapZero(fy));
  const d = r2(snapZero(rhs));
  const signB = b < 0 ? '−' : '+';
  return `${fmtNum(a)}·${vars[0]} ${signB} ${fmtNum(Math.abs(b))}·${vars[1]} = ${fmtNum(d)}`;
}

export default function LevelTangent(props: LevelTangentProps) {
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');
  const planeRef = useRef<{ cx: number; cy: number; ppu: number; bound: number } | null>(null);
  const dragging = useRef(false);

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const pr = PRESETS[s.preset];
  const info = useMemo(() => analyzePoint(s.preset, s.c, s.t), [s.preset, s.c, s.t]);
  const branches = useMemo(() => pr.branches(s.c), [s.preset, s.c]);

  // Background level curves of F for geometric context
  const bgContours = useMemo(() => {
    const B = pr.bound;
    return contourLines(pr.f, { xmin: -B, xmax: B, ymin: -B, ymax: B }, { nx: 72, ny: 72, step: pr.contourStep, offset: 0.5, maxLevelsPerCell: 6 });
  }, [s.preset]);

  /** Student-driven state change: evaluates and ticks guided tasks. subscribeSteps NEVER calls this. */
  const userSet = (patch: Partial<State>) => {
    const nextPreset: PresetId = patch.preset && patch.preset in PRESETS ? patch.preset : s.preset;
    const nextPr = PRESETS[nextPreset];
    const nextC = r2(
      clamp(
        typeof patch.c === 'number' ? patch.c : patch.preset && patch.preset !== s.preset ? nextPr.cDefault : s.c,
        nextPr.cMin,
        nextPr.cMax,
      ),
    );
    const nextT = r2(clamp(typeof patch.t === 'number' ? patch.t : s.t, T_MIN, T_MAX));
    const nextView: TangentView = patch.tangentView ?? s.tangentView;
    const next: State = { preset: nextPreset, c: nextC, t: nextT, tangentView: nextView };
    setS(next);

    const a = analyzePoint(next.preset, next.c, next.t);
    const id = props.id;
    if (
      has('vertical-tangent') &&
      next.preset === 'ellipse' &&
      next.c > 0.01 &&
      a.isRegularPoint &&
      Math.abs(a.grad[1]) < 0.16 &&
      Math.abs(a.grad[0]) > 0.1
    ) {
      markTask(`${id}:vertical-tangent`);
    }
    if (has('compare-tangent') && next.tangentView === 'both' && a.isRegularPoint && Math.abs(a.affineRhs) > 0.15) {
      markTask(`${id}:compare-tangent`);
    }
    if (
      has('hit-singularity') &&
      (next.preset === 'hyperbola' || next.preset === 'cusp' || next.preset === 'lemniscate') &&
      Math.abs(next.c) < 1e-7 &&
      !a.isEmpty &&
      a.gradNorm < 0.08
    ) {
      markTask(`${id}:hit-singularity`);
    }
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          const preset: PresetId = typeof st.preset === 'string' && st.preset in PRESETS ? (st.preset as PresetId) : prev.preset;
          const nextPr = PRESETS[preset];
          const c = typeof st.c === 'number' ? r2(clamp(st.c, nextPr.cMin, nextPr.cMax)) : r2(clamp(prev.c, nextPr.cMin, nextPr.cMax));
          const t = typeof st.t === 'number' ? r2(clamp(st.t, T_MIN, T_MAX)) : prev.t;
          const tangentView: TangentView =
            st.tangentView === 'affine' || st.tangentView === 'linear' || st.tangentView === 'both' ? st.tangentView : prev.tangentView;
          return { preset, c, t, tangentView };
        });
      }),
    [props.id],
  );

  const describe = () => {
    if (info.isEmpty) {
      return `קבוצת הגובה של ${pr.formula} = ${fmt2(s.c)} ריקה. זהו ערך רגולרי באופן ריק.`;
    }
    const status = info.isRegularValue ? 'ערך רגולרי' : 'ערך קריטי';
    const ptStr = info.p ? `(${fmt2(info.p[0])}, ${fmt2(info.p[1])})` : '';
    const grStr = `(${fmt2(info.grad[0])}, ${fmt2(info.grad[1])})`;
    return `${pr.name}: ${pr.formula} = ${fmt2(s.c)} (${status}). נקודה p = ${ptStr}, גרדיאנט ${grStr}, נורמה ${fmt2(info.gradNorm)}.`;
  };

  useEffect(() => {
    const timer = setTimeout(() => setLive(describe()), 280);
    return () => clearTimeout(timer);
  }, [s]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 420;
    const splitY = view.h * 0.65;
    const B = pr.bound;

    // ---------------- Upper panel: level set L_c(F), tangent spaces, gradient normal
    const outer = insetBox({ x: 0, y: 0, w: view.w, h: splitY }, { l: narrow ? 28 : 34, r: 10, t: narrow ? 46 : 10, b: 22 });
    const side = Math.min(outer.w, outer.h);
    const box = { x: outer.x + (outer.w - side) / 2, y: outer.y + (outer.h - side) / 2, w: side, h: side };
    const ppu = side / (2 * B);
    const cx = box.x + side / 2;
    const cy = box.y + side / 2;
    planeRef.current = { cx, cy, ppu, bound: B };
    const X = (x: number) => cx + x * ppu;
    const Y = (y: number) => cy - y * ppu;

    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x, box.y, box.w, box.h);
    ctx.clip();

    // Subtle paper background
    ctx.fillStyle = p.paper;
    ctx.fillRect(box.x, box.y, box.w, box.h);

    // Faint background level curves of F
    ctx.lineWidth = 0.9;
    ctx.lineJoin = 'round';
    for (const cl of bgContours) {
      ctx.strokeStyle = withAlpha(p.ink3, 0.35);
      ctx.setLineDash(cl.k < 0 ? [3, 3] : []);
      ctx.beginPath();
      cl.points.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
      if (cl.closed) ctx.closePath();
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Coordinate axes
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(box.x, cy);
    ctx.lineTo(box.x + side, cy);
    ctx.moveTo(cx, box.y);
    ctx.lineTo(cx, box.y + side);
    ctx.stroke();

    // Origin dot (important reference for T_p = ker DF(p))
    ctx.fillStyle = p.ink3;
    ctx.beginPath();
    ctx.arc(cx, cy, 2.5, 0, 2 * Math.PI);
    ctx.fill();

    // Active level set L_c(F)
    for (const br of branches) {
      if (br.isolated && br.points.length === 1) {
        const [ix, iy] = br.points[0];
        ctx.fillStyle = p.curve;
        ctx.beginPath();
        ctx.arc(X(ix), Y(iy), 5, 0, 2 * Math.PI);
        ctx.fill();
        continue;
      }
      if (br.points.length < 2) continue;
      ctx.strokeStyle = p.curve;
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      br.points.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
      if (br.closed) ctx.closePath();
      ctx.stroke();
    }

    // Critical points of F: highlighted in pointOut when on L_c(F), muted in ink3 when off L_c(F)
    for (const cp of pr.criticalPoints) {
      const onLevel = Math.abs(cp.value - s.c) < 1e-6;
      const sx = X(cp.p[0]);
      const sy = Y(cp.p[1]);
      const rad = onLevel ? 7 : 4.5;
      ctx.save();
      ctx.strokeStyle = onLevel ? p.pointOut : p.ink3;
      ctx.lineWidth = onLevel ? 2.2 : 1.4;
      ctx.beginPath();
      ctx.arc(sx, sy, rad, 0, 2 * Math.PI);
      ctx.stroke();
      const d = rad * 0.65;
      ctx.beginPath();
      ctx.moveTo(sx - d, sy - d);
      ctx.lineTo(sx + d, sy + d);
      ctx.moveTo(sx - d, sy + d);
      ctx.lineTo(sx + d, sy - d);
      ctx.stroke();
      ctx.restore();
    }

    // Linear tangent subspace T_p = ker DF(p) (through origin) & affine tangent line p + T_p (through p)
    if (info.p && info.isRegularPoint && info.tangentUnit && info.normalUnit) {
      const [px, py] = info.p;
      const [tx, ty] = info.tangentUnit;
      const [nx, ny] = info.normalUnit;
      const span = 2 * B * 1.5;

      // Linear subspace T_p through (0, 0)
      if (s.tangentView === 'linear' || s.tangentView === 'both') {
        ctx.save();
        ctx.strokeStyle = p.limit;
        ctx.lineWidth = 2.0;
        ctx.setLineDash([7, 4]);
        ctx.beginPath();
        ctx.moveTo(X(-span * tx), Y(-span * ty));
        ctx.lineTo(X(span * tx), Y(span * ty));
        ctx.stroke();
        ctx.setLineDash([]);
        // Emphasize origin on T_p
        ctx.fillStyle = p.limit;
        ctx.beginPath();
        ctx.arc(cx, cy, 4, 0, 2 * Math.PI);
        ctx.fill();
        // Label T_p near origin
        ctx.font = `600 11px ${p.fontUi}`;
        ctx.direction = 'ltr';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText('T_p', cx + 6, cy - 5);
        ctx.restore();
      }

      // Affine tangent line p + T_p through p
      if (s.tangentView === 'affine' || s.tangentView === 'both') {
        ctx.save();
        ctx.strokeStyle = p.delta;
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(X(px - span * tx), Y(py - span * ty));
        ctx.lineTo(X(px + span * tx), Y(py + span * ty));
        ctx.stroke();
        ctx.restore();
      }

      // Right-angle marker between ∇F(p) and tangent line at p (when affine line is shown)
      const sq = 0.14;
      if (s.tangentView !== 'linear') {
        ctx.save();
        ctx.strokeStyle = p.ink2;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(X(px + sq * tx), Y(py + sq * ty));
        ctx.lineTo(X(px + sq * (tx + nx)), Y(py + sq * (ty + ny)));
        ctx.lineTo(X(px + sq * nx), Y(py + sq * ny));
        ctx.stroke();
        ctx.restore();
      }

      // Gradient normal vector ∇F(p) arrow from p (scaled monotonically to stay legible)
      const arrowLen = Math.min(0.95, 0.28 + 0.16 * Math.log1p(info.gradNorm));
      const gxEnd = px + arrowLen * nx;
      const gyEnd = py + arrowLen * ny;
      arrow(ctx, X(px), Y(py), X(gxEnd), Y(gyEnd), { color: p.neg, width: 2.3, head: 9 });

      // Label ∇F near arrow tip
      ctx.save();
      ctx.font = `600 11px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.neg;
      ctx.fillText('∇F', X(gxEnd + 0.16 * nx), Y(gyEnd + 0.16 * ny));
      ctx.restore();
    }

    // Active point p on L_c(F)
    if (info.p) {
      const [px, py] = info.p;
      ctx.save();
      ctx.beginPath();
      ctx.arc(X(px), Y(py), 5.8, 0, 2 * Math.PI);
      ctx.fillStyle = info.isRegularPoint ? p.accent : p.pointOut;
      ctx.fill();
      ctx.strokeStyle = p.paper;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    } else {
      // Empty level set notice
      ctx.save();
      ctx.font = `600 13px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.ink2;
      ctx.fillText('L_c(F) = ∅', cx, cy - 18);
      ctx.restore();
    }

    ctx.restore();

    // Frame & tick labels
    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.strokeRect(box.x, box.y, box.w, box.h);
    ctx.fillStyle = p.ink2;
    ctx.font = `11px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const v of [-2, -1, 0, 1, 2]) ctx.fillText(String(v), X(v), box.y + side + 4);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const v of [-2, -1, 0, 1, 2]) ctx.fillText(String(v), box.x - 5, Y(v));
    ctx.restore();

    // Legend strip (LTR)
    ctx.save();
    ctx.font = `600 ${narrow ? 11 : 12.5}px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const toolsW = 3 * 34 + 2 * 6 + 16;
    const line1 = `${pr.formula} = ${fmt2(s.c)}`;
    const line2 = info.isEmpty ? 'L_c = ∅  (regular)' : localGraphShort(info.localGraph);
    const lx = narrow ? 8 : box.x + 8;
    const ly = narrow ? 14 : box.y + 14;
    const room = narrow ? Math.max(60, view.w - toolsW - lx) : side - 16;
    if (!narrow) {
      const wText = Math.min(room, Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width));
      ctx.fillStyle = withAlpha(p.paper, 0.86);
      ctx.fillRect(lx - 4, ly - 10, wText + 8, 38);
    }
    ctx.fillStyle = p.ink;
    ctx.fillText(line1, lx, ly, room);
    ctx.fillStyle = info.isEmpty ? p.limit : info.isRegularPoint ? p.delta : p.pointOut;
    ctx.fillText(line2, lx, ly + 18, room);
    ctx.restore();

    // ---------------- Lower panel: ‖∇F(p(t))‖₂, F_x(p(t)), F_y(p(t)) along t ∈ [0, 1]
    const box2 = insetBox({ x: 0, y: splitY, w: view.w, h: view.h - splitY }, { l: narrow ? 36 : 44, r: 12, t: narrow ? 24 : 18, b: 24 });
    if (info.isEmpty) {
      ctx.save();
      ctx.strokeStyle = p.rule;
      ctx.strokeRect(box2.x, box2.y, box2.w, box2.h);
      ctx.font = `600 12px ${p.fontUi}`;
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.ink2;
      ctx.fillText('קבוצת הגובה ריקה — אין נקודות לבדוק, ולכן הערך רגולרי באופן ריק', box2.x + box2.w / 2, box2.y + box2.h / 2, box2.w - 16);
      ctx.restore();
      return;
    }

    // Compute clean y-range from sampled gradient components along t ∈ [0, 1]
    let yMax = 1.5;
    let yMin = -1.5;
    for (let i = 0; i <= 80; i++) {
      const a = analyzePoint(s.preset, s.c, i / 80);
      yMax = Math.max(yMax, a.gradNorm, a.grad[0], a.grad[1]);
      yMin = Math.min(yMin, a.grad[0], a.grad[1]);
    }
    const pad = Math.max(0.4, (yMax - yMin) * 0.12);
    const yLo = Math.floor((yMin - pad) * 2) / 2;
    const yHi = Math.ceil((yMax + pad) * 2) / 2;
    const plot = makePlot(
      box2,
      { min: 0, max: 1, ticks: [0, 0.25, 0.5, 0.75, 1], format: fmtNum },
      { min: yLo, max: yHi, ticks: narrow ? [yLo, 0, yHi] : undefined, format: fmtNum },
    );
    drawAxes(ctx, plot, p);

    // Zero baseline
    ctx.save();
    ctx.strokeStyle = p.ink3;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(box2.x, plot.py(0));
    ctx.lineTo(box2.x + box2.w, plot.py(0));
    ctx.stroke();
    ctx.restore();

    // Curves: F_x (dashed pos), F_y (dotted neg), ‖∇F‖₂ (solid curve)
    drawCurve(ctx, plot, (t) => analyzePoint(s.preset, s.c, t).grad[0], { color: p.pos, width: 1.5, dash: [5, 3], samples: 160 });
    drawCurve(ctx, plot, (t) => analyzePoint(s.preset, s.c, t).grad[1], { color: p.neg, width: 1.5, dash: [2, 3], samples: 160 });
    drawCurve(ctx, plot, (t) => analyzePoint(s.preset, s.c, t).gradNorm, { color: p.curve, width: 2.2, samples: 160 });

    // Current t vertical guide and dots
    const sx = plot.px(s.t);
    ctx.save();
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(sx, box2.y);
    ctx.lineTo(sx, box2.y + box2.h);
    ctx.stroke();
    ctx.setLineDash([]);

    const dot = (yv: number, col: string, rad: number) => {
      ctx.beginPath();
      ctx.arc(sx, plot.py(yv), rad, 0, 2 * Math.PI);
      ctx.fillStyle = col;
      ctx.fill();
    };
    dot(info.grad[0], p.pos, 3.6);
    dot(info.grad[1], p.neg, 3.6);
    dot(info.gradNorm, info.isRegularPoint ? p.curve : p.pointOut, 4.8);

    // Lower panel legend
    ctx.font = `600 ${narrow ? 10.5 : 11.5}px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    const labY = box2.y - 3;
    ctx.fillStyle = p.curve;
    ctx.fillText('— ‖∇F‖₂', box2.x + 2, labY);
    ctx.fillStyle = p.pos;
    ctx.fillText('--- F_x', box2.x + (narrow ? 66 : 78), labY);
    ctx.fillStyle = p.neg;
    ctx.fillText('··· F_y', box2.x + (narrow ? 124 : 142), labY);
    ctx.restore();
  };

  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: 1, worldHeight: 1.22, animate: false });
  useEffect(invalidate, [s, bgContours, branches]);

  const worldFromPointer = (e: PointerEvent): [number, number] | null => {
    const pl = planeRef.current;
    if (!pl) return null;
    const x = (e.offsetX - pl.cx) / pl.ppu;
    const y = (pl.cy - e.offsetY) / pl.ppu;
    if (Math.abs(x) > pl.bound * 1.05 || Math.abs(y) > pl.bound * 1.05) return null;
    return [x, y];
  };

  const movePointTo = (pt: [number, number]) => {
    const t = nearestParam(s.preset, s.c, pt[0], pt[1]);
    if (t !== null) userSet({ t });
  };

  const onPointerDown = (e: PointerEvent) => {
    const pt = worldFromPointer(e);
    if (!pt) return;
    dragging.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    movePointTo(pt);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging.current) return;
    const pt = worldFromPointer(e);
    if (pt) movePointTo(pt);
  };
  const onPointerUp = () => {
    dragging.current = false;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const d = e.key === 'ArrowRight' ? T_STEP : -T_STEP;
      userSet({ t: r2(clamp(s.t + d, T_MIN, T_MAX)) });
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const d = e.key === 'ArrowUp' ? C_STEP : -C_STEP;
      userSet({ c: r2(clamp(s.c + d, pr.cMin, pr.cMax)) });
    }
  };

  const offered = (props.presets ?? PRESET_IDS).filter((id) => id in PRESETS);

  const readout = (
    <>
      <span data-readout="level">
        קבוצת הגובה <Q>{`${pr.formula} = ${fmt2(s.c)}`}</Q>:{' '}
        {info.isEmpty
          ? 'ריקה — ערך רגולרי (באופן ריק)'
          : info.isRegularValue
            ? 'ערך רגולרי (כל נקודה על העקום רגולרית)'
            : 'ערך קריטי (יש נקודה סינגולרית על העקום)'}
      </span>
      {!info.isEmpty && info.p && (
        <>
          <span data-readout="point">
            נקודה <Q>{`p = (${fmt2(info.p[0])}, ${fmt2(info.p[1])})`}</Q>; גרדיאנט{' '}
            <Q>{`∇F(p) = (${fmt2(info.grad[0])}, ${fmt2(info.grad[1])})`}</Q>;{' '}
            <Q>{`‖∇F(p)‖₂ = ${fmt2(info.gradNorm)}`}</Q>
          </span>
          <span data-readout="tangent">
            {info.isRegularPoint ? (
              <>
                מרחב משיק <Q>{`T_p: ${formatLinearEq(info.grad[0], info.grad[1], 0, ['v₁', 'v₂'])}`}</Q>; ישר אפיני{' '}
                <Q>{`p + T_p: ${formatLinearEq(info.grad[0], info.grad[1], info.affineRhs, ['x', 'y'])}`}</Q>
              </>
            ) : (
              'נקודה סינגולרית: ∇F(p) = (0, 0), הדיפרנציאל אינו על ℝ ואין מרחב משיק מוגדר כגרעין'
            )}
          </span>
          <span data-readout="local-graph">גרף מקומי ליד p: {localGraphHebrew(info.localGraph)}</span>
        </>
      )}
    </>
  );

  const controls = (
    <>
      {offered.length > 1 && (
        <div class="group" role="group" aria-label="הפונקציה">
          {offered.map((id) => (
            <Toggle key={id} label={<bdi dir="ltr">{PRESETS[id].formula}</bdi>} on={s.preset === id} onChange={() => userSet({ preset: id })} />
          ))}
        </div>
      )}
      <div class="group" role="group" aria-label="הצגת המרחב המשיק">
        <Toggle label={<bdi dir="ltr">p + T_p</bdi>} on={s.tangentView === 'affine'} onChange={() => userSet({ tangentView: 'affine' })} />
        <Toggle label={<bdi dir="ltr">T_p + (p + T_p)</bdi>} on={s.tangentView === 'both'} onChange={() => userSet({ tangentView: 'both' })} />
        <Toggle label={<bdi dir="ltr">T_p = ker DF</bdi>} on={s.tangentView === 'linear'} onChange={() => userSet({ tangentView: 'linear' })} />
      </div>
      <Slider label="גובה c" value={s.c} min={pr.cMin} max={pr.cMax} step={C_STEP} format={(v) => fmt2(v)} onChange={(v) => userSet({ c: r2(v) })} />
      <Slider label="פרמטר t על העקום" value={s.t} min={T_MIN} max={T_MAX} step={T_STEP} format={(v) => fmt2(v)} onChange={(v) => userSet({ t: r2(v) })} />
    </>
  );

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: קבוצת גובה, נקודות קריטיות, וקטור גרדיאנט נורמלי, מרחב משיק לינארי וישר משיק אפיני, וגרף רכיבי הגרדיאנט לאורך העקום. גררו על המישור כדי להזיז את הנקודה p; במקלדת, חצים ימינה ושמאלה ל-t, למעלה ולמטה ל-c. ${describe()}`}
      canvasRef={canvasRef}
      aspect={1 / 1.22}
      live={live}
      tasks={tasks}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      cursor="crosshair"
      onReset={() => {
        setS(fresh(props));
        setLive('האיור אופס.');
      }}
      readout={readout}
      controls={controls}
    />
  );
}
