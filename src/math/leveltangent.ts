/**
 * MODEL SPECIFICATION
 *
 * System:        four C¹ (polynomial) functions F : ℝ² → ℝ and their level sets L_c(F) = { (x, y) : F(x, y) = c }
 *                (lesson 7.4):
 *                  ellipse     F(x, y) = x² + 4y²                     crit: (0, 0) at c = 0 (c > 0 smooth ellipse,
 *                                                                     c = 0 single point, c < 0 empty)
 *                  hyperbola   F(x, y) = x² − y²                      crit: (0, 0) at c = 0 (c ≠ 0 smooth hyperbola,
 *                                                                     c = 0 singular cross y = ±x)
 *                  cusp        F(x, y) = y² − x³                      crit: (0, 0) at c = 0 (c ≠ 0 smooth curve,
 *                                                                     c = 0 cusp at origin: continuous graph x = |y|^{2/3},
 *                                                                     not C¹)
 *                  lemniscate  F(x, y) = (x² + y²)² − 2(x² − y²)      crit: (0, 0) at c = 0 (figure-eight crossing),
 *                                                                     (±1, 0) at c = −1 (two minima); c ∈ (−1, 0) two
 *                                                                     Cassini ovals, c > 0 single smooth oval
 * Regularity:    p ∈ L_c(F) is regular iff ∇F(p) ≠ 0; c is a regular value iff every p ∈ L_c(F) is regular (vacuously
 *                true when L_c(F) = ∅, and unaffected by critical points not on L_c(F)).
 * Tangent space: at a regular point p, T_p L_c = ker DF(p) = ∇F(p)^⊥ = { v : F_x(p) v₁ + F_y(p) v₂ = 0 } (a 1D linear
 *                subspace through the origin); the affine tangent line through p is p + T_p L_c =
 *                { (x, y) : F_x(p) x + F_y(p) y = ∇F(p) · p }.
 * Local graph:   by the implicit function theorem (lesson 7.3), F_y(p) ≠ 0 guarantees L_c is locally y = g(x) with
 *                g'(x₀) = −F_x(p)/F_y(p); F_x(p) ≠ 0 guarantees L_c is locally x = h(y) with h'(y₀) = −F_y(p)/F_x(p).
 * Exactness:     every level curve branch, point parameterization, gradient, tangent vector, normal vector and critical
 *                point is exact closed-form (IEEE 754 relative error < 1e-12).
 * Valid when:    c ∈ [cMin, cMax], t ∈ [0, 1], view box [−2, 2]².
 *
 * Drives the figure of lesson 7.4 (LevelTangent).
 */

import { fmtNum } from './contraction';

export { fmtNum };

export type PresetId = 'ellipse' | 'hyperbola' | 'cusp' | 'lemniscate';
export type TangentView = 'affine' | 'linear' | 'both';
export type LocalGraph = 'both' | 'y-of-x' | 'x-of-y' | 'none';

export interface CriticalPoint {
  p: [number, number];
  value: number;
}

export interface LevelBranch {
  points: [number, number][];
  closed: boolean;
  isolated?: boolean;
}

export interface Preset {
  id: PresetId;
  /** Hebrew short name for aria/readout */
  name: string;
  /** LTR math formula for F(x, y) */
  formula: string;
  cMin: number;
  cMax: number;
  cDefault: number;
  bound: number;
  contourStep: number;
  criticalPoints: CriticalPoint[];
  f: (x: number, y: number) => number;
  grad: (x: number, y: number) => [number, number];
  isEmpty: (c: number) => boolean;
  /** exact point on L_c(F) parameterized by t ∈ [0, 1], or null if L_c(F) = ∅ */
  pointAt: (c: number, t: number) => [number, number] | null;
  /** exact branches of L_c(F) inside [-bound, bound]² */
  branches: (c: number) => LevelBranch[];
}

