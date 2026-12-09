/**
 * Pure mathematics for Lesson 9.3: Lebesgue's criterion for Riemann integrability.
 *
 * Covers four 2D presets on Q = [0, 1]²:
 *  - parabola:  χ_{y ≤ x²}            (uncountable measure-zero discontinuity set Γ, integrable, ∫ = 1/3)
 *  - spike:     1 at (1/2, 1/2), 0    (single removable-like discontinuity with o(f, (1/2,1/2)) = 1, integrable, ∫ = 0)
 *  - thomae:    t(x)                  (dense measure-zero discontinuity set (ℚ∩[0,1])×[0,1], integrable, ∫ = 0)
 *  - dirichlet: χ_{ℚ²}                (oscillation 1 everywhere, NOT integrable)
 *
 * Also computes the exact local oscillation ω(f, a, δ) on B(a, δ) ∩ Q, exact point oscillation
 * o(f, a), and the uniform n×n Lebesgue proof partition decomposition into bad subboxes
 * (intersecting B_ε = {x ∈ Q : o(f, x) ≥ ε}) and good subboxes (disjoint from B_ε).
 *
 * Zero DOM/Preact dependencies.
 */

export type PresetId = 'parabola' | 'spike' | 'thomae' | 'dirichlet';

export interface OscPreset {
  readonly id: PresetId;
  /** Short math/Hebrew label for control chips (no English words). */
  readonly chip: string;
  /** Math formula string for LTR readout. */
  readonly formula: string;
  /** Hebrew description of the discontinuity set D_f. */
  readonly discSummaryHe: string;
  readonly isIntegrable: boolean;
  /** Exact Riemann integral on Q = [0, 1]², or null if not integrable. */
  readonly exactIntegral: number | null;
  /** Maximum possible spread sup_Q f - inf_Q f (= 1 for all four presets). */
  readonly maxSpread: number;
}

export interface BallOscResult {
  readonly sup: number;
  readonly inf: number;
  readonly omega: number;
  readonly exactOsc: number;
  readonly valueAtA: number;
}

export interface SubboxInfo {
  readonly i: number;
  readonly j: number;
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly area: number;
  readonly M: number;
  readonly m: number;
  readonly osc: number;
  readonly isBad: boolean;
}

export interface ThomaeLine {
  readonly p: number;
  readonly q: number;
  readonly x: number;
}

export interface LebesgueDecomp {
  readonly preset: PresetId;
  readonly n: number;
  readonly eps: number;
  readonly boxes: readonly SubboxInfo[];
  readonly badCount: number;
  readonly goodCount: number;
  readonly totalCount: number;
  readonly badArea: number;
  readonly goodArea: number;
  readonly badSum: number;
  readonly goodSum: number;
  readonly upperSum: number;
  readonly lowerSum: number;
  readonly diff: number;
  /** Theoretical bound from Lebesgue's proof: (maxSpread) * badArea + eps * goodArea. */
  readonly proofBound: number;
  /** For thomae: the finite set of vertical lines forming B_ε. */
  readonly thomaeLines: readonly ThomaeLine[];
}

export const PRESETS: Record<PresetId, OscPreset> = {
  parabola: {
    id: 'parabola',
    chip: 'פרבולה y ≤ x²',
    formula: 'f(x,y) = χ_{y ≤ x²}',
    discSummaryHe: 'קשת הפרבולה y = x² (תכולה אפס, לא בת מנייה)',
    isIntegrable: true,
    exactIntegral: 1 / 3,
    maxSpread: 1,
  },
  spike: {
    id: 'spike',
    chip: 'קפיצה בנקודה',
    formula: 'f(½,½) = 1, f = 0 אחרת',
    discSummaryHe: 'נקודה יחידה (½, ½) (תכולה אפס)',
    isIntegrable: true,
    exactIntegral: 0,
    maxSpread: 1,
  },
  thomae: {
    id: 'thomae',
    chip: 'רימן t(x)',
    formula: 'f(x,y) = t(x)',
    discSummaryHe: 'הרציונליים (ℚ∩[0,1])×[0,1] (צפופה, ממידה אפס)',
    isIntegrable: true,
    exactIntegral: 0,
    maxSpread: 1,
  },
  dirichlet: {
    id: 'dirichlet',
    chip: 'דיריכלה',
    formula: 'f(x,y) = χ_{ℚ²}(x,y)',
    discSummaryHe: 'כל הריבוע [0,1]² (לא ממידה אפס)',
    isIntegrable: false,
    exactIntegral: null,
    maxSpread: 1,
  },
};

