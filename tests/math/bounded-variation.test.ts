import { describe, expect, it } from 'vitest';
import { relativeError } from '../../src/math/analysis';
import {
  PRESETS,
  TWO_PI,
  X2SIN_VARIATION,
  jordanCos,
  jordanPair,
  mergePartitions,
  partitionCumulative,
  peakPartitionXSin,
  peakPartitionXSinExact,
  subintervalVariation,
  uniformPartition,
  variationSum,
  type PresetId,
} from '../../src/math/bounded-variation';

const BV_PRESETS: PresetId[] = ['sin', 'cubic', 'sqrt', 'x2sin'];
const ALL_PRESETS: PresetId[] = ['sin', 'cubic', 'sqrt', 'xsin', 'x2sin'];

describe('exact analytical values', () => {
  it('sin on [0, 2π] has V = 4, achieved exactly once extrema π/2 and 3π/2 are in P', () => {
    const pr = PRESETS.sin;
    expect(pr.exactVariation).toBe(4);
    expect(pr.g(0)).toBe(0);
    expect(pr.g(Math.PI / 2)).toBeCloseTo(1, 14);
    expect(pr.g((3 * Math.PI) / 2)).toBeCloseTo(3, 14);
    expect(pr.g(TWO_PI)).toBeCloseTo(4, 14);
    // Uniform n = 4 hits {0, π/2, π, 3π/2, 2π}
    expect(relativeError(variationSum(pr.f, uniformPartition(0, TWO_PI, 4)), 4)).toBeLessThan(1e-14);
    // Trivial partition gives 0 = |sin(2π) - sin(0)|
    expect(Math.abs(variationSum(pr.f, [0, TWO_PI]))).toBeLessThan(1e-14);
  });

  it('x³ − 3x on [−2, 2] has V = 12, achieved on {−2, −1, 1, 2}', () => {
    const pr = PRESETS.cubic;
    expect(pr.exactVariation).toBe(12);
    expect(variationSum(pr.f, [-2, -1, 1, 2])).toBe(12);
    expect(variationSum(pr.f, uniformPartition(-2, 2, 4))).toBe(12);
    expect(pr.g(-2)).toBe(0);
    expect(pr.g(-1)).toBe(4);
    expect(pr.g(1)).toBe(8);
    expect(pr.g(2)).toBe(12);
  });

  it('√x on [0, 1] is monotone with V = 1 for every partition', () => {
    const pr = PRESETS.sqrt;
    expect(pr.exactVariation).toBe(1);
    for (const n of [1, 2, 5, 17, 100]) {
      expect(relativeError(variationSum(pr.f, uniformPartition(0, 1, n)), 1)).toBeLessThan(1e-14);
    }
    expect(pr.h(0)).toBe(0);
    expect(pr.h(0.5)).toBe(0);
    expect(pr.h(1)).toBe(0);
  });

  it('x² sin(1/x) on [0, 1] is finite, bounded by the Lipschitz bound 3, and matches independent fine probe', () => {
    const pr = PRESETS.x2sin;
    expect(pr.isBV).toBe(true);
    expect(pr.analyticalBound).toBe(3);
    expect(Number.isFinite(X2SIN_VARIATION)).toBe(true);
    expect(X2SIN_VARIATION).toBeGreaterThan(1.04);
    expect(X2SIN_VARIATION).toBeLessThan(1.045);
    expect(X2SIN_VARIATION).toBeLessThan(pr.analyticalBound!);
    // Any finite partition sum is bounded above by the exact variation
    const vFine = variationSum(pr.f, uniformPartition(0, 1, 5000));
    expect(vFine).toBeLessThanOrEqual(X2SIN_VARIATION + 1e-6);
    expect(relativeError(vFine, X2SIN_VARIATION)).toBeLessThan(0.01);
  });

  it('cos on [0, 2π] Jordan decomposition satisfies g(2π) = 4, h(2π) = 3, g − h = cos', () => {
    const end = jordanCos(TWO_PI);
    expect(relativeError(end.g, 4)).toBeLessThan(1e-14);
    expect(relativeError(end.h, 3)).toBeLessThan(1e-14);
    const mid = jordanCos(Math.PI);
    expect(relativeError(mid.g, 2)).toBeLessThan(1e-14);
    expect(relativeError(mid.h, 3)).toBeLessThan(1e-14);
    // Monotonicity on [0, 2π]
    let prevG = -Infinity;
    let prevH = -Infinity;
    for (let i = 0; i <= 200; i++) {
      const x = (TWO_PI * i) / 200;
      const { f, g, h } = jordanCos(x);
      expect(Math.abs(g - h - f)).toBeLessThan(1e-14);
      expect(g).toBeGreaterThanOrEqual(prevG - 1e-14);
      expect(h).toBeGreaterThanOrEqual(prevH - 1e-14);
      prevG = g;
      prevH = h;
    }
  });
});

