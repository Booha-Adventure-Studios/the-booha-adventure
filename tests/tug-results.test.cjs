#!/usr/bin/env node
'use strict';

// Tug-o-War pass 5 (Dec 2026): the Spelling Bee tiebreak (dead centre at
// time up: listen to the word's recording, spell it with the letter tiles,
// a wrong tile is 1 s dizzy, first to spell it wins; Mister Happy spells
// too), the results screen (Beatrix pleased, who won and how, both
// players' stats, new fastest win), and the Tug-o-War in the Happy House
// records.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'tug_o_war.html'), 'utf8');
const js = fs.readFileSync(path.join(root, 'js', 'tug-o-war.js'), 'utf8');
const rules = fs.readFileSync(path.join(root, 'js', 'tug-rules.js'), 'utf8');
const hh = fs.readFileSync(path.join(root, 'happy_house.html'), 'utf8');

// ── Static ──
assert(html.indexOf('<script src="js/core/media-config.js"></script>') > 0 &&
  html.indexOf('<script src="js/core/media-config.js"></script>') < html.indexOf('<script src="js/tug-o-war.js"></script>'), 'audio root from media-config');
assert(!/r2\.dev|https?:\/\/[^'"`]*audio/.test(js), 'no audio host written into the game');
assert(js.includes("class=\"tug-listen\"") && js.includes('tug-tile') && js.includes('tug-slot'), 'LISTEN, tiles and slots');
assert(/\.tug-half\.cpu \.tug-tile/.test(html), "nobody can tap Mister Happy's tiles");
const res = html.slice(html.indexOf('<div id="screen-result"'), html.indexOf('<!-- RECORDS MODAL -->'));
assert(res.includes('bee pleased res-bee') && res.includes('bee-body.webp'), 'pleased Beatrix on the results');
assert(res.includes('id="res-rematch"') && res.includes('id="res-menu"'), 'REMATCH and MENU');
assert(!res.includes('—') && !/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(res + js.slice(js.indexOf('// ─── RESULTS'), js.indexOf('function goToResults'))), 'no em dashes or emoji');
// Happy House records list the Tug-o-War, CLASSMATE never villain.
const tugHH = hh.slice(hh.indexOf('const tug = loadTugRecords();'), hh.indexOf('const statCell'));
assert(hh.includes("const TUG_STORE = 'booha_tug_o_war';") && hh.includes("sectionHead(\"BEATRIX'S TUG-O-WAR\")"), 'Happy House shows the Tug-o-War');
assert(tugHH.includes("'CLASSMATE'") && !/VILLAIN/.test(tugHH), 'Happy House calls the classmate CLASSMATE');
assert(tugHH.includes('escapeHTML(') && !tugHH.includes('—'), 'escaped, no em dashes');

// ── Runtime with a small fake DOM ──
function el(extra) {
  const cls = new Set(); const ls = {}; const kids = {}; const lists = {}; const attrs = {};
  const e = Object.assign({
    style: { setProperty(k, v) { this[k] = v; } }, dataset: {}, textContent: '', innerHTML: '', offsetWidth: 1,
    get className() { return [...cls].join(' '); }, set className(v) { cls.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => cls.add(c)); },
    classList: { add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)), toggle: (c, on) => { if (on === undefined) on = !cls.has(c); on ? cls.add(c) : cls.delete(c); return on; }, contains: c => cls.has(c) },
    getAttribute: k => attrs[k] ?? null, setAttribute: (k, v) => { attrs[k] = String(v); },
    addEventListener: (t, f) => { (ls[t] = ls[t] || []).push(f); },
    fire(t) { const ev = { pointerType: 'touch', button: 0, preventDefault() {}, stopPropagation() {} }; (ls[t] || []).forEach(f => f(ev)); },
    querySelector: sel => (kids[sel] = kids[sel] || el()),
    querySelectorAll: sel => {
      if (!lists[sel]) {
        const n = sel === '.tug-ans' ? 4 : sel === '.tug-pips i' ? 3 : sel === 'div' ? 2 : (sel === '.tug-tile' || sel === '.tug-slot') ? 10 : 0;
        lists[sel] = Array.from({ length: n }, (_, i) => { const k = el(); k.dataset.i = String(i); return k; });
      }
      return sel === '.tug-ans.wrong' ? (lists['.tug-ans'] || []).filter(b => b.classList.contains('wrong')) : lists[sel];
    },
  }, extra || {});
  return e;
}
const els = {}; const get = (id) => (els[id] = els[id] || el());
let notchList = [];
get('tug-notches').querySelectorAll = () => notchList;
const store = { booha_first_name: 'Hana' };
const cardsJson = { cards: ['bag', 'bed', 'back', 'bat', 'cat', 'cake', 'snow', 'sled'].map((w, i) => ({ en: w, jp: 'j' + i, hira: 'h' + i, mp3: w + '.mp3' })) };
let now = 0; let timers = []; let tid = 0;
const box = {
  document: {
    getElementById: get, querySelector: () => null,
    querySelectorAll: (sel) => sel === '#tug-notches .tug-notch' ? notchList : [],
    addEventListener: (t, f) => { if (t === 'DOMContentLoaded') box._ready = f; },
  },
  localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
  fetch: async () => ({ ok: true, json: async () => cardsJson }),
  performance: { now: () => now },
  setTimeout: (f, ms) => { const id = ++tid; timers.push({ id, at: now + (ms || 0), f }); return id; },
  clearTimeout: (id) => { timers = timers.filter(t => t.id !== id); },
  setInterval: (f, ms) => { const id = ++tid; const rep = () => { f(); timers.push({ id, at: now + ms, f: rep }); }; timers.push({ id, at: now + ms, f: rep }); return id; },
  clearInterval: (id) => { timers = timers.filter(t => t.id !== id); },
  console, Math, Date, JSON, String, Number, Array, Object, Promise,
  Audio: class { play() { box.wordPlays = (box.wordPlays || []).concat(this.src); return Promise.resolve(); } pause() {} constructor(u) { this.src = u; } },
  BOOHA_MEDIA: { audioRoot: 'https://audio.example' },
};
box.window = box; box.window.PointerEvent = function () {};
vm.createContext(box);
vm.runInContext(rules, box);
vm.runInContext(js + '\n;this.__api = { STATE, GAME, startDuel, onAnswer };', box);
box._ready();
const { STATE, GAME } = box.__api;
const R = box.TugRules;
const advance = (ms) => { const end = now + ms; for (;;) { timers.sort((a, b) => a.at - b.at); if (!timers.length || timers[0].at > end) break; const t = timers.shift(); now = t.at; t.f(); } now = end; };
const tick = () => new Promise(r => setImmediate(r));
const half = (who) => get('half-' + who);
const btn = (who, i) => half(who).querySelectorAll('.tug-ans')[i];
const card = () => R.currentCard(STATE.match);
const tapRight = (who) => btn(who, card().answer).fire('pointerdown');
const tapWrong = (who) => btn(who, (card().answer + 1) % 4).fire('pointerdown');
const plainDeck = () => { STATE.match.deck.forEach(c => { c.honey = false; }); };
async function start(vsCpu) {
  STATE.vsCpu = !!vsCpu;
  await box.__api.startDuel(); await tick();
  plainDeck();
  box.__api.GAME.shownId = card().id;
}
const COUNTDOWN = 300 + 4 * 700;


