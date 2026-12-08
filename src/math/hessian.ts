/**
 * MODEL SPECIFICATION
 *
 * System:        six C² functions f : ℝ² → ℝ with a critical point at the origin (f(0, 0) = 0, ∇f(0, 0) = 0),
 *                illustrating the Second Derivative Test (lesson 6.4):
 *                  pd-cubic     x² + y² + x³           H(0) = diag(2, 2)     PD  → strict local min (not global: f(−1.5, 0) < 0)
 *                  nd-cubic     −x² − 2y² + xy + x³    H(0) = [−2,1; 1,−4]   ND  → strict local max (not global: f(1.5, 0) > 0)
 *                  saddle-cubic x² − y² + x³           H(0) = diag(2, −2)    indef → saddle
 *                  psd-min      x² + y⁴                H(0) = diag(2, 0)     PSD → strict local min (inconclusive Hessian)
 *                  psd-saddle4  x² − y⁴                H(0) = diag(2, 0)     PSD → saddle (inconclusive Hessian)
 *                  psd-saddle3  x² + y³                H(0) = diag(2, 0)     PSD → saddle (inconclusive Hessian)
 *
 * Quadratic model:
 *                Near 0, Taylor's formula gives f(h) = ½ hᵀ H(0) h + R(h) with R(h) = o(‖h‖²).
 *                Along the line t ↦ t·u(θ) with u(θ) = (cos θ, sin θ) and t ∈ [−ρ, ρ]:
 *                  q(t) = ½ t² (uᵀ H(0) u),   g''(0) = uᵀ H(0) u.
 *                When H(0) is PD (or ND), |uᵀ H(0) u| ≥ m > 0 uniformly in θ, so q dominates R once ρ is small.
 *                When H(0) = diag(2, 0) is PSD, u(π/2) = (0, 1) lies in ker H(0): q(t) ≡ 0 and higher-order terms decide.
 *
 * Ignored:       IEEE 754 rounding (relative ~1e-12). Numerical contour sampling is visual evidence; proofs are in the lesson.
 * Valid when:    0.1 ≤ ρ ≤ 2, 0° ≤ θ ≤ 180°, t ∈ [−ρ, ρ].
 *
 * Drives the figure of lesson 6.4 (HessianClassify).
 */

import { fmtNum } from './contraction';

export { fmtNum };

export type Mat2 = readonly [readonly [number, number], readonly [number, number]];

export type Definiteness = 'pd' | 'nd' | 'indef' | 'psd' | 'nsd' | 'zero';

export type CriticalType = 'strict-min' | 'strict-max' | 'saddle';

export type PresetId = 'pd-cubic' | 'nd-cubic' | 'saddle-cubic' | 'psd-min' | 'psd-saddle4' | 'psd-saddle3';

export interface Preset {
  id: PresetId;
  /** formula printed in LTR */
  formula: string;
  f: (x: number, y: number) => number;
  grad: (x: number, y: number) => [number, number];
  /** exact Hessian at (0, 0) */
  H: Mat2;
  /** exact Hessian at (x, y) */
  hessianAt: (x: number, y: number) => Mat2;
  definiteness: Definiteness;
  trueType: CriticalType;
  hebrewHessian: string;
  hebrewVerdict: string;
}

export const RHO_MIN = 0.1;
export const RHO_MAX = 2.0;
export const THETA_MIN = 0;
export const THETA_MAX = 180;

const DEG = Math.PI / 180;

/** Determinant of a 2×2 matrix. */
export function det2(H: Mat2): number {
  return H[0][0] * H[1][1] - H[0][1] * H[1][0];
}

/** Trace of a 2×2 matrix. */
export function trace2(H: Mat2): number {
  return H[0][0] + H[1][1];
}

/** Eigenvalues [λ_min, λ_max] of a symmetric 2×2 matrix, in closed form. */
export function eigenvalues2(H: Mat2): [number, number] {
  const a = H[0][0];
  const b = H[0][1];
  const c = H[1][1];
  const tr = a + c;
  const disc = Math.hypot(a - c, 2 * b);
  return [(tr - disc) / 2, (tr + disc) / 2];
}

