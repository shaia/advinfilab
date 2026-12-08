/**
 * src/math/lagrangeone.ts — exact verification of all four constrained optimization presets for lesson 7.5.
 */

import { describe, expect, it } from 'vitest';
import { PRESETS, PRESET_IDS, evalAt, fmtVec, nearestT } from '~/math/lagrangeone';

describe('constraint satisfaction: p(t) lies on g(x, y) = 0 for every preset', () => {
  it('g(p(t)) = 0 along the entire parameter interval for all four presets', () => {
    for (const id of PRESET_IDS) {
      const pr = PRESETS[id];
      for (let i = 0; i <= 40; i++) {
        const t = pr.tMin + ((pr.tMax - pr.tMin) * i) / 40;
        const ev = evalAt(pr, t);
        expect(Math.abs(ev.g)).toBeLessThan(1e-12);
      }
    }
  });
});

describe('exact closed-form identities for the four presets', () => {
  it('xy on x² + y² = 2: f(p(t)) = sin(2t), det = −4 cos(2t), extrema ±1 with λ = ±½', () => {
    const pr = PRESETS.xy;
    for (const t of [0, 0.3, Math.PI / 4, 1.2, Math.PI, (5 * Math.PI) / 4, 5.1]) {
      const ev = evalAt(pr, t);
      expect(ev.f).toBeCloseTo(Math.sin(2 * t), 12);
      expect(ev.det).toBeCloseTo(-4 * Math.cos(2 * t), 12);
      expect(ev.singular).toBe(false);
    }
    const max1 = evalAt(pr, Math.PI / 4);
    expect(max1.p[0]).toBeCloseTo(1, 12);
    expect(max1.p[1]).toBeCloseTo(1, 12);
    expect(max1.f).toBeCloseTo(1, 12);
    expect(max1.det).toBeCloseTo(0, 12);
    expect(max1.parallel).toBe(true);
    expect(max1.lambda).toBeCloseTo(0.5, 12);

    const min1 = evalAt(pr, (3 * Math.PI) / 4);
    expect(min1.p[0]).toBeCloseTo(-1, 12);
    expect(min1.p[1]).toBeCloseTo(1, 12);
    expect(min1.f).toBeCloseTo(-1, 12);
    expect(min1.parallel).toBe(true);
    expect(min1.lambda).toBeCloseTo(-0.5, 12);
  });

  it('x + 2y on x² + 4y² = 8: max 4 at (2, 1) with λ = 1/4, min −4 at (−2, −1) with λ = −1/4', () => {
    const pr = PRESETS.ellipse;
    for (const t of [0, 0.5, Math.PI / 4, 2.1, (5 * Math.PI) / 4]) {
      const ev = evalAt(pr, t);
      expect(ev.f).toBeCloseTo(2 * Math.SQRT2 * (Math.cos(t) + Math.sin(t)), 12);
      expect(ev.det).toBeCloseTo(8 * Math.SQRT2 * (Math.sin(t) - Math.cos(t)), 12);
      expect(ev.singular).toBe(false);
    }
    const maxPt = evalAt(pr, Math.PI / 4);
    expect(maxPt.p[0]).toBeCloseTo(2, 12);
    expect(maxPt.p[1]).toBeCloseTo(1, 12);
    expect(maxPt.f).toBeCloseTo(4, 12);
    expect(maxPt.parallel).toBe(true);
    expect(maxPt.lambda).toBeCloseTo(0.25, 12);

    const minPt = evalAt(pr, (5 * Math.PI) / 4);
    expect(minPt.p[0]).toBeCloseTo(-2, 12);
    expect(minPt.p[1]).toBeCloseTo(-1, 12);
    expect(minPt.f).toBeCloseTo(-4, 12);
    expect(minPt.parallel).toBe(true);
    expect(minPt.lambda).toBeCloseTo(-0.25, 12);
  });

  it('x² + y² on line x + 2y = 5: f(p(t)) = 5 + 5t², det = 10t, unique min 5 at (1, 2) with λ = 2', () => {
    const pr = PRESETS.line;
    expect(pr.compact).toBe(false);
    for (const t of [-1.5, -0.5, 0, 0.7, 1.5]) {
      const ev = evalAt(pr, t);
      expect(ev.f).toBeCloseTo(5 + 5 * t * t, 12);
      expect(ev.det).toBeCloseTo(10 * t, 12);
      expect(ev.singular).toBe(false);
    }
    const minPt = evalAt(pr, 0);
    expect(minPt.p).toEqual([1, 2]);
    expect(minPt.f).toBe(5);
    expect(minPt.det).toBe(0);
    expect(minPt.parallel).toBe(true);
    expect(minPt.lambda).toBe(2);
    // Non-compact: grows unboundedly
    expect(evalAt(pr, 1.5).f).toBeCloseTo(16.25, 12);
  });

  it('cusp regularity failure: f = x on y² − x³ = 0 has global min 0 at (0, 0) where ∇g = 0 and λ does not exist', () => {
    const pr = PRESETS.cusp;
    const origin = evalAt(pr, 0);
    expect(origin.p).toEqual([0, 0]);
    expect(origin.f).toBe(0);
    expect(origin.gradF).toEqual([1, 0]);
    expect(origin.gradG).toEqual([0, 0]);
    expect(origin.singular).toBe(true);
    expect(origin.parallel).toBe(false);
    expect(origin.lambda).toBeNull();

    // At every t ≠ 0, det = 2t³ ≠ 0 so ∇f and ∇g are NEVER parallel anywhere on the cusp
    for (const t of [-1.2, -0.5, -0.1, 0.1, 0.5, 1.2]) {
      const ev = evalAt(pr, t);
      expect(ev.f).toBeCloseTo(t * t, 12);
      expect(ev.f).toBeGreaterThan(0);
      expect(ev.det).toBeCloseTo(2 * t ** 3, 12);
      expect(ev.singular).toBe(false);
      expect(ev.parallel).toBe(false);
      expect(ev.lambda).toBeNull();
    }
  });
});

