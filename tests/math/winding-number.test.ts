import { describe, expect, it } from 'vitest';
import { relativeError } from '~/math/analysis';
import {
  gaussLegendre,
  CURVE_PRESETS,
  angleRay,
  comboAngleIntegral,
  curveLength,
  minDistToCurve,
  mlBound,
  polylineWinding,
  sampleCurve,
  windingIntegral,
  windingNumber,
  type ParametricCurve,
  type Vec2,
} from '~/math/winding-number';

describe('winding number: exact integer values across all 5 presets', () => {
  it('unit circle CCW: Ind = +1 inside, 0 outside', () => {
    for (const p of [
      [0, 0],
      [0.5, -0.3],
      [-0.7, 0.4],
    ] as Vec2[]) {
      const raw = windingIntegral('circle', p);
      expect(relativeError(raw, 1)).toBeLessThan(1e-10);
      expect(windingNumber('circle', p)).toBe(1);
    }
    for (const p of [
      [3, 0],
      [-1.5, 1.5],
      [0, -2],
    ] as Vec2[]) {
      // Exact 0: absolute bound
      expect(Math.abs(windingIntegral('circle', p))).toBeLessThan(1e-10);
      expect(windingNumber('circle', p)).toBe(0);
    }
  });

  it('unit circle traversed twice: Ind = +2 inside, 0 outside (matches Q-8.6-twice)', () => {
    const raw0 = windingIntegral('circle-twice', [0, 0]);
    expect(relativeError(raw0, 2)).toBeLessThan(1e-10);
    expect(windingNumber('circle-twice', [0, 0])).toBe(2);
    expect(windingNumber('circle-twice', [0.4, -0.2])).toBe(2);
    expect(Math.abs(windingIntegral('circle-twice', [2.5, 0]))).toBeLessThan(1e-10);
    expect(windingNumber('circle-twice', [2.5, 0])).toBe(0);
  });

  it('figure-eight (sin 2t, sin t): +1 in upper lobe, −1 in lower lobe, 0 outside (matches Q-8.6-eight)', () => {
    const upper = windingIntegral('figure-eight', [0, 0.5]);
    expect(relativeError(upper, 1)).toBeLessThan(1e-10);
    expect(windingNumber('figure-eight', [0, 0.5])).toBe(1);

    const lower = windingIntegral('figure-eight', [0, -0.5]);
    expect(relativeError(lower, -1)).toBeLessThan(1e-10);
    expect(windingNumber('figure-eight', [0, -0.5])).toBe(-1);

    for (const out of [
      [3, 0],
      [-2, 0],
      [0, 1.5],
    ] as Vec2[]) {
      expect(Math.abs(windingIntegral('figure-eight', out))).toBeLessThan(1e-10);
      expect(windingNumber('figure-eight', out)).toBe(0);
    }
  });

  it('CW ellipse (3 cos t, −2 sin t): −1 inside giving −2π at (0, 1), 0 outside (matches Q-8.6-ellipse)', () => {
    const raw = windingIntegral('cw-ellipse', [0, 1]);
    expect(relativeError(raw, -1)).toBeLessThan(1e-10);
    expect(windingNumber('cw-ellipse', [0, 1])).toBe(-1);
    expect(relativeError(2 * Math.PI * raw, -2 * Math.PI)).toBeLessThan(1e-10);

    expect(windingNumber('cw-ellipse', [0, 0])).toBe(-1);
    expect(windingNumber('cw-ellipse', [-2, 0.5])).toBe(-1);

    expect(Math.abs(windingIntegral('cw-ellipse', [4, 0]))).toBeLessThan(1e-10);
    expect(windingNumber('cw-ellipse', [4, 0])).toBe(0);
    expect(windingNumber('cw-ellipse', [0, 2.5])).toBe(0);
  });

  it('double-loop limaçon (0.8 + 1.6 cos t)(cos t, sin t): regions 2, 1, 0', () => {
    // Inner loop: (0.4, 0) lies inside both outer and inner CCW loops → Ind = 2
    const inner = windingIntegral('double-loop', [0.4, 0]);
    expect(relativeError(inner, 2)).toBeLessThan(1e-10);
    expect(windingNumber('double-loop', [0.4, 0])).toBe(2);

    // Outer crescent: (1.6, 0), (0.8, 0.8), (1.0, -0.8) lie inside outer loop only → Ind = 1
    for (const p of [
      [1.6, 0],
      [0.8, 0.8],
      [1.0, -0.8],
    ] as Vec2[]) {
      const raw = windingIntegral('double-loop', p);
      expect(relativeError(raw, 1)).toBeLessThan(1e-10);
      expect(windingNumber('double-loop', p)).toBe(1);
    }

    // Outside: (3, 0), (-1, 0), (0, 2.2) → Ind = 0
    for (const p of [
      [3, 0],
      [-1, 0],
      [0, 2.2],
    ] as Vec2[]) {
      expect(Math.abs(windingIntegral('double-loop', p))).toBeLessThan(1e-10);
      expect(windingNumber('double-loop', p)).toBe(0);
    }
  });
});

