#!/usr/bin/env node
// CommonJS on purpose: the Desktop parent project declares ESM globally.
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
    removeItem: key => data.delete(key)
  };
}

const localStorage = storage();
const sessionStorage = storage();
localStorage.setItem('booha_userid', 'student-a');

const document = {
  dispatchEvent() {},
  addEventListener() {}
};

class MockAudio {
  constructor() {
    this.readyState = 4;
    this.preload = '';
    this.src = '';
  }
  addEventListener() {}
  removeEventListener() {}
  load() {}
}

class FailingAudio extends MockAudio {
  constructor() {
    super();
    this.readyState = 0;
    this.listeners = {};
  }
  addEventListener(type, handler) {
    this.listeners[type] = handler;
  }
  removeEventListener(type, handler) {
    if (this.listeners[type] === handler) delete this.listeners[type];
  }
  load() {
    if (this.listeners.error) this.listeners.error();
  }
}

const context = {
  window: {},
  document,
  localStorage,
  sessionStorage,
  console,
  Date,
  Intl,
  Math,
  JSON,
  Event: class Event { constructor(type) { this.type = type; } },
  CustomEvent: class CustomEvent {
    constructor(type, init) { this.type = type; this.detail = init && init.detail; }
  },
  Audio: MockAudio,
  setInterval() { return 1; },
  setTimeout,
  clearTimeout
};
context.window.window = context.window;
context.window.CALENDAR = {
  getCurrentCurriculumWeek() {
    return {
      year: 2026, monthSlug: 'july', weekNumber: 4,
      weekId: 'july-w4', weekStart: '2026-07-26'
    };
  }
};
context.CALENDAR = context.window.CALENDAR;

