/**
 * Unit tests for src/math/inverseproof.ts (lesson 7.2: proof of the inverse function theorem).
 * Checks exact operator-norm identities, lower bounds, contraction factors against dense scans,
 * Banach fixed-point convergence against closed-form roots, and the 1D C¹-necessity counterexample.
 */

import { describe, expect, it } from 'vitest';
import { relativeError } from '~/math/analysis';
import {
  PRESETS_2D,
  banachOrbit,
  contractionMatrixNorm,
  counterContractionLowerBound,
  counterDF,
  counterF,
  det2,
  dist2,
  exactInverseQuadId,
  findCounterPair,
  imageCircle,
  inv2,
  matMul,
  matVec,
  norm2,
  opNorm2,
  type Mat2,
  type Vec2,
} from '~/math/inverseproof';

/** Dense scan of ‖M v‖₂ over the unit circle to independently cross-check opNorm2. */
function scanOpNorm(M: Mat2, N = 4000): number {
  let best = 0;
  for (let i = 0; i < N; i++) {
    const th = (Math.PI * i) / N;
    const n = norm2(matVec(M, [Math.cos(th), Math.sin(th)]));
    if (n > best) best = n;
  }
  return best;
}

describe('2×2 linear algebra and lower-bound identities', () => {
  it('opNorm2 matches dense unit-circle scans and exact closed forms', () => {
    const I: Mat2 = [
      [1, 0],
      [0, 1],
    ];
    expect(opNorm2(I)).toBe(1);

    const D: Mat2 = [
      [2, 0],
      [0, 0.5],
    ];
    expect(relativeError(opNorm2(D), 2)).toBeLessThan(1e-14);
    expect(relativeError(opNorm2(inv2(D)), 2)).toBeLessThan(1e-14);

    // Preset 2 matrix A = [[2, 1], [0, 1]]: ‖A‖_op = √(3 + √5), ‖A⁻¹‖_op = √(3 + √5)/2
    const A = PRESETS_2D['quad-mat'].A;
    const wantNormA = Math.sqrt(3 + Math.sqrt(5));
    expect(det2(A)).toBe(2);
    expect(relativeError(opNorm2(A), wantNormA)).toBeLessThan(1e-14);
    expect(relativeError(opNorm2(inv2(A)), wantNormA / 2)).toBeLessThan(1e-14);
    expect(relativeError(opNorm2(A), scanOpNorm(A))).toBeLessThan(1e-6);
    expect(relativeError(opNorm2(inv2(A)), scanOpNorm(inv2(A)))).toBeLessThan(1e-6);

    // A · A⁻¹ = I
    const prod = matMul(A, inv2(A));
    expect(Math.abs(prod[0][0] - 1)).toBeLessThan(1e-14);
    expect(Math.abs(prod[0][1])).toBeLessThan(1e-14);
    expect(Math.abs(prod[1][0])).toBeLessThan(1e-14);
    expect(Math.abs(prod[1][1] - 1)).toBeLessThan(1e-14);
  });

  it('lower bound ‖Av‖₂ ≥ ‖A⁻¹‖_op⁻¹ ‖v‖₂ holds for all directions and is sharp', () => {
    const p = PRESETS_2D['quad-mat'];
    let minRatio = Infinity;
    const N = 4000;
    for (let i = 0; i < N; i++) {
      const th = (Math.PI * i) / N;
      const r = norm2(matVec(p.A, [Math.cos(th), Math.sin(th)]));
      expect(r).toBeGreaterThanOrEqual(p.lowerBound - 1e-12);
      if (r < minRatio) minRatio = r;
    }
    expect(relativeError(minRatio, p.lowerBound)).toBeLessThan(1e-6);
  });
});

describe('contraction factor L(r) and Jacobian consistency', () => {
  it('DF matches finite differences for both 2D presets', () => {
    const h = 1e-7;
    for (const id of ['quad-id', 'quad-mat'] as const) {
      const p = PRESETS_2D[id];
      const pts: Vec2[] = [
        [0, 0],
        [0.4, -0.3],
        [-0.7, 0.5],
      ];
      for (const [x, y] of pts) {
        const J = p.DF([x, y]);
        const fxP = p.F([x + h, y]);
        const fxM = p.F([x - h, y]);
        const fyP = p.F([x, y + h]);
        const fyM = p.F([x, y - h]);
        expect(Math.abs(J[0][0] - (fxP[0] - fxM[0]) / (2 * h))).toBeLessThan(1e-7);
        expect(Math.abs(J[1][0] - (fxP[1] - fxM[1]) / (2 * h))).toBeLessThan(1e-7);
        expect(Math.abs(J[0][1] - (fyP[0] - fyM[0]) / (2 * h))).toBeLessThan(1e-7);
        expect(Math.abs(J[1][1] - (fyP[1] - fyM[1]) / (2 * h))).toBeLessThan(1e-7);
      }
    }
  });

  it('exact contractionFactor L(r) = 0.4 ‖A⁻¹‖_op r matches pointwise matrix norm everywhere on B[0, r]', () => {
    for (const id of ['quad-id', 'quad-mat'] as const) {
      const p = PRESETS_2D[id];
      for (const r of [0.25, 0.75, 1.0, 1.25]) {
        const L = p.contractionFactor(r);
        let sup = 0;
        for (let k = 0; k < 64; k++) {
          const th = (2 * Math.PI * k) / 64;
          const n = contractionMatrixNorm(p, [r * Math.cos(th), r * Math.sin(th)]);
          expect(relativeError(n, L)).toBeLessThan(1e-13);
          if (n > sup) sup = n;
        }
        expect(relativeError(sup, L)).toBeLessThan(1e-13);
      }
      // At rHalf, L(rHalf) = 1/2
      expect(relativeError(p.contractionFactor(p.rHalf), 0.5)).toBeLessThan(1e-14);
    }
  });
});

