#!/usr/bin/env node
// Muenba's living ledger: ghosts with their own sounds and short lines, silent
// until a tap, and never writing to the save.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

const page = read('muenba-profile.html');
const fog = read('js/ui/muenba-fog.js');
const sfx = read('js/ui/muenba-fog-sfx.js');
const css = read('theme/muenba-profile.css');
const plain = value => JSON.parse(JSON.stringify(value));

const dataWin = {};
dataWin.window = dataWin;
vm.runInNewContext(read('js/muenba-data.js'), dataWin);
const ids = plain(dataWin.MUENBA_DATA.ghosts.map(g => g.id));

// ── Lines ──────────────────────────────────────────────────────────────
const lines = plain(vm.runInNewContext(`(${/const LINES = (\{[\s\S]*?\n  \});/.exec(fog)[1]})`));
for (const id of [...ids, 'nuppi', 'hiding', 'jerk', 'jar', 'empty']) assert(lines[id] && lines[id].length, `${id} has something to say`);
for (const [who, list] of Object.entries(lines)) {
  for (const [en, jp] of list) {
    assert(en.split(/\s+/).length <= 7 && /[.!?]$/.test(en), `${who}: "${en}" is one short line`);
    assert(!/[\u4e00-\u9fff]/.test(jp) && /[\u3040-\u30ff]/.test(jp), `${who}: "${jp}" is in kana`);
  }
}

// ── Sounds ─────────────────────────────────────────────────────────────
let state = 'suspended', started = 0;
const store = {};
const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime(v) { assert(v > 0, 'ramps never reach zero'); } });
const node = () => ({ connect() {}, disconnect() {}, gain: param(), frequency: param(), delayTime: param(), start() { started++; }, stop() { if (this.onended) this.onended(); } });
const context = {
  get state() { return state; }, currentTime: 0, sampleRate: 100, destination: {},
  createBuffer: () => ({ getChannelData: () => new Float32Array(100) }),
  createGain: node, createOscillator: node, createBiquadFilter: node, createBufferSource: node, createDynamicsCompressor: node, createDelay: node
};
const win = {
  document: { hidden: false }, BoohaSFX: { context: () => context },
  localStorage: { getItem: k => (k in store ? store[k] : null), setItem(k, v) { store[k] = v; } }
};
win.window = win;
vm.runInNewContext(sfx, win);
const S = win.MuenbaFogSFX;
assert.deepStrictEqual(plain(S.ghosts).sort(), ids.slice().sort(), 'every ghost has its own sound');
const all = [() => S.letter(0), S.hide, S.nuppi, () => S.jar(0), () => S.jar(80), S.jerk, S.torch, S.file, () => S.word(5), ...ids.map(id => () => S.ghost(id))];
const count = play => { started = 0; play(); return started; };
all.forEach(play => assert.strictEqual(count(play), 0, 'silent before the first tap'));
state = 'running';
all.forEach((play, i) => assert(count(play) > 0, `sound ${i} plays`));
S.set(false);
assert.strictEqual(store.booha_muenba_fog_sound, '0');
all.forEach(play => assert.strictEqual(count(play), 0, 'the switch turns everything off'));

// ── Page ───────────────────────────────────────────────────────────────
const at = file => page.indexOf(file);
assert(at('js/booha-sfx.js') < at('js/ui/muenba-fog-sfx.js') && at('js/ui/muenba-fog-sfx.js') < at('js/ui/muenba-fog.js'), 'scripts load in order');
['id="nuppi"', 'id="sound-toggle"', 'data-ghost=', 'data-jar='].forEach(hook => assert(page.includes(hook), `the page has ${hook}`));
assert(!/save\.save|BoohaSaveFile|localStorage/.test(fog), 'the fog never writes to the save');
assert(/prefers-reduced-motion/.test(fog) && /prefers-reduced-motion/.test(page), 'calm for reduced motion');
assert(/\.hero h1 \{[^}]*white-space: nowrap/.test(css), 'the title stays on one line');
['theme/muenba-profile.css', 'js/ui/muenba-fog.js', 'js/ui/muenba-fog-sfx.js'].forEach(f => assert(read('sw.js').includes(`\${BASE}/${f}`), `${f} works offline`));

console.log('PASS Muenba comes alive');
