/* Feed Booha: everything that covers the game. The start screen, the room card,
   the end, a miss, "are you sure?" and how to play. The markup is in feed_booha.html, the
   look in theme/feed_theme_1.css.

   One card at a time. Ask and Help open over another card and give it back when
   they close. The engine passes in what to show and gets told what was pressed:
   init({ play, startOver, exit, next, home, retry, helper, pick, openRoom, boo, tap, ok }). */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const IDS = ['homeCard', 'roomCard', 'endCard', 'missCard', 'askCard', 'helpCard'];
  const TITLE_COLORS = ['gold', 'pink', 'mint', 'blue', 'orange', 'lilac'];
  let on = {}, open = null, under = null, answer = null, focusBefore = null;

  // Big letters that drop in one after another and keep bobbing.
  function title(card, text) {
    const box = $(card).querySelector('.pop-title');
    box.setAttribute('aria-label', text);
    box.replaceChildren();
    let n = 0;
    text.split(' ').forEach(word => {
      const group = document.createElement('span');
      group.className = 'pop-word';
      Array.from(word).forEach(letter => {
        const el = document.createElement('span');
        el.className = `pop-letter is-${TITLE_COLORS[n % TITLE_COLORS.length]}`;
        el.textContent = letter;
        el.style.setProperty('--n', n++);
        group.append(el);
      });
      box.append(group);
    });
  }
  function label(el, en, jp) {
    const small = document.createElement('small');
    small.textContent = jp;
    el.replaceChildren(document.createTextNode(en), small);
  }

  function show(id, focusId) {
    IDS.forEach(other => { $(other).hidden = other !== id; });
    open = id;
    document.body.classList.toggle('is-home', id === 'homeCard');
    document.body.classList.toggle('has-card', !!id);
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
    label($('homeStats'), `★ ${data.stars} / ${data.all}   Best streak ×${data.streak}`, `ベストれんぞく ×${data.streak}`);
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
    $('roomCard').querySelector('.card-jp').textContent = data.jp;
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
    title('missCard', 'TRY AGAIN?');
    label($('continueBtn'), `Helper ×${data.helpers}`, `たすけ ×${data.helpers}`);
    $('continueBtn').hidden = $('helperLine').hidden = data.helpers <= 0;
    $('backBtn').hidden = !data.back;
    show('missCard', 'retryBtn');
  }

  // ── Are you sure? ──────────────────────────────────────────
  const QUESTIONS = {
    startOver: { title: 'LEVEL 1?', jp: 'レベル1から？', line: ['Your stars and best score stay', 'スターとベストスコアはのこるよ'], yes: ['Start over', 'はじめから'] },
    exit:      { title: 'BYE BYE?', jp: 'おわる？',      line: ['Your game is saved', 'ゲームはほぞんされているよ'],       yes: ['Exit', 'おわる'] }
  };
  function ask(kind, yes) {
    const q = QUESTIONS[kind], card = $('askCard');
    title('askCard', q.title);
    card.querySelector('.card-jp').textContent = q.jp;
    label(card.querySelector('.card-line'), q.line[0], q.line[1]);
    label($('askYesBtn'), q.yes[0], q.yes[1]);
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
    press('exitBtn', 'tap', () => ask('exit', on.exit));
    press('nextBtn', 'ok', () => on.next());
    press('endMenuBtn', 'ok', () => on.home());
    press('endAgainBtn', 'tap', () => ask('startOver', on.startOver));
    press('retryBtn', 'ok', () => on.retry());
    press('continueBtn', 'ok', () => on.helper());
    press('backBtn', 'tap', () => on.next());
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

  window.FeedCards = { init, home, room, end, miss, ask, help, hide, isOpen: () => !!open, current: () => open };
})();
