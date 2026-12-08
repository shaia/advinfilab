/**
 * Lesson 7.6's figure: Lagrange multipliers with several constraints and classical applications.
 *
 * Three presets:
 *  1. rayleigh — Q_b(x,y) = 3x² + 2bxy + y² on S¹ = {x² + y² = 1}.
 *     Upper panel: level curves of Q_b, unit circle S¹, eigenvector axes, ∇Q = 2A_b u, ∇g = 2u, and the
 *     tangential component of ∇Q along T_u S¹. Lower panel: θ ↦ Q_b(cos θ, sin θ) with λ_max, λ_min.
 *  2. ellipse  — f(x,y,z) = z on the ellipse {x² + y² = 1, x + y + z = 2} in ℝ³.
 *     Upper panel: 3D orthographic view of cylinder, plane, intersection ellipse, normal plane span{∇g₁, ∇g₂},
 *     and decomposition of ∇f = (0,0,1) into λ₁∇g₁ + λ₂∇g₂ plus the tangential component along T_p S.
 *     Lower panel: θ ↦ f(γ(θ)) = 2 − cos θ − sin θ with max 2 + √2 and min 2 − √2.
 *  3. amgm     — P(x,y,z) = xyz on the compact simplex Δ = {x,y,z ≥ 0, x + y + z = 3}.
 *     Upper panel: equilateral triangle Δ shaded by xyz, level curves, boundary ∂Δ where xyz = 0, and
 *     tangential gradient ∇_Δ P (vanishes at (1,1,1), points inward on ∂Δ).
 *     Lower panel: 1D slice t ↦ t(3 − z − t)z for fixed z, showing interior peak and boundary zeros.
 *
 * Every number comes from src/math/lagrangemulti.ts. No animation; static redraw on state change.
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  B_MAX,
  B_MIN,
  DEG_MAX,
  DEG_MIN,
  ELLIPSE_MAX,
  ELLIPSE_MAX_DEG,
  ELLIPSE_MIN,
  ELLIPSE_MIN_DEG,
  PRESET_IDS,
  SIMPLEX_SUM,
  amgmAt,
  amgmSlice,
  clampSimplex,
  ellipseAtAngle,
  ellipsePoint,
  fmtNum,
  project3D,
  project3DVec,
  rayleighAtAngle,
  rayleighEigen,
  rayleighValue,
  simplexFrom2D,
  simplexTo2D,
  simplexVecTo2D,
  type PresetId,
  type Vec2,
  type Vec3,
} from '~/math/lagrangemulti';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo } from './core/canvas';
import { contourLines } from './core/contour';
import { arrow, withAlpha } from './core/ink';
import { drawAxes, drawCurve, insetBox, makePlot } from './core/plot';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

/** a left-to-right island inside Hebrew text (U+2066 … U+2069), with no-break spaces so it never wraps */
const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const PRESET_LABELS: Record<PresetId, string> = {
  rayleigh: 'תבנית ריבועית על S¹',
  ellipse: 'שני אילוצים ב-ℝ³',
  amgm: 'אי-שוויון הממוצעים',
};

const TASK_LABEL: Record<string, string> = {
  'rayleigh-max': `בתבנית הריבועית (עם ${ltr('b = 1')}): הזיזו את θ עד ש-${ltr('∇Q ∥ ∇g')} ומתקבל המקסימום ${ltr('λ_max ≈ 3.414')}.`,
  'ellipse-max': `על האליפסה (שני אילוצים): מצאו θ שבה הרכיב המשיק של ∇f מתאפס ומתקבל המקסימום ${ltr('2 + √2 ≈ 3.414')}.`,
  'amgm-max': `על המשולש Δ (אי-שוויון הממוצעים): הביאו את הנקודה אל המקסימום הפנימי ${ltr('(1, 1, 1)')} שבו ${ltr('xyz = 1')}.`,
};

interface State {
  preset: PresetId;
  theta: number;
  b: number;
  sx: number;
  sy: number;
}

export interface LagrangeMultiProps {
  id: string;
  preset?: PresetId;
  presets?: PresetId[];
  theta?: number;
  b?: number;
  sx?: number;
  sy?: number;
  tasks?: string[];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const fmt3 = (v: number) => fmtNum(Math.abs(v) < 5e-4 ? 0 : r3(v));
const fmt2 = (v: number) => fmtNum(Math.abs(v) < 5e-3 ? 0 : r2(v));

function isPreset(x: unknown): x is PresetId {
  return typeof x === 'string' && PRESET_IDS.includes(x as PresetId);
}

function fresh(p: LagrangeMultiProps): State {
  const sx = r2(clamp(typeof p.sx === 'number' ? p.sx : 0.4, 0, SIMPLEX_SUM));
  const sy = r2(clamp(typeof p.sy === 'number' ? p.sy : 0.6, 0, SIMPLEX_SUM - sx));
  return {
    preset: isPreset(p.preset) ? p.preset : 'rayleigh',
    theta: r1(clamp(typeof p.theta === 'number' ? p.theta : 70, DEG_MIN, DEG_MAX)),
    b: r2(clamp(typeof p.b === 'number' ? p.b : 1, B_MIN, B_MAX)),
    sx,
    sy,
  };
}

const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{p.children}</bdi>
  </b>
);

const SQRT3 = Math.sqrt(3);

