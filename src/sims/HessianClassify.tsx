/**
 * Lesson 6.4's figure: classifying critical points by the Hessian (Second Derivative Test).
 *
 * Upper panel: the zoomable square [−ρ, ρ]² around the critical point (0, 0), shaded by the value of f
 * (`pos` above 0, `neg` below 0), with level curves (solid positive, dashed negative) and a slice line
 * through the origin at angle θ.
 * Lower panel: along the slice t ↦ t·u(θ) for t ∈ [−ρ, ρ], plots the actual function f(t·u) (solid `curve`)
 * against the second-order Taylor quadratic approximation q(t) = ½ t² (uᵀ H_f(0) u) (dashed `curve2`).
 *
 * Shows visually:
 *  - For PD/ND Hessians with cubic perturbations, zooming in (small ρ) makes the quadratic dominate the o(‖h‖²)
 *    remainder uniformly in θ, while large ρ reveals that the extremum is only local.
 *  - For indefinite Hessians, rotating θ switches the sign of uᵀ H u between positive and negative.
 *  - For the three semidefinite presets sharing H(0) = diag(2, 0), rotating to θ = 90° collapses q(t) ≡ 0,
 *    leaving higher-order terms (+y⁴, −y⁴, +y³) to decide between strict minimum and saddle.
 *
 * Every number comes from src/math/hessian.ts. No animation.
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  PRESETS,
  PRESET_IDS,
  RHO_MAX,
  RHO_MIN,
  THETA_MAX,
  THETA_MIN,
  boxScale,
  det2,
  eigenvalues2,
  fmtNum,
  sliceCurvature,
  sliceQuad,
  sliceValue,
  thetaFromPoint,
  unitDir,
  type PresetId,
} from '~/math/hessian';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo } from './core/canvas';
import { contourLines } from './core/contour';
import { withAlpha } from './core/ink';
import { drawAxes, drawCurve, insetBox, makePlot } from './core/plot';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

/** Left-to-right island inside Hebrew text (U+2066 … U+2069), with no-break spaces so it never wraps. */
const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'zoom-pd': `בפונקציה ${ltr('x² + y² + x³')}: הקטינו את רדיוס החלון ρ עד ${ltr('ρ ≤ 0.3')} וראו איך הקירוב הריבועי שולט ליד הראשית.`,
  'saddle-neg': `בפונקציה ${ltr('x² − y² + x³')}: סובבו את זווית החתך θ לכיוון שבו העקמומיות שלילית (${ltr('uᵀHu < −1')}).`,
  'semi-null': `באחת משלוש הפונקציות החצי מוגדרות (${ltr('x² + y⁴')}, ${ltr('x² − y⁴')} או ${ltr('x² + y³')}): סובבו ל-${ltr('θ = 90°')}, שם הקירוב הריבועי מתאפס.`,
};

interface State {
  preset: PresetId;
  rho: number;
  theta: number;
}

export interface HessianClassifyProps {
  id: string;
  preset?: PresetId;
  presets?: PresetId[];
  rho?: number;
  theta?: number;
  tasks?: string[];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r2 = (v: number) => Math.round(v * 100) / 100;
const sig3 = (v: number) => (Number.isFinite(v) ? Number(v.toPrecision(3)) : v);
const num = (v: number) => fmtNum(Math.abs(v) < 1e-12 ? 0 : sig3(v));

function fresh(p: HessianClassifyProps): State {
  return {
    preset: p.preset && p.preset in PRESETS ? p.preset : 'pd-cubic',
    rho: r2(clamp(typeof p.rho === 'number' ? p.rho : 1.5, RHO_MIN, RHO_MAX)),
    theta: Math.round(clamp(typeof p.theta === 'number' ? p.theta : 0, THETA_MIN, THETA_MAX)),
  };
}

const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{p.children}</bdi>
  </b>
);

