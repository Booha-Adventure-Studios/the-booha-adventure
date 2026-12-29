/* ============================================================
   Millersburg page
   js/millersburg.js  (millersburg.html, theme/millersburg.css)

   Screens:
     closed   the gate is shut (held for testing, a new day, no month bank)
     loading  fetching this month's questions
     room     one of the 15 rooms (js/millersburg-rooms.js): October walks
              where the student taps (js/millersburg-walker.js); walking
              onto an exit arrow changes rooms, and bumping into the
              wandering scarecrow starts an encounter
     quiz     10 listening questions (js/millersburg-questions.js)
     power    how strong October is now (js/millersburg-encounter.js)
     fight    the horde (js/millersburg-horde.js) on the room's arena art:
              October fights; the Booha meter, BOOHA button, call banner
              and her voice lines are js/millersburg-fight.js
     result   caught or made it to dawn (October cheers); again, or keep
              exploring
   Overlay: October's welcome, once per student (js/millersburg-save.js).

   Music: assets/audio/millersburg-music.mp3 (128 kbps like the other world
   tracks), made and started on the first tap, never during page load. It
   is off for the whole listening test and the power screen, and comes back
   with "Here they come!" when the fight starts. In rooms and fights it
   drops low while a voice clip plays, and it pauses in the background.

   Questions: the answers stay locked until the question audio has played
   once (Listen again keeps working). A right answer sends a spark to the
   power meter, makes the scarecrow flinch and builds a streak; a wrong one
   makes it grin. Effects: js/millersburg-quiz-fx.js.

   Millersburg is English only; the welcome and the closed screen explain
   it in Japanese for families. The gate is checked once on arrival; a run
   that is already going is never stopped by midnight or the reset.
   ============================================================ */
