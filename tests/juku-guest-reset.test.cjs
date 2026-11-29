#!/usr/bin/env node
// CommonJS on purpose: the Desktop parent project declares ESM globally.
// Fresh guest reset for trial accounts: archive, never delete; never empty
// (an empty juku save would reinstall the cloud copy); real students blocked.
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
localStorage.setItem('booha_userid', 'tester-one');
localStorage.setItem('booha_first_name', 'Tester One');

const events = [];
const context = {
  window: {}, localStorage, sessionStorage, console, Date, Intl, Math, JSON,
  document: { dispatchEvent(e) { events.push(e.type); }, addEventListener() {} },
  Event: class Event { constructor(type) { this.type = type; } },
  CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
  setInterval() { return 1; }, setTimeout, clearTimeout
};
context.window.window = context.window;
context.window.CALENDAR = { getCurrentCurriculumWeek: () => ({
  year: 2026, month: 11, monthSlug: 'november', monthLabel: 'November',
  weekNumber: 4, weekId: 'november-w4', weekStart: '2026-11-22' }) };
context.CALENDAR = context.window.CALENDAR;
vm.createContext(context);
for (const file of ['js/core/media-config.js', 'js/juku-config.js', 'js/juku-engine.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), context, { filename: file });
}
const J = context.window.JUKU;
const quiet = fn => { const l = console.log; console.log = () => {}; try { return fn(); } finally { console.log = l; } };
quiet(() => context.window.b_1730('10:00', 3));
J.start(() => {}, () => {});

// Guest A: a checked-in class record with an approved report, plus practice.
J.selectSlot('slot-a');
assert.ok(J.checkIn());
J.patchWeek(w => { w.report = { total: 80 }; w.finalReport = { status: 'approved', approvedAt: 1 }; });
J.clearSlot();
assert.ok(J.practiceStart('pb', 15));
J.patchWeek(w => { w.sections.order = { total: 3, items: [{ ok: true }] }; });
J.practiceQuit();
const before = J.guestSummary();
assert.strictEqual(before.allowed, true, 'a Tester account can be reset');
assert.strictEqual(before.records, 1);
assert.strictEqual(before.reports, 1);
assert.strictEqual(before.practiceBailed, 1);

events.length = 0;
const result = J.guestReset();
assert.ok(result && result.archived === 1, 'reset archives the old guest records');
assert.ok(events.includes('juku:saved'), 'the archive syncs like any class save change');
const save = J.loadSave();
const keys = Object.keys(save.weeks);
assert.strictEqual(keys.length, 1, 'nothing is deleted');
assert.ok(keys[0].startsWith('archived:'), 'records move to an archived key');
assert.ok(save.weeks[keys[0]].archived && save.weeks[keys[0]].finalReport,
  'archived records keep their contents');
assert.ok(Object.keys(save.weeks).length > 0, 'the juku save never looks empty to sync');
assert.strictEqual(localStorage.getItem('booha_juku_practice:v1:tester-one'), null,
  'the practice board is cleared');
const after = J.guestSummary();
assert.strictEqual(after.records, 0);
assert.strictEqual(after.practiceFinished + after.practiceBailed, 0);

// Guest B, same week and class: a clean record, not guest A's.
J.selectSlot('slot-a');
assert.strictEqual(J.isCheckedIn(), false, 'the next guest must be checked in again');
assert.strictEqual(J.weekRecord().week.report, null);
assert.ok(J.checkIn());
assert.strictEqual(J.weekRecord().week.finalReport, undefined, 'the next guest starts clean');
assert.strictEqual(Object.keys(J.loadSave().weeks).length, 2);

// Real students can never be reset.
localStorage.setItem('booha_first_name', 'Hana');
const real = JSON.stringify(J.loadSave());
assert.strictEqual(J.guestSummary().allowed, false);
assert.strictEqual(J.guestReset(), null, 'a real student cannot be reset');
assert.strictEqual(JSON.stringify(J.loadSave()), real, 'and their save is untouched');
localStorage.setItem('booha_first_name', 'TEST PLAYER');
assert.strictEqual(J.guestSummary().allowed, true, 'the prefix match ignores case');

// Not during class time.
quiet(() => context.window.b_1730('17:05', 6));
assert.strictEqual(J.guestReset(), null, 'no reset during class time');
quiet(() => context.window.b_1730_off());

// Archived records stay out of the profile and the trophy case.
const log = fs.readFileSync(path.join(ROOT, 'js/ui/juku-report-log.js'), 'utf8');
assert.ok(log.includes('!week.archived'), 'the profile report log hides archived records');
const trophy = fs.readFileSync(path.join(ROOT, 'js/core/trophy-case.js'), 'utf8');
assert.ok(trophy.includes('!w.archived'), 'the Juku Scholar medal ignores archived records');

console.log('Juku guest reset checks passed.');
