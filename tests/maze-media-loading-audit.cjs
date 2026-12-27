#!/usr/bin/env node
'use strict';

// Pass 23C: Maze media requests are deferred until interaction. Since Dec 2026
// the Maze and Karasuki intros are still-image intros (js/core/intro-player.js),
// so the only deferred media element left is the Maze music.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const maze = fs.readFileSync(path.join(root, 'maze.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

assert(!/<video\b/i.test(maze), 'the Maze has no intro videos');
[
  ['bgMusic', 'assets/audio/sneaky.mp3'],
].forEach(([id, src]) => {
  assert(maze.includes(`id="${id}" data-src="${src}"`), `${id} must use a deferred media source`);
  assert(!maze.includes(`id="${id}" src="${src}"`), `${id} must not request media at parse time`);
});

assert(maze.includes('function loadMediaSource(media)'), 'Maze must define a deferred media loader');
assert(maze.includes('media.load();'), 'deferred media loader must initialize the media element after assigning its source');
assert(maze.includes('function playBgMusic(){'), 'BGM playback must use a centralized deferred wrapper');
assert(!/<source\b/i.test(maze), 'Maze media must not include eager source children');
assert(!/id="bgMusic"[^>]*preload="auto"/.test(maze), 'Maze media must not use eager preload');

// Maze arrival (Nov 2026, js/core/maze-arrival.js): the flyover loads inside
// startFlyover(), which only the arrival tap calls; never earlier.
{
  const start = maze.indexOf('function startFlyover(){');
  const fly = maze.slice(start, maze.indexOf('\n}\n', start));
  assert(start > 0 && /launchMaze\(\);/.test(fly), 'the Maze opening starts from its user action');
  const launch = maze.slice(maze.indexOf('function launchMaze(){'), maze.indexOf('\n}\n', maze.indexOf('function launchMaze(){')));
  assert.strictEqual((maze.match(/new Audio\(/g) || []).length, 1, 'one spoken cue');
  assert(/new Audio\(OPENING_CUE\)/.test(launch), 'the opening cue is only requested when the opening plays');
  const tap = maze.slice(maze.indexOf("continueBtn.addEventListener('click'"), maze.indexOf('\n});', maze.indexOf("continueBtn.addEventListener('click'")));
  assert(/startFlyover\(\);/.test(tap), 'the arrival tap starts the flyover');
  assert.strictEqual((maze.match(/startFlyover\(\);/g) || []).length, 1, 'only the arrival tap starts the flyover');
}
{
  const kr = maze.slice(maze.indexOf('function playKarasukiVideoAndGo(){'), maze.indexOf('\n}\n', maze.indexOf('function playKarasukiVideoAndGo(){')));
  assert(/introPlayer\.play\('karasuki'\)/.test(kr), 'the Karasuki intro plays from its confirmation action');
}
assert(maze.includes('loadMediaSource(bgMusic);\n  return bgMusic.play();'), 'BGM must load immediately before playback');
assert(/pages:\s*'booha-pages-2026-\d+'/.test(sw), 'service-worker page cache must declare a year-scoped numeric version');
assert(/assets:\s*'booha-assets-2026-\d+'/.test(sw), 'service-worker asset cache must include the current canonical target asset bump');

console.log('Maze 23C media-loading audit passed: intros play from taps; BGM is deferred until needed.');
