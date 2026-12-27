/* The light on the Maze's path. The maze goes dark every Sunday; each game
   cleared sends light further along the real path, from the opening. At nine
   the whole maze is lit.

   maze-path.webp   the painting with its light out (the page's own picture)
   maze-light.webp  the lit maze, cut from the same painting
   maze-path-map.webp  red: how far along the path, green: how strongly lit

   Drawn in painting pixels (js/maze-camera.js). */
(function (root) {
  'use strict';

  const AREA = { x: 340, y: 350, w: 940, h: 380 };
  const NINE = 9, TOP = 250, SOFT = 5;
  const SECONDS_PER_GAME = 2.3;

  let lit = null, map = null;         // the pictures
  let order = null, strength = null, front = [];
  let mask = null, maskCtx = null, pixels = null, sheet = null, sheetCtx = null;
  let shown = 0, drawn = -1, target = 0, flare = -1e9, sparks = [];

  // The map's numbers, and the points the light passes at each step.
  function read() {
    const c = document.createElement('canvas');
    c.width = map.naturalWidth; c.height = map.naturalHeight;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(map, 0, 0);
    const data = g.getImageData(0, 0, c.width, c.height).data;
    const n = c.width * c.height;
    order = new Uint8Array(n); strength = new Uint8Array(n);
    const cells = Array.from({ length: 51 }, () => new Map());
    for (let i = 0; i < n; i++) {
      order[i] = data[i * 4]; strength[i] = data[i * 4 + 1];
      if (strength[i] < 250) continue;
      const x = i % c.width, y = (i / c.width) | 0, step = Math.round(order[i] / TOP * 50);
      const key = `${(x / 16) | 0},${(y / 13) | 0}`, cell = cells[step].get(key);
      if (cell) { cell[0] += x; cell[1] += y; cell[2]++; } else cells[step].set(key, [x, y, 1]);
    }
    front = cells.map(m => [...m.values()].sort((a, b) => b[2] - a[2]).slice(0, 5)
      .map(([x, y, k]) => [AREA.x + x / k * AREA.w / c.width, AREA.y + y / k * AREA.h / c.height]));
    mask = document.createElement('canvas'); mask.width = c.width; mask.height = c.height;
    maskCtx = mask.getContext('2d'); pixels = maskCtx.createImageData(c.width, c.height);
    sheet = document.createElement('canvas'); sheet.width = lit.naturalWidth; sheet.height = lit.naturalHeight;
    sheetCtx = sheet.getContext('2d');
  }
  const ready = image => !!(image && image.complete && image.naturalWidth > 0);

  function paint(p) {
    if (p === drawn) return;
    drawn = p;
    const edge = p * TOP, d = pixels.data;
    for (let i = 0, j = 3; i < order.length; i++, j += 4) {
      const v = (edge - order[i]) / SOFT;
      d[j] = p <= 0 || v <= 0 ? 0 : p >= 1 || v >= 1 ? strength[i] : strength[i] * v;
    }
    maskCtx.putImageData(pixels, 0, 0);
    sheetCtx.globalCompositeOperation = 'copy';
    sheetCtx.drawImage(mask, 0, 0, sheet.width, sheet.height);
    sheetCtx.globalCompositeOperation = 'source-in';
    sheetCtx.drawImage(lit, 0, 0);
  }

  // games: how many of the nine are cleared. hold: the light waits.
  function draw(ctx, now, dt, options) {
    if (!ready(lit) || !ready(map)) return;
    if (!order) read();
    target = Math.min(NINE, Math.max(0, options.games || 0)) / NINE;
    if (!options.hold && shown !== target) {
      const gap = target - shown;
      if (options.still) shown = target;
      else if (gap > 0) shown = Math.min(target, shown + dt / (NINE * SECONDS_PER_GAME) * (gap > 0.2 ? 3 : 1));
      else shown = Math.max(target, shown - dt);
      if (gap > 0 && !options.still) {
        (front[Math.round(shown * 50)] || []).forEach(([x, y]) => {
          for (let i = 0; i < 2 && sparks.length < 260; i++) {
            sparks.push({ x: x + (Math.random() - 0.5) * 18, y: y + (Math.random() - 0.5) * 12, vx: (Math.random() - 0.5) * 50, vy: -44 * Math.random(),
              life: 0.5 + Math.random() * 0.5, r: 3 + Math.random() * 5, color: Math.random() < 0.4 ? '#fff3c0' : '#ffa62e' });
          }
        });
      }
      if (shown >= 1 && gap > 0) flare = now;
    }
    if (shown <= 0) return;
    paint(shown);
    ctx.globalAlpha = 1;
    ctx.drawImage(sheet, AREA.x, AREA.y, AREA.w, AREA.h);
    if (options.still) return;
    const breath = Math.sin(now / 625), full = shown >= 1;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (full ? 0.3 + 0.14 * breath : 0.08 + 0.05 * breath) + Math.max(0, 1 - (now - flare) / 1600) * 0.6;
    ctx.drawImage(sheet, AREA.x, AREA.y, AREA.w, AREA.h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
  function drawSparks(ctx, dt, glow) {
    if (!sparks.length) return;
    ctx.globalCompositeOperation = 'lighter';
    sparks = sparks.filter(p => (p.life -= dt * 1.1) > 0);
    sparks.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 14 * dt; glow(ctx, p.x, p.y, p.r * p.life + 1, p.color, p.life); });
    ctx.globalCompositeOperation = 'source-over';
  }

  root.BoohaMazeLight = Object.freeze({
    AREA, draw, drawSparks,
    use(litImage, mapImage) { lit = litImage; map = mapImage; order = null; drawn = -1; },
    // Coming back from a game: start from what was already lit.
    start(games) { shown = Math.min(NINE, Math.max(0, games || 0)) / NINE; },
    games: () => Math.round(shown * NINE),
    isMoving: () => shown !== target,
  });
})(typeof window !== 'undefined' ? window : globalThis);
