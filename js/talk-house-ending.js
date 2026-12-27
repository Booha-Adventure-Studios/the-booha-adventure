/* ============================================================
   Talk Time House: the ending, on the maze
   js/talk-house-ending.js

   When all five rooms are lit this week, a popup on the maze says something
   is wrong with the house. OK starts the show (js/talk-house-show.js; the
   tap also lets iPads play its sound). Then the house is away until Sunday
   and a crooked mailbox stands in its place, with this week's news inside to
   practise before class. "My record" inside it opens all the news of their own
   that this device has kept, with the days they practised this week.

   The show counts only when it finishes: close the app halfway and it plays
   next time. If saving that fails, the mailbox still comes, this tab remembers,
   and a popup offers to save again; the show is not repeated. The mailbox reads news kept on this device
   (js/core/talk-time-store.js); its voices need js/talk-time.js and
   news.json, loaded when it is first opened.

   To watch the show without lighting any rooms: maze.html?talk-house=ending
   (nothing is saved; reload without it to go back).
   ============================================================ */
(function () {
  'use strict';

  const ART = 'assets/img/talk-time/';
  const MAILBOX = { src: ART + 'mailbox.webp', dx: -52, dy: 26, iw: 128, tilt: -0.13 };   // beside the spot where Booha lands
  const NOTHING = { src: null };
  const CHECK_MS = 1000;
  const ROOM_ORDER = ['attic', 'hallway', 'kitchen', 'living-room', 'study'];   // their own news first

  let preview = false;
  try { preview = new URLSearchParams(window.location.search).get('talk-house') === 'ending'; } catch (_) {}
  let previewGone = false;
  let state = 'house', checkedAt = -Infinity;
  let place = null;              // where things are on screen, from the maze's last frame
  let show = null;               // the show while it plays
  let popup = null, popupScope = null, showScope = null;
  let unsaved = null;            // the student and week whose show could not be saved
  let asked = false;             // the Save again popup has been shown on this page

  const Save = () => window.BoohaTalkHouseSave;
  const house = () => window.BoohaMazeEntrances.ENTRANCES.find(e => e.id === 'talkHouse');
  const scope = () => ({ student: Save().studentId(), week: Save().weekKey() });
  const sameScope = expected => !!expected && expected.student === Save().studentId() && expected.week === Save().weekKey();
  let lastScope = null;
  function refreshScope() {
    if (sameScope(lastScope)) return;
    lastScope = scope();
    checkedAt = -Infinity;
    asked = false;
    if (!sameScope(unsaved)) unsaved = null;
    if (popup && !sameScope(popupScope)) close();
    if (show && !sameScope(showScope)) show.stop();
  }

  // 'house' (as usual), 'odd' (all lit, the show is due) or 'gone' (mailbox).
  function readState() {
    if (preview) return previewGone ? 'gone' : 'odd';
    try {
      if (!window.BoohaMazeEntrances.isShown(house())) return 'house';
      return Save().isGone() ? 'gone' : Save().allLit() ? 'odd' : 'house';
    } catch (_) { return 'house'; }
  }
  function now(force) {
    const t = Date.now();
    if (force || t - checkedAt > CHECK_MS) { refreshScope(); state = readState(); checkedAt = t; }
    return state;
  }

  /* ── Popups ─────────────────────────────────────────────── */
  function el(tag, cls, parent, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }
  function openPopup(kind, build) {
    close();
    const back = el('div', `th-pop is-${kind}`);
    back.setAttribute('role', 'dialog'); back.setAttribute('aria-modal', 'true'); back.setAttribute('aria-labelledby', 'thPopTitle');
    build(el('div', 'th-pop-card', back));
    document.body.appendChild(back);
    popup = back;
    popupScope = scope();
    const first = back.querySelector('button');
    if (first) first.focus({ preventScroll: true });
    return back;
  }
  function close() {
    if (!popup) return;
    stopVoice();
    popup.remove();
    popup = null;
    popupScope = null;
  }

  function askOdd() {
    const expected = scope();
    openPopup('odd', card => {
      const img = el('img', 'th-pop-house', card); img.alt = ''; img.src = house().openSrc;
      const title = el('p', 'th-pop-jp', card, '家のようすが おかしい…'); title.id = 'thPopTitle'; title.lang = 'ja';
      el('p', 'th-pop-en', card, 'Something is wrong with the house...');
      const ok = el('button', 'th-pop-btn', card, 'OK'); ok.type = 'button';
      ok.addEventListener('click', () => start(expected), { once: true });
    });
  }

  /* ── The show ───────────────────────────────────────────── */
  function picture(src) {
    return new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i); i.onerror = () => reject(new Error('missing ' + src)); i.src = src;
    });
  }
  let pictures = null;
  function loadPictures() {
    if (!pictures) pictures = Promise.all([picture(house().openSrc), picture(MAILBOX.src)]).catch(err => { pictures = null; throw err; });
    return pictures;
  }
  let ready = null;              // loaded before OK can be tapped, so the show starts inside the tap
  function start(expected) {
    close();
    if (!ready || !place || show || !sameScope(expected) || now(true) !== 'odd') return;
    if (!preview && (!expected.student || !expected.week)) return;
    showScope = expected;
    show = window.BoohaTalkHouseShow.play({ house: ready[0], mailbox: ready[1], spot: place.spot, mail: place.mail, calm: place.calm });
    show.done.then(how => {
      if (how === 'done' && sameScope(expected)) {
        if (preview) previewGone = true;
        else if (Save().allLit()) unsaved = Save().markGone(expected.week, expected.student) ? null : expected;
      }
      show = null;
      showScope = null;
      now(true);
    });
  }
  // The show has played but the save failed: only the save is tried again.
  function saveAgain(expected = unsaved) {
    if (!sameScope(expected) || !sameScope(unsaved)) return false;
    if (Save().markGone(expected.week, expected.student)) unsaved = null;
    now(true);
    return !unsaved;
  }
  function saveButton(parent, message, after) {
    const expected = unsaved;
    const b = el('button', 'th-pop-btn', parent, 'もういちど ほぞんする Save again'); b.type = 'button';
    b.addEventListener('click', () => {
      const ok = saveAgain(expected);
      message.textContent = ok ? 'ほぞんできたよ！ Saved!' : 'ほぞんできませんでした。先生に おしえてね。\nNot saved. Please tell your teacher.';
      if (ok) { b.remove(); if (after) after(); }
    });
    return b;
  }
  function askSave() {
    asked = true;
    openPopup('save', card => {
      const title = el('p', 'th-pop-jp', card, 'まだ ほぞんできていないよ'); title.id = 'thPopTitle'; title.lang = 'ja';
      el('p', 'th-pop-en', card, 'Not saved yet.');
      const message = el('p', 'th-pop-note', card, ''); message.setAttribute('role', 'status');
      saveButton(card, message, () => {
        const savedPopup = popup;
        setTimeout(() => { if (popup === savedPopup) close(); }, 1200);
      });
      const later = el('button', 'th-pop-later', card, 'あとで Later'); later.type = 'button';
      later.addEventListener('click', close);
    });
  }
  // Leaving halfway: it starts again next time.
  function stopPlayback() {
    if (show) show.stop();
    stopVoice();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopPlayback();
    else refreshScope();
  });
  window.addEventListener?.('pagehide', stopPlayback);

  /* ── The mailbox ────────────────────────────────────────── */
  let voice = null, turn = 0, activeLetter = null, cancelLine = null;
  function stopVoice() {
    turn += 1;
    if (cancelLine) cancelLine();
    try { if (voice) { voice.onended = null; voice.onerror = null; voice.pause(); } } catch (_) {}
    if (activeLetter) {
      activeLetter.btn.classList.remove('is-on');
      activeLetter.rows.forEach(row => row.classList.remove('is-on'));
      activeLetter = null;
    }
  }
  function script(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src; s.onload = resolve; s.onerror = () => { s.remove(); reject(new Error(src)); };
      document.head.appendChild(s);
    });
  }
  // Every line's audio and Japanese, by id.
  let lines = null;
  function loadLines() {
    if (!lines) {
      lines = (window.BoohaTalkTime ? Promise.resolve() : script('js/talk-time.js'))
        .then(() => window.BoohaTalkTime.loadContent())
        .then(data => {
          const map = new Map();
          [data.shared || {}, ...data.groups].forEach(g => Object.values(g).forEach(list => {
            if (Array.isArray(list)) list.forEach(o => { if (o && o.id && o.text) map.set(o.id, o); });
          }));
          return map;
        })
        .catch(err => { lines = null; throw err; });
    }
    return lines;
  }
  function letters() {
    const store = window.BoohaTalkTimeStore, rooms = window.BoohaTalkHouseRooms.ROOMS;
    let items = {};
    try {
      items = Object.assign({}, store.roomNews(Save().weekKey()));
      const mine = store.weekSummary().latest;
      if (mine) items.attic = mine;
    } catch (_) {}
    return ROOM_ORDER.filter(id => items[id]).map(id => ({
      room: rooms[id].last ? { name: 'Your news', jp: 'じぶんの ニュース' } : rooms[id], lines: items[id].lines }));
  }
  // One letter at a time. Only a real, completed clip counts as practice.
  function playLetterLine(item) {
    return new Promise(resolve => {
      let finished = false;
      const finish = heard => {
        if (finished) return;
        finished = true;
        clearTimeout(cap);
        cancelLine = null;
        voice.onended = null; voice.onerror = null;
        if (!heard) { try { voice.pause(); } catch (_) {} }
        resolve(heard);
      };
      const cap = setTimeout(() => finish(false), 9000);
      cancelLine = () => finish(false);
      voice.onended = () => finish(true);
      voice.onerror = () => finish(false);
      try {
        voice.src = window.BoohaTalkTime.clipUrl(item);
        const p = voice.play(); if (p && p.catch) p.catch(() => finish(false));
      } catch (_) { finish(false); }
    });
  }
  async function playLetter(letter, btn, rows) {
    if (activeLetter || !popup || document.hidden || !sameScope(popupScope)) return;
    if (!voice) voice = new Audio();
    // Inside the tap, so iPads let the same player speak once the lines are in.
    voice.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
    try { const p = voice.play(); if (p && p.catch) p.catch(() => {}); } catch (_) {}
    const mine = ++turn, expected = popupScope;
    const live = () => mine === turn && !document.hidden && sameScope(expected);
    activeLetter = { btn, rows };
    btn.classList.add('is-on');
    try {
      const map = await loadLines();
      for (let i = 0; i < letter.lines.length && live(); i++) {
        const item = map.get(letter.lines[i].id);
        rows.forEach((r, k) => r.classList.toggle('is-on', k === i));
        if (item) {
          const heard = await playLetterLine(item);
          if (!live()) break;
          if (heard) {
            try { window.BoohaTalkTimeStore.recordListen(item.id); } catch (_) {}
          } else await new Promise(resolve => setTimeout(resolve, 900));
        } else await new Promise(resolve => setTimeout(resolve, 900));
        if (!live()) break;
        await new Promise(resolve => setTimeout(resolve, 320));
      }
    } catch (_) {}
    if (mine !== turn) return;
    rows.forEach(r => r.classList.remove('is-on'));
    setTimeout(() => {
      if (mine !== turn) return;
      btn.classList.remove('is-on');
      activeLetter = null;
    }, 1200);
  }
  // letters: [{ room: { name, jp }, lines }]
  function addLetters(box, list) {
    list.forEach(letter => {
      const sheet = el('div', 'th-letter', box);
      const play = el('button', 'th-letter-play', sheet, '\u25B6\uFE0E'); play.type = 'button';
      play.setAttribute('aria-label', `きく / Listen: ${letter.room.name}`);
      const text = el('div', '', sheet);
      const room = el('small', '', text, `${letter.room.name} `); el('span', '', room, letter.room.jp).lang = 'ja';
      const rows = letter.lines.map(l => { const p = el('p', '', text, l.text); p.dataset.id = l.id; return p; });
      play.addEventListener('click', () => playLetter(letter, play, rows));
    });
  }
  // The mailbox's two pages share their top, letters and bottom buttons.
  function openLetters(o) {
    const back = openPopup('mail', card => {
      const top = el('div', 'th-mail-top', card);
      const img = el('img', '', top); img.alt = ''; img.src = MAILBOX.src;
      const words = el('div', '', top);
      const title = el('p', 'th-pop-jp', words, o.jp); title.id = 'thPopTitle'; title.lang = 'ja';
      el('p', 'th-pop-en', words, o.en);
      el('p', 'th-mail-back', words, o.note);
      if (o.extra) o.extra(card);
      const box = el('div', 'th-letters', card);
      if (!o.list.length) el('p', 'th-mail-none', box, 'この たんまつには ニュースが ありません。 No news on this device.');
      addLetters(box, o.list);
      const foot = el('div', 'th-mail-foot', card);
      if (o.turn) {
        const other = el('button', 'th-pop-btn is-quiet', foot, o.turn.text); other.type = 'button';
        // A letter being read is heard to its end first.
        other.addEventListener('click', () => { if (!popup.querySelector('.th-letter-play.is-on')) o.turn.go(); });
      }
      const ok = el('button', 'th-pop-btn', foot, 'とじる Close'); ok.type = 'button';
      ok.addEventListener('click', close);
    });
    back.addEventListener('click', e => { if (e.target === back) close(); });
    // The Japanese arrives with the lines.
    loadLines().then(map => back.querySelectorAll('.th-letter p').forEach(p => {
      const item = map.get(p.dataset.id);
      if (item && item.ja) { const j = el('span', 'th-letter-ja', p); j.lang = 'ja'; j.innerHTML = window.BoohaTalkTime.ruby(item.ja); }
    })).catch(() => {});
  }
  function openMailbox() {
    let any = false;
    try { any = window.BoohaTalkTimeStore.ledger().news.length > 0; } catch (_) {}
    openLetters({
      jp: '今週の ニュース', en: "This week's news", note: '家は 日曜日に もどってくるよ！ The house comes back on Sunday.', list: letters(),
      extra: card => {
        if (!unsaved) return;
        const message = el('p', 'th-pop-note', card, 'まだ ほぞんできていないよ\nNot saved yet.'); message.setAttribute('role', 'status');
        saveButton(card, message);
      },
      turn: any ? { text: 'わたしの きろく My record', go: openRecord } : null,
    });
  }
  // My record: every news of their own kept on this device, newest first.
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function openRecord() {
    let news = [], days = 0;
    try { news = window.BoohaTalkTimeStore.ledger().news; days = window.BoohaTalkTimeStore.weekSummary().practiceDays; } catch (_) {}
    openLetters({
      jp: 'わたしの きろく', en: 'My record',
      note: days ? `今週は ${days}日 れんしゅうしたよ！ You practiced ${days} ${days === 1 ? 'day' : 'days'} this week.` : 'じぶんで つくった ニュース News you made yourself.',
      list: news.map(n => {
        const [, m, d] = String(n.day).split('-').map(Number);
        return { room: { name: `${MONTHS[m - 1]} ${d}`, jp: `${m}月${d}日` }, lines: n.lines };
      }),
      turn: { text: 'もどる Back', go: openMailbox },
    });
  }

  /* ── For the maze ───────────────────────────────────────── */
  // Every maze frame. calmNow: nothing else is open or moving.
  function tick(calmNow, imgToCSS, scale, reducedMotion) {
    const h = house();
    const spot = imgToCSS(h.ix, h.iy), mail = imgToCSS(h.ix + MAILBOX.dx, h.iy + MAILBOX.dy);
    place = { spot: { x: spot.x, y: spot.y, w: (h.showIW || h.iw) * scale }, mail: { x: mail.x, y: mail.y, w: MAILBOX.iw * scale, tilt: MAILBOX.tilt }, calm: !!reducedMotion };
    const s = now();
    if (!calmNow || show || popup) return;
    // Back on the maze after a failed save: try quietly first, then ask, once a page.
    if (s === 'gone' && !preview && !asked) {
      if (!unsaved && Save().gonePending() === Save().weekKey()) unsaved = scope();
      if (unsaved && !saveAgain()) askSave();
    }
    if (s !== 'odd') return;
    if (!ready) { loadPictures().then(p => { ready = p; }).catch(() => {}); return; }
    askOdd();
  }
  // Booha has arrived. True when the usual door popup should not open.
  function arrive() {
    const s = now(true);
    if (s === 'gone') openMailbox();
    return s !== 'house';
  }

  window.BoohaTalkHouseEnding = Object.freeze({
    tick, arrive, close,
    // How far a tap is from the mailbox in maze pixels: 0 on the picture, null when it is not there.
    distance(ix, iy) {
      if (show || now() !== 'gone') return null;
      const h = house(), dx = Math.abs(ix - h.ix - MAILBOX.dx) - MAILBOX.iw * 0.36, dy = Math.abs(iy - h.iy - MAILBOX.dy) - MAILBOX.iw * 0.52;
      return Math.hypot(Math.max(0, dx), Math.max(0, dy));
    },
    art: () => (show ? NOTHING : now() === 'gone' ? MAILBOX : null),
    isBusy: () => !!(show || popup),
    state: () => now(true),
  });
})();
