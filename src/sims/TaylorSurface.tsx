/**
 * Lesson 6.1's live figure: multivariable Taylor approximation of f(x, y) around a base point a = (a₁, a₂).
 *
 * Upper panel: the square [a₁ − 1, a₁ + 1] × [a₂ − 1, a₂ + 1] shaded by f(x, y) − f(a), with solid level curves of f
 * and dashed level curves of P₂ (or P₁ when P₂ is hidden). The segment [a, a + h] is drawn from a to the draggable
 * endpoint a + h, with the Lagrange remainder point c₁ = a + θ₁ h (order 1) and c₂ = a + θ₂ h (order 2) marked on it.
 * For ln(1 + x + 2y), points outside the domain U = {1 + x + 2y > 0} are shaded out and the boundary line is dashed.
 *
 * Lower panel: the 1D restriction g(t) = f(a + t h) on t ∈ [0, 1], together with P₁(t h), P₂(t h), the cubic Lagrange
 * error envelope P₂(t h) ± (M₃/6)(t(|h₁| + |h₂|))³, and the error |f(a + h) − P₂(h)| at t = 1.
 *
 * All numbers come from src/math/taylor2d.ts. No animation; theme colours come solely from Palette.
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  H_MAX,
  H_MIN,
  PRESETS,
  evalG,
  evalP1,
  evalP2,
  evaluateStep,
  fmtNum,
  type PresetId,
} from '~/math/taylor2d';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo } from './core/canvas';
import { contourLines } from './core/contour';
import { withAlpha } from './core/ink';
import { drawAxes, drawCurve, insetBox, makePlot } from './core/plot';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

/** Left-to-right island inside Hebrew text (U+2066 … U+2069), with no-break spaces. */
const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'p2-beats-p1': `בפונקציה ${ltr('eˣ cos y')}: הפעילו את ${ltr('P₁')} ואת ${ltr('P₂')}, ובחרו צעד h עם ${ltr('‖h‖₂ ≥ 0.25')} שבו השגיאה ${ltr('|f − P₂|')} קטנה לפחות פי 5 מהשגיאה ${ltr('|f − P₁|')}.`,
  'small-error': `בפונקציה ${ltr('eˣ sin y')} (כש-${ltr('P₂')} מוצג): בחרו צעד שונה מאפס (${ltr('‖h‖₂ ≥ 0.05')}) שבו חסם לגרנז' המעוקב קטן מ-${ltr('0.01')}.`,
  'lagrange-shift': `בפונקציה ${ltr('ln(1 + x + 2y)')}: בחרו צעד h שמשאיר את הקטע ${ltr('[a, a+h]')} בתחום ושבו נקודת שארית לגרנז' מקיימת ${ltr('θ₁ > 0.4')}.`,
};

interface State {
  preset: PresetId;
  h1: number;
  h2: number;
  showP1: boolean;
  showP2: boolean;
}

export interface TaylorSurfaceProps {
  id: string;
  preset?: PresetId;
  presets?: PresetId[];
  h1?: number;
  h2?: number;
  showP1?: boolean;
  showP2?: boolean;
  tasks?: string[];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const snap = (v: number) => Math.round(v * 50) / 50; // step 0.02
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const fmt4 = (v: number) => {
  if (!Number.isFinite(v)) return '∞';
  if (Math.abs(v) < 1e-6) return '0';
  if (Math.abs(v) < 0.001) return v.toExponential(2);
  return fmtNum(Number(v.toPrecision(4)));
};

function fresh(p: TaylorSurfaceProps): State {
  return {
    preset: p.preset && p.preset in PRESETS ? p.preset : 'excos',
    h1: snap(clamp(typeof p.h1 === 'number' ? p.h1 : 0.6, H_MIN, H_MAX)),
    h2: snap(clamp(typeof p.h2 === 'number' ? p.h2 : 0.6, H_MIN, H_MAX)),
    showP1: typeof p.showP1 === 'boolean' ? p.showP1 : true,
    showP2: typeof p.showP2 === 'boolean' ? p.showP2 : false,
  };
}

const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{p.children}</bdi>
  </b>
);

