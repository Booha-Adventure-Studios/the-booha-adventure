#!/usr/bin/env node
'use strict';

// Intro player (still pictures + camera move + title + sound): settings,
// files, timing against the real audio, the season mapping by date, and the
// player's guarantees. See js/core/intro-config.js and PERFORMANCE-BUDGETS.md.
const assert = require('assert');
const childProcess = require('child_process');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
// Loaded through vm, not require(): a package.json with "type": "module" in a
// folder above the checkout would otherwise make Node load it as an ES module.
const C = (() => {
  const ctx = { URLSearchParams, globalThis: {} };
  ctx.window = ctx.globalThis;
  vm.createContext(ctx);
  vm.runInContext(read('js/core/intro-config.js'), ctx, { filename: 'js/core/intro-config.js' });
  return ctx.globalThis.BoohaIntroConfig;
})();

// ── Pictures: config and folders match both ways ─────────────────────────
for (const look of C.LOOKS) {
  const onDisk = fs.readdirSync(path.join(ROOT, C.ROOT, look)).filter(n => n.endsWith('.webp')).map(n => n.slice(0, -5)).sort();
  const listed = Object.keys(C.PICTURES).filter(p => C.PICTURES[p][look]).sort();
  assert.deepStrictEqual(listed, onDisk, `assets/intro/${look} and PICTURES must list the same pictures`);
}
for (const [name, looks] of Object.entries(C.PICTURES)) {
  assert.ok(looks.default, `${name} needs a default picture`);
  for (const [look, point] of Object.entries(looks)) {
    assert.ok(C.LOOKS.includes(look), `${name}: unknown look ${look}`);
    for (const key of ['x', 'y', 'glow', 'lx']) {
      assert.ok(point[key] >= 0 && point[key] <= 1, `${name}/${look}: ${key} must be 0..1`);
    }
  }
}
assert.strictEqual(C.pictureSrc('akiya', 'new-year'), 'assets/intro/new-year/akiya.webp', 'Japanese year-end art is the New Year picture');
assert.strictEqual(C.pictureSrc('akiya', 'christmas'), 'assets/intro/default/akiya.webp', 'no Christmas art: default in December');
assert.strictEqual(C.pictureSrc('hub', 'new-year'), 'assets/intro/christmas/hub.webp', 'no New Year art: Christmas carries through New Year');
assert.strictEqual(C.pictureSrc('hub', 'spring'), 'assets/intro/default/hub.webp', 'a look without art falls back to default');