export interface PointAnalysis {
  p: [number, number] | null;
  grad: [number, number];
  gradNorm: number;
  isRegularPoint: boolean;
  isRegularValue: boolean;
  isEmpty: boolean;
  /** unit tangent vector in ker DF(p) = ∇F(p)^⊥, or null at a singular/empty point */
  tangentUnit: [number, number] | null;
  /** unit normal vector along ∇F(p), or null at a singular/empty point */
  normalUnit: [number, number] | null;
  /** which coordinate(s) can be locally solved as a C¹ graph by IFT */
  localGraph: LocalGraph;
  /** g'(x₀) = −F_x/F_y when F_y ≠ 0 */
  dydx: number | null;
  /** h'(y₀) = −F_y/F_x when F_x ≠ 0 */
  dxdy: number | null;
  /** right-hand side ∇F(p)·p of the affine tangent line F_x x + F_y y = rhs */
  affineRhs: number;
}

export const T_MIN = 0;
export const T_MAX = 1;
export const C_STEP = 0.05;
export const T_STEP = 0.01;
const ZERO_TOL = 1e-9;
const REG_TOL = 1e-6;
const PARTIAL_TOL = 1e-4;
const CRIT_VAL_TOL = 1e-7;

const snap0 = (v: number) => (Math.abs(v) < 1e-13 ? 0 : v);

function sampleRange(n: number, a: number, b: number, fn: (u: number) => [number, number]): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) pts.push(fn(a + ((b - a) * i) / n));
  return pts;
}

function lemniscatePoint(c: number, t: number): [number, number] | null {
  if (c < -1 - ZERO_TOL) return null;
  if (Math.abs(c + 1) <= ZERO_TOL) return [1, 0];
  if (Math.abs(c) <= ZERO_TOL) {
    const phi = 2 * Math.PI * t;
    const s = Math.sin(phi);
    const k = snap0(Math.cos(phi));
    const d = 1 + s * s;
    return [snap0((Math.SQRT2 * k) / d), snap0((Math.SQRT2 * k * s) / d)];
  }
  if (c > 0) {
    const th = 2 * Math.PI * t;
    const c2 = Math.cos(2 * th);
    const r = Math.sqrt(Math.max(0, c2 + Math.sqrt(c2 * c2 + c)));
    return [snap0(r * Math.cos(th)), snap0(r * Math.sin(th))];
  }
  // −1 < c < 0: right Cassini oval, smooth exact parameterization
  const th0 = 0.5 * Math.acos(Math.min(1, Math.sqrt(-c)));
  const u = 2 * Math.PI * t;
  const th = th0 * Math.sin(u);
  const c2 = Math.cos(2 * th);
  const disc = Math.sqrt(Math.max(0, c2 * c2 + c));
  const r2 = Math.cos(u) >= 0 ? c2 + disc : c2 - disc;
  const r = Math.sqrt(Math.max(0, r2));
  return [snap0(r * Math.cos(th)), snap0(r * Math.sin(th))];
}

