#!/usr/bin/env node
// Shared-iPad storage boundary audit. This is intentionally source-based: it
// checks storage locations and key names without reading any device values.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const blocksPage = fs.readFileSync(path.join(root, 'booha_blocks.html'), 'utf8');
const blocks = [blocksPage, ...Array.from(blocksPage.matchAll(/src="\.\/(js\/blocks-[^"]+\.js)"/g), m => fs.readFileSync(path.join(root, m[1]), 'utf8'))].join('\n');
const destruction = fs.readFileSync(path.join(root, 'js', 'destruction_1.js'), 'utf8');
const verify = fs.readFileSync(path.join(root, 'verify.sh'), 'utf8');

// Retired legacy keys may appear only inside a removeItem() call. Strip those
// calls before checking that nothing else reads or writes the keys.
const RETIRED = {
  'booha_blocks.html': ['booha_blocks_name'],
  'js/destruction_1.js': ['booha_destruction_round_records_v1', 'booha_destruction_roster_unlocks_v1'],
};
const withoutRemovals = (src) => src
  .replace(/localStorage\.removeItem\(\s*'[^']+'\s*\)/g, '')
  .replace(/\[\s*'booha_destruction_round_records_v1',\s*'booha_destruction_roster_unlocks_v1'\s*\]\.forEach\([\s\S]*?\}\);/, '');
const blocksRest = withoutRemovals(blocks);
const destructionRest = withoutRemovals(destruction);

assert.match(blocks, /const LB_KEY='booha_blocks_lb_v2';/,
  'Blocks may keep the shared local leaderboard, but not a shared saved name');
assert.doesNotMatch(blocksRest, /booha_blocks_name|getSavedName|saveName\s*\(/,
  'Blocks must not persist or prefill one student\'s name for the next student');
assert.match(blocks, /nameInput\.value='';/,
  'Blocks must clear the name field at the start of every submission');

assert.doesNotMatch(destructionRest, /booha_destruction_round_records_v1|booha_destruction_roster_unlocks_v1/,
  'Destruction progress must not use device-wide legacy storage keys');
assert.doesNotMatch(destruction, /localStorage[^\n]*(ROUND_RECORD|ROSTER_UNLOCK)/,
  'Destruction progress must not read device-wide localStorage');
const destructionSave = fs.readFileSync(path.join(root, 'js', 'destruction-save.js'), 'utf8');
assert.match(destructionSave, /save\.patch\('pageState', \{ \[PAGE\]: data \}\)/,
  'Destruction progress must be patched into identity-scoped page state');
assert.match(destructionSave, /save\.key && save\.key\(\)/,
  'Destruction progress needs a signed-in student');
assert.doesNotMatch(destructionSave, /(local|session)Storage/,
  'Destruction progress must never touch device-wide storage');

assert.match(destruction, /AUDIO_PREF_KEY/,
  'The shared mute preference remains an explicit device-wide preference');
assert.match(verify, /tests\/storage-scope-audit\.test\.cjs/,
  'verify.sh must run the shared-iPad storage boundary audit');

// Exactly the retired keys are removed in these two files: no more, no fewer,
// and never by clearing all storage.
const removedKeys = (src) => [...src.matchAll(/removeItem\(\s*'([^']+)'\s*\)/g)].map((m) => m[1])
  .concat([...src.matchAll(/\[\s*('booha_destruction_[^\]]+)\]\.forEach/g)]
    .flatMap((m) => [...m[1].matchAll(/'([^']+)'/g)].map((k) => k[1])));
assert.deepStrictEqual(removedKeys(blocks).sort(), RETIRED['booha_blocks.html'].slice().sort(),
  'Blocks must retire exactly booha_blocks_name');
assert.deepStrictEqual(removedKeys(destruction).sort(), RETIRED['js/destruction_1.js'].slice().sort(),
  'Destruction must retire exactly its two legacy progress keys');
for (const [name, src] of [['booha_blocks.html', blocks], ['js/destruction_1.js', destruction]]) {
  assert.doesNotMatch(src, /localStorage\.clear\s*\(/, `${name} must never clear all localStorage`);
}
assert.match(destruction, /forEach\(\(key\) => \{\s*try \{ window\.localStorage && window\.localStorage\.removeItem\(key\); \} catch/,
  'Destruction retirement must only call removeItem on the listed keys');

// Week Sealed (retired Nov 2026): the device-wide seen flag is removed and
// never read; seen state lives in each student's save.
const profileGame = fs.readFileSync(path.join(root, 'js', 'ui', 'profile-game.js'), 'utf8');
assert.match(profileGame, /try \{ localStorage\.removeItem\('booha_week_sealed_seen'\); \} catch/,
  'profile-game.js must retire booha_week_sealed_seen on load');
assert.doesNotMatch(withoutRemovals(profileGame), /booha_week_sealed_seen/,
  'booha_week_sealed_seen must not be read, written or migrated');
assert.deepStrictEqual(removedKeys(profileGame), ['booha_week_sealed_seen'],
  'profile-game.js must retire exactly booha_week_sealed_seen');
assert.match(profileGame, /if \(s\.sealedSeen === s\.keys\.week\) return;/,
  'Week Sealed seen state comes from the student save');

console.log('storage scope audit passed');
