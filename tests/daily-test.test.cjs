'use strict';
// Daily Test (js/daily-test.js) with the real Daily Check module: when it
// opens, one try a day, fixed questions, its own date, what a pass does to the
// week's cards, and what the Adventure Log keeps.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

const WEEK = '2027-01-10';                                  // Sunday
const dayOf = i => new Date(Date.parse(WEEK + 'T00:00:00Z') + i * 86400000).toISOString().slice(0, 10);

let today = dayOf(0), curr = 'pb', failSave = false;
let save = { meta: {} };
const session = {};
const document = { addEventListener() {}, dispatchEvent() {} };
const ctx = {
  document, console: { error() {}, warn() {}, log() {} }, BOOHA_READY: true,
  CustomEvent: function (type, init) { this.type = type; this.detail = init && init.detail; },
  sessionStorage: { getItem: k => (k in session ? session[k] : null), setItem: (k, v) => { session[k] = String(v); } },
  localStorage: { getItem: k => (k === 'booha_userid' ? 'student-1' : null) },
  setTimeout() {},
  CALENDAR: {
    getTodayKey: () => today,
    getCurrentCurriculumWeek: () => ({ monthSlug: 'january', weekNumber: 2, weekId: 'january-w2', weekStart: WEEK, occurrenceKey: WEEK + '|january-w2' }),
  },
  BoohaCurriculum: { get: () => curr },
  BoohaSaveFile: {
    load: () => JSON.parse(JSON.stringify(save)),
    patch: (section, obj) => { if (failSave) return false; Object.assign(save[section], JSON.parse(JSON.stringify(obj))); return true; },
    patchDeep: (section, key, obj) => {
      if (failSave) return false;
      save[section][key] = Object.assign(save[section][key] || {}, JSON.parse(JSON.stringify(obj)));
      return true;
    },
  },
};
ctx.window = ctx;
vm.createContext(ctx);
for (const file of ['js/core/media-config.js', 'js/daily-check.js', 'js/daily-test.js']) vm.runInContext(read(file), ctx, { filename: file });
const DC = ctx.BoohaDailyCheck, DT = ctx.BoohaDailyTest;
const status = () => JSON.parse(JSON.stringify(DT.status()));
const reset = (checkIn = {}, day = dayOf(3)) => {
  save = { meta: { checkIn } }; today = day; curr = 'pb'; failSave = false;
  Object.keys(session).forEach(k => delete session[k]);
};
const check = (c = 'pb', more = {}) => Object.assign({ st: 'done', pct: 80, curr: c, ts: 1, retries: [] }, more);
const pass = (more = {}) => check('pb', Object.assign({ pct: 100, test: true }, more));
const days = (...recs) => Object.fromEntries(recs.map((r, i) => [dayOf(i), r]).filter(([, r]) => r));

/* ── When it opens ── */
reset({}, dayOf(0));
assert.deepStrictEqual(status(), { state: 'waiting', left: 3 }, 'a new week starts at three');
reset(days(check(), check()), dayOf(2));
assert.deepStrictEqual(status(), { state: 'waiting', left: 1 });
reset(days(check(), check(), check()), dayOf(2));
assert.deepStrictEqual(status(), { state: 'waiting', left: 0 }, 'the third check today opens it tomorrow');
today = dayOf(3);
assert.deepStrictEqual(status(), { state: 'open' });
curr = 'br';
assert.strictEqual(status().state, 'waiting', 'another class counts its own checks');
reset(days(check(), check('br'), check()), dayOf(3));
assert.deepStrictEqual(status(), { state: 'waiting', left: 1 }, 'only checks in this class count');
reset(days(check(), { st: 'skip' }, check()), dayOf(5));
assert.deepStrictEqual(status(), { state: 'waiting', left: 1 }, 'Friday: check today, test on Saturday');
reset(days(check()), dayOf(5));
assert.strictEqual(status().state, 'none', 'Friday with one check: never promised, there is no day left for it');
reset(days(check(), check(), null, null, null, null, check()), dayOf(6));
assert.strictEqual(status().state, 'none', 'the third check on Saturday: next week starts again');
reset(days(check(), check(), check(), check()), dayOf(3));
assert.strictEqual(status().state, 'none', 'no test once today is done');
ctx.BOOHA_READY = false;
assert.strictEqual(status().state, 'none', 'nothing before the student is known');
ctx.BOOHA_READY = true;

/* ── A pass is a finished day that deals no cards ── */
const dealt = () => DC.dealPosition('pb', WEEK, today);
reset(days(check(), check(), check(), pass()), dayOf(4));
assert.strictEqual(dealt(), 3, 'a pass moves no cards');
assert.strictEqual(DC.streak(), 4, 'but the streak goes on');
reset(days(check(), check(), check(), pass({ retries: [check()] })), dayOf(4));
assert.strictEqual(dealt(), 4, 'the normal check done after it does');
reset(days(check(), check(), check(), check('pb', { retries: [pass()] })), dayOf(4));
assert.strictEqual(dealt(), 4, 'a check, then a pass from another screen: one day, one hand');
reset(days(pass(), pass(), pass()), dayOf(3));
assert.deepStrictEqual(status(), { state: 'waiting', left: 3 }, 'passes never open the test');

