/* Booha Invaders: the songs, one for each room and each boss.

   A song is { tempo, steps, chords, tune, play }:
     steps   half-beats in a bar (8 = four beats, 6 = a waltz)
     chords  one per bar: root and fifth for the bass, "up" for the chord
     tune    one number per step for the whole song, 0 = rest
     play(m) sounds one step. m has step, s (place in the bar), bar, len
             (seconds), band (1-4, from the streak), chord, tune, and three
             ways to make a sound: say (a voice), tap (noise), ring (a bell).
   Notes are MIDI numbers: 62 is D, 69 is A. Flags: boss (speeds up as the
   boss weakens), calm (speeds up less), steady (never changes).

   To add a song: write it here, then name it in SONG_FOR_ROOM or
   SONG_FOR_BOSS. The band that plays it is invaders-march.js. */

const SONG_FOR_ROOM = { forest: "forest", mirror: "mirror", dark: "dark", flip: "circus" };
const SONG_FOR_BOSS = { dotty: "bigDotty", poopika: "poopika", king: "king" };

// A tune hung upside down: every step up becomes a step down.
const D_MINOR = [0, 2, 3, 5, 7, 8, 11];
function upsideDown(midi) {
  const up = midi - 62, octave = Math.floor(up / 12), step = D_MINOR.indexOf(((up % 12) + 12) % 12);
  if (step < 0) return 0;                // a passing note: leave it out
  const n = 11 - (octave*7 + step);
  return 62 + Math.floor(n/7)*12 + D_MINOR[((n % 7) + 7) % 7];
}

