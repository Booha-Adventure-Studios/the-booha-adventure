#!/usr/bin/env node
'use strict';

// Wanderer art loads from a relative path, like every other asset. On the
// live site it resolves to the same address as before, so caches stay warm;
// local testing loads local art; the service worker caches it same-origin.

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js', 'karasuki.js'), 'utf8');

// 1. One relative base, used for every Wanderer image.
assert(source.includes("const WANDERER_IMG_BASE = 'assets/img/wanderers/';"), 'Wanderer art must load from the relative assets path');
assert(source.includes('return wandererImageCache.get(filename, { src: WANDERER_IMG_BASE + filename, ...options });'), 'first poses, popup poses and map poses must share one base');
assert(!/endsWith\('-map-alt\.webp'\)/.test(source), 'map poses no longer need their own path');
assert(source.includes('return filename ? `${WANDERER_IMG_BASE}${filename}` : \'\';'), 'the celebration portrait fallback uses the same base');

// 2. No student-facing file loads anything from the app's own absolute address.
const ORIGIN = /booha-adventure-studios\.github\.io\/the-booha-adventure\//;
const skip = new Set(['node_modules', '.git', 'tests', 'tools', '_drafts', 'Booha outputs', 'generated_images']);
const offenders = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(js|html|css)$/.test(entry.name) && ORIGIN.test(fs.readFileSync(full, 'utf8'))) {
      offenders.push(path.relative(root, full));
    }
  }
})(root);
assert.deepStrictEqual(offenders, [], 'student-facing files must use relative paths, not the absolute github.io address');

console.log('Karasuki Wanderer image path test passed: every Wanderer image loads from the relative assets path.');
