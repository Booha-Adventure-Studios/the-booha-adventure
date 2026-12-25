/* ============================================================
   Akiya: tonight's puzzle (rules only, no drawing)
   js/akiya-puzzles.js

   The rooms know nothing about puzzles. Each night deals one chain of
   pieces over their empty spots:

     join 1 -> key -> box 1 -> piece -> join 2 -> key -> box 2 -> piece
            -> join 3 -> key -> box 3 -> tonight's light

   The joins are three of these, shuffled:
     clock   the hour hand and the minute hand
     music   the handle of the music box
     doll    its head
     photo   two torn halves; together they show the room where a key lies

   It can always be finished: everything join 1 needs is lying about, and
   each later join needs one piece that only the box before it holds. The
   other halves lie about from the start. A key opens the lock with its own
   shape, so nobody has to read anything.
   ============================================================ */
(function (root) {
  'use strict';

  const SHAPES = ['round', 'square', 'flower'];
  const JOINS = {
    clock: { station: true, pieces: ['clock-hour-hand', 'clock-minute-hand'] },
    music: { station: true, pieces: ['musicbox-handle'] },
    doll: { station: true, pieces: ['doll-head'] },
    photo: { station: false, pieces: ['photo-left', 'photo-right'] },
  };
  // Which spots each kind of thing can stand on.
  const FITS = {
    piece: ['shelf', 'table', 'floor', 'corner'],
    box: ['table', 'floor'],
    music: ['table', 'floor'],
    doll: ['floor', 'corner', 'table'],
    clock: ['wall'],
  };
  const ROOM_LOAD = 2;                                  // things in one room, at most
  const PRIZE = 'light';

  function shuffle(list, rng) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  function deal(rooms, start, rng = Math.random) {
    const things = [], load = {}, taken = new Set();
    const ids = Object.keys(rooms);
    function put(thing, only) {
      const kinds = FITS[thing.type] || FITS.piece;
      const open = [];
      (only || ids).forEach(room => {
        if ((load[room] || 0) >= ROOM_LOAD) return;
        rooms[room].spots.forEach((spot, i) => {
          if (kinds.includes(spot.kind) && !taken.has(`${room}:${i}`)) open.push({ room, i, spot });
        });
      });
      if (!open.length) return only ? put(thing) : null;
      // Pick the room first, so a room with many spots is not favored.
      const room = shuffle([...new Set(open.map(o => o.room))], rng)[0];
      const at = shuffle(open.filter(o => o.room === room), rng)[0];
      taken.add(`${room}:${at.i}`); load[room] = (load[room] || 0) + 1;
      Object.assign(thing, { room, x: at.spot.x, y: at.spot.y, size: at.spot.size, kind: at.spot.kind });
      things.push(thing);
      return thing;
    }

    const joins = shuffle(Object.keys(JOINS), rng).slice(0, 3);
    const keys = shuffle(SHAPES, rng);
    const away = ids.filter(id => id !== start);
    // Wall spots are few and boxes are big: those choose first.
    if (joins.includes('clock')) put({ id: 'clock', type: 'clock', placed: [], done: false, gives: `key-${keys[joins.indexOf('clock')]}` });
    keys.forEach((shape, i) => {
      const next = joins[i + 1];
      const gives = next ? JOINS[next].pieces[JOINS[next].pieces.length - 1] : PRIZE;
      put({ id: `box-${shape}`, type: 'box', shape, placed: [], done: false, gives }, i === 2 ? away : null);
    });
    joins.forEach((join, i) => {
      if (join === 'clock') return;
      if (JOINS[join].station) { put({ id: join, type: join, placed: [], done: false, gives: `key-${keys[i]}` }); return; }
      put({ id: `key-${keys[i]}`, type: 'piece', secret: true });
    });
    const near = rooms[start].exits.filter(e => e.to).map(e => e.to);
    joins.forEach((join, i) => {
      const loose = i === 0 ? JOINS[join].pieces : JOINS[join].pieces.slice(0, -1);
      loose.forEach((id, n) => put({ id, type: 'piece' }, i === 0 && n === 0 ? near : null));
    });
    const secret = things.find(t => t.secret);
    return { joins, keys, things, photoRoom: secret ? secret.room : null };
  }

  // What this thing would accept from what Booha is carrying.
  function accepts(thing, held) {
    if (thing.done || thing.type === 'piece') return [];
    const wants = thing.type === 'box' ? [`key-${thing.shape}`] : JOINS[thing.type].pieces;
    return wants.filter(id => held.includes(id) && !thing.placed.includes(id));
  }
  // Puts the pieces in. Returns true when that finishes it.
  function use(thing, pieces) {
    thing.placed.push(...pieces);
    const needs = thing.type === 'box' ? 1 : JOINS[thing.type].pieces.length;
    thing.done = thing.placed.length >= needs;
    return thing.done;
  }

  const api = { JOINS, SHAPES, FITS, PRIZE, ROOM_LOAD, deal, accepts, use };
  root.BoohaAkiyaPuzzles = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
