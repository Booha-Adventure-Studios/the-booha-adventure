/* ============================================================
   Kurobane's lantern
   js/ui/utsuroba-lantern.js   (utsuroba-profile.html)

   The archive opens in the dark. The day's first tap lights the lantern in
   Kurobane's hand, and it stays lit until tomorrow. After that a tap on him
   or on a title letter is only for the eyes. It reads the page and never
   writes to the save.
   ============================================================ */
(function () {
  'use strict';

  const SFX = window.UtsurobaLanternSFX, DAY = window.BoohaSoundDay;
  const moves = !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const art = document.querySelector('.hero-art'), sheet = document.getElementById('memory-sheet');

  const flame = document.createElement('i');
  flame.className = 'lantern-light';
  flame.setAttribute('aria-hidden', 'true');
  art.appendChild(flame);
  const lit = () => art.classList.contains('is-lit');
  if (DAY.heard('show:utsuroba')) art.classList.add('is-lit');

  const title = document.getElementById('page-title');
  title.setAttribute('aria-label', 'Utsuroba');
  title.querySelectorAll('.jp, .en-only').forEach(word => {
    word.setAttribute('aria-hidden', 'true');
    word.innerHTML = Array.from(word.textContent).map(ch => `<span class="ink">${ch}</span>`).join('');
  });

  function act(el, frames, duration) {
    if (moves && el) el.animate(frames, { duration, easing: 'ease-in-out' });
  }
  const glow = el => act(el, [
    { transform: 'none', textShadow: '0 0 0 rgba(255,207,107,0)' },
    { transform: 'translateY(-10px) scale(1.12)', color: '#ffcf6b', textShadow: '0 0 26px rgba(255,190,80,1)', offset: 0.3 },
    { transform: 'none', textShadow: '0 0 0 rgba(255,207,107,0)' }
  ], 1300);

  // One floating thing: an ember, or a little paper lantern with a memory in it.
  function drift(kind, x, y, up, sway, size, duration) {
    const bit = document.createElement('i');
    bit.className = kind;
    bit.setAttribute('aria-hidden', 'true');
    bit.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${kind === 'ember' ? size : size * 1.35}px`;
    document.body.appendChild(bit);
    bit.animate([
      { transform: 'translate(-50%,-50%) scale(.4)', opacity: 0 },
      { transform: `translate(${sway}px,${-up * 0.3}px) scale(1)`, opacity: 1, offset: 0.25 },
      { transform: `translate(${-sway}px,${-up * 0.7}px) scale(1)`, opacity: 0.9, offset: 0.7 },
      { transform: `translate(${sway * 0.5}px,${-up}px) scale(.8)`, opacity: 0 }
    ], { duration, easing: 'ease-out' }).onfinish = () => bit.remove();
  }
  function embers(count) {
    if (!moves) return;
    const box = flame.getBoundingClientRect();
    for (let i = 0; i < count; i++) drift('ember', box.left + box.width / 2, box.top + box.height / 2, 60 + Math.random() * 90, (Math.random() - 0.5) * 70, 4 + Math.random() * 5, 1200 + Math.random() * 900);
  }
  function memories(count) {
    if (!moves) return;
    const wide = document.documentElement.clientWidth, tall = window.innerHeight;
    for (let i = 0; i < count; i++) {
      setTimeout(() => drift('paper-light', wide * (i + 0.5) / count, tall * (0.75 + Math.random() * 0.25), tall * (0.6 + Math.random() * 0.3), 18 + Math.random() * 22, 20 + Math.random() * 16, 4200 + Math.random() * 1300), (i * 5 % count) * 90);
    }
  }
  const flare = () => act(flame, [{ transform: 'none' }, { transform: 'scale(1.5)' }, { transform: 'scale(.9)' }, { transform: 'none' }], 700);

  document.addEventListener('click', event => {
    const letter = event.target.closest('.ink');
    if (letter) glow(letter);
    else if (event.target.closest('.hero-art') && lit()) { flare(); embers(9); }
  }, true);

  /* ── The day's first tap: the lantern is lit ─────────────────────── */
  window.BoohaMedalVoice.setup({ look: 'utsuroba', isOn: SFX.isOn, quiet: SFX.duck });
  DAY.opening('utsuroba', SFX, () => {
    SFX.show();
    const letters = Array.from(title.querySelectorAll('.ink')).filter(l => l.offsetWidth);
    const wave = (at, step) => letters.forEach((l, i) => setTimeout(() => glow(l), at + i * step));
    act(art, [{ filter: 'none' }, { filter: 'brightness(.35)', offset: 0.12 }, { filter: 'brightness(.35)', offset: 0.88 }, { filter: 'none' }], 4100);
    wave(1800, 340 * 4 / letters.length);
    setTimeout(() => { art.classList.add('is-lit'); flare(); embers(18); }, 3700);
    setTimeout(() => memories(14), 4450);
    [5700, 6500, 7300].forEach(at => { wave(at, 60); setTimeout(flare, at); });
    setTimeout(() => embers(12), 8900);
  }, () => !sheet.hidden);   // a memory is open: wait until it is closed

  /* ── Sound switch ────────────────────────────────────────────────── */
  const toggle = document.getElementById('sound-toggle');
  const show = () => toggle.setAttribute('aria-pressed', String(SFX.isOn()));
  toggle.addEventListener('click', () => { SFX.set(!SFX.isOn()); show(); });
  show();
})();
