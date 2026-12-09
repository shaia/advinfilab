/**
 * Pure mathematics for Lesson 9.2 ("קבוצות ממידה אפס ותכולה אפס"):
 * - Enumeration of Q ∩ [0, 1] and geometric ε/2^k interval covers vs finite closed covers
 * - Cantor set C_k stage construction (2^k intervals of length 3^-k, total length (2/3)^k)
 * - Segment [0, 1] × {0} ⊂ ℝ² single-box cover vs unbounded line ℝ × {0} countable cover
 * - Continuous graph rectangle covers I_k × [m_k, M_k] on [0, 1], including sin(1/x) with
 *   a left strip [0, δ] × [-1, 1] plus uniform cover on [δ, 1]
 *
 * No DOM, no Preact, no Canvas — fast unit-testable math only.
 */

export interface RationalPoint {
  index: number; // 1-based index k
  num: number;
  den: number;
  value: number;
}

export interface CoveredInterval {
  index: number;
  center: number;
  num: number;
  den: number;
  a: number;
  b: number;
  length: number;
}

export interface GeometricCoverResult {
  eps: number;
  count: number;
  intervals: CoveredInterval[];
  /** Exact partial sum Σ_{k=1}^N ε / 2^k = ε (1 - 2^-N) */
  totalLength: number;
  /** Infinite series bound Σ_{k=1}^∞ ε / 2^k = ε */
  infiniteBound: number;
}

export interface ClosedInterval {
  a: number;
  b: number;
}

export interface CantorStageResult {
  stage: number;
  intervals: ClosedInterval[];
  count: number;
  intervalLength: number;
  totalLength: number;
}

export interface Box2D {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  area: number;
}

export type GraphPresetId = 'parabola' | 'sin2pi' | 'sqrt' | 'sin1x';

export interface GraphPreset {
  id: GraphPresetId;
  chip: string;
  formula: string;
  domainText: string;
  yRange: [number, number];
  isContinuousOnClosed: boolean;
  f: (x: number) => number;
}

export interface GraphCoverResult {
  preset: GraphPresetId;
  n: number;
  delta: number;
  stripBox: Box2D | null;
  boxes: Box2D[];
  stripArea: number;
  rectArea: number;
  totalArea: number;
}

