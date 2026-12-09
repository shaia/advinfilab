import { describe, expect, it } from 'vitest';
import { relativeError } from '~/math/analysis';
import {
  gaussLegendre,
  angleField,
  angleFieldIntegral,
  curveInDomain,
  evalHomotopy,
  globalMinDistToOrigin,
  homotopyGrid,
  minDistToOrigin,
  poincarePotentialOnBall,
  squareBoundaryPoint,
  type Vec2,
} from '~/math/homotopy';

describe('homotopy invariance of ∫ ω · ds in U = ℝ² \\ {0}', () => {
  const sSamples = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];

  it('circle-to-square stays in U and keeps ∫ ω · ds = 2π across s ∈ [0, 1]', () => {
    expect(globalMinDistToOrigin('circle-to-square')).toBe(1);
    for (const s of sSamples) {
      expect(curveInDomain('circle-to-square', s)).toBe(true);
      expect(relativeError(minDistToOrigin('circle-to-square', s), 1 + s)).toBeLessThan(1e-12);
      const val = angleFieldIntegral('circle-to-square', s);
      expect(relativeError(val, 2 * Math.PI)).toBeLessThan(1e-11);
    }
    // Verify endpoints: s = 0 is unit circle, s = 1 is boundary of [-2, 2]^2
    const p0 = evalHomotopy('circle-to-square', 0, Math.PI / 4);
    expect(relativeError(p0[0], Math.SQRT1_2)).toBeLessThan(1e-14);
    expect(relativeError(p0[1], Math.SQRT1_2)).toBeLessThan(1e-14);

    const corner = squareBoundaryPoint(Math.PI / 4);
    expect(relativeError(corner[0], 2)).toBeLessThan(1e-14);
    expect(relativeError(corner[1], 2)).toBeLessThan(1e-14);
  });

  it('circle-radii stays in U and keeps ∫ ω · ds = 2π across s ∈ [0, 1]', () => {
    expect(globalMinDistToOrigin('circle-radii')).toBe(1);
    for (const s of sSamples) {
      expect(curveInDomain('circle-radii', s)).toBe(true);
      expect(relativeError(minDistToOrigin('circle-radii', s), 1 + s)).toBeLessThan(1e-12);
      const val = angleFieldIntegral('circle-radii', s);
      expect(relativeError(val, 2 * Math.PI)).toBeLessThan(1e-12);
    }
  });

  it('off-origin-contract stays in U (minDist ≥ 1.5) and keeps ∫ ω · ds = 0 across s ∈ [0, 1]', () => {
    expect(globalMinDistToOrigin('off-origin-contract')).toBe(1.5);
    for (const s of sSamples) {
      expect(curveInDomain('off-origin-contract', s)).toBe(true);
      expect(relativeError(minDistToOrigin('off-origin-contract', s), 1.5 + s)).toBeLessThan(1e-12);
      const val = angleFieldIntegral('off-origin-contract', s);
      // Exact 0: absolute tolerance from Gauss–Legendre cancellation
      expect(Math.abs(val)).toBeLessThan(1e-11);
    }
    // At s = 1, curve collapses to the single point (2.5, 0) ∈ U
    for (const t of [0, 1, 3.7, 2 * Math.PI]) {
      const [x, y] = evalHomotopy('off-origin-contract', 1, t);
      expect(x).toBe(2.5);
      expect(y).toBe(0);
    }
  });

  it('illegal-shrink hits (0, 0) ∉ U at s = 1 (minDist = 0, integral NaN) while giving 2π for s < 1', () => {
    expect(globalMinDistToOrigin('illegal-shrink')).toBe(0);
    for (const s of [0, 0.25, 0.5, 0.9]) {
      expect(curveInDomain('illegal-shrink', s)).toBe(true);
      expect(relativeError(minDistToOrigin('illegal-shrink', s), 1 - s)).toBeLessThan(1e-12);
      const val = angleFieldIntegral('illegal-shrink', s);
      expect(relativeError(val, 2 * Math.PI)).toBeLessThan(1e-12);
    }
    expect(minDistToOrigin('illegal-shrink', 1)).toBe(0);
    expect(curveInDomain('illegal-shrink', 1)).toBe(false);
    expect(Number.isNaN(angleFieldIntegral('illegal-shrink', 1))).toBe(true);
  });

  it('closedness condition H(s, 0) = H(s, 2π) holds for all presets', () => {
    for (const preset of ['circle-to-square', 'circle-radii', 'off-origin-contract', 'illegal-shrink'] as const) {
      for (const s of [0, 0.37, 1]) {
        const a = evalHomotopy(preset, s, 0);
        const b = evalHomotopy(preset, s, 2 * Math.PI);
        // exact distance 0 (H(s, 0) = H(s, 2π)): absolute bound at the rounding level of cos 2π, sin 2π (~2e-16)
        expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(1e-14);
      }
    }
  });
});

