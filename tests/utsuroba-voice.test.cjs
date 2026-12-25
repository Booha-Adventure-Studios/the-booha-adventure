#!/usr/bin/env node
'use strict';

// Drifter voices, pass 1: the line table, the one-at-a-time player, the weekly
// heard list, ending a quest, and Karasuki clues at the quest's reading level.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const loadClassicScript = require('./helpers/load-classic-script.cjs');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const Voice = loadClassicScript(path.join(__dirname, '..', 'js', 'utsuroba-voice.js'));
const LINES = loadClassicScript(path.join(__dirname, '..', 'js', 'utsuroba-voice-lines.js'));
const Rules = loadClassicScript(path.join(__dirname, '..', 'js', 'talk-house-rules.js'));

/* ── Every line a player can meet has a recording ── */
const page = { window: {} };
vm.createContext(page);
for (const file of ['js/utsuroba-data.js', 'js/utsuroba-dialogue.js']) vm.runInContext(read(file), page, { filename: file });
const { UTSUROBA_DATA: DATA, UTSUROBA_DIALOGUE: WEEKLY, UTSUROBA_LEGACY_DIALOGUE: LEGACY } = page.window;
const needs = (id, text) => assert.ok(Voice.fileFor(LINES, id, text), `${id} has no recording for: ${text}`);
for (const drifter of DATA.drifters) {
  const { id } = drifter;
  for (const variant of WEEKLY[id]) for (const line of Object.values(variant)) needs(id, line.en);
  for (const list of Object.values(LEGACY[id])) for (const line of list) needs(id, line.en);
  for (const key of ['greeting', 'questLines', 'restoredGreeting', 'convergenceGreeting', 'relationshipGreeting']) {
    for (const text of drifter[key] || []) needs(id, text);
  }
}
for (const quote of DATA.readingConvergence.garden.quotes) needs(quote.drifterId, quote.quote);
const GARDEN = page.window.UTSUROBA_GARDEN_DIALOGUE;
for (const drifter of DATA.drifters) {
  for (const key of ['convergenceGreeting', 'relationshipGreeting']) {
    assert.strictEqual((GARDEN[drifter.id]?.[key] || []).map(line => line.en).join('|'), (drifter[key] || []).join('|'), `${drifter.id} ${key}: same words, with Japanese`);
    for (const line of GARDEN[drifter.id]?.[key] || []) assert.ok(line.jp.text);
  }
}
const QUEST = page.window.UTSUROBA_QUEST_DIALOGUE;
for (const { id } of DATA.drifters) {
  assert.deepStrictEqual(Object.keys(QUEST[id]).sort(),
    ['allFound', 'collected', 'completed', 'friendFirst', 'reading', 'replay', 'resting', 'thanks', 'waiting']);
  for (const line of Object.values(QUEST[id])) {
    needs(id, line.en);
    assert.ok(line.jp.text && Object.keys(line.jp.readings).length, `${id}: "${line.en}" needs Japanese with readings`);
  }
}
for (const [id, table] of Object.entries(LINES)) {
  const files = Object.values(table);
  assert.strictEqual(new Set(files.map(file => file.slice(-14, -4))).size, files.length, `${id}: every recording has its own heard mark`);
}
assert.strictEqual(Voice.lineKey('I’m  here — now'), "I'm here—now");
assert.strictEqual(Voice.fileFor(LINES, 'ks', 'toString'), null);
assert.strictEqual(Voice.clipUrl('ned/a.mp3', 'https://audio.test/audio-2027'), 'https://audio.test/utsuroba/ned/a.mp3');

