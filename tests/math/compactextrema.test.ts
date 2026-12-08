/**
 * Unit tests for src/math/compactextrema.ts (lesson 6.5 — absolute extrema on compact and unbounded domains).
 * Checks exact closed-form critical points, boundary extrema, coercive cutoff threshold, and non-attained infimum
 * against dense numerical scans.
 */

import { describe, expect, it } from 'vitest';
import { relativeError } from '~/math/analysis';
import {
  PRESETS,
  PRESET_IDS,
  TRI_S1,
  TRI_S2,
  boundaryValue,
  unattainedCircleMin,
  unattainedHyperbolaCrossing,
  type PresetId,
} from '~/math/compactextrema';

function scanBoundary(id: PresetId, R: number, N = 20_000): { min: number; max: number } {
  const pr = PRESETS[id];
  let min = Infinity;
  let max = -Infinity;
  const extraS = pr.corners.map((c) => c.s ?? 0);
  for (let i = 0; i < N; i++) {
    const v = boundaryValue(pr, i / N, R);
    if (v < min) min = v;
    if (v > max) max = v;
  }
  for (const s of extraS) {
    const v = boundaryValue(pr, s, R);
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max };
}

describe('exact critical points and gradients', () => {
  it('gradient vanishes at every reported interior critical point', () => {
    for (const id of PRESET_IDS) {
      const pr = PRESETS[id];
      for (const c of pr.interiorCrit(5)) {
        const [gx, gy] = pr.grad(c.x, c.y);
        expect(Math.hypot(gx, gy)).toBeLessThan(1e-12);
        expect(Math.abs(pr.f(c.x, c.y) - c.value)).toBeLessThan(1e-12);
        expect(pr.inDomain(c.x, c.y, 5)).toBe(true);
      }
    }
  });

  it('disc: f(x,y) = x² − xy + y² − x has interior global min −1/3 at (2/3, 1/3) and boundary global max 1 + 3√3/4', () => {
    const pr = PRESETS.disc;
    expect(relativeError(pr.f(2 / 3, 1 / 3), -1 / 3)).toBeLessThan(1e-15);
    const maxPt = pr.boundaryPoint(5 / 12, 1);
    expect(Math.abs(maxPt[0] + Math.sqrt(3) / 2)).toBeLessThan(1e-12);
    expect(Math.abs(maxPt[1] - 0.5)).toBeLessThan(1e-12);
    expect(relativeError(pr.f(maxPt[0], maxPt[1]), 1 + (3 * Math.sqrt(3)) / 4)).toBeLessThan(1e-14);
    expect(pr.globalMin(1).value).toBeCloseTo(-1 / 3, 14);
    expect(pr.globalMax(1).value).toBeCloseTo(1 + (3 * Math.sqrt(3)) / 4, 14);
    // Boundary min at s = 1/12 is strictly greater than interior min −1/3
    const bEx = pr.boundaryExtrema(1);
    expect(bEx.min.value).toBeCloseTo(1 - (3 * Math.sqrt(3)) / 4, 14);
    expect(bEx.min.value).toBeGreaterThan(pr.globalMin(1).value);
  });

  it('rect: f(x,y) = x² − 2xy + 2y attains global min 0 at corner (0,0) and edge-middle (2,2) (s = 0.6), max 9 at (3,0)', () => {
    const pr = PRESETS.rect;
    expect(pr.boundaryPoint(0, 1)).toEqual([0, 0]);
    expect(pr.boundaryPoint(0.3, 1)).toEqual([3, 0]);
    const [xMid, yMid] = pr.boundaryPoint(0.6, 1);
    expect(xMid).toBeCloseTo(2, 12);
    expect(yMid).toBeCloseTo(2, 12);
    expect(pr.f(2, 2)).toBe(0);
    expect(pr.f(0, 0)).toBe(0);
    expect(pr.f(3, 0)).toBe(9);
    expect(pr.f(1, 1)).toBe(1);
  });

  it('triangle: f(x,y) = 2xy − x − y attains global max 3/2 strictly at hypotenuse midpoint (3/2, 3/2) (s = 0.5)', () => {
    const pr = PRESETS.triangle;
    const [mx, my] = pr.boundaryPoint(0.5, 1);
    expect(mx).toBeCloseTo(1.5, 12);
    expect(my).toBeCloseTo(1.5, 12);
    expect(pr.f(mx, my)).toBeCloseTo(1.5, 14);
    // Corners and interior critical point are all strictly below 1.5
    for (const c of [...pr.corners, ...pr.interiorCrit(1)]) {
      expect(c.value).toBeLessThan(1.5);
    }
    expect(pr.globalMin(1).value).toBe(-3);
    expect(pr.globalMax(1).value).toBe(1.5);
    expect(pr.boundaryPoint(TRI_S1, 1)[0]).toBeCloseTo(3, 12);
    expect(pr.boundaryPoint(TRI_S2, 1)[1]).toBeCloseTo(3, 12);
  });
});

