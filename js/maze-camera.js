/* The Maze's camera. Everything on the Maze lives on the painting's own pixels
   (1536 x 1024), so nothing slides off it on any screen.

   'full'   the first visit of the week, 9.5 s: drift over the dark forest, sink
            toward the three worlds, then settle back to show the whole maze.
   'short'  every other visit, 3 s.
   With reduced motion both land at once. Times and shots only: no drawing. */
(function (root) {
  'use strict';

  const W = 1536, H = 1024;
  const LENGTH = { full: 9500, short: 3000 };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  let vw = 1, vh = 1;
  let shot = null;               // { kind, from } while the opening plays
  let view = { x: W / 2, y: H / 2, s: 1 };

  // Never past the edge of the painting.
  function fit(c) {
    const hw = vw / 2 / c.s, hh = vh / 2 / c.s;
    return { s: c.s, x: hw * 2 >= W ? W / 2 : clamp(c.x, hw, W - hw), y: hh * 2 >= H ? H / 2 : clamp(c.y, hh, H - hh) };
  }
  const cover = () => Math.max(vw / W, vh / H);
  const wide = () => ({ x: W / 2, y: H / 2, s: cover() });
  // The whole maze, the three worlds and the lanterns.
  function near() {
    const low = vh < 480;
    return { x: 816, y: low ? 505 : 484, s: Math.max(cover(), Math.min(vw / 985, vh / (low ? 690 : 660))) };
  }

  // One smooth curve through the shots: [when, x, y, zoom].
  function along(points, q) {
    let i = 0;
    while (i < points.length - 2 && q > points[i + 1][0]) i++;
    const before = points[Math.max(0, i - 1)], a = points[i], b = points[i + 1], after = points[Math.min(points.length - 1, i + 2)];
    const span = b[0] - a[0], u = clamp((q - a[0]) / span, 0, 1), u2 = u * u, u3 = u2 * u;
    const mix = k => {
      const f = k === 3 ? Math.log : v => v;
      const ma = i === 0 ? 0 : (f(b[k]) - f(before[k])) / (b[0] - before[0]) * span;
      const mb = i === points.length - 2 ? 0 : (f(after[k]) - f(a[k])) / (after[0] - a[0]) * span;
      const v = (2 * u3 - 3 * u2 + 1) * f(a[k]) + (u3 - 2 * u2 + u) * ma + (-2 * u3 + 3 * u2) * f(b[k]) + (u3 - u2) * mb;
      return k === 3 ? Math.exp(v) : v;
    };
    return { x: mix(1), y: mix(2), s: mix(3) };
  }
  function shots(kind) {
    const a = wide(), b = near();
    if (kind === 'short') return [[0, a.x, a.y, a.s * 1.06], [1, b.x, b.y, b.s]];
    return [[0, a.x - 70, a.y - 90, a.s * 1.1], [0.3, a.x - 20, a.y - 40, a.s * 1.13], [0.66, 800, 360, b.s * 1.34], [1, b.x, b.y, b.s]];
  }

  function size(width, height) { vw = Math.max(1, width); vh = Math.max(1, height); view = fit(shot ? along(shots(shot.kind), 0) : view.landed ? near() : wide()); }
  function open(kind, now) { shot = { kind: LENGTH[kind] ? kind : 'short', from: now }; }
  function land() { shot = null; const v = fit(near()); view = { ...v, landed: true }; return view; }
  // How far the opening has come, 0 to 1; 1 when none is playing.
  function progress(now) { return shot ? clamp((now - shot.from) / LENGTH[shot.kind], 0, 1) : 1; }
  function update(now) {
    if (!shot) return view;
    const q = progress(now);
    if (q >= 1) return land();
    view = fit(along(shots(shot.kind), q));
    return view;
  }

  root.BoohaMazeCamera = Object.freeze({
    W, H, LENGTH, size, open, land, update, progress,
    view: () => view,
    isOpening: () => !!shot,
    toScreen: (ix, iy) => ({ x: (ix - view.x) * view.s + vw / 2, y: (iy - view.y) * view.s + vh / 2 }),
    toPainting: (x, y) => ({ ix: clamp((x - vw / 2) / view.s + view.x, 0, W), iy: clamp((y - vh / 2) / view.s + view.y, 0, H) }),
  });
})(typeof window !== 'undefined' ? window : globalThis);
