#!/usr/bin/env node
'use strict';

// Liar Machine pass 3 (Dec 2026): the game screen. The kick is an invisible
// boot (shake, smoke, the cabinet's fairy lights bursting off as orbs,
// sparks), not clip-art; the Machine's face reacts; it cackles and repairs a
// segment when it fools you; hearts crack; the ticket gets a LIE! / TRUE
// stamp; a badly damaged Machine smokes. Older iPads: no aspect-ratio.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'liar_machine.html'), 'utf8');
const js = fs.readFileSync(path.join(root, 'js', 'liar-machine.js'), 'utf8');
const rules = fs.readFileSync(path.join(root, 'js', 'liar-rules.js'), 'utf8');

const game = html.slice(html.indexOf('<div id="screen-game"'), html.indexOf('<!-- RESULT -->'));
assert(game.includes('id="fx"'), 'effects layer inside the Machine');
assert(/class="f-smug"/.test(game) && /class="f-hit"/.test(game) && /class="f-grin"/.test(game), 'three faces');
assert(!/hammer|<svg[^>]*star/i.test(html + js), 'no hammer or clip-art stars');
['lmKick', 'lmCackle', 'segBreak', 'segRepair', 'heartCrack', 'stampIn', 'idleSmoke', 'orbFly', 'puff', 'sparkFly'].forEach(k =>
  assert(html.includes(`@keyframes ${k}`), `${k} animation`));
assert(/\.lm-game \{[^}]*var\(--room\)/.test(html), 'game sits in the game room');
assert(!/aspect-ratio/.test(html), 'no aspect-ratio (older classroom iPads)');
const reducedBlocks = html.split('@media (prefers-reduced-motion: reduce)').slice(1).map(b => b.slice(0, b.indexOf('\n  }\n')));
assert(reducedBlocks.some(b => /\.lm-fx[^{]*\{[^}]*display: none/.test(b)), 'reduced motion hides the particles');

// ── runtime ────────────────────────────────────────────────────────────────
function el() {
  const cls = new Set();
  return {
    style: {}, dataset: {}, textContent: '', innerHTML: '', offsetWidth: 1,
    classList: { add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)), contains: c => cls.has(c) },
    setAttribute() {}, addEventListener() {}, querySelectorAll: () => [],
  };
}
const els = {}; const get = (id) => (els[id] = els[id] || el());
const box = {
  document: { getElementById: get, querySelectorAll: () => [], addEventListener() {} },
  localStorage: { getItem: () => null, setItem() {} },
  setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
  console, Math, Date, JSON, String, Number, Array, Object,
};
box.window = box;
vm.createContext(box);
vm.runInContext(rules, box);
vm.runInContext(js + '\n;this.__api = { STATE, renderHp, renderHearts, kickMachine, cackle, stampTicket };', box);
const { STATE, renderHp, renderHearts, kickMachine, cackle, stampTicket } = box.__api;
STATE.run = box.LiarRules.newRun('HANA');

STATE.run.hits = 5; renderHp(4);
assert(/lm-seg broken just-broke/.test(get('hp-segs').innerHTML), 'the segment just hit breaks with a flash');
STATE.run.hits = 4; renderHp(5);
assert(/lm-seg  repaired/.test(get('hp-segs').innerHTML), 'a repaired segment glows back');
assert.strictEqual(get('hp-left').textContent, 'のこり 8');

STATE.run.hearts = 1; renderHearts(2);
assert(/lm-heart lost empty/.test(get('hud-hearts').innerHTML), 'the lost heart cracks');
assert(get('hud-hearts').classList.contains('danger'), 'last heart beats');

kickMachine(false);
const big = get('fx').innerHTML;
assert(get('machine').classList.contains('kicked'), 'kicked');
assert.strictEqual((big.match(/class="orb"/g) || []).length, 9, 'fairy-light orbs');
assert.strictEqual((big.match(/class="puff"/g) || []).length, 5, 'smoke');
assert.strictEqual((big.match(/class="spark"/g) || []).length, 6, 'sparks');
kickMachine(true);
assert(get('machine').classList.contains('nudged'), 'a true card is a smaller nudge');
assert((get('fx').innerHTML.match(/class="orb"/g) || []).length < 9, 'fewer bits for a nudge, and the last burst is replaced');
cackle();
assert(get('machine').classList.contains('cackle') && !get('machine').classList.contains('nudged'), 'fooled: it cackles');
stampTicket(true);
assert(get('ticket').classList.contains('stamp-lie'), 'LIE! stamp');

console.log('Liar game test passed: kick with smoke/orbs/sparks, faces, cackle + repair, heart crack, stamps.');