// ── Worlds: titles, shots and timing against the real sound ──────────────
const STINGS = (() => {
  const ctx = { globalThis: {} };
  ctx.window = ctx.globalThis;
  vm.createContext(ctx);
  vm.runInContext(read('js/core/intro-stings.js'), ctx);
  return ctx.globalThis.BoohaIntroStings.NAMES;
})();
const EXPECTED = ['akiya', 'grimmerglen', 'happyHouse', 'hub', 'karasuki', 'maze', 'millersburg', 'muenba', 'talkHouse', 'utsuroba'];
assert.deepStrictEqual(Object.keys(C.WORLDS).sort(), EXPECTED);
{
  const ctx = { globalThis: {} }; ctx.window = ctx.globalThis; vm.createContext(ctx);
  vm.runInContext(read('js/core/intro-videos.js'), ctx);
  const ids = ctx.globalThis.BoohaIntroVideos.IDS;
  EXPECTED.forEach(id => assert.ok(ids.includes(id), `${id} needs a weekly rule in intro-videos.js`));
}
// Every page that plays an intro loads the three intro scripts in order.
for (const page of ['index.html', 'maze.html', 'karasuki.html', 'utsuroba.html']) {
  const src = read(page);
  const at = name => src.search(new RegExp(`<script src="(\\./)?js/core/${name}\\.js"></script>`));
  assert.ok(at('intro-videos') >= 0 && at('intro-videos') < at('intro-config') && at('intro-config') < at('intro-stings') && at('intro-stings') < at('intro-player'),
    `${page} loads intro-videos, intro-config, intro-stings, intro-player in order`);
}
for (const [id, w] of Object.entries(C.WORLDS)) {
  assert.ok(Array.isArray(w.lines) && w.lines.length && w.lines.length === w.size.length, `${id}: one size per title line`);
  assert.ok(['fireflies', 'mist', 'embers', 'sparks', 'orbs', 'leaves', 'sparkles', 'dust'].includes(w.effect), `${id}: unknown effect`);
  assert.ok(w.titleIn > 0 && w.titleIn < w.duration - 1, `${id}: the title must appear at least a second before the end`);
  if (w.titleOut !== null) assert.ok(w.titleOut > w.titleIn + 1 && w.titleOut < w.duration, `${id}: title out after in, before the end`);
  assert.ok(!!w.audio !== !!w.sting, `${id}: exactly one of audio or sting`);
  if (w.audio) {
    const file = path.join(ROOT, C.ROOT, 'audio', w.audio);
    assert.ok(fs.existsSync(file), `${id}: ${w.audio} missing`);
    const seconds = Number(childProcess.execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }));
    assert.ok(Math.abs(seconds - w.duration) < 0.06, `${id}: duration ${w.duration} must match its audio (${seconds.toFixed(3)} s)`);
  } else {
    assert.ok(STINGS.includes(w.sting), `${id}: no sting named ${w.sting}`);
    assert.ok(w.duration <= 6.2, `${id}: a sting is 6.2 s long`);
  }
  for (const look of C.LOOKS) {
    const shots = C.shotsFor(id, look);
    assert.strictEqual(shots.length, w.shots.length);
    assert.strictEqual(shots[0].t0, 0); assert.strictEqual(shots[shots.length - 1].t1, w.duration);
    shots.forEach(s => assert.ok(fs.existsSync(path.join(ROOT, C.pictureSrc(s.picture, look))), `${id}/${look}: ${s.picture} picture missing`));
  }
}
// Off-centre subjects land on themselves so a portrait screen keeps them.
for (const look of ['default', 'christmas', 'winter']) {
  assert.ok(C.shotsFor('millersburg', look)[0].lx < 0.4, `millersburg/${look}: the camera lands on the sign`);
}
assert.ok(C.shotsFor('happyHouse', 'winter')[1].indoor, "Mister Happy's hall is indoors (dust, never snow)");

