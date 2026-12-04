/* ============================================================
   Millersburg walker
   js/millersburg-walker.js

   October walking a room: where she may stand, how fast she goes,
   where she appears after an exit, and what she has touched. Pure logic
   in room image pixels (1536 x 1024, js/millersburg-rooms.js); no DOM.
   js/millersburg.js draws her and the scarecrow from this.

   Moving: tap (or hold and drag) anywhere and she walks there; tap an
   exit arrow or the scarecrow and she walks to it. Arrow keys work too.
   Exits: walking onto an arrow changes rooms. She must first move a little
   after arriving, so she never bounces straight back out.
   Scarecrow: bumping into it (or it into her) starts the encounter, after
   a short grace time on arrival.
   Farther up the road looks smaller (depth), for her and the scarecrow.
   ============================================================ */
(function (root) {
  'use strict';

  const FLOOR = { x0: 120, x1: 1416, y0: 420, y1: 990 };
  const SPEED = 330;              // room pixels per second, at full size
  const OCTOBER_H = 230;          // her height in room pixels at full size (was 270)
  const EXIT_R = 70;              // how close her feet must come to an arrow
  const ARM_DISTANCE = 60;        // walk this far after arriving before exits work
  const ENTRY_INSET = 170;        // how far inside the room she appears
  const BUMP_R = 66;              // feet apart that counts as a bump (full size; shrunk with her)
  const BUMP_GRACE = 1.2;         // seconds after arriving before a bump counts
  const STEP_FRAME = 0.17;        // seconds per walking frame
  const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };

  // 0.5 far up the road, 1 on the near road, a little more right at the front.
  function depth(y) {
    return Math.max(0.5, Math.min(1.1, 0.75 + 0.25 * ((y - 600) / 300)));
  }

  function clampTo(bounds, x, y) {
    return {
      x: Math.max(bounds.x0, Math.min(bounds.x1, x)),
      y: Math.max(bounds.y0, Math.min(bounds.y1, y))
    };
  }

  // The floor she may use, narrowed to what the screen shows.
  // view: { x0, x1, y0, y1 } in room pixels (null = the whole room).
  function floorFor(view) {
    if (!view) return Object.assign({}, FLOOR);
    const margin = 40;
    return {
      x0: Math.max(FLOOR.x0, view.x0 + margin),
      x1: Math.min(FLOOR.x1, view.x1 - margin),
      y0: Math.max(FLOOR.y0, view.y0 + 10),
      y1: Math.min(FLOOR.y1, view.y1 - 8)
    };
  }

  // Where she appears. cameFrom: the direction she left the last room by
  // ('up' means she walked up, so she arrives at this room's bottom arrow).
  // exits: [{ dir, x, y }] as placed on screen this time.
  function spawnPoint(cameFrom, exits, view) {
    const floor = floorFor(view);
    const centre = { x: (floor.x0 + floor.x1) / 2, y: floor.y0 + (floor.y1 - floor.y0) * 0.62 };
    const entry = cameFrom && (exits || []).find(e => e.dir === OPPOSITE[cameFrom]);
    if (!entry) return clampTo(floor, centre.x, centre.y);
    const dx = centre.x - entry.x;
    const dy = centre.y - entry.y;
    const d = Math.hypot(dx, dy) || 1;
    const step = Math.min(ENTRY_INSET, d * 0.8);
    return clampTo(floor, entry.x + (dx / d) * step, entry.y + (dy / d) * step);
  }

  function createWalker(start) {
    const p = start || { x: 768, y: 800 };
    return {
      x: p.x, y: p.y, tx: p.x, ty: p.y,
      face: 1, walking: false, t: 0, frameT: 0, frame: 0,
      moved: 0, sinceArrive: 0, chase: null
    };
  }

  function arrive(w, point) {
    w.x = w.tx = point.x;
    w.y = w.ty = point.y;
    w.walking = false;
    w.moved = 0;
    w.sinceArrive = 0;
    w.chase = null;
    w.frame = 0;
  }

  function setTarget(w, point, floor) {
    const p = clampTo(floor || FLOOR, point.x, point.y);
    w.tx = p.x;
    w.ty = p.y;
    w.chase = null;
  }

  // One frame. input: { keys: { dx, dy } | null, chase: { x, y } | null }.
  function step(w, dt, floor, input) {
    const f = floor || FLOOR;
    w.t += dt;
    w.sinceArrive += dt;
    const keys = input && input.keys;
    const chase = input && input.chase;
    if (keys && (keys.dx || keys.dy)) {
      const n = Math.hypot(keys.dx, keys.dy) || 1;
      w.tx = w.x + (keys.dx / n) * 60;
      w.ty = w.y + (keys.dy / n) * 60;
      w.chase = null;
    } else if (chase) {
      w.tx = chase.x;
      w.ty = chase.y;
    }
    const target = clampTo(f, w.tx, w.ty);
    const dx = target.x - w.x;
    const dy = target.y - w.y;
    const d = Math.hypot(dx, dy);
    if (d < 3) {
      w.walking = false;
      w.frame = 0;
      return w;
    }
    const move = Math.min(d, SPEED * depth(w.y) * dt);
    w.x += (dx / d) * move;
    w.y += (dy / d) * move;
    w.moved += move;
    w.walking = true;
    if (Math.abs(dx) > 1) w.face = dx < 0 ? -1 : 1;
    w.frameT += dt;
    if (w.frameT >= STEP_FRAME) { w.frameT = 0; w.frame = 1 - w.frame; }
    return w;
  }

  // The exit her feet are on, once she has walked a little since arriving.
  function exitAt(w, exits) {
    if (w.moved < ARM_DISTANCE) return null;
    let best = null;
    let bestD = EXIT_R;
    (exits || []).forEach(e => {
      const d = Math.hypot(w.x - e.x, w.y - e.y);
      if (d <= bestD) { best = e; bestD = d; }
    });
    return best;
  }

  // True when October and the scarecrow (feet at s.x, s.y) touch. Up and
  // down count more than sideways: the road is seen at a slant.
  function bumped(w, s) {
    if (!s || w.sinceArrive < BUMP_GRACE) return false;
    const r = BUMP_R * depth((w.y + s.y) / 2);
    return Math.hypot(w.x - s.x, (w.y - s.y) * 1.6) < r;
  }

  const api = {
    FLOOR, SPEED, OCTOBER_H, EXIT_R, ARM_DISTANCE, ENTRY_INSET, BUMP_R, BUMP_GRACE, OPPOSITE,
    depth, floorFor, spawnPoint, createWalker, arrive, setTarget, step, exitAt, bumped
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BoohaMillersburgWalker = api;
})(typeof window !== 'undefined' ? window : null);
