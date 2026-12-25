/* ============================================================
   Talk Time House
   js/talk-house.js

   The student's Booha flies around a dark house: the rooms, their light and
   his flying. The talking task that lights a room is js/talk-house-play.js,
   which works through window.BoohaTalkHouse below. Rooms:
   js/talk-house-rooms.js, light: js/talk-house-lights.js.

   Booha is the cooldown: he does one thing at a time. While he is flying or
   the room is changing, taps do nothing, so there is nothing to mash.

   Opened from the maze (js/core/maze-world-entrances.js, id talkHouse).
   If TALK_HOUSE_RELEASED there is false, only a tab with the dev switch gets in.
   ============================================================ */
(function () {
  'use strict';

  const R = window.BoohaTalkHouseRooms;
  const L = window.BoohaTalkHouseLights;
  const $ = id => document.getElementById(id);

  const BOOHA_H = 170;                       // his height in room pixels
  const SPEED = 1.15;                        // room pixels per millisecond
  const FLIGHT_MS = { min: 380, max: 1150 };
  const FLY_AREA = { x0: 90, x1: R.W - 90, y0: 150, y1: R.H - 80 };
  const FADE_MS = 420;
  const LAMP_MS = 520;
  const MAX_CROP = 1.18;                     // at most this much zoom to fill the screen
  const LOAD_TIMEOUT_MS = 20000;
  const CALM = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const canvas = $('th-canvas');
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, ox: 0, oy: 0, dpr: 1 };
  const art = new Map();                     // room id -> { lit, dark, props }
  const booha = { x: R.W / 2, y: R.H / 2, img: null, left: false };
  let room = null;                           // { id, data, art, scene, levels, targets, full }
  let flight = null;
  let changing = true;                       // loading or fading
  let sparks = [];
  let held = false;                          // a talking task or Angry Booha has the room
  let shakeUntil = 0;
  let playing = false;                       // the gramophone's record is turning
  const listeners = { room: [], tapProp: [], frame: [] };
  const tell = (name, ...args) => listeners[name].map(fn => fn(...args)).some(Boolean);
  let raf = 0;
  let last = 0;

  /* ── Pictures ───────────────────────────────────────────── */
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const timer = setTimeout(() => reject(new Error('timeout ' + src)), LOAD_TIMEOUT_MS);
      img.onload = () => { clearTimeout(timer); resolve(img); };
      img.onerror = () => { clearTimeout(timer); reject(new Error('missing ' + src)); };
      img.decoding = 'async';
      img.src = src;
    });
  }
  function loadRoom(id) {
    if (!art.has(id)) {
      const data = R.ROOMS[id];
      const job = Promise.all([loadImage(data.src), ...data.props.map(p => loadImage(p.src))])
        .then(([lit, ...sprites]) => ({
          lit,
          dark: L.darken(lit, R.W, R.H),
          props: data.props.map((p, i) => {
            const h = p.h, w = Math.round(h * sprites[i].naturalWidth / sprites[i].naturalHeight);
            return Object.assign({ lit: sprites[i], dark: L.darken(sprites[i], w, h), w }, p);
          }),
        }))
        .catch(err => { art.delete(id); throw err; });
      art.set(id, job);
    }
    return art.get(id);
  }
  // Only this room stays decoded: five rooms at once is too much for older
  // phones. The rooms next door are downloaded ahead, as files.
  function tidyArt(id) {
    Array.from(art.keys()).forEach(key => { if (key !== id) art.delete(key); });
  }
  const fetched = new Set();
  function fetchAhead(id) {
    if (fetched.has(id)) return;
    fetched.add(id);
    const img = new Image();
    img.onerror = () => fetched.delete(id);
    img.src = R.ROOMS[id].src;
  }

  /* ── Screen ─────────────────────────────────────────────── */
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    view.dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * view.dpr);
    canvas.height = Math.round(h * view.dpr);
    const contain = Math.min(w / R.W, h / R.H), cover = Math.max(w / R.W, h / R.H);
    view.scale = Math.min(cover, contain * MAX_CROP);
    view.ox = (w - R.W * view.scale) / 2;
    view.oy = (h - R.H * view.scale) / 2;
    placeListen();
    placeExits();
  }
  // Exit buttons sit over the picture, but never off the screen.
  function placeExits() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    [...$('th-exits').children].forEach(btn => {
      const halfW = btn.offsetWidth / 2 + 12, halfH = btn.offsetHeight / 2 + 12;
      const x = view.ox + Number(btn.dataset.x) * view.scale, y = view.oy + Number(btn.dataset.y) * view.scale;
      btn.style.left = `${Math.max(halfW, Math.min(w - halfW, x))}px`;
      btn.style.top = `${Math.max(halfH, Math.min(h - halfH, y))}px`;
    });
  }
  // Always open in a tab with the dev switch on.
  const atticOpen = () => window.BoohaTalkHouseSave.atticOpen() || window.BoohaMazeEntrances.isTalkHouseDev();
  function renderExits() {
    const box = $('th-exits');
    box.textContent = '';
    room.data.exits.forEach(exit => {
      const to = R.ROOMS[exit.to];
      if (to.last && !atticOpen()) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      const lit = !!(window.BoohaTalkHouseSave && window.BoohaTalkHouseSave.isLit(exit.to));
      btn.className = `th-exit is-${exit.dir}${lit ? ' is-lit' : ''}`;
      btn.dataset.x = exit.x; btn.dataset.y = exit.y;
      const en = document.createElement('span'); en.className = 'th-exit-en'; en.textContent = to.name;
      const jp = document.createElement('span'); jp.className = 'th-exit-jp'; jp.lang = 'ja'; jp.textContent = to.jp;
      btn.append(en, jp);
      btn.addEventListener('click', () => leaveBy(exit));
      box.appendChild(btn);
    });
    placeListen();
    placeExits();
  }
  // A real button over the painted gramophone, for keyboards and screen readers.
  function placeListen() {
    const btn = $('th-gramophone'), g = room && room.art.props.find(p => p.id === 'gramophone');
    btn.hidden = !g;
    if (!g) return;
    btn.style.left = `${view.ox + (g.x - g.w / 2) * view.scale}px`;
    btn.style.top = `${view.oy + (g.y - g.h) * view.scale}px`;
    btn.style.width = `${g.w * view.scale}px`;
    btn.style.height = `${g.h * view.scale}px`;
  }

  /* ── Rooms ──────────────────────────────────────────────── */
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  function fade(on) { $('th-fade').classList.toggle('on', on); return wait(CALM ? 0 : FADE_MS); }

  async function enterRoom(id) {
    changing = true;
    await fade(true);
    $('th-loading').hidden = false;
    let loaded;
    try { loaded = await loadRoom(id); }
    catch (err) {
      console.error('[TalkHouse]', err);
      $('th-loading').hidden = true;
      if (room) { await fade(false); changing = false; return; }   // stay where he is
      showClosed('The house could not load. Try again later.', '読み込めませんでした。あとでもう一度ためしてください。');
      return;
    }
    const data = R.ROOMS[id];
    const scene = room ? room.scene : document.createElement('canvas');
    scene.width = R.W; scene.height = R.H;
    const lit = !!(window.BoohaTalkHouseSave && window.BoohaTalkHouseSave.isLit(id));
    const levels = data.lamps.map((_, i) => (lit || i < data.litOnArrival ? 1 : 0));
    room = { id, data, art: loaded, scene, levels, targets: levels.slice(), full: lit ? 1 : 0, fullTarget: lit ? 1 : 0, dirty: true };
    held = false; playing = false;
    booha.x = data.start.x; booha.y = data.start.y;
    flight = null; sparks = [];
    $('th-room-name').textContent = data.name;
    $('th-room-jp').textContent = data.jp;
    renderExits();
    tell('room', id);
    $('th-loading').hidden = true;
    tidyArt(id);
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    await fade(false);
    changing = false;
    data.exits.forEach(e => fetchAhead(e.to));                     // on the way before he gets there
  }

  /* ── Booha ──────────────────────────────────────────────── */
  function busy() { return changing || !!flight; }
  function flyTo(x, y, then, byTask) {
    if (busy() || !room) return false;
    if (held && !byTask) return false;
    const tx = Math.max(FLY_AREA.x0, Math.min(FLY_AREA.x1, x));
    const ty = Math.max(FLY_AREA.y0, Math.min(FLY_AREA.y1, y));
    const dist = Math.hypot(tx - booha.x, ty - booha.y);
    const ms = Math.max(FLIGHT_MS.min, Math.min(FLIGHT_MS.max, dist / SPEED));
    if (Math.abs(tx - booha.x) > 8) booha.left = tx < booha.x;
    if (window.BoohaTalkHouseSfx) window.BoohaTalkHouseSfx.play('whoosh');
    flight = { x0: booha.x, y0: booha.y, x1: tx, y1: ty, t: 0, ms, then: then || null };
    return true;
  }
  function leaveBy(exit) {
    if (held) return;
    flyTo(exit.x, exit.y, () => { enterRoom(exit.to); });
  }

  /* ── Drawing ────────────────────────────────────────────── */
  const ease = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

  function step(dt) {
    if (flight) {
      flight.t = Math.min(1, flight.t + dt / flight.ms);
      const e = ease(flight.t);
      booha.x = flight.x0 + (flight.x1 - flight.x0) * e;
      booha.y = flight.y0 + (flight.y1 - flight.y0) * e - Math.sin(e * Math.PI) * 26;
      if (!CALM && sparks.length < 40 && Math.random() < dt / 40) {
        sparks.push({ x: booha.x + (Math.random() - 0.5) * 60, y: booha.y + (Math.random() - 0.3) * 70, life: 1, r: 2 + Math.random() * 4 });
      }
      if (flight.t >= 1) { const done = flight.then; flight = null; if (done) done(); }
    }
    sparks.forEach(s => { s.life -= dt / 900; s.y += dt * 0.02; });
    sparks = sparks.filter(s => s.life > 0);
    room.levels.forEach((level, i) => {
      const target = room.targets[i];
      if (level === target) return;
      const move = CALM ? 1 : dt / LAMP_MS;
      room.levels[i] = level < target ? Math.min(target, level + move) : Math.max(target, level - move);
      room.dirty = true;
    });
    if (room.full !== room.fullTarget) {
      const move = CALM ? 1 : dt / 1200;
      room.full = room.full < room.fullTarget ? Math.min(1, room.full + move) : Math.max(0, room.full - move);
      room.dirty = true;
    }
  }

  // Props are drawn fresh each frame, so the gramophone can shake and glow.
  function drawProps(c, now) {
    room.art.props.forEach(p => {
      const x = p.x - p.w / 2, y = p.y - p.h;
      c.save();
      if (p.id === 'gramophone' && playing && !CALM) {
        c.translate(p.x, p.y); c.rotate(Math.sin(now / 130) * 0.012);
        c.scale(1 + Math.sin(now / 170) * 0.012, 1 - Math.sin(now / 170) * 0.012); c.translate(-p.x, -p.y);
      }
      if (p.id === 'gramophone' && !room.full && !playing && !held) {
        const g = c.createRadialGradient(p.x, p.y - p.h * 0.55, 0, p.x, p.y - p.h * 0.55, p.h * 0.85);
        g.addColorStop(0, 'rgba(255,190,90,.55)'); g.addColorStop(1, 'rgba(255,190,90,0)');
        c.globalAlpha = CALM ? 0.5 : 0.35 + 0.3 * Math.sin(now / 420);
        c.fillStyle = g; c.fillRect(p.x - p.h, p.y - p.h * 1.5, p.h * 2, p.h * 2);
        c.globalAlpha = 1;
      }
      c.fillStyle = 'rgba(0,0,0,.42)';
      c.beginPath(); c.ellipse(p.x, p.y - p.h * 0.05, p.w * 0.42, p.h * 0.07, 0, 0, Math.PI * 2); c.fill();
      c.drawImage(p.dark, x, y, p.w, p.h);
      // A prop is lit by the lamps near it.
      const near = room.data.lamps.reduce((sum, lamp, i) =>
        sum + room.levels[i] * Math.max(0, 1 - Math.hypot(lamp.x - p.x, lamp.y - (p.y - p.h / 2)) / (lamp.r * 1.6)), 0);
      const lit = Math.max(room.full, Math.min(0.9, near), p.id === 'gramophone' ? (playing ? 0.8 : 0.4) : 0);
      if (lit > 0) { c.globalAlpha = lit; c.drawImage(p.lit, x, y, p.w, p.h); }
      c.restore();
    });
  }

  // Where the picture does not fill the screen (wide phones, upright iPads),
  // its edges sink into the dark instead of ending in a line.
  function fadeEdges() {
    const depth = 130;
    const edge = (x0, y0, x1, y1, x, y, w, h) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, '#07060b'); g.addColorStop(1, 'rgba(7,6,11,0)');
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    };
    if (view.ox > 1) { edge(0, 0, depth, 0, 0, 0, depth, R.H); edge(R.W, 0, R.W - depth, 0, R.W - depth, 0, depth, R.H); }
    if (view.oy > 1) { edge(0, 0, 0, depth, 0, 0, R.W, depth); edge(0, R.H, 0, R.H - depth, 0, R.H - depth, R.W, depth); }
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(50, Math.max(0, now - last));
    last = now;
    if (!room) return;
    step(dt);
    if (room.dirty) {
      const s = room.scene.getContext('2d');
      L.compose(s, room.art, room.data.lamps, room.levels, room.full);
      room.dirty = false;
    }
    const k = view.scale * view.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#07060b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(k, 0, 0, k, view.ox * view.dpr, view.oy * view.dpr);
    ctx.beginPath(); ctx.rect(0, 0, R.W, R.H); ctx.save(); ctx.clip();
    ctx.drawImage(room.scene, 0, 0);
    drawProps(ctx, now);
    fadeEdges();
    const bob = CALM ? 0 : Math.sin(now / 520) * 9;
    const x = booha.x, y = booha.y + bob;
    // He glows a little, so he shows a bit of the painting wherever he goes.
    if (room.full < 1) L.drawPool(ctx, room.art.lit, { x, y, r: 260 }, 0.55);
    // Lamps that are on breathe.
    ctx.globalCompositeOperation = 'lighter';
    room.data.lamps.forEach((lamp, i) => {
      if (!(room.levels[i] > 0)) return;
      const flick = CALM ? 0.8 : 0.7 + 0.2 * Math.sin(now / 310 + i * 2.3) + 0.1 * Math.sin(now / 97 + i);
      const g = ctx.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, 110);
      g.addColorStop(0, lamp.tint || '#ffb45e'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.2 * flick * room.levels[i];
      ctx.fillStyle = g;
      ctx.fillRect(lamp.x - 110, lamp.y - 110, 220, 220);
    });
    ctx.fillStyle = '#ffe9b8';
    sparks.forEach(s => { ctx.globalAlpha = s.life * 0.7; ctx.beginPath(); ctx.arc(s.x, s.y, s.r * s.life, 0, Math.PI * 2); ctx.fill(); });
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    if (booha.img) {
      const h = BOOHA_H, w = h * booha.img.naturalWidth / booha.img.naturalHeight;
      const lean = flight && !CALM ? Math.sin(flight.t * Math.PI) * 0.16 * (booha.left ? -1 : 1) : 0;
      ctx.save();
      const angry = now < shakeUntil;
      ctx.translate(x + (angry && !CALM ? Math.sin(now / 22) * 12 : 0), y); ctx.rotate(lean);
      if (angry) { ctx.scale(1.35, 1.35); ctx.shadowColor = '#ff3b1f'; ctx.shadowBlur = 40; }
      if (booha.left) ctx.scale(-1, 1);
      ctx.drawImage(booha.img, -w / 2, -h / 2, w, h);
      if (angry) angerMark(w * 0.36, -h * 0.42, w * 0.17);
      ctx.restore();
    }
    ctx.restore();
    tell('frame', now);
  }

  // The cartoon anger mark: four curved strokes. Fits every Booha skin.
  function angerMark(x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowBlur = 0; ctx.strokeStyle = '#ff3b1f'; ctx.lineWidth = r * 0.34; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath(); ctx.moveTo(r * 0.28, r); ctx.quadraticCurveTo(r * 0.28, r * 0.28, r, r * 0.28); ctx.stroke();
    }
    ctx.restore();
  }

  /* ── Start ──────────────────────────────────────────────── */
  function showClosed(en, jp) {
    $('th-closed-en').textContent = en;
    $('th-closed-jp').textContent = jp;
    $('th-loading').hidden = true;
    $('th-closed').hidden = false;
  }

  function loadBooha() {
    const usual = 'assets/img/booha_ghost.webp';
    let src = usual;
    try { src = (window.BoohaSkins && window.BoohaSkins.asset('karasuki')) || usual; } catch (_) {}
    return loadImage(src).catch(() => loadImage(usual)).then(img => { booha.img = img; }).catch(() => {});
  }

  function init() {
    const entrances = window.BoohaMazeEntrances;
    const house = entrances && entrances.ENTRANCES.find(e => e.id === 'talkHouse');
    if (!house || !entrances.isShown(house)) {
      showClosed('Coming soon.', 'もうすぐ開きます。お楽しみに。');
      return;
    }
    if (window.BoohaTalkHouseSave.isGone()) {
      showClosed('The house is away. It comes back on Sunday!', '家は おでかけ中。日曜日に もどってくるよ！');
      return;
    }
    canvas.addEventListener('pointerdown', e => {
      if (e.button) return;
      const box = canvas.getBoundingClientRect();
      const x = (e.clientX - box.left - view.ox) / view.scale, y = (e.clientY - box.top - view.oy) / view.scale;
      const prop = room && room.art.props.find(p => Math.abs(x - p.x) < p.w * 0.6 && y > p.y - p.h * 1.1 && y < p.y + 40);
      if (prop && tell('tapProp', prop)) return;
      flyTo(x, y);
    });
    window.addEventListener('resize', resize);
    // Back from the maze to a remembered page: start clean, not on the black fade.
    window.addEventListener('pageshow', e => { if (e.persisted) window.location.reload(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
      else if (room && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    });
    resize();
    // Testing only, in a tab with the dev switch on.
    if (entrances.isTalkHouseDev()) {
      window.BoohaTalkHouseDev = {
        lights(n) { if (!room) return false; room.targets = room.data.lamps.map((_, i) => (i < n ? 1 : 0)); room.fullTarget = 0; return true; },
        finish() { if (!room) return false; room.targets = room.data.lamps.map(() => 1); room.fullTarget = 1; return true; },
        dark() { return this.lights(0); },
        state() { return { room: room && room.id, busy: busy(), x: booha.x, y: booha.y }; },
      };
    }
    loadBooha().then(() => enterRoom(R.START));
  }

  /* ── For the talking task (js/talk-house-play.js) ───────── */
  window.BoohaTalkHouse = {
    on(name, fn) { listeners[name].push(fn); },
    room: () => (room ? room.id : null),
    isLit: () => !!(room && room.fullTarget === 1),
    busy,
    // Flies for the task: also while the room is held.
    fly: (x, y, then) => flyTo(x, y, then, true),
    // Holds the room: free flying and the exits wait.
    hold(on) { held = !!on; $('th-exits').classList.toggle('is-held', held); },
    setPlaying(on) { playing = !!on; },
    prop: id => (room ? room.art.props.find(p => p.id === id) || null : null),
    toRoom(clientX, clientY) { return { x: (clientX - view.ox) / view.scale, y: (clientY - view.oy) / view.scale }; },
    boohaOnScreen: () => ({ x: view.ox + booha.x * view.scale, y: view.oy + booha.y * view.scale, h: BOOHA_H * view.scale }),
    lampCount: () => (room ? room.data.lamps.length : 0),
    isWeird: i => !!(room && room.data.lamps[i] && room.data.lamps[i].tint),
    setLamp(i, on) { if (room) room.targets[i] = on ? 1 : 0; },
    setFull(on) { if (room) room.fullTarget = on ? 1 : 0; },
    atticOpen,
    doors() { if (room) renderExits(); },
    go(id) { if (busy() || !R.isRoom(id)) return false; enterRoom(id); return true; },
    // Out of the front door, landing at the house on the maze.
    leave(href) {
      const house = window.BoohaMazeEntrances.ENTRANCES.find(e => e.id === 'talkHouse');
      try {
        sessionStorage.setItem('booha_return_to_checkpoint', '1');
        sessionStorage.setItem('booha_return_ix', String(house.ix));
        sessionStorage.setItem('booha_return_iy', String(house.iy));
      } catch (_) {}
      changing = true;
      fade(true).then(() => { window.location.href = href; });
    },
    // A new week began while the page was open: back to dark, doors too.
    refresh() {
      if (!room) return;
      room.targets = room.data.lamps.map((_, i) => (i < room.data.litOnArrival ? 1 : 0));
      room.fullTarget = 0;
      renderExits();
    },
    // Lamps out for ms, then exactly as they were. Nothing is lost.
    blackout(ms) {
      if (!room) return;
      const here = room, was = { targets: here.targets.slice(), full: here.fullTarget };
      here.targets = here.targets.map(() => 0); here.fullTarget = 0;
      shakeUntil = performance.now() + ms;
      setTimeout(() => { here.targets = was.targets; here.fullTarget = was.full; }, ms);
    },
  };

  if (window.BOOHA_READY) init();
  else document.addEventListener('booha:ready', init, { once: true });
})();
