import { describe, expect, it } from 'vitest';
import { relativeError } from '~/math/analysis';
import {
  gaussLegendre,
  FIELD_PRESETS,
  bezierCrossesSlitRay,
  bezierMinDistToOrigin,
  evaluateTwoPaths,
  lineIntegralBezier,
  lineIntegralCircle,
  slitPlanePotential,
  type Vec2,
} from '~/math/conservative-field';

/** |got − want| < tol: relative where want ≠ 0; where the exact value is 0, an absolute bound of the same size. */
function expectClose(got: number, want: number, tol: number): void {
  if (want === 0) expect(Math.abs(got)).toBeLessThan(tol);
  else expect(relativeError(got, want)).toBeLessThan(tol);
}

describe('conservative field: exact identities & FTC', () => {
  const pr = FIELD_PRESETS.conservative;

  it('has identically zero crossed-partials residual and ∇φ = F', () => {
    const pts: Vec2[] = [
      [0, 0],
      [1, 2],
      [-1.5, 0.7],
      [3, -2],
    ];
    const h = 1e-6;
    for (const [x, y] of pts) {
      expect(pr.crossedPartialsResidual(x, y)).toBe(0);
      const [fx, fy] = pr.evalField(x, y);
      const gx = (pr.potential!(x + h, y) - pr.potential!(x - h, y)) / (2 * h);
      const gy = (pr.potential!(x, y + h) - pr.potential!(x, y - h)) / (2 * h);
      // central difference with h = 1e-6: truncation ~h², rounding ~1e-16/h, so 1e-8 holds; exact 0 gets an absolute 1e-8
      expectClose(gx, fx, 1e-8);
      expectClose(gy, fy, 1e-8);
    }
  });

  it('satisfies FTC ∫_γ F·ds = φ(q) − φ(p) independently of the path', () => {
    const p: Vec2 = [-1, -1];
    const q: Vec2 = [1, 1];
    const expected = pr.potential!(q[0], q[1]) - pr.potential!(p[0], p[1]); // 2 - (-2) = 4
    expect(expected).toBe(4);

    const handles: Vec2[] = [
      [0, 0],
      [1.2, -1.2],
      [-1.2, 1.2],
      [2.5, 0.4],
      [-0.8, -2.1],
    ];
    for (const c of handles) {
      const val = lineIntegralBezier('conservative', p, c, q);
      expect(relativeError(val, expected)).toBeLessThan(1e-12);
    }

    // Closed difference loop vanishes (absolute bound: exact 0)
    const two = evaluateTwoPaths('conservative', p, [1.2, -1.2], [-1.2, 1.2], q);
    expect(Math.abs(two.diff)).toBeLessThan(1e-12);
    expect(two.potentialDiff).toBe(4);

    // Closed circle integral vanishes (absolute bound: exact 0)
    expect(Math.abs(lineIntegralCircle('conservative', 0.3, -0.4, 1.5))).toBeLessThan(1e-12);
  });
});

describe('rotational field (−y, x): path dependence & non-zero curl', () => {
  const pr = FIELD_PRESETS.rotational;

  it('has constant crossed-partials residual ∂Q/∂x − ∂P/∂y = 2', () => {
    for (const [x, y] of [
      [0, 0],
      [1, -2],
      [-3, 4],
    ] as Vec2[]) {
      expect(pr.crossedPartialsResidual(x, y)).toBe(2);
    }
  });

  it('depends on the path between (−1, −1) and (1, 1) and gives 2πr² on circles', () => {
    const two = evaluateTwoPaths('rotational', [-1, -1], [1.2, -1.2], [-1.2, 1.2], [1, 1]);
    expect(relativeError(two.i1, two.i2)).toBeGreaterThan(1e-3);
    // Signed area enclosed by the symmetric lens of the two Bézier curves is positive, so diff > 0
    expect(two.diff).toBeGreaterThan(3);

    for (const r of [0.5, 1, 2.5]) {
      const expected = 2 * Math.PI * r * r;
      expect(relativeError(lineIntegralCircle('rotational', 0, 0, r), expected)).toBeLessThan(1e-12);
    }
  });
});

