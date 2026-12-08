/**
 * MODEL SPECIFICATION
 *
 * System:        four maps for the Inverse Function Theorem (lesson 7.1):
 *                  polar   P(r, θ) = (r cos θ, r sin θ)           det J = r (singular at r = 0; periodic in θ)
 *                  square  F(x, y) = (x² − y², 2xy)               det J = 4(x² + y²) (singular at 0; 2-to-1 away from 0)
 *                  exp     F(x, y) = (eˣ cos y, eˣ sin y)         det J = e^{2x} > 0 everywhere (periodic in y: period 2π)
 *                  cube    f(x) = x³                              f'(x) = 3x² (singular at 0, yet globally bijective on ℝ)
 * Jacobians:     closed-form Jacobian matrices J_F(a), determinants det J_F(a), and inverse Jacobians
 *                J_{F⁻¹}(F(a)) = J_F(a)⁻¹ whenever det J_F(a) ≠ 0 (computed by exact 2×2 adjugate / determinant, or
 *                1/(3a²) in 1D).
 * Injectivity:   exact radius δ_max(a) such that F is injective on the open ball B(a, δ) iff 0 < δ ≤ δ_max(a):
 *                  polar:  min(|r|, π)   (for δ > |r| the line r = 0 enters B; for δ > π two points differ in θ by 2π)
 *                  square: √(x² + y²)    (z₁² = z₂² ⇔ z₂ = −z₁; B(a, δ) contains a pair {z, −z} with z ≠ 0 iff δ > ‖a‖₂)
 *                  exp:    π             (e^{z₁} = e^{z₂} ⇔ z₁ − z₂ ∈ 2πiℤ; B(a, δ) contains such a pair iff δ > π)
 *                  cube:   ∞             (x³ is strictly increasing on ℝ)
 * Linear image:  L_a(h) = F(a) + J_F(a) h maps the circle ∂B(0, δ) onto an ellipse (degenerate if det J_F(a) = 0).
 * Ignored:       IEEE 754 rounding (relative 1e-12). The figure samples finitely many points on grid lines and ball
 *                boundaries; injectivity and invertibility are proved in the lesson, not by pixels.
 * Valid when:    domain coordinates within each preset's slider bounds and δ > 0.
 *
 * Drives the figures of lesson 7.1 (InverseMap).
 */

import { fmtNum } from './contraction';

export { fmtNum };

export type PresetId = 'polar' | 'square' | 'exp' | 'cube';
export type Vec2 = [number, number];
export type Mat2 = [[number, number], [number, number]];

export interface Box2 {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
}

export interface GridSpec extends Box2 {
  nx: number;
  ny: number;
}

export interface Preset {
  id: PresetId;
  dim: 1 | 2;
  /** full LTR formula */
  formula: string;
  /** concise LTR chip label */
  chip: string;
  /** domain coordinate names, e.g. ['r', 'θ'] or ['x', 'y'] */
  vars: [string, string];
  /** slider bounds for first and second coordinate, and ball radius δ */
  uRange: [number, number];
  vRange: [number, number];
  deltaRange: [number, number];
  /** default starting state for this preset when switched manually */
  defaults: { u: number; v: number; delta: number };
  /** viewport boxes in domain and image panels (equal aspect 1:1 for 2D presets) */
  domainBox: Box2;
  imageBox: Box2;
  /** grid drawn in domain and mapped into image (for 2D presets) */
  grid: GridSpec;
  /** map evaluation F(u, v); for 1D cube, returns [u³, 0] */
  evalMap: (u: number, v: number) => Vec2;
  /** Jacobian matrix J_F(u, v); for 1D cube, [[3u², 0], [0, 0]] */
  jacobian: (u: number, v: number) => Mat2;
  /** determinant det J_F(u, v) (in 1D: f'(u) = 3u²) */
  det: (u: number, v: number) => number;
  /** inverse Jacobian J_F(u, v)⁻¹ if det ≠ 0, else null (in 1D: [[1/(3u²), 0], [0, 0]]) */
  invJacobian: (u: number, v: number) => Mat2 | null;
  /** a distinct point a' ≠ a with F(a') = F(a), or null if a is the unique preimage of F(a) */
  secondPreimage: (u: number, v: number) => Vec2 | null;
  /** supremum of δ ≥ 0 such that F is injective on the open ball B(a, δ) */
  maxInjectiveDelta: (u: number, v: number) => number;
}

export const TWO_PI = 2 * Math.PI;
const DET_EPS = 1e-12;

export function det2(m: Mat2): number {
  return m[0][0] * m[1][1] - m[0][1] * m[1][0];
}

