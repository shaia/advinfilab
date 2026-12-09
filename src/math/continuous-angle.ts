/**
 * MODEL SPECIFICATION — Continuous Angle Function, Dog-on-a-Leash Lemma & Fundamental Theorem of Algebra (Lesson 8.7)
 *
 * Mathematical model (pure TypeScript, no DOM):
 *   1. Continuous angle lift (פונקציית זווית רציפה):
 *      Given discrete samples γ(t₀), …, γ(t_N) ∈ ℝ² \ {p} along a continuous curve γ: [a, b] → ℝ² \ {p},
 *      the principal value α(t) = atan2(y(t) − p_y, x(t) − p_x) ∈ (−π, π] jumps by ±2π whenever γ(t) − p
 *      crosses the negative real ray from p.
 *      The unwrapped continuous angle θ(t_k) starts at θ(t₀) = atan2(y₀ − p_y, x₀ − p_x) and accumulates
 *      signed incremental angles
 *        Δθ_k = atan2(u_{k-1} × u_k, u_{k-1} · u_k) ∈ (−π, π],
 *      where u_k = γ(t_k) − p and u × v = u_x v_y − u_y v_x.
 *      Provided the sampling is fine enough that the curve turns by strictly less than π between adjacent
 *      samples, θ matches the exact continuous lift (Theorem 8.7.2) up to O(h²) discretization, and for a
 *      closed curve γ(a) = γ(b):
 *        Ind(γ, p) = (θ(b) − θ(a)) / (2π) ∈ ℤ   (Definition & Proposition 8.7.3).
 *
 *   2. Dog-on-a-leash presets (למת הרצועה, Lemma 8.7.4):
 *      For closed curves γ (person) and σ (dog) around pole p = (0, 0):
 *        maxLeashRatio = max_{t ∈ [a, b]} ‖σ(t) − γ(t)‖ / ‖γ(t) − p‖.
 *      When maxLeashRatio < 1, σ avoids p and Ind(σ, p) = Ind(γ, p).
 *      Presets:
 *        Sampled maxima (maxLeashRatio, domRatio) are lower bounds on the true maximum; when the maximiser is a smooth
 *        interior maximum that falls between nodes the sampling error is O(h²), h = (b − a)/samples, and when it falls
 *        on a node (e.g. samples divisible by 4 for the epicycle) the value is exact.
 *        - 'epicycle':      γ(t) = (2 cos t, sin t), σ(t) = (2 cos t + 0.5 cos 5t, sin t + 0.5 sin 5t)
 *                           on [0, 2π]. ‖σ − γ‖ = 0.5, min ‖γ‖ = 1 ⇒ maxLeashRatio = 0.5 < 1, Ind(γ) = Ind(σ) = 1.
 *        - 'broken-leash':  γ(t) = (cos t, sin t), σ(t) = (0.5, 0) on [0, 2π].
 *                           max ‖σ − γ‖ = 1.5, ‖γ‖ = 1 ⇒ maxLeashRatio = 1.5 < 2, yet Ind(γ) = 1 ≠ 0 = Ind(σ).
 *        - 'double-circle': γ(t) = (cos t, sin t) on [0, 4π] (no dog, σ = γ, maxLeashRatio = 0).
 *                           Demonstrates θ(t) = t rising smoothly from 0 to 4π (Ind = 2) vs jumping principal atan2.
 *
 *   3. Complex polynomials & Fundamental Theorem of Algebra (Theorem 8.7.6):
 *      Identifying ℝ² ≅ ℂ, a monic polynomial q(z) = zⁿ + a_{n-1}z^{n-1} + … + a₀ is evaluated along the
 *      circle γ_R(t) = R e^{it}, t ∈ [0, 2π], and compared with its dominant term g_n(z) = zⁿ:
 *        domRatio(q, R) = max_{|z| = R} |q(z) − zⁿ| / Rⁿ.
 *      Whenever domRatio(q, R) < 1, Lemma 8.7.4 gives Ind(q ∘ γ_R, 0) = Ind(g_n ∘ γ_R, 0) = n.
 *      Presets:
 *        - 'z3-2z':   q(z) = z³ − 2z, roots 0, ±√2 (moduli 0, √2 ≈ 1.4142):
 *                     Ind = 1 on (0, √2), Ind = 3 on (√2, ∞).
 *        - 'z2+3z+1': q(z) = z² + 3z + 1, roots (−3 ± √5)/2 (moduli ≈ 0.3820, 2.6180):
 *                     Ind = 0 on [0, 0.3820), Ind = 1 on (0.3820, 2.6180), Ind = 2 on (2.6180, ∞).
 *        - 'z3+z+1':  q(z) = z³ + z + 1, 1 real root r₁ ≈ −0.6823 and 2 complex conjugate roots |r₂,₃| ≈ 1.2106:
 *                     Ind = 0 on [0, 0.6823), Ind = 1 on (0.6823, 1.2106), Ind = 3 on (1.2106, ∞).
 *
 *   Numerical evaluations are evidence and visual probes; mathematical proofs live in the lesson text.
 */

