/**
 * Unit tests for src/math/taylor2d.ts: exact Taylor polynomials, exact directional derivatives g', g'', g''',
 * Lagrange remainder points θ₁ and θ₂, rigorous error bounds M₂/2 and M₃/6, domain checks, and o(‖h‖²) decay.
 */

import { describe, expect, it } from 'vitest';
import { relativeError } from '~/math/analysis';
import {
  PRESETS,
  PRESET_IDS,
  evalG,
  evalG1,
  evalG2,
  evalG3,
  evalP1,
  evalP2,
  evaluateStep,
} from '~/math/taylor2d';

describe('exact Taylor polynomials P₁ and P₂ quoted in lesson 6.1', () => {
  it('e^x cos y at (0,0): P₂(h₁,h₂) = 1 + h₁ + ½h₁² − ½h₂², and P₂(0.1, −0.2) = 1.085 (Q-6.1-approx)', () => {
    const pr = PRESETS.excos;
    expect(evalP1(pr, 0.1, -0.2)).toBeCloseTo(1.1, 14);
    expect(evalP2(pr, 0.1, -0.2)).toBeCloseTo(1.085, 14);
    for (const [h1, h2] of [
      [0.4, -0.3],
      [-0.5, 0.6],
      [0.2, 0.2],
    ]) {
      expect(evalP2(pr, h1, h2)).toBeCloseTo(1 + h1 + 0.5 * h1 * h1 - 0.5 * h2 * h2, 14);
    }
  });

  it('e^x sin y at (0,0): P₁ = h₂ and P₂ = h₂ + h₁h₂ (mixed coefficient is 1, not ½)', () => {
    const pr = PRESETS.exsin;
    for (const [h1, h2] of [
      [0.3, 0.4],
      [-0.2, 0.5],
      [0.1, 0.2],
    ]) {
      expect(evalP1(pr, h1, h2)).toBeCloseTo(h2, 14);
      expect(evalP2(pr, h1, h2)).toBeCloseTo(h2 + h1 * h2, 14);
    }
  });

  it('ln(1 + x + 2y) at (0,0): P₂(h) = u − ½u² with u = h₁ + 2h₂', () => {
    const pr = PRESETS.ln;
    for (const [h1, h2] of [
      [0.2, 0.1],
      [-0.1, 0.2],
      [-0.2, -0.2],
    ]) {
      const u = h1 + 2 * h2;
      expect(evalP1(pr, h1, h2)).toBeCloseTo(u, 14);
      expect(evalP2(pr, h1, h2)).toBeCloseTo(u - 0.5 * u * u, 14);
    }
  });

  it('x³ + xy² − y³ at (1,0): P₂ = 1 + 3h₁ + 3h₁² + h₂² and exact remainder f − P₂ = h₁³ + h₁h₂² − h₂³', () => {
    const pr = PRESETS.cubic;
    for (const [h1, h2] of [
      [0.4, 0.2],
      [-0.5, 0.3],
      [0.6, -0.4],
    ]) {
      const res = evaluateStep(pr, h1, h2);
      expect(res.p1Val).toBeCloseTo(1 + 3 * h1, 14);
      expect(res.p2Val).toBeCloseTo(1 + 3 * h1 + 3 * h1 * h1 + h2 * h2, 14);
      const exactR2 = h1 ** 3 + h1 * h2 ** 2 - h2 ** 3;
      expect(res.fVal - res.p2Val).toBeCloseTo(exactR2, 14);
    }
  });
});

describe('exact derivatives g′, g″, g‴ match finite differences of g(t) = f(a + t h)', () => {
  it('central differences agree with evalG1, evalG2, evalG3 across all four presets', () => {
    const dt = 1e-4;
    for (const id of PRESET_IDS) {
      const pr = PRESETS[id];
      const [h1, h2] = [0.24, 0.18];
      for (const t of [0.2, 0.5, 0.8]) {
        const g1Num = (evalG(pr, h1, h2, t + dt) - evalG(pr, h1, h2, t - dt)) / (2 * dt);
        const g2Num = (evalG1(pr, h1, h2, t + dt) - evalG1(pr, h1, h2, t - dt)) / (2 * dt);
        const g3Num = (evalG2(pr, h1, h2, t + dt) - evalG2(pr, h1, h2, t - dt)) / (2 * dt);
        expect(Math.abs(evalG1(pr, h1, h2, t) - g1Num)).toBeLessThan(1e-7);
        expect(Math.abs(evalG2(pr, h1, h2, t) - g2Num)).toBeLessThan(1e-7);
        expect(Math.abs(evalG3(pr, h1, h2, t) - g3Num)).toBeLessThan(1e-6);
      }
    }
  });
});