describe('Banach fixed-point iterations and guaranteed target ball', () => {
  it('quad-id: Banach iterates stay inside B[0, r], satisfy a-priori bound, and converge to exact complex root', () => {
    const p = PRESETS_2D['quad-id'];
    const r = 1.0; // L(1.0) = 0.4 <= 0.5, guaranteed target radius = 0.5
    const y: Vec2 = [0.35, -0.25]; // ‖y‖ ≈ 0.4301 < 0.5
    expect(norm2(y)).toBeLessThan(p.guaranteedTargetRadius(r));

    const exact = exactInverseQuadId(y);
    expect(dist2(p.F(exact), y)).toBeLessThan(1e-14);

    const trace = banachOrbit(p, y, r, 12);
    expect(trace.allInBall).toBe(true);
    expect(trace.points.length).toBe(13);
    const last = trace.points[trace.points.length - 1];
    expect(dist2(last, exact)).toBeLessThan(1e-8);
    expect(trace.residuals[trace.residuals.length - 1]).toBeLessThan(1e-8);
    expect(trace.aprioriBound).not.toBeNull();
    expect(dist2(last, exact)).toBeLessThanOrEqual(trace.aprioriBound! + 1e-12);
  });

  it('quad-mat: Banach iterates stay inside B[0, r] and solve F(x) = y for every y in the guaranteed ball', () => {
    const p = PRESETS_2D['quad-mat'];
    const r = 0.9; // L(0.9) ≈ 0.412 <= 0.5
    const targetR = p.guaranteedTargetRadius(r);
    expect(p.contractionFactor(r)).toBeLessThan(0.5);

    const targets: Vec2[] = [
      [0.3, 0.2],
      [-0.25, 0.25],
      [0.0, -0.35],
    ];
    for (const y of targets) {
      expect(norm2(y)).toBeLessThan(targetR);
      const trace = banachOrbit(p, y, r, 12);
      expect(trace.allInBall).toBe(true);
      expect(trace.residuals[trace.residuals.length - 1]).toBeLessThan(1e-7);
    }

    // Boundary of F(B[0, r]) encloses the guaranteed target ball (every boundary point has norm ≥ targetR)
    const bdry = imageCircle(p, r, 256);
    for (const pt of bdry) {
      expect(norm2(pt)).toBeGreaterThanOrEqual(targetR - 1e-9);
    }
  });
});

describe('1D C¹-necessity counterexample f(x) = ½x + x² sin(1/x)', () => {
  it('is differentiable at 0 with f\'(0) = ½, yet f\'(1/(2πk)) = −½ and f\'(1/((2k+1)π)) = 3/2', () => {
    expect(counterF(0)).toBe(0);
    expect(counterDF(0)).toBe(0.5);
    // Difference quotient approaches 1/2
    for (const h of [1e-4, -1e-5, 1e-7]) {
      expect(Math.abs((counterF(h) - counterF(0)) / h - 0.5)).toBeLessThan(2 * Math.abs(h));
    }
    for (const k of [1, 5, 20]) {
      expect(Math.abs(counterDF(1 / (2 * Math.PI * k)) - -0.5)).toBeLessThan(1e-12);
      expect(Math.abs(counterDF(1 / ((2 * k + 1) * Math.PI)) - 1.5)).toBeLessThan(1e-12);
    }
  });

  it('findCounterPair produces two distinct points in (0, r] with equal f-values for every r > 0', () => {
    for (const r of [1.0, 0.3, 0.1, 0.05, 0.01]) {
      const pair = findCounterPair(r);
      expect(pair.xa).toBeGreaterThan(0);
      expect(pair.xb).toBeGreaterThan(pair.xa);
      expect(pair.xb).toBeLessThanOrEqual(r + 1e-14);
      expect(Math.abs(counterF(pair.xa) - pair.y)).toBeLessThan(1e-14);
      expect(Math.abs(counterF(pair.xb) - pair.y)).toBeLessThan(1e-13);
      expect(Math.abs(pair.negDerivVal - -0.5)).toBeLessThan(1e-12);
      expect(counterContractionLowerBound(r)).toBeGreaterThanOrEqual(2 - 1e-12);
    }
  });
});
