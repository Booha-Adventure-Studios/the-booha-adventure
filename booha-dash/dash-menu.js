/* Booha Dash: everything that covers the game. The start screen, Pause, game
   over, "are you sure?" and How to Play. The markup is in play.html, the look in
   theme/arcade-menu.css, the letters and numbers in js/arcade-menu.js.

   One screen at a time. How to Play and "are you sure?" open over another
   screen and give it back when they close. dash-main.js says what to show and
   is told what was pressed: createMenu({ play, resume, restart, exit, mute }). */
(function () {
  'use strict';
  const GAME = 'booha_dash';
  const SCREENS = ['start', 'pause', 'over', 'help', 'ask'];
  const $ = id => document.getElementById(id);
  const count = n => Number(n).toLocaleString('en-US');

  const QUESTIONS = {
    restart: { title: 'START OVER?', jp: 'はじめから？', yes: ['RESTART', 'はじめから'], color: 'gold' },
    exit:    { title: 'BYE BYE?',    jp: 'やめる？',     yes: ['EXIT', 'やめる'],         color: 'red' }
  };

  function createMenu(on) {
    const { title, label, stats } = window.ArcadeMenu;
    let open = null, under = null, answer = null, waking = 0;

    function show(id, focusId) {
      SCREENS.forEach(other => { $(other).hidden = other !== id; });
      $('hud').hidden = id !== null;
      open = id;
      if (focusId) $(focusId).focus({ preventScroll: true });
    }
    function cover(id, focusId) { under = open; show(id, focusId); }
    // Closes How to Play or the question. False when neither is open.
    function uncover() {
      if (!under) return false;
      const back = under;
      under = answer = null;
      show(back);
      return true;
    }

    function start(data) {
      title($('startTitle'), 'BOOHA DASH', GAME);
      $('startStats').hidden = !data.runs;
      stats($('startStats'), [[count(data.best), 'BEST', 'ベスト', 'gold'], [count(data.runs), 'RUNS', 'プレイ', 'blue']]);
      $('practiceNote').hidden = !data.practice;
      show('start');
    }
    function pause(data) {
      title($('pauseTitle'), 'PAUSE', GAME);
      stats($('pauseStats'), [
        [count(data.score), 'SCORE', 'スコア', 'gold'],
        [String(data.streak), 'STREAK', 'れんぞく', 'orange'],
        [String(data.night), 'NIGHT', 'よる', 'blue']
      ]);
      show('pause', 'resumeBtn');
    }
    // data: { score, best, night, smashed, isBest, note: [en, jp] or null, wait }
    function over(data) {
      title($('overTitle'), data.isBest ? 'NEW BEST!' : 'BOO... HOO', GAME);
      $('overJp').textContent = data.isBest ? 'しんきろく！' : 'ざんねん！';
      $('over').classList.toggle('is-best', data.isBest);
      stats($('overStats'), [
        [count(data.score), 'SCORE', 'スコア', 'gold'],
        [count(data.best), 'BEST', 'ベスト', 'pink'],
        [String(data.night), 'NIGHT', 'よる', 'blue']
      ]);
      $('overNote').hidden = !data.note;
      if (data.note) label($('overNote'), data.note[0], data.note[1]);
      // A finger that was still jumping must not skip the score.
      $('over').classList.add('is-waking');
      clearTimeout(waking);
      waking = setTimeout(() => {
        $('over').classList.remove('is-waking');
        if (open === 'over') $('againBtn').focus({ preventScroll: true });
      }, data.wait);
      show('over');
    }
    function play() { under = answer = null; show(null); }

    function ask(kind, yes) {
      const q = QUESTIONS[kind];
      title($('askTitle'), q.title, GAME);
      $('askJp').textContent = q.jp;
      label($('askYesBtn'), q.yes[0], q.yes[1]);
      $('askYesBtn').className = 'arc-btn arc-btn--' + q.color;
      cover('ask', 'askNoBtn');
      answer = yes;
    }
    function help() { title($('helpTitle'), 'HOW TO PLAY', GAME); cover('help', 'helpCloseBtn'); }

    function sound(isOn) {
      const icon = $('startSoundBtn'), button = $('pauseSoundBtn');
      [icon, button].forEach(b => { b.classList.toggle('is-off', !isOn); b.setAttribute('aria-pressed', String(isOn)); });
      label(button, isOn ? 'SOUND ON' : 'SOUND OFF', isOn ? 'サウンド オン' : 'サウンド オフ');
    }
    function exitWords(jp) { label($('pauseExitBtn'), 'EXIT', jp); label($('overExitBtn'), 'EXIT', jp); }

    const press = (id, fn) => $(id).addEventListener('click', fn);
    press('startBtn', () => on.play());
    press('startExitBtn', () => on.exit());
    press('startSoundBtn', () => on.mute());
    press('startHelpBtn', help);
    press('resumeBtn', () => on.resume());
    press('restartBtn', () => on.restart());
    press('pauseSoundBtn', () => on.mute());
    press('pauseHelpBtn', help);
    press('pauseExitBtn', () => on.exit());
    press('againBtn', () => on.play());
    press('overExitBtn', () => on.exit());
    press('helpCloseBtn', uncover);
    press('askNoBtn', uncover);
    press('askYesBtn', () => { const yes = answer; uncover(); if (yes) yes(); });

    return { start, pause, over, play, ask, uncover, sound, exitWords, get covered() { return !!under; } };
  }

  window.BoohaDashMenu = { createMenu };
})();
