/* Booha Destruction: what each ghost does when you tap in the air, and how it
   leaves. One tap a flight (Nightmare has two). A good tap is a matter of timing,
   so mashing wastes it.

     Yellow  BOO! Blocks near him are thrown into the air and crack when they land.
     Heavy   drops straight down like an anvil, through whatever breaks.
     Rock    drills in a straight line, the way he was flying, through four blocks.
     Ice     freezes the blocks near him into one lump. The next hit, his own or
             the next ghost's, shatters all of it.
     Fire    flares up for a moment. A block he meets while flaring he sticks to,
             and the fire climbs from block to block.
     Princess   splits into three, who fly on side by side.
     Rainbow    turns the blocks near her into bubbles. They float up and pop.
     Nightmare  vanishes and drifts through the blocks. The second tap brings him
                out right there, and he charges back the way he came.
     Monster    opens his mouth and swallows the next five blocks whole. When he
                leaves he burps the pieces out again, and they still hurt.
     Ultimate   stops, pulls in everything near, then BOOM. Without a tap he only
                blows up where he first hits, and not as far.

   The engine calls: canTap, tap, step (before a ghost moves), touch (it met a
   block; true = handled here), blocks (every step: fire and bubbles), leave /
   leaving (the exit), under / over / bubbleOn (drawing).
   It hands over its own tools once, through init(kit). */
