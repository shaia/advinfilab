/**
 * MODEL SPECIFICATION
 *
 * System:        four smooth real functions f : U → ℝ (U ⊆ ℝ²) around a base point a = (a₁, a₂),
 *                with exact gradient ∇f, symmetric Hessian H_f, and all third partial derivatives (lesson 6.1):
 *                  excos   e^x cos y          at a = (0, 0), U = ℝ²
 *                  exsin   e^x sin y          at a = (0, 0), U = ℝ²
 *                  ln      ln(1 + x + 2y)     at a = (0, 0), U = { (x, y) : 1 + x + 2y > 0 }
 *                  cubic   x³ + xy² − y³      at a = (1, 0), U = ℝ²
 * Taylor poly:   P₁(h) = f(a) + ∇f(a)·h
 *                P₂(h) = f(a) + ∇f(a)·h + ½ hᵀ H_f(a) h
 *                Along the segment [a, a + h] ⊂ U, g(t) = f(a + t h) for t ∈ [0, 1] has exact derivatives:
 *                  g'(t)  = ∇f(a + t h)·h
 *                  g''(t) = hᵀ H_f(a + t h) h = f_xx h₁² + 2 f_xy h₁ h₂ + f_yy h₂²
 *                  g'''(t) = f_xxx h₁³ + 3 f_xxy h₁² h₂ + 3 f_xyy h₁ h₂² + f_yyy h₂³
 * Remainders:    Order 1: f(a + h) − P₁(h) = ½ g''(θ₁) for some θ₁ ∈ (0, 1), c₁ = a + θ₁ h.
 *                Order 2: f(a + h) − P₂(h) = ⅙ g'''(θ₂) for some θ₂ ∈ (0, 1), c₂ = a + θ₂ h.
 *                For `ln`, θ₁ has a closed form; in general θ₁, θ₂ are found by bracketing on 256 subintervals of
 *                [0, 1] and 64 bisection steps (accuracy < 10⁻¹⁴).
 * Bounds:        Rigorous closed-form upper bounds M₂, M₃ on all 2nd / 3rd partial derivatives over the entire
 *                segment [a, a + h]:
 *                  |f(a + h) − P₁(h)| ≤ (M₂ / 2) (|h₁| + |h₂|)²
 *                  |f(a + h) − P₂(h)| ≤ (M₃ / 6) (|h₁| + |h₂|)³
 * Ignored:       IEEE 754 floating-point rounding (~10⁻¹⁵).
 * Valid when:    h₁, h₂ ∈ [−0.8, 0.8] and the entire segment [a, a + h] lies inside U (for `ln`, 1 + h₁ + 2h₂ > 0).
 *
 * Drives the live figure of lesson 6.1 (TaylorSurface).
 */

import { fmtNum } from './contraction';

export { fmtNum };

export type PresetId = 'excos' | 'exsin' | 'ln' | 'cubic';

export interface TaylorPreset {
  id: PresetId;
  /** LTR display formula of f(x, y) */
  formula: string;
  /** LTR display formula of P₂(h) in (h₁, h₂) */
  p2Formula: string;
  /** base point a = (a₁, a₂) */
  base: readonly [number, number];
  /** domain check for a single point (x, y) */
  inDomainPoint: (x: number, y: number) => boolean;
  /** domain check for the entire closed segment [a, a + h] */
  segmentInDomain: (h1: number, h2: number) => boolean;
  /** f(x, y) */
  f: (x: number, y: number) => number;
  /** ∇f(x, y) = [f_x, f_y] */
  grad: (x: number, y: number) => [number, number];
  /** symmetric Hessian [f_xx, f_xy, f_yy] at (x, y) */
  hess: (x: number, y: number) => [number, number, number];
  /** third partial derivatives [f_xxx, f_xxy, f_xyy, f_yyy] at (x, y) */
  third: (x: number, y: number) => [number, number, number, number];
  /** rigorous upper bound M₂ on max_{i,j} |∂_i ∂_j f| over the segment [a, a + h] */
  boundM2: (h1: number, h2: number) => number;
  /** rigorous upper bound M₃ on max_{i,j,k} |∂_i ∂_j ∂_k f| over the segment [a, a + h] */
  boundM3: (h1: number, h2: number) => number;
  /** contour spacing on the upper panel */
  contourStep: number;
  /** colour-shading saturation scale around f(a) */
  scale: number;
}

