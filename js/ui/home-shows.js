/* ============================================================
   The Log and the Adventure page wake up
   js/ui/home-shows.js   (profile.html, adventure-profile.html)

   The day's first tap plays one short show on each page, and the pictures
   follow the sound (js/ui/home-shows-sfx.js). After that, taps on the
   companion or the moon are only for the eyes. It reads the page and never
   writes to the save.
   ============================================================ */
(function () {
  'use strict';

  const SFX = window.HomeShowsSFX, DAY = window.BoohaSoundDay;
  const moves = !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const $ = selector => document.querySelector(selector);
  const at = (ms, run) => setTimeout(run, ms);

  function act(el, frames, duration, easing) {
    if (moves && el) el.animate(frames, { duration, easing: easing || 'ease-in-out' });
  }
  const HOP = [{ transform: 'none' }, { transform: 'scale(1.12,.86)' }, { transform: 'translateY(-34px) scale(.94,1.08)' }, { transform: 'scale(1.1,.88)' }, { transform: 'none' }];

  // One bit of light or candy. Points are in the window, so it works wherever
  // the student has scrolled to.
  function bit(look, x, y, size, color, frames, duration, delay) {
    if (!moves) return;
    const el = document.createElement('i');
    el.className = `home-bit ${look}`;
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px;--c:${color}`;
    document.body.appendChild(el);
    el.animate(frames, { duration, delay: delay || 0, easing: 'ease-out', fill: 'both' }).onfinish = () => el.remove();
  }
  const pick = list => list[Math.floor(Math.random() * list.length)];
  function burst(el, count, colors, look) {
    if (!el) return;
    const box = el.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2;
    for (let i = 0; i < count; i++) {
      const turn = (i + Math.random() * 0.6) / count * Math.PI * 2, far = box.width * 0.42 + Math.random() * 80;
      bit(look, x, y, 8 + Math.random() * 10, pick(colors), [
        { transform: 'translate(-50%,-50%) scale(.2)', opacity: 1 },
        { transform: `translate(${Math.cos(turn) * far}px,${Math.sin(turn) * far}px) rotate(${far * 2}deg) scale(1)`, opacity: 0 }
      ], 750 + Math.random() * 450);
    }
  }

  /* ── The Log: a storybook in a wood of fairy lights ──────────────── */
  const LIGHTS = ['#ffd77a', '#ff9d5c', '#ff86b4', '#8fd6ff', '#b9a2ff', '#a8f0a0'];
  function fairyLights() {
    const wide = document.documentElement.clientWidth, tall = window.innerHeight;
    for (let i = 0; i < 26; i++) {
      bit('light', wide * (i + 0.5) / 26, tall * (0.12 + 0.5 * Math.random()) + Math.sin(i / 26 * Math.PI * 3) * 30, 9 + Math.random() * 9, LIGHTS[i % LIGHTS.length], [
        { transform: 'scale(0)', opacity: 0 }, { transform: 'scale(1.5)', opacity: 1, offset: 0.12 }, { transform: 'scale(.8)', opacity: 0.55, offset: 0.35 },
        { transform: 'scale(1.2)', opacity: 1, offset: 0.6 }, { transform: 'translateY(-40px) scale(.4)', opacity: 0 }
      ], 3600 + Math.random() * 1200, i * 65);
    }
  }
  function openLog() {
    const bar = $('.pg-level-track'), full = Number(bar && bar.getAttribute('aria-valuenow')) || 10;
    const steps = Math.max(1, Math.min(10, Math.round(full / 10)));
    SFX.log(steps);
    act($('#alog-title'), [{ transform: 'perspective(700px) rotateX(-85deg)', opacity: 0 }, { transform: 'perspective(700px) rotateX(14deg)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], 900);
    at(850, fairyLights);
    [2750, 3150].forEach(ms => at(ms, () => act($('.pg-hero-sprite'), HOP, 400)));
    at(3150, () => burst($('.pg-hero-sprite'), 12, LIGHTS, 'star'));
    at(3900, () => act($('.pg-level-track > span'), [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], steps * 120, `steps(${steps})`));
    at(4050 + steps * 120, () => {
      act($('.pg-coin-face'), [{ transform: 'rotateY(0)' }, { transform: 'rotateY(360deg) scale(1.15)' }, { transform: 'rotateY(720deg)' }], 1100, 'ease-out');
      burst($('.pg-coin-face'), 14, LIGHTS, 'star');
    });
  }

  /* ── The Adventure page: five Boohas on a candy moon ─────────────── */
  const SINGERS = ['#7bd63c', '#3c8dff', '#ff6fb1', '#ffd83d', '#a970ff'];   // the five in the picture
  function ring(color, delay) {
    const moon = $('.adv-moon');
    if (!moon) return;
    const box = moon.getBoundingClientRect();
    bit('ring', box.left, box.top, box.width, color, [{ transform: 'scale(.7)', opacity: 1 }, { transform: 'scale(1.9)', opacity: 0 }], 850, delay);
  }
  function candy() {
    const wide = document.documentElement.clientWidth, tall = window.innerHeight;
    for (let i = 0; i < 34; i++) {
      const sway = (Math.random() - 0.5) * 120;
      bit(i % 3 ? 'candy' : 'star', wide * Math.random(), -30, 12 + Math.random() * 12, SINGERS[i % 5], [
        { transform: 'none', opacity: 1 }, { transform: `translate(${sway}px,${tall * 0.75}px) rotate(${sway * 5}deg)`, opacity: 1, offset: 0.8 }, { transform: `translate(${sway}px,${tall * 0.95}px) rotate(${sway * 6}deg)`, opacity: 0 }
      ], 1500 + Math.random() * 900, i * 40);
    }
  }
  function openMoon() {
    SFX.moon();
    const moon = $('.adv-moon'), title = $('#adv-title');
    act(moon, [{ transform: 'translateY(60px) scale(.5)' }, { transform: 'translateY(-26px) scale(1.12)' }, { transform: 'scale(1.06,.92)' }, { transform: 'none' }], 750);
    SINGERS.forEach((color, i) => at(800 + i * 360, () => {
      ring(color);
      burst(moon, 7, [color], 'candy');
      act(moon, [{ transform: 'none' }, { transform: `rotate(${i % 2 ? 7 : -7}deg) scale(1.08)` }, { transform: 'none' }], 320);
    }));
    [2800, 3250].forEach(ms => at(ms, () => {
      SINGERS.forEach((color, i) => ring(color, i * 60));
      act(title, [{ transform: 'none' }, { transform: 'scale(1.07) rotate(-1deg)' }, { transform: 'none' }], 420);
    }));
    at(4200, candy);
    at(4200, () => act($('.adv-ring'), [{ transform: 'none' }, { transform: 'rotate(360deg) scale(1.1)' }, { transform: 'rotate(720deg)' }], 1300, 'ease-out'));
    at(5750, () => { act(moon, HOP, 520); burst(moon, 24, SINGERS, 'star'); });
  }

  const isLog = !!document.getElementById('alog-title');

  // Taps are for the eyes. The hero card is redrawn after every save, so they
  // are caught on the document.
  let away = false;
  document.addEventListener('click', event => {
    const hit = selector => event.target.closest(selector);
    // These buttons leave the page or start a lesson: the show waits.
    away = !!hit('.pg-back, .dc-today-action, .pg-sum-go');
    if (hit('.pg-hero-sprite')) { act(hit('.pg-hero-sprite'), HOP, 420); burst(hit('.pg-hero-sprite'), 10, LIGHTS, 'star'); }
    else if (hit('.adv-moon')) { act(hit('.adv-moon'), HOP, 480); burst(hit('.adv-moon'), 14, SINGERS, 'candy'); }
  }, true);

  // Something else has the screen: a lesson, a medal popup or an open card.
  const busy = () => away || !!$('.dc-root, .bmt, .booha-save-panel--open, .wmodal-open, .oddity-look-on, #kb-zoom:not([hidden])');
  if (window.BoohaMedalVoice) window.BoohaMedalVoice.setup({ look: 'log', isOn: SFX.isOn, quiet: SFX.duck });
  DAY.opening(isLog ? 'log' : 'adventure', SFX, isLog ? openLog : openMoon, busy);

  /* ── Sound switch: one choice for both pages ─────────────────────── */
  const toggle = document.getElementById('sound-toggle');
  const show = () => toggle.setAttribute('aria-pressed', String(SFX.isOn()));
  toggle.addEventListener('click', () => { SFX.set(!SFX.isOn()); show(); });
  show();
})();
