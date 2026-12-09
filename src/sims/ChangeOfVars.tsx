/**
 * Lesson 9.6 live figures:
 *
 * 1. mode = 'jacobian' (fig-9-6a): Side-by-side (u, v) domain and (x, y) = g(u, v) image.
 *    Shows the coordinate grid, the square cell R = [u₀, u₀+h]×[v₀, v₀+h], its curved image g(R),
 *    the dashed linearized tangent parallelogram g(u₀,v₀) + J_g(u₀,v₀)([0,h]²), and orientation arrows.
 *    Demonstrates area ratio v(g(R))/v(R) → |det J_g| as h → 0 and |det J_g| > 0 even when det J_g < 0.
 *
 * 2. mode = 'spherical' (fig-9-6b): Isometric 3D-projected explorer of spherical (r, φ, θ) and
 *    cylindrical (r, θ, z) volume elements. Highlights the three orthogonal edge lengths
 *    (Δr, r Δφ, r sin φ Δθ vs. Δr, r Δθ, Δz), the latitude circle of radius r sin φ, and how
 *    r² sin φ vanishes near the poles φ → 0, π and peaks at the equator φ = π/2.
 *
 * Pure math lives in src/math/change-of-variables.ts. No English words in UI or canvas.
 * Text steps (subscribeSteps) NEVER call markTask.
 */

import { useEffect, useState } from 'preact/hooks';
import {
  MAPS,
  TWO_PI,
  cylindricalEdgeLengths,
  cylindricalPoint,
  fmtNum,
  linearizedParallelogram,
  patchMetrics,
  samplePatchBoundary,
  sphericalEdgeLengths,
  sphericalPoint,
  type CoordMode,
  type MapId,
  type Vec2,
  type Vec3,
} from '~/math/change-of-variables';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo, type Palette } from './core/canvas';
import { withAlpha } from './core/ink';
import { drawAxes, insetBox, makePlot, type Plot } from './core/plot';
import { scripted } from './core/scripted';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'polar-shrink': `בקוטביות: הקטינו את ${ltr('h')} ל-${ltr('0.1')} או פחות וראו שיחס השטחים מתקרב ל-${ltr('|det J_g| = r₀')}.`,
  'reflect-abs': `עברו להעתקת השיקוף ${ltr('(v, 2u)')} וראו ש-${ltr('det J_g = −2')} שלילי, אך יחס השטחים הוא ${ltr('+2')}.`,
  'polar-radius': `בקוטביות: הגדילו את ${ltr('r₀')} ל-${ltr('1.2')} ומעלה וראו כיצד השטח גדל לינארית עם ${ltr('r₀')}.`,
  'spherical-pole': `בקואורדינטות כדוריות: קרבו את ${ltr('φ')} לקוטב (${ltr('φ ≤ 0.25')}) וראו שמעגל הרוחב ${ltr('r sin φ')} וגורם הנפח ${ltr('r² sin φ')} מתכווצים לאפס.`,
  'switch-cylindrical': `עברו לקואורדינטות גליליות והגדילו את ${ltr('r')} ל-${ltr('1.2')} ומעלה — השוו את ${ltr('r dr dθ dz')} אל ${ltr('r² sin φ dr dφ dθ')}.`,
};

const H_MIN = 0.05;
const H_MAX = 0.65;
const R_MIN = 0.3;
const R_MAX = 1.5;
const PHI_MIN = 0.15;
const PHI_MAX = 3.0;

export interface ChangeOfVarsProps {
  id: string;
  mode?: 'jacobian' | 'spherical';
  preset?: MapId;
  presets?: MapId[];
  u0?: number;
  h?: number;
  coordMode?: CoordMode;
  r?: number;
  phi?: number;
  tasks?: string[];
}

interface State {
  preset: MapId;
  u0: number;
  h: number;
  coordMode: CoordMode;
  r: number;
  phi: number;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{scripted(p.children)}</bdi>
  </b>
);

