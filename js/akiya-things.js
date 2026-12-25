/* ============================================================
   Akiya: the pieces, their close-ups and the keychain (drawing)
   js/akiya-things.js

   Pictures are square with the object centered; BOX is where the object
   really is inside its square (0-1), so it can stand on a table or hang
   from the ring. Pictures of one object in two states share a square, so
   they swap without moving. Rules: js/akiya-puzzles.js.
   ============================================================ */
(function () {
  'use strict';

  const P = window.BoohaAkiyaPuzzles;
  const D = window.BoohaAkiyaDraw;
  const BOX = {
    'box-closed': [0.103, 0.468, 0.897, 0.845], 'box-open': [0.099, 0.114, 0.902, 0.847],
    'clock-hour-hand': [0.447, 0.326, 0.552, 0.885], 'clock-minute-hand': [0.446, 0.106, 0.553, 0.887],
    'clock-no-hands': [0.271, 0.098, 0.724, 0.899], 'clock-open': [0.271, 0.096, 0.77, 0.9],
    'doll-complete': [0.321, 0.111, 0.678, 0.894], 'doll-no-head': [0.319, 0.285, 0.68, 0.894], 'doll-head': [0.181, 0.141, 0.82, 0.85],
    'key-round': [0.358, 0.099, 0.638, 0.901], 'key-square': [0.363, 0.103, 0.635, 0.9], 'key-flower': [0.316, 0.105, 0.682, 0.897],
    'musicbox-complete': [0.168, 0.104, 0.869, 0.896], 'musicbox-no-handle': [0.165, 0.102, 0.72, 0.897], 'musicbox-handle': [0.12, 0.338, 0.883, 0.662],
    'photo-left': [0.205, 0.111, 0.847, 0.89], 'photo-right': [0.133, 0.11, 0.771, 0.89],
    keyring: [0.123, 0.115, 0.873, 0.891],
  };
  // How wide the whole square is drawn in a room, at spot size 1.
  const WIDE = { box: 205, music: 180, doll: 300, clock: 320, 'doll-head': 96, 'musicbox-handle': 88, 'photo-left': 112, 'photo-right': 112 };
  const PIECE_WIDE = 98;
  const PIVOT = [0.5, 0.833];                 // the hole in a clock hand
  const DIAL = [0.5, 0.331];                  // the post of the clock
  const HAND_SIZE = 0.2;
  const HASP = [0.5, 0.715];                  // the loop on the box
  const LOCK_SIZE = 0.34;
  const NECK = [0.5, 0.292], HEAD_SIZE = 0.335;
  const CRANK = [0.768, 0.561], CRANK_SIZE = 0.21;
  const TEAR = 0.5996;                        // how far right the second half sits

  const pictures = new Map();
  function sheet(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  // Rooms use a small copy: a big picture drawn tiny shimmers.
  function load(name) {
    if (!pictures.has(name)) {
      const entry = { big: null, small: null };
      entry.ready = new Promise(resolve => {
        const img = new Image();
        img.onload = () => {
          entry.big = img;
          const half = sheet(320, 320); half.getContext('2d').drawImage(img, 0, 0, 320, 320);
          entry.small = half; resolve(true);
        };
        img.onerror = () => { console.warn('[Akiya] missing', name); pictures.delete(name); resolve(false); };
        img.src = `assets/img/akiya/${name}.webp`;
      });
      pictures.set(name, entry);
    }
    return pictures.get(name);
  }
  const charmArt = id => `charms/${id}`;
  const boxOf = id => BOX[id] || [0.3, 0.055, 0.7, 0.95];       // every charm hangs by the same ring
  function namesFor(night) {
    const names = new Set(['keyring']);
    if (night.charm) names.add(charmArt(night.charm));
    const add = (...list) => list.forEach(n => names.add(n));
    night.things.forEach(t => {
      if (t.type === 'piece') add(t.id);
      if (t.gives && t.gives !== P.PRIZE) add(t.gives);
      if (t.type === 'box') add('box-closed', 'box-open', `lock-${t.shape}-closed`, `lock-${t.shape}-open`);
      if (t.type === 'clock') add('clock-no-hands', 'clock-open');
      if (t.type === 'music') add('musicbox-no-handle', 'musicbox-complete');
      if (t.type === 'doll') add('doll-no-head', 'doll-complete');
    });
    return [...names];
  }
  function preload(night) { return Promise.all(namesFor(night).map(n => load(n).ready)); }

  // Draws a square picture so that the point (u, v) of it lands on x, y.
  function stamp(c, name, x, y, wide, o = {}) {
    const art = load(name), img = wide > 250 ? art.big : art.small;
    if (!img) return;
    const [u, v] = o.at || [0.5, 0.5];
    c.save();
    if (o.alpha !== undefined) c.globalAlpha *= o.alpha;
    c.translate(x, y);
    if (o.flat) c.scale(1, o.flat);
    if (o.turn) c.rotate(o.turn);
    c.drawImage(img, -u * wide, -v * wide, wide, wide);
    c.restore();
  }

  /* ── Whole objects, big or small ────────────────────────── */
  // cx, cy is the middle of the object's square; w is how wide it is.
  const DRAW = {
    box(c, t, cx, cy, w, show) {
      stamp(c, show.open ? 'box-open' : 'box-closed', cx, cy, w);
      if (show.open || show.lockGone >= 1) return;
      const fall = show.lockGone || 0;
      stamp(c, `lock-${t.shape}-${show.unlocked ? 'open' : 'closed'}`, cx + (HASP[0] - 0.5) * w, cy + (HASP[1] - 0.5 + fall * fall * 0.5) * w, w * LOCK_SIZE,
        { at: [0.5, 0.12], turn: fall * 0.5 + (show.shake || 0), alpha: 1 - fall });
    },
    clock(c, t, cx, cy, w, show) {
      stamp(c, show.open ? 'clock-open' : 'clock-no-hands', cx, cy, w);
      const x = cx + (DIAL[0] - 0.5) * w, y = cy + (DIAL[1] - 0.5) * w;
      if (t.placed.includes('clock-hour-hand')) stamp(c, 'clock-hour-hand', x, y, w * HAND_SIZE, { at: PIVOT, turn: show.hour === undefined ? 0.35 : show.hour });
      if (t.placed.includes('clock-minute-hand')) stamp(c, 'clock-minute-hand', x, y, w * HAND_SIZE, { at: PIVOT, turn: show.minute === undefined ? -0.25 : show.minute });
    },
    music(c, t, cx, cy, w) { stamp(c, t.placed.length ? 'musicbox-complete' : 'musicbox-no-handle', cx, cy, w); },
    doll(c, t, cx, cy, w) { stamp(c, t.placed.length ? 'doll-complete' : 'doll-no-head', cx, cy, w); },
  };
  const BASE = { box: 0.845, music: 0.896, doll: 0.894, clock: 0.5 };

  const middleOf = t => {
    if (t.type === 'clock') return { x: t.x, y: t.y };
    if (t.type === 'piece') return { x: t.x, y: t.y - 14 * t.size };
    return { x: t.x, y: t.y - WIDE[t.type] * t.size * 0.3 };
  };

  function inRoom(c, t) {
    if (t.type === 'piece') {
      // Lying down: turned on its side and seen from low.
      const wide = (WIDE[t.id] || PIECE_WIDE) * t.size, b = BOX[t.id];
      const at = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
      c.fillStyle = 'rgba(0,0,0,.45)';
      c.beginPath(); c.ellipse(t.x, t.y, wide * 0.42, wide * 0.11, 0, 0, Math.PI * 2); c.fill();
      if (t.id === 'doll-head') stamp(c, t.id, t.x, t.y - wide * 0.2, wide, { at, turn: 1.25 });
      else stamp(c, t.id, t.x, t.y - 5 * t.size, wide, { at, flat: 0.5, turn: t.id.startsWith('photo') ? 0.35 : t.id === 'musicbox-handle' ? 0.2 : 1.2 });
      return;
    }
    const w = WIDE[t.type] * t.size;
    if (t.type !== 'clock') {
      c.fillStyle = 'rgba(0,0,0,.5)';
      c.beginPath(); c.ellipse(t.x, t.y - 2, w * (t.type === 'doll' ? 0.16 : 0.42), w * 0.045, 0, 0, Math.PI * 2); c.fill();
    }
    DRAW[t.type](c, t, t.x, t.y - (BASE[t.type] - 0.5) * w, w, { open: t.done });
  }

  /* ── The torn photograph ────────────────────────────────── */
  const prints = new Map();
  // Paper with tonight's room printed on it, old and brown.
  function photo(halves, roomPicture) {
    const key = `${halves.join()} ${roomPicture ? roomPicture.src : ''}`;
    if (prints.has(key)) return prints.get(key);
    if (prints.size > 5) prints.clear();
    const S = 400, c = sheet(Math.round(S * (1 + TEAR)), S), x = c.getContext('2d');
    const paint = (half, at) => {
      const art = load(half); if (!art.big) return false;
      const one = sheet(S, S), o = one.getContext('2d');
      o.drawImage(art.big, 0, 0, S, S);
      o.globalCompositeOperation = 'source-atop';
      const px = 0.248 * S - at, pw = 1.085 * S, py = 0.157 * S, ph = 0.695 * S;
      if (roomPicture) {
        const keep = ph / pw * roomPicture.naturalWidth;
        o.globalAlpha = 0.8;
        o.save(); o.beginPath(); o.rect(px, py, pw, ph); o.clip();
        o.drawImage(roomPicture, 0, (roomPicture.naturalHeight - keep) / 2, roomPicture.naturalWidth, keep, px, py, pw, ph);
        o.globalAlpha = 0.42; o.fillStyle = '#b08a55'; o.fillRect(px, py, pw, ph);
        o.restore();
      }
      x.drawImage(one, at, 0);
      return true;
    };
    let ok = true;
    if (halves.includes('photo-left')) ok = paint('photo-left', 0) && ok;
    if (halves.includes('photo-right')) ok = paint('photo-right', TEAR * S) && ok;
    if (ok) prints.set(key, c);
    return c;
  }

  /* ── Close-ups ──────────────────────────────────────────── */
  // One thing filling the screen. Times in ms from its start; LOOK waits
  // for a tap, the others run and then finish by themselves.
  const LENGTH = { box: 4300, clock: 5600, music: 7600, doll: 5200, photo: 1500, attach: 1500 };
  const GIFT_AT = { box: 2500, clock: 3900, music: 5900, doll: 3600 };
  const smooth = p => { const v = Math.max(0, Math.min(1, p)); return v * v * (3 - 2 * v); };

  function gift(c, name, p, w, h, cy, size, ring, charm) {
    if (p <= 0) return;
    const up = smooth(p / 0.45), off = smooth((p - 0.7) / 0.3);
    const x = w / 2 + (ring.x - w / 2) * off, y = cy - size * 0.16 * up + (ring.y - cy + size * 0.16) * off;
    const wide = size * 0.52 * (0.4 + 0.6 * up) * (1 - off * 0.72);
    c.save(); c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 0.5 * up * (1 - off * 0.6);
    D.glow(c, x, y, wide * 0.95);
    c.restore();
    if (name === P.PRIZE) { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = up; D.glow(c, x, y, wide * 0.6); D.glow(c, x, y, wide * 0.32); c.restore(); if (charm) stamp(c, charmArt(charm), x, y, wide * 1.3, { alpha: up }); }
    else stamp(c, name, x, y, wide, { alpha: up });
  }

  // look: { thing, mode: 'look' | 'use' | 'photo' | 'piece', t, pieces, finishes,
  // ask } (ask: the buttons need the bottom of the screen)
  function closeUp(c, look, w, h, calm, ring, roomPicture) {
    const t = look.t, shown = smooth(t / 320);
    c.fillStyle = `rgba(2,2,4,${0.86 * shown})`; c.fillRect(0, 0, w, h);
    const size = Math.min(h * 0.92, w * 0.8), cx = w / 2, cy = h * (look.ask ? 0.4 : 0.5);
    c.save(); c.globalAlpha = shown;
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.16 * shown; D.glow(c, cx, cy, size * 0.72);
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = shown;

    if (look.mode === 'piece') {
      const id = look.thing.id, b = BOX[id], turn = calm ? 0 : Math.sin(t / 900) * 0.05;
      stamp(c, id, cx, cy, size * 0.72 * (0.9 + 0.1 * shown), { at: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], turn });
      c.restore();
      return;
    }
    if (look.mode === 'photo') {
      const both = look.pieces.length > 1, join = both ? smooth((t - 250) / 750) : 1;
      const scale = Math.min(h * 0.8 / 400, w * 0.86 / 640) * (look.ask ? 0.74 : 1);
      const place = (half, side) => {
        const art = photo([half], roomPicture);
        const gap = both ? (1 - join) * w * 0.2 * side : 0;
        c.save(); c.translate(cx + gap, cy); c.rotate(both ? (1 - join) * 0.12 * side : 0.04 * side);
        c.drawImage(art, -art.width * scale / 2, -art.height * scale / 2, art.width * scale, art.height * scale); c.restore();
      };
      if (both && join >= 1) { const art = photo(look.pieces, roomPicture); c.drawImage(art, cx - art.width * scale / 2, cy - art.height * scale / 2, art.width * scale, art.height * scale); }
      else look.pieces.forEach(half => place(half, half === 'photo-left' ? -1 : 1));
      c.restore();
      return;
    }

    const thing = look.thing, using = look.mode === 'use';
    let w1 = size, y1 = cy;
    if (thing.type === 'clock') { w1 = size * 1.14; }
    if (thing.type === 'box') y1 = cy - size * 0.1;
    const fly = using ? smooth(t / 650) : 1;
    const show = { open: thing.done && !using };
    if (using) {
      // The pieces are already in `placed`; hide them until they arrive.
      const view = { ...thing, placed: fly < 1 ? thing.placed.filter(p => !look.pieces.includes(p)) : thing.placed };
      let ox = 0, scale = 1;
      if (thing.type === 'box') {
        show.shake = t > 700 && t < 1250 && !calm ? Math.sin(t / 28) * 0.05 : 0;
        show.unlocked = t > 1300; show.lockGone = smooth((t - 1500) / 450); show.open = t > 1980;
      }
      if (thing.type === 'clock' && look.finishes) {
        const spin = smooth((t - 750) / 2700) * Math.PI * 2;
        show.minute = -0.25 + spin * 9; show.hour = 0.35 + spin; show.open = t > 3550;
      }
      if (thing.type === 'music' && t > 900 && t < 5700 && !calm) ox = Math.sin(t / 60) * size * 0.003;
      if (thing.type === 'doll' && t > 2350) { scale = 1.75; y1 = cy + size * 0.5; }
      DRAW[thing.type](c, view, cx + ox, y1, w1 * scale, show);
      if (fly < 1) look.pieces.forEach(p => flyIn(c, thing, p, fly, cx, y1, w1, ring));
      // A turning key, then it goes with the lock.
      if (thing.type === 'box' && fly >= 1 && t < 1500) stamp(c, look.pieces[0], cx, y1 + (HASP[1] - 0.5 + 0.2) * w1, w1 * 0.3, { at: [0.5, 0.86], turn: Math.PI + smooth((t - 700) / 550) * 1.4 });
      if (thing.type === 'doll' && t > 2050 && t < 2350) { c.globalAlpha = 1; c.fillStyle = '#020204'; c.fillRect(0, 0, w, h); }
      if (look.finishes) gift(c, thing.gives, (t - GIFT_AT[thing.type]) / (LENGTH[thing.type] - GIFT_AT[thing.type] - 100), w, h, cy, size, ring, look.charm);
    } else DRAW[thing.type](c, thing, cx, y1, w1, show);
    c.restore();
  }
  function flyIn(c, thing, piece, p, cx, cy, w, ring) {
    const goal = {
      box: { x: cx, y: cy + (HASP[1] - 0.3) * w, wide: w * 0.3, turn: Math.PI, at: [0.5, 0.86] },
      clock: { x: cx + (DIAL[0] - 0.5) * w, y: cy + (DIAL[1] - 0.5) * w, wide: w * HAND_SIZE, turn: piece === 'clock-hour-hand' ? 0.35 : -0.25, at: PIVOT },
      music: { x: cx + (CRANK[0] - 0.5) * w, y: cy + (CRANK[1] - 0.5) * w, wide: w * CRANK_SIZE, turn: 0, at: [0.5, 0.5] },
      doll: { x: cx + (NECK[0] - 0.5) * w, y: cy + (NECK[1] - 0.5) * w, wide: w * HEAD_SIZE, turn: 0, at: [0.48, 0.75] },
    }[thing.type];
    const lift = thing.type === 'doll' ? Math.sin(p * Math.PI) * w * 0.12 : 0;
    stamp(c, piece, ring.x + (goal.x - ring.x) * p, ring.y + (goal.y - ring.y) * p - lift, goal.wide * (0.8 + 0.2 * p), { at: goal.at, turn: goal.turn * p, alpha: Math.min(1, p * 4) });
  }
  function lengthOf(look) { return look.mode === 'use' ? (look.finishes ? LENGTH[look.thing.type] : LENGTH.attach) : Infinity; }

  /* ── The keychain ───────────────────────────────────────── */
  // Everything Booha carries hangs from one ring and swings as he moves.
  function keychain(c, held, x, y, size, swing, lit, charm) {
    if (!held.length) return;
    c.save();
    c.globalAlpha = 0.92;
    const hang = held.filter(id => id !== P.PRIZE);
    if (lit && charm) hang.push(charmArt(charm));
    const wide = size * 1.35;
    hang.forEach((id, i) => {
      const n = hang.length, lean = n === 1 ? 0 : (i / (n - 1) - 0.5) * Math.min(1.5, 0.5 * n);
      const b = boxOf(id), r = size * 0.36, w = id === 'doll-head' || id.startsWith('photo') ? wide * 0.62 : wide;
      const turn = -lean + swing * (1 + 0.12 * i);
      const at = id === 'musicbox-handle' ? [0.14, 0.4] : [(b[0] + b[2]) / 2, b[1] + 0.02];
      stamp(c, id, x + Math.sin(lean) * r, y + Math.cos(lean) * r, w, { at, turn: turn + (id === 'musicbox-handle' ? 1.3 : 0) });
    });
    stamp(c, 'keyring', x, y, size, { turn: swing * 0.3 });
    if (lit) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.85; D.glow(c, x, y, size * 0.75); D.glow(c, x, y, size * 0.4); }
    c.restore();
  }

  window.BoohaAkiyaThings = { load, preload, inRoom, middleOf, closeUp, lengthOf, keychain, GIFT_AT };
})();
