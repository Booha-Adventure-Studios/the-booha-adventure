/* Booha Invaders: every word that pops up.

   popBig()    the one big message (wave, streak, boss...). Only one at a time:
               a more important one pushes the old one off, a patient one waits.
   popSide()   a short word beside Booha (candy).
   popShout()  BOO!
   Letters land one by one, each with its own small sound, and the finished
   word thumps. Then they scatter. Score numbers and the streak counter are
   drawn here too.

   The engine calls updatePops, drawPops and clearPops. The two fonts are in
   assets/fonts/ (theme/invaders.css). A new character in the Japanese font has
   to be added to the font file first; until then the device's own font shows. */

const POP_FONT = '"Booha Pop","Booha Pop JP",system-ui,sans-serif';
const POP_COLORS = {            // light top, strong bottom
  gold:  ["#fff6b8", "#ffb52e"],
  mint:  ["#eafff2", "#4fe3a1"],
  pink:  ["#ffe3f6", "#ff5fb8"],
  red:   ["#ffd9a8", "#ff3d4a"],
  lilac: ["#f6efff", "#a98bff"],
  blue:  ["#e8faff", "#4fc3ff"],
  cream: ["#ffffff", "#ffd98a"],
};
const POP_EDGE = "#12061c", POP_BODY = "#2a1038";
const POP_LAND = 0.24;          // seconds for one letter to land
const POP_LEAVE = 0.28;         // seconds for the word to scatter
const POP_RANK = { friend: 1, streak: 1, restored: 2, clear: 3, wave: 3, party: 4, room: 4, flip: 4, boss: 5 };
const POP_CALM = !!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

const pops = { big: null, side: null, shout: null, leaving: [], waiting: [], bits: [] };

if (document.fonts?.load) {     // ask early, so the first wave already has them
  document.fonts.load('40px "Booha Pop"', "WAVE 1").catch(() => {});
  document.fonts.load('40px "Booha Pop JP"', "ウェーブ").catch(() => {});
}

function clearPops() {
  pops.big = pops.side = pops.shout = null;
  pops.leaving.length = pops.waiting.length = pops.bits.length = 0;
}

// ── What gets said ───────────────────────────────────────────
function popWave(wave) {
  if (isBossWave(wave)) popBig({ kind: "wave", en: "BOSS WAVE!", jp: "ボスが くるよ！", color: "red", size: 0.78, dur: 1.4, enter: "swoop", gap: 0.04 });
  else popBig({ kind: "wave", en: `WAVE ${wave}`, jp: `ウェーブ ${wave}`, color: "lilac", size: 0.9, dur: 1.35, enter: "swoop", gap: 0.05 });
}
function popStreak(count, bonus, tier) {
  popBig({ kind: "streak", en: `${count} STREAK!`, jp: `${count} れんぞく！`, bonus: `+${bonus}`, color: tier >= 2 ? "pink" : "gold", size: 0.56 + tier*0.05, dur: 1.3, force: tier, at_y: 0.27 });
}
function popWaveClear(bonus) {
  popBig({ kind: "clear", en: "WAVE CLEAR!", jp: "クリア！", bonus: `+${bonus}`, color: "mint", size: 0.7, dur: 1.5, ripple: true, force: 2 });
}
function popParty(en, jp, bonus) {     // a boss is beaten: the fanfare is already playing
  popBig({ kind: "party", en, jp, bonus: bonus ? `+${bonus}` : "", color: "gold", size: 0.8, dur: 2.2, ripple: true, force: 4, sound: "thump" });
}
function popBoss(who) {         // the name falls in, letter by letter
  popBig({ kind: "boss", en: who.en, jp: who.jp, color: "red", size: 1.12, delay: 0.3, dur: 1.85, gap: 0.085, enter: "drop", tilt: -0.06, force: 3, sound: "stomps", at_y: 0.44 });
}
function popRoom(title, hint) {
  popBig({ kind: "room", en: title.en, jp: title.jp, hint, color: "cream", size: 0.8, delay: 0.25, dur: ROOM_TITLE_SEC - 0.4, gap: 0.05, enter: "swoop", force: 1, sound: "soft" });
}
function popFlip(sec) {
  popBig({ kind: "flip", en: "FLIP!", jp: "ひっくりかえるよ！", color: "lilac", size: 0.9, dur: sec, gap: 0.04, enter: "spin", force: 1, sound: "none" });
}
function popFriend(en, jp) {
  popBig({ kind: "friend", en, jp, color: "blue", size: 0.44, dur: 1.9, gap: 0.025, wait: 2, force: 1, sound: "none" });
}
function popRestored() {
  popBig({ kind: "restored", en: "RUN RESTORED", jp: "つづきから スタート！", color: "mint", size: 0.55, dur: 1.3 });
}

