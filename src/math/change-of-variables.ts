/**
 * Pure mathematics for Lesson 9.6 (Change of Variables in Multiple Integrals):
 *
 * 1. 2D C¹ coordinate transformations g: (u, v) ↦ (x, y) with exact Jacobian matrices J_g,
 *    exact det J_g and |det J_g|, curvilinear patch boundaries and shoelace area, and
 *    linearized tangent parallelograms g(u₀, v₀) + J_g(u₀, v₀)([0, h]²).
 * 2. 3D spherical (r, φ, θ) and cylindrical (r, θ, z) coordinate maps, volume elements
 *    dV = r² sin φ dr dφ dθ and dV = r dr dθ dz, and exact/numeric volumes of classic solids.
 *
 * Spherical convention matches src/content/glossary/9-6.yaml:
 *   x = r sin φ cos θ,  y = r sin φ sin θ,  z = r cos φ,  φ ∈ [0, π] from the positive z-axis.
 */

export type MapId = 'polar' | 'linear' | 'reflect' | 'nonlinear';
export type CoordMode = 'spherical' | 'cylindrical';

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];
export type Mat2 = [[number, number], [number, number]];

export const TWO_PI = 2 * Math.PI;

export interface MapDef {
  id: MapId;
  /** Hebrew/math toggle label (no English words) */
  chip: string;
  /** Display formula in LTR math notation */
  formula: string;
  /** Exact Jacobian determinant formula */
  detFormula: string;
  uLabel: string;
  vLabel: string;
  uRange: [number, number];
  vRange: [number, number];
  xRange: [number, number];
  yRange: [number, number];
  defaultU0: number;
  defaultV0: number;
  defaultH: number;
  u0Bounds: [number, number];
  eval: (u: number, v: number) => Vec2;
  jacobian: (u: number, v: number) => Mat2;
  det: (u: number, v: number) => number;
  absDet: (u: number, v: number) => number;
  exactPatchArea?: (u0: number, v0: number, du: number, dv: number) => number;
}

export function det2(m: Mat2): number {
  return m[0][0] * m[1][1] - m[0][1] * m[1][0];
}

