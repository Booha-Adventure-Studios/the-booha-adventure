/* Booha Destruction: the band. It plays the songs in destruction-songs.js, made
   in code, and follows the tower:
   - the more of the tower is down, the more players join (a fifth, just under
     half, seven tenths, nearly all);
   - while the sling is pulled the band holds its breath, and comes back in on
     the release;
   - the last ghost speeds everything up;
   - it steps aside for the fanfare, winds down after a loss, and plays quietly
     behind the menus.
   The engine calls tick(state) every frame; notes are booked a moment ahead. */
(function () {
  'use strict';

  const S = window.DestructionSound;
  const AHEAD = 0.3;                        // seconds booked in advance
  const LAYERS = [20, 45, 70, 90];          // percent broken where a player joins
  const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const sharp = s => (s === '#' ? 1 : s === 'b' ? -1 : 0);

  function pitch(word) {                    // 'F#5' -> 78
    const m = /^([A-G])([#b]?)(\d)$/.exec(word);
    return m ? LETTERS[m[1]] + sharp(m[2]) + 12 * (Number(m[3]) + 1) : 0;
  }
  function chordOf(name) {                  // 'Bbm' -> bass and three middle notes
    const m = /^([A-G])([#b]?)(m|dim)?$/.exec(name);
    const root = (LETTERS[m[1]] + sharp(m[2]) + 12) % 12;
    const shape = m[3] === 'dim' ? [0, 3, 6] : m[3] ? [0, 3, 7] : [0, 4, 7];
    const notes = shape.map(n => 55 + ((root + n - 7) % 12 + 12) % 12).sort((a, b) => a - b);
    return { bass: 36 + root + (root < 4 ? 12 : 0), fifth: shape[2], notes };
  }
  const songs = window.DESTRUCTION_SONGS.map(s => ({
    name: s.name, home: s.home, tempo: s.tempo, steps: s.steps, band: s.band,
    chords: s.chords.trim().split(/\s+/).map(chordOf),
    tune: s.tune.reduce((all, bar) => all.concat(bar.trim().split(/\s+/).map(w => (w === '.' ? 0 : pitch(w)))), [])
  }));

  const band = { song: -1, step: 0, nextAt: null, tempo: 0, mood: '', gain: null };
  const layerOf = pct => LAYERS.filter(n => pct >= n).length;

  function build() {
    band.gain = S.context().createGain(); band.gain.gain.value = 0.0001;
    band.gain.connect(S.musicBus());
    band.mood = '';
  }
  S.onRebuild(() => { try { band.gain.disconnect(); } catch (_) {} band.gain = null; band.nextAt = null; });

  // [loudness, tempo, muffled]. Muffling is done on each note, never on the bus.
  const MOODS = { play: [1, 1, 0], aim: [0.5, 1, 700], down: [0.5, 0.55, 420], menu: [0.5, 0.92, 1500], rest: [0.0001, 1, 0] };

  function tick(state) {
    if (!S.isRunning() || S.isMuted() || !state.on) {
      if (band.gain && band.mood) { band.mood = ''; band.gain.gain.setTargetAtTime(0.0001, S.now(), 0.05); }
      band.nextAt = null;
      return;
    }
    if (!band.gain) build();
    const now = S.now(), index = state.song % songs.length, song = songs[index];
    if (index !== band.song) { band.song = index; band.step = 0; band.nextAt = null; band.tempo = 0; S.setHome(song.home); }
    const mood = MOODS[state.mood] ? state.mood : 'play', want = MOODS[mood];
    if (mood !== band.mood) {
      band.mood = mood;
      band.gain.gain.cancelScheduledValues(now);
      band.gain.gain.setTargetAtTime(want[0], now, 0.05);
    }
    if (mood === 'rest') { band.nextAt = null; return; }
    const length = song.steps * song.chords.length;
    if (band.nextAt == null || band.nextAt < now - 0.25) {     // (re)start on a bar line
      band.nextAt = now + 0.05;
      band.step = Math.ceil(band.step / song.steps) * song.steps % length;
    }
    const target = song.tempo * want[1] * (state.hurry ? 1.14 : 1);
    band.tempo = band.tempo ? band.tempo + (target - band.tempo) * 0.1 : target;
    while (band.nextAt < now + AHEAD) {
      const len = 30 / band.tempo;
      playStep(song, band.step, band.nextAt, len, mood === 'menu' ? 0 : layerOf(state.pct || 0), want[2]);
      band.nextAt += len;
      band.step = (band.step + 1) % length;
    }
  }

  // How each band plays. anvil = the clank on the off beat, in Hz.
  const BANDS = {
    stomp: { lead: 'sawtooth', mouth: 1300, long: 1.5, bass: 'sawtooth', chord: 'triangle', ring: 0.12, anvil: 1450, ghost: true },
    jug:   { lead: 'square',   mouth: 1600, long: 0.9, bass: 'sine',     chord: 'triangle', ring: 0.07, anvil: 900, slide: true },
    glass: { lead: 'sine',     mouth: 0,    long: 2.6, bass: 'triangle', chord: 'sine',     ring: 0.3,  anvil: 2900, glassy: true },
    clock: { lead: 'square',   mouth: 2000, long: 0.8, bass: 'triangle', chord: 'square',   ring: 0.05, anvil: 2100, ticks: true },
    feast: { lead: 'sawtooth', mouth: 2200, long: 1.1, bass: 'sawtooth', chord: 'sawtooth', ring: 0.08, anvil: 1700 }
  };
  const inChord = (n, chord) => chord.notes.some(c => (c - n) % 12 === 0);

  function playStep(song, step, when, len, layer, dull) {
    const b = BANDS[song.band], out = band.gain, hz = S.hz;
    const s = step % song.steps, chord = song.chords[Math.floor(step / song.steps)], tune = song.tune[step];
    const say = o => { if (dull) o.mouth = Math.min(o.mouth || 9000, dull); S.note(Object.assign({ when, out }, o)); };
    const tap = o => { if (dull) o.g *= 0.5; S.hiss(Object.assign({ when, out }, o)); };
    const soft = w => w === 'sine' || w === 'triangle';

    // Always: a tuba, chords off the beat, and the tune.
    if (s === 0 || s === 4) {
      const up = s ? chord.fifth - (chord.bass + chord.fifth > 50 ? 12 : 0) : 0, f = hz(chord.bass + up);
      say({ f: b.slide ? f * 0.8 : f, via: b.slide ? f * 1.04 : 0, to: b.slide ? f : 0, dur: len * 1.7, type: b.bass, mouth: b.bass === 'sawtooth' ? 520 : 0, g: 0.3 });
      say({ f: f * 2, dur: len * 0.9, g: 0.1 });               // small speakers can't play the low one
    }
    if (s === 2 || s === 6) chord.notes.forEach(n => say({ f: hz(n), dur: Math.max(b.ring, len * 0.55), type: b.chord, mouth: soft(b.chord) ? 0 : 1500, g: b.chord === 'sine' ? 0.075 : 0.05 }));
    if (tune) {
      const lead = { f: hz(tune), dur: len * b.long, type: b.lead, mouth: b.mouth, q: 1.5, g: 0.12 };
      if (b.ghost) lead.wobble = [6, hz(tune) * 0.012];        // sung by something in the trees
      say(Object.assign({}, lead));
      say(Object.assign({}, lead, { g: 0.035, at: len * 1.5 }));                 // its echo
      if (b.glassy) say({ f: hz(tune) * 2.76, dur: 0.12, type: 'sine', g: 0.035 });
      if (layer >= 1) say({ f: hz(tune + 12), dur: len * 1.1, g: 0.045 });
      if (layer >= 3) {
        const under = [3, 4, 5, 6, 7, 8, 9].map(d => tune - d).find(n => inChord(n, chord));
        if (under) say({ f: hz(under), dur: len * b.long, type: b.lead, mouth: b.mouth, q: 1.5, g: 0.065 });
      }
    }
    if (b.ticks) tap({ f: s % 2 ? 2300 : 3400, q: 9, dur: 0.028, g: s % 2 ? 0.14 : 0.18 });
    if (layer >= 1) tap({ f: 7800, kind: 'highpass', dur: s % 2 ? 0.03 : 0.045, g: s % 2 ? 0.08 : 0.04 });      // a fifth down: shaker
    if (layer >= 2) {                                          // nearly half: boots and an anvil
      if (s === 0 || s === 4 || (s === 7 && step % 16 > 8)) { say({ f: 165, to: 46, dur: 0.16, type: 'sine', g: 0.44 }); tap({ f: 300, kind: 'lowpass', dur: 0.05, g: 0.16 }); }
      if (s === 2 || s === 6) { [1, 1.48, 2.27].forEach((m, i) => say({ f: b.anvil * m, dur: 0.14 - i * 0.03, type: 'sine', g: 0.05 - i * 0.012 })); tap({ f: 1900, dur: 0.08, g: 0.15 }); }
    }
    if (layer >= 3) say({ f: hz(chord.notes[[0, 1, 2, 1][s % 4]] + 12), dur: len * 0.6, g: 0.045 });              // seven tenths: a running line
    if (layer >= 4) {                                          // nearly all: a ghost choir and sparkle
      if (s === 0) chord.notes.forEach(n => say({ f: hz(n + 12), dur: len * song.steps * 0.95, type: 'sawtooth', mouth: 900, q: 2, wobble: [5.5, 5], g: 0.024, attack: 0.12 }));
      say({ f: hz(chord.notes[s % 3] + 24), dur: 0.07, type: 'sine', g: 0.032, at: len * 0.5 });
    }
  }

  window.DestructionMusic = {
    tick, layerOf, songs, playStep, build,
    state: () => ({ song: band.song, step: band.step, tempo: band.tempo, mood: band.mood })
  };
})();