describe('Lagrange remainder points θ₁ and θ₂ and rigorous bounds', () => {
  const steps: [number, number][] = [
    [0.4, 0],
    [0, 0.4],
    [0.3, -0.2],
    [-0.2, 0.3],
    [0.2, 0.2],
    [-0.2, -0.2],
  ];

  it('f(a+h) − P₁(h) = ½ g″(θ₁) and f(a+h) − P₂(h) = ⅙ g‴(θ₂) with θ₁, θ₂ ∈ (0, 1)', () => {
    for (const id of PRESET_IDS) {
      const pr = PRESETS[id];
      for (const [h1, h2] of steps) {
        const res = evaluateStep(pr, h1, h2);
        expect(res.inDomain).toBe(true);
        expect(res.theta1).not.toBeNull();
        expect(res.theta2).not.toBeNull();
        const t1 = res.theta1!;
        const t2 = res.theta2!;
        expect(t1).toBeGreaterThan(0);
        expect(t1).toBeLessThan(1);
        expect(t2).toBeGreaterThan(0);
        expect(t2).toBeLessThan(1);
        const lhs1 = res.fVal - res.p1Val;
        const rhs1 = 0.5 * evalG2(pr, h1, h2, t1);
        expect(Math.abs(lhs1 - rhs1)).toBeLessThan(1e-11);
        const lhs2 = res.fVal - res.p2Val;
        const rhs2 = evalG3(pr, h1, h2, t2) / 6;
        expect(Math.abs(lhs2 - rhs2)).toBeLessThan(1e-11);
      }
    }
  });

  it('cubic preset has θ₁ = 1/3 exactly whenever the cubic remainder is nonzero', () => {
    const pr = PRESETS.cubic;
    for (const [h1, h2] of [
      [0.4, 0.2],
      [0.5, -0.3],
      [-0.4, 0.1],
    ]) {
      const res = evaluateStep(pr, h1, h2);
      expect(relativeError(res.theta1!, 1 / 3)).toBeLessThan(1e-12);
    }
  });

  it('ln(1 + x + 2y): θ₁ shifts past 0.4 near the boundary 1 + x + 2y = 0, and leaves domain beyond it', () => {
    const pr = PRESETS.ln;
    const nearBoundary = evaluateStep(pr, -0.2, -0.2); // s = -0.6
    expect(nearBoundary.inDomain).toBe(true);
    expect(nearBoundary.theta1!).toBeGreaterThan(0.4);
    expect(nearBoundary.theta1!).toBeLessThan(0.5);

    const outside = evaluateStep(pr, -0.4, -0.4); // 1 + (-0.4) + (-0.8) = -0.2 <= 0
    expect(outside.inDomain).toBe(false);
    expect(outside.theta1).toBeNull();
    expect(outside.bound3).toBe(Infinity);
  });

  it('rigorous bounds M₂/2 (|h₁|+|h₂|)² and M₃/6 (|h₁|+|h₂|)³ dominate actual errors and sampled partials', () => {
    for (const id of PRESET_IDS) {
      const pr = PRESETS[id];
      const [ax, ay] = pr.base;
      for (const [h1, h2] of steps) {
        const res = evaluateStep(pr, h1, h2);
        expect(res.err1).toBeLessThanOrEqual(res.bound2 + 1e-15);
        expect(res.err2).toBeLessThanOrEqual(res.bound3 + 1e-15);
        for (let k = 0; k <= 20; k++) {
          const t = k / 20;
          const x = ax + t * h1;
          const y = ay + t * h2;
          for (const d2 of pr.hess(x, y)) expect(Math.abs(d2)).toBeLessThanOrEqual(res.m2 + 1e-12);
          for (const d3 of pr.third(x, y)) expect(Math.abs(d3)).toBeLessThanOrEqual(res.m3 + 1e-12);
        }
      }
    }
  });

  it('Peano o(‖h‖²) decay: |f(a+h) − P₂(h)| / ‖h‖² → 0 linearly in ‖h‖ as h → 0', () => {
    for (const id of PRESET_IDS) {
      const pr = PRESETS[id];
      const rLarge = evaluateStep(pr, 0.1, -0.08);
      const rSmall = evaluateStep(pr, 0.001, -0.0008);
      const qLarge = rLarge.err2 / (rLarge.norm2 * rLarge.norm2);
      const qSmall = rSmall.err2 / (rSmall.norm2 * rSmall.norm2);
      expect(qSmall).toBeLessThan(qLarge / 50);
      expect(qSmall).toBeLessThan(1e-2);
    }
  });
});
