/**
 * MODEL SPECIFICATION
 *
 * System:        five scalar functions f: [a, b] → ℝ for Lesson 8.1 (functions of bounded variation):
 *                  sin    f(x) = sin(x)            on [0, 2π]   piecewise monotone, exact V = 4
 *                  cubic  f(x) = x³ − 3x           on [−2, 2]   piecewise monotone, exact V = 12
 *                  sqrt   f(x) = √x                on [0, 1]    monotone (not Lipschitz), exact V = 1
 *                  xsin   f(x) = x sin(π/(2x))     on [0, 1]    continuous, NOT BV (V = ∞; harmonic peaks at 1/(2k+1))
 *                  x2sin  f(x) = x² sin(1/x)       on [0, 1]    Lipschitz (|f'| ≤ 3 ⇒ V ≤ 3), exact V ≈ 1.04155
 *                where xsin(0) = 0 and x2sin(0) = 0.
 * Variation:     for any partition P: a = x₀ < x₁ < … < xₙ = b,
 *                  V(f, P) = Σ_{i=1}^n |f(x_i) − f(x_{i−1})|,
 *                  V_a^b(f) = sup_P V(f, P).
 *                Refining P never decreases V(f, P) (triangle inequality); total variation is additive on subintervals:
 *                  V_a^b(f) = V_a^c(f) + V_c^b(f)  for a ≤ c ≤ b.
 * Jordan:        for f ∈ BV[a, b], the cumulative variation g(x) = V_a^x(f) and h(x) = g(x) − f(x) are both
 *                non-decreasing on [a, b] and satisfy f(x) = g(x) − h(x).
 *                Closed-form g(x) is evaluated analytically for sin, cubic, and sqrt.
 *                For x2sin, f'(x) = 2x sin(1/x) − cos(1/x) vanishes exactly at x_k = 1/u_k where u_k ∈ (kπ, (k+½)π)
 *                solves 2 sin(u) − u cos(u) = 0 (k = 1, 2, …); f is strictly monotone between consecutive x_k, so summing
 *                |f(x_k) − f(x_{k+1})| over K = 2000 critical points plus the asymptotic tail (2/π)·x_K gives V_0^x(f)
 *                accurate to < 1e-4 (and exact additivity on [x_K, 1]).
 *                For xsin, V_0^x(f) = ∞ for every x > 0 (and 0 at x = 0). On the peak partition
 *                P_m = {0, 1/(2m−1), …, 1/3, 1}, f(1/(2k+1)) = (−1)^k/(2k+1), giving
 *                  V(f, P_m) = 1 + 2 Σ_{k=1}^{m-1} 1/(2k+1) → ∞.
 * Rate:         for f ∈ C² and a uniform partition P_n, V_a^b(f) − V(f, P_n) = O(h²), h = (b − a)/n: each interior
 *                extremum missed by a node costs ≈ |f''| (h/2)². For sin with n ≡ 2 (mod 4) the loss is exactly
 *                4(1 − cos(π/n)) ≈ 2π²/n². Only a node set containing every turning point gives V(f, P) = V exactly.
 * Ignored:       IEEE 754 rounding (relative ~1e-15); for x2sin, oscillations below x_K ≈ 1.59e-4 are replaced by their
 *                asymptotic variation (2/π)x. Numerical probes gather evidence; proofs live in the lesson.
 * Valid when:    x ∈ [a, b], integer n ≥ 1, partitions strictly increasing from a to b.
 *
 * Drives the live figure of Lesson 8.1 (BoundedVariation).
 */

import { fmtNum } from './contraction';

export { fmtNum };

export type PresetId = 'sin' | 'cubic' | 'sqrt' | 'xsin' | 'x2sin';

