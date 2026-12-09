/**
 * MODEL SPECIFICATION — Conservative Vector Fields, Potentials & Path Independence (Lesson 8.4)
 *
 * Mathematical model (pure TypeScript, no DOM):
 *   1. Three canonical 2D vector fields F(x, y) = (P(x, y), Q(x, y)):
 *      - 'conservative': F(x, y) = (2xy, x² + 3y²) on U = ℝ².
 *        Potential φ(x, y) = x²y + y³ ∈ C^∞(ℝ²); ∇φ = F;
 *        crossed-partials residual ∂Q/∂x − ∂P/∂y = 2x − 2x = 0.
 *      - 'rotational':   F(x, y) = (−y, x) on U = ℝ².
 *        Non-conservative; no potential on any open set;
 *        crossed-partials residual ∂Q/∂x − ∂P/∂y = 1 − (−1) = 2 ≠ 0.
 *      - 'angle':        ω(x, y) = (−y / (x² + y²), x / (x² + y²)) on U = ℝ² \ {0}.
 *        Crossed-partials residual ∂Q/∂x − ∂P/∂y = (y² − x²)/(x² + y²)² − (y² − x²)/(x² + y²)² = 0,
 *        yet non-conservative on ℝ² \ {0}: ∮_{C_r} ω · ds = 2π for every circle C_r around (0, 0).
 *        Conservative on the slit plane U_slit = ℝ² \ {(x, 0) : x ≤ 0} with polar potential
 *        θ(x, y) = atan2(y, x) ∈ (−π, π).
 *
 *   2. Paths: quadratic Bézier curves γ(t) = (1 − t)² p + 2t(1 − t) c + t² q, t ∈ [0, 1],
 *      from p to q controlled by midpoint handle c, with derivative
 *      γ'(t) = 2(1 − t)(c − p) + 2t(q − c).
 *      Closed difference loop: γ₁ * γ₂⁻, with ∮_{γ₁ * γ₂⁻} F · ds = ∫_{γ₁} F · ds − ∫_{γ₂} F · ds.
 *
 *   3. Numerical integration: composite 8-point Gauss–Legendre quadrature over [0, 1].
 *      Exact for polynomials up to degree 15 on each subinterval; for a C¹⁶ integrand the composite error is O(h¹⁶) (so exact up to machine precision
 *      for 'conservative' and 'rotational' on any quadratic Bézier, whose integrands have degree ≤ 7),
 *      and accurate to < 1e-10 for 'angle' on paths staying at distance ≥ 0.02 from the origin.
 *      Numerical probes illustrate and check identities; proofs live in the lesson text.
 */

export type Vec2 = readonly [number, number];

export type FieldPresetId = 'conservative' | 'rotational' | 'angle';

export interface FieldPreset {
  id: FieldPresetId;
  /** Short LTR math chip for preset toggle buttons. */
  chip: string;
  /** Hebrew label for accessible UI and readouts. */
  nameHe: string;
  /** LTR formula string. */
  formula: string;
  /** Domain label (LTR math). */
  domain: string;
  /** Potential formula if globally conservative on its domain, else null. */
  potentialFormula: string | null;
  conservative: boolean;
  hasOriginSingularity: boolean;
  evalField: (x: number, y: number) => Vec2;
  potential: ((x: number, y: number) => number) | null;
  dPdy: (x: number, y: number) => number;
  dQdx: (x: number, y: number) => number;
  crossedPartialsResidual: (x: number, y: number) => number;
  defaultP: Vec2;
  defaultQ: Vec2;
  defaultC1: Vec2;
  defaultC2: Vec2;
}

const SINGULAR_EPS = 1e-12;
export const PATH_ORIGIN_TOL = 0.015;

