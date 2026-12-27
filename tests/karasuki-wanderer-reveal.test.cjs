#!/usr/bin/env node
'use strict';

// Wanderer reveal: a Wanderer never shows a pose it is not meant to show.
// Until its intended sprite is ready and its entry has begun, only a faint
// halo marks the spot; then it materializes over REVEAL_MS, a little after
// the one before. A refresh in the same room never replays the reveal.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const source = read('js/karasuki.js');
const sandbox = { window: {}, Math };
vm.createContext(sandbox);
vm.runInContext(read('js/karasuki-wanderer-poses.js'), sandbox);
vm.runInContext(read('js/karasuki-wanderer-draw.js'), sandbox);
const D = sandbox.window.KarasukiWandererDraw;
assert(D, 'the draw file must publish its helpers');
const { REVEAL_MS, REVEAL_STAGGER_MS } = D;

const img = (w = 0, h = 256) => ({ complete: w > 0, naturalWidth: w, naturalHeight: h });
const finish = (i, w = 256) => { i.complete = true; i.naturalWidth = w; };
function fakeCtx() {
  const calls = [];
  const ctx = {
    globalAlpha: 1, shadowBlur: 0, shadowColor: '', fillStyle: '',
    save() {}, restore() {}, beginPath() {}, arc() {}, fill() {},
    createRadialGradient() { return { addColorStop() {} }; },
    drawImage(image, x, y, w, h) { calls.push({ image, x, y, w, h, alpha: ctx.globalAlpha }); },
  };
  return { ctx, calls };
}
const wanderer = (images, extra = {}) => ({ rx: 500, ry: 400, color: '#88ccff', wobblePhase: 0, pose: 0, images, ...extra });
const frame = (w, now, sz = 30) => { const { ctx, calls } = fakeCtx(); D.tick(w, now, sz); D.drawBody(ctx, w, now, sz); return calls; };

// 1. First room on page load: halo only while the sprite loads, then it
// materializes from the moment it is ready, rising into place.
{
  const first = img();
  const w = wanderer([first, img(1024)]);
  D.beginEntry([w]); D.beginReveal([w], 1000);
  assert.strictEqual(frame(w, 1100).length, 0, 'no sprite is drawn while it loads');
  assert.strictEqual(w.glitter.length, 0, 'no glitter before the reveal starts');
  finish(first);
  assert.strictEqual(frame(w, 1200).length, 0, 'the reveal starts at readiness, from zero');
  const mid = frame(w, 1200 + REVEAL_MS / 2)[0];
  assert(mid && mid.image === first, 'the intended pose fades up');
  assert(mid.alpha > 0.3 && mid.alpha < 0.96, `halfway the sprite is partly visible (alpha ${mid.alpha})`);
  assert(w.glitter.length >= 4 && w.glitter.length <= 6, 'the reveal opens with a few sparkles');
  const done = frame(w, 1200 + REVEAL_MS + 10)[0];
  assert(Math.abs(done.alpha - 0.96) < 1e-9, 'fully revealed at the usual opacity');
  assert(mid.y > done.y, 'the sprite rises into place');
  assert.strictEqual(done.y + done.h, 400 + 30, 'once revealed, its feet are where they always were');
}

// 2. Several Wanderers reveal a little apart, in order.
{
  const ws = [0, 1, 2].map(() => wanderer([img(256), img(1024)]));
  D.beginEntry(ws); D.beginReveal(ws, 5000);
  assert.deepStrictEqual(ws.map(w => w.revealFrom), [5000, 5000 + REVEAL_STAGGER_MS, 5000 + 2 * REVEAL_STAGGER_MS], 'staggered starts');
}

