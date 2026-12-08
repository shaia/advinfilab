/**
 * Unit tests for src/math/quadform.ts (lesson 6.3).
 * Checks spectral identities (tr = λ₁+λ₂, det = λ₁λ₂, Av = λv, orthonormality),
 * restriction to S¹ (Rayleigh quotient bounds and exact attainment at eigenvectors),
 * Sylvester / 2×2 trace-det classification, and edge cases (scalar, zero, semidefinite, diag(0,-1)).
 */

import { describe, expect, it } from 'vitest';
import {
  PRESETS,
  PRESET_IDS,
  angleDistModPi,
  classify,
  eigenvalues,
  eigensystem,
  evalOnCircle,
  evalQ,
  formatForm,
  invariants,
} from '~/math/quadform';

const MATRICES: Array<[number, number, number]> = [
  [3, 1, 3],
  [-2, 1, -2],
  [1, 1, 1],
  [2, 0, -1],
  [1, 2, 1],
  [0, 0, -1],
  [0, 0, 0],
  [2.5, 0, 2.5],
  [-3, 0, -3],
  [2, 3, 4],
  [-1.5, 2.25, -3.5],
  [0, 1.5, 0],
];

describe('spectral identities for 2×2 symmetric matrices', () => {
  it('λ_min ≤ λ_max, λ_min + λ_max = tr(A), and λ_min · λ_max = Δ₂ = ac − b²', () => {
    for (const [a, b, c] of MATRICES) {
      const [lMin, lMax] = eigenvalues(a, b, c);
      const inv = invariants(a, b, c);
      expect(lMin).toBeLessThanOrEqual(lMax + 1e-15);
      expect(lMin + lMax).toBeCloseTo(inv.trace, 12);
      expect(lMin * lMax).toBeCloseTo(inv.delta2, 12);
    }
  });

  it('eigenvectors are orthonormal and satisfy A v = λ v exactly', () => {
    for (const [a, b, c] of MATRICES) {
      const es = eigensystem(a, b, c);
      const [x1, y1] = es.vMin;
      const [x2, y2] = es.vMax;
      // unit length
      expect(Math.hypot(x1, y1)).toBeCloseTo(1, 12);
      expect(Math.hypot(x2, y2)).toBeCloseTo(1, 12);
      // orthogonal
      expect(x1 * x2 + y1 * y2).toBeCloseTo(0, 12);
      // A vMin = lambdaMin vMin
      expect(a * x1 + b * y1).toBeCloseTo(es.lambdaMin * x1, 12);
      expect(b * x1 + c * y1).toBeCloseTo(es.lambdaMin * y1, 12);
      // A vMax = lambdaMax vMax
      expect(a * x2 + b * y2).toBeCloseTo(es.lambdaMax * x2, 12);
      expect(b * x2 + c * y2).toBeCloseTo(es.lambdaMax * y2, 12);
    }
  });

  it('matches known closed-form eigenvalues from lesson 6.3 questions and examples', () => {
    // Q-6.3-lambda: [[3,1],[1,3]] -> λ = 2, 4
    expect(eigenvalues(3, 1, 3)).toEqual([2, 4]);
    // Q-6.3-entries: [[1,2],[2,1]] -> λ = -1, 3
    expect(eigenvalues(1, 2, 1)).toEqual([-1, 3]);
    // Q-6.3-semi-multi: (x+y)² = [[1,1],[1,1]] -> λ = 0, 2
    expect(eigenvalues(1, 1, 1)).toEqual([0, 2]);
    // Q-6.3-semi-sylv: [[0,0],[0,-1]] -> λ = -1, 0
    expect(eigenvalues(0, 0, -1)).toEqual([-1, 0]);
    // 2xy: [[0,1],[1,0]] -> λ = -1, 1
    expect(eigenvalues(0, 1, 0)).toEqual([-1, 1]);
  });
});

