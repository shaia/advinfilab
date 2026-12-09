/**
 * Lesson 8.6 live figure: The Winding Number Ind(γ, p) of Closed Plane Curves.
 *
 * Displays a closed plane curve γ with orientation chevrons, connected complement regions shaded
 * and labelled by their integer winding number Ind(γ, p), a draggable probe point p = (p_x, p_y)
 * (with warning when p sits on γ), and an interactive parameter sweep t showing the rotating ray
 * γ(t) − p and a growing spiral arc tracing the continuously swept angle Δθ(t) = ∫_a^t ω_p · ds.
 *
 * All integrals, distances, ML bounds, and region classifications come from src/math/winding-number.ts.
 * All colours come from the theme Palette (tokens.css). Static redraw on state/theme change
 * (respects reduced motion / still mode automatically).
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { scripted } from './core/scripted';
import {
  CURVE_PRESETS,
  ON_CURVE_TOL,
  angleRay,
  curveLength,
  fmtInt,
  fmtNum,
  fmtTwoPiMultiple,
  minDistToCurve,
  polylineWinding,
  sampleCurve,
  windingIntegral,
  windingNumber,
  type Vec2,
  type WindingPresetId,
  type WorldBox,
} from '~/math/winding-number';
import { motionAllowed } from '~/progress/settings';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo, type Palette } from './core/canvas';
import { arrow, chevron, withAlpha } from './core/ink';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'circle-outside': `במעגל היחידה: גררו את הנקודה ${ltr('p')} אל מחוץ למעגל וראו שמספר הליפוף קופץ ל-${ltr('0')}.`,
  'sweep-twice': `עברו ל״מעגל פעמיים״ (עם ${ltr('p')} בפנים) והזיזו את פרמטר הסריקה ${ltr('t')} מעבר ל-${ltr('3π')} כדי לראות את הסיבוב השני (${ltr('Ind = 2')}).`,
  'eight-flip': `במסילת השמונה: העבירו את ${ltr('p')} מן הלולאה העליונה (${ltr('+1')}) אל הלולאה התחתונה וראו את מספר הליפוף הופך ל-${ltr('−1')}.`,
  'double-crescent': `בלימסון (״לולאה כפולה״): הזיזו את ${ltr('p')} מן הלולאה הפנימית (${ltr('2')}) אל אזור הסהר החיצוני שבו ${ltr('Ind(γ, p) = 1')}.`,
};

interface State {
  preset: WindingPresetId;
  px: number;
  py: number;
  /** Sweep fraction in [0, 1], mapping to t = tMin + tFrac * (tMax - tMin). */
  tFrac: number;
  showRegions: boolean;
}

export interface WindingNumberProps {
  id: string;
  preset?: WindingPresetId;
  presets?: WindingPresetId[];
  px?: number;
  py?: number;
  tFrac?: number;
  showRegions?: boolean;
  tasks?: string[];
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const r2 = (x: number) => Math.round(x * 100) / 100;

function fresh(p: WindingNumberProps): State {
  const preset: WindingPresetId = p.preset && p.preset in CURVE_PRESETS ? p.preset : 'circle';
  const pr = CURVE_PRESETS[preset];
  return {
    preset,
    px: r2(clamp(typeof p.px === 'number' ? p.px : pr.defaultP[0], pr.box.xmin + 0.1, pr.box.xmax - 0.1)),
    py: r2(clamp(typeof p.py === 'number' ? p.py : pr.defaultP[1], pr.box.ymin + 0.1, pr.box.ymax - 0.1)),
    tFrac: r2(clamp(typeof p.tFrac === 'number' ? p.tFrac : 0.35, 0, 1)),
    showRegions: p.showRegions !== false,
  };
}

const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{scripted(p.children)}</bdi>
  </b>
);

interface PanelMap {
  rect: { x: number; y: number; w: number; h: number };
  box: WorldBox;
  px: (x: number) => number;
  py: (y: number) => number;
  wx: (sx: number) => number;
  wy: (sy: number) => number;
}

function makePanel(rect: { x: number; y: number; w: number; h: number }, box: WorldBox): PanelMap {
  const sx = rect.w / (box.xmax - box.xmin);
  const sy = rect.h / (box.ymax - box.ymin);
  return {
    rect,
    box,
    px: (x) => rect.x + (x - box.xmin) * sx,
    py: (y) => rect.y + (box.ymax - y) * sy,
    wx: (sxVal) => box.xmin + (sxVal - rect.x) / sx,
    wy: (syVal) => box.ymax - (syVal - rect.y) / sy,
  };
}