export const H_MIN = -0.8;
export const H_MAX = 0.8;

const LN_EPS = 1e-4;

export const PRESETS: Record<PresetId, TaylorPreset> = {
  excos: {
    id: 'excos',
    formula: 'eˣ cos y',
    p2Formula: '1 + h₁ + ½h₁² − ½h₂²',
    base: [0, 0],
    inDomainPoint: () => true,
    segmentInDomain: () => true,
    f: (x, y) => Math.exp(x) * Math.cos(y),
    grad: (x, y) => {
      const ex = Math.exp(x);
      return [ex * Math.cos(y), -ex * Math.sin(y)];
    },
    hess: (x, y) => {
      const ex = Math.exp(x);
      const c = ex * Math.cos(y);
      const s = ex * Math.sin(y);
      return [c, -s, -c];
    },
    third: (x, y) => {
      const ex = Math.exp(x);
      const c = ex * Math.cos(y);
      const s = ex * Math.sin(y);
      return [c, -s, -c, s];
    },
    boundM2: (h1) => Math.exp(Math.max(0, h1)),
    boundM3: (h1) => Math.exp(Math.max(0, h1)),
    contourStep: 0.25,
    scale: 1.4,
  },
  exsin: {
    id: 'exsin',
    formula: 'eˣ sin y',
    p2Formula: 'h₂ + h₁h₂',
    base: [0, 0],
    inDomainPoint: () => true,
    segmentInDomain: () => true,
    f: (x, y) => Math.exp(x) * Math.sin(y),
    grad: (x, y) => {
      const ex = Math.exp(x);
      return [ex * Math.sin(y), ex * Math.cos(y)];
    },
    hess: (x, y) => {
      const ex = Math.exp(x);
      const s = ex * Math.sin(y);
      const c = ex * Math.cos(y);
      return [s, c, -s];
    },
    third: (x, y) => {
      const ex = Math.exp(x);
      const s = ex * Math.sin(y);
      const c = ex * Math.cos(y);
      return [s, c, -s, -c];
    },
    boundM2: (h1) => Math.exp(Math.max(0, h1)),
    boundM3: (h1) => Math.exp(Math.max(0, h1)),
    contourStep: 0.25,
    scale: 1.2,
  },
  ln: {
    id: 'ln',
    formula: 'ln(1 + x + 2y)',
    p2Formula: 'h₁ + 2h₂ − ½h₁² − 2h₁h₂ − 2h₂²',
    base: [0, 0],
    inDomainPoint: (x, y) => 1 + x + 2 * y > LN_EPS,
    segmentInDomain: (h1, h2) => 1 + h1 + 2 * h2 > LN_EPS,
    f: (x, y) => {
      const u = 1 + x + 2 * y;
      return u > LN_EPS ? Math.log(u) : NaN;
    },
    grad: (x, y) => {
      const u = 1 + x + 2 * y;
      if (u <= LN_EPS) return [NaN, NaN];
      return [1 / u, 2 / u];
    },
    hess: (x, y) => {
      const u = 1 + x + 2 * y;
      if (u <= LN_EPS) return [NaN, NaN, NaN];
      const u2 = u * u;
      return [-1 / u2, -2 / u2, -4 / u2];
    },
    third: (x, y) => {
      const u = 1 + x + 2 * y;
      if (u <= LN_EPS) return [NaN, NaN, NaN, NaN];
      const u3 = u * u * u;
      return [2 / u3, 4 / u3, 8 / u3, 16 / u3];
    },
    boundM2: (h1, h2) => {
      const umin = Math.min(1, 1 + h1 + 2 * h2);
      return umin > LN_EPS ? 4 / (umin * umin) : Infinity;
    },
    boundM3: (h1, h2) => {
      const umin = Math.min(1, 1 + h1 + 2 * h2);
      return umin > LN_EPS ? 16 / (umin * umin * umin) : Infinity;
    },
    contourStep: 0.35,
    scale: 1.5,
  },
  cubic: {
    id: 'cubic',
    formula: 'x³ + xy² − y³',
    p2Formula: '1 + 3h₁ + 3h₁² + h₂²',
    base: [1, 0],
    inDomainPoint: () => true,
    segmentInDomain: () => true,
    f: (x, y) => x * x * x + x * y * y - y * y * y,
    grad: (x, y) => [3 * x * x + y * y, 2 * x * y - 3 * y * y],
    hess: (x, y) => [6 * x, 2 * y, 2 * x - 6 * y],
    third: () => [6, 0, 2, -6],
    boundM2: (h1, h2) => {
      // linear functions on [a, a + h] attain extrema at the endpoints t = 0 and t = 1
      const [ax, ay] = [1, 0];
      const h0 = [Math.abs(6 * ax), Math.abs(2 * ay), Math.abs(2 * ax - 6 * ay)];
      const bx = ax + h1;
      const by = ay + h2;
      const h1e = [Math.abs(6 * bx), Math.abs(2 * by), Math.abs(2 * bx - 6 * by)];
      return Math.max(...h0, ...h1e);
    },
    boundM3: () => 6,
    contourStep: 0.5,
    scale: 2.5,
  },
};

