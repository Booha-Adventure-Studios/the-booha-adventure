#!/usr/bin/env node
'use strict';

// Booha Invaders pass 18: a Dotty for each room, a song for each room and
// boss (no recorded music), and the outro on the shared intro player.
// Plays the real files in a small pretend browser with its own clock.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const NAMES = ['data', 'sound', 'songs', 'march', 'pop', 'hud', 'boo', 'rooms', 'dark', 'flip', 'bugs', 'poopika', 'king', 'giant', 'ending', 'engine'].map(n => `js/invaders-${n}.js`);
const page = read('booha_invaders.html');

function game() {
  const noop = () => {};
  let now = 1000, frame = null, timers = [];
  const heard = [];
  const param = () => ({ value: 0, first: null, setValueAtTime(v) { if (this.first == null) this.first = v; },
    exponentialRampToValueAtTime: noop, setTargetAtTime(v) { this.target = v; }, cancelScheduledValues: noop });
  const node = extra => Object.assign({ connect: noop, disconnect: noop }, extra);
  const source = noise => {
    const n = node({ frequency: param(), playbackRate: param(), type: '', start() { heard.push({ f: n.frequency.first, noise }); },
      stop(at) { timers.push({ f: () => n.onended && n.onended(), at: at * 1000 }); } });
    return n;
  };
  const context = { state: 'running', sampleRate: 100, get currentTime() { return now / 1000; }, destination: node(), resume: () => Promise.resolve(),
    createGain: () => node({ gain: param() }), createOscillator: () => source(false), createBufferSource: () => source(true),
    createBiquadFilter: () => node({ frequency: param(), Q: param() }), createStereoPanner: () => node({ pan: param() }),
    createDynamicsCompressor: () => node({ threshold: param(), ratio: param(), knee: param(), attack: param(), release: param() }),
    createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }) };
  const paint = new Proxy({}, {
    get: (t, k) => k in t ? t[k] : k === 'measureText' ? () => ({ width: 50 }) : /Gradient/.test(String(k)) ? () => ({ addColorStop: noop }) : noop,
    set: (t, k, v) => { t[k] = v; return true; } });
  const element = () => ({ style: {}, addEventListener: noop, appendChild: noop, querySelector: () => ({}), getContext: () => paint, getBoundingClientRect: () => ({ width: 1180, height: 820 }) });
  const elements = {};
  const box = { console: { log: noop, warn: e => { throw e; }, error: noop },
    document: { getElementById: id => elements[id] || (elements[id] = element()), createElement: element, head: element(), body: element(), documentElement: element(), addEventListener: noop },
    innerWidth: 1180, innerHeight: 820, devicePixelRatio: 1, matchMedia: () => ({ matches: true }), getComputedStyle: () => ({ getPropertyValue: () => '0' }), addEventListener: noop,
    requestAnimationFrame: f => { frame = f; }, performance: { now: () => now },
    setTimeout: (f, ms = 0) => { timers.push({ f, at: now + ms }); return timers.length; }, clearTimeout: noop,
    history: { pushState: noop }, location: { href: '', search: '' }, screen: {}, localStorage: { getItem: () => null, setItem: noop },
    InvadersArt: {}, Image: function () {}, Audio: function () { throw new Error('no recorded music'); }, BoohaSFX: { context: () => context } };
  box.window = box;
  vm.createContext(box);
  NAMES.forEach(file => vm.runInContext(read(file), box));   // one at a time, like a browser
  const run = code => vm.runInContext(code, box);
  run('requestAnimationFrame(tick); startInvadersRun(false);');
  return { run, box, heard, play(seconds) {
    for (let i = 0; i < seconds * 60; i++) {
      now += 1000 / 60;
      const due = timers.filter(t => t.at <= now);
      timers = timers.filter(t => t.at > now);
      due.forEach(t => t.f());
      const f = frame; frame = null; f(now);
    }
  } };
}
const CLEAR = "bugs.length=0; bugShots.length=0; booShots.length=0; candies.length=0; dropperTimer=99; WS.phase='run'; WS.targetCount=99; WS.spawned=99; WS.killed=0;";

