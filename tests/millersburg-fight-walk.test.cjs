#!/usr/bin/env node
'use strict';

// Millersburg (Dec 2026): October walks in the fight like she does in town.
// Standing still she keeps her fighting stance (october-fight.webp); moving,
// she swaps the town's stand and walk frames, bobs, and faces the way she
// goes. A short still time keeps a slow drag from flickering, and pushing
// into a wall counts as standing still.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const loadClassicScript = require('./helpers/load-classic-script.cjs');

const root = path.join(__dirname, '..');
const H = loadClassicScript(path.join(root, 'js/millersburg-horde.js'));
const js = fs.readFileSync(path.join(root, 'js/millersburg.js'), 'utf8');

// Fight time stays inside the grace time (no scarecrows yet), so only October moves.
const fresh = () => H.createHorde({ weapon: { power: 0 }, rng: () => 0.5 });
const run = (h, ms, input) => { for (let t = 0; t < ms; t += 20) h.step(20, input); };

// 1. Pose: still at the start, walking while moving, back to still after STILL_MS.
{
  const h = fresh();
  const b = h.state.player;
  assert.strictEqual(b.moving, false, 'starts still');
  assert.strictEqual(b.frame, 0, 'starts on the stand frame');
  h.step(20, { dx: 1, dy: 0 });
  assert.strictEqual(b.moving, true, 'walking once she moves');
  assert.strictEqual(b.face, 1, 'faces right going right');
  const frames = new Set();
  for (let i = 0; i < 30; i++) { h.step(20, { dx: 1, dy: 0 }); frames.add(b.frame); }
  assert.deepStrictEqual([...frames].sort(), [0, 1], 'stand and walk frames take turns');
  run(h, 100, { dx: -1, dy: 0 });
  assert.strictEqual(b.face, -1, 'faces left going left');
  run(h, 100, { dx: 0, dy: 1 });
  assert.strictEqual(b.face, -1, 'straight up or down keeps her facing');
  h.step(H.STILL_MS - 40, null);
  assert.strictEqual(b.moving, true, 'a short pause keeps the walk (no flicker on a slow drag)');
  run(h, 80, null);
  assert.strictEqual(b.moving, false, 'still again after STILL_MS');
  assert.strictEqual(b.frame, 0, 'back on the stand frame');
}

// 2. A wall is standing still; a drag target walks her and stops on arrival.
{
  const h = fresh();
  const b = h.state.player;
  b.x = h.state.world.width - b.r;
  run(h, 300, { dx: 1, dy: 0 });
  assert.strictEqual(b.moving, false, 'pushing into the wall is not walking');
  run(h, 60, { targetX: b.x - 200, targetY: b.y });
  assert.strictEqual(b.moving, true, 'drag target: walking');
  assert.strictEqual(b.face, -1, 'drag target: faces the way she goes');
  run(h, 1000, { targetX: b.x, targetY: b.y });
  assert.strictEqual(b.moving, false, 'arrived: still');
}

// 3. Drawing: fight stance when still, town frames (flipped to face) when walking.
{
  const calls = [];
  const noop = () => proxy;
  const proxy = new Proxy(function () {}, {
    get: (t, k) => {
      if (k === 'drawImage') return (img, ...a) => { calls.push({ img: img && img.name, a }); };
      if (k === 'scale') return (x, y) => { calls.push({ scale: [x, y] }); };
      return noop;
    },
    set: () => true,
    apply: () => proxy
  });
  const img = (name) => ({ name, complete: true, naturalWidth: 10 });
  const art = { sprites: { october: img('fight'), octoberCaught: img('caught'), octoberStand: img('stand'), octoberWalk: img('walk') } };
  const playerImgs = () => calls.filter((c) => ['fight', 'caught', 'stand', 'walk'].includes(c.img)).map((c) => c.img);

  const h = fresh();
  h.draw(proxy, art);
  assert.deepStrictEqual(playerImgs(), ['fight'], 'still: fighting stance');
  calls.length = 0;
  h.step(20, { dx: -1, dy: 0 });
  h.draw(proxy, art);
  const drawn = playerImgs();
  assert.strictEqual(drawn.length, 1, 'one October');
  assert(['stand', 'walk'].includes(drawn[0]), 'walking: a town frame');
  assert(calls.some((c) => c.scale && c.scale[0] === -1), 'walking left: flipped');
  calls.length = 0;
  h.state.status = 'caught';
  h.draw(proxy, art);
  assert.deepStrictEqual(playerImgs(), ['caught'], 'caught: the caught picture, even mid-walk');
}

// 4. The page hands the fight her town frames.
{
  const art = js.slice(js.indexOf('function fightArt()'), js.indexOf('let fightUI'));
  assert(/sprites\.octoberStand = image\(OCTOBER_ART\.stand\);/.test(art), 'stand frame');
  assert(/sprites\.octoberWalk = image\(OCTOBER_ART\.walk\);/.test(art), 'walk frame');
}

console.log('Millersburg fight walk test passed: fighting stance when still, town walk frames while moving, facing, no flicker on a slow drag, walls are still, caught picture wins.');
