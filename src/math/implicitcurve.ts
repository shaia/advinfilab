/**
 * MODEL SPECIFICATION
 *
 * System:        four implicit plane curves F(x, y) = 0 (lesson 7.3):
 *                  circle   x² + y² − 1 = 0          (unit circle; vertical tangents at (±1, 0))
 *                  ellipse  x² + xy + y² − 3 = 0     (tilted ellipse; vertical tangents at (2, −1), (−2, 1))
 *                  folium   x³ + y³ − 3xy = 0        (folium of Descartes; self-intersection at (0, 0), vertical tangent at (2^(2/3), 2^(1/3)))
 *                  cubic    y³ − x = 0               (inflection at (0, 0): F_y = 0, yet continuous g(x) = x^(1/3) exists)
 * Parameter:     normalized u ∈ [0, 1] tracing each curve smoothly through all regular and singular points:
 *                  circle:   (cos 2πu, sin 2πu)
 *                  ellipse:  (2 cos 2πu, −cos 2πu + √3 sin 2πu), so F_y = 2√3 sin 2πu
 *                  folium:   φ = π/4 + (2u − 1)·1.24, x = 3 sin φ cos²φ / (cos³φ + sin³φ), y = 3 sin²φ cos φ / (cos³φ + sin³φ)
 *                  cubic:    s = −1.2 + 2.4 u, (s³, s)
 * Derivatives:   at every point with F_y ≠ 0, closed-form implicit derivatives from the chain rule:
 *                  g'(x)  = −F_x / F_y
 *                  g''(x) = −(F_xx F_y² − 2 F_xy F_x F_y + F_yy F_x²) / F_y³
 * Local box:     U × V = [x₀ − r_x, x₀ + r_x] × [y₀ − r_y, y₀ + r_y] with r_y = r and r_x adapted to |g'(x₀)|.
 *                Because every preset is degree ≤ 3 in y, real roots of F(x, ·) = 0 are computed in closed form
 *                (quadratic / Cardano / Viète), classifying U × V into:
 *                  'valid'           unique C¹ branch y = g(x) on U into V with F_y ≠ 0 throughout
 *                  'continuous-only' unique continuous branch y = g(x) on U into V, but F_y = 0 on the branch (cubic at 0)
 *                  'invalid'         multiple branches in U × V, fold / vertical tangent, or curve exits through top/bottom
 * Ignored:       IEEE rounding (relative 1e-12).
 * Valid when:    0 ≤ u ≤ 1, 0.1 ≤ r ≤ 1.2.
 *
 * Drives the figure of lesson 7.3 (ImplicitCurve).
 */

import { fmtNum } from './contraction';

export { fmtNum };

export type PresetId = 'circle' | 'ellipse' | 'folium' | 'cubic';
export type SingularKind = 'vertical' | 'singular' | 'inflection';
export type BoxStatus = 'valid' | 'continuous-only' | 'invalid';
export type BoxReason = 'ok' | 'vertical-tangent' | 'non-unique' | 'exits-vertical' | 'continuous-not-c1';

export interface SingularPoint {
  u: number;
  x: number;
  y: number;
  kind: SingularKind;
}

export interface CurvePointEval {
  u: number;
  x: number;
  y: number;
  F: number;
  Fx: number;
  Fy: number;
  Fxx: number;
  Fxy: number;
  Fyy: number;
  /** g'(x₀) = −F_x / F_y, or NaN when |F_y| < 1e-9 */
  g1: number;
  /** g''(x₀), or NaN when |F_y| < 1e-9 */
  g2: number;
  /** true when |F_y| ≥ 1e-3 */
  regular: boolean;
}

export interface LocalBox {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
  rx: number;
  ry: number;
  status: BoxStatus;
  reason: BoxReason;
  /** [x, g(x)] along the unique branch in U × V when status !== 'invalid' */
  branch: [number, number][];
}

export interface Preset {
  id: PresetId;
  formula: string;
  bound: number;
  F: (x: number, y: number) => number;
  Fx: (x: number, y: number) => number;
  Fy: (x: number, y: number) => number;
  Fxx: (x: number, y: number) => number;
  Fxy: (x: number, y: number) => number;
  Fyy: (x: number, y: number) => number;
  /** point (x(u), y(u)) on the curve F(x, y) = 0 for u ∈ [0, 1] */
  point: (u: number) => [number, number];
  /** exact real roots y of F(x, y) = 0, sorted ascending */
  rootsForX: (x: number) => number[];
  /** critical x-values to include when testing a local box U × V */
  criticalXs: number[];
  /** points on the curve (within u ∈ [0, 1]) where F_y = 0 */
  singularPoints: SingularPoint[];
}

