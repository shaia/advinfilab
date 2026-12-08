/**
 * MODEL SPECIFICATION
 *
 * System:        three constrained-optimization presets for lesson 7.6 (several constraints and applications):
 *                  rayleigh  Q_b(x,y) = 3x² + 2bxy + y² on S¹ = {x² + y² = 1}  (משפט 7.6.5: max = λ_max(A_b))
 *                  ellipse   f(x,y,z) = z on {x² + y² = 1, x + y + z = 2}      (משפט 7.6.3: two constraints, rank 2)
 *                  amgm      P(x,y,z) = xyz on Δ = {x,y,z ≥ 0, x + y + z = 3}  (משפט 7.6.7: AM–GM interior max vs boundary)
 *
 * Closed forms:  Every eigenvalue, eigenvector, Lagrange multiplier, normal/tangential decomposition, and simplex
 *                projection is computed in exact closed form:
 *                  - rayleigh: A_b = [[3, b], [b, 1]], λ_{max,min} = 2 ± √(1 + b²), tan(2θ_max) = b,
 *                    ∇Q = 2A_b u, ∇g = 2u, best-fit λ = Q(u), tangential component Q'(θ) = 2(b cos 2θ − sin 2θ).
 *                  - ellipse: γ(θ) = (cos θ, sin θ, 2 − cos θ − sin θ), ∇g₁ = (2 cos θ, 2 sin θ, 0), ∇g₂ = (1, 1, 1),
 *                    Gram det = 8 − 4 sin(2θ) ≥ 4 > 0 everywhere (rank condition holds globally),
 *                    max f = 2 + √2 at θ = 225° (λ₁ = 1/√2, λ₂ = 1), min f = 2 − √2 at θ = 45° (λ₁ = −1/√2, λ₂ = 1).
 *                  - amgm: P(x,y,z) = xyz ≤ 1 on Δ with equality iff (x,y,z) = (1,1,1) (∇P = (1,1,1) = 1·∇g);
 *                    on the boundary ∂Δ (some coordinate = 0), P = 0 even though ∇P is not parallel to ∇g.
 *
 * Ignored:       IEEE 754 rounding (~1e-15).
 * Valid when:    θ ∈ [0°, 360°], b ∈ [−2, 2], (x, y, z) ∈ Δ (x, y, z ≥ 0, x + y + z = 3).
 *
 * Drives the figure of lesson 7.6 (LagrangeMulti).
 */

import { fmtNum } from './contraction';

export { fmtNum };

export type PresetId = 'rayleigh' | 'ellipse' | 'amgm';
export const PRESET_IDS: PresetId[] = ['rayleigh', 'ellipse', 'amgm'];

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

export const DEG_MIN = 0;
export const DEG_MAX = 360;
export const B_MIN = -2;
export const B_MAX = 2;
export const RAYLEIGH_A = 3;
export const RAYLEIGH_C = 1;
export const SIMPLEX_SUM = 3;

export const ELLIPSE_MAX = 2 + Math.SQRT2;
export const ELLIPSE_MIN = 2 - Math.SQRT2;
export const ELLIPSE_MAX_DEG = 225;
export const ELLIPSE_MIN_DEG = 45;

const SQRT3 = Math.sqrt(3);

export const dot2 = (a: Vec2, b: Vec2): number => a[0] * b[0] + a[1] * b[1];
export const norm2 = (a: Vec2): number => Math.hypot(a[0], a[1]);

export const dot3 = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm3 = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
export const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale3 = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];

const degToRad = (deg: number): number => (deg * Math.PI) / 180;
const cleanZero = (v: number): number => (Math.abs(v) < 1e-12 ? 0 : v);

/* ----------------------------------------------------------- Preset 1: Rayleigh quotient */

/** Q_b(x, y) = 3x² + 2bxy + y² for symmetric A_b = [[3, b], [b, 1]]. */
export function rayleighValue(x: number, y: number, b: number): number {
  return RAYLEIGH_A * x * x + 2 * b * x * y + RAYLEIGH_C * y * y;
}

