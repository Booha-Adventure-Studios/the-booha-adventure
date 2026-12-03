/* ══════════════════════════════════════════════════════════════
   liar-sfx.js  —  The Liar Machine: loud, funny, code-made sounds
   (no audio files). Plays on the shared js/booha-sfx.js AudioContext,
   so the iPad tap-unlock and interruption handling match the rest of
   the app. Load booha-sfx.js first. Same approach as js/snap-sfx.js.

   LiarSFX.play(name)       one-shot sound (see SOUNDS below)
   LiarSFX.music(level)     'menu' | 'game' | 'results' | 'off'
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.LiarSFX) return;

  var bus = null, ctxRef = null, noiseBuf = null;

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
    var peak = o.gain == null ? 0.4 : o.gain, atk = o.attack || 0.005;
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
    g.gain.setValueAtTime(o.gain == null ? 0.4 : o.gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f); f.connect(g); g.connect(bus);
    src.start(at, Math.random() * 0.5); src.stop(at + dur + 0.02);
  }

  // A metal cabinet "clang": a few inharmonic partials that ring and fade.
  function clang(c, at, base, gain) {
    [1, 2.76, 5.4, 8.93].forEach(function (m, i) {
      tone(c, base * m, at, 0.5 - i * 0.08, { type: i ? 'sine' : 'triangle', gain: gain / (i + 1), hold: 0.05 });
    });
  }
  // The fairy lights shaken loose: a glassy tinkle.
  function tinkle(c, at, n, gain) {
    for (var i = 0; i < n; i++) {
      tone(c, 2400 + Math.random() * 2200, at + i * 0.035 + Math.random() * 0.02, 0.18, { gain: gain, hold: 0.05 });
    }
  }
  // The Machine's voice: robotic "HEH" bursts through a mouth-shaped filter.
  function laugh(c, at, pitches, len, gain) {
    var bp = { type: 'bandpass', freq: 1100, q: 2.4 };
    pitches.forEach(function (f, i) {
      tone(c, f, at + i * (len + 0.06), len, { type: 'square', slideTo: f * 0.78, gain: gain, filter: bp, vibrato: { rate: 38, depth: 30 } });
    });
  }

  var SOUNDS = {
    // UI
    tap: function (c, t) { tone(c, 420, t, 0.09, { slideTo: 980, gain: 0.55 }); burst(c, t, 0.025, { freq: 3000, gain: 0.25 }); },
    select: function (c, t) { tone(c, 880, t, 0.05, { type: 'triangle', gain: 0.4 }); tone(c, 1320, t + 0.04, 0.07, { type: 'triangle', gain: 0.35 }); },
    whoosh: function (c, t) { burst(c, t, 0.3, { type: 'bandpass', freq: 500, sweepTo: 3200, q: 0.7, gain: 1.6 }); },
    ready: function (c, t) {
      [660, 880, 1320].forEach(function (f, i) { tone(c, f, t + i * 0.13, 0.11, { type: 'square', gain: 0.22 }); });
      tone(c, 1760, t + 0.42, 0.25, { type: 'square', gain: 0.25, hold: 0.3 });
    },
    // each card: the ticket printer clatters it out
    print: function (c, t) {
      for (var i = 0; i < 7; i++) burst(c, t + i * 0.026, 0.02, { type: 'bandpass', freq: 3200, q: 2, gain: 0.55 });
      tone(c, 1900, t + 0.19, 0.06, { type: 'triangle', gain: 0.3 });
    },
    // a caught lie: the BOOT. Thump, metal clang, fairy-light tinkle.
    boot: function (c, t) {
      tone(c, 140, t, 0.22, { slideTo: 42, gain: 1.0, hold: 0.1 });
      burst(c, t, 0.12, { type: 'lowpass', freq: 900, gain: 0.9 });
      clang(c, t + 0.02, 310, 0.5);
      tinkle(c, t + 0.08, 9, 0.16);
    },
    // a true card confirmed: a small wooden knock
    knock: function (c, t) {
      tone(c, 680, t, 0.07, { type: 'triangle', slideTo: 380, gain: 0.8, hold: 0.1 });
      tone(c, 120, t, 0.09, { slideTo: 70, gain: 0.5, hold: 0.1 });
      tinkle(c, t + 0.04, 2, 0.1);
    },
    // once it's badly damaged: a hiss of steam after each kick
    steam: function (c, t) { burst(c, t, 0.6, { type: 'highpass', freq: 3500, gain: 0.85 }); },
    // fooled: the Machine cackles
    cackle: function (c, t) { laugh(c, t, [420, 400, 380, 360, 330], 0.1, 0.75); },
    // false alarm: "huh?" then a smug little laugh
    huh: function (c, t) {
      tone(c, 300, t, 0.22, { type: 'sawtooth', slideTo: 520, gain: 0.55, filter: { type: 'bandpass', freq: 900, q: 2 } });
      laugh(c, t + 0.3, [380, 350], 0.09, 0.6);
    },
    // a heart cracks
    heart: function (c, t) {
      tone(c, 1800, t, 0.12, { type: 'triangle', slideTo: 900, gain: 0.5, hold: 0.1 });
      burst(c, t + 0.02, 0.12, { type: 'highpass', freq: 3000, gain: 0.45 });
      tone(c, 220, t + 0.12, 0.3, { type: 'sawtooth', slideTo: 110, gain: 0.35, filter: { type: 'lowpass', freq: 900 } });
    },
    combo: function (c, t) { [523, 659, 784, 1047].forEach(function (f, i) { tone(c, f, t + i * 0.055, 0.09, { type: 'square', gain: 0.22 }); }); },
    // wrecked: clang clang crash, then the power dies
    wrecked: function (c, t) {
      clang(c, t, 260, 0.38); clang(c, t + 0.16, 330, 0.32); clang(c, t + 0.34, 210, 0.36);
      burst(c, t + 0.1, 0.8, { type: 'lowpass', freq: 2400, sweepTo: 300, gain: 0.5 });
      tinkle(c, t + 0.15, 16, 0.1);
      tone(c, 900, t + 0.5, 1.0, { type: 'sawtooth', slideTo: 45, gain: 0.28, filter: { type: 'lowpass', freq: 1500 } });
    },
    // out of hearts: the Machine's long victory laugh
    gloat: function (c, t) {
      laugh(c, t, [460, 440, 420, 400, 380, 360], 0.11, 0.85);
      tone(c, 340, t + 1.05, 0.8, { type: 'square', slideTo: 180, gain: 0.6, filter: { type: 'bandpass', freq: 1000, q: 2 }, vibrato: { rate: 9, depth: 20 } });
    },
    fanfare: function (c, t) {
      var lp = { type: 'lowpass', freq: 2600, q: 0.8 };
      [392, 523, 659].forEach(function (f, i) { tone(c, f, t + i * 0.13, 0.12, { type: 'sawtooth', gain: 0.32, filter: lp }); });
      tone(c, 784, t + 0.39, 0.3, { type: 'sawtooth', gain: 0.36, filter: lp });
      [523, 659, 784, 1047].forEach(function (f) { tone(c, f, t + 0.72, 0.75, { type: 'sawtooth', gain: 0.22, filter: lp, hold: 0.5 }); });
      burst(c, t + 0.72, 0.5, { freq: 6000, gain: 0.3 });
    },
    draw: function (c, t) {
      tone(c, 440, t, 0.18, { type: 'triangle', gain: 0.45 });
      tone(c, 415, t + 0.2, 0.3, { type: 'triangle', slideTo: 560, gain: 0.45 });
    },
  };

  function play(name) {
    var fn = SOUNDS[name];
    if (!fn) return;
    var c = ctx();
    if (!c || c.state !== 'running') return;   // locked until the first tap; never throws
    try { fn(c, c.currentTime + 0.005); } catch (_) {}
  }

  /* Happy House music under the menus, ducked low during a run so the
     sounds punch through. Started only from a tap (iPad rule). */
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

  window.LiarSFX = { play: play, music: music, names: Object.keys(SOUNDS) };
})();