/** Clean decimal formatter that never prints "-0". */
export function fmtNum(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return '∞';
  const v = Math.abs(x) < 1e-12 ? 0 : x;
  const fixed = v.toFixed(digits);
  return fixed.replace(/\.?0+$/, '') || '0';
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

/**
 * Enumerate the first `count` rationals in Q ∩ [0, 1] in denominator order:
 * 0/1, 1/1, 1/2, 1/3, 2/3, 1/4, 3/4, 1/5, 2/5, 3/5, 4/5, ...
 */
export function enumerateRationalsUnit(count: number): RationalPoint[] {
  const n = Math.max(0, Math.floor(count));
  const out: RationalPoint[] = [];
  if (n === 0) return out;
  out.push({ index: 1, num: 0, den: 1, value: 0 });
  if (n === 1) return out;
  out.push({ index: 2, num: 1, den: 1, value: 1 });
  let den = 2;
  while (out.length < n) {
    for (let num = 1; num < den && out.length < n; num++) {
      if (gcd(num, den) === 1) {
        out.push({ index: out.length + 1, num, den, value: num / den });
      }
    }
    den++;
  }
  return out;
}

/**
 * Cover the first `count` enumerated rationals q_k ∈ Q ∩ [0, 1] by open intervals
 * (q_k - ε/2^{k+1}, q_k + ε/2^{k+1}) of length ε/2^k.
 * Partial sum Σ_{k=1}^N ε/2^k = ε(1 - 2^{-N}) < ε.
 */
export function geometricCoverRationals(count: number, eps: number): GeometricCoverResult {
  const safeEps = Math.max(1e-6, eps);
  const pts = enumerateRationalsUnit(count);
  const intervals: CoveredInterval[] = pts.map((pt) => {
    const length = safeEps / 2 ** pt.index;
    const half = length / 2;
    return {
      index: pt.index,
      center: pt.value,
      num: pt.num,
      den: pt.den,
      a: pt.value - half,
      b: pt.value + half,
      length,
    };
  });
  const totalLength = intervals.reduce((acc, it) => acc + it.length, 0);
  return {
    eps: safeEps,
    count: intervals.length,
    intervals,
    totalLength,
    infiniteBound: safeEps,
  };
}

/**
 * Given any finite family of closed intervals, compute:
 * - rawSumLength = Σ (b_j - a_j)
 * - coveredUnitLength = exact Lebesgue length of (⋃ [a_j, b_j]) ∩ [0, 1]
 * - coversAllUnit = whether [0, 1] ⊆ ⋃ [a_j, b_j]
 *
 * Since any finite closed cover of Q ∩ [0, 1] is closed, it must contain closure(Q ∩ [0, 1]) = [0, 1],
 * and therefore satisfies rawSumLength >= coveredUnitLength = 1.
 */
export function finiteClosedCoverMetrics(intervals: readonly ClosedInterval[]): {
  rawSumLength: number;
  coveredUnitLength: number;
  coversAllUnit: boolean;
} {
  const rawSumLength = intervals.reduce((acc, it) => acc + Math.max(0, it.b - it.a), 0);
  const clipped = intervals
    .map((it) => ({ a: Math.max(0, Math.min(1, it.a)), b: Math.max(0, Math.min(1, it.b)) }))
    .filter((it) => it.b > it.a)
    .sort((u, v) => u.a - v.a || u.b - v.b);

  if (clipped.length === 0) {
    return { rawSumLength, coveredUnitLength: 0, coversAllUnit: false };
  }

  const merged: ClosedInterval[] = [{ ...clipped[0] }];
  for (let i = 1; i < clipped.length; i++) {
    const cur = clipped[i];
    const last = merged[merged.length - 1];
    if (cur.a <= last.b + 1e-12) {
      last.b = Math.max(last.b, cur.b);
    } else {
      merged.push({ ...cur });
    }
  }
  const coveredUnitLength = merged.reduce((acc, it) => acc + (it.b - it.a), 0);
  const coversAllUnit = merged.length === 1 && merged[0].a <= 1e-12 && merged[0].b >= 1 - 1e-12;
  return { rawSumLength, coveredUnitLength, coversAllUnit };
}

/**
 * Construct stage k of the middle-thirds Cantor set C_k ⊆ [0, 1]:
 * 2^k disjoint closed intervals of length 3^{-k}, total length (2/3)^k.
 */
export function cantorStage(k: number): CantorStageResult {
  const stage = Math.max(0, Math.min(12, Math.floor(k)));
  let intervals: ClosedInterval[] = [{ a: 0, b: 1 }];
  for (let s = 0; s < stage; s++) {
    const next: ClosedInterval[] = [];
    for (const { a, b } of intervals) {
      const third = (b - a) / 3;
      next.push({ a, b: a + third });
      next.push({ a: b - third, b });
    }
    intervals = next;
  }
  const count = 2 ** stage;
  const intervalLength = 3 ** -stage;
  const totalLength = (2 / 3) ** stage;
  return { stage, intervals, count, intervalLength, totalLength };
}

/**
 * Single rectangle [0, 1] × [-ε/2, ε/2] covering the segment [0, 1] × {0} ⊂ ℝ², of area ε.
 */
export function segmentCover2D(eps: number): Box2D {
  const safeEps = Math.max(1e-6, eps);
  return {
    xMin: 0,
    xMax: 1,
    yMin: -safeEps / 2,
    yMax: safeEps / 2,
    area: safeEps,
  };
}

/**
 * Countable cover (truncated to [-halfCount, halfCount]) of the line ℝ × {0} ⊂ ℝ²:
 * Enumerate unit segments [m, m+1] × {0} by m = 0, -1, 1, -2, 2, ... (index k = 1, 2, ...),
 * and cover the k-th segment by [m, m+1] × [-ε / 2^{k+1}, ε / 2^{k+1}] of area ε / 2^k.
 */
export function lineCover2D(halfCount: number, eps: number): {
  boxes: Box2D[];
  totalArea: number;
  infiniteBound: number;
} {
  const safeEps = Math.max(1e-6, eps);
  const M = Math.max(1, Math.floor(halfCount));
  const ms: number[] = [];
  for (let d = 0; d < M; d++) {
    ms.push(d);
    ms.push(-d - 1);
  }
  const boxes: Box2D[] = ms.map((m, idx) => {
    const k = idx + 1;
    const area = safeEps / 2 ** k;
    const halfH = area / 2;
    return {
      xMin: m,
      xMax: m + 1,
      yMin: -halfH,
      yMax: halfH,
      area,
    };
  });
  const totalArea = boxes.reduce((acc, b) => acc + b.area, 0);
  return { boxes, totalArea, infiniteBound: safeEps };
}

export const GRAPH_PRESETS: Record<GraphPresetId, GraphPreset> = {
  parabola: {
    id: 'parabola',
    chip: 'x²',
    formula: 'g(x) = x²',
    domainText: '[0, 1]',
    yRange: [-0.15, 1.15],
    isContinuousOnClosed: true,
    f: (x) => x * x,
  },
  sin2pi: {
    id: 'sin2pi',
    chip: '½sin(2πx) + ½',
    formula: 'g(x) = ½sin(2πx) + ½',
    domainText: '[0, 1]',
    yRange: [-0.15, 1.15],
    isContinuousOnClosed: true,
    f: (x) => 0.5 * Math.sin(2 * Math.PI * x) + 0.5,
  },
  sqrt: {
    id: 'sqrt',
    chip: '√x',
    formula: 'g(x) = √x',
    domainText: '[0, 1]',
    yRange: [-0.15, 1.15],
    isContinuousOnClosed: true,
    f: (x) => Math.sqrt(Math.max(0, x)),
  },
  sin1x: {
    id: 'sin1x',
    chip: 'sin(1/x)',
    formula: 'g(x) = sin(1/x)',
    domainText: '(0, 1]',
    yRange: [-1.18, 1.18],
    isContinuousOnClosed: false,
    f: (x) => (x <= 0 ? 0 : Math.sin(1 / x)),
  },
};

/**
 * Exact minimum and maximum of a graph preset on a closed subinterval [a, b] ⊆ [0, 1].
 */
export function graphIntervalExtrema(preset: GraphPresetId, a: number, b: number): { min: number; max: number } {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);

  if (preset === 'parabola') {
    return { min: lo * lo, max: hi * hi };
  }
  if (preset === 'sqrt') {
    return { min: Math.sqrt(Math.max(0, lo)), max: Math.sqrt(Math.max(0, hi)) };
  }
  if (preset === 'sin2pi') {
    const f = GRAPH_PRESETS.sin2pi.f;
    let mn = Math.min(f(lo), f(hi));
    let mx = Math.max(f(lo), f(hi));
    if (lo < 0.25 && 0.25 < hi) mx = 1;
    if (lo < 0.75 && 0.75 < hi) mn = 0;
    return { min: mn, max: mx };
  }

  // sin1x on [lo, hi]
  if (lo <= 1e-12) {
    return { min: -1, max: 1 };
  }
  const uLo = 1 / hi;
  const uHi = 1 / lo;
  let mn = Math.min(Math.sin(uLo), Math.sin(uHi));
  let mx = Math.max(Math.sin(uLo), Math.sin(uHi));

  // Check if π/2 + 2πk ∈ [uLo, uHi] (maximum = 1)
  const kMax = Math.ceil((uLo - Math.PI / 2) / (2 * Math.PI) - 1e-12);
  if (Math.PI / 2 + 2 * Math.PI * kMax <= uHi + 1e-12) {
    mx = 1;
  }
  // Check if -π/2 + 2πk ∈ [uLo, uHi] (minimum = -1)
  const kMin = Math.ceil((uLo + Math.PI / 2) / (2 * Math.PI) - 1e-12);
  if (-Math.PI / 2 + 2 * Math.PI * kMin <= uHi + 1e-12) {
    mn = -1;
  }
  return { min: mn, max: mx };
}

