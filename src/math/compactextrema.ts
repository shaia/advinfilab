/**
 * MODEL SPECIFICATION
 *
 * System:        five two-variable optimization problems (lesson 6.5 — absolute extrema on compact and unbounded sets):
 *                  disc       f(x,y) = x² − xy + y² − x        on B[0, 1] = {x² + y² ≤ 1}
 *                             Interior critical point (2/3, 1/3) with f = −1/3 (global min).
 *                             Boundary ∂B[0,1]: f(cos θ, sin θ) = 1 − ½ sin 2θ − cos θ,
 *                             g'(θ) = (2 sin θ − 1)(sin θ + 1) = 0 gives θ = π/6 (f = 1 − 3√3/4 ≈ −0.299),
 *                             θ = 5π/6 (f = 1 + 3√3/4 ≈ 2.299, global max), and θ = 3π/2 (f = 1, inflection).
 *                  rect       f(x,y) = x² − 2xy + 2y           on [0, 3] × [0, 2]
 *                             Interior critical point (1, 1) with f = 1 (saddle).
 *                             Corners: (0,0) → 0, (3,0) → 9 (global max), (3,2) → 1, (0,2) → 4.
 *                             Top edge y = 2: f = (x − 2)², attaining global min 0 also at edge midpoint (2, 2) (s = 0.6).
 *                  triangle   f(x,y) = 2xy − x − y             on T = {x ≥ 0, y ≥ 0, x + y ≤ 3}
 *                             Interior critical point (1/2, 1/2) with f = −1/2 (saddle).
 *                             Corners: (0,0) → 0, (3,0) → −3 (global min), (0,3) → −3 (global min).
 *                             Hypotenuse y = 3 − x: f = −2x² + 6x − 3, attaining global max 3/2 strictly at midpoint
 *                             (3/2, 3/2) (s = 0.5), beating all corners and the interior critical point.
 *                  coercive   f(x,y) = x² + y² − 4x + 2y       on ℝ², probed with cutoff ball B[0, R]
 *                             Global min −5 at (2, −1); f(0, 0) = 0.
 *                             On ∂B[0, R]: min f = R² − 2√5 R, strictly above f(0, 0) = 0 for all R > 2√5 ≈ 4.4721.
 *                  unattained f(x,y) = x² + (xy − 1)²          on ℝ², probed with ball B[0, R]
 *                             f(x, y) > 0 everywhere, unique critical point (0, 0) with f(0, 0) = 1 (saddle).
 *                             Along xy = 1, f(1/n, n) = 1/n² → 0, so inf f = 0 is not attained.
 *                             For R ≥ √2, ∂B[0, R] meets xy = 1 at x_R² = 2/(R² + √(R⁴ − 4)) → 0.
 *
 * Parametrisation: s ∈ [0, 1] runs once counterclockwise around ∂K (or ∂B[0, R]) by arc length.
 * Ignored:       IEEE rounding (relative 1e-12).
 * Valid when:    s ∈ [0, 1], R ∈ [1, 6].
 *
 * Drives the figures of lesson 6.5 (CompactExtrema).
 */

import { fmtNum } from './contraction';

export { fmtNum };

export type PresetId = 'disc' | 'rect' | 'triangle' | 'coercive' | 'unattained';
export type Point2 = readonly [number, number];

export interface Candidate {
  x: number;
  y: number;
  value: number;
  kind: 'interior' | 'corner' | 'edge' | 'boundary';
  label: string;
  /** boundary parameter s ∈ [0, 1], if on ∂K */
  s?: number;
}

export interface BoundarySummary {
  min: Candidate;
  max: Candidate;
  candidates: Candidate[];
}

export interface GlobalExtremum {
  attained: boolean;
  value: number;
  points: Point2[];
}

export interface Preset {
  id: PresetId;
  formula: string;
  domainLabel: string;
  compact: boolean;
  bounds: { xmin: number; xmax: number; ymin: number; ymax: number };
  plotRange: (R: number) => [number, number];
  f: (x: number, y: number) => number;
  grad: (x: number, y: number) => [number, number];
  inDomain: (x: number, y: number, R: number) => boolean;
  boundaryPoint: (s: number, R: number) => [number, number];
  projectToBoundary: (x: number, y: number, R: number) => number;
  interiorCrit: (R: number) => Candidate[];
  corners: Candidate[];
  boundaryExtrema: (R: number) => BoundarySummary;
  globalMin: (R: number) => GlobalExtremum;
  globalMax: (R: number) => GlobalExtremum;
  /** reference value f(0,0) for unbounded presets (coercive cutoff comparison) */
  refValue?: number;
  /** cutoff radius above which f > refValue on and outside ∂B[0, R] (coercive only) */
  cutoffThreshold?: number;
  contourStep: number;
  scale: number;
}

