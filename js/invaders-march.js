/* Booha Invaders: the march under the waves, made in code.

   It listens to the game instead of just looping:
   - it speeds up as the wave's bugs fall, and starts a little faster each wave;
   - a streak brings in more of the band (tune, drums, ghost choir);
   - with little energy left it goes dull and a heartbeat joins in;
   - it steps back while Booha shouts.
   Bosses keep their own recorded music, so the march is silent then.

   The engine calls tickMarch() every frame; it books notes a moment ahead. */

const march = { step: 0, nextAt: null, tempo: 0, gain: null, tone: null, dull: false, duckUntil: 0 };

// Eight bars, two chords' worth of tension and home again. MIDI notes.
const MARCH_CHORDS = [
  { root: 38, fifth: 33, up: [62, 65, 69] },   // D minor
  { root: 34, fifth: 41, up: [62, 65, 70] },   // B flat
  { root: 43, fifth: 38, up: [62, 67, 70] },   // G minor
  { root: 33, fifth: 40, up: [61, 64, 69] },   // A
  { root: 38, fifth: 33, up: [62, 65, 69] },
  { root: 43, fifth: 38, up: [62, 67, 70] },
  { root: 33, fifth: 40, up: [61, 64, 67] },
  { root: 38, fifth: 45, up: [62, 65, 69] },
];
// The tune, eight steps to a bar; 0 is a rest.
const MARCH_TUNE = [
  74,  0, 77, 76, 74,  0, 69,  0,   70,  0, 74,  0, 77,  0, 74,  0,
  79,  0, 77,  0, 76,  0, 74,  0,   73,  0, 76,  0, 69,  0,  0,  0,
  74,  0, 77, 76, 74,  0, 81,  0,   82,  0, 81,  0, 79,  0, 77,  0,
  76,  0, 79,  0, 73,  0, 76,  0,   74,  0,  0,  0, 62,  0,  0,  0,
];

function waveProgress() {                // 0 at the first bug, 1 at the last
  const part = WS.targetCount > 0 ? clamp(WS.killed / WS.targetCount, 0, 1) : 0;
  return WS.phase === "run" ? clamp((Math.min(WS.groupIdx, 3) + part) / 4, 0, 1) : 0;
}
function marchTempo() {                  // beats per minute
  const base = SOUND_CONFIG.tempo + Math.min(WS.wave - 1, 15) * SOUND_CONFIG.tempoPerWave;
  const lastOne = WS.phase === "run" && WS.targetCount > 2 && WS.targetCount - WS.killed === 1 ? 1.12 : 1;
  return base * (1 + waveProgress() * SOUND_CONFIG.tempoRise) * lastOne;
}
function marchAllowed() {
  return SOUND_CONFIG.waveMusic === "march" && started && !paused && !muted && !gameOver &&
    !bossAlive && !bossCinematic.active && WS.phase !== "boss" && WS.phase !== "boss_cinematic" && !WS.bossDown;
}

function buildMarch() {
  march.tone = audioCtx.createBiquadFilter();
  march.tone.type = "lowpass"; march.tone.frequency.value = 9000;
  march.gain = audioCtx.createGain();
  march.gain.gain.value = SOUND_CONFIG.music;
  march.tone.connect(march.gain); march.gain.connect(audioOut);
}

function tickMarch() {
  if (!audioCtx || !audioOut || audioCtx.state !== "running") { march.nextAt = null; return; }
  if (!marchAllowed()) { march.nextAt = null; march.tempo = 0; return; }
  if (!march.gain) buildMarch();
  const now = audioNow();

  const dull = player.energy <= SOUND_CONFIG.dangerEnergy;
  if (dull !== march.dull) {
    march.dull = dull;
    march.tone.frequency.setTargetAtTime(dull ? 650 : 9000, now, 0.25);
  }

  if (march.nextAt == null || march.nextAt < now - 0.2) {   // (re)start on a bar line
    march.nextAt = now + 0.06;
    march.step = Math.ceil(march.step / 8) * 8;
  }
  const want = marchTempo();
  march.tempo = march.tempo ? march.tempo + (want - march.tempo) * 0.03 : want;
  while (march.nextAt < now + 0.12) {
    const len = 30 / march.tempo;                            // half a beat
    playMarchStep(march.step, march.nextAt, len);
    march.nextAt += len;
    march.step = (march.step + 1) % MARCH_TUNE.length;
  }
}

function playMarchStep(step, when, len) {
  // In Mirror Hall the tune runs backwards, over the chords in reverse, and
  // the music box always plays along.
  const backwards = inMirrorHall(), s = step % 8, bar = Math.floor(step / 8);
  const chord = MARCH_CHORDS[backwards ? 7 - bar : bar];
  const tune = MARCH_TUNE[backwards ? MARCH_TUNE.length - 1 - step : step];
  const band = weaponLevel(), out = march.tone;
  const say = o => note({ when, out, ...o });
  const tap = o => hiss({ when, out, ...o });
  try {
    if (s === 0 || s === 4) {            // oom: tuba and a stomp
      const m = s === 0 ? chord.root : chord.fifth;
      say({ f: hz(m + 12), dur: len * 1.5, type: "sawtooth", mouth: 1000, q: 1.5, g: 0.34, attack: 0.012 });
      say({ f: hz(m + 12), dur: len * 1.6, type: "triangle", g: 0.26, attack: 0.01 });
      say({ f: 210, to: 60, dur: 0.12, type: "triangle", g: 0.30 });
      tap({ f: 900, to: 300, dur: 0.05, g: 0.14 });
    }
    if (s === 2 || s === 6) {            // pah: plucked chord
      chord.up.forEach(m => say({ f: hz(m), dur: Math.min(0.16, len), type: "square", mouth: 2400, q: 1, g: 0.10 }));
    }
    if (s % 2) tap({ f: 6500, dur: 0.025, g: s === 7 ? 0.10 : 0.06 });   // clock tick

    if ((band >= 2 || backwards) && tune) bell(tune, { when, out, dur: len * 2.2, g: 0.19 });
    if (band >= 3) {
      if (s === 2 || s === 6) tap({ f: 1900, dur: 0.10, g: 0.26 });
      if (s === 7) [0, 0.34, 0.67].forEach(p => tap({ f: 2100, dur: 0.04, g: 0.14, at: p * len }));
    }
    if (band >= 4 && s === 0) {          // ghosts singing "ooh"
      chord.up.forEach(m => say({ f: hz(m + 12), dur: len * 8, type: "sawtooth", mouth: 620, q: 4, wobble: [5.5, 5], g: 0.08, attack: len * 1.5 }));
    }
    if (march.dull && (s === 0 || s === 1)) say({ f: 170, to: 55, dur: 0.17, type: "triangle", g: s ? 0.5 : 0.75 });
  } catch (_) {}
}

// Make room for the BOO. Boss music steps back too, then returns.
function duckMusic(seconds) {
  if (!audioCtx) return;
  const now = audioNow();
  if (march.gain) {
    march.gain.gain.cancelScheduledValues(now);
    march.gain.gain.setTargetAtTime(SOUND_CONFIG.music * 0.12, now, 0.02);
    march.gain.gain.setTargetAtTime(SOUND_CONFIG.music, now + seconds, 0.22);
  }
  if (bossBgm && bossAlive) {
    setTrackVolume(bossBgm, 0.25);
    march.duckUntil = now + seconds;
  }
}
function tickBossDuck() {
  if (!march.duckUntil || audioNow() < march.duckUntil) return;
  march.duckUntil = 0;
  if (bossBgm) setTrackVolume(bossBgm, 0.9);
}