export default function HessianClassify(props: HessianClassifyProps) {
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');
  const planeRef = useRef<{ cx: number; cy: number; ppu: number; rho: number } | null>(null);
  const dragging = useRef(false);
  const shade = useRef<HTMLCanvasElement | null>(null);

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const pr = PRESETS[s.preset];
  const detH = det2(pr.H);
  const [lamMin, lamMax] = eigenvalues2(pr.H);
  const curv = sliceCurvature(pr.H, s.theta);
  const scale = useMemo(() => boxScale(pr, s.rho), [s.preset, s.rho]);

  const levels = useMemo(
    () =>
      contourLines(
        pr.f,
        { xmin: -s.rho, xmax: s.rho, ymin: -s.rho, ymax: s.rho },
        { nx: 72, ny: 72, step: scale / 6, offset: 0.5, maxLevelsPerCell: 6 },
      ),
    [s.preset, s.rho, scale],
  );

  /** Student-driven state update. Never called from subscribeSteps. */
  const userSet = (patch: Partial<State>) => {
    const next = { ...s, ...patch };
    setS(next);
    const id = props.id;
    const P = PRESETS[next.preset];
    const c = sliceCurvature(P.H, next.theta);
    if (has('zoom-pd') && next.preset === 'pd-cubic' && next.rho <= 0.3 + 1e-9) {
      markTask(`${id}:zoom-pd`);
    }
    if (has('saddle-neg') && next.preset === 'saddle-cubic' && c < -1) {
      markTask(`${id}:saddle-neg`);
    }
    if (
      has('semi-null') &&
      (next.preset === 'psd-min' || next.preset === 'psd-saddle4' || next.preset === 'psd-saddle3') &&
      Math.abs(c) < 0.05
    ) {
      markTask(`${id}:semi-null`);
    }
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          const next = { ...prev };
          if (typeof st.preset === 'string' && st.preset in PRESETS) next.preset = st.preset as PresetId;
          if (typeof st.rho === 'number') next.rho = r2(clamp(st.rho, RHO_MIN, RHO_MAX));
          if (typeof st.theta === 'number') next.theta = Math.round(clamp(st.theta, THETA_MIN, THETA_MAX));
          return next;
        });
      }),
    [props.id],
  );

  const describe = () =>
    `הפונקציה ${pr.formula}. ההסיאן בראשית ${pr.hebrewHessian} (דטרמיננטה ${num(detH)}). חלון ברדיוס ${fmtNum(s.rho)}, חתך בזווית ${s.theta} מעלות, עקמומיות ${num(curv)}. ${pr.hebrewVerdict}.`;

  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 300);
    return () => clearTimeout(t);
  }, [s]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 420;
    const splitY = view.h * 0.62;

    // ---------------- upper panel: contour map on [-ρ, ρ]²
    const outer = insetBox({ x: 0, y: 0, w: view.w, h: splitY }, { l: narrow ? 30 : 38, r: 10, t: narrow ? 46 : 10, b: 22 });
    const side = Math.min(outer.w, outer.h);
    const box = { x: outer.x + (outer.w - side) / 2, y: outer.y + (outer.h - side) / 2, w: side, h: side };
    const ppu = side / (2 * s.rho);
    const cx = box.x + side / 2;
    const cy = box.y + side / 2;
    planeRef.current = { cx, cy, ppu, rho: s.rho };
    const X = (x: number) => cx + x * ppu;
    const Y = (y: number) => cy - y * ppu;

    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x, box.y, box.w, box.h);
    ctx.clip();

    // shaded value field on offscreen canvas
    const N = narrow ? 68 : 92;
    const off = (shade.current ??= document.createElement('canvas'));
    off.width = N;
    off.height = N;
    const oc = off.getContext('2d');
    if (oc) {
      oc.clearRect(0, 0, N, N);
      for (let i = 0; i < N; i++) {
        for (let j = 0; j < N; j++) {
          const x = -s.rho + (2 * s.rho * (i + 0.5)) / N;
          const y = s.rho - (2 * s.rho * (j + 0.5)) / N;
          const v = pr.f(x, y);
          if (!Number.isFinite(v) || v === 0) continue;
          oc.fillStyle = withAlpha(v > 0 ? p.pos : p.neg, 0.42 * Math.min(1, Math.abs(v) / scale));
          oc.fillRect(i, j, 1, 1);
        }
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, box.x, box.y, side, side);
      ctx.imageSmoothingEnabled = true;
    }

    // level curves: solid for positive levels, dashed for negative
    ctx.lineWidth = 1;
    ctx.lineJoin = 'round';
    for (const c of levels) {
      ctx.strokeStyle = p.ink3;
      ctx.setLineDash(c.k < 0 ? [4, 3] : []);
      ctx.beginPath();
      c.points.forEach(([x, y], n) => (n ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
      if (c.closed) ctx.closePath();
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // coordinate axes
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(box.x, cy);
    ctx.lineTo(box.x + side, cy);
    ctx.moveTo(cx, box.y);
    ctx.lineTo(cx, box.y + side);
    ctx.stroke();

    // slice line through origin at angle θ for t ∈ [-ρ, ρ]
    const [ux, uy] = unitDir(s.theta);
    const pxNeg = X(-s.rho * ux);
    const pyNeg = Y(-s.rho * uy);
    const pxPos = X(s.rho * ux);
    const pyPos = Y(s.rho * uy);

    ctx.strokeStyle = p.curve;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(pxNeg, pyNeg);
    ctx.lineTo(pxPos, pyPos);
    ctx.stroke();

    // marker at +ρ·u(θ) to indicate positive t direction
    ctx.fillStyle = p.curve;
    ctx.beginPath();
    ctx.arc(pxPos, pyPos, 4, 0, 2 * Math.PI);
    ctx.fill();

    // critical point at (0, 0)
    ctx.beginPath();
    ctx.arc(cx, cy, 4.8, 0, 2 * Math.PI);
    ctx.fillStyle = p.limit;
    ctx.fill();
    ctx.strokeStyle = p.paper;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    // frame and ticks (-ρ, 0, ρ)
    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.strokeRect(box.x, box.y, box.w, box.h);
    ctx.fillStyle = p.ink2;
    ctx.font = `11px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const v of [-s.rho, 0, s.rho]) ctx.fillText(fmtNum(r2(v)), X(v), box.y + side + 4);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const v of [-s.rho, 0, s.rho]) ctx.fillText(fmtNum(r2(v)), box.x - 5, Y(v));
    ctx.restore();

    // legend for upper panel
    ctx.save();
    ctx.font = `600 ${narrow ? 11 : 13}px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const toolsW = 2 * 34 + 6 + 16;
    const line1 = `f = ${pr.formula}`;
    const line2 = `ρ = ${fmtNum(s.rho)},  θ = ${s.theta}°`;
    const lx = narrow ? 8 : box.x + 8;
    const ly = narrow ? 14 : box.y + 14;
    const room = narrow ? Math.max(60, view.w - toolsW - lx) : side - 16;
    if (!narrow) {
      const wText = Math.min(room, Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width));
      ctx.fillStyle = withAlpha(p.paper, 0.84);
      ctx.fillRect(lx - 4, ly - 10, wText + 8, 38);
    }
    ctx.fillStyle = p.ink;
    ctx.fillText(line1, lx, ly, room);
    ctx.fillStyle = p.curve;
    ctx.fillText(line2, lx, ly + 18, room);
    ctx.restore();

    // ---------------- lower panel: f(t u) vs ½ t² (uᵀ H u) on [-ρ, ρ]
    const box2 = insetBox(
      { x: 0, y: splitY, w: view.w, h: view.h - splitY },
      { l: narrow ? 40 : 48, r: 12, t: narrow ? 22 : 14, b: 24 },
    );

    let minV = 0;
    let maxV = 0;
    for (let i = 0; i <= 120; i++) {
      const t = -s.rho + (2 * s.rho * i) / 120;
      const vf = sliceValue(pr, s.theta, t);
      const vq = sliceQuad(pr, s.theta, t);
      if (vf < minV) minV = vf;
      if (vf > maxV) maxV = vf;
      if (vq < minV) minV = vq;
      if (vq > maxV) maxV = vq;
    }
    const span = Math.max(maxV - minV, 1e-4);
    const yHi = Math.max(maxV, 0.25 * span) * 1.18;
    const yLo = -Math.max(-minV, 0.25 * span) * 1.18;

    const xTicks = narrow ? [-s.rho, 0, s.rho].map(r2) : [-s.rho, -s.rho / 2, 0, s.rho / 2, s.rho].map(r2);
    const yTicks = [yLo * 0.8, 0, yHi * 0.8].map((v) => sig3(v));

    const plot = makePlot(
      box2,
      { min: -s.rho, max: s.rho, ticks: xTicks, format: fmtNum },
      { min: yLo, max: yHi, ticks: yTicks, format: (v) => (Math.abs(v) < 1e-12 ? '0' : fmtNum(sig3(v))) },
    );
    drawAxes(ctx, plot, p);

    // emphasize y = 0 and t = 0 reference lines
    ctx.save();
    ctx.strokeStyle = p.ink3;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(box2.x, plot.py(0));
    ctx.lineTo(box2.x + box2.w, plot.py(0));
    ctx.stroke();
    ctx.strokeStyle = p.rule;
    ctx.beginPath();
    ctx.moveTo(plot.px(0), box2.y);
    ctx.lineTo(plot.px(0), box2.y + box2.h);
    ctx.stroke();
    ctx.restore();

    // quadratic approximation ½ hᵀ H h (dashed)
    drawCurve(ctx, plot, (t) => sliceQuad(pr, s.theta, t), {
      color: p.curve2,
      width: 2.0,
      dash: [6, 4],
      samples: 240,
    });

    // actual function slice f(t u) (solid)
    drawCurve(ctx, plot, (t) => sliceValue(pr, s.theta, t), {
      color: p.curve,
      width: 2.4,
      samples: 240,
    });

    // dot at critical point (0, 0)
    ctx.save();
    ctx.beginPath();
    ctx.arc(plot.px(0), plot.py(0), 4.5, 0, 2 * Math.PI);
    ctx.fillStyle = p.limit;
    ctx.fill();

    // lower panel legend
    ctx.font = `600 ${narrow ? 10.5 : 12}px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const ly2 = narrow ? box2.y - 11 : box2.y + 10;
    const lx2 = narrow ? box2.x : box2.x + 8;
    const l1 = '— f(t·u)';
    const l2 = '--- ½hᵀHh';
    ctx.fillStyle = p.curve;
    ctx.fillText(l1, lx2, ly2);
    const w1 = ctx.measureText(l1).width;
    ctx.fillStyle = p.curve2;
    ctx.fillText(l2, lx2 + w1 + 12, ly2);
    ctx.restore();
  };

  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: 1, worldHeight: 1.2, animate: false });
  useEffect(invalidate, [s, levels]);

  const worldFromPointer = (e: PointerEvent): [number, number] | null => {
    const pl = planeRef.current;
    if (!pl) return null;
    const x = (e.offsetX - pl.cx) / pl.ppu;
    const y = (pl.cy - e.offsetY) / pl.ppu;
    if (Math.abs(x) > pl.rho * 1.05 || Math.abs(y) > pl.rho * 1.05) return null;
    return [x, y];
  };

  const fromPoint = (pt: [number, number]) => {
    const [x, y] = pt;
    if (Math.hypot(x, y) < 1e-4) return;
    userSet({ theta: thetaFromPoint(x, y) });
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
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const d = e.key === 'ArrowRight' ? 5 : -5;
      userSet({ theta: clamp(s.theta + d, THETA_MIN, THETA_MAX) });
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const d = e.key === 'ArrowUp' ? 0.05 : -0.05;
      userSet({ rho: r2(clamp(s.rho + d, RHO_MIN, RHO_MAX)) });
    }
  };

  const offered = (props.presets ?? PRESET_IDS).filter((id) => id in PRESETS);
  const fAtRho = sliceValue(pr, s.theta, s.rho);
  const qAtRho = sliceQuad(pr, s.theta, s.rho);
  const fAtNegRho = sliceValue(pr, s.theta, -s.rho);

  const readout = (
    <>
      <span data-readout="preset">
        <Q>{`f = ${pr.formula}`}</Q>
      </span>
      <span data-readout="hessian">
        הסיאן בראשית: {pr.hebrewHessian} (<Q>{`det H = ${num(detH)}`}</Q>, <Q>{`λ = ${num(lamMin)}, ${num(lamMax)}`}</Q>)
      </span>
      <span data-readout="slice">
        חלון <Q>{`ρ = ${fmtNum(s.rho)}`}</Q>, זווית <Q>{`θ = ${s.theta}°`}</Q>, עקמומיות <Q>{`uᵀHu = ${num(curv)}`}</Q>; בקצוות:{' '}
        <Q>{`f(−ρu) = ${num(fAtNegRho)}`}</Q>, <Q>{`f(ρu) = ${num(fAtRho)}`}</Q>, <Q>{`q(ρu) = ${num(qAtRho)}`}</Q>
      </span>
      <span data-readout="verdict">סיווג הראשית: {pr.hebrewVerdict}</span>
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
      <Slider
        label="רדיוס החלון ρ"
        value={s.rho}
        min={RHO_MIN}
        max={RHO_MAX}
        step={0.05}
        format={(v) => fmtNum(r2(v))}
        onChange={(v) => userSet({ rho: r2(v) })}
      />
      <Slider
        label="זווית החתך θ"
        value={s.theta}
        min={THETA_MIN}
        max={THETA_MAX}
        step={5}
        format={(v) => `${Math.round(v)}°`}
        onChange={(v) => userSet({ theta: Math.round(v) })}
      />
    </>
  );

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: קווי גובה של פונקציה ליד נקודה קריטית בראשית בחלון הניתן להגדלה והקטנה, וחתך לאורך כיוון θ המשווה בין הפונקציה לבין הקירוב הריבועי של טיילור. גררו על המישור לבחירת זווית החתך; במקלדת, חצים ימינה ושמאלה לשינוי הזווית ולמעלה ולמטה לשינוי הרדיוס. ${describe()}`}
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
