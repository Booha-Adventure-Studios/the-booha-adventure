/* Booha Invaders: the BOO.

   Beating bugs and dodging close shots fill Booha's breath. When it is full,
   one tap (or Space) lets it all out: a wave spreads from Booha, bug shots
   turn around and fly back, bombers burst, and every bug is stunned.

   Numbers to tune are in invaders-data.js (BOO_CONFIG). This file shares the
   game's own names (player, bugs, bugShots...), which live in
   invaders-engine.js. The engine calls: resetBoo, chargeBoo, tryBoo,
   updateBoo, drawBooMeter, drawBooWave, and reads boo.poseT. */

const boo = {
  charge: 0,        // 0 to 100
  used: 0,          // shouts this run; the TAP hint stops after a few
  poseT: 0,         // Booha shows his scream while this runs
  waveR: 0,         // how far the wave has spread; 0 = no wave
  x: 0, y: 0,       // where the shout started
  readyT: 0,        // time since the breath became full
  touched: new Set(),
};

function resetBoo() {
  boo.charge = BOO_CONFIG.startCharge;
  boo.used = 0; boo.poseT = 0; boo.waveR = 0; boo.readyT = 0;
  boo.touched.clear();
}

function booReady() { return boo.charge >= 100; }

function chargeBoo(amount) {
  if (booReady()) return;
  boo.charge = Math.min(100, boo.charge + amount);
  if (booReady()) { boo.readyT = 0; playSfx("booReady"); }
}

// Tapping before the breath is full does nothing at all, so mashing never pays.
function tryBoo() {
  if (!started || paused || gameOver || !booReady() || boo.waveR > 0) return false;
  if (player.energy <= 0 || bossCinematic.active) return false;
  if (!bugs.some(b => b.alive) && !bugShots.length && !droppers.length) return false;   // don't waste it
  boo.charge = 0;
  boo.used++;
  boo.poseT = BOO_CONFIG.poseSec;
  boo.x = player.x + player.w/2;
  boo.y = player.y + player.h/2;
  boo.waveR = player.w * 0.5;
  boo.touched.clear();
  player.hitIFrames = Math.max(player.hitIFrames, BOO_CONFIG.safeSec);
  hitStopTimer = Math.max(hitStopTimer, 0.07);
  doShake(SHAKE_CONFIG.boo.mag, SHAKE_CONFIG.boo.dur);
  playBooShout();
  return true;
}

function updateBoo(dt) {
  if (booReady()) boo.readyT += dt;
  boo.poseT = Math.max(0, boo.poseT - dt);
  if (boo.waveR <= 0) return;
  const far = Math.hypot(W(), H());
  boo.waveR += far / BOO_CONFIG.crossSec * dt;
  const reached = (x, y) => Math.hypot(x - boo.x, y - boo.y) <= boo.waveR;

  for (const shot of bugShots) {
    if (shot.dead || !reached(shot.x, shot.y)) continue;
    shot.dead = true;
    sendBack(shot.x, shot.y, shot.r, BOO_CONFIG.returnDamage);
  }
  for (const d of droppers) {
    const x = d.x + d.w/2, y = d.y + d.h/2;
    if (d.dead || !reached(x, y)) continue;
    d.dead = true;
    addBigExplosion(x, y, "gold");
    playSfx("rock");
    sendBack(x, y, 10 * shotScale(), BOO_CONFIG.returnDamage * 2);
  }
  for (const b of bugs) {
    if (!b.alive || boo.touched.has(b) || !reached(b.x + b.w/2, b.y + b.h/2)) continue;
    boo.touched.add(b);
    addSpark(b.x + b.w/2, b.y + b.h/2, 8, "gold");
    b.shakeT = 0.25; b.shakeMag = 7;
    b.stunT = b.isBoss ? BOO_CONFIG.bossStunSec : BOO_CONFIG.stunSec;
    b.diveWind = 0;
    if (b.diving) {               // knocked back up to its place
      b.diving = false;
      b.diveCD = rand(DIVE_CONFIG.waitMin, DIVE_CONFIG.waitMax);
      b.sx = b.x; b.sy = b.y; b.enterT = 0; b.enterDur = 0.6;
    }
  }
  if (boo.waveR > far) boo.waveR = 0;
}

