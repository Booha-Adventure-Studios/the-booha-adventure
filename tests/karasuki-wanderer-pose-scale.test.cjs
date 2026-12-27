#!/usr/bin/env node
'use strict';

// Map pose sizes: a few alternate map poses came out smaller than the
// Wanderer's first pose. Each carries a size factor that applies only while
// that pose is drawn, grows from the feet, and grows the tap area with it.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js', 'karasuki.js'), 'utf8');
const posesSource = fs.readFileSync(path.join(root, 'js', 'karasuki-wanderer-poses.js'), 'utf8');
const page = fs.readFileSync(path.join(root, 'karasuki.html'), 'utf8');

// 0. The pose file loads before Karasuki, and Karasuki reads it, tolerating
// an older cached page that does not load it yet.
const posesTag = page.indexOf('<script src="js/karasuki-wanderer-poses.js"></script>');
const engineTag = page.indexOf('<script src="js/karasuki.js"></script>');
assert(posesTag !== -1 && engineTag !== -1 && posesTag < engineTag, 'karasuki.html must load the pose file before js/karasuki.js');
assert(source.includes('const WANDERER_MAP_POSES = window.KARASUKI_WANDERER_MAP_POSES || {};'), 'Karasuki must read the pose table from the pose file');
assert(source.includes('window.KarasukiWandererPoses ? window.KarasukiWandererPoses.poseScale(w) : 1'), 'Karasuki must read pose sizes from the pose file');
assert(!/mapPose:\s*'/.test(source), 'the pose table lives only in the pose file');
const sandbox = { window: {} };
vm.runInNewContext(posesSource, sandbox);

// 1. The pose table: exactly these poses carry a factor, all in a sane range.
const poses = sandbox.window.KARASUKI_WANDERER_MAP_POSES;
assert(poses, 'the pose file must publish the pose table');
assert.strictEqual(Object.keys(poses).length, 36, 'every regular Wanderer has a map pose');
const expected = {
  'pugoo-1.webp': 1.16,
  'johnny-1.webp': 1.3,
  'gorogane-1.webp': 1.14,
  'mimasayuki-1.webp': 1.1,
  'uhibon-1.webp': 1.06,
};
for (const [file, pose] of Object.entries(poses)) {
  if (file in expected) {
    assert.strictEqual(pose.scale, expected[file], `${file} should keep its approved size factor`);
  } else {
    assert.strictEqual(pose.scale, undefined, `${file} matches its first pose and should not be scaled`);
  }
  if (pose.scale !== undefined) {
    assert(pose.scale >= 1 && pose.scale <= 1.5, `${file} size factor should stay between 1 and 1.5`);
  }
}
assert.strictEqual(Object.keys(expected).filter(f => poses[f]).length, 5, 'all five resized poses must be in the table');

// 2. The visit carries the factor onto the Wanderer.
assert(/const \{ x, y, mapPose, scale \} = alternate;/.test(source), 'the visit must read the pose factor');
assert(source.includes('mapPoseScale: scale || 1'), 'the visit must carry the pose factor onto the Wanderer');

// 3. The factor applies only while the loaded map pose is on screen.
const poseScale = sandbox.window.KarasukiWandererPoses && sandbox.window.KarasukiWandererPoses.poseScale;
assert.strictEqual(typeof poseScale, 'function', 'the pose file must publish poseScale');
const loaded = { complete: true, naturalWidth: 256 };
const pending = { complete: false, naturalWidth: 0 };
const first = { complete: true, naturalWidth: 1024 };
const popup = { complete: true, naturalWidth: 1024 };
assert.strictEqual(poseScale({ pose: 0, mapPoseScale: 1.3, images: [first, popup, loaded] }), 1.3, 'loaded map pose uses its factor');
assert.strictEqual(poseScale({ pose: 0, mapPoseScale: 1.3, images: [first, popup, pending] }), 1, 'the first pose is never scaled while the map pose loads');
assert.strictEqual(poseScale({ pose: 1, mapPoseScale: 1.3, images: [first, popup, loaded] }), 1, 'the popup pose is never scaled');
assert.strictEqual(poseScale({ pose: 0, mapPoseScale: 1, images: [first, popup, loaded] }), 1, 'unscaled poses stay at 1');
assert.strictEqual(poseScale({ pose: 0, images: [first, popup] }), 1, 'Wanderers on their usual spot stay at 1');
assert.strictEqual(poseScale(null), 1, 'a missing Wanderer stays at 1');

// 4. Drawing grows from the feet: the bottom edge stays where it was.
const drawSource = fs.readFileSync(path.join(root, 'js', 'karasuki-wanderer-draw.js'), 'utf8');
assert(drawSource.includes('const k = w.images && img === w.images[2] && poses() ? poses().poseScale(w) : 1;'), 'only the map pose image is scaled when drawn');
assert(drawSource.includes('const x = w.rx - sw / 2, y = w.ry + dh / 2 - sh + rise;') && drawSource.includes('ctx.drawImage(img, x, y, sw, sh);'), 'the scaled pose must keep its feet on the original bottom edge (plus the reveal rise, 0 once revealed)');
for (const k of [1, 1.06, 1.3]) {
  const dh = 40;
  const top = 500 + dh / 2 - dh * k;
  assert.strictEqual(top + dh * k, 500 + dh / 2, `feet stay put at factor ${k}`);
}

// 5. The tap area grows with the pose and keeps the same bottom edge.
assert(source.includes('const half = sz * 0.85 * k;'), 'the tap area must grow with the pose');
assert(source.includes('const cy = w.ry - (k - 1) * sz * 0.85;'), 'the tap area must grow upward from the feet');
for (const k of [1, 1.16, 1.3]) {
  const sz = 70; const ry = 400;
  const half = sz * 0.85 * k; const cy = ry - (k - 1) * sz * 0.85;
  assert(Math.abs((cy + half) - (ry + sz * 0.85)) < 1e-9, `tap area bottom stays put at factor ${k}`);
  assert(half >= sz * 0.85, `tap area never shrinks at factor ${k}`);
}

console.log('Karasuki Wanderer pose scale test passed: five map poses match their first pose, from the feet, with matching tap areas.');
