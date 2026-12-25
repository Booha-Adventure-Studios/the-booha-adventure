#!/usr/bin/env node
'use strict';
// Booha Dash: can every weekly course be finished, and by a slightly early or
// late student too? Plays the real rules with a robot. Run: node booha-dash/dash-check.cjs
const assert = require('assert');
const fs = require('fs');
const path = require('path');
// Read as classic scripts, the way the page does.
function load(file) {
  const m = { exports: {} };
  new Function('module', 'window', fs.readFileSync(path.join(__dirname, file), 'utf8'))(m, undefined);
  return m.exports;
}
const Course = load('dash-course.js');
const Engine = load('dash-engine.js');

function play(seed, late, sections, only) {
  const course = Course.createCourse(seed, { only });
  const run = Engine.createRun(course);
  const s = run.state;
  const taps = [];
  for (let i = 0; i < sections; i++) {
    course.section(i).objs.forEach(o => { if (o.tap !== undefined) { taps.push(o.tap + late); if (o.tap2) taps.push(o.tap2 + late); } });
  }
  taps.sort((a, b) => a - b);
  const bumps = [];
  const end = course.section(sections).start - 0.5;
  while (s.beat < end && s.status === 'playing') {
    run.step(1 / 60);
    if (s.mode === 'float') {
      const gate = run.objects().find(o => o.type === 'gate' && o.b > s.beat - 0.18);
      const want = gate && gate.b < s.section.start + s.section.beats ? gate.c - 24 : 60;
      if (s.y + s.v * 0.14 < want) { if (!s.held) run.press(); } else run.release();
      while (taps.length && taps[0] <= s.beat) taps.shift();
    } else {
      if (s.held) run.release();
      if (taps.length && taps[0] <= s.beat) { taps.shift(); run.press(); run.release(); }
    }
    run.takeEvents().forEach(e => { if (e.type === 'hurt') { bumps.push(`${s.mode}/${e.kind}@${(s.beat - s.section.start).toFixed(2)}`); s.energy = 100; s.status = 'playing'; } });
  }
  return { bumps, s };
}

const thisWeek = Course.weekSeed(new Date());
let total = 0;
for (let w = 0; w < 60; w++) {
  [-0.08, 0, 0.08].forEach(late => {
    const { bumps, s } = play(thisWeek + w, late, 20);
    assert.deepStrictEqual(bumps, [], `week ${thisWeek + w}, ${late} beats late`);
    assert.strictEqual(s.section.i, 19, 'reached the end');
    total++;
  });
}
assert.strictEqual(Course.weekSeed(new Date('2026-12-19T15:00:00Z')), Course.weekSeed(new Date('2026-12-26T14:59:59Z')), 'Tokyo Sunday to Saturday is one week');
assert.notStrictEqual(Course.weekSeed(new Date('2026-12-26T14:59:59Z')), Course.weekSeed(new Date('2026-12-26T15:00:00Z')), 'a new course starts on Tokyo Sunday');
const same = [0, 1].map(() => JSON.stringify(Course.createCourse(9).section(12)));
assert.strictEqual(same[0], same[1], 'everybody gets the same course');

function lazy(mash) {
  const run = Engine.createRun(Course.createCourse(thisWeek));
  while (run.state.status === 'playing' && run.state.beat < 600) { if (mash) { run.press(); } run.step(1 / 30); }
  return run.state;
}
const never = lazy(false), masher = lazy(true);
assert.strictEqual(never.status, 'dead');
assert.strictEqual(masher.status, 'dead');
module.exports = { play, thisWeek };
if (require.main === module) {
  const p = play(thisWeek, 0, 10).s;
  console.log(`PASS: ${total} runs, 60 weeks, 20 sections each, no unfair obstacle (up to 0.08 beats early or late).`);
  console.log(`  never tapping ends at beat ${never.beat.toFixed(0)}, mashing at beat ${masher.beat.toFixed(0)}; a perfect first night scores ${p.score}.`);
}
