/* Booha Dash: puts the pieces together.
     dash-course.js  what is on the road     dash-engine.js  the rules
     dash-music.js   the sound               dash-draw.js    the picture
     dash-menu.js    the start screen, Pause, game over and How to Play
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
  const RESTART_LOCK_MS = 900;   // so a mashing finger cannot skip the score
  const MUTE_KEY = 'booha_dash_muted';
  const SAVE_ID = 'bonus:booha_dash';

  const only = Course.DOORS.includes(params.get('door')) ? params.get('door') : null;
  const practice = params.has('door') || params.has('week');
  const fromKarasuki = params.get('from') === 'karasuki';
  // Return to the entrance if that was the entry point; otherwise open
  // the profile at its arcade.
  const EXIT = fromKarasuki ? '../karasuki.html?room=room_11' : '../adventure-profile.html#arcade';
  const menu = window.BoohaDashMenu.createMenu({ play, resume, restart: () => sure('restart', play), exit: () => sure('exit', leave), mute: toggleMute });
  let run = null;
  let last = 0;
  let screen = 'start';          // start, play, over, pause
  let best = 0;
  let runWeek = null;
  let lockedUntil = 0;
  let deadFor = 0;
  let result = null;
  let heldInput = null;
  const pageWeek = Course.weekSeed(new Date());
  let refreshingWeek = false;
  let warned = -1;
  let shown = {};

  function canInteract() {
    const classes = document.documentElement.classList;
    if (!$('stage') || window.BOOHA_READY !== true || classes.contains('token-checking') ||
        classes.contains('bonus-checking') || $('booha-install-overlay')) return false;
    if (refreshingWeek) return false;
    if (Course.weekSeed(new Date()) !== pageWeek) {
      refreshingWeek = true;
      releaseInput(); music.pause();
      // The core rechecks the durable weekly save on boot, even if the
      // student has left this page open through midnight without switching tabs.
      if (typeof window.location.reload === 'function') window.location.reload();
      else window.location.href = '../index.html';
      return false;
    }
    return true;
  }

  function hasCurrentUnlock() {
    try {
      const adventure = window.BoohaAdventure;
      if (!adventure.unlocks.isBonusGameUnlocked('booha_dash')) return false;
      const calendar = window.CALENDAR;
      if (calendar && adventure.save) {
        const week = calendar.getCurriculumWeekOccurrenceKey(calendar.getCurrentCurriculumWeek());
        if (adventure.save.load().meta?.lastWeeklyKey !== week) return false;
      }
      return true;
    } catch (_) { return false; }
  }

  function allowPlay() {
    if (!canInteract()) return false;
    if (hasCurrentUnlock()) return true;
    releaseInput(); music.pause();
    window.location.href = '../index.html';
    return false;
  }

  function loadBest() {
    if (practice) return 0;
    const entry = window.BoohaAdventure.scores.getEntry(SAVE_ID);
    best = Math.max(best, Number(entry.highScore) || 0);
    return Number(entry.attempts) || 0;
  }

  function newRun() {
    releaseInput();
    result = null;
    runWeek = Course.weekSeed(new Date());
    const seed = (practice && parseInt(params.get('week'), 10)) || runWeek;
    // A doorway test starts right in front of its door.
    run = Engine.createRun(Course.createCourse(seed, { only }), { from: only ? 1 : 0 });
    view.reset();
    warned = -1;
    deadFor = 0;
  }

  function home() {
    screen = 'start';
    const runs = window.BOOHA_READY ? loadBest() : 0;
    menu.start({ best, runs, practice });
  }

  function play() {
    if (screen === 'play') { if (run.state.status === 'dead') finish(); return; }
    if (!allowPlay() || performance.now() < lockedUntil) return;
    loadBest();
    music.start();
    newRun();
    music.straighten();
    screen = 'play'; menu.play();
    if (music.context && music.context.state === 'running') music.hello();
  }
  function pause() {
    if (screen !== 'play') return;
    if (run.state.status === 'dead') { finish(); return; }
    releaseInput();
    music.pause();
    screen = 'pause';
    const s = run.state;
    menu.pause({ score: s.score, streak: s.streak, night: s.section.night });
  }
  function resume() {
    if (screen !== 'pause' || !allowPlay()) return;
    releaseInput();
    music.start(); music.straighten(); screen = 'play'; menu.play();
  }
  // Leaving a run throws its score away, so ask first.
  function sure(kind, yes) {
    if (!canInteract()) return;
    if (screen === 'pause' && !practice && run.state.score > 0) menu.ask(kind, yes); else yes();
  }
  function leave() {
    if (performance.now() < lockedUntil) return;
    releaseInput(); music.pause();
    window.location.href = EXIT;
  }
  function toggleMute() {
    if (!canInteract()) return;
    music.setMuted(!music.muted);
    try { window.localStorage?.setItem(MUTE_KEY, music.muted ? '1' : '0'); } catch (_) {}
    menu.sound(!music.muted);
  }

  function hud() {
    const s = run.state;
    const now = { score: s.score, mult: s.mult, energy: s.energy, night: s.section.night, blast: s.blast > 0 };
    if (now.score !== shown.score) $('score').textContent = now.score.toLocaleString('en-US');
    if (now.mult !== shown.mult) { $('mult').textContent = '×' + now.mult; $('mult').className = 'mult m' + now.mult; }
    if (now.energy !== shown.energy) { $('fill').style.transform = `scaleX(${now.energy / 100})`; $('fill').className = now.energy <= 34 ? 'low' : ''; }
    if (now.night !== shown.night) $('night').textContent = String(now.night);
    shown = now;
  }

  function recordResult() {
    if (result) return result;
    const s = run.state;
    const previousBest = best;
    let saved = false;
    if (!practice && runWeek === Course.weekSeed(new Date()) && hasCurrentUnlock()) {
      try {
        const scores = window.BoohaAdventure.scores;
        const attempts = scores.getEntry(SAVE_ID).attempts;
        scores.submit(SAVE_ID, s.score, {
          completed: true,
          recentRun: { night: s.section.night, stage: s.section.i + 1, cleared: s.cleared, smashed: s.smashed, hits: s.hits },
        });
        const record = scores.getEntry(SAVE_ID);
        saved = record.attempts === attempts + 1 && record.highScore >= s.score;
        if (saved) window.BoohaSync?.checkpoint('adventure');
      } catch (error) {
        console.warn('[Booha Dash] Score could not be saved:', error);
      }
    }
    if (saved || practice) best = Math.max(best, s.score);
    result = {
      score: s.score, best, night: s.section.night, isBest: best > previousBest && previousBest > 0, wait: RESTART_LOCK_MS,
      note: practice ? ['Practice: score not saved', 'れんしゅう：スコアは のこらないよ']
        : saved ? null : ['Score not saved', 'スコアを ほぞんできなかったよ']
    };
    return result;
  }

  function finish() {
    if (screen !== 'play' || run.state.status !== 'dead') return;
    const data = recordResult();
    releaseInput();
    if (data.isBest) music.event({ type: 'best' }, run.state);
    screen = 'over';
    lockedUntil = performance.now() + RESTART_LOCK_MS;
    menu.over(data);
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
      if (s.status === 'dead') recordResult();
      music.tick(run);
      const next = run.next();
      if (next.mode !== 'run' && warned !== next.i && next.start - s.beat < 2) {
        warned = next.i;
        music.event({ type: 'soon', seconds: 2 * 60 / run.bpm }, s);
      }
      run.takeEvents().forEach(e => { music.event(e, s); view.event(e, s); });
      hud();
    } else if (screen === 'play') {
      recordResult();
      deadFor += dt;
      if (deadFor > 0.45) finish();
    } else if (screen === 'start') {
      s.beat += dt * 0.7;          // the forest drifts by behind the title
    }
    view.draw(run, dt, screen === 'start');
  }

  /* ── While running, the whole screen is one button ──────────────────────────────────── */
  function releaseInput() {
    heldInput = null;
    if (run) run.release();
  }
  function holdInput(kind, id) {
    if (heldInput || run.state.status !== 'playing') return;
    heldInput = { kind, id };
    run.press();
  }
  function releaseHeld(kind, id) {
    if (heldInput && heldInput.kind === kind && heldInput.id === id) releaseInput();
  }
  const isControl = e => e.target?.closest?.('button, a, input, textarea, select, [contenteditable=true]');
  function down(e) {
    if (!canInteract() || screen !== 'play' || isControl(e)) return;
    if (e.isPrimary === false || (e.button != null && e.button !== 0)) return;
    if (e.cancelable) e.preventDefault();
    holdInput('pointer', e.pointerId);
  }
  document.addEventListener('pointerdown', down);
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => document.addEventListener(n, e => releaseHeld('pointer', e.pointerId)));
  // Safari only unlocks sound on a finished tap.
  ['touchend', 'click'].forEach(n => document.addEventListener(n, () => { if (canInteract() && screen === 'play') music.start(); }));
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('touchmove', e => { if (screen === 'play' && e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener('keydown', e => {
    if (!canInteract()) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (!e.repeat) { if (menu.uncover()) return; if (screen === 'pause') resume(); else pause(); }
      return;
    }
    if (e.code !== 'Space' && e.code !== 'ArrowUp') return;
    if (isControl(e) || (screen !== 'play' && menu.covered)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (screen === 'play') holdInput('key', e.code);
    else if (screen === 'pause') resume(); else play();
  });
  document.addEventListener('keyup', e => releaseHeld('key', e.code));
  window.addEventListener('blur', releaseInput);
  window.addEventListener('pagehide', () => {
    if (screen === 'play' && run.state.status === 'dead') recordResult();
    releaseInput(); music.pause();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); releaseInput(); music.pause(); } });

  $('pauseBtn').addEventListener('click', () => { $('pauseBtn').blur(); pause(); });
  $('fullRun').hidden = !practice;
  if (fromKarasuki) $('fullRun').href = 'play.html?from=karasuki';
  menu.exitWords(fromKarasuki ? 'カラスキーに もどる' : 'プロフィールに もどる');
  try { music.setMuted(window.localStorage?.getItem(MUTE_KEY) === '1'); } catch (_) {}
  menu.sound(!music.muted);

  // The start screen's pictures stand on the road, wherever it is on this screen.
  function fit() {
    view.resize();
    $('start').style.setProperty('--road', (view.road * 100).toFixed(2) + '%');
    if (screen === 'pause') view.draw(run, 0);      // the picture behind Pause
  }
  window.addEventListener('resize', fit);
  window.BoohaDash = { get run() { return run; }, get screen() { return screen; }, music, view };

  newRun();
  fit();
  home();
  if (!window.BOOHA_READY) document.addEventListener('booha:ready', () => { if (screen === 'start') home(); }, { once: true });
  hud();
  requestAnimationFrame(frame);
})();
