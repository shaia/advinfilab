/**
 * src/math/lagrangemulti.ts, filed by accuracy category.
 * Checks the closed-form identities for all three presets of lesson 7.6:
 *   1. Rayleigh quotient Q_b(x,y) = 3x² + 2bxy + y² on S¹ (eigenvalues, eigenvectors, Lagrange equation).
 *   2. Two-constraint ellipse {x² + y² = 1, x + y + z = 2} (full rank, orthogonal decomposition, extrema).
 *   3. AM–GM simplex Δ = {x,y,z ≥ 0, x+y+z = 3} (interior max at (1,1,1), boundary vanishing, barycentric inverse).
 */

import { describe, expect, it } from 'vitest';
import { relativeError } from '~/math/analysis';
import {
  ELLIPSE_MAX,
  ELLIPSE_MAX_DEG,
  ELLIPSE_MIN,
  ELLIPSE_MIN_DEG,
  amgmAt,
  amgmSlice,
  clampSimplex,
  dot2,
  dot3,
  ellipseAtAngle,
  ellipsePoint,
  norm2,
  norm3,
  projectOntoSimplex,
  rayleighAtAngle,
  rayleighEigen,
  rayleighValue,
  simplexFrom2D,
  simplexTo2D,
} from '~/math/lagrangemulti';

describe('Preset 1: Rayleigh quotient Q_b(x,y) = 3x² + 2bxy + y² on S¹', () => {
  it('exact eigenvalues λ = 2 ± √(1 + b²) satisfy A_b u = λ u and Q_b(u) = λ', () => {
    for (const b of [-2, -1, -0.5, 0, 0.5, 1, 1.5, 2]) {
      const eig = rayleighEigen(b);
      expect(relativeError(eig.lambdaMax, 2 + Math.hypot(1, b))).toBeLessThan(1e-14);
      expect(relativeError(eig.lambdaMin, 2 - Math.hypot(1, b))).toBeLessThan(1e-14);
      // unit length and orthogonality of eigenvectors
      expect(Math.abs(norm2(eig.uMax) - 1)).toBeLessThan(1e-14);
      expect(Math.abs(norm2(eig.uMin) - 1)).toBeLessThan(1e-14);
      expect(Math.abs(dot2(eig.uMax, eig.uMin))).toBeLessThan(1e-14);
      // eigenvector equations and Lagrange residual = 0
      const stMax = rayleighAtAngle(eig.thetaMaxDeg, b);
      const stMin = rayleighAtAngle(eig.thetaMinDeg, b);
      expect(relativeError(stMax.value, eig.lambdaMax)).toBeLessThan(1e-13);
      expect(relativeError(stMin.value, eig.lambdaMin)).toBeLessThan(1e-13);
      expect(stMax.residual).toBeLessThan(1e-12);
      expect(stMin.residual).toBeLessThan(1e-12);
      // for b ≠ 0, λ_max strictly exceeds the largest diagonal entry 3
      if (b !== 0) expect(eig.lambdaMax).toBeGreaterThan(3);
    }
  });

  it('dense scan of S¹ confirms min = λ_min and max = λ_max, and orthogonal decomposition holds everywhere', () => {
    const b = 1;
    const eig = rayleighEigen(b);
    let maxVal = -Infinity;
    let minVal = Infinity;
    const N = 3600;
    for (let i = 0; i < N; i++) {
      const deg = (360 * i) / N;
      const st = rayleighAtAngle(deg, b);
      if (st.value > maxVal) maxVal = st.value;
      if (st.value < minVal) minVal = st.value;
      // ∇Q = normalComp + tangentComp, and normalComp ⊥ tangentComp
      expect(Math.abs(st.normalComp[0] + st.tangentComp[0] - st.gradQ[0])).toBeLessThan(1e-12);
      expect(Math.abs(st.normalComp[1] + st.tangentComp[1] - st.gradQ[1])).toBeLessThan(1e-12);
      expect(Math.abs(dot2(st.normalComp, st.tangentComp))).toBeLessThan(1e-12);
    }
    expect(relativeError(maxVal, eig.lambdaMax)).toBeLessThan(1e-6);
    expect(relativeError(minVal, eig.lambdaMin)).toBeLessThan(1e-6);
    // specific b = 1 values: θ_max = 22.5°, λ_max = 2 + √2
    expect(Math.abs(eig.thetaMaxDeg - 22.5)).toBeLessThan(1e-12);
    expect(relativeError(rayleighValue(Math.SQRT1_2, Math.SQRT1_2, 1), 3)).toBeLessThan(1e-14);
  });
});

