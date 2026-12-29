/* podo.lt: the dither behind the top of every page.
   A small WebGL shader draws ink on paper in an ordered 8×8 print pattern that is strongest at the top right and fades out down the page
   (src/_data/dither.js has the defaults, docs/DITHER.md the rest). It is drawn at one pixel per CSS pixel and scaled up without smoothing,
   so the dots stay crisp and the canvas stays small.

   Nothing starts until the page has fully loaded, its fonts are in and the browser is idle, so it never competes with the page.
   It pauses when the tab is hidden or the pattern has scrolled away, and it is still (drawn once) with reduced motion.
   Dials gets a "Dither" group: on or off, strength, dot size, drift, speed, reach.

   Optional: without this script, without WebGL, or with the dither off, the page is plain paper. */
(() => {
  'use strict';

  const canvas = document.getElementById('dither');
  if (!canvas) return;

  const root = document.documentElement;
  const STORE = 'podo.dither';
  const FRAME = 1000 / 30;   // the pattern drifts slowly: 30 frames a second is plenty
  const RANGE = {            // [min, max, step, unit]
    strength: [0, 100, 1, '%'],
    dot: [2, 8, 1, 'px'],
    speed: [25, 400, 5, '%'],
    reach: [200, 1400, 20, 'px'],
  };
  const FALLBACK = { on: true, strength: 10, dot: 2, drift: true, speed: 150, reach: 680 };

  let defaults = FALLBACK;
  try { defaults = Object.assign({}, FALLBACK, JSON.parse(canvas.dataset.dither || '{}')); } catch (e) { /* the built-in defaults */ }
  let changed = {};   // only what a visitor changed; it lasts for the tab, like Dials
  try { changed = JSON.parse(sessionStorage.getItem(STORE) || '{}'); } catch (e) { changed = {}; }
  const state = Object.assign({}, defaults, changed);
  const save = () => {
    try {
      if (Object.keys(changed).length) sessionStorage.setItem(STORE, JSON.stringify(changed));
      else sessionStorage.removeItem(STORE);
    } catch (e) { /* private mode */ }
  };

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, [min, max]) => Math.max(min, Math.min(max, Number(v) || 0));

  /* ---------- The shader ---------- */
  const VERT = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }';
  const FRAG = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'uniform vec2 u_res; uniform float u_time; uniform float u_int; uniform float u_px; uniform float u_reach; uniform float u_dark; uniform vec3 u_ink;',
    'float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }',
    'float noise(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); f=f*f*(3.0-2.0*f);',
    '  return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x), mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x), f.y); }',
    'float fbm(vec2 p){ float v=0.0; float a=0.5; for(int i=0;i<5;i++){ v+=a*noise(p); p=p*2.03+vec2(17.0,9.0); a*=0.5; } return v; }',
    'float bayer2(vec2 a){ a=floor(a); return fract(a.x/2.0+a.y*a.y*0.75); }',
    'float bayer4(vec2 a){ return bayer2(0.5*a)*0.25+bayer2(a); }',
    'float bayer8(vec2 a){ return bayer4(0.5*a)*0.25+bayer2(a); }',
    'void main(){',
    '  vec2 fc = gl_FragCoord.xy;',
    '  vec2 p = vec2(fc.x, u_res.y-fc.y);',        // CSS pixels from the top left of the canvas
    '  float f = 1.0 - p.y/u_reach;',              // 1 at the top of the page, 0 at the reach
    '  f += (fbm(vec2(p.x/260.0+u_time*0.02, p.y/260.0))-0.5)*0.7;',
    '  f *= mix(0.8,1.35,clamp(p.x/u_res.x,0.0,1.0));',   // a little stronger toward the right
    '  f = pow(clamp(f,0.001,1.0),1.25);',
    '  float on = step(bayer8(floor(fc/u_px)), f*0.9);',
    '  float a = on*(0.04+0.12*u_int)*min(1.0,u_int*10.0)*mix(1.0,0.85,u_dark);',   // under 20% ink at most; none at 0
    '  gl_FragColor = vec4(u_ink*a, a);',
    '}',
  ].join('\n');

  let gl = null, uni = {}, started = false, failed = false, raf = 0, tt = 0, last = 0, lastDraw = 0, visible = true;

  function init() {
    gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!gl) return false;
    const sh = (type, src) => {
      const o = gl.createShader(type);
      gl.shaderSource(o, src);
      gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
      return o;
    };
    try {
      const pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT));
      gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
      gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);   // one big triangle covers the canvas
      const loc = gl.getAttribLocation(pr, 'a');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      ['u_res', 'u_time', 'u_int', 'u_px', 'u_reach', 'u_dark', 'u_ink'].forEach((n) => { uni[n] = gl.getUniformLocation(pr, n); });
    } catch (e) { gl = null; return false; }
    return true;
  }

  // The colour of the ink right now (Dials can flip the theme): read from the page's own --ink, so it is never out of step with the CSS.
  function ink() {
    const probe = document.createElement('i');
    probe.style.color = 'var(--ink)';
    document.body.append(probe);
    const m = getComputedStyle(probe).color.match(/[\d.]+/g) || [0, 0, 0];
    probe.remove();
    const c = m.slice(0, 3).map((v) => Number(v) / 255);
    return { c, dark: (c[0] + c[1] + c[2]) / 3 > 0.5 };
  }

  const moving = () => state.on && state.drift && !calm.matches;

  function size() {
    // One pixel per CSS pixel; the shader fades out before the bottom, so the canvas is only a little taller than the reach.
    const w = Math.max(1, Math.round(root.clientWidth || innerWidth));
    const h = Math.round(state.reach * 1.45);
    canvas.style.height = h + 'px';
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
  }

  function draw() {
    if (!gl || gl.isContextLost()) return;
    size();
    const { c, dark } = ink();
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uni.u_res, canvas.width, canvas.height);
    gl.uniform1f(uni.u_time, tt);
    gl.uniform1f(uni.u_int, state.strength / 100);
    gl.uniform1f(uni.u_px, state.dot);
    gl.uniform1f(uni.u_reach, state.reach);
    gl.uniform1f(uni.u_dark, dark ? 1 : 0);
    gl.uniform3f(uni.u_ink, c[0], c[1], c[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function loop(now) {
    raf = 0;
    if (!moving() || !visible || document.hidden) { last = 0; return; }
    raf = requestAnimationFrame(loop);
    if (now - lastDraw < FRAME) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    lastDraw = now;
    tt += dt * 3 * (state.speed / 100);
    draw();
  }

  // Everything that changes what is on the screen comes through here.
  function apply() {
    if (failed) return;
    if (state.on && !started) {
      if (!init()) { failed = true; return; }
      started = true;
    }
    if (!started) return;
    canvas.classList.toggle('on', state.on);
    if (state.on) {
      draw();
      if (moving() && !raf) raf = requestAnimationFrame(loop);
    } else if (raf) { cancelAnimationFrame(raf); raf = 0; last = 0; }
  }

  /* ---------- Starting, and staying in step with the page ---------- */
  let ready = false;
  const later = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200));
  const begin = () => {
    const fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    fonts.catch(() => {}).then(() => later(() => { ready = true; apply(); }));
  };
  if (document.readyState === 'complete') begin(); else addEventListener('load', begin, { once: true });

  let resizing = 0;
  addEventListener('resize', () => {
    if (!ready || !started || !state.on || resizing) return;
    resizing = requestAnimationFrame(() => { resizing = 0; draw(); });
  });
  document.addEventListener('visibilitychange', () => { if (ready && moving() && !raf) raf = requestAnimationFrame(loop); });
  if (window.IntersectionObserver) {
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (ready && visible && moving() && !raf) raf = requestAnimationFrame(loop);
    }).observe(canvas);
  }
  const redraw = () => { if (ready && started && state.on) draw(); };
  new MutationObserver(redraw).observe(root, { attributes: true, attributeFilter: ['data-theme'] });   // Dials flips the theme
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', redraw);                          // so does the system
  calm.addEventListener('change', () => { if (ready) apply(); });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (raf) cancelAnimationFrame(raf); raf = 0; });
  canvas.addEventListener('webglcontextrestored', () => { started = false; uni = {}; apply(); });

  /* ---------- Dials ---------- */
  // The group is added to the panel site.js built, if there is one (desktop only; a phone gets the defaults).
  const body = document.querySelector('#dials .dials-body');
  if (!body) return;

  const el = (tag, attrs = {}, kids = []) => {
    const n = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => { if (k === 'text') n.textContent = v; else n.setAttribute(k, v); });
    n.append(...kids);
    return n;
  };
  const group = el('div', { class: 'dials-group' }, [el('h3', { text: 'Dither' })]);
  const sync = {};   // key -> function that puts the control back in step with the state

  const set = (key, value) => {
    state[key] = value;
    if (value === defaults[key]) delete changed[key]; else changed[key] = value;
    save();
    refresh();
    apply();
  };

  function toggle(key, label) {
    const input = el('input', { type: 'checkbox', role: 'switch' });
    input.addEventListener('change', () => set(key, input.checked));
    sync[key] = () => { input.checked = !!state[key]; };
    group.append(el('label', { class: 'switch' }, [el('span', { text: label }), input, el('i')]));
    return input;
  }
  function slider(key, label) {
    const [min, max, step, unit] = RANGE[key];
    const input = el('input', { type: 'range', min, max, step, 'aria-label': label });
    const out = el('output');
    input.addEventListener('input', () => set(key, clamp(input.value, RANGE[key])));
    sync[key] = () => {
      input.value = state[key];
      out.textContent = state[key] + unit;
      input.setAttribute('aria-valuetext', state[key] + (unit === '%' ? ' percent' : ' pixels'));
    };
    group.append(el('div', { class: 'dial' }, [el('span', { text: label }), out, input]));
    return input;
  }

  const onInput = toggle('on', 'Dither');
  const strengthInput = slider('strength', 'Strength');
  const dotInput = slider('dot', 'Dot size');
  const driftInput = toggle('drift', 'Drift');
  const speedInput = slider('speed', 'Speed');
  const reachInput = slider('reach', 'Reach');

  function refresh() {
    Object.values(sync).forEach((fn) => fn());
    [strengthInput, dotInput, driftInput, reachInput].forEach((i) => { i.disabled = !state.on; });
    speedInput.disabled = !state.on || !state.drift;
    if (calm.matches) { driftInput.disabled = true; speedInput.disabled = true; }   // reduced motion: it is still, and stays still
  }
  refresh();
  calm.addEventListener('change', refresh);
  body.insertBefore(group, body.querySelector('.dials-actions'));

  // Dials' own Reset puts the dither back to the defaults too.
  document.addEventListener('podo:reset', () => {
    Object.assign(state, defaults);
    changed = {};
    save();
    refresh();
    apply();
  });
})();
