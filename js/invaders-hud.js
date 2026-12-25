/* Booha Invaders: everything around the game. The energy bar, boss bar, wave,
   score and pause button while playing; the Pause and Game Over screens; and
   the chunky button they share (the start screen's buttons look the same, in
   theme/invaders.css).

   Words use popInk and drawPop from invaders-pop.js. Taps are handled in
   invaders-engine.js, which reads the button places written here
   (PAUSE_..._BTN, OVER_..._BTN). Loads before the engine. */

const HUD_BACK = "#3a2148";      // the empty part of a bar
const BUTTON_COLORS = {          // face, side
  pink:   ["#ff4fa3", "#b8246c"],
  mint:   ["#14784a", "#0c5031"],
  purple: ["#6d3f8c", "#4d2b66"],
  grey:   ["#4a4152", "#302938"],
  red:    ["#a03048", "#6e1c30"],
};
const hud = { seenAt: 0, energy: 100, trail: 100, boss: null, bossTrail: 1, pauseAt: 0, pauseSeen: -9 };

function resetHud() { hud.energy = hud.trail = 100; hud.boss = null; hud.bossTrail = 1; }

// 1 on an iPad, down to 0.62 on a small phone.
function hudScale() { return clamp(Math.min(W()/1100, H()/620), 0.62, 1); }
function hudTop() { return SAFE.top + 10; }
function hudLeft() { return Math.max(12, SAFE.left); }

// ── Pieces ───────────────────────────────────────────────────
function hudText(text, x, y, size, color, align = "center") {
  ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.shadowBlur = 0;
  popInk(text, x, y, size, color, 0.26);
}

// A thick bar: dark edge, lit top. "trail" is the part just lost: it flashes
// white and then drains. "marks" are thin lines, 0 to 1.
function chunkyBar(x, y, w, h, part, trail, color, side, marks = []) {
  const e = Math.max(3, h*0.12), r = h/2;
  ctx.fillStyle = POP_EDGE; roundRect(x, y + e*0.9, w, h, r); ctx.fill(); roundRect(x, y, w, h, r); ctx.fill();
  const ix = x + e, iy = y + e, iw = w - e*2, ih = h - e*2;
  ctx.save();
  roundRect(ix, iy, iw, ih, ih/2); ctx.clip();
  ctx.fillStyle = HUD_BACK; ctx.fillRect(ix, iy, iw, ih);
  if (trail > part) { ctx.fillStyle = "#ffffff"; ctx.fillRect(ix, iy, iw*trail, ih); }
  if (part > 0) {
    ctx.fillStyle = color; ctx.fillRect(ix, iy, iw*part, ih);
    ctx.fillStyle = side; ctx.fillRect(ix, iy + ih*0.72, iw*part, ih*0.28);
  }
  ctx.fillStyle = POP_EDGE;
  for (const m of marks) ctx.fillRect(ix + iw*m - e*0.4, iy, e*0.8, ih);
  ctx.restore();
  ctx.fillStyle = "rgba(255,255,255,0.4)"; roundRect(x + h*0.8, iy + ih*0.12, w - h*1.3, ih*0.16, ih*0.08); ctx.fill();
}

function popButton(b, en, jp, colors, size) {
  const [face, side] = BUTTON_COLORS[colors], { x, y, w, h } = b;
  const e = Math.max(3, h*0.055), r = h*0.27, drop = Math.max(3, h*0.07);
  ctx.shadowBlur = 0;
  ctx.fillStyle = POP_EDGE; roundRect(x - e, y - e, w + e*2, h + e*2 + drop, r + e); ctx.fill();
  ctx.fillStyle = side; roundRect(x, y, w, h, r); ctx.fill();
  ctx.fillStyle = face; roundRect(x, y, w, h*0.91, r); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.35)"; roundRect(x + r*0.7, y + 2, w - r*1.4, Math.max(2, h*0.045), 2); ctx.fill();
  const jpSize = Math.max(12, size*0.42), cx = x + w/2;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const line = (text, z, ly) => {
    ctx.font = `${z}px ${POP_FONT}`;
    const fit = Math.min(1, (w - 16) / Math.max(1, ctx.measureText(text).width));
    if (fit < 1) ctx.font = `${z*fit}px ${POP_FONT}`;
    ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fillText(text, cx, ly + 2);
    ctx.fillStyle = "#fff"; ctx.fillText(text, cx, ly);
  };
  line(en, size, y + h*0.45 - jpSize*0.55);
  line(jp, jpSize, y + h*0.45 + size*0.52);
}
function setBtn(b, x, y, w, h) { b.x = x; b.y = y; b.w = w; b.h = h; return b; }