// ── One big message at a time ────────────────────────────────
function popBig(o) {
  const p = { t: 0, gap: 0.035, delay: 0, tilt: -0.045, enter: "hop", force: 0, sound: "letters", at_y: 0.31, landed: 0, ...o };
  const now = pops.big;
  if (o.wait) { pops.waiting.push({ p, hold: o.wait, left: 9 }); return; }
  if (now) {
    if (POP_RANK[p.kind] < POP_RANK[now.kind]) return;
    if (now.kind === "streak" && now.t < 0.6 && p.kind !== "streak" && p.kind !== "boss" && p.kind !== "flip") {
      now.dur = Math.min(now.dur, 0.85);          // let the streak land first
      pops.waiting.unshift({ p, hold: 0, left: 3 });
      return;
    }
    popLeave(now);
  }
  startPop(p);
}
function startPop(p) { pops.big = p; popVoice(p); }
function popLeave(p) {
  if (p.t <= p.delay) return;
  p.t = Math.max(p.t, p.delay + p.dur - POP_LEAVE);
  p.landed = 999;
  pops.leaving.push(p);
}

function popSide(en, jp, color) {
  const cx = player.x + player.w/2, side = cx < W()/2 ? 1 : -1;     // the roomier side, off the line of fire
  pops.side = { t: 0, gap: 0.018, delay: 0, tilt: side * -0.05, enter: "hop", en, jp, color, dur: 1.15, landed: 999,
    side, x: cx + side*player.w*0.72, y: screenY(player.y + player.h*0.3) };
}
function popShout() {
  const z = popSize(0.95), up = worldTurned() ? -1 : 1;
  pops.shout = { t: 0, gap: 0.025, delay: 0, tilt: -0.07, enter: "hop", en: "BOOO!", jp: "ばあっ！", color: "cream", dur: 1, landed: 999, grow: true,
    x: boo.x, y: clamp(screenY(player.y) - up*(player.h*0.6 + z*0.95), z*0.7, H() - z*1.3) };
  popBurst(boo.x, screenY(boo.y), 26, 420, ["#fff3c4", "#ffd27a", "#ffffff"]);
}

function popSize(k) { return clamp(Math.min(W()*0.105, H()*0.18), 44, 108) * k; }
function popLetterCount(p) { return p.en.replace(/ /g, "").length; }
function popThumpAt(p) { return p.delay + (p.en.length - 1)*p.gap + POP_LAND*0.7; }
function popPlace(p) {          // keep clear of a Booha who hangs from the ceiling
  return worldTurned() ? H()*(0.94 - p.at_y) : H()*p.at_y;
}

