/*
 * Karasuki Wanderer drawing: halo, sprite, glitter, and the reveal.
 *
 * js/karasuki.js keeps the draw order (card hosts are skipped here and drawn
 * on top by drawCardHosts) and calls these per Wanderer, passing its canvas.
 *
 * Reveal: a Wanderer never shows a pose it is not meant to show. Until its
 * intended sprite is ready and its entry has begun (the room fade lifts, or
 * the page first shows), only a faint halo marks the spot. Then the halo
 * swells and the sprite fades up with a small rise and a few sparkles, each
 * Wanderer a little after the one before. Timing follows the clock, so
 * low-power frame skipping changes smoothness, not length. A refresh inside
 * the same room (a card closing, the weekly reset) carries the reveal over
 * and never replays it.
 */
(function () {
  'use strict';

  const GLITTER_MAX      = 6;
  const GLITTER_SPAWN_MS = 380;
  const GLITTER_LIFE_MS  = 2200;
  const GLITTER_SPEED_Y  = 0.18;
  const GLITTER_WOBBLE   = 0.08;
  const REVEAL_MS        = 420;
  const REVEAL_STAGGER_MS = 90;
  const REVEAL_BURST     = 4;

  /* Soft light, painted once and then only copied. The canvas can blur by
     itself (shadowBlur), but it blurs again on every frame, which is the
     dearest thing a slow iPad can be asked to do. */
  const canPaint = typeof document !== 'undefined' && !!document.createElement;
  const dots = new Map();                 // one soft round light for each colour
  function dot(color) {
    if (!canPaint) return null;
    let c = dots.get(color);
    if (!c) {
      c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d'), f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      f.addColorStop(0, color); f.addColorStop(1, 'transparent');
      g.fillStyle = f; g.fillRect(0, 0, 64, 64); dots.set(color, c);
    }
    return c;
  }
  const GLOW = 24, GLOW_SCALE = 0.6;      // room around the picture, and how small it is painted
  const glows = new WeakMap();            // picture -> the light around it; goes when the picture goes
  function glowOf(img, color, w, h) {
    if (!canPaint || !img) return null;
    let c = glows.get(img);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = Math.ceil((w + GLOW * 2) * GLOW_SCALE); c.height = Math.ceil((h + GLOW * 2) * GLOW_SCALE);
    const g = c.getContext('2d');
    // The picture lands outside, so only its shadow is painted.
    g.shadowColor = color; g.shadowBlur = 11 * GLOW_SCALE; g.shadowOffsetX = c.width * 2;
    g.drawImage(img, GLOW * GLOW_SCALE - c.width * 2, GLOW * GLOW_SCALE, w * GLOW_SCALE, h * GLOW_SCALE);
    glows.set(img, c);
    return c;
  }
  function drawGlow(ctx, img, color, x, y, w, h, base) {
    const glow = glowOf(img, color, base ? base.w : w, base ? base.h : h); if (!glow) return;
    const mx = GLOW * w / (base ? base.w : w), my = GLOW * h / (base ? base.h : h);
    ctx.drawImage(glow, x - mx, y - my, w + mx * 2, h + my * 2);
  }
  // A slow device: no glitter.
  let low = false;
  function quality(isLow) { low = !!isLow; }

  const poses = () => window.KarasukiWandererPoses;
  const ready = img => !!(img && img.complete && img.naturalWidth > 0);

  // The image to draw: the popup pose while its popup is open, otherwise the
  // same image the room preloads (js/karasuki-wanderer-poses.js shownImage).
  function intendedImage(w) {
    const images = (w && w.images) || [];
    if (w && w.pose === 1 && ready(images[1])) return images[1];
    if (w && w.act) return w.act;   // a mover's other picture (js/karasuki-wanderer-moves.js)
    return poses() ? poses().shownImage(w) : images[0] || null;
  }

  function noteReady(w, now) {
    if (w.readyAt == null && ready(intendedImage(w))) w.readyAt = now;
  }

  // 0 until the entry has begun and the sprite is ready, then 0..1.
  // The start is fixed once: sprites that arrive together, after their
  // turn has passed, still start REVEAL_STAGGER_MS apart, in order.
  function progress(w, now) {
    if (w.revealDone) return 1;
    if (w.revealStart == null) {
      const from = w.revealFrom == null ? 0 : w.revealFrom;
      const start = Math.max(from, w.readyAt == null ? Infinity : w.readyAt);
      if (!(now >= start)) return 0;
      const batch = w.revealBatch;
      w.revealStart = batch ? Math.max(start, batch.last + REVEAL_STAGGER_MS) : start;
      if (batch) batch.last = w.revealStart;
    }
    if (now < w.revealStart) return 0;
    const p = Math.min(1, (now - w.revealStart) / REVEAL_MS);
    if (p >= 1) w.revealDone = true;
    return p;
  }

  // A real entry (walk or page load): hold until beginReveal.
  function beginEntry(list) {
    list.forEach(w => {
      w.revealFrom = Infinity; w.readyAt = null; w.revealDone = false; w.burstDone = false;
      w.revealStart = null; w.revealBatch = null;
      w.glitter = []; w.glitterNextAt = 0;
    });
  }

  // The screen is visible now: start held Wanderers, a little apart.
  function beginReveal(list, now) {
    const batch = { last: -Infinity };
    let i = 0;
    list.forEach(w => {
      if (w.revealFrom !== Infinity) return;
      w.revealFrom = now + (i++) * REVEAL_STAGGER_MS; w.revealBatch = batch;
    });
  }

  // A refresh in the same room keeps where the reveal and glitter were.
  function carry(from, to) {
    if (!from || !to) return false;
    ['revealFrom', 'readyAt', 'revealDone', 'revealStart', 'revealBatch', 'burstDone', 'glitter', 'glitterNextAt']
      .forEach(key => { to[key] = from[key]; });
    return true;
  }

  function addGlitter(w, now, sz, spread) {
    const roll = Math.random();
    const color = roll < 0.5 ? '#ffffff' : roll < 0.75 ? '#fff8d0' : w.color;
    w.glitter.push({
      x: w.rx + (Math.random() - 0.5) * sz * 1.4 * spread,
      y: w.ry + (Math.random() - 0.8) * sz * 1.2 * spread,
      vx: (Math.random() - 0.5) * GLITTER_WOBBLE, vy: -(GLITTER_SPEED_Y + Math.random() * 0.12),
      size: 0.6 + Math.random() * 1.1, color, born: now, phase: Math.random() * Math.PI * 2,
    });
  }

  function spawnGlitter(w, now, sz) {
    if (!w.glitter) w.glitter = [];
    if (!w.glitterNextAt) w.glitterNextAt = now;
    if (now < w.glitterNextAt || w.glitter.length >= GLITTER_MAX) return;
    addGlitter(w, now, sz, 1);
    w.glitterNextAt = now + GLITTER_SPAWN_MS + Math.random() * 180;
  }

  function updateGlitter(w, now) {
    if (!w.glitter) return;
    w.glitter = w.glitter.filter(p => (now - p.born) < GLITTER_LIFE_MS);
    w.glitter.forEach(p => { p.x += p.vx; p.y += p.vy; p.vx += (Math.random() - 0.5) * 0.012; p.vx *= 0.96; });
  }

  // Per frame, before drawing: readiness, the reveal sparkles, glitter.
  // No glitter before the reveal starts, so a held spot stays quiet.
  function tick(w, now, sz) {
    noteReady(w, now);
    if (progress(w, now) > 0) {
      if (!w.burstDone) {
        if (!w.glitter) w.glitter = [];
        for (let i = 0; i < REVEAL_BURST; i++) addGlitter(w, now, sz, 0.7);
        w.burstDone = true;
      }
      if (!low) spawnGlitter(w, now, sz);
    }
    updateGlitter(w, now);
  }

  /* ── taps ── */
  // Which parts of a picture are him, read once for each picture, 48 rows high.
  const ROWS = 48;
  const shapes = new WeakMap();
  function shapeOf(img) {
    let shape = shapes.get(img);
    if (shape !== undefined) return shape;
    shape = null;
    try {
      const c = document.createElement('canvas'); c.height = ROWS; c.width = Math.max(1, Math.round(ROWS * img.naturalWidth / img.naturalHeight));
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, c.width, c.height);
      const d = g.getImageData(0, 0, c.width, c.height).data, on = new Uint8Array(c.width * ROWS);
      for (let i = 0; i < on.length; i++) on[i] = d[i * 4 + 3] > 90 ? 1 : 0;
      shape = { on, wide: c.width };
    } catch (_) { /* it can't be read: js/karasuki.js uses his box instead */ }
    shapes.set(img, shape);
    return shape;
  }
  // Is this tap on him, or almost (finger: how near, on the map)? Laid out as drawBody draws
  // him, without the small sway. Null when his picture can't say.
  function touches(w, x, y, sz, finger) {
    const img = intendedImage(w), shape = canPaint && ready(img) ? shapeOf(img) : null;
    if (!shape) return null;
    const rat = img.naturalWidth / img.naturalHeight, m = w.move;
    const dw = rat >= 1 ? sz * 2 : sz * 2 * rat, dh = rat >= 1 ? sz * 2 / rat : sz * 2;
    const grow = (w.images && img === w.images[2] && poses() ? poses().poseScale(w) : 1) * (w.moveK || 1), sw = dw * grow, sh = dh * grow;
    if (m) { const top = m.y - m.lift; x = m.x + (x - m.x) / ((m.flip || 1) * (m.wide || 1)); y = top + (y - top) / (m.tall || 1); }
    const px = shape.wide / sw, py = ROWS / sh, col = (x - w.rx + sw / 2) * px, row = (y - (w.ry + dh / 2 - sh)) * py, rx = finger * px, ry = finger * py;
    for (let r = Math.max(0, Math.floor(row - ry)); r <= Math.min(ROWS - 1, row + ry); r++) {
      for (let c = Math.max(0, Math.floor(col - rx)); c <= Math.min(shape.wide - 1, col + rx); c++) {
        if (shape.on[r * shape.wide + c] && ((c + 0.5 - col) / rx) ** 2 + ((r + 0.5 - row) / ry) ** 2 <= 1) return true;
      }
    }
    return false;
  }

  // Halo and sprite. The halo is faint until the reveal, then swells.
  function drawBody(ctx, w, now, sz) {
    noteReady(w, now);
    const raw = intendedImage(w);
    const img = ready(raw) ? raw : null;
    const p = img ? progress(w, now) : 0;
    const e = 1 - Math.pow(1 - p, 3);
    const pulse = 0.5 + 0.5 * Math.sin(now / 1000 * 1.6 + (w.wobblePhase || 0));
    const glowR = sz * 2.4 * (0.75 + 0.25 * e) * (1 + 0.18 * Math.sin(Math.PI * p));
    ctx.save();
    const halo = dot(w.color);
    ctx.globalAlpha = (0.30 + pulse * 0.18) * (0.35 + 0.65 * e) * 0.2;
    if (halo) ctx.drawImage(halo, w.rx - glowR, w.ry - glowR, glowR * 2, glowR * 2);
    if (img && p > 0) {
      const rat = img.naturalWidth / (img.naturalHeight || 1);
      const dw = rat >= 1 ? sz * 2 : sz * 2 * rat;
      const dh = rat >= 1 ? sz * 2 / rat : sz * 2;
      // A scaled map pose grows from the feet (js/karasuki-wanderer-poses.js).
      const k = w.images && img === w.images[2] && poses() ? poses().poseScale(w) : 1;
      const grow = k * (w.moveK || 1), moves = w.move && window.KarasukiWandererMoves;
      const sw = dw * grow, sh = dh * grow, rise = (1 - e) * sz * 0.35;
      let alpha = 0.96 * e;
      if (moves) { moves.drawUnder(ctx, w, now); alpha *= moves.pose(ctx, w, now); }
      const x = w.rx - sw / 2, y = w.ry + dh / 2 - sh + rise;
      ctx.globalAlpha = alpha * (0.72 + pulse * 0.28); drawGlow(ctx, img, w.color, x, y, sw, sh, { w: dw, h: dh });
      ctx.globalAlpha = alpha; ctx.drawImage(img, x, y, sw, sh);
    }
    ctx.restore();
  }

  function drawGlitter(ctx, w, now) {
    if (!w.glitter || !w.glitter.length) return;
    const sec = now / 1000;
    w.glitter.forEach(p => {
      const age     = (now - p.born) / GLITTER_LIFE_MS;
      const alpha   = Math.min(1, age * 6) * (1 - Math.pow(age, 1.8));
      const twinkle = 0.55 + 0.45 * Math.abs(Math.sin(sec * 9 + p.phase));
      const soft = dot(p.color), r = p.size + 4;
      ctx.globalAlpha = alpha * twinkle * 0.88;
      if (soft) ctx.drawImage(soft, p.x - r, p.y - r, r * 2, r * 2);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.8, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  window.KarasukiWandererDraw = Object.freeze({
    intendedImage, progress, beginEntry, beginReveal, carry, tick, drawBody, drawGlitter, dot, drawGlow, quality, touches,
    REVEAL_MS, REVEAL_STAGGER_MS,
  });
})();