/** ∇Q_b(x, y) = 2 A_b (x, y). */
export function rayleighGrad(x: number, y: number, b: number): Vec2 {
  return [2 * (RAYLEIGH_A * x + b * y), 2 * (b * x + RAYLEIGH_C * y)];
}

/** ∇g(x, y) = (2x, 2y) for g(x, y) = x² + y² − 1. */
export function rayleighConstraintGrad(x: number, y: number): Vec2 {
  return [2 * x, 2 * y];
}

export interface RayleighEigen {
  lambdaMax: number;
  lambdaMin: number;
  thetaMaxDeg: number;
  thetaMinDeg: number;
  uMax: Vec2;
  uMin: Vec2;
}

/** Exact eigenvalues and unit eigenvectors of A_b = [[3, b], [b, 1]]. */
export function rayleighEigen(b: number): RayleighEigen {
  const halfDiff = (RAYLEIGH_A - RAYLEIGH_C) / 2; // 1
  const halfTrace = (RAYLEIGH_A + RAYLEIGH_C) / 2; // 2
  const r = Math.hypot(halfDiff, b);
  const lambdaMax = halfTrace + r;
  const lambdaMin = halfTrace - r;
  let thMax = 0.5 * Math.atan2(b, halfDiff); // in (−π/4, π/4)
  if (thMax < 0) thMax += Math.PI; // in [0, π)
  let thMin = thMax + Math.PI / 2;
  if (thMin >= Math.PI) thMin -= Math.PI;
  return {
    lambdaMax,
    lambdaMin,
    thetaMaxDeg: (thMax * 180) / Math.PI,
    thetaMinDeg: (thMin * 180) / Math.PI,
    uMax: [Math.cos(thMax), Math.sin(thMax)],
    uMin: [Math.cos(thMin), Math.sin(thMin)],
  };
}

export interface RayleighState {
  point: Vec2;
  value: number;
  gradQ: Vec2;
  gradG: Vec2;
  tangent: Vec2;
  /** best-fit Lagrange multiplier λ = (∇Q · ∇g) / ‖∇g‖² = Q(u) */
  lambda: number;
  /** radial component λ ∇g */
  normalComp: Vec2;
  /** tangential component ∇Q − λ ∇g */
  tangentComp: Vec2;
  /** directional derivative Q'(θ) = ∇Q · t(θ) */
  tangentScalar: number;
  /** ‖∇Q − λ ∇g‖₂ = |Q'(θ)| = 2‖A_b u − Q(u) u‖₂ */
  residual: number;
}

export function rayleighAtAngle(thetaDeg: number, b: number): RayleighState {
  const th = degToRad(thetaDeg);
  const x = Math.cos(th);
  const y = Math.sin(th);
  const value = rayleighValue(x, y, b);
  const gradQ = rayleighGrad(x, y, b);
  const gradG = rayleighConstraintGrad(x, y);
  const tangent: Vec2 = [-y, x];
  const lambda = value;
  const normalComp: Vec2 = [lambda * gradG[0], lambda * gradG[1]];
  const tangentScalar = dot2(gradQ, tangent);
  const tangentComp: Vec2 = [tangentScalar * tangent[0], tangentScalar * tangent[1]];
  const residual = Math.abs(tangentScalar);
  return { point: [x, y], value, gradQ, gradG, tangent, lambda, normalComp, tangentComp, tangentScalar, residual };
}

/* ----------------------------------------------------------- Preset 2: Two constraints (ellipse) */

export interface EllipseState {
  point: Vec3;
  value: number;
  gradF: Vec3;
  gradG1: Vec3;
  gradG2: Vec3;
  unitTangent: Vec3;
  /** Gram determinant of (∇g₁, ∇g₂): 8 − 4 sin(2θ) ≥ 4 > 0 everywhere */
  gramDet: number;
  /** unique multipliers of the projection of ∇f onto span{∇g₁, ∇g₂} */
  lambda1: number;
  lambda2: number;
  /** component of ∇f in span{∇g₁, ∇g₂} */
  normalComp: Vec3;
  /** tangential component of ∇f along T_p S */
  tangentComp: Vec3;
  /** signed tangential component ∇f · T̂ */
  tangentScalar: number;
  /** ‖∇f − (λ₁ ∇g₁ + λ₂ ∇g₂)‖₂ = |∇f · T̂| */
  residual: number;
}

