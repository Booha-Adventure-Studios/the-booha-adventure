#!/usr/bin/env node
'use strict';

// Run the actual Daily Check module with a deliberately small DOM shim. This
// covers content loading, deterministic day construction, the full tap path,
// and the save/completion boundary without requiring a browser dependency.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(ROOT, 'js/daily-check.js'), 'utf8');

class FakeElement {
  constructor(tagName) {
    this.tagName = tagName;
    this.children = [];
    this.parentNode = null;
    this.listeners = {};
    this.className = '';
    this.dataset = {};
    this.style = {
      cssText: '',
      setProperty() {},
    };
    this.attributes = {};
    this._textContent = '';
  }

  set textContent(value) {
    this._textContent = String(value ?? '');
    this.children = [];
  }

  get textContent() { return this._textContent; }

  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  removeChild(child) {
    const index = this.children.indexOf(child);
    if (index >= 0) this.children.splice(index, 1);
    child.parentNode = null;
  }

  remove() {
    if (this.parentNode) this.parentNode.removeChild(this);
  }

  setAttribute(name, value) { this.attributes[name] = String(value); }

  addEventListener(type, handler) {
    (this.listeners[type] ||= []).push(handler);
  }

  click() {
    for (const handler of this.listeners.click || []) handler({
      clientX: 0,
      clientY: 0,
      target: this,
    });
  }

  get classList() {
    const names = () => new Set(String(this.className || '').split(/\s+/).filter(Boolean));
    const write = set => { this.className = [...set].join(' '); };
    return {
      add: (...items) => { const set = names(); items.forEach(item => set.add(item)); write(set); },
      remove: (...items) => { const set = names(); items.forEach(item => set.delete(item)); write(set); },
      toggle: (item, force) => {
        const set = names();
        const next = force === undefined ? !set.has(item) : Boolean(force);
        if (next) set.add(item); else set.delete(item);
        write(set);
        return next;
      },
      contains: item => names().has(item),
    };
  }

  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }

  animate() { return { onfinish: null }; }
}

class FakeAudio extends FakeElement {
  constructor() {
    super('audio');
    this.paused = true;
    this.currentTime = 0;
    this.src = '';
  }

  pause() { this.paused = true; }
  play() {
    FakeAudio.plays += 1; FakeAudio.last = this;
    if (FakeAudio.refuse) return Promise.reject(Object.assign(new Error('refused'), { name: FakeAudio.refuse }));
    this.paused = false;
    return Promise.resolve();
  }
  emit(type) { for (const handler of this.listeners[type] || []) handler(); }
}

FakeAudio.plays = 0;
FakeAudio.refuse = null;

function makeStorage() {
  const values = new Map([['booha_last_curr', 'pb']]);
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
  };
}

function makeCards(prefix) {
  return Array.from({ length: 15 }, (_, index) => ({
    n: index + 1,
    en: `${prefix} answer ${index + 1}`,
    jp: `${prefix} 日本語 ${index + 1}`,
    hira: `${prefix} ひらがな ${index + 1}`,
    mp3: `${prefix}-${index + 1}.mp3`,
  }));
}

function makeHistoricalCards(prefix) {
  return Array.from({ length: 15 }, (_, index) => ({
    n: index + 46,
    en: `${prefix} old answer ${index + 1}`,
    jp: `${prefix} old 日本語 ${index + 1}`,
    hira: `${prefix} old ひらがな ${index + 1}`,
    mp3: `${prefix}-old-${index + 1}.mp3`,
  }));
}

const save = {
  meta: { checkIn: {} },
};
let checkpointCount = 0;
const saveFile = {
  load() { return save; },
  patch(section, patch) {
    save[section] = Object.assign(save[section] || {}, patch);
    return true;
  },
};

const body = new FakeElement('body');
const head = new FakeElement('head');
const documentElement = new FakeElement('html');
documentElement.dataset.season = 'default';
const document = {
  body,
  head,
  documentElement,
  createElement(tagName) { return tagName === 'audio' ? new FakeAudio() : new FakeElement(tagName); },
  getElementById() { return null; },
  dispatchEvent() {},
};

const contentResponses = new Map();
for (const type of ['vocab', 'sentences', 'questions']) {
  contentResponses.set(`content/pb/september/${type}.json`, {
    ok: true,
    async json() { return { cards: makeCards(type) }; },
  });
}
const historicalCards = makeHistoricalCards('historical-vocab');

function findDescendant(root, predicate) {
  for (const child of root.children) {
    if (predicate(child)) return child;
    const nested = findDescendant(child, predicate);
    if (nested) return nested;
  }
  return null;
}

let clock = null;
let todayKey = '2026-09-25';
let currentWeek = { monthSlug: 'september', weekNumber: 1, weekId: 'september-w1', weekStart: '2026-09-20', occurrenceKey: '2026-09-20|september-w1' };
function advance(ms) {
  const end = clock.now + ms;
  for (;;) {
    const due = clock.timers.filter(t => t.at <= end).sort((a, b) => a.at - b.at)[0];
    if (!due) break;
    clock.timers.splice(clock.timers.indexOf(due), 1);
    clock.now = due.at;
    due.callback();
  }
  clock.now = end;
}

class ClockDate extends Date {
  static now() { return clock ? 1e12 + clock.now : Date.now(); }
}

