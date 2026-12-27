#!/usr/bin/env node
'use strict';
/* The Maze's music and sounds: cooldowns only, never a punishment. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');

function page(fileMode = false, session = new Map()) {
  const made = [];
  const booked = [], heard = {}, windows = {}, timers = [], blockedEvents = [];
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime(v) { this.value = v; }, cancelScheduledValues() {} });
  const node = () => ({ gain: param(), frequency: param(), Q: param(), pan: param(), threshold: param(), ratio: param(), knee: param(), attack: param(), release: param(),
    connect() {}, disconnect() {}, start(t) { booked.push(t); }, stop() {} });
  const context = () => {
    const c = { state: 'running', currentTime: 0, sampleRate: 100, destination: node(), asked: 0, level: 0.5,
      resume() { c.asked += 1; return Promise.resolve(); }, suspend: () => Promise.resolve(), close() { c.state = 'closed'; return Promise.resolve(); },
      createBuffer: (_, n) => ({ getChannelData: () => new Float32Array(n) }),
      createAnalyser: () => Object.assign(node(), { getFloatTimeDomainData: wave => wave.fill(c.level) }) };
    ['Gain', 'DynamicsCompressor', 'Convolver', 'Oscillator', 'BiquadFilter', 'BufferSource', 'StereoPanner'].forEach(k => { c[`create${k}`] = node; });
    return c;
  };
  const ac = context();
  const clock = { now: 1e6 }, on = { show: false, letter: false };
  let shared = ac;
  const w = { BoohaSFX: { context: () => shared, renew() { if (made.length >= 3) return false; shared = w.AudioContext(); return true; } }, setInterval: f => timers.push(f), addEventListener: (t, f) => { windows[t] = f; }, Date: { now: () => clock.now }, performance: { now: () => clock.now }, AudioContext() { const c = context(); made.push(c); return c; },
    sessionStorage: { getItem: key => session.get(key) ?? null, setItem: (key, value) => session.set(key, String(value)), removeItem: key => session.delete(key) },
    CustomEvent: class { constructor(type, opts) { this.type = type; this.detail = opts.detail; } },
    document: { hidden: false, addEventListener: (t, f) => { heard[t] = f; }, dispatchEvent: event => { if (event.type === 'booha:mazeMusicBlocked') blockedEvents.push(event.detail.blocked); }, querySelector: q => (q === '.th-show' ? on.show : on.letter) || null } };
  const active = new Set(), revoked = [], players = [];
  const media = { denied: false, resumes: 0 };
  let rendered = 0;
  if (fileMode) {
    w.OfflineAudioContext = function () {
      const c = context();
      c.startRendering = async () => ({ getChannelData: () => new Float32Array(1) });
      return c;
    };
    w.URL = { revokeObjectURL(url) { assert.ok(!active.has(url), 'never revoke an active file'); revoked.push(url); } };
    Object.assign(w.BoohaSFX, {
      filesOnly: () => true,
      toFile: () => `blob:${++rendered}`,
      playFile(url, opts) {
        active.add(url);
        const el = { currentTime: opts.at || 0, volume: opts.volume, paused: false };
        const denied = () => Object.assign(new Error('blocked'), { name: 'NotAllowedError' });
        const handle = {
          el,
          stop() { active.delete(url); el.paused = true; },
          pause() { el.paused = true; },
          resume() {
            media.resumes++;
            if (media.denied) return Promise.reject(denied());
            el.paused = false; return Promise.resolve();
          },
        };
        if (opts.loop) players.push(handle);
        Promise.resolve().then(() => {
          if (media.denied) { handle.stop(); opts.onFail?.(denied()); }
          else opts.onStart?.();
        });
        return handle;
      },
    });
  }
  w.window = w; vm.createContext(w); vm.runInContext(read('js/maze-music.js'), w);
  const wait = ms => { for (let i = 0; i < ms; i += 60) { clock.now += 60; [ac, ...made].forEach(c => { if (!c.frozen) c.currentTime += 0.06; }); timers.forEach(f => f()); } };
  return { context, made, M: w.BoohaMazeMusic, w, ac, booked, heard, on, clock, wait, active, revoked, players, media, windows, blockedEvents };
}

// Every sound plays to its end and rests; tapping on and on never locks it.
{
  const p = page();
  for (const name of p.M.names) {
    const s = p.M.SOUNDS[name];
    assert.ok(p.M.sound(name, 3), name);
    if (s.always) continue;
    p.clock.now += s.ms - 1;
    assert.strictEqual(p.M.sound(name, 3), false, `${name}: heard to its end first`);
  }
  p.clock.now += 1e5;
  const at = [];
  for (let i = 0; i < 400; i++) { if (p.M.sound('choose')) at.push(p.clock.now); p.clock.now += 50; }
  const gap = p.M.SOUNDS.choose.ms + 400;
  at.slice(1).forEach((t, i) => assert.ok(t - at[i] >= gap && t - at[i] <= gap + 50, 'a steady cooldown, however long they tap'));
  assert.doesNotMatch(read('js/maze-music.js'), /angry|maxTaps/i);
}
// The band: 32 bars, and each cleared game adds something.
{
  const p = page();
  assert.strictEqual(p.M.TUNE.length, p.M.BARS.length);
  p.M.TUNE.forEach((bar, i) => assert.strictEqual(bar.length, 8, `bar ${i + 1}`));
  const kit = p.M.build(p.ac, p.ac.destination);
  let last = 0;
  for (let games = 0; games <= 9; games++) {
    p.booked.length = 0;
    for (let n = 0; n < p.M.STEPS; n++) p.M.step(kit, n, n, games);
    assert.ok(p.booked.length > last, `${games} games: a bigger band`);
    last = p.booked.length;
  }
}
// It waits for the Daily Check and the house's show, and goes quiet under a letter.
{
  const p = page();
  p.wait(300); assert.strictEqual(p.M.state().playing, false, 'nothing before the Maze opens');
  p.M.play(() => 4); p.wait(600);
  assert.strictEqual(p.M.state().loud, 1); assert.ok(p.booked.length > 0);
  p.heard['booha:dailyCheckVisibility']({ detail: { open: true } }); p.wait(120);
  assert.strictEqual(p.M.state().playing, false, 'silent during the Daily Check');
  p.booked.length = 0; p.wait(600); assert.strictEqual(p.booked.length, 0);
  p.heard['booha:dailyCheckVisibility']({ detail: { open: false } }); p.wait(120);
  assert.strictEqual(p.M.state().loud, 1);
  p.on.letter = true; p.wait(120); assert.ok(p.M.state().loud > 0 && p.M.state().loud < 0.3, 'quiet under the voice');
  p.on.letter = false; p.on.show = true; p.wait(120); assert.strictEqual(p.M.state().loud, 0);
  p.on.show = false; p.wait(120);
  p.w.document.hidden = true; p.wait(120); assert.strictEqual(p.M.state().playing, false, 'silent in the background');
  assert.strictEqual(p.M.sound('close'), false);
  p.w.document.hidden = false;
  // An interrupted iPad books nothing, so nothing bursts out later.
  p.ac.state = 'interrupted'; p.booked.length = 0; p.wait(600); assert.strictEqual(p.booked.length, 0);
  p.ac.state = 'running'; p.wait(120); assert.strictEqual(p.M.state().playing, true);
  p.M.stop(); assert.strictEqual(p.M.state().loud, 0);
}
// Desktop Safari's stuck sound: noticed, and the Maze moves to a fresh context.
{
  const healthy = page(); healthy.M.play(() => 4); healthy.wait(60000);
  assert.strictEqual(healthy.made.length, 0, 'never replaced while it works');

  const frozen = page(); frozen.ac.frozen = true; frozen.M.play(() => 4); frozen.wait(4000);
  assert.strictEqual(frozen.made.length, 1, 'its clock stands still');
  assert.strictEqual(frozen.M.state().playing, true);
  frozen.wait(20000); assert.strictEqual(frozen.made.length, 1, 'the new one is left alone');

  const asleep = page(); asleep.ac.state = 'suspended'; asleep.M.play(() => 4); asleep.wait(8000);
  assert.strictEqual(asleep.made.length + asleep.ac.asked, 0, 'before a tap it simply waits');
  asleep.heard.click(); asleep.wait(3000);
  assert.ok(asleep.ac.asked > 1); assert.strictEqual(asleep.made.length, 0, 'asked to wake first');
  asleep.heard.click(); asleep.wait(600);
  assert.strictEqual(asleep.made.length, 1, 'replaced inside the next tap');
  assert.strictEqual(asleep.M.state().playing, true);

  const silent = page(); silent.ac.level = 0; silent.M.play(() => 4); silent.wait(6000);
  assert.strictEqual(silent.made.length, 1, 'notes play but nothing comes out');

  const quiet = page(); quiet.ac.level = 0; quiet.M.play(() => 4); quiet.on.show = true; quiet.wait(20000);
  assert.strictEqual(quiet.made.length, 0, 'silence on purpose is not a fault');

  const hopeless = page(); hopeless.w.AudioContext = () => { const c = hopeless.context(); c.frozen = true; hopeless.made.push(c); return c; };
  hopeless.ac.frozen = true; hopeless.M.play(() => 4); hopeless.wait(60000);
  assert.strictEqual(hopeless.made.length, 3, 'it gives up instead of opening contexts forever');
}
// Every sound the pages ask for exists.
{
  const names = page().M.names;
  const asked = ['maze.html', 'js/maze-week-card.js', 'js/core/maze-world-entrances.js'].flatMap(f =>
    [...read(f).matchAll(/(?:MUSIC|BoohaMazeMusic)\.sound\(([^;]*)\)|say\('(\w+)'\)/g)].flatMap(m => m[2] ? [m[2]] : [...m[1].matchAll(/'(\w+)'/g)].map(x => x[1])));
  assert.ok(asked.length > 12);
  asked.forEach(n => assert.ok(names.includes(n), n));
}
// Desktop Safari plays files instead: every size of band and every sound can be made.
{
  const src = read('js/maze-music.js');
  assert.match(src, /const FILES = !!\(root\.BoohaSFX && root\.BoohaSFX\.filesOnly && root\.BoohaSFX\.filesOnly\(\)\);/);
  const agent = (ua, touch, search = '') => {
    const w = { navigator: { userAgent: ua, maxTouchPoints: touch }, location: { search }, document: { addEventListener() {} }, addEventListener() {}, performance: { now: () => 0 }, console };
    w.window = w; vm.createContext(w); vm.runInContext(read('js/booha-sfx.js'), w); return w.BoohaSFX.filesOnly();
  };
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';
  assert.strictEqual(agent(`${mac} Version/18.5 Safari/605.1.15`, 0), true, 'Safari on a Mac');
  assert.strictEqual(agent(`${mac} Version/18.5 Safari/605.1.15`, 5), false, 'an iPad that says it is a Mac');
  assert.strictEqual(agent(`${mac} Chrome/140.0 Safari/537.36`, 0), false, 'Chrome on a Mac');
  assert.strictEqual(agent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1', 5), false);
  assert.strictEqual(agent(`${mac} Chrome/140.0 Safari/537.36`, 0, '?sound=files'), true, 'by hand, for testing');
}
(async () => {
  const p = page(true);
  let games = 0;
  p.M.play(() => games);
  // Let each queued render, file start and crossfade complete.
  async function settle() {
    for (let i = 0; i < 40; i++) {
      p.wait(300);
      await new Promise(resolve => setImmediate(resolve));
    }
  }
  await settle();
  for (games = 1; games <= 9; games++) {
    await settle();
    assert.strictEqual(p.M.state().file.size, games, 'the current band plays');
    assert.ok(p.M.state().cachedBands <= 2, 'only the fallback and current band remain');
  }
  assert.ok(p.revoked.length >= 8, 'old band URLs are released');
  p.M.stop();
  await settle();
  assert.strictEqual(p.active.size, 0, 'all music players stopped');

  // A history return keeps the same authorized audio element and playhead.
  const session = new Map();
  const returning = page(true, session);
  const flush = () => new Promise(resolve => setImmediate(resolve));
  async function advance(page, ticks = 20) {
    for (let i = 0; i < ticks; i++) { page.wait(300); await flush(); }
  }
  returning.M.play(() => 0);
  await advance(returning);
  const savedPlayer = returning.players[0];
  savedPlayer.el.currentTime = 17;
  returning.M.park(); // week board or Karasuki
  assert.equal(returning.M.state().playing, false);
  assert.equal(returning.active.size, 1, 'parking retains the media source');
  returning.w.document.hidden = true;
  returning.windows.pagehide();
  returning.wait(1000);
  returning.w.document.hidden = false;
  returning.windows.pageshow({ persisted: true });
  returning.M.play(() => 0, true);
  await advance(returning);
  assert.equal(returning.players.length, 1, 'the same media element resumes');
  assert.equal(returning.media.resumes, 1);
  assert.equal(returning.M.state().file.at, 17);
  assert.equal(returning.M.state().playing, true);

  // A cached page can still lose its playback grant. A tap retries its player.
  returning.M.park();
  returning.media.denied = true;
  returning.M.play(() => 0);
  await advance(returning);
  assert.equal(returning.M.state().blocked, true);
  assert.equal(returning.blockedEvents.at(-1), true);
  returning.media.denied = false;
  returning.heard.click();
  await advance(returning);
  assert.equal(returning.players.length, 1);
  assert.equal(returning.M.state().playing, true);
  assert.equal(returning.blockedEvents.at(-1), false);

  // An evicted Maze can be freshly loaded with autoplay denied. Retrying on a
  // real gesture starts a new band rather than remaining blocked forever.
  returning.M.park();
  const freshReturn = page(true, session);
  freshReturn.media.denied = true;
  freshReturn.M.play(() => 0, true);
  await advance(freshReturn);
  assert.equal(freshReturn.M.state().blocked, true);
  freshReturn.media.denied = false;
  freshReturn.heard.click();
  await advance(freshReturn);
  assert.equal(freshReturn.M.state().playing, true);
  assert.equal(freshReturn.M.state().file.at, 17, 'a reloaded page restores the saved playhead');
  assert.equal(freshReturn.blockedEvents.at(-1), false);

  // The actual shared engine closes a replaced context.
  const w = { navigator: { userAgent: '', maxTouchPoints: 0 }, location: { search: '' }, document: { addEventListener() {}, removeEventListener() {} },
    AudioContext: function () { return p.context(); }, addEventListener() {}, performance: { now: () => 0 }, console };
  w.window = w; vm.createContext(w); vm.runInContext(read('js/booha-sfx.js'), w);
  const first = w.BoohaSFX.context();
  assert.ok(w.BoohaSFX.renew());
  assert.strictEqual(first.state, 'closed');
  assert.notStrictEqual(w.BoohaSFX.context(), first);

  // Exercise the shared file player's actual WAV serialization and pool lifecycle.
  let wav, fail = false, stopped = false, started = 0, failures = 0;
  class Audio {
    constructor() { this.listeners = new Map(); }
    play() { return fail ? Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' })) : Promise.resolve(); }
    pause() { stopped = true; }
    load() {}
    removeAttribute(name) { this[name] = ''; }
    addEventListener(name, callback) { this.listeners.set(name, callback); }
    removeEventListener(name) { this.listeners.delete(name); }
  }
  const fileWindow = {
    Audio, Blob, URL: { createObjectURL(blob) { wav = blob; return 'blob:test'; } },
    navigator: { userAgent: '', maxTouchPoints: 0 }, location: { search: '?sound=files' },
    document: { addEventListener() {}, removeEventListener() {} },
    addEventListener() {}, console: { warn() {} }, performance: { now: () => 0 },
  };
  fileWindow.window = fileWindow;
  vm.createContext(fileWindow);
  vm.runInContext(read('js/booha-sfx.js'), fileWindow);
  const shared = fileWindow.BoohaSFX;
  shared.toFile({ numberOfChannels: 1, length: 2, sampleRate: 32000, getChannelData: () => new Float32Array([0.5, -0.5]) });
  const bytes = Buffer.from(await wav.arrayBuffer());
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.readUInt32LE(24), 32000);
  assert.equal(bytes.readUInt32LE(40), 4);
  assert.ok(bytes.readInt16LE(44) > 0 && bytes.readInt16LE(46) < 0);
  shared.prime();
  await Promise.resolve();
  const handle = shared.playFile('blob:clip', { onStart: () => started++ });
  await Promise.resolve();
  assert.equal(started, 1);
  handle.stop();
  assert.ok(stopped);
  assert.equal(handle.el.src, '', 'stopping releases the audio source');
  fail = true;
  shared.playFile('blob:blocked', { onFail: () => failures++ });
  await Promise.resolve();
  assert.equal(failures, 1);
  // The opening's piece: refused by the browser, it is not counted as seen.
  for (const [files, denied, asleep, refused] of [[true, false, false, false], [true, true, false, true], [false, false, false, false], [false, false, true, true]]) {
    const o = page(files);
    o.media.denied = denied;
    if (asleep) { o.ac.state = 'suspended'; o.ac.resume = () => new Promise(() => {}); }
    o.w.BoohaIntroStings = { render: async () => ({}) };
    o.M.cue.play();
    for (let i = 0; i < 8; i++) await Promise.resolve();
    assert.strictEqual(o.M.cue.wasRefused(), refused, `files ${files}, denied ${denied}, asleep ${asleep}`);
    o.M.cue.stop();
  }
  console.log('maze-music: ok');
})().catch(error => { console.error(error); process.exitCode = 1; });