/** Classify a symmetric 2×2 matrix by its eigenvalues (avoids tol vs tol² mismatch on det). */
export function classifyHessian2(H: Mat2, tol = 1e-12): Definiteness {
  const [l1, l2] = eigenvalues2(H);
  if (Math.abs(l1) <= tol && Math.abs(l2) <= tol) return 'zero';
  if (l1 > tol) return 'pd';
  if (l2 < -tol) return 'nd';
  if (l1 < -tol && l2 > tol) return 'indef';
  return l2 > tol ? 'psd' : 'nsd';
}

/** Leading principal minors [Δ_1, Δ_2, ..., Δ_n] for n = 1, 2, 3. */
export function leadingPrincipalMinors(A: readonly (readonly number[])[]): number[] {
  const n = A.length;
  const out: number[] = [];
  if (n >= 1) out.push(A[0][0]);
  if (n >= 2) out.push(A[0][0] * A[1][1] - A[0][1] * A[1][0]);
  if (n >= 3) {
    const det3 =
      A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) -
      A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) +
      A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
    out.push(det3);
  }
  return out;
}

/** Quadratic form hᵀ H h for symmetric 2×2 matrix H. */
export function quadForm2(H: Mat2, x: number, y: number): number {
  return H[0][0] * x * x + 2 * H[0][1] * x * y + H[1][1] * y * y;
}

/** Second-order Taylor quadratic term ½ hᵀ H h at (x, y). */
export function taylorQuad2(H: Mat2, x: number, y: number): number {
  return 0.5 * quadForm2(H, x, y);
}

/** Unit direction vector u(θ) = (cos θ, sin θ) for θ in degrees. */
export function unitDir(thetaDeg: number): [number, number] {
  const rad = thetaDeg * DEG;
  return [Math.cos(rad), Math.sin(rad)];
}

/** Second directional derivative g''(0) = u(θ)ᵀ H u(θ) along angle θ [deg]. */
export function sliceCurvature(H: Mat2, thetaDeg: number): number {
  const [ux, uy] = unitDir(thetaDeg);
  return quadForm2(H, ux, uy);
}

/** f(t cos θ, t sin θ) along angle θ [deg]. */
export function sliceValue(pr: Preset, thetaDeg: number, t: number): number {
  const [ux, uy] = unitDir(thetaDeg);
  return pr.f(t * ux, t * uy);
}

/** Quadratic Taylor approximation ½ t² (uᵀ H u) along angle θ [deg]. */
export function sliceQuad(pr: Preset, thetaDeg: number, t: number): number {
  return 0.5 * t * t * sliceCurvature(pr.H, thetaDeg);
}

/** Remainder R(t u) = f(t u) − ½ t² (uᵀ H u) along angle θ [deg]. */
export function sliceRemainder(pr: Preset, thetaDeg: number, t: number): number {
  return sliceValue(pr, thetaDeg, t) - sliceQuad(pr, thetaDeg, t);
}

/** Convert a plane point (x, y) ≠ 0 to the slice angle θ ∈ [0, 180] in degrees, rounded to integer degrees. */
export function thetaFromPoint(x: number, y: number): number {
  let deg = (Math.atan2(y, x) * 180) / Math.PI;
  if (deg < 0) deg += 180;
  if (deg > 180) deg -= 180;
  return Math.round(Math.min(THETA_MAX, Math.max(THETA_MIN, deg)));
}

