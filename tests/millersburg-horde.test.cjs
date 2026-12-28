#!/usr/bin/env node
'use strict';

// Millersburg Pass 3 (Dec 2026): the encounter (10 questions -> power) and the
// horde fight, run headless with a seeded random source, plus the page wiring.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const loadClassicScript = require('./helpers/load-classic-script.cjs');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const Q = loadClassicScript(path.join(root, 'js/millersburg-questions.js'));
const E = loadClassicScript(path.join(root, 'js/millersburg-encounter.js'));
const H = loadClassicScript(path.join(root, 'js/millersburg-horde.js'));

function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// 1. Power: every right answer helps, and zero still fights.
{
  let prev = null;
  for (let p = 0; p <= E.MAX_POWER; p++) {
    const w = E.weaponFor(p);
    assert(w.shots >= 1 && w.fireMs > 0, `power ${p} can still fight`);
    if (prev) {
      assert(w.fireMs < prev.fireMs, `power ${p} fires faster than ${p - 1}`);
      assert(w.shots >= prev.shots && w.pierce >= prev.pierce && w.bulletSpeed > prev.bulletSpeed, `power ${p} is never weaker`);
    }
    prev = w;
  }
  assert.strictEqual(E.weaponFor(99).power, 10, 'power is capped at 10');
  assert.strictEqual(E.weaponFor(-3).power, 0);
  assert.strictEqual(E.weaponFor(10).perfect, true);
  assert.strictEqual(E.weaponFor(10).shield, 1, 'a perfect quiz earns the shield');
  assert.strictEqual(E.weaponFor(9).shield, 0, '9/10 earns no shield');
}

// 2. Encounter: ten answers, power = right answers, history recorded.
{
  const bank = JSON.parse(read('content/millersburg/dec/questions.json'));
  const round = Q.buildRound({ bank, week: 2, rng: seeded(4) });
  const enc = E.createEncounter(round, { recordAnswer: Q.recordAnswer });
  assert.strictEqual(enc.total, 10);
  let last = null;
  for (let i = 0; i < 10; i++) {
    const item = enc.current();
    const pick = i < 7 ? item.answerIndex : (item.answerIndex + 1) % item.choices.length;
    last = enc.answer(pick);
    assert.strictEqual(last.correct, i < 7, `answer ${i + 1} graded`);
  }
  assert(last.done && enc.done && enc.current() === null);
  assert.strictEqual(enc.correct, 7);
  assert.strictEqual(enc.weapon().power, 7);
  assert.strictEqual(enc.answer(0), null, 'no answers after the tenth');
  const missed = round.slice(7).map((it) => it.id);
  missed.forEach((id) => assert.strictEqual(enc.history[id].misses, 1, `${id} miss recorded`));
}

// 3. The arena turns instead of cropping.
assert.deepStrictEqual(H.worldFor(false), { width: 900, height: 600 });
assert.deepStrictEqual(H.worldFor(true), { width: 600, height: 900 });

// 4. Fight rules.
{
  // Grace: nothing spawns in the first moment.
  const h = H.createHorde({ weapon: E.weaponFor(0), rng: seeded(1) });
  h.step(H.GRACE_MS - 50, null);
  assert.strictEqual(h.state.scarecrows.length, 0, 'no scarecrows during the grace time');
}
{
  // One touch and the run is over, even on a long, slow frame.
  const h = H.createHorde({ weapon: E.weaponFor(0), rng: seeded(2) });
  const s = h.spawn('town');
  s.x = h.state.player.x + 40;
  s.y = h.state.player.y;
  h.step(250, null);
  h.step(250, null);
  assert.strictEqual(h.state.status, 'caught', 'a scarecrow reaching October ends the run');
  const t = h.state.timeMs;
  h.step(1000, null);
  assert.strictEqual(h.state.timeMs, t, 'nothing moves after the run ends');
}
{
  // October shoots by herself and scarecrows fall.
  const h = H.createHorde({ weapon: E.weaponFor(5), rng: seeded(3) });
  const s = h.spawn('farm');
  s.x = h.state.player.x + 220;
  s.y = h.state.player.y;
  for (let i = 0; i < 40 && h.state.kills === 0; i++) h.step(50, null);
  assert.strictEqual(h.state.kills, 1, 'auto-fire takes down a tough scarecrow');
}
{
  // October stays inside the arena and follows a drag target.
  const h = H.createHorde({ weapon: E.weaponFor(0), rng: seeded(5) });
  h.step(1000, { targetX: 5000, targetY: -5000 });
  const b = h.state.player;
  assert(b.x <= h.state.world.width - b.r && b.y >= b.r, 'clamped to the arena');
}

