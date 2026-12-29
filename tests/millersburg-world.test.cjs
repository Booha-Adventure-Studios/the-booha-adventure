#!/usr/bin/env node
'use strict';

// Millersburg Pass 4 (Dec 2026): rooms, art, October's welcome, sounds and
// the save section. Room map, saved records, sync never treating Millersburg
// progress as an empty device, art drawn (and turned in portrait), page wiring.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const loadClassicScript = require('./helpers/load-classic-script.cjs');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const exists = (f) => fs.existsSync(path.join(root, f));
const R = loadClassicScript(path.join(root, 'js/millersburg-rooms.js'));
const S = loadClassicScript(path.join(root, 'js/millersburg-save.js'));
const H = loadClassicScript(path.join(root, 'js/millersburg-horde.js'));
const E = loadClassicScript(path.join(root, 'js/millersburg-encounter.js'));

// 1. Room map: 15 rooms, areas by number, every exit two-way, all reachable.
{
  const ids = Object.keys(R.ROOMS).sort();
  assert.deepStrictEqual(ids, Array.from({ length: 15 }, (_, i) => `room_${String(i + 1).padStart(2, '0')}`));
  ids.forEach((id) => {
    const n = Number(id.slice(5));
    const area = n <= 6 ? 'town' : n <= 10 ? 'farm' : 'corn';
    assert.strictEqual(R.areaOf(id), area, `${id} is in the ${area}`);
    assert(exists(R.ART.room(id)), `${R.ART.room(id)} exists`);
    const dirs = R.exitsOf(id).map((e) => e.dir);
    assert.strictEqual(new Set(dirs).size, dirs.length, `${id}: one exit per direction`);
    R.exitsOf(id).forEach((e) => {
      assert(R.isRoom(e.to), `${id} -> ${e.to} is a room`);
      const opposite = { up: 'down', down: 'up', left: 'right', right: 'left' }[e.dir];
      assert(R.exitsOf(e.to).some((back) => back.to === id && back.dir === opposite),
        `${id} ${e.dir} -> ${e.to} has a ${opposite} way back`);
      assert(e.x >= 0 && e.x <= R.WORLD_W && e.y >= 0 && e.y <= R.WORLD_H, `${id}: exit inside the room`);
    });
  });
  const seen = new Set([R.START]);
  const todo = [R.START];
  while (todo.length) R.neighbours(todo.pop()).forEach((n) => { if (!seen.has(n)) { seen.add(n); todo.push(n); } });
  assert.strictEqual(seen.size, 15, 'every room can be reached from room_01');
  assert.strictEqual(R.START, 'room_01', 'the welcome sign is the first room');
  assert(R.exitsOf('room_06').some((e) => e.to === 'room_07'), 'town leads to the farm');
  assert(R.exitsOf('room_10').some((e) => e.to === 'room_11'), 'farm leads to the corn');
}

// 2. Art on disk.
['town', 'farm', 'corn'].forEach((a) => assert(exists(R.ART.arena(a)), `arena ${a}`));
['town', 'farm', 'corn', 'groundskeeper'].forEach((k) => {
  assert(exists(R.ART.wanderer(k)) && exists(R.ART.portrait(k)) && exists(R.ART.horde(k)), `${k} art`);
});
assert(exists(R.ART.horde('booha')) && exists(R.ART.october), 'Booha sprite and October');
{
  const mp3 = fs.statSync(path.join(root, 'assets/audio/millersburg-music.mp3')).size;
  assert(mp3 > 500000 && mp3 < 3000000, `Millersburg music is a 128 kbps world track (${mp3} bytes)`);
}

// 3. Wanderers: the area's own scarecrow, sometimes the groundskeeper.
{
  assert.strictEqual(R.wandererFor('room_08', () => 0.9), 'farm');
  assert.strictEqual(R.wandererFor('room_12', () => 0.9), 'corn');
  assert.strictEqual(R.wandererFor('room_03', () => 0.01), 'groundskeeper');
}

