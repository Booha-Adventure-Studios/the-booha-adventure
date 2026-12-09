#!/usr/bin/env node
'use strict';

// Millersburg audio pass 3 (Dec 2026): October's takedown lines. Her
// signature line ("Got one!", october-nice-1.mp3) is the first takedown
// line of every fight; later ones come from a shuffle bag of the others:
// every line once before any repeats, never the same line twice in a row,
// not even across a refill. A line is drawn only when it will play.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const loadClassicScript = require('./helpers/load-classic-script.cjs');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const F = loadClassicScript(path.join(root, 'js/millersburg-fight.js'));

function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// 1. The signature is one of the recordings.
assert(F.LINES.nice.includes(F.SIGNATURE_NICE), 'signature is a nice line');

// 2. Shuffle bag: each round of draws holds every line once, and no line
//    plays twice in a row, across many seeds and list sizes.
for (const size of [2, 3, 5]) {
  const list = Array.from({ length: size }, (_, i) => `l${i}`);
  for (let seed = 1; seed <= 200; seed++) {
    const bag = F.createShuffleBag(list, seeded(seed));
    let prev = null;
    for (let round = 0; round < 6; round++) {
      const seen = new Set();
      for (let k = 0; k < size; k++) {
        const x = bag.next();
        assert.notStrictEqual(x, prev, `size ${size} seed ${seed}: no back-to-back repeat`);
        seen.add(x);
        prev = x;
      }
      assert.strictEqual(seen.size, size, `size ${size} seed ${seed}: all lines before a repeat`);
    }
  }
}
assert.strictEqual(F.createShuffleBag([]).next(), null, 'empty list');
assert.strictEqual(F.createShuffleBag(['a']).next(), 'a', 'one line');

// 3. In a fight: signature first, then the others, never the signature again
//    until the next fight.
function rig(seed) {
  let t = 0;
  const played = [];
  const el = () => ({ hidden: true, disabled: true, style: {}, classList: { add() {}, remove() {}, toggle() {} }, offsetWidth: 1 });
  const ui = F.createFightUI({
    play: (url, then) => played.push({ url, then }),
    url: (f) => f, now: () => t, helperMs: 5000, random: seeded(seed),
    els: { button: el(), fill: el(), banner: el(), bannerImg: el() }
  });
  return { ui, played, nice: () => played.filter((p) => /october-nice-/.test(p.url)).map((p) => p.url), wait(ms) { t += ms; } };
}
const takedownLine = (r) => { r.wait(5000); r.ui.events(['down', 'down', 'down', 'down', 'down']); };
{
  const r = rig(7);
  r.ui.start();
  for (let i = 0; i < 9; i++) takedownLine(r);
  const lines = r.nice();
  assert.strictEqual(lines.length, 9);
  assert.strictEqual(lines[0], F.SIGNATURE_NICE, 'signature first');
  assert(lines.slice(1).every((f) => f !== F.SIGNATURE_NICE), 'then only the others');
  for (let i = 2; i < lines.length; i++) assert.notStrictEqual(lines[i], lines[i - 1], 'no repeat in a row');
  r.ui.end('dawn');
  r.ui.start();
  takedownLine(r);
  assert.strictEqual(r.nice()[9], F.SIGNATURE_NICE, 'signature again in the next fight');
}

// 4. A takedown line that cannot play (a more important line holds the
//    voice) draws nothing and does not use up the signature.
{
  const r = rig(3);
  r.ui.start();
  r.ui.say('call');
  r.ui.events(['down', 'down', 'down', 'down', 'down']);
  assert.strictEqual(r.nice().length, 0, 'nice waits behind the call');
  r.played[r.played.length - 1].then({ failed: false });
  takedownLine(r);
  assert.deepStrictEqual(r.nice(), [F.SIGNATURE_NICE], 'the signature still comes first');
}

// 5. Source rules.
{
  const src = read('js/millersburg-fight.js');
  assert(!src.includes('—'), 'no em dashes');
  assert(!/\p{Extended_Pictographic}/u.test(src), 'no emoji');
}

console.log('Millersburg October lines test passed: signature first in every fight, shuffle bag (all before repeats, no back-to-back, even across refills), nothing drawn when a line cannot play.');
