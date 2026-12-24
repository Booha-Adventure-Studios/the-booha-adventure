/* Booha Invaders: King Dotty, the last boss. He is sitting on all the candy.

   He throws it in fans and spirals, calls Umbrellas and Thieves to help, and
   the room flips around him faster than before. When he falls, his helpers
   give up. Numbers: KING_CONFIG in invaders-data.js.

   The engine calls spawnKing; invaders-bugs.js passes on updateKing,
   drawKing and kingBeaten. */

const KING_CANDY = ["255,120,190", "120,200,255", "255,214,90", "150,255,170", "205,150,255"];

function spawnKing() {
  spawnBossDotty();
  const b = bugs[bugs.length - 1], k = bossIndexForWave(WS.wave);
  b.job = "king";
  b.hp = b.maxHp = KING_CONFIG.hp + Math.max(0, k - 4) * KING_CONFIG.hpGainPerBoss;
  b.hasShotOnce = true;
  b.w = clamp(Math.min(W()*0.18, H()*0.30), 112, 235); b.h = b.w * spriteRatio(IMG.king || dottyArt("boss"), 1);
  b.tx = b.sx = b.x = W()/2 - b.w/2;
  b.sy = b.y = -b.h - 40;
  b.fireCD = 1.2; b.callIn = 4; b.spin = 0; b.round = 0; b.moveT = 0;
}

function throwCandy(b, angle, speed) {  // angle 0 is straight toward Booha's side
  const sm = Math.max(0.62, shotScale());
  bugShots.push({ x: b.x + b.w/2, y: b.y + b.h*0.7, vx: Math.sin(angle)*speed*sm, vy: Math.cos(angle)*speed*sm,
    r: 9*sm, t: 0, dead: false, dmg: KING_CONFIG.damage, straight: true, color: KING_CANDY[Math.floor(Math.random()*KING_CANDY.length)] });
}

function updateKing(b, dt) {
  const c = KING_CONFIG;
  b.moveT += dt * (1 + (b.phase - 1) * 0.35);
  b.x = clamp(W()/2 - b.w/2 + Math.sin(b.moveT*0.8) * W()*0.30, 8, W() - b.w - 8);
  b.y = b.ty + Math.sin(b.moveT*2.1) * 14;

  b.callIn -= dt;
  if (b.callIn <= 0) {
    b.callIn = c.callEvery;
    const helpers = bugs.filter(o => o.alive && !o.isBoss).length;
    if (helpers < c.maxHelpers) {
      WS.targetCount = 4;
      spawnBug(Math.random() < 0.5 ? "umbrella" : "thief");
      playSfx("kingCall", 1, b.x + b.w/2);
    }
  }

  b.fireCD -= dt;
  if (b.fireCD > 0) return;
  if (b.spin > 0) {                     // a spiral, a few pieces at a time
    b.spin--;
    b.fireCD = 0.13;
    const a = Math.sin(b.spin*0.42) * 1.15;
    throwCandy(b, a, 270); throwCandy(b, -a, 270);
    if (b.spin % 3 === 0) playSfx("kiss", 1, b.x + b.w/2);
    if (!b.spin) b.fireCD = c.fireEvery;
    return;
  }
  b.round++;
  if (b.phase >= 2 && b.round % 3 === 0) { b.spin = b.phase >= 3 ? 16 : 11; b.fireCD = 0.3; return; }
  const n = b.phase >= 3 ? 9 : b.phase === 2 ? 7 : 5;
  const aim = Math.atan2(player.x + player.w/2 - (b.x + b.w/2), player.y - b.y);
  for (let i = 0; i < n; i++) throwCandy(b, clamp(aim, -0.7, 0.7) + (i/(n-1) - 0.5) * 1.5, 300);
  playSfx("bossSpit", 1, b.x + b.w/2);
  b.fireCD = c.fireEvery / (1 + (b.phase - 1) * 0.2);
}

function kingBeaten() {                 // the helpers drop everything and give up
  for (const o of bugs) {
    if (!o.alive || o.isBoss) continue;
    o.alive = false;
    addSpark(o.x + o.w/2, o.y + o.h/2, 14, "gold");
  }
  bugShots.length = 0; droppers.length = 0;
}

function drawKing(b, x, y) {
  const img = IMG.king || dottyArt("boss");
  drawGlow(x + b.w/2, y + b.h/2, b.w*0.85, 0.22 + 0.06*Math.sin(b.bob*3), "rgba(255,205,70,0.9)");
  if (!img) return false;
  drawSpriteWide(img, x, y, b.w, b.h);
  if (b.hurtFlash > 0) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.4; drawSpriteWide(img, x, y, b.w, b.h); ctx.restore(); }
  return true;
}
