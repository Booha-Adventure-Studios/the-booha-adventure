#!/usr/bin/env node
'use strict';

// Seasonal room art tooling (Dec 2026). tools/seasonal-art.py builds seasonal
// Karasuki rooms from image-generation output using authored light masks.
// This guards the parts that live in the repository: image-generation
// downloads stay out of Git, the tool writes only to the ignored review
// folder, and the masks stay complete, greyscale and small.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

const ignoreLines = read('.gitignore').split(/\r?\n/).map(line => line.trim());
assert(ignoreLines.includes('generated_images/'), '.gitignore must ignore the whole generated_images/ folder');
assert(ignoreLines.includes('/Booha outputs/'), '.gitignore must keep Booha outputs/ ignored');

const tool = read('tools/seasonal-art.py');
assert(/OUT = os\.path\.join\(ROOT, 'Booha outputs', 'seasonal'\)/.test(tool), 'tool output must go to Booha outputs/seasonal');
assert(/WEBP = dict\(quality=75, method=6\)/.test(tool), 'seasonal rooms encode as lossy WebP q75');
assert(/MIN_MARGIN|MAX_TILE_DRIFT/.test(tool) && /STOPPED/.test(tool), 'matcher must stop on ambiguous or drifting images');
assert(/MAZE_LINE_MATCH = 0\.98/.test(tool) && /MAZE_REGION = \(340, 360, 1270, 720\)/.test(tool),
  'hub mode keeps the Maze line check and its authored maze area');
assert(/HUB_BRIGHTNESS_CAP = \{'background-1': 1\.15\}/.test(tool), 'hub background brightness stays near its default');
assert(/'lights': \('background-1', 'hw-background-1'\)/.test(tool), 'the lights look reuses the snow Maze');
for (const call of tool.match(/save_webp\([^)]*\)/g) || []) {
  assert(!/DEFAULTS|SNOW_SOURCE|assets/.test(call), `tool must not write into assets/: ${call}`);
}

const maskDir = path.join(root, 'tools', 'seasonal-masks');
const expected = [];
for (let n = 1; n <= 15; n++) {
  const room = String(n).padStart(2, '0');
  expected.push(`room_${room}-crossroads.png`, `room_${room}-glow.png`);
}
const actual = fs.readdirSync(maskDir).filter(name => !name.startsWith('.')).sort();
assert.deepStrictEqual(actual, expected.slice().sort(), 'every Karasuki room needs one crossroads and one glow mask, and nothing else');

let total = 0;
for (const name of expected) {
  const buf = fs.readFileSync(path.join(maskDir, name));
  total += buf.length;
  assert.strictEqual(buf.toString('latin1', 1, 4), 'PNG', `${name} must be a PNG`);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const bitDepth = buf[24];
  const colourType = buf[25];
  assert.deepStrictEqual([width, height], [768, 512], `${name} must be 768x512 (got ${width}x${height})`);
  assert.strictEqual(colourType, 0, `${name} must be greyscale`);
  assert.strictEqual(bitDepth, 8, `${name} must be 8-bit`);
}
assert(total <= 1024 * 1024, `seasonal masks must stay under 1 MiB in total (got ${total} bytes)`);

console.log(`Seasonal art tooling passed: ${expected.length} masks, ${total} bytes; generated_images/ ignored; output stays in Booha outputs/.`);
