/**
 * Unit tests for src/math/funcdependence.ts (lesson 7.7 — functional dependence).
 * Checks exact Jacobians against central differences, exact determinants and ranks against numerical 2×2 rank,
 * collapse identities (v = u², u² + v² = 1), and non-constant rank counterexamples.
 */

import { describe, expect, it } from 'vitest';
import {
  PRESETS,
  PRESET_IDS,
  det2x2,
  evaluateAt,
  mapPolyline,
  matrixRank2x2,
  sampleBallBoundary,
  sampleBallWeb,
  sampleGrid,
  type Mat2,
  type PresetId,
} from '~/math/funcdependence';

function numericJacobian(f: (x: number, y: number) => [number, number], x: number, y: number, h = 1e-6): Mat2 {
  const [uPx, vPx] = f(x + h, y);
  const [uMx, vMx] = f(x - h, y);
  const [uPy, vPy] = f(x, y + h);
  const [uMy, vMy] = f(x, y - h);
  return [
    [(uPx - uMx) / (2 * h), (uPy - uMy) / (2 * h)],
    [(vPx - vMx) / (2 * h), (vPy - vMy) / (2 * h)],
  ];
}

describe('exact Jacobians, determinants, and ranks', () => {
  const testPoints: [number, number][] = [
    [0.5, 0.3],
    [-0.7, 0.4],
    [1.1, -0.9],
    [-0.4, -0.6],
    [0.8, -0.8],
    [0, 0.7],
  ];

  it('analytical Jacobians match central finite differences to 10⁻⁸ for all presets', () => {
    for (const id of PRESET_IDS) {
      const pr = PRESETS[id];
      for (const [x, y] of testPoints) {
        const J = pr.jacobian(x, y);
        const Jn = numericJacobian(pr.f, x, y);
        for (let i = 0; i < 2; i++)
          for (let j = 0; j < 2; j++) expect(Math.abs(J[i][j] - Jn[i][j])).toBeLessThan(1e-8);
      }
    }
  });

  it('closed-form det and rank agree with det2x2(J) and matrixRank2x2(J)', () => {
    for (const id of PRESET_IDS) {
      for (const [x, y] of testPoints) {
        const ev = evaluateAt(id, x, y);
        expect(ev.valid).toBe(true);
        expect(Math.abs(ev.det - det2x2(ev.J))).toBeLessThan(1e-12);
        expect(ev.rank).toBe(matrixRank2x2(ev.J));
      }
    }
  });
});

describe('dependent presets: exact 1D collapse and constant rank 1', () => {
  it('parab (x + y, (x + y)²) satisfies v = u², det ≡ 0, rank ≡ 1 everywhere including (0, 0)', () => {
    const pts: [number, number][] = [
      [0, 0],
      [0.4, 0.3],
      [-0.6, 0.6],
      [1.2, 0.8],
      [-1.0, -0.5],
    ];
    for (const [x, y] of pts) {
      const ev = evaluateAt('parab', x, y);
      expect(ev.f[1]).toBeCloseTo(ev.f[0] ** 2, 12);
      expect(ev.det).toBe(0);
      expect(ev.rank).toBe(1);
    }
    const web = sampleBallWeb(PRESETS.parab, 0.5, 0.4, 0.3);
    for (const curve of web.imageCurves) {
      for (const [u, v] of curve) expect(Math.abs(v - u * u)).toBeLessThan(1e-12);
    }
  });

  it('circle (x/r, y/r) satisfies u² + v² = 1, det ≡ 0, rank ≡ 1 off origin, and is invalid at (0, 0)', () => {
    const origin = evaluateAt('circle', 0, 0);
    expect(origin.valid).toBe(false);
    expect(Number.isNaN(origin.rank)).toBe(true);

    for (const [x, y] of [
      [1, 0],
      [0, -0.5],
      [0.6, 0.8],
      [-0.3, 0.4],
    ] as [number, number][]) {
      const ev = evaluateAt('circle', x, y);
      expect(ev.valid).toBe(true);
      expect(ev.f[0] ** 2 + ev.f[1] ** 2).toBeCloseTo(1, 12);
      expect(ev.det).toBe(0);
      expect(ev.rank).toBe(1);
    }
    const web = sampleBallWeb(PRESETS.circle, 0.7, 0.5, 0.25);
    for (const curve of web.imageCurves) {
      for (const [u, v] of curve) expect(Math.abs(u * u + v * v - 1)).toBeLessThan(1e-12);
    }
  });
});

describe('independent and non-constant rank presets', () => {
  it('indep (x + y, x² − y²) has det = −2(x + y): rank 1 on x + y = 0, rank 2 off it', () => {
    const onLine = evaluateAt('indep', 0.6, -0.6);
    expect(onLine.det).toBeCloseTo(0, 12);
    expect(onLine.rank).toBe(1);

    const offLine = evaluateAt('indep', 0.7, 0.5);
    expect(offLine.det).toBeCloseTo(-2.4, 12);
    expect(offLine.rank).toBe(2);
  });

  it('drop (x, xy) has det = x: rank 1 at (0, 0) and on x = 0, rank 2 in every neighborhood', () => {
    const atOrigin = evaluateAt('drop', 0, 0);
    expect(atOrigin.det).toBe(0);
    expect(atOrigin.rank).toBe(1);

    const onAxis = evaluateAt('drop', 0, 0.9);
    expect(onAxis.det).toBe(0);
    expect(onAxis.rank).toBe(1);

    const nearby = evaluateAt('drop', 0.01, 0);
    expect(nearby.det).toBeCloseTo(0.01, 12);
    expect(nearby.rank).toBe(2);

    // Points inside B((0, 0), 0.4) with the same u = 0.2 achieve distinct v values: no v = G(u) near (0, 0)
    const [u1, v1] = PRESETS.drop.f(0.2, 0.1);
    const [u2, v2] = PRESETS.drop.f(0.2, -0.1);
    expect(u1).toBe(u2);
    expect(v1).not.toBe(v2);
  });

  it('sampling helpers produce non-empty valid curves for every preset', () => {
    for (const id of PRESET_IDS as PresetId[]) {
      const pr = PRESETS[id];
      const grid = sampleGrid(pr);
      expect(grid.horizontal.length).toBeGreaterThan(0);
      expect(grid.vertical.length).toBeGreaterThan(0);
      const bnd = sampleBallBoundary(0.6, 0.4, 0.2);
      expect(bnd.length).toBe(97);
      const mapped = mapPolyline(pr, bnd);
      expect(mapped.length).toBeGreaterThan(0);
    }
  });
});
