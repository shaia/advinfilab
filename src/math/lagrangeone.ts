/**
 * MODEL SPECIFICATION
 *
 * System:        four constrained optimization problems in ℝ² with one smooth constraint g(x, y) = 0 (lesson 7.5):
 *                  xy       f(x, y) = xy,         g(x, y) = x² + y² − 2 = 0       (compact circle; max 1, min −1)
 *                  ellipse  f(x, y) = x + 2y,     g(x, y) = x² + 4y² − 8 = 0      (compact ellipse; max 4, min −4)
 *                  line     f(x, y) = x² + y²,    g(x, y) = x + 2y − 5 = 0        (non-compact line; min 5 at (1, 2), no max)
 *                  cusp     f(x, y) = x,          g(x, y) = y² − x³ = 0           (regularity failure: min 0 at (0, 0) where ∇g = 0)
 *
 * Geometry:      each constraint is parameterized by t ↦ p(t) ∈ S = {g = 0}:
 *                  xy       p(t) = (√2 cos t, √2 sin t),          t ∈ [0, 2π],       f(p(t)) = sin(2t)
 *                  ellipse  p(t) = (2√2 cos t, √2 sin t),         t ∈ [0, 2π],       f(p(t)) = 2√2(cos t + sin t)
 *                  line     p(t) = (1 + 2t, 2 − t),               t ∈ [−1.5, 1.5],   f(p(t)) = 5 + 5t²
 *                  cusp     p(t) = (t², t³),                      t ∈ [−1.25, 1.25], f(p(t)) = t²
 *
 * Collinearity:  det(∇f(p), ∇g(p)) = f_x g_y − f_y g_x measures the failure of ∇f(p) ∥ ∇g(p).
 *                  xy       det = −4 cos(2t),           zero at t = π/4, 3π/4, 5π/4, 7π/4 (λ = ±1/2)
 *                  ellipse  det = 8√2(sin t − cos t),   zero at t = π/4, 5π/4 (λ = ±1/4)
 *                  line     det = 10t,                  zero at t = 0 (λ = 2)
 *                  cusp     det = 2t³,                  zero ONLY at t = 0 where ∇g(0, 0) = (0, 0) (no λ exists!)
 *
 * Projection:    nearestT(preset, x, y) returns the parameter t ∈ [tMin, tMax] minimizing ‖p(t) − (x, y)‖₂:
 *                closed form for xy (atan2) and line (orthogonal projection), coarse scan + golden-section
 *                refinement for ellipse and cusp.
 *
 * Ignored:       IEEE rounding (~1e-12). In the figure, `parallel` uses a small angle tolerance (sin θ < 0.035) so a
 *                discrete slider step snaps cleanly onto the multiplier readout λ = (∇f · ∇g)/‖∇g‖².
 *
 * Drives the figure of lesson 7.5 (LagrangeOne).
 */

import { fmtNum } from './contraction';

export { fmtNum };

export type PresetId = 'xy' | 'ellipse' | 'line' | 'cusp';

export type CriticalKind = 'max' | 'min' | 'singular-min';

export interface CriticalPoint {
  t: number;
  p: [number, number];
  f: number;
  /** null when ∇g(p) = 0 and no multiplier exists */
  lambda: number | null;
  kind: CriticalKind;
}

export interface WorldBox {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
}

export interface Preset {
  id: PresetId;
  /** short button label (LTR) */
  label: string;
  /** objective formula (LTR) */
  fFormula: string;
  /** constraint equation (LTR) */
  gFormula: string;
  compact: boolean;
  box: WorldBox;
  /** contour spacing for level curves of f */
  contourStep: number;
  /** |f| scale for background shading */
  shadeScale: number;
  /** f-axis range for lower panel t ↦ f(p(t)) */
  fRange: [number, number];
  tMin: number;
  tMax: number;
  tStep: number;
  /** true when t ∈ [0, 2π] wraps periodically */
  periodic: boolean;
  /** vector display scale (world units per unit gradient, capped in screen space) */
  gradScale: number;
  f: (x: number, y: number) => number;
  g: (x: number, y: number) => number;
  gradF: (x: number, y: number) => [number, number];
  gradG: (x: number, y: number) => [number, number];
  param: (t: number) => [number, number];
  criticalPoints: CriticalPoint[];
}

