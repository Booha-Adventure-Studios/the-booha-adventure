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
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const seasonal = require(path.join(ROOT, 'js/core/seasonal-backgrounds.js'));

// ── Mapping ──────────────────────────────────────────────────────────────
const names = ['background-1', 'hw-background-1', 'maze'];
assert.strictEqual(seasonal.hubSrc('background-1', 'lights'), 'assets/img/seasonal/lights/hub/background-1.webp');
assert.strictEqual(seasonal.hubSrc('background-1', 'lights-wreath'), 'assets/img/seasonal/lights/hub/background-1.webp');
assert.strictEqual(seasonal.hubSrc('maze', 'lights'), 'assets/img/seasonal/snow/hub/maze.webp', 'lights reuses the snow Maze');
assert.strictEqual(seasonal.hubSrc('maze', 'lights-wreath'), 'assets/img/seasonal/snow/hub/maze.webp');
assert.strictEqual(seasonal.hubSrc('hw-background-1', 'snow'), 'assets/img/seasonal/snow/hub/hw-background-1.webp');
assert.strictEqual(seasonal.hubSrc('maze', null), null);
assert.strictEqual(seasonal.hubSrc('tree-arch', 'snow'), null, 'images without seasonal art keep their default');
for (const look of Object.keys(seasonal.LOOKS)) {
  for (const name of names) {
    const src = seasonal.hubSrc(name, look);
    assert.ok(src && fs.existsSync(path.join(ROOT, src)), `${look}/${name}: ${src} must exist`);
  }
}
assert.deepStrictEqual(Object.keys(seasonal.HUB_CSS_VARS).sort(), ['background-1', 'hw-background-1']);

// ── Page script, run against a stand-in page ─────────────────────────────
const pageScript = read('js/ui/seasonal-page-backgrounds.js');
function runPage({ look, backgrounds, imgs = [] }) {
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
    } },
    querySelectorAll: selector => imgs.filter(img => selector === `img[data-seasonal-background="${img.name}"]`),
  };
  const window = {
    document,
    Image: FakeImage,
    BoohaSeasonalBackgrounds: { ...seasonal, activeLook: () => look },
  };
  vm.runInNewContext(pageScript, { window, URL, String });
  return { styles, requested, probes };
}
function fakeImg(name, src) {
  return {
    name, listeners: [], dataset: {}, _src: src,
    getAttribute: () => src,
    addEventListener(type, fn) { this.listeners.push({ type, fn }); },
    set src(value) { this._src = value; },
    get src() { return this._src; },
    fail() { this.listeners.filter(l => l.type === 'error').forEach(l => l.fn({})); },
  };
}

// Hub in December: CSS property set at once, to a full address.
let run = runPage({ look: 'lights-wreath', backgrounds: 'background-1' });
assert.strictEqual(run.styles.get('--seasonal-background-1'),
  'url("https://example.test/the-booha-adventure/assets/img/seasonal/lights/hub/background-1.webp")');
assert.deepStrictEqual(run.requested, ['https://example.test/the-booha-adventure/assets/img/seasonal/lights/hub/background-1.webp'],
  'only the named background of the active look is requested');
run.probes[0].fail();
assert.ok(!run.styles.has('--seasonal-background-1'), 'a failed seasonal image falls back to the default');

// Maze page in February: Daily Check background plus the Maze image.
const maze = fakeImg('maze', 'assets/img/maze.webp');
run = runPage({ look: 'snow', backgrounds: 'background-1 maze', imgs: [maze] });
assert.ok(run.styles.get('--seasonal-background-1').includes('/seasonal/snow/hub/background-1.webp'));
assert.strictEqual(maze.src, 'https://example.test/the-booha-adventure/assets/img/seasonal/snow/hub/maze.webp');
assert.ok(!run.styles.has('--seasonal-hw-background-1'), 'backgrounds the page does not name are left alone');
maze.fail();
assert.strictEqual(maze.src, 'assets/img/maze.webp', 'a failed seasonal Maze shows its default');
maze.fail();
assert.strictEqual(maze.src, 'assets/img/maze.webp', 'the Maze fallback runs once');

// Homework.
run = runPage({ look: 'lights', backgrounds: 'hw-background-1' });
assert.ok(run.styles.get('--seasonal-hw-background-1').includes('/seasonal/lights/hub/hw-background-1.webp'));

// No look: nothing changes, nothing is requested.
const plainMaze = fakeImg('maze', 'assets/img/maze.webp');
run = runPage({ look: null, backgrounds: 'background-1 maze', imgs: [plainMaze] });
assert.strictEqual(run.styles.size, 0);
assert.strictEqual(run.requested.length, 0);
assert.strictEqual(plainMaze.src, 'assets/img/maze.webp');

// ── Styles read the property with the default as fallback ────────────────
const hubCss = read('theme/hub.css');
assert.ok(/#app \{[^}]*var\(--seasonal-background-1, url\('\.\.\/assets\/img\/background-1\.webp'\)\)/.test(hubCss), '#app uses the seasonal hub background');
assert.ok(/html\[data-season="christmas"\] #startScene \{[^}]*var\(--seasonal-background-1, url\('\.\.\/assets\/img\/background-1\.webp'\)\)/.test(hubCss),
  'the Christmas start scene uses the seasonal hub background');
const dailyCheck = read('js/daily-check.js');
assert.strictEqual((dailyCheck.match(/var\(--seasonal-background-1, url\('assets\/img\/background-1\.webp'\)\)/g) || []).length, 3,
  'all three Daily Check backgrounds use the seasonal hub background');
assert.ok(!/[^(]url\('assets\/img\/background-1\.webp'\)/.test(dailyCheck.replace(/var\(--seasonal-background-1, url\('assets\/img\/background-1\.webp'\)\)/g, '')),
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
const mazeHtml = order('maze.html', 'background-1 maze');
assert.ok(mazeHtml.includes('<img id="mazeImg" src="assets/img/maze.webp" data-seasonal-background="maze"'), 'the Maze image is marked for seasonal art');
assert.ok(mazeHtml.indexOf('id="mazeImg"') < mazeHtml.indexOf('js/ui/seasonal-page-backgrounds.js"'), 'the Maze image exists before the page script runs');
const homeworkHtml = order('homework.html', 'hw-background-1');
assert.ok(homeworkHtml.indexOf('id="stage"') < homeworkHtml.indexOf('js/ui/seasonal-page-backgrounds.js"'));

console.log('Seasonal page backgrounds passed: mapping and files, CSS properties with full addresses, Maze image swap, fallbacks, no look = no change, page wiring.');
