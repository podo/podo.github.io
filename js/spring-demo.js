/* <spring-demo>: a dot on a rail and the curve it follows.
   Stiffness and damping start from the Dials values, and change only this demo. */
// Resolves when the entrance fade of the block this element sits in is over, so a demo never plays unseen.
const settled = (el) => Promise.allSettled(document.getAnimations().filter((a) => a.effect && a.effect.target && a.effect.target.contains(el)).map((a) => a.finished));
class SpringDemo extends HTMLElement {
  connectedCallback() {
    if (this.built) return;
    this.built = true;
    const ref = (window.podo && window.podo.spring) || { stiffness: 170, damping: 18 };
    this.k = ref.stiffness;
    this.c = ref.damping;
    this.reduce = matchMedia('(prefers-reduced-motion: reduce)');

    const ns = 'http://www.w3.org/2000/svg';
    this.svg = document.createElementNS(ns, 'svg');
    this.svg.setAttribute('class', 'sp-curve');
    this.svg.setAttribute('viewBox', '0 0 400 120');
    this.svg.setAttribute('role', 'img');
    this.svg.setAttribute('aria-label', 'Position over time for the chosen spring');
    this.svg.setAttribute('preserveAspectRatio', 'none');   // a fixed height at any width: the curve stretches, the lines stay 1px (non-scaling-stroke)
    this.svg.innerHTML =
      '<line class="sp-base" x1="0" x2="400" y1="112" y2="112"/>' +
      '<line class="sp-target" x1="0" x2="400" y1="36" y2="36"/>' +
      '<path class="sp-ghost" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
      '<path class="sp-path" fill="none" stroke="currentColor" stroke-width="1.5"/>';
    this.ghost = this.svg.querySelector('.sp-ghost');   // the whole curve, faint: where the dot is going
    this.path = this.svg.querySelector('.sp-path');     // the part already travelled, drawn at the dot's pace
    const plot = document.createElement('div');
    plot.className = 'sp-plot';
    const note = document.createElement('span');
    note.className = 'sp-note';
    note.setAttribute('aria-hidden', 'true');
    note.textContent = 'Target';
    plot.append(this.svg, note);

    this.dot = document.createElement('span');
    this.dot.className = 'sp-dot';
    const goal = document.createElement('span');
    goal.className = 'sp-goal';
    goal.style.right = '0';
    this.track = document.createElement('div');
    this.track.className = 'sp-track';
    this.track.append(this.dot, goal);

    this.read = document.createElement('p');
    this.read.className = 'sp-read';
    this.settle = document.createElement('span');
    this.over = document.createElement('span');
    this.read.append(this.settle, this.over);
    this.read.setAttribute('role', 'status');   // the new settle time is read out when a slider changes

    const ctl = document.createElement('div');
    ctl.className = 'ctl';
    ctl.append(
      this.range('Stiffness', 50, 400, 10, this.k, (v) => (this.k = v)),
      this.range('Damping', 5, 50, 1, this.c, (v) => (this.c = v))
    );
    const bar = document.createElement('div');   // the readout on the left, Replay on the right
    bar.className = 'sp-bar';
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'btn';
    again.textContent = 'Replay';
    again.addEventListener('click', () => this.play());
    bar.append(this.read, again);

    this.replaceChildren(plot, this.track, bar, ctl);   // replaces the no-JavaScript text that was inside
    this.draw();
    this.seen = false;
    if (this.reduce.matches) this.rest();
    else this.path.style.clipPath = 'inset(-2px 100% -2px -2px)';   // waiting: dot at the start, curve not drawn yet

    // Play when the render is actually on screen, not while it is still below the fold or fading in.
    new IntersectionObserver((entries, io) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      settled(this).then(() => { this.seen = true; this.play(); });
    }, { threshold: 0.6 }).observe(this);

    // The rail changes width with the window; keep a finished dot on the goal.
    new ResizeObserver(() => {
      if (this.seen && (!this.anim || this.anim.playState === 'finished')) this.rest();
    }).observe(this.track);
  }

  range(label, min, max, step, value, set) {
    const wrap = document.createElement('label');
    const name = document.createElement('span');
    name.textContent = label;
    const out = document.createElement('output');
    out.textContent = value;
    const input = document.createElement('input');
    Object.assign(input, { type: 'range', min, max, step, value });
    input.addEventListener('input', () => {
      out.textContent = input.value;
      set(Number(input.value));
      clearTimeout(this.t);
      this.t = setTimeout(() => this.play(), 120);
    });
    wrap.append(name, out, input);
    return wrap;
  }

  /* Recompute the curve and the readout from the current stiffness and damping. */
  draw() {
    const unit = window.podo.springCurve(this.k, this.c);   // 1 -> 0
    this.pos = unit.map((x) => 1 - x);                       // 0 -> 1, with overshoot
    const n = this.pos.length - 1;
    const d = this.pos.map((p, i) => `${i ? 'L' : 'M'}${((i / n) * 400).toFixed(1)} ${(112 - p * 76).toFixed(1)}`).join('');
    this.path.setAttribute('d', d);
    this.ghost.setAttribute('d', d);
    const over = Math.max(0, Math.max(...this.pos) - 1);
    this.settle.replaceChildren('Settles ', Object.assign(document.createElement('b'), { textContent: `${(n / 60).toFixed(2)} s` }));
    this.over.replaceChildren('Overshoot ', Object.assign(document.createElement('b'), { textContent: `${Math.round(over * 100)}%` }));
  }

  /* The finished state: the whole curve, the dot on the goal. Also what reduced motion gets. */
  rest() {
    this.stop();
    this.anim = null;
    this.path.style.clipPath = '';
    this.dot.style.transform = `translateX(${this.run()}px)`;
  }

  stop() {
    if (this.anim) this.anim.cancel();
    if (this.reveal) this.reveal.cancel();
  }

  run() { return Math.max(0, this.track.clientWidth - 15); }

  play() {
    this.draw();
    if (this.reduce.matches) return this.rest();
    this.stop();
    this.path.style.clipPath = '';
    this.dot.style.transform = '';
    const duration = (this.pos.length * 1000) / 60;
    const opts = { duration, easing: 'linear', fill: 'forwards' };
    const run = this.run();
    // One timeline for both: the curve is revealed left to right at the pace the dot moves along the rail.
    this.anim = this.dot.animate(this.pos.map((p) => ({ transform: `translateX(${p * run}px)` })), opts);
    this.reveal = this.path.animate(
      [{ clipPath: 'inset(-2px 100% -2px -2px)' }, { clipPath: 'inset(-2px -2px -2px -2px)' }],
      opts
    );
  }
}
customElements.define('spring-demo', SpringDemo);