export const PRESET_IDS: PresetId[] = ['excos', 'exsin', 'ln', 'cubic'];

/** Linear Taylor polynomial P₁(h) = f(a) + ∇f(a)·h. */
export function evalP1(pr: TaylorPreset, h1: number, h2: number): number {
  const [ax, ay] = pr.base;
  const f0 = pr.f(ax, ay);
  const [gx, gy] = pr.grad(ax, ay);
  return f0 + gx * h1 + gy * h2;
}

/** Quadratic Taylor polynomial P₂(h) = f(a) + ∇f(a)·h + ½ hᵀ H_f(a) h. */
export function evalP2(pr: TaylorPreset, h1: number, h2: number): number {
  const [ax, ay] = pr.base;
  const [fxx, fxy, fyy] = pr.hess(ax, ay);
  return evalP1(pr, h1, h2) + 0.5 * (fxx * h1 * h1 + 2 * fxy * h1 * h2 + fyy * h2 * h2);
}

/** 1D restriction g(t) = f(a + t h). */
export function evalG(pr: TaylorPreset, h1: number, h2: number, t: number): number {
  const [ax, ay] = pr.base;
  return pr.f(ax + t * h1, ay + t * h2);
}

/** First derivative g'(t) = ∇f(a + t h)·h. */
export function evalG1(pr: TaylorPreset, h1: number, h2: number, t: number): number {
  const [ax, ay] = pr.base;
  const [gx, gy] = pr.grad(ax + t * h1, ay + t * h2);
  return gx * h1 + gy * h2;
}

/** Second derivative g''(t) = hᵀ H_f(a + t h) h. */
export function evalG2(pr: TaylorPreset, h1: number, h2: number, t: number): number {
  const [ax, ay] = pr.base;
  const [fxx, fxy, fyy] = pr.hess(ax + t * h1, ay + t * h2);
  return fxx * h1 * h1 + 2 * fxy * h1 * h2 + fyy * h2 * h2;
}

/** Third derivative g'''(t) = ∑ ∂_i ∂_j ∂_k f(a + t h) h_i h_j h_k. */
export function evalG3(pr: TaylorPreset, h1: number, h2: number, t: number): number {
  const [ax, ay] = pr.base;
  const [fxxx, fxxy, fxyy, fyyy] = pr.third(ax + t * h1, ay + t * h2);
  return (
    fxxx * h1 * h1 * h1 +
    3 * fxxy * h1 * h1 * h2 +
    3 * fxyy * h1 * h2 * h2 +
    fyyy * h2 * h2 * h2
  );
}

