#!/usr/bin/env node
'use strict';
// js/muenba-hunt.js: finding a ghost by ear, the heart on the way home, help for a player who hears nothing.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const data = {}; vm.runInNewContext(read('js/muenba-data.js'), { window: data });
const rooms = data.MUENBA_DATA.rooms, stories = {}; vm.runInNewContext(read('js/muenba-stories.js'), { window: stories, globalThis: stories });

function walk(o = {}) {
  let time = 1000, tick = null; const played = [];
  const el = () => ({ style: {}, dataset: {}, append(...c) { this.kids = c; }, get firstChild() { return this.kids[0]; }, get lastChild() { return this.kids[this.kids.length - 1]; } });
  const sound = what => (x, level, pan) => { played.push({ what: what === 'call' ? 'voice' : typeof x === 'string' ? x : x.folder, level, pan, time }); return o.silent ? 0 : what === 'call' ? 2.5 : x === 'thump' ? .7 : 3; };
  const win = { document: { hidden: false, createElement: el, head: { appendChild() {} }, body: { append() {} } }, performance: { now: () => time }, setInterval: f => { tick = f; }, MuenbaStories: stories.MuenbaStories,
    MuenbaMusic: { beat: () => 4.5 }, MuenbaCatchSound: { cry: sound('cry'), calls: sound('call'), has: () => true, awakeNow: () => !o.muted } };
  win.window = win; vm.runInNewContext(read('js/muenba-hunt.js'), { window: win, Math, Number, Object, setTimeout });
  const w = { room: 'room_01', me: { x: 768, y: 512 }, map: { room_04: { id: 'twiddle' } }, target: 'twiddle', ghost: null, carrying: false, hiding: false, open: true, ...o };
  win.MuenbaHunt.start({ rooms, map: () => w.map, here: () => w.room, me: () => w.me, ghost: () => w.ghost, hiding: () => w.hiding, target: () => w.target, carrying: () => w.carrying, open: () => w.open, heart: () => w.carrying });
  return { w, H: win.MuenbaHunt, played, run(ms) { for (let t = 0; t < ms; t += 60) { time += 60; tick(); } return played.splice(0); } };
}
const loudest = list => Math.max(0, ...list.filter(p => ['twiddle', 'voice'].includes(p.what)).map(p => p.level));

// From every room the loudest path is one that leads to her.
for (const to of ['room_04', 'room_13']) for (const room of Object.keys(rooms)) {
  if (room === to) continue;
  const t = walk({ room, map: { [to]: { id: 'twiddle' } } }), found = [];
  for (const e of rooms[room].exits) { t.w.me = { x: 768 + (e.x - 768) * .8, y: 512 + (e.y - 512) * .8 }; t.run(6000); found.push([loudest(t.run(12000)), e.to]); }
  found.sort((a, b) => b[0] - a[0]);
  assert.ok(t.H.state().good.includes(found[0][1]), `${room} to ${to}: ${JSON.stringify(found)}`);
}
{ // Nearer rooms are louder, the side is right, and her voice comes too.
  const at = room => { const t = walk({ room }); return t.run(20000); };
  assert.ok(loudest(at('room_03')) > loudest(at('room_01')));
  const heard = at('room_01'); assert.ok(heard.every(p => p.pan > .3), 'she is to the right'); assert.ok(heard.some(p => p.what === 'voice'));
}
{ // A Jerk in the next room is heard at the path, not from the middle.
  const t = walk({ target: null, map: { room_02: { id: 'jerk_1' } } });
  assert.strictEqual(t.run(9000).length, 0); t.w.me = { x: 1060, y: 490 }; assert.ok(t.run(4000).some(p => p.what === 'breath' && p.pan > .2));
  t.w.open = false; assert.strictEqual(t.run(9000).length, 0, 'silent behind a window');
}
{ // Lost for a while, or hearing nothing: the right path glows, and only that one.
  const t = walk(), exit = to => rooms.room_01.exits.find(e => e.to === to);
  t.run(20000); assert.ok(!t.H.glow(exit('room_02'))); t.run(12000); assert.ok(t.H.glow(exit('room_02')) && !t.H.glow(exit('room_06')));
  t.w.room = 'room_02'; t.run(1000); assert.ok(!t.H.glow({ to: 'room_03' }), 'closer: listen again');
  const m = walk({ muted: true }); m.run(7000); assert.ok(m.H.glow(exit('room_02')));
}
{ // The heart: only on the way home, and faster when something is near.
  const beats = list => list.filter(p => p.what === 'thump').length, ghost = { x: 800, y: 520, screaming: true, ghost: { id: 'jerk_1' } };
  assert.strictEqual(beats(walk().run(10000)), 0);
  const calm = beats(walk({ carrying: true, target: null }).run(10000)), close = beats(walk({ carrying: true, target: null, ghost }).run(10000));
  assert.ok(calm >= 8 && calm <= 11, `${calm}`); assert.ok(close > calm * 1.9, `${close}`);
}
{ // The dark hides a quiet ghost far away, never an angry one.
  const { H } = walk(); assert.ok(H.seen({ x: 0, y: 0 }, 700, 0) < .1); assert.strictEqual(H.seen({ x: 0, y: 0 }, 250, 0), 1); assert.strictEqual(H.seen({ x: 0, y: 0, screaming: true }, 700, 0), 1);
}
const world = read('js/muenba.js');
assert.ok(world.includes('HUNT?.beating() ? 0 :'), 'the band is silent while the heart beats'); assert.ok(/activeOnly: true/.test(world.slice(world.indexOf('HUNT.start('))), 'nobody calls before Nuppi has asked');
console.log('muenba-hunt: ok');
