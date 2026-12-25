/* Booha Invaders: every sound effect, made in code (no audio files).

   The engine says what happened: playSfx("kill", 1, x). This file decides what
   that sounds like, and puts it on the left or right where x is.
   Two instruments do nearly everything: note() is a pitched voice that can
   slide, hiss() is shaped noise (wind, crackle, thuds).

   The march that plays under the waves is in invaders-march.js.
   Volumes are in invaders-data.js (SOUND_CONFIG). */

let audioCtx = null, audioReady = false;
let audioMaster = null;          // effects go in here
let audioOut = null;             // effects and march meet here, then the limiter
let noiseBuf = null;
let voicesNow = 0;               // voices sounding; old iPads get a ceiling
let lastPlayed = {};             // when each crowded sound last played
let killNoteAt = 0;              // several kills at once become a quick run

function audioNow() { return audioCtx ? audioCtx.currentTime : 0; }

// The app's shared audio context: it wakes on a tap, comes back after a phone
// call, and plays with the iPad's silent switch on.
function ensureAudio() {
  try {
    if (!audioCtx) {
      const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
      audioCtx = window.BoohaSFX?.context?.() || (AudioContextCtor ? new AudioContextCtor() : null);
      if (audioCtx) buildAudio();
    }
    if (audioCtx && audioCtx.state !== "running" && audioCtx.state !== "closed") audioCtx.resume().catch(() => {});
    audioReady = !!audioCtx;
  } catch (_) {
    audioReady = false;
  }
}

function buildAudio() {
  const limiter = audioCtx.createDynamicsCompressor();
  limiter.threshold.value = -12; limiter.ratio.value = 10; limiter.knee.value = 8;
  limiter.attack.value = 0.003; limiter.release.value = 0.14;
  audioOut = audioCtx.createGain();
  audioOut.gain.value = muted ? 0 : SOUND_CONFIG.master;
  audioOut.connect(limiter); limiter.connect(audioCtx.destination);
  audioMaster = audioCtx.createGain();
  audioMaster.gain.value = SOUND_CONFIG.effects;
  audioMaster.connect(audioOut);
  noiseBuf = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}

const hz = midi => 440 * Math.pow(2, (midi - 69) / 12);

// ── The two instruments ──────────────────────────────────────
// at = seconds from now, x = place on screen, out = where it goes.
function finish(source, gain, o, start, dur) {
  const out = o.out || audioMaster;
  let last = gain;
  if (o.x != null && audioCtx.createStereoPanner) {
    const pan = audioCtx.createStereoPanner();
    pan.pan.value = clamp((o.x / W()) * 2 - 1, -1, 1) * 0.75;
    gain.connect(pan); last = pan;
  }
  last.connect(out);
  voicesNow++;
  source.onended = () => { voicesNow = Math.max(0, voicesNow - 1); try { last.disconnect(); } catch (_) {} };
  source.start(start);
  source.stop(start + dur + 0.03);
}
function envelope(g, start, dur, level, attack) {
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), start + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
}
function note(o) {
  if (!audioCtx || voicesNow >= SOUND_CONFIG.maxVoices) return;
  const start = (o.when ?? audioNow()) + (o.at || 0), dur = o.dur || 0.12;
  const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
  osc.type = o.type || "triangle";
  osc.frequency.setValueAtTime(Math.max(20, o.f), start);
  if (o.via) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.via), start + dur * 0.35);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), start + dur);
  if (o.wobble) {                       // [times per second, Hz up and down]
    const lfo = audioCtx.createOscillator(), depth = audioCtx.createGain();
    lfo.frequency.value = o.wobble[0]; depth.gain.value = o.wobble[1];
    lfo.connect(depth); depth.connect(osc.frequency);
    lfo.start(start); lfo.stop(start + dur + 0.03);
  }
  envelope(g, start, dur, o.g || 0.1, o.attack || 0.005);
  if (o.mouth) {                        // a filter that makes it sing
    const lp = audioCtx.createBiquadFilter();
    lp.type = "lowpass"; lp.Q.value = o.q || 5; lp.frequency.value = o.mouth;
    osc.connect(lp); lp.connect(g);
  } else osc.connect(g);
  finish(osc, g, o, start, dur);
}
function hiss(o) {
  if (!audioCtx || voicesNow >= SOUND_CONFIG.maxVoices) return;
  const start = (o.when ?? audioNow()) + (o.at || 0), dur = Math.min(0.95, o.dur || 0.1);
  const src = audioCtx.createBufferSource(), band = audioCtx.createBiquadFilter(), g = audioCtx.createGain();
  src.buffer = noiseBuf;
  src.playbackRate.value = o.rate || 1;
  band.type = o.kind || "bandpass"; band.Q.value = o.q || 0.8;
  band.frequency.setValueAtTime(o.f, start);
  if (o.to) band.frequency.exponentialRampToValueAtTime(o.to, start + dur);
  envelope(g, start, dur, o.g || 0.1, o.attack || 0.004);
  src.connect(band); band.connect(g);
  finish(src, g, o, start, dur);
}
function bell(midi, o) {                // music box: a note and its glassy top
  note({ f: hz(midi), dur: 0.32, g: 0.10, ...o });
  note({ f: hz(midi) * 3.01, dur: 0.09, ...o, type: "sine", g: (o?.g || 0.10) * 0.35 });
}
function run(midis, gap, o) { midis.forEach((m, i) => bell(m, { ...o, at: (o?.at || 0) + i * gap })); }

