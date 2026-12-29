/* A locked link. <a href="#x" data-lock="salt.iv.ciphertext"> opens a password dialog; the right password decrypts the real address
   (AES-GCM, key from PBKDF2 with 250,000 rounds) and goes there. The address is not in the page in readable form.
   This keeps casual visitors out, nothing more: anyone who can guess the password can read it, and the destination
   itself must have its own protection (a private repository). Make a new lock with scripts/lock.mjs. */
(() => {
  'use strict';
  const links = document.querySelectorAll('a[data-lock]');
  if (!links.length || !crypto.subtle) return;
  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const dec = async (lock, pw) => {
    const [salt, iv, ct] = lock.split('.').map(b64);
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct));
  };

  const d = document.createElement('dialog');
  d.className = 'gate';
  d.setAttribute('aria-labelledby', 'gate-t');
  d.innerHTML = `<form method="dialog"><h2 class="label" id="gate-t">Password</h2>
    <input type="password" autocomplete="off" aria-label="Password" aria-describedby="gate-m" required>
    <p id="gate-m" role="status"></p></form>`;
  document.body.append(d);
  const input = d.querySelector('input'), msg = d.querySelector('p'), form = d.querySelector('form');
  let lock = '', from = null, timer = 0, run = 0;

  links.forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    lock = a.dataset.lock; from = a;
    input.value = ''; msg.textContent = ''; input.removeAttribute('aria-invalid');
    d.showModal();
    input.focus();
  }));
  d.addEventListener('close', () => { clearTimeout(timer); run++; from && from.focus(); });
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });   // a click on the backdrop closes it, like Esc

  // No buttons: the right password closes the dialog and opens the address in a new tab, by itself.
  // Every pause in typing tries the password. A wrong guess says nothing until Enter, so half a password never shows an error.
  const attempt = async (speak) => {
    const mine = ++run;   // a newer attempt, or closing the dialog, makes this one stale
    if (!input.value) return;
    try {
      const url = await dec(lock, input.value);
      if (mine !== run || !d.open) return;
      if (!/^https:\/\//.test(url)) throw new Error('not https');
      d.close();
      window.open(url, '_blank', 'noopener');
    } catch {
      if (mine !== run || !d.open) return;
      if (speak) { msg.textContent = 'That is not the password.'; input.setAttribute('aria-invalid', 'true'); input.select(); }
    }
  };
  input.addEventListener('input', () => {
    input.removeAttribute('aria-invalid'); msg.textContent = '';
    clearTimeout(timer);
    timer = setTimeout(() => attempt(false), 250);
  });
  form.addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(timer); attempt(true); });
})();
