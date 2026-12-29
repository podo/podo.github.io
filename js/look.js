/* podo.lt: the portrait looks at you.
   One sprite sheet holds the same head at different yaws (src/_data/portrait.js; with `mirror` it holds one side only and the other side is those cells flipped). The yaw eases toward where it wants to be on the page's own
   spring (no bounce), and the cell of the sheet nearest to it is the one showing. The frames are 2.5 degrees apart, so switching between them
   reads as a turn, the way a product page turns a device as you drag (no cross-fade: blending two frames doubles the glasses and beard).
   Nothing starts until the page has fully loaded (window load, fonts, the sheet fetched and decoded) and the browser is idle, so the first
   turn never competes with the page.

     it looks straight at the camera, then loops by itself: one side, centre, the other side, centre, pausing a few seconds at each; a click or tap moves on.
     The pointer does nothing to it.
     reduced motion   straight, and still

   The head is shown as a short video (the same turn, every frame a keyframe, played by setting its time to the frame for the yaw). The sheet above is what
   shows until the video's first frame is ready, and it carries on alone if the video does not load. Dials has a "Portrait" choice, Video or Sprites,
   to compare them; a choice other than the default lasts for the tab.

   Optional: without this script, or without a sprite, the page has the one photo. */
(() => {
  'use strict';

  const img = document.querySelector('.avatar[data-look]');
  if (!img) return;

  const { src, cols, rows, yaws: cells, mirror, video: clip } = JSON.parse(img.dataset.look);
  if (!src || !cells || cells.length < 2) return;
  // Every yaw the head can show, and which cell of the sheet and which way round it is. With `mirror` the sheet has the left-facing cells and the
  // right side is the same cells flipped.
  const poses = cells.map((yaw, cell) => ({ yaw, cell, flip: 1 }));
  if (mirror) cells.forEach((yaw, cell) => { if (yaw < 0) poses.push({ yaw: -yaw, cell, flip: -1 }); });
  poses.sort((a, b) => a.yaw - b.yaw);
  const MIN = poses[0].yaw, MAX = poses[poses.length - 1].yaw;
  const STRAIGHT = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const spring = (window.podo && window.podo.spring) || { stiffness: 170, damping: 26 };
  const STORE = 'podo.look';   // the choice made in Dials when it is not the default; it lasts for the tab, like Dials
  const DEFAULT = clip ? 'video' : 'sprites';
  let mode = DEFAULT;
  try { const c = sessionStorage.getItem(STORE); if (c === 'sprites' || (c === 'video' && clip)) mode = c; } catch (e) { /* storage is blocked: the default */ }

  // Last of all: after the page has fully loaded and its fonts are in, so one small image never competes with it.
  const sheet = new Image();
  sheet.onload = () => (sheet.decode ? sheet.decode().then(run, run) : run());   // decoded before it is used, so the first turn does not stall
  sheet.onerror = () => { /* the photo stays: nothing is lost */ };
  const start = () => {
    const fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    fonts.then(() => { sheet.src = src; }, () => { sheet.src = src; });
  };
  if (document.readyState === 'complete') start(); else addEventListener('load', start, { once: true });

  function run() {
    const wrap = document.createElement('span');
    wrap.className = 'look';
    img.replaceWith(wrap);
    const frame = document.createElement('span');
    frame.className = 'frame';
    frame.setAttribute('aria-hidden', 'true');   // the photo's alt text is the description
    frame.style.setProperty('--sprite', 'url("' + src + '")');
    frame.style.setProperty('--cols', cols);
    frame.style.setProperty('--rows', rows);
    wrap.append(img, frame);

    let pos = Number(img.dataset.yaw) || STRAIGHT;   // starts as the photo that is already showing (it is a cell of the sheet), so nothing jumps
    let target = pos, vel = 0, raf = 0, last = 0, shown = -1;

    // The video, made when it is first chosen. `lastFrame` is the frame its time was last set to, `wantFrame` the one the yaw asks for now.
    let vid = null, vidReady = false, lastFrame = -1, wantFrame = -1;
    const nearestFrame = (a) => {   // clip.yaws only ever rises, so the nearest is found by halving
      const f = clip.yaws; let lo = 0, hi = f.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (f[m] < a) lo = m; else hi = m; }
      return Math.abs(f[lo] - a) <= Math.abs(f[hi] - a) ? lo : hi;
    };
    // With `mirror` the clip has the left-facing turn only and the right side is it flipped; otherwise it holds both sides, as they are.
    const videoPose = (a) => {
      const y = Math.max(MIN, Math.min(MAX, a));
      vid.style.setProperty('--flip', clip.mirror && y > 0 ? -1 : 1);
      setFrame(nearestFrame(clip.mirror ? -Math.abs(y) : y));
    };
    const setFrame = (f) => {
      wantFrame = f;
      if (f === lastFrame || !vid || vid.readyState < 2) return;
      lastFrame = f;
      vid.currentTime = (f + 0.5) / clip.fps;   // the middle of the frame, so rounding never lands on its neighbour
    };

    function draw() {
      const y = Math.max(MIN, Math.min(MAX, pos));
      if (wrap.dataset.mode === 'video') {
        videoPose(y);
        return;
      }
      let nearest = 0;
      poses.forEach((p, i) => { if (Math.abs(p.yaw - y) < Math.abs(poses[nearest].yaw - y)) nearest = i; });
      if (nearest === shown) return;
      shown = nearest;
      const { cell, flip } = poses[nearest];
      frame.style.setProperty('--x', (cols > 1 ? (cell % cols) / (cols - 1) * 100 : 0) + '%');
      frame.style.setProperty('--y', (rows > 1 ? Math.floor(cell / cols) / (rows - 1) * 100 : 0) + '%');
      frame.style.setProperty('--flip', flip);
    }

    // Sprites or video. The video is fetched on first use, and shown only once it is on the frame the head is at, so it never flashes a wrong pose.
    const radios = [];
    function setMode(next) {
      mode = next;
      try { if (mode === DEFAULT) sessionStorage.removeItem(STORE); else sessionStorage.setItem(STORE, mode); } catch (e) { /* ignore */ }
      radios.forEach((r) => { r.checked = r.value === mode; });
      if (mode !== 'video') { wrap.removeAttribute('data-mode'); shown = -1; draw(); return; }
      if (!vid) {
        vid = document.createElement('video');
        vid.className = 'clip';
        vid.muted = true; vid.playsInline = true; vid.preload = 'auto'; vid.disablePictureInPicture = true; vid.tabIndex = -1;
        vid.setAttribute('aria-hidden', 'true');
        vid.addEventListener('loadeddata', () => { vidReady = true; if (mode === 'video') setMode('video'); }, { once: true });
        vid.addEventListener('seeked', () => { if (wantFrame !== lastFrame) setFrame(wantFrame); });
        vid.addEventListener('error', () => { vid.remove(); vid = null; vidReady = false; lastFrame = -1; setMode('sprites'); });   // it did not load: the sprites carry on
        vid.src = clip.src;
        wrap.append(vid);
        return;
      }
      if (!vidReady) return;
      const reveal = () => { vid.removeEventListener('seeked', reveal); if (mode === 'video') { wrap.dataset.mode = 'video'; draw(); } };
      vid.addEventListener('seeked', reveal);
      setTimeout(reveal, 600);   // a seek to the frame it is already on may not report back
      lastFrame = -1;
      videoPose(pos);
    }

    // Dials gets a "Portrait" group: Sprites or Video. It is added to the panel site.js built, if there is one (desktop only).
    function portraitDials() {
      const body = clip && document.querySelector('#dials .dials-body');
      if (!body) return;
      const el = (tag, attrs = {}, kids = []) => {
        const n = document.createElement(tag);
        Object.entries(attrs).forEach(([k, v]) => { if (k === 'text') n.textContent = v; else n.setAttribute(k, v); });
        n.append(...kids);
        return n;
      };
      const seg = el('div', { class: 'theme two', role: 'radiogroup', 'aria-label': 'Portrait motion' });
      [['video', 'Video'], ['sprites', 'Sprites']].forEach(([id, name]) => {
        const input = el('input', { type: 'radio', name: 'look', value: id });
        input.checked = mode === id;
        input.addEventListener('change', () => setMode(id));
        radios.push(input);
        seg.append(el('label', {}, [input, el('span', { text: name })]));
      });
      body.insertBefore(el('div', { class: 'dials-group' }, [el('h3', { text: 'Portrait' }), seg]), body.querySelector('.dials-actions'));
      document.addEventListener('podo:reset', () => setMode(DEFAULT));   // Dials' own Reset
    }

    function tick(now) {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      vel += (-spring.stiffness * (pos - target) - spring.damping * vel) * dt;
      pos += vel * dt;
      draw();
      if (Math.abs(pos - target) < 0.05 && Math.abs(vel) < 0.5) { pos = target; vel = 0; draw(); raf = 0; return; }
      raf = requestAnimationFrame(tick);
    }
    function go(yaw) {
      if (calm) { pos = target = yaw; draw(); return; }
      target = yaw;
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    }

    draw();
    portraitDials();
    if (mode === 'video') setMode('video');   // the default, or chosen earlier in this tab
    // The first turn waits for a quiet moment on the loaded page: two frames to paint the sheet in, then the browser being idle.
    const quiet = (fn) => requestAnimationFrame(() => requestAnimationFrame(() => {
      const go1 = () => setTimeout(fn, 500);
      if (window.requestIdleCallback) requestIdleCallback(go1, { timeout: 1500 }); else go1();
    }));
    if (calm) { go(STRAIGHT); return; }
    quiet(() => go(STRAIGHT));   // it turns to look at you

    // The head goes through a loop by itself, on every device and whatever the pointer does: centre, one side, centre, the other side, and round again,
    // pausing a few seconds at each. A click or tap on the portrait moves on to the next stop at once.
    const first = Math.random() < 0.5 ? MIN : MAX, second = first === MIN ? MAX : MIN;
    const stops = [STRAIGHT, first * 0.85, STRAIGHT, second * 0.85];
    let stop = 0, timer = 0;
    const next = () => {
      clearTimeout(timer);
      stop = (stop + 1) % stops.length;
      if (!document.hidden) go(stops[stop]);
      timer = setTimeout(next, 2800 + Math.random() * 1400);
    };
    timer = setTimeout(next, 2800);   // first it holds the look straight at you
    wrap.addEventListener('click', next);
  }
})();
