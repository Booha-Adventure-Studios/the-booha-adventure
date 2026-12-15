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

const seasonal = require(path.join(ROOT, 'js/core/seasonal-backgrounds.js'));

// ── Date mapping, including both new-year phases ─────────────────────────
const expected = [
  ['2026-10-15', null],
  ['2026-11-30', null],             // first-snow: Maze snow, default rooms
  ['2026-12-01', 'lights-wreath'],
  ['2026-12-25', 'lights-wreath'],
  ['2026-12-26', 'lights'],
  ['2026-12-31', 'lights'],
  ['2027-01-01', 'lights'],         // Christmas season's new-year phase
  ['2027-01-02', 'lights'],
  ['2027-01-03', 'lights'],         // winter season's new-year phase
  ['2027-01-10', 'lights'],
  ['2027-01-11', 'lights'],
  ['2027-01-30', 'lights'],
  ['2027-01-31', 'snow'],           // Setsubun week
  ['2027-02-28', 'snow'],
  ['2027-03-01', null],             // Hinamatsuri: default rooms
  ['2027-03-06', null],
  ['2027-03-07', null],
];
for (const [date, look] of expected) {
  assert.strictEqual(seasonal.lookForDate(skins, date), look, `${date} should use ${look || 'the default rooms'}`);
  assert.strictEqual(seasonal.activeLook({ skins, dateKey: date, search: '' }), look, `activeLook on ${date}`);
}
assert.strictEqual(skins.seasonIdForDate('2027-01-02'), 'christmas-2026');
assert.strictEqual(skins.seasonPhase('christmas-2026', '2027-01-02').id, 'new-year');
assert.strictEqual(skins.seasonIdForDate('2027-01-03'), 'japan-winter-2027');
assert.strictEqual(skins.seasonPhase('japan-winter-2027', '2027-01-03').id, 'new-year');
assert.strictEqual(skins.seasonPhase('christmas-2026', '2026-11-15').mazeSnow, true,
  'first-snow keeps Maze snow while Karasuki keeps its default rooms');

// Every phase look is a real look.
for (const id of ['christmas-2026', 'japan-winter-2027']) {
  for (const phase of skins.getSeason(id).phases) {
    if (phase.karasukiLook) assert.ok(seasonal.isLook(phase.karasukiLook), `${id}/${phase.id} names an unknown look`);
  }
}

// ── Addresses: every room of every look exists; others keep the default ──
for (const look of Object.keys(seasonal.LOOKS)) {
  for (const room of seasonal.KARASUKI_ROOMS) {
    const src = seasonal.karasukiRoomSrc(room, `assets/img/karasuki/${room}.webp`, look);
    assert.ok(fs.existsSync(path.join(ROOT, src)), `${look}: ${src} must exist`);
  }
}
assert.strictEqual(seasonal.karasukiRoomSrc('room_01', 'd.webp', 'lights-wreath'), 'assets/img/seasonal/lights-wreath/karasuki/room_01.webp');
assert.strictEqual(seasonal.karasukiRoomSrc('room_02', 'd.webp', 'lights-wreath'), 'assets/img/seasonal/lights/karasuki/room_02.webp');
assert.strictEqual(seasonal.karasukiRoomSrc('room_01', 'd.webp', 'lights'), 'assets/img/seasonal/lights/karasuki/room_01.webp');
assert.strictEqual(seasonal.karasukiRoomSrc('room_01', 'd.webp', null), 'd.webp');
assert.strictEqual(seasonal.karasukiRoomSrc('room_16', 'd.webp', 'snow'), 'd.webp');
assert.strictEqual(seasonal.karasukiRoomSrc('room_01', 'd.webp', 'spring'), 'd.webp');

// ── Preview: art only ────────────────────────────────────────────────────
assert.strictEqual(seasonal.activeLook({ skins, dateKey: '2026-10-15', search: '?look=snow' }), 'snow');
assert.strictEqual(seasonal.activeLook({ skins, dateKey: '2026-12-10', search: '?look=default' }), null);
assert.strictEqual(seasonal.activeLook({ skins, dateKey: '2026-12-10', search: '?look=summer' }), 'lights-wreath',
  'an unknown preview value falls back to the date');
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

const wreath = karasukiWith('lights-wreath');
const room1 = wreath.getImage('room_01');
assert.strictEqual(room1.src, 'assets/img/seasonal/lights-wreath/karasuki/room_01.webp');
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
const swap = karasukiWith('snow');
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
// Christmas rooms Dec 1-25 only; every other date keeps the default rooms
// (Millersburg's winter rooms come later).
for (const [date, look] of [
  ['2026-11-30', null], ['2026-12-01', 'christmas'], ['2026-12-25', 'christmas'],
  ['2026-12-26', null], ['2027-01-05', null], ['2027-02-10', null],
]) {
  assert.strictEqual(seasonal.worldLookForDate('millersburg', skins, date), look, `Millersburg on ${date}`);
  assert.strictEqual(seasonal.activeWorldLook('millersburg', { skins, dateKey: date, search: '' }), look,
    `Millersburg activeWorldLook on ${date}`);
}
assert.strictEqual(seasonal.worldLookForDate('karasuki', skins, '2026-12-10'), null, 'worldLooks is for other worlds only');
for (let n = 1; n <= 15; n++) {
  const id = `room_${String(n).padStart(2, '0')}`;
  const src = seasonal.worldRoomSrc('millersburg', id, `assets/img/millersburg/${id}.webp`, 'christmas');
  assert.strictEqual(src, `assets/img/seasonal/christmas/millersburg/${id}.webp`);
  assert.ok(fs.existsSync(path.join(ROOT, src)), `${src} exists`);
}
assert.strictEqual(seasonal.worldRoomSrc('millersburg', 'room_01', 'd.webp', null), 'd.webp', 'no look: default room');
assert.strictEqual(seasonal.worldRoomSrc('millersburg', 'room_01', 'd.webp', 'snow'), 'd.webp', 'a look without art: default room');
assert.strictEqual(seasonal.worldRoomSrc('millersburg', 'room_99', 'd.webp', 'christmas'), 'd.webp', 'unknown room: default');
// Previews: ?look=christmas shows the art in any month; ?look=default forces the rooms.
assert.strictEqual(seasonal.activeWorldLook('millersburg', { skins, dateKey: '2027-03-01', search: '?look=christmas' }), 'christmas');
assert.strictEqual(seasonal.activeWorldLook('millersburg', { skins, dateKey: '2026-12-10', search: '?look=default' }), null);
assert.strictEqual(seasonal.activeWorldLook('millersburg', { skins, dateKey: '2026-12-10', search: '?look=lights' }), 'christmas',
  'a look Millersburg has no art for is ignored');

// The room module asks once and falls back per room after a failed load.
function millersburgRoomsOn(dateKey) {
  const win = { BoohaSkins: skins, location: { search: '' } };
  win.BoohaSeasonalBackgrounds = {
    ...seasonal,
    activeWorldLook: (world, options = {}) => seasonal.activeWorldLook(world, { skins, dateKey, search: '', ...options }),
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
const marRooms = millersburgRoomsOn('2027-03-10');
assert.strictEqual(marRooms.ART.room('room_03'), 'assets/img/millersburg/room_03.webp', 'out of season: default rooms');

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

console.log('Seasonal backgrounds passed: date mapping, room files, art-only preview, room-keyed cache, default fallback, load order, January lights, Millersburg Christmas rooms.');
