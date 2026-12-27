/* ============================================================
   Maze world entrances
   js/core/maze-world-entrances.js

   Buildings and trees on the maze that lead into a world. Each entrance
   owns its spot, art, tap target, gate, destination and door popup.
   maze.html keeps the ghost travel, the fade and the return spot, and
   asks this file what to draw, what was tapped and whether the way is open.

   Spots are on the Maze painting's own pixels (1536 x 1024, js/maze-camera.js).

   Millersburg (the courthouse, middle of the tree line) is open when all are true:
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

   On the maze the courthouse has its own atmosphere (drawn by drawFx):
   cold fog at its base, a pale glow on the clock face, a distant storm that
   flickers behind the tower now and then, and a few autumn leaves (snow
   while a seasonal room look is active). When the door is open the clock
   brightens, the door light spills down the steps, the fog thins and more
   leaves swirl. Low-performance and reduced-motion draw the fog and clock
   glow only, without lightning or particles.

   Talk Time House (right end of the tree line) is always open: no
   Daily Check, Blitz or games needed. Its popup only asks "Do you want to
   practice talking?". Its picture follows the season's intro picture
   (looks.intro in js/core/booha-skins.js), so house and intro match.
   Released (Dec 2026). Set TALK_HOUSE_RELEASED to false to hold it again:
   students then do not see the house at all. To see it while held, in the
   browser console:
     BoohaMazeEntrances.devTalkHouse()        show it (this tab only)
     BoohaMazeEntrances.devTalkHouse(false)   back to the student view
   On an iPad (no console), open maze.html?talk-house=test instead, and
   maze.html?talk-house=off to go back.

   When every room of the house is lit, js/talk-house-ending.js plays its show
   and a mailbox stands in its place until Sunday (it takes over through
   artNow, onArrive and isBusy below).

   The windows of the house are brought to life in js/maze-life.js.

   mazeArt names the picture that stands in the painting (its foot is cut into
   the trees there); it follows the season like the painting does. standIX/IY is
   where Booha waits, labelUp how far above the middle its name goes.

   To add an entrance: add an entry to ENTRANCES.
   ============================================================ */
