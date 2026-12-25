/* ============================================================
   Akiya: the house (data only)
   js/akiya-rooms.js

   Eight rooms, 1536 x 1024 like every other world, joined by two-way
   arrows. Two loops share the hallway, and the closet is a dead end:

        oshiire   - kodomo - nando
                      |        |
        daidokoro - roka   - ofuro
            |         |
        chanoma   - genkan  (front door: out to Utsuroba)

   Pictures: assets/img/akiya/<room>.webp. Each arrow stands in a black
   doorway of its picture (measured from the art, Dec 2026):
     left / right   an opening in that side wall
     up             the opening in the back wall
     down           toward the viewer, over the step at the bottom edge

   `lights` are the lamps in the picture: x, y, radius, how strong (0-1)
   and how they misbehave (steady, bulb, tube, flame, moon; hang swings
   with the room's hanging bulb).

   `spots` are empty places in the picture where a puzzle piece can be
   (js/akiya-puzzles.js deals them): kind, x, y of the surface the piece
   stands on, and its size there (1 is the front of the floor). A wall
   spot is for the clock and gives its middle.
   ============================================================ */
(function (root) {
  'use strict';

  const W = 1536;
  const H = 1024;
  const START = 'genkan';
  const LEAVE_HREF = 'utsuroba.html?room=room_05';
  const OPPOSITE = { left: 'right', right: 'left', up: 'down', down: 'up' };
  const ARROW_Y = { left: 700, right: 700, up: 540, down: 925 };
  // Where Booha appears after coming in on that side: clear of the arrow.
  const ARRIVE = {
    left: { x: 370, y: 740 },
    right: { x: 1166, y: 740 },
    up: { x: 768, y: 765 },
    down: { x: 768, y: 725 },
  };
  // Where Booha can float.
  const AREA = { x0: 95, x1: W - 95, y0: 240, y1: 950 };

  const go = (dir, to, x) => ({ dir, to, x, y: ARROW_Y[dir] });
  const spot = (kind, x, y, size) => ({ kind, x, y, size });
  const light = (x, y, r, power, kind) => ({ x, y, r, power, kind });

  const ROOMS = {
    genkan: {
      name: 'GENKAN', jp: 'げんかん', tone: 'wind',
      exits: [go('up', 'roka', 807), go('left', 'chanoma', 209), { dir: 'down', leave: true, x: 768, y: ARROW_Y.down }],
      lights: [light(779, 126, 340, 0.55, 'bulb')],
      spots: [spot('wall', 1042, 312, 0.72), spot('table', 487, 507, 0.72), spot('shelf', 1330, 232, 0.72),
        spot('floor', 1000, 850, 1), spot('corner', 1190, 745, 0.75)],
    },
    roka: {
      name: 'ROKA', jp: 'ろうか', tone: 'boards',
      exits: [go('up', 'kodomo', 770), go('left', 'daidokoro', 166), go('right', 'ofuro', 1379), go('down', 'genkan', 768)],
      lights: [light(455, 390, 230, 0.55, 'moon'), light(450, 790, 230, 0.3, 'moon')],
      spots: [spot('table', 1100, 607, 0.7), spot('shelf', 445, 528, 0.68), spot('floor', 1010, 860, 1), spot('corner', 520, 735, 0.75)],
    },
    chanoma: {
      name: 'CHANOMA', jp: 'ちゃのま', tone: 'clock',
      exits: [go('up', 'daidokoro', 767), go('right', 'genkan', 1432)],
      lights: [light(487, 638, 300, 0.6, 'flame')],
      spots: [spot('table', 770, 775, 0.92), spot('shelf', 352, 609, 0.68), spot('floor', 1200, 890, 1), spot('corner', 1195, 725, 0.72)],
    },
    daidokoro: {
      name: 'DAIDOKORO', jp: 'だいどころ', tone: 'drip',
      exits: [go('right', 'roka', 1448), go('down', 'chanoma', 768)],
      lights: [light(774, 104, 380, 0.5, 'tube')],
      spots: [spot('wall', 1010, 300, 0.62), spot('table', 470, 533, 0.72), spot('shelf', 445, 375, 0.7),
        spot('floor', 1010, 850, 1), spot('corner', 238, 658, 0.7)],
    },
    ofuro: {
      name: 'OFURO', jp: 'おふろ', tone: 'drip',
      exits: [go('left', 'roka', 209), go('up', 'nando', 798)],
      lights: [light(1061, 252, 290, 0.5, 'bulb')],
      spots: [spot('table', 1300, 610, 0.85), spot('shelf', 487, 543, 0.68), spot('floor', 700, 870, 1), spot('corner', 410, 690, 0.72)],
    },
    kodomo: {
      name: 'KODOMO-BEYA', jp: 'こどもべや', tone: 'notes',
      exits: [go('left', 'oshiire', 207), go('right', 'nando', 1368), go('down', 'roka', 768)],
      lights: [light(1068, 554, 270, 0.55, 'steady')],
      spots: [spot('wall', 470, 420, 0.7), spot('table', 965, 592, 0.55), spot('shelf', 880, 266, 0.7),
        spot('floor', 1010, 860, 1), spot('corner', 820, 725, 0.75)],
    },
    nando: {
      name: 'NANDO', jp: 'なんど', tone: 'boards', art: 'nando-2.webp',
      // The bulb is its own picture and swings on its cord (js/akiya.js).
      hanging: { src: 'nando-bulb.webp', x: 794, y: 19, at: [0.117, 0.018], w: 120, h: 278, rest: 0.297, light: 252 },
      exits: [go('left', 'kodomo', 205), go('down', 'ofuro', 768)],
      lights: [light(794, 270, 330, 0.62, 'hang')],
      spots: [spot('table', 1270, 600, 0.85), spot('shelf', 660, 406, 0.68), spot('floor', 900, 860, 1), spot('corner', 520, 712, 0.75)],
    },
    oshiire: {
      name: 'OSHIIRE', jp: 'おしいれ', tone: 'breath',
      exits: [go('right', 'kodomo', 1444)],
      lights: [light(507, 713, 260, 0.62, 'flame')],
      spots: [spot('wall', 780, 580, 0.7), spot('table', 1050, 578, 0.66), spot('shelf', 960, 412, 0.7),
        spot('floor', 900, 870, 1), spot('corner', 330, 745, 0.75)],
    },
  };

  const api = {
    W, H, START, LEAVE_HREF, OPPOSITE, ARRIVE, AREA, ROOMS,
    isRoom: id => Object.prototype.hasOwnProperty.call(ROOMS, id),
    artSrc: id => `assets/img/akiya/${ROOMS[id].art || `${id}.webp`}`,
  };
  root.BoohaAkiyaRooms = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