describe('unbounded domains: coercive cutoff vs unattained infimum', () => {
  it('coercive: x² + y² − 4x + 2y has exact min R² − 2√5 R on ∂B[0, R], exceeding f(0,0) = 0 iff R > 2√5', () => {
    const pr = PRESETS.coercive;
    const Rstar = 2 * Math.sqrt(5);
    expect(pr.cutoffThreshold).toBeCloseTo(Rstar, 14);
    expect(pr.boundaryExtrema(4.4).min.value).toBeLessThan(0);
    expect(pr.boundaryExtrema(4.5).min.value).toBeGreaterThan(0);
    expect(pr.boundaryExtrema(5).min.value).toBeCloseTo(25 - 10 * Math.sqrt(5), 12);
    // Interior critical point (2, −1) lies inside B(0, R) for R > √5
    expect(pr.interiorCrit(2).length).toBe(0);
    expect(pr.interiorCrit(2.5).length).toBe(1);
    expect(pr.interiorCrit(5)[0].value).toBe(-5);
  });

  it('unattained: x² + (xy − 1)² > 0 everywhere, approaches 0 along (1/n, n), and ∂B[0, R] dips toward 0 as R grows', () => {
    const pr = PRESETS.unattained;
    expect(pr.globalMin(5).attained).toBe(false);
    expect(pr.globalMin(5).value).toBe(0);
    for (const n of [1, 5, 20, 100]) {
      expect(pr.f(1 / n, n)).toBeCloseTo(1 / (n * n), 14);
    }
    const cross5 = unattainedHyperbolaCrossing(5);
    expect(cross5).not.toBeNull();
    const [cx, cy] = cross5!;
    expect(Math.hypot(cx, cy)).toBeCloseTo(5, 12);
    expect(cx * cy).toBeCloseTo(1, 12);
    expect(pr.f(cx, cy)).toBeCloseTo(cx * cx, 14);
    expect(pr.f(cx, cy)).toBeLessThan(0.05);
    const bmin5 = unattainedCircleMin(5);
    expect(bmin5.value).toBeGreaterThan(0);
    expect(bmin5.value).toBeLessThanOrEqual(pr.f(cx, cy) + 1e-12);
  });
});

describe('boundary extrema cross-checked against dense scans and projection round-trip', () => {
  it('boundaryExtrema matches a 20,000-point scan of ∂K for every preset', () => {
    for (const id of PRESET_IDS) {
      const pr = PRESETS[id];
      const radii = pr.compact ? [1] : [2, 3.5, 5];
      for (const R of radii) {
        const scan = scanBoundary(id, R);
        const ex = pr.boundaryExtrema(R);
        expect(Math.abs(ex.min.value - scan.min)).toBeLessThan(1e-4);
        expect(Math.abs(ex.max.value - scan.max)).toBeLessThan(1e-3);
        const [bx, by] = pr.boundaryPoint(ex.min.s!, R);
        expect(Math.abs(pr.f(bx, by) - ex.min.value)).toBeLessThan(1e-10);
      }
    }
  });

  it('projectToBoundary recovers s for points already on ∂K', () => {
    for (const id of PRESET_IDS) {
      const pr = PRESETS[id];
      const R = pr.compact ? 1 : 3;
      for (const s of [0.12, 0.37, 0.61, 0.88]) {
        const [x, y] = pr.boundaryPoint(s, R);
        const sBack = pr.projectToBoundary(x, y, R);
        const [x2, y2] = pr.boundaryPoint(sBack, R);
        expect(Math.hypot(x - x2, y - y2)).toBeLessThan(1e-9);
      }
    }
  });
});
