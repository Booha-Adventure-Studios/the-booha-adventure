/* ============================================================
   Akiya
   js/akiya.js

   Booha walks through an empty Japanese house in the dark. No story, no
   English practice: an unlockable horror extra.

   Built in steps. Here so far: eight joined rooms, the dark, the arrows
   Booha has to touch, the upright-screen shadow, and tonight's puzzle with
   its keychain. The shadows inside, captures, the weekly lock and the
   prizes come later. Nothing is saved yet and nothing links here yet:
   family-room.html is still the Akiya students play.

   Rooms: js/akiya-rooms.js. Puzzle rules: js/akiya-puzzles.js. Pieces,
   close-ups and keychain: js/akiya-things.js. The dark, arrows and shadow:
   js/akiya-draw.js. Sounds: js/akiya-sound.js.
   ============================================================ */
(function () {
  'use strict';

  const R = window.BoohaAkiyaRooms;
  const D = window.BoohaAkiyaDraw;
  const S = window.BoohaAkiyaSound;
  const P = window.BoohaAkiyaPuzzles;
  const T = window.BoohaAkiyaThings;
  const $ = id => document.getElementById(id);
  const CALM = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const ZOOM = 1.2;                 // closer than the whole room: some of it is always out of sight
  const MAX_DPR = 1.5;              // it is dark and soft; older iPads need the pixels back
  const BOOHA_H = 138;
  const TOP_SPEED = 400;            // room pixels per second, the same on every screen
  const LIGHT_R = 430;
  const TOUCH_R = 74;               // how close Booha comes to an arrow to touch it
  const SNAP_R = 105;               // a tap this close to an arrow means the arrow
  const REACH = 118;                // how close Booha comes to a piece to touch it
  const LOOK_MIN_MS = 450;          // a close-up ignores taps this long
  const DOLL_MOVES = 0.4;           // chance the finished doll is in the next room
  const OUT_MS = 620, IN_MS = 700;
  const UPRIGHT_STEPS = 9;          // steps the shadow needs to reach the screen
  const UPRIGHT_STEP_MS = 1350;
  const ROOMS_KEPT = 3;
  const IMAGE_TIMEOUT_MS = 20000;

  const canvas = $('ak-canvas');
  const ctx = canvas.getContext('2d');
  const view = { w: 1, h: 1, dpr: 1, scale: 1, x: 0, y: 0 };
  const booha = { x: 768, y: 740, vx: 0, vy: 0, img: null, left: false, light: 0 };
  const pictures = new Map();       // room id -> picture; the last few only
  const keys = new Set();

  let state = 'loading';            // loading, title, walking, changing, looking, asking, out, leaving
  let room = null, picture = null;
  let target = null, pointer = null;
  let change = null;                // { exit, t, phase }
  let armed = {};                   // arrow side -> Booha may use it
  let raf = 0, last = 0, clock = 0;
  let walked = 0, stillFor = 0, echoDue = false;
  let nextHouse = 6000, nextTone = 2500, enteredAt = 0;
  let night = null, held = [], photoPicture = null;
  let look = null;                  // the close-up on screen
  let armedThing = null;            // Booha has to leave a thing before touching it again
  let swing = 0, swingSpeed = 0, nextJingle = 0;
  let upright = { steps: 0, t: 0, caught: 0 };

  const isUpright = () => window.innerHeight > window.innerWidth;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ── Pictures ───────────────────────────────────────────── */
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const timer = setTimeout(() => reject(new Error('timeout ' + src)), IMAGE_TIMEOUT_MS);
      img.onload = () => { clearTimeout(timer); resolve(img); };
      img.onerror = () => { clearTimeout(timer); reject(new Error('missing ' + src)); };
      img.src = src;
    });
  }
  async function pictureOf(id) {
    if (!pictures.has(id)) {
      const pic = await loadImage(R.artSrc(id));
      pictures.set(id, pic);
    }
    const pic = pictures.get(id);
    pictures.delete(id); pictures.set(id, pic);                    // newest last
    while (pictures.size > ROOMS_KEPT) pictures.delete(pictures.keys().next().value);
    return pic;
  }
  const fetched = new Set();
  // Next door is downloaded before Booha gets there.
  function fetchAhead(id) {
    if (fetched.has(id)) return;
    fetched.add(id);
    loadImage(R.artSrc(id)).catch(() => fetched.delete(id));
  }
  function loadBooha() {
    const usual = 'assets/img/booha_ghost.webp';
    let src = usual;
    try { src = (window.BoohaSkins && window.BoohaSkins.asset('karasuki')) || usual; } catch (_) {}
    return loadImage(src).catch(() => loadImage(usual)).then(img => { booha.img = img; }).catch(() => {});
  }

  /* ── Screen and camera ──────────────────────────────────── */
  function resize() {
    view.w = Math.max(1, canvas.clientWidth); view.h = Math.max(1, canvas.clientHeight);
    view.dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    canvas.width = Math.round(view.w * view.dpr); canvas.height = Math.round(view.h * view.dpr);
    view.scale = Math.max(view.w / R.W, view.h / R.H) * ZOOM;
    follow(1);
    if (isUpright()) letGo();
  }
  // The camera follows Booha and stops at the walls.
  function follow(amount) {
    const vw = view.w / view.scale, vh = view.h / view.scale;
    const x = clamp(booha.x - vw / 2, 0, R.W - vw), y = clamp(booha.y - vh * 0.56, 0, R.H - vh);
    view.x += (x - view.x) * amount; view.y += (y - view.y) * amount;
  }
  function toRoom(clientX, clientY) {
    const box = canvas.getBoundingClientRect();
    return { x: (clientX - box.left) / view.scale + view.x, y: (clientY - box.top) / view.scale + view.y };
  }

  /* ── Rooms ──────────────────────────────────────────────── */
  function placeIn(id, side) {
    room = R.ROOMS[id];
    room.id = id;
    const spot = R.ARRIVE[side];
    booha.x = spot.x; booha.y = spot.y; booha.vx = 0; booha.vy = 0;
    booha.light = 0;
    letGo();
    armed = {};
    room.exits.forEach(e => { armed[e.dir] = Math.hypot(e.x - booha.x, e.y - booha.y) > TOUCH_R; });
    enteredAt = clock; walked = 0; stillFor = 0; echoDue = false;
    nextTone = clock + 1400;
    $('ak-room-name').textContent = room.name;
    $('ak-room-jp').textContent = room.jp;
    const label = $('ak-room');
    label.classList.remove('is-shown'); void label.offsetWidth; label.classList.add('is-shown');
    armedThing = null;
    moveDoll();
    follow(1);
    room.exits.forEach(e => { if (e.to) fetchAhead(e.to); });
  }
  function letGo() { target = null; pointer = null; keys.clear(); }

  function touchArrow(exit) {
    if (exit.leave) { if (held.includes(P.PRIZE)) getOut(); else ask(); return; }
    state = 'changing';
    letGo();
    change = { exit, t: 0, phase: 'out', ready: pictureOf(exit.to) };
    S.play('door', { pan: exit.dir === 'left' ? -0.6 : exit.dir === 'right' ? 0.6 : 0 });
  }
  function stepChange(dt) {
    change.t += dt;
    if (change.phase === 'out' && change.t >= (CALM ? 260 : OUT_MS)) {
      change.phase = 'wait';
      const { exit, ready } = change;
      ready.then(pic => {
        picture = pic;
        placeIn(exit.to, R.OPPOSITE[exit.dir]);
        change = { exit, t: 0, phase: 'in' };
        S.play('board', { level: 1.2 });
      }).catch(err => {
        // Never leave the student in the dark: stay in this room.
        console.warn('[Akiya]', err); change = null; state = 'walking'; armed[exit.dir] = false;
      });
    } else if (change.phase === 'in' && change.t >= (CALM ? 260 : IN_MS)) {
      change = null; state = 'walking';
    }
  }

  /* ── The front door ─────────────────────────────────────── */
  function ask() {
    state = 'asking'; letGo();
    armed.down = false;
    $('ak-ask').hidden = false;
    $('ak-stay').focus({ preventScroll: true });
  }
  function stay() { $('ak-ask').hidden = true; if (state === 'asking') state = 'walking'; }
  function leave() {
    if (state === 'leaving') return;
    state = 'leaving';
    $('ak-ask').hidden = true; $('ak-out').hidden = true;
    S.play('door');
    $('ak-fade').classList.add('on');
    setTimeout(() => { window.location.href = R.LEAVE_HREF; }, CALM ? 60 : 480);
  }

  // Out of the front door with tonight's light.
  function getOut() {
    state = 'out'; letGo();
    S.play('door'); S.play('outside');
    $('ak-out').hidden = false;
    $('ak-again').focus({ preventScroll: true });
  }

  /* ── Tonight's puzzle ───────────────────────────────────── */
  async function newNight() {
    night = P.deal(R.ROOMS, R.START);
    held = []; look = null; photoPicture = null; swing = 0;
    T.preload(night);
    if (night.photoRoom) loadImage(R.artSrc(night.photoRoom)).then(img => { photoPicture = img; }).catch(() => {});
  }
  const hasPhoto = () => held.includes('photo-left') && held.includes('photo-right');
  // Things to see here now. The photo's key shows only once the photo is whole.
  const thingsHere = () => night.things.filter(t => t.room === room.id && !t.taken && (!t.secret || hasPhoto()));
  const distanceTo = t => { const m = T.middleOf(t); return Math.hypot(m.x - booha.x, m.y - booha.y); };

  function touchThing(t) {
    armedThing = t; letGo();
    if (t.type === 'piece') {
      t.taken = true; carry(t.id);
      if (t.id.startsWith('photo')) openPhoto();
      return;
    }
    const pieces = P.accepts(t, held);
    state = 'looking';
    if (!pieces.length) {
      look = { thing: t, mode: 'look', t: 0 };
      if (!t.done) S.play('rattle');
      return;
    }
    const finishes = P.use(t, pieces);
    held = held.filter(id => !pieces.includes(id));
    look = { thing: t, mode: 'use', t: 0, pieces, finishes, played: new Set() };
  }
  function carry(id) { held.push(id); swingSpeed += 3.2; S.play('take'); }
  function openPhoto() {
    const pieces = held.filter(id => id.startsWith('photo'));
    if (!pieces.length) return;
    state = 'looking'; letGo();
    look = { mode: 'photo', t: 0, pieces: pieces.sort(), played: new Set() };
    S.play('paper');
  }
  // Sounds inside a close-up, each once: [ms, sound].
  const CUES = {
    box: [[640, 'snap'], [1300, 'unlock'], [1980, 'creak']],
    clock: [[640, 'snap'], [750, 'whirr'], [3550, 'creak']],
    music: [[640, 'snap'], [900, 'tune']],
    doll: [[640, 'snap'], [2050, 'heart'], [2360, 'giggle']],
  };
  function stepLook(dt) {
    look.t += dt;
    if (look.mode === 'photo' && look.pieces.length > 1 && look.t > 950 && !look.played.has('join')) { look.played.add('join'); S.play('snap'); }
    if (look.mode !== 'use') return;
    const type = look.thing.type;
    CUES[type].forEach(([at, name]) => {
      if (!look.finishes && at > 700) return;
      if (look.t >= at && !look.played.has(at)) { look.played.add(at); S.play(name); }
    });
    if (look.t < T.lengthOf(look)) return;
    const { finishes, thing } = look;
    closeLook();
    if (finishes) {
      carry(thing.gives);
      // Tonight's light is found: the house goes dark.
      if (thing.gives === P.PRIZE) { S.play('caught'); booha.light = 0.2; }
    }
  }
  function closeLook() { look = null; if (state === 'looking') state = 'walking'; }

  // Once she is whole, the doll does not stay where you left her.
  function moveDoll() {
    const doll = night && night.things.find(t => t.type === 'doll' && t.done);
    if (!doll || doll.room === room.id || Math.random() > DOLL_MOVES) return;
    const busy = night.things.filter(t => t !== doll && t.room === room.id && !t.taken);
    const free = room.spots.filter(s => ['floor', 'corner', 'table'].includes(s.kind) && !busy.some(t => t.x === s.x && t.y === s.y));
    if (!free.length) return;
    const s = free[Math.floor(Math.random() * free.length)];
    Object.assign(doll, { room: room.id, x: s.x, y: s.y, size: s.size, kind: s.kind });
  }

  /* ── Moving ─────────────────────────────────────────────── */
  function moveBooha(dt) {
    let wantX = 0, wantY = 0;
    const kx = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
    const ky = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);
    if (kx || ky) {
      const len = Math.hypot(kx, ky);
      wantX = kx / len * TOP_SPEED; wantY = ky / len * TOP_SPEED;
    } else if (target) {
      const dx = target.x - booha.x, dy = target.y - booha.y, dist = Math.hypot(dx, dy);
      if (dist < 6 && !pointer) target = null;
      else if (dist > 1) {
        const speed = Math.min(TOP_SPEED, dist * 4.5);
        wantX = dx / dist * speed; wantY = dy / dist * speed;
      }
    }
    const grip = 1 - Math.exp(-dt / 130);
    booha.vx += (wantX - booha.vx) * grip; booha.vy += (wantY - booha.vy) * grip;
    const x = clamp(booha.x + booha.vx * dt / 1000, R.AREA.x0, R.AREA.x1);
    const y = clamp(booha.y + booha.vy * dt / 1000, R.AREA.y0, R.AREA.y1);
    const gone = Math.hypot(x - booha.x, y - booha.y);
    booha.x = x; booha.y = y;
    if (Math.abs(booha.vx) > 25) booha.left = booha.vx < 0;
    listenToFloor(gone, dt);
  }
  // Booha floats, so who is making the boards creak? Now and then one more
  // step comes after he has stopped.
  function listenToFloor(gone, dt) {
    walked += gone;
    if (walked > 175) { walked = Math.random() * 40; S.play('board', { pan: booha.x / R.W * 1.2 - 0.6, level: 0.8 }); echoDue = true; }
    if (gone > 0.4) { stillFor = 0; return; }
    const before = stillFor;
    stillFor += dt;
    if (echoDue && before < 650 && stillFor >= 650) {
      echoDue = false;
      if (Math.random() < 0.3) S.play('board', { pan: booha.left ? 0.7 : -0.7, level: 1.1, far: 0.25 });
    }
  }
  function checkThings() {
    const here = thingsHere();
    if (armedThing && (!here.includes(armedThing) || distanceTo(armedThing) > REACH + 50)) armedThing = null;
    const wanted = target && target.thing;
    for (const t of here) {
      if (distanceTo(t) > REACH) continue;
      // A loose piece comes along as he passes. Anything else opens only when
      // it was tapped, or when he stops beside it (keyboard).
      const stopped = !target && !keys.size && Math.hypot(booha.vx, booha.vy) < 40 && walked > 0;
      if (t === wanted || (t !== armedThing && (t.type === 'piece' || (stopped && P.accepts(t, held).length)))) { touchThing(t); return; }
    }
  }
  function stepKeychain(dt) {
    const pull = -booha.vx / TOP_SPEED * 0.55;
    swingSpeed += ((pull - swing) * 46 - swingSpeed * 3.4) * dt / 1000;
    swing = clamp(swing + swingSpeed * dt / 1000, -1.1, 1.1);
    const count = held.filter(id => id.startsWith('key-')).length;
    if (count && clock > nextJingle && Math.abs(swingSpeed) > 1.1) { S.play('jingle', { count }); nextJingle = clock + 420 + Math.random() * 380; }
  }
  const ring = () => { const size = clamp(view.h * 0.105, 46, 84); return { size, x: view.w - size * 1.55 - 14, y: size * 0.62 + 72 }; };
  function checkArrows() {
    for (const exit of room.exits) {
      const dist = Math.hypot(exit.x - booha.x, exit.y - booha.y);
      if (!armed[exit.dir]) { if (dist > TOUCH_R + 45) armed[exit.dir] = true; }
      else if (dist <= TOUCH_R) { touchArrow(exit); return; }
    }
  }
  function houseSounds() {
    if (clock > nextTone) { S.play(room.tone, { pan: Math.random() - 0.5, far: 0.3 }); nextTone = clock + 3600 + Math.random() * 5200; }
    if (clock > nextHouse) {
      nextHouse = clock + 9000 + Math.random() * 13000;
      const next = room.exits.filter(e => !e.leave);
      const from = next[Math.floor(Math.random() * next.length)];
      const pan = from.dir === 'left' ? -0.9 : from.dir === 'right' ? 0.9 : 0;
      S.play(['knock', 'creak', 'door', 'creak'][Math.floor(Math.random() * 4)], { pan, far: 0.55, level: 0.9 });
    }
  }

  /* ── An upright screen ──────────────────────────────────── */
  function stepUpright(dt) {
    if (upright.caught) {
      upright.caught += dt;
      if (upright.caught > 900 && state !== 'leaving') leave();
      return;
    }
    upright.t += dt;
    if (upright.t < UPRIGHT_STEP_MS) return;
    upright.t = 0; upright.steps += 1;
    const near = upright.steps / UPRIGHT_STEPS;
    S.play('step', { level: 0.45 + near * 0.8, far: 0.6 * (1 - near) });
    if (near > 0.45) S.play('heart', { level: near });
    if (upright.steps >= UPRIGHT_STEPS) { upright.caught = 1; S.play('caught'); }
  }
  function drawUpright(now) {
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    D.upright(ctx, view.w, view.h, upright.steps / UPRIGHT_STEPS, now, CALM);
    if (upright.caught) { ctx.fillStyle = `rgba(0,0,0,${clamp(upright.caught / 260, 0, 1)})`; ctx.fillRect(0, 0, view.w, view.h); }
  }

  /* ── Drawing ────────────────────────────────────────────── */
  function draw(now) {
    const d = view.dpr;
    let push = 1, black = 0;
    if (change) {
      if (change.phase === 'out') { const p = clamp(change.t / (CALM ? 260 : OUT_MS), 0, 1); push = CALM ? 1 : 1 + p * p * 0.55; black = Math.pow(p, 1.6); }
      else if (change.phase === 'wait') black = 1;
      else black = 1 - clamp(change.t / (CALM ? 260 : IN_MS), 0, 1);
    }
    const k = view.scale;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#020204'; ctx.fillRect(0, 0, view.w, view.h);
    ctx.save();
    // Walking into the opening: the camera pushes toward the arrow.
    if (push !== 1) {
      const px = (change.exit.x - view.x) * k, py = (change.exit.y - view.y) * k;
      ctx.translate(px, py); ctx.scale(push, push); ctx.translate(-px, -py);
    }
    ctx.drawImage(picture, view.x, view.y, view.w / k, view.h / k, 0, 0, view.w, view.h);
    const here = state === 'title' ? [] : thingsHere();
    ctx.save(); ctx.scale(k, k); ctx.translate(-view.x, -view.y);
    here.slice().sort((a, b) => a.y - b.y).forEach(t => T.inRoom(ctx, t));
    ctx.restore();

    const bob = CALM ? 0 : Math.sin(now / 560) * 7;
    const lights = room.lights.map(l => ({ x: (l.x - view.x) * k, y: (l.y - view.y) * k, r: l.r * k, power: l.power * D.flicker(l.kind, now + l.x, CALM) }));
    const glow = CALM ? 1 : 0.97 + 0.03 * Math.sin(now / 170);
    lights.push({ x: (booha.x - view.x) * k, y: (booha.y + bob - view.y) * k, r: LIGHT_R * k * glow * (0.55 + booha.light * 0.45), power: 0.95 * booha.light });
    D.dark(ctx, view.w, view.h, lights);

    ctx.save();
    ctx.scale(k, k); ctx.translate(-view.x, -view.y);
    if (state !== 'title') {
      const shown = clamp((clock - enteredAt - 500) / 900, 0, 1);
      room.exits.forEach(exit => {
        const near = clamp(1 - (Math.hypot(exit.x - booha.x, exit.y - booha.y) - TOUCH_R) / 420, 0, 1);
        D.arrow(ctx, onView(exit), near, shown, now, CALM, booha);
      });
      drawGlints(here, now);
      drawBooha(bob);
    }
    ctx.restore();
    ctx.restore();
    if (state !== 'title') { const r = ring(); T.keychain(ctx, held, r.x, r.y, r.size, CALM ? 0 : swing, held.includes(P.PRIZE)); }
    if (look) T.closeUp(ctx, look, view.w, view.h, CALM, ring(), photoPicture);
    if (black > 0) { ctx.fillStyle = `rgba(2,2,4,${black})`; ctx.fillRect(0, 0, view.w, view.h); }
  }
  // An arrow past the edge of the screen waits at the edge.
  function onView(exit) {
    const edge = 56 / view.scale + 14;
    return { ...exit, x: clamp(exit.x, view.x + edge, view.x + view.w / view.scale - edge), y: clamp(exit.y, view.y + edge, view.y + view.h / view.scale - edge) };
  }
  // Loose pieces catch the light for a moment when Booha is not far.
  function drawGlints(here, now) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    here.forEach((t, i) => {
      if (t.done) return;
      const close = clamp(1.25 - distanceTo(t) / 560, 0, 1);
      const beat = CALM ? 0.4 : Math.pow(Math.max(0, Math.sin(now / 900 + i * 2.4 + t.x)), 10);
      if (close * beat < 0.02) return;
      const m = T.middleOf(t), r = (t.type === 'piece' ? 24 : 15) * (0.6 + beat * 0.5);
      ctx.globalAlpha = close * beat * 0.75; D.glint(ctx, m.x + 10 * t.size, m.y - 6, r);
    });
    ctx.restore();
  }
  function drawBooha(bob) {
    if (!booha.img) return;
    const w = BOOHA_H * booha.img.naturalWidth / booha.img.naturalHeight;
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.6 * booha.light;
    ctx.translate(booha.x, booha.y + bob);
    if (!CALM) ctx.rotate(clamp(booha.vx / TOP_SPEED, -1, 1) * 0.13);
    if (booha.left) ctx.scale(-1, 1);
    ctx.drawImage(booha.img, -w / 2, -BOOHA_H / 2, w, BOOHA_H);
    ctx.restore();
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = clamp(now - last, 0, 50);
    last = now;
    if (!room || !picture) return;
    const up = isUpright();
    document.body.classList.toggle('is-upright', up);
    if (up) { stepUpright(dt); drawUpright(now); return; }
    if (upright.caught) return;                                     // already on the way out
    // Turned back in time: it backs away, faster than it came.
    if (upright.steps) { upright.t += dt; if (upright.t > 500) { upright.t = 0; upright.steps -= 1; } }
    clock += dt;
    booha.light = Math.min(1, booha.light + dt / 1100);
    if (state === 'changing' && change) stepChange(dt);
    if (state === 'walking') { moveBooha(dt); checkArrows(); }
    if (state === 'walking') checkThings();
    if (state === 'looking' && look) stepLook(dt);
    stepKeychain(dt);
    if (state === 'walking' || state === 'asking') houseSounds();
    follow(1 - Math.exp(-dt / 190));
    draw(now);
  }

  /* ── Hands ──────────────────────────────────────────────── */
  function thingUnder(event, reach) {
    const p = toRoom(event.clientX, event.clientY);
    const best = thingsHere().map(t => ({ t, d: Math.hypot(T.middleOf(t).x - p.x, T.middleOf(t).y - p.y) }))
      .filter(o => o.d < reach).sort((a, b) => a.d - b.d)[0];
    return best ? best.t : null;
  }
  function aim(event) {
    const p = toRoom(event.clientX, event.clientY);
    // A press on a piece means the piece; dragging only steers.
    const thing = event.type === 'pointerdown' && thingUnder(event, 90);
    if (thing) {
      const m = T.middleOf(thing);
      target = { x: clamp(m.x, R.AREA.x0, R.AREA.x1), y: clamp(m.y, R.AREA.y0, R.AREA.y1), thing };
      pointer = null;
      return;
    }
    const near = room.exits.find(e => { const v = onView(e); return Math.hypot(v.x - p.x, v.y - p.y) <= SNAP_R; });
    target = near ? { x: near.x, y: near.y } : { x: clamp(p.x, R.AREA.x0, R.AREA.x1), y: clamp(p.y, R.AREA.y0, R.AREA.y1) };
  }
  const KEY = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down' };

  function listen() {
    canvas.addEventListener('pointerdown', e => {
      S.wake();
      if (e.button || isUpright()) return;
      if (state === 'looking') { if (look && look.mode !== 'use' && look.t > LOOK_MIN_MS && (look.mode !== 'photo' || look.t > 1300)) closeLook(); return; }
      if (state !== 'walking') return;
      const r = ring();
      if (!thingUnder(e, 70) && Math.hypot(e.clientX - r.x, e.clientY - r.y - r.size * 0.4) < r.size * 0.9 && held.some(id => id.startsWith('photo'))) { openPhoto(); return; }
      pointer = { id: e.pointerId, clientX: e.clientX, clientY: e.clientY };
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      aim(e);
    });
    canvas.addEventListener('pointermove', e => {
      if (!pointer || pointer.id !== e.pointerId || state !== 'walking') return;
      aim(e);
    });
    const up = e => { if (pointer && pointer.id === e.pointerId) pointer = null; };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && state === 'asking') { stay(); return; }
      if (state === 'looking' && look && look.mode !== 'use' && look.t > LOOK_MIN_MS && !e.repeat) { closeLook(); return; }
      const dir = KEY[e.key];
      if (!dir || state !== 'walking' || isUpright()) return;
      e.preventDefault(); target = null; keys.add(dir);
    });
    window.addEventListener('keyup', e => { if (KEY[e.key]) keys.delete(KEY[e.key]); });
    window.addEventListener('blur', letGo);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    // Back from Utsuroba to a remembered page: start clean, not on the black fade.
    window.addEventListener('pageshow', e => { if (e.persisted) window.location.reload(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { cancelAnimationFrame(raf); raf = 0; letGo(); S.rest(); }
      else { if (state !== 'title') S.wake(); if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
    });
    $('ak-enter').addEventListener('click', () => {
      if (state !== 'title') return;
      S.wake();
      $('ak-title').hidden = true;
      state = 'walking';
      placeIn(R.START, 'down');
      setTimeout(() => S.play('door'), 120);
    });
    $('ak-again').addEventListener('click', async () => {
      if (state !== 'out') return;
      S.wake();
      $('ak-out').hidden = true;
      await newNight();
      picture = await pictureOf(R.START).catch(() => picture);
      state = 'walking';
      placeIn(R.START, 'down');
    });
    $('ak-home').addEventListener('click', leave);
    $('ak-back').addEventListener('click', leave);
    $('ak-stay').addEventListener('click', stay);
    $('ak-go').addEventListener('click', leave);
    $('ak-exit').addEventListener('click', () => { if (state === 'walking') ask(); });
    $('ak-sound').addEventListener('click', () => {
      S.wake();
      const on = S.isMuted();
      S.setMuted(!on);
      $('ak-sound').setAttribute('aria-pressed', String(on));
      $('ak-sound-en').textContent = on ? 'Sound on' : 'Sound off';
      $('ak-sound-jp').textContent = on ? 'おと オン' : 'おと オフ';
    });
  }

  async function init() {
    listen();
    resize();
    await loadBooha();
    try { picture = await pictureOf(R.START); }
    catch (err) {
      console.error('[Akiya]', err);
      $('ak-fade').classList.remove('on'); $('ak-title').hidden = false; $('ak-enter').hidden = true;
      $('ak-say').innerHTML = 'いえが ひらきません。あとで きてね。<span lang="en">The house will not open. Try again later.</span>';
      return;
    }
    await newNight();
    placeIn(R.START, 'down');
    $('ak-room').classList.remove('is-shown');
    state = 'title';
    $('ak-title').hidden = false;
    $('ak-fade').classList.remove('on');
    last = performance.now();
    if (!raf) raf = requestAnimationFrame(frame);
  }

  // Read only, for tests.
  window.BoohaAkiya = {
    state: () => ({ state, room: room && room.id, x: booha.x, y: booha.y, upright: upright.steps, kept: pictures.size, held: held.slice(), look: look && { mode: look.mode, t: look.t } }),
    night: () => night,
    view: () => ({ ...view }),
  };

  if (window.BOOHA_READY) init();
  else document.addEventListener('booha:ready', init, { once: true });
})();
