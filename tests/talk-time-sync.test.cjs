#!/usr/bin/env node
'use strict';

// Talk Time's weekly summary, all the way to the server: the real save file,
// sync client, Talk Time store and house save run on pretend devices against
// a pretend server that follows the same revision rules as Wix.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const scripts = ['js/calendar.js', 'js/core/adventure-core.js', 'js/core/save-file.js', 'js/sync-client.js',
  'js/core/talk-time-store.js', 'js/talk-house-rooms.js', 'js/talk-house-save.js', 'js/ui/talk-time-profile.js']
  .map(f => new vm.Script(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f }));
class CustomEvt extends Event { constructor(type, init = {}) { super(type, init); this.detail = init.detail; } }
const turn = async () => { for (let i = 0; i < 25; i++) await new Promise(r => setImmediate(r)); };
const clone = v => JSON.parse(JSON.stringify(v));

function server() {
  const s = { row: { data: null, revision: 0 }, archived: [], pushes: 0, mode: 'ok' };
  s.answer = (url, body) => {
    if (s.mode === 'down') throw new Error('network');
    const reply = v => ({ json: () => Promise.resolve(clone(v)) });
    if (/push/i.test(url)) {
      s.pushes += 1;
      if (body.baseRevision !== s.row.revision) return reply({ ok: false, reason: 'REVISION_CONFLICT', remote: s.row });
      s.row = { data: body.data, revision: s.row.revision + 1 };
      // The save arrived, but the answer never got back to the device.
      if (s.mode === 'lost answer') { s.mode = 'ok'; throw new Error('connection dropped'); }
      return reply({ ok: true, revision: s.row.revision });
    }
    if (/archive/i.test(url)) { s.archived.push(body.data); return reply({ ok: true, archiveId: 'a1', remote: s.row }); }
    return reply({ ok: true, adventure: s.row });
  };
  return s;
}

// One page opened on a device. kept = that device's storage.
async function open(kept, cloud, at, { online = true } = {}) {
  let now = Date.parse(at), timers = [], full = false, seq = 0;
  const store = bag => ({
    getItem: k => (k in bag ? bag[k] : null),
    setItem: (k, v) => { if (full && /^booha_(save|talk)/.test(k)) throw new Error('QuotaExceededError'); bag[k] = String(v); },
    removeItem: k => { delete bag[k]; }, key: i => Object.keys(bag)[i], get length() { return Object.keys(bag).length; },
  });
  const el = () => ({ style: {}, dataset: {}, appendChild() {}, remove() {}, setAttribute() {}, addEventListener() {}, querySelector: () => el(), classList: { add() {}, remove() {} } });
  const document = new EventTarget();
  Object.assign(document, { readyState: 'complete', visibilityState: 'visible', body: el(), head: el(), documentElement: el(),
    createElement: el, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] });
  class Clock extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  const w = new EventTarget();
  let reloaded = false, failed = 0;
  document.addEventListener('booha:saveFailed', () => { failed += 1; });
  Object.assign(w, {
    document, localStorage: store(kept), sessionStorage: store({}), Event, CustomEvent: CustomEvt, Date: Clock, Intl, URLSearchParams, AbortController,
    navigator: { onLine: online, locks: { request: (_, __, work) => work() } },
    location: { pathname: '/talk-time-house.html', search: '', reload() { reloaded = true; } },
    setTimeout: (fn, ms) => { timers.push({ id: ++seq, fn, at: now + (ms || 0) }); return seq; },
    clearTimeout: id => { timers = timers.filter(t => t.id !== id); },
    setInterval: () => 0, clearInterval() {},
    fetch: async (url, o) => { if (!online) throw new Error('offline'); return cloud.answer(url, JSON.parse(o.body)); },
    console: { log() {}, warn() {}, error() {} }, BOOHA_IDENTITY_READY: true,
  });
  w.window = w;
  kept.booha_userid = 'student-1'; kept.booha_token = 'pretend';
  vm.createContext(w);
  scripts.forEach(s => s.runInContext(w));
  await turn();
  document.dispatchEvent(new Event('booha:identityReady'));
  await turn();
  if (!w.BOOHA_READY) w.BoohaAdventure.init();
  await turn();
  return {
    w, T: w.BoohaTalkTimeStore, H: w.BoohaTalkHouseSave, sync: w.BoohaSync,
    setFull: v => { full = v; }, failed: () => failed, reloaded: () => reloaded,
    week: () => { const m = w.BoohaSaveFile.load().meta.talkWeek; return m ? clone(m) : null; },
    // Let time pass: timers run in order, with the network in between.
    async wait(ms) {
      const end = now + ms;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        if (!timers.length || timers[0].at > end) break;
        const t = timers.shift(); now = Math.max(now, t.at); t.fn(); await turn();
      }
      now = end;
    },
  };
}