/** Parametrization γ(θ) = (cos θ, sin θ, 2 − cos θ − sin θ) of {x² + y² = 1, x + y + z = 2}. */
export function ellipsePoint(thetaDeg: number): Vec3 {
  const th = degToRad(thetaDeg);
  const c = Math.cos(th);
  const s = Math.sin(th);
  return [c, s, 2 - c - s];
}

/** Orthogonal decomposition of ∇f = (0, 0, 1) into span{∇g₁, ∇g₂} ⊕ T_p S. */
export function ellipseAtAngle(thetaDeg: number): EllipseState {
  const th = degToRad(thetaDeg);
  const c = Math.cos(th);
  const s = Math.sin(th);
  const point: Vec3 = [c, s, 2 - c - s];
  const value = point[2];
  const gradF: Vec3 = [0, 0, 1];
  const gradG1: Vec3 = [2 * c, 2 * s, 0];
  const gradG2: Vec3 = [1, 1, 1];
  const tangentRaw: Vec3 = [-s, c, s - c];
  const tangentLen = norm3(tangentRaw);
  const unitTangent = scale3(tangentRaw, 1 / tangentLen);

  // Gram matrix M = [[g11, g12], [g12, g22]] of (∇g₁, ∇g₂)
  const g11 = 4;
  const g12 = 2 * (c + s);
  const g22 = 3;
  const gramDet = g11 * g22 - g12 * g12; // 8 − 4 sin(2θ) ≥ 4
  const r1 = dot3(gradG1, gradF); // 0
  const r2 = dot3(gradG2, gradF); // 1
  const lambda1 = (g22 * r1 - g12 * r2) / gramDet;
  const lambda2 = (g11 * r2 - g12 * r1) / gramDet;

  const normalComp = add3(scale3(gradG1, lambda1), scale3(gradG2, lambda2));
  const tangentScalar = dot3(gradF, unitTangent);
  const tangentComp = scale3(unitTangent, tangentScalar);
  const residual = Math.abs(tangentScalar);

  return {
    point,
    value,
    gradF,
    gradG1,
    gradG2,
    unitTangent,
    gramDet,
    lambda1,
    lambda2,
    normalComp,
    tangentComp,
    tangentScalar,
    residual,
  };
}

/**
 * Orthographic 3D → 2D projection centered at (0, 0, 2) with z pointing vertically upward.
 * Returns [X, Y] in mathematical coordinates (Y upward).
 */
export function project3D(p: Vec3, yawDeg = 32, pitchDeg = 22): Vec2 {
  const a = degToRad(yawDeg);
  const b = degToRad(pitchDeg);
  const x = p[0];
  const y = p[1];
  const z = p[2] - 2;
  const sx = -x * Math.sin(a) + y * Math.cos(a);
  const sy = -(x * Math.cos(a) + y * Math.sin(a)) * Math.sin(b) + z * Math.cos(b);
  return [sx, sy];
}

/** Linear part of project3D for projecting tangent/gradient vectors anchored at a point. */
export function project3DVec(v: Vec3, yawDeg = 32, pitchDeg = 22): Vec2 {
  const a = degToRad(yawDeg);
  const b = degToRad(pitchDeg);
  const sx = -v[0] * Math.sin(a) + v[1] * Math.cos(a);
  const sy = -(v[0] * Math.cos(a) + v[1] * Math.sin(a)) * Math.sin(b) + v[2] * Math.cos(b);
  return [sx, sy];
}

/* ----------------------------------------------------------- Preset 3: AM-GM simplex */

/** Clamp (x, y) so (x, y, 3 − x − y) lies in the simplex Δ = {x,y,z ≥ 0, x+y+z = 3}. */
export function clampSimplex(x: number, y: number): Vec3 {
  const cx = Math.min(SIMPLEX_SUM, Math.max(0, x));
  const cy = Math.min(SIMPLEX_SUM - cx, Math.max(0, y));
  const cz = Math.max(0, SIMPLEX_SUM - cx - cy);
  return [cleanZero(cx), cleanZero(cy), cleanZero(cz)];
}

