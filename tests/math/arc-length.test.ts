/**
 * src/math/arc-length.ts, filed by accuracy category. Verifies closed-form arc lengths quoted in
 * lesson 8.2 (2π, 8, (2/27)(13√13−8), (8/27)(10√10−1)), inscribed polygon monotonicity under
 * refinement and convergence, ℓ₁ length of the unit circle (= 8), divergence of the non-rectifiable
 * curve (t, t sin(π/(2t))), and unit speed ‖γ̃'(s)‖₂ = 1 of arc-length parametrization.
 */

import { describe, expect, it } from 'vitest';
import { relativeError } from '~/math/analysis';
import { simpson } from '~/math/multivar';
import {
  CUSP_EXACT_L2,
  GRAPH_EXACT_L2,
  PRESETS,
  TWO_PI,
  inscribedPolygon,
  nonrectExtremaPartition,
  polygonLength,
  refinePartition,
  reparamByArcLength,
  sampleByArcLength,
  sampleByUniformT,
  speed,
  uniformPartition,
  uniformPolygonLength,
  type CurvePreset,
} from '~/math/arc-length';

function numericReparamSpeed(preset: CurvePreset, s: number, h = 1e-6): number {
  const [x1, y1] = reparamByArcLength(preset, s + h);
  const [x0, y0] = reparamByArcLength(preset, s - h);
  return Math.hypot((x1 - x0) / (2 * h), (y1 - y0) / (2 * h));
}

describe('exact closed-form arc lengths: ∫ ‖γ\'(t)‖₂ dt against analytic formulas', () => {
  it('unit circle on [0, 2π]: exact L₂ = 2π and constant speed ‖γ\'(t)‖₂ = 1', () => {
    const c = PRESETS.circle;
    expect(relativeError(c.exactLengthL2, TWO_PI)).toBeLessThan(1e-15);
    for (const t of [0, 0.7, Math.PI / 2, 4.1, TWO_PI]) {
      expect(relativeError(speed(c, t), 1)).toBeLessThan(1e-14);
    }
    const integral = simpson((t) => speed(c, t), c.tMin, c.tMax, 200);
    expect(relativeError(integral, TWO_PI)).toBeLessThan(1e-12);
  });

  it('cycloid (t − sin t, 1 − cos t) on [0, 2π]: exact L₂ = 8 (Q-8.2-cycloid)', () => {
    const cyc = PRESETS.cycloid;
    expect(cyc.exactLengthL2).toBe(8);
    expect(speed(cyc, 0)).toBe(0);
    // exact 0 at t = 2π: absolute bound at rounding level (sin 2π and 1 − cos 2π are ~2e-16)
    expect(Math.abs(speed(cyc, TWO_PI))).toBeLessThan(1e-14);
    expect(relativeError(speed(cyc, Math.PI), 2)).toBeLessThan(1e-14);
    const integral = simpson((t) => speed(cyc, t), cyc.tMin, cyc.tMax, 400);
    expect(relativeError(integral, 8)).toBeLessThan(1e-10);
  });

  it('cusp (t², t³) on [−1, 1]: exact L₂ = (2/27)(13√13 − 8) and γ\'(0) = 0 (Q-8.2-cusp)', () => {
    const cusp = PRESETS.cusp;
    const expected = (2 / 27) * (13 * Math.sqrt(13) - 8);
    expect(relativeError(cusp.exactLengthL2, expected)).toBeLessThan(1e-15);
    expect(speed(cusp, 0)).toBe(0);
    // integrate symmetrically over [−1, 0] and [0, 1] because |t| has a corner at t = 0
    const left = simpson((t) => speed(cusp, t), -1, 0, 400);
    const right = simpson((t) => speed(cusp, t), 0, 1, 400);
    expect(relativeError(left + right, expected)).toBeLessThan(1e-11);
  });

  it('graph (x, x^{3/2}) on [0, 4]: exact L₂ = (8/27)(10√10 − 1) (Q-8.2-graph)', () => {
    const g = PRESETS.graph;
    const expected = (8 / 27) * (10 * Math.sqrt(10) - 1);
    expect(relativeError(g.exactLengthL2, expected)).toBeLessThan(1e-15);
    expect(g.smooth).toBe(true);
    const integral = simpson((x) => speed(g, x), g.tMin, g.tMax, 400);
    expect(relativeError(integral, expected)).toBeLessThan(1e-10);
  });
});

