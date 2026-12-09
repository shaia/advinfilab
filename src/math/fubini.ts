/**
 * Pure mathematical core for Lesson 9.5 (Fubini's theorem).
 *
 * Covers:
 * - 2D domain presets E ⊆ [0, 1]² with exact vertical/horizontal slice bounds,
 *   exact or high-accuracy slice areas A_x(x₀) = ∫ f(x₀, y) dy and A_y(y₀) = ∫ f(x, y₀) dx,
 *   and composite Gauss–Legendre verification that both iterated orders match the exact integral.
 * - Fubini edge cases & counterexamples:
 *   1. 'unbounded': f(x, y) = (x² − y²)/(x² + y²)² on (0, 1]² — unbounded near (0, 0),
 *      giving iterated integrals +π/4 vs −π/4.
 *   2. 'badslice': f(1/2, y) = χ_Q(y), 0 elsewhere on [0, 1]² — integrable with integral 0,
 *      inner integral fails at x = 1/2 (L(1/2) = 0 < 1 = U(1/2)), yet ∫ L = ∫ U = 0.
 *
 * No DOM or Preact dependencies.
 */

export type DomainPresetId = 'triangle' | 'parabola' | 'sinc';
export type SliceOrder = 'dydx' | 'dxdy';
export type EdgePresetId = 'unbounded' | 'badslice';

/** 8-point Gauss–Legendre nodes and weights on [−1, 1]. */
const GL8_NODES: readonly number[] = [
  -0.9602898564975363,
  -0.7966664774136267,
  -0.525532409916329,
  -0.1834346424956498,
  0.1834346424956498,
  0.525532409916329,
  0.7966664774136267,
  0.9602898564975363,
];

const GL8_WEIGHTS: readonly number[] = [
  0.10122853629037626,
  0.22238103445337447,
  0.31370664587788729,
  0.36268378337836198,
  0.36268378337836198,
  0.31370664587788729,
  0.22238103445337447,
  0.10122853629037626,
];

/** Composite 8-point Gauss–Legendre quadrature of g on [a, b]. */
export function gaussLegendre(g: (t: number) => number, a: number, b: number, panels = 16): number {
  if (a === b) return 0;
  const sign = b < a ? -1 : 1;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const h = (hi - lo) / panels;
  let total = 0;
  for (let k = 0; k < panels; k++) {
    const x0 = lo + k * h;
    const mid = x0 + 0.5 * h;
    const half = 0.5 * h;
    let sum = 0;
    for (let i = 0; i < 8; i++) {
      sum += GL8_WEIGHTS[i] * g(mid + half * GL8_NODES[i]);
    }
    total += half * sum;
  }
  return sign * total;
}

/** Composite Simpson's rule (n even subintervals) for independent cross-checks. */
export function simpson(g: (t: number) => number, a: number, b: number, n = 64): number {
  if (a === b) return 0;
  const m = n % 2 === 0 ? n : n + 1;
  const h = (b - a) / m;
  let sum = g(a) + g(b);
  for (let i = 1; i < m; i++) {
    sum += (i % 2 === 0 ? 2 : 4) * g(a + i * h);
  }
  return (h / 3) * sum;
}

export interface DomainPreset {
  id: DomainPresetId;
  /** Short chip text (LTR math, no English words). */
  chip: string;
  /** Integrand formula (LTR math). */
  formula: string;
  /** Domain description (LTR math). */
  domainText: string;
  /** Symbolic iterated integral in dy dx order (x outer). */
  iteratedDyDx: string;
  /** Symbolic iterated integral in dx dy order (y outer). */
  iteratedDxDy: string;
  /** Exact symbolic value (LTR math). */
  exactText: string;
  /** Exact numeric value of ∬_E f dA. */
  exactValue: number;
  /** Bounding range for f(x, y) on E (for plot y-axis). */
  fRange: readonly [number, number];
  /** Bounding range for slice area A_x(x) and A_y(y). */
  areaRange: readonly [number, number];
  /** Whether dy-inner order has an elementary antiderivative. */
  dyInnerElementary: boolean;
  /** Whether dx-inner order has an elementary antiderivative. */
  dxInnerElementary: boolean;
  /** Integrand f(x, y). */
  f: (x: number, y: number) => number;
  /** Vertical slice bounds [yMin(x), yMax(x)] for x ∈ [0, 1]. */
  yBounds: (x: number) => readonly [number, number];
  /** Horizontal slice bounds [xMin(y), xMax(y)] for y ∈ [0, 1]. */
  xBounds: (y: number) => readonly [number, number];
  /** Exact (or high-precision) vertical slice integral A_x(x) = ∫_{yMin(x)}^{yMax(x)} f(x, y) dy. */
  sliceAreaX: (x: number) => number;
  /** Exact (or high-precision) horizontal slice integral A_y(y) = ∫_{xMin(y)}^{xMax(y)} f(x, y) dx. */
  sliceAreaY: (y: number) => number;
  /** Membership test (x, y) ∈ E. */
  inDomain: (x: number, y: number) => boolean;
}

