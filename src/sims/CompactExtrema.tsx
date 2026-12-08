/**
 * Lesson 6.5's figure: global optimization on compact domains and unbounded domains (coercive vs unattained).
 *
 * Upper panel: the domain K (or cutoff ball B[0, R] for unbounded presets) on the plane, shaded by f(x, y)
 * (pos above 0, neg below, dimmed outside K / B[0, R]), level curves of f (solid ≥ 0, dashed < 0), interior
 * critical points, polygon corners, and a movable point γ(s) along ∂K (or ∂B[0, R]) that can also be dragged.
 * For the unattained counterexample x² + (xy − 1)², the hyperbola xy = 1 and escaping sequence (1/n, n) are drawn.
 *
 * Lower panel: s ↦ f(γ(s)) along ∂K (or ∂B[0, R]) on [0, 1], with horizontal dashed lines at the interior
 * critical point values (and f(0, 0) for unbounded presets), so the student directly compares interior vs boundary.
 *
 * Every value comes from src/math/compactextrema.ts. No animation.
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  PRESETS,
  R_MAX,
  R_MIN,
  S_MAX,
  S_MIN,
  boundaryValue,
  describeBoundaryPiece,
  fmtNum,
  type PresetId,
} from '~/math/compactextrema';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo } from './core/canvas';
import { contourLines } from './core/contour';
import { withAlpha } from './core/ink';
import { drawAxes, drawCurve, insetBox, makePlot } from './core/plot';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

/** a left-to-right island inside Hebrew text (U+2066 … U+2069), with no-break spaces so it never wraps */
const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'disc-max': `בעיגול ${ltr('B[0, 1]')}: הזיזו את הנקודה על השפה עד לנקודת המקסימום המוחלט (${ltr('f ≥ 2.25')}).`,
  'rect-edge-min': `במלבן ${ltr('[0, 3] × [0, 2]')}: מצאו על הצלע העליונה נקודת מינימום מוחלט שאינה קודקוד (${ltr('(2, 2)')}).`,
  'tri-hyp-max': `במשולש ${ltr('T')}: מצאו על היתר נקודה שערכה גדול מכל הקודקודים ומכל נקודה קריטית בפנים (${ltr('f ≥ 1.4')}).`,
  'coercive-cutoff': `בפונקציה הקוארסיבית: הגדילו את ${ltr('R')} עד שכל ערכי ${ltr('f')} על ${ltr('∂B[0, R]')} גדולים ממש מ-${ltr('f(0, 0) = 0')}.`,
  'unattained-dip': `בפונקציה ${ltr('x² + (xy − 1)²')}: הגדילו את ${ltr('R')} עד שהמינימום על ${ltr('∂B[0, R]')} יורד מתחת ל-${ltr('0.05')}.`,
};

const PRESET_TAB: Record<PresetId, string> = {
  disc: 'עיגול B[0, 1]',
  rect: 'מלבן [0, 3]×[0, 2]',
  triangle: 'משולש T',
  coercive: 'קוארסיבית x²+y²−4x+2y',
  unattained: 'לא מתקבל x²+(xy−1)²',
};

interface State {
  preset: PresetId;
  s: number;
  R: number;
}

export interface CompactExtremaProps {
  id: string;
  preset?: PresetId;
  presets?: PresetId[];
  s?: number;
  R?: number;
  tasks?: string[];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const sig3 = (v: number) => (Number.isFinite(v) ? Number(v.toPrecision(3)) : v);
const num = (v: number) => fmtNum(sig3(v));

function fresh(p: CompactExtremaProps): State {
  return {
    preset: p.preset && p.preset in PRESETS ? p.preset : 'disc',
    s: r3(clamp(typeof p.s === 'number' ? p.s : 0.1, S_MIN, S_MAX)),
    R: r2(clamp(typeof p.R === 'number' ? p.R : 3, R_MIN, R_MAX)),
  };
}

const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{p.children}</bdi>
  </b>
);

