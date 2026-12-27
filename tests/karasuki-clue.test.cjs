#!/usr/bin/env node
'use strict';

// Voiced memory clues in Karasuki: the shared scene, the wiring to boxes, music
// and the mash rule, and a recording for every clue (also in utsuroba-voice).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const loadClassicScript = require('./helpers/load-classic-script.cjs');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const world = read('js/karasuki.js');
const clue = read('js/karasuki-clue.js');
const scene = read('js/utsuroba-conversation.js');
const page = read('karasuki.html');

const order = ['booha-sfx.js', 'utsu-furigana.js', 'core/media-config.js', 'talk-house-rules.js', 'utsuroba-voice-lines.js',
  'utsuroba-voice.js', 'utsuroba-conversation.js', 'karasuki-clue.js', 'karasuki.js'].map(file => page.indexOf(`<script src="js/${file}"></script>`));
assert.ok(order.every((at, i) => at > (i ? order[i - 1] : 0)), 'karasuki.html loads the voice files in order, before the world');

const wiring = world.slice(world.indexOf('function injectOrbPanel()'), world.indexOf('function doCollect(orb)'));
assert.match(wiring, /onTake: doCollect,/, 'taking the clue moves the trail on');
assert.match(wiring, /if \(low\) musicHush\.hush\(\); else musicHush\.lift\(\);/, 'the music steps aside for the voice');
assert.match(wiring, /onQuestEnded\(\) \{[\s\S]*refreshMemoryTrail\(\);/,
  'a quest ended by mashing takes its box and trail off the map');
assert.match(world, /if \(pageHidden\) \{\s*if \(clue\) clue\.hidden\(\);/, 'no voice from a hidden page');
assert.match(world, /if \(next && clue\) clue\.prepare\(weeklyOrbs, quest\.active\);/, 'the next clue is fetched on the way');
assert.doesNotMatch(world, /orb-panel|finishOrbTypewriter/, 'the old popup is gone');

assert.match(clue, /look: 'memory'/);
assert.match(clue, /const taken = current; close\(\); d\.onTake\(taken\);/, 'the popup is closed before the reward appears');
assert.match(clue, /Voice\.endQuest\(d\.weekly\(data\), drifterId\);[\s\S]*const saved = d\.writeSave\(data\);/);
assert.match(scene, /\.is-memory\.can-replay \.us-title\{opacity:1;\}/, 'the sentence is alone until it has been said');
assert.match(fs.readFileSync(path.join(__dirname, '..', 'js', 'karasuki-turn.js'), 'utf8'), /#rotate-overlay\{[^}]*z-index:10005;/, 'the turn-your-device screen covers the clue');

/* Two boxes: the clue and a false memory. */
const { falseClue, falseVoice } = loadClassicScript(path.join(__dirname, '..', 'js', 'karasuki-clue.js'));
const trails = ['ks', 'nto', 'cg'].map(id => ({ drifterId: id, trail: [0, 1, 2].map(step => ({ text: `${id}${step}` })) }));
for (let pick = 0; pick <= 1; pick += 0.05) {
  const one = falseClue(trails, 'nto', 1, pick, 0);
  assert.ok(['ks1', 'cg1'].includes(one.entry.text), 'somebody else, at the same step');
  assert.notStrictEqual(falseClue(trails, 'nto', 1, pick, 1).from, one.from, 'and somebody new after a wrong one');
}
assert.strictEqual(falseClue([trails[1]], 'nto', 0, 0.5, 0), null, 'one true box when no other story is loaded');
assert.match(clue, /if \(orb\.falseFrom\) \{ refuse\(drifter, look, button\); return; \}/, 'a false clue is never collected');
assert.match(clue, /from: orb\.falseFrom, fx: falseVoice, fresh: true/, 'it is always listened to, through the effect');
assert.match(scene, /if \(result === 'heard' && !line\.fresh\) d\.markHeard/, "and never marks another Drifter's line as heard");
assert.match(world, /onFalse\(orb\) \{\s*const saved = saveDrifterQuest\(orb, quest => \(\{ falseTaken:[^\n]*\n\s*if \(saved\) refreshMemoryTrail\(\);/, 'a wrong one deals new boxes');
const Voice = loadClassicScript(path.join(__dirname, '..', 'js', 'utsuroba-voice.js'));
const LINES = loadClassicScript(path.join(__dirname, '..', 'js', 'utsuroba-voice-lines.js'));
for (const id of Object.keys(LINES)) assert.ok(Voice.fileFor(LINES, id, "Sorry… this isn't for me."), `${id} can refuse`);
let stopped = 0;
const node = () => ({ connect() {}, disconnect() {}, start() {}, stop() { stopped += 1; }, gain: {}, frequency: {}, delayTime: {} });
const effect = falseVoice({ createGain: node, createBiquadFilter: node, createDelay: node, createOscillator: node });
assert.ok(effect.input && effect.output);
effect.stop();
assert.strictEqual(stopped, 1, 'the waver ends with the voice');

// Exercise the production save and collection paths against the scoped save.
const cut = (source, from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));
const oldQuest = {
  questId: 'first', active: 'ks', weekKey: 'w1', memIdx: 1,
  readingDifficulty: 'start', episodeId: 'lantern', state: 'accepted', trailIndex: 0, collectedFragments: [],
};
const trail = [{ id: 'clue1' }, { id: 'clue2' }, { id: 'clue3' }];
let data = { weekly: { worlds: { utsuroba: { drifterQuest: { ...oldQuest } } } } };
let week = 'w1', student = 'student-a', writeAllowed = true, writes = 0, failures = 0, chimes = 0, refreshes = 0;
const rewards = [], noop = () => {};
const save = {
  load: () => structuredClone(data),
  save: next => { writes++; if (!writeAllowed) return false; data = next; return true; },
};
const env = {
  window: { BoohaAdventure: { save }, BoohaSaveFile: { key: () => student }, UtsuCard: { showRewardPop: reward => rewards.push(reward.title) } },
  BoohaAdventure: { save }, wandererWeekKey: () => week,
  getQuestEpisode: () => ({ trail }),
  weeklyUtsurobaState: d => d.weekly.worlds.utsuroba,
  invalidateQuestCache: noop, refreshMemoryTrail: () => { refreshes++; },
  clueSaveFailed: () => { failures++; }, playCollectChime: () => { chimes++; },
  console: { error: noop },
};
const api = vm.runInNewContext([
  cut(world, 'function clueQuestScope(', 'function loadDrifterQuest('),
  cut(world, 'function saveDrifterQuest(', 'function refreshMemoryTrail('),
  cut(world, 'function doCollect(', '/* ═══════════════════════════════════════════\n     WANDERER DEFINITIONS'),
  '({ clueQuestScope, isCurrentClue, saveDrifterQuest, doCollect })',
].join('\n'), env);
const orb = { questScope: api.clueQuestScope(oldQuest), trailId: 'clue1', trailIndex: 0, finalMemoryId: 'ks_a01', isTrail: true, isCorrect: true, motif: 'lantern' };
const quest = () => data.weekly.worlds.utsuroba.drifterQuest;
const replaceQuest = value => { data.weekly.worlds.utsuroba.drifterQuest = value; };

replaceQuest(null); week = 'w2';
assert.strictEqual(api.doCollect(orb), false);
assert.strictEqual(quest(), null, 'an expired box cannot recreate a cleared quest');
week = 'w1'; replaceQuest({ ...oldQuest, questId: 'replacement' });
assert.strictEqual(api.doCollect(orb), false, 'a restarted identical quest cannot receive the old clue');
assert.strictEqual(quest().trailIndex, 0);
replaceQuest({ ...oldQuest, active: 'nto' });
assert.strictEqual(api.doCollect(orb), false, 'another Drifter cannot receive the old clue');
replaceQuest({ ...oldQuest }); student = 'student-b';
assert.strictEqual(api.doCollect(orb), false, 'a different student cannot receive the old clue');
student = 'student-a';
assert.strictEqual(writes, 0);
assert.strictEqual(rewards.length, 0);
assert.strictEqual(chimes, 0);
assert.strictEqual(failures, 4);

writeAllowed = false;
assert.strictEqual(api.doCollect(orb), false);
assert.strictEqual(quest().trailIndex, 0);
assert.ok(!orb.collected);
assert.strictEqual(rewards.length, 0, 'no success card after a rejected write');
assert.strictEqual(chimes, 0);

writeAllowed = true;
assert.strictEqual(api.doCollect(orb), true);
assert.strictEqual(quest().trailIndex, 1);
assert.deepStrictEqual(quest().collectedFragments, ['clue1']);
assert.strictEqual(orb.collected, true);
assert.strictEqual(chimes, 1);
assert.deepStrictEqual(rewards, ['Clue found! 1 / 3']);
assert.strictEqual(api.doCollect(orb), false, 'a clue cannot advance twice');
assert.strictEqual(quest().trailIndex, 1);
assert.strictEqual(chimes, 1);

const final = { ...orb, collected: false, trailIndex: 2, trailId: 'clue3' };
replaceQuest({ ...oldQuest, trailIndex: 2, collectedFragments: ['clue1', 'clue2'] });
final.questScope = api.clueQuestScope(quest());
assert.strictEqual(api.doCollect(final), true);
assert.strictEqual(quest().state, 'collected');
assert.strictEqual(quest().collectedMemoryId, 'ks_a01');
assert.deepStrictEqual(quest().collectedFragments, ['clue1', 'clue2', 'clue3']);
assert.strictEqual(rewards.at(-1), 'Memory complete!');

replaceQuest({ ...oldQuest });
const falseBox = { ...orb, falseFrom: 'nto', isCorrect: false, collected: false };
assert.strictEqual(api.saveDrifterQuest(falseBox, q => ({ falseTaken: (q.falseTaken || 0) + 1 })), true);
assert.strictEqual(quest().falseTaken, 1);
assert.strictEqual(api.isCurrentClue(falseBox, data), false, 'a replaced deal cannot be taken again');
assert.strictEqual(api.isCurrentClue(falseBox, data, false), true, 'the refusal remains part of the same current trail');

assert.match(cut(world, "window.addEventListener('pageshow'", 'const GRIMMERGLEN_THEME'), /refreshMemoryTrailOnReturn\(\)/);
assert.match(cut(world, "document.addEventListener('booha:weeklyReset'", 'window.addEventListener("resize"'), /refreshMemoryTrailOnReturn\(\)/);
assert.match(cut(world, 'function refreshMemoryTrailOnReturn(', 'function clueSaveFailed('), /clue\.closeIfStale\(\);[\s\S]*refreshMemoryTrail\(\)/);
assert.match(cut(world, 'function refreshMemoryTrail(', 'function refreshMemoryTrailOnReturn('), /invalidateQuestCache\(\);\s*weeklyOrbs = buildWeeklyOrbs\(\);\s*updateTrailHud\(\);/);

// The opened popup also guards its heard-list and mash callbacks. A stale
// popup is closed before it can clear or update a different current quest.
{
  const noop = () => {};
  const component = { style: {}, classList: { add: noop, remove: noop }, setAttribute: noop, addEventListener: noop };
  let options, view, valid = true, saved = 0, ended = 0, failed = 0, closed = 0;
  const data = { weekly: { drifterQuest: { ...oldQuest } } };
  const env = {
    document: { createElement: () => component, body: { appendChild: noop } },
    requestAnimationFrame: fn => fn(), performance: { now: () => 0 },
    window: {
      UtsurobaVoice: {
        createVoice: () => ({}), fileFor: () => 'clip',
        markHeard: () => true, endQuest: () => { ended++; return 'ks'; },
      },
      UtsurobaConversation: {
        createScene: d => { options = d; return { show: v => { view = v; }, close: noop }; },
        showAngry: noop,
      },
      BoohaTalkHouseRules: { createMash: () => ({}) }, UTSUROBA_VOICE_LINES: {},
      UTSUROBA_DATA: { drifters: [{ id: 'ks', name: 'Kurobane', nameKanji: '黒羽 静魔' }] },
    },
  };
  vm.runInNewContext(clue, env);
  const panel = env.window.KarasukiClue.createClue({
    loadSave: () => data, weekly: d => d.weekly, writeSave: () => { saved++; return true; },
    isCurrent: () => valid, duck: noop, onTake: noop, onFalse: () => false,
    onClosed: () => { closed++; }, onQuestEnded: noop, onSaveFailed: () => { failed++; }, boohaSrc: () => '',
  });
  const displayOrb = { ...orb, trailEntry: { title: 'Clue', text: 'A clue' } };
  assert.strictEqual(panel.open(displayOrb, 'ks', {}), true);
  valid = false;
  options.markHeard('ks', 'A clue');
  assert.strictEqual(saved, 0);
  options.onMash('ks');
  assert.strictEqual(ended, 0);
  assert.strictEqual(panel.isOpen(), false);
  assert.strictEqual(failed, 1);
  assert.strictEqual(closed, 1);

  valid = true;
  assert.strictEqual(panel.open({ ...displayOrb, falseFrom: 'nto' }, 'ks', {}), true);
  view.actions[0].run();
  assert.strictEqual(panel.isOpen(), false, 'failed false-box save closes the old deal for a retry');
  assert.strictEqual(failed, 2);

  assert.strictEqual(panel.open(displayOrb, 'ks', {}), true);
  valid = false;
  panel.closeIfStale();
  assert.strictEqual(panel.isOpen(), false, 'lifecycle refresh closes an expired clue');
}

console.log('Karasuki clue tests passed.');
