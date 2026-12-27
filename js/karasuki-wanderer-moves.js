/*
 * Karasuki Wanderer movement: who moves, where, and how.
 *
 * js/karasuki.js calls tick() for each Wanderer before drawing, and
 * js/karasuki-wanderer-draw.js calls drawUnder() and pose() while drawing.
 * A Wanderer with no entry in PEOPLE stands where he always did.
 *
 * Each walks a loop: his own spot first, then the points listed here. Points
 * are where his FEET are, in world pixels. `usual` is his first spot's loop,
 * `other` the loop for the second layout a room shows on other visits. The
 * loops keep his picture off the exit arrows, doors and arcade games
 * (tests/karasuki-wanderer-moves.test.cjs measures this).
 *
 * He stands still while he talks, while he is a card host, until his entry
 * has finished, and always when the player asked for less motion.
 */
(function () {
  'use strict';

  const HORIZON = 130;          // where the ground meets the trees
  const TALK_REST = 3;          // seconds he waits after his bubble goes
  const POLITE = 6;             // seconds he waits for Booha to say something
  const DIR = './assets/img/wanderers/';

  // face: which way each picture looks, 1 right or -1 left (first, map pose).
  // foot: how far down each picture the feet are, 0..1.
  // half: half the body's width, as a share of his size, for taps.
  const PEOPLE = Object.freeze({
    'Jamariko':  { style: 'scoot',   speed: 24, rest: [4, 7],     face: [1, -1],  foot: [0.731, 0.730], half: 0.62,
      usual: [[1000, 402], [940, 436]], other: [[940, 472], [1000, 424]] },
    'Robert':    { style: 'waddle',  speed: 44, rest: [4, 6.5],   face: [-1, -1], foot: [0.945, 0.945], half: 0.56, watch: 'robert-map-alt.webp',
      usual: [[905, 500], [800, 528], [890, 560], [1010, 512]], other: [[645, 560], [745, 596], [650, 628]] },
    'Mouhitome': { style: 'unseen',  speed: 0,  rest: [0.7, 1.2], face: [-1, -1], foot: [0.938, 0.938], half: 0.42,
      usual: [[560, 572], [680, 600], [860, 580], [985, 610]], other: [[660, 606], [850, 610], [960, 640]] },
    'Shoganai':  { style: 'glide',   speed: 26, rest: [0, 0],     face: [1, -1],  foot: [0.988, 0.988], half: 0.5,
      usual: [[760, 412], [835, 455], [730, 480]], other: [[665, 412], [770, 440], [670, 476]] },
    'Tom Katsu': { style: 'float',   speed: 30, rest: [4.5, 8],   face: [-1, 1],  foot: [0.878, 0.879], half: 0.62,
      usual: [[850, 412], [935, 446]], other: [[885, 522], [845, 596], [950, 622]] },
    'Gorogui':   { style: 'slither', speed: 34, rest: [2, 4.5],   face: [1, 1],   foot: [0.952, 0.945], half: 0.46,
      usual: [[745, 424], [840, 462], [905, 412]], other: [[868, 572], [905, 616], [1040, 618]] },
  });

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const between = pair => pair[0] + Math.random() * (pair[1] - pair[0]);
  const ready = img => !!(img && img.complete && img.naturalWidth > 0);
  const drawKit = () => window.KarasukiWandererDraw;
  const poseScale = w => (window.KarasukiWandererPoses ? window.KarasukiWandererPoses.poseScale(w) : 1);
  const mapPose = w => (w.frames && w.frames.length > 2 ? 1 : 0);

  let calmQuery = null;
  function calm() {
    if (!calmQuery && typeof window.matchMedia === 'function') calmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    return !!(calmQuery && calmQuery.matches);
  }

  // The height a picture is drawn at, before any scaling.
  function drawnHeight(img, size) {
    const ratio = img.naturalWidth / img.naturalHeight;
    return ratio >= 1 ? size * 2 / ratio : size * 2;
  }
  // Nearer is bigger, a little less than the ground itself says.
  function sizeAt(y, homeY) {
    return clamp(Math.pow(Math.max(1, y - HORIZON) / Math.max(1, homeY - HORIZON), 0.7), 0.8, 1.3);
  }
  function homeFeet(def, foot, ratio, scale) {
    const h = ratio >= 1 ? def.size * 2 / ratio : def.size * 2;
    return def.y + h / 2 - (1 - foot) * h * (scale || 1);
  }

  function begin(w, who, img) {
    const layout = mapPose(w), h = drawnHeight(img, w.size);
    const homeY = w.y + h / 2 - (1 - who.foot[layout]) * h * poseScale(w);
    return {
      points: [[w.x, homeY]].concat(layout ? who.other : who.usual), homeY, i: 0,
      x: w.x, y: homeY, vx: 0, vy: 0, wait: 1.2 + Math.random() * 2, walking: false,
      go: 0, t: Math.random() * 9, flip: 1, tilt: 0, lean: 0, tall: 1, wide: 1, lift: 0, rear: 0,
      hopAt: 0, puffs: [], shape: layout,
    };
  }

  const face = (w, m, who, dx) => { if (Math.abs(dx) > 4) m.flip = (dx > 0 ? 1 : -1) * who.face[m.shape]; };

  // One step along the loop. Returns true on arrival.
  function walk(m, speed, dt) {
    const to = m.points[m.i], dx = to[0] - m.x, dy = to[1] - m.y, d = Math.hypot(dx, dy), s = speed * dt;
    if (d <= Math.max(s, 1)) { m.x = to[0]; m.y = to[1]; return true; }
    m.x += dx / d * s; m.y += dy / d * s;
    return false;
  }
  function setOff(w, m, who) {
    m.i = (m.i + 1) % m.points.length; m.walking = true; m.from = [m.x, m.y];
    face(w, m, who, m.points[m.i][0] - m.x);
  }
  // Rest, then walk to the next point. He waits a little when Booha comes
  // close, who may want to talk, then goes on.
  function stroll(w, m, who, dt, booha, near, speed) {
    m.met = near < 130 ? (m.met || 0) + dt : 0;
    const waiting = near < 130 && m.met < POLITE;
    if (m.walking) {
      if (waiting && who.style !== 'float') { m.go += (0 - m.go) * Math.min(1, dt * 5); return; }
      m.go += (1 - m.go) * Math.min(1, dt * 3);
      if (walk(m, speed * m.go, dt)) { m.walking = false; m.wait = between(who.rest); m.rested = m.wait; }
      return;
    }
    m.go += (0 - m.go) * Math.min(1, dt * 5);
    if (near < 260 && who.style !== 'slither') face(w, m, who, booha.x - m.x);
    if (!waiting) m.wait -= dt;
    if (m.wait <= 0) setOff(w, m, who);
  }

  const STYLES = {
    // Robert: side to side, then he stops to look at his watch.
    waddle(w, m, who, dt, booha, near) {
      stroll(w, m, who, dt, booha, near, who.speed);
      m.t += dt * m.go;
      m.lift = Math.abs(Math.sin(m.t * 5.2)) * 6 * m.go; m.tilt = Math.sin(m.t * 5.2) * 0.07 * m.go;
      const looking = !m.walking && m.rested && m.wait < m.rested - 0.7 && m.wait > 0.6;
      m.shape = looking ? 1 : 0;
    },
    // Jamariko never gets up. He pushes himself along on his bottom.
    scoot(w, m, who, dt, booha, near) {
      const push = Math.max(0, Math.sin(m.t * 5));
      stroll(w, m, who, dt, booha, near, who.speed * push * 2.6);
      m.t += dt * m.go;
      const rock = Math.sin(m.t * 5) * m.go;
      m.tilt = rock * 0.05 * -m.flip * who.face[m.shape]; m.tall = 1 - rock * 0.05; m.wide = 1 + rock * 0.04;
    },
    // Tom Katsu's balloon lifts him off his feet and sets him down again.
    float(w, m, who, dt, booha, near) {
      stroll(w, m, who, dt, booha, near, who.speed);
      m.t += dt;
      let up = 0;
      if (m.walking) {
        const to = m.points[m.i], done = Math.hypot(m.x - m.from[0], m.y - m.from[1]), left = Math.hypot(to[0] - m.x, to[1] - m.y);
        const p = clamp(Math.min(done / 26, left / 34), 0, 1); up = p * p * (3 - 2 * p);
      }
      m.lift += (30 * up + 4 * up * Math.sin(m.t * 2.2) - m.lift) * Math.min(1, dt * 6);
      m.tilt = Math.sin(m.t * 1.9) * 0.10 * clamp(m.lift / 30, 0, 1);
    },
    // Shoganai has no feet. He slides, and leaves a little of himself behind.
    glide(w, m, who, dt, booha, near, now) {
      const to = m.points[m.i], dx = to[0] - m.x, dy = to[1] - m.y, d = Math.hypot(dx, dy) || 1;
      if (d < 26) m.i = (m.i + 1) % m.points.length;
      const speed = who.speed * clamp((near - 90) / 110, 0, 1), ease = Math.min(1, dt * 1.1);
      m.vx += (dx / d * speed - m.vx) * ease; m.vy += (dy / d * speed - m.vy) * ease;
      m.x += m.vx * dt; m.y += m.vy * dt; m.t += dt;
      if (Math.abs(m.vx) > 7) face(w, m, who, m.vx * 9);
      m.lean = -m.vx * 0.004; m.tall = 1 + Math.sin(m.t * 1.3) * 0.012;
      if (m.puffs.length < 14 && Math.random() < dt * 7) {
        m.puffs.push({ x: m.x + (Math.random() - 0.5) * w.size * 0.6, y: m.y - Math.random() * w.size * 0.9, r: 9 + Math.random() * 11, t: now });
      }
    },
    // Mouhitome only moves behind Booha's back. Nobody sees him do it.
    unseen(w, m, who, dt, booha, near, now) {
      const dx = m.x - booha.x, dy = m.y - booha.y;
      const seen = (dx * booha.fx + dy * booha.fy) / (near || 1) > 0.1;
      if (seen) { m.wait = Math.max(m.wait, 0.5); return; }
      m.wait -= dt;
      if (m.wait > 0) return;
      m.wait = between(who.rest);
      // The next point along, whichever way brings him closer.
      let best = -1, bestD = near;
      for (const i of [m.i - 1, m.i, m.i + 1]) {
        const p = m.points[i]; if (!p) continue;
        const d = Math.hypot(p[0] - booha.x, p[1] - booha.y);
        if (d < bestD - 12 && d > 165 && Math.hypot(p[0] - m.x, p[1] - m.y) > 1) { best = i; bestD = d; }
      }
      if (best < 0) return;
      const to = m.points[best], d = Math.hypot(to[0] - m.x, to[1] - m.y), s = Math.min(d, 78);
      m.x += (to[0] - m.x) / d * s; m.y += (to[1] - m.y) / d * s;
      if (s === d) m.i = best;
      face(w, m, who, booha.x - m.x); m.hopAt = now;
    },
    // Gorogui winds along the ground, and rises when Booha comes near.
    slither(w, m, who, dt, booha, near) {
      stroll(w, m, who, dt, booha, near, who.speed);
      m.rear += ((near < 210 ? 1 : 0) - m.rear) * Math.min(1, dt * 2.6);
      m.t += dt * (0.5 + m.go);
      m.lean = Math.sin(m.t * 2.3) * (0.05 + 0.07 * m.go); m.tall = 1 + 0.11 * m.rear + Math.sin(m.t * 1.7) * 0.012; m.wide = 1 + 0.05 * m.rear;
    },
  };

  // Ease every sway back to standing, for a Wanderer who has been spoken to.
  function settle(m, dt) {
    const k = Math.min(1, dt * 6);
    m.go -= m.go * k; m.lift -= m.lift * k; m.tilt -= m.tilt * k; m.lean -= m.lean * k; m.vx -= m.vx * k; m.vy -= m.vy * k;
    m.tall += (1 - m.tall) * k; m.wide += (1 - m.wide) * k;
  }

  // The picture he shows now: Robert changes between walking and his watch.
  function dress(w, m, who) {
    w.act = null;
    if (!who.watch) return;
    if (m.shape === mapPose(w)) return;
    let img = w.images[0];
    if (m.shape === 1) {
      if (!m.watch) { m.watch = new Image(); m.watch.src = DIR + who.watch; }
      img = m.watch;
    }
    if (ready(img)) w.act = img; else m.shape = mapPose(w);
  }

  /* env: { booha: {x, y}, speaking: name or null }. Returns true for a mover. */
  const seenAt = { x: null, y: null, fx: 0, fy: -1 };
  function tick(w, now, dt, env) {
    const who = PEOPLE[w.name], kit = drawKit();
    if (!who || w.cardHost || w.away || !kit || calm()) return false;
    const base = kit.intendedImage(w);
    if (!w.move) {
      if (!w.revealDone || !ready(base)) return false;
      w.move = begin(w, who, base);
      if (who.watch) { w.move.watch = new Image(); w.move.watch.src = DIR + who.watch; }
    }
    const m = w.move, booha = env.booha;
    if (seenAt.x === null) { seenAt.x = booha.x; seenAt.y = booha.y; }
    const bx = booha.x - seenAt.x, by = booha.y - seenAt.y, bd = Math.hypot(bx, by);
    // Past 200 px is a new room, not a step.
    if (bd > 200) { seenAt.x = booha.x; seenAt.y = booha.y; }
    else if (bd > 6) { seenAt.fx = bx / bd; seenAt.fy = by / bd; seenAt.x = booha.x; seenAt.y = booha.y; }
    const step = Math.min(0.05, Math.max(0, dt)), near = Math.hypot(booha.x - m.x, booha.y - m.y);
    if (env.speaking === w.name) { m.wait = Math.max(m.wait, TALK_REST); m.still = now + TALK_REST * 1000; }
    if (now < (m.still || 0)) { settle(m, step); if (env.speaking === w.name) face(w, m, who, booha.x - m.x); }
    else STYLES[who.style](w, m, who, step, { x: booha.x, y: booha.y, fx: seenAt.fx, fy: seenAt.fy }, near, now);
    m.puffs = m.puffs.filter(p => now - p.t < 2200);
    dress(w, m, who);
    place(w, m, who);
    return true;
  }

  // Feet to the picture's centre, which is what the rest of the page uses.
  function place(w, m, who) {
    const img = drawKit().intendedImage(w); if (!ready(img)) return;
    const h = drawnHeight(img, w.size);
    w.moveK = sizeAt(m.y, m.homeY);
    w.rx = m.x; w.ry = m.y - m.lift - h / 2 + (1 - who.foot[m.shape]) * h * poseScale(w) * w.moveK;
  }

  // A refresh in the same room makes new objects: he stays where he was.
  function carry(from, to) {
    if (!from || !to || !from.move || to.cardHost) return;
    ['move', 'moveK', 'rx', 'ry', 'act'].forEach(key => { to[key] = from[key]; });
  }

  // Away from his own spot: doors, games, arrows and the others come first.
  function roaming(w) {
    const m = w && w.move;
    return !!m && Math.hypot(m.x - w.x, m.y - m.homeY) > 8;
  }
  // Half the width of his tap area: his body, and never under a fingertip.
  function tapHalf(w, scale) {
    return w && w.move ? Math.max(44, (w.size || 22) * PEOPLE[w.name].half * scale) : 0;
  }
  // Far to near, so whoever stands lower in the picture is in front.
  function inOrder(list) {
    if (!list.some(w => w.move)) return list;
    const feet = w => (w.move ? w.move.y : w.ry + (w.size || 22) * 0.9);
    return list.slice().sort((a, b) => feet(a) - feet(b));
  }

  /* ── drawing ── */
  let soft = null;
  function smudge(ctx, rgb, x, y, rx, ry, alpha) {
    if (!soft) soft = {};
    if (!soft[rgb]) {
      const c = soft[rgb] = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d'), f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      f.addColorStop(0, `rgba(${rgb},1)`); f.addColorStop(0.5, `rgba(${rgb},.45)`); f.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = f; g.fillRect(0, 0, 64, 64);
    }
    ctx.globalAlpha = clamp(alpha, 0, 1); ctx.drawImage(soft[rgb], x - rx, y - ry, rx * 2, ry * 2);
  }
  // On the ground, before he is drawn: his shadow, and Shoganai's smoke.
  function drawUnder(ctx, w, now) {
    const m = w.move; if (!m) return;
    const size = w.size * (w.moveK || 1) * PEOPLE[w.name].half * 1.5, up = clamp(m.lift / 60, 0, 0.6);
    ctx.save();
    smudge(ctx, '0,0,0', m.x, m.y, size * (1 - up * 0.5), size * 0.24 * (1 - up * 0.5), 0.72 * (1 - up));
    for (const p of m.puffs) {
      const k = clamp((now - p.t) / 2200, 0, 1), r = p.r * (1 + k * 1.6);
      smudge(ctx, '150,155,158', p.x + Math.sin(now / 1000 + p.r) * 6, p.y - k * 46, r, r, 0.24 * (1 - k));
    }
    ctx.restore();
  }
  // Turns the canvas so his picture sways about his feet. Returns his alpha.
  function pose(ctx, w, now) {
    const m = w.move; if (!m) return 1;
    const x = m.x, y = m.y - m.lift;
    ctx.translate(x, y); ctx.rotate(m.tilt); ctx.transform(m.flip * m.wide, 0, m.lean, m.tall, 0, 0); ctx.translate(-x, -y);
    return m.hopAt ? clamp((now - m.hopAt) / 150, 0.2, 1) : 1;
  }

  window.KarasukiWandererMoves = Object.freeze({ PEOPLE, tick, carry, roaming, tapHalf, inOrder, drawUnder, pose, sizeAt, homeFeet });
})();