// 4a. Shield (Pass B): a perfect quiz survives one touch.
{
  const h = H.createHorde({ weapon: E.weaponFor(10), rng: seeded(21) });
  h.state.timeMs = H.GRACE_MS + 10;
  assert.strictEqual(h.state.player.shield, 1, 'she starts with the shield');
  const s = h.spawn('town');
  s.x = h.state.player.x + 20; s.y = h.state.player.y;
  const far = h.spawn('town');
  far.x = h.state.player.x + 150; far.y = h.state.player.y;
  const farX = far.x;
  h.step(20, null);
  assert.strictEqual(h.state.status, 'playing', 'the shield takes the first touch');
  assert.strictEqual(h.state.player.shield, 0, 'the shield is used up');
  assert(!h.state.scarecrows.includes(s), 'the one that touched her is knocked down');
  assert(far.x > farX, 'scarecrows nearby are pushed back');
  assert.strictEqual(h.state.kills, 0, 'the blast gives no takedown credit');
  assert(h.takeEvents().includes('shield'), 'the break is heard');
  // While she blinks nothing can catch her.
  const t2 = h.spawn('town');
  t2.x = h.state.player.x; t2.y = h.state.player.y;
  h.step(200, null);
  assert.strictEqual(h.state.status, 'playing', 'safe for a moment after the break');
  // After that, the next touch ends the run.
  for (let i = 0; i < 20 && h.state.status === 'playing'; i++) {
    h.state.scarecrows.forEach((sc) => { sc.x = h.state.player.x; sc.y = h.state.player.y; });
    if (!h.state.scarecrows.length) { const n = h.spawn('town'); n.x = h.state.player.x; n.y = h.state.player.y; }
    h.step(100, null);
  }
  assert.strictEqual(h.state.status, 'caught', 'the second touch catches her');
}
{
  const h = H.createHorde({ weapon: E.weaponFor(9), rng: seeded(22) });
  const s = h.spawn('town');
  s.x = h.state.player.x + 20; s.y = h.state.player.y;
  h.step(20, null);
  assert.strictEqual(h.state.status, 'caught', 'without the shield one touch is enough');
}

// 4c. A touch on the very last tick: the horde turns to straw and the big
//     one walks in while she is safe, so she is never caught at 60 seconds.
{
  const h = H.createHorde({ weapon: E.weaponFor(0), rng: seeded(31) });
  h.state.timeMs = H.DURATION_MS - 10;
  const s = h.spawn('town');
  s.x = h.state.player.x; s.y = h.state.player.y;
  h.step(20, null);
  assert.strictEqual(h.state.status, 'playing', 'a touch on the last tick does not catch her');
  assert(h.state.boss, 'the big one walks in');
}
{
  // Caught before the big one leaves time on the clock; caught by it leaves hits.
  for (let seed = 1; seed <= 12; seed++) {
    const h = H.createHorde({ weapon: E.weaponFor(0), rng: seeded(seed) });
    while (h.state.status === 'playing') h.step(50, null);
    if (h.state.status === 'caught') assert(h.remainingMs > 0 || h.bossHits > 0, `seed ${seed}: caught with something left`);
  }
}

