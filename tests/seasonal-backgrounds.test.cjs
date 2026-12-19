#!/usr/bin/env node
'use strict';

// Seasonal Karasuki rooms, pass 1 (and January start-screen lights, pass 2).
// The dated season phases name a karasukiLook; js/core/seasonal-backgrounds.js
// turns it into room addresses; Karasuki asks once when it opens, keeps its
// room-keyed cache, and falls back to the default room if a seasonal image
// fails. A ?look= preview changes only the art.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const loadClassicScript = require('./helpers/load-classic-script.cjs');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');

// ── Season definitions, loaded the way the pages load them ───────────────
const calendarContext = { window: {}, Intl, Date, console };
vm.createContext(calendarContext);
vm.runInContext(read('js/calendar.js'), calendarContext, { filename: 'js/calendar.js' });
const skinsContext = {
  window: { CALENDAR: calendarContext.window.CALENDAR, BoohaAdventure: { save: { load() { return {}; } } } },
  Intl, Date, console,
};
skinsContext.window.window = skinsContext.window;
vm.createContext(skinsContext);
vm.runInContext(read('js/core/booha-skins.js'), skinsContext, { filename: 'js/core/booha-skins.js' });
const skins = skinsContext.window.BoohaSkins;

const seasonal = loadClassicScript(path.join(ROOT, 'js/core/seasonal-backgrounds.js'));

// ── The calendar table: each phase names every world's look ─────────────
// [date, karasuki, hub, millersburg]; null keeps that world's default art.
const table = [
  ['2026-10-15', null, null, null],
  ['2026-11-30', null, null, null],                         // first-snow: Maze snow, default art
  ['2026-12-01', 'christmas', 'christmas', 'christmas'],
  ['2026-12-25', 'christmas', 'christmas', 'christmas'],
  ['2026-12-26', 'new-year', 'christmas', 'winter'],            // year-end
  ['2026-12-31', 'new-year', 'christmas', 'winter'],
  ['2027-01-01', 'new-year', 'christmas', 'winter'],            // Christmas season's new-year phase
  ['2027-01-02', 'new-year', 'christmas', 'winter'],
  ['2027-01-03', 'new-year', 'christmas', 'winter'],            // winter season's new-year phase
  ['2027-01-10', 'new-year', 'christmas', 'winter'],
  ['2027-01-11', 'new-year', 'christmas', 'winter'],            // deep-winter
  ['2027-01-30', 'new-year', 'christmas', 'winter'],
  ['2027-01-31', 'winter', 'winter', 'winter'],                 // Setsubun week
  ['2027-02-28', 'winter', 'winter', 'winter'],
  ['2027-03-01', null, null, null],                         // Hinamatsuri: default art
  ['2027-03-06', null, null, null],
  ['2027-03-07', null, null, null],
];
for (const [date, karasukiLook, hubLook, millersburgLook] of table) {
  // The fight arenas follow Millersburg's column.
  const expect = { karasuki: karasukiLook, hub: hubLook, millersburg: millersburgLook, 'millersburg-encounters': millersburgLook };
  for (const world of seasonal.WORLDS) {
    assert.strictEqual(seasonal.lookForDate(world, skins, date), expect[world], `${world} on ${date}`);
    assert.strictEqual(seasonal.activeLook({ world, skins, dateKey: date, search: '' }), expect[world], `${world} activeLook on ${date}`);
  }
  assert.strictEqual(seasonal.activeLook({ skins, dateKey: date, search: '' }), karasukiLook, 'Karasuki is the default world');
}
assert.strictEqual(skins.seasonIdForDate('2027-01-02'), 'christmas-2026');
assert.strictEqual(skins.seasonPhase('christmas-2026', '2027-01-02').id, 'new-year');
assert.strictEqual(skins.seasonIdForDate('2027-01-03'), 'japan-winter-2027');
assert.strictEqual(skins.seasonPhase('japan-winter-2027', '2027-01-03').id, 'new-year');
assert.strictEqual(skins.seasonPhase('christmas-2026', '2026-11-15').mazeSnow, true,
  'first-snow keeps Maze snow while every world keeps its default art');

