#!/usr/bin/env node
'use strict';
/* Coming back to the Maze: at the right door, and never a flash of a half-loaded page. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const maze = read('maze.html'), karasuki = read('js/karasuki.js');
const cut = (from, to) => { const i = maze.indexOf(from); assert.ok(i >= 0, from); return maze.slice(i, maze.indexOf(to, i) + to.length); };

// Karasuki sends the student back to the tree that is on the painting.
const box = {}; vm.createContext(box);
vm.runInContext(`${cut('const KR_TREE = ', '};')}\nconst KR_TREE_IX=KR_TREE.ix,KR_TREE_IY=KR_TREE.iy;let mazeEntrances=null;\n${cut('function standAt(ix,iy){', '\n}\n')}\nthis.tree=KR_TREE;this.standAt=standAt;`, box);
const exit = karasuki.slice(karasuki.indexOf('const MAZE_EXIT'), karasuki.indexOf('};', karasuki.indexOf('const MAZE_EXIT')));
const saved = ['treeIX', 'treeIY'].map(k => Number(new RegExp(`${k}\\s*: (\\d+)`).exec(exit)[1]));
assert.deepStrictEqual(saved, [box.tree.ix, box.tree.iy], 'js/karasuki.js and maze.html name the same tree');
const stand = { ix: box.tree.standIX, iy: box.tree.standIY };
assert.deepStrictEqual({ ...box.standAt(...saved) }, stand);
assert.deepStrictEqual({ ...box.standAt(535, 300) }, stand, 'a page opened before the update still works');
assert.strictEqual(box.standAt(1, 1), null);

// Black from the first paint, until everything on screen has loaded.
assert.ok(maze.indexOf("classList.add('maze-return')") < maze.indexOf('theme/maze.css'), 'black before anything is drawn');
assert.match(read('theme/maze.css'), /html\.maze-return #fade\{ opacity:1; transition:none; \}/);
const wait = cut('function whenMazeReady(){', '\n}\n');
['mazeImg', 'litMazeImg', 'karasukiImg', 'lanternImgs.week', 'getActiveMazeGhostImage()', 'BOOHA_READY', 'artReady'].forEach(x => assert.ok(wait.includes(x), `waits for ${x}`));
assert.match(wait, /performance\.now\(\)>until/, 'never stays black for good');
assert.match(cut('function restoreMazeFromCheckpoint(){', '\n}\n'), /whenMazeReady\(\)\.then\(\(\)=>\{[\s\S]*fade\.classList\.remove\('on'\);[\s\S]*setTimeout\(\(\)=>\{mazeCovered=false;[\s\S]*if\(reopenPopup\)/, 'the week card opens after the fade');
assert.match(maze, /mazeLabels\.addEventListener\('click',[\s\S]*?\|\|mazeCovered\|\|ghostLocked/, 'labels remain locked during the return fade');
assert.match(maze, /backBtn\.addEventListener\('click',\(\)=>\{\s*if\(mazeCovered\|\|ghostLocked\)return;/, 'Back remains locked during the return fade');
console.log('maze-return: ok');
