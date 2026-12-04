/* ============================================================
   Maze world entrances
   js/core/maze-world-entrances.js

   Buildings and trees on the maze that lead into a world. Each entrance
   owns its spot, art, tap target, gate and destination. maze.html keeps
   the ghost travel, the fade and the return spot, and asks this file
   what to draw, what was tapped and whether the way is open.

   Millersburg (the courthouse at 757,305) is open when both are true:
   - today's Daily Check is done (a "Skip today" does not count)
   - nine maze games are done this week in one curriculum
   The weekly part closes again at the weekly reset; the daily part closes
   at midnight. A run already inside Millersburg is not interrupted.

   To add an entrance: add an entry to ENTRANCES and, if its spot was in
   maze.html's RETIRED_TREE_SPOTS, remove it there.
   ============================================================ */
(function () {
  'use strict';

  const GATE_CACHE_MS = 1000;

  function millersburgGate() {
    const dc = window.BoohaDailyCheck;
    const unlock = window.BoohaUnlockSystem;
    const dailyDone = !!(dc && typeof dc.isDoneToday === 'function' && dc.isDoneToday());
    const weeklyDone = !!(unlock && typeof unlock.isWeeklyWorldGateOpen === 'function' &&
      unlock.isWeeklyWorldGateOpen());
    const dev = window.__devMillersburg === true || window.__devWorldsSwitch === true;
    return { open: dev || (dailyDone && weeklyDone), dailyDone, weeklyDone };
  }

  const ENTRANCES = [
    {
      id: 'millersburg',
      ix: 757,
      iy: 305,
      iw: 84,
      hitR: 48,
      dormantSrc: 'assets/img/millersburg-encounters/portal-dormant.webp',
      openSrc: 'assets/img/millersburg-encounters/portal-open.webp',
      href: 'millersburg.html?from=maze',
      gate: millersburgGate,
      closed: {
        title: 'MILLERSBURG',
        en: 'Not yet.',
        jp: 'ミラーズバーグは、今日のデイリーチェックと今週の9ゲームが終わると開きます。',
        checks: [
          { key: 'dailyDone', label: '今日のデイリーチェック' },
          { key: 'weeklyDone', label: '今週の9ゲーム' }
        ]
      }
    }
  ];

  let makeImage = null;
  let ensureImage = null;
  const images = new Map();
  const gateCache = new Map();
  let messageEl = null;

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

  function buildMessage() {
    const el = document.createElement('div');
    el.id = 'mzEntranceMsg';
    el.className = 'mz-entrance-msg';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.innerHTML =
      '<div class="mz-entrance-card">' +
      '<div class="mz-entrance-title"></div>' +
      '<div class="mz-entrance-en"></div>' +
      '<div class="mz-entrance-jp"></div>' +
      '<ul class="mz-entrance-checks"></ul>' +
      '<button type="button" class="mz-entrance-ok">OK</button>' +
      '</div>';
    el.addEventListener('click', closeMessage);
    document.body.appendChild(el);
    return el;
  }

  function showClosed(entrance) {
    if (!messageEl) messageEl = buildMessage();
    const state = gateState(entrance, true);
    const copy = entrance.closed;
    messageEl.querySelector('.mz-entrance-title').textContent = copy.title;
    messageEl.querySelector('.mz-entrance-en').textContent = copy.en;
    messageEl.querySelector('.mz-entrance-jp').textContent = copy.jp;
    const list = messageEl.querySelector('.mz-entrance-checks');
    list.textContent = '';
    copy.checks.forEach(check => {
      const li = document.createElement('li');
      const done = !!state[check.key];
      li.className = done ? 'is-done' : 'is-todo';
      const label = document.createElement('span');
      label.textContent = check.label;
      const mark = document.createElement('span');
      mark.className = 'mz-entrance-mark';
      mark.textContent = done ? '済' : 'まだ';
      li.append(label, mark);
      list.appendChild(li);
    });
    messageEl.classList.add('show');
  }

  function closeMessage() {
    if (messageEl) messageEl.classList.remove('show');
  }

  function isMessageOpen() {
    return !!(messageEl && messageEl.classList.contains('show'));
  }

  window.BoohaMazeEntrances = {
    ENTRANCES,
    init,
    requestVisuals,
    draw,
    hitAt,
    isOpen,
    gateState,
    showClosed,
    closeMessage,
    isMessageOpen
  };
})();
