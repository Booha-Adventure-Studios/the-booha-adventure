#!/usr/bin/env node
// Medals that talk: every medal has one short, unique English sentence and its
// own file in medals/, and the three medal pages load what they need.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

const win = { console, URL, setTimeout };
win.window = win;
vm.createContext(win);
['js/core/media-config.js', 'js/core/trophy-case.js', 'js/ui/medal-voice.js'].forEach(f => vm.runInContext(read(f), win));
const { LINES, lineFor, clipUrl } = win.BoohaMedalVoice;

const ids = Array.from(win.BoohaTrophies.DEFS).filter(d => !d.multi).map(d => d.id);
assert.deepStrictEqual(Object.keys(LINES).sort(), ids.slice().sort(), 'one line for every medal, none left over');
['pb', 'br', 'bc'].forEach(c => assert.strictEqual(lineFor(`${c}:all_complete`).file, 'champion', `${c} champion speaks`));
assert.strictEqual(lineFor('nothing'), null);

const lines = Object.values(LINES);
assert.strictEqual(new Set(lines.map(l => l[0])).size, lines.length, 'file names are unique');
assert.strictEqual(new Set(lines.map(l => l[1])).size, lines.length, 'sentences are unique');
lines.forEach(([file, en, jp]) => {
  assert.match(file, /^[a-z]+(-[a-z]+)*$/, `${file}: small letters and hyphens only`);
  assert(en.split(' ').length <= 8 && /[A-Z].*!$/.test(en), `${en}: short and lively`);
  assert(/[ぁ-んァ-ン]/.test(jp) && !/[一-鿿]/.test(jp), `${file}: kana help`);
});
assert.match(clipUrl('arcade-dash'), /\.dev\/medals\/arcade-dash\.mp3$/, 'medals/ sits beside the curriculum audio');

// The student's turn starts when the voice stops, not when the file does.
const RATE = 1000, sound = new Float32Array(3 * RATE);
for (let i = 100; i < 1500; i++) if (i < 600 || i > 900) sound[i] = i % 2 ? 0.5 : -0.5;   // speech with a pause in it
const spoken = win.BoohaMedalVoice.spokenSeconds({ sampleRate: RATE, duration: 3, getChannelData: () => sound });
assert(spoken > 1.5 && spoken < 1.75, `the pause is kept and the quiet ending is not (${spoken})`);

for (const [page, user] of [['utsuroba-profile.html', null], ['profile.html', 'js/ui/profile-game.js'], ['arcade-profile.html', 'js/ui/arcade-counter.js'], ['millersburg-profile.html', 'js/ui/millersburg-notebook.js'], ['muenba-profile.html', 'js/ui/world-medals.js'], ['grimmerglen-profile.html', 'js/ui/world-medals.js']]) {
  const html = read(page);
  const at = file => { const i = html.indexOf(`src="./${file}"`); assert(i > 0, `${page} loads ${file}`); return i; };
  assert(at('js/core/media-config.js') < at('js/ui/medal-voice.js') && (!user || at('js/ui/medal-voice.js') < at(user)), `${page}: load order`);
  at('js/booha-sfx.js');
  assert(at('js/ui/sound-day.js') < at('js/ui/medal-voice.js'), `${page}: the day rule loads first`);
  assert(html.includes('theme/medal-voice.css'), `${page} styles the card`);
  assert(read(user || page).includes('BoohaMedalVoice.show('), `${user || page} lets medals talk`);
}
['js/ui/arcade-counter.js', 'js/ui/millersburg-notebook.js'].forEach(f => assert(read(f).includes('BoohaMedalVoice.busy()) return;'), `${f}: no medal jingles over a voice`));
['js/ui/medal-voice.js', 'js/ui/sound-day.js', 'js/ui/world-medals.js', 'theme/medal-voice.css'].forEach(f => assert(read('sw.js').includes(`/${f}\``), `${f} works offline`));

