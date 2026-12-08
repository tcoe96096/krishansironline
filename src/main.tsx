import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { AuthProvider } from './context/AuthContext';
import './index.css';

/**
 * Android Request Desktop Site can ignore the viewport meta tag and keep
 * its 980px media-query viewport. In the explicitly detected mobile desktop
 * mode, use the same site stylesheet and desktop width breakpoints as a
 * 1280px computer. Keep native browser zoom, pointer and accessibility media
 * features unchanged. Do not modify CSS on normal phones or real computers.
 */
function applyNativeDesktopBreakpoints() {
  if (document.documentElement.dataset.ksolDesktopFit !== 'true') return;
  const originals = new Map<CSSMediaRule, string>();
  const collect = (rules: CSSRuleList) => {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSMediaRule) {
        originals.set(rule, rule.media.mediaText);
      }
      if ('cssRules' in rule) collect((rule as CSSGroupingRule).cssRules);
    }
  };
  for (const sheet of Array.from(document.styleSheets)) {
    // Never inspect or change third-party stylesheets (e.g. Google Fonts).
    if (sheet.href && new URL(sheet.href, location.href).origin !== location.origin) continue;
    try { collect(sheet.cssRules); } catch { /* inaccessible stylesheet */ }
  }
  const compare = (a: number, op: string, b: number) =>
    op === '>=' ? a >= b : op === '>' ? a > b : op === '<=' ? a <= b : op === '<' ? a < b : a === b;
  const px = (value: string, unit: string) => Number(value) * (unit.toLowerCase() === 'px' ? 1 : 16);
  const apply = () => {
    // Use the browser's real width when it already provides a desktop canvas.
    const width = Math.max(1280, document.documentElement.clientWidth);
    const result = (yes: boolean) => yes ? '(min-width: 0px)' : '(max-width: 0px)';
    for (const [rule, original] of originals) {
      // Preserve the original cascade and non-width conditions. Handle both
      // Tailwind v4 range syntax and traditional min/max-width queries.
      const rewritten = original
        .replace(/\(\s*(min-width|max-width|width)\s*:\s*([\d.]+)\s*(px|rem|em)\s*\)/gi,
          (_, kind, value, unit) => result(compare(width, kind.toLowerCase() === 'min-width' ? '>=' : kind.toLowerCase() === 'max-width' ? '<=' : '=', px(value, unit))))
        .replace(/\(\s*width\s*(>=|<=|>|<|=)\s*([\d.]+)\s*(px|rem|em)\s*\)/gi,
          (_, op, value, unit) => result(compare(width, op, px(value, unit))))
        .replace(/\(\s*([\d.]+)\s*(px|rem|em)\s*(>=|<=|>|<|=)\s*width\s*\)/gi,
          (_, value, unit, op) => result(compare(px(value, unit), op, width)));
      if (rule.media.mediaText !== rewritten) rule.media.mediaText = rewritten;
    }
  };
  apply();
  window.addEventListener('resize', apply, { passive: true });
}
applyNativeDesktopBreakpoints();

createRoot(document.getElementById('root')!).render(
  <AuthProvider>
    <App />
  </AuthProvider>,
);
