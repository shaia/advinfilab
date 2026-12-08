/**
 * MODEL SPECIFICATION
 *
 * System:        Two 2D local-invertibility presets (demonstrating the Banach contraction proof of the Inverse
 *                Function Theorem near a = (0, 0) with F(0, 0) = (0, 0)) and one 1D C¹-necessity counterexample
 *                (lesson 7.2):
 *
 *                1. `quad-id`:  F(x, y) = (x + 0.2(x² − y²), y + 0.4xy),  A = DF(0, 0) = I.
 *                   DF(x, y) − A = 0.4 · [[x, −y], [y, x]] = 0.4 ‖(x, y)‖₂ · Q(x, y) with Q orthogonal, so
 *                   ‖I − A⁻¹ DF(x, y)‖_op = 0.4 ‖(x, y)‖₂ exactly. On B[0, r]:
 *                     L(r) = sup_{x ∈ B[0, r]} ‖I − A⁻¹ DF(x)‖_op = 0.4 r,
 *                     ‖A⁻¹‖_op = 1,  lower bound m = ‖A⁻¹‖_op⁻¹ = 1,
 *                     guaranteed target ball radius ρ_thm(r) = r / (2 ‖A⁻¹‖_op) = 0.5 r (when L(r) ≤ ½, i.e. r ≤ 1.25).
 *                   Exact inverse near 0 via complex quadratic 0.2 z² + z = w: z = (−1 + √(1 + 0.8 w)) / 0.4.
 *
 *                2. `quad-mat`: F(x, y) = A(x, y) + (0.2(x² − y²), 0.4xy) with A = [[2, 1], [0, 1]].
 *                   det A = 2, A⁻¹ = [[0.5, −0.5], [0, 1]], ‖A‖_op = √(3 + √5), ‖A⁻¹‖_op = √(3 + √5)/2 ≈ 1.14412.
 *                   Because DF(x, y) − A = 0.4 ‖(x, y)‖₂ · Q(x, y) with Q orthogonal and ‖·‖_op is right-orthogonally
 *                   invariant:
 *                     ‖I − A⁻¹ DF(x, y)‖_op = 0.4 ‖A⁻¹‖_op ‖(x, y)‖₂  EXACTLY at every point,
 *                     L(r) = 0.4 ‖A⁻¹‖_op r  (L(r) ≤ ½ ⇔ r ≤ 1 / (0.8 ‖A⁻¹‖_op) ≈ 1.09254),
 *                     guaranteed target ball radius ρ_thm(r) = r / (2 ‖A⁻¹‖_op) ≈ 0.43702 r.
 *
 *                3. `counter-c1`: f(x) = ½x + x² sin(1/x) for x ≠ 0, f(0) = 0.
 *                   f'(0) = ½ > 0, differentiable everywhere on ℝ, with f'(x) = ½ + 2x sin(1/x) − cos(1/x) (x ≠ 0).
 *                   At x_k⁻ = 1/(2πk), f'(x_k⁻) = −½ < 0; at x_k⁺ = 1/((2k+1)π), f'(x_k⁺) = 3/2.
 *                   Therefore L(r) = sup_{|x| ≤ r} |1 − f'(x)/f'(0)| ≥ |1 − (−1)| = 2 for EVERY r > 0: no ball B[0, r]
 *                   satisfies the contraction condition, and f is NOT injective on (−r, r) for any r > 0.
 *                   For every r ≥ 0.02, `findCounterPair(r)` returns two distinct points 0 < x_a < x_b ≤ r with
 *                   f(x_a) = f(x_b) to 1e-14 (using x_a = 1/(2πk) and bisection on (1/(2πk − π/2), 1/((2k − 1)π))).
 *
 * Iteration:     Banach contraction map Φ_y(x) = x + A⁻¹(y − F(x)), starting from x₀ = (0, 0).
 *                Generates x₀, x₁, …, x_k with residuals ‖F(x_j) − y‖₂, step norms ‖x_j − x_{j−1}‖₂, and the a-priori
 *                Banach bound L^j / (1 − L) · ‖x₁ − x₀‖₂ (valid when L(r) < 1 and ‖y‖₂ ≤ (1 − L(r)) r / ‖A⁻¹‖_op).
 *
 * Ignored:       IEEE 754 rounding (relative 1e-14). Sampling a circle or grid is visualization/evidence only; the
 *                exact operator-norm and contraction formulas are proved analytically in lesson 7.2.
 * Valid when:    0.05 ≤ r ≤ 1.5, −0.8 ≤ y₁, y₂ ≤ 0.8, integer 0 ≤ k ≤ 12.
 *
 * Drives the figure of lesson 7.2 (InverseProof).
 */

