#!/usr/bin/env node
'use strict';

// The world remembers: the gate can be reached, the garden is voiced, and
// restored Drifters and places show it all week.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const loadClassicScript = require('./helpers/load-classic-script.cjs');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const world = read('js/utsuroba.js');
const box = { window: {} };
vm.runInNewContext(read('js/utsuroba-data.js'), box);
const DATA = box.window.UTSUROBA_DATA;
const gate = DATA.readingConvergence;

/* The gate was in the start room, where nothing is drawn, so nobody could
   ever reach it or the garden (Aug to Dec 2026). */
assert.notStrictEqual(gate.gateRoom, DATA.startRoom, 'the gate must not be in the start room');
assert.ok(DATA.rooms[gate.gateRoom], 'the gate is in a real room');
assert.ok(!DATA.roomStandingCoords[gate.gateRoom], 'no Drifter stands where the gate is');
const npp = vm.runInNewContext(`(${world.match(/const NPP = (\{[\s\S]*?\n  \});/)[1]})`);
assert.ok(npp[DATA.startRoom].some(exit => exit.to === gate.gateRoom && exit.dir === 'up'), 'one room up from the start, as the player is told');
const at = { x: gate.x * 1536, y: gate.y * 1024 };
for (const exit of npp[gate.gateRoom]) {
  assert.ok(Math.hypot(exit.x - at.x, exit.y - at.y) > 170, `the gate keeps clear of the ${exit.dir} arrow`);
}
// Seen on a wide phone (top and bottom cut) and an upright iPad (sides cut).
assert.ok(at.y > 240 && at.y < 780 && at.x > 460 && at.x < 1070, 'on screen in every shape');

for (const quote of gate.garden.quotes) {
  assert.ok(quote.jp.text && Object.keys(quote.jp.readings).every(kanji => quote.jp.text.includes(kanji)), `${quote.name} has Japanese`);
}
const { markup } = loadClassicScript(path.join(__dirname, '..', 'js', 'utsuroba-garden.js'));
const html = markup(gate.garden, gate.garden.quotes.map(q => ({ drifter: { sprite1: 'a.webp' }, name: q.name, en: q.quote, jpHTML: q.jp.text, ring: '#fff' })));
assert.strictEqual((html.match(/class="memory-garden-quote"/g) || []).length, 3);
assert.match(html, /id="memory-garden-done" disabled/, 'the garden is heard before its button works');
const garden = read('js/utsuroba-garden.js');
assert.match(garden, /if \(result === 'heard'\) d\.markHeard\(/);
assert.match(garden, /if \(people\.every\(free\)\) done\.disabled = false;/);

const Rest = loadClassicScript(path.join(__dirname, '..', 'js', 'utsuroba-restored.js'));
const poses = new Set();
for (let t = 0; t < Rest.CYCLE_S; t += 0.1) poses.add(Rest.restedPose(t, false).key);
assert.deepStrictEqual([...poses].sort(), ['sprite2', 'spriteReacting']);
assert.strictEqual(Rest.restedPose(3, true).breath, 1, 'reduced motion: no breathing');
assert.strictEqual(Rest.rgb('#ffd966'), '255,217,102');
const between = (from, to) => world.slice(world.indexOf(from), world.indexOf(to, world.indexOf(from)));
assert.match(between('function drawDrifters(', 'function drawPins('), /hasRestoredMemory && !dance && !useImg2 \? Rest\.restedPose/, 'only this week, and never over a quest');
assert.match(between('function showThankYouPanel(', 'DOM BUILD'), /gate = allRequiredEchoesRestoredThisWeek\(\)[\s\S]*afterDrifterScene = \(\) => window\.UtsurobaEchoes\?\.show\(echoes, \{ gate \}\)/, 'the third memory tells the player where the gate is');
assert.match(between('function closeMemoryGarden(', 'function openMemoryGarden('), /gardenScene\.close\(\);[\s\S]*duckUtsurobaMusic\(false\)/);
assert.match(world, /closeMemoryConvergence\(\); openMemoryGarden\(\);/, 'the gate leads into the garden');

assert.match(world, /orders\[check\.episodeId\] = deal\(check\.choices\);/, 'a wrong clue answer deals the choices again');
assert.match(world, /finalOrder = deal\(convergence\.choices\);\s*finalFeedback/, 'so does the last question');
assert.doesNotMatch(world, /check\.choices\.map\(\(choice, index\) => `<button/, 'the right answer is not simply listed first');

// An interrupted line is already visible. If its retry has no audio, the
// garden must move on without waiting for the text animation a second time.
{
  let clock = 0;
  const timers = [];
  const noop = () => {};
  const node = () => {
    const classes = new Set();
    return {
      dataset: {}, style: {},
      classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c), toggle: noop },
      addEventListener(name, fn) { this[name] = fn; },
    };
  };
  const cards = Array.from({ length: 2 }, () => {
    const card = node();
    const children = new Map();
    card.querySelector = selector => {
      if (!children.has(selector)) children.set(selector, node());
      return children.get(selector);
    };
    return card;
  });
  const done = Object.assign(node(), { disabled: true });
  const more = Object.assign(node(), { hidden: true });
  const element = Object.assign(node(), {
    querySelector(selector) {
      if (selector === '#memory-garden-done') return done;
      if (selector === '.mg-continue') return more;
      return cards[Number(selector.match(/data-person="(\d+)"/)[1])];
    },
    querySelectorAll: () => [],
  });
  const heard = [], spoken = [];
  let current;
  const voice = {
    prepare: noop, canReplay: () => true,
    say(id, text, callbacks) { spoken.push(id); current = callbacks; return true; },
    stop() { current.end('stopped'); },
  };
  const env = {
    window: { UtsurobaConversation: { createFace: () => ({ pose: noop, quiet: noop, stop: noop }) } },
    document: { hidden: false }, performance: { now: () => clock },
    Image: class { getAttribute() { return this.src; } get complete() { return true; } get naturalWidth() { return 1; } },
    setTimeout(fn, ms) { timers.push({ fn, at: clock + ms }); },
    setInterval: noop, clearInterval: noop, cancelAnimationFrame: noop,
  };
  vm.runInNewContext(garden, env);
  const nextTimer = () => {
    timers.sort((a, b) => a.at - b.at);
    const tick = timers.shift();
    assert.ok(tick, 'the garden schedules the next step');
    clock = tick.at;
    tick.fn();
  };
  const people = ['ks', 'nto'].map(id => ({ drifter: { id, sprite1: 'a', spriteSpeaking: 'b', spriteReacting: 'c' }, en: id }));
  const scene = env.window.UtsurobaGarden.start({
    el: element, people, voice, calm: true,
    canHear: () => true, isHeard: () => false, markHeard: id => heard.push(id),
  });
  nextTimer();
  current.end('interrupted');
  assert.strictEqual(more.hidden, false);
  assert.strictEqual(cards[0].querySelector('.mg-en').textContent, 'ks');
  more.click();
  current.end('unavailable');
  nextTimer();
  assert.deepStrictEqual(spoken, ['ks', 'ks', 'nto']);
  current.end('heard');
  nextTimer();
  assert.strictEqual(done.disabled, false);
  assert.deepStrictEqual(heard, ['nto'], 'only the completed recording counts as heard');
  scene.close();
}

console.log('Utsuroba garden tests passed.');