export function inv2(m: Mat2): Mat2 | null {
  const d = det2(m);
  if (Math.abs(d) <= DET_EPS) return null;
  return [
    [m[1][1] / d, -m[0][1] / d],
    [-m[1][0] / d, m[0][0] / d],
  ];
}

export function mul2Vec(m: Mat2, v: Vec2): Vec2 {
  return [m[0][0] * v[0] + m[0][1] * v[1], m[1][0] * v[0] + m[1][1] * v[1]];
}

export function mul2(a: Mat2, b: Mat2): Mat2 {
  return [
    [a[0][0] * b[0][0] + a[0][1] * b[1][0], a[0][0] * b[0][1] + a[0][1] * b[1][1]],
    [a[1][0] * b[0][0] + a[1][1] * b[1][0], a[1][0] * b[0][1] + a[1][1] * b[1][1]],
  ];
}

/** Pick y ± 2π preferring the partner inside [-0.75, 6.75] when possible. */
function periodicPartner(y: number): number {
  if (y + TWO_PI <= 6.75) return y + TWO_PI;
  if (y - TWO_PI >= -0.75) return y - TWO_PI;
  return y <= Math.PI ? y + TWO_PI : y - TWO_PI;
}

export const PRESETS: Record<PresetId, Preset> = {
  polar: {
    id: 'polar',
    dim: 2,
    formula: 'P(r, θ) = (r cos θ, r sin θ)',
    chip: '(r cos θ, r sin θ)',
    vars: ['r', 'θ'],
    uRange: [0, 2],
    vRange: [-0.5, 6.5],
    deltaRange: [0.1, 3.5],
    defaults: { u: 1.2, v: 0.8, delta: 0.45 },
    domainBox: { xmin: -2.25, xmax: 5.25, ymin: -0.75, ymax: 6.75 },
    imageBox: { xmin: -2.8, xmax: 2.8, ymin: -2.8, ymax: 2.8 },
    grid: { xmin: 0.2, xmax: 2.0, ymin: 0, ymax: TWO_PI, nx: 6, ny: 12 },
    evalMap: (r, th) => [r * Math.cos(th), r * Math.sin(th)],
    jacobian: (r, th) => [
      [Math.cos(th), -r * Math.sin(th)],
      [Math.sin(th), r * Math.cos(th)],
    ],
    det: (r) => r,
    invJacobian: (r, th) => {
      if (Math.abs(r) <= DET_EPS) return null;
      const c = Math.cos(th);
      const s = Math.sin(th);
      return [
        [c, s],
        [-s / r, c / r],
      ];
    },
    secondPreimage: (r, th) => {
      if (Math.abs(r) <= 1e-9) return [0, th + 1.5 <= 6.5 ? th + 1.5 : th - 1.5];
      return [r, periodicPartner(th)];
    },
    maxInjectiveDelta: (r) => Math.min(Math.abs(r), Math.PI),
  },
  square: {
    id: 'square',
    dim: 2,
    formula: 'F(x, y) = (x² − y², 2xy)',
    chip: '(x² − y², 2xy)',
    vars: ['x', 'y'],
    uRange: [-1.8, 1.8],
    vRange: [-1.8, 1.8],
    deltaRange: [0.1, 2.0],
    defaults: { u: 1, v: 0, delta: 1.4 },
    domainBox: { xmin: -2.4, xmax: 2.4, ymin: -2.4, ymax: 2.4 },
    imageBox: { xmin: -5.5, xmax: 5.5, ymin: -5.5, ymax: 5.5 },
    grid: { xmin: -1.6, xmax: 1.6, ymin: -1.6, ymax: 1.6, nx: 8, ny: 8 },
    evalMap: (x, y) => [x * x - y * y, 2 * x * y],
    jacobian: (x, y) => [
      [2 * x, -2 * y],
      [2 * y, 2 * x],
    ],
    det: (x, y) => 4 * (x * x + y * y),
    invJacobian: (x, y) => {
      const r2 = x * x + y * y;
      if (4 * r2 <= DET_EPS) return null;
      const inv = 1 / (2 * r2);
      return [
        [x * inv, y * inv],
        [-y * inv, x * inv],
      ];
    },
    secondPreimage: (x, y) => (Math.hypot(x, y) <= 1e-9 ? null : [-x, -y]),
    maxInjectiveDelta: (x, y) => Math.hypot(x, y),
  },
  exp: {
    id: 'exp',
    dim: 2,
    formula: 'F(x, y) = (eˣ cos y, eˣ sin y)',
    chip: '(eˣ cos y, eˣ sin y)',
    vars: ['x', 'y'],
    uRange: [-1.2, 1.2],
    vRange: [-0.5, 6.5],
    deltaRange: [0.1, 3.6],
    defaults: { u: 0, v: 0, delta: 0.6 },
    domainBox: { xmin: -3.75, xmax: 3.75, ymin: -0.75, ymax: 6.75 },
    imageBox: { xmin: -4.2, xmax: 4.2, ymin: -4.2, ymax: 4.2 },
    grid: { xmin: -1.2, xmax: 1.2, ymin: 0, ymax: TWO_PI, nx: 6, ny: 12 },
    evalMap: (x, y) => {
      const ex = Math.exp(x);
      return [ex * Math.cos(y), ex * Math.sin(y)];
    },
    jacobian: (x, y) => {
      const ex = Math.exp(x);
      const c = Math.cos(y);
      const s = Math.sin(y);
      return [
        [ex * c, -ex * s],
        [ex * s, ex * c],
      ];
    },
    det: (x) => Math.exp(2 * x),
    invJacobian: (x, y) => {
      const emx = Math.exp(-x);
      const c = Math.cos(y);
      const s = Math.sin(y);
      return [
        [emx * c, emx * s],
        [-emx * s, emx * c],
      ];
    },
    secondPreimage: (x, y) => [x, periodicPartner(y)],
    maxInjectiveDelta: () => Math.PI,
  },
  cube: {
    id: 'cube',
    dim: 1,
    formula: 'f(x) = x³',
    chip: 'x³',
    vars: ['x', 'y'],
    uRange: [-1.4, 1.4],
    vRange: [0, 0],
    deltaRange: [0.1, 0.8],
    defaults: { u: 0.8, v: 0, delta: 0.35 },
    domainBox: { xmin: -1.6, xmax: 1.6, ymin: -3.2, ymax: 3.2 },
    imageBox: { xmin: -3.2, xmax: 3.2, ymin: -1.6, ymax: 1.6 },
    grid: { xmin: -1.5, xmax: 1.5, ymin: 0, ymax: 0, nx: 6, ny: 1 },
    evalMap: (x) => [x * x * x, 0],
    jacobian: (x) => [
      [3 * x * x, 0],
      [0, 0],
    ],
    det: (x) => 3 * x * x,
    invJacobian: (x) => {
      const d = 3 * x * x;
      if (d <= DET_EPS) return null;
      return [
        [1 / d, 0],
        [0, 0],
      ];
    },
    secondPreimage: () => null,
    maxInjectiveDelta: () => Infinity,
  },
};