(function () {
  'use strict';

  const Q = window.BoohaMillersburgQuestions;
  const E = window.BoohaMillersburgEncounter;
  const H = window.BoohaMillersburgHorde;
  const R = window.BoohaMillersburgRooms;
  const W = window.BoohaMillersburgWalker;
  const F = window.BoohaMillersburgFight;
  const S = window.BoohaMillersburgSave;
  const SFX = window.BoohaMillersburgSFX || {};
  const FX = window.BoohaMillersburgQuizFX || null;
  const sfx = name => { try { if (SFX[name]) SFX[name](); } catch (_) {} };

  const FEEDBACK_MS = 1100;
  const CHOICE_IN_GAP_MS = 140;    // between answers bouncing in
  const RETRY_MS = 700;            // after a miss, before the other answers open again
  const FOUND_MS = 900;            // after the right answer is found on a retry
  const LEAVES = 10;
  const POWER_PIP_MS = 110;        // between pips lighting on the power screen
  const FADE_MS = 220;
  const WANDERER_H = 255;          // scarecrow height in room image pixels
  const FIELD_BOSS_SCALE = 1.5;    // the field boss stands this much taller (Pass F)
  const OCTOBER_ART = {
    stand: 'assets/img/millersburg-encounters/october-stand.webp',
    walk: 'assets/img/millersburg-encounters/october-walk.webp',
    fight: 'assets/img/millersburg-encounters/october-fight.webp',
    caught: 'assets/img/millersburg-encounters/october-caught.webp',
    call: 'assets/img/millersburg-encounters/october-call.webp',
    cheer: 'assets/img/millersburg-encounters/october-cheer.webp'
  };
  const BOOHA_FALLBACK = 'assets/img/booha_ghost.webp';
  const WANDER_SPEED = 70;         // room image pixels per second
  const AREA_NAMES = { town: 'Town', farm: 'Farm', corn: 'Cornfield' };
  const EXIT_LABELS = {
    'town>farm': 'To the farm', 'farm>town': 'Back to town',
    'farm>corn': 'To the cornfield', 'corn>farm': 'Back to the farm'
  };

  // Lantern colors for the answers: the stripe, a soft tint and the edge.
  const CHOICE_COLORS = [
    ['#ffb347', 'rgba(255,179,71,.24)', 'rgba(255,179,71,.5)'],
    ['#4fd1c5', 'rgba(79,209,197,.22)', 'rgba(79,209,197,.5)'],
    ['#c58cff', 'rgba(197,140,255,.22)', 'rgba(197,140,255,.5)'],
    ['#9be36b', 'rgba(155,227,107,.2)', 'rgba(155,227,107,.5)']
  ];

  const $ = id => document.getElementById(id);
  const screens = ['closed', 'loading', 'room', 'quiz', 'power', 'fight', 'result'];

  let bank = null;
  let folder = null;
  let weekKey = '';                // this week's scarecrows (Pass D); new key, new six
  let layout = [];                 // [{ room, kind }] from R.weeklyLayout(weekKey)
  let hasScarecrow = false;        // the current room has one still standing
  let fieldBoss = false;           // ...and it is the week's field boss (Pass F)
  let week = 1;
  let roomId = R.START;
  let kind = 'town';
  let history = {};
  let encounter = null;
  let horde = null;
  let answering = false;
  let devMode = false;             // the courthouse dev unlock is on (testing only)
  let choicesLocked = false;
  let heard = false;               // the current question played through at least once
  let tiles = null;                // word order / spelling: { item, pos, mistakes }
  let streak = 0;
  // A missed question stays up until the right answer is found. The miss
  // still counts (no power); this is only a second look before moving on.
  // { item, result, tried: [choice indexes already picked] } or null.
  let retry = null;

  /* ── Screens ─────────────────────────────────────────────────────────── */
  function show(name) {
    screens.forEach(s => { const el = $(`mb-${s}`); if (el) el.hidden = s !== name; });
    document.body.dataset.screen = name;
    if (name !== 'fight') stopLoop();
    if (name !== 'room') stopWander();
    // One cleanup point for October's waiting lines (go, New best).
    if (fightUI && name !== 'fight' && name !== 'result') fightUI.cancel();
  }

  /* ── Images ──────────────────────────────────────────────────────────── */
  const imageCache = new Map();
  function image(src) {
    let img = imageCache.get(src);
    if (!img) {
      img = new Image();
      img.decoding = 'async';
      img.src = src;
      imageCache.set(src, img);
    }
    return img;
  }
  // Room backgrounds follow the budget's neighbourhood rule: only the current
  // room and its direct exits stay referenced here (sprites are kept). Default
  // and seasonal room files both match.
  const isRoomSrc = src => /\/millersburg\/room_\d+\.webp$/.test(src);
  function keepRooms(ids) {
    const keep = new Set(ids.map(id => R.ART.room(id)));
    for (const src of imageCache.keys()) {
      if (isRoomSrc(src) && !keep.has(src)) imageCache.delete(src);
    }
  }

  /* ── Music ───────────────────────────────────────────────────────────── */
  const MUSIC_VOLUME = 0.6;
  const MUSIC_DUCKED = 0.15;
  let music = null;
  let musicOn = false;
  let musicHeld = false;           // true from the first question to the fight
  function setTrackVolume(audio, volume) {
    if (window.BoohaSFX && typeof window.BoohaSFX.setVolume === 'function') window.BoohaSFX.setVolume(audio, volume);
    else audio.volume = volume;
  }
  function ensureMillersburgMusic() {
    if (!music) {
      music = new Audio('assets/audio/millersburg-music.mp3');
      music.loop = true;
      setTrackVolume(music, MUSIC_VOLUME);
    }
    return music;
  }
  function playMillersburgMusic() {
    musicOn = true;
    if (musicHeld) return Promise.resolve();
    return ensureMillersburgMusic().play().catch(() => {});
  }
  // Off for the listening test; back on (from a tap) when the fight starts.
  function holdMusic(on) {
    musicHeld = on;
    if (!music) return;
    if (on) { try { music.pause(); } catch (_) {} }
    else if (musicOn) music.play().catch(() => {});
  }
  function duckMusic(low) {
    if (music) setTrackVolume(music, low ? MUSIC_DUCKED : MUSIC_VOLUME);
  }

  /* ── Audio ───────────────────────────────────────────────────────────── */
  // One queue for every clip (js/millersburg-audio.js). Only a question's
  // own sequence unlocks its answers.
  const AQ = window.BoohaMillersburgAudio.createAudioQueue({
    player: Object.assign(new Audio(), { preload: 'auto' }),
    onBusy: duckMusic
  });

  function audioRoot() {
    return (window.BOOHA_MEDIA && window.BOOHA_MEDIA.audioRoot) || '';
  }
  function monthUrl(file) { return Q.audioUrl(audioRoot(), folder, file); }
  function sharedUrl(key) { return Q.sharedAudioUrl(audioRoot(), key); }

  function playSequence(urls, opts) { return AQ.play(urls, opts); }
  function stopAudio() { AQ.stop(); }
  // Warm the browser cache for the next question's clips.
  const warmed = new Set();
  function warmAudio(urls) {
    urls.forEach(url => {
      if (!url || warmed.has(url)) return;
      warmed.add(url);
      const a = new Audio();
      a.preload = 'auto';
      a.src = url;
    });
  }

  /* ── Gate and loading ────────────────────────────────────────────────── */
  function gateState() {
    const entrances = window.BoohaMazeEntrances;
    const mb = entrances && entrances.ENTRANCES.find(e => e.id === 'millersburg');
    return mb ? entrances.gateState(mb, true) : { open: false };
  }
  function showClosed(state) {
    if (state && state.released === false) {
      $('mb-closed-en').textContent = 'Coming soon.';
      $('mb-closed-jp').textContent = 'ミラーズバーグはもうすぐ開きます。お楽しみに。';
    } else if (state && state.monthReady === false) {
      $('mb-closed-en').textContent = 'The town is asleep this month.';
      $('mb-closed-jp').textContent = '今月のミラーズバーグはまだ準備中です。';
    }
    show('closed');
  }

  // Month and week to load. With the dev unlock, ?month= and ?week= can pick
  // another month (see js/millersburg-questions.js).
  function pickMonth(gate) {
    const cw = window.CALENDAR.getCurrentCurriculumWeek();
    const pick = Q.resolveMonth({
      monthSlug: cw.monthSlug, weekNumber: cw.weekNumber,
      dev: !!(gate && gate.dev), search: window.location.search
    });
    folder = pick.folder;
    week = pick.week;
    // A dev month or week gets its own six, so testing never touches the real week.
    weekKey = `${cw.occurrenceKey || cw.weekNumber}${pick.override ? `|dev-${folder}-${week}` : ''}`;
    layout = R.weeklyLayout(weekKey);
    if (pick.override) console.info(`[Millersburg] DEV month: ${folder}, week ${week}`);
    return !!folder;
  }

  function loadBank() {
    return fetch(Q.bankUrl(folder), { cache: 'no-cache' })
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then(data => {
        const errors = Q.validateBank(data);
        if (errors.length) throw new Error(errors[0]);
        bank = data;
      });
  }

  /* ── Room ────────────────────────────────────────────────────────────── */
  function cover() {
    const layer = $('mb-room');
    const w = layer.clientWidth;
    const h = layer.clientHeight;
    const scale = Math.max(w / R.WORLD_W, h / R.WORLD_H);
    return { w, h, scale, ox: (R.WORLD_W * scale - w) / 2, oy: (R.WORLD_H * scale - h) / 2 };
  }

  // A room change waits, inside the fade, for the next room's image to be
  // decoded (js/millersburg-room-loading.js): one deadline covers the whole
  // move, default fallback included. If the wait is long enough to notice, a
  // short bilingual line shows over the fade. moveId stops a slow answer
  // from an earlier move painting over a newer one.
  const LOAD = window.BoohaMillersburgRoomLoading || null;
  let moveId = 0;
  function showLoadingLine(line) {
    const box = $('mb-room-loading');
    if (!box) return;
    box.querySelector('.mb-room-loading-en').textContent = line.en;
    box.querySelector('.mb-room-loading-jp').textContent = line.jp;
    box.hidden = false;
  }
  function hideLoadingLine() {
    const box = $('mb-room-loading');
    if (box) box.hidden = true;
  }

  // cameFrom: the exit direction she left the last room by, i.e. the arrow
  // she tapped (null: she stays where she is in this room, or starts in the
  // middle). The walker turns it into the side she enters from.
  // fade false (the first room of a visit): the room decodes behind the
  // startup loading screen. Returns a promise that settles once the room
  // is shown (or a newer move took over).
  function enterRoom(id, fade, cameFrom) {
    const next = R.isRoom(id) ? id : R.START;
    const move = ++moveId;
    leaving = true;
    const swap = (src) => {
      if (move !== moveId) return;
      hideLoadingLine();
      const sameRoom = next === roomId && !cameFrom;
      roomId = next;
      // On a timeout this is the room she wanted: it fills in late, and only
      // while she is still here (the next move changes the src).
      $('mb-room-bg').src = src || R.ART.room(roomId);
      $('mb-area-name').textContent = AREA_NAMES[R.areaOf(roomId)] || '';
      S.saveRoom(roomId);
      R.neighbours(roomId).forEach(n => image(R.ART.room(n)));
      keepRooms([roomId, ...R.neighbours(roomId)]);
      // Show first: exits and the walk area are measured from the visible room.
      show('room');
      placeExits();
      const view = viewBounds();
      if (!walker) walker = W.createWalker();
      W.arrive(walker, sameRoom && placed
        ? clampToFloor(walker.x, walker.y)
        : W.spawnPoint(cameFrom, exitPoints(), view));
      placed = true;
      rollWanderer();
      leaving = false;
      startWander();
    };
    const wanted = R.ART.room(next);
    const fallback = R.ART.defaultRoom ? R.ART.defaultRoom(next) : wanted;
    const prepare = () => LOAD.prepare(wanted, fallback, { getImage: image, deadlineMs: LOAD.DEADLINE_MS });
    // Anything other than the room she wanted (the default after a failure,
    // even one still loading at the deadline) marks the seasonal room failed,
    // so the quiz and power screens use the default too.
    const settle = (result) => {
      if (move !== moveId) return null;
      if (result.src !== wanted) R.roomArtFailed(next);
      return result.src;
    };
    if (!fade) {
      if (!LOAD) { swap(); return Promise.resolve(); }
      return prepare().then(result => { const src = settle(result); if (src) swap(src); });
    }
    const veil = $('mb-fade');
    veil.classList.add('on');
    const reveal = (src) => {
      if (move !== moveId) return;
      swap(src);
      requestAnimationFrame(() => veil.classList.remove('on'));
    };
    if (!LOAD) { setTimeout(() => reveal(), FADE_MS); return Promise.resolve(); }
    const line = LOAD.lineFor(R.areaOf(roomId), R.areaOf(next), cameFrom);
    const lineTimer = line
      ? setTimeout(() => { if (move === moveId) showLoadingLine(line); }, LOAD.LINE_AFTER_MS)
      : null;
    const faded = new Promise(resolve => setTimeout(resolve, FADE_MS));
    return Promise.all([prepare(), faded]).then(([result]) => {
      clearTimeout(lineTimer);
      const src = settle(result);
      if (src) reveal(src);
    });
  }

  function placeExits() {
    const box = $('mb-exits');
    box.textContent = '';
    const from = R.areaOf(roomId);
    R.exitsOf(roomId).forEach(ex => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mb-exit mb-exit-${ex.dir}`;
      btn.dataset.x = ex.x;
      btn.dataset.y = ex.y;
      const to = R.areaOf(ex.to);
      const label = EXIT_LABELS[`${from}>${to}`];
      btn.setAttribute('aria-label', label || `Go ${ex.dir}`);
      btn.innerHTML = '<span class="mb-chevron"></span>';
      if (label) {
        const tag = document.createElement('span');
        tag.className = 'mb-exit-label';
        tag.textContent = label;
        btn.appendChild(tag);
      }
      btn.dataset.dir = ex.dir;
      btn.dataset.to = ex.to;
      // Tapping an arrow sends October to it; the room changes when she arrives.
      btn.addEventListener('click', () => { sfx('unlock'); walkTo(exitPointOf(btn)); });
      box.appendChild(btn);
    });
    layoutExits();
  }

  // Keep every arrow on screen, even where a phone crops the sides.
  function layoutExits() {
    const c = cover();
    const m = 44;
    document.querySelectorAll('#mb-exits .mb-exit').forEach(btn => {
      const x = Math.max(m, Math.min(c.w - m, Number(btn.dataset.x) * c.scale - c.ox));
      const y = Math.max(m, Math.min(c.h - m, Number(btn.dataset.y) * c.scale - c.oy));
      btn.style.transform = `translate(${x}px,${y}px)`;
      // Where the arrow is on screen, in room pixels: what October walks onto.
      btn.dataset.wx = String((x + c.ox) / c.scale);
      btn.dataset.wy = String((y + c.oy) / c.scale);
    });
  }
  function exitPointOf(btn) {
    return { dir: btn.dataset.dir, to: btn.dataset.to, x: Number(btn.dataset.wx), y: Number(btn.dataset.wy) };
  }
  function exitPoints() {
    return [...document.querySelectorAll('#mb-exits .mb-exit')].map(exitPointOf);
  }
  // What the screen shows of the room, in room pixels.
  function viewBounds() {
    const c = cover();
    return { x0: c.ox / c.scale, x1: (c.ox + c.w) / c.scale, y0: c.oy / c.scale, y1: (c.oy + c.h) / c.scale };
  }
  function clampToFloor(x, y) {
    const f = W.floorFor(viewBounds());
    return { x: Math.max(f.x0, Math.min(f.x1, x)), y: Math.max(f.y0, Math.min(f.y1, y)) };
  }

  /* ── October and the wandering scarecrow ─────────────────────────────── */
  const wander = { x: 768, y: 760, tx: 768, ty: 760, pause: 0, face: 1, t: 0 };
  let wanderRaf = 0;
  let wanderLast = 0;
  let walker = null;
  let placed = false;              // October has a spot in the current room
  let leaving = false;             // a room change or an encounter is starting
  let chasing = false;             // walking to the scarecrow (it keeps moving)

  function walkBounds() {
    const c = cover();
    const half = (WANDERER_H * 0.35);
    const vx0 = c.ox / c.scale + half;
    const vx1 = (c.ox + c.w) / c.scale - half;
    return {
      x0: Math.max(R.WALK.x0, vx0), x1: Math.min(R.WALK.x1, vx1),
      y0: R.WALK.y0, y1: Math.min(R.WALK.y1, (c.oy + c.h) / c.scale - 10)
    };
  }
  function pickTarget() {
    const b = walkBounds();
    wander.tx = b.x0 + Math.random() * Math.max(1, b.x1 - b.x0);
    wander.ty = b.y0 + Math.random() * Math.max(1, b.y1 - b.y0);
  }
  // How many of the week's six are still standing, in the top bar.
  function renderLeft() {
    const el = $('mb-left');
    if (!el) return 0;
    const left = layout.length - S.clearedFor(weekKey).filter(r => layout.some(s => s.room === r)).length;
    const bossWaiting = left <= 0 && !S.fieldBossBeaten(weekKey);
    el.textContent = left > 0 ? `Scarecrows left: ${left}`
      : bossWaiting ? 'Field boss at the welcome sign!' : 'All clear this week!';
    el.classList.toggle('is-clear', left <= 0 && !bossWaiting);
    el.classList.toggle('is-boss', bossWaiting);
    return left;
  }

  // The welcome or the notebook is up: October stands still.
  function dialogOpen() {
    return !$('mb-welcome').hidden || !$('mb-notebook').hidden;
  }

  /* ── October's notebook (Pass G) ─────────────────────────────────────── */
  function notebookCard(src, title, where, state, label) {
    const card = document.createElement('div');
    card.className = `mb-nb-card is-${state}`;
    const img = document.createElement('img');
    img.alt = '';
    img.decoding = 'async';
    img.src = src;
    const name = document.createElement('p');
    name.className = 'mb-nb-name';
    name.textContent = title;
    const place = document.createElement('p');
    place.className = 'mb-nb-where';
    place.textContent = where;
    const stamp = document.createElement('span');
    stamp.className = 'mb-nb-stamp';
    stamp.textContent = label;
    card.append(img, stamp, name, place);
    return card;
  }
  const KIND_NAMES = { corn: 'Corn scarecrow', farm: 'Farm scarecrow', town: 'Town scarecrow', groundskeeper: 'The groundskeeper' };
  function renderNotebook() {
    const save = S.read(R.isRoom);
    const cleared = S.clearedFor(weekKey);
    const week = $('mb-notebook-week');
    week.textContent = '';
    layout.forEach(sp => {
      const beaten = cleared.includes(sp.room);
      week.appendChild(notebookCard(R.ART.portrait(sp.kind), KIND_NAMES[sp.kind] || 'Scarecrow',
        AREA_NAMES[R.areaOf(sp.room)] || '', beaten ? 'beaten' : 'out', beaten ? 'BEATEN' : 'Still out there'));
    });
    const left = layout.filter(sp => !cleared.includes(sp.room)).length;
    const bossBeaten = S.fieldBossBeaten(weekKey);
    week.appendChild(notebookCard(R.ART.portrait(R.fieldBossKind(weekKey)), 'The field boss', 'By the welcome sign',
      bossBeaten ? 'beaten' : left > 0 ? 'locked' : 'waiting',
      bossBeaten ? 'BEATEN' : left > 0 ? `Beat all six first (${left} left)` : 'Waiting by the sign'));

    const rows = [
      ['Big ones beaten', `${save.bigOnes}  (next one: level ${H.bossTierOf(save.bigOnes) + 1})`],
      ['Best quiz', `${save.bestQuiz} / 10`],
      ['Perfect quizzes', String(save.perfects)],
      ['Most scarecrows in one fight', String(save.bestKills)],
      ['Fights', String(save.runs)],
      ['Weeks cleared', String(save.weeksCleared)],
      ['Weeks in a row', String(save.weekStreak)]
    ];
    const dl = $('mb-notebook-records');
    dl.textContent = '';
    rows.forEach(([k, v]) => {
      const dt = document.createElement('dt');
      dt.textContent = k;
      const dd = document.createElement('dd');
      dd.textContent = v;
      dl.append(dt, dd);
    });
  }
  function openNotebook() {
    if (leaving || dialogOpen()) return;
    sfx('unlock');
    chasing = false;
    if (walker) W.setTarget(walker, { x: walker.x, y: walker.y }, W.floorFor(viewBounds()));
    renderNotebook();
    $('mb-notebook').hidden = false;
    // Nothing behind the notebook can be reached while it is up.
    notebookBehind().forEach(el => { el.inert = true; el.setAttribute('aria-hidden', 'true'); });
    $('mb-notebook-close').focus();
  }
  function closeNotebook() {
    if ($('mb-notebook').hidden) return;
    $('mb-notebook').hidden = true;
    notebookBehind().forEach(el => { el.inert = false; el.removeAttribute('aria-hidden'); });
    $('mb-notebook-btn').focus();
  }
  function notebookBehind() {
    return [document.querySelector('.mb-top'), $('mb-room')].filter(Boolean);
  }

  function rollWanderer() {
    // The notebook lives in the entry room (Pass G).
    $('mb-notebook-btn').hidden = roomId !== R.START;
    const left = renderLeft();
    let here = R.scarecrowIn(layout, roomId, S.clearedFor(weekKey));
    // All six beaten: the field boss waits by the welcome sign (Pass F).
    fieldBoss = !here && left <= 0 && roomId === R.FIELD_BOSS_ROOM && !S.fieldBossBeaten(weekKey);
    if (fieldBoss) here = R.fieldBossKind(weekKey);
    hasScarecrow = !!here;
    $('mb-wanderer').hidden = !here;
    $('mb-wanderer').classList.toggle('is-field-boss', fieldBoss);
    chasing = false;
    if (!here) return;
    kind = here;
    $('mb-wanderer-img').src = R.ART.wanderer(kind);
    $('mb-wanderer').setAttribute('aria-label', fieldBoss ? 'The field boss'
      : kind === 'groundskeeper' ? 'The groundskeeper' : 'A scarecrow');
    const b = walkBounds();
    // Start on the side away from October, so she has room to look around.
    const farLeft = walker ? walker.x > (b.x0 + b.x1) / 2 : Math.random() < 0.5;
    wander.x = farLeft ? b.x0 : b.x1;
    wander.y = b.y0 + Math.random() * (b.y1 - b.y0);
    wander.pause = 0.4;
    chasing = false;
    pickTarget();
  }
  function startWander() {
    stopWander();
    wanderLast = 0;
    wanderRaf = requestAnimationFrame(wanderFrame);
  }
  function stopWander() {
    if (wanderRaf) cancelAnimationFrame(wanderRaf);
    wanderRaf = 0;
  }

  function walkTo(point) {
    if (!walker || leaving || dialogOpen()) return;
    chasing = false;
    W.setTarget(walker, point, W.floorFor(viewBounds()));
  }
  function chaseScarecrow() {
    if (!walker || leaving || !hasScarecrow || dialogOpen()) return;
    sfx('unlock');
    chasing = true;
  }
  function roomPoint(clientX, clientY) {
    const c = cover();
    const rect = $('mb-room').getBoundingClientRect();
    return { x: (clientX - rect.left + c.ox) / c.scale, y: (clientY - rect.top + c.oy) / c.scale };
  }

  function stepScarecrow(dt) {
    if (wander.pause > 0) {
      wander.pause -= dt;
      return;
    }
    const dx = wander.tx - wander.x;
    const dy = wander.ty - wander.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) { wander.pause = 0.6 + Math.random(); pickTarget(); return; }
    const step = Math.min(d, WANDER_SPEED * dt);
    wander.x += (dx / d) * step;
    wander.y += (dy / d) * step;
    if (Math.abs(dx) > 2) wander.face = dx < 0 ? -1 : 1;
  }

  function drawScarecrow(c) {
    const depth = W.depth(wander.y);
    const hPx = WANDERER_H * (fieldBoss ? FIELD_BOSS_SCALE : 1) * c.scale * depth;
    const wPx = hPx * (280 / 420);
    const x = wander.x * c.scale - c.ox - wPx / 2;
    const y = wander.y * c.scale - c.oy - hPx;
    const walking = wander.pause <= 0;
    const tilt = walking ? Math.sin(wander.t * 7) * 3 : Math.sin(wander.t * 1.5) * 1.5;
    const el = $('mb-wanderer');
    el.style.width = `${wPx}px`;
    el.style.height = `${hPx}px`;
    el.style.zIndex = String(Math.round(wander.y));
    el.style.transform = `translate(${x}px,${y}px) rotate(${tilt}deg)`;
    $('mb-wanderer-img').style.transform = `scaleX(${wander.face})`;
  }

  function drawOctober(c) {
    const depth = W.depth(walker.y);
    const hPx = W.OCTOBER_H * c.scale * depth;
    const wPx = hPx * (280 / 420);
    const bob = walker.walking ? Math.abs(Math.sin(walker.t * 11)) * -4 * depth : 0;
    const x = walker.x * c.scale - c.ox - wPx / 2;
    const y = walker.y * c.scale - c.oy - hPx + bob;
    const el = $('mb-october');
    el.style.width = `${wPx}px`;
    el.style.height = `${hPx}px`;
    el.style.zIndex = String(Math.round(walker.y));
    el.style.transform = `translate(${x}px,${y}px)`;
    const img = $('mb-october-img');
    const src = walker.walking && walker.frame === 1 ? OCTOBER_ART.walk : OCTOBER_ART.stand;
    if (img.dataset.src !== src) { img.src = src; img.dataset.src = src; }
    img.style.transform = `scaleX(${walker.face})`;
  }

  function wanderFrame(now) {
    const dt = wanderLast ? Math.min(0.1, (now - wanderLast) / 1000) : 0;
    wanderLast = now;
    wander.t += dt;
    if (hasScarecrow) stepScarecrow(dt);
    const c = cover();
    if (walker && !leaving) {
      const welcomeOpen = dialogOpen();
      W.step(walker, dt, W.floorFor(viewBounds()), welcomeOpen ? null : {
        keys: keyInput(),
        chase: chasing && hasScarecrow ? { x: wander.x, y: wander.y } : null
      });
      if (!welcomeOpen && hasScarecrow && W.bumped(walker, wander)) {
        leaving = true;
        drawOctober(c);
        if (hasScarecrow) drawScarecrow(c);
        stopWander();
        startEncounter();
        return;
      }
      const ex = welcomeOpen ? null : W.exitAt(walker, exitPoints());
      if (ex) {
        sfx('step');
        enterRoom(ex.to, true, ex.dir);
      }
    }
    if (walker) drawOctober(c);
    if (hasScarecrow) drawScarecrow(c);
    wanderRaf = requestAnimationFrame(wanderFrame);
  }

  /* ── Welcome (once per student) ──────────────────────────────────────── */
  function maybeWelcome() {
    if (S.read().welcomed) return;
    $('mb-welcome-img').src = R.ART.october;
    $('mb-welcome').hidden = false;
  }

  /* ── Quiz ────────────────────────────────────────────────────────────── */
  function startEncounter() {
    sfx('unlock');
    stopAudio();
    // Each scarecrow asks its own kind of question (Pass C); the field boss
    // asks the hardest one, spelling, for all ten (Pass F).
    const round = Q.buildRound({ bank, week, history, kind: fieldBoss ? 'groundskeeper' : kind });
    encounter = E.createEncounter(round, { history, recordAnswer: Q.recordAnswer });
    retry = null;
    warmArena();
    holdMusic(true);
    streak = 0;
    renderStreak();
    $('mb-quiz-face').src = R.ART.portrait(kind);
    $('mb-quiz-face').classList.toggle('is-field-boss', fieldBoss);
    // Light enough that the room shows through; the cards keep text readable.
    $('mb-quiz').style.backgroundImage =
      `linear-gradient(rgba(14,9,5,.30), rgba(14,9,5,.62)), url("${R.ART.room(roomId)}")`;
    // Snow instead of autumn leaves over the Christmas and winter rooms.
    if (FX) FX.leaves($('mb-quiz'), LEAVES, { snow: !!(R.seasonalLook && R.seasonalLook()) });
    show('quiz');
    renderPower($('mb-quiz-power'), 0);
    renderQuestion(true);
  }

  function itemAudio(item) {
    const urls = [monthUrl(item.sentenceAudio)];
    if (item.promptAudio) urls.push(item.promptAudioShared ? sharedUrl(item.promptAudio) : monthUrl(item.promptAudio));
    return urls;
  }

  function renderQuestion(autoplay) {
    const item = encounter.current();
    if (!item) return;
    answering = false;
    retry = null;
    $('mb-quiz-count').textContent = `${encounter.index + 1} / ${encounter.total}`;
    $('mb-quiz-prompt').textContent = item.prompt;
    $('mb-quiz-prompt').classList.toggle('is-cloze', item.type === 'missing-word' || item.type === 'spell');
    $('mb-quiz-feedback').textContent = '';
    $('mb-quiz-feedback').className = 'mb-feedback';
    const list = $('mb-quiz-choices');
    list.textContent = '';
    $('mb-quiz').scrollTop = 0;
    tiles = null;
    if (item.tiles) renderTiles(item, list);
    item.choices.forEach((choice, i) => {
      const row = document.createElement('div');
      row.className = 'mb-choice-row';
      const [accent, soft, edge] = CHOICE_COLORS[i % CHOICE_COLORS.length];
      row.style.setProperty('--accent', accent);
      row.style.setProperty('--accent-soft', soft);
      row.style.setProperty('--accent-edge', edge);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mb-choice';
      btn.textContent = choice.text;
      btn.addEventListener('click', () => choose(i));
      row.appendChild(btn);
      // Which-sentence: the right answer's clip is the question clip, so a
      // Play button there would let students match sounds without listening.
      if (choice.audio && item.type !== 'which-sentence') {
        const ear = document.createElement('button');
        ear.type = 'button';
        ear.className = 'mb-choice-ear';
        ear.setAttribute('aria-label', 'Listen');
        ear.textContent = '';
        btn.classList.add('has-ear');
        ear.addEventListener('click', () => playSequence([monthUrl(choice.audio)], { kind: 'tap' }));
        row.appendChild(ear);
      }
      list.appendChild(row);
    });
    heard = false;
    if (autoplay) { lockChoices(); playQuestion(item); }
    const upcoming = encounter.peek(1);
    if (upcoming) warmAudio(itemAudio(upcoming).concat(upcoming.choices.map(c => c.audio && monthUrl(c.audio))));
  }

  /* ── Tile questions (Pass C): word order and spelling ───────────────── */
  // The answer line fills as the right tiles are tapped. A wrong tile
  // shakes and the question earns no power, but the student always gets
  // to finish it, so nobody is ever stuck.
  function renderTiles(item, list) {
    tiles = { item, pos: 0, mistakes: 0 };
    const spell = item.type === 'spell';
    const hint = document.createElement('p');
    hint.className = 'mb-tile-hint';
    hint.textContent = spell ? Q.SPELL_PROMPT : 'Tap the words in the order you heard them.';
    list.appendChild(hint);

    const buildRow = document.createElement('div');
    buildRow.className = 'mb-choice-row mb-build-row';
    const build = document.createElement('div');
    build.id = 'mb-build';
    build.className = `mb-build ${spell ? 'is-spell' : 'is-words'}`;
    (item.given || []).forEach(w => {
      const g = document.createElement('span');
      g.className = 'mb-slot is-given';
      g.textContent = w;
      build.appendChild(g);
    });
    item.answer.forEach(() => {
      const slot = document.createElement('span');
      slot.className = 'mb-slot';
      build.appendChild(slot);
    });
    if (item.end) {
      const end = document.createElement('span');
      end.className = 'mb-slot-end';
      end.textContent = item.end;
      build.appendChild(end);
    }
    buildRow.appendChild(build);
    list.appendChild(buildRow);

    const poolRow = document.createElement('div');
    poolRow.className = 'mb-choice-row mb-tiles-row';
    const pool = document.createElement('div');
    pool.className = `mb-tiles ${spell ? 'is-spell' : 'is-words'}`;
    item.tiles.forEach((text, i) => {
      const [accent, soft, edge] = CHOICE_COLORS[i % CHOICE_COLORS.length];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mb-tile';
      btn.style.setProperty('--accent', accent);
      btn.style.setProperty('--accent-soft', soft);
      btn.style.setProperty('--accent-edge', edge);
      btn.textContent = text;
      btn.addEventListener('click', () => tapTile(btn));
      pool.appendChild(btn);
    });
    poolRow.appendChild(pool);
    list.appendChild(poolRow);
  }

  function tapTile(btn) {
    if (!tiles || answering || choicesLocked || !encounter || btn.classList.contains('is-used')) return;
    const { item } = tiles;
    const want = item.answer[tiles.pos];
    // Same text counts (a sentence can have "the" twice).
    if (btn.textContent === want) {
      btn.classList.add('is-used');
      btn.disabled = true;
      const slots = [...document.querySelectorAll('#mb-build .mb-slot:not(.is-given)')];
      const slot = slots[tiles.pos];
      if (slot) { slot.textContent = want; slot.classList.add('is-filled'); }
      try { if (SFX.pip) SFX.pip(Math.min(tiles.pos, 9)); } catch (_) {}
      tiles.pos++;
      const fb = $('mb-quiz-feedback');
      if (fb.classList.contains('is-wrong')) { fb.textContent = ''; fb.className = 'mb-feedback'; }
      if (tiles.pos >= item.answer.length) finishTiles();
      return;
    }
    tiles.mistakes++;
    streak = 0;
    renderStreak();
    btn.classList.remove('is-wrong');
    void btn.offsetWidth;
    btn.classList.add('is-wrong');
    sfx('miss');
    const fb = $('mb-quiz-feedback');
    fb.textContent = 'Not quite. Try again.';
    fb.className = 'mb-feedback is-wrong';
    const face = $('mb-quiz-face');
    face.classList.remove('is-hit', 'is-grin');
    void face.offsetWidth;
    face.classList.add('is-grin');
  }

  // The answer is built: it earns power only with no wrong taps.
  function finishTiles() {
    answering = true;
    const clean = tiles.mistakes === 0;
    const result = encounter.answerAs(clean, { heard });
    history = encounter.history;
    document.querySelectorAll('#mb-quiz-choices button').forEach(b => { b.disabled = true; });
    const build = $('mb-build');
    if (build) build.classList.add(clean ? 'is-right' : 'is-done');
    const fb = $('mb-quiz-feedback');
    fb.textContent = clean ? 'Correct!' : "That's it!";
    fb.className = 'mb-feedback is-right';
    const face = $('mb-quiz-face');
    face.classList.remove('is-hit', 'is-grin');
    void face.offsetWidth;
    stopAudio();
    if (clean) {
      streak++;
      renderStreak();
      face.classList.add('is-hit');
      const pips = $('mb-quiz-power').children;
      const target = pips[result.power - 1] || $('mb-quiz-power');
      if (FX) FX.burst(build, 10);
      sfx('zap');
      const land = () => { renderPower($('mb-quiz-power'), result.power, true); sfx('charge'); };
      if (FX && build) FX.bolt(build, target, land); else land();
      playSequence([sharedUrl('correct')]);
    }
    setTimeout(() => {
      face.classList.remove('is-hit', 'is-grin');
      nextAfterAnswer(result);
    }, FEEDBACK_MS);
  }

  // The question's own clips: when they end (or fail, or stall) the
  // answers unlock. Nothing else can unlock them. If the sound failed, the
  // answer still powers Booha but is kept out of the miss history.
  function playQuestion(item) {
    playSequence(itemAudio(item), {
      kind: 'question',
      then: r => {
        if (!encounter || encounter.current() !== item) return;
        if (!r.failed) heard = true;
        const wasLocked = choicesLocked;
        releaseChoices();
        const fb = $('mb-quiz-feedback');
        if (wasLocked && !heard) {
          fb.textContent = 'No sound? Tap Listen to try again.';
          fb.className = 'mb-feedback is-listen';
        } else if (heard && !answering && fb.classList.contains('is-listen')) {
          fb.textContent = '';
          fb.className = 'mb-feedback';
        }
      }
    });
  }

  // Answers wait for the question audio (released by playQuestion).
  function lockChoices() {
    choicesLocked = true;
    $('mb-quiz-choices').classList.add('is-waiting');
    document.querySelectorAll('#mb-quiz-choices button').forEach(b => { b.disabled = true; });
    const fb = $('mb-quiz-feedback');
    fb.textContent = 'Listen...';
    fb.className = 'mb-feedback is-listen';
  }
  function releaseChoices() {
    if (!choicesLocked) return;
    choicesLocked = false;
    $('mb-quiz-choices').classList.remove('is-waiting');
    document.querySelectorAll('#mb-quiz-choices button').forEach(b => { b.disabled = false; });
    // The answers bounce in one at a time once the question has been heard.
    document.querySelectorAll('#mb-quiz-choices .mb-choice-row').forEach((row, i) => {
      row.style.setProperty('--in-delay', `${i * CHOICE_IN_GAP_MS}ms`);
      row.classList.add('is-in');
    });
    const fb = $('mb-quiz-feedback');
    if (fb.classList.contains('is-listen')) { fb.textContent = ''; fb.className = 'mb-feedback'; }
  }

  function renderStreak() {
    const el = $('mb-quiz-streak');
    if (!el) return;
    el.hidden = streak < 2;
    if (streak < 2) return;
    el.textContent = `${streak} in a row!`;
    el.classList.remove('is-pop');
    void el.offsetWidth;
    el.classList.add('is-pop');
  }

  function choose(i) {
    if (answering || choicesLocked || !encounter || tiles) return;
    if (retry) { chooseAgain(i); return; }
    if (encounter.done) return;
    answering = true;
    const item = encounter.current();
    const result = encounter.answer(i, { heard });
    history = encounter.history;
    const buttons = [...document.querySelectorAll('#mb-quiz-choices .mb-choice')];
    buttons.forEach((b, j) => {
      b.disabled = true;
      // A miss does not show the right answer: the student gets to find it.
      if (j === i) b.classList.add(result.correct ? 'is-right' : 'is-wrong');
    });
    document.querySelectorAll('#mb-quiz-choices .mb-choice-ear').forEach(b => { b.disabled = true; });
    const fb = $('mb-quiz-feedback');
    fb.textContent = result.correct ? 'Correct!' : 'Not quite. Try again.';
    fb.className = `mb-feedback ${result.correct ? 'is-right' : 'is-wrong'}`;
    streak = result.correct ? streak + 1 : 0;
    renderStreak();
    const face = $('mb-quiz-face');
    face.classList.remove('is-hit', 'is-grin');
    void face.offsetWidth;
    face.classList.add(result.correct ? 'is-hit' : 'is-grin');
    if (result.correct) {
      // The spark carries the new power level to the meter.
      const pips = $('mb-quiz-power').children;
      const target = pips[result.power - 1] || $('mb-quiz-power');
      if (FX) FX.burst(buttons[i], 10);
      sfx('zap');
      const land = () => { renderPower($('mb-quiz-power'), result.power, true); sfx('charge'); };
      if (FX) FX.bolt(buttons[i], target, land); else land();
    } else {
      sfx('miss');
    }
    // The question is answered, so a Listen replay may stop for the verdict.
    stopAudio();
    playSequence([sharedUrl(result.correct ? 'correct' : 'notQuite')]);
    if (!result.correct) {
      // Same question, another try. It is already scored as a miss.
      retry = { item, result, tried: [i] };
      setTimeout(() => {
        if (!retry || retry.item !== item) return;
        face.classList.remove('is-grin');
        document.querySelectorAll('#mb-quiz-choices .mb-choice').forEach((b, j) => { b.disabled = retry.tried.includes(j); });
        document.querySelectorAll('#mb-quiz-choices .mb-choice-ear').forEach(b => { b.disabled = false; });
        answering = false;
      }, RETRY_MS);
      return;
    }
    setTimeout(() => {
      face.classList.remove('is-hit', 'is-grin');
      nextAfterAnswer(result);
    }, FEEDBACK_MS);
  }

  function nextAfterAnswer(result) {
    if (result.done) { S.saveHistory(history); S.recordQuiz(encounter.correct); showPower(); }
    else renderQuestion(true);
  }

  // A retry after a miss: no power, no streak, no score change. Another
  // wrong pick shakes and closes that answer; the right one moves on.
  function chooseAgain(i) {
    const { result, tried } = retry;
    if (tried.includes(i)) return;
    const buttons = [...document.querySelectorAll('#mb-quiz-choices .mb-choice')];
    if (i !== result.answerIndex) {
      tried.push(i);
      if (buttons[i]) { buttons[i].disabled = true; buttons[i].classList.add('is-wrong'); }
      sfx('miss');
      return;
    }
    answering = true;
    retry = null;
    buttons.forEach(b => { b.disabled = true; });
    document.querySelectorAll('#mb-quiz-choices .mb-choice-ear').forEach(b => { b.disabled = true; });
    if (buttons[i]) buttons[i].classList.add('is-right');
    const fb = $('mb-quiz-feedback');
    fb.textContent = "That's it!";
    fb.className = 'mb-feedback is-right';
    stopAudio();
    try { if (SFX.pip) SFX.pip(0); } catch (_) {}
    setTimeout(() => nextAfterAnswer(result), FOUND_MS);
  }

  // pop: the newest lit pip pops (a spark just landed on it).
  function renderPower(el, power, pop) {
    el.textContent = '';
    for (let i = 0; i < E.MAX_POWER; i++) {
      const pip = document.createElement('i');
      if (i < power) pip.className = pop && i === power - 1 ? 'on is-pop' : 'on';
      el.appendChild(pip);
    }
  }

  /* ── Power ───────────────────────────────────────────────────────────── */
  function showPower() {
    const weapon = encounter.weapon();
    show('power');
    $('mb-power').scrollTop = 0;
    // October, hands in pockets and unimpressed, over the room (darkened),
    // so this screen is part of the town like the quiz and the result.
    // (october-fight.webp is a 96 px sprite, too small for here.)
    $('mb-power').style.backgroundImage =
      `linear-gradient(rgba(14,9,5,.62), rgba(14,9,5,.86)), url("${R.ART.room(roomId)}")`;
    $('mb-power-img').src = R.ART.october;
    $('mb-power-score').textContent = `0 / ${E.MAX_POWER}`;
    $('mb-power-title').textContent = weapon.perfect ? 'Fully powered!' : 'Powered up!';
    fillPower(weapon.power, weapon.perfect);
    const lines = [`${weapon.shots} zap${weapon.shots > 1 ? 's' : ''} at a time`];
    lines.push(weapon.fireMs <= 330 ? 'Very fast fire' : weapon.fireMs <= 450 ? 'Fast fire' : 'Steady fire');
    if (weapon.pierce) lines.push(`Zaps go through ${weapon.pierce + 1} scarecrows`);
    if (weapon.shield) lines.push('Shield: survives one touch');
    const meterStart = Math.round(Math.min(0.6, weapon.power * H.START_CHARGE_PER_POWER) * 100);
    if (meterStart) lines.push(`Booha meter starts at ${meterStart}%`);
    const chips = $('mb-power-detail');
    chips.textContent = '';
    lines.forEach((text, i) => {
      const chip = document.createElement('span');
      chip.className = 'mb-chip';
      chip.style.setProperty('--in-delay', `${300 + i * 90}ms`);
      chip.textContent = text;
      chips.appendChild(chip);
    });
    const warning = $('mb-power-warning');
    warning.hidden = !fieldBoss && kind !== 'groundskeeper';
    warning.textContent = fieldBoss
      ? 'The field boss charges! When it glows red, step out of the way.'
      : 'The groundskeeper is coming. He is big and slow. Keep moving!';
    // How to play, only before the student's first fight.
    $('mb-power-help').hidden = S.read(R.isRoom).runs > 0;
    // Start loading the fight art while the student reads.
    fightArt();
  }

  // The pips light one at a time, each with a rising note; a full meter
  // ends on the charge chime. Reduced motion: all at once, one chime.
  let powerTimers = [];
  function fillPower(power, perfect) {
    powerTimers.forEach(clearTimeout);
    powerTimers = [];
    const meter = $('mb-power-meter');
    const score = $('mb-power-score');
    const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still || !power) {
      renderPower(meter, power);
      score.textContent = `${power} / ${E.MAX_POWER}`;
      if (power) sfx('charge');
      return;
    }
    renderPower(meter, 0);
    for (let n = 1; n <= power; n++) {
      powerTimers.push(setTimeout(() => {
        if (document.body.dataset.screen !== 'power') return;
        renderPower(meter, n, true);
        score.textContent = `${n} / ${E.MAX_POWER}`;
        try { if (SFX.pip) SFX.pip(n - 1); } catch (_) {}
        if (n === power && perfect) sfx('charge');
      }, 250 + (n - 1) * POWER_PIP_MS));
    }
  }

  /* ── Fight ───────────────────────────────────────────────────────────── */
  const canvas = () => $('mb-canvas');
  let ctx = null;
  let view = { scale: 1, ox: 0, oy: 0, dpr: 1 };
  let raf = 0;
  let last = 0;
  let endCued = false;             // the win or caught cue has played for this fight
  let pointer = null;
  const keys = new Set();

  // Booha comes in the student's weekly skin (js/core/booha-skins.js).
  function boohaArt() {
    try { return (window.BoohaSkins && window.BoohaSkins.asset('karasuki')) || BOOHA_FALLBACK; }
    catch (_) { return BOOHA_FALLBACK; }
  }
  // The arena starts loading (and decoding) when the quiz starts: the area is
  // known by then. If the seasonal arena fails, before or during the fight,
  // the area is marked and fightArt(), which runs every frame, picks the
  // default from then on (the fight draws its placeholder until it is ready).
  const watchedArenas = new Set();
  function warmArena() {
    const area = R.areaOf(roomId);
    const src = R.ART.arena(area);
    const img = image(src);
    if (src !== R.ART.defaultArena(area) && !watchedArenas.has(src)) {
      watchedArenas.add(src);
      const fail = () => { if (R.arenaArtFailed(area)) image(R.ART.arena(area)); };
      if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) fail();
      else img.addEventListener('error', fail, { once: true });
    }
    if (typeof img.decode === 'function') img.decode().catch(() => {});
  }

  function fightArt() {
    const sprites = {};
    ['town', 'farm', 'corn', 'groundskeeper'].forEach(k => { sprites[k] = image(R.ART.horde(k)); });
    sprites[`boss-${kind}`] = image(R.ART.boss(kind));
    sprites.october = image(OCTOBER_ART.fight);
    sprites.octoberCaught = image(OCTOBER_ART.caught);
    // Her town walk, for moving in the fight (js/millersburg-horde.js).
    sprites.octoberStand = image(OCTOBER_ART.stand);
    sprites.octoberWalk = image(OCTOBER_ART.walk);
    sprites.helper = image(boohaArt());
    return { arena: image(R.ART.arena(R.areaOf(roomId))), sprites };
  }

  let fightUI = null;
  function ensureFightUI() {
    if (fightUI || !F) return fightUI;
    fightUI = F.createFightUI({
      play: (url, then) => playSequence([url], { then }),
      url: file => Q.sharedAudioUrl(audioRoot(), file),
      warm: warmAudio,
      now: () => performance.now(),
      helperMs: H.HELPER_MS,
      callImg: OCTOBER_ART.call,
      els: { button: $('mb-summon'), fill: $('mb-summon-fill'), banner: $('mb-call'), bannerImg: $('mb-call-img') }
    });
    return fightUI;
  }
  function callBooha() {
    if (!horde || horde.state.status !== 'playing' || !fightUI || turnedAway()) return;
    sfx('unlock');
    fightUI.summon(horde);
  }

  function fitCanvas() {
    if (!horde) return;
    const c = canvas();
    const stage = $('mb-stage');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    c.style.width = `${w}px`;
    c.style.height = `${h}px`;
    const world = horde.state.world;
    const scale = Math.min(w / world.width, h / world.height);
    view = { scale, ox: (w - world.width * scale) / 2, oy: (h - world.height * scale) / 2, dpr };
  }

  function toWorld(clientX, clientY) {
    const rect = canvas().getBoundingClientRect();
    return {
      targetX: (clientX - rect.left - view.ox) / view.scale,
      targetY: (clientY - rect.top - view.oy) / view.scale
    };
  }

  // A fight keeps the arena it started with (wide or upright). Turning a
  // phone or tablet mid-fight would shrink it to a small box, so the fight
  // holds still and asks the student to turn the device back.
  function turnedAway() {
    if (!horde || !window.matchMedia || !window.matchMedia('(any-pointer: coarse)').matches) return false;
    const world = horde.state.world;
    return (window.innerHeight > window.innerWidth) !== (world.height > world.width);
  }
  function checkTurn() {
    const away = turnedAway();
    const wide = !!horde && horde.state.world.width > horde.state.world.height;
    $('mb-turn-en').textContent = wide ? 'Turn your device sideways!' : 'Turn your device upright!';
    $('mb-turn-jp').textContent = wide ? '横向きに戻してね。' : '縦向きに戻してね。';
    $('mb-turn').classList.toggle('is-upright', !wide);
    $('mb-turn').hidden = !away;
    if (away) { stopLoop(); pointer = null; keys.clear(); }
    else resumeLoop();
  }
  // Every restart of a held fight comes through here, so a hidden page or a
  // turned device always keeps it still.
  function resumeLoop() {
    if (raf || !horde || document.hidden || document.body.dataset.screen !== 'fight' || turnedAway()) return;
    last = 0;
    raf = requestAnimationFrame(loop);
  }

  function startFight() {
    sfx('unlock');
    stopAudio();
    const portrait = window.innerHeight > window.innerWidth;
    const world = H.worldFor(portrait);
    const keeper = kind === 'groundskeeper' && !fieldBoss ? { keeperFromMs: 8000, keeperEveryMs: 9000 } : {};
    warmArena();   // already loading since the quiz; covers a fight started any other way
    // The big one (Pass E): the boss art of the scarecrow she bumped into,
    // one level up for every big one she has beaten.
    horde = H.createHorde(Object.assign({
      width: world.width, height: world.height, weapon: encounter.weapon(), area: R.areaOf(roomId),
      bossKind: kind, bossTier: S.read(R.isRoom).bigOnes, fieldBoss
    }, keeper));
    show('fight');
    ctx = canvas().getContext('2d');
    fitCanvas();
    pointer = null;
    keys.clear();
    holdMusic(false);
    if (ensureFightUI()) { fightUI.start(); fightUI.meter(horde); }
    playSequence([sharedUrl('hereTheyCome')]);
    endCued = false;
    checkTurn();
  }

  function keyInput() {
    const dx = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
    const dy = (keys.has('ArrowDown') ? 1 : 0) - (keys.has('ArrowUp') ? 1 : 0);
    return dx || dy ? { dx, dy } : null;
  }

  function loop(now) {
    if (!horde) return;
    const dt = last ? now - last : 16;
    last = now;
    // While October calls Booha the fight holds still (the banner is up).
    const playing = horde.state.status === 'playing';
    const holding = playing && fightUI ? fightUI.frame(horde) : false;
    // During the ending (straw at dawn, slow motion when caught) input is ignored.
    if (!holding) horde.step(dt, playing ? pointer || keyInput() : null);
    const events = horde.takeEvents();
    events.forEach(e => sfx(e === 'collapse' ? 'down' : e));
    if (fightUI) fightUI.events(events);
    drawFight();
    const st = horde.state;
    if (st.boss) {
      $('mb-hud-time-label').textContent = st.fieldBoss ? 'Field boss' : 'The big one';
      $('mb-hud-time').textContent = String(Math.max(0, st.boss.hp));
    } else {
      $('mb-hud-time-label').textContent = 'Big one in';
      $('mb-hud-time').textContent = String(Math.ceil(horde.remainingMs / 1000));
    }
    $('mb-hud-kills').textContent = String(st.kills);
    if (st.status !== 'playing') {
      if (!endCued) {
        endCued = true;
        sfx(st.status === 'dawn' ? 'dawn' : 'caught');
        if (fightUI) { fightUI.end(st.status); fightUI.meter(horde); }
      }
      if (st.ending && st.ending.done) {
        raf = 0;
        showResult();
        return;
      }
    }
    raf = requestAnimationFrame(loop);
  }

  function drawFight() {
    const c = canvas();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0b0907';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.setTransform(view.scale * view.dpr, 0, 0, view.scale * view.dpr, view.ox * view.dpr, view.oy * view.dpr);
    horde.draw(ctx, fightArt());
  }

  function stopLoop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  // October's win cheers: a little smug, simple English. Never the same
  // one twice in a row.
  const CHEERS = [
    'You’re awesome!',
    'Too easy.',
    'Is that all they’ve got?',
    'Scarecrows? Please.',
    'Not even close.',
    'Was that supposed to be scary?',
    'Nailed it.',
    'Didn’t even break a sweat.',
    'Millersburg owes us one.',
    'Call that a horde?'
  ];
  let lastCheer = -1;
  function pickCheer() {
    let i = Math.floor(Math.random() * CHEERS.length);
    if (i === lastCheer) i = (i + 1) % CHEERS.length;
    lastCheer = i;
    return CHEERS[i];
  }

  function showResult() {
    const st = horde.state;
    const won = st.status === 'dawn';
    const totals = S.recordRun({ kills: st.kills, dawn: won, fieldBoss: st.fieldBoss });
    // A win beats this room's scarecrow for the rest of the week (Pass D),
    // or the field boss, which clears the town until next week (Pass F).
    if (won && st.fieldBoss) S.markFieldBoss(weekKey);
    else if (won && layout.some(sp => sp.room === roomId)) S.markCleared(weekKey, roomId);
    const left = renderLeft();
    const bossDone = S.fieldBossBeaten(weekKey);
    const leftLine = $('mb-result-left');
    if (leftLine) {
      leftLine.hidden = !won;
      leftLine.textContent = left > 0
        ? `${left} scarecrow${left === 1 ? '' : 's'} left in Millersburg this week.`
        : bossDone ? 'Millersburg is clear this week!'
          : 'All six beaten! The field boss is waiting at the welcome sign.';
      leftLine.classList.toggle('is-clear', left <= 0 && bossDone);
      leftLine.classList.toggle('is-boss', left <= 0 && !bossDone);
    }
    // Beaten means gone: only a lost fight can be tried again.
    $('mb-result-again').hidden = won;
    show('result');
    $('mb-result').scrollTop = 0;
    $('mb-result').classList.toggle('is-won', won);
    $('mb-result-title').textContent = won ? pickCheer() : 'Caught!';
    $('mb-result-detail').textContent =
      `${st.kills} scarecrow${st.kills === 1 ? '' : 's'}  /  ${Math.floor(st.timeMs / 1000)} seconds  /  power ${st.weapon.power}`;
    // How close: caught before the big one, how far away it was; caught by
    // it, how many hits it had left. At dawn, the ones turned to straw.
    const closeBar = $('mb-result-close');
    if (closeBar) {
      closeBar.hidden = won;
      let fill = Math.min(1, st.timeMs / H.DURATION_MS);
      let text = '';
      if (st.boss) {
        const hits = Math.max(1, st.boss.hp);
        fill = 1 - hits / st.boss.maxHp;
        text = `The ${st.fieldBoss ? 'field boss' : 'big one'} had ${hits} hit${hits === 1 ? '' : 's'} left!`;
      } else {
        const secs = Math.max(1, Math.ceil(Math.max(0, H.DURATION_MS - st.timeMs) / 1000));
        text = `The big one was ${secs} second${secs === 1 ? '' : 's'} away!`;
      }
      closeBar.classList.toggle('is-boss', !!st.boss);
      $('mb-result-close-fill').style.transform = `scaleX(${Math.max(0, fill)})`;
      $('mb-result-close-text').textContent = won ? '' : text;
    }
    const bigLine = $('mb-result-big');
    if (bigLine) {
      bigLine.hidden = !won;
      bigLine.textContent = st.fieldBoss
        ? 'You beat the field boss! Millersburg is safe until next week.'
        : `You beat the big one! Level ${st.bossTier + 1}. Next one: level ${H.bossTierOf(totals.bigOnes) + 1}.`;
    }
    const straw = st.ending ? st.ending.collapsed : 0;
    const strawLine = $('mb-result-straw');
    if (strawLine) {
      strawLine.hidden = !won || !straw;
      strawLine.textContent = `The sun turned ${straw} more to straw!`;
    }
    $('mb-result-best').textContent = totals.newBest
      ? `New best: ${totals.bestKills} scarecrows!`
      : `Best: ${totals.bestKills} scarecrows  /  Big ones beaten: ${totals.bigOnes}`;
    $('mb-result-best').classList.toggle('is-new', !!totals.newBest);
    const cheer = $('mb-result-img');
    if (cheer) {
      cheer.hidden = !won;
      if (won) cheer.src = OCTOBER_ART.cheer;
    }
    if (totals.newBest && fightUI) fightUI.best(won ? 2000 : 1700);
  }

  /* ── Wiring ──────────────────────────────────────────────────────────── */
  function wire() {
    // Rooms: tap or drag to walk; the scarecrow and the arrows are walked to.
    $('mb-wanderer').addEventListener('click', chaseScarecrow);
    const room = $('mb-room');
    let walkDrag = false;
    room.addEventListener('pointerdown', e => {
      if (e.target.closest('.mb-exit, .mb-wanderer, .mb-notebook-btn')) return;
      sfx('unlock');
      walkDrag = true;
      walkTo(roomPoint(e.clientX, e.clientY));
    });
    room.addEventListener('pointermove', e => { if (walkDrag) walkTo(roomPoint(e.clientX, e.clientY)); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => room.addEventListener(t, () => { walkDrag = false; }));
    $('mb-quiz-listen').addEventListener('click', () => {
      // On a retry the encounter has moved on; Listen replays the missed question.
      const item = retry ? retry.item : encounter && encounter.current();
      if (item) playQuestion(item);
    });
    $('mb-power-go').addEventListener('click', startFight);
    $('mb-summon').addEventListener('click', callBooha);
    $('mb-result-again').addEventListener('click', startEncounter);
    $('mb-result-room').addEventListener('click', () => { stopAudio(); enterRoom(roomId, true); });
    $('mb-notebook-btn').addEventListener('click', openNotebook);
    $('mb-notebook-close').addEventListener('click', closeNotebook);
    // The full page offers "Back to Millersburg" (js/core/world-return.js).
    $('mb-notebook-full').addEventListener('click', () => { if (window.BoohaWorldReturn) window.BoohaWorldReturn.mark('millersburg', roomId); });
    $('mb-notebook').addEventListener('click', e => { if (e.target === $('mb-notebook')) closeNotebook(); });
    document.addEventListener('keydown', e => {
      if ($('mb-notebook').hidden) return;
      if (e.key === 'Escape') { closeNotebook(); return; }
      // Tab stays in the notebook: Close, then the link to the full page.
      if (e.key === 'Tab') { e.preventDefault(); $(document.activeElement === $('mb-notebook-close') ? 'mb-notebook-full' : 'mb-notebook-close').focus(); }
    });
    $('mb-welcome-ok').addEventListener('click', () => {
      sfx('unlock');
      S.markWelcomed();
      $('mb-welcome').hidden = true;
    });

    // Relative drag: October follows the finger's movement from wherever the
    // finger starts, so the finger never covers her.
    const c = canvas();
    let drag = null;
    c.addEventListener('pointerdown', e => {
      if (!horde) return;
      try { c.setPointerCapture(e.pointerId); } catch (_) {}
      const at = toWorld(e.clientX, e.clientY);
      const b = horde.state.player;
      drag = { fx: at.targetX, fy: at.targetY, bx: b.x, by: b.y };
      pointer = { targetX: b.x, targetY: b.y };
      e.preventDefault();
    });
    c.addEventListener('pointermove', e => {
      if (!drag) return;
      const at = toWorld(e.clientX, e.clientY);
      pointer = { targetX: drag.bx + (at.targetX - drag.fx), targetY: drag.by + (at.targetY - drag.fy) };
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => c.addEventListener(t, () => { drag = null; pointer = null; }));
    window.addEventListener('keydown', e => {
      if (e.key.startsWith('Arrow')) { keys.add(e.key); e.preventDefault(); }
      else if ((e.key === ' ' || e.key === 'b' || e.key === 'B') && document.body.dataset.screen === 'fight') { callBooha(); e.preventDefault(); }
    });
    window.addEventListener('keyup', e => keys.delete(e.key));
    window.addEventListener('resize', () => {
      const screen = document.body.dataset.screen;
      if (screen === 'room') {
        layoutExits();
        if (walker) { const p = clampToFloor(walker.x, walker.y); W.arrive(walker, p); }
      }
      if (horde && screen === 'fight') { fitCanvas(); drawFight(); checkTurn(); }
    });
    document.addEventListener('visibilitychange', () => {
      if (musicOn && music) {
        if (document.hidden) { try { music.pause(); } catch (_) {} }
        else if (!musicHeld) music.play().catch(() => {});
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.body.dataset.screen !== 'fight' || !horde || horde.state.status !== 'playing') return;
      if (document.hidden) { stopLoop(); pointer = null; }
      else checkTurn();
    });
  }

  // A seasonal room that fails to load falls back to its default image; the
  // room is marked so the quiz and power screens use the default too, and a
  // quiz or power screen already open over that room is switched with it.
  function watchRoomArt() {
    const bg = $('mb-room-bg');
    if (!bg) return;
    bg.addEventListener('error', () => {
      const failed = bg.getAttribute('src');
      if (failed !== R.ART.room(roomId) || !R.roomArtFailed(roomId)) return;
      const fallback = R.ART.room(roomId);
      bg.src = fallback;
      ['mb-quiz', 'mb-power'].forEach(id => {
        const el = $(id);
        const css = el && el.style.backgroundImage;
        if (css && css.includes(failed)) el.style.backgroundImage = css.split(failed).join(fallback);
      });
    });
  }

  function init() {
    wire();
    watchRoomArt();
    if (window.BoohaWorldReturn) window.BoohaWorldReturn.clear();
    const gate = gateState();
    if (!gate.open) { showClosed(gate); return; }
    devMode = !!gate.dev;
    // Testing only, with the dev unlock: BoohaMillersburgDev.fillMeter()
    // in the console fills the Booha meter during a fight.
    if (devMode) {
      window.BoohaMillersburgDev = {
        // This week's six, and a way to bring them back for testing.
        scarecrows() { return layout.map(sp => Object.assign({ beaten: S.clearedFor(weekKey).includes(sp.room) }, sp)); },
        resetWeek() { S.resetCleared(weekKey); if (!$('mb-room').hidden) rollWanderer(); else renderLeft(); return true; },
        // Beat all six at once, to test the field boss (it waits in room_01).
        beatSix() { layout.forEach(sp => S.markCleared(weekKey, sp.room)); if (!$('mb-room').hidden) rollWanderer(); else renderLeft(); return true; },
        fillMeter() {
          if (!horde || horde.state.helper.active) return false;
          horde.state.helper.charge = 1;
          horde.state.events.push('boohaReady');
          return true;
        }
      };
    }
    // The dev unlock skips the month check, so check here: no bank this
    // month means "asleep", not a failed load.
    if (!pickMonth(gate)) { showClosed({ monthReady: false }); return; }
    // Music starts on the first tap anywhere (iPads only allow sound after one).
    document.addEventListener('pointerdown', () => { sfx('unlock'); playMillersburgMusic(); }, { once: true, capture: true });
    const saved = S.read(R.isRoom);
    history = saved.history;
    show('loading');
    loadBank()
      // The first room decodes behind the loading screen; October's welcome
      // waits for it so the card never opens over that screen.
      .then(() => enterRoom(saved.lastRoom || R.START, false))
      .then(maybeWelcome)
      .catch(err => {
        console.error('[Millersburg] question bank failed to load:', err);
        $('mb-closed-en').textContent = 'The town could not load. Try again later.';
        $('mb-closed-jp').textContent = '読み込めませんでした。あとでもう一度ためしてください。';
        show('closed');
      });
  }

  if (window.BOOHA_READY) init();
  else document.addEventListener('booha:ready', init, { once: true });
})();
