/*
 * Grimmerglen world data.
 *
 * Grimmerglen is where daydreams and daymares pile up — nobody knows why,
 * they just end up here. Marietta (a chipmunk of a species also called "the
 * Marietta") narrates the place: equal parts adorable and a little spooky,
 * matching how fast and strangely daydreams/daymares arrive and how quickly
 * they slip away again once you try to hold onto them.
 *
 * The room graph follows the same shared-world-space convention Karasuki /
 * Utsuroba / Muenba all use (1536x1024), starting with the original 3x3
 * garden and extending it with six themed side rooms.
 *
 * Exit coordinates are calibrated per the current DEV walkthrough for the
 * rooms that were measured; unmeasured exits retain the generous corridor
 * defaults until someone walks them with the DEV overlay.
 */
(() => {
  'use strict';

  const WORLD_W = 1536;
  const WORLD_H = 1024;

  // Placeholder cross-corridor exit points — identical across rooms for now,
  // matching Muenba's Pass-1-era approach of one measured set of coordinates
  // reused everywhere until each room gets individually walked and tuned.
  const EXIT_XY = {
    up:    { x: 767, y: 284 },
    down:  { x: 764, y: 748 },
    left:  { x: 438, y: 496 },
    right: { x: 1152, y: 483 }
  };

  function exit(dir, to, spawn, coords) {
    const point = coords || EXIT_XY[dir];
    return { dir, x: point.x, y: point.y, to, spawn };
  }

  // 5x3 grid. room_01 is bottom-left and hosts Marietta / the entry from
  // Karasuki. Layout (rows bottom-to-top):
  //   13  14  15
  //   10  11  12
  //   07  08  09
  //   04  05  06
  //   01  02  03
  const NPP = {
    room_01: [
      exit('right', 'room_02', 'fromLeft', { x: 1205, y: 512 }),
      exit('up',    'room_04', 'fromDown', { x: 792, y: 312 })
    ],
    room_02: [
      exit('left',  'room_01', 'fromRight', { x: 502, y: 521 }),
      exit('right', 'room_03', 'fromLeft', { x: 1092, y: 524 }),
      exit('up',    'room_05', 'fromDown', { x: 775, y: 312 })
    ],
    room_03: [
      exit('left',  'room_02', 'fromRight', { x: 459, y: 589 }),
      exit('up',    'room_06', 'fromDown', { x: 791, y: 422 })
    ],
    room_04: [
      exit('down',  'room_01', 'fromUp'),
      exit('right', 'room_05', 'fromLeft', { x: 1142, y: 611 }),
      exit('up',    'room_07', 'fromDown')
    ],
    room_05: [
      exit('down',  'room_02', 'fromUp'),
      exit('left',  'room_04', 'fromRight'),
      exit('right', 'room_06', 'fromLeft'),
      exit('up',    'room_08', 'fromDown')
    ],
    room_06: [
      exit('down', 'room_03', 'fromUp'),
      exit('left', 'room_05', 'fromRight', { x: 485, y: 468 }),
      exit('up',   'room_09', 'fromDown', { x: 773, y: 272 })
    ],
    room_07: [
      exit('down',  'room_04', 'fromUp'),
      exit('right', 'room_08', 'fromLeft'),
      exit('up',    'room_10', 'fromDown', { x: 736, y: 286 })
    ],
    room_08: [
      exit('down',  'room_05', 'fromUp'),
      exit('left',  'room_07', 'fromRight', { x: 535, y: 428 }),
      exit('right', 'room_09', 'fromLeft', { x: 1107, y: 456 }),
      exit('up',    'room_11', 'fromDown')
    ],
    room_09: [
      exit('down', 'room_06', 'fromUp'),
      exit('left', 'room_08', 'fromRight', { x: 518, y: 421 }),
      exit('up',   'room_12', 'fromDown', { x: 751, y: 292 })
    ],
    room_10: [
      exit('down',  'room_07', 'fromUp'),
      exit('right', 'room_11', 'fromLeft', { x: 1155, y: 524 }),
      exit('up',    'room_13', 'fromDown', { x: 782, y: 287 })
    ],
    room_11: [
      exit('left',  'room_10', 'fromRight', { x: 491, y: 540 }),
      exit('right', 'room_12', 'fromLeft', { x: 1146, y: 547 }),
      exit('down',  'room_08', 'fromUp'),
      exit('up',    'room_14', 'fromDown', { x: 747, y: 344 })
    ],
    room_12: [
      exit('left',  'room_11', 'fromRight'),
      exit('down',  'room_09', 'fromUp'),
      exit('up',    'room_15', 'fromDown')
    ],
    room_13: [
      exit('down',  'room_10', 'fromUp'),
      exit('right', 'room_14', 'fromLeft', { x: 1186, y: 507 })
    ],
    room_14: [
      exit('left',  'room_13', 'fromRight', { x: 431, y: 436 }),
      exit('right', 'room_15', 'fromLeft', { x: 1136, y: 437 }),
      exit('down',  'room_11', 'fromUp')
    ],
    room_15: [
      exit('left', 'room_14', 'fromRight'),
      exit('down', 'room_12', 'fromUp')
    ]
  };

  const SPAWNS = {
    default:      { x: 768, y: 512 },
    fromKarasuki: { x: 768, y: 820 },
    fromLeft:     { x: 205, y: 560 },
    fromRight:    { x: 1330, y: 560 },
    fromUp:       { x: 768, y: 220 },
    fromDown:     { x: 768, y: 820 }
  };

  // Same "generous cross, not pixel-perfect" walkable shape every other
  // world started with — widened around the placeholder exit points above
  // so nothing reads as an invisible wall before real per-room tuning.
  function makeWalkable() {
    return [
      { x: 340, y: 110, w: 860,  h: 900 },
      { x: 60,  y: 360, w: 1416, h: 380 }
    ];
  }

  // One fun pastel accent per room — used to tint that room's ambient glow
  // and its exit arrows, so the 15 rooms read as distinct cheerful places
  // rather than one room repeated. Bright and saturated on purpose (the
  // opposite instinct from Muenba's desaturated "eerie" palette) — this is
  // the daydream side of Grimmerglen's daydream/daymare identity.
  const ROOM_COLOR = {
    room_01: { name: 'Bubblegum Pink',   glow: '#ff9fc2' },
    room_02: { name: 'Buttercup Yellow', glow: '#ffe066' },
    room_03: { name: 'Sky Mint',         glow: '#7fe8e0' },
    room_04: { name: 'Lavender Dream',   glow: '#b8a4ff' },
    room_05: { name: 'Peach Fizz',       glow: '#ffb98a' },
    room_06: { name: 'Seafoam',          glow: '#8fe6c4' },
    room_07: { name: 'Cotton Candy Blue',glow: '#8fd0ff' },
    room_08: { name: 'Lilac Pop',        glow: '#e2a6f0' },
    room_09: { name: 'Apricot Glow',       glow: '#ffcf9e' },
    room_10: { name: 'Clockwork Lavender', glow: '#c8b8ff' },
    room_11: { name: 'Gazebo Rose',        glow: '#ffb9d7' },
    room_12: { name: 'Bandstand Blue',     glow: '#9fdcff' },
    room_13: { name: 'Postbox Peach',      glow: '#ffc39f' },
    room_14: { name: 'Flower Meadow',       glow: '#b8efc9' },
    room_15: { name: 'Candy Cloud',         glow: '#f5a9e8' }
  };

  const rooms = {};
  for (let i = 1; i <= 15; i++) {
    const roomId = `room_${String(i).padStart(2, '0')}`;
    rooms[roomId] = {
      bg: `assets/img/grimmerglen/${roomId}.webp`,
      spawns: { ...SPAWNS },
      exits: NPP[roomId] || [],
      walkable: makeWalkable(),
      color: ROOM_COLOR[roomId]
    };
  }

  window.GRIMMERGLEN_DATA = {
    world: { width: WORLD_W, height: WORLD_H },
    worldWidth: WORLD_W,
    worldHeight: WORLD_H,
    startRoom: 'room_01',
    roomClass: 'grimmerglen-room grimmerglen-pastel-pop',
    spriteClass: 'grimmerglen-sprite',
    rooms,
    booha: {
      // Version 1: the high-contrast purple/blue, cat-eared form.
      sprite: 'assets/img/grimmerglen/booha_grimmerglen_version_1.webp'
    },
    marietta: {
      // room_01 is Marietta's room — the entry point from Karasuki and
      // where her "Talk to Marietta / Leave Grimmerglen" popup lives
      // (foundation pass 3), the same way Muenba's Nuppi anchors room_01
      // there.
      roomId: 'room_01',
      x: 434,
      y: 504,
      hitR: 76,
      // Booha currently renders at a 52px diameter; keep Marietta only a
      // little larger, fixed in place, with a soft glow instead of a bob.
      drawR: 36,
      // First: her everyday face. Fifth: she has lost a word (waiting for help).
      poses: ['idle', 'laugh', 'dance_a', 'dance_b', 'lost'].map(pose => `assets/img/grimmerglen/marietta/marietta_${pose}.webp`)
    },
    dance: {
      booha: Array.from({ length: 3 }, (_, index) => `assets/img/grimmerglen/dance/booha_grimmerglen_dance_version_1_${String(index + 1).padStart(2, '0')}.webp`)
    },
    collectibles: {
      banner: 'assets/img/grimmerglen/collectibles/banner.webp',
      ticket: 'assets/img/grimmerglen/collectibles/ticket.webp',
      pillow: 'assets/img/grimmerglen/collectibles/pillow.webp',
      backpack: 'assets/img/grimmerglen/collectibles/backpack.webp',
      book: 'assets/img/grimmerglen/collectibles/book.webp',
      teddyBear: 'assets/img/grimmerglen/collectibles/teddy_bear.webp',
      toGoCoffeeCup: 'assets/img/grimmerglen/collectibles/to_go_coffee_cup.webp',
      ball: 'assets/img/grimmerglen/collectibles/ball.webp'
    },
    // What Marietta says about each: js/grimmerglen-stories.js.
    // Pass 7: the 8 object types' canonical key list, matching the
    // `collectibles` art-path keys above exactly (same 8 strings) so
    // anything that walks one can index the other directly.
    objectTypes: ['banner', 'ticket', 'pillow', 'backpack', 'book', 'teddyBear', 'toGoCoffeeCup', 'ball']
  };
})();