describe('inscribed polygon monotonicity, convergence, and ℓ₁ norm length', () => {
  it('refining a partition never decreases polygon length (triangle inequality, ℓ₂ and ℓ₁)', () => {
    for (const id of ['circle', 'cycloid', 'cusp', 'graph', 'nonrect'] as const) {
      const pr = PRESETS[id];
      const p1 = uniformPartition(pr.tMin, pr.tMax, 5);
      const p2 = refinePartition(p1, uniformPartition(pr.tMin, pr.tMax, 8));
      const p3 = refinePartition(p2, uniformPartition(pr.tMin, pr.tMax, 13));
      for (const norm of ['l2', 'l1'] as const) {
        const l1 = polygonLength(pr, p1, norm);
        const l2 = polygonLength(pr, p2, norm);
        const l3 = polygonLength(pr, p3, norm);
        expect(l2).toBeGreaterThanOrEqual(l1 - 1e-14);
        expect(l3).toBeGreaterThanOrEqual(l2 - 1e-14);
      }
    }
  });

  it('dyadic uniform partitions converge monotonically from below to exact L₂ for all rectifiable presets', () => {
    for (const id of ['circle', 'cycloid', 'cusp', 'graph'] as const) {
      const pr = PRESETS[id];
      const lengths = [4, 8, 16, 32, 64, 256, 1024].map((n) => uniformPolygonLength(pr, n, 'l2'));
      for (let i = 1; i < lengths.length; i++) {
        expect(lengths[i]).toBeGreaterThanOrEqual(lengths[i - 1] - 1e-13);
        expect(lengths[i]).toBeLessThanOrEqual(pr.exactLengthL2 + 1e-12);
      }
      expect(relativeError(lengths[lengths.length - 1], pr.exactLengthL2)).toBeLessThan(1e-4);
    }
  });

  it('ℓ₁ length of unit circle equals 8 (Q-8.2-norm1), and polygon sums approach exact L₁ for all rectifiable presets', () => {
    const c = PRESETS.circle;
    expect(c.exactLengthL1).toBe(8);
    // exact on partition {0, π/2, π, 3π/2, 2π} (N = 4): four chords of ℓ₁-length 2 each!
    expect(relativeError(uniformPolygonLength(c, 4, 'l1'), 8)).toBeLessThan(1e-14);
    expect(relativeError(uniformPolygonLength(c, 400, 'l1'), 8)).toBeLessThan(1e-12);

    // cycloid: V(x) = 2π, V(y) = 4 ⇒ L₁ = 2π + 4
    expect(relativeError(uniformPolygonLength(PRESETS.cycloid, 1000, 'l1'), TWO_PI + 4)).toBeLessThan(1e-4);
    // cusp: V(t²) = 2, V(t³) = 2 ⇒ L₁ = 4 (exact for any even N hitting t = 0)
    expect(relativeError(uniformPolygonLength(PRESETS.cusp, 2, 'l1'), 4)).toBeLessThan(1e-14);
    // graph: both components monotone ⇒ L₁ = 4 + 8 = 12 for any partition
    expect(relativeError(uniformPolygonLength(PRESETS.graph, 1, 'l1'), 12)).toBeLessThan(1e-14);
  });

  it('inscribedPolygon returns n + 1 vertices matching endpoints γ(a) and γ(b)', () => {
    const pr = PRESETS.cycloid;
    const part = uniformPartition(pr.tMin, pr.tMax, 12);
    const poly = inscribedPolygon(pr, part);
    expect(poly).toHaveLength(13);
    expect(poly[0]).toEqual([0, 0]);
    expect(relativeError(poly[12][0], TWO_PI)).toBeLessThan(1e-14);
    // exact 0: absolute bound at rounding level (1 − cos 2π = 0 up to 2.4e-16, scaled by the curve size 2π)
    expect(Math.abs(poly[12][1])).toBeLessThan(1e-14);
  });
});

describe('non-rectifiable curve (t, t sin(π/(2t))) on [0, 1]: divergence to ∞', () => {
  it('extrema partitions exceed the harmonic partial sum Σ 2/(2j+1) and grow unboundedly', () => {
    const nr = PRESETS.nonrect;
    expect(nr.rectifiable).toBe(false);
    expect(nr.exactLengthL2).toBe(Infinity);
    expect(nr.exactLengthL1).toBe(Infinity);

    let prevL = 0;
    for (const K of [5, 25, 150, 1000]) {
      const part = nonrectExtremaPartition(K);
      const len = polygonLength(nr, part, 'l2');
      // Each consecutive step from 1/(2j+1) to 1/(2j-1) changes y by 1/(2j+1) + 1/(2j-1) > 2/(2j+1)
      let harmonicLower = 0;
      for (let j = 1; j <= K; j++) harmonicLower += 2 / (2 * j + 1);
      expect(len).toBeGreaterThan(harmonicLower);
      expect(len).toBeGreaterThan(prevL);
      prevL = len;
    }
    expect(prevL).toBeGreaterThan(6);
  });

  it('uniform partitions of (t, t sin(π/(2t))) also grow without converging as N increases', () => {
    const nr = PRESETS.nonrect;
    const l20 = uniformPolygonLength(nr, 20, 'l2');
    const l200 = uniformPolygonLength(nr, 200, 'l2');
    const l2000 = uniformPolygonLength(nr, 2000, 'l2');
    expect(l200).toBeGreaterThan(l20);
    expect(l2000).toBeGreaterThan(l200);
  });
});