// ── What each thing sounds like ──────────────────────────────
// Everything is in D minor, like the march, so it all fits together.
const KILL_SCALE = [62, 65, 67, 69, 74, 77, 79, 81, 86, 89, 91, 93];
function killPitch(streak) {
  const i = Math.max(0, streak - 1), top = KILL_SCALE.length;
  return KILL_SCALE[i < top ? i : top - 4 + (i - top) % 4];
}

const SFX = {
  // Booha
  fire() {
    const mode = weaponMode();
    if (mode === "spread") [0, 4, 7].forEach((s, i) => note({ f: hz(77 + s), to: hz(65 + s), dur: 0.05, g: 0.022, at: i * 0.012 }));
    else if (mode === "burst") { note({ f: 620, to: 210, dur: 0.07, type: "square", g: 0.022 }); hiss({ f: 1800, dur: 0.04, g: 0.03 }); }
    else if (mode === "pierce") note({ f: 1500, to: 300, dur: 0.12, type: "sawtooth", mouth: 2200, g: 0.035 });
    else note({ f: 700, to: 330, dur: 0.05, g: 0.032 });
  },
  player() {                            // ow!
    note({ f: 520, via: 640, to: 210, dur: 0.3, type: "sawtooth", mouth: 1100, wobble: [14, 26], g: 0.20 });
    hiss({ f: 500, to: 120, dur: 0.14, g: 0.22 });
  },
  lifeLost() {                          // a long ghostly slide down
    note({ f: hz(81), to: hz(50), dur: 0.95, type: "sawtooth", mouth: 900, wobble: [7, 18], g: 0.22, attack: 0.03 });
    note({ f: hz(77), to: hz(45), dur: 1.05, type: "sawtooth", mouth: 700, wobble: [6, 14], g: 0.14, attack: 0.05 });
  },
  shield() { run([86, 81, 77], 0.03, { g: 0.09 }); hiss({ f: 3500, to: 900, dur: 0.22, g: 0.12 }); },
  booReady() { run([74, 77, 81, 86], 0.05, { g: 0.09 }); },
  nearMiss(m, x) { hiss({ f: 1400, to: 4200, dur: 0.09, g: 0.07, x }); note({ f: 1250, to: 1700, dur: 0.06, g: 0.03, x }); },
  comboLost() { note({ f: hz(69), to: hz(57), dur: 0.3, mouth: 900, type: "sawtooth", g: 0.08 }); },

  // Dotty
  hit(m, x) { note({ f: rand(340, 460), to: 190, dur: 0.05, type: "square", g: 0.035, x }); hiss({ f: 2400, dur: 0.03, g: 0.05, x }); },
  kill(m, x) {                          // pop! and the next step of the streak's scale
    const now = audioNow();
    killNoteAt = Math.max(now, Math.min(now + 0.6, killNoteAt + 0.045));
    bell(killPitch(combo), { at: killNoteAt - now, g: 0.13, x });
    hiss({ f: 900, to: 300, dur: 0.08, g: 0.13, x });
  },
  diveWind(m, x) {                      // wings rattling: about to go
    for (let i = 0; i < 6; i++) note({ f: 210 + i * 26, dur: 0.05, type: "sawtooth", mouth: 1500, g: 0.05, at: i * 0.075, x });
  },
  dive(m, x) {
    note({ f: 1250, to: 260, dur: 0.75, wobble: [30, 60], g: 0.075, x, attack: 0.03 });
    note({ f: 230, to: 120, dur: 0.7, type: "sawtooth", mouth: 900, wobble: [38, 40], g: 0.06, x });
  },
  bugShot(m, x) { note({ f: 300, via: 420, to: 150, dur: 0.09, mouth: 1000, type: "square", g: 0.035, x }); },
  dizzy(m, x) { note({ f: 760, to: 520, dur: 0.7, type: "sine", wobble: [9, 150], g: 0.05, x }); },

  // Bombers and rocks
  bomber(m, x) { note({ f: 1500, to: 420, dur: 0.85, type: "sine", g: 0.05, x, attack: 0.05 }); },
  rock(m, x) { hiss({ f: 420, to: 140, dur: 0.12, g: 0.16, x, kind: "lowpass" }); note({ f: 150, to: 70, dur: 0.09, g: 0.09, x }); },
  boom(m, x) { hiss({ f: 1500, to: 90, dur: 0.45, g: 0.34, x, kind: "lowpass" }); note({ f: 120, to: 34, dur: 0.4, type: "sine", g: 0.26, x }); },

  // The boss
  boss(m, x) { note({ f: rand(120, 150), to: 62, dur: 0.11, type: "sawtooth", mouth: 700, g: 0.10, x }); hiss({ f: 1000, dur: 0.04, g: 0.07, x }); },
  bossAppear() {
    note({ f: 46, to: 31, dur: 1.7, type: "sawtooth", mouth: 260, wobble: [11, 7], g: 0.5, attack: 0.1 });
    note({ f: hz(50), to: hz(49), dur: 1.6, type: "sawtooth", mouth: 700, g: 0.13, attack: 0.3 });
    note({ f: hz(56), to: hz(55), dur: 1.6, type: "sawtooth", mouth: 700, g: 0.13, attack: 0.3 });
    hiss({ f: 90, to: 500, dur: 0.95, g: 0.25, kind: "lowpass", attack: 0.6 });
  },
  bossPhase2(m, x) { note({ f: 95, via: 190, to: 52, dur: 0.75, type: "sawtooth", mouth: 750, wobble: [24, 16], g: 0.34, x }); },
  bossPhase3(m, x) {
    SFX.bossPhase2(m, x);
    note({ f: 240, via: 560, to: 90, dur: 0.95, type: "sawtooth", mouth: 1500, wobble: [31, 45], g: 0.18, x });
  },
  bossSpit(m, x) { note({ f: 210, to: 75, dur: 0.17, type: "square", mouth: 600, g: 0.14, x }); hiss({ f: 700, dur: 0.07, g: 0.08, x }); },
  bossDeathPop(m, x) { SFX.kill(m, x); note({ f: 260 * m, to: 80, dur: 0.1, type: "square", mouth: 1400, g: 0.08, x }); },
  bossDeathBig() {
    SFX.boom(1, null);
    note({ f: 320, via: 420, to: 28, dur: 1.5, type: "sawtooth", mouth: 900, wobble: [13, 30], g: 0.3 });
    hiss({ f: 3000, to: 120, dur: 0.95, g: 0.28, at: 0.08 });
  },

  // Mirror Hall
  roomEnter() { [93, 89, 86, 81, 77, 74].forEach((m, i) => bell(m, { at: i*0.11, g: 0.10, dur: 0.6 })); hiss({ f: 300, to: 1600, dur: 0.95, g: 0.10, attack: 0.5 }); },
  glass(m, x) { for (let i = 0; i < 9; i++) note({ f: rand(1900, 5200), dur: rand(0.05, 0.2), type: "sine", g: 0.06, at: i*0.018, x }); hiss({ f: 5200, to: 2400, dur: 0.22, g: 0.18, x }); },
  mirrorBack() { run([81, 86, 93], 0.05, { g: 0.07 }); },
  swapWarn() { [0, 0.2, 0.4].forEach(at => note({ f: hz(80), to: hz(86), dur: 0.12, type: "sine", g: 0.10, at })); },
  swap() { note({ f: 300, via: 1900, to: 420, dur: 0.4, type: "sine", g: 0.14 }); hiss({ f: 800, to: 5000, dur: 0.3, g: 0.12 }); },

  // Bugs with a job
  umbrella(m, x) { note({ f: rand(1500, 1800), to: 1250, dur: 0.07, g: 0.05, x }); note({ f: 190, to: 130, dur: 0.05, g: 0.06, x }); },
  thiefGrab(m, x) { note({ f: 500, to: 1500, dur: 0.12, type: "square", mouth: 2400, g: 0.10, x }); },
  thiefLaugh(m, x) { [0, 0.11, 0.22, 0.35].forEach((at, i) => note({ f: 900 - i*70, to: 640 - i*60, dur: 0.09, type: "square", mouth: 1800, g: 0.09, at, x })); },
  baton(m, x) { note({ f: 1150, to: 900, dur: 0.04, type: "square", mouth: 2600, g: 0.12, x }); hiss({ f: 2600, dur: 0.025, g: 0.12, x }); },
  bandStops(m, x) { [62, 66, 69, 73].forEach((n, i) => note({ f: hz(n), to: hz(n - 9), dur: 0.7, type: "sawtooth", mouth: 1100, wobble: [6 + i, 14], g: 0.07, x })); },

  // Poopika: sweet, then not
  poopikaCute(m, x) { [0, 0.1, 0.2, 0.32].forEach((at, i) => note({ f: hz(86 + (i % 2) * 3), to: hz(89 + i), dur: 0.09, type: "sine", g: 0.12, at, x })); },
  poopikaUgly(m, x) { note({ f: hz(86), to: hz(45), dur: 0.7, type: "sawtooth", mouth: 1300, wobble: [19, 40], g: 0.22, x }); note({ f: 85, to: 55, dur: 0.8, type: "sawtooth", mouth: 500, wobble: [27, 12], g: 0.30, x }); },
  poopikaHit(m, x) { note({ f: rand(900, 1200), to: 620, dur: 0.08, type: "square", mouth: 2000, g: 0.09, x }); hiss({ f: 1300, dur: 0.04, g: 0.07, x }); },
  kiss(m, x) { hiss({ f: 2600, dur: 0.05, g: 0.16, q: 3, x }); note({ f: 1100, to: 1800, dur: 0.09, type: "sine", g: 0.09, at: 0.03, x }); },
  shards(m, x) { for (let i = 0; i < 6; i++) note({ f: 3600 - i*330, dur: 0.09, type: "sine", g: 0.055, at: i*0.022, x }); hiss({ f: 3800, to: 1200, dur: 0.18, g: 0.14, x }); },

  // Lights Out, Upside Down
  chirp(m, x) { const f = rand(1700, 2300); [0, 0.06].forEach(at => note({ f, to: f*1.25, dur: 0.05, type: "sine", g: 0.055, at, x })); },
  lampOut() { hiss({ f: 1800, to: 200, dur: 0.6, g: 0.24, attack: 0.12 }); note({ f: 240, to: 110, dur: 0.7, type: "sine", g: 0.12 }); },
  flipWarn() { [0, 0.22, 0.44].forEach((at, i) => note({ f: hz(69 + i*3), to: hz(74 + i*3), dur: 0.16, type: "sine", g: 0.12, at })); },
  flip() { note({ f: 160, via: 900, to: 160, dur: 0.75, type: "sawtooth", mouth: 1200, g: 0.14 }); hiss({ f: 300, to: 3000, dur: 0.6, g: 0.18, attack: 0.25 }); },

  // Giant Booha
  giant() { note({ f: 90, to: 420, dur: 0.8, type: "sawtooth", mouth: 900, wobble: [9, 14], g: 0.26 }); run([62, 66, 69, 74, 78, 81], 0.06, { at: 0.1, g: 0.10 }); hiss({ f: 300, to: 1800, dur: 0.95, g: 0.18, at: 0.4, attack: 0.3 }); },
  chomp(m, x) { hiss({ f: 1500*m, to: 400, dur: 0.07, g: 0.24, x }); note({ f: 260*m, to: 110*m, dur: 0.09, type: "square", mouth: 1200, g: 0.14, x }); },
  gulp() { note({ f: 420, to: 90, dur: 0.22, type: "sine", g: 0.26 }); note({ f: 90, to: 200, dur: 0.12, type: "sine", g: 0.20, at: 0.2 }); },
  burp() { note({ f: 92, via: 118, to: 58, dur: 0.95, type: "sawtooth", mouth: 620, q: 6, wobble: [31, 24], g: 0.5 }); note({ f: 46, via: 60, to: 30, dur: 0.9, type: "square", mouth: 380, wobble: [27, 9], g: 0.3 }); hiss({ f: 340, to: 150, dur: 0.8, g: 0.16 }); },

  // King Dotty, and the end of the fight
  kingCall(m, x) { [62, 62, 69].forEach((n, i) => [0, 7].forEach(up => note({ f: hz(n + up), dur: i === 2 ? 0.4 : 0.1, type: "sawtooth", mouth: 1500, g: 0.09, at: i*0.13, x }))); },
  win() {
    [[62, 0], [66, 0.16], [69, 0.32], [74, 0.48], [69, 0.72], [74, 0.88]].forEach(([n, at], i) => [0, 4, 7].forEach(up => note({ f: hz(n + up), dur: i === 5 ? 1.6 : 0.2, at, type: "sawtooth", mouth: 1900, g: 0.08 })));
    run([86, 90, 93, 98, 93, 90, 86, 90, 93, 98], 0.12, { at: 1.1, g: 0.09 });
  },

  // Candy: each one sounds like what it is
  pink() { note({ f: 300, to: 900, dur: 0.13, type: "sine", g: 0.13 }); note({ f: 380, to: 1200, dur: 0.12, type: "sine", g: 0.12, at: 0.11 }); },
  sugar() { run([74, 77, 81, 86, 89, 93], 0.045, { g: 0.10 }); },
  blue() { for (let i = 0; i < 5; i++) hiss({ f: rand(3000, 7000), dur: 0.035, g: 0.12, at: i * 0.04 }); run([74, 79, 81], 0.06, { at: 0.12, g: 0.09 }); },
  star() { for (let i = 0; i < 9; i++) note({ f: hz(98 - i * 2), dur: 0.16, type: "sine", g: 0.045, at: i * 0.03 }); note({ f: 400, to: 1900, dur: 0.35, type: "sawtooth", mouth: 2600, g: 0.07, at: 0.1 }); },
  gold() { for (let i = 0; i < 7; i++) note({ f: rand(2300, 3900), dur: 0.14, g: 0.05, at: i * 0.055 + rand(0, 0.02) }); SFX.boom(1, null); },
  green() { [0, 0.09, 0.2].forEach(at => hiss({ f: rand(1200, 2400), dur: 0.045, g: 0.24, at })); note({ f: hz(57), to: hz(69), dur: 0.35, type: "sine", g: 0.14, at: 0.2 }); },

  // The run
  streak(m) { run([74, 81, 86], 0.055, { g: 0.08 * m }); },
  waveClear() { run([69, 74, 77, 81], 0.075, { g: 0.11 }); note({ f: hz(50), dur: 0.5, g: 0.16, at: 0.3 }); },
  waveStart() { for (let i = 0; i < 9; i++) hiss({ f: 1900, dur: 0.05, g: 0.03 + i * 0.011, at: i * 0.055 }); note({ f: 110, to: 45, dur: 0.22, type: "sine", g: 0.26, at: 0.52 }); },
  friendJoin() { note({ f: hz(74), via: hz(81), to: hz(77), dur: 0.3, type: "sawtooth", mouth: 1300, wobble: [8, 10], g: 0.13 }); run([77, 81, 86], 0.06, { at: 0.2, g: 0.08 }); },
  gameOver() {
    [69, 65, 62, 57].forEach((m, i) => note({ f: hz(m), to: hz(m - (i === 3 ? 12 : 1)), dur: i === 3 ? 1.1 : 0.3, type: "sawtooth", mouth: 850, wobble: [6, 9], g: 0.17, at: i * 0.27, attack: 0.03 }));
  },
  newBest() { run([74, 78, 81, 86, 90, 93], 0.08, { at: 1.5, g: 0.12 }); },
  uiClick() { note({ f: 620, to: 760, dur: 0.04, g: 0.06 }); },
  uiConfirm() { run([74, 81], 0.06, { g: 0.09 }); },
};

