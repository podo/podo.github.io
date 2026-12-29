/* podo.lt: the inspector.

   Rest on a block         its outline and spec
   Hold Alt                its four sides, each measured to the nearest neighbour or edge
   Alt, near one edge      that side only; the other three dim
   I                       every block at once, with the token readout
   Click (with I on)       pin a block. Alt over another one then draws the distance between the two
   Ctrl or Cmd             the innermost element under the pointer, not the block
   Arrow keys              walk the pinned element: parent, child, previous, next
   C                       copy the pinned element's spec
   Esc                     let go of the pin; again, close the overlay

   The first half is geometry and is pure (rectangles in, lines out); scripts/test-inspect.mjs runs it in Node.
   The second half draws it. No dependencies. Everything here is optional: the page reads fine without it. */
(() => {
  'use strict';

  /* ---------- Geometry: pure, in page coordinates ---------- */
  const SIDES = ['top', 'right', 'bottom', 'left'];
  const mk = (l, t, r, b) => ({ l, t, r, b, w: r - l, h: b - t });
  const mid = (a, b) => (a + b) / 2;
  const overlapX = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l);
  const overlapY = (a, b) => Math.min(a.b, b.b) - Math.max(a.t, b.t);
  const fmt = (v) => String(Math.round(v * 10) / 10);

  // The gap from a's side to b, or null when b is not on that side or shares no width (or height) with a.
  function facing(a, b, side) {
    if (side === 'top') return b.b <= a.t + 0.5 && overlapX(a, b) > 1 ? Math.max(0, a.t - b.b) : null;
    if (side === 'bottom') return b.t >= a.b - 0.5 && overlapX(a, b) > 1 ? Math.max(0, b.t - a.b) : null;
    if (side === 'left') return b.r <= a.l + 0.5 && overlapY(a, b) > 1 ? Math.max(0, a.l - b.r) : null;
    return b.l >= a.r - 0.5 && overlapY(a, b) > 1 ? Math.max(0, b.l - a.r) : null;
  }

  // The closest rectangle in the pool on one side of a: { gap, i } or null.
  function nearest(a, pool, side) {
    let best = null;
    pool.forEach((b, i) => {
      const g = facing(a, b, side);
      if (g !== null && (best === null || g < best.gap)) best = { gap: g, i };
    });
    return best;
  }

  // How far a's side is from the inside edge of a container c (negative when a pokes out).
  function toEdge(a, c, side) {
    if (side === 'top') return a.t - c.t;
    if (side === 'right') return c.r - a.r;
    if (side === 'bottom') return c.b - a.b;
    return a.l - c.l;
  }

  // The line that measures one side of a, drawn across the middle of what a shares with the thing it is measured to.
  function segFor(a, side, gap, o) {
    const x = o ? mid(Math.max(a.l, o.l), Math.min(a.r, o.r)) : mid(a.l, a.r);
    const y = o ? mid(Math.max(a.t, o.t), Math.min(a.b, o.b)) : mid(a.t, a.b);
    if (side === 'top') return { side, v: gap, x1: x, y1: a.t - gap, x2: x, y2: a.t };
    if (side === 'bottom') return { side, v: gap, x1: x, y1: a.b, x2: x, y2: a.b + gap };
    if (side === 'left') return { side, v: gap, x1: a.l - gap, y1: y, x2: a.l, y2: y };
    return { side, v: gap, x1: a.r, y1: y, x2: a.r + gap, y2: y };
  }

  // Which edge of a the point is within `zone` of, or null when it is in the middle.
  function edgeSide(a, x, y, zone) {
    const d = [y - a.t, a.r - x, a.b - y, x - a.l];   // top, right, bottom, left
    let k = 0;
    d.forEach((v, i) => { if (v < d[k]) k = i; });
    return d[k] <= zone ? SIDES[k] : null;
  }

  // The distances between two rectangles, as lines.
  //   one inside the other   the four inner distances
  //   apart on an axis       the gap on that axis (a dashed lead joins the line to the box when they only meet diagonally)
  //   crossing               the offsets between the matching edges
  function relate(a, b) {
    const segs = [];
    const add = (x1, y1, x2, y2, kind) => {
      const v = Math.abs(x2 - x1) + Math.abs(y2 - y1);
      if (v >= 0.5 || kind === 'lead') segs.push({ kind, v, x1, y1, x2, y2 });
    };
    const inside = (o, i) => i.l >= o.l - 0.5 && i.r <= o.r + 0.5 && i.t >= o.t - 0.5 && i.b <= o.b + 0.5;
    if (inside(a, b) || inside(b, a)) {
      const [o, i] = inside(a, b) ? [a, b] : [b, a];
      const cx = mid(i.l, i.r), cy = mid(i.t, i.b);
      add(cx, o.t, cx, i.t, 'inner');
      add(cx, i.b, cx, o.b, 'inner');
      add(o.l, cy, i.l, cy, 'inner');
      add(i.r, cy, o.r, cy, 'inner');
      return segs;
    }
    const ox = overlapX(a, b), oy = overlapY(a, b);
    const gapX = a.r <= b.l + 0.5 ? [a, b] : b.r <= a.l + 0.5 ? [b, a] : null;   // [the left one, the right one]
    const gapY = a.b <= b.t + 0.5 ? [a, b] : b.b <= a.t + 0.5 ? [b, a] : null;   // [the upper one, the lower one]
    if (gapX) {
      const [p, q] = gapX;
      const y = oy > 1 ? mid(Math.max(a.t, b.t), Math.min(a.b, b.b)) : mid(a.t, a.b);
      add(p.r, y, q.l, y, 'gap');
      if (oy <= 1) {
        const x = b === p ? p.r : q.l;
        const ty = y < b.t ? b.t : y > b.b ? b.b : y;
        if (ty !== y) add(x, y, x, ty, 'lead');
      }
    }
    if (gapY) {
      const [p, q] = gapY;
      const x = ox > 1 ? mid(Math.max(a.l, b.l), Math.min(a.r, b.r)) : mid(a.l, a.r);
      add(x, p.b, x, q.t, 'gap');
      if (ox <= 1) {
        const y = b === p ? p.b : q.t;
        const tx = x < b.l ? b.l : x > b.r ? b.r : x;
        if (tx !== x) add(x, y, tx, y, 'lead');
      }
    }
    if (!gapX && !gapY) {
      const y = mid(Math.max(a.t, b.t), Math.min(a.b, b.b));
      const x = mid(Math.max(a.l, b.l), Math.min(a.r, b.r));
      add(Math.min(a.l, b.l), y, Math.max(a.l, b.l), y, 'offset');
      add(Math.min(a.r, b.r), y, Math.max(a.r, b.r), y, 'offset');
      add(x, Math.min(a.t, b.t), x, Math.max(a.t, b.t), 'offset');
      add(x, Math.min(a.b, b.b), x, Math.max(a.b, b.b), 'offset');
    }
    return segs;
  }

  // Everything sits on a 5 px grid. A distance that does not is marked.
  const offGrid = (v) => Math.abs(v - Math.round(v / 5) * 5) > 0.5;
  const tokenFor = (v, table) => { for (const k in table) if (Math.abs(table[k] - v) < 0.5) return k; return ''; };
  const label = (v, table, grid) => fmt(v) + (tokenFor(v, table) ? ' · ' + tokenFor(v, table) : '') + (grid && offGrid(v) ? ' !' : '');

  const podo = (window.podo = window.podo || {});
  podo.geo = { SIDES, mk, facing, nearest, toEdge, segFor, edgeSide, relate, offGrid, tokenFor, label };
  if (!podo.px) return;   // site.js stops short on a touch screen: there is no hover and no keyboard to inspect with

  /* ---------- Reading the page ---------- */
  const { h, px, dock } = podo;
  const root = document.documentElement;
  const body = document.body;
  const SEL = 'h1,h2,p,blockquote,.text li,.notes li,.table,details,figure,.frame,footer ul,footer p';   // .frame: a note in the text is a box of its own, not just the paragraph inside it
  const UI = '#dock,#dials,#inspect,.guide,dialog';
  const CUSTOM_FONTS = ['Signifier', 'Söhne'];
  const ZONE = 8;   // px from an edge that counts as "that side"

  const outermost = (n) => {
    let el = n && n.closest ? n.closest(SEL) : null;
    while (el && el.parentElement && el.parentElement.closest(SEL)) el = el.parentElement.closest(SEL);
    return el && !el.closest(UI) ? el : null;
  };
  const blocks = () =>
    [...document.querySelectorAll(SEL)].filter(
      (n) => !n.closest(UI) && !(n.parentElement && n.parentElement.closest(SEL)) && n.getClientRects().length
    );
  const shown = (n) => n.nodeType === 1 && n.getClientRects().length > 0 && !n.closest(UI);
  const rect = (n) => {
    const r = n.getBoundingClientRect();
    return mk(r.left + scrollX, r.top + scrollY, r.right + scrollX, r.bottom + scrollY);
  };
  // What is inside an element's padding: where its children can be.
  const contentRect = (n) => {
    const r = rect(n), cs = getComputedStyle(n);
    const f = (p) => parseFloat(cs[p]) || 0;
    return mk(r.l + f('borderLeftWidth') + f('paddingLeft'), r.t + f('borderTopWidth') + f('paddingTop'),
      r.r - f('borderRightWidth') - f('paddingRight'), r.b - f('borderBottomWidth') - f('paddingBottom'));
  };

  // The block under the pointer, or with Ctrl or Cmd held, the innermost element.
  const targetOf = (n, deep) => {
    if (!n || !n.closest || n.closest(UI)) return null;
    if (deep) return n === root || n === body ? null : n;
    return outermost(n);
  };

  // Tokens as pixels right now (Dials can change them), and the type styles they make.
  const snapshot = () => ({
    dist: { margin: px('var(--margin)'), gap: px('var(--gap)') },
    size: { measure: px('var(--measure)') },
    styles: [['h1', '--fs-h', '--lh-h'], ['h2', '--fs-h2', '--lh-h2'], ['text', '--fs', '--lh'], ['caption', '--fs-c', '--fs'], ['code', '--fs-c', '--lh-c'], ['label', '--fs-s', '--lh-s']]
      .map(([name, f, l]) => ({ name, fs: px(`var(${f})`), lh: px(`var(${l})`) })),
  });

  const fontLoaded = (family, weight, style) => {
    for (const f of document.fonts) {
      if (f.family.replace(/["']/g, '') !== family || f.status !== 'loaded') continue;
      if ((f.weight === 'normal' ? '400' : f.weight) === String(weight) && f.style === style) return true;
    }
    return false;
  };

  // { name, spec, flat }: the two lines of a chip, and the one line the full overlay uses.
  function describe(n, r, snap) {
    const size = `${Math.round(r.w)} × ${Math.round(r.h)}`;
    if (n.matches('figure, .frame')) {
      const f = n.matches('[data-label]') ? n : n.querySelector('[data-label]');
      const name = f ? f.dataset.label : 'figure';
      return { name, spec: size, flat: `${name} · ${size}` };
    }
    const cs = getComputedStyle(n);
    const fam = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim();
    const fs = parseFloat(cs.fontSize), lh = parseFloat(cs.lineHeight);
    const ok = !CUSTOM_FONTS.includes(fam) || fontLoaded(fam, cs.fontWeight, cs.fontStyle);
    const spec = [
      fam + (cs.fontWeight !== '400' ? ' ' + cs.fontWeight : ''),
      `${fmt(fs)}/${isNaN(lh) ? 'normal' : fmt(lh)}`,
      size,
    ].join(' · ') + (ok ? '' : ' (fallback)');
    const hit = snap.styles.find((s) => Math.abs(s.fs - fs) < 0.1 && Math.abs(s.lh - lh) < 0.1);
    let style = hit ? hit.name : '';
    if (style === 'label' && parseInt(cs.fontWeight, 10) < 600) style = 'small';
    const tag = n.localName;
    return { name: style && style !== tag ? `${tag} · ${style}` : tag, spec, flat: spec };
  }

  // padding and margin, only when there is some
  function boxLines(n) {
    const cs = getComputedStyle(n);
    const four = (p) => ['Top', 'Right', 'Bottom', 'Left'].map((s) => parseFloat(cs[p + s]) || 0);
    const pad = four('padding'), mar = four('margin');
    const out = [];
    if (pad.some(Boolean)) out.push('padding ' + pad.map(fmt).join(' '));
    if (mar.some(Boolean)) out.push('margin ' + mar.map(fmt).join(' '));
    return out;
  }
  const richLines = (n, r, snap) => { const d = describe(n, r, snap); return [d.name, d.spec, ...boxLines(n)]; };

  /* ---------- Layers ---------- */
  const layer = h('div', { id: 'inspect', 'aria-hidden': 'true' });
  const allLayer = h('div', { class: 'i-all' });   // fades in and out with the I key
  const hoverLayer = h('div', { class: 'i-hover' });   // fades in when a block is rested on, out when the pointer leaves
  const pinLayer = h('div', { class: 'i-live' });   // the pinned block
  const measureLayer = h('div', { class: 'i-live' });   // what Alt measures: instant, it follows the pointer
  layer.append(allLayer, hoverLayer, pinLayer, measureLayer);
  body.append(layer, h('div', { class: 'guide a' }), h('div', { class: 'guide b' }));

  // The overlay is exactly as tall as the page (see inspect.css), so drawing past the bottom cannot make the page scroll.
  const fit = () => {
    layer.style.height = '0';
    layer.style.height = Math.max(root.scrollHeight, innerHeight) + 'px';
  };

  // A chip of one or more lines, above the box when there is room, inside its top edge when there is not.
  function chip(parent, text, r, gapAbove) {
    const c = h('div', { class: 'i-chip' }, [].concat(text).map((t) => h('div', { text: t })));
    parent.append(c);
    const w = c.offsetWidth, ht = c.offsetHeight;
    const maxR = root.clientWidth;
    if (gapAbove == null || gapAbove >= ht) {
      c.style.left = Math.max(0, Math.min(r.l, maxR - w)) + 'px';
      c.style.top = Math.max(0, r.t - ht) + 'px';
    } else {
      c.style.left = Math.max(0, Math.min(r.r - w, maxR - w)) + 'px';
      c.style.top = r.t + 'px';
    }
  }
  function box(parent, r, cls) {
    const b = h('div', { class: 'i-box' + (cls ? ' ' + cls : '') });
    Object.assign(b.style, { left: r.l + 'px', top: r.t + 'px', width: r.w + 'px', height: r.h + 'px' });
    parent.append(b);
  }
  function gap(parent, g) {
    const s = h('div', { class: 'i-gap' });
    Object.assign(s.style, { left: Math.round(g.l) + 'px', top: Math.round(g.t) + 'px', width: Math.round(g.w) + 'px', height: Math.round(g.g) + 'px' });   // whole pixels keep the hatch lines crisp
    const num = h('div', { class: 'i-num', text: fmt(g.g) });
    Object.assign(num.style, { left: g.l + g.w / 2 + 'px', top: g.t + g.g / 2 + 'px' });
    parent.append(s, num);
  }
  // A measuring line with a tick at each end and its number beside it. `lead` is the dashed joint between a line and a box it only meets diagonally.
  function rule(parent, s, o) {
    const horizontal = Math.abs(s.y1 - s.y2) < 0.01;
    const lead = s.kind === 'lead';
    const L = Math.round(Math.min(s.x1, s.x2)), T = Math.round(Math.min(s.y1, s.y2));
    const len = Math.round(horizontal ? Math.abs(s.x2 - s.x1) : Math.abs(s.y2 - s.y1));
    const el = h('div', { class: 'i-rule' + (horizontal ? '' : ' v') + (lead ? ' lead' : '') + (s.edge ? ' edge' : '') + (o.dim ? ' i-dim' : '') });
    Object.assign(el.style, { left: L + 'px', top: T + 'px', [horizontal ? 'width' : 'height']: Math.max(1, len) + 'px' });
    parent.append(el);
    if (lead) return;
    const num = h('div', { class: 'i-num ' + (horizontal ? 'a' : 'r') + (o.dim ? ' i-dim' : ''), text: label(s.v, o.snap.dist, !s.edge && (s.kind === undefined || s.kind === 'gap')) });   // only a gap is held to the 5 px grid
    Object.assign(num.style, { left: (L + (horizontal ? len / 2 : 0)) + 'px', top: (T + (horizontal ? 0 : len / 2)) + 'px' });
    parent.append(num);
  }

  /* ---------- Hover and the full overlay ---------- */
  // Gap above each block, against the nearest block above it that shares some width.
  function gapsOf(rects) {
    const out = [];
    rects.forEach((a, i) => {
      const f = nearest(a, rects.filter((_, j) => j !== i), 'top');
      if (!f || f.gap < 1) return;
      const j = f.i >= i ? f.i + 1 : f.i;
      const b = rects[j];
      const l = Math.max(a.l, b.l);
      out.push({ i, j, g: f.gap, l, t: b.b, w: Math.min(a.r, b.r) - l });
    });
    return out;
  }

  // The whole page when `only` is empty, one block (and the gaps around it) when it is a block, one box when it is deeper than that.
  function draw(parent, only) {
    parent.replaceChildren();
    const snap = snapshot();
    const list = blocks();
    const rects = list.map(rect);
    const pick = only ? list.indexOf(only) : -1;
    if (only && pick < 0) {   // a deep target: its own box, no neighbours
      const r = rect(only);
      box(parent, r);
      chip(parent, richLines(only, r, snap), r, null);
      return;
    }
    const gaps = gapsOf(rects);
    const above = new Map(gaps.map((g) => [g.i, g.g]));
    list.forEach((n, i) => {
      if (only && i !== pick) return;
      box(parent, rects[i]);
      const d = describe(n, rects[i], snap);
      chip(parent, only ? [d.name, d.spec, ...boxLines(n)] : d.flat, rects[i], above.get(i));
    });
    gaps.forEach((g) => {
      if (!only || g.i === pick || g.j === pick) gap(parent, g);
    });
  }

  let hoverTimer = 0, hoverEl = null, pressed = false, inspecting = false, hoverClear = 0;
  let alt = false, deep = false, measured = false;   // keys held now; whether Alt has drawn anything since it went down
  let pinned = null, note = '', lastRelation = [];
  const pointer = { x: -1, y: -1 };
  const hideHover = () => {
    clearTimeout(hoverTimer);
    hoverEl = null;
    hoverLayer.classList.remove('on');
    clearTimeout(hoverClear);
    hoverClear = setTimeout(() => hoverLayer.replaceChildren(), 120);   // after the fade out
  };
  const showHover = (n) => {
    clearTimeout(hoverClear);
    fit();
    draw(hoverLayer, n);
    void hoverLayer.offsetWidth;   // so the fade starts from 0, not from the end
    hoverLayer.classList.add('on');
  };

  /* ---------- Alt: measuring ---------- */
  // What to measure this element against: the other blocks when it is one, its siblings when it is deeper.
  const poolOf = (n) => {
    if (outermost(n) === n) return blocks().filter((b) => b !== n).map((el) => ({ el, r: rect(el) }));
    return [...(n.parentElement ? n.parentElement.children : [])].filter((el) => el !== n && shown(el)).map((el) => ({ el, r: rect(el) }));
  };
  // Nothing on that side: climb to the first ancestor whose inside edge is somewhere else, ending at the page.
  function toContainer(n, r, side) {
    for (let a = n.parentElement; a && a !== root; a = a.parentElement) {
      if (!a.getClientRects().length) continue;
      const d = toEdge(r, contentRect(a), side);
      if (d >= 1) return d;
    }
    return toEdge(r, mk(0, 0, root.clientWidth, Math.max(root.scrollHeight, innerHeight)), side);
  }

  function drawSides(parent, n, r, snap) {
    box(parent, r);
    const cs = getComputedStyle(n);
    const pad = ['Top', 'Right', 'Bottom', 'Left'].map((s) => parseFloat(cs['padding' + s]) || 0);
    const fill = (l, t, w, hh) => { if (w > 0 && hh > 0) { const p = h('div', { class: 'i-pad' }); Object.assign(p.style, { left: l + 'px', top: t + 'px', width: w + 'px', height: hh + 'px' }); parent.append(p); } };
    fill(r.l, r.t, r.w, pad[0]);
    fill(r.l, r.b - pad[2], r.w, pad[2]);
    fill(r.l, r.t + pad[0], pad[3], r.h - pad[0] - pad[2]);
    fill(r.r - pad[1], r.t + pad[0], pad[1], r.h - pad[0] - pad[2]);

    const pool = poolOf(n);
    const side = edgeSide(r, pointer.x + scrollX, pointer.y + scrollY, Math.min(ZONE, Math.min(r.w, r.h) / 4));
    let above = null;
    SIDES.forEach((s) => {
      const f = nearest(r, pool.map((p) => p.r), s);
      const seg = f ? segFor(r, s, f.gap, pool[f.i].r) : (() => { const d = toContainer(n, r, s); return d >= 1 ? { ...segFor(r, s, d, null), edge: true } : null; })();
      if (s === 'top' && seg) above = seg.v;
      if (!seg || seg.v < 0.5) return;
      if (side === s && f) box(parent, pool[f.i].r, 'faint');   // the thing this side is measured to
      rule(parent, seg, { dim: side && side !== s, snap });
    });
    const d = describe(n, r, snap);
    chip(parent, [d.name, d.spec, ...boxLines(n)], r, above);
  }

  function drawRelation(parent, a, b, snap) {
    const ra = rect(a), rb = rect(b);
    box(parent, rb);
    const segs = relate(ra, rb);
    segs.forEach((s) => rule(parent, s, { snap }));
    const db = describe(b, rb, snap);
    chip(parent, [db.name, db.spec], rb, null);
    lastRelation = [`to ${db.name}`, ...segs.filter((s) => s.kind !== 'lead').map((s) => '  ' + (Math.abs(s.y1 - s.y2) < 0.01 ? 'across' : 'down') + ' ' + label(s.v, snap.dist, false))];
  }

  let lastN = null, lastSide = '', lastPin = null, raf = 0;
  function measure() {
    raf = 0;
    if (!alt) {
      if (measureLayer.firstChild) measureLayer.replaceChildren();
      lastN = null;
      lastRelation = [];
      return;
    }
    const n = targetOf(document.elementFromPoint(pointer.x, pointer.y), deep);
    if (!n) { measureLayer.replaceChildren(); lastN = null; return; }
    const r = rect(n);
    const side = pinned && pinned !== n ? '' : edgeSide(r, pointer.x + scrollX, pointer.y + scrollY, Math.min(ZONE, Math.min(r.w, r.h) / 4)) || '';
    if (n === lastN && side === lastSide && pinned === lastPin) return;   // the pointer moved inside the same zone
    lastN = n; lastSide = side; lastPin = pinned;
    fit();
    measureLayer.replaceChildren();
    lastRelation = [];
    const snap = snapshot();
    if (pinned && pinned.isConnected && pinned !== n) drawRelation(measureLayer, pinned, n, snap);
    else drawSides(measureLayer, n, r, snap);
    measured = true;
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(measure); };

  /* ---------- Pinning and walking ---------- */
  function drawPin() {
    pinLayer.replaceChildren();
    if (pinned && !pinned.isConnected) pinned = null;
    if (!pinned) return;
    const snap = snapshot(), r = rect(pinned);
    box(pinLayer, r, 'pin');
    chip(pinLayer, [...richLines(pinned, r, snap), ...(note ? [note] : [])], r, null);
  }
  function setPin(n) {
    pinned = n;
    note = '';
    fit();
    drawPin();
    lastN = null;
    schedule();
  }

  const sameBox = (a, b) => { const p = rect(a), q = rect(b); return Math.abs(p.l - q.l) < 0.5 && Math.abs(p.t - q.t) < 0.5 && Math.abs(p.w - q.w) < 0.5 && Math.abs(p.h - q.h) < 0.5; };
  const walkTo = {
    ArrowUp(n) {   // the parent that is a box of its own
      let p = n.parentElement;
      while (p && p !== body && sameBox(p, n)) p = p.parentElement;
      return p && p !== body && p !== root ? p : null;
    },
    ArrowDown(n) {   // the first child, through any wrapper that is the same box
      let c = [...n.children].find(shown);
      while (c) { const k = [...c.children].filter(shown); if (k.length === 1 && sameBox(c, k[0])) c = k[0]; else break; }
      return c || null;
    },
    ArrowLeft(n) { let s = n.previousElementSibling; while (s && !shown(s)) s = s.previousElementSibling; return s; },
    ArrowRight(n) { let s = n.nextElementSibling; while (s && !shown(s)) s = s.nextElementSibling; return s; },
  };

  async function copySpec() {
    if (!pinned) return;
    const snap = snapshot(), d = describe(pinned, rect(pinned), snap);
    const text = [d.name, d.spec, ...boxLines(pinned), ...lastRelation].join('\n');
    try { await navigator.clipboard.writeText(text); note = 'copied'; } catch (e) { note = 'not allowed'; }
    drawPin();
    setTimeout(() => { note = ''; drawPin(); }, 1200);
  }

  /* ---------- Pointer ---------- */
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    pointer.x = e.clientX; pointer.y = e.clientY;
    const wasAlt = alt;
    alt = e.altKey;
    deep = e.ctrlKey || e.metaKey;
    if (alt && !wasAlt) hideHover();
    if (alt || wasAlt) schedule();
    if (alt || pressed || inspecting) return;
    // Over a link the page is already answering the pointer (the word inverts), so the blueprint stays out of the way.
    const n = e.target.closest && e.target.closest('a[href]') ? null : targetOf(e.target, deep);
    if (n === hoverEl) return;
    hideHover();
    if (!n) return;
    hoverEl = n;
    hoverTimer = setTimeout(() => showHover(n), 150);
  }, { passive: true });
  addEventListener('pointerdown', () => { pressed = true; hideHover(); });
  addEventListener('pointerup', () => { pressed = false; });
  root.addEventListener('pointerleave', hideHover);   // the pointer leaves the window ('pointerleave' does not fire on document)
  addEventListener('scroll', hideHover, { passive: true });
  addEventListener('blur', () => { alt = deep = false; schedule(); });

  // With I on, a click pins what it lands on instead of doing what it would do, so a link can be measured without being followed.
  addEventListener('click', (e) => {
    if (!inspecting || e.button !== 0) return;
    const raw = e.target;
    if (!raw.closest || raw.closest(UI)) return;
    e.preventDefault();
    e.stopPropagation();
    const n = targetOf(raw, e.ctrlKey || e.metaKey);
    setPin(n && n !== pinned ? n : null);
  }, true);

  /* ---------- I: the full overlay ---------- */
  const tokens = h('aside', { id: 'tokens', class: 'panel', 'aria-label': 'Tokens' });
  dock.append(tokens);

  const KEYS = [['alt', 'measure'], ['alt + edge', 'one side'], ['click', 'pin'], ['pin + alt', 'between two'], ['↑ ↓ ← →', 'walk'], ['ctrl / cmd', 'innermost'], ['c', 'copy'], ['esc', 'clear']];
  function fillTokens() {
    const pair = (a, b) => `${fmt(px(`var(${a})`))}/${fmt(px(`var(${b})`))}`;
    const rows = [
      ['margin', fmt(px('var(--margin)')) + 'px'],
      ['measure', fmt(px('var(--measure)')) + 'px'],
      ['gap', fmt(px('var(--gap)')) + 'px'],
      ['text', pair('--fs', '--lh')],
      ['label', pair('--fs-s', '--lh-s')],
      ['h1', pair('--fs-h', '--lh-h')],
      ['h2', pair('--fs-h2', '--lh-h2')],
      ['viewport', `${innerWidth} × ${innerHeight}`],
    ];
    const row = (cls) => ([k, v]) => h('div', cls ? { class: cls } : {}, [h('span', { text: k }), h('span', { text: v })]);
    tokens.replaceChildren(...rows.map(row('')), ...KEYS.map(([k, v], i) => row(i === 0 ? 'k1' : '')([k, v])));
  }

  const redraw = () => {
    if (!inspecting && !alt && !pinned) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      raf = 0;
      fit();
      if (inspecting) { draw(allLayer); fillTokens(); }
      drawPin();
      lastN = null;
      measure();
    });
  };
  let clearTimer = 0;
  function setInspect(on) {
    inspecting = on;
    body.classList.toggle('inspecting', on);
    hideHover();
    clearTimeout(clearTimer);
    if (on) redraw();
    else {
      setPin(null);
      clearTimer = setTimeout(() => { if (!inspecting) allLayer.replaceChildren(); }, 160);   // after the fade out
    }
  }
  addEventListener('resize', redraw);
  addEventListener('scroll', redraw, { passive: true });   // sticky figures move
  if (document.fonts) document.fonts.ready.then(redraw);

  /* ---------- Keys ---------- */
  const typing = (t) => t.closest && (t.closest('textarea,select,[contenteditable="true"]') || (t.tagName === 'INPUT' && !['range', 'radio', 'checkbox'].includes(t.type)));
  addEventListener('keydown', (e) => {
    if (e.key === 'Alt' && !e.repeat) { alt = true; hideHover(); schedule(); return; }
    if ((e.key === 'Control' || e.key === 'Meta') && !e.repeat) { deep = true; lastN = null; schedule(); return; }
    if (!inspecting || !pinned || e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || (e.target.closest && e.target.closest(UI))) return;   // not while a Dials slider has the arrows
    if (walkTo[e.key]) {
      const n = walkTo[e.key](pinned);
      e.preventDefault();   // arrows only walk once something is pinned; until then they scroll as usual
      if (!n) return;
      setPin(n);
      const r = n.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) n.scrollIntoView({ block: 'center' });
    } else if (e.code === 'KeyC' && !e.shiftKey) {
      e.preventDefault();
      copySpec();
    }
  });
  addEventListener('keyup', (e) => {
    if (e.key === 'Alt') {
      alt = false;
      schedule();
      if (measured) { measured = false; e.preventDefault(); }   // a bare Alt tap would otherwise open the menu bar on Windows and Linux
    } else if (e.key === 'Control' || e.key === 'Meta') {
      deep = false;
      lastN = null;
      schedule();
    }
  });

  podo.inspect = {
    toggle: () => setInspect(!inspecting),
    redraw,
    hideHover,
    // Esc: let go of the pinned block first, then close the overlay.
    escape() {
      if (pinned) setPin(null);
      else if (inspecting) setInspect(false);
    },
  };
})();
