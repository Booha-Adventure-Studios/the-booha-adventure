#!/usr/bin/env node
'use strict';

// Tug-o-War pass 3 (Dec 2026): the duel screen. Two halves face to face
// (the top one turned), the same card on both, first right answer pulls
// the knot, the next card comes up for both, a late or double tap is
// ignored, a miss is 1 s dizzy, Beatrix flies to the misser (angry on two,
// stings on three: OUT, rope snaps), honey cards, the clock, sudden death
// at a dead-centre time up, Mister Happy plays the top half, two-tap quit.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'tug_o_war.html'), 'utf8');
const js = fs.readFileSync(path.join(root, 'js', 'tug-o-war.js'), 'utf8');
const rules = fs.readFileSync(path.join(root, 'js', 'tug-rules.js'), 'utf8');

// ── Static ──
assert(html.includes('id="screen-game"') && html.includes('id="half-p1"') && html.includes('id="half-p2"'), 'two halves');
assert(/\.tug-half\.top \{[^}]*rotate\(180deg\)/.test(html), 'the top half is turned to face the classmate');
assert(html.includes('id="tug-rope"') && html.includes('id="tug-knot"'), 'rope and knot');
assert(/\.tug-knot \{[^}]*var\(--pos/.test(html), 'the knot moves with the rope');
assert(js.includes('tug-honey-badge') && /\.tug-game\.honey-on \.tug-honey-badge/.test(html), 'each player sees the honey badge on their own half');
assert(/\.tug-ans\.long/.test(html) && /\.tug-jp\.long/.test(html), 'long sentences get a smaller size');
['bee-body.webp', 'bee-angry.webp', 'bee-sting.webp', 'bee-wings.webp'].forEach(f => assert((html + js).includes(f), `Beatrix sprite ${f}`));
assert(/\.tug-half\.dizzy \.tug-answers \{[^}]*pointer-events: none/.test(html), 'dizzy buttons stop');
assert(/\.tug-half\.cpu \.tug-ans \{[^}]*pointer-events: none/.test(html), "nobody can tap Mister Happy's buttons");
assert(!/onclick=/.test(html), 'no click handlers in markup');
const copy = html.slice(html.indexOf('<div id="screen-game"'), html.indexOf('<!-- RECORDS MODAL -->')) + js.slice(js.indexOf('// ─── THE DUEL ───'), js.indexOf('// Sounds:'));
assert(!copy.includes('—'), 'no em dashes in game copy');
assert(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(copy), 'no emoji in game copy');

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
  // ── 2 players: countdown, pulls, the next card ──
  await start(false);
  assert.strictEqual(half('p2').querySelector('[data-el="tag"]').textContent, '悪役 VILLAIN', 'top half is the villain');
  assert.strictEqual(half('p1').querySelector('[data-el="tag"]').textContent, '持ち主 HANA', 'bottom half is the host');
  tapRight('p1');
  assert.strictEqual(STATE.match.rope, 0, 'no answers during the countdown');
  advance(COUNTDOWN);
  assert(GAME.playing, 'PULL! starts the duel');
  const first = card();
  assert.strictEqual(half('p1').querySelector('[data-el="jp"]').textContent, first.jp);
  assert.strictEqual(half('p2').querySelector('[data-el="jp"]').textContent, first.jp, 'both halves show the same card');
  assert.strictEqual(btn('p2', first.answer).textContent, first.en);
  tapRight('p1');
  tapRight('p2');
  assert.strictEqual(STATE.match.rope, 1, 'first right answer pulls; the other is too late');
  assert.strictEqual(STATE.match.p2.right, 0);
  assert(btn('p1', first.answer).classList.contains('right'));
  assert.strictEqual(get('screen-game').style['--pos'], '1', 'the knot moves toward the host');
  tapRight('p1');
  assert.strictEqual(STATE.match.rope, 1, 'no tap until the next card is up');
  advance(300);
  assert.notStrictEqual(card().id, first.id);
  assert.strictEqual(half('p1').querySelector('[data-el="jp"]').textContent, card().jp, 'next card shown');

  // ── a miss: dizzy, pips, Beatrix ──
  tapWrong('p2');
  assert(half('p2').classList.contains('dizzy'), 'a miss makes that half dizzy');
  assert.strictEqual(STATE.match.p2.missStreak, 1);
  assert(half('p2').querySelectorAll('.tug-pips i')[0].classList.contains('on'), 'a miss pip lights');
  assert(get('tug-bee').classList.contains('at-p2'), 'Beatrix flies to the player who missed');
  tapRight('p2');
  assert.strictEqual(STATE.match.p2.right, 0, 'dizzy: taps do nothing for 1 s');
  assert.strictEqual(STATE.match.p2.missStreak, 1, 'a dizzy tap is not another miss');
  advance(1000);
  assert(!half('p2').classList.contains('dizzy'), 'dizzy wears off');
  tapWrong('p2');
  assert(get('tug-bee').classList.contains('angry'), 'two misses: Beatrix is angry');
  assert.strictEqual(get('tug-bee-body').getAttribute('src'), 'assets/happy_house/tug-o-war/bee-angry.webp');
  assert(half('p2').classList.contains('angry'));
  advance(1000);
  // the host answers: the card moves on, the villain still has 2 misses in a row
  tapRight('p1'); advance(300);
  assert.strictEqual(STATE.match.rope, 2);
  tapWrong('p2');
  assert(STATE.match.over && STATE.match.reason === 'stung', 'third miss in a row: stung, OUT');
  assert.strictEqual(STATE.match.winner, 'p1');
  assert(get('tug-bee').classList.contains('stinging') && get('tug-bee').classList.contains('at-p2'), 'Beatrix stings the villain');
  assert.strictEqual(get('tug-bee-body').getAttribute('src'), 'assets/happy_house/tug-o-war/bee-sting.webp');
  assert(get('tug-rope').classList.contains('snapped'), 'the rope snaps');
  assert(half('p2').classList.contains('lost') && half('p1').classList.contains('won'));
  assert.strictEqual(half('p2').querySelector('[data-el="main"]').textContent, 'OUCH! OUT!');
  assert.strictEqual(half('p1').querySelector('[data-el="main"]').textContent, 'HANA WINS!');
  let rec = JSON.parse(store.booha_tug_o_war);
  assert.strictEqual(rec.totalDuels, 1); assert.strictEqual(rec.recentRuns[0].reason, 'stung');
  assert.strictEqual(rec.recentRuns[0].p2.name, 'CLASSMATE', 'records say CLASSMATE');
  tapRight('p1');
  assert.strictEqual(STATE.match.p1.right, 2, 'no taps after the end');
  advance(2300);
  assert.strictEqual(get('res-title').textContent, 'HANA WINS!', 'then the results');

  // ── five pulls win ──
  await start(false);
  advance(COUNTDOWN);
  for (let i = 0; i < 5; i++) { tapRight('p2'); advance(300); }
  assert(STATE.match.over && STATE.match.winner === 'p2' && STATE.match.reason === 'pulled', '5 notches wins');
  assert.strictEqual(half('p2').querySelector('[data-el="main"]').textContent, 'VILLAIN WINS!', 'the villain can win (funny)');
  assert.strictEqual(half('p1').querySelector('[data-el="main"]').textContent, 'PULLED OVER!');

  // ── honey card pulls 2 and Beatrix glows pink ──
  await start(false);
  STATE.match.deck[1].honey = true;
  advance(COUNTDOWN);
  tapRight('p1'); advance(300);
  assert(get('screen-game').classList.contains('honey-on') && get('tug-rope').classList.contains('honey'), 'honey round shown');
  assert(get('tug-bee').classList.contains('pleased') && get('tug-bee').classList.contains('at-home'), 'pleased Beatrix on a honey card');
  tapRight('p1');
  assert.strictEqual(STATE.match.rope, 3, 'honey pulls 2');
  advance(300);
  assert(!get('screen-game').classList.contains('honey-on'), 'honey goes with the card');

  // ── time up: off centre wins; dead centre is sudden death ──
  await start(false);
  advance(COUNTDOWN);
  tapRight('p1'); advance(300);
  advance(R.ROUND_MS);
  assert(STATE.match.over && STATE.match.reason === 'time' && STATE.match.winner === 'p1', 'time up: the rope side wins');
  await start(false);
  STATE.cards = [{ en: 'family dinner', jp: 'x', mp3: 'a.mp3' }];   // nothing to spell: sudden death
  advance(COUNTDOWN);
  advance(R.ROUND_MS + 200);
  assert(!STATE.match.over && STATE.match.tiebreak && STATE.match.tiebreak.sudden, 'dead centre: sudden death');
  assert(half('p1').classList.contains('sudden'), 'both halves are told');
  tapRight('p2');
  assert(!STATE.match.over, 'no taps while SUDDEN DEATH is announced');
  advance(1900);
  tapWrong('p1');
  assert(!STATE.match.over, 'a miss does not end sudden death');
  tapRight('p2');
  assert(STATE.match.over && STATE.match.winner === 'p2' && STATE.match.reason === 'sudden', 'next right answer wins');

  // ── Mister Happy plays the top half ──
  STATE.difficulty = 'genius';
  await start(true);
  assert(half('p2').classList.contains('cpu'), "Mister Happy's buttons can't be tapped");
  assert.strictEqual(half('p2').querySelector('[data-el="tag"]').textContent, 'MISTER HAPPY');
  advance(COUNTDOWN);
  const c0 = card();
  const plan = R.cpuTurn(c0, 'genius', STATE.seed);
  advance(plan.delayMs + 5);
  if (plan.right) assert.strictEqual(STATE.match.rope, -1, 'Mister Happy pulls on his own');
  else { assert.strictEqual(STATE.match.p2.missStreak, 1); advance(R.DIZZY_MS + 600); assert.strictEqual(STATE.match.rope, -1, 'after a miss he tries again'); }
  // He never answers a card that has gone: the host beats him to it.
  advance(300);
  const c1 = card();
  tapRight('p1');
  advance(300);
  assert.notStrictEqual(card().id, c1.id);
  assert.strictEqual(STATE.match.p2.wrong + STATE.match.p2.right <= 3, true);

  // ── quit takes two taps ──
  const quit = get('tug-quit');
  quit.fire('pointerdown');
  assert(GAME.playing, 'one tap only arms QUIT');
  quit.fire('pointerdown');
  assert(!GAME.playing, 'second tap quits');

  console.log('Tug-o-War game test passed: two halves, pulls, dizzy, Beatrix, sting OUT, honey, clock, sudden death, Mister Happy, quit.');
})().catch(e => { console.error(e); process.exit(1); });
