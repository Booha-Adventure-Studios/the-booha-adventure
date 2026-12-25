#!/usr/bin/env node
'use strict';

// Akiya, the rebuilt house: map, puzzles, shadow, charms and the weekly save.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const scripts = vm.createContext({});
const need = (file, name) => {
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', file), 'utf8'), scripts, { filename: file });
  return scripts[name];
};
const R = need('akiya-rooms.js', 'BoohaAkiyaRooms');
const P = need('akiya-puzzles.js', 'BoohaAkiyaPuzzles');
const X = need('akiya-shadow.js', 'BoohaAkiyaShadow');
const C = need('akiya-charms.js', 'BoohaAkiyaCharms');
const art = file => fs.existsSync(path.join(ROOT, 'assets/img/akiya', file));
let seed = 20261225;
const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// The house: every arrow goes both ways, and arriving never touches one.
Object.entries(R.ROOMS).forEach(([id, room]) => {
  assert.ok(fs.existsSync(path.join(ROOT, R.artSrc(id))), `${id} needs its picture`);
  if (room.hanging) assert.ok(art(room.hanging.src), `${id} needs its hanging bulb`);
  room.exits.filter(e => !e.leave).forEach(e => {
    const back = R.ROOMS[e.to].exits;
    assert.ok(back.some(b => b.to === id && b.dir === R.OPPOSITE[e.dir]), `${id} ${e.dir} has no way back`);
    const at = R.ARRIVE[R.OPPOSITE[e.dir]];
    back.forEach(b => assert.ok(Math.hypot(b.x - at.x, b.y - at.y) > 105, `arriving in ${e.to} touches its ${b.dir} arrow`));
  });
});
assert.strictEqual(R.ROOMS[R.START].exits.filter(e => e.leave).length, 1, 'the front door is in the first room');

// Every night can be finished.
for (let i = 0; i < 3000; i++) {
  const night = P.deal(R.ROOMS, R.START, rng), held = [], got = new Set(), load = {};
  night.things.forEach(t => { load[t.room] = (load[t.room] || 0) + 1; });
  assert.ok(Object.values(load).every(n => n <= P.ROOM_LOAD));
  for (let moved = true; moved;) {
    moved = false;
    const whole = held.includes('photo-left') && held.includes('photo-right');
    night.things.forEach(t => {
      if (t.type === 'piece') { if (!got.has(t.id) && (!t.secret || whole)) { got.add(t.id); held.push(t.id); moved = true; } return; }
      const pieces = P.accepts(t, held);
      if (pieces.length) { moved = true; if (P.use(t, pieces)) held.push(t.gives); }
    });
  }
  assert.ok(held.includes(P.PRIZE), `stuck night: ${night.joins}`);
}
Object.values(P.JOINS).forEach(j => j.pieces.forEach(p => assert.ok(art(`${p}.webp`), `missing ${p}`)));
P.SHAPES.forEach(s => ['closed', 'open'].forEach(v => assert.ok(art(`lock-${s}-${v}.webp`))));

// The shadow.
const game = { roomId: 'roka', room: R.ROOMS.roka, booha: { x: 768, y: 740 } };
const run = (shadow, ms, each) => { for (let t = 0; t < ms; t += 16) { const e = shadow.tick(16, game); if (each) each(t); if (e === 'caught') return true; } return false; };
assert.strictEqual(run(X.create(rng), 300000), false, 'nothing hunts before the first key');
let caught = 0;
for (let i = 0; i < 40; i++) { const s = X.create(rng); s.setKeys(1); if (run(s, 300000)) caught++; }
assert.ok(caught >= 36, 'standing still is not safe');
const chased = X.create(rng); chased.setKeys(3);
while (chased.state.mode !== 'hunting') chased.tick(16, game);
const door = { dir: 'left', x: 166, y: 700 };
for (let i = 0; i < 5; i++) chased.changeRoom(door, door);
assert.strictEqual(chased.state.mode, 'away', 'far enough ahead loses it');
const masher = X.create(rng); masher.setKeys(3);
for (let i = 0; i < 4; i++) assert.strictEqual(masher.tap(i * 300), false, 'normal taps are free');
for (let i = 0; i < 9; i++) masher.tap(1200 + i * 120);
const BOOHA = Number(/TOP_SPEED = (\d+)/.exec(fs.readFileSync(path.join(ROOT, 'js/akiya.js'), 'utf8'))[1]);
assert.ok(X.RULES.speed[2] * (1 + masher.state.mash) > BOOHA, 'mashing makes it faster than Booha');
assert.ok(X.RULES.lightSpeed < BOOHA, 'a calm player can always outrun it');

const seen1 = X.create(rng); seen1.setKeys(2);
assert.strictEqual(seen1.flash(), false, 'nothing there: no charge is spent');
while (seen1.state.mode !== 'hunting') seen1.tick(16, game);
assert.strictEqual(seen1.flash(), true);
assert.strictEqual(run(seen1, 15000), false, 'a flash buys at least fifteen seconds');
const last = X.create(rng); last.setKeys(3); last.takeLight();
for (let t = 0; !last.awake() && t < 60000; t += 16) last.tick(16, game);
assert.strictEqual(last.flash(), true, 'the flash works on the last hunt too');
assert.strictEqual(run(last, 7000), false, 'and buys a head start');
// Back early after a flash (the light, or mashing), it still follows through doors.
const early = X.create(rng); early.setKeys(3);
while (early.state.mode !== 'hunting') early.tick(16, game);
early.flash(); early.takeLight();
while (early.state.mode !== 'hunting') early.tick(16, game);
early.changeRoom(door, door);
assert.notStrictEqual(early.state.mode, 'hunting', 'it never hunts from a room Booha has left');

