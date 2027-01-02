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
  for (let n = 0; n < 400; n++) {
    const room = Rules.makeRoom(data, steps, rand);
    assert.deepStrictEqual(room.map(s => s.lines.length), [1, 2, 3], 'one line, then two, then three');
    const spoken = room.flatMap(s => s.lines.map(l => l.item.text));
    assert.strictEqual(new Set(spoken).size, 6, 'every line is new, so the last step cannot be done from memory of the first');
    room.forEach(story => {
      const { lines, slips } = story;
      assert.strictEqual(slips.length, 6);
      assert.strictEqual(new Set(slips.map(s => s.item.text)).size, 6, 'no two slips read the same');
      assert.strictEqual(slips.filter(s => s.right).length, lines.length);
      slips.forEach(s => assert.ok(allowed.get(s.part).has(s.item.id) && s.item.audio && s.item.ja));
      lines.forEach((a, i) => lines.slice(i + 1).forEach(b => assert.ok(!clash(a.item.id, b.item.id), `${a.item.text} + ${b.item.text}`)));
      const right = slips.filter(s => s.right), wrong = slips.find(s => !s.right);
      const all = Rules.check(story, right.slice().reverse());
      assert.strictEqual(all.done, true);
      assert.deepStrictEqual(all.places.map(s => s.item.id), lines.map(l => l.item.id), 'each in its own block');
      const last = right.find(s => s.item.id === lines[lines.length - 1].item.id);
      const mixed = Rules.check(story, lines.map((_, i) => (i ? wrong : last)).slice(0, lines.length));
      assert.strictEqual(mixed.done, lines.length === 1);
      if (lines.length > 1) assert.deepStrictEqual([mixed.places[0], mixed.places[lines.length - 1]], [null, last], 'a right slip stays in its own block');
    });
  }
}

