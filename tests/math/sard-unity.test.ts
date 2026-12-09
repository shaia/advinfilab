import { describe, expect, it } from 'vitest';
import {
  POU_INTERVALS,
  SARD_PRESETS,
  analyzeSquare,
  boxBump1D,
  boxBumpND,
  cornerBump,
  cornerSquare,
  imageAreaOfRect,
  partitionOfUnityValues,
  phi,
  phiDeriv1,
  phiDeriv2,
  phiDerivK,
  phiPolyCoeffs,
  rawCoverBump,
  rawCoverSum,
  smoothCutoff,
} from '~/math/sard-unity';

describe('Sard 2D maps & thin slabs', () => {
  it('fold f(x, y) = (x², y) maps [0, s]² to area s³ with ratio s → 0', () => {
    for (const s of [0.5, 0.2, 0.1, 0.05]) {
      const area = imageAreaOfRect('fold', cornerSquare(0, 0, s));
      expect(area).toBeCloseTo(s ** 3, 12);
      expect(area / (s * s)).toBeCloseTo(s, 12);
    }
  });

  it('fold centered at critical point (0, 0) has ratio s/4 → 0, vs constant |det J| = 1.2 at regular point (0.6, 0)', () => {
    for (const s of [0.4, 0.2, 0.1, 0.05]) {
      const crit = analyzeSquare('fold', [0, 0], s, true);
      expect(crit.absDetAtAnchor).toBe(0);
      expect(crit.imageArea).toBeCloseTo((s ** 3) / 4, 12);
      expect(crit.areaRatio).toBeCloseTo(s / 4, 12);

      const reg = analyzeSquare('fold', [0.6, 0], s, true);
      expect(reg.absDetAtAnchor).toBeCloseTo(1.2, 12);
      expect(reg.areaRatio).toBeCloseTo(1.2, 12);
    }
  });

  it('cusp f(x, y) = (x³ − xy, y) has critical set y = 3x² and critical values 4v³ = 27u²', () => {
    const cusp = SARD_PRESETS.cusp;
    for (const t of [-0.5, -0.25, 0, 0.3, 0.6]) {
      const [x, y] = cusp.critCurve(t);
      expect(y).toBeCloseTo(3 * x * x, 12);
      expect(cusp.detJ(x, y)).toBeCloseTo(0, 12);
      const [u, v] = cusp.f(x, y);
      expect(4 * v ** 3).toBeCloseTo(27 * u ** 2, 10);
    }
    const small = analyzeSquare('cusp', [0, 0], 0.1, true);
    const large = analyzeSquare('cusp', [0, 0], 0.5, true);
    expect(small.areaRatio).toBeLessThan(large.areaRatio);
    expect(small.areaRatio).toBeLessThan(0.05);
  });

  it('quad f(x, y) = (x² + y², y) has critical set x = 0 and critical values parabola u = v²', () => {
    const quad = SARD_PRESETS.quad;
    for (const t of [-0.6, 0, 0.35, 0.8]) {
      const [x, y] = quad.critCurve(t);
      expect(x).toBe(0);
      expect(quad.detJ(x, y)).toBe(0);
      const [u, v] = quad.f(x, y);
      expect(u).toBeCloseTo(v * v, 12);
    }
    const crit = analyzeSquare('quad', [0, 0.35], 0.1, true);
    expect(crit.areaRatio).toBeCloseTo(0.1 / 4, 12);
    const reg = analyzeSquare('quad', [0.6, 0.35], 0.1, true);
    expect(reg.areaRatio).toBeCloseTo(1.2, 12);
  });

  it('actualHalfWidth of f(S) stays inside sardHalfWidth at critical points', () => {
    for (const id of ['fold', 'cusp', 'quad'] as const) {
      const pr = SARD_PRESETS[id];
      const geom = analyzeSquare(id, pr.critAnchor, 0.2, true);
      expect(geom.actualHalfWidth).toBeLessThanOrEqual(geom.sardHalfWidth + 1e-12);
      expect(geom.sardHalfWidth).toBeGreaterThan(0);
    }
  });
});

