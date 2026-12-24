/* Booha Invaders: Lights Out.

   The room is black. Booha carries a little light; his shots, the bugs' shots
   and candy glow, a bug that is hit lights up, and a BOO lights everything
   for a moment. Otherwise only their eyes show, and you can hear where they
   are. The boss here blows Booha's light down.

   invaders-rooms.js calls updateDark; the engine calls drawDarkness; anything
   may call lightUp(x, y). Numbers: DARK_CONFIG in invaders-data.js. */

const dark = { sheet: null, stamp: null, lamp: 1, blownT: 0, blowIn: 5, brightT: 0, chirpIn: 1, sparks: [] };

function lightsOut() { return !!room.now && room.now.dark === true; }

function lightUp(x, y, seconds = 0.5) {
  if (lightsOut() && dark.sparks.length < 24) dark.sparks.push({ x, y, t: seconds, full: seconds });
}

function updateDark(dt) {
  const c = DARK_CONFIG;
  dark.sparks = dark.sparks.filter(s => (s.t -= dt) > 0);
  dark.brightT = Math.max(0, dark.brightT - dt);
  if (boo.poseT > 0) dark.brightT = c.booLightSec;
  dark.blownT = Math.max(0, dark.blownT - dt);
  dark.lamp += ((dark.blownT > 0 ? c.blownLamp : 1) - dark.lamp) * Math.min(1, dt * 5);

  dark.chirpIn -= dt;
  if (dark.chirpIn <= 0) {              // where are they?
    dark.chirpIn = rand(0.7, 1.5);
    const hidden = bugs.filter(b => b.alive && !b.isBoss);
    if (hidden.length) { const b = hidden[Math.floor(Math.random()*hidden.length)]; playSfx("chirp", 1, b.x + b.w/2); }
  }
  if (bossAlive) {
    dark.blowIn -= dt;
    if (dark.blowIn <= 0) { dark.blowIn = c.blowEvery; dark.blownT = c.blownSec; playSfx("lampOut"); }
  } else dark.blowIn = 4;
}

function drawDarkness() {
  if (!lightsOut()) return;
  const k = 0.25, w = Math.ceil(W()*k), h = Math.ceil(H()*k), u = U();
  if (!dark.sheet) dark.sheet = document.createElement("canvas");
  if (dark.sheet.width !== w || dark.sheet.height !== h) { dark.sheet.width = w; dark.sheet.height = h; }
  if (!dark.stamp) {
    dark.stamp = document.createElement("canvas"); dark.stamp.width = dark.stamp.height = 128;
    const s = dark.stamp.getContext("2d"), fade = s.createRadialGradient(64,64,0,64,64,64);
    fade.addColorStop(0, "rgba(0,0,0,1)"); fade.addColorStop(0.45, "rgba(0,0,0,0.75)"); fade.addColorStop(1, "rgba(0,0,0,0)");
    s.fillStyle = fade; s.fillRect(0,0,128,128);
  }
  const g = dark.sheet.getContext("2d");
  const bright = clamp(dark.brightT / 0.8, 0, 1);
  g.globalCompositeOperation = "copy";
  g.fillStyle = `rgba(3,5,14,${(DARK_CONFIG.depth * room.fade * (1 - bright*0.85)).toFixed(3)})`;
  g.fillRect(0,0,w,h);
  g.globalCompositeOperation = "destination-out";
  const light = (x, y, r, a = 1) => { g.globalAlpha = clamp(a,0,1); g.drawImage(dark.stamp, (x-r)*k, (y-r)*k, r*2*k, r*2*k); };

  light(player.x + player.w/2, player.y + player.h*0.3, u * 0.40 * dark.lamp * (1 + Math.sin(stageTime*7)*0.015));
  for (const f of activeFriends) light(f.x + f.w/2, f.y + f.h/2, u*0.10, 0.8);
  for (const s of booShots) light(s.x, s.y, u*0.105, 0.75);
  for (const s of bugShots) light(s.x, s.y, u*0.075, 0.9);
  for (const c of candies)  light(c.x, c.y, u*0.12);
  for (const d of droppers) light(d.x + d.w/2, d.y + d.h/2, u*0.11);
  for (const s of dark.sparks) light(s.x, s.y, u*0.20, s.t / s.full);
  for (const b of bugs) if (b.alive && (b.isBoss || b.hurtFlash > 0 || b.stunT > 0 || b.diving)) light(b.x + b.w/2, b.y + b.h/2, b.w * (b.isBoss ? 0.85 : 1.1), b.isBoss ? 0.6 : 0.9);
  g.globalAlpha = 1;
  ctx.drawImage(dark.sheet, 0, 0, W(), H());

  // Eyes in the dark, blinking.
  const eyeLine = { umbrella: 0.40, thief: 0.53, conductor: 0.72 };
  for (const b of bugs) {
    if (!b.alive || b.isBoss || b.enterT < b.enterDur) continue;
    const line = (b.umbrella || b.job !== "umbrella") && eyeLine[b.job] || (b.job === "umbrella" ? 0.45 : 0.76);
    if (Math.sin(b.bob*1.7 + (b.panicSeed||0)) > 0.93) continue;
    for (const side of [0.36, 0.64]) drawGlow(b.x + b.w*side, b.y + b.h*line, b.w*0.13, 0.55*(1-bright), "rgba(255,225,70,0.95)");
  }
}
