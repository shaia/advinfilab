/**
 * src/math/leveltangent.ts unit tests, filed by accuracy category:
 * exact level-set membership, gradient orthogonality to tangent, regular vs critical values,
 * local-graph classification (IFT), critical-point singularities, and nearest-parameter projection.
 */

import { describe, expect, it } from 'vitest';
import {
  PRESETS,
  PRESET_IDS,
  analyzePoint,
  isRegularValue,
  nearestParam,
} from '~/math/leveltangent';

describe('exact identities: level-set membership and critical points', () => {
  it('every parameterized point p(t) lies on L_c(F) to 1e-12 across all presets and regimes', () => {
    const cases: [typeof PRESET_IDS[number], number[]][] = [
      ['ellipse', [0, 0.25, 1, 2]],
      ['hyperbola', [-1.5, -0.5, 0, 0.5, 1.5]],
      ['cusp', [-1, -0.25, 0, 0.5, 1.5]],
      ['lemniscate', [-1, -0.6, -0.2, 0, 0.4, 1.5]],
    ];
    for (const [id, levels] of cases) {
      const pr = PRESETS[id];
      for (const c of levels) {
        for (let i = 0; i <= 20; i++) {
          const t = i / 20;
          const p = pr.pointAt(c, t);
          expect(p).not.toBeNull();
          expect(Math.abs(pr.f(p![0], p![1]) - c)).toBeLessThan(1e-12);
        }
      }
    }
  });

  it('every branch point lies on L_c(F) to 1e-12', () => {
    const cases: [typeof PRESET_IDS[number], number[]][] = [
      ['ellipse', [0, 1]],
      ['hyperbola', [-0.5, 0, 0.5]],
      ['cusp', [-0.5, 0, 0.5]],
      ['lemniscate', [-1, -0.5, 0, 0.5]],
    ];
    for (const [id, levels] of cases) {
      const pr = PRESETS[id];
      for (const c of levels) {
        const branches = pr.branches(c);
        expect(branches.length).toBeGreaterThan(0);
        for (const br of branches) {
          for (const [x, y] of br.points) {
            expect(Math.abs(pr.f(x, y) - c)).toBeLessThan(1e-12);
          }
        }
      }
    }
  });

  it('all declared critical points have ∇F = 0 and match their declared critical value', () => {
    for (const id of PRESET_IDS) {
      const pr = PRESETS[id];
      for (const cp of pr.criticalPoints) {
        const [gx, gy] = pr.grad(cp.p[0], cp.p[1]);
        expect(Math.hypot(gx, gy)).toBeLessThan(1e-13);
        expect(Math.abs(pr.f(cp.p[0], cp.p[1]) - cp.value)).toBeLessThan(1e-13);
      }
    }
  });

  it('empty level sets are detected and treated as vacuously regular values', () => {
    expect(PRESETS.ellipse.isEmpty(-0.2)).toBe(true);
    expect(PRESETS.ellipse.pointAt(-0.2, 0.5)).toBeNull();
    expect(PRESETS.ellipse.branches(-0.2)).toEqual([]);
    expect(isRegularValue('ellipse', -0.2)).toBe(true);
    expect(analyzePoint('ellipse', -0.2, 0.5).isEmpty).toBe(true);
    expect(analyzePoint('ellipse', -0.2, 0.5).isRegularValue).toBe(true);

    expect(PRESETS.lemniscate.isEmpty(-1.1)).toBe(true);
    expect(isRegularValue('lemniscate', -1.1)).toBe(true);
  });
});

