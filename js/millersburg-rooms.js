/* ============================================================
   Millersburg rooms
   js/millersburg-rooms.js

   The 15 rooms (assets/img/millersburg/room_XX.webp, 1536 x 1024, the
   shared world space Karasuki, Utsuroba, Muenba and Grimmerglen use).
   Each room has two or three exits, every one with a way back. Laid out
   as one map (checked Dec 2026):

                 14  .  15        corn (the corn is a ring: right from 14
                 12 11  13         lands in 15, there is no room above 11)
                 09 10            farm
                 07 08
         04 05 06                 town
         01 02 03

   01 is the entry (the welcome sign). 06 leads up out of town to the farm,
   10 leads up into the corn. 15 is the farthest room (nine moves).

   The week's scarecrows (Pass D): six a week, placed the same way on
   every device from the week's key. Easier kinds are near the entry,
   harder ones farther out:
     town   2 rooms (never the entry)  corn scarecrows (listen and choose)
     farm   2 rooms                    farm scarecrows (missing word)
     corn   2 rooms                    a town scarecrow (word order) and,
                                       in the farther room, the groundskeeper
   A room without one (or whose one is beaten) is quiet.
   The field boss (Pass F): once all six are beaten it waits in the entry
   room, by the welcome sign. It is one of the four kinds, a different one
   from week to week, drawn bigger with a red glow.

   Exit points use one shared set of coordinates for now (like Grimmerglen
   before its DEV walkthrough); the page keeps every arrow on screen, even
   when a phone crops the sides of the room.
   ============================================================ */
