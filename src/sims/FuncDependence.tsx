/**
 * Lesson 7.7's figure: functional dependence and Jacobian rank in ℝ² → ℝ².
 *
 * Dual-panel live figure:
 * - Domain panel (left on desktop, top on mobile): the square [−1.5, 1.5]² with a Cartesian grid, a movable point
 *   p = (x, y) and the open ball B(p, δ) with concentric rings and radial spokes (and the singular locus where
 *   det J_f = 0, or a hollow ring at the origin when excluded).
 * - Image panel (right on desktop, bottom on mobile): the mapped grid under f = (f₁, f₂), the collapsed 1D target
 *   curve when rank ≡ 1, the image f(B(p, δ)) showing 1D collapse vs 2D area, and the image point f(p).
 *
 * Every value, Jacobian, determinant and rank comes from src/math/funcdependence.ts. Visual collapse of a finite
 * grid is evidence, never a proof; the theorems are proved in lesson 7.7. No animation.
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  DELTA_MAX,
  DELTA_MIN,
  DOMAIN_LIM,
  PRESETS,
  X_MAX,
  X_MIN,
  Y_MAX,
  Y_MIN,
  evaluateAt,
  fmtNum,
  mapPolyline,
  sampleBallBoundary,
  sampleBallWeb,
  sampleGrid,
  type PresetId,
} from '~/math/funcdependence';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo } from './core/canvas';
import { arrow, withAlpha } from './core/ink';
import { insetBox } from './core/plot';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

/** a left-to-right island inside Hebrew text (U+2066 … U+2069), with no-break spaces so it never wraps */
const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'parab-collapse': `בפונקציה ${ltr('(x + y, (x + y)²)')}: הזיזו את p לנקודה שבה ${ltr('u = x + y ≥ 1.2')} וראו ש-${ltr('rank J_f = 1')} וכל הכדור קורס לפרבולה.`,
  'drop-rank1': `בפונקציה ${ltr('(x, xy)')}: הציבו את p על הציר ${ltr('x = 0')} (שם ${ltr('rank J_f = 1')}), וראו שתמונת הכדור עדיין דו-ממדית.`,
  'indep-rank2': `בפונקציה ${ltr('(x + y, x² − y²)')}: מצאו נקודה עם ${ltr('|det J_f(p)| ≥ 2')} והגדילו את ${ltr('δ ≥ 0.3')} כדי לראות תחום דו-ממדי.`,
};

interface State {
  preset: PresetId;
  x: number;
  y: number;
  delta: number;
}

export interface FuncDependenceProps {
  id: string;
  preset?: PresetId;
  presets?: PresetId[];
  x?: number;
  y?: number;
  delta?: number;
  tasks?: string[];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r2 = (v: number) => Math.round(v * 100) / 100;
const num = (v: number) => (Number.isFinite(v) ? fmtNum(r2(v)) : '—');

function fresh(p: FuncDependenceProps): State {
  return {
    preset: p.preset && p.preset in PRESETS ? p.preset : 'parab',
    x: r2(clamp(typeof p.x === 'number' ? p.x : 0.4, X_MIN, X_MAX)),
    y: r2(clamp(typeof p.y === 'number' ? p.y : 0.3, Y_MIN, Y_MAX)),
    delta: r2(clamp(typeof p.delta === 'number' ? p.delta : 0.25, DELTA_MIN, DELTA_MAX)),
  };
}

const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{p.children}</bdi>
  </b>
);

interface BoxMap {
  box: { x: number; y: number; w: number; h: number };
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
  X: (v: number) => number;
  Y: (v: number) => number;
}

function makeBoxMap(
  outer: { x: number; y: number; w: number; h: number },
  xmin: number,
  xmax: number,
  ymin: number,
  ymax: number,
): BoxMap {
  const side = Math.min(outer.w, outer.h);
  const box = { x: outer.x + (outer.w - side) / 2, y: outer.y + (outer.h - side) / 2, w: side, h: side };
  const X = (v: number) => box.x + ((v - xmin) / (xmax - xmin)) * side;
  const Y = (v: number) => box.y + side - ((v - ymin) / (ymax - ymin)) * side;
  return { box, xmin, xmax, ymin, ymax, X, Y };
}

