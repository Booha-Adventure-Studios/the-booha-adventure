#!/usr/bin/env node
'use strict';

// Wanderer stories, spots and furigana live in js/karasuki-wanderer-text.js.
// Saves hold Wanderers by index and by an id made from the name, so the order
// and names below must never change. New Wanderers go at the end.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const sandbox = { window: {} };
vm.createContext(sandbox);
['js/karasuki-data.js', 'js/karasuki-wanderer-text.js', 'js/karasuki-wanderer-data.js']
  .forEach(file => vm.runInContext(read(file), sandbox));

const { defs, furigana } = sandbox.window.KARASUKI_WANDERER_TEXT;
const comments = sandbox.window.KARASUKI_WANDERER_DATA;
const NAMES = [
  'Ichi', 'Mister Happy', 'Tom Katsu', 'Uhibon', 'Jacki', 'Jamariko',
  'San', 'Gorogui', 'Sumiyo Horaguchi', 'Amekuro', 'Snakuma', 'Robert',
  'Jeffrey', 'Johnny', 'Nulvane', 'Ni', 'Columbus', 'October Moriyama',
  'Takachika Green', 'Pugoo', 'Ena Yamakage', 'Jubei Tsukigase', 'Denoying', 'Poopika',
  'Whistler', 'Woozlebock', 'Tanoshiika', 'Mikachan', 'Kara Ageha', 'Jinguru Kan',
  'Oboteruyo', 'Mimasayuki', 'Mouhitome', 'Yūkan', 'Chillicothe', 'Shoganai',
];

assert.deepStrictEqual(Array.from(defs, d => d.name).slice(0, NAMES.length), NAMES, 'saved Wanderer order must not change');
const ids = new Set();
defs.forEach((def, i) => {
  assert.strictEqual(def.index, i, `${def.name}: index must match its place in the list`);
  assert.ok(sandbox.window.KARASUKI_DATA.rooms[def.roomId], `${def.name}: unknown room ${def.roomId}`);
  assert.ok(def.desc && def.descJP && def.nameJP, `${def.name}: needs its story in English and Japanese`);
  assert.ok(furigana[def.name] && Object.keys(furigana[def.name]).length, `${def.name}: needs furigana`);
  assert.ok(comments[def.name] && comments[def.name].id, `${def.name}: needs a collection id`);
  ids.add(comments[def.name].id);
});
assert.strictEqual(ids.size, defs.length, 'collection ids must be unique');

const page = read('karasuki.html');
const at = file => page.indexOf(`<script src="js/${file}"></script>`);
assert.ok(at('karasuki-wanderer-text.js') > 0 && at('karasuki-wanderer-text.js') < at('karasuki.js'), 'the text must load before js/karasuki.js');
assert.ok(!/const WANDERER_DEFS = \[/.test(read('js/karasuki.js')), 'the text must not go back into js/karasuki.js');

console.log(`Karasuki Wanderer text passed: ${defs.length} Wanderers, order, ids, stories and furigana.`);
