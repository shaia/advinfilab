/**
 * MODEL SPECIFICATION — Locally Conservative Fields & Homotopy of Closed Curves (Lesson 8.5)
 *
 * Mathematical model (pure TypeScript, no DOM):
 *   1. Ambient domain U = ℝ² \ {(0, 0)} with the locally conservative angle field
 *        ω(x, y) = (−y / (x² + y²), x / (x² + y²)).
 *      Its crossed partials satisfy ∂_y P = ∂_x Q = (y² − x²) / (x² + y²)² everywhere in U,
 *      so by Poincaré's Lemma on a ball (Theorem 8.5.2), ω is locally conservative in U.
 *
 *   2. Four homotopy presets H : [0, 1] × [0, 2π] → ℝ², with H(s, 0) = H(s, 2π) for all s ∈ [0, 1]:
 *      - 'circle-to-square':
 *          γ₀(t) = (cos t, sin t) (unit circle),
 *          γ₁(t) = (2 / max(|cos t|, |sin t|)) · (cos t, sin t) (boundary of [-2, 2]², parametrized radially),
 *          H(s, t) = (1 − s) γ₀(t) + s γ₁(t).
 *          Exact norm: ‖H(s, t)‖₂ = 1 + s (2 / max(|cos t|, |sin t|) − 1) ≥ 1 + s ≥ 1 > 0 for all (s, t).
 *          Valid homotopy in U = ℝ² \ {0}; ∫_{γ_s} ω · ds = 2π for every s ∈ [0, 1].
 *      - 'circle-radii':
 *          H(s, t) = (1 + s) (cos t, sin t) from radius 1 to radius 2.
 *          Exact norm: ‖H(s, t)‖₂ = 1 + s ≥ 1 > 0.
 *          Valid homotopy in U; ∫_{γ_s} ω · ds = 2π for every s ∈ [0, 1].
 *      - 'off-origin-contract':
 *          H(s, t) = (2.5, 0) + (1 − s) (cos t, sin t), shrinking the unit circle centred at (2.5, 0)
 *          to the constant curve (2.5, 0) ∈ U.
 *          Exact min distance to origin at parameter s: 2.5 − (1 − s) = 1.5 + s ≥ 1.5 > 0.
 *          Valid homotopy in U (contractible in U); ∫_{γ_s} ω · ds = 0 for every s ∈ [0, 1].
 *      - 'illegal-shrink':
 *          H(s, t) = (1 − s) (cos t, sin t), attempting to contract the unit circle to (0, 0).
 *          Exact norm: ‖H(s, t)‖₂ = 1 − s, which vanishes at s = 1 (passes through (0, 0) ∉ U).
 *          NOT a homotopy in U = ℝ² \ {0}. For s ∈ [0, 1), ∫_{γ_s} ω · ds = 2π; at s = 1, undefined (NaN).
 *
 *   3. Numerical integration: composite 8-point Gauss–Legendre quadrature over [0, 2π], split at the
 *      four corner angles {π/4, 3π/4, 5π/4, 7π/4} where max(|cos t|, |sin t|) changes branch, so the
 *      integrand is C^∞ on every subinterval and attains < 1e-12 accuracy for all smooth/piecewise-smooth curves.
 *      Rate: for a C¹⁶ integrand the composite error is O(h¹⁶) in the subinterval width h.
 *
 *   4. Lebesgue-ball & polygonal grid (Theorem 8.5.4 visualization):
 *      Given grid counts (m, k), computes vertices P_{i, j} = H(s_i, t_j) with s_i = i / m and
 *      t_j = 2π j / k, closed polygonal curves π_i, and small quadrilaterals Q_{i, j} with vertices
 *      P_{i, j}, P_{i, j+1}, P_{i+1, j+1}, P_{i+1, j}. For each cell, computes its centroid c_{i, j}
 *      and minimal enclosing ball radius R_{i, j} = max_{v ∈ Q_{i, j}} ‖v − c_{i, j}‖₂, together with
 *      whether B(c_{i, j}, R_{i, j}) ⊆ U (i.e. ‖c_{i, j}‖₂ > R_{i, j} + margin).
 *
 *   5. Poincaré potential on a ball (Theorem 8.5.2 numerical verification):
 *        φ(x, y) = ∫_{x₀}^{x} P(u, y₀) du + ∫_{y₀}^{y} Q(x, v) dv
 *      evaluated via composite 8-point Gauss–Legendre quadrature.
 *      Numerical probes verify and illustrate; proofs live in the lesson text.
 */

export type Vec2 = readonly [number, number];

export type HomotopyPresetId =
  | 'circle-to-square'
  | 'circle-radii'
  | 'off-origin-contract'
  | 'illegal-shrink';

