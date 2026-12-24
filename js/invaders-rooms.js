/* Booha Invaders: the rooms.

   Every five waves the game moves to another room (ROOMS in invaders-data.js).
   A room can change the picture, the music and one rule.

   Mirror Hall's rule: Booha has a reflection. It glides the opposite way,
   fires whatever Booha fires, and catches candy. A shot breaks it for a few
   seconds, but never hurts Booha. Bugs climb out of the mirrors.

   The engine calls: enterRoom, updateRoom, drawRoomPicture, drawReflection,
   drawRoomTitle, reflectShots, reflectionTakesHit, reflectionCatches. */

const room = { now: null, before: null, fade: 1, titleT: 0 };
const reflection = { brokenT: 0, shineT: 0 };

function roomForWave(wave) {
  const id = ROOM_ORDER[Math.floor((wave - 1) / BOSS_CONFIG.every) % ROOM_ORDER.length];
  return ROOMS[id];
}
function inMirrorHall() { return !!room.now && room.now.reflection === true; }

function enterRoom(wave) {
  const next = roomForWave(wave);
  if (next === room.now) return;
  room.before = room.now;
  room.now = next;
  room.fade = room.before ? 0 : 1;
  reflection.brokenT = 0;
  dark.lamp = 1; dark.blownT = 0; dark.sparks.length = 0;
  resetFlip();
  steerAnywhere(next.flips === true);
  room.titleT = next.title ? ROOM_TITLE_SEC : 0;
  if (next.title) playSfx("roomEnter");
}
function leaveRooms() { room.now = null; room.before = null; room.fade = 1; room.titleT = 0; }

function updateRoom(dt) {
  room.fade = Math.min(1, room.fade + dt / 1.3);
  room.titleT = Math.max(0, room.titleT - dt);
  reflection.shineT = Math.max(0, reflection.shineT - dt);
  if (lightsOut()) updateDark(dt);
  updateFlip(dt);
  if (reflection.brokenT > 0) {
    reflection.brokenT -= dt;
    if (reflection.brokenT <= 0) { reflection.shineT = 0.6; playSfx("mirrorBack"); }
  }
}

// Upside down, a thumb on the lower screen would cover the bugs, so the whole
// screen steers there.
function steerAnywhere(on) {
  const zone = document.getElementById("mobileHoldControls");
  if (zone) zone.style.height = on ? "100%" : "";
}

// ── A Dotty for each room ────────────────────────────────────
// Pictures come from ASSET_PATHS.dotty[room]; a room without them gets the
// normal Dotty in its own colors (ROOMS[room].hueShift).
function dottyArt(pose) {
  const plain = { normal: IMG.bugNormal, dive: IMG.bugDive, hit: IMG.bugHurt, boss: IMG.bugBoss }[pose];
  return (IMG.dotty && room.now && IMG.dotty[room.now.id] && IMG.dotty[room.now.id][pose]) || plain;
}
function dressDotties(load) {
  IMG.dotty = {};
  ROOM_ORDER.forEach((id, i) => setTimeout(() => {
    const looks = IMG.dotty[id] = {}, own = ASSET_PATHS.dotty[id] || {}, turn = ROOMS[id].hueShift;
    for (const [pose, plain] of [["normal", IMG.bugNormal], ["dive", IMG.bugDive], ["hit", IMG.bugHurt], ["boss", IMG.bugBoss]]) {
      if (own[pose]) load(own[pose]).then(img => { looks[pose] = img; }).catch(() => {});
      else if (turn && plain) looks[pose] = InvadersArt.shift(plain, turn, 1.1);
    }
  }, 60 * i));
}

// ── The reflection ───────────────────────────────────────────
function reflectionX() { return W() - player.x - player.w; }
function reflectionWhole() { return inMirrorHall() && reflection.brokenT <= 0; }