(async () => {
  const tile = (who, i) => half(who).querySelectorAll('.tug-tile')[i];
  const tileFor = (who, letter, skip) => { const t = STATE.match.tiebreak; return t.tiles.findIndex((l, i) => l === letter && !(skip || []).includes(i) && !tile(who, i).classList.contains('used')); };
  async function toTiebreak(vsCpu) {
    await start(vsCpu);
    advance(COUNTDOWN);
    // jump the clock to its last moment, before anyone (even Mister Happy) answers
    GAME.startAt = now - R.ROUND_MS + 100;
    advance(400);
  }

  // ── 2 players: the Spelling Bee ──
  box.wordPlays = [];
  await toTiebreak(false);
  const t = STATE.match.tiebreak;
  assert(t && t.word && !t.sudden, 'dead centre with a spellable week: Spelling Bee');
  assert.strictEqual(half('p1').querySelector('[data-el="main"]').textContent, 'SPELLING BEE!', 'announced on both halves');
  assert(half('p2').classList.contains('sudden'));
  advance(1900);
  assert(half('p1').classList.contains('spelling') && half('p2').classList.contains('spelling'), 'both halves spell');
  assert.strictEqual(half('p1').querySelector('[data-el="hint"]').textContent, 'ヒント：' + t.jp, 'Japanese hint');
  assert(box.wordPlays.length === 1 && box.wordPlays[0] === `https://audio.example/dec/pre_boo/vocab/${t.mp3}`.replace('/dec/', '/' + ({ january: 'jan', february: 'feb', march: 'mar', april: 'apr', may: 'may', june: 'jun', july: 'jul', august: 'aug', september: 'sep', october: 'oct', november: 'nov', december: 'dec' })[['january','february','march','april','may','june','july','august','september','october','november','december'][new Date().getMonth()]] + '/'), 'the word plays from its recording');
  half('p2').querySelector('[data-el="listen"]').fire('pointerdown');
  assert.strictEqual(box.wordPlays.length, 2, 'LISTEN plays it again');
  // a wrong tile: dizzy, no sting
  const wrongI = t.tiles.findIndex(l => l !== t.word[0]);
  tile('p2', wrongI).fire('pointerdown');
  assert(half('p2').classList.contains('dizzy') && !STATE.match.p2.out, 'a wrong letter is dizzy, never a sting');
  tile('p2', tileFor('p2', t.word[0])).fire('pointerdown');
  assert.strictEqual(t.progress.p2, 0, 'dizzy: tiles do nothing for 1 s');
  // the host spells it
  for (let k = 0; k < t.word.length; k++) {
    const i = tileFor('p1', t.word[k]);
    tile('p1', i).fire('pointerdown');
    if (k < t.word.length - 1) {
      assert(tile('p1', i).classList.contains('used'), 'a used tile greys out');
      assert.strictEqual(t.progress.p1, k + 1, 'next slot filled');
    }
  }
  assert(STATE.match.over && STATE.match.winner === 'p1' && STATE.match.reason === 'spelled', 'first to spell it wins');
  advance(2300);
  assert.strictEqual(get('res-title').textContent, 'HANA WINS!');
  assert(get('res-how').innerHTML.includes(`SPELLED &quot;${t.word.toUpperCase()}&quot; FIRST`), 'results say how (escaped)');
  let rec = JSON.parse(store.booha_tug_o_war);
  assert.strictEqual(rec.recentRuns[0].reason, 'spelled');

  // ── Mister Happy spells too ──
  STATE.difficulty = 'sleepy';
  await toTiebreak(true);
  advance(1900);
  assert(half('p2').classList.contains('cpu') && half('p2').classList.contains('spelling'));
  advance(20000);
  assert(STATE.match.over && STATE.match.winner === 'p2' && STATE.match.reason === 'spelled', 'Mister Happy finishes the word if nobody else does');
  advance(2300);
  assert.strictEqual(get('res-title').textContent, 'MISTER HAPPY WINS!');
  assert(get('res-title').classList.contains('p2'));

  // ── results: stats, OUT, new fastest win ──
  await start(false);
  advance(COUNTDOWN);
  for (let i = 0; i < 5; i++) { tapRight('p1'); advance(300); }
  advance(2300);
  assert(get('res-how').innerHTML.includes('PULLED VILLAIN OVER THE LINE'));
  assert(get('res-card-p1').innerHTML.includes('<b>5</b>right'), 'host stats');
  assert(get('res-card-p1').classList.contains('winner'));
  assert(get('res-card-p2').innerHTML.includes('悪役 VILLAIN'), 'the villain in the game results');
  const first = get('res-new').innerHTML;
  await start(false);
  advance(COUNTDOWN);
  for (let i = 0; i < 5; i++) { tapRight('p1'); advance(285); }
  advance(2300);
  assert.strictEqual(first, '', 'the first pulled win is not called a record');
  assert(STATE.match.endMs < JSON.parse(store.booha_tug_o_war).recentRuns[1].timeMs, 'this win was faster');
  assert(get('res-new').innerHTML.includes('NEW FASTEST WIN'), 'a faster win is a new record');
  // a slower win is not
  await start(false);
  advance(COUNTDOWN);
  for (let i = 0; i < 5; i++) { advance(2000); tapRight('p1'); advance(300); }
  advance(2300);
  assert.strictEqual(get('res-new').innerHTML, '', 'a slower win is not a record');
  await start(false);
  advance(COUNTDOWN);
  tapWrong('p1'); advance(1000); tapWrong('p1'); advance(1000); tapWrong('p1');
  advance(2300);
  assert(get('res-card-p1').innerHTML.includes('STUNG! OUT'), 'OUT shown on the results');
  assert(get('res-how').innerHTML.includes('BEATRIX STUNG HANA'));
  // REMATCH from the results starts a fresh duel
  const oldSeed = STATE.seed;
  get('res-rematch').fire('pointerdown'); await tick();
  assert(STATE.seed !== oldSeed && !STATE.match.over, 'REMATCH deals a fresh duel');

  console.log('Tug-o-War results test passed: Spelling Bee (listen, tiles, dizzy, Mister Happy), results, Happy House records.');
})().catch(e => { console.error(e); process.exit(1); });
