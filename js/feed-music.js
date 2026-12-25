/* Feed Booha: the band. It plays the songs in feed-songs.js, made in code, and
   follows the game:
   - each step of the streak (2, 3, 5, 7, 10) brings in more players, and the
     tempo creeps up;
   - while the candy falls the band holds its breath; after a catch it waits for
     the bite and the reward tune, then bursts back;
   - a miss makes it wind down like an old record; the next try starts it again;
   - behind a card or a question it plays quietly.
   The engine calls tick(state) every frame; it books notes a moment ahead. */
(function () {
  'use strict';

  const S = window.FeedSound;
  const AHEAD = 0.13;                       // seconds booked in advance
  const LAYERS = [2, 3, 5, 7, 10];          // streaks where a new player joins
  const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  function pitch(word) {                    // 'F#5' -> 78
    const m = /^([A-G])([#b]?)(\d)$/.exec(word);
    return m ? LETTERS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (Number(m[3]) + 1) : 0;
  }
  function chordOf(name) {                  // 'Bbm' -> bass and three middle notes
    const m = /^([A-G])([#b]?)(m|dim)?$/.exec(name);
    const root = (LETTERS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
    const shape = m[3] === 'dim' ? [0, 3, 6] : m[3] ? [0, 3, 7] : [0, 4, 7];
    const middle = shape.map(n => 55 + ((root + n - 7) % 12 + 12) % 12).sort((a, b) => a - b);
    return { bass: 36 + root + (root < 4 ? 12 : 0), fifth: shape[2], notes: middle };
  }
  const songs = window.FEED_SONGS.map(s => ({
    name: s.name, home: s.home, tempo: s.tempo, steps: s.steps, band: s.band,
    chords: s.chords.trim().split(/\s+/).map(chordOf),
    tune: s.tune.reduce((all, bar) => all.concat(bar.trim().split(/\s+/).map(w => (w === '.' ? 0 : pitch(w)))), [])
  }));

  const band = { song: -1, step: 0, nextAt: null, tempo: 0, mood: '', gain: null, tone: null, echo: null };
  const layerOf = streak => LAYERS.filter(n => streak >= n).length;

  function build() {
    const ac = S.context();
    band.tone = ac.createBiquadFilter(); band.tone.type = 'lowpass'; band.tone.frequency.value = 9000;
    band.gain = ac.createGain(); band.gain.gain.value = 0.0001;
    band.tone.connect(band.gain); band.gain.connect(S.musicBus());
    // A soft echo so the plucked notes sit in a room.
    band.echo = ac.createGain(); band.echo.gain.value = 0.2;
    const delay = ac.createDelay(0.5), back = ac.createGain();
    delay.delayTime.value = 0.21; back.gain.value = 0.28;
    band.echo.connect(delay); delay.connect(back); back.connect(delay); delay.connect(band.tone);
  }

  // [loudness, brightness, tempo]
  const MOODS = { play: [1, 9000, 1], hush: [0.42, 750, 1], feast: [0.1, 700, 1], down: [0.5, 420, 0.55], card: [0.4, 2200, 0.92], rest: [0.0001, 2200, 1] };

  function tick(state) {
    if (!S.isRunning() || S.isMuted() || !state.playing) {
      if (band.gain && band.mood) { band.mood = ''; band.gain.gain.setTargetAtTime(0.0001, S.now(), 0.05); }
      band.nextAt = null;
      return;
    }
    if (!band.gain) build();
    const now = S.now(), index = state.room % songs.length, song = songs[index];
    if (index !== band.song) {
      band.song = index; band.step = 0; band.nextAt = null; band.tempo = 0;
      S.setHome(song.home);
    }
    const mood = MOODS[state.mood] ? state.mood : 'play', want = MOODS[mood];
    if (mood !== band.mood) {
      const quick = mood === 'feast' || (mood === 'play' && band.mood === 'feast') ? 0.03 : 0.07;
      band.mood = mood;
      band.gain.gain.cancelScheduledValues(now);
      band.gain.gain.setTargetAtTime(want[0], now, quick);
      band.tone.frequency.setTargetAtTime(want[1], now, quick);
    }
    if (mood === 'rest') { band.nextAt = null; return; }
    const length = song.steps * song.chords.length;
    if (band.nextAt == null || band.nextAt < now - 0.2) {      // (re)start on a bar line
      band.nextAt = now + 0.05;
      band.step = Math.ceil(band.step / song.steps) * song.steps % length;
    }
    const target = song.tempo * want[2] * (1 + Math.min(10, state.streak) * 0.012);
    band.tempo = band.tempo ? band.tempo + (target - band.tempo) * (mood === 'down' ? 0.06 : 0.12) : target;
    while (band.nextAt < now + AHEAD) {
      const len = 30 / band.tempo;
      playStep(song, band.step, band.nextAt, len, layerOf(state.streak));
      band.nextAt += len;
      band.step = (band.step + 1) % length;
    }
  }

  // How each band plays: [lead wave, lead filter, lead length, bass wave, drum colour]
  const BANDS = {
    wood:   { lead: 'triangle', mouth: 0,    long: 1.5, bass: 'triangle', chord: 'triangle', ring: 0.13, snare: 1500 },
    rubber: { lead: 'square',   mouth: 1500, long: 0.9, bass: 'triangle', chord: 'square',   ring: 0.07, snare: 1100, slide: true },
    glass:  { lead: 'sine',     mouth: 0,    long: 2.6, bass: 'triangle', chord: 'sine',     ring: 0.32, snare: 5200, glassy: true },
    clock:  { lead: 'square',   mouth: 1900, long: 0.8, bass: 'triangle', chord: 'triangle', ring: 0.06, snare: 2400, ticks: true },
    feast:  { lead: 'sawtooth', mouth: 2100, long: 1.1, bass: 'sawtooth', chord: 'sawtooth', ring: 0.08, snare: 1800 }
  };

  function playStep(song, step, when, len, layer) {
    const b = BANDS[song.band], out = band.tone;
    const s = step % song.steps, bar = Math.floor(step / song.steps), chord = song.chords[bar];
    const waltz = song.steps === 6, tune = song.tune[step];
    const say = o => S.note(Object.assign({ when, out }, o));
    const tap = o => S.hiss(Object.assign({ when, out }, o));
    const hz = S.hz;

    // Always: bass, chords off the beat, and the tune.
    if (s === 0 || (!waltz && s === 4)) {
      const n = chord.bass + (s ? chord.fifth - (chord.bass + chord.fifth > 50 ? 12 : 0) : 0);
      say({ f: hz(n) * (b.slide ? 0.8 : 1), via: b.slide ? hz(n) * 1.04 : 0, to: b.slide ? hz(n) : 0, dur: len * 1.7, type: b.bass, mouth: b.bass === 'sawtooth' ? 600 : 0, g: 0.3 });
      say({ f: hz(n + 12), dur: len * 0.9, g: 0.1 });         // small speakers can't play the low one
    }
    if (waltz ? s === 2 || s === 4 : s === 2 || s === 6) {
      chord.notes.forEach(n => say({ f: hz(n), dur: Math.max(b.ring, len * 0.55), type: b.chord, mouth: b.chord === 'sine' || b.chord === 'triangle' ? 0 : 1500, g: b.chord === 'sine' ? 0.075 : 0.048 }));
    }
    if (tune) {
      const lead = { f: hz(tune), dur: len * b.long, type: b.lead, mouth: b.mouth, q: 1.5, g: 0.125 };
      say(lead);
      S.note(Object.assign({ when }, lead, { g: 0.05, out: band.echo }));
      if (b.glassy) say({ f: hz(tune) * 2.76, dur: 0.12, type: 'sine', g: 0.035 });
      if (layer >= 1) { say({ f: hz(tune + 12), dur: len * 1.2, g: 0.05 }); say({ f: hz(tune) * 6, dur: 0.05, type: 'sine', g: 0.018 }); }   // 2: music box
      if (layer >= 4) {                                        // 7: a second voice under the tune
        const under = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => tune - d).find(n => d(n, chord) && tune - n >= 3);
        if (under) say({ f: hz(under), dur: len * b.long, type: b.lead, mouth: b.mouth, q: 1.5, g: 0.07 });
      }
    }
    if (b.ticks) tap({ f: s % 2 ? 2300 : 3400, q: 9, dur: 0.028, g: s % 2 ? 0.15 : 0.2 });
    if (layer >= 2) tap({ f: 7800, kind: 'highpass', dur: s % 2 ? 0.03 : 0.045, g: s % 2 ? 0.085 : 0.04 });   // 3: shaker
    if (layer >= 3) {                                          // 5: drums and a running line
      if (s === 0 || (!waltz && s === 4)) say({ f: 170, to: 48, dur: 0.15, type: 'sine', g: 0.42 });
      if (waltz ? s === 2 || s === 4 : s === 2 || s === 6) { tap({ f: b.snare, dur: 0.09, g: 0.16 }); say({ f: 240, to: 150, dur: 0.06, g: 0.09 }); }
      say({ f: hz(chord.notes[[0, 1, 2, 1][s % 4]] + 12), dur: len * 0.6, g: 0.045 });
    }
    if (layer >= 4 && s === 0) chord.notes.forEach(n => say({ f: hz(n + 12), dur: len * song.steps * 0.95, type: 'sawtooth', mouth: 900, q: 2, wobble: [5.5, 5], g: 0.022, attack: 0.12 }));   // 7: ghost choir
    if (layer >= 5) [0, 0.5].forEach((half, i) => say({ f: hz(chord.notes[(s + i) % 3] + 24 + (s % 4 > 1 ? 12 : 0)), dur: 0.07, type: 'sine', g: 0.035, at: half * len }));   // 10: sparkle
  }
  const d = (n, chord) => chord.notes.some(c => (c - n) % 12 === 0);

  window.FeedMusic = {
    tick, layerOf, songs, playStep,
    state: () => ({ song: band.song, step: band.step, tempo: band.tempo, mood: band.mood })
  };
})();