// ── No mashing: run the player on a pretend clock and tap it like a drum. ──
(async () => {
  let now = 1000, timers = [], talking = 0, most = 0, ended = null;
  const starts = [], ends = [];
  const cardOn = {};
  const element = () => ({
    classes: new Set(), hidden: false, innerHTML: '', setAttribute() {}, querySelector: () => null,
    set className(v) { this.classes = new Set(v.split(' ')); },
    get classList() { const c = this.classes; return { add: (...x) => x.forEach(v => c.add(v)), remove: x => c.delete(x), contains: x => c.has(x), toggle: (x, f) => (f ? c.add(x) : c.delete(x)) }; },
    addEventListener(type, fn) { cardOn[type] = fn; }
  });
  const clip = { sampleRate: RATE, duration: 3, getChannelData: () => sound };   // speech stops near 1.6 s
  const stop = () => { if (talking) { talking--; ends.push(now); } };
  const w = {
    console, URL, Date: { now: () => now }, clearTimeout() {}, addEventListener() {}, BOOHA_MEDIA: { audioRoot: 'https://x.dev/a' },
    setTimeout: (fn, ms) => { timers.push({ at: now + Math.max(0, ms), fn }); },
    document: { createElement: element, body: { appendChild() {} }, documentElement: { classList: { add() {}, remove() {} } }, addEventListener() {} },
    BoohaSFX: { load: async () => true, isRunning: () => true, buffer: () => clip, stop, play(name, o) { talking++; most = Math.max(most, talking); starts.push([name, now]); ended = o.onEnd; } }
  };
  w.window = w;
  vm.runInNewContext(read('js/ui/medal-voice.js'), w);
  const V = w.BoohaMedalVoice;
  const listen = () => cardOn.click({ target: { closest: s => (s === '.mv-play' ? {} : null) } });
  const run = async (ms, tap) => {
    for (const until = now + ms; now < until; now += 50) {
      const due = timers.filter(t => t.at <= now);
      timers = timers.filter(t => t.at > now);
      due.forEach(t => t.fn());
      for (let i = 0; i < 6; i++) await null;
      if (tap) tap();
    }
  };
  const REST = 20000;
  const check = label => {
    assert(most <= 1, `${label}: never two voices`);
    for (let i = 1; i < starts.length; i++) assert(starts[i][1] - ends[i - 1] >= REST, `${label}: a long rest before voice ${i + 1}`);
  };
  const fresh = () => { starts.length = ends.length = 0; };
  const medal = id => ({ id, on: true, en: id, how: '', howJp: '' });
  const A = medal('first_game'), B = medal('daily_check');

  assert.strictEqual(V.show(A, {}), true);
  await run(5000);
  assert.strictEqual(starts.length, 0, 'a medal never speaks by itself: Safari wants a tap');
  await run(200, listen);
  assert.strictEqual(starts.length, 1, 'Listen answers at once');
  await run(64000, listen);
  assert.strictEqual(starts.length, 3, 'mashing Listen for a minute gives three whole voices');
  starts.forEach(([, at], i) => { if (ends[i]) assert(ends[i] - at >= 1500, 'mashing never cuts the voice short'); });
  check('Listen');

  await run(25000);
  fresh();
  V.show(A, {}); await run(1000); listen(); await run(500);
  assert.strictEqual(starts.length, 1);
  assert(V.busy() && V.show(B, {}) === false, 'another medal waits for the voice');
  await run(2000);
  assert.strictEqual(V.show(B, {}), true, 'then it can be picked');
  await run(10000, listen);
  assert.strictEqual(starts.length, 1, 'but the rest is for every medal');
  await run(12000, listen);
  assert.strictEqual(starts[1][0], 'medal daily-check');
  check('two medals');

  await run(25000);
  fresh();
  await run(30000, () => { if (!V.isOpen()) V.show(A, {}); listen(); if (talking) V.close(); });
  check('close and reopen');
  assert(starts.length === 2, `closing the card does not skip the rest (${starts.length})`);

  // Loading the page again does not skip it, and a changed clock does not lock it.
  await run(25000);
  const kept = {};
  w.sessionStorage = { getItem: k => (k in kept ? kept[k] : null), setItem(k, v) { kept[k] = v; } };
  const load = () => { vm.runInNewContext(read('js/ui/medal-voice.js'), w); return w.BoohaMedalVoice; };
  let V2 = load(); fresh();
  V2.show(A, {}); await run(3000, listen);
  assert.strictEqual(starts.length, 1);
  V2 = load(); V2.show(A, {}); await run(5000, listen);
  assert.strictEqual(starts.length, 1, 'the rest goes on after a reload');
  await run(20000, listen);
  assert.strictEqual(starts.length, 2);
  await run(30000);
  now -= 86400000; fresh(); timers = [];
  V2 = load(); V2.show(A, {}); await run(2000, listen);
  assert.strictEqual(starts.length, 1, 'a clock set back does not keep medals quiet all day');

  // The medal drops in once. Its frame has one animation for its whole life.
  const css = read('theme/medal-voice.css');
  assert.doesNotMatch(css, /\.is-[a-z]+ \.mv-medal \{[^}]*animation/, 'a state on .mv-medal would play the drop again when it ends');
  assert.match(css, /\.is-resting \.mv-fill \{ animation: mv-rest/, 'the ring shows the rest');

  console.log(`PASS medals that talk: ${lines.length} sentences, no mashing`);
})().catch(err => { console.error(err); process.exit(1); });