// Pass D: six scarecrows a week, the same on every device, beaten ones gone.
{
  const keys = ['2026-12-06|w1', '2026-12-13|w2', '2026-12-20|w3', '2026-12-27|w4', '2027-01-03|w1'];
  const seen = new Set();
  keys.forEach((key) => {
    const lay = R.weeklyLayout(key);
    assert.strictEqual(lay.length, R.WEEKLY_COUNT, 'six a week');
    assert.deepStrictEqual(R.weeklyLayout(key), lay, 'same key, same layout');
    assert.strictEqual(new Set(lay.map((s) => s.room)).size, 6, 'one per room');
    assert(lay.every((s) => R.isRoom(s.room) && s.room !== R.START), 'never the entry room');
    assert.deepStrictEqual(lay.map((s) => R.areaOf(s.room)), ['town', 'town', 'farm', 'farm', 'corn', 'corn']);
    assert.deepStrictEqual(lay.map((s) => s.kind), ['corn', 'corn', 'farm', 'farm', 'town', 'groundskeeper'], 'easier near the entry');
    for (let i = 1; i < lay.length; i++) assert(R.DISTANCE[lay[i].room] >= R.DISTANCE[lay[i - 1].room], 'nearest first');
    seen.add(lay.map((s) => s.room).join());
    assert.strictEqual(R.scarecrowIn(lay, lay[0].room, []), 'corn');
    assert.strictEqual(R.scarecrowIn(lay, lay[0].room, [lay[0].room]), null, 'a beaten scarecrow is gone');
    assert.strictEqual(R.scarecrowIn(lay, R.START, []), null, 'the entry is quiet');
  });
  assert(seen.size >= 3, 'the rooms change from week to week');

  const S = loadClassicScript(path.join(root, 'js/millersburg-save.js'));
  assert.deepStrictEqual(S.normalize({}).cleared, { week: '', rooms: [] });
  assert.deepStrictEqual(S.normalizeCleared({ week: 'k', rooms: ['room_02', 'room_02', 'nope', 3] }, R.isRoom),
    { week: 'k', rooms: ['room_02'] }, 'cleared rooms are checked and kept once');
  const js = read('js/millersburg.js');
  assert(/if \(won && layout\.some\(sp => sp\.room === roomId\)\) S\.markCleared\(weekKey, roomId\);/.test(js), 'a win beats the room\'s scarecrow');
  assert(/\$\('mb-result-again'\)\.hidden = won;/.test(js), 'a beaten scarecrow cannot be fought again');
  assert(read('millersburg.html').includes('id="mb-left"'), 'the top bar shows how many are left');
  // Pass F: the field boss waits by the welcome sign once all six are beaten.
  assert.strictEqual(R.FIELD_BOSS_ROOM, R.START);
  keys.forEach((key) => assert(['corn', 'farm', 'town', 'groundskeeper'].includes(R.fieldBossKind(key))));
  assert(new Set(keys.map(R.fieldBossKind)).size >= 2, 'the field boss changes from week to week');
  assert(/fieldBoss = !here && left <= 0 && roomId === R\.FIELD_BOSS_ROOM && !S\.fieldBossBeaten\(weekKey\);/.test(js),
    'only after all six, only in the entry room, only until beaten');
  assert(/kind: fieldBoss \? 'groundskeeper' : kind/.test(js), 'the field boss asks spelling');
  assert(/if \(won && st\.fieldBoss\) S\.markFieldBoss\(weekKey\);/.test(js), 'beating it clears the week');
  assert(!read('millersburg.html').includes('Survive until dawn'), 'the how-to line no longer says dawn');
  // Pass G: the notebook opens from the entry room; October stands still while it is up.
  const pageG = read('millersburg.html');
  assert(pageG.includes('id="mb-notebook-btn"') && pageG.includes('id="mb-notebook"'), 'the notebook button and page');
  assert(/\$\('mb-notebook-btn'\)\.hidden = roomId !== R\.START;/.test(js), 'only in the entry room');
  assert(/return !\$\('mb-welcome'\)\.hidden \|\| !\$\('mb-notebook'\)\.hidden;/.test(js), 'no walking while it is open');
  assert(/closest\('\.mb-exit, \.mb-wanderer, \.mb-notebook-btn'\)/.test(js), 'tapping the button does not walk');
  assert(/el\.inert = true;/.test(js) && /el\.inert = false;/.test(js), 'the room and top bar are inert while it is open');
  assert(/if \(e\.key === 'Tab'\) \{ e\.preventDefault\(\); \$\(document\.activeElement === \$\('mb-notebook-close'\) \? 'mb-notebook-full' : 'mb-notebook-close'\)\.focus\(\); \}/.test(js), 'Tab stays in the notebook');
  // Pass E: the big one uses the bumped scarecrow's boss art and the saved level.
  assert(/bossKind: kind, bossTier: S\.read\(R\.isRoom\)\.bigOnes/.test(js), 'the big one gets its kind and level');
  assert(/sprites\[`boss-\$\{kind\}`\] = image\(R\.ART\.boss\(kind\)\);/.test(js), 'the boss art is loaded');
  ['town', 'farm', 'corn', 'groundskeeper'].forEach((k) => {
    assert(fs.existsSync(path.join(root, 'assets/img/millersburg-encounters', `boss-${k}.webp`)), `boss-${k}.webp on disk`);
  });
}

