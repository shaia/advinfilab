import { describe, expect, it } from 'vitest';
import { relativeError } from '../../src/math/analysis';
import {
  PRESETS,
  UNIT_BOX,
  boxArea,
  boxVolumeND,
  commonRefinement,
  comparePartitions,
  darbouxSums,
  isRefinement,
  mergePartitions1D,
  subboxCountND,
  uniformPartition1D,
  uniformPartition2D,
  xyUniformExact,
  type Partition2D,
  type PresetId,
} from '../../src/math/darboux-box';

const ALL_PRESETS: PresetId[] = ['xy', 'bowl', 'spike', 'dirichlet'];

describe('box volume, subbox count, and volume additivity', () => {
  it('computes n-dimensional volume as the product of side lengths, and 0 for degenerate boxes', () => {
    expect(boxVolumeND([[-1, 2], [0, 4], [1, 1.5]])).toBe(6);
    expect(boxVolumeND([[0, 1], [0, 2], [0, 3]])).toBe(6);
    expect(boxVolumeND([[0, 5], [2, 2], [-1, 3]])).toBe(0);
    expect(boxArea(UNIT_BOX)).toBe(1);
  });

  it('counts subboxes as the product of subinterval counts (points − 1), not point counts', () => {
    const p1 = [0, 1 / 3, 2 / 3, 1];
    const p2 = [0, 0.5, 1, 1.5, 2];
    const p3 = [0, 1, 3];
    expect(subboxCountND([p1, p2, p3])).toBe(24);
  });

  it('satisfies exact volume additivity Σ_S v(S) = v(Q) for uniform and irregular partitions', () => {
    const irregular: Partition2D = {
      xs: [0, 0.13, 0.41, 0.5, 0.89, 1],
      ys: [0, 0.2, 0.5, 0.77, 1],
    };
    const rIrreg = darbouxSums('xy', irregular);
    expect(rIrreg.count).toBe(5 * 4);
    expect(relativeError(rIrreg.totalArea, 1)).toBeLessThan(1e-14);

    for (const [nx, ny] of [
      [1, 1],
      [3, 5],
      [7, 4],
      [12, 12],
    ]) {
      const r = darbouxSums('xy', uniformPartition2D(UNIT_BOX, nx, ny));
      expect(r.count).toBe(nx * ny);
      expect(relativeError(r.totalArea, 1)).toBeLessThan(1e-14);
    }
  });
});

describe('exact Darboux sums for f(x, y) = xy', () => {
  it('matches the closed forms L = (n−1)²/(4n²), U = (n+1)²/(4n²), U − L = 1/n', () => {
    for (const n of [1, 2, 4, 10, 25, 101]) {
      const r = darbouxSums('xy', uniformPartition2D(UNIT_BOX, n, n));
      const exact = xyUniformExact(n);
      if (n === 1) {
        expect(Math.abs(r.lower)).toBeLessThan(1e-15);
      } else {
        expect(relativeError(r.lower, exact.lower)).toBeLessThan(1e-13);
      }
      expect(relativeError(r.upper, exact.upper)).toBeLessThan(1e-13);
      expect(relativeError(r.gap, exact.gap)).toBeLessThan(1e-13);
      expect(r.lower).toBeLessThan(0.25);
      expect(r.upper).toBeGreaterThan(0.25);
    }
    // Check specific lesson milestones: n = 4 gives gap = 1/4, n = 101 gives gap < 1/100
    expect(relativeError(darbouxSums('xy', uniformPartition2D(UNIT_BOX, 4, 4)).gap, 0.25)).toBeLessThan(1e-14);
    expect(darbouxSums('xy', uniformPartition2D(UNIT_BOX, 100, 100)).gap).toBeGreaterThanOrEqual(0.01 - 1e-15);
    expect(darbouxSums('xy', uniformPartition2D(UNIT_BOX, 101, 101)).gap).toBeLessThan(0.01);
  });

  it('converges at exact order O(1/n): doubling n halves U − L', () => {
    const g8 = darbouxSums('xy', uniformPartition2D(UNIT_BOX, 8, 8)).gap;
    const g16 = darbouxSums('xy', uniformPartition2D(UNIT_BOX, 16, 16)).gap;
    const g32 = darbouxSums('xy', uniformPartition2D(UNIT_BOX, 32, 32)).gap;
    expect(relativeError(g8 / g16, 2)).toBeLessThan(1e-13);
    expect(relativeError(g16 / g32, 2)).toBeLessThan(1e-13);
  });
});

