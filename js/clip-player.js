/* <clip-player>: a short looping clip that behaves. It plays only while it is on screen, stays still when the visitor
   prefers reduced motion (the poster shows instead), and has a Pause / Play button so it is never stuck moving.

     <clip-player>
       <video src="clip.mp4" poster="clip.jpg" muted loop playsinline preload="none" width="960" height="540"></video>
     </clip-player>

   Always give width and height so the page does not jump when the clip loads. Clips are silent: no audio track. */
class ClipPlayer extends HTMLElement {
  connectedCallback() {
    const v = this.querySelector('video');
    if (!v || this.built) return;
    this.built = true;
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.removeAttribute('controls');
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cp-toggle';
    this.append(b);

    let userPaused = calm.matches;   // reduced motion starts paused: the visitor can still press Play
    const label = () => { b.textContent = v.paused ? 'Play' : 'Pause'; };   // the label changes (Play / Pause), so it is not also a toggle button
    const play = () => { if (!userPaused) v.play().catch(() => {}); };
    b.addEventListener('click', () => {
      userPaused = !v.paused;
      if (userPaused) v.pause(); else v.play().catch(() => {});
    });
    v.addEventListener('play', label);
    v.addEventListener('pause', label);
    label();

    this.io = new IntersectionObserver(([e]) => { if (e.isIntersecting) play(); else v.pause(); }, { threshold: .5 });
    this.io.observe(this);
    this.onVisible = () => { if (document.hidden) v.pause(); else if (this.matches(':hover, :focus-within') || inView(this)) play(); };
    document.addEventListener('visibilitychange', this.onVisible);
  }
  disconnectedCallback() {   // a clip taken out of the page stops listening
    if (this.io) this.io.disconnect();
    document.removeEventListener('visibilitychange', this.onVisible);
  }
}
const inView = (el) => { const r = el.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; };
customElements.define('clip-player', ClipPlayer);
