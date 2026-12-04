#!/usr/bin/env node
'use strict';

// Tug-o-War review fixes (Dec 2026):
// 1. In 1-player, Mister Happy's buttons and tiles are disabled and out of
//    the tab order, and no tap, click or key on his half counts.
// 2. A last-second pull that ties the rope can't reopen play during the
//    tiebreak call (one transition at a time).
// 3. A START / REMATCH still loading is cancelled by leaving the screen or
//    changing a choice, and the match uses the choices it was started with.
// 4. "This week's vocab" is this curriculum week's 15 cards, not the month.
// 5. The Happy House cabinet can be reached and opened by keyboard.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'tug_o_war.html'), 'utf8');
const js = fs.readFileSync(path.join(root, 'js', 'tug-o-war.js'), 'utf8');
const rules = fs.readFileSync(path.join(root, 'js', 'tug-rules.js'), 'utf8');
const hh = fs.readFileSync(path.join(root, 'happy_house.html'), 'utf8');

// 5. Happy House cabinets: focusable buttons with Enter / Space (all three).
const helper = hh.slice(hh.indexOf('function cabinetButton('), hh.indexOf('// Game room: liar machine PNG'));
assert(/img\.tabIndex = 0;/.test(helper) && /setAttribute\('role', 'button'\)/.test(helper) && /aria-label/.test(helper), 'cabinets are focusable buttons');
assert(/addEventListener\('keydown'/.test(helper) && /'Enter'/.test(helper) && /' '/.test(helper), 'Enter or Space opens the game');
assert(hh.includes(`cabinetButton(img, "Play Beatrix's Tug-o-War", 'tug_o_war.html');`), 'the Tug-o-War cabinet');
assert(hh.includes("cabinetButton(img, 'Play the Liar Machine', 'liar_machine.html');"), 'the Liar Machine cabinet');
assert(hh.includes(`cabinetButton(img, "Play Mister Happy's Snap Test", 'mister_happys_snap.html');`), 'the Snap Test cabinet');
assert(/\.hh-obj\.tug-o-war-machine:focus-visible/.test(hh) && /\.hh-obj\.liar-machine:focus-visible/.test(hh) && /\.hh-obj\.snap-machine:focus-visible/.test(hh), 'a visible focus ring on each');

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
const fetchUrls = []; const pending = [];
const cardsJson = { cards: ['bag', 'bed', 'back', 'bat', 'cat', 'cake', 'snow', 'sled'].map((w, i) => ({ en: w, jp: 'j' + i, hira: 'h' + i, mp3: w + '.mp3' })) };
let now = 0; let timers = []; let tid = 0;
const box = {
  document: {
    getElementById: get, querySelector: () => null,
    querySelectorAll: (sel) => sel === '#tug-notches .tug-notch' ? notchList : [],
    addEventListener: (t, f) => { if (t === 'DOMContentLoaded') box._ready = f; },
  },
  localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
  fetch: (url) => { fetchUrls.push(url); if (box.holdFetch) return new Promise(r => { pending.push(() => r({ ok: true, json: async () => box.json || cardsJson })); }); return Promise.resolve({ ok: true, json: async () => box.json || cardsJson }); },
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
  // ── 4. this week's 15 cards ──
  const month = { cards: Array.from({ length: 60 }, (_, i) => ({ en: 'word' + String.fromCharCode(97 + (i % 26)) + i, jp: 'j' + i, mp3: 'w' + i + '.mp3' })) };
  box.json = month;
  box.CALENDAR = { getCurrentCurriculumWeek: () => ({ monthSlug: 'december', weekNumber: 2 }) };
  await start(false);
  assert(fetchUrls[fetchUrls.length - 1].endsWith('content/pb/december/vocab.json'));
  assert.strictEqual(STATE.cards.length, 15, "15 cards: this week's");
  assert.deepStrictEqual(STATE.cards.map(c => c.jp), month.cards.slice(15, 30).map(c => c.jp), 'week 2 is cards 16 to 30');
  STATE.match.deck.forEach(c => c.choices.forEach(ch => assert(month.cards.slice(15, 30).some(x => x.en === ch), 'answers and decoys come from this week only')));
  box.CALENDAR = { getCurrentCurriculumWeek: () => ({ monthSlug: 'december', weekNumber: 5 }) };
  await start(false);
  assert.deepStrictEqual(STATE.cards.map(c => c.jp), month.cards.slice(45, 60).map(c => c.jp), 'a 5th week repeats week 4');
  box.json = null; box.CALENDAR = undefined;

  // ── 1. only Mister Happy plays his half ──
  STATE.difficulty = 'sleepy';
  await start(true);
  advance(COUNTDOWN);
  const c0 = card();
  half('p2').querySelectorAll('.tug-ans').forEach(b => assert(b.disabled === true && b.tabIndex === -1, "Mister Happy's buttons are disabled and untabbable"));
  btn('p2', c0.answer).fire('click');
  btn('p2', c0.answer).fire('pointerdown');
  assert.strictEqual(STATE.match.p2.right, 0, "a click or tap on Mister Happy's half does nothing");
  assert.strictEqual(STATE.match.rope, 0);
  // he still plays on his own
  advance(R.cpuTurn(c0, 'sleepy', STATE.seed).delayMs + 5);
  assert(STATE.match.p2.right + STATE.match.p2.wrong === 1, 'his own timer still plays');
  // ...and in the Spelling Bee
  await start(true);
  advance(COUNTDOWN);
  GAME.startAt = now - R.ROUND_MS + 100; advance(400); advance(1900);
  assert(half('p2').classList.contains('spelling'));
  const t = STATE.match.tiebreak;
  const tiles = half('p2').querySelectorAll('.tug-tile');
  tiles.forEach(b => assert(b.disabled === true && b.tabIndex === -1, "Mister Happy's tiles are disabled"));
  const want = t.tiles.indexOf(t.word[0]);
  const before = t.progress.p2;
  tiles[want].fire('click');
  assert.strictEqual(t.progress.p2, before, "a click on Mister Happy's tile does nothing");
  // 2 players: both halves are playable again
  await start(false);
  half('p2').querySelectorAll('.tug-ans').forEach(b => assert(b.disabled === false && b.tabIndex === 0, 'both halves playable in 2-player'));

  // ── 2. a last-second pull can't reopen play during the tiebreak call ──
  for (const nothingToSpell of [false, true]) {
    await start(false);
    if (nothingToSpell) STATE.cards = [{ en: 'family dinner', jp: 'x', mp3: 'a.mp3' }];
    advance(COUNTDOWN);
    tapRight('p2'); advance(300);                 // rope -1
    tapRight('p1');                                 // a last-second pull ties it; the next card is 280 ms away
    assert.strictEqual(STATE.match.rope, 0);
    GAME.startAt = now - R.ROUND_MS;                // the clock runs out before that
    advance(205);                                   // next clock tick: time up
    assert(STATE.match.tiebreak, 'tiebreak started');
    advance(200);                                   // past where the old card change would have fired
    assert.strictEqual(GAME.gap, true, 'play stays closed during the call');
    assert(half('p1').classList.contains('sudden'), 'the call stays up');
    tapRight('p2');
    assert(!STATE.match.over, 'no answer counts during the call');
    advance(1800);
    assert.strictEqual(GAME.gap, false, 'play opens when the call ends');
    assert(!half('p1').classList.contains('sudden'));
    assert(nothingToSpell ? !half('p1').classList.contains('spelling') : half('p1').classList.contains('spelling'));
  }

  // ── 3. a START still loading is cancelled by leaving ──
  await start(false);                    // a finished match, on the title or setup
  const finished = STATE.match;
  box.holdFetch = true;
  get('setup-start').fire('pointerdown');
  assert.strictEqual(pending.length, 1, 'loading');
  get('setup-back').fire('pointerdown');          // BACK to the title
  pending.shift()(); await tick(); await tick();
  assert.strictEqual(STATE.match, finished, 'the late load does not open a duel');
  // START again after cancelling works straight away
  get('setup-start').fire('pointerdown');
  assert.strictEqual(pending.length, 1, 'a new START is not blocked by the cancelled one');
  // changing the curriculum while loading cancels too
  get('setup-start').fire('pointerdown');
  assert.strictEqual(pending.length, 1, 'still one load at a time');
  box.__api.STATE.curr = 'pb';
  vm.runInContext("selectOpt('curr', 'br')", box);
  pending.shift()(); await tick(); await tick();
  assert.strictEqual(STATE.match, finished, 'a load for the old curriculum is dropped');
  // the match keeps the choices it was started with
  vm.runInContext("selectOpt('curr', 'bc')", box);
  get('setup-start').fire('pointerdown');
  const url = fetchUrls[fetchUrls.length - 1];
  assert(url.includes('content/bc/'), 'loads the chosen curriculum');
  pending.shift()(); await tick(); await tick();
  assert.strictEqual(STATE.match.curr, 'bc');
  vm.runInContext("STATE.curr = 'pb'", box);      // changed after the match began
  box.holdFetch = false;
  advance(COUNTDOWN);
  for (let i = 0; i < 5; i++) { tapRight('p1'); advance(300); }
  const rec = JSON.parse(store.booha_tug_o_war);
  assert.strictEqual(rec.recentRuns[0].curr, 'bc', 'recorded with the curriculum it was played with');

  console.log('Tug-o-War review fixes passed: CPU side locked, one transition at a time, cancelled loads, this week only, keyboard cabinet.');
})().catch(e => { console.error(e); process.exit(1); });