function starShape(x, y, r, tilt, on, s) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.scale(s, s);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI/2 + i*Math.PI/5, d = i % 2 ? r*0.5 : r; ctx.lineTo(Math.cos(a)*d, Math.sin(a)*d); }
  ctx.closePath(); ctx.lineJoin = "round";
  ctx.lineWidth = r*0.3; ctx.strokeStyle = POP_EDGE; ctx.stroke();
  ctx.fillStyle = on ? "#ffc93d" : HUD_BACK; ctx.fill();
  ctx.restore();
}

// ── While playing ────────────────────────────────────────────
function drawHud() {
  const now = performance.now()/1000, dt = clamp(now - hud.seenAt, 0, 0.05);
  hud.seenAt = now;
  drawBossBar(dt);
  drawEnergyBar(dt, now);
  drawWaveCounter();
  drawPauseButton();
  drawScoreHUD();
}

// Booha himself holds the bar. He winces when he is hit or nearly out.
function drawEnergyBar(dt, t) {
  const k = hudScale(), pct = clamp(player.energy, 0, 100);
  if (pct > hud.energy + 40) hud.trail = pct;              // a new life
  hud.trail = pct >= hud.trail ? pct : Math.max(pct, hud.trail - dt*(player.hurtT > 0 ? 8 : 70));
  hud.energy = pct;
  const danger = pct <= 25, sore = player.hurtT > 0 || danger;
  const shake = danger && !POP_CALM ? Math.sin(t*46)*2.2*k : 0;
  const x = hudLeft() + shake, y = hudTop(), bx = x + 46*k, bw = 268*k, bh = Math.max(24, 38*k);
  ctx.save();
  if (worldTurned() && player.x < bx + bw) ctx.globalAlpha = 0.45;   // Booha hangs up here
  if (playerShield > 0 && (playerShield > 1.5 || Math.sin(t*16) > 0)) {   // the shell; it blinks before it goes
    ctx.fillStyle = "#7fd8ff"; roundRect(bx - 5*k, y + 5*k, bw + 10*k, bh + 13*k, bh/2 + 6*k); ctx.fill();
  }
  const [color, side] = danger ? ["#ff4d5e", "#b81f3c"] : ["#ffc93d", "#e08a12"];
  chunkyBar(bx, y + 9*k, bw, bh, pct/100, hud.trail/100, color, side);
  const face = sore && IMG.booHurt ? IMG.booHurt : IMG.booIdle, z = 68*k;
  if (face) drawSprite(face, x, y, z, z);
  for (let i = 0; i < PLAYER_CONFIG.maxLives && IMG.booIdle; i++) {
    ctx.save();
    if (i >= lives) ctx.globalAlpha *= 0.25;
    drawSprite(IMG.booIdle, bx + (26 + i*38)*k, y + 53*k, 34*k, 34*k); ctx.restore();
  }
  // The candy that is working now, and how long it lasts.
  if (timedWeapon.remaining > 0) {
    const star = timedWeapon.mode === "pierce", pic = IMG.candies?.[star ? "star" : "blue"];
    const cx = bx + 146*k;
    if (pic) drawSpriteWide(pic, cx, y + 53*k, 36*k, 34*k);
    chunkyBar(cx + 42*k, y + 61*k, 78*k, Math.max(12, 18*k), clamp(timedWeapon.remaining / CANDY_CONFIG.timedWeaponSecs, 0, 1), 0, star ? "#c39bff" : "#5cc8ff", star ? "#8a5fd0" : "#2b8fd0");
  }
  ctx.restore();
}