import { fmtNum } from './contraction';

export { fmtNum };

export type Vec2 = [number, number];
export type Mat2 = [[number, number], [number, number]];
export type PresetId = 'quad-id' | 'quad-mat' | 'counter-c1';

export const PRESET_IDS: PresetId[] = ['quad-id', 'quad-mat', 'counter-c1'];

export const R_MIN = 0.05;
export const R_MAX = 1.5;
export const Y_MIN = -0.8;
export const Y_MAX = 0.8;
export const K_MIN = 0;
export const K_MAX = 12;

/** Euclidean norm ‖v‖₂ in ℝ². */
export const norm2 = (v: Vec2): number => Math.hypot(v[0], v[1]);

/** Euclidean distance ‖u − v‖₂ in ℝ². */
export const dist2 = (u: Vec2, v: Vec2): number => Math.hypot(u[0] - v[0], u[1] - v[1]);

/** Matrix-vector product M v. */
export const matVec = (M: Mat2, v: Vec2): Vec2 => [
  M[0][0] * v[0] + M[0][1] * v[1],
  M[1][0] * v[0] + M[1][1] * v[1],
];

/** Matrix-matrix product A B. */
export const matMul = (A: Mat2, B: Mat2): Mat2 => [
  [A[0][0] * B[0][0] + A[0][1] * B[1][0], A[0][0] * B[0][1] + A[0][1] * B[1][1]],
  [A[1][0] * B[0][0] + A[1][1] * B[1][0], A[1][0] * B[0][1] + A[1][1] * B[1][1]],
];

/** Determinant of a 2×2 matrix. */
export const det2 = (M: Mat2): number => M[0][0] * M[1][1] - M[0][1] * M[1][0];

/** Inverse of an invertible 2×2 matrix. */
export function inv2(M: Mat2): Mat2 {
  const d = det2(M);
  return [
    [M[1][1] / d, -M[0][1] / d],
    [-M[1][0] / d, M[0][0] / d],
  ];
}

/**
 * Exact Euclidean operator norm ‖M‖_op = σ_max(M) of a 2×2 matrix, using the cancellation-free identity
 *   σ_max([[a, b], [c, d]]) = ½(√((a + d)² + (b − c)²) + √((a − d)² + (b + c)²)).
 */
export function opNorm2(M: Mat2): number {
  const [[a, b], [c, d]] = M;
  return 0.5 * (Math.hypot(a + d, b - c) + Math.hypot(a - d, b + c));
}

export interface Preset2D {
  id: 'quad-id' | 'quad-mat';
  kind: '2d';
  label: string;
  formula: string;
  matrixLabel: string;
  A: Mat2;
  Ainv: Mat2;
  normA: number;
  normAinv: number;
  /** Lower bound m = ‖A⁻¹‖_op⁻¹ so ‖Av‖₂ ≥ m ‖v‖₂. */
  lowerBound: number;
  /** Nonlinear perturbation coefficient α in 0.2(x²−y², 2xy). */
  quadCoeff: number;
  F: (x: Vec2) => Vec2;
  DF: (x: Vec2) => Mat2;
  /** Exact sup_{x ∈ B[0, r]} ‖I − A⁻¹ DF(x)‖_op. */
  contractionFactor: (r: number) => number;
  /** Maximum radius r_half such that L(r) ≤ ½. */
  rHalf: number;
  /** Guaranteed target ball radius from the theorem: r / (2 ‖A⁻¹‖_op). */
  guaranteedTargetRadius: (r: number) => number;
  /** Sharp self-map target ball radius when L(r) < 1: (1 − L(r)) r / ‖A⁻¹‖_op (0 if L(r) ≥ 1). */
  selfMapTargetRadius: (r: number) => number;
}

const Q_COEFF = 0.2;

