/* <ease-lab>: the pattern for a demo with controls. A stage you watch, and a footer you change it with.
   Copy this file as the starting point for any "turn the knobs and see it" figure.

   Anatomy (see EXAMPLES.md):
     .demo-stage   the thing being demonstrated
     .demo-foot    controls: a segmented choice (.seg), sliders (.ctl), a switch (.switch), buttons (.btn)
     .demo-out     the result as copyable code, rewritten on every change

   Rules this file follows, worth keeping in any demo:
     - one `state` object; every control writes to it and calls update(); nothing reads the DOM back
     - the demo rests on a sensible result under reduced motion (no autoplay; Replay still works, with no travel)
     - every input has a visible label and an <output> with the live value
     - Replay and Reset are always there */
// Resolves when the entrance fade of the block this element sits in is over, so a demo never plays unseen.
const settled = (el) => Promise.allSettled(document.getAnimations().filter((a) => a.effect && a.effect.target && a.effect.target.contains(el)).map((a) => a.finished));
class EaseLab extends HTMLElement {
  connectedCallback() {
    if (this.built) return;
    this.built = true;
    const defaults = { prop: 'move', x1: .2, y1: 0, x2: 0, y2: 1, ms: 400, slow: false };
    const state = { ...defaults };
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const sliders = [['x1', 'Point 1 x', 0, 1, .01], ['y1', 'Point 1 y', -.5, 1.5, .01], ['x2', 'Point 2 x', 0, 1, .01], ['y2', 'Point 2 y', -.5, 1.5, .01], ['ms', 'Duration', 100, 1500, 10]];

    this.className = 'demo';
    this.innerHTML = `
      <div class="demo-stage"><div class="el-track"><i class="el-dot"></i></div></div>
      <div class="demo-foot el-foot">
        <div class="demo-row">
          <span class="row-label" id="el-prop-${uid(this)}">Animate</span>
          <div class="seg" role="radiogroup" aria-labelledby="el-prop-${uid(this)}">
            ${['move', 'scale', 'fade'].map((v, i) => `<label><input type="radio" name="el-prop-${uid(this)}" value="${v}"${i ? '' : ' checked'}>${v}</label>`).join('')}
          </div>
        </div>
        <label class="switch"><span>Slow motion</span><input type="checkbox" name="slow"><i></i></label>
        <div class="ctl">
          ${sliders.map(([k, l, min, max, step]) => `<label>${l}<output data-o="${k}"></output><input type="range" name="${k}" min="${min}" max="${max}" step="${step}"></label>`).join('')}
        </div>
        <div class="demo-actions">
          <button class="btn" type="button" data-act="play">Replay</button>
          <button class="btn" type="button" data-act="reset">Reset</button>
        </div>
      </div>
      <div class="demo-out"><pre tabindex="0" role="region" aria-label="CSS for this curve"><code class="language-css"></code></pre></div>`;
    const $ = (s) => this.querySelector(s);
    const dot = $('.el-dot');
    const code = $('code');
    let anim, timer;

    const css = () => {
      const c = `cubic-bezier(${[state.x1, state.y1, state.x2, state.y2].map((n) => +n.toFixed(2)).join(', ')})`;
      const from = { move: 'translateX(0)', scale: 'scale(.4)', fade: 'opacity: 0' }[state.prop];
      // Always five short lines, so no number can make a line wrap or a scrollbar appear: the render below never changes height as a slider moves.
      return `.thing {\n  transition: ${state.prop === 'fade' ? 'opacity' : 'transform'} ${state.ms}ms\n    ${c};\n}\n/* from: ${from} */`;
    };
    const play = () => {
      anim?.cancel();
      const span = $('.el-track').clientWidth - dot.offsetWidth;
      const frames = {
        move: [{ transform: 'translateX(0)' }, { transform: `translateX(${calm.matches ? 0 : span}px)` }],
        scale: [{ transform: 'scale(.4)' }, { transform: 'scale(1)' }],
        fade: [{ opacity: 0 }, { opacity: 1 }],
      }[state.prop];
      anim = dot.animate(frames, {
        duration: state.ms * (state.slow ? 5 : 1),
        easing: `cubic-bezier(${state.x1},${state.y1},${state.x2},${state.y2})`,
        fill: 'both',
      });
    };
    const update = (replay = true) => {
      sliders.forEach(([k]) => {
        $(`[name="${k}"]`).value = state[k];
        $(`[data-o="${k}"]`).textContent = k === 'ms' ? state[k] + ' ms' : (+state[k]).toFixed(2);
      });
      code.textContent = css();
      code.innerHTML = window.podoHighlight ? window.podoHighlight(code.textContent, 'css') : esc(code.textContent);
      if (replay) { clearTimeout(timer); timer = setTimeout(play, 120); }   // dragging a slider replays once it rests, not on every step
    };

    this.addEventListener('input', (e) => {
      const t = e.target;
      if (t.type === 'range') state[t.name] = +t.value;
      else if (t.type === 'radio') state.prop = t.value;
      else if (t.name === 'slow') state.slow = t.checked;
      else return;
      update();
    });
    this.addEventListener('click', (e) => {
      const act = e.target.dataset?.act;
      if (act === 'play') play();
      if (act === 'reset') {
        Object.assign(state, defaults);
        this.querySelectorAll('input[type=radio]')[0].checked = true;
        this.querySelector('[name=slow]').checked = false;
        update();
      }
    });
    update(false);
    // Rest at the end state until asked, or play once when first half in view (not under reduced motion).
    anim = dot.animate([{ transform: 'none' }], { duration: 1, fill: 'both' });
    if (!calm.matches) {
      new IntersectionObserver(([e], io) => { if (e.isIntersecting) { io.disconnect(); settled(this).then(play); } }, { threshold: .6 }).observe(this);
    }
  }
}
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const uid = (el) => (el._u ||= Math.random().toString(36).slice(2, 6));
customElements.define('ease-lab', EaseLab);
