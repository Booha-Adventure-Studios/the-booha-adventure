/* Feed Booha: the things in a room that move the candy.

   Jelly   a dish of jelly; the candy bounces off it three times, then it flops.
           (Bouncing itself is in the engine: handleBouncePads.)
   Fan     tap it and it blows for three seconds, straight ahead only. The candy
           is pushed while it falls through that wind.
   Moth    carries a rope, so the hook flies back and forth in a slow loop.
   Clasp   holds a rope by clockwork: cut it, it ticks for a second, then opens.
   Pendulum  swings all the time and knocks a falling candy away.

   Jelly and fans stand on small boards hung from above, like the ropes. */
(function () {
  'use strict';

  const WIND = 0.42, WIND_HALF = 95, WIND_REACH = 440;   // push per step; half height; length
  const FAN_MS = 3000;
  const CLASP_STEPS = 60;                                // one second: 3, 2, 1
  const BOB = 46, KICK = 1.85;                           // size of the pendulum's disc; how hard it knocks
  const pictures = {};
  const names = { jelly: 'jelly', fanStill: 'fan-still', fanSpin: 'fan-spin', mothOpen: 'moth-open', mothClosed: 'moth-closed', clasp: 'clasp', pendulum: 'pendulum' };

  function load() {
    return Promise.all(Object.keys(names).map(key => new Promise(done => {
      const img = new Image();
      img.onload = () => { pictures[key] = img; done(); };
      img.onerror = done;
      img.src = `./assets/feed/${names[key]}.webp`;
    })));
  }

  // ── Moth: where the hook is, `steps` sixtieths of a second into the level ──
  function mothAt(rope, steps) {
    const m = rope.moth, turn = 2 * Math.PI * steps / m.time;
    return { x: rope.home.x + m.wide * Math.sin(turn), y: rope.home.y + m.high * Math.sin(2 * turn) };
  }

  // ── Pendulum: `time` steps for one swing there and back, `start` in turns ──
  function bobAt(p, steps) {
    const angle = p.angle * Math.sin(2 * Math.PI * (steps / p.time + p.start));
    return { x: p.x + Math.sin(angle) * p.length, y: p.y + Math.cos(angle) * p.length, angle };
  }
  // Knocks the candy if it touches the disc now. Returns how hard, 0 if it doesn't.
  function knock(p, candy, steps) {
    const at = bobAt(p, steps), before = bobAt(p, steps - 1);
    const dx = candy.x - at.x, dy = candy.y - at.y, far = Math.hypot(dx, dy);
    if (far >= BOB + candy.r || far < 0.001) return 0;
    const nx = dx / far, ny = dy / far;
    const speed = (candy.vx - at.x + before.x) * nx + (candy.vy - at.y + before.y) * ny;
    candy.x = at.x + nx * (BOB + candy.r); candy.y = at.y + ny * (BOB + candy.r);
    if (speed >= 0) return 0;
    candy.vx -= KICK * speed * nx; candy.vy -= KICK * speed * ny;
    return -speed;
  }

  // ── Fan ────────────────────────────────────────────────────
  // How much a fan with a wind zone pushes the candy sideways in this step.
  function wind(fan, candy) {
    const side = fan.direction === 'left' ? -1 : 1, ahead = (candy.x - fan.x) * side;
    return ahead > 0 && ahead < WIND_REACH && Math.abs(candy.y - fan.y) < WIND_HALF ? WIND * side : 0;
  }

  // ── Drawing ────────────────────────────────────────────────
  function board(ctx, x, y, width, top) {
    ctx.save();
    ctx.strokeStyle = 'rgba(30,20,14,0.85)'; ctx.lineWidth = 3;
    ctx.beginPath();
    [-1, 1].forEach(side => { ctx.moveTo(x + side * width * 0.46, top - 20); ctx.lineTo(x + side * width * 0.46, y); });
    ctx.stroke();
    ctx.fillStyle = '#1c120c'; ctx.fillRect(x - width / 2, y, width, 13);
    ctx.fillStyle = '#6b4526'; ctx.fillRect(x - width / 2 + 2, y + 1, width - 4, 8);
    ctx.fillStyle = 'rgba(255,220,170,0.28)'; ctx.fillRect(x - width / 2 + 2, y + 1, width - 4, 2);
    ctx.restore();
  }

  // pad.hitAt: when it was last landed on, in ms.
  function drawJelly(ctx, pad, now, top) {
    const t = pad.hitAt ? (now - pad.hitAt) / 1000 : 9, flat = pad.used && pad.bounces ? 0.45 : 1;
    const wobble = t < 1.4 ? Math.sin(t * 24) * Math.exp(-t * 3.6) * 0.42 : 0;
    // The jelly's top is where the candy lands, whatever the size.
    const wide = pad.width * 1.06, high = Math.max(44, Math.min(60, wide * 162 / 440)), foot = pad.y - pad.height / 2 - 4 + high;
    board(ctx, pad.x, foot - 1, pad.width * 1.02, top);
    if (!pictures.jelly) { ctx.fillStyle = '#c0143c'; ctx.fillRect(pad.x - pad.width / 2, pad.y - pad.height / 2, pad.width, pad.height); return; }
    ctx.save();
    ctx.translate(pad.x, foot);
    ctx.scale((1 + wobble * 0.35) * (2 - flat) ** 0.3, (1 - wobble) * flat);
    ctx.drawImage(pictures.jelly, -wide / 2, -high, wide, high);
    ctx.restore();
  }

  function drawFan(ctx, fan, now, top) {
    const on = fan.fanTimer > 0, side = fan.direction === 'left' ? -1 : 1, high = 150, wide = high * 296 / 401;
    const foot = fan.y + high * 0.64;
    if (on) drawWind(ctx, fan, side, now);
    board(ctx, fan.x, foot - 3, 104, top);
    ctx.save();
    ctx.translate(fan.x + (on ? Math.sin(now * 0.09) * 1.2 : 0), foot);
    ctx.scale(side, 1);
    const img = on ? pictures.fanSpin : pictures.fanStill;
    if (img) ctx.drawImage(img, -wide * 0.5, -high, wide, high);
    ctx.restore();
    if (!on && !fan.tapped) {                              // tap me
      const beat = (now % 1300) / 1300;
      ctx.save();
      ctx.globalAlpha = 0.75 * (1 - beat);
      ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 5 * (1 - beat) + 1;
      ctx.beginPath(); ctx.arc(fan.x + side * 8, fan.y - 4, 46 + beat * 30, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }
  function drawWind(ctx, fan, side, now) {
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 13; i++) {
      const lane = ((i * 0.618) % 1 - 0.5) * 2 * (WIND_HALF - 14);
      const along = ((now * (0.0011 + (i % 4) * 0.00017) + i * 0.37) % 1), x = fan.x + side * (46 + along * (WIND_REACH - 60));
      const long = 34 + (i % 3) * 22;
      ctx.globalAlpha = 0.5 * Math.sin(along * Math.PI);
      ctx.strokeStyle = i % 3 ? '#e8f6ff' : '#fff2c4'; ctx.lineWidth = 2 + (i % 2);
      ctx.beginPath();
      ctx.moveTo(x, fan.y + lane);
      ctx.quadraticCurveTo(x + side * long * 0.5, fan.y + lane + Math.sin(now * 0.004 + i) * 9, x + side * long, fan.y + lane);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawMoth(ctx, rope, now) {
    const open = Math.floor(now / 85) % 2 === 0, img = open ? pictures.mothOpen : pictures.mothClosed, wide = 132, high = wide * 234 / 320;
    ctx.save();
    ctx.translate(rope.anchor.x, rope.anchor.y - 14 + (open ? -2 : 2));
    ctx.rotate(Math.max(-0.4, Math.min(0.4, (rope.vx || 0) * 0.07)));
    if (img) ctx.drawImage(img, -wide / 2, -high * 0.56, wide, high);
    else { ctx.fillStyle = '#dfe6cf'; ctx.beginPath(); ctx.ellipse(0, 0, 48, 24, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }

  // The picture is 184 wide: a ring and rod, then the disc from 412 down.
  function drawPendulum(ctx, p, steps, now, drawHook) {
    const at = bobAt(p, steps), k = BOB / 86, wide = 184 * k, split = 412, disc = (609 - split) * k, top = p.length - (512 - split) * k;
    drawHook(p.x, p.y);
    const ring = p.hitAt && now - p.hitAt < 400 ? 1 - (now - p.hitAt) / 400 : 0;
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(-at.angle);
    if (pictures.pendulum) {
      ctx.drawImage(pictures.pendulum, 0, 0, 184, split, -wide / 2, -8, wide, top + 9);
      ctx.drawImage(pictures.pendulum, 0, split, 184, 609 - split, -wide / 2, top, wide, disc);
    } else { ctx.fillStyle = '#b08a4a'; ctx.fillRect(-4, 0, 8, p.length); ctx.beginPath(); ctx.arc(0, p.length, BOB, 0, Math.PI * 2); ctx.fill(); }
    if (ring) {
      ctx.globalAlpha = ring; ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 6 * ring + 1;
      ctx.beginPath(); ctx.arc(0, p.length, BOB + (1 - ring) * 34, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  // Its lower ring is where the rope hangs. While it ticks, a gold ring runs out.
  function drawClasp(ctx, rope, now, top) {
    const { x, y } = rope.anchor, high = 104, wide = high * 140 / 300, left = rope.ticks / CLASP_STEPS;
    const shiver = rope.pending ? Math.sin(now * 0.12) * 1.6 : 0;
    ctx.save();
    ctx.strokeStyle = 'rgba(30,20,14,0.85)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x, top - 20); ctx.lineTo(x, y - high + 10); ctx.stroke();
    ctx.translate(x + shiver, y - high + 8);
    if (rope.cut) ctx.rotate(Math.sin(now * 0.006) * 0.05);
    if (pictures.clasp) ctx.drawImage(pictures.clasp, -wide / 2, 0, wide, high);
    if (rope.pending) {
      ctx.lineCap = 'round';
      [['rgba(20,8,24,0.75)', 9, 1], [left > 0.34 ? '#ffd24a' : '#ff6a4a', 5, left]].forEach(([color, width, part]) => {
        ctx.strokeStyle = color; ctx.lineWidth = width;
        ctx.beginPath(); ctx.arc(0, high * 0.435, 33, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * part); ctx.stroke();
      });
      const beat = (rope.ticks % 20) / 20, size = 42 + beat * beat * 16;     // 3, 2, 1
      ctx.font = `${size}px "Booha Pop",system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.strokeStyle = '#16091f'; ctx.lineWidth = 11; ctx.fillStyle = left > 0.34 ? '#ffd24a' : '#ff8a5a';
      const side = x > 480 && x < 540 ? -62 : 62, number = String(Math.max(1, Math.ceil(rope.ticks / 20)));
      ctx.strokeText(number, side, high * 0.435); ctx.fillText(number, side, high * 0.435);
    }
    ctx.restore();
  }

  window.FeedProps = { load, mothAt, wind, bobAt, knock, drawJelly, drawFan, drawMoth, drawPendulum, drawClasp, FAN_MS, CLASP_STEPS, BOB };
})();
