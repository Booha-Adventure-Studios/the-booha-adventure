#!/usr/bin/env node
'use strict';

// Seasonal hub, homework and Maze backgrounds (pass 3b). The look comes from
// the same switcher as Karasuki; js/ui/seasonal-page-backgrounds.js sets CSS
// custom properties (full addresses) and swaps the Maze <img>, falling back to
// each default if a seasonal image fails. Only the page's named backgrounds
// for the active look are requested.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const loadClassicScript = require('./helpers/load-classic-script.cjs');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const seasonal = loadClassicScript(path.join(ROOT, 'js/core/seasonal-backgrounds.js'));

// ── Mapping ──────────────────────────────────────────────────────────────
const names = ['background-1', 'hw-background-1', 'maze'];
assert.strictEqual(seasonal.hubSrc('background-1', 'christmas'), 'assets/img/seasonal/christmas/hub/background-1.webp');
assert.strictEqual(seasonal.hubSrc('maze', 'christmas'), 'assets/img/seasonal/winter/hub/maze.webp', 'Christmas fills the Maze from winter');
assert.strictEqual(seasonal.hubSrc('hw-background-1', 'winter'), 'assets/img/seasonal/winter/hub/hw-background-1.webp');
assert.strictEqual(seasonal.hubSrc('background-1', 'new-year'), null, 'the hub has no New Year art (the calendar keeps it on christmas)');
assert.strictEqual(seasonal.hubSrc('maze', null), null);
assert.strictEqual(seasonal.hubSrc('tree-arch', 'winter'), null, 'images without seasonal art keep their default');
for (const look of ['christmas', 'winter']) {
  for (const name of names) {
    const src = seasonal.hubSrc(name, look);
    assert.ok(src && fs.existsSync(path.join(ROOT, src)), `${look}/${name}: ${src} must exist`);
  }
}
assert.deepStrictEqual(Object.keys(seasonal.HUB_CSS_VARS).sort(), ['background-1', 'hw-background-1']);
assert.ok(read('js/ui/seasonal-page-backgrounds.js').includes("api.activeLook({ world: 'hub' })"),
  "the hub pages follow the hub's own column in the calendar");

// ── Page script, run against a stand-in page ─────────────────────────────
const pageScript = read('js/ui/seasonal-page-backgrounds.js');
function runPage({ look, backgrounds, imgs = [] }) {
  const state = { look };
  const requested = [];
  const probes = [];
  class FakeImage {
    constructor() { this.listeners = []; probes.push(this); }
    addEventListener(type, fn) { this.listeners.push({ type, fn }); }
    set src(value) { this._src = value; requested.push(value); }
    get src() { return this._src; }
    fail() { this.listeners.filter(l => l.type === 'error').forEach(l => l.fn({})); }
  }
  const styles = new Map();
  const document = {
    baseURI: 'https://example.test/the-booha-adventure/maze.html',
    currentScript: { dataset: { backgrounds } },
    documentElement: { style: {
      setProperty: (k, v) => styles.set(k, v),
      removeProperty: k => styles.delete(k),
      getPropertyValue: k => styles.get(k) || '',
    } },
    querySelectorAll: selector => imgs.filter(img => selector === `img[data-seasonal-background="${img.name}"]`),
  };
  const window = {
    document,
    Image: FakeImage,
    BoohaSeasonalBackgrounds: { ...seasonal, activeLook: () => state.look },
  };
  vm.runInNewContext(pageScript, { window, URL, String, Map });
  return { styles, requested, probes, state, apply: () => window.BoohaSeasonalPageBackgrounds.apply() };
}
function fakeImg(name, src) {
  return {
    name, listeners: [], dataset: {}, _src: src,
    getAttribute() { return this._src; },
    addEventListener(type, fn) { this.listeners.push({ type, fn }); },
    set src(value) { this._src = value; },
    get src() { return this._src; },
    fail() { this.listeners.filter(l => l.type === 'error').forEach(l => l.fn({})); },
  };
}
const base = 'https://example.test/the-booha-adventure/assets/img/seasonal/';

// Hub in December: CSS property set at once, to a full address.
let run = runPage({ look: 'christmas', backgrounds: 'background-1' });
assert.strictEqual(run.styles.get('--seasonal-background-1'), `url("${base}christmas/hub/background-1.webp")`);
assert.deepStrictEqual(run.requested, [`${base}christmas/hub/background-1.webp`],
  'only the named background of the active look is requested');
run.probes[0].fail();
assert.ok(!run.styles.has('--seasonal-background-1'), 'a failed seasonal image falls back to the default');

// Maze page in February: Daily Check background plus the Maze image.
const maze = fakeImg('maze', 'assets/img/maze.webp');
run = runPage({ look: 'winter', backgrounds: 'background-1 maze', imgs: [maze] });
assert.ok(run.styles.get('--seasonal-background-1').includes('/seasonal/winter/hub/background-1.webp'));
assert.strictEqual(maze.src, `${base}winter/hub/maze.webp`);
assert.ok(!run.styles.has('--seasonal-hw-background-1'), 'backgrounds the page does not name are left alone');
maze.fail();
assert.strictEqual(maze.src, 'assets/img/maze.webp', 'a failed seasonal Maze shows its default');
maze.fail();
assert.strictEqual(maze.src, 'assets/img/maze.webp', 'the Maze fallback runs once and never loops');