export const MAPS: Record<MapId, MapDef> = {
  polar: {
    id: 'polar',
    chip: 'קוטביות (r, θ)',
    formula: 'g(r, θ) = (r cos θ, r sin θ)',
    detFormula: 'det J_g = r',
    uLabel: 'r',
    vLabel: 'θ',
    uRange: [0, 2.2],
    vRange: [0, Math.PI / 2],
    xRange: [-0.15, 2.25],
    yRange: [-0.15, 2.25],
    defaultU0: 0.7,
    defaultV0: 0.35,
    defaultH: 0.5,
    u0Bounds: [0.3, 1.5],
    eval: (r, theta) => [r * Math.cos(theta), r * Math.sin(theta)],
    jacobian: (r, theta) => [
      [Math.cos(theta), -r * Math.sin(theta)],
      [Math.sin(theta), r * Math.cos(theta)],
    ],
    det: (r) => r,
    absDet: (r) => Math.abs(r),
    exactPatchArea: (r0, _t0, dr, dtheta) => 0.5 * ((r0 + dr) ** 2 - r0 ** 2) * dtheta,
  },
  linear: {
    id: 'linear',
    chip: 'לינארית (2u+v, u+2v)',
    formula: 'g(u, v) = (2u + v, u + 2v)',
    detFormula: 'det J_g = 3',
    uLabel: 'u',
    vLabel: 'v',
    uRange: [0, 1.5],
    vRange: [0, 1.5],
    xRange: [-0.2, 4.6],
    yRange: [-0.2, 4.6],
    defaultU0: 0.3,
    defaultV0: 0.3,
    defaultH: 0.45,
    u0Bounds: [0.1, 0.85],
    eval: (u, v) => [2 * u + v, u + 2 * v],
    jacobian: () => [
      [2, 1],
      [1, 2],
    ],
    det: () => 3,
    absDet: () => 3,
    exactPatchArea: (_u0, _v0, du, dv) => 3 * du * dv,
  },
  reflect: {
    id: 'reflect',
    chip: 'שיקוף (v, 2u)',
    formula: 'g(u, v) = (v, 2u)',
    detFormula: 'det J_g = −2',
    uLabel: 'u',
    vLabel: 'v',
    uRange: [0, 1.5],
    vRange: [0, 1.5],
    xRange: [-0.2, 3.1],
    yRange: [-0.2, 3.1],
    defaultU0: 0.4,
    defaultV0: 0.35,
    defaultH: 0.45,
    u0Bounds: [0.1, 0.85],
    eval: (u, v) => [v, 2 * u],
    jacobian: () => [
      [0, 1],
      [2, 0],
    ],
    det: () => -2,
    absDet: () => 2,
    exactPatchArea: (_u0, _v0, du, dv) => 2 * du * dv,
  },
  nonlinear: {
    id: 'nonlinear',
    chip: 'לא-לינארית (u²−v², 2uv)',
    formula: 'g(u, v) = (u² − v², 2uv)',
    detFormula: 'det J_g = 4(u² + v²)',
    uLabel: 'u',
    vLabel: 'v',
    uRange: [0.1, 1.55],
    vRange: [0.1, 1.55],
    xRange: [-2.2, 2.5],
    yRange: [-0.2, 4.5],
    defaultU0: 0.65,
    defaultV0: 0.45,
    defaultH: 0.4,
    u0Bounds: [0.3, 1.0],
    eval: (u, v) => [u * u - v * v, 2 * u * v],
    jacobian: (u, v) => [
      [2 * u, -2 * v],
      [2 * v, 2 * u],
    ],
    det: (u, v) => 4 * (u * u + v * v),
    absDet: (u, v) => 4 * (u * u + v * v),
    exactPatchArea: (u0, v0, du, dv) => {
      // Exact integral ∫_{u0}^{u0+du} ∫_{v0}^{v0+dv} 4(u² + v²) dv du
      const u1 = u0 + du;
      const v1 = v0 + dv;
      const intU2 = (u1 ** 3 - u0 ** 3) / 3;
      const intV2 = (v1 ** 3 - v0 ** 3) / 3;
      return 4 * (intU2 * dv + du * intV2);
    },
  },
};

/** Central finite-difference approximation to the Jacobian matrix J_g(u, v). */
export function finiteDiffJacobian(map: MapDef, u: number, v: number, eps = 1e-6): Mat2 {
  const [xUp, yUp] = map.eval(u + eps, v);
  const [xUm, yUm] = map.eval(u - eps, v);
  const [xVp, yVp] = map.eval(u, v + eps);
  const [xVm, yVm] = map.eval(u, v - eps);
  const inv = 1 / (2 * eps);
  return [
    [(xUp - xUm) * inv, (xVp - xVm) * inv],
    [(yUp - yUm) * inv, (yVp - yVm) * inv],
  ];
}

/**
 * Samples the boundary of g([u0, u0 + du] × [v0, v0 + dv]) counterclockwise in the (u, v) domain:
 * bottom edge (u0→u1, v0), right edge (u1, v0→v1), top edge (u1→u0, v1), left edge (u0, v1→v0).
 */
export function samplePatchBoundary(
  map: MapDef,
  u0: number,
  v0: number,
  du: number,
  dv: number,
  segsPerEdge = 32,
): Vec2[] {
  const n = Math.max(2, Math.round(segsPerEdge));
  const pts: Vec2[] = [];
  for (let i = 0; i < n; i++) pts.push(map.eval(u0 + (du * i) / n, v0));
  for (let i = 0; i < n; i++) pts.push(map.eval(u0 + du, v0 + (dv * i) / n));
  for (let i = 0; i < n; i++) pts.push(map.eval(u0 + du - (du * i) / n, v0 + dv));
  for (let i = 0; i < n; i++) pts.push(map.eval(u0, v0 + dv - (dv * i) / n));
  return pts;
}