export interface PointEval {
  t: number;
  p: [number, number];
  f: number;
  g: number;
  gradF: [number, number];
  gradG: [number, number];
  det: number;
  normGradF: number;
  normGradG: number;
  sinAngle: number;
  /** true when ‖∇g(p)‖₂ < 1e-6 (regularity fails) */
  singular: boolean;
  /** true when regular and ∇f(p) ∥ ∇g(p) within visual tolerance */
  parallel: boolean;
  /** multiplier λ = (∇f · ∇g)/‖∇g‖² when parallel and regular, else null */
  lambda: number | null;
}

const SQRT2 = Math.SQRT2;
const PI = Math.PI;
const TAU = 2 * Math.PI;

export const PRESETS: Record<PresetId, Preset> = {
  xy: {
    id: 'xy',
    label: 'xy על מעגל',
    fFormula: 'f(x, y) = xy',
    gFormula: 'x² + y² = 2',
    compact: true,
    box: { xmin: -2.2, xmax: 2.2, ymin: -2.2, ymax: 2.2 },
    contourStep: 0.4,
    shadeScale: 2.2,
    fRange: [-1.35, 1.35],
    tMin: 0,
    tMax: TAU,
    tStep: 0.01,
    periodic: true,
    gradScale: 0.3,
    f: (x, y) => x * y,
    g: (x, y) => x * x + y * y - 2,
    gradF: (x, y) => [y, x],
    gradG: (x, y) => [2 * x, 2 * y],
    param: (t) => [SQRT2 * Math.cos(t), SQRT2 * Math.sin(t)],
    criticalPoints: [
      { t: PI / 4, p: [1, 1], f: 1, lambda: 0.5, kind: 'max' },
      { t: (3 * PI) / 4, p: [-1, 1], f: -1, lambda: -0.5, kind: 'min' },
      { t: (5 * PI) / 4, p: [-1, -1], f: 1, lambda: 0.5, kind: 'max' },
      { t: (7 * PI) / 4, p: [1, -1], f: -1, lambda: -0.5, kind: 'min' },
    ],
  },
  ellipse: {
    id: 'ellipse',
    label: 'x + 2y על אליפסה',
    fFormula: 'f(x, y) = x + 2y',
    gFormula: 'x² + 4y² = 8',
    compact: true,
    box: { xmin: -3.5, xmax: 3.5, ymin: -3.5, ymax: 3.5 },
    contourStep: 1,
    shadeScale: 6,
    fRange: [-4.8, 4.8],
    tMin: 0,
    tMax: TAU,
    tStep: 0.01,
    periodic: true,
    gradScale: 0.22,
    f: (x, y) => x + 2 * y,
    g: (x, y) => x * x + 4 * y * y - 8,
    gradF: () => [1, 2],
    gradG: (x, y) => [2 * x, 8 * y],
    param: (t) => [2 * SQRT2 * Math.cos(t), SQRT2 * Math.sin(t)],
    criticalPoints: [
      { t: PI / 4, p: [2, 1], f: 4, lambda: 0.25, kind: 'max' },
      { t: (5 * PI) / 4, p: [-2, -1], f: -4, lambda: -0.25, kind: 'min' },
    ],
  },
  line: {
    id: 'line',
    label: 'x² + y² על ישר',
    fFormula: 'f(x, y) = x² + y²',
    gFormula: 'x + 2y = 5',
    compact: false,
    box: { xmin: -3, xmax: 5, ymin: -3, ymax: 5 },
    contourStep: 2.5,
    shadeScale: 24,
    fRange: [0, 18],
    tMin: -1.5,
    tMax: 1.5,
    tStep: 0.02,
    periodic: false,
    gradScale: 0.28,
    f: (x, y) => x * x + y * y,
    g: (x, y) => x + 2 * y - 5,
    gradF: (x, y) => [2 * x, 2 * y],
    gradG: () => [1, 2],
    param: (t) => [1 + 2 * t, 2 - t],
    criticalPoints: [{ t: 0, p: [1, 2], f: 5, lambda: 2, kind: 'min' }],
  },
  cusp: {
    id: 'cusp',
    label: 'x על חוד (∇g = 0)',
    fFormula: 'f(x, y) = x',
    gFormula: 'y² − x³ = 0',
    compact: false,
    box: { xmin: -1.5, xmax: 2.5, ymin: -2, ymax: 2 },
    contourStep: 0.35,
    shadeScale: 2.2,
    fRange: [-0.2, 1.8],
    tMin: -1.25,
    tMax: 1.25,
    tStep: 0.01,
    periodic: false,
    gradScale: 0.45,
    f: (x) => x,
    g: (x, y) => y * y - x * x * x,
    gradF: () => [1, 0],
    gradG: (x, y) => [x === 0 ? 0 : -3 * x * x, 2 * y],
    param: (t) => [t * t, t * t * t],
    criticalPoints: [{ t: 0, p: [0, 0], f: 0, lambda: null, kind: 'singular-min' }],
  },
};

