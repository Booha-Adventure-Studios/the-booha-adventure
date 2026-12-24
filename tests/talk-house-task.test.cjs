#!/usr/bin/env node
'use strict';

// Talk Time House, step 2: the talking task's rules on the real news.json,
// the gramophone's rest, Angry Booha's limit, and the weekly save.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const loadClassicScript = require('./helpers/load-classic-script.cjs');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const Rules = loadClassicScript(path.join(root, 'js/talk-house-rules.js'));
const Rooms = loadClassicScript(path.join(root, 'js/talk-house-rooms.js'));
const data = JSON.parse(read('content/talk_time/news.json'));

// Talk Time's own line order, as the house uses it.
const window = {};
vm.runInNewContext(read('js/talk-time.js'), { window, URL, console });
const stepsFor = g => window.BoohaTalkTime._flow.stepsFor(data, g);

let seed = 7;
const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const clash = Rules.clashes(data);
const topics = [...new Set(Object.values(Rooms.ROOMS).flatMap(r => r.topics || []))];
assert.ok(topics.length >= 3);
for (const topic of topics) {
  const group = data.groups.find(g => g.id === topic);
  assert.ok(group, `${topic} is in news.json`);
  const steps = stepsFor(group);
  const allowed = new Map(steps.map(s => [s.key, new Set(s.options.map(o => o.id))]));
  for (const curr of ['pb', 'br', 'bc', null]) for (let n = 0; n < 250; n++) {
    const { lines, slips } = Rules.makeStory(data, steps, curr, rand);
    assert.strictEqual(lines.length, curr === 'pb' ? 2 : 3);
    assert.strictEqual(slips.length, 6);
    assert.strictEqual(new Set(slips.map(s => s.item.text)).size, 6, 'no two slips read the same');
    assert.strictEqual(slips.filter(s => s.right).length, lines.length);
    slips.forEach(s => assert.ok(allowed.get(s.part).has(s.item.id) && s.item.audio && s.item.ja));
    lines.forEach((a, i) => lines.slice(i + 1).forEach(b => assert.ok(!clash(a.item.id, b.item.id), `${a.item.text} + ${b.item.text}`)));
    assert.strictEqual(Rules.check(slips.filter(s => s.right)).done, true);
    const mixed = [slips.find(s => !s.right), ...slips.filter(s => s.right).slice(1)];
    assert.deepStrictEqual([Rules.check(mixed).done, Rules.check(mixed).wrong.length], [false, 1]);
    lines.forEach((line, i) => {
      const choices = Rules.choicesFor(data, steps, lines, i, rand);
      assert.ok(choices.length >= 3, `${topic}: enough lines to make it yours (${choices.length})`);
      choices.forEach(c => {
        assert.notStrictEqual(c.id, line.item.id);
        lines.forEach((l, k) => { if (k !== i) assert.ok(!clash(c.id, l.item.id)); });
      });
    });
  }
}

// Topics take turns by week, and wrap round.
const T = ['a', 'b', 'c'];
const weeks = ['2027-01-03', '2027-01-10', '2027-01-17', '2027-01-24'].map(w => Rules.topicFor(T, w));
assert.strictEqual(new Set(weeks.slice(0, 3)).size, 3);
assert.strictEqual(weeks[3], weeks[0]);
assert.notStrictEqual(Rules.topicFor(T, '2027-01-03', 1), weeks[0], 'a second news the same week is another topic');