// 3. A slow map pose past the cap: never the first pose at the new spot,
// only the faint halo, then the map pose itself.
{
  const first = img(256), popup = img(1024), alt = img();
  const w = wanderer([first, popup, alt], { mapPoseScale: 1.3 });
  D.beginEntry([w]); D.beginReveal([w], 0);
  for (const t of [50, 300, 900]) assert.strictEqual(frame(w, t).length, 0, `nothing drawn at ${t} ms while the map pose loads`);
  finish(alt, 171);
  frame(w, 1000);
  const shown = frame(w, 1000 + REVEAL_MS + 1)[0];
  assert.strictEqual(shown.image, alt, 'the map pose is the first and only sprite drawn');
  assert(Math.abs(shown.h - 60 * 1.3) < 1e-9, 'its size factor applies');
}

// 4. A walk: the sprite is ready behind the black screen, but the reveal
// waits until the fade lifts, so it is seen.
{
  const w = wanderer([img(256), img(1024)]);
  D.beginEntry([w]);
  assert.strictEqual(frame(w, 500).length, 0, 'held behind the black screen even when ready');
  assert.strictEqual(w.readyAt, 500, 'readiness is noted');
  D.beginReveal([w], 800);
  assert.strictEqual(frame(w, 790).length, 0, 'not before the fade lifts');
  const seen = frame(w, 800 + REVEAL_MS / 2)[0];
  assert(seen && seen.alpha < 0.96, 'the reveal plays as the screen clears');
}

// 5. A refresh in the same room never replays the reveal; a Wanderer that
// joins on a refresh (a card host) reveals right away.
{
  const before = wanderer([img(256), img(1024)]);
  D.beginEntry([before]); D.beginReveal([before], 0); frame(before, 0); frame(before, REVEAL_MS + 5);
  const after = wanderer([img(256), img(1024)]);
  assert.strictEqual(D.carry(before, after), true, 'carry reports success');
  assert.strictEqual(after.glitter, before.glitter, 'its glitter carries over too');
  const calls = frame(after, REVEAL_MS + 20);
  assert(calls[0] && Math.abs(calls[0].alpha - 0.96) < 1e-9, 'a refreshed Wanderer stays fully shown');
  assert.strictEqual(D.carry(undefined, after), false, 'nothing to carry for a new Wanderer');
  const joiner = wanderer([img(256), img(1024)]);
  D.beginEntry([joiner]); D.beginReveal([joiner], 2000);
  frame(joiner, 2000);
  assert(frame(joiner, 2000 + REVEAL_MS + 1)[0], 'a Wanderer joining on a refresh reveals');
}

// 6. Timing follows the clock: low-power frame skipping ends at the same time.
{
  const make = () => { const w = wanderer([img(256), img(1024)]); D.beginEntry([w]); D.beginReveal([w], 0); return w; };
  const smooth = make(), choppy = make();
  for (let t = 0; t <= 600; t += 16) frame(smooth, t);
  for (let t = 0; t <= 600; t += 100) frame(choppy, t);
  assert.strictEqual(D.progress(smooth, REVEAL_MS + 1), 1, 'smooth frames finish on time');
  assert.strictEqual(D.progress(choppy, REVEAL_MS + 1), 1, 'skipped frames finish on time too');
  const half = make(); frame(half, 0);
  assert(Math.abs(D.progress(half, REVEAL_MS / 2) - 0.5) < 1e-9, 'progress is pure elapsed time');
}

// 7. The popup pose still shows while its popup is open.
{
  const first = img(256), popup = img(1024);
  const w = wanderer([first, popup], { revealDone: true });
  w.pose = 1;
  assert.strictEqual(D.intendedImage(w), popup, 'popup pose while open');
  w.pose = 0;
  assert.strictEqual(D.intendedImage(w), first, 'map pose again once closed');
}