export const U_MIN = 0;
export const U_MAX = 1;
export const R_MIN = 0.1;
export const R_MAX = 1.2;

const SQRT3 = Math.sqrt(3);
const FOLIUM_HALF = 1.24;
const FOLIUM_PHI_MIN = Math.PI / 4 - FOLIUM_HALF;
const FOLIUM_PHI_SPAN = 2 * FOLIUM_HALF;
const FOLIUM_X_VERT = 2 ** (2 / 3);
const FOLIUM_Y_VERT = 2 ** (1 / 3);

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Exact real roots of y³ − 3xy + x³ = 0, sorted ascending. */
export function foliumRootsForX(x: number): number[] {
  if (Math.abs(x) < 1e-12) return [0];
  const p = -3 * x;
  const q = x * x * x;
  const disc = (q * q) / 4 + (p / 3) ** 3; // x³(x³/4 − 1)
  if (disc > 1e-12) {
    const s = Math.sqrt(disc);
    return [Math.cbrt(-q / 2 + s) + Math.cbrt(-q / 2 - s)];
  }
  if (Math.abs(disc) <= 1e-12) {
    // x = 2^(2/3): double root 2^(1/3), single root −2·2^(1/3)
    const r = Math.cbrt(q / 2); // = 2^(1/3)
    return [-2 * r, r];
  }
  // 0 < x < 2^(2/3): three distinct real roots via Viète's formula
  const amp = 2 * Math.sqrt(x);
  const cos3a = clamp(-0.5 * x * Math.sqrt(x), -1, 1);
  const a = Math.acos(cos3a) / 3;
  const roots = [
    amp * Math.cos(a),
    amp * Math.cos(a - (2 * Math.PI) / 3),
    amp * Math.cos(a - (4 * Math.PI) / 3),
  ];
  roots.sort((u, v) => u - v);
  return roots;
}

const foliumU = (phi: number) => (phi - FOLIUM_PHI_MIN) / FOLIUM_PHI_SPAN;

