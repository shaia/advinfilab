/**
 * MODEL SPECIFICATION
 *
 * System:        a 2×2 real symmetric matrix A = [[a, b], [b, c]] and its quadratic form
 *                Q_A(x, y) = xᵀ A x = a x² + 2b x y + c y² (lesson 6.3).
 * Invariants:    leading principal minors Δ₁ = a, Δ₂ = det(A) = ac − b², and trace tr(A) = a + c.
 * Spectrum:      eigenvalues λ_min ≤ λ_max in closed form:
 *                  λ_min = ½(tr − D),  λ_max = ½(tr + D),  D = √((a − c)² + (2b)²) = hypot(a − c, 2b).
 *                Using hypot avoids overflow/cancellation and guarantees D ≥ 0, λ_min + λ_max = tr, λ_min·λ_max = Δ₂.
 * Restriction to S¹:
 *                for v(θ) = (cos θ, sin θ),
 *                  Q(v(θ)) = a cos²θ + 2b cos θ sin θ + c sin²θ
 *                          = ½(a + c) + ½(a − c) cos(2θ) + b sin(2θ)
 *                          = ½(a + c) + ½ D cos(2θ − φ),   where φ = atan2(2b, a − c).
 *                Hence θ ↦ Q(v(θ)) attains its exact maximum λ_max at θ_max = (φ/2) mod π and its exact minimum λ_min
 *                at θ_min = (θ_max + π/2) mod π, with orthonormal eigenvectors v_min = v(θ_min), v_max = v(θ_max).
 *                When D = 0 (scalar matrix aI), every unit vector is an eigenvector and we take θ_max = 0, θ_min = π/2.
 * Classification:
 *                pd (חיובית מוגדרת):            λ_min > 0  (⇔ Δ₁ > 0 and Δ₂ > 0)
 *                nd (שלילית מוגדרת):            λ_max < 0  (⇔ Δ₁ < 0 and Δ₂ > 0)
 *                indef (לא מוגדרת):             λ_min < 0 < λ_max  (⇔ Δ₂ < 0)
 *                psd (חיובית חצי מוגדרת):       λ_min = 0 < λ_max  (non-zero, Δ₂ = 0, tr > 0)
 *                nsd (שלילית חצי מוגדרת):       λ_min < 0 = λ_max  (non-zero, Δ₂ = 0, tr < 0)
 *                zero (אפס):                    λ_min = λ_max = 0  (both PSD and NSD)
 * Ignored:       IEEE-754 rounding (relative ~1e-15). Classification uses tolerance eps = 1e-9 around 0.
 * Valid when:    a, b, c ∈ [−4, 4], θ ∈ [0, 2π].
 *
 * Drives the interactive figure of lesson 6.3 (QuadraticForm).
 */

import { fmtNum } from './contraction';

export { fmtNum };

export const ENTRY_MIN = -4;
export const ENTRY_MAX = 4;
export const THETA_MIN = 0;
export const THETA_MAX = 2 * Math.PI;

export type Classification = 'pd' | 'nd' | 'psd' | 'nsd' | 'indef' | 'zero';

export const CLASSIFICATION_HE: Record<Classification, string> = {
  pd: 'חיובית מוגדרת',
  nd: 'שלילית מוגדרת',
  psd: 'חיובית חצי מוגדרת',
  nsd: 'שלילית חצי מוגדרת',
  indef: 'לא מוגדרת',
  zero: 'אפס (חיובית ושלילית חצי מוגדרת)',
};

export type PresetId = 'pd' | 'nd' | 'psd' | 'indef' | 'posEntries';

export interface Preset {
  id: PresetId;
  label: string;
  a: number;
  b: number;
  c: number;
  theta: number;
}

export const PRESETS: Record<PresetId, Preset> = {
  pd: { id: 'pd', label: 'חיובית מוגדרת', a: 3, b: 1, c: 3, theta: 0.4 },
  nd: { id: 'nd', label: 'שלילית מוגדרת', a: -2, b: 1, c: -2, theta: 0.4 },
  psd: { id: 'psd', label: 'חיובית חצי מוגדרת', a: 1, b: 1, c: 1, theta: 0.4 },
  indef: { id: 'indef', label: 'לא מוגדרת', a: 2, b: 0, c: -1, theta: 0.4 },
  posEntries: { id: 'posEntries', label: 'איברים חיוביים, לא מוגדרת', a: 1, b: 2, c: 1, theta: 0.4 },
};

export const PRESET_IDS: PresetId[] = ['pd', 'nd', 'psd', 'indef', 'posEntries'];

export interface Invariants {
  delta1: number;
  delta2: number;
  trace: number;
}

