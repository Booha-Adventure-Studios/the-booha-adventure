/* Booha Invaders: Poopika, the boss of Mirror Hall.

   Don't stare. While Booha is under her she is being looked at: she swells,
   turns ugly, throws mirror shards, and his own shots hardly touch her. Look
   away and she shrinks back to cute. Booha's reflection doesn't count as
   looking, and its shots hurt her most, so the way to win is to aim with the
   mirror. From half health on she also swaps Booha and his reflection.

   Numbers to tune: POOPIKA_CONFIG in invaders-data.js. The engine calls:
   spawnPoopika, shotPower, and drawPoopikaTalk; invaders-bugs.js passes on
   updatePoopika and drawPoopika. */

function poopikaBaseHeight() { return clamp(H() * 0.25, 96, 205); }

function spawnPoopika() {
  const k = bossIndexForWave(WS.wave), h = poopikaBaseHeight(), w = h * 0.71;
  const hp = POOPIKA_CONFIG.hp + (k - 2) * POOPIKA_CONFIG.hpGainPerBoss;
  const x = W()/2 - w/2, ty = SAFE.top + (IS_COARSE && H() < 520 ? 70 : 96);
  bugs.push({
    x, y: -h - 40, w, h, alive: true, isBoss: true, job: "poopika",
    hp, maxHp: hp, phase: 1, hitsTaken: 0, shotDmg: POOPIKA_CONFIG.damage, spiteCD: 0,
    enterT: 0, enterDur: 2.2, shieldT: 2.2 + DOTTY_SHIELD_POST, hasShotOnce: true,
    sx: x, sy: -h - 40, tx: x, ty, bob: 0, driftSpeed: 0, fireCD: 1.4,
    glow: 0.4, shakeT: 0, shakeMag: 0, moveDir: 1, moveSpeed: 0, atkPattern: 0, tintHue: bgHue, hurtFlash: 0,
    _landingShakeDone: false,
    stare: 0, ugly: false, moveT: 0, sayT: 0, sayIn: 0.4, hintT: POOPIKA_CONFIG.hintSec, swapIn: POOPIKA_CONFIG.swapEvery * 0.5, swapT: 0,
  });
}

function beingStaredAt(b) {
  return Math.abs((player.x + player.w/2) - (b.x + b.w/2)) < b.w*0.5 + player.w*0.25;
}

function updatePoopika(b, dt) {
  const c = POOPIKA_CONFIG;
  b.moveT += dt * (b.ugly ? 0.8 : 1);
  b.hintT = Math.max(0, b.hintT - dt);

  // Looked at: she swells. Left alone: she calms down.
  b.stare = clamp(b.stare + (beingStaredAt(b) ? dt / c.swellSec : -dt / c.calmSec), 0, 1);
  const ugly = b.ugly ? b.stare > 0.25 : b.stare > 0.62;
  if (ugly !== b.ugly) {
    b.ugly = ugly;
    b.glow = 0.5; b.shakeT = 0.3; b.shakeMag = 8;
    addSpark(b.x + b.w/2, b.y + b.h/2, 24, "pink");
    playSfx(ugly ? "poopikaUgly" : "poopikaCute", 1, b.x + b.w/2);
    say(b, ugly ? "ugly" : "cute");
    b.fireCD = Math.max(b.fireCD, 0.8);
  }

  // Swings between the two sides and lingers there, so the mirror can reach her.
  const mid = W()/2 + W() * 0.31 * Math.tanh(2.4 * Math.sin(b.moveT * 0.62)) / Math.tanh(2.4);
  const h = poopikaBaseHeight() * (1 + b.stare * c.swell);
  b.h = h; b.w = h * (b.ugly ? 0.815 : 0.71);
  b.x = clamp(mid - b.w/2, 6, W() - b.w - 6);
  b.y = b.ty + Math.sin(b.bob * 1.7) * 7;

  b.sayT = Math.max(0, b.sayT - dt);
  b.sayIn -= dt;
  if (b.sayIn <= 0) say(b, b.ugly ? "ugly" : "cute");

  b.fireCD -= dt * (b.phase >= 3 ? 1.35 : b.phase === 2 ? 1.15 : 1);
  if (b.fireCD <= 0) {
    b.fireCD = b.ugly ? c.shardEvery : c.kissEvery;
    b.ugly ? throwShards(b) : blowKisses(b);
  }
  updateSwap(b, dt);
}

function blowKisses(b) {                // slow, one toward Booha, one toward the reflection
  const sm = Math.max(0.62, shotScale()), y = b.y + b.h*0.7, x = b.x + b.w/2;
  for (const goal of [player.x + player.w/2, reflectionX() + player.w/2]) {
    const vy = 215 * sm, flight = Math.max(0.4, (player.y - y) / vy);
    bugShots.push({ x, y, vx: clamp((goal - x) / flight, -260*sm, 260*sm), vy, r: 10*sm, t: 0, dead: false, dmg: b.shotDmg, straight: true, color: "255,130,200" });
  }
  playSfx("kiss", 1, x);
}
function throwShards(b) {
  const sm = Math.max(0.62, shotScale()), y = b.y + b.h*0.6, x = b.x + b.w/2, n = b.phase >= 2 ? 7 : 5;
  for (let i = 0; i < n; i++) {
    const a = (i / (n-1) - 0.5) * 1.9, v = 325 * sm;
    bugShots.push({ x, y, vx: Math.sin(a)*v, vy: Math.cos(a)*v, r: 8*sm, t: 0, dead: false, dmg: b.shotDmg, straight: true, color: "190,225,255" });
  }
  playSfx("shards", 1, x);
}

