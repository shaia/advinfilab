/**
 * MODEL SPECIFICATION — Curve Approximation, C² Quintic Reparametrization,
 * Local-Potential Continuous-Path Integrals & Uniform-Limit Counterexample (Lesson 8.8)
 *
 * Mathematical model (pure TypeScript, no DOM):
 *   1. Continuous curves γ: [a, b] → U = ℝ² \ {0}:
 *      - 'jagged-loop':
 *          γ(t) = (1.5 + 0.25 sin(13t) + 0.12 cos(29t)) (cos t, sin t),  t ∈ [0, 2π].
 *          Closed loop around 0, min radius ≥ 1.13 > 0, exact continuous-path integral
 *          ∫_γ ω · ds = 2π (winding number Ind(γ, 0) = 1).
 *      - 'spiral-open':
 *          γ(t) = (1.6 + 0.4 cos(17t)) (cos t, sin t),  t ∈ [0, 5π/2].
 *          Open radial curve matching Q-8.8-spiral, min radius ≥ 1.2 > 0, exact integral
 *          ∫_γ ω · ds = 5π/2 ≈ 7.853982.
 *
 *   2. Inscribed polygon & Lebesgue covering balls in U = ℝ² \ {0}:
 *      For uniform partition t_j = a + j(b − a)/k (j = 0, …, k) with vertices P_j = γ(t_j):
 *      - Each maximal open ball inside U centred at P_{j−1} is B_j = B(P_{j−1}, R_j) with R_j = ‖P_{j−1}‖₂.
 *      - Subarc γ([t_{j−1}, t_j]) lies in B_j iff spread_j = max_{t ∈ [t_{j−1}, t_j]} ‖γ(t) − P_{j−1}‖₂ < R_j.
 *      - Whenever spread_j < R_j, the convex ball B_j contains both γ([t_{j−1}, t_j]) and the chord [P_{j−1}, P_j],
 *        so the linear homotopy stays in U, and on B_j the angle field ω has a local potential φ_j (continuous branch
 *        of the angle on B_j, since B_j misses the opposite ray {−s P_{j−1} : s ≥ 0}).
 *      - The exact local-potential increment on segment j is
 *          Δφ_j = φ_j(P_j) − φ_j(P_{j−1}) = atan2(P_{j−1,x} P_{j,y} − P_{j−1,y} P_{j,x}, P_{j−1} · P_j) ∈ (−π/2, π/2).
 *      - Summing Σ_{j=1}^k Δφ_j yields the exact continuous-path integral ∫_γ ω · ds.
 *
 *   3. C² Quintic Hermite edge reparametrization (Theorem 8.8.1):
 *      λ(u)   = 10u³ − 15u⁴ + 6u⁵,          u ∈ [0, 1]
 *      λ'(u)  = 30u²(1 − u)²,               λ'(0) = λ'(1) = 0,  λ'(u) ≥ 0
 *      λ''(u) = 60u(1 − u)(1 − 2u),         λ''(0) = λ''(1) = 0.
 *      Rate: with mesh h = (b − a)/k the linear inscribed polygon satisfies ‖γ − σ‖_∞ = O(h²) for a C² curve (on a
 *      circle of radius r the error is exactly r(1 − cos(h/2))), while the C² quintic reparametrization moves each point
 *      along its edge by up to max|λ(u) − u|·|edge| = O(h), so ‖γ − σ_C²‖_∞ = O(h) only.
 *      Reparametrizing each polygonal edge by u ↦ P_{j−1} + λ(u)(P_j − P_{j−1}) produces a C² curve
 *      with identical image, zero velocity and acceleration at every vertex (hence not smooth/regular there).
 *
 *   4. Counterexample for non-locally-conservative fields (Counterexample 8.8.3):
 *      F(x, y) = (−y, x) (∂Q/∂x − ∂P/∂y = 2 ≠ 0), γ(t) = (t, 0) on [0, 2π],
 *      σ_k(t) = (t, 0) + (1/k)(cos(k²t) − 1, sin(k²t)),  k ∈ ℕ.
 *      - Same endpoints: σ_k(0) = (0, 0), σ_k(2π) = (2π, 0).
 *      - Exact uniform error: ‖σ_k − γ‖_∞ = max_t (2/k)|sin(k²t/2)| = 2/k → 0.
 *      - Arc length: L(σ_k) = ∫_0^{2π} √(1 + k² − 2k sin(k²t)) dt ≥ 4k → ∞.
 *      - Exact line integral: ∫_{σ_k} (−y, x) · ds = 2π for every k ∈ ℕ, while ∫_γ (−y, x) · ds = 0.
 *      Numerical integration uses composite 8-point Gauss–Legendre quadrature with 4k² subintervals.
 */