describe('Smooth bump functions and φ(t) = e^{−1/t}', () => {
  it('φ(t) vanishes for t ≤ 0 and is strictly positive for t > 0', () => {
    for (const t of [-2, -0.5, -1e-6, 0]) {
      expect(phi(t)).toBe(0);
      expect(phiDeriv1(t)).toBe(0);
      expect(phiDeriv2(t)).toBe(0);
    }
    for (const t of [0.05, 0.5, 1, 3]) {
      expect(phi(t)).toBeGreaterThan(0);
      expect(phi(t)).toBeCloseTo(Math.exp(-1 / t), 14);
    }
  });

  it('φ\'(t), φ\'\'(t), and higher derivatives approach 0 as t → 0⁺', () => {
    expect(Math.abs(phiDeriv1(0.02))).toBeLessThan(1e-15);
    expect(Math.abs(phiDeriv2(0.02))).toBeLessThan(1e-12);
    expect(Math.abs(phiDerivK(5, 0.01))).toBeLessThan(1e-20);
  });

  it('P_k(u) has degree 2k and matches exact first/second/fifth derivatives', () => {
    expect(phiPolyCoeffs(1)).toEqual([0, 0, 1]);
    expect(phiPolyCoeffs(2)).toEqual([0, 0, 0, -2, 1]);
    const p5 = phiPolyCoeffs(5);
    expect(p5.length - 1).toBe(10);
    expect(p5[10]).toBe(1);
    for (const t of [0.25, 0.7, 1.5]) {
      expect(phiDerivK(1, t)).toBeCloseTo(phiDeriv1(t), 12);
      expect(phiDerivK(2, t)).toBeCloseTo(phiDeriv2(t), 12);
    }
  });

  it('1D and nD box bumps are strictly positive iff x lies inside the open box', () => {
    expect(boxBump1D(-1, -1, 1)).toBe(0);
    expect(boxBump1D(1, -1, 1)).toBe(0);
    expect(boxBump1D(1.01, -1, 1)).toBe(0);
    expect(boxBump1D(0, -1, 1)).toBeCloseTo(Math.exp(-2), 14);
    expect(boxBump1D(0.99, -1, 1)).toBeGreaterThan(0);

    expect(boxBumpND([0, 0], [-1, -1], [1, 1])).toBeCloseTo(Math.exp(-4), 14);
    expect(boxBumpND([0, 1], [-1, -1], [1, 1])).toBe(0);
    expect(boxBumpND([0.5, -0.5], [-1, -1], [1, 1])).toBeGreaterThan(0);
  });

  it('smoothCutoff transitions smoothly from 0 (x ≤ 0) to 1 (x ≥ 1)', () => {
    expect(smoothCutoff(-0.2)).toBe(0);
    expect(smoothCutoff(0)).toBe(0);
    expect(smoothCutoff(0.5)).toBeCloseTo(0.5, 14);
    expect(smoothCutoff(1)).toBe(1);
    expect(smoothCutoff(1.5)).toBe(1);
    expect(smoothCutoff(0.25)).toBeGreaterThan(0);
    expect(smoothCutoff(0.25)).toBeLessThan(0.5);
  });

  it('cornerBump max(0, 1 − x²) has a corner at x = 1', () => {
    expect(cornerBump(0)).toBe(1);
    expect(cornerBump(1)).toBe(0);
    const h = 1e-6;
    const leftSlope = (cornerBump(1) - cornerBump(1 - h)) / h;
    const rightSlope = (cornerBump(1 + h) - cornerBump(1)) / h;
    expect(leftSlope).toBeCloseTo(-2, 4);
    expect(rightSlope).toBe(0);
  });
});

describe('Partition of unity on [0, 4]', () => {
  it('raw cover bumps do NOT sum to 1 identically', () => {
    const vals = [0.2, 1.0, 2.0, 3.0].map((x) => rawCoverSum(x));
    expect(Math.max(...vals)).toBeGreaterThan(1.4);
    expect(vals.some((v) => Math.abs(v - 1) > 0.25)).toBe(true);
  });

  it('normalized η_k satisfy η_k ≥ 0, supp η_k ⊆ I_k, and ∑ η_k(x) = 1 to machine precision on [0, 4]', () => {
    for (let i = 0; i <= 80; i++) {
      const x = (4 * i) / 80;
      const etas = partitionOfUnityValues(x);
      expect(etas).toHaveLength(POU_INTERVALS.length);
      let sum = 0;
      for (let k = 0; k < etas.length; k++) {
        expect(etas[k]).toBeGreaterThanOrEqual(0);
        const iv = POU_INTERVALS[k];
        if (x <= iv.a || x >= iv.b) {
          expect(etas[k]).toBe(0);
          expect(rawCoverBump(k, x)).toBe(0);
        } else {
          expect(etas[k]).toBeGreaterThan(0);
        }
        sum += etas[k];
      }
      expect(sum).toBeCloseTo(1, 14);
    }
  });
});