export interface HomotopyPreset {
  id: HomotopyPresetId;
  /** Short Hebrew label for preset chip buttons. */
  chipHe: string;
  /** Full Hebrew title. */
  nameHe: string;
  /** LTR mathematical formula of H(s, t). */
  formula: string;
  /** Whether the entire homotopy H([0,1] × [0,2π]) stays inside U = ℝ² \ {0}. */
  validInPuncturedPlane: boolean;
  /** Exact integral ∫_{γ_s} ω · ds for valid s ∈ [0, 1] (null for illegal at s = 1). */
  exactIntegral: number;
  /** World bounding box [xmin, xmax, ymin, ymax] tailored to show the full deformation cleanly. */
  box: readonly [number, number, number, number];
}

export const ORIGIN_TOL = 1e-4;

export const HOMOTOPY_PRESETS: Record<HomotopyPresetId, HomotopyPreset> = {
  'circle-to-square': {
    id: 'circle-to-square',
    chipHe: 'מעגל → ריבוע',
    nameHe: 'עיוות מעגל היחידה לשפת הריבוע [−2, 2]²',
    formula: 'H(s, t) = (1 − s) γ₀(t) + s γ₁(t)',
    validInPuncturedPlane: true,
    exactIntegral: 2 * Math.PI,
    box: [-2.6, 2.6, -2.6, 2.6],
  },
  'circle-radii': {
    id: 'circle-radii',
    chipHe: 'מעגל 1 → מעגל 2',
    nameHe: 'ניפוח מעגל מרדיוס 1 לרדיוס 2',
    formula: 'H(s, t) = (1 + s) (cos t, sin t)',
    validInPuncturedPlane: true,
    exactIntegral: 2 * Math.PI,
    box: [-2.6, 2.6, -2.6, 2.6],
  },
  'off-origin-contract': {
    id: 'off-origin-contract',
    chipHe: 'כיווץ ליד (2.5, 0)',
    nameHe: 'כיווץ מעגל סביב (2.5, 0) לנקודה בתוך U',
    formula: 'H(s, t) = (2.5, 0) + (1 − s) (cos t, sin t)',
    validInPuncturedPlane: true,
    exactIntegral: 0,
    box: [-0.8, 4.0, -2.4, 2.4],
  },
  'illegal-shrink': {
    id: 'illegal-shrink',
    chipHe: 'כיווץ לראשית (אסור)',
    nameHe: 'ניסיון כיווץ מעגל היחידה אל הראשית (יוצא מ-U)',
    formula: 'H(s, t) = (1 − s) (cos t, sin t)',
    validInPuncturedPlane: false,
    exactIntegral: 2 * Math.PI,
    box: [-1.8, 1.8, -1.8, 1.8],
  },
};

/** Evaluates the angle field ω(x, y) = (−y, x) / (x² + y²) on ℝ² \ {0}. */
export function angleField(x: number, y: number): Vec2 {
  const r2 = x * x + y * y;
  if (r2 < 1e-14) return [NaN, NaN];
  return [-y / r2, x / r2];
}

/**
 * Radial parametrization of the square boundary ∂[−2, 2]²:
 *   γ₁(t) = (2 / max(|cos t|, |sin t|)) · (cos t, sin t).
 */
export function squareBoundaryPoint(t: number): Vec2 {
  const c = Math.cos(t);
  const s = Math.sin(t);
  const m = Math.max(Math.abs(c), Math.abs(s));
  const r = 2 / m;
  return [r * c, r * s];
}

/**
 * Piecewise derivative γ₁'(t) of the radial square boundary ∂[−2, 2]² away from corners
 * t = π/4 + k·π/2:
 *   - On |cos t| > |sin t|: x = ±2 (dx/dt = 0), y = ±2 tan t (dy/dt = ±2 / cos²t).
 *   - On |sin t| > |cos t|: y = ±2 (dy/dt = 0), x = ±2 cot t (dx/dt = ∓2 / sin²t).
 */
export function squareBoundaryTangent(t: number): Vec2 {
  const c = Math.cos(t);
  const s = Math.sin(t);
  if (Math.abs(c) >= Math.abs(s)) {
    const signC = c >= 0 ? 1 : -1;
    return [0, (signC * 2) / (c * c)];
  }
  const signS = s >= 0 ? 1 : -1;
  return [(-signS * 2) / (s * s), 0];
}

