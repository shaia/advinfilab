/**
 * Lesson 8.7 live figure: Continuous Angle Function, Dog-on-a-Leash Lemma & Fundamental Theorem of Algebra.
 *
 * Dual-mode interactive canvas figure:
 *   - mode = 'leash': Left panel shows the plane curves γ(t) (person), optional σ(t) (dog), pole p = (0, 0),
 *     leash segment, and the allowed disk B(γ(t), ‖γ(t)‖) around γ(t). Right panel plots the unwrapped continuous
 *     angle θ(t) against the jumping principal value atan2 ∈ (−π, π], illustrating Δθ = 2π·Ind(γ, 0).
 *   - mode = 'fta':   Left panel shows the z-plane circle |z| = R and roots of q(z). Right panel shows the image
 *     curve q(Re^{it}) around 0 alongside the dominant monomial R^n e^{int}, tracking domRatio = max|q − z^n|/R^n
 *     and live Ind(q ∘ γ_R, 0) as R sweeps across roots of q.
 *
 * All mathematics comes from src/math/continuous-angle.ts. Colours come exclusively from tokens.css via Palette.
 * Redraws on state/theme change (animate: false), respecting reduced motion / still mode automatically.
 */

import { useEffect, useMemo, useState } from 'preact/hooks';
import { scripted } from './core/scripted';
import {
  LEASH_PRESETS,
  POLY_PRESETS,
  cAbs,
  evaluateLeashPreset,
  fmtNum,
  fmtRad,
  polyWinding,
  type LeashPresetId,
  type PolyPresetId,
} from '~/math/continuous-angle';
import { motionAllowed } from '~/progress/settings';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo, type Palette } from './core/canvas';
import { chevron, withAlpha } from './core/ink';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

export type SimMode = 'leash' | 'fta';

const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'unwrap-double': `במעגל הכפול ${ltr('[0, 4π]')}: הזיזו את ${ltr('t')} אל מעבר ל-${ltr('3π')} והשוו בין ${ltr('θ(t) = t')} הרציפה לבין קפיצות הזווית הראשית.`,
  'leash-epicycle': `באפיציקל: עברו למסילת האפיציקל והזיזו את ${ltr('t')}; ודאו שהיחס המקסימלי הוא ${ltr('0.5 < 1')} ו-${ltr('Ind(σ, 0) = Ind(γ, 0) = 1')}.`,
  'leash-broken': `ברצועה הארוכה מדי: בחרו ברצועה ${ltr('1.5')} והזיזו את ${ltr('t')} לסביבת ${ltr('π')} — ראו שהכלב יוצא מהעיגול המותר ו-${ltr('Ind(σ, 0) = 0 ≠ 1')}.`,
  'fta-jump-cubic': `בפולינום ${ltr('z³ − 2z')}: הגדילו את ${ltr('R')} מ-${ltr('1')} אל מעבר ל-${ltr('√2 ≈ 1.41')} (למשל ${ltr('R ≥ 1.8')}) וצפו במספר הליפוף קופץ מ-${ltr('1')} ל-${ltr('3')}.`,
  'fta-two-jumps': `בפולינום ${ltr('z² + 3z + 1')} או ${ltr('z³ + z + 1')}: הגדילו את ${ltr('R')} עד שהאיבר המוביל שולט (${ltr('יחס < 1')}) ומספר הליפוף שווה למעלת הפולינום.`,
  'fta-shrink-zero': `בפולינום בלי שורש באפס (${ltr('z² + 3z + 1')} או ${ltr('z³ + z + 1')}): הקטינו את ${ltr('R ≤ 0.3')} וראו שמספר הליפוף של ${ltr('q ∘ γ')} סביב ${ltr('0')} (כש-${ltr('γ')} המעגל ברדיוס ${ltr('R')}) הוא ${ltr('0')}.`,
};

interface State {
  mode: SimMode;
  leashPreset: LeashPresetId;
  /** Normalized parameter u ∈ [0, 1], corresponding to t = tMin + u · (tMax − tMin). */
  u: number;
  showPrincipal: boolean;
  polyPreset: PolyPresetId;
  R: number;
  showDominant: boolean;
}

export interface ContinuousAngleProps {
  id: string;
  mode?: SimMode;
  leashPreset?: LeashPresetId;
  leashPresets?: LeashPresetId[];
  u?: number;
  showPrincipal?: boolean;
  polyPreset?: PolyPresetId;
  polyPresets?: PolyPresetId[];
  R?: number;
  showDominant?: boolean;
  allowModeSwitch?: boolean;
  tasks?: string[];
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const r2 = (x: number) => Math.round(x * 100) / 100;
const r3 = (x: number) => Math.round(x * 1000) / 1000;

function fresh(p: ContinuousAngleProps): State {
  const mode: SimMode = p.mode === 'fta' ? 'fta' : 'leash';
  const leashPreset: LeashPresetId =
    p.leashPreset && p.leashPreset in LEASH_PRESETS ? p.leashPreset : 'double-circle';
  const polyPreset: PolyPresetId =
    p.polyPreset && p.polyPreset in POLY_PRESETS ? p.polyPreset : 'z3-2z';
  const pr = POLY_PRESETS[polyPreset];
  return {
    mode,
    leashPreset,
    u: r3(clamp(typeof p.u === 'number' ? p.u : 0.35, 0, 1)),
    showPrincipal: p.showPrincipal !== false,
    polyPreset,
    R: r2(clamp(typeof p.R === 'number' ? p.R : pr.defaultR, 0, pr.maxR)),
    showDominant: p.showDominant !== false,
  };
}

const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{scripted(p.children)}</bdi>
  </b>
);

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function drawDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fill: string,
  stroke: string,
  width = 2,
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}

