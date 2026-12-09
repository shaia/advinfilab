/**
 * Lesson 8.8 live figure: Continuous Curve Approximation, C² Quintic Reparametrization,
 * Local-Potential Integrals, and the Uniform-Convergence Counterexample.
 *
 * Two modes (selectable via prop or toggle):
 *   - 'approx': Jagged continuous curve γ in U = ℝ² \ {0} ('jagged-loop' or 'spiral-open'),
 *     subdivision slider k ∈ [3, 48], Lebesgue covering balls B(γ(t_{j−1}), r_j) ⊆ U,
 *     inscribed polygon σ, and optional C² quintic Hermite speed profile showing σ'(t_j) = 0
 *     at every vertex, with live uniform error ‖γ − σ‖_∞, clearance to 0, and local-potential
 *     sum Σ (φ_j(γ(t_j)) − φ_j(γ(t_{j−1}))).
 *   - 'counterexample': Straight segment γ(t) = (t, 0) and oscillating paths
 *     σ_k(t) = (t, 0) + (1/k)(cos(k²t) − 1, sin(k²t)) on [0, 2π] for F(x, y) = (−y, x),
 *     with slider k ∈ [1, 12], showing ‖σ_k − γ‖_∞ = 2/k → 0, L(σ_k) → ∞, and
 *     ∫_{σ_k} (−y, x)·ds = 2π ≠ 0 = ∫_γ (−y, x)·ds.
 *
 * All mathematics comes from src/math/curve-approx.ts. All colours come from tokens.css (Palette).
 * Static redraw on state/theme change (respects reduced motion / still mode automatically).
 */

import { useEffect, useState } from 'preact/hooks';
import { scripted } from './core/scripted';
import {
  APPROX_PRESETS,
  continuousIntegralAngle,
  counterexampleArcLength,
  counterexampleIntegral,
  counterexampleUniformError,
  evalPolygonSpeed,
  fmtMaybeHalfPi,
  fmtNum,
  inscribedPolygon,
  marginToOrigin,
  maxUniformError,
  sampleCounterexample,
  sampleCurve,
  type ApproxPresetId,
} from '~/math/curve-approx';
import { motionAllowed } from '~/progress/settings';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo, type Palette } from './core/canvas';
import { arrow, chevron, withAlpha } from './core/ink';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

export type CurveApproxMode = 'approx' | 'counterexample';

/** n/k in lowest terms, as text: 2/2 → "1", 2/4 → "1/2", 2/3 → "2/3". */
function unitFrac(n: number, k: number): string {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const g = gcd(n, k);
  return k / g === 1 ? String(n / g) : `${n / g}/${k / g}`;
}

const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'refine-cover': `הגדילו את מספר החלוקות ${ltr('k')} עד שכל תת-קשת מוכלת בכדור לבג ב-${ltr('U')} והסכום המקומי מתייצב על ${ltr('2π')}.`,
  'show-c2-speed': `הפעילו את פרופיל המהירות ${ltr('C²')} וראו ש-${ltr("σ'(tⱼ) = 0")} בכל קודקוד של הקו השבור.`,
  'try-spiral': `עברו לספירלה הפתוחה על ${ltr('[0, 5π/2]')} ובדקו שהסכום המקומי שווה ל-${ltr('5π/2')}.`,
  'counterexample-k': `הגדילו את ${ltr('k ≥ 6')} וראו ש-${ltr('‖σₖ − γ‖∞ = 2/k')} קטן, האורך ${ltr('L(σₖ)')} מזנק, והאינטגרל נשאר ${ltr('2π')}.`,
};

interface State {
  mode: CurveApproxMode;
  preset: ApproxPresetId;
  k: number;
  ceK: number;
  showBalls: boolean;
  showC2Speed: boolean;
}

export interface CurveApproxProps {
  id: string;
  mode?: CurveApproxMode;
  allowModeSwitch?: boolean;
  preset?: ApproxPresetId;
  presets?: ApproxPresetId[];
  k?: number;
  ceK?: number;
  showBalls?: boolean;
  showC2Speed?: boolean;
  tasks?: string[];
}

const clampInt = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(x)));

