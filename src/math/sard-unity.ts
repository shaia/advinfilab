/**
 * Pure mathematics for Lesson 9.7 ("משפט סארד וחלוקת יחידה"):
 *
 * 1. Sard's theorem in 2D: three smooth maps f: ℝ² → ℝ² ('fold', 'cusp', 'quad'),
 *    exact Jacobian J_f, det J_f, critical set C_f, critical values f(C_f),
 *    exact geometric area of the image f(S) of a square S (handling foldovers),
 *    and the thin Sard slab enclosing f(S) around f(a) + Df(a)(ℝ²).
 *
 * 2. Smooth bump functions & Partitions of Unity:
 *    - φ(t) = e^{−1/t} (t > 0), 0 (t ≤ 0) and exact derivatives φ', φ'', P_k(u).
 *    - 1D & nD box bumps ψ_R(x) = ∏ φ(x_i − a_i) φ(b_i − x_i).
 *    - Smooth transition τ(x) = φ(x) / (φ(x) + φ(1 − x)).
 *    - Smooth partition of unity {η_k} on an overlapping open cover of [0, 4].
 *
 * No DOM, no Preact — safe for Vitest and SSR.
 */

export type Vec2 = [number, number];
export type Mat2 = [[number, number], [number, number]];

export type SardPresetId = 'fold' | 'cusp' | 'quad';

export interface SardPreset {
  id: SardPresetId;
  /** Short LTR math chip label */
  chip: string;
  /** Formula string (LTR math) */
  formula: string;
  /** Critical set description (LTR math) */
  critSetFormula: string;
  /** Critical values description (LTR math) */
  critValFormula: string;
  /** Critical anchor point a_crit ∈ C_f */
  critAnchor: Vec2;
  /** Regular anchor point a_reg ∉ C_f */
  regAnchor: Vec2;
  /** Domain plot bounds [min, max] */
  domX: [number, number];
  domY: [number, number];
  /** Image plot bounds [min, max] */
  imgU: [number, number];
  imgV: [number, number];
  /** Map f(x, y) = (u, v) */
  f: (x: number, y: number) => Vec2;
  /** Jacobian matrix J_f(x, y) */
  jacobian: (x: number, y: number) => Mat2;
  /** det J_f(x, y) */
  detJ: (x: number, y: number) => number;
  /** Parametrization of critical set C_f for t ∈ [tMin, tMax] */
  critCurve: (t: number) => Vec2;
  critParamRange: [number, number];
}

export const SARD_PRESETS: Record<SardPresetId, SardPreset> = {
  fold: {
    id: 'fold',
    chip: '(x², y)',
    formula: 'f(x, y) = (x², y)',
    critSetFormula: 'x = 0',
    critValFormula: 'u = 0',
    critAnchor: [0, 0],
    regAnchor: [0.6, 0],
    domX: [-1.1, 1.3],
    domY: [-1.1, 1.1],
    imgU: [-0.25, 1.5],
    imgV: [-1.1, 1.1],
    f: (x, y) => [x * x, y],
    jacobian: (x, _y) => [
      [2 * x, 0],
      [0, 1],
    ],
    detJ: (x, _y) => 2 * x,
    critCurve: (t) => [0, t],
    critParamRange: [-1.1, 1.1],
  },
  cusp: {
    id: 'cusp',
    chip: '(x³ − xy, y)',
    formula: 'f(x, y) = (x³ − xy, y)',
    critSetFormula: 'y = 3x²',
    critValFormula: '4v³ = 27u²',
    critAnchor: [0, 0],
    regAnchor: [0.6, 0],
    domX: [-1.0, 1.1],
    domY: [-0.7, 1.2],
    imgU: [-0.8, 0.8],
    imgV: [-0.7, 1.2],
    f: (x, y) => [x * x * x - x * y, y],
    jacobian: (x, y) => [
      [3 * x * x - y, -x],
      [0, 1],
    ],
    detJ: (x, y) => 3 * x * x - y,
    critCurve: (t) => [t, 3 * t * t],
    critParamRange: [-0.65, 0.65],
  },
  quad: {
    id: 'quad',
    chip: '(x² + y², y)',
    formula: 'f(x, y) = (x² + y², y)',
    critSetFormula: 'x = 0',
    critValFormula: 'u = v²',
    critAnchor: [0, 0.35],
    regAnchor: [0.6, 0.35],
    domX: [-1.0, 1.2],
    domY: [-0.8, 1.1],
    imgU: [-0.2, 1.6],
    imgV: [-0.8, 1.1],
    f: (x, y) => [x * x + y * y, y],
    jacobian: (x, y) => [
      [2 * x, 2 * y],
      [0, 1],
    ],
    detJ: (x, _y) => 2 * x,
    critCurve: (t) => [0, t],
    critParamRange: [-0.8, 1.1],
  },
};

