/* ============================================================
   Talk Time House: the talking task
   js/talk-house-play.js

   1. Tap the gramophone (or ▶ on the card, which covers it on phones).
      Booha flies over and cranks it; it plays someone's
      news (two lines for Pre-Boo, three for the others).
   2. Six paper slips. Tap one and Booha carries it to the news. Wrong ones
      slide back; listen again as often as you like. No score, no fail.
   3. Change one line so the news is true for you.
   4. The gramophone plays your news and the room's lamps click on.
   In the attic there is no gramophone: the "My news" button opens Talk Time
   (js/talk-time.js), and saving this week's news lights the room.
   A lit room stays lit until Sunday; the gramophone still plays new news.

   Mashing: slips are silent and Booha carries one thing at a time, so extra
   taps do nothing. The gramophone always finishes, then rests (longer when
   it is mashed). 12 taps in 3 seconds: Angry Booha blows the lamps out for
   a few seconds; nothing is lost. Rules: js/talk-house-rules.js.
   ============================================================ */
(function () {
  'use strict';

  const H = window.BoohaTalkHouse;
  const Rules = window.BoohaTalkHouseRules;
  const Save = window.BoohaTalkHouseSave;
  const Sfx = window.BoohaTalkHouseSfx;
  const Talk = window.BoohaTalkTime;           // news.json, line order, audio addresses, furigana
  const Rooms = window.BoohaTalkHouseRooms;
  const $ = id => document.getElementById(id);

  const CLIP_MS = 9000;                        // never wait longer than this for one line
  const GAP_MS = 320;
  const CRANK_MS = 760;
  const LAMP_GAP_MS = 430;
  const ANGRY_MS = 5000;
  const CHOICES = 5;                           // "make it yours" lines on screen at once
  const SILENT = 'data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';

  const CUES = {
    start: ['ちくおんきを タップしてね', 'Tap the gramophone.'],
    listen: ['よく きいてね…', 'Listen carefully...'],
    build: ['きこえた文は どれ？', 'Which lines did you hear?'],
    replay: ['▶ を タップして きいてね', 'Tap ▶ to listen.'],
    again: ['おしい！ もういちど きいてみよう', 'Almost! Listen again.'],
    desk: ['「じぶんの ニュース」を タップしてね', 'Tap "My news".'],
    next: ['つぎの へやへ いこう！', 'On to the next room!'],
    all: ['ぜんぶ ついた！ …あれ？', 'Every room is lit! ...Wait, what?'],
    yours: ['きみの ばん！ 1つ かえよう', 'Your turn! Tap a line to make it true for you.'],
    pick: ['じぶんに あう文を えらんでね →', 'Now pick one that is true for you.'],
    ready: ['「できた！」を タップしてね', 'Good! Tap Done.'],
    mine: ['きみの ニュース！', 'Your news!'],
    lit: ['あかりが ついた！', 'The lights are on!'],
    nice: ['いいニュースだね！', 'Nice news!'],
    unsaved: ['まだ ほぞんできていないよ', 'Not saved yet.'],
    stillUnsaved: ['ほぞんできませんでした。先生に おしえてね。', 'Not saved. Please tell your teacher.'],
    saved: ['ほぞんできたよ！', 'Saved!'],
    newWeek: ['あたらしい しゅうに なったよ！', 'A new week has started!'],
    broken: ['読みこめませんでした。あとで ためしてね。', 'Could not load. Try again later.'],
  };

  let task = null;       // { phase, data, topic, steps, story, places, changed, picking, choices, at }
  let acting = false;    // Booha is doing something for the task
  let calm = false;      // Angry Booha
  let japanese = false;
  let unsaved = null;    // { room, week }: a finished room whose save failed
  let cued = null;       // the cue on screen now
  let run = 0;           // stops anything still waiting when the task changes
  let extra = 0;         // later news in the same visit take the room's next topic
  const rest = Rules.createRest(() => performance.now());
  const table = Rules.createTurntable(
    () => { rest.start(); H.setPlaying(true); document.body.classList.add('th-playing'); },
    () => { H.setPlaying(false); rest.stop(); markPlace(-1); document.body.classList.remove('th-playing'); });
  const mash = Rules.createMash(() => performance.now());
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

  /* ── The voice ──────────────────────────────────────────── */
  let voice = null;
  function unlockVoice() {
    Sfx.wake();
    if (voice) return;
    voice = new Audio();
    voice.preload = 'auto';
    try { voice.src = SILENT; const p = voice.play(); if (p && p.catch) p.catch(() => {}); } catch (_) {}
  }
  // Plays one line to its end: 'ended', 'failed' or 'stopped'.
  function playLine(item, mine) {
    return new Promise(resolve => {
      let over = false;
      const finish = how => { if (over) return; over = true; clearInterval(watch); clearTimeout(cap); resolve(table.owns(mine) ? how : 'stopped'); };
      const watch = setInterval(() => { if (!table.owns(mine)) finish('stopped'); }, 80);
      const cap = setTimeout(() => finish('failed'), CLIP_MS);
      voice.onended = () => finish('ended');
      voice.onerror = () => finish('failed');
      try {
        voice.src = Talk.clipUrl(item);
        const p = voice.play();
        if (p && p.catch) p.catch(err => { if (!err || err.name !== 'AbortError') finish('failed'); });
      } catch (_) { finish('failed'); }
    });
  }
  // The record: every line in turn. True when it got to the end.
  async function playRecord(items) {
    const mine = table.begin();
    for (let i = 0; i < items.length; i++) {
      markPlace(i);
      const how = await playLine(items[i], mine);
      if (how === 'stopped') return false;
      // No sound (offline, a broken file): show the words instead.
      if (how === 'failed') { say([items[i].text, '']); await wait(1200 + items[i].text.length * 45); }
      if (!table.owns(mine)) return false;
      await wait(GAP_MS);
      if (!table.owns(mine)) return false;
    }
    return table.end(mine);
  }
  function stopVoice() {
    table.stop();
    try { if (voice) { voice.onended = null; voice.onerror = null; voice.pause(); } } catch (_) {}
  }

  /* ── Words on screen ────────────────────────────────────── */
  // While the card is up its own line speaks, right above the paper, in a
  // colour for each kind of job; otherwise the strip at the bottom does.
  const TONES = { again: 'is-retry', yours: 'is-yours', pick: 'is-yours', ready: 'is-ready' };
  function say(cue) {
    cued = typeof cue === 'string' ? cue : null;
    const [jp, en] = typeof cue === 'string' ? CUES[cue] : cue;
    const card = !$('th-task').hidden, at = card ? 'th-guide' : 'th-cue';
    $('th-guide').hidden = !card;
    $('th-cue').hidden = card;
    $('th-guide').className = `th-guide ${TONES[cue] || ''}`;
    $(at + '-jp').textContent = jp;
    $(at + '-en').textContent = en;
  }
  function showTask(on) {
    $('th-task').hidden = !on;
    document.body.classList.toggle('th-tasking', on);
  }
  function paper(item, cls) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = cls;
    const en = document.createElement('span'); en.className = 'th-en'; en.textContent = item.text;
    const jp = document.createElement('span'); jp.className = 'th-jp'; jp.lang = 'ja'; jp.innerHTML = Talk.ruby(item.ja || '');
    el.append(en, jp);
    return el;
  }
  // One line each: a long line shrinks to fit its paper (to 70% at most, then
  // it may wrap).
  function fit() {
    document.querySelectorAll('#th-places span, #th-slips span').forEach(el => {
      if (!el.classList.contains('th-en') && !el.classList.contains('th-jp')) return;
      el.style.fontSize = ''; el.style.whiteSpace = '';
      const room = el.clientWidth, need = el.scrollWidth;
      if (!room || need <= room) return;
      const k = room / need * 0.99;
      el.style.fontSize = `${parseFloat(getComputedStyle(el).fontSize) * Math.max(0.7, k)}px`;
      if (k < 0.7) el.style.whiteSpace = 'normal';
    });
  }
  window.addEventListener('resize', fit);
  function renderPlaces() {
    const list = $('th-places');
    list.textContent = '';
    task.places.forEach((slip, i) => {
      const li = document.createElement('li');
      if (slip) {
        const el = paper(slip.item, 'th-line');
        if (task.phase === 'yours') el.classList.add('is-editable');
        if (task.changed === i) el.classList.add('is-mine');
        if (task.picking === i) el.classList.add('is-picking');
        el.addEventListener('click', () => tapPlace(i));
        li.appendChild(el);
      } else {
        li.className = 'is-empty';
        li.textContent = String(i + 1);
      }
      list.appendChild(li);
    });
    fit();
  }
  function renderSlips(slips, onTap) {
    const box = $('th-slips');
    box.textContent = '';
    slips.forEach(slip => {
      const el = paper(slip.item, 'th-slip');
      el.addEventListener('click', () => onTap(slip, el));
      slip.el = el;
      box.appendChild(el);
    });
    box.hidden = !slips.length;
    box.classList.toggle('is-pick', !!task && task.picking !== null);
    fit();
  }
  function markPlace(i) {
    Array.from($('th-places').children).forEach((li, k) => li.classList.toggle('is-sounding', k === i));
  }
  function buttons() {
    $('th-done').hidden = !(task && task.phase === 'yours' && task.changed !== null && task.picking === null);
    $('th-more').hidden = !(task && task.picking !== null && task.choices.length > CHOICES);
  }

  // Keyboard and screen readers: after each step, focus goes to the next thing
  // to press. A click with no pointer behind it has detail 0.
  let byKeys = false;
  document.addEventListener('click', e => { byKeys = e.detail === 0; }, true);
  function focusOn(target) {
    if (!byKeys) return;
    const el = typeof target === 'string' ? $(target) : target;
    if (el) el.focus({ preventScroll: true });
  }
  const firstSlip = () => document.querySelector('#th-slips .th-slip:not(.is-gone)');

  /* ── Booha carries things ───────────────────────────────── */
  const free = () => !calm && !acting && !table.playing() && !H.busy();
  const fly = (x, y) => new Promise(resolve => { if (!H.fly(x, y, () => resolve(true))) resolve(false); });
  function spotBeside(el, side) {
    const r = el.getBoundingClientRect();
    const gap = H.boohaOnScreen().h * 0.42;
    return H.toRoom(side === 'left' ? r.left - gap : r.right + gap, r.top + r.height / 2);
  }
  let carried = false;
  H.on('frame', () => {
    if (!carried) return;
    const b = H.boohaOnScreen(), c = $('th-carry');
    c.style.transform = `translate(${b.x}px, ${b.y + b.h * 0.36}px) translate(-50%, 0) rotate(-2deg)`;
  });
  async function carry(slip, toIndex) {
    acting = true;
    const mine = run;
    const from = spotBeside(slip.el, 'left');
    await fly(from.x, from.y);
    if (mine !== run) return false;
    slip.el.classList.add('is-gone');
    $('th-carry').textContent = slip.item.text;
    carried = true;
    $('th-carry').hidden = false;
    const to = spotBeside($('th-places').children[toIndex], 'right');
    await fly(to.x, to.y);
    carried = false;
    $('th-carry').hidden = true;
    if (mine !== run) return false;
    Sfx.play('paper');
    return true;
  }

  /* ── The task ───────────────────────────────────────────── */
  function start(data, roomId) {
    const topics = Rooms.ROOMS[roomId].topics;
    // The week this news belongs to, kept with the task to the end.
    const week = Save.thisWeek();
    catchUp();
    const topic = Rules.topicFor(topics, week.start, extra);
    const group = data.groups.find(g => g.id === topic) || data.groups.find(g => topics.includes(g.id));
    let curr = null;
    try { curr = window.BoohaSaveFile.load().meta.curriculum || localStorage.getItem('booha_last_curr'); } catch (_) {}
    const steps = Talk._flow.stepsFor(data, group);
    const story = Rules.makeStory(data, steps, curr, Math.random);
    task = { phase: 'listen', data, group, steps, story, roomId, week: week.key, places: story.lines.map(() => null), changed: null, picking: null, choices: [], at: 0 };
    $('th-topic').innerHTML = `<span lang="ja">${Talk.ruby(group.label_ja)}</span> <small></small>`;
    $('th-topic').querySelector('small').textContent = group.label;
    showTask(true);
    document.body.classList.remove('th-go');
    $('th-save').hidden = true;
    renderPlaces(); renderSlips([], null); buttons();
  }
  function end() {
    run += 1;
    stopVoice();
    task = null; acting = false; carried = false;
    $('th-carry').hidden = true;
    showTask(false);
    $('th-slips').hidden = true;
    H.hold(false);
    welcome();
    focusOn(unsaved ? 'th-save' : 'th-gramophone');
  }
  // The page can stay open past Saturday midnight: a room lit last week goes dark.
  function catchUp() {
    if (H.isLit() && !Save.isLit(H.room())) H.refresh();
  }
  function welcome() {
    const id = H.room();
    if (!id) return;
    catchUp();
    const left = Object.keys(Rooms.ROOMS).some(r => !Save.isLit(r));
    $('th-save').hidden = !unsaved;
    document.body.classList.toggle('th-go', H.isLit() && left);
    if (unsaved) say('unsaved');
    else if (!H.isLit()) say(Rooms.ROOMS[id].desk ? 'desk' : 'start');
    else say(left ? 'next' : 'all');
    if (!left && !unsaved) goHome();
  }
  // Every room is lit: the lamps go funny and Booha is taken back to the maze,
  // where the show plays (js/talk-house-ending.js).
  let leaving = false;
  async function goHome() {
    if (leaving) return;
    leaving = true;
    H.hold(true);
    await wait(1100);
    H.setFull(false);
    for (let i = 0; i < 12; i++) {
      H.setLamp(Math.floor(Math.random() * H.lampCount()), i % 2 === 1);
      if (i % 3 === 0) Sfx.lamp(i, true);
      await wait(130);
    }
    H.leave('maze.html');
  }

  async function crank() {
    if (!rest.tap() || !free()) return;
    const g = H.prop('gramophone');
    if (!g) return;
    unlockVoice();
    acting = true;
    H.hold(true);
    const mine = run;
    await fly(g.x + g.w * 0.62, g.y - g.h * 0.45);
    Sfx.play('crank');
    let data = null;
    try { [data] = await Promise.all([Talk.loadContent(), wait(CRANK_MS)]); } catch (_) {}
    if (mine !== run) return;
    acting = false;
    // Angry Booha while he was cranking: wait until he is calm.
    while (calm) { await wait(200); if (mine !== run) return; }
    if (!data) { say('broken'); H.hold(!!task); return; }
    if (!task) start(data, H.room());
    const first = task.phase === 'listen';
    if (first) { say('listen'); focusOn('th-listen'); }
    const items = task.phase === 'yours' ? task.places.map(p => p.item) : task.story.lines.map(l => l.item);
    const before = cued;
    const whole = await playRecord(items);
    if (mine !== run || !task) return;
    if (!cued && before) say(before);            // a silent line's words were there
    if (!whole) { if (task.phase === 'listen') say('replay'); return; }
    if (first && task.phase === 'listen') {
      task.phase = 'build';
      renderSlips(task.story.slips, tapSlip);
      say('build');
      focusOn(firstSlip());
    }
  }

  async function tapSlip(slip) {
    if (!free() || !task || task.phase !== 'build') return;
    const at = task.places.indexOf(null);
    if (at < 0) return;
    if (!(await carry(slip, at))) return;
    task.places[at] = slip;
    renderPlaces();
    if (task.places.includes(null)) { acting = false; focusOn(firstSlip()); return; }
    const mine = run;
    await wait(480);
    if (mine !== run) return;
    const { done, wrong } = Rules.check(task.places);
    if (!done) {
      Sfx.play('slideBack');
      wrong.forEach(s => s.el.classList.remove('is-gone'));
      const right = task.places.filter(s => s.right);
      task.places = task.places.map((_, i) => right[i] || null);
      renderPlaces();
      say('again');
      acting = false;
      focusOn('th-listen');
      return;
    }
    // In the order they were spoken.
    task.places = task.story.lines.map(l => task.places.find(s => s.item.id === l.item.id));
    task.phase = 'yours';
    renderPlaces(); renderSlips([], null); buttons();
    Sfx.play('built');
    say('yours');
    acting = false;
    focusOn(document.querySelector('#th-places .th-line'));
  }

  function tapPlace(i) {
    if (!free() || !task) return;
    if (task.phase === 'build') {                 // changed their mind: the slip goes back
      const slip = task.places[i];
      slip.el.classList.remove('is-gone');
      task.places[i] = null;
      task.places = task.places.filter(Boolean).concat(task.places.filter(s => !s));
      renderPlaces();
      focusOn(slip.el);
    } else if (task.phase === 'yours') {
      task.picking = task.picking === i ? null : i;
      task.choices = task.picking === null ? []
        : Rules.choicesFor(task.data, task.steps, task.places.map((p, k) => ({ part: task.story.lines[k].part, item: p.item })), i, Math.random);
      task.at = 0;
      renderPlaces(); renderChoices();
      say(task.picking === null ? (task.changed === null ? 'yours' : 'ready') : 'pick');
      focusOn(firstSlip() || document.querySelectorAll('#th-places .th-line')[i]);
    }
  }
  function renderChoices() {
    const shown = [];
    for (let k = 0; k < Math.min(CHOICES, task.choices.length); k++) shown.push({ item: task.choices[(task.at + k) % task.choices.length] });
    renderSlips(shown, tapChoice);
    buttons();
  }
  async function tapChoice(slip) {
    if (!free() || !task || task.picking === null) return;
    const i = task.picking;
    if (!(await carry(slip, i))) return;
    task.places[i] = { item: slip.item, right: true };
    task.changed = i;
    task.picking = null; task.choices = [];
    renderPlaces(); renderSlips([], null); buttons();
    say('ready');
    acting = false;
    focusOn('th-done');
  }

  // The lamps, one by one, then the save. The room is only fully lit once it
  // is saved: a failed save keeps it in `unsaved`, with a button to try again.
  // week: the week the work was started in.
  async function lightRoom(roomId, mine, week) {
    $('th-cue').hidden = true;
    for (let i = 0; i < H.lampCount(); i++) {
      while (calm) await wait(200);
      if (mine !== run) return;
      H.setLamp(i, true);
      Sfx.lamp(i, H.isWeird(i));
      await wait(LAMP_GAP_MS);
    }
    const kept = Save.markLit(roomId, week);
    unsaved = kept ? null : { room: roomId, week };
    while (calm) await wait(200);
    if (mine !== run) return;
    if (kept && !Save.isLit(roomId)) { H.refresh(); say('newWeek'); await wait(2800); }
    else if (kept) { H.setFull(true); Sfx.play('finish'); say('lit'); await wait(2800); }
  }

  // The attic: Talk Time is open over the room. When it closes with news
  // saved this week, the attic lights up.
  $('talkTimeBtn').addEventListener('click', () => {
    Sfx.wake();
    const desk = Rooms.ROOMS[H.room()].desk;
    H.hold(true);
    if (desk) H.fly(desk.x - 190, desk.y - 40);
  });
  document.addEventListener('booha:talkTimeClosed', async () => {
    const id = H.room(), mine = run;
    if (!id || !Rooms.ROOMS[id].desk) return;
    const week = Save.weekKey();
    catchUp();
    let ready = false;
    try { ready = window.BoohaTalkTimeStore.weekSummary().prepared; } catch (_) {}
    if (ready && !H.isLit() && !acting) {
      acting = true;
      while (H.busy()) await wait(100);
      await lightRoom(id, mine, week);
      if (mine !== run) return;
      acting = false;
    }
    H.hold(false);
    welcome();
    focusOn('talkTimeBtn');
  });

  // Their news on the gramophone, then the lamps.
  async function finish() {
    if (!free() || !task || task.phase !== 'yours' || task.changed === null) return;
    unlockVoice();
    acting = true;
    task.phase = 'ending';
    buttons(); renderPlaces();
    const mine = run, { roomId, week } = task;
    const g = H.prop('gramophone');
    await fly(g.x + g.w * 0.62, g.y - g.h * 0.45);
    Sfx.play('crank');
    say('mine');
    await wait(CRANK_MS);
    while (calm) await wait(200);
    if (mine !== run) return;
    const news = task.places.map(p => p.item), group = task.group.id;
    await playRecord(news);
    while (calm) await wait(200);
    if (mine !== run) return;
    try { window.BoohaTalkTimeStore.saveRoomNews(roomId, week, { group, lines: news }); } catch (_) {}   // for the mailbox
    if (Save.isLit(roomId, week) && Save.isLit(roomId)) { Sfx.play('built'); say('nice'); await wait(2200); }
    else { showTask(false); await lightRoom(roomId, mine, week); }
    if (mine !== run) return;
    extra += 1;
    end();
  }

  // Save again: the story does not have to be built again.
  function saveAgain() {
    if (!unsaved || task || !free()) return;
    const { room, week } = unsaved;
    if (!Save.markLit(room, week)) { say('stillUnsaved'); return; }
    unsaved = null;
    $('th-save').hidden = true;
    const here = H.room() === room && Save.isLit(room);
    if (here) { for (let i = 0; i < H.lampCount(); i++) H.setLamp(i, true); H.setFull(true); }
    Sfx.wake(); Sfx.play('finish');
    say(here ? 'lit' : Save.isLit(room) ? 'saved' : 'newWeek');
    const mine = run;
    setTimeout(() => { if (mine === run && !task) welcome(); }, 2800);
  }

  /* ── Angry Booha ────────────────────────────────────────── */
  function angry() {
    if (calm) return;
    calm = true;
    Sfx.play('puff');
    stopVoice();
    H.blackout(ANGRY_MS);
    document.body.classList.add('th-calm');
    $('th-angry').hidden = false;
    setTimeout(() => { if (calm) Sfx.hush(true); }, 750);
    setTimeout(() => {
      calm = false;
      Sfx.hush(false);
      document.body.classList.remove('th-calm');
      $('th-angry').hidden = true;
    }, ANGRY_MS);
  }
  document.addEventListener('pointerdown', e => {
    if (e.target.closest && e.target.closest('.th-back, #th-stop, .tt-root')) return;
    if (!calm && mash.tap()) angry();
  }, true);

  /* ── Wiring ─────────────────────────────────────────────── */
  H.on('tapProp', prop => {
    if (prop.id !== 'gramophone' || !Rooms.ROOMS[H.room()].topics) return false;
    listen();
    return true;
  });
  H.on('room', id => {
    run += 1; stopVoice();
    task = null; acting = false; carried = false; extra = 0;
    showTask(false); $('th-slips').hidden = true; $('th-carry').hidden = true;
    if (Rooms.ROOMS[id].topics) Talk.loadContent().catch(() => {});
    setTimeout(() => { if (H.room() === id && !task) welcome(); }, 0);
  });
  const listen = () => { if (!task || ['listen', 'build', 'yours'].includes(task.phase)) crank(); };
  $('th-listen').addEventListener('click', listen);
  $('th-gramophone').addEventListener('click', listen);
  H.on('frame', () => { $('th-listen').classList.toggle('is-resting', !rest.ready() || acting); });
  $('th-save').addEventListener('click', saveAgain);
  $('th-done').addEventListener('click', finish);
  $('th-stop').addEventListener('click', () => { if (task && task.phase !== 'ending') end(); });
  $('th-more').addEventListener('click', () => { if (free() && task && task.picking !== null) { task.at += CHOICES; renderChoices(); focusOn(firstSlip()); } });
  $('th-mean').addEventListener('click', () => {
    japanese = !japanese;
    document.body.classList.toggle('th-show-jp', japanese);
    $('th-mean').setAttribute('aria-pressed', String(japanese));
    fit();
  });
})();