describe('exact identities: refinement monotonicity and interval additivity', () => {
  it('refining a partition never decreases V(f, P): P ⊆ Q ⇒ V(f, P) ≤ V(f, Q)', () => {
    for (const id of ALL_PRESETS) {
      const pr = PRESETS[id];
      const p1 = uniformPartition(pr.a, pr.b, 5);
      const p2 = uniformPartition(pr.a, pr.b, 10); // exact refinement of p1
      const p3 = uniformPartition(pr.a, pr.b, 7);
      const q = mergePartitions(p1, p3); // common refinement of p1 and p3
      const q2 = mergePartitions(p2, p3);

      expect(variationSum(pr.f, p2)).toBeGreaterThanOrEqual(variationSum(pr.f, p1) - 1e-13);
      expect(variationSum(pr.f, q)).toBeGreaterThanOrEqual(variationSum(pr.f, p1) - 1e-13);
      expect(variationSum(pr.f, q)).toBeGreaterThanOrEqual(variationSum(pr.f, p3) - 1e-13);
      expect(variationSum(pr.f, q2)).toBeGreaterThanOrEqual(variationSum(pr.f, q) - 1e-13);
    }
  });

  it('interval additivity: V_a^b(f) = V_a^c(f) + V_c^b(f) for all BV presets', () => {
    for (const id of BV_PRESETS) {
      const pr = PRESETS[id];
      const total = subintervalVariation(id, pr.a, pr.b);
      expect(relativeError(total, pr.exactVariation)).toBeLessThan(1e-12);
      for (const frac of [0.1, 0.27, 0.5, 0.73, 0.91]) {
        const c = pr.a + frac * (pr.b - pr.a);
        const left = subintervalVariation(id, pr.a, c);
        const right = subintervalVariation(id, c, pr.b);
        expect(left).toBeGreaterThanOrEqual(0);
        expect(right).toBeGreaterThanOrEqual(0);
        expect(relativeError(left + right, total)).toBeLessThan(1e-12);
      }
    }
  });

  it('boundedness inequality: |f(x)| ≤ |f(a)| + V_a^b(f) on all BV presets', () => {
    for (const id of BV_PRESETS) {
      const pr = PRESETS[id];
      const bound = Math.abs(pr.f(pr.a)) + pr.exactVariation;
      for (let i = 0; i <= 200; i++) {
        const x = pr.a + ((pr.b - pr.a) * i) / 200;
        expect(Math.abs(pr.f(x))).toBeLessThanOrEqual(bound + 1e-12);
      }
    }
  });
});

describe('Jordan decomposition: g and h are non-decreasing and f = g − h', () => {
  it('exact g(x) = V_a^x(f) and h(x) = g(x) − f(x) are non-decreasing for every BV preset', () => {
    for (const id of BV_PRESETS) {
      const pr = PRESETS[id];
      const N = 250;
      let prevG = -Infinity;
      let prevH = -Infinity;
      for (let i = 0; i <= N; i++) {
        const x = pr.a + ((pr.b - pr.a) * i) / N;
        const { f, g, h } = jordanPair(id, x);
        expect(Math.abs(g - h - f)).toBeLessThan(1e-13);
        expect(g).toBeGreaterThanOrEqual(prevG - 1e-12);
        expect(h).toBeGreaterThanOrEqual(prevH - 1e-12);
        prevG = g;
        prevH = h;
      }
    }
  });

  it('discrete partition cumulative curves g_P and h_P are non-decreasing for every preset (including xsin)', () => {
    for (const id of ALL_PRESETS) {
      const pr = PRESETS[id];
      const P = id === 'xsin' ? peakPartitionXSin(30) : uniformPartition(pr.a, pr.b, 40);
      const { fs, gs, hs } = partitionCumulative(pr.f, P);
      for (let i = 0; i < fs.length; i++) {
        expect(Math.abs(gs[i] - hs[i] - fs[i])).toBeLessThan(1e-13);
        if (i > 0) {
          expect(gs[i]).toBeGreaterThanOrEqual(gs[i - 1] - 1e-13);
          expect(hs[i]).toBeGreaterThanOrEqual(hs[i - 1] - 1e-13);
        }
      }
    }
  });
});

describe('convergence and divergence: x sin(π/(2x)) is not of bounded variation', () => {
  it('peak partition P_m matches the exact harmonic sum 1 + 2 Σ_{k=1}^{m-1} 1/(2k+1) and diverges', () => {
    const pr = PRESETS.xsin;
    expect(pr.isBV).toBe(false);
    expect(pr.exactVariation).toBe(Infinity);
    expect(pr.g(0)).toBe(0);
    expect(pr.g(0.5)).toBe(Infinity);

    let prev = 0;
    for (const m of [1, 5, 20, 100, 1000, 5000]) {
      const P = peakPartitionXSin(m);
      const v = variationSum(pr.f, P);
      const exact = peakPartitionXSinExact(m);
      expect(relativeError(v, exact)).toBeLessThan(1e-12);
      expect(v).toBeGreaterThan(prev);
      prev = v;
    }
    // Exceeds arbitrary bound M = 8 (at m = 5000, V ≈ 9.48)
    expect(prev).toBeGreaterThan(8);
  });

  it('uniform partitions of x sin(π/(2x)) grow along nested doublings n = 8, 16, 32, 64, 128, 256', () => {
    const pr = PRESETS.xsin;
    let prev = 0;
    for (const n of [8, 16, 32, 64, 128, 256, 512]) {
      const v = variationSum(pr.f, uniformPartition(0, 1, n));
      expect(v).toBeGreaterThanOrEqual(prev - 1e-13);
      prev = v;
    }
    expect(prev).toBeGreaterThan(3.5);
  });

  it('uniform partition variation converges to exact total variation for sin and cubic as n grows', () => {
    for (const id of ['sin', 'cubic'] as const) {
      const pr = PRESETS[id];
      const v100 = variationSum(pr.f, uniformPartition(pr.a, pr.b, 100));
      expect(v100).toBeLessThanOrEqual(pr.exactVariation + 1e-12);
      expect(relativeError(v100, pr.exactVariation)).toBeLessThan(0.01);
    }
  });
});
