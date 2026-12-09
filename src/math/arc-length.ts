/**
 * MODEL SPECIFICATION
 *
 * System:        five planar curves γ: [a, b] → ℝ² illustrating rectifiability, inscribed polygon lengths,
 *                norm dependence (ℓ₂ vs ℓ₁), smoothness vs C¹, and arc-length parametrization (lesson 8.2):
 *                  circle   γ(t) = (cos t, sin t)               t ∈ [0, 2π]   L₂ = 2π, L₁ = 8, smooth (‖γ'‖₂ = 1)
 *                  cycloid  γ(t) = (t − sin t, 1 − cos t)       t ∈ [0, 2π]   L₂ = 8, L₁ = 2π + 4, C¹ (γ'(0)=γ'(2π)=0)
 *                  cusp     γ(t) = (t², t³)                     t ∈ [−1, 1]   L₂ = (2/27)(13√13 − 8), L₁ = 4, C¹ (γ'(0)=0)
 *                  graph    γ(x) = (x, x^{3/2})                 x ∈ [0, 4]    L₂ = (8/27)(10√10 − 1), L₁ = 12, smooth
 *                  nonrect  γ(t) = (t, t sin(π / (2t)))         t ∈ [0, 1]    L₂ = ∞, L₁ = ∞, continuous, non-rectifiable
 * Polygon sum:   for any partition P: a = t₀ < t₁ < … < t_m = b,
 *                  ℓ_p(γ, P) = Σ_{i=1}^m ‖γ(t_i) − γ(t_{i−1})‖_p,  p ∈ {1, 2}.
 *                Refining P never decreases ℓ_p(γ, P) by the triangle inequality; sup_P ℓ_p(γ, P) = L_p(γ).
 * Arc-length:    for rectifiable presets, closed-form s(t) = ∫_a^t ‖γ'(u)‖₂ du and exact inverse t(s) give
 *                γ̃(s) = γ(t(s)) on [0, L₂(γ)] with unit speed ‖γ̃'(s)‖₂ = 1 wherever γ'(t(s)) ≠ 0.
 * Rate:         for a C² regular curve and a uniform partition of mesh h, L₂(γ) − ℓ₂(γ, P) = O(h²) (chord vs arc:
 *                each piece loses ≈ κ² ‖γ'‖³ h³ / 24). On the circle with n pieces the loss is exactly
 *                2π − 2n sin(π/n) ≈ π³/(3n²). Presets with γ' = 0 or a non-C² endpoint (cycloid, cusp, graph) converge more
 *                slowly or irregularly, so no rate is claimed for them.
 * Ignored:       IEEE 754 rounding (relative ~1e-15). For `nonrect`, any finite partition produces a finite
 *                polygon length that underestimates L = ∞; divergence is proved via the extrema partition
 *                t_k = 1/(2k+1) and the harmonic series, not by finite sampling alone.
 * Valid when:    partition points lie in [tMin, tMax] in nondecreasing order, N ≥ 1, and s ∈ [0, L₂(γ)].
 *
 * Drives the live figure of lesson 8.2 (ArcLength).
 */

import { fmtNum } from './contraction';

export { fmtNum };

export type Vec2 = [number, number];
export type NormKind = 'l2' | 'l1';
export type PresetId = 'circle' | 'cycloid' | 'cusp' | 'graph' | 'nonrect';

export interface Box2 {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
}

export interface CurvePreset {
  id: PresetId;
  /** Hebrew label for controls and accessibility */
  labelHe: string;
  /** concise LTR formula */
  formula: string;
  /** domain bounds [a, b] */
  tMin: number;
  tMax: number;
  /** whether L(γ) < ∞ */
  rectifiable: boolean;
  /** whether γ ∈ C¹([a, b]) */
  c1: boolean;
  /** whether γ ∈ C¹ and γ'(t) ≠ 0 on the entire closed interval [a, b] */
  smooth: boolean;
  /** exact Euclidean arc length L₂(γ) (Infinity if non-rectifiable) */
  exactLengthL2: number;
  /** exact ℓ₁ arc length L₁(γ) = V(x) + V(y) (Infinity if non-rectifiable) */
  exactLengthL1: number;
  /** closed-form LTR string for L₂(γ) */
  exactLabelL2: string;
  /** closed-form LTR string for L₁(γ) */
  exactLabelL1: string;
  /** viewport bounding box for plotting */
  box: Box2;
  /** evaluate γ(t) */
  evalCurve: (t: number) => Vec2;
  /** evaluate γ'(t), or null where not differentiable (e.g. nonrect at t = 0) */
  evalDeriv: (t: number) => Vec2 | null;
  /** exact arc-length function s(t) = ∫_a^t ‖γ'(u)‖₂ du for rectifiable presets */
  arcLengthAt?: (t: number) => number;
  /** exact inverse t(s) on [0, L₂(γ)] for rectifiable presets */
  paramFromArcLength?: (s: number) => number;
}