const EPS_TOL = 1e-9;

export function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

/**
 * Recognises a rational p/q in [0, 1] with denominator q <= maxDen within tolerance `tol`.
 * Returns the reduced fraction { p, q } with smallest denominator, or null if none matches.
 */
export function recognizeRational(
  x: number,
  maxDen = 64,
  tol = EPS_TOL,
): { p: number; q: number } | null {
  if (x < -tol || x > 1 + tol) return null;
  const cx = Math.min(1, Math.max(0, x));
  for (let q = 1; q <= maxDen; q++) {
    const p = Math.round(cx * q);
    if (p >= 0 && p <= q && Math.abs(cx - p / q) <= tol) {
      const g = gcd(p, q);
      return { p: p / g, q: q / g };
    }
  }
  return null;
}

/**
 * Exact minimum Euclidean distance from point (ax, ay) to the parabola arc
 * Γ = { (t, t²) : t ∈ [0, 1] }.
 *
 * Minimises g(t) = (t - ax)² + (t² - ay)² on [0, 1] by solving the depressed cubic
 * g'(t)/2 = 2t³ + (1 - 2ay)t - ax = 0 analytically (plus endpoints 0 and 1).
 */
export function distanceToParabolaArc(ax: number, ay: number): number {
  const candidates: number[] = [0, 1];

  // Solve t³ + p*t + q = 0 where p = (1 - 2*ay)/2, q = -ax/2.
  const p = (1 - 2 * ay) / 2;
  const q = -ax / 2;
  const disc = (q * q) / 4 + (p * p * p) / 27;

  if (disc >= 0) {
    const s = Math.sqrt(disc);
    const u = Math.cbrt(-q / 2 + s);
    const v = Math.cbrt(-q / 2 - s);
    const r = u + v;
    if (r > 0 && r < 1) candidates.push(r);
  } else {
    // Three real roots via trigonometric form (p < 0)
    const m = 2 * Math.sqrt(-p / 3);
    const arg = Math.max(-1, Math.min(1, ((3 * q) / (2 * p)) * Math.sqrt(-3 / p)));
    const phi = Math.acos(arg) / 3;
    for (let k = 0; k < 3; k++) {
      const r = m * Math.cos(phi - (2 * Math.PI * k) / 3);
      if (r > 0 && r < 1) candidates.push(r);
    }
  }

  let bestSq = Infinity;
  for (const t of candidates) {
    const dx = t - ax;
    const dy = t * t - ay;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestSq) bestSq = d2;
  }
  return Math.sqrt(bestSq);
}

/**
 * Exact supremum of Thomae's function t(x) on the open interval (lo, hi) ∩ [0, 1]
 * (or closed interval [lo, hi] ∩ [0, 1] when `closed = true`).
 *
 * Since t(p/q) = 1/q for reduced fractions and 0 for irrationals, the supremum is 1/q_min
 * where q_min >= 1 is the smallest integer admitting an integer p ∈ [0, q] in the interval.
 */
export function supThomaeOnInterval(lo: number, hi: number, closed: boolean): number {
  const a = Math.max(0, lo);
  const b = Math.min(1, hi);
  if (closed) {
    if (a > b + EPS_TOL) return 0;
  } else {
    if (a >= b - 1e-15) return 0;
  }

  const maxQ = Math.min(5000, Math.ceil(2 / Math.max(1e-4, b - a)) + 4);
  for (let q = 1; q <= maxQ; q++) {
    if (closed) {
      const pMin = Math.max(0, Math.ceil(q * a - EPS_TOL));
      const pMax = Math.min(q, Math.floor(q * b + EPS_TOL));
      if (pMin <= pMax) return 1 / q;
    } else {
      // Strict inequality lo < p/q < hi, together with 0 <= p <= q.
      // Note: p = 0 is in (lo, hi) ∩ [0, 1] iff lo < 0 < hi (when lo < 0).
      // p = q is in (lo, hi) ∩ [0, 1] iff lo < 1 < hi (when hi > 1).
      const pMin = Math.max(0, Math.floor(q * lo + 1e-12) + 1);
      const pMax = Math.min(q, Math.ceil(q * hi - 1e-12) - 1);
      if (pMin <= pMax) return 1 / q;
    }
  }
  return 0;
}

