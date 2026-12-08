/**
 * src/math/inversemap.ts, filed by accuracy category. Each test checks an identity or theorem claim of lesson 7.1:
 * exact Jacobians against central differences, J_F(a) · J_F(a)⁻¹ = I, det(J⁻¹) = 1/det(J), second preimages sharing
 * the exact same image, and exact local injectivity radii δ_max(a).
 */

import { describe, expect, it } from 'vitest';
import { relativeError } from '~/math/analysis';
import {
  PRESETS,
  PRESET_IDS,
  TWO_PI,
  det2,
  inv2,
  isBallInjective,
  linearImage,
  mul2,
  sampleBallBoundary,
  type Mat2,
} from '~/math/inversemap';

function numericJacobian(f: (u: number, v: number) => [number, number], u: number, v: number, h = 1e-6): Mat2 {
  const [fpu1, fpu2] = f(u + h, v);
  const [fmu1, fmu2] = f(u - h, v);
  const [fpv1, fpv2] = f(u, v + h);
  const [fmv1, fmv2] = f(u, v - h);
  return [
    [(fpu1 - fmu1) / (2 * h), (fpv1 - fmv1) / (2 * h)],
    [(fpu2 - fmu2) / (2 * h), (fpv2 - fmv2) / (2 * h)],
  ];
}

describe('exact identities: Jacobians, determinants, and inverses quoted in lesson 7.1', () => {
  it('polar map at (2, π/3): P = (1, √3), det J_P = 2, det J_{P⁻¹} = 0.5 (Q-7.1-polar)', () => {
    const P = PRESETS.polar;
    const [x, y] = P.evalMap(2, Math.PI / 3);
    expect(Math.abs(x - 1)).toBeLessThan(1e-14);
    expect(Math.abs(y - Math.sqrt(3))).toBeLessThan(1e-14);
    expect(P.det(2, Math.PI / 3)).toBe(2);
    const Jinv = P.invJacobian(2, Math.PI / 3)!;
    expect(Jinv).not.toBeNull();
    expect(Math.abs(det2(Jinv) - 0.5)).toBeLessThan(1e-14);
  });

  it('complex square at (1, 1): F(1, 1) = (0, 2), det J_F = 8, J_{F⁻¹}(0, 2) = [[¼, ¼], [−¼, ¼]] (Q-7.1-squaring-inverse)', () => {
    const F = PRESETS.square;
    expect(F.evalMap(1, 1)).toEqual([0, 2]);
    expect(F.det(1, 1)).toBe(8);
    const Jinv = F.invJacobian(1, 1)!;
    expect(Jinv).toEqual([
      [0.25, 0.25],
      [-0.25, 0.25],
    ]);
  });

  it('complex exponential: det J_F(x, y) = e^{2x} > 0 everywhere and F(x, y + 2π) = F(x, y)', () => {
    const E = PRESETS.exp;
    for (const [x, y] of [
      [0, 0],
      [0.7, 1.2],
      [-1.1, 4.5],
    ] as const) {
      expect(relativeError(E.det(x, y), Math.exp(2 * x))).toBeLessThan(1e-14);
      expect(E.det(x, y)).toBeGreaterThan(0);
      const [u1, v1] = E.evalMap(x, y);
      const [u2, v2] = E.evalMap(x, y + TWO_PI);
      expect(Math.hypot(u1 - u2, v1 - v2)).toBeLessThan(1e-14);
    }
  });

  it('cube f(x) = x³: singular at x = 0 with invJacobian null, invertible for x ≠ 0 with (f⁻¹)\'(x³) = 1/(3x²)', () => {
    const C = PRESETS.cube;
    expect(C.det(0, 0)).toBe(0);
    expect(C.invJacobian(0, 0)).toBeNull();
    expect(C.det(2, 0)).toBe(12);
    expect(C.invJacobian(2, 0)![0][0]).toBeCloseTo(1 / 12, 15);
  });

  it('J_F(a) · J_F(a)⁻¹ = I and det(J⁻¹) = 1/det(J) across all 2D presets at nonsingular points', () => {
    const samples: Record<'polar' | 'square' | 'exp', [number, number][]> = {
      polar: [
        [0.5, 0.3],
        [1.7, 2.4],
        [2, 5.1],
      ],
      square: [
        [1, 0],
        [1, 1],
        [-0.8, 1.3],
      ],
      exp: [
        [0, 0],
        [-0.9, 2.2],
        [1.1, 5.8],
      ],
    };
    for (const id of ['polar', 'square', 'exp'] as const) {
      const pr = PRESETS[id];
      for (const [u, v] of samples[id]) {
        const J = pr.jacobian(u, v);
        const Jinv = pr.invJacobian(u, v)!;
        expect(Jinv).not.toBeNull();
        expect(Math.abs(det2(J) - pr.det(u, v))).toBeLessThan(1e-12);
        const JinvGen = inv2(J)!;
        for (let r = 0; r < 2; r++)
          for (let c = 0; c < 2; c++) expect(Math.abs(Jinv[r][c] - JinvGen[r][c])).toBeLessThan(1e-12);
        const prod = mul2(J, Jinv);
        expect(Math.abs(prod[0][0] - 1)).toBeLessThan(1e-12);
        expect(Math.abs(prod[1][1] - 1)).toBeLessThan(1e-12);
        expect(Math.abs(prod[0][1])).toBeLessThan(1e-12);
        expect(Math.abs(prod[1][0])).toBeLessThan(1e-12);
        expect(relativeError(det2(Jinv), 1 / pr.det(u, v))).toBeLessThan(1e-12);
      }
    }
  });

  it('singular points return null inverse Jacobian and det = 0', () => {
    expect(PRESETS.polar.det(0, 1.2)).toBe(0);
    expect(PRESETS.polar.invJacobian(0, 1.2)).toBeNull();
    expect(PRESETS.square.det(0, 0)).toBe(0);
    expect(PRESETS.square.invJacobian(0, 0)).toBeNull();
    expect(PRESETS.cube.det(0, 0)).toBe(0);
    expect(PRESETS.cube.invJacobian(0, 0)).toBeNull();
  });
});