(async () => {
  // Every song is complete, and every room and boss has one.
  {
    const g = game();
    assert.deepStrictEqual(JSON.parse(g.run('JSON.stringify(ROOM_ORDER.filter(id => !SONGS[SONG_FOR_ROOM[id]]))')), []);
    assert.deepStrictEqual(JSON.parse(g.run('JSON.stringify(ROOM_ORDER.map(id => ROOMS[id].boss).filter(b => !SONGS[SONG_FOR_BOSS[b]]))')), []);
    for (const name of JSON.parse(g.run('JSON.stringify(Object.keys(SONGS))'))) {
      const s = `SONGS.${name}`;
      assert.strictEqual(g.run(`${s}.tune.length`), g.run(`${s}.steps * ${s}.chords.length`), `${name}: one tune step for every step of every bar`);
      const before = g.heard.length;
      g.run(`for (let i = 0; i < ${s}.tune.length; i++) { voicesNow = 0; ${s}.play({ step:i, s:i % ${s}.steps, bar:Math.floor(i / ${s}.steps), len:0.25, band:4, chord:${s}.chords[Math.floor(i / ${s}.steps)], tune:${s}.tune[i], say:note, tap:hiss, ring:(m, o) => bell(m, o) }); }`);
      assert.ok(g.heard.length > before + 40, `${name} plays`);
    }
  }

  // The song follows the game: room, boss, silence for the entrance, party.
  {
    const g = game();
    for (const [wave, song] of [[1, 'forest'], [6, 'mirror'], [11, 'dark'], [16, 'circus'], [21, 'forest']]) {
      g.run(`startWave(${wave}); ${CLEAR}`);
      assert.strictEqual(g.run('currentSong()'), song, `wave ${wave}`);
    }
    for (const [wave, song] of [[5, 'bigDotty'], [10, 'poopika'], [15, 'bigDotty'], [20, 'king']]) {
      g.run(`startWave(${wave}); ${CLEAR} WS.phase='boss'; bossAlive=true;`);
      assert.strictEqual(g.run('currentSong()'), song, `boss of wave ${wave}`);
    }
    g.run('bossCinematic.active=true');
    assert.strictEqual(g.run('currentSong()'), null, 'the band holds its breath for the entrance');
    g.run('bossCinematic.active=false; startEnding();');
    assert.strictEqual(g.run('currentSong()'), null, 'the win fanfare first');
    g.play(4);
    assert.strictEqual(g.run('march.song'), 'party');
    assert.ok(g.run('march.playing'));
  }

  // Bosses speed up as they weaken.
  {
    const g = game();
    g.run(`startWave(20); ${CLEAR} WS.phase='boss'; bossAlive=true; spawnKing();`);
    const fresh = g.run('marchTempo()');
    g.run('bugs[0].hp = bugs[0].maxHp * 0.2');
    assert.ok(g.run('marchTempo()') > fresh * 1.1);
  }

  // Pausing hushes notes that are still ringing.
  {
    const g = game();
    g.play(1);
    assert.ok(g.run('march.playing'));
    g.run('setPaused(true)'); g.play(0.1);
    assert.ok(g.run('!march.playing && march.gain.gain.target < 0.01'));
    g.run('setPaused(false)'); g.play(0.1);
    assert.ok(g.run('march.playing && march.gain.gain.target === SOUND_CONFIG.music'));
  }

  // Both already-playing effects and future ones obey the persisted mute toggle.
  {
    const g = game();
    g.play(1);
    g.run('toggleMute()');
    assert.strictEqual(g.run('audioOut.gain.value'), 0);
    const before = g.heard.length;
    g.run('playSfx("pink")');
    assert.strictEqual(g.heard.length, before);
    g.play(0.1);
    assert.strictEqual(g.run('march.playing'), false);
    g.run('toggleMute()');
    assert.strictEqual(g.run('audioOut.gain.value'), g.run('SOUND_CONFIG.master'));
  }

  // Each room has its own Dotty pictures, the King and the giant candy theirs.
  {
    const g = game();
    const art = JSON.parse(g.run('JSON.stringify([...Object.values(ASSET_PATHS.dotty).flatMap(d => [d.normal, d.dive, d.hit]), ASSET_PATHS.later.king, ASSET_PATHS.giantCandy])'));
    assert.strictEqual(art.length, 11);
    art.forEach(file => assert.ok(file && fs.existsSync(path.join(ROOT, file)), `${file} is missing`));
    g.run(`startWave(20); ${CLEAR} IMG.king={ width:600, height:630 }; IMG.bugBoss={ width:100, height:60 }; spawnKing();`);
    assert.ok(Math.abs(g.run('bugs[0].h / bugs[0].w') - 1.05) < 0.01, 'the King is as tall as his own picture');
  }

  // The secret plays on the intro player, quiet when the sound is off, and
  // every way out of it leads back to the buttons.
  {
    const g = game();
    const calls = [], loaded = [];
    let over;
    g.box.BoohaIntroConfig = { DEFAULT_SEASON: { look: 'default' } };
    g.box.BoohaIntroPlayer = { preload: id => loaded.push(id), close: () => calls.push('close'),
      play: (id, opts) => { calls.push([id, opts.silent]); return new Promise((yes, no) => { over = { yes, no }; }); } };
    g.run('startEnding();');
    assert.deepStrictEqual(loaded, ['invadersOutro'], 'ready before it is asked for');
    g.play(4);
    g.run('muted=true; tapEnding(END_BTNS.secret.x+5, END_BTNS.secret.y+5); playSecret();');
    assert.deepStrictEqual(calls, [['invadersOutro', true]], 'one outro, however often it is tapped');
    g.run('muted=false'); g.play(0.2);
    assert.ok(g.run('ending.playing && !march.playing'), 'the party song waits');
    over.yes('skipped'); await null; await null;
    assert.ok(g.run('!ending.playing && ending.on') && calls.includes('close'));
    g.run('playSecret()'); over.no(new Error('x')); await null; await null;
    assert.ok(g.run('!ending.playing && ending.on'));
  }

  // A victory remains a completed run if the player keeps playing and loses.
  {
    const g = game();
    const save = { pageState: {} };
    g.box.BoohaSaveFile = { key: () => 'student', load: () => save,
      patch: (section, update) => { Object.assign(save[section], update); return true; } };
    g.box.BoohaScoreSystem = { submit: (_id, _score, opts) => g.box.BoohaSaveFile.patch("pageState", opts.progress.pageState) };
    g.run('startWave(FINAL_WAVE); startEnding(); keepPlaying(); score = 12345; endRun();');
    assert.strictEqual(g.run('loadInvadersRecord().lastRun.completed'), true);
    assert.strictEqual(g.run('loadInvadersRecord().totalDeaths'), 0);
    assert.strictEqual(g.run('loadInvadersRecord().highScore'), 12345);
    assert.strictEqual(g.run('loadInvadersRecord().checkpoint'), null);
    g.run('startInvadersRun(false); endRun();');
    assert.strictEqual(g.run('loadInvadersRecord().lastRun.completed'), false);
    assert.strictEqual(g.run('loadInvadersRecord().totalDeaths'), 1);
  }

  // The outro itself: pictures exist, captions fit and never overlap.
  {
    const box = { URLSearchParams, globalThis: {} };
    box.window = box.globalThis;
    vm.createContext(box);
    ['intro-config', 'intro-stings'].forEach(n => vm.runInContext(read(`js/core/${n}.js`), box));
    const C = box.globalThis.BoohaIntroConfig, S = box.globalThis.BoohaIntroStings;
    assert.ok(!Object.keys(C.WORLDS).some(id => C.OUTROS[id]), 'an outro is not a world: no weekly rule');
    for (const [id, o] of Object.entries(C.OUTROS)) {
      assert.ok(S.NAMES.includes(o.sting) && S.LENGTHS[o.sting] >= o.duration, `${id}: its music lasts to the end`);
      const shots = C.shotsFor(id, 'default');
      assert.ok(shots[0].t0 === 0 && shots[shots.length - 1].t1 === o.duration);
      shots.forEach((s, i) => {
        assert.ok(s.t1 > s.t0 && (!i || s.t0 === shots[i - 1].t1));
        const file = path.join(ROOT, C.shotSrc(s, 'winter'));
        assert.ok(fs.statSync(file).size <= 480 * 1024, `${file} fits the intro picture budget`);
      });
      o.captions.forEach((c, i) => assert.ok(c.jp && c.to > c.from && c.to <= o.duration && (!i || c.from >= o.captions[i - 1].to), `${id}: caption ${i}`));
    }
  }

  // Nothing recorded is left in the game, and the page loads what it uses.
  const all = NAMES.map(read).join('\n') + page;
  assert.ok(!/\.mp3|\.mp4|new Audio\(|<video/.test(all), 'no recorded music or video');
  const at = name => page.search(new RegExp(`<script src="js/${name}\\.js"></script>`));
  ['core/intro-config', 'core/intro-stings', 'core/intro-player', 'invaders-data', 'invaders-songs', 'invaders-march', 'invaders-ending', 'invaders-engine']
    .reduce((last, name) => { assert.ok(at(name) > last, `${name} loads in order`); return at(name); }, 0);

  console.log('Booha Invaders pass 18 checks passed.');
})().catch(e => { console.error(e); process.exit(1); });
