/**
 * MODEL SPECIFICATION
 *
 * System:        2D continuous vector fields F: U -> R^2 and piecewise-smooth curves gamma: [a, b] -> U
 *                for Lesson 8.3 (vector fields and the line integral).
 *                Four built-in presets:
 *                  rotational  F(x, y) = (-y, x),   gamma(t) = (cos t, sin t), t in [0, 2pi]
 *                              exact integral = 2pi, L(gamma) = 2pi, max ||F|| = 1, ML bound = 2pi (equality)
 *                  radial      F(x, y) = (x, y),    gamma(t) = (cos t, sin t), t in [0, 2pi]
 *                              exact integral = 0, L(gamma) = 2pi, max ||F|| = 1, ML bound = 2pi
 *                  parabola    F(x, y) = (x^2, xy), gamma(t) = (t, t^2),       t in [0, 1]
 *                              exact integral = int_0^1 (t^2 + 2t^4) dt = 1/3 + 2/5 = 11/15
 *                              L(gamma) = sqrt(5)/2 + asinh(2)/4, max ||F|| = sqrt(2)
 *                  square      F(x, y) = (y, 0),    gamma = boundary of [0, 1]^2 CCW, t in [0, 4]
 *                              exact integral = -1, L(gamma) = 4, max ||F|| = 1, ML bound = 4
 * Quadrature:    composite 5-point Gauss-Legendre rule split at all curve breakpoints (exact for polynomials
 *                up to degree 9 per panel; machine-precision on smooth trig and piecewise-polynomial presets).
 *                Rate: for an integrand in C¹⁰ the error of the composite rule with panel width h is O(h¹⁰).
 * Reparam:       orientation reversal gamma^-(t) = gamma(a + b - t) flips the sign of the integral;
 *                smooth orientation-preserving reparametrization delta = gamma o phi with phi' > 0 leaves
 *                the line integral invariant. Built-in speed warp uses psi(u) = (u + 2u^2)/3 on [0, 1]
 *                (psi(0) = 0, psi(1) = 1, psi'(u) = (1 + 4u)/3 > 0 everywhere).
 * ML bound:      |int_gamma F . ds| <= L(gamma) * max_{t in [a, b]} ||F(gamma(t))||_2, with L(gamma) computed
 *                via composite Gauss-Legendre and max ||F|| estimated over a dense grid + piece endpoints
 *                (closed form on built-in presets).
 * Ignored:       IEEE 754 rounding (relative ~1e-14). Numerical quadrature provides visual evidence in the
 *                live figure; exact identities and bounds are proved in the lesson.
 * Valid when:    F is continuous on gamma([a, b]) and gamma is piecewise C^1 on [a, b].
 *
 * Drives the live figure of Lesson 8.3 (LineIntegral).
 */

import { fmtNum } from './contraction';

export { fmtNum };

export type Vec2 = [number, number];
export type Field2D = (x: number, y: number) => Vec2;
export type PresetId = 'rotational' | 'radial' | 'parabola' | 'square';

export interface Box2 {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
}

export interface Curve2D {
  /** Start parameter */
  a: number;
  /** End parameter */
  b: number;
  /** Sorted parameter breakpoints including a and b where gamma' may jump */
  breaks: readonly number[];
  /** Position gamma(t) */
  pos: (t: number) => Vec2;
  /** Velocity gamma'(t) (one-sided at breakpoints; prefers right-hand except at b) */
  vel: (t: number) => Vec2;
  /** Whether the curve is closed (gamma(a) = gamma(b)) */
  closed: boolean;
}

export interface Preset {
  id: PresetId;
  /** Hebrew short name for control chip */
  label: string;
  /** Concise LTR formula for chip / readout */
  formula: string;
  /** Curve description in LTR math notation */
  curveFormula: string;
  /** Vector field F(x, y) */
  field: Field2D;
  /** Base curve gamma */
  curve: Curve2D;
  /** Exact analytical value of int_gamma F . ds */
  exactIntegral: number;
  /** Exact analytical string (LTR) */
  exactIntegralLabel: string;
  /** Exact arc length L(gamma) */
  exactLength: number;
  /** Exact max_{t} ||F(gamma(t))||_2 */
  exactMaxNorm: number;
  /** 2D viewport box (equal aspect 1:1) */
  box: Box2;
  /** Quiver arrow scale multiplier */
  quiverScale: number;
  /** Work graph symmetric or asymmetric vertical range */
  workRange: [number, number];
}

