/**
 * MODEL SPECIFICATION
 *
 * System:        four C¹ maps f = (f₁, f₂) : U ⊆ ℝ² → ℝ² illustrating functional dependence and Jacobian rank
 *                (lesson 7.7):
 *                  parab   f(x, y) = (x + y, (x + y)²)           rank J_f ≡ 1 on ℝ²; collapses ℝ² onto v = u²
 *                  circle  f(x, y) = (x/r, y/r), r = √(x²+y²)    rank J_f ≡ 1 on ℝ² ∖ {0}; collapses onto u² + v² = 1
 *                  indep   f(x, y) = (x + y, x² − y²)            det J_f = −2(x + y); rank 2 off x + y = 0, 2D image
 *                  drop    f(x, y) = (x, xy)                     det J_f = x; rank 1 on x = 0, rank 2 elsewhere (no dependence near 0)
 *
 * Mathematics:   Every value f(x, y), Jacobian matrix J_f(x, y), determinant det J_f(x, y) and rank rank J_f(x, y)
 *                is given in exact closed form. The figure samples finitely many grid lines and points in the ball
 *                B(p, δ) to illustrate 1D collapse vs 2D area: visual evidence, never a proof (proved in lesson 7.7).
 * Valid when:    x, y ∈ [−1.2, 1.2], δ ∈ [0.05, 0.5]; for `circle`, (x, y) ≠ (0, 0).
 *
 * Drives the figure of lesson 7.7 (FuncDependence).
 */

import { fmtNum } from './contraction';

export { fmtNum };

export type PresetId = 'parab' | 'circle' | 'indep' | 'drop';
export type Mat2 = [[number, number], [number, number]];

export interface Preset {
  id: PresetId;
  /** LTR formula printed in buttons and legend */
  formula: string;
  /** LTR domain label */
  domain: string;
  /** true when the origin is outside the domain */
  excludeOrigin?: boolean;
  /** viewport in the image plane (u, v) */
  uRange: [number, number];
  vRange: [number, number];
  /** f(x, y) = [u, v], or [NaN, NaN] outside the domain */
  f: (x: number, y: number) => [number, number];
  /** exact 2×2 Jacobian J_f(x, y) = [[∂f₁/∂x, ∂f₁/∂y], [∂f₂/∂x, ∂f₂/∂y]] */
  jacobian: (x: number, y: number) => Mat2;
  /** exact det J_f(x, y) */
  det: (x: number, y: number) => number;
  /** exact rank of J_f(x, y): 0, 1, 2, or NaN outside domain */
  rank: (x: number, y: number) => number;
  /** Hebrew/LTR explanation of dependence at (x, y) */
  relation: (x: number, y: number) => string;
  /** optional 1D target curve onto which the entire domain collapses */
  collapsedCurve?: () => [number, number][];
}

export const X_MIN = -1.2;
export const X_MAX = 1.2;
export const Y_MIN = -1.2;
export const Y_MAX = 1.2;
export const DELTA_MIN = 0.05;
export const DELTA_MAX = 0.5;
export const DOMAIN_LIM = 1.5;

const ORIGIN_EPS = 1e-9;

export function det2x2(J: Mat2): number {
  return J[0][0] * J[1][1] - J[0][1] * J[1][0];
}

/** Numerical rank of a 2×2 matrix, used to cross-check exact closed-form ranks. */
export function matrixRank2x2(J: Mat2, eps = 1e-9): 0 | 1 | 2 {
  const [[a, b], [c, d]] = J;
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c) || !Number.isFinite(d)) return 0;
  const maxEntry = Math.max(Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d));
  if (maxEntry <= eps) return 0;
  if (Math.abs(a * d - b * c) > eps * maxEntry * maxEntry) return 2;
  return 1;
}

