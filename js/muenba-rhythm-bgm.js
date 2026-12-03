/* ============================================================
   Muenba rhythm background music (synthesized, no audio files)
   js/muenba-rhythm-bgm.js

   A strange cemetery soundtrack built from Web Audio nodes while a ghost
   capture rhythm round is on screen. It plays on the same AudioContext as
   the rhythm hit and miss sounds, so it unlocks with them on iPad and
   never depends on a media element.

   The drum and accents are scheduled from the round's own timing formula,
   startAt + travelMs + beat * noteMs, so the beat lands where notes are
   scored. One piece of music grows stranger with the danger level:

     practice  soft drone, gentle music box, quiet drum
     normal    eerie: rubbing pad, whole-tone music box, slow wobble
     danger    harsh: gritty drone, sharper drum, sliding whine, jagged box
     super     danger plus a heartbeat thump, a drifting drone and static

   API: window.MuenbaRhythmBgm.start({ context, mood, startAt, travelMs,
        noteMs, fadeInMs }) and .stop({ fadeMs }). Times are
        performance.now() milliseconds. start() replaces any running track.
   ============================================================ */
(function () {
  'use strict';

  const ROOT_HZ = 110; // A2: low enough to feel heavy, high enough for iPad speakers.
  const LOOKAHEAD_S = 0.16;
  const SCHEDULER_MS = 25;

  const MOODS = {
    practice: {
      volume: 0.16, droneWave: 'triangle', droneDetune: 4, droneCutoff: 420, drive: 0,
      wobbleHz: 0.07, wobbleDepth: 0.25, padGain: 0.035, padIntervals: [7],
      padTremoloHz: 0.18, boxWave: 'sine', boxEvery: 2, boxOffbeat: false,
      boxScale: [0, 3, 5, 7, 10], boxGain: 0.05, jagged: false,
      kickGain: 0.5, accentEvery: 4, noiseClick: 0, heartbeat: false,
      whineGain: 0, staticChance: 0, drift: 0, swellEvery: 0
    },
    normal: {
      volume: 0.18, droneWave: 'sawtooth', droneDetune: 9, droneCutoff: 560, drive: 0,
      wobbleHz: 0.11, wobbleDepth: 0.4, padGain: 0.04, padIntervals: [1, 6],
      padTremoloHz: 0.31, boxWave: 'triangle', boxEvery: 2, boxOffbeat: false,
      boxScale: [0, 2, 4, 6, 8, 10], boxGain: 0.055, jagged: false,
      kickGain: 0.6, accentEvery: 4, noiseClick: 0, heartbeat: false,
      whineGain: 0, staticChance: 0, drift: 0, swellEvery: 8
    },
    danger: {
      volume: 0.2, droneWave: 'sawtooth', droneDetune: 18, droneCutoff: 950, drive: 3.5,
      wobbleHz: 0.23, wobbleDepth: 0.45, padGain: 0.045, padIntervals: [1, 6],
      padTremoloHz: 0.9, boxWave: 'square', boxEvery: 1, boxOffbeat: true,
      boxScale: [0, 1, 3, 5, 6, 8, 10], boxGain: 0.03, jagged: true,
      kickGain: 0.75, accentEvery: 2, noiseClick: 0.18, heartbeat: false,
      whineGain: 0.016, staticChance: 0, drift: 0, swellEvery: 8
    },
    super: {
      volume: 0.22, droneWave: 'sawtooth', droneDetune: 28, droneCutoff: 1200, drive: 6,
      wobbleHz: 0.37, wobbleDepth: 0.5, padGain: 0.05, padIntervals: [1, 6, 11],
      padTremoloHz: 1.6, boxWave: 'square', boxEvery: 1, boxOffbeat: true,
      boxScale: [0, 1, 3, 5, 6, 8, 10], boxGain: 0.03, jagged: true,
      kickGain: 0.8, accentEvery: 2, noiseClick: 0.22, heartbeat: true,
      whineGain: 0.022, staticChance: 0.45, drift: 45, swellEvery: 4
    }
  };

  const noiseBuffers = new WeakMap();
  let current = null;

  function semis(n) { return Math.pow(2, n / 12); }

  function noiseBuffer(ctx) {
    let buffer = noiseBuffers.get(ctx);
    if (buffer) return buffer;
    buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buffer);
    return buffer;
  }

  function driveCurve(amount) {
    const n = 1024;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
    }
    return curve;
  }

  // Small deterministic sequence so each round's music box melody is odd but
  // repeatable rather than white noise.
  function makeRandom(seed) {
    let s = seed >>> 0 || 1;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function envelope(param, t, peak, attack, decay) {
    param.setValueAtTime(0.0001, t);
    param.linearRampToValueAtTime(peak, t + attack);
    param.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  function oneShotOsc(track, type, freq, t, peak, attack, decay, endFreq) {
    const ctx = track.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + attack + decay);
    envelope(gain.gain, t, peak, attack, decay);
    osc.connect(gain);
    gain.connect(track.master);
    osc.start(t);
    osc.stop(t + attack + decay + 0.03);
    return osc;
  }

  function noiseBurst(track, t, peak, duration, filterType, filterFreq, q) {
    const ctx = track.ctx;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    filter.Q.value = q || 0.8;
    const gain = ctx.createGain();
    envelope(gain.gain, t, peak, 0.004, duration);
    src.connect(filter); filter.connect(gain); gain.connect(track.master);
    src.start(t, Math.random() * 0.3);
    src.stop(t + duration + 0.05);
  }

  function buildSustain(track) {
    const { ctx, mood } = track;
    const nodes = track.sustain;

    // Drone: two detuned oscillators, optional grit, a slowly wobbling filter.
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.32;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = mood.droneCutoff;
    filter.Q.value = 4;
    const wobble = ctx.createOscillator();
    const wobbleAmount = ctx.createGain();
    wobble.frequency.value = mood.wobbleHz;
    wobbleAmount.gain.value = mood.droneCutoff * mood.wobbleDepth;
    wobble.connect(wobbleAmount); wobbleAmount.connect(filter.frequency);
    nodes.push(wobble);

    let droneInput = filter;
    if (mood.drive > 0) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = driveCurve(mood.drive);
      shaper.oversample = '2x';
      shaper.connect(filter);
      droneInput = shaper;
    }
    filter.connect(droneGain); droneGain.connect(track.master);

    let drift = null;
    if (mood.drift > 0) {
      drift = ctx.createOscillator();
      const driftAmount = ctx.createGain();
      drift.frequency.value = 0.045;
      driftAmount.gain.value = mood.drift;
      drift.connect(driftAmount);
      track.driftAmount = driftAmount;
      nodes.push(drift);
    }
    [-1, 1].forEach(side => {
      const osc = ctx.createOscillator();
      osc.type = mood.droneWave;
      osc.frequency.value = ROOT_HZ;
      osc.detune.value = side * mood.droneDetune;
      if (drift && side > 0) track.driftAmount.connect(osc.detune);
      osc.connect(droneInput);
      nodes.push(osc);
    });
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = ROOT_HZ / 2;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.35;
    sub.connect(subGain); subGain.connect(track.master);
    nodes.push(sub);

    // Pad: high tones a semitone or tritone apart, so they rub and beat.
    const padGain = ctx.createGain();
    padGain.gain.value = mood.padGain;
    const tremolo = ctx.createOscillator();
    const tremoloAmount = ctx.createGain();
    tremolo.frequency.value = mood.padTremoloHz;
    tremoloAmount.gain.value = mood.padGain * 0.6;
    tremolo.connect(tremoloAmount); tremoloAmount.connect(padGain.gain);
    padGain.connect(track.master);
    nodes.push(tremolo);
    [0].concat(mood.padIntervals).forEach(interval => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = ROOT_HZ * 4 * semis(interval);
      osc.connect(padGain);
      nodes.push(osc);
    });
    track.padGain = padGain;

    // Whine: a thin high tone sliding up and down in danger rounds.
    if (mood.whineGain > 0) {
      const whine = ctx.createOscillator();
      const whineGain = ctx.createGain();
      const slide = ctx.createOscillator();
      const slideAmount = ctx.createGain();
      whine.type = 'sine';
      whine.frequency.value = 1500;
      slide.frequency.value = 0.17;
      slideAmount.gain.value = 420;
      slide.connect(slideAmount); slideAmount.connect(whine.frequency);
      whineGain.gain.value = mood.whineGain;
      whine.connect(whineGain); whineGain.connect(track.master);
      nodes.push(whine, slide);
    }

    const t = ctx.currentTime;
    nodes.forEach(node => { try { node.start(t); } catch (_) {} });
  }

  function scheduleBeat(track, k, t) {
    const { mood, noteS } = track;
    if (k < 0) {
      // Pre-roll during note travel: a soft tick so the pulse is audible
      // before the first note reaches the line.
      oneShotOsc(track, 'sine', 1900, t, 0.045, 0.002, 0.03);
      return;
    }
    const accent = k % mood.accentEvery === 0;
    const kick = mood.kickGain * (accent ? 1 : 0.6);
    oneShotOsc(track, 'sine', 170, t, kick, 0.003, 0.24, 52);
    oneShotOsc(track, 'triangle', 1100, t, kick * 0.12, 0.001, 0.018);
    if (mood.noiseClick > 0) noiseBurst(track, t, mood.noiseClick * (accent ? 1 : 0.7), 0.035, 'highpass', 2600);
    if (mood.heartbeat) {
      const dub = t + noteS * 0.22;
      oneShotOsc(track, 'sine', 120, dub, kick * 0.55, 0.003, 0.16, 48);
    }

    if (k % mood.boxEvery === 0) {
      const at = mood.boxOffbeat ? t + noteS / 2 : t;
      const degree = mood.boxScale[Math.floor(track.random() * mood.boxScale.length)];
      let freq = ROOT_HZ * 8 * semis(degree);
      if (mood.jagged && track.random() < 0.35) freq *= track.random() < 0.5 ? 0.5 : 2;
      const detune = mood.jagged ? (track.random() - 0.5) * 0.04 : 0;
      oneShotOsc(track, mood.boxWave, freq * (1 + detune), at, mood.boxGain, 0.004, mood.jagged ? 0.18 : 0.6);
      if (!mood.jagged) oneShotOsc(track, 'sine', freq * 2.01, at, mood.boxGain * 0.25, 0.004, 0.3);
    }

    if (mood.staticChance > 0 && track.random() < mood.staticChance) {
      noiseBurst(track, t + noteS / 2, 0.09, 0.05 + track.random() * 0.05, 'bandpass', 1800 + track.random() * 2400, 2.5);
    }

    if (mood.swellEvery > 0 && k > 0 && k % mood.swellEvery === 0) {
      // A ghostly glide that rises across two beats and cuts off.
      const length = noteS * 2;
      const ctx = track.ctx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(ROOT_HZ * 2, t);
      osc.frequency.exponentialRampToValueAtTime(ROOT_HZ * 2 * semis(mood.jagged ? 6 : 7), t + length);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.07, t + length * 0.95);
      gain.gain.linearRampToValueAtTime(0.0001, t + length);
      osc.connect(gain); gain.connect(track.master);
      osc.start(t); osc.stop(t + length + 0.02);
    }
  }

  function perfToCtx(track, ms) {
    return track.ctx.currentTime + (ms - performance.now()) / 1000;
  }

  function pump(track) {
    if (current !== track) return;
    const horizon = track.ctx.currentTime + LOOKAHEAD_S;
    for (;;) {
      const beatMs = track.beatZeroAt + track.nextBeat * track.noteMs;
      const t = perfToCtx(track, beatMs);
      if (t > horizon) break;
      if (t >= track.ctx.currentTime - 0.01) {
        try { scheduleBeat(track, track.nextBeat, Math.max(t, track.ctx.currentTime)); } catch (_) {}
      }
      track.nextBeat += 1;
    }
  }

  function stop(options) {
    const track = current;
    if (!track) return;
    current = null;
    const fadeS = Math.max(0.02, ((options && options.fadeMs) || 250) / 1000);
    window.clearInterval(track.timer);
    try {
      const t = track.ctx.currentTime;
      track.master.gain.cancelScheduledValues(t);
      track.master.gain.setValueAtTime(track.master.gain.value, t);
      track.master.gain.linearRampToValueAtTime(0, t + fadeS);
    } catch (_) {}
    window.setTimeout(() => {
      track.sustain.forEach(node => { try { node.stop(); } catch (_) {} });
      try { track.master.disconnect(); } catch (_) {}
    }, fadeS * 1000 + 80);
  }

  function start(options) {
    stop({ fadeMs: 60 });
    const ctx = options && options.context;
    const mood = MOODS[options && options.mood] || MOODS.normal;
    const noteMs = Number(options && options.noteMs);
    if (!ctx || !(noteMs > 0) || typeof ctx.createOscillator !== 'function') return false;
    try {
      const travelMs = Number(options.travelMs) || 0;
      const startAt = Number(options.startAt) || performance.now();
      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      const track = {
        ctx, mood, master, noteMs,
        noteS: noteMs / 1000,
        beatZeroAt: startAt + travelMs,
        sustain: [],
        random: makeRandom(Math.round(startAt) ^ 0x5bd1e995),
        timer: 0,
        nextBeat: 0
      };
      // First beat to schedule: never in the past, and pre-roll ticks only
      // from the end of the countdown (startAt) onward.
      const now = performance.now();
      const fromMs = Math.max(now, startAt);
      track.nextBeat = Math.ceil((fromMs - track.beatZeroAt) / noteMs - 1e-6);
      buildSustain(track);
      const fadeS = Math.max(0.15, (Number(options.fadeInMs) || 400) / 1000);
      const t = ctx.currentTime;
      master.gain.setValueAtTime(0, t);
      master.gain.linearRampToValueAtTime(mood.volume, t + fadeS);
      current = track;
      pump(track);
      track.timer = window.setInterval(() => pump(track), SCHEDULER_MS);
      return true;
    } catch (_) {
      current = null;
      return false;
    }
  }

  window.MuenbaRhythmBgm = {
    start,
    stop,
    isPlaying: () => !!current,
    moods: Object.keys(MOODS)
  };
})();
