import { describe, expect, it } from 'vitest';
import {
  MAPS,
  TWO_PI,
  ballVolume,
  coneVolume,
  cylindricalEdgeLengths,
  cylindricalJacobian,
  cylindricalPoint,
  det2,
  ellipsoidVolume,
  finiteDiffJacobian,
  fmtNum,
  linearizedParallelogram,
  numericCylindricalConeVolume,
  numericCylindricalParaboloidVolume,
  numericSphericalIntegral,
  paraboloidVolume,
  patchMetrics,
  polygonArea,
  samplePatchBoundary,
  signedPolygonArea,
  sphericalConeCapVolume,
  sphericalEdgeLengths,
  sphericalJacobian,
  sphericalPoint,
  sphericalShellVolume,
  type MapId,
} from '~/math/change-of-variables';

describe('2D coordinate maps and Jacobians', () => {
  const testPoints: Record<MapId, [number, number][]> = {
    polar: [
      [0.5, 0.3],
      [1.2, 1.1],
      [2.0, Math.PI / 3],
    ],
    linear: [
      [0.2, 0.4],
      [1.0, 0.7],
    ],
    reflect: [
      [0.3, 0.6],
      [1.1, 0.2],
    ],
    nonlinear: [
      [0.5, 0.4],
      [1.2, 0.8],
    ],
  };

  it('matches finite-difference Jacobians and exact determinants on all 4 maps', () => {
    for (const id of Object.keys(MAPS) as MapId[]) {
      const m = MAPS[id];
      for (const [u, v] of testPoints[id]) {
        const J = m.jacobian(u, v);
        const Jfd = finiteDiffJacobian(m, u, v);
        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < 2; c++) {
            expect(J[r][c]).toBeCloseTo(Jfd[r][c], 5);
          }
        }
        expect(det2(J)).toBeCloseTo(m.det(u, v), 10);
        expect(Math.abs(det2(J))).toBeCloseTo(m.absDet(u, v), 10);
      }
    }
  });

  it('gives negative determinant yet positive area ratio |det J| = 2 for reflect', () => {
    const m = patchMetrics('reflect', 0.4, 0.35, 0.5);
    expect(m.det).toBe(-2);
    expect(m.absDet).toBe(2);
    expect(m.signedCurvedArea).toBeCloseTo(-0.5, 8);
    expect(m.curvedArea).toBeCloseTo(0.5, 8);
    expect(m.areaRatio).toBeCloseTo(2, 10);
    expect(m.relErr).toBeCloseTo(0, 10);
  });

  it('gives constant area ratio 3 everywhere for linear map', () => {
    for (const h of [0.6, 0.2, 0.05]) {
      const m = patchMetrics('linear', 0.3, 0.5, h);
      expect(m.det).toBe(3);
      expect(m.areaRatio).toBeCloseTo(3, 10);
      expect(m.curvedArea).toBeCloseTo(3 * h * h, 8);
    }
  });

  it('shows polar patch area ratio (r + h/2) converges to r as h -> 0', () => {
    const r0 = 1.1;
    const t0 = 0.4;
    const coarse = patchMetrics('polar', r0, t0, 0.5, 64);
    const medium = patchMetrics('polar', r0, t0, 0.1, 64);
    const fine = patchMetrics('polar', r0, t0, 0.01, 64);

    expect(coarse.exactCurvedArea).toBeCloseTo((r0 + 0.25) * 0.25, 10);
    expect(coarse.curvedArea).toBeCloseTo(coarse.exactCurvedArea, 3);
    expect(coarse.areaRatio).toBeCloseTo(r0 + 0.25, 10);
    expect(medium.areaRatio).toBeCloseTo(r0 + 0.05, 10);
    expect(fine.areaRatio).toBeCloseTo(r0 + 0.005, 10);
    expect(fine.relErr).toBeLessThan(medium.relErr);
    expect(medium.relErr).toBeLessThan(coarse.relErr);
    expect(fine.relErr).toBeLessThan(0.01);
  });

  it('shows nonlinear (u^2 - v^2, 2uv) patch area ratio converges to 4(u^2 + v^2) as h -> 0', () => {
    const u0 = 0.7;
    const v0 = 0.5;
    const target = 4 * (u0 * u0 + v0 * v0);
    const mCoarse = patchMetrics('nonlinear', u0, v0, 0.4, 80);
    const mFine = patchMetrics('nonlinear', u0, v0, 0.01, 80);

    expect(mCoarse.det).toBeCloseTo(target, 10);
    expect(mCoarse.curvedArea).toBeCloseTo(mCoarse.exactCurvedArea, 3);
    expect(mFine.areaRatio).toBeCloseTo(target, 1);
    expect(mFine.relErr).toBeLessThan(mCoarse.relErr);
    expect(mFine.relErr).toBeLessThan(0.03);
  });

  it('computes linearized tangent parallelogram with exact area |det J| * du * dv', () => {
    for (const id of Object.keys(MAPS) as MapId[]) {
      const map = MAPS[id];
      const u0 = map.defaultU0;
      const v0 = map.defaultV0;
      const du = 0.3;
      const dv = 0.25;
      const poly = linearizedParallelogram(map, u0, v0, du, dv);
      expect(polygonArea(poly)).toBeCloseTo(map.absDet(u0, v0) * du * dv, 10);
      expect(Math.sign(signedPolygonArea(poly))).toBe(Math.sign(map.det(u0, v0)));
    }
  });

  it('samples closed boundary with expected vertex count', () => {
    const pts = samplePatchBoundary(MAPS.polar, 0.5, 0.2, 0.3, 0.3, 16);
    expect(pts).toHaveLength(64);
  });
});

