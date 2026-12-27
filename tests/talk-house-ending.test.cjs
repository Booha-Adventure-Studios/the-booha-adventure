#!/usr/bin/env node
'use strict';

// Talk Time House ending: when it is due, when it counts, and the mailbox.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const tick = () => new Promise(r => setImmediate(r));

function world(search) {
  let week = 'w1', clock = 0;
  const session = {};
  let full = false;
  const save = { meta: {} }, listeners = {}, shows = [], voices = [];
  const node = tag => {
    const classes = new Set();
    const n = { tagName: tag, children: [], className: '', dataset: {}, style: {}, attrs: {}, on: {},
      setAttribute(k, v) { n.attrs[k] = v; }, addEventListener(t, f) { n.on[t] = f; }, focus() {}, remove() { n.gone = true; },
      appendChild(c) { n.children.push(c); return c; }, all() { return n.children.flatMap(c => [c, ...c.all()]); },
      querySelector: sel => n.all().find(c => c.tagName === sel) || null, querySelectorAll: () => [],
      classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c), toggle: (c, on) => on ? classes.add(c) : classes.delete(c) } };
    return n;
  };
  const body = node('body');
  const house = { id: 'talkHouse', ix: 984, iy: 298, iw: 88, openSrc: 'house.webp' };
  const window = {
    location: { search: search || '' },
    CALENDAR: { getCurrentCurriculumWeek: () => ({ occurrenceKey: week, weekStart: '2027-01-03', weekEnd: '2027-01-09' }), getTodayKey: () => '2027-01-05' },
    BoohaSaveFile: { load: () => save, patchDeep: (s, k, o) => { if (full) return false; save[s][k] = Object.assign(save[s][k] || {}, o); return true; } },
    localStorage: { d: { booha_userid: 'u1' }, getItem(k) { return this.d[k] || null; }, setItem(k, v) { this.d[k] = v; } },
    sessionStorage: { getItem: k => session[k] || null, setItem: (k, v) => { session[k] = v; }, removeItem: k => { delete session[k]; } },
    BoohaMazeEntrances: { ENTRANCES: [house], isShown: () => true },
    BoohaTalkHouseShow: { play(o) { let end; const done = new Promise(r => { end = r; }); const s = { o, done, stop: () => end('stopped'), end: () => end('done') }; shows.push(s); return s; } },
  };
  window.window = window;
  const document = { hidden: false, body, head: node('head'), createElement: node, addEventListener(t, f) { listeners[t] = f; } };
  const ctx = Object.assign(window, { document, URLSearchParams, console, setTimeout, clearTimeout, Date: Object.assign(function () { return new Date(); }, { now: () => clock }),
    Image: class { set src(_) { setImmediate(() => this.onload()); } }, Audio: class { constructor() { voices.push(this); this.paused = true; } play() { this.paused = false; return Promise.resolve(); } pause() { this.paused = true; } } });
  ctx.Date = class extends Date { static now() { return clock; } };
  vm.createContext(ctx);
  ['js/talk-house-rooms.js', 'js/talk-house-save.js', 'js/core/talk-time-store.js', 'js/talk-house-ending.js'].forEach(f => vm.runInContext(read(f), ctx, { filename: f }));
  let E = ctx.BoohaTalkHouseEnding;
  const reload = () => { body.children.forEach(c => { c.gone = true; }); vm.runInContext(read('js/talk-house-ending.js'), ctx); E = ctx.BoohaTalkHouseEnding; };
  const frame = calm => { clock += 2000; E.tick(calm !== false, (x, y) => ({ x, y }), 1, false); };
  const popup = () => body.children.filter(c => !c.gone).pop();
  return { reload, session, setFull: v => { full = v; }, ctx, get E() { return E; }, S: ctx.BoohaTalkHouseSave, save, shows, voices, frame, popup, document, listeners, setWeek: w => { week = w; clock += 2000; } };
}

