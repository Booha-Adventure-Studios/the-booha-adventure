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

// Every direct return should traverse history instead of opening a new page.
const menu = read('js/menu-core.js'), gameCore = read('js/game-core.js');
const section = (src, start, end) => {
  const from = src.indexOf(start);
  assert.ok(from >= 0);
  const to = src.indexOf(end, from);
  assert.ok(to > from);
  return src.slice(from, to);
};
const base = 'https://example.test/the-booha-adventure';
const week = 'pb_dec_w4';
const board = base + '/curriculum/pb/games-index.html?week=' + week;
const mazeUrl = base + '/maze.html';
function navigation(referrer, href) {
  let back = 0, assigned = null;
  const location = { origin: new URL(href).origin, href, assign(url) { assigned = url; } };
  const context = {
    URL, window: { location }, document: { referrer }, history: { length: 3, back() { back++; } },
    sessionStorage: { setItem() {}, getItem() { return null; } }, setTimeout: fn => fn(),
  };
  vm.createContext(context);
  return { context, back: () => back, assigned: () => assigned, location };
}
const gameReturn = section(gameCore, 'function returnToMenu() {', '/* ═');
for (const [from, back] of [[board, true], [board.replace(week, 'pb_dec_w3'), false], ['https://other.test/', false]]) {
  const ns = navigation(from, base + '/game.html?week=' + week);
  Object.assign(ns.context, { reg: { navTarget: '/the-booha-adventure/curriculum/pb/games-index.html' }, weekParam: week });
  vm.runInContext(gameReturn + '\nreturnToMenu()', ns.context);
  assert.equal(ns.back(), back ? 1 : 0);
  assert.equal(ns.assigned(), back ? null : board);
}
const menuReturn = section(menu, "  back.addEventListener('click', function () {", '  if (extraToggle)');
for (const [from, back] of [[mazeUrl, true], [base + '/index.html', false]]) {
  const ns = navigation(from, board);
  Object.assign(ns.context, { BASE: '/the-booha-adventure', week, locked: false, cue() {}, swipe: null, reducedMotion: true, back: { addEventListener(_, fn) { fn(); } } });
  vm.runInContext(menuReturn, ns.context);
  assert.equal(ns.back(), back ? 1 : 0);
  assert.equal(ns.location.href, back ? board : '/the-booha-adventure/maze.html?week=' + week);
}
const karaReturn = section(karasuki, '  function exitToMaze() {', '\n  /* ═');
for (const [from, back] of [[mazeUrl, true], [base + '/muenba.html', false]]) {
  const ns = navigation(from, base + '/karasuki.html?from=maze');
  Object.assign(ns.context, { state: {}, music: { pause() {} }, MAZE_EXIT: { mazeUrl: 'maze.html', treeIX: 500, treeIY: 310 }, FADE_MS: 600 });
  ns.context.document.getElementById = () => ({ style: {} });
  vm.runInContext(karaReturn + '\nexitToMaze()', ns.context);
  assert.equal(ns.back(), back ? 1 : 0);
  assert.equal(ns.location.href, back ? base + '/karasuki.html?from=maze' : 'maze.html');
}
assert.match(maze, /if\(sessionStorage\.getItem\('booha_return_to_checkpoint'\)==='1'\)\{[\s\S]*?restoreMazeFromCheckpoint\(\);return;/, 'cached returns restore and clear the saved checkpoint');
assert.match(maze, /musicResumeBtn\.addEventListener\('click',startMazeMusic\)/, 'a fresh blocked page offers a retry');
console.log('maze-return: ok');