describe('Preset 2: Two-constraint ellipse {x² + y² = 1, x + y + z = 2}', () => {
  it('every point lies on both constraints and rank condition holds globally (gramDet ≥ 4)', () => {
    for (let deg = 0; deg < 360; deg += 7.5) {
      const st = ellipseAtAngle(deg);
      const [x, y, z] = st.point;
      expect(Math.abs(x * x + y * y - 1)).toBeLessThan(1e-14);
      expect(Math.abs(x + y + z - 2)).toBeLessThan(1e-14);
      expect(st.gramDet).toBeGreaterThanOrEqual(4 - 1e-12);
      // unitTangent is orthogonal to both ∇g₁ and ∇g₂
      expect(Math.abs(dot3(st.unitTangent, st.gradG1))).toBeLessThan(1e-13);
      expect(Math.abs(dot3(st.unitTangent, st.gradG2))).toBeLessThan(1e-13);
      expect(Math.abs(norm3(st.unitTangent) - 1)).toBeLessThan(1e-14);
      // ∇f = normalComp + tangentComp, and normalComp ⊥ tangentComp
      for (let k = 0; k < 3; k++) {
        expect(Math.abs(st.normalComp[k] + st.tangentComp[k] - st.gradF[k])).toBeLessThan(1e-13);
      }
      expect(Math.abs(dot3(st.normalComp, st.tangentComp))).toBeLessThan(1e-13);
    }
  });

  it('exact extrema: max 2 + √2 at 225° (λ₁ = 1/√2, λ₂ = 1) and min 2 − √2 at 45° (λ₁ = −1/√2, λ₂ = 1)', () => {
    const stMax = ellipseAtAngle(ELLIPSE_MAX_DEG);
    const stMin = ellipseAtAngle(ELLIPSE_MIN_DEG);
    expect(relativeError(stMax.value, ELLIPSE_MAX)).toBeLessThan(1e-14);
    expect(relativeError(stMin.value, ELLIPSE_MIN)).toBeLessThan(1e-14);
    expect(stMax.residual).toBeLessThan(1e-13);
    expect(stMin.residual).toBeLessThan(1e-13);
    expect(relativeError(stMax.lambda1, Math.SQRT1_2)).toBeLessThan(1e-13);
    expect(relativeError(stMax.lambda2, 1)).toBeLessThan(1e-13);
    expect(relativeError(stMin.lambda1, -Math.SQRT1_2)).toBeLessThan(1e-13);
    expect(relativeError(stMin.lambda2, 1)).toBeLessThan(1e-13);
    // verify ellipsePoint matches
    expect(norm3(ellipsePoint(225))).toBeGreaterThan(3);
  });
});

describe('Preset 3: AM–GM simplex Δ = {x, y, z ≥ 0, x + y + z = 3}', () => {
  it('interior maximum at (1, 1, 1) has xyz = 1 and zero tangential gradient', () => {
    const st = amgmAt(1, 1);
    expect(st.point).toEqual([1, 1, 1]);
    expect(st.product).toBe(1);
    expect(st.gm).toBe(1);
    expect(st.am).toBe(1);
    expect(st.lambda).toBe(1);
    expect(st.residual).toBe(0);
    expect(st.onBoundary).toBe(false);
  });

  it('boundary points have xyz = 0 and non-zero Lagrange residual (except vertices)', () => {
    const edge = amgmAt(0, 1.5);
    expect(edge.point).toEqual([0, 1.5, 1.5]);
    expect(edge.product).toBe(0);
    expect(edge.onBoundary).toBe(true);
    // ∇P = (2.25, 0, 0) is NOT parallel to (1, 1, 1)
    expect(edge.residual).toBeGreaterThan(1.5);
  });

  it('AM–GM inequality holds on a grid over Δ, and barycentric round-trip is exact', () => {
    for (let i = 0; i <= 30; i++) {
      for (let j = 0; j <= 30 - i; j++) {
        const x = i / 10;
        const y = j / 10;
        const st = amgmAt(x, y);
        expect(st.gm).toBeLessThanOrEqual(st.am + 1e-12);
        expect(st.product).toBeLessThanOrEqual(1 + 1e-12);
        const uv = simplexTo2D(st.point);
        const back = simplexFrom2D(uv[0], uv[1]);
        expect(Math.hypot(back[0] - st.point[0], back[1] - st.point[1], back[2] - st.point[2])).toBeLessThan(1e-11);
      }
    }
    expect(clampSimplex(2, 2)).toEqual([2, 1, 0]);
    expect(projectOntoSimplex([5, -1, 0])).toEqual([3, 0, 0]);
    expect(amgmSlice(1, 1)).toBe(1);
    expect(amgmSlice(0, 1)).toBe(0);
    expect(amgmSlice(2, 1)).toBe(0);
  });
});