export type Vec2 = readonly [number, number];
export type Complex = readonly [number, number];

export const ORIGIN_TOL = 1e-3;

/* ---------------------------------------------------------- complex helpers */

export const cAdd = (a: Complex, b: Complex): Complex => [a[0] + b[0], a[1] + b[1]];
export const cSub = (a: Complex, b: Complex): Complex => [a[0] - b[0], a[1] - b[1]];
export const cMul = (a: Complex, b: Complex): Complex => [
  a[0] * b[0] - a[1] * b[1],
  a[0] * b[1] + a[1] * b[0],
];
export const cAbs = (a: Complex): number => Math.hypot(a[0], a[1]);

export function cPow(z: Complex, n: number): Complex {
  let acc: Complex = [1, 0];
  let base: Complex = z;
  let k = n;
  while (k > 0) {
    if (k & 1) acc = cMul(acc, base);
    base = cMul(base, base);
    k >>= 1;
  }
  return acc;
}

/**
 * Evaluates a complex polynomial q(z) = Σ_{k=0}^n coeffs[k] z^k using Horner's method.
 * `coeffs` is ordered in ascending powers: [a₀, a₁, …, a_n] with real or complex coefficients.
 */
export function evalPoly(coeffs: readonly (number | Complex)[], z: Complex): Complex {
  let acc: Complex = [0, 0];
  for (let i = coeffs.length - 1; i >= 0; i--) {
    const c = coeffs[i];
    const cc: Complex = typeof c === 'number' ? [c, 0] : c;
    acc = cAdd(cMul(acc, z), cc);
  }
  return acc;
}

/* ----------------------------------------------- continuous angle unwrapper */

export interface ContinuousAngleResult {
  /** Unwrapped continuous angle θ(t_k) in radians. */
  theta: number[];
  /** Principal value atan2(y_k − p_y, x_k − p_x) ∈ (−π, π]. */
  principal: number[];
  /** Total angle change θ(b) − θ(a) in radians (NaN if hitsPoint). */
  deltaTheta: number;
  /** (θ(b) − θ(a)) / (2π) (NaN if hitsPoint). */
  windingFromAngle: number;
  /** True if any sample comes within `tol` of p. */
  hitsPoint: boolean;
  /** Minimum Euclidean distance from samples to p. */
  minDist: number;
}

/**
 * Computes both the unwrapped continuous angle θ and the principal atan2 angle along a sampled curve
 * around point `p` (defaulting to the origin).
 */
export function continuousAngle(
  samples: readonly Vec2[],
  p: Vec2 = [0, 0],
  tol = 1e-9,
): ContinuousAngleResult {
  const n = samples.length;
  if (n === 0) {
    return {
      theta: [],
      principal: [],
      deltaTheta: 0,
      windingFromAngle: 0,
      hitsPoint: false,
      minDist: Infinity,
    };
  }

  const theta = new Array<number>(n);
  const principal = new Array<number>(n);
  let minDist = Infinity;
  let hitsPoint = false;

  let prevDx = samples[0][0] - p[0];
  let prevDy = samples[0][1] - p[1];
  const d0 = Math.hypot(prevDx, prevDy);
  minDist = d0;
  if (d0 <= tol) hitsPoint = true;

  const a0 = d0 <= tol ? 0 : Math.atan2(prevDy, prevDx);
  theta[0] = a0;
  principal[0] = a0;

  for (let i = 1; i < n; i++) {
    const dx = samples[i][0] - p[0];
    const dy = samples[i][1] - p[1];
    const di = Math.hypot(dx, dy);
    if (di < minDist) minDist = di;
    if (di <= tol) {
      hitsPoint = true;
      theta[i] = theta[i - 1];
      principal[i] = 0;
      prevDx = dx;
      prevDy = dy;
      continue;
    }
    const prin = Math.atan2(dy, dx);
    principal[i] = prin;
    if (Math.hypot(prevDx, prevDy) <= tol) {
      theta[i] = prin;
    } else {
      // Signed turn angle in (−π, π] from (prevDx, prevDy) to (dx, dy)
      const cross = prevDx * dy - prevDy * dx;
      const dot = prevDx * dx + prevDy * dy;
      const dTheta = Math.atan2(cross, dot);
      theta[i] = theta[i - 1] + dTheta;
    }
    prevDx = dx;
    prevDy = dy;
  }

  const deltaTheta = hitsPoint ? NaN : theta[n - 1] - theta[0];
  const windingFromAngle = hitsPoint ? NaN : deltaTheta / (2 * Math.PI);

  return { theta, principal, deltaTheta, windingFromAngle, hitsPoint, minDist };
}

