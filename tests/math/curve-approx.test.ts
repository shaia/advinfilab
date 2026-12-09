import { describe, expect, it } from 'vitest';
import { relativeError } from '~/math/analysis';
import {
  APPROX_PRESETS,
  continuousIntegralAngle,
  counterexampleArcLength,
  counterexampleBase,
  counterexampleIntegral,
  counterexamplePoint,
  counterexampleUniformError,
  evalPolygon,
  evalPolygonSpeed,
  inscribedPolygon,
  marginToOrigin,
  maxUniformError,
  polygonClearanceToOrigin,
  quinticStep,
  quinticStepDeriv,
  quinticStepDeriv2,
} from '~/math/curve-approx';

describe('quintic Hermite C² step λ(u) = 10u³ − 15u⁴ + 6u⁵: exact identities', () => {
  it('satisfies exact boundary values λ(0)=0, λ(1)=1 and vanishing 1st & 2nd derivatives at endpoints', () => {
    expect(quinticStep(0)).toBe(0);
    expect(quinticStep(1)).toBe(1);
    expect(quinticStep(0.5)).toBe(0.5);

    expect(quinticStepDeriv(0)).toBe(0);
    expect(quinticStepDeriv(1)).toBe(0);
    expect(relativeError(quinticStepDeriv(0.5), 15 / 8)).toBeLessThan(1e-14);

    expect(quinticStepDeriv2(0)).toBe(0);
    expect(quinticStepDeriv2(1)).toBe(0);
    expect(quinticStepDeriv2(0.5)).toBe(0);
  });

  it('is monotone non-decreasing on [0, 1] and matches numerical derivatives', () => {
    const h = 1e-5;
    for (let i = 1; i < 20; i++) {
      const u = i / 20;
      expect(quinticStepDeriv(u)).toBeGreaterThan(0);
      expect(quinticStep(u)).toBeGreaterThanOrEqual(0);
      expect(quinticStep(u)).toBeLessThanOrEqual(1);
      // Odd symmetry around (1/2, 1/2)
      expect(relativeError(quinticStep(u) + quinticStep(1 - u), 1)).toBeLessThan(1e-14);
      // Numerical derivative check
      const d1 = (quinticStep(u + h) - quinticStep(u - h)) / (2 * h);
      const d2 = (quinticStepDeriv(u + h) - quinticStepDeriv(u - h)) / (2 * h);
      // central difference with h = 1e-5: relative error ~h² f'''/f' ~ 1e-9 and rounding ~1e-16/h; bound 1e-6 with margin
      expect(relativeError(d1, quinticStepDeriv(u))).toBeLessThan(1e-6);
      if (u === 0.5) expect(Math.abs(d2)).toBeLessThan(1e-9); // λ''(1/2) = 0 exactly: absolute bound from rounding ~1e-16/h
      else expect(relativeError(d2, quinticStepDeriv2(u))).toBeLessThan(1e-6);
    }
  });

  it('produces zero speed at every polygon vertex while preserving endpoints', () => {
    const curve = APPROX_PRESETS['jagged-loop'];
    const k = 12;
    const verts = inscribedPolygon(curve, k);
    expect(verts).toHaveLength(k + 1);

    const startLinear = evalPolygon(curve, k, curve.a, false);
    const startC2 = evalPolygon(curve, k, curve.a, true);
    const endC2 = evalPolygon(curve, k, curve.b, true);
    // exact distance 0 (σ passes through the vertices): absolute bound at the rounding level of the curve size (~2)
    expect(Math.hypot(startLinear[0] - verts[0][0], startLinear[1] - verts[0][1])).toBeLessThan(1e-14);
    expect(Math.hypot(startC2[0] - verts[0][0], startC2[1] - verts[0][1])).toBeLessThan(1e-14);
    expect(Math.hypot(endC2[0] - verts[k][0], endC2[1] - verts[k][1])).toBeLessThan(1e-14);

    // At interior vertices t_j, C² speed is 0 (absolute bound: exact 0 up to floating-point u rounding)
    for (let j = 0; j < k; j++) {
      const tj = curve.a + (j * (curve.b - curve.a)) / k;
      expect(evalPolygonSpeed(curve, k, tj, true)).toBeLessThan(1e-24);
      expect(evalPolygonSpeed(curve, k, tj + 0.5 * ((curve.b - curve.a) / k), true)).toBeGreaterThan(0);
    }
  });
});

describe('polygonal approximation & clearance inside U = ℝ² \\ {0}: convergence', () => {
  it('converges uniformly to γ as k grows for both linear and C² approximations', () => {
    const loop = APPROX_PRESETS['jagged-loop'];
    const err8 = maxUniformError(loop, 8, false);
    const err24 = maxUniformError(loop, 24, false);
    const err60 = maxUniformError(loop, 60, false);
    const err120 = maxUniformError(loop, 120, false);
    expect(err24).toBeLessThan(err8);
    expect(err60).toBeLessThan(err24);
    expect(err120).toBeLessThan(err60);
    expect(err120).toBeLessThan(0.15);

    const errC2_24 = maxUniformError(loop, 24, true);
    const errC2_120 = maxUniformError(loop, 120, true);
    expect(errC2_120).toBeLessThan(errC2_24);
    expect(errC2_120).toBeLessThan(0.25);
  });

  it('maintains positive clearance to the origin once k is fine enough', () => {
    const loop = APPROX_PRESETS['jagged-loop'];
    const spiral = APPROX_PRESETS['spiral-open'];
    expect(marginToOrigin(loop)).toBeGreaterThan(1.1);
    expect(marginToOrigin(spiral)).toBeGreaterThan(1.19);

    expect(polygonClearanceToOrigin(loop, 16)).toBeGreaterThan(1.0);
    expect(polygonClearanceToOrigin(spiral, 20)).toBeGreaterThan(1.0);
  });
});