describe('Lebesgue-ball & polygonal grid (Theorem 8.5.4 visualization)', () => {
  it('valid homotopies admit fine grids whose cell balls all stay strictly inside U', () => {
    for (const preset of ['circle-to-square', 'circle-radii', 'off-origin-contract'] as const) {
      const grid = homotopyGrid(preset, 4, 16);
      expect(grid.cells).toHaveLength(64);
      expect(grid.allBallsInDomain).toBe(true);
    }
  });

  it('illegal-shrink cannot have all cell balls in U regardless of refinement', () => {
    const grid = homotopyGrid('illegal-shrink', 6, 20);
    expect(grid.allBallsInDomain).toBe(false);
    // Cells touching s = 1 contain the origin (0, 0) as vertices, so their enclosing balls hit 0
    const finalRow = grid.cells.filter((c) => c.i === grid.m - 1);
    expect(finalRow.some((c) => !c.ballInDomain)).toBe(true);
  });
});

describe('Poincaré lemma on a ball (Theorem 8.5.2): exact potential construction', () => {
  it('reconstructs φ(x, y) = ∫_{x₀}^x P(s, y₀)ds + ∫_{y₀}^y Q(x, t)dt for ω on a ball avoiding 0', () => {
    // Ball B((2, 1), 1.5) ⊆ ℝ² \ {0} (distance from (2, 1) to origin is √5 ≈ 2.236 > 1.5)
    const x0 = 2;
    const y0 = 1;
    const P = (x: number, y: number) => angleField(x, y)[0];
    const Q = (x: number, y: number) => angleField(x, y)[1];
    const theta0 = Math.atan2(y0, x0);

    const pts: Vec2[] = [
      [2, 1],
      [2.8, 1.6],
      [1.3, 0.4],
      [2.2, -0.1],
      [1.5, 2.0],
    ];
    for (const [x, y] of pts) {
      const constructed = poincarePotentialOnBall(P, Q, x0, y0, x, y);
      const exact = Math.atan2(y, x) - theta0;
      if (Math.abs(exact) < 1e-12) {
        expect(Math.abs(constructed)).toBeLessThan(1e-12);
      } else {
        expect(relativeError(constructed, exact)).toBeLessThan(1e-11);
      }
    }
  });

  it('reconstructs exact polynomial/transcendental potential with ∇φ = F on a ball', () => {
    // F(x, y) = (e^x cos y + 2xy, −e^x sin y + x² + 3y²), exact φ(x, y) = e^x cos y + x²y + y³
    const P = (x: number, y: number) => Math.exp(x) * Math.cos(y) + 2 * x * y;
    const Q = (x: number, y: number) => -Math.exp(x) * Math.sin(y) + x * x + 3 * y * y;
    const exactPhi = (x: number, y: number) => Math.exp(x) * Math.cos(y) + x * x * y + y * y * y;

    const x0 = 0.5;
    const y0 = -0.3;
    const base = exactPhi(x0, y0);
    const h = 1e-6;

    for (const [x, y] of [
      [1.2, 0.8],
      [-0.4, 0.6],
      [0.9, -1.1],
    ] as Vec2[]) {
      const val = poincarePotentialOnBall(P, Q, x0, y0, x, y);
      expect(relativeError(val, exactPhi(x, y) - base)).toBeLessThan(1e-12);

      // Verify numerical gradient matches F = (P, Q)
      const gx = (poincarePotentialOnBall(P, Q, x0, y0, x + h, y) - poincarePotentialOnBall(P, Q, x0, y0, x - h, y)) / (2 * h);
      const gy = (poincarePotentialOnBall(P, Q, x0, y0, x, y + h) - poincarePotentialOnBall(P, Q, x0, y0, x, y - h)) / (2 * h);
      expect(relativeError(gx, P(x, y))).toBeLessThan(1e-8);
      expect(relativeError(gy, Q(x, y))).toBeLessThan(1e-8);
    }
  });
});

describe('convergence: composite 8-point Gauss–Legendre error shrinks at order 16 in the subinterval width', () => {
  // ∫_0^40 sin x dx = 1 − cos 40; n = 2, 4, 8 give relative errors ~5e-2, 6e-7, 1e-11, far above rounding (~1e-15)
  const exact = 1 - Math.cos(40);
  const ns = [2, 4, 8];
  const errs = ns.map((n) => relativeError(gaussLegendre(Math.sin, 0, 40, n), exact));

  it('errors decrease at every doubling and stay above the rounding floor', () => {
    expect(errs[0]).toBeGreaterThan(errs[1]);
    expect(errs[1]).toBeGreaterThan(errs[2]);
    expect(errs[2]).toBeGreaterThan(1e-13);
  });

  it('the observed order log₂(e_n / e_{2n}) is at least 16 − 0.3 at every doubling', () => {
    for (let i = 0; i + 1 < errs.length; i++) {
      expect(Math.log2(errs[i] / errs[i + 1])).toBeGreaterThan(15.7);
    }
  });
});