/* ---------------------------------------------------- dog-on-a-leash presets */

export type LeashPresetId = 'epicycle' | 'broken-leash' | 'double-circle';

export interface LeashPreset {
  id: LeashPresetId;
  /** Short Hebrew chip label for toggle button. */
  chipHe: string;
  /** Descriptive Hebrew title. */
  nameHe: string;
  /** LTR math formula for γ (person). */
  personFormula: string;
  /** LTR math formula for σ (dog), or null when only γ is studied. */
  dogFormula: string | null;
  /** Parameter domain [tMin, tMax]. */
  tMin: number;
  tMax: number;
  /** Pole p. */
  pole: Vec2;
  /** Whether a distinct dog curve σ is shown alongside γ. */
  hasDog: boolean;
  /** Evaluate person curve γ(t). */
  person: (t: number) => Vec2;
  /** Evaluate dog curve σ(t). */
  dog: (t: number) => Vec2;
  /** Exact analytical max_t ‖σ(t) − γ(t)‖ / ‖γ(t) − p‖. */
  exactMaxLeashRatio: number;
  /** Exact winding numbers. */
  exactPersonWinding: number;
  exactDogWinding: number;
  /** Bounding radius for clean square canvas viewport. */
  plotBound: number;
}

export const LEASH_PRESETS: Record<LeashPresetId, LeashPreset> = {
  epicycle: {
    id: 'epicycle',
    chipHe: 'אפיציקל (רצועה קצרה)',
    nameHe: 'אפיציקל סביב אליפסה',
    personFormula: 'γ(t) = (2 cos t, sin t)',
    dogFormula: 'σ(t) = (2 cos t + ½ cos 5t, sin t + ½ sin 5t)',
    tMin: 0,
    tMax: 2 * Math.PI,
    pole: [0, 0],
    hasDog: true,
    person: (t) => [2 * Math.cos(t), Math.sin(t)],
    dog: (t) => [2 * Math.cos(t) + 0.5 * Math.cos(5 * t), Math.sin(t) + 0.5 * Math.sin(5 * t)],
    exactMaxLeashRatio: 0.5,
    exactPersonWinding: 1,
    exactDogWinding: 1,
    plotBound: 2.8,
  },
  'broken-leash': {
    id: 'broken-leash',
    chipHe: 'רצועה ארוכה מדי (1.5)',
    nameHe: 'מעגל יחידה מול נקודה קבועה',
    personFormula: 'γ(t) = (cos t, sin t)',
    dogFormula: 'σ(t) ≡ (½, 0)',
    tMin: 0,
    tMax: 2 * Math.PI,
    pole: [0, 0],
    hasDog: true,
    person: (t) => [Math.cos(t), Math.sin(t)],
    dog: () => [0.5, 0],
    exactMaxLeashRatio: 1.5,
    exactPersonWinding: 1,
    exactDogWinding: 0,
    plotBound: 1.7,
  },
  'double-circle': {
    id: 'double-circle',
    chipHe: 'מעגל כפול [0, 4π]',
    nameHe: 'מעגל יחידה פעמיים (זווית רציפה מול ראשית)',
    personFormula: 'γ(t) = (cos t, sin t), t ∈ [0, 4π]',
    dogFormula: null,
    tMin: 0,
    tMax: 4 * Math.PI,
    pole: [0, 0],
    hasDog: false,
    person: (t) => [Math.cos(t), Math.sin(t)],
    dog: (t) => [Math.cos(t), Math.sin(t)],
    exactMaxLeashRatio: 0,
    exactPersonWinding: 2,
    exactDogWinding: 2,
    plotBound: 1.7,
  },
};

