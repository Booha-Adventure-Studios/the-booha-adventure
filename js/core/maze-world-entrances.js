/* ============================================================
   Maze world entrances
   js/core/maze-world-entrances.js

   Buildings and trees on the maze that lead into a world. Each entrance
   owns its spot, art, tap target, gate, destination and door popup.
   maze.html keeps the ghost travel, the fade and the return spot, and
   asks this file what to draw, what was tapped and whether the way is open.

   Millersburg (the courthouse at 793,292, between the Week 19 and Week 22
   checkpoints) is open when all are true:
   - this month has a Millersburg question bank (js/millersburg-questions.js)
   - today's Daily Check is done (a "Skip today" does not count)
   - nine maze games are done this week in one curriculum
   The weekly part closes again at the weekly reset; the daily part closes
   at midnight. A run already inside Millersburg is not interrupted.

   Arriving at the courthouse opens its door popup: a locked door with the
   steps still to do, or an open door with ENTER.

   Released (Dec 2026): MILLERSBURG_RELEASED is true, so the door opens for
   students who meet every step. Set it to false to hold it again: students
   then see the courthouse and a "coming soon" door but cannot enter, even
   with every step done. To test either way, in the browser console (this
   tab only, cleared when the tab closes):
     BoohaMazeEntrances.devUnlock()   open Millersburg, skipping every step
     BoohaMazeEntrances.devLock()     back to the student view

   To add an entrance: add an entry to ENTRANCES. If it reuses a spot in
   maze.html's RETIRED_TREE_SPOTS, remove that spot there.
   ============================================================ */
