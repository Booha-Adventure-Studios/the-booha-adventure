/* ============================================================
   Millersburg horde
   js/millersburg-horde.js

   The top-down fight after a scarecrow encounter. Booha stands in the
   arena, fires on his own at the nearest scarecrow, and the student moves
   him (drag anywhere, or arrow keys). One touch from a scarecrow and the
   run is over. Survive until dawn (60 seconds) to win.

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
  const BOOHA_R = 16;
  const BOOHA_DRAW = 2.3;         // drawn size = BOOHA_R x this (was 3.2: looked bigger than he is)
  const BOOHA_SPEED = 260;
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
      booha: { x: world.width / 2, y: world.height / 2, r: BOOHA_R },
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

    // A scarecrow steps in from a random edge, never right on top of Booha.
    function spawn(kindName) {
      if (state.scarecrows.length >= MAX_SCARECROWS) return null;
      const kind = KINDS[kindName];
      const b = state.booha;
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
    // stops working and Booha has to find a gap.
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
      const b = state.booha;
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
      const b = state.booha;
      const aim = Math.atan2(target.y - b.y, target.x - b.x);
      for (let i = 0; i < weapon.shots; i++) {
        if (state.bullets.length >= MAX_BULLETS) break;
        const angle = aim + (i - (weapon.shots - 1) / 2) * SPREAD;
        state.bullets.push({
          x: b.x, y: b.y, r: BULLET_R,
          vx: Math.cos(angle) * weapon.bulletSpeed, vy: Math.sin(angle) * weapon.bulletSpeed,
          pierce: weapon.pierce, hit: []
        });
      }
      state.events.push('shot');
      return true;
    }

    // input: { targetX, targetY } (move toward a point) or { dx, dy } (-1..1), or null.
    function moveBooha(dt, input) {
      const b = state.booha;
      let vx = 0;
      let vy = 0;
      if (input && Number.isFinite(input.targetX) && Number.isFinite(input.targetY)) {
        const dx = input.targetX - b.x;
        const dy = input.targetY - b.y;
        const d = Math.hypot(dx, dy);
        if (d > 4) { vx = dx / d; vy = dy / d; }
        const step = Math.min(d, BOOHA_SPEED * dt);
        b.x += vx * step;
        b.y += vy * step;
      } else if (input && (input.dx || input.dy)) {
        const d = Math.hypot(input.dx, input.dy) || 1;
        b.x += (input.dx / d) * BOOHA_SPEED * dt;
        b.y += (input.dy / d) * BOOHA_SPEED * dt;
      }
      b.x = Math.max(b.r, Math.min(world.width - b.r, b.x));
      b.y = Math.max(b.r, Math.min(world.height - b.r, b.y));
    }

    // Advance the fight by dtMs. Long frames are cut into small steps so a
    // slow iPad frame cannot let a scarecrow jump through Booha.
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
      moveBooha(dt, input);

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

      const b = state.booha;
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

      state.bullets.forEach(bl => { bl.x += bl.vx * dt; bl.y += bl.vy * dt; });
      state.bullets.forEach(bl => {
        if (bl.dead) return;
        for (const s of state.scarecrows) {
          if (s.dead || bl.hit.includes(s.id)) continue;
          if (Math.hypot(s.x - bl.x, s.y - bl.y) < s.r + bl.r) {
            bl.hit.push(s.id);
            s.hp -= 1;
            s.hitFlash = 90;
            if (s.hp <= 0) { s.dead = true; state.kills++; state.events.push('down'); }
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

      if (state.scarecrows.some(s => Math.hypot(s.x - b.x, s.y - b.y) < s.r + b.r - TOUCH_LENIENCY)) {
        state.status = 'caught';
        return;
      }
      if (state.timeMs >= DURATION_MS) state.status = 'dawn';
    }

    function ready(img) {
      return !!(img && img.complete && img.naturalWidth > 0);
    }

    // Drawing in world units; the page sets the transform. art (optional):
    // { arena: Image, sprites: { booha, town, farm, corn, groundskeeper } }.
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

      ctx.fillStyle = '#fff3c4';
      ctx.shadowColor = 'rgba(255,220,120,.9)';
      ctx.shadowBlur = 6;
      state.bullets.forEach(bl => { ctx.beginPath(); ctx.arc(bl.x, bl.y, bl.r, 0, Math.PI * 2); ctx.fill(); });
      ctx.shadowBlur = 0;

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

      const b = state.booha;
      const boohaImg = sprites.booha;
      ctx.save();
      if (state.status === 'caught') ctx.globalAlpha = 0.45;
      ctx.shadowColor = 'rgba(255,215,60,.8)';
      ctx.shadowBlur = 14;
      if (ready(boohaImg)) {
        const size = b.r * BOOHA_DRAW;
        ctx.drawImage(boohaImg, b.x - size / 2, b.y - size / 2, size, size);
      } else {
        ctx.fillStyle = '#ffd21f';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#1a1208';
        ctx.beginPath(); ctx.arc(b.x - 5, b.y + 3, 3, 0, Math.PI * 2); ctx.arc(b.x + 5, b.y + 3, 3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      ctx.restore();
    }

    // Sound cues since the last call (shot, hit, down, wave), for the page.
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
      get remainingMs() { return Math.max(0, DURATION_MS - state.timeMs); }
    };
  }

  const api = {
    DURATION_MS, GRACE_MS, LANDSCAPE, PORTRAIT, MAX_SCARECROWS, MAX_BULLETS, KINDS, AREA_MIX,
    worldFor, createHorde
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BoohaMillersburgHorde = api;
})(typeof window !== 'undefined' ? window : null);
