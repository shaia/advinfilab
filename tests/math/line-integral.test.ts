/**
 * src/math/line-integral.ts, filed by accuracy category.
 * Verifies exact analytical line integrals of lesson 8.3, algebraic linearity, orientation reversal,
 * reparametrization invariance (including warped speeds), cumulative work curves, and the ML bound
 * with its equality characterization.
 */

import { describe, expect, it } from 'vitest';
import { relativeError } from '~/math/analysis';
import {
  PARABOLA_LENGTH,
  PRESETS,
  TWO_PI,
  cumulativeWork,
  curveLength,
  gaussLegendre,
  lineIntegral,
  mlBound,
  normalizeCurve,
  reparamCurve,
  reverseCurve,
  sampleWorkCurve,
  type Curve2D,
  type Field2D,
} from '~/math/line-integral';

describe('exact analytical values: built-in presets of lesson 8.3', () => {
  it('rotational field (-y, x) on unit circle CCW equals 2π (Q-8.3-circle)', () => {
    const { field, curve, exactIntegral } = PRESETS.rotational;
    const val = lineIntegral(field, curve);
    expect(relativeError(val, TWO_PI)).toBeLessThan(1e-13);
    expect(exactIntegral).toBe(TWO_PI);
  });

  it('radial field (x, y) on unit circle CCW equals 0 (orthogonal to tangent)', () => {
    const { field, curve, exactIntegral } = PRESETS.radial;
    const val = lineIntegral(field, curve);
    // Exact zero: absolute tolerance absorbs IEEE 754 sin/cos cancellation around [0, 2π]
    expect(Math.abs(val)).toBeLessThan(1e-14);
    expect(exactIntegral).toBe(0);
  });

  it('field (x², xy) on parabola (t, t²), t ∈ [0, 1], equals 11/15 (Q-8.3-parabola)', () => {
    const { field, curve, exactIntegral } = PRESETS.parabola;
    const exact = 11 / 15;
    const val = lineIntegral(field, curve);
    expect(relativeError(val, exact)).toBeLessThan(1e-14);
    expect(exactIntegral).toBe(exact);
  });

  it('field (y, 0) on boundary of unit square [0, 1]² CCW equals −1 (Q-8.3-square)', () => {
    const { field, curve, exactIntegral } = PRESETS.square;
    const val = lineIntegral(field, curve);
    expect(relativeError(val, -1)).toBeLessThan(1e-14);
    expect(exactIntegral).toBe(-1);
  });

  it('exact arc lengths L(γ) match closed forms for all four presets', () => {
    expect(relativeError(curveLength(PRESETS.rotational.curve), TWO_PI)).toBeLessThan(1e-13);
    expect(relativeError(curveLength(PRESETS.radial.curve), TWO_PI)).toBeLessThan(1e-13);
    expect(relativeError(curveLength(PRESETS.parabola.curve), PARABOLA_LENGTH)).toBeLessThan(1e-13);
    expect(relativeError(curveLength(PRESETS.square.curve), 4)).toBeLessThan(1e-14);
  });

  it('cumulative work W(t) matches closed form on parabola and unit circle', () => {
    // On parabola: W(t) = t^3 / 3 + 2 t^5 / 5
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const w = cumulativeWork(PRESETS.parabola.field, PRESETS.parabola.curve, t);
      const exact = (t ** 3) / 3 + (2 * t ** 5) / 5;
      if (t === 0) expect(Math.abs(w)).toBeLessThan(1e-15);
      else expect(relativeError(w, exact)).toBeLessThan(1e-14);
    }
    // On rotational unit circle: W(t) = t
    for (const t of [0.5, Math.PI, 1.5 * Math.PI, TWO_PI]) {
      const w = cumulativeWork(PRESETS.rotational.field, PRESETS.rotational.curve, t);
      expect(relativeError(w, t)).toBeLessThan(1e-13);
    }
  });
});

