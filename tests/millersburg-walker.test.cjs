#!/usr/bin/env node
'use strict';

// Millersburg Pass 6 (Dec 2026): October walks the rooms. Tap or drag to
// walk; walking onto an exit arrow changes rooms (never straight back out
// on arrival); bumping into the wandering scarecrow starts the encounter
// (after a short grace time). Farther up the road looks smaller.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const loadClassicScript = require('./helpers/load-classic-script.cjs');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const W = loadClassicScript(path.join(root, 'js/millersburg-walker.js'));
const R = loadClassicScript(path.join(root, 'js/millersburg-rooms.js'));

const exitsOf = (id) => R.exitsOf(id).map((e) => ({ dir: e.dir, to: e.to, x: e.x, y: e.y }));
const walkUntil = (w, floor, max, input, stop) => {
  for (let i = 0; i < max; i++) { W.step(w, 1 / 60, floor, input); if (stop && stop()) return i; }
  return max;
};

// 1. Depth: smaller up the road, full size on the near road, matches the scarecrow's old scale.
{
  assert(W.depth(430) < W.depth(600) && W.depth(600) < W.depth(900));
  assert.strictEqual(W.depth(600), 0.75);
  assert.strictEqual(W.depth(900), 1);
  assert(W.depth(0) >= 0.5 && W.depth(2000) <= 1.1, 'clamped');
}

// 2. Floor: narrowed to what a phone shows, never wider than the room's floor.
{
  const full = W.floorFor(null);
  assert.deepStrictEqual(full, W.FLOOR);
  const phone = W.floorFor({ x0: 500, x1: 1036, y0: 0, y1: 1024 });
  assert(phone.x0 >= 540 && phone.x1 <= 996, 'kept on screen');
  // Every arrow is reachable: inside the floor, or within reach of its edge.
  for (const id of Object.keys(R.ROOMS)) {
    exitsOf(id).forEach((e) => {
      const fx = Math.max(full.x0, Math.min(full.x1, e.x));
      const fy = Math.max(full.y0, Math.min(full.y1, e.y));
      assert(Math.hypot(fx - e.x, fy - e.y) < W.EXIT_R, `${id} ${e.dir} arrow is reachable`);
    });
  }
}

// 3. Arriving: she appears inside the room at the arrow she came through,
//    and does not leave again until she has walked a little.
{
  const exits = exitsOf('room_05');
  const fromBelow = W.spawnPoint('up', exits, null); // walked up from room_02, arrives at the bottom
  const bottom = exits.find((e) => e.dir === 'down');
  assert(fromBelow.y < bottom.y && Math.hypot(fromBelow.x - bottom.x, fromBelow.y - bottom.y) > W.EXIT_R, 'inside, past the arrow');
  const fromRight = W.spawnPoint('left', exits, null); // walked left, arrives at the right arrow
  const right = exits.find((e) => e.dir === 'right');
  assert(fromRight.x < right.x && Math.hypot(fromRight.x - right.x, fromRight.y - right.y) > W.EXIT_R);
  const fresh = W.spawnPoint(null, exits, null);
  assert(fresh.x > W.FLOOR.x0 && fresh.x < W.FLOOR.x1, 'first visit: middle of the road');

  const w = W.createWalker(fromBelow);
  W.arrive(w, { x: bottom.x, y: bottom.y - 10 }); // even standing on the arrow
  assert.strictEqual(W.exitAt(w, exits), null, 'no bounce back on arrival');
}

// 4. Walking: reaches a tapped spot, faces the way she goes, swaps frames, stops.
{
  const w = W.createWalker({ x: 768, y: 800 });
  W.setTarget(w, { x: 400, y: 800 }, null);
  W.step(w, 1 / 60, null, null);
  assert.strictEqual(w.face, -1, 'faces left');
  assert(w.walking);
  const frames = new Set();
  walkUntil(w, null, 600, null, () => { frames.add(w.frame); return !w.walking; });
  assert(Math.abs(w.x - 400) < 3, 'arrives');
  assert(frames.has(0) && frames.has(1), 'walking frames alternate');
  assert.strictEqual(w.walking, false);
  // A tap in the sky is kept on the floor.
  W.setTarget(w, { x: 768, y: 50 }, null);
  walkUntil(w, null, 900, null, () => !w.walking);
  assert(w.y >= W.FLOOR.y0, 'stays on the floor');
  // Arrow keys.
  const before = w.x;
  walkUntil(w, null, 30, { keys: { dx: 1, dy: 0 } });
  assert(w.x > before, 'arrow keys move her');
}

