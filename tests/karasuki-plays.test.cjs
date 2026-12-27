#!/usr/bin/env node
'use strict';
/* Plays the real Karasuki page in headless Chrome and looks at the painted
   pixels, so Booha can't go missing while every other test still passes.
   Chrome's own DevTools Protocol, like browser-smoke.test.cjs: no library.

   The page runs on a clock this test moves by hand (CLOCK). That way a slow
   device is simply a clock with long steps, the same on every computer.
   PROBE lets the test see inside js/karasuki.js. It is added to the copy the
   browser gets; the file itself is never changed. */
const assert = require('assert');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const WIDE = [1180, 820], TALL = [820, 1180];

const PROBE = `
window.__K = { state, stage, canvas, ctx, transitionTo, openWandererPop, openDoor, anyModalOpen, MEET, DOORS, NPP,
  get wanderers() { return activeWanderers; }, get tier() { return perfTier; } };
`;

const CLOCK = `(() => {
  let now = 1000, id = 1; const timers = new Map(), frames = new Map();
  performance.now = () => now;
  window.setTimeout = (f, ms = 0, ...a) => { timers.set(id, { f, a, at: now + (+ms || 0) }); return id++; };
  window.setInterval = (f, ms = 0, ...a) => { timers.set(id, { f, a, at: now + (+ms || 0), every: Math.max(1, +ms || 1) }); return id++; };
  window.clearTimeout = window.clearInterval = i => { timers.delete(i); };
  window.requestAnimationFrame = f => { frames.set(id, f); return id++; };
  window.cancelAnimationFrame = i => { frames.delete(i); };
  const port = new MessageChannel(), waiting = []; port.port1.onmessage = () => waiting.shift()();
  const breathe = () => new Promise(done => { waiting.push(done); port.port2.postMessage(0); });
  // Runs n frames, ms apart. each() is asked after every frame.
  window.__run = async (n, ms, each) => {
    for (let k = 0; k < n; k++) {
      now += ms;
      for (const [i, t] of [...timers].filter(e => e[1].at <= now).sort((a, b) => a[1].at - b[1].at)) {
        if (!timers.has(i)) continue;
        if (t.every) t.at = now + t.every; else timers.delete(i);
        t.f(...t.a);
      }
      if (!window.__away) { const due = [...frames.values()]; frames.clear(); due.forEach(f => f(now)); }
      if (each) each();
      await breathe();
    }
  };
  window.__now = () => now;
})();`;

// Asked in the page. ink: how much of a small square of the character canvas is painted, 0 to 1.
const HELPERS = `
window.ink = (x, y, half) => {
  const K = __K, k = K.canvas.width / 1536, d = K.ctx.getImageData((x - half) * k, (y - half) * k, half * 2 * k, half * 2 * k).data;
  let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 150) n++;
  return n / (d.length / 4);
};
window.booha = () => ink(__K.state.x, __K.state.y, 16) > 0.4;
// Whoever hides (Jacki, Whistler, Mikachan), flickers, or has just stepped (Mouhitome) is left out while he does.
window.missing = () => __K.wanderers.filter(w => w.revealDone && !(w.move && (w.move.alpha < 0.9 || w.move.sink > 0.05 || __now() - (w.move.hopAt || -999) < 250))
  && ink(w.rx, w.ry, w.size * 0.5) < 0.2).map(w => w.name);
window.forest = () => {
  const c = document.getElementById('kara-atmos'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 40) if (d[i] > 0) return true;      // even the faintest mist: a wiped canvas is all 0
  return false;
};
window.all = () => ({ booha: booha(), missing: missing(), forest: forest() });
window.tap = (x, y) => {
  const r = __K.stage.getBoundingClientRect();
  __K.stage.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + x / 1536 * r.width, clientY: r.top + y / 1024 * r.height }));
};
// The page's own way into a room, then until his entry has finished.
window.goTo = async (room, ms) => {
  __K.transitionTo({ to: room, spawn: 'default', dir: null });
  for (let i = 0; i < 200; i++) {
    await __run(3, ms); await fetch('manifest.json');
    if (!__K.state.transitioning && __K.state.roomId === room && __K.wanderers.every(w => w.images[0] && w.images[0].complete)) break;
  }
  await __run(Math.ceil(2600 / ms), ms);
};
window.leave = async away => {
  window.__away = away;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => away });
  document.dispatchEvent(new Event('visibilitychange'));
};
`;

