
// js/juku-ghosts.js  (v3 — the ghost games)
// English Juku — mini games for the waiting moments. Load AFTER
// juku-engine.js, BEFORE juku-tests.js. Same API as before:
//   JUKU_GHOSTS.mount(container, { name, venue, mode? })  /  unmount()
//
// Waiting states ONLY (lobby after check-in, interval, a section finished
// early). Never during a question: the test screens mount nothing while an
// item is open. Scores are saved NOWHERE: they live and die with the wait.
//
// Four modes. The whole room plays the same one, seeded by week + venue,
// so it changes through the lesson and week to week:
//   pop   POP PARTY    pop ghosts, chain combos, golden ghost = 5
//   feed  CANDY RUSH   tap candy, a ghost gobbles it; 3 snacks = BURP
//   bats  BAT BOP      bop the bats, not the friendly ghosts
//   dance BOOHA DANCE  tap on the beat; Booha dances to a synth groove
// Rounds speed up a little each time, with a ceiling: this is play for
// seven-year-olds, not a reflex test. Students wear earbuds in juku, so
// the sound is big (JUKU_CONFIG.games.volume); the test cues stay quiet.

(function () {
  'use strict';

  const IMG_DIR = 'assets/img/';
  const IMG = IMG_DIR;
  const GHOSTS = [
    ['blue-boo.webp', '#7db8e8'], ['pink-boo.webp', '#f090c0'],
    ['green-boo.webp', '#9ed879'], ['purple-boo.webp', '#b48ae0'],
    ['extra-boo-aqua.webp', '#7de0d8'], ['extra-boo-candy.webp', '#f0a0d0'],
    ['extra-boo-lime.webp', '#c0e070'], ['extra-boo-mint.webp', '#90dcb0'],
    ['extra-boo-orange.webp', '#f0b070'], ['extra-boo-peach.webp', '#f0c0a0'],
    ['extra-boo-rose.webp', '#e890a0'], ['extra-boo-sky.webp', '#90c8f0'],
    ['extra-boo-violet.webp', '#a898e8']
  ];
  const GOLD = ['extra-boo-gold.webp', '#ffd84a'];
  const TREE_IMG = IMG_DIR + 'tree-arch.webp';
  const MOON_IMG = IMG + 'boo-moon.webp';
  const BAT_IMG = IMG + 'seasonal-bat.webp';
  const CANDY_IMG = 'assets/feed/candy.webp';
  const BOOHA = ['booha_ghost.webp', 'booha_ghost_dance_arms_up.webp',
                 'booha_ghost_dance_sway.webp', 'booha_ghost_dance_wave.webp'].map(f => IMG + f);
  const GOLDS = ['#e8c46a', '#fff3c0'];
  const RAINBOW = ['#ff6b6b', '#ffb84a', '#ffe66b', '#7be07b', '#6bc7ff', '#a98bff', '#ff8bd8'];

  const MODES = {
    pop:   { jp: 'おばけ ポップ パーティー', en: 'POP PARTY',   target: 10 },
    feed:  { jp: 'キャンディ ラッシュ',     en: 'CANDY RUSH',  target: 8 },
    bats:  { jp: 'コウモリ ボップ',         en: 'BAT BOP',     target: 10 },
    dance: { jp: 'ブーハー ダンス',         en: 'BOOHA DANCE', target: 12 }
  };
  const MODE_IDS = Object.keys(MODES);
  const MAX_LEVEL = 6;
  // Each round is a little quicker, with a ceiling of 1.35× at round 6.
  const speedOf = level => 1 + 0.07 * (Math.min(level, MAX_LEVEL) - 1);

  const REDUCED = !!(window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const vw = () => window.innerWidth;
  const vh = () => window.innerHeight;

  // ── Sound: a louder bus for the games (earbuds in juku) ──────────────
  // Synthesized on the shared js/booha-sfx.js context. Nothing plays until
  // the first tap unlocks audio, or when JUKU_CONFIG.games.sound is false.
  const SND = (function () {
    let bus = null, busCtx = null;
    function ctx() {
      const S = window.BoohaSFX;
      const c = S && typeof S.context === 'function' ? S.context() : null;
      return c && c.state === 'running' ? c : null;
    }
    function vol() {
      const C = window.JUKU_CONFIG && window.JUKU_CONFIG.games;
      if (C && C.sound === false) return 0;
      const v = C && C.volume != null ? Number(C.volume) : 0.8;
      return Math.max(0, Math.min(1, v || 0));
    }
    function out(c) {
      if (bus && busCtx === c) { bus.gain.value = vol(); return bus; }
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 4;
      comp.connect(c.destination);
      bus = c.createGain(); bus.gain.value = vol(); bus.connect(comp);
      busCtx = c;
      return bus;
    }
    function tone(c, o, f, t, len, peak, type, fromF) {
      const os = c.createOscillator(), g = c.createGain();
      os.type = type || 'sine';
      os.frequency.setValueAtTime(fromF || f, t);
      if (fromF) os.frequency.exponentialRampToValueAtTime(f, t + Math.min(0.08, len * 0.5));
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      os.connect(g); g.connect(o); os.start(t); os.stop(t + len + 0.05);
    }
    function noise(c, o, t, len, from, to, peak, q) {
      const n = Math.max(1, Math.floor(c.sampleRate * len));
      const buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
      src.buffer = buf; bp.type = 'bandpass'; bp.Q.value = q || 1.1;
      bp.frequency.setValueAtTime(from, t); bp.frequency.exponentialRampToValueAtTime(to, t + len);
      g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      src.connect(bp); bp.connect(g); g.connect(o); src.start(t);
    }
    const ARP = [523, 659, 784, 1047, 1319, 1568];
    const S = {
      intro(c, o, t) {
        noise(c, o, t, 0.35, 400, 5000, 0.12);
        [392, 523, 659, 784].forEach((f, i) => tone(c, o, f, t + 0.18 + i * 0.07, 0.25, 0.14, 'square'));
        tone(c, o, 1047, t + 0.5, 0.5, 0.12, 'triangle');
      },
      // pitch climbs with the combo
      pop(c, o, t, combo) {
        const f = 392 * Math.pow(2, Math.min(combo || 0, 18) / 12);
        tone(c, o, f * 1.6, t, 0.14, 0.32, 'sine', f * 0.55);
        tone(c, o, f * 3.2, t + 0.015, 0.09, 0.08, 'triangle');
        noise(c, o, t, 0.07, 3500, 900, 0.2);
      },
      combo(c, o, t, n) {
        noise(c, o, t, 0.25, 800, 6000, 0.1);
        const base = 523 * Math.pow(2, Math.min(n, 20) / 24);
        [1, 1.25, 1.5, 2].forEach((m, i) => tone(c, o, base * m, t + i * 0.05, 0.3, 0.1, 'square'));
      },
      gold(c, o, t) {
        ARP.concat([2093]).forEach((f, i) => tone(c, o, f, t + i * 0.055, 0.35, 0.14, 'triangle'));
        noise(c, o, t + 0.1, 0.6, 3000, 9000, 0.08);
        tone(c, o, 130, t, 0.4, 0.3, 'sine', 260);
      },
      chomp(c, o, t) {
        noise(c, o, t, 0.07, 900, 300, 0.35, 0.8);
        noise(c, o, t + 0.12, 0.07, 900, 300, 0.3, 0.8);
        tone(c, o, 140, t, 0.1, 0.25, 'square', 220);
        tone(c, o, 120, t + 0.12, 0.1, 0.2, 'square', 200);
      },
      burp(c, o, t) {
        tone(c, o, 70, t, 0.5, 0.35, 'sawtooth', 120);
        tone(c, o, 95, t + 0.05, 0.4, 0.18, 'sawtooth', 140);
        noise(c, o, t, 0.45, 400, 150, 0.15, 0.6);
      },
      rainbow(c, o, t) {
        RAINBOW.forEach((_, i) => tone(c, o, ARP[i % ARP.length] * (i >= ARP.length ? 2 : 1),
          t + i * 0.06, 0.4, 0.11, 'sine'));
        noise(c, o, t, 0.8, 2000, 9000, 0.07);
      },
      squeak(c, o, t) {
        tone(c, o, 2600, t, 0.07, 0.12, 'square', 1500);
        tone(c, o, 3200, t + 0.06, 0.06, 0.08, 'square', 2200);
      },
      bop(c, o, t, combo) {
        const f = 330 * Math.pow(2, Math.min(combo || 0, 18) / 12);
        tone(c, o, f, t, 0.12, 0.3, 'square', f * 2);
        noise(c, o, t, 0.06, 2500, 600, 0.22);
        tone(c, o, f * 2, t + 0.05, 0.1, 0.08, 'triangle');
      },
      boing(c, o, t) {
        tone(c, o, 180, t, 0.18, 0.3, 'triangle', 520);
        tone(c, o, 260, t + 0.16, 0.2, 0.22, 'triangle', 140);
      },
      clear(c, o, t) {
        noise(c, o, t, 0.12, 2000, 1200, 0.3);
        [523, 659, 784, 1047].forEach((f, i) => tone(c, o, f, t + i * 0.09, 0.3, 0.16, 'square'));
        [1047, 1319, 1568].forEach(f => tone(c, o, f, t + 0.42, 0.9, 0.09, 'triangle'));
        noise(c, o, t + 0.42, 1.0, 6000, 3000, 0.08);
        tone(c, o, 65, t + 0.42, 0.6, 0.4, 'sine', 110);
      },
      perfect(c, o, t) { tone(c, o, 1568, t, 0.25, 0.16, 'triangle'); tone(c, o, 2349, t + 0.04, 0.3, 0.1); },
      good(c, o, t) { tone(c, o, 1175, t, 0.2, 0.13, 'triangle'); },
      miss(c, o, t) { tone(c, o, 180, t, 0.18, 0.12, 'triangle', 240); },
      kick(c, o, t) { tone(c, o, 45, t, 0.28, 0.7, 'sine', 160); },
      snare(c, o, t) { noise(c, o, t, 0.16, 2200, 1500, 0.32, 0.7); tone(c, o, 200, t, 0.08, 0.12, 'triangle'); },
      hat(c, o, t) { noise(c, o, t, 0.035, 9000, 7000, 0.07, 2); },
      bass(c, o, t, f) { tone(c, o, f, t, 0.32, 0.26, 'triangle'); tone(c, o, f * 2, t, 0.12, 0.06, 'square'); }
    };
    // atPerfMs: schedule at a performance.now() time (the dance beat).
    function play(name, arg, atPerfMs) {
      const c = ctx();
      if (!c || !vol() || !S[name]) return false;
      let t = c.currentTime + 0.01;
      if (atPerfMs != null) t = Math.max(t, c.currentTime + (atPerfMs - performance.now()) / 1000);
      try { S[name](c, out(c), t, arg); return true; } catch (e) { return false; }
    }
    return { play, running: () => !!ctx(), names: Object.keys(S) };
  })();

  // ── Styles ───────────────────────────────────────────────────────────
  const CSS = `
body.juku-game-on #juku-root { justify-content: flex-start; padding-top: 40px; }
.jg-field { position: fixed; inset: 0; z-index: 1; overflow: hidden; pointer-events: none; }
.jg-field.shake { animation: jg-shake 320ms ease-out; }
@keyframes jg-shake { 0%,100% { transform: none; } 20% { transform: translate(-7px,3px); }
  40% { transform: translate(6px,-4px); } 60% { transform: translate(-4px,2px); } 80% { transform: translate(3px,-1px); } }
.jg-tree { position: absolute; left: 50%; bottom: 0; transform: translateX(-50%);
  height: min(48vh, 440px); opacity: .45; pointer-events: none; }
.jg-moon { position: absolute; right: 4vw; bottom: 30vh; width: min(22vw, 150px); opacity: .5;
  pointer-events: none; transition: filter .6s ease, opacity .6s ease;
  filter: drop-shadow(0 0 12px rgba(255,240,180,.3)); }
.jg-ent { position: absolute; left: 0; top: 0; padding: 14px; margin: -14px; box-sizing: content-box;
  background: none; border: 0; cursor: pointer; pointer-events: auto; touch-action: manipulation;
  will-change: transform; -webkit-tap-highlight-color: transparent; }
.jg-ent img { width: 100%; height: 100%; display: block; pointer-events: none;
  -webkit-user-select: none; user-select: none; -webkit-user-drag: none; }
.jg-ent.gold img { filter: drop-shadow(0 0 10px #ffd84a) drop-shadow(0 0 22px rgba(255,216,74,.7));
  animation: jg-goldpulse .6s ease-in-out infinite alternate; }
@keyframes jg-goldpulse { to { filter: drop-shadow(0 0 16px #fff3c0) drop-shadow(0 0 34px #ffd84a); } }
.jg-ent.rainbow img { animation: jg-hue 1.2s linear infinite; filter: drop-shadow(0 0 10px #fff); }
@keyframes jg-hue { to { filter: hue-rotate(360deg) drop-shadow(0 0 10px #fff); } }
.jg-ent.bat img { animation: jg-flap .22s ease-in-out infinite alternate; }
@keyframes jg-flap { to { transform: scaleY(.72) scaleX(1.06); } }
.jg-ent.wiggle img { animation: jg-wiggle .4s ease-in-out; }
@keyframes jg-wiggle { 25% { transform: rotate(-12deg); } 75% { transform: rotate(12deg); } }
.jg-ent.blush img { filter: sepia(.6) saturate(3) hue-rotate(-30deg); }
.jg-ent.gobble img { animation: jg-gobble .45s ease-out; }
@keyframes jg-gobble { 35% { transform: scale(1.35) rotate(-8deg); } 70% { transform: scale(.9) rotate(5deg); } }
.jg-ent.spinout { animation: jg-spinout .8s ease-in forwards; pointer-events: none; }
@keyframes jg-spinout { to { opacity: 0; transform: var(--jg-at) rotate(720deg) scale(.2); } }
.jg-ent.floatup { animation: jg-floatup 1.1s ease-in forwards; pointer-events: none; }
@keyframes jg-floatup { to { opacity: 0; transform: var(--jg-at) translateY(-40vh) rotate(-25deg) scale(1.4); } }
.jg-ent.dancing img { animation: jg-dance .5s ease-in-out infinite alternate; }
@keyframes jg-dance { from { transform: rotate(-14deg) translateY(0); } to { transform: rotate(14deg) translateY(-14px); } }
.jg-spark { position: absolute; border-radius: 50%; pointer-events: none;
  animation: jg-spark var(--jg-t, 700ms) ease-out forwards; }
.jg-spark.star { border-radius: 2px;
  clip-path: polygon(50% 0,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%); }
@keyframes jg-spark { from { transform: translate(0,0) scale(1); opacity: 1; }
  to { transform: translate(var(--jg-dx), var(--jg-dy)) scale(.2); opacity: 0; } }
.jg-ring { position: absolute; border-radius: 50%; pointer-events: none; border: 3px solid #fff3c0;
  box-shadow: 0 0 12px rgba(255,243,192,.6), inset 0 0 10px rgba(255,243,192,.35); }
.jg-float { position: absolute; pointer-events: none; white-space: nowrap; transform: translate(-50%,-50%);
  font: 900 22px "DM Sans","Hiragino Kaku Gothic ProN",sans-serif; color: #fff3c0;
  text-shadow: 0 2px 0 #7a4b00, 0 0 14px rgba(255,200,80,.8); animation: jg-float 900ms ease-out forwards; }
.jg-float.big { font-size: 34px; color: #fff; text-shadow: 0 3px 0 #a2305c, 0 0 20px #ff8bd8; }
.jg-float.cool { color: #bdf3ff; text-shadow: 0 2px 0 #145a7a, 0 0 14px #6bc7ff; }
.jg-float.meh { color: #e8dfc8; font-size: 18px; text-shadow: 0 2px 0 #333; }
@keyframes jg-float { 0% { opacity: 0; transform: translate(-50%,-30%) scale(.6); }
  20% { opacity: 1; transform: translate(-50%,-60%) scale(1.15); }
  100% { opacity: 0; transform: translate(-50%,-160%) scale(1); } }
.jg-hud { position: fixed; left: 10px; bottom: 10px; z-index: 2; pointer-events: none;
  display: flex; gap: 8px; align-items: center; padding: 7px 12px; border-radius: 999px;
  background: rgba(8,10,18,.72); border: 1px solid rgba(232,196,106,.35);
  font: 800 13px "DM Sans","Hiragino Kaku Gothic ProN",sans-serif; color: #e8dfc8; }
.jg-hud b { color: #fff3c0; font-size: 17px; font-variant-numeric: tabular-nums; }
.jg-hud .jg-round { color: #b9d977; }
.jg-meter { width: 70px; height: 6px; border-radius: 999px; background: rgba(255,255,255,.12); overflow: hidden; }
.jg-meter i { display: block; height: 100%; width: 0;
  background: linear-gradient(90deg,#7fc4ce,#fff3c0,#ff8bd8); transition: width .25s ease; }
.jg-combo { position: fixed; right: 12px; bottom: 12px; z-index: 2; pointer-events: none;
  font: 900 20px "DM Sans",sans-serif; color: #fff; padding: 6px 12px; border-radius: 12px;
  background: linear-gradient(135deg,#ff6b9d,#ffb84a); box-shadow: 0 4px 18px rgba(255,107,157,.45);
  opacity: 0; transform: scale(.6); transition: opacity .15s ease, transform .15s ease; }
.jg-combo.on { opacity: 1; transform: scale(1); }
.jg-combo.bump { animation: jg-bump .25s ease-out; }
@keyframes jg-bump { 50% { transform: scale(1.3) rotate(-4deg); } }
.jg-banner { position: fixed; left: 50%; top: 58%; z-index: 3; pointer-events: none; text-align: center;
  transform: translate(-50%,-50%); animation: jg-banner 1.9s cubic-bezier(.2,.9,.25,1.2) forwards; }
.jg-banner strong { display: block; font: 900 clamp(30px, 9vw, 58px) "DM Sans",sans-serif; letter-spacing: .04em;
  background: linear-gradient(90deg,#ffe66b,#ff8bd8,#6bc7ff,#7be07b,#ffe66b); background-size: 300% 100%;
  -webkit-background-clip: text; background-clip: text; color: transparent;
  filter: drop-shadow(0 4px 0 rgba(0,0,0,.45)); animation: jg-shine 1.2s linear infinite; }
.jg-banner span { display: block; margin-top: 4px; font: 800 15px "Hiragino Kaku Gothic ProN",sans-serif;
  color: #fff3c0; text-shadow: 0 2px 6px rgba(0,0,0,.6); }
@keyframes jg-shine { to { background-position: 300% 0; } }
@keyframes jg-banner { 0% { opacity: 0; transform: translate(-50%,-50%) scale(.3) rotate(-8deg); }
  15% { opacity: 1; transform: translate(-50%,-50%) scale(1.15) rotate(2deg); }
  25% { transform: translate(-50%,-50%) scale(1); } 80% { opacity: 1; }
  100% { opacity: 0; transform: translate(-50%,-62%) scale(1.05); } }
.jg-stage { position: fixed; left: 0; right: 0; bottom: 0; z-index: 1; pointer-events: auto;
  touch-action: manipulation; -webkit-tap-highlight-color: transparent; border: 0; background: none;
  padding: 0; cursor: pointer; overflow: hidden; }
.jg-floor { position: absolute; left: 50%; bottom: 6%; width: min(80vw, 520px); height: 60px;
  transform: translateX(-50%); border-radius: 50%;
  background: radial-gradient(ellipse, rgba(255,139,216,.45), transparent 70%); transition: opacity .1s; }
.jg-beam { position: absolute; bottom: 0; width: 34vw; height: 120%; transform-origin: 50% 100%; opacity: .14;
  background: linear-gradient(to top, var(--jg-c), transparent 85%);
  clip-path: polygon(45% 100%, 55% 100%, 100% 0, 0 0); transition: opacity .12s; }
.jg-booha { position: absolute; left: 50%; bottom: 10%; height: min(30vh, 220px); transform: translateX(-50%);
  pointer-events: none; transition: transform .08s ease-out; filter: drop-shadow(0 10px 18px rgba(0,0,0,.5)); }
.jg-booha.jump { transform: translateX(-50%) translateY(-18px) scale(1.08); }
.jg-plaque { text-align: center; margin: 0 0 6px; font-size: 17px; font-weight: 700; color: #e8dfc8; }
.jg-tapstart { position: absolute; left: 50%; top: 12%; transform: translateX(-50%); padding: 10px 18px;
  border-radius: 999px; background: rgba(8,10,18,.8); border: 1px solid #ff8bd8; color: #fff;
  font: 800 15px "DM Sans","Hiragino Kaku Gothic ProN",sans-serif; white-space: nowrap;
  animation: jg-pulse 1s ease-in-out infinite alternate; pointer-events: none; }
@keyframes jg-pulse { to { box-shadow: 0 0 24px #ff8bd8; } }
@media (prefers-reduced-motion: reduce) {
  .jg-field.shake, .jg-ent.gold img, .jg-ent.rainbow img, .jg-ent.bat img, .jg-ent.dancing img,
  .jg-banner strong, .jg-tapstart { animation: none; }
}`;

  function ensureStyles() {
    if (document.getElementById('juku-ghost-css')) return;
    const s = document.createElement('style');
    s.id = 'juku-ghost-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function firstName() {
    const raw = (localStorage.getItem('booha_first_name') || '').trim();
    if (!raw) return null;
    const capped = raw.length > 12 ? raw.slice(0, 12) : raw;
    return capped.charAt(0).toUpperCase() + capped.slice(1).toLowerCase();
  }

  // The whole room agrees: seeded by week + venue.
  function modeFor(venue) {
    try {
      const J = window.JUKU;
      const weekKey = J.curriculumWeekKey(J.contentCw ? J.contentCw()
        : window.CALENDAR.getCurrentCurriculumWeek());
      const r = J.rng(`${weekKey}|ghost|${venue}`)();
      return MODE_IDS[Math.min(MODE_IDS.length - 1, Math.floor(r * MODE_IDS.length))];
    } catch (e) { return 'pop'; }
  }

  // ── State ────────────────────────────────────────────────────────────
  let G = null;   // the live game, or null

  // Keep the play area under the (raised) panel.
  function playTop() {
    const panel = document.querySelector('.juku-panel');
    const b = panel ? panel.getBoundingClientRect().bottom : vh() * 0.4;
    return Math.min(vh() * 0.72, Math.max(vh() * 0.25, b + 16));
  }

  function el(tag, cls, parent) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    (parent || G.field).appendChild(e);
    return e;
  }

  function imgEnt(src, size, cls, onTap) {
    const b = el('button', 'jg-ent' + (cls ? ' ' + cls : ''));
    b.type = 'button';
    b.setAttribute('aria-hidden', 'true');
    b.tabIndex = -1;
    b.style.width = b.style.height = size + 'px';
    const im = document.createElement('img');
    im.src = src; im.alt = ''; im.draggable = false;
    b.appendChild(im);
    if (onTap) b.addEventListener('pointerdown', e => { e.preventDefault(); onTap(e); });
    return b;
  }

  function place(node, x, y, extra) {
    node.style.transform = `translate(${x}px, ${y}px)${extra || ''}`;
    node.style.setProperty('--jg-at', `translate(${x}px, ${y}px)`);
  }

  // ── Juice ────────────────────────────────────────────────────────────
  function burst(cx, cy, colors, n, dist, stars) {
    n = REDUCED ? Math.min(6, n) : n;
    for (let i = 0; i < n; i++) {
      const sp = el('span', 'jg-spark' + (stars && i % 2 ? ' star' : ''));
      const d = rand(dist * 0.5, dist), s = rand(5, stars ? 14 : 10);
      const ang = (i / n) * 2 * Math.PI + rand(-0.3, 0.3);
      sp.style.width = sp.style.height = s + 'px';
      sp.style.background = pick(colors);
      sp.style.left = cx + 'px'; sp.style.top = cy + 'px';
      sp.style.setProperty('--jg-dx', Math.cos(ang) * d + 'px');
      sp.style.setProperty('--jg-dy', Math.sin(ang) * d + 'px');
      sp.style.setProperty('--jg-t', Math.round(rand(550, 900)) + 'ms');
      setTimeout(() => sp.remove(), 950);
    }
  }

  function floatText(x, y, text, cls) {
    const f = el('span', 'jg-float' + (cls ? ' ' + cls : ''));
    f.textContent = text;
    f.style.left = x + 'px'; f.style.top = y + 'px';
    setTimeout(() => f.remove(), 950);
  }

  function shake() {
    if (REDUCED || !G) return;
    G.field.classList.remove('shake');
    void G.field.offsetWidth;
    G.field.classList.add('shake');
  }

  function banner(big, small) {
    const b = el('div', 'jg-banner', document.body);
    // Centre the banner in the play area under the panel, so it never
    // lands on the lobby card's text.
    b.style.top = Math.round((playTop() + vh()) / 2) + 'px';
    b.innerHTML = '<strong></strong><span></span>';
    b.firstChild.textContent = big;
    b.lastChild.textContent = small || '';
    G.extras.push(b);
    setTimeout(() => b.remove(), 2000);
  }

  function fireworks() {
    const W = vw(), top = playTop(), H = vh();
    for (let k = 0; k < (REDUCED ? 1 : 4); k++) {
      setTimeout(() => {
        if (!G) return;
        burst(rand(W * 0.15, W * 0.85), rand(top, H * 0.85), RAINBOW.concat(GOLDS), 26, 120, true);
      }, k * 220);
    }
  }

  // ── HUD + scoring (shared) ───────────────────────────────────────────
  function hud() {
    const M = MODES[G.mode];
    G.hudEl.innerHTML = `<span>${M.en}</span><b>${G.score}</b>
      <span class="jg-round">R${G.level}</span><span class="jg-meter"><i style="width:${
      Math.min(100, G.progress / M.target * 100)}%"></i></span>`;
  }

  function setCombo(n) {
    G.combo = n;
    if (n >= 2) {
      G.comboEl.textContent = `×${n}`;
      G.comboEl.classList.add('on');
      G.comboEl.classList.remove('bump'); void G.comboEl.offsetWidth; G.comboEl.classList.add('bump');
    } else G.comboEl.classList.remove('on');
  }

  // A hit inside the combo window chains; milestones get a cheer.
  function chain(x, y) {
    const now = performance.now();
    const n = now - G.lastHit < 1600 ? G.combo + 1 : 1;
    G.lastHit = now;
    setCombo(n);
    if (n === 5 || n === 10 || n === 15 || n === 20 || (n > 20 && n % 10 === 0)) {
      floatText(x, y - 40, `${n} COMBO!`, 'big');
      SND.play('combo', n);
      shake();
    }
    return n;
  }

  function breakCombo() { setCombo(0); G.lastHit = 0; }

  function score(points) {
    G.score += points;
    G.progress += 1;
    hud();
    if (G.progress >= MODES[G.mode].target) roundClear();
  }

  function roundClear() {
    G.progress = 0;
    const done = G.level;
    G.level = Math.min(MAX_LEVEL + 3, G.level + 1);
    banner(`ROUND ${done} CLEAR!`, done >= MAX_LEVEL ? 'さいこう スピード！' : 'つぎは ちょっと はやいよ！');
    SND.play('clear');
    fireworks();
    shake();
    if (G.onClear) G.onClear();
    if (G.mode === 'dance' && G.stage) danceRestart(performance.now() + 1600);
    hud();
  }

  function crossing(dir, size, W, t, dur) {
    return dir === 1 ? -size + t / dur * (W + 2 * size) : W - t / dur * (W + 2 * size);
  }

  // ── POP PARTY ────────────────────────────────────────────────────────
  function popSpawn(now) {
    const max = Math.min(6, 3 + Math.floor((G.level - 1) / 2));
    if (now < G.spawnAt || G.ents.length >= max) return;
    G.spawnAt = now + rand(1400, 2600) / speedOf(G.level);
    const W = vw(), top = playTop(), H = vh();
    const gold = Math.random() < 0.09;
    const [img, hue] = gold ? GOLD : pick(GHOSTS);
    const size = gold ? 70 : rand(58, 90);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const y0 = rand(top, Math.max(top + 1, H - size - 50));
    const temper = gold ? 'dart' : pick(['float', 'dart', 'zigzag']);
    const sp = speedOf(G.level) * (gold ? 1.25 : 1);
    const dur = (temper === 'dart' ? rand(6000, 8000)
      : temper === 'zigzag' ? rand(9000, 12000) : rand(12000, 17000)) / sp;
    const amp = temper === 'zigzag' ? rand(50, 90) : rand(8, 22);
    const hz = temper === 'zigzag' ? rand(0.35, 0.55) : rand(0.15, 0.3);
    const e = { kind: 'ghost', born: now, size, hue, gold, dead: false, x: 0, y: y0 };
    e.fn = t => ({ x: crossing(dir, size, W, t, dur),
                   y: Math.min(H - size - 40, Math.max(top, y0 + Math.sin(t / 1000 * hz * 6.283) * amp)),
                   alive: t < dur });
    e.node = imgEnt(IMG + img, size, gold ? 'gold' : '', () => popHit(e));
    G.ents.push(e);
  }

  function popHit(e) {
    if (e.dead) return;
    e.dead = true;
    const cx = e.x + e.size / 2, cy = e.y + e.size / 2;
    const n = chain(cx, cy);
    if (e.gold) {
      SND.play('gold');
      burst(cx, cy, ['#ffd84a', '#fff3c0', '#ffffff'], 34, 150, true);
      floatText(cx, cy, '+5 GOLDEN!', 'big');
      shake();
      G.score += 4;
      score(1);
    } else {
      SND.play('pop', n);
      burst(cx, cy, [e.hue, e.hue].concat(GOLDS), 16, 75);
      floatText(cx, cy, n >= 2 ? `+1 ×${n}` : '+1');
      score(1);
    }
    kill(e);
  }

  // ── CANDY RUSH ───────────────────────────────────────────────────────
  function feedSpawn(now) {
    const W = vw(), top = playTop(), H = vh();
    const ghosts = G.ents.filter(e => e.kind === 'ghost' && !e.dead);
    if (ghosts.length < 3 && now >= G.spawnAt) {
      G.spawnAt = now + rand(1800, 3000);
      const [img, hue] = pick(GHOSTS);
      const size = rand(64, 84);
      const dir = Math.random() < 0.5 ? 1 : -1;
      const y0 = rand(top + 30, Math.max(top + 31, H - size - 60));
      const dur = rand(16000, 22000);
      const e = { kind: 'ghost', born: now, size, hue, eaten: 0, dead: false, x: 0, y: y0, dart: null };
      e.fn = t => ({ x: crossing(dir, size, W, t, dur),
                     y: y0 + Math.sin(t / 1000 * 0.25 * 6.283) * 16, alive: t < dur });
      e.node = imgEnt(IMG + img, size, '', () => {
        if (e.dart || e.dead) return;
        e.node.classList.add('wiggle');
        setTimeout(() => e.node && e.node.classList.remove('wiggle'), 420);
      });
      G.ents.push(e);
    }
    const candies = G.ents.filter(e => e.kind === 'candy' && !e.dead);
    if (candies.length < 2 + Math.floor(G.level / 3) && now >= G.snackAt) {
      G.snackAt = now + rand(2200, 3800) / speedOf(G.level);
      const x0 = rand(W * 0.1, W * 0.85);
      const rainbow = Math.random() < 0.1;
      const dur = rand(7000, 11000) / speedOf(G.level);
      const amp = rand(15, 45), hz = rand(0.1, 0.25);
      const c = { kind: 'candy', born: now, size: 46, rainbow, dead: false, claimed: false, x: x0, y: top };
      c.fn = t => ({ x: x0 + Math.sin(t / 1000 * hz * 6.283) * amp,
                     y: top - 40 + t / dur * (H - top + 80), alive: t < dur });
      c.node = imgEnt(CANDY_IMG, 46, rainbow ? 'rainbow' : '', () => feedTap(c));
      G.ents.push(c);
    }
  }

  function feedTap(c) {
    if (c.dead || c.claimed) return;
    if (c.rainbow) {
      c.claimed = true;
      SND.play('rainbow');
      burst(c.x + 23, c.y + 23, RAINBOW, 36, 160, true);
      floatText(c.x + 23, c.y, 'RAINBOW PARTY!', 'big');
      shake();
      G.ents.filter(e => e.kind === 'ghost' && !e.dead).forEach(g => {
        g.node.classList.add('dancing');
        setTimeout(() => g.node && g.node.classList.remove('dancing'), 2400);
      });
      kill(c);
      G.score += 2;
      score(1);
      return;
    }
    const eater = G.ents.filter(e => e.kind === 'ghost' && !e.dead && !e.dart)
      .sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
    if (!eater) { burst(c.x + 23, c.y + 23, GOLDS, 10, 50); kill(c); return; }
    c.claimed = true;
    eater.dart = { fromX: eater.x, fromY: eater.y, toX: c.x - eater.size * 0.2, toY: c.y - eater.size * 0.25,
                   start: performance.now(), candy: c };
  }

  function feedArrive(g) {
    const c = g.dart.candy;
    g.dart = null;
    kill(c);
    g.eaten++;
    g.node.classList.remove('gobble'); void g.node.offsetWidth; g.node.classList.add('gobble');
    SND.play('chomp');
    const n = chain(g.x + g.size / 2, g.y);
    floatText(g.x + g.size / 2, g.y, n >= 2 ? `もぐもぐ ×${n}` : 'もぐもぐ！', 'cool');
    score(1);
    if (g.eaten >= 3) {
      setTimeout(() => {
        if (!G || g.dead) return;
        SND.play('burp');
        floatText(g.x + g.size / 2, g.y - 10, 'げっぷ！ +2', 'big');
        burst(g.x + g.size / 2, g.y + g.size / 2, [g.hue, '#ffffff'], 18, 90);
        G.score += 2; hud();
        g.dead = true;
        g.node.classList.add('floatup');
        setTimeout(() => remove(g), 1150);
      }, 420);
    }
  }

  // ── BAT BOP ──────────────────────────────────────────────────────────
  function batsSpawn(now) {
    const W = vw(), top = playTop(), H = vh();
    const bats = G.ents.filter(e => e.kind === 'bat' && !e.dead).length;
    const friends = G.ents.filter(e => e.kind === 'ghost' && !e.dead).length;
    if (bats < Math.min(5, 2 + Math.floor(G.level / 2)) && now >= G.spawnAt) {
      G.spawnAt = now + rand(900, 2000) / speedOf(G.level);
      const size = rand(54, 74);
      const dir = Math.random() < 0.5 ? 1 : -1;
      const y0 = rand(top, Math.max(top + 1, H - size - 80));
      const dur = rand(4500, 7000) / speedOf(G.level);
      const arc = rand(40, 110) * (Math.random() < 0.5 ? 1 : -1);
      const b = { kind: 'bat', born: now, size, dead: false, x: 0, y: y0 };
      b.fn = t => {
        const p = t / dur;
        return { x: crossing(dir, size, W, t, dur),
                 y: Math.min(H - size - 30, Math.max(top - 10,
                    y0 + Math.sin(p * Math.PI) * arc + Math.sin(t / 140) * 6)),
                 alive: p < 1 };
      };
      b.node = imgEnt(BAT_IMG, size, 'bat', () => batHit(b));
      if (dir === -1) b.node.firstChild.style.transform = 'scaleX(-1)';
      G.ents.push(b);
    }
    if (friends < 2 && now >= G.snackAt) {
      G.snackAt = now + rand(3000, 6000);
      const [img, hue] = pick(GHOSTS);
      const size = rand(60, 80);
      const dir = Math.random() < 0.5 ? 1 : -1;
      const y0 = rand(top + 20, Math.max(top + 21, H - size - 60));
      const dur = rand(14000, 20000);
      const g = { kind: 'ghost', born: now, size, hue, dead: false, x: 0, y: y0 };
      g.fn = t => ({ x: crossing(dir, size, W, t, dur),
                     y: y0 + Math.sin(t / 1000 * 0.22 * 6.283) * 18, alive: t < dur });
      g.node = imgEnt(IMG + img, size, '', () => friendTapped(g));
      G.ents.push(g);
    }
  }

  function batHit(b) {
    if (b.dead) return;
    b.dead = true;
    const cx = b.x + b.size / 2, cy = b.y + b.size / 2;
    const n = chain(cx, cy);
    SND.play('squeak');
    SND.play('bop', n);
    burst(cx, cy, ['#fff3c0', '#bdf3ff', '#ffffff'], 14, 70, true);
    floatText(cx, cy, n >= 2 ? `BOP! ×${n}` : 'BOP!');
    b.node.classList.remove('bat');
    b.node.style.pointerEvents = 'none';
    b.node.classList.add('spinout');
    setTimeout(() => remove(b), 820);
    score(1);
    moonGlow();
  }

  function friendTapped(g) {
    if (g.dead || g.oops) return;
    g.oops = true;
    SND.play('boing');
    breakCombo();
    floatText(g.x + g.size / 2, g.y, 'おっと！ ともだち だよ', 'meh');
    g.node.classList.add('wiggle', 'blush');
    setTimeout(() => { if (g.node) g.node.classList.remove('wiggle', 'blush'); g.oops = false; }, 700);
  }

  function moonGlow() {
    if (!G.moon) return;
    const p = G.progress / MODES.bats.target;
    G.moon.style.opacity = String(0.5 + 0.5 * p);
    G.moon.style.filter = `drop-shadow(0 0 ${12 + 40 * p}px rgba(255,240,180,${(0.3 + 0.6 * p).toFixed(2)})) brightness(${(1 + 0.5 * p).toFixed(2)})`;
  }

  // ── BOOHA DANCE ──────────────────────────────────────────────────────
  // Rings fly in to Booha over two beats; tap anywhere on the stage when a
  // ring lands. ±95 ms PERFECT (2 points), ±185 ms GOOD (1). Generous on
  // purpose. The groove is scheduled ~150 ms ahead on the audio clock.
  const BASS = [110, 110, 146.8, 130.8, 110, 110, 164.8, 146.8];

  function danceSetup() {
    const st = el('button', 'jg-stage', document.body);
    st.type = 'button';
    st.setAttribute('aria-label', 'ビートに あわせて タップ');
    st.style.top = playTop() + 'px';
    G.extras.push(st);
    G.beams = [];
    ['#ff8bd8', '#6bc7ff', '#ffe66b'].forEach((c, i) => {
      const beam = el('span', 'jg-beam', st);
      beam.style.setProperty('--jg-c', c);
      beam.style.left = `${8 + i * 30}vw`;
      beam.style.transform = `rotate(${(i - 1) * 18}deg)`;
      G.beams.push(beam);
    });
    G.floor = el('span', 'jg-floor', st);
    G.booha = el('img', 'jg-booha', st);
    G.booha.src = BOOHA[0]; G.booha.alt = '';
    BOOHA.forEach(src => { const i = new Image(); i.src = src; });
    G.tapHint = el('span', 'jg-tapstart', st);
    G.tapHint.textContent = SND.running() ? 'ビートで タップ！ / Tap on the beat!'
                                          : 'タップで スタート！ / Tap to start!';
    G.stage = st;
    danceRestart(performance.now() + 900);
    st.addEventListener('pointerdown', e => { e.preventDefault(); danceTap(); });
  }

  function danceRestart(at) {
    G.bpm = Math.min(136, 96 + (G.level - 1) * 8);
    G.beatMs = 60000 / G.bpm;
    G.t0 = at;
    G.nextBeat = 0;
    (G.rings || []).forEach(r => r.node.remove());
    G.rings = [];
    G.nextRingBeat = 2;
    G.lastPoseBeat = -1;
  }

  function danceTarget(b) { return G.t0 + b * G.beatMs; }

  function danceFrame(now) {
    const every = G.level >= 4 ? 1 : 2;
    while (danceTarget(G.nextBeat) < now + 150) {
      const b = G.nextBeat, t = danceTarget(b);
      if (t >= now - 30) {
        SND.play(b % 2 === 0 ? 'kick' : 'snare', null, t);
        SND.play('hat', null, t);
        SND.play('hat', null, t + G.beatMs / 2);
        if (b % 2 === 0) SND.play('bass', BASS[(b / 2) % BASS.length], t);
      }
      G.nextBeat++;
    }
    while (danceTarget(G.nextRingBeat) < now + 2 * G.beatMs) {
      G.rings.push({ t: danceTarget(G.nextRingBeat), judged: false, node: el('span', 'jg-ring', G.stage) });
      G.nextRingBeat += every;
    }
    const bRect = G.booha.getBoundingClientRect(), sRect = G.stage.getBoundingClientRect();
    const cx = bRect.left + bRect.width / 2 - sRect.left;
    const cy = bRect.top + bRect.height / 2 - sRect.top;
    const base = Math.max(90, bRect.height * 0.9);
    G.rings.slice().forEach(r => {
      const left = r.t - now;
      if (!r.judged && left < -200) {
        r.judged = true;
        if (G.streak > 0) floatText(cx + sRect.left, cy + sRect.top - base / 2, 'おしい！', 'meh');
        G.streak = 0; breakCombo();
      }
      if (left < -260) { r.node.remove(); G.rings = G.rings.filter(x => x !== r); return; }
      const d = base * Math.max(0.2, 1 + Math.max(0, left) / (2 * G.beatMs) * 2.2);
      r.node.style.width = r.node.style.height = d + 'px';
      r.node.style.left = (cx - d / 2) + 'px';
      r.node.style.top = (cy - d / 2) + 'px';
      r.node.style.opacity = r.judged ? '0' : String(Math.min(1, 1.3 - left / (2 * G.beatMs)));
    });
    const beatNow = Math.floor((now - G.t0) / G.beatMs);
    if (beatNow !== G.lastPoseBeat && beatNow >= 0) {
      G.lastPoseBeat = beatNow;
      G.booha.src = BOOHA[1 + (beatNow % 3)];
      G.beams.forEach((bm, i) => { bm.style.opacity = (beatNow + i) % 3 === 0 ? '.34' : '.1'; });
      G.floor.style.opacity = beatNow % 2 ? '.6' : '1';
    }
  }

  function danceTap() {
    if (G.tapHint) { G.tapHint.remove(); G.tapHint = null; }
    const now = performance.now();
    const r = G.rings.filter(x => !x.judged)
      .sort((a, b) => Math.abs(a.t - now) - Math.abs(b.t - now))[0];
    if (!r || Math.abs(r.t - now) > 260) return;     // a stray tap between beats: ignored
    r.judged = true;
    const bRect = G.booha.getBoundingClientRect();
    const x = bRect.left + bRect.width / 2, y = bRect.top;
    const dt = Math.abs(r.t - now);
    if (dt <= 185) {
      const perfect = dt <= 95;
      G.streak++;
      const n = chain(x, y);
      SND.play(perfect ? 'perfect' : 'good');
      floatText(x, y, perfect ? `PERFECT!${n >= 2 ? ' ×' + n : ''}` : 'GOOD!', perfect ? 'big' : 'cool');
      burst(x, y + bRect.height / 2, perfect ? RAINBOW : GOLDS, perfect ? 20 : 10, perfect ? 120 : 70, perfect);
      G.booha.classList.remove('jump'); void G.booha.offsetWidth; G.booha.classList.add('jump');
      setTimeout(() => G && G.booha && G.booha.classList.remove('jump'), 120);
      if (perfect) G.score += 1;
      score(1);
    } else {
      SND.play('miss');
      floatText(x, y, r.t > now ? 'はやい！' : 'おそい！', 'meh');
      G.streak = 0; breakCombo();
    }
  }

  // ── Loop ─────────────────────────────────────────────────────────────
  const ease = p => p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;

  function kill(e) {
    e.dead = true;
    if (e.node) e.node.style.pointerEvents = 'none';
    remove(e);
  }

  function remove(e) {
    if (e.node && e.node.isConnected) e.node.remove();
    if (G) G.ents = G.ents.filter(x => x !== e);
  }

  function frame(now) {
    if (!G) return;
    if (!G.anchor.isConnected) { stop(); return; }
    if (now >= G.startAt) {
      if (G.mode === 'pop') popSpawn(now);
      else if (G.mode === 'feed') feedSpawn(now);
      else if (G.mode === 'bats') batsSpawn(now);
      else if (G.mode === 'dance' && G.stage) danceFrame(now);
    }
    G.ents.slice().forEach(e => {
      if (e.dart) {
        const p = (now - e.dart.start) / 420;
        if (p >= 1) {
          e.x = e.dart.toX; e.y = e.dart.toY;
          place(e.node, e.x, e.y, ` scale(${1 + 0.15 * e.eaten})`);
          feedArrive(e);
          return;
        }
        const k = ease(p);
        e.x = e.dart.fromX + (e.dart.toX - e.dart.fromX) * k;
        e.y = e.dart.fromY + (e.dart.toY - e.dart.fromY) * k;
        place(e.node, e.x, e.y, ` scale(${1 + 0.15 * e.eaten})`);
        return;
      }
      if (e.dead || e.claimed) return;
      const s = e.fn(now - e.born);
      if (!s.alive) { remove(e); return; }
      e.x = s.x; e.y = s.y;
      const grow = e.eaten ? 1 + 0.15 * e.eaten : 1;
      const breathe = REDUCED ? 1 : 1 + 0.04 * Math.sin(now / 700 + e.born);
      place(e.node, s.x, s.y, ` scale(${(grow * breathe).toFixed(3)})`);
    });
    G.raf = requestAnimationFrame(frame);
  }

  function stop() {
    if (!G) return;
    if (G.raf) cancelAnimationFrame(G.raf);
    G.extras.forEach(x => { if (x && x.remove) x.remove(); });
    if (G.field && G.field.isConnected) G.field.remove();
    if (G.plaque && G.plaque.isConnected) G.plaque.remove();
    document.body.classList.remove('juku-game-on');
    G = null;
  }

  // ── Public API ───────────────────────────────────────────────────────
  // opts: { name: bool, venue: string, mode?: 'pop'|'feed'|'bats'|'dance' }
  function mount(container, opts) {
    unmount();
    if (!container) return;
    ensureStyles();
    opts = opts || {};
    const mode = MODES[opts.mode] ? opts.mode : modeFor(opts.venue || 'wait');
    document.body.classList.add('juku-game-on');
    G = { anchor: container, mode, ents: [], extras: [], beams: [], rings: [],
          score: 0, progress: 0, level: 1, combo: 0, lastHit: 0, streak: 0,
          spawnAt: 0, snackAt: 0, startAt: performance.now() + 1400, raf: null };

    if (opts.name) {
      const name = firstName();
      G.plaque = document.createElement('p');
      G.plaque.className = 'jg-plaque';
      G.plaque.textContent = name ? `${name}さん、じゅんび OK！` : 'じゅんび OK！';
      container.appendChild(G.plaque);
    }

    G.field = document.createElement('div');
    G.field.className = 'jg-field';
    document.body.appendChild(G.field);
    const tree = el('img', 'jg-tree');
    tree.src = TREE_IMG; tree.alt = '';
    tree.addEventListener('error', () => tree.remove());
    if (mode === 'bats') {
      G.moon = el('img', 'jg-moon');
      G.moon.src = MOON_IMG; G.moon.alt = '';
      G.moon.addEventListener('error', () => G && G.moon && G.moon.remove());
      G.onClear = () => { if (G.moon) { G.moon.style.filter = ''; G.moon.style.opacity = '.5'; } };
    }
    G.hudEl = el('div', 'jg-hud', document.body);
    G.comboEl = el('div', 'jg-combo', document.body);
    G.extras.push(G.hudEl, G.comboEl);
    hud();

    // Let the raised panel settle before measuring the play area.
    const g = G;
    requestAnimationFrame(() => {
      if (G !== g) return;
      banner(MODES[mode].en + '!', MODES[mode].jp);
      SND.play('intro');
      if (mode === 'dance') danceSetup();
      G.raf = requestAnimationFrame(frame);
    });
  }

  function unmount() { stop(); }

  window.JUKU_GHOSTS = {
    mount, unmount, modeFor,
    modes: MODE_IDS.map(id => ({ id, jp: MODES[id].jp, en: MODES[id].en })),
    sounds: SND.names,
    get active() {
      if (!G) return null;
      const next = (G.rings || []).filter(r => !r.judged).map(r => r.t).sort((x, y) => x - y)[0];
      return { mode: G.mode, score: G.score, level: G.level, nextBeatAt: next == null ? null : next };
    }
  };
})();