// 5. Exits: walking onto an arrow after arriving changes rooms.
{
  const exits = exitsOf('room_01');
  const w = W.createWalker();
  W.arrive(w, W.spawnPoint(null, exits, null));
  const up = exits.find((e) => e.dir === 'up');
  W.setTarget(w, up, null);
  let hit = null;
  walkUntil(w, null, 900, null, () => (hit = W.exitAt(w, exits)));
  assert(hit && hit.dir === 'up' && hit.to === 'room_04', 'up arrow leads to room_04');
}

// 6. Scarecrow: a bump counts only after the grace time; chasing reaches it.
{
  const w = W.createWalker();
  W.arrive(w, { x: 700, y: 780 });
  const s = { x: 720, y: 785 };
  assert.strictEqual(W.bumped(w, s), false, 'grace time on arrival');
  walkUntil(w, null, Math.ceil(W.BUMP_GRACE * 60) + 2);
  assert.strictEqual(W.bumped(w, s), true, 'touching after the grace time');
  assert.strictEqual(W.bumped(w, { x: 700, y: 900 }), false, 'far down the road is not a bump');
  W.arrive(w, { x: 400, y: 700 });
  const far = { x: 1100, y: 820 };
  const steps = walkUntil(w, null, 1200, { chase: far }, () => W.bumped(w, far));
  assert(steps < 1200, 'chasing the scarecrow reaches it');
}

// 7. Page wiring.
{
  const page = read('millersburg.html');
  const js = read('js/millersburg.js');
  const css = read('theme/millersburg.css');
  const walker = page.indexOf('<script src="./js/millersburg-walker.js"></script>');
  assert(walker > 0 && walker < page.indexOf('<script src="./js/millersburg.js"></script>'), 'walker loads before the page');
  assert(page.includes('id="mb-october"') && page.includes('id="mb-october-img"'), 'October on the page');
  ['october-stand.webp', 'october-walk.webp'].forEach((f) => {
    assert(js.includes(`assets/img/millersburg-encounters/${f}`), `${f} used`);
    assert(fs.existsSync(path.join(root, 'assets/img/millersburg-encounters', f)), `${f} on disk`);
  });
  assert(/\$\('mb-wanderer'\)\.addEventListener\('click', chaseScarecrow\);/.test(js), 'tapping the scarecrow walks to it');
  assert(!/addEventListener\('click', startEncounter\)[^;]*;[^\n]*mb-wanderer/.test(js) &&
    !/\$\('mb-wanderer'\)\.addEventListener\('click', startEncounter\)/.test(js), 'no encounter from a tap alone');
  assert(/walkTo\(exitPointOf\(btn\)\)/.test(js), 'tapping an arrow walks to it');
  assert(/if \(!welcomeOpen && hasScarecrow && W\.bumped\(walker, wander\)\) \{/.test(js), 'a bump starts the encounter');
  assert(/enterRoom\(ex\.to, true, ex\.dir\);/.test(js), 'walking onto an arrow changes rooms');
  assert(/btn\.dataset\.wx = String\(\(x \+ c\.ox\) \/ c\.scale\);/.test(js), 'arrows are walked onto where they show on screen');
  assert(/\.mb-room \{[^}]*isolation: isolate;/.test(css), 'room is its own layer (z-index by feet stays inside it)');
  assert(/\.mb-fade \{[^}]*z-index: 2000;/.test(css), 'the fade covers October and the scarecrow');
  for (const f of ['js/millersburg-walker.js', 'js/millersburg.js', 'theme/millersburg.css', 'millersburg.html']) {
    const src = read(f);
    assert(!src.includes('—'), `${f}: no em dashes`);
    assert(!/\p{Extended_Pictographic}/u.test(src.replace(/★/g, '')), `${f}: no emoji`);
  }
}

console.log('Millersburg walker test passed: depth, floor on any screen, arrival without bouncing out, tap and key walking, exits by touch, scarecrow bump after grace, page wiring.');