/** Operator norm (largest singular value) of a 2×2 matrix A. */
export function opNorm2(A: Mat2): number {
  const [[a, b], [c, d]] = A;
  const s1 = a * a + b * b + c * c + d * d;
  const det = a * d - b * c;
  const disc = Math.sqrt(Math.max(0, s1 * s1 - 4 * det * det));
  return Math.sqrt(0.5 * (s1 + disc));
}

export interface Rect2D {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

/** Square [x0 − s/2, x0 + s/2] × [y0 − s/2, y0 + s/2] centered at a = (x0, y0). */
export function centeredSquare(a: Vec2, s: number): Rect2D {
  const half = s / 2;
  return { xMin: a[0] - half, xMax: a[0] + half, yMin: a[1] - half, yMax: a[1] + half };
}

/** Square [x0, x0 + s] × [y0, y0 + s] with lower-left corner at (x0, y0). */
export function cornerSquare(x0: number, y0: number, s: number): Rect2D {
  return { xMin: x0, xMax: x0 + s, yMin: y0, yMax: y0 + s };
}

/**
 * Exact range [uMin, uMax] of u(x, v) as x varies over [xMin, xMax] for fixed y = v.
 * Works for all three presets (since v = y in all three).
 */
export function horizontalImageSlice(preset: SardPresetId, xMin: number, xMax: number, v: number): [number, number] {
  if (preset === 'fold') {
    const u1 = xMin * xMin;
    const u2 = xMax * xMax;
    const uMin = xMin <= 0 && 0 <= xMax ? 0 : Math.min(u1, u2);
    const uMax = Math.max(u1, u2);
    return [uMin, uMax];
  }
  if (preset === 'quad') {
    const v2 = v * v;
    const u1 = xMin * xMin + v2;
    const u2 = xMax * xMax + v2;
    const uMin = xMin <= 0 && 0 <= xMax ? v2 : Math.min(u1, u2);
    const uMax = Math.max(u1, u2);
    return [uMin, uMax];
  }
  // cusp: g_v(x) = x^3 - v*x; critical points at x = ±sqrt(v/3) when v > 0
  const candidates: number[] = [xMin, xMax];
  if (v > 0) {
    const r = Math.sqrt(v / 3);
    if (r > xMin && r < xMax) candidates.push(r);
    if (-r > xMin && -r < xMax) candidates.push(-r);
  }
  let uMin = Infinity;
  let uMax = -Infinity;
  for (const x of candidates) {
    const u = x * x * x - x * v;
    if (u < uMin) uMin = u;
    if (u > uMax) uMax = u;
  }
  return [uMin, uMax];
}

/**
 * Exact geometric area of f(R) for an axis-aligned rectangle R = [xMin, xMax] × [yMin, yMax].
 * Uses Cavalieri's principle over v = y ∈ [yMin, yMax]:
 * - Exact closed form for 'fold' and 'quad'.
 * - Composite Simpson integration of exact slice widths for 'cusp' (accurate to < 1e-10).
 */
export function imageAreaOfRect(preset: SardPresetId, R: Rect2D): number {
  const dy = R.yMax - R.yMin;
  if (dy <= 0 || R.xMax <= R.xMin) return 0;

  if (preset === 'fold' || preset === 'quad') {
    const [uMin, uMax] = horizontalImageSlice(preset, R.xMin, R.xMax, 0);
    return (uMax - uMin) * dy;
  }

  // cusp: composite Simpson on slice width w(v) = uMax(v) - uMin(v)
  const N = 64;
  const h = dy / N;
  let sum = 0;
  for (let i = 0; i <= N; i++) {
    const v = R.yMin + i * h;
    const [uMin, uMax] = horizontalImageSlice('cusp', R.xMin, R.xMax, v);
    const coeff = i === 0 || i === N ? 1 : i % 2 === 1 ? 4 : 2;
    sum += coeff * (uMax - uMin);
  }
  return (sum * h) / 3;
}

export interface SlabGeometry {
  /** Image anchor f(a) */
  origin: Vec2;
  /** Unit vector along Df(a)(ℝ²) (tangent to critical value curve) */
  tangent: Vec2;
  /** Unit normal perpendicular to Df(a)(ℝ²) */
  normal: Vec2;
  /** True perpendicular half-width max_{x∈S} |⟨f(x)−f(a), normal⟩| */
  actualHalfWidth: number;
  /** Theoretical Sard bound ε(S)·√2·s where ε(S) = max_{x∈S} ‖Df(x)−Df(a)‖_op */
  sardHalfWidth: number;
  /** Tangential extent [tMin, tMax] of f(S) − f(a) along tangent */
  tMin: number;
  tMax: number;
  /** Exact area of f(S) */
  imageArea: number;
  /** Area of domain square s² */
  domainArea: number;
  /** Ratio area(f(S)) / s² */
  areaRatio: number;
  /** |det J_f(a)| */
  absDetAtAnchor: number;
  /** ε(S) = max_{x∈S} ‖Df(x) − Df(a)‖_op */
  epsOnSquare: number;
}

/**
 * Computes Sard slab geometry and area statistics for square S around anchor a.
 */
export function analyzeSquare(preset: SardPresetId, a: Vec2, s: number, centered = true): SlabGeometry {
  const pr = SARD_PRESETS[preset];
  const R = centered ? centeredSquare(a, s) : cornerSquare(a[0], a[1], s);
  const origin = pr.f(a[0], a[1]);
  const J0 = pr.jacobian(a[0], a[1]);
  const absDetAtAnchor = Math.abs(pr.detJ(a[0], a[1]));

  // Tangent direction along Df(a)(ℝ²): take column of J0 with larger norm (column 2 is always (·, 1) ≠ 0)
  const c1: Vec2 = [J0[0][0], J0[1][0]];
  const c2: Vec2 = [J0[0][1], J0[1][1]];
  const n1 = Math.hypot(c1[0], c1[1]);
  const n2 = Math.hypot(c2[0], c2[1]);
  const rawT = n2 >= n1 ? c2 : c1;
  const lenT = Math.hypot(rawT[0], rawT[1]) || 1;
  const tangent: Vec2 = [rawT[0] / lenT, rawT[1] / lenT];
  const normal: Vec2 = [-tangent[1], tangent[0]];

  // Sample grid on R to find actual perpendicular half-width, tangential span, and ε(S)
  const M = 16;
  let actualHalfWidth = 0;
  let tMin = Infinity;
  let tMax = -Infinity;
  let epsOnSquare = 0;

  for (let i = 0; i <= M; i++) {
    const x = R.xMin + ((R.xMax - R.xMin) * i) / M;
    for (let j = 0; j <= M; j++) {
      const y = R.yMin + ((R.yMax - R.yMin) * j) / M;
      const [u, v] = pr.f(x, y);
      const du = u - origin[0];
      const dv = v - origin[1];
      const perp = Math.abs(du * normal[0] + dv * normal[1]);
      const para = du * tangent[0] + dv * tangent[1];
      if (perp > actualHalfWidth) actualHalfWidth = perp;
      if (para < tMin) tMin = para;
      if (para > tMax) tMax = para;

      const J = pr.jacobian(x, y);
      const diff: Mat2 = [
        [J[0][0] - J0[0][0], J[0][1] - J0[0][1]],
        [J[1][0] - J0[1][0], J[1][1] - J0[1][1]],
      ];
      const dNorm = opNorm2(diff);
      if (dNorm > epsOnSquare) epsOnSquare = dNorm;
    }
  }

  const domainArea = s * s;
  const imageArea = imageAreaOfRect(preset, R);
  const areaRatio = domainArea > 0 ? imageArea / domainArea : 0;
  // For centered square max ‖x − a‖ = (√2/2) s; for corner square max ‖x − a‖ = √2 s
  const radiusFactor = centered ? Math.SQRT2 / 2 : Math.SQRT2;
  const sardHalfWidth = epsOnSquare * radiusFactor * s;

  return {
    origin,
    tangent,
    normal,
    actualHalfWidth,
    sardHalfWidth,
    tMin,
    tMax,
    imageArea,
    domainArea,
    areaRatio,
    absDetAtAnchor,
    epsOnSquare,
  };
}

/**
 * Polygon boundary of f(R) obtained by marching exact horizontal slices
 * (handles foldovers cleanly without self-intersecting bowtie artifacts).
 */
export function imagePolygonOfRect(preset: SardPresetId, R: Rect2D, steps = 40): Vec2[] {
  const leftEdge: Vec2[] = [];
  const rightEdge: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const v = R.yMin + ((R.yMax - R.yMin) * i) / steps;
    const [uMin, uMax] = horizontalImageSlice(preset, R.xMin, R.xMax, v);
    leftEdge.push([uMin, v]);
    rightEdge.push([uMax, v]);
  }
  rightEdge.reverse();
  return [...leftEdge, ...rightEdge];
}

