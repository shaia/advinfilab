/**
 * MODEL SPECIFICATION
 *
 * System:        four bounded scalar functions f: Q → ℝ on the unit square Q = [0, 1]² for Lesson 9.1
 *                (boxes, partitions, and Darboux sums):
 *                  xy         f(x, y) = xy                 monotone in each coordinate; ∫_Q f = 1/4
 *                  bowl       f(x, y) = (x − 1/2)² + y     non-monotone in x (minimum at interior x = 1/2); ∫_Q f = 7/12
 *                  spike      f(1/2, 1/2) = 1, 0 else      isolated point spike; shared by 4 closed subboxes when nx, ny even; ∫_Q f = 0
 *                  dirichlet  f = χ_{ℚ²}                   1 on ℚ², 0 elsewhere; L(f, P) = 0, U(f, P) = 1 for every P; NOT integrable
 * Box & Volume:  a closed box Q = [a₁, b₁] × … × [aₙ, bₙ] ⊆ ℝⁿ has n-dimensional volume
 *                  v(Q) = ∏_{i=1}^n (bᵢ − aᵢ).
 *                A partition P = (P₁, …, Pₙ) divides Q into ∏ kᵢ closed subboxes S = I₁ × … × Iₙ whose
 *                volumes sum exactly to v(Q).
 * Darboux Sums:  for a bounded function f: Q → ℝ and partition P of Q,
 *                  m_S(f) = inf_{x ∈ S} f(x),   M_S(f) = sup_{x ∈ S} f(x),
 *                  L(f, P) = Σ_S m_S(f) v(S),   U(f, P) = Σ_S M_S(f) v(S).
 *                Exact analytical subbox extrema m_S, M_S are computed in closed form for all four presets
 *                (no grid sampling approximation).
 * Refinement:    P' refines P (P_i ⊆ P'_i for each coordinate i) implies
 *                  L(f, P) ≤ L(f, P') ≤ U(f, P') ≤ U(f, P).
 *                Any two partitions P₁, P₂ admit a common refinement P₁ ∪ P₂ (coordinatewise union), yielding
 *                  L(f, P₁) ≤ L(f, P₁ ∪ P₂) ≤ U(f, P₁ ∪ P₂) ≤ U(f, P₂).
 * Exact Rates:   for xy on the uniform n × n partition Pₙ of [0, 1]²,
 *                  L(xy, Pₙ) = (n − 1)² / (4n²),  U(xy, Pₙ) = (n + 1)² / (4n²),  U − L = 1/n.
 *                For spike on P_{nx, ny} of [0, 1]²:
 *                  L = 0,  U = c / (nx · ny)  where c = (nx even ? 2 : 1) · (ny even ? 2 : 1) ∈ {1, 2, 4}.
 * Ignored:       IEEE 754 rounding (~1e-15); coordinate matching for refinement/spike boundary membership
 *                uses tolerance 1e-12 so exact fractions like 5/10 match 0.5 reliably.
 * Valid when:    x₀ ≤ x₁, y₀ ≤ y₁, strictly increasing partition coordinate arrays with ≥ 2 points.
 *
 * Drives the live figure of Lesson 9.1 (DarbouxBox).
 */

import { fmtNum } from './contraction';

export { fmtNum };

export type PresetId = 'xy' | 'bowl' | 'spike' | 'dirichlet';

export interface Box2D {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export type BoxND = readonly (readonly [number, number])[];

export interface Partition2D {
  xs: readonly number[];
  ys: readonly number[];
}

export interface SubboxExtrema {
  min: number;
  max: number;
  /** Representative point in S where M_S is attained (null for dirichlet where sup is attained densely). */
  maxAt: [number, number] | null;
  /** Representative point in S where m_S is attained (null for dirichlet). */
  minAt: [number, number] | null;
  /** True when the spike point (1/2, 1/2) belongs to this closed subbox. */
  containsSpike: boolean;
}

export interface SubboxResult {
  i: number;
  j: number;
  box: Box2D;
  area: number;
  min: number;
  max: number;
  osc: number;
  maxAt: [number, number] | null;
  minAt: [number, number] | null;
  containsSpike: boolean;
}

export interface DarbouxResult {
  subboxes: SubboxResult[];
  lower: number;
  upper: number;
  gap: number;
  totalArea: number;
  count: number;
  /** Number of closed subboxes containing (1/2, 1/2) (meaningful for spike). */
  spikeCount: number;
}

export interface Preset {
  id: PresetId;
  /** Full LTR formula */
  formula: string;
  /** Concise LTR chip label (parsed by scripted()) */
  chip: string;
  /** Domain box Q = [0, 1]² */
  box: Box2D;
  /** Global inf and sup on Q */
  valueRange: [number, number];
  /** Whether f is Riemann integrable on Q */
  integrable: boolean;
  /** Exact lower integral */
  lowerIntegral: number;
  /** Exact upper integral */
  upperIntegral: number;
  /** Pointwise evaluation (for dirichlet returns 0 as visual placeholder; extrema are exact) */
  f: (x: number, y: number) => number;
  /** Exact analytical inf and sup on any closed subbox S ⊆ Q */
  extremaOn: (b: Box2D) => SubboxExtrema;
}

export const UNIT_BOX: Box2D = { x0: 0, x1: 1, y0: 0, y1: 1 };

const BOUNDARY_TOL = 1e-12;

export function boxArea(b: Box2D): number {
  return Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0);
}

