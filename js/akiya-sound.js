/* ============================================================
   Akiya sounds
   js/akiya-sound.js

   Everything is made in code. A low bed (wind and a sour hum) runs the
   whole time; each room adds its own small sound; the house knocks and
   creaks from the rooms next door. `pan` is -1 (left) to 1 (right), `far`
   is 0 (here) to 1 (somewhere else in the house).

   Safari on a Mac may not let live sound be heard (js/booha-sfx.js), so there
   the bed is one looping audio file and every sound becomes a small file.
   ============================================================ */
(function () {
  'use strict';

  let ctx = null, bus = null, noiseBuf = null;
  let muted = false;

  const S = window.BoohaSFX;
  const FILES = !!(S && S.filesOnly && S.filesOnly());
  const BED_SECONDS = 100 / 7;             // one breath of the wind, so the loop has no seam
  const playing = new Set();
  let bedFile = null, bedLevel = 1, hushTimer = 0, resting = false;

  function makeNoise(c) {
    const buffer = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buffer;
  }
  // Draw on a recorder with the same tools as live, then give the tools back.
  function record(seconds, draw) {
    const tape = S.recorder(seconds, 2), before = [ctx, bus];
    ctx = tape.context; bus = ctx.createGain();
    try {
      const limit = ctx.createDynamicsCompressor();
      bus.connect(limit); limit.connect(ctx.destination);
      if (!noiseBuf) noiseBuf = makeNoise(ctx);
      draw();
    } finally { [ctx, bus] = before; }
    return tape.file();
  }
  const quieten = file => { if (file.sound) file.sound.el.volume = 0; };
  const bedVolume = () => { if (bedFile && bedFile.sound) bedFile.sound.el.volume = muted ? 0 : bedLevel; };
  function wakeFiles() {
    resting = false;
    if (!bedFile) {
      const mine = bedFile = { sound: null };
      const failed = () => { if (bedFile === mine) bedFile = null; };       // the next tap tries again
      record(BED_SECONDS, bed).then(url => {
        mine.sound = S.playFile(url, { loop: true, volume: muted ? 0 : bedLevel, onFail: failed });
        if (resting) mine.sound.pause();
      }).catch(failed);
    } else if (bedFile.sound && bedFile.sound.el.paused) bedFile.sound.resume().catch(() => {});
    return true;
  }
  function playAsFile(name, options) {
    record(5.5, () => SOUNDS[name](0.01, options)).then(url => {
      const file = { sound: null }, done = () => { playing.delete(file); URL.revokeObjectURL(url); };
      if (muted || resting || !bedLevel) { done(); return; }
      playing.add(file);
      file.sound = S.playFile(url, { onEnd: done, onFail: done });
    }).catch(() => {});
  }

  function wake() {
    if (FILES) return wakeFiles();
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      if (!ctx) {
        ctx = new AC();
        bus = ctx.createGain();
        bus.gain.value = muted ? 0 : 1;
        const limit = ctx.createDynamicsCompressor();
        bus.connect(limit); limit.connect(ctx.destination);
        noiseBuf = makeNoise(ctx);
        bed();
      }
      if (ctx.state !== 'running' && ctx.resume) ctx.resume().catch(() => {});
      return true;
    } catch (_) { return false; }
  }

  function out(level, pan = 0, far = 0) {
    const g = ctx.createGain(), f = ctx.createBiquadFilter();
    g.gain.value = level * (1 - 0.45 * far);
    f.type = 'lowpass'; f.frequency.value = 9000 * Math.pow(1 - far, 2) + 420;
    g.connect(f);
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
      f.connect(p); p.connect(bus);
    } else f.connect(bus);
    return g;
  }
  function tone(to, t, freq, peak, decay, type = 'sine', end = 0) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (end) o.frequency.exponentialRampToValueAtTime(end, t + decay);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g); g.connect(to); o.start(t); o.stop(t + decay + 0.05);
  }
  function hiss(to, t, peak, dur, type, freq, end = 0, q = 1, attack = 0.008) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true;
    f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t);
    if (end) f.frequency.exponentialRampToValueAtTime(end, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(to); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  function bed() {
    const wind = ctx.createBufferSource(), wf = ctx.createBiquadFilter(), wg = ctx.createGain();
    wind.buffer = noiseBuf; wind.loop = true;
    wf.type = 'bandpass'; wf.frequency.value = 260; wf.Q.value = 1.6; wg.gain.value = 0.05;
    wind.connect(wf); wf.connect(wg); wg.connect(bus); wind.start();
    const slow = ctx.createOscillator(), sg = ctx.createGain();
    slow.frequency.value = 0.07; sg.gain.value = 130; slow.connect(sg); sg.connect(wf.frequency); slow.start();
    [[55, 0.05], [58.3, 0.035], [82.7, 0.014]].forEach(([freq, level]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = freq; g.gain.value = level; o.connect(g); g.connect(bus); o.start();
    });
  }

  const SOUNDS = {
    // A floorboard under Booha, or under something else.
    board(t, o) {
      const to = out(0.3 * (o.level || 1), o.pan, o.far);
      tone(to, t, 74 + Math.random() * 22, 0.55, 0.13, 'sine', 46);
      hiss(to, t, 0.22, 0.09, 'bandpass', 380 + Math.random() * 240, 0, 2);
    },
    creak(t, o) {
      const to = out(0.5 * (o.level || 1), o.pan, o.far);
      const osc = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      const base = 62 + Math.random() * 40, d = 0.5 + Math.random() * 0.5;
      osc.type = 'sawtooth'; osc.frequency.setValueAtTime(base, t);
      osc.frequency.linearRampToValueAtTime(base * 1.6, t + d * 0.6);
      osc.frequency.linearRampToValueAtTime(base * 1.2, t + d);
      f.type = 'bandpass'; f.frequency.value = 640 + Math.random() * 260; f.Q.value = 7;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.9, t + 0.09);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      osc.connect(f); f.connect(g); g.connect(to); osc.start(t); osc.stop(t + d + 0.05);
    },
    knock(t, o) {
      const to = out(0.7, o.pan, o.far);
      [0, 0.31, 0.7].forEach(at => { tone(to, t + at, 96, 0.6, 0.16, 'sine', 70); hiss(to, t + at, 0.5, 0.06, 'lowpass', 420); });
    },
    // A sliding door: a rattle that runs along its rail, then a clack.
    door(t, o) {
      const to = out(0.42 * (o.level || 1), o.pan, o.far);
      hiss(to, t, 0.34, 0.42, 'bandpass', 520, 900, 1.6, 0.1);
      for (let i = 0; i < 7; i++) hiss(to, t + i * 0.052, 0.22, 0.03, 'bandpass', 1300, 0, 5);
      tone(to, t + 0.42, 130, 0.6, 0.13, 'triangle', 80);
      hiss(to, t + 0.42, 0.4, 0.05, 'lowpass', 900);
    },
    breath(t, o) {
      const to = out(0.3 * (o.level || 1), o.pan, o.far);
      hiss(to, t, 0.4, 0.8, 'bandpass', 700, 1100, 0.8, 0.35);
      hiss(to, t + 0.95, 0.5, 1.1, 'bandpass', 1000, 520, 0.8, 0.3);
    },
    heart(t, o) {
      const to = out(0.6 * (o.level || 1));
      tone(to, t, 60, 0.8, 0.16, 'sine', 42); tone(to, t + 0.2, 52, 0.55, 0.15, 'sine', 40);
    },
    // Something heavy, once, getting nearer.
    step(t, o) {
      const to = out(0.75 * (o.level || 1), o.pan, o.far);
      tone(to, t, 66, 0.9, 0.3, 'sine', 34);
      hiss(to, t, 0.35, 0.22, 'lowpass', 260);
      hiss(to, t + 0.16, 0.12, 0.3, 'bandpass', 500, 330, 1.4, 0.08);
    },
    caught(t) {
      const to = out(0.9);
      hiss(to, t, 0.7, 0.9, 'bandpass', 2600, 180, 0.8);
      [98, 104, 139, 147].forEach(f => tone(to, t, f, 0.22, 1.4, 'sawtooth', f * 0.5));
    },
    wind(t) { hiss(out(0.35, Math.random() - 0.5), t, 0.4, 2.6, 'bandpass', 300, 620, 2.5, 1.1); },
    clock(t) { const to = out(0.28, -0.5); [0, 1].forEach(i => { hiss(to, t + i, 0.4, 0.03, 'bandpass', i ? 2100 : 2700, 0, 5); }); },
    drip(t) { const to = out(0.2, 0.3); const f = 900 + Math.random() * 500; tone(to, t, f, 0.6, 0.12, 'sine', f * 1.7); tone(to, t + 0.17, f * 0.8, 0.16, 0.2, 'sine', f * 1.3); },
    // A music box that has forgotten most of its song.
    notes(t) {
      const to = out(0.13, 0.4, 0.35), scale = [659, 622, 659, 494, 523];
      const from = Math.floor(Math.random() * 3);
      for (let i = 0; i < 3; i++) { const f = scale[from + i] * (1 + (Math.random() - 0.5) * 0.02); tone(to, t + i * 0.55, f, 0.6, 1.5); tone(to, t + i * 0.55, f * 3.01, 0.12, 0.5); }
    },
  };
  Object.assign(SOUNDS, {
    // Keys on a ring: more keys, more noise.
    jingle(t, o) {
      const n = Math.min(6, o.count || 1), to = out(0.05 + 0.028 * n, 0.4);
      for (let i = 0; i < n + 1; i++) { const f = 2300 + Math.random() * 2600; tone(to, t + i * 0.035 + Math.random() * 0.03, f, 0.5, 0.12 + Math.random() * 0.16); }
    },
    take(t) { const to = out(0.24); [784, 831, 1245].forEach((f, i) => tone(to, t + i * 0.09, f, 0.5, 0.9)); hiss(to, t, 0.2, 0.25, 'highpass', 3000); },
    rattle(t) { const to = out(0.5); for (let i = 0; i < 4; i++) { hiss(to, t + i * 0.085, 0.4, 0.04, 'bandpass', 1500, 0, 4); tone(to, t + i * 0.085, 210, 0.3, 0.05, 'triangle'); } },
    snap(t) { const to = out(0.55); hiss(to, t, 0.7, 0.03, 'bandpass', 2400, 0, 2); tone(to, t, 160, 0.6, 0.09, 'triangle', 90); },
    unlock(t) { SOUNDS.snap(t); const to = out(0.7); tone(to, t + 0.05, 110, 0.8, 0.2, 'triangle', 60); hiss(to, t + 0.5, 0.6, 0.14, 'lowpass', 700); tone(to, t + 0.5, 74, 0.8, 0.22, 'sine', 48); },
    whirr(t) { const to = out(0.3); for (let i = 0; i < 34; i++) { const p = i / 34; hiss(to, t + 2.7 * (0.5 - Math.cos(p * Math.PI) / 2), 0.4, 0.025, 'bandpass', 2300 + (i % 2) * 500, 0, 5); } [0, 0.75].forEach(at => { [196, 392, 541].forEach((f, i) => tone(to, t + 2.85 + at, f, 0.9 / (i + 1), 1.9)); }); },
    // The music box. It slows down, and the last note is wrong.
    tune(t) {
      const to = out(0.24), notes = [659, 587, 523, 587, 659, 659, 523, 440, 494, 523, 466];
      let at = 0;
      notes.forEach((f, i) => { tone(to, t + at, f, 0.7, 1.5); tone(to, t + at, f * 3.02, 0.16, 0.6); at += 0.26 + i * i * 0.0042; });
    },
    giggle(t) { const to = out(0.16, -0.2, 0.25); [880, 990, 932, 1108, 988].forEach((f, i) => tone(to, t + i * 0.13, f, 0.5, 0.11, 'triangle', f * 1.12)); },
    // The shadow is standing somewhere.
    appear(t, o) { const to = out(0.5, o.pan); [61.7, 65.4, 92.5].forEach(f => { const s = ctx.createOscillator(), g = ctx.createGain(); s.type = 'sawtooth'; s.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.11, t + 1.3); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6); s.connect(g); g.connect(to); s.start(t); s.stop(t + 2.7); }); hiss(to, t, 0.2, 2.2, 'bandpass', 500, 1500, 2, 1.2); },
    // It has seen him.
    hunt(t, o) { const to = out(0.6, o.pan); [233, 247, 370, 392].forEach(f => tone(to, t, f, 0.2, 1.1, 'sawtooth', f * 0.86)); tone(to, t, 58, 0.9, 0.7, 'sine', 34); },
    // Nuppi's flashlight.
    flash(t) { const to = out(0.9); hiss(to, t, 0.8, 0.09, 'highpass', 2600); tone(to, t, 2400, 0.5, 0.5, 'sine', 5200); tone(to, t + 0.02, 90, 0.9, 0.5, 'sine', 36); hiss(to, t + 0.06, 0.6, 1.1, 'bandpass', 2400, 240, 0.8); },
    lost(t) { const to = out(0.3); hiss(to, t, 0.5, 1.7, 'bandpass', 1100, 260, 1, 0.3); },
    lampout(t, o) { const to = out(0.7, o.pan); hiss(to, t, 0.6, 0.05, 'highpass', 3200); tone(to, t, 1900, 0.3, 0.07, 'square', 300); tone(to, t + 0.03, 70, 0.9, 0.35, 'sine', 40); },
    slam(t) { const to = out(1); hiss(to, t, 0.5, 0.3, 'bandpass', 600, 1200, 1.4, 0.2); tone(to, t + 0.3, 62, 1, 0.8, 'sine', 28); hiss(to, t + 0.3, 0.9, 0.22, 'lowpass', 900); [0.8, 0.98].forEach(at => { hiss(to, t + at, 0.5, 0.05, 'bandpass', 1500, 0, 4); tone(to, t + at, 170, 0.5, 0.08, 'triangle', 90); }); },
    paper(t) { const to = out(0.35); hiss(to, t, 0.5, 0.3, 'highpass', 2600, 4200, 0.7, 0.05); },
    outside(t) { const to = out(0.3); [262, 330, 392, 523].forEach((f, i) => tone(to, t + i * 0.16, f, 0.5, 2.4)); },
  });
  SOUNDS.boards = (t) => SOUNDS.creak(t, { pan: Math.random() * 1.6 - 0.8, far: 0.4, level: 0.6 });

  function play(name, options) {
    if (FILES) { if (bedFile && !muted && !resting && bedLevel && SOUNDS[name]) playAsFile(name, options || {}); return; }
    if (!ctx || muted || ctx.state !== 'running' || !SOUNDS[name]) return;
    try { SOUNDS[name](ctx.currentTime + 0.01, options || {}); } catch (_) {}
  }

  window.BoohaAkiyaSound = {
    wake, play,
    isMuted: () => muted,
    setMuted(on) {
      muted = !!on;
      if (FILES) { bedVolume(); if (muted) playing.forEach(quieten); }
      else if (ctx) bus.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.04);
    },
    // Everything goes quiet for a moment.
    hush(ms) {
      if (muted) return;
      if (FILES) {
        bedLevel = 0; bedVolume(); playing.forEach(quieten);
        clearTimeout(hushTimer);
        hushTimer = setTimeout(() => { bedLevel = 1; bedVolume(); }, ms);
        return;
      }
      if (!ctx) return;
      bus.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      setTimeout(() => { if (!muted) bus.gain.setTargetAtTime(1, ctx.currentTime, 0.5); }, ms);
    },
    rest() {
      resting = true;
      if (FILES) { if (bedFile && bedFile.sound) bedFile.sound.pause(); playing.forEach(quieten); }
      else if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
    },
  };
})();