export interface LeashEvaluation {
  preset: LeashPreset;
  ts: number[];
  personPts: Vec2[];
  dogPts: Vec2[];
  personAngle: ContinuousAngleResult;
  dogAngle: ContinuousAngleResult;
  /** max_t ‖σ(t) − γ(t)‖ / ‖γ(t) − p‖ */
  maxLeashRatio: number;
  /** max_t ‖σ(t) − γ(t)‖ */
  maxLeashDist: number;
  /** min_t ‖γ(t) − p‖ */
  minPersonDist: number;
  /** True when maxLeashRatio < 1 (dog-on-a-leash hypothesis holds). */
  leashSatisfied: boolean;
  personWinding: number;
  dogWinding: number;
}

/** Evaluates a dog-on-a-leash preset across `samples` uniform steps on [tMin, tMax]. */
export function evaluateLeashPreset(id: LeashPresetId, samples = 480): LeashEvaluation {
  const preset = LEASH_PRESETS[id];
  const ts = new Array<number>(samples + 1);
  const personPts = new Array<Vec2>(samples + 1);
  const dogPts = new Array<Vec2>(samples + 1);

  let maxLeashRatio = 0;
  let maxLeashDist = 0;
  let minPersonDist = Infinity;

  const span = preset.tMax - preset.tMin;
  for (let i = 0; i <= samples; i++) {
    const t = preset.tMin + (span * i) / samples;
    ts[i] = t;
    const g = preset.person(t);
    const s = preset.dog(t);
    personPts[i] = g;
    dogPts[i] = s;
    const personDist = Math.hypot(g[0] - preset.pole[0], g[1] - preset.pole[1]);
    const leashDist = Math.hypot(s[0] - g[0], s[1] - g[1]);
    if (personDist < minPersonDist) minPersonDist = personDist;
    if (leashDist > maxLeashDist) maxLeashDist = leashDist;
    const ratio = personDist > 1e-12 ? leashDist / personDist : Infinity;
    if (ratio > maxLeashRatio) maxLeashRatio = ratio;
  }

  const personAngle = continuousAngle(personPts, preset.pole);
  const dogAngle = continuousAngle(dogPts, preset.pole);

  return {
    preset,
    ts,
    personPts,
    dogPts,
    personAngle,
    dogAngle,
    maxLeashRatio,
    maxLeashDist,
    minPersonDist,
    leashSatisfied: maxLeashRatio < 1,
    personWinding: Math.round(personAngle.windingFromAngle),
    dogWinding: Math.round(dogAngle.windingFromAngle),
  };
}

/* ------------------------------------------- FTA complex polynomial presets */

export type PolyPresetId = 'z3-2z' | 'z2+3z+1' | 'z3+z+1';

export interface PolyPreset {
  id: PolyPresetId;
  /** Short LTR math chip for toggle button. */
  chip: string;
  /** Full LTR formula. */
  formula: string;
  /** Polynomial degree n. */
  degree: number;
  /** Ascending coefficients [a₀, a₁, …, a_n] with a_n = 1. */
  coeffs: readonly number[];
  /** Exact / high-precision roots in ℂ (for visual markers on the z-plane). */
  roots: readonly Complex[];
  /** Sorted distinct root moduli |z_k| where Ind(q ∘ γ_R, 0) jumps. */
  rootModuli: readonly number[];
  /** M = Σ_{k=0}^{n-1} |a_k| from the proof bound R > max(1, M). */
  coeffSumM: number;
  /** Default radius R for initial view. */
  defaultR: number;
  /** Max slider radius R. */
  maxR: number;
}

// Roots of z³ + z + 1 = 0 via Cardano's formula:
// r₁ = cbrt(−1/2 + √(31/108)) + cbrt(−1/2 − √(31/108)) ≈ −0.6823278038280193
const CARDANO_DISC = Math.sqrt(31 / 108);
const Z3_Z_1_REAL = Math.cbrt(-0.5 + CARDANO_DISC) + Math.cbrt(-0.5 - CARDANO_DISC);
const Z3_Z_1_IM = Math.sqrt(1 / Math.abs(Z3_Z_1_REAL) - (Z3_Z_1_REAL * Z3_Z_1_REAL) / 4);
const Z3_Z_1_CPLX_MOD = Math.hypot(-Z3_Z_1_REAL / 2, Z3_Z_1_IM);