export const S_MIN = 0;
export const S_MAX = 1;
export const R_MIN = 1;
export const R_MAX = 6;

const TWO_PI = 2 * Math.PI;
const SQRT3 = Math.sqrt(3);
const SQRT5 = Math.sqrt(5);

/** Triangle arc-length breakpoints: legs 3, hypotenuse 3√2, total perimeter 6 + 3√2. */
export const TRI_P = 6 + 3 * Math.SQRT2;
export const TRI_S1 = 3 / TRI_P;
export const TRI_S2 = (3 + 3 * Math.SQRT2) / TRI_P;

const wrap01 = (s: number) => {
  const m = s % 1;
  return m < 0 ? m + 1 : m;
};

/** Angle in [0, 2π) mapped to s ∈ [0, 1). */
function angleToS(x: number, y: number): number {
  let th = Math.atan2(y, x);
  if (th < 0) th += TWO_PI;
  return th / TWO_PI;
}

/** Project point (x, y) onto a closed polygon whose vertices sit at cumulative arc-length parameters. */
function projectToPolygon(x: number, y: number, verts: readonly Point2[], breaks: readonly number[]): number {
  let bestD2 = Infinity;
  let bestS = 0;
  for (let i = 0; i < verts.length; i++) {
    const [ax, ay] = verts[i];
    const [bx, by] = verts[(i + 1) % verts.length];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2));
    const px = ax + t * dx;
    const py = ay + t * dy;
    const d2 = (x - px) ** 2 + (y - py) ** 2;
    if (d2 < bestD2) {
      bestD2 = d2;
      const s0 = breaks[i];
      const s1 = breaks[i + 1];
      bestS = s0 + t * (s1 - s0);
    }
  }
  return bestS;
}

/**
 * Exact minimum and maximum of f(x,y) = x² + (xy − 1)² on the circle x² + y² = R².
 * For the minimum, x and y have the same sign: u = x² ∈ [0, R²], h_min(u) = u + (√(u(R² − u)) − 1)².
 * For the maximum, x and y have opposite signs: h_max(u) = u + (√(u(R² − u)) + 1)².
 * Both are refined by 1D scan + golden-section search to 1e-13.
 */
function refineOnU(h: (u: number) => number, R2: number, findMax: boolean): number {
  const N = 400;
  let bestI = 0;
  let bestV = h(0);
  for (let i = 1; i <= N; i++) {
    const u = (i / N) * R2;
    const v = h(u);
    if (findMax ? v > bestV : v < bestV) {
      bestV = v;
      bestI = i;
    }
  }
  let lo = Math.max(0, ((bestI - 1) / N) * R2);
  let hi = Math.min(R2, ((bestI + 1) / N) * R2);
  const phi = (Math.sqrt(5) - 1) / 2;
  for (let it = 0; it < 90; it++) {
    const a = hi - phi * (hi - lo);
    const b = lo + phi * (hi - lo);
    const betterA = findMax ? h(a) > h(b) : h(a) < h(b);
    if (betterA) hi = b;
    else lo = a;
  }
  return (lo + hi) / 2;
}

export function unattainedCircleMin(R: number): Candidate {
  const R2 = R * R;
  const uStar = refineOnU((u) => u + (Math.sqrt(Math.max(0, u * (R2 - u))) - 1) ** 2, R2, false);
  const x = Math.sqrt(Math.max(0, uStar));
  const y = Math.sqrt(Math.max(0, R2 - uStar));
  const value = x * x + (x * y - 1) ** 2;
  return { x, y, value, kind: 'boundary', label: 'מינימום על השפה', s: angleToS(x, y) };
}

export function unattainedCircleMax(R: number): Candidate {
  const R2 = R * R;
  const uStar = refineOnU((u) => u + (Math.sqrt(Math.max(0, u * (R2 - u))) + 1) ** 2, R2, true);
  const x = -Math.sqrt(Math.max(0, uStar));
  const y = Math.sqrt(Math.max(0, R2 - uStar));
  const value = x * x + (x * y - 1) ** 2;
  return { x, y, value, kind: 'boundary', label: 'מקסימום על השפה', s: angleToS(x, y) };
}

