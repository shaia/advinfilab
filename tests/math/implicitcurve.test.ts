/**
 * src/math/implicitcurve.ts, filed by accuracy category.
 * Checks curve parametrizations, closed-form partial and implicit derivatives g', g'' (against exact textbook
 * values and finite differences along the exact root branch), exact polynomial root solvers, singular points,
 * and local uniqueness box classification.
 */

import { describe, expect, it } from 'vitest';
import { relativeError } from '~/math/analysis';
import {
  PRESETS,
  PRESET_IDS,
  checkRectangle,
  evalAt,
  foliumRootsForX,
  nearestParameter,
  osculatingY,
  tangentY,
} from '~/math/implicitcurve';

describe('exact curve parametrizations and singular points', () => {
  it('F(x(u), y(u)) = 0 along u ∈ [0, 1] for all four presets', () => {
    for (const id of PRESET_IDS) {
      const pr = PRESETS[id];
      for (let i = 0; i <= 100; i++) {
        const u = i / 100;
        const [x, y] = pr.point(u);
        expect(Math.abs(pr.F(x, y))).toBeLessThan(1e-11);
      }
    }
  });

  it('every listed singular point lies on the curve with F_y = 0 and matches point(u)', () => {
    for (const id of PRESET_IDS) {
      const pr = PRESETS[id];
      for (const sp of pr.singularPoints) {
        const [px, py] = pr.point(sp.u);
        expect(Math.hypot(px - sp.x, py - sp.y)).toBeLessThan(1e-11);
        expect(Math.abs(pr.F(sp.x, sp.y))).toBeLessThan(1e-11);
        expect(Math.abs(pr.Fy(sp.x, sp.y))).toBeLessThan(1e-11);
        const ev = evalAt(pr, sp.u);
        expect(ev.regular).toBe(false);
        expect(Number.isNaN(ev.g1)).toBe(true);
      }
    }
  });
});

describe('exact implicit derivatives: textbook values and finite-difference cross-checks', () => {
  it('unit circle at (3/5, 4/5): g\' = −3/4, g\'\' = −125/64; at (0, 1): g\' = 0, g\'\' = −1', () => {
    const circle = PRESETS.circle;
    const u345 = Math.acos(0.6) / (2 * Math.PI);
    const ev = evalAt(circle, u345);
    expect(ev.x).toBeCloseTo(0.6, 12);
    expect(ev.y).toBeCloseTo(0.8, 12);
    expect(relativeError(ev.g1, -0.75)).toBeLessThan(1e-12);
    expect(relativeError(ev.g2, -125 / 64)).toBeLessThan(1e-12);

    const top = evalAt(circle, 0.25);
    expect(Math.abs(top.g1)).toBeLessThan(1e-12);
    expect(relativeError(top.g2, -1)).toBeLessThan(1e-12);
  });

  it('tilted ellipse x²+xy+y²−3=0 at (1, 1): F_x = 3, F_y = 3, g\' = −1, g\'\' = −2/3', () => {
    const el = PRESETS.ellipse;
    const ev = evalAt(el, 1 / 6);
    expect(ev.x).toBeCloseTo(1, 12);
    expect(ev.y).toBeCloseTo(1, 12);
    expect(ev.Fx).toBeCloseTo(3, 12);
    expect(ev.Fy).toBeCloseTo(3, 12);
    expect(relativeError(ev.g1, -1)).toBeLessThan(1e-12);
    expect(relativeError(ev.g2, -2 / 3)).toBeLessThan(1e-12);

    // at u = 0.25: (0, √3), F_x = √3, F_y = 2√3, g' = −1/2
    const top = evalAt(el, 0.25);
    expect(Math.abs(top.x)).toBeLessThan(1e-12);
    expect(top.y).toBeCloseTo(Math.sqrt(3), 12);
    expect(relativeError(top.g1, -0.5)).toBeLessThan(1e-12);
  });

  it('folium x³+y³−3xy=0 at (3/2, 3/2): g\' = −1, g\'\' = −32/3', () => {
    const fol = PRESETS.folium;
    const ev = evalAt(fol, 0.5);
    expect(ev.x).toBeCloseTo(1.5, 12);
    expect(ev.y).toBeCloseTo(1.5, 12);
    expect(ev.Fx).toBeCloseTo(2.25, 12);
    expect(ev.Fy).toBeCloseTo(2.25, 12);
    expect(relativeError(ev.g1, -1)).toBeLessThan(1e-12);
    expect(relativeError(ev.g2, -32 / 3)).toBeLessThan(1e-12);
  });

  it('cubic y³−x=0 at (1, 1): g\' = 1/3, g\'\' = −2/9', () => {
    const cub = PRESETS.cubic;
    const ev = evalAt(cub, 2.2 / 2.4);
    expect(ev.x).toBeCloseTo(1, 12);
    expect(ev.y).toBeCloseTo(1, 12);
    expect(ev.Fy).toBeCloseTo(3, 12);
    expect(relativeError(ev.g1, 1 / 3)).toBeLessThan(1e-12);
    expect(relativeError(ev.g2, -2 / 9)).toBeLessThan(1e-12);
  });

  it('g\' and g\'\' match central finite differences of the exact root branch, and Taylor approximations achieve O(h²) and O(h³)', () => {
    const cases: [typeof PRESET_IDS[number], number][] = [
      ['circle', 0.15],
      ['ellipse', 0.2],
      ['folium', 0.55],
      ['cubic', 0.85],
    ];
    const h = 1e-4;
    for (const [id, u] of cases) {
      const pr = PRESETS[id];
      const ev = evalAt(pr, u);
      const nearestRoot = (x: number, yRef: number) =>
        pr.rootsForX(x).reduce((best, r) => (Math.abs(r - yRef) < Math.abs(best - yRef) ? r : best));
      const yPlus = nearestRoot(ev.x + h, ev.y + ev.g1 * h);
      const yMinus = nearestRoot(ev.x - h, ev.y - ev.g1 * h);
      const g1Num = (yPlus - yMinus) / (2 * h);
      const g2Num = (yPlus - 2 * ev.y + yMinus) / (h * h);
      expect(Math.abs(g1Num - ev.g1)).toBeLessThan(1e-6);
      expect(Math.abs(g2Num - ev.g2)).toBeLessThan(1e-3);

      // osculating parabola error at dx = 0.02 is much smaller than tangent line error
      const dx = 0.02;
      const yExact = nearestRoot(ev.x + dx, ev.y + ev.g1 * dx);
      const errTan = Math.abs(yExact - tangentY(ev, ev.x + dx));
      const errOsc = Math.abs(yExact - osculatingY(ev, ev.x + dx));
      expect(errOsc).toBeLessThan(errTan * 0.1 + 1e-12);
    }
  });
});