function drawWaveCounter() {
  const k = hudScale(), boss = bossAlive || bossCinematic.active, en = `WAVE ${WS.wave}`, jp = `ウェーブ ${WS.wave}`;
  const size = Math.max(19, 32*k), small = Math.max(12, 16*k), y = hudTop() + size*0.5;
  ctx.save();
  if (!boss) {
    hudText(en, W()/2, y, size, "#fff"); hudText(jp, W()/2, y + size*0.5 + small*0.62, small, "#dcc6ff");
  } else {                                                 // on one line: the boss needs the room below
    ctx.font = `${size}px ${POP_FONT}`; const a = ctx.measureText(en).width;
    ctx.font = `${small}px ${POP_FONT}`; const b = ctx.measureText(jp).width, x = W()/2 - (a + b + 8)/2;
    hudText(en, x, y, size, "#ffb0a0", "left"); hudText(jp, x + a + 8, y + size*0.12, small, "#fff", "left");
  }
  ctx.restore();
}

// The lines on the bar are where a boss gets angrier (60% and 25%).
function drawBossBar(dt) {
  const boss = bugs.find(b => b.alive && b.isBoss);
  if (!boss) { hud.boss = null; return; }
  if (hud.boss !== boss) { hud.boss = boss; hud.bossTrail = 1; }
  const k = hudScale(), pct = clamp(boss.hp/boss.maxHp, 0, 1);
  hud.bossTrail = Math.max(pct, hud.bossTrail - dt*0.28);
  const w = clamp(W()*0.4, 230, 470), h = Math.max(23, 35*k), x = W()/2 - w/2 + 18*k, y = hudTop() + Math.max(24, 38*k);
  const phase = boss.phase || 1, who = BOSS_NAMES[room.now?.boss] || BOSS_NAMES.dotty;
  const [color, side] = phase >= 3 ? ["#ff3b4d", "#ab1430"] : phase === 2 ? ["#ff7a3d", "#c14a14"] : ["#ff5fb8", "#b8246c"];
  const shake = phase >= 3 && !POP_CALM ? Math.sin(performance.now()*0.045)*1.6 : 0;
  ctx.save(); ctx.translate(shake, 0);
  chunkyBar(x, y, w, h, pct, hud.bossTrail, color, side, [0.25, 0.6]);
  const size = Math.max(13, 19*k), small = Math.max(12, 14*k), mid = y + h*0.54;
  ctx.font = `${size}px ${POP_FONT}`; const a = ctx.measureText(who.en).width;
  ctx.font = `${small}px ${POP_FONT}`; const b = ctx.measureText(who.jp).width, tx = x + w/2 - (a + b + 9)/2 + 10*k;
  hudText(who.en, tx, mid, size, "#fff", "left"); hudText(who.jp, tx + a + 9, mid, small, "#ffe3c4", "left");
  const face = boss.job === "king" ? IMG.king : boss.job === "poopika" ? (boss.ugly ? IMG.poopikaUgly : IMG.poopikaCute) : dottyArt(phase >= 2 ? "boss" : "normal");
  const z = h*1.75;
  if (face) drawSprite(face, x - z*0.62, y + h/2 - z*0.52, z, z);
  ctx.restore();
}

function bestShown() { return thisRun.full ? Math.max(score, highScore) : highScore; }
function drawScoreHUD() {
  const k = hudScale(), x = PAUSE_BTN.x - 14, size = Math.max(21, 36*k), small = Math.max(12, 16*k), y = hudTop() + size*0.52;
  ctx.save();
  hudText(score.toLocaleString(), x, y, size, "#ffd94a", "right");
  hudText(`BEST ${bestShown().toLocaleString()} ・ ベスト`, x, y + size*0.5 + small*0.68, small, "#fff", "right");
  ctx.restore();
}