// ── Time ─────────────────────────────────────────────────────
function updatePops(dt) {
  const p = pops.big;
  if (p) {
    p.t += dt;
    const x = W()/2, y = popPlace(p);
    if (p.sound === "stomps") {                    // each falling letter shakes the room
      while (p.landed < p.en.length && p.t >= p.delay + p.landed*p.gap + POP_LAND*0.7) {
        if (p.en[p.landed] !== " ") { doShake(4 + p.landed*0.8, 0.12); popBurst(x + (p.landed/(p.en.length-1) - 0.5) * popSize(p.size)*p.en.length*0.5, y + popSize(p.size)*0.4, 5, 200, ["#ff8a7a", "#ffd0c4"]); }
        p.landed++;
      }
    } else if (!p.landed && p.t >= popThumpAt(p)) {
      p.landed = 1;
      doShake(3 + p.force*1.5, 0.16);
      popBurst(x, y, 10 + p.force*7, 240 + p.force*45, [...POP_COLORS[p.color], "#ffffff"]);
    }
    if (p.t >= p.delay + p.dur) pops.big = null;
  }
  for (const q of pops.waiting) { q.hold -= dt; q.left -= dt; }
  pops.waiting = pops.waiting.filter(q => q.left > 0);
  if (!pops.big) {
    const i = pops.waiting.findIndex(q => q.hold <= 0);
    if (i >= 0) startPop(pops.waiting.splice(i, 1)[0].p);
  }
  for (const key of ["side", "shout"]) {
    const s = pops[key];
    if (s && (s.t += dt) >= s.dur) pops[key] = null;
  }
  for (const q of pops.leaving) q.t += dt;
  pops.leaving = pops.leaving.filter(q => q.t < q.delay + q.dur);
  for (const b of pops.bits) { b.life -= dt*1.6; b.vy += 320*dt; b.x += b.vx*dt; b.y += b.vy*dt; }
  pops.bits = pops.bits.filter(b => b.life > 0);
}

function popBurst(x, y, n, power, colors) {
  if (POP_CALM) return;
  for (let i = 0; i < n && pops.bits.length < 90; i++) {
    const a = Math.random()*6.283, v = (0.3 + Math.random()) * power;
    pops.bits.push({ x, y, vx: Math.cos(a)*v, vy: Math.sin(a)*v - power*0.3, r: 2 + Math.random()*4.5, life: 1, color: colors[i % colors.length] });
  }
}

// ── Sound: a plink for each letter, a thump for the word ─────
function popVoice(p) {
  if (muted || p.sound === "none") return;
  ensureAudio();
  if (!audioReady || !audioMaster) return;
  const letters = [...p.en], thump = at => {
    note({ f: 170, to: 40, dur: 0.32, type: "sine", g: 0.24 + p.force*0.02, at });
    hiss({ f: 900, to: 160, dur: 0.12, g: 0.10, at });
  };
  try {
    if (p.sound === "stomps") {
      letters.forEach((c, i) => { if (c !== " ") thump(p.delay + i*p.gap + POP_LAND*0.7); });
      return;
    }
    if (p.sound !== "thump") {
      const g = p.sound === "soft" ? 0.045 : 0.075;
      let step = 0;
      letters.forEach((c, i) => {
        if (c === " ") return;
        const f = hz(KILL_SCALE[Math.min(step++, KILL_SCALE.length - 1)]);
        note({ f: f*0.6, via: f*1.05, to: f, dur: 0.10, g, at: p.delay + i*p.gap + 0.03 });
      });
    }
    if (p.sound !== "soft") thump(popThumpAt(p));
  } catch (_) {}
}

// ── Drawing ──────────────────────────────────────────────────
function drawPops() {
  for (const b of pops.bits) {
    ctx.globalAlpha = Math.min(1, b.life*1.4); ctx.fillStyle = b.color;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r*b.life, 0, Math.PI*2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const p of pops.leaving) drawPop(p, p.t - p.delay, W()/2, popPlace(p), popSize(p.size));
  if (pops.side) drawPop(pops.side, pops.side.t, pops.side.x, pops.side.y - pops.side.t*16, popSize(0.34));
  if (pops.shout) drawPop(pops.shout, pops.shout.t, pops.shout.x, pops.shout.y, popSize(0.95) * (POP_CALM ? 1 : 0.8 + pops.shout.t*0.35));
  if (pops.big) drawPop(pops.big, pops.big.t - pops.big.delay, W()/2, popPlace(pops.big), popSize(pops.big.size));
}