// Sounds that can come in crowds, and the shortest wait between two of them.
const SFX_GAPS = { fire: 0.085, hit: 0.045, boss: 0.06, bugShot: 0.13, rock: 0.05, dizzy: 0.12, nearMiss: 0.06, bossSpit: 0.12, bossDeathPop: 0.04, umbrella: 0.07, chomp: 0.05, poopikaHit: 0.06 };

function playSfx(kind, mult = 1, x = null) {
  if (muted || !SFX[kind]) return;
  ensureAudio();
  if (!audioReady || !audioMaster) return;
  const now = audioNow(), gap = SFX_GAPS[kind];
  if (gap && now - (lastPlayed[kind] ?? -9) < gap) return;
  lastPlayed[kind] = now;
  try { SFX[kind](mult, x); } catch (_) {}
}

function playWeaponUpgrade(level) {     // each step up is a longer, higher run
  if (muted) return;
  ensureAudio();
  if (!audioMaster) return;
  const steps = { 2: [74, 77, 81], 3: [74, 77, 81, 86], 4: [74, 77, 81, 86, 89, 93] };
  try { run(steps[level] || steps[2], 0.055, { g: 0.11 }); } catch (_) {}
}

function playMilestoneFanfare() {       // the only bright, major moment
  if (muted) return;
  ensureAudio();
  if (!audioMaster) return;
  try {
    [[62, 0], [62, 0.14], [62, 0.21], [66, 0.28], [69, 0.42], [74, 0.56]].forEach(([m, at], i) => {
      const dur = i === 5 ? 0.9 : 0.16;
      [0, 4, 7].forEach(up => note({ f: hz(m + up), dur, at, type: "sawtooth", mouth: 1700, g: 0.075 }));
    });
  } catch (_) {}
}