/**
 * Compute the exact rectangle cover I_k × [m_k, M_k] of the graph of `preset`:
 * - For parabola, sin2pi, sqrt: n uniform subintervals of [0, 1].
 * - For sin1x: left strip [0, δ] × [-1, 1] (area 2δ) plus n uniform subintervals of [δ, 1].
 */
export function graphBoxCover(preset: GraphPresetId, n: number, delta = 0.1): GraphCoverResult {
  const safeN = Math.max(1, Math.floor(n));
  const useStrip = preset === 'sin1x';
  const safeDelta = useStrip ? Math.max(0.005, Math.min(0.5, delta)) : 0;

  const stripBox: Box2D | null = useStrip
    ? {
        xMin: 0,
        xMax: safeDelta,
        yMin: -1,
        yMax: 1,
        area: 2 * safeDelta,
      }
    : null;

  const startX = useStrip ? safeDelta : 0;
  const span = 1 - startX;
  const dx = span / safeN;
  const boxes: Box2D[] = [];
  let rectArea = 0;

  for (let k = 0; k < safeN; k++) {
    const a = startX + k * dx;
    const b = k === safeN - 1 ? 1 : startX + (k + 1) * dx;
    const { min, max } = graphIntervalExtrema(preset, a, b);
    const area = (b - a) * (max - min);
    boxes.push({ xMin: a, xMax: b, yMin: min, yMax: max, area });
    rectArea += area;
  }

  const stripArea = stripBox ? stripBox.area : 0;
  return {
    preset,
    n: safeN,
    delta: safeDelta,
    stripBox,
    boxes,
    stripArea,
    rectArea,
    totalArea: stripArea + rectArea,
  };
}