// Dark edge, darker body, colored face. Works on any background without blur.
function popInk(text, x, y, size, face, edge = 0.24) {
  ctx.lineJoin = "round";
  ctx.font = `${size}px ${POP_FONT}`;
  ctx.lineWidth = size*edge; ctx.strokeStyle = POP_EDGE; ctx.strokeText(text, x, y);
  ctx.fillStyle = face; ctx.fillText(text, x, y);
}

function drawPop(p, t, x, y, size) {
  if (t <= 0) return;
  const jpSize = Math.max(18, size*0.32), color = POP_COLORS[p.color], letters = [...p.en];
  const out = clamp((t - (p.dur - POP_LEAVE)) / POP_LEAVE, 0, 1), gone = out*out;
  ctx.save();
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.lineJoin = "round"; ctx.shadowBlur = 0;
  ctx.font = `${jpSize}px ${POP_FONT}`;
  const jpWide = p.jp ? ctx.measureText(p.jp).width : 0;
  ctx.font = `${size}px ${POP_FONT}`;
  const widths = letters.map(c => ctx.measureText(c).width), total = widths.reduce((a, b) => a + b, 0);
  const wide = Math.max(total, jpWide) + size*0.3, fit = Math.min(1, W()*0.94 / wide);
  if (p.side) x += p.side*wide*fit/2;
  x = clamp(x, wide*fit/2 + 4, Math.max(wide*fit/2 + 4, W() - wide*fit/2 - 4));
  ctx.translate(x, y);
  ctx.scale(fit, fit);

  // Work out where every letter is, then paint all edges before any face.
  const placed = [];
  let at = -total/2;
  letters.forEach((c, i) => {
    const cx = at + widths[i]/2;
    at += widths[i];
    const u = clamp((t - i*p.gap) / POP_LAND, 0, 1);
    if (u <= 0 || c === " ") return;
    let dy = 0, turn = 0, s = 1;
    if (!POP_CALM) {
      s = easeOutBack(u);
      if (p.enter === "drop")  { s = 1 + (1-u)*2.1; dy = -(1 - u*u)*size*1.4; }
      if (p.enter === "swoop") { dy = (1 - easeOutBack(u))*size*0.8; turn = (1-u)*0.8; }
      if (p.enter === "spin")  { turn = (1-u)*Math.PI; }
      if (u >= 1) {                                // it wobbles, and settles
        const w = t - i*p.gap - POP_LAND;
        dy += Math.sin(w*(p.ripple ? 11 : 8) - i*0.55) * size*(p.ripple ? 0.085 : 0.04) * Math.exp(-w*(p.ripple ? 0.6 : 1.6));
      }
      if (gone > 0) { dy -= gone*size*(0.7 + (i % 3)*0.4); s *= 1 - gone*0.8; turn += gone*(i % 2 ? 0.7 : -0.7); }
    }
    placed.push({ c, x: cx, y: dy, s: Math.max(0.01, s), turn, a: clamp(u*4, 0, 1)*(1 - gone) });
  });
  ctx.save();
  if (!POP_CALM) ctx.rotate(p.tilt);
  const face = ctx.createLinearGradient(0, -size*0.4, 0, size*0.38);
  face.addColorStop(0.3, color[0]); face.addColorStop(0.75, color[1]);
  for (let layer = 0; layer < 3; layer++) {
    ctx.lineWidth = size*(layer ? 0.2 : 0.26);
    ctx.strokeStyle = layer ? POP_BODY : POP_EDGE;
    ctx.fillStyle = face;
    for (const l of placed) {
      ctx.save();
      ctx.globalAlpha = l.a;
      ctx.translate(l.x, l.y + (layer ? 0 : size*0.09));
      ctx.rotate(l.turn); ctx.scale(l.s, l.s);
      if (layer < 2) ctx.strokeText(l.c, 0, 0); else ctx.fillText(l.c, 0, 0);
      ctx.restore();
    }
  }
  ctx.restore();

  // The Japanese, the bonus and the hint hop in under the finished word.
  let ly = size*0.55 + jpSize*0.75;
  const under = (text, z, ink, late) => {
    const u = clamp((t - (letters.length - 1)*p.gap - late) / 0.18, 0, 1), s = POP_CALM ? 1 : easeOutBack(u);
    if (u > 0) {
      ctx.save(); ctx.globalAlpha = u*(1 - gone); ctx.translate(0, ly); ctx.scale(s, s);
      popInk(text, 0, 0, z, ink, 0.28); ctx.restore();
    }
    ly += z*1.32;
  };
  if (p.jp) under(p.jp, jpSize, "#fff", 0.04);
  if (p.bonus) { ly += jpSize*0.2; under(p.bonus, jpSize*1.35, "#ffd94a", 0.22); }
  if (p.hint) {
    const z = clamp(size*0.3, 17, 26);
    ly += z*0.5;
    under(p.hint.en, z, "#cfeaff", 0.3); under(p.hint.jp, z*0.9, "#fff", 0.36);
  }
  ctx.restore();
}