// ── Seasons: the app's own dated phases decide the look ──────────────────
const ctx = {
  console, Date, Math, JSON, Intl,
  window: {},
  localStorage: { getItem() { return null; }, setItem() {} },
  document: { dispatchEvent() {}, documentElement: { dataset: {}, style: { setProperty() {} } } },
  CustomEvent: class { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } },
};
Object.assign(ctx.window, { localStorage: ctx.localStorage, document: ctx.document, CustomEvent: ctx.CustomEvent });
vm.createContext(ctx);
vm.runInContext(read('js/core/booha-skins.js'), ctx, { filename: 'js/core/booha-skins.js' });
const skins = ctx.window.BoohaSkins;
const cases = [
  ['2026-10-20', 'default', null],
  ['2026-11-01', 'default', 'light'], ['2026-11-30', 'default', 'light'],
  ['2026-12-01', 'christmas', 'light'], ['2026-12-25', 'christmas', 'light'], ['2026-12-31', 'christmas', 'light'],
  ['2027-01-01', 'new-year', 'light'], ['2027-01-02', 'new-year', 'light'], ['2027-01-10', 'new-year', 'light'],
  ['2027-01-11', 'winter', 'heavy'], ['2027-02-03', 'winter', 'heavy'], ['2027-02-28', 'winter', 'heavy'],
  ['2027-03-01', 'default', null], ['2027-04-10', 'default', null],
];
for (const [date, look, snow] of cases) {
  const s = C.seasonFor(skins, date);
  assert.deepStrictEqual([s.look, s.snow], [look, snow], `${date}: expected ${look}/${snow}, got ${s.look}/${s.snow}`);
}
// Every dated phase the app defines is mapped or deliberately default.
for (const id of ['halloween-2026', 'christmas-2026', 'japan-winter-2027']) {
  const season = skins.getSeason(id);
  for (const phase of (season && season.phases) || []) {
    assert.ok(C.PHASES[phase.id] || C.DEFAULT_PHASES.includes(phase.id), `phase ${phase.id} of ${id} has no intro look`);
  }
}
// The look comes from the shared calendar (looks.intro), never from PHASES,
// and the fallback order matches the copy every page uses to keep caches.
for (const [id, entry] of Object.entries(C.PHASES)) {
  assert.deepStrictEqual(Object.keys(entry), ['snow'], `PHASES.${id} holds only snow; the look lives in booha-skins.js`);
}
for (const id of ['christmas-2026', 'japan-winter-2027']) {
  for (const phase of skins.getSeason(id).phases) {
    const look = phase.looks && phase.looks.intro;
    if (look) assert.ok(C.LOOKS.includes(look) && look !== 'default', `${id}/${phase.id}: unknown intro look ${look}`);
  }
}
{
  // Loaded through vm too (see above). No service worker here, so it reports nothing.
  const shared = (() => {
    const sctx = { URLSearchParams, window: {} };
    vm.createContext(sctx);
    vm.runInContext(read('js/core/seasonal-backgrounds.js'), sctx, { filename: 'js/core/seasonal-backgrounds.js' });
    return sctx.window.BoohaSeasonalBackgrounds;
  })();
  const plain = value => JSON.parse(JSON.stringify(value));
  const seasonalOnly = Object.fromEntries(Object.entries(plain(C.FALLBACK))
    .filter(([look]) => look !== 'default')
    .map(([look, chain]) => [look, chain.filter(l => l !== 'default')]));
  assert.deepStrictEqual(plain(shared.INTRO_FALLBACK), seasonalOnly,
    'INTRO_FALLBACK in seasonal-backgrounds.js must match intro-config.js FALLBACK (without default)');
  for (const [date, look] of [['2026-11-15', null], ['2026-12-28', 'christmas'], ['2027-01-05', 'new-year'], ['2027-01-20', 'winter'], ['2027-03-03', null]]) {
    assert.strictEqual(shared.introLookForDate(skins, date), look, `shared intro look on ${date}`);
    assert.strictEqual(C.seasonFor(skins, date).look, look || 'default', `player and shared module agree on ${date}`);
  }
}
assert.strictEqual(C.seasonForPhase({ id: 'first-snow' }).look, 'default', 'a phase without an intro look keeps the default pictures');
assert.strictEqual(C.seasonForPhase({ id: 'first-snow' }).snow, 'light');
assert.strictEqual(C.seasonForPhase(null), C.DEFAULT_SEASON);
assert.strictEqual(C.previewSeason('?intro-season=winter').snow, 'heavy');
assert.strictEqual(C.previewSeason('?intro-season=bogus'), null);