export const TWO_PI = 2 * Math.PI;

export const dot2 = (u: Vec2, v: Vec2): number => u[0] * v[0] + u[1] * v[1];
export const norm2 = (v: Vec2): number => Math.hypot(v[0], v[1]);

/* 5-point Gauss-Legendre nodes and weights on [-1, 1] (exact up to degree 9). */
const GL5_X = [
  -0.906179845938664,
  -0.5384693101056831,
  0,
  0.5384693101056831,
  0.906179845938664,
] as const;

const GL5_W = [
  0.23692688505618908,
  0.47862867049936647,
  0.5688888888888889,
  0.47862867049936647,
  0.23692688505618908,
] as const;

/** Composite 5-point Gauss-Legendre quadrature on [a, b] with `panels` subintervals. */
export function gaussLegendre(f: (t: number) => number, a: number, b: number, panels = 32): number {
  if (a === b) return 0;
  const h = (b - a) / panels;
  const half = h / 2;
  let sum = 0;
  for (let i = 0; i < panels; i++) {
    const mid = a + (i + 0.5) * h;
    let local = 0;
    for (let k = 0; k < 5; k++) {
      local += GL5_W[k] * f(mid + half * GL5_X[k]);
    }
    sum += local * half;
  }
  return sum;
}

/** Integrate f over [lo, hi] splitting at any curve breakpoints strictly inside (lo, hi). */
function integratePiecewise(
  f: (t: number) => number,
  lo: number,
  hi: number,
  breaks: readonly number[],
  panelsPerPiece = 32,
): number {
  if (lo === hi) return 0;
  const sign = hi > lo ? 1 : -1;
  const start = Math.min(lo, hi);
  const end = Math.max(lo, hi);
  const pts: number[] = [start];
  for (const br of breaks) {
    if (br > start + 1e-12 && br < end - 1e-12) pts.push(br);
  }
  pts.push(end);
  let total = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    total += gaussLegendre(f, pts[i], pts[i + 1], panelsPerPiece);
  }
  return sign * total;
}

/** Line integral int_gamma F . ds = int_a^b F(gamma(t)) . gamma'(t) dt. */
export function lineIntegral(field: Field2D, curve: Curve2D, panelsPerPiece = 32): number {
  const integrand = (t: number) => {
    const p = curve.pos(t);
    const v = curve.vel(t);
    return dot2(field(p[0], p[1]), v);
  };
  return integratePiecewise(integrand, curve.a, curve.b, curve.breaks, panelsPerPiece);
}

/** Cumulative work W(t) = int_a^t F(gamma(u)) . gamma'(u) du for t in [a, b]. */
export function cumulativeWork(field: Field2D, curve: Curve2D, t: number, panelsPerPiece = 24): number {
  const clamped = Math.max(curve.a, Math.min(curve.b, t));
  const integrand = (u: number) => {
    const p = curve.pos(u);
    const v = curve.vel(u);
    return dot2(field(p[0], p[1]), v);
  };
  return integratePiecewise(integrand, curve.a, clamped, curve.breaks, panelsPerPiece);
}

/** Arc length L(gamma) = int_a^b ||gamma'(t)||_2 dt. */
export function curveLength(curve: Curve2D, panelsPerPiece = 32): number {
  return integratePiecewise((t) => norm2(curve.vel(t)), curve.a, curve.b, curve.breaks, panelsPerPiece);
}

/** Numerical estimate of max_{t in [a, b]} ||F(gamma(t))||_2 sampled densely on each piece. */
export function maxFieldNorm(field: Field2D, curve: Curve2D, samplesPerPiece = 400): number {
  let maxVal = 0;
  for (let p = 0; p + 1 < curve.breaks.length; p++) {
    const lo = curve.breaks[p];
    const hi = curve.breaks[p + 1];
    for (let i = 0; i <= samplesPerPiece; i++) {
      const t = lo + ((hi - lo) * i) / samplesPerPiece;
      const pt = curve.pos(t);
      const val = norm2(field(pt[0], pt[1]));
      if (val > maxVal) maxVal = val;
    }
  }
  return maxVal;
}

export interface MLBoundResult {
  integral: number;
  absIntegral: number;
  length: number;
  maxNorm: number;
  bound: number;
}

/** Compute the line integral and its ML upper bound L(gamma) * max ||F(gamma(t))||_2. */
export function mlBound(field: Field2D, curve: Curve2D): MLBoundResult {
  const integral = lineIntegral(field, curve);
  const length = curveLength(curve);
  const maxNorm = maxFieldNorm(field, curve);
  return {
    integral,
    absIntegral: Math.abs(integral),
    length,
    maxNorm,
    bound: length * maxNorm,
  };
}

