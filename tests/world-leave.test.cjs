#!/usr/bin/env node
'use strict';

// Leaving a world (js/ui/world-leave.js), run with a small stand-in page, and the
// moment an echo is found (js/utsuroba-echoes.js).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

class El {
  constructor() { this.kids = {}; this.on = {}; this.style = { setProperty() {} }; this.className = ''; this.innerHTML = ''; this.classList = { add: c => { this.className += ` ${c}`; }, remove: c => { this.className = this.className.replace(c, ''); } }; }
  querySelector(s) { return (this.kids[s] = this.kids[s] || new El()); }
  addEventListener(t, f) { (this.on[t] = this.on[t] || []).push(f); }
  fire(t, more = {}) { (this.on[t] || []).forEach(f => f({ preventDefault() {}, stopPropagation() {}, ...more })); }
  setAttribute(k, v) { this[k] = v; } appendChild(e) { return e; } replaceChildren() {} remove() {} focus() { El.focused = this; } contains() { return true; }
}
let now = 1000; const heard = [], made = [], doc = new El();
Object.assign(doc, { head: new El(), body: new El(), activeElement: new El(), createElement: () => { const e = new El(); made.push(e); return e; } });
const loaded = [], later = [];
const w = { document: doc, Image: class { set src(v) { loaded.push(v); } }, performance: { now: () => now }, setTimeout: (f, ms) => { later.push([ms, f]); return 1; }, clearTimeout() {},
  UtsuSfx: Object.fromEntries(['popupOpen', 'popupClose', 'buttonPress'].map(n => [n, () => heard.push(n)])) };
w.window = w; vm.createContext(w);
vm.runInContext(read('js/ui/world-leave.js'), w); vm.runInContext(read('js/utsuroba-echoes.js'), w);
const L = w.BoohaLeave;

