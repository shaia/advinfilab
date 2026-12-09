import { describe, expect, it } from 'vitest';
import {
  BASE_RECT_C,
  DISC_R,
  INDICATOR_PRESETS,
  classifySubbox,
  evaluateAdditivity,
  evaluateGrid,
  rectArea,
  rectIntersection,
  shiftedRectD,
} from '~/math/jordan-volume';

describe('jordan-volume: grid classification and Darboux sums', () => {
  it('disc: L(χ_D, P_n) ≤ 0.16π ≤ U(χ_D, P_n) and U − L → 0 as n grows', () => {
    const exact = Math.PI * DISC_R * DISC_R;
    expect(INDICATOR_PRESETS.disc.exactVolume).toBeCloseTo(exact, 12);

    let prevDiff = Infinity;
    for (const n of [4, 8, 16, 32]) {
      const g = evaluateGrid('disc', n);
      expect(g.insideCount + g.boundaryCount + g.outsideCount).toBe(n * n);
      expect(g.lower).toBeLessThanOrEqual(exact + 1e-12);
      expect(g.upper).toBeGreaterThanOrEqual(exact - 1e-12);
      expect(g.diff).toBeCloseTo(g.upper - g.lower, 12);
      expect(g.diff).toBeLessThan(prevDiff);
      prevDiff = g.diff;
    }
    // At n = 32, boundary area is well below 0.15
    expect(evaluateGrid('disc', 32).diff).toBeLessThan(0.15);
  });

  it('triangle: exact closed formulas L(χ_T, P_n) = (n−1)/(2n) and U(χ_T, P_n) = (n+1)/(2n)', () => {
    for (const n of [1, 2, 3, 5, 10, 20, 35]) {
      const g = evaluateGrid('triangle', n);
      const expectedL = (n - 1) / (2 * n);
      const expectedU = (n + 1) / (2 * n);
      expect(g.lower).toBeCloseTo(expectedL, 12);
      expect(g.upper).toBeCloseTo(expectedU, 12);
      expect(g.diff).toBeCloseTo(1 / n, 12);
      expect(g.lower).toBeLessThanOrEqual(0.5);
      expect(g.upper).toBeGreaterThanOrEqual(0.5);
      expect(g.boundaryCount).toBe(n);
    }
  });

  it('lshape: exact area 0.75, zero boundary error on even n, 1/n error on odd n', () => {
    for (const n of [2, 4, 6, 10, 20]) {
      const g = evaluateGrid('lshape', n);
      expect(g.lower).toBeCloseTo(0.75, 12);
      expect(g.upper).toBeCloseTo(0.75, 12);
      expect(g.diff).toBeCloseTo(0, 12);
      expect(g.boundaryCount).toBe(0);
    }
    for (const n of [1, 3, 5, 9, 15, 25]) {
      const g = evaluateGrid('lshape', n);
      expect(g.lower).toBeLessThanOrEqual(0.75);
      expect(g.upper).toBeGreaterThanOrEqual(0.75);
      expect(g.boundaryCount).toBe(n);
      expect(g.diff).toBeCloseTo(1 / n, 12);
    }
  });

  it('rationals (ℚ² ∩ [0,1]²): every subbox is boundary, L = 0 and U = 1 for all n', () => {
    expect(INDICATOR_PRESETS.rationals.hasVolume).toBe(false);
    expect(INDICATOR_PRESETS.rationals.exactVolume).toBeNull();
    for (const n of [1, 2, 5, 10, 24]) {
      const g = evaluateGrid('rationals', n);
      expect(g.insideCount).toBe(0);
      expect(g.outsideCount).toBe(0);
      expect(g.boundaryCount).toBe(n * n);
      expect(g.lower).toBe(0);
      expect(g.upper).toBe(1);
      expect(g.diff).toBe(1);
    }
  });

  it('classifySubbox handles interior, boundary, and exterior subboxes accurately', () => {
    // Center cell of disc is strictly inside
    expect(classifySubbox('disc', 0.4, 0.6, 0.4, 0.6)).toBe('inside');
    // Corner cell [0, 0.1]² of disc is strictly outside
    expect(classifySubbox('disc', 0, 0.1, 0, 0.1)).toBe('outside');
    // Cell straddling circle x = 0.9, y = 0.5 is boundary
    expect(classifySubbox('disc', 0.85, 0.95, 0.45, 0.55)).toBe('boundary');
  });
});

describe('jordan-volume: inclusion-exclusion additivity and box invariance', () => {
  it('satisfies v(C ∪ D) = v(C) + v(D) − v(C ∩ D) across overlapping, touching, and disjoint positions', () => {
    for (const dx of [0, 0.1, 0.2, 0.3, 0.4, 0.45]) {
      const a = evaluateAdditivity(dx, 1.0);
      expect(a.vC).toBeCloseTo(0.2, 12);
      expect(a.vD).toBeCloseTo(0.2, 12);
      const expectedInter = Math.max(0, 0.4 - dx) * 0.4;
      expect(a.vInter).toBeCloseTo(expectedInter, 12);
      expect(a.vUnion).toBeCloseTo(a.vC + a.vD - a.vInter, 12);
    }
  });

  it('gives v(C ∪ D) = v(C) + v(D) when touching (dx = 0.4) or disjoint (dx = 0.45)', () => {
    const touching = evaluateAdditivity(0.4, 1.2);
    expect(touching.vInter).toBe(0);
    expect(touching.intersection).toBeNull();
    expect(touching.disjointVolume).toBe(true);
    expect(touching.vUnion).toBeCloseTo(0.4, 12);

    const disjoint = evaluateAdditivity(0.45, 1.5);
    expect(disjoint.vInter).toBe(0);
    expect(disjoint.disjointVolume).toBe(true);
    expect(disjoint.vUnion).toBeCloseTo(0.4, 12);
  });

  it('keeps ∫_{Q_s} χ_C and ∫_{Q_s} χ_{C ∪ D} invariant as enclosing box Q_s = [0, s]² grows', () => {
    const ref = evaluateAdditivity(0.2, 1.0);
    for (const s of [1.0, 1.15, 1.3, 1.45, 1.6]) {
      const cur = evaluateAdditivity(0.2, s);
      expect(cur.boxVolume).toBeCloseTo(s * s, 12);
      expect(cur.integralCInBox).toBeCloseTo(ref.vC, 12);
      expect(cur.integralUnionInBox).toBeCloseTo(ref.vUnion, 12);
      // Both C and D remain strictly inside Q_s
      expect(cur.rectC.x1).toBeLessThanOrEqual(s);
      expect(cur.rectC.y1).toBeLessThanOrEqual(s);
      expect(cur.rectD.x1).toBeLessThanOrEqual(s);
      expect(cur.rectD.y1).toBeLessThanOrEqual(s);
    }
  });

  it('rectArea and rectIntersection work cleanly on general rectangles', () => {
    expect(rectArea(BASE_RECT_C)).toBeCloseTo(0.2, 12);
    const d0 = shiftedRectD(0);
    const inter = rectIntersection(BASE_RECT_C, d0);
    expect(inter).not.toBeNull();
    expect(rectArea(inter!)).toBeCloseTo(0.16, 12);
  });
});