export const PRESETS: Record<PresetId, Preset> = {
  ellipse: {
    id: 'ellipse',
    name: 'אליפסה',
    formula: 'x² + 4y²',
    cMin: -0.5,
    cMax: 2.0,
    cDefault: 1.0,
    bound: 2,
    contourStep: 0.5,
    criticalPoints: [{ p: [0, 0], value: 0 }],
    f: (x, y) => x * x + 4 * y * y,
    grad: (x, y) => [2 * x, 8 * y],
    isEmpty: (c) => c < -ZERO_TOL,
    pointAt: (c, t) => {
      if (c < -ZERO_TOL) return null;
      if (Math.abs(c) <= ZERO_TOL) return [0, 0];
      const th = 2 * Math.PI * t;
      const r = Math.sqrt(c);
      return [snap0(r * Math.cos(th)), snap0(0.5 * r * Math.sin(th))];
    },
    branches: (c) => {
      if (c < -ZERO_TOL) return [];
      if (Math.abs(c) <= ZERO_TOL) return [{ points: [[0, 0]], closed: false, isolated: true }];
      const r = Math.sqrt(c);
      const pts = sampleRange(180, 0, 2 * Math.PI, (th) => [snap0(r * Math.cos(th)), snap0(0.5 * r * Math.sin(th))]);
      return [{ points: pts, closed: true }];
    },
  },
  hyperbola: {
    id: 'hyperbola',
    name: 'היפרבולה והצטלבות',
    formula: 'x² − y²',
    cMin: -1.5,
    cMax: 1.5,
    cDefault: 0.5,
    bound: 2,
    contourStep: 0.5,
    criticalPoints: [{ p: [0, 0], value: 0 }],
    f: (x, y) => x * x - y * y,
    grad: (x, y) => [2 * x, -2 * y],
    isEmpty: () => false,
    pointAt: (c, t) => {
      const span = 1.75;
      if (Math.abs(c) <= ZERO_TOL) {
        const s = snap0((2 * t - 1) * 1.6);
        return [s, s];
      }
      if (c > 0) {
        const ym = Math.sqrt(Math.max(0, span * span - c));
        const y = snap0((2 * t - 1) * ym);
        return [Math.sqrt(c + y * y), y];
      }
      const xm = Math.sqrt(Math.max(0, span * span + c));
      const x = snap0((2 * t - 1) * xm);
      return [x, Math.sqrt(-c + x * x)];
    },
    branches: (c) => {
      const B = 2;
      if (Math.abs(c) <= ZERO_TOL) {
        return [
          { points: sampleRange(80, -B, B, (s) => [s, s]), closed: false },
          { points: sampleRange(80, -B, B, (s) => [s, -s]), closed: false },
        ];
      }
      if (c > 0) {
        const ym = Math.sqrt(Math.max(0, B * B - c));
        return [
          { points: sampleRange(120, -ym, ym, (y) => [Math.sqrt(c + y * y), y]), closed: false },
          { points: sampleRange(120, -ym, ym, (y) => [-Math.sqrt(c + y * y), y]), closed: false },
        ];
      }
      const xm = Math.sqrt(Math.max(0, B * B + c));
      return [
        { points: sampleRange(120, -xm, xm, (x) => [x, Math.sqrt(-c + x * x)]), closed: false },
        { points: sampleRange(120, -xm, xm, (x) => [x, -Math.sqrt(-c + x * x)]), closed: false },
      ];
    },
  },
  cusp: {
    id: 'cusp',
    name: 'חוד',
    formula: 'y² − x³',
    cMin: -1.0,
    cMax: 1.5,
    cDefault: 0.0,
    bound: 2,
    contourStep: 0.5,
    criticalPoints: [{ p: [0, 0], value: 0 }],
    f: (x, y) => y * y - x * x * x,
    grad: (x, y) => [-3 * x * x, 2 * y],
    isEmpty: () => false,
    pointAt: (c, t) => {
      const y = snap0((2 * t - 1) * 1.6);
      return [snap0(Math.cbrt(y * y - c)), y];
    },
    branches: (c) => {
      const B = 2;
      return [{ points: sampleRange(240, -B, B, (y) => [snap0(Math.cbrt(y * y - c)), y]), closed: false }];
    },
  },
  lemniscate: {
    id: 'lemniscate',
    name: 'למניסקטה',
    formula: '(x² + y²)² − 2(x² − y²)',
    cMin: -1.2,
    cMax: 1.5,
    cDefault: 0.0,
    bound: 2,
    contourStep: 0.5,
    criticalPoints: [
      { p: [0, 0], value: 0 },
      { p: [1, 0], value: -1 },
      { p: [-1, 0], value: -1 },
    ],
    f: (x, y) => {
      const r2 = x * x + y * y;
      return r2 * r2 - 2 * (x * x - y * y);
    },
    grad: (x, y) => {
      const r2 = x * x + y * y;
      return [snap0(4 * x * (r2 - 1)), snap0(4 * y * (r2 + 1))];
    },
    isEmpty: (c) => c < -1 - ZERO_TOL,
    pointAt: lemniscatePoint,
    branches: (c) => {
      if (c < -1 - ZERO_TOL) return [];
      if (Math.abs(c + 1) <= ZERO_TOL) {
        return [
          { points: [[1, 0]], closed: false, isolated: true },
          { points: [[-1, 0]], closed: false, isolated: true },
        ];
      }
      if (Math.abs(c) <= ZERO_TOL || c > 0) {
        const pts = sampleRange(240, 0, 1, (u) => lemniscatePoint(c, u)!);
        return [{ points: pts, closed: true }];
      }
      const right = sampleRange(160, 0, 1, (u) => lemniscatePoint(c, u)!);
      const left: [number, number][] = right.map(([x, y]) => [-x, y]);
      return [
        { points: right, closed: true },
        { points: left, closed: true },
      ];
    },
  },
};