/* ── The player ── */
const text = 'The rain is quiet tonight.';
const next = 'The lost thing is somewhere quiet.';
function rig(options = {}) {
  let clock = 0;
  let timers = [];
  const played = [];
  const stopped = [];
  const unloaded = [];
  const sfx = {
    running: options.running !== false,
    isRunning: () => sfx.running,
    context() {},
    load: () => (options.hang ? new Promise(() => {}) : Promise.resolve(options.loads !== false)),
    play(name, o) { played.push(name); sfx.end = o.onEnd; later(o.onEnd, 2000); return 2; },
    stop(name) { stopped.push(name); if (sfx.end) sfx.end(); },
    unload(name) { unloaded.push(name); },
  };
  function later(fn, ms) { timers.push({ at: clock + ms, fn }); }
  const flush = async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); };
  async function pass(ms) {
    const until = clock + ms;
    await flush();
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      if (!timers.length || timers[0].at > until) break;
      const timer = timers.shift();
      clock = timer.at;
      timer.fn();
      await flush();
    }
    clock = until;
  }
  const voice = Voice.createVoice({ sfx, lines: LINES, rules: Rules, now: () => clock, setTimeout: later, urlFor: file => file });
  const log = [];
  return { sfx, voice, pass, played, stopped, unloaded, log, on: { start: s => log.push(`start ${s}`), end: r => log.push(r) } };
}

