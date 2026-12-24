/* Booha Invaders: bugs with a job.

   Umbrella   blocks shots from below; she has to fold it to spit. Piercing
              shots go through, and a BOO blows it away for good.
   Thief      never shoots. She snatches falling candy and runs off with it;
              beat her in time and she drops better candy.
   Conductor  the other bugs hold their fire and shoot together on her beat.
              Beat her and they all stand there confused.

   Poopika, the Mirror Hall boss, has her own file. Numbers to tune are in
   invaders-data.js (BUG_JOBS). The engine calls: giveBugJob, updateJob,
   drawJob, blocksShot, jobBugBeaten, conductorOnStage, booTouches. */

const JOB_ART = { umbrella: "bugUmbrella", thief: "bugThief", conductor: "bugConductor" };
const conductor = { beat: -1, own: 0 };

function countJob(job) { return bugs.filter(b => b.alive && b.job === job).length; }
function conductorOnStage() { return bugs.some(b => b.alive && b.job === "conductor" && b.enterT >= b.enterDur); }

function pickBugJob() {
  const wave = WS.wave, inGroup = WS.spawned;
  for (const [job, j] of Object.entries(BUG_JOBS)) {
    if (wave < j.from || WS.targetCount < j.minGroup || countJob(job) >= j.max) continue;
    const debut = wave === j.from && WS.groupIdx === 1 && inGroup === 1;   // everyone meets her once
    if (debut || Math.random() < j.chance) return job;
  }
  return null;
}

// Called for each new bug: a way in, and sometimes a job.
function giveBugJob(b, wanted) {
  if (inMirrorHall()) {                 // out of the nearest mirror, growing
    const left = b.tx + b.w/2 < W()/2;
    b.fromMirror = true;
    b.sx = W() * (left ? 0.13 : 0.87) - b.w/2;
    b.sy = H() * 0.40;
    b.x = b.sx; b.y = b.sy;
  }
  const job = wanted || pickBugJob();
  if (!job) return;
  const j = BUG_JOBS[job], mid = b.x + b.w/2, w = b.w * j.size;
  b.job = job;
  b.w = w; b.h = w * spriteRatio(IMG[JOB_ART[job]], j.ratio);
  b.x = b.sx = mid - w/2;
  b.tx = clamp(b.tx, 8, W() - w - 8);
  b.hp = b.maxHp = b.hp + j.extraHp;
  b.jobT = 0;
  if (job === "umbrella") b.umbrella = true;
  if (job === "thief") { b.loot = 1; b.runDir = Math.random() < 0.5 ? -1 : 1; }
}

function sway(b, dt) {
  const drift = waveDriftSpeed(WS.wave) * 0.7;
  b.x = clamp(b.tx + Math.sin(b.bob*0.9) * drift, 4, W() - b.w - 4);
  b.y = b.ty + Math.cos(b.bob*1.1) * drift * 0.3;
}

// True when the job has moved the bug and decided about shooting.
function updateJob(b, dt) {
  if (b.job === "poopika") { updatePoopika(b, dt); return true; }
  if (b.job === "king") { updateKing(b, dt); return true; }
  if (!b.job) return false;
  b.jobT += dt;
  if (b.job === "umbrella") updateUmbrella(b, dt);
  else if (b.job === "thief") updateThief(b, dt);
  else updateConductor(b, dt);
  return true;
}

function updateUmbrella(b, dt) {
  sway(b, dt);
  const j = BUG_JOBS.umbrella, t = b.jobT % (j.openSec + j.foldedSec);
  const folded = b.lostUmbrella || t > j.openSec;
  b.umbrella = !folded;
  if (!folded) { b.spat = false; return; }
  if (b.lostUmbrella ? t > 1 && !b.spat : t > j.openSec + 0.45 && !b.spat) {
    b.spat = true;
    if (!conductorOnStage()) fireBugShot(b);
  }
  if (b.lostUmbrella && t < 1) b.spat = false;
}
function blocksShot(b, s) {
  if (b.job !== "umbrella" || !b.umbrella || b.stunT > 0 || s.isPiercing || s.vy >= 0) return false;
  addSpark(s.x, b.y + b.h*0.8, 5, "friend");
  b.shakeT = 0.06; b.shakeMag = 2;
  playSfx("umbrella", 1, s.x);
  return true;
}