/** Exact n-dimensional volume v(Q) = ∏ (b_i − a_i) of a closed box Q ⊆ ℝⁿ. */
export function boxVolumeND(box: BoxND): number {
  if (box.length === 0) return 0;
  let vol = 1;
  for (const [a, b] of box) {
    if (b < a) return 0;
    vol *= b - a;
  }
  return vol;
}

/** Exact subbox count ∏ (|P_i| − 1) for an n-dimensional partition P = (P₁, …, Pₙ). */
export function subboxCountND(partitions: readonly (readonly number[])[]): number {
  if (partitions.length === 0) return 0;
  let count = 1;
  for (const p of partitions) {
    count *= Math.max(0, p.length - 1);
  }
  return count;
}

/** Uniform 1D partition of [a, b] into n equal subintervals (n + 1 points). */
export function uniformPartition1D(a: number, b: number, n: number): number[] {
  const k = Math.max(1, Math.round(n));
  const pts = new Array<number>(k + 1);
  for (let i = 0; i <= k; i++) {
    pts[i] = i === k ? b : a + ((b - a) * i) / k;
  }
  return pts;
}

/** Uniform 2D partition of box into nx × ny subboxes. */
export function uniformPartition2D(box: Box2D, nx: number, ny: number): Partition2D {
  return {
    xs: uniformPartition1D(box.x0, box.x1, nx),
    ys: uniformPartition1D(box.y0, box.y1, ny),
  };
}

/** Sorted union of two 1D partitions, deduplicating points within tol. */
export function mergePartitions1D(p: readonly number[], q: readonly number[], tol = BOUNDARY_TOL): number[] {
  const all = [...p, ...q].sort((u, v) => u - v);
  const out: number[] = [];
  for (const x of all) {
    if (out.length === 0 || x - out[out.length - 1] > tol) out.push(x);
  }
  return out;
}

/** Common refinement P₁ ∪ P₂ = (P₁,x ∪ P₂,x, P₁,y ∪ P₂,y). */
export function commonRefinement(p1: Partition2D, p2: Partition2D, tol = BOUNDARY_TOL): Partition2D {
  return {
    xs: mergePartitions1D(p1.xs, p2.xs, tol),
    ys: mergePartitions1D(p1.ys, p2.ys, tol),
  };
}

function isSubset1D(coarse: readonly number[], fine: readonly number[], tol = BOUNDARY_TOL): boolean {
  for (const x of coarse) {
    let found = false;
    for (const y of fine) {
      if (Math.abs(x - y) <= tol) {
        found = true;
        break;
      }
    }
    if (!found) return false;
  }
  return true;
}

/** True iff `fine` refines `coarse` (every partition point of `coarse` is in `fine` on each axis). */
export function isRefinement(coarse: Partition2D, fine: Partition2D, tol = BOUNDARY_TOL): boolean {
  return isSubset1D(coarse.xs, fine.xs, tol) && isSubset1D(coarse.ys, fine.ys, tol);
}

/* ---- Exact subbox extrema for each preset ---- */

function extremaXY(b: Box2D): SubboxExtrema {
  // On [0, 1]², f(x, y) = xy is non-decreasing in both coordinates.
  return {
    min: b.x0 * b.y0,
    max: b.x1 * b.y1,
    minAt: [b.x0, b.y0],
    maxAt: [b.x1, b.y1],
    containsSpike: false,
  };
}

function extremaBowl(b: Box2D): SubboxExtrema {
  // f(x, y) = (x − 1/2)² + y is separable: min/max in x and y independently.
  const d0 = (b.x0 - 0.5) * (b.x0 - 0.5);
  const d1 = (b.x1 - 0.5) * (b.x1 - 0.5);

  let minXTerm: number;
  let argMinX: number;
  if (b.x0 <= 0.5 && 0.5 <= b.x1) {
    minXTerm = 0;
    argMinX = 0.5;
  } else if (d0 <= d1) {
    minXTerm = d0;
    argMinX = b.x0;
  } else {
    minXTerm = d1;
    argMinX = b.x1;
  }

  let maxXTerm: number;
  let argMaxX: number;
  if (d0 >= d1) {
    maxXTerm = d0;
    argMaxX = b.x0;
  } else {
    maxXTerm = d1;
    argMaxX = b.x1;
  }

  return {
    min: minXTerm + b.y0,
    max: maxXTerm + b.y1,
    minAt: [argMinX, b.y0],
    maxAt: [argMaxX, b.y1],
    containsSpike: false,
  };
}

