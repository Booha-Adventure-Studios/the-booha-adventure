#!/usr/bin/env node
'use strict';
// Marietta's daydreams: js/grimmerglen-stories.js, js/grimmerglen-sound.js, js/grimmerglen-acts.js, js/grimmerglen-tasks.js, js/grimmerglen-maker.js, js/grimmerglen-daydream.js and how js/grimmerglen.js uses them.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const at = f => path.join(__dirname, '..', f), read = f => fs.readFileSync(at(f), 'utf8');

const w = {}; w.window = w; vm.createContext(w); vm.runInContext(read('js/grimmerglen-stories.js'), w);
const { MEMORIES, LINES, clips, clip } = w.GrimmerglenStories, words = t => t.split(' ').length, rising = a => a.every((v, i) => !i || v > a[i - 1]);
const play = read('js/grimmerglen-daydream.js'), sound = read('js/grimmerglen-sound.js'), world = read('js/grimmerglen.js'), css = read('theme/grimmerglen-daydream.css');
vm.runInContext(read('js/grimmerglen-acts.js'), w); vm.runInContext(read('js/grimmerglen-tasks.js'), w); const acts = read('js/grimmerglen-acts.js');
assert.strictEqual(new Set(Object.values(MEMORIES).map(m => m.phrase)).size, Object.keys(MEMORIES).length, 'each memory has its own phrase of the tune');