export type Vec2 = readonly [number, number];

export type ApproxPresetId = 'jagged-loop' | 'spiral-open';

export interface ApproxCurvePreset {
  id: ApproxPresetId;
  /** Short Hebrew label for preset chips. */
  chipHe: string;
  /** Descriptive Hebrew name. */
  nameHe: string;
  /** LTR math formula string. */
  formula: string;
  a: number;
  b: number;
  closed: boolean;
  /** Exact ∫_γ ω · ds for the angle field ω = (−y, x)/(x² + y²). */
  exactAngleIntegral: number;
  exactIntegralLabel: string;
  evalCurve: (t: number) => Vec2;
}

export const APPROX_PRESETS: Record<ApproxPresetId, ApproxCurvePreset> = {
  'jagged-loop': {
    id: 'jagged-loop',
    chipHe: 'לולאה משוננת סגורה',
    nameHe: 'לולאה משוננת סביב הראשית',
    formula: 'γ(t) = (1.5 + 0.25 sin 13t + 0.12 cos 29t)(cos t, sin t),  t ∈ [0, 2π]',
    a: 0,
    b: 2 * Math.PI,
    closed: true,
    exactAngleIntegral: 2 * Math.PI,
    exactIntegralLabel: '2π',
    evalCurve: (t: number): Vec2 => {
      const r = 1.5 + 0.25 * Math.sin(13 * t) + 0.12 * Math.cos(29 * t);
      return [r * Math.cos(t), r * Math.sin(t)];
    },
  },
  'spiral-open': {
    id: 'spiral-open',
    chipHe: 'ספירלה פתוחה [0, 5π/2]',
    nameHe: 'מסילה רדיאלית פתוחה',
    formula: 'γ(t) = (1.6 + 0.4 cos 17t)(cos t, sin t),  t ∈ [0, 5π/2]',
    a: 0,
    b: 2.5 * Math.PI,
    closed: false,
    exactAngleIntegral: 2.5 * Math.PI,
    exactIntegralLabel: '5π/2',
    evalCurve: (t: number): Vec2 => {
      const r = 1.6 + 0.4 * Math.cos(17 * t);
      return [r * Math.cos(t), r * Math.sin(t)];
    },
  },
};

/* ---------- Quintic Hermite C² edge reparametrization ---------- */

/** λ(u) = 10u³ − 15u⁴ + 6u⁵ on [0, 1]. */
export function quinticStep(u: number): number {
  const u2 = u * u;
  const u3 = u2 * u;
  return u3 * (10 + u * (-15 + 6 * u));
}

/** λ'(u) = 30u²(1 − u)² on [0, 1]. */
export function quinticStepDeriv(u: number): number {
  const oneMinusU = 1 - u;
  return 30 * u * u * oneMinusU * oneMinusU;
}

/** λ''(u) = 60u(1 − u)(1 − 2u) on [0, 1]. */
export function quinticStepDeriv2(u: number): number {
  const v = 60 * u * (1 - u) * (1 - 2 * u);
  return v === 0 ? 0 : v;
}

/* ---------- Polygonal & C² approximation on U = ℝ² \ {0} ---------- */

/** Vertices P_j = γ(t_j) of the inscribed k-segment polygon on uniform partition of [a, b]. */
export function inscribedPolygon(curve: ApproxCurvePreset, k: number): Vec2[] {
  const n = Math.max(1, Math.round(k));
  const verts: Vec2[] = [];
  for (let j = 0; j <= n; j++) {
    const t = curve.a + (j * (curve.b - curve.a)) / n;
    verts.push(curve.evalCurve(t));
  }
  return verts;
}

/**
 * Evaluates the inscribed polygonal approximation σ(t) at t ∈ [a, b].
 * When `smoothC2` is true, each edge is reparametrized by the quintic Hermite step λ(u).
 */