export const TWO_PI = 2 * Math.PI;
const CUSP_HALF_L = (13 * Math.sqrt(13) - 8) / 27;
export const CUSP_EXACT_L2 = 2 * CUSP_HALF_L;
export const GRAPH_EXACT_L2 = (8 / 27) * (10 * Math.sqrt(10) - 1);

export const PRESET_IDS: readonly PresetId[] = ['circle', 'cycloid', 'cusp', 'graph', 'nonrect'];

export const PRESETS: Record<PresetId, CurvePreset> = {
  circle: {
    id: 'circle',
    labelHe: 'מעגל היחידה',
    formula: 'γ(t) = (cos t, sin t),  t ∈ [0, 2π]',
    tMin: 0,
    tMax: TWO_PI,
    rectifiable: true,
    c1: true,
    smooth: true,
    exactLengthL2: TWO_PI,
    exactLengthL1: 8,
    exactLabelL2: '2π',
    exactLabelL1: '8',
    box: { xmin: -1.45, xmax: 1.45, ymin: -1.45, ymax: 1.45 },
    evalCurve: (t) => [Math.cos(t), Math.sin(t)],
    evalDeriv: (t) => [-Math.sin(t), Math.cos(t)],
    arcLengthAt: (t) => t,
    paramFromArcLength: (s) => Math.min(TWO_PI, Math.max(0, s)),
  },
  cycloid: {
    id: 'cycloid',
    labelHe: 'ציקלואידה',
    formula: 'γ(t) = (t − sin t, 1 − cos t),  t ∈ [0, 2π]',
    tMin: 0,
    tMax: TWO_PI,
    rectifiable: true,
    c1: true,
    smooth: false,
    exactLengthL2: 8,
    exactLengthL1: TWO_PI + 4,
    exactLabelL2: '8',
    exactLabelL1: '2π + 4',
    box: { xmin: -0.4, xmax: 6.7, ymin: -0.5, ymax: 2.6 },
    evalCurve: (t) => [t - Math.sin(t), 1 - Math.cos(t)],
    evalDeriv: (t) => [1 - Math.cos(t), Math.sin(t)],
    arcLengthAt: (t) => 4 * (1 - Math.cos(t / 2)),
    paramFromArcLength: (s) => {
      const clamped = Math.min(8, Math.max(0, s));
      const arg = Math.min(1, Math.max(-1, 1 - clamped / 4));
      return 2 * Math.acos(arg);
    },
  },
  cusp: {
    id: 'cusp',
    labelHe: 'חוד',
    formula: 'γ(t) = (t², t³),  t ∈ [−1, 1]',
    tMin: -1,
    tMax: 1,
    rectifiable: true,
    c1: true,
    smooth: false,
    exactLengthL2: CUSP_EXACT_L2,
    exactLengthL1: 4,
    exactLabelL2: '(2/27)(13√13 − 8)',
    exactLabelL1: '4',
    box: { xmin: -0.25, xmax: 1.3, ymin: -1.25, ymax: 1.25 },
    evalCurve: (t) => [t * t, t * t * t],
    evalDeriv: (t) => [2 * t, 3 * t * t],
    arcLengthAt: (t) => {
      const u32 = Math.pow(4 + 9 * t * t, 1.5);
      if (t <= 0) return (13 * Math.sqrt(13) - u32) / 27;
      return CUSP_HALF_L + (u32 - 8) / 27;
    },
    paramFromArcLength: (s) => {
      const clamped = Math.min(CUSP_EXACT_L2, Math.max(0, s));
      if (clamped <= CUSP_HALF_L) {
        const u32 = Math.max(8, 13 * Math.sqrt(13) - 27 * clamped);
        const u = Math.pow(u32, 2 / 3);
        return -Math.sqrt(Math.max(0, u - 4)) / 3;
      }
      const u32 = Math.max(8, 8 + 27 * (clamped - CUSP_HALF_L));
      const u = Math.pow(u32, 2 / 3);
      return Math.sqrt(Math.max(0, u - 4)) / 3;
    },
  },
  graph: {
    id: 'graph',
    labelHe: 'גרף x^(3/2)',
    formula: 'γ(x) = (x, x^{3/2}),  x ∈ [0, 4]',
    tMin: 0,
    tMax: 4,
    rectifiable: true,
    c1: true,
    smooth: true,
    exactLengthL2: GRAPH_EXACT_L2,
    exactLengthL1: 12,
    exactLabelL2: '(8/27)(10√10 − 1)',
    exactLabelL1: '12',
    box: { xmin: -0.5, xmax: 4.6, ymin: -0.7, ymax: 8.8 },
    evalCurve: (x) => {
      const xc = Math.max(0, x);
      return [xc, Math.pow(xc, 1.5)];
    },
    evalDeriv: (x) => {
      const xc = Math.max(0, x);
      return [1, 1.5 * Math.sqrt(xc)];
    },
    arcLengthAt: (x) => {
      const xc = Math.max(0, x);
      return (8 / 27) * (Math.pow(1 + 2.25 * xc, 1.5) - 1);
    },
    paramFromArcLength: (s) => {
      const clamped = Math.min(GRAPH_EXACT_L2, Math.max(0, s));
      const base = 1 + (27 / 8) * clamped;
      return (4 / 9) * (Math.pow(base, 2 / 3) - 1);
    },
  },
  nonrect: {
    id: 'nonrect',
    labelHe: 'לא ברת-מדידה',
    formula: 'γ(t) = (t, t sin(π / 2t)),  t ∈ [0, 1]',
    tMin: 0,
    tMax: 1,
    rectifiable: false,
    c1: false,
    smooth: false,
    exactLengthL2: Infinity,
    exactLengthL1: Infinity,
    exactLabelL2: '∞',
    exactLabelL1: '∞',
    box: { xmin: -0.1, xmax: 1.12, ymin: -1.15, ymax: 1.15 },
    evalCurve: (t) => (t <= 0 ? [0, 0] : [t, t * Math.sin(Math.PI / (2 * t))]),
    evalDeriv: (t) => {
      if (t <= 0) return null;
      const arg = Math.PI / (2 * t);
      return [1, Math.sin(arg) - arg * Math.cos(arg)];
    },
  },
};