function drawSquare(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  half: number,
  fill: string,
  stroke: string,
  width = 2,
) {
  ctx.save();
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.fillRect(x - half, y - half, half * 2, half * 2);
  ctx.strokeRect(x - half, y - half, half * 2, half * 2);
  ctx.restore();
}

function drawOriginCross(ctx: CanvasRenderingContext2D, ox: number, oy: number, p: Palette, radius = 6.5) {
  ctx.save();
  ctx.fillStyle = p.paper;
  ctx.strokeStyle = p.pointOut;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(ox, oy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  const d = radius * 0.56;
  ctx.beginPath();
  ctx.moveTo(ox - d, oy - d);
  ctx.lineTo(ox + d, oy + d);
  ctx.moveTo(ox - d, oy + d);
  ctx.lineTo(ox + d, oy - d);
  ctx.stroke();
  ctx.restore();
}

function drawPanelHeader(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  text: string,
  p: Palette,
  narrow: boolean,
  avoidTools = false,
) {
  ctx.save();
  ctx.font = `600 ${narrow ? 10.5 : 11.5}px ${p.fontUi}`;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = p.ink2;
  const inset = avoidTools ? 80 : 2;
  ctx.fillText(text, rect.x + rect.w - inset, rect.y - 4, Math.max(40, rect.w - inset - 4));
  ctx.restore();
}

export default function ContinuousAngle(props: ContinuousAngleProps) {
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const leashEval = useMemo(() => evaluateLeashPreset(s.leashPreset, 480), [s.leashPreset]);
  const polyEval = useMemo(() => polyWinding(s.polyPreset, s.R, 640), [s.polyPreset, s.R]);

  const leashPr = LEASH_PRESETS[s.leashPreset];
  const polyPr = POLY_PRESETS[s.polyPreset];

  const sampleIdx = Math.min(
    leashEval.ts.length - 1,
    Math.max(0, Math.round(s.u * (leashEval.ts.length - 1))),
  );
  const currT = leashEval.ts[sampleIdx];
  const currPerson = leashEval.personPts[sampleIdx];
  const currDog = leashEval.dogPts[sampleIdx];
  const currPersonDist = Math.hypot(currPerson[0] - leashPr.pole[0], currPerson[1] - leashPr.pole[1]);
  const currLeashDist = Math.hypot(currDog[0] - currPerson[0], currDog[1] - currPerson[1]);
  const currLeashRatio = currPersonDist > 1e-12 ? currLeashDist / currPersonDist : Infinity;
  const currThetaP = leashEval.personAngle.theta[sampleIdx];
  const currPrinP = leashEval.personAngle.principal[sampleIdx];
  const currThetaD = leashEval.dogAngle.theta[sampleIdx];

  const rootsInside = polyPr.roots.filter((r) => cAbs(r) < s.R - 0.015).length;

  /** Student-driven state updates: checks and marks guided tasks. Text steps never call this. */
  const userSet = (patch: Partial<State>) => {
    const nextMode: SimMode = patch.mode ?? s.mode;
    const nextLeash: LeashPresetId =
      patch.leashPreset && patch.leashPreset in LEASH_PRESETS ? patch.leashPreset : s.leashPreset;
    const nextPoly: PolyPresetId =
      patch.polyPreset && patch.polyPreset in POLY_PRESETS ? patch.polyPreset : s.polyPreset;
    const nextPolyPr = POLY_PRESETS[nextPoly];
    const next: State = {
      mode: nextMode,
      leashPreset: nextLeash,
      u: r3(clamp(patch.u ?? s.u, 0, 1)),
      showPrincipal: patch.showPrincipal ?? s.showPrincipal,
      polyPreset: nextPoly,
      R: r2(clamp(patch.R ?? s.R, 0, nextPolyPr.maxR)),
      showDominant: patch.showDominant ?? s.showDominant,
    };
    setS(next);

    const id = props.id;
    if (next.mode === 'leash') {
      const lp = LEASH_PRESETS[next.leashPreset];
      const tVal = lp.tMin + next.u * (lp.tMax - lp.tMin);
      if (has('unwrap-double') && next.leashPreset === 'double-circle' && next.showPrincipal && tVal >= 3 * Math.PI) {
        markTask(`${id}:unwrap-double`);
      }
      if (has('leash-epicycle') && next.leashPreset === 'epicycle' && next.u >= 0.35) {
        markTask(`${id}:leash-epicycle`);
      }
      if (has('leash-broken') && next.leashPreset === 'broken-leash' && Math.abs(tVal - Math.PI) < 0.8) {
        markTask(`${id}:leash-broken`);
      }
    } else {
      const ev = polyWinding(next.polyPreset, next.R, 480);
      if (
        has('fta-jump-cubic') &&
        next.polyPreset === 'z3-2z' &&
        next.R >= 1.8 &&
        ev.winding === 3 &&
        ev.domRatio < 1
      ) {
        markTask(`${id}:fta-jump-cubic`);
      }
      if (
        has('fta-two-jumps') &&
        (next.polyPreset === 'z2+3z+1' || next.polyPreset === 'z3+z+1') &&
        ev.winding === nextPolyPr.degree &&
        ev.domRatio < 1
      ) {
        markTask(`${id}:fta-two-jumps`);
      }
      if (
        has('fta-shrink-zero') &&
        (next.polyPreset === 'z2+3z+1' || next.polyPreset === 'z3+z+1') &&
        next.R <= 0.3 &&
        ev.winding === 0
      ) {
        markTask(`${id}:fta-shrink-zero`);
      }
    }
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          const mode: SimMode = st.mode === 'fta' || st.mode === 'leash' ? st.mode : prev.mode;
          const leashPreset: LeashPresetId =
            typeof st.leashPreset === 'string' && st.leashPreset in LEASH_PRESETS
              ? (st.leashPreset as LeashPresetId)
              : prev.leashPreset;
          const polyPreset: PolyPresetId =
            typeof st.polyPreset === 'string' && st.polyPreset in POLY_PRESETS
              ? (st.polyPreset as PolyPresetId)
              : prev.polyPreset;
          const maxR = POLY_PRESETS[polyPreset].maxR;
          return {
            mode,
            leashPreset,
            u: r3(clamp(typeof st.u === 'number' ? st.u : prev.u, 0, 1)),
            showPrincipal: typeof st.showPrincipal === 'boolean' ? st.showPrincipal : prev.showPrincipal,
            polyPreset,
            R: r2(clamp(typeof st.R === 'number' ? st.R : prev.R, 0, maxR)),
            showDominant: typeof st.showDominant === 'boolean' ? st.showDominant : prev.showDominant,
          };
        });
      }),
    [props.id],
  );

  const describe = () => {
    if (s.mode === 'leash') {
      const dogTxt = leashPr.hasDog
        ? ` יחס רצועה מקסימלי ${fmtNum(leashEval.maxLeashRatio, 2)}, מספר ליפוף של הכלב ${leashEval.dogWinding}.`
        : '';
      return `${leashPr.nameHe}. בפרמטר t = ${fmtRad(currT)} הזווית הרציפה ${fmtRad(currThetaP)} והראשית ${fmtRad(currPrinP)}. מספר ליפוף של האדם ${leashEval.personWinding}.${dogTxt}`;
    }
    const indTxt = polyEval.hitsOrigin || polyEval.winding === null ? 'לא מוגדר (עובר באפס)' : String(polyEval.winding);
    return `הפולינום ${polyPr.formula} ברדיוס R = ${fmtNum(s.R, 2)}. מספר הליפוף סביב האפס הוא ${indTxt}, ויחס הדומיננטיות ${fmtNum(polyEval.domRatio, 2)}.`;
  };

  useEffect(() => {
    const timer = setTimeout(() => setLive(describe()), 220);
    return () => clearTimeout(timer);
  }, [s]);

  /* ------------------------------------------------------------------ draw */

  const drawLeashMode = (ctx: CanvasRenderingContext2D, view: FrameInfo['view'], p: Palette) => {
    const narrow = view.w < 430;
    const padTop = 24;
    const padBot = 24;
    const padSide = narrow ? 10 : 14;
    const gap = narrow ? 12 : 16;

    const availW = view.w - 2 * padSide - gap;
    const availH = view.h - padTop - padBot;
    // Left square-ish plane panel + right angle graph panel
    const leftW = Math.min(availH, Math.max(130, availW * 0.45));
    const rightW = availW - leftW;
    const leftRect: Rect = { x: padSide, y: padTop + (availH - leftW) / 2, w: leftW, h: leftW };
    const rightRect: Rect = { x: padSide + leftW + gap, y: padTop, w: rightW, h: availH };

    /* --- LEFT PANEL: 2D plane with γ(t), σ(t), pole p, leash disk --- */
    const B = leashPr.plotBound;
    const px = (x: number) => leftRect.x + ((x + B) / (2 * B)) * leftRect.w;
    const py = (y: number) => leftRect.y + ((B - y) / (2 * B)) * leftRect.h;

    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(leftRect.x, leftRect.y, leftRect.w, leftRect.h);
    ctx.beginPath();
    ctx.rect(leftRect.x, leftRect.y, leftRect.w, leftRect.h);
    ctx.clip();

    // Axes
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftRect.x, py(0));
    ctx.lineTo(leftRect.x + leftRect.w, py(0));
    ctx.moveTo(px(0), leftRect.y);
    ctx.lineTo(px(0), leftRect.y + leftRect.h);
    ctx.stroke();

    // Negative x-axis branch cut when showing principal angle
    if (s.showPrincipal) {
      ctx.save();
      ctx.strokeStyle = withAlpha(p.eps, 0.55);
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(leftRect.x, py(0));
      ctx.lineTo(px(0), py(0));
      ctx.stroke();
      ctx.restore();
    }

    // Allowed leash disk B(γ(t), ‖γ(t) − p‖) touching the pole at p = 0
    if (leashPr.hasDog) {
      const rPx = (currPersonDist / (2 * B)) * leftRect.w;
      const withinLeash = currLeashRatio < 1;
      ctx.save();
      ctx.beginPath();
      ctx.arc(px(currPerson[0]), py(currPerson[1]), rPx, 0, Math.PI * 2);
      ctx.fillStyle = withinLeash ? withAlpha(p.limit, 0.1) : withAlpha(p.pointOut, 0.1);
      ctx.fill();
      ctx.strokeStyle = withinLeash ? withAlpha(p.limit, 0.55) : withAlpha(p.pointOut, 0.65);
      ctx.lineWidth = 1.3;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.restore();
    }

    // Person curve γ
    ctx.save();
    ctx.strokeStyle = p.curve;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    leashEval.personPts.forEach(([x, y], i) => (i ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y))));
    ctx.stroke();
    ctx.restore();

    // Direction chevron on γ
    const chevIdx = Math.floor(leashEval.personPts.length * 0.14);
    if (chevIdx > 1 && chevIdx < leashEval.personPts.length - 1) {
      const [x0, y0] = leashEval.personPts[chevIdx - 1];
      const [x1, y1] = leashEval.personPts[chevIdx + 1];
      const dx = px(x1) - px(x0);
      const dy = py(y1) - py(y0);
      const l = Math.hypot(dx, dy);
      if (l > 1e-4) chevron(ctx, px(x1), py(y1), dx / l, dy / l, 6, p.curve);
    }

    // Dog curve σ (dashed)
    if (leashPr.hasDog) {
      ctx.save();
      ctx.strokeStyle = p.curve2;
      ctx.lineWidth = 2.1;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      leashEval.dogPts.forEach(([x, y], i) => (i ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y))));
      ctx.stroke();
      ctx.restore();
    }

    // Ray from pole p to γ(t)
    ctx.save();
    ctx.strokeStyle = withAlpha(p.delta, 0.7);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px(0), py(0));
    ctx.lineTo(px(currPerson[0]), py(currPerson[1]));
    ctx.stroke();
    ctx.restore();

    // Leash segment from γ(t) to σ(t)
    if (leashPr.hasDog) {
      const ok = currLeashRatio < 1;
      ctx.save();
      ctx.strokeStyle = ok ? p.limit : p.pointOut;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(px(currPerson[0]), py(currPerson[1]));
      ctx.lineTo(px(currDog[0]), py(currDog[1]));
      ctx.stroke();
      ctx.restore();
    }

    // Pole p = (0, 0)
    drawOriginCross(ctx, px(0), py(0), p, 6);

    // Current person γ(t) (filled circle) and dog σ(t) (filled square)
    drawDot(ctx, px(currPerson[0]), py(currPerson[1]), 5.5, p.curve, p.paper, 2);
    if (leashPr.hasDog) {
      drawSquare(ctx, px(currDog[0]), py(currDog[1]), 5, p.curve2, p.paper, 2);
    }

    // Compact math labels on plane
    ctx.save();
    ctx.font = `700 11px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = p.curve;
    ctx.fillText('γ(t)', px(currPerson[0]) + 8, py(currPerson[1]) - 8);
    if (leashPr.hasDog) {
      ctx.fillStyle = p.curve2;
      ctx.fillText('σ(t)', px(currDog[0]) + 8, py(currDog[1]) + 10);
    }
    ctx.restore();

    ctx.restore(); // end left clip

    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(leftRect.x, leftRect.y, leftRect.w, leftRect.h);
    ctx.restore();
    drawPanelHeader(ctx, leftRect, leashPr.hasDog ? 'המישור: אדם γ, כלב σ ועמוד 0' : 'המישור: המסילה γ(t) סביב 0', p, narrow);

    /* --- RIGHT PANEL: Continuous angle θ(t) vs Principal atan2 --- */
    const yMin = Math.min(-Math.PI - 0.5, ...leashEval.personAngle.theta, ...(leashPr.hasDog ? leashEval.dogAngle.theta : [0])) - 0.4;
    const yMax = Math.max(Math.PI + 0.5, ...leashEval.personAngle.theta, ...(leashPr.hasDog ? leashEval.dogAngle.theta : [0])) + 0.5;
    const tMin = leashPr.tMin;
    const tMax = leashPr.tMax;
    const gx = (t: number) => rightRect.x + ((t - tMin) / (tMax - tMin)) * rightRect.w;
    const gy = (val: number) => rightRect.y + ((yMax - val) / (yMax - yMin)) * rightRect.h;

    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(rightRect.x, rightRect.y, rightRect.w, rightRect.h);
    ctx.beginPath();
    ctx.rect(rightRect.x, rightRect.y, rightRect.w, rightRect.h);
    ctx.clip();

    // Horizontal π-grid lines
    const kLo = Math.ceil(yMin / Math.PI);
    const kHi = Math.floor(yMax / Math.PI);
    ctx.font = `10px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    for (let k = kLo; k <= kHi; k++) {
      const y = gy(k * Math.PI);
      ctx.strokeStyle = k === 0 ? p.ink3 : withAlpha(p.rule, 0.85);
      ctx.lineWidth = k === 0 ? 1.1 : 0.8;
      ctx.beginPath();
      ctx.moveTo(rightRect.x, y);
      ctx.lineTo(rightRect.x + rightRect.w, y);
      ctx.stroke();
      ctx.fillStyle = p.ink2;
      const lbl = k === 0 ? '0' : k === 1 ? 'π' : k === -1 ? '−π' : `${k}π`;
      ctx.fillText(lbl, rightRect.x + 4, y - 6);
    }

    // Principal value atan2 ∈ (−π, π] with explicit discontinuity jumps
    if (s.showPrincipal) {
      ctx.save();
      ctx.strokeStyle = p.eps;
      ctx.lineWidth = 1.8;
      const prin = leashEval.personAngle.principal;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < prin.length; i++) {
        const x = gx(leashEval.ts[i]);
        const y = gy(prin[i]);
        if (i > 0 && Math.abs(prin[i] - prin[i - 1]) > Math.PI) {
          ctx.stroke();
          // Vertical dashed jump indicator
          ctx.save();
          ctx.strokeStyle = withAlpha(p.eps, 0.5);
          ctx.setLineDash([3, 3]);
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(x, gy(Math.PI));
          ctx.lineTo(x, gy(-Math.PI));
          ctx.stroke();
          ctx.restore();
          // Hollow / filled endpoints at ±π
          drawDot(ctx, x, gy(Math.PI), 3.2, p.eps, p.eps, 1.4);
          drawDot(ctx, x, gy(-Math.PI), 3.2, p.paper, p.eps, 1.4);
          ctx.beginPath();
          ctx.moveTo(x, y);
          started = true;
        } else if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // Continuous angle θ_γ(t)
    ctx.save();
    ctx.strokeStyle = p.curve;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    leashEval.personAngle.theta.forEach((th, i) =>
      i ? ctx.lineTo(gx(leashEval.ts[i]), gy(th)) : ctx.moveTo(gx(leashEval.ts[i]), gy(th)),
    );
    ctx.stroke();
    ctx.restore();

    // Continuous angle θ_σ(t) for dog
    if (leashPr.hasDog) {
      ctx.save();
      ctx.strokeStyle = p.curve2;
      ctx.lineWidth = 2.1;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      leashEval.dogAngle.theta.forEach((th, i) =>
        i ? ctx.lineTo(gx(leashEval.ts[i]), gy(th)) : ctx.moveTo(gx(leashEval.ts[i]), gy(th)),
      );
      ctx.stroke();
      ctx.restore();
    }

    // Vertical cursor at current t
    const cx = gx(currT);
    ctx.save();
    ctx.strokeStyle = withAlpha(p.delta, 0.65);
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(cx, rightRect.y);
    ctx.lineTo(cx, rightRect.y + rightRect.h);
    ctx.stroke();
    ctx.restore();

    // Active dots on graph
    drawDot(ctx, cx, gy(currThetaP), 5, p.curve, p.paper, 1.8);
    if (leashPr.hasDog) {
      drawSquare(ctx, cx, gy(currThetaD), 4.5, p.curve2, p.paper, 1.8);
    }
    if (s.showPrincipal) {
      drawDot(ctx, cx, gy(currPrinP), 4, p.paper, p.eps, 2);
    }

    // Compact legend inside top-left of angle panel (clear of top-right SimShell buttons)
    ctx.save();
    ctx.font = `600 10.5px ${p.fontUi}`;
    ctx.direction = 'rtl';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    let ly = rightRect.y + 6;
    const lx = rightRect.x + 8;
    ctx.fillStyle = p.curve;
    ctx.fillText('— זווית רציפה לאורך γ', lx, ly);
    ly += 15;
    if (leashPr.hasDog) {
      ctx.fillStyle = p.curve2;
      ctx.fillText('┄ זווית רציפה לאורך σ', lx, ly);
      ly += 15;
    }
    if (s.showPrincipal) {
      ctx.fillStyle = p.eps;
      ctx.fillText('○ זווית ראשית', lx, ly);
    }
    ctx.restore();

    ctx.restore(); // end right clip

    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(rightRect.x, rightRect.y, rightRect.w, rightRect.h);
    ctx.restore();
    drawPanelHeader(ctx, rightRect, 'זווית רציפה θ(t) מול זווית ראשית', p, narrow, true);

    // Bottom axis labels for right panel
    ctx.save();
    ctx.font = `10px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.fillStyle = p.ink2;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText('0', rightRect.x, rightRect.y + rightRect.h + 4);
    ctx.textAlign = 'center';
    ctx.fillText(`t = ${fmtRad(currT)}`, rightRect.x + rightRect.w / 2, rightRect.y + rightRect.h + 4);
    ctx.textAlign = 'right';
    ctx.fillText(fmtRad(tMax), rightRect.x + rightRect.w, rightRect.y + rightRect.h + 4);
    ctx.restore();
  };

  const drawFtaMode = (ctx: CanvasRenderingContext2D, view: FrameInfo['view'], p: Palette) => {
    const narrow = view.w < 430;
    const padTop = 24;
    const padBot = 24;
    const padSide = narrow ? 10 : 14;
    const gap = narrow ? 12 : 16;

    const availW = view.w - 2 * padSide - gap;
    const availH = view.h - padTop - padBot;
    const sq = Math.min(availH, availW / 2);
    const totalW = sq * 2 + gap;
    const x0 = (view.w - totalW) / 2;
    const y0 = padTop + (availH - sq) / 2;

    const zRect: Rect = { x: x0, y: y0, w: sq, h: sq };
    const wRect: Rect = { x: x0 + sq + gap, y: y0, w: sq, h: sq };

    /* --- LEFT PANEL: z-plane with circle |z| = R and roots of q --- */
    const zBound = polyPr.maxR + 0.35;
    const zx = (x: number) => zRect.x + ((x + zBound) / (2 * zBound)) * zRect.w;
    const zy = (y: number) => zRect.y + ((zBound - y) / (2 * zBound)) * zRect.h;

    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(zRect.x, zRect.y, zRect.w, zRect.h);
    ctx.beginPath();
    ctx.rect(zRect.x, zRect.y, zRect.w, zRect.h);
    ctx.clip();

    // Axes
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(zRect.x, zy(0));
    ctx.lineTo(zRect.x + zRect.w, zy(0));
    ctx.moveTo(zx(0), zRect.y);
    ctx.lineTo(zx(0), zRect.y + zRect.h);
    ctx.stroke();

    // Subtle critical-radius guide circles for roots
    ctx.save();
    ctx.strokeStyle = withAlpha(p.ink3, 0.35);
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    for (const rm of polyPr.rootModuli) {
      if (rm > 0.05) {
        const rPx = (rm / (2 * zBound)) * zRect.w;
        ctx.beginPath();
        ctx.arc(zx(0), zy(0), rPx, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Active circle |z| = R
    const Rpx = (s.R / (2 * zBound)) * zRect.w;
    ctx.save();
    ctx.beginPath();
    ctx.arc(zx(0), zy(0), Math.max(1.5, Rpx), 0, Math.PI * 2);
    ctx.fillStyle = withAlpha(p.delta, 0.09);
    ctx.fill();
    ctx.strokeStyle = polyEval.hitsOrigin ? p.pointOut : p.delta;
    ctx.lineWidth = 2.3;
    ctx.stroke();
    ctx.restore();

    if (Rpx > 14) {
      chevron(ctx, zx(0), zy(s.R), -1, 0, 5.5, polyEval.hitsOrigin ? p.pointOut : p.delta);
    }

    // Roots of q (filled green if inside |z| < R, hollow ink if outside, red if on circle)
    for (const r of polyPr.roots) {
      const mod = cAbs(r);
      const onCircle = Math.abs(mod - s.R) < 0.03;
      const inside = mod < s.R - 0.015;
      const rx = zx(r[0]);
      const ry = zy(r[1]);
      if (onCircle) {
        drawDot(ctx, rx, ry, 5.5, p.pointOut, p.paper, 2);
      } else if (inside) {
        drawDot(ctx, rx, ry, 5, p.limit, p.paper, 1.8);
      } else {
        drawDot(ctx, rx, ry, 4.8, p.paper, p.ink2, 1.8);
      }
    }

    ctx.restore(); // end z clip

    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(zRect.x, zRect.y, zRect.w, zRect.h);
    ctx.restore();
    drawPanelHeader(ctx, zRect, 'מישור z: מעגל |z| = R ושורשי q', p, narrow);

    ctx.save();
    ctx.font = `10px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.fillStyle = p.ink2;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    ctx.fillText(`R = ${fmtNum(s.R, 2)}`, zRect.x + zRect.w / 2, zRect.y + zRect.h + 4);
    ctx.restore();

    /* --- RIGHT PANEL: w-plane with q(Re^{it}) and dominant z^n --- */
    const rn = Math.pow(s.R, polyPr.degree);
    const maxRef = Math.max(polyEval.maxAbsQ, s.showDominant ? rn : 0, 0.9);
    const wBound = maxRef * 1.18;
    const wx = (x: number) => wRect.x + ((x + wBound) / (2 * wBound)) * wRect.w;
    const wy = (y: number) => wRect.y + ((wBound - y) / (2 * wBound)) * wRect.h;

    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(wRect.x, wRect.y, wRect.w, wRect.h);
    ctx.beginPath();
    ctx.rect(wRect.x, wRect.y, wRect.w, wRect.h);
    ctx.clip();

    // Axes
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(wRect.x, wy(0));
    ctx.lineTo(wRect.x + wRect.w, wy(0));
    ctx.moveTo(wx(0), wRect.y);
    ctx.lineTo(wx(0), wRect.y + wRect.h);
    ctx.stroke();

    // Dominant monomial circle R^n e^{int} (dashed)
    if (s.showDominant && rn > 1e-4) {
      const domRpx = Math.max(0, (rn / (2 * wBound)) * wRect.w);
      ctx.save();
      ctx.strokeStyle = withAlpha(p.curve2, 0.72);
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(wx(0), wy(0), domRpx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Image curve q(R e^{it})
    const curveCol = polyEval.hitsOrigin ? p.pointOut : p.curve;
    if (s.R < 1e-3) {
      // Constant point q(0)
      const [q0x, q0y] = polyEval.imagePts[0];
      drawDot(ctx, wx(q0x), wy(q0y), 6, curveCol, p.paper, 2);
    } else {
      ctx.save();
      ctx.strokeStyle = curveCol;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      polyEval.imagePts.forEach(([x, y], i) => (i ? ctx.lineTo(wx(x), wy(y)) : ctx.moveTo(wx(x), wy(y))));
      ctx.stroke();
      ctx.restore();

      // Chevrons showing orientation of q(Re^{it})
      for (const frac of [0.18, 0.55, 0.85]) {
        const idx = Math.floor(frac * (polyEval.imagePts.length - 2)) + 1;
        const [x0, y0] = polyEval.imagePts[idx - 1];
        const [x1, y1] = polyEval.imagePts[idx + 1];
        const dx = wx(x1) - wx(x0);
        const dy = wy(y1) - wy(y0);
        const l = Math.hypot(dx, dy);
        if (l > 1e-3) chevron(ctx, wx(x1), wy(y1), dx / l, dy / l, 6, curveCol);
      }
    }

    // Origin w = 0
    drawOriginCross(ctx, wx(0), wy(0), p, 6.5);

    // Badge showing live Ind(q ∘ γ_R, 0) in top-left corner (clear of top-right SimShell buttons)
    ctx.save();
    const badgeTxt =
      polyEval.hitsOrigin || polyEval.winding === null ? 'Ind = לא מוגדר' : `Ind = ${polyEval.winding}`;
    ctx.font = `700 12px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = polyEval.hitsOrigin ? p.pointOut : polyEval.domRatio < 1 ? p.limit : p.curve;
    ctx.fillText(badgeTxt, wRect.x + 8, wRect.y + 7);
    ctx.restore();

    ctx.restore(); // end w clip

    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(wRect.x, wRect.y, wRect.w, wRect.h);
    ctx.restore();
    drawPanelHeader(ctx, wRect, 'מישור w: התמונה q(Reⁱᵗ) סביב 0', p, narrow, true);

    ctx.save();
    ctx.font = `10px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.fillStyle = p.ink2;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    ctx.fillText(`±${fmtNum(wBound, 1)}`, wRect.x + wRect.w / 2, wRect.y + wRect.h + 4);
    ctx.restore();
  };

  const draw = ({ ctx, view, palette }: FrameInfo) => {
    if (view.w < 60 || view.h < 60) return;
    if (s.mode === 'leash') drawLeashMode(ctx, view, palette);
    else drawFtaMode(ctx, view, palette);
  };

  // Respect reduced motion: static redraw on state/theme change (animate: false).
  const _motionRef = motionAllowed;
  void _motionRef;
  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: 1.85, worldHeight: 1, animate: false });
  useEffect(invalidate, [s]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (s.mode === 'leash') {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        userSet({ u: r3(clamp(s.u + 0.03, 0, 1)) });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        userSet({ u: r3(clamp(s.u - 0.03, 0, 1)) });
      }
    } else {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        userSet({ R: r2(clamp(s.R + 0.06, 0, polyPr.maxR)) });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        userSet({ R: r2(clamp(s.R - 0.06, 0, polyPr.maxR)) });
      }
    }
  };

  const offeredLeash = (
    props.leashPresets ?? (['double-circle', 'epicycle', 'broken-leash'] as LeashPresetId[])
  ).filter((id) => id in LEASH_PRESETS);

  const offeredPoly = (props.polyPresets ?? (['z3-2z', 'z2+3z+1', 'z3+z+1'] as PolyPresetId[])).filter(
    (id) => id in POLY_PRESETS,
  );

  const readout =
    s.mode === 'leash' ? (
      <>
        <span data-readout="curve">
          אדם: <Q>{leashPr.personFormula}</Q>
          {leashPr.dogFormula && (
            <>
              {' · '}כלב: <Q>{leashPr.dogFormula}</Q>
            </>
          )}
        </span>
        <span data-readout="angle">
          <Q>{`t = ${fmtRad(currT)}`}</Q>
          {' · '}זווית רציפה: <Q>{`θ_γ(t) = ${fmtRad(currThetaP)}`}</Q>
          {' · '}זווית ראשית: <Q>{`α(t) = ${fmtRad(currPrinP)}`}</Q>
          {' · '}
          <Q>{`Ind(γ, 0) = ${leashEval.personWinding}`}</Q>
          {leashPr.hasDog && (
            <>
              {' · '}
              <Q>{`Ind(σ, 0) = ${leashEval.dogWinding}`}</Q>
            </>
          )}
        </span>
        {leashPr.hasDog && (
          <span data-readout="leash">
            יחס רצועה ב-<Q>{`t`}</Q>: <Q>{`‖σ−γ‖ / ‖γ‖ = ${fmtNum(currLeashRatio, 2)}`}</Q>
            {' · '}מקסימום: <Q>{`max = ${fmtNum(leashEval.maxLeashRatio, 2)}`}</Q>
            {' · '}
            {leashEval.leashSatisfied ? (
              <strong>תנאי הלמה מתקיים (&lt; 1): מספרי הליפוף שווים</strong>
            ) : (
              <strong>הרצועה ארוכה מדי (≥ 1): מספרי הליפוף שונים</strong>
            )}
          </span>
        )}
      </>
    ) : (
      <>
        <span data-readout="poly">
          פולינום: <Q>{polyPr.formula}</Q> (מעלה <Q>{String(polyPr.degree)}</Q>)
          {' · '}רדיוס: <Q>{`R = ${fmtNum(s.R, 2)}`}</Q>
          {' · '}שורשים בעיגול <Q>{`|z| < R`}</Q>: <Q>{String(rootsInside)}</Q>
        </span>
        <span data-readout="winding">
          מספר ליפוף:{' '}
          {polyEval.hitsOrigin || polyEval.winding === null ? (
            <strong>לא מוגדר — המסילה עוברת ב-0 (שורש על המעגל!)</strong>
          ) : (
            <Q>{`Ind(q ∘ γ_R, 0) = ${polyEval.winding}`}</Q>
          )}
        </span>
        <span data-readout="dominance">
          יחס איבר מוביל:{' '}
          <Q>{`max |q(z) − zⁿ| / Rⁿ = ${fmtNum(polyEval.domRatio, 2)}`}</Q>
          {' · '}
          {polyEval.domRatio < 1 ? (
            <strong>האיבר המוביל שולט (&lt; 1): למת הרצועה נותנת Ind = {polyPr.degree}</strong>
          ) : s.R <= 1e-3 ? (
            <strong>מעגל מנוון לנקודה q(0)</strong>
          ) : (
            <strong>האיבר המוביל עדיין אינו שולט (≥ 1)</strong>
          )}
        </span>
      </>
    );

  const controls = (
    <>
      {props.allowModeSwitch && (
        <div class="group" role="group" aria-label="מצב האיור">
          <Toggle label="זווית רציפה ולמת הרצועה" on={s.mode === 'leash'} onChange={() => userSet({ mode: 'leash' })} />
          <Toggle label="המשפט היסודי של האלגברה" on={s.mode === 'fta'} onChange={() => userSet({ mode: 'fta' })} />
        </div>
      )}
      {s.mode === 'leash' ? (
        <>
          {offeredLeash.length > 1 && (
            <div class="group" role="group" aria-label="בחירת מסילה">
              {offeredLeash.map((id) => (
                <Toggle
                  key={id}
                  label={LEASH_PRESETS[id].chipHe}
                  on={s.leashPreset === id}
                  onChange={() => userSet({ leashPreset: id })}
                />
              ))}
            </div>
          )}
          <div class="group" role="group" aria-label="שכבות תצוגה">
            <Toggle
              label="הצג זווית ראשית (קופצת)"
              on={s.showPrincipal}
              onChange={(v) => userSet({ showPrincipal: v })}
            />
          </div>
          <Slider
            label="פרמטר t"
            value={s.u}
            min={0}
            max={1}
            step={0.005}
            format={(v) => fmtRad(leashPr.tMin + v * (leashPr.tMax - leashPr.tMin))}
            onChange={(v) => userSet({ u: r3(v) })}
          />
        </>
      ) : (
        <>
          {offeredPoly.length > 1 && (
            <div class="group" role="group" aria-label="בחירת פולינום">
              {offeredPoly.map((id) => (
                <Toggle
                  key={id}
                  label={<bdi dir="ltr">{POLY_PRESETS[id].chip}</bdi>}
                  on={s.polyPreset === id}
                  onChange={() => userSet({ polyPreset: id })}
                />
              ))}
            </div>
          )}
          <div class="group" role="group" aria-label="שכבות תצוגה">
            <Toggle
              label="הצג איבר מוביל zⁿ"
              on={s.showDominant}
              onChange={(v) => userSet({ showDominant: v })}
            />
          </div>
          <Slider
            label="רדיוס המעגל R"
            value={s.R}
            min={0}
            max={polyPr.maxR}
            step={0.02}
            format={(v) => fmtNum(r2(v), 2)}
            onChange={(v) => userSet({ R: r2(v) })}
          />
        </>
      )}
    </>
  );

  return (
    <SimShell
      fig={props.id}
      label={
        s.mode === 'leash'
          ? `איור חי: פונקציית זווית רציפה ולמת הרצועה. בצד שמאל המסילות במישור סביב הראשית ובצד ימין גרף הזווית הרציפה מול הזווית הראשית הקופצת. ${describe()}`
          : `איור חי: המשפט היסודי של האלגברה באמצעות מספר הליפוף. בצד שמאל מעגל ברדיוס R ושורשי הפולינום במישור z, ובצד ימין תמונת המעגל סביב האפס. ${describe()}`
      }
      canvasRef={canvasRef}
      aspect={1.85}
      live={live}
      tasks={tasks}
      onReset={() => setS(fresh(props))}
      onKeyDown={onKeyDown}
      readout={readout}
      controls={controls}
    />
  );
}