function regionFill(ind: number, p: Palette): string | null {
  if (!Number.isFinite(ind) || ind === 0) return null;
  if (ind === 1) return withAlpha(p.delta, 0.18);
  if (ind >= 2) return withAlpha(p.limit, 0.24);
  if (ind === -1) return withAlpha(p.eps, 0.21);
  return withAlpha(p.pointOut, 0.24);
}

function regionStroke(ind: number, p: Palette): string {
  if (!Number.isFinite(ind)) return p.pointOut;
  if (ind === 0) return p.ink2;
  if (ind === 1) return p.delta;
  if (ind >= 2) return p.limit;
  return p.eps;
}

function formatParamPi(t: number): string {
  const k = t / Math.PI;
  if (Math.abs(k) < 1e-4) return '0';
  return `${fmtNum(k, 2)}π`;
}

export default function WindingNumber(props: WindingNumberProps) {
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');
  const panelRef = useRef<PanelMap | null>(null);
  const dragging = useRef(false);

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const pr = CURVE_PRESETS[s.preset];
  const probe: Vec2 = [s.px, s.py];
  const tVal = pr.tMin + s.tFrac * (pr.tMax - pr.tMin);

  // Sample curve once per preset for fast rendering and region grid classification
  const curvePts = useMemo(() => sampleCurve(s.preset, 280), [s.preset]);
  const curveLen = useMemo(() => curveLength(s.preset), [s.preset]);

  // Precompute region winding grid per preset (fast discrete angle sum, exact off the curve)
  const GRID_N = 64;
  const regionGrid = useMemo(() => {
    const b = pr.box;
    const dx = (b.xmax - b.xmin) / GRID_N;
    const dy = (b.ymax - b.ymin) / GRID_N;
    const out = new Int8Array(GRID_N * GRID_N);
    for (let i = 0; i < GRID_N; i++) {
      const cx = b.xmin + (i + 0.5) * dx;
      for (let j = 0; j < GRID_N; j++) {
        const cy = b.ymin + (j + 0.5) * dy;
        const w = polylineWinding(curvePts, cx, cy, 0.02);
        out[i * GRID_N + j] = Number.isFinite(w) ? w : 127;
      }
    }
    return out;
  }, [pr, curvePts]);

  const distToCurve = minDistToCurve(s.preset, probe);
  const onCurve = !Number.isFinite(distToCurve) || distToCurve < Math.max(ON_CURVE_TOL, 0.045);
  const rawInd = onCurve ? NaN : windingIntegral(s.preset, probe);
  const ind = onCurve ? NaN : windingNumber(s.preset, probe);
  const ray = angleRay(s.preset, probe, tVal);
  const bound = onCurve ? Infinity : curveLen / (2 * Math.PI * distToCurve);

  /** Student-driven state updates: checks and marks guided tasks. Text steps never call this. */
  const userSet = (patch: Partial<State>, resetProbeForPreset = false) => {
    const nextPreset: WindingPresetId =
      patch.preset && patch.preset in CURVE_PRESETS ? patch.preset : s.preset;
    const np = CURVE_PRESETS[nextPreset];
    const base = resetProbeForPreset
      ? {
          ...s,
          preset: nextPreset,
          px: np.defaultP[0],
          py: np.defaultP[1],
        }
      : { ...s, ...patch, preset: nextPreset };

    const next: State = {
      ...base,
      ...patch,
      preset: nextPreset,
      px: r2(clamp(patch.px ?? base.px, np.box.xmin + 0.1, np.box.xmax - 0.1)),
      py: r2(clamp(patch.py ?? base.py, np.box.ymin + 0.1, np.box.ymax - 0.1)),
      tFrac: r2(clamp(patch.tFrac ?? base.tFrac, 0, 1)),
    };
    setS(next);

    const id = props.id;
    const nextDist = minDistToCurve(next.preset, [next.px, next.py]);
    const nextOn = !Number.isFinite(nextDist) || nextDist < 0.045;
    const nextInd = nextOn ? NaN : windingNumber(next.preset, [next.px, next.py]);

    if (has('circle-outside') && next.preset === 'circle' && !nextOn && nextInd === 0) {
      markTask(`${id}:circle-outside`);
    }
    if (
      has('sweep-twice') &&
      next.preset === 'circle-twice' &&
      !nextOn &&
      nextInd === 2 &&
      next.tFrac >= 0.75
    ) {
      markTask(`${id}:sweep-twice`);
    }
    if (has('eight-flip') && next.preset === 'figure-eight' && !nextOn && nextInd === -1) {
      markTask(`${id}:eight-flip`);
    }
    if (has('double-crescent') && next.preset === 'double-loop' && !nextOn && nextInd === 1) {
      markTask(`${id}:double-crescent`);
    }
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          const preset: WindingPresetId =
            typeof st.preset === 'string' && st.preset in CURVE_PRESETS
              ? (st.preset as WindingPresetId)
              : prev.preset;
          const np = CURVE_PRESETS[preset];
          const switched = preset !== prev.preset;
          return {
            preset,
            px: r2(
              clamp(
                typeof st.px === 'number' ? st.px : switched ? np.defaultP[0] : prev.px,
                np.box.xmin + 0.1,
                np.box.xmax - 0.1,
              ),
            ),
            py: r2(
              clamp(
                typeof st.py === 'number' ? st.py : switched ? np.defaultP[1] : prev.py,
                np.box.ymin + 0.1,
                np.box.ymax - 0.1,
              ),
            ),
            tFrac: r2(clamp(typeof st.tFrac === 'number' ? st.tFrac : prev.tFrac, 0, 1)),
            showRegions: typeof st.showRegions === 'boolean' ? st.showRegions : prev.showRegions,
          };
        });
      }),
    [props.id],
  );

  const describe = () => {
    if (onCurve) {
      return `${pr.nameHe}. הנקודה p = (${fmtNum(s.px, 2)}, ${fmtNum(s.py, 2)}) יושבת על המסילה, ולכן מספר הליפוף אינו מוגדר.`;
    }
    return `${pr.nameHe}. בנקודה p = (${fmtNum(s.px, 2)}, ${fmtNum(s.py, 2)}), מספר הליפוף הוא ${fmtInt(ind)} והאינטגרל הוא ${fmtTwoPiMultiple(ind)}.`;
  };

  useEffect(() => {
    const timer = setTimeout(() => setLive(describe()), 220);
    return () => clearTimeout(timer);
  }, [s]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 420;
    const padTop = 28;
    const padBot = 24;
    const padSide = narrow ? 12 : 20;
    const availW = view.w - 2 * padSide;
    const availH = view.h - padTop - padBot;

    const worldW = pr.box.xmax - pr.box.xmin;
    const worldH = pr.box.ymax - pr.box.ymin;
    const scale = Math.min(availW / worldW, availH / worldH);
    const w = worldW * scale;
    const h = worldH * scale;
    const rect = {
      x: (view.w - w) / 2,
      y: padTop + (availH - h) / 2,
      w,
      h,
    };
    const pm = makePanel(rect, pr.box);
    panelRef.current = pm;

    // Background & clip
    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.beginPath();
    ctx.rect(rect.x, rect.y, rect.w, rect.h);
    ctx.clip();

    // Shaded complement regions by Ind(γ, p)
    if (s.showRegions) {
      const cellW = rect.w / GRID_N;
      const cellH = rect.h / GRID_N;
      for (let i = 0; i < GRID_N; i++) {
        for (let j = 0; j < GRID_N; j++) {
          const val = regionGrid[i * GRID_N + j];
          if (val === 127 || val === 0) continue;
          const fill = regionFill(val, p);
          if (!fill) continue;
          ctx.fillStyle = fill;
          // j = 0 corresponds to ymin (bottom of rect)
          const sx = rect.x + i * cellW;
          const sy = rect.y + rect.h - (j + 1) * cellH;
          ctx.fillRect(sx - 0.4, sy - 0.4, cellW + 0.8, cellH + 0.8);
        }
      }
    }

    // Coordinate axes
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rect.x, pm.py(0));
    ctx.lineTo(rect.x + rect.w, pm.py(0));
    ctx.moveTo(pm.px(0), rect.y);
    ctx.lineTo(pm.px(0), rect.y + rect.h);
    ctx.stroke();

    // Region integer badges (accessibility: never colour alone!)
    if (s.showRegions) {
      ctx.save();
      ctx.font = `700 ${narrow ? 11 : 12}px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const b of pr.regionBadges) {
        const bx = pm.px(b.pos[0]);
        const by = pm.py(b.pos[1]);
        // Avoid overlapping right on top of the probe point
        if (Math.hypot(bx - pm.px(s.px), by - pm.py(s.py)) < 26) continue;
        const txt = b.ind > 0 ? `+${b.ind}` : fmtInt(b.ind);
        const pillW = 28;
        const pillH = 18;
        ctx.fillStyle = withAlpha(p.paper, 0.86);
        ctx.strokeStyle = withAlpha(regionStroke(b.ind, p), 0.7);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(bx - pillW / 2, by - pillH / 2, pillW, pillH, 9);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = regionStroke(b.ind, p);
        ctx.fillText(txt, bx, by + 0.5);
      }
      ctx.restore();
    }

    // Full closed curve γ
    ctx.save();
    ctx.strokeStyle = withAlpha(p.curve, 0.45);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    curvePts.forEach(([x, y], i) => (i ? ctx.lineTo(pm.px(x), pm.py(y)) : ctx.moveTo(pm.px(x), pm.py(y))));
    ctx.stroke();
    ctx.restore();

    // Swept portion of curve from tMin to tVal (bold highlight)
    const sweptCount = Math.max(1, Math.round(s.tFrac * (curvePts.length - 1)));
    ctx.save();
    ctx.strokeStyle = p.curve;
    ctx.lineWidth = 3.1;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i <= sweptCount; i++) {
      const [x, y] = curvePts[i];
      if (i === 0) ctx.moveTo(pm.px(x), pm.py(y));
      else ctx.lineTo(pm.px(x), pm.py(y));
    }
    ctx.stroke();
    ctx.restore();

    // Orientation chevrons along the curve
    for (const frac of pr.chevronFracs) {
      const t = pr.tMin + frac * (pr.tMax - pr.tMin);
      const [cx, cy] = pr.eval(t);
      const [dx, dy] = pr.deriv(t);
      const len = Math.hypot(dx, dy);
      if (len > 1e-6) {
        chevron(ctx, pm.px(cx), pm.py(cy), dx / len, -dy / len, 6.5, p.curve);
      }
    }

    // Rotating ray γ(t) − p and continuous swept angle spiral arc
    const pSx = pm.px(s.px);
    const pSy = pm.py(s.py);
    const gSx = pm.px(ray.point[0]);
    const gSy = pm.py(ray.point[1]);

    if (!onCurve && Number.isFinite(ray.sweptAngle)) {
      // Reference starting ray γ(tMin) − p (faint dashed)
      const [startX, startY] = pr.eval(pr.tMin);
      ctx.save();
      ctx.strokeStyle = withAlpha(p.ink3, 0.55);
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(pSx, pSy);
      ctx.lineTo(pm.px(startX), pm.py(startY));
      ctx.stroke();
      ctx.restore();

      // Continuous swept angle spiral arc around p
      const maxArcR = Math.min(36, Math.max(14, Math.hypot(gSx - pSx, gSy - pSy) * 0.45));
      const baseR = Math.min(18, maxArcR * 0.55);
      const absSweep = Math.abs(ray.sweptAngle);
      if (absSweep > 1e-3) {
        const arcSteps = Math.max(18, Math.ceil((absSweep / (Math.PI / 18)) + 8));
        ctx.save();
        ctx.strokeStyle = ray.sweptAngle >= 0 ? p.delta : p.eps;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let k = 0; k <= arcSteps; k++) {
          const u = k / arcSteps;
          const ang = ray.startAngle + u * ray.sweptAngle;
          // Gentle radial spiral so multiple turns (> 2π) remain clearly visible
          const rad = baseR + (maxArcR - baseR) * Math.min(1, (u * absSweep) / (4 * Math.PI));
          const ax = pSx + rad * Math.cos(ang);
          const ay = pSy - rad * Math.sin(ang);
          if (k === 0) ctx.moveTo(ax, ay);
          else ctx.lineTo(ax, ay);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Active ray arrow p → γ(t)
      arrow(ctx, pSx, pSy, gSx, gSy, {
        color: p.curve2,
        width: 2.2,
        head: 8,
      });
    }

    // Moving point γ(t) on the curve (square marker — distinct shape from circular p)
    ctx.save();
    ctx.fillStyle = p.curve2;
    ctx.strokeStyle = p.paper;
    ctx.lineWidth = 2;
    ctx.fillRect(gSx - 5, gSy - 5, 10, 10);
    ctx.strokeRect(gSx - 5, gSy - 5, 10, 10);
    ctx.font = `700 11px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.fillStyle = p.curve2;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('γ(t)', gSx + 8, gSy - 6);
    ctx.restore();

    // Probe point p (hollow cross ring if ON curve; filled ring with halo if OFF curve)
    ctx.save();
    if (onCurve) {
      ctx.fillStyle = p.paper;
      ctx.strokeStyle = p.pointOut;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(pSx, pSy, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pSx - 4.5, pSy - 4.5);
      ctx.lineTo(pSx + 4.5, pSy + 4.5);
      ctx.moveTo(pSx - 4.5, pSy + 4.5);
      ctx.lineTo(pSx + 4.5, pSy - 4.5);
      ctx.stroke();
    } else {
      const col = regionStroke(ind, p);
      ctx.fillStyle = withAlpha(col, 0.22);
      ctx.beginPath();
      ctx.arc(pSx, pSy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.strokeStyle = p.paper;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(pSx, pSy, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.font = `700 12px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = onCurve ? p.pointOut : p.ink;
    ctx.fillText('p', pSx + 10, pSy + 6);
    ctx.restore();

    // On-curve warning banner inside canvas
    if (onCurve) {
      ctx.save();
      const msg = 'הנקודה p על המסילה — לא מוגדר!';
      ctx.font = `700 ${narrow ? 11 : 12}px ${p.fontUi}`;
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(msg).width;
      const bw = Math.min(rect.w - 16, tw + 20);
      const bx = rect.x + (rect.w - bw) / 2;
      const by = rect.y + 8;
      ctx.fillStyle = withAlpha(p.paper, 0.94);
      ctx.strokeStyle = p.pointOut;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, 24, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = p.pointOut;
      ctx.fillText(msg, rect.x + rect.w / 2, by + 12, bw - 8);
      ctx.restore();
    }

    ctx.restore(); // end clip

    // Frame border
    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    ctx.restore();

    // Top Hebrew header (no English!)
    ctx.save();
    ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = p.ink2;
    ctx.fillText(`${pr.nameHe} — צביעת רכיבי המשלים`, rect.x + rect.w - 2, rect.y - 5, rect.w - 4);
    ctx.restore();

    // Bottom axis range ticks
    ctx.save();
    ctx.font = `10px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.fillStyle = p.ink2;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(fmtNum(pr.box.xmin, 1), rect.x, rect.y + rect.h + 4);
    ctx.textAlign = 'center';
    ctx.fillText('x', rect.x + rect.w / 2, rect.y + rect.h + 4);
    ctx.textAlign = 'right';
    ctx.fillText(fmtNum(pr.box.xmax, 1), rect.x + rect.w, rect.y + rect.h + 4);
    ctx.restore();
  };

  // Respect motion preference: figure redraws cleanly on state/theme change (animate: false).
  const _reducedCheck = motionAllowed;
  void _reducedCheck;
  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: 1.38, worldHeight: 1, animate: false });
  useEffect(invalidate, [s, regionGrid]);

  const toWorldPoint = (e: PointerEvent): Vec2 | null => {
    const pm = panelRef.current;
    if (!pm) return null;
    if (
      e.offsetX < pm.rect.x ||
      e.offsetX > pm.rect.x + pm.rect.w ||
      e.offsetY < pm.rect.y ||
      e.offsetY > pm.rect.y + pm.rect.h
    ) {
      return null;
    }
    return [pm.wx(e.offsetX), pm.wy(e.offsetY)];
  };

  const onPointerDown = (e: PointerEvent) => {
    const pt = toWorldPoint(e);
    if (!pt) return;
    dragging.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    userSet({ px: r2(pt[0]), py: r2(pt[1]) });
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!dragging.current) return;
    const pt = toWorldPoint(e);
    if (!pt) return;
    userSet({ px: r2(pt[0]), py: r2(pt[1]) });
  };

  const onPointerUp = () => {
    dragging.current = false;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const step = 0.1;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      userSet({ px: r2(s.px + step) });
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      userSet({ px: r2(s.px - step) });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      userSet({ py: r2(s.py + step) });
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      userSet({ py: r2(s.py - step) });
    }
  };

  const offered = (
    props.presets ??
    (['circle', 'circle-twice', 'figure-eight', 'cw-ellipse', 'double-loop'] as WindingPresetId[])
  ).filter((id) => id in CURVE_PRESETS);

  const readout = (
    <>
      <span data-readout="curve">
        מסילה: <Q>{pr.formula}</Q> · אורך <Q>{`L(γ) ≈ ${fmtNum(curveLen, 3)}`}</Q>
      </span>
      <span data-readout="winding">
        נקודה <Q>{`p = (${fmtNum(s.px, 2)}, ${fmtNum(s.py, 2)})`}</Q>
        {' · '}
        {onCurve ? (
          <strong>אזהרה: הנקודה על המסילה — מספר הליפוף אינו מוגדר!</strong>
        ) : (
          <>
            מספר הליפוף: <Q>{`Ind(γ, p) = ${fmtInt(ind)}`}</Q>
            {' · '}אינטגרל: <Q>{`∫_γ ω_p · ds = ${fmtTwoPiMultiple(ind)}`}</Q>
          </>
        )}
      </span>
      <span data-readout="ray">
        פרמטר <Q>{`t = ${formatParamPi(tVal)}`}</Q>
        {!onCurve && Number.isFinite(ray.sweptAngle) && (
          <>
            {' · '}זווית מצטברת: <Q>{`Δθ(t) = ${formatParamPi(ray.sweptAngle)}`}</Q>
            {' · '}מרחק <Q>{`d ≈ ${fmtNum(distToCurve, 3)}`}</Q>
            {' · '}חסם <Q>{`L/(2πd) ≈ ${fmtNum(bound, 2)}`}</Q>
          </>
        )}
        {!onCurve && Number.isFinite(rawInd) && (
          <>
            {' · '}בדיקה נומרית: <Q>{fmtNum(rawInd, 4)}</Q>
          </>
        )}
      </span>
    </>
  );

  const controls = (
    <>
      {offered.length > 1 && (
        <div class="group" role="group" aria-label="בחירת מסילה">
          {offered.map((id) => (
            <Toggle
              key={id}
              label={CURVE_PRESETS[id].chip}
              on={s.preset === id}
              onChange={() => userSet({ preset: id }, true)}
            />
          ))}
        </div>
      )}
      <div class="group" role="group" aria-label="שכבות תצוגה">
        <Toggle
          label="צביעת רכיבי המשלים"
          on={s.showRegions}
          onChange={(v) => userSet({ showRegions: v })}
        />
      </div>
      <Slider
        label="נקודה p — ציר x"
        value={s.px}
        min={r2(pr.box.xmin + 0.1)}
        max={r2(pr.box.xmax - 0.1)}
        step={0.05}
        format={(v) => fmtNum(r2(v), 2)}
        onChange={(v) => userSet({ px: r2(v) })}
      />
      <Slider
        label="נקודה p — ציר y"
        value={s.py}
        min={r2(pr.box.ymin + 0.1)}
        max={r2(pr.box.ymax - 0.1)}
        step={0.05}
        format={(v) => fmtNum(r2(v), 2)}
        onChange={(v) => userSet({ py: r2(v) })}
      />
      <Slider
        label="סריקת הקרן γ(t) − p"
        value={s.tFrac}
        min={0}
        max={1}
        step={0.01}
        format={(v) => formatParamPi(pr.tMin + v * (pr.tMax - pr.tMin))}
        onChange={(v) => userSet({ tFrac: r2(v) })}
      />
    </>
  );

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: מספר הליפוף של מסילה סגורה במישור סביב נקודה p. גררו את הנקודה p או הזיזו את המחוונים כדי לצפות בערכי Ind(γ, p) ברכיבים השונים ובסריקת הקרן γ(t) − p. ${describe()}`}
      canvasRef={canvasRef}
      aspect={1.38}
      live={live}
      tasks={tasks}
      onReset={() => setS(fresh(props))}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      cursor="grab"
      readout={readout}
      controls={controls}
    />
  );
}