/** Evaluates the homotopy H(s, t) for s ∈ [0, 1], t ∈ [0, 2π]. */
export function evalHomotopy(presetId: HomotopyPresetId, s: number, t: number): Vec2 {
  const c = Math.cos(t);
  const sn = Math.sin(t);
  switch (presetId) {
    case 'circle-to-square': {
      const [sx, sy] = squareBoundaryPoint(t);
      return [(1 - s) * c + s * sx, (1 - s) * sn + s * sy];
    }
    case 'circle-radii': {
      const r = 1 + s;
      return [r * c, r * sn];
    }
    case 'off-origin-contract': {
      const r = 1 - s;
      if (r === 0) return [2.5, 0];
      return [2.5 + r * c, r * sn];
    }
    case 'illegal-shrink': {
      const r = 1 - s;
      if (r === 0) return [0, 0];
      return [r * c, r * sn];
    }
  }
}

/** Evaluates the t-derivative ∂_t H(s, t) along γ_s(t) = H(s, t). */
export function evalHomotopyTangentT(presetId: HomotopyPresetId, s: number, t: number): Vec2 {
  const dc = -Math.sin(t);
  const dsn = Math.cos(t);
  switch (presetId) {
    case 'circle-to-square': {
      const [dsx, dsy] = squareBoundaryTangent(t);
      return [(1 - s) * dc + s * dsx, (1 - s) * dsn + s * dsy];
    }
    case 'circle-radii': {
      const r = 1 + s;
      return [r * dc, r * dsn];
    }
    case 'off-origin-contract': {
      const r = 1 - s;
      return [r * dc, r * dsn];
    }
    case 'illegal-shrink': {
      const r = 1 - s;
      return [r * dc, r * dsn];
    }
  }
}

/** Exact minimum Euclidean distance from the curve γ_s([0, 2π]) to the origin (0, 0). */
export function minDistToOrigin(presetId: HomotopyPresetId, s: number): number {
  const sc = Math.min(1, Math.max(0, s));
  switch (presetId) {
    case 'circle-to-square':
      // ‖H(s, t)‖₂ = (1 − s) + s · (2 / max(|cos t|, |sin t|)) ≥ 1 + s, attained at t ∈ {0, π/2, π, 3π/2}
      return 1 + sc;
    case 'circle-radii':
      return 1 + sc;
    case 'off-origin-contract':
      // Closest point to origin on circle of radius (1 − s) centred at (2.5, 0) is (2.5 − (1 − s), 0)
      return 2.5 - (1 - sc);
    case 'illegal-shrink':
      return Math.max(0, 1 - sc);
  }
}

/** Exact global minimum distance from the entire homotopy image H([0, 1] × [0, 2π]) to the origin. */
export function globalMinDistToOrigin(presetId: HomotopyPresetId): number {
  switch (presetId) {
    case 'circle-to-square':
      return 1;
    case 'circle-radii':
      return 1;
    case 'off-origin-contract':
      return 1.5;
    case 'illegal-shrink':
      return 0;
  }
}

/** Whether the curve γ_s lies strictly inside U = ℝ² \ {0} (above ORIGIN_TOL). */
export function curveInDomain(presetId: HomotopyPresetId, s: number): boolean {
  return minDistToOrigin(presetId, s) > ORIGIN_TOL;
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
export function gaussLegendre(f: (t: number) => number, a: number, b: number, n = 16): number {
  if (a === b) return 0;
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
 * Computes ∫_{γ_s} ω · ds numerically for the given homotopy preset at parameter s ∈ [0, 1].
 * Splits [0, 2π] at the square corner angles {π/4, 3π/4, 5π/4, 7π/4} so every subinterval is C^∞.
 * Returns NaN if γ_s hits (0, 0) ∉ U (within ORIGIN_TOL).
 */
export function angleFieldIntegral(presetId: HomotopyPresetId, s: number, subintervalsPerArc = 12): number {
  if (!curveInDomain(presetId, s)) return NaN;
  const knots = [0, Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4, 2 * Math.PI];
  const integrand = (t: number) => {
    const [x, y] = evalHomotopy(presetId, s, t);
    const [dx, dy] = evalHomotopyTangentT(presetId, s, t);
    const [wx, wy] = angleField(x, y);
    return wx * dx + wy * dy;
  };
  let total = 0;
  for (let i = 0; i < knots.length - 1; i++) {
    total += gaussLegendre(integrand, knots[i], knots[i + 1], subintervalsPerArc);
  }
  return total;
}

/** Samples closed curve γ_s(t) over t ∈ [0, 2π] with `steps` segments (returns `steps + 1` points). */
export function sampleCurve(presetId: HomotopyPresetId, s: number, steps = 160): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (2 * Math.PI * i) / steps;
    pts.push(evalHomotopy(presetId, s, t));
  }
  return pts;
}

