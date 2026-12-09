import { describe, expect, it } from 'vitest';
import {
  BAD_SLICE_OUTER_LOWER,
  BAD_SLICE_OUTER_UPPER,
  DOMAIN_PRESETS,
  badSliceLower,
  badSliceLowerSum,
  badSliceUpper,
  badSliceUpperSum,
  evaluateSlice,
  fmtNum,
  gaussLegendre,
  iteratedIntegralNumeric,
  simpson,
  unboundedF,
  unboundedInnerX,
  unboundedInnerY,
  unboundedInnerYOnCutSquare,
  unboundedOuterDxDy,
  unboundedOuterDyDx,
  unboundedSupFromOrigin,
  type DomainPresetId,
} from '~/math/fubini';

describe('fubini domain presets & order-of-integration equality', () => {
  const ids: DomainPresetId[] = ['triangle', 'parabola', 'sinc'];

  it('both slicing orders agree with the exact double integral for every domain preset', () => {
    for (const id of ids) {
      const pr = DOMAIN_PRESETS[id];
      const byDyDx = iteratedIntegralNumeric(id, 'dydx', 16);
      const byDxDy = iteratedIntegralNumeric(id, 'dxdy', 16);
      expect(byDyDx).toBeCloseTo(pr.exactValue, 10);
      expect(byDxDy).toBeCloseTo(pr.exactValue, 8);
      expect(Math.abs(byDyDx - byDxDy) / Math.abs(pr.exactValue)).toBeLessThan(1e-7);
    }
  });

  it('triangle preset: exact integral is (1 − e⁻¹)/2 and sliceAreaX(x) = x e⁻ˣ²', () => {
    const pr = DOMAIN_PRESETS.triangle;
    expect(pr.exactValue).toBeCloseTo((1 - Math.exp(-1)) / 2, 14);
    for (const x of [0, 0.25, 0.5, 0.75, 1]) {
      const [y0, y1] = pr.yBounds(x);
      const num = simpson((y) => pr.f(x, y), y0, y1, 32);
      expect(pr.sliceAreaX(x)).toBeCloseTo(num, 10);
    }
    // Integrating A_x(x) and A_y(y) over [0, 1] both yield (1 − e⁻¹)/2
    expect(gaussLegendre(pr.sliceAreaX, 0, 1, 16)).toBeCloseTo(pr.exactValue, 12);
    expect(gaussLegendre(pr.sliceAreaY, 0, 1, 16)).toBeCloseTo(pr.exactValue, 12);
  });

  it('parabola preset: exact integral is 13/60 and exact slice formulas match quadrature', () => {
    const pr = DOMAIN_PRESETS.parabola;
    expect(pr.exactValue).toBeCloseTo(13 / 60, 14);
    for (const s of [0.1, 0.3, 0.5, 0.8]) {
      const [y0, y1] = pr.yBounds(s);
      const numX = simpson((y) => pr.f(s, y), y0, y1, 32);
      expect(pr.sliceAreaX(s)).toBeCloseTo(numX, 10);

      const [x0, x1] = pr.xBounds(s);
      const numY = simpson((x) => pr.f(x, s), x0, x1, 32);
      expect(pr.sliceAreaY(s)).toBeCloseTo(numY, 10);
    }
    expect(gaussLegendre(pr.sliceAreaX, 0, 1, 16)).toBeCloseTo(13 / 60, 12);
    expect(gaussLegendre(pr.sliceAreaY, 0, 1, 32)).toBeCloseTo(13 / 60, 8);
  });

  it('sinc preset: exact integral is 1 − cos(1) and sliceAreaX(x) = sin(x)', () => {
    const pr = DOMAIN_PRESETS.sinc;
    expect(pr.exactValue).toBeCloseTo(1 - Math.cos(1), 14);
    for (const x of [0, 0.2, 0.5, 0.9, 1]) {
      expect(pr.sliceAreaX(x)).toBeCloseTo(Math.sin(x), 14);
      const [y0, y1] = pr.yBounds(x);
      const num = simpson((y) => pr.f(x, y), y0, y1, 32);
      expect(pr.sliceAreaX(x)).toBeCloseTo(num, 10);
    }
    expect(gaussLegendre(pr.sliceAreaX, 0, 1, 16)).toBeCloseTo(1 - Math.cos(1), 12);
    expect(gaussLegendre(pr.sliceAreaY, 0, 1, 16)).toBeCloseTo(1 - Math.cos(1), 12);
  });

  it('evaluateSlice clamps s and returns matching bounds and slice area', () => {
    const sl = evaluateSlice('parabola', 'dydx', 0.5);
    expect(sl.lo).toBeCloseTo(0.25, 12);
    expect(sl.hi).toBeCloseTo(0.5, 12);
    // 2(1/4) - 1/8 - 1/16 = 5/16 = 0.3125
    expect(sl.area).toBeCloseTo(5 / 16, 12);

    const sl2 = evaluateSlice('parabola', 'dxdy', 0.25);
    expect(sl2.lo).toBeCloseTo(0.25, 12);
    expect(sl2.hi).toBeCloseTo(0.5, 12);
    // 0.5(0.25) + 2(0.125) - 2.5(0.0625) = 0.125 + 0.25 - 0.15625 = 0.21875
    expect(sl2.area).toBeCloseTo(0.21875, 12);
  });
});