export interface Preset {
  id: PresetId;
  /** full LTR formula */
  formula: string;
  /** concise LTR chip label */
  chip: string;
  /** domain [a, b] */
  a: number;
  b: number;
  /** LTR domain display text */
  domainText: string;
  /** y plot range for f(x) */
  yRange: [number, number];
  /** y plot range for Jordan curves g(x), h(x) */
  jordanRange: [number, number];
  /** whether f ∈ BV[a, b] */
  isBV: boolean;
  /** exact analytical total variation V_a^b(f), Infinity if not BV, or high-precision numeric value for x2sin */
  exactVariation: number;
  /** analytical upper bound when exact closed form is not elementary (e.g. Lipschitz bound 3 for x2sin) */
  analyticalBound: number | null;
  /** true when exactVariation is closed-form exact (4, 12, 1, ∞) vs numerical approximation (x2sin) */
  exactClosedForm: boolean;
  /** function evaluation f(x) */
  f: (x: number) => number;
  /** cumulative variation g(x) = V_a^x(f) (Infinity for xsin when x > 0) */
  g: (x: number) => number;
  /** second Jordan component h(x) = g(x) - f(x) (Infinity for xsin when x > 0) */
  h: (x: number) => number;
  /** notable extremum x-coordinates in (a, b) for optional visual reference */
  extrema: number[];
}

export const TWO_PI = 2 * Math.PI;
const HALF_PI = Math.PI / 2;
const THREE_HALF_PI = (3 * Math.PI) / 2;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/* ---- Exact piecewise-monotone cumulative variations ---- */

function gSin(x: number): number {
  const t = clamp(x, 0, TWO_PI);
  if (t <= HALF_PI) return Math.sin(t);
  if (t <= THREE_HALF_PI) return 2 - Math.sin(t);
  return 4 + Math.sin(t);
}

function fCubic(x: number): number {
  return x * x * x - 3 * x;
}

function gCubic(x: number): number {
  const t = clamp(x, -2, 2);
  const y = fCubic(t);
  if (t <= -1) return y + 2; // increases from -2 to 2
  if (t <= 1) return 4 + (2 - y); // decreases from 2 to -2
  return 8 + (y + 2); // increases from -2 to 2
}

function fSqrt(x: number): number {
  return Math.sqrt(Math.max(0, x));
}

function fXSin(x: number): number {
  if (x <= 0) return 0;
  return x * Math.sin(HALF_PI / x);
}

function fX2Sin(x: number): number {
  if (x <= 0) return 0;
  return x * x * Math.sin(1 / x);
}

/* ---- High-precision critical-point table for x² sin(1/x) ---- */

interface X2SinTable {
  /** critical points in ascending order: x_K < x_{K-1} < ... < x_1 < 1 */
  xs: number[];
  /** f(xs[i]) */
  fs: number[];
  /** cumulative variation V_0^{xs[i]} */
  cumV: number[];
  /** total variation V_0^1 */
  totalV: number;
  /** smallest resolved critical point x_K */
  xMin: number;
  /** asymptotic tail V_0^{xMin} ≈ (2/π) xMin */
  tailV: number;
}

let cachedX2Sin: X2SinTable | null = null;

function buildX2SinTable(K = 2000): X2SinTable {
  // f'(x) = 2x sin(1/x) - cos(1/x) = 0 <=> g(u) = 2 sin(u) - u cos(u) = 0 for u = 1/x >= 1.
  // For each integer k >= 1, g(kπ) = -kπ(-1)^k and g((k+0.5)π) = 2(-1)^k have opposite signs,
  // giving a unique critical point u_k ∈ (kπ, (k+0.5)π). No critical point exists in [1, π].
  const gprime = (u: number) => 2 * Math.sin(u) - u * Math.cos(u);
  const descX: number[] = [];
  for (let k = 1; k <= K; k++) {
    let lo = k * Math.PI;
    let hi = (k + 0.5) * Math.PI;
    const flo = gprime(lo);
    for (let it = 0; it < 52; it++) {
      const mid = 0.5 * (lo + hi);
      if ((gprime(mid) >= 0) === (flo >= 0)) lo = mid;
      else hi = mid;
    }
    descX.push(1 / (0.5 * (lo + hi)));
  }
  // Reverse to ascending order: x_K < ... < x_1
  const xs = descX.reverse();
  const fs = xs.map(fX2Sin);
  const xMin = xs[0];
  // Asymptotic total variation on [0, xMin]: ∫_0^{xMin} |cos(1/t)| dt = (2/π) xMin + O(xMin²)
  const tailV = (2 / Math.PI) * xMin;
  const cumV = new Array<number>(xs.length);
  cumV[0] = tailV;
  for (let i = 1; i < xs.length; i++) {
    cumV[i] = cumV[i - 1] + Math.abs(fs[i] - fs[i - 1]);
  }
  const f1 = fX2Sin(1);
  const totalV = cumV[xs.length - 1] + Math.abs(f1 - fs[xs.length - 1]);
  return { xs, fs, cumV, totalV, xMin, tailV };
}

