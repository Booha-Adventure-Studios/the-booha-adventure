/* Booha Destruction: the menus and the bar on top. The markup is in
   booha_destruction.html, the look in theme/arcade-menu.css (shared
   with the other arcade games) and theme/destruction.css.

   One card at a time: home, room, win, miss, pause, help, meet (a new ghost),
   boohas (all ten), end (the ending: once every level is cleared, and again with
   all the stars; then it can be opened from home). 
   Help, ask (leaving a level) and boohas open over another card and give it back.
   The engine says what happened (win, miss, goals...) and is told what was
   pressed through init({ play, retry, skip, resume, home, pause, select, ... }). */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const IDS = ['homeCard', 'roomCard', 'winCard', 'missCard', 'pauseCard', 'askCard', 'helpCard', 'meetCard', 'boohasCard', 'endCard'];
  const GAME = 'booha_destruction', Menu = window.ArcadeMenu, label = Menu.label;
  const GOALS = [
    { en: 'Knock it all down', jp: 'ぜんぶ たおす' },
    { en: 'Save one Booha',    jp: 'ブーハーを ひとり のこす' },
    { en: 'Gold on first shot', jp: '1かいめで きんの ブロック' }
  ];
  const RANKS = [
    { title: 'CRACKED IT!',  jp: 'やったね！' },
    { title: 'SMASHED IT!',  jp: 'すごい！' },
    { title: 'TOTAL WRECK!', jp: 'かんぺき！' }
  ];
  let on = {}, open = null, under = null, focusBefore = null, timers = [], shownRoom = 0, goalState = '';

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };
  function picture(src, className) { const img = el('img', className); img.src = src; img.alt = ''; img.draggable = false; return img; }

  const title = (card, text) => Menu.title($(card).querySelector('.arc-title'), text, GAME);
  function starRow(count) {
    const row = el('span', 'star-row');
    [0, 1, 2].forEach(i => row.append(el('i', i < count ? 'on' : '', '★')));
    return row;
  }

  function show(id, focusId) {
    timers.forEach(clearTimeout); timers = [];
    IDS.forEach(other => { $(other).hidden = other !== id; });
    open = id;
    document.body.classList.toggle('has-card', !!id);
    if (focusId) later(0, () => $(focusId).focus({ preventScroll: true }));
  }
  function later(ms, fn) { timers.push(setTimeout(fn, ms)); }
  function hide() { under = null; show(null); }
  function cover(id, focusId) { if (id !== open) { under = open; focusBefore = document.activeElement; show(id, focusId); } }
  function uncover() { const back = under; under = null; show(back); focusBefore?.focus({ preventScroll: true }); }
  // Escape: closes what lies over another card. False when nothing does.
  function back() { if (!under) return false; uncover(); return true; }

  const stars = () => [`★ ${on.save.stars()}/${on.levels.length * 3}`, 'STARS', 'スター', 'gold'];

  // ── Start screen ───────────────────────────────────────────
  function home() {
    const save = on.save, next = save.current();
    title('homeCard', 'BOOHA DESTRUCTION');
    if (save.started()) label($('startBtn'), 'CONTINUE', `つづき：レベル ${next + 1}`); else label($('startBtn'), 'PLAY', 'スタート');
    Menu.stats($('homeStats'), [stars()]);
    $('endingBtn').hidden = !save.allCleared();
    const box = $('homeRooms');
    box.replaceChildren();
    on.rooms.forEach((room, index) => {
      const mine = on.levels.filter(l => l.room === index), first = on.levels.indexOf(mine[0]);
      const opened = save.isOpen(first), got = mine.reduce((n, l) => n + save.starsIn(save.goals(l.id)), 0);
      const button = el('button', 'room-tile' + (opened ? '' : ' is-locked'));
      button.type = 'button';
      button.disabled = !opened;
      button.style.backgroundImage = `url("${room.thumb}")`;
      const name = el('strong');
      if (opened) {
        label(name, room.en, room.jp);
        button.append(name, el('em', '', `★ ${got} / ${mine.length * 3}`));
        button.addEventListener('click', () => { on.sound('confirm'); roomCard(index); });
      } else {
        name.textContent = '?';
        button.setAttribute('aria-label', 'Not open yet / まだ はいれない');
        button.append(name);
      }
      box.append(button);
    });
    show('homeCard');
  }

  // ── A room and its six levels ──────────────────────────────
  function roomCard(index) {
    const room = on.rooms[index], save = on.save;
    shownRoom = index;
    title('roomCard', room.en);
    $('roomJp').textContent = room.jp;
    on.preview(index);
    const shelf = $('levelShelf');
    shelf.replaceChildren();
    on.levels.forEach((level, i) => {
      if (level.room !== index) return;
      const got = save.starsIn(save.goals(level.id)), opened = save.isOpen(i);
      const button = el('button', 'shelf-level' + (got === 3 ? ' is-full' : '') + (level.boss ? ' is-boss' : '') + (opened && !got ? ' is-next' : ''));
      button.type = 'button';
      button.disabled = !opened;
      button.setAttribute('aria-label', opened ? `Level ${i + 1}, ${got} of 3 stars` : `Level ${i + 1}, not open yet`);
      button.append(el('strong', '', String(i + 1)), starRow(got));
      if (level.boss) button.append(el('small', '', 'BOSS'));
      button.addEventListener('click', () => { on.sound('confirm'); start(i); });
      shelf.append(button);
    });
    [['prevRoomBtn', index - 1], ['nextRoomBtn', index + 1]].forEach(([id, to]) => {
      const first = on.levels.findIndex(l => l.room === to);
      $(id).disabled = first < 0 || !save.isOpen(first);
    });
    show('roomCard');
  }
  function start(index) { on.play(index); }

  function goalRow(goal, state) {
    const row = el('li', `goal is-${state}`), words = el('span');
    label(words, goal.en, goal.jp);
    row.append(el('i', '', '★'), words);
    return row;
  }

  // ── After a win ────────────────────────────────────────────
  // data: { number, earned, before, now, last, all, perfect, stars, roomOpened }; earned,
  // before and now hold one bit for each goal.
  function win(data) {
    const got = on.save.starsIn(data.earned);
    title('winCard', data.all ? 'ALL FLAT!' : RANKS[got - 1].title);
    $('winJp').textContent = data.all ? 'ぜんぶの タワーを こわした！' : RANKS[got - 1].jp;
    const list = $('winGoals');
    list.replaceChildren();
    GOALS.forEach((goal, i) => {
      const bit = 1 << i, now = data.earned & bit, had = data.before & bit;
      const row = goalRow(goal, now ? 'wait' : had ? 'yes' : 'no');
      if (now && !had) row.append(el('b', '', 'NEW'));
      else if (had && !now) row.append(el('b', 'is-kept', 'GOT IT'));
      list.append(row);
    });
    const news = $('winNews');
    news.hidden = !data.roomOpened;
    if (data.roomOpened) label(news, `New room: ${data.roomOpened.en}`, `あたらしい へや：${data.roomOpened.jp}`);
    const ending = data.all || data.perfect;
    if (data.last && !ending) label($('nextBtn'), 'ROOMS', 'へやを えらぶ'); else label($('nextBtn'), 'NEXT', 'つぎへ');
    $('nextBtn').onclick = () => { on.sound('confirm'); if (ending) end(); else if (data.last) on.home(); else start(data.number); };
    show('winCard', 'nextBtn');
    if (data.roomOpened) later(1700, () => on.sound('unlock'));
    // The stars slam down one by one. (Booked after show(), which clears timers.)
    let n = 0;
    Array.from(list.children).forEach((row, i) => {
      if (!(data.earned & (1 << i))) return;
      const place = n++;
      later(350 + place * 380, () => { row.className = 'goal is-yes is-slam'; on.sound('star', { i: place }); });
    });
  }

  // ── After a miss ───────────────────────────────────────────
  function miss(data) {
    label($('retryBtn'), data.saveFailed ? 'SAVE AGAIN' : 'TRY AGAIN', data.saveFailed ? 'もういちど ほぞん' : 'もういちど');
    if (data.saveFailed) {
      title('missCard', 'SAVE FAILED');
      $('missJp').textContent = 'ほぞんできなかったよ';
      $('missFill').style.width = '100%';
      label($('missLine'), 'Try saving your stars again', 'もういちど ほぞんしてね');
      $('skipBtn').hidden = true;
      show('missCard', 'retryBtn');
      return;
    }
    label($('skipBtn'), data.skipSaveFailed ? 'SAVE SKIP' : 'SKIP FOR NOW', data.skipSaveFailed ? 'もういちど ほぞん' : 'あとで やる');
    title('missCard', data.skipSaveFailed ? 'SAVE FAILED' : data.blocks <= 2 ? 'SO CLOSE!' : 'TRY AGAIN?');
    $('missJp').textContent = data.skipSaveFailed ? 'ほぞんできなかったよ' : data.blocks <= 2 ? 'おしい！ もういちど？' : 'もういちど？';
    $('missFill').style.width = `${data.pct}%`;
    label($('missLine'), data.blocks === 1 ? '1 block left' : `${data.blocks} blocks left`, `のこり ${data.blocks}こ`);
    $('skipBtn').hidden = !data.skip;
    show('missCard', 'retryBtn');
  }

  // ── Ghosts ─────────────────────────────────────────────────
  function ghostTile(ghost, known) {
    const tile = el('li', 'ghost-tile' + (known ? '' : ' is-unknown')), name = el('strong'), trick = el('span');
    tile.append(picture(ghost.thumb));
    if (known) { label(name, ghost.name, ghost.jpName); label(trick, ghost.trick, ghost.trickJP); tile.append(name, trick); }
    else { name.textContent = '?'; tile.append(name); }
    return tile;
  }
  // Also introduces new kinds of block.
  function meet(ghosts, then, blocks) {
    title('meetCard', blocks ? (ghosts.length > 1 ? 'NEW BLOCKS!' : 'NEW BLOCK!') : ghosts.length > 1 ? 'YOUR BOOHAS!' : 'NEW BOOHA!');
    $('meetList').classList.toggle('is-blocks', !!blocks);
    $('meetList').replaceChildren(...ghosts.map(g => ghostTile(g, true)));
    $('meetBtn').onclick = () => { on.sound('confirm'); then(); };
    show('meetCard', 'meetBtn');
  }
  function boohas() {
    title('boohasCard', 'MY BOOHAS');
    $('boohasList').replaceChildren(...on.roster.map(g => ghostTile(g, on.save.hasMet(g.id))));
    cover('boohasCard', 'closeBoohasBtn');
  }

  // ── The ending ─────────────────────────────────────────────
  // All ten jump on one by one and shout their line, then take a bow together.
  // Tapping one makes it do it again.
  function end() {
    const save = on.save, full = save.allStars();
    title('endCard', full ? 'PERFECT CREW!' : 'YOU DID IT!');
    label($('endLine'), `${on.levels.length} towers. All flat!`, 'タワーを ぜんぶ こわした！');
    label($('endStars'), `★ ${save.stars()} / ${on.levels.length * 3}`, full ? 'スターも ぜんぶ！ かんぺき！' : 'スターを ぜんぶ あつめよう！');
    const crew = $('endCrew'), jump = ghost => { ghost.classList.remove('is-boo'); void ghost.offsetWidth; ghost.classList.add('is-boo'); };
    const ghosts = on.roster.map((g, i) => {
      const button = el('button', 'crew-ghost is-off');
      button.type = 'button'; button.setAttribute('aria-label', `${g.name} / ${g.jpName}`);
      button.append(el('span', '', g.says), picture(g.thumb));
      button.addEventListener('click', () => { on.sound('shout', { who: g.id, x: 200 + i * 98 }); jump(button); });
      return button;
    });
    crew.replaceChildren(...ghosts);
    $('endCard').classList.remove('is-done');
    on.preview(on.rooms.length - 1);
    show('endCard');
    on.sound('start');
    ghosts.forEach((ghost, i) => later(500 + i * 520, () => { ghost.classList.remove('is-off'); on.sound('shout', { who: on.roster[i].id, x: 200 + i * 98 }); jump(ghost); }));
    later(500 + ghosts.length * 520 + 350, () => {
      $('endCard').classList.add('is-done');
      ghosts.forEach(jump); on.sound('finale');
      $('endBtn').focus({ preventScroll: true });
    });
  }
  function paper() {                             // the falling paper, made once
    $('endPaper').replaceChildren(...Array.from({ length: 26 }, (_, i) => {
      const bit = el('i');
      bit.style.cssText = `color:${Menu.COLORS[GAME][i % 6]};left:${(i * 37 + 4) % 100}%;animation-delay:${-(i * 0.73 % 5)}s;animation-duration:${4 + i * 0.37 % 3}s`;
      return bit;
    }));
  }

  // ── While playing ──────────────────────────────────────────
  function play(data) {
    hide();
    $('levelNumber').textContent = String(data.number);
    goalState = '';
    hint(!!data.hint);
  }
  // states: 'maybe', 'yes' or 'no' for each goal; pct of the tower that is down.
  function goals(states, pct) {
    const now = states.join() + Math.floor(pct);
    if (now === goalState) return;
    goalState = now;
    Array.from($('goalBar').children).forEach((node, i) => { node.className = `goal is-${states[i]}`; });
    $('downFill').style.width = `${pct}%`;
  }
  function ghosts(list, selected) {
    const box = $('ghostBar');
    box.replaceChildren(...list.map(g => {
      const button = el('button', 'ghost-pick' + (g.index === selected && g.left ? ' is-on' : ''));
      button.type = 'button';
      button.disabled = !g.left;
      button.setAttribute('aria-label', `${g.name}, ${g.left} left`);
      button.append(picture(g.thumb), el('b', '', `×${g.left}`));
      button.addEventListener('click', () => on.select(g.index));
      return button;
    }));
  }
  function hint(visible) { $('pullHint').hidden = !visible; }
  function pause(data) {
    title('pauseCard', 'PAUSE');
    Menu.stats($('pauseStats'), [[String(data.number), 'LEVEL', 'レベル', 'mint'], stars()]);
    show('pauseCard', 'resumeBtn');
  }

  function resume() { if (on.resume()) hide(); }

  function setRoom(room) {
    const box = $('roomBackdrop'), art = `url("${room.art}")`;
    if (box.dataset.room === room.id) return;
    box.dataset.room = room.id;
    box.style.backgroundImage = art;
    box.classList.remove('room-in'); void box.offsetWidth; box.classList.add('room-in');
  }
  function sound(isOn) {
    Menu.sound($('homeSoundBtn'), $('pauseSoundBtn'), isOn);
  }

  let answer = null;
  function ask(text, jp, yes, yesJp, color, action) {
    title('askCard', text);
    $('askCard').querySelector('.arc-jp').textContent = jp;
    label($('askYesBtn'), yes, yesJp);
    $('askYesBtn').className = 'arc-btn arc-btn--' + color;
    answer = action;
    cover('askCard', 'askNoBtn');
  }

  function init(handlers) {
    on = handlers;
    const press = (id, kind, fn) => $(id).addEventListener('click', () => { if (kind) on.sound(kind); fn(); });
    press('startBtn', 'confirm', () => start(on.save.current()));
    press('boohasBtn', 'click', boohas);
    press('homeHelpBtn', 'click', () => help());
    press('exitBtn', 'click', () => on.exit());
    press('endingBtn', 'confirm', end);
    press('endBtn', 'confirm', () => on.home());
    paper();
    press('homeSoundBtn', '', () => on.mute());
    press('pauseSoundBtn', '', () => on.mute());
    press('pauseExitBtn', 'click', () => ask('BYE BYE?', 'おわる？', 'EXIT', 'おわる', 'red', on.exit));
    press('askNoBtn', 'confirm', uncover);
    press('askYesBtn', 'click', () => { const action = answer; uncover(); action?.(); });
    press('pauseBtn', 'click', () => on.pause());
    press('roomBackBtn', 'click', () => on.home());
    press('prevRoomBtn', 'click', () => roomCard(shownRoom - 1));
    press('nextRoomBtn', 'click', () => roomCard(shownRoom + 1));
    press('winAgainBtn', 'click', () => on.retry());
    press('winRoomsBtn', 'click', () => on.home());
    press('retryBtn', 'confirm', () => on.retry());
    press('skipBtn', 'click', () => on.skip());
    press('missRoomsBtn', 'click', () => on.home());
    press('resumeBtn', 'confirm', resume);
    press('restartBtn', 'click', () => ask('RESTART?', 'はじめから？', 'RESTART', 'はじめから', 'gold', on.retry));
    press('pauseHelpBtn', 'click', () => help());
    press('pauseRoomsBtn', 'click', () => ask('BACK TO ROOMS?', 'へやに もどる？', 'ROOMS', 'へやを えらぶ', 'gold', on.home));
    press('closeHelpBtn', 'confirm', uncover);
    press('closeBoohasBtn', 'confirm', uncover);
    $('homeBooha').addEventListener('click', () => {
      const ghost = $('homeBooha');
      on.sound('shout', { who: 'booha', x: 640 });
      ghost.classList.remove('is-boo'); void ghost.offsetWidth; ghost.classList.add('is-boo');
    });
    ['goalBar', 'roomGoals', 'helpGoals'].forEach(id => $(id).replaceChildren(...GOALS.map(goal => goalRow(goal, id === 'goalBar' ? 'maybe' : 'yes'))));
    $('goalBar').children[0].append(el('u', '')); $('goalBar').children[0].lastChild.id = 'downFill';
    document.addEventListener('contextmenu', e => e.preventDefault());
  }
  function help() { title('helpCard', 'HOW TO PLAY'); cover('helpCard', 'closeHelpBtn'); }

  Menu.keepFocus(() => open && $(open));
  window.DestructionCards = {
    init, home, room: roomCard, win, miss, meet, pause, resume, back, play, goals, ghosts, hint, setRoom, sound, help, end,
    fit(scale) { document.documentElement.style.setProperty('--u', `${scale}px`); },
    current: () => open, GOALS
  };
})();
