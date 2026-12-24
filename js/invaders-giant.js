/* Booha Invaders: Giant Booha.

   The big rainbow candy makes Booha enormous for a few seconds. Nothing hurts
   him; he opens his mouth and the bugs and their shots are sucked in. Then he
   sits there, stuffed, and burps: a small BOO.

   The engine calls startGiant, updateGiant, giantPulls, giantPose and reads
   giantOn(). Numbers: GIANT_CONFIG in invaders-data.js. */

const giant = { t: 0, size: 1, eaten: 0 };

function giantOn() { return giant.t > 0; }
function resetGiant() { giant.t = 0; giant.size = 1; giant.eaten = 0; }
function giantEating() { return giant.t > GIANT_CONFIG.fullSec; }

function startGiant() {
  giant.t = GIANT_CONFIG.eatSec + GIANT_CONFIG.fullSec;
  giant.eaten = 0;
  player.hurtT = 0;
  duckMusic(1);
  doShake(12, 0.4);
  candyToast("GIANT BOOHA!", "ジャイアント ブーハー！", "rgba(255,225,110,1)");
}

function updateGiant(dt) {
  const was = giant.t;
  giant.t = Math.max(0, giant.t - dt);
  const want = giant.t > 0.12 ? GIANT_CONFIG.size : 1;
  giant.size += (want - giant.size) * Math.min(1, dt * 9);
  if (!was) return;
  player.hitIFrames = Math.max(player.hitIFrames, giant.t > 0 ? 0.12 : 0.8);
  const mx = player.x + player.w/2, my = player.y - player.h*0.4;
  if (giantEating()) {
    for (const s of bugShots) {
      const dx = mx - s.x, dy = my - s.y, d = Math.hypot(dx, dy) || 1;
      if (d < player.w*1.3) { s.dead = true; addSpark(s.x, s.y, 2, "gold"); continue; }
      s.vx += dx/d * 900*dt; s.vy += dy/d * 900*dt; s.straight = true;
    }
    for (const c of candies) c.x += clamp(mx - c.x, -260*dt, 260*dt);
  } else if (was > GIANT_CONFIG.fullSec) playSfx("gulp");
  if (!giantOn()) burp();
}

// True while this bug is on its way into Booha's mouth.
function giantPulls(b, dt) {
  if (!giantEating() || b.isBoss || b.shieldT > 0) return false;
  if (!b.sucked) {
    if (bugs.filter(o => o.alive && o.sucked).length >= GIANT_CONFIG.atOnce) return false;
    b.sucked = true; b.suckV = 120; b.diving = false; b.diveWind = 0;
  }
  const mx = player.x + player.w/2, my = player.y - player.h*0.4;
  const dx = mx - (b.x + b.w/2), dy = my - (b.y + b.h/2), d = Math.hypot(dx, dy) || 1;
  b.suckV = Math.min(1500, b.suckV + 1700*dt);
  const go = Math.min(d, b.suckV*dt);
  b.x += dx/d*go; b.y += dy/d*go;
  b.shakeT = 0.05; b.shakeMag = 3;
  if (d < player.w*0.9) {
    b.alive = false; WS.killed++; giant.eaten++;
    registerKill(20 + WS.wave*4, mx, my - player.h);
    addSpark(mx, my, 12, "gold");
    playSfx("chomp", 1 + Math.min(giant.eaten, 12)*0.05, mx);
    jobBugBeaten(b);
  }
  return true;
}
function letGo() { for (const b of bugs) if (b.sucked) { b.sucked = false; b.sx = b.x; b.sy = b.y; b.enterT = 0; b.enterDur = 0.6; } }

function burp() {
  letGo();
  playSfx("burp");
  duckMusic(0.7);
  doShake(14, 0.5);
  boo.x = player.x + player.w/2; boo.y = player.y; boo.waveR = player.w; boo.touched.clear();
}

function giantPose() {
  const chew = giantEating() ? 1 + Math.sin(giant.t*24)*0.03 : 1 + Math.sin(giant.t*9)*0.05;
  return { name: giantEating() ? "booScream" : "booStuffed", flip: false, big: giant.size * chew };
}