const SQRT2 = Math.SQRT2;
const SQRT5 = Math.sqrt(5);
const Z2_R1 = (-3 + SQRT5) / 2; // ≈ −0.381966
const Z2_R2 = (-3 - SQRT5) / 2; // ≈ −2.618034

export const POLY_PRESETS: Record<PolyPresetId, PolyPreset> = {
  'z3-2z': {
    id: 'z3-2z',
    chip: 'z³ − 2z',
    formula: 'q(z) = z³ − 2z',
    degree: 3,
    coeffs: [0, -2, 0, 1],
    roots: [
      [0, 0],
      [SQRT2, 0],
      [-SQRT2, 0],
    ],
    rootModuli: [0, SQRT2],
    coeffSumM: 2,
    defaultR: 1.0,
    maxR: 3.2,
  },
  'z2+3z+1': {
    id: 'z2+3z+1',
    chip: 'z² + 3z + 1',
    formula: 'q(z) = z² + 3z + 1',
    degree: 2,
    coeffs: [1, 3, 1],
    roots: [
      [Z2_R1, 0],
      [Z2_R2, 0],
    ],
    rootModuli: [Math.abs(Z2_R1), Math.abs(Z2_R2)],
    coeffSumM: 4,
    defaultR: 1.0,
    maxR: 4.2,
  },
  'z3+z+1': {
    id: 'z3+z+1',
    chip: 'z³ + z + 1',
    formula: 'q(z) = z³ + z + 1',
    degree: 3,
    coeffs: [1, 1, 0, 1],
    roots: [
      [Z3_Z_1_REAL, 0],
      [-Z3_Z_1_REAL / 2, Z3_Z_1_IM],
      [-Z3_Z_1_REAL / 2, -Z3_Z_1_IM],
    ],
    rootModuli: [Math.abs(Z3_Z_1_REAL), Z3_Z_1_CPLX_MOD],
    coeffSumM: 2,
    defaultR: 1.0,
    maxR: 3.2,
  },
};

export interface PolyCircleEvaluation {
  preset: PolyPreset;
  R: number;
  ts: number[];
  /** Image curve q(R e^{it}) in ℂ. */
  imagePts: Complex[];
  /** Dominant monomial g_n(R e^{it}) = R^n e^{int} in ℂ. */
  dominantPts: Complex[];
  /** Continuous angle of q ∘ γ_R around 0. */
  angle: ContinuousAngleResult;
  /** Exact integer Ind(q ∘ γ_R, 0), or null if q ∘ γ_R passes within ORIGIN_TOL of 0. */
  winding: number | null;
  /** True if min_t |q(R e^{it})| < ORIGIN_TOL. */
  hitsOrigin: boolean;
  /** min_{t ∈ [0, 2π]} |q(R e^{it})|. */
  minAbsQ: number;
  /** max_{t ∈ [0, 2π]} |q(R e^{it})|. */
  maxAbsQ: number;
  /** max_{t ∈ [0, 2π]} |q(R e^{it}) − (R e^{it})^n| / R^n (Infinity if R = 0). */
  domRatio: number;
}

/** Evaluates q(R e^{it}) and g_n(R e^{it}) = R^n e^{int} on t ∈ [0, 2π]. */
export function evalPolyOnCircle(
  presetId: PolyPresetId,
  R: number,
  samples = 480,
): { ts: number[]; imagePts: Complex[]; dominantPts: Complex[] } {
  const preset = POLY_PRESETS[presetId];
  const n = preset.degree;
  const rn = Math.pow(R, n);
  const ts = new Array<number>(samples + 1);
  const imagePts = new Array<Complex>(samples + 1);
  const dominantPts = new Array<Complex>(samples + 1);

  for (let i = 0; i <= samples; i++) {
    const t = (2 * Math.PI * i) / samples;
    ts[i] = t;
    const z: Complex = [R * Math.cos(t), R * Math.sin(t)];
    imagePts[i] = evalPoly(preset.coeffs, z);
    dominantPts[i] = [rn * Math.cos(n * t), rn * Math.sin(n * t)];
  }
  return { ts, imagePts, dominantPts };
}

