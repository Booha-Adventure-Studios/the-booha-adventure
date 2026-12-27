#!/usr/bin/env node
'use strict';

// Walking Wanderers (js/karasuki-wanderer-moves.js): their paths keep off the
// exit arrows, doors and arcade games, each one moves in his own way, and he
// stands still when he should.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const world = read('js/karasuki.js');

const pictures = { };
let calm = false;
const box = { window: { matchMedia: () => ({ get matches() { return calm; } }) }, Math: Object.create(Math), Image: function () { this.complete = true; this.naturalWidth = 171; this.naturalHeight = 256; } };
box.Math.random = Math.random;
vm.createContext(box);
['js/karasuki-wanderer-text.js', 'js/karasuki-wanderer-poses.js', 'js/karasuki-data.js', 'js/karasuki-doors.js', 'js/karasuki-wanderer-moves.js', 'js/karasuki-wanderer-draw.js']
  .forEach(f => vm.runInContext(read(f), box));
const { KarasukiWandererMoves: Moves, KarasukiWandererPoses: Poses, KARASUKI_WANDERER_TEXT: TEXT, KARASUKI_WANDERER_MAP_POSES: MAP } = box.window;

const from = world.indexOf('  const NPP = {');
const NPP = vm.runInNewContext(world.slice(from, world.indexOf('\n  };', from) + 4).replace('const NPP =', 'NPP =') + '; NPP');
const treesAt = world.indexOf('  const BONUS_TREES = [');
const TREES = vm.runInNewContext(world.slice(treesAt, world.indexOf('];', treesAt) + 1).replace('const BONUS_TREES =', 'T =') + '; T');

// Picture sizes, read from the files themselves (WebP).
function webpSize(file) {
  const b = fs.readFileSync(path.join(root, 'assets/img/wanderers', file)), kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}
const picture = file => { const [w, h] = pictures[file] || (pictures[file] = webpSize(file)); return { complete: true, naturalWidth: w, naturalHeight: h }; };

function make(name, layout) {
  const def = TEXT.defs.find(d => d.name === name), files = def.frames.map(f => f.replace('.png', '.webp')), spot = MAP[files[0]];
  const w = { ...def, revealDone: true, pose: 0, frames: files.slice(), images: files.map(picture) };
  if (layout) { w.x = spot.x; w.y = spot.y; w.mapPoseScale = spot.scale; w.frames.push(spot.mapPose); w.images.push(picture(spot.mapPose)); }
  w.rx = w.x; w.ry = w.y;
  return w;
}
const names = Object.keys(Moves.PEOPLE);
const style = name => Moves.PEOPLE[name].style, inRooms = TEXT.defs.filter(d => d.roomId <= 'room_07').map(d => d.name);
assert.deepStrictEqual(names.slice().sort(), [...inRooms, 'Robert', 'Mouhitome', 'Shoganai'].sort(), 'everyone in rooms 01 to 07, and the three from the first six');

function run(w, seconds, booha, each, speaking) {
  const env = { booha, speaking: speaking || null };
  run.now = run.now || 1000;
  for (let i = 0; i < seconds * 30; i++) { run.now += 1000 / 30; Moves.tick(w, run.now, 1 / 30, env); if (each) each(i); }
}
const bodyBox = w => {
  const half = Moves.tapHalf(w, Poses.poseScale(w) * w.moveK), img = box.window.KarasukiWandererDraw.intendedImage(w), r = img.naturalWidth / img.naturalHeight;
  const full = r >= 1 ? w.size * 2 / r : w.size * 2, top = w.ry + full / 2 - full * Poses.poseScale(w) * w.moveK;
  return { left: w.move.x - half, right: w.move.x + half, top, bottom: w.move.y };
};
const gap = (b, p) => Math.hypot(Math.max(b.left - p.x, 0, p.x - b.right), Math.max(b.top - p.y, 0, p.y - b.bottom));

