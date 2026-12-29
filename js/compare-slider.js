/* <compare-slider>: the same card, cramped and then given room. Drag, or use the arrow keys. */
class CompareSlider extends HTMLElement {
  connectedCallback() {
    if (this.built) return;
    this.built = true;
    this.innerHTML = `
      <div class="cmp">
        <div class="cmp-pane cmp-before" aria-hidden="true">
          <div class="card tight"><b>Order shipped</b><p>Arrives Tuesday. Track it any time from your orders.</p><span class="cta">Track</span></div>
        </div>
        <div class="cmp-pane cmp-after" aria-hidden="true">
          <div class="card airy"><b>Order shipped</b><p>Arrives Tuesday. Track it any time from your orders.</p><span class="cta">Track</span></div>
        </div>
        <span class="cmp-tag b" aria-hidden="true">Cramped</span>
        <span class="cmp-tag a" aria-hidden="true">Room</span>
        <div class="cmp-line"><span class="ic ic-h" aria-hidden="true"></span></div>
        <input type="range" min="0" max="100" value="50" aria-label="Notification card: cramped on the left, spacious on the right">
      </div>`;
    const cmp = this.querySelector('.cmp');
    const input = this.querySelector('input');
    const sync = () => {
      cmp.style.setProperty('--pos', input.value + '%');
      input.setAttribute('aria-valuetext', `${input.value}% cramped, ${100 - input.value}% room`);   // "50" alone says nothing
    };
    input.addEventListener('input', sync);
    sync();
  }
}
customElements.define('compare-slider', CompareSlider);
