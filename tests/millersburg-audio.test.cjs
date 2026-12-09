#!/usr/bin/env node
'use strict';

// Millersburg audio pass 1 (Dec 2026): one audio queue. Only a question's
// own clips unlock its answers; an automatic line (a late "New best!" cheer,
// October, feedback) can never cut a question short; a clip that errors,
// is refused, or stalls moves on and marks the sequence as failed; an answer
// to a question whose sound failed still powers Booha but stays out of the
// miss history.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const loadClassicScript = require('./helpers/load-classic-script.cjs');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const A = loadClassicScript(path.join(root, 'js/millersburg-audio.js'));
const E = loadClassicScript(path.join(root, 'js/millersburg-encounter.js'));

// A fake player and clock: the test decides when clips end or fail.
function rig(opts) {
  const o = opts || {};
  const handlers = {};
  const timers = [];
  let clock = 0;
  const player = {
    src: '', duration: NaN, played: [],
    addEventListener(t, fn) { handlers[t] = fn; },
    pause() {},
    play() { this.played.push(this.src); return o.refuse ? Promise.reject(new Error('no')) : (o.hang ? null : Promise.resolve()); },
    fire(t) { handlers[t](); }
  };
  let busy = null;
  const q = A.createAudioQueue({
    player,
    onBusy: (b) => { busy = b; },
    setTimeout: (fn, ms) => { const t = { fn, at: clock + ms, live: true }; timers.push(t); return t; },
    clearTimeout: (t) => { if (t) t.live = false; }
  });
  return {
    q, player,
    busy: () => busy,
    tick(ms) {
      clock += ms;
      timers.filter((t) => t.live && t.at <= clock).forEach((t) => { t.live = false; t.fn(); });
    }
  };
}
const flush = () => new Promise((r) => setImmediate(r));

