#!/usr/bin/env node
'use strict';

// The waiting screen and the turn-your-phone screens (js/ui/world-screens.js),
// run with a small stand-in page.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

class El {
  constructor(tag) {
    this.tag = tag; this.kids = {}; this.on = {}; this.attrs = {}; this.innerHTML = ''; this.textContent = ''; this.offsetWidth = 1; this.children = [];
    const set = new Set();
    this.classList = { add: (...c) => c.forEach(x => set.add(x)), remove: c => set.delete(c), contains: c => set.has(c) };
  }
  querySelector(s) { return s === '.bs-go' ? this.kids[s] || null : (this.kids[s] = this.kids[s] || new El()); }
  addEventListener(t, f) { this.on[t] = f; }
  setAttribute(k, v) { this.attrs[k] = v; } getAttribute(k) { return this.attrs[k] || null; }
  appendChild(e) { e.parent = this; this.children.push(e); if (e.className === 'bs-go') { this.go = e; } return e; }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(e => e !== this); }
}

function page(file, checking = true) {
  const html = new El('html'), timers = new Map(); let id = 0;
  if (checking) html.classList.add('token-checking');
  const w = { location: { pathname: `/the-booha-adventure/${file}` }, MutationObserver: class { constructor(f) { w.watch = f; } observe() {} disconnect() {} }, addEventListener() {}, removeEventListener() {}, getComputedStyle: () => ({ visibility: 'visible' }),
    setTimeout: (fn, ms) => { timers.set(++id, { fn, ms }); return id; }, clearTimeout: n => timers.delete(n),
    document: { documentElement: html, head: new El('head'), createElement: t => new El(t), currentScript: { src: 'https://x.test/the-booha-adventure/js/ui/world-screens.js?v=1' } } };
  vm.runInNewContext(read('js/ui/world-screens.js'), { window: w });
  return { w, wait: w.BoohaWait, unlock() { html.classList.remove('token-checking'); w.watch(); }, screen: () => html.children.find(e => e.id === 'booha-wait'),
    run(ms) { for (const [n, t] of [...timers]) if (t.ms === ms) { timers.delete(n); t.fn(); } } };
}
const note = p => p.screen().querySelector('.bs-note').innerHTML;

/* every page gets its own world */
for (const [file, world] of [['karasuki.html', 'karasuki'], ['utsuroba-profile.html', 'utsuroba'], ['muenba.html', 'muenba'], ['grimmerglen-profile.html', 'grimmerglen'],
  ['millersburg.html', 'millersburg'], ['akiya.html', 'akiya'], ['happy_house.html', 'happy'], ['talk-time-house.html', 'talk'], ['booha_blocks.html', 'arcade'],
  ['booha-dash/play.html', 'arcade'], ['index.html', 'home'], ['maze.html', 'home'], ['curriculum/br/games-index.html', 'home']]) {
  const p = page(file);
  assert.strictEqual(p.screen(), undefined, 'a quick check shows nothing');
  p.run(250);
  assert.ok(p.screen().classList.contains(`bs-${world}`), `${file} waits in ${world}`);
}
const { WORLDS } = page('index.html').wait;
for (const [id, w] of Object.entries(WORLDS)) {
  for (const pic of [w.pic, w.turnPic].filter(Boolean)) assert.ok(fs.existsSync(path.join(root, 'assets/img', `${pic}.webp`)), `${id}: ${pic}`);
  for (const [en, jp] of [...w.lines, w.turn]) {
    assert.ok(en && jp, id);
    assert.ok(!/[一-龯]/.test(jp.replace(/\{[^}]+\}/g, '')), `${id}: every kanji has its reading`);
  }
}

/* the check, then the save */
let p = page('utsuroba.html');
p.run(250);
assert.match(note(p), /Loading your adventure…/);
p.run(5000);
assert.match(note(p), /Wi-Fi is slow/, 'a long wait says why');
p.w.watch();
assert.ok(p.wait.isOpen(), 'another class changing does not close it');
p.wait.hold('sync'); p.unlock();
assert.ok(p.wait.isOpen(), 'the end of the check does not uncover a restore');
p.wait.release('sync');
assert.ok(!p.wait.isOpen() && p.screen().classList.contains('is-going'), 'then it fades');
p.run(450);
assert.strictEqual(p.screen(), undefined, 'and is gone');

p = page('muenba.html');
p.unlock(); p.run(250);
assert.strictEqual(p.screen(), undefined, 'a check done in time never opens it');
assert.strictEqual(page('muenba-profile.html', false).screen(), undefined, 'a page that is not hidden is not covered');

/* it cannot go on */
let tries = 0;
p.wait.hold('sync');
p.wait.stop({ en: 'No.', jp: 'だめ。', noteEn: 'a', noteJp: 'b', button: ['Try again', 'もういちど'], onTap: () => { tries++; } });
const go = p.screen().querySelector('.bs-words').go;
go.on.click();
assert.strictEqual(tries, 1);
p.wait.release('sync');
assert.ok(!p.wait.isOpen(), 'a retry that works lets go');

/* turning */
const gate = new El('div');
p.w.BoohaTurn.dress(gate, 'muenba', { fade: true });
assert.strictEqual(gate.querySelector('.bs-big').textContent, 'Turn me!');
p.w.BoohaTurn.face(gate, 'up');
assert.strictEqual(gate.querySelector('.bs-big').textContent, 'Stand me up!', "Muenba's cards are read upright");
for (const [file, id] of [['maze.html', 'rotateOverlay'], ['booha_invaders.html', 'rotateOverlay'], ['happy_house.html', 'hh-rotate'], ['talk-time-house.html', 'th-rotate'], ['booha_destruction.html', 'rotateCard'], ['millersburg.html', 'mb-turn']])
  assert.ok(read(file).includes(`BoohaTurn.dress(document.getElementById('${id}')`), file);
for (const world of ['utsuroba', 'muenba', 'grimmerglen']) {
  assert.match(read(`js/${world}.js`), new RegExp(`BoohaTurn\\?\\.dress\\(\\w+, '${world}', \\{ fade: true \\}\\)`));
  const html = read(`${world}.html`);
  assert.ok(html.indexOf('js/ui/world-screens.js') > 0 && html.indexOf('js/ui/world-screens.js') < html.indexOf(`js/${world}.js`), `${world}: loaded before the world`);
}

/* wiring */
const token = read('js/token.js'), sync = read('js/sync-client.js');
assert.match(token, /ui\/world-screens\.js/);
assert.match(sync, /BoohaWait\.hold\('sync'\)/);
assert.match(sync, /Restoring your adventure/, 'the plain card stays for when the file did not load');
assert.match(read('sw.js'), /js\/ui\/world-screens\.js`/, 'kept for offline');
console.log('PASS world screens: ten worlds wait and turn');
