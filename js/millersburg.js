/* ============================================================
   Millersburg page
   js/millersburg.js  (millersburg.html, theme/millersburg.css)

   Pass 3 gray box. Screens:
     closed   the gate is shut (opened this page directly, or a new day)
     town     a wandering scarecrow; tap it to start an encounter
     quiz     10 listening questions (js/millersburg-questions.js)
     power    how strong Booha is now (js/millersburg-encounter.js)
     fight    the horde (js/millersburg-horde.js)
     result   caught or made it to dawn; again, or back to town

   Millersburg is English only. The gate is checked once on arrival; a
   run that is already going is never stopped by midnight or the reset.
   Answer history lives in memory for this visit (saved in a later pass).
   ============================================================ */
(function () {
  'use strict';

  const Q = window.BoohaMillersburgQuestions;
  const E = window.BoohaMillersburgEncounter;
  const H = window.BoohaMillersburgHorde;
  const FEEDBACK_MS = 1100;
  const AREAS = ['town', 'farm', 'corn'];

  const $ = id => document.getElementById(id);
  const screens = ['closed', 'loading', 'town', 'quiz', 'power', 'fight', 'result'];

  let bank = null;
  let folder = null;
  let week = 1;
  let area = 'town';
  let history = {};
  let encounter = null;
  let horde = null;
  let answering = false;

  /* ── Screens ─────────────────────────────────────────────────────────── */
  function show(name) {
    screens.forEach(s => { const el = $(`mb-${s}`); if (el) el.hidden = s !== name; });
    document.body.dataset.screen = name;
    if (name !== 'fight') stopLoop();
    if (name !== 'town') stopWander();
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
    if (!next) { const done = onQueueEnd; onQueueEnd = null; if (done) done(); return; }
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
    playNext();
  }
  function stopAudio() {
    queue = [];
    onQueueEnd = null;
    playing = 0;
    try { player.pause(); } catch (_) {}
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

  function loadBank() {
    const cw = window.CALENDAR.getCurrentCurriculumWeek();
    folder = Q.monthFolder(cw.monthSlug);
    week = cw.weekNumber;
    return fetch(Q.bankUrl(folder), { cache: 'no-cache' })
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then(data => {
        const errors = Q.validateBank(data);
        if (errors.length) throw new Error(errors[0]);
        bank = data;
      });
  }

  /* ── Town: one wandering scarecrow ───────────────────────────────────── */
  let wanderRaf = 0;
  function startWander() {
    const crow = $('mb-wanderer');
    const field = $('mb-town-field');
    let t0 = 0;
    function frame(now) {
      if (!t0) t0 = now;
      const s = (now - t0) / 1000;
      const w = field.clientWidth;
      const h = field.clientHeight;
      const x = w * (0.5 + 0.32 * Math.sin(s * 0.37)) - 40;
      const y = h * (0.55 + 0.18 * Math.sin(s * 0.61 + 1)) - 60;
      crow.style.transform = `translate(${x}px,${y}px) rotate(${Math.sin(s * 2.2) * 4}deg)`;
      wanderRaf = requestAnimationFrame(frame);
    }
    stopWander();
    wanderRaf = requestAnimationFrame(frame);
  }
  function stopWander() {
    if (wanderRaf) cancelAnimationFrame(wanderRaf);
    wanderRaf = 0;
  }

  function showTown() {
    show('town');
    document.querySelectorAll('[data-area]').forEach(b => b.classList.toggle('on', b.dataset.area === area));
    $('mb-wanderer').dataset.kind = area;
    startWander();
  }

  /* ── Quiz ────────────────────────────────────────────────────────────── */
  function startEncounter() {
    stopAudio();
    const round = Q.buildRound({ bank, week, history });
    encounter = E.createEncounter(round, { history, recordAnswer: Q.recordAnswer });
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
    playSequence([sharedUrl(result.correct ? 'correct' : 'notQuite')]);
    setTimeout(() => {
      if (result.done) showPower();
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
    lines.push(weapon.fireMs <= 300 ? 'Very fast fire' : weapon.fireMs <= 450 ? 'Fast fire' : 'Steady fire');
    if (weapon.pierce) lines.push(`Shots go through ${weapon.pierce + 1} scarecrows`);
    $('mb-power-detail').textContent = lines.join('  /  ');
    playSequence([sharedUrl('poweredUp')]);
  }

  /* ── Fight ───────────────────────────────────────────────────────────── */
  const canvas = () => $('mb-canvas');
  let ctx = null;
  let view = { scale: 1, ox: 0, oy: 0, dpr: 1 };
  let raf = 0;
  let last = 0;
  let pointer = null;
  const keys = new Set();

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
    stopAudio();
    const portrait = window.innerHeight > window.innerWidth;
    const world = H.worldFor(portrait);
    horde = H.createHorde({ width: world.width, height: world.height, weapon: encounter.weapon(), area });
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
    drawFight();
    const st = horde.state;
    $('mb-hud-time').textContent = String(Math.ceil(horde.remainingMs / 1000));
    $('mb-hud-kills').textContent = String(st.kills);
    if (st.status !== 'playing') {
      raf = 0;
      setTimeout(showResult, 650);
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
    horde.draw(ctx);
  }

  function stopLoop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function showResult() {
    const st = horde.state;
    show('result');
    const won = st.status === 'dawn';
    $('mb-result').classList.toggle('is-won', won);
    $('mb-result-title').textContent = won ? 'You made it to dawn!' : 'Caught!';
    $('mb-result-detail').textContent =
      `${st.kills} scarecrow${st.kills === 1 ? '' : 's'}  /  ${Math.floor(st.timeMs / 1000)} seconds  /  power ${st.weapon.power}`;
  }

  /* ── Wiring ──────────────────────────────────────────────────────────── */
  function wire() {
    $('mb-wanderer').addEventListener('click', startEncounter);
    document.querySelectorAll('[data-area]').forEach(b => b.addEventListener('click', () => {
      area = AREAS.includes(b.dataset.area) ? b.dataset.area : 'town';
      showTown();
    }));
    $('mb-quiz-listen').addEventListener('click', () => {
      const item = encounter && encounter.current();
      if (item) playSequence(itemAudio(item));
    });
    $('mb-power-go').addEventListener('click', startFight);
    $('mb-result-again').addEventListener('click', startEncounter);
    $('mb-result-town').addEventListener('click', showTown);

    const c = canvas();
    // Relative drag: Booha follows the finger's movement from wherever the
    // finger starts, so the finger never covers him.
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
    window.addEventListener('resize', () => { if (horde && document.body.dataset.screen === 'fight') { fitCanvas(); drawFight(); } });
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
    show('loading');
    loadBank()
      .then(showTown)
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
