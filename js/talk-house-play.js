/* ============================================================
   Talk Time House: the talking tasks
   js/talk-house-play.js

   Hallway, kitchen, living room, study: listen and remember.
   1. Tap the gramophone (or ▶ on the card, which covers it on phones). Booha
      flies over and cranks it; it plays one line of someone's news.
   2. Six paper slips. Tap the one they heard and Booha carries it to the
      block. Then two lines and two blocks, then three. Each block has its own
      colour, and each step done turns a lamp on. After the third, all of them.
   3. A wrong answer: the wrong slips slide back and the record must be heard
      again before the next try. Four wrong in a row is guessing: the house
      throws them out to the maze, and the room starts again.

   The attic is the last room. Its door shows once the other four are lit, and
   it says so. There they build their own news in the same three blocks: pick
   a picture, then one line for each block. Every question and every line they
   pick is spoken to its end before the next button shows, and Done shows only
   after the whole news has played. Done saves it and finishes the week.
   A lit room stays lit until Sunday; the gramophone still plays new news.

   While a record plays, nothing can be tapped but the way back to the maze.
   Mashing: Booha carries one thing at a time, so extra taps do nothing. The
   gramophone always finishes, then rests (longer when it is mashed). 12 taps
   in 3 seconds: Angry Booha blows the lamps out for a few seconds; nothing is
   lost. Rules: js/talk-house-rules.js.
   ============================================================ */
