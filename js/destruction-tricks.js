/* Booha Destruction: what each ghost does when you tap in the air, and how it
   leaves. One tap a flight. A good tap is a matter of timing, so mashing wastes it.

     Yellow  BOO! Blocks near him are thrown into the air and crack when they land.
     Heavy   drops straight down like an anvil, through whatever breaks.
     Rock    drills in a straight line, the way he was flying, through four blocks.
     Ice     freezes the blocks near him into one lump. The next hit, his own or
             the next ghost's, shatters all of it.
     Fire    flares up for a moment. A block he meets while flaring he sticks to,
             and the fire climbs from block to block.
   (The other five still do their tricks by themselves; they are next.)

   The engine calls: canTap, tap, step (before a ghost moves), touch (it met a
   block; true = handled here), leave / leaving (the exit), draw helpers.
   It hands over its own tools once, through init(kit). */
(function () {
  'use strict';

  const BOO_REACH = 135, ICE_REACH = 118, SLAM_REACH = 105;
  const DRILL_SPEED = 17, DRILL_STEPS = 24, DRILL_BLOCKS = 4;
  const FIRE_JUMPS = 9, FIRE_GAP = 34, BURN_STEPS = 34, FLARE_STEPS = 20;
  let k = null;

  const between = (a, b) => a + Math.random() * (b - a);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const times = (n, fn) => { for (let i = 0; i < n; i++) fn(i); };

  // From a point to the nearest edge of a block.
  function reach(x, y, block) {
    return Math.hypot(x - clamp(x, block.x - block.w / 2, block.x + block.w / 2), y - clamp(y, block.y - block.h / 2, block.y + block.h / 2));
  }
  const standing = () => k.gs.blocks.filter(b => !b.broken);
  const near = (x, y, far) => standing().filter(b => reach(x, y, b) < far);

  // ── The taps ───────────────────────────────────────────────
  const TAP = {
    normal(b) {
      k.sound('boo', { x: b.x }); k.pop('boo');
      k.wave(b.x, b.y, '#fff6c8', BOO_REACH); k.wave(b.x, b.y, '#ffc93d', BOO_REACH * 0.7);
      k.shake(8); b.booAt = 1;
      near(b.x, b.y, BOO_REACH).forEach(block => {
        if (block.clump) return;                  // held fast in the ice
        const side = Math.sign(block.x - b.x) || 1, close = 1 - reach(b.x, b.y, block) / BOO_REACH;
        Object.assign(block, { falling: true, thrown: true, vx: side * (3 + 5 * close), vy: -(5 + 6 * close), shake: 1, hitFlash: 1 });
        k.dust(block.x, block.y + block.h / 2);
      });
      k.support();
      b.vx *= 0.4; b.vy = -6;
    },
    heavy(b) { b.anvil = true; b.vx *= 0.12; b.vy = 20; b.turn = 0; k.sound('anvil', { x: b.x }); k.note('BONK!', b.x, b.y - 50, 'orange'); },
    rock(b) {
      const speed = Math.hypot(b.vx, b.vy) || 1;
      b.drill = { left: DRILL_STEPS, blocks: DRILL_BLOCKS, met: new Set() };
      b.vx = b.vx / speed * DRILL_SPEED; b.vy = b.vy / speed * DRILL_SPEED;
      k.sound('drill', { x: b.x }); k.note('DRRRR!', b.x, b.y - 46, 'cream');
    },
    ice(b) {
      k.sound('freeze', { x: b.x }); k.note('FREEZE!', b.x, b.y - 46, 'blue');
      k.wave(b.x, b.y, '#dff6ff', ICE_REACH); k.wave(b.x, b.y, '#8fdcff', ICE_REACH * 0.7); k.shake(4);
      near(b.x, b.y, ICE_REACH).forEach(block => {
        if (k.blocked(block, 'ice', 'hit') || k.blocked(block, 'ice', 'freeze')) return;
        Object.assign(block, { clump: true, frozen: true, falling: false, thrown: false, vx: 0, vy: 0, burning: false });
        k.ice(block.x, block.y, block.w * 0.6, block.h * 0.6);
      });
    },
    fire(b) { b.flare = FLARE_STEPS; b.radius = b.baseRadius * 1.15; k.sound('flare', { x: b.x }); k.note('BURN!', b.x, b.y - 50, 'orange'); k.wave(b.x, b.y, '#ff9a3c', 70); }
  };

  function canTap(b) {
    if (!b || !b.launched || b.tapped || b.leaving || b.tell || b.confettiFired || !TAP[b.power]) return false;
    return b.trailTimer > 3 && k.FLOOR_Y - b.y - b.radius > 12;       // in the air, clear of the sling
  }
  function tap(b) {
    if (!canTap(b)) return false;
    b.tapped = true;
    TAP[b.power](b);
    return true;
  }

  // ── In flight ──────────────────────────────────────────────
  // Before the ghost moves. Returns true when this step is all done here.
  function step(b) {
    if (b.booAt) b.booAt = b.booAt > 14 ? 0 : b.booAt + 1;
    if (b.anvil) { b.vx *= 0.9; b.vy = Math.max(b.vy, 20); }
    if (b.drill) {
      if (--b.drill.left <= 0) endDrill(b);
      else { b.vy -= k.GRAVITY * k.gs.timeScale; if (b.drill.left % 2) k.chips(b.x, b.y, b.vx, b.vy); if (b.drill.left % 9 === 0) k.sound('drill', { x: b.x }); }
    }
    if (b.flare && --b.flare <= 0) { b.flare = 0; b.radius = b.baseRadius; }      // too early: it burns out
    if (b.stuck) {                               // Fire, holding on while it climbs
      b.stuck.t++;
      if (b.stuck.t % 3 === 0) k.ember(b.x + between(-16, 16), b.y - 10);
      if (b.stuck.t > 30 && !standing().some(o => o.burning)) { b.stuck = null; k.leave(b); }
      return true;
    }
    return false;
  }
  function endDrill(b) { b.drill = null; b.vx *= 0.35; b.vy *= 0.35; }

  // ── Meeting a block ────────────────────────────────────────
  function touch(b, block, idx, x, y, speed) {
    if (block.clump) { shatter(x, y); b.vx *= 0.75; b.vy *= 0.75; return true; }
    if (b.anvil && !k.blocked(block, 'heavy', 'hit')) {
      k.hit(block.material, speed, x);
      k.damage(block, 3, x, y, speed, idx, true, 'heavy');
      if (block.broken) { b.vy = Math.max(16, b.vy * 0.9); return true; }
      b.anvil = false; b.vy = -6; k.sound('slam', { x: b.x }); k.shake(7);
      return true;
    }
    if (b.anvil) b.anvil = false;
    if (b.drill) {
      if (b.drill.met.has(block)) return true;
      if (k.blocked(block, 'rock', 'hit')) { b.drill = null; return false; }
      b.drill.met.add(block);
      k.hit(block.material, speed, x);
      k.damage(block, 2, x, y, speed, idx, true, 'rock');
      if (b.drill && --b.drill.blocks <= 0) endDrill(b);
      return true;
    }
    if (b.flare && !k.blocked(block, 'fire', 'hit') && !k.blocked(block, 'fire', 'burn')) {
      b.flare = 0; b.stuck = { t: 0 }; b.vx = b.vy = 0;
      k.gs.booha.damageThisShot = 1;
      k.sound('ignite', { x }); k.scorch(x, y);
      ignite(block, FIRE_JUMPS);
      return true;
    }
    return false;
  }
  function floor(b) {                            // the anvil lands: everything beside it jumps
    if (!b.anvil) return;
    b.anvil = false; b.vy = -5; b.vx = 0;
    k.sound('slam', { x: b.x }); k.shake(13); k.wave(b.x, k.FLOOR_Y, '#ffb14a', SLAM_REACH + 30);
    times(3, i => k.dust(b.x + (i - 1) * 45, k.FLOOR_Y));
    near(b.x, k.FLOOR_Y - 20, SLAM_REACH).forEach(block => {
      if (!k.blocked(block, 'heavy', 'hit')) k.damage(block, 1, block.x, block.y, 12, k.gs.blocks.indexOf(block), true, 'heavy');
    });
  }

  // ── Ice: the whole lump goes at once ───────────────────────
  function shatter(x, y) {
    const lump = standing().filter(b => b.clump);
    if (!lump.length) return;
    k.sound('shatter', { x }); k.shake(9); k.wave(x, y, '#e8fbff', 150);
    lump.forEach(b => { b.clump = b.frozen = false; });
    lump.forEach(b => {
      if (b.broken) return;
      k.ice(b.x, b.y, b.w, b.h);
      k.damage(b, b.hp, b.x, b.y, 12, k.gs.blocks.indexOf(b), true, null);
    });
  }

  // ── Fire: each block burns, then hurts, and passes it on ───
  function ignite(block, jumps) {
    if (block.broken || block.burning || block.clump || k.blocked(block, 'fire', 'burn') || k.blocked(block, 'fire', 'hit')) return false;
    Object.assign(block, { burning: true, burnTimer: BURN_STEPS, burnJumps: jumps, burns: (block.burns || 0) + 1 });
    return true;
  }
  function touching(a, b) {
    return Math.max(Math.abs(a.x - b.x) - (a.w + b.w) / 2, Math.abs(a.y - b.y) - (a.h + b.h) / 2) < FIRE_GAP;
  }
  function burn() {
    k.gs.blocks.forEach((block, idx) => {
      if (!block.burning) return;
      if (block.broken) { block.burning = false; return; }
      block.burnTimer--;
      if (block.burnTimer % 5 === 0) k.ember(block.x + between(-block.w / 2, block.w / 2), block.y - block.h / 2);
      if (block.burnJumps > 0 && block.burnTimer === BURN_STEPS - 13) {      // up first, then sideways
        const next = standing().filter(o => o !== block && !o.burning && !o.burns && touching(block, o)).sort((a, b) => a.y - b.y);
        const lit = next.find(o => ignite(o, block.burnJumps - 1));
        if (lit) k.sound('climb', { n: FIRE_JUMPS - block.burnJumps, x: lit.x });
      }
      if (block.burnTimer > 0) return;
      block.burning = false;
      k.damage(block, 1, block.x, block.y, 8, idx, true, 'fire');
      if (!block.broken && block.burns < 3) ignite(block, 0);
    });
  }

  // ── Exits ──────────────────────────────────────────────────
  // Each lasts about half a second. b.look = how to draw it just now.
  const LEAVE = {
    normal: { steps: 40, at(b, u) {              // a bow, and up he goes
      const bow = u < 0.5 ? Math.sin(u * 2 * Math.PI) : 0, up = Math.max(0, u - 0.5) * 2;
      b.look = { turn: bow * 0.55, y: -up * up * 90, sx: 1 + bow * 0.08, sy: 1 - bow * 0.16, alpha: 1 - up };
      if (up && b.leaving.t % 4 === 0) k.sparkle(b.x + between(-22, 22), b.y - up * 80, '#ffe98a');
    } },
    heavy: { steps: 38, at(b, u) {               // too heavy for the floor
      if (b.leaving.t === 5) { k.shake(6); times(2, i => k.dust(b.x - 24 + i * 48, k.FLOOR_Y)); }
      b.look = { y: Math.max(0, u - 0.12) * b.radius * 3.4, x: Math.sin(b.leaving.t * 1.6) * 2, sink: true };
    } },
    rock: { steps: 34, at(b, u) {                // a crack, then a heap of pebbles
      b.look = { x: u < 0.4 ? Math.sin(b.leaving.t * 2.4) * 4 : 0, sy: 1 - u * 0.25, alpha: u < 0.45 ? 1 : 0 };
      if (b.leaving.t === 16) times(12, () => k.pebble(b.x + between(-24, 24), b.y + between(-26, 20)));
    } },
    ice: { steps: 38, at(b, u) {                 // whoops, slippery
      const way = b.leaving.way = b.leaving.way || (b.vx < 0 ? -1 : 1);
      b.look = { x: way * u * u * 340, turn: way * u * 0.5, alpha: 1 - Math.max(0, u - 0.55) / 0.45 };
      if (b.leaving.t % 3 === 0) k.vapor(b.x + b.look.x, k.FLOOR_Y - 8);
    } },
    fire: { steps: 40, at(b, u) {                // burns down to a wisp
      const s = Math.max(0.08, 1 - u * 0.95);
      b.look = { sx: s, sy: s * (1 + 0.2 * Math.sin(b.leaving.t)), y: b.radius * (1 - s) * 0.9 - Math.max(0, u - 0.7) * 90, alpha: u > 0.85 ? (1 - u) / 0.15 : 1 };
      if (b.leaving.t % 3 === 0) k.ember(b.x + between(-14, 14) * s, b.y + b.look.y);
    } }
  };
  function leave(b) {                            // false: no exit of its own here
    const exit = LEAVE[b.power];
    if (!exit || b.leaving) return !!exit;
    b.leaving = { t: 0 }; b.stuck = null; b.anvil = false; b.flare = 0; b.drill = null;
    b.radius = b.baseRadius;
    k.sound('leave', { who: k.id(b), x: b.x });
    return true;
  }
  function leaving(b) {                          // true when it is gone
    const exit = LEAVE[b.power], u = ++b.leaving.t / exit.steps;
    exit.at(b, Math.min(1, u));
    return u >= 1;
  }

  window.DestructionTricks = {
    init(kit) { k = kit; },
    canTap, tap, step, touch, floor, shatter, burn, ignite, leave, leaving,
    has: power => !!TAP[power]
  };
})();
