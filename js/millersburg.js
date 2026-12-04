/* ============================================================
   Millersburg page
   js/millersburg.js  (millersburg.html, theme/millersburg.css)

   Screens:
     closed   the gate is shut (held for testing, a new day, no month bank)
     loading  fetching this month's questions
     room     one of the 15 rooms (js/millersburg-rooms.js): exit arrows
              and a wandering scarecrow; tap it to start an encounter
     quiz     10 listening questions (js/millersburg-questions.js)
     power    how strong Booha is now (js/millersburg-encounter.js)
     fight    the horde (js/millersburg-horde.js) on the room's arena art
     result   caught or made it to dawn; again, or keep exploring
   Overlay: October's welcome, once per student (js/millersburg-save.js).

   Music: assets/audio/millersburg-music.mp3 (128 kbps like the other world
   tracks), made and started on the first tap, never during page load. It
   drops low while a sentence, question or answer clip plays, so the
   listening is never covered, and pauses when the app is in the background.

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
  const S = window.BoohaMillersburgSave;
  const SFX = window.BoohaMillersburgSFX || {};
  const sfx = name => { try { if (SFX[name]) SFX[name](); } catch (_) {} };

  const FEEDBACK_MS = 1100;
  const FADE_MS = 220;
  const WANDERER_H = 300;          // scarecrow height in room image pixels
  const WANDER_SPEED = 70;         // room image pixels per second
  const AREA_NAMES = { town: 'Town', farm: 'Farm', corn: 'Cornfield' };
  const EXIT_LABELS = {
    'town>farm': 'To the farm', 'farm>town': 'Back to town',
    'farm>corn': 'To the cornfield', 'corn>farm': 'Back to the farm'
  };

  const $ = id => document.getElementById(id);
  const screens = ['closed', 'loading', 'room', 'quiz', 'power', 'fight', 'result'];

  let bank = null;
  let folder = null;
  let week = 1;
  let roomId = R.START;
  let kind = 'town';
  let history = {};
  let encounter = null;
  let horde = null;
  let answering = false;

  /* ── Screens ─────────────────────────────────────────────────────────── */
  function show(name) {
    screens.forEach(s => { const el = $(`mb-${s}`); if (el) el.hidden = s !== name; });
    document.body.dataset.screen = name;
    if (name !== 'fight') stopLoop();
    if (name !== 'room') stopWander();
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

  /* ── Music ───────────────────────────────────────────────────────────── */
  const MUSIC_VOLUME = 0.6;
  const MUSIC_DUCKED = 0.15;
  let music = null;
  let musicOn = false;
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
    return ensureMillersburgMusic().play().catch(() => {});
  }
  function duckMusic(low) {
    if (music) setTrackVolume(music, low ? MUSIC_DUCKED : MUSIC_VOLUME);
  }

  /* ── Audio ───────────────────────────────────────────────────────────── */
  const player = new Audio();
  player.preload = 'auto';
  let queue = [];
  let onQueueEnd = null;
  let playing = 0;
  // A failed clip can report through 'error' and through play() at once;
  // only the first report for a clip moves the queue on.
  function advance(id) {
    if (id !== playing) return;
    playing = 0;
    playNext();
  }
  player.addEventListener('ended', () => advance(playing));
  player.addEventListener('error', () => advance(playing));

  function audioRoot() {
    return (window.BOOHA_MEDIA && window.BOOHA_MEDIA.audioRoot) || '';
  }
  function monthUrl(file) { return Q.audioUrl(audioRoot(), folder, file); }
  function sharedUrl(key) { return Q.sharedAudioUrl(audioRoot(), key); }

  function playNext() {
    const next = queue.shift();
    if (!next) { duckMusic(false); const done = onQueueEnd; onQueueEnd = null; if (done) done(); return; }
    const id = Date.now() + Math.random();
    playing = id;
    player.src = next;
    const p = player.play();
    if (p && p.catch) p.catch(() => advance(id));
  }
  function playSequence(urls, then) {
    queue = urls.filter(Boolean);
    onQueueEnd = then || null;
    try { player.pause(); } catch (_) {}
    if (queue.length) duckMusic(true);
    playNext();
  }
  function stopAudio() {
    queue = [];
    onQueueEnd = null;
    playing = 0;
    try { player.pause(); } catch (_) {}
    duckMusic(false);
  }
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

  function enterRoom(id, fade) {
    const next = R.isRoom(id) ? id : R.START;
    const swap = () => {
      roomId = next;
      $('mb-room-bg').src = R.ART.room(roomId);
      $('mb-area-name').textContent = AREA_NAMES[R.areaOf(roomId)] || '';
      S.saveRoom(roomId);
      R.neighbours(roomId).forEach(n => image(R.ART.room(n)));
      // Show first: exits and the walk area are measured from the visible room.
      show('room');
      placeExits();
      rollWanderer();
      startWander();
    };
    if (!fade) { swap(); return; }
    const veil = $('mb-fade');
    veil.classList.add('on');
    setTimeout(() => { swap(); requestAnimationFrame(() => veil.classList.remove('on')); }, FADE_MS);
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
      btn.addEventListener('click', () => { sfx('unlock'); sfx('step'); enterRoom(ex.to, true); });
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
    });
  }

  /* ── Wandering scarecrow ─────────────────────────────────────────────── */
  const wander = { x: 768, y: 760, tx: 768, ty: 760, pause: 0, face: 1, t: 0 };
  let wanderRaf = 0;
  let wanderLast = 0;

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
  function rollWanderer() {
    kind = R.wandererFor(roomId);
    $('mb-wanderer-img').src = R.ART.wanderer(kind);
    $('mb-wanderer').setAttribute('aria-label', kind === 'groundskeeper' ? 'The groundskeeper' : 'A scarecrow');
    const b = walkBounds();
    wander.x = Math.random() < 0.5 ? b.x0 : b.x1;
    wander.y = b.y0 + Math.random() * (b.y1 - b.y0);
    wander.pause = 0.4;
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
  function wanderFrame(now) {
    const dt = wanderLast ? Math.min(0.1, (now - wanderLast) / 1000) : 0;
    wanderLast = now;
    wander.t += dt;
    if (wander.pause > 0) {
      wander.pause -= dt;
    } else {
      const dx = wander.tx - wander.x;
      const dy = wander.ty - wander.y;
      const d = Math.hypot(dx, dy);
      if (d < 4) { wander.pause = 0.6 + Math.random(); pickTarget(); }
      else {
        const step = Math.min(d, WANDER_SPEED * dt);
        wander.x += (dx / d) * step;
        wander.y += (dy / d) * step;
        if (Math.abs(dx) > 2) wander.face = dx < 0 ? -1 : 1;
      }
    }
    const c = cover();
    // Farther up the road looks smaller.
    const depth = 0.75 + 0.25 * ((wander.y - R.WALK.y0) / (R.WALK.y1 - R.WALK.y0));
    const hPx = WANDERER_H * c.scale * depth;
    const wPx = hPx * (280 / 420);
    const x = wander.x * c.scale - c.ox - wPx / 2;
    const y = wander.y * c.scale - c.oy - hPx;
    const walking = wander.pause <= 0;
    const tilt = walking ? Math.sin(wander.t * 7) * 3 : Math.sin(wander.t * 1.5) * 1.5;
    const el = $('mb-wanderer');
    el.style.width = `${wPx}px`;
    el.style.height = `${hPx}px`;
    el.style.transform = `translate(${x}px,${y}px) rotate(${tilt}deg)`;
    $('mb-wanderer-img').style.transform = `scaleX(${wander.face})`;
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
    const round = Q.buildRound({ bank, week, history });
    encounter = E.createEncounter(round, { history, recordAnswer: Q.recordAnswer });
    $('mb-quiz-face').src = R.ART.portrait(kind);
    $('mb-quiz').style.backgroundImage =
      `linear-gradient(rgba(14,9,5,.84), rgba(14,9,5,.92)), url("${R.ART.room(roomId)}")`;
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
    $('mb-quiz-count').textContent = `${encounter.index + 1} / ${encounter.total}`;
    $('mb-quiz-prompt').textContent = item.prompt;
    $('mb-quiz-prompt').classList.toggle('is-cloze', item.type === 'missing-word');
    $('mb-quiz-feedback').textContent = '';
    $('mb-quiz-feedback').className = 'mb-feedback';
    const list = $('mb-quiz-choices');
    list.textContent = '';
    item.choices.forEach((choice, i) => {
      const row = document.createElement('div');
      row.className = 'mb-choice-row';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mb-choice';
      btn.textContent = choice.text;
      btn.addEventListener('click', () => choose(i));
      row.appendChild(btn);
      if (choice.audio) {
        const ear = document.createElement('button');
        ear.type = 'button';
        ear.className = 'mb-choice-ear';
        ear.setAttribute('aria-label', 'Listen');
        ear.textContent = 'Play';
        ear.addEventListener('click', () => playSequence([monthUrl(choice.audio)]));
        row.appendChild(ear);
      }
      list.appendChild(row);
    });
    if (autoplay) playSequence(itemAudio(item));
    const upcoming = encounter.peek(1);
    if (upcoming) warmAudio(itemAudio(upcoming).concat(upcoming.choices.map(c => c.audio && monthUrl(c.audio))));
  }

  function choose(i) {
    if (answering || !encounter || encounter.done) return;
    answering = true;
    const result = encounter.answer(i);
    history = encounter.history;
    const buttons = [...document.querySelectorAll('#mb-quiz-choices .mb-choice')];
    buttons.forEach((b, j) => {
      b.disabled = true;
      if (j === result.answerIndex) b.classList.add('is-right');
      else if (j === i) b.classList.add('is-wrong');
    });
    const fb = $('mb-quiz-feedback');
    fb.textContent = result.correct ? 'Correct!' : 'Not quite.';
    fb.className = `mb-feedback ${result.correct ? 'is-right' : 'is-wrong'}`;
    renderPower($('mb-quiz-power'), result.power);
    $('mb-quiz-face').classList.toggle('is-hit', result.correct);
    playSequence([sharedUrl(result.correct ? 'correct' : 'notQuite')]);
    setTimeout(() => {
      $('mb-quiz-face').classList.remove('is-hit');
      if (result.done) { S.saveHistory(history); showPower(); }
      else renderQuestion(true);
    }, FEEDBACK_MS);
  }

  function renderPower(el, power) {
    el.textContent = '';
    for (let i = 0; i < E.MAX_POWER; i++) {
      const pip = document.createElement('i');
      if (i < power) pip.className = 'on';
      el.appendChild(pip);
    }
  }

  /* ── Power ───────────────────────────────────────────────────────────── */
  function showPower() {
    const weapon = encounter.weapon();
    show('power');
    renderPower($('mb-power-meter'), weapon.power);
    $('mb-power-score').textContent = `${weapon.power} / ${E.MAX_POWER}`;
    $('mb-power-title').textContent = weapon.perfect ? 'Booha is fully powered!' : 'Booha is powered up!';
    const lines = [`${weapon.shots} shot${weapon.shots > 1 ? 's' : ''} at a time`];
    lines.push(weapon.fireMs <= 330 ? 'Very fast fire' : weapon.fireMs <= 450 ? 'Fast fire' : 'Steady fire');
    if (weapon.pierce) lines.push(`Shots go through ${weapon.pierce + 1} scarecrows`);
    $('mb-power-detail').textContent = lines.join('  /  ');
    $('mb-power-warning').hidden = kind !== 'groundskeeper';
    playSequence([sharedUrl('poweredUp')]);
    // Start loading the fight art while the student reads.
    fightArt();
  }

  /* ── Fight ───────────────────────────────────────────────────────────── */
  const canvas = () => $('mb-canvas');
  let ctx = null;
  let view = { scale: 1, ox: 0, oy: 0, dpr: 1 };
  let raf = 0;
  let last = 0;
  let pointer = null;
  const keys = new Set();

  function fightArt() {
    const sprites = {};
    ['booha', 'town', 'farm', 'corn', 'groundskeeper'].forEach(k => { sprites[k] = image(R.ART.horde(k)); });
    return { arena: image(R.ART.arena(R.areaOf(roomId))), sprites };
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

  function startFight() {
    sfx('unlock');
    stopAudio();
    const portrait = window.innerHeight > window.innerWidth;
    const world = H.worldFor(portrait);
    const keeper = kind === 'groundskeeper' ? { keeperFromMs: 8000, keeperEveryMs: 9000 } : {};
    horde = H.createHorde(Object.assign({
      width: world.width, height: world.height, weapon: encounter.weapon(), area: R.areaOf(roomId)
    }, keeper));
    show('fight');
    ctx = canvas().getContext('2d');
    fitCanvas();
    pointer = null;
    keys.clear();
    playSequence([sharedUrl('hereTheyCome')]);
    last = 0;
    raf = requestAnimationFrame(loop);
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
    horde.step(dt, pointer || keyInput());
    horde.takeEvents().forEach(sfx);
    drawFight();
    const st = horde.state;
    $('mb-hud-time').textContent = String(Math.ceil(horde.remainingMs / 1000));
    $('mb-hud-kills').textContent = String(st.kills);
    if (st.status !== 'playing') {
      raf = 0;
      sfx(st.status === 'dawn' ? 'dawn' : 'caught');
      setTimeout(showResult, 750);
      return;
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

  function showResult() {
    const st = horde.state;
    const won = st.status === 'dawn';
    const totals = S.recordRun({ kills: st.kills, dawn: won });
    show('result');
    $('mb-result').classList.toggle('is-won', won);
    $('mb-result-title').textContent = won ? 'You made it to dawn!' : 'Caught!';
    $('mb-result-detail').textContent =
      `${st.kills} scarecrow${st.kills === 1 ? '' : 's'}  /  ${Math.floor(st.timeMs / 1000)} seconds  /  power ${st.weapon.power}`;
    $('mb-result-best').textContent = totals.newBest
      ? `New best: ${totals.bestKills} scarecrows!`
      : `Best: ${totals.bestKills} scarecrows  /  Dawns: ${totals.dawns}`;
    $('mb-result-best').classList.toggle('is-new', !!totals.newBest);
  }

  /* ── Wiring ──────────────────────────────────────────────────────────── */
  function wire() {
    $('mb-wanderer').addEventListener('click', startEncounter);
    $('mb-quiz-listen').addEventListener('click', () => {
      const item = encounter && encounter.current();
      if (item) playSequence(itemAudio(item));
    });
    $('mb-power-go').addEventListener('click', startFight);
    $('mb-result-again').addEventListener('click', startEncounter);
    $('mb-result-room').addEventListener('click', () => { stopAudio(); enterRoom(roomId, true); });
    $('mb-welcome-ok').addEventListener('click', () => {
      sfx('unlock');
      S.markWelcomed();
      $('mb-welcome').hidden = true;
    });

    // Relative drag: Booha follows the finger's movement from wherever the
    // finger starts, so the finger never covers him.
    const c = canvas();
    let drag = null;
    c.addEventListener('pointerdown', e => {
      if (!horde) return;
      try { c.setPointerCapture(e.pointerId); } catch (_) {}
      const at = toWorld(e.clientX, e.clientY);
      const b = horde.state.booha;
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
    window.addEventListener('keydown', e => { if (e.key.startsWith('Arrow')) { keys.add(e.key); e.preventDefault(); } });
    window.addEventListener('keyup', e => keys.delete(e.key));
    window.addEventListener('resize', () => {
      const screen = document.body.dataset.screen;
      if (screen === 'room') layoutExits();
      if (horde && screen === 'fight') { fitCanvas(); drawFight(); }
    });
    document.addEventListener('visibilitychange', () => {
      if (musicOn && music) {
        if (document.hidden) { try { music.pause(); } catch (_) {} }
        else music.play().catch(() => {});
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.body.dataset.screen !== 'fight' || !horde || horde.state.status !== 'playing') return;
      if (document.hidden) { stopLoop(); pointer = null; }
      else if (!raf) { last = 0; raf = requestAnimationFrame(loop); }
    });
  }

  function init() {
    wire();
    if (window.BoohaWorldReturn) window.BoohaWorldReturn.clear();
    const gate = gateState();
    if (!gate.open) { showClosed(gate); return; }
    // The dev unlock skips the month check, so check here: no bank this
    // month means "asleep", not a failed load.
    if (!pickMonth(gate)) { showClosed({ monthReady: false }); return; }
    // Music starts on the first tap anywhere (iPads only allow sound after one).
    document.addEventListener('pointerdown', () => { sfx('unlock'); playMillersburgMusic(); }, { once: true, capture: true });
    const saved = S.read(R.isRoom);
    history = saved.history;
    show('loading');
    loadBank()
      .then(() => {
        enterRoom(saved.lastRoom || R.START, false);
        maybeWelcome();
      })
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
