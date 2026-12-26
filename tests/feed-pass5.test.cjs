#!/usr/bin/env node
'use strict';
// Feed Booha pass 5: the start screen and the cards. The page's own markup is
// used, so an id that js/feed-cards.js needs and the page lacks fails here.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const page = read('feed_booha.html'), engine = read('js/feed_booha_1.js'), cards = read('js/feed-cards.js'), css = read('theme/feed_theme_1.css');

// Just enough page: elements hold children, text, classes and click handlers.
function element(id) {
  const el = {
    id, hidden: true, disabled: false, className: '', children: [], own: '', clicks: [], parts: {},
    style: { setProperty() {} }, classList: { list: new Set(), add(c) { this.list.add(c); }, remove(c) { this.list.delete(c); }, toggle(c, on) { if (on) this.list.add(c); else this.list.delete(c); } },
    get textContent() { return this.own + this.children.map(c => c.textContent).join(''); }, set textContent(v) { this.children = []; this.own = String(v); },
    append(...kids) { this.children.push(...kids); }, replaceChildren(...kids) { this.own = ''; this.children = kids; },
    setAttribute() {}, focus() {}, offsetWidth: 0,
    addEventListener(type, fn) { if (type === 'click') this.clicks.push(fn); }, click() { assert.ok(!this.disabled); this.clicks.forEach(fn => fn()); },
    querySelector(q) { return (this.parts[q] = this.parts[q] || element(q)); }
  };
  return el;
}
const nodes = {};
const document = {
  getElementById(id) { assert.ok(page.includes(`id="${id}"`), `the page has #${id}`); return (nodes[id] = nodes[id] || element(id)); },
  createElement: () => element(), createTextNode: text => ({ textContent: text }), body: element('body'), activeElement: null, addEventListener() {}
};
const window = { setTimeout: fn => fn() };
vm.runInNewContext(read('js/arcade-menu.js'), { window, document });
vm.runInNewContext(cards, { window, document });
const C = window.FeedCards, $ = document.getElementById, log = [];
C.init(new Proxy({}, { get: (t, k) => arg => { if (k !== 'tap' && k !== 'ok') log.push(arg === undefined ? k : `${k}:${arg}`); } }));

// 1) Start screen: play or continue, and only the rooms that have been reached.
const rank = { en: 'YUM!', jp: 'おいしい！', color: 'orange' };
const roomsNow = [1, 1, 0, 0, 0].map((open, i) => ({ en: `ROOM ${i}`, jp: 'へや', thumb: 'x.webp', stars: open * 9, all: 18, rank, open: !!open }));
C.home({ level: 0, started: false, stars: 0, all: 90, streak: 0, rooms: roomsNow });
assert.match($('startBtn').textContent, /^PLAY/);
assert.ok($('startOverBtn').hidden, 'nothing to start over yet');
C.home({ level: 12, started: true, stars: 18, all: 90, streak: 4, rooms: roomsNow });
assert.match($('startBtn').textContent, /^CONTINUELevel 12/);
assert.ok(!$('startOverBtn').hidden);
const tiles = $('homeRooms').children;
assert.deepStrictEqual(tiles.map(t => t.disabled), [false, false, true, true, true]);
tiles[1].click(); assert.strictEqual(log.pop(), 'openRoom:1');
$('startBtn').click(); assert.strictEqual(log.pop(), 'play');