/* ============================================================================
 * PART 2: SMOOTH BUMP FUNCTIONS & PARTITIONS OF UNITY
 * ============================================================================ */

/** Standard C^∞ transition building block: φ(t) = e^{−1/t} for t > 0, 0 for t ≤ 0. */
export function phi(t: number): number {
  if (t <= 0) return 0;
  return Math.exp(-1 / t);
}

/** First derivative φ'(t) = t^{−2} e^{−1/t} for t > 0, 0 for t ≤ 0. */
export function phiDeriv1(t: number): number {
  if (t <= 0) return 0;
  const u = 1 / t;
  return u * u * Math.exp(-u);
}

/** Second derivative φ''(t) = (t^{−4} − 2t^{−3}) e^{−1/t} for t > 0, 0 for t ≤ 0. */
export function phiDeriv2(t: number): number {
  if (t <= 0) return 0;
  const u = 1 / t;
  const u2 = u * u;
  return (u2 * u2 - 2 * u2 * u) * Math.exp(-u);
}

/**
 * Exact polynomial coefficients [c_0, c_1, ..., c_{2k}] of P_k(u) such that
 * φ^{(k)}(t) = P_k(1/t) e^{−1/t} for t > 0.
 * Recurrence: P_0(u) = 1, P_{k+1}(u) = u² (P_k(u) − P_k'(u)).
 */