export const FIELD_PRESETS: Record<FieldPresetId, FieldPreset> = {
  conservative: {
    id: 'conservative',
    chip: '(2xy, x² + 3y²)',
    nameHe: 'שדה משמר',
    formula: 'F(x, y) = (2xy, x² + 3y²)',
    domain: 'ℝ²',
    potentialFormula: 'φ(x, y) = x²y + y³',
    conservative: true,
    hasOriginSingularity: false,
    evalField: (x, y) => [2 * x * y, x * x + 3 * y * y],
    potential: (x, y) => x * x * y + y * y * y,
    dPdy: (x, _y) => 2 * x,
    dQdx: (x, _y) => 2 * x,
    crossedPartialsResidual: () => 0,
    defaultP: [-1, -1],
    defaultQ: [1, 1],
    defaultC1: [1.2, -1.2],
    defaultC2: [-1.2, 1.2],
  },
  rotational: {
    id: 'rotational',
    chip: '(−y, x)',
    nameHe: 'שדה סיבובי',
    formula: 'F(x, y) = (−y, x)',
    domain: 'ℝ²',
    potentialFormula: null,
    conservative: false,
    hasOriginSingularity: false,
    evalField: (x, y) => [-y, x],
    potential: null,
    dPdy: () => -1,
    dQdx: () => 1,
    crossedPartialsResidual: () => 2,
    defaultP: [-1, -1],
    defaultQ: [1, 1],
    defaultC1: [1.2, -1.2],
    defaultC2: [-1.2, 1.2],
  },
  angle: {
    id: 'angle',
    chip: 'ω = (−y, x)/(x² + y²)',
    nameHe: 'שדה הזווית',
    formula: 'ω(x, y) = (−y, x) / (x² + y²)',
    domain: 'ℝ² \\ {0}',
    potentialFormula: null,
    conservative: false,
    hasOriginSingularity: true,
    evalField: (x, y) => {
      const r2 = x * x + y * y;
      if (r2 < SINGULAR_EPS) return [NaN, NaN];
      return [-y / r2, x / r2];
    },
    potential: null,
    dPdy: (x, y) => {
      const r2 = x * x + y * y;
      if (r2 < SINGULAR_EPS) return NaN;
      return (y * y - x * x) / (r2 * r2);
    },
    dQdx: (x, y) => {
      const r2 = x * x + y * y;
      if (r2 < SINGULAR_EPS) return NaN;
      return (y * y - x * x) / (r2 * r2);
    },
    crossedPartialsResidual: (x, y) => {
      const r2 = x * x + y * y;
      if (r2 < SINGULAR_EPS) return NaN;
      const dp = (y * y - x * x) / (r2 * r2);
      const dq = (y * y - x * x) / (r2 * r2);
      return dq - dp;
    },
    defaultP: [-1, -1],
    defaultQ: [1, 1],
    defaultC1: [1.2, -1.2],
    defaultC2: [-1.2, 1.2],
  },
};

/** Checks whether (x, y) lies on the branch cut {(x, 0) : x ≤ 0}. */
export function isOnSlitRay(x: number, y: number, tol = 1e-12): boolean {
  return x <= tol && Math.abs(y) <= tol;
}

/**
 * Polar potential θ(x, y) = atan2(y, x) ∈ (−π, π) of the angle field ω on the slit plane
 * U_slit = ℝ² \ {(x, 0) : x ≤ 0}. Returns NaN on the omitted ray {(x, 0) : x ≤ 0}.
 */
export function slitPlanePotential(x: number, y: number): number {
  if (isOnSlitRay(x, y)) return NaN;
  return Math.atan2(y, x);
}

/** Quadratic Bézier point γ(t) = (1 − t)² p + 2t(1 − t) c + t² q, t ∈ [0, 1]. */
export function bezierPoint(p: Vec2, c: Vec2, q: Vec2, t: number): Vec2 {
  const u = 1 - t;
  const u2 = u * u;
  const twoUt = 2 * u * t;
  const t2 = t * t;
  return [u2 * p[0] + twoUt * c[0] + t2 * q[0], u2 * p[1] + twoUt * c[1] + t2 * q[1]];
}

/** Derivative γ'(t) = 2(1 − t)(c − p) + 2t(q − c) of the quadratic Bézier curve. */
export function bezierTangent(p: Vec2, c: Vec2, q: Vec2, t: number): Vec2 {
  const u = 1 - t;
  return [
    2 * u * (c[0] - p[0]) + 2 * t * (q[0] - c[0]),
    2 * u * (c[1] - p[1]) + 2 * t * (q[1] - c[1]),
  ];
}