(async () => {
  let r = rig();
  assert.strictEqual(r.voice.say('ks', text, r.on), true);
  for (let i = 0; i < 20; i += 1) {
    assert.strictEqual(r.voice.say('ks', next, r.on), false, 'a second line never starts over the first');
    assert.strictEqual(r.voice.replay('ks', text, r.on), false);
  }
  await r.pass(2000);
  assert.deepStrictEqual(r.log, ['start 2', 'heard']);
  assert.strictEqual(r.played.length, 1, 'mashing plays the clip once');
  assert.strictEqual(r.voice.canReplay(), false);
  await r.pass(1600);
  assert.strictEqual(r.voice.replay('ks', text, r.on), false, 'mashing made the rest longer than 1.5 s');
  await r.pass(1500);
  assert.strictEqual(r.voice.replay('ks', text, r.on), true);

  r = rig();
  r.voice.say('ks', text, r.on);
  await r.pass(2000);
  assert.strictEqual(r.voice.say('ks', next, r.on), true, "the conversation's own next line needs no rest");
  await r.pass(500);
  r.voice.stop();
  assert.deepStrictEqual(r.log, ['start 2', 'heard', 'start 2', 'stopped']);
  assert.strictEqual(r.stopped.length, 1);
  await r.pass(9000);
  assert.strictEqual(r.log.length, 4, 'a stopped line never reports again');

  r = rig();
  r.voice.say('ks', text, r.on);
  r.voice.stop();
  await r.pass(9000);
  assert.deepStrictEqual([r.played.length, r.log], [0, ['stopped']], 'closed while loading: it never plays');

  for (const options of [{ loads: false }, { hang: true }, { running: false }]) {
    r = rig(options);
    r.voice.say('ks', text, r.on);
    await r.pass(Voice.START_MS);
    assert.deepStrictEqual(r.log, ['unavailable'], `never stuck: ${JSON.stringify(options)}`);
    assert.strictEqual(r.voice.busy(), false);
  }
  r = rig();
  r.voice.say('ks', 'Nobody recorded this.', r.on);
  await r.pass(1);
  assert.deepStrictEqual(r.log, ['unavailable']);

  r = rig({ running: false });
  r.voice.say('ks', text, r.on);
  await r.pass(300);
  r.sfx.running = true;
  await r.pass(2200);
  assert.deepStrictEqual(r.log, ['start 2', 'heard'], 'waits for the tap that unlocks sound');

  r = rig();
  r.voice.say('ks', text, r.on);
  await r.pass(500);
  r.sfx.running = false;
  await r.pass(2000);
  assert.deepStrictEqual(r.log, ['start 2', 'interrupted'], 'a cut-off line does not count as heard');

  r = rig();
  for (const line of Object.keys(LINES.ks).slice(0, Voice.KEEP + 2)) { r.voice.say('ks', line, r.on); await r.pass(2000); }
  assert.strictEqual(r.unloaded.length, 2, 'old clips leave memory');

  /* ── Music steps aside ── */
  {
    const queue = [];
    const log = [];
    const hush = Voice.createHush({ full: 0.6, volume: v => log.push(Math.round(v * 100) / 100), pause: () => log.push('pause'), play: () => log.push('play'), setTimeout: fn => queue.push(fn) });
    const drain = () => { while (queue.length) queue.shift()(); };
    hush.hush(); hush.hush(); drain();
    assert.deepStrictEqual(log.slice(-2), [0, 'pause'], 'silent, then paused, once');
    assert.strictEqual(hush.on(), true);
    log.length = 0; hush.lift(); drain();
    assert.strictEqual(log[0], 'play');
    assert.strictEqual(log[log.length - 1], 0.6, 'and back to full');
    log.length = 0; hush.hush(); queue.shift()(); hush.lift(); drain();
    assert.ok(!log.includes('pause'), 'opened and closed at once: the old fade never pauses the music');
    assert.strictEqual(log[log.length - 1], 0.6);
  }

  /* ── Heard this week ── */
  const record = { statusByMode: { fresh: 'active', start: 'complete' }, completedModes: { start: [1] } };
  assert.strictEqual(Voice.allHeard(record, LINES, 'ks', [text, next]), false);
  assert.strictEqual(Voice.markHeard(record, LINES, 'ks', text), true);
  assert.strictEqual(Voice.markHeard(record, LINES, 'ks', text), false, 'saved once');
  assert.strictEqual(Voice.isHeard(record, LINES, 'ks', text), true);
  assert.strictEqual(Voice.allHeard(record, LINES, 'ks', [text, next]), false);
  Voice.markHeard(record, LINES, 'ks', next);
  assert.strictEqual(Voice.allHeard(record, LINES, 'ks', [text, next, 'Nobody recorded this.']), true);

  /* ── Mashing ends the quest ── */
  const other = { heard: ['x'] };
  const state = { drifterQuest: { active: 'ks', readingDifficulty: 'fresh', trailIndex: 2 }, drifters: { ks: record, nto: other } };
  assert.strictEqual(Voice.endQuest(state), 'ks');
  assert.strictEqual(state.drifterQuest, null, 'the clues are gone');
  assert.strictEqual(Voice.allHeard(record, LINES, 'ks', [text]), false, 'and every line must be heard again');
  assert.deepStrictEqual(record, { statusByMode: { start: 'complete' }, completedModes: { start: [1] } }, 'restored memories stay');
  assert.deepStrictEqual(other, { heard: ['x'] }, 'other Drifters are untouched');
  assert.strictEqual(Voice.endQuest(state), null);
  assert.strictEqual(Voice.endQuest(state, 'nto'), null, 'no quest running');
  assert.deepStrictEqual(other, {}, 'but the Drifter being talked to starts over');

  /* ── Karasuki clues follow the quest's reading level ── */
  const episodes = { window: {}, console, fetch: url => Promise.resolve({ ok: true, json: async () => JSON.parse(read(url.replace(/^\.\//, ''))) }) };
  vm.createContext(episodes);
  vm.runInContext(read('js/utsuroba-episodes.js'), episodes);
  await episodes.window.UTSUROBA_EPISODES_READY;
  const karasuki = read('js/karasuki.js');
  const from = karasuki.indexOf('  function getQuestEpisode(quest) {');
  vm.runInContext(karasuki.slice(from, karasuki.indexOf('\n  }', from) + 4), episodes);
  const clues = (episodeId, readingDifficulty) => episodes.getQuestEpisode({ episodeId, readingDifficulty }).trail;
  assert.strictEqual(clues('nto_candy_v1', 'start')[0].text, 'I save one red candy.');
  assert.strictEqual(clues('nto_candy_v1', 'deep')[0].text, 'I saved one red candy for the walk home.');
  for (const id of Object.keys(episodes.window.UTSUROBA_EPISODES)) {
    const stops = level => clues(id, level).map(clue => `${clue.id} ${clue.roomId}`);
    assert.deepStrictEqual(stops('start'), stops('deep'), `${id}: a quest already running keeps its place`);
    assert.deepStrictEqual(stops('fresh'), stops('deep'), `${id}: a quest already running keeps its place`);
    const { id: drifterId } = DATA.drifters.find(drifter => drifter.episodeId === id);
    for (const level of ['start', 'fresh', 'deep']) for (const clue of clues(id, level)) needs(drifterId, clue.text);
  }
  assert.strictEqual(episodes.getQuestEpisode(null), null);
  assert.strictEqual(episodes.getQuestEpisode({ episodeId: 'gone' }), null);

  console.log('Utsuroba voice tests passed.');
})().catch(error => { console.error(error); process.exit(1); });