function fresh(p: ChangeOfVarsProps): State {
  const preset: MapId = p.preset && p.preset in MAPS ? p.preset : 'polar';
  const map = MAPS[preset];
  const u0 = typeof p.u0 === 'number' ? clamp(p.u0, map.u0Bounds[0], map.u0Bounds[1]) : map.defaultU0;
  const h = typeof p.h === 'number' ? clamp(p.h, H_MIN, H_MAX) : map.defaultH;
  const coordMode: CoordMode = p.coordMode === 'cylindrical' ? 'cylindrical' : 'spherical';
  const r = typeof p.r === 'number' ? clamp(p.r, R_MIN, R_MAX) : 1.0;
  const phi = typeof p.phi === 'number' ? clamp(p.phi, PHI_MIN, PHI_MAX) : 0.9;
  return { preset, u0, h, coordMode, r, phi };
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
  ctx.font = `600 ${narrow ? 10.5 : 12}px ${p.fontUi}`;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = p.ink;
  const inset = avoidTools ? 76 : 0;
  ctx.fillText(text, box.x + box.w - inset, box.y - 5, Math.max(40, box.w - inset));
  ctx.restore();
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  width = 2,
) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 2) return;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(8, len * 0.45);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - head * ux + head * 0.45 * uy, y1 - head * uy - head * 0.45 * ux);
  ctx.lineTo(x1 - head * ux - head * 0.45 * uy, y1 - head * uy + head * 0.45 * ux);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPolygonPlot(
  ctx: CanvasRenderingContext2D,
  plot: Plot,
  pts: readonly Vec2[],
  fill: string | null,
  stroke: string,
  width: number,
  dash: number[] = [],
) {
  if (pts.length < 3) return;
  const { box } = plot;
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const sx = plot.px(pts[i][0]);
    const sy = plot.py(pts[i][1]);
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.stroke();
  ctx.restore();
}

/** Right-handed 3D isometric projection with z straight up, x down-left, y down-right. */
function makeIso(cx: number, cy: number, scale: number) {
  const psi = 0.62; // ~35.5 deg
  const beta = 0.36; // ~20.6 deg
  const sp = Math.sin(psi);
  const cp = Math.cos(psi);
  const sb = Math.sin(beta);
  const cb = Math.cos(beta);
  return ([x, y, z]: Vec3): Vec2 => {
    const u = -x * sp + y * cp;
    const v = z * cb - (x * cp + y * sp) * sb;
    return [cx + u * scale, cy - v * scale];
  };
}

function formatPhi(phi: number): string {
  const piFrac = phi / Math.PI;
  return `${fmtNum(phi, 2)} (${fmtNum(piFrac, 2)}π)`;
}