function drawPauseButton() {
  const z = Math.max(46, 58*hudScale());
  const b = setBtn(PAUSE_BTN, W() - Math.max(16, SAFE.right) - z, hudTop() + 3, z, z*0.92), [face, side] = BUTTON_COLORS.purple;
  ctx.save(); ctx.shadowBlur = 0;
  ctx.fillStyle = POP_EDGE; roundRect(b.x - 4, b.y - 4, b.w + 8, b.h + 12, z*0.32); ctx.fill();
  ctx.fillStyle = side; roundRect(b.x, b.y, b.w, b.h, z*0.26); ctx.fill();
  ctx.fillStyle = face; roundRect(b.x, b.y, b.w, b.h*0.9, z*0.26); ctx.fill();
  ctx.fillStyle = "#fff";
  for (const s of [-1, 1]) { roundRect(b.x + b.w/2 + s*z*0.13 - z*0.065, b.y + b.h*0.24, z*0.13, b.h*0.42, 2); ctx.fill(); }
  ctx.restore();
}

// ── Pause ────────────────────────────────────────────────────
const PAUSE_WORDS = { en: "PAUSE", jp: "ちょっと きゅうけい", color: "lilac", gap: 0.04, tilt: -0.05, enter: "hop", dur: Infinity };
const RESUME_BTN = { x: 0, y: 0, w: 0, h: 0 };

function statLine(list, cx, y, step, size) {
  const small = Math.max(12, size*0.38);
  list.forEach(([value, en, jp, color], i) => {
    const x = cx + (i - (list.length - 1)/2)*step;
    hudText(value, x, y, size, color);
    hudText(en, x, y + size*0.56 + small*0.6, small, "#fff");
    hudText(jp, x, y + size*0.56 + small*1.95, Math.max(12, small*0.85), "#dcc6ff");
  });
}
function dimScreen(a) { ctx.fillStyle = `rgba(18,6,28,${a})`; ctx.fillRect(0, 0, W(), H()); }
function flatScreen() { return H() < 520 && W() > H(); }   // a phone on its side: two columns

// Tapping anywhere but SAVE, SOUND and EXIT goes on with the game.
function drawPauseOverlay() {
  const now = performance.now()/1000;
  if (now - hud.pauseSeen > 0.3) hud.pauseAt = now;        // just opened
  hud.pauseSeen = now;
  const t = now - hud.pauseAt, w = W(), h = H(), flat = flatScreen(), k = flat ? clamp(h/390, 0.8, 1.2) : clamp(Math.min(h/820, w/760), 0.6, 1.15);
  ctx.save(); dimScreen(0.78);
  const stats = [[score.toLocaleString(), "SCORE", "スコア", "#ffd94a"], [String(WS.wave), "WAVE", "ウェーブ", "#63eeb0"], [String(totalKills), "BUGS", "たおした むし", "#ff9ddb"]];
  const beat = POP_CALM ? 0 : Math.sin(t*3.5);
  let cx, y, bw;
  if (flat) {
    const lx = w*0.27;
    drawPop(PAUSE_WORDS, t, lx, h*0.2, 82*k);
    statLine(stats, lx, h*0.57, Math.min(118*k, w*0.15), 27*k);
    if (IMG.booIdle) drawSprite(IMG.booIdle, lx - 36*k, h - (82 + beat*3)*k, 72*k, 72*k);
    cx = w*0.735; bw = Math.min(350*k, w*0.42); y = h/2 - 131*k;
  } else {
    drawPop(PAUSE_WORDS, t, w/2, h*0.165, 140*k);
    statLine(stats, w/2, h*0.415, Math.min(218*k, w*0.3), 46*k);
    cx = w/2; bw = Math.min(420*k, w*0.8); y = h*0.555;
    if (w > 900) {
      const bug = dottyArt("normal"), base = y + 250*k;
      if (IMG.booIdle) drawSprite(IMG.booIdle, cx - bw/2 - 262*k, base - (208 + beat*6)*k, 200*k, 208*k);
      if (bug) { drawSpriteWide(bug, cx + bw/2 + 60*k, base - (128 - beat*5)*k, 146*k, 128*k); drawSpriteWide(bug, cx + bw/2 + 176*k, base - (228 + beat*5)*k, 106*k, 94*k); }
    }
  }
  const x = cx - bw/2, rowW = (bw - 16*k)/2, high = (flat ? 88 : 104)*k, low = Math.max(46, (flat ? 62 : 70)*k), step = 18*k, saveY = y + high + step;
  const grow = beat*0.012;
  popButton(setBtn(RESUME_BTN, x - bw*grow, y - high*grow, bw*(1 + grow*2), high*(1 + grow*2)), "RESUME", "つづける", "pink", (flat ? 36 : 45)*k);
  const size = Math.max(18, 25*k);
  popButton(setBtn(PAUSE_SAVE_BTN, x, saveY, rowW, low), "SAVE", "セーブ", "mint", size);
  popButton(setBtn(PAUSE_MUTE_BTN, x + rowW + 16*k, saveY, rowW, low), muted ? "SOUND OFF" : "SOUND ON", muted ? "サウンド オフ" : "サウンド オン", muted ? "grey" : "purple", size);
  popButton(setBtn(PAUSE_EXIT_BTN, x, saveY + low + step, bw, low), "EXIT", "カラスキーに もどる", "red", size);
  ctx.restore();
}