// The gramophone: a record always finishes, then rests; mashing makes it longer.
{
  let t = 0;
  const rest = Rules.createRest(() => t);
  assert.strictEqual(rest.tap(), true);
  rest.start();
  assert.strictEqual(rest.tap(), false, 'no restart while it plays');
  assert.strictEqual(rest.stop(), 1500);
  t += 1400; assert.strictEqual(rest.tap(), false);
  t += 200; assert.strictEqual(rest.tap(), true);
  const turn = taps => { rest.start(); for (let i = 0; i < taps; i++) rest.tap(); const ms = rest.stop(); t += ms + 1; return ms; };
  assert.deepStrictEqual([turn(9), turn(9), turn(9), turn(0)], [3000, 6000, 6000, 1500], 'longer each time, and one calm turn resets it');
}
// Taps during the rest count too, even when the play after it is calm.
{
  let t = 0;
  const rest = Rules.createRest(() => t);
  rest.start(); assert.strictEqual(rest.stop(), 1500);
  for (let i = 0; i < 8; i++) { t += 100; assert.strictEqual(rest.tap(), false); }
  t += 1000; assert.strictEqual(rest.tap(), true);
  rest.start(); assert.strictEqual(rest.stop(), 3000);
  t += 3001; rest.start(); assert.strictEqual(rest.stop(), 1500, 'counted once');
}
// One record at a time: an old record cannot tidy up after a newer one.
{
  const log = [];
  const table = Rules.createTurntable(() => log.push('on'), () => log.push('off'));
  const first = table.begin();
  const second = table.begin();
  assert.deepStrictEqual([table.owns(first), table.owns(second)], [false, true]);
  assert.strictEqual(table.end(first), false);
  assert.strictEqual(table.playing(), true);
  assert.strictEqual(table.end(second), true);
  assert.strictEqual(table.stop(), false);
  assert.deepStrictEqual(log, ['on', 'off', 'on', 'off']);
}
// Angry Booha: 12 taps in 3 seconds; ordinary tapping never.
{
  let t = 0;
  const mash = Rules.createMash(() => t);
  const taps = (n, gap) => { let hit = false; for (let i = 0; i < n; i++) { t += gap; hit = mash.tap() || hit; } return hit; };
  assert.strictEqual(taps(40, 400), false);
  t += 5000;
  assert.strictEqual(taps(12, 150), true);
}

// The save: per room, this week only.
{
  let week = '2027-01-03|january-w1';
  const save = { meta: {} };
  const ctx = { CALENDAR: { getCurrentCurriculumWeek: () => ({ occurrenceKey: week }) },
    BoohaSaveFile: { load: () => save, patchDeep: (s, k, o) => { save[s][k] = Object.assign(save[s][k] || {}, o); return true; } } };
  ctx.window = ctx;
  vm.runInNewContext(read('js/talk-house-save.js'), ctx);
  const S = ctx.BoohaTalkHouseSave;
  assert.strictEqual(S.isLit('kitchen'), false);
  assert.strictEqual(S.markLit('kitchen'), true);
  assert.strictEqual(S.isLit('kitchen'), true);
  assert.strictEqual(S.isLit('hallway'), false);
  // A failed save is not lit, and the retry keeps the week it was done in.
  const write = ctx.BoohaSaveFile.patchDeep, first = week;
  ctx.BoohaSaveFile.patchDeep = () => false;
  assert.deepStrictEqual([S.markLit('study', first), S.isLit('study')], [false, false]);
  ctx.BoohaSaveFile.patchDeep = write;
  assert.deepStrictEqual([S.markLit('study', first), S.isLit('study')], [true, true]);
  week = '2027-01-10|january-w2';
  S.markLit('attic', first);
  assert.strictEqual(S.isLit('attic'), false, "last week's room does not light this week");
  assert.strictEqual(S.isLit('attic', first), true, 'it still counts for its own week');
  // Lit again this week (another device): a late save from last week leaves it alone.
  S.markLit('attic');
  assert.strictEqual(S.markLit('attic', first), true);
  assert.strictEqual(S.isLit('attic'), true);
  assert.strictEqual(S.isLit('kitchen'), false, 'dark again on Sunday');
}

// The page has everything the task reaches for, and slips never play a voice.
const page = read('talk-time-house.html');
const play = read('js/talk-house-play.js');
for (const m of play.matchAll(/\$\('([\w-]+)'\)/g)) assert.ok(page.includes(`id="${m[1]}"`), `#${m[1]} is on the page`);
const slipCode = play.slice(play.indexOf('async function tapSlip'), play.indexOf('// Their news on the gramophone'));
// The week travels with the task: chosen when the news starts, used by the save.
assert.match(play, /roomId, week: week\.key,/);
assert.match(play, /lightRoom\(roomId, mine, week\)/);
assert.ok(!/weekKey\(\)/.test(play.slice(play.indexOf('async function lightRoom'), play.indexOf('// The attic: Talk Time'))), 'the save never reads the week again');
// Every gramophone can be started without a pointer.
assert.match(page, /<button id="th-gramophone"[^>]*aria-label="[^"]+"/);
assert.match(play, /\$\('th-gramophone'\)\.addEventListener\('click', listen\)/);
assert.ok(slipCode.length > 500 && !/playLine|playRecord/.test(slipCode), 'tapping slips never plays a voice');

console.log('Talk Time House step 2 passed: news and slips on the real lines, make it yours, topic turns, the gramophone rest, Angry Booha, and the weekly save.');