// ── Score numbers: small, so shots stay easy to see ──────────
function addScorePop(x, y, value, streak) {
  const list = window._scorePopups = window._scorePopups || [];
  if (list.length >= 12) list.shift();
  list.push({ x, y, val: `+${value}`, t: 0.8, life: 0, size: 1 + Math.min(streak, 30)*0.018, tilt: (Math.random() - 0.5)*0.34, color: streak >= 15 ? "#ff9ddb" : streak >= 5 ? "#ffd94a" : "#fff3c4" });
}
function drawScorePopups() {
  for (const p of window._scorePopups || []) {
    const size = clamp(W()*0.022, 15, 22) * p.size, u = clamp(p.life / 0.16, 0, 1);
    ctx.save();
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.globalAlpha = clamp((p.t - p.life)*4, 0, 1);
    ctx.translate(p.x, screenY(p.y));
    if (!POP_CALM) { const s = easeOutBack(u); ctx.rotate(p.tilt); ctx.scale(s, s); }
    popInk(p.val, 0, 0, size, p.color);
    ctx.restore();
  }
}

// ── Streak counter: on the left, lower than the bugs line up ─
function drawComboHUD() {
  if (!started || combo < 2) return;
  const wl = weaponLevel(), size = clamp(Math.min(W()*0.055, H()*0.1), 34, 56);
  const col = ["#ffffff", "#ffe23a", "#ff9a3d", "#ff5fb8", "#c78bff"][Math.min(wl - 1, 4)];
  const cx = 16 + Math.max(54, size*1.15), cy = Math.max(SAFE.top + HUD_PAD + 122 + size*0.5, H()*0.46);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.save();
  if (!POP_CALM) { const s = 1 + comboPop*0.45; ctx.scale(s, s); ctx.rotate(comboPop*(combo % 2 ? 0.12 : -0.12) - 0.05); }
  popInk(`×${combo}`, 0, 0, size, col, 0.26);
  ctx.restore();
  let y = size*0.5 + 11;
  if (wl > 1) {                                    // the gun this streak has earned
    const mode = WEAPON_MODES[weaponMode()] || WEAPON_MODES.pulse;
    popInk(mode.en, 0, y, 17, col); popInk(mode.jp, 0, y + 17, 12, "#fff", 0.3);
  } else {
    popInk("STREAK", 0, y, 15, "#fff"); popInk("れんぞく", 0, y + 16, 12, "#dcffe6", 0.3);
  }
  if (comboTimer > 0) {
    const w = 84, pct = clamp(comboTimer / COMBO_CONFIG.decaySeconds, 0, 1);
    y += 29;
    ctx.fillStyle = POP_EDGE; roundRect(-w/2 - 2, y - 2, w + 4, 9, 4.5); ctx.fill();
    ctx.fillStyle = col; if (pct > 0.04) { roundRect(-w/2, y, w*pct, 5, 2.5); ctx.fill(); }
  }
  ctx.restore();
}