describe('winding number: undefined on the curve and polyline consistency', () => {
  it('returns NaN when p lies on or within 1e-4 of the curve', () => {
    expect(minDistToCurve('circle', [1, 0])).toBeLessThan(1e-10);
    expect(Number.isNaN(windingIntegral('circle', [1, 0]))).toBe(true);
    expect(Number.isNaN(windingNumber('circle', [1, 0]))).toBe(true);
    expect(Number.isNaN(windingNumber('circle', [1 + 5e-5, 0]))).toBe(true);

    // Self-intersection (0, 0) of figure-eight is ON the curve
    expect(minDistToCurve('figure-eight', [0, 0])).toBeLessThan(1e-10);
    expect(Number.isNaN(windingNumber('figure-eight', [0, 0]))).toBe(true);

    // Boundary points of cw-ellipse and double-loop
    expect(Number.isNaN(windingNumber('cw-ellipse', [3, 0]))).toBe(true);
    expect(Number.isNaN(windingNumber('double-loop', [0, 0]))).toBe(true);
    expect(Number.isNaN(windingNumber('double-loop', [0.8, 0]))).toBe(true);
  });

  it('fast polylineWinding agrees with quadrature windingNumber on every preset badge', () => {
    for (const id of Object.keys(CURVE_PRESETS) as (keyof typeof CURVE_PRESETS)[]) {
      const pr = CURVE_PRESETS[id];
      const pts = sampleCurve(id, 300);
      for (const badge of pr.regionBadges) {
        expect(polylineWinding(pts, badge.pos[0], badge.pos[1])).toBe(badge.ind);
        expect(windingNumber(id, badge.pos)).toBe(badge.ind);
      }
    }
  });
});

