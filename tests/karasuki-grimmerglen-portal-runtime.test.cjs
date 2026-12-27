#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const source = fs.readFileSync(path.join(__dirname, '..', 'js', 'karasuki.js'), 'utf8');

function extractFunction(text, name) {
  const start = text.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `could not find ${name}`);
  const open = text.indexOf('{', start);
  let depth = 0;
  let quote = null;
  let escaped = false;
  for (let i = open; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === '{') depth += 1;
    if (ch === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  throw new Error(`could not close ${name}`);
}

let now = 1000, unlocked = true, opened = [], entered = 0;
const runtime = new Function('deps', `
  const { performance, state, openDoor, grimmerglenUnlocked, enterGrimmerglen } = deps;
  const GRIMMERGLEN_PORTAL = { roomId: 'room_14', x: 799, y: 199, r: 44 };
  const POPUP_COOLDOWN_MS = 900;
  let grimmerglenCooldownUntil = 0;
  ${extractFunction(source, 'openGrimmerglenPopup')}
  ${extractFunction(source, 'clickCheckGrimmerglenPortal')}
  return { click: clickCheckGrimmerglenPortal };
`)({
  performance: { now: () => now }, state: { roomId: 'room_14' }, grimmerglenUnlocked: () => unlocked, enterGrimmerglen: () => { entered += 1; },
  openDoor: (id, isOpen, onYes, onClose) => opened.push({ id, isOpen, onYes, onClose }),
});
assert.strictEqual(runtime.click(100, 100), false, 'a tap beside the door is not for the door');
assert.strictEqual(runtime.click(799, 199), true, 'a tap on it is');
assert.ok(opened.length === 1 && opened[0].id === 'grimmerglen' && opened[0].isOpen === true, 'the door opens with the weekly rule');
opened[0].onClose();
assert.strictEqual(runtime.click(799, 199), false, 'just closed: the same tap does not open it again');
now = 2000; unlocked = false;
assert.strictEqual(runtime.click(799, 199), true, 'after a moment it does');
assert.strictEqual(opened[1].isOpen, false, 'and the rule is read again');
opened[0].onYes(); assert.strictEqual(entered, 1, 'Yes goes in');

console.log('Karasuki Grimmerglen portal runtime test passed.');