vm.createContext(context);
// juku.html loads js/core/media-config.js before juku-config.js.
for (const file of ['js/core/media-config.js', 'js/juku-config.js', 'js/juku-engine.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), context, { filename: file });
}

const CFG = context.window.JUKU_CONFIG;
const J = context.window.JUKU;
const slotA = CFG.slots[0];
const slotB = CFG.slots[1];
const tk = (weekday, h, mi, s = 0) => ({
  weekday, secOfDay: h * 3600 + mi * 60 + s,
  dateStr: '2026-08-01'
});

assert.strictEqual(J.TOTAL_MIN, 90, 'phase schedule must total 90 minutes');
assert.strictEqual(J.resolve(slotB, tk(3, 18, 58)).state, 'before-day',
  'weekday access must stay locked');
assert.strictEqual(J.resolve(slotA, tk(6, 16, 54, 59)).state, 'before');
assert.strictEqual(J.resolve(slotA, tk(6, 16, 55)).state, 'lobby');
assert.strictEqual(J.resolve(slotA, tk(6, 17, 0)).phase.id, 'dictation');
assert.strictEqual(J.resolve(slotA, tk(6, 18, 25)).phase.id, 'results');
assert.strictEqual(J.resolve(slotA, tk(6, 18, 30)).state, 'closed');
assert.strictEqual(J.resolve(slotB, tk(6, 18, 55)).state, 'lobby');
assert.strictEqual(J.resolve(slotB, tk(6, 19, 0)).phase.id, 'dictation');
assert.strictEqual(J.resolve(slotB, tk(6, 20, 30)).state, 'closed');

J.selectSlot('slot-a');
// Before the teacher check-in, class writes go to the unrecorded copy.
const unrecorded = J.weekRecord();
assert.strictEqual(unrecorded.scratch, true, 'an unchecked device must not open the class record');
assert.strictEqual(unrecorded.week.unrecorded, true);
J.patchWeek(w => { w.survey = { mood: 'genki' }; });
assert.strictEqual(localStorage.getItem(J.saveKey()), null,
  'an unchecked device must never write the class save');
assert.strictEqual(J.isCheckedIn(), false);
assert.ok(J.checkIn(), 'teacher check-in must save');
assert.strictEqual(J.isCheckedIn(), true);
const record = J.weekRecord();
assert.ok(!record.scratch && !record.week.unrecorded, 'checked-in runs are recorded');
assert.strictEqual(record.week.survey.mood, 'genki', 'check-in keeps the answers given before it');
assert.ok(record.week.checkIn && record.week.checkIn.by === 'teacher-pin');

// A check-in belongs to the device the PIN was typed on. The week record
// syncs, so another device that restores it must NOT start recording.
const DEVICE = 'booha_juku_device:v1';
const deviceA = localStorage.getItem(DEVICE);
assert.ok(deviceA && record.week.checkIn.devices.includes(deviceA),
  'the check-in lists the device it was made on');
J.patchWeek(w => { w.sections.order = { total: 8, items: [{ ok: true }] }; });
localStorage.setItem(DEVICE, 'device-at-home');                 // same synced save, other device
assert.strictEqual(J.isCheckedIn(), false, 'a restored stamp from another device does not count');
const before = localStorage.getItem(J.saveKey());
const home = J.weekRecord();
assert.strictEqual(home.scratch, true, 'the other device gets the unrecorded copy');
J.patchWeek(w => { w.sections.order = { total: 8, items: [{ ok: true }, { ok: false }, { ok: true }] }; });
assert.strictEqual(localStorage.getItem(J.saveKey()), before,
  'answers on a device that was not checked in never reach the class save');
// The teacher checks this (replacement) device in: it joins the list and
// keeps the answers it holds, without losing the first device's.
assert.ok(J.checkIn());
const both = J.weekRecord().week;
assert.strictEqual(both.checkIn.devices.length, 2, 'a replacement device joins the check-in list');
assert.strictEqual(both.sections.order.items.length, 3, 'late check-in keeps the newer answers');
assert.strictEqual(both.survey.mood, 'genki', 'and the earlier record keeps its own');
localStorage.setItem(DEVICE, deviceA);
assert.strictEqual(J.isCheckedIn(), true, 'the first device is still checked in');

// A late check-in never keeps a score computed from different answers.
J.patchWeek(w => { w.report = { total: 40, computedAt: 1 }; });
localStorage.setItem(DEVICE, 'device-late');
J.patchWeek(w => { w.sections.order = { total: 8, items: Array.from({ length: 5 }, () => ({ ok: true })) }; });
assert.ok(J.checkIn());
assert.strictEqual(J.weekRecord().week.sections.order.items.length, 5);
assert.strictEqual(J.weekRecord().week.report, null,
  'merged answers drop the old provisional score so results recompute it');
// Nothing new to merge: an existing provisional score stays.
J.patchWeek(w => { w.report = { total: 61, computedAt: 2 }; });
localStorage.setItem(DEVICE, 'device-empty');
assert.ok(J.checkIn());
assert.strictEqual(J.weekRecord().week.report.total, 61, 'a check-in with no new answers keeps the score');
// A late check-in that brings a content failure (and no new answers) also
// drops the provisional score, so a failed-content record never keeps one.
J.patchWeek(w => { w.report = { total: 62, computedAt: 3 }; delete w.contentStatus; });
localStorage.setItem(DEVICE, 'device-content-failed');
J.patchWeek(w => { w.contentStatus = { ready: false, error: 'sentences: HTTP 503' }; });
assert.ok(J.checkIn());
assert.strictEqual(J.weekRecord().week.contentStatus.ready, false, 'the merged record shows the content failure');
assert.strictEqual(J.weekRecord().week.report, null,
  'a merged content failure drops the old provisional score');
// A finalized week is never changed by a later check-in elsewhere.
J.patchWeek(w => { w.finalReport = { status: 'approved', approvedAt: 3 }; });
const finalized = JSON.stringify({ s: J.weekRecord().week.sections, r: J.weekRecord().week.report });
localStorage.setItem(DEVICE, 'device-after-approval');
J.patchWeek(w => { w.sections.vocab = { total: 15, items: Array.from({ length: 9 }, () => ({ ok: false })) }; });
assert.ok(J.checkIn());
const after = J.weekRecord().week;
assert.strictEqual(JSON.stringify({ s: after.sections, r: after.report }), finalized,
  'an approved week keeps exactly the answers and score that were approved');
assert.ok(after.checkIn.devices.includes('device-after-approval'), 'the device still joins the list');
delete after.finalReport;
J.patchWeek(w => { delete w.finalReport; });
localStorage.setItem(DEVICE, deviceA);

// An older record with no stamp (made by an earlier app version) must not
// swallow the answers in the unrecorded copy at check-in.
J.selectSlot('slot-b');
const saveB = JSON.parse(localStorage.getItem(J.saveKey()));
const keyB = Object.keys(saveB.weeks).find(k => k.includes('slot-b')) ||
  `${J.curriculumWeekKey()}|slot-b|student-a`;
saveB.weeks[keyB] = { weekId: 'july-w4', slot: 'slot-b', curriculum: 'br', sections: {}, survey: null };
localStorage.setItem(J.saveKey(), JSON.stringify(saveB));
assert.strictEqual(J.weekRecord().scratch, true, 'an unstamped record is not a check-in');
J.patchWeek(w => { w.sections.vocab = { total: 15, items: [{ ok: true }, { ok: true }] }; });
assert.ok(J.checkIn());
assert.strictEqual(J.weekRecord().week.sections.vocab.items.length, 2,
  'check-in keeps the answers from the unrecorded copy');
J.selectSlot('slot-a');
assert.ok(record.occurrenceKey.includes('2026-07-26'),
  'record occurrence key must include a year-safe week date');
assert.strictEqual(record.week.curriculum, 'pb',
  'week records must freeze the selected curriculum');
assert.ok(Object.keys(record.save.weeks)[0].includes('2026-07-26'),
  'saved record key must not collide annually');

const html = fs.readFileSync(path.join(ROOT, 'juku.html'), 'utf8');
assert.ok(html.includes("'js/juku-results.js'"),
  'juku-results.js must be loaded before phases');
assert.ok(html.includes('.juku-next-track') && html.includes('.juku-crest-wrap'),
  'Juku must include the item countdown and glowing crest visual system');
assert.ok(html.includes('prefers-reduced-motion'),
  'Juku visual motion must respect the student motion preference');
const phasesSource = fs.readFileSync(path.join(ROOT, 'js/juku-phases.js'), 'utf8');
assert.ok(phasesSource.includes("atmosphere(res.phase.id || res.phase.kind)"),
  'live Juku phases must set their visual atmosphere');
assert.ok(phasesSource.includes('<span class="jsp-node"></span>'),
  'the lesson spine must render quest-path nodes');
const testsSource = fs.readFileSync(path.join(ROOT, 'js/juku-tests.js'), 'utf8');
assert.ok(testsSource.includes('id="jd-meter"') &&
  testsSource.includes("spark.style.left = `${pct}%`"),
  'dictation must show a wall-clock meter through active and locked states');
assert.ok(testsSource.includes('juku-audio-rune') &&
  !testsSource.includes('🔊 きく') && !testsSource.includes('🎧'),
  'lesson audio controls must use the Booha rune instead of emoji');
assert.strictEqual(CFG.content.allowDemo, false,
  'production juku must not silently fall back to demo questions');
assert.strictEqual(CFG.teacherReview.purpose, 'juku-report-review',
  'teacher review must use a purpose-scoped server authorization');
assert.deepStrictEqual(
  JSON.parse(JSON.stringify(CFG.content.dictation.audioPreflight)),
  { timeoutMs: 12000, concurrency: 4 },
  'the lobby must preload selected dictation audio before class');
assert.strictEqual(CFG.content.responseModes.pb.dictationWord, 'tiles',
  'Pre-Boo should retain letter-tile dictation scaffolding');
assert.strictEqual(CFG.content.responseModes.br.dictationWord, 'text',
  'Boo-riculum should use open dictation');
assert.strictEqual(CFG.content.responseModes.br.translation, 'text-review',
  'Boo-riculum translation must be preserved for human review');
assert.deepStrictEqual(
  JSON.parse(JSON.stringify(CFG.content.dictation.profiles.br)),
  { words: 8, wordSec: 35, sentences: 6, sentenceSec: 90 },
  'Boo-riculum dictation should favor fewer, deeper open responses');

for (const curriculum of ['br', 'pb']) {
  const curriculumRoot = path.join(ROOT, 'content', curriculum);
  const months = fs.readdirSync(curriculumRoot)
    .filter(month => fs.existsSync(path.join(curriculumRoot, month, 'juku.json')));
  for (const month of months) {
    const base = path.join(curriculumRoot, month);
    const juku = JSON.parse(fs.readFileSync(path.join(base, 'juku.json'), 'utf8'));
    const vocab = JSON.parse(fs.readFileSync(path.join(base, 'vocab.json'), 'utf8')).cards;
    const sentences = JSON.parse(fs.readFileSync(path.join(base, 'sentences.json'), 'utf8')).cards;
    const label = `${curriculum}/${month}`;
    assert.strictEqual(juku.curriculum, curriculum, `${label}: curriculum metadata`);
    assert.strictEqual(juku.month, month, `${label}: month metadata`);
    assert.deepStrictEqual(juku.weeks.map(week => week.week), [1, 2, 3, 4],
      `${label}: four ordered juku weeks`);
    assert.strictEqual(vocab.length, 60, `${label}: 60 vocabulary cards`);
    assert.strictEqual(sentences.length, 60, `${label}: 60 sentence cards`);
    for (const week of juku.weeks) {
      const weekLabel = `${label} week ${week.week}`;
      const expectedNs = vocab
        .slice((week.week - 1) * 15, week.week * 15).map(card => card.n);
      assert.deepStrictEqual(week.definitions.map(def => def.n), expectedNs,
        `${weekLabel}: definitions align with the vocabulary deck`);
      assert.ok(week.definitions.every(def => def.def && def.pos),
        `${weekLabel}: every definition has text and a part of speech`);
      assert.ok(week.passage && week.passage.text &&
        week.passage.comprehension.length >= 3,
        `${weekLabel}: passage has at least three comprehension checks`);
      for (const type of ['read', 'translate', 'write']) {
        assert.ok(week.questions.filter(q => q.type === type).length >= 3,
          `${weekLabel}: at least three ${type} questions`);
      }
      for (const question of [
        ...week.passage.comprehension,
        ...week.questions.filter(q => q.type === 'read')
      ]) {
        assert.ok(question.correct >= 0 && question.correct < question.choices.length,
          `${weekLabel}: valid correct-answer index`);
      }
      const weeklyWords = new Set(vocab
        .slice((week.week - 1) * 15, week.week * 15)
        .map(card => card.en.toLowerCase()));
      for (const item of week.questions.filter(q => q.type === 'write')) {
        assert.ok(weeklyWords.has(item.en.toLowerCase()),
          `${weekLabel}: spelling item "${item.en}" belongs to this week`);
      }
      if (curriculum === 'br') {
        assert.ok(week.writingPrompt && week.writingPrompt.targets.length >= 2,
          `${weekLabel}: open writing prompt with curriculum targets`);
        for (const item of week.questions.filter(q => q.type === 'translate')) {
          assert.ok(Array.isArray(item.accepted) && item.accepted.length,
            `${weekLabel} translation ${item.n}: accepted alternatives`);
        }
      }
    }
  }
}

context.fetch = async function (url) {
  const clean = String(url).split('?')[0];
  const filename = path.join(ROOT, clean);
  try {
    const text = fs.readFileSync(filename, 'utf8');
    return { ok: true, status: 200, text: async () => text };
  } catch (error) {
    return { ok: false, status: 404, text: async () => '' };
  }
};
vm.runInContext(
  fs.readFileSync(path.join(ROOT, 'js/juku-tests.js'), 'utf8'),
  context,
  { filename: 'js/juku-tests.js' }
);

J.selectSlot('slot-b');
assert.ok(J.checkIn(), 'the 19:00 device is checked in by the teacher');
context.window.JUKU_TESTS.preflight(slotB).then(async result => {
  assert.strictEqual(result.ok, true, `BR July preflight failed: ${result.issues}`);
  assert.deepStrictEqual(
    JSON.parse(JSON.stringify(result.audio)),
    { required: 14, ready: 14, failures: [] },
    'BR preflight must confirm all 8 word and 6 sentence clips');
  assert.ok(result.manifest && result.manifest.split('.').length === 3,
    'preflight must record exact vocab/sentence/juku revisions');
  const saved = J.weekRecord().week;
  assert.strictEqual(saved.contentStatus.ready, true);
  assert.strictEqual(saved.contentStatus.manifest, result.manifest);
  J.patchWeek(week => {
    week.survey = { expect: '70-79', hardest: 'reading', submitted: true };
    week.prediction = { expect: '80-89', worst: 'dictation' };
    week.teacherReview = {
      reading: {
        mode: 'teacher-observed', complete: true,
        scores: { accuracy: 3, selfCorrection: 2, phrasing: 2, pace: 3 }
      }
    };
    week.sections = {
      dictation: {
        total: 2, subTotals: { word: 1, sent: 1 },
        items: [{ tier: 'word', ok: true }, { tier: 'sent', ok: false }]
      },
      order: { total: 1, items: [{ ok: true }] },
      vocab: {
        total: 2, subTotals: { mean: 1, def: 1 },
        items: [{ kind: 'mean', ok: true }, { kind: 'def', ok: true }]
      },
      mixed: {
        total: 3,
        reviewTotal: 2,
        subTotals: { comp: 1, read: 1, translate: 1, write: 1, openWriting: 1 },
        items: [
          { kind: 'comp', ok: true }, { kind: 'read', ok: true },
          { kind: 'translate', ok: false, reviewOnly: true, reviewStatus: 'pending',
            ans: 'A valid alternative translation' },
          { kind: 'write', ok: true, accuracy: 0.9 },
          { kind: 'openWriting', ok: false, reviewOnly: true, reviewStatus: 'pending',
            ans: 'My original story.' }
        ]
      }
    };
  });
  vm.runInContext(
    fs.readFileSync(path.join(ROOT, 'js/juku-results.js'), 'utf8'),
    context,
    { filename: 'js/juku-results.js' }
  );
  const task = { innerHTML: '', textContent: '', querySelector() { return null; } };
  context.window.JUKU_RESULTS.render(task, {}, slotB);
  const report = J.weekRecord().week.report;
  assert.strictEqual(report.schema, 3);
  assert.strictEqual(report.skills.listeningWords.percent, 100);
  assert.strictEqual(report.skills.listeningSentences.percent, 0);
  assert.strictEqual(report.skills.translationBuild.pending, 1);
  assert.strictEqual(report.skills.openWriting.pending, 1);
  assert.strictEqual(report.skills.spellingBuild.meanAccuracy, 90);
  assert.strictEqual(report.readingRound.complete, true);
  assert.strictEqual(report.reviewSummary.pending, 2);
  assert.strictEqual(report.provisional, true);
  assert.ok(task.innerHTML.includes('じどうチェック'));
  assert.ok(task.innerHTML.includes('せいかくさ 3/3'));
  assert.ok(task.innerHTML.includes('Skill evidence'));
  assert.ok(task.innerHTML.includes('PINで かくにん'),
    'a provisional result must require teacher PIN finalization');

  const resultsSource = fs.readFileSync(path.join(ROOT, 'js/juku-results.js'), 'utf8');
  assert.ok(resultsSource.includes('Did they read with you?') &&
    resultsSource.includes("return attended === 'yes' && READING_RUBRIC.every("),
    'a scored report needs the teacher to confirm the student read with them');
  assert.ok(resultsSource.includes("status: 'denied', reason: 'no-reading'"),
    'no reading round = a no-score week');
  assert.ok(resultsSource.includes('ほんとうに？ / Are you sure?'),
    'score denial must require an explicit second confirmation');
  const syncSource = fs.readFileSync(path.join(ROOT, 'js/sync-client.js'), 'utf8');
  assert.ok(syncSource.includes('/teacherPinVerify'),
    'teacher PIN must be verified by a non-mutating server endpoint');
  const profileSource = fs.readFileSync(path.join(ROOT, 'profile.html'), 'utf8');
  assert.ok(profileSource.includes('juku-report-log.js'),
    'the student profile must load the finalized Juku report viewer');
  assert.ok(html.includes('booha:identityReady'),
    'the Juku gate must wait for freshly verified token identity');
  assert.ok(!html.includes('var poll = setInterval'),
    'the Juku gate must not authorize from a stale cached membership flag');

  // A device nobody checked in: its results are shown but cannot be approved.
  localStorage.setItem('booha_userid', 'home-student');
  J.selectSlot('slot-b');
  J.patchWeek(week => {
    week.sections = { order: { total: 1, items: [{ ok: true }] } };
  });
  const homeTask = { innerHTML: '', textContent: '', querySelector() { return null; } };
  context.window.JUKU_RESULTS.render(homeTask, {}, slotB);
  assert.ok(!homeTask.innerHTML.includes('PINで かくにん'),
    'an unchecked device must never offer report approval');
  assert.ok(homeTask.innerHTML.includes('Not recorded'));
  assert.strictEqual(localStorage.getItem(J.saveKey()), null,
    'an unchecked device writes nothing to its class save, report included');

  localStorage.setItem('booha_userid', 'late-student');
  J.selectSlot('slot-a');
  assert.ok(J.checkIn());
  const lateTask = { innerHTML: '', textContent: '', querySelector() { return null; } };
  context.window.JUKU_RESULTS.render(lateTask, {}, slotA);
  assert.strictEqual(J.weekRecord().week.report, null,
    'opening during results without assessment evidence must not mint a zero report');
  assert.ok(lateTask.textContent.includes('No assessment evidence'));

  context.Audio = FailingAudio;
  const audioFailure = await context.window.JUKU_TESTS.preflight(slotA);
  assert.strictEqual(audioFailure.ok, false,
    'a lesson with unavailable selected audio must fail closed');
  assert.strictEqual(audioFailure.audio.required, 12,
    'PB audio preflight must select 8 word and 4 sentence clips');
  assert.strictEqual(audioFailure.audio.ready, 0);
  assert.ok(audioFailure.issues.some(issue =>
    String(issue).includes('audio preflight failed')),
  'audio failure must be visible in preflight issues');

  console.log('Juku smoke checks passed.');
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