describe('criticalPoints table consistency and nearestT pointer projection', () => {
  it('every declared criticalPoint matches evalAt(pr, cp.t) to 1e-12', () => {
    for (const id of PRESET_IDS) {
      const pr = PRESETS[id];
      for (const cp of pr.criticalPoints) {
        const ev = evalAt(pr, cp.t);
        expect(ev.p[0]).toBeCloseTo(cp.p[0], 12);
        expect(ev.p[1]).toBeCloseTo(cp.p[1], 12);
        expect(ev.f).toBeCloseTo(cp.f, 12);
        expect(ev.det).toBeCloseTo(0, 12);
        if (cp.lambda === null) {
          expect(ev.singular).toBe(true);
          expect(ev.lambda).toBeNull();
        } else {
          expect(ev.parallel).toBe(true);
          expect(ev.lambda).toBeCloseTo(cp.lambda, 12);
        }
      }
    }
  });

  it('nearestT recovers the parameter of points on and near the constraint', () => {
    // Circle: (2, 2) projects to (1, 1), t = π/4
    expect(nearestT(PRESETS.xy, 2, 2)).toBeCloseTo(Math.PI / 4, 10);
    // Line: (0, 0) projects orthogonally to (1, 2), t = 0
    expect(nearestT(PRESETS.line, 0, 0)).toBeCloseTo(0, 10);
    // Line: point at t = 1 is (3, 1)
    expect(nearestT(PRESETS.line, 3, 1)).toBeCloseTo(1, 10);
    // Ellipse: (2, 1) is at t = π/4
    expect(nearestT(PRESETS.ellipse, 2, 1)).toBeCloseTo(Math.PI / 4, 5);
    // Cusp: (−0.5, 0) projects to the cusp tip (0, 0), t = 0
    expect(Math.abs(nearestT(PRESETS.cusp, -0.5, 0))).toBeLessThan(1e-4);
    // Cusp: (1, 1) is at t = 1
    expect(nearestT(PRESETS.cusp, 1, 1)).toBeCloseTo(1, 5);
  });

  it('fmtVec avoids −0 and formats cleanly', () => {
    expect(fmtVec([-1e-12, 2])).toBe('(0, 2)');
    expect(fmtVec([1.25, -0.5])).toBe('(1.25, −0.5)');
  });
});
