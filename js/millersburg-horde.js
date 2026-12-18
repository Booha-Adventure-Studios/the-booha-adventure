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

   Zaps: each shot has its own color (the colors take turns), size and
   wiggle, with a short trail, and hits pop. A takedown is a show: a flash
   and shock ring, the scarecrow spins up and away, straw bursts out and
   falls, sparks in the zap's color, and a small shake (none with reduced
   motion, from BoohaMotion or the device setting; bigger for a groundskeeper). These are looks only: the wiggle is drawn, not simulated,
   and uses Math.random, so the seeded fight (tests/millersburg-horde) plays
   the same as before.

   Simulation and drawing only; the page owns the canvas, input and HUD.
   The world is 900 x 600 on a landscape screen and 600 x 900 on a
   portrait one: the arena turns 90 degrees instead of being cropped.

   Endings (Pass A): the fight does not stop dead. At dawn spawning stops
   and every scarecrow still standing turns to straw, nearest first, while
   the arena warms; when she is caught everything freezes, the straw drifts
   in slow motion and the arena flashes red. state.ending.done says when
   the page should show the result card. No input or collisions count
   while it plays.

   Shield (Pass B): a perfect quiz (weapon.shield) puts a bubble round
   October. The first touch breaks it: the scarecrows right next to her
   are knocked down (no takedown credit), the rest nearby are pushed
   back, and she cannot be caught for a moment while she blinks.

   The big one (Pass E): at 60 seconds the horde turns to straw and one
   big scarecrow walks in (the boss art of the kind October bumped into).
   She is safe for a moment while it arrives. Beating it is the win (the
   sun comes up, status 'dawn'); its touch catches her like any other.
   Its level (bossTier, from the save: one up per big one beaten, capped)
   gives it more health and a little more speed, and from level 2 it calls
   in a few ordinary scarecrows every few seconds.

   The field boss (Pass F, option fieldBoss): the week's last fight. No
   horde: the field boss walks in after the grace time and the fight is a
   duel with one pattern to learn. It walks toward October, stops and
   glows while it aims (FIELD_AIM_MS), then charges in a straight line
   (FIELD_DASH_MS), and rests. Below half health it walks for less time
   between charges. Beating it is the win (status 'dawn').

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
  // Walking in the fight uses the town's two frames (stand, walk), like the
  // rooms: frames swap every STEP_MS, she faces the way she goes, and she
  // keeps the walk pose for STILL_MS after the last step, so a slow drag does
  // not flicker back to the fighting stance between frames.
  const STEP_MS = 170;
  const STILL_MS = 120;
  const WALK_DRAW = 1.08;         // walk art height as a share of the fight art size (same figure height)
  const WALK_ASPECT = 280 / 420;  // october-stand / october-walk are 280 x 420
  const HELPER_MS = 5000;         // how long Booha stays
  const HELPER_SPEED = 560;
  const HELPER_R = 30;            // Booha's smashing reach
  const HELPER_DRAW = 1.4;        // Booha drawn at HELPER_R x this (reach stays HELPER_R)
  const CHARGE_KILLS = 14;        // takedowns from empty to a full meter
  const START_CHARGE_PER_POWER = 0.04;
  const CLOSE_GAP = 46;           // a scarecrow this near is a "watch out"
  const ZAP_COLORS = ['#ffb347', '#ff6fb1', '#4fd1c5', '#c58cff', '#9be36b', '#ffe66d'];
  const MAX_POPS = 60;
  const MAX_DOWNS = 30;           // takedowns still on show
  const MAX_STRAW = 320;          // straw bits and sparks in the air
  const DOWN_MS = 650;
  const STRAW_COLORS = ['#f6dc7a', '#e8bd52', '#d39a3e', '#fff4c2', '#b9853a'];
  const BULLET_R = 4;
  const SPREAD = 0.2;
  const TOUCH_LENIENCY = 5;
  const WAVE_MS = 11000;
  const WAVE_BASE = 8;
  const WAVE_GROWTH = 3;
  const DAWN_STAGGER_MS = 70;     // between collapses at dawn (shorter when many are left)
  const DAWN_SPREAD_MS = 900;     // the whole collapse fits in this
  const DAWN_SETTLE_MS = 750;     // after the last collapse, before the card
  const CAUGHT_MS = 1000;         // the caught beat, before the card
  const CAUGHT_SLOW = 0.3;        // straw and takedowns at this speed while caught
  const SHIELD_SAFE_MS = 1600;    // after the shield breaks, nothing can catch her
  const SHIELD_BLAST = 70;        // scarecrows this near when it breaks are knocked down
  const SHIELD_PUSH = 170;        // and these are pushed back
  const BOSS_R = 42;
  const BOSS_HP = 30;             // level 0; each level adds BOSS_HP_STEP
  const BOSS_HP_STEP = 6;
  const BOSS_SPEED = 0.5;         // share of the base speed; each level adds BOSS_SPEED_STEP
  const BOSS_SPEED_STEP = 0.03;
  const BOSS_MAX_TIER = 8;
  const BOSS_SAFE_MS = 1300;      // October cannot be caught while it walks in
  const BOSS_CALL_MS = 7000;      // from level 2: how often it calls in helpers
  const BOSS_BANNER_MS = 1800;
  const BOSS_KINDS = ['town', 'farm', 'corn', 'groundskeeper'];
  const FIELD_R = 54;
  const FIELD_HP = 50;
  const FIELD_SPEED = 0.55;       // walking, share of the base speed
  const FIELD_WALK_MS = 2400;     // walking between charges (FIELD_WALK_FAST_MS below half health)
  const FIELD_WALK_FAST_MS = 1300;
  const FIELD_AIM_MS = 750;       // stops and glows: the warning
  const FIELD_DASH_MS = 700;
  const FIELD_DASH_SPEED = 560;   // world units a second
  const FIELD_REST_MS = 800;

  const KINDS = {
    town: { r: 15, hp: 1, speed: 1.0, color: '#c9a640' },
    farm: { r: 16, hp: 2, speed: 0.85, color: '#5b78a8' },
    corn: { r: 14, hp: 1, speed: 1.3, color: '#b8743a' },
    groundskeeper: { r: 23, hp: 7, speed: 0.62, color: '#8e2f22' },
    boss: { r: BOSS_R, hp: BOSS_HP, speed: BOSS_SPEED, color: '#6b2a1a' }
  };
  function bossTierOf(n) {
    const t = Math.floor(Number(n) || 0);
    return Math.max(0, Math.min(BOSS_MAX_TIER, t));
  }
  // What a big one of this level is like (also for the page's labels).
  function bossFor(tier) {
    const t = bossTierOf(tier);
    return {
      tier: t,
      hp: BOSS_HP + BOSS_HP_STEP * t,
      speed: BOSS_SPEED + BOSS_SPEED_STEP * t,
      calls: t >= 2 ? Math.min(6, t) : 0
    };
  }
  const AREA_MIX = {
    town: ['town', 'town', 'town', 'farm', 'corn'],
    farm: ['farm', 'farm', 'farm', 'town', 'corn'],
    corn: ['corn', 'corn', 'corn', 'farm', 'town']
  };

  function worldFor(portrait) {
    return Object.assign({}, portrait ? PORTRAIT : LANDSCAPE);
  }

  function lerp(a, b, t) { return a + (b - a) * Math.max(0, Math.min(1, t)); }

  // options: { width, height, weapon, area, rng, keeperFromMs, keeperEveryMs, bossKind, bossTier }
  // bossKind: which boss art (the scarecrow October bumped into).
  // keeper*: when the groundskeeper starts coming and how often (a fight
  // started from a groundskeeper wanderer brings him sooner).
  function createHorde(options) {
    const opts = options || {};
    const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    const world = { width: opts.width || LANDSCAPE.width, height: opts.height || LANDSCAPE.height };
    const weapon = Object.assign({ fireMs: 620, shots: 1, pierce: 0, bulletSpeed: 520, power: 0, shield: 0 }, opts.weapon || {});
    const mix = AREA_MIX[opts.area] || AREA_MIX.town;
    const keeperFromMs = Number.isFinite(opts.keeperFromMs) ? opts.keeperFromMs : 25000;
    const keeperEveryMs = Number.isFinite(opts.keeperEveryMs) ? opts.keeperEveryMs : 12000;
    const bossKind = BOSS_KINDS.includes(opts.bossKind) ? opts.bossKind : (opts.area === 'farm' || opts.area === 'corn' ? opts.area : 'town');
    const fieldBoss = opts.fieldBoss === true;
    const bossStats = fieldBoss
      ? { tier: 0, hp: FIELD_HP, speed: FIELD_SPEED, calls: 0 }
      : bossFor(opts.bossTier);

    const state = {
      world,
      weapon,
      timeMs: 0,
      status: 'playing', // playing | caught | dawn
      kills: 0,
      player: {
        x: world.width / 2, y: world.height / 2, r: PLAYER_R,
        moving: false, face: 1, frame: 0, stepMs: 0, stillMs: STILL_MS,
        shield: Math.max(0, Math.floor(weapon.shield || 0)), safeMs: 0
      },
      helper: {
        charge: Math.min(0.6, weapon.power * START_CHARGE_PER_POWER),
        active: false, msLeft: 0, x: 0, y: 0, face: 1, trail: []
      },
      pops: [],
      downs: [],
      straw: [],
      shakeMs: 0,
      shakeAmp: 0,
      zapN: 0,
      wasClose: false,
      scarecrows: [],
      bullets: [],
      sinceShot: 0,
      sinceSpawn: 0,
      sinceKeeper: 0,
      sinceWave: 0,
      waves: 0,
      boss: null,        // the big one, once it has walked in (Pass E)
      bossKind,
      fieldBoss,
      bossTier: bossStats.tier,
      bossMs: 0,         // time since it walked in
      sinceCall: 0,
      ending: null,      // null while playing; then { kind, ms, total, queue, collapsed, done }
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
          color: ZAP_COLORS[state.zapN++ % ZAP_COLORS.length],
          size: 0.8 + Math.random() * 0.3,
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
      const fromX = b.x;
      const fromY = b.y;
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
      walkPose(b, b.x - fromX, b.y - fromY, dt * 1000);
    }

    // Walking or standing, which frame, and which way she faces. Measured
    // after the walls, so pushing into a wall is standing still.
    function walkPose(b, mx, my, ms) {
      if (Math.hypot(mx, my) > 0.05) {
        b.stillMs = 0;
        if (Math.abs(mx) > 0.02) b.face = mx < 0 ? -1 : 1;
        if (!b.moving) { b.stepMs = 0; b.frame = 1; }
        b.moving = true;
        b.stepMs += ms;
        if (b.stepMs >= STEP_MS) { b.stepMs = 0; b.frame = 1 - b.frame; }
      } else {
        b.stillMs += ms;
        if (b.stillMs >= STILL_MS) { b.moving = false; b.frame = 0; b.stepMs = 0; }
      }
    }

    // Advance the fight by dtMs. Long frames are cut into small steps so a
    // slow iPad frame cannot let a scarecrow jump through October.
    function step(dtMs, input) {
      if (state.status !== 'playing') {
        if (!state.ending) beginEnding();
        endTick(Math.max(0, Math.min(250, Number(dtMs) || 0)));
        return state;
      }
      if (state.events.length > 100) state.events.splice(0, state.events.length - 100);
      let left = Math.max(0, Math.min(250, Number(dtMs) || 0));
      while (left > 0 && state.status === 'playing') {
        const slice = Math.min(left, 20);
        tick(slice, input);
        left -= slice;
      }
      if (state.status !== 'playing') beginEnding();
      return state;
    }

    // The fight just ended (dawn or caught). Booha leaves, zaps vanish.
    function beginEnding() {
      if (state.ending) return;
      const dawn = state.status === 'dawn';
      const b = state.player;
      const hp = state.helper;
      if (hp.active) { hp.active = false; hp.msLeft = 0; hp.trail = []; }
      state.bullets = [];
      b.moving = false; b.frame = 0;
      const ending = { kind: dawn ? 'dawn' : 'caught', ms: 0, total: CAUGHT_MS, queue: [], collapsed: 0, done: false };
      if (dawn) {
        const order = state.scarecrows.slice().sort((p, q) =>
          Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y));
        const gap = order.length > 1 ? Math.min(DAWN_STAGGER_MS, DAWN_SPREAD_MS / (order.length - 1)) : 0;
        ending.queue = order.map((sc, i) => ({ sc, at: 120 + i * gap }));
        const lastAt = ending.queue.length ? ending.queue[ending.queue.length - 1].at : 0;
        ending.total = lastAt + DAWN_SETTLE_MS;
      }
      state.ending = ending;
    }

    function endTick(ms) {
      const e = state.ending;
      if (!e || e.done) return;
      e.ms += ms;
      if (e.kind === 'dawn') {
        e.queue = e.queue.filter(q => {
          if (q.at > e.ms) return true;
          const sc = q.sc;
          const b = state.player;
          knockDown(sc, '#ffe66d', sc.x - b.x, sc.y - b.y);
          state.scarecrows = state.scarecrows.filter(x => x !== sc);
          e.collapsed++;
          if (e.collapsed % 2 === 1) state.events.push('collapse');
          return false;
        });
        tickShow(ms, ms / 1000);
      } else {
        const slow = ms * CAUGHT_SLOW;
        tickShow(slow, slow / 1000);
      }
      state.pops.forEach(pp => { pp.age += ms; });
      state.pops = state.pops.filter(pp => pp.age < pp.life);
      if (e.ms >= e.total && !e.queue.length) e.done = true;
    }

    function tick(ms, input) {
      const dt = ms / 1000;
      state.timeMs += ms;
      movePlayer(dt, input);

      if (!state.boss && state.timeMs >= (fieldBoss ? GRACE_MS : DURATION_MS)) bossArrives();
      if (state.boss) bossTick(ms, dt);
      else if (!fieldBoss && state.timeMs >= GRACE_MS) {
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
        if (s.pattern) { if (s.hitFlash > 0) s.hitFlash -= ms; return; }  // the field boss moves itself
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
            if (s.hp <= 0) { s.dead = true; knockDown(s, bl.color, bl.vx, bl.vy); state.kills++; state.events.push('down'); charge(); }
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
      tickShow(ms, dt);

      // "Watch out": once each time a scarecrow comes close.
      const close = state.scarecrows.some(s => Math.hypot(s.x - b.x, s.y - b.y) - s.r - b.r < CLOSE_GAP);
      if (close && !state.wasClose) state.events.push('close');
      state.wasClose = close;

      // The big one is down: the sun comes up.
      if (state.boss && state.boss.dead) { state.status = 'dawn'; return; }
      if (b.safeMs > 0) b.safeMs = Math.max(0, b.safeMs - ms);
      if (b.safeMs === 0 && state.scarecrows.some(s => Math.hypot(s.x - b.x, s.y - b.y) < s.r + b.r - TOUCH_LENIENCY)) {
        if (b.shield > 0) breakShield();
        else { state.status = 'caught'; return; }
      }
    }

    // At 60 seconds: the horde turns to straw (no takedown credit), and
    // the big one walks in from the edge farthest from October.
    function bossArrives() {
      const b = state.player;
      state.scarecrows.forEach(s => { knockDown(s, '#ffe66d', s.x - b.x, s.y - b.y); });
      state.scarecrows = [];
      const spots = [
        { x: world.width / 2, y: -BOSS_R }, { x: world.width / 2, y: world.height + BOSS_R },
        { x: -BOSS_R, y: world.height / 2 }, { x: world.width + BOSS_R, y: world.height / 2 }
      ];
      const at = spots.reduce((far, p) => Math.hypot(p.x - b.x, p.y - b.y) > Math.hypot(far.x - b.x, far.y - b.y) ? p : far);
      const r = fieldBoss ? FIELD_R : BOSS_R;
      const boss = {
        id: state.nextId++, kind: 'boss', boss: true, field: fieldBoss, sprite: `boss-${bossKind}`,
        x: at.x === -BOSS_R ? -r : at.x === world.width + BOSS_R ? world.width + r : at.x,
        y: at.y === -BOSS_R ? -r : at.y === world.height + BOSS_R ? world.height + r : at.y,
        r, hp: bossStats.hp, maxHp: bossStats.hp,
        speed: bossStats.speed, wobble: 0, hitFlash: 0,
        // Field boss: walk -> aim -> dash -> rest, round and round.
        pattern: fieldBoss ? { phase: 'walk', ms: 0, dx: 0, dy: 0 } : null
      };
      state.scarecrows.push(boss);
      state.boss = boss;
      state.bossMs = 0;
      state.sinceCall = 0;
      b.safeMs = Math.max(b.safeMs, BOSS_SAFE_MS);
      state.events.push('boss');
    }
    function bossTick(ms, dt) {
      state.bossMs += ms;
      if (state.boss.pattern && !state.boss.dead) fieldTick(ms, dt);
      if (!bossStats.calls || state.boss.dead) return;
      state.sinceCall += ms;
      if (state.sinceCall >= BOSS_CALL_MS) {
        state.sinceCall = 0;
        for (let i = 0; i < bossStats.calls; i++) spawn(mix[Math.floor(rng() * mix.length)]);
        state.events.push('call');
      }
    }

    // The field boss's one pattern. The aim is locked when it stops, so
    // stepping aside during the glow is how to beat the charge.
    function fieldTick(ms, dt) {
      const boss = state.boss;
      const p = boss.pattern;
      const b = state.player;
      p.ms += ms;
      const toX = b.x - boss.x;
      const toY = b.y - boss.y;
      const d = Math.hypot(toX, toY) || 1;
      const walkMs = boss.hp <= boss.maxHp / 2 ? FIELD_WALK_FAST_MS : FIELD_WALK_MS;
      if (p.phase === 'walk') {
        boss.wobble += dt * 2;
        const sp = baseSpeed() * boss.speed;
        boss.x += (toX / d) * sp * dt;
        boss.y += (toY / d) * sp * dt;
        // Not while it is still walking in from the edge.
        const inside = boss.x > boss.r && boss.x < world.width - boss.r && boss.y > boss.r && boss.y < world.height - boss.r;
        if (p.ms >= walkMs && inside) { p.phase = 'aim'; p.ms = 0; p.dx = toX / d; p.dy = toY / d; state.events.push('aim'); }
      } else if (p.phase === 'aim') {
        if (p.ms >= FIELD_AIM_MS) { p.phase = 'dash'; p.ms = 0; state.events.push('dash'); }
      } else if (p.phase === 'dash') {
        boss.x += p.dx * FIELD_DASH_SPEED * dt;
        boss.y += p.dy * FIELD_DASH_SPEED * dt;
        const hitWall = boss.x < boss.r || boss.x > world.width - boss.r || boss.y < boss.r || boss.y > world.height - boss.r;
        boss.x = Math.max(boss.r, Math.min(world.width - boss.r, boss.x));
        boss.y = Math.max(boss.r, Math.min(world.height - boss.r, boss.y));
        if (p.ms >= FIELD_DASH_MS || hitWall) {
          p.phase = 'rest'; p.ms = 0;
          if (hitWall && !reducedMotion()) { state.shakeMs = Math.max(state.shakeMs, 200); state.shakeAmp = Math.max(state.shakeAmp, 4); }
        }
      } else if (p.ms >= FIELD_REST_MS) {
        p.phase = 'walk'; p.ms = 0;
      }
    }

    // The shield takes the touch: a blast round October.
    function breakShield() {
      const b = state.player;
      b.shield--;
      b.safeMs = SHIELD_SAFE_MS;
      state.scarecrows.forEach(s => {
        const dx = s.x - b.x;
        const dy = s.y - b.y;
        const d = Math.hypot(dx, dy) || 1;
        if (s.boss) {
          // The big one is never knocked down: inside the blast it is hurt a
          // little and pushed, inside the push range only pushed.
          if (d - s.r < SHIELD_BLAST) { s.hp = Math.max(1, s.hp - 3); s.hitFlash = 120; }
          if (d - s.r < SHIELD_PUSH) {
            const push = SHIELD_PUSH - (d - s.r);
            s.x += (dx / d) * push;
            s.y += (dy / d) * push;
          }
        } else if (d - s.r < SHIELD_BLAST) {
          s.dead = true;
          knockDown(s, '#7fe8ff', dx, dy);
        } else if (d - s.r < SHIELD_PUSH) {
          const push = SHIELD_PUSH - (d - s.r);
          s.x += (dx / d) * push;
          s.y += (dy / d) * push;
        }
      });
      state.scarecrows = state.scarecrows.filter(s => !s.dead);
      pop(b.x, b.y, '#7fe8ff', true);
      if (!reducedMotion()) { state.shakeMs = Math.max(state.shakeMs, 220); state.shakeAmp = Math.max(state.shakeAmp, 5); }
      state.events.push('shield');
    }

    function pop(x, y, color, big) {
      if (state.pops.length >= MAX_POPS) state.pops.shift();
      state.pops.push({ x, y, color: color || ZAP_COLORS[0], age: 0, life: big ? 420 : 260, big: !!big,
        spin: Math.random() * Math.PI * 2 });
    }

    // BoohaMotion (js/game-motion.js) is not loaded on millersburg.html, so
    // fall back to the device's own setting.
    function reducedMotion() {
      const m = root && root.BoohaMotion;
      if (m && typeof m.reduced === 'function') return !!m.reduced();
      try { return !!(root && root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }
      catch (_) { return false; }
    }

    // A takedown, for the eyes only (Math.random, never the fight's rng).
    // dirX/dirY: the way the hit came from, so the body is knocked onward.
    function knockDown(s, color, dirX, dirY) {
      const big = s.kind === 'groundskeeper' || !!s.boss;
      const d = Math.hypot(dirX || 0, dirY || 0) || 1;
      const ux = (dirX || 0) / d;
      const uy = (dirY || 0) / d;
      if (state.downs.length >= MAX_DOWNS) state.downs.shift();
      state.downs.push({
        x: s.x, y: s.y, x0: s.x, y0: s.y, r: s.r, kind: s.kind, sprite: s.sprite || s.kind, boss: !!s.boss, color: color || ZAP_COLORS[0], age: 0,
        life: big ? DOWN_MS * 1.5 : DOWN_MS,
        vx: ux * 90 + (Math.random() - 0.5) * 60, vy: uy * 90 - 150,
        spin: (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 5)
      });
      const bits = big ? 34 : 18;
      for (let i = 0; i < bits; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = (big ? 140 : 100) + Math.random() * (big ? 260 : 190);
        addStraw({
          x: s.x + (Math.random() - 0.5) * s.r, y: s.y + (Math.random() - 0.5) * s.r,
          vx: Math.cos(a) * sp + ux * 60, vy: Math.sin(a) * sp - 90,
          len: 4 + Math.random() * 7, angle: a, spin: (Math.random() - 0.5) * 18,
          color: STRAW_COLORS[Math.floor(Math.random() * STRAW_COLORS.length)],
          life: 520 + Math.random() * 420, spark: false
        });
      }
      const sparks = big ? 14 : 8;
      for (let i = 0; i < sparks; i++) {
        const a = (i / sparks) * Math.PI * 2 + Math.random() * 0.4;
        const sp = 220 + Math.random() * 160;
        addStraw({
          x: s.x, y: s.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          len: 0, angle: 0, spin: 0, color: i % 2 ? color || ZAP_COLORS[0] : '#fffdf3',
          life: 300 + Math.random() * 180, spark: true
        });
      }
      if (!reducedMotion()) {
        state.shakeMs = Math.max(state.shakeMs, big ? 260 : 140);
        state.shakeAmp = Math.max(state.shakeAmp, big ? 6 : 2.5);
      }
    }

    function addStraw(p) {
      if (state.straw.length >= MAX_STRAW) state.straw.shift();
      p.age = 0;
      state.straw.push(p);
    }

    function tickShow(ms, dt) {
      state.downs.forEach(dn => { dn.age += ms; dn.x += dn.vx * dt; dn.y += dn.vy * dt; dn.vy += 420 * dt; });
      state.downs = state.downs.filter(dn => dn.age < dn.life);
      state.straw.forEach(p => {
        p.age += ms;
        p.x += p.vx * dt; p.y += p.vy * dt;
        const drag = p.spark ? 0.9 : 0.94;
        p.vx *= Math.pow(drag, dt * 60); p.vy *= Math.pow(drag, dt * 60);
        if (!p.spark) p.vy += 380 * dt;
        p.angle += p.spin * dt;
      });
      state.straw = state.straw.filter(p => p.age < p.life);
      if (state.shakeMs > 0) state.shakeMs = Math.max(0, state.shakeMs - ms);
      if (state.shakeMs === 0) state.shakeAmp = 0;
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
        if (sc.hp <= 0) { sc.dead = true; knockDown(sc, ZAP_COLORS[state.zapN++ % ZAP_COLORS.length], sc.x - hp.x, sc.y - hp.y); state.kills++; state.events.push('smash'); }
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
    // { arena: Image, sprites: { october, octoberCaught, octoberStand, octoberWalk, helper, town, farm, corn, groundskeeper } }.
    // Anything not loaded yet falls back to the gray-box shapes.
    function draw(ctx, art) {
      const w = world.width;
      const h = world.height;
      const sprites = (art && art.sprites) || {};
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip(); // scarecrows stepping in from outside stay hidden until they cross the edge
      if (state.shakeMs > 0 && state.shakeAmp > 0) {
        const k = state.shakeAmp * Math.min(1, state.shakeMs / 120);
        ctx.translate((Math.random() - 0.5) * 2 * k, (Math.random() - 0.5) * 2 * k);
      }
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
      drawFieldAim(ctx);

      state.scarecrows.forEach(s => {
        const img = sprites[s.sprite || s.kind];
        const sway = Math.sin(s.wobble) * 0.12;
        if (ready(img)) {
          const size = s.r * 3.2;
          ctx.save();
          ctx.translate(s.x, s.y);
          ctx.rotate(sway);
          // The big one is hit all the time: it flashes brighter, never fades.
          if (s.hitFlash > 0 && !s.boss) ctx.globalAlpha = 0.55;
          ctx.drawImage(img, -size / 2, -size / 2, size, size);
          if (s.hitFlash > 0 && s.boss) {
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = 0.35;
            ctx.drawImage(img, -size / 2, -size / 2, size, size);
          }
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
        if (s.maxHp > 2 && !s.boss) {
          ctx.fillStyle = 'rgba(0,0,0,.5)';
          ctx.fillRect(s.x - s.r, s.y - s.r * 1.4 - 8, s.r * 2, 4);
          ctx.fillStyle = '#ff7a59';
          ctx.fillRect(s.x - s.r, s.y - s.r * 1.4 - 8, s.r * 2 * (s.hp / s.maxHp), 4);
        }
      });

      drawDowns(ctx, sprites);
      drawPops(ctx);
      drawStraw(ctx);
      drawPlayer(ctx, sprites);
      drawHelper(ctx, sprites);
      drawBoss(ctx);
      drawEnding(ctx);
      ctx.restore();
    }

    // The field boss: a dark red glow under it, brighter and pulsing while
    // it aims, with the line it is about to charge along.
    function drawFieldAim(ctx) {
      const boss = state.boss;
      if (!boss || !boss.pattern || boss.dead || state.status !== 'playing') return;
      const p = boss.pattern;
      const aiming = p.phase === 'aim';
      ctx.save();
      const pulse = aiming && !reducedMotion() ? 0.5 + 0.5 * Math.sin(p.ms / 60) : 0.5;
      const g = ctx.createRadialGradient(boss.x, boss.y, boss.r * 0.3, boss.x, boss.y, boss.r * (aiming ? 2.2 : 1.7));
      g.addColorStop(0, `rgba(200,30,20,${aiming ? 0.35 + 0.3 * pulse : 0.25})`);
      g.addColorStop(1, 'rgba(200,30,20,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(boss.x, boss.y, boss.r * (aiming ? 2.2 : 1.7), 0, Math.PI * 2); ctx.fill();
      if (aiming) {
        const len = Math.hypot(world.width, world.height);
        ctx.globalAlpha = 0.35 + 0.35 * (p.ms / FIELD_AIM_MS);
        ctx.strokeStyle = '#ff4a2a';
        ctx.lineWidth = boss.r * 0.9;
        ctx.lineCap = 'round';
        ctx.setLineDash([18, 14]);
        ctx.beginPath();
        ctx.moveTo(boss.x + p.dx * boss.r, boss.y + p.dy * boss.r);
        ctx.lineTo(boss.x + p.dx * len, boss.y + p.dy * len);
        ctx.stroke();
      }
      ctx.restore();
    }

    // The big one's health across the top, and a banner as it walks in.
    function drawBoss(ctx) {
      const boss = state.boss;
      if (!boss || state.status !== 'playing') return;
      const w = world.width;
      const barW = Math.min(w - 80, 420);
      const x = (w - barW) / 2;
      const y = 18;
      const left = Math.max(0, boss.hp) / boss.maxHp;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.fillRect(x - 3, y - 3, barW + 6, 18);
      ctx.fillStyle = '#3a130c';
      ctx.fillRect(x, y, barW, 12);
      ctx.fillStyle = boss.hitFlash > 0 ? '#ffd0a0' : '#ff6a3d';
      ctx.fillRect(x, y, barW * left, 12);
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffe2b0';
      ctx.fillText(fieldBoss ? 'THE FIELD BOSS' : `THE BIG ONE    LEVEL ${state.bossTier + 1}`, w / 2, y + 18);
      if (state.bossMs < BOSS_BANNER_MS) {
        const t = state.bossMs / BOSS_BANNER_MS;
        ctx.globalAlpha = t < 0.15 ? t / 0.15 : t > 0.75 ? (1 - t) / 0.25 : 1;
        const banner = fieldBoss ? 'The field boss! Watch for the glow!' : 'Here comes the big one!';
        // Small enough to fit the turned (portrait) arena.
        ctx.font = `bold ${Math.min(34, Math.floor((w - 40) / (banner.length * 0.52)))}px Georgia, serif`;
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(20,8,4,.9)';
        ctx.strokeText(banner, w / 2, world.height * 0.32);
        ctx.fillStyle = '#ffcf7a';
        ctx.fillText(banner, w / 2, world.height * 0.32);
      }
      ctx.restore();
    }

    // Dawn: a warm sunrise wash that grows. Caught: a red flash, then a
    // red edge round the arena.
    function drawEnding(ctx) {
      const e = state.ending;
      if (!e) return;
      const w = world.width;
      const h = world.height;
      const t = Math.min(1, e.ms / Math.max(1, e.total));
      ctx.save();
      if (e.kind === 'dawn') {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(255,214,140,' + (0.42 * t) + ')');
        g.addColorStop(1, 'rgba(255,150,90,' + (0.16 * t) + ')');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      } else {
        const flash = reducedMotion() ? 0 : Math.max(0, 1 - e.ms / 220);
        if (flash > 0) {
          ctx.fillStyle = 'rgba(255,70,50,' + (0.35 * flash) + ')';
          ctx.fillRect(0, 0, w, h);
        }
        const r = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7);
        r.addColorStop(0, 'rgba(120,10,10,0)');
        r.addColorStop(1, 'rgba(150,15,10,' + (0.55 * Math.min(1, t * 2)) + ')');
        ctx.fillStyle = r;
        ctx.fillRect(0, 0, w, h);
      }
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
          ctx.beginPath(); ctx.arc(x, y, r * (k === 0 ? 1.5 : 1.2 - k * 0.2), 0, Math.PI * 2); ctx.fill();
          if (k === 0) {
            ctx.globalAlpha = 0.95;
            ctx.fillStyle = '#fffdf3';
            ctx.beginPath(); ctx.arc(x, y, r * 0.75, 0, Math.PI * 2); ctx.fill();
            ctx.globalAlpha = 0.35;
            ctx.fillStyle = bl.color || '#fff3c4';
            ctx.beginPath(); ctx.arc(x, y, r * 1.5, 0, Math.PI * 2); ctx.fill();
          }
        }
      });
      ctx.globalAlpha = 1;
    }

    // Takedowns: a white flash and a shock ring in the zap's color, and the
    // scarecrow itself, lit up, spinning up and away and shrinking out.
    function drawDowns(ctx, sprites) {
      state.downs.forEach(dn => {
        const t = dn.age / dn.life;
        const big = dn.kind === 'groundskeeper' || dn.boss;
        // flash and shock ring stay where it was hit
        if (t < 0.35) {
          const f = t / 0.35;
          ctx.globalAlpha = (1 - f) * 0.85;
          ctx.fillStyle = '#fffdf3';
          ctx.beginPath(); ctx.arc(dn.x0, dn.y0, dn.r * (1 + f * 1.6), 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.strokeStyle = dn.color;
        ctx.lineWidth = (big ? 6 : 4) * (1 - t) + 1;
        ctx.beginPath(); ctx.arc(dn.x0, dn.y0, dn.r * (1.2 + t * (big ? 4.5 : 3.2)), 0, Math.PI * 2); ctx.stroke();
        // the body
        const img = sprites[dn.sprite || dn.kind];
        const pop = t < 0.15 ? 1 + (t / 0.15) * 0.35 : 1.35 - (t - 0.15) / 0.85 * 1.05;
        const size = dn.r * 3.2 * Math.max(0.2, pop);
        ctx.save();
        ctx.translate(dn.x, dn.y);
        ctx.rotate(dn.spin * t);
        ctx.globalAlpha = Math.max(0, 1 - t * t);
        if (ready(img)) {
          ctx.drawImage(img, -size / 2, -size / 2, size, size);
          if (t < 0.4) {
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = (1 - t / 0.4) * 0.8;
            ctx.drawImage(img, -size / 2, -size / 2, size, size);
          }
        } else {
          ctx.fillStyle = KINDS[dn.kind] ? KINDS[dn.kind].color : '#c9a640';
          ctx.beginPath(); ctx.arc(0, 0, size / 3.2, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      });
      ctx.globalAlpha = 1;
    }

    // Straw bits (short strokes that tumble and fall) and sparks (bright
    // dots that fly straight out and fade).
    function drawStraw(ctx) {
      ctx.lineCap = 'round';
      state.straw.forEach(p => {
        const t = p.age / p.life;
        ctx.globalAlpha = Math.max(0, 1 - t * t);
        if (p.spark) {
          ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.arc(p.x, p.y, 3.2 * (1 - t) + 0.8, 0, Math.PI * 2); ctx.fill();
        } else {
          const cx = Math.cos(p.angle) * p.len / 2;
          const cy = Math.sin(p.angle) * p.len / 2;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.moveTo(p.x - cx, p.y - cy); ctx.lineTo(p.x + cx, p.y + cy); ctx.stroke();
        }
      });
      ctx.globalAlpha = 1;
    }

    // Hits: a ring that opens and a few bright bits that fly out.
    function drawPops(ctx) {
      state.pops.forEach(pp => {
        const t = pp.age / pp.life;
        const reach = (pp.big ? 18 : 10) * (0.3 + t);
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

    // October, with a soft ring at her feet so she is easy to find. Standing
    // still she is in her fighting stance; moving she walks like in town
    // (two frames, a bob, facing the way she goes). Feet stay on one line.
    function drawPlayer(ctx, sprites) {
      const b = state.player;
      const caught = state.status === 'caught';
      const img = caught && ready(sprites.octoberCaught) ? sprites.octoberCaught : sprites.october;
      const walkImg = b.frame === 1 ? sprites.octoberWalk : sprites.octoberStand;
      const size = b.r * PLAYER_DRAW;
      ctx.save();
      // Blinking for a moment after the shield breaks (steady and faded with
      // reduced motion).
      if (!caught && b.safeMs > 0 && (reducedMotion() || Math.floor(b.safeMs / 110) % 2 === 0)) ctx.globalAlpha = reducedMotion() ? 0.55 : 0.35;
      ctx.fillStyle = caught ? 'rgba(230,80,60,.35)' : 'rgba(79,209,197,.32)';
      ctx.beginPath(); ctx.ellipse(b.x, b.y + b.r * 1.2, b.r * 1.3, b.r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      if (!caught && b.moving && ready(walkImg)) {
        const h = size * WALK_DRAW;
        const w = h * WALK_ASPECT;
        const bob = Math.abs(Math.sin(state.timeMs / 1000 * 11)) * -2.5;
        ctx.translate(b.x, b.y + size * 0.38 + bob);
        ctx.scale(b.face, 1);
        ctx.drawImage(walkImg, -w / 2, -h * 0.98, w, h);
      } else if (ready(img)) {
        ctx.drawImage(img, b.x - size / 2, b.y - size * 0.62, size, size);
      } else {
        ctx.fillStyle = '#4fd1c5';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      drawShield(ctx);
    }

    // The shield: a soft bubble that breathes, while it is still whole.
    function drawShield(ctx) {
      const b = state.player;
      if (!(b.shield > 0) || state.status !== 'playing') return;
      const pulse = 0.5 + 0.5 * Math.sin(state.timeMs / 260);
      const r = b.r * 2.6 * (1 + 0.05 * pulse);
      const cy = b.y - b.r * 0.4;
      ctx.save();
      const g = ctx.createRadialGradient(b.x, cy, r * 0.55, b.x, cy, r);
      g.addColorStop(0, 'rgba(127,232,255,0)');
      g.addColorStop(1, 'rgba(127,232,255,' + (0.16 + 0.1 * pulse) + ')');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(b.x, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(190,245,255,' + (0.55 + 0.3 * pulse) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(b.x, cy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    // Booha while he is out: fading copies behind him, a bob, and an angry
    // ring round him that pulses fast and changes color (he flies, so no
    // shadow on the ground).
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
      const pulse = 0.5 + 0.5 * Math.sin(state.timeMs / 55);
      const ringR = size * 0.62 * (1 + 0.14 * pulse);
      ctx.strokeStyle = ZAP_COLORS[Math.floor(state.timeMs / 120) % ZAP_COLORS.length];
      ctx.globalAlpha = 0.9 * fading;
      ctx.lineWidth = 2.5 + 2.5 * pulse;
      ctx.beginPath(); ctx.arc(hp.x, hp.y + bob, ringR, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 0.3 * fading * (1 - pulse);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(hp.x, hp.y + bob, ringR * (1.2 + 0.25 * pulse), 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = fading;
      ctx.translate(hp.x, hp.y + bob);
      ctx.scale(hp.face, 1);
      if (ready(img)) ctx.drawImage(img, -size / 2, -size / 2, size, size);
      else { ctx.fillStyle = '#ffd21f'; ctx.beginPath(); ctx.arc(0, 0, HELPER_R, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }

    // Cues since the last call, for the page: shot, hit, down, wave, close
    // (a scarecrow came near), boohaReady (Booha meter full), summon, smash
    // (Booha took one down), helperGone, shield (the shield broke), boss (the
    // big one walks in), call (it called in helpers), aim and dash (the field
    // boss's charge), collapse (a scarecrow turned to
    // straw at dawn; every other one, for the sound).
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
      get remainingMs() { return Math.max(0, DURATION_MS - state.timeMs); },
      get bossHits() { return state.boss ? Math.max(0, state.boss.hp) : null; }
    };
  }

  const api = {
    DAWN_STAGGER_MS, DAWN_SPREAD_MS, DAWN_SETTLE_MS, CAUGHT_MS, SHIELD_SAFE_MS,
    BOSS_MAX_TIER, BOSS_SAFE_MS, BOSS_CALL_MS, BOSS_KINDS, bossFor, bossTierOf,
    FIELD_HP, FIELD_AIM_MS, FIELD_DASH_MS, FIELD_WALK_MS,
    DURATION_MS, GRACE_MS, LANDSCAPE, PORTRAIT, MAX_SCARECROWS, MAX_BULLETS, KINDS, AREA_MIX,
    PLAYER_R, STEP_MS, STILL_MS, HELPER_MS, CHARGE_KILLS, START_CHARGE_PER_POWER, ZAP_COLORS,
    worldFor, createHorde
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BoohaMillersburgHorde = api;
})(typeof window !== 'undefined' ? window : null);