// 4d. The big one (Pass E).
function toBoss(opts) {
  const h = H.createHorde(Object.assign({ weapon: E.weaponFor(5), rng: seeded(41) }, opts));
  h.state.timeMs = H.DURATION_MS - 10;
  for (let i = 0; i < 5; i++) { const s = h.spawn('farm'); s.x = 30 + i * 10; s.y = 30; }
  h.step(20, null);
  return h;
}
{
  const h = toBoss({ bossKind: 'groundskeeper', bossTier: 0 });
  const boss = h.state.boss;
  assert(boss && boss.boss && boss.sprite === 'boss-groundskeeper', 'the boss art of the scarecrow she bumped into');
  assert.deepStrictEqual(h.state.scarecrows, [boss], 'the horde turned to straw');
  assert.strictEqual(h.state.kills, 0, 'the horde wipe gives no takedown credit');
  assert(h.takeEvents().includes('boss'), 'the big one is heard');
  assert.strictEqual(boss.maxHp, H.bossFor(0).hp);
  // No more ordinary scarecrows at level 0.
  for (let i = 0; i < 100; i++) { boss.x = -500; boss.y = -500; h.step(100, null); }
  assert.deepStrictEqual(h.state.scarecrows, [boss], 'level 0 calls no helpers and nothing else spawns');
  assert.strictEqual(h.state.status, 'playing');
  // Beating it is the win.
  boss.hp = 0; boss.dead = true;
  h.step(20, null);
  assert.strictEqual(h.state.status, 'dawn', 'beating the big one is the win');
}
{
  // Levels: more health and speed, helpers from level 2, capped.
  assert(H.bossFor(4).hp > H.bossFor(0).hp && H.bossFor(4).speed > H.bossFor(0).speed);
  assert.strictEqual(H.bossFor(1).calls, 0);
  assert(H.bossFor(2).calls > 0);
  assert.deepStrictEqual(H.bossFor(99), H.bossFor(H.BOSS_MAX_TIER), 'the level is capped');
  const h = toBoss({ bossTier: 3 });
  h.state.boss.x = -500; h.state.boss.y = -500;
  for (let i = 0; i < H.BOSS_CALL_MS / 100 + 2; i++) { h.state.boss.x = -500; h.state.boss.y = -500; h.step(100, null); }
  assert(h.state.scarecrows.length > 1, 'from level 2 it calls in helpers');
}
{
  // Its touch catches her once she is no longer safe; the shield only pushes it.
  const h = toBoss({ bossTier: 0 });
  const b = h.state.player;
  h.state.boss.x = b.x; h.state.boss.y = b.y;
  h.step(100, null);
  assert.strictEqual(h.state.status, 'playing', 'safe while it walks in');
  for (let i = 0; i < 20 && h.state.status === 'playing'; i++) { h.state.boss.x = b.x; h.state.boss.y = b.y; h.step(100, null); }
  assert.strictEqual(h.state.status, 'caught', 'the big one catches her');
  assert(h.bossHits > 0);
  const hs = toBoss({ weapon: E.weaponFor(10), bossTier: 0 });
  for (let i = 0; i < 14; i++) hs.step(100, null);
  const bs = hs.state.boss;
  bs.x = hs.state.player.x + 10; bs.y = hs.state.player.y;
  const hpBefore = bs.hp;
  hs.step(20, null);
  assert.strictEqual(hs.state.status, 'playing');
  assert(!bs.dead && bs.hp < hpBefore && bs.hp >= 1, 'the shield hurts it but never knocks it out');
  // Far from the blast, the big one is untouched.
  const hf = toBoss({ weapon: E.weaponFor(10), bossTier: 0 });
  for (let i = 0; i < 14; i++) hf.step(100, null);
  const bf = hf.state.boss;
  bf.x = hf.state.player.x + 300; bf.y = hf.state.player.y;
  const farHp = bf.hp;
  const farX = bf.x;
  const near = hf.spawn('town');
  near.x = hf.state.player.x - 10; near.y = hf.state.player.y;
  hf.step(20, null);
  assert.strictEqual(hf.state.player.shield, 0, 'a nearby scarecrow broke the shield');
  assert(bf.hp >= farHp - 1 && bf.x >= farX - 30, 'a far big one is neither hurt by the blast nor pushed');
}
{
  // Reduced motion: without BoohaMotion the device setting is used, so no shake.
  const vm = require('vm');
  const src = read('js/millersburg-horde.js');
  const win = { matchMedia: (q) => ({ matches: /reduce/.test(q) }) };
  vm.runInNewContext(src, { window: win, Math, Object, Number, Array, Set, Map });
  const HR = win.BoohaMillersburgHorde;
  const h = HR.createHorde({ weapon: E.weaponFor(10), rng: seeded(32) });
  h.state.timeMs = H.GRACE_MS + 10;
  const s = h.spawn('town');
  s.x = h.state.player.x + 20; s.y = h.state.player.y;
  h.step(20, null);
  assert.strictEqual(h.state.player.shield, 0, 'the shield broke');
  assert.strictEqual(h.state.shakeMs, 0, 'no shake with reduced motion on the device');
}

