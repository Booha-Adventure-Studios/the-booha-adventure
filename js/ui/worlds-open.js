/*
 * "The worlds are open!"  (game.html and the three games menus)
 *
 * A star in all nine games opens the worlds (js/core/week-rules.js). When the
 * game that did it is finished, and its score card has had its moment, the
 * worlds light up one by one. Told once a week: weekly.worldsOpen.told in the
 * save, which the Sunday reset forgets with the stars. A student who leaves the
 * score card before it starts is told on the games menu.
 *
 *   BoohaWorldsOpen.show()   opens it by hand (for testing)
 */
(function (root) {
  'use strict';

  const BASE = '/the-booha-adventure/';
  const ART = `${BASE}assets/img/profile/logo-`;
  const WORLDS = [
    { id: 'utsuroba', name: 'Utsuroba', jp: 'うつろば', c: '#ffb648' },
    { id: 'muenba', name: 'Muenba', jp: 'ムエンバ', c: '#5dffa4' },
    { id: 'grimmerglen', name: 'Grimmerglen', jp: 'グリマーグレン', c: '#ff8fc4' },
    { id: 'millersburg', name: 'Millersburg', jp: 'ミラーズバーグ', c: '#ff8a3c' },
  ];
  const FIRST = 1.0, GAP = 0.62;   // seconds: the first light, then one after another

  const CSS = `
    @font-face{font-family:'Worlds Title';font-display:swap;src:url('${BASE}assets/fonts/lilita-one-400.woff2') format('woff2');}
    #worlds-open{position:fixed;inset:0;z-index:1600;overflow-y:auto;display:grid;opacity:0;transition:opacity .35s;color:#fff3d6;text-align:center;
      font-family:'Nunito','Zen Maru Gothic','Hiragino Maru Gothic ProN','Noto Sans JP',sans-serif;background:radial-gradient(circle at 50% 38%,#2b2150,#0c0a1e 68%,#05040d);user-select:none;-webkit-user-select:none;}
    #worlds-open.is-open{opacity:1;}
    .wo-in{margin:auto;width:min(94vw,880px);padding:max(14px,env(safe-area-inset-top)) 0 max(14px,env(safe-area-inset-bottom));}
    .wo-title{margin:0;font:400 clamp(32px,min(9vw,10vh),68px)/1.05 'Worlds Title','Hiragino Maru Gothic ProN',sans-serif;color:#ffe39a;text-shadow:0 3px 0 #7a4a12,0 0 30px rgba(255,196,90,.75);}
    .wo-title b{display:inline-block;white-space:nowrap;font-weight:400;}
    .wo-title span{display:inline-block;animation:woLetter .5s cubic-bezier(.2,1.6,.4,1) both;animation-delay:calc(var(--i)*26ms + .15s);}
    @keyframes woLetter{from{opacity:0;transform:translateY(-.8em) scale(1.8);}to{opacity:1;transform:none;}}
    .wo-jp{margin:4px 0 0;font-size:clamp(17px,3.2vh,24px);font-weight:800;}
    .wo-row{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:14px;margin:clamp(12px,3.4vh,30px) 0 0;}
    .wo-door{position:relative;}
    .wo-ring{position:relative;display:block;width:min(100%,24vh,170px);aspect-ratio:1;margin:0 auto 8px;border-radius:50%;background:#15122a;box-shadow:inset 0 0 0 3px #35305a;}
    .wo-ring img{position:absolute;inset:7%;width:86%;height:86%;object-fit:contain;filter:brightness(.16) saturate(0);}
    .wo-door b{display:block;font:400 clamp(17px,2.9vh,24px)/1.1 'Worlds Title',sans-serif;opacity:.25;}
    .wo-door small{display:block;margin-top:2px;font-size:clamp(12px,2vh,15px);font-weight:700;opacity:.25;}
    .wo-door.is-lit .wo-ring{box-shadow:inset 0 0 0 4px var(--c),0 0 34px var(--c);animation:woPop .6s cubic-bezier(.2,1.7,.4,1);}
    .wo-door.is-lit .wo-ring::after{content:'';position:absolute;inset:0;border-radius:50%;border:4px solid var(--c);animation:woRing .9s ease-out both;}
    .wo-door.is-lit .wo-ring img{filter:none;transition:filter .3s;}
    .wo-door.is-lit b{opacity:1;color:var(--c);}
    .wo-door.is-lit small{opacity:1;}
    @keyframes woPop{0%{transform:scale(.8);}45%{transform:scale(1.2);}100%{transform:none;}}
    @keyframes woRing{from{opacity:1;transform:none;}to{opacity:0;transform:scale(1.9);}}
    .wo-end{display:flex;align-items:center;justify-content:center;gap:clamp(12px,3vw,28px);margin-top:clamp(10px,3vh,28px);text-align:left;}
    .wo-guide{flex:none;width:clamp(84px,19vh,150px);height:clamp(84px,19vh,150px);object-fit:contain;filter:drop-shadow(0 6px 12px rgba(0,0,0,.6));animation:woDance 1.1s ease-in-out infinite;}
    @keyframes woDance{0%,100%{transform:rotate(-6deg);}50%{transform:rotate(6deg) translateY(-7%);}}
    .wo-says{margin:0;font-size:clamp(17px,3vh,22px);font-weight:800;line-height:1.35;}
    .wo-says small{display:block;margin-top:2px;font-size:clamp(13px,2.3vh,16px);font-weight:700;color:#cfc6ee;word-break:keep-all;overflow-wrap:anywhere;}
    .wo-go{display:flex;flex-wrap:wrap;gap:12px;margin-top:12px;}
    .wo-go button{min-height:54px;padding:8px 24px;border:0;border-radius:28px;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;font:900 17px/1.2 inherit;font-family:inherit;transition:transform .12s;}
    .wo-go small{display:block;margin-top:1px;font-size:12px;font-weight:800;}
    .wo-go button:active{transform:translateY(3px);}
    .wo-go button:focus-visible{outline:3px solid #fff;outline-offset:3px;}
    .wo-yes{background:linear-gradient(#ffe9a8,#ffc24a);color:#2b1a05;box-shadow:0 5px 0 #8a5a12,0 0 26px -4px #ffc24a;}
    .wo-no{background:rgba(255,255,255,.12);color:#fff3d6;box-shadow:inset 0 0 0 2px rgba(255,255,255,.4);}
    .wo-end{opacity:0;visibility:hidden;}
    .is-done .wo-end{opacity:1;visibility:visible;transition:opacity .35s;}
    @media (max-width:600px) and (orientation:portrait){.wo-row{grid-template-columns:1fr 1fr;row-gap:10px;margin-top:12px;}.wo-row[data-n="3"] .wo-door:last-child{grid-column:1/-1;}
      .wo-ring{width:min(32vw,14.5vh);margin-bottom:5px;}.wo-end{flex-direction:column;gap:6px;margin-top:10px;text-align:center;}.wo-go{justify-content:center;}.wo-guide{width:min(84px,11vh);height:min(84px,11vh);}}
    @media (prefers-reduced-motion:reduce){#worlds-open,#worlds-open *{animation:none!important;transition:none!important;}}
    html[data-motion="reduced"] #worlds-open *{animation:none!important;transition:none!important;}`;

  const doc = root.document;
  const store = () => root.BoohaAdventure && root.BoohaAdventure.save;
  const calm = () => { try { return !!root.BoohaMotion.reduced(); } catch (_) { return false; } };
  let el = null, timers = [], waiting = 0, before = null;

  function due() {
    try {
      const save = store().load();
      return root.BoohaWeekRules.worldsOpen(save) && !(save.weekly.worldsOpen && save.weekly.worldsOpen.told);
    } catch (_) { return false; }
  }

  // Millersburg also needs a word bank for this month (js/millersburg-questions.js),
  // read only now, when it is needed. Without an answer, she is left out: a door
  // that lights up here must really be open.
  function openWorlds() {
    const three = WORLDS.filter(w => w.id !== 'millersburg');
    const ask = () => {
      try { return root.BoohaMillersburgQuestions.isMonthReady(root.CALENDAR.getCurrentCurriculumWeek().monthSlug) ? WORLDS : three; }
      catch (_) { return three; }
    };
    if (root.BoohaMillersburgQuestions) return Promise.resolve(ask());
    return new Promise(done => {
      const s = doc.createElement('script');
      s.src = `${BASE}js/millersburg-questions.js`;
      s.onload = () => done(ask());
      s.onerror = () => done(three);
      doc.head.appendChild(s);
      root.setTimeout(() => done(three), 4000);
    });
  }

  /* ── Sound: one bell climbing for each door, then a warm chord ── */
  function ring(count) {
    const S = root.BoohaSFX;
    if (!S || calm()) return;
    const play = c => {
      const out = c.createGain(), t0 = c.currentTime + 0.05;
      out.gain.value = 0.5; out.connect(c.destination);
      const note = (n, at, len, loud, type) => {
        const o = c.createOscillator(), g = c.createGain(), t = t0 + at;
        o.type = type || 'sine'; o.frequency.value = 440 * Math.pow(2, (n - 69) / 12);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.03);
      };
      for (let i = 0; i < count; i++) {
        const n = [67, 71, 74, 79][i], at = FIRST + i * GAP;
        note(n - 24, at, 0.5, 0.3); note(n, at, 1.1, 0.3, 'triangle'); note(n + 12, at + 0.05, 0.9, 0.16); note(n + 24, at + 0.1, 0.6, 0.07);
      }
      const end = FIRST + count * GAP + 0.1;
      [55, 67, 71, 74, 79].forEach((n, i) => note(n, end + i * 0.045, 2, 0.2, 'triangle'));
      [91, 95, 98, 103].forEach((n, i) => note(n, end + 0.3 + i * 0.08, 0.7, 0.07));
      return out;
    };
    try {
      if (S.filesOnly && S.filesOnly()) {
        const take = S.recorder(7); play(take.context);
        take.file().then(url => {
          const free = () => root.URL.revokeObjectURL(url);
          if (!el) { free(); return; }
          const file = S.playFile(url, { onEnd: free, onFail: free });
          hush = () => file.stop();
        }).catch(() => {});
        return;
      }
      const c = S.context();
      if (!c || c.state !== 'running') return;
      const out = play(c);
      hush = () => { out.gain.setTargetAtTime(0.0001, c.currentTime, 0.04); root.setTimeout(() => out.disconnect(), 300); };
    } catch (_) {}
  }
  let hush = () => {};

  function finish() {
    if (!el || el.classList.contains('is-done')) return;
    timers.forEach(root.clearTimeout); timers = [];
    el.querySelectorAll('.wo-door').forEach(d => d.classList.add('is-lit'));
    el.classList.add('is-done');
    el.querySelector('.wo-yes').focus({ preventScroll: true });
  }

  function close() {
    if (!el) return;
    timers.forEach(root.clearTimeout); timers = [];
    hush(); hush = () => {};
    root.removeEventListener('keydown', keys, true);
    const card = doc.querySelector('.bsc-overlay');
    if (card) card.inert = false;
    el.remove(); el = null;
    if (before && before.focus) before.focus({ preventScroll: true });
  }

  function toMaze() {
    const week = (root.GAME_CONFIG && root.GAME_CONFIG.weekParam) || new URLSearchParams(root.location.search).get('week') || '';
    try {
      root.sessionStorage.setItem('booha_return_to_checkpoint', '1');
      root.sessionStorage.setItem('booha_return_week', week);
    } catch (_) {}
    root.location.assign(`${BASE}maze.html?week=${encodeURIComponent(week)}`);
  }

  // The games and the score card listen for keys too: while this is open, none reach them.
  function keys(e) {
    e.stopImmediatePropagation();
    if (!el.classList.contains('is-done')) { e.preventDefault(); if (!e.repeat) finish(); return; }
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key === 'Tab') {
      e.preventDefault();
      const [yes, no] = el.querySelectorAll('.wo-go button');
      (doc.activeElement === yes ? no : yes).focus();
    }
  }

  function open(worlds) {
    if (el) return;
    if (!doc.getElementById('worlds-open-css')) {
      const style = doc.createElement('style'); style.id = 'worlds-open-css'; style.textContent = CSS; doc.head.appendChild(style);
    }
    let i = 0;
    const title = 'The worlds are open!';
    el = doc.createElement('div');
    el.id = 'worlds-open'; el.tabIndex = -1;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', title);
    el.innerHTML = `<div class="wo-in">
      <h2 class="wo-title" aria-hidden="true">${title.split(' ').map(w => `<b>${[...w].map(c => `<span style="--i:${i++}">${c}</span>`).join('')}</b>`).join(' ')}</h2>
      <p class="wo-jp" lang="ja">せかいが ひらいたよ！</p>
      <div class="wo-row" data-n="${worlds.length}" style="--n:${worlds.length}">${worlds.map(w => `<div class="wo-door" style="--c:${w.c}"><span class="wo-ring"><img src="${ART}${w.id}.webp" alt=""></span><b>${w.name}</b><small lang="ja">${w.jp}</small></div>`).join('')}</div>
      <div class="wo-end"><img class="wo-guide" alt=""><div>
        <p class="wo-says">You got a star in all nine games!<small lang="ja">9つの ゲーム ぜんぶで、ほしを とったね！</small></p>
        <div class="wo-go"><button type="button" class="wo-yes">Go to the Maze<small lang="ja">めいろへ</small></button><button type="button" class="wo-no">Not yet<small lang="ja">まだ いい</small></button></div>
      </div></div></div>`;
    const guide = el.querySelector('.wo-guide');
    if (root.BoohaGuide) root.BoohaGuide.show(guide, 'cheer'); else guide.src = `${BASE}assets/img/booha_ghost_dance_arms_up.webp`;
    el.querySelector('.wo-yes').addEventListener('click', toMaze);
    el.querySelector('.wo-no').addEventListener('click', close);
    el.addEventListener('pointerdown', e => { if (!el.classList.contains('is-done')) { e.preventDefault(); finish(); } });
    before = doc.activeElement;
    const card = doc.querySelector('.bsc-overlay');
    if (card) card.inert = true;
    doc.body.appendChild(el);
    root.addEventListener('keydown', keys, true);
    void el.offsetWidth;
    el.classList.add('is-open');
    el.focus({ preventScroll: true });
    if (calm()) { finish(); return; }
    const doors = [...el.querySelectorAll('.wo-door')];
    doors.forEach((d, n) => timers.push(root.setTimeout(() => {
      d.classList.add('is-lit');
      try { root.GAME_UTILS.confetti(d.querySelector('.wo-ring'), 16); } catch (_) {}
    }, (FIRST + n * GAP) * 1000)));
    timers.push(root.setTimeout(finish, (FIRST + doors.length * GAP + 0.15) * 1000));
    ring(doors.length);
  }

  function tell(worlds) {
    if (el || !due()) return;
    open(worlds);
    try { store().patchDeep('weekly', 'worldsOpen', { told: true }); } catch (_) {}
  }

  // After the score card's own reveal and the guide's dance. If the card is gone,
  // the student has moved on: nothing is marked, and the menu tells them.
  function look() {
    if (waiting || el || !due()) return;
    const ready = openWorlds();
    waiting = root.setInterval(() => {
      const card = doc.querySelector('.bsc-card');
      if (card && card.classList.contains('bsc-staged')) return;
      root.clearInterval(waiting); waiting = 0;
      if (!card) return;
      root.setTimeout(() => ready.then(worlds => {
        if (card.isConnected) tell(worlds);
      }), 1100);
    }, 100);
  }

  // The score is in the save when this is sent; the card opens a moment before it.
  doc.addEventListener('booha:scoreSubmitted', look);

  function onMenu() {
    if (doc.body && doc.body.classList.contains('bmenu') && due()) root.setTimeout(() => openWorlds().then(tell), 700);
  }
  if (root.BOOHA_READY) onMenu(); else doc.addEventListener('booha:ready', onMenu, { once: true });
  // Back to a menu the browser kept: booha:ready is not sent again.
  root.addEventListener('pageshow', e => { if (e.persisted) onMenu(); });

  root.BoohaWorldsOpen = Object.freeze({ show: () => openWorlds().then(open), close });
})(window);
