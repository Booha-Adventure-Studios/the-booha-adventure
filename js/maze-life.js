/* What makes the Maze look alive, drawn in painting pixels:
     the Karasuki tree   slow, creepy glows that move behind it
     the Talk Time House  its windows: a lamp fails, a light walks from room to
                          room, somebody passes, a window turns the wrong color
     the lanterns         This Week (warm) and the practice weeks (blue)
     blue fireflies       one for each game practiced (js/core/practice-week.js)
   Millersburg's storm is in js/core/maze-world-entrances.js.
   Calm screens (low power, reduced motion) keep the still glows only. */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;
  const dots = new Map();
  function dot(color) {
    let c = dots.get(color);
    if (!c) {
      c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, color); r.addColorStop(0.25, `${color}aa`); r.addColorStop(1, `${color}00`);
      g.fillStyle = r; g.fillRect(0, 0, 64, 64);
      dots.set(color, c);
    }
    return c;
  }
  function glow(ctx, x, y, r, color, alpha, squash = 1) {
    if (alpha <= 0 || r <= 0) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(dot(color), x - r, y - r * squash, r * 2, r * 2 * squash);
  }
  const add = (ctx, draw) => { ctx.globalCompositeOperation = 'lighter'; draw(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; };

  /* ── Karasuki ─────────────────────────────────────────────
     Something breathes behind the tree. Every so often it stirs: the glow
     swells, leans to one side and sinks away again. */
  let stir = { at: 6, side: 1 };
  function karasuki(ctx, place, now, calm) {
    const t = calm ? 0 : now / 1000, { x, base, h } = place;
    const age = t - stir.at;
    if (!calm && age > 5) stir = { at: t + 6 + Math.random() * 8, side: Math.random() < 0.5 ? -1 : 1 };
    const wake = age > 0 && age < 5 ? Math.sin(age / 5 * Math.PI) ** 2 : 0;
    const breath = 0.5 + 0.5 * Math.sin(t * 0.55);
    add(ctx, () => {
      glow(ctx, x + Math.sin(t * 0.21) * 16, base - h * 0.52, h * (0.62 + 0.06 * breath), '#4b1f86', 0.34 + 0.12 * breath);
      glow(ctx, x + Math.cos(t * 0.17 + 1) * 34, base - h * 0.66, h * 0.42, '#6b2f9e', 0.16 + 0.1 * Math.sin(t * 0.37 + 2));
      glow(ctx, x + Math.sin(t * 0.13 + 3) * 42, base - h * 0.38, h * 0.36, '#1f7a4a', 0.2 + 0.1 * Math.sin(t * 0.43));
      if (wake) {
        glow(ctx, x + stir.side * (14 + wake * 34), base - h * 0.6, h * (0.34 + wake * 0.16), '#39d97a', 0.3 * wake);
        glow(ctx, x + stir.side * (8 + wake * 20), base - h * 0.62, h * 0.2, '#c9a2ff', 0.34 * wake);
      }
      if (calm) return;
      // Thin wisps climb out from behind the branches.
      for (let i = 0; i < 5; i++) {
        const p = (t * 0.045 + i * 0.2) % 1, sway = Math.sin(t * 0.6 + i * 1.9) * 16;
        glow(ctx, x + (i - 2) * 30 + sway, base - h * (0.35 + p * 0.85), 13 + p * 16, i % 2 ? '#7a4bc4' : '#2f9a62', Math.sin(p * Math.PI) * 0.26, 1.7);
      }
    });
  }
  // In front of the tree: a line of light under its door, brighter when it stirs.
  function karasukiDoor(ctx, place, now, calm) {
    const t = now / 1000, age = t - stir.at, wake = !calm && age > 0 && age < 5 ? Math.sin(age / 5 * Math.PI) ** 2 : 0;
    add(ctx, () => glow(ctx, place.x, place.base - place.h * 0.13, 15, '#57e08c', 0.1 + 0.4 * wake, 0.5));
  }

  /* ── Talk Time House ──────────────────────────────────────
     Windows as shares of the house picture: middle x, middle y, width, height. */
  const WINDOWS = {
    attic: [0.497, 0.267, 0.034, 0.09],
    up1: [0.396, 0.48, 0.058, 0.125], up2: [0.495, 0.475, 0.066, 0.13], up3: [0.594, 0.48, 0.058, 0.125],
    side: [0.21, 0.508, 0.042, 0.08],
    tower1: [0.795, 0.5, 0.046, 0.125], tower2: [0.864, 0.5, 0.044, 0.125],
    low1: [0.213, 0.77, 0.046, 0.12], low2: [0.361, 0.77, 0.046, 0.12],
    bay1: [0.718, 0.78, 0.046, 0.14], bay2: [0.799, 0.76, 0.058, 0.15], bay3: [0.866, 0.76, 0.05, 0.15],
  };
  // The three house pictures are cut a little differently.
  const SHIFT = { winter: () => 0, christmas: x => 0.03 - (x - 0.21) * 0.05, default: x => 0.02 - (x - 0.21) * 0.07 };
  const NAMES = Object.keys(WINDOWS);
  const pick = list => list[(Math.random() * list.length) | 0];
  const ACTS = [
    { kind: 'fail', len: 2.6, windows: () => [pick(NAMES)] },
    { kind: 'dark', len: 4.5, windows: () => [pick(NAMES)] },
    { kind: 'walk', len: 4.8, windows: () => pick([['up1', 'up2', 'up3', 'tower1', 'tower2'], ['low1', 'low2', 'bay1', 'bay2', 'bay3'], ['tower2', 'tower1', 'up3', 'up2', 'up1', 'side']]) },
    { kind: 'pass', len: 2.4, windows: () => [pick(['up1', 'up2', 'up3', 'bay2', 'tower1', 'low2'])] },
    { kind: 'odd', len: 3.6, color: () => pick(['#58ff9a', '#b26bff', '#5ab8ff']), windows: () => [pick(['attic', 'attic', 'side', 'up2', 'tower2', 'low1'])] },
    { kind: 'all', len: 1.7, windows: () => NAMES },
  ];
  let act = null, nextAct = 2.5, lastKind = '';
  function pane(ctx, p) {   // an arched window
    const { x, y, w, h } = p, r = w / 2;
    ctx.beginPath();
    ctx.moveTo(x - r, y + h / 2); ctx.lineTo(x - r, y - h / 2 + r); ctx.arc(x, y - h / 2 + r, r, Math.PI, 0); ctx.lineTo(x + r, y + h / 2); ctx.closePath();
  }
  function shade(ctx, p, amount) {
    if (amount <= 0.01) return;
    ctx.globalAlpha = Math.min(1, amount) * 0.86; ctx.fillStyle = '#0a0b14'; pane(ctx, p); ctx.fill(); ctx.globalAlpha = 1;
  }
  function shine(ctx, p, color, amount) {
    if (amount <= 0.01) return;
    add(ctx, () => {
      ctx.globalAlpha = Math.min(1, amount) * 0.5; ctx.fillStyle = color; pane(ctx, p); ctx.fill();
      glow(ctx, p.x, p.y, p.h * 1.15, color, amount * 0.55);
    });
  }
  function house(ctx, place, look, now, calm) {
    const { x, base, w, h } = place, t = now / 1000, shift = SHIFT[look] || SHIFT.default;
    const at = name => { const [fx, fy, fw, fh] = WINDOWS[name]; return { x: x + (fx + shift(fx) - 0.5) * w, y: base - h + fy * h, w: fw * w, h: fh * h }; };
    add(ctx, () => glow(ctx, x, base - h * 0.32, 130, '#ff9a3c', 0.13 + (calm ? 0 : 0.03 * Math.sin(t * 1.3))));
    if (calm) return;
    // Candles are never quite still.
    NAMES.forEach((name, i) => shade(ctx, at(name), 0.1 + 0.1 * Math.sin(t * (2.1 + i * 0.37) + i * 2) * Math.sin(t * (5.3 + i * 0.21))));
    if (!act && t > nextAct) {
      const kind = pick(ACTS.filter(a => a.kind !== lastKind));
      lastKind = kind.kind;
      act = { kind: kind.kind, len: kind.len, from: t, windows: kind.windows(), color: kind.color ? kind.color() : null, dir: Math.random() < 0.5 ? 1 : -1, seed: Math.random() * 9 };
    }
    if (!act) return;
    const q = (t - act.from) / act.len;
    if (q >= 1 || q < 0) { act = null; nextAct = t + 1.6 + Math.random() * 3.4; return; }
    const stutter = Math.sin(t * 31 + act.seed) + Math.sin(t * 47 + act.seed * 2) > 0.1 ? 1 : 0;
    if (act.kind === 'fail') {
      const p = at(act.windows[0]);
      if (stutter) shade(ctx, p, 1); else shine(ctx, p, '#ffd9a0', 0.35);
    } else if (act.kind === 'dark') {
      const p = at(act.windows[0]), on = q > 0.9;
      shade(ctx, p, q < 0.08 ? q / 0.08 : on ? (stutter ? 1 : 0) : 1);
    } else if (act.kind === 'walk') {
      // Somebody carries a lamp through the dark rooms.
      const n = act.windows.length, pos = q * (n + 0.6) - 0.3;
      act.windows.forEach((name, i) => {
        const near = Math.max(0, 1 - Math.abs(pos - i) / 0.75), p = at(name);
        shade(ctx, p, Math.min(1, Math.sin(q * Math.PI) * 3) * (1 - near) * 0.9);
        shine(ctx, p, '#ffc46b', near * 0.9);
      });
    } else if (act.kind === 'pass') {
      // A shape crosses the window and does not hurry.
      const p = at(act.windows[0]), sx = p.x + act.dir * (q * 2.4 - 1.2) * p.w;
      shine(ctx, p, '#ffc46b', Math.sin(q * Math.PI) * 0.35);
      ctx.save(); pane(ctx, p); ctx.clip();
      ctx.globalAlpha = 0.88; ctx.fillStyle = '#0a0b14';
      ctx.beginPath(); ctx.ellipse(sx, p.y - p.h * 0.08, p.w * 0.23, p.h * 0.16, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(sx, p.y + p.h * 0.42, p.w * 0.36, p.h * 0.4, 0, 0, TAU); ctx.fill();
      ctx.restore();
    } else if (act.kind === 'odd') {
      const p = at(act.windows[0]), k = Math.min(1, Math.sin(q * Math.PI) * 2);
      shade(ctx, p, k * 0.8); shine(ctx, p, act.color, k * (0.75 + 0.25 * Math.sin(t * 9)));
    } else {
      // Every lamp in the house drops for a moment, then comes back room by room.
      act.windows.forEach((name, i) => shade(ctx, at(name), q < 0.35 ? stutter : q < 0.4 + i * 0.045 ? 1 : 0));
    }
    ctx.globalAlpha = 1;
  }

  /* ── Lanterns ─────────────────────────────────────────────
     h: height on the painting. flame: how far down the picture it burns.
     sparks: the season's colors for its sparks, or null. */
  const LANTERNS = {
    this: { h: 92, flame: 0.6, colors: ['#fff6d2', '#ffb838', '#ff7a18'] },
    practice: { h: 62, flame: 0.66, colors: ['#f2fbff', '#8fcdf6', '#3f86c4'] },
  };
  function lantern(ctx, image, kind, x, y, now, calm, sparks) {
    const l = LANTERNS[kind], [core, mid, far] = l.colors, h = l.h, big = kind === 'this';
    const t = now / 1000 + x * 0.01, fy = y - h / 2 + h * l.flame;
    const b = calm ? 0.5 : 0.5 + 0.25 * Math.sin(t * 7.3) * Math.sin(t * 4.1) + 0.25 * Math.sin(t * 2.1);
    add(ctx, () => { glow(ctx, x, fy, h * 1.5, far, 0.26 + 0.1 * b); glow(ctx, x, y + h * 0.5, h * 0.9, mid, 0.1 + 0.05 * b); });
    glow(ctx, x, y + h * 0.49, h * 0.42, '#05070c', 0.75); ctx.globalAlpha = 1;
    if (image && image.complete && image.naturalWidth) { const w = h * image.naturalWidth / image.naturalHeight; ctx.drawImage(image, x - w / 2, y - h / 2, w, h); }
    add(ctx, () => {
      glow(ctx, x, fy, h * 0.34, mid, 0.34 + 0.22 * b); glow(ctx, x, fy - 2, h * 0.12, core, 0.55 + 0.3 * b);
      if (calm) return;
      const n = big ? 8 : 5;
      for (let i = 0; i < n; i++) {
        const p = (t * 0.17 + i / n) % 1, a = i * 2.4 + t * 0.4;
        glow(ctx, x + Math.cos(a) * h * (0.12 + p * 0.3), y - h * 0.3 - p * h * 0.95, h * (sparks ? 0.07 : 0.045) * (1 - p) + 0.6, sparks ? sparks[i % sparks.length] : core, Math.sin(p * Math.PI) * 0.9);
      }
    });
  }

  /* ── Fireflies ────────────────────────────────────────────
     side: 1 when the lantern is on the left, so they wander inward. */
  function fireflies(ctx, count, x, y, side, now, calm) {
    const t = calm ? 3 : now / 1000;
    if (!count) return;
    add(ctx, () => {
      for (let i = 0; i < Math.min(9, count); i++) {
        const wander = 1 + 0.55 * Math.sin(t * 0.19 + i * 1.7), rx = (58 + i * 11) * wander, ry = (38 + i * 6) * wander;
        const where = a => [x + side * (24 + i * 4) + Math.cos(a) * rx, y - 44 + Math.sin(a * 1.31 + i) * ry];
        const a = t * (0.36 + 0.05 * (i % 4)) + i * 2.399;
        const blink = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(t * (1.7 + i * 0.13) + i * 2.1), 1.6);
        if (!calm) for (let j = 1; j < 4; j++) { const [tx, ty] = where(a - j * 0.08); glow(ctx, tx, ty, 7 - j, '#4aa8ff', 0.2 * blink * (1 - j / 4)); }
        const [fx, fy] = where(a);
        glow(ctx, fx, fy, 25, '#2f8dff', 0.55 * blink); glow(ctx, fx, fy, 10, '#8fd4ff', 0.95 * blink); glow(ctx, fx, fy, 4.4, '#ffffff', 0.55 + blink);
      }
    });
  }

  // Low mist at the feet of the three worlds.
  function mist(ctx, now, snowy, calm) {
    const t = calm ? 0 : now / 1000;
    for (let i = 0; i < 7; i++) glow(ctx, 440 + i * 115 + Math.sin(t * 0.13 + i * 2) * 50, 414 + Math.sin(i * 3) * 8, 78, snowy ? '#8fa3c4' : '#8c9a7c', 0.1);
    ctx.globalAlpha = 1;
  }

  root.BoohaMazeLife = Object.freeze({ glow, karasuki, karasukiDoor, house, lantern, fireflies, mist, WINDOWS, LANTERNS });
})(typeof window !== 'undefined' ? window : globalThis);