describe('arc-length parametrization: s(t(s)) = s and unit speed ‖γ̃\'(s)‖₂ = 1', () => {
  it('inverse identity s(t(s)) = s holds across all rectifiable presets', () => {
    for (const id of ['circle', 'cycloid', 'cusp', 'graph'] as const) {
      const pr = PRESETS[id];
      const L = pr.exactLengthL2;
      for (const frac of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) {
        const s = frac * L;
        const t = pr.paramFromArcLength!(s);
        const sBack = pr.arcLengthAt!(t);
        // s = 0 is an exact 0: absolute bound; otherwise relative
        if (s === 0) expect(Math.abs(sBack)).toBeLessThan(1e-11);
        else expect(relativeError(sBack, s)).toBeLessThan(1e-11);
      }
    }
  });

  it('smooth presets (circle and graph) have unit speed ‖γ̃\'(s)‖₂ = 1 everywhere', () => {
    for (const id of ['circle', 'graph'] as const) {
      const pr = PRESETS[id];
      const L = pr.exactLengthL2;
      for (const frac of [0.05, 0.2, 0.5, 0.8, 0.95]) {
        const v = numericReparamSpeed(pr, frac * L);
        expect(relativeError(v, 1)).toBeLessThan(1e-7);
      }
    }
  });

  it('cycloid and cusp have unit speed ‖γ̃\'(s)‖₂ = 1 away from singular points where γ\'(t) = 0', () => {
    for (const frac of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      expect(relativeError(numericReparamSpeed(PRESETS.cycloid, frac * 8), 1)).toBeLessThan(1e-7);
    }
    for (const frac of [0.1, 0.3, 0.7, 0.9]) {
      expect(relativeError(numericReparamSpeed(PRESETS.cusp, frac * CUSP_EXACT_L2), 1)).toBeLessThan(1e-7);
    }
  });

  it('sampleByArcLength yields equal arc-length intervals and differs from sampleByUniformT when speed varies', () => {
    const g = PRESETS.graph;
    const byS = sampleByArcLength(g, 9);
    const byT = sampleByUniformT(g, 9);
    expect(byS).toHaveLength(9);
    expect(byT).toHaveLength(9);
    const expectedStep = GRAPH_EXACT_L2 / 8;
    for (let i = 1; i < byS.length; i++) {
      expect(relativeError(byS[i].s! - byS[i - 1].s!, expectedStep)).toBeLessThan(1e-12);
    }
    // At uniform x, the first chord (x ∈ [0, 0.5]) is much shorter than the last (x ∈ [3.5, 4])
    const firstUniformChord = Math.hypot(byT[1].point[0] - byT[0].point[0], byT[1].point[1] - byT[0].point[1]);
    const lastUniformChord = Math.hypot(byT[8].point[0] - byT[7].point[0], byT[8].point[1] - byT[7].point[1]);
    expect(lastUniformChord).toBeGreaterThan(2 * firstUniformChord);

    // Non-rectifiable curve cannot be parametrized by arc length
    expect(sampleByArcLength(PRESETS.nonrect, 9)).toEqual([]);
  });
});

describe('convergence: inscribed polygon length of the unit circle approaches 2π at rate O(h²)', () => {
  // exact loss for n equal chords: 2π − 2n sin(π/n) ≈ π³/(3n²)
  const ns = [8, 16, 32, 64];
  const errs = ns.map((n) => TWO_PI - uniformPolygonLength(PRESETS.circle, n, 'l2'));

  it('the error equals the closed form 2π − 2n sin(π/n)', () => {
    ns.forEach((n, i) => {
      expect(relativeError(errs[i], TWO_PI - 2 * n * Math.sin(Math.PI / n))).toBeLessThan(1e-8);
    });
  });

  it('the observed order log₂(e_n / e_{2n}) is 2 at every doubling', () => {
    for (let i = 0; i + 1 < ns.length; i++) {
      const order = Math.log2(errs[i] / errs[i + 1]);
      expect(order).toBeGreaterThan(1.9);
      expect(order).toBeLessThan(2.1);
    }
  });
});