// Charms and the save.
const store = { weekly: { worlds: {} } };
let saves = 0;
const page = {
  location: { search: '' }, document: undefined, BoohaAkiyaCharms: null,
  BoohaAdventure: { save: { load: () => JSON.parse(JSON.stringify(store)), save: d => { saves += 1; Object.assign(store, JSON.parse(JSON.stringify(d))); return true; } } },
};
const context = vm.createContext({ window: page, console, Date, Math, Number, JSON });
['akiya-charms.js', 'akiya-week.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), context, { filename: f }));
const Week = page.BoohaAkiyaWeek, seen = new Set();
for (let week = 0; week < 12; week++) {
  store.weekly = { worlds: {} };                          // Sunday
  const charm = Week.charmTonight();
  assert.ok(charm && !seen.has(charm), 'a new charm every week until all twelve');
  seen.add(charm);
  Week.escape(charm);
  assert.strictEqual(Week.charmTonight(), null, 'one charm a week');
}
assert.strictEqual(seen.size, C.LIST.length);
C.LIST.forEach(c => assert.ok(art(`charms/${c.id}.webp`), `missing charm ${c.id}`));
store.weekly = { worlds: { akiya: { flashlightCharges: 3 } } };
Week.capture(); Week.capture();
assert.strictEqual(Week.locked(), false);
Week.capture();
assert.strictEqual(Week.locked(), true, 'the third capture locks the house');
assert.strictEqual(store.weekly.worlds.akiya.flashlightCharges, 3, 'the rest of the weekly record is left alone');
assert.deepStrictEqual([Week.spend(), Week.charges()], [true, 2], 'a flash spends one of the charges Nuppi gives');
assert.strictEqual(Object.keys(store.akiya.charms).length, 12, 'charms survive Sunday');
assert.strictEqual(saves, 16, 'every capture, escape and flash is written at once');

// A rejected write cannot erase a capture in the current page, and a later
// successful write carries the outstanding captures into the stored record.
store.weekly = { worlds: { occurrenceKey: 'week-a', akiya: {} } };
const save = page.BoohaAdventure.save.save;
page.BoohaAdventure.save.save = () => false;
Week.capture(); Week.capture();
assert.strictEqual(Week.read().captures, 2);
page.BoohaAdventure.save.save = save;
Week.capture();
assert.strictEqual(Week.locked(), true);
assert.strictEqual(store.weekly.worlds.akiya.captures, 3);
page.BoohaAdventure.save.save = () => false;
Week.capture();
store.weekly = { worlds: { occurrenceKey: 'week-b', akiya: {} } };
assert.strictEqual(Week.read().captures, 0, 'pending captures expire on Sunday');
page.BoohaAdventure.save.save = save;

const testPage = { location: { search: '?test=1' }, BoohaAkiyaCharms: null };
const testContext = vm.createContext({ window: testPage, console });
['akiya-charms.js', 'akiya-week.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), testContext, { filename: f }));
for (let i = 0; i < 4; i++) testPage.BoohaAkiyaWeek.capture();
assert.strictEqual(testPage.BoohaAkiyaWeek.locked(), false, 'test mode stays open');


// Both pages load what they need, in order.
const order = (file, names) => { const html = fs.readFileSync(path.join(ROOT, file), 'utf8'); names.reduce((from, n) => { const at = html.indexOf(n, from); assert.ok(at > from, `${file}: ${n}`); return at; }, 0); };
order('akiya.html', ['akiya-rooms.js', 'akiya-puzzles.js', 'akiya-draw.js', 'akiya-things.js', 'akiya-sound.js', 'akiya-shadow.js', 'akiya-charms.js', 'akiya-week.js', 'js/akiya.js']);
order('adventure-profile.html', ['akiya-charms.css', 'id="akiya-charms"', 'js/akiya-charms.js']);

// The way in: Utsuroba's door, the arcade and the offline list.
const text = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
assert.match(text('js/utsuroba.js'), /AKIYA_PORTAL = \{[^}]*href   : 'akiya\.html'/, 'the Akiya door opens akiya.html');
assert.match(text('js/core/game-registry.js'), /id: +'akiya',\s*name: +'Akiya',\s*file: +'akiya\.html'/, 'the arcade opens akiya.html');
const sw = text('sw.js').replace(/^\s*\/\/.*$/gm, '');
['akiya.html', 'js/akiya.js', 'js/akiya-rooms.js', 'js/akiya-puzzles.js', 'js/akiya-draw.js', 'js/akiya-things.js', 'js/akiya-sound.js', 'js/akiya-shadow.js', 'js/akiya-charms.js', 'js/akiya-week.js', 'theme/akiya.css', 'theme/akiya-charms.css']
  .forEach(f => assert.ok(sw.includes('${BASE}/' + f + '`'), `${f} must open offline`));

console.log('Akiya passed: house, 3,000 nights, shadow, charms, captures and the weekly lock.');