function updateThief(b, dt) {
  const j = BUG_JOBS.thief, sm = Math.max(0.6, shotScale());
  if (b.jobT > j.staySec) {             // got away
    b.y -= j.fleeSpeed * sm * dt;
    if (!b.laughed) { b.laughed = true; playSfx("thiefLaugh", 1, b.x + b.w/2); }
    if (b.y < -b.h - 10) { b.alive = false; WS.killed++; }
    return;
  }
  const prize = candies.find(c => !c.dead && c.y > 0 && c.y < player.y - 60);
  if (prize) {
    const dx = prize.x - (b.x + b.w/2), dy = prize.y - (b.y + b.h/2), d = Math.hypot(dx, dy) || 1;
    const go = Math.min(d, j.chaseSpeed * sm * dt);
    b.x += dx/d*go; b.y += dy/d*go;
    if (d < b.w * 0.55) {
      prize.dead = true; b.loot++;
      addSpark(prize.x, prize.y, 10, "pink");
      playSfx("thiefGrab", 1, b.x + b.w/2);
    }
  } else {
    b.x += b.runDir * j.runSpeed * sm * dt;
    if (b.x < 10) b.runDir = 1;
    if (b.x > W() - b.w - 10) b.runDir = -1;
    b.y += (b.ty + Math.sin(b.jobT*5) * 14 - b.y) * Math.min(1, dt*4);
  }
  b.x = clamp(b.x, 4, W() - b.w - 4);
}

// Beats come from the march when it is playing, so the volley lands on it.
function updateConductor(b, dt) {
  sway(b, dt);
  b.tapT = Math.max(0, (b.tapT || 0) - dt);
  let beat;
  if (march.nextAt != null) beat = Math.floor(march.step / 2);
  else { conductor.own += dt * marchTempo() / 60; beat = Math.floor(conductor.own); }
  if (beat === conductor.beat) return;
  conductor.beat = beat;
  const count = beat % BUG_JOBS.conductor.beats;
  if (count >= BUG_JOBS.conductor.beats - 3) { b.tapT = 0.16; playSfx("baton", 1, b.x + b.w); }   // three taps...
  else if (count === 0) {                                                                       // ...and all together
    b.tapT = 0.35;
    const players = bugs.filter(o => o.alive && !o.isBoss && !o.job && !o.diving && !(o.stunT > 0) && o.enterT >= o.enterDur && o.shieldT <= 0);
    players.sort(() => Math.random() - 0.5).slice(0, BUG_JOBS.conductor.volley).forEach(fireBugShot);
  }
}

function jobBugBeaten(b) {
  const x = b.x + b.w/2, y = b.y + b.h/2;
  if (b.job === "thief") {
    const better = BUG_JOBS.thief.drops;
    for (let i = 0; i < Math.min(3, b.loot); i++) dropCandy(x + (i - (b.loot-1)/2) * 46, y, better[Math.floor(Math.random()*better.length)]);
    candyToast("GOT IT BACK!", "とりかえした！", "rgba(255,190,225,1)");
  } else if (b.job === "conductor") {
    for (const o of bugs) if (o.alive && !o.isBoss) o.stunT = Math.max(o.stunT || 0, BUG_JOBS.conductor.confusedSec);
    playSfx("bandStops", 1, x);
  } else if (b.job === "king") kingBeaten();
}

function booTouches(b) {
  if (b.job === "umbrella" && !b.lostUmbrella) {
    b.lostUmbrella = true; b.umbrella = false; b.jobT = 0;
    addSpark(b.x + b.w/2, b.y + b.h, 14, "boss");
  }
  if (b.job === "poopika") b.stare = Math.max(0, b.stare - POOPIKA_CONFIG.booCalms);
}

// One giant candy in the third wave of every room, and now and then a lucky one.
function giantCandyDue() {
  if (giantOn() || candies.some(c => c.type === "giant")) return false;
  const third = (WS.wave - 1) % BOSS_CONFIG.every === 2;
  if (third && WS.groupIdx === 2 && WS.giantWave !== WS.wave) { WS.giantWave = WS.wave; return true; }
  return Math.random() < GIANT_CONFIG.luck;
}

// True when the picture has been drawn here.
function drawJob(b, x, y) {
  if (!b.job) return false;
  if (b.job === "poopika") return drawPoopika(b, x, y);
  if (b.job === "king") return drawKing(b, x, y);
  const img = IMG[JOB_ART[b.job]];
  if (!img || (b.job === "umbrella" && !b.umbrella)) {
    const small = b.w * 0.72, pic = dottyArt(b.stunT > 0 || b.hurtFlash > 0 ? "hit" : "normal");
    if (!pic) return false;
    drawSpriteWide(pic, x + (b.w - small)/2, y, small, small * spriteRatio(pic, 0.88));
    return true;
  }
  ctx.save();
  if (b.stunT > 0) { ctx.translate(x + b.w/2, y + b.h/2); ctx.rotate(Math.sin(b.stunT*14)*0.18); ctx.translate(-x - b.w/2, -y - b.h/2); }
  if (b.job === "thief" && b.runDir < 0) drawSprite(img, x, y, b.w, b.h, true);
  else drawSpriteWide(img, x, y, b.w, b.h);
  if (b.hurtFlash > 0) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.45; drawSpriteWide(img, x, y, b.w, b.h); }
  ctx.restore();
  if (b.job === "conductor" && b.tapT > 0) drawGlow(x + b.w*0.96, y + b.h*0.10, b.w*0.34, 0.55, "rgba(255,225,120,0.95)");
  return true;
}