export const PRESETS: Record<PresetId, Preset> = {
  circle: {
    id: 'circle',
    formula: 'x² + y² − 1 = 0',
    bound: 1.5,
    F: (x, y) => x * x + y * y - 1,
    Fx: (x) => 2 * x,
    Fy: (_x, y) => 2 * y,
    Fxx: () => 2,
    Fxy: () => 0,
    Fyy: () => 2,
    point: (u) => {
      const th = 2 * Math.PI * u;
      return [Math.cos(th), Math.sin(th)];
    },
    rootsForX: (x) => {
      const d = 1 - x * x;
      if (d < -1e-12) return [];
      if (d <= 1e-12) return [0];
      const s = Math.sqrt(d);
      return [-s, s];
    },
    criticalXs: [-1, 1],
    singularPoints: [
      { u: 0, x: 1, y: 0, kind: 'vertical' },
      { u: 0.5, x: -1, y: 0, kind: 'vertical' },
    ],
  },
  ellipse: {
    id: 'ellipse',
    formula: 'x² + xy + y² − 3 = 0',
    bound: 2.4,
    F: (x, y) => x * x + x * y + y * y - 3,
    Fx: (x, y) => 2 * x + y,
    Fy: (x, y) => x + 2 * y,
    Fxx: () => 2,
    Fxy: () => 1,
    Fyy: () => 2,
    point: (u) => {
      const th = 2 * Math.PI * u;
      const c = Math.cos(th);
      const s = Math.sin(th);
      return [2 * c, -c + SQRT3 * s];
    },
    rootsForX: (x) => {
      const disc = 12 - 3 * x * x;
      if (disc < -1e-12) return [];
      if (disc <= 1e-12) return [-x / 2];
      const s = Math.sqrt(disc);
      return [(-x - s) / 2, (-x + s) / 2];
    },
    criticalXs: [-2, 2],
    singularPoints: [
      { u: 0, x: 2, y: -1, kind: 'vertical' },
      { u: 0.5, x: -2, y: 1, kind: 'vertical' },
    ],
  },
  folium: {
    id: 'folium',
    formula: 'x³ + y³ − 3xy = 0',
    bound: 2.2,
    F: (x, y) => x * x * x + y * y * y - 3 * x * y,
    Fx: (x, y) => 3 * x * x - 3 * y,
    Fy: (x, y) => 3 * y * y - 3 * x,
    Fxx: (x) => 6 * x,
    Fxy: () => -3,
    Fyy: (_x, y) => 6 * y,
    point: (u) => {
      const phi = FOLIUM_PHI_MIN + u * FOLIUM_PHI_SPAN;
      const c = Math.cos(phi);
      const s = Math.sin(phi);
      const den = c * c * c + s * s * s;
      return [(3 * s * c * c) / den, (3 * s * s * c) / den];
    },
    rootsForX: foliumRootsForX,
    criticalXs: [0, FOLIUM_X_VERT],
    singularPoints: [
      { u: foliumU(0), x: 0, y: 0, kind: 'singular' },
      { u: foliumU(Math.atan(2 ** (-1 / 3))), x: FOLIUM_X_VERT, y: FOLIUM_Y_VERT, kind: 'vertical' },
      { u: foliumU(Math.PI / 2), x: 0, y: 0, kind: 'singular' },
    ],
  },
  cubic: {
    id: 'cubic',
    formula: 'y³ − x = 0',
    bound: 2.0,
    F: (x, y) => y * y * y - x,
    Fx: () => -1,
    Fy: (_x, y) => 3 * y * y,
    Fxx: () => 0,
    Fxy: () => 0,
    Fyy: (_x, y) => 6 * y,
    point: (u) => {
      const s = -1.2 + 2.4 * u;
      return [s * s * s, s];
    },
    rootsForX: (x) => [Math.cbrt(x)],
    criticalXs: [0],
    singularPoints: [{ u: 0.5, x: 0, y: 0, kind: 'inflection' }],
  },
};

export const PRESET_IDS: PresetId[] = ['circle', 'ellipse', 'folium', 'cubic'];

/** Evaluate F, its first and second partials, and implicit derivatives g', g'' at parameter u. */
export function evalAt(pr: Preset, u: number): CurvePointEval {
  const uc = clamp(u, U_MIN, U_MAX);
  const [x, y] = pr.point(uc);
  const F = pr.F(x, y);
  const Fx = pr.Fx(x, y);
  const Fy = pr.Fy(x, y);
  const Fxx = pr.Fxx(x, y);
  const Fxy = pr.Fxy(x, y);
  const Fyy = pr.Fyy(x, y);
  const regular = Math.abs(Fy) >= 1e-3;
  if (Math.abs(Fy) < 1e-9) {
    return { u: uc, x, y, F, Fx, Fy, Fxx, Fxy, Fyy, g1: NaN, g2: NaN, regular: false };
  }
  const g1 = -Fx / Fy;
  const g2 = -(Fxx * Fy * Fy - 2 * Fxy * Fx * Fy + Fyy * Fx * Fx) / (Fy * Fy * Fy);
  return { u: uc, x, y, F, Fx, Fy, Fxx, Fxy, Fyy, g1, g2, regular };
}

/** First-order tangent line approximation y₀ + g'(x₀)(x − x₀). */
export function tangentY(ev: CurvePointEval, x: number): number {
  if (!Number.isFinite(ev.g1)) return NaN;
  return ev.y + ev.g1 * (x - ev.x);
}

/** Second-order osculating parabola y₀ + g'(x₀)(x − x₀) + ½ g''(x₀)(x − x₀)². */
export function osculatingY(ev: CurvePointEval, x: number): number {
  if (!Number.isFinite(ev.g1) || !Number.isFinite(ev.g2)) return NaN;
  const dx = x - ev.x;
  return ev.y + ev.g1 * dx + 0.5 * ev.g2 * dx * dx;
}

/**
 * Construct and test the local rectangle U × V around (x₀, y₀) at scale r:
 *   r_y = r,  r_x = clamp(r / max(1, 2|g'(x₀)|), 0.08 r, r)  (or 0.45 r when F_y ≈ 0).
 * Tests exact roots of F(x, ·) = 0 across U to decide whether U × V defines a unique C¹ implicit function y = g(x).
 */