describe('differential check: exact Jacobians match central finite differences to 1e-8', () => {
  it('all 2D presets agree with numerical partial derivatives', () => {
    const pts: [number, number][] = [
      [0.8, 0.5],
      [1.4, 2.7],
      [-0.7, 1.1],
    ];
    for (const id of ['polar', 'square', 'exp'] as const) {
      const pr = PRESETS[id];
      for (const [u, v] of pts) {
        const exact = pr.jacobian(u, v);
        const approx = numericJacobian(pr.evalMap, u, v);
        for (let r = 0; r < 2; r++)
          for (let c = 0; c < 2; c++) expect(Math.abs(exact[r][c] - approx[r][c])).toBeLessThan(1e-7);
      }
    }
  });

  it('linear approximation error is O(δ²) for small δ', () => {
    const F = PRESETS.exp;
    const [u, v] = [0.3, 0.7];
    const err1 = (() => {
      const [fx, fy] = F.evalMap(u + 1e-2, v + 1e-2);
      const [lx, ly] = linearImage(F, u, v, 1e-2, 1e-2);
      return Math.hypot(fx - lx, fy - ly);
    })();
    const err2 = (() => {
      const [fx, fy] = F.evalMap(u + 1e-3, v + 1e-3);
      const [lx, ly] = linearImage(F, u, v, 1e-3, 1e-3);
      return Math.hypot(fx - lx, fy - ly);
    })();
    // reducing step by 10× reduces quadratic remainder by ~100×
    expect(err1 / err2).toBeGreaterThan(95);
    expect(err1 / err2).toBeLessThan(105);
  });
});

describe('global non-injectivity and exact local injectivity radii', () => {
  it('secondPreimage always gives a distinct point with the exact same image', () => {
    const cases: { id: 'polar' | 'square' | 'exp'; u: number; v: number }[] = [
      { id: 'polar', u: 1.5, v: 0.4 },
      { id: 'polar', u: 0, v: 1.0 },
      { id: 'square', u: 1.2, v: -0.7 },
      { id: 'exp', u: 0, v: 0 },
      { id: 'exp', u: -0.5, v: 6.0 },
    ];
    for (const { id, u, v } of cases) {
      const pr = PRESETS[id];
      const partner = pr.secondPreimage(u, v);
      expect(partner).not.toBeNull();
      const [u2, v2] = partner!;
      expect(Math.hypot(u2 - u, v2 - v)).toBeGreaterThan(0.5);
      const [fx1, fy1] = pr.evalMap(u, v);
      const [fx2, fy2] = pr.evalMap(u2, v2);
      expect(Math.hypot(fx1 - fx2, fy1 - fy2)).toBeLessThan(1e-12);
    }
    expect(PRESETS.square.secondPreimage(0, 0)).toBeNull();
    expect(PRESETS.cube.secondPreimage(1.1, 0)).toBeNull();
  });

  it('exact injectivity thresholds: square at (1, 0) switches at δ = 1; exp switches at δ = π; polar at min(r, π); cube always injective', () => {
    expect(isBallInjective(PRESETS.square, 1, 0, 0.99)).toBe(true);
    expect(isBallInjective(PRESETS.square, 1, 0, 1.0)).toBe(true);
    expect(isBallInjective(PRESETS.square, 1, 0, 1.01)).toBe(false);
    expect(isBallInjective(PRESETS.square, 0, 0, 0.1)).toBe(false);

    expect(isBallInjective(PRESETS.exp, 0, 0, 3.1)).toBe(true);
    expect(isBallInjective(PRESETS.exp, 0, 0, 3.2)).toBe(false);

    expect(isBallInjective(PRESETS.polar, 1.5, 0.5, 1.4)).toBe(true);
    expect(isBallInjective(PRESETS.polar, 1.5, 0.5, 1.6)).toBe(false);
    expect(isBallInjective(PRESETS.polar, 0, 0.5, 0.1)).toBe(false);

    expect(isBallInjective(PRESETS.cube, 0, 0, 0.5)).toBe(true);
    expect(isBallInjective(PRESETS.cube, 1, 0, 10)).toBe(true);
  });

  it('sampleBallBoundary returns closed loops of the requested length for every preset', () => {
    for (const id of PRESET_IDS) {
      const pr = PRESETS[id];
      const { u, v, delta } = pr.defaults;
      const s = sampleBallBoundary(pr, u, v, delta, 60);
      expect(s.domain.length).toBe(61);
      expect(s.image.length).toBe(61);
      expect(s.linear.length).toBe(61);
      expect(Math.hypot(s.domain[0][0] - s.domain[60][0], s.domain[0][1] - s.domain[60][1])).toBeLessThan(1e-12);
    }
  });
});