// Every look a phase names is one that world has art for (the audit checks
// that the art is on disk), so a date can never point at missing files.
for (const id of ['christmas-2026', 'japan-winter-2027']) {
  for (const phase of skins.getSeason(id).phases) {
    assert.strictEqual(phase.karasukiLook, undefined, `${id}/${phase.id}: looks replaced karasukiLook`);
    for (const [world, look] of Object.entries(phase.looks || {})) {
      if (world === 'intro') {
        assert.ok(Object.prototype.hasOwnProperty.call(seasonal.INTRO_FALLBACK, look), `${id}/${phase.id}: unknown intro look ${look}`);
        continue;
      }
      assert.ok(seasonal.hasLook(world, look), `${id}/${phase.id} names ${world} ${look}, which has no art`);
    }
  }
}

// ── Addresses: every file of every look exists; fills; defaults ──────────
for (const world of seasonal.WORLDS) {
  for (const look of seasonal.LOOK_NAMES) {
    if (!seasonal.hasLook(world, look)) continue;
    const files = new Set([...seasonal.FILES[world][look], ...(seasonal.FILES[world][seasonal.FILL[world]?.[look]] || [])]);
    for (const file of files) {
      const src = seasonal.src(world, file, 'default.webp', look);
      assert.ok(src !== 'default.webp' && fs.existsSync(path.join(ROOT, src)), `${world} ${look}: ${src} must exist`);
    }
  }
}
assert.strictEqual(seasonal.karasukiRoomSrc('room_01', 'd.webp', 'christmas'), 'assets/img/seasonal/christmas/karasuki/room_01.webp',
  'December room 1 has the wreath');
assert.strictEqual(seasonal.karasukiRoomSrc('room_01', 'd.webp', 'new-year'), 'assets/img/seasonal/new-year/karasuki/room_01.webp',
  'January room 1 is the no-wreath version');
assert.strictEqual(seasonal.karasukiRoomSrc('room_02', 'd.webp', 'new-year'), 'assets/img/seasonal/christmas/karasuki/room_02.webp',
  'January fills the other rooms from Christmas');
assert.strictEqual(seasonal.karasukiRoomSrc('room_01', 'd.webp', null), 'd.webp');
assert.strictEqual(seasonal.karasukiRoomSrc('room_16', 'd.webp', 'winter'), 'd.webp');
assert.strictEqual(seasonal.karasukiRoomSrc('room_01', 'd.webp', 'spring'), 'd.webp');
assert.strictEqual(seasonal.src('millersburg', 'room_01', 'd.webp', 'new-year'), 'd.webp', 'a look a world has no art for keeps the default');

// ── Looks a device keeps: today's calendar, with fills, never a preview ──
for (const [date, looks] of [
  ['2026-11-15', []],
  ['2026-12-10', ['christmas', 'winter']],                  // hub fills its Maze from winter
  ['2026-12-28', ['christmas', 'new-year', 'winter']],      // Christmas intro still running
  ['2027-01-05', ['christmas', 'new-year', 'winter']],      // New Year intro falls back to Christmas
  ['2027-01-20', ['christmas', 'new-year', 'winter']],      // winter intro
  ['2027-02-10', ['winter']],
  ['2027-03-03', []],                                       // back to default: every look can go
]) {
  assert.deepStrictEqual(seasonal.looksInUse(skins, date), looks, `looks kept on ${date}`);
}
assert.ok(!/search|location|previewLook/.test(moduleSourceOf('looksInUse')), 'the keep list ignores previews');
function moduleSourceOf(name) {
  const source = read('js/core/seasonal-backgrounds.js');
  const at = source.indexOf(`function ${name}(`);
  return source.slice(at, source.indexOf('\n  }\n', at));
}
// Reports only with the calendar loaded: an empty list would clear every look.
{
  const posted = [];
  const fakeRoot = { navigator: { serviceWorker: { controller: { postMessage: m => posted.push(m) } } } };
  const context = { window: fakeRoot, URLSearchParams, console };
  vm.createContext(context);
  vm.runInContext(read('js/core/seasonal-backgrounds.js'), context);
  assert.strictEqual(posted.length, 0, 'no calendar, no report');
  fakeRoot.BoohaSkins = skins;
  assert.strictEqual(fakeRoot.BoohaSeasonalBackgrounds.reportSeasonToServiceWorker(), true);
  assert.strictEqual(posted[0].type, 'SEASONAL_KEEP');
  assert.ok(Array.isArray(posted[0].looks));
}