export default function LagrangeMulti(props: LagrangeMultiProps) {
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');
  const geomRef = useRef<{
    kind: PresetId;
    cx: number;
    cy: number;
    ppu: number;
    triOx: number;
    triOy: number;
    triScale: number;
  } | null>(null);
  const dragging = useRef(false);
  const shade = useRef<HTMLCanvasElement | null>(null);
  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const eig = useMemo(() => rayleighEigen(s.b), [s.b]);
  const ray = useMemo(() => rayleighAtAngle(s.theta, s.b), [s.theta, s.b]);
  const ell = useMemo(() => ellipseAtAngle(s.theta), [s.theta]);
  const am = useMemo(() => amgmAt(s.sx, s.sy), [s.sx, s.sy]);

  const rayContours = useMemo(
    () =>
      contourLines((x, y) => rayleighValue(x, y, s.b), { xmin: -1.5, xmax: 1.5, ymin: -1.5, ymax: 1.5 }, { nx: 71, ny: 71, step: 0.75, offset: 0, maxLevelsPerCell: 6 }),
    [s.b],
  );

  const amgmContours = useMemo(
    () =>
      contourLines(
        (u, v) => {
          const z = SQRT3 * v;
          const y = (SIMPLEX_SUM - z + SIMPLEX_SUM * u) / 2;
          const x = (SIMPLEX_SUM - z - SIMPLEX_SUM * u) / 2;
          if (x < 0 || y < 0 || z < 0) return -0.1;
          return x * y * z;
        },
        { xmin: -1.02, xmax: 1.02, ymin: -0.02, ymax: SQRT3 + 0.02 },
        { nx: 75, ny: 65, step: 0.15, offset: 0.5, maxLevelsPerCell: 4 },
      ),
    [],
  );

  /** Student's own change: updates state and ticks guided tasks when met. */
  const userSet = (patch: Partial<State>) => {
    const next = { ...s, ...patch };
    // Keep (sx, sy) inside simplex Δ
    if (patch.sx !== undefined && patch.sy === undefined) {
      next.sx = r2(clamp(next.sx, 0, SIMPLEX_SUM));
      if (next.sx + next.sy > SIMPLEX_SUM) next.sy = r2(Math.max(0, SIMPLEX_SUM - next.sx));
    } else if (patch.sy !== undefined && patch.sx === undefined) {
      next.sy = r2(clamp(next.sy, 0, SIMPLEX_SUM));
      if (next.sx + next.sy > SIMPLEX_SUM) next.sx = r2(Math.max(0, SIMPLEX_SUM - next.sy));
    } else if (patch.sx !== undefined && patch.sy !== undefined) {
      const [cx, cy] = clampSimplex(next.sx, next.sy);
      next.sx = r2(cx);
      next.sy = r2(cy);
    }
    setS(next);

    const id = props.id;
    if (has('rayleigh-max') && next.preset === 'rayleigh' && Math.abs(next.b - 1) < 1e-6) {
      const e = rayleighEigen(next.b);
      const r = rayleighAtAngle(next.theta, next.b);
      if (Math.abs(r.value - e.lambdaMax) < 0.02) markTask(`${id}:rayleigh-max`);
    }
    if (has('ellipse-max') && next.preset === 'ellipse') {
      const e = ellipseAtAngle(next.theta);
      if (Math.abs(e.value - ELLIPSE_MAX) < 0.02) markTask(`${id}:ellipse-max`);
    }
    if (has('amgm-max') && next.preset === 'amgm') {
      const a = amgmAt(next.sx, next.sy);
      if (Math.hypot(a.point[0] - 1, a.point[1] - 1) < 0.06) markTask(`${id}:amgm-max`);
    }
  };

  /** Text <Step> drives the figure without ever ticking a task. */
  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          const next = { ...prev };
          if (isPreset(st.preset)) next.preset = st.preset;
          if (typeof st.theta === 'number') next.theta = r1(clamp(st.theta, DEG_MIN, DEG_MAX));
          if (typeof st.b === 'number') next.b = r2(clamp(st.b, B_MIN, B_MAX));
          if (typeof st.sx === 'number' || typeof st.sy === 'number') {
            const rawX = typeof st.sx === 'number' ? st.sx : next.sx;
            const rawY = typeof st.sy === 'number' ? st.sy : next.sy;
            const [cx, cy] = clampSimplex(rawX, rawY);
            next.sx = r2(cx);
            next.sy = r2(cy);
          }
          return next;
        });
      }),
    [props.id],
  );

  const describe = () => {
    if (s.preset === 'rayleigh') {
      return `תבנית ריבועית Q(x,y) עם b = ${fmt2(s.b)}, זווית θ = ${fmtNum(s.theta)}°, ערך Q = ${fmt3(ray.value)}, λ_max = ${fmt3(eig.lambdaMax)}, רכיב משיק ${fmt3(ray.residual)}.`;
    }
    if (s.preset === 'ellipse') {
      return `אליפסת חיתוך של גליל ומישור, זווית θ = ${fmtNum(s.theta)}°, גובה z = ${fmt3(ell.value)}, כופלים λ₁ = ${fmt3(ell.lambda1)}, λ₂ = ${fmt3(ell.lambda2)}, רכיב משיק ${fmt3(ell.residual)}.`;
    }
    const [x, y, z] = am.point;
    return `אי-שוויון הממוצעים על המשולש x+y+z=3: נקודה (${fmt2(x)}, ${fmt2(y)}, ${fmt2(z)}), מכפלה xyz = ${fmt3(am.product)}, רכיב משיק ${fmt3(am.residual)}.`;
  };

  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 300);
    return () => clearTimeout(t);
  }, [s]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 420;
    const splitY = view.h * 0.64;

    if (s.preset === 'rayleigh') {
      /* ---------------- UPPER: S¹ and level curves of Q_b */
      const outer = insetBox({ x: 0, y: 0, w: view.w, h: splitY }, { l: narrow ? 28 : 34, r: 10, t: narrow ? 46 : 10, b: 22 });
      const side = Math.min(outer.w, outer.h);
      const box = { x: outer.x + (outer.w - side) / 2, y: outer.y + (outer.h - side) / 2, w: side, h: side };
      const halfSpan = 1.5;
      const ppu = side / (2 * halfSpan);
      const cx = box.x + side / 2;
      const cy = box.y + side / 2;
      geomRef.current = { kind: 'rayleigh', cx, cy, ppu, triOx: 0, triOy: 0, triScale: 1 };
      const X = (x: number) => cx + x * ppu;
      const Y = (y: number) => cy - y * ppu;

      ctx.save();
      ctx.beginPath();
      ctx.rect(box.x, box.y, box.w, box.h);
      ctx.clip();

      // shading by Q_b(x,y)
      const N = narrow ? 64 : 84;
      const off = (shade.current ??= document.createElement('canvas'));
      off.width = N;
      off.height = N;
      const oc = off.getContext('2d');
      if (oc) {
        oc.clearRect(0, 0, N, N);
        const scale = Math.max(4, eig.lambdaMax * 1.4);
        for (let i = 0; i < N; i++) {
          for (let j = 0; j < N; j++) {
            const x = -halfSpan + (2 * halfSpan * (i + 0.5)) / N;
            const y = halfSpan - (2 * halfSpan * (j + 0.5)) / N;
            const v = rayleighValue(x, y, s.b);
            if (!Number.isFinite(v) || v === 0) continue;
            oc.fillStyle = withAlpha(v > 0 ? p.pos : p.neg, 0.28 * Math.min(1, Math.abs(v) / scale));
            oc.fillRect(i, j, 1, 1);
          }
        }
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(off, box.x, box.y, side, side);
        ctx.imageSmoothingEnabled = true;
      }

      // contour lines of Q_b
      ctx.lineWidth = 1;
      for (const c of rayContours) {
        ctx.strokeStyle = withAlpha(p.ink3, 0.75);
        ctx.setLineDash(c.k < 0 ? [4, 3] : []);
        ctx.beginPath();
        c.points.forEach(([x, y], n) => (n ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
        if (c.closed) ctx.closePath();
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // axes
      ctx.strokeStyle = p.rule;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(box.x, cy);
      ctx.lineTo(box.x + side, cy);
      ctx.moveTo(cx, box.y);
      ctx.lineTo(cx, box.y + side);
      ctx.stroke();

      // eigenvector axes
      const drawEigenAxis = (u: Vec2, color: string) => {
        ctx.save();
        ctx.strokeStyle = withAlpha(color, 0.65);
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(X(-1.35 * u[0]), Y(-1.35 * u[1]));
        ctx.lineTo(X(1.35 * u[0]), Y(1.35 * u[1]));
        ctx.stroke();
        ctx.setLineDash([]);
        for (const sgn of [1, -1]) {
          const px = X(sgn * u[0]);
          const py = Y(sgn * u[1]);
          ctx.beginPath();
          ctx.moveTo(px, py - 5);
          ctx.lineTo(px + 5, py);
          ctx.lineTo(px, py + 5);
          ctx.lineTo(px - 5, py);
          ctx.closePath();
          ctx.fillStyle = p.paper;
          ctx.fill();
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
        ctx.restore();
      };
      drawEigenAxis(eig.uMax, p.pointIn);
      drawEigenAxis(eig.uMin, p.pointOut);

      // unit circle S¹
      ctx.strokeStyle = p.curve;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, ppu, 0, Math.PI * 2);
      ctx.stroke();

      // tangent line at u(θ)
      const [ux, uy] = ray.point;
      const [tx, ty] = ray.tangent;
      ctx.save();
      ctx.strokeStyle = withAlpha(p.ink2, 0.55);
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(X(ux - 0.55 * tx), Y(uy - 0.55 * ty));
      ctx.lineTo(X(ux + 0.55 * tx), Y(uy + 0.55 * ty));
      ctx.stroke();
      ctx.restore();

      // vectors anchored at u(θ)
      const px = X(ux);
      const py = Y(uy);
      const vScale = 0.085;
      const gTipX = X(ux + 0.18 * ray.gradG[0]);
      const gTipY = Y(uy + 0.18 * ray.gradG[1]);
      const qTipX = X(ux + vScale * ray.gradQ[0]);
      const qTipY = Y(uy + vScale * ray.gradQ[1]);
      const nTipX = X(ux + vScale * ray.normalComp[0]);
      const nTipY = Y(uy + vScale * ray.normalComp[1]);
      const tTipX = X(ux + vScale * ray.tangentComp[0]);
      const tTipY = Y(uy + vScale * ray.tangentComp[1]);

      // projection rectangle lines (orthogonal decomposition)
      if (ray.residual > 0.05) {
        ctx.save();
        ctx.strokeStyle = withAlpha(p.ink3, 0.7);
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(qTipX, qTipY);
        ctx.lineTo(nTipX, nTipY);
        ctx.moveTo(qTipX, qTipY);
        ctx.lineTo(tTipX, tTipY);
        ctx.stroke();
        ctx.restore();
        arrow(ctx, px, py, tTipX, tTipY, { color: p.pointOut, width: 2.2, head: 7 });
      }
      arrow(ctx, px, py, gTipX, gTipY, { color: p.delta, width: 2.2, head: 8 });
      arrow(ctx, px, py, qTipX, qTipY, { color: p.force, width: 2.4, head: 8 });

      // point u(θ)
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fillStyle = p.curve;
      ctx.fill();
      ctx.strokeStyle = p.paper;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // vector labels
      ctx.font = `600 11px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.force;
      ctx.fillText('∇Q', qTipX + 5, qTipY - 4);
      ctx.fillStyle = p.delta;
      ctx.fillText('∇g', gTipX + 5, gTipY + 6);

      ctx.restore();

      // frame & ticks
      ctx.save();
      ctx.strokeStyle = p.rule;
      ctx.strokeRect(box.x, box.y, box.w, box.h);
      ctx.fillStyle = p.ink2;
      ctx.font = `11px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (const v of [-1, 0, 1]) ctx.fillText(String(v), X(v), box.y + side + 4);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (const v of [-1, 0, 1]) ctx.fillText(String(v), box.x - 5, Y(v));

      // legend
      ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const lx = narrow ? 8 : box.x + 8;
      const ly = narrow ? 14 : box.y + 14;
      const l1 = `Q(x,y) = 3x² + ${fmt2(2 * s.b)}xy + y²`;
      const l2 = `λ_max = ${fmt3(eig.lambdaMax)},  λ_min = ${fmt3(eig.lambdaMin)}`;
      if (!narrow) {
        const wText = Math.max(ctx.measureText(l1).width, ctx.measureText(l2).width);
        ctx.fillStyle = withAlpha(p.paper, 0.85);
        ctx.fillRect(lx - 4, ly - 10, wText + 8, 36);
      }
      ctx.fillStyle = p.ink;
      ctx.fillText(l1, lx, ly);
      ctx.fillStyle = p.pointIn;
      ctx.fillText(l2, lx, ly + 17);
      ctx.restore();

      /* ---------------- LOWER: θ ↦ Q_b(cos θ, sin θ) */
      const box2 = insetBox({ x: 0, y: splitY, w: view.w, h: view.h - splitY }, { l: narrow ? 36 : 44, r: 12, t: narrow ? 22 : 12, b: 24 });
      const yMin = Math.min(-0.5, Math.floor((eig.lambdaMin - 0.5) * 2) / 2);
      const yMax = Math.max(4.5, Math.ceil((eig.lambdaMax + 0.5) * 2) / 2);
      const plot = makePlot(
        box2,
        { min: 0, max: 360, ticks: [0, 90, 180, 270, 360], format: (v) => `${v}°` },
        { min: yMin, max: yMax, ticks: narrow ? [yMin, 2, yMax] : undefined },
      );
      drawAxes(ctx, plot, p);

      // horizontal reference lines: λ_max, λ_min, and diagonal max a = 3
      const hLine = (val: number, color: string, dash: number[]) => {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.3;
        ctx.setLineDash(dash);
        ctx.beginPath();
        ctx.moveTo(box2.x, plot.py(val));
        ctx.lineTo(box2.x + box2.w, plot.py(val));
        ctx.stroke();
        ctx.restore();
      };
      hLine(3, withAlpha(p.ink3, 0.8), [2, 3]);
      hLine(eig.lambdaMax, p.pointIn, [6, 4]);
      hLine(eig.lambdaMin, p.pointOut, [6, 4]);

      drawCurve(ctx, plot, (deg) => rayleighAtAngle(deg, s.b).value, { color: p.curve, width: 2.2, samples: 360 });

      ctx.save();
      ctx.strokeStyle = p.delta;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(plot.px(s.theta), box2.y + box2.h);
      ctx.lineTo(plot.px(s.theta), plot.py(ray.value));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(plot.px(s.theta), plot.py(ray.value), 5.5, 0, Math.PI * 2);
      ctx.fillStyle = ray.residual < 0.12 ? p.pointIn : p.force;
      ctx.fill();
      ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.curve;
      const lab = `θ ↦ Q(cos θ, sin θ)   (a₁₁ = 3, λ_max = ${fmt3(eig.lambdaMax)})`;
      ctx.fillText(lab, narrow ? box2.x : box2.x + 8, narrow ? box2.y - 11 : box2.y + 10, box2.w - 8);
      ctx.restore();
    } else if (s.preset === 'ellipse') {
      /* ---------------- UPPER: 3D cylinder ∩ plane */
      const outer = insetBox({ x: 0, y: 0, w: view.w, h: splitY }, { l: 12, r: 12, t: narrow ? 46 : 10, b: 14 });
      const side = Math.min(outer.w, outer.h);
      const box = { x: outer.x + (outer.w - side) / 2, y: outer.y + (outer.h - side) / 2, w: side, h: side };
      const ppu = side / 4.2;
      const cx = box.x + side / 2;
      const cy = box.y + side / 2;
      geomRef.current = { kind: 'ellipse', cx, cy, ppu, triOx: 0, triOy: 0, triScale: 1 };

      const P = (pt: Vec3): Vec2 => {
        const [u, v] = project3D(pt);
        return [cx + u * ppu, cy - v * ppu];
      };
      const V = (vec: Vec3, sc: number): Vec2 => {
        const [u, v] = project3DVec(vec);
        return [u * sc * ppu, -v * sc * ppu];
      };

      ctx.save();
      ctx.beginPath();
      ctx.rect(box.x, box.y, box.w, box.h);
      ctx.clip();

      // 3D axes anchored at (0,0,0)
      const origin = P([0, 0, 0]);
      ctx.strokeStyle = withAlpha(p.ink3, 0.55);
      ctx.lineWidth = 1;
      for (const [end, label] of [
        [[1.45, 0, 0] as Vec3, 'x'],
        [[0, 1.45, 0] as Vec3, 'y'],
        [[0, 0, 3.9] as Vec3, 'z'],
      ] as const) {
        const [ex, ey] = P(end);
        ctx.beginPath();
        ctx.moveTo(origin[0], origin[1]);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.fillStyle = p.ink2;
        ctx.font = `11px ${p.fontUi}`;
        ctx.direction = 'ltr';
        ctx.fillText(label, ex + 4, ey);
      }

      // tilted plane x + y + z = 2 patch
      const planeCorners: Vec3[] = [
        [-1.3, -1.3, 4.6],
        [1.3, -1.3, 2.0],
        [1.3, 1.3, -0.6],
        [-1.3, 1.3, 2.0],
      ];
      ctx.beginPath();
      planeCorners.forEach((c, i) => {
        const [sx, sy] = P(c);
        if (i) ctx.lineTo(sx, sy);
        else ctx.moveTo(sx, sy);
      });
      ctx.closePath();
      ctx.fillStyle = withAlpha(p.deltaBand, 0.55);
      ctx.fill();
      ctx.strokeStyle = withAlpha(p.delta, 0.45);
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // cylinder rings & vertical ribs (x² + y² = 1)
      ctx.strokeStyle = withAlpha(p.ink3, 0.45);
      ctx.lineWidth = 1;
      for (const zRing of [0.4, 3.6]) {
        ctx.beginPath();
        for (let k = 0; k <= 72; k++) {
          const a = (2 * Math.PI * k) / 72;
          const [sx, sy] = P([Math.cos(a), Math.sin(a), zRing]);
          if (k) ctx.lineTo(sx, sy);
          else ctx.moveTo(sx, sy);
        }
        ctx.stroke();
      }
      for (let k = 0; k < 8; k++) {
        const a = (2 * Math.PI * k) / 8;
        const [x0, y0] = P([Math.cos(a), Math.sin(a), 0.4]);
        const [x1, y1] = P([Math.cos(a), Math.sin(a), 3.6]);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }

      // intersection ellipse γ(θ)
      ctx.strokeStyle = p.curve;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let k = 0; k <= 180; k++) {
        const [sx, sy] = P(ellipsePoint(2 * k));
        if (k) ctx.lineTo(sx, sy);
        else ctx.moveTo(sx, sy);
      }
      ctx.closePath();
      ctx.stroke();

      // max and min markers on ellipse
      for (const [deg, col] of [
        [ELLIPSE_MAX_DEG, p.pointIn],
        [ELLIPSE_MIN_DEG, p.pointOut],
      ] as const) {
        const [mx, my] = P(ellipsePoint(deg));
        ctx.beginPath();
        ctx.moveTo(mx, my - 5);
        ctx.lineTo(mx + 5, my);
        ctx.lineTo(mx, my + 5);
        ctx.lineTo(mx - 5, my);
        ctx.closePath();
        ctx.fillStyle = p.paper;
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }

      // current point p(θ), normal plane span{∇g₁, ∇g₂}, tangent line, and gradient decomposition
      const [px, py] = P(ell.point);
      const g1v = V(ell.gradG1, 0.34);
      const g2v = V(ell.gradG2, 0.45);
      // normal plane patch around p(θ)
      ctx.beginPath();
      ctx.moveTo(px - 0.55 * g1v[0] - 0.55 * g2v[0], py - 0.55 * g1v[1] - 0.55 * g2v[1]);
      ctx.lineTo(px + 0.85 * g1v[0] - 0.55 * g2v[0], py + 0.85 * g1v[1] - 0.55 * g2v[1]);
      ctx.lineTo(px + 0.85 * g1v[0] + 0.85 * g2v[0], py + 0.85 * g1v[1] + 0.85 * g2v[1]);
      ctx.lineTo(px - 0.55 * g1v[0] + 0.85 * g2v[0], py - 0.55 * g1v[1] + 0.85 * g2v[1]);
      ctx.closePath();
      ctx.fillStyle = withAlpha(p.epsBand, 0.65);
      ctx.fill();
      ctx.strokeStyle = withAlpha(p.eps, 0.55);
      ctx.lineWidth = 1;
      ctx.stroke();

      // tangent line T_p S
      const tv = V(ell.unitTangent, 0.85);
      ctx.save();
      ctx.strokeStyle = withAlpha(p.ink2, 0.65);
      ctx.lineWidth = 1.3;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(px - tv[0], py - tv[1]);
      ctx.lineTo(px + tv[0], py + tv[1]);
      ctx.stroke();
      ctx.restore();

      const fScale = 0.82;
      const fv = V(ell.gradF, fScale);
      const nv = V(ell.normalComp, fScale);
      const tanCompV = V(ell.tangentComp, fScale);

      // dashed drop line from ∇f to normal plane
      if (ell.residual > 0.03) {
        ctx.save();
        ctx.strokeStyle = withAlpha(p.ink3, 0.8);
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(px + fv[0], py + fv[1]);
        ctx.lineTo(px + nv[0], py + nv[1]);
        ctx.stroke();
        ctx.restore();
        arrow(ctx, px, py, px + tanCompV[0], py + tanCompV[1], { color: p.pointOut, width: 2.3, head: 7 });
      }
      arrow(ctx, px, py, px + g1v[0], py + g1v[1], { color: p.delta, width: 2, head: 7 });
      arrow(ctx, px, py, px + g2v[0], py + g2v[1], { color: p.curve2, width: 2, head: 7 });
      arrow(ctx, px, py, px + nv[0], py + nv[1], { color: p.limit, width: 2, head: 7 });
      arrow(ctx, px, py, px + fv[0], py + fv[1], { color: p.force, width: 2.6, head: 8 });

      // point p(θ)
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fillStyle = p.curve;
      ctx.fill();
      ctx.strokeStyle = p.paper;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // vector labels
      ctx.font = `600 11px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.force;
      ctx.fillText('∇f', px + fv[0] + 5, py + fv[1]);
      ctx.fillStyle = p.delta;
      ctx.fillText('∇g₁', px + g1v[0] + 4, py + g1v[1]);
      ctx.fillStyle = p.curve2;
      ctx.fillText('∇g₂', px + g2v[0] + 4, py + g2v[1]);

      ctx.restore();

      // frame & legend
      ctx.save();
      ctx.strokeStyle = p.rule;
      ctx.strokeRect(box.x, box.y, box.w, box.h);
      ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const lx = narrow ? 8 : box.x + 8;
      const ly = narrow ? 14 : box.y + 14;
      const l1 = 'x² + y² = 1,  x + y + z = 2';
      const l2 = `f = z,  rank J_G = 2`;
      if (!narrow) {
        const wText = Math.max(ctx.measureText(l1).width, ctx.measureText(l2).width);
        ctx.fillStyle = withAlpha(p.paper, 0.85);
        ctx.fillRect(lx - 4, ly - 10, wText + 8, 36);
      }
      ctx.fillStyle = p.ink;
      ctx.fillText(l1, lx, ly);
      ctx.fillStyle = p.curve;
      ctx.fillText(l2, lx, ly + 17);
      ctx.restore();

      /* ---------------- LOWER: θ ↦ z(θ) = 2 − cos θ − sin θ */
      const box2 = insetBox({ x: 0, y: splitY, w: view.w, h: view.h - splitY }, { l: narrow ? 36 : 44, r: 12, t: narrow ? 22 : 12, b: 24 });
      const plot = makePlot(
        box2,
        { min: 0, max: 360, ticks: [0, 90, 180, 270, 360], format: (v) => `${v}°` },
        { min: 0, max: 4, ticks: [0, 1, 2, 3, 4] },
      );
      drawAxes(ctx, plot, p);

      for (const [val, col] of [
        [ELLIPSE_MAX, p.pointIn],
        [ELLIPSE_MIN, p.pointOut],
      ] as const) {
        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.3;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(box2.x, plot.py(val));
        ctx.lineTo(box2.x + box2.w, plot.py(val));
        ctx.stroke();
        ctx.restore();
      }
      drawCurve(ctx, plot, (deg) => ellipseAtAngle(deg).value, { color: p.curve, width: 2.2, samples: 360 });

      ctx.save();
      ctx.strokeStyle = p.delta;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(plot.px(s.theta), box2.y + box2.h);
      ctx.lineTo(plot.px(s.theta), plot.py(ell.value));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(plot.px(s.theta), plot.py(ell.value), 5.5, 0, Math.PI * 2);
      ctx.fillStyle = ell.residual < 0.05 ? p.pointIn : p.force;
      ctx.fill();
      ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.curve;
      ctx.fillText('θ ↦ z(θ) = 2 − cos θ − sin θ', narrow ? box2.x : box2.x + 8, narrow ? box2.y - 11 : box2.y + 10);
      ctx.restore();
    } else {
      /* ---------------- Preset 3: AM-GM simplex Δ */
      const outer = insetBox({ x: 0, y: 0, w: view.w, h: splitY }, { l: 16, r: 16, t: narrow ? 46 : 14, b: 22 });
      const triScale = Math.min(outer.w / 2.25, outer.h / (SQRT3 + 0.25));
      const triOx = outer.x + outer.w / 2;
      const triOy = outer.y + outer.h - (outer.h - SQRT3 * triScale) / 2;
      geomRef.current = { kind: 'amgm', cx: triOx, cy: triOy, ppu: triScale, triOx, triOy, triScale };

      const U = (u: number) => triOx + u * triScale;
      const V = (v: number) => triOy - v * triScale;
      const Pt = (pt: Vec3): Vec2 => {
        const [u, v] = simplexTo2D(pt);
        return [U(u), V(v)];
      };

      const vX = Pt([3, 0, 0]);
      const vY = Pt([0, 3, 0]);
      const vZ = Pt([0, 0, 3]);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(vX[0], vX[1]);
      ctx.lineTo(vY[0], vY[1]);
      ctx.lineTo(vZ[0], vZ[1]);
      ctx.closePath();
      ctx.clip();

      // shading by xyz ∈ [0, 1]
      const N = narrow ? 64 : 84;
      const off = (shade.current ??= document.createElement('canvas'));
      off.width = N;
      off.height = N;
      const oc = off.getContext('2d');
      if (oc) {
        oc.clearRect(0, 0, N, N);
        for (let i = 0; i < N; i++) {
          for (let j = 0; j < N; j++) {
            const u = -1 + (2 * (i + 0.5)) / N;
            const v = SQRT3 * (1 - (j + 0.5) / N);
            const z = SQRT3 * v;
            const y = (SIMPLEX_SUM - z + SIMPLEX_SUM * u) / 2;
            const x = (SIMPLEX_SUM - z - SIMPLEX_SUM * u) / 2;
            if (x < 0 || y < 0 || z < 0) continue;
            const prod = x * y * z;
            oc.fillStyle = withAlpha(p.pos, 0.45 * Math.min(1, prod));
            oc.fillRect(i, j, 1, 1);
          }
        }
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(off, U(-1), V(SQRT3), 2 * triScale, SQRT3 * triScale);
        ctx.imageSmoothingEnabled = true;
      }

      // contour lines of xyz
      ctx.lineWidth = 1;
      ctx.strokeStyle = withAlpha(p.ink3, 0.8);
      for (const c of amgmContours) {
        if (c.k <= 0) continue;
        ctx.beginPath();
        c.points.forEach(([u, v], n) => (n ? ctx.lineTo(U(u), V(v)) : ctx.moveTo(U(u), V(v))));
        if (c.closed) ctx.closePath();
        ctx.stroke();
      }

      // horizontal slice line at current z = 3 − x − y
      const curZ = am.point[2];
      const rem = SIMPLEX_SUM - curZ;
      if (rem > 1e-4) {
        const sL = Pt([rem, 0, curZ]);
        const sR = Pt([0, rem, curZ]);
        ctx.save();
        ctx.strokeStyle = p.delta;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(sL[0], sL[1]);
        ctx.lineTo(sR[0], sR[1]);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();

      // triangle boundary ∂Δ (where xyz = 0)
      ctx.save();
      ctx.strokeStyle = p.pointOut;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(vX[0], vX[1]);
      ctx.lineTo(vY[0], vY[1]);
      ctx.lineTo(vZ[0], vZ[1]);
      ctx.closePath();
      ctx.stroke();

      // interior max diamond at (1, 1, 1)
      const [mx, my] = Pt([1, 1, 1]);
      ctx.beginPath();
      ctx.moveTo(mx, my - 6);
      ctx.lineTo(mx + 6, my);
      ctx.lineTo(mx, my + 6);
      ctx.lineTo(mx - 6, my);
      ctx.closePath();
      ctx.fillStyle = p.paper;
      ctx.fill();
      ctx.strokeStyle = p.pointIn;
      ctx.lineWidth = 2;
      ctx.stroke();

      // current point and tangential gradient arrow ∇_Δ P
      const [px, py] = Pt(am.point);
      const [gu, gv] = simplexVecTo2D(am.tangentComp);
      const gLen = Math.hypot(gu, gv);
      if (gLen > 1e-3) {
        const sc = Math.min(0.42, 0.35 * gLen) / gLen;
        arrow(ctx, px, py, px + gu * sc * triScale, py - gv * sc * triScale, { color: p.force, width: 2.4, head: 8 });
      }

      ctx.beginPath();
      ctx.arc(px, py, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = am.onBoundary ? p.pointOut : am.residual < 0.12 ? p.pointIn : p.curve;
      ctx.fill();
      ctx.strokeStyle = p.paper;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // vertex labels
      ctx.font = `600 11px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.fillStyle = p.ink2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('(0, 0, 3)', vZ[0], vZ[1] - 4);
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText('(3, 0, 0)', vX[0] - 8, vX[1] + 5);
      ctx.textAlign = 'right';
      ctx.fillText('(0, 3, 0)', vY[0] + 8, vY[1] + 5);

      // legend
      ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const lx = narrow ? 8 : outer.x + 4;
      const ly = narrow ? 14 : outer.y + 8;
      ctx.fillStyle = p.ink;
      ctx.fillText('P(x,y,z) = xyz  on  x+y+z = 3', lx, ly);
      ctx.fillStyle = p.pointOut;
      ctx.fillText('∂Δ: xyz = 0', lx, ly + 17);
      ctx.restore();

      /* ---------------- LOWER: 1D slice t ↦ t(3 − z − t)z */
      const box2 = insetBox({ x: 0, y: splitY, w: view.w, h: view.h - splitY }, { l: narrow ? 36 : 44, r: 12, t: narrow ? 22 : 12, b: 24 });
      const plot = makePlot(
        box2,
        { min: 0, max: 3, ticks: [0, 0.5, 1, 1.5, 2, 2.5, 3], format: fmtNum },
        { min: 0, max: 1.15, ticks: [0, 0.5, 1] },
      );
      drawAxes(ctx, plot, p);

      // max line P = 1
      ctx.save();
      ctx.strokeStyle = p.pointIn;
      ctx.lineWidth = 1.3;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(box2.x, plot.py(1));
      ctx.lineTo(box2.x + box2.w, plot.py(1));
      ctx.stroke();
      ctx.restore();

      drawCurve(ctx, plot, (t) => amgmSlice(t, curZ), { color: p.curve, width: 2.2, samples: 300 });

      ctx.save();
      ctx.strokeStyle = p.delta;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(plot.px(am.point[0]), box2.y + box2.h);
      ctx.lineTo(plot.px(am.point[0]), plot.py(am.product));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(plot.px(am.point[0]), plot.py(am.product), 5.5, 0, Math.PI * 2);
      ctx.fillStyle = am.onBoundary ? p.pointOut : am.residual < 0.12 ? p.pointIn : p.force;
      ctx.fill();
      ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.curve;
      ctx.fillText(`x ↦ x(3 − z − x)z   (z = ${fmt2(curZ)})`, narrow ? box2.x : box2.x + 8, narrow ? box2.y - 11 : box2.y + 10);
      ctx.restore();
    }
  };

  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: 1, worldHeight: 1.18, animate: false });
  useEffect(invalidate, [s, rayContours, amgmContours]);

  const handlePointer = (e: PointerEvent) => {
    const g = geomRef.current;
    if (!g) return;
    if (g.kind === 'rayleigh') {
      const wx = (e.offsetX - g.cx) / g.ppu;
      const wy = (g.cy - e.offsetY) / g.ppu;
      if (Math.hypot(wx, wy) < 0.05 || Math.abs(wx) > 1.6 || Math.abs(wy) > 1.6) return;
      let deg = (Math.atan2(wy, wx) * 180) / Math.PI;
      if (deg < 0) deg += 360;
      userSet({ theta: r1(deg) });
    } else if (g.kind === 'ellipse') {
      const mx = e.offsetX;
      const my = e.offsetY;
      // find closest θ on projected ellipse
      let bestDeg = s.theta;
      let bestD2 = Infinity;
      for (let d = 0; d < 360; d += 1) {
        const [u, v] = project3D(ellipsePoint(d));
        const sx = g.cx + u * g.ppu;
        const sy = g.cy - v * g.ppu;
        const d2 = (mx - sx) ** 2 + (my - sy) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestDeg = d;
        }
      }
      if (bestD2 < 90 * 90) userSet({ theta: bestDeg });
    } else {
      const u = (e.offsetX - g.triOx) / g.triScale;
      const v = (g.triOy - e.offsetY) / g.triScale;
      if (Math.abs(u) > 1.25 || v < -0.25 || v > SQRT3 + 0.25) return;
      const [nx, ny] = simplexFrom2D(u, v);
      userSet({ sx: r2(nx), sy: r2(ny) });
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    dragging.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    handlePointer(e);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging.current) return;
    handlePointer(e);
  };
  const onPointerUp = () => {
    dragging.current = false;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1;
    if (s.preset === 'amgm') {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') userSet({ sx: r2(clamp(s.sx + d * 0.05, 0, SIMPLEX_SUM)) });
      else userSet({ sy: r2(clamp(s.sy + d * 0.05, 0, SIMPLEX_SUM)) });
    } else {
      let next = s.theta + d * 2.5;
      if (next < 0) next += 360;
      if (next > 360) next -= 360;
      userSet({ theta: r1(next) });
    }
  };

  const offered = (props.presets ?? PRESET_IDS).filter(isPreset);

  const readout = (
    <>
      <span data-readout="preset">
        <Q>{PRESET_LABELS[s.preset]}</Q>
      </span>
      {s.preset === 'rayleigh' && (
        <>
          <span data-readout="value">
            בזווית <Q>{`θ = ${fmtNum(s.theta)}°`}</Q>: <Q>{`Q(u) = ${fmt3(ray.value)}`}</Q> (מקסימום <Q>{`λ_max = ${fmt3(eig.lambdaMax)}`}</Q>, מינימום <Q>{`λ_min = ${fmt3(eig.lambdaMin)}`}</Q>)
          </span>
          <span data-readout="multipliers">
            כופל מוקרן <Q>{`λ = Q(u) = ${fmt3(ray.lambda)}`}</Q>; רכיב משיק <Q>{`‖∇Q − λ∇g‖ = ${fmt3(ray.residual)}`}</Q>
          </span>
        </>
      )}
      {s.preset === 'ellipse' && (
        <>
          <span data-readout="value">
            בזווית <Q>{`θ = ${fmtNum(s.theta)}°`}</Q>: <Q>{`f(p) = z = ${fmt3(ell.value)}`}</Q> (טווח <Q>{`[${fmt3(ELLIPSE_MIN)}, ${fmt3(ELLIPSE_MAX)}]`}</Q>)
          </span>
          <span data-readout="multipliers">
            כופלים <Q>{`λ₁ = ${fmt3(ell.lambda1)}, λ₂ = ${fmt3(ell.lambda2)}`}</Q>; רכיב משיק <Q>{`‖∇f_∥‖ = ${fmt3(ell.residual)}`}</Q>
          </span>
        </>
      )}
      {s.preset === 'amgm' && (
        <>
          <span data-readout="value">
            נקודה <Q>{`(${fmt2(am.point[0])}, ${fmt2(am.point[1])}, ${fmt2(am.point[2])})`}</Q>: <Q>{`xyz = ${fmt3(am.product)}`}</Q>, ממוצע הנדסי <Q>{`${fmt3(am.gm)} ≤ 1`}</Q>
            {am.onBoundary ? ' (על השפה ∂Δ)' : ''}
          </span>
          <span data-readout="multipliers">
            כופל מוקרן <Q>{`λ = ${fmt3(am.lambda)}`}</Q>; רכיב משיק <Q>{`‖∇_Δ P‖ = ${fmt3(am.residual)}`}</Q>
          </span>
        </>
      )}
    </>
  );

  const controls = (
    <>
      {offered.length > 1 && (
        <div class="group" role="group" aria-label="בעיית האופטימיזציה">
          {offered.map((id) => (
            <Toggle key={id} label={PRESET_LABELS[id]} on={s.preset === id} onChange={() => userSet({ preset: id })} />
          ))}
        </div>
      )}
      {s.preset !== 'amgm' && (
        <Slider label="זווית θ (במעלות)" value={s.theta} min={DEG_MIN} max={DEG_MAX} step={0.5} format={(v) => `${fmtNum(r1(v))}°`} onChange={(v) => userSet({ theta: r1(v) })} />
      )}
      {s.preset === 'rayleigh' && (
        <Slider label="איבר מחוץ לאלכסון b" value={s.b} min={B_MIN} max={B_MAX} step={0.1} format={(v) => fmt2(v)} onChange={(v) => userSet({ b: r2(v) })} />
      )}
      {s.preset === 'amgm' && (
        <>
          <Slider label="קואורדינטה x" value={s.sx} min={0} max={SIMPLEX_SUM} step={0.05} format={(v) => fmt2(v)} onChange={(v) => userSet({ sx: r2(v) })} />
          <Slider label="קואורדינטה y" value={s.sy} min={0} max={SIMPLEX_SUM} step={0.05} format={(v) => fmt2(v)} onChange={(v) => userSet({ sy: r2(v) })} />
        </>
      )}
    </>
  );

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: כופלי לגרנז' בכמה אילוצים ושימושים — תבנית ריבועית על מעגל היחידה, חיתוך של גליל ומישור במרחב, ואי-שוויון הממוצעים על המשולש x+y+z=3. גררו על האיור או הזיזו מחוונים כדי לראות את פירוק הגרדיאנט לרכיב נורמלי ורכיב משיק. ${describe()}`}
      canvasRef={canvasRef}
      aspect={1 / 1.18}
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