// Homework.
run = runPage({ look: 'christmas', backgrounds: 'hw-background-1' });
assert.ok(run.styles.get('--seasonal-hw-background-1').includes('/seasonal/christmas/hub/hw-background-1.webp'));

// No look: nothing changes, nothing is requested.
const plainMaze = fakeImg('maze', 'assets/img/maze.webp');
run = runPage({ look: null, backgrounds: 'background-1 maze', imgs: [plainMaze] });
assert.strictEqual(run.styles.size, 0);
assert.strictEqual(run.requested.length, 0);
assert.strictEqual(plainMaze.src, 'assets/img/maze.webp');

// apply() again when the date changes (the hub): Jan 30 -> Jan 31 -> Mar 1.
const hubMaze = fakeImg('maze', 'assets/img/maze.webp');
run = runPage({ look: 'christmas', backgrounds: 'background-1 maze', imgs: [hubMaze] });
const lightsProbe = run.probes[0];
assert.ok(run.styles.get('--seasonal-background-1').includes('/christmas/hub/'));
run.state.look = 'winter';
assert.strictEqual(run.apply(), 'winter');
assert.ok(run.styles.get('--seasonal-background-1').includes('/winter/hub/'), 'a new day can switch the look');
lightsProbe.fail();
assert.ok(run.styles.get('--seasonal-background-1').includes('/winter/hub/'),
  "a late failure of the old look's image does not undo the new look");
const before = run.requested.length;
assert.strictEqual(run.apply(), 'winter');
assert.strictEqual(run.requested.length, before, 'the same look is not applied twice');
run.state.look = null;
assert.strictEqual(run.apply(), null);
assert.strictEqual(run.styles.size, 0, 'with no look active every default returns');
assert.strictEqual(hubMaze.src, 'assets/img/maze.webp', 'the Maze image returns to its default');

// ── Styles read the property with the default as fallback ────────────────
const hubCss = read('theme/hub.css');
assert.ok(/#app \{[^}]*var\(--seasonal-background-1, url\('\.\.\/assets\/img\/background-1\.webp'\)\)/.test(hubCss), '#app uses the seasonal hub background');
assert.ok(/html\[data-season="christmas"\] #startScene \{[^}]*var\(--seasonal-background-1, url\('\.\.\/assets\/img\/background-1\.webp'\)\)/.test(hubCss),
  'the Christmas start scene uses the seasonal hub background');
const dailyCheck = read('js/daily-check.js');
assert.strictEqual((dailyCheck.match(/var\(--seasonal-background-1, url\('\$\{BASE\}assets\/img\/background-1\.webp'\)\)/g) || []).length, 3,
  'all three Daily Check backgrounds use the seasonal hub background');
assert.ok(!/[^(]url\('(?:\$\{BASE\})?assets\/img\/background-1\.webp'\)/.test(dailyCheck.replace(/var\(--seasonal-background-1, url\('\$\{BASE\}assets\/img\/background-1\.webp'\)\)/g, '')),
  'Daily Check has no plain hub background left');
const homework = read('homework.html');
assert.ok(homework.includes("var(--seasonal-hw-background-1, url('assets/img/hw-background-1.webp'))"), 'homework uses the seasonal background');

// ── Pages load the scripts in order and name their backgrounds ───────────
function order(file, expectedBackgrounds) {
  const html = read(file);
  const at = needle => html.indexOf(needle);
  const skins = at('js/core/booha-skins.js"');
  const switcher = at('js/core/seasonal-backgrounds.js"');
  const page = at('js/ui/seasonal-page-backgrounds.js"');
  assert.ok(skins > 0 && switcher > skins && page > switcher, `${file}: booha-skins, then seasonal-backgrounds, then the page script`);
  const tag = html.slice(page, html.indexOf('>', page));
  assert.ok(tag.includes(`data-backgrounds="${expectedBackgrounds}"`), `${file} names ${expectedBackgrounds}`);
  return html;
}
order('index.html', 'background-1');
const mazeHtml = order('maze.html', 'background-1 maze-path');
assert.ok(mazeHtml.includes('<img id="mazeImg" src="assets/img/maze-path.webp" data-seasonal-background="maze-path"'), 'the Maze image is marked for seasonal art');
assert.ok(mazeHtml.indexOf('id="mazeImg"') < mazeHtml.indexOf('js/ui/seasonal-page-backgrounds.js"'), 'the Maze image exists before the page script runs');
const homeworkHtml = order('homework.html', 'hw-background-1');
assert.ok(homeworkHtml.indexOf('id="stage"') < homeworkHtml.indexOf('js/ui/seasonal-page-backgrounds.js"'));
// Daily Check also opens on the profile and in Millersburg.
order('profile.html', 'background-1');
order('millersburg.html', 'background-1');

// The hub follows the date: its existing date-change refresh re-applies.
const index = read('index.html');
const refresh = index.slice(index.indexOf('function refreshSeasonIfDateChanged()'), index.indexOf("document.addEventListener('visibilitychange'", index.indexOf('function refreshSeasonIfDateChanged()')));
assert.ok(/window\.BoohaSeasonalPageBackgrounds\?\.apply\?\.\(\)/.test(refresh), 'the hub re-applies seasonal backgrounds when the date changes');

console.log('Seasonal page backgrounds passed: mapping and files, full-address CSS properties, Maze swap, fallbacks, re-apply on date change, Daily Check on all four pages.');