// ── Player guarantees ─────────────────────────────────────────────────────
const player = read('js/core/intro-player.js');
assert.ok(!/<video|createElement\('video'\)/.test(player), 'the intro player uses no video');
assert.ok(!/getOutputTimestamp|outputLatency/.test(player), 'the audio clock never times the intro (desktop timestamps froze or ended intros early)');
assert.ok(/const clock = wall;/.test(player), 'the pictures follow the page clock');
assert.ok(player.includes('prefers-reduced-motion'), 'reduced motion is honoured');
assert.ok(/function unlock\(\)/.test(player) && player.includes('resume()'), 'unlock() wakes audio inside the tap');
assert.ok(player.includes("finish('error')") && player.includes('LOAD_TIMEOUT_MS'), 'a failed load resolves so the caller can move on');
assert.ok(player.includes("shot.indoor ? 'dust'"), 'indoor shots never get snow');
assert.ok(/BACKSTOP_S[\s\S]*overdue[\s\S]*finish\('ended'\)/.test(player), 'every intro finishes within the backstop');
assert.ok(/try \{\s*if \(c\.state !== 'running'\)[\s\S]*?src\.start\(t0\);[\s\S]*?\} catch \(_\) \{/.test(player), 'an audio setup error falls back to a silent intro');
assert.ok(!/run\.src\.stop\(\)[^\n]*\n[^\n]*return wall\(\)/.test(player), 'the sound is never stopped by a clock check');
assert.ok(/try \{ t = run\.clock\(\); render\(t\); \} catch \(_\) \{ finish\('error'\); return; \}/.test(player), 'a drawing error ends the intro so the destination opens');
assert.ok(/\}, \(\) => finish\('error'\)\)\.catch\(\(\) => finish\('error'\)\);/.test(player), 'a startup error still resolves the intro');
assert.ok(/addEventListener\('pageshow', e => \{ if \(e && e\.persisted\) close\(\); \}\)/.test(player), 'Back (bfcache restore) removes a leftover intro layer on every page');
// Pages that start portal intros clear their own fade and exit flags on restore.
const karasukiJs = read('js/karasuki.js');
assert.ok(/addEventListener\('pageshow', e => \{\s*if \(!e\.persisted\) return;[\s\S]{0,260}kara-fade[\s\S]{0,260}state\.muenbaExiting = false; state\.grimmerglenExiting = false;/.test(karasukiJs), 'Karasuki restores its fade and portal exits after Back');
assert.ok(/addEventListener\('pageshow', e => \{\s*if \(!e\.persisted\) return;[\s\S]{0,200}buki-fade[\s\S]{0,200}state\.exitingToKarasuki = false;/.test(read('js/utsuroba.js')), 'Utsuroba restores its fade after Back');
assert.ok(/state\.grimmerglenExiting = false;\s*state\.musicStarted = false;/.test(karasukiJs), 'Karasuki: the next tap restarts the music after Back');
assert.ok(/state\.exitingToKarasuki = false;\s*state\.musicStarted = false;/.test(read('js/utsuroba.js')), 'Utsuroba: the next tap restarts the music after Back');
{
  const maze = read('maze.html');
  const restore = maze.slice(maze.indexOf("// bfcache pageshow"), maze.indexOf('</script>', maze.indexOf("// bfcache pageshow")));
  assert.ok(/if\(!e\.persisted\)return;\s*setTravelLock\(false\);/.test(restore), 'Maze: Back after a world entrance clears the travel lock');
}
assert.ok(read('assets/fonts/cinzel-OFL.txt').includes('SIL Open Font License'));

console.log('Intro player test passed: 9 worlds, 4 looks, season mapping by date, sound timing and player guarantees.');

// A file-playback failure must leave the intro eligible for the next visit,
// while successful playback and explicitly silent intros still complete.
(async () => {
  async function runIntro(fail, silent = false) {
    let now = 0, frame = null, attempts = 0;
    const node = () => ({
      style: { setProperty() {} }, clientWidth: 800, clientHeight: 600,
      appendChild() {}, append() {}, removeChild() {}, setAttribute() {},
      addEventListener() {}, querySelector: () => null, querySelectorAll: () => [],
      getContext: () => ({ setTransform() {}, clearRect() {} }),
    });
    const w = {
      BoohaIntroConfig: C, location: { search: '' }, matchMedia: () => ({ matches: true }),
      document: { body: node(), head: node(), createElement: node, addEventListener() {}, removeEventListener() {} },
      Image: function () { return { decode: async () => {} }; },
      fetch: async () => ({ ok: true, blob: async () => ({ type: 'audio/mp4' }) }),
      URL: { createObjectURL: () => 'blob:karasuki' },
      BoohaSFX: {
        filesOnly: () => true, prime() {},
        context() { throw new Error('file playback must not open a live context'); },
        playFile(url, options) {
          assert.equal(url, 'blob:karasuki');
          attempts++;
          Promise.resolve().then(() => fail ? options.onFail(new Error('unavailable')) : options.onStart());
          return { el: {}, stop() {} };
        },
      },
      performance: { now: () => now },
      requestAnimationFrame(fn) { frame = fn; return 1; },
      cancelAnimationFrame() { frame = null; },
      setTimeout() {}, addEventListener() {}, console,
    };
    w.window = w; vm.createContext(w); vm.runInContext(player, w);
    const result = w.BoohaIntroPlayer.play('karasuki', { silent });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(typeof frame, 'function', 'the intro starts its visual clock');
    now = 6000;
    frame();
    assert.equal(attempts, silent ? 0 : 1);
    return result;
  }
  assert.equal(await runIntro(true), 'error');
  assert.equal(await runIntro(false), 'ended');
  assert.equal(await runIntro(false, true), 'ended');
  console.log('Intro file playback failure and success passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