export default function ChangeOfVars(props: ChangeOfVarsProps) {
  const mode = props.mode ?? 'jacobian';
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const map = MAPS[s.preset];
  const v0 = map.defaultV0;
  const metrics = patchMetrics(s.preset, s.u0, v0, s.h, 40);

  const sphEdges = sphericalEdgeLengths(s.r, s.phi, 0.22, 0.24, 0.36);
  const cylEdges = cylindricalEdgeLengths(s.r, 0.22, 0.38, 0.32);

  /** Direct user interaction only: updates state and checks guided tasks. */
  const userSet = (patch: Partial<State>) => {
    const nextPreset: MapId = patch.preset && patch.preset in MAPS ? patch.preset : s.preset;
    const nextMap = MAPS[nextPreset];
    const presetChanged = nextPreset !== s.preset;
    const rawU0 = patch.u0 !== undefined ? patch.u0 : presetChanged ? nextMap.defaultU0 : s.u0;
    const nextU0 = clamp(rawU0, nextMap.u0Bounds[0], nextMap.u0Bounds[1]);
    const rawH = patch.h !== undefined ? patch.h : presetChanged ? nextMap.defaultH : s.h;
    const nextH = clamp(rawH, H_MIN, H_MAX);
    const nextCoord: CoordMode = patch.coordMode ?? s.coordMode;
    const nextR = clamp(patch.r ?? s.r, R_MIN, R_MAX);
    const nextPhi = clamp(patch.phi ?? s.phi, PHI_MIN, PHI_MAX);

    const next: State = {
      preset: nextPreset,
      u0: nextU0,
      h: nextH,
      coordMode: nextCoord,
      r: nextR,
      phi: nextPhi,
    };
    setS(next);

    const id = props.id;
    if (mode === 'jacobian') {
      if (has('polar-shrink') && next.preset === 'polar' && next.h <= 0.1 + 1e-9) {
        markTask(`${id}:polar-shrink`);
      }
      if (has('reflect-abs') && next.preset === 'reflect') {
        markTask(`${id}:reflect-abs`);
      }
      if (has('polar-radius') && next.preset === 'polar' && next.u0 >= 1.2 - 1e-9) {
        markTask(`${id}:polar-radius`);
      }
    } else {
      if (has('spherical-pole') && next.coordMode === 'spherical' && next.phi <= 0.25 + 1e-9) {
        markTask(`${id}:spherical-pole`);
      }
      if (has('switch-cylindrical') && next.coordMode === 'cylindrical' && next.r >= 1.2 - 1e-9) {
        markTask(`${id}:switch-cylindrical`);
      }
    }
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          const preset: MapId =
            typeof st.preset === 'string' && st.preset in MAPS ? (st.preset as MapId) : prev.preset;
          const m = MAPS[preset];
          const u0 =
            typeof st.u0 === 'number'
              ? clamp(st.u0, m.u0Bounds[0], m.u0Bounds[1])
              : preset !== prev.preset
                ? m.defaultU0
                : prev.u0;
          const h =
            typeof st.h === 'number'
              ? clamp(st.h, H_MIN, H_MAX)
              : preset !== prev.preset
                ? m.defaultH
                : prev.h;
          const coordMode: CoordMode =
            st.coordMode === 'cylindrical' || st.coordMode === 'spherical' ? st.coordMode : prev.coordMode;
          const r = typeof st.r === 'number' ? clamp(st.r, R_MIN, R_MAX) : prev.r;
          const phi = typeof st.phi === 'number' ? clamp(st.phi, PHI_MIN, PHI_MAX) : prev.phi;
          return { preset, u0, h, coordMode, r, phi };
        });
      }),
    [props.id],
  );

  const describe = () => {
    if (mode === 'jacobian') {
      const orient = metrics.det < 0 ? ' (העתקה הופכת כיוון)' : '';
      return `העתקה ${map.formula}. בנקודה (${fmtNum(s.u0, 2)}, ${fmtNum(v0, 2)}) עם גודל תא h = ${fmtNum(s.h, 2)}: det J_g = ${fmtNum(metrics.det, 3)}${orient}, |det J_g| = ${fmtNum(metrics.absDet, 3)}, יחס השטחים v(g(R))/v(R) = ${fmtNum(metrics.areaRatio, 3)}.`;
    }
    if (s.coordMode === 'spherical') {
      return `קואורדינטות כדוריות: r = ${fmtNum(s.r, 2)}, φ = ${fmtNum(s.phi, 2)}. רדיוס מעגל הרוחב r sin φ = ${fmtNum(sphEdges.latRadius, 3)}, גורם הנפח r² sin φ = ${fmtNum(sphEdges.jacobian, 3)}.`;
    }
    return `קואורדינטות גליליות: r = ${fmtNum(s.r, 2)}. גורם הנפח |det J| = r = ${fmtNum(cylEdges.jacobian, 3)}.`;
  };

  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 250);
    return () => clearTimeout(t);
  }, [s]);

  /* --------------------------------------------------- Canvas Drawing */

  const drawJacobian = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 500;
    const gap = narrow ? 10 : 18;
    const leftW = Math.floor((view.w - gap) * 0.47);
    const rightW = view.w - gap - leftW;
    const padL = narrow ? 32 : 38;
    const padR = narrow ? 8 : 12;
    const padT = 24;
    const padB = 26;

    const leftBox = insetBox({ x: 0, y: 0, w: leftW, h: view.h }, { l: padL, r: padR, t: padT, b: padB });
    const rightBox = insetBox({ x: leftW + gap, y: 0, w: rightW, h: view.h }, { l: padL, r: padR, t: padT, b: padB });

    const leftPlot = makePlot(
      leftBox,
      { min: map.uRange[0], max: map.uRange[1], format: (v) => fmtNum(v, 1) },
      { min: map.vRange[0], max: map.vRange[1], format: (v) => fmtNum(v, 1) },
    );
    const rightPlot = makePlot(
      rightBox,
      { min: map.xRange[0], max: map.xRange[1], format: (v) => fmtNum(v, 1) },
      { min: map.yRange[0], max: map.yRange[1], format: (v) => fmtNum(v, 1) },
    );

    // Panel backgrounds
    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(leftBox.x, leftBox.y, leftBox.w, leftBox.h);
    ctx.fillRect(rightBox.x, rightBox.y, rightBox.w, rightBox.h);
    ctx.restore();

    drawAxes(ctx, leftPlot, p);
    drawAxes(ctx, rightPlot, p);

    // Axis letter labels near corners (LTR math)
    ctx.save();
    ctx.font = `600 11px ${p.fontUi}`;
    ctx.fillStyle = p.ink2;
    ctx.direction = 'ltr';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(map.uLabel, leftBox.x + leftBox.w - 3, leftBox.y + leftBox.h - 3);
    ctx.fillText('x', rightBox.x + rightBox.w - 3, rightBox.y + rightBox.h - 3);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(map.vLabel, leftBox.x + 4, leftBox.y + 3);
    ctx.fillText('y', rightBox.x + 4, rightBox.y + 3);
    ctx.restore();

    // Left panel: highlighted square cell R = [u0, u0+h] x [v0, v0+h]
    const cellPts: Vec2[] = [
      [s.u0, v0],
      [s.u0 + s.h, v0],
      [s.u0 + s.h, v0 + s.h],
      [s.u0, v0 + s.h],
    ];
    drawPolygonPlot(ctx, leftPlot, cellPts, withAlpha(p.delta, 0.24), p.delta, 2);

    // Orientation basis arrows in (u, v)
    const p0L: Vec2 = [leftPlot.px(s.u0), leftPlot.py(v0)];
    const p1L: Vec2 = [leftPlot.px(s.u0 + s.h), leftPlot.py(v0)];
    const p2L: Vec2 = [leftPlot.px(s.u0), leftPlot.py(v0 + s.h)];
    drawArrow(ctx, p0L[0], p0L[1], p1L[0], p1L[1], p.limit, 2.2);
    drawArrow(ctx, p0L[0], p0L[1], p2L[0], p2L[1], p.eps, 2.2);

    // Right panel: curved coordinate grid g(u = const) and g(v = const)
    ctx.save();
    ctx.beginPath();
    ctx.rect(rightBox.x, rightBox.y, rightBox.w, rightBox.h);
    ctx.clip();
    ctx.strokeStyle = withAlpha(p.ink3, 0.32);
    ctx.lineWidth = 1;
    const gridLines = 6;
    const segs = 36;
    for (let k = 0; k <= gridLines; k++) {
      const u = map.uRange[0] + ((map.uRange[1] - map.uRange[0]) * k) / gridLines;
      ctx.beginPath();
      for (let j = 0; j <= segs; j++) {
        const v = map.vRange[0] + ((map.vRange[1] - map.vRange[0]) * j) / segs;
        const [x, y] = map.eval(u, v);
        const sx = rightPlot.px(x);
        const sy = rightPlot.py(y);
        if (j === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();

      const vFixed = map.vRange[0] + ((map.vRange[1] - map.vRange[0]) * k) / gridLines;
      ctx.beginPath();
      for (let j = 0; j <= segs; j++) {
        const uVar = map.uRange[0] + ((map.uRange[1] - map.uRange[0]) * j) / segs;
        const [x, y] = map.eval(uVar, vFixed);
        const sx = rightPlot.px(x);
        const sy = rightPlot.py(y);
        if (j === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Right panel: exact curved image g(R)
    const curvedPts = samplePatchBoundary(map, s.u0, v0, s.h, s.h, 36);
    drawPolygonPlot(ctx, rightPlot, curvedPts, withAlpha(p.curve, 0.28), p.curve, 2.3);

    // Right panel: dashed linearized tangent parallelogram
    const paraPts = linearizedParallelogram(map, s.u0, v0, s.h, s.h);
    drawPolygonPlot(ctx, rightPlot, paraPts, null, p.curve2, 2.0, [5, 3]);

    // Mapped tangent arrows J_g e_1 and J_g e_2 (showing orientation preservation/reversal)
    ctx.save();
    ctx.beginPath();
    ctx.rect(rightBox.x, rightBox.y, rightBox.w, rightBox.h);
    ctx.clip();
    const q0: Vec2 = [rightPlot.px(paraPts[0][0]), rightPlot.py(paraPts[0][1])];
    const q1: Vec2 = [rightPlot.px(paraPts[1][0]), rightPlot.py(paraPts[1][1])];
    const q2: Vec2 = [rightPlot.px(paraPts[3][0]), rightPlot.py(paraPts[3][1])];
    drawArrow(ctx, q0[0], q0[1], q1[0], q1[1], p.limit, 2.2);
    drawArrow(ctx, q0[0], q0[1], q2[0], q2[1], p.eps, 2.2);
    ctx.restore();

    // Panel titles
    const domTitle = s.preset === 'polar' ? 'תחום (r, θ) ותא R' : 'תחום (u, v) ותא R';
    drawPanelTitle(ctx, leftBox, domTitle, p, narrow, false);
    drawPanelTitle(ctx, rightBox, 'תמונה g(R) (מלא) ומקבילה לינארית (מקווקו)', p, narrow, true);
  };

  const drawSpherical = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 460;
    const isSph = s.coordMode === 'spherical';
    // Main 3D stage on left (~72% when spherical to leave room for sin φ gauge, full width when cylindrical)
    const stageW = isSph && !narrow ? view.w * 0.72 : view.w;
    const cx = stageW * 0.49;
    const cy = view.h * 0.54;
    const scale = Math.min(stageW, view.h) * 0.255;
    const proj = makeIso(cx, cy, scale);

    // Subtle background
    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.3);
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.restore();

    // Coordinate axes x, y, z
    const axisLen = 1.75;
    const o2 = proj([0, 0, 0]);
    const xEnd = proj([axisLen, 0, 0]);
    const yEnd = proj([0, axisLen, 0]);
    const zEnd = proj([0, 0, axisLen]);
    const zNeg = proj([0, 0, -1.6]);

    ctx.save();
    ctx.strokeStyle = withAlpha(p.ink3, 0.55);
    ctx.lineWidth = 1.1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(o2[0], o2[1]);
    ctx.lineTo(zNeg[0], zNeg[1]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    drawArrow(ctx, o2[0], o2[1], xEnd[0], xEnd[1], p.ink2, 1.5);
    drawArrow(ctx, o2[0], o2[1], yEnd[0], yEnd[1], p.ink2, 1.5);
    drawArrow(ctx, o2[0], o2[1], zEnd[0], zEnd[1], p.ink2, 1.5);

    ctx.save();
    ctx.font = `600 12px ${p.fontUi}`;
    ctx.fillStyle = p.ink;
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('x', xEnd[0] - 10, xEnd[1] + 8);
    ctx.fillText('y', yEnd[0] + 10, yEnd[1] + 6);
    ctx.fillText('z', zEnd[0] + 11, zEnd[1] - 2);
    ctx.restore();

    const theta0 = 0.88; // clean front-right angle in first octant

    if (isSph) {
      const r = s.r;
      const phi = s.phi;
      const dr = 0.22;
      const dphi = 0.24;
      const dtheta = 0.36;

      // Equator circle of radius r in xy-plane
      ctx.save();
      ctx.strokeStyle = withAlpha(p.ink3, 0.45);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let i = 0; i <= 72; i++) {
        const th = (TWO_PI * i) / 72;
        const [sx, sy] = proj(sphericalPoint(r, Math.PI / 2, th));
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();

      // Meridian semicircle at θ = θ₀
      ctx.strokeStyle = withAlpha(p.limit, 0.55);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const ph = (Math.PI * i) / 48;
        const [sx, sy] = proj(sphericalPoint(r, ph, theta0));
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();

      // Latitude circle of radius r sin φ at height z = r cos φ
      ctx.strokeStyle = p.eps;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let i = 0; i <= 72; i++) {
        const th = (TWO_PI * i) / 72;
        const [sx, sy] = proj(sphericalPoint(r, phi, th));
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();

      // Radius vector from origin to P(r, φ, θ₀) and vertical/horizontal drop lines
      const pt = sphericalPoint(r, phi, theta0);
      const pt2 = proj(pt);
      const zCenter2 = proj([0, 0, pt[2]]);
      const xyProj2 = proj([pt[0], pt[1], 0]);

      ctx.strokeStyle = withAlpha(p.ink2, 0.65);
      ctx.lineWidth = 1.3;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(zCenter2[0], zCenter2[1]);
      ctx.lineTo(pt2[0], pt2[1]);
      ctx.lineTo(xyProj2[0], xyProj2[1]);
      ctx.lineTo(o2[0], o2[1]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = p.ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(o2[0], o2[1]);
      ctx.lineTo(pt2[0], pt2[1]);
      ctx.stroke();

      // Angle φ arc from +z axis to radius vector
      const arcR = Math.min(0.45, r * 0.42);
      ctx.strokeStyle = p.limit;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const ph = (phi * i) / 24;
        const [sx, sy] = proj(sphericalPoint(arcR, ph, theta0));
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
      const phiLabelPos = proj(sphericalPoint(arcR + 0.14, phi * 0.5, theta0));
      ctx.font = `600 11px ${p.fontUi}`;
      ctx.fillStyle = p.limit;
      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.fillText('φ', phiLabelPos[0], phiLabelPos[1]);

      // Spherical box [r, r+dr] × [φ, φ+dφ] × [θ₀, θ₀+dθ]
      const phi2 = Math.min(Math.PI - 0.03, phi + dphi);
      const corner = (rr: number, pp: number, tt: number) => proj(sphericalPoint(rr, pp, tt));
      const c000 = corner(r, phi, theta0);
      const c100 = corner(r + dr, phi, theta0);
      const c010 = corner(r, phi2, theta0);
      const c001 = corner(r, phi, theta0 + dtheta);
      const c110 = corner(r + dr, phi2, theta0);
      const c101 = corner(r + dr, phi, theta0 + dtheta);
      const c011 = corner(r, phi2, theta0 + dtheta);
      const c111 = corner(r + dr, phi2, theta0 + dtheta);

      const faces: Vec2[][] = [
        [c000, c010, c011, c001], // inner r face
        [c000, c100, c101, c001], // top φ face
        [c000, c100, c110, c010], // θ₀ face
        [c001, c101, c111, c011], // θ₀+dθ face
        [c010, c110, c111, c011], // bottom φ+dφ face
        [c100, c110, c111, c101], // outer r+dr face
      ];
      for (const f of faces) {
        ctx.fillStyle = withAlpha(p.curve, 0.18);
        ctx.strokeStyle = withAlpha(p.curve, 0.72);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(f[0][0], f[0][1]);
        for (let k = 1; k < f.length; k++) ctx.lineTo(f[k][0], f[k][1]);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Highlight the 3 orthogonal edges from c000: Δr (curve), r Δφ (limit), r sin φ Δθ (eps)
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = p.curve;
      ctx.beginPath();
      ctx.moveTo(c000[0], c000[1]);
      ctx.lineTo(c100[0], c100[1]);
      ctx.stroke();

      ctx.strokeStyle = p.limit;
      ctx.beginPath();
      ctx.moveTo(c000[0], c000[1]);
      ctx.lineTo(c010[0], c010[1]);
      ctx.stroke();

      ctx.strokeStyle = p.eps;
      ctx.beginPath();
      ctx.moveTo(c000[0], c000[1]);
      ctx.lineTo(c001[0], c001[1]);
      ctx.stroke();

      ctx.restore();

      // Right-hand inset graph of r² sin φ vs φ ∈ [0, π]
      if (!narrow) {
        const gOuter = { x: stageW, y: 26, w: view.w - stageW - 6, h: view.h - 46 };
        const gBox = insetBox(gOuter, { l: 30, r: 10, t: 22, b: 26 });
        const maxJ = Math.max(1.2, R_MAX * R_MAX);
        const gPlot = makePlot(
          gBox,
          {
            min: 0,
            max: Math.PI,
            ticks: [0, Math.PI / 2, Math.PI],
            format: (v) => (v < 0.1 ? '0' : v < 2 ? 'π/2' : 'π'),
          },
          { min: 0, max: maxJ, ticks: [0, 1, 2], format: (v) => fmtNum(v, 0) },
        );
        ctx.save();
        ctx.fillStyle = withAlpha(p.paper, 0.72);
        ctx.fillRect(gBox.x, gBox.y, gBox.w, gBox.h);
        ctx.restore();
        drawAxes(ctx, gPlot, p);

        ctx.save();
        ctx.strokeStyle = p.curve;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= 60; i++) {
          const ph = (Math.PI * i) / 60;
          const sx = gPlot.px(ph);
          const sy = gPlot.py(r * r * Math.sin(ph));
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();

        // Current point dot
        const px = gPlot.px(phi);
        const py = gPlot.py(r * r * Math.sin(phi));
        ctx.fillStyle = p.eps;
        ctx.strokeStyle = p.paper;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        drawPanelTitle(ctx, gBox, 'r² sin φ כפונקציה של φ', p, true, false);
      }

      drawPanelTitle(
        ctx,
        { x: 10, y: 24, w: stageW - 18, h: view.h - 32 },
        'אלמנט נפח כדורי: Δr × (r Δφ) × (r sin φ Δθ)',
        p,
        narrow,
        true,
      );
    } else {
      // Cylindrical mode: cylinder of radius r from z = 0 to z = 1.25
      const r = s.r;
      const z0 = 0.55;
      const dr = 0.22;
      const dtheta = 0.38;
      const dz = 0.36;
      const zTop = 1.2;

      ctx.save();
      // Base and top circles of cylinder
      for (const zc of [0, zTop]) {
        ctx.strokeStyle = withAlpha(p.ink3, 0.45);
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        for (let i = 0; i <= 72; i++) {
          const th = (TWO_PI * i) / 72;
          const [sx, sy] = proj(cylindricalPoint(r, th, zc));
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }

      // Circle at height z0 (highlighted)
      ctx.strokeStyle = p.eps;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      for (let i = 0; i <= 72; i++) {
        const th = (TWO_PI * i) / 72;
        const [sx, sy] = proj(cylindricalPoint(r, th, z0));
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();

      // Radial line from z-axis to (r, θ₀, z0)
      const zCenter2 = proj([0, 0, z0]);
      const p0 = proj(cylindricalPoint(r, theta0, z0));
      const pBase = proj(cylindricalPoint(r, theta0, 0));
      ctx.strokeStyle = p.ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(zCenter2[0], zCenter2[1]);
      ctx.lineTo(p0[0], p0[1]);
      ctx.stroke();

      ctx.strokeStyle = withAlpha(p.ink2, 0.55);
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(pBase[0], pBase[1]);
      ctx.lineTo(o2[0], o2[1]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Cylindrical wedge box [r, r+dr] × [θ₀, θ₀+dθ] × [z0, z0+dz]
      const corner = (rr: number, tt: number, zz: number) => proj(cylindricalPoint(rr, tt, zz));
      const c000 = corner(r, theta0, z0);
      const c100 = corner(r + dr, theta0, z0);
      const c010 = corner(r, theta0 + dtheta, z0);
      const c001 = corner(r, theta0, z0 + dz);
      const c110 = corner(r + dr, theta0 + dtheta, z0);
      const c101 = corner(r + dr, theta0, z0 + dz);
      const c011 = corner(r, theta0 + dtheta, z0 + dz);
      const c111 = corner(r + dr, theta0 + dtheta, z0 + dz);

      const faces: Vec2[][] = [
        [c000, c100, c110, c010],
        [c001, c101, c111, c011],
        [c000, c100, c101, c001],
        [c010, c110, c111, c011],
        [c000, c010, c011, c001],
        [c100, c110, c111, c101],
      ];
      for (const f of faces) {
        ctx.fillStyle = withAlpha(p.curve, 0.18);
        ctx.strokeStyle = withAlpha(p.curve, 0.72);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(f[0][0], f[0][1]);
        for (let k = 1; k < f.length; k++) ctx.lineTo(f[k][0], f[k][1]);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Highlight edges Δr (curve), r Δθ (eps), Δz (limit)
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = p.curve;
      ctx.beginPath();
      ctx.moveTo(c000[0], c000[1]);
      ctx.lineTo(c100[0], c100[1]);
      ctx.stroke();

      ctx.strokeStyle = p.eps;
      ctx.beginPath();
      ctx.moveTo(c000[0], c000[1]);
      ctx.lineTo(c010[0], c010[1]);
      ctx.stroke();

      ctx.strokeStyle = p.limit;
      ctx.beginPath();
      ctx.moveTo(c000[0], c000[1]);
      ctx.lineTo(c001[0], c001[1]);
      ctx.stroke();
      ctx.restore();

      drawPanelTitle(
        ctx,
        { x: 10, y: 24, w: view.w - 18, h: view.h - 32 },
        'אלמנט נפח גלילי: Δr × (r Δθ) × Δz',
        p,
        narrow,
        true,
      );
    }
  };

  const aspect = mode === 'jacobian' ? 1.68 : 1.48;
  const { canvasRef, invalidate } = useFigureCanvas(mode === 'jacobian' ? drawJacobian : drawSpherical, {
    worldWidth: aspect,
    worldHeight: 1,
    animate: false,
  });
  useEffect(invalidate, [s, mode]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (mode === 'jacobian') {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        userSet({ h: Math.min(H_MAX, Number((s.h + 0.05).toFixed(2))) });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        userSet({ h: Math.max(H_MIN, Number((s.h - 0.05).toFixed(2))) });
      }
    } else {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        userSet({ r: Math.min(R_MAX, Number((s.r + 0.05).toFixed(2))) });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        userSet({ r: Math.max(R_MIN, Number((s.r - 0.05).toFixed(2))) });
      }
    }
  };

  const offered = (props.presets ?? (['polar', 'linear', 'reflect', 'nonlinear'] as MapId[])).filter(
    (id) => id in MAPS,
  );

  const readout =
    mode === 'jacobian' ? (
      <>
        <span data-readout="map">
          <Q>{map.formula}</Q> (<Q>{map.detFormula}</Q>)
        </span>
        <span data-readout="det">
          יעקוביאן בפינה: <Q>{`det J_g = ${fmtNum(metrics.det, 3)}`}</Q>,{' '}
          <Q>{`|det J_g| = ${fmtNum(metrics.absDet, 3)}`}</Q>
          {metrics.det < 0 ? ' (הופך כיוון!)' : ''}
        </span>
        <span data-readout="ratio">
          יחס שטחים (<Q>{`h = ${fmtNum(s.h, 2)}`}</Q>):{' '}
          <Q>{`v(g(R)) / v(R) = ${fmtNum(metrics.areaRatio, 3)}`}</Q> (פער מהיעקוביאן:{' '}
          <Q>{`${fmtNum(metrics.relErr * 100, 1)}%`}</Q>)
        </span>
      </>
    ) : s.coordMode === 'spherical' ? (
      <>
        <span data-readout="coord">
          קואורדינטות כדוריות: <Q>{`r = ${fmtNum(s.r, 2)}`}</Q>, <Q>{`φ = ${formatPhi(s.phi)}`}</Q>
        </span>
        <span data-readout="edges">
          צלעות התיבה: <Q>{'Δr'}</Q>, קשת מרידיאן <Q>{'r Δφ'}</Q>, קשת רוחב <Q>{'r sin φ Δθ'}</Q> (רדיוס רוחב{' '}
          <Q>{`r sin φ = ${fmtNum(sphEdges.latRadius, 3)}`}</Q>)
        </span>
        <span data-readout="jac">
          גורם שינוי הנפח: <Q>{`|det J| = r² sin φ = ${fmtNum(sphEdges.jacobian, 3)}`}</Q>
        </span>
      </>
    ) : (
      <>
        <span data-readout="coord">
          קואורדינטות גליליות: <Q>{`r = ${fmtNum(s.r, 2)}`}</Q>
        </span>
        <span data-readout="edges">
          צלעות התיבה: <Q>{'Δr'}</Q>, קשת <Q>{'r Δθ'}</Q>, גובה <Q>{'Δz'}</Q> (אינו תלוי בגובה <Q>{'z'}</Q>)
        </span>
        <span data-readout="jac">
          גורם שינוי הנפח: <Q>{`|det J| = r = ${fmtNum(cylEdges.jacobian, 3)}`}</Q>
        </span>
      </>
    );

  const controls =
    mode === 'jacobian' ? (
      <>
        {offered.length > 1 && (
          <div class="group" role="group" aria-label="העתקה">
            {offered.map((id) => (
              <Toggle
                key={id}
                label={MAPS[id].chip}
                on={s.preset === id}
                onChange={() => userSet({ preset: id })}
              />
            ))}
          </div>
        )}
        <Slider
          label="גודל התא h"
          value={s.h}
          min={H_MIN}
          max={H_MAX}
          step={0.05}
          format={(v) => fmtNum(v, 2)}
          onChange={(v) => userSet({ h: v })}
        />
        <Slider
          label={s.preset === 'polar' ? 'רדיוס התחלתי r₀' : 'מיקום u₀'}
          value={s.u0}
          min={map.u0Bounds[0]}
          max={map.u0Bounds[1]}
          step={0.05}
          format={(v) => fmtNum(v, 2)}
          onChange={(v) => userSet({ u0: v })}
        />
      </>
    ) : (
      <>
        <div class="group" role="group" aria-label="מערכת קואורדינטות">
          <Toggle
            label="כדוריות (r, φ, θ)"
            on={s.coordMode === 'spherical'}
            onChange={() => userSet({ coordMode: 'spherical' })}
          />
          <Toggle
            label="גליליות (r, θ, z)"
            on={s.coordMode === 'cylindrical'}
            onChange={() => userSet({ coordMode: 'cylindrical' })}
          />
        </div>
        <Slider
          label="רדיוס r"
          value={s.r}
          min={R_MIN}
          max={R_MAX}
          step={0.05}
          format={(v) => fmtNum(v, 2)}
          onChange={(v) => userSet({ r: v })}
        />
        {s.coordMode === 'spherical' && (
          <Slider
            label="זווית קוטבית φ"
            value={s.phi}
            min={PHI_MIN}
            max={PHI_MAX}
            step={0.05}
            format={(v) => formatPhi(v)}
            onChange={(v) => userSet({ phi: v })}
          />
        )}
      </>
    );

  return (
    <SimShell
      fig={props.id}
      label={
        mode === 'jacobian'
          ? `איור חי: השוואה בין תא ריבועי בתחום (u, v), תמונתו העקומה g(R) והמקבילית הלינארית עם שטח |det J_g|·h². ${describe()}`
          : `איור חי: אלמנט הנפח התלת-ממדי בקואורדינטות כדוריות וגליליות. ${describe()}`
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