describe('ray angle sweep, ML bound, and linear combinations of angle fields', () => {
  it('angleRay sweeps continuously from 0 at tMin to 2π·Ind at tMax', () => {
    const start = angleRay('circle', [0, 0], 0);
    expect(Math.abs(start.sweptAngle)).toBeLessThan(1e-12);

    const quarter = angleRay('circle', [0, 0], Math.PI / 2);
    expect(relativeError(quarter.sweptAngle, Math.PI / 2)).toBeLessThan(1e-12);
    expect(relativeError(quarter.dist, 1)).toBeLessThan(1e-12);

    const fullTwice = angleRay('circle-twice', [0, 0], 4 * Math.PI);
    expect(relativeError(fullTwice.sweptAngle, 4 * Math.PI)).toBeLessThan(1e-10);

    const fullEightLower = angleRay('figure-eight', [0, -0.5], 2 * Math.PI);
    expect(relativeError(fullEightLower.sweptAngle, -2 * Math.PI)).toBeLessThan(1e-10);

    const fullDoubleInner = angleRay('double-loop', [0.4, 0], 2 * Math.PI);
    expect(relativeError(fullDoubleInner.sweptAngle, 4 * Math.PI)).toBeLessThan(1e-10);

    // Point on curve returns NaN sweptAngle
    expect(Number.isNaN(angleRay('circle', [1, 0], Math.PI).sweptAngle)).toBe(true);
  });

  it('satisfies the ML bound |Ind(γ, p)| ≤ L(γ) / (2π d) and forces Ind = 0 at large distance', () => {
    expect(relativeError(curveLength('circle'), 2 * Math.PI)).toBeLessThan(1e-12);
    expect(relativeError(curveLength('circle-twice'), 4 * Math.PI)).toBeLessThan(1e-12);

    const checks: [keyof typeof CURVE_PRESETS, Vec2][] = [
      ['circle', [0, 0]],
      ['circle', [0.6, 0.2]],
      ['circle', [3, 0]],
      ['circle-twice', [0, 0]],
      ['figure-eight', [0, 0.5]],
      ['cw-ellipse', [0, 1]],
      ['double-loop', [0.4, 0]],
    ];
    for (const [id, p] of checks) {
      const ind = windingNumber(id, p);
      const bound = mlBound(id, p);
      expect(Math.abs(ind)).toBeLessThanOrEqual(bound + 1e-10);
    }

    // Far point in unbounded component: bound < 1 forces Ind = 0
    for (const id of Object.keys(CURVE_PRESETS) as (keyof typeof CURVE_PRESETS)[]) {
      const far: Vec2 = [10, 0];
      expect(mlBound(id, far)).toBeLessThan(1);
      expect(windingNumber(id, far)).toBe(0);
    }
  });

  it('comboAngleIntegral matches Q-8.6-combo (−4π) and linear combinations on presets', () => {
    // Q-8.6-combo: circle of radius 2 CCW around (0, 0), F = ω_{(0,0)} - 3 ω_{(1,0)} + ω_{(5,0)}
    const circleR2: ParametricCurve = {
      tMin: 0,
      tMax: 2 * Math.PI,
      eval: (t) => [2 * Math.cos(t), 2 * Math.sin(t)],
      deriv: (t) => [-2 * Math.sin(t), 2 * Math.cos(t)],
    };
    const qCombo = comboAngleIntegral(circleR2, [
      { coeff: 1, p: [0, 0] },
      { coeff: -3, p: [1, 0] },
      { coeff: 1, p: [5, 0] },
    ]);
    expect(relativeError(qCombo, -4 * Math.PI)).toBeLessThan(1e-10);
    // the literal -12.566371 is −4π rounded to 8 significant digits, so the relative bound is 1e-7
    expect(relativeError(qCombo, -12.566371)).toBeLessThan(1e-7);

    // Combination on figure-eight: 2 ω_{(0, 0.5)} - 5 ω_{(0, -0.5)} + 7 ω_{(3, 0)} = 2π(2(1) - 5(-1) + 7(0)) = 14π
    const f8Combo = comboAngleIntegral('figure-eight', [
      { coeff: 2, p: [0, 0.5] },
      { coeff: -5, p: [0, -0.5] },
      { coeff: 7, p: [3, 0] },
    ]);
    expect(relativeError(f8Combo, 14 * Math.PI)).toBeLessThan(1e-10);

    // Combination on double-loop: 3 ω_{(0.4, 0)} - 4 ω_{(1.6, 0)} + ω_{(-1, 0)} = 2π(3(2) - 4(1) + 0) = 4π
    const limCombo = comboAngleIntegral('double-loop', [
      { coeff: 3, p: [0.4, 0] },
      { coeff: -4, p: [1.6, 0] },
      { coeff: 1, p: [-1, 0] },
    ]);
    expect(relativeError(limCombo, 4 * Math.PI)).toBeLessThan(1e-10);

    // If any singularity lies on the curve, comboAngleIntegral returns NaN
    expect(
      Number.isNaN(
        comboAngleIntegral('circle', [
          { coeff: 1, p: [0, 0] },
          { coeff: 1, p: [1, 0] },
        ]),
      ),
    ).toBe(true);
  });
});

describe('convergence: composite 8-point Gauss–Legendre error shrinks at order 16 in the subinterval width', () => {
  // ∫_0^40 sin x dx = 1 − cos 40; n = 2, 4, 8 give relative errors ~5e-2, 6e-7, 1e-11, far above rounding (~1e-15)
  const exact = 1 - Math.cos(40);
  const ns = [2, 4, 8];
  const errs = ns.map((n) => relativeError(gaussLegendre(Math.sin, 0, 40, n), exact));

  it('errors decrease at every doubling and stay above the rounding floor', () => {
    expect(errs[0]).toBeGreaterThan(errs[1]);
    expect(errs[1]).toBeGreaterThan(errs[2]);
    expect(errs[2]).toBeGreaterThan(1e-13);
  });

  it('the observed order log₂(e_n / e_{2n}) is at least 16 − 0.3 at every doubling', () => {
    for (let i = 0; i + 1 < errs.length; i++) {
      expect(Math.log2(errs[i] / errs[i + 1])).toBeGreaterThan(15.7);
    }
  });
});
