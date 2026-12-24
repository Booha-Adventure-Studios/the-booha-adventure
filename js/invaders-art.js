/* Booha Invaders: getting the pictures ready.

   Runs once while the game loads. It does three jobs:
   1. trims the empty space around each sprite, so what you see is what
      gets hit (new art can be dropped in without measuring anything);
   2. makes the five candies, each with its own shape and color;
   3. makes the light copy of a rock that shows when it is hit.

   Everything is painted into small canvases, because iPads ignore
   ctx.filter. Talks to: invaders-engine.js, which calls InvadersArt. */
(function (root) {
  'use strict';

  const SOLID = 60;             // alpha above this counts as part of the picture
  const CANDY_SIZE = 128;

  function sheet(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  // The box around the visible part of a picture.
  function findBox(img) {
    const c = sheet(img.width, img.height);
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const px = g.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        if (px[(y * c.width + x) * 4 + 3] <= SOLID) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    if (x1 < 0) return { x: 0, y: 0, w: c.width, h: c.height };
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  function trim(img, box) {
    const b = box || findBox(img);
    const c = sheet(b.w, b.h);
    c.getContext('2d').drawImage(img, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
    return c;
  }

  // All rock pictures share the first rock's box, so a rock does not
  // jump or stretch as it breaks.
  function trimSet(imgs) {
    const box = findBox(imgs[0]);
    return imgs.map(img => trim(img, box));
  }

  function silhouette(sprite, color) {
    const c = sheet(sprite.width, sprite.height);
    const g = c.getContext('2d');
    g.drawImage(sprite, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    return c;
  }

  // ── Candies ──────────────────────────────────────────────
  function star(g, cx, cy, outer, inner) {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? inner : outer;
      const a = -Math.PI / 2 + i * Math.PI / 5;
      g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    g.closePath();
  }
  function ball(g, cx, cy, r) { g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); }

  // Fill a shape with the swirl from the candy picture, in one color,
  // with a soft light on top and a bright edge.
  function swirl(g, art, path, cx, cy, r, dark, light) {
    g.save();
    path();
    g.clip();
    const tint = g.createRadialGradient(cx - r * 0.3, cy - r * 0.4, r * 0.1, cx, cy, r * 1.1);
    tint.addColorStop(0, light);
    tint.addColorStop(1, dark);
    g.fillStyle = tint;
    g.fillRect(cx - r * 1.2, cy - r * 1.2, r * 2.4, r * 2.4);
    g.globalCompositeOperation = 'luminosity';
    g.globalAlpha = 0.55;
    g.drawImage(art, cx - r * 1.05, cy - r * 1.05, r * 2.1, r * 2.1);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 0.5;
    g.fillStyle = '#fff';
    g.beginPath();
    g.ellipse(cx - r * 0.28, cy - r * 0.5, r * 0.36, r * 0.16, -0.5, 0, Math.PI * 2);
    g.fill();
    g.restore();
    path();
    g.lineWidth = 4;
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.stroke();
  }

  function makeCandy(type, art) {
    const c = sheet(CANDY_SIZE, CANDY_SIZE);
    const g = c.getContext('2d');
    const m = CANDY_SIZE / 2;
    if (type === 'blue') {                      // wrapped, with twisted ends
      for (const side of [-1, 1]) {
        g.beginPath();
        g.moveTo(m + side * 26, m);
        g.lineTo(m + side * 60, m - 28);
        g.lineTo(m + side * 52, m);
        g.lineTo(m + side * 60, m + 28);
        g.closePath();
        g.fillStyle = '#8fe0ff'; g.fill();
        g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.stroke();
      }
      swirl(g, art, () => ball(g, m, m, 34), m, m, 34, '#0a63c9', '#8fe0ff');
    } else if (type === 'star') {               // sugar star
      swirl(g, art, () => star(g, m, m + 4, 60, 30), m, m, 58, '#6a1fd0', '#e3c2ff');
    } else if (type === 'gold') {               // a stack of coins
      for (const [dx, y] of [[5, 98], [-5, 72], [3, 44]]) {
        const coin = g.createLinearGradient(m - 46, 0, m + 46, 0);
        coin.addColorStop(0, '#a86a08'); coin.addColorStop(0.4, '#fff0a0'); coin.addColorStop(1, '#c98a12');
        g.fillStyle = '#8a5606';
        g.beginPath(); g.ellipse(m + dx, y + 10, 46, 18, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = coin;
        g.beginPath(); g.ellipse(m + dx, y, 46, 18, 0, 0, Math.PI * 2); g.fill();
        g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.8)'; g.stroke();
      }
    } else if (type === 'green') {              // jawbreaker, ring inside ring
      swirl(g, art, () => ball(g, m, m, 58), m, m, 58, '#0b7a3c', '#a9ffc4');
      [['#eafff0', 38], ['#1fae5c', 28], ['#fff7b0', 17], ['#ff7ab8', 8]].forEach(([color, r]) => {
        g.fillStyle = color; ball(g, m, m, r); g.fill();
      });
    } else {                                    // pink: lollipop
      g.lineCap = 'round';
      g.lineWidth = 9; g.strokeStyle = '#fff4e2';
      g.beginPath(); g.moveTo(m, 80); g.lineTo(m, 122); g.stroke();
      swirl(g, art, () => ball(g, m, 46, 42), m, 46, 42, '#e0218a', '#ffc4e6');
    }
    return c;
  }

  function candies(img) {
    const art = trim(img);
    const set = {};
    for (const type of ['pink', 'blue', 'gold', 'green', 'star']) set[type] = makeCandy(type, art);
    return set;
  }

  root.InvadersArt = { trim, trimSet, silhouette, candies };
})(window);
