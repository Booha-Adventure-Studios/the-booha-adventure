#!/usr/bin/env node
'use strict';

// Drifter conversations: what is said in every quest state, and the wiring
// between the scene, the heard list, the music and the mash rule.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const loadClassicScript = require('./helpers/load-classic-script.cjs');

const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const { planFor, shorten, loudness, GAP_MS } = loadClassicScript(path.join(__dirname, '..', 'js', 'utsuroba-conversation.js'));

const base = { id: 'ks', quest: null, weekStatus: '', hasMemories: true };
const plan = change => { const p = planFor({ ...base, ...change }); return [p.mode, p.quest, p.actions.join(' ')]; };
const quest = (state, active = 'ks') => ({ quest: { active, state } });
assert.deepStrictEqual(plan({}), ['offer', null, 'yes no']);
assert.deepStrictEqual(plan(quest('accepted')), [null, 'waiting', 'keepHelping cancel']);
assert.deepStrictEqual(plan(quest('collected')), [null, 'collected', 'give notYet cancel']);
assert.deepStrictEqual(plan(quest('reading')), [null, 'reading', 'resume']);
assert.deepStrictEqual(plan(quest('accepted', 'nto')), ['idle', 'friendFirst', 'close']);
assert.deepStrictEqual(plan({ weekStatus: 'complete' }), ['restored', 'completed', 'close']);
assert.deepStrictEqual(plan({ weekStatus: 'resting' }), ['idle', 'resting', 'close']);
assert.deepStrictEqual(plan({ hasMemories: false }), ['idle', 'allFound', 'close']);

// Every week is a fresh start: no "remember it again".
assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'js/utsuroba.js'), 'utf8'), /Remember it again|case 'again'/);
assert.deepStrictEqual(shorten(['a', 'b', 'c'], () => true), ['a', 'c'], 'heard it all: only the opening and the point');
assert.deepStrictEqual(shorten(['a', 'b', 'c'], line => line !== 'b'), ['a', 'b', 'c'], 'one line not heard yet: all of it');
assert.deepStrictEqual(shorten(['a', 'b'], () => true), ['a', 'b']);

const samples = new Float32Array(4000).fill(0.1, 0, 2000).fill(0.4, 2000);
const levels = loudness({ sampleRate: 20000, getChannelData: () => samples });
assert.deepStrictEqual(levels.map(level => Math.round(level * 100) / 100), [0.25, 0.25, 1, 1]);
assert.strictEqual(loudness(null), null);

const world = read('js/utsuroba.js');
const scene = read('js/utsuroba-conversation.js');
for (const id of ['ks', 'nto', 'cg', 'bh', 'bk', 'ph']) assert.ok(GAP_MS[id] > 0, `${id} has a pause of their own`);
for (const name of ['yes', 'no', 'keepHelping', 'cancel', 'resume', 'give', 'notYet']) {
  assert.ok(world.includes(`case '${name}': return button(`), `the ${name} button does something`);
}
const between = (from, to) => world.slice(world.indexOf(from), world.indexOf(to, world.indexOf(from)));
assert.match(between('function closeDrifterPanel()', 'function persistQuestPatch'), /drifterScene\.close\(\);[\s\S]*duckUtsurobaMusic\(false\);/,
  'closing stops the voice and brings the music back');
assert.match(between('function showDrifterScene(', 'function openDrifterPanel('), /duckUtsurobaMusic\(true\)/);
assert.match(between('function boohaEndsQuest(', 'function closeDrifterPanel('), /Voice\.endQuest\([\s\S]*writeSave\(data\)/);
assert.match(world, /if \(pageHidden\) \{\s*if \(drifterScene\) drifterScene\.hidden\(\);/, 'no voice from a hidden page');
assert.match(scene, /if \(result === 'heard' && !line\.fresh\) d\.markHeard\(id\(\), line\.en\);/, 'only a line played to its end counts');
assert.match(scene, /if \(view\.lines\.every\(free\)\) showActions\(\);/, 'buttons wait for lines not heard this week');

const page = read('utsuroba.html');
const at = file => page.indexOf(`<script src="js/${file}"></script>`);
for (const file of ['booha-sfx.js', 'talk-house-rules.js', 'utsuroba-voice-lines.js', 'utsuroba-voice.js', 'utsuroba-conversation.js']) {
  assert.ok(at(file) > 0 && at(file) < at('utsuroba.js'), `utsuroba.html loads ${file} before the world`);
}

/* The face: the mouth belongs to the speaking pose, and to a true voice. */
const made = [];
global.document = global.document || {};
const realCreate = document.createElement;
document.createElement = () => {
  const on = new Set();
  const image = { on, classList: { add: c => on.add(c), remove: c => on.delete(c), toggle: (c, yes) => (yes ? on.add(c) : on.delete(c)) } };
  made.push(image);
  return image;
};
const host = { appendChild() {} };
const { createFace } = loadClassicScript(path.join(ROOT, 'js', 'utsuroba-conversation.js'));
const face = createFace(host, { spriteTalk: 't', spriteBlink: 'b' }, false);
const wait = ms => { const until = performance.now() + ms; while (performance.now() < until); };
wait(90); face.pose('sprite1'); face.loud(1);
assert.ok(!made[0].on.has('is-on'), 'no open mouth on the standing pose');
face.pose('spriteSpeaking'); wait(90); face.loud(1);
assert.ok(made[0].on.has('is-on'), 'a loud moment opens it');
face.loud(0);
assert.ok(made[0].on.has('is-on'), 'it never flickers');
wait(90); face.loud(0);
assert.ok(!made[0].on.has('is-on'), 'a quiet moment closes it');
face.stop();
createFace(host, { spriteTalk: 't', spriteBlink: 'b' }, true).pose('spriteSpeaking');
assert.strictEqual(made.length, 2, 'reduced motion: no moving face');
document.createElement = realCreate;
assert.match(scene, /createFace\(\$\('\.us-sway'\), drifter, d\.calm \|\| !!view\.shape\)/, 'a false memory speaks with a still mouth');

// Resuming an interrupted line may fail to load its recording. The text is
// already complete, so the fallback must continue directly to the next step.
{
  const item = { dataset: {} };
  const more = { hidden: true };
  let callbacks, gaps = 0, heard = 0;
  const noop = () => {};
  const context = {
    view: { drifter: { id: 'ks' }, lines: [{ en: 'A clue' }] },
    document: { hidden: false }, index: 0, run: 1, phase: 'idle', skipping: false,
    voice: { say: (id, text, on) => { callbacks = on; return true; }, prepare: noop },
    who: () => 'ks', id: () => 'ks', row: () => item,
    pose: noop, startSway: noop, stopSway: noop,
    complete: () => { item.dataset.full = '1'; },
    gapThenNext: () => { gaps++; }, $: () => more,
    d: { markHeard: () => { heard++; } },
  };
  const cut = (a, b) => scene.slice(scene.indexOf(a), scene.indexOf(b, scene.indexOf(a)));
  const api = vm.runInNewContext([
    cut('function speak(i)', 'function skip()'),
    cut('function pause(i)', 'function finish()'),
    '({ speak, resume })',
  ].join('\n'), context);
  api.speak(0);
  callbacks.end('interrupted');
  assert.strictEqual(item.dataset.full, '1');
  assert.strictEqual(more.hidden, false);
  api.resume();
  callbacks.end('unavailable');
  assert.strictEqual(gaps, 1, 'already displayed text does not stall the fallback');
  assert.strictEqual(more.hidden, true);
  assert.strictEqual(heard, 0, 'unavailable audio was never heard');
}

console.log('Utsuroba conversation tests passed.');
