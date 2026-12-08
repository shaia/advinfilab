/**
 * Unit tests for src/math/hessian.ts (lesson 6.4).
 * Checks critical point conditions, exact Hessians against finite differences, Sylvester/eigenvalue
 * classification, slice quadratic domination for definite Hessians, and vanishing quadratic along
 * kernel directions for semidefinite Hessians.
 */

import { describe, expect, it } from 'vitest';
import {
  PRESETS,
  PRESET_IDS,
  classifyHessian2,
  det2,
  eigenvalues2,
  leadingPrincipalMinors,
  quadForm2,
  sliceCurvature,
  sliceQuad,
  sliceRemainder,
  sliceValue,
  taylorQuad2,
  thetaFromPoint,
  trace2,
} from '~/math/hessian';

describe('preset critical points and exact Hessians', () => {
  it('every preset satisfies f(0,0) = 0 and ∇f(0,0) = (0,0)', () => {
    for (const id of PRESET_IDS) {
      const pr = PRESETS[id];
      expect(pr.f(0, 0)).toBe(0);
      expect(pr.grad(0, 0)).toEqual([0, 0]);
    }
  });

  it('exact H_f(0,0) agrees with central second finite differences and hessianAt(0,0)', () => {
    const h = 1e-4;
    for (const id of PRESET_IDS) {
      const pr = PRESETS[id];
      const H0 = pr.hessianAt(0, 0);
      expect(H0).toEqual(pr.H);
      const fxx = (pr.f(h, 0) - 2 * pr.f(0, 0) + pr.f(-h, 0)) / (h * h);
      const fyy = (pr.f(0, h) - 2 * pr.f(0, 0) + pr.f(0, -h)) / (h * h);
      const fxy = (pr.f(h, h) - pr.f(h, -h) - pr.f(-h, h) + pr.f(-h, -h)) / (4 * h * h);
      expect(Math.abs(fxx - pr.H[0][0])).toBeLessThan(1e-6);
      expect(Math.abs(fyy - pr.H[1][1])).toBeLessThan(1e-6);
      expect(Math.abs(fxy - pr.H[0][1])).toBeLessThan(1e-6);
      expect(pr.H[0][1]).toBe(pr.H[1][0]);
    }
  });

  it('classifyHessian2 matches each preset definiteness and Sylvester invariants', () => {
    for (const id of PRESET_IDS) {
      const pr = PRESETS[id];
      expect(classifyHessian2(pr.H)).toBe(pr.definiteness);
    }
    expect(det2(PRESETS['pd-cubic'].H)).toBe(4);
    expect(det2(PRESETS['nd-cubic'].H)).toBe(7);
    expect(trace2(PRESETS['nd-cubic'].H)).toBe(-6);
    expect(det2(PRESETS['saddle-cubic'].H)).toBe(-4);

    // All three semidefinite presets share the exact same Hessian diag(2, 0)
    for (const id of ['psd-min', 'psd-saddle4', 'psd-saddle3'] as const) {
      expect(PRESETS[id].H).toEqual([
        [2, 0],
        [0, 0],
      ]);
      expect(det2(PRESETS[id].H)).toBe(0);
      expect(eigenvalues2(PRESETS[id].H)).toEqual([0, 2]);
    }
  });

  it('eigenvalues2 matches exact closed-form eigenvalues for nd-cubic (−3 ± √2) and zero/nsd cases', () => {
    const [lmin, lmax] = eigenvalues2(PRESETS['nd-cubic'].H);
    expect(lmin).toBeCloseTo(-3 - Math.SQRT2, 12);
    expect(lmax).toBeCloseTo(-3 + Math.SQRT2, 12);
    expect(lmin * lmax).toBeCloseTo(det2(PRESETS['nd-cubic'].H), 12);
    expect(lmin + lmax).toBeCloseTo(trace2(PRESETS['nd-cubic'].H), 12);
    expect(classifyHessian2([[0, 0], [0, 0]])).toBe('zero');
    expect(classifyHessian2([[-2, 0], [0, 0]])).toBe('nsd');
  });
});

