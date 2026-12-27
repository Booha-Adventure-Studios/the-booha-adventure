#!/usr/bin/env node
'use strict';

// Karasuki's air: which room has what (js/karasuki-atmos-data.js), leaves and
// petals turning to snow under seasonal room art, and how the falling pieces
// behave (js/karasuki-air.js). The look comes from the same switcher as the art.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));

// ── Data ─────────────────────────────────────────────────────────────────
const box = { window: {} };
vm.createContext(box);
vm.runInContext(read('js/karasuki-atmos-data.js'), box);
const CFG = box.window.KARASUKI_ATMOS;
assert.deepStrictEqual(Object.fromEntries(Object.entries(CFG.presets).filter(([, p]) => p.falls).map(([k, p]) => [k, p.falls])),
  { petal: 'petal', candy: 'candy', autumn: 'leaf', snowfall: 'snow' });
assert.deepStrictEqual(plain(CFG.seasonal), { presetSwap: { autumn: 'snowfall', petal: 'snowfall' } });
assert.strictEqual(CFG.rooms.room_04.preset, 'autumn');
assert.strictEqual(CFG.rooms.room_10.preset, 'petal');
Object.entries(CFG.rooms).forEach(([id, room]) => {
  assert.ok(CFG.presets[room.preset], `${id}: its air exists`);
  assert.ok(Object.keys(room.events || {}).every(k => k === 'hush'), `${id}: no crow, critter or butterfly`);
});

// ── The engine picks the air for the look ────────────────────────────────
const engine = read('js/karasuki-atmosphere.js');
const from = engine.indexOf('  const SEASONAL = (() => {'), to = engine.indexOf('\n', engine.indexOf('  function preset() {')) + 1;
assert.ok(from > 0 && to > from);
assert.strictEqual((engine.match(/BoohaSeasonalBackgrounds\.activeLook\(\)/g) || []).length, 1, 'the look is asked for once');
function airOf(look, id) {
  const c = { CFG, room: CFG.rooms[id], window: look === undefined ? {} : { BoohaSeasonalBackgrounds: { activeLook: () => look } } };
  vm.createContext(c); vm.runInContext(engine.slice(from, to) + '\nthis.preset = preset;', c);
  return Object.keys(CFG.presets).find(key => CFG.presets[key] === c.preset());
}
for (const look of ['christmas', 'new-year', 'winter']) {
  assert.strictEqual(airOf(look, 'room_04'), 'snowfall'); assert.strictEqual(airOf(look, 'room_10'), 'snowfall');
  assert.strictEqual(airOf(look, 'room_07'), 'candy'); assert.strictEqual(airOf(look, 'room_14'), 'bluespore');
}
for (const look of [null, undefined]) { assert.strictEqual(airOf(look, 'room_04'), 'autumn'); assert.strictEqual(airOf(look, 'room_10'), 'petal'); }
// The old drawn effects are gone, and only this week's games count.
assert.doesNotMatch(engine, /Crow|Critter|Flyer|Glint|allTimeStars|bloomMoment/);

// ── What falls ───────────────────────────────────────────────────────────
const quiet = new Proxy({}, { get: (t, k) => (/Gradient$/.test(k) ? () => ({ addColorStop() {} }) : k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
const airBox = { window: { document: { createElement: () => ({ getContext: () => quiet }) } }, Math };
vm.createContext(airBox);
vm.runInContext(read('js/karasuki-air.js'), airBox);
const Air = airBox.window.KarasukiAir;
const run = (air, seconds, env) => { for (let t = 0; t < seconds; t += 0.05) air.update(0.05, env); };
for (const kind of Object.keys(Air.KINDS)) {
  const air = Air.make(kind, [[200, 120, 60]]);
  air.count(60);
  assert.strictEqual(air.pieces.length, 60);
  const near = air.pieces.filter(p => p.floor > 850), far = air.pieces.filter(p => p.floor < 550);
  const mean = list => list.reduce((n, p) => n + p.size, 0) / list.length;
  if (near.length && far.length) assert.ok(mean(near) > mean(far) * 1.6, `${kind}: nearer is bigger`);
  let landed = 0;
  for (let i = 0; i < 90; i++) { run(air, 1, { wind: 0.3, hush: 0, lights: [] }); landed = Math.max(landed, air.pieces.filter(p => p.down).length); air.pieces.forEach(p => assert.ok(p.y <= p.floor + 0.01 && Number.isFinite(p.x), `${kind}: nothing sinks into the ground`)); }
  assert.ok(landed > 0, `${kind}: it lands`);
  air.draw(quiet, 1);
  air.count(10); assert.strictEqual(air.pieces.length, 10);
}
{
  const air = Air.make('leaf', [[200, 120, 60]]); air.count(1);
  const leaf = air.pieces[0];
  const rest = () => Object.assign(leaf, { x: 700, floor: 700, y: 700, down: 1, lies: 99, up: 0 });
  rest(); air.update(0.05, { booha: { x: 705, y: 676, moving: false }, lights: [] }); assert.ok(leaf.down, 'Booha standing there moves nothing');
  air.update(0.05, { booha: { x: 705, y: 676, moving: true }, lights: [] }); assert.strictEqual(leaf.down, 0, 'Booha brushing by stirs it');
  run(air, 0.3, { lights: [] }); assert.ok(leaf.y < 700, 'up');
  // Each leaf also rocks from side to side, so "away" is true of many together.
  let away = 0;
  for (let i = 0; i < 60; i++) { rest(); air.update(0.05, { booha: { x: 705, y: 676, moving: true }, lights: [] }); run(air, 0.3, { lights: [] }); away += (700 - leaf.x) / 60; }
  assert.ok(away > 0, 'and away from him');
  rest(); run(air, 2, { lights: [{ x: 700, y: 690, r: 60, out: 0 }] }); assert.ok(leaf.lit > 0.5, 'lantern light on it');
  run(air, 2, { lights: [{ x: 700, y: 690, r: 60, out: 1 }] }); assert.ok(leaf.lit < 0.1, 'dark when the lantern goes out');
}

// ── Load order ───────────────────────────────────────────────────────────
const html = read('karasuki.html');
const at = src => html.indexOf(`<script src="${src}"></script>`);
assert.ok(at('js/core/seasonal-backgrounds.js') > 0 && at('js/core/seasonal-backgrounds.js') < at('js/karasuki-atmosphere.js'));
assert.ok(at('js/karasuki-air.js') > 0 && at('js/karasuki-air.js') < at('js/karasuki-atmosphere.js'));

console.log('Karasuki air passed: leaves, petals, candy and snow fall, land and stir; seasonal looks bring snow; the old effects are gone.');
