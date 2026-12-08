/**
 * Lesson 7.1's live figure: the Inverse Function Theorem — domain vs. image, local linearity,
 * singular points (det J = 0), local injectivity on B(a, δ), and global non-injectivity (a' ≠ a with F(a') = F(a)).
 *
 * Left panel:
 *   - 2D presets (polar, square, exp): domain grid + point a + neighborhood ball B(a, δ) + optional second preimage a'
 *     sharing the same image F(a') = F(a). Dragging moves a.
 *   - 1D preset (cube, f(x) = x³): graph of y = x³ with point (a, a³), neighborhood (a − δ, a + δ), and tangent line.
 * Right panel:
 *   - 2D presets: mapped grid F(grid) + exact image F(B(a, δ)) + linear approximation F(a) + J_F(a)(B(0, δ)).
 *   - 1D preset: graph of the global inverse x = ∛y with point (a³, a) and tangent line (vertical at y = 0).
 *
 * Every Jacobian, determinant, inverse matrix, and injectivity threshold comes in closed form from src/math/inversemap.ts.
 * No animation. All canvas colours come from the theme Palette.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import {
  PRESETS,
  det2,
  fmtMat2,
  fmtNum,
  isBallInjective,
  sampleBallBoundary,
  type Box2,
  type PresetId,
  type Vec2,
} from '~/math/inversemap';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo, type Palette } from './core/canvas';
import { withAlpha } from './core/ink';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'shrink-injective': `בהעתקה ${ltr('F(x, y) = (x² − y², 2xy)')} בנקודה ${ltr('a ≠ 0')}: כווצו את ${ltr('δ')} כך ש-${ltr('F')} חד-חד-ערכית על ${ltr('B(a, δ)')}.`,
  singular: `בהעתקה ${ltr('F(x, y) = (x² − y², 2xy)')}: הזיזו את ${ltr('a')} לנקודה סינגולרית שבה ${ltr('det J_F(a) = 0')}.`,
  'exp-noninj': `באקספוננט ${ltr('F(x, y) = (eˣ cos y, eˣ sin y)')}: הציגו מקור שני ${ltr("a' ≠ a")} עם ${ltr("F(a') = F(a)")} (או הגדילו את ${ltr('δ')} מעל ${ltr('π')}), ושימו לב ש-${ltr('det J_F(a) > 0')}.`,
  'polar-det': `בהעתקה הקוטבית ${ltr('P(r, θ)')}: כוונו את ${ltr('r = 2')} ובדקו ש-${ltr('det J_P = 2')} ו-${ltr('det J_{P⁻¹} = 0.5')}.`,
  'cube-zero': `בפונקציה ${ltr('f(x) = x³')}: הזיזו את ${ltr('a')} ל-${ltr('0')} וראו ש-${ltr('f')} הפיכה על כל ${ltr('ℝ')} למרות ש-${ltr("f'(0) = 0")}.`,
};

interface State {
  preset: PresetId;
  u: number;
  v: number;
  delta: number;
  showSecond: boolean;
  showLinear: boolean;
}

export interface InverseMapProps {
  id: string;
  preset?: PresetId;
  presets?: PresetId[];
  u?: number;
  v?: number;
  delta?: number;
  showSecond?: boolean;
  showLinear?: boolean;
  tasks?: string[];
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const r2 = (x: number) => Math.round(x * 100) / 100;
const sig3 = (x: number) => (Number.isFinite(x) ? Number(x.toPrecision(3)) : x);
const num = (x: number) => fmtNum(Math.abs(x) < 1e-9 ? 0 : sig3(x));

function fresh(p: InverseMapProps): State {
  const preset: PresetId = p.preset && p.preset in PRESETS ? p.preset : 'square';
  const pr = PRESETS[preset];
  return {
    preset,
    u: r2(clamp(typeof p.u === 'number' ? p.u : pr.defaults.u, pr.uRange[0], pr.uRange[1])),
    v: r2(clamp(typeof p.v === 'number' ? p.v : pr.defaults.v, pr.vRange[0], pr.vRange[1])),
    delta: r2(clamp(typeof p.delta === 'number' ? p.delta : pr.defaults.delta, pr.deltaRange[0], pr.deltaRange[1])),
    showSecond: Boolean(p.showSecond),
    showLinear: p.showLinear !== false,
  };
}

const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{p.children}</bdi>
  </b>
);

interface PanelMap {
  rect: { x: number; y: number; w: number; h: number };
  box: Box2;
  px: (x: number) => number;
  py: (y: number) => number;
  wx: (sx: number) => number;
  wy: (sy: number) => number;
}

function makePanel(rect: { x: number; y: number; w: number; h: number }, box: Box2): PanelMap {
  const sx = rect.w / (box.xmax - box.xmin);
  const sy = rect.h / (box.ymax - box.ymin);
  return {
    rect,
    box,
    px: (x) => rect.x + (x - box.xmin) * sx,
    py: (y) => rect.y + (box.ymax - y) * sy,
    wx: (x) => box.xmin + (x - rect.x) / sx,
    wy: (y) => box.ymax - (y - rect.y) / sy,
  };
}

function drawPanelAxes(ctx: CanvasRenderingContext2D, pm: PanelMap, p: Palette) {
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

function drawPanelHeader(ctx: CanvasRenderingContext2D, rect: { x: number; y: number; w: number; h: number }, title: string, p: Palette, narrow: boolean) {
  ctx.save();
  ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = p.ink2;
  ctx.fillText(title, rect.x + 2, rect.y - 4, rect.w - 4);
  ctx.restore();
}

function drawPointDot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, stroke: string) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

export default function InverseMap(props: InverseMapProps) {
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');
  const domainPanelRef = useRef<PanelMap | null>(null);
  const dragging = useRef(false);

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const pr = PRESETS[s.preset];
  const fa = pr.evalMap(s.u, s.v);
  const J = pr.jacobian(s.u, s.v);
  const det = pr.det(s.u, s.v);
  const Jinv = pr.invJacobian(s.u, s.v);
  const partner = pr.secondPreimage(s.u, s.v);
  const maxD = pr.maxInjectiveDelta(s.u, s.v);
  const injective = isBallInjective(pr, s.u, s.v, s.delta);

  /** Student-driven state updates: checks and marks guided tasks. Text steps never call this. */
  const userSet = (patch: Partial<State>, resetCoordsForPreset = false) => {
    const nextPreset: PresetId = patch.preset && patch.preset in PRESETS ? patch.preset : s.preset;
    const np = PRESETS[nextPreset];
    const base = resetCoordsForPreset
      ? { ...s, preset: nextPreset, u: np.defaults.u, v: np.defaults.v, delta: np.defaults.delta }
      : { ...s, ...patch, preset: nextPreset };
    const next: State = {
      ...base,
      ...patch,
      preset: nextPreset,
      u: r2(clamp(patch.u ?? base.u, np.uRange[0], np.uRange[1])),
      v: r2(clamp(patch.v ?? base.v, np.vRange[0], np.vRange[1])),
      delta: r2(clamp(patch.delta ?? base.delta, np.deltaRange[0], np.deltaRange[1])),
    };
    setS(next);
    const id = props.id;
    const d = np.det(next.u, next.v);
    if (
      has('shrink-injective') &&
      next.preset === 'square' &&
      Math.hypot(next.u, next.v) > 0.05 &&
      isBallInjective(np, next.u, next.v, next.delta)
    ) {
      markTask(`${id}:shrink-injective`);
    }
    if (has('singular') && next.preset === 'square' && Math.abs(d) < 1e-6) {
      markTask(`${id}:singular`);
    }
    if (has('exp-noninj') && next.preset === 'exp' && (next.showSecond || next.delta > Math.PI)) {
      markTask(`${id}:exp-noninj`);
    }
    if (has('polar-det') && next.preset === 'polar' && Math.abs(next.u - 2) < 1e-6) {
      markTask(`${id}:polar-det`);
    }
    if (has('cube-zero') && next.preset === 'cube' && Math.abs(next.u) < 1e-6) {
      markTask(`${id}:cube-zero`);
    }
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          const preset: PresetId = typeof st.preset === 'string' && st.preset in PRESETS ? (st.preset as PresetId) : prev.preset;
          const np = PRESETS[preset];
          const switched = preset !== prev.preset;
          const uRaw = typeof st.u === 'number' ? st.u : switched ? np.defaults.u : prev.u;
          const vRaw = typeof st.v === 'number' ? st.v : switched ? np.defaults.v : prev.v;
          const dRaw = typeof st.delta === 'number' ? st.delta : switched ? np.defaults.delta : prev.delta;
          return {
            preset,
            u: r2(clamp(uRaw, np.uRange[0], np.uRange[1])),
            v: r2(clamp(vRaw, np.vRange[0], np.vRange[1])),
            delta: r2(clamp(dRaw, np.deltaRange[0], np.deltaRange[1])),
            showSecond: typeof st.showSecond === 'boolean' ? st.showSecond : prev.showSecond,
            showLinear: typeof st.showLinear === 'boolean' ? st.showLinear : prev.showLinear,
          };
        });
      }),
    [props.id],
  );

  const describe = () => {
    if (pr.dim === 1) {
      return `הפונקציה ${pr.formula}. בנקודה a = ${num(s.u)}: f(a) = ${num(fa[0])}, f'(a) = ${num(det)}. ${
        Jinv ? `נגזרת ההופכית ב-${num(fa[0])} היא ${num(Jinv[0][0])}.` : 'f\'(0) = 0: ההופכית ∛y רציפה אך אינה גזירה באפס.'
      }`;
    }
    return `ההעתקה ${pr.formula}. בנקודה a = (${num(s.u)}, ${num(s.v)}): F(a) = (${num(fa[0])}, ${num(fa[1])}), det J_F(a) = ${num(det)}. ${
      injective ? `על הכדור ברדיוס δ = ${num(s.delta)} ההעתקה חד-חד-ערכית.` : `על הכדור ברדיוס δ = ${num(s.delta)} ההעתקה אינה חד-חד-ערכית.`
    }`;
  };

  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 250);
    return () => clearTimeout(t);
  }, [s]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 460;
    const gap = narrow ? 14 : 22;
    const topPad = narrow ? 46 : 28;
    const botPad = 24;
    const sidePad = narrow ? 10 : 14;
    const halfW = (view.w - 2 * sidePad - gap) / 2;
    const availH = view.h - topPad - botPad;
    const sq = Math.min(halfW, availH);
    const leftOuter = {
      x: sidePad + (halfW - sq) / 2,
      y: topPad + (availH - sq) / 2,
      w: sq,
      h: sq,
    };
    const rightOuter = {
      x: sidePad + halfW + gap + (halfW - sq) / 2,
      y: topPad + (availH - sq) / 2,
      w: sq,
      h: sq,
    };

    const dom = makePanel(leftOuter, pr.domainBox);
    const img = makePanel(rightOuter, pr.imageBox);
    domainPanelRef.current = dom;

    if (pr.dim === 1) {
      drawCubePanels(ctx, dom, img, p, narrow);
      return;
    }

    // ---- 2D LEFT PANEL: DOMAIN ----
    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(dom.rect.x, dom.rect.y, dom.rect.w, dom.rect.h);
    ctx.beginPath();
    ctx.rect(dom.rect.x, dom.rect.y, dom.rect.w, dom.rect.h);
    ctx.clip();

    drawPanelAxes(ctx, dom, p);

    // Domain grid
    const g = pr.grid;
    ctx.strokeStyle = withAlpha(p.ink3, 0.55);
    ctx.lineWidth = 1;
    for (let i = 0; i <= g.nx; i++) {
      const gx = g.xmin + ((g.xmax - g.xmin) * i) / g.nx;
      ctx.beginPath();
      ctx.moveTo(dom.px(gx), dom.py(g.ymin));
      ctx.lineTo(dom.px(gx), dom.py(g.ymax));
      ctx.stroke();
    }
    for (let j = 0; j <= g.ny; j++) {
      const gy = g.ymin + ((g.ymax - g.ymin) * j) / g.ny;
      ctx.beginPath();
      ctx.moveTo(dom.px(g.xmin), dom.py(gy));
      ctx.lineTo(dom.px(g.xmax), dom.py(gy));
      ctx.stroke();
    }

    // Singular locus marker (det J = 0)
    if (s.preset === 'polar') {
      ctx.save();
      ctx.strokeStyle = withAlpha(p.pointOut, 0.75);
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(dom.px(0), dom.rect.y);
      ctx.lineTo(dom.px(0), dom.rect.y + dom.rect.h);
      ctx.stroke();
      ctx.restore();
    } else if (s.preset === 'square') {
      ctx.save();
      ctx.strokeStyle = p.pointOut;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(dom.px(0), dom.py(0), 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Neighborhood ball B(a, δ)
    const samples = sampleBallBoundary(pr, s.u, s.v, s.delta, 140);
    ctx.save();
    ctx.beginPath();
    samples.domain.forEach(([x, y], i) => (i ? ctx.lineTo(dom.px(x), dom.py(y)) : ctx.moveTo(dom.px(x), dom.py(y))));
    ctx.closePath();
    ctx.fillStyle = injective ? p.deltaBand : withAlpha(p.pointOut, 0.16);
    ctx.fill();
    ctx.strokeStyle = injective ? p.delta : p.pointOut;
    ctx.lineWidth = 2;
    if (!injective) ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.restore();

    // Point a
    drawPointDot(ctx, dom.px(s.u), dom.py(s.v), 5, p.curve, p.paper);
    ctx.save();
    ctx.font = `600 12px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.fillStyle = p.curve;
    ctx.fillText('a', dom.px(s.u) + 8, dom.py(s.v) - 6);
    ctx.restore();

    // Second preimage a'
    if (s.showSecond && partner) {
      const [pu, pv] = partner;
      const inBox = pu >= dom.box.xmin && pu <= dom.box.xmax && pv >= dom.box.ymin && pv <= dom.box.ymax;
      if (inBox) {
        drawPointDot(ctx, dom.px(pu), dom.py(pv), 5, p.paper, p.curve2);
        ctx.save();
        ctx.font = `600 12px ${p.fontUi}`;
        ctx.direction = 'ltr';
        ctx.fillStyle = p.curve2;
        ctx.fillText("a'", dom.px(pu) + 8, dom.py(pv) - 6);
        ctx.restore();
      } else {
        // clamp indicator near box border
        const cx = clamp(dom.px(pu), dom.rect.x + 12, dom.rect.x + dom.rect.w - 28);
        const cy = clamp(dom.py(pv), dom.rect.y + 14, dom.rect.y + dom.rect.h - 10);
        ctx.save();
        ctx.font = `600 11px ${p.fontUi}`;
        ctx.direction = 'ltr';
        ctx.fillStyle = p.curve2;
        ctx.fillText(pv > dom.box.ymax ? "↑ a'" : "↓ a'", cx, cy);
        ctx.restore();
      }
    }
    ctx.restore(); // end left clip

    // ---- 2D RIGHT PANEL: IMAGE ----
    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(img.rect.x, img.rect.y, img.rect.w, img.rect.h);
    ctx.beginPath();
    ctx.rect(img.rect.x, img.rect.y, img.rect.w, img.rect.h);
    ctx.clip();

    drawPanelAxes(ctx, img, p);

    // Mapped grid F(grid)
    ctx.strokeStyle = withAlpha(p.ink3, 0.52);
    ctx.lineWidth = 1;
    const gridSamples = 64;
    for (let i = 0; i <= g.nx; i++) {
      const gx = g.xmin + ((g.xmax - g.xmin) * i) / g.nx;
      ctx.beginPath();
      for (let k = 0; k <= gridSamples; k++) {
        const gy = g.ymin + ((g.ymax - g.ymin) * k) / gridSamples;
        const [fx, fy] = pr.evalMap(gx, gy);
        if (k) ctx.lineTo(img.px(fx), img.py(fy));
        else ctx.moveTo(img.px(fx), img.py(fy));
      }
      ctx.stroke();
    }
    for (let j = 0; j <= g.ny; j++) {
      const gy = g.ymin + ((g.ymax - g.ymin) * j) / g.ny;
      ctx.beginPath();
      for (let k = 0; k <= gridSamples; k++) {
        const gx = g.xmin + ((g.xmax - g.xmin) * k) / gridSamples;
        const [fx, fy] = pr.evalMap(gx, gy);
        if (k) ctx.lineTo(img.px(fx), img.py(fy));
        else ctx.moveTo(img.px(fx), img.py(fy));
      }
      ctx.stroke();
    }

    // Exact image F(B(a, δ))
    ctx.save();
    ctx.beginPath();
    samples.image.forEach(([fx, fy], i) => (i ? ctx.lineTo(img.px(fx), img.py(fy)) : ctx.moveTo(img.px(fx), img.py(fy))));
    ctx.closePath();
    ctx.fillStyle = injective ? p.deltaBand : withAlpha(p.pointOut, 0.16);
    ctx.fill();
    ctx.strokeStyle = injective ? p.curve : p.pointOut;
    ctx.lineWidth = 2.2;
    if (!injective) ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.restore();

    // Linear image F(a) + J_F(a)(B(0, δ))
    if (s.showLinear) {
      ctx.save();
      ctx.beginPath();
      samples.linear.forEach(([lx, ly], i) => (i ? ctx.lineTo(img.px(lx), img.py(ly)) : ctx.moveTo(img.px(lx), img.py(ly))));
      ctx.closePath();
      ctx.strokeStyle = p.limit;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.restore();
    }

    // Image point F(a) (plus outer ring if a' shares the image)
    const fx0 = img.px(fa[0]);
    const fy0 = img.py(fa[1]);
    if (s.showSecond && partner) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(fx0, fy0, 9, 0, Math.PI * 2);
      ctx.strokeStyle = p.curve2;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
    drawPointDot(ctx, fx0, fy0, 5, p.curve, p.paper);
    ctx.save();
    ctx.font = `600 12px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.fillStyle = p.curve;
    ctx.fillText(s.showSecond && partner ? "F(a) = F(a')" : 'F(a)', fx0 + 10, fy0 - 8);
    ctx.restore();
    ctx.restore(); // end right clip

    // Frames & headers
    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(dom.rect.x, dom.rect.y, dom.rect.w, dom.rect.h);
    ctx.strokeRect(img.rect.x, img.rect.y, img.rect.w, img.rect.h);
    ctx.restore();

    drawPanelHeader(ctx, dom.rect, `(${pr.vars[0]}, ${pr.vars[1]})`, p, narrow);
    drawPanelHeader(ctx, img.rect, 'F(a), J_F(a)', p, narrow);

    // Axis endpoint ticks on bottom of each panel
    ctx.save();
    ctx.font = `10px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.fillStyle = p.ink2;
    ctx.textBaseline = 'top';
    for (const pm of [dom, img]) {
      ctx.textAlign = 'left';
      ctx.fillText(fmtNum(r2(pm.box.xmin)), pm.rect.x, pm.rect.y + pm.rect.h + 4);
      ctx.textAlign = 'right';
      ctx.fillText(fmtNum(r2(pm.box.xmax)), pm.rect.x + pm.rect.w, pm.rect.y + pm.rect.h + 4);
    }
    ctx.restore();
  };

  function drawCubePanels(ctx: CanvasRenderingContext2D, dom: PanelMap, img: PanelMap, p: Palette, narrow: boolean) {
    const a = s.u;
    const b = a * a * a;
    const slope = 3 * a * a;
    const aLo = a - s.delta;
    const aHi = a + s.delta;
    const bLo = aLo * aLo * aLo;
    const bHi = aHi * aHi * aHi;

    // Left panel: y = x³
    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(dom.rect.x, dom.rect.y, dom.rect.w, dom.rect.h);
    ctx.beginPath();
    ctx.rect(dom.rect.x, dom.rect.y, dom.rect.w, dom.rect.h);
    ctx.clip();
    drawPanelAxes(ctx, dom, p);

    // Band B(a, δ) on x-axis
    ctx.fillStyle = p.deltaBand;
    ctx.fillRect(dom.px(aLo), dom.rect.y, dom.px(aHi) - dom.px(aLo), dom.rect.h);
    ctx.strokeStyle = p.delta;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(dom.px(aLo), dom.py(0));
    ctx.lineTo(dom.px(aHi), dom.py(0));
    ctx.stroke();

    // Curve y = x³
    ctx.strokeStyle = p.curve;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i <= 200; i++) {
      const x = dom.box.xmin + ((dom.box.xmax - dom.box.xmin) * i) / 200;
      const y = x * x * x;
      if (i) ctx.lineTo(dom.px(x), dom.py(y));
      else ctx.moveTo(dom.px(x), dom.py(y));
    }
    ctx.stroke();

    // Linear approximation y = a³ + 3a²(x − a)
    if (s.showLinear) {
      ctx.save();
      ctx.strokeStyle = p.limit;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(dom.px(dom.box.xmin), dom.py(b + slope * (dom.box.xmin - a)));
      ctx.lineTo(dom.px(dom.box.xmax), dom.py(b + slope * (dom.box.xmax - a)));
      ctx.stroke();
      ctx.restore();
    }

    drawPointDot(ctx, dom.px(a), dom.py(b), 5, p.curve, p.paper);
    ctx.restore();

    // Right panel: x = ∛y
    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(img.rect.x, img.rect.y, img.rect.w, img.rect.h);
    ctx.beginPath();
    ctx.rect(img.rect.x, img.rect.y, img.rect.w, img.rect.h);
    ctx.clip();
    drawPanelAxes(ctx, img, p);

    // Image interval f(B(a, δ)) on horizontal y-axis
    ctx.fillStyle = p.deltaBand;
    ctx.fillRect(img.px(bLo), img.rect.y, img.px(bHi) - img.px(bLo), img.rect.h);
    ctx.strokeStyle = p.delta;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(img.px(bLo), img.py(0));
    ctx.lineTo(img.px(bHi), img.py(0));
    ctx.stroke();

    // Curve x = ∛y
    ctx.strokeStyle = p.curve2;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i <= 240; i++) {
      const y = img.box.xmin + ((img.box.xmax - img.box.xmin) * i) / 240;
      const x = Math.cbrt(y);
      if (i) ctx.lineTo(img.px(y), img.py(x));
      else ctx.moveTo(img.px(y), img.py(x));
    }
    ctx.stroke();

    // Tangent to inverse: vertical dashed warning at y = 0, else slope 1/(3a²)
    if (s.showLinear) {
      ctx.save();
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 4]);
      if (Math.abs(a) < 1e-6) {
        ctx.strokeStyle = p.pointOut;
        ctx.beginPath();
        ctx.moveTo(img.px(0), img.rect.y);
        ctx.lineTo(img.px(0), img.rect.y + img.rect.h);
        ctx.stroke();
      } else {
        const invSlope = 1 / slope;
        ctx.strokeStyle = p.limit;
        ctx.beginPath();
        ctx.moveTo(img.px(img.box.xmin), img.py(a + invSlope * (img.box.xmin - b)));
        ctx.lineTo(img.px(img.box.xmax), img.py(a + invSlope * (img.box.xmax - b)));
        ctx.stroke();
      }
      ctx.restore();
    }

    drawPointDot(ctx, img.px(b), img.py(a), 5, p.curve2, p.paper);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(dom.rect.x, dom.rect.y, dom.rect.w, dom.rect.h);
    ctx.strokeRect(img.rect.x, img.rect.y, img.rect.w, img.rect.h);
    ctx.restore();

    drawPanelHeader(ctx, dom.rect, 'y = x³  (slope 3a²)', p, narrow);
    drawPanelHeader(ctx, img.rect, 'x = ∛y  (global inverse)', p, narrow);
  }

  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: 1.55, worldHeight: 1, animate: false });
  useEffect(invalidate, [s]);

  const pointFromPointer = (e: PointerEvent): Vec2 | null => {
    const pm = domainPanelRef.current;
    if (!pm) return null;
    if (e.offsetX < pm.rect.x || e.offsetX > pm.rect.x + pm.rect.w || e.offsetY < pm.rect.y || e.offsetY > pm.rect.y + pm.rect.h) {
      return null;
    }
    return [pm.wx(e.offsetX), pm.wy(e.offsetY)];
  };

  const applyPointer = (pt: Vec2) => {
    const [wx, wy] = pt;
    if (pr.dim === 1) {
      userSet({ u: r2(clamp(wx, pr.uRange[0], pr.uRange[1])) });
    } else {
      userSet({
        u: r2(clamp(wx, pr.uRange[0], pr.uRange[1])),
        v: r2(clamp(wy, pr.vRange[0], pr.vRange[1])),
      });
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    const pt = pointFromPointer(e);
    if (!pt) return;
    dragging.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    applyPointer(pt);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging.current) return;
    const pt = pointFromPointer(e);
    if (pt) applyPointer(pt);
  };
  const onPointerUp = () => {
    dragging.current = false;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const d = e.key === 'ArrowRight' ? 0.05 : -0.05;
      userSet({ u: r2(clamp(s.u + d, pr.uRange[0], pr.uRange[1])) });
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const d = e.key === 'ArrowUp' ? 0.05 : -0.05;
      if (pr.dim === 1) userSet({ delta: r2(clamp(s.delta + d, pr.deltaRange[0], pr.deltaRange[1])) });
      else userSet({ v: r2(clamp(s.v + d, pr.vRange[0], pr.vRange[1])) });
    }
  };

  const offered = (props.presets ?? ['polar', 'square', 'exp', 'cube']).filter((id) => id in PRESETS);

  const readout = (
    <>
      <span data-readout="preset">
        <Q>{pr.formula}</Q>
      </span>
      <span data-readout="point">
        {pr.dim === 1 ? (
          <>
            נקודה: <Q>{`a = ${num(s.u)}`}</Q>, תמונה: <Q>{`f(a) = ${num(fa[0])}`}</Q>
          </>
        ) : (
          <>
            נקודה: <Q>{`a = (${num(s.u)}, ${num(s.v)})`}</Q>, תמונה: <Q>{`F(a) = (${num(fa[0])}, ${num(fa[1])})`}</Q>
            {s.showSecond && partner && (
              <>
                {' · '}מקור שני: <Q>{`a' = (${num(partner[0])}, ${num(partner[1])})`}</Q> עם <Q>{"F(a') = F(a)"}</Q>
              </>
            )}
          </>
        )}
      </span>
      <span data-readout="det">
        {pr.dim === 1 ? (
          <>
            נגזרת: <Q>{`f'(a) = ${num(det)}`}</Q>
          </>
        ) : (
          <>
            יעקוביאן: <Q>{`J_F(a) = ${fmtMat2(J)}`}</Q>, <Q>{`det J_F(a) = ${num(det)}`}</Q>
          </>
        )}
      </span>
      <span data-readout="inv">
        {pr.dim === 1 ? (
          Jinv ? (
            <>
              נגזרת ההופכית: <Q>{`(f⁻¹)'(${num(fa[0])}) = 1/${num(det)} = ${num(Jinv[0][0])}`}</Q>
            </>
          ) : (
            <>
              <Q>{"f'(0) = 0"}</Q>: ההופכית <Q>{'f⁻¹(y) = ∛y'}</Q> קיימת ורציפה, אך אינה גזירה ב-<Q>{'0'}</Q>
            </>
          )
        ) : Jinv ? (
          <>
            הופכית היעקוביאן: <Q>{`J_{F⁻¹}(F(a)) = ${fmtMat2(Jinv)}`}</Q>, <Q>{`det = ${num(det2(Jinv))}`}</Q>
          </>
        ) : (
          <>
            <Q>{'det J_F(a) = 0'}</Q>: המטריצה <Q>{'J_F(a)'}</Q> אינה הפיכה (נקודה סינגולרית)
          </>
        )}
      </span>
      <span data-readout="injective">
        כדור <Q>{`B(a, δ)`}</Q> עם <Q>{`δ = ${num(s.delta)}`}</Q>
        {Number.isFinite(maxD) && (
          <>
            {' '}(רדיוס מרבי לחח"ע: <Q>{`δ_max = ${num(maxD)}`}</Q>)
          </>
        )}
        :{' '}
        {injective ? (
          <strong>חד-חד-ערכית על הכדור</strong>
        ) : (
          <strong>אינה חד-חד-ערכית על הכדור</strong>
        )}
      </span>
    </>
  );

  const controls = (
    <>
      {offered.length > 1 && (
        <div class="group" role="group" aria-label="ההעתקה">
          {offered.map((id) => (
            <Toggle
              key={id}
              label={<bdi dir="ltr">{PRESETS[id].chip}</bdi>}
              on={s.preset === id}
              onChange={() => userSet({ preset: id }, true)}
            />
          ))}
        </div>
      )}
      <div class="group" role="group" aria-label="שכבות תצוגה">
        {pr.dim === 2 && (
          <Toggle label="מקור שני a'" on={s.showSecond} onChange={(v) => userSet({ showSecond: v })} />
        )}
        <Toggle label="קירוב לינארי" on={s.showLinear} onChange={(v) => userSet({ showLinear: v })} />
      </div>
      <Slider
        label={pr.dim === 1 ? 'נקודה a' : `קואורדינטה ${pr.vars[0]}`}
        value={s.u}
        min={pr.uRange[0]}
        max={pr.uRange[1]}
        step={0.05}
        format={(v) => fmtNum(r2(v))}
        onChange={(v) => userSet({ u: r2(v) })}
      />
      {pr.dim === 2 && (
        <Slider
          label={`קואורדינטה ${pr.vars[1]}`}
          value={s.v}
          min={pr.vRange[0]}
          max={pr.vRange[1]}
          step={0.05}
          format={(v) => fmtNum(r2(v))}
          onChange={(v) => userSet({ v: r2(v) })}
        />
      )}
      <Slider
        label="רדיוס הכדור δ"
        value={s.delta}
        min={pr.deltaRange[0]}
        max={pr.deltaRange[1]}
        step={0.05}
        format={(v) => fmtNum(r2(v))}
        onChange={(v) => userSet({ delta: r2(v) })}
      />
    </>
  );

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: תחום ותמונה של ההעתקה, סביבה כדורית סביב הנקודה a, התמונה שלה והקירוב הלינארי שלה דרך מטריצת יעקובי. גררו בלוח השמאלי להזזת הנקודה a, או השתמשו במחוונים ובחצים. ${describe()}`}
      canvasRef={canvasRef}
      aspect={1.55}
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