const sleep = ms => new Promise(done => setTimeout(done, ms));
function findChrome() {
  const known = [process.env.CHROME_BIN, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean).find(file => fs.existsSync(file));
  if (known) return known;
  for (const name of ['google-chrome', 'chromium', 'chromium-browser']) {
    try { return execFileSync('which', [name], { encoding: 'utf8' }).trim(); } catch (_) { /* try the next */ }
  }
  throw new Error('Chrome/Chromium not found; set CHROME_BIN to run this test');
}
const freePort = () => new Promise((done, fail) => {
  const s = net.createServer(); s.once('error', fail);
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); });
});
const said = (child, words) => new Promise((done, fail) => {
  let text = ''; const timer = setTimeout(() => fail(new Error(`Timed out waiting for ${words}\n${text}`)), 15000);
  const hear = part => { text += part; const m = text.match(words); if (m) { clearTimeout(timer); done(m); } };
  child.stdout.on('data', hear); child.stderr.on('data', hear);
});
const stop = child => new Promise(done => {
  if (child.exitCode !== null) { done(); return; }
  const timer = setTimeout(() => child.kill('SIGKILL'), 2000);
  child.once('exit', () => { clearTimeout(timer); done(); });
  child.kill('SIGTERM');
});

async function main() {
  const [port, tools] = [await freePort(), await freePort()], home = fs.mkdtempSync(path.join(os.tmpdir(), 'booha-karasuki-plays-'));
  const server = spawn(process.execPath, [path.join(__dirname, 'serve-preview.cjs')], { cwd: ROOT, env: { ...process.env, JUKU_PREVIEW_PORT: String(port) } });
  const chrome = spawn(findChrome(), ['--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    '--disable-dev-shm-usage', `--remote-debugging-port=${tools}`, `--user-data-dir=${home}`, 'about:blank']);
  let socket;
  try {
    await Promise.all([said(server, /Booha preview:/), said(chrome, /DevTools listening/)]);
    const page = (await (await fetch(`http://127.0.0.1:${tools}/json/list`)).json()).find(t => t.type === 'page');
    socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((done, fail) => { socket.addEventListener('open', done, { once: true }); socket.addEventListener('error', fail, { once: true }); });
    let id = 0; const asked = new Map(), errors = [];
    const send = (method, params = {}) => new Promise((done, fail) => { asked.set(++id, { done, fail }); socket.send(JSON.stringify({ id, method, params })); });
    const probed = Buffer.from((s => { const at = s.lastIndexOf('})();'); return s.slice(0, at) + PROBE + s.slice(at); })(fs.readFileSync(path.join(ROOT, 'js/karasuki.js'), 'utf8'))).toString('base64');
    socket.addEventListener('message', event => {
      const m = JSON.parse(String(event.data));
      if (m.id) { const a = asked.get(m.id); asked.delete(m.id); if (m.error) a.fail(new Error(m.error.message)); else a.done(m.result); return; }
      if (m.method === 'Fetch.requestPaused') send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/javascript' }], body: probed }).catch(() => {});
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    });
    const ask = async code => {
      const r = await send('Runtime.evaluate', { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'the page failed');
      return r.result.value;
    };
    const turn = async ([width, height]) => { await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: false }); await sleep(150); };
    // A new student's first visit starts his week, and the game then reloads the page once (adventure-core.js).
    const open = async (first = false) => {
      await send('Page.navigate', { url: `http://127.0.0.1:${port}/karasuki.html?from=maze` });
      for (let i = 0; i < 100; i++) { await sleep(100); if (await ask(`return !!window.__K && document.readyState === 'complete' && (${!first} || performance.getEntriesByType('navigation')[0].type === 'reload')`).catch(() => false)) return; }
      throw new Error('Karasuki did not open');
    };
    await send('Page.enable'); await send('Runtime.enable');
    await send('Fetch.enable', { patterns: [{ urlPattern: '*/js/karasuki.js*' }] });
    // Without the service worker: installing it can reload the page in the middle of a check.
    await send('Page.addScriptToEvaluateOnNewDocument', { source: 'delete Navigator.prototype.serviceWorker;' });
    await turn(WIDE);

    // A student with every Wanderer and all nine games this week, and nothing new to announce.
    await open(true);
    await ask(`const S = BoohaAdventure.save, d = S.load(); d.weekly.wanderers = [...Array(36).keys()];
      BoohaAdventure.registry.getForCurriculum('pb').forEach(g => { d.weekly.gameStars[g.saveId] = 2; }); d.weekly.karasukiWoke = { games: 9 }; S.save(d);`);
    await send('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK });
    await open();
    await ask(HELPERS);
    const whole = (seen, when) => assert.deepStrictEqual(seen, { booha: true, missing: [], forest: true }, `${when}: Booha, the Wanderers and the forest are painted`);

    // ── Everyone is there, in every room ───────────────────────────────────
    let met = 0;
    for (let n = 1; n <= 15; n++) {
      const room = `room_${String(n).padStart(2, '0')}`;
      const seen = await ask(`await goTo('${room}', 20); return { ...all(), count: __K.wanderers.length };`);
      met += seen.count; delete seen.count;
      whole(seen, room);
    }
    assert.strictEqual(met, 36, 'all 36 Wanderers stood in their rooms');

    // ── A tap makes him walk, to that spot, equally fast on a slow device ──
    const speeds = {};
    for (const fps of [60, 30, 15]) {
      const r = await ask(`const K = __K, s = K.state, ms = ${1000 / fps};
        await goTo('room_03', 20); K.wanderers.length = 0;                      // an empty path, so the tap is for walking
        s.x = 560; s.y = 560; s.distMovedSinceSpawn = 0; s.transitionReadyAt = Infinity; s.moving = false; s.clickTarget = null; s.tapCooldownUntil = 0; s.lastTapPos = null;
        tap(960, 560); const t = __now(), painted = [];
        await __run(Math.round(600 / ms), ms, () => painted.push(booha()));
        const speed = (s.x - 560) / (__now() - t) * 1000;
        await __run(Math.round(3000 / ms), ms);
        return { speed: Math.round(speed), painted: painted.every(Boolean), off: Math.round(Math.hypot(s.x - 960, s.y - 560)), resting: !s.moving };`);
      speeds[fps] = r.speed;
      assert.ok(r.speed > 200, `${fps} fps: a tap makes him walk (${r.speed} px a second)`);
      assert.ok(r.painted, `${fps} fps: he is painted on every frame of the walk`);
      assert.ok(r.off <= 6 && r.resting, `${fps} fps: he stops where the student tapped (${r.off} px away)`);
    }
    for (const fps of [30, 15]) assert.ok(Math.abs(speeds[fps] / speeds[60] - 1) < 0.08, `as fast at ${fps} fps as at 60 (${speeds[fps]} and ${speeds[60]} px a second)`);

    // ── A Wanderer takes the taps on him, and the ground beside him is for walking ─
    const taps = await ask(`const K = __K, s = K.state, out = { on: 0, reached: 0, beside: 0, taken: 0 };
      const quiet = async () => { K.MEET.hush(); if (K.MEET.isOpen()) { await __run(100, 20); K.MEET.close(); await __run(60, 20); } };
      const tapped = (x, y) => { s.clickTarget = null; s.moving = false; s.tapCooldownUntil = 0; s.lastTapPos = null; tap(x, y);
        const walks = !!s.clickTarget; s.clickTarget = null;
        return walks ? 'ground' : K.wanderers.some(w => w.away || w.name === K.MEET.speaking()) ? 'him' : 'other'; };   // other: Nuppi, the season's visitor, a door
      for (const room of ['room_01', 'room_07', 'room_10']) {
        await goTo(room, 20);
        for (const w of K.wanderers.slice()) {
          for (let i = 0; i < 30; i++) {          // where they stand differs, so the number of samples does too
            const x = w.rx + (Math.sin(i * 7.1) * 0.95) * w.size, y = w.ry + (Math.sin(i * 3.7) * 0.95) * w.size;
            if (Math.hypot(x - s.x, y - s.y) < 70) continue;                       // Booha's own light
            if (w.move && y > w.move.y - 12) continue;                             // his shadow on the ground
            if (K.NPP[room].some(n => Math.hypot(n.x - x, n.y - y) < 45)) continue;  // an arrow goes first
            const solid = ink(x, y, 2) > 0.95, bare = ink(x, y, 12) === 0;
            if (!solid && !bare) continue;
            const got = tapped(x, y), him = got === 'him';
            if (got === 'other') { await quiet(); if (K.DOORS.isOpen()) { await __run(40, 20); K.DOORS.close(); await __run(60, 20); } continue; }
            if (solid) { out.on++; if (him) out.reached++; } else { out.beside++; if (him) out.taken++; }
            if (him) { await quiet(); await __run(20, 20); }
          }
        }
      }
      return out;`);
    assert.ok(taps.on >= 15 && taps.on - taps.reached <= 1, `taps on a Wanderer reach him (${taps.reached} of ${taps.on})`);
    assert.ok(taps.beside >= 25 && taps.taken <= 1, `taps beside him are for walking (he took ${taps.taken} of ${taps.beside})`);

    // An impatient student: the second tap walks. A calm one, or his bubble, opens the story.
    const again = await ask(`const K = __K, s = K.state; await goTo('room_07', 20);
      const him = () => K.wanderers.find(w => w.name === 'Amekuro'), hit = () => tap(him().rx, him().ry), out = {};
      const rest = async () => { await __run(100, 20); if (K.MEET.isOpen()) { K.MEET.close(); await __run(60, 20); } K.MEET.hush(); await __run(60, 20); s.clickTarget = null; s.moving = false; s.tapCooldownUntil = 0; s.lastTapPos = null; };
      s.x = 480; s.y = 700; s.transitionReadyAt = Infinity; hit(); await rest();
      hit(); out.speaks = K.MEET.speaking(); await __run(15, 20); hit(); out.quick = { walks: !!s.clickTarget, story: K.MEET.isOpen() }; await rest();
      hit(); await __run(60, 20); s.clickTarget = null; hit(); out.calm = K.MEET.isOpen(); await rest();
      hit(); await __run(5, 20); document.getElementById('kara-say').click(); out.bubble = K.MEET.isOpen(); await rest(); return out;`);
    assert.deepStrictEqual(again, { speaks: 'Amekuro', quick: { walks: true, story: false }, calm: true, bubble: true }, 'one tap, a quick second one, a calm one, and his bubble');

    // ── A slow device: low while walking, and back, with nothing missing ───
    assert.strictEqual(await ask('return __K.tier'), 'high', 'a good device has stayed high until here');
    const walk = (ms, until) => ask(`const gaps = []; const look = () => { if (!__K.state.transitioning && !(booha() && forest())) gaps.push(__K.tier); };
      let rooms = 0; const t = __now();
      while (__K.tier !== '${until}' && __now() - t < 150000) { await __run(Math.round(6000 / ${ms}), ${ms}, look); await goTo(++rooms % 2 ? 'room_02' : 'room_01', ${ms}); }
      await __run(30, ${ms}, look);
      return { tier: __K.tier, rooms, gaps: gaps.length, seen: all(), wide: __K.canvas.width };`);
    const low = await walk(66.7, 'low');
    assert.strictEqual(low.tier, 'low', 'a slow device goes low while the student keeps changing rooms');
    assert.ok(low.rooms >= 2 && low.gaps === 0, `nothing blinks out on the way to low (${low.gaps} empty frames)`);
    whole(low.seen, 'low');

    // ── On low: a popup, a turned device, a tab that was left ──────────────
    const popups = { story: ["const w = __K.wanderers[0]; __K.openWandererPop(w); if (!__K.MEET.isOpen()) { await __run(60, 16.7); __K.openWandererPop(w); }", '__K.MEET.close();'],
      door: ["__K.openDoor('booha_blocks', false, () => {}, () => {});", '__K.DOORS.close();'] };
    for (const [name, [show, close]] of Object.entries(popups)) {
      await ask(`${show} await __run(130, 16.7);`);
      assert.strictEqual(await ask('return __K.anyModalOpen()'), true, `the ${name} is open`);
      await turn(TALL); await ask('await __run(20, 16.7);');
      // Turned back, the forest and everyone in it are there behind the popup, from the first frame.
      await turn(WIDE);
      const behind = await ask('const out = []; for (let i = 0; i < 6; i++) { await __run(1, 16.7); out.push(booha() && forest()); } return { frames: out, missing: missing().filter(n => !__K.wanderers.find(w => w.name === n).away) };');
      assert.deepStrictEqual(behind, { frames: Array(6).fill(true), missing: [] }, `behind the ${name}, after turning`);
      await ask('await __run(130, 16.7); await leave(true); await __run(100, 100); await leave(false); await __run(10, 16.7);');
      whole(await ask(`${close} await __run(80, 16.7); return all();`), `after the ${name}, turning and leaving the tab`);
    }
    await turn(TALL); await ask('await __run(20, 16.7);'); await turn(WIDE);
    whole(await ask('await __run(130, 16.7); return all();'), 'after turning');
    whole(await ask('await leave(true); await __run(600, 100); await leave(false); await __run(10, 16.7); return all();'), 'a minute later');

    // A smaller screen: the forest is fitted to it again, filling it and no bigger than it must be.
    await turn([844, 390]);
    const fit = await ask('await __run(5, 16.7); const r = __K.stage.getBoundingClientRect(); return Math.min(r.width / innerWidth, r.height / innerHeight);');
    assert.ok(Math.abs(fit - 1) < 0.01, `the forest fits the new screen (${fit.toFixed(2)} times its size)`);
    whole(await ask('return all();'), 'on a phone sideways');
    await turn(WIDE);

    const high = await walk(16.7, 'high');
    assert.strictEqual(high.tier, 'high', 'a device that is fast again gets the sharp picture back');
    assert.ok(high.gaps === 0 && high.wide > low.wide, `nothing blinks out on the way back (${high.gaps} empty frames)`);
    whole(high.seen, 'high again');

    assert.deepStrictEqual(errors, [], 'no errors on the page');
    console.log(`Karasuki plays: 36 Wanderers in 15 rooms, taps on them and beside them, walks ${speeds[60]}/${speeds[30]}/${speeds[15]} px a second at 60/30/15 fps, low and back without a gap, popups, turning and leaving the tab.`);
  } finally {
    if (socket) socket.close();
    await Promise.all([stop(chrome), stop(server)]);
    try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (_) { /* Chrome is still letting go of it: only a temporary folder */ }
  }
}

main().catch(error => {
  console.error(`Karasuki plays failed: ${error.stack || error.message}`);
  process.exitCode = 1;
});