/* the popup */
const pop = () => made.find(e => e.id === 'leave-pop'), button = c => pop().querySelector(c);
let gone = 0, stayed = 0; const options = { onYes: () => { gone += 1; }, onClose: () => { stayed += 1; } };
assert.strictEqual(L.open('nowhere', options), false);
assert.ok(L.ready(true, 'karasuki'), 'walking onto the exit opens it'); L.ready(false, 'karasuki'); assert.deepStrictEqual(loaded, [L.WORLDS.karasuki.scene], 'its picture is loaded early, once');
assert.ok(L.open('karasuki', options)); assert.ok(L.isOpen()); assert.strictEqual(L.open('muenba', options), false, 'one at a time');
assert.strictEqual(pop().role, 'dialog'); assert.strictEqual(El.focused, button('.lv-no'), 'Stay has the focus');
button('.lv-yes').fire('click'); assert.strictEqual(gone, 0, 'the tap that opened it cannot answer it');
now += 500; button('.lv-no').fire('click'); assert.deepStrictEqual([gone, stayed, L.isOpen()], [0, 1, false]);
assert.ok(!L.ready(true), 'after Stay it does not open again under him'); assert.ok(!L.ready(false)); assert.ok(L.ready(true), 'he stepped off and came back');
L.open('utsuroba', options); now += 500; doc.fire('keydown', { key: 'Escape' }); assert.strictEqual(stayed, 2, 'Escape stays');
L.open('muenba', options); now += 500; button('.lv-back').fire('click'); assert.strictEqual(stayed, 3, 'a tap on the dark stays');
L.open('grimmerglen', options); now += 500; button('.lv-yes').fire('click'); button('.lv-yes').fire('click');
assert.deepStrictEqual([gone, L.isOpen()], [0, true], 'the little lights float up first, and the world still waits');
assert.ok(/lv-last/.test(button('.lv-bits').innerHTML) && pop().className.includes('is-going'));
later.sort((a, b) => a[0] - b[0]).splice(0).forEach(([, f]) => f());
assert.deepStrictEqual([gone, stayed, L.isOpen()], [1, 3, false], 'Yes goes, once');
assert.ok(!/scale\(4|lvNear/.test(read('js/ui/world-leave.js')), 'and nothing zooms into the picture');
assert.deepStrictEqual(heard, ['popupOpen', 'popupClose', 'popupOpen', 'popupClose', 'popupOpen', 'popupClose', 'popupOpen', 'buttonPress']);

/* every world has its own, with its pictures, and loads it first */
const css = read('js/ui/world-leave.js');
assert.ok(/\.lv-go button\{min-height:54px/.test(css) && /max-height:430px\)\{[^@]*min-height:48px/.test(css), 'buttons are big enough for a thumb');
assert.ok(css.includes('prefers-reduced-motion:reduce') && css.includes('safe-area-inset-top'));
Object.entries(L.WORLDS).forEach(([id, world]) => {
  [world.scene, world.host].filter(Boolean).forEach(f => assert.ok(fs.existsSync(path.join(root, f)), `${id}: ${f}`));
  assert.ok(world.name && world.jp && world.text.length === 2 && world.yes.length === 2, `${id} speaks both languages`);
  assert.ok(css.includes(`is-${id} .lv-name`), `${id} has its own lettering`);
  const page = read(`${id}.html`), source = read(`js/${id}.js`), at = page.indexOf('<script src="js/ui/world-leave.js">');
  assert.ok(at > 0 && at < page.indexOf(`<script src="js/${id}.js"`), `${id}.html loads it before the world`);
  assert.ok(source.includes(`LEAVE.open('${id}'`) && source.includes(`LEAVE.ready(there, '${id}')`), `${id} asks before it goes`);
});

/* an echo is found: only a new one, and the third says where to go */
const utsuroba = read('js/utsuroba.js'), cut = (a, b) => utsuroba.slice(utsuroba.indexOf(a), utsuroba.indexOf(b, utsuroba.indexOf(a)));
const lit = new Set(), shown = [], ids = ['ks', 'nto', 'cg'];
const ctx = { window: { UTSUROBA_EPISODES: { a: { worldEcho: { motif: 'candy' } } }, UtsurobaEchoes: { show: (e, o) => shown.push([e, o]) } },
  DATA: { readingConvergence: { requiredDrifterIds: ids }, drifters: [...ids, 'bh'].map(id => ({ id, name: id, episodeId: id === 'nto' ? 'a' : id })) },
  currentReadingMode: () => 'start', drifterRestoredThisWeek: d => lit.has(d.id), allRequiredEchoesRestoredThisWeek: () => ids.every(i => lit.has(i)), readUtsuroba: () => ({ flags: {} }),
  showDrifterScene() {}, drifterAction() {}, dialogueLineFor() {}, furiJP: s => s, afterDrifterScene: null };
vm.createContext(ctx);
vm.runInContext(`${cut('let newEchoId', 'function allReadingMemoriesRestored(')}\n${cut('function showThankYouPanel(', '/* ═')}\nthis.thank = (id, isNew) => { newEchoId = isNew ? id : null; afterDrifterScene = null; showThankYouPanel({ id }); if (afterDrifterScene) afterDrifterScene(); };`, ctx);
lit.add('nto'); ctx.thank('nto', true); assert.strictEqual(shown.length, 1);
assert.deepStrictEqual(shown[0][0].map(e => [e.motif, e.lit, e.isNew]), [['lantern', false, false], ['candy', true, true], ['lantern', false, false]]); assert.strictEqual(shown[0][1].gate, null);
ctx.thank('nto', false); lit.add('bh'); ctx.thank('bh', true); assert.strictEqual(shown.length, 1, 'not for a story read again, and not for a Drifter without an echo');
lit.add('ks'); lit.add('cg'); ctx.thank('cg', true); assert.strictEqual(shown.length, 2); assert.strictEqual(shown[1][1].gate.title, 'The Memory Gate');
ctx.thank('cg', false); assert.strictEqual(shown.length, 2, 'all three lit: reading again stays quiet');
const words = w.UtsurobaEchoes.words;
assert.strictEqual(words(shown[0][0]).line, 'nto’s echo. 1 of 3'); assert.ok(/The Memory Gate is open/.test(words(...shown[1]).line)); assert.ok(utsuroba && read('utsuroba.html').includes('js/utsuroba-echoes.js'));
assert.ok(/#echo-found\{[^}]*pointer-events:none/.test(read('js/utsuroba-echoes.js')), 'it never blocks a tap');
['js/karasuki.js', 'js/utsuroba.js'].forEach(f => assert.ok(!/EchoesTracker|echoes-tracker/.test(read(f)), `${f}: no counter on screen`));

console.log('World leave test passed: four worlds ask before they go, Stay stays, and the echoes show only when one is found.');