/** Sample points along the quadratic Bézier curve from t = 0 to t = 1. */
export function sampleBezier(p: Vec2, c: Vec2, q: Vec2, steps = 80): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    pts.push(bezierPoint(p, c, q, i / steps));
  }
  return pts;
}

/**
 * Minimum Euclidean distance from the quadratic Bézier curve γ([0, 1]) to the origin (0, 0),
 * found by dense sampling plus golden-section refinement around the closest sample.
 */
export function bezierMinDistToOrigin(p: Vec2, c: Vec2, q: Vec2, samples = 200): number {
  let bestT = 0;
  let bestD2 = Infinity;
  const dist2 = (t: number) => {
    const [x, y] = bezierPoint(p, c, q, t);
    return x * x + y * y;
  };
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const d2 = dist2(t);
    if (d2 < bestD2) {
      bestD2 = d2;
      bestT = t;
    }
  }
  // Golden-section search on [max(0, bestT - h), min(1, bestT + h)]
  const h = 1 / samples;
  let a = Math.max(0, bestT - h);
  let b = Math.min(1, bestT + h);
  const phi = (Math.sqrt(5) - 1) / 2;
  let x1 = b - phi * (b - a);
  let x2 = a + phi * (b - a);
  let f1 = dist2(x1);
  let f2 = dist2(x2);
  for (let k = 0; k < 28; k++) {
    if (f1 < f2) {
      b = x2;
      x2 = x1;
      f2 = f1;
      x1 = b - phi * (b - a);
      f1 = dist2(x1);
    } else {
      a = x1;
      x1 = x2;
      f1 = f2;
      x2 = a + phi * (b - a);
      f2 = dist2(x2);
    }
  }
  return Math.sqrt(Math.min(bestD2, f1, f2));
}

// 8-point Gauss–Legendre nodes and weights on [−1, 1]
const GL8_X = [
  -0.9602898564975363,
  -0.7966664774136267,
  -0.525532409916329,
  -0.1834346424956498,
  0.1834346424956498,
  0.525532409916329,
  0.7966664774136267,
  0.9602898564975363,
];
const GL8_W = [
  0.1012285362903763,
  0.2223810344533745,
  0.3137066458778873,
  0.362683783378362,
  0.362683783378362,
  0.3137066458778873,
  0.2223810344533745,
  0.1012285362903763,
];

/** Composite 8-point Gauss–Legendre quadrature of f on [a, b] with `n` subintervals. */
export function gaussLegendre(f: (t: number) => number, a: number, b: number, n = 32): number {
  const h = (b - a) / n;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const mid = a + (i + 0.5) * h;
    const half = 0.5 * h;
    for (let k = 0; k < 8; k++) {
      sum += GL8_W[k] * f(mid + half * GL8_X[k]);
    }
  }
  return sum * 0.5 * h;
}

/**
 * Computes ∫_γ F · ds along the quadratic Bézier curve γ(t) from p to q with control point c.
 * For fields with an origin singularity ('angle'), returns NaN if γ comes within PATH_ORIGIN_TOL of (0, 0).
 */
export function lineIntegralBezier(
  presetId: FieldPresetId,
  p: Vec2,
  c: Vec2,
  q: Vec2,
  subintervals = 48,
): number {
  const pr = FIELD_PRESETS[presetId];
  if (pr.hasOriginSingularity && bezierMinDistToOrigin(p, c, q) < PATH_ORIGIN_TOL) {
    return NaN;
  }
  return gaussLegendre(
    (t) => {
      const [x, y] = bezierPoint(p, c, q, t);
      const [dx, dy] = bezierTangent(p, c, q, t);
      const [fx, fy] = pr.evalField(x, y);
      return fx * dx + fy * dy;
    },
    0,
    1,
    subintervals,
  );
}

/**
 * Computes ∮_{C} F · ds counterclockwise around the circle centred at (cx, cy) of radius r > 0.
 * Returns NaN if the field has an origin singularity and the circle passes through (0, 0).
 */
