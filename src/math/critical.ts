/**
 * MODEL SPECIFICATION
 *
 * System:        five real functions of two variables on the plane [−1.5, 1.5]² illustrating critical points,
 *                Fermat's necessary condition, saddle points, Peano's surface and non-differentiable extrema (lesson 6.2):
 *                  bowl    x² + y²                 strict global minimum at (0, 0), ∇f = (2x, 2y)
 *                  saddle  x² − y²                 saddle point at (0, 0), ∇f = (2x, −2y)
 *                  cubic   x³ + y³ − 3xy           two critical points: (0, 0) saddle, (1, 1) strict local minimum
 *                  peano   (y − x²)(y − 2x²)       unique critical point (0, 0): strict local min on every line
 *                                                  through (0, 0), yet f(x, 1.5x²) = −¼ x⁴ < 0 (saddle point!)
 *                  cone    √(x² + y²)              strict global minimum at (0, 0), not differentiable at (0, 0),
 *                                                  ‖∇f‖₂ = 1 everywhere outside the origin
 * Slices:        1D restrictions plotted in the lower panel:
 *                  - straight line through p = (x, y) in unit direction u_θ = (cos θ, sin θ):
 *                    g(t) = f(p + t u_θ),  t ∈ [−1, 1],  with closed-form derivative g'(0) = ∇f(p) · u_θ
 *                    (or null when f is not differentiable at p).
 *                  - parabola through the origin y = 1.5 x²:
 *                    h(t) = f(t, 1.5 t²),  t ∈ [−1, 1]. For Peano's surface, h(t) = −¼ t⁴ ≤ 0 identically.
 * Ignored:       IEEE 754 floating-point rounding (relative 1e-12). The figure displays finitely many samples and
 *                slices as geometric intuition; the proofs are in lesson 6.2.
 * Valid when:    |x| ≤ 1.5, |y| ≤ 1.5, 0° ≤ θ ≤ 180°, |t| ≤ 1.
 *
 * Drives the figure of lesson 6.2 (CriticalLandscape).
 */

import { fmtNum } from './contraction';

export { fmtNum };

export type PresetId = 'bowl' | 'saddle' | 'cubic' | 'peano' | 'cone';
export type SpecialKind = 'min' | 'max' | 'saddle' | 'nondiff';

export interface SpecialPoint {
  x: number;
  y: number;
  kind: SpecialKind;
  label: string;
}

export interface Preset {
  id: PresetId;
  /** formula displayed in LTR */
  formula: string;
  /** short Hebrew name */
  nameHe: string;
  f: (x: number, y: number) => number;
  /** exact gradient ∇f(x, y), or null where f is not differentiable */
  grad: (x: number, y: number) => [number, number] | null;
  /** critical / non-differentiable special points inside the window */
  specialPoints: readonly SpecialPoint[];
  /** positive shading saturation scale */
  scalePos: number;
  /** negative shading saturation scale */
  scaleNeg: number;
  /** marching-squares contour step */
  contourStep: number;
  /** vertical range [ymin, ymax] for the 1D line slice plot */
  sliceYRange: [number, number];
  /** vertical range [ymin, ymax] for the 1D parabola slice plot */
  parabolaYRange: [number, number];
}

export const COORD_MIN = -1.5;
export const COORD_MAX = 1.5;
export const THETA_MIN = 0;
export const THETA_MAX = 180;
export const SLICE_T = 1.0;
export const PARABOLA_K = 1.5;

const ORIGIN_EPS = 1e-9;

export const PRESETS: Record<PresetId, Preset> = {
  bowl: {
    id: 'bowl',
    formula: 'x² + y²',
    nameHe: 'פרבולואיד',
    f: (x, y) => x * x + y * y,
    grad: (x, y) => [2 * x, 2 * y],
    specialPoints: [{ x: 0, y: 0, kind: 'min', label: '(0, 0)' }],
    scalePos: 3.0,
    scaleNeg: 3.0,
    contourStep: 0.4,
    sliceYRange: [-0.4, 3.6],
    parabolaYRange: [-0.4, 4.0],
  },
  saddle: {
    id: 'saddle',
    formula: 'x² − y²',
    nameHe: 'אוכף',
    f: (x, y) => x * x - y * y,
    grad: (x, y) => [2 * x, -2 * y],
    specialPoints: [{ x: 0, y: 0, kind: 'saddle', label: '(0, 0)' }],
    scalePos: 2.0,
    scaleNeg: 2.0,
    contourStep: 0.4,
    sliceYRange: [-2.2, 2.2],
    parabolaYRange: [-2.5, 1.5],
  },
  cubic: {
    id: 'cubic',
    formula: 'x³ + y³ − 3xy',
    nameHe: 'מעוקבת',
    f: (x, y) => x * x * x + y * y * y - 3 * x * y,
    grad: (x, y) => [3 * x * x - 3 * y, 3 * y * y - 3 * x],
    specialPoints: [
      { x: 0, y: 0, kind: 'saddle', label: '(0, 0)' },
      { x: 1, y: 1, kind: 'min', label: '(1, 1)' },
    ],
    scalePos: 3.0,
    scaleNeg: 2.0,
    contourStep: 0.5,
    sliceYRange: [-2.5, 4.0],
    parabolaYRange: [-2.0, 5.0],
  },
  peano: {
    id: 'peano',
    formula: '(y − x²)(y − 2x²)',
    nameHe: 'משטח פאנו',
    f: (x, y) => (y - x * x) * (y - 2 * x * x),
    grad: (x, y) => [2 * x * (4 * x * x - 3 * y), 2 * y - 3 * x * x],
    specialPoints: [{ x: 0, y: 0, kind: 'saddle', label: '(0, 0)' }],
    scalePos: 2.0,
    scaleNeg: 0.25,
    contourStep: 0.35,
    sliceYRange: [-0.35, 1.4],
    parabolaYRange: [-0.32, 0.12],
  },
  cone: {
    id: 'cone',
    formula: '√(x² + y²)',
    nameHe: 'חרוט',
    f: (x, y) => Math.hypot(x, y),
    grad: (x, y) => {
      const r = Math.hypot(x, y);
      if (r < ORIGIN_EPS) return null;
      return [x / r, y / r];
    },
    specialPoints: [{ x: 0, y: 0, kind: 'nondiff', label: '(0, 0)' }],
    scalePos: 1.8,
    scaleNeg: 1.8,
    contourStep: 0.25,
    sliceYRange: [-0.2, 2.0],
    parabolaYRange: [-0.2, 2.2],
  },
};