/** Signed area of a simple polygon by the shoelace formula (negative if clockwise / orientation-reversed). */
export function signedPolygonArea(pts: readonly Vec2[]): number {
  let sum = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % n];
    sum += x0 * y1 - x1 * y0;
  }
  return 0.5 * sum;
}

/** Unsigned (non-negative) polygon area. */
export function polygonArea(pts: readonly Vec2[]): number {
  return Math.abs(signedPolygonArea(pts));
}

/**
 * Vertices of the linearized tangent parallelogram:
 *   g(u₀, v₀) + J_g(u₀, v₀) · ([0, du] × [0, dv]).
 */
export function linearizedParallelogram(
  map: MapDef,
  u0: number,
  v0: number,
  du: number,
  dv: number,
): [Vec2, Vec2, Vec2, Vec2] {
  const [x0, y0] = map.eval(u0, v0);
  const [[a, b], [c, d]] = map.jacobian(u0, v0);
  const e1x = a * du;
  const e1y = c * du;
  const e2x = b * dv;
  const e2y = d * dv;
  return [
    [x0, y0],
    [x0 + e1x, y0 + e1y],
    [x0 + e1x + e2x, y0 + e1y + e2y],
    [x0 + e2x, y0 + e2y],
  ];
}

export interface PatchMetrics {
  det: number;
  absDet: number;
  cellArea: number;
  linearArea: number;
  curvedArea: number;
  signedCurvedArea: number;
  exactCurvedArea: number;
  areaRatio: number;
  relErr: number;
}

/** Computes exact and numeric patch-area metrics for the square cell [u0, u0+h] × [v0, v0+h]. */
export function patchMetrics(mapId: MapId, u0: number, v0: number, h: number, segsPerEdge = 40): PatchMetrics {
  const map = MAPS[mapId];
  const det = map.det(u0, v0);
  const absDet = Math.abs(det);
  const cellArea = h * h;
  const linearArea = absDet * cellArea;
  const pts = samplePatchBoundary(map, u0, v0, h, h, segsPerEdge);
  const signedCurvedArea = signedPolygonArea(pts);
  const curvedArea = Math.abs(signedCurvedArea);
  const exactCurvedArea = map.exactPatchArea ? map.exactPatchArea(u0, v0, h, h) : curvedArea;
  const areaRatio = exactCurvedArea / cellArea;
  const relErr = absDet > 0 ? Math.abs(areaRatio - absDet) / absDet : 0;
  return {
    det,
    absDet,
    cellArea,
    linearArea,
    curvedArea,
    signedCurvedArea,
    exactCurvedArea,
    areaRatio,
    relErr,
  };
}

/* ------------------------------------------------ 3D Coordinate Systems */

/** Spherical (r, φ, θ) → Cartesian (x, y, z), with φ ∈ [0, π] measured from the positive z-axis. */
export function sphericalPoint(r: number, phi: number, theta: number): Vec3 {
  const s = Math.sin(phi);
  return [r * s * Math.cos(theta), r * s * Math.sin(theta), r * Math.cos(phi)];
}

/** Cylindrical (r, θ, z) → Cartesian (x, y, z). */
export function cylindricalPoint(r: number, theta: number, z: number): Vec3 {
  return [r * Math.cos(theta), r * Math.sin(theta), z];
}

/** |det J| for spherical coordinates: r² sin φ (non-negative for r ≥ 0, φ ∈ [0, π]). */
export function sphericalJacobian(r: number, phi: number): number {
  return r * r * Math.sin(phi);
}

/** |det J| for cylindrical coordinates: r (non-negative for r ≥ 0). */
export function cylindricalJacobian(r: number): number {
  return Math.abs(r);
}

export function sphericalEdgeLengths(r: number, phi: number, dr: number, dphi: number, dtheta: number) {
  const dArcPhi = r * dphi;
  const dArcTheta = r * Math.sin(phi) * dtheta;
  return {
    dr,
    dArcPhi,
    dArcTheta,
    latRadius: r * Math.sin(phi),
    jacobian: sphericalJacobian(r, phi),
    dV: dr * dArcPhi * dArcTheta,
  };
}