function makeQuadPreset(id: 'quad-id' | 'quad-mat', label: string, formula: string, matrixLabel: string, A: Mat2): Preset2D {
  const Ainv = inv2(A);
  const normA = opNorm2(A);
  const normAinv = opNorm2(Ainv);
  const lowerBound = 1 / normAinv;
  const F = ([x, y]: Vec2): Vec2 => {
    const lin = matVec(A, [x, y]);
    return [lin[0] + Q_COEFF * (x * x - y * y), lin[1] + 2 * Q_COEFF * x * y];
  };
  const DF = ([x, y]: Vec2): Mat2 => [
    [A[0][0] + 2 * Q_COEFF * x, A[0][1] - 2 * Q_COEFF * y],
    [A[1][0] + 2 * Q_COEFF * y, A[1][1] + 2 * Q_COEFF * x],
  ];
  // DF(x, y) − A = 2·Q_COEFF · [[x, −y], [y, x]] = 0.4 ‖x‖₂ Q(x), Q orthogonal ⇒ exact op norm is 0.4 ‖A⁻¹‖_op ‖x‖₂
  const contractionFactor = (r: number) => 2 * Q_COEFF * normAinv * Math.max(0, r);
  const rHalf = 0.5 / (2 * Q_COEFF * normAinv);
  const guaranteedTargetRadius = (r: number) => Math.max(0, r) / (2 * normAinv);
  const selfMapTargetRadius = (r: number) => {
    const L = contractionFactor(r);
    return L < 1 ? ((1 - L) * Math.max(0, r)) / normAinv : 0;
  };
  return {
    id,
    kind: '2d',
    label,
    formula,
    matrixLabel,
    A,
    Ainv,
    normA,
    normAinv,
    lowerBound,
    quadCoeff: Q_COEFF,
    F,
    DF,
    contractionFactor,
    rHalf,
    guaranteedTargetRadius,
    selfMapTargetRadius,
  };
}

export const PRESETS_2D: Record<'quad-id' | 'quad-mat', Preset2D> = {
  'quad-id': makeQuadPreset(
    'quad-id',
    'F₁ (A = I)',
    'F(x, y) = (x + 0.2(x² − y²), y + 0.4xy)',
    'A = I',
    [
      [1, 0],
      [0, 1],
    ],
  ),
  'quad-mat': makeQuadPreset(
    'quad-mat',
    'F₂ (A = [[2,1],[0,1]])',
    'F(x, y) = (2x + y + 0.2(x² − y²), y + 0.4xy)',
    'A = [[2, 1], [0, 1]]',
    [
      [2, 1],
      [0, 1],
    ],
  ),
};

/** Exact pointwise operator norm ‖I − A⁻¹ DF(x)‖_op computed directly from the Jacobian matrix. */
export function contractionMatrixNorm(p: Preset2D, x: Vec2): number {
  const M = matMul(p.Ainv, p.DF(x));
  return opNorm2([
    [1 - M[0][0], -M[0][1]],
    [-M[1][0], 1 - M[1][1]],
  ]);
}

/** One step of the Banach contraction map Φ_y(x) = x + A⁻¹(y − F(x)). */
export function phiStep(p: Preset2D, y: Vec2, x: Vec2): Vec2 {
  const fx = p.F(x);
  const corr = matVec(p.Ainv, [y[0] - fx[0], y[1] - fx[1]]);
  return [x[0] + corr[0], x[1] + corr[1]];
}

export interface BanachTrace {
  points: Vec2[];
  residuals: number[];
  stepSizes: number[];
  allInBall: boolean;
  /** A-priori bound L^k / (1 − L) · ‖x₁ − x₀‖₂ when L < 1, else null. */
  aprioriBound: number | null;
}

/**
 * Run k steps of x_{j+1} = Φ_y(x_j) from x₀ = (0, 0) on the closed ball B[0, r].
 * Stops early if an iterate diverges beyond 10 (keeps that iterate to show escape).
 */
export function banachOrbit(p: Preset2D, y: Vec2, r: number, k: number): BanachTrace {
  const steps = Math.max(0, Math.min(K_MAX, Math.round(k)));
  const points: Vec2[] = [[0, 0]];
  const residuals: number[] = [dist2(p.F([0, 0]), y)];
  const stepSizes: number[] = [];
  let allInBall = true;
  let cur: Vec2 = [0, 0];
  for (let j = 0; j < steps; j++) {
    const nxt = phiStep(p, y, cur);
    const d = dist2(nxt, cur);
    stepSizes.push(d);
    points.push(nxt);
    residuals.push(dist2(p.F(nxt), y));
    if (norm2(nxt) > r + 1e-12) allInBall = false;
    cur = nxt;
    if (norm2(cur) > 10) break;
  }
  const L = p.contractionFactor(r);
  const step1 = norm2(matVec(p.Ainv, y));
  const aprioriBound = L < 1 ? (L ** steps / (1 - L)) * step1 : null;
  return { points, residuals, stepSizes, allInBall, aprioriBound };
}