describe('Rayleigh quotient on S¹: λ_min ≤ Q(cos θ, sin θ) ≤ λ_max with exact attainment', () => {
  it('Q(v(θ)) stays between λ_min and λ_max on a dense grid and attains both bounds at θ_min, θ_max', () => {
    for (const [a, b, c] of MATRICES) {
      const es = eigensystem(a, b, c);
      expect(evalOnCircle(a, b, c, es.thetaMin)).toBeCloseTo(es.lambdaMin, 12);
      expect(evalOnCircle(a, b, c, es.thetaMax)).toBeCloseTo(es.lambdaMax, 12);
      // Antipodal symmetry Q(−v) = Q(v)
      expect(evalOnCircle(a, b, c, es.thetaMin + Math.PI)).toBeCloseTo(es.lambdaMin, 12);
      expect(evalOnCircle(a, b, c, es.thetaMax + Math.PI)).toBeCloseTo(es.lambdaMax, 12);

      let minSeen = Infinity;
      let maxSeen = -Infinity;
      const N = 720;
      for (let i = 0; i < N; i++) {
        const th = (2 * Math.PI * i) / N;
        const val = evalOnCircle(a, b, c, th);
        expect(val).toBeGreaterThanOrEqual(es.lambdaMin - 1e-12);
        expect(val).toBeLessThanOrEqual(es.lambdaMax + 1e-12);
        if (val < minSeen) minSeen = val;
        if (val > maxSeen) maxSeen = val;
      }
      expect(minSeen).toBeCloseTo(es.lambdaMin, 3);
      expect(maxSeen).toBeCloseTo(es.lambdaMax, 3);
    }
  });

  it('homogeneity of degree 2: Q(t x, t y) = t² Q(x, y)', () => {
    for (const [a, b, c] of MATRICES) {
      const base = evalQ(a, b, c, 1.3, -0.7);
      for (const t of [-2.5, -1, 0, 0.5, 3]) {
        expect(evalQ(a, b, c, t * 1.3, -t * 0.7)).toBeCloseTo(t * t * base, 11);
      }
    }
  });
});

describe('classification and Sylvester / 2×2 criteria', () => {
  it('classifies all 5 presets and key counterexamples accurately', () => {
    expect(classify(PRESETS.pd.a, PRESETS.pd.b, PRESETS.pd.c)).toBe('pd');
    expect(classify(PRESETS.nd.a, PRESETS.nd.b, PRESETS.nd.c)).toBe('nd');
    expect(classify(PRESETS.psd.a, PRESETS.psd.b, PRESETS.psd.c)).toBe('psd');
    expect(classify(PRESETS.indef.a, PRESETS.indef.b, PRESETS.indef.c)).toBe('indef');
    expect(classify(PRESETS.posEntries.a, PRESETS.posEntries.b, PRESETS.posEntries.c)).toBe('indef');

    // Counterexample to naive Sylvester for semi-definiteness: Δ₁ = 0, Δ₂ = 0 yet NSD
    const inv = invariants(0, 0, -1);
    expect(inv.delta1).toBe(0);
    expect(inv.delta2).toBe(0);
    expect(classify(0, 0, -1)).toBe('nsd');

    // Zero form
    expect(classify(0, 0, 0)).toBe('zero');

    // Q-6.3-2x2: [[2,3],[3,4]] has Δ₁ = 2 > 0, tr = 6 > 0, Δ₂ = −1 < 0 -> indefinite
    expect(invariants(2, 3, 4)).toEqual({ delta1: 2, delta2: -1, trace: 6 });
    expect(classify(2, 3, 4)).toBe('indef');
  });

  it('2×2 Sylvester criterion agrees with eigenvalue classification on non-degenerate matrices', () => {
    for (let a = -3; a <= 3; a += 1) {
      for (let b = -3; b <= 3; b += 1) {
        for (let c = -3; c <= 3; c += 1) {
          const { delta1, delta2 } = invariants(a, b, c);
          const cls = classify(a, b, c);
          if (delta1 > 0 && delta2 > 0) expect(cls).toBe('pd');
          else if (delta1 < 0 && delta2 > 0) expect(cls).toBe('nd');
          else if (delta2 < 0) expect(cls).toBe('indef');
        }
      }
    }
  });

  it('none of the presets start within 0.05 of λ_min (so the find-lmin task requires user action)', () => {
    for (const id of PRESET_IDS) {
      const p = PRESETS[id];
      const [lMin] = eigenvalues(p.a, p.b, p.c);
      const qVal = evalOnCircle(p.a, p.b, p.c, p.theta);
      expect(Math.abs(qVal - lMin)).toBeGreaterThan(0.2);
    }
  });

  it('formatForm and angleDistModPi handle edge cases cleanly', () => {
    expect(formatForm(3, 1, 3)).toBe('3x² + 2xy + 3y²');
    expect(formatForm(1, 2, 1)).toBe('x² + 4xy + y²');
    expect(formatForm(0, 0, -1)).toBe('−y²');
    expect(formatForm(0, 0, 0)).toBe('0');
    expect(angleDistModPi(Math.PI + 0.1, 0.1)).toBeCloseTo(0, 12);
    expect(angleDistModPi(0, Math.PI - 0.05)).toBeCloseTo(0.05, 12);
  });
});
