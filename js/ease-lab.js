const settled=o=>Promise.allSettled(document.getAnimations().filter(a=>a.effect&&a.effect.target&&a.effect.target.contains(o)).map(a=>a.finished));class EaseLab extends HTMLElement{connectedCallback(){if(this.built)return;this.built=!0;const a={prop:"move",x1:.2,y1:0,x2:0,y2:1,ms:400,slow:!1},t={...a},p=matchMedia("(prefers-reduced-motion: reduce)"),u=[["x1","Point 1 x",0,1,.01],["y1","Point 1 y",-.5,1.5,.01],["x2","Point 2 x",0,1,.01],["y2","Point 2 y",-.5,1.5,.01],["ms","Duration",100,1500,10]];this.className="demo",this.innerHTML=`
      <div class="demo-stage"><div class="el-track"><i class="el-dot"></i></div></div>
      <div class="demo-foot el-foot">
        <div class="demo-row">
          <span class="row-label" id="el-prop-${uid(this)}">Animate</span>
          <div class="seg" role="radiogroup" aria-labelledby="el-prop-${uid(this)}">
            ${["move","scale","fade"].map((s,e)=>`<label><input type="radio" name="el-prop-${uid(this)}" value="${s}"${e?"":" checked"}>${s}</label>`).join("")}
          </div>
        </div>
        <label class="switch"><span>Slow motion</span><input type="checkbox" name="slow"><i></i></label>
        <div class="ctl">
          ${u.map(([s,e,m,b,y])=>`<label>${e}<output data-o="${s}"></output><input type="range" name="${s}" min="${m}" max="${b}" step="${y}"></label>`).join("")}
        </div>
        <div class="demo-actions">
          <button class="btn" type="button" data-act="play">Replay</button>
          <button class="btn" type="button" data-act="reset">Reset</button>
        </div>
      </div>
      <div class="demo-out"><pre tabindex="0" role="region" aria-label="CSS for this curve"><code class="language-css"></code></pre></div>`;const n=s=>this.querySelector(s),l=n(".el-dot"),i=n("code");let c,f;const h=()=>{const s=`cubic-bezier(${[t.x1,t.y1,t.x2,t.y2].map(m=>+m.toFixed(2)).join(", ")})`,e={move:"translateX(0)",scale:"scale(.4)",fade:"opacity: 0"}[t.prop];return`.thing {
  transition: ${t.prop==="fade"?"opacity":"transform"} ${t.ms}ms
    ${s};
}
/* from: ${e} */`},r=()=>{c?.cancel();const s=n(".el-track").clientWidth-l.offsetWidth,e={move:[{transform:"translateX(0)"},{transform:`translateX(${p.matches?0:s}px)`}],scale:[{transform:"scale(.4)"},{transform:"scale(1)"}],fade:[{opacity:0},{opacity:1}]}[t.prop];c=l.animate(e,{duration:t.ms*(t.slow?5:1),easing:`cubic-bezier(${t.x1},${t.y1},${t.x2},${t.y2})`,fill:"both"})},d=(s=!0)=>{u.forEach(([e])=>{n(`[name="${e}"]`).value=t[e],n(`[data-o="${e}"]`).textContent=e==="ms"?t[e]+" ms":(+t[e]).toFixed(2)}),i.textContent=h(),i.innerHTML=window.podoHighlight?window.podoHighlight(i.textContent,"css"):esc(i.textContent),s&&(clearTimeout(f),f=setTimeout(r,120))};this.addEventListener("input",s=>{const e=s.target;if(e.type==="range")t[e.name]=+e.value;else if(e.type==="radio")t.prop=e.value;else if(e.name==="slow")t.slow=e.checked;else return;d()}),this.addEventListener("click",s=>{const e=s.target.dataset?.act;e==="play"&&r(),e==="reset"&&(Object.assign(t,a),this.querySelectorAll("input[type=radio]")[0].checked=!0,this.querySelector("[name=slow]").checked=!1,d())}),d(!1),c=l.animate([{transform:"none"}],{duration:1,fill:"both"}),p.matches||new IntersectionObserver(([s],e)=>{s.isIntersecting&&(e.disconnect(),settled(this).then(r))},{threshold:.6}).observe(this)}}const esc=o=>o.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"),uid=o=>o._u||=Math.random().toString(36).slice(2,6);customElements.define("ease-lab",EaseLab);