export function phiPolyCoeffs(k: number): number[] {
  if (k <= 0) return [1];
  let coeffs = [1];
  for (let step = 0; step < k; step++) {
    const next = new Array<number>(coeffs.length + 2).fill(0);
    // u² P_k(u)
    for (let i = 0; i < coeffs.length; i++) {
      next[i + 2] += coeffs[i];
    }
    // −u² P_k'(u)
    for (let i = 1; i < coeffs.length; i++) {
      next[i + 1] -= i * coeffs[i];
    }
    coeffs = next;
  }
  return coeffs;
}

/** Evaluates φ^{(k)}(t) for any integer k ≥ 0 using P_k(1/t) e^{−1/t}. */
export function phiDerivK(k: number, t: number): number {
  if (t <= 0) return 0;
  const u = 1 / t;
  const coeffs = phiPolyCoeffs(k);
  let poly = 0;
  for (let i = coeffs.length - 1; i >= 0; i--) {
    poly = poly * u + coeffs[i];
  }
  return poly * Math.exp(-u);
}

/** Non-smooth piecewise polynomial comparison: max(0, 1 − x²), has corners at x = ±1. */
export function cornerBump(x: number): number {
  const v = 1 - x * x;
  return v > 0 ? v : 0;
}

/** 1D smooth box bump ψ_{(a,b)}(x) = φ(x − a) φ(b − x), positive iff x ∈ (a, b). */
export function boxBump1D(x: number, a: number, b: number): number {
  if (x <= a || x >= b) return 0;
  return phi(x - a) * phi(b - x);
}

