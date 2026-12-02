
// js/juku-reveal.js
// English Juku — the results reveal. Load AFTER juku-sfx.js, BEFORE
// juku-results.js.
//
// Plays over a results screen that juku-results.js has already drawn:
//   1. the total counts up while a ring fills (rising ticks),
//   2. each section bar fills in turn (a pop each),
//   3. the tier word slams in, Booha reacts, a burst,
//   4. everything else on the screen (skills, calibration, the teacher
//      area, practice buttons) fades in.
// Tap the stage to skip. Each report plays once per page: a re-render
// (teacher approval, a retry) shows the final state at once.
// The reveal only displays what the report already says. It reads nothing
// and saves nothing.

(function () {
  'use strict';
  if (window.JUKU_REVEAL) return;

  const IMG = 'assets/img/';
  const TIERS = [
    { key: 'try',     min: 0,   jp: 'ナイス トライ！',     en: 'NICE TRY',   pose: 'booha_ghost.webp',                 c: '#ff9a8a' },
    { key: 'keep',    min: 50,  jp: 'その ちょうし！',     en: 'KEEP GOING', pose: 'booha_ghost_dance_sway.webp',      c: '#ffb35c' },
    { key: 'great',   min: 70,  jp: 'すごい！',           en: 'GREAT',      pose: 'booha_ghost_dance_wave.webp',      c: '#ffd166' },
    { key: 'amazing', min: 90,  jp: 'すばらしい！',        en: 'AMAZING',    pose: 'booha_ghost_dance_arms_up.webp',   c: '#fff1a8' },
    { key: 'perfect', min: 100, jp: 'パーフェクト！',      en: 'PERFECT',    pose: 'booha_ghost_dance_arms_up.webp',   c: '#ffffff' }
  ];
  const RAINBOW = ['#ff6b6b', '#ffb84a', '#ffe66b', '#7be07b', '#6bc7ff', '#a98bff', '#ff8bd8'];

  const shown = new Set();     // report keys already revealed on this page

  function tierFor(total) {
    let t = TIERS[0];
    TIERS.forEach(x => { if (total >= x.min) t = x; });
    return t;
  }

  function reduced() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function sfx(name, arg) {
    if (window.BoohaJukuSfx) window.BoohaJukuSfx.play(name, arg);
  }

  const CSS = `
.jr-stage { position: relative; display: grid; grid-template-columns: auto auto; align-items: center;
  justify-content: center; gap: 2px 10px; margin: 0 auto 8px; cursor: pointer;
  -webkit-tap-highlight-color: transparent; }
.jr-booha { grid-row: 1; width: 92px; height: 104px; object-fit: contain;
  filter: drop-shadow(0 8px 14px rgba(0,0,0,.5)); transform-origin: 50% 90%;
  animation: jrBoohaIn .5s cubic-bezier(.2,.9,.25,1.3) both; }
.jr-booha.jump { animation: jrJump .55s cubic-bezier(.2,.9,.25,1.4); }
@keyframes jrBoohaIn { from { opacity: 0; transform: translateY(20px) scale(.6); } }
@keyframes jrJump { 30% { transform: translateY(-26px) rotate(-8deg) scale(1.12); }
  60% { transform: translateY(0) rotate(6deg) scale(.96); } }
.jr-ring { position: relative; width: 124px; height: 124px; }
.jr-ring svg { width: 100%; height: 100%; transform: rotate(-90deg); overflow: visible; }
.jr-ring circle { fill: none; stroke-width: 11; stroke-linecap: round; }
.jr-ring .bg { stroke: rgba(255,255,255,.1); }
.jr-ring .fg { stroke: var(--jr-c, #e8c46a); filter: drop-shadow(0 0 8px var(--jr-c, #e8c46a));
  transition: stroke .3s ease; }
.jr-num { position: absolute; inset: 0; display: flex; align-items: baseline; justify-content: center;
  padding-top: 40px; box-sizing: border-box;
  font: 900 38px "DM Sans", sans-serif; color: #fff6dc; font-variant-numeric: tabular-nums;
  text-shadow: 0 2px 0 rgba(0,0,0,.4), 0 0 16px var(--jr-c, #e8c46a); }
.jr-num small { font-size: 18px; margin-left: 1px; }
.jr-tier { grid-column: 1 / -1; text-align: center; min-height: 46px; position: relative; }
.jr-tier strong { display: block; font: 900 26px "DM Sans", "Hiragino Kaku Gothic ProN", sans-serif;
  color: var(--jr-c, #e8c46a); letter-spacing: .03em;
  text-shadow: 0 3px 0 rgba(0,0,0,.45), 0 0 18px var(--jr-c, #e8c46a); }
.jr-tier span { display: block; font: 800 12px "DM Sans", sans-serif; letter-spacing: .2em; color: #b8ac8f; }
.jr-tier strong { font-family: "Shippori Mincho", "DM Sans", "Hiragino Kaku Gothic ProN", sans-serif; }
.jr-tier.slam { animation: jrSlam .55s cubic-bezier(.2,.9,.25,1.4) both; }
@keyframes jrSlam { 0% { opacity: 0; transform: scale(2.4) rotate(-10deg); }
  60% { opacity: 1; transform: scale(.92) rotate(2deg); } 100% { transform: scale(1); } }
.jr-pending { visibility: hidden; }
.jr-skip { position: absolute; left: 0; right: 0; bottom: 12px; text-align: center; grid-column: 1 / -1;
  font: 700 11px "DM Sans", "Hiragino Kaku Gothic ProN", sans-serif; color: #b8ac8f; letter-spacing: .08em;
  pointer-events: none; }
/* Booha lights the ring: one ember flies from Booha into the ring. */
.jr-ember { position: absolute; left: 70px; top: 46px; width: 10px; height: 10px; border-radius: 50%;
  background: #fff3c0; box-shadow: 0 0 12px 4px var(--jr-c, #e8c46a); pointer-events: none;
  animation: jrEmber .42s cubic-bezier(.4,0,.2,1) .12s both; }
@keyframes jrEmber { 0% { opacity: 0; transform: translate(0,0) scale(.4); }
  20% { opacity: 1; } 100% { opacity: 0; transform: translate(96px, 6px) scale(1.4); } }
.jr-spark { position: absolute; left: 50%; top: 50%; border-radius: 50%; pointer-events: none;
  animation: jrSpark .9s ease-out forwards; }
@keyframes jrSpark { to { transform: translate(var(--dx), var(--dy)) scale(.2); opacity: 0; } }
.jr-row-pop { animation: jrRowPop .35s cubic-bezier(.2,.9,.25,1.4); }
@keyframes jrRowPop { 40% { transform: scale(1.03); } }
.jr-later { opacity: 0; transform: translateY(8px); }
.jr-later.jr-in { opacity: 1; transform: none; transition: opacity .45s ease, transform .45s ease; }
.juku-res-fill.jr-fill { transition: width .55s cubic-bezier(.2,.8,.3,1); }
@media (prefers-reduced-motion: reduce) {
  .jr-booha, .jr-booha.jump, .jr-tier.slam { animation: none; }
  .jr-ember { display: none; }
}`;

  function ensureStyles() {
    if (document.getElementById('juku-reveal-css')) return;
    const s = document.createElement('style');
    s.id = 'juku-reveal-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function burst(stage, colors, n) {
    if (reduced()) return;
    for (let i = 0; i < n; i++) {
      const sp = document.createElement('span');
      sp.className = 'jr-spark';
      const ang = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const d = 70 + Math.random() * 90, s = 5 + Math.random() * 8;
      sp.style.width = sp.style.height = s + 'px';
      sp.style.background = colors[i % colors.length];
      sp.style.setProperty('--dx', Math.cos(ang) * d + 'px');
      sp.style.setProperty('--dy', Math.sin(ang) * d + 'px');
      stage.appendChild(sp);
      setTimeout(() => sp.remove(), 950);
    }
  }

  // opts: {
  //   key:        unique per report (plays once per page),
  //   total:      0..100, or null (no reveal),
  //   totalEl:    the element the ring stage replaces (e.g. .juku-res-total),
  //   tierEl:     optional element shown as the tier line (practice headline),
  //   laterEls:   elements that fade in at the end,
  //   rowsRoot:   the container holding .juku-res-row / .juku-res-fill
  // }
  function play(opts) {
    if (!opts || opts.total === null || opts.total === undefined || !opts.totalEl) return false;
    ensureStyles();
    const total = Math.max(0, Math.min(100, Math.round(opts.total)));
    const tier = tierFor(total);
    const instant = reduced() || shown.has(opts.key);
    shown.add(opts.key);

    const stage = document.createElement('div');
    stage.className = 'jr-stage';
    stage.style.setProperty('--jr-c', tier.c);
    stage.setAttribute('role', 'img');
    stage.setAttribute('aria-label', `${total}% ${tier.en}`);
    const R = 54, C = 2 * Math.PI * R;
    stage.innerHTML = `
      <img class="jr-booha" src="${IMG}booha_ghost.webp" alt="">
      <div class="jr-ring"><svg viewBox="0 0 132 132" aria-hidden="true">
        <circle class="bg" cx="66" cy="66" r="${R}"></circle>
        <circle class="fg" cx="66" cy="66" r="${R}" stroke-dasharray="${C.toFixed(1)}"
          stroke-dashoffset="${C.toFixed(1)}"></circle></svg>
        <div class="jr-num"><span>0</span><small>%</small></div></div>
      <div class="jr-tier jr-pending"><strong></strong><span></span></div>
      ${instant ? '' : '<span class="jr-ember" aria-hidden="true"></span><span class="jr-skip">タップで とばす · TAP TO SKIP</span>'}`;
    opts.totalEl.replaceWith(stage);

    const fg = stage.querySelector('.fg');
    const num = stage.querySelector('.jr-num span');
    const booha = stage.querySelector('.jr-booha');
    const tierBox = stage.querySelector('.jr-tier');
    tierBox.querySelector('strong').textContent = tier.jp;
    tierBox.querySelector('span').textContent = tier.en;
    const tierLine = opts.tierEl || null;

    const rows = opts.rowsRoot ? [...opts.rowsRoot.querySelectorAll('.juku-res-row')] : [];
    const fills = rows.map(r => {
      const f = r.querySelector('.juku-res-fill');
      return f ? { row: r, fill: f, to: f.style.width || '0%' } : { row: r, fill: null, to: null };
    });
    const later = (opts.laterEls || []).filter(Boolean);
    if (tierLine) later.unshift(tierLine);

    const setRing = pct => {
      fg.setAttribute('stroke-dashoffset', (C * (1 - pct / 100)).toFixed(1));
      num.textContent = String(Math.round(pct));
    };

    const timers = [];
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      timers.forEach(clearTimeout);
      setRing(total);
      fills.forEach(f => { if (f.fill) { f.fill.classList.add('jr-fill'); f.fill.style.width = f.to; } });
      tierBox.classList.remove('jr-pending');
      booha.src = IMG + tier.pose;
      later.forEach(el => { el.classList.add('jr-later', 'jr-in'); });
      const skip = stage.querySelector('.jr-skip');
      if (skip) skip.remove();
      stage.removeEventListener('pointerdown', onSkip);
      if (opts.onDone) opts.onDone();
    };
    const onSkip = e => { e.preventDefault(); finish(); };

    if (instant) { finish(); return true; }

    // starting state
    fills.forEach(f => { if (f.fill) { f.fill.classList.add('jr-fill'); f.fill.style.width = '0%'; } });
    later.forEach(el => el.classList.add('jr-later'));
    stage.addEventListener('pointerdown', onSkip);
    const at = (ms, fn) => timers.push(setTimeout(fn, ms));

    // 1. count-up + ring (rising ticks every 10%)
    const COUNT_MS = 600 + total * 12;
    const t0 = performance.now();
    let lastStep = -1;
    const step = now => {
      if (done) return;
      const p = Math.min(1, (now - t0 - 300) / COUNT_MS);
      if (p > 0) {
        const eased = 1 - Math.pow(1 - p, 3);
        const v = total * eased;
        setRing(v);
        const s = Math.floor(v / 10);
        if (s !== lastStep) { lastStep = s; sfx('tally', s); }
      }
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);

    // 2. section bars, one by one
    const ROWS_AT = 300 + COUNT_MS + 250;
    fills.forEach((f, i) => at(ROWS_AT + i * 330, () => {
      if (f.fill) f.fill.style.width = f.to;
      f.row.classList.remove('jr-row-pop'); void f.row.offsetWidth; f.row.classList.add('jr-row-pop');
      sfx('bar', i);
    }));

    // 3. tier slam + Booha
    const TIER_AT = ROWS_AT + fills.length * 330 + 250;
    at(TIER_AT, () => {
      const sk = stage.querySelector('.jr-skip');
      if (sk) sk.style.visibility = 'hidden';      // the tier takes its slot
      tierBox.classList.remove('jr-pending');
      tierBox.classList.add('slam');
      booha.src = IMG + tier.pose;
      booha.classList.remove('jump'); void booha.offsetWidth; booha.classList.add('jump');
      burst(stage, tier.key === 'perfect' || tier.key === 'amazing' ? RAINBOW : [tier.c, '#fff3c0'],
            tier.key === 'perfect' ? 40 : tier.key === 'try' ? 14 : 26);
      sfx('tier', TIERS.indexOf(tier));
    });

    // 4. everything else
    later.forEach((el, i) => at(TIER_AT + 450 + i * 90, () => el.classList.add('jr-in')));
    at(TIER_AT + 450 + later.length * 90 + 200, finish);
    return true;
  }

  window.JUKU_REVEAL = { play, tierFor, TIERS };
})();
