/**
 * Lesson 8.2's live figure: curves, inscribed polygons, ℓ₂ vs ℓ₁ length, rectifiability,
 * and uniform-t vs arc-length-parametrized sampling.
 *
 * Left/main canvas:
 *   - Underlying curve γ([a, b]) drawn crisp in `--curve`.
 *   - Inscribed polygon on N segments drawn in `--delta` (with Manhattan L-steps in `--eps` when ℓ₁ norm is selected).
 *   - Sample markers spaced either uniformly in parameter t (hollow circles) or equally in arc length s (filled dots),
 *     plus singular-point marker where γ'(t) = 0 (e.g. cusp at (0, 0), cycloid endpoints).
 *   - Optional bottom speed strip showing ‖γ'(t)‖₂ vs t (or constant 1 in arc-length mode) so non-uniform speed
 *     and γ'(0) = 0 are immediately visible.
 *
 * Every exact length, polygon sum, and arc-length sample comes from src/math/arc-length.ts.
 * Static canvas (`animate: false`) — respects still mode and reduced-motion automatically.
 * All canvas colours come from the theme Palette (tokens.css). No English strings on canvas or UI.
 */

import { useEffect, useState } from 'preact/hooks';
import { scripted } from './core/scripted';
import {
  PRESETS,
  PRESET_IDS,
  fmtNum,
  inscribedPolygon,
  nonrectExtremaPartition,
  polygonLength,
  sampleByArcLength,
  sampleByUniformT,
  sampleCurveForPlot,
  speed,
  uniformPartition,
  type Box2,
  type NormKind,
  type PresetId,
} from '~/math/arc-length';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo } from './core/canvas';
import { withAlpha } from './core/ink';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

const ltr = (s: string) => `⁦${s.replace(/ /g, '\u00a0')}⁩`;

const TASK_LABEL: Record<string, string> = {
  'refine-circle': `במעגל היחידה: הגדילו את ${ltr('N')} ל-${ltr('24')} לפחות וראו שאורך הקו השבור מתקרב ל-${ltr('2π')} מלמטה.`,
  'compare-l1': `במעגל היחידה: עברו למדידה בנורמה ${ltr('‖·‖₁')} וראו שהאורך מתקרב ל-${ltr('8')} ולא ל-${ltr('2π')}.`,
  'nonrect-diverge': `עברו למסילה הלא ברת-מדידה ${ltr('(t, t sin(π/2t))')} והגדילו את ${ltr('N')} ל-${ltr('20')} לפחות; שימו לב שהאורך ממשיך לגדול בלי חסם.`,
  'arclength-dots': `בציקלואידה או בגרף ${ltr('(x, x√x)')}: עברו לנקודות במרווחי אורך קשת ${ltr('s')} שווים והשוו לפיזור לפי ${ltr('t')} אחיד.`,
  'cusp-zero': `עברו למסילת החוד ${ltr('(t², t³)')} וראו את נקודת החוד בראשית שבה ${ltr("γ'(0) = 0")}.`,
};

export type SamplingMode = 't' | 's';

interface State {
  preset: PresetId;
  n: number;
  norm: NormKind;
  sampling: SamplingMode;
}

export interface ArcLengthProps {
  id: string;
  preset?: PresetId;
  presets?: PresetId[];
  n?: number;
  norm?: NormKind;
  sampling?: SamplingMode;
  tasks?: string[];
}

const clampN = (n: number) => Math.max(1, Math.min(64, Math.round(n)));
const fmt4 = (x: number) => (Number.isFinite(x) ? fmtNum(Number(x.toFixed(4))) : '∞');

function fresh(p: ArcLengthProps): State {
  const preset: PresetId = p.preset && p.preset in PRESETS ? p.preset : 'circle';
  return {
    preset,
    n: clampN(typeof p.n === 'number' ? p.n : 6),
    norm: p.norm === 'l1' ? 'l1' : 'l2',
    sampling: p.sampling === 's' ? 's' : 't',
  };
}

const Q = (p: { children: string }) => (
  <b class="q">
    <bdi dir="ltr">{scripted(p.children)}</bdi>
  </b>
);

interface PlotMap {
  rect: { x: number; y: number; w: number; h: number };
  box: Box2;
  px: (x: number) => number;
  py: (y: number) => number;
}