/* ── One try a day ── */
const three = () => days(check(), check(), check());
for (const type of ['test_start', 'test_miss']) {
  reset(three());
  DC.recordEvent(type, 'pb', { day: today, detail: { n: 6 } });
  assert.strictEqual(status().state, 'none', `${type} uses the try`);
  curr = 'br';
  assert.notStrictEqual(status().state, 'open', 'one try a day, not one a class');
  today = dayOf(4); curr = 'pb';
  assert.strictEqual(status().state, 'open', 'a new day, a new try');
}
reset(three());
DC.recordEvent('test_miss', 'pb', { day: today, detail: { n: 6 } });
assert.strictEqual(DC.todayState(), 'missed', 'a miss is not a skip, and the check is still waiting');
reset(three());
DC.recordEvent('test_start', 'pb', { day: today });
assert.strictEqual(DC.todayState(), 'pending', 'closing a test halfway does not open the Hub');

/* ── Confirmation cards and the real test hooks ── */
{
  reset(three());
  const listeners = new Map();
  class Element {
    constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.listeners = {}; this.inert = false; }
    appendChild(el) { this.children.push(el); el.parent = this; return el; }
    setAttribute() {}
    addEventListener(type, fn) { this.listeners[type] = fn; }
    remove() { this.parent.children = this.parent.children.filter(el => el !== this); this.parent = null; }
    focus() { assert.ok(!this.inert); document.activeElement = this; }
    get isConnected() { return this === document.body || !!this.parent?.isConnected; }
  }
  const find = (el, pred) => pred(el) ? el : el.children.map(child => find(child, pred)).find(Boolean);
  Object.assign(document, {
    body: new Element('body'), createElement: tag => new Element(tag), createTextNode: () => new Element('text'),
    getElementById: id => find(document.body, el => el.id === id),
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: (type, fn) => { if (listeners.get(type) === fn) listeners.delete(type); }
  });
  const trigger = document.body.appendChild(new Element('button'));
  const alreadyInert = document.body.appendChild(new Element('div'));
  alreadyInert.inert = true;
  trigger.focus();
  let cancelled = 0, runner;
  const originalRun = DC.run;
  DC.run = opts => { runner = opts; };
  const opts = { onCancel: () => cancelled++, onCheck() {}, onHub() {}, onPass() {} };
  const press = key => listeners.get('keydown')({ key, preventDefault() {} });
  DT.open(opts);
  const dialog = document.getElementById('dtStart');
  const acts = find(dialog, el => el.className === 'dcConfirmActs');
  assert.ok(trigger.inert && alreadyInert.inert);
  assert.strictEqual(document.activeElement, acts.children[0]);
  press('Tab');
  assert.strictEqual(document.activeElement, acts.children[1]);
  press('Tab');
  assert.strictEqual(document.activeElement, acts.children[0]);
  DT.open(opts);
  assert.strictEqual(document.getElementById('dtStart'), dialog, 'duplicate opening keeps one dialog');
  press('Escape');
  assert.strictEqual(cancelled, 1);
  assert.strictEqual(document.activeElement, trigger);
  assert.ok(!trigger.inert && alreadyInert.inert, 'only the background changed by the dialog is restored');
  assert.ok(!listeners.has('keydown'));

  DT.open(opts);
  const start = find(document.getElementById('dtStart'), el => el.className === 'dcConfirmActs').children[0];
  start.listeners.click();
  start.listeners.click(); // stale click must do nothing
  assert.ok(runner && !trigger.inert);
  runner.test.onAnswer({ curr: 'pb', day: today }, 1, false, { type: 'vocab', answerN: 17 });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(DC.events(today)[0].detail)), { n: 1, type: 'vocab', card: 17 });
  runner.test.onMiss();
  assert.ok(trigger.inert && document.getElementById('dtMiss'));
  press('Escape');
  assert.ok(!trigger.inert && alreadyInert.inert && !document.getElementById('dtMiss'));
  DC.run = originalRun;
}

/* ── Its own day, past midnight, even when the save fails ── */
reset(three());
today = dayOf(4); failSave = true;
DC.recordEvent('test_miss', 'pb', { day: dayOf(3), detail: { n: 2 } });
assert.strictEqual(DC.events(dayOf(4)).length, 0);
assert.strictEqual(DC.events(dayOf(3)).length, 1);
failSave = false;
const timers = [];
ctx.setTimeout = fn => timers.push(fn);
vm.runInContext(read('js/daily-check.js'), ctx);                 // the next page in this tab
timers.forEach(fn => fn());
assert.deepStrictEqual(Object.values(save.meta.dailyCheckEvents).map(e => [e.type, e.day]), [['test_miss', dayOf(3)]],
  'an event that could not be saved before midnight is saved on the next page');