/**
 * Orientation-reversed curve gamma^-(t) = gamma(a + b - t) on [a, b].
 * By the chain rule, (gamma^-)'(t) = -gamma'(a + b - t).
 */
export function reverseCurve(curve: Curve2D): Curve2D {
  const sum = curve.a + curve.b;
  const revBreaks = [...curve.breaks].map((x) => sum - x).reverse();
  return {
    a: curve.a,
    b: curve.b,
    breaks: revBreaks,
    pos: (t) => curve.pos(sum - t),
    vel: (t) => {
      const v = curve.vel(sum - t);
      return [-v[0], -v[1]];
    },
    closed: curve.closed,
  };
}

/**
 * Reparametrize a curve: delta(u) = gamma(phi(u)) for u in [c, d],
 * where phi: [c, d] -> [a, b] is C^1, strictly monotone, with derivative dphi.
 * If phiInv is omitted, interior breakpoints are located via bisection.
 */
export function reparamCurve(
  curve: Curve2D,
  phi: (u: number) => number,
  dphi: (u: number) => number,
  c: number,
  d: number,
): Curve2D {
  const increasing = phi(d) >= phi(c);
  const invert = (target: number): number => {
    let lo = c;
    let hi = d;
    for (let k = 0; k < 60; k++) {
      const mid = 0.5 * (lo + hi);
      const val = phi(mid);
      if ((increasing && val < target) || (!increasing && val > target)) lo = mid;
      else hi = mid;
    }
    return 0.5 * (lo + hi);
  };
  const inner = curve.breaks
    .slice(1, -1)
    .map((br) => invert(br))
    .filter((u) => u > c + 1e-10 && u < d - 1e-10)
    .sort((x, y) => x - y);
  return {
    a: c,
    b: d,
    breaks: [c, ...inner, d],
    pos: (u) => curve.pos(phi(u)),
    vel: (u) => {
      const v = curve.vel(phi(u));
      const s = dphi(u);
      return [v[0] * s, v[1] * s];
    },
    closed: curve.closed,
  };
}

/**
 * Smooth strictly increasing speed warp on [0, 1]:
 *   psi(u)  = (u + 2u^2) / 3
 *   psi'(u) = (1 + 4u) / 3  >= 1/3 > 0 everywhere on [0, 1].
 * Starts at 1/3x speed and finishes at 5/3x speed (5x acceleration),
 * leaving the line integral strictly invariant.
 */
export const warpUnit = (u: number): number => (u + 2 * u * u) / 3;
export const dWarpUnit = (u: number): number => (1 + 4 * u) / 3;

/**
 * Apply optional orientation reversal and optional speed warp to a curve,
 * returning a curve parametrized on normalized u in [0, 1].
 */
export function normalizeCurve(
  base: Curve2D,
  opts: { reversed?: boolean; warped?: boolean } = {},
): Curve2D {
  const oriented = opts.reversed ? reverseCurve(base) : base;
  const span = oriented.b - oriented.a;
  if (opts.warped) {
    return reparamCurve(
      oriented,
      (u) => oriented.a + span * warpUnit(u),
      (u) => span * dWarpUnit(u),
      0,
      1,
    );
  }
  return reparamCurve(
    oriented,
    (u) => oriented.a + span * u,
    () => span,
    0,
    1,
  );
}

export interface WorkSample {
  /** Normalized progress u in [0, 1] */
  u: number;
  /** Accumulated work W(u) */
  w: number;
  /** Instantaneous integrand F(delta(u)) . delta'(u) */
  integrand: number;
  /** Signed tangential component F(delta(u)) . T(u), where T = delta' / ||delta'|| */
  tangential: number;
}

/**
 * Sample the cumulative work curve W(u) on u in [0, 1] for plotting.
 * Uses incremental Gauss-Legendre on each step so the entire curve is computed in O(steps).
 */