export const PRESETS: Record<PresetId, Preset> = {
  parab: {
    id: 'parab',
    formula: '(x + y, (x + y)²)',
    domain: 'ℝ²',
    uRange: [-2.6, 2.6],
    vRange: [-0.8, 4.4],
    f: (x, y) => {
      const s = x + y;
      return [s, s * s];
    },
    jacobian: (x, y) => {
      const t = 2 * (x + y);
      return [
        [1, 1],
        [t, t],
      ];
    },
    det: () => 0,
    rank: () => 1,
    relation: () => 'v = u² (תלות גלובלית: F(u, v) = v − u², ∇F ≠ 0)',
    collapsedCurve: () => {
      const pts: [number, number][] = [];
      for (let i = 0; i <= 160; i++) {
        const u = -2.2 + (4.4 * i) / 160;
        pts.push([u, u * u]);
      }
      return pts;
    },
  },
  circle: {
    id: 'circle',
    formula: '(x/r, y/r)',
    domain: 'ℝ² ∖ {(0, 0)}',
    excludeOrigin: true,
    uRange: [-1.5, 1.5],
    vRange: [-1.5, 1.5],
    f: (x, y) => {
      const r = Math.hypot(x, y);
      if (r < ORIGIN_EPS) return [NaN, NaN];
      return [x / r, y / r];
    },
    jacobian: (x, y) => {
      const r2 = x * x + y * y;
      const r = Math.sqrt(r2);
      if (r < ORIGIN_EPS)
        return [
          [NaN, NaN],
          [NaN, NaN],
        ];
      const r3 = r2 * r;
      return [
        [(y * y) / r3, (-x * y) / r3],
        [(-x * y) / r3, (x * x) / r3],
      ];
    },
    det: (x, y) => (Math.hypot(x, y) < ORIGIN_EPS ? NaN : 0),
    rank: (x, y) => (Math.hypot(x, y) < ORIGIN_EPS ? NaN : 1),
    relation: (x, y) =>
      Math.hypot(x, y) < ORIGIN_EPS
        ? 'הראשית מחוץ לתחום ℝ² ∖ {(0, 0)}'
        : 'u² + v² = 1 (תלות: F(u, v) = u² + v² − 1 על ℝ² ∖ {0})',
    collapsedCurve: () => {
      const pts: [number, number][] = [];
      for (let i = 0; i <= 160; i++) {
        const th = (2 * Math.PI * i) / 160;
        pts.push([Math.cos(th), Math.sin(th)]);
      }
      return pts;
    },
  },
  indep: {
    id: 'indep',
    formula: '(x + y, x² − y²)',
    domain: 'ℝ²',
    uRange: [-2.6, 2.6],
    vRange: [-2.6, 2.6],
    f: (x, y) => [x + y, x * x - y * y],
    jacobian: (x, y) => [
      [1, 1],
      [2 * x, -2 * y],
    ],
    det: (x, y) => -2 * (x + y),
    rank: (x, y) => (Math.abs(x + y) <= ORIGIN_EPS ? 1 : 2),
    relation: (x, y) =>
      Math.abs(x + y) <= 1e-6
        ? 'דרגה 1 על הישר x + y = 0, אך דרגה 2 בכל סביבה — אין תלות'
        : 'דרגה 2 (התמונה מכסה תחום דו-ממדי) — אין תלות',
  },
  drop: {
    id: 'drop',
    formula: '(x, xy)',
    domain: 'ℝ²',
    uRange: [-1.8, 1.8],
    vRange: [-1.8, 1.8],
    f: (x, y) => [x, x * y],
    jacobian: (x, y) => [
      [1, 0],
      [y, x],
    ],
    det: (x) => x,
    rank: (x) => (Math.abs(x) <= ORIGIN_EPS ? 1 : 2),
    relation: (x) =>
      Math.abs(x) <= 1e-6
        ? 'דרגה 1 על הציר x = 0, אך דרגה 2 בכל סביבה — אין תלות'
        : 'דרגה 2 (התמונה מכסה תחום דו-ממדי) — אין תלות',
  },
};