describe('fubini edge cases and counterexamples', () => {
  it('unbounded counterexample (x²−y²)/(x²+y²)² has exact inner integrals ±1/(1+t²) and outer integrals ±π/4', () => {
    // Antisymmetry
    expect(unboundedF(0.3, 0.7)).toBeCloseTo(-unboundedF(0.7, 0.3), 14);

    // Numerical inner integral matches exact 1/(1+x²) and −1/(1+y²) away from 0
    for (const x of [0.2, 0.4, 0.7, 1.0]) {
      const numY = gaussLegendre((y) => unboundedF(x, y), 0, 1, 24);
      expect(numY).toBeCloseTo(unboundedInnerY(x), 10);
      expect(unboundedInnerY(x)).toBeCloseTo(1 / (1 + x * x), 14);
    }
    for (const y of [0.2, 0.4, 0.7, 1.0]) {
      const numX = gaussLegendre((x) => unboundedF(x, y), 0, 1, 24);
      expect(numX).toBeCloseTo(unboundedInnerX(y), 10);
      expect(unboundedInnerX(y)).toBeCloseTo(-1 / (1 + y * y), 14);
    }

    // Outer integrals over [0, 1] give +π/4 and −π/4
    expect(unboundedOuterDyDx(0)).toBeCloseTo(Math.PI / 4, 14);
    expect(unboundedOuterDxDy(0)).toBeCloseTo(-Math.PI / 4, 14);
    expect(gaussLegendre(unboundedInnerY, 0, 1, 16)).toBeCloseTo(Math.PI / 4, 12);
    expect(gaussLegendre(unboundedInnerX, 0, 1, 16)).toBeCloseTo(-Math.PI / 4, 12);

    // Truncated outer integrals on [δ, 1] match quadrature
    for (const d of [0.05, 0.2, 0.5]) {
      expect(unboundedOuterDyDx(d)).toBeCloseTo(gaussLegendre(unboundedInnerY, d, 1, 16), 12);
      expect(unboundedOuterDxDy(d)).toBeCloseTo(gaussLegendre(unboundedInnerX, d, 1, 16), 12);
    }
  });

  it('on the cut square [δ, 1]² where f is bounded, Fubini holds and the integral is 0', () => {
    for (const d of [0.05, 0.2, 0.4]) {
      const intOnCut = gaussLegendre((x) => unboundedInnerYOnCutSquare(x, d), d, 1, 24);
      expect(intOnCut).toBeCloseTo(0, 10);
      expect(unboundedSupFromOrigin(d)).toBeCloseTo(1 / (d * d), 12);
    }
    expect(unboundedSupFromOrigin(0.02)).toBeGreaterThan(2000);
  });

  it('badslice has L(1/2) = 0, U(1/2) = 1, L(x) = U(x) = 0 for x ≠ 1/2, and both outer integrals equal 0', () => {
    expect(badSliceLower(0.5)).toBe(0);
    expect(badSliceUpper(0.5)).toBe(1);
    for (const x of [0, 0.1, 0.499, 0.501, 0.9, 1]) {
      expect(badSliceLower(x)).toBe(0);
      expect(badSliceUpper(x)).toBe(0);
    }
    expect(BAD_SLICE_OUTER_LOWER).toBe(0);
    expect(BAD_SLICE_OUTER_UPPER).toBe(0);
    expect(badSliceLowerSum()).toBe(0);
    expect(badSliceUpperSum(0.1)).toBeCloseTo(0.2, 14);
    expect(badSliceUpperSum(0.01)).toBeCloseTo(0.02, 14);
  });

  it('fmtNum formats negative values with a true minus sign and avoids −0', () => {
    expect(fmtNum(-0.0000000001)).toBe('0');
    expect(fmtNum(-Math.PI / 4, 3)).toBe('−0.785');
    expect(fmtNum(13 / 60, 4)).toBe('0.2167');
  });
});
