/**
 * Lesson 8.3 live figure: 2D vector field quiver + piecewise-smooth curve γ(t) +
 * moving point showing field vector F(γ(t)), velocity vector γ'(t), and signed
 * tangential projection, paired with a live plot of accumulated work W(u) and
 * the ML bound ±L(γ)·max‖F‖.
 *
 * All integrals, arc lengths, reparametrizations, and bounds come from src/math/line-integral.ts.
 * All canvas colours come from the theme Palette (tokens.css). Animation obeys motionAllowed().
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { scripted } from './core/scripted';
import {
  PRESETS,
  dot2,
  fmtNum,
  mlBound,
  norm2,
  normalizeCurve,
  sampleWorkCurve,
  type Box2,
  type PresetId,
  type Vec2,
} from '~/math/line-integral';
import { motionAllowed } from '~/progress/settings';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo, type Palette } from './core/canvas';
import { arrow, chevron, withAlpha } from './core/ink';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'reverse-sign': `בשדה הסיבובי ${ltr('(−y, x)')} על המעגל: הפעילו "היפוך כיוון" ובדקו שהעבודה הכוללת הופכת מ-${ltr('2π')} ל-${ltr('−2π')}.`,
  'warp-invariant': `הפעילו "מהירות משתנה" וראו שעקומת העבודה ${ltr('W(u)')} מתעקמת באמצע אך מסתיימת באותו ערך ${ltr('W(1)')}.`,
  'radial-zero': `עברו לשדה הרדיאלי ${ltr('(x, y)')} והזיזו את ${ltr('u')} מעבר ל-${ltr('0.5')}: השדה ניצב למשיק והעבודה נשארת ${ltr('0')}.`,
  'ml-equality': `השוו בין השדה הסיבובי (שוויון בחסם ${ltr('M·L')}) לבין שפת הריבוע (אי-שוויון חזק ${ltr('1 < 4')}).`,
};

interface State {
  preset: PresetId;
  /** Normalized progress along curve in [0, 1] */
  u: number;
  reversed: boolean;
  warped: boolean;
  showBound: boolean;
  playing: boolean;
}

export interface LineIntegralProps {
  id: string;
  preset?: PresetId;
  presets?: PresetId[];
  u?: number;
  reversed?: boolean;
  warped?: boolean;
  showBound?: boolean;
  tasks?: string[];
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const r2 = (x: number) => Math.round(x * 100) / 100;
const fmt2 = (x: number) => fmtNum(Math.abs(x) < 1e-6 ? 0 : Math.round(x * 100) / 100);
const fmt3 = (x: number) => fmtNum(Math.abs(x) < 1e-6 ? 0 : Math.round(x * 1000) / 1000);

function fresh(p: LineIntegralProps): State {
  const preset: PresetId = p.preset && p.preset in PRESETS ? p.preset : 'rotational';
  return {
    preset,
    u: r2(clamp(typeof p.u === 'number' ? p.u : 0.65, 0, 1)),
    reversed: Boolean(p.reversed),
    warped: Boolean(p.warped),
    showBound: Boolean(p.showBound),
    playing: false,
  };
}

const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{scripted(p.children)}</bdi>
  </b>
);

interface PanelMap {
  rect: { x: number; y: number; w: number; h: number };
  box: Box2;
  px: (x: number) => number;
  py: (y: number) => number;
}

function makePanel(rect: { x: number; y: number; w: number; h: number }, box: Box2): PanelMap {
  const sx = rect.w / (box.xmax - box.xmin);
  const sy = rect.h / (box.ymax - box.ymin);
  return {
    rect,
    box,
    px: (x) => rect.x + (x - box.xmin) * sx,
    py: (y) => rect.y + (box.ymax - y) * sy,
  };
}

function drawAxes(ctx: CanvasRenderingContext2D, pm: PanelMap, p: Palette) {
  const { rect, box, px, py } = pm;
  ctx.save();
  ctx.strokeStyle = p.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (box.ymin <= 0 && box.ymax >= 0) {
    ctx.moveTo(rect.x, py(0));
    ctx.lineTo(rect.x + rect.w, py(0));
  }
  if (box.xmin <= 0 && box.xmax >= 0) {
    ctx.moveTo(px(0), rect.y);
    ctx.lineTo(px(0), rect.y + rect.h);
  }
  ctx.stroke();
  ctx.restore();
}

