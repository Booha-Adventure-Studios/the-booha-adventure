#!/usr/bin/env node
'use strict';

// Mister Happy's House duel games (Dec 2026 review):
// 1. A decoy is never a valid translation of the prompt. June Pre-Boo
//    teaches "bag" as both かばん and バッグ; a prompt can list
//    alternatives ("plan／think").
// 2. START / REMATCH while the cards are loading starts only one match.
// 3. Keyboard / assistive-tech activation (a click with no touch before it)
//    works on the answer and READY buttons; a click right after a touch is
//    the same tap and is ignored.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const snapHtml = read('mister_happys_snap.html');
const snapStart = snapHtml.indexOf('<script>', snapHtml.indexOf('js/snap-sfx.js'));
const snapScript = snapHtml.slice(snapStart + 8, snapHtml.indexOf('</script>', snapStart));
const liarRules = read('js/liar-rules.js');
const liarJs = read('js/liar-machine.js');

// ── fake DOM ────────────────────────────────────────────────────────────────
function makeDom() {
  const els = {};
  const el = () => {
    const cls = new Set(); const ls = {};
    return {
      style: {}, dataset: {}, textContent: '', innerHTML: '', className: '', offsetWidth: 1, disabled: false,
      classList: { add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)), toggle: (c, on) => ((on === undefined ? !cls.has(c) : on) ? cls.add(c) : cls.delete(c)), contains: c => cls.has(c) },
      setAttribute() {}, querySelectorAll: () => [],
      addEventListener: (t, f) => { (ls[t] = ls[t] || []).push(f); },
      fire(t, extra) { const e = Object.assign({ pointerType: 'touch', button: 0, detail: 0, preventDefault() {}, stopPropagation() {} }, extra); (ls[t] || []).forEach(f => f(e)); },
    };
  };
  const get = (id) => (els[id] = els[id] || el());
  return { get, els, el };
}
function sandbox(dom, extra) {
  let now = 1000;
  const timers = [];
  const box = Object.assign({
    document: { getElementById: dom.get, querySelectorAll: () => [], querySelector: () => null, addEventListener: (t, f) => { if (t === 'DOMContentLoaded') box.__ready = f; } },
    localStorage: { getItem: () => null, setItem() {} },
    setTimeout: (f, ms) => { timers.push({ at: now + (ms || 0), f }); return timers.length; }, clearTimeout() {},
    setInterval: () => 1, clearInterval() {}, alert() {}, console, Math, JSON, String, Number, Array, Object, Map, Set, Promise,
    Date: class extends Date { static now() { return now; } }, performance: { now: () => now },
  }, extra);
  box.window = box; box.PointerEvent = function () {};
  box.__advance = (ms) => { const end = now + ms; for (;;) { timers.sort((a, b) => a.at - b.at); const t = timers[0]; if (!t || t.at > end) break; timers.shift(); now = t.at; t.f(); } now = end; };
  box.__tick = (ms) => { now += ms; };
  vm.createContext(box);
  return box;
}

// ── 1. no valid translation is ever a decoy ────────────────────────────────
const toy = [
  { en: 'bag', jp: 'かばん', hira: '' }, { en: 'bag', jp: 'バッグ', hira: '' },
  { en: 'plan／think', jp: 'かんがえる', hira: '' }, { en: 'think', jp: 'おもう', hira: '' },
  ...Array.from({ length: 12 }, (_, i) => ({ en: 'w' + i, jp: 'j' + i, hira: '' })),
];
const valid = (cards, en, jp) => {
  const keys = (s) => String(s).toLowerCase().split(/[／/]/).map(x => x.trim());
  return cards.some(c => c.jp === jp && keys(c.en).some(k => keys(en).includes(k)));
};
const june = ['vocab', 'sentences', 'questions'].map(m => {
  const d = JSON.parse(read(`content/pb/june/${m}.json`));
  return (Array.isArray(d) ? d : d.cards || d.items).map(c => ({ en: String(c.en || c.q || '').trim(), jp: String(c.jp || '').trim(), hira: c.hira || '' })).filter(c => c.en && c.jp);
});

// Liar Machine
const lbox = sandbox(makeDom());
vm.runInContext(liarRules, lbox);
const R = lbox.LiarRules;
[toy, ...june].forEach(cards => {
  for (let seed = 0; seed < 300; seed++) {
    R.buildDeck(cards, seed).forEach(p => {
      if (p.isLiar) assert(!valid(cards, p.en, p.jp), `Liar marked a valid pair as a lie: ${p.en} / ${p.jp}`);
    });
  }
});
assert(R.isValidFor(R.knownTranslations(toy), 'bag', 'バッグ') && R.isValidFor(R.knownTranslations(toy), 'think', 'かんがえる'), 'both translations count');

// Snap
const sdom = makeDom();
const sbox = sandbox(sdom);
vm.runInContext(snapScript + '\n;this.__api = { STATE, buildPairs, mulberry32, startMatch, answer };', sbox);
const S = sbox.__api;
[toy, ...june].forEach(cards => {
  for (let seed = 0; seed < 300; seed++) {
    const items = cards.slice(0, Math.min(15, cards.length));
    S.buildPairs(items, S.mulberry32(seed), cards).forEach(p => {
      if (p.isDifferent) assert(!valid(cards, p.en, p.jp), `Snap marked a valid pair DIFFERENT: ${p.en} / ${p.jp}`);
    });
  }
});

