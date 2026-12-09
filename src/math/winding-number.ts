/**
 * MODEL SPECIFICATION — Winding Number of Closed Plane Curves (Lesson 8.6)
 *
 * Mathematical model (pure TypeScript, no DOM):
 *   1. Definition (הגדרה 8.6.1): For a closed piecewise-smooth plane curve γ: [a, b] → ℝ²
 *      and a point p = (p₁, p₂) ∉ γ([a, b]), the winding number is
 *        Ind(γ, p) = (1 / 2π) ∫_γ ω_p · ds
 *                  = (1 / 2π) ∫_a^b (-(y(t) - p₂) x'(t) + (x(t) - p₁) y'(t)) / ((x(t) - p₁)² + (y(t) - p₂)²) dt,
 *      where ω_p(x, y) = (-(y - p₂), x - p₁) / ((x - p₁)² + (y - p₂)²) is the shifted angle field.
 *
 *   2. Five canonical closed plane curve presets:
 *      - 'circle':       γ(t) = (cos t, sin t), t ∈ [0, 2π]. L = 2π.
 *                        Regions: Ind = +1 inside (‖p‖ < 1), Ind = 0 outside (‖p‖ > 1).
 *      - 'circle-twice': γ(t) = (cos t, sin t), t ∈ [0, 4π]. L = 4π.
 *                        Regions: Ind = +2 inside (‖p‖ < 1), Ind = 0 outside (‖p‖ > 1).
 *      - 'figure-eight': γ(t) = (sin 2t, sin t), t ∈ [0, 2π]. Self-intersections at (0, 0).
 *                        Upper lobe (y > 0) traversed CCW → Ind = +1 (e.g. at (0, 0.5));
 *                        Lower lobe (y < 0) traversed CW  → Ind = −1 (e.g. at (0, −0.5));
 *                        Unbounded exterior → Ind = 0 (e.g. at (3, 0)).
 *      - 'cw-ellipse':   γ(t) = (3 cos t, −2 sin t), t ∈ [0, 2π]. Traversed clockwise.
 *                        Interior (x²/9 + y²/4 < 1, e.g. (0, 1)) → Ind = −1 (integral = −2π);
 *                        Exterior → Ind = 0.
 *      - 'double-loop':  Inner-loop limaçon γ(t) = (0.8 + 1.6 cos t)(cos t, sin t), t ∈ [0, 2π].
 *                        Traversed CCW on both outer and inner loops:
 *                        Inner loop (e.g. (0.4, 0)) → Ind = +2;
 *                        Crescent between loops (e.g. (1.6, 0), (0, 1)) → Ind = +1;
 *                        Unbounded exterior (e.g. (3, 0)) → Ind = 0.
 *
 *   3. Numerical methods & accuracy:
 *      - Distance minDistToCurve(preset, p): dense sampling followed by golden-section refinement
 *        around the closest sample(s). Points within ON_CURVE_TOL = 1e-4 of γ([a, b]) yield NaN.
 *      - Line integrals: composite 8-point Gauss–Legendre quadrature (adaptive subinterval count
 *        increased when p is close to γ) for windingIntegral, angleRay swept angle, curveLength,
 *        and comboAngleIntegral. For a C¹⁶ integrand the composite rule's error is O(h¹⁶) in the subinterval width
 *        h; for ω_p with p near γ the integrand's nearby complex poles delay that asymptotic rate (hence the
 *        automatic refinement above).
 *      - Fast region classification for canvas shading: exact discrete angle sum along a dense
 *        closed polyline sample (polylineWinding), verified against quadrature in tests.
 *      - Numerical probes provide evidence and visualization; all proofs live in Lesson 8.6.
 */

export type Vec2 = readonly [number, number];

export type WindingPresetId = 'circle' | 'circle-twice' | 'figure-eight' | 'cw-ellipse' | 'double-loop';

export interface WorldBox {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
}

