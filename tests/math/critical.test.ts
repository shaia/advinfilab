/**
 * Unit tests for src/math/critical.ts (lesson 6.2: critical points, Fermat's condition, saddle points,
 * Peano's surface and non-differentiable extrema).
 */

import { describe, expect, it } from 'vitest';
import {
  PRESETS,
  PRESET_IDS,
  degToRad,
  directionalDerivative,
  gradNorm,
  lineSliceValue,
  nearbySpecial,
  parabolaSliceValue,
  peanoLinePositiveRadius,
} from '~/math/critical';

describe('exact identities: critical points and special values of the five presets', () => {
  it('gradient vanishes at every differentiable critical point listed in specialPoints', () => {
    for (const id of PRESET_IDS) {
      const pr = PRESETS[id];
      for (const sp of pr.specialPoints) {
        if (sp.kind === 'nondiff') {
          expect(pr.grad(sp.x, sp.y)).toBeNull();
          expect(gradNorm(pr, sp.x, sp.y)).toBeNull();
        } else {
          const g = pr.grad(sp.x, sp.y);
          expect(g).not.toBeNull();
          expect(Math.hypot(g![0], g![1])).toBeLessThan(1e-14);
        }
      }
    }
  });

  it('analytical gradient matches central differences to 1e-7 across non-singular points', () => {
    const h = 1e-6;
    const pts: [number, number][] = [
      [0.4, -0.7],
      [-1.1, 0.8],
      [0.9, 1.2],
      [-0.3, -0.5],
      [1.0, 0.0],
    ];
    for (const id of PRESET_IDS) {
      const pr = PRESETS[id];
      for (const [x, y] of pts) {
        const g = pr.grad(x, y)!;
        expect(g).not.toBeNull();
        const fx = (pr.f(x + h, y) - pr.f(x - h, y)) / (2 * h);
        const fy = (pr.f(x, y + h) - pr.f(x, y - h)) / (2 * h);
        expect(Math.abs(g[0] - fx)).toBeLessThan(1e-7);
        expect(Math.abs(g[1] - fy)).toBeLessThan(1e-7);
      }
    }
  });

  it('directional derivative equals ∇f(p)·u_θ and matches central differences along the slice', () => {
    const h = 1e-6;
    for (const id of PRESET_IDS) {
      const pr = PRESETS[id];
      for (const deg of [0, 30, 45, 90, 135, 160]) {
        const d = directionalDerivative(pr, 0.5, -0.3, deg)!;
        const num = (lineSliceValue(pr, 0.5, -0.3, deg, h) - lineSliceValue(pr, 0.5, -0.3, deg, -h)) / (2 * h);
        expect(Math.abs(d - num)).toBeLessThan(1e-7);
      }
    }
  });
});

describe('saddle, cubic, Peano and cone mathematical properties', () => {
  it('saddle x² − y² along line at angle θ through origin is t² cos(2θ)', () => {
    const pr = PRESETS.saddle;
    for (const deg of [0, 30, 45, 60, 90, 120, 150]) {
      const c2 = Math.cos(2 * degToRad(deg));
      for (const t of [-0.7, 0.25, 0.9]) {
        expect(Math.abs(lineSliceValue(pr, 0, 0, deg, t) - t * t * c2)).toBeLessThan(1e-14);
      }
    }
  });

  it('cubic x³ + y³ − 3xy: (0,0) is a saddle (opposite signs on y = ±x), (1,1) is a strict local min at −1', () => {
    const pr = PRESETS.cubic;
    expect(pr.f(0, 0)).toBe(0);
    expect(pr.f(1, 1)).toBe(-1);
    // (0,0): on y = −x, f = 3x² > 0; on y = x, f = 2x³ − 3x² < 0 for 0 < |x| < 1.5
    for (const t of [0.1, 0.01, -0.1]) {
      expect(pr.f(t, -t)).toBeGreaterThan(0);
      expect(pr.f(t, t)).toBeLessThan(0);
    }
    // (1,1): strictly > −1 on small circle of radius 0.2
    for (let k = 0; k < 36; k++) {
      const th = (2 * Math.PI * k) / 36;
      expect(pr.f(1 + 0.2 * Math.cos(th), 1 + 0.2 * Math.sin(th))).toBeGreaterThan(-1);
    }
    // non-critical candidate (−1, −1) has non-zero gradient
    expect(gradNorm(pr, -1, -1)!).toBeCloseTo(Math.hypot(6, 6), 12);
  });

  it('Peano surface (y − x²)(y − 2x²): parabola y = 1.5x² gives −¼ t⁴ < 0 everywhere except 0', () => {
    const pr = PRESETS.peano;
    expect(parabolaSliceValue(pr, 0)).toBe(0);
    for (const t of [-1, -0.5, -0.1, 0.05, 0.4, 1]) {
      expect(Math.abs(parabolaSliceValue(pr, t) - -0.25 * t ** 4)).toBeLessThan(1e-15);
      expect(parabolaSliceValue(pr, t)).toBeLessThan(0);
    }
  });

  it('Peano surface: every straight line through (0,0) has a strict local min at 0, with radius r(θ) → 0 as θ → 0', () => {
    const pr = PRESETS.peano;
    expect(peanoLinePositiveRadius(0)).toBe(Infinity);
    expect(peanoLinePositiveRadius(90)).toBe(Infinity);
    expect(peanoLinePositiveRadius(180)).toBe(Infinity);
    for (const deg of [5, 15, 30, 45, 75, 120, 165]) {
      const r = peanoLinePositiveRadius(deg);
      expect(r).toBeGreaterThan(0);
      // strictly positive inside (0, r) on both sides of 0
      for (const frac of [-0.8, -0.3, 0.3, 0.8]) {
        expect(lineSliceValue(pr, 0, 0, deg, frac * r)).toBeGreaterThan(0);
      }
      // negative at midpoint between the two positive roots r and 2r (on the side where sin θ and t cos²θ match sign)
      expect(lineSliceValue(pr, 0, 0, deg, 1.5 * r)).toBeLessThan(0);
    }
    expect(peanoLinePositiveRadius(1)).toBeLessThan(0.01);
  });

  it('cone √(x² + y²): not differentiable at (0,0), ‖∇f‖₂ = 1 everywhere else, slice through origin is |t|', () => {
    const pr = PRESETS.cone;
    expect(pr.f(0, 0)).toBe(0);
    expect(pr.grad(0, 0)).toBeNull();
    expect(directionalDerivative(pr, 0, 0, 35)).toBeNull();
    for (const [x, y] of [
      [1, 0],
      [0, -0.5],
      [0.3, 0.4],
      [-0.7, 0.2],
    ]) {
      expect(gradNorm(pr, x, y)!).toBeCloseTo(1, 12);
    }
    for (const deg of [0, 27, 90, 143]) {
      for (const t of [-0.8, -0.1, 0, 0.1, 0.8]) {
        expect(Math.abs(lineSliceValue(pr, 0, 0, deg, t) - Math.abs(t))).toBeLessThan(1e-14);
      }
    }
  });

  it('nearbySpecial detects special points within tolerance and returns null otherwise', () => {
    expect(nearbySpecial(PRESETS.cubic, 1.03, 0.97)?.label).toBe('(1, 1)');
    expect(nearbySpecial(PRESETS.cubic, 0.02, -0.02)?.label).toBe('(0, 0)');
    expect(nearbySpecial(PRESETS.cubic, 0.5, 0.5)).toBeNull();
  });
});