export default function FuncDependence(props: FuncDependenceProps) {
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');
  const domainMapRef = useRef<BoxMap | null>(null);
  const dragging = useRef(false);
  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const pr = PRESETS[s.preset];
  const ev = evaluateAt(s.preset, s.x, s.y);

  const grid = useMemo(() => sampleGrid(pr), [s.preset]);
  const collapsed = useMemo(() => (pr.collapsedCurve ? pr.collapsedCurve() : null), [s.preset]);

  /** Student-driven state change: evaluates and marks guided tasks. Text steps never call this. */
  const userSet = (patch: Partial<State>) => {
    const next = { ...s, ...patch };
    setS(next);
    const id = props.id;
    const ne = evaluateAt(next.preset, next.x, next.y);
    if (has('parab-collapse') && next.preset === 'parab' && next.x + next.y >= 1.2 - 1e-9) {
      markTask(`${id}:parab-collapse`);
    }
    if (has('drop-rank1') && next.preset === 'drop' && Math.abs(next.x) < 0.03) {
      markTask(`${id}:drop-rank1`);
    }
    if (has('indep-rank2') && next.preset === 'indep' && ne.valid && Math.abs(ne.det) >= 2 - 1e-9 && next.delta >= 0.3 - 1e-9) {
      markTask(`${id}:indep-rank2`);
    }
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          const next = { ...prev };
          if (typeof st.preset === 'string' && st.preset in PRESETS) next.preset = st.preset as PresetId;
          if (typeof st.x === 'number') next.x = r2(clamp(st.x, X_MIN, X_MAX));
          if (typeof st.y === 'number') next.y = r2(clamp(st.y, Y_MIN, Y_MAX));
          if (typeof st.delta === 'number') next.delta = r2(clamp(st.delta, DELTA_MIN, DELTA_MAX));
          return next;
        });
      }),
    [props.id],
  );

  const describe = () =>
    ev.valid
      ? `הפונקציה f(x,y) = ${pr.formula}. בנקודה p = (${num(s.x)}, ${num(s.y)}) התמונה היא (${num(ev.f[0])}, ${num(ev.f[1])}), הדטרמיננטה ${num(ev.det)}, הדרגה ${ev.rank}. ${ev.relation}.`
      : `הפונקציה f(x,y) = ${pr.formula}. הנקודה (${num(s.x)}, ${num(s.y)}) מחוץ לתחום ${pr.domain}.`;

  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 300);
    return () => clearTimeout(t);
  }, [s]);

  const drawPanelFrame = (
    ctx: CanvasRenderingContext2D,
    m: BoxMap,
    p: FrameInfo['palette'],
    title: string,
    xAxis: string,
    yAxis: string,
    ticksX: number[],
    ticksY: number[],
  ) => {
    const { box, X, Y } = m;
    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(box.x, box.y, box.w, box.h);
    ctx.fillStyle = p.ink2;
    ctx.font = `11px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const v of ticksX) {
      if (v >= m.xmin - 1e-6 && v <= m.xmax + 1e-6) ctx.fillText(fmtNum(v), X(v), box.y + box.h + 4);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const v of ticksY) {
      if (v >= m.ymin - 1e-6 && v <= m.ymax + 1e-6) ctx.fillText(fmtNum(v), box.x - 5, Y(v));
    }
    // panel title above box
    ctx.fillStyle = p.ink;
    ctx.font = `600 12px ${p.fontUi}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(title, box.x, box.y - 5, box.w);
    // axis tags
    ctx.fillStyle = p.ink3;
    ctx.font = `600 11px ${p.fontUi}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(xAxis, box.x + box.w - 4, Y(0) - 3);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(yAxis, X(0) + 4, box.y + 3);
    ctx.restore();
  };

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const stacked = view.w < 460;
    const gap = stacked ? 26 : 38;
    const padTop = stacked ? 44 : 26;

    const leftOuter = stacked
      ? insetBox({ x: 0, y: 0, w: view.w, h: (view.h - gap) / 2 }, { l: 30, r: 12, t: padTop, b: 20 })
      : insetBox({ x: 0, y: 0, w: (view.w - gap) / 2, h: view.h }, { l: 30, r: 6, t: padTop, b: 24 });
    const rightOuter = stacked
      ? insetBox({ x: 0, y: (view.h + gap) / 2, w: view.w, h: (view.h - gap) / 2 }, { l: 30, r: 12, t: 22, b: 22 })
      : insetBox({ x: (view.w + gap) / 2, y: 0, w: (view.w - gap) / 2, h: view.h }, { l: 30, r: 10, t: padTop, b: 24 });

    const dom = makeBoxMap(leftOuter, -DOMAIN_LIM, DOMAIN_LIM, -DOMAIN_LIM, DOMAIN_LIM);
    const img = makeBoxMap(rightOuter, pr.uRange[0], pr.uRange[1], pr.vRange[0], pr.vRange[1]);
    domainMapRef.current = dom;

    const ballBnd = sampleBallBoundary(s.x, s.y, s.delta, 96);
    const ballImgBnd = mapPolyline(pr, ballBnd);
    const web = sampleBallWeb(pr, s.x, s.y, s.delta, 3, 6);

    // ---------------- Left / Top panel: Domain (x, y)
    ctx.save();
    ctx.beginPath();
    ctx.rect(dom.box.x, dom.box.y, dom.box.w, dom.box.h);
    ctx.clip();

    // domain grid lines
    const gridCoords = [-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2];
    ctx.lineWidth = 1;
    for (const c of gridCoords) {
      ctx.strokeStyle = c === 0 ? p.rule : withAlpha(p.ink3, 0.35);
      ctx.beginPath();
      ctx.moveTo(dom.X(-DOMAIN_LIM), dom.Y(c));
      ctx.lineTo(dom.X(DOMAIN_LIM), dom.Y(c));
      ctx.stroke();
      ctx.strokeStyle = c === 0 ? p.rule : withAlpha(p.curve2, 0.28);
      ctx.beginPath();
      ctx.moveTo(dom.X(c), dom.Y(-DOMAIN_LIM));
      ctx.lineTo(dom.X(c), dom.Y(DOMAIN_LIM));
      ctx.stroke();
    }

    // singular locus where det J_f = 0 (for non-constant rank presets)
    if (s.preset === 'drop') {
      ctx.save();
      ctx.strokeStyle = p.pointOut;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(dom.X(0), dom.Y(-DOMAIN_LIM));
      ctx.lineTo(dom.X(0), dom.Y(DOMAIN_LIM));
      ctx.stroke();
      ctx.restore();
    } else if (s.preset === 'indep') {
      ctx.save();
      ctx.strokeStyle = p.pointOut;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(dom.X(-DOMAIN_LIM), dom.Y(DOMAIN_LIM));
      ctx.lineTo(dom.X(DOMAIN_LIM), dom.Y(-DOMAIN_LIM));
      ctx.stroke();
      ctx.restore();
    }

    // ball B(p, δ) fill + web + boundary
    const rPx = (s.delta / (2 * DOMAIN_LIM)) * dom.box.w;
    ctx.fillStyle = p.deltaBand;
    ctx.beginPath();
    ctx.arc(dom.X(s.x), dom.Y(s.y), rPx, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = withAlpha(p.delta, 0.45);
    ctx.lineWidth = 1;
    for (const seg of web.domainCurves) {
      ctx.beginPath();
      seg.forEach(([x, y], i) => (i ? ctx.lineTo(dom.X(x), dom.Y(y)) : ctx.moveTo(dom.X(x), dom.Y(y))));
      ctx.stroke();
    }

    ctx.strokeStyle = p.delta;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dom.X(s.x), dom.Y(s.y), rPx, 0, Math.PI * 2);
    ctx.stroke();

    // origin hollow ring when excluded
    if (pr.excludeOrigin) {
      ctx.beginPath();
      ctx.arc(dom.X(0), dom.Y(0), 4.5, 0, Math.PI * 2);
      ctx.fillStyle = p.paper;
      ctx.fill();
      ctx.strokeStyle = p.ink;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // movable point p
    ctx.beginPath();
    ctx.arc(dom.X(s.x), dom.Y(s.y), 5.5, 0, Math.PI * 2);
    ctx.fillStyle = ev.valid ? p.curve : p.pointOut;
    ctx.fill();
    ctx.strokeStyle = p.paper;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    drawPanelFrame(ctx, dom, p, `(x, y) ∈ ${pr.domain}`, 'x', 'y', [-1, 0, 1], [-1, 0, 1]);

    // ---------------- Arrow between panels
    if (!stacked) {
      const midY = dom.box.y + dom.box.h / 2;
      const x1 = dom.box.x + dom.box.w + 6;
      const x2 = img.box.x - 10;
      if (x2 - x1 > 12) {
        arrow(ctx, x1, midY, x2, midY, { color: p.ink2, width: 1.8, head: 8 });
        ctx.save();
        ctx.font = `600 12px ${p.fontUi}`;
        ctx.direction = 'ltr';
        ctx.fillStyle = p.ink;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText('f', (x1 + x2) / 2, midY - 6);
        ctx.restore();
      }
    }

    // ---------------- Right / Bottom panel: Image (u, v) = f(x, y)
    ctx.save();
    ctx.beginPath();
    ctx.rect(img.box.x, img.box.y, img.box.w, img.box.h);
    ctx.clip();

    // axes u = 0, v = 0
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(img.box.x, img.Y(0));
    ctx.lineTo(img.box.x + img.box.w, img.Y(0));
    ctx.moveTo(img.X(0), img.box.y);
    ctx.lineTo(img.X(0), img.box.y + img.box.h);
    ctx.stroke();

    // mapped Cartesian grid
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = withAlpha(p.ink3, 0.38);
    for (const seg of grid.horizontal) {
      ctx.beginPath();
      seg.forEach(([u, v], i) => (i ? ctx.lineTo(img.X(u), img.Y(v)) : ctx.moveTo(img.X(u), img.Y(v))));
      ctx.stroke();
    }
    ctx.strokeStyle = withAlpha(p.curve2, 0.32);
    for (const seg of grid.vertical) {
      ctx.beginPath();
      seg.forEach(([u, v], i) => (i ? ctx.lineTo(img.X(u), img.Y(v)) : ctx.moveTo(img.X(u), img.Y(v))));
      ctx.stroke();
    }

    // collapsed 1D target curve for dependent presets
    if (collapsed) {
      ctx.strokeStyle = withAlpha(p.limit, 0.55);
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      collapsed.forEach(([u, v], i) => (i ? ctx.lineTo(img.X(u), img.Y(v)) : ctx.moveTo(img.X(u), img.Y(v))));
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // image of ball B(p, δ): translucent fill when 2D, plus spiderweb curves and bold boundary/arc
    if (s.preset === 'indep' || s.preset === 'drop') {
      ctx.fillStyle = p.epsBand;
      for (const seg of ballImgBnd) {
        if (seg.length < 3) continue;
        ctx.beginPath();
        seg.forEach(([u, v], i) => (i ? ctx.lineTo(img.X(u), img.Y(v)) : ctx.moveTo(img.X(u), img.Y(v))));
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.strokeStyle = withAlpha(p.eps, 0.55);
    ctx.lineWidth = 1.2;
    for (const seg of web.imageCurves) {
      ctx.beginPath();
      seg.forEach(([u, v], i) => (i ? ctx.lineTo(img.X(u), img.Y(v)) : ctx.moveTo(img.X(u), img.Y(v))));
      ctx.stroke();
    }

    ctx.strokeStyle = p.eps;
    ctx.lineWidth = s.preset === 'parab' || s.preset === 'circle' ? 3.2 : 2.1;
    ctx.lineCap = 'round';
    for (const seg of ballImgBnd) {
      ctx.beginPath();
      seg.forEach(([u, v], i) => (i ? ctx.lineTo(img.X(u), img.Y(v)) : ctx.moveTo(img.X(u), img.Y(v))));
      ctx.stroke();
    }

    // image point f(p)
    if (ev.valid) {
      ctx.beginPath();
      ctx.arc(img.X(ev.f[0]), img.Y(ev.f[1]), 5.5, 0, Math.PI * 2);
      ctx.fillStyle = p.curve;
      ctx.fill();
      ctx.strokeStyle = p.paper;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.restore();

    const imgTicksX = s.preset === 'circle' ? [-1, 0, 1] : [-2, -1, 0, 1, 2];
    const imgTicksY = s.preset === 'parab' ? [0, 1, 2, 3, 4] : s.preset === 'circle' ? [-1, 0, 1] : [-2, -1, 0, 1, 2];
    drawPanelFrame(ctx, img, p, `(u, v) = ${pr.formula}`, 'u', 'v', imgTicksX, imgTicksY);
  };

  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: 1.9, worldHeight: 1.0, animate: false });
  useEffect(invalidate, [s, grid, collapsed]);

  const worldFromPointer = (e: PointerEvent): [number, number] | null => {
    const m = domainMapRef.current;
    if (!m) return null;
    const { box, xmin, xmax, ymin, ymax } = m;
    if (e.offsetX < box.x - 10 || e.offsetX > box.x + box.w + 10 || e.offsetY < box.y - 10 || e.offsetY > box.y + box.h + 10) {
      return null;
    }
    const x = xmin + ((e.offsetX - box.x) / box.w) * (xmax - xmin);
    const y = ymax - ((e.offsetY - box.y) / box.h) * (ymax - ymin);
    return [r2(clamp(x, X_MIN, X_MAX)), r2(clamp(y, Y_MIN, Y_MAX))];
  };

  const onPointerDown = (e: PointerEvent) => {
    const pt = worldFromPointer(e);
    if (!pt) return;
    dragging.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    userSet({ x: pt[0], y: pt[1] });
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!dragging.current) return;
    const pt = worldFromPointer(e);
    if (pt) userSet({ x: pt[0], y: pt[1] });
  };

  const onPointerUp = () => {
    dragging.current = false;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const step = 0.05;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      userSet({ x: r2(clamp(s.x + step, X_MIN, X_MAX)) });
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      userSet({ x: r2(clamp(s.x - step, X_MIN, X_MAX)) });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      userSet({ y: r2(clamp(s.y + step, Y_MIN, Y_MAX)) });
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      userSet({ y: r2(clamp(s.y - step, Y_MIN, Y_MAX)) });
    }
  };

  const offered = (props.presets ?? ['parab', 'circle', 'indep', 'drop']).filter((id) => id in PRESETS);

  const jacText = ev.valid
    ? `[[${num(ev.J[0][0])}, ${num(ev.J[0][1])}], [${num(ev.J[1][0])}, ${num(ev.J[1][1])}]]`
    : 'לא מוגדר';

  const readout = (
    <>
      <span data-readout="preset">
        <Q>{`f(x, y) = ${pr.formula}`}</Q>
      </span>
      <span data-readout="point">
        נקודה <Q>{`p = (${num(s.x)}, ${num(s.y)})`}</Q>, תמונה <Q>{ev.valid ? `f(p) = (${num(ev.f[0])}, ${num(ev.f[1])})` : 'מחוץ לתחום'}</Q>
      </span>
      <span data-readout="jacobian">
        <Q>{`J_f(p) = ${jacText}`}</Q> · <Q>{`det J_f(p) = ${num(ev.det)}`}</Q> · <Q>{`rank = ${ev.valid ? String(ev.rank) : '—'}`}</Q>
      </span>
      <span data-readout="relation">{ev.relation}</span>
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
      <Slider label="קואורדינטה x" value={s.x} min={X_MIN} max={X_MAX} step={0.05} format={(v) => fmtNum(r2(v))} onChange={(v) => userSet({ x: r2(v) })} />
      <Slider label="קואורדינטה y" value={s.y} min={Y_MIN} max={Y_MAX} step={0.05} format={(v) => fmtNum(r2(v))} onChange={(v) => userSet({ y: r2(v) })} />
      <Slider label="רדיוס הכדור δ" value={s.delta} min={DELTA_MIN} max={DELTA_MAX} step={0.05} format={(v) => fmtNum(r2(v))} onChange={(v) => userSet({ delta: r2(v) })} />
    </>
  );

  return (
    <SimShell
      fig={props.id}
      label={`איור חי דו-לוח: משמאל רשת בתחום (x,y), הנקודה p והכדור B(p,δ); מימין התמונה f(x,y) של הרשת ושל הכדור במישור (u,v). גררו על לוח התחום כדי להזיז את p; במקלדת השתמשו בחצים. ${describe()}`}
      canvasRef={canvasRef}
      aspect={1.65}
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