(function (root) {
  'use strict';

  const WORLD_W = 1536;
  const WORLD_H = 1024;
  const START = 'room_01';
  const EXIT_XY = {
    up: { x: 768, y: 430 },
    left: { x: 170, y: 610 },
    right: { x: 1366, y: 610 },
    down: { x: 768, y: 960 }
  };
  // Where a scarecrow may walk: the open road in the lower middle.
  const WALK = { x0: 360, x1: 1176, y0: 600, y1: 900 };
  const KEEPER_CHANCE = 1 / 6;

  function exit(dir, to) {
    return { dir, to, x: EXIT_XY[dir].x, y: EXIT_XY[dir].y };
  }

  const ROOMS = {
    room_01: { area: 'town', exits: [exit('right', 'room_02'), exit('up', 'room_04')] },
    room_02: { area: 'town', exits: [exit('left', 'room_01'), exit('right', 'room_03'), exit('up', 'room_05')] },
    room_03: { area: 'town', exits: [exit('left', 'room_02'), exit('up', 'room_06')] },
    room_04: { area: 'town', exits: [exit('down', 'room_01'), exit('right', 'room_05')] },
    room_05: { area: 'town', exits: [exit('down', 'room_02'), exit('left', 'room_04'), exit('right', 'room_06')] },
    room_06: { area: 'town', exits: [exit('down', 'room_03'), exit('left', 'room_05'), exit('up', 'room_07')] },
    room_07: { area: 'farm', exits: [exit('down', 'room_06'), exit('right', 'room_08'), exit('up', 'room_09')] },
    room_08: { area: 'farm', exits: [exit('left', 'room_07'), exit('up', 'room_10')] },
    room_09: { area: 'farm', exits: [exit('down', 'room_07'), exit('right', 'room_10')] },
    room_10: { area: 'farm', exits: [exit('down', 'room_08'), exit('left', 'room_09'), exit('up', 'room_11')] },
    room_11: { area: 'corn', exits: [exit('down', 'room_10'), exit('left', 'room_12'), exit('right', 'room_13')] },
    room_12: { area: 'corn', exits: [exit('right', 'room_11'), exit('up', 'room_14')] },
    room_13: { area: 'corn', exits: [exit('left', 'room_11'), exit('up', 'room_15')] },
    room_14: { area: 'corn', exits: [exit('down', 'room_12'), exit('right', 'room_15')] },
    room_15: { area: 'corn', exits: [exit('down', 'room_13'), exit('left', 'room_14')] }
  };

  // Room art follows the season (js/core/seasonal-backgrounds.js, asked once
  // when Millersburg opens). A seasonal room that fails to load is marked
  // with roomArtFailed() and every later use of that room gets the default.
  const defaultRoom = id => `assets/img/millersburg/${id}.webp`;
  const SEASONAL = root && root.BoohaSeasonalBackgrounds;
  let seasonalLook = null;
  try {
    if (SEASONAL && typeof SEASONAL.activeLook === 'function') seasonalLook = SEASONAL.activeLook({ world: 'millersburg' });
  } catch (_) { seasonalLook = null; }
  const failedRooms = new Set();
  function roomArt(id) {
    if (!seasonalLook || failedRooms.has(id)) return defaultRoom(id);
    return SEASONAL.src('millersburg', id, defaultRoom(id), seasonalLook);
  }
  function roomArtFailed(id) {
    if (roomArt(id) === defaultRoom(id)) return false;
    failedRooms.add(id);
    return true;
  }

  // Fight arenas follow the rooms' season (millersburg-encounters follows the
  // millersburg column of the calendar). A seasonal arena that fails is
  // marked with arenaArtFailed() and every later use gets the default.
  const defaultArena = area => `assets/img/millersburg-encounters/arena-${area}.webp`;
  let arenaLook = null;
  try {
    if (SEASONAL && typeof SEASONAL.activeLook === 'function') arenaLook = SEASONAL.activeLook({ world: 'millersburg-encounters' });
  } catch (_) { arenaLook = null; }
  const failedArenas = new Set();
  function arenaArt(area) {
    if (!arenaLook || failedArenas.has(area)) return defaultArena(area);
    return SEASONAL.src('millersburg-encounters', `arena-${area}`, defaultArena(area), arenaLook);
  }
  function arenaArtFailed(area) {
    if (arenaArt(area) === defaultArena(area)) return false;
    failedArenas.add(area);
    return true;
  }

  const ART = {
    room: roomArt,
    defaultRoom,
    arena: arenaArt,
    defaultArena,
    wanderer: kind => `assets/img/millersburg-encounters/wanderer-${kind}.webp`,
    portrait: kind => `assets/img/millersburg-encounters/portrait-${kind}.webp`,
    horde: kind => `assets/img/millersburg-encounters/horde-${kind}.webp`,
    boss: kind => `assets/img/millersburg-encounters/boss-${kind}.webp`,
    october: 'assets/img/millersburg-encounters/october-welcome.webp'
  };

  function isRoom(id) {
    return Object.prototype.hasOwnProperty.call(ROOMS, id);
  }
  function areaOf(id) {
    return isRoom(id) ? ROOMS[id].area : 'town';
  }
  function exitsOf(id) {
    return isRoom(id) ? ROOMS[id].exits.slice() : [];
  }
  // Which scarecrow walks this room: the area's own, or now and then the
  // groundskeeper, who can turn up anywhere.
  function wandererFor(id, rng) {
    const r = typeof rng === 'function' ? rng() : Math.random();
    return r < KEEPER_CHANCE ? 'groundskeeper' : areaOf(id);
  }
  function neighbours(id) {
    return exitsOf(id).map(e => e.to);
  }

  /* ── The week's scarecrows (Pass D) ────────────────────────────────── */
  const WEEKLY_COUNT = 6;
  // Moves from the entry to every room.
  const DISTANCE = (() => {
    const d = { [START]: 0 };
    const queue = [START];
    while (queue.length) {
      const id = queue.shift();
      neighbours(id).forEach(n => { if (d[n] === undefined) { d[n] = d[id] + 1; queue.push(n); } });
    }
    return d;
  })();
  function seededFrom(key) {
    let h = 2166136261;
    const str = String(key || '');
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    let s = h >>> 0;
    return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  }
  function pickRooms(area, count, rng) {
    const list = Object.keys(ROOMS).filter(id => ROOMS[id].area === area && id !== START);
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list.slice(0, count).sort((a, b) => DISTANCE[a] - DISTANCE[b] || (a < b ? -1 : 1));
  }
  // [{ room, kind }] for the week, nearest first. Same key, same layout.
  function weeklyLayout(weekKey) {
    const rng = seededFrom(weekKey);
    const town = pickRooms('town', 2, rng);
    const farm = pickRooms('farm', 2, rng);
    const corn = pickRooms('corn', 2, rng);
    return [
      ...town.map(room => ({ room, kind: 'corn' })),
      ...farm.map(room => ({ room, kind: 'farm' })),
      { room: corn[0], kind: 'town' },
      { room: corn[1], kind: 'groundskeeper' }
    ];
  }
  const FIELD_BOSS_ROOM = START;
  function fieldBossKind(weekKey) {
    const kinds = ['corn', 'farm', 'town', 'groundskeeper'];
    const rng = seededFrom(`${weekKey}|field`);
    return kinds[Math.floor(rng() * kinds.length)];
  }
  // The scarecrow in this room this week, or null (none, or already beaten).
  function scarecrowIn(layout, roomId, cleared) {
    const spot = (layout || []).find(s => s.room === roomId);
    if (!spot) return null;
    return cleared && cleared.includes(roomId) ? null : spot.kind;
  }

  const api = {
    WORLD_W, WORLD_H, START, EXIT_XY, WALK, KEEPER_CHANCE, ROOMS, ART, WEEKLY_COUNT, DISTANCE,
    isRoom, areaOf, exitsOf, wandererFor, neighbours, roomArtFailed, arenaArtFailed,
    weeklyLayout, scarecrowIn, FIELD_BOSS_ROOM, fieldBossKind,
    seasonalLook: () => seasonalLook
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BoohaMillersburgRooms = api;
})(typeof window !== 'undefined' ? window : null);