export interface Eigensystem {
  lambdaMin: number;
  lambdaMax: number;
  /** angle in [0, π) of a unit eigenvector for λ_min */
  thetaMin: number;
  /** angle in [0, π) of a unit eigenvector for λ_max */
  thetaMax: number;
  vMin: [number, number];
  vMax: [number, number];
  /** true when λ_max − λ_min ≤ eps (scalar multiple of I) */
  scalar: boolean;
}

const nz = (v: number): number => (v === 0 ? 0 : v);

/** Evaluate Q_A(x, y) = a x² + 2b xy + c y². */
export function evalQ(a: number, b: number, c: number, x: number, y: number): number {
  return nz(a * x * x + 2 * b * x * y + c * y * y);
}

/** Evaluate Q_A(cos θ, sin θ). */
export function evalOnCircle(a: number, b: number, c: number, theta: number): number {
  const ct = Math.cos(theta);
  const st = Math.sin(theta);
  return nz(a * ct * ct + 2 * b * ct * st + c * st * st);
}

/** Leading principal minors Δ₁ = a, Δ₂ = ac − b², and trace tr = a + c. */
export function invariants(a: number, b: number, c: number): Invariants {
  return {
    delta1: nz(a),
    delta2: nz(a * c - b * b),
    trace: nz(a + c),
  };
}

/** Eigenvalues [λ_min, λ_max] of A = [[a, b], [b, c]]. */
export function eigenvalues(a: number, b: number, c: number): [number, number] {
  const tr = a + c;
  const disc = Math.hypot(a - c, 2 * b);
  return [nz(0.5 * (tr - disc)), nz(0.5 * (tr + disc))];
}

const modPi = (ang: number): number => ((ang % Math.PI) + Math.PI) % Math.PI;

/** Full eigensystem of A = [[a, b], [b, c]] with orthonormal eigenvectors on S¹. */
export function eigensystem(a: number, b: number, c: number, eps = 1e-12): Eigensystem {
  const tr = a + c;
  const disc = Math.hypot(a - c, 2 * b);
  const lambdaMin = nz(0.5 * (tr - disc));
  const lambdaMax = nz(0.5 * (tr + disc));
  if (disc <= eps) {
    return {
      lambdaMin,
      lambdaMax,
      thetaMin: Math.PI / 2,
      thetaMax: 0,
      vMin: [0, 1],
      vMax: [1, 0],
      scalar: true,
    };
  }
  const phi = Math.atan2(2 * b, a - c);
  const thetaMax = modPi(phi / 2);
  const thetaMin = modPi(thetaMax + Math.PI / 2);
  return {
    lambdaMin,
    lambdaMax,
    thetaMin,
    thetaMax,
    vMin: [Math.cos(thetaMin), Math.sin(thetaMin)],
    vMax: [Math.cos(thetaMax), Math.sin(thetaMax)],
    scalar: false,
  };
}

/** Classify Q_A(x, y) by the signs of its eigenvalues. */
export function classify(a: number, b: number, c: number, eps = 1e-9): Classification {
  const [lMin, lMax] = eigenvalues(a, b, c);
  if (lMin > eps) return 'pd';
  if (lMax < -eps) return 'nd';
  if (lMin < -eps && lMax > eps) return 'indef';
  if (lMax > eps) return 'psd';
  if (lMin < -eps) return 'nsd';
  return 'zero';
}

/** Natural magnitude scale of Q on the unit circle, max(|λ_min|, |λ_max|), floored for plotting. */
export function levelScale(a: number, b: number, c: number): number {
  const [lMin, lMax] = eigenvalues(a, b, c);
  return Math.max(0.5, Math.abs(lMin), Math.abs(lMax));
}

/** Minimal angular distance between θ and target modulo π (since Q(−v) = Q(v)). */
export function angleDistModPi(theta: number, target: number): number {
  const d = modPi(theta - target);
  return Math.min(d, Math.PI - d);
}

/** Format Q_A(x, y) = a x² + 2b xy + c y² in clean LTR notation. */
export function formatForm(a: number, b: number, c: number): string {
  const terms: Array<{ coef: number; sym: string }> = [
    { coef: a, sym: 'x²' },
    { coef: 2 * b, sym: 'xy' },
    { coef: c, sym: 'y²' },
  ];
  const parts: string[] = [];
  for (const { coef, sym } of terms) {
    if (Math.abs(coef) < 1e-9) continue;
    const abs = Math.abs(coef);
    const mag = Math.abs(abs - 1) < 1e-9 ? '' : fmtNum(abs);
    if (parts.length === 0) {
      parts.push(coef < 0 ? `−${mag}${sym}` : `${mag}${sym}`);
    } else {
      parts.push(coef < 0 ? `− ${mag}${sym}` : `+ ${mag}${sym}`);
    }
  }
  return parts.length ? parts.join(' ') : '0';
}
