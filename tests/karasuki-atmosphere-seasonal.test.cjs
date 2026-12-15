#!/usr/bin/env node
'use strict';

// Karasuki atmosphere under seasonal room art. While a seasonal look is
// active, falling leaves (room 4) and petals (room 10) become snow and
// butterflies stay away; with no look, nothing changes. Vitality stages are
// untouched. The look comes from the same switcher as the room art.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');

// ── Data ─────────────────────────────────────────────────────────────────
const dataContext = { window: {} };
vm.createContext(dataContext);
vm.runInContext(read('js/karasuki-atmos-data.js'), dataContext);
const CFG = dataContext.window.KARASUKI_ATMOS;

const snow = CFG.presets.snowfall;
assert.ok(snow, 'a snowfall preset exists');
assert.strictEqual(snow.glow, false, 'snow is unlit flakes, not glowing motes');
assert.strictEqual(snow.rise, false, 'snow falls');
assert.ok(snow.cols.every(([r, g, b]) => r >= 200 && g >= 200 && b >= 200), 'snow is white');
assert.deepStrictEqual(JSON.parse(JSON.stringify(CFG.seasonal.presetSwap)), { autumn: 'snowfall', petal: 'snowfall' });
assert.deepStrictEqual(JSON.parse(JSON.stringify(CFG.seasonal.noEvents)), ['butterfly']);
assert.strictEqual(CFG.rooms.room_04.preset, 'autumn', 'room 4 keeps its own autumn preset in the data');
assert.strictEqual(CFG.rooms.room_10.preset, 'petal', 'room 10 keeps its own petal preset in the data');
const thresholds = JSON.parse(JSON.stringify(CFG.thresholds));
assert.deepStrictEqual(thresholds, { motes: 0.20, flies: 0.35, life: 0.55, secret: 0.75, deep: 0.90 },
  'vitality stages are unchanged');

// ── Engine: run the real preset() and allowed() under each look ──────────
const engine = read('js/karasuki-atmosphere.js');
const seasonalStart = engine.indexOf('  const SEASONAL = (() => {');
const presetEnd = engine.indexOf('\n', engine.indexOf('  function preset() {')) + 1;
const allowedStart = engine.indexOf('  function allowed() {');
const allowedEnd = engine.indexOf('\n  function pick()', allowedStart);
assert.ok(seasonalStart > 0 && presetEnd > seasonalStart && allowedStart > 0 && allowedEnd > allowedStart,
  'engine blocks must be found');
assert.strictEqual((engine.match(/BoohaSeasonalBackgrounds\.activeLook\(\)/g) || []).length, 1,
  'the atmosphere asks for the look once');

function engineWith(look, roomId, vit = 1) {
  const context = {
    CFG,
    S: { vit },
    window: look === undefined ? {} : { BoohaSeasonalBackgrounds: { activeLook: () => look } },
    room: CFG.rooms[roomId],
    roomId,
    observerRoom: null,
  };
  vm.createContext(context);
  vm.runInContext(
    `${engine.slice(seasonalStart, presetEnd)}\n${engine.slice(allowedStart, allowedEnd)}\n` +
    'this.preset = preset; this.allowed = allowed;',
    context
  );
  return context;
}
const presetName = ctx => Object.keys(CFG.presets).find(key => CFG.presets[key] === ctx.preset());

for (const look of ['christmas', 'new-year', 'winter']) {
  assert.strictEqual(presetName(engineWith(look, 'room_04')), 'snowfall', `${look}: room 4 snows`);
  assert.strictEqual(presetName(engineWith(look, 'room_10')), 'snowfall', `${look}: room 10 snows`);
  assert.strictEqual(presetName(engineWith(look, 'room_07')), 'candy', `${look}: room 7 keeps its candy`);
  assert.strictEqual(presetName(engineWith(look, 'room_14')), 'bluespore', `${look}: other rooms keep their particles`);
  for (const id of ['room_02', 'room_07', 'room_10', 'room_12']) {
    const events = engineWith(look, id).allowed();
    assert.ok(!('butterfly' in events), `${look}: no butterflies in ${id}`);
    assert.ok('moth' in events, `${look}: moths stay in ${id}`);
  }
}
for (const look of [null, undefined]) {
  const label = look === null ? 'no look' : 'no switcher';
  assert.strictEqual(presetName(engineWith(look, 'room_04')), 'autumn', `${label}: room 4 keeps autumn leaves`);
  assert.strictEqual(presetName(engineWith(look, 'room_10')), 'petal', `${label}: room 10 keeps petals`);
  assert.ok('butterfly' in engineWith(look, 'room_07').allowed(), `${label}: butterflies return`);
}
assert.deepStrictEqual(Object.keys(engineWith('snow', 'room_07', 0.5).allowed()), [],
  'below the life stage there are still no rare events');

// ── Load order ───────────────────────────────────────────────────────────
const html = read('karasuki.html');
const at = src => html.indexOf(`<script src="${src}"></script>`);
assert.ok(at('js/core/seasonal-backgrounds.js') > 0 && at('js/core/seasonal-backgrounds.js') < at('js/karasuki-atmosphere.js'),
  'the switcher loads before the atmosphere engine');

console.log('Karasuki seasonal atmosphere passed: leaves and petals snow under every look, no butterflies, moths and vitality unchanged, defaults restored with no look.');