export const PRESET_IDS: PresetId[] = ['xy', 'ellipse', 'line', 'cusp'];

const PARALLEL_SIN_TOL = 0.035;
const SINGULAR_NORM_TOL = 1e-6;

/** Clamp t to the preset's parameter range (wrapping periodic constraints into [0, 2π]). */
export function clampT(pr: Preset, t: number): number {
  if (pr.periodic) {
    const r = ((t % TAU) + TAU) % TAU;
    return r;
  }
  return Math.min(pr.tMax, Math.max(pr.tMin, t));
}

/** Evaluate p(t), f(p), g(p), ∇f(p), ∇g(p), det(∇f, ∇g), singularity, parallelism, and λ. */
export function evalAt(pr: Preset, tRaw: number): PointEval {
  const t = clampT(pr, tRaw);
  const p = pr.param(t);
  const [x, y] = p;
  const f = pr.f(x, y);
  const g = pr.g(x, y);
  const gradF = pr.gradF(x, y);
  const gradG = pr.gradG(x, y);
  const det = gradF[0] * gradG[1] - gradF[1] * gradG[0];
  const normGradF = Math.hypot(gradF[0], gradF[1]);
  const normG2 = gradG[0] * gradG[0] + gradG[1] * gradG[1];
  const normGradG = Math.sqrt(normG2);
  const singular = normGradG < SINGULAR_NORM_TOL;
  const sinAngle = singular || normGradF < 1e-12 ? 0 : Math.abs(det) / (normGradF * normGradG);
  const parallel = !singular && (normGradF < 1e-9 || sinAngle < PARALLEL_SIN_TOL);
  const lambda = parallel ? (gradF[0] * gradG[0] + gradF[1] * gradG[1]) / normG2 : null;
  return { t, p, f, g, gradF, gradG, det, normGradF, normGradG, sinAngle, singular, parallel, lambda };
}

/** Find the parameter t in [tMin, tMax] whose point p(t) on g = 0 is closest in ℝ² to (x, y). */
export function nearestT(pr: Preset, x: number, y: number): number {
  if (pr.id === 'xy') {
    if (Math.hypot(x, y) < 1e-9) return 0;
    return clampT(pr, Math.atan2(y, x));
  }
  if (pr.id === 'line') {
    // p(t) = (1 + 2t, 2 − t); tangent v = (2, −1), ‖v‖² = 5
    const t = ((x - 1) * 2 - (y - 2)) / 5;
    return clampT(pr, t);
  }
  // Coarse scan + golden-section refinement for ellipse and cusp
  const N = 240;
  const dist2 = (t: number) => {
    const [px, py] = pr.param(t);
    const dx = px - x;
    const dy = py - y;
    return dx * dx + dy * dy;
  };
  let bestT = pr.tMin;
  let bestD = Infinity;
  const dt = (pr.tMax - pr.tMin) / N;
  for (let i = 0; i <= N; i++) {
    const t = pr.tMin + i * dt;
    const d = dist2(t);
    if (d < bestD) {
      bestD = d;
      bestT = t;
    }
  }
  let lo = pr.periodic ? bestT - dt : Math.max(pr.tMin, bestT - dt);
  let hi = pr.periodic ? bestT + dt : Math.min(pr.tMax, bestT + dt);
  const phi = (Math.sqrt(5) - 1) / 2;
  for (let it = 0; it < 40; it++) {
    const a = hi - phi * (hi - lo);
    const b = lo + phi * (hi - lo);
    if (dist2(a) < dist2(b)) hi = b;
    else lo = a;
  }
  return clampT(pr, (lo + hi) / 2);
}

/** Format a 2D vector as "(a, b)" with clean ASCII minus sign. */
export function fmtVec(v: [number, number]): string {
  const r2 = (n: number) => {
    const z = Math.abs(n) < 1e-9 ? 0 : n;
    return fmtNum(Math.round(z * 100) / 100);
  };
  return `(${r2(v[0])}, ${r2(v[1])})`;
}

/** Format parameter t cleanly (in multiples of π for periodic presets when close). */
export function fmtParam(pr: Preset, t: number): string {
  const r2 = Math.round(t * 100) / 100;
  if (!pr.periodic) return fmtNum(r2);
  return `${fmtNum(r2)} rad`;
}
