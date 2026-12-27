/*
 * Karasuki watchers: people standing in the woods.
 *
 * You see two small soft lights at head height beside a tree trunk, and almost
 * see the person. Size comes from how far back the feet are. When Booha comes
 * near, the lights go out first, then the person steps back behind the tree.
 *
 * Spots are in js/karasuki-atmos-data.js (rooms[id].steps.watchers), as
 *   [x, feet y, side the trunk is on (1 right, -1 left), games needed]
 * and `someone` is the room's strange one: { x, feet, h, need } for a person,
 * or { lights: [[x, y, gap], ...], need } for lights in something that is
 * already in the picture (the scarecrows), or { people: [[x, feet, h, window], ...],
 * need } for people behind glass, where window is the pane [x, y, w, h] they are
 * seen through. The first is there from `need`, the others from nine games.
 * js/karasuki-steps.js draws them.
 */
(function (root) {
  'use strict';

  const NEAR_X = 120, NEAR_Y = 470;      // Booha this close and they hide
  const WARM = [255, 206, 132], PALE = [214, 226, 224], CORE = [255, 246, 222], DARK = [3, 6, 8];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // The height of a person whose feet are at y. ground: [horizon, scale].
  const personAt = (y, ground) => (y - ground[0]) * ground[1];

  function make(steps, random) {
    const between = (a, b) => a + random() * (b - a);
    const base = () => ({ out: 0, open: 0, blink: between(1.5, 5), late: between(0, 2.2), p: between(0, 9), tint: random() < 0.3 ? PALE : WARM });
    const people = steps.watchers.map(([x, y, side, need]) => Object.assign(base(), {
      x, y, side, need, h: personAt(y, steps.ground) * between(0.84, 1.1),
    }));
    const s = steps.someone;
    if (s && s.lights) {
      s.lights.forEach(([x, y, gap], i) => people.push(Object.assign(base(), {
        x, y, side: 0, need: i ? 9 : s.need, h: gap / 0.031, only: true, tint: WARM, late: i * 0.7,
      })));
    } else if (s && s.people) {
      s.people.forEach(([x, y, h, pane], i) => people.push(Object.assign(base(), { x, y, h, pane, side: 0, need: i ? 9 : s.need, solid: true })));
    } else if (s) people.push(Object.assign(base(), { x: s.x, y: s.feet, side: -1, need: s.need, h: s.h, late: 0, solid: true }));
    return { people, together: 5, since: 0 };
  }

  // One frame. env: { ctx, light(x, y, col, rx, ry, a), now, dt, booha, games, calm }
  function draw(crowd, env) {
    const { ctx, light, now, dt, booha, games, calm } = env;
    crowd.since += dt;
    if (games >= 9) { crowd.together -= dt; if (crowd.together < -0.2) crowd.together = 6.5; }
    for (const w of crowd.people) {
      const near = !w.only && !w.pane && Math.abs(booha.x - w.x) < NEAR_X && booha.y < NEAR_Y;
      const here = games >= w.need && !near && crowd.since > w.late;
      w.out += ((here || w.open > 0.15 ? 1 : 0) - w.out) * Math.min(1, dt * 1.7);
      w.blink -= dt;
      if (w.blink < -0.14) w.blink = random2(w) < 0.25 ? 0.22 : 2.4 + random2(w) * 4.6;   // now and then, twice
      const shut = games >= 9 ? crowd.together < 0 : w.blink < 0;
      const goal = here && w.out > 0.75 && !shut ? 1 : 0;
      w.open += (goal - w.open) * Math.min(1, dt * (goal ? 6 : 22));
      if (w.out < 0.02) continue;
      const h = w.h, x = w.x + w.side * h * 0.26 * (1 - w.out) + (calm || w.only ? 0 : Math.sin(now * 0.5 + w.p) * h * 0.012);
      const top = w.only ? w.y - h * 0.085 : w.y - h;
      if (w.pane) { ctx.save(); ctx.beginPath(); ctx.rect(...w.pane); ctx.clip(); }
      if (!w.only) {
        const body = (dy, rx, ry, a) => light(x, top + dy * h, DARK, rx * h, ry * h, a * w.out);
        // The strange one stands against a light, so it is drawn darker.
        for (let i = w.solid ? 3 : 1; i; i--) { body(0.09, 0.085, 0.12, 0.85); body(0.36, 0.17, 0.24, 0.7); body(0.7, 0.13, 0.36, 0.6); }
        if (w.solid) { body(0.2, 0.07, 0.1, 0.9); body(0.55, 0.12, 0.3, 0.95); body(0.78, 0.1, 0.26, 0.9); }   // one figure, not three shapes
      }
      if (w.open < 0.02) { if (w.pane) ctx.restore(); continue; }
      const ex = x + (w.only ? 0 : clamp((booha.x - w.x) / 500, -1, 1) * h * 0.016), ey = top + h * 0.085, gap = h * 0.031;
      const k = w.open * (0.86 + 0.14 * Math.sin(now * 1.3 + w.p));
      ctx.globalCompositeOperation = 'lighter';
      light(ex, ey, w.tint, h * 0.26, h * 0.26, 0.13 * k);
      for (const s of [-1, 1]) {
        light(ex + s * gap, ey, w.tint, h * 0.062, h * 0.062 * (0.35 + 0.65 * w.open), 0.6 * k);
        light(ex + s * gap, ey, CORE, h * 0.026, h * 0.026 * w.open, k);
      }
      ctx.globalCompositeOperation = 'source-over';
      if (w.pane) ctx.restore();
    }
  }
  // Each person blinks to their own clock.
  function random2(w) { w.p = (w.p * 9301 + 0.49297) % 233.28; return (w.p * 7.13) % 1; }

  root.KarasukiWatchers = Object.freeze({ make, draw, personAt });
})(typeof window !== 'undefined' ? window : globalThis);