function fresh(p: CurveApproxProps): State {
  const mode: CurveApproxMode = p.mode === 'counterexample' ? 'counterexample' : 'approx';
  const preset: ApproxPresetId = p.preset && p.preset in APPROX_PRESETS ? p.preset : 'jagged-loop';
  return {
    mode,
    preset,
    k: clampInt(typeof p.k === 'number' ? p.k : 6, 3, 48),
    ceK: clampInt(typeof p.ceK === 'number' ? p.ceK : 2, 1, 12),
    showBalls: p.showBalls !== false,
    showC2Speed: Boolean(p.showC2Speed),
  };
}

const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{scripted(p.children)}</bdi>
  </b>
);

function drawOriginHole(ctx: CanvasRenderingContext2D, ox: number, oy: number, p: Palette) {
  ctx.save();
  ctx.fillStyle = p.paper;
  ctx.strokeStyle = p.pointOut;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(ox, oy, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(ox - 4, oy - 4);
  ctx.lineTo(ox + 4, oy + 4);
  ctx.moveTo(ox - 4, oy + 4);
  ctx.lineTo(ox + 4, oy - 4);
  ctx.stroke();
  ctx.restore();
}

function drawDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fill: string,
  stroke: string,
  width = 1.8,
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

export default function CurveApprox(props: CurveApproxProps) {
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const curve = APPROX_PRESETS[s.preset];
  const approxEval = continuousIntegralAngle(curve, s.k);
  const unifErrLin = maxUniformError(curve, s.k, false);
  const unifErrC2 = maxUniformError(curve, s.k, true);
  const gammaMargin = marginToOrigin(curve, 1200);

  const ceUnif = counterexampleUniformError(s.ceK);
  const ceIntegral = counterexampleIntegral(s.ceK);
  const ceLength = counterexampleArcLength(s.ceK);

  /** Student-driven state updates: checks and marks guided tasks. Text steps never call this. */
  const userSet = (patch: Partial<State>) => {
    const next: State = {
      mode: patch.mode ?? s.mode,
      preset: patch.preset && patch.preset in APPROX_PRESETS ? patch.preset : s.preset,
      k: clampInt(patch.k ?? s.k, 3, 48),
      ceK: clampInt(patch.ceK ?? s.ceK, 1, 12),
      showBalls: patch.showBalls ?? s.showBalls,
      showC2Speed: patch.showC2Speed ?? s.showC2Speed,
    };
    setS(next);
    const id = props.id;
    const nextCurve = APPROX_PRESETS[next.preset];
    if (next.mode === 'approx') {
      const nextEval = continuousIntegralAngle(nextCurve, next.k);
      if (has('refine-cover') && nextEval.valid && next.k >= 12) {
        markTask(`${id}:refine-cover`);
      }
      if (has('show-c2-speed') && next.showC2Speed) {
        markTask(`${id}:show-c2-speed`);
      }
      if (has('try-spiral') && next.preset === 'spiral-open' && nextEval.valid) {
        markTask(`${id}:try-spiral`);
      }
    } else if (next.mode === 'counterexample') {
      if (has('counterexample-k') && next.ceK >= 6) {
        markTask(`${id}:counterexample-k`);
      }
    }
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => ({
          mode:
            st.mode === 'approx' || st.mode === 'counterexample'
              ? (st.mode as CurveApproxMode)
              : prev.mode,
          preset:
            typeof st.preset === 'string' && st.preset in APPROX_PRESETS
              ? (st.preset as ApproxPresetId)
              : prev.preset,
          k: typeof st.k === 'number' ? clampInt(st.k, 3, 48) : prev.k,
          ceK: typeof st.ceK === 'number' ? clampInt(st.ceK, 1, 12) : prev.ceK,
          showBalls: typeof st.showBalls === 'boolean' ? st.showBalls : prev.showBalls,
          showC2Speed: typeof st.showC2Speed === 'boolean' ? st.showC2Speed : prev.showC2Speed,
        }));
      }),
    [props.id],
  );

  const describe = () => {
    if (s.mode === 'counterexample') {
      return `דוגמת נגד לשדה (−y, x) עם k=${s.ceK}: המרחק במידה שווה הוא ${fmtNum(ceUnif, 3)}, אורך המסילה ${fmtNum(ceLength, 2)}, והאינטגרל הקווי ${fmtMaybeHalfPi(ceIntegral)}.`;
    }
    const status = approxEval.valid
      ? `כל הכדורים מכילים את הקשתות, והסכום המקומי הוא ${fmtMaybeHalfPi(approxEval.sum)}`
      : `החלוקה גסה מדי (${approxEval.failedCount} קטעים יוצאים מהכדור הבטוח)`;
    return `${curve.nameHe}, חלוקה ל-${s.k} קטעים. שגיאה במידה שווה ${fmtNum(s.showC2Speed ? unifErrC2 : unifErrLin, 3)}, מרווח מהראשית ${fmtNum(approxEval.chordClearance, 3)}. ${status}.`;
  };

  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 220);
    return () => clearTimeout(t);
  }, [s]);

  const drawApprox = (ctx: CanvasRenderingContext2D, view: FrameInfo['view'], p: Palette) => {
    const narrow = view.w < 430;
    const padTop = 26;
    const padBot = 22;
    const padSide = narrow ? 10 : 16;
    const split = s.showC2Speed;

    // Layout: either full centred square, or left plane + right speed plot
    const gap = narrow ? 10 : 14;
    let planeRect: { x: number; y: number; w: number; h: number };
    let speedRect: { x: number; y: number; w: number; h: number } | null = null;

    if (split && !narrow) {
      const availW = view.w - 2 * padSide - gap;
      const availH = view.h - padTop - padBot;
      const sq = Math.min(availH, availW * 0.54);
      const speedW = Math.max(120, availW - sq);
      const totalW = sq + gap + speedW;
      const startX = (view.w - totalW) / 2;
      planeRect = { x: startX, y: padTop + (availH - sq) / 2, w: sq, h: sq };
      speedRect = { x: startX + sq + gap, y: planeRect.y, w: speedW, h: sq };
    } else if (split && narrow) {
      const availW = view.w - 2 * padSide;
      const availH = view.h - padTop - padBot - gap;
      const topH = availH * 0.66;
      const botH = availH - topH;
      const sq = Math.min(availW, topH);
      planeRect = { x: (view.w - sq) / 2, y: padTop + (topH - sq) / 2, w: sq, h: sq };
      speedRect = { x: padSide, y: padTop + topH + gap, w: availW, h: botH };
    } else {
      const availW = view.w - 2 * padSide;
      const availH = view.h - padTop - padBot;
      const sq = Math.min(availW, availH);
      planeRect = { x: (view.w - sq) / 2, y: padTop + (availH - sq) / 2, w: sq, h: sq };
    }

    const lim = 2.45;
    const scale = planeRect.w / (2 * lim);
    const px = (x: number) => planeRect.x + (x + lim) * scale;
    const py = (y: number) => planeRect.y + (lim - y) * scale;

    // Plane panel background & clip
    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(planeRect.x, planeRect.y, planeRect.w, planeRect.h);
    ctx.beginPath();
    ctx.rect(planeRect.x, planeRect.y, planeRect.w, planeRect.h);
    ctx.clip();

    // Axes
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(planeRect.x, py(0));
    ctx.lineTo(planeRect.x + planeRect.w, py(0));
    ctx.moveTo(px(0), planeRect.y);
    ctx.lineTo(px(0), planeRect.y + planeRect.h);
    ctx.stroke();

    // Lebesgue covering balls B_j ⊆ U = ℝ² \ {0}
    if (s.showBalls) {
      for (const b of approxEval.balls) {
        const cx = px(b.center[0]);
        const cy = py(b.center[1]);
        const rPx = Math.max(0, b.drawRadius * scale);
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
        if (b.contained) {
          ctx.fillStyle = withAlpha(p.delta, 0.085);
          ctx.strokeStyle = withAlpha(p.delta, 0.45);
          ctx.lineWidth = 1.1;
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle = withAlpha(p.eps, 0.11);
          ctx.strokeStyle = withAlpha(p.pointOut, 0.72);
          ctx.lineWidth = 1.3;
          ctx.setLineDash([4, 3]);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Original jagged continuous curve γ
    const rawPts = sampleCurve(curve, 720);
    ctx.save();
    ctx.strokeStyle = withAlpha(p.curve, 0.85);
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    rawPts.forEach(([x, y], i) => (i ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y))));
    ctx.stroke();
    ctx.restore();

    // Inscribed polygon σ (and C² reparametrized image — identical geometry!)
    const verts = inscribedPolygon(curve, s.k);
    ctx.save();
    ctx.strokeStyle = approxEval.valid ? p.curve2 : p.eps;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    verts.forEach(([x, y], i) => (i ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y))));
    ctx.stroke();
    ctx.restore();

    // Direction chevrons on a few edges
    const stride = Math.max(1, Math.floor(s.k / 4));
    for (let j = 0; j < s.k; j += stride) {
      const p0 = verts[j];
      const p1 = verts[j + 1];
      const dx = p1[0] - p0[0];
      const dy = p1[1] - p0[1];
      const len = Math.hypot(dx, dy);
      if (len > 0.08) {
        chevron(
          ctx,
          px(0.5 * (p0[0] + p1[0])),
          py(0.5 * (p0[1] + p1[1])),
          dx / len,
          -dy / len,
          5.5,
          approxEval.valid ? p.curve2 : p.eps,
        );
      }
    }

    // Polygon vertices P_j: hollow rings in C² mode (marking zero velocity σ'(t_j)=0!), filled dots otherwise
    const dotR = s.k > 28 ? 2.5 : 3.6;
    for (let j = 0; j < verts.length; j++) {
      const [vx, vy] = verts[j];
      const ballOk = j < approxEval.balls.length ? approxEval.balls[j].contained : true;
      if (s.showC2Speed) {
        drawDot(ctx, px(vx), py(vy), dotR + 0.6, p.paper, ballOk ? p.curve2 : p.pointOut, 1.8);
      } else {
        drawDot(ctx, px(vx), py(vy), dotR, ballOk ? p.curve2 : p.pointOut, p.paper, 1.3);
      }
    }

    // Start / end markers for open spiral
    if (!curve.closed) {
      const [sx0, sy0] = verts[0];
      const [ex0, ey0] = verts[verts.length - 1];
      drawDot(ctx, px(sx0), py(sy0), 5.2, p.ink, p.paper, 1.8);
      ctx.save();
      ctx.fillStyle = p.limit;
      ctx.strokeStyle = p.paper;
      ctx.lineWidth = 1.8;
      ctx.fillRect(px(ex0) - 4.8, py(ey0) - 4.8, 9.6, 9.6);
      ctx.strokeRect(px(ex0) - 4.8, py(ey0) - 4.8, 9.6, 9.6);
      ctx.restore();
    }

    // Origin puncture (0, 0) ∉ U
    drawOriginHole(ctx, px(0), py(0), p);

    ctx.restore(); // end clip

    // Plane border
    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(planeRect.x, planeRect.y, planeRect.w, planeRect.h);
    ctx.restore();

    // Plane header (Hebrew only)
    ctx.save();
    ctx.font = `600 ${narrow ? 10.5 : 11.5}px ${p.fontUi}`;
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = p.ink2;
    const header = s.showBalls
      ? `קירוב ב-${s.k} צלעות וכדורי לבג ב-ℝ² \\ {0}`
      : `מסילה γ וקו שבור σ (${s.k} צלעות)`;
    ctx.fillText(header, planeRect.x + planeRect.w - 2, planeRect.y - 5, planeRect.w - 4);
    ctx.restore();

    // Optional C² quintic speed profile panel: ‖σ'(t)‖₂ vs t
    if (speedRect) {
      const sr = speedRect;
      ctx.save();
      ctx.fillStyle = withAlpha(p.paper2, 0.35);
      ctx.fillRect(sr.x, sr.y, sr.w, sr.h);
      ctx.strokeStyle = p.rule;
      ctx.lineWidth = 1;
      ctx.strokeRect(sr.x, sr.y, sr.w, sr.h);

      const mL = 26;
      const mR = 8;
      const mT = 14;
      const mB = 20;
      const gx = sr.x + mL;
      const gy = sr.y + mT;
      const gw = Math.max(20, sr.w - mL - mR);
      const gh = Math.max(20, sr.h - mT - mB);

      // Compute speed samples for both linear and C² quintic
      const samples = 240;
      const linSpeeds: number[] = [];
      const c2Speeds: number[] = [];
      let maxSpd = 0.5;
      for (let i = 0; i <= samples; i++) {
        const t = curve.a + (i * (curve.b - curve.a)) / samples;
        const sl = evalPolygonSpeed(curve, s.k, t, false);
        const sc = evalPolygonSpeed(curve, s.k, t, true);
        linSpeeds.push(sl);
        c2Speeds.push(sc);
        if (sl > maxSpd) maxSpd = sl;
        if (sc > maxSpd) maxSpd = sc;
      }
      maxSpd *= 1.12;

      const sx = (u: number) => gx + u * gw;
      const sy = (v: number) => gy + gh - (v / maxSpd) * gh;

      // Axes
      ctx.strokeStyle = p.rule;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx, gy + gh);
      ctx.lineTo(gx + gw, gy + gh);
      ctx.stroke();

      // Linear piecewise-constant speed (faint dashed)
      ctx.save();
      ctx.strokeStyle = withAlpha(p.ink3, 0.55);
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      for (let i = 0; i <= samples; i++) {
        const x = sx(i / samples);
        const y = sy(linSpeeds[i]);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();

      // C² quintic Hermite speed (smooth arch returning to 0 at every vertex t_j!)
      ctx.save();
      ctx.strokeStyle = p.limit;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      for (let i = 0; i <= samples; i++) {
        const x = sx(i / samples);
        const y = sy(c2Speeds[i]);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();

      // Hollow zero-velocity dots at vertices t_j (only when k ≤ 24 so they stay legible)
      if (s.k <= 24) {
        for (let j = 0; j <= s.k; j++) {
          drawDot(ctx, sx(j / s.k), sy(0), 2.8, p.paper, p.limit, 1.6);
        }
      }

      // Panel title & axis captions
      ctx.font = `600 ${narrow ? 10 : 11}px ${p.fontUi}`;
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = p.ink2;
      ctx.fillText('מהירות ‖σ′(t)‖₂ עם λ(u) ב-C²', sr.x + sr.w - 2, sr.y - 5, sr.w - 4);

      ctx.font = `10px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.fillStyle = p.ink2;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText('0', gx - 4, sy(0));
      ctx.fillText(fmtNum(maxSpd, 1), gx - 4, gy + 4);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('t (קודקודים: σ′ = 0)', gx + gw / 2, gy + gh + 4);
      ctx.restore();
    }
  };

  const drawCounterexample = (ctx: CanvasRenderingContext2D, view: FrameInfo['view'], p: Palette) => {
    const narrow = view.w < 430;
    const padTop = 28;
    const padBot = 24;
    const padSide = narrow ? 12 : 20;
    const rect = {
      x: padSide,
      y: padTop,
      w: view.w - 2 * padSide,
      h: view.h - padTop - padBot,
    };

    const xmin = -0.55;
    const xmax = 2 * Math.PI + 0.55;
    const ymin = -1.35;
    const ymax = 1.35;
    const px = (x: number) => rect.x + ((x - xmin) / (xmax - xmin)) * rect.w;
    const py = (y: number) => rect.y + ((ymax - y) / (ymax - ymin)) * rect.h;

    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.beginPath();
    ctx.rect(rect.x, rect.y, rect.w, rect.h);
    ctx.clip();

    // Subtle rotational field quiver F(x, y) = (−y, x)
    const nx = narrow ? 9 : 12;
    const ny = 5;
    const maxLen = Math.min(rect.w / nx, rect.h / ny) * 0.48;
    for (let i = 0; i < nx; i++) {
      const gx = xmin + ((xmax - xmin) * (i + 0.5)) / nx;
      for (let j = 0; j < ny; j++) {
        const gy = ymin + ((ymax - ymin) * (j + 0.5)) / ny;
        const fx = -gy;
        const fy = gx;
        const mag = Math.hypot(fx, fy);
        if (mag < 1e-4) continue;
        const L = maxLen * (0.3 + 0.7 * Math.tanh(mag * 0.3));
        const sx0 = px(gx);
        const sy0 = py(gy);
        arrow(ctx, sx0, sy0, sx0 + (fx / mag) * L, sy0 - (fy / mag) * L, {
          color: withAlpha(p.ink2, 0.28),
          width: 1.15,
          head: 4.8,
        });
      }
    }

    // Axes
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rect.x, py(0));
    ctx.lineTo(rect.x + rect.w, py(0));
    ctx.moveTo(px(0), rect.y);
    ctx.lineTo(px(0), rect.y + rect.h);
    ctx.stroke();

    // Vertical envelope band |y| ≤ 1/k (and overall ‖σ_k − γ‖_∞ = 2/k)
    const amp = 1 / s.ceK;
    ctx.save();
    ctx.fillStyle = withAlpha(p.eps, 0.14);
    ctx.fillRect(px(0), py(amp), px(2 * Math.PI) - px(0), py(-amp) - py(amp));
    ctx.strokeStyle = withAlpha(p.eps, 0.7);
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(px(0), py(amp));
    ctx.lineTo(px(2 * Math.PI), py(amp));
    ctx.moveTo(px(0), py(-amp));
    ctx.lineTo(px(2 * Math.PI), py(-amp));
    ctx.stroke();
    ctx.restore();

    // Limit segment γ(t) = (t, 0) in --limit (green)
    ctx.save();
    ctx.strokeStyle = p.limit;
    ctx.lineWidth = 2.6;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    ctx.moveTo(px(0), py(0));
    ctx.lineTo(px(2 * Math.PI), py(0));
    ctx.stroke();
    ctx.restore();

    // Oscillating curve σ_k(t) = (t, 0) + (1/k)(cos(k²t) − 1, sin(k²t))
    const pts = sampleCounterexample(s.ceK);
    ctx.save();
    ctx.strokeStyle = p.curve;
    ctx.lineWidth = s.ceK >= 8 ? 1.45 : 2.1;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y))));
    ctx.stroke();
    ctx.restore();

    // Shared endpoints (0, 0) and (2π, 0)
    drawDot(ctx, px(0), py(0), 5, p.ink, p.paper, 1.8);
    ctx.save();
    ctx.fillStyle = p.limit;
    ctx.strokeStyle = p.paper;
    ctx.lineWidth = 1.8;
    ctx.fillRect(px(2 * Math.PI) - 5, py(0) - 5, 10, 10);
    ctx.strokeRect(px(2 * Math.PI) - 5, py(0) - 5, 10, 10);
    ctx.restore();

    // Labels for γ and σ_k
    ctx.save();
    ctx.font = `700 11.5px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = p.eps;
    ctx.fillText(`|y| ≤ ${unitFrac(1, s.ceK)}  (‖σₖ − γ‖∞ = ${unitFrac(2, s.ceK)})`, px(0.15), py(amp) - 4);
    ctx.fillStyle = p.limit;
    ctx.textBaseline = 'top';
    ctx.fillText('γ(t) = (t, 0)', px(Math.PI - 0.5), py(-amp) + 6);
    ctx.restore();

    ctx.restore(); // end clip

    // Frame border
    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    ctx.restore();

    // Header (Hebrew only, clear of top-right SimShell buttons)
    ctx.save();
    ctx.font = `600 ${narrow ? 10.5 : 11.5}px ${p.fontUi}`;
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = p.ink2;
    const hdrInset = 82;
    ctx.fillText(
      `דוגמת נגד בשדה F = (−y, x): σₖ → γ במידה שווה, אך האינטגרל נשאר 2π`,
      rect.x + rect.w - hdrInset,
      rect.y - 5,
      Math.max(60, rect.w - hdrInset - 4),
    );
    ctx.restore();

    // Bottom ticks
    ctx.save();
    ctx.font = `10px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.fillStyle = p.ink2;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    ctx.fillText('0', px(0), rect.y + rect.h + 4);
    ctx.fillText('π', px(Math.PI), rect.y + rect.h + 4);
    ctx.fillText('2π', px(2 * Math.PI), rect.y + rect.h + 4);
    ctx.restore();
  };

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    if (view.w < 60 || view.h < 60) return;
    if (s.mode === 'counterexample') drawCounterexample(ctx, view, p);
    else drawApprox(ctx, view, p);
  };

  const _reducedCheck = motionAllowed;
  void _reducedCheck;
  const aspect = s.mode === 'counterexample' ? 1.72 : 1.48;
  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: aspect, worldHeight: 1, animate: false });
  useEffect(invalidate, [s]);

  const offered = (props.presets ?? (['jagged-loop', 'spiral-open'] as ApproxPresetId[])).filter(
    (id) => id in APPROX_PRESETS,
  );

  const readout =
    s.mode === 'counterexample' ? (
      <>
        <span data-readout="counterexample">
          שדה לא משמר מקומית: <Q>{'F(x, y) = (−y, x)'}</Q> · מסילות על <Q>{'[0, 2π]'}</Q> עם אותם קצוות
        </span>
        <span data-readout="error">
          מרחק במידה שווה:{' '}
          <Q>{`‖σ_{${s.ceK}} − γ‖_∞ = ${unitFrac(2, s.ceK)}${2 % s.ceK === 0 ? "" : ` ≈ ${fmtNum(ceUnif, 3)}`}`}</Q>
          {' · '}אורך המסילה: <Q>{`L(σ_{${s.ceK}}) ≈ ${fmtNum(ceLength, 2)}`}</Q>
          {' (לעומת '}
          <Q>{'L(γ) = 2π ≈ 6.28'}</Q>
          {')'}
        </span>
        <span data-readout="integral">
          אינטגרל קווי:{' '}
          <Q>{`∫_{σ_{${s.ceK}}} F·ds = ${fmtMaybeHalfPi(ceIntegral)}`}</Q>
          {' ≠ '}
          <Q>{'0 = ∫_γ F·ds'}</Q>
          {' · '}
          <strong>האינטגרל אינו מתכנס ל-0!</strong>
        </span>
      </>
    ) : (
      <>
        <span data-readout="curve">
          מסילה: <Q>{curve.formula}</Q>
        </span>
        <span data-readout="error">
          שגיאה במידה שווה:{' '}
          <Q>{`‖γ − σ‖_∞ ≈ ${fmtNum(s.showC2Speed ? unifErrC2 : unifErrLin, 3)}`}</Q>
          {' · '}מרווח מהחור <Q>{'(0, 0)'}</Q>:{' '}
          <Q>{`${fmtNum(approxEval.chordClearance, 3)}`}</Q>
          {' (ל-'}
          <Q>{'γ'}</Q>
          {': '}
          <Q>{fmtNum(gammaMargin, 3)}</Q>
          {')'}
        </span>
        <span data-readout="integral">
          סכום פוטנציאלים מקומיים:{' '}
          {approxEval.valid ? (
            <>
              <Q>{`Σ (φ_j(γ(t_j)) − φ_j(γ(t_{j−1}))) = ${fmtMaybeHalfPi(approxEval.sum)}`}</Q>
              {' · '}
              <strong>כל כדורי לבג מכילים את הקשתות בתוך U</strong>
            </>
          ) : (
            <>
              <Q>{`≈ ${fmtNum(approxEval.sum, 3)}`}</Q>
              {' · '}
              <strong>
                החלוקה גסה מדי ({approxEval.failedCount} תת-קשתות יוצאות מהכדור הבטוח — הגדילו את k)
              </strong>
            </>
          )}
        </span>
      </>
    );

  const controls = (
    <>
      {props.allowModeSwitch && (
        <div class="group" role="group" aria-label="מצב תצוגה">
          <Toggle
            label="קירוב וכדורי לבג"
            on={s.mode === 'approx'}
            onChange={() => userSet({ mode: 'approx' })}
          />
          <Toggle
            label="דוגמת נגד בשדה (−y, x)"
            on={s.mode === 'counterexample'}
            onChange={() => userSet({ mode: 'counterexample' })}
          />
        </div>
      )}
      {s.mode === 'approx' ? (
        <>
          {offered.length > 1 && (
            <div class="group" role="group" aria-label="בחירת מסילה">
              {offered.map((id) => (
                <Toggle
                  key={id}
                  label={APPROX_PRESETS[id].chipHe}
                  on={s.preset === id}
                  onChange={() => userSet({ preset: id })}
                />
              ))}
            </div>
          )}
          <div class="group" role="group" aria-label="שכבות תצוגה">
            <Toggle
              label="כדורי לבג B_j ⊆ U"
              on={s.showBalls}
              onChange={(v) => userSet({ showBalls: v })}
            />
            <Toggle
              label="פרופיל מהירות C² (λ ממעלה 5)"
              on={s.showC2Speed}
              onChange={(v) => userSet({ showC2Speed: v })}
            />
          </div>
          <Slider
            label="מספר תת-קטעים k"
            value={s.k}
            min={3}
            max={48}
            step={1}
            format={(v) => String(Math.round(v))}
            onChange={(v) => userSet({ k: Math.round(v) })}
          />
        </>
      ) : (
        <Slider
          label="אינדקס המסילה k (מספר הלולאות k²)"
          value={s.ceK}
          min={1}
          max={12}
          step={1}
          format={(v) => `${Math.round(v)} (${Math.round(v) * Math.round(v)} לולאות)`}
          onChange={(v) => userSet({ ceK: Math.round(v) })}
        />
      )}
    </>
  );

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: ${describe()}`}
      canvasRef={canvasRef}
      aspect={aspect}
      live={live}
      tasks={tasks}
      onReset={() => setS(fresh(props))}
      readout={readout}
      controls={controls}
    />
  );
}
