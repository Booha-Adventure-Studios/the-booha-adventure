#!/usr/bin/env node
'use strict';

// Catching a ghost by listening: the stories (js/muenba-stories.js), the sound
// (js/muenba-catch-sound.js), the play and its rule about guessing (js/muenba-catch.js),
// and how js/muenba.js hands over to it.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const world = read('js/muenba.js'), play = read('js/muenba-catch.js');
const part = (src, from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a + from.length); assert.ok(a >= 0 && b > a, `missing: ${from}`); return src.slice(a, b); };

(async () => {
  const w = { URL }; w.window = w; vm.createContext(w);
  ['js/muenba-data.js', 'js/muenba-stories.js', 'js/core/media-config.js'].forEach(f => vm.runInContext(read(f), w));
  const stories = JSON.parse(JSON.stringify(w.MuenbaStories)), ghosts = Array.from(w.MUENBA_DATA.ghosts, g => g.id);

  // ── Safari on a Mac: a line is over when it has been heard ─────────────
  // [when the first try starts, when the second one would]: never cut short, and never heard after it is over.
  for (const [how, first, second] of [['at once', 0, 0], ['late', 500, 0], ['very late', 1400, 0], ['lost', Infinity, 40], ['lost, then very late', Infinity, 4200], ['lost twice', Infinity, Infinity], ['stands still', 'stuck', 0]]) {
    let now = 0; const later = [], plays = [];
    const s = { URL: Object.assign(function (a, b) { return new URL(a, b); }, { revokeObjectURL() {} }), Float32Array, Date: { now: () => now }, setTimeout: (f, ms) => later.push({ f, at: now + ms }), clearTimeout: id => { later[id - 1].f = null; }, BOOHA_MEDIA: w.BOOHA_MEDIA,
      BoohaSFX: { filesOnly: () => true, buffer: () => ({ duration: 3 }), toFile: () => 'blob:1', playFile: (url, o) => {
        const wait = plays.length ? second : first, from = now + (wait === 'stuck' ? 0 : wait), h = { from, stopped: Infinity, el: { get currentTime() { const t = (now - from) / 1000; return now >= h.stopped || !(t > 0) || t >= 3 ? 0 : wait === 'stuck' ? Math.min(t, 1) : t; } }, stop() { h.stopped = Math.min(h.stopped, now); } };
        if (from < 1e6) later.push({ f: () => { if (h.stopped > now) o.onStart(); }, at: from }); if (wait !== 'stuck' && from < 1e6) later.push({ f: () => { if (h.stopped > now && o.onEnd) o.onEnd(); }, at: from + 3000 });
        plays.push(h); return h; } } };
    s.window = s; vm.createContext(s); vm.runInContext(read('js/muenba-catch-sound.js'), s);
    let ended = 0; s.MuenbaCatchSound.say('nuppi/return').then(() => { ended = now; });
    while (!ended && now < 30000) { now += 20; later.forEach(j => { if (j.f && j.at <= now) { const f = j.f; j.f = null; f(); } }); await new Promise(r => setImmediate(r)); }
    assert.ok(ended && ended < 12500, `${how}: it always ends (${ended})`);
    plays.forEach(h => assert.ok(h.stopped <= ended || h.from + 3000 <= ended, `${how}: heard after it was over`));
    const heard = plays.filter(h => h.from + 3000 <= Math.min(h.stopped, ended)); if (first !== 'stuck' && !(first === Infinity && second === Infinity)) { assert.strictEqual(heard.length, 1, `${how}: said once, to the end`); assert.ok(ended < heard[0].from + 3500); }
  }

  // ── The stories ────────────────────────────────────────────────────────
  const plain = t => t.replace(/[*.,?!]/g, '');
  for (const [id, story] of Object.entries(stories)) {
    assert.ok(ghosts.includes(id), `${id} is a ghost of Muenba`);
    for (const level of ['start', 'fresh', 'deep']) {
      const d = story[level], name = `${id} ${level}`;
      assert.strictEqual(d.lines.length, 3, `${name}: three lines`);
      d.lines.forEach((l, i) => {
        const words = l.t.split(' '), strong = words.map((x, n) => (x[0] === '*' ? n : -1)).filter(n => n >= 0), [at, right, ...wrong] = l.gap;
        assert.strictEqual(l.w.length, words.length, `${name} ${i + 1}: a time for every word`);
        assert.strictEqual(l.beats.length, strong.length, `${name} ${i + 1}: a beat for every strong word`);
        const falls = l.at === undefined ? l.beats[strong.indexOf(at)] : l.at;
        assert.ok(Number.isInteger(falls * 2) && Math.abs(l.lead + falls * 0.6 - l.w[at][0]) < 0.45, `${name} ${i + 1}: the missing word falls on a beat`);
        assert.strictEqual(plain(words[at]).toLowerCase(), right, `${name} ${i + 1}: the right word is the missing word`);
        assert.strictEqual(new Set([right, ...wrong]).size, 3);
        l.w.forEach(([a, b], n) => assert.ok(b > a && b <= l.s + 0.05 && (!n || a >= l.w[n - 1][1] - 0.001), `${name} ${i + 1}: word times in order`));
        strong.forEach((n, j) => { const t = l.lead + l.beats[j] * 0.6; assert.ok(t > l.w[n][0] - 0.06 && t < l.w[n][1], `${name} ${i + 1}: "${words[n]}" is said on its beat`); });
        assert.ok(l.beats.every((b, j) => Number.isInteger(b * 2) && b <= (i === 2 ? 8 : 7) && (!j || b > l.beats[j - 1])), 'fits its turn; only the last line may be long');
      });
      assert.strictEqual(new Set(d.a).size, 3); assert.ok(d.lines[d.key], `${name}: a line answers the question`); assert.ok(d.q.endsWith('?') && d.r);
    }
  }
  assert.deepStrictEqual(Object.keys(stories).sort(), ghosts.slice().sort(), 'all five ghosts sing');
  assert.strictEqual(new Set(Object.values(stories).map(s => JSON.stringify(s.hear))).size, 5, 'and none sounds like another in the dark');

  // ── The sound: one piece for band and voice, live or as a file; and without voices ──
  for (const files of [false, true]) for (const voices of [true, false]) {
    const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
    const buffer = (n, r = 32000) => ({ length: n, duration: 3, sampleRate: r, numberOfChannels: 2, getChannelData: () => new Float32Array(Math.min(n, 64)) });
    const spoken = [], started = [], played = [], asked = [], dropped = [];
    const node = kind => () => ({ gain: param(), frequency: param(), detune: param(), Q: param(), pan: param(), threshold: param(), ratio: param(), attack: param(), release: param(), connect() {}, start(t) { if (kind === 'BufferSource' && this.buffer && this.buffer.voice) spoken.push([this.buffer.voice, t]); started.push(kind); }, stop() {} });
    const context = () => { const c = { state: 'running', currentTime: 0, sampleRate: 32000, destination: {}, createBuffer: (_, n) => buffer(n), startRendering: () => { setImmediate(() => c.oncomplete({ renderedBuffer: buffer(99) })); } };
      ['Gain', 'DynamicsCompressor', 'Convolver', 'Oscillator', 'BiquadFilter', 'BufferSource', 'StereoPanner'].forEach(k => { c[`create${k}`] = node(k); }); return c; };
    const ac = context(), bank = new Map();
    const s = { URL: Object.assign(function (a, b) { return new URL(a, b); }, { revokeObjectURL: u => dropped.push(u) }), Float32Array, setTimeout, OfflineAudioContext: function () { return context(); }, BOOHA_MEDIA: w.BOOHA_MEDIA, MuenbaStories: w.MuenbaStories,
      BoohaSFX: { filesOnly: () => files, context: () => ac, unlock() {}, isRunning: () => true, toFile: () => `blob:${played.length}`, buffer: n => bank.get(n) || null,
        load: async (n, url) => { asked.push(url); if (voices) bank.set(n, Object.assign(buffer(99), { voice: n })); return voices; },
        playFile: (url, o) => { played.push(url); return { el: { currentTime: 1.5 }, stop() {}, o }; } } };
    s.window = s; vm.createContext(s); vm.runInContext(read('js/muenba-catch-sound.js'), s);
    const M = s.MuenbaCatchSound, story = s.MuenbaStories.tinklet, d = story.fresh;
    assert.strictEqual(await M.load(story, d), voices);
    assert.strictEqual(asked.length, 13); assert.ok(asked.every(u => /^https:\/\/[^/]+\/muenba\/(tinkley|nuppi)\/[a-z0-9-]+\.mp3$/.test(u)), asked[0]);
    assert.strictEqual(M.heard('case-1-say'), voices);
    const line = await M.lineTake(d, d.lines[0], 0).ready, gap = await M.gapTake(d, d.lines[0], 0).ready, q = await M.questionTake(d).ready, song = await M.songTake(d).ready;
    if (voices) {
      const time = (clip, k = 0) => spoken.filter(x => x[0].endsWith(clip))[k][1];
      assert.ok(Math.abs(time('case-1-beat') + d.lines[0].lead - line.watch * 0.6) < 0.05, 'her first strong word is on the beat');
      assert.ok(Math.abs(gap.target - (gap.start + d.lines[0].beats[0]) * 0.6) < 1e-9, 'the missing word lands where she would say it');
      assert.strictEqual(spoken.filter(x => /case-\d-beat/.test(x[0])).length, 5, 'the song has all three lines');
    } else assert.strictEqual(spoken.length, 0);
    assert.strictEqual(song.notes.length, d.lines.reduce((n, l) => n + l.beats.length, 0)); assert.ok(q.target > q.asked * 0.6);
    started.length = 0; const h = M.begin(line, 0); assert.strictEqual(played.length, files ? 1 : 0); assert.strictEqual(started.length, files ? 0 : 1, 'in Safari on a Mac nothing is live'); h.stop();
    line.drop(); assert.strictEqual(line.buf, null); if (files) assert.ok(dropped.length);
  }

  // ── Guessing ───────────────────────────────────────────────────────────
  {
    const g = { guesses: 0 }; vm.createContext(g);
    vm.runInContext(`const TWO = ${/const TWO = (\d+);/.exec(play)[1]};${part(play, '  function guessed() {', '  /* ── 1. find her')}; this.guessed = guessed; this.sure = sure;`, g);
    const lost = () => { try { g.guessed(); return false; } catch (e) { assert.strictEqual(e, 'lost'); return true; } };
    assert.strictEqual(lost(), false, 'one guess is forgiven'); g.sure(); assert.strictEqual(lost(), false, 'a right answer between them starts again'); assert.strictEqual(lost(), true, 'two in a row are not');
    const catching = part(play, '  async function catchWord(', '  function fillGap(');
    assert.ok(catching.includes('if (answer !== -1) guessed();'), 'too late (-1) is never a guess; a wrong word and too many taps are');
    assert.ok(catching.includes('if (answer === D.right) { sure(); return; }'));
    assert.ok(catching.indexOf('guessed();') < catching.indexOf('Sound.say(o.clip)'), 'after one guess the whole line is heard again');
    const learning = part(play, '  async function learn(', '  /* ── 3.');
    assert.ok(learning.includes('const mash = extra > nb;') && learning.includes('if (mash) guessed();'), 'tapping at random is a guess, missing a beat is not');
    assert.ok(!/hint/.test(play), 'nothing points at the right word');
  }

  // ── The hand-over ──────────────────────────────────────────────────────
  const html = read('muenba.html'), at = f => html.indexOf(`<script src="js/${f}"></script>`);
  const order = ['booha-sfx.js', 'utsu-sfx.js', 'muenba-rhythm.js', 'core/media-config.js', 'muenba-stories.js', 'muenba-catch-sound.js', 'muenba-catch.js', 'muenba-nuppi.js', 'muenba-hunt.js', 'muenba-show.js', 'muenba-walk.js', 'muenba.js'].map(at);
  assert.ok(order.every((n, i) => n > 0 && (!i || n > order[i - 1])), 'script order');
  const start = part(world, '  function startGhostSong() {', '  function captureBox() {');
  assert.ok(start.includes('if (captureSession !== session) return;'), 'a song that was left says nothing more');
  assert.ok(start.includes('session.caseResolved = true;') && start.indexOf('caseResolved = true') < start.indexOf('giveCaptureReward(accuracy)'), 'the reading level counts as done');
  assert.ok(start.includes("how === 'broken'") && start.includes('renderCaseIntro();'), 'the reading cards are the way out');
  assert.ok(start.includes('if (state.songsLost >= 2)') && start.includes('returnToKarasuki();'), 'the second lost song ends the visit');
  assert.ok(!/ghostsFound|orbsPending/.test(start), 'ghosts already home are not touched');
  assert.strictEqual((world.match(/if \(CATCH\) CATCH\.stop\(\);/g) || []).length, 1); assert.ok(part(world, '  function cancelCaptureSession() {', '  // Pass 8C').includes('CATCH.stop()'));

  // ── Nuppi: a level first, then who to listen for ─────────────────────
  {
    const week = { orbsPending: 0 }, did = [], all = ghosts.map(id => ({ id, name: id, kana: 'ア' })); let shown = null, level = 'start', left = true;
    const talk = vm.runInNewContext(`(root, show, hide) => { ${part(read('js/muenba-nuppi.js'), '  function talk(d) {', '  const style = ')}; return talk; }`)({ MuenbaStories: w.MuenbaStories }, x => { shown = x; }, () => did.push('hide'));
    const nuppi = talk({ ghosts: all, modes: ['start', 'fresh', 'deep'], weekly: () => week, target: () => (left ? { ghost: all[4] } : null), level: () => level, setLevel: x => { level = x; }, levelHasGhosts: () => left, allDone: () => !left,
      accept: t => { did.push(`hunt ${t.ghost.id}`); return true; }, alert: () => did.push('alert'), give: () => did.push('give'), close: () => did.push('close'), tap() {} });
    nuppi.inRoom(); assert.strictEqual(shown.clip, 'nuppi/hello'); assert.strictEqual(shown.levels.now, 'start');
    shown.levels.pick('deep'); assert.strictEqual(level, 'deep'); assert.strictEqual(shown.find, all[4].id); assert.strictEqual(shown.clip, `nuppi/${stories[all[4].id].hunt}`);
    shown.buttons[0].go(); assert.deepStrictEqual(did.splice(0), [`hunt ${all[4].id}`, 'close']);
    nuppi.caught(all[4], 3, () => did.push('run')); assert.strictEqual(shown.clip, 'nuppi/danger'); assert.strictEqual(shown.find, all[4].id); assert.strictEqual(shown.orbs, 3); shown.buttons[0].go(); assert.deepStrictEqual(did.splice(0), ['run'], 'after a capture there is always a way on');
    week.orbsPending = 3; nuppi.inRoom(); shown.buttons[0].go(); assert.deepStrictEqual(did.splice(0), ['give']); week.orbsPending = 0;
    week.ghostsFound = { [all[0].id]: true }; nuppi.afterGift(); assert.strictEqual(shown.clip, 'nuppi/thanks'); assert.strictEqual(shown.home.length, 1); shown.buttons[1].go(); assert.deepStrictEqual(did.splice(0), ['alert', 'close']);
    all.forEach(g => { week.ghostsFound[g.id] = true; }); nuppi.afterGift(); assert.strictEqual(shown.clip, 'nuppi/all-five'); assert.strictEqual(shown.buttons.map(b => b.en).join(), 'Try another level,Not now', 'levels are left: the week is not over'); assert.ok(!shown.jp.includes('らいしゅう')); left = false; nuppi.inRoom(); assert.strictEqual(shown.clip, 'nuppi/all-five'); assert.strictEqual(shown.buttons.length, 1);
    // An angry ghost: what happened, and only the ways out that are true.
    const names = () => shown.buttons.map(b => b.en).join(), angry = x => nuppi.angry({ pic: 'x', need: 60, fight: () => did.push('fight'), hide: () => did.push('hide'), back: () => did.push('back'), on: () => did.push('on'), ...x });
    angry({ how: '', canHide: true }); assert.strictEqual(names(), 'Fight,Hide'); shown.buttons[1].go(); angry({ how: '', carrying: true }); assert.strictEqual(names(), 'Fight'); shown.buttons[0].go();
    angry({ how: 'lost', accuracy: 40 }); assert.strictEqual(names(), 'Try again,Back to Nuppi'); assert.ok(/40%.*60%/.test(shown.note)); angry({ how: 'won', accuracy: 90 }); assert.strictEqual(names(), 'Keep going'); angry({ how: 'robbed', accuracy: 10 }); shown.buttons[0].go();
    assert.deepStrictEqual(did.splice(0), ['hide', 'hide', 'hide', 'fight', 'hide', 'on'], 'the screen goes away before anything happens');
    assert.ok(read('js/muenba-nuppi.js').includes('scene.clip && Sound.heard(scene.clip)'), 'a line without a recording lights up too');
    // Every way out of a scene takes it away (Escape too), and nobody talks over Nuppi.
    for (const way of ['escapeDangerToHide', 'closeDangerEncounter', 'giveUpDangerEncounter', 'restartHuntAfterCarriedEnergyLoss', 'closeCaptureOverlay', 'cancelCaptureSession']) assert.ok(part(world, `  function ${way}(`, '\n  }\n').includes('stopRhythmCapture();'), way);
    assert.ok(world.includes('lobbyOpen && !NUPPI?.talking()') && read('js/muenba-nuppi.js').includes('b.disabled = on'));
    assert.ok(/resumeWorldMusicAfterCapture\(\);\n    leaveDarkRoom\(\);/.test(world), 'cancelled in any way, he leaves her room: it would start again at once');
    // Cancelled at any moment: nothing waits for ever, and no piece of music stays behind.
    assert.ok(/function tidy\(\) \{\s+dropTakes\(\);/.test(play) && play.includes("endHunt = () => { off(); stop('over'); }") && play.includes("endWait = () => stop('over')") && play.includes('if (mine === run) takes.push(t); else t.drop();'));
    assert.ok(play.includes("if (score >= Math.max(1, take.notes.length * ENOUGH[Math.min(go, 2)]))"), 'the whole song needs a player');
    // His own line first, then the others behind it; tapping "Listen again" fetches nothing.
    const speech = part(read('js/muenba-nuppi.js'), '  async function speak(', '  async function show('); assert.ok(speech.indexOf('Sound.loadNuppi(scene.clip)') < speech.indexOf('if (!replay) fetchRest();') && speech.indexOf('fetchRest') < speech.indexOf('Sound.say(')); assert.ok(!speech.includes('await fetchRest'));
    // The game stands still behind these screens: one that is built but not shown is a freeze.
    assert.ok(part(world, '  function captureBox() {', '    return box;').includes("captureOverlay.classList.add('open')"));
    assert.ok(part(world, '  function renderCaptureReward() {', '    const box = captureBox();').includes('nuppiTalk.caught(ghost, reward.total, leaveCaptureForNuppi)'));
    assert.ok(part(world, '  function stopRhythmCapture() {', '    clearCaseReadGate').includes('NUPPI.hide()'));
    assert.ok(world.includes('if (nuppiTalk) { nuppiTalk.inRoom(); return; }') && world.includes('if (nuppiTalk) { nuppiTalk.afterGift(); return; }'));
    assert.ok(/const DEV_GHOST = DEV_MODE \? /.test(world), 'choosing a ghost by address is for teachers only');
  }

  // ── Japanese a young reader can read ───────────────────────────────────
  for (const file of ['js/muenba-catch.js', 'js/muenba-stories.js', 'js/muenba-nuppi.js', 'js/muenba-hunt.js', 'js/muenba-show.js', 'js/muenba-walk.js']) assert.ok(!/[\u4e00-\u9fff々]/.test(read(file)), `${file}: kana only`);
  console.log('muenba-catch: ok');
})().catch(error => { console.error(error); process.exitCode = 1; });