describe('exact real root solvers and local uniqueness rectangle classification', () => {
  it('foliumRootsForX returns 1, 2, or 3 exact real roots in each regime', () => {
    // x = -1: 1 real root
    const rNeg = foliumRootsForX(-1);
    expect(rNeg).toHaveLength(1);
    expect(Math.abs(PRESETS.folium.F(-1, rNeg[0]))).toBeLessThan(1e-12);

    // x = 1: 3 distinct real roots
    const r1 = foliumRootsForX(1);
    expect(r1).toHaveLength(3);
    for (const y of r1) expect(Math.abs(PRESETS.folium.F(1, y))).toBeLessThan(1e-12);

    // x = 2^(2/3): 2 distinct real roots (double root 2^(1/3) and single root -2*2^(1/3))
    const xVert = 2 ** (2 / 3);
    const rVert = foliumRootsForX(xVert);
    expect(rVert).toHaveLength(2);
    expect(rVert[1]).toBeCloseTo(2 ** (1 / 3), 12);
    for (const y of rVert) expect(Math.abs(PRESETS.folium.F(xVert, y))).toBeLessThan(1e-12);
  });

  it('checkRectangle distinguishes valid IFT box, too-large box, vertical tangent, self-intersection, and C⁰-only cubic', () => {
    // circle at (0, 1): valid at r = 0.4, invalid at r = 1.1
    const cTop = evalAt(PRESETS.circle, 0.25);
    expect(checkRectangle(PRESETS.circle, cTop, 0.4).status).toBe('valid');
    expect(checkRectangle(PRESETS.circle, cTop, 1.1).status).toBe('invalid');

    // circle at (1, 0): vertical tangent, always invalid
    const cVert = evalAt(PRESETS.circle, 0);
    for (const r of [0.1, 0.3, 0.8]) {
      const box = checkRectangle(PRESETS.circle, cVert, r);
      expect(box.status).toBe('invalid');
      expect(box.reason).toBe('vertical-tangent');
    }

    // ellipse at (1, 1): valid at small r, invalid at vertical tangent (2, -1)
    expect(checkRectangle(PRESETS.ellipse, evalAt(PRESETS.ellipse, 1 / 6), 0.3).status).toBe('valid');
    expect(checkRectangle(PRESETS.ellipse, evalAt(PRESETS.ellipse, 0), 0.2).status).toBe('invalid');

    // folium at (3/2, 3/2): valid at small r = 0.15 (stays left of the fold x = 2^(2/3) ≈ 1.587); at (0, 0): invalid
    expect(checkRectangle(PRESETS.folium, evalAt(PRESETS.folium, 0.5), 0.15).status).toBe('valid');
    const folOrigin = evalAt(PRESETS.folium, PRESETS.folium.singularPoints[0].u);
    const folBox = checkRectangle(PRESETS.folium, folOrigin, 0.3);
    expect(folBox.status).toBe('invalid');
    expect(folBox.reason).toBe('non-unique');

    // cubic y³ - x = 0 at (0, 0): continuous-only when r = 0.8 (r_x = 0.36, 0.36^(1/3) ≈ 0.711 < 0.8)
    const cubOrigin = evalAt(PRESETS.cubic, 0.5);
    const cubBox = checkRectangle(PRESETS.cubic, cubOrigin, 0.8);
    expect(cubBox.status).toBe('continuous-only');
    expect(cubBox.reason).toBe('continuous-not-c1');
  });

  it('nearestParameter snaps back close to a point on the curve', () => {
    const circle = PRESETS.circle;
    const u = nearestParameter(circle, 0, 1);
    expect(u).toBeCloseTo(0.25, 2);
  });
});
