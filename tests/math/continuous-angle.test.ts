import { describe, expect, it } from 'vitest';
import { relativeError } from '~/math/analysis';
import {
  LEASH_PRESETS,
  POLY_PRESETS,
  cAbs,
  continuousAngle,
  domRatio,
  evalPoly,
  evaluateLeashPreset,
  polyWinding,
  type Vec2,
} from '~/math/continuous-angle';

describe('continuous angle lift: exact identities', () => {
  it('unwraps (cos t, sin t) over [0, 4π] to θ(t) = t with Δθ = 4π and Ind = 2, while principal atan2 jumps', () => {
    const N = 400;
    const pts: Vec2[] = [];
    const ts: number[] = [];
    for (let i = 0; i <= N; i++) {
      const t = (4 * Math.PI * i) / N;
      ts.push(t);
      pts.push([Math.cos(t), Math.sin(t)]);
    }
    const res = continuousAngle(pts, [0, 0]);
    expect(res.hitsPoint).toBe(false);
    expect(relativeError(res.deltaTheta, 4 * Math.PI)).toBeLessThan(1e-12);
    expect(relativeError(res.windingFromAngle, 2)).toBeLessThan(1e-12);
    expect(res.theta[0]).toBe(0);
    for (let i = 1; i <= N; i++) {
      expect(relativeError(res.theta[i], ts[i])).toBeLessThan(1e-12);
    }
    // Principal atan2 returns 0 at both endpoints (0 − 0 = 0 ≠ 4π) and exhibits ~2π jumps;
    // exact 0: absolute bound at the rounding level of sin 4π
    expect(Math.abs(res.principal[N] - res.principal[0])).toBeLessThan(1e-12);
    let jumpCount = 0;
    for (let i = 1; i <= N; i++) {
      if (Math.abs(res.principal[i] - res.principal[i - 1]) > Math.PI) jumpCount++;
    }
    expect(jumpCount).toBe(2);
  });

  it('unwraps (cos t², sin t²) over [0, √(6π)] to θ(t) = t² with Δθ = 6π and Ind = 3', () => {
    const N = 600;
    const tMax = Math.sqrt(6 * Math.PI);
    const pts: Vec2[] = [];
    const ts: number[] = [];
    for (let i = 0; i <= N; i++) {
      const t = (tMax * i) / N;
      ts.push(t);
      pts.push([Math.cos(t * t), Math.sin(t * t)]);
    }
    const res = continuousAngle(pts, [0, 0]);
    expect(res.hitsPoint).toBe(false);
    expect(relativeError(res.deltaTheta, 6 * Math.PI)).toBeLessThan(1e-12);
    expect(relativeError(res.windingFromAngle, 3)).toBeLessThan(1e-12);
    expect(res.theta[0]).toBe(0);
    for (let i = 1; i <= N; i++) {
      expect(relativeError(res.theta[i], ts[i] * ts[i])).toBeLessThan(1e-12);
    }
  });
});

describe('dog-on-a-leash presets (Lemma 8.7.4)', () => {
  it('epicycle: maxLeashRatio = 0.5 < 1 and Ind(γ, 0) = Ind(σ, 0) = 1', () => {
    const ev = evaluateLeashPreset('epicycle', 600);
    expect(ev.leashSatisfied).toBe(true);
    expect(ev.maxLeashRatio).toBeLessThan(1);
    expect(relativeError(ev.maxLeashRatio, LEASH_PRESETS.epicycle.exactMaxLeashRatio)).toBeLessThan(1e-4);
    expect(ev.personWinding).toBe(1);
    expect(ev.dogWinding).toBe(1);
    expect(relativeError(ev.dogAngle.windingFromAngle, 1)).toBeLessThan(1e-10);
  });

  it('broken-leash: maxLeashRatio = 1.5 (< 2) yet Ind(γ, 0) = 1 ≠ 0 = Ind(σ, 0)', () => {
    const ev = evaluateLeashPreset('broken-leash', 600);
    expect(ev.leashSatisfied).toBe(false);
    expect(relativeError(ev.maxLeashRatio, 1.5)).toBeLessThan(1e-4);
    expect(ev.maxLeashRatio).toBeLessThan(2);
    expect(ev.personWinding).toBe(1);
    expect(ev.dogWinding).toBe(0);
    expect(ev.personWinding).not.toBe(ev.dogWinding);
  });

  it('double-circle: θ(t) = t over [0, 4π] gives Ind = 2 and maxLeashRatio = 0', () => {
    const ev = evaluateLeashPreset('double-circle', 480);
    expect(ev.maxLeashRatio).toBe(0);
    expect(ev.personWinding).toBe(2);
    expect(relativeError(ev.personAngle.deltaTheta, 4 * Math.PI)).toBeLessThan(1e-12);
  });
});

