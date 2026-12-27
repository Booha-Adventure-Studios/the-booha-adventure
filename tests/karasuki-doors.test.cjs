#!/usr/bin/env node
'use strict';

// Karasuki's doors (js/karasuki-doors.js): light in the picture
// instead of orbs, and one popup for worlds, arcade games, Mister Happy's
// House and the profile. The rules stay in js/karasuki.js and unlock-system.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const world = read('js/karasuki.js');
const box = { window: {}, Math };
vm.createContext(box);
vm.runInContext(read('js/karasuki-doors.js'), box);
const { DOORS, words } = box.window.KarasukiDoors;

// ── Every door is where its old orb was, and its pictures exist ──────────
const portals = { utsuroba: 'UTSUROBA_PORTAL', muenba: 'MUENBA_PORTAL', grimmerglen: 'GRIMMERGLEN_PORTAL', happy: 'HAPPY_HOUSE_PORTAL' };
const spots = { profile: ['room_08', 357, 342, 40] };
for (const [id, name] of Object.entries(portals)) {
  const m = world.match(new RegExp(`const ${name} = \\{\\s*roomId\\s*: "(room_\\d+)",\\s*x\\s*: (\\d+),\\s*y\\s*: (\\d+),\\s*r\\s*: (\\d+)`));
  assert.ok(m, `${name} not found`);
  spots[id] = [m[1], Number(m[2]), Number(m[3]), Number(m[4])];
}
for (const m of world.matchAll(/\{ id:'(\w+)',\s*roomId:'(room_\d+)', x:(\d+),\s*y:(\d+),\s*r:(\d+)/g)) spots[m[1]] = [m[2], Number(m[3]), Number(m[4]), Number(m[5])];
assert.deepStrictEqual(Object.keys(DOORS).sort(), Object.keys(spots).sort(), 'one door for every way out');
for (const [id, d] of Object.entries(DOORS)) {
  const [room, x, y, r] = spots[id];
  assert.strictEqual(d.room, room, `${id}: right room`);
  assert.ok(Math.hypot(d.light[0] - x, d.light[1] - y) <= r, `${id}: a tap on the light must open it`);
  if (d.thing) assert.ok(Math.hypot(d.thing[0] - x, d.thing[1] - y) <= 16, `${id}: a tap on the thing must open it`);
  for (const file of [d.art, d.map]) if (file && file !== 'blocks') assert.ok(fs.existsSync(path.join(root, file)), `${id}: ${file} is missing`);
}

// Mister Happy's House is always open, and it has to look open.
assert.ok(DOORS.happy.doorway.length === 4 && DOORS.happy.steps.length > 2 && DOORS.happy.host, 'a lit doorway, light down the steps, and him');
// Grubb is sized from the player's Booha; the dev panel's switches wake the doors.
assert.match(read('js/core/booha-skins.js'), /karasuki-knit\.webp',\s*boohaSize: 1\.\d/);
assert.match(world, /const dw = BARBA_SIZE \* 2 \* scale;/);
assert.match(world, /panel\.addEventListener\('change', \(\) => readDoors\(\)\);/);

// ── What a door says ─────────────────────────────────────────────────────
for (const [id, d] of Object.entries(DOORS)) {
  const open = words(id, true);
  assert.ok(open.name && open.jp && open.text[0].endsWith('?') && open.text[1], `${id}: asks in both languages`);
  if (d.kind === 'house') continue;
  const shut = words(id, false);
  if (d.kind === 'world') assert.ok(shut.name === 'Not Yet' && !shut.text.join().includes(d.name), `${id}: a locked world keeps its name to itself`);
  else assert.match(shut.text[0], /Finish all three/, `${id}: three things, listed under it`);
  if (d.kind === 'world') assert.match(shut.text[0], /a star in all nine/, `${id}: the world rule is said truly`);
}
assert.match(read('js/karasuki-doors.js'), /one\(games >= 9,[\s\S]*one\(blitz >= 3,[\s\S]*one\(!!daily,/, 'the popup lists the stars, the Blitz and the Daily Check');
const rules = read('js/core/week-rules.js');
assert.ok(/WORLD_STARS = 1;/.test(rules) && /ARCADE_STARS = 2;/.test(rules) && /games >= NINE && blitz >= BLITZ\.length && daily/.test(rules), 'a rule changed: update the words in js/karasuki-doors.js');

// The popup names the nine games with their stars.
assert.match(world, /list\.filter\(g => g\.stars >= 2\)\.length/);
assert.doesNotMatch(world, /You need to play more games in the maze/);
assert.ok(!/wpop|drawPortalOrb|drawMuenbaOrb|BONUS_THEMES/.test(world), 'the old orbs and boxes are gone');

// Trying nine games shows open doors but never lets anyone through a locked one.
assert.match(world, /if \(triedGames\(\) !== null && !unlocked\) onYes = onClose;/);

// ── The rules stay where they were ───────────────────────────────────────
assert.match(world, /const DOORS = window\.KarasukiDoors \|\| null;/);
assert.match(world, /function openDoor\(id, unlocked, onYes, onClose\) \{\s*if \(!DOORS\) \{ if \(unlocked\) onYes\(\); return; \}/, 'without the doors file an open door still lets him in, and a locked one does not');
for (const [id, rule, yes] of [['utsuroba', '_utsurobaCurriculumUnlocked()', 'startUtsuobaTransition'], ['muenba', 'muenbaUnlocked()', 'enterMuenba'],
  ['grimmerglen', 'grimmerglenUnlocked()', 'enterGrimmerglen'], ['happy', 'true', '_startHappyHouseTransition']]) {
  assert.ok(world.includes(`openDoor('${id}', ${rule}, ${yes},`), `${id}: same rule, same way in`);
}
assert.match(world, /openDoor\(tree\.id, _bonusUnlocked\(tree\.id\),/);
assert.match(world, /return \(turn && turn\.isAsleep\(\)\) \|\| \(DOORS && DOORS\.isOpen\(\)\) \|\|/, 'the world rests behind the popup');
assert.match(world, /\(DOORS && DOORS\.isOpen\(\)\)\s+\|\|\n/, 'taps do not reach the world behind it');
const page = read('karasuki.html');
const at = f => page.indexOf(`<script src="js/${f}"></script>`);
assert.ok(at('karasuki-doors.js') > 0 && at('karasuki-doors.js') < at('karasuki.js'), 'script order');

console.log('Karasuki doors passed: ten doors in place, honest words, rules untouched.');
