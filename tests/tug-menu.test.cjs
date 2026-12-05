#!/usr/bin/env node
'use strict';

// Tug-o-War pass 2 (Dec 2026): the page, carnival menu with the cabinet and
// Beatrix, setup (this week's vocab, Mister Happy's speed), HOW TO, records,
// and the Happy House cabinet opens it. The menu says CLASSMATE (never
// villain); no em dashes or emoji in menu copy; taps count on touch-down.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('tug_o_war.html');
const js = read('js/tug-o-war.js');
const rules = read('js/tug-rules.js');
const between = (a, b) => { const i = html.indexOf(a); assert(i >= 0, `missing ${a}`); return html.slice(i, html.indexOf(b, i)); };

// ── Page ──
assert(html.includes('<script src="./js/token.js"></script>'), 'token gate');
assert(html.includes('href="/the-booha-adventure/manifest.json"'), 'PWA manifest');
for (const [, css] of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
  assert(!/<style\b/i.test(css), 'a nested style tag breaks CSS parsing and can swallow the palette');
}
assert(html.includes('family=Dela+Gothic+One') && html.includes('family=Mochiy+Pop+One') && html.includes('family=Baloo+2'), 'pop fonts');
const iRules = html.indexOf('<script src="js/tug-rules.js"></script>');
const iGame = html.indexOf('<script src="js/tug-o-war.js"></script>');
assert(iRules > 0 && iRules < iGame, 'rules load before the game');
assert(!/onclick=/.test(html), 'buttons are wired with touch-down taps, not onclick');
assert(!/aspect-ratio/.test(html), 'no aspect-ratio (older classroom iPads)');
assert(!/liar|Liar|LIAR|lm-/.test(html.replace(/shared with the Snap Test and the Liar Machine/, '')), 'no Liar Machine leftovers');
assert(html.includes('id="iris"') && /#iris\.close/.test(html), 'stained-glass iris');
assert(/prefers-reduced-motion/.test(html), 'reduced motion respected');

// ── Menu ──
const title = between('<div id="screen-title"', '<!-- HOW TO -->');
assert(title.includes('assets/happy_house/tug-o-war_machine.webp'), 'the cabinet is on the menu');
assert(title.includes('tug-o-war/bee-body.webp') && title.includes('tug-o-war/bee-wings.webp'), 'Beatrix (body and wings) is on the menu');
assert(title.includes('NO MASHING!') && title.includes('ちゃんと こたえてね'), "Beatrix's warning");
assert(title.includes("BEATRIX'S") && title.includes('TUG‑O</span><span class="title-war">‑WAR!') && title.includes('ベアトリクスの つなひき'), 'title with non-breaking hyphens');
assert(title.includes('vs MISTER HAPPY') && title.includes('id="menu-cpu"'), '1-player button');
assert(title.includes('vs CLASSMATE') && title.includes('id="menu-2p"'), '2-player button says CLASSMATE');
assert(!/VILLAIN|悪役/.test(title), 'the menu never says villain');
assert(title.includes('id="host-name"'), 'HOST pill');
assert(/\.candy:active[^{]*\{[^}]*translateY/.test(html), 'candy buttons sink when pressed');
assert(/@keyframes wingBuzz/.test(html), "Beatrix's wings buzz");

const howto = between('<div id="screen-howto"', '<!-- SETUP -->');
['5', '3', 'OUT', 'Honey', 'Dizzy'].forEach(w => assert(howto.includes(w), `HOW TO explains ${w}`));
const setup = between('<div id="screen-setup"', '<!-- RECORDS MODAL -->');
assert(setup.includes("THIS WEEK'S VOCAB") && !/data-val="sentences"|data-val="questions"/.test(setup), 'vocab only');
['pb', 'br', 'bc', 'sleepy', 'alert', 'genius'].forEach(v => assert(setup.includes(`data-val="${v}"`), `setup has ${v}`));
assert(setup.includes('MISTER HAPPY IS'), 'difficulty names Mister Happy');

const menuCopy = between('<div id="screen-title"', '<div id="tug-toast"');
assert(!menuCopy.includes('—'), 'no em dashes in menu copy');
assert(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(menuCopy), 'no emoji in menu copy');
assert(!/—/.test(js.match(/toast\([^)]*\)/g).join('')), 'no em dashes in toasts');

// ── Happy House and the service worker ──
const hh = read('happy_house.html');
const cab = hh.slice(hh.indexOf('if (scene.tugOWarMachine)'), hh.indexOf('hotspotLayer.appendChild(img);', hh.indexOf('if (scene.tugOWarMachine)')));
assert(cab.includes("cabinetButton(img, \"Play Beatrix's Tug-o-War\", 'tug_o_war.html')") &&
  /function cabinetButton\(img, label, page\)[\s\S]*?window\.location\.href = page;/.test(hh), 'the cabinet opens the Tug-o-War');
const cabCss = hh.slice(hh.indexOf('.hh-obj.tug-o-war-machine {'), hh.indexOf('}', hh.indexOf('.hh-obj.tug-o-war-machine {')));
assert(!/pointer-events:\s*none/.test(cabCss), 'the cabinet can be tapped');
const sw = read('sw.js');
assert(sw.includes('`${BASE}/tug_o_war.html`,'), 'page precached');
assert(js.includes("localStorage.setItem('hh_return_scene', 'game-room')"), 'X returns to the game room');

// ── Runtime: records, the load guard, setup ──
function el() {
  const cls = new Set(); const ls = {};
  return {
    style: { setProperty() {} }, dataset: {}, textContent: '', innerHTML: '', offsetWidth: 1,
    getAttribute: () => null, setAttribute() {}, querySelector: () => el(),
    classList: { add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)), contains: c => cls.has(c) },
    addEventListener: (t, f) => { (ls[t] = ls[t] || []).push(f); },
    fire(t, extra) { const e = Object.assign({ pointerType: 'touch', button: 0, preventDefault() {}, stopPropagation() {} }, extra); (ls[t] || []).forEach(f => f(e)); },
    querySelectorAll: () => [],
  };
}
const els = {}; const get = (id) => (els[id] = els[id] || el());
const store = { booha_first_name: 'Hana' };
let fetches = 0, resolveFetch = null;
const vocab = { cards: ['bag', 'bed', 'back', 'bat', 'cat', 'cake'].map((w, i) => ({ en: w, jp: 'j' + i, mp3: w + '.mp3' })) };
const box = {
  document: { getElementById: get, querySelectorAll: () => [], querySelector: () => null, addEventListener: (t, f) => { if (t === 'DOMContentLoaded') box._ready = f; } },
  localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
  fetch: () => { fetches++; return new Promise(r => { resolveFetch = () => r({ ok: true, json: async () => vocab }); }); },
  setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, performance: { now: () => 0 }, console, Math, Date, JSON, String, Number, Array, Object, Promise,
};
box.window = box; box.window.PointerEvent = function () {};
vm.createContext(box);
vm.runInContext(rules, box);
vm.runInContext(js + '\n;this.__api = { STATE, recordDuel, loadRecords, renderRecords, startDuel, enterSetup, renderHostPill };', box);
box._ready();
const api = box.__api;