// ── 2. one load at a time ──────────────────────────────────────────────────
(async () => {
  // Snap
  let snapFetches = 0; let releaseSnap;
  sbox.fetch = () => { snapFetches++; return new Promise(r => { releaseSnap = () => r({ ok: true, json: async () => ({ cards: toy }) }); }); };
  const a = S.startMatch(); const b = S.startMatch();
  assert.strictEqual(snapFetches, 1, 'Snap: a second START while loading is ignored');
  releaseSnap(); await a; await b;
  assert.strictEqual(S.STATE.loading, false);
  const c = S.startMatch();
  assert.strictEqual(snapFetches, 2, 'Snap: REMATCH works again once loaded');
  releaseSnap(); await c;

  // Liar Machine
  const ldom = makeDom();
  let liarFetches = 0; let releaseLiar;
  const lb = sandbox(ldom, { fetch: () => { liarFetches++; return new Promise(r => { releaseLiar = () => r({ ok: true, json: async () => ({ cards: toy }) }); }); } });
  vm.runInContext(liarRules, lb);
  vm.runInContext(liarJs + '\n;this.__api = { STATE, startDuel, showCard };', lb);
  lb.__ready();
  const L = lb.__api;
  const x = L.startDuel(); const y = L.startDuel();
  assert.strictEqual(liarFetches, 1, 'Liar: a second START while loading is ignored');
  releaseLiar(); await x; await y;
  assert.strictEqual(L.STATE.loading, false);

  // ── 3. keyboard / assistive-tech activation ──────────────────────────────
  L.STATE.deck = [{ en: 'a', jp: 'x', isLiar: false }, { en: 'b', jp: 'y', isLiar: true }, { en: 'c', jp: 'z', isLiar: false }, { en: 'd', jp: 'w', isLiar: false }, { en: 'e', jp: 'v', isLiar: false }];
  L.STATE.run = lb.LiarRules.newRun('HANA'); L.STATE.cardIndex = 0; L.STATE.vsCpu = false;
  L.showCard();
  lb.__tick(5000);
  ldom.get('btn-true').fire('click');                       // Enter / Space on TRUE
  assert.strictEqual(L.STATE.run.answered, 1, 'Liar: keyboard answers');
  lb.__advance(400);
  ldom.get('btn-liar').fire('pointerdown');                 // a touch...
  lb.__advance(400);                                        // ...held past the next card
  ldom.get('btn-liar').fire('click');                       // ...then its click
  assert.strictEqual(L.STATE.run.answered, 2, 'Liar: the click after a touch is the same tap');
  lb.__advance(400);
  ldom.get('btn-true').fire('pointerdown');                 // a long hold...
  lb.__advance(3000);                                       // ...three seconds, two cards later
  ldom.get('btn-true').fire('click');                       // ...still the same tap
  assert.strictEqual(L.STATE.run.answered, 3, 'Liar: a long hold never answers the next card on release');

  ldom.get('pass-ready').disabled = false;
  let readied = 0;
  vm.runInContext('beginTurn = function () { this.__readied = (this.__readied || 0) + 1; }', lb);
  lb.__tick(5000);
  ldom.get('pass-ready').fire('click');
  assert.strictEqual(lb.__readied, 1, 'Liar: keyboard can press I\'M READY!');

  // Snap SAME / DIFFERENT
  sbox.__ready();
  S.STATE.vsCpu = false; S.STATE.phase = 'answering'; S.STATE.activePlayer = 1; S.STATE.answersOpen = true;
  S.STATE.pair = { en: 'cat', jp: 'ねこ', isDifferent: false }; S.STATE.round = 0; S.STATE.roundWinners = [];
  S.STATE.p1 = 0; S.STATE.p2 = 0; S.STATE.streak = { p: 0, count: 0 };
  S.STATE.stats = { snaps:{1:0,2:0}, attempts:{1:0,2:0}, correct:{1:0,2:0}, tooFast:{1:0,2:0}, fastest:{1:null,2:null} };
  sbox.__tick(5000);
  // Bind a SAME button the way the page does, then press it from the keyboard.
  const sameBtn = sdom.el(); sameBtn.dataset = { player: '1', yes: '1' };
  sbox.document.querySelectorAll = (sel) => sel.startsWith('.answer-btn') ? [sameBtn] : [];
  vm.runInContext('bindGameInput()', sbox);
  sameBtn.fire('click');
  assert.strictEqual(S.STATE.phase, 'feedback', 'Snap: keyboard can answer SAME');
  assert.strictEqual(S.STATE.p1, 1, 'Snap: and it scores');
  console.log('Duel games fairness test passed: no valid translation as a decoy (incl. June "bag"), one load at a time, keyboard activation.');
})().catch(e => { console.error(e); process.exit(1); });