// 4. Save section: normalized, and only its own section is written.
{
  let store = { scores: { keep: 1 }, millersburg: { welcomed: 'yes', runs: -3, lastRoom: 'room_99',
    history: { 'dec-mb-s01': { misses: 2, types: { comprehension: 1, bogus: -1 } }, '../evil': { misses: 9 } } } };
  const ctx = {
    window: {
      BoohaSaveFile: {
        load: () => JSON.parse(JSON.stringify(store)),
        patch: (section, obj) => { store[section] = Object.assign(store[section] || {}, obj); return true; },
      },
    },
    module: undefined,
  };
  vm.createContext(ctx);
  vm.runInContext(read('js/millersburg-save.js'), ctx);
  const save = ctx.window.BoohaMillersburgSave;
  const now = save.read(R.isRoom);
  assert.strictEqual(now.welcomed, false, 'only true counts as welcomed');
  assert.strictEqual(now.runs, 0, 'bad counts become 0');
  assert.strictEqual(now.lastRoom, null, 'unknown rooms are dropped');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(now.history)), { 'dec-mb-s01': { misses: 2, types: { comprehension: 1 } } },
    'history keeps question ids only, with clean counts');

  save.markWelcomed();
  save.saveRoom('room_07');
  const first = save.recordRun({ kills: 12, dawn: false });
  const second = save.recordRun({ kills: 9, dawn: true });
  assert.strictEqual(first.newBest, true);
  assert.strictEqual(second.newBest, false);
  const after = save.read(R.isRoom);
  assert.strictEqual(after.welcomed, true);
  assert.strictEqual(after.lastRoom, 'room_07');
  assert.deepStrictEqual([after.runs, after.dawns, after.bestKills], [2, 1, 12]);
  assert.strictEqual(after.bigOnes, 1, 'a win beats a big one, so the next one is a level up');
  save.recordRun({ kills: 3, dawn: true, fieldBoss: true });
  assert.strictEqual(save.read(R.isRoom).bigOnes, 1, 'the field boss does not raise the big one\'s level');
  assert.strictEqual(save.fieldBossBeaten('wk'), false);
  save.markFieldBoss('wk');
  assert.strictEqual(save.fieldBossBeaten('wk'), true);
  assert.strictEqual(save.fieldBossBeaten('next-wk'), false, 'a new week brings it back');
  // Pass G: October's notebook records.
  save.recordQuiz(7);
  save.recordQuiz(10);
  save.recordQuiz(4);
  let nb = save.read(R.isRoom);
  assert.deepStrictEqual([nb.bestQuiz, nb.perfects], [10, 1], 'best quiz and perfect quizzes');
  save.markFieldBoss('2026-12-06|december-w1');
  save.markFieldBoss('2026-12-06|december-w1');
  nb = save.read(R.isRoom);
  assert.deepStrictEqual([nb.weeksCleared, nb.weekStreak], [1, 1], 'a week counts once');
  save.markFieldBoss('2026-12-13|december-w2');
  nb = save.read(R.isRoom);
  assert.deepStrictEqual([nb.weeksCleared, nb.weekStreak], [2, 2], 'the next week grows the streak');
  save.markFieldBoss('2026-12-27|december-w4');
  nb = save.read(R.isRoom);
  assert.deepStrictEqual([nb.weeksCleared, nb.weekStreak], [3, 1], 'a missed week starts the streak again');
  save.markFieldBoss('2026-12-27|december-w4|dev-jan-2');
  nb = save.read(R.isRoom);
  assert.strictEqual(nb.weeksCleared, 3, 'a dev week never counts');
  // Dev weeks never touch the live week's progress.
  const live = '2027-01-03|january-w1';
  const dev = '2027-01-03|january-w1|dev-jan-2';
  save.markCleared(live, 'room_02');
  save.markFieldBoss(live);
  const liveCount = save.read(R.isRoom).weeksCleared;
  save.markCleared(dev, 'room_05');
  save.markFieldBoss(dev);
  save.resetCleared(dev);
  assert.strictEqual(save.clearedFor(live).join(), 'room_02', 'dev play keeps the live clears');
  assert.strictEqual(save.fieldBossBeaten(live), true, 'dev play keeps the live field boss');
  assert.strictEqual(save.clearedFor(dev).length, 0, 'the dev reset only resets the dev week');
  // Clearing the same live week again never counts twice.
  save.resetCleared(live);
  save.markFieldBoss(live);
  assert.strictEqual(save.read(R.isRoom).weeksCleared, liveCount, 'a week counts once, even after a reset');
  assert.strictEqual(second.bigOnes, 1);
  assert.deepStrictEqual(store.scores, { keep: 1 }, 'other sections untouched');
}