const sincVal = (x: number) => (Math.abs(x) < 1e-8 ? 1 - (x * x) / 6 : Math.sin(x) / x);

export const DOMAIN_PRESETS: Record<DomainPresetId, DomainPreset> = {
  triangle: {
    id: 'triangle',
    chip: 'e⁻ˣ² (משולש)',
    formula: 'f(x, y) = e⁻ˣ²',
    domainText: '0 ≤ y ≤ x ≤ 1',
    iteratedDyDx: '∫₀¹ (∫₀ˣ e⁻ˣ² dy) dx',
    iteratedDxDy: '∫₀¹ (∫ᵧ¹ e⁻ˣ² dx) dy',
    exactText: '(1 − e⁻¹)/2',
    exactValue: (1 - Math.exp(-1)) / 2,
    fRange: [0, 1.15],
    areaRange: [0, 0.85],
    dyInnerElementary: true,
    dxInnerElementary: false,
    f: (x) => Math.exp(-x * x),
    yBounds: (x) => [0, x],
    xBounds: (y) => [y, 1],
    sliceAreaX: (x) => x * Math.exp(-x * x),
    sliceAreaY: (y) => gaussLegendre((x) => Math.exp(-x * x), y, 1, 12),
    inDomain: (x, y) => x >= 0 && x <= 1 && y >= 0 && y <= x,
  },
  parabola: {
    id: 'parabola',
    chip: 'x + 2y (פרבולה)',
    formula: 'f(x, y) = x + 2y',
    domainText: '0 ≤ x ≤ 1, x² ≤ y ≤ x',
    iteratedDyDx: '∫₀¹ (∫ₓ²ˣ (x + 2y) dy) dx',
    iteratedDxDy: '∫₀¹ (∫ᵧ^√y (x + 2y) dx) dy',
    exactText: '13/60',
    exactValue: 13 / 60,
    fRange: [0, 3.2],
    areaRange: [0, 0.5],
    dyInnerElementary: true,
    dxInnerElementary: true,
    f: (x, y) => x + 2 * y,
    yBounds: (x) => [x * x, x],
    xBounds: (y) => [y, Math.sqrt(Math.max(0, y))],
    sliceAreaX: (x) => 2 * x * x - x * x * x - x * x * x * x,
    sliceAreaY: (y) => 0.5 * y + 2 * y * Math.sqrt(Math.max(0, y)) - 2.5 * y * y,
    inDomain: (x, y) => x >= 0 && x <= 1 && y >= x * x && y <= x,
  },
  sinc: {
    id: 'sinc',
    chip: 'sin(x)/x (משולש)',
    formula: 'f(x, y) = sin(x)/x',
    domainText: '0 ≤ y ≤ x ≤ 1',
    iteratedDyDx: '∫₀¹ (∫₀ˣ (sin x)/x dy) dx',
    iteratedDxDy: '∫₀¹ (∫ᵧ¹ (sin x)/x dx) dy',
    exactText: '1 − cos 1',
    exactValue: 1 - Math.cos(1),
    fRange: [0, 1.15],
    areaRange: [0, 1.05],
    dyInnerElementary: true,
    dxInnerElementary: false,
    f: (x) => sincVal(x),
    yBounds: (x) => [0, x],
    xBounds: (y) => [y, 1],
    sliceAreaX: (x) => Math.sin(x),
    sliceAreaY: (y) => gaussLegendre(sincVal, y, 1, 12),
    inDomain: (x, y) => x >= 0 && x <= 1 && y >= 0 && y <= x,
  },
};

/** Compute the double integral numerically by slicing in the given order. */
export function iteratedIntegralNumeric(presetId: DomainPresetId, order: SliceOrder, panels = 16): number {
  const pr = DOMAIN_PRESETS[presetId];
  if (order === 'dydx') {
    return gaussLegendre(
      (x) => {
        const [y0, y1] = pr.yBounds(x);
        return gaussLegendre((y) => pr.f(x, y), y0, y1, panels);
      },
      0,
      1,
      panels,
    );
  }
  return gaussLegendre(
    (y) => {
      const [x0, x1] = pr.xBounds(y);
      return gaussLegendre((x) => pr.f(x, y), x0, x1, panels);
    },
    0,
    1,
    panels,
  );
}