(async () => {
  // 1. A question plays all its clips, then reports once, not failed.
  {
    const r = rig();
    const reports = [];
    r.q.play(['s.mp3', 'p.mp3'], { kind: 'question', then: (x) => reports.push(x) });
    assert.strictEqual(r.player.src, 's.mp3');
    assert.strictEqual(r.busy(), true, 'music ducks');
    r.player.fire('ended');
    assert.strictEqual(r.player.src, 'p.mp3', 'then the spoken prompt');
    assert.strictEqual(reports.length, 0, 'not done after the first clip');
    r.player.fire('ended');
    assert.deepStrictEqual(reports, [{ failed: false }], 'done after the whole sequence');
    assert.strictEqual(r.busy(), false, 'music comes back');
    r.player.fire('ended');
    assert.strictEqual(reports.length, 1, 'a stray ended event reports nothing');
  }

  // 2. A line during a question is dropped; the question still finishes.
  {
    const r = rig();
    const reports = [];
    r.q.play(['s.mp3'], { kind: 'question', then: (x) => reports.push(x) });
    assert.strictEqual(r.q.play(['best.mp3']), false, 'a late cheer is refused');
    assert.strictEqual(r.player.src, 's.mp3', 'the question keeps playing');
    r.player.fire('ended');
    assert.deepStrictEqual(reports, [{ failed: false }]);
    assert.strictEqual(r.q.play(['best.mp3']), true, 'lines play once the question is done');
  }

  // 3. A line that is playing cannot finish a question that replaces it,
  //    and a replaced sequence never reports.
  {
    const r = rig();
    const lineDone = [];
    const qDone = [];
    r.q.play(['best.mp3'], { then: () => lineDone.push(1) });
    r.q.play(['s.mp3', 'p.mp3'], { kind: 'question', then: (x) => qDone.push(x) });
    r.player.fire('ended');
    assert.strictEqual(qDone.length, 0, 'ending one clip does not finish the question');
    assert.strictEqual(lineDone.length, 0, 'the replaced line never reports');
    r.player.fire('ended');
    assert.strictEqual(qDone.length, 1);
  }

  // 4. A tap (Listen button) may replace a question; the new one reports.
  {
    const r = rig();
    const first = [];
    const second = [];
    r.q.play(['s.mp3'], { kind: 'question', then: () => first.push(1) });
    assert.strictEqual(r.q.play(['s.mp3'], { kind: 'question', then: () => second.push(1) }), true);
    r.player.fire('ended');
    assert.deepStrictEqual([first.length, second.length], [0, 1], 'only the replay reports');
    r.q.play(['s.mp3'], { kind: 'question' });
    assert.strictEqual(r.q.play(['choice.mp3'], { kind: 'tap' }), true, 'a tapped answer clip may play');
  }

  // 5. Failures: an error, a refused play(), or a stall each move on and
  //    mark the sequence failed. A question with no clips counts as failed.
  {
    const r = rig();
    const reports = [];
    r.q.play(['s.mp3', 'p.mp3'], { kind: 'question', then: (x) => reports.push(x) });
    r.player.fire('error');
    assert.strictEqual(r.player.src, 'p.mp3', 'an error moves on');
    r.player.fire('ended');
    assert.deepStrictEqual(reports, [{ failed: true }]);
  }
  {
    const r = rig({ refuse: true });
    const reports = [];
    r.q.play(['s.mp3'], { kind: 'question', then: (x) => reports.push(x) });
    await flush();
    assert.deepStrictEqual(reports, [{ failed: true }], 'a refused play() moves on');
  }
  {
    const r = rig({ hang: true });
    const reports = [];
    r.q.play(['s.mp3', 'p.mp3'], { kind: 'question', then: (x) => reports.push(x) });
    r.tick(A.CLIP_STALL_MS - 1);
    assert.strictEqual(reports.length, 0, 'not before the stall time');
    r.tick(1);
    assert.strictEqual(r.player.src, 'p.mp3', 'a stalled clip is skipped');
    r.tick(A.CLIP_STALL_MS);
    assert.deepStrictEqual(reports, [{ failed: true }]);
  }
  {
    const r = rig();
    const reports = [];
    r.q.play([null, ''], { kind: 'question', then: (x) => reports.push(x) });
    assert.deepStrictEqual(reports, [{ failed: true }], 'no clips: never heard');
  }

  // 6. Each clip gets its own stall time: a long first clip and a slow
  //    second clip are not cut off by one fixed timer for the whole question.
  {
    const r = rig();
    const reports = [];
    r.q.play(['s.mp3', 'p.mp3'], { kind: 'question', then: (x) => reports.push(x) });
    r.player.duration = 9;
    r.player.fire('loadedmetadata');
    r.tick(9000 + A.CLIP_SLACK_MS - 1);
    assert.strictEqual(r.player.src, 's.mp3', 'a 9-second clip is allowed its length');
    r.player.fire('ended');
    r.tick(A.CLIP_STALL_MS - 1);
    assert.strictEqual(reports.length, 0, 'the second clip starts its own timer');
    r.player.fire('ended');
    assert.deepStrictEqual(reports, [{ failed: false }]);
  }

  // 7. stop() ends everything silently.
  {
    const r = rig();
    const reports = [];
    r.q.play(['s.mp3'], { kind: 'question', then: (x) => reports.push(x) });
    r.q.stop();
    r.player.fire('ended');
    r.tick(A.CLIP_STALL_MS * 2);
    assert.strictEqual(reports.length, 0);
    assert.strictEqual(r.q.kind(), null);
  }

  // 8. An unheard answer powers Booha but stays out of the miss history.
  {
    const round = [0, 1].map((n) => ({ id: `q${n}`, type: 'which-sentence', answerIndex: 0, choices: [{ correct: true }, { correct: false }] }));
    let recorded = 0;
    const enc = E.createEncounter(round, { recordAnswer: (h) => { recorded++; return h; } });
    enc.answer(0, { heard: false });
    assert.strictEqual(recorded, 0, 'not recorded');
    assert.strictEqual(enc.correct, 1, 'still counts for power');
    assert.strictEqual(enc.answers[0].heard, false);
    enc.answer(1);
    assert.strictEqual(recorded, 1, 'heard (or not said) is recorded as before');
  }

  // 9. Page wiring.
  {
    const js = read('js/millersburg.js');
    const page = read('millersburg.html');
    const pos = (s) => page.indexOf(`<script src="./${s}"></script>`);
    assert(pos('js/millersburg-audio.js') > 0 && pos('js/millersburg-audio.js') < pos('js/millersburg.js'), 'audio queue loads before the page script');
    assert(!/LOCK_MAX_MS|lockTimer/.test(js), 'no whole-question timer left');
    assert(!/releaseChoices\(\);\s*const done = onQueueEnd/.test(js), 'the queue running out no longer unlocks');
    assert((js.match(/(?<!function )releaseChoices\(\)/g) || []).length === 1, 'one caller of releaseChoices: playQuestion');
    assert(/encounter\.answer\(i, \{ heard \}\)/.test(js), 'unheard answers are flagged');
    assert(/kind: 'tap'/.test(js), 'answer clips are taps');
    for (const f of ['js/millersburg-audio.js', 'js/millersburg.js', 'js/millersburg-encounter.js']) {
      const src = read(f);
      assert(!src.includes('—'), `${f}: no em dashes`);
      assert(!/\p{Extended_Pictographic}/u.test(src), `${f}: no emoji`);
    }
  }

  console.log('Millersburg audio test passed: only the question unlocks its answers, lines never cut a question, per-clip stall timers, failures reported, unheard answers kept out of the miss history.');
})().catch((e) => { console.error(e); process.exit(1); });
