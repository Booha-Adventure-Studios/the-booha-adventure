#!/usr/bin/env node
'use strict';

// The nine steps (js/karasuki-steps.js, js/karasuki-watchers.js): each game this
// week wakes one more thing, in all fifteen rooms. The preview link only adds a
// bar that tries a number of games.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const fakeCtx = (hooks = {}) => new Proxy({}, {
  get: (t, k) => hooks[k] || (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k in t ? t[k] : () => {}),
  set: (t, k, v) => { t[k] = v; return true; },
});

function load(search) {
  const window = {
    location: { search }, matchMedia: () => ({ matches: false }),
    document: { createElement: () => ({ getContext: () => fakeCtx() }) },
  };
  const box = { window, URLSearchParams, Math };
  vm.createContext(box);
  ['js/karasuki-atmos-data.js', 'js/karasuki-watchers.js', 'js/karasuki-steps.js'].forEach(f => vm.runInContext(read(f), box));
  return window;
}

// ── Live for students; the bar and the tried number only with the link ───
const plain = load('?from=maze&games=9').KarasukiSteps;
assert.strictEqual(plain.preview, false);
assert.strictEqual(plain.has('room_08'), true);
assert.strictEqual(plain.forced(), null, 'a number in the address does nothing without the link');
assert.strictEqual(plain.count(2), 2);
plain.hold(1);
assert.strictEqual(plain.count(4), 1, 'what woke since last time waits for its moment');
plain.hold(null);
assert.strictEqual(plain.count(4), 4);
const engine = read('js/karasuki-atmosphere.js');
assert.match(engine, /const STEPS = window\.KarasukiSteps \|\| null;/);
assert.match(engine, /if \(STEPS && STEPS\.preview\) \{\s*if \(!stepsBar\)/, 'the bar exists only in the preview');

const w = load('?from=maze&preview=steps');
const S = w.KarasukiSteps, rooms = w.KARASUKI_ATMOS.rooms;
const withSteps = Object.keys(rooms).filter(S.has);
assert.strictEqual(withSteps.length, 15, 'every room has its nine steps');
assert.strictEqual(S.NAMES.length, 10, 'asleep, then nine steps');

// ── This week's games only, and never more than nine ─────────────────────
assert.strictEqual(S.count(12), 9);
assert.strictEqual(S.vitality(0), 0);
assert.ok(S.vitality(1) > w.KARASUKI_ATMOS.thresholds.flies && S.vitality(9) === 1, 'fireflies from the first game');
assert.doesNotMatch(read('js/karasuki-steps.js'), /allTimeStars|BoohaAdventure|localStorage/, 'the steps never touch the save');

// ── What is drawn ────────────────────────────────────────────────────────
function run(id, games, booha) {
  let wings = 0, seen = {};
  const ctx = fakeCtx({ drawImage: () => { wings += 1; } });
  let cores = 0;
  S.follow(() => booha);
  S.enter(id, games);
  for (let t = 0; t < 9; t += 0.05) {
    wings = 0; seen = { cores: 0, black: 0, shape: 0 };
    S.draw(ctx, 0.05, (x, y, col, rx, ry, a) => {
      if (col[0] === 255 && col[1] === 246 && a > 0.3) seen.cores += 1;
      if (col.every(c => c === 0) && a > 0.3) seen.black += 1;
      if (col[0] === 2) seen.shape += 1;
    });
    cores = Math.max(cores, seen.cores);   // somebody may be blinking
  }
  return { cores, black: seen.black, shape: seen.shape, wings };
}
const far = { x: 768, y: 700, moving: false };

for (const id of withSteps) {
  const s = rooms[id].steps;
  const first = s.watchers.filter(p => p[3] === 3);
  assert.strictEqual(first.length, 1, `${id}: one person at step 3`);
  const [x, feet] = first[0];
  assert.ok(feet - w.KarasukiWatchers.personAt(feet, s.ground) * 1.1 * 0.915 > 157, `${id}: phones must see the first person's lights`);

  assert.strictEqual(run(id, 1, far).wings, 0, `${id}: no moths yet`);
  const two = run(id, 2, far);
  assert.strictEqual(two.wings, 12, `${id}: six moths, two wings each`);
  assert.strictEqual(two.cores, 0, `${id}: nobody before step 3`);
  assert.strictEqual(run(id, 3, far).cores, 2, `${id}: one pair of lights at step 3`);
  assert.strictEqual(run(id, 3, { x, y: 420, moving: false }).cores, 0, `${id}: the person hides when Booha is near`);
  const six = run(id, 6, far), seven = run(id, 7, far), eight = run(id, 8, far), nine = run(id, 9, far);
  assert.ok(six.cores > 2 && eight.cores > six.cores && nine.cores > eight.cores, `${id}: more people at 6, 8 and 9`);
  assert.strictEqual(six.shape, 0);
  assert.ok(seven.shape > 0, `${id}: the tall shape at step 7`);
  const close = { x: s.lights[0].x + 60, y: s.lights[0].y + 60, moving: false };
  assert.strictEqual(run(id, 3, close).black, 0, `${id}: the light stays before step 4`);
  assert.ok(run(id, 4, close).black > 0, `${id}: the light goes out near Booha`);
}
S.setGames(8);
assert.strictEqual(S.events(rooms.room_08).signature, undefined, 'the flat dark blob is gone');
assert.strictEqual(S.events(rooms.room_05).signature, undefined, 'and so is the flat moth');
assert.ok(S.events(rooms.room_06).signature && !S.events(rooms.room_06).crow, 'room secrets stay, the crow does not');

const page = read('karasuki.html');
const at = f => page.indexOf(`<script src="js/${f}"></script>`);
assert.ok(at('karasuki-atmos-data.js') < at('karasuki-steps.js') && at('karasuki-watchers.js') < at('karasuki-steps.js')
  && at('karasuki-steps.js') < at('karasuki-atmosphere.js'), 'script order');

console.log('Karasuki steps passed: live, fifteen rooms, placement, and what wakes at each step.');
