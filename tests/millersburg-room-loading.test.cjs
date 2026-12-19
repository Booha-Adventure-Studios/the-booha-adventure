#!/usr/bin/env node
'use strict';

// Millersburg room loading: a room change waits inside the fade for the next
// room's image to decode, with one 1.6 s deadline for the whole move (default
// fallback included); a bilingual line shows only after 300 ms; a timed-out
// room fills in late only while she is still there; a newer move always wins.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const loadClassicScript = require('./helpers/load-classic-script.cjs');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const L = loadClassicScript(path.join(ROOT, 'js/millersburg-room-loading.js'));

// ── Fake clock and images ────────────────────────────────────────────────
function makeClock() {
  let now = 0;
  let seq = 0;
  const timers = new Map();
  const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
  return {
    setTimeout(fn, ms) { const id = ++seq; timers.set(id, { at: now + (ms || 0), fn }); return id; },
    clearTimeout(id) { timers.delete(id); },
    get now() { return now; },
    flush,
    async advance(ms) {
      const end = now + ms;
      for (;;) {
        await flush();
        const due = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = end;
      await flush();
    },
  };
}
function makeImages() {
  const images = new Map();
  const get = src => {
    if (!images.has(src)) {
      let resolve;
      let reject;
      const decoded = new Promise((res, rej) => { resolve = res; reject = rej; });
      decoded.catch(() => {});
      images.set(src, {
        src, complete: false, naturalWidth: 0,
        getAttribute: () => src,
        decode: () => decoded,
        ok() { this.complete = true; this.naturalWidth = 1536; resolve(); },
        fail() { this.complete = true; reject(new Error('404')); },
      });
    }
    return images.get(src);
  };
  return { get, images };
}

(async () => {
  // ── Lines: a trip names the place, a step names the arrow she tapped ───
  assert.deepStrictEqual(L.lineFor('town', 'farm', 'up'), { en: 'Walking to the farm…', jp: 'のうじょうへ むかっているよ…' });
  assert.strictEqual(L.lineFor('farm', 'town', 'down').en, 'Walking back to town…');
  assert.strictEqual(L.lineFor('farm', 'corn', 'up').en, 'Walking to the cornfield…');
  assert.strictEqual(L.lineFor('corn', 'farm', 'down').en, 'Walking back to the farm…');
  for (const dir of ['up', 'down', 'left', 'right']) {
    assert.strictEqual(L.lineFor('town', 'town', dir).en, `Heading ${dir}…`, `within an area: ${dir}`);
  }
  assert.strictEqual(L.lineFor('town', 'town', null), null, 'no direction, no line');
  assert.strictEqual(L.lineFor('town', 'farm', undefined), null);
  for (const line of [...Object.values(L.AREA_LINES), ...Object.values(L.STEP_LINES)]) {
    assert.ok(line.en && line.jp && !/—/.test(line.en + line.jp), 'every line has both languages and no em dashes');
  }
  assert.strictEqual(L.DEADLINE_MS, 1600, 'matches the room-transition readiness timeout');
  assert.strictEqual(L.LINE_AFTER_MS, 300);
  assert.ok(read('PERFORMANCE-BUDGETS.md').includes('| Room-transition delay | 1.6 s readiness timeout |'));

  // ── prepare(): ready, fallback, failed, timeout ─────────────────────────
  const W = 'assets/img/seasonal/winter/millersburg/room_02.webp';
  const D = 'assets/img/millersburg/room_02.webp';
  async function run(script) {
    const clock = makeClock();
    const imgs = makeImages();
    let result = null;
    L.prepare(W, D, { getImage: imgs.get, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout })
      .then(r => { result = r; });
    await script(imgs, clock);
    await clock.flush();
    return { result, clock };
  }
  let r = await run(async imgs => { imgs.get(W).ok(); });
  assert.deepStrictEqual(r.result, { src: W, status: 'ready' });

  r = await run(async (imgs, clock) => { imgs.get(W).fail(); await clock.flush(); imgs.get(D).ok(); });
  assert.deepStrictEqual(r.result, { src: D, status: 'fallback' }, 'a failed seasonal room tries the default at once');

  r = await run(async (imgs, clock) => { imgs.get(W).fail(); await clock.flush(); imgs.get(D).fail(); });
  assert.deepStrictEqual(r.result, { src: D, status: 'failed' });

  r = await run(async (imgs, clock) => { await clock.advance(1600); });
  assert.deepStrictEqual(r.result, { src: W, status: 'timeout' }, 'nothing ready by 1.6 s: open with the room she wanted');

  r = await run(async (imgs, clock) => {
    imgs.get(W).fail();
    await clock.advance(1600);              // the default is still loading
    imgs.get(D).ok();                       // too late for the deadline, but it can fill in
  });
  assert.deepStrictEqual(r.result, { src: D, status: 'timeout' },
    'one deadline for the whole move; once the seasonal room failed, the default is what fills in late');

  // An image that already failed (cached broken) goes straight to the default.
  {
    const clock = makeClock();
    const broken = { complete: true, naturalWidth: 0, getAttribute: () => W, decode: () => new Promise(() => {}) };
    const good = { complete: true, naturalWidth: 1536, getAttribute: () => D, decode: () => Promise.resolve() };
    let res = null;
    L.prepare(W, D, { getImage: src => (src === W ? broken : good), setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout })
      .then(x => { res = x; });
    await clock.flush();
    assert.deepStrictEqual(res, { src: D, status: 'fallback' });
  }
  // Browsers without decode(): load and error events.
  {
    const listeners = {};
    const img = { complete: false, naturalWidth: 0, getAttribute: () => W, addEventListener: (t, fn) => { listeners[t] = fn; } };
    let ok = false;
    L.whenDecoded(img).then(() => { ok = true; });
    listeners.load();
    await Promise.resolve();
    assert.ok(ok, 'load resolves without decode()');
  }

  // ── The page's enterRoom, run with stand-ins ────────────────────────────
  const js = read('js/millersburg.js');
  const start = js.indexOf('  const LOAD = window.BoohaMillersburgRoomLoading || null;');
  const end = js.indexOf('\n  function placeExits()', start);
  assert.ok(start > 0 && end > start, 'enterRoom block must be found');
  function page() {
    const clock = makeClock();
    const imgs = makeImages();
    const el = id => {
      if (!el.cache[id]) {
        el.cache[id] = {
          id, hidden: id === 'mb-room-loading', src: '', texts: {},
          classList: { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); } },
          querySelector(sel) { return (this.texts[sel] = this.texts[sel] || { textContent: '' }); },
        };
      }
      return el.cache[id];
    };
    el.cache = {};
    const rooms = {
      room_01: 'town', room_02: 'town', room_04: 'town', room_05: 'town', room_06: 'town', room_07: 'farm',
    };
    const R = {
      START: 'room_01',
      isRoom: id => Object.prototype.hasOwnProperty.call(rooms, id),
      areaOf: id => rooms[id] || 'town',
      neighbours: () => [],
      failed: new Set(),
      roomArtFailed(id) { this.failed.add(id); return true; },
      ART: {
        room: id => (R.failed.has(id) ? `assets/img/millersburg/${id}.webp` : `assets/img/seasonal/winter/millersburg/${id}.webp`),
        defaultRoom: id => `assets/img/millersburg/${id}.webp`,
      },
    };
    const context = {
      // The real module, with its deadline on the fake clock.
      window: { BoohaMillersburgRoomLoading: { ...L,
        prepare: (src, fallback, opts) => L.prepare(src, fallback, { ...opts, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout }) } },
      $: el, R, image: imgs.get, FADE_MS: 220,
      AREA_NAMES: { town: 'Town', farm: 'Farm' },
      S: { saveRoom() {} }, keepRooms() {}, show() {}, placeExits() {}, viewBounds: () => ({}),
      W: { createWalker: () => ({}), arrive() {}, spawnPoint: () => ({}) },
      walker: null, placed: false, rollWanderer() {}, startWander() {}, clampToFloor: () => ({}), exitPoints: () => [],
      leaving: false, roomId: 'room_01',
      setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout,
      requestAnimationFrame: fn => fn(), Promise,
    };
    vm.createContext(context);
    vm.runInContext(`${js.slice(start, end)}\nthis.enterRoom = enterRoom;`, context);
    return { context, clock, imgs, el };
  }
  const bg = p => p.el('mb-room-bg').src;
  const line = p => p.el('mb-room-loading');

  // A warmed room: swaps as the fade ends; the line never shows.
  {
    const p = page();
    p.imgs.get('assets/img/seasonal/winter/millersburg/room_02.webp').ok();
    p.context.enterRoom('room_02', true, 'right');
    await p.clock.advance(219);
    assert.strictEqual(bg(p), '', 'nothing swaps before the fade is black');
    await p.clock.advance(1);
    assert.strictEqual(bg(p), 'assets/img/seasonal/winter/millersburg/room_02.webp');
    assert.strictEqual(line(p).hidden, true, 'a warmed room never shows the line');
    assert.ok(!p.el('mb-fade').classList.set.has('on'), 'the fade lifts');
  }
  // A slow room: the line after 300 ms, then the room as soon as it decodes.
  {
    const p = page();
    p.context.enterRoom('room_07', true, 'up');
    await p.clock.advance(299);
    assert.strictEqual(line(p).hidden, true);
    await p.clock.advance(1);
    assert.strictEqual(line(p).hidden, false, 'the line shows after 300 ms');
    assert.strictEqual(line(p).texts['.mb-room-loading-en'].textContent, 'Walking to the farm…', 'a trip names the place');
    assert.strictEqual(line(p).texts['.mb-room-loading-jp'].textContent, 'のうじょうへ むかっているよ…');
    p.imgs.get('assets/img/seasonal/winter/millersburg/room_07.webp').ok();
    await p.clock.advance(1);
    assert.strictEqual(bg(p), 'assets/img/seasonal/winter/millersburg/room_07.webp');
    assert.strictEqual(line(p).hidden, true, 'the line goes with the fade');
  }
  // A failed seasonal room: the default, and the room is marked for the overlays.
  {
    const p = page();
    p.context.enterRoom('room_04', true, 'up');
    p.imgs.get('assets/img/seasonal/winter/millersburg/room_04.webp').fail();
    await p.clock.flush();
    p.imgs.get('assets/img/millersburg/room_04.webp').ok();
    await p.clock.advance(220);
    assert.strictEqual(bg(p), 'assets/img/millersburg/room_04.webp');
    assert.ok(p.context.R.failed.has('room_04'), 'marked so the quiz and power screens use the default');
  }
  // Nothing by 1.6 s: the room opens with the room she wanted (it fills in late).
  {
    const p = page();
    p.context.enterRoom('room_05', true, 'left');
    await p.clock.advance(1600);
    assert.strictEqual(bg(p), 'assets/img/seasonal/winter/millersburg/room_05.webp');
    assert.strictEqual(line(p).texts['.mb-room-loading-en'].textContent, 'Heading left…', 'a step names the arrow she tapped');
    assert.strictEqual(line(p).hidden, true);
  }
  // A newer move wins: the older room never paints over it.
  {
    const p = page();
    p.context.enterRoom('room_02', true, 'right');
    p.context.enterRoom('room_06', true, 'up');
    p.imgs.get('assets/img/seasonal/winter/millersburg/room_06.webp').ok();
    await p.clock.advance(220);
    assert.strictEqual(bg(p), 'assets/img/seasonal/winter/millersburg/room_06.webp');
    p.imgs.get('assets/img/seasonal/winter/millersburg/room_02.webp').ok();
    await p.clock.advance(2000);
    assert.strictEqual(bg(p), 'assets/img/seasonal/winter/millersburg/room_06.webp', 'the slow older room does not paint');
    assert.strictEqual(p.context.roomId, 'room_06');
  }
  // The seasonal room fails and its default is still loading at 1.6 s: the
  // default fills in (never the broken seasonal file), and the room is marked.
  {
    const p = page();
    p.context.enterRoom('room_05', true, 'right');
    p.imgs.get('assets/img/seasonal/winter/millersburg/room_05.webp').fail();
    await p.clock.advance(1600);
    assert.strictEqual(bg(p), 'assets/img/millersburg/room_05.webp', 'known-broken art is not asked for again');
    assert.ok(p.context.R.failed.has('room_05'));
  }
  // First room of a visit (no fade): it waits behind the startup screen until
  // decoded, and the returned promise settles only once the room is shown.
  {
    const p = page();
    let shown = false;
    p.context.enterRoom('room_02', false).then(() => { shown = true; });
    await p.clock.advance(500);
    assert.strictEqual(bg(p), '', 'the first room is not shown before it decodes');
    assert.strictEqual(shown, false);
    p.imgs.get('assets/img/seasonal/winter/millersburg/room_02.webp').ok();
    await p.clock.flush();
    assert.strictEqual(bg(p), 'assets/img/seasonal/winter/millersburg/room_02.webp');
    assert.strictEqual(shown, true, 'the promise settles once the room is shown');
    assert.strictEqual(line(p).hidden, true, 'no line on the first room: the startup screen covers it');
  }
  {
    const p = page();
    let shown = false;
    p.context.enterRoom('room_04', false).then(() => { shown = true; });
    await p.clock.advance(1600);
    assert.strictEqual(bg(p), 'assets/img/seasonal/winter/millersburg/room_04.webp', 'cold entry has the same 1.6 s deadline');
    assert.strictEqual(shown, true);
  }
  // No direction (back from a fight): no line, even when slow.
  {
    const p = page();
    p.context.enterRoom('room_02', true);
    await p.clock.advance(1000);
    assert.strictEqual(line(p).hidden, true, 'no direction, no line');
  }

  // ── Page wiring ─────────────────────────────────────────────────────────
  const html = read('millersburg.html');
  const at = f => html.indexOf(`<script src="./${f}"></script>`);
  assert.ok(at('js/millersburg-rooms.js') > 0 && at('js/millersburg-room-loading.js') > at('js/millersburg-rooms.js')
    && at('js/millersburg.js') > at('js/millersburg-room-loading.js'), 'loading module loads between the rooms and the page script');
  assert.ok(/<div id="mb-room-loading" class="mb-room-loading" hidden aria-live="polite">/.test(html), 'the line starts hidden and is announced');
  // Every id on the page is unique, so the startup screen (#mb-loading) and
  // the room line (#mb-room-loading) can never be confused by a lookup.
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
  assert.deepStrictEqual(dupes, [], `duplicate ids on millersburg.html: ${dupes.join(', ')}`);
  assert.ok(ids.includes('mb-loading') && ids.includes('mb-room-loading'), 'both loading elements exist');
  const startup = html.slice(html.indexOf('<section id="mb-loading"'), html.indexOf('</section>', html.indexOf('<section id="mb-loading"')));
  assert.ok(!startup.includes('mb-room-loading'), 'the startup screen does not hold the room line');
  const roomSection = html.slice(html.indexOf('<section id="mb-room"'), html.indexOf('</section>', html.indexOf('<section id="mb-room"')));
  assert.ok(roomSection.includes('class="mb-room-loading-en"') && roomSection.includes('class="mb-room-loading-jp"'),
    'the room line holds both text lines');
  const pageJs = read('js/millersburg.js');
  assert.ok(pageJs.includes("$('mb-room-loading')") && !pageJs.includes("$('mb-loading')"), 'the page looks up the room line by its own id');
  assert.ok(/\.then\(\(\) => enterRoom\(saved\.lastRoom \|\| R\.START, false\)\)\s*\.then\(maybeWelcome\)/.test(pageJs),
    "October's welcome waits for the first room");
  const css = read('theme/millersburg.css');
  assert.ok(css.includes('.mb-room-loading[hidden] { display: none; }'), 'hidden wins over the flex layout');
  assert.ok(/\.mb-room-loading \{[^}]*z-index: 2001;/.test(css), 'the line sits over the fade (2000)');
  assert.ok(/prefers-reduced-motion: reduce[\s\S]*, \.mb-room-loading \{ animation: none !important; \}/.test(css),
    'reduced motion: the line appears without fading in');
  for (const f of ['js/millersburg-room-loading.js']) {
    const src = read(f);
    assert(!src.includes('—'), `${f}: no em dashes`);
    assert(!/\p{Extended_Pictographic}/u.test(src), `${f}: no emoji`);
  }

  console.log('Millersburg room loading passed: lines, ready/fallback/failed/timeout, one deadline (default kept once fallback starts), line after 300 ms, late fill-in, newer move wins, cold entry waits behind the startup screen, unique ids, page wiring.');
})().catch(err => { console.error(err); process.exit(1); });