/** Euclidean (l2) or taxicab (l1) distance between two planar points. */
export function segmentLength(p: Vec2, q: Vec2, norm: NormKind = 'l2'): number {
  const dx = Math.abs(q[0] - p[0]);
  const dy = Math.abs(q[1] - p[1]);
  return norm === 'l1' ? dx + dy : Math.hypot(dx, dy);
}

/** Speed ‖γ'(t)‖₂ at parameter t, or NaN if γ is not differentiable at t. */
export function speed(preset: CurvePreset, t: number): number {
  const d = preset.evalDeriv(t);
  if (!d) return Number.NaN;
  return Math.hypot(d[0], d[1]);
}

/** Uniform partition of [a, b] into n subintervals (n + 1 points). */
export function uniformPartition(a: number, b: number, n: number): number[] {
  const m = Math.max(1, Math.floor(n));
  const out: number[] = new Array(m + 1);
  for (let i = 0; i <= m; i++) out[i] = a + ((b - a) * i) / m;
  return out;
}

/**
 * Extrema partition of [0, 1] for γ(t) = (t, t sin(π / (2t))):
 *   0 < 1/(2K+1) < 1/(2K−1) < … < 1/3 < 1.
 * At t_j = 1/(2j+1), sin(π/(2 t_j)) = (−1)^j, so vertical jumps sum to Σ 2/(2j+1) → ∞.
 */
export function nonrectExtremaPartition(kMax: number): number[] {
  const k = Math.max(1, Math.floor(kMax));
  const pts: number[] = [0];
  for (let j = k; j >= 0; j--) pts.push(1 / (2 * j + 1));
  return pts;
}