// Copies the shots Booha has just fired, from "first" on, to the other side.
function reflectShots(first) {
  if (!reflectionWhole()) return;
  for (let i = first, end = booShots.length; i < end; i++) {
    const s = booShots[i];
    booShots.push({ ...s, x: W() - s.x, vx: -s.vx, color: "#cfeaff", hitBugs: [], fromMirror: true });
  }
}
function reflectionTakesHit(shot) {
  if (!reflectionWhole() || boo.poseT > 0) return false;
  const x = reflectionX(), edge = PLAYER_CONFIG.graze;
  if (!aabb(shot.x-shot.r, shot.y-shot.r, shot.r*2, shot.r*2, x+player.w*edge, player.y+player.h*edge, player.w*(1-2*edge), player.h*(1-2*edge))) return false;
  reflection.brokenT = room.now.mendSec;
  for (let i = 0; i < 3; i++) addSpark(x + player.w*rand(0.2,0.8), player.y + player.h*rand(0.1,0.9), 9, "friend");
  playSfx("glass", 1, x + player.w/2);
  return true;
}
function reflectionCatches(x, y, size) {
  return reflectionWhole() && aabb(x-size/2, y-size/2, size, size, reflectionX(), player.y, player.w, player.h);
}

// ── Drawing ──────────────────────────────────────────────────
function roomPicture(r) { return (r && IMG.rooms && IMG.rooms[r.id]) || IMG.bg; }
function drawRoomPicture() {
  const next = roomPicture(room.now);
  if (!next) return false;
  if (room.fade < 1) drawCover(roomPicture(room.before));
  ctx.save();
  ctx.globalAlpha = room.fade;
  drawCover(next);
  ctx.restore();
  return true;
}

function drawReflection() {
  if (!inMirrorHall()) return;
  const x = reflectionX(), cx = x + player.w/2;
  if (reflection.brokenT > 0) {        // a faint shimmer where it will come back
    const back = 1 - reflection.brokenT / room.now.mendSec;
    drawGlow(cx, player.y + player.h*0.5, player.w*(0.2 + back*0.35), 0.10 + back*0.12, "rgba(170,215,255,0.9)");
    return;
  }
  const pose = boohaPose();
  const img = IMG.mirrored && IMG.mirrored[pose.name];
  if (!img) return;
  const t = performance.now()/1000, h = player.h * pose.big;
  drawGlow(cx, player.y + player.h*0.5, player.w*0.7, 0.16 + reflection.shineT*0.5, "rgba(150,205,255,0.8)");
  ctx.save();
  ctx.globalAlpha = 0.80 + 0.10*Math.sin(t*3.1);
  drawSprite(img, x + Math.sin(t*2.3)*1.5, player.y + player.h - h, player.w, h, !pose.flip);
  ctx.restore();
}

function drawRoomTitle() {
  if (room.titleT <= 0 || !room.now?.title) return;
  const t = ROOM_TITLE_SEC - room.titleT, a = announceEnvelope(t, ROOM_TITLE_SEC, 0.6, 0.8);
  const big = clamp(Math.min(W()*0.075, H()*0.15), 32, 76), small = clamp(big*0.3, 13, 24), y = H()*0.34;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.shadowBlur = 24; ctx.shadowColor = "rgba(255,190,90,0.9)";
  drawBilingual(room.now.title.en, room.now.title.jp, W()/2, y, big, big*0.42, "#ffe6b0", "#fff");
  ctx.shadowBlur = 10; ctx.shadowColor = "#000";
  drawBilingual(room.now.hint.en, room.now.hint.jp, W()/2, y + big*1.95, small, small*0.95, "#cfeaff", "#fff");
  ctx.restore();
}

// ── Preview ──────────────────────────────────────────────────
// booha_invaders.html?wave=6 starts there. Nothing from that run is saved.
const PREVIEW_WAVE = (() => {
  const m = /[?&]wave=(\d{1,2})\b/.exec(String(window.location?.search || ""));
  return m ? Math.min(50, Math.max(1, Number(m[1]))) : 0;   // runs before the engine has loaded
})();
