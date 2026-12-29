/* podo.lt: the shared helpers, the sticky figures and D (Dials). The inspector is in inspect.js.
   No dependencies. Everything here is optional: the page reads fine without it. */
(() => {
  'use strict';

  const root = document.documentElement;
  const body = document.body;
  const canHover = !matchMedia('(hover: none)').matches;   // inspect + dials are desktop-only
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const EASE = 'cubic-bezier(0.2, 0, 0, 1)';
  const isNote = body.classList.contains('note-page');
  const STORE = 'podo.dials';
  const DIALS_ENABLED = true;   // set to false to switch the panel and the D key off
  const CUSTOM_FONTS = ['Signifier', 'Söhne'];

  const spring = { stiffness: 170, damping: 26 };   // default for <spring-demo>: critically damped, no bounce
  const fmt = (v) => String(Math.round(v * 10) / 10);

  // A table wider than its column scrolls inside its own box. A keyboard needs to be able to focus the box to scroll it.
  const tables = () => document.querySelectorAll('.table').forEach((t) => {
    const wide = t.scrollWidth > t.clientWidth;
    if (wide && !t.hasAttribute('tabindex')) { t.tabIndex = 0; t.setAttribute('role', 'region'); t.setAttribute('aria-label', (t.querySelector('caption') || {}).textContent || 'Table'); }
    else if (!wide && t.dataset.scroll === 'auto') { t.removeAttribute('tabindex'); t.removeAttribute('role'); t.removeAttribute('aria-label'); }
    if (wide) t.dataset.scroll = 'auto';
  });
  tables();
  addEventListener('resize', tables);

  // Lists with their own bullets and numbers have list-style: none, and Safari then stops calling them lists.
  document.querySelectorAll('.entry .text :is(ul, ol), .toc ol').forEach((l) => l.setAttribute('role', 'list'));

  const h = (tag, attrs = {}, kids = []) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'text') n.textContent = v;
      else n.setAttribute(k, v);
    }
    n.append(...kids);
    return n;
  };

  /* ---------- Spring ---------- */
  // Unit spring from 1 to 0, sampled at 240 Hz, returned at 60 fps.
  function springCurve(stiffness, damping) {
    const dt = 1 / 240;
    const out = [1];
    let x = 1, v = 0;
    for (let i = 1; i < 240 * 4; i++) {
      v += (-stiffness * x - damping * v) * dt;
      x += v * dt;
      if (i % 4 === 0) out.push(x);
      if (Math.abs(x) < 0.0005 && Math.abs(v) < 0.005) break;
    }
    out.push(0);
    return out;
  }
  window.podo = { spring, springCurve };

  /* ---------- Sticky figures ---------- */
  // A figure column pins while its text is on screen (plain CSS sticky). One that is
  // taller than the window would be cut off while pinned, so it just scrolls instead.
  const figs = [...document.querySelectorAll('.figs')];
  if (figs.length) {
    const check = () => {
      const m = parseFloat(getComputedStyle(body).paddingTop) || 0;
      figs.forEach((f) => f.classList.toggle('tall', f.offsetHeight > innerHeight - 2 * m));
    };
    const ro = new ResizeObserver(check);
    figs.forEach((f) => ro.observe(f));
    addEventListener('resize', check);
    check();
  }

  if (!canHover) return;   // inspect + dials are for mouse + keyboard

  /* ---------- Shared with the inspector ---------- */
  // A hidden box whose width is any CSS length: how a token such as var(--gap) becomes pixels.
  const probe = h('div', { style: 'position:absolute;visibility:hidden;pointer-events:none;height:0' });
  body.append(probe);
  const px = (expr) => {
    probe.style.width = `calc(${expr})`;
    return probe.getBoundingClientRect().width;
  };

  // The panels dock in the corner. Dials sits lowest; the inspector's token readout opens above it.
  const dock = h('div', { id: 'dock' });
  body.append(dock);

  // inspect.js (loaded after this file) is the inspector. It reads these and adds window.podo.inspect, which Dials and the keys below call.
  Object.assign(window.podo, { h, px, fmt, dock });
  const inspector = () => window.podo.inspect;
  const relayout = () => { const i = inspector(); if (i) i.redraw(); };   // a Dials change moves things: the overlay follows
  addEventListener('resize', () => syncDials());

  /* ---------- Dials ---------- */
  const DEFS = [
    ['Type', [['fs', 'Text size', '--fs', 10, 24, 1]]],
    ['Layout', [
      ['measure', 'Measure', '--measure', 300, 900, 10],
      ['gap', 'Block gap', '--gap', 0, 80, 5],
      ['margin', 'Side margin', '--margin', 0, 200, 5],
    ]],
  ];

  let touched = {};
  if (DIALS_ENABLED) {
    try { touched = JSON.parse(sessionStorage.getItem(STORE) || '{}'); } catch (e) { touched = {}; }
  } else {
    // Off: forget anything Dials saved earlier, so no leftover size or theme keeps applying with no way to undo it.
    try { sessionStorage.removeItem(STORE); } catch (e) { /* private mode */ }
    root.removeAttribute('data-theme');
    root.removeAttribute('data-bp');
    root.removeAttribute('data-icons');
  }
  if (DIALS_ENABLED && touched.bp) root.setAttribute('data-bp', touched.bp);
  if (DIALS_ENABLED && touched.icons) root.setAttribute('data-icons', touched.icons);
  const save = () => {
    try {
      if (Object.keys(touched).length) sessionStorage.setItem(STORE, JSON.stringify(touched));
      else sessionStorage.removeItem(STORE);
    } catch (e) { /* private mode */ }
  };
  const current = (cssVar) => Math.round(px(`var(${cssVar})`));   // resolved px, whatever unit the token uses

  const dials = h('aside', { id: 'dials', class: 'panel', 'aria-label': 'Dials' });
  dials.hidden = true;
  const controls = {};   // key -> { input, out, cssVar }

  function slider(k, label, min, max, step, value, unit, onInput, cssVar) {
    const input = h('input', { type: 'range', min, max, step, value, 'aria-label': label, 'aria-valuetext': value + unit });
    const out = h('output', { text: value + unit });
    input.addEventListener('input', () => {
      out.textContent = input.value + unit;
      input.setAttribute('aria-valuetext', input.value + unit);   // "15 px", not just "15"
      onInput(Number(input.value));
    });
    controls[k] = { input, out, unit, cssVar };
    return h('div', { class: 'dial' }, [h('span', { text: label }), out, input]);
  }

  const groups = DEFS.map(([title, items]) =>
    h('div', { class: 'dials-group' }, [
      h('h3', { text: title }),
      ...items.map(([k, label, cssVar, min, max, step]) =>
        slider(k, label, min, max, step, touched[k] ?? current(cssVar), 'px', (v) => {
          touched[k] = v;
          root.style.setProperty(cssVar, v + 'px');
          save(); relayout();
        }, cssVar)),
    ])
  );
  DEFS.flatMap(([, items]) => items).forEach(([k, , cssVar]) => {
    if (touched[k] != null) root.style.setProperty(cssVar, touched[k] + 'px');
  });

  const themeGroup = h('div', { class: 'dials-group' }, [h('h3', { text: 'Theme' })]);
  const theme = h('div', { class: 'theme', role: 'radiogroup', 'aria-label': 'Theme' });
  // One switch for the common case: light or dark, whatever the system says right now.
  const darkQuery = matchMedia('(prefers-color-scheme: dark)');
  const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : darkQuery.matches);
  const darkInput = h('input', { type: 'checkbox', role: 'switch' });
  const syncDark = () => { darkInput.checked = isDark(); };
  const setTheme = (name) => {
    if (name === 'system') { delete touched.theme; root.removeAttribute('data-theme'); }
    else { touched.theme = name; root.setAttribute('data-theme', name); }
    save();
    syncDark();
  };
  darkInput.addEventListener('change', () => {
    const name = darkInput.checked ? 'dark' : 'light';
    theme.querySelector(`input[value="${name}"]`).checked = true;
    setTheme(name);
  });
  darkQuery.addEventListener('change', syncDark);   // the system flips while "system" is chosen
  const darkSwitch = h('label', { class: 'switch' }, [h('span', { text: 'Dark mode' }), darkInput, h('i')]);
  ['system', 'light', 'dark'].forEach((name) => {
    const input = h('input', { type: 'radio', name: 'theme', value: name });
    input.checked = (touched.theme || 'system') === name;
    input.addEventListener('change', () => setTheme(name));
    theme.append(h('label', {}, [input, h('span', { text: name })]));
  });
  syncDark();
  themeGroup.append(darkSwitch, theme);

  // Single-key shortcuts (WCAG 2.1.4): on by default; off, only Alt+I and Alt+D work, so speech input and stray keys cannot trigger them.
  const keysInput = h('input', { type: 'checkbox', role: 'switch' });
  keysInput.checked = touched.keys !== false;
  keysInput.addEventListener('change', () => {
    if (keysInput.checked) delete touched.keys; else touched.keys = false;
    save();
  });
  const keysGroup = h('div', { class: 'dials-group' }, [h('h3', { text: 'Keyboard' }), h('label', { class: 'switch' }, [h('span', { text: 'I and D without Alt' }), keysInput, h('i')])]);

  // Blueprint colour: the inspect overlay's one colour. Cobalt is the default; Ink is plain black.
  const BP = [['cobalt', 'Cobalt'], ['klein', 'Klein'], ['electric', 'Electric'], ['azure', 'Azure'], ['ink', 'Ink']];
  const bpGroup = h('div', { class: 'dials-group' }, [h('h3', { text: 'Blueprint' })]);
  const bpBox = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Blueprint colour' });
  BP.forEach(([id, name]) => {
    const input = h('input', { type: 'radio', name: 'blueprint', value: id });
    input.checked = (touched.bp || 'cobalt') === id;
    input.addEventListener('change', () => {
      if (id === 'cobalt') { delete touched.bp; root.removeAttribute('data-bp'); }
      else { touched.bp = id; root.setAttribute('data-bp', id); }
      save();
    });
    bpBox.append(h('label', { 'data-bp': id }, [input, h('span', {}, [h('i'), name])]));
  });
  bpGroup.append(bpBox);

  // Icon set: the icons on the page (back arrow, bullets, compare handle, the close button here) come from one of
  // four open-source sets, or the old Unicode characters. Each option previews its own set.
  const IC = [['tabler', 'Tabler'], ['radix', 'Radix'], ['lucide', 'Lucide'], ['phosphor', 'Phosphor'], ['text', 'Text']];
  const icGroup = h('div', { class: 'dials-group' }, [h('h3', { text: 'Icons' })]);
  const icBox = h('div', { class: 'swatches icons', role: 'radiogroup', 'aria-label': 'Icon set' });
  IC.forEach(([id, name]) => {
    const input = h('input', { type: 'radio', name: 'icons', value: id });
    input.checked = (touched.icons || 'tabler') === id;
    input.addEventListener('change', () => {
      if (id === 'tabler') { delete touched.icons; root.removeAttribute('data-icons'); }
      else { touched.icons = id; root.setAttribute('data-icons', id); }
      save();
    });
    const preview = ['x', 'back', 'h'].map((k) => h('b', { class: 'ic ic-' + k, 'aria-hidden': 'true' }));
    icBox.append(h('label', { 'data-icons': id }, [input, h('span', {}, [...preview, name])]));
  });
  icGroup.append(icBox);

  const btn = (text, fn) => {
    const b = h('button', { type: 'button', class: 'btn', text });
    b.addEventListener('click', fn);
    return b;
  };
  const copyBtn = btn('Copy CSS', async () => {
    const lines = DEFS.flatMap(([, items]) => items)
      .filter(([k]) => touched[k] != null)
      .map(([k, , cssVar]) => `  ${cssVar}: ${touched[k]}px;`);
    let css = lines.length ? `:root {\n${lines.join('\n')}\n}` : '/* nothing changed */';
    try { await navigator.clipboard.writeText(css); copyBtn.textContent = 'Copied'; }
    catch (e) { copyBtn.textContent = 'Not allowed'; }
    setTimeout(() => { copyBtn.textContent = 'Copy CSS'; }, 1200);
  });
  const resetBtn = btn('Reset', () => {
    touched = {};
    save();
    DEFS.flatMap(([, items]) => items).forEach(([, , cssVar]) => root.style.removeProperty(cssVar));
    root.removeAttribute('data-theme');
    root.removeAttribute('data-bp');
    theme.querySelector('input[value="system"]').checked = true;
    syncDark();
    bpBox.querySelector('input[value="cobalt"]').checked = true;
    keysInput.checked = true;
    root.removeAttribute('data-icons');
    icBox.querySelector('input[value="tabler"]').checked = true;
    syncDials();
    relayout();
    document.dispatchEvent(new CustomEvent('podo:reset'));   // the other panels' own groups (the dither) follow
  });
  const actions = h('div', { class: 'dials-actions' }, []);
  actions.append(resetBtn, copyBtn);

  const close = h('button', { type: 'button', class: 'btn btn-bare', 'aria-label': 'Close dials' }, [h('span', { class: 'ic ic-x', 'aria-hidden': 'true' })]);
  close.addEventListener('click', () => setDials(false));
  dials.append(
    h('div', { class: 'dials-head' }, [h('h2', { text: 'Dials' }), close]),
    h('div', { class: 'dials-body' }, [...groups, themeGroup, bpGroup, icGroup, keysGroup, actions])
  );

  // Keep untouched sliders in step with the breakpoint (margin is 100 / 50 / 20).
  function syncDials() {
    Object.entries(controls).forEach(([k, c]) => {
      if (!c.cssVar || touched[k] != null) return;
      const v = current(c.cssVar);
      c.input.value = v;
      c.out.textContent = v + c.unit;
      c.input.setAttribute('aria-valuetext', v + c.unit);
    });
  }

  if (DIALS_ENABLED) { if (isNote) dock.prepend(dials); else { dials.classList.add('top'); body.append(dials); } }
  // A panel: grows from the corner it sits in (scale .98, 350 ms); closing is quicker (scale .99, 150 ms).
  dials.style.transformOrigin = isNote ? 'bottom right' : 'top right';
  // Focus: opening moves it into the panel, closing hands it back to where it was (WCAG 2.4.3).
  // Without this, a keyboard user would have to Tab through the whole page to reach the panel.
  let opener = null;
  let isOpen = false;
  // Pressing the key again mid-flight reverses from wherever the panel is, instead of jumping to the end first.
  function setDials(on) {
    if (on === isOpen) return;
    isOpen = on;
    const moving = dials.getAnimations().length > 0;
    const now = moving ? parseFloat(getComputedStyle(dials).opacity) : (on ? 0 : 1);   // 0 to 1: how visible it is right now
    dials.getAnimations().forEach((a) => a.cancel());
    if (on) {
      opener = document.activeElement;
      dials.hidden = false;
      syncDials();
      const first = dials.querySelector('input');
      if (first) first.focus({ preventScroll: true });
      if (!reduce.matches) {
        const t = 350 * (1 - now);   // the part of the 350 ms still to go
        dials.animate([{ opacity: now, transform: `scale(${0.98 + 0.02 * now})` }, { opacity: 1, transform: 'none' }], { duration: t, easing: EASE });
      }
      return;
    }
    if (dials.contains(document.activeElement) && opener && opener.isConnected) opener.focus({ preventScroll: true });
    opener = null;
    if (reduce.matches) {
      dials.hidden = true;
    } else {
      dials.animate([{ opacity: now, transform: `scale(${0.99 + 0.01 * now})` }, { opacity: 0, transform: 'scale(.99)' }], { duration: 150 * now, easing: EASE, fill: 'forwards' })
        .onfinish = () => { dials.hidden = true; };
    }
  }

  // Tabbing out of the panel closes it, so focus never sits on a panel that has nothing to do with where the reader went.
  let tabbed = false;
  addEventListener('keydown', (e) => { tabbed = e.key === 'Tab'; }, true);
  addEventListener('pointerdown', () => { tabbed = false; }, true);
  dials.addEventListener('focusout', (e) => {
    if (isOpen && tabbed && e.relatedTarget && !dials.contains(e.relatedTarget)) setDials(false);
  });

  /* ---------- Keyboard ---------- */
  // I and D, plain or with Alt. Single-letter shortcuts can clash with speech input (WCAG 2.1.4); these only
  // toggle two visual overlays, are never active in a text field, and Esc closes both.
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey) return;
    const t = e.target;
    if (t.closest && t.closest('textarea,select,[contenteditable="true"]')) return;
    if (t.tagName === 'INPUT' && !['range', 'radio', 'checkbox'].includes(t.type)) return;
    if (e.repeat) return;   // holding the key must not flicker the panel
    const key = e.code === 'KeyI' ? 'i' : e.code === 'KeyD' ? 'd' : '';
    if (key && !e.altKey && touched.keys === false) return;   // plain I and D are switched off in Dials
    if (key === 'i' && !e.shiftKey) { const i = inspector(); if (i) { e.preventDefault(); i.toggle(); } }
    else if (key === 'd' && !e.shiftKey && DIALS_ENABLED) { e.preventDefault(); setDials(!isOpen); }
    else if (e.key === 'Escape' && !e.altKey) {
      const i = inspector();
      if (i) i.hideHover();   // Esc also dismisses the hover blueprint (WCAG 1.4.13)
      if (isOpen) setDials(false);
      else if (i) i.escape();   // lets go of a pinned block first, then closes the overlay
    }
  });
})();