function makePlotMap(rect: { x: number; y: number; w: number; h: number }, box: Box2, isotropic: boolean): PlotMap {
  const bw = box.xmax - box.xmin;
  const bh = box.ymax - box.ymin;
  if (!isotropic) {
    const sx = rect.w / bw;
    const sy = rect.h / bh;
    return {
      rect,
      box,
      px: (x) => rect.x + (x - box.xmin) * sx,
      py: (y) => rect.y + (box.ymax - y) * sy,
    };
  }
  const scale = Math.min(rect.w / bw, rect.h / bh);
  const usedW = bw * scale;
  const usedH = bh * scale;
  const ox = rect.x + (rect.w - usedW) / 2;
  const oy = rect.y + (rect.h - usedH) / 2;
  return {
    rect,
    box,
    px: (x) => ox + (x - box.xmin) * scale,
    py: (y) => oy + (box.ymax - y) * scale,
  };
}

function statusHe(preset: PresetId): string {
  switch (preset) {
    case 'circle':
      return 'חלקה וסגורה פשוטה';
    case 'cycloid':
      return 'גזירה ברציפות (לא חלקה בקצוות)';
    case 'cusp':
      return 'גזירה ברציפות, לא חלקה בראשית';
    case 'graph':
      return 'חלקה ופשוטה';
    case 'nonrect':
      return 'רציפה, אינה ברת-מדידה';
  }
}