describe('algebraic properties: linearity and orientation reversal (Proposition 8.3.2)', () => {
  it('linearity: ∫(αF + βG)·ds = α∫F·ds + β∫G·ds on smooth and piecewise-smooth curves', () => {
    const F: Field2D = (x, y) => [x * x - y, x * y + 1];
    const G: Field2D = (x, y) => [Math.sin(y), Math.cos(x)];
    const alpha = 3.5;
    const beta = -2.25;
    const comb: Field2D = (x, y) => {
      const f = F(x, y);
      const g = G(x, y);
      return [alpha * f[0] + beta * g[0], alpha * f[1] + beta * g[1]];
    };
    for (const preset of Object.values(PRESETS)) {
      const lhs = lineIntegral(comb, preset.curve);
      const rhs = alpha * lineIntegral(F, preset.curve) + beta * lineIntegral(G, preset.curve);
      expect(relativeError(lhs, rhs)).toBeLessThan(1e-12);
    }
  });

  it('orientation reversal: ∫_{γ⁻} F·ds = −∫_γ F·ds for every preset', () => {
    for (const preset of Object.values(PRESETS)) {
      const fwd = lineIntegral(preset.field, preset.curve);
      const rev = lineIntegral(preset.field, reverseCurve(preset.curve));
      if (Math.abs(fwd) < 1e-12) {
        // Exact zero for radial preset: absolute tolerance
        expect(Math.abs(rev)).toBeLessThan(1e-14);
      } else {
        expect(relativeError(rev, -fwd)).toBeLessThan(1e-13);
      }
    }
  });
});

describe('reparametrization invariance (Theorem 8.3.3)', () => {
  it('smooth orientation-preserving speed warp preserves total work across all presets', () => {
    for (const preset of Object.values(PRESETS)) {
      const base = normalizeCurve(preset.curve, { reversed: false, warped: false });
      const warped = normalizeCurve(preset.curve, { reversed: false, warped: true });
      const wBase = lineIntegral(preset.field, base);
      const wWarped = lineIntegral(preset.field, warped);
      if (Math.abs(wBase) < 1e-12) {
        expect(Math.abs(wWarped)).toBeLessThan(1e-13);
      } else {
        expect(relativeError(wWarped, wBase)).toBeLessThan(1e-12);
      }
      // Also check sampleWorkCurve final endpoint matches
      const samples = sampleWorkCurve(preset.field, warped, 120);
      const last = samples[samples.length - 1].w;
      if (Math.abs(wBase) < 1e-12) {
        expect(Math.abs(last)).toBeLessThan(1e-12);
      } else {
        expect(relativeError(last, wBase)).toBeLessThan(1e-11);
      }
    }
  });

  it('quadratic bijection φ(u) = a + (b − a)u² preserves line integral', () => {
    for (const preset of [PRESETS.rotational, PRESETS.parabola, PRESETS.square]) {
      const { a, b } = preset.curve;
      const delta = reparamCurve(
        preset.curve,
        (u) => a + (b - a) * u * u,
        (u) => 2 * (b - a) * u,
        0,
        1,
      );
      const val = lineIntegral(preset.field, delta);
      expect(relativeError(val, preset.exactIntegral)).toBeLessThan(1e-11);
    }
  });

  it('orientation-reversing reparametrization φ(u) = 1 − u² flips sign (Q-8.3-reparam-num)', () => {
    const F: Field2D = (x, y) => [y, x * x];
    const gamma: Curve2D = {
      a: 0,
      b: 1,
      breaks: [0, 1],
      pos: (t) => [t, t ** 3],
      vel: (t) => [1, 3 * t * t],
      closed: false,
    };
    const exact = 17 / 20;
    expect(relativeError(lineIntegral(F, gamma), exact)).toBeLessThan(1e-14);
    const delta = reparamCurve(gamma, (u) => 1 - u * u, (u) => -2 * u, 0, 1);
    expect(relativeError(lineIntegral(F, delta), -exact)).toBeLessThan(1e-14);
  });

  it('traversing the unit circle twice doubles the integral (not a reparametrization)', () => {
    const twice: Curve2D = {
      a: 0,
      b: 2 * TWO_PI,
      breaks: [0, 2 * TWO_PI],
      pos: (t) => [Math.cos(t), Math.sin(t)],
      vel: (t) => [-Math.sin(t), Math.cos(t)],
      closed: true,
    };
    expect(relativeError(lineIntegral(PRESETS.rotational.field, twice), 2 * TWO_PI)).toBeLessThan(1e-13);
  });
});