for (const [id, m] of Object.entries(MEMORIES)) {
  assert.ok(m.saved.length === 2 && /[ぁ-ん]/.test(m.saved[1]) && fs.existsSync(at(`assets/img/grimmerglen/${m.room}.webp`)), id);
  assert.ok(!!m.search !== !!m.task && (!m.task || typeof w.GrimmerglenTasks[m.task] === 'function'), `${id}: a word search or a small task`);
  assert.ok(m.others.length === 2 && m.others.every(o => MEMORIES[o] && o !== id), `${id}: two wrong places`);
  for (const level of ['starter', 'case', 'deep']) {
    const { ACT, WHOLE } = w.GrimmerglenActs[id]({ level, $: () => ({}), sp: {} });
    const d = m[level], name = `${id} ${level}`;
    if (level === 'starter') assert.strictEqual(d.clueAt.length, words(d.clue), `${name}: a time for each word of the clue`);
    assert.strictEqual(d.steps.length, 2);
    d.steps.forEach(s => {
      const word = /\[(.+?)\]/.exec(s.t)[1]; assert.ok(s.ja && rising(s.lost) && rising(s.full), name);
      assert.strictEqual(s.lost.length, words(s.t), `${name}: ${s.t}`); assert.strictEqual(s.full.length, words(s.t), `${name}: ${s.t}`); assert.strictEqual(s.silly.length, 2);
      [word, ...s.also, ...s.silly].forEach(x => assert.strictEqual(typeof ACT[x.toLowerCase()], 'function', `${name}: something happens for "${x}"`));
    });
    assert.strictEqual(typeof WHOLE[level], 'function');
    if (level === 'starter') { const said = d.whole.t.toLowerCase().replace(/[^a-z' ]/g, '').split(' '); assert.strictEqual(d.whole.type.length, 2); d.whole.type.forEach(x => assert.ok(said.filter(y => y === x).length === 1 && x.length <= 5, `${name}: "${x}" is short and once in the sentence`)); }
    [d.whole, d.thanks].forEach(s => { assert.strictEqual(s.at.length, words(s.t), `${name}: ${s.t}`); assert.ok(rising(s.at)); });
    if (m.task || level !== 'deep') { assert.strictEqual(d.whole.parts.reduce((a, b) => a + b), words(d.whole.t), `${name}: the pieces make the sentence`); assert.ok(d.whole.parts.length === 5 || (m.task && d.whole.parts.length === 4), name); }
    assert.strictEqual(new Set(clips(id, level)).size, Object.keys(LINES).length + 7); assert.ok(clips(id, level).every(c => /^[a-z]+\/[a-z0-9-]+$/.test(c)), 'names as in the bucket');
  }
}
assert.strictEqual(clip('yes-1'), 'react/yes-1'); assert.strictEqual(clip('follow'), 'guide/follow'); assert.strictEqual(clip('ticket/starter-clue'), 'ticket/starter-clue');

// every picture it names is there
[...play.matchAll(/M_\('(\w+)'\)/g)].forEach(m => assert.ok(fs.existsSync(at(`assets/img/grimmerglen/marietta/marietta_${m[1]}.webp`)), m[1]));
[...play.matchAll(/THING\('(\w+)'\)/g)].forEach(m => assert.ok(fs.existsSync(at(`assets/img/grimmerglen/collectibles/${m[1]}.webp`)), m[1]));
[...['uhibon', 'columbus', 'october', 'jamariko', 'chillicothe', 'gorogui', 'takachika'].flatMap(x => [`grimmerglen/friends/${x}_dance_a`, `grimmerglen/friends/${x}_dance_b`]), ...['uhibon', 'columbus', 'october_moriyama', 'jamariko', 'chillicothe'].flatMap(x => [`wanderers/${x}-1`, `wanderers/${x}-2`]), 'grimmerglen/friends/shoe', 'grimmerglen/friends/chillicothe_sleep', 'grimmerglen/friends/chillicothe_wake', 'drifters/bryan_harper-1', 'utsuroba/room_05'].forEach(f => assert.ok(fs.existsSync(at(`assets/img/${f}.webp`)), f));

// the page loads the parts in order
const page = read('grimmerglen.html'), order = ['booha-sfx', 'grimmerglen-data', 'booha-keys', 'core/media-config', 'grimmerglen-stories', 'grimmerglen-sound', 'grimmerglen-acts', 'grimmerglen-tasks', 'grimmerglen-maker', 'grimmerglen-daydream', 'grimmerglen'].map(f => page.indexOf(`src="js/${f}.js"`));
assert.ok(order.every((v, i) => v > 0 && (!i || v > order[i - 1])), 'script order'); assert.ok(page.includes('theme/grimmerglen-daydream.css'));

// the Daydream maker: every word can be typed, heard and seen
vm.runInContext(read('js/grimmerglen-maker.js'), w);
{
  const { ROOMS, WHO, DID, WHERE, free, text, good } = w.GrimmerglenMaker, src = read('js/grimmerglen-maker.js'), rooms = Object.keys(WHERE);
  assert.deepStrictEqual([Object.keys(WHO).length, Object.keys(DID).length, rooms.length], [9, 10, 14]);
  Object.keys(DID).forEach(d => assert.ok(new RegExp(`async ${d}\\(\\{`).test(src) && /^[a-z]+$/.test(d) && !DID[d][3].includes(d) && /[ぁ-んァ-ン]/.test(DID[d][1] + DID[d][2]), d));
  rooms.forEach(p => { const [say, ja, also, falls] = WHERE[p]; assert.ok(/^[a-z ]+$/.test(say) && /[ぁ-んァ-ン]/.test(ja) && !also.includes(say) && also.every(x => /^[a-z ]+$/.test(x)), p); assert.ok(fs.existsSync(at(`assets/img/grimmerglen/places/${p}.webp`)), p); assert.ok(new RegExp(`\\b${falls}: (svg|THING)\\(`).test(play), `${p}: ${falls} is a picture`); });
  assert.strictEqual(text({ w: 'marietta', d: 'flew', p: '07' }), 'I flew with the teddy bears.'); assert.ok(!good({ w: 'bryan', d: 'flew', p: '07' }) && !good(null));
  const one = n => ({ w: 'booha', d: 'sang', p: '10', n }), full = Object.fromEntries(ROOMS.map((r, i) => [r, one(i === 2 ? 1 : 10 + i)]));
  assert.strictEqual(free({}), 'room_10'); assert.strictEqual(free({ room_10: one(1) }), 'room_11'); assert.strictEqual(free(full), 'room_12', 'all full: the oldest makes way');
  ['make-open', 'make-who', 'make-did', 'make-where', 'make-keep', 'see'].forEach(x => assert.ok(LINES[x], x)); assert.strictEqual(clip('see'), 'react/see'); assert.strictEqual(clip('make-who'), 'guide/make-who');
  assert.ok(/\.talking \.mk,.*\.talking \.row button,.*pointer-events: none/.test(css), 'its buttons rest while she speaks, too');
  const open = world.slice(world.indexOf('  function keptDaydreams()'), world.indexOf('  function openDaydreamMaker('));
  const may = tiers => new Function('readGrimmerglenWeekly', 'window', 'daydreamOff', `${open}; return mayMakeDaydreams();`)(() => ({ tierProgress: tiers }), w, false), back = n => ({ objects: Object.fromEntries(Array.from({ length: n }, (_, i) => ['m' + i, { found: 3 }])) });
  assert.ok(!may({}) && !may({ start: back(1) }) && may({ start: back(2) }) && may({ start: back(1), deep: back(1) }), 'it opens with two memories back');
}

// her voice is never cut
(async () => {
  const src = sound.slice(sound.indexOf('  let speaking = null'), sound.indexOf('  function shape(name, b)')); let now = 0; const timers = [], begun = [];
  const make = new Function('root', 'S', 'performance', 'setTimeout', 'start', 'FILES', 'shape', `let duck = 1; ${src}; return { say, talking };`);
  const s = make({ GrimmerglenStories: w.GrimmerglenStories }, { buffer: () => ({ duration: 2 }) }, { now: () => now }, (f, ms) => timers.push([now + ms, f]), name => { begun.push([name, now]); return { stop() { begun.push(['stop ' + name, now]); } }; }, false, () => {});
  const run = async to => { for (;;) { timers.sort((a, b) => a[0] - b[0]); if (!timers.length || timers[0][0] > to) break; const [t, f] = timers.shift(); now = t; f(); await Promise.resolve(); } now = to; };
  let first = 0, second = 0; s.say('hello').done.then(() => { first = now; }); await run(500); assert.ok(s.talking());
  s.say('wibble').done.then(() => { second = now; }); await run(9000); assert.ok(!s.talking());
  assert.deepStrictEqual(begun, [['v hello', 0], ['v wibble', 2140]], 'the second line waits for the first, and nothing is stopped'); assert.ok(first >= 2000 && second >= 4140);
  assert.ok(!/hush/.test(sound + play), 'there is no way to silence her');
  assert.ok(/\$\('back'\)\.onclick = \(\) => \{ if \(busyShow \|\| Sound\.talking\(\)\) return;/.test(play), 'Back waits');
  assert.ok(/\.talking \.side,.*\.talking \.hint,.*\.talking \.tile,.*pointer-events: none/.test(css), 'the buttons rest while she speaks');
  assert.ok(/world\.whole\) return;/.test(read('js/core/intro-player.js')) && /sting: 'grimmerglen', whole: true/.test(read('js/core/intro-config.js')), 'the intro is played to its end');

  // the world: daydreams come first, and their things are not in the rooms
  const target = world.slice(world.indexOf('  function isDaydream(type)'), world.indexOf('  function writeGrimmerglenCarriedObject('));
  const next = (found, saved, off) => { let kept = saved; return new Function('DATA', 'window', 'getSelectedGrimmerglenTierProgress', 'getGrimmerglenObjectsProgress', 'writeGrimmerglenTierProgress', `let daydreamOff = ${!!off}, activeTargetTypeCache = null, activeTargetTypeCacheTier = null; ${target}; return getActiveGrimmerglenTargetType();`)(
    { objectTypes: ['banner', 'ticket', 'ball'] }, { GrimmerglenDaydream: { has: t => t === 'ticket' } }, () => ({ tier: 'start', progress: { activeTargetType: kept } }), () => ({ banner: { found: found[0] }, ticket: { found: found[1] }, ball: { found: found[2] } }), p => { kept = p.activeTargetType; }); };
  assert.strictEqual(next([0, 0, 0], null), 'ticket'); assert.strictEqual(next([0, 0, 0], 'ball'), 'ticket', 'a memory not begun yet makes way'); assert.strictEqual(next([0, 0, 1], 'ball'), 'ball', 'one half done is finished first');
  assert.ok(['banner', 'ball'].includes(next([0, 3, 0], null))); assert.strictEqual(next([0, 0, 0], 'ball', true), 'ball', 'without her voice the older way goes on');
  assert.ok(/placement\.room !== roomId \|\| isDaydream\(type\)\) return;/.test(world), 'nothing of a daydream lies in the rooms');
  assert.strictEqual((play.match(/o\.onStep\(\)/g) || []).length, 3, 'a step is saved for each lost word (one place in the code) and for the last sentence, tapped or typed');
  assert.ok(/window\.GrimmerglenStories\?\.MEMORIES/.test(world) && /gone\.includes\(i\)/.test(sound) && /tone\(/.test(acts + sound), 'lost phrases are left out of the tune');
  console.log('grimmerglen-daydream: ok');
})().catch(error => { console.error(error); process.exitCode = 1; });