(function () {
  'use strict';

  const BOO_REACH = 135, ICE_REACH = 118, SLAM_REACH = 105;
  const DRILL_SPEED = 17, DRILL_STEPS = 24, DRILL_BLOCKS = 4;
  const FIRE_JUMPS = 9, FIRE_GAP = 34, BURN_STEPS = 34, FLARE_STEPS = 20;
  const FAN = 0.3, BUBBLE_REACH = 128, BUBBLES = 8, BUBBLE_STEPS = 44;
  const GONE_STEPS = 75, BACK_SPEED = 18, BACK_BLOCKS = 3, BACK_REACH = 16;
  const BITES = 5, HUNGRY_STEPS = 18, BITE_REACH = 12, PULL_REACH = 215, PULL_STEPS = 40;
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
        if (block.clump || block.bubble) return;  // held fast in the ice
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
    fire(b) { b.flare = FLARE_STEPS; b.radius = b.baseRadius * 1.15; k.sound('flare', { x: b.x }); k.note('BURN!', b.x, b.y - 50, 'orange'); k.wave(b.x, b.y, '#ff9a3c', 70); },
    princess(b) {
      const speed = Math.max(12, Math.hypot(b.vx, b.vy)), way = Math.atan2(b.vy, b.vx);
      k.sound('split', { x: b.x }); k.note('ONE, TWO, THREE!', b.x, b.y - 50, 'pink'); k.wave(b.x, b.y, '#ff9fd6', 70);
      [-FAN, FAN].forEach(turn => k.sister(b, Math.cos(way + turn) * speed, Math.sin(way + turn) * speed));
      times(8, () => k.sparkle(b.x + between(-20, 20), b.y + between(-20, 20), '#ffc4e6'));
    },
    rainbow(b) {
      k.sound('bubbles', { x: b.x }); k.note('BUBBLES!', b.x, b.y - 50, 'mint');
      ['#ff6f91', '#ffd166', '#7be495', '#6ec6ff', '#c59bff'].forEach((col, i) => k.wave(b.x, b.y, col, BUBBLE_REACH - i * 16));
      near(b.x, b.y, BUBBLE_REACH).sort((p, q) => reach(b.x, b.y, p) - reach(b.x, b.y, q)).slice(0, BUBBLES).forEach((block, i) => bubble(block, i * 3));
      k.support();
      b.vy = Math.min(b.vy, -3);
    },
    nightmare(b) {
      if (b.gone) { comeBack(b); return; }
      b.gone = { t: 0 }; b.vx *= 0.62; b.vy *= 0.5;
      k.sound('vanish', { x: b.x }); k.poof(b.x, b.y);
    },
    monster(b) { b.hungry = { left: BITES, t: HUNGRY_STEPS }; k.sound('open', { x: b.x }); k.note('AAAAH!', b.x, b.y - 54, 'mint'); },
    ultimate(b) {
      b.pull = { t: 0 }; b.vx = b.vy = 0;
      k.sound('pull', { x: b.x }); k.shake(5);
      near(b.x, b.y, PULL_REACH).forEach((block, i) => {
        if (block.clump || k.blocked(block, 'ultimate', 'hit')) return;
        Object.assign(block, { held: { far: 26 + (i % 4) * 16, turn: Math.atan2(block.y - b.y, block.x - b.x) }, falling: false, thrown: false, vx: 0, vy: 0, burning: false });
      });
      k.support();
    }
  };

  function canTap(b) {
    if (!b || !b.launched || (b.tapped && !(b.gone && b.gone.t > 5)) || b.fuse || b.leaving || b.tell || b.confettiFired || !TAP[b.power]) return false;
    return b.trailTimer > 3 && k.FLOOR_Y - b.y - b.radius > 12;       // in the air, clear of the sling
  }
  function tap(b) {                              // 'more' = one more tap to come
    if (!canTap(b)) return false;
    b.tapped = true;
    TAP[b.power](b);
    return b.gone ? 'more' : true;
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
    if (b.gone) {                                // Nightmare, nowhere to be seen
      b.vy -= k.GRAVITY * 0.65 * k.gs.timeScale;
      if (++b.gone.t > GONE_STEPS || k.FLOOR_Y - b.y - b.radius < 14) { b.gone = null; k.poof(b.x, b.y); }      // too late
    }
    if (b.back && --b.back.t <= 0) b.back = null;
    if (b.back) b.vy -= k.GRAVITY * 0.7 * k.gs.timeScale;
    if (b.hungry) {
      near(b.x, b.y, b.radius + BITE_REACH).forEach(block => bite(b, block));
      if (b.hungry && --b.hungry.t <= 0) b.hungry = null;
    }
    if (b.pull) {                                // Ultimate, holding his breath
      const u = ++b.pull.t / PULL_STEPS;
      standing().forEach(block => {
        const h = block.held; if (!h) return;
        h.turn += 0.03 + u * 0.12;
        block.x += (b.x + Math.cos(h.turn) * h.far - block.x) * (0.03 + u * 0.12);
        block.y += (Math.min(k.FLOOR_Y - block.h / 2, b.y + Math.sin(h.turn) * h.far * 0.7) - block.y) * (0.03 + u * 0.12);
        block.shake = u * 0.5;
      });
      k.shake(2 + u * 4);
      if (u >= 1) { b.pull = null; k.leave(b); }
      return true;
    }
    return false;
  }

  // Nightmare steps out of the dark: what he stands in cracks, then he charges.
  function comeBack(b) {
    b.gone = null; b.back = { t: 30, blocks: BACK_BLOCKS, met: new Set() };
    k.sound('appear', { x: b.x }); k.note('PEEKABOO!', b.x, b.y - 50, 'lilac'); k.poof(b.x, b.y); k.shake(9);
    near(b.x, b.y, b.radius + BACK_REACH).forEach(block => k.damage(block, 2, block.x, block.y, 14, k.gs.blocks.indexOf(block), true, 'nightmare'));
    b.vx = -BACK_SPEED; b.vy = -1.5;
  }
  // Monster: gulp. The whole block, whatever it is made of.
  function bite(b, block) {
    if (!b.hungry || block.broken) return;
    k.damage(block, block.hp, block.x, block.y, 9, k.gs.blocks.indexOf(block), true, null);
    if (!block.broken) return;
    block.eaten = true; b.full = (b.full || 0) + 1; b.vx *= 0.88; b.vy *= 0.9;
    b.radius = b.baseRadius * (1 + b.full * 0.13);
    k.sound('chomp', { n: b.full, x: b.x });
    if (--b.hungry.left <= 0) { b.hungry = null; k.note('YUM!', b.x, b.y - b.radius - 16, 'mint'); }
  }
  // Rainbow: a block in a bubble weighs nothing and breaks when it pops.
  function bubble(block, wait) {
    if (block.broken || block.bubble || block.clump || k.blocked(block, 'rainbow', 'hit') || k.blocked(block, 'rainbow', 'convert')) return false;
    Object.assign(block, { bubble: { t: -(wait || 0), sway: Math.random() * 6 }, look: block.look || block.material, material: 'bubble', hic: 0, hp: 1, maxHp: 1, falling: false, thrown: false, vx: 0, vy: 0, burning: false });
    return true;
  }
  function float() {
    k.gs.blocks.forEach((block, idx) => {
      const o = block.bubble; if (!o || block.broken) return;
      if (++o.t < 0) return;
      block.y -= Math.min(2.4, 0.4 + o.t * 0.08); block.x += Math.sin(o.t * 0.16 + o.sway) * 0.9;
      // It bumps what is still standing above it, and both feel it.
      const above = standing().find(q => q !== block && !q.bubble && !q.falling && Math.abs(q.x - block.x) < (q.w + block.w) / 2 - 4 && q.y < block.y && q.y + q.h / 2 > block.y - block.h / 2 + 3);
      if (o.t < BUBBLE_STEPS && !above) return;
      k.sound('pop', { x: block.x }); k.wave(block.x, block.y, '#ffffff', 46);
      if (above) k.damage(above, 1, above.x, above.y + above.h / 2, 8, k.gs.blocks.indexOf(above), true, null);
      k.damage(block, 1, block.x, block.y, 8, idx, true, null);
    });
  }
  function endDrill(b) { b.drill = null; b.vx *= 0.35; b.vy *= 0.35; }

  // ── Meeting a block ────────────────────────────────────────
  function touch(b, block, idx, x, y, speed) {
    if (b.gone) return true;                     // straight through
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
    if (b.hungry) { bite(b, block); if (block.broken) return true; }
    if (b.back) {
      if (b.back.met.has(block)) return true;
      b.back.met.add(block);
      k.hit(block.material, speed, x);
      k.damage(block, 2, x, y, speed, idx, true, 'nightmare');
      if (--b.back.blocks <= 0) { b.back = null; b.vx *= 0.35; }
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
    } },
    princess: { steps: 46, at(b, u) {            // hearts carry her up
      b.look = { y: -u * u * 230, x: Math.sin(u * 7) * 12, turn: Math.sin(u * 7) * 0.16, alpha: 1 - Math.max(0, u - 0.6) / 0.4 };
      if (b.leaving.t % 3 === 1) k.heart(b.x + b.look.x + between(-24, 24), b.y + b.look.y + between(0, 26));
    } },
    rainbow: { steps: 48, at(b, u) {             // she slides away down her own rainbow
      const a = Math.PI * Math.min(1, u * 1.15), wide = 120;
      b.look = { x: wide - Math.cos(a) * wide, y: -Math.sin(a) * wide, turn: (u - 0.5) * 0.9, sx: 1 - u * 0.5, sy: 1 - u * 0.5, alpha: 1 - Math.max(0, u - 0.7) / 0.3 };
      b.arc = { u: Math.min(1, u * 1.3), wide, alpha: 1 - Math.max(0, u - 0.65) / 0.35 };
    } },
    nightmare: { steps: 44, at(b, u) {           // the lights go down, and he is not there
      const t = b.leaving.t;
      k.dim(t < 24 ? t / 24 : 1 - (t - 24) / 20);
      b.look = { x: t % 6 < 2 ? between(-7, 7) : 0, sx: 1 + u * 0.35, sy: 1 + u * 0.35, alpha: t > 29 ? 0 : 1 - t / 40 };
      if (t === 30) k.poof(b.x, b.y);
    } },
    monster: { steps: 46, at(b, u) {             // urp. Excuse me.
      const t = b.leaving.t, swell = t < 14 ? t / 14 : 0, small = clamp((t - 24) / 22, 0, 1);
      b.look = { sx: (1 + swell * 0.24) * (1 - small * 0.9), sy: (1 + swell * 0.16 - (t >= 14 && t < 20 ? 0.24 : 0)) * (1 - small * 0.9), y: b.radius * small * 0.9, alpha: 1 - Math.max(0, small - 0.7) / 0.3 };
      if (t === 14) { k.note('BURP!', b.x, b.y - b.radius - 14, 'mint'); k.shake(8); k.wave(b.x, b.y - 10, '#8dff9f', 120); k.spit(b.x, b.y - b.radius * 0.5, (b.full || 0) * 4); }
    } }
  };
  function leave(b) {                            // false: no exit of its own here
    const exit = LEAVE[b.power];
    if (!exit || b.leaving) return !!exit;
    b.leaving = { t: 0 }; b.stuck = b.drill = b.gone = b.back = b.hungry = null; b.anvil = false; b.flare = 0;
    if (b.power !== 'monster') b.radius = b.baseRadius;
    k.sound('leave', { who: k.id(b), x: b.x });
    return true;
  }
  function leaving(b) {                          // true when it is gone
    const exit = LEAVE[b.power], u = ++b.leaving.t / exit.steps;
    exit.at(b, Math.min(1, u));
    return u >= 1;
  }

  // ── Drawing ────────────────────────────────────────────────
  // Behind the ghost.
  function under(ctx, b) {
    if (b.arc) {
      ctx.save(); ctx.globalAlpha = Math.max(0, b.arc.alpha) * 0.85; ctx.lineWidth = 8;
      ['#ff5d73', '#ff9f45', '#ffe066', '#6ee787', '#5cb8ff', '#b28dff'].forEach((col, i) => {
        ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(b.x + b.arc.wide, b.y + 14, b.arc.wide + 20 - i * 8, Math.PI, Math.PI * (1 + b.arc.u)); ctx.stroke();
      });
      ctx.restore();
    }
    if (b.gone) {                                // only a shimmer to follow
      ctx.save(); ctx.strokeStyle = ctx.fillStyle = '#eeb0ff'; ctx.globalAlpha = 0.85 + 0.15 * Math.sin(b.gone.t * 0.3); ctx.lineWidth = 5; ctx.setLineDash([12, 10]); ctx.lineDashOffset = b.gone.t * 2;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.radius + 6, 0, Math.PI * 2); ctx.stroke();
      [-11, 11].forEach(x => { ctx.beginPath(); ctx.ellipse(b.x + x, b.y - 2, 5, 8, 0, 0, Math.PI * 2); ctx.fill(); });      // two eyes
      ctx.restore();
    }
    if (b.pull) {
      const t = b.pull.t; ctx.save(); ctx.lineCap = 'round';
      ['#ff5eb8', '#ffd166', '#5cd6ff'].forEach((col, i) => {
        const r = PULL_REACH * (1 - ((t / PULL_STEPS + i / 3) % 1));
        ctx.strokeStyle = col; ctx.globalAlpha = 0.75 * (1 - r / PULL_REACH); ctx.lineWidth = 7;
        ctx.beginPath(); ctx.arc(b.x, b.y, r, t * 0.2 + i * 2, t * 0.2 + i * 2 + 4.4); ctx.stroke();
      });
      ctx.restore();
    }
  }
  // On the ghost (0,0 is the middle of it).
  function over(ctx, b) {
    if (!b.hungry && !(b.leaving && b.power === 'monster' && b.leaving.t > 13 && b.leaving.t < 24)) return;
    const w = b.radius * 0.62, h = b.radius * (b.hungry ? 0.42 + 0.2 * Math.sin(b.hungry.t * 0.9) : 0.4), y = b.radius * 0.42;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(0, y, w, h, 0, 0, Math.PI * 2); ctx.fillStyle = '#4a0d24'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#123d1c'; ctx.stroke();
    ctx.clip(); ctx.fillStyle = '#ff7b93'; ctx.beginPath(); ctx.ellipse(0, y + h, w * 0.6, h * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fffbe8';
    for (let i = -2; i <= 2; i++) { const x = i * w * 0.4; ctx.beginPath(); ctx.moveTo(x - w * 0.18, y - h); ctx.lineTo(x + w * 0.18, y - h); ctx.lineTo(x, y - h * 0.35); ctx.fill(); }
    ctx.restore();
  }
  function bubbleOn(ctx, block) {
    const w = block.w / 2 + 12, h = Math.max(block.h / 2 + 12, w * 0.5), grow = clamp((block.bubble.t + 12) / 14, 0.2, 1);
    ctx.save(); ctx.translate(block.x, block.y); ctx.scale(grow, grow);
    ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(214,240,255,0.24)'; ctx.fill();
    [['#ff9ecb', 0], ['#ffe58a', 1.6], ['#8df0c0', 3.2], ['#9fc4ff', 4.7]].forEach(([col, at]) => { ctx.strokeStyle = col; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, at, at + 1.7); ctx.stroke(); });
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.ellipse(0, 0, w * 0.8, h * 0.72, 0, 3.6, 4.3); ctx.stroke();
    ctx.restore();
  }

  window.DestructionTricks = {
    init(kit) { k = kit; },
    canTap, tap, step, touch, floor, shatter, ignite, bubble, leave, leaving, under, over, bubbleOn,
    blocks() { burn(); float(); },
    adrift: block => !!(block.bubble || block.held),      // in the air, and staying there for now
    has: power => !!TAP[power]
  };
})();