export interface WindingPreset {
  id: WindingPresetId;
  /** Short chip label for UI toggles (Hebrew + minimal math). */
  chip: string;
  /** Hebrew display name. */
  nameHe: string;
  /** LTR parametric formula string. */
  formula: string;
  tMin: number;
  tMax: number;
  eval: (t: number) => Vec2;
  deriv: (t: number) => Vec2;
  /** Recommended viewport box for crisp rendering. */
  box: WorldBox;
  /** Default probe point p (off the curve). */
  defaultP: Vec2;
  /** Parameter locations (fractions of [tMin, tMax]) for orientation chevrons. */
  chevronFracs: readonly number[];
  /** Representative interior points with their known integer winding numbers (for region badges). */
  regionBadges: readonly { pos: Vec2; ind: number }[];
}

export const ON_CURVE_TOL = 1e-4;

export const CURVE_PRESETS: Record<WindingPresetId, WindingPreset> = {
  circle: {
    id: 'circle',
    chip: 'מעגל יחידה',
    nameHe: 'מעגל היחידה נגד כיוון השעון',
    formula: 'γ(t) = (cos t, sin t),  t ∈ [0, 2π]',
    tMin: 0,
    tMax: 2 * Math.PI,
    eval: (t) => [Math.cos(t), Math.sin(t)],
    deriv: (t) => [-Math.sin(t), Math.cos(t)],
    box: { xmin: -2.4, xmax: 2.4, ymin: -2.4, ymax: 2.4 },
    defaultP: [0, 0],
    chevronFracs: [0.125, 0.375, 0.625, 0.875],
    regionBadges: [
      { pos: [0, 0], ind: 1 },
      { pos: [1.7, 1.5], ind: 0 },
    ],
  },
  'circle-twice': {
    id: 'circle-twice',
    chip: 'מעגל פעמיים',
    nameHe: 'מעגל היחידה פעמיים',
    formula: 'γ(t) = (cos t, sin t),  t ∈ [0, 4π]',
    tMin: 0,
    tMax: 4 * Math.PI,
    eval: (t) => [Math.cos(t), Math.sin(t)],
    deriv: (t) => [-Math.sin(t), Math.cos(t)],
    box: { xmin: -2.4, xmax: 2.4, ymin: -2.4, ymax: 2.4 },
    defaultP: [0, 0],
    chevronFracs: [0.06, 0.18, 0.31, 0.43],
    regionBadges: [
      { pos: [0, 0], ind: 2 },
      { pos: [1.7, 1.5], ind: 0 },
    ],
  },
  'figure-eight': {
    id: 'figure-eight',
    chip: 'שמונה',
    nameHe: 'מסילת השמונה',
    formula: 'γ(t) = (sin 2t, sin t),  t ∈ [0, 2π]',
    tMin: 0,
    tMax: 2 * Math.PI,
    eval: (t) => [Math.sin(2 * t), Math.sin(t)],
    deriv: (t) => [2 * Math.cos(2 * t), Math.cos(t)],
    box: { xmin: -2.2, xmax: 2.2, ymin: -2.2, ymax: 2.2 },
    defaultP: [0, 0.5],
    chevronFracs: [0.14, 0.36, 0.64, 0.86],
    regionBadges: [
      { pos: [0, 0.55], ind: 1 },
      { pos: [0, -0.55], ind: -1 },
      { pos: [1.55, 1.4], ind: 0 },
    ],
  },
  'cw-ellipse': {
    id: 'cw-ellipse',
    chip: 'אליפסה (עם השעון)',
    nameHe: 'אליפסה עם כיוון השעון',
    formula: 'γ(t) = (3 cos t, −2 sin t),  t ∈ [0, 2π]',
    tMin: 0,
    tMax: 2 * Math.PI,
    eval: (t) => [3 * Math.cos(t), -2 * Math.sin(t)],
    deriv: (t) => [-3 * Math.sin(t), -2 * Math.cos(t)],
    box: { xmin: -4.0, xmax: 4.0, ymin: -3.2, ymax: 3.2 },
    defaultP: [0, 1],
    chevronFracs: [0.125, 0.375, 0.625, 0.875],
    regionBadges: [
      { pos: [0, 0], ind: -1 },
      { pos: [3.1, 2.3], ind: 0 },
    ],
  },
  'double-loop': {
    id: 'double-loop',
    chip: 'לולאה כפולה',
    nameHe: 'לימסון עם לולאה פנימית',
    formula: 'γ(t) = (0.8 + 1.6 cos t)(cos t, sin t),  t ∈ [0, 2π]',
    tMin: 0,
    tMax: 2 * Math.PI,
    eval: (t) => {
      const r = 0.8 + 1.6 * Math.cos(t);
      return [r * Math.cos(t), r * Math.sin(t)];
    },
    deriv: (t) => {
      const r = 0.8 + 1.6 * Math.cos(t);
      const dr = -1.6 * Math.sin(t);
      return [dr * Math.cos(t) - r * Math.sin(t), dr * Math.sin(t) + r * Math.cos(t)];
    },
    box: { xmin: -1.4, xmax: 3.2, ymin: -2.3, ymax: 2.3 },
    defaultP: [0.4, 0],
    chevronFracs: [0.12, 0.28, 0.5, 0.72, 0.88],
    regionBadges: [
      { pos: [0.4, 0], ind: 2 },
      { pos: [1.6, 0], ind: 1 },
      { pos: [-0.8, 1.5], ind: 0 },
    ],
  },
};

