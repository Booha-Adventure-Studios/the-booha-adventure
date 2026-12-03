/* ══════════════════════════════════════════════════════════════
   snap-sfx.js  —  Mister Happy's Snap: loud, funny, code-made sounds
   (no audio files). Plays on the shared js/booha-sfx.js AudioContext,
   so the iPad tap-unlock and interruption handling are the same as the
   rest of the app. Load booha-sfx.js first.

   SnapSFX.play(name, opts)   one-shot sound (see SOUNDS below)
   SnapSFX.stopRoll()         cut the arming drumroll short
   SnapSFX.music(level)       'menu' | 'game' | 'results' | 'off'
                              (Happy House music, ducked during play)
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SnapSFX) return;

  var bus = null;      // master gain -> compressor -> speakers
  var ctxRef = null;
  var noiseBuf = null;
  var roll = null;     // { gain } of the current drumroll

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
      bus.gain.value = 1.0;            // loud is better: the compressor keeps it clean
      var makeup = c.createGain();
      makeup.gain.value = 1.2;
      bus.connect(comp);
      comp.connect(makeup);
      makeup.connect(c.destination);
      noiseBuf = null;
    }
    return c;
  }

  function noise(c) {
    if (noiseBuf) return noiseBuf;
    var len = Math.floor(c.sampleRate * 1.0);
    noiseBuf = c.createBuffer(1, len, c.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }

  /* A shaped oscillator note. o: type, gain, slideTo, attack, vibrato
     {rate, depth}, filter {type, freq, q}, out (node). */
  function tone(c, freq, at, dur, o) {
    o = o || {};
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, at);
    if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(o.slideTo, at + dur);
    if (o.vibrato) {
      var lfo = c.createOscillator(), lg = c.createGain();
      lfo.frequency.value = o.vibrato.rate; lg.gain.value = o.vibrato.depth;
      lfo.connect(lg); lg.connect(osc.frequency);
      lfo.start(at); lfo.stop(at + dur + 0.05);
    }
    var peak = o.gain == null ? 0.4 : o.gain;
    var atk = o.attack || 0.005;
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
    node.connect(g);
    g.connect(o.out || bus);
    osc.start(at); osc.stop(at + dur + 0.05);
  }

  function burst(c, at, dur, o) {
    o = o || {};
    var src = c.createBufferSource();
    src.buffer = noise(c);
    var f = c.createBiquadFilter();
    f.type = o.type || 'highpass'; f.frequency.value = o.freq || 2000; f.Q.value = o.q || 0.8;
    var g = c.createGain();
    g.gain.setValueAtTime(o.gain == null ? 0.4 : o.gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f); f.connect(g); g.connect(o.out || bus);
    src.start(at); src.stop(at + dur + 0.02);
  }

  var SOUNDS = {
    // UI
    tap: function (c, t) {
      tone(c, 420, t, 0.09, { slideTo: 980, gain: 0.55 });
      burst(c, t, 0.025, { freq: 3000, gain: 0.25 });
    },
    select: function (c, t) {
      tone(c, 880, t, 0.05, { type: 'triangle', gain: 0.4 });
      tone(c, 1320, t + 0.04, 0.07, { type: 'triangle', gain: 0.35 });
    },
    ready: function (c, t) {
      [660, 880, 1320].forEach(function (f, i) { tone(c, f, t + i * 0.13, 0.11, { type: 'square', gain: 0.22 }); });
    },
    // arming: a snare roll that swells until TAP! (opts.ms = how long)
    roll: function (c, t, opts) {
      var ms = Math.max(200, (opts && opts.ms) || 1000);
      var g = c.createGain();
      g.gain.setValueAtTime(0.6, t);
      g.gain.linearRampToValueAtTime(1.6, t + ms / 1000);
      g.connect(bus);
      for (var x = 0; x < ms / 1000; x += 0.045) burst(c, t + x, 0.04, { type: 'bandpass', freq: 1800, q: 0.9, gain: 0.9, out: g });
      roll = { gain: g };
    },
    go: function (c, t) {
      [523, 659, 784].forEach(function (f) { tone(c, f, t, 0.22, { type: 'square', gain: 0.2 }); });
      tone(c, 150, t, 0.18, { slideTo: 50, gain: 0.8 });                 // kick
      burst(c, t, 0.3, { freq: 5000, gain: 0.45 });                       // crash
    },
    snap: function (c, t) {
      tone(c, 1300, t, 0.1, { slideTo: 130, gain: 0.95, hold: 0.1 });     // POP
      burst(c, t, 0.035, { freq: 2500, gain: 0.7 });
      tone(c, 1900, t + 0.06, 0.05, { type: 'triangle', gain: 0.45 });   // woodblock
    },
    yourTurn: function (c, t) {                                           // slide whistle up
      tone(c, 520, t, 0.42, { slideTo: 1700, gain: 0.5, vibrato: { rate: 9, depth: 18 } });
    },
    tick: function (c, t) { tone(c, 1500, t, 0.05, { type: 'square', gain: 0.55, hold: 0.2, filter: { type: 'bandpass', freq: 1500, q: 3 } }); },
    tickHigh: function (c, t) { tone(c, 2100, t, 0.05, { type: 'square', gain: 0.7, hold: 0.2, filter: { type: 'bandpass', freq: 2100, q: 3 } }); },
    // outcomes
    correct: function (c, t) {                                            // coin ba-DING + sparkle
      tone(c, 988, t, 0.08, { type: 'square', gain: 0.35 });
      tone(c, 1319, t + 0.08, 0.4, { type: 'square', gain: 0.35, hold: 0.2 });
      [2093, 2637, 3136, 4186].forEach(function (f, i) { tone(c, f, t + 0.12 + i * 0.05, 0.12, { gain: 0.14 }); });
    },
    wrong: function (c, t) {                                              // sad trombone
      var lp = { type: 'lowpass', freq: 1300, q: 1 };
      tone(c, 392, t, 0.2, { type: 'sawtooth', gain: 0.4, filter: lp });
      tone(c, 370, t + 0.2, 0.2, { type: 'sawtooth', gain: 0.4, filter: lp });
      tone(c, 349, t + 0.4, 0.2, { type: 'sawtooth', gain: 0.4, filter: lp });
      tone(c, 330, t + 0.6, 0.55, { type: 'sawtooth', gain: 0.45, filter: lp, vibrato: { rate: 6, depth: 9 }, hold: 0.7 });
    },
    honk: function (c, t) {                                               // clown horn: HONK HONK
      var bp = { type: 'bandpass', freq: 950, q: 1.6 };
      [0, 0.22].forEach(function (d) {
        tone(c, 340, t + d, 0.17, { type: 'sawtooth', slideTo: 300, gain: 0.9, filter: bp, attack: 0.01 });
        tone(c, 428, t + d, 0.17, { type: 'square', slideTo: 380, gain: 0.5, filter: bp, attack: 0.01 });
      });
    },
    timeup: function (c, t) {                                             // boing
      tone(c, 260, t, 0.55, { slideTo: 95, gain: 0.6, vibrato: { rate: 18, depth: 45 }, hold: 0.3 });
    },
    noSnap: function (c, t) {                                             // kazoo "meh"
      tone(c, 210, t, 0.4, { type: 'sawtooth', slideTo: 170, gain: 0.85, filter: { type: 'bandpass', freq: 800, q: 2 }, vibrato: { rate: 7, depth: 6 } });
    },
    streak: function (c, t) {
      [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(c, f, t + i * 0.06, 0.1, { type: 'square', gain: 0.24 }); });
    },
    chuckle: function (c, t) {                                            // Mister Happy: heh heh heh
      var bp = { type: 'bandpass', freq: 900, q: 2.5 };
      [0, 0.13, 0.26].forEach(function (d, i) { tone(c, 270 - i * 15, t + d, 0.1, { type: 'sawtooth', slideTo: 210 - i * 15, gain: 1.0, filter: bp }); });
    },
    laugh: function (c, t) {                                              // Mister Happy wins: HA HA HA HAAA
      var bp = { type: 'bandpass', freq: 1000, q: 2.2 };
      [300, 285, 270, 255].forEach(function (f, i) { tone(c, f, t + i * 0.17, 0.12, { type: 'sawtooth', slideTo: f * 0.8, gain: 1.0, filter: bp }); });
      tone(c, 240, t + 0.7, 0.7, { type: 'sawtooth', slideTo: 150, gain: 1.0, filter: bp, vibrato: { rate: 8, depth: 14 }, hold: 0.5 });
    },
    fanfare: function (c, t) {                                            // ta-da-da-DAAA
      var lp = { type: 'lowpass', freq: 2600, q: 0.8 };
      [392, 523, 659].forEach(function (f, i) { tone(c, f, t + i * 0.13, 0.12, { type: 'sawtooth', gain: 0.32, filter: lp }); });
      tone(c, 784, t + 0.39, 0.3, { type: 'sawtooth', gain: 0.36, filter: lp });
      [523, 659, 784, 1047].forEach(function (f) { tone(c, f, t + 0.72, 0.75, { type: 'sawtooth', gain: 0.22, filter: lp, hold: 0.5 }); });
      burst(c, t + 0.72, 0.5, { freq: 6000, gain: 0.3 });
    },
    whoosh: function (c, t) {                                             // iris swish
      var src = c.createBufferSource(); src.buffer = noise(c);
      var f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
      f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(3200, t + 0.22);
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      src.connect(f); f.connect(g); g.connect(bus);
      src.start(t); src.stop(t + 0.3);
    },
    draw: function (c, t) {                                               // "huh?"
      tone(c, 440, t, 0.18, { type: 'triangle', gain: 0.45 });
      tone(c, 415, t + 0.2, 0.3, { type: 'triangle', slideTo: 560, gain: 0.45 });
    },
  };

  function play(name, opts) {
    var fn = SOUNDS[name];
    if (!fn) return;
    var c = ctx();
    if (!c || c.state !== 'running') return;   // locked until the first tap; never throws
    try { fn(c, c.currentTime + 0.005, opts); } catch (_) {}
  }

  function stopRoll() {
    if (!roll || !ctxRef) return;
    try {
      var t = ctxRef.currentTime;
      roll.gain.gain.cancelScheduledValues(t);
      roll.gain.gain.setValueAtTime(roll.gain.gain.value, t);
      roll.gain.gain.linearRampToValueAtTime(0, t + 0.03);
    } catch (_) {}
    roll = null;
  }

  /* Happy House music under the menus, ducked low during a match so the
     sound effects punch through. Started only from a tap (iPad rule). */
  var LEVELS = { menu: 0.5, game: 0.14, results: 0.5, off: 0 };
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

  window.SnapSFX = { play: play, stopRoll: stopRoll, music: music, names: Object.keys(SOUNDS) };
})();
