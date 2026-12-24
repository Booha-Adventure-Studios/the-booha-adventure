#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const engine = fs.readFileSync(path.join(ROOT, 'js/invaders-engine.js'), 'utf8');

// A hit rock flashes as a light copy of the rock itself, never as its box.
// (The old source-atop fill lit the whole box: the canvas behind the rock is
// already painted, so there was nothing for it to clip to.)
const rocks = (() => {
  const from = engine.indexOf('// Rocks');
  assert.notStrictEqual(from, -1, 'missing rock draw block');
  const to = engine.indexOf('// Bugs', from);
  assert.notStrictEqual(to, -1, 'missing end of rock draw block');
  return engine.slice(from, to);
})();

assert.match(rocks, /if \(r\.hitT > 0 && IMG\.rockFlash\)/);
assert.match(rocks, /ctx\.drawImage\(IMG\.rockFlash\[idx\], r\.x, r\.y, r\.w, r\.h\)/,
  'the flash draws the rock-shaped light copy');
assert.doesNotMatch(rocks, /source-atop/);
assert.match(engine, /IMG\.rockFlash=IMG\.rocks\.map\(r => silhouette\(r, /, 'made from the rock art');

// The flash's see-through setting must be scoped with save/restore, not left
// bleeding into whatever draws next (bugs, shots, candy...).
const flashBlock = rocks.slice(rocks.indexOf('if (r.hitT > 0 &&'));
assert.match(flashBlock, /ctx\.save\(\);[\s\S]*ctx\.restore\(\);/);

console.log('Booha Invaders pass 6 checks passed.');