for (const name of names) for (const layout of [0, 1]) {
  const w = make(name, layout), label = `${name}, ${layout ? 'second' : 'first'} spot`;
  run(w, 0.1, { x: 100, y: 1000 });
  assert.ok(Math.hypot(w.rx - w.x, w.ry - w.y) < 5, `${label}: starts exactly on his own spot (${w.rx - w.x}, ${w.ry - w.y})`);
  assert.strictEqual(Moves.roaming(w), false, `${label}: his own spot is not roaming`);

  // Walk the whole loop, then every straight line of it.
  const m = w.move;
  let worst = { d: Infinity };
  const signs = NPP[w.roomId].map(n => ({ what: `${n.dir} arrow`, x: n.x, y: n.y, r: 24 }))
    .concat(TREES.filter(t => t.roomId === w.roomId).map(t => ({ what: t.id, x: t.x, y: t.y, r: 44 })));
  const pts = m.points;
  for (let i = 0; i < pts.length; i++) for (let k = 0; k <= 10; k++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    m.x = a[0] + (b[0] - a[0]) * k / 10; m.y = a[1] + (b[1] - a[1]) * k / 10; m.wait = 9; m.walking = false;
    if (Moves.PATHS.includes(style(name)) && i === pts.length - 1) continue;   // he goes back the way he came
    const keep = [m.x, m.y]; Moves.tick(w, (run.now += 1), 0, { booha: { x: 100, y: 1000 }, speaking: null }); [m.x, m.y] = keep;
    const body = bodyBox(w);
    assert.ok(body.left > 90 && body.right < 1446 && body.bottom < 860 && body.top > 140, `${label}: on every screen at ${keep} (${JSON.stringify(body)})`);
    for (const s of signs) { const d = gap(body, s) - s.r; if (d < worst.d && i + k > 0) worst = { d, at: keep.map(Math.round), what: s.what }; }
  }
  if (process.env.SHOW) console.log(label, worst);
  assert.ok(worst.d > 0, `${label}: covers the ${worst.what} at ${worst.at}`);
}

// ── They do move, each in his own way ────────────────────────────────────
for (const name of names) for (const layout of [0, 1]) {
  if (['unseen', 'follow', 'creep', 'dance'].includes(style(name)) || Moves.STAYS.includes(style(name))) continue;
  const w = make(name, layout); let far = 0, high = 0, low = 1e9;
  run(w, 60, { x: 200, y: 950 }, () => { far = Math.max(far, Math.hypot(w.rx - w.x, w.ry - w.y)); high = Math.max(high, w.move.lift); low = Math.min(low, w.move.lift); });
  assert.ok(far > 40, `${name}: walks somewhere (${far})`);
  if (name === 'Tom Katsu') assert.ok(high > 25 && low < 1, 'the balloon lifts him, and sets him down');
  if (name === 'Shoganai') assert.ok(w.move.puffs.length > 0, 'he leaves a little of himself behind');
}
{ // Robert looks at his watch when he stops
  const w = make('Robert', 0); let looked = 0; run(w, 40, { x: 200, y: 950 }, () => { if (w.act) looked++; });
  assert.ok(looked > 30, 'Robert stops to look at his watch');
}
{ // Mouhitome only moves while Booha faces away, and never comes too close
  const w = make('Mouhitome', 0), booha = { x: 900, y: 700 };
  run(w, 0.2, booha); booha.x -= 40; run(w, 0.1, booha);          // Booha turns to him
  const [x, y] = [w.move.x, w.move.y]; run(w, 20, booha);
  assert.deepStrictEqual([w.move.x, w.move.y], [x, y], 'watched: he does not move');
  booha.x += 150; booha.y = 690; run(w, 20, booha);                 // Booha turns away
  assert.ok(w.move.x > x + 60, 'unwatched: he is closer');
  assert.ok(Math.hypot(w.move.x - booha.x, w.move.y - booha.y) > 165, 'and still not touching');
}
{ // Gorogui rises
  const w = make('Gorogui', 0); run(w, 3, { x: 200, y: 950 }); const low = w.move.rear;
  run(w, 3, { x: w.move.x + 60, y: w.move.y + 60 }); assert.ok(low < 0.05 && w.move.rear > 0.9, 'he rises when Booha is near');
}