/** Find a root of φ(t) = 0 in (0, 1) by scanning 256 subintervals and bisecting 64 times. */
function findRoot01(phi: (t: number) => number): number | null {
  const N = 256;
  let prevT = 0;
  let prevV = phi(0);
  if (!Number.isFinite(prevV)) return null;
  // check if φ is identically (numerically) zero on the segment
  let maxAbs = Math.abs(prevV);
  let bestT = 0.5;
  let bestAbs = Math.abs(phi(0.5));
  for (let i = 1; i <= N; i++) {
    const t = i / N;
    const v = phi(t);
    if (!Number.isFinite(v)) return null;
    if (Math.abs(v) > maxAbs) maxAbs = Math.abs(v);
    if (Math.abs(v) < bestAbs) {
      bestAbs = Math.abs(v);
      bestT = t;
    }
    if (prevV === 0 && i > 1) return prevT;
    if ((prevV < 0 && v > 0) || (prevV > 0 && v < 0)) {
      let lo = prevT;
      let hi = t;
      let flo = prevV;
      for (let it = 0; it < 64; it++) {
        const mid = 0.5 * (lo + hi);
        const fmid = phi(mid);
        if (fmid === 0) return mid;
        if ((flo < 0 && fmid < 0) || (flo > 0 && fmid > 0)) {
          lo = mid;
          flo = fmid;
        } else {
          hi = mid;
        }
      }
      return 0.5 * (lo + hi);
    }
    prevT = t;
    prevV = v;
  }
  if (maxAbs < 1e-13) return 0.5;
  return bestAbs < 1e-9 ? bestT : null;
}

export interface TaylorEval {
  inDomain: boolean;
  norm2: number;
  norm1: number;
  fVal: number;
  p1Val: number;
  p2Val: number;
  err1: number;
  err2: number;
  m2: number;
  m3: number;
  bound2: number;
  bound3: number;
  /** θ₁ ∈ (0, 1) such that f(a + h) − P₁(h) = ½ g''(θ₁), or null if degenerate/outside domain */
  theta1: number | null;
  /** θ₂ ∈ (0, 1) such that f(a + h) − P₂(h) = ⅙ g'''(θ₂), or null if degenerate/outside domain */
  theta2: number | null;
  c1: [number, number] | null;
  c2: [number, number] | null;
}

/** Full evaluation of Taylor approximations, errors, Lagrange points and rigorous bounds at step (h₁, h₂). */
export function evaluateStep(pr: TaylorPreset, h1: number, h2: number): TaylorEval {
  const [ax, ay] = pr.base;
  const norm2 = Math.hypot(h1, h2);
  const norm1 = Math.abs(h1) + Math.abs(h2);
  const p1Val = evalP1(pr, h1, h2);
  const p2Val = evalP2(pr, h1, h2);
  const inDomain = pr.segmentInDomain(h1, h2);

  if (!inDomain) {
    return {
      inDomain: false,
      norm2,
      norm1,
      fVal: NaN,
      p1Val,
      p2Val,
      err1: NaN,
      err2: NaN,
      m2: Infinity,
      m3: Infinity,
      bound2: Infinity,
      bound3: Infinity,
      theta1: null,
      theta2: null,
      c1: null,
      c2: null,
    };
  }

  const fVal = pr.f(ax + h1, ay + h2);
  const r1 = fVal - p1Val;
  const r2 = fVal - p2Val;
  const err1 = Math.abs(r1);
  const err2 = Math.abs(r2);
  const m2 = pr.boundM2(h1, h2);
  const m3 = pr.boundM3(h1, h2);
  const bound2 = 0.5 * m2 * norm1 * norm1;
  const bound3 = (m3 / 6) * norm1 * norm1 * norm1;

  let theta1: number | null = null;
  let theta2: number | null = null;
  if (norm2 > 1e-9) {
    // closed form for ln when s = h1 + 2 h2 ≠ 0
    if (pr.id === 'ln') {
      const s = h1 + 2 * h2;
      if (Math.abs(s) > 1e-6) {
        const denom = 2 * (s - Math.log(1 + s));
        theta1 = (Math.abs(s) / Math.sqrt(denom) - 1) / s;
      } else {
        theta1 = 1 / 3;
      }
    } else {
      theta1 = findRoot01((t) => 0.5 * evalG2(pr, h1, h2, t) - r1);
    }
    theta2 = findRoot01((t) => evalG3(pr, h1, h2, t) / 6 - r2);
  }

  const c1: [number, number] | null = theta1 !== null ? [ax + theta1 * h1, ay + theta1 * h2] : null;
  const c2: [number, number] | null = theta2 !== null ? [ax + theta2 * h1, ay + theta2 * h2] : null;

  return {
    inDomain,
    norm2,
    norm1,
    fVal,
    p1Val,
    p2Val,
    err1,
    err2,
    m2,
    m3,
    bound2,
    bound3,
    theta1,
    theta2,
    c1,
    c2,
  };
}
