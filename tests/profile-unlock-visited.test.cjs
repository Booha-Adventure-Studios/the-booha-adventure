#!/usr/bin/env node
// A world's profile page stays open once the student has been inside that
// world. Before the first visit it stays locked, so it spoils nothing.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'js/ui/world-portals.js'), 'utf8');

function link(id) {
  const attrs = { href: `${id}.html` };
  const classes = new Set();
  return {
    id, dataset: {}, hidden: false, querySelector: () => null, addEventListener() {},
    getAttribute: k => (k in attrs ? attrs[k] : null), setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: k => { delete attrs[k]; },
    classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) },
    open: () => 'href' in attrs && !classes.has('is-locked')
  };
}
function menu(save) {
  const links = {}, listeners = {};
  const win = {
    BOOHA_READY: true,
    BoohaSaveFile: { load: () => save },
    BoohaUnlockSystem: { isWeeklyWorldGateOpen: () => false },
    document: { getElementById: id => (/^pnet-/.test(id) ? (links[id] = links[id] || link(id)) : null), addEventListener: (n, f) => { (listeners[n] = listeners[n] || []).push(f); }, querySelectorAll: () => [] },
    console, setTimeout, performance
  };
  win.window = win;
  vm.createContext(win);
  vm.runInContext(source, win);
  return { win, open: id => { win.BoohaPortals.setLocked(win.document.getElementById(id), true); return links[id].open(); } };
}

const worlds = ['utsuroba', 'muenba', 'grimmerglen'];
worlds.forEach(world => {
  const id = `pnet-${world}`;
  assert.strictEqual(menu({}).open(id), false, `${world}: a new student sees a locked door`);
  assert.strictEqual(menu({ [world]: { roomVisitsTotal: 0, visitedRooms: {}, readingDifficulty: 'deep' } }).open(id), false, `${world}: an empty record is not a visit`);
  assert.strictEqual(menu({ [world]: { roomVisitsTotal: 3 } }).open(id), true, `${world}: records stay open after the Sunday reset`);
  assert.strictEqual(menu({ [world]: { visitedRooms: { room_1: 1 } } }).open(id), true, `${world}: older saves count too`);
  worlds.filter(other => other !== world).forEach(other => {
    assert.strictEqual(menu({ [other]: { roomVisitsTotal: 3 } }).open(id), false, `${world}: visiting ${other} does not open it`);
  });
});
assert.strictEqual(menu({ grimmerglen: { gardenVisitsTotal: 1 } }).open('pnet-grimmerglen'), true, 'a garden visit is a visit');

console.log('PASS profile pages stay open for visited worlds');
