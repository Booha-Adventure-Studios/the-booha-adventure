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
['js/ui/medal-voice.js', 'theme/medal-voice.css'].forEach(f => assert(read('sw.js').includes(`/${f}\``), `${f} works offline`));

console.log(`PASS medals that talk: ${lines.length} sentences`);