export function evalPolygon(curve: ApproxCurvePreset, k: number, t: number, smoothC2 = false): Vec2 {
  const n = Math.max(1, Math.round(k));
  const span = curve.b - curve.a;
  const raw = ((t - curve.a) / span) * n;
  const j = Math.min(n - 1, Math.max(0, Math.floor(raw)));
  const u = Math.min(1, Math.max(0, raw - j));
  const t0 = curve.a + (j * span) / n;
  const t1 = curve.a + ((j + 1) * span) / n;
  const p0 = curve.evalCurve(t0);
  const p1 = curve.evalCurve(t1);
  const s = smoothC2 ? quinticStep(u) : u;
  return [p0[0] + s * (p1[0] - p0[0]), p0[1] + s * (p1[1] - p0[1])];
}

/**
 * Euclidean speed ‖σ'(t)‖₂ of the inscribed polygonal approximation (linear or C² quintic).
 * At vertices u = 0, 1, the C² quintic speed vanishes identically (σ'(t_j) = 0).
 */
export function evalPolygonSpeed(curve: ApproxCurvePreset, k: number, t: number, smoothC2 = false): number {
  const n = Math.max(1, Math.round(k));
  const span = curve.b - curve.a;
  const dt = span / n;
  const raw = ((t - curve.a) / span) * n;
  const j = Math.min(n - 1, Math.max(0, Math.floor(raw)));
  const u = Math.min(1, Math.max(0, raw - j));
  const t0 = curve.a + j * dt;
  const t1 = curve.a + (j + 1) * dt;
  const p0 = curve.evalCurve(t0);
  const p1 = curve.evalCurve(t1);
  const chord = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  const factor = smoothC2 ? quinticStepDeriv(u) : 1;
  return (chord / dt) * factor;
}

/** Exact minimum Euclidean distance from the line segment [p, q] to the origin (0, 0). */
export function segmentDistToOrigin(p: Vec2, q: Vec2): number {
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-18) return Math.hypot(p[0], p[1]);
  const proj = -(p[0] * dx + p[1] * dy) / len2;
  const u = Math.min(1, Math.max(0, proj));
  return Math.hypot(p[0] + u * dx, p[1] + u * dy);
}

/** Minimum distance from the original curve γ([a, b]) to the origin (0, 0) via dense sampling. */
export function marginToOrigin(curve: ApproxCurvePreset, samples = 2400): number {
  let minD = Infinity;
  for (let i = 0; i <= samples; i++) {
    const t = curve.a + (i * (curve.b - curve.a)) / samples;
    const [x, y] = curve.evalCurve(t);
    const d = Math.hypot(x, y);
    if (d < minD) minD = d;
  }
  return minD;
}

/** Exact minimum clearance of all edges of the k-segment inscribed polygon to the origin (0, 0). */
export function polygonClearanceToOrigin(curve: ApproxCurvePreset, k: number): number {
  const verts = inscribedPolygon(curve, k);
  let minD = Infinity;
  for (let j = 1; j < verts.length; j++) {
    const d = segmentDistToOrigin(verts[j - 1], verts[j]);
    if (d < minD) minD = d;
  }
  return minD;
}

/**
 * Estimates the uniform error ‖γ − σ‖_∞ = max_{t ∈ [a, b]} ‖γ(t) − σ(t)‖₂
 * between γ and its k-segment polygonal (or C² quintic) approximation.
 */
export function maxUniformError(
  curve: ApproxCurvePreset,
  k: number,
  smoothC2 = false,
  subSamplesPerEdge = 48,
): number {
  const n = Math.max(1, Math.round(k));
  const verts = inscribedPolygon(curve, n);
  const dt = (curve.b - curve.a) / n;
  let maxErr = 0;
  for (let j = 0; j < n; j++) {
    const t0 = curve.a + j * dt;
    const p0 = verts[j];
    const p1 = verts[j + 1];
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    for (let m = 0; m <= subSamplesPerEdge; m++) {
      const u = m / subSamplesPerEdge;
      const g = curve.evalCurve(t0 + u * dt);
      const s = smoothC2 ? quinticStep(u) : u;
      const err = Math.hypot(g[0] - (p0[0] + s * dx), g[1] - (p0[1] + s * dy));
      if (err > maxErr) maxErr = err;
    }
  }
  return maxErr;
}

