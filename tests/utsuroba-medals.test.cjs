#!/usr/bin/env node
// Utsuroba's five reading medals: read from what the world really saves, never
// lost at the Sunday reset, and reachable on the easiest level except Deep.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

function medals(utsuroba) {
  const win = { console, BoohaAdventure: { save: { load: () => ({ utsuroba }) } } };
  win.window = win;
  vm.createContext(win);
  vm.runInContext(read('js/core/trophy-case.js'), win);
  const items = win.BoohaTrophies.evaluate('br').groups.find(g => g.id === 'utsuroba').items;
  return Object.fromEntries(Array.from(items).map(m => [m.id.split(':')[1], m]));
}
const tiers = m => ['memory', 'stories', 'deep', 'words'].map(id => m[id].tier);

for (const empty of [undefined, {}, { readingEchoes: null, wordCabinet: null, flags: null }]) {
  const m = medals(empty);
  assert.strictEqual(Object.keys(m).length, 5);
  assert(Object.values(m).every(x => !x.on), 'nothing is won before reading');
}

const ids = JSON.parse(JSON.stringify((() => { const w = {}; w.window = w; vm.createContext(w); vm.runInContext(read('js/utsuroba-data.js'), w); return w.UTSUROBA_DATA.drifters.map(d => d.episodeId).filter(Boolean); })()));
assert.strictEqual(ids.length, 6, 'the top tiers match the six stories there are');
const echoes = (n, level) => Object.fromEntries(ids.slice(0, n).map(id => [id, { tiers: { [level]: {} } }]));
const words = n => ({ entries: Array.from({ length: n }, (_, i) => ({ key: `w${i}` })) });

assert.deepStrictEqual(tiers(medals({ memoriesRestoredTotal: 1, readingEchoes: echoes(1, 'start'), wordCabinet: words(8) })), [1, 0, 0, 1]);
const easy = medals({ memoriesRestoredTotal: 60, readingEchoes: echoes(6, 'start'), wordCabinet: words(48), flags: { convergenceSeen: true } });
assert(easy.memory.maxed && easy.stories.maxed && easy.words.maxed && easy.echoes.on, 'four medals can be finished on the easiest level');
assert.strictEqual(easy.deep.on, false, 'Deep Reader needs Deep');
assert(medals({ readingEchoes: echoes(6, 'deep') }).deep.maxed);
assert.strictEqual(medals({ readingEchoes: echoes(4, 'start') }).memory.n, 4, 'older saves without a total keep their stories');
const kept = /cabinet\.entries = words\.slice\(0, (\d+)\)/.exec(read('js/utsuroba.js'));
assert(kept && Number(kept[1]) >= 48, 'the cabinet can hold the top tier');

console.log("PASS Utsuroba's reading medals");
