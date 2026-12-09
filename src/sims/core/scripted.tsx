/**
 * Plain-text math in figure readouts, with real sub- and superscripts.
 *
 * Readouts are LTR text, not KaTeX (they change every frame). Writing them with TeX-style indices
 * keeps the source readable, and this turns `V_a^b(f)`, `∫_{γ₁}`, `‖σ_3 − γ‖_∞` into `<sub>` /
 * `<sup>` instead of showing the underscores. A script is one code point after `_` / `^`, or a
 * braced group, which may itself contain scripts (`∫_{σ_3}`). Nothing else is interpreted.
 */
import type { ComponentChildren } from 'preact';

function parse(s: string, from: number, until: string | null): [ComponentChildren[], number] {
  const out: ComponentChildren[] = [];
  let text = '';
  let i = from;
  const flush = () => {
    if (text) out.push(text);
    text = '';
  };
  while (i < s.length) {
    const c = s[i];
    if (until !== null && c === until) {
      flush();
      return [out, i + 1];
    }
    if ((c === '_' || c === '^') && i + 1 < s.length) {
      flush();
      let inner: ComponentChildren[];
      if (s[i + 1] === '{') {
        [inner, i] = parse(s, i + 2, '}');
      } else {
        const cp = String.fromCodePoint(s.codePointAt(i + 1)!);
        inner = [cp];
        i += 1 + cp.length;
      }
      out.push(c === '_' ? <sub>{inner}</sub> : <sup>{inner}</sup>);
      continue;
    }
    text += c;
    i += 1;
  }
  flush();
  return [out, i];
}

/** `V_a^b(f) = 2` → `V`, `<sub>a</sub>`, `<sup>b</sup>`, `(f) = 2`. */
export function scripted(s: string): ComponentChildren {
  return parse(s, 0, null)[0];
}