const context = {
  console,
  Date: ClockDate,
  document,
  localStorage: makeStorage(),
  // Like the real page: identity ready, tab session storage available
  // (Daily Check events use both; see tests/daily-check-states.test.cjs).
  sessionStorage: makeStorage(),
  BOOHA_READY: true,
  fetch(url) {
    const response = contentResponses.get(url);
    if (response) return Promise.resolve(response);
    if (/^content\/pb\/(august|july)\/vocab\.json$/.test(url)) {
      return Promise.resolve({ ok: true, async json() { return { cards: historicalCards }; } });
    }
    return Promise.reject(new Error(`unexpected fetch: ${url}`));
  },
  // Immediate by default; the ▶ cooldown checks switch to a hand-driven clock.
  setTimeout(callback, ms) {
    if (!clock) { callback(); return 1; }
    clock.timers.push({ at: clock.now + (ms || 0), callback });
    return clock.timers.length;
  },
  clearTimeout() {},
  requestAnimationFrame(callback) { callback(); },
  Audio: FakeAudio,
  CustomEvent: class CustomEvent {
    constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
  },
  window: {},
  CALENDAR: {
    getTodayKey() { return todayKey; },
    getCurrentCurriculumWeek(now) {
      if (now) {
        return { monthSlug: 'august', weekNumber: 4, weekId: 'august-w4', weekStart: '2026-08-23' };
      }
      return currentWeek;
    },
  },
  BoohaSaveFile: saveFile,
  BoohaSync: { checkpoint() { checkpointCount++; } },
};
context.window = context;
context.window.BoohaSaveFile = saveFile;
context.window.BoohaSync = context.BoohaSync;
context.window.Audio = FakeAudio;
vm.createContext(context);
// index.html and profile.html load js/core/media-config.js before daily-check.js.
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'core', 'media-config.js'), 'utf8'), context, { filename: 'js/core/media-config.js' });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/daily-check-guard.js'), 'utf8'), context, { filename: 'js/daily-check-guard.js' });
// Stand-in for js/daily-check-sound.js: remembers what was played.
const sounds = { log: [], hushed: false };
context.window.DailyCheckSound = {
  wake() {}, quiet(on) { sounds.hushed = !!on; },
  play(name) { if (!sounds.hushed) sounds.log.push(name); },
};
vm.runInContext(source, context, { filename: 'js/daily-check.js' });
const daily = context.window.BoohaDailyCheck;

// Plays one card the way a student does: hear it, wait for their turn, Next.
function nextIn(root) { return findDescendant(root, child => child.classList.contains('dc-next')); }
function finishCard(root, name = 'card') {
  advance(700);
  FakeAudio.last.emit('playing');
  assert.ok(!nextIn(root), `${name}: no Next while the voice plays`);
  advance(600);
  FakeAudio.last.emit('ended');
  assert.ok(!nextIn(root), `${name}: no Next while it is their turn`);
  advance(7000);
  const next = nextIn(root);
  assert.ok(next, `${name} must offer Next; children: ${root.children.map(child => child.className).join(',')}`);
  next.click();
}

