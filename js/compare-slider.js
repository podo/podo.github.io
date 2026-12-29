class CompareSlider extends HTMLElement{connectedCallback(){if(this.built)return;this.built=!0,this.innerHTML=`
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
      </div>`;const s=this.querySelector(".cmp"),a=this.querySelector("input"),e=()=>{s.style.setProperty("--pos",a.value+"%"),a.setAttribute("aria-valuetext",`${a.value}% cramped, ${100-a.value}% room`)};a.addEventListener("input",e),e()}}customElements.define("compare-slider",CompareSlider);
