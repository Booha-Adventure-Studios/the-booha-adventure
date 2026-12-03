#!/usr/bin/env node
'use strict';

// Snap pass 4 (Dec 2026): stained-glass iris between screens, a carnival
// results screen (winner title, host/villain score cards, snaps / correct /
// fastest, confetti in the winner's colour, Mister Happy hopping or
// slumping), and records that name the opponent (CLASSMATE or MISTER HAPPY,
// never "villain" on the menu side) while keeping every field the Happy
// House trophy reads.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'mister_happys_snap.html'), 'utf8');
const house = fs.readFileSync(path.join(root, 'happy_house.html'), 'utf8');
const kit = fs.readFileSync(path.join(root, 'js/snap-sfx.js'), 'utf8');
const fn = (name) => {
  const i = html.indexOf(`function ${name}(`);
  assert(i >= 0, `missing ${name}`);
  return html.slice(i, html.indexOf('\n}\n', i) + 2);
};

// Iris.
assert(/<div id="iris" aria-hidden="true"><\/div>/.test(html), 'iris starts open in markup (a script failure never covers the screen)');
assert(/#iris\.close \{[^}]*clip-path: circle\(75%/.test(html) && /#iris \{[^}]*clip-path: circle\(0%/.test(html), 'iris grows and shrinks as a circle');
assert(/-webkit-clip-path/.test(html), 'older Safari prefix');
assert(/repeating-conic-gradient/.test(html), 'stained-glass pattern');
const show = fn('showScreen');
assert(show.includes('reducedMotion()') && show.includes('swapScreen(id); return;'), 'reduced motion swaps instantly');
assert(show.includes("sfx('whoosh')"), 'iris whoosh');
assert(/whoosh: function/.test(kit), 'whoosh sound exists');

// Results screen.
const result = html.slice(html.indexOf('<div id="screen-result"'), html.indexOf('<!-- ═══ RECORDS'));
assert(result.includes('id="confetti"') && result.includes('mister_happy-1.webp'), 'confetti and Mister Happy');
assert(result.includes('REMATCH') && result.includes('startMatch()'), 'REMATCH');
assert(!result.includes('—'), 'no em dashes');
const finish = fn('finishMatch');
assert(finish.includes("'DEAD HEAT!'") && finish.includes('ひきわけ'), 'draw title');
assert(finish.includes('score-card') && finish.includes('悪役') && finish.includes('持'), 'score cards use the game tags');
assert(finish.includes('FASTEST') && finish.includes('stats.fastest'), 'fastest snap shown');
assert(finish.includes("'mh-won'") && finish.includes("'mh-lost'"), 'Mister Happy reacts to the result');
assert(!/—/.test(finish), 'no em dashes in the result copy');

// Records: new fields added, trophy fields kept.
['date:', 'curr:', 'mode:', 'p1Name:', 'p1:', 'p2:', 'winner', 'acc1:', 'vsCpu:', 'fast1:'].forEach(k =>
  assert(finish.includes(k), `record keeps/adds ${k}`));
const label = new Function(`${fn('snapOpponentLabel')}; return snapOpponentLabel;`)();
assert.strictEqual(label({ vsCpu: true }), 'MISTER HAPPY');
assert.strictEqual(label({ vsCpu: false }), 'CLASSMATE');
assert.strictEqual(label({}), 'P2', 'older records stay P2');
assert(!/VILLAIN|悪役/.test(fn('renderRecords')), 'records never say villain');
assert(house.includes("r.vsCpu === true ? 'MISTER HAPPY' : r.vsCpu === false ? 'CLASSMATE' : 'P2'"), 'Happy House trophy names the opponent');

console.log('Snap results test passed: iris, results screen, records name the opponent, trophy fields kept.');