/** Pointwise value f(x, y) on Q = [0, 1]². */
export function evalPreset(preset: PresetId, x: number, y: number): number {
  switch (preset) {
    case 'parabola':
      return y <= x * x + EPS_TOL ? 1 : 0;
    case 'spike':
      return Math.hypot(x - 0.5, y - 0.5) <= EPS_TOL ? 1 : 0;
    case 'thomae': {
      const r = recognizeRational(x);
      return r ? 1 / r.q : 0;
    }
    case 'dirichlet': {
      const rx = recognizeRational(x);
      const ry = recognizeRational(y);
      return rx && ry ? 1 : 0;
    }
  }
}

/** Exact point oscillation o(f, a) = lim_{δ→0⁺} ω(f, a, δ) on Q = [0, 1]². */
export function exactOscillation(preset: PresetId, x: number, y: number): number {
  switch (preset) {
    case 'parabola':
      return Math.abs(y - x * x) <= EPS_TOL ? 1 : 0;
    case 'spike':
      return Math.hypot(x - 0.5, y - 0.5) <= EPS_TOL ? 1 : 0;
    case 'thomae': {
      const r = recognizeRational(x);
      return r ? 1 / r.q : 0;
    }
    case 'dirichlet':
      return 1;
  }
}

/**
 * Exact local oscillation ω(f, a, δ) = sup_{B(a, δ)∩Q} f - inf_{B(a, δ)∩Q} f
 * together with sup, inf, exact o(f, a), and f(a).
 * B(a, δ) is the open Euclidean ball of radius δ > 0 centred at a = (ax, ay) ∈ Q.
 */
export function ballOscillation(
  preset: PresetId,
  ax: number,
  ay: number,
  delta: number,
): BallOscResult {
  const x = Math.min(1, Math.max(0, ax));
  const y = Math.min(1, Math.max(0, ay));
  const d = Math.max(1e-6, delta);
  const valueAtA = evalPreset(preset, x, y);
  const exactOsc = exactOscillation(preset, x, y);

  switch (preset) {
    case 'parabola': {
      const dist = distanceToParabolaArc(x, y);
      let sup: number;
      let inf: number;
      if (Math.abs(y - x * x) <= EPS_TOL) {
        sup = 1;
        inf = 0;
      } else if (y < x * x) {
        sup = 1;
        inf = dist < d - 1e-12 ? 0 : 1;
      } else {
        inf = 0;
        sup = dist < d - 1e-12 ? 1 : 0;
      }
      return { sup, inf, omega: sup - inf, exactOsc, valueAtA };
    }
    case 'spike': {
      const dist = Math.hypot(x - 0.5, y - 0.5);
      const sup = dist < d - 1e-12 ? 1 : 0;
      const inf = 0;
      return { sup, inf, omega: sup - inf, exactOsc, valueAtA };
    }
    case 'thomae': {
      // Because (x', y) ∈ B((x, y), d) ∩ Q iff |x' - x| < d and x' ∈ [0, 1],
      // the x-projection of B(a, d) ∩ Q is exactly (x - d, x + d) ∩ [0, 1].
      const sup = supThomaeOnInterval(x - d, x + d, false);
      const inf = 0;
      return { sup, inf, omega: sup - inf, exactOsc, valueAtA };
    }
    case 'dirichlet':
      return { sup: 1, inf: 0, omega: 1, exactOsc: 1, valueAtA };
  }
}

/** All reduced fractions p/q ∈ [0, 1] with 1/q >= eps (used for B_ε of Thomae's function). */
export function thomaeBadLines(eps: number): ThomaeLine[] {
  if (eps <= 0) return [];
  const maxQ = Math.floor(1 / eps + 1e-12);
  const lines: ThomaeLine[] = [];
  for (let q = 1; q <= maxQ; q++) {
    for (let p = 0; p <= q; p++) {
      if (gcd(p, q) === 1) {
        lines.push({ p, q, x: p / q });
      }
    }
  }
  lines.sort((a, b) => a.x - b.x);
  return lines;
}