(function () {
  'use strict';

  const H = window.BoohaTalkHouse;
  const Rules = window.BoohaTalkHouseRules;
  const Save = window.BoohaTalkHouseSave;
  const Sfx = window.BoohaTalkHouseSfx;
  const Talk = window.BoohaTalkTime;           // news.json, line order, audio addresses, furigana
  const Store = window.BoohaTalkTimeStore;     // their saved news, on this device
  const Rooms = window.BoohaTalkHouseRooms;
  const $ = id => document.getElementById(id);

  const CLIP_MS = 9000;                        // never wait longer than this for one line
  const GAP_MS = 320;
  const CRANK_MS = 760;
  const LAMP_GAP_MS = 430;
  const ANGRY_MS = 5000;
  const KICK_MS = 4600;                        // long enough to read why
  const POP_MS = 600;                          // a new message ignores taps this long
  const CHOICES = 5;                           // the attic's lines on screen at once
  const SILENT = 'data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';

  const CUES = {
    start: ['ちくおんきを タップしてね', 'Tap the gramophone.'],
    listen: ['よく きいてね…', 'Listen carefully...'],
    build: ['きこえた文は どれ？', 'Which one did you hear?'],
    builds: ['きこえた文は どれ？', 'Which ones did you hear?'],
    replay: ['▶ を タップして きいてね', 'Tap ▶ to listen.'],
    more: ['せいかい！ つぎは 1つ ふえるよ。▶ を タップ', 'Yes! Now one more. Tap ▶.'],
    again: ['おしい！ ▶ で もういちど きこう', 'Almost! Tap ▶ and listen again.'],
    last: ['あと 1回だけ！ ▶ で よく きこう', 'One last chance! Tap ▶ and listen.'],
    next: ['つぎの へやへ いこう！', 'On to the next room!'],
    attic: ['やねうらへ いこう！ さいごの へやだよ', 'Go up to the attic. It is the last room!'],
    all: ['ぜんぶ ついた！ …あれ？', 'Every room is lit! ...Wait, what?'],
    mine: ['ちくおんきを タップして はじめよう', 'Tap the gramophone to start.'],
    what: ['なにを したの？ 1つ えらんでね', 'What did you do? Pick one.'],
    picked: ['これで いい？ 「つぎへ」を タップ', 'Is this one true for you? Tap Next.'],
    whole: ['きみの ニュース！ よく きいてね', 'Your news! Listen.'],
    ready: ['かんせい！ 「できた！」を タップしてね', 'You built it! Tap Done to finish.'],
    lit: ['あかりが ついた！', 'The lights are on!'],
    nice: ['よく きけたね！', 'Great listening!'],
    unsaved: ['まだ ほぞんできていないよ', 'Not saved yet.'],
    stillUnsaved: ['ほぞんできませんでした。先生に おしえてね。', 'Not saved. Please tell your teacher.'],
    saved: ['ほぞんできたよ！', 'Saved!'],
    newWeek: ['あたらしい しゅうに なったよ！', 'A new week has started!'],
    broken: ['読みこめませんでした。あとで ためしてね。', 'Could not load. Try again later.'],
  };

  /* A room:    { kind: 'room', phase, group, stories, step, places, heard, guesses }
     The attic: { kind: 'mine', phase, group, steps, step, places, picks, need, page, first }
     Both keep roomId and week (the week it was started in) to the end. */
  let task = null;
  let acting = false;    // Booha is doing something for the task
  let calm = false;      // Angry Booha
  let japanese = false;
  let unsaved = null;    // { room, week, news }: a finished room whose save failed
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
  let voice = null, cancelLine = null;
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
      const finish = how => {
        if (over) return;
        over = true; clearInterval(watch); clearTimeout(cap);
        if (cancelLine === cancel) cancelLine = null;
        if (!table.owns(mine)) { resolve('stopped'); return; }
        voice.onended = null; voice.onerror = null;
        if (how !== 'ended') { try { voice.pause(); } catch (_) {} }
        resolve(how);
      };
      const cancel = () => finish('stopped');
      cancelLine = cancel;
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
  // The record: every line in turn. Return the clips that really ended, or null when interrupted.
  // first: which item is block 1 (a spoken question can come before it).
  async function playRecord(items, first) {
    if (document.hidden) return null;
    const mine = table.begin(), heard = [];
    for (let i = 0; i < items.length; i++) {
      markPlace(i - (first || 0));
      const how = await playLine(items[i], mine);
      if (how === 'stopped' || !table.owns(mine)) return null;
      if (how === 'ended') heard.push(items[i]);
      // No sound (offline, a broken file): show the words instead.
      if (how === 'failed') { say(['', items[i].text]); await wait(1200 + items[i].text.length * 45); }
      if (!table.owns(mine)) return null;
      await wait(GAP_MS);
      if (!table.owns(mine)) return null;
    }
    return table.end(mine) ? heard : null;
  }
  function stopVoice() {
    table.stop();
    if (cancelLine) cancelLine();
    try { if (voice) { voice.onended = null; voice.onerror = null; voice.pause(); } } catch (_) {}
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) stopVoice(); });
  window.addEventListener('pagehide', stopVoice);

  /* ── Words on screen ────────────────────────────────────── */
  // While the card is up its own line speaks, right above the paper, in a
  // colour for each kind of job; otherwise the strip at the bottom does.
  const TONES = { again: 'is-retry', last: 'is-retry', more: 'is-ready', picked: 'is-ready', ready: 'is-ready' };
  function say(cue) {
    cued = typeof cue === 'string' ? cue : null;
    const [jp, en] = typeof cue === 'string' ? CUES[cue] : cue;
    const card = !$('th-task').hidden, at = card ? 'th-guide' : 'th-cue';
    $('th-guide').hidden = !card;
    $('th-cue').hidden = card;
    $('th-guide').className = `th-guide ${TONES[cue] || ''}`;
    $(at + '-jp').innerHTML = Talk.ruby(jp);
    $(at + '-en').textContent = en;
    // ▶ calls out when the record has to be heard before anything else.
    document.body.classList.toggle('th-call', ['replay', 'more', 'again', 'last'].includes(cue));
  }
  function showTask(on) {
    $('th-task').hidden = !on;
    document.body.classList.toggle('th-tasking', on);
  }
  function title(ja, en) {
    $('th-topic').innerHTML = `<span lang="ja">${Talk.ruby(ja)}</span> <small></small>`;
    $('th-topic').querySelector('small').textContent = en;
  }
  function setJapanese(on) {
    document.body.classList.toggle('th-show-jp', on);
    $('th-mean').setAttribute('aria-pressed', String(on));
    fit();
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
    document.querySelectorAll('#th-places span, #th-slips span, #th-tiles span').forEach(el => {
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
    $('th-task').dataset.step = String(task.places.length);
    task.places.forEach((slip, i) => {
      const li = document.createElement('li');
      li.className = `is-c${i + 1}`;
      if (slip) {
        const el = paper(slip.item, 'th-line');
        el.addEventListener('click', () => tapPlace(i));
        li.appendChild(el);
      } else {
        li.classList.add('is-empty');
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
    fit();
  }
  // Slips wait, greyed, until the record has been heard (again).
  function setHeard(on) {
    task.heard = on;
    $('th-slips').classList.toggle('is-waiting', !on);
  }
  function markPlace(i) {
    Array.from($('th-places').children).forEach((li, k) => li.classList.toggle('is-sounding', k === i));
  }
  function buttons() {
    const mine = task && task.kind === 'mine' ? task : null;
    $('th-next').hidden = !(mine && mine.phase === 'picked');
    $('th-done').hidden = !(mine && mine.phase === 'ready');
    $('th-more').hidden = !(mine && ['choose', 'picked'].includes(mine.phase) && mine.options.length > CHOICES);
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

  /* ── One message at a time ──────────────────────────────── */
  let popped = null;     // { go, at }
  function pop(jp, en, noteJp, noteEn, button, go) {
    H.hold(true);
    $('th-cue').hidden = true;
    $('th-pop-jp').textContent = jp; $('th-pop-en').textContent = en;
    $('th-pop-note-jp').textContent = noteJp; $('th-pop-note-en').textContent = noteEn;
    $('th-pop-go').textContent = button;
    $('th-pop').hidden = false;
    popped = { go, at: performance.now() };
    $('th-pop-go').focus({ preventScroll: true });
  }
  function closePop() { $('th-pop').hidden = true; popped = null; }
  function answerPop(yes) {
    if (!popped || !free() || performance.now() - popped.at < POP_MS) return;
    const { go } = popped;
    closePop();
    H.hold(false);
    if (yes) go(); else welcome(true);
  }
  function popAttic() {
    pop('やねうらが ひらいた！', 'The attic is open!',
      'さいごの へやだよ。ここで 今週は かんせい！', 'It is the last room. Finish the week up there!',
      'やねうらへ いく Go to the attic', () => H.go('attic'));
  }
  function popMine() {
    pop('さいごの へや！ なにを したの？', 'The last room! What did you do?',
      'じぶんの ニュースを つくろう。できたら 今週は かんせい！', 'Build your own news. Then your week is finished!',
      'はじめる Start', startMine);
  }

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

  /* ── Coming and going ───────────────────────────────────── */
  function open(roomId, more) {
    catchUp();
    task = Object.assign({ roomId, places: [null], step: 0 }, more);
    showTask(true);
    document.body.classList.remove('th-go');
    $('th-save').hidden = true;
    $('th-tiles').hidden = true;
    renderPlaces(); renderSlips([], null); buttons();
    setJapanese(japanese);
  }
  function clearTask() {
    run += 1;
    stopVoice();
    task = null; acting = false; carried = false;
    $('th-carry').hidden = true;
    showTask(false);
    $('th-task').classList.remove('is-tiles');
    $('th-slips').hidden = true;
    document.body.classList.remove('th-call');
  }
  function end() {
    const halfway = task && task.phase !== 'ending';
    clearTask();
    // Stopped halfway: the lamps lit on the way go out again.
    if (halfway && !H.isLit() && !(unsaved && unsaved.room === H.room())) H.refresh();
    H.hold(false);
    welcome();
    if (!popped) focusOn(unsaved ? 'th-save' : 'th-gramophone');
  }
  // The page can stay open past Saturday midnight: a room lit last week goes dark.
  function catchUp() {
    if (H.isLit() && !Save.isLit(H.room())) H.refresh();
  }
  let toldAttic = false;  // said once a visit
  // quiet: they have just closed the message, so only the strip speaks.
  function welcome(quiet) {
    const id = H.room();
    if (!id || popped) return;
    catchUp();
    const last = !!Rooms.ROOMS[id].last;
    if (last && !H.atticOpen()) { H.go('hallway'); return; }        // a new week began up here
    H.doors();
    const left = Object.keys(Rooms.ROOMS).some(r => !Save.isLit(r));
    const attic = Save.atticOpen() && left;                          // only the attic is dark
    $('th-save').hidden = !unsaved;
    document.body.classList.toggle('th-go', H.isLit() && left);
    if (unsaved) say('unsaved');
    else if (!H.isLit()) say(last ? 'mine' : 'start');
    else say(!left ? 'all' : attic ? 'attic' : 'next');
    if (unsaved) return;
    if (!left) goHome();
    else if (quiet) return;
    else if (last && !H.isLit()) popMine();
    else if (attic && !last && !toldAttic) { toldAttic = true; popAttic(); }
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

  // Booha at the gramophone. False when the task changed on the way.
  async function toGramophone() {
    const g = H.prop('gramophone'), mine = run;
    if (!g) return false;
    await fly(g.x + g.w * 0.62, g.y - g.h * 0.45);
    if (mine !== run) return false;
    Sfx.play('crank');
    await wait(CRANK_MS);
    while (calm) await wait(200);              // Angry Booha while he was cranking
    return mine === run;
  }
  // Tapping the gramophone or ▶.
  async function listen() {
    if (task && !['listen', 'build', 'asking', 'choose', 'picked', 'ready'].includes(task.phase)) return;
    if (unsaved || popped || !rest.tap() || !free()) return;
    if (!task && Rooms.ROOMS[H.room()].last) { startMine(); return; }
    unlockVoice();
    acting = true;
    H.hold(true);
    const mine = run, load = Talk.loadContent().catch(() => null);
    if (!(await toGramophone())) return;
    const data = await load;
    if (mine !== run) return;
    acting = false;
    if (!data) { say('broken'); H.hold(!!task); return; }
    if (!task) startRoom(data, H.room());
    if (task.kind === 'mine') speak(task.need || task.last);
    else hearStep();
  }

  /* ── The rooms: listen and remember ─────────────────────── */
  function startRoom(data, roomId) {
    const topics = Rooms.ROOMS[roomId].topics;
    // The week this news belongs to, kept with the task to the end.
    const week = Save.thisWeek();
    const topic = Rules.topicFor(topics, week.start, extra);
    const group = data.groups.find(g => g.id === topic) || data.groups.find(g => topics.includes(g.id));
    const stories = Rules.makeRoom(data, Talk._flow.stepsFor(data, group), Math.random);
    open(roomId, { kind: 'room', phase: 'listen', group, stories, week: week.key, heard: false, guesses: Rules.createGuesses() });
    title(group.label_ja, group.label);
  }
  const story = () => task.stories[task.step];
  async function hearStep() {
    const mine = run, before = cued;
    if (task.phase === 'listen') { say('listen'); focusOn('th-listen'); }
    document.body.classList.remove('th-call');
    const whole = await playRecord(story().lines.map(l => l.item));
    if (mine !== run || !task) return;
    if (!whole) { say(task.heard && before ? before : 'replay'); return; }
    if (task.phase === 'listen') { task.phase = 'build'; renderSlips(story().slips, tapSlip); }
    setHeard(true);
    say(task.places.length > 1 ? 'builds' : 'build');
    focusOn(firstSlip());
  }

  async function tapSlip(slip) {
    if (!free() || !task || task.phase !== 'build' || !task.heard) return;
    const at = task.places.indexOf(null);
    if (at < 0) return;
    if (!(await carry(slip, at))) return;
    task.places[at] = slip;
    renderPlaces();
    if (task.places.includes(null)) { acting = false; focusOn(firstSlip()); return; }
    const mine = run;
    await wait(480);
    while (calm) await wait(200);
    if (mine !== run) return;
    const { done, wrong, places } = Rules.check(story(), task.places);
    task.places = places;
    renderPlaces();
    if (done) { stepDone(); return; }
    const how = task.guesses.wrong();
    if (how === 'out') { throwOut(); return; }
    Sfx.play('slideBack');
    wrong.forEach(s => s.el.classList.remove('is-gone'));
    setHeard(false);                              // no second try without listening
    say(how);
    acting = false;
    focusOn('th-listen');
  }
  // One lamp for each step; after the last step, all of them.
  async function stepDone() {
    const mine = run, { roomId, week } = task;
    task.guesses.right();
    renderSlips([], null);
    $('th-places').classList.add('is-right');
    Sfx.play('built');
    const lamp = Rooms.ROOMS[roomId].litOnArrival + task.step;
    if (!H.isLit()) { H.setLamp(lamp, true); Sfx.lamp(lamp, H.isWeird(lamp)); }
    if (task.step < task.stories.length - 1) say('more'); else say('nice');
    await wait(1300);
    while (calm) await wait(200);
    if (mine !== run) return;
    $('th-places').classList.remove('is-right');
    if (task.step < task.stories.length - 1) {
      task.step += 1;
      task.phase = 'listen'; task.heard = false;
      task.places = story().lines.map(() => null);
      renderPlaces();
      acting = false;
      focusOn('th-listen');
      return;
    }
    task.phase = 'ending';
    const news = { group: task.group.id, lines: story().lines.map(l => l.item) };
    showTask(false);
    await lightRoom(roomId, mine, week, lamp + 1, news);
    if (mine !== run) return;
    extra += 1;
    end();
  }
  function tapPlace(i) {                          // changed their mind: the slip goes back
    if (!free() || !task || task.kind !== 'room' || task.phase !== 'build' || !task.heard) return;
    const slip = task.places[i];
    slip.el.classList.remove('is-gone');
    task.places[i] = null;
    renderPlaces();
    focusOn(slip.el);
  }
  // Guessing: the house has had enough. Back to the maze; this room starts again.
  async function throwOut() {
    clearTask();
    acting = true; leaving = true;
    H.hold(true);
    $('th-cue').hidden = true;
    Sfx.play('slam');
    H.blackout(KICK_MS + 2000);
    document.body.classList.add('th-kicked');
    $('th-kick').hidden = false;
    H.fly(Rooms.W * 0.5, Rooms.H * 0.72);
    await wait(KICK_MS);
    H.leave('maze.html');
  }

  // The lamps, one by one, then the save. The room is only fully lit once it
  // is saved: a failed save keeps it in `unsaved`, with a button to try again.
  // week: the week the work was started in. from: the first lamp still off.
  async function lightRoom(roomId, mine, week, from, news) {
    $('th-cue').hidden = true;
    const alreadyLit = Save.isLit(roomId, week) && Save.isLit(roomId);
    for (let i = alreadyLit ? H.lampCount() : from; i < H.lampCount(); i++) {
      while (calm) await wait(200);
      if (mine !== run) return;
      H.setLamp(i, true);
      Sfx.lamp(i, H.isWeird(i));
      await wait(LAMP_GAP_MS);
    }
    if (mine !== run) return;
    const kept = Save.completeRoom(roomId, week, news);
    unsaved = kept ? null : { room: roomId, week, news };
    while (calm) await wait(200);
    if (mine !== run) return;
    if (kept && !Save.isLit(roomId)) { H.refresh(); say('newWeek'); await wait(2800); }
    else if (kept && alreadyLit) { await wait(700); }
    else if (kept) { H.setFull(true); Sfx.play('finish'); say('lit'); await wait(2800); }
  }

  /* ── The attic: their own news ──────────────────────────── */
  // Speaks items to the end, then goes on. Cut off (Angry Booha), it stays in
  // task.need, and ▶ has to play it before anything else happens.
  // task.first: which item is block 1, so the block being spoken lights up.
  async function speak(items) {
    const mine = run, fresh = task.need === items;
    task.last = items;
    document.body.classList.remove('th-call');
    if (fresh) buttons();
    const before = cued, whole = await playRecord(items, task.first);
    if (mine !== run || !task) return;
    if (!whole) { if (task.need) say('replay'); return; }
    if (!fresh) { if (!cued && before) say(before); return; }
    task.need = null;
    task.then(whole);
  }
  function ask(items, first, then) { task.need = items; task.first = first; task.then = then; speak(items); }
  const QUESTION = 9;                             // no block speaks it
  const KEYS = ['main', 'detail', 'feeling'];

  async function startMine() {
    if (task || !free()) return;
    unlockVoice();
    acting = true;
    H.hold(true);
    const mine = run, load = Talk.loadContent().catch(() => null);
    if (!(await toGramophone())) return;
    const data = await load;
    if (mine !== run) return;
    acting = false;
    if (!data) { say('broken'); H.hold(false); return; }
    open(H.room(), { kind: 'mine', phase: 'asking', data, week: Save.weekKey(), step: -1, options: [], page: 0, picks: { main: [], detail: [], feeling: [] }, tried: new Set() });
    title('じぶんの ニュース', 'Your news');
    setJapanese(true);                            // they choose by meaning here, so it is on
    const prompt = data.prompts.find(p => p.step === 'news');
    say([prompt.ja, prompt.text]);
    ask([prompt], QUESTION, showTiles);
  }
  // What did you do? Twelve pictures.
  function showTiles() {
    task.phase = 'choose';
    const box = $('th-tiles');
    box.textContent = '';
    Talk.GROUP_ORDER.map(id => task.data.groups.find(g => g.id === id)).filter(Boolean).forEach(group => {
      const el = document.createElement('button');
      el.type = 'button'; el.className = 'th-tile';
      const img = document.createElement('img'); img.alt = ''; img.src = `assets/talk_time/news/${group.id}.webp`;
      const ja = document.createElement('span'); ja.className = 'th-jp'; ja.lang = 'ja'; ja.innerHTML = Talk.ruby(group.label_ja);
      const en = document.createElement('span'); en.className = 'th-en'; en.textContent = group.label;
      el.append(img, en, ja);
      el.addEventListener('click', () => tapTile(group, el));
      box.appendChild(el);
    });
    $('th-task').classList.add('is-tiles');
    box.hidden = false;
    say('what');
    fit();
    focusOn(box.firstChild);
  }
  async function tapTile(group, el) {
    if (!free() || !task || task.phase !== 'choose' || task.step >= 0) return;
    acting = true;
    task.phase = 'asking';
    el.classList.add('is-picked');
    Sfx.play('paper');
    const mine = run;
    await wait(650);
    if (mine !== run) return;
    acting = false;
    task.group = group;
    task.steps = Talk._flow.stepsFor(task.data, group);
    $('th-task').classList.remove('is-tiles');
    $('th-tiles').hidden = true;
    title(group.label_ja, group.label);
    askStep(0);
  }
  // One block: its question, then the lines to pick from.
  function askStep(step) {
    task.step = step; task.phase = 'asking'; task.page = 0;
    task.places = task.places.filter(Boolean).concat(null);
    task.options = Talk._flow.availableOptions(task.data, task.steps, step, task.picks);
    renderPlaces(); renderSlips([], null); buttons();
    const prompt = task.steps[step].prompt;
    say([prompt.ja, prompt.text]);
    ask([prompt], QUESTION, () => {
      task.phase = 'choose';
      renderOptions();
      say([prompt.ja, prompt.text]);
      focusOn(firstSlip());
    });
  }
  function renderOptions() {
    const on = task.places[task.step], pages = Math.ceil(task.options.length / CHOICES);
    const at = (task.page % pages) * CHOICES;
    renderSlips(task.options.slice(at, at + CHOICES).map(item => ({ item })), tapOption);
    $('th-slips').classList.remove('is-waiting');
    // The line on the block now is not on the floor as well.
    if (on) Array.from($('th-slips').children).forEach((el, k) => el.classList.toggle('is-gone', task.options[at + k].id === on.item.id));
    buttons();
  }
  // Booha carries it over and it is read aloud. Then Next, or another line.
  async function tapOption(slip) {
    if (!free() || !task || task.need || !['choose', 'picked'].includes(task.phase)) return;
    const step = task.step;
    task.phase = 'asking';
    buttons();
    say('listen');
    if (!(await carry(slip, step))) return;
    acting = false;
    task.places[step] = slip;
    task.picks[KEYS[step]] = [slip.item.id];
    renderPlaces(); renderOptions();
    try { if (!task.tried.has(slip.item.id)) { task.tried.add(slip.item.id); Store.recordEdit(); } } catch (_) {}
    ask([slip.item], -step, heard => {
      if (heard.includes(slip.item)) { try { Store.recordListen(slip.item.id); } catch (_) {} }
      task.phase = 'picked';
      buttons();
      say('picked');
      focusOn('th-next');
    });
  }
  function next() {
    if (!free() || !task || task.phase !== 'picked') return;
    Sfx.play('paper');
    if (task.step < KEYS.length - 1) { askStep(task.step + 1); return; }
    // The whole news, start to end, before Done shows.
    task.phase = 'asking';
    renderSlips([], null);
    buttons();
    say('whole');
    ask(task.places.map(p => p.item), 0, () => {
      task.phase = 'ready';
      buttons();
      say('ready');
      focusOn('th-done');
    });
  }
  async function finishMine() {
    if (!free() || !task || task.phase !== 'ready') return;
    const mine = run, { roomId, week } = task;
    let kept = null;
    try { kept = Store.saveNews({ group: task.group.id, lines: task.places.map(p => p.item) }); } catch (_) {}
    if (!kept) { say('stillUnsaved'); return; }
    acting = true;
    task.phase = 'ending';
    Sfx.play('built');
    if (Save.isLit(roomId, week) && Save.isLit(roomId)) { say('saved'); await wait(1500); }
    else { showTask(false); await lightRoom(roomId, mine, week, 0); }
    if (mine !== run) return;
    end();
  }

  // Save again: the story does not have to be built again.
  function saveAgain() {
    if (!unsaved || task || !free()) return;
    const { room, week, news } = unsaved;
    if (!Save.completeRoom(room, week, news)) { say('stillUnsaved'); return; }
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
    if (calm || leaving) return;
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
    if (e.target.closest && e.target.closest('.th-back, #th-stop')) return;
    if (!calm && mash.tap()) angry();
  }, true);

  /* ── Wiring ─────────────────────────────────────────────── */
  H.on('tapProp', prop => {
    if (prop.id !== 'gramophone') return false;
    listen();
    return true;
  });
  H.on('room', id => {
    clearTask(); closePop();
    extra = 0;
    Talk.loadContent().catch(() => {});
    setTimeout(() => { if (H.room() === id && !task) welcome(); }, 0);
  });
  $('th-listen').addEventListener('click', listen);
  $('th-gramophone').addEventListener('click', listen);
  H.on('frame', () => { $('th-listen').classList.toggle('is-resting', !rest.ready() || acting); });
  $('th-save').addEventListener('click', saveAgain);
  $('th-next').addEventListener('click', next);
  $('th-done').addEventListener('click', finishMine);
  $('th-pop-go').addEventListener('click', () => answerPop(true));
  $('th-pop-later').addEventListener('click', () => answerPop(false));
  // Not while a record plays: it has to be heard.
  $('th-stop').addEventListener('click', () => { if (task && task.phase !== 'ending' && !table.playing()) end(); });
  $('th-more').addEventListener('click', () => { if (free() && task && !task.need && !$('th-more').hidden) { task.page += 1; renderOptions(); focusOn(firstSlip()); } });
  $('th-mean').addEventListener('click', () => {
    if (table.playing()) return;
    const on = !document.body.classList.contains('th-show-jp');
    if (!task || task.kind === 'room') japanese = on;
    setJapanese(on);
  });
})();