(function () {
  'use strict';

  const GATE_CACHE_MS = 1000;
  const MILLERSBURG_RELEASED = true;
  const DEV_KEY = 'booha_dev_millersburg';
  const TALK_HOUSE_RELEASED = true;
  const TALK_HOUSE_DEV_KEY = 'booha_dev_talk_house';

  function devUnlocked() {
    if (window.__devMillersburg === true || window.__devWorldsSwitch === true) return true;
    try { return window.sessionStorage.getItem(DEV_KEY) === '1'; } catch (_) { return false; }
  }
  try {
    const ask = new URLSearchParams(window.location.search).get('talk-house');
    if (ask === 'test') window.sessionStorage.setItem(TALK_HOUSE_DEV_KEY, '1');
    if (ask === 'off') window.sessionStorage.removeItem(TALK_HOUSE_DEV_KEY);
  } catch (_) {}
  function isTalkHouseDev() {
    try { return window.sessionStorage.getItem(TALK_HOUSE_DEV_KEY) === '1'; } catch (_) { return false; }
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

  // The house in this season's look; ?look= previews one. Read once.
  const TALK_HOUSE_ART = 'assets/img/talk-time/';
  const TALK_HOUSE_LOOKS = { christmas: 'house-christmas.webp', winter: 'house-winter.webp' };
  let talkHouseArt = null;
  function talkHouseSrc() {
    if (talkHouseArt) return talkHouseArt;
    let file = 'house.webp';
    try {
      const seasons = window.BoohaSeasonalBackgrounds;
      const look = seasons.previewLook(window.location.search) || seasons.introLookForDate(window.BoohaSkins);
      const found = (seasons.INTRO_FALLBACK[look] || []).find(l => TALK_HOUSE_LOOKS[l]);
      if (found) file = TALK_HOUSE_LOOKS[found];
    } catch (_) {}
    talkHouseArt = TALK_HOUSE_ART + file;
    return talkHouseArt;
  }

  // The maze's picture of a name for today's season (js/core/seasonal-backgrounds.js).
  function mazeLook() {
    try { return window.BoohaSeasonalBackgrounds.activeLook({ world: 'hub' }); } catch (_) { return null; }
  }
  const snowyMaze = () => !!mazeLook();
  function mazeSrc(name) {
    const look = mazeLook();
    return (look && window.BoohaSeasonalBackgrounds.hubSrc(name, look)) || `assets/img/${name}.webp`;
  }

  const ENTRANCES = [
    {
      id: 'millersburg',
      ix: 794,
      iy: 303,
      iw: 174,
      hitR: 88,
      standIX: 812,
      standIY: 388,
      labelDX: 6,
      get labelUp() { return snowyMaze() ? 105 : 76; },
      mazeArt: { dormant: 'maze-courthouse', open: 'maze-courthouse-open' },
      get dormantSrc() { return mazeSrc('maze-courthouse'); },
      get openSrc() { return mazeSrc('maze-courthouse-open'); },
      lurkerSrc: 'assets/img/millersburg-encounters/wanderer-town.webp',
      href: 'millersburg.html?from=maze',
      gate: millersburgGate,
      // Spots on the courthouse art, as fractions of the sprite (x, y).
      get fx() { return { clock: snowyMaze() ? [0.842, 0.272] : [0.776, 0.373], door: [0.5, 0.84], base: 0.95 }; },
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
    },
    {
      id: 'talkHouse',
      ix: 1062,
      iy: 310,
      iw: 186,
      hitR: 88,
      standIX: 1078,
      standIY: 378,
      labelUp: 90,
      mazeArt: { open: 'maze-talk-house' },
      showIW: 197,           // the ending's picture has an empty edge the maze's does not
      get openSrc() { return talkHouseSrc(); },
      // The mailbox, or nothing while the show has the house: { src, dx, dy, iw, tilt }.
      artNow: () => (window.BoohaTalkHouseEnding ? window.BoohaTalkHouseEnding.art() : null),
      besideDistance: (ix, iy) => (window.BoohaTalkHouseEnding ? window.BoohaTalkHouseEnding.distance(ix, iy) : null),
      onArrive: () => !!window.BoohaTalkHouseEnding && window.BoohaTalkHouseEnding.arrive(),
      href: 'talk-time-house.html?from=maze',
      gate: () => ({ open: true }),
      shown: () => TALK_HOUSE_RELEASED || isTalkHouseDev(),
      glow: [0.5, 0.78],     // the open doorway, as a fraction of the sprite
      doorClass: 'is-house',
      door: {
        title: 'TALK TIME',
        openEn: 'Do you want to practice talking?',
        openJp: '英語で話す練習をする？',
        enter: 'はい Yes',
        later: 'あとで Not now'
      }
    }
  ];

  // An entrance held for testing is not drawn, tapped or loaded.
  function isShown(entrance) {
    return typeof entrance.shown === 'function' ? !!entrance.shown() : true;
  }

  let makeImage = null;
  let ensureImage = null;
  let motionFn = null;
  let artFn = null;
  const images = new Map();
  const gateCache = new Map();
  let popup = null;
  let onEnterFn = null;

  function init(options) {
    makeImage = options && options.makeImage;
    ensureImage = options && options.ensureImage;
    artFn = options && options.mazeArt;
    motionFn = options && typeof options.motion === 'function' ? options.motion : null;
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

  // The picture in the painting: the page's seasonal loader when it has one
  // (it falls back by itself), else the plain address.
  function standing(entrance, open) {
    const name = open ? entrance.mazeArt.open : entrance.mazeArt.dormant;
    if (!artFn) return imageFor(mazeSrc(name));
    if (!images.has(name)) images.set(name, artFn(name));
    return images.get(name);
  }

  function requestVisuals() {
    if (!ensureImage) return;
    ENTRANCES.filter(isShown).forEach(entrance => {
      [entrance.mazeArt.dormant && standing(entrance, false), standing(entrance, true)].filter(Boolean).forEach(ensureImage);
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

  // From a tap to an entrance: its middle, or the mailbox standing beside it.
  function distanceTo(entrance, ix, iy) {
    const d = Math.hypot(ix - entrance.ix, iy - entrance.iy);
    const beside = entrance.besideDistance ? entrance.besideDistance(ix, iy) : null;
    return beside === null ? d : Math.min(d, beside);
  }

  function hitAt(ix, iy) {
    let best = null;
    let bestD = Infinity;
    ENTRANCES.filter(isShown).forEach(entrance => {
      const beside = entrance.besideDistance ? entrance.besideDistance(ix, iy) : null;
      const d = distanceTo(entrance, ix, iy);
      if (beside !== null && beside > 0 && Math.hypot(ix - entrance.ix, iy - entrance.iy) >= entrance.hitR) return;
      if (d < entrance.hitR && d < bestD) { best = entrance; bestD = d; }
    });
    return best;
  }

  function ready(img) {
    return !!(img && img.complete && img.naturalWidth > 0);
  }

  // imgToCSS maps maze image space to canvas CSS pixels; scale is the
  // maze cover scale, so entrances grow and shrink with the maze.
  /* ── Courthouse atmosphere ────────────────────────────────────────────
     Millersburg's own look on the maze: not Karasuki's purple and green
     magic and not the gold Christmas checkpoint sparks. */
  const FOG = 'rgba(150,166,188,';
  const LEAF_COLORS = ['#c9732e', '#a45324', '#d89a4a'];
  const fxState = new Map();
  let seasonalLook;   // read once, like the room art

  function snowing() {
    if (seasonalLook === undefined) {
      try {
        const api = window.BoohaSeasonalBackgrounds;
        seasonalLook = api ? api.activeLook() : null;
      } catch (_) { seasonalLook = null; }
    }
    return !!seasonalLook;
  }

  function fullMotion() {
    let motion = null;
    try { motion = motionFn ? motionFn() : null; } catch (_) { motion = null; }
    return !(motion && (motion.reducedMotion || motion.performanceTier === 'low'));
  }

  function stateFor(entrance, now) {
    let st = fxState.get(entrance.id);
    if (!st) {
      st = { last: now, nextFlash: now + 10000 + Math.random() * 5000, flashStart: -1, bits: [] };
      fxState.set(entrance.id, st);
    }
    return st;
  }

  function radial(ctx, x, y, r, stops, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    stops.forEach(([at, color]) => g.addColorStop(at, color));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function fogBank(ctx, cx, y, w, h, sec, alpha, front, moving) {
    for (let i = 0; i < 3; i++) {
      const drift = moving ? Math.sin(sec * 0.18 + i * 2.1) * w * 0.14 : (i - 1) * w * 0.05;
      const x = cx + (i - 1) * w * 0.42 + drift;
      const g = ctx.createRadialGradient(x, y, 0, x, y, w * (front ? 0.42 : 0.55));
      g.addColorStop(0, FOG + '0.9)');
      g.addColorStop(1, FOG + '0)');
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, w * (front ? 0.42 : 0.55), h * (front ? 0.09 : 0.14), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function updateBits(st, rect, dt, open, snow) {
    const want = snow ? (open ? 9 : 5) : (open ? 6 : 3);
    const kind = snow ? 'snow' : 'leaf';
    st.bits = st.bits.filter(b => b.kind === kind);
    while (st.bits.length < want) {
      st.bits.push({ kind, phase: Math.random() * Math.PI * 2, speed: 0.25 + Math.random() * 0.25,
        x: Math.random(), y: Math.random(), fall: 0.06 + Math.random() * 0.06, spin: Math.random() * Math.PI,
        color: LEAF_COLORS[(Math.random() * LEAF_COLORS.length) | 0] });
    }
    st.bits.length = want;
    st.bits.forEach(b => {
      b.phase += dt * b.speed * (open ? 1.4 : 1);
      b.spin += dt * 1.6;
      if (kind === 'snow') {
        b.y += dt * b.fall;
        if (b.y > 1) { b.y = 0; b.x = Math.random(); }
      }
    });
  }

  function drawBits(ctx, st, cx, cy, w, h, baseY) {
    st.bits.forEach(b => {
      if (b.kind === 'snow') {
        const x = cx + (b.x - 0.5) * w * 1.5 + Math.sin(b.phase) * w * 0.04;
        const y = cy - h * 0.6 + b.y * (baseY - cy + h * 0.7);
        ctx.globalAlpha = 0.75;
        ctx.fillStyle = '#f2f6fb';
        ctx.beginPath();
        ctx.arc(x, y, w * 0.014, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      const x = cx + Math.cos(b.phase) * w * 0.62;
      const y = baseY - h * 0.16 + Math.sin(b.phase * 1.3) * h * 0.12;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(b.spin);
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.028, w * 0.014, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  function drawFx(ctx, entrance, layer, now, rect, open) {
    const fx = entrance.fx;
    if (!fx) return;
    const { cx, cy, w, h } = rect;
    const sec = now / 1000;
    const moving = fullMotion();
    const st = stateFor(entrance, now);
    const at = ([fx0, fy0]) => ({ x: cx + (fx0 - 0.5) * w, y: cy + (fy0 - 0.5) * h });
    const clock = at(fx.clock);
    const baseY = cy + (fx.base - 0.5) * h;
    const pulse = moving ? 0.5 + 0.5 * Math.sin(sec * 0.9) : 0.5;

    if (layer === 'behind') {
      if (moving) {
        if (now >= st.nextFlash) {
          st.flashStart = now;
          st.nextFlash = now + (open ? 7000 : 10000) + Math.random() * 5000;
        }
        const t = now - st.flashStart;
        if (st.flashStart >= 0 && t >= 0 && t < 260) {
          const flicker = t < 70 ? 1 : t < 120 ? 0.35 : t < 190 ? 0.8 : 0.3;
          radial(ctx, clock.x, clock.y - h * 0.1, w * 0.55,
            [[0, 'rgba(225,235,255,0.95)'], [0.5, 'rgba(160,180,230,0.35)'], [1, 'rgba(120,140,200,0)']],
            (open ? 0.42 : 0.32) * flicker);
        }
      }
      fogBank(ctx, cx, baseY - h * 0.08, w, h, sec, open ? 0.12 : 0.2, false, moving);
      if (open) {
        radial(ctx, cx, cy + h * 0.25, w * 0.9, [[0, '#ffd27a'], [0.5, '#e8902e'], [1, 'rgba(232,144,46,0)']],
          0.14 + pulse * 0.12);
      }
      return;
    }

    // In front of the courthouse.
    radial(ctx, clock.x, clock.y, w * 0.1, [[0, 'rgba(236,243,255,0.95)'], [1, 'rgba(236,243,255,0)']],
      open ? 0.45 + pulse * 0.15 : 0.22 + pulse * 0.1);
    if (open) {
      const door = at(fx.door);
      ctx.globalAlpha = 0.24 + pulse * 0.14;
      const spill = ctx.createRadialGradient(door.x, door.y + h * 0.08, 0, door.x, door.y + h * 0.08, w * 0.3);
      spill.addColorStop(0, '#ffcf73');
      spill.addColorStop(1, 'rgba(255,207,115,0)');
      ctx.fillStyle = spill;
      ctx.beginPath();
      ctx.ellipse(door.x, door.y + h * 0.08, w * 0.3, h * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    fogBank(ctx, cx, baseY, w, h, sec + 3, open ? 0.1 : 0.2, true, moving);
    if (moving) {
      const dt = Math.min(0.1, Math.max(0, (now - st.last) / 1000));
      updateBits(st, rect, dt, open, snowing());
      drawBits(ctx, st, cx, cy, w, h, baseY);
    }
    st.last = now;
  }

  function draw(ctx, now, imgToCSS, scale) {
    ENTRANCES.filter(isShown).forEach(entrance => {
      const open = isOpen(entrance);
      const art = entrance.artNow ? entrance.artNow() : null;
      if (art && !art.src) return;
      const img = art ? imageFor(art.src) : standing(entrance, open);
      if (!ready(img)) { if (art && ensureImage) ensureImage(img); return; }
      const { x: cx, y: cy } = imgToCSS(entrance.ix + (art ? art.dx : 0), entrance.iy + (art ? art.dy : 0));
      const w = (art ? art.iw : entrance.iw) * scale;
      const h = w / (img.naturalWidth / img.naturalHeight);
      const rect = { cx, cy, w, h };
      ctx.save();
      ctx.globalAlpha = 0.16;
      const shadow = ctx.createRadialGradient(cx, cy + h * 0.44, 0, cx, cy + h * 0.44, w * 0.8);
      shadow.addColorStop(0, 'rgba(0,0,0,.6)');
      shadow.addColorStop(1, 'transparent');
      ctx.fillStyle = shadow;
      ctx.beginPath();
      ctx.ellipse(cx, cy + h * 0.46, w * 0.62, h * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      drawFx(ctx, entrance, 'behind', now, rect, open);
      if (entrance.glow && !art) {
        const breath = fullMotion() ? 0.5 + 0.5 * Math.sin(now / 1100) : 0.5;
        radial(ctx, cx, cy, w * 0.8, [[0, '#ffc870'], [0.5, 'rgba(232,144,46,.5)'], [1, 'rgba(232,144,46,0)']], 0.16 + breath * 0.1);
      }
      ctx.globalAlpha = open ? 1 : 0.9;
      if (art) {
        const breath = fullMotion() ? 0.5 + 0.5 * Math.sin(now / 900) : 0.5;
        radial(ctx, cx, cy - h * 0.2, w * 0.62, [[0, '#ffc870'], [0.5, 'rgba(232,144,46,.45)'], [1, 'rgba(232,144,46,0)']], 0.45 + breath * 0.25);
        ctx.globalAlpha = 1;
        ctx.translate(cx, cy + h / 2); ctx.rotate(art.tilt || 0); ctx.drawImage(img, -w / 2, -h, w, h);
        ctx.restore();
        return;
      }
      ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
      drawFx(ctx, entrance, 'front', now, rect, open);
      if (entrance.glow && !art) {
        radial(ctx, cx + (entrance.glow[0] - 0.5) * w, cy + (entrance.glow[1] - 0.5) * h, w * 0.16,
          [[0, 'rgba(255,210,120,.9)'], [1, 'rgba(255,210,120,0)']], 0.3);
      }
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

    root.addEventListener('click', e => { if (e.target === root) dismiss(); });
    secondary.addEventListener('click', dismiss);
    primary.addEventListener('click', () => {
      if (!root.classList.contains('is-open')) { dismiss(); return; }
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
    if (entrance.onArrive && entrance.onArrive()) return;
    if (!popup) popup = buildPopup();
    const state = gateState(entrance, true);
    const copy = entrance.door;
    const open = !!state.open;
    const soon = !open && state.released === false;
    const asleep = !open && (soon || state.monthReady === false);
    onEnterFn = open ? () => { if (isOpen(entrance, true) && onEnter) onEnter(); } : null;

    popup.classList.remove('show', 'is-open', 'is-locked', 'is-house');
    if (entrance.doorClass) popup.classList.add(entrance.doorClass);
    popup.classList.add(open ? 'is-open' : 'is-locked');
    popup.querySelector('.mz-door-house').src = open ? entrance.openSrc : entrance.dormantSrc;
    const lurker = popup.querySelector('.mz-door-lurker');
    lurker.hidden = !entrance.lurkerSrc;
    if (entrance.lurkerSrc) lurker.src = entrance.lurkerSrc;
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

  function devTalkHouse(on) {
    try {
      if (on === false) window.sessionStorage.removeItem(TALK_HOUSE_DEV_KEY);
      else window.sessionStorage.setItem(TALK_HOUSE_DEV_KEY, '1');
    } catch (_) {}
    requestVisuals();
    return on === false ? 'Talk Time House hidden again.' : 'Talk Time House is on the maze for this tab.';
  }

  // The student closes the door's card; going in has its own sound.
  function dismiss() {
    if (window.BoohaMazeMusic) window.BoohaMazeMusic.sound('close');
    closeMessage();
  }
  function closeMessage() {
    if (window.BoohaTalkHouseEnding) window.BoohaTalkHouseEnding.close();
    if (popup) popup.classList.remove('show');
    onEnterFn = null;
  }

  function isMessageOpen() {
    return !!(popup && popup.classList.contains('show')) ||
      !!(window.BoohaTalkHouseEnding && window.BoohaTalkHouseEnding.isBusy());
  }

  window.BoohaMazeEntrances = {
    ENTRANCES,
    artNow: id => { const e = ENTRANCES.find(x => x.id === id); return e && e.artNow ? e.artNow() : null; },
    GAMES_NEEDED,
    init,
    requestVisuals,
    draw,
    hitAt,
    distanceTo,
    isShown,
    isTalkHouseDev,
    devTalkHouse,
    isOpen,
    gateState,
    showDoor,
    devUnlock,
    devLock,
    closeMessage,
    isMessageOpen
  };
})();
