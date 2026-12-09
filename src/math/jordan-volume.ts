/**
 * Pure mathematics for Lesson 9.4 ("אינטגרציה על קבוצות ונפח").
 *
 * No DOM, no Preact, no Canvas — pure geometry and Darboux-sum computations for:
 * 1. Classifying subboxes S of an n×n uniform grid of Q = [0, 1]² relative to a set C ⊆ Q:
 *    - 'inside':   S° ⊆ C (contributes to the lower Darboux sum L(χ_C, P))
 *    - 'boundary': S° meets both C and C^c (contributes to U(χ_C, P) − L(χ_C, P))
 *    - 'outside':  S° ∩ C = ∅
 * 2. Exact inclusion-exclusion / additivity geometry for two Jordan-measurable rectangles C and D
 *    inside an adjustable enclosing box Q_s = [0, s]² (s ≥ 1), showing both box-size invariance of
 *    ∫_{Q_s} χ_C and v(C ∪ D) = v(C) + v(D) − v(C ∩ D).
 */

export type CellKind = 'inside' | 'boundary' | 'outside';

export type IndicatorPresetId = 'disc' | 'triangle' | 'lshape' | 'rationals';

export interface IndicatorPreset {
  id: IndicatorPresetId;
  /** Hebrew short label for toggle button */
  chip: string;
  /** Hebrew full description for readout */
  title: string;
  /** Mathematical set notation (LTR) */
  formula: string;
  /** Whether the set is Jordan-measurable (has volume/area) */
  hasVolume: boolean;
  /** Exact area v(C), or null if the set has no volume */
  exactVolume: number | null;
  /** Exact area label (LTR math string), or null if no volume */
  exactLabel: string | null;
}

export interface SubboxCell {
  i: number;
  j: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  kind: CellKind;
}

export interface GridEval {
  preset: IndicatorPresetId;
  n: number;
  cells: SubboxCell[];
  insideCount: number;
  boundaryCount: number;
  outsideCount: number;
  /** Lower Darboux sum L(χ_C, P_n) = insideCount / n² */
  lower: number;
  /** Upper Darboux sum U(χ_C, P_n) = (insideCount + boundaryCount) / n² */
  upper: number;
  /** Boundary subboxes area U(χ_C, P_n) − L(χ_C, P_n) = boundaryCount / n² */
  diff: number;
  exactVolume: number | null;
}

export interface Rect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export interface AdditivityEval {
  boxSize: number;
  boxVolume: number;
  dx: number;
  rectC: Rect;
  rectD: Rect;
  intersection: Rect | null;
  vC: number;
  vD: number;
  vInter: number;
  vUnion: number;
  /** ∫_{Q_s} χ_C (always equals vC, independent of boxSize s ≥ 1) */
  integralCInBox: number;
  /** ∫_{Q_s} χ_{C ∪ D} (always equals vUnion, independent of boxSize s ≥ 1) */
  integralUnionInBox: number;
  disjointVolume: boolean;
}

const EPS = 1e-12;

export const DISC_CX = 0.5;
export const DISC_CY = 0.5;
export const DISC_R = 0.4;

export const INDICATOR_PRESETS: Record<IndicatorPresetId, IndicatorPreset> = {
  disc: {
    id: 'disc',
    chip: 'עיגול',
    title: 'עיגול ברדיוס 0.4',
    formula: 'D = { (x − 0.5)² + (y − 0.5)² ≤ 0.16 }',
    hasVolume: true,
    exactVolume: Math.PI * DISC_R * DISC_R,
    exactLabel: '0.16π ≈ 0.503',
  },
  triangle: {
    id: 'triangle',
    chip: 'משולש',
    title: 'משולש מתחת לאלכסון',
    formula: 'T = { x ≥ 0, y ≥ 0, x + y ≤ 1 }',
    hasVolume: true,
    exactVolume: 0.5,
    exactLabel: '1/2 = 0.5',
  },
  lshape: {
    id: 'lshape',
    chip: 'צורת L',
    title: 'איחוד שני מלבנים (צורת L)',
    formula: 'L = [0, 1]² \\ (0.5, 1]²',
    hasVolume: true,
    exactVolume: 0.75,
    exactLabel: '3/4 = 0.75',
  },
  rationals: {
    id: 'rationals',
    chip: 'ℚ² ∩ [0,1]²',
    title: 'הנקודות הרציונליות בריבוע',
    formula: 'A = ℚ² ∩ [0, 1]²',
    hasVolume: false,
    exactVolume: null,
    exactLabel: null,
  },
};

/**
 * Classify a subbox S = [x0, x1] × [y0, y1] ⊆ [0, 1]² relative to a preset set C.
 *
 * Uses the open interior S° for geometric boundary contacts (so subboxes that merely share an edge
 * or a corner vertex with ∂C are not counted as straddling the boundary). For the triangle
 * T = {x ≥ 0, y ≥ 0, x + y ≤ 1} on the uniform n×n grid, this yields the exact closed formulas
 * L(χ_T, P_n) = (n − 1)/(2n) and U(χ_T, P_n) = (n + 1)/(2n).
 */