function drawRtlHeader(
  ctx: CanvasRenderingContext2D,
  rect: { x: number; y: number; w: number; h: number },
  title: string,
  p: Palette,
  narrow: boolean,
  avoidTools = false,
) {
  ctx.save();
  ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = p.ink2;
  const inset = avoidTools ? 80 : 2;
  ctx.fillText(title, rect.x + rect.w - inset, rect.y - 5, Math.max(40, rect.w - inset - 4));
  ctx.restore();
}

export default function LineIntegral(props: LineIntegralProps) {
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');
  const seenMlPresets = useRef<Set<PresetId>>(new Set([fresh(props).preset]));
  const lastFrameT = useRef<number | null>(null);

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const pr = PRESETS[s.preset];

  const activeCurve = useMemo(
    () => normalizeCurve(pr.curve, { reversed: s.reversed, warped: s.warped }),
    [pr, s.reversed, s.warped],
  );
  const unwarpedCurve = useMemo(
    () => normalizeCurve(pr.curve, { reversed: s.reversed, warped: false }),
    [pr, s.reversed],
  );

  const workSamples = useMemo(() => sampleWorkCurve(pr.field, activeCurve, 160), [pr, activeCurve]);
  const refWorkSamples = useMemo(() => sampleWorkCurve(pr.field, unwarpedCurve, 160), [pr, unwarpedCurve]);
  const boundInfo = useMemo(() => mlBound(pr.field, activeCurve), [pr, activeCurve]);

  const evalU = s.u >= 1 ? 1 - 1e-9 : s.u;
  const pt = activeCurve.pos(evalU);
  const vel = activeCurve.vel(evalU);
  const fld = pr.field(pt[0], pt[1]);
  const speed = norm2(vel);
  const dotVal = dot2(fld, vel);
  const tangential = speed > 1e-12 ? dotVal / speed : 0;

  const sampleIdx = Math.min(workSamples.length - 1, Math.max(0, Math.round(s.u * (workSamples.length - 1))));
  const currentWork = workSamples[sampleIdx].w;
  const totalWork = workSamples[workSamples.length - 1].w;

  /** Student-driven state updates: checks and marks guided tasks. Text steps never call this. */
  const userSet = (patch: Partial<State>) => {
    const nextPreset: PresetId = patch.preset && patch.preset in PRESETS ? patch.preset : s.preset;
    const next: State = {
      ...s,
      ...patch,
      preset: nextPreset,
      u: r2(clamp(patch.u ?? s.u, 0, 1)),
    };
    if (patch.preset && patch.preset !== s.preset) {
      next.playing = false;
    }
    setS(next);
    const id = props.id;
    if (has('reverse-sign') && next.preset === 'rotational' && next.reversed) {
      markTask(`${id}:reverse-sign`);
    }
    if (has('warp-invariant') && next.warped) {
      markTask(`${id}:warp-invariant`);
    }
    if (has('radial-zero') && next.preset === 'radial' && next.u >= 0.5) {
      markTask(`${id}:radial-zero`);
    }
    if (has('ml-equality')) {
      seenMlPresets.current.add(next.preset);
      if (seenMlPresets.current.has('rotational') && seenMlPresets.current.has('square')) {
        markTask(`${id}:ml-equality`);
      }
    }
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          const preset: PresetId =
            typeof st.preset === 'string' && st.preset in PRESETS ? (st.preset as PresetId) : prev.preset;
          return {
            preset,
            u: typeof st.u === 'number' ? r2(clamp(st.u, 0, 1)) : prev.u,
            reversed: typeof st.reversed === 'boolean' ? st.reversed : prev.reversed,
            warped: typeof st.warped === 'boolean' ? st.warped : prev.warped,
            showBound: typeof st.showBound === 'boolean' ? st.showBound : prev.showBound,
            playing: false,
          };
        });
      }),
    [props.id],
  );

  const describe = () =>
    `${pr.label}, ${pr.formula}. התקדמות u = ${fmt2(s.u)}, כיוון ${s.reversed ? 'הפוך' : 'רגיל'}, מהירות ${
      s.warped ? 'משתנה' : 'אחידה'
    }. עבודה מצטברת ${fmt3(currentWork)}, עבודה כוללת ${fmt3(totalWork)}, חסם M·L = ${fmt3(boundInfo.bound)}.`;

  useEffect(() => {
    const timer = setTimeout(() => setLive(describe()), 250);
    return () => clearTimeout(timer);
  }, [s.preset, s.u, s.reversed, s.warped, s.showBound]);

  const draw = ({ ctx, view, palette: p, t }: FrameInfo) => {
    if (s.playing && motionAllowed()) {
      if (lastFrameT.current !== null) {
        const dt = t - lastFrameT.current;
        if (dt > 0.005) {
          const nextU = (s.u + dt * 0.22) % 1;
          setS((prev) => (prev.playing ? { ...prev, u: r2(nextU) } : prev));
        }
      }
      lastFrameT.current = t;
    } else {
      lastFrameT.current = null;
    }

    const narrow = view.w < 460;
    const gap = narrow ? 16 : 24;
    const topPad = narrow ? 28 : 30;
    const botPad = 24;
    const sidePad = narrow ? 10 : 14;
    const availH = view.h - topPad - botPad;
    const leftW = Math.min((view.w - 2 * sidePad - gap) * 0.52, availH);
    const leftRect = {
      x: sidePad,
      y: topPad + (availH - leftW) / 2,
      w: leftW,
      h: leftW,
    };
    const rightX = leftRect.x + leftRect.w + gap;
    const rightRect = {
      x: rightX,
      y: leftRect.y,
      w: Math.max(80, view.w - sidePad - rightX),
      h: leftW,
    };

    const fldPanel = makePanel(leftRect, pr.box);

    // Work plot vertical range: ensure bound fits if showBound is true
    let [wMin, wMax] = pr.workRange;
    if (s.showBound) {
      const m = Math.max(Math.abs(wMin), Math.abs(wMax), boundInfo.bound * 1.15);
      wMin = -m;
      wMax = m;
    }
    const workPanel = makePanel(rightRect, { xmin: 0, xmax: 1, ymin: wMin, ymax: wMax });

    /* ---- LEFT PANEL: 2D VECTOR FIELD + CURVE ---- */
    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(leftRect.x, leftRect.y, leftRect.w, leftRect.h);
    ctx.beginPath();
    ctx.rect(leftRect.x, leftRect.y, leftRect.w, leftRect.h);
    ctx.clip();

    drawAxes(ctx, fldPanel, p);

    // Vector field quiver
    const nx = 9;
    const ny = 9;
    const { xmin, xmax, ymin, ymax } = pr.box;
    const maxArrowWorld = ((xmax - xmin) / nx) * 0.72;
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < ny; j++) {
        const gx = xmin + ((i + 0.5) / nx) * (xmax - xmin);
        const gy = ymin + ((j + 0.5) / ny) * (ymax - ymin);
        const fv = pr.field(gx, gy);
        const mag = norm2(fv);
        if (mag < 1e-6) continue;
        const len = Math.min(maxArrowWorld, mag * pr.quiverScale);
        const dx = (fv[0] / mag) * len;
        const dy = (fv[1] / mag) * len;
        const x1 = fldPanel.px(gx - dx * 0.45);
        const y1 = fldPanel.py(gy - dy * 0.45);
        const x2 = fldPanel.px(gx + dx * 0.55);
        const y2 = fldPanel.py(gy + dy * 0.55);
        arrow(ctx, x1, y1, x2, y2, {
          color: p.ink3,
          width: 1.1,
          head: 5,
          alpha: 0.58,
        });
      }
    }

    // Full curve (faint)
    const curveN = 180;
    ctx.save();
    ctx.strokeStyle = withAlpha(p.curve, 0.35);
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= curveN; i++) {
      const [cx, cy] = activeCurve.pos(i / curveN);
      if (i) ctx.lineTo(fldPanel.px(cx), fldPanel.py(cy));
      else ctx.moveTo(fldPanel.px(cx), fldPanel.py(cy));
    }
    ctx.stroke();
    ctx.restore();

    // Traversed curve [0, u]
    if (s.u > 0) {
      const travN = Math.max(8, Math.round(curveN * s.u));
      ctx.save();
      ctx.strokeStyle = p.curve;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      for (let i = 0; i <= travN; i++) {
        const uu = (s.u * i) / travN;
        const [cx, cy] = activeCurve.pos(uu);
        if (i) ctx.lineTo(fldPanel.px(cx), fldPanel.py(cy));
        else ctx.moveTo(fldPanel.px(cx), fldPanel.py(cy));
      }
      ctx.stroke();
      ctx.restore();
    }

    // Orientation chevrons along the curve
    for (const cu of [0.22, 0.52, 0.82]) {
      const cp = activeCurve.pos(cu);
      const cv = activeCurve.vel(cu);
      const cm = norm2(cv);
      if (cm < 1e-6) continue;
      // Screen y is inverted relative to world y
      chevron(ctx, fldPanel.px(cp[0]), fldPanel.py(cp[1]), cv[0] / cm, -cv[1] / cm, 6, p.curve);
    }

    // Moving point & vectors at γ(u)
    const px0 = fldPanel.px(pt[0]);
    const py0 = fldPanel.py(pt[1]);
    const vecWorldScale = (xmax - xmin) * 0.16;

    // Velocity vector δ'(u): normalized by base span so warped speed visibly stretches/shrinks it
    const baseSpan = pr.curve.b - pr.curve.a;
    const velScaled: Vec2 = [vel[0] / baseSpan, vel[1] / baseSpan];
    const velMag = norm2(velScaled);
    if (velMag > 1e-6) {
      const capped = Math.min(velMag, 2.2) * vecWorldScale;
      const vx = (velScaled[0] / velMag) * capped;
      const vy = (velScaled[1] / velMag) * capped;
      const tx = fldPanel.px(pt[0] + vx);
      const ty = fldPanel.py(pt[1] + vy);
      arrow(ctx, px0, py0, tx, ty, { color: p.delta, width: 2.6, head: 8 });
      ctx.save();
      ctx.font = `700 12px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.fillStyle = p.delta;
      ctx.fillText(s.warped ? "δ'" : "γ'", tx + 5, ty - 4);
      ctx.restore();
    }

    // Field vector F(γ(u))
    const fldMag = norm2(fld);
    if (fldMag > 1e-6) {
      const capped = Math.min(fldMag, 2.0) * vecWorldScale;
      const fx = (fld[0] / fldMag) * capped;
      const fy = (fld[1] / fldMag) * capped;
      const ex = fldPanel.px(pt[0] + fx);
      const ey = fldPanel.py(pt[1] + fy);
      arrow(ctx, px0, py0, ex, ey, { color: p.eps, width: 2.6, head: 8 });
      ctx.save();
      ctx.font = `700 12px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.fillStyle = p.eps;
      ctx.fillText('F', ex + 5, ey + 11);
      ctx.restore();

      // Signed tangential projection of F onto unit tangent T
      if (speed > 1e-6 && Math.abs(tangential) > 1e-4) {
        const txDir = vel[0] / speed;
        const tyDir = vel[1] / speed;
        const projLen = clamp(tangential, -2.0, 2.0) * vecWorldScale;
        const jx = fldPanel.px(pt[0] + txDir * projLen);
        const jy = fldPanel.py(pt[1] + tyDir * projLen);
        arrow(ctx, px0, py0, jx, jy, {
          color: tangential >= 0 ? p.limit : p.pointOut,
          width: 3.4,
          head: 7,
          alpha: 0.9,
        });
      }
    }

    // Point dot γ(u)
    ctx.save();
    ctx.beginPath();
    ctx.arc(px0, py0, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = p.curve;
    ctx.fill();
    ctx.strokeStyle = p.paper;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.restore(); // end left clip

    /* ---- RIGHT PANEL: ACCUMULATED WORK W(u) ---- */
    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(rightRect.x, rightRect.y, rightRect.w, rightRect.h);
    ctx.beginPath();
    ctx.rect(rightRect.x, rightRect.y, rightRect.w, rightRect.h);
    ctx.clip();

    drawAxes(ctx, workPanel, p);

    // Optional ML bound lines ±L·max‖F‖
    if (s.showBound) {
      const bVal = boundInfo.bound;
      ctx.save();
      ctx.strokeStyle = p.eps;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      for (const yVal of [bVal, -bVal]) {
        const sy = workPanel.py(yVal);
        ctx.beginPath();
        ctx.moveTo(rightRect.x, sy);
        ctx.lineTo(rightRect.x + rightRect.w, sy);
        ctx.stroke();
      }
      ctx.font = `600 10px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.fillStyle = p.eps;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`+M·L = ${fmt2(bVal)}`, rightRect.x + 5, workPanel.py(bVal) - 2);
      ctx.textBaseline = 'top';
      ctx.fillText(`−M·L = ${fmt2(-bVal)}`, rightRect.x + 5, workPanel.py(-bVal) + 2);
      ctx.restore();
    }

    // Unwarped reference work curve (dashed) when warped speed is active
    if (s.warped) {
      ctx.save();
      ctx.strokeStyle = withAlpha(p.ink3, 0.7);
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      refWorkSamples.forEach((ptW, i) => {
        const sx = workPanel.px(ptW.u);
        const sy = workPanel.py(ptW.w);
        if (i) ctx.lineTo(sx, sy);
        else ctx.moveTo(sx, sy);
      });
      ctx.stroke();
      ctx.restore();
    }

    // Shaded fill under W(u) up to current u
    const zeroY = workPanel.py(0);
    if (sampleIdx > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(workPanel.px(0), zeroY);
      for (let i = 0; i <= sampleIdx; i++) {
        ctx.lineTo(workPanel.px(workSamples[i].u), workPanel.py(workSamples[i].w));
      }
      ctx.lineTo(workPanel.px(workSamples[sampleIdx].u), zeroY);
      ctx.closePath();
      ctx.fillStyle = withAlpha(currentWork >= 0 ? p.limit : p.pointOut, 0.16);
      ctx.fill();
      ctx.restore();
    }

    // Full work curve (faint)
    ctx.save();
    ctx.strokeStyle = withAlpha(p.curve, 0.35);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    workSamples.forEach((ptW, i) => {
      const sx = workPanel.px(ptW.u);
      const sy = workPanel.py(ptW.w);
      if (i) ctx.lineTo(sx, sy);
      else ctx.moveTo(sx, sy);
    });
    ctx.stroke();
    ctx.restore();

    // Traversed work curve [0, u]
    if (sampleIdx > 0) {
      ctx.save();
      ctx.strokeStyle = p.curve;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let i = 0; i <= sampleIdx; i++) {
        const sx = workPanel.px(workSamples[i].u);
        const sy = workPanel.py(workSamples[i].w);
        if (i) ctx.lineTo(sx, sy);
        else ctx.moveTo(sx, sy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Horizontal dotted line for total work W(1)
    const endY = workPanel.py(totalWork);
    ctx.save();
    ctx.strokeStyle = withAlpha(p.limit, 0.7);
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(rightRect.x, endY);
    ctx.lineTo(rightRect.x + rightRect.w, endY);
    ctx.stroke();
    ctx.restore();

    // Endpoint dot W(1) (hollow ring so it's distinct from current dot)
    ctx.save();
    ctx.beginPath();
    ctx.arc(workPanel.px(1) - 3, endY, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = p.paper;
    ctx.fill();
    ctx.strokeStyle = p.limit;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Current dot (u, W(u))
    const curX = workPanel.px(workSamples[sampleIdx].u);
    const curY = workPanel.py(currentWork);
    ctx.save();
    ctx.beginPath();
    ctx.arc(curX, curY, 4.8, 0, Math.PI * 2);
    ctx.fillStyle = p.curve;
    ctx.fill();
    ctx.strokeStyle = p.paper;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Value label near W(1) (left-aligned inside right panel so it stays clear of top-right SimShell buttons)
    ctx.save();
    ctx.font = `600 11px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.fillStyle = p.limit;
    ctx.textAlign = 'left';
    ctx.textBaseline = totalWork >= 0 ? 'top' : 'bottom';
    const labelY = clamp(endY + (totalWork >= 0 ? 5 : -5), rightRect.y + 14, rightRect.y + rightRect.h - 14);
    ctx.fillText(`W(1) = ${fmt2(totalWork)}`, rightRect.x + 6, labelY);
    ctx.restore();

    ctx.restore(); // end right clip

    // Panel borders & Hebrew headers
    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(leftRect.x, leftRect.y, leftRect.w, leftRect.h);
    ctx.strokeRect(rightRect.x, rightRect.y, rightRect.w, rightRect.h);
    ctx.restore();

    drawRtlHeader(ctx, leftRect, 'שדה וקטורי ומסילה', p, narrow);
    drawRtlHeader(ctx, rightRect, 'עבודה מצטברת W(u)', p, narrow, true);

    // Axis endpoint ticks (numbers only, LTR)
    ctx.save();
    ctx.font = `10px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.fillStyle = p.ink2;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(fmtNum(r2(pr.box.xmin)), leftRect.x, leftRect.y + leftRect.h + 4);
    ctx.textAlign = 'right';
    ctx.fillText(fmtNum(r2(pr.box.xmax)), leftRect.x + leftRect.w, leftRect.y + leftRect.h + 4);
    ctx.textAlign = 'left';
    ctx.fillText('u = 0', rightRect.x, rightRect.y + rightRect.h + 4);
    ctx.textAlign = 'right';
    ctx.fillText('u = 1', rightRect.x + rightRect.w, rightRect.y + rightRect.h + 4);
    ctx.restore();
  };

  const { canvasRef, invalidate } = useFigureCanvas(draw, {
    worldWidth: 1.7,
    worldHeight: 1,
    animate: s.playing,
  });
  useEffect(invalidate, [s]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const d = e.key === 'ArrowRight' ? 0.02 : -0.02;
      userSet({ u: r2(clamp(s.u + d, 0, 1)), playing: false });
    }
  };

  const offered = (props.presets ?? ['rotational', 'radial', 'parabola', 'square']).filter(
    (id): id is PresetId => id in PRESETS,
  );

  const exactSigned = s.reversed ? -pr.exactIntegral : pr.exactIntegral;

  const readout = (
    <>
      <span data-readout="preset">
        <Q>{pr.formula}</Q> {'·'} <Q>{pr.curveFormula}</Q>
      </span>
      <span data-readout="point">
        נקודה: <Q>{`γ = (${fmt2(pt[0])}, ${fmt2(pt[1])})`}</Q> {'·'} רכיב משיקי:{' '}
        <Q>{`F·T = ${fmt3(tangential)}`}</Q>
      </span>
      <span data-readout="work">
        עבודה מצטברת: <Q>{`W(${fmt2(s.u)}) = ${fmt3(currentWork)}`}</Q> {'·'} אינטגרל כולל:{' '}
        <Q>{`∫F·ds = ${fmt3(exactSigned)}`}</Q>
      </span>
      <span data-readout="bound">
        אורך: <Q>{`L = ${fmt3(boundInfo.length)}`}</Q> {'·'} <Q>{`max‖F‖ = ${fmt3(boundInfo.maxNorm)}`}</Q> {'·'} חסם{' '}
        <Q>{`M·L = ${fmt3(boundInfo.bound)}`}</Q>
      </span>
    </>
  );

  const controls = (
    <>
      {offered.length > 1 && (
        <div class="group" role="group" aria-label="בחירת שדה ומסילה">
          {offered.map((id) => (
            <Toggle
              key={id}
              label={PRESETS[id].label}
              on={s.preset === id}
              onChange={() => userSet({ preset: id })}
            />
          ))}
        </div>
      )}
      <div class="group" role="group" aria-label="פרמטריזציה ותצוגה">
        <Toggle
          label={
            <>
              היפוך כיוון (<bdi dir="ltr">γ⁻</bdi>)
            </>
          }
          on={s.reversed}
          onChange={(v) => userSet({ reversed: v })}
        />
        <Toggle label="מהירות משתנה" on={s.warped} onChange={(v) => userSet({ warped: v })} />
        <Toggle label="חסם M·L" on={s.showBound} onChange={(v) => userSet({ showBound: v })} />
        <Toggle
          label={s.playing ? 'עצירה' : 'הנפשה'}
          on={s.playing}
          onChange={(v) => userSet({ playing: v && motionAllowed() })}
        />
      </div>
      <Slider
        label="התקדמות לאורך המסילה (u)"
        value={s.u}
        min={0}
        max={1}
        step={0.01}
        format={(v) => fmt2(v)}
        onChange={(v) => userSet({ u: r2(v), playing: false })}
      />
    </>
  );

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: שדה וקטורי ומסילה במישור וגרף העבודה המצטברת. השתמשו במחוון או בחצים כדי להזיז את הנקודה לאורך המסילה. ${describe()}`}
      canvasRef={canvasRef}
      aspect={1.7}
      live={live}
      tasks={tasks}
      onKeyDown={onKeyDown}
      onReset={() => setS(fresh(props))}
      readout={readout}
      controls={controls}
    />
  );
}