describe('FTA polynomial winding transitions (Theorem 8.7.6)', () => {
  it('q(z) = z³ − 2z: Ind = 1 for R = 0.5, 1; undefined at R = √2; Ind = 3 for R = 2, 2.5', () => {
    for (const r of POLY_PRESETS['z3-2z'].roots) {
      expect(cAbs(evalPoly(POLY_PRESETS['z3-2z'].coeffs, r))).toBeLessThan(1e-14);
    }
    expect(polyWinding('z3-2z', 0.5).winding).toBe(1);
    expect(polyWinding('z3-2z', 1).winding).toBe(1);
    // At R = √2, q(√2) = 0 so curve passes through origin
    const atRoot = polyWinding('z3-2z', Math.SQRT2);
    expect(atRoot.hitsOrigin).toBe(true);
    expect(atRoot.winding).toBeNull();
    // For R = 2: |−2z| / |z³| = 4 / 8 = 0.5 < 1 ⇒ Ind = 3
    const r2 = polyWinding('z3-2z', 2);
    expect(r2.winding).toBe(3);
    expect(relativeError(domRatio('z3-2z', 2), 0.5)).toBeLessThan(1e-12);
    expect(r2.domRatio).toBeLessThan(1);
  });

  it('q(z) = z² + 3z + 1: Ind jumps 0 → 1 → 2 across roots |(−3 ± √5)/2|', () => {
    for (const r of POLY_PRESETS['z2+3z+1'].roots) {
      expect(cAbs(evalPoly(POLY_PRESETS['z2+3z+1'].coeffs, r))).toBeLessThan(1e-14);
    }
    expect(polyWinding('z2+3z+1', 0).winding).toBe(0);
    expect(polyWinding('z2+3z+1', 0.2).winding).toBe(0);
    expect(polyWinding('z2+3z+1', 1).winding).toBe(1);
    expect(polyWinding('z2+3z+1', 5).winding).toBe(2);
    // On |z| = 5: max |3z + 1| / 25 = 16 / 25 = 0.64 < 1
    expect(relativeError(domRatio('z2+3z+1', 5), 16 / 25)).toBeLessThan(1e-6);
  });

  it('q(z) = z³ + z + 1: Ind jumps 0 → 1 → 3 across real root and complex conjugate pair', () => {
    for (const r of POLY_PRESETS['z3+z+1'].roots) {
      expect(cAbs(evalPoly(POLY_PRESETS['z3+z+1'].coeffs, r))).toBeLessThan(1e-13);
    }
    expect(polyWinding('z3+z+1', 0.3).winding).toBe(0);
    expect(polyWinding('z3+z+1', 0.95).winding).toBe(1);
    const r3 = polyWinding('z3+z+1', 3);
    expect(r3.winding).toBe(3);
    // On |z| = 3: max |z + 1| / 27 = 4 / 27 < 1
    expect(relativeError(domRatio('z3+z+1', 3), 4 / 27)).toBeLessThan(1e-6);
  });
});

describe('convergence: sampled leash ratio approaches the exact maximum at rate O(h²)', () => {
  // epicycle: ratio(t) = 0.5 / ‖γ(t)‖ has a smooth maximum 0.5 at t = π/2. samples = 18, 54, 162 put that
  // maximiser half a node from the grid each time (a count divisible by 4 would hit it and give 0 error).
  const exact = LEASH_PRESETS.epicycle.exactMaxLeashRatio;
  const ns = [18, 54, 162];
  const errs = ns.map((n) => exact - evaluateLeashPreset('epicycle', n).maxLeashRatio);

  it('the sampled maximum never exceeds the exact maximum (errors are positive)', () => {
    for (const e of errs) expect(e).toBeGreaterThan(0);
  });

  it('the observed order log₃(e_n / e_{3n}) is within 0.1 of 2', () => {
    for (let i = 0; i + 1 < ns.length; i++) {
      const order = Math.log(errs[i] / errs[i + 1]) / Math.log(3);
      expect(order).toBeGreaterThan(1.9);
      expect(order).toBeLessThan(2.1);
    }
  });
});
