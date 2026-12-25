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

   Arrows sit in the same four places in every room. A room picture needs
   a real opening wherever its room has an arrow:
     left   the left wall, around x 210, y 700
     right  the right wall, around x 1326, y 700
     up     the middle of the back wall, around x 768, y 560
     down   toward the viewer: a step or doorway at the bottom edge

   To use a finished picture: put it in assets/img/akiya/ and name it in
   the room's `art`. While `art` is null the stand-in drawing is used
   (js/akiya-standins.js). If a picture will not load, so is the stand-in.

   `lights` are the lamps in the picture: x, y, radius, how strong (0-1)
   and how they misbehave (steady, bulb, tube, flame, moon).
   ============================================================ */
(function (root) {
  'use strict';

  const W = 1536;
  const H = 1024;
  const START = 'genkan';
  const LEAVE_HREF = 'utsuroba.html?room=room_05';
  const OPPOSITE = { left: 'right', right: 'left', up: 'down', down: 'up' };
  const ARROW = {
    left: { x: 210, y: 700 },
    right: { x: 1326, y: 700 },
    up: { x: 768, y: 560 },
    down: { x: 768, y: 930 },
  };
  // Where Booha appears after coming in on that side: clear of the arrow.
  const ARRIVE = {
    left: { x: 370, y: 740 },
    right: { x: 1166, y: 740 },
    up: { x: 768, y: 765 },
    down: { x: 768, y: 725 },
  };
  // Where Booha can float.
  const AREA = { x0: 95, x1: W - 95, y0: 330, y1: 950 };

  const go = (dir, to) => ({ dir, to, x: ARROW[dir].x, y: ARROW[dir].y });
  const light = (x, y, r, power, kind) => ({ x, y, r, power, kind });

  const ROOMS = {
    genkan: {
      name: 'GENKAN', jp: 'げんかん', art: null, tone: 'wind',
      exits: [go('up', 'roka'), go('left', 'chanoma'),
        { dir: 'down', leave: true, x: ARROW.down.x, y: ARROW.down.y }],
      lights: [light(768, 130, 300, 0.42, 'bulb')],
    },
    roka: {
      name: 'ROKA', jp: 'ろうか', art: null, tone: 'boards',
      exits: [go('up', 'kodomo'), go('left', 'daidokoro'), go('right', 'ofuro'), go('down', 'genkan')],
      lights: [light(480, 380, 210, 0.3, 'moon')],
    },
    chanoma: {
      name: 'CHANOMA', jp: 'ちゃのま', art: null, tone: 'clock',
      exits: [go('up', 'daidokoro'), go('right', 'genkan')],
      lights: [light(455, 560, 250, 0.55, 'flame')],
    },
    daidokoro: {
      name: 'DAIDOKORO', jp: 'だいどころ', art: null, tone: 'drip',
      exits: [go('right', 'roka'), go('down', 'chanoma')],
      lights: [light(768, 110, 330, 0.4, 'tube')],
    },
    ofuro: {
      name: 'OFURO', jp: 'おふろ', art: null, tone: 'drip',
      exits: [go('left', 'roka'), go('up', 'nando')],
      lights: [light(1080, 200, 230, 0.36, 'bulb')],
    },
    kodomo: {
      name: 'KODOMO-BEYA', jp: 'こどもべや', art: null, tone: 'notes',
      exits: [go('left', 'oshiire'), go('right', 'nando'), go('down', 'roka')],
      lights: [light(1090, 575, 200, 0.5, 'steady')],
    },
    nando: {
      name: 'NANDO', jp: 'なんど', art: null, tone: 'boards',
      exits: [go('left', 'kodomo'), go('down', 'ofuro')],
      lights: [light(840, 190, 230, 0.4, 'bulb')],
    },
    oshiire: {
      name: 'OSHIIRE', jp: 'おしいれ', art: null, tone: 'breath',
      exits: [go('right', 'kodomo')],
      lights: [light(520, 700, 170, 0.5, 'flame')],
    },
  };

  const api = {
    W, H, START, LEAVE_HREF, OPPOSITE, ARROW, ARRIVE, AREA, ROOMS,
    isRoom: id => Object.prototype.hasOwnProperty.call(ROOMS, id),
    artSrc: id => (ROOMS[id].art ? `assets/img/akiya/${ROOMS[id].art}` : null),
  };
  root.BoohaAkiyaRooms = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
