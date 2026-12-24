/* Booha Dash: all the sound, made in code (no audio files).

   The game tells it the beat every frame: tick(run). It looks a moment ahead
   and schedules the next notes, so the song can speed up at any time.
   The student plays the TUNE: each jump sounds the note the song has at that
   moment. A streak brings in drums, bass, a ghost choir and sparkles.
   A hit bends the whole band out of tune.

   Talks to: dash-main.js, which calls tick() and event(). */
(function (root) {
  'use strict';

  const LOOKAHEAD = 0.13;       // seconds
  const hz = midi => 440 * Math.pow(2, (midi - 69) / 12);

  // Eight bars in A harmonic minor: Am F Dm E, twice.
  const CHORDS = [
    [57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59],
    [57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]
  ];
  // The tune, one note for each half beat.
  const TUNE = [
    69, 72, 76, 72, 81, 76, 72, 76, 77, 72, 69, 72, 77, 81, 77, 72,
    74, 77, 81, 77, 74, 69, 74, 77, 76, 80, 83, 80, 76, 74, 71, 68,
    81, 76, 72, 76, 84, 81, 76, 72, 81, 77, 72, 77, 84, 81, 77, 81,
    86, 81, 77, 81, 86, 84, 81, 77, 83, 80, 76, 80, 83, 86, 88, 80
  ];

  function createMusic() {
    let ac = null;
    let master, band, tone0, bend, bendGain, echo, noiseBuf;
    let nextStep = null;        // the next quarter-beat to schedule
    let muted = false;
    let theremin = null;
    let growl = null;
    let missUntil = 0;
    let lastVoice = {};

    function start() {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ac = new AC();
        build();
      }
      if (ac.state !== 'running') ac.resume().catch(() => {});
    }

    function build() {
      const squeeze = ac.createDynamicsCompressor();
      squeeze.threshold.value = -14; squeeze.ratio.value = 8;
      squeeze.attack.value = 0.004; squeeze.release.value = 0.16;
      master = ac.createGain();
      master.gain.value = muted ? 0 : 0.8;
      // Loud, but rounded off softly so the giant's stomps never crackle.
      const drive = ac.createGain(); drive.gain.value = 1.7;
      const soft = ac.createWaveShaper();
      const curve = new Float32Array(1025);
      for (let i = 0; i < 1025; i++) curve[i] = Math.tanh((i / 512 - 1) * 1.6) / Math.tanh(1.6);
      soft.curve = curve;
      squeeze.connect(drive); drive.connect(soft); soft.connect(master); master.connect(ac.destination);
      band = ac.createGain();
      tone0 = ac.createBiquadFilter();       // closes after a hit
      tone0.type = 'lowpass'; tone0.frequency.value = 15000;
      band.connect(tone0); tone0.connect(squeeze);
      band.out = tone0;
      band.fx = squeeze;

      // One constant signal that every musical note listens to for its tuning.
      const ones = ac.createBuffer(1, 128, ac.sampleRate);
      ones.getChannelData(0).fill(1);
      bend = ac.createBufferSource(); bend.buffer = ones; bend.loop = true;
      bendGain = ac.createGain(); bendGain.gain.value = 0;
      bend.connect(bendGain); bend.start();

      echo = ac.createDelay(1); echo.delayTime.value = 0.36;
      const again = ac.createGain(); again.gain.value = 0.36;
      const dark = ac.createBiquadFilter(); dark.type = 'lowpass'; dark.frequency.value = 2100;
      echo.connect(dark); dark.connect(again); again.connect(echo); dark.connect(tone0);

      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }

    /* ── Two building blocks ─────────────────────────────────────────── */
    // o: { t, f, to, dur, g, type, a, wet, fx, cut, back }
    function note(o) {
      const t = Math.max(ac.currentTime, o.t || 0);
      const osc = ac.createOscillator();
      const amp = ac.createGain();
      osc.type = o.type || 'triangle';
      osc.frequency.setValueAtTime(o.f, t);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + o.dur);
      if (!o.fx) bendGain.connect(osc.detune);
      const a = o.a || 0.004;
      amp.gain.setValueAtTime(0.0001, t);
      if (o.back) {                          // played backwards: swells, then stops
        amp.gain.exponentialRampToValueAtTime(o.g, t + o.dur * 0.9);
        amp.gain.linearRampToValueAtTime(0.0001, t + o.dur);
      } else {
        amp.gain.exponentialRampToValueAtTime(o.g, t + a);
        amp.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.01, o.dur));
      }
      let last = osc;
      if (o.cut) {
        const f = ac.createBiquadFilter();
        f.type = o.pass || 'lowpass'; f.frequency.value = o.cut; f.Q.value = o.q || 1;
        last.connect(f); last = f;
      }
      last.connect(amp);
      amp.connect(o.fx ? band.fx : band);
      if (o.wet) { const w = ac.createGain(); w.gain.value = o.wet; amp.connect(w); w.connect(echo); }
      osc.start(t); osc.stop(t + o.dur + 0.05);
      osc.onended = () => { if (!o.fx) try { bendGain.disconnect(osc.detune); } catch (_) {} amp.disconnect(); };
      return osc;
    }
    function hiss(o) {
      const t = Math.max(ac.currentTime, o.t || 0);
      const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      const f = ac.createBiquadFilter(); f.type = o.pass || 'bandpass'; f.Q.value = o.q || 1;
      f.frequency.setValueAtTime(o.f, t);
      if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
      const amp = ac.createGain();
      const a = o.a || 0.002;
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.exponentialRampToValueAtTime(o.g, t + a);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.01, o.dur));
      src.connect(f); f.connect(amp); amp.connect(o.fx ? band.fx : band);
      src.start(t, Math.random() * 0.8); src.stop(t + o.dur + 0.05);
      src.onended = () => amp.disconnect();
    }
    // A ghost singing: a buzzy note through two mouth shapes.
    function ghost(t, f, dur, g, from, to, fx) {
      const osc = ac.createOscillator(); osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.linearRampToValueAtTime(f * (to === 'a' ? 1.5 : 1), t + dur * 0.7);
      if (!fx) bendGain.connect(osc.detune);
      const amp = ac.createGain();
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.linearRampToValueAtTime(g, t + Math.min(0.12, dur * 0.3));
      amp.gain.linearRampToValueAtTime(0.0001, t + dur);
      const shape = { u: [330, 800], o: [480, 900], a: [780, 1250] };
      [0, 1].forEach(i => {
        const m = ac.createBiquadFilter(); m.type = 'bandpass'; m.Q.value = 7;
        m.frequency.setValueAtTime(shape[from][i], t);
        m.frequency.linearRampToValueAtTime(shape[to][i], t + dur * 0.6);
        osc.connect(m); m.connect(amp);
      });
      amp.connect(fx ? band.fx : band);
      osc.start(t); osc.stop(t + dur + 0.05);
      osc.onended = () => { if (!fx) try { bendGain.disconnect(osc.detune); } catch (_) {} amp.disconnect(); };
    }
    function booha(pitch) {     // "Boo-HA!"
      const t = ac.currentTime + 0.01;
      ghost(t, 200 * pitch, 0.24, 1.5, 'u', 'u', true);
      ghost(t + 0.25, 270 * pitch, 0.42, 1.9, 'o', 'a', true);
      hiss({ t: t + 0.22, f: 1500, dur: 0.12, g: 0.16, fx: true });
    }

    /* ── The band ────────────────────────────────────────────────────── */
    const kick = (t, g, deep) => {
      note({ t, f: deep ? 120 : 165, to: deep ? 28 : 42, dur: deep ? 0.5 : 0.22, g, type: 'sine' });
      hiss({ t, f: 2400, dur: 0.02, g: g * 0.25, pass: 'highpass' });
    };
    const snare = (t, g) => {
      hiss({ t, f: 1900, dur: 0.15, g, q: 0.7 });
      note({ t, f: 210, to: 140, dur: 0.09, g: g * 0.7 });
    };
    const hat = (t, g) => hiss({ t, f: 8200, dur: 0.035, g, pass: 'highpass' });
    const box = (t, midi, g, back) => {     // haunted music box
      note({ t, f: hz(midi), dur: back ? 0.34 : 0.55, g, type: 'sine', wet: 0.4, back });
      note({ t, f: hz(midi) * 3.01, dur: back ? 0.3 : 0.18, g: g * 0.3, type: 'sine', back });
    };

    // step counts quarter-beats from the start of the song.
    function schedule(step, t, beatLen, s) {
      const q = ((step % 128) + 128) % 128;  // place in the 32-beat song
      const bar = Math.floor(q / 16);
      const chord = CHORDS[bar];
      const inBeat = q % 4;
      const beat = Math.floor(q / 4);
      const mode = s.mode;
      const groove = s.streak >= 18 ? 4 : s.streak >= 11 ? 3 : s.streak >= 6 ? 2 : s.streak >= 2 ? 1 : 0;
      const hot = s.blast > 0;

      if (mode === 'giant') {
        if (inBeat === 0) kick(t, beat % 2 ? 0.55 : 0.95, true);
        if (inBeat === 0 && beat % 2) snare(t, 0.4);
        if (inBeat % 2 === 0) note({ t, f: hz(chord[0] - 24 + (inBeat ? 12 : 0)), dur: 0.2, g: 0.4, type: 'sawtooth', cut: 420, q: 5 });
        if (q % 8 === 6) note({ t, f: hz(chord[2] - 12), dur: 0.22, g: 0.16, type: 'square', cut: 900 });
        return;
      }
      if (mode === 'shadow') {
        // lub-dub, twice as busy in the second half
        const fast = s.beat - s.section.start > s.section.beats / 2;
        if (q % (fast ? 4 : 8) === 0) { kick(t, 0.9, true); kick(t + 0.26 * beatLen, 0.55, true); }
        if (inBeat === 2) hat(t, 0.07 + groove * 0.015);
        if (q % 2 === 0) note({ t, f: hz(chord[(q / 2) % 3]), dur: 0.09, g: 0.09 + groove * 0.02, type: 'sawtooth', cut: 1500, q: 3 });
        if (q % 16 === 0) [chord[0] + 12, chord[0] + 13].forEach(m => note({ t, f: hz(m), dur: beatLen * 3.6, a: beatLen, g: 0.05, type: 'sawtooth', cut: 1100 }));
        if (groove > 1 && inBeat === 0) note({ t, f: hz(chord[0] - 24), dur: 0.2, g: 0.3, type: 'square', cut: 380 });
        return;
      }

      // The heartbeat of the song never stops, so the beat is always there to follow.
      if (inBeat === 0) kick(t, mode === 'float' ? 0.35 : 0.62);
      if (inBeat === 2) hat(t, 0.08);
      if (groove >= 1 || hot) {
        if (inBeat === 0 && beat % 2) snare(t, mode === 'float' ? 0.15 : 0.32);
        if (inBeat % 2) hat(t, 0.035);
        if (q % 32 === 27) kick(t, 0.4);
      }
      if ((groove >= 2 || hot) && inBeat !== 0) {
        note({ t, f: hz(chord[0] - 24 + (inBeat === 2 ? 12 : 0)), dur: 0.13, g: 0.3, type: 'sawtooth', cut: 700, q: 6 });
      }
      if ((groove >= 3 || mode === 'five') && q % 16 === 0) {
        chord.forEach((m, i) => ghost(t + i * 0.02, hz(m + (i ? 0 : 12)), beatLen * 3.9, 0.16, 'u', i === 1 ? 'o' : 'u'));
      }
      if (groove >= 4 || hot) {
        const up = [0, 1, 2, 1][inBeat];
        note({ t, f: hz(chord[up] + 24), dur: 0.09, g: 0.075, type: 'square', cut: 3600, wet: 0.3 });
      }
      // Music box behind the student: forwards, or backwards when upside down.
      if (q % 2 === 0) {
        const place = mode === 'flip' ? 63 - q / 2 : q / 2;
        if (mode === 'flip' || (q / 2) % 2 === 0) box(t, TUNE[place] - (mode === 'flip' ? 0 : 12), mode === 'flip' ? 0.13 : 0.075, mode === 'flip');
      }
      if (q % 64 === 0) note({ t, f: 55, dur: beatLen * 8, a: 0.6, g: 0.1, type: 'sawtooth', cut: 220 });
    }

    // Called every frame while a run is on.
    function tick(run) {
      if (!ac || ac.state !== 'running') return;
      const s = run.state;
      const now = ac.currentTime;
      const beatLen = 60 / run.bpm;
      const here = s.beat * 4;
      // First frame, a pause or a long stall: carry on from here, never catch up in a burst.
      if (nextStep === null || nextStep < here - 0.6 || nextStep > here + 4) nextStep = Math.ceil(here);
      let guard = 0;
      while (guard++ < 8) {
        const t = now + (nextStep - here) / 4 * beatLen;
        if (t > now + LOOKAHEAD) break;
        schedule(nextStep, t, beatLen, s);
        nextStep++;
      }
      drones(s, now);
    }

    // Two sounds that never let go: the theremin and the thing behind you.
    function drones(s, now) {
      if (s.mode === 'float' && s.status === 'playing') {
        if (!theremin) {
          const osc = ac.createOscillator(); osc.type = 'sine';
          const amp = ac.createGain(); amp.gain.value = 0.0001;
          const wob = ac.createOscillator(); wob.frequency.value = 5.6;
          const depth = ac.createGain(); depth.gain.value = 28;
          wob.connect(depth); depth.connect(osc.detune); bendGain.connect(osc.detune);
          const wet = ac.createGain(); wet.gain.value = 0.5;
          osc.connect(amp); amp.connect(band); amp.connect(wet); wet.connect(echo);
          osc.start(); wob.start();
          theremin = { osc, amp, wob };
        }
        // Higher Booha, higher note, sliding between notes of the chord.
        const chord = CHORDS[Math.floor((((s.beat % 32) + 32) % 32) / 4)];
        const ladder = [chord[0], chord[1], chord[2], chord[0] + 12, chord[1] + 12, chord[2] + 12, chord[0] + 24];
        const rung = Math.max(0, Math.min(6, Math.round(s.y / 384 * 6)));
        theremin.osc.frequency.setTargetAtTime(hz(ladder[rung] + 12), now, 0.05);
        theremin.amp.gain.setTargetAtTime(s.held ? 0.24 : 0.13, now, 0.05);
      } else if (theremin) {
        const x = theremin; theremin = null;
        x.amp.gain.setTargetAtTime(0.0001, now, 0.12);
        x.osc.stop(now + 0.8); x.wob.stop(now + 0.8);
      }
      if (s.mode === 'shadow' && s.status === 'playing') {
        if (!growl) {
          const osc = ac.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 41;
          const osc2 = ac.createOscillator(); osc2.type = 'sawtooth'; osc2.frequency.value = 43.3;
          const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160; f.Q.value = 6;
          const amp = ac.createGain(); amp.gain.value = 0.0001;
          const wob = ac.createOscillator(); wob.type = 'sawtooth'; wob.frequency.value = 9;
          const depth = ac.createGain(); depth.gain.value = 70;
          wob.connect(depth); depth.connect(f.frequency);
          osc.connect(f); osc2.connect(f); f.connect(amp); amp.connect(band.fx);
          osc.start(); osc2.start(); wob.start();
          growl = { all: [osc, osc2, wob], amp, f };
        }
        const near = Math.min(1, (s.beat - s.section.start) / s.section.beats + s.close * 0.5);
        growl.amp.gain.setTargetAtTime(0.16 + near * 0.3, now, 0.2);
        growl.f.frequency.setTargetAtTime(150 + near * 420, now, 0.2);
      } else if (growl) {
        const x = growl; growl = null;
        x.amp.gain.setTargetAtTime(0.0001, now, 0.1);
        x.all.forEach(o => o.stop(now + 0.7));
      }
    }

    /* ── What happens in the run ─────────────────────────────────────── */
    function tuneNote(s) { return TUNE[((Math.round(s.beat * 2) % 64) + 64) % 64]; }

    // The band melts out of tune, then finds itself again.
    function melt(deep) {
      const t = ac.currentTime;
      const g = bendGain.gain;
      const f = tone0.frequency;
      g.cancelScheduledValues(t); f.cancelScheduledValues(t);
      g.setValueAtTime(0, t); f.setValueAtTime(15000, t);
      if (deep) {                             // the end: the tape runs down
        g.linearRampToValueAtTime(-4200, t + 1.1);
        f.exponentialRampToValueAtTime(180, t + 1.2);
        return;
      }
      g.linearRampToValueAtTime(-420, t + 0.13);
      g.linearRampToValueAtTime(160, t + 0.4);
      g.linearRampToValueAtTime(-110, t + 0.66);
      g.linearRampToValueAtTime(0, t + 0.95);
      f.exponentialRampToValueAtTime(520, t + 0.08);
      f.exponentialRampToValueAtTime(15000, t + 0.95);
    }
    function straighten() {
      if (!ac) return;
      const t = ac.currentTime;
      bendGain.gain.cancelScheduledValues(t); bendGain.gain.setValueAtTime(0, t);
      tone0.frequency.cancelScheduledValues(t); tone0.frequency.setValueAtTime(15000, t);
      nextStep = null;
    }

    // Every antique has its own voice.
    const VOICES = {
      teeth(t) { [0, 0.06, 0.12].forEach(d => hiss({ t: t + d, f: 2700, dur: 0.022, g: 0.42, q: 5, fx: true })); },
      root(t) { note({ t, f: 95, to: 330, dur: 0.17, g: 0.22, type: 'sawtooth', cut: 900, q: 8, fx: true }); },
      grave(t) { note({ t, f: 130, to: 62, dur: 0.16, g: 0.4, type: 'sine', fx: true }); hiss({ t, f: 500, dur: 0.1, g: 0.2, fx: true }); },
      clock(t) { [220, 331, 467, 587].forEach((f, i) => note({ t, f, dur: 1.5 - i * 0.25, g: 0.19, type: 'sine', fx: true })); },
      cases(t) { [0, 0.07, 0.13].forEach((d, i) => { note({ t: t + d, f: 190 - i * 30, to: 80, dur: 0.09, g: 0.3, fx: true }); hiss({ t: t + d, f: 900, dur: 0.05, g: 0.2, fx: true }); }); },
      umbrella(t) { hiss({ t, f: 500, to: 2600, dur: 0.22, a: 0.09, g: 0.3, q: 2, fx: true }); },
      teapot(t) { note({ t, f: 1450, to: 2300, dur: 0.3, a: 0.08, g: 0.1, type: 'sine', fx: true }); hiss({ t, f: 5200, dur: 0.26, a: 0.06, g: 0.07, fx: true }); },
      gate(t, s) { box(t, tuneNote(s) + 12, 0.16); }
    };
    function voice(kind, s) {
      const t = ac.currentTime;
      if (t - (lastVoice[kind] || 0) < 0.09) return;
      lastVoice[kind] = t;
      if (VOICES[kind]) VOICES[kind](t, s);
    }

    function event(e, s) {
      if (!ac || ac.state !== 'running') return;
      const t = ac.currentTime;
      switch (e.type) {
        case 'jump': {
          const m = tuneNote(s);
          if (s.mode === 'giant') { note({ t, f: 70, to: 190, dur: 0.3, g: 0.5, type: 'square', cut: 500, fx: true }); break; }
          if (s.mode === 'five') {            // one note for each ghost
            [0, 4, 7, 12, 16].forEach((up, i) => {
              const tt = t + i * 0.075;
              const minor = up === 4 ? 3 : up === 16 ? 15 : up;
              ghost(tt, hz(m - 12 + minor), 0.3, 0.55, 'u', 'o');
              box(tt, m + minor, 0.12);
            });
            break;
          }
          if (e.n === 2) {
            box(t, m + 12, 0.34); box(t + 0.06, m + 19, 0.2);
            note({ t, f: hz(m), to: hz(m + 12), dur: 0.16, g: 0.14, type: 'square', cut: 2600 });
          } else {
            box(t, m, 0.42);
            note({ t, f: hz(m - 12), to: hz(m), dur: 0.1, g: 0.14, type: 'triangle' });
          }
          break;
        }
        case 'land': if (s.mode !== 'giant') hiss({ t, f: 320, dur: 0.05, g: 0.16, fx: true }); break;
        case 'puff': note({ t, f: 240, to: 520, dur: 0.12, g: 0.1, type: 'sine', fx: true }); break;
        case 'wisp': box(t, tuneNote(s) + 24, 0.09); break;
        case 'clear': voice(e.kind, s); break;
        case 'smash':
          if (t - (lastVoice.smash || 0) < 0.06) break;
          lastVoice.smash = t;
          hiss({ t, f: 1300, to: 240, dur: 0.24, g: 0.55, q: 0.6, fx: true });
          note({ t, f: 150, to: 44, dur: 0.18, g: 0.5, type: 'square', cut: 600, fx: true });
          voice(e.kind, s);
          break;
        case 'stomp':
          note({ t, f: 92, to: 24, dur: 0.6, g: 1, type: 'sine', fx: true });
          hiss({ t, f: 260, dur: 0.35, g: 0.7, q: 0.5, fx: true });
          break;
        case 'hurt':
          melt(false);
          hiss({ t, f: 1000, to: 160, dur: 0.32, g: 0.8, q: 0.5, fx: true });
          [311, 330, 466].forEach(f => note({ t, f, to: f * 0.55, dur: 0.4, g: 0.17, type: 'sawtooth', cut: 1800, fx: true }));
          if (t > missUntil) { ghost(t + 0.05, 520, 0.4, 1.1, 'a', 'u', true); missUntil = t + 0.8; }
          break;
        case 'dead':
          melt(true);
          note({ t: t + 0.25, f: 330, to: 38, dur: 1.3, g: 0.3, type: 'sawtooth', cut: 900, fx: true });
          [0, 0.2, 0.46].forEach((d, i) => ghost(t + 0.75 + d, 260 - i * 50, 0.3, 1, 'o', 'u', true));
          drones({ status: 'dead', mode: '' }, t);
          break;
        case 'candle': [0, 4, 7, 12, 16].forEach((up, i) => note({ t: t + i * 0.05, f: hz(81 + up), dur: 0.6, g: 0.15, type: 'sine', fx: true })); break;
        case 'blast': booha(1.25); hiss({ t, f: 300, to: 6500, dur: 0.6, a: 0.3, g: 0.4, fx: true }); break;
        case 'blastEnd': note({ t, f: 900, to: 180, dur: 0.35, g: 0.14, type: 'triangle', fx: true }); break;
        case 'mult': [0, 7, 12].forEach((up, i) => note({ t: t + i * 0.055, f: hz(69 + up + Math.min(12, e.mult)), dur: 0.22, g: 0.14, type: 'square', cut: 3000, fx: true })); break;
        case 'door':
          if (e.mode === 'run') { note({ t, f: 700, to: 240, dur: 0.35, g: 0.12, fx: true }); break; }
          // a creak, a slam, and "Boo-HA!"
          note({ t, f: 85, to: 260, dur: 0.38, g: 0.14, type: 'sawtooth', cut: 1500, q: 12, pass: 'bandpass', fx: true });
          note({ t: t + 0.02, f: 110, to: 32, dur: 0.5, g: 0.75, type: 'sine', fx: true });
          hiss({ t, f: 700, dur: 0.3, g: 0.45, fx: true });
          booha(e.mode === 'giant' ? 0.5 : e.mode === 'flip' ? 1.6 : e.mode === 'five' ? 1.35 : e.mode === 'shadow' ? 0.65 : 1.1);
          break;
        case 'soon': hiss({ t, f: 260, to: 4200, dur: e.seconds, a: e.seconds * 0.9, g: 0.26, q: 2, fx: true }); break;
        case 'best': [69, 72, 76, 81, 84, 88].forEach((m, i) => box(t + i * 0.09, m, 0.25)); booha(1.4); break;
      }
    }

    return {
      start, tick, event, straighten,
      hello() { if (ac) booha(1.15); },
      // Leaving the app or pausing: total silence, right away.
      pause() { if (ac && ac.state === 'running') ac.suspend().catch(() => {}); nextStep = null; },
      setMuted(on) { muted = on; if (master) master.gain.setTargetAtTime(on ? 0 : 0.8, ac.currentTime, 0.02); },
      get muted() { return muted; },
      get context() { return ac; },
      get output() { return master; }
    };
  }

  if (root) root.BoohaDashMusic = { createMusic };
})(typeof window !== 'undefined' ? window : null);
