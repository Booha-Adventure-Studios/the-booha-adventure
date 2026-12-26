/* Booha Invaders: the band. It plays whatever the moment needs, made in code.

   The songs are in invaders-songs.js, one for each room and boss. This file
   picks the song, keeps the time and reacts to the game:
   - waves speed up as the bugs fall; bosses speed up as they weaken;
   - a streak brings in more players (weaponLevel, 1 to 4);
   - with little energy left it goes dull and a heartbeat joins in;
   - it steps back while Booha shouts, and stops for pause and mute.

   The engine calls tickMarch() every frame; it books notes a moment ahead, so
   a short stutter on screen is not heard. */

const march = { song: null, step: 0, nextAt: null, tempo: 0, gain: null, dull: false, playing: false, duckedUntil: 0 };

function currentSong() {
  if (ending.on) return ending.t > 2.6 ? "party" : null;      // after the win fanfare
  if (bossCinematic.active || WS.phase === "boss_cinematic" || WS.bossDown) return null;
  if (bossAlive || WS.phase === "boss") return SONG_FOR_BOSS[room.now?.boss] || "bigDotty";
  return SONG_FOR_ROOM[room.now?.id] || "forest";
}

function waveProgress() {                // 0 at the first bug, 1 at the last
  const part = WS.targetCount > 0 ? clamp(WS.killed / WS.targetCount, 0, 1) : 0;
  return WS.phase === "run" ? clamp((Math.min(WS.groupIdx, 3) + part) / 4, 0, 1) : 0;
}
function marchTempo() {                  // beats per minute
  const song = SONGS[currentSong()] || SONGS.forest;
  if (song.steady) return song.tempo;
  const boss = song.boss && bugs.find(b => b.alive && b.isBoss);
  if (song.boss) return song.tempo * (1 + (boss ? 1 - boss.hp / boss.maxHp : 0) * SOUND_CONFIG.bossTempoRise);
  const base = song.tempo + Math.min((WS.wave - 1) % 20, 15) * SOUND_CONFIG.tempoPerWave * (song.calm ? 0.5 : 1);
  const lastOne = WS.phase === "run" && WS.targetCount > 2 && WS.targetCount - WS.killed === 1 ? 1.12 : 1;
  return base * (1 + waveProgress() * SOUND_CONFIG.tempoRise * (song.calm ? 0.6 : 1)) * lastOne;
}
function marchAllowed() {
  return started && !paused && !muted && !gameOver && !ending.playing && invadersCanPlayHere() && !accessExpired && !!currentSong();
}

function buildMarch() {
  march.gain = audioCtx.createGain();
  march.gain.gain.value = SOUND_CONFIG.music;
  march.gain.connect(audioMusic);
}
function forgetMarch() { march.gain = null; march.nextAt = null; march.playing = false; }

function tickMarch() {
  checkAudio(performance.now() / 1000);
  if (!audioCtx || !audioOut || audioCtx.state !== "running") { march.nextAt = null; return; }
  if (!march.gain) buildMarch();
  const now = audioNow(), allowed = marchAllowed();
  if (allowed !== march.playing) {       // long notes must not ring on into a pause
    march.playing = allowed;
    march.gain.gain.cancelScheduledValues(now);
    march.gain.gain.setTargetAtTime(allowed ? SOUND_CONFIG.music : 0.0001, now, allowed ? 0.02 : 0.05);
  }
  if (!allowed) { march.nextAt = null; march.tempo = 0; return; }

  march.dull = player.energy <= SOUND_CONFIG.dangerEnergy && !ending.on;

  const name = currentSong(), song = SONGS[name], length = song.steps * song.chords.length;
  if (name !== march.song) { march.song = name; march.step = 0; march.nextAt = null; march.tempo = 0; }
  if (march.nextAt == null || march.nextAt < now - 2) {     // (re)start on a bar line
    march.nextAt = now + 0.06;
    march.step = Math.ceil(march.step / song.steps) * song.steps % length;
  }
  const want = marchTempo();
  march.tempo = march.tempo ? march.tempo + (want - march.tempo) * 0.03 : want;
  while (march.nextAt < now + SOUND_CONFIG.bookAhead) {
    const len = 30 / march.tempo;                            // half a beat
    if (march.nextAt >= now) playMarchStep(march.step, march.nextAt, len, name);   // late after a freeze: skip it, keep the beat
    march.nextAt += len;
    march.step = (march.step + 1) % length;
  }
}

function playMarchStep(step, when, len, name = currentSong() || "forest") {
  const song = SONGS[name], out = march.gain, dull = march.dull;
  const s = step % song.steps, bar = Math.floor(step / song.steps);
  // Nearly out of energy: every note sounds as if through a wall.
  const wall = o => dull ? { ...o, mouth: Math.min(o.mouth || 650, 650), q: 0.7 } : o;
  const say = o => note({ when, out, ...wall(o) });
  const tap = o => hiss({ when, out, ...o, ...(dull ? { f: Math.min(o.f, 700), to: Math.min(o.to || o.f, 500), g: o.g * 0.5 } : {}) });
  const ring = (midi, o) => bell(midi, { when, out, ...wall(o) });
  try {
    song.play({ step, s, bar, len, band: weaponLevel(), chord: song.chords[bar], tune: song.tune[step] || 0, say, tap, ring });
    if (march.dull && (s === 0 || s === 1)) say({ f: 170, to: 55, dur: 0.17, type: "triangle", g: s ? 0.5 : 0.75 });
  } catch (_) {}
}

// Step back for a moment, never away: the tune must stay audible.
function duckMusic(seconds) {
  if (!audioCtx || !march.gain || !march.playing) return;
  const now = audioNow();
  march.gain.gain.cancelScheduledValues(now);
  march.gain.gain.setTargetAtTime(SOUND_CONFIG.music * SOUND_CONFIG.duckTo, now, 0.03);
  march.gain.gain.setTargetAtTime(SOUND_CONFIG.music, now + seconds, 0.15);
}
