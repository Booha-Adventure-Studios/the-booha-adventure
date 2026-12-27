#!/usr/bin/env node
'use strict';

// Pass 23C: Maze media requests are deferred until interaction. Since Dec 2026
// the Maze and Karasuki intros are still-image intros (js/core/intro-player.js),
// and the Maze music is made in code (js/maze-music.js), so the page asks for
// no music file at all.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const maze = fs.readFileSync(path.join(root, 'maze.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

assert(!/<video\b/i.test(maze), 'the Maze has no intro videos');
assert(!/<audio\b|sneaky\.mp3/i.test(maze), 'the Maze loads no music file');
assert(maze.indexOf('js/booha-sfx.js"') < maze.indexOf('js/maze-music.js"'), 'the music uses the shared audio context');
assert(!/<source\b/i.test(maze), 'Maze media must not include eager source children');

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
assert(/pages:\s*'booha-pages-2026-\d+'/.test(sw), 'service-worker page cache must declare a year-scoped numeric version');
assert(/assets:\s*'booha-assets-2026-\d+'/.test(sw), 'service-worker asset cache must include the current canonical target asset bump');

console.log('Maze 23C media-loading audit passed: intros play from taps; the music is made in code.');
