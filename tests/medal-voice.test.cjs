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

for (const [page, user] of [['utsuroba-profile.html', null], ['profile.html', 'js/ui/profile-game.js'], ['arcade-profile.html', 'js/ui/arcade-counter.js'], ['millersburg-profile.html', 'js/ui/millersburg-notebook.js']]) {
  const html = read(page);
  const at = file => { const i = html.indexOf(`src="./${file}"`); assert(i > 0, `${page} loads ${file}`); return i; };
  assert(at('js/core/media-config.js') < at('js/ui/medal-voice.js') && (!user || at('js/ui/medal-voice.js') < at(user)), `${page}: load order`);
  at('js/booha-sfx.js');
  assert(html.includes('theme/medal-voice.css'), `${page} styles the card`);
  assert(read(user || page).includes('BoohaMedalVoice.show('), `${user || page} lets medals talk`);
}
['js/ui/arcade-counter.js', 'js/ui/millersburg-notebook.js'].forEach(f => assert(read(f).includes('BoohaMedalVoice.busy()) return;'), `${f}: no medal jingles over a voice`));
['js/ui/medal-voice.js', 'theme/medal-voice.css'].forEach(f => assert(read('sw.js').includes(`/${f}\``), `${f} works offline`));

// ── No mashing: run the player on a pretend clock and tap it like a drum. ──
(async () => {
  let now = 1000, timers = [], talking = 0, most = 0, ended = null;
  const starts = [], ends = [];
  const cardOn = {};
  const element = () => ({
    classes: new Set(), hidden: false, innerHTML: '', setAttribute() {}, contains: () => true,
    set className(v) { this.classes = new Set(v.split(' ')); },
    get classList() { const c = this.classes; return { add: x => c.add(x), remove: x => c.delete(x), toggle: (x, f) => (f ? c.add(x) : c.delete(x)) }; },
    addEventListener(type, fn) { cardOn[type] = fn; }
  });
  const clip = { sampleRate: RATE, duration: 3, getChannelData: () => sound };   // speech stops near 1.6 s
  const stop = () => { if (talking) { talking--; ends.push(now); } };
  const w = {
    console, URL, performance: { now: () => now }, addEventListener() {}, BOOHA_MEDIA: { audioRoot: 'https://x.dev/a' },
    setTimeout: (fn, ms) => { timers.push({ at: now + Math.max(0, ms), fn }); },
    document: { createElement: element, body: { appendChild() {} }, addEventListener() {} },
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
  const check = label => {
    assert.strictEqual(most, 1, `${label}: never two voices`);
    for (let i = 1; i < starts.length; i++) assert(starts[i][1] - ends[i - 1] >= 1500, `${label}: a rest before voice ${i + 1}`);
  };
  const medal = id => ({ id, on: true, en: id, how: '', howJp: '' });
  const A = medal('first_game'), B = medal('daily_check');

  assert.strictEqual(V.show(A, {}), true);
  await run(20000, listen);
  assert(starts.length >= 4 && starts.length <= 7, `mashing Listen for 20 s gives a few whole voices (${starts.length})`);
  starts.forEach(([, at], i) => { if (ends[i]) assert(ends[i] - at >= 1500, 'mashing never cuts the voice short'); });
  check('Listen');

  await run(6000);
  starts.length = ends.length = 0;
  V.show(A, {});
  await run(1000);
  assert.strictEqual(starts.length, 1);
  assert(V.busy() && V.show(B, {}) === false, 'another medal waits for the voice');
  await run(1500);
  assert.strictEqual(V.show(B, {}), true, 'then it can be picked');
  await run(4000);
  assert.strictEqual(starts[1][0], 'medal daily-check');
  check('two medals');

  starts.length = ends.length = 0;
  let n = 0;
  await run(20000, () => { V.show(n++ % 2 ? A : B, {}); });
  check('every medal at once');
  assert(starts.length >= 3, 'and hammering does not block the voice');

  await run(6000);
  starts.length = ends.length = 0;
  await run(12000, () => { if (V.show(A, {})) return; if (talking) V.close(); });
  check('close and reopen');
  assert(starts.length <= 7, 'closing the card does not skip the rest');

  console.log(`PASS medals that talk: ${lines.length} sentences, no mashing`);
})().catch(err => { console.error(err); process.exit(1); });
