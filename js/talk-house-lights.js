/* ============================================================
   Talk Time House lights
   js/talk-house-lights.js

   One painting, every state. darken() makes the night version of a picture
   once: flames and lampshades go out, daylight in the windows turns to
   moonlight, colours cool down. compose() then lays the original painting
   back over it, one soft pool of light per lamp.

   nightPixel() is the whole look and has no screen code (tests).
   ============================================================ */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BoohaTalkHouseLights = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const KNEE = 71;            // brightness (0-255) above which light sources are put out
  const KEEP = 0.12;          // how much of the brightness above the knee is left
  const COLOUR = 0.35;        // how much of the original colour the night keeps
  const NIGHT = [0.56, 0.68, 0.98];

  // Darkens RGBA pixels in place.
  function nightPixels(data) {
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const light = r * 0.3 + g * 0.59 + b * 0.11;
      const k = light > KNEE ? (KNEE + (light - KNEE) * KEEP) / light : 1;
      const grey = light * k * (1 - COLOUR);
      data[i] = (r * k * COLOUR + grey) * NIGHT[0];
      data[i + 1] = (g * k * COLOUR + grey) * NIGHT[1];
      data[i + 2] = (b * k * COLOUR + grey) * NIGHT[2];
    }
    return data;
  }

  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function darken(img, w, h) {
    const c = canvas(w, h);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h);
    nightPixels(px.data);
    ctx.putImageData(px, 0, 0);
    return c;
  }

  // A soft pool of the painting around x, y, drawn onto ctx.
  let pool = null;
  function drawPool(ctx, img, lamp, level) {
    if (!(level > 0)) return;
    const r = lamp.r, size = Math.ceil(r * 2);
    if (!pool) pool = canvas(size, size);
    if (pool.width < size) { pool.width = size; pool.height = size; }
    const p = pool.getContext('2d');
    p.globalCompositeOperation = 'source-over';
    p.clearRect(0, 0, pool.width, pool.height);
    p.drawImage(img, r - lamp.x, r - lamp.y);
    if (lamp.tint) {
      p.globalCompositeOperation = 'multiply';
      p.fillStyle = lamp.tint;
      p.fillRect(0, 0, size, size);
    }
    p.globalCompositeOperation = 'destination-in';
    const g = p.createRadialGradient(r, r, 0, r, r, r);
    [[0, 1], [0.25, 0.86], [0.5, 0.5], [0.75, 0.15], [1, 0]].forEach(([at, a]) => g.addColorStop(at, `rgba(0,0,0,${a})`));
    p.fillStyle = g;
    p.fillRect(0, 0, size, size);
    ctx.save();
    ctx.globalAlpha = Math.min(1, level);
    ctx.drawImage(pool, 0, 0, size, size, lamp.x - r, lamp.y - r, size, size);
    ctx.restore();
  }

  // levels: 0..1 per lamp. full: 0..1, the finished room (the painting itself).
  function compose(ctx, art, lamps, levels, full) {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.drawImage(art.dark, 0, 0);
    if (!(full >= 1)) lamps.forEach((lamp, i) => drawPool(ctx, art.lit, lamp, levels[i] || 0));
    if (full > 0) { ctx.globalAlpha = Math.min(1, full); ctx.drawImage(art.lit, 0, 0); }
    ctx.restore();
  }

  return Object.freeze({ nightPixels, darken, drawPool, compose, KNEE });
});
