/* ============================================================
   Talk Time House rooms
   js/talk-house-rooms.js

   Data only. Every room is one picture, 1536 x 1024, painted with its
   lights on (assets/img/talk-time/). js/talk-house-lights.js turns it dark
   and brings it back lamp by lamp, so all positions here are pixels in the
   picture.

   lamps   in the order they click on: x, y, r (how far the light reaches),
           tint (optional: a weird colour; the light is multiplied by it)
   litOnArrival  how many lamps are already on
   exits   where Booha flies to leave: to = a room id
   topics  Talk Time topics that take turns here, one a week (a talking
           task needs a gramophone in props)
   last    the last room of the week: its door shows once every other room is
           lit. Here they build their own news instead of listening for one
   props   sprites standing in the room: x, y = the middle of the feet, h = height
   To add a room: add it here and give another room an exit to it.
   ============================================================ */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BoohaTalkHouseRooms = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const W = 1536, H = 1024;
  const DIR = 'assets/img/talk-time/';
  const GRAMOPHONE = DIR + 'gramophone.webp';

  const ROOMS = {
    hallway: {
      name: 'Hallway', jp: 'ろうか', src: DIR + 'hallway.webp',
      topics: ['went', 'got', 'plans'],
      start: { x: 968, y: 640 },
      litOnArrival: 1,
      lamps: [
        { x: 73, y: 495, r: 430 },
        { x: 794, y: 389, r: 300 },
        { x: 1149, y: 389, r: 300, tint: '#8fffc0' },
        { x: 106, y: 213, r: 330 },
        { x: 418, y: 145, r: 300, tint: '#c79bff' },
        { x: 623, y: 77, r: 260 },
        { x: 1365, y: 469, r: 380 },
        { x: 1480, y: 280, r: 320 },
        { x: 986, y: 145, r: 620 },
      ],
      exits: [
        { to: 'living-room', x: 230, y: 930, dir: 'left' },
        { to: 'attic', x: 470, y: 330, dir: 'up' },
        { to: 'study', x: 1300, y: 620, dir: 'right' },
        { to: 'kitchen', x: 1330, y: 905, dir: 'right' },
      ],
      props: [{ id: 'gramophone', src: GRAMOPHONE, x: 640, y: 850, h: 280 }],
    },
    kitchen: {
      name: 'Kitchen', jp: 'キッチン', src: DIR + 'kitchen.webp',
      topics: ['ate', 'helped', 'nothing'],
      start: { x: 900, y: 660 },
      litOnArrival: 0,
      lamps: [
        { x: 157, y: 540, r: 260 },
        { x: 128, y: 400, r: 420 },
        { x: 372, y: 225, r: 330, tint: '#8fffc0' },
        { x: 546, y: 320, r: 280 },
        { x: 1510, y: 415, r: 330, tint: '#ff9fd0' },
        { x: 1170, y: 300, r: 520 },
        { x: 823, y: 310, r: 280, tint: '#9fc4ff' },
        { x: 727, y: 130, r: 600 },
      ],
      exits: [{ to: 'hallway', x: 300, y: 940, dir: 'left' }],
      props: [{ id: 'gramophone', src: GRAMOPHONE, x: 640, y: 800, h: 300 }],
    },
    'living-room': {
      name: 'Living room', jp: 'リビング', src: DIR + 'living-room.webp',
      topics: ['watched', 'played', 'funny'],
      start: { x: 900, y: 690 },
      litOnArrival: 0,
      lamps: [
        { x: 78, y: 440, r: 400 },
        { x: 149, y: 890, r: 280, tint: '#8fffc0' },
        { x: 656, y: 385, r: 300 },
        { x: 845, y: 450, r: 330 },
        { x: 990, y: 330, r: 280, tint: '#c79bff' },
        { x: 1200, y: 590, r: 460 },
        { x: 1200, y: 370, r: 380 },
        { x: 1462, y: 710, r: 270 },
        { x: 1465, y: 255, r: 320, tint: '#ff9fd0' },
        { x: 608, y: 140, r: 640 },
      ],
      exits: [{ to: 'hallway', x: 300, y: 940, dir: 'left' }],
      props: [{ id: 'gramophone', src: GRAMOPHONE, x: 650, y: 830, h: 300 }],
    },
    study: {
      name: 'Study', jp: 'しょさい', src: DIR + 'study.webp',
      topics: ['school', 'special', 'tough'],
      start: { x: 900, y: 690 },
      litOnArrival: 0,
      lamps: [
        { x: 127, y: 480, r: 400 },
        { x: 476, y: 440, r: 330 },
        { x: 698, y: 290, r: 300 },
        { x: 972, y: 290, r: 300, tint: '#9fc4ff' },
        { x: 836, y: 590, r: 460 },
        { x: 1255, y: 465, r: 380, tint: '#8fffc0' },
        { x: 1290, y: 300, r: 330, tint: '#ff9fd0' },
        { x: 805, y: 130, r: 660 },
      ],
      exits: [{ to: 'hallway', x: 300, y: 940, dir: 'left' }],
      props: [{ id: 'gramophone', src: GRAMOPHONE, x: 640, y: 830, h: 300 }],
    },
    attic: {
      name: 'Attic', jp: 'やねうら', src: DIR + 'attic.webp',
      start: { x: 860, y: 690 },
      litOnArrival: 0,
      lamps: [
        { x: 1344, y: 470, r: 380 },
        { x: 1192, y: 440, r: 240 },
        { x: 1038, y: 460, r: 330, tint: '#9fc4ff' },
        { x: 952, y: 350, r: 300 },
        { x: 592, y: 350, r: 300, tint: '#c79bff' },
        { x: 306, y: 435, r: 380 },
        { x: 45, y: 270, r: 340, tint: '#8fffc0' },
        { x: 1490, y: 270, r: 340 },
        { x: 777, y: 150, r: 680 },
      ],
      exits: [{ to: 'hallway', x: 300, y: 940, dir: 'left' }],
      last: true,
      props: [{ id: 'gramophone', src: GRAMOPHONE, x: 650, y: 850, h: 290 }],
    },
  };

  const isRoom = id => Object.prototype.hasOwnProperty.call(ROOMS, id);

  return Object.freeze({ W, H, START: 'hallway', ROOMS, isRoom });
});