// A bug's own shot, turned around: it flies at the nearest bug.
function sendBack(x, y, r, damage) {
  let target = null, best = Infinity;
  for (const b of bugs) {
    if (!b.alive) continue;
    const d = Math.hypot(b.x + b.w/2 - x, b.y + b.h/2 - y);
    if (d < best) { best = d; target = b; }
  }
  const speed = BOO_CONFIG.returnSpeed * shotScale();
  const dx = target ? target.x + target.w/2 - x : 0;
  const dy = target ? target.y + target.h/2 - y : -1;
  const len = Math.hypot(dx, dy) || 1;
  booShots.push({ x, y, vx: dx/len*speed, vy: Math.min(-120, dy/len*speed), r, isReturned: true, isFriend: true,
    isPink: false, color: "#ffe9a0", damage, pierce: 0, hitBugs: [], isPiercing: false, dead: false });
}

// Close shave: a shot that just missed Booha fills a little breath.
function checkNearMiss(shot) {
  if (shot.near || shot.dead || shot.y < player.y + player.h * 0.4) return;
  shot.near = true;
  if (player.hitIFrames > 0) return;
  const gap = Math.abs(shot.x - (player.x + player.w/2)) - player.w/2 - shot.r;
  if (gap < -player.w * PLAYER_CONFIG.graze || gap > BOO_CONFIG.nearMissGap * Math.max(0.7, shotScale())) return;
  chargeBoo(BOO_CONFIG.perNearMiss);
  addSpark(shot.x, shot.y, 5, "gold");
  playSfx("nearMiss");
}

// ── Drawing ──────────────────────────────────────────────────
// Booha's breath: an arc of warm light under him that closes into a ring.
function drawBooMeter() {
  if (gameOver || boo.poseT > 0) return;
  const cx = player.x + player.w/2, cy = player.y + player.h/2;
  const r = player.w * 0.74, full = booReady();
  const beat = 0.5 + 0.5 * Math.sin(boo.readyT * 7);
  const part = boo.charge / 100;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(3, player.w * 0.06);
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI*2); ctx.stroke();
  if (part > 0.01) {
    ctx.strokeStyle = full ? `rgba(255,240,170,${0.75 + beat*0.25})` : "rgba(255,200,90,0.8)";
    ctx.shadowBlur = full ? 14 + beat*14 : 6;
    ctx.shadowColor = "rgba(255,200,80,0.95)";
    const half = Math.PI * part;                        // grows from the bottom up both sides
    ctx.beginPath(); ctx.arc(cx, cy, r + (full ? beat*3 : 0), Math.PI/2 - half, Math.PI/2 + half); ctx.stroke();
  }
  if (full && boo.used < BOO_CONFIG.hintShouts) {
    ctx.globalAlpha = 0.75 + beat*0.25;
    const size = clamp(W()*0.024, 15, 24);
    drawBilingual(IS_COARSE ? "TAP!" : "SPACE!", IS_COARSE ? "タップで ばあっ！" : "スペースキーで ばあっ！",
      clamp(cx, 90, W()-90), player.y - size*2.9, size, size*0.62, "#ffe9a0", "#fff");
  }
  ctx.restore();
}