export const PRESET_IDS: PresetId[] = ['ellipse', 'hyperbola', 'cusp', 'lemniscate'];

/** True iff c is a regular value of F (every p ∈ F⁻¹(c) has ∇F(p) ≠ 0; vacuously true if F⁻¹(c) = ∅). */
export function isRegularValue(preset: PresetId, c: number): boolean {
  return !PRESETS[preset].criticalPoints.some((cp) => Math.abs(cp.value - c) < CRIT_VAL_TOL);
}

/** Complete geometric and differential analysis at the parameterized point p(t) ∈ L_c(F). */
export function analyzePoint(preset: PresetId, c: number, t: number): PointAnalysis {
  const pr = PRESETS[preset];
  const empty = pr.isEmpty(c);
  const regVal = isRegularValue(preset, c);
  const p = pr.pointAt(c, t);
  if (!p || empty) {
    return {
      p: null,
      grad: [0, 0],
      gradNorm: 0,
      isRegularPoint: false,
      isRegularValue: regVal,
      isEmpty: true,
      tangentUnit: null,
      normalUnit: null,
      localGraph: 'none',
      dydx: null,
      dxdy: null,
      affineRhs: 0,
    };
  }
  const [fx, fy] = pr.grad(p[0], p[1]);
  const gradNorm = Math.hypot(fx, fy);
  const isRegularPoint = gradNorm > REG_TOL;
  const tangentUnit: [number, number] | null = isRegularPoint ? [-fy / gradNorm, fx / gradNorm] : null;
  const normalUnit: [number, number] | null = isRegularPoint ? [fx / gradNorm, fy / gradNorm] : null;
  const okY = isRegularPoint && Math.abs(fy) > PARTIAL_TOL;
  const okX = isRegularPoint && Math.abs(fx) > PARTIAL_TOL;
  const localGraph: LocalGraph = !isRegularPoint ? 'none' : okY && okX ? 'both' : okY ? 'y-of-x' : 'x-of-y';
  return {
    p,
    grad: [fx, fy],
    gradNorm,
    isRegularPoint,
    isRegularValue: regVal,
    isEmpty: false,
    tangentUnit,
    normalUnit,
    localGraph,
    dydx: okY ? -fx / fy : null,
    dxdy: okX ? -fy / fx : null,
    affineRhs: fx * p[0] + fy * p[1],
  };
}

/** Find the curve parameter t ∈ [0, 1] whose point p(t) ∈ L_c(F) is closest to (x, y). */
export function nearestParam(preset: PresetId, c: number, x: number, y: number): number | null {
  const pr = PRESETS[preset];
  if (pr.isEmpty(c)) return null;
  const N = 200;
  let bestT = 0;
  let bestD = Infinity;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const pt = pr.pointAt(c, t);
    if (!pt) continue;
    const d = (pt[0] - x) ** 2 + (pt[1] - y) ** 2;
    if (d < bestD) {
      bestD = d;
      bestT = t;
    }
  }
  let lo = Math.max(0, bestT - 1 / N);
  let hi = Math.min(1, bestT + 1 / N);
  const phi = (Math.sqrt(5) - 1) / 2;
  const dist2 = (t: number) => {
    const pt = pr.pointAt(preset === 'ellipse' ? c : c, t);
    return pt ? (pt[0] - x) ** 2 + (pt[1] - y) ** 2 : Infinity;
  };
  for (let k = 0; k < 28; k++) {
    const a = hi - phi * (hi - lo);
    const b = lo + phi * (hi - lo);
    if (dist2(a) < dist2(b)) hi = b;
    else lo = a;
  }
  const tOut = Math.round(((lo + hi) / 2) * 100) / 100;
  return Math.min(1, Math.max(0, tOut));
}