export default function ArcLength(props: ArcLengthProps) {
  const [s, setS] = useState<State>(() => fresh(props));
  const [live, setLive] = useState('');

  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  const pr = PRESETS[s.preset];
  const partition =
    s.preset === 'nonrect' ? nonrectExtremaPartition(s.n) : uniformPartition(pr.tMin, pr.tMax, s.n);
  const polyLen = polygonLength(pr, partition, s.norm);
  const exactLen = s.norm === 'l1' ? pr.exactLengthL1 : pr.exactLengthL2;
  const exactLabel = s.norm === 'l1' ? pr.exactLabelL1 : pr.exactLabelL2;

  const sampleCount = 13;
  const canArcSample = pr.rectifiable;
  const activeSampling: SamplingMode = canArcSample ? s.sampling : 't';
  const markers = activeSampling === 's' ? sampleByArcLength(pr, sampleCount) : sampleByUniformT(pr, sampleCount);

  /** Student-driven state updates: checks and marks guided tasks. Text steps never call this. */
  const userSet = (patch: Partial<State>) => {
    const next: State = {
      preset: patch.preset && patch.preset in PRESETS ? patch.preset : s.preset,
      n: clampN(patch.n ?? s.n),
      norm: patch.norm ?? s.norm,
      sampling: patch.sampling ?? s.sampling,
    };
    setS(next);
    const id = props.id;
    if (has('refine-circle') && next.preset === 'circle' && next.n >= 24) {
      markTask(`${id}:refine-circle`);
    }
    if (has('compare-l1') && next.preset === 'circle' && next.norm === 'l1') {
      markTask(`${id}:compare-l1`);
    }
    if (has('nonrect-diverge') && next.preset === 'nonrect' && next.n >= 20) {
      markTask(`${id}:nonrect-diverge`);
    }
    if (has('arclength-dots') && (next.preset === 'cycloid' || next.preset === 'graph') && next.sampling === 's') {
      markTask(`${id}:arclength-dots`);
    }
    if (has('cusp-zero') && next.preset === 'cusp') {
      markTask(`${id}:cusp-zero`);
    }
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => ({
          preset: typeof st.preset === 'string' && st.preset in PRESETS ? (st.preset as PresetId) : prev.preset,
          n: typeof st.n === 'number' ? clampN(st.n) : prev.n,
          norm: st.norm === 'l1' || st.norm === 'l2' ? st.norm : prev.norm,
          sampling: st.sampling === 's' || st.sampling === 't' ? st.sampling : prev.sampling,
        }));
      }),
    [props.id],
  );

  const describe = () => {
    const normTxt = s.norm === 'l1' ? 'בנורמה 1' : 'בנורמה האוקלידית';
    const segTxt = s.preset === 'nonrect' ? `${partition.length - 1} קטעי קיצון` : `${s.n} קטעים`;
    const exactTxt = Number.isFinite(exactLen) ? `האורך המדויק ${exactLabel} ≈ ${fmt4(exactLen)}` : 'האורך אינסופי';
    return `${pr.labelHe}, ${statusHe(s.preset)}. קו שבור של ${segTxt} ${normTxt}: אורך ${fmt4(polyLen)}, ${exactTxt}.`;
  };

  useEffect(() => {
    const t = setTimeout(() => setLive(describe()), 250);
    return () => clearTimeout(t);
  }, [s]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const narrow = view.w < 460;
    const padX = narrow ? 14 : 20;
    const topPad = 28;
    const speedH = narrow ? 54 : 66;
    const gapY = 22;
    const botPad = 16;

    const mainRect = {
      x: padX,
      y: topPad,
      w: view.w - 2 * padX,
      h: Math.max(120, view.h - topPad - speedH - gapY - botPad),
    };
    const speedRect = {
      x: padX,
      y: mainRect.y + mainRect.h + gapY,
      w: view.w - 2 * padX,
      h: speedH,
    };

    const isotropic = s.preset === 'circle' || s.preset === 'cycloid' || s.preset === 'cusp';
    const pm = makePlotMap(mainRect, pr.box, isotropic);

    // ---- MAIN PANEL: CURVE + INSCRIBED POLYGON + SAMPLE POINTS ----
    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(mainRect.x, mainRect.y, mainRect.w, mainRect.h);
    ctx.beginPath();
    ctx.rect(mainRect.x, mainRect.y, mainRect.w, mainRect.h);
    ctx.clip();

    // Axes
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (pr.box.ymin <= 0 && pr.box.ymax >= 0) {
      ctx.moveTo(mainRect.x, pm.py(0));
      ctx.lineTo(mainRect.x + mainRect.w, pm.py(0));
    }
    if (pr.box.xmin <= 0 && pr.box.xmax >= 0) {
      ctx.moveTo(pm.px(0), mainRect.y);
      ctx.lineTo(pm.px(0), mainRect.y + mainRect.h);
    }
    ctx.stroke();

    // Exact curve
    const curvePts = sampleCurveForPlot(pr, s.preset === 'nonrect' ? 700 : 320);
    ctx.strokeStyle = p.curve;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    curvePts.forEach(([x, y], i) => (i ? ctx.lineTo(pm.px(x), pm.py(y)) : ctx.moveTo(pm.px(x), pm.py(y))));
    ctx.stroke();

    // Inscribed polygon
    const polyPts = inscribedPolygon(pr, partition);
    if (s.norm === 'l1') {
      // Show Manhattan steps |Δx| + |Δy| alongside each chord
      ctx.save();
      ctx.strokeStyle = withAlpha(p.eps, 0.85);
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      for (let i = 1; i < polyPts.length; i++) {
        const [x0, y0] = polyPts[i - 1];
        const [x1, y1] = polyPts[i];
        ctx.moveTo(pm.px(x0), pm.py(y0));
        ctx.lineTo(pm.px(x1), pm.py(y0));
        ctx.lineTo(pm.px(x1), pm.py(y1));
      }
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.strokeStyle = p.delta;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    polyPts.forEach(([x, y], i) => (i ? ctx.lineTo(pm.px(x), pm.py(y)) : ctx.moveTo(pm.px(x), pm.py(y))));
    ctx.stroke();
    ctx.restore();

    // Polygon vertices (small ticks when N is small enough to read)
    if (polyPts.length <= 25) {
      ctx.fillStyle = p.delta;
      for (const [x, y] of polyPts) {
        ctx.beginPath();
        ctx.arc(pm.px(x), pm.py(y), 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Sample markers: equal-t (hollow circles) vs equal-s (filled circles) — distinct shape + colour
    for (const m of markers) {
      const sx = pm.px(m.point[0]);
      const sy = pm.py(m.point[1]);
      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, 4.3, 0, Math.PI * 2);
      if (activeSampling === 's') {
        ctx.fillStyle = p.limit;
        ctx.fill();
        ctx.strokeStyle = p.paper;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else {
        ctx.fillStyle = p.paper;
        ctx.fill();
        ctx.strokeStyle = p.curve2;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Highlight singular points where γ'(t) = 0
    if (s.preset === 'cusp') {
      const cx = pm.px(0);
      const cy = pm.py(0);
      ctx.save();
      ctx.strokeStyle = p.pointOut;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = `600 11px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.fillStyle = p.pointOut;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText("γ'(0) = 0", cx + 10, cy);
      ctx.restore();
    } else if (s.preset === 'cycloid') {
      for (const tSing of [0, 2 * Math.PI]) {
        const [sx, sy] = pr.evalCurve(tSing);
        ctx.save();
        ctx.strokeStyle = p.pointOut;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(pm.px(sx), pm.py(sy), 6.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore(); // end main clip

    // Main panel frame & Hebrew header
    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(mainRect.x, mainRect.y, mainRect.w, mainRect.h);

    ctx.font = `600 ${narrow ? 11 : 12}px ${p.fontUi}`;
    ctx.fillStyle = p.ink2;
    ctx.textBaseline = 'bottom';
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    const normNote = s.norm === 'l1' ? 'מדידת ℓ₁ (קו מרוסק)' : 'מדידת ℓ₂ (מיתרים)';
    const modeNote = activeSampling === 's' ? 'נקודות: s אחיד' : 'נקודות: t אחיד';
    const topInset = 82;
    ctx.fillText(
      `${pr.labelHe} · ${normNote} · ${modeNote}`,
      mainRect.x + mainRect.w - topInset,
      mainRect.y - 5,
      Math.max(60, mainRect.w - topInset - 4),
    );
    ctx.restore();

    // ---- BOTTOM STRIP: SPEED PROFILE ‖γ'(t)‖₂ (OR CONSTANT 1 FOR s-PARAM) ----
    ctx.save();
    ctx.fillStyle = withAlpha(p.paper2, 0.35);
    ctx.fillRect(speedRect.x, speedRect.y, speedRect.w, speedRect.h);
    ctx.beginPath();
    ctx.rect(speedRect.x, speedRect.y, speedRect.w, speedRect.h);
    ctx.clip();

    if (s.preset === 'nonrect') {
      ctx.font = `500 ${narrow ? 11 : 12}px ${p.fontUi}`;
      ctx.fillStyle = p.pointOut;
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('אין נגזרת ב-0 ואין אורך קשת סופי (‖γ\'(t)‖₂ לא חסומה ליד 0)', speedRect.x + speedRect.w / 2, speedRect.y + speedRect.h / 2);
    } else {
      const steps = 160;
      const ys: number[] = [];
      let yMax = 1.4;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const val =
          activeSampling === 's'
            ? 1
            : speed(pr, pr.tMin + (pr.tMax - pr.tMin) * u);
        ys.push(val);
        if (val > yMax) yMax = val;
      }
      const topY = yMax * 1.15;
      const sxOf = (u: number) => speedRect.x + 8 + u * (speedRect.w - 16);
      const syOf = (v: number) => speedRect.y + speedRect.h - 6 - (v / topY) * (speedRect.h - 14);

      // Reference line v = 1
      ctx.strokeStyle = p.rule;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(speedRect.x, syOf(1));
      ctx.lineTo(speedRect.x + speedRect.w, syOf(1));
      ctx.stroke();
      ctx.setLineDash([]);

      // Speed curve + shaded area (= L₂)
      ctx.beginPath();
      ctx.moveTo(sxOf(0), syOf(0));
      ys.forEach((v, i) => ctx.lineTo(sxOf(i / steps), syOf(v)));
      ctx.lineTo(sxOf(1), syOf(0));
      ctx.closePath();
      ctx.fillStyle = activeSampling === 's' ? withAlpha(p.limit, 0.16) : p.deltaBand;
      ctx.fill();

      ctx.beginPath();
      ys.forEach((v, i) => (i ? ctx.lineTo(sxOf(i / steps), syOf(v)) : ctx.moveTo(sxOf(0), syOf(v))));
      ctx.strokeStyle = activeSampling === 's' ? p.limit : p.curve;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Numeric label for v = 1
      ctx.font = `10px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.fillStyle = p.ink2;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText('1', speedRect.x + 4, syOf(1) - 1);
    }

    ctx.restore();

    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(speedRect.x, speedRect.y, speedRect.w, speedRect.h);
    ctx.font = `600 ${narrow ? 10 : 11}px ${p.fontUi}`;
    ctx.fillStyle = p.ink2;
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    const stripTitle =
      s.preset === 'nonrect'
        ? 'מהירות לאורך המסילה'
        : activeSampling === 's'
          ? 'מהירות לפי אורך הקשת: ‖γ̃\'(s)‖₂ = 1'
          : 'מהירות ‖γ\'(t)‖₂ (השטח מתחת לגרף = L₂)';
    ctx.fillText(stripTitle, speedRect.x + speedRect.w - 2, speedRect.y - 3);
    ctx.restore();
  };

  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: 1.55, worldHeight: 1, animate: false });
  useEffect(invalidate, [s]);

  const offered = (props.presets ?? [...PRESET_IDS]).filter((id) => id in PRESETS);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      userSet({ n: clampN(s.n + 1) });
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      userSet({ n: clampN(s.n - 1) });
    }
  };

  const readout = (
    <>
      <span data-readout="preset">
        <Q>{pr.formula}</Q> · {statusHe(s.preset)}
      </span>
      <span data-readout="polygon">
        {s.preset === 'nonrect' ? (
          <>
            חלוקת קיצון (<Q>{`${partition.length - 1}`}</Q> קטעים), נורמה{' '}
            <Q>{s.norm === 'l1' ? '‖·‖₁' : '‖·‖₂'}</Q>: אורך קו שבור <Q>{fmt4(polyLen)}</Q>, אורך מדויק{' '}
            <Q>{'L = ∞'}</Q>
          </>
        ) : (
          <>
            קו שבור (<Q>{`N = ${s.n}`}</Q>), נורמה <Q>{s.norm === 'l1' ? '‖·‖₁' : '‖·‖₂'}</Q>:{' '}
            <Q>{`ℓ = ${fmt4(polyLen)}`}</Q> · אורך מדויק{' '}
            <Q>{`${s.norm === 'l1' ? 'L₁' : 'L₂'} = ${exactLabel} ≈ ${fmt4(exactLen)}`}</Q>
          </>
        )}
      </span>
      <span data-readout="sampling">
        {!pr.rectifiable ? (
          <>אין פרמטריזציה לפי אורך הקשת (האורך אינסופי)</>
        ) : activeSampling === 's' ? (
          <>
            פיזור נקודות: <strong>אורך קשת s אחיד</strong> (<Q>{"‖γ̃'(s)‖₂ = 1"}</Q> בכל נקודה חלקה)
          </>
        ) : (
          <>
            פיזור נקודות: <strong>פרמטר t אחיד</strong> (מרחקי הנקודות תלויים במהירות <Q>{"‖γ'(t)‖₂"}</Q>)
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
              label={PRESETS[id].labelHe}
              on={s.preset === id}
              onChange={() => userSet({ preset: id })}
            />
          ))}
        </div>
      )}
      <div class="group" role="group" aria-label="נורמה ופיזור נקודות">
        <Toggle
          label={<>נורמה <bdi dir="ltr">‖·‖₂</bdi></>}
          on={s.norm === 'l2'}
          onChange={() => userSet({ norm: 'l2' })}
        />
        <Toggle
          label={<>נורמה <bdi dir="ltr">‖·‖₁</bdi></>}
          on={s.norm === 'l1'}
          onChange={() => userSet({ norm: 'l1' })}
        />
        <Toggle
          label={<>נקודות לפי <bdi dir="ltr">t</bdi> אחיד</>}
          on={activeSampling === 't'}
          onChange={() => userSet({ sampling: 't' })}
        />
        {canArcSample && (
          <Toggle
            label={<>נקודות לפי אורך קשת <bdi dir="ltr">s</bdi></>}
            on={activeSampling === 's'}
            onChange={() => userSet({ sampling: 's' })}
          />
        )}
      </div>
      <Slider
        label={s.preset === 'nonrect' ? 'מספר קיצונים בחלוקה N' : 'מספר קטעי הקו השבור N'}
        value={s.n}
        min={1}
        max={64}
        step={1}
        format={(v) => String(Math.round(v))}
        onChange={(v) => userSet({ n: clampN(v) })}
      />
    </>
  );

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: מסילה במישור, קו שבור חסום בה, השוואה בין נורמת ℓ₂ ל-ℓ₁ ובין נקודות במרווחי t שווים לנקודות במרווחי אורך קשת s שווים. ${describe()}`}
      canvasRef={canvasRef}
      aspect={1.38}
      live={live}
      tasks={tasks}
      onKeyDown={onKeyDown}
      onReset={() => setS(fresh(props))}
      readout={readout}
      controls={controls}
    />
  );
}