export const PRESET_IDS: PresetId[] = ['polar', 'square', 'exp', 'cube'];

/** True iff F restricted to the open ball B(a, δ) is injective (requires δ > 0 and δ ≤ δ_max(a)). */
export function isBallInjective(pr: Preset, u: number, v: number, delta: number): boolean {
  const maxD = pr.maxInjectiveDelta(u, v);
  if (maxD <= 0) return false;
  return delta > 0 && delta <= maxD + 1e-9;
}

/** First-order Taylor approximation L_a(a + h) = F(a) + J_F(a) h. */
export function linearImage(pr: Preset, u: number, v: number, du: number, dv: number): Vec2 {
  const fa = pr.evalMap(u, v);
  const j = pr.jacobian(u, v);
  const step = mul2Vec(j, [du, dv]);
  return [fa[0] + step[0], fa[1] + step[1]];
}

export interface BallSamples {
  domain: Vec2[];
  image: Vec2[];
  linear: Vec2[];
}

/** Sample the boundary circle ∂B(a, δ), its exact image F(∂B), and its linear image F(a) + J_F(a)(∂B(0, δ)). */
export function sampleBallBoundary(pr: Preset, u: number, v: number, delta: number, count = 120): BallSamples {
  const domain: Vec2[] = [];
  const image: Vec2[] = [];
  const linear: Vec2[] = [];
  for (let i = 0; i <= count; i++) {
    const t = (TWO_PI * i) / count;
    const du = delta * Math.cos(t);
    const dv = delta * Math.sin(t);
    const px = u + du;
    const py = v + dv;
    domain.push([px, py]);
    image.push(pr.evalMap(px, py));
    linear.push(linearImage(pr, u, v, du, dv));
  }
  return { domain, image, linear };
}

/** Format a 2×2 matrix as a compact single-line LTR string, e.g. "[[2, 0], [0, 2]]" -> "[ 2, 0 ; 0, 2 ]". */
export function fmtMat2(m: Mat2): string {
  const f = (x: number) => fmtNum(Math.abs(x) < 1e-9 ? 0 : Number(x.toPrecision(3)));
  return `[${f(m[0][0])}, ${f(m[0][1])} ; ${f(m[1][0])}, ${f(m[1][1])}]`;
}
