#!/usr/bin/env node
'use strict';

// The Observers, Nuppi, the season's visitor and the oddities come up close on
// the Wanderers' stage, without a box (js/karasuki-visitors.js, js/karasuki-meet.js).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const world = read('js/karasuki.js'), meet = read('js/karasuki-meet.js'), page = read('karasuki.html');
const box = { window: {} };
vm.createContext(box);
['js/core/collectibles-data.js', 'js/karasuki-data.js', 'js/karasuki-visitors.js'].forEach(f => vm.runInContext(read(f), box));
const { KarasukiVisitors: V, BoohaCollectiblesData: ITEMS, KARASUKI_DATA: DATA } = box.window;
const japanese = /[\u3040-\u30ff\u4e00-\u9fff]/;
const from = { x: 1, y: 2, h: 3 };

// Everyone shows English and Japanese, has art that exists, and a way out.
function check(view, who) {
  assert.ok(view.name && japanese.test(view.jpHTML) && japanese.test(view.tag), `${who}: name and tag in both languages`);
  assert.strictEqual(view.pages.length, 1);
  assert.ok(view.pages[0].en && view.pages[0].jpHTML, `${who}: words in both languages`);
  if (view.more) assert.ok(japanese.test(view.more) && /[a-z]/.test(view.more), `${who}: the small lines too`);
  view.art.forEach(src => assert.ok(fs.existsSync(path.join(root, src)), `${who}: ${src} exists`));
  assert.ok(view.actions.length && view.actions.some(a => !a.stay), `${who}: can be closed`);
  view.actions.forEach(a => assert.ok(a.en && japanese.test(a.jp), `${who}: buttons in both languages`));
  assert.ok(view.alt, `${who}: the picture is described`);
  assert.strictEqual(view.from, from);
}

// ── Names ────────────────────────────────────────────────────────────────
const talk = { en: '{name}, you came back.', jp: '{name}、また来たね。' };
assert.strictEqual(JSON.stringify(V.said(talk, 'Mia')), JSON.stringify({ en: 'Mia, you came back.', jp: 'Mia、また来たね。' }));
assert.strictEqual(JSON.stringify(V.said(talk, '')), JSON.stringify({ en: 'You came back.', jp: 'また来たね。' }));

// ── The Observers: one light for each game this week, never "11 of 9" ────
for (const games of [0, 4, 9, 11]) {
  const line = DATA.OBSERVER_LINES[Math.min(games, DATA.OBSERVER_LINES.length - 1)], v = V.observer({ games, ...{ en: line.en, jpHTML: line.jp }, from });
  check(v, 'Observers');
  assert.strictEqual((v.more.match(/class="on"/g) || []).length, Math.min(9, games));
  assert.strictEqual((v.more.match(/<i /g) || []).length, 9);
  assert.ok(v.more.includes(games > 9 ? '11 games played' : `${games} of 9 games with a star`));
}

// ── Nuppi's gift: what she says, and one button that stays open ──────────
let took = 0;
const nuppi = V.nuppi({ en: 'Hi.', jpHTML: 'やあ。', from, gift: 'ready', amount: 3, take: () => took++ });
check(nuppi, 'Nuppi');
assert.ok(nuppi.actions[0].en === 'Take 3 flashlight charges' && nuppi.actions[0].stay); nuppi.actions[0].onClick(); assert.strictEqual(took, 1);
assert.ok(nuppi.more.includes('A flashlight charge makes it vanish, but only for a little while.'));
assert.ok(V.nuppiGift('ready', 1).actions[0].en === 'Take 1 flashlight charge' && V.nuppiGift('got', 1).more.includes('A flashlight charge is tucked'), 'she gives only what fits');
for (const gift of ['got', 'done', 'full']) { const g = V.nuppiGift(gift, 3); assert.ok(japanese.test(g.more), `${gift}: in Japanese too`); assert.strictEqual(g.actions.length, 1, `${gift}: nothing left to take`); }
assert.ok(V.nuppiGift('failed', 3).actions[0].stay, 'a failed save can be tried again');

// ── The season's visitor, Ambrose's clue, and every oddity ───────────────
check(V.visitor({ config: { name: 'Barba', nameJp: 'バルバ', asset: 'assets/img/wanderers/barba.webp', color: '#b44dff' }, en: 'Hello!', jpHTML: 'こんにちは！', from }), 'Barba');
const ambrose = 'assets/img/oddities/ambrose-book-glasses.webp';
check(V.clue({ art: ambrose, many: false, arrow: '→', en: 'Go right.', jp: 'みぎへ いこう。', from }), 'the clue');
let cabinet = 0;
for (const item of ITEMS) for (const duplicate of [false, true]) {
  const v = V.found({ item, duplicate, copies: 2, ambrose, from, seeCabinet: () => cabinet++ });
  check(v, item.id);
  assert.ok(v.name === item.name && v.art[0] === item.asset && v.pages[0].en === item.discovery && v.jpHTML === item.nameJp);
  assert.strictEqual(v.more.includes('×2'), duplicate); assert.strictEqual(/もう ひとつ！/.test(v.tag), duplicate);
  assert.strictEqual(v.actions[0].en, 'Keep exploring'); v.actions[1].onClick();
}
assert.strictEqual(cabinet, ITEMS.length * 2, '"See my cabinet" goes there');

// ── The stage: their own buttons, closed by Escape, and no old boxes ─────
assert.match(meet, /if \(a\.stay\) \{[^}]*a\.onClick\(\); return; \}\s*close\(\);/, 'a button closes the stage unless it stays');
assert.match(meet, /if \(e\.key === 'Escape'\) close\(\)/);
assert.match(meet, /aria-modal/);
assert.ok(!/(observer|nuppi|barba|oddity|oddity-reveal)-pop(-overlay)?'|observerPopEl|nuppiPopEl|barbaPopEl|oddityPopOverlay|oddityRevealOverlay/.test(world), 'the four old boxes are gone');
for (const [who, draw] of [['observer', 'drawObserver'], ['nuppi', 'drawNuppi'], ['barba', 'drawBarba']]) {
  assert.ok(world.slice(world.indexOf(`function ${draw}(`), world.indexOf(`function ${draw}(`) + 220).includes(`upClose === '${who}'`), `${who} is not in two places at once`);
}
assert.match(world, /if \(anyDialogOpen\(\) \|\| anyModalOpen\(\)\)/, 'the clue also waits for a meeting or a door');
assert.match(world, /oddityPopShown = openOddityPopup\(\);/, 'and counts as shown only when it was');
assert.match(world, /if \(!barbaMet\)[\s\S]{0,700}who: 'visitor'/, 'the visitor comes close once, then talks where he is');
assert.ok(page.indexOf('js/karasuki-visitors.js') > page.indexOf('js/karasuki-meet.js') && page.indexOf('js/karasuki-visitors.js') < page.indexOf('js/karasuki.js'));

console.log('Karasuki visitors passed: Observers, Nuppi, the season\'s visitor and the oddities, in both languages, without a box.');