// The shout itself: a soft swell of warm mist, thick at its edge.
function drawBooWave() {
  if (boo.waveR > 0) {
    const far = Math.hypot(W(), H());
    const fade = clamp(1 - boo.waveR / far, 0, 1);
    const inner = Math.max(0, boo.waveR - U() * 0.26);
    const mist = ctx.createRadialGradient(boo.x, boo.y, inner, boo.x, boo.y, boo.waveR);
    mist.addColorStop(0, "rgba(255,214,120,0)");
    mist.addColorStop(0.7, `rgba(255,222,140,${(0.16 + fade*0.16).toFixed(3)})`);
    mist.addColorStop(0.93, `rgba(255,246,214,${(0.25 + fade*0.35).toFixed(3)})`);
    mist.addColorStop(1, "rgba(255,246,214,0)");
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = mist;
    ctx.beginPath(); ctx.arc(boo.x, boo.y, boo.waveR, 0, Math.PI*2); ctx.fill();
    ctx.restore();
  }
  if (boo.poseT > 0) {
    const t = 1 - boo.poseT / BOO_CONFIG.poseSec;
    const size = clamp(Math.min(W()*0.07, H()*0.13), 38, 84) * (0.7 + 0.3 * easeOutBack(clamp(t*4, 0, 1)));
    ctx.save();
    ctx.globalAlpha = clamp((1 - t) * 3, 0, 1);
    ctx.shadowBlur = 30; ctx.shadowColor = "rgba(255,170,40,0.95)";
    drawBilingual("BOO!", "ばあっ！", clamp(boo.x, size*1.5, W()-size*1.5), player.y - player.h*0.55 - size*1.9, size, size*0.42, "#fff3c4", "#fff");
    ctx.restore();
  }
}

// ── Sound ────────────────────────────────────────────────────
// "Boo-OOO": a wobbling ghost voice through a mouth that opens, plus a gust.
function playBooShout() {
  if (muted) return;
  ensureAudio();
  if (!audioReady || !audioCtx || !audioMaster) return;
  try {
    const now = audioNow(), end = now + 0.95;
    const mouth = audioCtx.createBiquadFilter();
    mouth.type = "lowpass"; mouth.Q.value = 7;
    mouth.frequency.setValueAtTime(260, now);
    mouth.frequency.exponentialRampToValueAtTime(1500, now + 0.16);
    mouth.frequency.exponentialRampToValueAtTime(420, end);
    const out = audioCtx.createGain();
    out.gain.setValueAtTime(0.0001, now);
    out.gain.exponentialRampToValueAtTime(0.42, now + 0.05);
    out.gain.setValueAtTime(0.42, now + 0.35);
    out.gain.exponentialRampToValueAtTime(0.0001, end);
    mouth.connect(out); out.connect(audioMaster);
    const wobble = audioCtx.createOscillator(), depth = audioCtx.createGain();
    wobble.frequency.value = 8.5; depth.gain.value = 16;
    wobble.connect(depth);
    for (const [ratio, type] of [[1, "sawtooth"], [1.01, "sawtooth"], [0.5, "square"]]) {
      const voice = audioCtx.createOscillator();
      voice.type = type;
      voice.frequency.setValueAtTime(170 * ratio, now);
      voice.frequency.exponentialRampToValueAtTime(430 * ratio, now + 0.17);
      voice.frequency.exponentialRampToValueAtTime(150 * ratio, end);
      depth.connect(voice.frequency);
      voice.connect(mouth);
      voice.start(now); voice.stop(end);
    }
    wobble.start(now); wobble.stop(end);

    const gust = audioCtx.createBufferSource();
    const noise = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * 0.8), audioCtx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    gust.buffer = noise;
    const air = audioCtx.createBiquadFilter(), airGain = audioCtx.createGain();
    air.type = "bandpass"; air.Q.value = 0.8;
    air.frequency.setValueAtTime(400, now);
    air.frequency.exponentialRampToValueAtTime(2600, now + 0.5);
    airGain.gain.setValueAtTime(0.0001, now);
    airGain.gain.exponentialRampToValueAtTime(0.22, now + 0.08);
    airGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);
    gust.connect(air); air.connect(airGain); airGain.connect(audioMaster);
    gust.start(now);
  } catch (_) {}
}
