#!/usr/bin/env node
'use strict';
/* The Maze's camera, light and living parts. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const load = file => { const w = {}; w.window = w; vm.createContext(w); vm.runInContext(read(file), w); return w; };

// Every screen: the picture always fills it, during the opening too, and the
// lanterns and the three worlds are all in sight once it lands.
const SPOTS = [[500, 210], [794, 200], [1062, 220], [437, 690], [966, 722], [1246, 676]];
for (const [w, h] of [[1080, 810], [1180, 820], [1366, 1024], [844, 390], [667, 320], [1600, 900], [1920, 1080]]) {
  for (const kind of ['full', 'short']) {
    const C = load('js/maze-camera.js').BoohaMazeCamera;
    C.size(w, h); C.open(kind, 0);
    let last = null;
    for (let t = 0; t <= C.LENGTH[kind]; t += 100) {
      const v = C.update(t), a = C.toScreen(0, 0), b = C.toScreen(C.W, C.H);
      assert.ok(a.x <= 0.01 && a.y <= 0.01 && b.x >= w - 0.01 && b.y >= h - 0.01, `${w}x${h} ${kind} at ${t}: no empty edge`);
      if (last) assert.ok(Math.abs(v.s / last.s - 1) < 0.08, 'the zoom never jumps');
      last = v;
    }
    assert.strictEqual(C.isOpening(), false, 'it lands');
    SPOTS.forEach(([x, y]) => { const p = C.toScreen(x, y); assert.ok(p.x > 0 && p.x < w && p.y > 0 && p.y < h, `${w}x${h}: ${x},${y} is in sight`); });
    const back = C.toPainting(...Object.values(C.toScreen(966, 722)));
    assert.ok(Math.abs(back.ix - 966) < 0.01 && Math.abs(back.iy - 722) < 0.01, 'taps land where they look');
  }
}
{
  const C = load('js/maze-camera.js').BoohaMazeCamera;
  assert.deepStrictEqual({ ...C.LENGTH }, { full: 9500, short: 3000 });
  C.size(1080, 810); C.open('full', 0); C.update(500);
  const landed = { ...C.land() };
  C.size(1080, 810);
  assert.deepStrictEqual({ ...C.view() }.s, landed.s, 'a skip lands in the same place, and turning the iPad keeps it');
}

// Every window of the house is inside the house, and calm screens draw no acts.
{
  const L = load('js/maze-life.js').BoohaMazeLife;
  Object.entries(L.WINDOWS).forEach(([name, [x, y, w, h]]) => assert.ok(x - w / 2 > 0 && x + w / 2 < 1 && y - h / 2 > 0 && y + h / 2 < 1, name));
  const src = read('js/maze-life.js');
  assert.match(src, /if \(calm\) return;\s*\/\/ Candles are never quite still\./, 'calm: the windows stay still');
  assert.match(read('maze.html'), /function mazeIsCalm\(\)\{ return mazePerfTier==='low'\|\|MAZE_REDUCED_MOTION; \}/);
}
// The light reads the cleared games of the student's class, never practice.
assert.match(read('maze.html'), /litGames=Math\.min\(9,window\.BoohaAdventure\.scores\.weeklyCompletedFor\(curr\)\|\|0\);/);
console.log('maze-scene: ok');