/**
 * Computes the dominance ratio max_{|z| = R} |q(z) − zⁿ| / Rⁿ.
 * When strictly less than 1, the Dog-on-a-Leash Lemma guarantees Ind(q ∘ γ_R, 0) = n.
 */
export function domRatio(presetId: PolyPresetId, R: number, samples = 480): number {
  const preset = POLY_PRESETS[presetId];
  if (R <= 1e-12) return Infinity;
  const n = preset.degree;
  const rn = Math.pow(R, n);
  let maxDiff = 0;
  for (let i = 0; i < samples; i++) {
    const t = (2 * Math.PI * i) / samples;
    const z: Complex = [R * Math.cos(t), R * Math.sin(t)];
    const qz = evalPoly(preset.coeffs, z);
    const zn: Complex = [rn * Math.cos(n * t), rn * Math.sin(n * t)];
    const d = cAbs(cSub(qz, zn));
    if (d > maxDiff) maxDiff = d;
  }
  return maxDiff / rn;
}

/**
 * Evaluates Ind(q ∘ γ_R, 0), dominance ratio, and full curve geometry for a polynomial preset at radius R ≥ 0.
 * Returns `winding: null` and `hitsOrigin: true` when the circle |z| = R passes through (or within tol of) a root.
 */
export function polyWinding(
  presetId: PolyPresetId,
  R: number,
  samples = 720,
  originTol = ORIGIN_TOL,
): PolyCircleEvaluation {
  const preset = POLY_PRESETS[presetId];
  const { ts, imagePts, dominantPts } = evalPolyOnCircle(presetId, R, samples);

  let minAbsQ = Infinity;
  let maxAbsQ = 0;
  let maxDiff = 0;
  for (let i = 0; i < imagePts.length; i++) {
    const r = cAbs(imagePts[i]);
    if (r < minAbsQ) minAbsQ = r;
    if (r > maxAbsQ) maxAbsQ = r;
    const d = cAbs(cSub(imagePts[i], dominantPts[i]));
    if (d > maxDiff) maxDiff = d;
  }

  // Also check proximity to known root moduli so slider hits right on a root are flagged cleanly
  const nearRootRadius = preset.rootModuli.some((rm) => Math.abs(R - rm) < 0.015);
  const hitsOrigin = minAbsQ < originTol || (nearRootRadius && minAbsQ < 0.04);

  const angle = continuousAngle(imagePts, [0, 0], hitsOrigin ? minAbsQ + 1 : 1e-12);
  const ratio = R <= 1e-12 ? Infinity : maxDiff / Math.pow(R, preset.degree);

  let winding: number | null = null;
  if (!hitsOrigin && Number.isFinite(angle.windingFromAngle)) {
    const rounded = Math.round(angle.windingFromAngle);
    if (Math.abs(angle.windingFromAngle - rounded) < 0.05) {
      winding = Object.is(rounded, -0) ? 0 : rounded;
    }
  }

  return {
    preset,
    R,
    ts,
    imagePts,
    dominantPts,
    angle,
    winding,
    hitsOrigin,
    minAbsQ,
    maxAbsQ,
    domRatio: ratio,
  };
}

/* ---------------------------------------------------------- display helpers */

/** Formats a number cleanly with Unicode minus and no −0. */
export function fmtNum(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return '∞';
  const clean = Math.abs(x) < 1e-9 ? 0 : x;
  const rounded = Number(clean.toFixed(digits));
  const str = String(Object.is(rounded, -0) ? 0 : rounded);
  return str.replace('-', '−');
}

/** Formats an angle in radians, using exact π multiples when close. */
export function fmtRad(rad: number, digits = 2): string {
  if (!Number.isFinite(rad)) return '—';
  if (Math.abs(rad) < 1e-6) return '0';
  const k = rad / Math.PI;
  const halves = Math.round(k * 2);
  if (Math.abs(k * 2 - halves) < 1e-3) {
    if (halves === 2) return 'π';
    if (halves === -2) return '−π';
    if (halves % 2 === 0) return `${fmtNum(halves / 2, 0)}π`;
    if (halves === 1) return 'π/2';
    if (halves === -1) return '−π/2';
    return `${fmtNum(halves, 0)}π/2`;
  }
  return fmtNum(rad, digits);
}