// 8a. Sprites that arrive together after their turn (a cold first room)
// still start REVEAL_STAGGER_MS apart, in order; early arrivals keep their
// planned starts.
{
  const late = [0, 1, 2].map(() => { const first = img(); return { first, w: wanderer([first, img(1024)]) }; });
  D.beginEntry(late.map(x => x.w)); D.beginReveal(late.map(x => x.w), 0);
  late.forEach(x => frame(x.w, 100));
  late.forEach(x => finish(x.first));
  late.forEach(x => frame(x.w, 1000));
  assert.deepStrictEqual(late.map(x => x.w.revealStart), [1000, 1000 + REVEAL_STAGGER_MS, 1000 + 2 * REVEAL_STAGGER_MS], 'late arrivals keep their stagger');
  assert.strictEqual(frame(late[2].w, 1000 + REVEAL_STAGGER_MS).length, 0, 'the third waits its turn');
  const early = [0, 1, 2].map(() => wanderer([img(256), img(1024)]));
  D.beginEntry(early); early.forEach(w => frame(w, 0)); D.beginReveal(early, 500);
  for (let t = 500; t <= 800; t += 10) early.forEach(w => frame(w, t));
  assert.deepStrictEqual(early.map(w => w.revealStart), [500, 500 + REVEAL_STAGGER_MS, 500 + 2 * REVEAL_STAGGER_MS], 'early arrivals start on plan');
  const kept = wanderer([img(256), img(1024)]);
  assert(D.carry(early[1], kept) && kept.revealStart === early[1].revealStart, 'a refresh carries the fixed start');
}

// 8b. A page that loaded while the draw file failed: Karasuki draws the
// intended pose plainly, so a Wanderer is never invisible but tappable.
{
  const fnText = name => {
    const start = source.indexOf(`function ${name}(`);
    let depth = 0;
    for (let i = source.indexOf('{', start); i < source.length; i++) {
      if (source[i] === '{') depth++;
      else if (source[i] === '}' && --depth === 0) return source.slice(start, i + 1);
    }
    throw new Error(`unterminated ${name}`);
  };
  const run = (poses, w) => {
    const { ctx, calls } = fakeCtx();
    const box = { ctx, window: { KarasukiWandererPoses: poses }, wandererPoseScale: x => (poses ? poses.poseScale(x) : 1) };
    vm.createContext(box);
    vm.runInContext(fnText('drawWandererPlain') + '; this.plain = drawWandererPlain;', box);
    box.plain(w, 30);
    return calls;
  };
  const P = sandbox.window.KarasukiWandererPoses;
  const first = img(256), popup = img(1024), alt = img(171);
  let calls = run(P, wanderer([first, popup, alt], { mapPoseScale: 1.3 }));
  assert.strictEqual(calls.length, 1, 'one sprite drawn without the draw file');
  assert.strictEqual(calls[0].image, alt, 'it is the intended map pose');
  assert(Math.abs(calls[0].h - 60 * 1.3) < 1e-9 && Math.abs(calls[0].y + calls[0].h - 430) < 1e-9, 'sized like the reveal, feet in place');
  assert.strictEqual(run(P, wanderer([first, popup, img()])).length, 0, 'a pending map pose is never swapped for the first pose');
  assert.strictEqual(run(P, wanderer([first, popup], { pose: 1 }))[0].image, popup, 'the popup pose while its popup is open');
  assert.strictEqual(run(undefined, wanderer([first, popup]))[0].image, first, 'with no pose file either, the first pose');
  const draw = fnText('drawWanderers');
  assert(draw.includes('if (WDRAW) WDRAW.drawBody(ctx, w, now, sz); else drawWandererPlain(w, sz);'), 'drawWanderers falls back without the draw file');
  assert(!/!activeWanderers\.length \|\| !WDRAW/.test(draw), 'a missing draw file no longer hides every Wanderer');
}

// 8. Wiring in js/karasuki.js and karasuki.html.
const page = read('karasuki.html');
const at = tag => page.indexOf(`<script src="js/${tag}"></script>`);
assert(at('karasuki-wanderer-poses.js') < at('karasuki-wanderer-draw.js') && at('karasuki-wanderer-draw.js') < at('karasuki.js') && at('karasuki-wanderer-poses.js') !== -1,
  'karasuki.html loads the pose file, then the draw file, then js/karasuki.js');