describe('local vs global behavior and quadratic dominance', () => {
  it('x² + y² + x³ is strictly positive on 0 < ‖h‖ < 1, PD on x > −1/3, but negative at (−1.5, 0)', () => {
    const pr = PRESETS['pd-cubic'];
    expect(pr.f(-1.5, 0)).toBeCloseTo(-1.125, 12);
    expect(classifyHessian2(pr.hessianAt(-0.2, 0))).toBe('pd');
    expect(classifyHessian2(pr.hessianAt(-0.5, 0))).toBe('indef');
    // For ρ = 0.25, quadratic dominates cubic remainder along every angle
    for (let deg = 0; deg <= 180; deg += 15) {
      for (const t of [-0.25, -0.1, 0.1, 0.25]) {
        const q = sliceQuad(pr, deg, t);
        const r = sliceRemainder(pr, deg, t);
        expect(Math.abs(r)).toBeLessThan(0.3 * q);
        expect(sliceValue(pr, deg, t)).toBeGreaterThan(0);
      }
    }
  });

  it('−x² − 2y² + xy + x³ is strictly negative near 0 but positive at (1.5, 0)', () => {
    const pr = PRESETS['nd-cubic'];
    expect(pr.f(1.5, 0)).toBeCloseTo(1.125, 12);
    for (let deg = 0; deg <= 180; deg += 15) {
      for (const t of [-0.2, 0.2]) {
        expect(sliceValue(pr, deg, t)).toBeLessThan(0);
      }
    }
  });

  it('x² − y² + x³ has positive curvature at θ = 0° and negative curvature at θ = 90°', () => {
    const pr = PRESETS['saddle-cubic'];
    expect(sliceCurvature(pr.H, 0)).toBeCloseTo(2, 12);
    expect(sliceCurvature(pr.H, 90)).toBeCloseTo(-2, 12);
    expect(sliceValue(pr, 0, 0.2)).toBeGreaterThan(0);
    expect(sliceValue(pr, 90, 0.2)).toBeLessThan(0);
  });

  it('semidefinite presets have identical zero quadratic along θ = 90° but opposite higher-order behavior', () => {
    for (const id of ['psd-min', 'psd-saddle4', 'psd-saddle3'] as const) {
      const pr = PRESETS[id];
      expect(Math.abs(sliceCurvature(pr.H, 90))).toBeLessThan(1e-12);
      expect(Math.abs(sliceQuad(pr, 90, 0.5))).toBeLessThan(1e-12);
    }
    expect(sliceValue(PRESETS['psd-min'], 90, 0.5)).toBeCloseTo(0.0625, 12);
    expect(sliceValue(PRESETS['psd-min'], 90, -0.5)).toBeCloseTo(0.0625, 12);
    expect(sliceValue(PRESETS['psd-saddle4'], 90, 0.5)).toBeCloseTo(-0.0625, 12);
    expect(sliceValue(PRESETS['psd-saddle3'], 90, 0.5)).toBeCloseTo(0.125, 12);
    expect(sliceValue(PRESETS['psd-saddle3'], 90, -0.5)).toBeCloseTo(-0.125, 12);
  });
});

describe('3×3 Sylvester minors and helper functions', () => {
  it('leadingPrincipalMinors reproduces lesson 6.4 3-variable examples', () => {
    // Indefinite 3x3 from Q-6.4-3var: Δ_1 = 2, Δ_2 = 4, Δ_3 = -4
    const H1 = [
      [2, 2, 0],
      [2, 4, 2],
      [0, 2, 1],
    ];
    expect(leadingPrincipalMinors(H1)).toEqual([2, 4, -4]);

    // PSD 3x3 from Q-6.4-3var-semi: Δ_1 = 2, Δ_2 = 3, Δ_3 = 0
    const H2 = [
      [2, -1, -1],
      [-1, 2, -1],
      [-1, -1, 2],
    ];
    expect(leadingPrincipalMinors(H2)).toEqual([2, 3, 0]);
  });

  it('taylorQuad2 equals ½ quadForm2 and thetaFromPoint maps plane points to [0, 180]', () => {
    const H = PRESETS['nd-cubic'].H;
    expect(taylorQuad2(H, 2, -1)).toBeCloseTo(0.5 * quadForm2(H, 2, -1), 12);
    expect(taylorQuad2(H, 2, -1)).toBeCloseTo(-4 - 2 - 2, 12);
    expect(thetaFromPoint(1, 0)).toBe(0);
    expect(thetaFromPoint(0, 1)).toBe(90);
    expect(thetaFromPoint(1, 1)).toBe(45);
    expect(thetaFromPoint(-1, -1)).toBe(45);
    expect(thetaFromPoint(-1, 1)).toBe(135);
  });
});