const SONGS = (() => {                  // the helpers stay in here
// ── The chords ───────────────────────────────────────────────
const Dm = { root: 38, fifth: 33, up: [62, 65, 69] };
const Bb = { root: 34, fifth: 41, up: [62, 65, 70] };
const Gm = { root: 43, fifth: 38, up: [62, 67, 70] };
const A7 = { root: 33, fifth: 40, up: [61, 64, 67] };
const D  = { root: 38, fifth: 33, up: [62, 66, 69] };
const G  = { root: 43, fifth: 38, up: [62, 67, 71] };
const A  = { root: 33, fifth: 40, up: [61, 64, 69] };

// ── Shared players ───────────────────────────────────────────
const tuba = (m, midi, long = 1.5) => {
  m.say({ f: hz(midi + 12), dur: m.len*long, type: "sawtooth", mouth: 1000, q: 1.5, g: 0.34, attack: 0.012 });
  m.say({ f: hz(midi + 12), dur: m.len*long, type: "triangle", g: 0.26, attack: 0.01 });
};
const stomp = (m, g = 0.30) => { m.say({ f: 210, to: 60, dur: 0.12, type: "triangle", g }); m.tap({ f: 900, to: 300, dur: 0.05, g: g*0.47 }); };
const pluck = (m, g = 0.10, up = 0) => m.chord.up.forEach(n => m.say({ f: hz(n + up), dur: Math.min(0.16, m.len), type: "square", mouth: 2400, q: 1, g }));
const tick = (m, g = 0.06) => m.tap({ f: 6500, dur: 0.025, g });
const snare = (m, g = 0.26) => { m.tap({ f: 1900, dur: 0.10, g }); m.say({ f: 230, to: 150, dur: 0.05, g: g*0.35 }); };
const roll = (m, g = 0.14) => [0, 0.34, 0.67].forEach(p => m.tap({ f: 2100, dur: 0.04, g, at: p*m.len }));
const ghosts = (m, long, g = 0.08) => m.chord.up.forEach(n => m.say({ f: hz(n + 12), dur: m.len*long, type: "sawtooth", mouth: 620, q: 4, wobble: [5.5, 5], g, attack: m.len*1.5 }));
const brass = (m, midi, long, g = 0.12) => [0, -12].forEach(o => m.say({ f: hz(midi + o), dur: m.len*long, type: "sawtooth", mouth: 1700, q: 1.5, g, attack: 0.02 }));

return {
  // ── The forest: a small crooked march ──
  forest: {
    tempo: 92, steps: 8, chords: [Dm, Bb, Gm, A, Dm, Gm, A7, Dm],
    tune: [
      74, 0,77,76,74, 0,69, 0,  70, 0,74, 0,77, 0,74, 0,  79, 0,77, 0,76, 0,74, 0,  73, 0,76, 0,69, 0, 0, 0,
      74, 0,77,76,74, 0,81, 0,  82, 0,81, 0,79, 0,77, 0,  76, 0,79, 0,73, 0,76, 0,  74, 0, 0, 0,62, 0, 0, 0,
    ],
    play(m) {
      if (m.s === 0 || m.s === 4) { tuba(m, m.s ? m.chord.fifth : m.chord.root); stomp(m); }
      if (m.s === 2 || m.s === 6) pluck(m);
      if (m.s % 2) tick(m, m.s === 7 ? 0.10 : 0.06);
      if (m.band >= 2 && m.tune) m.ring(m.tune, { dur: m.len*2.2, g: 0.19 });
      if (m.band >= 3) { if (m.s === 2 || m.s === 6) snare(m); if (m.s === 7) roll(m); }
      if (m.band >= 4 && m.s === 0) ghosts(m, 8);
    },
  },

  // ── Mirror Hall: a music-box waltz. The reflection answers from the other
  //    side, one step late; break it and the answer is gone ──
  mirror: {
    tempo: 104, steps: 6, chords: [Dm, A, Dm, Gm, Dm, Bb, A7, Dm],
    tune: [
      81, 0,77, 0,74, 0,  73, 0,76, 0,79, 0,  77, 0,81, 0,86, 0,  82, 0,79, 0,74, 0,
      81, 0,77, 0,74,76,  77, 0,74, 0,70, 0,  69, 0,73, 0,76, 0,  74, 0, 0, 0, 0, 0,
    ],
    play(m) {
      if (m.s === 0) m.say({ f: hz(m.chord.root + 12), dur: m.len*4, type: "triangle", g: 0.42, attack: 0.01 });
      if (m.s === 2 || m.s === 4) m.chord.up.forEach(n => m.ring(n, { dur: m.len*1.6, g: 0.07 }));
      if (m.tune) {
        m.ring(m.tune, { dur: m.len*3.5, g: 0.20, x: W()*0.12 });
        if (reflectionWhole()) m.ring(m.tune, { dur: m.len*3, g: 0.11, x: W()*0.88, at: m.len });
      }
      if (m.band >= 2) m.ring(m.chord.up[m.s % 3] + 24, { dur: m.len*1.2, g: 0.05 });
      if (m.band >= 3) { if (m.s === 0) stomp(m, 0.24); if (m.s === 2 || m.s === 4) m.tap({ f: 3400, dur: 0.06, g: 0.14 }); }
      if (m.band >= 4 && m.s === 0) ghosts(m, 6);
    },
  },

  // ── Lights Out: a pulse, a clock, and something humming far away ──
  dark: {
    tempo: 78, steps: 8, calm: true, chords: [Dm, Bb, Gm, A, Dm, Gm, A7, Dm],
    tune: [
      74,0,0,0,77,0,0,0,  77,0,0,0,74,0,0,0,  79,0,0,0,74,0,0,0,  76,0,0,0,73,0,0,0,
      74,0,0,0,69,0,0,0,  70,0,0,0,67,0,0,0,  69,0,0,0,73,0,0,0,  74,0,0,0, 0,0,0,0,
    ],
    play(m) {
      if (m.s === 0) [0, 0.6].forEach(d => m.say({ f: hz(m.chord.root + 12) + d, dur: m.len*7, type: "sawtooth", mouth: 520, q: 3, wobble: [4, 2], g: 0.20, attack: m.len }));
      if (m.s === 0 || m.s === 1) m.say({ f: 190, to: 62, dur: 0.16, type: "triangle", g: m.s ? 0.30 : 0.46 });
      if (m.s % 2) m.tap({ f: m.s % 4 === 1 ? 5200 : 3900, dur: 0.02, g: 0.13 });
      if (m.tune) m.say({ f: hz(m.tune), via: hz(m.tune)*1.006, dur: m.len*4.2, type: "sine", wobble: [5.4, 9], g: m.band >= 2 ? 0.20 : 0.11, attack: m.len*0.8 });
      if (m.band >= 2 && m.s === 6 && m.bar % 2) m.ring(m.chord.up[2] + 24, { dur: m.len*4, g: 0.08 });
      if (m.band >= 3 && (m.s === 3 || m.s === 6)) m.tap({ f: 420, to: 180, dur: 0.12, g: 0.24 });
      if (m.band >= 4 && m.s === 0) ghosts(m, 8);
    },
  },

  // ── Upside Down: a tipsy circus. When the room turns over, so does the tune ──
  circus: {
    tempo: 106, steps: 8, chords: [Dm, Gm, Gm, A, Dm, Bb, A7, Dm],
    tune: [
      74, 0,73,74,77, 0,74, 0,  79, 0,78,79,82, 0,79, 0,  82, 0,81,79,77, 0,74, 0,  76, 0,73, 0,69, 0,73, 0,
      74, 0,73,74,77, 0,81, 0,  82, 0,81,79,77, 0,74, 0,  76, 0,79, 0,73, 0,76, 0,  74, 0, 0, 0,86, 0, 0, 0,
    ],
    play(m) {
      const over = worldTurned(), lift = over ? 12 : 0;
      if (m.s === 0 || m.s === 4) { tuba(m, (m.s ? m.chord.fifth : m.chord.root) + lift, 1.1); stomp(m, 0.26); }
      if (m.s % 4 === 2) pluck(m, 0.11, over ? -12 : 0);
      if (m.s % 2) tick(m, 0.07);
      const n = m.tune && over ? upsideDown(m.tune) : m.tune;
      if (n) {                           // a wheezy fairground organ
        m.say({ f: hz(n), dur: m.len*1.3, type: "square", mouth: 2300, q: 1, wobble: [7, 6], g: 0.085, attack: 0.012 });
        m.say({ f: hz(n + 12), dur: m.len*1.2, type: "triangle", wobble: [7, 9], g: 0.07, attack: 0.012 });
      }
      if (m.band >= 2 && m.s % 4 === 2) m.tap({ f: 7800, dur: 0.12, g: 0.10 });
      if (m.band >= 3) { if (m.s % 4 === 2) snare(m, 0.22); if (m.s === 7) roll(m); }
      if (m.band >= 4 && m.tune) m.ring(m.tune + 12, { dur: m.len*1.5, g: 0.08 });
    },
  },

  // ── Big Dotty: heavy feet, coming closer ──
  bigDotty: {
    tempo: 118, steps: 8, boss: true, chords: [Dm, Dm, Bb, Bb, Gm, Gm, A, A7],
    tune: [
      62, 0, 0,65, 0, 0,68, 0,  67, 0,65, 0,62, 0, 0, 0,  70, 0, 0,69, 0, 0,65, 0,  62, 0,65, 0,70, 0, 0, 0,
      67, 0, 0,70, 0, 0,73, 0,  74, 0,73, 0,70, 0, 0, 0,  69, 0, 0,73, 0, 0,76, 0,  79, 0,76, 0,73, 0,70, 0,
    ],
    play(m) {
      const boss = bugs.find(b => b.alive && b.isBoss), angry = boss ? boss.phase : 1;
      m.say({ f: hz(m.chord.root + (m.s === 3 || m.s === 6 ? 24 : 12)), dur: m.len*0.8, type: "sawtooth", mouth: 850, q: 3, g: 0.27 });
      if (m.s === 0 || m.s === 4 || (angry >= 3 && m.s % 2 === 0)) stomp(m, 0.40);
      if (m.s === 2 || m.s === 6) snare(m, 0.30);
      if (m.s % 2) tick(m, 0.10);
      if (m.tune) brass(m, m.tune, 1.7, 0.13);
      if (angry >= 2 && m.s === 0) ghosts(m, 7, 0.07);
      if (angry >= 3 && m.s === 7) roll(m, 0.22);
    },
  },

  // ── Poopika: a sweet lullaby. Stare at her and it goes sour ──
  poopika: {
    tempo: 100, steps: 6, boss: true, chords: [D, G, A, D, G, D, A, D],
    tune: [
      78, 0,81, 0,78, 0,  79, 0,83, 0,79, 0,  76, 0,81, 0,79, 0,  78, 0, 0, 0, 0, 0,
      86, 0,83, 0,79, 0,  81, 0,78, 0,74, 0,  76, 0,79, 0,73, 0,  74, 0, 0, 0, 0, 0,
    ],
    play(m) {
      const her = bugs.find(b => b.alive && b.job === "poopika"), sour = her ? her.stare : 0, ugly = !!her && her.ugly;
      const bend = n => hz(ugly ? n - ([66, 71, 78, 83].includes(n) ? 1 : 0) : n) * (1 - sour*0.035);   // major slips into minor, and out of tune
      if (m.s === 0) m.say({ f: bend(m.chord.root + 12), dur: m.len*4.5, type: ugly ? "sawtooth" : "triangle", mouth: ugly ? 700 : 1600, g: ugly ? 0.30 : 0.38, attack: 0.02 });
      if (m.s === 2 || m.s === 4) m.chord.up.forEach(n => m.say({ f: bend(n), dur: m.len*1.4, type: "triangle", g: 0.09 }));
      if (m.tune) {
        m.say({ f: bend(m.tune), dur: m.len*3, type: "triangle", g: 0.20 });
        m.say({ f: bend(m.tune)*3.01, dur: 0.1, type: "sine", g: 0.06 });
        if (ugly) m.say({ f: bend(m.tune - 12), dur: m.len*2.2, type: "sawtooth", mouth: 1100, q: 4, wobble: [13, 14], g: 0.13 });
      }
      if (ugly) {
        if (m.s === 0 || m.s === 3) stomp(m, 0.42);
        if (m.s === 5) m.tap({ f: 700, to: 200, dur: 0.18, g: 0.24 });
      } else if (m.s === 0) m.ring(m.chord.up[2] + 24, { dur: m.len*4, g: 0.05 });
    },
  },

  // ── King Dotty: a pompous parade for himself ──
  king: {
    tempo: 112, steps: 8, boss: true, chords: [Dm, Dm, Gm, A, Dm, Gm, A7, Dm],
    tune: [
      74, 0,74,74,77, 0,74, 0,  81, 0, 0,79,77, 0,76, 0,  79, 0,79,79,82, 0,79, 0,  81, 0, 0, 0,73, 0,76, 0,
      86, 0, 0,85,86, 0,81, 0,  82, 0,81, 0,79, 0,77, 0,  76, 0,81, 0,79, 0,73, 0,  74, 0, 0,74,74, 0, 0, 0,
    ],
    play(m) {
      const him = bugs.find(b => b.alive && b.job === "king"), phase = him ? him.phase : 1;
      if (m.s === 0 || m.s === 4) { tuba(m, m.s ? m.chord.fifth : m.chord.root, 1.2); stomp(m, 0.40); }
      if (m.bar % 4 === 3 && m.s >= 4) m.say({ f: hz(45 + (m.s % 2)*5), to: hz(43), dur: 0.2, type: "triangle", g: 0.42 });   // kettledrums
      if (m.s === 2 || m.s === 6) { pluck(m, 0.10); snare(m, 0.26); }
      if (m.s === 3 || m.s === 7) roll(m, 0.14);
      const n = m.tune && worldTurned() ? upsideDown(m.tune) : m.tune;
      if (n) brass(m, n, m.s % 2 ? 0.9 : 1.8, 0.14);
      if (phase >= 2 && m.tune) m.ring(m.tune + 12, { dur: m.len*1.4, g: 0.10 });
      if (phase >= 3) { if (m.s === 0) ghosts(m, 7, 0.08); if (m.s % 2 === 0) stomp(m, 0.24); }
    },
  },

  // ── The end of the fight: the forest march, in a good mood at last ──
  party: {
    tempo: 124, steps: 8, steady: true, chords: [D, G, G, A, D, G, A, D],
    tune: [
      74, 0,78,76,74, 0,69, 0,  71, 0,74, 0,79, 0,74, 0,  79, 0,78, 0,76, 0,74, 0,  73, 0,76, 0,69, 0, 0, 0,
      74, 0,78,76,74, 0,81, 0,  83, 0,81, 0,79, 0,78, 0,  76, 0,79, 0,73, 0,76, 0,  74, 0, 0, 0,86, 0, 0, 0,
    ],
    play(m) {
      if (m.s === 0 || m.s === 4) { tuba(m, m.s ? m.chord.fifth : m.chord.root, 1.1); stomp(m, 0.26); }
      if (m.s === 2 || m.s === 6) { pluck(m, 0.11); m.tap({ f: 1500, dur: 0.07, g: 0.20 }); }
      if (m.s % 2) tick(m, 0.07);
      if (m.tune) { m.ring(m.tune, { dur: m.len*2, g: 0.17 }); m.say({ f: hz(m.tune), dur: m.len*1.4, type: "square", mouth: 1900, q: 1, wobble: [6, 5], g: 0.05 }); }
      if (m.s === 7) roll(m, 0.10);
    },
  },
};
})();
