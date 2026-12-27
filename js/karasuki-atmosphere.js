
/* ═══════════════════════════════════════════════════════════
   KARASUKI — ATMOSPHERE ENGINE  (rev 2)
   The air: fog, motes, fireflies, each room's own secret, and the hush. What
   falls (leaves, petals, snow) is js/karasuki-air.js; what each cleared game
   wakes is js/karasuki-steps.js. All of it is drawn on one canvas behind Booha.
   Data: js/karasuki-atmos-data.js  (window.KARASUKI_ATMOS)

   rev 2 fixes a sprite-cache bug in rev 1: the cache key included
   the draw size, which varies continuously per particle per frame,
   so every mote minted a fresh offscreen canvas every frame
   (~3,700/sec on desktop) and the Map never evicted. Sprites are
   now baked once per colour at a reference radius and scaled at
   draw time. Fog and cloud no longer rebuild gradients per frame.

   Public API:
     KarasukiAtmos.init(stageEl)
     KarasukiAtmos.setRoom(roomId)
     KarasukiAtmos.refreshVitality()
   Dev:
     b_4120()   toggle the performance readout
   ═══════════════════════════════════════════════════════════ */

window.KarasukiAtmos = (() => {
  'use strict';

  const CFG = window.KARASUKI_ATMOS;
  if (!CFG) { console.warn('[atmos] KARASUKI_ATMOS missing — atmosphere disabled.');
    return { init(){}, setRoom(){}, refreshVitality(){} }; }

  const WORLD_W = 1536;
  const WORLD_H = 1024;

  /* How finely the atmosphere is painted. 1 = 1536x1024. Nearly everything
     here is soft light, so a slow device paints 0.6 of that each way, about a
     third of the work, and half as many motes and flies. All nine steps stay. */
  const slow = () => !!(renderPolicy && renderPolicy.isLow && renderPolicy.isLow());
  const fineness = () => (slow() ? 0.6 : 1);

  const IS_PHONE = ('ontouchstart' in window || navigator.maxTouchPoints > 0) && window.innerWidth < 768;
  const REDUCED  = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const STEPS = window.KarasukiSteps || null;
  const stepsOn = () => !!(STEPS && room && STEPS.has(roomId));
  let stepsBar = null;

  let canvas = null, ctx = null, rafId = 0, running = false, renderPolicy = null;
  let roomId = null, room = null, air = null;

  const S = {
    vit: 0,                  // how awake the forest is, 0 to 1: this week's cleared games
    wind: 0.24, windTarget: 0.24, gust: 0, hush: 0,
    camX: 0, camY: 0
  };

  /* ═══════════════ vitality ═══════════════ */
  function readSave() {
    try {
      return (window.BoohaAdventure && BoohaAdventure.save)
        ? BoohaAdventure.save.load()
        : null;
    } catch (_) { return null; }
  }
   
  function computeVitality() {
    const d = readSave(), rules = window.BoohaWeekRules;
    const games = d && rules ? rules.bestCleared(d) : 0;      // one light for each game with a star
    if (STEPS) STEPS.setGames(games);
    S.vit = STEPS ? STEPS.vitality(STEPS.count(games)) : Math.min(1, games / 9);
    return games;
  }

  /* ═══════════════ sprite cache ═══════════════
     Keyed by COLOUR + PROFILE only — never by size.
     Baked once at REF_R and scaled by drawImage at draw time,
     so the cache tops out at roughly two entries per colour.  */
  const REF_R   = 96;
  const sprites = new Map();

  function sprite(col, kind) {
    const key = col[0] + ',' + col[1] + ',' + col[2] + '|' + kind;
    let c = sprites.get(key);
    if (c) return c;
    const s = REF_R * 2;
    c = document.createElement('canvas');
    c.width = c.height = s;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(REF_R, REF_R, 0, REF_R, REF_R, REF_R);
    if (kind === 'soft') {                       // fog / cloud: gentler falloff
      grd.addColorStop(0,    `rgba(${col[0]},${col[1]},${col[2]},1)`);
      grd.addColorStop(0.55, `rgba(${col[0]},${col[1]},${col[2]},0.45)`);
      grd.addColorStop(1,    `rgba(${col[0]},${col[1]},${col[2]},0)`);
    } else {                                     // glow: tight hot core
      grd.addColorStop(0,    `rgba(${col[0]},${col[1]},${col[2]},1)`);
      grd.addColorStop(0.35, `rgba(${col[0]},${col[1]},${col[2]},0.42)`);
      grd.addColorStop(1,    `rgba(${col[0]},${col[1]},${col[2]},0)`);
    }
    g.fillStyle = grd; g.fillRect(0, 0, s, s);
    sprites.set(key, c);
    return c;
  }

  function blit(x, y, col, size, alpha) {
    if (alpha <= 0.004 || size <= 0) return;
    ctx.globalAlpha = alpha > 1 ? 1 : alpha;
    ctx.drawImage(sprite(col, 'glow'), x - size, y - size, size * 2, size * 2);
    ctx.globalAlpha = 1;
  }
  function blitEllipse(cx, cy, rx, ry, col, alpha) {
    if (alpha <= 0.004 || rx <= 0 || ry <= 0) return;
    ctx.globalAlpha = alpha > 1 ? 1 : alpha;
    ctx.drawImage(sprite(col, 'soft'), cx - rx, cy - ry, rx * 2, ry * 2);
    ctx.globalAlpha = 1;
  }

  /* ═══════════════ particles ═══════════════ */
  let parts = [];
  // Seasonal rooms: asked once, like the room art, so the two always agree.
  const SEASONAL = (() => {
    try { return !!(window.BoohaSeasonalBackgrounds && window.BoohaSeasonalBackgrounds.activeLook()); }
    catch (_) { return false; }
  })();
  const PRESET_SWAP = (SEASONAL && CFG.seasonal && CFG.seasonal.presetSwap) || {};
  function preset() { return CFG.presets[PRESET_SWAP[room.preset] || room.preset] || CFG.presets.dust; }
  function targetCount() {
    const base = IS_PHONE ? 10 + S.vit * 74 : 14 + S.vit * 108;
    return Math.floor(base * preset().dens * (slow() ? 0.5 : 1));
  }
  function depthAt(y) { return 0.45 + (y / WORLD_H) * 0.95; }
  function newPart(fromEdge) {
    const p = preset();
    const y = fromEdge ? (p.rise ? WORLD_H + 12 : -12) : Math.random() * WORLD_H;
    return {
      x: Math.random() * (WORLD_W + 160) - 80, y,
      r: p.size[0] + Math.random() * (p.size[1] - p.size[0]),
      col: p.cols[(Math.random() * p.cols.length) | 0],
      vy: (p.rise ? -1 : 1) * (p.fall * 0.5 + Math.random() * p.fall * 0.5),
      phase: Math.random() * 6.283,
      a: 0, aMax: 0.30 + Math.random() * 0.55,
      mem: false, mt: 0
    };
  }
  // Glowing motes are drawn here; anything that falls has its own file.
  function reseed() {
    const p = preset();
    parts = []; air = p.falls && window.KarasukiAir ? window.KarasukiAir.make(p.falls, p.cols) : null;
    if (p.falls) return;
    const n = targetCount(); for (let i = 0; i < n; i++) parts.push(newPart(false)); }

  function updateParts(dt) {
    const p = preset(), want = targetCount();
    if (p.falls) {
      if (air) { air.count(Math.round(want * (IS_PHONE ? 0.8 : 1))); air.update(dt, { wind: S.wind + S.gust, hush: S.hush, booha: STEPS && STEPS.booha(), lights: STEPS && STEPS.lights() }); }
      return;
    }
    if (parts.length < want) for (let i = parts.length; i < want; i++) parts.push(newPart(true));
    if (parts.length > want) parts.length = want;
    const windNow = (S.wind + S.gust) * 40, damp = 1 - S.hush * 0.7;
    const lx = room.pathLight[0], ly = room.pathLight[1];
    const memOn = S.vit >= CFG.thresholds.life;
    for (const q of parts) {
      if (memOn && !q.mem && Math.random() < 0.00035 * dt * 60) { q.mem = true; q.mt = 0; }
      if (q.mem) {
        q.mt += dt;
        const dx = lx - q.x, dy = ly - q.y, d = Math.hypot(dx, dy) || 1;
        q.x += (dx / d) * 52 * dt; q.y += (dy / d) * 52 * dt;
        q.a = Math.max(0, q.aMax * (1 - q.mt / 5.5));
        if (d < 30 || q.mt > 5.5) Object.assign(q, newPart(true));
        continue;
      }
      const dep = depthAt(q.y);
      q.phase += dt * 1.2 * damp;
      q.y += q.vy * dep * dt * damp;
      q.x += (Math.sin(q.phase) * p.sway * 0.02 + windNow * 0.02) * damp * 60 * dt * dep;
      if (q.a < q.aMax) q.a = Math.min(q.aMax, q.a + dt * 0.8);
      if (p.rise) { if (q.y < -24) Object.assign(q, newPart(true)); }
      else        { if (q.y > WORLD_H + 24) Object.assign(q, newPart(true)); }
      if (q.x < -90) q.x = WORLD_W + 80;
      if (q.x > WORLD_W + 90) q.x = -80;
    }
  }
  function drawParts() {
    const bright = 0.34 + S.vit * 0.66;
    if (air) { air.draw(ctx, 0.75 + S.vit * 0.25); return; }
    for (const q of parts) {
      const a = q.a * bright * (1 - S.hush * 0.5);
      if (a <= 0.01) continue;
      const r = q.r * depthAt(q.y), col = q.mem ? [236, 240, 225] : q.col;
      blit(q.x, q.y, col, r * 3, a * 0.32);      // a small spark in a faint haze
      blit(q.x, q.y, col, r * 1.15, a);
    }
  }

  /* ═══════════════ fireflies ═══════════════ */
  let flies = [];
  function initFlies() {
    flies = [];
    const per = IS_PHONE ? 5 : 7;
    for (const z of (room.flyZones || [])) {
      for (let i = 0; i < per; i++) {
        const key = room.flyPalette[(Math.random() * room.flyPalette.length) | 0];
        flies.push({
          x: z[0] + Math.random() * z[2], y: z[1] + Math.random() * z[3],
          col: CFG.flyColors[key] || CFG.flyColors.teal,
          blink: Math.random() * 6.283, sp: 0.3 + Math.random() * 0.5,
          drift: Math.random() * 6.283
        });
      }
    }
  }
  function drawFlies(dt) {
    if (S.vit < CFG.thresholds.flies) return;
    const ramp = Math.min(1, (S.vit - CFG.thresholds.flies) / 0.25);
    const few = slow();
    for (let i = 0; i < flies.length; i += few ? 2 : 1) {
      const f = flies[i];
      f.drift += dt * 0.4; f.blink += dt * (0.6 + f.sp);
      f.x += Math.cos(f.drift) * 7 * dt + (S.wind + S.gust) * 10 * dt;
      f.y += Math.sin(f.drift * 0.7) * 5 * dt;
      const pulse = Math.sin(f.blink) * 0.5 + 0.5;
      blit(f.x, f.y, f.col, (2 + pulse * 2.4) * 4, pulse * pulse * 0.95 * ramp);
    }
  }

  /* ═══════════════ fog / cloud / breath ═══════════════ */
  const FOG_COL = [190, 208, 214], CLOUD_COL = [0, 0, 0];
  const fogBands = [
    { x: 0.10, y: 0.30, sp: 0.008, rx: 0.60, ry: 0.10 },
    { x: 0.60, y: 0.24, sp: 0.005, rx: 0.50, ry: 0.08 },
    { x: 0.30, y: 0.56, sp: 0.011, rx: 0.55, ry: 0.13 }
  ];
  function drawFog(dt) {
    const amt = room.fog || 0; if (amt <= 0) return;
    for (const f of fogBands) {
      f.x += dt * f.sp * (1 + (S.wind + S.gust));
      if (f.x > 1.5) f.x = -0.6;
      blitEllipse(f.x * WORLD_W, f.y * WORLD_H, WORLD_W * f.rx, WORLD_H * f.ry, FOG_COL, 0.085 * amt);
    }
  }
  const cloud = { x: -0.5 };
  function drawCloud(dt) {
    const amt = room.cloud || 0; if (amt <= 0) return;
    cloud.x += dt * 0.016; if (cloud.x > 1.5) cloud.x = -0.6 - Math.random();
    blitEllipse(cloud.x * WORLD_W, WORLD_H * 0.42, WORLD_W * 0.6, WORLD_H * 0.55, CLOUD_COL, 0.26 * amt);
  }
  function drawBreath(now) {
    const pulse = Math.sin(now * 0.0006) * 0.5 + 0.5;
    blit(room.pathLight[0], room.pathLight[1], [214, 228, 238], 560,
         (0.030 + pulse * 0.040) * (0.35 + S.vit * 0.9));
  }
  // For the steps: a soft light, or a soft dark, of any shape.
  function stepLight(x, y, col, rx, ry, alpha) {
    if (alpha <= 0.004 || rx <= 0 || ry <= 0) return;
    ctx.globalAlpha = alpha > 1 ? 1 : alpha;
    ctx.drawImage(sprite(col, 'glow'), x - rx, y - ry, rx * 2, ry * 2);
    ctx.globalAlpha = 1;
  }
  function drawSteps(dt) {
    if (!stepsOn()) return;
    // Fixed to the picture: the slow camera drift must not pull lights off faces.
    ctx.save(); ctx.translate(-S.camX, -S.camY);
    STEPS.draw(ctx, dt, stepLight);
    ctx.restore();
  }
  function drawHush() {
    if (S.hush <= 0.01) return;
    ctx.fillStyle = `rgba(4,8,14,${S.hush * 0.20})`;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }

  /* ═══════════════ rare events ═══════════════ */
  let active = null;
  const sched = { timer: 6 };

  function pick() {
    const a = stepsOn() ? STEPS.events(room) : {}, keys = Object.keys(a);
    if (!keys.length) return null;
    let t = 0; for (const k of keys) t += a[k];
    let r = Math.random() * t;
    for (const k of keys) { r -= a[k]; if (r <= 0) return k; }
    return keys[0];
  }
  function fire(name) {
    if (name === 'hush') { hushStage = 1; hushT = 0; return; }
    if (!active && name === 'signature') active = makeSignature(room.signature);
  }
  function updateSched(dt) {
    if (active) return;
    sched.timer -= dt;
    if (sched.timer <= 0) { const p = pick(); if (p) fire(p); sched.timer = 9 + Math.random() * 13; }
  }

  /* ═══════════════ silence beat ═══════════════ */
  let hushStage = 0, hushT = 0;
  function updateHush(dt) {
    if (hushStage === 0) { S.hush += (0 - S.hush) * Math.min(1, dt * 3); return; }
    hushT += dt;
    if (hushStage === 1) { S.hush = Math.min(1, S.hush + dt * 2.5); if (hushT > 2.6) hushStage = 2; }
    else if (hushStage === 2) { if (hushT > 3.4) hushStage = 3; }
    else { S.hush = Math.max(0, S.hush - dt * 0.5); if (S.hush <= 0.01) hushStage = 0; }
  }

  /* ═══════════════ signature events ═══════════════ */
  function makeSignature(s) {
    switch (s.type) {
      case 'glowPulse': return new SigGlow(s);
      case 'wisp':      return new SigWisp(s);
      case 'sparkle':   return new SigSparkle(s);
      case 'emberRise': return new SigEmber(s);
      case 'sway':      return new SigSway(s);
      default:          return null;
    }
  }
  function SigGlow(s) { this.s = s; this.life = 0; this.dur = 4.2; }
  SigGlow.prototype.update = function (dt) { this.life += dt; if (this.life > this.dur) active = null; };
  SigGlow.prototype.draw = function () {
    const env = Math.sin(Math.min(1, this.life / this.dur) * Math.PI);
    const fl  = 0.55 + 0.45 * Math.sin(this.life * 7.5);
    for (const p of this.s.points) blit(p[0], p[1], this.s.color, this.s.radius, env * fl * 0.62);
  };

  function SigWisp(s) { this.s = s; this.life = 0; this.dur = 5.4; }
  SigWisp.prototype.update = function (dt) { this.life += dt; if (this.life > this.dur) active = null; };
  SigWisp.prototype.draw = function () {
    const t = Math.min(1, this.life / this.dur), e = t * t * (3 - 2 * t);
    const x = this.s.from[0] + (this.s.to[0] - this.s.from[0]) * e;
    const y = this.s.from[1] + (this.s.to[1] - this.s.from[1]) * e + Math.sin(this.life * 2.4) * 8;
    const a = Math.sin(t * Math.PI);
    blit(x, y, this.s.color, 30, a * 0.85);
    blit(x, y, [255, 255, 255], 9, a * 0.55);
  };

  function SigSparkle(s) {
    this.s = s; this.life = 0; this.dur = 3.0;
    this.bits = Array.from({ length: 16 }, () => ({
      a: Math.random() * 6.283, sp: 18 + Math.random() * 46, r: 1 + Math.random() * 2
    }));
  }
  SigSparkle.prototype.update = function (dt) { this.life += dt; if (this.life > this.dur) active = null; };
  SigSparkle.prototype.draw = function () {
    const t = this.life / this.dur;
    for (const b of this.bits) {
      const d = b.sp * this.life;
      blit(this.s.at[0] + Math.cos(b.a) * d,
           this.s.at[1] + Math.sin(b.a) * d * 0.7 + this.life * 13,
           this.s.color, b.r * 5, Math.max(0, 1 - t) * 0.75);
    }
  };

  function SigEmber(s) { this.s = s; this.life = 0; this.dur = 5.0; this.wob = Math.random() * 6.283; }
  SigEmber.prototype.update = function (dt) { this.life += dt; if (this.life > this.dur) active = null; };
  SigEmber.prototype.draw = function () {
    const t = this.life / this.dur;
    const x = this.s.at[0] + Math.sin(this.life * 1.7 + this.wob) * 26;
    const y = this.s.at[1] - t * WORLD_H * 0.26;
    const a = Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.95;
    blit(x, y, this.s.color, 18, a);
    blit(x, y, [255, 236, 190], 6, a * 0.9);
  };

  function SigSway(s) {
    this.s = s; this.life = 0; this.dur = 4.0;
    S.gust = 1.0; S.windTarget = Math.min(0.95, S.wind + 0.5);
  }
  SigSway.prototype.update = function (dt) { this.life += dt; if (this.life > this.dur) active = null; };
  SigSway.prototype.draw = function () {
    const env = Math.sin(Math.min(1, this.life / this.dur) * Math.PI);
    for (let i = 0; i < 7; i++) {
      blit(this.s.at[0] + (i / 6) * this.s.spread + Math.sin(this.life * 3.1 + i) * 8,
           this.s.at[1] + Math.sin(this.life * 2.4 + i * 0.7) * 6,
           [220, 226, 214], 20, env * 0.20);
    }
  };

  /* ═══════════════ dev readout — b_4120() ═══════════════ */
  let statsEl = null, fps = 0, fAcc = 0, fCount = 0;
  function toggleStats() {
    if (statsEl) { statsEl.remove(); statsEl = null; return; }
    statsEl = document.createElement('div');
    statsEl.style.cssText = 'position:fixed;left:14px;top:14px;z-index:9999;background:rgba(0,0,0,.82);' +
      'color:#8fe3c0;font:700 11px/1.7 monospace;padding:8px 12px;border-radius:8px;' +
      'border:1px solid rgba(143,227,192,.3);pointer-events:none;letter-spacing:.05em;';
    document.body.appendChild(statsEl);
  }
  function updateStats(dt) {
    if (!statsEl) return;
    fAcc += dt; fCount++;
    if (fAcc >= 0.5) { fps = fCount / fAcc; fAcc = 0; fCount = 0; }
    statsEl.textContent =
      `${fps.toFixed(0)} fps   ${roomId || '—'}\n` +
      `vitality ${(S.vit * 100).toFixed(0)}%  \n` +
      `motes ${air ? air.pieces.length + ' ' + air.kind : parts.length}   flies ${flies.length}   sprites ${sprites.size}\n` +
       
      `event ${active ? 'running' : 'in ' + Math.max(0, sched.timer).toFixed(0) + 's'}`;
    statsEl.style.whiteSpace = 'pre';
  }

  /* ═══════════════ loop ═══════════════ */
  let last = 0;
  function frame(now) {
    if (!running) return;
    // A wiped canvas is painted once whatever the policy says: behind a popup it rests,
    // and on a slow device its turn may not have come.
    if (!wiped && renderPolicy && renderPolicy.isBlocked && renderPolicy.isBlocked()) {
      rafId = requestAnimationFrame(frame);
      return;
    }
    if (!wiped && renderPolicy && renderPolicy.shouldRender && !renderPolicy.shouldRender(now)) {
      rafId = requestAnimationFrame(frame);
      return;
    }
    if (fineness() !== painted) sizeCanvas();
    wiped = false;
    const dt = Math.min(0.06, (now - (last || now)) / 1000);
    last = now;

    S.windTarget += (0.22 + Math.sin(now * 0.0002) * 0.12 - S.windTarget) * 0.02;
    S.wind += (S.windTarget - S.wind) * Math.min(1, dt * 2);
    S.gust *= Math.pow(0.35, dt);

    updateHush(dt);
    updateParts(dt);
    updateSched(dt);
    if (active && active.update) active.update(dt);

    if (!REDUCED) { S.camX = Math.sin(now * 0.00013) * 2.6; S.camY = Math.cos(now * 0.00017) * 2.0; }

    ctx.clearRect(0, 0, WORLD_W, WORLD_H);
    ctx.save();
    ctx.translate(S.camX, S.camY);
    drawCloud(dt);
    drawFog(dt);
    drawBreath(now);
    drawSteps(dt);
    drawParts();
    drawFlies(dt);
    if (active && active.draw) active.draw();
    drawHush();
    ctx.restore();

    updateStats(dt);
    rafId = requestAnimationFrame(frame);
  }

  /* ═══════════════ public ═══════════════ */
  let painted = 1, wiped = false;
  function sizeCanvas() {
    canvas.style.width  = WORLD_W + 'px';
    canvas.style.height = WORLD_H + 'px';
    const k = painted = fineness();
    canvas.width  = Math.round(WORLD_W * k);
    canvas.height = Math.round(WORLD_H * k);
    ctx.setTransform(k, 0, 0, k, 0, 0);
  }

  function init(stageEl) {
    if (!stageEl || canvas) return;
    canvas = document.createElement('canvas');
    canvas.id = 'kara-atmos';
    canvas.style.cssText = 'position:absolute;inset:0;z-index:5;pointer-events:none;';
    const contentCanvas = stageEl.querySelector('#kara-canvas');
    if (contentCanvas) stageEl.insertBefore(canvas, contentCanvas);
    else stageEl.appendChild(canvas);
    ctx = canvas.getContext('2d');
    sizeCanvas();
    window.addEventListener('resize', () => { sizeCanvas(); wiped = true; });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { running = false; cancelAnimationFrame(rafId); }
      else if (room && !running) { running = true; last = 0; rafId = requestAnimationFrame(frame); }
    });
    Object.defineProperty(window, 'b_4120', {
      value: toggleStats, writable: false, configurable: false, enumerable: false
    });
  }

  function setRoom(id) {
    if (!canvas) return;
    const r = CFG.rooms[id];
    if (!r) {
      running = false; cancelAnimationFrame(rafId);
      if (ctx) ctx.clearRect(0, 0, WORLD_W, WORLD_H);
      roomId = id; room = null; return;
    }
    roomId = id; room = r;
    active = null; sched.timer = 6; hushStage = 0; S.hush = 0;
    const games = computeVitality();
    if (stepsOn()) STEPS.enter(roomId, games);
    if (STEPS && STEPS.preview) {
      if (!stepsBar) stepsBar = STEPS.bar(roomId, () => { computeVitality(); reseed(); stepsBar(roomId); });
      if (stepsOn()) computeVitality();
      stepsBar(roomId);
    }
    initFlies();
    reseed();
    if (!running) { running = true; last = 0; rafId = requestAnimationFrame(frame); }
  }

  function refreshVitality() { if (room) { computeVitality(); reseed(); } }

  function setRenderPolicy(policy) { renderPolicy = policy || null; }

  return { init, setRoom, refreshVitality, setRenderPolicy };
})();
