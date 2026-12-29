/* Contents list with a "you are here" marker, and heading anchors.
   Markup: <nav class="toc" aria-label="Contents"><ol></ol></nav> anywhere in the text. It fills itself from every
   <h2 id> in <main>, in order, so the list can never drift from the headings. Each h2 gets a "#" link that copies its address.
   Without JS the headings are still there and the nav stays empty (hide it with the [hidden] attribute until it fills). */
(() => {
  'use strict';
  const nav = document.querySelector('nav.toc');
  const heads = [...document.querySelectorAll('main .entry h2[id]')].filter((h) => !h.closest('.footnotes'));
  if (!heads.length) return;

  heads.forEach((h) => {
    const a = document.createElement('a');
    a.className = 'anchor';
    a.href = '#' + h.id;
    a.textContent = '#';
    a.setAttribute('aria-label', 'Link to this section');
    h.append(a);
  });

  if (!nav) return;
  const ol = nav.querySelector('ol');
  const links = heads.map((h) => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = '#' + h.id;
    a.textContent = h.firstChild.textContent;   // the heading text, not its anchor
    li.append(a);
    ol.append(li);
    return a;
  });
  nav.hidden = false;

  // The section whose heading last crossed the top third of the window is the one being read.
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      links.forEach((a) => a.removeAttribute('aria-current'));
      links[heads.indexOf(e.target)].setAttribute('aria-current', 'location');
    });
  }, { rootMargin: '0px 0px -66% 0px' });
  heads.forEach((h) => io.observe(h));
})();