/* ── The questions, with the real cards of every class and week ── */
const months = fs.readdirSync(path.join(__dirname, '..', 'content/pb')).filter(m => fs.existsSync(path.join(__dirname, '..', 'content/pb', m, 'vocab.json')));
assert.ok(months.length >= 12);
const plain = v => JSON.parse(JSON.stringify(v));
for (const c of ['pb', 'br', 'bc']) for (const month of months) {
  const cards = Object.fromEntries(['vocab', 'sentences', 'questions'].map(t => [t, JSON.parse(read(`content/${c}/${month}/${t}.json`)).cards]));
  for (let w = 1; w <= 4; w++) {
    const sets = Object.fromEntries(Object.keys(cards).map(t => [t, cards[t].filter(x => x.n > (w - 1) * 15 && x.n <= w * 15)]));
    const content = i => ({ curr: c, day: dayOf(i), week: { weekStart: WEEK, occurrenceKey: `${month}-w${w}` }, sets });
    const seen = { vocab: new Set(), sentences: new Set() };
    for (let i = 3; i <= 6; i++) {
      const at = `${c} ${month} week ${w} day ${i}`;
      const quiz = plain(DT.build(content(i)));
      assert.deepStrictEqual(quiz, plain(DT.build(content(i))), at + ': opening it again gives the same test');
      const count = f => quiz.filter(f).length;
      assert.deepStrictEqual(['vocab', 'sentences', 'questions'].map(t => count(q => q.type === t)), [4, 3, 3], at);
      assert.strictEqual(count(q => q.mode === 'listen'), 4, at + ': four listening');
      assert.strictEqual(new Set(quiz.map(q => q.type + q.answerN)).size, 10, at + ': ten different cards');
      quiz.forEach(q => {
        assert.strictEqual(q.choices.length, 4);
        assert.strictEqual(q.choices.filter(x => x.n === q.answerN).length, 1);
        assert.strictEqual(new Set(q.choices.map(x => x.jp.replace(/\s+/g, ''))).size, 4, at + ': no two choices read the same');
        if (seen[q.type]) seen[q.type].add(q.answerN);
      });
    }
    assert.ok(seen.sentences.size === 12 && seen.vocab.size === 15, `${c} ${month} week ${w}: Wednesday to Saturday repeat as little as possible`);
  }
}

/* ── The Adventure Log ── */
const logCtx = { window: {}, document: { addEventListener() {}, getElementById: () => null }, console,
  localStorage: { getItem: () => null }, sessionStorage: { getItem: () => null } };
logCtx.window.window = logCtx.window;
vm.createContext(logCtx);
vm.runInContext(read('js/ui/adventure-log.js'), logCtx, { filename: 'js/ui/adventure-log.js' });
const T = logCtx.window.BoohaAdventureLog._test;
const ev = (type, ts, detail) => ({ day: dayOf(3), type, ts, detail });
const kept = (events, rec) => (plain(T.dcEventsByDay(Object.assign({}, events), rec ? { [dayOf(3)]: rec } : {}))[dayOf(3)] || []).map(e => e.type);
const start = ev('test_start', 1), miss = ev('test_miss', 2, { n: 6 }), skip = ev('student_skip', 3);
assert.deepStrictEqual(kept([start, miss], null), ['test_miss'], 'the start is only shown when nothing followed');
assert.deepStrictEqual(kept([start], null), ['test_start'], 'closed halfway');
assert.deepStrictEqual(kept([start, miss, skip], check()), ['test_miss'], 'a finished day keeps its miss and still drops the skip');
assert.deepStrictEqual(kept([start], pass()), [], 'a pass needs no start');
{
  const lines = plain(T.dcDetailLines([miss], check('pb', { ts: 9 }))).map(l => l.text).join(' | ');
  assert.match(lines, /Daily Test missed/); assert.match(lines, /6\/10/); assert.match(lines, /80% · Daily Check done/);
  assert.match(plain(T.dcDetailLines([], pass()))[0].text, /100% · Daily Test passed/);
}

/* ── The page ── */
const index = read('index.html');
assert.ok(index.indexOf('js/daily-check.js"') < index.indexOf('js/daily-test.js"'), 'the test loads after the check');
assert.match(index, /id="dailyTestBtn"[^>]*hidden/); assert.match(index, /id="dtNote"[^>]*hidden/);
assert.doesNotMatch(read('theme/profile.css'), /\.rb-cal-flag\.test \{[^}]*#ff3b4e/, 'a missed test is not the red mark of a skip');

console.log('Daily Test passed: opens after three real checks in the class, one try a day, fixed questions from real cards, its own day past midnight, no cards dealt for a pass, Adventure Log lines.');