// ── Game Over ────────────────────────────────────────────────
const OVER_WORDS = { en: "GAME OVER", jp: "ゲームオーバー", color: "red", gap: 0.05, tilt: -0.045, enter: "drop", dur: Infinity };

function getStarRating() {
  for (const tier of STAR_RATING_WAVES) { if (WS.wave >= tier.wave) return tier.stars; }
  return 0;
}

function drawGameOver() {
  const t = (performance.now() - gameOver.at)/1000, w = W(), h = H(), flat = flatScreen();
  const k = flat ? clamp(h/390, 0.8, 1.2) : clamp(Math.min(h/820, w/760), 0.6, 1.15);
  const stars = getStarRating(), label = STAR_LABELS[stars] || STAR_LABELS[0];
  const again = roomStart(WS.wave) > 1, count = Math.round(score * (POP_CALM ? 1 : clamp((t - 0.5)/0.8, 0, 1)));
  ctx.save(); dimScreen(clamp(t*2.5, 0, 1)*0.8);
  const lx = flat ? w*0.27 : w/2, rx = flat ? w*0.735 : w/2;
  drawPop(OVER_WORDS, t, lx, flat ? h*0.17 : h*0.115, (flat ? 66 : 122)*k);
  // The stars land one by one.
  const r = (flat ? 34 : 52)*k, sy = flat ? h*0.54 : h*0.335;
  for (let i = 0; i < 3; i++) {
    const u = POP_CALM ? 1 : clamp((t - 0.6 - i*0.22)/0.25, 0, 1);
    starShape(lx + (i - 1)*r*2.25, sy + (i === 1 ? -r*0.18 : r*0.1), r*(i === 1 ? 1.15 : 1), (i - 1)*0.17, i < stars, i < stars ? Math.max(0.01, easeOutBack(u)) : 1);
  }
  const say = Math.max(17, (flat ? 21 : 25)*k), ly = sy + r*1.5 + say*0.5;
  hudText(label.en, lx, ly, say, "#ffe28a"); hudText(label.jp, lx, ly + say*1.05, Math.max(13, say*0.68), "#fff");
  // Score, and what it was made of.
  const big = (flat ? 48 : 84)*k, cy = flat ? h*0.13 : h*0.575;
  hudText(count.toLocaleString(), rx, cy, big, "#ffd94a");
  if (gameOver.newHigh && t > 1.3) {
    const z = Math.max(14, (flat ? 16 : 25)*k), s = POP_CALM ? 1 : easeOutBack(clamp((t - 1.3)/0.25, 0, 1));
    ctx.font = `${big}px ${POP_FONT}`;
    const bx = Math.min(rx + ctx.measureText(score.toLocaleString()).width/2 + z*3.4, w - z*3.6);
    ctx.save(); ctx.translate(bx, cy - big*0.32); ctx.rotate(0.12); ctx.scale(s, s);
    ctx.fillStyle = POP_EDGE; roundRect(-z*3.35, -z*1.35, z*6.7, z*2.7, z*0.7); ctx.fill();
    ctx.fillStyle = "#ffc93d"; roundRect(-z*3.15, -z*1.15, z*6.3, z*2.3, z*0.55); ctx.fill();
    ctx.fillStyle = "#3a1530"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = `${z}px ${POP_FONT}`; ctx.fillText("NEW BEST!", 0, -z*0.35);
    ctx.font = `${Math.max(11, z*0.62)}px ${POP_FONT}`; ctx.fillText("しんきろく！", 0, z*0.6); ctx.restore();
  }
  const note = Math.max(12, 14*k);
  if (!thisRun.full) hudText("ハイスコアは ウェーブ 1から", rx, cy + big*0.5 + note*0.75, note, "#dcc6ff");
  const stats = [[String(WS.wave), "WAVE", "ウェーブ", "#63eeb0"], [String(totalKills), "BUGS", "たおした むし", "#ff9ddb"], [`×${maxCombo}`, "STREAK", "れんぞく", "#ff9a3d"]];
  statLine(stats, rx, flat ? h*0.35 : h*0.675, Math.min((flat ? 112 : 180)*k, (flat ? w*0.14 : w*0.3)), (flat ? 24 : 32)*k);
  // Dim until the buttons wake up, so frantic tapping can't skip this screen.
  ctx.globalAlpha = gameOverReady() ? 1 : 0.35;
  const bw = Math.min((flat ? 350 : 520)*k, w*(flat ? 0.42 : 0.86)), x = rx - bw/2, high = (flat ? 72 : 88)*k, low = Math.max(46, (flat ? 54 : 62)*k);
  const y = flat ? h - high - low - 40*k : Math.min(h*0.775, h - high - low - 38*k), rowY = y + high + 17*k, rowW = (bw - 16*k)/2, size = Math.max(18, 24*k);
  popButton(setBtn(OVER_RETRY_BTN, x, y, bw, high), "TRY AGAIN", again ? `もういちど ・ ウェーブ ${roomStart(WS.wave)}から` : "もういちど", "pink", (flat ? 31 : 39)*k);
  if (again) popButton(setBtn(OVER_FIRST_BTN, x, rowY, rowW, low), "START OVER", "さいしょから", "mint", size);
  else OVER_FIRST_BTN.w = 0;
  popButton(setBtn(OVER_EXIT_BTN, again ? x + rowW + 16*k : x, rowY, again ? rowW : bw, low), "EXIT", "カラスキーに もどる", "red", size);
  ctx.globalAlpha = 1;
  if (!flat && w > 900) {                                  // Booha sees stars; the Dotties are pleased
    const base = h - 40*k, bug = dottyArt("normal"), hop = i => POP_CALM ? 0 : Math.abs(Math.sin(t*4.2 + i))*18*k;
    if (IMG.booHurt) drawSprite(IMG.booHurt, rx - bw/2 - 268*k, base - 200*k, 214*k, 196*k);
    if (bug) { drawSpriteWide(bug, rx + bw/2 + 34*k, base - 122*k - hop(0), 138*k, 122*k); drawSpriteWide(bug, rx + bw/2 + 160*k, base - 150*k - hop(1.4), 108*k, 96*k); }
  }
  ctx.restore();
}
