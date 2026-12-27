/* The Maze's week card: opens when Booha reaches a week's light.

   One PLAY button for the student's class. The class is the one chosen in the
   Hub (js/core/curriculum.js); changing it here changes it there too.
     This week: the nine games, lit as they are cleared.
     Last and next week: practice. Practiced games are counted by themselves
     (js/core/practice-week.js) and never touch this week.

   maze.html says which week, and where to go:
     BoohaMazeWeekCard.show({ kind: 'this' | 'last' | 'next', start, end,
       slug: curr => 'pb_dec_w4', onPlay: curr => {} })
   Styles: theme/maze-week-card.css. */
(function () {
  'use strict';

  const CLASSES = [
    { code: 'pb', jp: 'プレブー', en: 'Pre-Boo', art: 'assets/img/pre-boo.webp' },
    { code: 'br', jp: 'ブーリキュラム', en: 'Boo-riculum', art: 'assets/img/boo-tree.webp' },
    { code: 'bc', jp: 'ブーコンティニュアム', en: 'Boo-continuum', art: 'assets/img/cont-tree.webp' },
  ];
  const TITLES = {
    this: ['THIS WEEK', '今週のブーハー'],
    last: ['LAST WEEK', '先週の練習'],
    next: ['NEXT WEEK', '来週の練習'],
  };
  const NINE = 9;

  const card = document.getElementById('cpPopup');
  const scrim = document.getElementById('cpScrim');
  let week = null, chosen = null, menuOpen = false, returnFocus = null;

  const isOpen = () => card.classList.contains('show');
  const code = () => {
    const saved = window.BoohaCurriculum && window.BoohaCurriculum.get();
    return saved || chosen || 'pb';
  };

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  function button(cls, onClick) {
    const node = el('button', cls);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  }
  function classRow(node, c) {
    const img = el('img');
    img.src = c.art; img.alt = ''; img.draggable = false;
    const name = el('span', 'mwc-class-name', c.jp);
    name.appendChild(el('small', '', c.en));
    node.append(img, name);
    return node;
  }

  // How many of the nine are cleared (this week) or practiced (other weeks).
  function count(curr) {
    try {
      if (week.kind === 'this') return Math.min(NINE, window.BoohaAdventure.scores.weeklyCompletedFor(curr) || 0);
      const done = window.BoohaPracticeWeek.results(week.slug(curr));
      return Math.min(NINE, Object.keys(done).filter(id => id.startsWith(`${curr}:`)).length);
    } catch (_) { return 0; }
  }

  function day(key, lang) {
    return new Date(`${key}T12:00:00Z`).toLocaleDateString(lang, lang === 'en-US'
      ? { month: 'short', day: 'numeric', timeZone: 'UTC' } : { month: 'numeric', day: 'numeric', timeZone: 'UTC' });
  }

  function draw(focus) {
    const curr = code();
    const now = CLASSES.find(c => c.code === curr) || CLASSES[0];
    const practice = week.kind !== 'this';
    const n = count(now.code);
    card.classList.toggle('is-practice', practice);

    const close = button('mwc-close', dismiss);
    close.setAttribute('aria-label', 'とじる / Close');
    close.textContent = '✕';

    const head = el('div', 'mwc-head');
    const title = el('h2', 'mwc-title', TITLES[week.kind][0]);
    title.id = 'cpPopupTitle';
    head.append(title, el('p', 'mwc-jp', TITLES[week.kind][1]),
      el('p', 'mwc-dates', `${day(week.start, 'en-US')} – ${day(week.end, 'en-US')}`),
      el('p', 'mwc-dates-jp', `${day(week.start, 'ja-JP')}–${day(week.end, 'ja-JP')}`));

    const pick = el('div', 'mwc-class');
    const toggle = classRow(button('mwc-class-now', () => { menuOpen = !menuOpen; say('choose'); draw('toggle'); }), now);
    toggle.appendChild(el('span', 'mwc-change', menuOpen ? 'とじる ▴' : 'かえる ▾'));
    toggle.setAttribute('aria-expanded', String(menuOpen));
    toggle.setAttribute('aria-label', `${now.en}. クラスを かえる / Change class`);
    pick.appendChild(toggle);
    if (menuOpen) {
      const menu = el('div', 'mwc-menu');
      CLASSES.forEach(c => {
        const row = classRow(button('mwc-class-row', () => choose(c.code)), c);
        if (c.code === now.code) row.setAttribute('aria-current', 'true');
        menu.appendChild(row);
      });
      pick.appendChild(menu);
    }

    const games = el('div', 'mwc-games');
    const pips = el('div', 'mwc-pips');
    pips.setAttribute('role', 'img');
    pips.setAttribute('aria-label', practice ? `${n} of 9 games practiced` : `${n} of 9 games cleared`);
    for (let i = 0; i < NINE; i++) pips.appendChild(el('i', i < n ? 'on' : ''));
    games.append(pips);
    if (practice) {
      games.append(el('p', '', n ? `${n} of 9 practiced` : 'Practice as much as you like.'), el('p', 'mwc-small', '何回でも練習できます。'));
    } else if (n >= NINE) {
      games.append(el('p', '', 'All nine are clear!'), el('p', 'mwc-small', 'ぜんぶ クリア！'));
    } else {
      games.append(el('p', '', `${n} of 9 games`), el('p', 'mwc-small', `あと ${NINE - n}ゲーム！`));
    }

    const play = button('mwc-play', () => { if (isOpen() && week) { const go = week.onPlay; hide(); go(now.code); } });
    play.append(el('b', '', practice ? 'PRACTICE' : 'PLAY'), el('small', '', practice ? 'れんしゅう' : 'あそぶ'));

    card.replaceChildren(close, head, pick, games, play);
    const target = focus === 'toggle' ? toggle : focus === 'play' ? play : null;
    if (target) target.focus({ preventScroll: true });
  }

  function choose(next) {
    menuOpen = false;
    chosen = next;
    say('choose');
    // Saved for the student, so the Hub, Blitz and the Daily Check follow.
    if (window.BoohaCurriculum) window.BoohaCurriculum.set(next);
    draw('toggle');
  }

  function show(options) {
    week = options;
    menuOpen = false;
    if (!isOpen()) returnFocus = document.activeElement;
    draw();
    scrim.classList.add('show');
    card.classList.remove('show'); void card.offsetWidth;   // restart the entrance
    card.classList.add('show');
    draw('play');
  }

  const say = name => { if (window.BoohaMazeMusic) window.BoohaMazeMusic.sound(name); };
  // The student closes it. hide() is for leaving and for other cards: no sound.
  function dismiss() {
    if (!isOpen()) return;
    say('close');
    hide();
  }
  function hide() {
    if (!isOpen()) return;
    card.classList.remove('show');
    scrim.classList.remove('show');
    if (returnFocus && returnFocus.isConnected && returnFocus !== document.body) returnFocus.focus({ preventScroll: true });
    returnFocus = null;
  }

  scrim.addEventListener('click', dismiss);
  document.addEventListener('keydown', event => {
    if (!isOpen()) return;
    if (event.key === 'Escape') { event.preventDefault(); dismiss(); return; }
    if (event.key !== 'Tab') return;
    const stops = [...card.querySelectorAll('button')];
    const at = stops.indexOf(document.activeElement);
    if (event.shiftKey ? at <= 0 : at === stops.length - 1 || at < 0) {
      event.preventDefault();
      stops[event.shiftKey ? stops.length - 1 : 0].focus();
    }
  });
  // Back from a game the card opens before the save is ready: fill it in then.
  ['booha:ready', 'booha:syncReady', 'booha:weeklyReset'].forEach(name =>
    document.addEventListener(name, () => { if (isOpen()) draw(); }));

  window.BoohaMazeWeekCard = Object.freeze({ show, hide, isOpen });
})();
