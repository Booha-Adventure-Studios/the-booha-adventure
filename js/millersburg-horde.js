/* ============================================================
   Millersburg horde
   js/millersburg-horde.js

   The top-down fight after a scarecrow encounter. October (the player)
   stands in the arena, fires on her own at the nearest scarecrow, and the
   student moves her (drag anywhere, or arrow keys). One touch from a
   scarecrow and the run is over. Survive until dawn (60 seconds) to win.

   Booha (Pass 7): every scarecrow October takes down fills the Booha
   meter (it starts part full: 4% per power level). When it is full the
   page shows the BOOHA button; summon() sends Booha, in the student's
   weekly skin, flying round the arena for 5 seconds, smashing every
   scarecrow he touches. Then the meter fills again.

   Zaps: each shot has its own color, size and wiggle, with a short trail,
   and hits pop. These are looks only: the wiggle is drawn, not simulated,
   and uses Math.random, so the seeded fight (tests/millersburg-horde) plays
   the same as before.

   Simulation and drawing only; the page owns the canvas, input and HUD.
   The world is 900 x 600 on a landscape screen and 600 x 900 on a
   portrait one: the arena turns 90 degrees instead of being cropped.

   Waves: every 11 seconds a ring of scarecrows closes in from all sides
   (8, then 11, 14, 17, 20), so standing still is not enough.

   Art (Pass 4): arena and sprites are passed to draw(); until they load,
   gray-box shapes stand in. Kinds:
     town, farm, corn   ordinary scarecrows (corn are fast, farm are tough)
     groundskeeper      big and slow, takes many hits, from 25 seconds on
   ============================================================ */
