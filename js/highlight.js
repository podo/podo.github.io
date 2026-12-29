/* podo.lt: syntax colours for code figures. No dependencies, about 60 lines, JavaScript and CSS only.
   Mark a block with <code class="language-js"> or <code class="language-css">. Without this script the code is
   still there, just plain, and the text never changes: it is only wrapped in <span class="tk-...">. */
(() => {
  'use strict';

  const JS_KEYWORDS = new Set(('const let var function return if else for while do of in new class extends import export from default ' +
    'await async yield break continue switch case throw try catch finally typeof instanceof this super static').split(' '));
  const JS_VALUES = new Set(['true', 'false', 'null', 'undefined', 'NaN', 'Infinity']);

  // Each rule: [class, regex]. The first rule that matches at the current position wins.
  const RULES = {
    js: [
      ['c', /\/\/[^\n]*|\/\*[\s\S]*?\*\//y],
      ['s', /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/y],
      ['n', /\b(?:0x[\da-f]+|\d+\.?\d*(?:e[+-]?\d+)?)\b/iy],
      ['w', /[A-Za-z_$][\w$]*/y],   // a word: keyword, value, call or plain name, decided below
    ],
    css: [
      ['c', /\/\*[\s\S]*?\*\//y],
      ['s', /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/y],
      ['k', /@[\w-]+/y],                                   // at-rules
      ['n', /#[\da-f]{3,8}\b|-?\d*\.?\d+(?:px|r?em|ch|vh|vw|vmin|vmax|%|ms|s|deg|fr)?/iy],
      ['w', /-{0,2}[A-Za-z_][\w-]*/y],
    ],
  };

  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const span = (k, t) => `<span class="tk-${k}">${esc(t)}</span>`;

  function highlight(code, lang) {
    const rules = RULES[lang];
    let out = '', i = 0, depth = 0;
    while (i < code.length) {
      let hit = null;
      for (const [k, re] of rules) {
        re.lastIndex = i;
        const m = re.exec(code);
        if (m) { hit = [k, m[0]]; break; }
      }
      if (!hit) {
        const ch = code[i++];
        if (lang === 'css') { if (ch === '{') depth++; else if (ch === '}') depth = Math.max(0, depth - 1); }
        out += esc(ch);
        continue;
      }
      let [k, text] = hit;
      i += text.length;
      if (k === 'w') {
        const next = code.slice(i).match(/^\s*(.)/);
        const after = next ? next[1] : '';
        if (lang === 'js') {
          k = JS_KEYWORDS.has(text) ? 'k' : JS_VALUES.has(text) ? 'n' : after === '(' ? 'f' : '';
        } else {
          // CSS: inside a block, a word before ":" is a property, a word before "(" is a function.
          k = depth > 0 && after === ':' ? 'p' : after === '(' ? 'f' : '';
        }
      }
      out += k ? span(k, text) : esc(text);
    }
    return out;
  }

  window.podoHighlight = highlight;   // for demos that rewrite their own code: podoHighlight(text, 'css') returns HTML

  document.querySelectorAll('code[class*="language-"]').forEach((el) => {
    const lang = (el.className.match(/language-(\w+)/) || [])[1];
    if (RULES[lang]) el.innerHTML = highlight(el.textContent, lang);
  });
})();
