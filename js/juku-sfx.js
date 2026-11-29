
// js/juku-sfx.js
// English Juku — the juku sound set. Load AFTER js/booha-sfx.js.
//
// Neutral by rule: a sound never tells right from wrong. Locking a correct
// answer and a wrong one sound exactly the same.
// Quiet by design: a room of tablets multiplies every sound, so the master
// level is low (JUKU_CONFIG.sound.volume) and nothing plays
//   - while a word or sentence clip is playing (clips are tracked here,
//     because juku clips are not <audio> elements on the page),
//   - during the reading round (students are reading aloud),
//   - when the shared Web Audio context is not running yet (it unlocks on
//     the first tap, see booha-sfx.js).
// Synthesized on the shared context, like js/ui/tap-sfx.js: no files to load.

(function () {
  'use strict';
  if (window.BoohaJukuSfx) return;

  const clips = new Set();      // Audio elements juku-tests.js handed us
  const lastAt = {};
  const COOLDOWN_MS = 110;
  // Pentatonic steps: building an answer climbs a friendly scale. The pitch
  // follows position only, so it says nothing about correctness.
  const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760, 2093];

  function cfg() {
    const C = window.JUKU_CONFIG && window.JUKU_CONFIG.sound;
    return Object.assign({ enabled: true, volume: 0.45 }, C || {});
  }

  function clipPlaying() {
    for (const a of clips) {
      if (!a || a.ended || a.paused !== false) { clips.delete(a); continue; }
      return true;
    }
    return false;
  }

  function quiet() {
    if (!cfg().enabled) return true;
    if (document.body && document.body.dataset.jukuPhase === 'reading') return true;
    return clipPlaying();
  }

  function context() {
    const S = window.BoohaSFX;
    const c = S && typeof S.context === 'function' ? S.context() : null;
    return c && c.state === 'running' ? c : null;
  }

  function note(c, out, f, t, len, peak, type, fromF) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(fromF || f, t);
    if (fromF) o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.03);
  }

  function hiss(c, out, t, len, from, to, peak) {
    const n = Math.max(1, Math.floor(c.sampleRate * len));
    const buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(from, t); bp.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(bp); bp.connect(g); g.connect(out); src.start(t);
  }

  const SOUNDS = {
    // a tile placed: bubbly pop climbing the scale with its position
    place(c, o, t, pos) {
      const f = SCALE[Math.min(SCALE.length - 1, Math.max(0, pos | 0))];
      note(c, o, f, t, 0.1, 0.16, 'sine', f * 0.7);
      note(c, o, f * 2, t + 0.015, 0.05, 0.03, 'triangle');
    },
    // a tile taken back: a soft falling bloop
    remove(c, o, t) { note(c, o, 330, t, 0.13, 0.11, 'triangle', 520); },
    // all tiles cleared: a quick downward whoosh
    clear(c, o, t) { hiss(c, o, t, 0.2, 2600, 500, 0.06); note(c, o, 392, t + 0.05, 0.14, 0.06, 'triangle', 600); },
    // a choice picked (can still change): light double tick
    pick(c, o, t) { note(c, o, 988, t, 0.06, 0.1, 'sine', 760); note(c, o, 1319, t + 0.045, 0.08, 0.07); },
    // これで OK！ — the same stamp for every answer
    lock(c, o, t) {
      note(c, o, 196, t, 0.12, 0.2, 'sine', 300);
      hiss(c, o, t, 0.05, 3000, 1500, 0.05);
      note(c, o, 1568, t + 0.06, 0.25, 0.06);
      note(c, o, 2093, t + 0.1, 0.3, 0.04);
    },
    // a new question card slides in
    arrive(c, o, t) { hiss(c, o, t, 0.09, 900, 3200, 0.04); note(c, o, 1175, t + 0.04, 0.07, 0.04); },
    // ✓ ぜんぶ おわった！ — a bouncy little run up
    done(c, o, t) {
      [784, 988, 1175, 1568].forEach((f, i) => note(c, o, f, t + i * 0.075, 0.2, 0.09, 'triangle'));
      note(c, o, 2093, t + 0.32, 0.4, 0.05);
    },
    // a new phase begins: three-note bell, brighter for tests
    phase(c, o, t) { [659, 880, 1319].forEach((f, i) => note(c, o, f, t + i * 0.11, 0.45, 0.08)); },
    // dictation begins: one short calm bell (clips follow quickly)
    listen(c, o, t) { note(c, o, 880, t, 0.3, 0.07); note(c, o, 1320, t + 0.06, 0.25, 0.04); },
    // interval: a sleepy two-note yawn
    rest(c, o, t) { note(c, o, 784, t, 0.5, 0.07, 'sine', 880); note(c, o, 523, t + 0.25, 0.7, 0.06, 'sine', 600); },
    // results / finish line: sparkle
    results(c, o, t) {
      [1047, 1319, 1568, 2093, 2637].forEach((f, i) => note(c, o, f, t + i * 0.06, 0.35, 0.06));
      hiss(c, o, t + 0.05, 0.4, 2000, 7000, 0.03);
    },
    // last ten seconds of a timed section; last three are higher
    tick(c, o, t) { note(c, o, 1760, t, 0.05, 0.05, 'square'); },
    tickHi(c, o, t) { note(c, o, 2349, t, 0.06, 0.06, 'square'); },
    // check-in accepted / survey sent
    ok(c, o, t) { note(c, o, 1047, t, 0.1, 0.1, 'sine', 800); note(c, o, 1568, t + 0.07, 0.22, 0.1); },
    // results reveal (js/juku-reveal.js): a tick per 10% as the total
    // counts up, a pop per section bar, a jingle that grows with the tier
    tally(c, o, t, step) { note(c, o, 880 * Math.pow(2, Math.min(step | 0, 10) / 12), t, 0.06, 0.07, 'triangle'); },
    bar(c, o, t, i) {
      const f = SCALE[Math.min(SCALE.length - 1, 3 + (i | 0) * 2)];
      note(c, o, f, t, 0.16, 0.12, 'sine', f * 0.6); hiss(c, o, t, 0.06, 3000, 1200, 0.04);
    },
    tier(c, o, t, level) {
      const n = Math.max(0, Math.min(4, level | 0));
      const runs = [[523, 659, 784], [523, 659, 784, 1047], [659, 784, 1047, 1319],
                    [784, 1047, 1319, 1568, 2093], [1047, 1319, 1568, 2093, 2637]];
      note(c, o, 130, t, 0.35, 0.2, 'sine', 240);
      runs[n].forEach((f, i) => note(c, o, f, t + 0.05 + i * 0.08, 0.32, 0.1, 'triangle'));
      if (n >= 2) [1, 1.25, 1.5].forEach(m => note(c, o, runs[n][0] * m * 2, t + 0.12 + runs[n].length * 0.08, 0.7, 0.05));
      if (n >= 3) hiss(c, o, t + 0.2, 0.7, 3000, 9000, 0.05);
    },
    // つぎへ in practice: a cheeky swoosh forward
    skip(c, o, t) { hiss(c, o, t, 0.14, 700, 4200, 0.06); note(c, o, 1319, t + 0.07, 0.1, 0.06, 'sine', 900); }
  };

  // Returns true when the sound was scheduled.
  function play(name, arg) {
    const make = SOUNDS[name];
    if (!make || quiet()) return false;
    const now = Date.now();
    if (now - (lastAt[name] || 0) < COOLDOWN_MS) return false;
    lastAt[name] = now;
    const c = context();
    if (!c) return false;
    try {
      const out = c.createGain();
      out.gain.value = Math.max(0, Math.min(1, Number(cfg().volume) || 0));
      out.connect(c.destination);
      make(c, out, c.currentTime + 0.01, arg);
      setTimeout(() => { try { out.disconnect(); } catch (_) {} }, 1200);
      return true;
    } catch (_) { return false; }
  }

  // juku-tests.js hands every word/sentence clip here so cues stay silent
  // while it plays.
  function track(audio) { if (audio) clips.add(audio); return audio; }

  window.BoohaJukuSfx = { play, track, clipPlaying, names: Object.keys(SOUNDS) };
})();