export default function TaylorSurface(props: TaylorSurfaceProps) {
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');
  const planeRef = useRef<{ cx: number; cy: number; ppu: number; ax: number; ay: number } | null>(null);
  const dragging = useRef(false);
  const shade = useRef<HTMLCanvasElement | null>(null);

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const pr = PRESETS[s.preset];
  const [ax, ay] = pr.base;
  const res = useMemo(() => evaluateStep(pr, s.h1, s.h2), [s.preset, s.h1, s.h2]);

  // level curves of f, P₁, and P₂ over [a₁ − 1, a₁ + 1] × [a₂ − 1, a₂ + 1]
  const fLevels = useMemo(
    () =>
      contourLines(
        (x, y) => pr.f(x, y),
        { xmin: ax - 1, xmax: ax + 1, ymin: ay - 1, ymax: ay + 1 },
        { nx: 72, ny: 72, step: pr.contourStep, offset: 0, maxLevelsPerCell: 6 },
      ),
    [s.preset],
  );
  const p2Levels = useMemo(
    () =>
      contourLines(
        (x, y) => evalP2(pr, x - ax, y - ay),
        { xmin: ax - 1, xmax: ax + 1, ymin: ay - 1, ymax: ay + 1 },
        { nx: 64, ny: 64, step: pr.contourStep, offset: 0, maxLevelsPerCell: 6 },
      ),
    [s.preset],
  );
  const p1Levels = useMemo(
    () =>
      contourLines(
        (x, y) => evalP1(pr, x - ax, y - ay),
        { xmin: ax - 1, xmax: ax + 1, ymin: ay - 1, ymax: ay + 1 },
        { nx: 48, ny: 48, step: pr.contourStep, offset: 0, maxLevelsPerCell: 6 },
      ),
    [s.preset],
  );

  /** Student-driven state change: evaluates tasks. subscribeSteps never calls this. */
  const userSet = (patch: Partial<State>) => {
    const next = { ...s, ...patch };
    setS(next);
    const id = props.id;
    const P = PRESETS[next.preset];
    const ev = evaluateStep(P, next.h1, next.h2);
    if (
      has('p2-beats-p1') &&
      next.preset === 'excos' &&
      next.showP1 &&
      next.showP2 &&
      ev.inDomain &&
      ev.norm2 >= 0.25 - 1e-9 &&
      ev.err2 > 0 &&
      ev.err1 >= 5 * ev.err2
    ) {
      markTask(`${id}:p2-beats-p1`);
    }
    if (
      has('small-error') &&
      next.preset === 'exsin' &&
      next.showP2 &&
      ev.inDomain &&
      ev.norm2 >= 0.05 - 1e-9 &&
      ev.bound3 < 0.01
    ) {
      markTask(`${id}:small-error`);
    }
    if (
      has('lagrange-shift') &&
      next.preset === 'ln' &&
      ev.inDomain &&
      ev.theta1 !== null &&
      ev.theta1 > 0.4
    ) {
      markTask(`${id}:lagrange-shift`);
    }
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          const next = { ...prev };
          if (typeof st.preset === 'string' && st.preset in PRESETS) next.preset = st.preset as PresetId;
          if (typeof st.h1 === 'number') next.h1 = snap(clamp(st.h1, H_MIN, H_MAX));
          if (typeof st.h2 === 'number') next.h2 = snap(clamp(st.h2, H_MIN, H_MAX));
          if (typeof st.showP1 === 'boolean') next.showP1 = st.showP1;
          if (typeof st.showP2 === 'boolean') next.showP2 = st.showP2;
          return next;
        });
      }),
    [props.id],
  );

  const describe = () => {
    if (!res.inDomain) {
      return `הפונקציה ${pr.formula} סביב a=(${ax},${ay}), צעד h=(${fmtNum(s.h1)},${fmtNum(s.h2)}): הקטע [a, a+h] יוצא מהתחום, ולכן משפט טיילור אינו חל.`;
    }
    return `הפונקציה ${pr.formula} סביב a=(${ax},${ay}), צעד h=(${fmtNum(s.h1)},${fmtNum(s.h2)}). ערך הפונקציה ${fmt4(res.fVal)}, P1 שווה ${fmt4(res.p1Val)}, P2 שווה ${fmt4(res.p2Val)}, שגיאה ריבועית ${fmt4(res.err2)}, חסם לגרנז' ${fmt4(res.bound3)}${res.theta1 !== null ? `, θ1=${fmtNum(r3(res.theta1))}` : ''}.`;
  };

  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 300);
    return () => clearTimeout(t);
  }, [s]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 420;
    const splitY = view.h * 0.6;

    // ---------------- upper panel: 2D plane around base point a
    const outer = insetBox({ x: 0, y: 0, w: view.w, h: splitY }, { l: narrow ? 28 : 34, r: 10, t: narrow ? 46 : 10, b: 22 });
    const side = Math.min(outer.w, outer.h);
    const box = { x: outer.x + (outer.w - side) / 2, y: outer.y + (outer.h - side) / 2, w: side, h: side };
    const ppu = side / 2;
    const cx = box.x + side / 2;
    const cy = box.y + side / 2;
    planeRef.current = { cx, cy, ppu, ax, ay };
    const X = (x: number) => cx + (x - ax) * ppu;
    const Y = (y: number) => cy - (y - ay) * ppu;

    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x, box.y, box.w, box.h);
    ctx.clip();

    // value shading relative to f(a)
    const N = narrow ? 64 : 88;
    const off = (shade.current ??= document.createElement('canvas'));
    off.width = N;
    off.height = N;
    const oc = off.getContext('2d');
    const fa = pr.f(ax, ay);
    if (oc) {
      oc.clearRect(0, 0, N, N);
      for (let i = 0; i < N; i++) {
        for (let j = 0; j < N; j++) {
          const x = ax - 1 + (2 * (i + 0.5)) / N;
          const y = ay + 1 - (2 * (j + 0.5)) / N;
          if (!pr.inDomainPoint(x, y)) {
            oc.fillStyle = withAlpha(p.ink3, 0.28);
            oc.fillRect(i, j, 1, 1);
            continue;
          }
          const dv = pr.f(x, y) - fa;
          if (!Number.isFinite(dv) || dv === 0) continue;
          oc.fillStyle = withAlpha(dv > 0 ? p.pos : p.neg, 0.34 * Math.min(1, Math.abs(dv) / pr.scale));
          oc.fillRect(i, j, 1, 1);
        }
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, box.x, box.y, side, side);
      ctx.imageSmoothingEnabled = true;
    }

    // domain boundary line for ln(1 + x + 2y): 1 + x + 2y = 0 => y = -(1 + x)/2
    if (s.preset === 'ln') {
      ctx.save();
      ctx.strokeStyle = p.pointOut;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(X(-1), Y(0));
      ctx.lineTo(X(1), Y(-1));
      ctx.stroke();
      ctx.restore();
    }

    // level curves of f (solid)
    ctx.strokeStyle = p.ink2;
    ctx.lineWidth = 1.1;
    ctx.lineJoin = 'round';
    ctx.setLineDash([]);
    for (const c of fLevels) {
      ctx.beginPath();
      c.points.forEach(([x, y], idx) => (idx ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
      if (c.closed) ctx.closePath();
      ctx.stroke();
    }

    // level curves of active Taylor polynomial (dashed)
    const approxLevels = s.showP2 ? p2Levels : s.showP1 ? p1Levels : [];
    if (approxLevels.length > 0) {
      ctx.strokeStyle = s.showP2 ? p.curve2 : p.eps;
      ctx.lineWidth = 1.3;
      ctx.setLineDash([5, 4]);
      for (const c of approxLevels) {
        ctx.beginPath();
        c.points.forEach(([x, y], idx) => (idx ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
        if (c.closed) ctx.closePath();
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // axes through base point a
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(box.x, cy);
    ctx.lineTo(box.x + side, cy);
    ctx.moveTo(cx, box.y);
    ctx.lineTo(cx, box.y + side);
    ctx.stroke();

    // segment [a, a + h]
    const bx = ax + s.h1;
    const by = ay + s.h2;
    ctx.save();
    ctx.strokeStyle = res.inDomain ? p.curve : p.pointOut;
    ctx.lineWidth = 2.6;
    if (!res.inDomain) ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(X(ax), Y(ay));
    ctx.lineTo(X(bx), Y(by));
    ctx.stroke();
    ctx.restore();

    // Lagrange remainder points c₁ = a + θ₁ h (order 1 diamond) and c₂ = a + θ₂ h (order 2 ring)
    if (res.inDomain && res.c1) {
      const [c1x, c1y] = res.c1;
      const sx = X(c1x);
      const sy = Y(c1y);
      ctx.save();
      ctx.fillStyle = p.limit;
      ctx.strokeStyle = p.paper;
      ctx.lineWidth = 1.6;
      const r = 5.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy - r);
      ctx.lineTo(sx + r, sy);
      ctx.lineTo(sx, sy + r);
      ctx.lineTo(sx - r, sy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    if (res.inDomain && s.showP2 && res.c2) {
      const [c2x, c2y] = res.c2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(X(c2x), Y(c2y), 5.2, 0, 2 * Math.PI);
      ctx.fillStyle = p.paper;
      ctx.fill();
      ctx.strokeStyle = p.delta;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    }

    // base point a
    ctx.beginPath();
    ctx.arc(X(ax), Y(ay), 4.8, 0, 2 * Math.PI);
    ctx.fillStyle = p.ink;
    ctx.fill();
    ctx.strokeStyle = p.paper;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // target point a + h
    ctx.beginPath();
    ctx.arc(X(bx), Y(by), 5.6, 0, 2 * Math.PI);
    ctx.fillStyle = res.inDomain ? p.curve : p.pointOut;
    ctx.fill();
    ctx.strokeStyle = p.paper;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // short labels a, a+h, c₁
    ctx.save();
    ctx.font = `600 11px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = p.ink;
    ctx.fillText('a', X(ax) + 6, Y(ay) - 4);
    ctx.fillStyle = res.inDomain ? p.curve : p.pointOut;
    ctx.fillText('a+h', X(bx) + 7, Y(by) - 4);
    if (res.inDomain && res.c1 && res.norm2 > 0.14) {
      ctx.fillStyle = p.limit;
      ctx.fillText('c₁', X(res.c1[0]) + 7, Y(res.c1[1]) + 11);
    }
    ctx.restore();

    ctx.restore(); // end clip

    // plane frame and ticks
    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.strokeRect(box.x, box.y, box.w, box.h);
    ctx.fillStyle = p.ink2;
    ctx.font = `11px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const d of [-1, 0, 1]) ctx.fillText(fmtNum(ax + d), X(ax + d), box.y + side + 4);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const d of [-1, 0, 1]) ctx.fillText(fmtNum(ay + d), box.x - 5, Y(ay + d));
    ctx.restore();

    // legend inside upper panel (or above on narrow screens)
    ctx.save();
    ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const toolsW = 3 * 34 + 2 * 6 + 16;
    const lx = narrow ? 8 : box.x + 8;
    const ly = narrow ? 14 : box.y + 13;
    const room = narrow ? Math.max(60, view.w - toolsW - lx) : side - 16;
    const line1 = `f = ${pr.formula}   (a = (${ax}, ${ay}))`;
    const line2 = s.showP2 ? '— f   -- P₂   ◆ c₁   ○ c₂' : s.showP1 ? '— f   -- P₁   ◆ c₁' : '— f   ◆ c₁';
    if (!narrow) {
      const wText = Math.min(room, Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width));
      ctx.fillStyle = withAlpha(p.paper, 0.84);
      ctx.fillRect(lx - 4, ly - 9, wText + 8, 34);
    }
    ctx.fillStyle = p.ink;
    ctx.fillText(line1, lx, ly, room);
    ctx.fillStyle = s.showP2 ? p.curve2 : p.ink2;
    ctx.fillText(line2, lx, ly + 16, room);
    ctx.restore();

    // ---------------- lower panel: 1D slice g(t) = f(a + t h) vs P₁(t h) and P₂(t h)
    const box2 = insetBox({ x: 0, y: splitY, w: view.w, h: view.h - splitY }, { l: narrow ? 36 : 44, r: 14, t: narrow ? 24 : 14, b: 24 });

    // compute y-range from g, P₁, P₂ on [0, 1]
    let yMin = Infinity;
    let yMax = -Infinity;
    const addY = (v: number) => {
      if (!Number.isFinite(v)) return;
      if (v < yMin) yMin = v;
      if (v > yMax) yMax = v;
    };
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const gv = evalG(pr, s.h1, s.h2, t);
      if (Number.isFinite(gv) && Math.abs(gv) < 10) addY(gv);
      if (s.showP1) addY(evalP1(pr, t * s.h1, t * s.h2));
      if (s.showP2) addY(evalP2(pr, t * s.h1, t * s.h2));
    }
    if (!Number.isFinite(yMin) || !Number.isFinite(yMax)) {
      yMin = fa - 1;
      yMax = fa + 1;
    }
    const span = Math.max(0.25, yMax - yMin);
    const pad = span * 0.18;
    const plot = makePlot(
      box2,
      { min: 0, max: 1, ticks: [0, 0.25, 0.5, 0.75, 1], format: fmtNum },
      { min: yMin - pad, max: yMax + pad, ticks: narrow ? [yMin, (yMin + yMax) / 2, yMax].map(r3) : undefined },
    );
    drawAxes(ctx, plot, p);

    // shaded cubic Lagrange bound envelope P₂(t h) ± (M₃/6) t³ (|h₁| + |h₂|)³
    if (res.inDomain && s.showP2 && Number.isFinite(res.bound3)) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(box2.x, box2.y, box2.w, box2.h);
      ctx.clip();
      ctx.fillStyle = p.deltaBand;
      const M = 60;
      ctx.beginPath();
      for (let i = 0; i <= M; i++) {
        const t = i / M;
        const p2t = evalP2(pr, t * s.h1, t * s.h2);
        const env = Math.min(span * 1.5, res.bound3 * t * t * t);
        const px = plot.px(t);
        const py = plot.py(p2t + env);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      for (let i = M; i >= 0; i--) {
        const t = i / M;
        const p2t = evalP2(pr, t * s.h1, t * s.h2);
        const env = Math.min(span * 1.5, res.bound3 * t * t * t);
        ctx.lineTo(plot.px(t), plot.py(p2t - env));
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // curves on [0, 1]
    if (s.showP1) {
      drawCurve(ctx, plot, (t) => evalP1(pr, t * s.h1, t * s.h2), { color: p.eps, width: 1.8, dash: [6, 4], samples: 120 });
    }
    if (s.showP2) {
      drawCurve(ctx, plot, (t) => evalP2(pr, t * s.h1, t * s.h2), { color: p.curve2, width: 2.0, dash: [10, 4, 2, 4], samples: 160 });
    }
    drawCurve(ctx, plot, (t) => evalG(pr, s.h1, s.h2, t), { color: p.curve, width: 2.3, samples: 240 });

    // mark domain exit t* if ln leaves U
    if (!res.inDomain && s.preset === 'ln') {
      const sVal = s.h1 + 2 * s.h2;
      const tStar = sVal < 0 ? clamp(-1 / sVal, 0, 1) : 1;
      ctx.save();
      ctx.strokeStyle = p.pointOut;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(plot.px(tStar), box2.y);
      ctx.lineTo(plot.px(tStar), box2.y + box2.h);
      ctx.stroke();
      ctx.restore();
    }

    // mark θ₁ on the slice and the error segment at t = 1
    ctx.save();
    if (res.inDomain && res.theta1 !== null) {
      const tx = plot.px(res.theta1);
      const ty = plot.py(evalG(pr, s.h1, s.h2, res.theta1));
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = p.limit;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(tx, box2.y + box2.h);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = p.limit;
      ctx.beginPath();
      ctx.arc(tx, ty, 4.2, 0, 2 * Math.PI);
      ctx.fill();
    }
    if (res.inDomain && (s.showP2 || s.showP1)) {
      const approxEnd = s.showP2 ? res.p2Val : res.p1Val;
      const x1 = plot.px(1);
      const yf = plot.py(res.fVal);
      const yp = plot.py(approxEnd);
      ctx.strokeStyle = p.pointOut;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(x1, yf);
      ctx.lineTo(x1, yp);
      ctx.stroke();
      ctx.fillStyle = p.curve;
      ctx.beginPath();
      ctx.arc(x1, yf, 4, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = s.showP2 ? p.curve2 : p.eps;
      ctx.beginPath();
      ctx.arc(x1, yp, 4, 0, 2 * Math.PI);
      ctx.fill();
    }

    ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = p.curve;
    const lab = res.inDomain
      ? `g(t) = f(a + th)${s.showP1 ? '   P₁(th)' : ''}${s.showP2 ? '   P₂(th) ± B₃' : ''}`
      : 'g(t) = f(a + th)   [a, a+h] ⊄ U';
    if (narrow) ctx.fillText(lab, box2.x, box2.y - 11, box2.w);
    else ctx.fillText(lab, box2.x + 8, box2.y + 10, box2.w - 16);
    ctx.restore();
  };

  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: 1, worldHeight: 1.2, animate: false });
  useEffect(invalidate, [s, fLevels, p1Levels, p2Levels]);

  const stepFromPointer = (e: PointerEvent): [number, number] | null => {
    const pl = planeRef.current;
    if (!pl) return null;
    const x = pl.ax + (e.offsetX - pl.cx) / pl.ppu;
    const y = pl.ay + (pl.cy - e.offsetY) / pl.ppu;
    const h1 = x - pl.ax;
    const h2 = y - pl.ay;
    if (Math.abs(h1) > 1.05 || Math.abs(h2) > 1.05) return null;
    return [snap(clamp(h1, H_MIN, H_MAX)), snap(clamp(h2, H_MIN, H_MAX))];
  };

  const onPointerDown = (e: PointerEvent) => {
    const pt = stepFromPointer(e);
    if (!pt) return;
    dragging.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    userSet({ h1: pt[0], h2: pt[1] });
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging.current) return;
    const pt = stepFromPointer(e);
    if (pt) userSet({ h1: pt[0], h2: pt[1] });
  };
  const onPointerUp = () => {
    dragging.current = false;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      userSet({ h1: snap(clamp(s.h1 + 0.02, H_MIN, H_MAX)) });
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      userSet({ h1: snap(clamp(s.h1 - 0.02, H_MIN, H_MAX)) });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      userSet({ h2: snap(clamp(s.h2 + 0.02, H_MIN, H_MAX)) });
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      userSet({ h2: snap(clamp(s.h2 - 0.02, H_MIN, H_MAX)) });
    }
  };

  const offered = (props.presets ?? ['excos', 'exsin', 'ln', 'cubic']).filter((id): id is PresetId => id in PRESETS);

  const readout = (
    <>
      <span data-readout="preset">
        <Q>{`f(x, y) = ${pr.formula}`}</Q> בנקודה <Q>{`a = (${ax}, ${ay})`}</Q>;{' '}
        <Q>{`P₂(h) = ${pr.p2Formula}`}</Q>
      </span>
      <span data-readout="step">
        צעד <Q>{`h = (${fmtNum(s.h1)}, ${fmtNum(s.h2)})`}</Q> (<Q>{`‖h‖₂ = ${fmt4(res.norm2)}`}</Q>):{' '}
        {res.inDomain ? (
          <>
            <Q>{`f(a+h) = ${fmt4(res.fVal)}`}</Q>, <Q>{`P₁ = ${fmt4(res.p1Val)}`}</Q>, <Q>{`P₂ = ${fmt4(res.p2Val)}`}</Q>
          </>
        ) : (
          <>
            הקטע <Q>{'[a, a+h]'}</Q> יוצא מהתחום <Q>{'U'}</Q> — משפט טיילור אינו חל
          </>
        )}
      </span>
      {res.inDomain && (
        <>
          <span data-readout="error">
            שגיאות: <Q>{`|f − P₁| = ${fmt4(res.err1)}`}</Q>, <Q>{`|f − P₂| = ${fmt4(res.err2)}`}</Q>; חסם לגרנז' מעוקב:{' '}
            <Q>{`B₃ = ${fmt4(res.bound3)}`}</Q> (עם <Q>{`M₃ = ${fmt4(res.m3)}`}</Q>)
          </span>
          <span data-readout="lagrange">
            נקודת שארית לגרנז':{' '}
            {res.theta1 !== null ? (
              <>
                <Q>{`θ₁ = ${fmtNum(r3(res.theta1))}`}</Q> (<Q>{`c₁ = (${fmtNum(r3(res.c1![0]))}, ${fmtNum(r3(res.c1![1]))})`}</Q>)
                {s.showP2 && res.theta2 !== null && (
                  <>
                    {' · '}סדר 2: <Q>{`θ₂ = ${fmtNum(r3(res.theta2))}`}</Q>
                  </>
                )}
              </>
            ) : (
              'הצעד הוא אפס'
            )}
          </span>
        </>
      )}
    </>
  );

  const controls = (
    <>
      {offered.length > 1 && (
        <div class="group" role="group" aria-label="הפונקציה">
          {offered.map((id) => (
            <Toggle key={id} label={<bdi dir="ltr">{PRESETS[id].formula}</bdi>} on={s.preset === id} onChange={() => userSet({ preset: id })} />
          ))}
        </div>
      )}
      <div class="group" role="group" aria-label="קירובים מוצגים">
        <Toggle label={<bdi dir="ltr">P₁</bdi>} on={s.showP1} onChange={(v) => userSet({ showP1: v })} />
        <Toggle label={<bdi dir="ltr">P₂</bdi>} on={s.showP2} onChange={(v) => userSet({ showP2: v })} />
      </div>
      <Slider label="צעד h₁" value={s.h1} min={H_MIN} max={H_MAX} step={0.02} format={(v) => fmtNum(snap(v))} onChange={(v) => userSet({ h1: snap(v) })} />
      <Slider label="צעד h₂" value={s.h2} min={H_MIN} max={H_MAX} step={0.02} format={(v) => fmtNum(snap(v))} onChange={(v) => userSet({ h2: snap(v) })} />
    </>
  );

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: קווי הגובה של הפונקציה ושל פולינום טיילור שלה סביב נקודת הבסיס, הקטע [a, a+h] ונקודת שארית לגרנז' עליו, ולמטה החתך החד-ממדי g(t)=f(a+th) מול P1 ו-P2 וחסם השגיאה המעוקב. גררו על המישור כדי לשנות את הצעד h, או השתמשו בחצים במקלדת. ${describe()}`}
      canvasRef={canvasRef}
      aspect={1 / 1.2}
      live={live}
      tasks={tasks}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      cursor="crosshair"
      onReset={() => {
        setS(fresh(props));
        setLive('האיור אופס.');
      }}
      readout={readout}
      controls={controls}
    />
  );
}