export function checkRectangle(pr: Preset, ev: CurvePointEval, r: number): LocalBox {
  const rc = clamp(r, R_MIN, R_MAX);
  const ry = rc;
  const rx =
    Math.abs(ev.Fy) > 1e-4 && Number.isFinite(ev.g1)
      ? clamp(rc / Math.max(1, 2 * Math.abs(ev.g1)), 0.08 * rc, rc)
      : 0.45 * rc;
  const xmin = ev.x - rx;
  const xmax = ev.x + rx;
  const ymin = ev.y - ry;
  const ymax = ev.y + ry;

  const N = 80;
  const xs: number[] = [];
  for (let i = 0; i <= N; i++) xs.push(xmin + (i / N) * (xmax - xmin));
  for (const cx of pr.criticalXs) {
    if (cx > xmin + 1e-9 && cx < xmax - 1e-9) {
      xs.push(cx);
      // probe tightly on both sides of a critical x (catches folium loop branches near 0 and vertical folds)
      const eps = Math.min(1e-3, 0.02 * rx);
      if (cx - eps > xmin) xs.push(cx - eps);
      if (cx + eps < xmax) xs.push(cx + eps);
    }
  }
  xs.sort((a, b) => a - b);

  let hasEmpty = false;
  let hasMultiple = false;
  let hasZeroFy = Math.abs(ev.Fy) < 1e-4;
  let hasSingularOrigin = false;
  for (const sp of pr.singularPoints) {
    if (sp.x >= xmin - 1e-9 && sp.x <= xmax + 1e-9 && sp.y >= ymin - 1e-9 && sp.y <= ymax + 1e-9) {
      hasZeroFy = true;
      if (sp.kind === 'singular') hasSingularOrigin = true;
    }
  }

  let firstSign = 0;
  const branch: [number, number][] = [];
  for (const x of xs) {
    const inV = pr.rootsForX(x).filter((y) => y >= ymin - 1e-9 && y <= ymax + 1e-9);
    if (inV.length === 0) {
      hasEmpty = true;
    } else if (inV.length > 1) {
      hasMultiple = true;
    } else {
      const y = inV[0];
      branch.push([x, y]);
      const fy = pr.Fy(x, y);
      if (Math.abs(fy) < 1e-4) {
        hasZeroFy = true;
      } else {
        const sg = fy > 0 ? 1 : -1;
        if (firstSign === 0) firstSign = sg;
        else if (sg !== firstSign) hasZeroFy = true;
      }
    }
  }

  if (hasMultiple || hasEmpty) {
    const reason: BoxReason = hasSingularOrigin
      ? 'non-unique'
      : hasZeroFy
        ? 'vertical-tangent'
        : hasMultiple
          ? 'non-unique'
          : 'exits-vertical';
    return { xmin, xmax, ymin, ymax, rx, ry, status: 'invalid', reason, branch: [] };
  }
  if (hasZeroFy) {
    return { xmin, xmax, ymin, ymax, rx, ry, status: 'continuous-only', reason: 'continuous-not-c1', branch };
  }
  return { xmin, xmax, ymin, ymax, rx, ry, status: 'valid', reason: 'ok', branch };
}

/** Find the parameter u ∈ [0, 1] whose point on the curve is closest to (wx, wy). */
export function nearestParameter(pr: Preset, wx: number, wy: number, samples = 360): number {
  let bestU = 0;
  let bestD2 = Infinity;
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const [x, y] = pr.point(u);
    const d2 = (x - wx) * (x - wx) + (y - wy) * (y - wy);
    if (d2 < bestD2) {
      bestD2 = d2;
      bestU = u;
    }
  }
  // local golden-section refinement around bestU
  let lo = Math.max(0, bestU - 1 / samples);
  let hi = Math.min(1, bestU + 1 / samples);
  const phi = (Math.sqrt(5) - 1) / 2;
  const dist2 = (u: number) => {
    const [x, y] = pr.point(u);
    return (x - wx) * (x - wx) + (y - wy) * (y - wy);
  };
  for (let k = 0; k < 24; k++) {
    const a = hi - phi * (hi - lo);
    const b = lo + phi * (hi - lo);
    if (dist2(a) < dist2(b)) hi = b;
    else lo = a;
  }
  return Math.round(((lo + hi) / 2) * 200) / 200;
}