// Guessing: four wrong in a row, and a right answer starts again.
{
  const g = Rules.createGuesses();
  assert.deepStrictEqual([g.wrong(), g.wrong(), g.wrong()], ['again', 'again', 'last']);
  g.right();
  assert.deepStrictEqual([g.wrong(), g.wrong(), g.wrong(), g.wrong()], ['again', 'again', 'last', 'out']);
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
  ctx.BoohaTalkHouseRooms = Rooms;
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
  const letter = { group: 'test', lines: [{ id: 'line', text: 'News' }] };
  let mailboxWorks = false, mailboxWrites = 0;
  ctx.BoohaTalkTimeStore = { saveRoomNews: (room, key, news) => {
    assert.strictEqual(room, 'hallway'); assert.strictEqual(key, first); assert.strictEqual(news, letter);
    mailboxWrites++;
    return mailboxWorks;
  } };
  assert.strictEqual(S.completeRoom('hallway', first, letter), false);
  assert.strictEqual(S.isLit('hallway'), false, 'a failed letter cannot complete the room');
  mailboxWorks = true;
  ctx.BoohaSaveFile.patchDeep = () => false;
  assert.strictEqual(S.completeRoom('hallway', first, letter), false, 'a failed lamp save can also be retried');
  ctx.BoohaSaveFile.patchDeep = write;
  assert.strictEqual(S.completeRoom('hallway', first, letter), true);
  assert.strictEqual(S.isLit('hallway'), true);
  assert.strictEqual(mailboxWrites, 3);
  // Once it is saved, the room goes into Talk Time's weekly summary, before one push.
  const order = [];
  ctx.BoohaSync = { checkpoint: () => order.push('push') };
  ctx.BoohaTalkTimeStore.recordRoom = (room, key) => order.push([room, key, S.isLit(room)]);
  delete save.meta.talkHouse.hallway;
  ctx.BoohaSaveFile.patchDeep = () => false;
  assert.strictEqual(S.completeRoom('hallway', first, letter), false);
  assert.deepStrictEqual(order, [], 'a room that is not saved is not counted');
  ctx.BoohaSaveFile.patchDeep = write;
  assert.strictEqual(S.completeRoom('hallway', first, letter), true);
  assert.deepStrictEqual(order, [['hallway', first, true], 'push']);
  delete ctx.BoohaSync; delete ctx.BoohaTalkTimeStore.recordRoom; mailboxWrites = 3;
  // The attic opens when the other four are lit, and closes again on Sunday.
  assert.strictEqual(S.atticOpen(), false);
  S.markLit('hallway'); assert.strictEqual(S.atticOpen(), false);
  S.markLit('living-room');
  assert.deepStrictEqual([S.atticOpen(), S.allLit()], [true, false]);
  week = '2027-01-10|january-w2';
  assert.strictEqual(S.completeRoom('hallway', first, letter), true);
  assert.strictEqual(mailboxWrites, 3, 'stale letters are not retried into the new week');
  assert.strictEqual(S.atticOpen(), false);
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
const part = (from, to) => { const a = play.indexOf(from), b = play.indexOf(to, a); assert.ok(a > 0 && b > a, from); return play.slice(a, b); };
// The week travels with the task: chosen when the news starts, used by the save.
assert.match(play, /stories, week: week\.key,/);
assert.match(play, /lightRoom\(roomId, mine, week, lamp \+ 1, news\)/);
assert.match(play, /lightRoom\(roomId, mine, week, 0\)/);
assert.ok(!/weekKey\(\)/.test(part('async function lightRoom', '/* ── The attic')), 'the save never reads the week again');
// Every gramophone can be started without a pointer.
assert.match(page, /<button id="th-gramophone"[^>]*aria-label="[^"]+"/);
assert.match(play, /\$\('th-gramophone'\)\.addEventListener\('click', listen\)/);
const slipCode = part('async function tapSlip', '// One lamp for each step');
assert.ok(!/playLine|playRecord|speak\(/.test(slipCode), 'in the rooms, tapping slips never plays a voice');
// Nothing is answered before it is heard, and nothing is tapped while it plays.
assert.match(play, /const free = \(\) => !calm && !acting && !table\.playing\(\) && !H\.busy\(\);/);
assert.match(slipCode, /if \(!free\(\) \|\| !task \|\| task\.phase !== 'build' \|\| !task\.heard\) return;/);
assert.match(slipCode, /setHeard\(false\);/, 'a wrong answer has to listen again');
assert.match(play, /\$\('th-stop'\)[^\n]*!table\.playing\(\)/);
// The attic: Next and Done exist only after the voice has finished.
assert.match(part('async function speak', 'function ask('), /if \(!whole\) \{ if \(task\.need\) say\('replay'\); return; \}/);
['tapOption', 'next', 'finishMine'].forEach(f => assert.match(part(`function ${f}(`, '\n  }'), /if \(!free\(\) \|\| !task/, f));
assert.match(part('function next(', '\n  }'), /ask\(task\.places\.map\(p => p\.item\), 0, \(\) => \{\s*task\.phase = 'ready';/, 'Done waits for the whole news');
assert.match(part('async function finishMine', '\n  }'), /task\.phase !== 'ready'/);

// The gramophone keeps text fallback usable, while its completion callback
// receives only the clips that really played to their end.
const playSource = read('js/talk-house-play.js');
const extract = (from, to) => playSource.slice(playSource.indexOf(from), playSource.indexOf(to, playSource.indexOf(from)));
(async () => {
  let heard, ended = null, paused = 0;
  const noop = () => {};
  const voice = {
    play: () => Promise.resolve(), pause: () => { paused += 1; },
    onended: null, onerror: null,
  };
  const listeners = {}, context = {
    table: Rules.createTurntable(noop, noop), voice, cancelLine: null,
    Talk: { clipUrl: item => item.id }, CLIP_MS: 9000, GAP_MS: 320,
    setTimeout, clearTimeout, setInterval, clearInterval,
    wait: async () => {}, markPlace: noop, say: noop,
    document: { hidden: false, addEventListener: (name, fn) => { listeners[name] = fn; } },
    window: { addEventListener: (name, fn) => { listeners[name] = fn; } },
  };
  const api = vm.runInNewContext(extract('function playLine(', '/* ── Words on screen') + '\n({ playRecord, stopVoice })', context);
  const first = { id: 'first', text: 'first' }, second = { id: 'second', text: 'second' };
  const record = api.playRecord([first, second]);
  voice.onended();
  await new Promise(resolve => setImmediate(resolve));
  voice.onerror();
  heard = await record;
  assert.deepStrictEqual([...heard], [first], 'a text fallback is not a completed listen');
  assert.ok(paused > 0, 'failed audio is stopped');

  const interrupted = api.playRecord([second]);
  ended = voice.onended;
  context.document.hidden = true;
  listeners.visibilitychange();
  assert.strictEqual(await interrupted, null);
  assert.strictEqual(voice.onended, null);
  ended();
  assert.strictEqual(context.table.playing(), false);
  assert.strictEqual(await api.playRecord([first]), null, 'hidden pages cannot begin a record');
  context.document.hidden = false;
  const resumed = api.playRecord([first]);
  voice.onended();
  assert.deepStrictEqual([...(await resumed)], [first], 'a visible page can replay the record');

  const option = extract('async function tapOption(', 'function next(');
  assert.match(option, /if \(heard\.includes\(slip\.item\)\) \{ try \{ Store\.recordListen/);
  assert.match(extract('async function speak(', 'function ask('), /task\.then\(whole\)/);
})().then(() => {
  console.log('Talk Time House tasks passed: one, two, three lines on the real news, guessing, topic turns, the gramophone rest, Angry Booha, the attic last, and the weekly save.');
}).catch(error => { console.error(error); process.exitCode = 1; });