export interface LebesgueBallInfo {
  index: number;
  t0: number;
  t1: number;
  center: Vec2;
  end: Vec2;
  /** Maximal safe open-ball radius R_j = ‖γ(t_{j−1})‖₂ so that B(center, R_j) ⊆ ℝ² \ {0}. */
  maxSafeRadius: number;
  /** Maximum distance from center to any point on the subarc γ([t_{j−1}, t_j]). */
  spread: number;
  /** Radius chosen for visual display: strictly ≤ maxSafeRadius, enclosing the subarc whenever valid. */
  drawRadius: number;
  /** True iff the entire subarc γ([t_{j−1}, t_j]) lies strictly inside B(center, maxSafeRadius) ⊆ U. */
  contained: boolean;
  /** Local-potential increment φ_j(P_j) − φ_j(P_{j−1}) for the angle field ω. */
  deltaPhi: number;
}

/**
 * Computes the Lebesgue covering balls B_j = B(γ(t_{j−1}), r_j) ⊆ ℝ² \ {0}
 * and local-potential increments Δφ_j for the angle field ω.
 */
export function lebesgueBalls(curve: ApproxCurvePreset, k: number, subSamples = 48): LebesgueBallInfo[] {
  const n = Math.max(1, Math.round(k));
  const dt = (curve.b - curve.a) / n;
  const balls: LebesgueBallInfo[] = [];
  for (let j = 0; j < n; j++) {
    const t0 = curve.a + j * dt;
    const t1 = curve.a + (j + 1) * dt;
    const center = curve.evalCurve(t0);
    const end = curve.evalCurve(t1);
    const maxSafeRadius = Math.hypot(center[0], center[1]);
    let spread = 0;
    for (let m = 1; m <= subSamples; m++) {
      const g = curve.evalCurve(t0 + (m * dt) / subSamples);
      const d = Math.hypot(g[0] - center[0], g[1] - center[1]);
      if (d > spread) spread = d;
    }
    const contained = spread < maxSafeRadius * (1 - 1e-6);
    const drawRadius = contained
      ? Math.min(maxSafeRadius * 0.96, Math.max(spread * 1.12, 0.14))
      : maxSafeRadius * 0.96;
    const dot = center[0] * end[0] + center[1] * end[1];
    const cross = center[0] * end[1] - center[1] * end[0];
    const deltaPhi = Math.atan2(cross, dot);
    balls.push({
      index: j + 1,
      t0,
      t1,
      center,
      end,
      maxSafeRadius,
      spread,
      drawRadius,
      contained,
      deltaPhi,
    });
  }
  return balls;
}

export interface ContinuousIntegralResult {
  /** Sum Σ_{j=1}^k (φ_j(γ(t_j)) − φ_j(γ(t_{j−1}))). Exact whenever `valid` is true. */
  sum: number;
  /** True iff every subarc γ([t_{j−1}, t_j]) lies strictly inside its safe ball B_j ⊆ U. */
  valid: boolean;
  /** Number of subintervals whose subarc escapes B_j. */
  failedCount: number;
  /** Minimum clearance of the inscribed polygon to the origin. */
  chordClearance: number;
  /** All k ball records. */
  balls: LebesgueBallInfo[];
}

/**
 * Evaluates the continuous-path integral ∫_γ ω · ds = Σ_{j=1}^k (φ_j(γ(t_j)) − φ_j(γ(t_{j−1})))
 * on a uniform k-subdivision of γ.
 */
export function continuousIntegralAngle(curve: ApproxCurvePreset, k: number): ContinuousIntegralResult {
  const balls = lebesgueBalls(curve, k);
  let sum = 0;
  let failedCount = 0;
  for (const b of balls) {
    sum += b.deltaPhi;
    if (!b.contained) failedCount++;
  }
  const chordClearance = polygonClearanceToOrigin(curve, k);
  return {
    sum,
    valid: failedCount === 0,
    failedCount,
    chordClearance,
    balls,
  };
}

/** Dense samples of the original curve γ for crisp plotting. */
export function sampleCurve(curve: ApproxCurvePreset, samples = 720): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = curve.a + (i * (curve.b - curve.a)) / samples;
    pts.push(curve.evalCurve(t));
  }
  return pts;
}

/* ---------- Counterexample 8.8.3: σ_k → γ uniformly, ∫_{σ_k} (−y, x)·ds = 2π ---------- */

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