export const PRESETS: Record<PresetId, Preset> = {
  'pd-cubic': {
    id: 'pd-cubic',
    formula: 'x² + y² + x³',
    f: (x, y) => x * x + y * y + x * x * x,
    grad: (x, y) => [2 * x + 3 * x * x, 2 * y],
    H: [
      [2, 0],
      [0, 2],
    ],
    hessianAt: (x) => [
      [2 + 6 * x, 0],
      [0, 2],
    ],
    definiteness: 'pd',
    trueType: 'strict-min',
    hebrewHessian: 'חיובית מוגדרת',
    hebrewVerdict: 'מינימום מקומי ממש (אינו מוחלט)',
  },
  'nd-cubic': {
    id: 'nd-cubic',
    formula: '−x² − 2y² + xy + x³',
    f: (x, y) => -x * x - 2 * y * y + x * y + x * x * x,
    grad: (x, y) => [-2 * x + y + 3 * x * x, x - 4 * y],
    H: [
      [-2, 1],
      [1, -4],
    ],
    hessianAt: (x) => [
      [-2 + 6 * x, 1],
      [1, -4],
    ],
    definiteness: 'nd',
    trueType: 'strict-max',
    hebrewHessian: 'שלילית מוגדרת',
    hebrewVerdict: 'מקסימום מקומי ממש (אינו מוחלט)',
  },
  'saddle-cubic': {
    id: 'saddle-cubic',
    formula: 'x² − y² + x³',
    f: (x, y) => x * x - y * y + x * x * x,
    grad: (x, y) => [2 * x + 3 * x * x + 0, -2 * y + 0],
    H: [
      [2, 0],
      [0, -2],
    ],
    hessianAt: (x) => [
      [2 + 6 * x, 0],
      [0, -2],
    ],
    definiteness: 'indef',
    trueType: 'saddle',
    hebrewHessian: 'לא מוגדרת',
    hebrewVerdict: 'נקודת אוכף',
  },
  'psd-min': {
    id: 'psd-min',
    formula: 'x² + y⁴',
    f: (x, y) => x * x + y ** 4,
    grad: (x, y) => [2 * x, 4 * y * y * y],
    H: [
      [2, 0],
      [0, 0],
    ],
    hessianAt: (_x, y) => [
      [2, 0],
      [0, 12 * y * y],
    ],
    definiteness: 'psd',
    trueType: 'strict-min',
    hebrewHessian: 'חיובית חצי מוגדרת',
    hebrewVerdict: 'מינימום מקומי ממש (המבחן אינו מכריע)',
  },
  'psd-saddle4': {
    id: 'psd-saddle4',
    formula: 'x² − y⁴',
    f: (x, y) => x * x - y ** 4,
    grad: (x, y) => [2 * x + 0, -4 * y * y * y + 0],
    H: [
      [2, 0],
      [0, 0],
    ],
    hessianAt: (_x, y) => [
      [2, 0],
      [0, -12 * y * y + 0],
    ],
    definiteness: 'psd',
    trueType: 'saddle',
    hebrewHessian: 'חיובית חצי מוגדרת',
    hebrewVerdict: 'נקודת אוכף (המבחן אינו מכריע)',
  },
  'psd-saddle3': {
    id: 'psd-saddle3',
    formula: 'x² + y³',
    f: (x, y) => x * x + y * y * y,
    grad: (x, y) => [2 * x, 3 * y * y],
    H: [
      [2, 0],
      [0, 0],
    ],
    hessianAt: (_x, y) => [
      [2, 0],
      [0, 6 * y],
    ],
    definiteness: 'psd',
    trueType: 'saddle',
    hebrewHessian: 'חיובית חצי מוגדרת',
    hebrewVerdict: 'נקודת אוכף (המבחן אינו מכריע)',
  },
};

export const PRESET_IDS: PresetId[] = [
  'pd-cubic',
  'nd-cubic',
  'saddle-cubic',
  'psd-min',
  'psd-saddle4',
  'psd-saddle3',
];

/** Maximum of |f| on the perimeter and interior grid of [−ρ, ρ]², used to set contour spacing and shading scale. */
export function boxScale(pr: Preset, rho: number): number {
  const N = 24;
  let hi = 0;
  for (let i = 0; i <= N; i++) {
    const x = -rho + (2 * rho * i) / N;
    for (let j = 0; j <= N; j++) {
      const y = -rho + (2 * rho * j) / N;
      const v = Math.abs(pr.f(x, y));
      if (v > hi) hi = v;
    }
  }
  return Math.max(hi, 1e-6);
}

/** Maximum of max(|f(t u)|, |q(t u)|) over t ∈ [−ρ, ρ], used to scale the lower slice plot cleanly. */
export function sliceScale(pr: Preset, thetaDeg: number, rho: number): number {
  const N = 120;
  let hi = 0;
  for (let i = 0; i <= N; i++) {
    const t = -rho + (2 * rho * i) / N;
    const vf = Math.abs(sliceValue(pr, thetaDeg, t));
    const vq = Math.abs(sliceQuad(pr, thetaDeg, t));
    if (vf > hi) hi = vf;
    if (vq > hi) hi = vq;
  }
  return Math.max(hi, 1e-6);
}
