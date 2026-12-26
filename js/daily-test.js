/* ═══════════════════════════════════════════════════════════════════════
   daily-test.js — the Daily Test ("Already know it?"). First screen only.
   Ten questions from this week's 45 cards. One miss ends it; a perfect test
   finishes today's Daily Check at 100%.

   Opens after three real Daily Checks this week in the student's class: three
   checks show all 45 cards, so everything has been read and said once.
   One try a day, used up when the first question is answered. So opening it
   by accident costs nothing, and closing it halfway does.

   The questions themselves run on the check's own quiz (js/daily-check.js):
   same screens, sounds, mashing rules and broken-clip handling.

   Saved in meta.dailyCheckEvents: 'test_start' (first answer right) and
   'test_miss' ({ n: question number, type, card: card number }). A pass is meta.checkIn[day] with
   test:true. The day is the one the test was opened on, even past midnight.
   ═══════════════════════════════════════════════════════════════════════ */
window.BoohaDailyTest = (function () {
  'use strict';

  const CHECKS_FIRST = 3;
  const LENGTH = 10;
  // How many of each type, and how many of those are listening.
  const PLAN = [
    { type: 'vocab', count: 4, listen: 2 },
    { type: 'sentences', count: 3, listen: 1 },
    { type: 'questions', count: 3, listen: 1 }
  ];
  const DAY_MS = 86400000;
  const DC = () => window.BoohaDailyCheck;
  const daysBetween = (from, to) => Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / DAY_MS);

  function triedOn(day) {
    return DC().events(day).some(ev => ev.type === 'test_start' || ev.type === 'test_miss');
  }

  /* What the first screen shows:
       { state: 'open' }              the button
       { state: 'waiting', left: 2 }  "opens after 2 more checks"; left 0 = tomorrow
       { state: 'none' }              nothing: tried, passed, or not possible this week */
  function status() {
    const none = { state: 'none' };
    if (!window.BOOHA_READY || !DC()) return none;
    const day = DC().todayKey(), curr = DC().knownCurr();
    if (!day || !curr) return none;
    const weekStart = DC().weekInfo().weekStart;
    const before = DC().dealPosition(curr, weekStart, day);
    const done = DC().isDoneToday();
    if (before >= CHECKS_FIRST) return !done && !triedOn(day) ? { state: 'open' } : none;
    // Today's check, once done, counts from tomorrow.
    const tomorrow = new Date(Date.parse(day + 'T00:00:00Z') + DAY_MS).toISOString().slice(0, 10);
    const left = CHECKS_FIRST - (done ? DC().dealPosition(curr, weekStart, tomorrow) : before);
    // Never promise a test that this week has no days left for.
    const daysLeft = 7 - daysBetween(weekStart, day) - (done ? 1 : 0);
    return left < daysLeft ? { state: 'waiting', left } : none;
  }

  /* Ten questions fixed by the day, the class and the week. Each type's cards
     are shuffled once for the week, and each weekday starts further along, so
     tests on different days repeat as little as they can. */
  function build(content) {
    const { makeQuizItem, seededShuffle } = DC();
    const seed = ['test', content.week.occurrenceKey, content.curr].join('|');
    const dayIndex = daysBetween(content.week.weekStart, content.day);
    const items = [];
    PLAN.forEach(part => {
      const cards = content.sets[part.type];
      const deck = seededShuffle(cards, seed + '|' + part.type);
      const start = deck.length ? (dayIndex * part.count) % deck.length : 0;
      const picked = [];
      for (const card of deck.slice(start).concat(deck.slice(0, start))) {
        if (picked.length === part.count) break;
        const q = makeQuizItem(content.curr, card, cards, part.type, [seed, content.day, part.type, card.n].join('|'));
        if (q) picked.push(q);
      }
      picked.filter(q => q.mp3).slice(0, part.listen).forEach(q => { q.mode = 'listen'; });
      items.push(...picked);
    });
    if (items.length !== LENGTH) throw new Error(`daily test: ${items.length} questions`);
    return seededShuffle(items, seed + '|' + content.day + '|order');
  }

  /* ── The two cards (theme/index-start.css) ───────────────────────────── */
  function card({ id, title, lines, main, second, onClose }) {
    if (document.getElementById(id)) return;
    const previousFocus = document.activeElement;
    const inertBehind = Array.from(document.body.children)
      .filter(el => el.tagName !== 'SCRIPT' && !el.inert);
    const root = document.createElement('div');
    root.id = id; root.className = 'dcConfirm';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', id + 'Title');
    const box = document.createElement('div'); box.className = 'dcConfirmCard';
    const head = document.createElement('h2');
    head.id = id + 'Title'; head.className = 'dcConfirmHead hubHeading'; head.textContent = title;
    box.appendChild(head);
    lines.forEach(([cls, phrases]) => {
      const p = document.createElement('p'); p.className = cls;
      phrases.forEach((text, i) => {
        const span = document.createElement('span'); span.className = 'nw'; span.textContent = text;
        if (i) p.appendChild(document.createTextNode(' '));
        p.appendChild(span);
      });
      box.appendChild(p);
    });
    const acts = document.createElement('div'); acts.className = 'dcConfirmActs';
    let closed = false;
    const close = then => {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      root.remove();
      inertBehind.forEach(el => { el.inert = false; });
      if (previousFocus?.isConnected) previousFocus.focus();
      then();
    };
    const onKey = e => {
      if (e.key === 'Escape') { e.preventDefault(); close(onClose); }
      if (e.key === 'Tab') {
        e.preventDefault();
        (document.activeElement === main.el ? second.el : main.el).focus();
      }
    };
    [[main, 'startMain'], [second, 'startSecond']].forEach(([b, cls]) => {
      const button = document.createElement('button'); button.type = 'button'; button.className = cls;
      [['startEn', b.en], ['startJp', b.jp]].forEach(([c, text]) => {
        const span = document.createElement('span'); span.className = c; span.textContent = text;
        button.appendChild(span);
      });
      button.addEventListener('click', () => close(b.run));
      acts.appendChild(button);
      b.el = button;
    });
    box.appendChild(acts); root.appendChild(box);
    inertBehind.forEach(el => { el.inert = true; });
    document.body.appendChild(root);
    document.addEventListener('keydown', onKey);
    main.el.focus();
  }

  /* opts: { onPass, onCheck, onHub, onCancel, onSound(name) } */
  function open(opts) {
    if (status().state !== 'open') { opts.onCancel(); return; }
    const sound = name => { if (opts.onSound) opts.onSound(name); };
    sound('popupOpen');
    card({
      id: 'dtStart', title: 'Daily Test',
      lines: [
        ['dcConfirmTitle', ['１０もん ぜんぶ', 'せいかいで クリア！']],
        ['dcConfirmJp', ['１もん まちがえたら', 'おわり。', 'テストは', '１にち １かい だけ。']],
        ['dcConfirmEn', ['10 questions.', 'One miss ends the test.', 'One try a day.']]
      ],
      main: { en: 'Start', jp: 'はじめる', run: () => { sound('mischiefReward'); start(opts); } },
      second: { en: 'Not now', jp: 'あとで', run: () => { sound('popupClose'); opts.onCancel(); } },
      onClose: opts.onCancel
    });
  }

  function start(opts) {
    // Still open? The card may have been left on the screen past midnight.
    if (status().state !== 'open') { opts.onCancel(); return; }
    DC().run({
      curr: DC().knownCurr(),
      doneLabel: 'ハブへ',
      onDone: opts.onPass,
      onCancel: opts.onCancel,
      test: {
        length: LENGTH,
        build,
        onAnswer(content, n, right, question) {
          if (!right) DC().recordEvent('test_miss', content.curr, {
            day: content.day, detail: { n, type: question.type, card: question.answerN }
          });
          else if (n === 1) DC().recordEvent('test_start', content.curr, { day: content.day });
        },
        onMiss() {
          card({
            id: 'dtMiss', title: 'One miss!',
            lines: [
              ['dcConfirmTitle', ['ざんねん！', '１もん まちがえたよ。']],
              ['dcConfirmJp', ['デイリーチェックで', 'れんしゅうしよう！', 'チャームも', 'もらえるよ。']],
              ['dcConfirmEn', ['Do the Daily Check to practice', 'and get today’s charm.']]
            ],
            main: { en: 'Do the check', jp: 'チェックする', run: opts.onCheck },
            second: { en: 'To the Hub', jp: 'ハブへ', run: opts.onHub },
            onClose: opts.onCancel
          });
        }
      }
    });
  }

  return { status, open, build, CHECKS_FIRST, LENGTH };
})();
