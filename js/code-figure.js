/* <code-figure>: one or more code blocks in a figure, with file tabs, line numbers, highlighted lines, diff marks and a copy button.
   Write plain <pre><code class="language-js"> blocks inside it; without this script they are simply stacked, still readable.

     <code-figure>
       <pre data-file="button.css" data-hl="3,5-6"><code class="language-css">…</code></pre>
       <pre data-file="button.diff.css" data-add="4-5" data-del="2"><code class="language-css">…</code></pre>
     </code-figure>

   data-file   the tab name (one block: shown as a plain title, no tabs)
   data-hl     lines to point at, "3,5-6"
   data-add / data-del   lines added or removed; marked with + and − in the gutter
   data-start  number of the first line (default 1)
   Load highlight.js before this script so the colours are already in the markup. */
class CodeFigure extends HTMLElement {
  connectedCallback() {
    if (this.built) return;
    this.built = true;
    const pres = [...this.querySelectorAll(':scope > pre')];
    if (!pres.length) return;
    const uid = 'cf' + Math.random().toString(36).slice(2, 7);

    const bar = document.createElement('div');
    bar.className = 'cf-bar';
    const tabs = document.createElement('div');
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'cf-copy';
    copy.textContent = 'Copy';

    const panels = pres.map((pre, i) => {
      const panel = document.createElement('div');
      panel.className = 'cf-panel';
      panel.id = `${uid}-p${i}`;
      const text = pre.textContent.replace(/\n$/, '');
      const count = text.split('\n').length;
      const start = parseInt(pre.dataset.start || '1', 10);
      // Every line is a block of its own, so a long line can wrap and the number, the bar and the mark stay with it.
      const kind = {};
      [['hl', pre.dataset.hl, ''], ['add', pre.dataset.add, '+'], ['del', pre.dataset.del, '\u2212']].forEach(([cls, spec, sign]) =>
        parseRanges(spec).forEach((n) => { if (n >= 1 && n <= count) kind[n] = { cls, sign }; }));
      const code = pre.querySelector('code') || pre;
      const rows = splitLines(code.innerHTML.replace(/\n$/, ''));
      code.innerHTML = rows.map((html, n) => {
        const k = kind[n + 1];
        return `<span class="cf-l${k ? ' ' + k.cls : ''}"><span class="cf-n" aria-hidden="true">${start + n}</span>${k && k.sign ? `<span class="cf-m" aria-hidden="true">${k.sign}</span>` : ''}${html}\n</span>`;
      }).join('');
      panel.style.setProperty('--cf-digits', String(String(start + count - 1).length));
      pre.setAttribute('tabindex', '0');
      pre.setAttribute('role', 'region');
      // The marks are drawn, not written, so say them: "Code: button.css. Lines 4 to 5 added, line 2 removed."
      const said = [say(pre.dataset.add, 'added'), say(pre.dataset.del, 'removed'), say(pre.dataset.hl, 'highlighted')].filter(Boolean).join(', ');
      pre.setAttribute('aria-label', `Code: ${pre.dataset.file || 'snippet'}${said ? '. ' + said[0].toUpperCase() + said.slice(1) + '.' : ''}`);
      panel.append(pre);
      return { panel, pre, text, name: pre.dataset.file || '' };
    });

    if (panels.length > 1) {
      tabs.className = 'cf-tabs';
      tabs.setAttribute('role', 'tablist');
      panels.forEach((p, i) => {
        const t = document.createElement('button');
        t.type = 'button';
        t.className = 'cf-tab';
        t.setAttribute('role', 'tab');
        t.id = `${uid}-t${i}`;
        t.textContent = p.name;
        t.setAttribute('aria-controls', p.panel.id);
        p.panel.setAttribute('role', 'tabpanel');
        p.panel.setAttribute('aria-labelledby', t.id);
        tabs.append(t);
        p.tab = t;
      });
    } else {
      tabs.className = 'cf-name';
      tabs.textContent = panels[0].name;
    }

    const show = (i, focus) => {
      panels.forEach((p, n) => {
        p.panel.hidden = n !== i;
        if (p.tab) {
          p.tab.setAttribute('aria-selected', String(n === i));
          p.tab.tabIndex = n === i ? 0 : -1;
        }
      });
      this.current = i;
      if (focus && panels[i].tab) panels[i].tab.focus();
    };
    tabs.addEventListener('click', (e) => {
      const i = panels.findIndex((p) => p.tab === e.target);
      if (i > -1) show(i);
    });
    tabs.addEventListener('keydown', (e) => {   // arrow keys move between tabs, as in any tablist
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (e.key === 'Home') { e.preventDefault(); return show(0, true); }
      if (e.key === 'End') { e.preventDefault(); return show(panels.length - 1, true); }
      if (step) { e.preventDefault(); show((this.current + step + panels.length) % panels.length, true); }
    });

    copy.addEventListener('click', async () => {
      const text = panels[this.current].text;   // the code itself, without the line numbers
      try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied'; status.textContent = 'Copied'; }
      catch { copy.textContent = 'Press Cmd C'; selectAll(panels[this.current].pre); }
      clearTimeout(this.t);
      this.t = setTimeout(() => { copy.textContent = 'Copy'; status.textContent = ''; }, 1500);
    });

    const status = document.createElement('span');
    status.className = 'sr';
    status.setAttribute('role', 'status');   // says "Copied" to a screen reader
    bar.append(copy, status, tabs);   // Copy on the left, the file tabs on the right, clear of the frame's label at the top left
    this.replaceChildren(bar, ...panels.map((p) => p.panel));
    show(0);
  }
}

// "4-5,9" → "lines 4 to 5, line 9 added"
function say(spec, word) {
  const parts = (spec || '').split(',').map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return '';
  const text = parts.map((p) => p.replace('-', ' to ')).join(', ');
  return `${/[-,]/.test(spec) ? 'lines' : 'line'} ${text} ${word}`;
}

// The highlighted markup of a block, cut into lines. A token that runs over several lines (a comment) is closed at the end of each line and opened again on the next.
function splitLines(html) {
  const lines = [];
  const open = [];
  let cur = '';
  for (const tok of html.match(/<span[^>]*>|<\/span>|\n|[^<\n]+|</g) || []) {
    if (tok === '\n') { lines.push(cur + '</span>'.repeat(open.length)); cur = open.join(''); continue; }
    cur += tok;
    if (tok.startsWith('<span')) open.push(tok);
    else if (tok === '</span>') open.pop();
  }
  lines.push(cur + '</span>'.repeat(open.length));
  return lines;
}

// "3,5-6" → [3, 5, 6]
function parseRanges(spec) {
  const out = [];
  (spec || '').split(',').forEach((part) => {
    const [a, b = a] = part.trim().split('-').map(Number);
    if (a) for (let n = a; n <= (b || a); n++) out.push(n);
  });
  return out;
}
function selectAll(node) {
  const r = document.createRange();
  r.selectNodeContents(node);
  const s = getSelection();
  s.removeAllRanges();
  s.addRange(r);
}
customElements.define('code-figure', CodeFigure);
