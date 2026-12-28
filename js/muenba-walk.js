/* How Booha moves in Muenba: like in Akiya (js/akiya.js). He has weight. He gathers speed,
   leans into the way he goes, slows down as he arrives and glides to a stop.

   Tap: he goes there. Hold and drag: he follows the finger. Arrow keys or WASD: he flies.
   A tap near a path means the path. If a corner is in the way he goes round by the middle.

     const walk = MuenbaWalk.create(d)      d: what js/muenba.js knows (see there)
       .step(dt, to, through)   moves d.at, returns how far. to: { x, y } or null.
                                through: walls do not count (floating in through a gate)
       .steer(now)  a held finger's place, or null      .keys()  is a key held?
       .dragged()   the tap that just ended was a drag
       .lean()  .left()  .stop() */
(function (root) {
  'use strict';
  const GRIP_MS = 130, ARRIVE = 4.5, NEAR = 6, HOLD_MS = 180, DRAG = 12, GATE = 74;
  const KEY = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down' };

  function create(d) {
    let vx = 0, vy = 0, left = false, held = null, wasDrag = -1e9, still = 0;
    const down = new Set(), clock = () => root.performance.now();

    // Where he may stand: the room's walkable places, inside the picture (d.inside).
    let from = null, ground = [];
    function places() {
      const now = d.walkable();
      if (now !== from) { from = now; const q = d.inside; ground = now.map(r => ({ x0: Math.max(q.x0, r.x), y0: Math.max(q.y0, r.y), x1: Math.min(q.x1, r.x + r.w), y1: Math.min(q.y1, r.y + r.h) })).filter(r => r.x1 > r.x0 && r.y1 > r.y0); }
      return ground;
    }
    const can = (x, y) => places().some(r => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1);
    function nearest(p) {
      let best = p, far = Infinity;
      places().forEach(r => { const x = Math.max(r.x0, Math.min(r.x1, p.x)), y = Math.max(r.y0, Math.min(r.y1, p.y)), q = Math.hypot(x - p.x, y - p.y); if (q < far) { far = q; best = { x, y }; } });
      return best;
    }

    // Straight there, or first to the middle of the room?
    function open(a, b) {
      const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 14);
      for (let i = 1; i <= n; i++) if (!can(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n)) return false;
      return true;
    }
    // The nearest place he can stand.
    function reach(p) {
      const gate = d.exits().find(e => Math.hypot(e.x - p.x, e.y - p.y) < GATE);
      return nearest(gate || p);
    }

    function step(dt, to, through) {
      const top = d.top(), at = d.at, kx = (down.has('right') ? 1 : 0) - (down.has('left') ? 1 : 0), ky = (down.has('down') ? 1 : 0) - (down.has('up') ? 1 : 0);
      if (!through && !can(at.x, at.y)) Object.assign(at, nearest(at));      // wherever he was put: back on the ground
      let wantX = 0, wantY = 0, arrived = false;
      if (!through && (kx || ky)) { const n = Math.hypot(kx, ky); wantX = kx / n * top; wantY = ky / n * top; }
      else if (to) {
        const end = through ? to : reach(to), dist = Math.hypot(end.x - at.x, end.y - at.y);
        const way = through || dist < 30 || open(at, end) || !open(at, d.middle) ? end : d.middle, dx = way.x - at.x, dy = way.y - at.y, n = Math.hypot(dx, dy) || 1;
        const speed = Math.min(top, way === end ? dist * ARRIVE : top);
        wantX = dx / n * speed; wantY = dy / n * speed; arrived = dist < NEAR;
      }
      const grip = 1 - Math.exp(-dt / GRIP_MS), x0 = at.x, y0 = at.y;
      vx += (wantX - vx) * grip; vy += (wantY - vy) * grip;
      const mx = vx * dt / 1000, my = vy * dt / 1000, n = Math.max(1, Math.ceil(Math.hypot(mx, my) / 12));
      for (let i = 0; i < n; i++) {      // along a wall he slides
        if (through || can(at.x + mx / n, at.y)) at.x += mx / n; else vx = 0;
        if (through || can(at.x, at.y + my / n)) at.y += my / n; else vy = 0;
      }
      if (Math.abs(vx) > 25) left = vx < 0;
      const gone = Math.hypot(at.x - x0, at.y - y0);
      still = to && gone < 0.12 ? still + dt : 0;
      if (arrived || still > 350) { still = 0; d.done(); }
      return gone;
    }

    d.stage.style.touchAction = 'none';
    d.stage.addEventListener('pointerdown', e => {
      if (e.button || !d.free()) return;
      const p = d.place(e.clientX, e.clientY);
      held = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, at: clock(), on: false, wait: d.thing(p) };
    });
    root.addEventListener('pointermove', e => {
      if (!held || held.id !== e.pointerId) return;
      held.x = e.clientX; held.y = e.clientY;
      if (Math.hypot(held.x - held.x0, held.y - held.y0) > DRAG) { held.on = true; held.drag = true; }
    });
    const up = e => { if (!held || held.id !== e.pointerId) return; if (held.drag) wasDrag = clock(); held = null; };
    root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
    root.addEventListener('keydown', e => {
      const key = KEY[e.key] || KEY[String(e.key).toLowerCase()];
      if (!key || e.ctrlKey || e.metaKey || e.altKey || !d.free() || (e.target && e.target.closest && e.target.closest('input,textarea,select'))) return;
      e.preventDefault(); if (!down.size) d.begin(); down.add(key);
    });
    root.addEventListener('keyup', e => { const key = KEY[e.key] || KEY[String(e.key).toLowerCase()]; if (key) down.delete(key); });
    root.addEventListener('blur', () => { down.clear(); held = null; });

    return {
      step,
      steer(now) {
        if (!held || !d.free()) return null;
        if (!held.on && !held.wait && now - held.at > HOLD_MS) held.on = true;
        return held.on ? d.place(held.x, held.y) : null;
      },
      keys: () => down.size > 0,
      dragged: () => clock() - wasDrag < 400,
      lean: () => Math.max(-1, Math.min(1, vx / d.top())) * 0.13,
      left: () => left,
      stop() { vx = vy = 0; still = 0; },
      speed: () => Math.hypot(vx, vy),
    };
  }
  root.MuenbaWalk = Object.freeze({ create });
})(typeof window !== 'undefined' ? window : globalThis);