// ── Rooms 01 to 07 ───────────────────────────────────────────────────────
for (const name of names.filter(n => style(n) === 'follow')) for (const layout of [0, 1]) {
  const w = make(name, layout), who = Moves.PEOPLE[name]; run(w, 1, { x: 200, y: 950 });
  const far = p => Math.hypot(p[0] - w.move.x, p[1] - w.move.y), end = [...w.move.points].sort((a, b) => far(b) - far(a))[0], k = who.gap / far(end), booha = { x: end[0] + (end[0] - w.move.x) * k, y: end[1] + (end[1] - w.move.y) * k }, before = Math.hypot(w.move.x - booha.x, w.move.y - booha.y);
  run(w, name === 'Snakuma' ? 60 : 15, booha);
  const now = Math.hypot(w.move.x - booha.x, w.move.y - booha.y);
  assert.ok(now < before - 20 && now < who.gap + 60, `${name}: follows Booha (${before} to ${now})`);
  assert.ok(now > who.gap - 16, `${name}: and leaves him room (${now})`);
  const s = w.move.s; run(w, 10, booha); assert.ok(Math.abs(w.move.s - s) < 2, `${name}: then stands, without dithering`);
}
for (const layout of [0, 1]) { // Sumiyo
  const w = make('Sumiyo Horaguchi', layout), booha = { x: 900, y: 660 }; run(w, 0.2, booha);
  booha.x -= 30; run(w, 0.1, booha); const at = w.move.s; run(w, 10, booha); assert.strictEqual(w.move.s, at, 'watched: Sumiyo does not move');
  booha.x += 60; run(w, 20, booha); assert.ok(w.move.s > 150 && Math.hypot(w.move.x - booha.x, w.move.y - booha.y) > 60, 'unwatched: she comes, and stops beside him');
}
{ // Tanoshiika dances with Booha
  const w = make('Tanoshiika', 0); run(w, 5, { x: 200, y: 950 }); assert.ok(!Moves.roaming(w) && w.move.lift === 0, 'no fun yet');
  const booha = { x: 300, y: 900 }; let high = 0; run(w, 4, booha, () => { booha.x += 3; high = Math.max(high, w.move.lift); }); assert.ok(high > 15 && Moves.roaming(w), 'dances while he moves');
  run(w, 3, booha); assert.strictEqual(w.move.lift, 0, 'and stops on the ground when he stops');
}
{ // Jacki changes place only while nobody can see him
  const w = make('Jacki', 0); let last = null, changed = 0;
  run(w, 60, { x: 200, y: 950 }, () => { if (last && (last[0] !== w.move.x || last[1] !== w.move.y)) { changed++; assert.ok(w.move.alpha <= 0.01, 'unseen when he goes'); } last = [w.move.x, w.move.y]; });
  assert.ok(changed >= 3, `Jacki changes place (${changed})`);
}
for (const layout of [0, 1]) { // Snakuma is huge: he keeps off the middle of the crossroads, where players tap to walk
  const w = make('Snakuma', layout); run(w, 0.1, { x: 200, y: 950 });
  w.move.points.forEach(([x]) => assert.ok(x + w.size * Moves.PEOPLE.Snakuma.half * 1.1 < 700, `Snakuma leaves the middle free (${x})`));
}
for (const name of names.filter(n => Moves.STAYS.includes(style(n)))) {
  const w = make(name, 0); run(w, 5, { x: 200, y: 950 }); run(w, 5, { x: w.x + 90, y: w.y + 90 });
  assert.strictEqual(Moves.roaming(w), false); assert.ok(Math.hypot(w.move.x - w.x, w.move.y - w.move.homeY) < 0.01, `${name} stays`);
}
{ // Mister Happy bows once for each visit
  const w = make('Mister Happy', 0); const bows = (b, t) => { let n = 0, on = false; run(w, t, b, () => { const low = w.move.tall < 0.93; if (low && !on) n++; on = low; }); return n; };
  assert.strictEqual(bows({ x: 200, y: 950 }, 4), 0); assert.strictEqual(bows({ x: w.x + 100, y: w.y + 150 }, 12), 1);
}
for (const layout of [0, 1]) for (const id of new Set(names.map(n => TEXT.defs.find(d => d.name === n).roomId))) { // Never a crowd on the move
  const here = names.map(n => make(n, layout)).filter(w => w.roomId === id), booha = { x: 760, y: 620 }; let now = 9e6, most = 0;
  for (let i = 0; i < 90 * 30; i++) { now += 1000 / 30; if (i % 240 < 60) { booha.x += Math.sin(i / 200) * 4; } here.forEach(w => Moves.tick(w, now, 1 / 30, { booha, speaking: null })); most = Math.max(most, here.filter(w => w.move && w.move.walking && style(w.name) !== 'creep').length); }
  assert.ok(most <= 2, `${id}: ${most} walking at once`);
}

