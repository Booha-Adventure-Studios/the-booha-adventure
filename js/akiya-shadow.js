/* ============================================================
   Akiya: the shadow (rules only, no drawing)
   js/akiya-shadow.js

   Nothing hunts until the first key. Then, sooner with every key:

     away      somewhere else in the house
     watching  standing in a doorway or corner; now and then it is simply gone
     hunting   comes for Booha in lurches, slower than he flies
     following Booha left; it comes through the same door a little later

   It is lost by leaving it far enough behind: every room Booha crosses puts
   it later at the next door, and past LOSE_MS it gives up. Around one of the
   house's loops is enough. Mashing (many taps in a row) makes it faster than
   Booha until he calms down. With tonight's light in hand it never gives up.
   A flashlight charge (Nuppi's, in Karasuki) makes it vanish for a while.

   Distances are room pixels, times are ms of walking: it waits while a
   close-up or a question is on the screen, and while a room changes.
   ============================================================ */
(function (root) {
  'use strict';

  const RULES = {
    flashMs: [16000, 24000], flashLightMs: 7500,               // how long a flash buys
    first: [[26000, 40000], [18000, 30000], [13000, 23000]],   // wait before it shows, by keys found
    afterLight: 1100, aheadChance: 0.65,
    watchMs: [1900, 3100],
    goneChance: [0.45, 0.25, 0.12],                            // it only watched
    speed: [180, 205, 230], lightSpeed: 285, mashSpeed: 1.0,
    lurchMs: 760,
    huntMs: [17000, 22000, 27000],
    enterMin: 1100, enterPause: 650, loseMs: 9000,                              // later than this at a door: lost
    catchR: 66, keepAway: 400,                                 // never appears closer than this
    tapWindow: 1700, tapsFree: 4, mashPerTap: 0.22, mashMax: 1.25, mashCalm: 0.16,
    area: { x0: 110, x1: 1426, y0: 655, y1: 955 },
  };
  const tallAt = y => 250 + (y - RULES.area.y0) / (RULES.area.y1 - RULES.area.y0) * 150;

  function create(rng = Math.random) {
    const between = ([a, b]) => a + rng() * (b - a);
    const s = { mode: 'away', room: null, x: 0, y: 0, t: 0, wait: Infinity, watch: 0, hunt: 0, late: 0, door: null, keys: 0, light: false, mash: 0, stepped: 0, shown: 0, pause: 0, dazed: 0 };
    let taps = [];
    const level = () => Math.max(0, Math.min(2, s.keys - 1));

    function rest() { s.mode = 'away'; s.room = null; s.wait = s.light ? RULES.afterLight * 1.6 : between(RULES.first[level()]); s.t = 0; }
    function setKeys(n) {
      if (n <= s.keys) return;
      s.keys = n;
      if (s.mode === 'away') s.wait = Math.min(s.wait === Infinity ? between(RULES.first[level()]) : s.wait, between(RULES.first[level()]));
    }
    function takeLight() { s.light = true; if (s.mode === 'away') s.wait = RULES.afterLight; }

    // A flash. False when there is nothing to flash at.
    const awake = () => ['watching', 'hunting', 'following'].includes(s.mode);
    function flash() {
      if (!awake()) return false;
      rest(); s.mash = 0;
      s.wait = s.light ? RULES.flashLightMs : Math.max(s.wait, between(RULES.flashMs));
      s.dazed = s.wait;
      return true;
    }

    // A tap on the house. Returns true when it was one too many.
    function tap(now) {
      taps = taps.filter(at => now - at < RULES.tapWindow); taps.push(now);
      if (taps.length <= RULES.tapsFree) return false;
      s.mash = Math.min(RULES.mashMax, s.mash + RULES.mashPerTap);
      if (s.mode === 'away' && s.wait !== Infinity) s.wait -= 2500;
      return true;
    }

    // Where it can stand: the doorways and the back corners, away from Booha.
    function place(room, booha) {
      const spots = room.exits.filter(e => !e.leave && e.dir !== 'down').map(e => ({ x: e.x, y: e.dir === 'up' ? RULES.area.y0 : 760 }))
        .concat([{ x: 400, y: 690 }, { x: 1130, y: 690 }]);
      const far = spots.filter(p => Math.hypot(p.x - booha.x, p.y - booha.y) >= RULES.keepAway);
      return far.length ? far[Math.floor(rng() * far.length)] : null;
    }

    const speed = () => (s.light ? RULES.lightSpeed : RULES.speed[level()]) * (1 + s.mash * RULES.mashSpeed);

    // One frame. `game`: { roomId, room, booha }. Returns what happened:
    // null, 'appear', 'gone', 'start', 'step', 'enter', 'lost' or 'caught'.
    function tick(dt, game) {
      s.mash = Math.max(0, s.mash - RULES.mashCalm * dt / 1000);
      s.dazed = Math.max(0, s.dazed - dt);
      const { booha, room, roomId } = game;
      if (s.mode === 'away') {
        s.wait -= dt;
        if (s.wait > 0) return null;
        const spot = place(room, booha);
        if (!spot) { s.wait = 900; return null; }
        Object.assign(s, { mode: 'watching', dazed: 0, room: roomId, x: spot.x, y: spot.y, t: 0, shown: 0, watch: s.light ? 300 : between(RULES.watchMs) });
        return 'appear';
      }
      if (s.mode === 'watching') {
        s.t += dt; s.shown = Math.min(1, s.t / 900);
        if (s.t < s.watch) return null;
        if (!s.light && rng() < RULES.goneChance[level()]) { rest(); return 'gone'; }
        s.mode = 'hunting'; s.t = 0; s.hunt = 0; s.stepped = 0; s.pause = 0;
        return 'start';
      }
      if (s.mode === 'following') {
        s.late -= dt; s.hunt += dt;
        if (s.late > 0) return null;
        Object.assign(s, { mode: 'hunting', room: roomId, x: s.door.x, y: s.door.dir === 'up' ? RULES.area.y0 : s.door.dir === 'down' ? 1010 : 760, t: 0, stepped: 0, shown: 0.35, pause: RULES.enterPause });
        return 'enter';
      }
      // Hunting: nothing, then a lurch, then nothing.
      s.shown = Math.min(1, s.shown + dt / 420);
      if (s.pause > 0) { s.pause -= dt; return null; }              // in the doorway, looking
      s.t += dt; s.hunt += dt;
      if (!s.light && s.hunt > RULES.huntMs[level()]) { rest(); return 'lost'; }
      const p = (s.t % RULES.lurchMs) / RULES.lurchMs, push = p < 0.55 ? Math.sin(p / 0.55 * Math.PI) * 2.857 : 0;
      const goalY = floorUnder(booha);
      const dx = booha.x - s.x, dy = goalY - s.y, dist = Math.hypot(dx, dy);
      const move = Math.min(dist, speed() * push * dt / 1000);
      if (dist > 1) { s.x += dx / dist * move; s.y += dy / dist * move; }
      if (touches(booha)) { s.mode = 'caught'; return 'caught'; }
      const count = Math.floor(s.t / RULES.lurchMs);
      if (count !== s.stepped) { s.stepped = count; return 'step'; }
      return null;
    }
    // By the floor, not by the picture: it is tall and often stands in front
    // of him. It reaches up, so the high shelves are not safe.
    const floorUnder = booha => Math.min(RULES.area.y1, Math.max(RULES.area.y0, booha.y + 130));
    function touches(booha) { return Math.hypot(booha.x - s.x, floorUnder(booha) - s.y) < RULES.catchR; }

    // Booha went through a door. `entry` is the doorway he came out of.
    function changeRoom(exit, entry) {
      // On the way out it does not need doors: it may already be waiting ahead.
      if (s.dazed > 0) return;
      if (s.light && (s.mode !== 'hunting' || rng() < RULES.aheadChance)) { s.mode = 'away'; s.room = null; s.wait = between([60, 380]); return; }
      if (s.mode === 'watching') { rest(); return; }
      if (s.mode === 'hunting') {
        s.late = Math.max(RULES.enterMin, Math.hypot(exit.x - s.x, exit.y - s.y) / speed() * 1000);
      } else if (s.mode === 'following') {
        s.late += 700 / speed() * 1000;                          // one more room to cross
      } else return;
      s.mode = 'following'; s.room = null; s.door = entry;
      if (s.late > RULES.loseMs) {
        if (s.light) { s.mode = 'away'; s.wait = RULES.afterLight; } else rest();
      }
    }
    const near = booha => (s.mode === 'hunting' ? Math.max(0, 1 - Math.hypot(booha.x - s.x, booha.y - (s.y - 120)) / 620) : 0);

    return { state: s, setKeys, takeLight, flash, awake, tap, tick, changeRoom, near, tallAt };
  }

  const api = { RULES, create, tallAt };
  root.BoohaAkiyaShadow = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