export const PRESET_IDS: PresetId[] = ['bowl', 'saddle', 'cubic', 'peano', 'cone'];

/** Convert degrees to radians. */
export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Unit direction vector u_θ = (cos θ, sin θ). */
export function unitDir(thetaDeg: number): [number, number] {
  const rad = degToRad(thetaDeg);
  return [Math.cos(rad), Math.sin(rad)];
}

/** Euclidean norm ‖∇f(x, y)‖₂, or null where f is not differentiable. */
export function gradNorm(pr: Preset, x: number, y: number): number | null {
  const g = pr.grad(x, y);
  return g ? Math.hypot(g[0], g[1]) : null;
}

/** Point on the straight line slice p + t u_θ. */
export function lineSlicePoint(x: number, y: number, thetaDeg: number, t: number): [number, number] {
  const [ux, uy] = unitDir(thetaDeg);
  return [x + t * ux, y + t * uy];
}

/** Value g(t) = f(p + t u_θ) along the straight line slice through p. */
export function lineSliceValue(pr: Preset, x: number, y: number, thetaDeg: number, t: number): number {
  const [px, py] = lineSlicePoint(x, y, thetaDeg, t);
  return pr.f(px, py);
}

/**
 * Exact directional derivative g'(0) = D_{u_θ} f(p) = ∇f(p) · u_θ,
 * or null if f is not differentiable at p (e.g. cone at the origin).
 */
export function directionalDerivative(pr: Preset, x: number, y: number, thetaDeg: number): number | null {
  const g = pr.grad(x, y);
  if (!g) return null;
  const [ux, uy] = unitDir(thetaDeg);
  return g[0] * ux + g[1] * uy;
}

/** Point on the parabola slice γ(t) = (t, PARABOLA_K · t²) with PARABOLA_K = 1.5. */
export function parabolaSlicePoint(t: number): [number, number] {
  return [t, PARABOLA_K * t * t];
}

/** Value h(t) = f(t, 1.5 t²) along the parabola slice through the origin. */
export function parabolaSliceValue(pr: Preset, t: number): number {
  const [px, py] = parabolaSlicePoint(t);
  return pr.f(px, py);
}

/**
 * Exact closed-form radius r(θ) > 0 such that Peano's surface f(t cos θ, t sin θ) > 0 for all 0 < |t| < r(θ).
 * Along any axis (sin θ = 0 or cos θ = 0), f > 0 for all t ≠ 0 so r(θ) = +∞.
 * Otherwise f(t cos θ, t sin θ) = t² (sin θ − t cos² θ)(sin θ − 2t cos² θ), whose smallest nonzero root in magnitude
 * is |sin θ| / (2 cos² θ). Notice r(θ) → 0 as θ → 0° or 180°, which is why no single ball works.
 */
export function peanoLinePositiveRadius(thetaDeg: number): number {
  const [c, s] = unitDir(thetaDeg);
  if (Math.abs(s) < 1e-12 || Math.abs(c) < 1e-12) return Infinity;
  return Math.abs(s) / (2 * c * c);
}

/**
 * Nearest special point within `tol` of (x, y), or null.
 */
export function nearbySpecial(pr: Preset, x: number, y: number, tol = 0.08): SpecialPoint | null {
  let best: SpecialPoint | null = null;
  let bestD = tol;
  for (const sp of pr.specialPoints) {
    const d = Math.hypot(x - sp.x, y - sp.y);
    if (d <= bestD) {
      bestD = d;
      best = sp;
    }
  }
  return best;
}

/** Hebrew description of a special point's type. */
export function kindLabelHe(kind: SpecialKind): string {
  switch (kind) {
    case 'min':
      return 'מינימום מקומי';
    case 'max':
      return 'מקסימום מקומי';
    case 'saddle':
      return 'נקודת אוכף';
    case 'nondiff':
      return 'מינימום (לא דיפרנציאבילית)';
  }
}