// "Switch!": Booha and his reflection trade places, after a clear warning.
function updateSwap(b, dt) {
  if (b.phase < 2) return;
  if (b.swapT > 0) {
    b.swapT -= dt;
    if (b.swapT <= 0) swapWithReflection();
    return;
  }
  b.swapIn -= dt;
  if (b.swapIn > 0 || !reflectionWhole()) return;
  b.swapIn = POOPIKA_CONFIG.swapEvery;
  b.swapT = POOPIKA_CONFIG.swapWarn;
  say(b, "swap");
  playSfx("swapWarn");
}
function swapWithReflection() {
  for (const x of [player.x, reflectionX()]) addSpark(x + player.w/2, player.y + player.h/2, 18, "friend");
  player.x = clamp(reflectionX(), 0, W() - player.w);
  player.hitIFrames = Math.max(player.hitIFrames, 0.9);
  if (pointerX !== null) dragOffsetX = pointerX - (player.x + player.w/2);   // the finger keeps its grip
  reflection.shineT = 0.6;
  screenFlash.alpha = 0.25; screenFlash.color = "#cfeaff";
  playSfx("swap");
}

// How hard a shot hits this bug.
function shotPower(b, s) {
  if (giantOn() && b.isBoss) return GIANT_CONFIG.bossPower;
  if (b.job !== "poopika") return 1;
  if (s.fromMirror || s.isReturned) return POOPIKA_CONFIG.mirrorPower;
  return b.ugly ? POOPIKA_CONFIG.uglyArmor : 1;
}

// ── Drawing ──────────────────────────────────────────────────
function say(b, mood) {
  const lines = POOPIKA_LINES[mood];
  b.line = lines[Math.floor(Math.random() * lines.length)];
  b.sayT = 2.3;
  b.sayIn = rand(5, 7.5);
}

function drawPoopika(b, x, y) {
  const img = b.ugly ? IMG.poopikaUgly : IMG.poopikaCute;
  if (b.stare > 0.1) drawGlow(x + b.w/2, y + b.h/2, b.h*0.72, b.stare*0.30, b.ugly ? "rgba(255,50,90,0.8)" : "rgba(255,140,200,0.8)");
  if (b.swapT > 0) {
    const flick = 0.35 + 0.35*Math.sin(b.swapT*30);
    drawGlow(player.x + player.w/2, player.y + player.h/2, player.w*0.95, flick, "rgba(190,230,255,0.9)");
    drawGlow(reflectionX() + player.w/2, player.y + player.h/2, player.w*0.95, flick, "rgba(190,230,255,0.9)");
  }
  if (!img) return false;
  const breathe = 1 + Math.sin(b.bob*3) * (b.ugly ? 0.03 : 0.015);
  drawSpriteWide(img, x, y + b.h*(1-breathe), b.w, b.h*breathe);
  if (b.hurtFlash > 0) {
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.4;
    drawSpriteWide(img, x, y, b.w, b.h); ctx.restore();
  }
  return true;
}

function drawPoopikaTalk() {
  const b = bugs.find(o => o.alive && o.job === "poopika");
  if (!b) return;
  if (b.sayT > 0 && b.line) {
    const size = clamp(H()*0.030, 14, 22), a = clamp(b.sayT*3, 0, 1);
    const w = size * Math.max(b.line.en.length*0.62, b.line.jp.length*0.74) + 28, h = size*2.35;
    const right = b.x + b.w/2 < W()/2;
    const x = clamp(right ? b.x + b.w + 6 : b.x - w - 6, 8, W() - w - 8), y = b.y + b.h*0.12;
    ctx.save(); ctx.globalAlpha = a;
    drawAnnounceCard(x, y, w, h, 14, "rgba(255,240,248,0.94)", b.ugly ? "rgba(220,40,80,0.9)" : "rgba(255,130,190,0.9)", 2);
    drawBilingual(b.line.en, b.line.jp, x + w/2, y + size*0.32, size, size*0.72, b.ugly ? "#a01035" : "#b02a72", "#5a2040");
    ctx.restore();
  }
  if (b.hintT > 0 && b.enterT >= b.enterDur) {
    const size = clamp(H()*0.040, 16, 28);
    ctx.save(); ctx.globalAlpha = clamp(b.hintT*2, 0, 1);
    ctx.shadowBlur = 12; ctx.shadowColor = "#000";
    drawBilingual("Don't stare! Aim with your reflection!", "じっと みないで！ かがみの ブーハーで ねらおう！", W()/2, H()*0.56, size, size*0.72, "#cfeaff", "#fff");
    ctx.restore();
  }
}