describe('angle field ω = (−y, x)/(x² + y²) on ℝ² \\ {0}', () => {
  const pr = FIELD_PRESETS.angle;

  it('satisfies crossed-partials condition ∂Q/∂x − ∂P/∂y = 0 everywhere off the origin', () => {
    const pts: Vec2[] = [
      [1, 0],
      [0, 2],
      [-1, 3],
      [0.2, -0.5],
      [-4, -2],
    ];
    for (const [x, y] of pts) {
      expect(Math.abs(pr.crossedPartialsResidual(x, y))).toBeLessThan(1e-15);
    }
  });

  it('integrates to 2π on any circle around 0 regardless of radius, and to 0 on circles not enclosing 0', () => {
    for (const r of [0.25, 1, 5]) {
      const val = lineIntegralCircle('angle', 0, 0, r);
      expect(relativeError(val, 2 * Math.PI)).toBeLessThan(1e-11);
    }
    // Off-centre circle enclosing the origin: still 2π
    expect(relativeError(lineIntegralCircle('angle', 0.5, -0.3, 2), 2 * Math.PI)).toBeLessThan(1e-10);
    // Circle not enclosing the origin: exact 0 (absolute bound)
    expect(Math.abs(lineIntegralCircle('angle', 3, 0, 1))).toBeLessThan(1e-11);
  });

  it('gives ±2π difference for paths on opposite sides of 0, and 0 for paths on the same side', () => {
    const p: Vec2 = [-1, -1];
    const q: Vec2 = [1, 1];

    // γ₁ below-right (+π), γ₂ above-left (−π) → diff = +2π
    const opp = evaluateTwoPaths('angle', p, [1.2, -1.2], [-1.2, 1.2], q);
    expect(relativeError(opp.i1, Math.PI)).toBeLessThan(1e-10);
    expect(relativeError(opp.i2, -Math.PI)).toBeLessThan(1e-10);
    expect(relativeError(opp.diff, 2 * Math.PI)).toBeLessThan(1e-10);

    // Swapped sides → diff = −2π
    const oppRev = evaluateTwoPaths('angle', p, [-1.2, 1.2], [1.2, -1.2], q);
    expect(relativeError(oppRev.diff, -2 * Math.PI)).toBeLessThan(1e-10);

    // Same side (both below-right) → diff = 0 (absolute bound)
    const sameBelow = evaluateTwoPaths('angle', p, [1.4, -1.4], [0.5, -0.5], q);
    expect(Math.abs(sameBelow.diff)).toBeLessThan(1e-10);

    // Same side (both above-left) → diff = 0 (absolute bound)
    const sameAbove = evaluateTwoPaths('angle', p, [-1.5, 1.5], [-0.4, 0.6], q);
    expect(Math.abs(sameAbove.diff)).toBeLessThan(1e-10);
  });

  it('flags paths hitting the origin as undefined (NaN)', () => {
    const p: Vec2 = [-1, -1];
    const q: Vec2 = [1, 1];
    // exact distance 0 (the control point is the origin and the Bézier passes through it): absolute bound from sampling
    expect(bezierMinDistToOrigin(p, [0, 0], q)).toBeLessThan(1e-6);
    const hit = evaluateTwoPaths('angle', p, [1.2, -1.2], [0, 0], q);
    expect(hit.hitsOrigin1).toBe(false);
    expect(hit.hitsOrigin2).toBe(true);
    expect(Number.isNaN(hit.i2)).toBe(true);
    expect(Number.isNaN(hit.diff)).toBe(true);
  });

  it('matches slit-plane potential θ(x, y) = atan2(y, x) on paths avoiding the negative x-axis', () => {
    expect(Number.isNaN(slitPlanePotential(0, 0))).toBe(true);
    expect(Number.isNaN(slitPlanePotential(-2, 0))).toBe(true);
    expect(slitPlanePotential(2, 0)).toBe(0);

    // Numerical gradient ∇θ = ω at sample points in U_slit
    const h = 1e-6;
    for (const [x, y] of [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [0, 2],
      [2, -0.5],
    ] as Vec2[]) {
      const gx = (slitPlanePotential(x + h, y) - slitPlanePotential(x - h, y)) / (2 * h);
      const gy = (slitPlanePotential(x, y + h) - slitPlanePotential(x, y - h)) / (2 * h);
      const [wx, wy] = pr.evalField(x, y);
      // central difference with h = 1e-6: truncation ~h², rounding ~1e-16/h, so 1e-8 holds; exact 0 gets an absolute 1e-8
      expectClose(gx, wx, 1e-8);
      expectClose(gy, wy, 1e-8);
    }

    const p: Vec2 = [-1, -1];
    const q: Vec2 = [1, 1];
    // Below-right path avoids the negative x-axis
    expect(bezierCrossesSlitRay(p, [1.2, -1.2], q)).toBe(false);
    const valSlit = lineIntegralBezier('angle', p, [1.2, -1.2], q);
    const thetaDiff = slitPlanePotential(q[0], q[1]) - slitPlanePotential(p[0], p[1]);
    expect(relativeError(valSlit, thetaDiff)).toBeLessThan(1e-10);

    // Above-left path crosses the negative x-axis
    expect(bezierCrossesSlitRay(p, [-1.2, 1.2], q)).toBe(true);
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