/** Exact closed-form local inverse of `quad-id` near 0: solves 0.2 z² + z = w in ℂ. */
export function exactInverseQuadId(y: Vec2): Vec2 {
  // 1 + 0.8(y1 + i y2) = u + i v
  const u = 1 + 0.8 * y[0];
  const v = 0.8 * y[1];
  const mod = Math.hypot(u, v);
  // principal square root with Re ≥ 0
  const sr = Math.sqrt(Math.max(0, (mod + u) / 2));
  const si = (v >= 0 ? 1 : -1) * Math.sqrt(Math.max(0, (mod - u) / 2));
  return [(sr - 1) / 0.4, si / 0.4];
}

/** Sample the boundary of F(B[0, r]) as a closed polygon of N points. */
export function imageCircle(p: Preset2D, r: number, N = 128): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i <= N; i++) {
    const th = (2 * Math.PI * i) / N;
    pts.push(p.F([r * Math.cos(th), r * Math.sin(th)]));
  }
  return pts;
}

/* ------------------ Preset 3: 1D C¹-necessity counterexample ------------------ */

export const COUNTER_FORMULA = 'f(x) = ½x + x² sin(1/x)';

/** f(x) = ½x + x² sin(1/x) for x ≠ 0, f(0) = 0. */
export function counterF(x: number): number {
  if (x === 0) return 0;
  return 0.5 * x + x * x * Math.sin(1 / x);
}

/** f'(x) = ½ + 2x sin(1/x) − cos(1/x) for x ≠ 0, f'(0) = ½. */
export function counterDF(x: number): number {
  if (x === 0) return 0.5;
  return 0.5 + 2 * x * Math.sin(1 / x) - Math.cos(1 / x);
}

export interface CounterPair {
  k: number;
  xa: number;
  xb: number;
  y: number;
  /** Point in (0, r] where f'(x) = −½ < 0 (namely xa = 1/(2πk)). */
  negDerivX: number;
  negDerivVal: number;
}

/**
 * For any r > 0 (valid for all r ≥ 1e-4), finds two distinct points 0 < xa < xb ≤ r with f(xa) = f(xb):
 *   k  = smallest integer ≥ 1 with 1/((2k − 1)π) ≤ r,
 *   xa = 1/(2πk) where f(xa) = ½ xa and f'(xa) = −½ < 0,
 *   u  = 1/(2πk − π/2) where f(u) = ½u − u² < f(xa),
 *   v  = 1/((2k − 1)π) ≤ r where f(v) = ½v > f(xa),
 *   xb ∈ (u, v) solved by bisection on f(x) − f(xa) = 0.
 */
export function findCounterPair(r: number): CounterPair {
  const rr = Math.max(1e-4, r);
  const k = Math.max(1, Math.ceil((1 / (Math.PI * rr) + 1) / 2));
  const xa = 1 / (2 * Math.PI * k);
  const y = 0.5 * xa;
  let lo = 1 / (2 * Math.PI * k - Math.PI / 2);
  let hi = 1 / ((2 * k - 1) * Math.PI);
  for (let i = 0; i < 80; i++) {
    const mid = 0.5 * (lo + hi);
    if (counterF(mid) < y) lo = mid;
    else hi = mid;
  }
  const xb = 0.5 * (lo + hi);
  return { k, xa, xb, y, negDerivX: xa, negDerivVal: counterDF(xa) };
}

/**
 * Lower bound on sup_{|x| ≤ r} |1 − f'(x)/f'(0)| for f(x) = ½x + x² sin(1/x).
 * Since f'(1/(2πk)) = −½ for arbitrarily large k, the sup is always ≥ 2 (in fact slightly above 2).
 */
export function counterContractionLowerBound(r: number): number {
  const { negDerivVal } = findCounterPair(r);
  return Math.abs(1 - negDerivVal / 0.5);
}
