/* ============================================================
   Talk Time House sounds
   js/talk-house-sfx.js

   Every sound but the voices, made in code: Booha's whoosh, the crank,
   paper, the lamps (each with its own odd note), Angry Booha's puff. Sounds
   play when something happens in the room, never straight from a tap.
   hush(true) silences everything (Angry Booha).
   ============================================================ */
(function (root) {
  'use strict';

  let ctx = null, bus = null;
  function wake() {
    try {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) { ctx = new AC(); bus = ctx.createGain(); bus.connect(ctx.destination); }
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(() => {});
      return ctx;
    } catch (_) { return null; }
  }
  function hush(on) { if (ctx) bus.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, 0.03); }

  function tone(t, f, d, o) {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + d);
    if (o.wobble) {
      const l = ctx.createOscillator(), lg = ctx.createGain();
      l.frequency.value = o.wobble; lg.gain.value = f * 0.03; l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + d);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.p, t + (o.a || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    osc.connect(g); g.connect(bus);
    osc.start(t); osc.stop(t + d + 0.03);
  }
  function air(t, d, from, to, p, q) {
    const n = Math.ceil(ctx.sampleRate * d), b = ctx.createBuffer(1, n, ctx.sampleRate), x = b.getChannelData(0);
    for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b; f.type = 'bandpass'; f.Q.value = q || 0.9;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(p, t + d * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f); f.connect(g); g.connect(bus); s.start(t);
  }

  const LAMP_NOTES = [523.3, 587.3, 659.3, 784, 880, 1046.5, 1174.7, 1318.5, 1568];
  const SOUNDS = {
    whoosh: t => air(t, 0.42, 420, 1100, 0.07),
    crank: t => { for (let i = 0; i < 9; i++) tone(t + i * 0.075, 210 + (i % 3) * 45, 0.05, { type: 'square', p: 0.035 }); air(t, 0.7, 900, 1500, 0.03, 2); },
    paper: t => air(t, 0.16, 2600, 4200, 0.12),
    slideBack: t => { air(t, 0.24, 3200, 1500, 0.09); tone(t + 0.05, 247, 0.22, { type: 'triangle', to: 208, p: 0.09 }); },
    built: t => [523.3, 659.3, 784, 1046.5].forEach((f, i) => tone(t + i * 0.09, f, 0.5, { type: 'triangle', p: 0.1 })),
    puff: t => { air(t, 0.7, 900, 160, 0.3, 0.6); tone(t, 150, 0.6, { type: 'sawtooth', to: 52, p: 0.12 }); },
    // Thrown out: a grumble, a slammed door, and a silly slide out of it.
    slam: t => {
      tone(t, 92, 0.7, { type: 'sawtooth', to: 61, wobble: 11, p: 0.13 });
      air(t + 0.7, 0.3, 700, 90, 0.5, 0.5); tone(t + 0.7, 120, 0.4, { to: 40, p: 0.35 });
      tone(t + 1.1, 1250, 1.1, { type: 'triangle', to: 180, wobble: 8, p: 0.1 });
    },
    finish: t => [261.6, 329.6, 392, 523.3, 659.3].forEach((f, i) => tone(t + i * 0.04, f, 1.8, { type: 'triangle', a: 0.05, p: 0.08 })),
  };
  // Every lamp clicks on; the weird ones wobble.
  function lamp(i, weird) {
    if (!wake() || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.01, f = LAMP_NOTES[i % LAMP_NOTES.length];
    tone(t, 1900, 0.025, { type: 'square', p: 0.07 });
    if (weird) { tone(t + 0.03, f * 0.75, 1.1, { type: 'sine', to: f, wobble: 6.5, p: 0.13 }); tone(t + 0.03, f * 1.51, 0.7, { wobble: 9, p: 0.04 }); }
    else { tone(t + 0.03, f, 0.8, { type: 'triangle', p: 0.1 }); tone(t + 0.03, f * 2.76, 0.4, { p: 0.025 }); }
  }
  function play(name) {
    if (!SOUNDS[name] || !wake() || ctx.state !== 'running') return;
    try { SOUNDS[name](ctx.currentTime + 0.01); } catch (_) {}
  }

  root.BoohaTalkHouseSfx = Object.freeze({ wake, play, lamp, hush });
})(typeof window !== 'undefined' ? window : globalThis);
