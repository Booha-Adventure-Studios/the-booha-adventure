/* Booha Dash: puts the pieces together.
     dash-course.js  what is on the road     dash-engine.js  the rules
     dash-music.js   the sound               dash-draw.js    the picture
   Each frame: move the run, then pass what happened to the sound and picture.

   Testing: ?door=flip|giant|float|five|shadow repeats one doorway,
            ?week=1234 plays another week's course. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const Course = window.BoohaDashCourse;
  const Engine = window.BoohaDashEngine;
  const params = new URLSearchParams(window.location.search);
  const music = window.BoohaDashMusic.createMusic();
  const view = window.BoohaDashDraw.createView($('stage'), Engine);
  const RESTART_LOCK_MS = 550;   // so a mashing finger cannot skip the score

  let only = Course.DOORS.includes(params.get('door')) ? params.get('door') : null;
  let run = null;
  let last = 0;
  let screen = 'start';          // start, play, over, pause
  let best = 0;                  // this visit only: saving comes when it joins the arcade
  let lockedUntil = 0;
  let deadFor = 0;
  let warned = -1;
  let shown = {};

  function canInteract() {
    return !!$('stage') &&
      !document.documentElement.classList.contains('token-checking') &&
      !$('booha-install-overlay');
  }

  function newRun() {
    const seed = parseInt(params.get('week'), 10) || Course.weekSeed(new Date());
    // A doorway test starts right in front of its door.
    run = Engine.createRun(Course.createCourse(seed, { only }), { from: only ? 1 : 0 });
    view.reset();
    warned = -1;
    deadFor = 0;
  }

  function show(name) {
    screen = name;
    ['start', 'over', 'pause'].forEach(k => { $(k).hidden = k !== name; });
    $('pauseBtn').hidden = name !== 'play';
    lockedUntil = performance.now() + (name === 'over' ? RESTART_LOCK_MS : 0);
  }

  function play() {
    if (!canInteract()) return;
    music.start();
    newRun();
    music.straighten();
    show('play');
    if (music.context && music.context.state === 'running') music.hello();
  }
  function pause() {
    if (screen !== 'play') return;
    run.release();
    music.pause();
    show('pause');
  }
  function resume() {
    if (!canInteract()) return;
    music.start(); music.straighten(); show('play');
  }

  function hud() {
    const s = run.state;
    const now = { score: s.score, mult: s.mult, energy: s.energy, night: s.section.night, blast: s.blast > 0 };
    if (now.score !== shown.score) $('score').textContent = now.score.toLocaleString('en-US');
    if (now.mult !== shown.mult) { $('mult').textContent = '×' + now.mult; $('mult').className = 'mult m' + now.mult; }
    if (now.energy !== shown.energy) { $('fill').style.transform = `scaleX(${now.energy / 100})`; $('fill').className = now.energy <= 34 ? 'low' : ''; }
    if (now.night !== shown.night) $('night').textContent = 'Night ' + now.night;
    shown = now;
  }

  function finish() {
    const s = run.state;
    const isBest = s.score > best && best > 0;
    best = Math.max(best, s.score);
    $('overTitle').textContent = isBest ? 'New best!' : 'Boo... hoo.';
    $('overScore').textContent = s.score.toLocaleString('en-US');
    $('overBest').textContent = `Best: ${best.toLocaleString('en-US')}`;
    $('fullRun').hidden = !only;   // the way out of a doorway test
    if (isBest) music.event({ type: 'best' }, s);
    show('over');
  }

  function frame(t) {
    // The token gate replaces the body when an offline session is blocked.
    if (!$('stage')) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, last ? (t - last) / 1000 : 0);
    last = t;
    if (!canInteract() || screen === 'pause') return;
    const s = run.state;
    if (screen === 'play' && s.status === 'playing') {
      run.step(dt * run.bpm / 60);
      music.tick(run);
      const next = run.next();
      if (next.mode !== 'run' && warned !== next.i && next.start - s.beat < 2) {
        warned = next.i;
        music.event({ type: 'soon', seconds: 2 * 60 / run.bpm }, s);
      }
      run.takeEvents().forEach(e => { music.event(e, s); view.event(e, s); });
      hud();
    } else if (screen === 'play') {
      deadFor += dt;
      if (deadFor > 0.45) finish();
    } else if (screen === 'start') {
      s.beat += dt * 0.7;          // the forest drifts by behind the title
    }
    view.draw(run, dt);
  }

  /* ── One button: the whole screen ──────────────────────────────────── */
  function down(e) {
    if (!canInteract()) return;
    if (e.target.closest && e.target.closest('button, a')) return;
    if (e.isPrimary === false) return;
    if (e.cancelable) e.preventDefault();
    if (screen === 'play') run.press();
    else if (performance.now() >= lockedUntil) { if (screen === 'pause') resume(); else play(); }
  }
  document.addEventListener('pointerdown', down);
  ['pointerup', 'pointercancel'].forEach(n => document.addEventListener(n, () => run.release()));
  // Safari only unlocks sound on a finished tap.
  ['touchend', 'click'].forEach(n => document.addEventListener(n, () => { if (canInteract() && screen === 'play') music.start(); }));
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('touchmove', e => { if (screen === 'play' && e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener('keydown', e => {
    if (!canInteract()) return;
    if (e.code === 'Escape' || e.code === 'KeyP') { if (screen === 'pause') resume(); else pause(); return; }
    if (e.code !== 'Space' && e.code !== 'ArrowUp') return;
    if (e.target.closest && e.target.closest('button') && screen !== 'play') return;
    e.preventDefault();
    if (e.repeat) return;
    if (screen === 'play') run.press();
    else if (performance.now() >= lockedUntil) { if (screen === 'pause') resume(); else play(); }
  });
  document.addEventListener('keyup', e => { if (e.code === 'Space' || e.code === 'ArrowUp') run.release(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); music.pause(); } });

  $('pauseBtn').addEventListener('click', () => { $('pauseBtn').blur(); pause(); });
  $('muteBtn').addEventListener('click', () => {
    if (!canInteract()) return;
    music.setMuted(!music.muted);
    $('muteBtn').textContent = music.muted ? 'Sound off' : 'Sound on';
    $('muteBtn').setAttribute('aria-pressed', String(music.muted));
    $('muteBtn').blur();
  });
  // Rough version only: jump straight to a doorway.
  document.querySelectorAll('[data-door]').forEach(b => b.addEventListener('click', () => {
    if (!canInteract()) return;
    b.blur(); only = b.dataset.door || null; play();
  }));

  window.addEventListener('resize', () => { view.resize(); });
  window.BoohaDash = { get run() { return run; }, get screen() { return screen; }, music, view };

  newRun();
  show('start');
  hud();
  requestAnimationFrame(frame);
})();