// ── When he stands still ─────────────────────────────────────────────────
for (const name of names) {
  run.now += 5000;
  const w = make(name, 0); run(w, 12, { x: 200, y: 950 });
  run(w, 1, { x: 200, y: 950 }, null, name); const at = [w.move.x, w.move.y];
  run(w, 6, { x: 200, y: 950 }, null, name);
  assert.ok(Math.hypot(w.move.x - at[0], w.move.y - at[1]) < 1, `${name}: still while he talks`);
  const host = make(name, 0); host.cardHost = { status: { map: 'card' } }; run(host, 10, { x: 200, y: 950 });
  assert.ok(!host.move && host.rx === host.x, `${name}: a card host stays on his spot`);
  const hidden = make(name, 0); hidden.revealDone = false; run(hidden, 5, { x: 200, y: 950 }); assert.ok(!hidden.move, `${name}: waits for his entry`);
}
calm = true; { const w = make('Robert', 0); run(w, 10, { x: 200, y: 950 }); assert.ok(!w.move, 'less motion: he stands'); } calm = false;
{ // Booha stands beside Robert for good: he waits, then goes on
  const w = make('Robert', 0), booha = { x: 960, y: 560 }; run(w, 5, booha); assert.strictEqual(Moves.roaming(w), false);
  run(w, 25, booha); assert.ok(w.move.i > 0, 'he does not wait for ever');
}
{ // The same walk at 30, 60 and 120 frames a second
  const dist = fps => { box.Math.random = () => 0.5; const w = make('Robert', 0); let t = 5000; for (let i = 0; i < fps * 5; i++) { t += 1000 / fps; Moves.tick(w, t, 1 / fps, { booha: { x: 200, y: 950 }, speaking: null }); } box.Math.random = Math.random; return Math.hypot(w.move.x - w.x, w.move.y - w.move.homeY); };
  const d = [30, 60, 120].map(dist); assert.ok(Math.max(...d) - Math.min(...d) < 5 && d[0] > 40, `same speed on every screen (${d})`);
}
{ // A refresh in the same room keeps his place; a new card host goes home
  const w = make('Tom Katsu', 0); run(w, 12, { x: 200, y: 950 }); const next = make('Tom Katsu', 0); Moves.carry(w, next);
  assert.ok(next.move === w.move && next.rx === w.rx && next.ry === w.ry);
  const host = make('Tom Katsu', 0); host.cardHost = {}; Moves.carry(w, host); assert.ok(!host.move && host.rx === host.x);
}

// ── Joined to the world ──────────────────────────────────────────────────
const input = world.slice(world.indexOf('  function handleInput('), world.indexOf('  function bindInput('));
const last = input.indexOf('clickCheckWanderers(p.x,p.y,true)');
['clickCheckOddities', 'clickCheckOrbs', 'isNearPortal', 'clickCheckUtsuobaPortal', 'clickCheckMuenbaPortal', 'clickCheckGrimmerglenPortal', 'clickBonusTree', 'clickCheckObserver', 'clickCheckHappyHousePortal', 'clickCheckBarba', 'clickCheckNuppi']
  .forEach(first => assert.ok(input.indexOf(first) > 0 && input.indexOf(first) < last, `${first} is asked before a Wanderer walking past`));
assert.match(world, /if \(walking && \(NPP\[state\.roomId\] \|\| \[\]\)\.some/, 'a tap on an arrow is for the arrow');
assert.match(world, /MOVES\.roaming\(w\) !== !!walking/);
assert.ok(!/hauntAngle \|\| 0\) \+ 0\.0063/.test(world), 'floating is timed by the clock, not by frames');
const page = read('karasuki.html');
assert.ok(page.includes('js/karasuki-wanderer-moves.js') && page.indexOf('js/karasuki-wanderer-moves.js') < page.indexOf('js/karasuki.js'));

assert.ok(/bell: \{/.test(read('js/karasuki-music.js')), 'the bell exists');

console.log('Karasuki walking Wanderers passed.');