function getX2SinTable(): X2SinTable {
  if (!cachedX2Sin) cachedX2Sin = buildX2SinTable(2000);
  return cachedX2Sin;
}

function gX2Sin(x: number): number {
  const t = clamp(x, 0, 1);
  if (t === 0) return 0;
  const tbl = getX2SinTable();
  if (t <= tbl.xMin) {
    return (2 / Math.PI) * t;
  }
  if (t >= 1) return tbl.totalV;
  // Binary search largest index i with tbl.xs[i] <= t
  let lo = 0;
  let hi = tbl.xs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (tbl.xs[mid] <= t) lo = mid;
    else hi = mid - 1;
  }
  return tbl.cumV[lo] + Math.abs(fX2Sin(t) - tbl.fs[lo]);
}

/** High-precision numerical total variation of x² sin(1/x) on [0, 1] (analytical Lipschitz bound is 3). */
export const X2SIN_VARIATION = getX2SinTable().totalV;

export const PRESETS: Record<PresetId, Preset> = {
  sin: {
    id: 'sin',
    formula: 'f(x) = sin x',
    chip: 'sin x',
    a: 0,
    b: TWO_PI,
    domainText: '[0, 2π]',
    yRange: [-1.3, 1.3],
    jordanRange: [-1.4, 4.4],
    isBV: true,
    exactVariation: 4,
    analyticalBound: null,
    exactClosedForm: true,
    f: Math.sin,
    g: gSin,
    h: (x) => gSin(x) - Math.sin(clamp(x, 0, TWO_PI)),
    extrema: [HALF_PI, THREE_HALF_PI],
  },
  cubic: {
    id: 'cubic',
    formula: 'f(x) = x³ − 3x',
    chip: 'x³ − 3x',
    a: -2,
    b: 2,
    domainText: '[−2, 2]',
    yRange: [-2.5, 2.5],
    jordanRange: [-2.5, 13],
    isBV: true,
    exactVariation: 12,
    analyticalBound: null,
    exactClosedForm: true,
    f: fCubic,
    g: gCubic,
    h: (x) => gCubic(x) - fCubic(clamp(x, -2, 2)),
    extrema: [-1, 1],
  },
  sqrt: {
    id: 'sqrt',
    formula: 'f(x) = √x',
    chip: '√x',
    a: 0,
    b: 1,
    domainText: '[0, 1]',
    yRange: [-0.15, 1.2],
    jordanRange: [-0.15, 1.2],
    isBV: true,
    exactVariation: 1,
    analyticalBound: null,
    exactClosedForm: true,
    f: fSqrt,
    g: (x) => fSqrt(clamp(x, 0, 1)),
    h: () => 0,
    extrema: [],
  },
  xsin: {
    id: 'xsin',
    formula: 'f(x) = x sin(π / (2x))',
    chip: 'x sin(π/2x)',
    a: 0,
    b: 1,
    domainText: '[0, 1]',
    yRange: [-1.15, 1.15],
    jordanRange: [-1.2, 6.5],
    isBV: false,
    exactVariation: Infinity,
    analyticalBound: null,
    exactClosedForm: true,
    f: fXSin,
    g: (x) => (x <= 0 ? 0 : Infinity),
    h: (x) => (x <= 0 ? 0 : Infinity),
    extrema: [1 / 9, 1 / 7, 1 / 5, 1 / 3, 1],
  },
  x2sin: {
    id: 'x2sin',
    formula: 'f(x) = x² sin(1/x)',
    chip: 'x² sin(1/x)',
    a: 0,
    b: 1,
    domainText: '[0, 1]',
    yRange: [-0.25, 1.0],
    jordanRange: [-0.25, 1.25],
    isBV: true,
    exactVariation: X2SIN_VARIATION,
    analyticalBound: 3,
    exactClosedForm: false,
    f: fX2Sin,
    g: gX2Sin,
    h: (x) => gX2Sin(x) - fX2Sin(clamp(x, 0, 1)),
    extrema: [],
  },
};

/** Uniform partition of [a, b] into n equal subintervals (n + 1 points). */
export function uniformPartition(a: number, b: number, n: number): number[] {
  const k = Math.max(1, Math.round(n));
  const pts = new Array<number>(k + 1);
  for (let i = 0; i <= k; i++) {
    pts[i] = i === k ? b : a + ((b - a) * i) / k;
  }
  return pts;
}