const fnBody = name => {
  const start = source.indexOf(`function ${name}(`);
  assert(start >= 0, `${name} should exist`);
  let depth = 0;
  for (let i = source.indexOf('{', start); i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`unterminated ${name}`);
};
const draw = fnBody('drawWanderers');
const order = ["if (w.cardMode === 'card' || w.away) return;", 'WDRAW.drawBody(ctx, w, now', "if (w.cardMode === 'teaser') drawCardTeaser(w, now);", 'WDRAW.drawGlitter(ctx, w, now);'].map(s => draw.indexOf(s));
assert(order.every((v, i) => v !== -1 && (i === 0 || v > order[i - 1])), 'drawWanderers keeps its order: skip card hosts, body, teaser, glitter');
assert(!/createRadialGradient\(w\.rx - sz \* 0\.3/.test(source), 'the bright placeholder orb is gone');
assert(fnBody('initWanderers').includes('refreshWanderersForRoom(true);') && fnBody('initWanderers').includes('WDRAW.beginReveal(activeWanderers, performance.now());'), 'page load is an entry that reveals at once');
assert(fnBody('onRoomChanged').includes('refreshWanderersForRoom(true);'), 'arriving in a room is an entry');
const refresh = fnBody('refreshWanderersForRoom');
assert(refresh.includes('entry || !WDRAW.carry(previous.get(w.index), w)') && refresh.includes('if (!entry) WDRAW.beginReveal(fresh, performance.now());'), 'other refreshes carry each reveal; newcomers reveal at once');
const walk = fnBody('transitionTo');
const sprites = walk.indexOf('await whenWanderersReady(WANDERER_READY_CAP_MS);');
const reveal = walk.indexOf('WDRAW.beginReveal(activeWanderers, performance.now());');
const lift = walk.indexOf('fadeEl.style.opacity = "0";');
assert(sprites !== -1 && reveal > sprites && reveal < lift, 'a walk starts the reveal as the fade lifts');
assert(fnBody('updateWanderers').includes('WDRAW.tick(w, now, w.size || WANDERER_SIZE);'), 'glitter and readiness tick through the draw file');

// A halo is visual feedback while an image is pending. The story tap is
// offered once the intended sprite has actually begun its reveal.
{
  const first = img(), popup = img(), alternate = img();
  const w = Object.assign(wanderer([first, popup, alternate]), {
    name: 'Wanderer', frames: ['a', 'b', 'c'], size: 30,
  });
  let now = 1000, opened = 0;
  const clickSource = source.slice(source.indexOf('function clickCheckWanderers('), source.indexOf('function wandererPoseScale('));
  const click = vm.runInNewContext(`(${clickSource})`, {
    window: sandbox.window, WDRAW: D, MOVES: null, performance: { now: () => now },
    wandererPopCooldownUntil: 0, activeWanderers: [w], cardHostHit: () => null,
    wandererPoseScale: () => 1, openWandererPop: () => { opened++; return true; }, WANDERER_SIZE: 22,
    WORLD_W: 1536, stage: { getBoundingClientRect: () => ({ width: 1536 }) },
  });
  D.beginEntry([w]); D.beginReveal([w], now);
  assert.strictEqual(click(w.rx, w.ry), false);
  finish(first);
  assert.strictEqual(click(w.rx, w.ry), false, 'a loaded alternate-inactive base does not make an unseen map pose tappable');
  finish(alternate);
  frame(w, now);
  assert.strictEqual(click(w.rx, w.ry), false, 'the reveal starts at zero opacity');
  now += REVEAL_MS;
  frame(w, now);
  assert.strictEqual(click(w.rx, w.ry), true);
  assert.strictEqual(opened, 1);
  assert.match(source, /\[images\[1\], images\[0\], images\[2\]\]\.find\(image => image\?\.complete && image\.naturalWidth > 0\)/,
    'the story uses the ready map image if the large portrait and base are delayed');
}

console.log('Karasuki Wanderer reveal test passed: halo until ready, staggered materialize as the screen clears, no replay on refresh, clock-timed.');
