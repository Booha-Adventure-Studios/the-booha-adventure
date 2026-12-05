#!/usr/bin/env node
// CommonJS on purpose: the Desktop parent project declares ESM globally.
// Juku practice runs: a random past week any time outside class, saved
// only on this device. These checks guard the class record above all.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

function storage() {
  const data = new Map();
  return {
    getItem: key => data.has(key) ? data.get(key) : null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
    keys: () => [...data.keys()]
  };
}

const localStorage = storage();
const sessionStorage = storage();
localStorage.setItem('booha_userid', 'student-a');

const events = [];
const document = {
  dispatchEvent(e) { events.push(e.type); },
  addEventListener() {}
};

let currentWeek = {
  year: 2026, month: 11, monthSlug: 'november', monthLabel: 'November',
  weekNumber: 4, weekId: 'november-w4', weekStart: '2026-11-22'
};

// Keep real-clock behavior deterministic when the class override is cleared.
const outsideClass = Date.parse('2026-11-25T01:00:00Z'); // Wednesday, 10:00 Tokyo
class TestDate extends Date {
  constructor(...args) { super(...(args.length ? args : [outsideClass])); }
  static now() { return outsideClass; }
}

const context = {
  window: {}, document, localStorage, sessionStorage, console,
  Date: TestDate, Intl, Math, JSON,
  Event: class Event { constructor(type) { this.type = type; } },
  CustomEvent: class CustomEvent {
    constructor(type, init) { this.type = type; this.detail = init && init.detail; }
  },
  setInterval() { return 1; }, setTimeout, clearTimeout
};
context.window.window = context.window;
context.window.CALENDAR = { getCurrentCurriculumWeek: () => currentWeek };
context.CALENDAR = context.window.CALENDAR;
vm.createContext(context);
for (const file of ['js/core/media-config.js', 'js/juku-config.js', 'js/juku-engine.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), context, { filename: file });
}

const CFG = context.window.JUKU_CONFIG;
const J = context.window.JUKU;
const realKey = J.saveKey();
const practiceKey = 'booha_juku_practice:v1:student-a';
const board = () => JSON.parse(localStorage.getItem(practiceKey));
const setBoard = p => localStorage.setItem(practiceKey, JSON.stringify(p));
const silence = fn => { const log = console.log; console.log = () => {}; try { return fn(); } finally { console.log = log; } };

// A quiet Wednesday morning: no class is live.
silence(() => context.window.b_1730('10:00', 3));
J.start(() => {}, () => {});

// ── Week pool ──────────────────────────────────────────────
const pool = J.practicePool(currentWeek);
const ids = pool.map(w => w.weekId);
assert.strictEqual(pool.length, 43, 'November week 4: every earlier week this year');
assert.ok(!ids.includes('november-w4'), 'the pool never includes this week');
assert.ok(!ids.some(id => id.startsWith('december')), 'the pool never includes untaught weeks');
assert.ok(ids.includes('january-w1') && ids.includes('november-w3'));

const janPool = J.practicePool({ year: 2027, month: 1, monthSlug: 'january',
  weekNumber: 1, weekId: 'january-w1', weekStart: '2027-01-03' });
assert.strictEqual(janPool.length, 47, 'early January: last year joins, except this week');
assert.ok(!janPool.some(w => w.weekId === 'january-w1'));
assert.strictEqual(janPool.find(w => w.weekId === 'december-w4').year, 2026);

// ── Lengths fit their time ─────────────────────────────────
for (const len of Object.keys(CFG.practice.lengths)) {
  for (const curr of J.practiceCurricula()) {
    assert.ok(J.practiceStart(curr, Number(len)), `practice ${curr} ${len} must start`);
    const timed = J.practiceRun.phases.filter(p => p.sec !== null);
    const total = timed.reduce((a, p) => a + p.sec, 0);
    assert.ok(Math.abs(total - Number(len) * 60) <= 90,
      `${curr} ${len} min practice runs ${Math.round(total / 60 * 10) / 10} min`);
    assert.ok(!timed.some(p => p.id === 'interval'), 'practice has no interval');
    assert.strictEqual(J.practiceRun.phases.slice(-1)[0].id, 'results');
    J.practiceQuit();
  }
}

// ── Practice never touches the class record or sync ────────
events.length = 0;
assert.ok(J.practiceStart('pb', 15));
assert.ok(J.isPractice());
assert.strictEqual(J.counts().order, 3, 'practice counts come from the length');
assert.strictEqual(J.dictProfile('pb').words, 3);
assert.strictEqual(J.dictProfile('pb').wordSec, CFG.content.dictation.profiles.pb.wordSec,
  'practice keeps the class timing per dictation item');
const rec = J.weekRecord();
assert.strictEqual(rec.practice, true);
assert.notStrictEqual(J.contentCw().weekId, 'november-w4');
J.patchWeek(w => { w.sections.order = { total: 3, items: [{ n: 1, ok: true }] }; });
assert.strictEqual(localStorage.getItem(realKey), null, 'practice must never write the class save');
assert.ok(!events.includes('juku:saved'), 'practice must never trigger a sync');
assert.ok(board().run.week.sections.order, 'practice answers land in the practice board');

// Every run shuffles fresh.
const seedA = J.studentSeedBase();
const keyA = J.curriculumWeekKey();
J.practiceQuit();
assert.strictEqual(board().bailed, 1, 'quitting after an answer is a bail');
J.practiceStart('pb', 15);
assert.notStrictEqual(J.studentSeedBase(), seedA, 'each run has its own shuffle seed');
assert.notStrictEqual(J.curriculumWeekKey(), keyA);
J.practiceQuit();
assert.strictEqual(board().bailed, 1, 'quitting with zero answers is not a bail');

// ── Stale run = bail; refresh inside the window resumes ────
J.practiceStart('br', 30);
J.patchWeek(w => { w.sections.vocab = { total: 10, items: [{ n: 2, ok: false }] }; });
const freshId = board().run.id;
J.start(() => {}, () => {});
assert.strictEqual(board().run && board().run.id, freshId, 'a quick refresh resumes the run');
const stale = board();
stale.run.seenAt = TestDate.now() - 4 * 60 * 1000;
setBoard(stale);
J.start(() => {}, () => {});
assert.strictEqual(board().run, null, 'a run left alone is over');
assert.strictEqual(board().bailed, 2, 'and counts as a bail because it had an answer');

// ── A run with no answers is not a finish ──────────────────
J.practiceStart('pb', 15);
const boardBeforeEmpty = JSON.stringify({ f: board().finished, last: board().last || null, lw: board().lastWeekId || null });
J.practiceFinish({ total: 0, weekId: J.practiceRun.cw.weekId });
assert.ok(board().run.finished && board().run.empty, 'an empty run still reaches its results');
assert.strictEqual(JSON.stringify({ f: board().finished, last: board().last || null, lw: board().lastWeekId || null }),
  boardBeforeEmpty, 'an empty run never counts as finished or overwrites the board');
J.practiceQuit();
assert.strictEqual(board().bailed, 2, 'leaving an empty run is not a bail');

// Dictation's clock saves blank items when time runs out: those are not answers.
J.practiceStart('pb', 15);
J.patchWeek(w => { w.sections.dictation = { total: 4, items: [
  { seg: 0, ans: '', ok: false, forced: true }, { seg: 1, ans: '', ok: false, forced: true }] }; });
J.practiceFinish({ total: 0, weekId: J.practiceRun.cw.weekId });
assert.ok(board().run.empty, 'clock-saved blanks alone leave the run empty');
assert.strictEqual(board().finished, JSON.parse(boardBeforeEmpty).f, 'and it does not count as finished');
J.practiceQuit();
J.practiceStart('pb', 15);
J.patchWeek(w => { w.sections.dictation = { total: 4, items: [{ seg: 0, ans: '', ok: false, forced: true }] }; });
J.practiceQuit();
assert.strictEqual(board().bailed, 2, 'quitting with only clock-saved blanks is not a bail');
J.practiceStart('pb', 15);
J.patchWeek(w => { w.sections.dictation = { total: 4, items: [{ seg: 0, ans: 'ho', ok: false, forced: true }] }; });
J.practiceQuit();
assert.strictEqual(board().bailed, 3, 'a partly built answer the clock saved still counts as an answer');
{ const b = board(); b.bailed = 2; setBoard(b); }          // later checks count from 2

// ── Finishing keeps only the latest summary ────────────────
J.practiceStart('pb', 15);
const weekId = J.practiceRun.cw.weekId;
J.patchWeek(w => { w.sections.order = { total: 3, items: [{ n: 1, ok: true }] }; });
J.practiceFinish({ total: 80, weekId });
J.practiceFinish({ total: 10, weekId });
assert.strictEqual(board().finished, 1, 'a run counts as finished once');
assert.strictEqual(board().last.total, 80);
assert.strictEqual(board().lastWeekId, weekId);
J.practiceQuit();
assert.strictEqual(board().bailed, 2, 'leaving the results is not a bail');
for (let i = 0; i < 20; i++) {
  J.practiceStart('pb', 15);
  assert.notStrictEqual(J.practiceRun.cw.weekId, weekId, 'never the same week twice in a row');
  J.practiceQuit();
}

// ── Class time wins ────────────────────────────────────────
J.practiceStart('pb', 15);
J.patchWeek(w => { w.sections.order = { total: 3, items: [{ n: 1, ok: true }] }; });
silence(() => context.window.b_1730('16:56', 6));
assert.strictEqual(J.isPractice(), false, 'the class lobby drops a practice run');
assert.strictEqual(board().run, null);
assert.strictEqual(board().bailed, 2, 'class time is not a bail');
assert.strictEqual(J.practiceStart('pb', 15), false, 'practice cannot start during class time');
silence(() => context.window.b_1730_off());

// ── Away check on the live tick, not only at load ──────────
J.practiceStart('pb', 15);
J.patchWeek(w => { w.sections.order = { total: 3, items: [{ ok: true }] }; });
let bailedNow = board().bailed;
let away = board(); away.run.seenAt = TestDate.now() - 4 * 60 * 1000; setBoard(away);
silence(() => context.window.b_1730('10:00', 3));            // an ordinary tick
assert.strictEqual(board().run, null, 'returning to a tab after 3+ minutes away ends the run');
assert.strictEqual(board().bailed, bailedNow + 1, 'and counts the bail, same as a reload');

J.practiceStart('pb', 15);
J.practiceFinish({ total: 50, weekId: J.practiceRun.cw.weekId });
away = board(); away.run.seenAt = TestDate.now() - 10 * 60 * 1000; setBoard(away);
silence(() => context.window.b_1730('10:00', 3));
assert.ok(board().run && board().run.finished, 'results stay on screen however long they sit');
J.practiceQuit();

// A hidden tab whose timers keep firing must not refresh "here".
J.practiceStart('pb', 15);
const seenBefore = TestDate.now() - 20 * 1000;
away = board(); away.run.seenAt = seenBefore; setBoard(away);
context.document.visibilityState = 'hidden';
silence(() => context.window.b_1730('10:00', 3));
assert.strictEqual(board().run.seenAt, seenBefore, 'a hidden page never counts as present');
away = board(); away.run.seenAt = TestDate.now() - 200 * 1000; setBoard(away);
silence(() => context.window.b_1730('10:00', 3));
assert.strictEqual(board().run, null, '3+ minutes hidden ends the run even while timers fire');
context.document.visibilityState = 'visible';

// Class time is checked before the away rule: no bail for a run the class took over.
J.practiceStart('pb', 15);
J.patchWeek(w => { w.sections.order = { total: 3, items: [{ ok: true }] }; });
bailedNow = board().bailed;
away = board(); away.run.seenAt = TestDate.now() - 10 * 60 * 1000; setBoard(away);
silence(() => context.window.b_1730('17:05', 6));
assert.strictEqual(board().run, null);
assert.strictEqual(board().bailed, bailedNow, 'a class takeover is never a bail, even after time away');
silence(() => context.window.b_1730('10:00', 3));
const engineSrc = fs.readFileSync(path.join(ROOT, 'js/juku-engine.js'), 'utf8');
assert.ok(engineSrc.indexOf('if (p && p.run && classLive()) { p.run = null; writePractice(p); }') <
  engineSrc.indexOf('else if (settlePractice(p)) writePractice(p);'), 'at load, class time is checked first');

// ── Prove-it: practice only ────────────────────────────────
const proveSrc = fs.readFileSync(path.join(ROOT, 'js/juku-tests.js'), 'utf8');
assert.ok(proveSrc.includes('const proveCount = J.isPractice() ? (C.proveIt || 2) : 0;') &&
  proveSrc.includes('.slice(0, proveCount);'),
  'class tests never repeat earlier questions (it would hint at right/wrong)');
assert.ok(CFG.practice.lengths[15].counts.proveIt >= 1, 'practice keeps its second chance');

// ── Teacher rehearsal: the real class, sandboxed ──────────
const before = JSON.stringify({ f: board().finished, b: board().bailed, last: board().last });
assert.ok(J.rehearsalStart('br', 'vocab', 10), 'rehearsal starts any day outside class');
assert.ok(J.isRehearsal() && J.isSandbox() && !J.isPractice(),
  'rehearsal sections wait like class, unlike practice');
assert.strictEqual(J.contentCw().weekId, 'november-w4', 'rehearsal uses this week');
assert.strictEqual(J.practiceRun.phases.length, CFG.phases.length, 'rehearsal runs the full class');
assert.strictEqual(J.counts().order, CFG.content.counts.order, 'rehearsal uses class counts');
assert.strictEqual(J.dictProfile('br').words, CFG.content.dictation.profiles.br.words);
let r = board().run;
const vocabOffset = CFG.phases.slice(0, CFG.phases.findIndex(p => p.id === 'vocab'))
  .reduce((a, p) => a + p.min * 60, 0);
assert.strictEqual(r.skipSec, vocabOffset, 'rehearsal can start at any phase');
assert.strictEqual(r.speed, 10);
r.startedAt = TestDate.now() - 6000;           // 6 real seconds at 10× = 60 class seconds
setBoard(Object.assign(board(), { run: r }));
J.start(() => {}, () => {});
const sped = board().run;
const el = (TestDate.now() - sped.startedAt) / 1000 * sped.speed + sped.skipSec;
assert.ok(el >= vocabOffset + 59 && el < vocabOffset + 62, 'speed multiplies the clock');
assert.ok(J.rehearsalSpeed(1));
const slowed = board().run;
assert.strictEqual(slowed.speed, 1);
assert.ok(slowed.skipSec >= vocabOffset + 59, 'changing speed keeps the time already passed');
J.patchWeek(w => { w.sections.vocab = { total: 15, items: [{ n: 1, ok: true }] }; });
assert.strictEqual(localStorage.getItem(realKey), null, 'rehearsal never writes the class save');
assert.strictEqual(board().run.autopilot, 'off', 'autopilot starts off unless chosen');
assert.ok(J.rehearsalAutopilot('guess'));
assert.strictEqual(board().run.autopilot, 'guess');
J.practiceFinish({ total: 99 });
J.practiceQuit();
assert.strictEqual(JSON.stringify({ f: board().finished, b: board().bailed, last: board().last }), before,
  'rehearsal never touches the practice board or counters');

// Autopilot belongs to rehearsals only.
assert.strictEqual(J.rehearsalAutopilot('right'), false, 'no autopilot without a rehearsal');
J.practiceStart('pb', 15);
assert.strictEqual(J.rehearsalAutopilot('right'), false, 'no autopilot in a student practice run');
J.practiceQuit();
J.rehearsalStart('pb', 'order', 5, 'right');
assert.strictEqual(board().run.autopilot, 'right', 'the setup screen choice is kept');
J.practiceQuit();
const pilotSrc = fs.readFileSync(path.join(ROOT, 'js/juku-autopilot.js'), 'utf8');
assert.ok(pilotSrc.includes('run && run.rehearsal ? PROFILES[run.autopilot]'),
  'the autopilot acts only during a rehearsal');
const testsSrc = fs.readFileSync(path.join(ROOT, 'js/juku-tests.js'), 'utf8');
assert.ok(testsSrc.includes('if (J.isRehearsal()) taskEl.__jkHint = hint;'),
  'answer hints exist only during a rehearsal');
assert.ok(!/data-ok|data-answer|data-correct/.test(testsSrc),
  'answers are never written into the page markup');
const jukuHtml = fs.readFileSync(path.join(ROOT, 'juku.html'), 'utf8');
assert.ok(jukuHtml.indexOf("'js/juku-tests.js'") < jukuHtml.indexOf("'js/juku-autopilot.js'"),
  'the autopilot loads after the test screens');

// ── Content: every week of the year can host a 45-minute practice run ──
for (const curr of J.practiceCurricula()) {
  const L = CFG.practice.lengths[45];
  for (const w of pool.concat(janPool)) {
    const dir = path.join(ROOT, 'content', curr, w.monthSlug);
    const cw = { weekNumber: w.weekNumber };
    const vocab = CFG.content.filterWeek(JSON.parse(fs.readFileSync(path.join(dir, 'vocab.json'))).cards, cw);
    const sent = CFG.content.filterWeek(JSON.parse(fs.readFileSync(path.join(dir, 'sentences.json'))).cards, cw);
    const juku = JSON.parse(fs.readFileSync(path.join(dir, 'juku.json'))).weeks.find(x => x.week === w.weekNumber);
    assert.ok(vocab.filter(c => c.mp3).length >= L.dictation[curr].words, `${curr} ${w.weekId} dictation words`);
    assert.ok(sent.filter(c => c.mp3).length >= L.dictation[curr].sentences, `${curr} ${w.weekId} dictation sentences`);
    assert.ok(sent.length >= L.counts.order, `${curr} ${w.weekId} sentence order`);
    assert.ok(juku && juku.passage && juku.passage.text, `${curr} ${w.weekId} passage`);
  }
}

// ── Wiring ─────────────────────────────────────────────────
const tests = fs.readFileSync(path.join(ROOT, 'js/juku-tests.js'), 'utf8');
assert.ok(!tests.includes('CALENDAR.getCurrentCurriculumWeek'),
  'test screens must ask the engine which week to load');
const results = fs.readFileSync(path.join(ROOT, 'js/juku-results.js'), 'utf8');
assert.ok(results.includes("BoohaSync && !J.isSandbox()"), 'practice results must not sync');
const phasesSrc = fs.readFileSync(path.join(ROOT, 'js/juku-phases.js'), 'utf8');
assert.ok(phasesSrc.includes("BoohaSync && !res.sandbox"), 'practice phase changes must not sync');
assert.ok(phasesSrc.includes('if (!res.sandbox) stampAttendance(slot)'),
  'practice runs are never class attendance');

console.log('Juku practice checks passed.');