/** Vertices of the inscribed polygon for a given partition. */
export function inscribedPolygon(preset: CurvePreset, partition: readonly number[]): Vec2[] {
  return partition.map((t) => preset.evalCurve(t));
}

/** Total length Σ ‖γ(t_i) − γ(t_{i−1})‖_p of the inscribed polygon on `partition`. */
export function polygonLength(preset: CurvePreset, partition: readonly number[], norm: NormKind = 'l2'): number {
  if (partition.length < 2) return 0;
  let total = 0;
  let prev = preset.evalCurve(partition[0]);
  for (let i = 1; i < partition.length; i++) {
    const cur = preset.evalCurve(partition[i]);
    total += segmentLength(prev, cur, norm);
    prev = cur;
  }
  return total;
}

/** Inscribed polygon length on a uniform n-segment partition of [tMin, tMax]. */
export function uniformPolygonLength(preset: CurvePreset, n: number, norm: NormKind = 'l2'): number {
  return polygonLength(preset, uniformPartition(preset.tMin, preset.tMax, n), norm);
}

/** Merge two sorted partitions into their common refinement (deduplicating within tol). */
export function refinePartition(p: readonly number[], q: readonly number[], tol = 1e-14): number[] {
  const merged = [...p, ...q].sort((a, b) => a - b);
  const out: number[] = [];
  for (const x of merged) {
    if (out.length === 0 || x - out[out.length - 1] > tol) out.push(x);
  }
  return out;
}

export interface CurveSample {
  t: number;
  s: number | null;
  point: Vec2;
  speed: number;
}

/** Sample `count` points (count ≥ 2) uniformly in the original parameter t ∈ [tMin, tMax]. */
export function sampleByUniformT(preset: CurvePreset, count: number): CurveSample[] {
  const m = Math.max(2, Math.floor(count));
  const out: CurveSample[] = [];
  for (let i = 0; i < m; i++) {
    const t = preset.tMin + ((preset.tMax - preset.tMin) * i) / (m - 1);
    out.push({
      t,
      s: preset.arcLengthAt ? preset.arcLengthAt(t) : null,
      point: preset.evalCurve(t),
      speed: speed(preset, t),
    });
  }
  return out;
}

/**
 * Sample `count` points (count ≥ 2) spaced equally by Euclidean arc length s ∈ [0, L₂(γ)].
 * Returns an empty array for non-rectifiable curves (L₂ = ∞), where arc-length parametrization does not exist.
 */
export function sampleByArcLength(preset: CurvePreset, count: number): CurveSample[] {
  if (!preset.rectifiable || !preset.paramFromArcLength || !Number.isFinite(preset.exactLengthL2)) {
    return [];
  }
  const m = Math.max(2, Math.floor(count));
  const L = preset.exactLengthL2;
  const out: CurveSample[] = [];
  for (let i = 0; i < m; i++) {
    const s = (L * i) / (m - 1);
    const t = preset.paramFromArcLength(s);
    out.push({
      t,
      s,
      point: preset.evalCurve(t),
      speed: speed(preset, t),
    });
  }
  return out;
}

/** Evaluate the arc-length reparametrization γ̃(s) = γ(t(s)) for a rectifiable preset. */
export function reparamByArcLength(preset: CurvePreset, s: number): Vec2 {
  if (!preset.rectifiable || !preset.paramFromArcLength) {
    throw new Error(`reparamByArcLength: preset "${preset.id}" is not rectifiable`);
  }
  return preset.evalCurve(preset.paramFromArcLength(s));
}

/**
 * Dense plotting polyline for the underlying curve. For `nonrect`, uses denser sampling near t = 0
 * (via quadratic spacing u² in [0, 1]) so the rapid oscillations near the origin render faithfully.
 */
export function sampleCurveForPlot(preset: CurvePreset, steps = 320): Vec2[] {
  const m = Math.max(16, Math.floor(steps));
  const out: Vec2[] = new Array(m + 1);
  if (preset.id === 'nonrect') {
    for (let i = 0; i <= m; i++) {
      const u = i / m;
      const t = u * u;
      out[i] = preset.evalCurve(t);
    }
    return out;
  }
  for (let i = 0; i <= m; i++) {
    const t = preset.tMin + ((preset.tMax - preset.tMin) * i) / m;
    out[i] = preset.evalCurve(t);
  }
  return out;
}