(async () => {
  const w = world();
  const rooms = Object.keys(w.ctx.BoohaTalkHouseRooms.ROOMS);
  assert.strictEqual(rooms.length, 5);
  rooms.slice(0, 4).forEach(r => w.S.markLit(r));
  w.frame(); await tick(); w.frame();
  assert.ok(!w.popup(), 'four rooms: nothing happens');
  assert.strictEqual(w.E.art(), null, 'and the house looks as usual');
  assert.strictEqual(w.E.arrive(), false, 'the usual door popup opens');

  w.S.markLit(rooms[4]);
  w.frame(false); await tick(); w.frame(false);
  assert.ok(!w.popup(), 'not while the maze is busy');
  w.frame(); await tick(); await tick(); w.frame();
  assert.ok(w.popup() && w.E.isBusy(), 'all five: something is wrong with the house');
  w.popup().querySelector('button').on.click();
  assert.strictEqual(w.shows.length, 1);
  assert.strictEqual(w.E.art().src, null, 'the maze draws no house while the show has it');
  // Leaving halfway does not count.
  w.document.hidden = true; w.listeners.visibilitychange(); await tick(); w.document.hidden = false;
  assert.strictEqual(w.S.isGone(), false);
  w.frame();
  w.popup().querySelector('button').on.click();
  w.shows[1].end(); await tick();
  assert.strictEqual(w.S.isGone(), true, 'counted when it finishes');
  assert.match(w.E.art().src, /mailbox/);
  w.frame(); assert.ok(!w.popup(), 'once a week');
  assert.strictEqual(w.E.arrive(), true); assert.ok(w.popup(), 'the mailbox opens'); w.E.close();
  w.setWeek('w2');
  assert.strictEqual(w.E.state(), 'house', 'back on Sunday, dark again');
  assert.strictEqual(w.S.allLit(), false);

  // The save fails after the show: no second show, the mailbox comes, and only
  // the save is tried again, also after the maze is loaded afresh.
  {
    const f = world();
    rooms.forEach(r => f.S.markLit(r));
    f.frame(); await tick(); await tick(); f.frame();
    f.popup().querySelector('button').on.click();
    f.setFull(true);
    f.shows[0].end(); await tick();
    assert.match(f.E.art().src, /mailbox/, 'the mailbox comes all the same');
    f.frame();
    const text = () => f.popup().all().map(c => c.textContent || '').join(' ');
    assert.match(text(), /Not saved yet/);
    f.popup().querySelector('button').on.click();
    assert.match(text(), /tell your teacher/);
    f.E.close(); f.frame();
    assert.ok(!f.popup(), 'asked once, not over and over');
    f.reload(); f.frame();
    assert.strictEqual(f.E.state(), 'gone', 'a fresh page does not offer the show again');
    assert.match(text(), /Not saved yet/);
    f.setFull(false);
    f.popup().querySelector('button').on.click();
    assert.match(text(), /Saved!/);
    assert.strictEqual(f.save.meta.talkHouse.gone, 'w1');
    assert.strictEqual(Object.keys(f.session).length, 0);
    assert.strictEqual(f.shows.length, 1);
    // A quiet retry on the next visit needs no popup.
    const q = world(); q.session['booha_talk_house_gone_pending:u1'] = 'w1'; q.frame();
    assert.ok(!q.popup()); assert.strictEqual(q.save.meta.talkHouse.gone, 'w1');
    // Left over from last week: the new week's house is there as usual.
    const o = world(); o.session['booha_talk_house_gone_pending:u1'] = 'w0';
    assert.strictEqual(o.E.state(), 'house');
  }

  // An old popup and an already-started show cannot finish the new week.
  {
    const old = world();
    rooms.forEach(r => old.S.markLit(r));
    old.frame(); await tick(); await tick(); old.frame();
    const ok = old.popup().querySelector('button');
    old.setWeek('w2');
    ok.on.click();
    assert.strictEqual(old.shows.length, 0);
    assert.strictEqual(old.S.isGone(), false);
    assert.strictEqual(old.E.state(), 'house');

    rooms.forEach(r => old.S.markLit(r));
    old.frame(); await tick(); old.frame();
    old.popup().querySelector('button').on.click();
    assert.strictEqual(old.shows.length, 1);
    old.setWeek('w3');
    old.shows[0].end(); await tick();
    assert.strictEqual(old.S.isGone(), false);
    assert.strictEqual(old.E.state(), 'house');
    assert.strictEqual(old.S.markGone('w2'), false);
  }

  // Pending endings are private to the signed-in student, even within a tab.
  {
    const shared = world();
    rooms.forEach(r => shared.S.markLit(r));
    shared.setFull(true);
    assert.strictEqual(shared.S.markGone(), false);
    assert.strictEqual(shared.session['booha_talk_house_gone_pending:u1'], 'w1');
    shared.setFull(false);
    shared.ctx.localStorage.d.booha_userid = 'u2';
    shared.ctx.BoohaSaveFile.load = () => ({ meta: {} });
    assert.strictEqual(shared.S.gonePending(), null);
    assert.strictEqual(shared.E.state(), 'house');
    shared.session.booha_talk_house_gone_pending = 'w1';
    assert.strictEqual(shared.S.isGone(), false, 'unowned legacy markers are ignored');
    shared.ctx.localStorage.d.booha_userid = 'u1';
    assert.strictEqual(shared.S.gonePending(), 'w1');
    shared.ctx.localStorage.d.booha_userid = '';
    assert.strictEqual(shared.S.markGone(), false, 'no identity means no ending save');
  }

  // The address that only watches the show saves nothing.
  const p = world('?talk-house=ending');
  p.frame(); await tick(); await tick(); p.frame();
  p.popup().querySelector('button').on.click(); p.shows[0].end(); await tick();
  assert.strictEqual(JSON.stringify(p.save.meta), '{}');
  assert.match(p.E.art().src, /mailbox/);

  // Room news: this week only, and never "saved news" or practice.
  const store = w.ctx.BoohaTalkTimeStore, news = { group: 'ate', lines: [{ id: 'a', text: 'I ate ramen.' }] };
  assert.strictEqual(store.saveRoomNews('kitchen', 'w2', news), true);
  store.saveRoomNews('study', 'w2', news);
  assert.deepStrictEqual(Object.keys(store.roomNews('w2')), ['kitchen', 'study']);
  assert.strictEqual(Object.keys(store.roomNews('w3')).length, 0);
  assert.strictEqual(store.saveRoomNews('kitchen', 'w1', { group: 'ate', lines: [{ id: 'old', text: 'Old.' }] }), false, "last week's late news is ignored");
  assert.deepStrictEqual(Object.keys(store.roomNews('w2')), ['kitchen', 'study'], "and this week's letters stay");
  assert.strictEqual(store.roomNews('w2').kitchen.lines[0].id, 'a');
  const sum = store.weekSummary();
  assert.strictEqual(sum.prepared, false); assert.strictEqual(sum.practiceDays, 0);
  w.setWeek('w3');
  store.saveRoomNews('attic', 'w3', news);
  assert.deepStrictEqual(Object.keys(store.roomNews('w3')), ['attic'], 'a new week starts empty');

  // My record: opened from the mailbox, their own news only, newest first.
  {
    const r = world(), S = r.ctx.BoohaTalkTimeStore;
    r.ctx.CALENDAR.getTodayKey = d => d.toISOString().slice(0, 10);
    const texts = () => r.popup().all().map(c => c.textContent || '');
    const press = t => r.popup().all().find(c => c.tagName === 'button' && (c.textContent || '').includes(t));
    r.S.markGone(); r.E.arrive();
    assert.ok(!press('My record'), 'nothing kept yet: no button');
    S.saveNews({ group: 'ate', lines: [{ id: 'a', text: 'I ate ramen.' }] }, '2026-12-22T03:00:00Z');
    S.saveNews({ group: 'went', lines: [{ id: 'b', text: 'I went to the park.' }] }, '2027-01-05T03:00:00Z');
    S.saveRoomNews('kitchen', 'w1', { group: 'ate', lines: [{ id: 'k', text: 'Heard in the kitchen.' }] });
    r.E.arrive();
    press('My record').on.click();
    const all = texts();
    assert.ok(all.indexOf('I went to the park.') < all.indexOf('I ate ramen.') && all.includes('I went to the park.'));
    assert.ok(all.includes('Dec 22 ') && all.includes('12月22日'));
    assert.ok(!all.includes('Heard in the kitchen.'), 'news they only listened to is not theirs');
    press('Back').on.click();
    assert.ok(texts().includes('Heard in the kitchen.'), 'back at the mailbox');
  }

  // Mailbox practice records completed clips only and stops when hidden.
  {
    const m = world(), S = m.ctx.BoohaTalkTimeStore;
    const first = { id: 'first', text: 'First line' }, second = { id: 'second', text: 'Second line' };
    m.ctx.BoohaTalkTime = { loadContent: async () => ({ groups: [{ main: [first, second] }] }), clipUrl: item => item.id, ruby: text => text };
    const timers = new Map();
    let seq = 0;
    m.ctx.setTimeout = (fn, ms) => { const id = ++seq; timers.set(id, { fn, ms }); return id; };
    m.ctx.clearTimeout = id => timers.delete(id);
    const delay = ms => {
      const next = [...timers].find(([, timer]) => timer.ms === ms);
      assert.ok(next, `scheduled ${ms}ms delay`);
      timers.delete(next[0]); next[1].fn();
    };
    S.saveRoomNews('kitchen', 'w1', { group: 'ate', lines: [first, second] });
    m.S.markGone();
    m.E.arrive();
    const button = m.popup().all().find(c => c.className === 'th-letter-play');
    button.on.click(); await tick();
    const voice = m.voices[0];
    assert.strictEqual(voice.src, 'first');
    voice.onended(); await tick();
    assert.strictEqual(S.ledger().days[0].listens, 1);
    delay(320); await tick();
    assert.strictEqual(voice.src, 'second');
    voice.onerror(); await tick();
    assert.strictEqual(S.ledger().days[0].listens, 1, 'errors do not count');
    delay(900); await tick(); delay(320); await tick(); delay(1200);
    assert.strictEqual(button.classList.contains('is-on'), false);
    button.on.click(); await tick();
    const staleEnd = voice.onended;
    m.document.hidden = true; m.listeners.visibilitychange(); await tick();
    assert.strictEqual(voice.paused, true);
    assert.strictEqual(button.classList.contains('is-on'), false);
    staleEnd(); await tick();
    assert.strictEqual(S.ledger().days[0].listens, 1, 'an interrupted clip cannot count later');
    m.document.hidden = false; m.listeners.visibilitychange();
    button.on.click(); await tick();
    assert.strictEqual(voice.src, 'first', 'the student can restart the letter');
    m.E.close(); await tick();
    assert.strictEqual(voice.paused, true);
  }

  // Taps: the whole mailbox picture works, and nothing beside it is stolen.
  {
    const m = world(); rooms.forEach(r => m.S.markLit(r));
    assert.strictEqual(m.E.distance(1010, 336), null, 'no mailbox yet');
    m.S.markGone();
    m.ctx.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
    m.setWeek('w1');
    vm.runInContext(read('js/core/maze-world-entrances.js'), m.ctx);
    const hit = (x, y) => { const e = m.ctx.BoohaMazeEntrances.hitAt(x, y); return e && e.id; };
    [[1010, 336], [980, 280], [972, 312], [1040, 290], [1010, 396], [990, 396]].forEach(([x, y]) => assert.strictEqual(hit(x, y), 'talkHouse', `${x},${y} is on the mailbox`));
    assert.strictEqual(m.ctx.BoohaMazeEntrances.distanceTo(m.ctx.BoohaMazeEntrances.ENTRANCES.find(e => e.id === 'talkHouse'), 980, 280), 0);
    assert.strictEqual(hit(1246, 676), null, 'the Next Week lantern keeps its own spot');
    assert.strictEqual(hit(925, 300), null);
    assert.strictEqual(hit(794, 303), 'millersburg');
  }

  // Eight seconds, in order, and nothing on the canvas lets a tap through.
  const show = read('js/talk-house-show.js');
  const window = {}; vm.runInNewContext(show, { window });
  const { T, LENGTH } = window.BoohaTalkHouseShow;
  assert.strictEqual(LENGTH, 8);
  const times = [T.up, T.flex, T.spin, T.squeeze, T.pop, T.drop, T.land, LENGTH];
  times.reduce((a, b) => { assert.ok(b > a); return b; }, 0);
  assert.match(show, /\['pointerdown', 'touchstart', 'touchmove', 'click', 'wheel'\]/);
  const maze = read('maze.html');
  ['js/core/talk-time-store.js', 'js/talk-house-rooms.js', 'js/talk-house-save.js', 'js/talk-house-show.js', 'js/talk-house-ending.js']
    .reduce((from, f) => { const at = maze.indexOf(`./${f}"`); assert.ok(at > from, f); return at; }, maze.indexOf('maze-world-entrances.js"'));
  console.log('Talk Time House ending passed: due when five rooms are lit, counts only when finished, once a week, mailbox until Sunday, room news kept apart.');
})().catch(err => { console.error(err); process.exit(1); });