describe('ML bound and equality characterization (Theorem 8.3.4)', () => {
  it('|∫_γ F·ds| ≤ L(γ) · max ‖F(γ(t))‖₂ for every preset', () => {
    for (const preset of Object.values(PRESETS)) {
      const res = mlBound(preset.field, preset.curve);
      expect(res.absIntegral).toBeLessThanOrEqual(res.bound + 1e-12);
      expect(relativeError(res.bound, preset.exactLength * preset.exactMaxNorm)).toBeLessThan(1e-4);
    }
  });

  it('equality holds in the ML bound when F is the unit tangent vector field along γ', () => {
    // Rotational field (-y, x) is the exact unit tangent on the unit circle
    const rotBound = mlBound(PRESETS.rotational.field, PRESETS.rotational.curve);
    expect(relativeError(rotBound.absIntegral, rotBound.bound)).toBeLessThan(1e-13);

    // Custom non-circular smooth curve (parabola) with F(x, y) = M * T(x) = M * (1, 2x) / sqrt(1 + 4x²)
    const M = 3.5;
    const unitTangentParabola: Field2D = (x, _y) => {
      const denom = Math.hypot(1, 2 * x);
      return [M / denom, (2 * M * x) / denom];
    };
    const paraBound = mlBound(unitTangentParabola, PRESETS.parabola.curve);
    expect(relativeError(paraBound.maxNorm, M)).toBeLessThan(1e-12);
    expect(relativeError(paraBound.integral, M * PARABOLA_LENGTH)).toBeLessThan(1e-12);
    expect(relativeError(paraBound.absIntegral, paraBound.bound)).toBeLessThan(1e-12);
  });

  it('half-circle radius 2 with F(x, y) = (x², y²) gives ML bound 8π and exact integral −16/3 (Q-8.3-bound)', () => {
    const halfCircle: Curve2D = {
      a: 0,
      b: Math.PI,
      breaks: [0, Math.PI],
      pos: (t) => [2 * Math.cos(t), 2 * Math.sin(t)],
      vel: (t) => [-2 * Math.sin(t), 2 * Math.cos(t)],
      closed: false,
    };
    const F: Field2D = (x, y) => [x * x, y * y];
    const res = mlBound(F, halfCircle);
    expect(relativeError(res.length, TWO_PI)).toBeLessThan(1e-13);
    expect(relativeError(res.maxNorm, 4)).toBeLessThan(1e-12);
    expect(relativeError(res.bound, 8 * Math.PI)).toBeLessThan(1e-12);
    expect(relativeError(res.integral, -16 / 3)).toBeLessThan(1e-13);
    expect(res.absIntegral).toBeLessThan(res.bound);
  });
});

describe('convergence: composite 5-point Gauss–Legendre error shrinks at order 10 in the panel width', () => {
  // ∫_0^12 sin x dx = 1 − cos 12; panels 2, 4, 8 give relative errors ~4e-4, 3e-8, 2e-11, far above rounding (~1e-15)
  const exact = 1 - Math.cos(12);
  const panels = [2, 4, 8];
  const errs = panels.map((p) => relativeError(gaussLegendre(Math.sin, 0, 12, p), exact));

  it('errors decrease at every doubling and stay above the rounding floor', () => {
    expect(errs[0]).toBeGreaterThan(errs[1]);
    expect(errs[1]).toBeGreaterThan(errs[2]);
    expect(errs[2]).toBeGreaterThan(1e-13);
  });

  it('the observed order log₂(e_p / e_{2p}) is at least 10 − 0.3 at every doubling', () => {
    for (let i = 0; i + 1 < errs.length; i++) {
      expect(Math.log2(errs[i] / errs[i + 1])).toBeGreaterThan(9.7);
    }
  });
});