/** Crossing point of xy = 1 with x² + y² = R² in the first quadrant with smaller x (defined for R ≥ √2). */
export function unattainedHyperbolaCrossing(R: number): [number, number] | null {
  if (R < Math.SQRT2 - 1e-12) return null;
  const disc = Math.sqrt(Math.max(0, R ** 4 - 4));
  const x2 = 2 / (R * R + disc);
  const x = Math.sqrt(x2);
  const y = 1 / x;
  return [x, y];
}

const RECT_VERTS: readonly Point2[] = [
  [0, 0],
  [3, 0],
  [3, 2],
  [0, 2],
];
const RECT_BREAKS = [0, 0.3, 0.5, 0.8, 1];

const TRI_VERTS: readonly Point2[] = [
  [0, 0],
  [3, 0],
  [0, 3],
];
const TRI_BREAKS = [0, TRI_S1, TRI_S2, 1];

export const PRESETS: Record<PresetId, Preset> = {
  disc: {
    id: 'disc',
    formula: 'x² − xy + y² − x',
    domainLabel: 'B[0, 1]',
    compact: true,
    bounds: { xmin: -1.35, xmax: 1.35, ymin: -1.35, ymax: 1.35 },
    plotRange: () => [-0.6, 2.6],
    f: (x, y) => x * x - x * y + y * y - x,
    grad: (x, y) => [2 * x - y - 1, -x + 2 * y],
    inDomain: (x, y) => x * x + y * y <= 1 + 1e-12,
    boundaryPoint: (s) => {
      const th = TWO_PI * wrap01(s);
      return [Math.cos(th), Math.sin(th)];
    },
    projectToBoundary: (x, y) => angleToS(x, y),
    interiorCrit: () => [
      { x: 2 / 3, y: 1 / 3, value: -1 / 3, kind: 'interior', label: '(2/3, 1/3)' },
    ],
    corners: [],
    boundaryExtrema: () => {
      const min: Candidate = {
        x: SQRT3 / 2,
        y: 0.5,
        value: 1 - (3 * SQRT3) / 4,
        kind: 'boundary',
        label: '(√3/2, 1/2)',
        s: 1 / 12,
      };
      const max: Candidate = {
        x: -SQRT3 / 2,
        y: 0.5,
        value: 1 + (3 * SQRT3) / 4,
        kind: 'boundary',
        label: '(−√3/2, 1/2)',
        s: 5 / 12,
      };
      const infl: Candidate = {
        x: 0,
        y: -1,
        value: 1,
        kind: 'boundary',
        label: '(0, −1)',
        s: 0.75,
      };
      return { min, max, candidates: [min, max, infl] };
    },
    globalMin: () => ({ attained: true, value: -1 / 3, points: [[2 / 3, 1 / 3]] }),
    globalMax: () => ({ attained: true, value: 1 + (3 * SQRT3) / 4, points: [[-SQRT3 / 2, 0.5]] }),
    contourStep: 0.35,
    scale: 2.3,
  },

  rect: {
    id: 'rect',
    formula: 'x² − 2xy + 2y',
    domainLabel: '[0, 3] × [0, 2]',
    compact: true,
    bounds: { xmin: -0.5, xmax: 3.5, ymin: -1.0, ymax: 3.0 },
    plotRange: () => [-0.8, 9.8],
    f: (x, y) => x * x - 2 * x * y + 2 * y,
    grad: (x, y) => [2 * x - 2 * y, -2 * x + 2],
    inDomain: (x, y) => x >= -1e-12 && x <= 3 + 1e-12 && y >= -1e-12 && y <= 2 + 1e-12,
    boundaryPoint: (s) => {
      const u = wrap01(s);
      if (u <= 0.3) return [10 * u, 0];
      if (u <= 0.5) return [3, 10 * (u - 0.3)];
      if (u <= 0.8) return [3 - 10 * (u - 0.5), 2];
      return [0, 2 - 10 * (u - 0.8)];
    },
    projectToBoundary: (x, y) => projectToPolygon(x, y, RECT_VERTS, RECT_BREAKS),
    interiorCrit: () => [
      { x: 1, y: 1, value: 1, kind: 'interior', label: '(1, 1)' },
    ],
    corners: [
      { x: 0, y: 0, value: 0, kind: 'corner', label: '(0, 0)', s: 0 },
      { x: 3, y: 0, value: 9, kind: 'corner', label: '(3, 0)', s: 0.3 },
      { x: 3, y: 2, value: 1, kind: 'corner', label: '(3, 2)', s: 0.5 },
      { x: 0, y: 2, value: 4, kind: 'corner', label: '(0, 2)', s: 0.8 },
    ],
    boundaryExtrema: () => {
      const min: Candidate = { x: 2, y: 2, value: 0, kind: 'edge', label: '(2, 2)', s: 0.6 };
      const max: Candidate = { x: 3, y: 0, value: 9, kind: 'corner', label: '(3, 0)', s: 0.3 };
      return {
        min,
        max,
        candidates: [
          { x: 0, y: 0, value: 0, kind: 'corner', label: '(0, 0)', s: 0 },
          max,
          { x: 3, y: 2, value: 1, kind: 'corner', label: '(3, 2)', s: 0.5 },
          min,
          { x: 0, y: 2, value: 4, kind: 'corner', label: '(0, 2)', s: 0.8 },
        ],
      };
    },
    globalMin: () => ({
      attained: true,
      value: 0,
      points: [
        [0, 0],
        [2, 2],
      ],
    }),
    globalMax: () => ({ attained: true, value: 9, points: [[3, 0]] }),
    contourStep: 1.0,
    scale: 9.0,
  },

  triangle: {
    id: 'triangle',
    formula: '2xy − x − y',
    domainLabel: 'T: x, y ≥ 0, x + y ≤ 3',
    compact: true,
    bounds: { xmin: -0.5, xmax: 3.5, ymin: -0.5, ymax: 3.5 },
    plotRange: () => [-3.5, 2.1],
    f: (x, y) => 2 * x * y - x - y,
    grad: (x, y) => [2 * y - 1, 2 * x - 1],
    inDomain: (x, y) => x >= -1e-12 && y >= -1e-12 && x + y <= 3 + 1e-12,
    boundaryPoint: (s) => {
      const u = wrap01(s);
      if (u <= TRI_S1) return [3 * (u / TRI_S1), 0];
      if (u <= TRI_S2) {
        const t = (u - TRI_S1) / (TRI_S2 - TRI_S1);
        return [3 * (1 - t), 3 * t];
      }
      const t = (u - TRI_S2) / (1 - TRI_S2);
      return [0, 3 * (1 - t)];
    },
    projectToBoundary: (x, y) => projectToPolygon(x, y, TRI_VERTS, TRI_BREAKS),
    interiorCrit: () => [
      { x: 0.5, y: 0.5, value: -0.5, kind: 'interior', label: '(1/2, 1/2)' },
    ],
    corners: [
      { x: 0, y: 0, value: 0, kind: 'corner', label: '(0, 0)', s: 0 },
      { x: 3, y: 0, value: -3, kind: 'corner', label: '(3, 0)', s: TRI_S1 },
      { x: 0, y: 3, value: -3, kind: 'corner', label: '(0, 3)', s: TRI_S2 },
    ],
    boundaryExtrema: () => {
      const min: Candidate = { x: 3, y: 0, value: -3, kind: 'corner', label: '(3, 0)', s: TRI_S1 };
      const max: Candidate = { x: 1.5, y: 1.5, value: 1.5, kind: 'edge', label: '(3/2, 3/2)', s: 0.5 };
      return {
        min,
        max,
        candidates: [
          { x: 0, y: 0, value: 0, kind: 'corner', label: '(0, 0)', s: 0 },
          min,
          max,
          { x: 0, y: 3, value: -3, kind: 'corner', label: '(0, 3)', s: TRI_S2 },
        ],
      };
    },
    globalMin: () => ({
      attained: true,
      value: -3,
      points: [
        [3, 0],
        [0, 3],
      ],
    }),
    globalMax: () => ({ attained: true, value: 1.5, points: [[1.5, 1.5]] }),
    contourStep: 0.6,
    scale: 3.5,
  },

  coercive: {
    id: 'coercive',
    formula: 'x² + y² − 4x + 2y',
    domainLabel: 'ℝ² (כדור חיתוך B[0, R])',
    compact: false,
    bounds: { xmin: -6.5, xmax: 6.5, ymin: -6.5, ymax: 6.5 },
    plotRange: (R) => [-7, Math.max(12, Math.ceil((R * R + 2 * SQRT5 * R) * 1.08))],
    f: (x, y) => x * x + y * y - 4 * x + 2 * y,
    grad: (x, y) => [2 * x - 4, 2 * y + 2],
    inDomain: (x, y, R) => x * x + y * y <= R * R + 1e-12,
    boundaryPoint: (s, R) => {
      const th = TWO_PI * wrap01(s);
      return [R * Math.cos(th), R * Math.sin(th)];
    },
    projectToBoundary: (x, y) => angleToS(x, y),
    interiorCrit: (R) =>
      R > SQRT5 ? [{ x: 2, y: -1, value: -5, kind: 'interior', label: '(2, −1)' }] : [],
    corners: [],
    boundaryExtrema: (R) => {
      const xMin = (2 * R) / SQRT5;
      const yMin = -R / SQRT5;
      const min: Candidate = {
        x: xMin,
        y: yMin,
        value: R * R - 2 * SQRT5 * R,
        kind: 'boundary',
        label: 'מינימום על ∂B[0,R]',
        s: angleToS(xMin, yMin),
      };
      const max: Candidate = {
        x: -xMin,
        y: -yMin,
        value: R * R + 2 * SQRT5 * R,
        kind: 'boundary',
        label: 'מקסימום על ∂B[0,R]',
        s: angleToS(-xMin, -yMin),
      };
      return { min, max, candidates: [min, max] };
    },
    globalMin: () => ({ attained: true, value: -5, points: [[2, -1]] }),
    globalMax: () => ({ attained: false, value: Infinity, points: [] }),
    refValue: 0,
    cutoffThreshold: 2 * SQRT5,
    contourStep: 4,
    scale: 28,
  },

  unattained: {
    id: 'unattained',
    formula: 'x² + (xy − 1)²',
    domainLabel: 'ℝ² (מעגל בדיקה ∂B[0, R])',
    compact: false,
    bounds: { xmin: -6.5, xmax: 6.5, ymin: -6.5, ymax: 6.5 },
    plotRange: () => [-0.1, 2.5],
    f: (x, y) => x * x + (x * y - 1) ** 2,
    grad: (x, y) => [2 * x + 2 * y * (x * y - 1), 2 * x * (x * y - 1)],
    inDomain: (x, y, R) => x * x + y * y <= R * R + 1e-12,
    boundaryPoint: (s, R) => {
      const th = TWO_PI * wrap01(s);
      return [R * Math.cos(th), R * Math.sin(th)];
    },
    projectToBoundary: (x, y) => angleToS(x, y),
    interiorCrit: () => [{ x: 0, y: 0, value: 1, kind: 'interior', label: '(0, 0)' }],
    corners: [],
    boundaryExtrema: (R) => {
      const min = unattainedCircleMin(R);
      const max = unattainedCircleMax(R);
      return { min, max, candidates: [min, max] };
    },
    globalMin: () => ({ attained: false, value: 0, points: [] }),
    globalMax: () => ({ attained: false, value: Infinity, points: [] }),
    refValue: 1,
    contourStep: 0.8,
    scale: 8,
  },
};

export const PRESET_IDS: PresetId[] = ['disc', 'rect', 'triangle', 'coercive', 'unattained'];

/** Evaluate f(γ(s)) along ∂K (or ∂B[0, R]). */
export function boundaryValue(pr: Preset, s: number, R: number): number {
  const [x, y] = pr.boundaryPoint(s, R);
  return pr.f(x, y);
}

/** Name the boundary piece on which parameter s lies (in Hebrew, for readouts). */
export function describeBoundaryPiece(id: PresetId, s: number): string {
  const u = wrap01(s);
  if (id === 'disc') return `המעגל x² + y² = 1`;
  if (id === 'coercive' || id === 'unattained') return `המעגל x² + y² = R²`;
  if (id === 'rect') {
    if (u <= 0.3) return 'הצלע התחתונה y = 0';
    if (u <= 0.5) return 'הצלע הימנית x = 3';
    if (u <= 0.8) return 'הצלע העליונה y = 2';
    return 'הצלע השמאלית x = 0';
  }
  if (u <= TRI_S1) return 'הצלע התחתונה y = 0';
  if (u <= TRI_S2) return 'היתר x + y = 3';
  return 'הצלע השמאלית x = 0';
}