/** Return the active slice bounds and area for slider position s ∈ [0, 1] and order. */
export function evaluateSlice(presetId: DomainPresetId, order: SliceOrder, s: number) {
  const pr = DOMAIN_PRESETS[presetId];
  const clamped = Math.max(0, Math.min(1, s));
  if (order === 'dydx') {
    const [lo, hi] = pr.yBounds(clamped);
    return {
      s: clamped,
      lo,
      hi,
      area: pr.sliceAreaX(clamped),
      sliceFn: (y: number) => pr.f(clamped, y),
    };
  }
  const [lo, hi] = pr.xBounds(clamped);
  return {
    s: clamped,
    lo,
    hi,
    area: pr.sliceAreaY(clamped),
    sliceFn: (x: number) => pr.f(x, clamped),
  };
}

/* -------------------------------------------------------------------------- */
/*                    Edge cases & Fubini counterexamples                      */
/* -------------------------------------------------------------------------- */

/** Classic unbounded counterexample: f(x, y) = (x² − y²)/(x² + y²)² on (0, 1]². */
export function unboundedF(x: number, y: number): number {
  const r2 = x * x + y * y;
  if (r2 === 0) return 0;
  return (x * x - y * y) / (r2 * r2);
}

/** Exact inner integral g(x) = ∫_0^1 f(x, y) dy = 1/(1 + x²) for x > 0. */
export function unboundedInnerY(x: number): number {
  return 1 / (1 + x * x);
}

/** Exact inner integral h(y) = ∫_0^1 f(x, y) dx = −1/(1 + y²) for y > 0. */
export function unboundedInnerX(y: number): number {
  return -1 / (1 + y * y);
}

/**
 * Exact outer integral of g(x) over [δ, 1]: ∫_δ^1 1/(1 + x²) dx = π/4 − arctan(δ).
 * As δ → 0⁺ this approaches +π/4.
 */
export function unboundedOuterDyDx(delta: number): number {
  const d = Math.max(0, Math.min(1, delta));
  return Math.PI / 4 - Math.atan(d);
}

/**
 * Exact outer integral of h(y) over [δ, 1]: ∫_δ^1 −1/(1 + y²) dy = −(π/4 − arctan(δ)).
 * As δ → 0⁺ this approaches −π/4.
 */
export function unboundedOuterDxDy(delta: number): number {
  return -unboundedOuterDyDx(delta);
}

/**
 * Exact inner integral over [δ, 1] (removing the singularity):
 * ∫_δ^1 f(x, y) dy = 1/(1 + x²) − δ/(x² + δ²).
 * Its outer integral over x ∈ [δ, 1] is identically 0 (Fubini holds on [δ, 1]²!).
 */
export function unboundedInnerYOnCutSquare(x: number, delta: number): number {
  return 1 / (1 + x * x) - delta / (x * x + delta * delta);
}

/**
 * Exact supremum of |f(x, y)| on [δ, 1] × (0, 1] (and on (0, 1] × [δ, 1]):
 * |f(x, y)| = |x² − y²|/(x² + y²)² ≤ 1/(x² + y²) ≤ 1/δ², approached as (x, y) → (δ, 0⁺).
 */
export function unboundedSupFromOrigin(delta: number): number {
  const d = Math.max(1e-6, delta);
  return 1 / (d * d);
}

/**
 * Integrable function with a non-integrable slice at x = 1/2:
 *   f(x, y) = 1 if x = 1/2 and y ∈ Q ∩ [0, 1], else 0.
 *
 * Lower integral L(x) = 0 for all x ∈ [0, 1].
 * Upper integral U(x) = 1 if x = 1/2, else 0.
 */
export function badSliceLower(_x: number): number {
  return 0;
}

export function badSliceUpper(x: number): number {
  return Math.abs(x - 0.5) < 1e-12 ? 1 : 0;
}

/**
 * Upper Darboux sum U(f, P_δ) for the partition P_δ splitting [0, 1] at 1/2 − δ and 1/2 + δ
 * (with δ ∈ (0, 1/2)): the strip [1/2 − δ, 1/2 + δ] × [0, 1] has area 2δ and supremum 1,
 * while the left and right rectangles have supremum 0.
 */
export function badSliceUpperSum(delta: number): number {
  const d = Math.max(0, Math.min(0.5, delta));
  return 2 * d;
}

/** Lower Darboux sum L(f, P) for badslice is always 0. */
export function badSliceLowerSum(): number {
  return 0;
}

/** Outer integrals of L(x) and U(x) on [0, 1] are both 0 (= ∫_{[0,1]²} f). */
export const BAD_SLICE_OUTER_LOWER = 0;
export const BAD_SLICE_OUTER_UPPER = 0;

/** Clean numeric formatter using true minus sign '−'. */
export function fmtNum(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return '∞';
  const rounded = Math.abs(x) < 1e-9 ? 0 : Number(x.toFixed(digits));
  const s = rounded.toString();
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
}