// ── Preview: art only ────────────────────────────────────────────────────
assert.strictEqual(seasonal.activeLook({ skins, dateKey: '2026-10-15', search: '?look=winter' }), 'winter');
assert.strictEqual(seasonal.activeLook({ skins, dateKey: '2026-12-10', search: '?look=default' }), null);
assert.strictEqual(seasonal.activeLook({ skins, dateKey: '2026-12-10', search: '?look=summer' }), 'christmas',
  'an unknown preview value falls back to the date');
assert.strictEqual(seasonal.activeLook({ skins, dateKey: '2026-12-10', search: '?look=lights' }), 'christmas',
  'the retired look names are no longer previews');
assert.strictEqual(seasonal.activeLook({ world: 'hub', skins, dateKey: '2026-12-10', search: '?look=new-year' }), null,
  'previewing a look a world has no art for shows its default');
assert.strictEqual(seasonal.activeLook({ skins: null, search: '' }), null, 'no season data means default rooms');
const moduleSource = read('js/core/seasonal-backgrounds.js');
assert.ok(!/greeting|visitor|mazeSnow|mazeFrost|seasonLights|dataset|document|fetch\(|new Image|preload/i.test(moduleSource.replace(/\/\*[\s\S]*?\*\//g, '')),
  'the switcher only names addresses: no greetings, visitors, Maze effects, page access or loading');

// ── Karasuki wiring ──────────────────────────────────────────────────────
const karasuki = read('js/karasuki.js');
assert.strictEqual((karasuki.match(/BoohaSeasonalBackgrounds\.activeLook\(\)/g) || []).length, 1,
  'Karasuki chooses the look exactly once, when it opens');
assert.ok(/karasukiRoomSrc\(roomId, room\.bg, SEASONAL_LOOK\)/.test(karasuki), 'only the active look is requested');
assert.ok(/function trimRoomCachesToNeighborhood\(roomId\) \{\n    const keep = new Set\(\[roomId, \.\.\.getRoomExits\(roomId\)\.map\(exit => exit\.to\)\]\);\n    for \(const cachedRoomId of imageCache\.keys\(\)\)/.test(karasuki),
  'neighbourhood pruning stays keyed by room');

// Run getImage itself against a stand-in Image to check caching and fallback.
const start = karasuki.indexOf('  const SEASONAL_LOOK =');
const end = karasuki.indexOf('    return image;\n  }\n', start) + '    return image;\n  }\n'.length;
assert.ok(start > 0 && end > start, 'getImage block must be found');
class FakeImage {
  constructor() { this.dataset = {}; this.listeners = []; this.src = ''; }
  addEventListener(type, fn) { this.listeners.push({ type, fn }); }
  fail() {
    let stopped = false;
    const event = { stopImmediatePropagation() { stopped = true; } };
    for (const { type, fn } of this.listeners.slice()) {
      if (type !== 'error') continue;
      fn(event);
      if (stopped) break;
    }
    return stopped;
  }
}
function karasukiWith(look) {
  const context = {
    Image: FakeImage,
    window: { BoohaSeasonalBackgrounds: { activeLook: () => look, karasukiRoomSrc: seasonal.karasukiRoomSrc } },
    DATA: { rooms: {
      room_01: { bg: 'assets/img/karasuki/room_01.webp' },
      room_02: { bg: 'assets/img/karasuki/room_02.webp' },
    } },
    imageCache: new Map(),
  };
  vm.createContext(context);
  vm.runInContext(`${karasuki.slice(start, end)}\nthis.getImage = getImage;`, context);
  return context;
}

const wreath = karasukiWith('christmas');
const room1 = wreath.getImage('room_01');
assert.strictEqual(room1.src, 'assets/img/seasonal/christmas/karasuki/room_01.webp');
assert.strictEqual(wreath.getImage('room_01'), room1, 'a cached room is reused');
assert.deepStrictEqual([...wreath.imageCache.keys()], ['room_01'], 'the cache is keyed by room id');
let laterListenerRan = false;
room1.addEventListener('error', () => { laterListenerRan = true; });   // like waitForKarasukiImage
assert.strictEqual(room1.fail(), true, 'the fallback stops the error before the room-ready wait sees it');
assert.strictEqual(laterListenerRan, false);
assert.strictEqual(room1.src, 'assets/img/karasuki/room_01.webp', 'a failed seasonal image shows the default room');
room1.fail();
assert.strictEqual(room1.src, 'assets/img/karasuki/room_01.webp', 'the fallback runs once and never loops');
assert.strictEqual(wreath.getImage('room_01'), room1, 'the fallen-back image stays cached for its room');

const plain = karasukiWith(null);
const plainRoom = plain.getImage('room_02');
assert.strictEqual(plainRoom.src, 'assets/img/karasuki/room_02.webp');
assert.strictEqual(plainRoom.listeners.length, 0, 'default rooms add no fallback listener');
assert.strictEqual(plain.getImage('room_99'), null);

// A changed address replaces the room's entry.
const swap = karasukiWith('winter');
const snowRoom = swap.getImage('room_02');
swap.imageCache.get('room_02').dataset.bgSrc = 'something-else.webp';
assert.notStrictEqual(swap.getImage('room_02'), snowRoom, 'an entry made for another address is replaced');
assert.strictEqual(swap.imageCache.size, 1);

// ── Load order ───────────────────────────────────────────────────────────
const html = read('karasuki.html');
const at = src => html.indexOf(`<script src="${src}"></script>`);
assert.ok(at('js/core/booha-skins.js') > 0, 'karasuki.html loads booha-skins.js');
assert.ok(at('js/core/seasonal-backgrounds.js') > at('js/core/booha-skins.js'), 'seasonal-backgrounds.js loads after booha-skins.js');
assert.ok(at('js/karasuki.js') > at('js/core/seasonal-backgrounds.js'), 'seasonal-backgrounds.js loads before karasuki.js');

// ── Pass 2: gold illuminations through January on the start screen ───────
for (const date of ['2027-01-03', '2027-01-11', '2027-01-30']) {
  assert.strictEqual(skins.seasonPhase('japan-winter-2027', date).lights, 'gold', `${date} has gold lights`);
}
assert.strictEqual(skins.seasonPhase('japan-winter-2027', '2027-01-31').lights, undefined, 'lights end with Setsubun');
const hubCss = read('theme/hub.css');
assert.ok(hubCss.includes('html[data-season="winter"][data-season-lights] .stringLights'),
  'the winter season shows the start-screen string lights');

// ── Millersburg Christmas rooms ──────────────────────────────────────────
// Christmas rooms Dec 1-25, winter rooms Dec 26-Feb 28 (Ohio: no New Year
// or Setsubun art); default rooms otherwise.
for (const [date, look] of [
  ['2026-11-30', null], ['2026-12-01', 'christmas'], ['2026-12-25', 'christmas'],
  ['2026-12-26', 'winter'], ['2027-01-05', 'winter'], ['2027-02-10', 'winter'], ['2027-03-01', null],
]) {
  assert.strictEqual(seasonal.lookForDate('millersburg', skins, date), look, `Millersburg on ${date}`);
  assert.strictEqual(seasonal.activeLook({ world: 'millersburg', skins, dateKey: date, search: '' }), look,
    `Millersburg activeWorldLook on ${date}`);
}
for (let n = 1; n <= 15; n++) {
  const id = `room_${String(n).padStart(2, '0')}`;
  const src = seasonal.src('millersburg', id, `assets/img/millersburg/${id}.webp`, 'christmas');
  assert.strictEqual(src, `assets/img/seasonal/christmas/millersburg/${id}.webp`);
  assert.ok(fs.existsSync(path.join(ROOT, src)), `${src} exists`);
}
assert.strictEqual(seasonal.src('millersburg', 'room_01', 'd.webp', null), 'd.webp', 'no look: default room');
assert.strictEqual(seasonal.src('millersburg', 'room_01', 'd.webp', 'new-year'), 'd.webp', 'a look without art: default room');
assert.strictEqual(seasonal.src('millersburg', 'room_01', 'd.webp', 'winter'), 'assets/img/seasonal/winter/millersburg/room_01.webp');
assert.strictEqual(seasonal.src('millersburg', 'room_99', 'd.webp', 'christmas'), 'd.webp', 'unknown room: default');
// Previews: ?look=christmas shows the art in any month; ?look=default forces the rooms.
assert.strictEqual(seasonal.activeLook({ world: 'millersburg', skins, dateKey: '2027-03-01', search: '?look=christmas' }), 'christmas');
assert.strictEqual(seasonal.activeLook({ world: 'millersburg', skins, dateKey: '2026-12-10', search: '?look=default' }), null);
assert.strictEqual(seasonal.activeLook({ world: 'millersburg', skins, dateKey: '2026-12-10', search: '?look=new-year' }), null,
  'previewing a look Millersburg has no art for shows its default');

// The room module asks once and falls back per room after a failed load.
function millersburgRoomsOn(dateKey) {
  const win = { BoohaSkins: skins, location: { search: '' } };
  win.BoohaSeasonalBackgrounds = {
    ...seasonal,
    activeLook: (options = {}) => seasonal.activeLook({ skins, dateKey, search: '', ...options }),
  };
  const context = { window: win, URLSearchParams, console };
  vm.createContext(context);
  vm.runInContext(read('js/millersburg-rooms.js'), context, { filename: 'js/millersburg-rooms.js' });
  return win.BoohaMillersburgRooms;
}
const decRooms = millersburgRoomsOn('2026-12-10');
assert.strictEqual(decRooms.ART.room('room_03'), 'assets/img/seasonal/christmas/millersburg/room_03.webp');
assert.strictEqual(decRooms.roomArtFailed('room_03'), true, 'a failed seasonal room is marked');
assert.strictEqual(decRooms.ART.room('room_03'), 'assets/img/millersburg/room_03.webp', 'then uses its default');
assert.strictEqual(decRooms.ART.room('room_04'), 'assets/img/seasonal/christmas/millersburg/room_04.webp', 'other rooms keep theirs');
assert.strictEqual(decRooms.roomArtFailed('room_03'), false, 'a default room is never marked');
assert.strictEqual(millersburgRoomsOn('2027-01-20').ART.room('room_11'), 'assets/img/seasonal/winter/millersburg/room_11.webp',
  'January: winter rooms');
assert.strictEqual(millersburgRoomsOn('2027-01-20').seasonalLook(), 'winter');
const marRooms = millersburgRoomsOn('2027-03-10');
assert.strictEqual(marRooms.ART.room('room_03'), 'assets/img/millersburg/room_03.webp', 'out of season: default rooms');

// ── Millersburg fight arenas follow the rooms' season ───────────────────
assert.deepStrictEqual({ ...seasonal.FOLLOWS }, { 'millersburg-encounters': 'millersburg' });
for (const look of ['christmas', 'winter']) {
  for (const area of ['town', 'farm', 'corn']) {
    const src = seasonal.src('millersburg-encounters', `arena-${area}`, 'd.webp', look);
    assert.strictEqual(src, `assets/img/seasonal/${look}/millersburg-encounters/arena-${area}.webp`);
    assert.ok(fs.existsSync(path.join(ROOT, src)), `${src} exists`);
  }
}
// Every look the calendar names for Millersburg has arenas too, so a fight
// never drops back to autumn while the rooms are seasonal.
for (const id of ['christmas-2026', 'japan-winter-2027']) {
  for (const phase of skins.getSeason(id).phases) {
    const look = phase.looks && phase.looks.millersburg;
    if (look) assert.ok(seasonal.hasLook('millersburg-encounters', look), `${id}/${phase.id}: no ${look} arenas`);
  }
}
{
  const jan = millersburgRoomsOn('2027-01-20');
  assert.strictEqual(jan.ART.arena('farm'), 'assets/img/seasonal/winter/millersburg-encounters/arena-farm.webp', 'January: winter arena');
  assert.strictEqual(jan.arenaArtFailed('farm'), true, 'a failed seasonal arena is marked');
  assert.strictEqual(jan.ART.arena('farm'), 'assets/img/millersburg-encounters/arena-farm.webp', 'then the default');
  assert.strictEqual(jan.ART.arena('corn'), 'assets/img/seasonal/winter/millersburg-encounters/arena-corn.webp', 'other areas keep theirs');
  assert.strictEqual(jan.arenaArtFailed('farm'), false, 'a default arena is never marked');
  assert.strictEqual(millersburgRoomsOn('2026-12-10').ART.arena('town'), 'assets/img/seasonal/christmas/millersburg-encounters/arena-town.webp');
  assert.strictEqual(millersburgRoomsOn('2027-03-10').ART.arena('town'), 'assets/img/millersburg-encounters/arena-town.webp', 'out of season: autumn arena');
}
// warmArena(): loads and decodes with the quiz; a failure (before or during
// the fight) marks the area so fightArt() switches to the default.
{
  const mb = read('js/millersburg.js');
  const a = mb.indexOf('  const watchedArenas = new Set();');
  const b = mb.indexOf('\n  function fightArt()', a);
  assert.ok(a > 0 && b > a, 'warmArena block must be found');
  const made = new Map();
  const image = src => {
    if (!made.has(src)) {
      const listeners = {};
      made.set(src, { src, complete: false, naturalWidth: 0, decoded: 0, getAttribute: () => src,
        addEventListener(type, fn) { listeners[type] = fn; }, fail() { this.complete = true; if (listeners.error) listeners.error(); },
        decode() { this.decoded++; return Promise.resolve(); } });
    }
    return made.get(src);
  };
  const R = millersburgRoomsOn('2027-01-20');
  R.areaOf = () => 'corn';
  const ctx = { R, image, roomId: 'room_11', Set };
  vm.createContext(ctx);
  vm.runInContext(`${mb.slice(a, b)}\nthis.warmArena = warmArena;`, ctx);
  ctx.warmArena();
  const winterCorn = 'assets/img/seasonal/winter/millersburg-encounters/arena-corn.webp';
  assert.ok(made.has(winterCorn) && made.get(winterCorn).decoded === 1, 'the winter arena loads and decodes with the quiz');
  made.get(winterCorn).fail();
  assert.strictEqual(R.ART.arena('corn'), 'assets/img/millersburg-encounters/arena-corn.webp', 'a failure switches the fight to the default');
  assert.ok(made.has('assets/img/millersburg-encounters/arena-corn.webp'), 'and starts loading it');
}
{
  const mb = read('js/millersburg.js');
  assert.ok(/encounter = E\.createEncounter\([^\n]*\n\s*retry = null;\n\s*warmArena\(\);/.test(mb), 'the arena warms when the quiz starts');
  assert.ok(mb.includes("return { arena: image(R.ART.arena(R.areaOf(roomId))), sprites };"), 'the fight draws whatever ART.arena names, every frame');
}

const mbHtml = read('millersburg.html');
const mbAt = src => mbHtml.indexOf(`<script src="./${src}"></script>`);
assert.ok(mbAt('js/core/seasonal-backgrounds.js') > mbAt('js/core/booha-skins.js'), 'Millersburg loads the season before the lookup');
assert.ok(mbAt('js/millersburg-rooms.js') > mbAt('js/core/seasonal-backgrounds.js'), 'and the lookup before its rooms');
const mbJs = read('js/millersburg.js');
assert.ok(mbJs.includes('R.roomArtFailed(roomId)'), 'the room view falls back to the default on error');
assert.ok(/\['mb-quiz', 'mb-power'\][\s\S]{0,200}backgroundImage = css\.split\(failed\)\.join\(fallback\)/.test(mbJs),
  'an open quiz or power screen switches to the default room with it');
assert.ok(mbJs.includes('keepRooms([roomId, ...R.neighbours(roomId)])'),
  'only the current room and its direct exits stay in the image cache');

// ── Millersburg quiz screen: snow instead of leaves in a seasonal look ───
function quizLayer(opts) {
  const made = [];
  const el = () => {
    const node = { style: { setProperty(k, v) { this[k] = v; } }, children: [], className: '', attrs: {},
      setAttribute(k, v) { this.attrs[k] = v; }, appendChild(c) { this.children.push(c); } };
    made.push(node);
    return node;
  };
  const box = { querySelector: () => null, firstChild: null, inserted: null, insertBefore(node) { this.inserted = node; } };
  const context = { window: { matchMedia: () => ({ matches: false }) }, document: { createElement: el }, Math, console };
  context.window.document = context.document;
  vm.createContext(context);
  vm.runInContext(read('js/millersburg-quiz-fx.js'), context);
  context.window.BoohaMillersburgQuizFX.leaves(box, 10, opts);
  return box.inserted;
}
const leafLayer = quizLayer();
assert.strictEqual(leafLayer.className, 'mb-leaves', 'no look: autumn leaves');
assert.strictEqual(leafLayer.children.length, 10);
assert.ok(leafLayer.children.every(leaf => leaf.style['--leaf-color']), 'leaves have their colors');
const snowLayer = quizLayer({ snow: true });
assert.strictEqual(snowLayer.className, 'mb-leaves is-snow', 'a seasonal look: snow in the same layer');
assert.strictEqual(snowLayer.children.length, 16, 'a few more, smaller flakes');
assert.ok(snowLayer.children.every(flake => !flake.style['--leaf-color'] && parseInt(flake.style.width, 10) <= 9),
  'flakes are small and uncolored');
const mbCss = read('theme/millersburg.css');
assert.ok(/\.mb-leaves\.is-snow i \{[^}]*animation-name: mbSnowFall/.test(mbCss) && mbCss.includes('@keyframes mbSnowFall'),
  'snowflakes fall without spinning');
assert.ok(/prefers-reduced-motion: reduce[\s\S]*\.mb-leaves \{ display: none; \}/.test(mbCss), 'reduced motion hides snow too (same layer)');
assert.ok(read('js/millersburg.js').includes("FX.leaves($('mb-quiz'), LEAVES, { snow: !!(R.seasonalLook && R.seasonalLook()) })"),
  'the quiz asks for snow whenever Millersburg shows a seasonal look');

console.log('Seasonal backgrounds passed: date mapping, room files, art-only preview, room-keyed cache, default fallback, load order, January lights, Millersburg Christmas and winter rooms and arenas, quiz snow.');
