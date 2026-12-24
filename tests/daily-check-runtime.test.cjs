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
  play() { this.paused = false; FakeAudio.plays += 1; FakeAudio.last = this; return Promise.resolve(); }
  emit(type) { for (const handler of this.listeners[type] || []) handler(); }
}

FakeAudio.plays = 0;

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

const context = {
  console,
  Date,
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
vm.runInContext(source, context, { filename: 'js/daily-check.js' });
const daily = context.window.BoohaDailyCheck;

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
  for (let i = 0; i < 15; i += 1) {
    const next = root.children.find(child => child.classList.contains('dc-btn'));
    assert.ok(next, `review card ${i + 1} must expose a next button; children: ${root.children.map(child => child.className).join(',')}`);
    next.click();
  }

  // The five quiz choices advance through the real timer callback (immediate
  // in this harness), regardless of whether the first choice is correct.
  for (let i = 0; i < 5; i += 1) {
    const choice = findDescendant(root, child => child.classList.contains('dc-choice'));
    assert.ok(choice, `quiz question ${i + 1} must expose choices; children: ${root.children.map(child => child.className).join(',')}`);
    choice.click();
  }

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
    const built = daily.buildDay(asClass(curr));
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

  /* ── ▶ cooldown ── */
  todayKey = '2026-09-28';
  save.meta.checkIn = {};
  clock = { now: 0, timers: [] };
  daily.run({ curr: 'pb', recordSkipOnCancel: false });
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));
  const overlay = body.children.find(child => child.className.includes('dc-root'));
  const play = findDescendant(overlay, child => child.classList.contains('dc-audio'));
  assert.ok(play, 'a card must show its play button');
  const base = FakeAudio.plays;
  const mash = () => { for (let i = 0; i < 20; i += 1) play.click(); return FakeAudio.plays - base; };
  assert.strictEqual(mash(), 1, 'mashing before the clip starts plays it once');
  FakeAudio.last.emit('playing');
  advance(700);
  assert.strictEqual(mash(), 1, 'mashing during the clip never restarts it, and the opening autoplay does not double it');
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
  clock = null;

  console.log('Daily Check runtime passed: content loading, day construction, skip/first-attempt/retake records, full 15-card runner, five-question quiz, completion, sync checkpoint, the three-check deal, same-Japanese choices, and the play-button cooldown hold.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