// 5. Sync: Millersburg progress alone keeps a save from counting as empty.
{
  const src = read('js/sync-client.js');
  const start = src.indexOf('  function isEmpty(blob, d) {');
  const end = src.indexOf('\n  }\n', start) + 4;
  const isEmpty = vm.runInNewContext(`(${src.slice(start, end).trim().replace(/^function isEmpty/, 'function')})`);
  assert.strictEqual(isEmpty('adventure', {}), true, 'a blank save is still empty');
  assert.strictEqual(isEmpty('adventure', { millersburg: { runs: 2 } }), false, 'fights count');
  assert.strictEqual(isEmpty('adventure', { millersburg: { history: { 'dec-mb-s01': { misses: 0, types: {} } } } }), false, 'answers count');
  assert.strictEqual(isEmpty('adventure', { millersburg: { welcomed: true } }), false, 'having been welcomed counts');
}

// 6. Fight art: arena and sprites draw; portrait turns the arena 90 degrees;
//    sound cues come out of the fight.
{
  const calls = [];
  const ctx2d = new Proxy({}, {
    get: (_, k) => (k in ctx2dState ? ctx2dState[k] : (...args) => { calls.push([k, args]); }),
    set: (_, k, v) => { ctx2dState[k] = v; return true; },
  });
  const ctx2dState = { createRadialGradient: () => ({ addColorStop() {} }) };
  const img = { complete: true, naturalWidth: 96, naturalHeight: 96 };
  const art = { arena: { complete: true, naturalWidth: 1152, naturalHeight: 768 },
    sprites: { october: img, town: img, farm: img, corn: img, groundskeeper: img } };

  const land = H.createHorde({ weapon: E.weaponFor(5), rng: () => 0.3 });
  land.spawn('farm');
  land.draw(ctx2d, art);
  assert(calls.some(([k, a]) => k === 'drawImage' && a[0] === art.arena && a[3] === 900 && a[4] === 600), 'landscape arena fills 900 x 600');
  assert(calls.filter(([k, a]) => k === 'drawImage' && a[0] === img).length >= 2, 'scarecrow and October sprites drawn');

  calls.length = 0;
  const port = H.createHorde({ width: 600, height: 900, weapon: E.weaponFor(5), rng: () => 0.3 });
  port.draw(ctx2d, art);
  assert(calls.some(([k, a]) => k === 'rotate' && Math.abs(a[0] - Math.PI / 2) < 1e-9), 'portrait turns the arena');
  assert(calls.some(([k, a]) => k === 'drawImage' && a[0] === art.arena && a[3] === 900 && a[4] === 600), 'turned arena still drawn at its own shape');

  calls.length = 0;
  H.createHorde({ weapon: E.weaponFor(0) }).draw(ctx2d, null);
  assert(calls.some(([k]) => k === 'fillRect'), 'no art yet: gray box');

  const h = H.createHorde({ weapon: E.weaponFor(10), rng: () => 0.4 });
  const s = h.spawn('farm');
  s.x = h.state.player.x + 200; s.y = h.state.player.y;
  for (let i = 0; i < 30; i++) h.step(50, null);
  const events = h.takeEvents();
  assert(events.includes('shot') && events.includes('down'), `fight reports shot and down (${events.join(',')})`);
  assert.deepStrictEqual(h.takeEvents(), [], 'events are taken once');

  let r = 7;
  const rng = () => { r = (r * 1664525 + 1013904223) >>> 0; return r / 4294967296; };
  const keeperFight = H.createHorde({ weapon: E.weaponFor(10), keeperFromMs: 2000, keeperEveryMs: 3000, rng });
  let keeperAt = null;
  for (let t = 0; t < 8000 && keeperAt === null; t += 50) {
    keeperFight.step(50, null);
    if (keeperFight.state.scarecrows.some((x) => x.kind === 'groundskeeper')) keeperAt = keeperFight.state.timeMs;
  }
  assert(keeperAt !== null && keeperAt <= 5100, `a groundskeeper encounter brings him early (${keeperAt} ms; normally 37000)`);
}