describe('continuous-path integral via local potentials: exact invariance', () => {
  it('computes exact 2π for jagged-loop once Lebesgue balls cover every subarc', () => {
    const loop = APPROX_PRESETS['jagged-loop'];
    // Very coarse k = 3 leaves balls; fine k ≥ 12 covers every subarc inside B_j ⊆ U
    const coarse = continuousIntegralAngle(loop, 3);
    expect(coarse.valid).toBe(false);

    for (const k of [12, 18, 32, 64]) {
      const res = continuousIntegralAngle(loop, k);
      expect(res.valid).toBe(true);
      expect(res.failedCount).toBe(0);
      expect(relativeError(res.sum, 2 * Math.PI)).toBeLessThan(1e-13);
    }
  });

  it('computes exact 5π/2 for spiral-open on [0, 5π/2] independently of partition k', () => {
    const spiral = APPROX_PRESETS['spiral-open'];
    const expected = 2.5 * Math.PI;
    for (const k of [16, 24, 48, 80]) {
      const res = continuousIntegralAngle(spiral, k);
      expect(res.valid).toBe(true);
      expect(res.failedCount).toBe(0);
      expect(relativeError(res.sum, expected)).toBeLessThan(1e-13);
    }
  });
});

describe('counterexample 8.8.3: σ_k → γ uniformly yet ∫_{σ_k} (−y, x)·ds = 2π', () => {
  it('shares exact endpoints with γ(t) = (t, 0) and has uniform error ‖σ_k − γ‖_∞ = 2/k → 0', () => {
    for (const k of [1, 2, 3, 6, 12]) {
      const p0 = counterexamplePoint(k, 0);
      const pEnd = counterexamplePoint(k, 2 * Math.PI);
      const g0 = counterexampleBase(0);
      const gEnd = counterexampleBase(2 * Math.PI);
      // exact distance 0 (shared endpoints): absolute bound at the rounding level of the coordinates (≤ 2π)
      expect(Math.hypot(p0[0] - g0[0], p0[1] - g0[1])).toBeLessThan(1e-14);
      expect(Math.hypot(pEnd[0] - gEnd[0], pEnd[1] - gEnd[1])).toBeLessThan(1e-12);

      // Peak distance occurs at t = π / k² and equals 2/k exactly
      const tPeak = Math.PI / (k * k);
      const peak = counterexamplePoint(k, tPeak);
      const base = counterexampleBase(tPeak);
      const dist = Math.hypot(peak[0] - base[0], peak[1] - base[1]);
      expect(relativeError(dist, counterexampleUniformError(k))).toBeLessThan(1e-13);
      expect(counterexampleUniformError(k)).toBe(2 / k);
    }
  });

  it('gives ∫_{σ_k} (−y, x)·ds = 2π for every integer k ≥ 1 while L(σ_k) ≥ 4k → ∞', () => {
    for (const k of [1, 2, 3, 5, 8, 12]) {
      const val = counterexampleIntegral(k);
      expect(relativeError(val, 2 * Math.PI)).toBeLessThan(1e-11);

      const len = counterexampleArcLength(k);
      expect(len).toBeGreaterThanOrEqual(4 * k);
    }
    expect(counterexampleArcLength(12)).toBeGreaterThan(70);
  });
});

describe('convergence: ‖γ − σ‖_∞ of inscribed polygons on a circle of radius 2', () => {
  // r(1 − cos(π/k)) is the exact sagitta of a chord of the circle of radius r = 2 over an arc 2π/k
  const circle = { ...APPROX_PRESETS['jagged-loop'], evalCurve: (t: number) => [2 * Math.cos(t), 2 * Math.sin(t)] as const };
  const ks = [16, 32, 64];
  const linear = ks.map((k) => maxUniformError(circle, k, false));
  const c2 = ks.map((k) => maxUniformError(circle, k, true));

  it('the linear polygon error equals the closed form 2(1 − cos(π/k))', () => {
    ks.forEach((k, i) => {
      expect(relativeError(linear[i], 2 * (1 - Math.cos(Math.PI / k)))).toBeLessThan(1e-9);
    });
  });

  it('the linear polygon error has observed order 2 at every doubling of k', () => {
    for (let i = 0; i + 1 < ks.length; i++) {
      const order = Math.log2(linear[i] / linear[i + 1]);
      expect(order).toBeGreaterThan(1.9);
      expect(order).toBeLessThan(2.1);
    }
  });

  it('the C² quintic-reparametrized error has observed order 1 at every doubling of k', () => {
    for (let i = 0; i + 1 < ks.length; i++) {
      const order = Math.log2(c2[i] / c2[i + 1]);
      expect(order).toBeGreaterThan(0.9);
      expect(order).toBeLessThan(1.1);
    }
  });
});
