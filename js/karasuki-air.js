/*
 * What falls in Karasuki: leaves, petals, candy petals and snow.
 *
 * Every piece belongs to a spot on the ground, and its size and speed come from
 * how far back that spot is, the same way the people are sized
 * (js/karasuki-watchers.js). It rocks down through the air, catches the light of
 * a lantern it passes, lands, lies there a while, and stirs when Booha brushes
 * by. The pictures are painted once here, then only drawn.
 *
 * js/karasuki-atmosphere.js calls it:
 *   const air = KarasukiAir.make('leaf', colours);
 *   air.count(n)             how many there should be
 *   air.update(dt, env)      env: { wind, hush, booha: {x, y, moving}, lights: [{x, y, r, out}] }
 *   air.draw(ctx, alpha)
 */
(function (root) {
  'use strict';

  const W = 1536, TAU = Math.PI * 2;
  const NEAREST = 1015, FARTHEST = 400;            // where pieces land
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pickOf = list => list[Math.random() * list.length | 0];
  // The height of a person standing there, in world pixels.
  const personAt = y => (y - 130) * 0.7;

  // wide: how big next to a person. fall: how fast. lies: seconds on the ground.
  const KINDS = {
    leaf:  { wide: 0.070, fall: 0.13, lies: [7, 16], shapes: 4 },
    petal: { wide: 0.050, fall: 0.09, lies: [5, 11], shapes: 2 },
    candy: { wide: 0.058, fall: 0.10, lies: [5, 11], shapes: 2 },
    snow:  { wide: 0.030, fall: 0.10, lies: [0.5, 1.2], shapes: 3 },
  };

  /* ── painting ── */
  const S = 72;
  function outline(q, kind, shape) {
    q.beginPath();
    if (kind !== 'leaf') {                                   // a petal, one with a notch
      q.moveTo(0, 30); q.bezierCurveTo(-26, 14, -25, -20, -7, -29);
      if (shape) q.lineTo(0, -21); else q.quadraticCurveTo(0, -32, 0, -31);
      q.lineTo(7, -29); q.bezierCurveTo(25, -20, 26, 14, 0, 30);
    } else if (shape === 0) {                                // ginkgo
      q.moveTo(0, 20); q.bezierCurveTo(-8, 6, -24, 2, -31, -8); q.bezierCurveTo(-24, -26, -10, -27, -2, -23);
      q.lineTo(0, -13); q.lineTo(3, -23); q.bezierCurveTo(12, -28, 25, -25, 31, -7); q.bezierCurveTo(23, 3, 8, 6, 0, 20);
    } else if (shape === 1) {                                // maple
      const tip = [[0, -31], [5, -15], [21, -23], [15, -8], [31, -3], [15, 4], [19, 16], [5, 11], [0, 19], [-5, 11], [-19, 16], [-15, 4], [-31, -3], [-15, -8], [-21, -23], [-5, -15]];
      tip.forEach(([x, y], i) => (i ? q.lineTo(x, y) : q.moveTo(x, y)));
    } else {                                                 // beech, one of them curled
      const side = shape === 2 ? 17 : 10;
      q.moveTo(0, 28);
      for (let i = 1; i <= 8; i++) q.lineTo(-side * Math.sin(i / 9 * Math.PI) - (i % 2 ? 1.6 : 0), 28 - i * 6.7);
      q.lineTo(0, -31);
      for (let i = 8; i >= 1; i--) q.lineTo((shape === 2 ? 17 : 14) * Math.sin(i / 9 * Math.PI) + (i % 2 ? 1.6 : 0), 28 - i * 6.7);
    }
    q.closePath();
  }
  // lit: in lantern light. Otherwise as the night leaves it.
  function paint(kind, shape, [r, g, b], lit) {
    const c = root.document.createElement('canvas'); c.width = c.height = S;
    const q = c.getContext('2d'); q.translate(S / 2, S / 2);
    const dim = kind === 'leaf' ? 0.5 : 0.66;
    const col = (k, a = 1) => (lit ? `rgba(${Math.min(255, r * k * 1.12 + 14) | 0},${Math.min(255, g * k * 1.02 + 6) | 0},${b * k * 0.82 | 0},${a})`
      : `rgba(${r * k * dim | 0},${g * k * dim * 1.02 | 0},${b * k * dim * 1.1 | 0},${a})`);
    if (kind === 'snow') {
      for (let i = 0; i < 6 + shape * 2; i++) {
        const x = rnd(-9, 9), y = rnd(-9, 9), s = rnd(8, 16), d = q.createRadialGradient(x, y, 0, x, y, s);
        const w = lit ? '255,238,206' : '214,226,238';
        d.addColorStop(0, `rgba(${w},.75)`); d.addColorStop(0.5, `rgba(${w},.3)`); d.addColorStop(1, `rgba(${w},0)`);
        q.fillStyle = d; q.fillRect(-S / 2, -S / 2, S, S);
      }
      return c;
    }
    outline(q, kind, shape);
    const d = q.createLinearGradient(-20, -28, 18, 26); d.addColorStop(0, col(1.22)); d.addColorStop(0.55, col(0.95)); d.addColorStop(1, col(0.6));
    q.fillStyle = d; q.fill();
    q.save(); q.clip();
    const old = kind === 'leaf';
    for (let i = 0; i < (old ? 110 : 40); i++) {             // mottled, never flat
      q.fillStyle = i % 2 ? col(0.45, rnd(0.05, 0.3)) : col(1.5, rnd(0.04, 0.2));
      q.beginPath(); q.ellipse(rnd(-32, 32), rnd(-32, 32), rnd(0.6, old ? 4 : 6), rnd(0.6, 3), rnd(0, 3), 0, TAU); q.fill();
    }
    q.fillStyle = col(0.5, 0.35); q.fillRect(0, -S / 2, S / 2, S);      // one half turned from the light
    q.lineWidth = 1.3; q.strokeStyle = old ? col(1.45, 0.55) : col(1.35, 0.3);
    q.beginPath(); q.moveTo(0, 28); q.lineTo(0, -28);
    if (old && shape) for (let i = -2; i < 4; i++) { q.moveTo(0, i * 8 + 4); q.lineTo(-24, i * 8 - 9); q.moveTo(0, i * 8 + 4); q.lineTo(24, i * 8 - 9); }
    if (old && !shape) for (let i = -5; i <= 5; i++) { q.moveTo(0, 20); q.lineTo(i * 7, -26); }
    q.stroke();
    if (kind === 'candy') { q.fillStyle = `rgba(255,255,255,${lit ? 0.6 : 0.3})`; q.beginPath(); q.ellipse(-8, -12, 4, 10, 0.5, 0, TAU); q.fill(); }      // glazed
    q.restore();
    outline(q, kind, shape); q.lineWidth = 1.6; q.strokeStyle = col(0.42, 0.7); q.stroke();
    if (old) { q.lineWidth = 1.8; q.strokeStyle = col(0.6); q.beginPath(); q.moveTo(0, 18); q.quadraticCurveTo(1, 28, 4, 34); q.stroke(); }
    return c;
  }
  const painted = new Map();
  function picture(kind, shape, colour) {
    const key = `${kind}${shape}${colour}`;
    if (!painted.has(key)) painted.set(key, [paint(kind, shape, colour, false), paint(kind, shape, colour, true)]);
    return painted.get(key);
  }

  /* ── the pieces ── */
  function make(kind, colours) {
    const K = KINDS[kind], pieces = [];
    function drop(p, first) {
      p.floor = FARTHEST + (NEAREST - FARTHEST) * Math.pow(Math.random(), 1.15);
      const person = personAt(p.floor);
      p.size = person * K.wide * rnd(0.7, 1.2) * (kind === 'snow' ? rnd(0.5, 1.6) : 1);
      p.fall = person * K.fall * rnd(0.75, 1.3);
      p.x = rnd(-60, W + 60); p.y = first ? rnd(-20, p.floor) : rnd(-60, -10);
      p.vx = p.up = 0; p.a = first ? 1 : 0; p.lit = 0;
      p.rock = rnd(0, TAU); p.turn = rnd(0, TAU); p.flip = rnd(0, TAU); p.spin = rnd(0.5, 1.5) * (Math.random() < 0.5 ? -1 : 1);
      p.down = 0; p.lies = rnd(K.lies[0], K.lies[1]);
      p.pic = picture(kind, Math.random() * K.shapes | 0, pickOf(colours));
      if (first && kind !== 'snow' && Math.random() < 0.45) { p.y = p.floor; p.down = rnd(0.1, p.lies * 0.7); }
      return p;
    }
    function count(n) {
      while (pieces.length < n) pieces.push(drop({}, true));
      if (pieces.length > n) pieces.length = n;
    }
    function update(dt, env) {
      const still = 1 - (env.hush || 0) * 0.75, wind = env.wind || 0, booha = env.booha, lights = env.lights || [];
      for (const p of pieces) {
        if (p.down) {
          p.down += dt;
          if (p.down > p.lies) { p.a -= dt / 1.4; if (p.a <= 0) drop(p); }
          else if (kind !== 'snow' && booha && booha.moving && Math.abs(booha.x - p.x) < 40 && Math.abs(booha.y + 24 - p.floor) < 30) {
            p.down = 0; p.up = p.size * rnd(3.2, 5.5); p.vx = (Math.sign(p.x - booha.x) || 1) * p.size * rnd(1.5, 4);      // Booha brushed by
          }
        } else {
          p.rock += dt * 1.7 * still; p.flip += dt * p.spin * 2.1 * still; p.turn += dt * p.spin * 0.5 * still;
          p.up = Math.max(0, p.up - p.size * 6 * dt); p.vx *= Math.pow(0.35, dt);
          const swing = Math.cos(p.rock);
          p.x += (swing * p.size * (kind === 'snow' ? 1.2 : 2.1) + wind * p.fall * 0.9 + p.vx) * dt * still;
          p.y += ((0.55 + 0.45 * Math.abs(Math.sin(p.rock))) * p.fall - p.up * 2) * dt * still;
          p.a = Math.min(1, p.a + dt);
          if (p.y >= p.floor && !p.up) { p.y = p.floor; p.down = 0.01; }
          if (p.x < -90) p.x = W + 80; else if (p.x > W + 90) p.x = -80;
        }
        let lit = 0;
        for (const l of lights) {
          const reach = l.r * 2.3, d = Math.abs(p.x - l.x) < reach && Math.hypot(p.x - l.x, p.y - l.y);
          if (d !== false && d < reach) lit = Math.max(lit, (1 - d / reach) * (1 - (l.out || 0)));
        }
        p.lit += (lit - p.lit) * Math.min(1, dt * 5);
      }
    }
    function draw(ctx, alpha) {
      for (const p of pieces) {
        const a = p.a * alpha; if (a <= 0.01) continue;
        const s = p.size, flat = !!p.down;
        ctx.save(); ctx.translate(p.x, p.y);
        if (kind === 'snow') ctx.scale(1, flat ? 0.5 : 1);
        else if (flat) {
          ctx.globalAlpha = a * 0.4; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(0, s * 0.1, s * 0.5, s * 0.17, 0, 0, TAU); ctx.fill();
          ctx.scale(1, 0.42); ctx.rotate(p.turn);
        } else { ctx.rotate(p.turn + Math.cos(p.rock) * 0.55); const f = Math.cos(p.flip); ctx.scale(1, Math.sign(f || 1) * Math.max(0.16, Math.abs(f))); }
        ctx.globalAlpha = a * (kind === 'snow' ? 0.85 : 0.96); ctx.drawImage(p.pic[0], -s / 2, -s / 2, s, s);
        if (p.lit > 0.03) { ctx.globalAlpha = a * Math.min(1, p.lit * 1.5); ctx.drawImage(p.pic[1], -s / 2, -s / 2, s, s); }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    return { kind, count, update, draw, pieces };
  }

  root.KarasukiAir = Object.freeze({ make, KINDS, personAt });
})(typeof window !== 'undefined' ? window : globalThis);
