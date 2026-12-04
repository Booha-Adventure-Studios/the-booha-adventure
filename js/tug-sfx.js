/* ══════════════════════════════════════════════════════════════
   tug-sfx.js  —  Beatrix's Tug-o-War: loud, funny, code-made sounds
   (no audio files). Plays on the shared js/booha-sfx.js AudioContext,
   so the iPad tap-unlock and interruption handling match the rest of
   the app. Load booha-sfx.js first. Same approach as js/liar-sfx.js.

   TugSFX.play(name)       one-shot sound (see SOUNDS below)
   TugSFX.music(level)     'menu' | 'duel' | 'results' | 'off'
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.TugSFX) return;

  var bus = null, ctxRef = null, noiseBuf = null;
  var trim = 1;   // per-sound level, so every sound peaks just under full scale

  function ctx() {
    var c = window.BoohaSFX && window.BoohaSFX.context ? window.BoohaSFX.context() : null;
    if (!c) return null;
    if (c !== ctxRef) {
      ctxRef = c;
      var comp = c.createDynamicsCompressor();
      try {
        comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 6;
        comp.attack.value = 0.003; comp.release.value = 0.2;
      } catch (_) {}
      bus = c.createGain();
      bus.gain.value = 1.0;              // loud is better: the compressor keeps it clean
      var makeup = c.createGain();
      makeup.gain.value = 1.2;
      bus.connect(comp); comp.connect(makeup); makeup.connect(c.destination);
      noiseBuf = null;
    }
    return c;
  }

  function noise(c) {
    if (noiseBuf) return noiseBuf;
    var len = Math.floor(c.sampleRate * 1.5);
    noiseBuf = c.createBuffer(1, len, c.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }

  function tone(c, freq, at, dur, o) {
    o = o || {};
    var osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, at);
    if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(o.slideTo, at + dur);
    if (o.vibrato) {
      var lfo = c.createOscillator(), lg = c.createGain();
      lfo.frequency.value = o.vibrato.rate; lg.gain.value = o.vibrato.depth;
      lfo.connect(lg); lg.connect(osc.frequency);
      lfo.start(at); lfo.stop(at + dur + 0.05);
    }
    var peak = (o.gain == null ? 0.4 : o.gain) * trim, atk = o.attack || 0.005;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + atk);
    g.gain.setValueAtTime(peak, at + Math.max(atk, dur * (o.hold == null ? 0.6 : o.hold)));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    var node = osc;
    if (o.filter) {
      var f = c.createBiquadFilter();
      f.type = o.filter.type; f.frequency.value = o.filter.freq; f.Q.value = o.filter.q || 1;
      node.connect(f); node = f;
    }
    node.connect(g); g.connect(bus);
    osc.start(at); osc.stop(at + dur + 0.05);
  }

  function burst(c, at, dur, o) {
    o = o || {};
    var src = c.createBufferSource(); src.buffer = noise(c);
    var f = c.createBiquadFilter();
    f.type = o.type || 'highpass'; f.frequency.value = o.freq || 2000; f.Q.value = o.q || 0.8;
    if (o.sweepTo) f.frequency.exponentialRampToValueAtTime(o.sweepTo, at + dur);
    var g = c.createGain();
    g.gain.setValueAtTime((o.gain == null ? 0.4 : o.gain) * trim, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f); f.connect(g); g.connect(bus);
    src.start(at, Math.random() * 0.5); src.stop(at + dur + 0.02);
  }

  // Beatrix's wings: a buzzing sawtooth, wobbling, through a nasal filter.
  // mood 0 = curious, 1 = cross, 2 = furious.
  function bzz(c, at, dur, mood) {
    var base = [190, 230, 280][mood];
    tone(c, base, at, dur, { type: 'sawtooth', gain: 0.45 + mood * 0.15, slideTo: base * (mood ? 1.25 : 1.08), attack: 0.02, hold: 0.8,
      filter: { type: 'bandpass', freq: 900 + mood * 300, q: 1.6 }, vibrato: { rate: 26 + mood * 10, depth: 18 + mood * 14 } });
    tone(c, base * 2.02, at, dur, { type: 'square', gain: 0.12 + mood * 0.06, attack: 0.02, hold: 0.8,
      filter: { type: 'bandpass', freq: 1600, q: 3 }, vibrato: { rate: 31, depth: 25 } });
  }
  // The rope: a stretched-hemp creak, a few grainy pops.
  function creak(c, at, n, gain) {
    for (var i = 0; i < n; i++) {
      burst(c, at + i * 0.045, 0.04, { type: 'bandpass', freq: 380 + i * 60, q: 6, gain: gain });
    }
    tone(c, 95, at, 0.18, { type: 'sawtooth', slideTo: 120, gain: gain * 0.6, filter: { type: 'lowpass', freq: 500 } });
  }
  // A sticky honey drop: a round "bloop".
  function bloop(c, at, f, gain) { tone(c, f, at, 0.14, { slideTo: f * 2.1, gain: gain, hold: 0.1 }); }

  var SOUNDS = {
    // UI
    tap: function (c, t) { tone(c, 420, t, 0.09, { slideTo: 980, gain: 0.55 }); burst(c, t, 0.025, { freq: 3000, gain: 0.25 }); },
    select: function (c, t) { tone(c, 880, t, 0.05, { type: 'triangle', gain: 0.4 }); tone(c, 1320, t + 0.04, 0.07, { type: 'triangle', gain: 0.35 }); },
    whoosh: function (c, t) { burst(c, t, 0.3, { type: 'bandpass', freq: 500, sweepTo: 3200, q: 0.7, gain: 1.6 }); },
    // 3, 2, 1 ... PULL!
    count: function (c, t) { tone(c, 660, t, 0.14, { type: 'square', gain: 0.3, hold: 0.4 }); creak(c, t + 0.02, 2, 0.35); },
    go: function (c, t) {
      tone(c, 990, t, 0.35, { type: 'square', gain: 0.32, hold: 0.5 });
      tone(c, 1320, t, 0.35, { type: 'square', gain: 0.2, hold: 0.5 });
      burst(c, t, 0.25, { type: 'bandpass', freq: 800, sweepTo: 2600, gain: 0.9 });
      bzz(c, t + 0.1, 0.35, 0);
    },
    // a right answer: heave! The rope creaks and the knot thunks over.
    pull: function (c, t) {
      creak(c, t, 3, 0.5);
      tone(c, 150, t + 0.08, 0.16, { slideTo: 60, gain: 0.5, hold: 0.1 });
      tone(c, 523, t + 0.05, 0.08, { type: 'square', gain: 0.3, filter: { type: 'lowpass', freq: 2200 } });
      tone(c, 784, t + 0.12, 0.14, { type: 'square', gain: 0.3, filter: { type: 'lowpass', freq: 2600 } });
    },
    // a right answer on a honey card: a big double heave and sticky drips
    honeyPull: function (c, t) {
      SOUNDS.pull(c, t);
      creak(c, t + 0.18, 3, 0.5);
      tone(c, 130, t + 0.26, 0.2, { slideTo: 50, gain: 0.5, hold: 0.1 });
      bloop(c, t + 0.3, 420, 0.5); bloop(c, t + 0.42, 560, 0.45); bloop(c, t + 0.52, 360, 0.45);
      [1047, 1319, 1568].forEach(function (f, i) { tone(c, f, t + 0.3 + i * 0.07, 0.16, { type: 'triangle', gain: 0.25 }); });
    },
    // a honey card comes up: a sweet chime and a glug
    honey: function (c, t) {
      [784, 988, 1175, 1568].forEach(function (f, i) { tone(c, f, t + i * 0.06, 0.25, { type: 'triangle', gain: 0.3, hold: 0.2 }); });
      bloop(c, t + 0.28, 300, 0.55); bloop(c, t + 0.38, 380, 0.5);
    },
    // first miss: Beatrix buzzes over, curious. Plus a wrong-answer honk.
    buzz: function (c, t) {
      tone(c, 220, t, 0.18, { type: 'square', slideTo: 150, gain: 0.45, filter: { type: 'lowpass', freq: 1400 } });
      bzz(c, t + 0.08, 0.55, 0);
    },
    // second miss in a row: she's cross. Louder, higher, wobblier.
    angry: function (c, t) {
      tone(c, 200, t, 0.2, { type: 'square', slideTo: 120, gain: 0.5, filter: { type: 'lowpass', freq: 1400 } });
      bzz(c, t + 0.06, 0.7, 1);
      bzz(c, t + 0.4, 0.35, 2);
    },
    // a tap while dizzy: a wobbly cartoon "boing"
    dizzy: function (c, t) { tone(c, 300, t, 0.3, { type: 'triangle', slideTo: 520, gain: 0.35, vibrato: { rate: 14, depth: 60 } }); },
    // third miss: the dive ... ZAP ... boing
    sting: function (c, t) {
      bzz(c, t, 0.4, 2);
      tone(c, 1600, t + 0.05, 0.4, { type: 'sawtooth', slideTo: 300, gain: 0.35, filter: { type: 'lowpass', freq: 3000 } });
      burst(c, t + 0.42, 0.08, { type: 'highpass', freq: 2500, gain: 1.0 });
      tone(c, 2400, t + 0.42, 0.1, { type: 'square', slideTo: 800, gain: 0.5 });
      tone(c, 180, t + 0.5, 0.5, { type: 'triangle', slideTo: 520, gain: 0.7, vibrato: { rate: 18, depth: 70 } });
    },
    // the rope snaps: a whip crack and a slack twang
    snap: function (c, t) {
      burst(c, t, 0.06, { type: 'highpass', freq: 1500, gain: 1.4 });
      tone(c, 90, t, 0.12, { slideTo: 40, gain: 0.9, hold: 0.1 });
      tone(c, 160, t + 0.05, 0.7, { type: 'sawtooth', slideTo: 70, gain: 0.35, filter: { type: 'lowpass', freq: 700 }, vibrato: { rate: 9, depth: 12 } });
    },
    // time up at dead centre
    sudden: function (c, t) {
      [0, 0.18, 0.36].forEach(function (d) { tone(c, 880, t + d, 0.12, { type: 'square', gain: 0.35 }); });
      tone(c, 220, t + 0.55, 0.5, { type: 'sawtooth', gain: 0.4, filter: { type: 'lowpass', freq: 1200 }, vibrato: { rate: 7, depth: 10 } });
    },
    // time up at dead centre with a word to spell: Beatrix buzzes in, a
    // rising chime
    spell: function (c, t) {
      bzz(c, t, 0.4, 0);
      [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(c, f, t + 0.3 + i * 0.07, 0.2, { type: 'triangle', gain: 0.35, hold: 0.3 }); });
    },
    // a right letter in the Spelling Bee: a bright pop
    letter: function (c, t) {
      tone(c, 700, t, 0.08, { type: 'square', slideTo: 1400, gain: 0.3, filter: { type: 'lowpass', freq: 3000 } });
      tone(c, 1760, t + 0.05, 0.1, { type: 'triangle', gain: 0.3 });
    },
    // the last seconds
    tick: function (c, t) { tone(c, 1500, t, 0.04, { type: 'square', gain: 0.25, hold: 0.2 }); burst(c, t, 0.02, { freq: 4000, gain: 0.2 }); },
    // a win: the rope gets hauled in and a fanfare
    win: function (c, t) {
      creak(c, t, 4, 0.5);
      var lp = { type: 'lowpass', freq: 2600, q: 0.8 };
      [392, 523, 659].forEach(function (f, i) { tone(c, f, t + 0.15 + i * 0.13, 0.12, { type: 'sawtooth', gain: 0.32, filter: lp }); });
      tone(c, 784, t + 0.54, 0.3, { type: 'sawtooth', gain: 0.36, filter: lp });
      [523, 659, 784, 1047].forEach(function (f) { tone(c, f, t + 0.87, 0.75, { type: 'sawtooth', gain: 0.22, filter: lp, hold: 0.5 }); });
      burst(c, t + 0.87, 0.5, { freq: 6000, gain: 0.3 });
    },
  };

  /* Measured peaks, rendered offline: the busiest sounds are turned down so
     nothing clips (each peaks under 0.95 of full scale). */
  var TRIM = { tap: 0.9, spell: 0.72, whoosh: 0.62, go: 0.55, pull: 0.38, honeyPull: 0.38, angry: 0.42, sting: 0.32, snap: 0.22, win: 0.5 };
  function play(name) {
    var fn = SOUNDS[name];
    if (!fn) return;
    var c = ctx();
    if (!c || c.state !== 'running') return;   // locked until the first tap; never throws
    trim = TRIM[name] || 1;
    try { fn(c, c.currentTime + 0.005); } catch (_) {}
    trim = 1;
  }

  /* Happy House music under the menus, ducked low during a duel so the
     sounds punch through. Started only from a tap (iPad rule). */
  var LEVELS = { menu: 0.5, duel: 0.14, results: 0.5, off: 0 };
  var bgm = null, level = 'off', hidden = false;
  function music(next) {
    if (!(next in LEVELS)) return;
    level = next;
    if (next === 'off') { if (bgm) { try { bgm.pause(); } catch (_) {} } return; }
    if (!bgm) {
      try { bgm = new Audio('assets/happy_house/happy-house.mp3'); bgm.loop = true; } catch (_) { bgm = null; return; }
    }
    if (window.BoohaSFX && window.BoohaSFX.setVolume) window.BoohaSFX.setVolume(bgm, LEVELS[next]);
    else bgm.volume = LEVELS[next];
    if (!hidden && bgm.paused) { var p = bgm.play(); if (p && p.catch) p.catch(function () {}); }
  }
  document.addEventListener('visibilitychange', function () {
    hidden = document.visibilityState === 'hidden';
    if (!bgm) return;
    if (hidden) { try { bgm.pause(); } catch (_) {} }
    else if (level !== 'off') { var p = bgm.play(); if (p && p.catch) p.catch(function () {}); }
  });

  window.TugSFX = { play: play, music: music, names: Object.keys(SOUNDS) };
})();