export const PRESET_IDS: PresetId[] = ['parab', 'circle', 'indep', 'drop'];

export interface PointEval {
  valid: boolean;
  f: [number, number];
  J: Mat2;
  det: number;
  rank: number;
  relation: string;
}

export function evaluateAt(id: PresetId, x: number, y: number): PointEval {
  const pr = PRESETS[id];
  const f = pr.f(x, y);
  const J = pr.jacobian(x, y);
  const det = pr.det(x, y);
  const rank = pr.rank(x, y);
  const valid = Number.isFinite(f[0]) && Number.isFinite(f[1]) && Number.isFinite(rank);
  return { valid, f, J, det, rank, relation: pr.relation(x, y) };
}

/** Sample points on the circle ∂B((x0, y0), delta). */
export function sampleBallBoundary(x0: number, y0: number, delta: number, n = 96): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const th = (2 * Math.PI * i) / n;
    pts.push([x0 + delta * Math.cos(th), y0 + delta * Math.sin(th)]);
  }
  return pts;
}

/** Map a list of domain points through f, breaking segments near the origin when excluded. */
export function mapPolyline(pr: Preset, pts: readonly [number, number][]): [number, number][][] {
  const minR = pr.excludeOrigin ? 0.03 : 0;
  const segs: [number, number][][] = [];
  let cur: [number, number][] = [];
  for (const [x, y] of pts) {
    if (minR > 0 && Math.hypot(x, y) < minR) {
      if (cur.length > 1) segs.push(cur);
      cur = [];
      continue;
    }
    const [u, v] = pr.f(x, y);
    if (!Number.isFinite(u) || !Number.isFinite(v)) {
      if (cur.length > 1) segs.push(cur);
      cur = [];
      continue;
    }
    cur.push([u, v]);
  }
  if (cur.length > 1) segs.push(cur);
  return segs;
}

/** Sample concentric rings and radial spokes inside B(p, δ) and their images under f. */
export function sampleBallWeb(
  pr: Preset,
  x0: number,
  y0: number,
  delta: number,
  rings = 4,
  spokes = 8,
): { domainCurves: [number, number][][]; imageCurves: [number, number][][] } {
  const domainCurves: [number, number][][] = [];
  const imageCurves: [number, number][][] = [];
  for (let k = 1; k <= rings; k++) {
    const r = (delta * k) / rings;
    const pts = sampleBallBoundary(x0, y0, r, 72);
    domainCurves.push(pts);
    imageCurves.push(...mapPolyline(pr, pts));
  }
  for (let s = 0; s < spokes; s++) {
    const th = (Math.PI * s) / spokes;
    const dx = Math.cos(th);
    const dy = Math.sin(th);
    const pts: [number, number][] = [];
    for (let j = 0; j <= 40; j++) {
      const t = -delta + (2 * delta * j) / 40;
      pts.push([x0 + t * dx, y0 + t * dy]);
    }
    domainCurves.push(pts);
    imageCurves.push(...mapPolyline(pr, pts));
  }
  return { domainCurves, imageCurves };
}

/** Sample a Cartesian grid on [-lim, lim]² and its mapped curves under f. */
export function sampleGrid(
  pr: Preset,
  lim = DOMAIN_LIM,
  coords: readonly number[] = [-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2],
  samples = 80,
): { horizontal: [number, number][][]; vertical: [number, number][][] } {
  const horizontal: [number, number][][] = [];
  const vertical: [number, number][][] = [];
  for (const c of coords) {
    const hPts: [number, number][] = [];
    const vPts: [number, number][] = [];
    for (let i = 0; i <= samples; i++) {
      const t = -lim + (2 * lim * i) / samples;
      hPts.push([t, c]);
      vPts.push([c, t]);
    }
    horizontal.push(...mapPolyline(pr, hPts));
    vertical.push(...mapPolyline(pr, vPts));
  }
  return { horizontal, vertical };
}
