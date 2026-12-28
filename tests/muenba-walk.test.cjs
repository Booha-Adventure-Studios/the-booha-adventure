#!/usr/bin/env node
'use strict';
// js/muenba-walk.js: Booha moves like in Akiya. He gathers speed, slows down, never jumps, never leaves the ground he may stand on.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const data = {}; vm.runInNewContext(read('js/muenba-data.js'), { window: data });

function world(room = 'room_08', x = 768, y = 512) {
  const r = data.MUENBA_DATA.rooms[room], on = {}, listen = (n, f) => { on[n] = f; }, w = { performance: { now: () => clock }, addEventListener: listen };
  let clock = 1000, to = null, free = true; w.window = w; vm.runInNewContext(read('js/muenba-walk.js'), { window: w });
  const at = { x, y }, can = (a, b) => a >= 26 && a <= 1510 && b >= 26 && b <= 998 && r.walkable.some(q => a >= q.x && a <= q.x + q.w && b >= q.y && b <= q.y + q.h);
  const walk = w.MuenbaWalk.create({ stage: { style: {}, addEventListener: listen }, at, top: () => 330, middle: { x: 768, y: 512 }, walkable: () => r.walkable, inside: { x0: 26, y0: 26, x1: 1510, y1: 998 }, place: (a, b) => ({ x: a, y: b }), exits: () => r.exits, free: () => free, thing: p => p.x === 900, begin() {}, done: () => { to = null; } });
  const run = (ms, dt = 16) => { const v = []; for (let t = 0; t < ms; t += dt) { clock += dt; const s = walk.steer(clock); if (s) to = s; v.push(walk.step(dt, to) / dt * 1000); assert.ok(can(at.x, at.y), `stands at ${at.x}, ${at.y}`); } return v; };
  const fire = (n, o) => on[n]({ pointerId: 1, button: 0, preventDefault() {}, ...o });
  return { at, walk, run, fire, go: p => { to = p; }, get to() { return to; }, set free(v) { free = v; } };
}
const smooth = v => v.every((x, i) => !i || Math.abs(x - v[i - 1]) < 60);

for (const dt of [8, 16, 33]) {      // the same on every screen
  const w = world(); w.go({ x: 1080, y: 700 }); const v = w.run(2600, dt), top = Math.max(...v);
  assert.ok(v[0] < 90 && top > 300 && top <= 331, `gathers speed: ${v[0]}, ${top}`); if (dt < 20) assert.ok(smooth(v), 'no jumps');
  assert.ok(v[v.length - 1] < 5 && Math.hypot(w.at.x - 1080, w.at.y - 700) < 14, `arrives and stops: ${w.at.x}, ${w.at.y}`); assert.strictEqual(w.to, null);
}
{ // Round a corner, into the trees, and to a path nearby.
  const w = world('room_08', 200, 700); w.go({ x: 400, y: 150 }); w.run(5000); assert.ok(Math.hypot(w.at.x - 400, w.at.y - 150) < 16, `${w.at.x}, ${w.at.y}`);
  w.go({ x: 20, y: 20 }); w.run(6000); assert.strictEqual(w.to, null, 'gives up at the edge');
  const gate = data.MUENBA_DATA.rooms.room_08.exits[0]; w.go({ x: gate.x + 40, y: gate.y - 40 }); w.run(6000); assert.ok(Math.hypot(w.at.x - gate.x, w.at.y - gate.y) < 14);
}
{ // A finger: a tap is a tap, a drag steers, a long press on Nuppi is not walking.
  const w = world(); w.fire('pointerdown', { clientX: 1000, clientY: 512 }); w.run(100); assert.strictEqual(w.to, null); w.run(400); assert.ok(w.at.x > 800, 'holding calls him'); w.fire('pointermove', { clientX: 600, clientY: 512 }); w.run(1500); assert.ok(w.at.x < 640);
  w.fire('pointerup', {}); assert.ok(w.walk.dragged()); w.run(500); assert.ok(!w.walk.dragged());
  const n = world(); n.fire('pointerdown', { clientX: 900, clientY: 200 }); n.run(900); assert.strictEqual(n.at.x, 768); n.fire('pointerup', {}); assert.ok(!n.walk.dragged());
}
{ // Keys, and leaning into the way he goes.
  const w = world(); w.fire('keydown', { key: 'ArrowLeft' }); w.run(500); assert.ok(w.at.x < 700 && w.walk.left() && w.walk.lean() < -.08); w.fire('keyup', { key: 'ArrowLeft' }); w.run(900); assert.ok(Math.abs(w.walk.lean()) < .005);
  w.free = false; const x = w.at.x; w.fire('keydown', { key: 'd' }); w.run(400); assert.ok(Math.abs(w.at.x - x) < 1, 'not while a window is open');
}
// Whatever is held, for as long as it is held, in every room: he stays in the picture.
for (const room of Object.keys(data.MUENBA_DATA.rooms)) for (const keys of [['ArrowDown'], ['ArrowUp'], ['ArrowLeft'], ['ArrowRight'], ['ArrowDown', 'ArrowRight'], ['ArrowUp', 'ArrowLeft']]) { const w = world(room); keys.forEach(key => w.fire('keydown', { key })); w.run(5000); w.run(1000, 50); }
{ const w = world('room_01', 768, 1300); w.run(16); assert.ok(w.at.y <= 998, 'put outside, he comes back'); w.go({ x: 768, y: 5000 }); w.run(4000); assert.strictEqual(w.to, null); assert.ok(w.at.y > 960); }
const game = read('js/muenba.js'); assert.ok(game.includes('inside: { x0: BOOHA_R, y0: BOOHA_R, x1: WORLD_W - BOOHA_R, y1: WORLD_H - BOOHA_R }')); assert.ok(game.includes('WALK.step(walkMs(), state.clickTarget)') && /WALK\?\.stop\(\);/.test(game));
console.log('muenba-walk: ok');
