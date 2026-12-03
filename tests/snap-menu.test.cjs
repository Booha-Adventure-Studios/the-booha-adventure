#!/usr/bin/env node
'use strict';

// Snap pass 1 (Dec 2026): carnival-arcade menu. Mister Happy's House look
// (game room art, marquee bulbs, candy buttons), chunky pop fonts, a clear
// HOST name on the menu, "vs CLASSMATE" for 2 players, a HOW TO screen, and
// the student's own curriculum as the setup default (Pre-Boo when unknown).
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'mister_happys_snap.html'), 'utf8');
const between = (a, b) => { const i = html.indexOf(a); assert(i >= 0, `missing ${a}`); return html.slice(i, html.indexOf(b, i)); };

// Fonts: the old terminal fonts are gone.
assert(html.includes('family=Dela+Gothic+One') && html.includes('family=Mochiy+Pop+One') && html.includes('family=Baloo+2'),
  'pop fonts are loaded');
assert(!/Black Han Sans|Share Tech Mono/.test(html), 'old terminal fonts are not used');
assert(!/body::after\s*\{[^}]*repeating-linear-gradient/.test(html), 'scanline overlay is gone');

// Menu.
const title = between('<div id="screen-title"', '<!-- ═══ HOW TO');
assert(title.includes('assets/happy_house/mister_happy-1.webp'), 'Mister Happy stands on the menu');
assert(html.includes("--room:     url('assets/happy_house/game-room.webp')"), 'menu uses the game room art');
assert(title.includes('vs MISTER HAPPY') && title.includes("enterSetup(true)"), '1-player button');
assert(title.includes('vs CLASSMATE') && title.includes("enterSetup(false)"), '2-player button says CLASSMATE on the menu');
assert(!/VILLAIN|悪役/.test(title), 'the menu never calls the classmate a villain');
assert(title.includes("showScreen('howto')") && html.includes('id="screen-howto"'), 'HOW TO screen exists');
assert(title.includes('id="host-name"') && title.includes('HOST'), 'menu shows who holds the device');
assert(/\.candy:active[^{]*\{[^}]*translateY/.test(html), 'candy buttons sink when pressed');
assert(/popIn[^;]*backwards/.test(html), 'entrance animation releases the button transform after it plays');
assert(/prefers-reduced-motion/.test(html), 'menu motion respects reduced motion');

// No em dashes or emoji in the menu, setup, how-to or records copy.
const copy = between('<div id="screen-title"', '<!-- ═══ GAME') + between('<div id="screen-records"', '<div class="toast"');
assert(!copy.includes('—'), 'no em dashes in menu copy');
assert(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(copy), 'no emoji in menu copy');

// Setup marks the saved choice in each group.
['curr', 'mode', 'difficulty'].forEach(g => {
  const group = between(`id="${g}-group"`, '</div>');
  assert(/data-val="/.test(group), `${g} buttons carry data-val`);
});

// Default curriculum follows the student.
const fnStart = html.indexOf('const CURR_LABELS');
const fnEnd = html.indexOf('\n}\n', html.indexOf('function studentCurriculum')) + 2;
const src = html.slice(fnStart, fnEnd);
function curriculumWith(store, boohaCurr) {
  const localStorage = { getItem: k => (k in store ? store[k] : null) };
  const window = boohaCurr ? { BoohaCurriculum: { get: () => boohaCurr } } : {};
  return new Function('window', 'localStorage', `${src}; return studentCurriculum();`)(window, localStorage);
}
assert.strictEqual(curriculumWith({}), 'pb', 'nothing saved: Pre-Boo');
assert.strictEqual(curriculumWith({ booha_last_curr: 'br' }), 'br', 'hub choice wins');
assert.strictEqual(curriculumWith({ booha_last_curr: 'bc' }, 'pb'), 'pb', 'saved curriculum beats the device mirror');
assert.strictEqual(curriculumWith({ booha_last_curr: 'zz' }), 'pb', 'junk falls back to Pre-Boo');
assert(html.includes('curr: studentCurriculum(),'), 'STATE starts on the student curriculum');

console.log('Snap menu test passed: carnival menu, HOST + CLASSMATE, HOW TO, pop fonts, student curriculum default.');
