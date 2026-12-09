import { describe, expect, it } from 'vitest';
import {
  GRAPH_PRESETS,
  cantorStage,
  enumerateRationalsUnit,
  finiteClosedCoverMetrics,
  fmtNum,
  geometricCoverRationals,
  graphBoxCover,
  graphIntervalExtrema,
  lineCover2D,
  segmentCover2D,
} from '~/math/measure-zero';

describe('measure-zero math module', () => {
  describe('enumeration and geometric cover of Q ∩ [0, 1]', () => {
    it('enumerates distinct reduced rationals in [0, 1] in denominator order', () => {
      const pts = enumerateRationalsUnit(10);
      expect(pts.map((p) => `${p.num}/${p.den}`)).toEqual([
        '0/1',
        '1/1',
        '1/2',
        '1/3',
        '2/3',
        '1/4',
        '3/4',
        '1/5',
        '2/5',
        '3/5',
      ]);
      const vals = new Set(pts.map((p) => p.value));
      expect(vals.size).toBe(10);
      for (const p of pts) {
        expect(p.value).toBeGreaterThanOrEqual(0);
        expect(p.value).toBeLessThanOrEqual(1);
      }
    });

    it('geometric ε/2^k cover has exact partial sum ε(1 - 2^-N) < ε', () => {
      for (const eps of [0.5, 0.2, 0.01]) {
        const cov = geometricCoverRationals(12, eps);
        expect(cov.intervals).toHaveLength(12);
        expect(cov.totalLength).toBeCloseTo(eps * (1 - 2 ** -12), 12);
        expect(cov.totalLength).toBeLessThan(eps);
        expect(cov.infiniteBound).toBe(eps);
        expect(cov.intervals[0].length).toBeCloseTo(eps / 2, 12);
        expect(cov.intervals[1].length).toBeCloseTo(eps / 4, 12);
      }
    });

    it('any finite closed cover covering [0, 1] has total length >= 1', () => {
      const covering = finiteClosedCoverMetrics([
        { a: -0.05, b: 0.4 },
        { a: 0.35, b: 0.8 },
        { a: 0.75, b: 1.02 },
      ]);
      expect(covering.coversAllUnit).toBe(true);
      expect(covering.coveredUnitLength).toBeCloseTo(1, 10);
      expect(covering.rawSumLength).toBeGreaterThanOrEqual(1);

      const gapped = finiteClosedCoverMetrics([
        { a: 0, b: 0.4 },
        { a: 0.6, b: 1 },
      ]);
      expect(gapped.coversAllUnit).toBe(false);
      expect(gapped.coveredUnitLength).toBeCloseTo(0.8, 10);
    });
  });

  describe('Cantor set C_k', () => {
    it('has 2^k intervals of length 3^-k and total length (2/3)^k', () => {
      for (let k = 0; k <= 7; k++) {
        const st = cantorStage(k);
        expect(st.count).toBe(2 ** k);
        expect(st.intervals).toHaveLength(2 ** k);
        expect(st.intervalLength).toBeCloseTo(3 ** -k, 12);
        expect(st.totalLength).toBeCloseTo((2 / 3) ** k, 12);
        const sumLen = st.intervals.reduce((acc, it) => acc + (it.b - it.a), 0);
        expect(sumLen).toBeCloseTo((2 / 3) ** k, 10);
        // Intervals are strictly ordered and disjoint
        for (let i = 1; i < st.intervals.length; i++) {
          expect(st.intervals[i].a).toBeGreaterThan(st.intervals[i - 1].b);
        }
      }
    });

    it('drops below 0.01 at stage k = 12', () => {
      expect(cantorStage(11).totalLength).toBeGreaterThan(0.01);
      expect(cantorStage(12).totalLength).toBeLessThan(0.01);
    });
  });

  describe('segment and line in ℝ²', () => {
    it('covers [0, 1] × {0} by a single rectangle of area ε', () => {
      const box = segmentCover2D(0.15);
      expect(box.xMin).toBe(0);
      expect(box.xMax).toBe(1);
      expect(box.yMin).toBeCloseTo(-0.075, 12);
      expect(box.yMax).toBeCloseTo(0.075, 12);
      expect(box.area).toBeCloseTo(0.15, 12);
    });

    it('covers truncated line [-M, M] × {0} by 2M boxes of total area < ε', () => {
      const cov = lineCover2D(5, 0.2);
      expect(cov.boxes).toHaveLength(10);
      expect(cov.totalArea).toBeCloseTo(0.2 * (1 - 2 ** -10), 12);
      expect(cov.totalArea).toBeLessThan(0.2);
    });
  });

  describe('continuous graph covers', () => {
    it('exact area of monotone graphs parabola and sqrt equals 1/n', () => {
      for (const preset of ['parabola', 'sqrt'] as const) {
        for (const n of [5, 20, 50]) {
          const cov = graphBoxCover(preset, n);
          expect(cov.boxes).toHaveLength(n);
          expect(cov.stripBox).toBeNull();
          expect(cov.totalArea).toBeCloseTo(1 / n, 10);
        }
      }
    });

    it('sin2pi cover area shrinks monotonically toward 0 and is exact on critical subintervals', () => {
      const ex = graphIntervalExtrema('sin2pi', 0, 0.5);
      expect(ex.min).toBeCloseTo(0.5, 12);
      expect(ex.max).toBeCloseTo(1, 12);

      const c4 = graphBoxCover('sin2pi', 4);
      // On [0, 1/4], [1/4, 1/2], [1/2, 3/4], [3/4, 1] heights are 0.5 each -> total area = 4 * (1/4) * 0.5 = 0.5
      expect(c4.totalArea).toBeCloseTo(0.5, 10);

      const c20 = graphBoxCover('sin2pi', 20);
      const c80 = graphBoxCover('sin2pi', 80);
      expect(c20.totalArea).toBeCloseTo(2 / 20, 10);
      expect(c80.totalArea).toBeCloseTo(2 / 80, 10);
      expect(c80.totalArea).toBeLessThan(c20.totalArea);
    });

    it('sin(1/x) strip + uniform cover can achieve total area < ε for any small ε', () => {
      const cov = graphBoxCover('sin1x', 120, 0.04);
      expect(cov.stripBox).not.toBeNull();
      expect(cov.stripArea).toBeCloseTo(0.08, 12);
      expect(cov.totalArea).toBeLessThan(0.25);

      const tiny = graphBoxCover('sin1x', 2000, 0.01);
      expect(tiny.totalArea).toBeLessThan(0.08);
    });

    it('formats numbers cleanly without negative zero', () => {
      expect(fmtNum(-0)).toBe('0');
      expect(fmtNum(0.125, 3)).toBe('0.125');
      expect(fmtNum(Infinity)).toBe('∞');
      expect(GRAPH_PRESETS.sqrt.f(0.25)).toBeCloseTo(0.5, 12);
    });
  });
});