/** nD smooth box bump ψ_R(x) = ∏_{i=1}^n φ(x_i − a_i) φ(b_i − x_i), positive iff x ∈ ∏ (a_i, b_i). */
export function boxBumpND(x: readonly number[], lo: readonly number[], hi: readonly number[]): number {
  let prod = 1;
  for (let i = 0; i < x.length; i++) {
    const f = boxBump1D(x[i], lo[i], hi[i]);
    if (f === 0) return 0;
    prod *= f;
  }
  return prod;
}

/** Smooth transition cutoff τ(x) = φ(x) / (φ(x) + φ(1 − x)): 0 for x ≤ 0, 1 for x ≥ 1. */
export function smoothCutoff(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const a = phi(x);
  const b = phi(1 - x);
  return a / (a + b);
}

export interface CoverInterval {
  id: number;
  a: number;
  b: number;
  /** Display label */
  label: string;
}

/**
 * Four overlapping open intervals covering [0, 4] with generous overlap so that
 * both raw bumps (sum ≠ 1) and the normalized partition of unity (sum ≡ 1) are vivid.
 */
export const POU_INTERVALS: readonly CoverInterval[] = [
  { id: 1, a: -0.6, b: 1.8, label: 'I₁ = (−0.6, 1.8)' },
  { id: 2, a: 0.3, b: 2.7, label: 'I₂ = (0.3, 2.7)' },
  { id: 3, a: 1.3, b: 3.7, label: 'I₃ = (1.3, 3.7)' },
  { id: 4, a: 2.2, b: 4.6, label: 'I₄ = (2.2, 4.6)' },
];

/** Scale factor making raw bumps ~1.13 at their peaks and their sum vary in [0.9, 1.72]. */
const RAW_BUMP_SCALE = 6;

/** Raw smooth bump ψ_k(x) supported on I_k (scaled by constant 6 for readability). */
export function rawCoverBump(kIndex: number, x: number): number {
  const iv = POU_INTERVALS[kIndex];
  if (!iv) return 0;
  return RAW_BUMP_SCALE * boxBump1D(x, iv.a, iv.b);
}

/** Sum s(x) = ∑_{k=1}^4 ψ_k(x) > 0 on (−0.6, 4.6), and in particular on [0, 4]. */
export function rawCoverSum(x: number): number {
  let s = 0;
  for (let k = 0; k < POU_INTERVALS.length; k++) {
    s += rawCoverBump(k, x);
  }
  return s;
}

/** Partition of unity functions η_k(x) = ψ_k(x) / s(x) for k = 0..3. */
export function partitionOfUnityValues(x: number): number[] {
  const raws = POU_INTERVALS.map((_, k) => rawCoverBump(k, x));
  const total = raws.reduce((acc, v) => acc + v, 0);
  if (total <= 0) return raws.map(() => 0);
  return raws.map((v) => v / total);
}

/** Clean decimal formatter using proper Unicode minus sign '−'. */
export function fmtNum(v: number, digits = 3): string {
  if (!Number.isFinite(v)) return '∞';
  const clean = Math.abs(v) < 10 ** -(digits + 2) ? 0 : Number(v.toFixed(digits));
  const str = String(clean);
  return str.startsWith('-') ? `−${str.slice(1)}` : str;
}
