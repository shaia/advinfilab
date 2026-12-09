import { describe, expect, it } from 'vitest';
import {
  PRESETS,
  ballOscillation,
  distanceToParabolaArc,
  evalPreset,
  exactOscillation,
  fmtNum,
  lebesgueDecomposition,
  recognizeRational,
  supThomaeOnInterval,
  thomaeBadLines,
} from '~/math/lebesgue-osc';

describe('lebesgue-osc math module', () => {
  it('recognizes small rationals and rejects irrationals', () => {
    expect(recognizeRational(0)).toEqual({ p: 0, q: 1 });
    expect(recognizeRational(1)).toEqual({ p: 1, q: 1 });
    expect(recognizeRational(0.5)).toEqual({ p: 1, q: 2 });
    expect(recognizeRational(0.375)).toEqual({ p: 3, q: 8 });
    expect(recognizeRational(2 / 3)).toEqual({ p: 2, q: 3 });
    expect(recognizeRational(Math.SQRT1_2)).toBeNull();
    expect(recognizeRational(Math.PI / 4)).toBeNull();
  });

  it('computes exact distance to the parabola arc y = x^2 on [0, 1]', () => {
    expect(distanceToParabolaArc(0, 0)).toBeCloseTo(0, 12);
    expect(distanceToParabolaArc(0.5, 0.25)).toBeCloseTo(0, 12);
    expect(distanceToParabolaArc(1, 1)).toBeCloseTo(0, 12);
    // Point (0, 0.5): closest point on y = x^2 minimizes t^2 + (t^2 - 0.5)^2 = t^4 + 0.25 -> t = 0, dist = 0.5
    expect(distanceToParabolaArc(0, 0.5)).toBeCloseTo(0.5, 10);
    // Point (0, 1): minimizes t^2 + (t^2 - 1)^2 = t^4 - t^2 + 1 -> t^2 = 0.5 -> dist = sqrt(3)/2
    expect(distanceToParabolaArc(0, 1)).toBeCloseTo(Math.sqrt(3) / 2, 10);
    // Point (1, 0): positive distance strictly less than 1 (e.g. to (0.5, 0.25) is sqrt(0.3125) ≈ 0.559)
    const d10 = distanceToParabolaArc(1, 0);
    expect(d10).toBeGreaterThan(0.5);
    expect(d10).toBeLessThan(0.6);
  });

  it('computes exact point oscillation o(f, a) on and off discontinuity sets for all 4 presets', () => {
    // parabola: 1 on y = x^2, 0 elsewhere
    expect(exactOscillation('parabola', 0.5, 0.25)).toBe(1);
    expect(exactOscillation('parabola', 0, 0)).toBe(1);
    expect(exactOscillation('parabola', 1, 1)).toBe(1);
    expect(exactOscillation('parabola', 0.5, 0.6)).toBe(0);
    expect(exactOscillation('parabola', 0.8, 0.2)).toBe(0);

    // spike: 1 at (1/2, 1/2), 0 elsewhere (includes value at point!)
    expect(exactOscillation('spike', 0.5, 0.5)).toBe(1);
    expect(exactOscillation('spike', 0.5, 0.51)).toBe(0);
    expect(exactOscillation('spike', 0.2, 0.8)).toBe(0);

    // thomae: 1/q at x = p/q, 0 at irrational x
    expect(exactOscillation('thomae', 0.5, 0.3)).toBeCloseTo(0.5, 12);
    expect(exactOscillation('thomae', 3 / 8, 0.5)).toBeCloseTo(0.125, 12);
    expect(exactOscillation('thomae', 2 / 3, 0.9)).toBeCloseTo(1 / 3, 12);
    expect(exactOscillation('thomae', Math.SQRT1_2, 0.5)).toBe(0);

    // dirichlet: 1 everywhere
    expect(exactOscillation('dirichlet', 0.5, 0.5)).toBe(1);
    expect(exactOscillation('dirichlet', Math.SQRT1_2, Math.PI / 4)).toBe(1);
  });

  it('omega(f, a, delta) is non-decreasing in delta and converges to o(f, a)', () => {
    const deltas = [0.4, 0.2, 0.1, 0.05, 0.01, 0.002, 0.0005];
    const cases: { preset: keyof typeof PRESETS; x: number; y: number; expected: number }[] = [
      { preset: 'parabola', x: 0.5, y: 0.25, expected: 1 },
      { preset: 'parabola', x: 0.5, y: 0.5, expected: 0 },
      { preset: 'parabola', x: 0.8, y: 0.2, expected: 0 },
      { preset: 'spike', x: 0.5, y: 0.5, expected: 1 },
      { preset: 'spike', x: 0.3, y: 0.5, expected: 0 },
      { preset: 'thomae', x: 0.5, y: 0.4, expected: 0.5 },
      { preset: 'thomae', x: 3 / 8, y: 0.5, expected: 1 / 8 },
      { preset: 'thomae', x: Math.SQRT1_2, y: 0.5, expected: 0 },
      { preset: 'dirichlet', x: Math.SQRT1_2, y: 0.5, expected: 1 },
    ];

    for (const c of cases) {
      let prev = Infinity;
      for (const d of deltas) {
        const res = ballOscillation(c.preset, c.x, c.y, d);
        expect(res.omega).toBeCloseTo(res.sup - res.inf, 12);
        expect(res.omega).toBeLessThanOrEqual(prev + 1e-12);
        expect(res.omega).toBeGreaterThanOrEqual(c.expected - 1e-12);
        prev = res.omega;
      }
      // At very small delta, omega approaches exact o(f, a)
      const tiny = ballOscillation(c.preset, c.x, c.y, 0.0002);
      expect(tiny.exactOsc).toBeCloseTo(c.expected, 12);
      expect(Math.abs(tiny.omega - c.expected)).toBeLessThan(0.05);
    }
  });

  it('spike at (1/2, 1/2) includes f(a) = 1 so sup = 1, inf = 0, omega = 1 for all delta', () => {
    for (const d of [0.5, 0.1, 0.01, 0.0001]) {
      const r = ballOscillation('spike', 0.5, 0.5, d);
      expect(r.valueAtA).toBe(1);
      expect(r.sup).toBe(1);
      expect(r.inf).toBe(0);
      expect(r.omega).toBe(1);
      expect(r.exactOsc).toBe(1);
    }
    expect(evalPreset('spike', 0.5, 0.5)).toBe(1);
    expect(evalPreset('spike', 0.5, 0.6)).toBe(0);
  });

  it('thomae open vs closed interval supremum handles boundary rationals accurately', () => {
    // Open interval (0, 0.2) excludes 0/1 and 1/5, so max denominator is 1/6
    expect(supThomaeOnInterval(0, 0.2, false)).toBeCloseTo(1 / 6, 12);
    // Closed interval [0, 0.2] includes 0/1 -> 1
    expect(supThomaeOnInterval(0, 0.2, true)).toBe(1);
    // Closed interval [0.1, 0.2] includes 1/5 -> 1/5
    expect(supThomaeOnInterval(0.1, 0.2, true)).toBeCloseTo(1 / 5, 12);
    // B_eps vertical lines for eps = 0.25 -> q in {1, 2, 3, 4}: 0/1, 1/4, 1/3, 1/2, 2/3, 3/4, 1/1 (7 lines)
    expect(thomaeBadLines(0.25).length).toBe(7);
  });

  it('Lebesgue decomposition satisfies U - L = badSum + goodSum <= proofBound and shrinks for integrable presets', () => {
    for (const preset of ['parabola', 'spike', 'thomae', 'dirichlet'] as const) {
      for (const eps of [0.5, 0.25, 0.15]) {
        for (const n of [4, 10, 25]) {
          const d = lebesgueDecomposition(preset, n, eps);
          expect(d.badCount + d.goodCount).toBe(n * n);
          expect(d.badArea + d.goodArea).toBeCloseTo(1, 12);
          expect(d.badSum + d.goodSum).toBeCloseTo(d.diff, 12);
          expect(d.upperSum - d.lowerSum).toBeCloseTo(d.diff, 12);
          expect(d.diff).toBeLessThanOrEqual(d.proofBound + 1e-12);
          // Every good box must have osc < eps (or <= eps for boundary tolerance)
          for (const b of d.boxes) {
            if (!b.isBad) expect(b.osc).toBeLessThan(eps + 1e-12);
          }
        }
      }
    }

    // parabola: U - L shrinks like O(1/n) -> 0, integral bracketed around 1/3
    const p40 = lebesgueDecomposition('parabola', 40, 0.2);
    expect(p40.goodSum).toBe(0);
    expect(p40.diff).toBeLessThan(0.06);
    expect(p40.lowerSum).toBeLessThanOrEqual(1 / 3 + 1e-12);
    expect(p40.upperSum).toBeGreaterThanOrEqual(1 / 3 - 1e-12);

    // thomae: L = 0 always; for small eps and large n, both badArea and diff shrink toward 0
    const t60 = lebesgueDecomposition('thomae', 60, 0.2);
    expect(t60.lowerSum).toBe(0);
    expect(t60.badArea).toBeLessThan(0.35);
    expect(t60.goodSum).toBeLessThan(0.2 * t60.goodArea + 1e-12);
    expect(t60.diff).toBeLessThan(0.3);

    // dirichlet: every box is bad, U = 1, L = 0, diff = 1 regardless of n
    const d30 = lebesgueDecomposition('dirichlet', 30, 0.25);
    expect(d30.badCount).toBe(900);
    expect(d30.goodCount).toBe(0);
    expect(d30.badArea).toBeCloseTo(1, 12);
    expect(d30.diff).toBeCloseTo(1, 12);
  });

  it('formats numbers cleanly without trailing zeros', () => {
    expect(fmtNum(0.125)).toBe('0.125');
    expect(fmtNum(0.5)).toBe('0.5');
    expect(fmtNum(-0.25)).toBe('−0.25');
    expect(fmtNum(Infinity)).toBe('∞');
  });
});