// 4e. The field boss (Pass F): no horde, one pattern (walk, aim, charge, rest).
{
  const h = H.createHorde({ weapon: E.weaponFor(5), rng: seeded(51), fieldBoss: true, bossKind: 'corn' });
  for (let i = 0; i < 30; i++) h.step(100, { targetX: h.state.player.x, targetY: h.state.player.y });
  const boss = h.state.boss;
  assert(boss && boss.field && boss.pattern, 'the field boss walks in after the grace time');
  assert.strictEqual(boss.maxHp, H.FIELD_HP);
  assert.deepStrictEqual(h.state.scarecrows, [boss], 'no horde');
  const seen = new Set();
  let posAtAim = null;
  for (let i = 0; i < 200 && h.state.status === 'playing'; i++) {
    const p = boss.pattern;
    seen.add(p.phase);
    if (p.phase === 'aim' && !posAtAim) posAtAim = { x: boss.x, y: boss.y };
    if (p.phase !== 'aim') posAtAim = null;
    // Keep October out of the way so the pattern can run.
    h.state.player.x = boss.x < 450 ? 860 : 40; h.state.player.y = boss.y < 300 ? 560 : 40;
    h.state.player.safeMs = 99999;
    h.step(50, null);
    if (posAtAim && p.phase === 'aim') assert.deepStrictEqual({ x: boss.x, y: boss.y }, posAtAim, 'it stands still while it aims');
  }
  ['walk', 'aim', 'dash', 'rest'].forEach((ph) => assert(seen.has(ph), `the pattern has ${ph}`));
  assert.deepStrictEqual(h.state.scarecrows, [boss], 'still no horde');
  boss.hp = 0; boss.dead = true;
  h.step(20, null);
  assert.strictEqual(h.state.status, 'dawn', 'beating the field boss is the win');
}

// 4b. Endings (Pass A): the fight never stops dead.
{
  // Dawn: every scarecrow still standing turns to straw, then the card.
  const h = H.createHorde({ weapon: E.weaponFor(0), rng: seeded(11) });
  h.state.timeMs = H.DURATION_MS - 20;
  h.step(40, null);
  assert(h.state.boss, 'the big one is out');
  for (let i = 0; i < 6; i++) {
    const s = h.spawn('town');
    s.x = 40 + i * 20; s.y = 40;
  }
  h.state.boss.hp = 0; h.state.boss.dead = true;
  h.step(20, null);
  assert.strictEqual(h.state.status, 'dawn', 'dawn after the last second');
  assert(h.state.ending && h.state.ending.kind === 'dawn' && !h.state.ending.done, 'the dawn ending starts');
  const kills = h.state.kills;
  let steps = 0;
  while (!h.state.ending.done && steps++ < 200) {
    h.step(50, { targetX: 0, targetY: 0 });
    assert.strictEqual(h.state.status, 'dawn', 'nothing catches October during the dawn ending');
  }
  assert(h.state.ending.done, 'the dawn ending finishes');
  assert.strictEqual(h.state.scarecrows.length, 0, 'no scarecrow is left standing after dawn');
  assert.strictEqual(h.state.ending.collapsed, 6, 'every one left turned to straw');
  assert.strictEqual(h.state.kills, kills, 'straw at dawn does not count as takedowns');
  assert(h.takeEvents().includes('collapse'), 'the collapse is heard');
}
{
  // Caught: everything freezes, a short beat, then the card. No movement.
  const h = H.createHorde({ weapon: E.weaponFor(0), rng: seeded(12) });
  const s = h.spawn('town');
  s.x = h.state.player.x + 30; s.y = h.state.player.y;
  h.step(250, null);
  assert.strictEqual(h.state.status, 'caught');
  const px = h.state.player.x;
  const sx = s.x;
  h.step(200, { targetX: 0, targetY: 0 });
  assert(!h.state.ending.done, 'the caught beat holds for a moment');
  assert.strictEqual(h.state.player.x, px, 'October does not move during the caught beat');
  assert.strictEqual(s.x, sx, 'scarecrows freeze when she is caught');
  for (let i = 0; i < 10; i++) h.step(100, null);
  assert(h.state.ending.done, 'the caught beat ends');
}
{
  // Booha leaves when the fight ends.
  const h = H.createHorde({ weapon: E.weaponFor(0), rng: seeded(13) });
  h.state.helper.charge = 1;
  assert(h.summon());
  h.state.timeMs = H.DURATION_MS - 10;
  h.step(20, null);
  h.state.boss.hp = 0; h.state.boss.dead = true;
  h.step(20, null);
  assert(!h.state.helper.active, 'Booha is gone at the ending');
}