export interface AmgmState {
  point: Vec3;
  /** P(x, y, z) = xyz */
  product: number;
  /** geometric mean (xyz)^{1/3} */
  gm: number;
  /** arithmetic mean (x + y + z)/3 = 1 */
  am: number;
  gradP: Vec3;
  gradG: Vec3;
  /** best-fit Lagrange multiplier λ = (yz + xz + xy)/3 */
  lambda: number;
  /** tangential gradient of P in the plane x + y + z = 3 */
  tangentComp: Vec3;
  /** ‖∇P − λ ∇g‖₂ */
  residual: number;
  onBoundary: boolean;
}

export function amgmAt(x: number, y: number): AmgmState {
  const [cx, cy, cz] = clampSimplex(x, y);
  const product = cleanZero(cx * cy * cz);
  const gm = Math.cbrt(Math.max(0, product));
  const am = SIMPLEX_SUM / 3;
  const gradP: Vec3 = [cy * cz, cx * cz, cx * cy];
  const gradG: Vec3 = [1, 1, 1];
  const lambda = (gradP[0] + gradP[1] + gradP[2]) / 3;
  const tangentComp: Vec3 = [gradP[0] - lambda, gradP[1] - lambda, gradP[2] - lambda];
  const residual = norm3(tangentComp);
  const onBoundary = cx < 1e-6 || cy < 1e-6 || cz < 1e-6;
  return { point: [cx, cy, cz], product, gm, am, gradP, gradG, lambda, tangentComp, residual, onBoundary };
}

/**
 * Barycentric map from Δ = {x+y+z = 3, x,y,z ≥ 0} to an equilateral triangle with vertices
 * V_x = (−1, 0), V_y = (1, 0), V_z = (0, √3).
 */
export function simplexTo2D(p: Vec3): Vec2 {
  return [(p[1] - p[0]) / SIMPLEX_SUM, (SQRT3 / SIMPLEX_SUM) * p[2]];
}

/** Linear part of simplexTo2D for tangential vectors (whose components sum to 0). */
export function simplexVecTo2D(v: Vec3): Vec2 {
  return [(v[1] - v[0]) / SIMPLEX_SUM, (SQRT3 / SIMPLEX_SUM) * v[2]];
}

/**
 * Exact Euclidean projection of an arbitrary 3-vector onto the simplex {x ≥ 0, ∑ x_i = S}
 * (Duchi–Shalev-Shwartz–Singer–Chandra 2008).
 */
export function projectOntoSimplex(v: Vec3, sum = SIMPLEX_SUM): Vec3 {
  const u = [...v].sort((a, b) => b - a);
  let cssv = 0;
  let rho = 0;
  for (let i = 0; i < 3; i++) {
    cssv += u[i];
    const t = (cssv - sum) / (i + 1);
    if (u[i] - t > 0) rho = i;
  }
  const sumTop = u.slice(0, rho + 1).reduce((acc, val) => acc + val, 0);
  const theta = (sumTop - sum) / (rho + 1);
  return [
    cleanZero(Math.max(0, v[0] - theta)),
    cleanZero(Math.max(0, v[1] - theta)),
    cleanZero(Math.max(0, v[2] - theta)),
  ];
}

/** Inverse of simplexTo2D, projected onto the equilateral triangle Δ. */
export function simplexFrom2D(u: number, v: number): Vec3 {
  const z = SQRT3 * v;
  const y = (SIMPLEX_SUM - z + SIMPLEX_SUM * u) / 2;
  const x = (SIMPLEX_SUM - z - SIMPLEX_SUM * u) / 2;
  return projectOntoSimplex([x, y, z], SIMPLEX_SUM);
}

/** 1D slice of P(x, y, z) = xyz along fixed z: t ↦ t(3 − z − t)z for t ∈ [0, 3 − z]. */
export function amgmSlice(t: number, z: number): number {
  const rem = SIMPLEX_SUM - z;
  if (t < 0 || t > rem) return NaN;
  return t * (rem - t) * z;
}