/**
 * Lebesgue's proof partition decomposition on the uniform n×n grid P_n of Q = [0, 1]².
 *
 * Classifies each closed subbox S_{i,j} as:
 *  - "bad"  if S_{i,j} intersects B_ε = { u ∈ Q : o(f, u) ≥ ε }
 *  - "good" if S_{i,j} is disjoint from B_ε (hence small oscillation on S_{i,j})
 *
 * Returns exact U(f, P_n), L(f, P_n), U - L = badSum + goodSum, bad/good areas, and proof bound.
 */
export function lebesgueDecomposition(
  preset: PresetId,
  nRaw: number,
  epsRaw: number,
): LebesgueDecomp {
  const n = Math.max(1, Math.round(nRaw));
  const eps = Math.max(0.01, Math.min(1.0, epsRaw));
  const h = 1 / n;
  const area = h * h;

  const boxes: SubboxInfo[] = [];
  let badCount = 0;
  let goodCount = 0;
  let badSum = 0;
  let goodSum = 0;
  let upperSum = 0;
  let lowerSum = 0;

  // Precompute per-column M_S for thomae (depends only on x-interval [x0, x1])
  let thomaeColSup: number[] | null = null;
  const thomaeLines = preset === 'thomae' ? thomaeBadLines(eps) : [];
  if (preset === 'thomae') {
    thomaeColSup = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      thomaeColSup[i] = supThomaeOnInterval(i * h, (i + 1) * h, true);
    }
  }

  for (let i = 0; i < n; i++) {
    const x0 = i * h;
    const x1 = (i + 1) * h;
    for (let j = 0; j < n; j++) {
      const y0 = j * h;
      const y1 = (j + 1) * h;
      let M = 0;
      let m = 0;
      let isBad = false;

      if (preset === 'parabola') {
        M = y0 <= x1 * x1 + 1e-12 ? 1 : 0;
        m = y1 <= x0 * x0 + 1e-12 ? 1 : 0;
        // S intersects Γ = { y = x² } iff y0 <= x1² and y1 >= x0² (and o = 1 >= eps)
        isBad = eps <= 1 + 1e-12 && y0 <= x1 * x1 + 1e-12 && y1 >= x0 * x0 - 1e-12;
      } else if (preset === 'spike') {
        const hasCenter =
          x0 <= 0.5 + 1e-12 && x1 >= 0.5 - 1e-12 && y0 <= 0.5 + 1e-12 && y1 >= 0.5 - 1e-12;
        M = hasCenter ? 1 : 0;
        m = 0;
        isBad = eps <= 1 + 1e-12 && hasCenter;
      } else if (preset === 'thomae') {
        M = thomaeColSup![i];
        m = 0;
        // B_ε = ∪_{1/q ≥ ε} {p/q} × [0, 1], so S intersects B_ε iff max_{[x0, x1]} t(x) >= ε
        isBad = M >= eps - 1e-12;
      } else {
        // dirichlet
        M = 1;
        m = 0;
        isBad = eps <= 1 + 1e-12;
      }

      const osc = M - m;
      upperSum += M * area;
      lowerSum += m * area;
      if (isBad) {
        badCount++;
        badSum += osc * area;
      } else {
        goodCount++;
        goodSum += osc * area;
      }

      boxes.push({ i, j, x0, x1, y0, y1, area, M, m, osc, isBad });
    }
  }

  const badArea = badCount * area;
  const goodArea = goodCount * area;
  const diff = upperSum - lowerSum;
  const proofBound = PRESETS[preset].maxSpread * badArea + eps * goodArea;

  return {
    preset,
    n,
    eps,
    boxes,
    badCount,
    goodCount,
    totalCount: n * n,
    badArea,
    goodArea,
    badSum,
    goodSum,
    upperSum,
    lowerSum,
    diff,
    proofBound,
    thomaeLines,
  };
}

/** Clean decimal formatter for Hebrew/math UI readouts (no trailing zeros, Unicode minus). */
export function fmtNum(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return '∞';
  const v = Math.abs(x) < 1e-10 ? 0 : x;
  const s = Number(v.toFixed(digits)).toString();
  return s.replace('-', '−');
}