const W1 = '2027-01-03|january-w1';
const news = { group: 'ate', lines: [{ id: 'ate-main-i-ate-ramen', text: 'I ate ramen.' }] };
const onServer = c => (c.row.data && c.row.data.meta.talkWeek ? c.row.data.meta.talkWeek[W1] : null);

(async () => {
  // 1. The usual way: a finished room goes up at once.
  {
    const cloud = server(), ipad = {};
    const p = await open(ipad, cloud, '2027-01-04T18:00:00+09:00');
    assert.strictEqual(p.H.weekKey(), W1);
    assert.strictEqual(p.H.completeRoom('kitchen', W1, news), true);
    await turn();
    assert.deepStrictEqual(onServer(cloud), { d: ['2027-01-04'], r: ['kitchen'], n: 0 });
    assert(!/ramen|ate-main|"ate"/.test(JSON.stringify(cloud.row.data)), 'the news stays on the device');

    // The same room again, that day and the next: one room, one day each.
    const writes = cloud.pushes;
    p.H.completeRoom('kitchen', W1, news);
    await p.wait(30000);
    assert.strictEqual(cloud.pushes, writes, 'nothing new, nothing sent');
    assert.deepStrictEqual(onServer(cloud), { d: ['2027-01-04'], r: ['kitchen'], n: 0 });
    assert.strictEqual(p.T.weekSummary().practiceDays, 1);
    assert.strictEqual(p.w.TALK_TIME_PROFILE.linesFor(p.T.weekSummary())[0][1], 'Practice this week: 1 day');
    const q = await open(ipad, cloud, '2027-01-05T18:00:00+09:00');
    q.H.completeRoom('kitchen', W1, news);
    await turn();
    assert.deepStrictEqual(onServer(cloud), { d: ['2027-01-04', '2027-01-05'], r: ['kitchen'], n: 0 });
    assert.strictEqual(q.T.weekSummary().practiceDays, 2, 'the student sees the same number as the teacher');
  }

  // 2. The device cannot write. The app says so; the summary goes up later.
  {
    const cloud = server(), ipad = {};
    const p = await open(ipad, cloud, '2027-01-04T18:00:00+09:00');
    p.T.recordEdit();
    await p.wait(13000);
    p.setFull(true);
    assert.strictEqual(p.H.completeRoom('study', W1, news), false, 'the room asks to be saved again');
    assert.strictEqual(p.T.saveNews(news), null, 'news that was not kept is not counted');
    p.setFull(false);
    assert.strictEqual(p.H.completeRoom('study', W1, news), true);
    await p.wait(13000);
    assert.deepStrictEqual(onServer(cloud), { d: ['2027-01-04'], r: ['study'], n: 0 });

    // Only the synced save fails: the banner shows, and the next visit repairs it.
    const q = await open(ipad, cloud, '2027-01-06T18:00:00+09:00');
    const real = q.w.localStorage.setItem;
    q.w.localStorage.setItem = (k, v) => { if (/^booha_save/.test(k)) throw new Error('QuotaExceededError'); real(k, v); };
    assert.strictEqual(q.T.recordListen('ate-main-i-ate-ramen'), true);
    assert(q.T.saveNews(news));
    assert(q.failed() > 0, 'the "can\'t save right now" banner is asked for');
    assert.deepStrictEqual(q.week()[W1].d, ['2027-01-04']);
    const r = await open(ipad, cloud, '2027-01-07T18:00:00+09:00');
    await r.wait(13000);
    assert.deepStrictEqual(onServer(cloud), { d: ['2027-01-04', '2027-01-06'], r: ['study'], n: 1 });
  }

  // 3. The connection fails. It keeps trying, and a closed page is caught up next time.
  {
    const cloud = server(), ipad = {};
    const p = await open(ipad, cloud, '2027-01-04T18:00:00+09:00');
    cloud.mode = 'down';
    p.H.completeRoom('kitchen', W1, news);
    await p.wait(40000);
    assert.strictEqual(onServer(cloud), null);
    cloud.mode = 'ok';
    await p.wait(13000);
    assert.deepStrictEqual(onServer(cloud), { d: ['2027-01-04'], r: ['kitchen'], n: 0 }, 'sent by itself once the network is back');

    cloud.mode = 'down';
    p.H.completeRoom('study', W1, news);
    await turn();                                                   // the page is closed here
    cloud.mode = 'ok';
    await open(ipad, cloud, '2027-01-05T18:00:00+09:00');
    assert.deepStrictEqual(onServer(cloud).r, ['kitchen', 'study'], 'sent at the next visit');

    // Played with no connection at all.
    const off = await open(ipad, cloud, '2027-01-06T18:00:00+09:00', { online: false });
    off.T.recordEdit(); off.T.saveNews(news);
    await open(ipad, cloud, '2027-01-07T18:00:00+09:00');
    assert.deepStrictEqual(onServer(cloud), { d: ['2027-01-04', '2027-01-06'], r: ['kitchen', 'study'], n: 1 });

    // Saved on the server, but the answer is lost: nothing is counted twice.
    const l = await open(ipad, cloud, '2027-01-08T18:00:00+09:00');
    cloud.mode = 'lost answer';
    l.T.recordEdit(); l.T.saveNews(news);
    await l.wait(60000);
    assert.deepStrictEqual(onServer(cloud), { d: ['2027-01-04', '2027-01-06', '2027-01-08'], r: ['kitchen', 'study'], n: 2 });
  }

  // 4. Two devices, one after the other: both count.
  {
    const cloud = server(), ipad = {}, phone = {};
    const a = await open(ipad, cloud, '2027-01-04T18:00:00+09:00');
    a.H.completeRoom('kitchen', W1, news); a.T.saveNews(news); await a.wait(13000);
    const b = await open(phone, cloud, '2027-01-05T18:00:00+09:00');
    b.H.completeRoom('study', W1, news); b.T.saveNews(news); await b.wait(13000);
    assert.deepStrictEqual(onServer(cloud), { d: ['2027-01-04', '2027-01-05'], r: ['kitchen', 'study'], n: 2 });
  }

  // 5. Two devices at odds: the iPad practised offline, and the phone saved
  //    first. The online save wins, then the iPad puts its own days back.
  for (const how of ['at the next visit', 'while the page is open']) {
    const cloud = server(), ipad = {}, phone = {};
    const first = await open(ipad, cloud, '2027-01-03T18:00:00+09:00');
    first.T.recordEdit(); await first.wait(13000);
    let a;
    if (how === 'at the next visit') {
      a = await open(ipad, cloud, '2027-01-04T18:00:00+09:00', { online: false });
      a.H.completeRoom('kitchen', W1, news); a.T.saveNews(news);
    } else a = await open(ipad, cloud, '2027-01-04T18:00:00+09:00');
    const b = await open(phone, cloud, '2027-01-05T18:00:00+09:00');
    b.H.completeRoom('study', W1, news); await b.wait(13000);
    if (how !== 'at the next visit') {
      a.H.completeRoom('kitchen', W1, news); a.T.saveNews(news);
      await a.wait(13000);
      assert(a.reloaded(), 'the page starts again with the online save');
    }
    const again = await open(ipad, cloud, '2027-01-06T18:00:00+09:00');
    await again.wait(13000);
    const got = onServer(cloud);
    assert.deepStrictEqual({ d: [...got.d].sort(), r: [...got.r].sort(), n: got.n },
      { d: ['2027-01-03', '2027-01-04', '2027-01-05'], r: ['kitchen', 'study'], n: 1 }, how);
    assert(cloud.archived.length > 0, 'the replaced copy was archived first');
    // Settled: nothing more to send, on either device.
    const quiet = cloud.pushes;
    await (await open(ipad, cloud, '2027-01-06T19:00:00+09:00')).wait(30000);
    await (await open(phone, cloud, '2027-01-06T20:00:00+09:00')).wait(30000);
    assert.strictEqual(cloud.pushes, quiet, 'no back and forth');
  }

  // 6. A shared iPad: one student's summary never reaches another's save.
  {
    const cloud = server(), ipad = {};
    const a = await open(ipad, cloud, '2027-01-04T18:00:00+09:00');
    a.T.recordEdit();
    ipad.booha_userid = 'student-2';
    a.T.recordListen('ate-main-i-ate-ramen');
    const saves = Object.keys(ipad).filter(k => /^booha_save:v3:/.test(k)).sort();
    assert.deepStrictEqual(saves.map(k => JSON.parse(ipad[k]).meta.talkWeek[W1].d.length), [1, 1]);
    assert.strictEqual(JSON.parse(ipad['booha_talk_time:v1:student-2']).weeks[W1].d.length, 1);
  }

  console.log('Talk Time sync passed: failed saves, interrupted syncs, lost answers, offline play, two devices, repeated rooms and shared iPads.');
})().catch(e => { console.error(e); process.exit(1); });
