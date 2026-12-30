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

function page(file, checking = true, options = {}) {
  const html = new El('html'), timers = new Map(); let id = 0;
  if (checking) html.classList.add('token-checking');
  const w = { location: { pathname: `/the-booha-adventure/${file}`, search: options.search || '' }, CALENDAR: { getTodayKey: () => options.date || '2027-04-01' }, MutationObserver: class { constructor(f) { w.watch = f; } observe() {} disconnect() {} }, addEventListener() {}, removeEventListener() {}, getComputedStyle: () => ({ visibility: 'visible' }),
    setTimeout: (fn, ms) => { timers.set(++id, { fn, ms }); return id; }, clearTimeout: n => timers.delete(n),
    document: { documentElement: html, head: new El('head'), createElement: t => new El(t), currentScript: { src: 'https://x.test/the-booha-adventure/js/ui/world-screens.js?v=1' } } };
  const context = vm.createContext({ window: w, URLSearchParams });
  if (!options.noSeason) {
    for (const file of ['booha-skins', 'intro-config', 'seasonal-backgrounds']) vm.runInContext(read(`js/core/${file}.js`), context);
  }
  vm.runInContext(read('js/ui/world-screens.js'), context);
  return { w, wait: w.BoohaWait, unlock() { html.classList.remove('token-checking'); w.watch(); }, screen: () => html.children.find(e => e.id === 'booha-wait'),
    run(ms) { for (const [n, t] of [...timers]) if (t.ms === ms) { timers.delete(n); t.fn(); } } };
}
const note = p => p.screen().querySelector('.bs-note').innerHTML;

/* every page gets its own world */
for (const [file, world] of [['karasuki.html', 'karasuki'], ['utsuroba-profile.html', 'utsuroba'], ['muenba.html', 'muenba'], ['grimmerglen-profile.html', 'grimmerglen'],
  ['millersburg.html', 'millersburg'], ['akiya.html', 'akiya'], ['happy_house.html', 'happy'], ['talk-time-house.html', 'talk'], ['booha_blocks.html', 'arcade'],
  ['booha-dash/play.html', 'arcade'], ['index.html', 'home'], ['maze.html', 'maze'], ['curriculum/br/games-index.html', 'home']]) {
  const p = page(file);
  assert.strictEqual(p.screen(), undefined, 'a quick check shows nothing');
  p.run(250);
  assert.ok(p.screen().classList.contains(`bs-${world}`), `${file} waits in ${world}`);
}
const { WORLDS } = page('index.html').wait;
for (const [id, w] of Object.entries(WORLDS)) {
  for (const date of ['2026-10-31', '2026-11-15', '2026-12-24', '2026-12-29', '2027-01-06', '2027-01-20', '2027-02-04', '2027-04-01']) {
    const p = page('index.html', false, { date });
    for (const turning of [false, true]) {
      const art = p.wait.artwork(id, turning);
      assert.ok(fs.existsSync(path.join(root, art.src)), `${id}/${date}: ${art.src}`);
      assert.ok(fs.existsSync(path.join(root, art.fallback)), `${id}: fallback ${art.fallback}`);
    }
  }
  for (const [en, jp] of [...w.lines, w.turn]) {
    assert.ok(en && jp, id);
    assert.ok(!/[一-龯]/.test(jp.replace(/\{[^}]+\}/g, '')), `${id}: every kanji has its reading`);
  }
}

/* Each transition follows its world column and existing seasonal fallback. */
const art = (id, date, turning = false, search = '') => page('index.html', false, { date, search }).wait.artwork(id, turning);
assert.strictEqual(art('millersburg', '2026-12-24').src, 'assets/intro/christmas/millersburg.webp');
assert.strictEqual(art('millersburg', '2026-12-29').src, 'assets/intro/winter/millersburg.webp');
assert.strictEqual(art('karasuki', '2026-12-29').src, 'assets/img/seasonal/new-year/karasuki/room_01.webp');
assert.strictEqual(art('maze', '2027-01-20', true).src, 'assets/intro/christmas/maze.webp');
assert.strictEqual(art('maze', '2027-02-04').src, 'assets/intro/winter/maze.webp');
for (const id of ['utsuroba', 'muenba', 'akiya']) {
  assert.strictEqual(art(id, '2026-12-24').src, `assets/intro/default/${id}.webp`);
  assert.strictEqual(art(id, '2027-01-06').src, `assets/intro/new-year/${id}.webp`);
}
assert.strictEqual(art('happy', '2026-12-24', true).src, 'assets/intro/christmas/happy-house-inside.webp');
assert.strictEqual(art('happy', '2026-12-24', true).bits, 'dust');
assert.strictEqual(art('happy', '2026-12-24').bits, 'snow');
assert.strictEqual(art('talk', '2027-01-06').src, 'assets/intro/christmas/talk-time-house.webp');
assert.strictEqual(art('grimmerglen', '2026-12-24', false, '?intro-season=default').src, 'assets/intro/default/grimmerglen.webp');
assert.strictEqual(art('millersburg', '2026-12-24', false, '?look=winter').src, 'assets/intro/winter/millersburg.webp');
assert.strictEqual(art('millersburg', '2026-12-24', false, '?look=default').bits, 'leaf');
assert.ok(Math.abs(art('millersburg', '2026-12-24').x - .24) < .001, 'portrait keeps the actual town sign');
assert.strictEqual(page('maze.html', false, { noSeason: true }).wait.artwork('maze').src, 'assets/intro/default/maze.webp');
const scene = page('millersburg.html', true, { date: '2026-12-29' });
scene.run(250);
const picture = scene.screen().querySelector('.bs-pic');
assert.match(picture.getAttribute('src'), /assets\/intro\/winter\/millersburg.webp$/);
assert.doesNotMatch(scene.screen().innerHTML, /<svg|bs-who/, 'town sign and scenery are the artwork');
picture.on.error();
assert.match(picture.getAttribute('src'), /assets\/intro\/default\/millersburg.webp$/);

/* the check, then the save */
let p = page('utsuroba.html');
p.run(250);
assert.match(note(p), /Loading your adventure…/);
p.run(5000);
assert.match(note(p), /Wi-Fi is slow/, 'a long wait says why');
p.w.watch();
assert.ok(p.wait.isOpen(), 'another class changing does not close it');
p.wait.hold('sync');
assert.match(note(p), /Restoring your adventure…/);
p.unlock();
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

/* A cached Maze page still requests the original home prompt id. */
const mazePage = page('maze.html', false, { date: '2026-12-24' });
const oldMazeGate = new El('div');
mazePage.w.BoohaTurn.dress(oldMazeGate, 'home');
mazePage.run(300);
assert.match(oldMazeGate.querySelector('.bs-pic').getAttribute('src'), /assets\/intro\/christmas\/maze.webp$/);
assert.ok(oldMazeGate.classList.contains('bs-maze'));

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
console.log('PASS world screens: world-specific seasonal art, fallbacks, waiting and turning');