export function sampleWorkCurve(
  field: Field2D,
  normCurve: Curve2D,
  steps = 160,
): WorkSample[] {
  const out: WorkSample[] = [];
  let acc = 0;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    if (i > 0) {
      const uPrev = (i - 1) / steps;
      acc += integratePiecewise(
        (s) => {
          const p = normCurve.pos(s);
          const v = normCurve.vel(s);
          return dot2(field(p[0], p[1]), v);
        },
        uPrev,
        u,
        normCurve.breaks,
        4,
      );
    }
    const evalU = i === steps ? Math.max(0, 1 - 1e-9) : u;
    const p = normCurve.pos(evalU);
    const v = normCurve.vel(evalU);
    const f = field(p[0], p[1]);
    const integrand = dot2(f, v);
    const speed = norm2(v);
    const tangential = speed > 1e-12 ? integrand / speed : 0;
    out.push({ u, w: acc, integrand, tangential });
  }
  return out;
}

/* ---------- Built-in presets ---------- */

const unitCircle: Curve2D = {
  a: 0,
  b: TWO_PI,
  breaks: [0, TWO_PI],
  pos: (t) => [Math.cos(t), Math.sin(t)],
  vel: (t) => [-Math.sin(t), Math.cos(t)],
  closed: true,
};

const parabolaCurve: Curve2D = {
  a: 0,
  b: 1,
  breaks: [0, 1],
  pos: (t) => [t, t * t],
  vel: (t) => [1, 2 * t],
  closed: false,
};

const unitSquareCCW: Curve2D = {
  a: 0,
  b: 4,
  breaks: [0, 1, 2, 3, 4],
  pos: (t) => {
    if (t <= 1) return [t, 0];
    if (t <= 2) return [1, t - 1];
    if (t <= 3) return [3 - t, 1];
    return [0, 4 - t];
  },
  vel: (t) => {
    if (t < 1) return [1, 0];
    if (t < 2) return [0, 1];
    if (t < 3) return [-1, 0];
    return [0, -1];
  },
  closed: true,
};

/** Exact arc length of (t, t^2) on [0, 1]: int_0^1 sqrt(1 + 4t^2) dt = sqrt(5)/2 + asinh(2)/4. */
export const PARABOLA_LENGTH = Math.sqrt(5) / 2 + Math.asinh(2) / 4;

export const PRESETS: Record<PresetId, Preset> = {
  rotational: {
    id: 'rotational',
    label: 'סיבובי על מעגל',
    formula: 'F(x, y) = (−y, x)',
    curveFormula: 'γ(t) = (cos t, sin t), t ∈ [0, 2π]',
    field: (x, y) => [-y, x],
    curve: unitCircle,
    exactIntegral: TWO_PI,
    exactIntegralLabel: '2π',
    exactLength: TWO_PI,
    exactMaxNorm: 1,
    box: { xmin: -1.65, xmax: 1.65, ymin: -1.65, ymax: 1.65 },
    quiverScale: 0.24,
    workRange: [-7.2, 7.2],
  },
  radial: {
    id: 'radial',
    label: 'רדיאלי על מעגל',
    formula: 'F(x, y) = (x, y)',
    curveFormula: 'γ(t) = (cos t, sin t), t ∈ [0, 2π]',
    field: (x, y) => [x, y],
    curve: unitCircle,
    exactIntegral: 0,
    exactIntegralLabel: '0',
    exactLength: TWO_PI,
    exactMaxNorm: 1,
    box: { xmin: -1.65, xmax: 1.65, ymin: -1.65, ymax: 1.65 },
    quiverScale: 0.24,
    workRange: [-2, 2],
  },
  parabola: {
    id: 'parabola',
    label: 'פרבולה',
    formula: 'F(x, y) = (x², xy)',
    curveFormula: 'γ(t) = (t, t²), t ∈ [0, 1]',
    field: (x, y) => [x * x, x * y],
    curve: parabolaCurve,
    exactIntegral: 11 / 15,
    exactIntegralLabel: '11/15',
    exactLength: PARABOLA_LENGTH,
    exactMaxNorm: Math.SQRT2,
    box: { xmin: -0.3, xmax: 1.35, ymin: -0.3, ymax: 1.35 },
    quiverScale: 0.22,
    workRange: [-1.1, 1.1],
  },
  square: {
    id: 'square',
    label: 'שפת הריבוע',
    formula: 'F(x, y) = (y, 0)',
    curveFormula: 'γ = ∂[0, 1]² נגד כיוון השעון',
    field: (_x, y) => [y, 0],
    curve: unitSquareCCW,
    exactIntegral: -1,
    exactIntegralLabel: '−1',
    exactLength: 4,
    exactMaxNorm: 1,
    box: { xmin: -0.4, xmax: 1.45, ymin: -0.4, ymax: 1.45 },
    quiverScale: 0.28,
    workRange: [-1.4, 1.4],
  },
};