export default function CompactExtrema(props: CompactExtremaProps) {
  const [st, setSt] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');
  const planeRef = useRef<{ x0: number; y0: number; side: number; xmin: number; xmax: number; ymin: number; ymax: number } | null>(null);
  const dragging = useRef(false);
  const shade = useRef<HTMLCanvasElement | null>(null);

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const pr = PRESETS[st.preset];
  const [bx, by] = pr.boundaryPoint(st.s, st.R);
  const bVal = pr.f(bx, by);
  const interior = pr.interiorCrit(st.R);
  const bSummary = pr.boundaryExtrema(st.R);

  const levels = useMemo(
    () => contourLines((x, y) => pr.f(x, y), pr.bounds, { nx: 75, ny: 75, step: pr.contourStep, offset: 0.5, maxLevelsPerCell: 6 }),
    [st.preset],
  );

  /** The student's own change. Text steps enter via subscribeSteps and never tick tasks. */
  const userSet = (patch: Partial<State>) => {
    const next = { ...st, ...patch };
    setSt(next);
    const id = props.id;
    const P = PRESETS[next.preset];
    const val = boundaryValue(P, next.s, next.R);
    if (has('disc-max') && next.preset === 'disc' && val >= 2.25) markTask(`${id}:disc-max`);
    if (has('rect-edge-min') && next.preset === 'rect' && Math.abs(next.s - 0.6) <= 0.025) markTask(`${id}:rect-edge-min`);
    if (has('tri-hyp-max') && next.preset === 'triangle' && val >= 1.4) markTask(`${id}:tri-hyp-max`);
    if (has('coercive-cutoff') && next.preset === 'coercive' && P.boundaryExtrema(next.R).min.value > 0) markTask(`${id}:coercive-cutoff`);
    if (has('unattained-dip') && next.preset === 'unattained' && P.boundaryExtrema(next.R).min.value < 0.05) markTask(`${id}:unattained-dip`);
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (cmd) => {
        setSt((prev) => {
          const next = { ...prev };
          if (typeof cmd.preset === 'string' && cmd.preset in PRESETS) next.preset = cmd.preset as PresetId;
          if (typeof cmd.s === 'number') next.s = r3(clamp(cmd.s, S_MIN, S_MAX));
          if (typeof cmd.R === 'number') next.R = r2(clamp(cmd.R, R_MIN, R_MAX));
          return next;
        });
      }),
    [props.id],
  );

  const describe = () => {
    const pt = `(${num(bx)}, ${num(by)})`;
    if (pr.compact) {
      return `הפונקציה ${pr.formula} על ${pr.domainLabel}. נקודה על השפה: ${pt}, הערך ${num(bVal)}.`;
    }
    return `הפונקציה ${pr.formula} על כדור חיתוך ברדיוס ${num(st.R)}. על השפה בנקודה ${pt} הערך ${num(bVal)}, והמינימום על השפה הוא ${num(bSummary.min.value)}.`;
  };
  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 300);
    return () => clearTimeout(t);
  }, [st]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 420;
    const splitY = view.h * 0.62;

    // ---------------- upper panel: domain K and contours
    const outer = insetBox({ x: 0, y: 0, w: view.w, h: splitY }, { l: narrow ? 28 : 34, r: 10, t: narrow ? 46 : 10, b: 22 });
    const side = Math.min(outer.w, outer.h);
    const box = { x: outer.x + (outer.w - side) / 2, y: outer.y + (outer.h - side) / 2, w: side, h: side };
    const { xmin, xmax, ymin, ymax } = pr.bounds;
    planeRef.current = { x0: box.x, y0: box.y, side, xmin, xmax, ymin, ymax };
    const X = (x: number) => box.x + ((x - xmin) / (xmax - xmin)) * side;
    const Y = (y: number) => box.y + ((ymax - y) / (ymax - ymin)) * side;

    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x, box.y, box.w, box.h);
    ctx.clip();

    // pixel shading by f(x,y), dimmer outside K (or outside B[0,R])
    const N = narrow ? 68 : 92;
    const off = (shade.current ??= document.createElement('canvas'));
    off.width = N;
    off.height = N;
    const oc = off.getContext('2d');
    if (oc) {
      oc.clearRect(0, 0, N, N);
      for (let i = 0; i < N; i++) {
        const x = xmin + ((i + 0.5) / N) * (xmax - xmin);
        for (let j = 0; j < N; j++) {
          const y = ymax - ((j + 0.5) / N) * (ymax - ymin);
          const v = pr.f(x, y);
          if (!Number.isFinite(v) || v === 0) continue;
          const inside = pr.inDomain(x, y, st.R);
          const alpha = (inside ? 0.42 : 0.11) * Math.min(1, Math.abs(v) / pr.scale);
          oc.fillStyle = withAlpha(v > 0 ? p.pos : p.neg, alpha);
          oc.fillRect(i, j, 1, 1);
        }
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, box.x, box.y, side, side);
      ctx.imageSmoothingEnabled = true;
    }

    // level curves
    ctx.lineWidth = 1;
    ctx.lineJoin = 'round';
    for (const c of levels) {
      ctx.strokeStyle = withAlpha(p.ink3, 0.72);
      ctx.setLineDash(c.k < 0 ? [4, 3] : []);
      ctx.beginPath();
      c.points.forEach(([x, y], idx) => (idx ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
      if (c.closed) ctx.closePath();
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // axes through origin
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (ymin <= 0 && ymax >= 0) {
      ctx.moveTo(box.x, Y(0));
      ctx.lineTo(box.x + side, Y(0));
    }
    if (xmin <= 0 && xmax >= 0) {
      ctx.moveTo(X(0), box.y);
      ctx.lineTo(X(0), box.y + side);
    }
    ctx.stroke();

    // for unattained preset: draw hyperbola xy = 1 and escaping sequence (1/n, n)
    if (st.preset === 'unattained') {
      ctx.save();
      ctx.strokeStyle = p.eps;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      for (const sign of [1, -1]) {
        ctx.beginPath();
        let started = false;
        for (let k = 0; k <= 140; k++) {
          const x = sign * (0.15 + (k / 140) * 6.3);
          const y = 1 / x;
          if (Math.abs(y) > 6.6) {
            started = false;
            continue;
          }
          if (started) ctx.lineTo(X(x), Y(y));
          else ctx.moveTo(X(x), Y(y));
          started = true;
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.fillStyle = p.eps;
      for (let n = 1; n <= 6; n++) {
        ctx.beginPath();
        ctx.arc(X(1 / n), Y(n), 3.2, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.restore();
    }

    // boundary ∂K (or cutoff circle ∂B[0, R])
    ctx.save();
    ctx.strokeStyle = pr.compact ? p.curve : p.delta;
    ctx.lineWidth = 2.4;
    if (!pr.compact) ctx.setLineDash([6, 4]);
    ctx.beginPath();
    const M = 240;
    for (let i = 0; i <= M; i++) {
      const [px, py] = pr.boundaryPoint(i / M, st.R);
      if (i) ctx.lineTo(X(px), Y(py));
      else ctx.moveTo(X(px), Y(py));
    }
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // corners (squares)
    for (const c of pr.corners) {
      const sx = X(c.x);
      const sy = Y(c.y);
      ctx.fillStyle = p.paper;
      ctx.strokeStyle = p.ink;
      ctx.lineWidth = 1.6;
      ctx.fillRect(sx - 3.5, sy - 3.5, 7, 7);
      ctx.strokeRect(sx - 3.5, sy - 3.5, 7, 7);
    }

    // boundary extremum marker for unbounded presets (minimum on ∂B[0, R])
    if (!pr.compact) {
      const bm = bSummary.min;
      ctx.beginPath();
      ctx.arc(X(bm.x), Y(bm.y), 4.8, 0, 2 * Math.PI);
      ctx.fillStyle = p.delta;
      ctx.fill();
    }

    // interior critical points (diamonds in p.limit)
    for (const c of interior) {
      const sx = X(c.x);
      const sy = Y(c.y);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(sx, sy - 6.5);
      ctx.lineTo(sx + 6.5, sy);
      ctx.lineTo(sx, sy + 6.5);
      ctx.lineTo(sx - 6.5, sy);
      ctx.closePath();
      ctx.fillStyle = p.limit;
      ctx.fill();
      ctx.strokeStyle = p.paper;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // origin reference dot for coercive preset (f(0,0) = 0)
    if (st.preset === 'coercive') {
      ctx.beginPath();
      ctx.arc(X(0), Y(0), 4, 0, 2 * Math.PI);
      ctx.fillStyle = p.paper;
      ctx.fill();
      ctx.strokeStyle = p.delta;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // movable boundary point γ(s)
    ctx.beginPath();
    ctx.arc(X(bx), Y(by), 6.5, 0, 2 * Math.PI);
    ctx.fillStyle = p.paper;
    ctx.fill();
    ctx.strokeStyle = p.pointOut;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(X(bx), Y(by), 2.4, 0, 2 * Math.PI);
    ctx.fillStyle = p.pointOut;
    ctx.fill();

    ctx.restore();

    // frame & tick labels of upper panel
    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.strokeRect(box.x, box.y, box.w, box.h);
    ctx.fillStyle = p.ink2;
    ctx.font = `11px ${p.fontUi}`;
    ctx.direction = 'ltr';
    const xTicks = pr.compact ? (st.preset === 'disc' ? [-1, 0, 1] : [0, 1, 2, 3]) : [-5, 0, 5];
    const yTicks = pr.compact ? (st.preset === 'disc' ? [-1, 0, 1] : st.preset === 'rect' ? [0, 1, 2] : [0, 1, 2, 3]) : [-5, 0, 5];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const v of xTicks) ctx.fillText(String(v), X(v), box.y + side + 4);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const v of yTicks) ctx.fillText(String(v), box.x - 5, Y(v));
    ctx.restore();

    // legend (LTR, paper backing on desktop)
    ctx.save();
    ctx.font = `600 ${narrow ? 11 : 12.5}px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const toolsW = 3 * 34 + 2 * 6 + 16;
    const line1 = `f = ${pr.formula}`;
    const line2 = pr.compact ? pr.domainLabel : `∂B[0, R],  R = ${fmtNum(st.R)}`;
    const lx = narrow ? 8 : box.x + 8;
    const ly = narrow ? 14 : box.y + 14;
    const room = narrow ? Math.max(60, view.w - toolsW - lx) : side - 16;
    if (!narrow) {
      const wText = Math.min(room, Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width));
      ctx.fillStyle = withAlpha(p.paper, 0.86);
      ctx.fillRect(lx - 4, ly - 10, wText + 8, 36);
    }
    ctx.fillStyle = p.ink;
    ctx.fillText(line1, lx, ly, room);
    ctx.fillStyle = pr.compact ? p.curve : p.delta;
    ctx.fillText(line2, lx, ly + 17, room);
    ctx.restore();

    // ---------------- lower panel: s ↦ f(γ(s)) with interior values dashed
    const box2 = insetBox({ x: 0, y: splitY, w: view.w, h: view.h - splitY }, { l: narrow ? 36 : 44, r: 12, t: narrow ? 22 : 14, b: 24 });
    const [yminP, ymaxP] = pr.plotRange(st.R);
    const plot = makePlot(
      box2,
      { min: 0, max: 1, ticks: [0, 0.25, 0.5, 0.75, 1], format: fmtNum },
      { min: yminP, max: ymaxP, ticks: narrow ? [yminP, r2((yminP + ymaxP) / 2), ymaxP] : undefined },
    );
    drawAxes(ctx, plot, p);

    // reference value f(0, 0) dashed line for unbounded presets
    if (typeof pr.refValue === 'number' && pr.refValue >= yminP && pr.refValue <= ymaxP) {
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = p.delta;
      ctx.lineWidth = 1.6;
      const sy = plot.py(pr.refValue);
      ctx.beginPath();
      ctx.moveTo(box2.x, sy);
      ctx.lineTo(box2.x + box2.w, sy);
      ctx.stroke();
      ctx.restore();
    }

    // interior critical point values as horizontal dashed lines
    for (const c of interior) {
      if (c.value < yminP || c.value > ymaxP) continue;
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = p.limit;
      ctx.lineWidth = 1.8;
      const sy = plot.py(c.value);
      ctx.beginPath();
      ctx.moveTo(box2.x, sy);
      ctx.lineTo(box2.x + box2.w, sy);
      ctx.stroke();
      ctx.restore();
    }

    // curve s ↦ f(γ(s))
    drawCurve(ctx, plot, (u) => boundaryValue(pr, u, st.R), { color: p.curve, width: 2.2, samples: 360 });

    // corner markers on the lower plot
    for (const c of pr.corners) {
      if (typeof c.s !== 'number') continue;
      const sx = plot.px(c.s);
      const sy = plot.py(c.value);
      ctx.fillStyle = p.paper;
      ctx.strokeStyle = p.ink;
      ctx.lineWidth = 1.4;
      ctx.fillRect(sx - 3, sy - 3, 6, 6);
      ctx.strokeRect(sx - 3, sy - 3, 6, 6);
    }

    // current s guide and dot
    ctx.save();
    const curX = plot.px(st.s);
    const curY = plot.py(clamp(bVal, yminP, ymaxP));
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = p.pointOut;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(curX, box2.y + box2.h);
    ctx.lineTo(curX, curY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(curX, curY, 5.2, 0, 2 * Math.PI);
    ctx.fillStyle = p.pointOut;
    ctx.fill();

    // lower panel label
    ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = p.curve;
    const lab = pr.compact ? 's ↦ f(γ(s)) on ∂K' : `s ↦ f(γ(s)) on ∂B[0, ${fmtNum(st.R)}]`;
    if (narrow) ctx.fillText(lab, box2.x, box2.y - 11, box2.w);
    else ctx.fillText(lab, box2.x + 8, box2.y + 10);
    ctx.restore();
  };

  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: 1, worldHeight: 1.18, animate: false });
  useEffect(invalidate, [st, levels]);

  const worldFromPointer = (e: PointerEvent): [number, number] | null => {
    const pl = planeRef.current;
    if (!pl) return null;
    const rx = (e.offsetX - pl.x0) / pl.side;
    const ry = (e.offsetY - pl.y0) / pl.side;
    if (rx < -0.05 || rx > 1.05 || ry < -0.05 || ry > 1.05) return null;
    const x = pl.xmin + rx * (pl.xmax - pl.xmin);
    const y = pl.ymax - ry * (pl.ymax - pl.ymin);
    return [x, y];
  };

  const fromPoint = (pt: [number, number]) => {
    const [x, y] = pt;
    const nextS = r3(clamp(pr.projectToBoundary(x, y, st.R), S_MIN, S_MAX));
    userSet({ s: nextS });
  };

  const onPointerDown = (e: PointerEvent) => {
    const pt = worldFromPointer(e);
    if (!pt) return;
    dragging.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    fromPoint(pt);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging.current) return;
    const pt = worldFromPointer(e);
    if (pt) fromPoint(pt);
  };
  const onPointerUp = () => {
    dragging.current = false;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const d = e.key === 'ArrowRight' ? 1 : -1;
      userSet({ s: r3((st.s + d * 0.01 + 1) % 1) });
    } else if (!pr.compact && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      const d = e.key === 'ArrowUp' ? 1 : -1;
      userSet({ R: r2(clamp(st.R + d * 0.1, R_MIN, R_MAX)) });
    }
  };

  const offered = (props.presets ?? (['disc', 'rect', 'triangle', 'coercive', 'unattained'] as PresetId[])).filter((id) => id in PRESETS);

  const readout = (
    <>
      <span data-readout="preset">
        <Q>{`f = ${pr.formula}`}</Q> על <Q>{pr.domainLabel}</Q>
      </span>
      <span data-readout="boundary">
        על השפה (<Q>{`s = ${fmtNum(st.s)}`}</Q>, {describeBoundaryPiece(st.preset, st.s)}): <Q>{`γ(s) = (${num(bx)}, ${num(by)})`}</Q>,{' '}
        <Q>{`f(γ(s)) = ${num(bVal)}`}</Q>
      </span>
      <span data-readout="compare">
        {pr.compact ? (
          <>
            פנים:{' '}
            {interior.map((c) => (
              <Q key={c.label}>{`f${c.label} = ${num(c.value)}`}</Q>
            ))}{' '}
            | על השפה: <Q>{`min = ${num(bSummary.min.value)}`}</Q>, <Q>{`max = ${num(bSummary.max.value)}`}</Q>
          </>
        ) : st.preset === 'coercive' ? (
          <>
            על <Q>{`∂B[0, ${fmtNum(st.R)}]`}</Q>: <Q>{`min f = ${num(bSummary.min.value)}`}</Q> (לעומת <Q>{'f(0, 0) = 0'}</Q>) —{' '}
            {bSummary.min.value > 0 ? 'כל השפה מעל f(0, 0): המינימום כלוא בתוך הכדור!' : 'עדיין לא מעל f(0, 0); הגדילו את R.'}
          </>
        ) : (
          <>
            על <Q>{`∂B[0, ${fmtNum(st.R)}]`}</Q>: <Q>{`min f = ${num(bSummary.min.value)}`}</Q> (בעוד <Q>{'f(0, 0) = 1'}</Q> ו-<Q>{'f > 0'}</Q> בכל מקום, <Q>{'inf f = 0'}</Q> לא מתקבל)
          </>
        )}
      </span>
    </>
  );

  const controls = (
    <>
      {offered.length > 1 && (
        <div class="group" role="group" aria-label="תחום ופונקציה">
          {offered.map((id) => (
            <Toggle key={id} label={PRESET_TAB[id]} on={st.preset === id} onChange={() => userSet({ preset: id })} />
          ))}
        </div>
      )}
      <Slider
        label="פרמטר השפה s"
        value={st.s}
        min={S_MIN}
        max={S_MAX}
        step={0.005}
        format={(v) => fmtNum(r3(v))}
        onChange={(v) => userSet({ s: r3(v) })}
      />
      {!pr.compact && (
        <Slider
          label="רדיוס הכדור R"
          value={st.R}
          min={R_MIN}
          max={R_MAX}
          step={0.1}
          format={(v) => fmtNum(r2(v))}
          onChange={(v) => userSet({ R: r2(v) })}
        />
      )}
    </>
  );

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: קיצון מוחלט בקבוצה קומפקטית ובתחום לא חסום. למעלה: התחום, קווי הגובה, נקודות קריטיות בפנים ונקודה נעה על השפה; למטה: הגרף של הפונקציה לאורך השפה מול קווים מקווקווים לערכים בפנים. גררו על המישור או השתמשו בחצים שמאלה וימינה. ${describe()}`}
      canvasRef={canvasRef}
      aspect={1 / 1.18}
      live={live}
      tasks={tasks}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      cursor="crosshair"
      onReset={() => {
        setSt(fresh(props));
        setLive('האיור אופס.');
      }}
      readout={readout}
      controls={controls}
    />
  );
}