function extremaSpike(b: Box2D): SubboxExtrema {
  const hasX = b.x0 - BOUNDARY_TOL <= 0.5 && 0.5 <= b.x1 + BOUNDARY_TOL;
  const hasY = b.y0 - BOUNDARY_TOL <= 0.5 && 0.5 <= b.y1 + BOUNDARY_TOL;
  const containsSpike = hasX && hasY;
  const degenerateToSpike =
    containsSpike && Math.abs(b.x1 - b.x0) <= BOUNDARY_TOL && Math.abs(b.y1 - b.y0) <= BOUNDARY_TOL;
  return {
    min: degenerateToSpike ? 1 : 0,
    max: containsSpike ? 1 : 0,
    minAt: degenerateToSpike ? [0.5, 0.5] : [b.x0, b.y0],
    maxAt: containsSpike ? [0.5, 0.5] : [b.x1, b.y1],
    containsSpike,
  };
}

function extremaDirichlet(b: Box2D): SubboxExtrema {
  // Every closed subbox with positive area contains both rational pairs (in ℚ²) and non-rational pairs.
  const positive = b.x1 - b.x0 > BOUNDARY_TOL && b.y1 - b.y0 > BOUNDARY_TOL;
  return {
    min: 0,
    max: positive ? 1 : 0,
    minAt: null,
    maxAt: null,
    containsSpike: false,
  };
}

export const PRESETS: Record<PresetId, Preset> = {
  xy: {
    id: 'xy',
    formula: 'f(x, y) = xy',
    chip: 'xy',
    box: UNIT_BOX,
    valueRange: [0, 1],
    integrable: true,
    lowerIntegral: 0.25,
    upperIntegral: 0.25,
    f: (x, y) => x * y,
    extremaOn: extremaXY,
  },
  bowl: {
    id: 'bowl',
    formula: 'f(x, y) = (x − ½)² + y',
    chip: '(x − ½)² + y',
    box: UNIT_BOX,
    valueRange: [0, 1.25],
    integrable: true,
    lowerIntegral: 7 / 12,
    upperIntegral: 7 / 12,
    f: (x, y) => (x - 0.5) * (x - 0.5) + y,
    extremaOn: extremaBowl,
  },
  spike: {
    id: 'spike',
    formula: 'f = 1_{(½,½)}',
    chip: '1_{(½,½)}',
    box: UNIT_BOX,
    valueRange: [0, 1],
    integrable: true,
    lowerIntegral: 0,
    upperIntegral: 0,
    f: (x, y) => (Math.abs(x - 0.5) <= BOUNDARY_TOL && Math.abs(y - 0.5) <= BOUNDARY_TOL ? 1 : 0),
    extremaOn: extremaSpike,
  },
  dirichlet: {
    id: 'dirichlet',
    formula: 'D(x, y) = χ_{ℚ²}(x, y)',
    chip: 'χ_{ℚ²}',
    box: UNIT_BOX,
    valueRange: [0, 1],
    integrable: false,
    lowerIntegral: 0,
    upperIntegral: 1,
    f: () => 0,
    extremaOn: extremaDirichlet,
  },
};

/** Exact Darboux lower/upper sums and per-subbox extrema for a preset on a 2D partition. */
export function darbouxSums(presetId: PresetId, partition: Partition2D): DarbouxResult {
  const pr = PRESETS[presetId];
  const { xs, ys } = partition;
  const subboxes: SubboxResult[] = [];
  let lower = 0;
  let upper = 0;
  let totalArea = 0;
  let spikeCount = 0;

  for (let i = 0; i + 1 < xs.length; i++) {
    for (let j = 0; j + 1 < ys.length; j++) {
      const box: Box2D = { x0: xs[i], x1: xs[i + 1], y0: ys[j], y1: ys[j + 1] };
      const area = boxArea(box);
      const ex = pr.extremaOn(box);
      const osc = ex.max - ex.min;
      lower += ex.min * area;
      upper += ex.max * area;
      totalArea += area;
      if (ex.containsSpike) spikeCount += 1;
      subboxes.push({
        i,
        j,
        box,
        area,
        min: ex.min,
        max: ex.max,
        osc,
        maxAt: ex.maxAt,
        minAt: ex.minAt,
        containsSpike: ex.containsSpike,
      });
    }
  }

  return {
    subboxes,
    lower,
    upper,
    gap: upper - lower,
    totalArea,
    count: subboxes.length,
    spikeCount,
  };
}

/** Closed-form Darboux sums for f(x, y) = xy on the uniform n × n partition P_n of [0, 1]². */
export function xyUniformExact(n: number): { lower: number; upper: number; gap: number } {
  const k = Math.max(1, Math.round(n));
  const lower = ((k - 1) * (k - 1)) / (4 * k * k);
  const upper = ((k + 1) * (k + 1)) / (4 * k * k);
  return { lower, upper, gap: 1 / k };
}

/** Compare two partitions P₁ and P₂ together with their common refinement P₁ ∪ P₂. */
export function comparePartitions(
  presetId: PresetId,
  p1: Partition2D,
  p2: Partition2D,
): {
  r1: DarbouxResult;
  r2: DarbouxResult;
  ref: Partition2D;
  rRef: DarbouxResult;
} {
  const ref = commonRefinement(p1, p2);
  return {
    r1: darbouxSums(presetId, p1),
    r2: darbouxSums(presetId, p2),
    ref,
    rRef: darbouxSums(presetId, ref),
  };
}