export function lineIntegralCircle(
  presetId: FieldPresetId,
  cx: number,
  cy: number,
  r: number,
  subintervals = 48,
): number {
  const pr = FIELD_PRESETS[presetId];
  if (pr.hasOriginSingularity && Math.abs(Math.hypot(cx, cy) - r) < PATH_ORIGIN_TOL) {
    return NaN;
  }
  return gaussLegendre(
    (t) => {
      const x = cx + r * Math.cos(t);
      const y = cy + r * Math.sin(t);
      const dx = -r * Math.sin(t);
      const dy = r * Math.cos(t);
      const [fx, fy] = pr.evalField(x, y);
      return fx * dx + fy * dy;
    },
    0,
    2 * Math.PI,
    subintervals,
  );
}

export interface TwoPathSummary {
  i1: number;
  i2: number;
  /** Closed-loop integral ∮_{γ₁ * γ₂⁻} F · ds = ∫_{γ₁} F · ds − ∫_{γ₂} F · ds. */
  diff: number;
  hitsOrigin1: boolean;
  hitsOrigin2: boolean;
  /** Exact φ(q) − φ(p) if the preset has a global potential, else null. */
  potentialDiff: number | null;
}

/** Evaluates line integrals along γ₁, γ₂ and the closed difference loop γ₁ * γ₂⁻. */
export function evaluateTwoPaths(
  presetId: FieldPresetId,
  p: Vec2,
  c1: Vec2,
  c2: Vec2,
  q: Vec2,
): TwoPathSummary {
  const pr = FIELD_PRESETS[presetId];
  const hitsOrigin1 = pr.hasOriginSingularity && bezierMinDistToOrigin(p, c1, q) < PATH_ORIGIN_TOL;
  const hitsOrigin2 = pr.hasOriginSingularity && bezierMinDistToOrigin(p, c2, q) < PATH_ORIGIN_TOL;
  const i1 = hitsOrigin1 ? NaN : lineIntegralBezier(presetId, p, c1, q, 64);
  const i2 = hitsOrigin2 ? NaN : lineIntegralBezier(presetId, p, c2, q, 64);
  const diff = Number.isFinite(i1) && Number.isFinite(i2) ? i1 - i2 : NaN;
  const potentialDiff = pr.potential ? pr.potential(q[0], q[1]) - pr.potential(p[0], p[1]) : null;
  return { i1, i2, diff, hitsOrigin1, hitsOrigin2, potentialDiff };
}

/**
 * Checks whether the quadratic Bézier curve crosses the slit ray {(x, 0) : x ≤ 0}.
 * Useful for diagnosing whether the polar potential θ(x, y) = atan2(y, x) applies along γ.
 */
export function bezierCrossesSlitRay(p: Vec2, c: Vec2, q: Vec2, samples = 160): boolean {
  let prev = bezierPoint(p, c, q, 0);
  for (let i = 1; i <= samples; i++) {
    const curr = bezierPoint(p, c, q, i / samples);
    if (isOnSlitRay(curr[0], curr[1], 1e-6)) return true;
    // Detect sign change in y across the segment [prev, curr]
    if ((prev[1] < 0 && curr[1] > 0) || (prev[1] > 0 && curr[1] < 0)) {
      const s = -prev[1] / (curr[1] - prev[1]);
      const xCross = prev[0] + s * (curr[0] - prev[0]);
      if (xCross <= 0) return true;
    }
    prev = curr;
  }
  return false;
}

/** Format a number cleanly with Unicode minus and no −0. */
export function fmtNum(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return '—';
  const clean = Math.abs(x) < 1e-9 ? 0 : x;
  const rounded = Number(clean.toFixed(digits));
  const str = String(Object.is(rounded, -0) ? 0 : rounded);
  return str.replace('-', '−');
}

/** Format a value that is frequently a clean multiple of π (for the angle field readout). */
export function fmtMaybePi(x: number): string {
  if (!Number.isFinite(x)) return '—';
  if (Math.abs(x) < 1e-6) return '0';
  const k = x / Math.PI;
  const nearest = Math.round(k);
  if (nearest !== 0 && Math.abs(k - nearest) < 1e-4) {
    if (nearest === 1) return `π (≈ ${fmtNum(x, 3)})`;
    if (nearest === -1) return `−π (≈ ${fmtNum(x, 3)})`;
    return `${fmtNum(nearest, 0)}π (≈ ${fmtNum(x, 3)})`;
  }
  return fmtNum(x, 3);
}
