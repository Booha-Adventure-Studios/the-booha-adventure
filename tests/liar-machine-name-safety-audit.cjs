#!/usr/bin/env node
'use strict';

// Every place the Liar Machine puts a player name into HTML escapes it
// (the device holder's first name comes from storage; stored records too).
// Dec 2026: the script moved to js/liar-machine.js; the hand-off is showPass.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(ROOT, 'js', 'liar-machine.js'), 'utf8');
const fn = (name) => {
  const i = source.indexOf(`function ${name}(`);
  assert(i >= 0, `missing ${name}`);
  return source.slice(i, source.indexOf('\n}\n', i) + 2);
};

const helperMatch = source.match(/function escapeHTML\(value\) \{[\s\S]*?\n\}/);
assert.ok(helperMatch, 'Liar Machine must define the shared escapeHTML helper');
const escapeHTML = new Function(`${helperMatch[0]}\nreturn escapeHTML;`)();
assert.strictEqual(
  escapeHTML(`<img src=x onerror="alert('xss')"> & Booha`),
  '&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt; &amp; Booha',
  'hostile names must become inert HTML text'
);

const pass = fn('showPass');
assert.match(pass, /const nameHTML = escapeHTML\(p1\.name\)/, 'hand-off escapes the name');
// innerHTML statements must not use the raw name (textContent is safe).
const innerStatements = (src) => src.split(/;\s*\n/).filter(st => /innerHTML/.test(st));
innerStatements(pass).forEach(st => assert.doesNotMatch(st, /\$\{p1\.name\}/, 'hand-off innerHTML never uses the raw name'));

const result = fn('showResult');
assert.match(result, /const p1DisplayName = escapeHTML\(p1\.name\)/, 'result escapes P1');
assert.match(result, /const p2DisplayName = escapeHTML\(p2\.name\)/, 'result escapes P2');
assert.doesNotMatch(result, /innerHTML[^;]*\$\{p[12]\.name\}/, 'result innerHTML never uses raw names');
assert.match(result, /title\.textContent = `\$\{p1\.name\} WINS!`/, 'the title uses textContent');

const hud = fn('renderTurnHud');
assert.match(hud, /escapeHTML\(name\)/, 'turn pill escapes the name');

const records = fn('renderRecords');
assert.match(records, /const p1NameHTML = escapeHTML\(p1Name\)/, 'record summary escapes the current name');
assert.match(records, /const p1RunNameHTML = escapeHTML\(p1RunName\)/, 'history escapes stored P1 names');
assert.match(records, /const p2RunNameHTML = escapeHTML\(p2RunName\)/, 'history escapes stored P2 names');
assert.doesNotMatch(records, /\$\{p1RunName\}|\$\{p2RunName\}|\$\{p1Name\}/, 'history never interpolates raw names');

console.log('Liar Machine name-safety audit passed: turn pill, hand-off, results and stored history escape HTML.');