(async () => {
  // A second START while the cards load is ignored; then the match is built.
  get('setup-start').fire('pointerdown');
  get('setup-start').fire('pointerdown');
  assert.strictEqual(fetches, 1, 'one load at a time');
  resolveFetch();
  await new Promise(r => setImmediate(r));
  assert(api.STATE.match && api.STATE.match.deck.length === box.TugRules.DECK_SIZE, 'START builds the match from the week');
  assert.strictEqual(api.STATE.match.p1.name, 'HANA');
  assert.strictEqual(api.STATE.match.p2.name, 'VILLAIN', 'in the game the classmate is the villain');
  // A keyboard click with no touch before it still activates; a click after a touch does not double up.
  get('menu-records').fire('click');
  assert(get('records-modal').classList.contains('open'), 'keyboard activation opens records');

  // 1-player: the opponent is Mister Happy, the setup shows his speed.
  api.STATE.vsCpu = true; api.enterSetup();
  assert.strictEqual(get('difficulty-setup-block').style.display, '', 'speed shown for 1 player');
  api.STATE.vsCpu = false; api.enterSetup();
  assert.strictEqual(get('difficulty-setup-block').style.display, 'none', 'no speed for 2 players');

  // Records: wins, losses, fastest pulled win, best streak, stings, CLASSMATE.
  const m = (winner, reason, endMs, p1) => ({ winner, reason, endMs,
    p1: Object.assign({ name: 'HANA', right: 5, wrong: 1, out: false, bestStreak: 3 }, p1 || {}),
    p2: { name: 'VILLAIN', right: 2, wrong: 3, out: winner === 'p1' && reason === 'stung' } });
  api.recordDuel(m('p1', 'pulled', 42000), false, 'pb');
  api.recordDuel(m('p1', 'pulled', 31000, { bestStreak: 6 }), true, 'pb');
  api.recordDuel(m('p2', 'stung', 12000, { out: true }), false, 'pb');
  api.recordDuel(m('p1', 'time', 9000), false, 'pb');
  const rec = api.loadRecords();
  assert.strictEqual(rec.totalDuels, 4); assert.strictEqual(rec.p1Wins, 3); assert.strictEqual(rec.p2Wins, 1);
  assert.strictEqual(rec.fastestWinMs, 31000, 'fastest win counts pulled wins only');
  assert.strictEqual(rec.bestStreak, 6); assert.strictEqual(rec.stings, 1);
  assert.strictEqual(rec.recentRuns[0].reason, 'time');
  assert.strictEqual(rec.recentRuns[3].p2.name, 'CLASSMATE', 'records call the classmate CLASSMATE');
  assert.strictEqual(rec.recentRuns[2].p2.name, 'MISTER HAPPY');
  for (let i = 0; i < 30; i++) api.recordDuel(m('p1', 'pulled', 50000), false, 'pb');
  assert.strictEqual(api.loadRecords().recentRuns.length, 20, 'recent duels capped at 20');
  api.renderRecords();
  const out = get('records-content').innerHTML;
  assert(out.includes('31.0s') && out.includes('HANA WINS') && out.includes('STUNG'), 'records render');
  assert(!/VILLAIN/.test(out), 'records never say villain');
  // A name is escaped.
  store.booha_first_name = '<b>x';
  api.renderRecords();
  assert(!get('records-content').innerHTML.includes('<b>x'), 'names are escaped');

  console.log('Tug-o-War menu test passed: page, cabinet and Beatrix, CLASSMATE, vocab setup, HOW TO, records, Happy House link.');
})().catch(e => { console.error(e); process.exit(1); });