// 2) Starting over and leaving a level both ask first, and No goes back.
//    From the start screen nothing is lost, so Exit just goes.
$('startOverBtn').click();
assert.strictEqual(C.current(), 'askCard'); assert.strictEqual(log.length, 0, 'nothing happens yet');
$('askNoBtn').click(); assert.strictEqual(C.current(), 'homeCard');
$('startOverBtn').click(); $('askYesBtn').click(); assert.strictEqual(log.pop(), 'startOver');
$('exitBtn').click(); assert.strictEqual(log.pop(), 'exit'); C.home({ level: 0, started: false, stars: 0, all: 90, streak: 0, rooms: roomsNow });
C.pause({ level: 3, score: 2500, streak: 4, risk: true });
$('pauseExitBtn').click(); assert.strictEqual(C.current(), 'askCard'); assert.ok(C.back()); assert.strictEqual(C.current(), 'pauseCard');
$('pauseExitBtn').click(); $('askYesBtn').click(); assert.strictEqual(log.pop(), 'exit');
// Restart and Rooms ask only when a cut rope puts the streak at risk.
for (const [button, wish] of [['restartBtn', 'restart'], ['menuBtn', 'home']]) {
  C.pause({ level: 3, score: 2500, streak: 4, risk: true }); $(button).click(); assert.strictEqual(C.current(), 'askCard', button);
  $('askYesBtn').click(); assert.strictEqual(log.pop(), wish);
  C.pause({ level: 3, score: 2500, streak: 4, risk: false }); $(button).click(); assert.strictEqual(log.pop(), wish, 'straight away');
}
C.home({ level: 0, started: false, stars: 0, all: 90, streak: 0, rooms: roomsNow });

// 3) Help over the game gives the game back.
C.hide(); $('helpBtn').click();
assert.ok(C.isOpen()); $('closeHelpBtn').click(); assert.ok(!C.isOpen());
assert.ok(/const paused = CARDS\.isOpen\(\) && state\.running;/.test(engine) && /if \(!paused\) update\(STEP_MS\)/.test(engine), 'and the game waits meanwhile');

// 4) Room card: pick a level, closed levels stay closed, start over where it belongs.
C.room({ title: 'ROOM CLEAR!', jp: '', stars: 5, all: 6, score: 100, rank, newBest: false, next: ['Next room', 'つぎのへや'], startOver: true,
  items: [{ index: 3, number: 4, stars: 3, open: true }, { index: 4, number: 5, stars: 0, open: false }] });
const [first, second] = $('levelShelf').children;
assert.ok(second.disabled); first.click(); assert.strictEqual(log.pop(), 'pick:3');
assert.ok(!$('roomStartOverBtn').hidden); $('nextBtn').click(); assert.strictEqual(log.pop(), 'next');

// 5) A miss: no Helper button when there are none left.
C.miss({ helpers: 2, back: false }); assert.ok(!$('continueBtn').hidden && !$('backBtn').hidden);
assert.match($('backBtn').textContent, /^ROOMS/);
$('backBtn').click(); assert.strictEqual(log.pop(), 'home');
$('continueBtn').click(); assert.strictEqual(log.pop(), 'helper');
C.miss({ helpers: 0, back: true }); assert.ok($('continueBtn').hidden && !$('backBtn').hidden);
assert.match($('backBtn').textContent, /^BACK/);
$('backBtn').click(); assert.strictEqual(log.pop(), 'next');

// 6) Look: no old boxes, local fonts, pictures on disk, kana the font can draw.
assert.ok(!/overlay-card|help-card|start-mascot/.test(page + css), 'the old popup boxes are gone');
const rooms = { window: {} }; vm.runInNewContext(read('js/feed-rooms.js'), rooms);
for (const room of rooms.window.FEED_ROOMS) assert.ok(fs.existsSync(path.join(ROOT, room.art.thumb)), room.art.thumb);
for (const src of page.match(/\.\/assets\/feed\/[\w-]+\.webp/g)) assert.ok(fs.existsSync(path.join(ROOT, src)), src);
const shownKanji = (page.slice(page.indexOf('<!-- Cards')).replace(/<!--[\s\S]*?-->/g, '').replace(/aria-label="[^"]*"/g, '').match(/[一-龯]/g) || []);
assert.deepStrictEqual(shownKanji, [], 'Japanese on the cards stays in kana');

console.log('Feed Booha pass 5 test passed: start screen, rooms, questions, room card and miss');