export function cylindricalEdgeLengths(r: number, dr: number, dtheta: number, dz: number) {
  const dArcTheta = r * dtheta;
  return {
    dr,
    dArcTheta,
    dz,
    jacobian: cylindricalJacobian(r),
    dV: dr * dArcTheta * dz,
  };
}

/* ------------------------------------------------ Exact Classic Volumes */

/** Volume of a ball of radius R: (4/3) π R³. */
export function ballVolume(R: number): number {
  return (4 / 3) * Math.PI * R ** 3;
}

/** Volume of a right circular cone of base radius R and height H: (1/3) π R² H. */
export function coneVolume(R: number, H: number): number {
  return (1 / 3) * Math.PI * R * R * H;
}

/** Volume of the paraboloid solid {(x, y, z) : x² + y² ≤ z ≤ H}: (1/2) π H². */
export function paraboloidVolume(H: number): number {
  return 0.5 * Math.PI * H * H;
}

/** Volume of the spherical cone cap ("ice-cream cone") r ≤ R, 0 ≤ φ ≤ α: (2/3) π R³ (1 − cos α). */
export function sphericalConeCapVolume(R: number, alpha: number): number {
  return (2 / 3) * Math.PI * R ** 3 * (1 - Math.cos(alpha));
}

/** Volume of the spherical shell rInner ≤ r ≤ rOuter: (4/3) π (rOuter³ − rInner³). */
export function sphericalShellVolume(rInner: number, rOuter: number): number {
  return (4 / 3) * Math.PI * (rOuter ** 3 - rInner ** 3);
}

/** Volume of the ellipsoid x²/a² + y²/b² + z²/c² ≤ 1: (4/3) π abc. */
export function ellipsoidVolume(a: number, b: number, c: number): number {
  return (4 / 3) * Math.PI * a * b * c;
}

/** Midpoint Riemann sum of ∫_0^{thetaMax} ∫_0^{phiMax} ∫_0^{rMax} r² sin φ dr dφ dθ. */
export function numericSphericalIntegral(
  rMax: number,
  phiMax: number,
  thetaMax: number,
  nr = 60,
  nphi = 60,
  ntheta = 60,
): number {
  const dr = rMax / nr;
  const dphi = phiMax / nphi;
  const dtheta = thetaMax / ntheta;
  let rSum = 0;
  for (let i = 0; i < nr; i++) {
    const r = (i + 0.5) * dr;
    rSum += r * r * dr;
  }
  let phiSum = 0;
  for (let j = 0; j < nphi; j++) {
    const phi = (j + 0.5) * dphi;
    phiSum += Math.sin(phi) * dphi;
  }
  return rSum * phiSum * ntheta * dtheta;
}

/** Midpoint Riemann sum for paraboloid x² + y² ≤ z ≤ H in cylindrical coordinates: 2π ∫_0^{√H} (H − r²) r dr. */
export function numericCylindricalParaboloidVolume(H: number, nr = 200): number {
  const rMax = Math.sqrt(H);
  const dr = rMax / nr;
  let sum = 0;
  for (let i = 0; i < nr; i++) {
    const r = (i + 0.5) * dr;
    sum += (H - r * r) * r * dr;
  }
  return TWO_PI * sum;
}

/** Midpoint Riemann sum for cone (H/R) r ≤ z ≤ H in cylindrical coordinates: 2π ∫_0^R (H − (H/R)r) r dr. */
export function numericCylindricalConeVolume(R: number, H: number, nr = 200): number {
  const dr = R / nr;
  let sum = 0;
  for (let i = 0; i < nr; i++) {
    const r = (i + 0.5) * dr;
    sum += (H - (H / R) * r) * r * dr;
  }
  return TWO_PI * sum;
}

/** Format a number with Unicode minus and trimmed trailing zeros. */
export function fmtNum(v: number, digits = 3): string {
  if (!Number.isFinite(v)) return '∞';
  const rounded = Math.abs(v) < 1e-9 ? 0 : Number(v.toFixed(digits));
  const str = String(rounded);
  return str.replace('-', '−');
}
