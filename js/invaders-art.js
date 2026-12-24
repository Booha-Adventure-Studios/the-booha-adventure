/* Booha Invaders: getting the pictures ready.

   Runs once while the game loads. It does three jobs:
   1. trims the empty space around each sprite, so what you see is what
      gets hit (new art can be dropped in without measuring anything);
   2. makes the light copy of a rock that shows when it is hit;
   3. makes the cool blue copies used for Booha's reflection.

   Everything is painted into small canvases, because iPads ignore
   ctx.filter. Talks to: invaders-engine.js, which calls InvadersArt. */
(function (root) {
  'use strict';

  const SOLID = 60;             // alpha above this counts as part of the picture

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

  // The same sprite in one cool color, keeping its light and shade.
  function moonlit(sprite, color) {
    const c = sheet(sprite.width, sprite.height);
    const g = c.getContext('2d');
    g.drawImage(sprite, 0, 0);
    g.globalCompositeOperation = 'color';
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'destination-in';   // back to the sprite's outline
    g.drawImage(sprite, 0, 0);
    return c;
  }

  root.InvadersArt = { trim, trimSet, silhouette, moonlit };
})(window);