// 5. Balance (seeded): standing still is not enough; moving with full power
//    usually reaches dawn; more power always lasts longer on average.
function survive(power, seed, dodge) {
  const h = H.createHorde({ weapon: E.weaponFor(power), rng: seeded(seed) });
  let maxSeen = 0;
  let keeper = false;
  while (h.state.status === 'playing') {
    let input = null;
    if (dodge) {
      const b = h.state.player;
      let vx = (450 - b.x) / 90000;
      let vy = (300 - b.y) / 90000;
      h.state.scarecrows.forEach((s) => {
        const d = Math.hypot(s.x - b.x, s.y - b.y);
        if (d < 160) { vx += (b.x - s.x) / (d * d); vy += (b.y - s.y) / (d * d); }
      });
      input = { dx: vx, dy: vy };
    }
    h.step(50, input);
    maxSeen = Math.max(maxSeen, h.state.scarecrows.length);
    if (h.state.scarecrows.some((s) => s.kind === 'groundskeeper')) keeper = true;
    assert(h.state.bullets.length <= H.MAX_BULLETS);
  }
  return { status: h.state.status, ms: h.state.timeMs, maxSeen, keeper };
}
{
  const avg = (power, dodge) => {
    let total = 0;
    for (let seed = 1; seed <= 12; seed++) total += survive(power, seed, dodge).ms;
    return total / 12;
  };
  for (let seed = 1; seed <= 12; seed++) {
    const r = survive(0, seed, false);
    assert.strictEqual(r.status, 'caught', `seed ${seed}: power 0 standing still is caught`);
    assert(r.maxSeen <= H.MAX_SCARECROWS, 'scarecrow cap holds');
  }
  let wins = 0;
  let keeperSeen = false;
  for (let seed = 1; seed <= 12; seed++) {
    const r = survive(10, seed, true);
    if (r.status === 'dawn') wins++;
    if (r.keeper) keeperSeen = true;
  }
  assert(wins >= 10, `full power and moving reaches dawn most of the time (${wins}/12)`);
  assert(keeperSeen, 'the groundskeeper shows up in a long run');
  const a0 = avg(0, true);
  const a5 = avg(5, true);
  const a10 = avg(10, true);
  assert(a0 < a5 && a5 < a10, `more power lasts longer (${a0 | 0} < ${a5 | 0} < ${a10 | 0} ms)`);
}

// 6. Page wiring.
{
  const page = read('millersburg.html');
  const order = ['js/calendar.js', 'js/core/adventure-core.js', 'js/core/save-file.js', 'js/core/score-system.js',
    'js/core/unlock-system.js', 'js/core/media-config.js', 'js/daily-check.js', 'js/millersburg-questions.js',
    'js/core/maze-world-entrances.js', 'js/millersburg-encounter.js', 'js/millersburg-horde.js', 'js/millersburg.js']
    .map((f) => page.indexOf(`<script src="./${f}"></script>`));
  assert(order.every((i) => i >= 0), 'page loads the whole stack');
  assert.deepStrictEqual([...order].sort((a, b) => a - b), order, 'page loads it in dependency order');
  assert(page.includes('<script src="./js/token.js"></script>'), 'page is behind the Booha Gate token check');
  assert(page.includes('href="maze.html"'), 'a way back to the maze');

  const js = read('js/millersburg.js');
  assert.match(js, /if \(window\.BOOHA_READY\) init\(\);\s*else document\.addEventListener\('booha:ready', init, \{ once: true \}\);/,
    'waits for the save before checking the gate');
  assert.match(js, /if \(!gate\.open\) \{ showClosed\(gate\); return; \}/, 'a closed gate shows the closed screen');
  assert.match(js, /state\.released === false\) \{\s*\$\('mb-closed-en'\)\.textContent = 'Coming soon\.';/,
    'opening the page directly while held shows coming soon');
  assert.match(js, /H\.worldFor\(portrait\)/, 'portrait screens get the turned arena');
  assert.match(js, /document\.hidden\) \{ stopLoop\(\);/, 'the fight pauses when the app is hidden');
  assert.match(js, /st\.ending && st\.ending\.done\) \{\s*raf = 0;\s*showResult\(\);/, 'the card waits for the ending to finish');
  assert(js.includes("if (weapon.shield) lines.push('Shield: survives one touch');"), 'the power screen shows the shield');
  assert(page.includes('id="mb-result-close"') && page.includes('id="mb-result-straw"'), 'the card has the how-close bar and the straw line');

  for (const f of ['millersburg.html', 'js/millersburg.js', 'js/millersburg-encounter.js', 'js/millersburg-horde.js', 'theme/millersburg.css']) {
    const src = read(f);
    assert(!src.includes('—'), `${f}: no em dashes`);
    assert(!/\p{Extended_Pictographic}/u.test(src.replace(/★/g, '')), `${f}: no emoji`);
  }
}

console.log('Millersburg horde test passed: power ladder, encounter scoring, turned arena, touch/shoot rules, seeded balance, page wiring.');