/**
 * Peak partition of [0, 1] for f(x) = x sin(π/(2x)):
 * P_m = {0, 1/(2m−1), 1/(2m−3), …, 1/3, 1} (m + 1 points, m subintervals).
 * Satisfies P_m ⊂ P_{m+1} and V(f, P_m) = 1 + 2 Σ_{k=1}^{m-1} 1/(2k+1) → ∞.
 */
export function peakPartitionXSin(m: number): number[] {
  const k = Math.max(1, Math.round(m));
  const pts = new Array<number>(k + 1);
  pts[0] = 0;
  for (let j = 1; j <= k; j++) {
    const idx = k - j; // runs from k-1 down to 0
    pts[j] = 1 / (2 * idx + 1);
  }
  return pts;
}

/** Exact closed-form value of V(x sin(π/(2x)), P_m) on peakPartitionXSin(m). */
export function peakPartitionXSinExact(m: number): number {
  const k = Math.max(1, Math.round(m));
  let s = 1;
  for (let j = 1; j < k; j++) {
    s += 2 / (2 * j + 1);
  }
  return s;
}

/** Sorted union of two partitions (refinement), deduplicating points within tol. */
export function mergePartitions(p: readonly number[], q: readonly number[], tol = 1e-12): number[] {
  const all = [...p, ...q].sort((u, v) => u - v);
  const out: number[] = [];
  for (const x of all) {
    if (out.length === 0 || x - out[out.length - 1] > tol) out.push(x);
  }
  return out;
}

/** Partition variation sum V(f, P) = Σ_{i=1}^n |f(x_i) − f(x_{i−1})|. */
export function variationSum(f: (x: number) => number, partition: readonly number[]): number {
  if (partition.length < 2) return 0;
  let total = 0;
  let prev = f(partition[0]);
  for (let i = 1; i < partition.length; i++) {
    const cur = f(partition[i]);
    total += Math.abs(cur - prev);
    prev = cur;
  }
  return total;
}

/** Discrete cumulative variation g_P and second Jordan component h_P = g_P − f along a partition P. */
export function partitionCumulative(
  f: (x: number) => number,
  partition: readonly number[],
): { xs: number[]; fs: number[]; gs: number[]; hs: number[] } {
  const m = partition.length;
  const xs = new Array<number>(m);
  const fs = new Array<number>(m);
  const gs = new Array<number>(m);
  const hs = new Array<number>(m);
  let acc = 0;
  for (let i = 0; i < m; i++) {
    const x = partition[i];
    const y = f(x);
    if (i > 0) acc += Math.abs(y - fs[i - 1]);
    xs[i] = x;
    fs[i] = y;
    gs[i] = acc;
    hs[i] = acc - y;
  }
  return { xs, fs, gs, hs };
}

/** Exact Jordan decomposition pair at x ∈ [a, b]: f(x) = g(x) − h(x) with g(x) = V_a^x(f). */
export function jordanPair(id: PresetId, x: number): { f: number; g: number; h: number } {
  const pr = PRESETS[id];
  const t = clamp(x, pr.a, pr.b);
  const fv = pr.f(t);
  const gv = pr.g(t);
  const hv = pr.h(t);
  return { f: fv, g: gv, h: hv };
}

/** Total variation V_c^d(f) on a subinterval [c, d] ⊆ [a, b] (for BV presets). */
export function subintervalVariation(id: PresetId, c: number, d: number): number {
  const pr = PRESETS[id];
  if (d <= c) return 0;
  if (!pr.isBV) {
    // x sin(π/(2x)) has infinite variation on [0, d] for any d > 0, and finite variation on [c, d] for c > 0
    if (c <= 0) return Infinity;
    // Numerical approximation via fine uniform grid on [c, d]
    return variationSum(pr.f, uniformPartition(c, d, 4000));
  }
  return pr.g(d) - pr.g(c);
}

/** Cosine example from Jordan decomposition (Q-8.1-jordan-cos): f(x) = cos(x) on [0, 2π]. */
export function jordanCos(x: number): { f: number; g: number; h: number } {
  const t = clamp(x, 0, TWO_PI);
  const f = Math.cos(t);
  const g = t <= Math.PI ? 1 - f : 3 + f;
  return { f, g, h: g - f };
}