export interface GridQuadCell {
  i: number;
  j: number;
  /** Four vertices [H(s_i, t_j), H(s_i, t_{j+1}), H(s_{i+1}, t_{j+1}), H(s_{i+1}, t_j)]. */
  vertices: readonly [Vec2, Vec2, Vec2, Vec2];
  /** Centroid of the four vertices. */
  center: Vec2;
  /** Minimal ball radius centred at `center` that encloses all four vertices (with 8% padding). */
  ballRadius: number;
  /** True iff the enclosing ball B(center, ballRadius) avoids the origin (0, 0). */
  ballInDomain: boolean;
}

export interface HomotopyGrid {
  m: number;
  k: number;
  sValues: number[];
  tValues: number[];
  /** Vertex array vertices[i][j] = H(s_i, t_j) for 0 ≤ i ≤ m, 0 ≤ j ≤ k. */
  vertices: Vec2[][];
  /** Closed polygonal curves π_i = [H(s_i, t_0), ..., H(s_i, t_k)]. */
  polygons: Vec2[][];
  /** All m · k quadrilateral cells between consecutive polygonal curves π_i and π_{i+1}. */
  cells: GridQuadCell[];
  /** True iff every enclosing ball of every cell stays strictly inside U = ℝ² \ {0}. */
  allBallsInDomain: boolean;
}

/**
 * Builds the discrete homotopy grid H(s_i, t_j) (s_i = i/m, t_j = 2π j/k) for visualizing
 * the Lebesgue-ball & polygonal telescoping proof of Theorem 8.5.4.
 */
export function homotopyGrid(presetId: HomotopyPresetId, m = 4, k = 12): HomotopyGrid {
  const sValues: number[] = [];
  const tValues: number[] = [];
  for (let i = 0; i <= m; i++) sValues.push(i / m);
  for (let j = 0; j <= k; j++) tValues.push((2 * Math.PI * j) / k);

  const vertices: Vec2[][] = [];
  for (let i = 0; i <= m; i++) {
    const row: Vec2[] = [];
    for (let j = 0; j <= k; j++) {
      row.push(evalHomotopy(presetId, sValues[i], tValues[j]));
    }
    vertices.push(row);
  }

  const cells: GridQuadCell[] = [];
  let allBallsInDomain = true;
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < k; j++) {
      const v00 = vertices[i][j];
      const v01 = vertices[i][j + 1];
      const v11 = vertices[i + 1][j + 1];
      const v10 = vertices[i + 1][j];
      const cx = 0.25 * (v00[0] + v01[0] + v11[0] + v10[0]);
      const cy = 0.25 * (v00[1] + v01[1] + v11[1] + v10[1]);
      const maxD = Math.max(
        Math.hypot(v00[0] - cx, v00[1] - cy),
        Math.hypot(v01[0] - cx, v01[1] - cy),
        Math.hypot(v11[0] - cx, v11[1] - cy),
        Math.hypot(v10[0] - cx, v10[1] - cy),
      );
      const ballRadius = maxD * 1.08 + 1e-4;
      const distCenter = Math.hypot(cx, cy);
      const ballInDomain = distCenter > ballRadius + 1e-4;
      if (!ballInDomain) allBallsInDomain = false;
      cells.push({
        i,
        j,
        vertices: [v00, v01, v11, v10],
        center: [cx, cy],
        ballRadius,
        ballInDomain,
      });
    }
  }

  return {
    m,
    k,
    sValues,
    tValues,
    vertices,
    polygons: vertices,
    cells,
    allBallsInDomain,
  };
}

/**
 * Evaluates the explicit Poincaré potential on a ball centred at (x0, y0) (Theorem 8.5.2):
 *   φ(x, y) = ∫_{x₀}^{x} P(u, y₀) du + ∫_{y₀}^{y} Q(x, v) dv.
 */
export function poincarePotentialOnBall(
  P: (x: number, y: number) => number,
  Q: (x: number, y: number) => number,
  x0: number,
  y0: number,
  x: number,
  y: number,
  subintervals = 24,
): number {
  const horizontal = gaussLegendre((u) => P(u, y0), x0, x, subintervals);
  const vertical = gaussLegendre((v) => Q(x, v), y0, y, subintervals);
  return horizontal + vertical;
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
  if (!Number.isFinite(x)) return 'לא מוגדר';
  if (Math.abs(x) < 1e-5) return '0';
  const k = x / Math.PI;
  const nearest = Math.round(k);
  if (nearest !== 0 && Math.abs(k - nearest) < 1e-4) {
    if (nearest === 1) return `π (≈ ${fmtNum(x, 3)})`;
    if (nearest === -1) return `−π (≈ ${fmtNum(x, 3)})`;
    return `${fmtNum(nearest, 0)}π (≈ ${fmtNum(x, 3)})`;
  }
  return fmtNum(x, 3);
}