function gaussLegendre(f: (t: number) => number, a: number, b: number, n: number): number {
  const h = (b - a) / n;
  const half = 0.5 * h;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const mid = a + (i + 0.5) * h;
    for (let m = 0; m < 8; m++) {
      sum += GL8_W[m] * f(mid + half * GL8_X[m]);
    }
  }
  return sum * half;
}

/** Limit straight-line path γ(t) = (t, 0) on [0, 2π]. */
export function counterexampleBase(t: number): Vec2 {
  return [t, 0];
}

/** Oscillating path σ_k(t) = (t, 0) + (1/k)(cos(k²t) − 1, sin(k²t)) on [0, 2π], k ≥ 1. */
export function counterexamplePoint(k: number, t: number): Vec2 {
  const ang = k * k * t;
  return [t + (Math.cos(ang) - 1) / k, Math.sin(ang) / k];
}

/** Derivative σ_k'(t) = (1 − k sin(k²t), k cos(k²t)). */
export function counterexampleDeriv(k: number, t: number): Vec2 {
  const ang = k * k * t;
  return [1 - k * Math.sin(ang), k * Math.cos(ang)];
}

/** Exact uniform distance ‖σ_k − γ‖_∞ = 2/k (attained at t = π/k²). */
export function counterexampleUniformError(k: number): number {
  return 2 / k;
}

/**
 * Numerical quadrature of ∫_{σ_k} (−y, x) · ds on [0, 2π] using 4k² composite 8-point
 * Gauss–Legendre subintervals. Analytically equals 2π for every positive integer k.
 */
export function counterexampleIntegral(k: number): number {
  const sub = Math.max(16, 4 * k * k);
  return gaussLegendre(
    (t) => {
      const [x, y] = counterexamplePoint(k, t);
      const [dx, dy] = counterexampleDeriv(k, t);
      return -y * dx + x * dy;
    },
    0,
    2 * Math.PI,
    sub,
  );
}

/**
 * Numerical arc length L(σ_k) = ∫_0^{2π} √(1 + k² − 2k sin(k²t)) dt.
 * Note: L(σ_k) ≥ 4k and L(σ_k) ~ 2πk → ∞ as k → ∞.
 */
export function counterexampleArcLength(k: number): number {
  const sub = Math.max(16, 4 * k * k);
  return gaussLegendre(
    (t) => {
      const [dx, dy] = counterexampleDeriv(k, t);
      return Math.hypot(dx, dy);
    },
    0,
    2 * Math.PI,
    sub,
  );
}

/** Dense samples of σ_k on [0, 2π] scaled to resolve all k² loops cleanly. */
export function sampleCounterexample(k: number, pointsPerLoop = 28): Vec2[] {
  const total = Math.min(4800, Math.max(240, k * k * pointsPerLoop));
  const pts: Vec2[] = [];
  for (let i = 0; i <= total; i++) {
    const t = (i * 2 * Math.PI) / total;
    pts.push(counterexamplePoint(k, t));
  }
  return pts;
}

/* ---------- Formatting helpers ---------- */

/** Format a number cleanly with Unicode minus and no −0. */
export function fmtNum(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return '—';
  const clean = Math.abs(x) < 1e-9 ? 0 : x;
  const rounded = Number(clean.toFixed(digits));
  const str = String(Object.is(rounded, -0) ? 0 : rounded);
  return str.replace('-', '−');
}

/** Format a value that is frequently a clean multiple of π/2 (e.g. 2π, 5π/2). */
export function fmtMaybeHalfPi(x: number): string {
  if (!Number.isFinite(x)) return '—';
  if (Math.abs(x) < 1e-6) return '0';
  const halves = x / (Math.PI / 2);
  const nearest = Math.round(halves);
  if (nearest !== 0 && Math.abs(halves - nearest) < 1e-4) {
    if (nearest % 2 === 0) {
      const m = nearest / 2;
      if (m === 1) return `π (≈ ${fmtNum(x, 3)})`;
      if (m === -1) return `−π (≈ ${fmtNum(x, 3)})`;
      return `${fmtNum(m, 0)}π (≈ ${fmtNum(x, 3)})`;
    }
    const sign = nearest < 0 ? '−' : '';
    const absN = Math.abs(nearest);
    const num = absN === 1 ? 'π/2' : `${absN}π/2`;
    return `${sign}${num} (≈ ${fmtNum(x, 3)})`;
  }
  return fmtNum(x, 3);
}
