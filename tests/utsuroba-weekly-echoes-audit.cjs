#!/usr/bin/env node
'use strict';

// Weekly ECHOES audit: world-facing completion must be occurrence/tier scoped,
// while the permanent reading archive remains untouched.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js/utsuroba.js'), 'utf8');
const between = (start, end) => source.slice(source.indexOf(start), source.indexOf(end));

const ever = between('function drifterRestoredEver(', 'function drifterRestoredThisWeek(');
assert(ever.includes('readingEchoes'), 'lifetime ECHOES helper must read permanent readingEchoes');

const weekly = between('function drifterRestoredThisWeek(', 'function drifterMemoryRestored(');
assert(weekly.includes('statusByMode'), 'weekly ECHOES helper must inspect per-tier status');
assert(weekly.includes('completedModes'), 'weekly ECHOES helper must support migrated completed memory records');

const found = between('function echoesNow(', 'function allReadingMemoriesRestored(');
assert(found.includes('drifterRestoredThisWeek'), 'the echo moment must use weekly completion');
assert(!found.includes('readingEchoes'), 'the echo moment must not use lifetime completion directly');

const weeklyGate = between('function allRequiredEchoesRestoredThisWeek(', 'function closeMemoryConvergence(');
assert(weeklyGate.includes('requiredDrifterIds'), 'weekly convergence gate must use authored required drifter IDs');
assert(weeklyGate.includes('drifterRestoredThisWeek'), 'weekly convergence gate must use weekly completion');

const progress = between('function weeklyReadingChallengeProgress(', 'function recordWeeklyReadingEvent(');
assert(progress.includes('drifterRestoredThisWeek'), 'weekly reading trail must count weekly drifter completion');
assert(!progress.includes('Object.keys(bundle.data.utsuroba?.readingEchoes'), 'weekly reading trail must not count lifetime readingEchoes');

const shimmer = between('function drawRestoredRoomShimmer(', 'function drawFrame(');
assert(shimmer.includes('drifterRestoredThisWeek'), 'room shimmer must use weekly completion');

const reset = between('function handleUtsurobaWeeklyReset(', 'function readingJournalEntries(');
assert(reset.includes('invalidateDrifterStateCache()'), 'weekly reset must invalidate weekly drifter cache');
assert(reset.includes('invalidateQuestCache()'), 'weekly reset must invalidate active quest cache');
assert(reset.includes('newEchoId = null'), 'weekly reset must forget an echo of last week');
assert(reset.includes('refreshMemoryEchoes()'), 'weekly reset must refresh room echo visuals');

// Stale callbacks must neither change a replacement quest nor restore a
// memory into the new weekly record, even before the overlay is dismissed.
const oldQuest = { active: 'ks', memIdx: 1, weekKey: 'old', episodeId: 'lantern', readingDifficulty: 'start', state: 'reading' };
const replacement = { ...oldQuest, weekKey: 'new', readingIndex: 0 };
const world = { drifterQuest: replacement };
const data = { utsuroba: { drifters: {} } };
let writes = 0, closes = 0;
const noop = () => {};
const context = {
  loadSave: () => data, ensureWeeklyUtsuroba: () => world,
  writeSave: () => { writes += 1; return true; },
  activeReadingQuest: oldQuest, window: { UtsurobaReading: { close: () => { closes += 1; } } },
  invalidateDrifterStateCache: noop, invalidateQuestCache: noop, newEchoId: null,
  refreshMemoryEchoes: noop, refreshReadingChallengeButton: noop,
};
const api = vm.runInNewContext([
  between('function sameReadingQuest(', 'function completeMemory('),
  between('function completeMemory(', 'function clearQuest('),
  between('function persistQuestPatch(', '/* Pass 2 adapter:'),
  reset,
  '({ sameReadingQuest, completeMemory, persistQuestPatch, handleUtsurobaWeeklyReset })',
].join('\n'), context);
assert.strictEqual(api.sameReadingQuest(replacement, oldQuest), false);
assert.strictEqual(api.sameReadingQuest({ ...replacement, questId: 'new' }, { ...replacement, questId: 'old' }), false);
assert.strictEqual(api.persistQuestPatch(oldQuest, { readingIndex: 3 }), false);
assert.strictEqual(api.completeMemory('ks', 1, oldQuest), false);
assert.strictEqual(replacement.readingIndex, 0);
assert.deepStrictEqual(data.utsuroba.drifters, {});
assert.strictEqual(writes, 0);
api.handleUtsurobaWeeklyReset();
assert.strictEqual(closes, 1, 'the expired reading overlay is closed');
assert.strictEqual(api.persistQuestPatch(replacement, { readingIndex: 1 }), true);
assert.strictEqual(replacement.readingIndex, 1);
assert.strictEqual(writes, 1);
context.activeReadingQuest = replacement;
api.handleUtsurobaWeeklyReset();
assert.strictEqual(closes, 1, 'a current quest is left open');
world.drifterQuest = null;
assert.strictEqual(api.completeMemory('ks', 1, replacement), false, 'a cleared quest cannot finish again');
assert.strictEqual(writes, 1);

// A valid reading completion still writes its permanent and weekly records.
const weeklyRecord = { completedModes: { start: [] }, statusByMode: {} };
data.utsuroba.readingEchoes = {};
world.drifterQuest = replacement;
Object.assign(context, {
  readingMode: mode => mode,
  weeklyDrifterRecord: () => weeklyRecord,
  drifterRestoredThisWeek: (d, mode) => weeklyRecord.statusByMode[mode] === 'complete',
  weeklyCompletedForMode: (record, mode) => record.completedModes[mode],
});
vm.runInNewContext(between('function memoryFoundCount(', 'function sameReadingQuest('), context);
assert.strictEqual(api.completeMemory('ks', 1, replacement), true);
assert.strictEqual(data.utsuroba.readingEchoes.lantern.found, 1);
assert.strictEqual(data.utsuroba.memoriesRestoredTotal, 1);
assert.strictEqual(weeklyRecord.statusByMode.start, 'complete');
assert.strictEqual(weeklyRecord.completedModes.start[0], 1);
assert.strictEqual(world.drifterQuest, null);
assert.strictEqual(context.newEchoId, 'ks', 'this memory lit an echo');
assert.strictEqual(api.completeMemory('ks', 1, replacement), false, 'duplicate completion is rejected');
assert.strictEqual(writes, 2);
world.drifterQuest = { ...replacement, memIdx: 2 };
assert.strictEqual(api.completeMemory('ks', 2, { ...replacement, memIdx: 2 }), true);
assert.strictEqual(context.newEchoId, null, 'a second memory from the same Drifter this week lights nothing new');

console.log('Utsuroba weekly ECHOES audit passed: lifetime archive data is preserved while echo moment, gate, trail, shimmer, and rollover refresh use the selected weekly tier.');