(function () {
  'use strict';

  const GATE_CACHE_MS = 1000;
  const MILLERSBURG_RELEASED = true;
  const DEV_KEY = 'booha_dev_millersburg';

  function devUnlocked() {
    if (window.__devMillersburg === true || window.__devWorldsSwitch === true) return true;
    try { return window.sessionStorage.getItem(DEV_KEY) === '1'; } catch (_) { return false; }
  }
  const GAMES_NEEDED = 9;
  const CURRICULA = ['pb', 'br', 'bc'];

  function weeklyGamesDone() {
    const scores = window.BoohaAdventure && window.BoohaAdventure.scores;
    if (!scores || typeof scores.weeklyCompletedFor !== 'function') return 0;
    let best = 0;
    CURRICULA.forEach(c => {
      try { best = Math.max(best, Number(scores.weeklyCompletedFor(c)) || 0); } catch (_) {}
    });
    return Math.min(GAMES_NEEDED, best);
  }

  function monthReady() {
    const questions = window.BoohaMillersburgQuestions;
    const cal = window.CALENDAR;
    if (!questions || !cal || typeof cal.getCurrentCurriculumWeek !== 'function') return false;
    try { return questions.isMonthReady(cal.getCurrentCurriculumWeek().monthSlug); }
    catch (_) { return false; }
  }

  function millersburgGate() {
    const dc = window.BoohaDailyCheck;
    const unlock = window.BoohaUnlockSystem;
    const dailyDone = !!(dc && typeof dc.isDoneToday === 'function' && dc.isDoneToday());
    const weeklyDone = !!(unlock && typeof unlock.isWeeklyWorldGateOpen === 'function' &&
      unlock.isWeeklyWorldGateOpen());
    const ready = monthReady();
    const dev = devUnlocked();
    return {
      open: dev || (MILLERSBURG_RELEASED && ready && dailyDone && weeklyDone),
      released: MILLERSBURG_RELEASED,
      dev,
      monthReady: ready,
      dailyDone,
      weeklyDone,
      gamesDone: weeklyDone ? GAMES_NEEDED : weeklyGamesDone()
    };
  }

  const ENTRANCES = [
    {
      id: 'millersburg',
      ix: 793,
      iy: 292,
      iw: 84,
      hitR: 48,
      dormantSrc: 'assets/img/millersburg-encounters/portal-dormant.webp',
      openSrc: 'assets/img/millersburg-encounters/portal-open.webp',
      lurkerSrc: 'assets/img/millersburg-encounters/wanderer-town.webp',
      href: 'millersburg.html?from=maze',
      gate: millersburgGate,
      door: {
        title: 'MILLERSBURG',
        lockedEn: 'The door is locked.',
        lockedJp: 'この扉は、今日のデイリーチェックと今週の9ゲームが終わると開きます。',
        notThisMonthEn: 'The town is asleep this month.',
        notThisMonthJp: '今月のミラーズバーグはまだ準備中です。',
        soonEn: 'Coming soon.',
        soonJp: 'ミラーズバーグはもうすぐ開きます。お楽しみに。',
        openEn: 'The door is open!',
        openJp: 'ここから先は英語だけの町。かかしに気をつけて。',
        dailyLabel: '今日のデイリーチェック',
        gamesLabel: '今週の9ゲーム',
        enter: 'ENTER',
        later: 'あとで',
        ok: 'OK'
      }
    }
  ];

  let makeImage = null;
  let ensureImage = null;
  const images = new Map();
  const gateCache = new Map();
  let popup = null;
  let onEnterFn = null;

  function init(options) {
    makeImage = options && options.makeImage;
    ensureImage = options && options.ensureImage;
  }

  function imageFor(src) {
    if (!makeImage) return null;
    let img = images.get(src);
    if (!img) {
      img = makeImage(src);
      images.set(src, img);
    }
    return img;
  }

  function requestVisuals() {
    if (!ensureImage) return;
    ENTRANCES.forEach(entrance => {
      [entrance.dormantSrc, entrance.openSrc].forEach(src => {
        const img = imageFor(src);
        if (img) ensureImage(img);
      });
    });
  }

  function gateState(entrance, force) {
    const now = Date.now();
    const cached = gateCache.get(entrance.id);
    if (!force && cached && now - cached.at < GATE_CACHE_MS) return cached.state;
    let state;
    try { state = entrance.gate(); }
    catch (_) { state = { open: false }; }
    gateCache.set(entrance.id, { at: now, state });
    return state;
  }

  function isOpen(entrance, force) {
    return !!gateState(entrance, force).open;
  }

  function hitAt(ix, iy) {
    let best = null;
    let bestD = Infinity;
    ENTRANCES.forEach(entrance => {
      const d = Math.hypot(ix - entrance.ix, iy - entrance.iy);
      if (d < entrance.hitR && d < bestD) { best = entrance; bestD = d; }
    });
    return best;
  }

  function ready(img) {
    return !!(img && img.complete && img.naturalWidth > 0);
  }

  // imgToCSS maps maze image space to canvas CSS pixels; scale is the
  // maze cover scale, so entrances grow and shrink with the maze.
  function draw(ctx, now, imgToCSS, scale) {
    const sec = now / 1000;
    ENTRANCES.forEach(entrance => {
      const open = isOpen(entrance);
      const img = imageFor(open ? entrance.openSrc : entrance.dormantSrc);
      if (!ready(img)) return;
      const { x: cx, y: cy } = imgToCSS(entrance.ix, entrance.iy);
      const w = entrance.iw * scale;
      const h = w / (img.naturalWidth / img.naturalHeight);
      ctx.save();
      ctx.globalAlpha = 0.16;
      const shadow = ctx.createRadialGradient(cx, cy + h * 0.44, 0, cx, cy + h * 0.44, w * 0.8);
      shadow.addColorStop(0, 'rgba(0,0,0,.6)');
      shadow.addColorStop(1, 'transparent');
      ctx.fillStyle = shadow;
      ctx.beginPath();
      ctx.ellipse(cx, cy + h * 0.46, w * 0.62, h * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      if (open) {
        const pulse = 0.5 + 0.5 * Math.sin(sec * 1.1);
        ctx.globalAlpha = 0.14 + pulse * 0.12;
        const glow = ctx.createRadialGradient(cx, cy + h * 0.25, 0, cx, cy + h * 0.25, w * 0.9);
        glow.addColorStop(0, '#ffd27a');
        glow.addColorStop(0.5, '#e8902e');
        glow.addColorStop(1, 'transparent');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, cy + h * 0.25, w * 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      } else {
        ctx.globalAlpha = 0.9;
      }
      ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
      ctx.restore();
    });
  }

  /* ── Door popup ──────────────────────────────────────────────────────────
     A small night scene: the courthouse under a stormy sky, fog, falling
     leaves and a scarecrow that slides in to watch. Styles in theme/maze.css
     (.mz-door). Animations use transform and opacity only, and stop for
     prefers-reduced-motion. */
  function el(tag, cls, parent) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (parent) parent.appendChild(node);
    return node;
  }

  function buildPopup() {
    const root = el('div', 'mz-door');
    root.id = 'mzDoor';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'mzDoorTitle');
    const card = el('div', 'mz-door-card', root);

    const scene = el('div', 'mz-door-scene', card);
    el('div', 'mz-door-sky', scene);
    el('div', 'mz-door-moon', scene);
    el('div', 'mz-door-flash', scene);
    const house = el('img', 'mz-door-house', scene);
    house.alt = '';
    house.decoding = 'async';
    el('div', 'mz-door-light', scene);
    const lurker = el('img', 'mz-door-lurker', scene);
    lurker.alt = '';
    lurker.decoding = 'async';
    el('div', 'mz-door-fog mz-door-fog-a', scene);
    el('div', 'mz-door-fog mz-door-fog-b', scene);
    const leaves = el('div', 'mz-door-leaves', scene);
    for (let i = 0; i < 8; i++) el('i', '', leaves);

    const body = el('div', 'mz-door-body', card);
    const title = el('div', 'mz-door-title', body);
    title.id = 'mzDoorTitle';
    el('div', 'mz-door-en', body);
    el('div', 'mz-door-jp', body);
    el('ul', 'mz-door-steps', body);
    const actions = el('div', 'mz-door-actions', body);
    const primary = el('button', 'mz-door-btn mz-door-primary', actions);
    primary.type = 'button';
    const secondary = el('button', 'mz-door-btn mz-door-secondary', actions);
    secondary.type = 'button';

    root.addEventListener('click', e => { if (e.target === root) closeMessage(); });
    secondary.addEventListener('click', closeMessage);
    primary.addEventListener('click', () => {
      if (!root.classList.contains('is-open')) { closeMessage(); return; }
      const go = onEnterFn;
      closeMessage();
      if (go) go();
    });
    document.body.appendChild(root);
    return root;
  }

  function stepRow(list, label, done, detail, pips) {
    const li = el('li', done ? 'is-done' : 'is-todo', list);
    const text = el('span', 'mz-door-step-label', li);
    text.textContent = label;
    if (pips) {
      const row = el('span', 'mz-door-pips', li);
      for (let i = 0; i < pips.total; i++) {
        const pip = el('i', i < pips.done ? 'on' : '', row);
        pip.style.animationDelay = `${0.35 + i * 0.06}s`;
      }
    }
    const mark = el('span', 'mz-door-stamp', li);
    mark.textContent = detail;
    return li;
  }

  // Opens the door popup for an entrance. onEnter runs when ENTER is tapped
  // on an open door (after the gate is checked once more).
  function showDoor(entrance, onEnter) {
    if (!popup) popup = buildPopup();
    const state = gateState(entrance, true);
    const copy = entrance.door;
    const open = !!state.open;
    const soon = !open && state.released === false;
    const asleep = !open && (soon || state.monthReady === false);
    onEnterFn = open ? () => { if (isOpen(entrance, true) && onEnter) onEnter(); } : null;

    popup.classList.remove('show', 'is-open', 'is-locked');
    popup.classList.add(open ? 'is-open' : 'is-locked');
    popup.querySelector('.mz-door-house').src = open ? entrance.openSrc : entrance.dormantSrc;
    popup.querySelector('.mz-door-lurker').src = entrance.lurkerSrc;
    popup.querySelector('.mz-door-title').textContent = copy.title;
    popup.querySelector('.mz-door-en').textContent =
      open ? copy.openEn : soon ? copy.soonEn : asleep ? copy.notThisMonthEn : copy.lockedEn;
    popup.querySelector('.mz-door-jp').textContent =
      open ? copy.openJp : soon ? copy.soonJp : asleep ? copy.notThisMonthJp : copy.lockedJp;

    const steps = popup.querySelector('.mz-door-steps');
    steps.textContent = '';
    if (!open && !asleep) {
      stepRow(steps, copy.dailyLabel, state.dailyDone, state.dailyDone ? '済' : 'まだ');
      const games = Math.max(0, Math.min(GAMES_NEEDED, Number(state.gamesDone) || 0));
      stepRow(steps, copy.gamesLabel, state.weeklyDone, state.weeklyDone ? '済' : `${games} / ${GAMES_NEEDED}`,
        { done: games, total: GAMES_NEEDED });
    }
    steps.hidden = open || asleep;

    const primary = popup.querySelector('.mz-door-primary');
    const secondary = popup.querySelector('.mz-door-secondary');
    primary.textContent = open ? copy.enter : copy.ok;
    secondary.textContent = copy.later;
    secondary.hidden = !open;

    void popup.offsetWidth; // restart the entrance animations
    popup.classList.add('show');
  }

  // Console helpers for testing (this tab only).
  function devUnlock() {
    try { window.sessionStorage.setItem(DEV_KEY, '1'); } catch (_) {}
    gateCache.clear();
    return 'Millersburg DEV unlock on for this tab. Tap the courthouse.';
  }
  function devLock() {
    try { window.sessionStorage.removeItem(DEV_KEY); } catch (_) {}
    gateCache.clear();
    return 'Millersburg DEV unlock off.';
  }

  function closeMessage() {
    if (popup) popup.classList.remove('show');
    onEnterFn = null;
  }

  function isMessageOpen() {
    return !!(popup && popup.classList.contains('show'));
  }

  window.BoohaMazeEntrances = {
    ENTRANCES,
    GAMES_NEEDED,
    init,
    requestVisuals,
    draw,
    hitAt,
    isOpen,
    gateState,
    showDoor,
    devUnlock,
    devLock,
    closeMessage,
    isMessageOpen
  };
})();
