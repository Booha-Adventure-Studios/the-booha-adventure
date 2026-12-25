/* Feed Booha: what a catch is worth, and what happens to a candy that is missed.

   Ranks: the stars of one level, or of a whole room, as a meal.
   Catch: the stars slam in one by one over Booha, then the rank is stamped.
   Girth: Booha gets rounder with every candy in a room, until the big burp.
   Lost candy: it bounces, rolls to a stop and cracks. */
(function () {
  'use strict';

  const RANKS = [
    { en: 'CRUMBS', jp: 'かけら',     color: 'lilac' },
    { en: 'SNACK',  jp: 'おやつ',     color: 'mint' },
    { en: 'YUM!',     jp: 'おいしい！',   color: 'orange' },
    { en: 'NOM-NOM!', jp: 'もぐもぐ！',   color: 'gold' }
  ];
  const LEGEND = { en: 'LEGENDARY NOM-NOM!', jp: 'でんせつのもぐもぐ！', color: 'rainbow' };

  const FIRST_STAR = 0.42, STAR_GAP = 0.2;            // seconds after the catch
  const starAt = i => FIRST_STAR + i * STAR_GAP;
  const rankAt = stars => starAt(Math.max(0, stars)) + 0.06;

  const rankOf = stars => RANKS[Math.max(0, Math.min(3, stars))];
  function roomRank(stars, all) {
    if (stars >= all) return LEGEND;
    const part = stars / all;
    return RANKS[part >= 0.8 ? 3 : part >= 0.5 ? 2 : part >= 0.2 ? 1 : 0];
  }

  // Levels without lights are judged by how well Booha's mouth was hit.
  const aimStars = off => (off < 12 ? 3 : off < 28 ? 2 : 1);

  // ── Stars over Booha ───────────────────────────────────────
  function star(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = Math.PI * i / 5 - Math.PI / 2, d = i % 2 ? r * 0.46 : r;
      ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    ctx.closePath(); ctx.fill();
  }
  function drawStars(ctx, seconds, x, y, stars) {
    for (let i = 0; i < 3; i++) {
      const lit = i < stars, u = Math.max(0, Math.min(1, (seconds - (lit ? starAt(i) : 0.3)) / 0.13));
      const cx = x + (i - 1) * 62, cy = y - (i === 1 ? 14 : 0), size = i === 1 ? 32 : 27;
      if (!lit || u < 1) {                              // the empty place it lands in
        const show = Math.min(1, Math.max(0, (seconds - 0.18) / 0.12));
        ctx.globalAlpha = show;
        star(ctx, cx, cy + 3, size * 1.3, '#16091f'); star(ctx, cx, cy, size * 0.95, '#54405f');
      }
      if (lit && u > 0) {                               // slams down from big to its size
        const after = seconds - starAt(i) - 0.13, wobble = after > 0 ? 1 + 0.22 * Math.sin(after * 26) * Math.exp(-after * 9) : 1;
        ctx.save();
        ctx.globalAlpha = Math.min(1, u * 2);
        ctx.translate(cx, cy); ctx.rotate((1 - u) * 1.2);
        ctx.scale((1 + (1 - u) * 1.9) * wobble, (1 + (1 - u) * 1.9) * wobble);
        star(ctx, 0, 4, size * 1.34, '#16091f'); star(ctx, 0, 0, size * 1.08, '#8a4a0c');
        star(ctx, 0, 0, size, '#ffc12e'); star(ctx, 0, -size * 0.1, size * 0.62, '#ffe98a');
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  // ── Booha fills up ─────────────────────────────────────────
  // eaten of total candies in this room; squash follows a swallow.
  function girth(eaten, total) { return total ? 0.34 * Math.min(1, eaten / total) : 0; }
  function drawFull(ctx, booha, size, sinceBite, paint) {
    const bulge = sinceBite >= 0 && sinceBite < 0.9 ? Math.sin(sinceBite * 15) * Math.exp(-sinceBite * 4.5) * 0.13 : 0;
    const foot = booha.y + booha.h / 2;
    ctx.save();
    ctx.translate(booha.x, foot);
    ctx.scale(1 + size + bulge, 1 + size * 0.3 - bulge * 0.7);
    ctx.translate(-booha.x, -foot);
    paint();
    ctx.restore();
  }

  // ── A candy that missed ────────────────────────────────────
  // One step of 1/60 s. Returns how hard it hit the floor, 0 if it didn't.
  function rollCandy(c, floor, view) {
    if (c.spin === undefined) { c.spin = 0; c.cracks = 0; }
    const rest = floor - c.r;
    let hit = 0;
    if (c.y < rest || c.vy < 0) c.vy += 0.45;
    c.x += c.vx; c.y += c.vy;
    if (c.y >= rest && c.vy > 0) {
      hit = c.vy;
      c.y = rest;
      c.vy = c.vy > 2.2 ? -c.vy * 0.42 : 0;
      c.vx *= 0.8;
      if (hit > 2.2) c.cracks = Math.min(3, c.cracks + 1);
    }
    if (c.y >= rest) c.vx *= 0.965;
    if (Math.abs(c.vx) < 0.05) c.vx = 0;
    if (c.x < view.left + c.r) { c.x = view.left + c.r; c.vx = Math.abs(c.vx) * 0.6; }
    if (c.x > view.right - c.r) { c.x = view.right - c.r; c.vx = -Math.abs(c.vx) * 0.6; }
    c.spin += c.vx / c.r;
    return hit > 2.2 ? hit : 0;
  }
  const CRACKS = [
    [[-0.1, -0.98], [0.06, -0.5], [-0.16, -0.18], [0.1, 0.12]],
    [[0.1, 0.12], [0.44, 0.2], [0.6, 0.5], [0.8, 0.56]],
    [[0.1, 0.12], [-0.22, 0.34], [-0.26, 0.66], [-0.5, 0.84]]
  ];
  function drawCracks(ctx, c) {
    for (let n = 0; n < (c.cracks || 0); n++) {
      [['rgba(20,4,30,0.9)', 3.4, 0], ['rgba(255,255,255,0.75)', 1.1, 1.2]].forEach(([color, width, shift]) => {
        ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'miter';
        ctx.beginPath();
        CRACKS[n].forEach(([x, y]) => ctx.lineTo(x * c.r + shift, y * c.r));
        ctx.stroke();
      });
    }
  }

  window.FeedReward = { rankOf, roomRank, aimStars, starAt, rankAt, drawStars, girth, drawFull, rollCandy, drawCracks };
})();
