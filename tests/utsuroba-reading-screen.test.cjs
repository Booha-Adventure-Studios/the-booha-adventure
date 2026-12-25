#!/usr/bin/env node
'use strict';

// The one-thing-per-screen reading challenge: every question can be answered,
// every Drifter has colors that can be read on, and colors never tell.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const source = read('js/utsuroba-reading.js');
const page = { window: {}, console };
vm.runInNewContext(source, page);
const { LOOKS, answerLines, lineColor } = page.window.UtsurobaReading;
vm.runInNewContext(read('js/utsuroba-data.js'), page);
const DATA = page.window.UTSUROBA_DATA;

const light = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255)
  .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
for (const { id } of DATA.drifters) {
  const look = LOOKS[id];
  assert.ok(look, `${id} has a look`);
  assert.ok(fs.existsSync(path.join(ROOT, DATA.rooms[look.room].bg)), `${id} has a place`);
  assert.strictEqual(new Set(look.lights).size, 3);
  for (const color of look.lights) {
    assert.ok(contrast(color, '#21101c') >= 7, `${id} ${color}: dark words on a card`);
    assert.ok(contrast(color, look.dark) >= 4.5, `${id} ${color}: colored words on the dark`);
  }
}

const dir = path.join(ROOT, 'content/utsuroba/episodes');
for (const file of fs.readdirSync(dir).filter(name => name !== 'index.json')) {
  const base = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  for (const level of ['start', 'fresh', 'deep']) {
    const episode = level === 'deep' ? base : { ...base, ...base[level] };
    for (const check of episode.checks) {
      const where = `${file} ${level}: ${check.prompt}`;
      assert.doesNotMatch(check.prompt, /then (choose|prove)|two clues/i, `${where} asks one thing`);
      if (check.type === 'sequence') { assert.strictEqual(check.choices.length, 3, where); continue; }
      if (check.type === 'inference') {
        const others = check.choices.filter((_, i) => i !== check.correct).map(text => text.length);
        assert.ok(check.choices[check.correct].length <= Math.max(...others) * 1.35, `${where} does not give itself away by its length`);
      }
      const answers = answerLines(check);
      assert.ok(answers.length && answers.every(i => episode.lines[i]), `${where} has a line that answers it`);
      assert.ok(answers.length < episode.lines.length, `${where} has a line that doesn't`);
    }
  }
}
const window_ = JSON.parse(fs.readFileSync(path.join(dir, 'bh-window-v1.json'), 'utf8')).start;
assert.match(window_.lines[window_.checks[1].matchLine].en, /can stay/, 'the line that says Bryan can stay is the answer');

assert.match(source, /--c:var\(--l\$\{slot % 3\}\)/, 'a card takes its color from its place, not from its answer');
for (const turn of [0, 1, 2]) {
  for (const count of [4, 5, 6]) {
    const colors = Array.from({ length: count }, (_, i) => lineColor(i, count, turn));
    assert.ok(colors.every(color => colors.filter(other => other === color).length > 1), 'no line stands out by its color');
  }
}
assert.match(source, /prefers-reduced-motion/);
assert.doesNotMatch(source, /font-style:\s*italic/);

// Trail credit follows successful actions, not opening a screen or a failed save.
const cut = (from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));
const events = [];
const opts = { reviewOnly: true, onReviewComplete: () => events.push('review') };
const context = {
  opts, replayLens: {}, questions: [{}], supportLevel: 'guided', mistakeCount: 0, usedEvidence: false,
  tell: event => events.push(event), close: () => events.push('close'),
};
const finish = vm.runInNewContext(`(${cut('function finish()', 'function readAgain()')})`, context);
assert.doesNotMatch(cut('function doneScreen()', 'function renderPostcard()'), /tell\('lens'\)/);
finish();
assert.deepStrictEqual(events, ['lens', 'review', 'close']);
events.length = 0;
context.replayLens = null;
finish();
assert.deepStrictEqual(events, ['review', 'close']);

let save = true, savedPayload, feedback = 0;
events.length = 0;
Object.assign(context, {
  opts: { persist: patch => { savedPayload = patch.postcard; return save; } },
  episode: { postcard: { chunks: ['First', 'Second', 'Third'], order: [0, 1, 2] } },
  ask: () => '', furi: () => '', mine: 1, session: 1, postcardSaved: false,
  right: () => { feedback += 1; }, doneScreen: () => {},
  orderScreen: (...args) => { context.orderComplete = args[5]; },
});
vm.runInNewContext(`${cut('function renderPostcard()', '    if (opts.persist) {\n      const progress')}; renderPostcard();`, context);
context.orderComplete();
assert.strictEqual(savedPayload.text, 'First Second Third');
assert.deepStrictEqual(events, ['postcard']);
assert.strictEqual(feedback, 1);
events.length = 0;
save = false;
context.orderComplete();
assert.deepStrictEqual(events, []);
assert.strictEqual(feedback, 1, 'a failed save is not reported as saved');

console.log('Utsuroba reading screen tests passed.');
