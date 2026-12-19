#!/usr/bin/env node
'use strict';

// Room walks get the Wanderer sprites ready before the fade lifts: the walk
// picks the next room's layout as it starts and asks for the sprites that
// layout shows; after the background, the fade waits a short, capped time
// for those sprites, so a late one cannot pop in on an open screen.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js', 'karasuki.js'), 'utf8');
const posesSource = fs.readFileSync(path.join(root, 'js', 'karasuki-wanderer-poses.js'), 'utf8');
const sandbox = { window: {} };
vm.runInNewContext(posesSource, sandbox);
const poses = sandbox.window.KarasukiWandererPoses;
assert(poses, 'the pose file must publish its helpers');

class FakeImage {
  constructor({ complete = false, naturalWidth = 0 } = {}) {
    this.complete = complete; this.naturalWidth = naturalWidth; this.listeners = {}; this.decodes = 0;
  }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  decode() { this.decodes += 1; return Promise.resolve(); }
  finish(width = 256) {
    this.complete = true; this.naturalWidth = width;
    (this.listeners[width > 0 ? 'load' : 'error'] || []).forEach(fn => fn());
  }
}
const timers = { setTimeout, clearTimeout };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  // 1. Layout: random on the first visit, then it switches every re-entry.
  const layouts = new Map();
  assert.strictEqual(poses.enterLayout(layouts, 'room_03', () => 0.2), true, 'first visit follows the random pick');
  assert.strictEqual(poses.enterLayout(layouts, 'room_03', () => 0.2), false, 're-entry switches layout');
  assert.strictEqual(poses.enterLayout(layouts, 'room_03', () => 0.9), true, 'and switches back');
  assert.strictEqual(poses.enterLayout(layouts, 'room_07', () => 0.9), false, 'each room has its own layout');

  // 2. The shown image is the map pose when the visit uses one.
  const a = new FakeImage(), b = new FakeImage(), c = new FakeImage();
  assert.strictEqual(poses.shownImage({ images: [a, b, c] }), c, 'alternate layout shows the map pose');
  assert.strictEqual(poses.shownImage({ images: [a, b] }), a, 'usual layout shows the first pose');
  assert.strictEqual(poses.shownImage(null), null, 'no Wanderer, no image');

  // 3. A sprite held pending after the background is ready: the fade waits,
  // then reveals once the sprite is ready, well before the cap.
  const pending = new FakeImage();
  const started = Date.now();
  let settled = null;
  const wait = poses.whenReady([pending, new FakeImage({ complete: true, naturalWidth: 256 })], 300, timers)
    .then(v => { settled = v; });
  await sleep(40);
  assert.strictEqual(settled, null, 'the fade must still be waiting while a sprite is pending');
  pending.finish();
  await wait;
  assert.strictEqual(settled, true, 'the fade lifts as soon as the sprite is ready');
  assert(Date.now() - started < 250, 'a ready sprite ends the wait early');
  assert.strictEqual(pending.decodes, 1, 'a loaded sprite is decoded before the reveal');

  // 4. A sprite that never arrives cannot hold the screen past the cap.
  const t0 = Date.now();
  assert.strictEqual(await poses.whenReady([new FakeImage()], 120, timers), false, 'a stuck sprite times out');
  const waited = Date.now() - t0;
  assert(waited >= 100 && waited < 400, `the cap bounds the wait (waited ${waited} ms)`);

  // 5. Broken, empty and already-ready cases never stall.
  const broken = new FakeImage();
  const brokenWait = poses.whenReady([broken], 300, timers);
  broken.finish(0);
  assert.strictEqual(await brokenWait, true, 'a broken image does not hold the fade');
  assert.strictEqual(await poses.whenReady([], 300, timers), true, 'a room with no Wanderers does not wait');
  assert.strictEqual(await poses.whenReady([new FakeImage({ complete: true, naturalWidth: 256 })], 300, timers), true, 'cached sprites pass straight through');

  // 6. Wiring in the walk: sprites are asked for before the screen darkens,
  // and the fade lifts only after the background and the capped sprite wait.
  const walk = source.slice(source.indexOf('function transitionTo(exit) {'), source.indexOf('function getNPPExit('));
  const ask = walk.indexOf('prepareWanderersFor(exit.to);');
  const darken = walk.indexOf('fadeEl.style.opacity = "1";');
  const bg = walk.indexOf('await waitForKarasukiImage(nextImage);');
  const sprites = walk.indexOf('await whenWanderersReady(WANDERER_READY_CAP_MS);');
  const lift = walk.indexOf('fadeEl.style.opacity = "0";');
  assert(ask !== -1 && ask < darken, 'sprites must be asked for as the walk starts, before the fade');
  assert(bg !== -1 && sprites > bg && sprites < lift, 'the fade must wait for the sprites after the background');
  assert(source.includes('const WANDERER_READY_CAP_MS = 300;'), 'the sprite wait is capped at 300 ms');

  // 7. The layout is picked once per entry, never flipped twice.
  assert(source.includes('poses.enterLayout(alternateLayoutByRoom, roomId, Math.random);'), 'the walk picks the next layout');
  assert(source.includes('if (layoutEnteredFor !== state.roomId && alternateLayoutByRoom.has(state.roomId)) {'), 'arriving must not flip a layout the walk already picked');
  assert(source.includes('const { visitDefs, hostDef } = visitDefsFor(state.roomId);'), 'the room and the walk share one roster');

  console.log('Karasuki Wanderer sprite-ready test passed: walks ask for sprites early and the fade waits for them, capped at 300 ms.');
})().catch(err => { console.error(err); process.exit(1); });