describe('corner vs interior extrema for bowl f(x, y) = (x − 1/2)² + y', () => {
  it('attains sup at top-left (0, 1) on [0, 1/2] × [0, 1], NOT top-right (1/2, 1)', () => {
    const ex = PRESETS.bowl.extremaOn({ x0: 0, x1: 0.5, y0: 0, y1: 1 });
    expect(relativeError(ex.max, 1.25)).toBeLessThan(1e-14);
    expect(ex.maxAt).toEqual([0, 1]);
    expect(Math.abs(ex.min)).toBeLessThan(1e-15);
    expect(ex.minAt).toEqual([0.5, 0]);
    // Top-right corner f(1/2, 1) = 1 is strictly smaller than sup = 1.25
    expect(PRESETS.bowl.f(0.5, 1)).toBeLessThan(ex.max);
  });

  it('attains interior x-minimum at (1/2, 0) on the full unit box [0, 1]²', () => {
    const ex = PRESETS.bowl.extremaOn(UNIT_BOX);
    expect(Math.abs(ex.min)).toBeLessThan(1e-15);
    expect(ex.minAt).toEqual([0.5, 0]);
    expect(relativeError(ex.max, 1.25)).toBeLessThan(1e-14);
  });

  it('brackets the exact integral 7/12 and shrinks U − L → 0 as n grows', () => {
    const exact = 7 / 12;
    for (const n of [2, 5, 10, 40]) {
      const r = darbouxSums('bowl', uniformPartition2D(UNIT_BOX, n, n));
      expect(r.lower).toBeLessThanOrEqual(exact + 1e-14);
      expect(r.upper).toBeGreaterThanOrEqual(exact - 1e-14);
    }
    const r40 = darbouxSums('bowl', uniformPartition2D(UNIT_BOX, 40, 40));
    expect(r40.gap).toBeLessThan(0.05);
  });
});

describe('closed subbox sharing for spike f(1/2, 1/2) = 1', () => {
  it('shares (1/2, 1/2) among 4 closed subboxes for even n × even n, giving U = 4/n²', () => {
    for (const n of [2, 4, 10, 16]) {
      const r = darbouxSums('spike', uniformPartition2D(UNIT_BOX, n, n));
      expect(r.spikeCount).toBe(4);
      expect(r.lower).toBe(0);
      expect(relativeError(r.upper, 4 / (n * n))).toBeLessThan(1e-14);
    }
    // Specifically matches Q-9.1-point: P_10 gives U = 0.04
    const r10 = darbouxSums('spike', uniformPartition2D(UNIT_BOX, 10, 10));
    expect(relativeError(r10.upper, 0.04)).toBeLessThan(1e-14);
  });

  it('places (1/2, 1/2) in 1 subbox for odd × odd, and 2 subboxes for mixed parity', () => {
    for (const n of [1, 3, 5, 9]) {
      const r = darbouxSums('spike', uniformPartition2D(UNIT_BOX, n, n));
      expect(r.spikeCount).toBe(1);
      expect(r.lower).toBe(0);
      expect(relativeError(r.upper, 1 / (n * n))).toBeLessThan(1e-14);
    }
    const rMixed = darbouxSums('spike', uniformPartition2D(UNIT_BOX, 4, 3));
    expect(rMixed.spikeCount).toBe(2);
    expect(relativeError(rMixed.upper, 2 / 12)).toBeLessThan(1e-14);
  });
});