(async () => {
  const content = await daily.loadContent('pb');
  assert.strictEqual(content.sets.vocab.length, 15);
  assert.strictEqual(content.sets.sentences.length, 15);
  assert.strictEqual(content.sets.questions.length, 15);
  assert.ok(content.spacedReview, 'Daily Check should load an optional spaced-review vocabulary item');
  assert.ok(content.spacedReview.weeksAgo >= 3 && content.spacedReview.weeksAgo <= 8);
  assert.ok(content.spacedReview.item.en.startsWith('historical-vocab old'));

  const day = daily.buildDay(content);
  assert.deepStrictEqual(Object.fromEntries(Object.entries(day.picks).map(([key, items]) => [key, items.length])), {
    vocab: 5, sentences: 5, questions: 5,
  });
  assert.strictEqual(day.quiz.length, 5);
  assert.ok(day.quiz.every(question => question.choices.length === 4));
  assert.strictEqual(day.quiz.filter(question => question.isSpacedReview).length, 1,
    'exactly one quiz item should come from spaced review');
  assert.ok(day.quiz.find(question => question.isSpacedReview).reviewWeeksAgo >= 3);

  // 2026-11-08: a skip is a dailyCheckEvents entry, never a checkIn record.
  assert.ok(daily.markSkip('pb'), 'markSkip returns the new event id');
  assert.strictEqual(daily.todaySummary().st, null);
  assert.strictEqual(daily.todaySummary().state, 'skipped');
  assert.strictEqual(daily.markDone(80, 'pb'), true);
  assert.deepStrictEqual({ ...daily.todaySummary() }, {
    key: '2026-09-25', st: 'done', state: 'done', done: true, first: 80, best: 80,
    attempts: 1, hasRetakes: false, curr: 'pb',
  });
  assert.strictEqual(daily.markDone(100, 'pb'), true);
  assert.strictEqual(daily.todaySummary().best, 100);
  assert.strictEqual(daily.todaySummary().attempts, 2);
  assert.strictEqual(daily.streak(), 1);

  let completionPct = null;
  clock = { now: 0, timers: [] };
  daily.run({
    curr: 'pb',
    recordSkipOnCancel: false,
    onDone(pct) { completionPct = pct; },
  });
  await Promise.resolve();
  await new Promise(resolve => setImmediate(resolve));

  const root = body.children.find(child => child.className.includes('dc-root'));
  assert.ok(root, 'Daily Check runner must mount its real overlay');

  // Five cards in each of the three review sections.
  for (let i = 0; i < 15; i += 1) finishCard(root, `review card ${i + 1}`);

  // The five quiz choices advance through the real timer callbacks,
  // regardless of whether the first choice is correct.
  for (let i = 0; i < 5; i += 1) {
    advance(400);
    FakeAudio.last.emit('ended');   // a listening question opens once its clip has played
    advance(1600);                  // a reading one after a moment to read
    const choice = findDescendant(root, child => child.classList.contains('dc-choice'));
    assert.ok(choice, `quiz question ${i + 1} must expose choices; children: ${root.children.map(child => child.className).join(',')}`);
    choice.click();
    advance(6000);
  }
  clock = null;

  const finish = root.children.find(child => child.classList.contains('dc-btn'));
  assert.ok(finish, 'completed quiz must expose its completion button');
  finish.click();
  assert.strictEqual(typeof completionPct, 'number');
  assert.strictEqual(daily.todaySummary().attempts, 3);
  assert.ok(checkpointCount >= 3, 'Daily Check completion and retakes must checkpoint Adventure sync');

  /* ── The week's deal ── */
  const TYPES = ['vocab', 'sentences', 'questions'];
  const DAYS = ['2026-09-20', '2026-09-21', '2026-09-22', '2026-09-23', '2026-09-24', '2026-09-25', '2026-09-26'];
  const done = (curr, retries) => ({ st: 'done', pct: 80, curr, ts: 1, retries: retries || [] });
  const asClass = curr => Object.assign({}, content, { curr });
  const shown = (curr, date, log) => {
    todayKey = date;
    save.meta.checkIn = log;
    const built = daily.buildDay(Object.assign(asClass(curr), { day: date }));
    return Object.fromEntries(TYPES.map(type => [type, Array.from(built.picks[type], card => card.n)]));
  };
  const sorted = list => list.slice().sort((a, b) => a - b);
  const all15 = Array.from({ length: 15 }, (_, i) => i + 1);

  for (const curr of ['pb', 'br', 'bc']) {
    for (let a = 0; a < 7; a += 1) for (let b = a + 1; b < 7; b += 1) for (let c = b + 1; c < 7; c += 1) {
      const log = {};
      const seen = { vocab: [], sentences: [], questions: [] };
      for (const i of [a, b, c]) {
        const cards = shown(curr, DAYS[i], log);
        TYPES.forEach(type => seen[type].push(...cards[type]));
        log[DAYS[i]] = done(curr);
      }
      TYPES.forEach(type => assert.deepStrictEqual(sorted(seen[type]), all15,
        `${curr} ${type}: checks on days ${a},${b},${c} must cover all 15 cards`));
    }
  }

  const week = { [DAYS[0]]: done('pb'), [DAYS[1]]: { st: 'skip', pct: null, curr: 'pb' } };
  assert.deepStrictEqual(shown('pb', DAYS[2], week), shown('pb', DAYS[4], week), 'a skipped or missed day uses up no cards');
  assert.notDeepStrictEqual(shown('pb', DAYS[2], week), shown('pb', DAYS[0], {}), 'the second check deals new cards');
  assert.deepStrictEqual(shown('pb', DAYS[0], { '2026-09-19': done('pb') }), shown('pb', DAYS[0], {}), 'last week does not count');

  // Class A, then B, then A again on one date.
  const firstA = shown('pb', DAYS[2], {});
  const firstB = shown('br', DAYS[2], {});
  save.meta.checkIn = {};
  todayKey = DAYS[2];
  daily.markDone(60, 'pb');
  assert.deepStrictEqual(shown('br', DAYS[2], save.meta.checkIn), firstB, 'class B starts its own deck');
  daily.markDone(100, 'br');
  assert.deepStrictEqual(shown('pb', DAYS[2], save.meta.checkIn), firstA, 'a same-day retake of A matches its first try');
  daily.markDone(100, 'pb');
  const both = save.meta.checkIn;
  assert.strictEqual(both[DAYS[2]].curr, 'pb');
  assert.strictEqual(both[DAYS[2]].pct, 60, 'the first class and score stay on the day record');
  const onlyOne = curr => ({ [DAYS[2]]: done(curr) });
  assert.deepStrictEqual(shown('pb', DAYS[3], both), shown('pb', DAYS[3], onlyOne('pb')), 'A moves on by one');
  assert.deepStrictEqual(shown('br', DAYS[3], both), shown('br', DAYS[3], onlyOne('br')), 'B moves on by one');
  assert.deepStrictEqual(shown('bc', DAYS[3], both), shown('bc', DAYS[3], {}), 'a class not taken does not move');

  // A repeated fifth week shuffles again.
  save.meta.checkIn = {};
  const firstWeek = shown('pb', DAYS[0], {});
  currentWeek = Object.assign({}, currentWeek, { weekStart: '2026-09-27', occurrenceKey: '2026-09-27|september-w1' });
  todayKey = '2026-09-27';
  const repeated = daily.buildDay(await daily.loadContent('pb'));
  assert.notDeepStrictEqual(Array.from(repeated.picks.vocab, card => card.n), firstWeek.vocab, 'a repeated week gets a new order');

  /* ── No two choices with the same Japanese, on the real content ── */
  const real = (curr, month, type) =>
    JSON.parse(fs.readFileSync(path.join(ROOT, 'content', curr, month, type + '.json'), 'utf8')).cards;
  let sharedWeeks = 0;
  for (const [curr, month, wk] of [['pb', 'april', 1], ['pb', 'april', 4], ['pb', 'march', 1], ['pb', 'may', 2], ['bc', 'april', 1], ['bc', 'march', 1]]) {
    const key = curr === 'pb' ? 'hira' : 'jp';
    const slice = type => real(curr, month, type).filter(card => card.n > (wk - 1) * 15 && card.n <= wk * 15);
    const sets = Object.fromEntries(TYPES.map(type => [type, slice(type)]));
    const jp = card => String(card[key] || card.jp).replace(/\s+/g, '');
    if (new Set(sets.vocab.map(jp)).size < 15) sharedWeeks += 1;
    save.meta.checkIn = {};
    for (let i = 0; i < 300; i += 1) {
      todayKey = new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10);
      const built = daily.buildDay({
        curr, sets, week: { weekStart: todayKey, occurrenceKey: `${todayKey}|x` },
        spacedReview: { item: sets.vocab[i % 15], cards: sets.vocab, weeksAgo: 4 },
      });
      built.quiz.forEach(question => {
        const labels = question.choices.map(choice => jp(sets[question.type].find(card => card.n === choice.n)));
        assert.strictEqual(labels.length, 4);
        assert.strictEqual(new Set(labels).size, 4, `${curr} ${month} w${wk}: two choices share the same Japanese (${labels})`);
      });
    }
  }
  assert.strictEqual(sharedWeeks, 6, 'these weeks must really contain same-Japanese pairs, or this check proves nothing');

  /* ── Two listening, two reading, one older word ── */
  for (const curr of ['pb', 'br', 'bc']) for (let i = 0; i < 200; i += 1) {
    todayKey = new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10);
    save.meta.checkIn = {};
    const built = daily.buildDay(Object.assign({}, content, { curr, day: todayKey }));
    const listening = built.quiz.filter(q => q.mode === 'listen');
    assert.strictEqual(built.quiz.length, 5);
    assert.strictEqual(listening.length, 2);
    assert.strictEqual(listening.filter(q => q.type === 'vocab').length, 1, 'one listening word, one sentence or question');
    assert.ok(listening.every(q => q.mp3 && q.en && !q.isSpacedReview));
    assert.strictEqual(built.quiz.filter(q => q.isSpacedReview).length, 1);
    const own = built.quiz.filter(q => !q.isSpacedReview).map(q => q.type + q.answerN);
    assert.strictEqual(new Set(own).size, own.length, 'no card is asked twice');
    const plain = daily.buildDay(Object.assign({}, content, { curr, day: todayKey, spacedReview: null }));
    assert.strictEqual(plain.quiz.filter(q => q.mode === 'read').length, 3, 'without an older word, a third reading question');
  }

  /* ── The listening screen ── */
  const settle = async () => { for (let i = 0; i < 4; i += 1) await new Promise(resolve => setImmediate(resolve)); };
  const overlayNow = () => body.children.find(child => child.className.includes('dc-root'));
  const choicesNow = () => {
    const list = overlayNow().children.find(child => child.classList.contains('dc-choices'));
    return list ? list.children.slice() : [];
  };
  const playNow = () => findDescendant(overlayNow(), child => child.classList.contains('dc-audio'));
  const isListening = () => !!findDescendant(overlayNow(), child => child.classList.contains('dc-listen'));
  const japanese = text => /[ぁ-ん一-龠]/.test(text);
  async function openQuiz() {
    clock = { now: 0, timers: [] };
    let result = null;
    daily.run({ curr: 'pb', recordSkipOnCancel: false, onDone(pct) { result = pct; } });
    await settle();
    for (let i = 0; i < 15; i += 1) {
      finishCard(overlayNow());
    }
    return { result: () => result };
  }
  // Answers questions until the next listening one (or the end).
  function skipToListening() {
    while (choicesNow().length && !isListening()) {
      const answered = choicesNow()[0];
      for (let ms = 0; ms < 1550; ms += 50) advance(50);
      answered.click();
      // Small steps, so the listening question is caught before its clip starts.
      for (let ms = 0; ms < 7000 && choicesNow()[0] === answered; ms += 50) advance(50);
    }
    assert.ok(choicesNow().length, 'a listening question must come up');
  }
  function finishQuiz() {
    for (let i = 0; i < 5 && choicesNow().length; i += 1) {
      advance(400);
      if (isListening()) FakeAudio.last.emit('ended');
      advance(1600);
      choicesNow()[0].click();
      advance(6000);
    }
    const end = overlayNow().children.find(child => child.classList.contains('dc-btn'));
    assert.ok(end, 'the quiz must reach its result');
    end.click();
    clock = null;
  }

  currentWeek = { monthSlug: 'september', weekNumber: 1, weekId: 'september-w1', weekStart: '2026-09-20', occurrenceKey: '2026-09-20|september-w1' };
  todayKey = '2026-09-22';
  save.meta.checkIn = {};
  let quizRun = await openQuiz();
  skipToListening();
  const heardAt = () => FakeAudio.plays;
  let before = heardAt();
  assert.ok(choicesNow().every(c => c.classList.contains('locked') && japanese(c.textContent)), 'the choices are Japanese and closed');
  advance(400);
  assert.strictEqual(heardAt(), before + 1, 'the clip plays by itself');
  choicesNow()[0].click();
  assert.ok(isListening() && !choicesNow().some(c => /right|wrong/.test(c.className)), 'no answer before the clip has played');
  FakeAudio.last.emit('playing');
  for (let i = 0; i < 10; i += 1) playNow().click();
  assert.strictEqual(heardAt(), before + 1, 'mashing does not restart it');
  FakeAudio.last.emit('ended');
  assert.ok(choicesNow().every(c => !c.classList.contains('locked')), 'the choices open when it ends');
  advance(1600);
  playNow().click();
  assert.strictEqual(heardAt(), before + 2, 'it can be replayed');
  choicesNow()[0].click();
  const said = findDescendant(overlayNow(), child => child.classList.contains('dc-en'));
  assert.ok(said && / answer \d+$/.test(said.textContent), 'the English appears after the answer');
  assert.ok(!playNow());
  advance(6000);
  finishQuiz();
  assert.strictEqual(typeof quizRun.result(), 'number');

  // Autoplay refused: still listening, however long they wait.
  quizRun = await openQuiz();
  skipToListening();
  FakeAudio.refuse = 'NotAllowedError';
  advance(400);
  await settle();
  assert.ok(playNow().classList.contains('nudge'), '▶ asks for a tap');
  advance(120000);
  assert.ok(isListening() && choicesNow().every(c => c.classList.contains('locked')), 'waiting never turns it into reading');
  FakeAudio.refuse = null;
  playNow().click();
  FakeAudio.last.emit('ended');
  assert.ok(choicesNow().every(c => !c.classList.contains('locked')));
  choicesNow()[0].click();
  advance(6000);
  finishQuiz();

  // Paused part way (a call, the app in the background): wait for a tap.
  quizRun = await openQuiz();
  skipToListening();
  advance(400);
  FakeAudio.last.emit('playing');
  FakeAudio.last.pause();
  advance(60000);
  assert.ok(isListening() && playNow().classList.contains('nudge'), 'a paused clip waits; it is not a stall');
  playNow().click();
  FakeAudio.last.emit('ended');
  finishQuiz();

  // A broken file and a stall both become reading, and the quiz still finishes.
  for (const how of ['error', 'unsupported', 'stall']) {
    quizRun = await openQuiz();
    skipToListening();
    if (how === 'unsupported') FakeAudio.refuse = 'NotSupportedError';
    advance(400);
    await settle();
    if (how === 'error') FakeAudio.last.emit('error');
    if (how === 'stall') {
      FakeAudio.last.emit('playing');
      advance(6000);
      FakeAudio.last.currentTime = 0.5;
      FakeAudio.last.emit('timeupdate');
      advance(6000);
      assert.ok(isListening(), 'a slow clip that is still moving is not a stall');
      advance(2100);
    }
    FakeAudio.refuse = null;
    assert.ok(!isListening(), `${how}: becomes a reading question`);
    assert.strictEqual(choicesNow().length, 4);
    assert.ok(choicesNow().every(c => c.classList.contains('locked') && !japanese(c.textContent)), 'reading choices are English, and closed for a moment');
    choicesNow()[0].click();
    assert.ok(!choicesNow().some(c => /right|wrong/.test(c.className)), 'a tap meant for the old choices is ignored');
    advance(500);
    finishQuiz();
    assert.strictEqual(typeof quizRun.result(), 'number', `${how}: the check still finishes`);
  }

  /* ── Finished after midnight ── */
  const nextWeek = { monthSlug: 'september', weekNumber: 1, weekId: 'september-w1', weekStart: '2026-09-27', occurrenceKey: '2026-09-27|september-w1' };
  const thisWeek = currentWeek;
  todayKey = '2026-09-26';
  save.meta.checkIn = {};
  await openQuiz();
  todayKey = '2026-09-27';
  currentWeek = nextWeek;
  finishQuiz();
  assert.deepStrictEqual(Object.keys(save.meta.checkIn), ['2026-09-26'], 'opened Saturday, finished Sunday: saved as Saturday');
  assert.strictEqual(daily.todayState(), 'pending', 'Sunday still has its own check');
  currentWeek = thisWeek;
  todayKey = '2026-09-22';
  save.meta.checkIn = {};
  await openQuiz();
  todayKey = '2026-09-23';
  finishQuiz();
  assert.deepStrictEqual(Object.keys(save.meta.checkIn), ['2026-09-23'], 'midnight inside a week: saved as today, as before');

  /* ── ▶ cooldown ── */
  todayKey = '2026-09-28';
  save.meta.checkIn = {};
  clock = { now: 0, timers: [] };
  daily.run({ curr: 'pb', recordSkipOnCancel: false });
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));
  const overlay = overlayNow();
  const headNow = () => findDescendant(overlayNow(), child => child.classList.contains('dc-head')).textContent;
  const numberNow = () => (findDescendant(overlayNow(), child => child.classList.contains('dc-three')) || {}).textContent;
  const wordsNow = () => { const en = findDescendant(overlayNow(), child => child.classList.contains('dc-en')); return en.children.map(c => c.textContent).filter(Boolean).join(' '); };
  const tapScreen = (target = overlayNow()) => { for (const f of overlayNow().listeners.pointerdown || []) f({ target }); };

  /* ── Listen, YOUR TURN 3-2-1, then Next. Vocabulary too. ── */
  advance(700);
  assert.strictEqual(headNow(), 'LISTEN');
  FakeAudio.last.duration = 2;
  FakeAudio.last.emit('playing');
  advance(2000);
  FakeAudio.last.emit('ended');
  assert.strictEqual(headNow(), 'YOUR TURN', 'a word gets its own turn');
  assert.ok(!numberNow(), 'the words land first');
  advance(260);
  assert.strictEqual(numberNow(), '3');
  advance(350);
  assert.strictEqual(numberNow(), '2');
  advance(350);
  assert.strictEqual(numberNow(), '1');
  advance(350);
  assert.ok(!numberNow(), 'the count disappears');
  assert.ok(findDescendant(overlay, c => c.classList.contains('dc-en')).classList.contains('turn'), 'the green sweep starts');
  advance(3500);
  assert.ok(!nextIn(overlay), 'a two-second word gives 3.6 seconds to say it');
  advance(200);
  assert.ok(nextIn(overlay), 'then Next appears');
  nextIn(overlay).click();
  assert.ok(nextIn(overlay), 'a tap that was already coming down does not press it');

  /* ── ▶ cooldown ── */
  advance(500);
  const play = findDescendant(overlay, child => child.classList.contains('dc-audio'));
  assert.ok(play, 'Listen comes back with Next');
  const base = FakeAudio.plays;
  const mash = () => { for (let i = 0; i < 20; i += 1) play.click(); return FakeAudio.plays - base; };
  assert.strictEqual(mash(), 1, 'mashing Listen plays it once');
  FakeAudio.last.emit('playing');
  advance(700);
  assert.strictEqual(mash(), 1, 'mashing during the clip never restarts it');
  FakeAudio.last.emit('ended');
  assert.ok(play.classList.contains('locked'), 'the button dims while it rests');
  advance(1400);
  assert.strictEqual(mash(), 1, 'mashing during the rest does nothing');
  advance(200);
  assert.ok(!play.classList.contains('locked'));
  assert.strictEqual(mash(), 2, 'after the rest it plays again, once');
  FakeAudio.last.emit('error');
  assert.strictEqual(mash(), 3, 'a failed clip can be tried again at once');
  advance(2600);
  assert.strictEqual(mash(), 4, 'a clip that never starts can be tried again');
  for (let i = 0; i < 30; i += 1) tapScreen();
  assert.strictEqual(headNow(), 'GOOD!', 'taps on a ready card are never mashing');

  /* ── Mashing ── */
  const firstWord = daily.buildDay(await daily.loadContent('pb')).picks.vocab[0].en;
  nextIn(overlay).click();
  const second = wordsNow();
  for (let i = 0; i < 12; i += 1) tapScreen();
  assert.strictEqual(headNow(), 'LISTEN', 'taps while the clip is still loading do not count');
  FakeAudio.last.emit('playing');
  advance(500);
  tapScreen();
  assert.strictEqual(headNow(), 'LISTEN', 'one early tap is nothing');
  tapScreen();
  assert.strictEqual(headNow(), 'TOO FAST!');
  advance(1400);
  assert.strictEqual(headNow(), 'LISTEN', 'the warning goes away');
  advance(4000);
  assert.strictEqual(sounds.log.filter(name => name === 'warn').length, 1, 'the warning is heard');
  sounds.log.length = 0;
  for (let i = 0; i < 3; i += 1) tapScreen();
  assert.strictEqual(headNow(), 'TOO FAST!', 'warned again on the same card');
  assert.ok(!sounds.log.includes('warn'), 'but the warning sound plays only once a card');
  for (let i = 0; i < 3; i += 1) tapScreen();
  assert.strictEqual(headNow(), 'BOOHA IS ANGRY!');
  assert.ok(sounds.log.includes('angry') && sounds.hushed, 'he growls once, then every effect is off');
  const againNow = () => findDescendant(overlayNow(), child => child.classList.contains('dc-again'));
  advance(4900);
  assert.ok(!againNow(), 'a short wait');
  advance(200);
  againNow().click();
  assert.ok(againNow(), 'mashing does not press Try again either');
  advance(500);
  againNow().click();
  assert.strictEqual(wordsNow(), firstWord, 'back to the first of the five');
  assert.notStrictEqual(second, firstWord);
  assert.ok(findDescendant(overlayNow(), child => child.classList.contains('dc-quiet')));

  // Closing and opening again does not calm him down; finishing five cards does.
  findDescendant(overlayNow(), child => child.classList.contains('dc-close')).click();
  sounds.hushed = false;
  daily.run({ curr: 'pb', recordSkipOnCancel: false });
  await settle();
  assert.ok(sounds.hushed, 'still angry');
  for (let i = 0; i < 4; i += 1) finishCard(overlayNow());
  assert.ok(sounds.hushed);
  finishCard(overlayNow());
  assert.ok(!sounds.hushed, 'five cards done properly: effects are back');

  // A new part: its name at the top dances, and nothing covers the card.
  const dancing = () => { const nm = findDescendant(overlayNow(), child => child.classList.contains('dance')); return nm && nm.children.map(letter => letter.textContent).join(''); };
  assert.strictEqual(dancing(), 'Sentences');
  assert.ok(!findDescendant(overlayNow(), child => child.classList.contains('dc-banner')));

  // A broken clip: read it instead, and never angry.
  advance(850);
  FakeAudio.last.emit('error');
  assert.strictEqual(headNow(), 'READ');
  for (let i = 0; i < 20; i += 1) tapScreen();
  assert.strictEqual(headNow(), 'READ', 'a broken clip is not the student\'s fault');
  advance(20000);
  assert.ok(nextIn(overlayNow()), 'and nobody gets stuck');
  nextIn(overlayNow()).click();
  // A clip that never starts.
  advance(6100);
  assert.strictEqual(headNow(), 'READ');
  advance(20000);
  nextIn(overlayNow()).click();
  for (let i = 0; i < 8; i += 1) finishCard(overlayNow());

  // The quiz: anger keeps the answers already given and returns to the same question.
  const onDot = () => { const bar = findDescendant(overlayNow(), child => child.classList.contains('dc-bar')); return bar.attributes['aria-label']; };
  advance(400);
  if (isListening()) FakeAudio.last.emit('ended');
  advance(1600);
  choicesNow()[0].click();
  for (let ms = 0; ms < 7000 && onDot() === 'Quiz 1 / 5'; ms += 50) advance(50);
  assert.strictEqual(onDot(), 'Quiz 2 / 5');
  advance(460);
  if (isListening()) FakeAudio.last.emit('playing');
  for (let i = 0; i < 6; i += 1) tapScreen();
  assert.strictEqual(headNow(), 'BOOHA IS ANGRY!');
  advance(5600);
  againNow().click();
  assert.strictEqual(onDot(), 'Quiz 2 / 5', 'not a second try at question 1');
  save.meta.checkIn = {};
  for (let i = 0; i < 4; i += 1) {
    advance(400);
    if (isListening()) FakeAudio.last.emit('ended');
    advance(1600);
    choicesNow()[0].click();
    advance(6000);
  }
  assert.strictEqual(daily.todaySummary().st, 'done', 'an angry check that is finished properly counts');
  assert.ok(!sounds.hushed);

  /* ── The sweeps follow the voice, not the silence around it ── */
  // Every clip: 0.2 s of faint hiss, 1.5 s of voice, 1.3 s of faint hiss.
  const audioRoot = context.window.BOOHA_MEDIA.audioRoot;
  const pageFetch = context.fetch, voiceReads = [];
  context.fetch = url => {
    if (!url.startsWith(audioRoot)) return pageFetch(url);
    voiceReads.push(url);
    return Promise.resolve({ ok: true, async arrayBuffer() { return {}; } });
  };
  context.window.OfflineAudioContext = class {
    decodeAudioData(data, done) {
      const rate = 1000;
      const samples = Float32Array.from({ length: 3000 }, (_, i) => (i >= 200 && i < 1700 ? 0.5 : 0.01) * (i % 2 ? 1 : -1));
      done({ sampleRate: rate, getChannelData: () => samples });
    }
  };
  const sweeps = [];
  const plainAnimate = FakeElement.prototype.animate;
  FakeElement.prototype.animate = function (frames, timing) {
    if (this.classList.contains('dc-w')) sweeps.push(timing);
    return { currentTime: 0, cancel() {} };
  };
  // [first word starts, last word ends] of the newest sweep, in ms
  const lastSweep = () => {
    const n = wordsNow().split(' ').length, mine = sweeps.slice(-n);
    return [Math.round(mine[0].delay), Math.round(mine[n - 1].delay + mine[n - 1].duration)];
  };
  const speakCard = (sayMs, name) => {
    FakeAudio.last.duration = 3;
    FakeAudio.last.emit('playing');
    assert.deepStrictEqual(lastSweep(), [200, 1700], `${name}: gold starts and stops with the voice`);
    FakeAudio.last.emit('ended');
    advance(1300);
    assert.deepStrictEqual(lastSweep(), [0, sayMs], `${name}: green takes ${sayMs} ms`);
    advance(sayMs - 50);
    assert.ok(!nextIn(overlayNow()), `${name}: GOOD waits for the green sweep`);
    advance(100);
    assert.strictEqual(headNow(), 'GOOD!');
    advance(500);
    nextIn(overlayNow()).click();
  };
  save.meta.checkIn = {};
  todayKey = '2026-09-29';
  while (overlayNow()) overlayNow().remove();                    // the finished check above
  daily.run({ curr: 'pb', recordSkipOnCancel: false });
  await settle();
  for (let i = 0; i < 15; i += 1) {
    if (i % 5 === 0) advance(850);
    await settle();
    if (i < 5) speakCard(2700, 'Words');                         // 1.5 s x 1.8
    else speakCard(2500, i < 10 ? 'Sentences' : 'Questions');    // 1.5 s x 1.4 is under the 2.5 s minimum
  }
  assert.strictEqual(voiceReads.length, 15, 'each clip is read once');
  FakeElement.prototype.animate = plainAnimate;
  delete context.window.OfflineAudioContext;
  context.fetch = pageFetch;

  /* ── The Daily Test on the same quiz (js/daily-test.js) ── */
  const answerNow = right => {
    advance(400);
    const bar = findDescendant(overlayNow(), child => child.classList.contains('dc-bar'));
    if (isListening()) { FakeAudio.last.emit('playing'); FakeAudio.last.emit('ended'); }
    advance(1600);
    const n = Number(/(\d+) \/ 10/.exec(bar.attributes['aria-label'])[1]);
    const q = testRun.quiz[n - 1];
    const at = q.choices.findIndex(c => (c.n === q.answerN) === right);
    choicesNow()[at].click();
    return n;
  };
  const testRun = { log: [], quiz: null, missed: 0 };
  const hooks = {
    length: 10,
    build(content) {
      const cards = content.sets.vocab;
      testRun.quiz = cards.slice(0, 10).map((c, i) => Object.assign(daily.makeQuizItem('pb', c, cards, 'vocab', 's' + i), i === 1 ? { mode: 'listen' } : {}));
      return testRun.quiz;
    },
    onAnswer(content, n, right, question) {
      assert.strictEqual(question, testRun.quiz[n - 1], 'the hook receives the actual question');
      testRun.log.push([content.day, n, right]);
    },
    onMiss() { testRun.missed += 1; }
  };
  const startTest = async () => {
    while (overlayNow()) overlayNow().remove();
    clock = { now: 0, timers: [] };                              // nothing left over from the check above
    save.meta.checkIn = {}; testRun.log = []; testRun.missed = 0;
    todayKey = '2026-09-30';
    daily.run({ curr: 'pb', test: hooks });
    await settle();
  };
  await startTest();
  assert.strictEqual(answerNow(true), 1);
  advance(6000);
  assert.strictEqual(answerNow(true), 2, 'a listening question');
  advance(6000);
  todayKey = '2026-10-01';                                       // midnight in the middle
  answerNow(false);
  assert.deepStrictEqual(testRun.log.map(l => l.join()), ['2026-09-30,1,true', '2026-09-30,2,true', '2026-09-30,3,false'],
    'each answer is reported at the tap, with the day the test was opened');
  assert.strictEqual(testRun.missed, 0, 'the right answer is shown and heard first');
  advance(6000);
  assert.strictEqual(testRun.missed, 1);
  assert.ok(!overlayNow(), 'a miss ends the test');
  assert.deepStrictEqual(Object.keys(save.meta.checkIn), [], 'and finishes nothing');

  await startTest();
  for (let i = 0; i < 10; i += 1) {
    if (i === 9) todayKey = '2026-10-01';
    answerNow(true);
    if (i < 9) advance(6000);
  }
  const passed = save.meta.checkIn['2026-09-30'];
  assert.ok(passed && !save.meta.checkIn['2026-10-01'], 'a pass is saved at the final tap under the opening date');
  assert.deepStrictEqual([passed.st, passed.pct, passed.curr, passed.test], ['done', 100, 'pb', true]);
  advance(6000);
  assert.strictEqual(save.meta.checkIn['2026-09-30'].retries.length, 0, 'the result screen does not save the test again');

  await startTest();
  for (let i = 0; i < 9; i += 1) { answerNow(true); advance(6000); }
  answerNow(true);
  findDescendant(overlayNow(), child => child.classList.contains('dc-close')).click();
  advance(6000);
  assert.ok(!overlayNow(), 'closing during final-answer feedback dismisses the test');
  assert.strictEqual(save.meta.checkIn['2026-09-30'].pct, 100, 'closing during feedback preserves the pass');
  assert.strictEqual(save.meta.checkIn['2026-09-30'].retries.length, 0);

  await startTest();
  for (let i = 0; i < 9; i += 1) { answerNow(true); advance(6000); }
  const normalLoad = saveFile.load, normalPatch = saveFile.patch;
  saveFile.load = () => JSON.parse(JSON.stringify(save));
  saveFile.patch = () => false;
  answerNow(true);
  assert.ok(!save.meta.checkIn['2026-09-30'], 'a failed save must not award a pass');
  advance(6000);
  const retrySave = findDescendant(overlayNow(), child => child.textContent.includes('RETRY SAVE'));
  assert.ok(retrySave, 'a failed final-answer save offers the existing retry screen');
  saveFile.load = normalLoad;
  saveFile.patch = normalPatch;
  retrySave.click();
  assert.strictEqual(save.meta.checkIn['2026-09-30'].pct, 100);
  assert.strictEqual(save.meta.checkIn['2026-09-30'].retries.length, 0);
  clock = null;

  console.log('Daily Check runtime passed: content loading, day construction, skip/first-attempt/retake records, full 15-card runner, five-question quiz, completion, sync checkpoint, the three-check deal, same-Japanese choices, the listening questions and their fallbacks, the week change at midnight, the speaking turn and its 3-2-1, the play-button cooldown, the mashing rules, sweeps timed to the voice, and the Daily Test on the same quiz hold.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