export interface ParametricCurve {
  tMin: number;
  tMax: number;
  eval: (t: number) => Vec2;
  deriv: (t: number) => Vec2;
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
export function gaussLegendre(f: (t: number) => number, a: number, b: number, n = 64): number {
  if (Math.abs(b - a) < 1e-15) return 0;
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

/** Resolve either a preset ID or a custom parametric curve object. */
function resolveCurve(curveOrId: WindingPresetId | ParametricCurve): ParametricCurve {
  return typeof curveOrId === 'string' ? CURVE_PRESETS[curveOrId] : curveOrId;
}

/**
 * Shifted angle field ω_p(x, y) = (-(y - p₂), x - p₁) / ((x - p₁)² + (y - p₂)²).
 * Returns [NaN, NaN] if (x, y) is essentially at p.
 */
export function shiftedAngleField(x: number, y: number, p: Vec2): Vec2 {
  const rx = x - p[0];
  const ry = y - p[1];
  const r2 = rx * rx + ry * ry;
  if (r2 < 1e-18) return [NaN, NaN];
  return [-ry / r2, rx / r2];
}

/**
 * Minimum Euclidean distance from point p to the image γ([tMin, tMax]).
 * Uses dense sampling + golden-section refinement around local minima.
 */
export function minDistToCurve(curveOrId: WindingPresetId | ParametricCurve, p: Vec2, samples = 360): number {
  const c = resolveCurve(curveOrId);
  const dt = (c.tMax - c.tMin) / samples;
  const dist2 = (t: number) => {
    const [x, y] = c.eval(t);
    const dx = x - p[0];
    const dy = y - p[1];
    return dx * dx + dy * dy;
  };

  const vals = new Float64Array(samples + 1);
  let bestIdx = 0;
  let bestD2 = Infinity;
  for (let i = 0; i <= samples; i++) {
    const v = dist2(c.tMin + i * dt);
    vals[i] = v;
    if (v < bestD2) {
      bestD2 = v;
      bestIdx = i;
    }
  }

  // Refine around best sample and any discrete local minima within 4x of bestD2
  const candidates: number[] = [bestIdx];
  for (let i = 1; i < samples; i++) {
    if (vals[i] <= vals[i - 1] && vals[i] <= vals[i + 1] && vals[i] <= bestD2 * 4 + 1e-6 && i !== bestIdx) {
      candidates.push(i);
    }
  }

  const phi = (Math.sqrt(5) - 1) / 2;
  let minD2 = bestD2;
  for (const idx of candidates) {
    let a = Math.max(c.tMin, c.tMin + (idx - 1) * dt);
    let b = Math.min(c.tMax, c.tMin + (idx + 1) * dt);
    let x1 = b - phi * (b - a);
    let x2 = a + phi * (b - a);
    let f1 = dist2(x1);
    let f2 = dist2(x2);
    for (let k = 0; k < 32; k++) {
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
    const localMin = Math.min(f1, f2);
    if (localMin < minD2) minD2 = localMin;
  }

  return Math.sqrt(Math.max(0, minD2));
}

/** Arc length L(γ) = ∫_{tMin}^{tMax} ‖γ'(t)‖₂ dt. */
export function curveLength(curveOrId: WindingPresetId | ParametricCurve, subintervals = 96): number {
  const c = resolveCurve(curveOrId);
  return gaussLegendre(
    (t) => {
      const [dx, dy] = c.deriv(t);
      return Math.hypot(dx, dy);
    },
    c.tMin,
    c.tMax,
    subintervals,
  );
}

/**
 * Computes the continuous winding integral:
 *   (1 / 2π) ∫_γ ω_p · ds.
 * Returns NaN if p lies within ON_CURVE_TOL (1e-4) of the curve.
 */
export function windingIntegral(
  curveOrId: WindingPresetId | ParametricCurve,
  p: Vec2,
  subintervals?: number,
): number {
  const c = resolveCurve(curveOrId);
  const d = minDistToCurve(c, p);
  if (!Number.isFinite(d) || d < ON_CURVE_TOL) return NaN;

  // Increase quadrature resolution automatically when p is close to the curve
  const autoN = d < 0.05 ? 320 : d < 0.2 ? 160 : 80;
  const n = subintervals ?? autoN;

  const raw = gaussLegendre(
    (t) => {
      const [x, y] = c.eval(t);
      const [dx, dy] = c.deriv(t);
      const rx = x - p[0];
      const ry = y - p[1];
      const r2 = rx * rx + ry * ry;
      return (-ry * dx + rx * dy) / r2;
    },
    c.tMin,
    c.tMax,
    n,
  );
  return raw / (2 * Math.PI);
}

/**
 * Returns the exact rounded integer winding number Ind(γ, p) ∈ ℤ,
 * or NaN if p is within ON_CURVE_TOL (1e-4) of the curve.
 */
export function windingNumber(curveOrId: WindingPresetId | ParametricCurve, p: Vec2): number {
  const val = windingIntegral(curveOrId, p);
  if (!Number.isFinite(val)) return NaN;
  const rounded = Math.round(val);
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** ML bound on |Ind(γ, p)|: L(γ) / (2π d), where d = dist(p, γ([a, b])). */
export function mlBound(curveOrId: WindingPresetId | ParametricCurve, p: Vec2): number {
  const d = minDistToCurve(curveOrId, p);
  if (!Number.isFinite(d) || d < ON_CURVE_TOL) return Infinity;
  return curveLength(curveOrId) / (2 * Math.PI * d);
}

export interface RayAngleInfo {
  /** Point γ(t) on the curve. */
  point: Vec2;
  /** Ray vector v(t) = γ(t) − p. */
  vec: Vec2;
  /** Euclidean length ‖γ(t) − p‖₂. */
  dist: number;
  /** Principal polar angle atan2(y(t) − p₂, x(t) − p₁) ∈ (−π, π]. */
  angle: number;
  /** Initial angle atan2(y(a) − p₂, x(a) − p₁). */
  startAngle: number;
  /** Continuous swept angle Δθ(t) = ∫_a^t ω_p(γ(u)) · γ'(u) du in radians (NaN if p on curve). */
  sweptAngle: number;
}

/**
 * Evaluates the rotating ray γ(t) − p at parameter t ∈ [tMin, tMax],
 * together with the continuous accumulated angle swept from tMin to t.
 */
export function angleRay(curveOrId: WindingPresetId | ParametricCurve, p: Vec2, t: number): RayAngleInfo {
  const c = resolveCurve(curveOrId);
  const clampedT = Math.min(c.tMax, Math.max(c.tMin, t));
  const pt = c.eval(clampedT);
  const vec: Vec2 = [pt[0] - p[0], pt[1] - p[1]];
  const dist = Math.hypot(vec[0], vec[1]);
  const angle = Math.atan2(vec[1], vec[0]);

  const startPt = c.eval(c.tMin);
  const startAngle = Math.atan2(startPt[1] - p[1], startPt[0] - p[0]);

  const dMin = minDistToCurve(c, p);
  if (!Number.isFinite(dMin) || dMin < ON_CURVE_TOL) {
    return { point: pt, vec, dist, angle, startAngle, sweptAngle: NaN };
  }

  const frac = (clampedT - c.tMin) / (c.tMax - c.tMin);
  const n = Math.max(16, Math.ceil((dMin < 0.08 ? 240 : 96) * Math.max(frac, 0.05)));
  const sweptAngle = gaussLegendre(
    (u) => {
      const [x, y] = c.eval(u);
      const [dx, dy] = c.deriv(u);
      const rx = x - p[0];
      const ry = y - p[1];
      return (-ry * dx + rx * dy) / (rx * rx + ry * ry);
    },
    c.tMin,
    clampedT,
    n,
  );

  return { point: pt, vec, dist, angle, startAngle, sweptAngle };
}

export interface AngleFieldTerm {
  coeff: number;
  p: Vec2;
}

/**
 * Computes ∫_γ (∑ c_k ω_{p_k}) · ds for a linear combination of shifted angle fields.
 * Returns NaN if any singular point p_k lies within ON_CURVE_TOL of the curve.
 */
export function comboAngleIntegral(
  curveOrId: WindingPresetId | ParametricCurve,
  terms: readonly AngleFieldTerm[],
): number {
  let total = 0;
  for (const term of terms) {
    const w = windingIntegral(curveOrId, term.p);
    if (!Number.isFinite(w)) return NaN;
    total += term.coeff * 2 * Math.PI * w;
  }
  return total;
}

/** Sample closed curve polyline points uniformly in parameter t ∈ [tMin, tMax]. */
export function sampleCurve(curveOrId: WindingPresetId | ParametricCurve, steps = 240): Vec2[] {
  const c = resolveCurve(curveOrId);
  const pts: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    pts.push(c.eval(c.tMin + ((c.tMax - c.tMin) * i) / steps));
  }
  return pts;
}

/**
 * Fast exact discrete winding number of a closed polyline around (px, py) by summing
 * signed angles atan2(cross, dot) along segments. Used for fast canvas region shading.
 * Returns NaN if (px, py) lies within `tol` of any polyline vertex/segment.
 */
export function polylineWinding(pts: readonly Vec2[], px: number, py: number, tol = 1e-3): number {
  let totalAngle = 0;
  const n = pts.length;
  if (n < 2) return 0;
  for (let i = 0; i < n - 1; i++) {
    const ax = pts[i][0] - px;
    const ay = pts[i][1] - py;
    const bx = pts[i + 1][0] - px;
    const by = pts[i + 1][1] - py;
    const la2 = ax * ax + ay * ay;
    const lb2 = bx * bx + by * by;
    if (la2 < tol * tol || lb2 < tol * tol) return NaN;
    // Distance from origin to segment a->b
    const sx = bx - ax;
    const sy = by - ay;
    const s2 = sx * sx + sy * sy;
    if (s2 > 1e-18) {
      const proj = Math.max(0, Math.min(1, -(ax * sx + ay * sy) / s2));
      const cx = ax + proj * sx;
      const cy = ay + proj * sy;
      if (cx * cx + cy * cy < tol * tol) return NaN;
    }
    const cross = ax * by - ay * bx;
    const dot = ax * bx + ay * by;
    totalAngle += Math.atan2(cross, dot);
  }
  const rounded = Math.round(totalAngle / (2 * Math.PI));
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** Format a number cleanly with Unicode minus and no −0. */
export function fmtNum(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return '—';
  const clean = Math.abs(x) < 1e-9 ? 0 : x;
  const rounded = Number(clean.toFixed(digits));
  const str = String(Object.is(rounded, -0) ? 0 : rounded);
  return str.replace('-', '−');
}

/** Format an integer winding number with explicit sign clarity (Unicode minus). */
export function fmtInt(n: number): string {
  if (!Number.isFinite(n)) return 'לא מוגדר';
  const r = Math.round(n);
  if (r === 0) return '0';
  return String(r).replace('-', '−');
}

/** Format 2π · k cleanly for readout. */
export function fmtTwoPiMultiple(k: number): string {
  if (!Number.isFinite(k)) return 'לא מוגדר';
  const r = Math.round(k);
  if (r === 0) return '0';
  const twoK = 2 * r;
  return `${String(twoK).replace('-', '−')}π (≈ ${fmtNum(twoK * Math.PI, 3)})`;
}