describe('Dirichlet function χ_{ℚ²} on [0, 1]²', () => {
  it('has L = 0, U = 1, and U − L = 1 for every partition', () => {
    const partitions: Partition2D[] = [
      uniformPartition2D(UNIT_BOX, 1, 1),
      uniformPartition2D(UNIT_BOX, 4, 7),
      uniformPartition2D(UNIT_BOX, 20, 20),
      { xs: [0, 0.1, 0.37, 0.82, 1], ys: [0, 0.25, 0.91, 1] },
    ];
    for (const P of partitions) {
      const r = darbouxSums('dirichlet', P);
      expect(r.lower).toBe(0);
      expect(relativeError(r.upper, 1)).toBeLessThan(1e-14);
      expect(relativeError(r.gap, 1)).toBeLessThan(1e-14);
    }
  });
});

describe('refinement monotonicity and common refinement', () => {
  it('refining P to P′ satisfies L(P) ≤ L(P′) ≤ U(P′) ≤ U(P) across all presets', () => {
    const coarse = uniformPartition2D(UNIT_BOX, 3, 2);
    const fine: Partition2D = {
      xs: mergePartitions1D(coarse.xs, [0.15, 0.5, 0.8]),
      ys: mergePartitions1D(coarse.ys, [0.25, 0.75]),
    };
    expect(isRefinement(coarse, fine)).toBe(true);
    expect(isRefinement(fine, coarse)).toBe(false);

    for (const id of ALL_PRESETS) {
      const rc = darbouxSums(id, coarse);
      const rf = darbouxSums(id, fine);
      expect(rc.lower).toBeLessThanOrEqual(rf.lower + 1e-14);
      expect(rf.lower).toBeLessThanOrEqual(rf.upper + 1e-14);
      expect(rf.upper).toBeLessThanOrEqual(rc.upper + 1e-14);
    }
  });

  it('common refinement P₁ ∪ P₂ bridges arbitrary non-nested partitions: L(P₁) ≤ L(P₁∪P₂) ≤ U(P₁∪P₂) ≤ U(P₂)', () => {
    const pairs: [Partition2D, Partition2D][] = [
      [uniformPartition2D(UNIT_BOX, 3, 2), uniformPartition2D(UNIT_BOX, 2, 5)],
      [uniformPartition2D(UNIT_BOX, 4, 3), uniformPartition2D(UNIT_BOX, 5, 4)],
      [
        { xs: [0, 0.3, 0.7, 1], ys: [0, 0.4, 1] },
        { xs: [0, 0.2, 0.5, 0.85, 1], ys: [0, 0.25, 0.6, 0.9, 1] },
      ],
    ];

    for (const [p1, p2] of pairs) {
      expect(isRefinement(p1, p2)).toBe(false);
      expect(isRefinement(p2, p1)).toBe(false);
      const ref = commonRefinement(p1, p2);
      expect(isRefinement(p1, ref)).toBe(true);
      expect(isRefinement(p2, ref)).toBe(true);

      for (const id of ALL_PRESETS) {
        const { r1, r2, rRef } = comparePartitions(id, p1, p2);
        expect(r1.lower).toBeLessThanOrEqual(rRef.lower + 1e-14);
        expect(r2.lower).toBeLessThanOrEqual(rRef.lower + 1e-14);
        expect(rRef.lower).toBeLessThanOrEqual(rRef.upper + 1e-14);
        expect(rRef.upper).toBeLessThanOrEqual(r1.upper + 1e-14);
        expect(rRef.upper).toBeLessThanOrEqual(r2.upper + 1e-14);
        // Cross-inequalities between unrelated partitions
        expect(r1.lower).toBeLessThanOrEqual(r2.upper + 1e-14);
        expect(r2.lower).toBeLessThanOrEqual(r1.upper + 1e-14);
      }
    }
  });

  it('uniformPartition1D returns exact endpoints a and b', () => {
    const pts = uniformPartition1D(-1, 2, 7);
    expect(pts.length).toBe(8);
    expect(pts[0]).toBe(-1);
    expect(pts[pts.length - 1]).toBe(2);
  });
});