describe('3D spherical & cylindrical volume elements and classic volumes', () => {
  it('verifies spherical coordinates lie on sphere of radius r and Jacobian r^2 sin(phi)', () => {
    const [x, y, z] = sphericalPoint(2.5, Math.PI / 3, Math.PI / 4);
    expect(Math.hypot(x, y, z)).toBeCloseTo(2.5, 10);
    expect(z).toBeCloseTo(2.5 * Math.cos(Math.PI / 3), 10);
    expect(sphericalJacobian(2, Math.PI / 2)).toBeCloseTo(4, 10);
    expect(sphericalJacobian(2, 0)).toBeCloseTo(0, 10);
    expect(sphericalJacobian(2, Math.PI)).toBeCloseTo(0, 10);

    const e = sphericalEdgeLengths(1.2, Math.PI / 3, 0.1, 0.1, 0.2);
    expect(e.dV).toBeCloseTo(sphericalJacobian(1.2, Math.PI / 3) * 0.1 * 0.1 * 0.2, 10);
  });

  it('verifies cylindrical coordinates and Jacobian r', () => {
    const [x, y, z] = cylindricalPoint(3, Math.PI / 6, 4);
    expect(Math.hypot(x, y)).toBeCloseTo(3, 10);
    expect(z).toBe(4);
    expect(cylindricalJacobian(3)).toBe(3);

    const e = cylindricalEdgeLengths(1.5, 0.1, 0.2, 0.3);
    expect(e.dV).toBeCloseTo(1.5 * 0.1 * 0.2 * 0.3, 10);
  });

  it('integrates r^2 sin(phi) to exact ball volume (4/3) pi R^3 and cone cap volume', () => {
    for (const R of [1, 2, 3.5]) {
      const approx = numericSphericalIntegral(R, Math.PI, TWO_PI, 80, 80, 40);
      expect(approx).toBeCloseTo(ballVolume(R), 2);
    }
    const alpha = Math.PI / 4;
    const capApprox = numericSphericalIntegral(2, alpha, TWO_PI, 80, 80, 40);
    expect(capApprox).toBeCloseTo(sphericalConeCapVolume(2, alpha), 2);
  });

  it('matches exact cylindrical paraboloid, cone, shell, and ellipsoid volumes', () => {
    expect(numericCylindricalParaboloidVolume(1)).toBeCloseTo(paraboloidVolume(1), 4);
    expect(numericCylindricalParaboloidVolume(3)).toBeCloseTo(paraboloidVolume(3), 3);
    expect(numericCylindricalConeVolume(2, 5)).toBeCloseTo(coneVolume(2, 5), 3);
    expect(sphericalShellVolume(1, 2)).toBeCloseTo((28 / 3) * Math.PI, 10);
    expect(ellipsoidVolume(2, 3, 4)).toBeCloseTo(32 * Math.PI, 10);
  });

  it('formats numbers with Unicode minus', () => {
    expect(fmtNum(-2)).toBe('−2');
    expect(fmtNum(-0.0000000001)).toBe('0');
    expect(fmtNum(Infinity)).toBe('∞');
  });
});