// 7. Page wiring.
{
  const page = read('millersburg.html');
  const order = ['js/core/adventure-core.js', 'js/core/game-registry.js', 'js/core/score-system.js', 'js/core/unlock-system.js',
    'js/core/media-config.js', 'js/booha-sfx.js', 'js/millersburg-questions.js', 'js/core/maze-world-entrances.js',
    'js/millersburg-rooms.js', 'js/millersburg-save.js', 'js/millersburg-sfx.js', 'js/millersburg-encounter.js',
    'js/millersburg-horde.js', 'js/millersburg.js'].map((f) => page.indexOf(`<script src="./${f}"></script>`));
  assert(order.every((i) => i >= 0), 'page loads Adventure and Millersburg dependencies');
  assert.deepStrictEqual([...order].sort((a, b) => a - b), order, 'in dependency order');
  ['mb-room', 'mb-exits', 'mb-wanderer', 'mb-welcome', 'mb-welcome-ok', 'mb-quiz-face', 'mb-result-best', 'mb-result-room']
    .forEach((id) => assert(page.includes(`id="${id}"`), `page has #${id}`));
  assert.match(page, /ここからは英語オンリーで。<span class="mb-nowrap">Let's go!!<\/span>/, 'October explains English only in Japanese');

  const js = read('js/millersburg.js');
  assert.match(js, /if \(S\.read\(\)\.welcomed\) return;/, 'the welcome shows once');
  assert.match(js, /S\.markWelcomed\(\);/);
  assert.match(js, /if \(result\.done\) \{ S\.saveHistory\(history\); S\.recordQuiz\(encounter\.correct\); showPower\(\); \}/, 'answers are saved after the tenth');
  assert.match(js, /const totals = S\.recordRun\(\{ kills: st\.kills, dawn: won, fieldBoss: st\.fieldBoss \}\);/, 'every fight is recorded');
  assert.match(js, /enterRoom\(saved\.lastRoom \|\| R\.START, false\)/, 'a visit starts where the last one ended');
  assert.match(js, /const events = horde\.takeEvents\(\);\s*events\.forEach\(e => sfx\(e === 'collapse' \? 'down' : e\)\);/, 'fight sounds follow the fight');
  assert.match(js, /show\('room'\);\s*placeExits\(\);/, 'exits are measured after the room is visible');
  assert.match(js, /document\.addEventListener\('pointerdown', \(\) => \{ sfx\('unlock'\); playMillersburgMusic\(\); \}, \{ once: true, capture: true \}\);/,
    'music starts on the first tap');
  // Since the audio pass the queue lives in js/millersburg-audio.js and
  // ducks through onBusy (tests/millersburg-audio.test.cjs checks the timing).
  assert.match(js, /onBusy: duckMusic/, 'music drops while a clip plays and comes back after');
  assert.match(js, /if \(document\.hidden\) \{ try \{ music\.pause\(\); \} catch \(_\) \{\} \}/, 'music pauses in the background');

  for (const f of ['millersburg.html', 'js/millersburg.js', 'js/millersburg-rooms.js', 'js/millersburg-save.js',
    'js/millersburg-sfx.js', 'js/millersburg-horde.js', 'theme/millersburg.css']) {
    const src = read(f);
    assert(!src.includes('—'), `${f}: no em dashes`);
    assert(!/\p{Extended_Pictographic}/u.test(src.replace(/★/g, '')), `${f}: no emoji`);
  }
}

console.log('Millersburg world test passed: 15-room map, art on disk, wanderers, save section, sync emptiness, fight art and sounds, page wiring.');
