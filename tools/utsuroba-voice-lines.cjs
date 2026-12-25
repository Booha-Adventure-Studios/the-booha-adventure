#!/usr/bin/env node
/*
 * utsuroba-voice-lines.cjs: builds js/utsuroba-voice-lines.js, the small table
 * that says which recording belongs to which Drifter line.
 *
 * Run it again whenever lines are recorded or renamed:
 *   node tools/utsuroba-voice-lines.cjs /path/to/utsuroba-*-audio.json
 * Give it every manifest each time (dialogue, clues, personal lines).
 *
 * The recording manifests stay outside the repo. Only the Drifter, the line
 * and the file name are copied from them.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { lineKey } = require('../js/utsuroba-voice.js');

const inputs = process.argv.slice(2);
if (!inputs.length) {
  console.error('usage: node tools/utsuroba-voice-lines.cjs <manifest.json> [more.json ...]');
  process.exit(1);
}

const onlyFallback = line => !!line.sources && line.sources.every(source => source.startsWith('fallback:'));
// Two recordings can differ only in punctuation. The line players see wins.
const lines = inputs.flatMap(input => JSON.parse(fs.readFileSync(input, 'utf8')).lines)
  .sort((a, b) => Number(onlyFallback(a)) - Number(onlyFallback(b)));

const table = {};
for (const line of lines) {
  if (!/^utsuroba\/[a-z]+\/[a-z0-9-]{11,}\.mp3$/.test(line.audio)) {
    throw new Error(`Unexpected audio path: ${line.audio}`);
  }
  const drifter = table[line.drifterId] || (table[line.drifterId] = {});
  const key = lineKey(line.text);
  if (!drifter[key]) drifter[key] = line.audio.replace(/^utsuroba\//, '');
}

const out = `/* Built by tools/utsuroba-voice-lines.cjs. Do not edit by hand.
   Drifter id -> line (as js/utsuroba-voice.js lineKey writes it) -> recording,
   inside the utsuroba/ audio folder. */
(function (root) {
  'use strict';
  const LINES = ${JSON.stringify(table, null, 2).replace(/\n/g, '\n  ')};
  if (typeof module === 'object' && module.exports) module.exports = LINES;
  else root.UTSUROBA_VOICE_LINES = LINES;
})(typeof window !== 'undefined' ? window : globalThis);
`;
fs.writeFileSync(path.join(__dirname, '..', 'js', 'utsuroba-voice-lines.js'), out);
console.log(Object.entries(table).map(([id, t]) => `${id} ${Object.keys(t).length}`).join(', '));