(function (root) {
  'use strict';

  const DURATION_MS = 60000;
  const GRACE_MS = 1500;
  const LANDSCAPE = { width: 900, height: 600 };
  const PORTRAIT = { width: 600, height: 900 };
  const MAX_SCARECROWS = 70;
  const MAX_BULLETS = 120;
  const PLAYER_R = 16;
  const PLAYER_DRAW = 3.2;        // October drawn at PLAYER_R x this (her art is tall and narrow)
  const PLAYER_SPEED = 260;
  const HELPER_MS = 5000;         // how long Booha stays
  const HELPER_SPEED = 560;
  const HELPER_R = 30;            // Booha's smashing reach
  const HELPER_DRAW = 2.6;        // Booha drawn at HELPER_R x this
  const CHARGE_KILLS = 14;        // takedowns from empty to a full meter
  const START_CHARGE_PER_POWER = 0.04;
  const CLOSE_GAP = 46;           // a scarecrow this near is a "watch out"
  const ZAP_COLORS = ['#ffb347', '#ff6fb1', '#4fd1c5', '#c58cff', '#9be36b', '#ffe66d'];
  const MAX_POPS = 60;
  const BULLET_R = 4;
  const SPREAD = 0.2;
  const TOUCH_LENIENCY = 5;
  const WAVE_MS = 11000;
  const WAVE_BASE = 8;
  const WAVE_GROWTH = 3;

  const KINDS = {
    town: { r: 15, hp: 1, speed: 1.0, color: '#c9a640' },
    farm: { r: 16, hp: 2, speed: 0.85, color: '#5b78a8' },
    corn: { r: 14, hp: 1, speed: 1.3, color: '#b8743a' },
    groundskeeper: { r: 23, hp: 7, speed: 0.62, color: '#8e2f22' }
  };
  const AREA_MIX = {
    town: ['town', 'town', 'town', 'farm', 'corn'],
    farm: ['farm', 'farm', 'farm', 'town', 'corn'],
    corn: ['corn', 'corn', 'corn', 'farm', 'town']
  };

  function worldFor(portrait) {
    return Object.assign({}, portrait ? PORTRAIT : LANDSCAPE);
  }

  function lerp(a, b, t) { return a + (b - a) * Math.max(0, Math.min(1, t)); }

  // options: { width, height, weapon, area, rng, keeperFromMs, keeperEveryMs }
  // keeper*: when the groundskeeper starts coming and how often (a fight
  // started from a groundskeeper wanderer brings him sooner).
  function createHorde(options) {
    const opts = options || {};
    const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    const world = { width: opts.width || LANDSCAPE.width, height: opts.height || LANDSCAPE.height };
    const weapon = Object.assign({ fireMs: 620, shots: 1, pierce: 0, bulletSpeed: 520, power: 0 }, opts.weapon || {});
    const mix = AREA_MIX[opts.area] || AREA_MIX.town;
    const keeperFromMs = Number.isFinite(opts.keeperFromMs) ? opts.keeperFromMs : 25000;
    const keeperEveryMs = Number.isFinite(opts.keeperEveryMs) ? opts.keeperEveryMs : 12000;

    const state = {
      world,
      weapon,
      timeMs: 0,
      status: 'playing', // playing | caught | dawn
      kills: 0,
      player: { x: world.width / 2, y: world.height / 2, r: PLAYER_R },
      helper: {
        charge: Math.min(0.6, weapon.power * START_CHARGE_PER_POWER),
        active: false, msLeft: 0, x: 0, y: 0, face: 1, trail: []
      },
      pops: [],
      wasClose: false,
      scarecrows: [],
      bullets: [],
      sinceShot: 0,
      sinceSpawn: 0,
      sinceKeeper: 0,
      sinceWave: 0,
      waves: 0,
      events: [],
      nextId: 1
    };

    function spawnInterval() {
      return lerp(850, 230, state.timeMs / DURATION_MS);
    }
    function baseSpeed() {
      return lerp(58, 112, state.timeMs / DURATION_MS);
    }

    // A scarecrow steps in from a random edge, never right on top of October.
    function spawn(kindName) {
      if (state.scarecrows.length >= MAX_SCARECROWS) return null;
      const kind = KINDS[kindName];
      const b = state.player;
      let x = 0;
      let y = 0;
      for (let tries = 0; tries < 6; tries++) {
        const edge = Math.floor(rng() * 4);
        const t = rng();
        x = edge === 0 ? -kind.r : edge === 1 ? world.width + kind.r : t * world.width;
        y = edge === 2 ? -kind.r : edge === 3 ? world.height + kind.r : t * world.height;
        if (edge < 2) y = t * world.height;
        if (Math.hypot(x - b.x, y - b.y) > 160) break;
      }
      const s = {
        id: state.nextId++, kind: kindName, x, y, r: kind.r, hp: kind.hp, maxHp: kind.hp,
        speed: kind.speed, wobble: rng() * Math.PI * 2, hitFlash: 0
      };
      state.scarecrows.push(s);
      return s;
    }

    // A wave: scarecrows step in from every side at once, so standing still
    // stops working and October has to find a gap.
    function spawnRing(count) {
      const cx = world.width / 2;
      const cy = world.height / 2;
      const radius = Math.hypot(world.width, world.height) / 2 + 20;
      const start = rng() * Math.PI * 2;
      for (let i = 0; i < count; i++) {
        if (state.scarecrows.length >= MAX_SCARECROWS) break;
        const kindName = mix[Math.floor(rng() * mix.length)];
        const kind = KINDS[kindName];
        const a = start + (i / count) * Math.PI * 2;
        state.scarecrows.push({
          id: state.nextId++, kind: kindName,
          x: cx + Math.cos(a) * radius, y: cy + Math.sin(a) * radius,
          r: kind.r, hp: kind.hp, maxHp: kind.hp, speed: kind.speed, wobble: rng() * Math.PI * 2, hitFlash: 0
        });
      }
      state.waves++;
      state.events.push('wave');
    }

    function nearest() {
      const b = state.player;
      let best = null;
      let bestD = Infinity;
      state.scarecrows.forEach(s => {
        const d = Math.hypot(s.x - b.x, s.y - b.y);
        if (d < bestD) { best = s; bestD = d; }
      });
      return best;
    }

    function fire() {
      const target = nearest();
      if (!target) return false;
      const b = state.player;
      const aim = Math.atan2(target.y - b.y, target.x - b.x);
      for (let i = 0; i < weapon.shots; i++) {
        if (state.bullets.length >= MAX_BULLETS) break;
        const angle = aim + (i - (weapon.shots - 1) / 2) * SPREAD;
        state.bullets.push({
          x: b.x, y: b.y, r: BULLET_R,
          vx: Math.cos(angle) * weapon.bulletSpeed, vy: Math.sin(angle) * weapon.bulletSpeed,
          pierce: weapon.pierce, hit: [],
          // Looks only (see the note at the top).
          color: ZAP_COLORS[Math.floor(Math.random() * ZAP_COLORS.length)],
          size: 0.8 + Math.random() * 0.7,
          wiggle: 2 + Math.random() * 5,
          phase: Math.random() * Math.PI * 2,
          age: 0
        });
      }
      state.events.push('shot');
      return true;
    }

    // input: { targetX, targetY } (move toward a point) or { dx, dy } (-1..1), or null.
    function movePlayer(dt, input) {
      const b = state.player;
      let vx = 0;
      let vy = 0;
      if (input && Number.isFinite(input.targetX) && Number.isFinite(input.targetY)) {
        const dx = input.targetX - b.x;
        const dy = input.targetY - b.y;
        const d = Math.hypot(dx, dy);
        if (d > 4) { vx = dx / d; vy = dy / d; }
        const step = Math.min(d, PLAYER_SPEED * dt);
        b.x += vx * step;
        b.y += vy * step;
      } else if (input && (input.dx || input.dy)) {
        const d = Math.hypot(input.dx, input.dy) || 1;
        b.x += (input.dx / d) * PLAYER_SPEED * dt;
        b.y += (input.dy / d) * PLAYER_SPEED * dt;
      }
      b.x = Math.max(b.r, Math.min(world.width - b.r, b.x));
      b.y = Math.max(b.r, Math.min(world.height - b.r, b.y));
    }

    // Advance the fight by dtMs. Long frames are cut into small steps so a
    // slow iPad frame cannot let a scarecrow jump through October.
    function step(dtMs, input) {
      if (state.status !== 'playing') return state;
      if (state.events.length > 100) state.events.splice(0, state.events.length - 100);
      let left = Math.max(0, Math.min(250, Number(dtMs) || 0));
      while (left > 0 && state.status === 'playing') {
        const slice = Math.min(left, 20);
        tick(slice, input);
        left -= slice;
      }
      return state;
    }

    function tick(ms, input) {
      const dt = ms / 1000;
      state.timeMs += ms;
      movePlayer(dt, input);

      if (state.timeMs >= GRACE_MS) {
        state.sinceSpawn += ms;
        while (state.sinceSpawn >= spawnInterval()) {
          state.sinceSpawn -= spawnInterval();
          spawn(mix[Math.floor(rng() * mix.length)]);
        }
        state.sinceWave += ms;
        if (state.sinceWave >= WAVE_MS) {
          state.sinceWave = 0;
          spawnRing(WAVE_BASE + WAVE_GROWTH * state.waves);
        }
        if (state.timeMs >= keeperFromMs) {
          state.sinceKeeper += ms;
          if (state.sinceKeeper >= keeperEveryMs) { state.sinceKeeper = 0; spawn('groundskeeper'); }
        }
      }

      state.sinceShot += ms;
      if (state.sinceShot >= weapon.fireMs && fire()) state.sinceShot = 0;

      const b = state.player;
      const speed = baseSpeed();
      state.scarecrows.forEach(s => {
        const dx = b.x - s.x;
        const dy = b.y - s.y;
        const d = Math.hypot(dx, dy) || 1;
        s.wobble += dt * 3;
        const sway = Math.sin(s.wobble) * 0.35;
        const ux = dx / d;
        const uy = dy / d;
        s.x += (ux - uy * sway) * speed * s.speed * dt;
        s.y += (uy + ux * sway) * speed * s.speed * dt;
        if (s.hitFlash > 0) s.hitFlash -= ms;
      });

      state.bullets.forEach(bl => { bl.x += bl.vx * dt; bl.y += bl.vy * dt; bl.age += ms; });
      state.bullets.forEach(bl => {
        if (bl.dead) return;
        for (const s of state.scarecrows) {
          if (s.dead || bl.hit.includes(s.id)) continue;
          if (Math.hypot(s.x - bl.x, s.y - bl.y) < s.r + bl.r) {
            bl.hit.push(s.id);
            s.hp -= 1;
            s.hitFlash = 90;
            pop(s.x, s.y, bl.color, s.hp <= 0);
            if (s.hp <= 0) { s.dead = true; state.kills++; state.events.push('down'); charge(); }
            else state.events.push('hit');
            if (bl.pierce > 0) bl.pierce--;
            else { bl.dead = true; break; }
          }
        }
      });
      const m = 30;
      state.bullets = state.bullets.filter(bl => !bl.dead &&
        bl.x > -m && bl.y > -m && bl.x < world.width + m && bl.y < world.height + m);
      state.scarecrows = state.scarecrows.filter(s => !s.dead);
      helperTick(ms, dt);
      state.pops.forEach(pp => { pp.age += ms; });
      state.pops = state.pops.filter(pp => pp.age < pp.life);

      // "Watch out": once each time a scarecrow comes close.
      const close = state.scarecrows.some(s => Math.hypot(s.x - b.x, s.y - b.y) - s.r - b.r < CLOSE_GAP);
      if (close && !state.wasClose) state.events.push('close');
      state.wasClose = close;

      if (state.scarecrows.some(s => Math.hypot(s.x - b.x, s.y - b.y) < s.r + b.r - TOUCH_LENIENCY)) {
        state.status = 'caught';
        return;
      }
      if (state.timeMs >= DURATION_MS) state.status = 'dawn';
    }

    function pop(x, y, color, big) {
      if (state.pops.length >= MAX_POPS) state.pops.shift();
      state.pops.push({ x, y, color: color || ZAP_COLORS[0], age: 0, life: big ? 420 : 260, big: !!big,
        spin: Math.random() * Math.PI * 2 });
    }

    // A takedown by October fills the Booha meter (not while he is out).
    function charge() {
      const hp = state.helper;
      if (hp.active || hp.charge >= 1) return;
      hp.charge = Math.min(1, hp.charge + 1 / CHARGE_KILLS);
      if (hp.charge >= 1) state.events.push('boohaReady');
    }

    // Send Booha in. Returns false unless the meter is full.
    function summon() {
      const hp = state.helper;
      if (state.status !== 'playing' || hp.active || hp.charge < 1) return false;
      hp.active = true;
      hp.charge = 0;
      hp.msLeft = HELPER_MS;
      hp.x = state.player.x;
      hp.y = state.player.y - 30;
      hp.trail = [];
      state.events.push('summon');
      return true;
    }

    function helperTick(ms, dt) {
      const hp = state.helper;
      if (!hp.active) return;
      hp.msLeft -= ms;
      // Fly at the nearest scarecrow; with none left, circle October.
      let tx = state.player.x + Math.cos(state.timeMs / 300) * 90;
      let ty = state.player.y + Math.sin(state.timeMs / 300) * 90;
      let bestD = Infinity;
      state.scarecrows.forEach(sc => {
        const d = Math.hypot(sc.x - hp.x, sc.y - hp.y);
        if (d < bestD) { bestD = d; tx = sc.x; ty = sc.y; }
      });
      const dx = tx - hp.x;
      const dy = ty - hp.y;
      const d = Math.hypot(dx, dy) || 1;
      const move = Math.min(d, HELPER_SPEED * dt);
      hp.x += (dx / d) * move;
      hp.y += (dy / d) * move;
      if (Math.abs(dx) > 1) hp.face = dx < 0 ? -1 : 1;
      hp.trail.push({ x: hp.x, y: hp.y });
      if (hp.trail.length > 7) hp.trail.shift();
      state.scarecrows.forEach(sc => {
        if (sc.dead || Math.hypot(sc.x - hp.x, sc.y - hp.y) > HELPER_R + sc.r) return;
        if ((sc.smashCd || 0) > 0) { sc.smashCd -= ms; return; }
        sc.hp -= 2;
        sc.smashCd = 200;
        sc.hitFlash = 90;
        pop(sc.x, sc.y, ZAP_COLORS[Math.floor(Math.random() * ZAP_COLORS.length)], sc.hp <= 0);
        if (sc.hp <= 0) { sc.dead = true; state.kills++; state.events.push('smash'); }
      });
      state.scarecrows = state.scarecrows.filter(sc => !sc.dead);
      if (hp.msLeft <= 0) {
        hp.active = false;
        hp.msLeft = 0;
        hp.trail = [];
        state.events.push('helperGone');
      }
    }

    function ready(img) {
      return !!(img && img.complete && img.naturalWidth > 0);
    }

    // Drawing in world units; the page sets the transform. art (optional):
    // { arena: Image, sprites: { october, octoberCaught, helper, town, farm, corn, groundskeeper } }.
    // Anything not loaded yet falls back to the gray-box shapes.
    function draw(ctx, art) {
      const w = world.width;
      const h = world.height;
      const sprites = (art && art.sprites) || {};
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip(); // scarecrows stepping in from outside stay hidden until they cross the edge
      if (art && ready(art.arena)) {
        if (h > w) {
          // Portrait: the landscape arena art turns 90 degrees to fill the world.
          ctx.save();
          ctx.translate(w, 0);
          ctx.rotate(Math.PI / 2);
          ctx.drawImage(art.arena, 0, 0, h, w);
          ctx.restore();
        } else {
          ctx.drawImage(art.arena, 0, 0, w, h);
        }
      } else {
        ctx.fillStyle = '#2b2620';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(255,255,255,.05)';
        ctx.lineWidth = 1;
        for (let x = 50; x < w; x += 50) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
        for (let y = 50; y < h; y += 50) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
        ctx.strokeStyle = 'rgba(255,210,150,.35)';
        ctx.lineWidth = 3;
        ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
      }

      // Shadows first, so every figure stands on the ground.
      ctx.fillStyle = 'rgba(0,0,0,.28)';
      state.scarecrows.forEach(s => { ctx.beginPath(); ctx.ellipse(s.x, s.y + s.r * 0.9, s.r * 0.9, s.r * 0.35, 0, 0, Math.PI * 2); ctx.fill(); });

      drawZaps(ctx);

      state.scarecrows.forEach(s => {
        const img = sprites[s.kind];
        const sway = Math.sin(s.wobble) * 0.12;
        if (ready(img)) {
          const size = s.r * 3.2;
          ctx.save();
          ctx.translate(s.x, s.y);
          ctx.rotate(sway);
          if (s.hitFlash > 0) ctx.globalAlpha = 0.55;
          ctx.drawImage(img, -size / 2, -size / 2, size, size);
          ctx.restore();
        } else {
          ctx.fillStyle = s.hitFlash > 0 ? '#ffffff' : KINDS[s.kind].color;
          ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#140c06';
          ctx.lineWidth = 2;
          const e = s.r * 0.35;
          [-1, 1].forEach(side => {
            const ex = s.x + side * e;
            const ey = s.y - e * 0.4;
            ctx.beginPath();
            ctx.moveTo(ex - 3, ey - 3); ctx.lineTo(ex + 3, ey + 3);
            ctx.moveTo(ex + 3, ey - 3); ctx.lineTo(ex - 3, ey + 3);
            ctx.stroke();
          });
        }
        if (s.maxHp > 2) {
          ctx.fillStyle = 'rgba(0,0,0,.5)';
          ctx.fillRect(s.x - s.r, s.y - s.r * 1.4 - 8, s.r * 2, 4);
          ctx.fillStyle = '#ff7a59';
          ctx.fillRect(s.x - s.r, s.y - s.r * 1.4 - 8, s.r * 2 * (s.hp / s.maxHp), 4);
        }
      });

      drawPops(ctx);
      drawPlayer(ctx, sprites);
      drawHelper(ctx, sprites);
      ctx.restore();
    }

    // Each zap: a soft halo, a bright core and a short fading trail, in its
    // own color and size, wiggling a little across its path.
    function drawZaps(ctx) {
      state.bullets.forEach(bl => {
        const speed = Math.hypot(bl.vx, bl.vy) || 1;
        const nx = -bl.vy / speed;
        const ny = bl.vx / speed;
        const r = bl.r * (bl.size || 1);
        for (let k = 3; k >= 0; k--) {
          const back = k * 0.018;
          const wig = Math.sin((bl.age / 1000 - back) * 26 + (bl.phase || 0)) * (bl.wiggle || 0);
          const x = bl.x - bl.vx * back + nx * wig;
          const y = bl.y - bl.vy * back + ny * wig;
          ctx.globalAlpha = k === 0 ? 1 : 0.32 - k * 0.07;
          ctx.fillStyle = bl.color || '#fff3c4';
          ctx.beginPath(); ctx.arc(x, y, r * (k === 0 ? 1.9 : 1.3 - k * 0.2), 0, Math.PI * 2); ctx.fill();
          if (k === 0) {
            ctx.globalAlpha = 0.95;
            ctx.fillStyle = '#fffdf3';
            ctx.beginPath(); ctx.arc(x, y, r * 0.75, 0, Math.PI * 2); ctx.fill();
            ctx.globalAlpha = 0.4;
            ctx.fillStyle = bl.color || '#fff3c4';
            ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, Math.PI * 2); ctx.fill();
          }
        }
      });
      ctx.globalAlpha = 1;
    }

    // Hits: a ring that opens and a few bright bits that fly out.
    function drawPops(ctx) {
      state.pops.forEach(pp => {
        const t = pp.age / pp.life;
        const reach = (pp.big ? 30 : 16) * (0.3 + t);
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.strokeStyle = pp.color;
        ctx.lineWidth = pp.big ? 3 : 2;
        ctx.beginPath(); ctx.arc(pp.x, pp.y, reach * 0.8, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = pp.color;
        const bits = pp.big ? 7 : 4;
        for (let i = 0; i < bits; i++) {
          const a = pp.spin + (i / bits) * Math.PI * 2;
          ctx.beginPath(); ctx.arc(pp.x + Math.cos(a) * reach, pp.y + Math.sin(a) * reach, pp.big ? 3 : 2, 0, Math.PI * 2); ctx.fill();
        }
      });
      ctx.globalAlpha = 1;
    }

    // October, with a soft ring at her feet so she is easy to find.
    function drawPlayer(ctx, sprites) {
      const b = state.player;
      const caught = state.status === 'caught';
      const img = caught && ready(sprites.octoberCaught) ? sprites.octoberCaught : sprites.october;
      ctx.save();
      ctx.fillStyle = caught ? 'rgba(230,80,60,.35)' : 'rgba(79,209,197,.32)';
      ctx.beginPath(); ctx.ellipse(b.x, b.y + b.r * 1.2, b.r * 1.3, b.r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      if (ready(img)) {
        const size = b.r * PLAYER_DRAW;
        ctx.drawImage(img, b.x - size / 2, b.y - size * 0.62, size, size);
      } else {
        ctx.fillStyle = '#4fd1c5';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // Booha while he is out: fading copies behind him, a bob and a glow.
    function drawHelper(ctx, sprites) {
      const hp = state.helper;
      if (!hp.active) return;
      const img = sprites.helper;
      const size = HELPER_R * HELPER_DRAW;
      const bob = Math.sin(state.timeMs / 90) * 3;
      const fading = hp.msLeft < 700 ? Math.max(0.2, hp.msLeft / 700) : 1;
      ctx.save();
      hp.trail.forEach((t, i) => {
        ctx.globalAlpha = (i / hp.trail.length) * 0.25 * fading;
        if (ready(img)) ctx.drawImage(img, t.x - size / 2, t.y - size / 2, size, size);
      });
      ctx.globalAlpha = fading;
      ctx.fillStyle = ZAP_COLORS[Math.floor(state.timeMs / 120) % ZAP_COLORS.length];
      ctx.globalAlpha = 0.28 * fading;
      ctx.beginPath(); ctx.arc(hp.x, hp.y + bob, HELPER_R * 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = fading;
      ctx.translate(hp.x, hp.y + bob);
      ctx.scale(hp.face, 1);
      if (ready(img)) ctx.drawImage(img, -size / 2, -size / 2, size, size);
      else { ctx.fillStyle = '#ffd21f'; ctx.beginPath(); ctx.arc(0, 0, HELPER_R, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }

    // Cues since the last call, for the page: shot, hit, down, wave, close
    // (a scarecrow came near), boohaReady (Booha meter full), summon, smash
    // (Booha took one down), helperGone.
    function takeEvents() {
      const out = state.events;
      state.events = [];
      return out;
    }

    return {
      state,
      step,
      draw,
      takeEvents,
      spawn,
      summon,
      get remainingMs() { return Math.max(0, DURATION_MS - state.timeMs); }
    };
  }

  const api = {
    DURATION_MS, GRACE_MS, LANDSCAPE, PORTRAIT, MAX_SCARECROWS, MAX_BULLETS, KINDS, AREA_MIX,
    PLAYER_R, HELPER_MS, CHARGE_KILLS, START_CHARGE_PER_POWER, ZAP_COLORS,
    worldFor, createHorde
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BoohaMillersburgHorde = api;
})(typeof window !== 'undefined' ? window : null);
