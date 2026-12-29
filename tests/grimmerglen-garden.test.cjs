#!/usr/bin/env node
// Marietta's living garden: the wibble game, music box sounds that wait for a
// tap, and nothing written to the save.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));

const page = read('grimmerglen-profile.html');
const garden = read('js/ui/grimmerglen-garden.js');
const css = read('theme/grimmerglen-profile.css');

// ── The wibble game ────────────────────────────────────────────────────
const dataWin = {};
dataWin.window = dataWin;
vm.runInNewContext(read('js/grimmerglen-data.js'), dataWin);
const { objectTypes, collectibles } = dataWin.GRIMMERGLEN_DATA;
const wibbles = plain(vm.runInNewContext(/const WIBBLES = (\[[\s\S]*?\n  \]);/.exec(garden)[1]));
assert.deepStrictEqual(wibbles.map(w => w[0]).sort(), plain(objectTypes).sort(), 'one wibble for every memory');
assert.strictEqual(new Set(wibbles.map(w => w[5])).size, wibbles.length, 'each has its own recording');
wibbles.forEach(([type, before, word, after, jp, file]) => {
  assert.strictEqual(file, word.replace(' ', '-'), `${word}: the recording is named after the word`);
  assert(fs.existsSync(path.join(__dirname, '..', collectibles[type])), `${type} has a picture hint`);
  assert(`${before}${word}${after}`.split(' ').length <= 7 && /[.!]$/.test(after) && / $/.test(before), `${word}: one short sentence`);
  assert(!before.toLowerCase().includes(word), `${word}: the sentence does not give it away`);
  assert(/[ぁ-んァ-ン]/.test(jp) && !/[一-鿿]/.test(jp), `${word}: kana help`);
});
['lost', 'laugh'].forEach(f => assert(fs.existsSync(path.join(__dirname, '..', `assets/img/grimmerglen/marietta/marietta_${f}.webp`))));

// ── Sounds ─────────────────────────────────────────────────────────────
let state = 'suspended', started = 0;
const store = {};
const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime(v) { assert(v > 0, 'ramps never reach zero'); }, setTargetAtTime() {}, cancelScheduledValues() {} });
const node = () => ({ connect() {}, disconnect() {}, gain: param(), frequency: param(), delayTime: param(), start() { started++; }, stop() { if (this.onended) this.onended(); } });
const context = { get state() { return state; }, currentTime: 0, destination: {}, createGain: node, createOscillator: node, createDynamicsCompressor: node, createDelay: node };
const win = {
  document: { hidden: false }, BoohaSFX: { context: () => context },
  localStorage: { getItem: k => (k in store ? store[k] : null), setItem(k, v) { store[k] = v; } }
};
win.window = win;
vm.runInNewContext(read('js/ui/sound-day.js'), win);
vm.runInNewContext(read('js/ui/grimmerglen-garden-sfx.js'), win);
const S = win.GlenGardenSFX;
const all = [S.show];
const count = play => { started = 0; play(); return started; };
all.forEach(play => assert.strictEqual(count(play), 0, 'silent before the first tap'));
state = 'running';
all.forEach((play, i) => assert(count(play) > 0, `sound ${i} plays`));
S.set(false);
assert.strictEqual(store.booha_grimmerglen_garden_sound, '0');
all.forEach(play => assert.strictEqual(count(play), 0, 'the switch turns everything off'));

assert(/DAY\.first\(`wibble:/.test(garden) && /if \(speaking\)/.test(garden), 'each sentence speaks once a day, and never over itself');
assert(page.indexOf('js/core/media-config.js') < page.indexOf('js/ui/grimmerglen-garden.js'), 'the page knows where her voice lives');

// ── Page ───────────────────────────────────────────────────────────────
const at = file => page.indexOf(file);
assert(at('js/booha-sfx.js') < at('js/ui/grimmerglen-garden-sfx.js') && at('js/ui/grimmerglen-garden-sfx.js') < at('js/ui/grimmerglen-garden.js'), 'scripts load in order');
['id="marietta"', 'id="sound-toggle"', 'data-jar='].forEach(hook => assert(page.includes(hook), `the page has ${hook}`));
assert(!/new AudioContext/.test(page), 'one switch rules every sound on the page');
assert(!/save\.save|BoohaSaveFile|localStorage/.test(garden), 'the garden never writes to the save');
assert(/prefers-reduced-motion/.test(garden) && /prefers-reduced-motion/.test(page), 'calm for reduced motion');
assert(/\.bubble, \.written p \{ font-family: var\(--sans\)/.test(css), 'sentences stay in the clear reading font');
['theme/grimmerglen-profile.css', 'js/ui/grimmerglen-garden.js', 'js/ui/grimmerglen-garden-sfx.js'].forEach(f => assert(read('sw.js').includes(`\${BASE}/${f}`), `${f} works offline`));

console.log('PASS Grimmerglen comes alive');
