/* Feed Booha: everything that covers the game. The start screen, the room card,
   Pause, the end, a miss, "are you sure?" and how to play. The markup is in
   feed_booha.html. The look is shared with the other arcade games
   (theme/arcade-menu.css), with Feed's own parts in theme/feed_theme_1.css.

   One card at a time. Ask and Help open over another card and give it back when
   they close. The engine passes in what to show and gets told what was pressed:
   init({ play, startOver, exit, next, home, retry, helper, pick, openRoom, resume,
          restart, sound, boo, tap, ok }). */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const GAME = 'feed_booha', { label, stats } = window.ArcadeMenu;
  const IDS = ['homeCard', 'pauseCard', 'roomCard', 'endCard', 'missCard', 'askCard', 'helpCard'];
  let on = {}, open = null, under = null, answer = null, focusBefore = null, streakAtRisk = false, missReplay = false;

  const title = (card, text) => window.ArcadeMenu.title($(card).querySelector('.arc-title'), text, GAME);

  function show(id, focusId) {
    IDS.forEach(other => { $(other).hidden = other !== id; });
    open = id;
    $('topbar').hidden = !!id;            // the score and Pause belong to the game
    if (focusId) window.setTimeout(() => { if (open === id) $(focusId).focus({ preventScroll: true }); }, 0);
  }
  function hide() { under = answer = null; show(null); }

  // Ask and Help sit over whatever was there.
  function cover(id, focusId) {
    if (open !== 'askCard' && open !== 'helpCard') { under = open; focusBefore = document.activeElement; }
    show(id, focusId);
  }
  function uncover() {
    show(under);
    under = null;
    if (focusBefore && focusBefore.focus) focusBefore.focus({ preventScroll: true });
  }

  function starRow(count) {
    const row = document.createElement('span');
    row.className = 'star-row';
    [0, 1, 2].forEach(i => {
      const star = document.createElement('i');
      star.className = i < count ? 'on' : '';
      star.textContent = '★';
      row.append(star);
    });
    return row;
  }

  // ── Start screen ───────────────────────────────────────────
  // data: { level (0 = nothing to continue), started, stars, all, streak,
  //         rooms: [{ en, jp, thumb, stars, all, rank, open }] }
  function home(data) {
    title('homeCard', 'FEED BOOHA');
    if (data.level) label($('startBtn'), 'CONTINUE', `Level ${data.level} つづきから`); else label($('startBtn'), 'PLAY', 'スタート');
    $('startOverBtn').hidden = !data.started;
    stats($('homeStats'), [[`★ ${data.stars}/${data.all}`, 'STARS', 'スター', 'gold'], [`×${data.streak}`, 'STREAK', 'れんぞく', 'pink']]);
    const rooms = $('homeRooms');
    rooms.replaceChildren();
    data.rooms.forEach((room, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'room-tile' + (room.open ? '' : ' is-locked');
      button.disabled = !room.open;
      button.style.backgroundImage = `url("${room.thumb}")`;
      const name = document.createElement('strong'), stars = document.createElement('em');
      if (room.open) {
        label(name, room.en, room.jp);
        stars.textContent = `★ ${room.stars}/${room.all}`;
        button.append(name, stars);
        if (room.stars) {
          const rank = document.createElement('b');
          rank.className = `rank-${room.rank.color}`;
          rank.textContent = room.rank.en;
          button.append(rank);
        }
        button.addEventListener('click', () => { on.ok(); on.openRoom(index); });
      } else {
        button.setAttribute('aria-label', 'Not open yet / まだはいれない');
        name.textContent = '?';
        button.append(name);
      }
      rooms.append(button);
    });
    show('homeCard');
  }

  function rankWords(box, rank) {
    const en = document.createElement('strong'), jp = document.createElement('span');
    en.textContent = rank.en; jp.textContent = rank.jp;
    box.className = `card-rank rank-${rank.color}`;
    box.replaceChildren(en, jp);
  }

  // ── Pause ──────────────────────────────────────────────────
  // data: { level, score, streak, risk: a rope is cut, so leaving loses the streak }
  function pause(data) {
    streakAtRisk = data.risk;
    title('pauseCard', 'PAUSE');
    stats($('pauseStats'), [[String(data.level), 'LEVEL', 'レベル', 'mint'], [data.score.toLocaleString('en-US'), 'SCORE', 'スコア', 'gold'], [`×${data.streak}`, 'STREAK', 'れんぞく', 'pink']]);
    show('pauseCard', 'resumeBtn');
  }
  const risky = (kind, yes) => { if (streakAtRisk) ask(kind, yes); else yes(); };

  // ── The end ────────────────────────────────────────────────
  // data: { stars, all, score, streak, rank, newBest }
  function end(data) {
    title('endCard', 'YOU FED BOOHA!');
    rankWords($('endRank'), data.rank);
    $('newBestBadge').hidden = !data.newBest;
    label($('endLine'), `★ ${data.stars} / ${data.all}   Score ${data.score}   Best streak ×${data.streak}`,
      data.stars < data.all ? `スターはあと${data.all - data.stars}こ！` : 'スターをぜんぶあつめたよ！');
    show('endCard', 'endMenuBtn');
  }

  // ── Room card ──────────────────────────────────────────────
  // data: { title, jp, stars, all, score (null to leave out), rank,
  //         items: [{ index, number, stars, open }], next: [en, jp], startOver }
  function room(data) {
    title('roomCard', data.title);
    $('roomCard').querySelector('.arc-jp').textContent = data.jp;
    rankWords($('roomRank'), data.rank);
    $('roomLine').textContent = `★ ${data.stars} / ${data.all}` + (data.score === null ? '' : `   Score ${data.score}`);
    const shelf = $('levelShelf');
    shelf.replaceChildren();
    shelf.style.setProperty('--columns', data.items.length > 6 ? 5 : 3);
    shelf.style.setProperty('--columns-wide', data.items.length > 6 ? 5 : 6);
    data.items.forEach(item => {
      const button = document.createElement('button'), number = document.createElement('strong');
      button.type = 'button';
      button.className = 'shelf-level' + (item.stars === 3 ? ' is-full' : '');
      button.disabled = !item.open;
      button.setAttribute('aria-label', `Level ${item.number}, ${item.stars} of 3 stars. Play again / もういちど`);
      number.textContent = String(item.number);
      button.append(number, starRow(item.stars));
      button.addEventListener('click', () => { on.ok(); on.pick(item.index); });
      shelf.append(button);
    });
    label($('nextBtn'), data.next[0], data.next[1]);
    $('roomStartOverBtn').hidden = !data.startOver;
    show('roomCard', 'nextBtn');
  }

  // ── A miss ─────────────────────────────────────────────────
  function miss(data) {
    title('missCard', data.saveFailed ? 'SAVE FAILED' : 'TRY AGAIN?');
    $('missCard').querySelector('.arc-jp').textContent = data.saveFailed ? 'ほぞんできなかったよ' : 'もういちど？';
    label($('retryBtn'), data.saveFailed ? 'SAVE AGAIN' : 'TRY AGAIN', data.saveFailed ? 'もういちど ほぞん' : 'もういちど');
    label($('continueBtn'), `HELPER ×${data.helpers}`, `たすけ ×${data.helpers}`);
    $('continueBtn').hidden = $('helperLine').hidden = data.helpers <= 0;
    missReplay = !!data.back;
    label($('backBtn'), missReplay ? 'BACK' : 'ROOMS', missReplay ? 'もどる' : 'へやを えらぶ');
    $('backBtn').hidden = false;
    show('missCard', 'retryBtn');
  }

  // ── Are you sure? ──────────────────────────────────────────
  const QUESTIONS = {
    startOver: { title: 'LEVEL 1?', jp: 'レベル1から？', line: ['Your stars and best score stay', 'スターと ベストスコアは のこるよ'], yes: ['START OVER', 'はじめから'], color: 'gold' },
    restart:   { title: 'START AGAIN?', jp: 'はじめから？', line: ['Your streak goes back to 0', 'れんぞくは 0に もどるよ'], yes: ['RESTART', 'はじめから'], color: 'gold' },
    rooms:     { title: 'STOP HERE?', jp: 'やめる？', line: ['Your streak goes back to 0', 'れんぞくは 0に もどるよ'], yes: ['ROOMS', 'へやを えらぶ'], color: 'gold' },
    exit:      { title: 'BYE BYE?', jp: 'おわる？', line: ['Your game is saved', 'ゲームは ほぞんされて いるよ'], yes: ['EXIT', 'おわる'], color: 'red' }
  };
  function ask(kind, yes) {
    const q = QUESTIONS[kind], card = $('askCard');
    title('askCard', q.title);
    card.querySelector('.arc-jp').textContent = q.jp;
    label(card.querySelector('.arc-note'), q.line[0], q.line[1]);
    label($('askYesBtn'), q.yes[0], q.yes[1]);
    $('askYesBtn').className = 'arc-btn arc-btn--' + q.color;
    answer = yes;
    cover('askCard', 'askNoBtn');
  }

  function help() { title('helpCard', 'HOW TO PLAY'); cover('helpCard', 'closeHelpBtn'); }

  function init(handlers) {
    on = handlers;
    const press = (id, sound, fn) => $(id).addEventListener('click', () => { on[sound](); fn(); });
    press('startBtn', 'ok', () => on.play());
    press('startOverBtn', 'tap', () => ask('startOver', on.startOver));
    press('roomStartOverBtn', 'tap', () => ask('startOver', on.startOver));
    press('exitBtn', 'tap', () => on.exit());            // nothing is lost from here
    press('soundBtn', 'tap', () => on.sound());
    press('resumeBtn', 'ok', () => on.resume());
    press('restartBtn', 'tap', () => risky('restart', on.restart));
    press('menuBtn', 'tap', () => risky('rooms', on.home));
    press('pauseSoundBtn', 'tap', () => on.sound());
    press('pauseHelpBtn', 'tap', help);
    press('pauseExitBtn', 'tap', () => ask('exit', on.exit));
    press('nextBtn', 'ok', () => on.next());
    press('endMenuBtn', 'ok', () => on.home());
    press('endAgainBtn', 'tap', () => ask('startOver', on.startOver));
    press('retryBtn', 'ok', () => on.retry());
    press('continueBtn', 'ok', () => on.helper());
    press('backBtn', 'tap', () => missReplay ? on.next() : on.home());
    press('helpBtn', 'tap', () => { if (open !== 'helpCard') help(); });
    press('closeHelpBtn', 'ok', uncover);
    press('askNoBtn', 'ok', uncover);
    press('askYesBtn', 'tap', () => { const yes = answer; hide(); yes(); });
    $('homeBooha').addEventListener('click', () => {
      const booha = $('homeBooha');
      on.boo();
      booha.classList.remove('is-boo'); void booha.offsetWidth; booha.classList.add('is-boo');
    });
  }

  // Escape: closes Ask or Help. False when neither is open.
  function back() {
    if (open !== 'askCard' && open !== 'helpCard') return false;
    uncover();
    return true;
  }

  window.ArcadeMenu.keepFocus(() => open && $(open));
  window.FeedCards = { init, home, pause, back, room, end, miss, ask, help, hide, isOpen: () => !!open, current: () => open };
})();
