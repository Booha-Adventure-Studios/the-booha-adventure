#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const data = fs.readFileSync(path.join(ROOT, 'js/invaders-data.js'), 'utf8');
const engine = fs.readFileSync(path.join(ROOT, 'js/invaders-engine.js'), 'utf8');
const pop = fs.readFileSync(path.join(ROOT, 'js/invaders-pop.js'), 'utf8');   // pass 19: all popup words

assert.match(data, /const WEAPON_MODES\s*=\s*\{/);
for (const mode of ['pulse', 'spread', 'burst', 'pierce']) {
  assert.match(data, new RegExp(`${mode}:\\s*\\{`), `missing weapon mode: ${mode}`);
}

assert.match(engine, /function weaponMode\(\)/);
assert.match(engine, /mode === "spread" \? \[-150,150\]/);
assert.match(engine, /mode === "burst" \? \[-80,0,80\]/);
assert.match(engine, /pierce:mode === "pierce" \? 1 : 0/);
assert.match(engine, /damage:opts\.damage/);
assert.match(engine, /hitBugs:\[\]/);
assert.match(engine, /if \(s\.hitBugs\?\.includes\(b\)\) continue/);
assert.match(engine, /if \(\(s\.pierce \|\| 0\) > 0\) s\.pierce--/);

assert.match(engine, /let combo = 0, maxCombo = 0/);
assert.match(engine, /const streaks = \[5, 10, 15, 25, 30\]/);
assert.match(engine, /function awardWaveClear\(\)/);
assert.match(pop, /WAVE CLEAR!/);
assert.match(engine, /popWaveClear\(bonus\)/);
assert.match(engine, /popStreak\(combo, bonus, tier\)/);

assert.match(engine, /function drawBilingual\(/);
assert.match(pop, /BOSS WAVE!/);
assert.match(engine, /drawPops\(\)/);
assert.match(engine, /popSide\("SPREAD!"/);
assert.match(engine, /popSide\("PIERCE!"/);
assert.match(fs.readFileSync(path.join(ROOT, 'js/invaders-hud.js'), 'utf8'), /ゲームオーバー/);   // since pass 21

console.log('Booha Invaders pass 2 checks passed.');