export function classifySubbox(
  preset: IndicatorPresetId,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
): CellKind {
  if (preset === 'rationals') {
    // Every subbox of positive area contains both rational and irrational points.
    return 'boundary';
  }

  if (preset === 'disc') {
    const r2 = DISC_R * DISC_R;
    // Closest point in [x0, x1] × [y0, y1] to (DISC_CX, DISC_CY)
    const minDx = x0 > DISC_CX ? x0 - DISC_CX : x1 < DISC_CX ? DISC_CX - x1 : 0;
    const minDy = y0 > DISC_CY ? y0 - DISC_CY : y1 < DISC_CY ? DISC_CY - y1 : 0;
    const dMin2 = minDx * minDx + minDy * minDy;
    // Farthest point in [x0, x1] × [y0, y1] from (DISC_CX, DISC_CY)
    const maxDx = Math.max(Math.abs(x0 - DISC_CX), Math.abs(x1 - DISC_CX));
    const maxDy = Math.max(Math.abs(y0 - DISC_CY), Math.abs(y1 - DISC_CY));
    const dMax2 = maxDx * maxDx + maxDy * maxDy;

    if (dMax2 <= r2 + EPS) return 'inside';
    if (dMin2 >= r2 - EPS) return 'outside';
    return 'boundary';
  }

  if (preset === 'triangle') {
    // Inside iff max_{S}(x + y) = x1 + y1 ≤ 1; outside iff min_{S}(x + y) = x0 + y0 ≥ 1.
    if (x1 + y1 <= 1 + EPS) return 'inside';
    if (x0 + y0 >= 1 - EPS) return 'outside';
    return 'boundary';
  }

  // preset === 'lshape': [0, 1]² \ (0.5, 1]²
  if (x1 <= 0.5 + EPS || y1 <= 0.5 + EPS) return 'inside';
  if (x0 >= 0.5 - EPS && y0 >= 0.5 - EPS) return 'outside';
  return 'boundary';
}

/** Evaluate the n×n uniform grid of [0, 1]² for a given preset. */
export function evaluateGrid(preset: IndicatorPresetId, nRaw: number): GridEval {
  const n = Math.max(1, Math.round(nRaw));
  const cells: SubboxCell[] = [];
  let insideCount = 0;
  let boundaryCount = 0;
  let outsideCount = 0;

  for (let i = 0; i < n; i++) {
    const x0 = i / n;
    const x1 = (i + 1) / n;
    for (let j = 0; j < n; j++) {
      const y0 = j / n;
      const y1 = (j + 1) / n;
      const kind = classifySubbox(preset, x0, x1, y0, y1);
      if (kind === 'inside') insideCount++;
      else if (kind === 'boundary') boundaryCount++;
      else outsideCount++;
      cells.push({ i, j, x0, x1, y0, y1, kind });
    }
  }

  const total = n * n;
  const lower = insideCount / total;
  const upper = (insideCount + boundaryCount) / total;
  const diff = boundaryCount / total;

  return {
    preset,
    n,
    cells,
    insideCount,
    boundaryCount,
    outsideCount,
    lower,
    upper,
    diff,
    exactVolume: INDICATOR_PRESETS[preset].exactVolume,
  };
}

/** Exact area of a closed rectangle. */
export function rectArea(r: Rect): number {
  return Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0);
}

/** Exact intersection of two rectangles, or null if their intersection has zero area (or is empty). */
export function rectIntersection(a: Rect, b: Rect): Rect | null {
  const x0 = Math.max(a.x0, b.x0);
  const x1 = Math.min(a.x1, b.x1);
  const y0 = Math.max(a.y0, b.y0);
  const y1 = Math.min(a.y1, b.y1);
  if (x1 - x0 <= EPS || y1 - y0 <= EPS) return null;
  return { x0, x1, y0, y1 };
}

/** Base fixed rectangle C ⊂ (0, 1)²: width 0.4, height 0.5, area 0.20. */
export const BASE_RECT_C: Rect = { x0: 0.1, x1: 0.5, y0: 0.2, y1: 0.7 };

/** Shifted rectangle D(dx) ⊂ (0, 1)² for dx ∈ [0, 0.45]: width 0.4, height 0.5, area 0.20. */
export function shiftedRectD(dx: number): Rect {
  const shift = Math.min(0.45, Math.max(0, dx));
  return { x0: 0.1 + shift, x1: 0.5 + shift, y0: 0.3, y1: 0.8 };
}

/**
 * Evaluate inclusion-exclusion and enclosing-box invariance for C and D(dx) inside Q_s = [0, s]².
 */
export function evaluateAdditivity(dxRaw: number, boxSizeRaw: number): AdditivityEval {
  const dx = Math.min(0.45, Math.max(0, dxRaw));
  const boxSize = Math.min(1.6, Math.max(1, boxSizeRaw));
  const rectC = BASE_RECT_C;
  const rectD = shiftedRectD(dx);
  const intersection = rectIntersection(rectC, rectD);

  const vC = rectArea(rectC);
  const vD = rectArea(rectD);
  const vInter = intersection ? rectArea(intersection) : 0;
  const vUnion = vC + vD - vInter;

  return {
    boxSize,
    boxVolume: boxSize * boxSize,
    dx,
    rectC,
    rectD,
    intersection,
    vC,
    vD,
    vInter,
    vUnion,
    integralCInBox: vC,
    integralUnionInBox: vUnion,
    disjointVolume: vInter <= EPS,
  };
}

/** Format a finite number cleanly without trailing zeros. */
export function fmtNum(x: number, digits = 3): string {
  const clean = Math.abs(x) < 1e-10 ? 0 : x;
  return Number(clean.toFixed(digits)).toString();
}