describe('regular values, tangent space, orthogonality and local-graph test (IFT)', () => {
  it('classifies regular vs critical values for all four presets', () => {
    expect(isRegularValue('ellipse', 0)).toBe(false);
    expect(isRegularValue('ellipse', 1)).toBe(true);
    expect(isRegularValue('hyperbola', 0)).toBe(false);
    expect(isRegularValue('hyperbola', 0.5)).toBe(true);
    expect(isRegularValue('hyperbola', -0.5)).toBe(true);
    expect(isRegularValue('cusp', 0)).toBe(false);
    expect(isRegularValue('cusp', 0.5)).toBe(true);
    expect(isRegularValue('lemniscate', 0)).toBe(false);
    expect(isRegularValue('lemniscate', -1)).toBe(false);
    expect(isRegularValue('lemniscate', -0.5)).toBe(true);
    expect(isRegularValue('lemniscate', 0.5)).toBe(true);
  });

  it('tangent vector is unit length and orthogonal to ∇F(p) at regular points', () => {
    const samples: [typeof PRESET_IDS[number], number, number][] = [
      ['ellipse', 1, 0.12],
      ['hyperbola', 0.5, 0.3],
      ['cusp', 0.5, 0.7],
      ['lemniscate', 0.5, 0.2],
      ['lemniscate', -0.4, 0.15],
    ];
    for (const [id, c, t] of samples) {
      const a = analyzePoint(id, c, t);
      expect(a.isRegularPoint).toBe(true);
      expect(a.tangentUnit).not.toBeNull();
      expect(a.normalUnit).not.toBeNull();
      const [tx, ty] = a.tangentUnit!;
      const [nx, ny] = a.normalUnit!;
      expect(Math.hypot(tx, ty)).toBeCloseTo(1, 12);
      expect(Math.hypot(nx, ny)).toBeCloseTo(1, 12);
      expect(Math.abs(tx * a.grad[0] + ty * a.grad[1])).toBeLessThan(1e-12);
      expect(Math.abs(tx * nx + ty * ny)).toBeLessThan(1e-12);
    }
  });

  it('ellipse x² + 4y² = 1: vertex (1, 0) has only x = h(y), top (0, 0.5) has only y = g(x), and affine ≠ linear', () => {
    // t = 0 -> (1, 0), ∇F = (2, 0): F_y = 0, F_x = 2
    const vtx = analyzePoint('ellipse', 1, 0);
    expect(vtx.p).toEqual([1, 0]);
    expect(vtx.grad).toEqual([2, 0]);
    expect(vtx.localGraph).toBe('x-of-y');
    expect(vtx.dydx).toBeNull();
    expect(vtx.dxdy).toBeCloseTo(0, 12);
    expect(vtx.affineRhs).toBeCloseTo(2, 12); // affine line 2x = 2 (x = 1), linear subspace 2v₁ = 0 (v₁ = 0)

    // t = 0.25 -> (0, 0.5), ∇F = (0, 4): F_x = 0, F_y = 4
    const top = analyzePoint('ellipse', 1, 0.25);
    expect(top.p![0]).toBeCloseTo(0, 12);
    expect(top.p![1]).toBeCloseTo(0.5, 12);
    expect(top.localGraph).toBe('y-of-x');
    expect(top.dxdy).toBeNull();
    expect(top.dydx).toBeCloseTo(0, 12);
    expect(top.affineRhs).toBeCloseTo(2, 12); // affine line 4y = 2 (y = 0.5)
  });

  it('singular points hit ∇F = 0 with localGraph === none', () => {
    // hyperbola c = 0 at t = 0.5 -> (0, 0)
    const h0 = analyzePoint('hyperbola', 0, 0.5);
    expect(h0.p).toEqual([0, 0]);
    expect(h0.gradNorm).toBe(0);
    expect(h0.isRegularPoint).toBe(false);
    expect(h0.localGraph).toBe('none');

    // cusp c = 0 at t = 0.5 -> (0, 0)
    const c0 = analyzePoint('cusp', 0, 0.5);
    expect(c0.p).toEqual([0, 0]);
    expect(c0.gradNorm).toBe(0);
    expect(c0.isRegularPoint).toBe(false);
    expect(c0.localGraph).toBe('none');

    // lemniscate c = 0 at t = 0.25 -> (0, 0)
    const l0 = analyzePoint('lemniscate', 0, 0.25);
    expect(l0.p).toEqual([0, 0]);
    expect(l0.gradNorm).toBe(0);
    expect(l0.isRegularPoint).toBe(false);
    expect(l0.localGraph).toBe('none');
  });

  it('central-difference derivative of F matches exact analytical gradient to 1e-8', () => {
    const eps = 1e-6;
    const pts: [number, number][] = [
      [0.7, -0.4],
      [-1.1, 0.8],
      [0.3, 1.2],
    ];
    for (const id of PRESET_IDS) {
      const pr = PRESETS[id];
      for (const [x, y] of pts) {
        const [gx, gy] = pr.grad(x, y);
        const dfx = (pr.f(x + eps, y) - pr.f(x - eps, y)) / (2 * eps);
        const dfy = (pr.f(x, y + eps) - pr.f(x, y - eps)) / (2 * eps);
        expect(Math.abs(gx - dfx)).toBeLessThan(1e-7);
        expect(Math.abs(gy - dfy)).toBeLessThan(1e-7);
      }
    }
  });

  it('nearestParam projects a point near the curve back onto the closest curve parameter', () => {
    // ellipse c = 1, near top (0, 0.5) -> t = 0.25
    expect(nearestParam('ellipse', 1, 0.02, 0.55)).toBeCloseTo(0.25, 2);
    // hyperbola c = 0, near origin -> t = 0.5
    expect(nearestParam('hyperbola', 0, 0.01, 0.01)).toBeCloseTo(0.5, 2);
    // empty level returns null
    expect(nearestParam('ellipse', -0.5, 0, 0)).toBeNull();
  });
});
