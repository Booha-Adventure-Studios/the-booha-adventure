/*
 * Karasuki's nine steps: each game cleared this week wakes one more thing, in
 * the order the Observers tell it (KARASUKI_DATA.OBSERVER_LINES).
 *
 *   1 fireflies                      6 more people, who hide when Booha is near
 *   2 moths at the light             7 a tall shape in the mist
 *   3 someone beside a tree          8 someone strange, different in each room
 *   4 the light goes out near Booha  9 the whole forest, blinking together
 *   5 footprints behind Booha
 *
 * The rooms' spots are `steps` in js/karasuki-atmos-data.js.
 *
 * To try any number of games without playing: karasuki.html?from=maze&preview=steps
 * shows a bar. It never touches the save.
 *
 * js/karasuki-atmosphere.js calls enter() and draw(); js/karasuki.js calls
 * follow() once with a function that says where Booha is.
 */
(function (root) {
  'use strict';

  const NAMES = ['The forest is asleep', 'Fireflies', 'Moths at the light', 'Someone beside a tree', 'The light goes out near Booha',
    'Footprints behind Booha', 'More people; they hide if Booha comes near', 'A tall shape in the mist', 'Someone strange', 'The whole forest, blinking together'];
  const TAU = Math.PI * 2, BLACK = [0, 0, 0], MIST = [2, 5, 8], GOLD = [255, 200, 110];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const params = (() => { try { return new URLSearchParams(root.location.search); } catch (_) { return new URLSearchParams(''); } })();
  const preview = params.get('preview') === 'steps';
  const calm = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const rooms = (root.KARASUKI_ATMOS && root.KARASUKI_ATMOS.rooms) || {};
  const has = id => !!(rooms[id] && rooms[id].steps);

  // The preview's number of games (&games=0-9 or the bar), or null for the real week.
  let forced = preview && /^\d$/.test(params.get('games') || '') ? Number(params.get('games')) : null;
  let held = null;         // js/karasuki-woke.js: what woke since last time waits for its moment
  let games = 0, now = 0, room = null, crowd = null;
  let where = () => ({ x: 768, y: 560, moving: false }), told = null;

  const count = real => clamp(forced !== null ? forced : held !== null ? Math.min(held, real) : real, 0, 9);
  // How full the air is (js/karasuki-atmosphere.js works in 0 to 1).
  const vitality = n => (n ? 0.5 + 0.5 * n / 9 : 0);
  // The only passing events left: the room's own secret, and the hush.
  function events(data) {
    const out = {};
    // (darkShape and orbit are flat shapes; the people and the moths have taken their place.)
    if (games >= 2 && data.signature && !['darkShape', 'orbit'].includes(data.signature.type)) out.signature = 3.5;
    if (games >= 7 && data.events && data.events.hush) out.hush = 1.2;
    return out;
  }

  /* ── quiet sounds, with a rest between them ── */
  const rested = {};
  function noise(name, rest, len, level, from, to, type) {
    const sfx = root.BoohaSFX, ac = sfx && typeof sfx.context === 'function' ? sfx.context() : null;
    if (!ac || ac.state !== 'running' || ac.currentTime < (rested[name] || 0)) return;
    rested[name] = ac.currentTime + rest;
    const t = ac.currentTime + 0.01, src = ac.createBufferSource(), filter = ac.createBiquadFilter(), gain = ac.createGain();
    const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * len), ac.sampleRate), d = buffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    src.buffer = buffer; filter.type = type;
    filter.frequency.setValueAtTime(from, t); filter.frequency.exponentialRampToValueAtTime(to, t + len);
    gain.gain.setValueAtTime(0.0001, t); gain.gain.linearRampToValueAtTime(level, t + 0.006); gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(filter); filter.connect(gain); gain.connect(ac.destination); src.start(t); src.stop(t + len);
  }

  /* ── moths: furry, spotted wings that fold ── */
  let wing = null;
  function bakeWing() {
    const big = root.document.createElement('canvas'); big.width = 90; big.height = 110;
    const q = big.getContext('2d');
    q.beginPath(); q.moveTo(4, 44); q.bezierCurveTo(24, 6, 70, -4, 86, 16); q.bezierCurveTo(88, 40, 66, 56, 50, 58);
    q.bezierCurveTo(70, 70, 58, 104, 34, 104); q.bezierCurveTo(16, 98, 6, 70, 4, 50); q.closePath(); q.clip();
    const d = q.createLinearGradient(0, 40, 88, 20);
    d.addColorStop(0, '#5d4b36'); d.addColorStop(0.5, '#b9a27c'); d.addColorStop(0.85, '#e6d8b6'); d.addColorStop(1, '#6b5539');
    q.fillStyle = d; q.fillRect(0, 0, 90, 110);
    for (let i = 0; i < 420; i++) { q.fillStyle = i % 2 ? '#3d2e1e' : '#fff1d0'; q.globalAlpha = rnd(0.04, 0.22); q.fillRect(rnd(0, 88), rnd(0, 108), rnd(1, 3), rnd(1, 5)); }
    q.globalAlpha = 1;
    for (const [x, y, r] of [[58, 28, 9], [38, 80, 7]]) {
      for (const [color, k] of [['#2a1c10', 1], ['#d98d3a', 0.62], ['#090503', 0.34]]) { q.fillStyle = color; q.beginPath(); q.arc(x, y, r * k, 0, TAU); q.fill(); }
    }
    // Halved once here, so the edge is still smooth at moth size.
    wing = root.document.createElement('canvas'); wing.width = 45; wing.height = 55;
    const small = wing.getContext('2d'); small.imageSmoothingQuality = 'high'; small.drawImage(big, 0, 0, 45, 55);
  }
  function drawMoths(env) {
    const { ctx, light, dt, booha } = env;
    for (const m of room.moths) {
      let at = room.lights[m.l];
      if (at.out > 0.5) at = room.lights.find(l => l.out <= 0.5) || { x: booha.x, y: booha.y - 24, r: 40 };   // all dark: they come to Booha
      const reach = Math.min(m.r, (at.flutter || at.r) * 0.9);
      m.a += dt * m.s * (1 + 0.6 * Math.sin(now * 1.7 + m.p)); m.f += dt * (16 + 7 * Math.sin(now * 0.8 + m.p));
      const tx = at.x + Math.cos(m.a) * reach + Math.sin(now * 2.9 + m.p) * 14, ty = at.y + Math.sin(m.a * 1.3) * reach * 0.7 + Math.cos(now * 3.7 + m.p) * 10, px = m.x;
      m.x += (tx - m.x) * Math.min(1, dt * 2.4); m.y += (ty - m.y) * Math.min(1, dt * 2.4);
      const flap = calm ? 0.8 : 0.22 + 0.78 * Math.abs(Math.sin(m.f)), s = m.z / 60;
      if (games >= 9) light(m.x, m.y, GOLD, 32, 32, 0.28);
      ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(clamp((m.x - px) * 0.25, -0.7, 0.7));
      for (const side of [-1, 1]) { ctx.save(); ctx.scale(side * flap * s, s); ctx.drawImage(wing, 0, -52, 90, 110); ctx.restore(); }
      ctx.fillStyle = '#3b2c1d'; ctx.beginPath(); ctx.ellipse(0, 2, m.z * 0.13, m.z * 0.55, 0, 0, TAU); ctx.fill(); ctx.restore();
    }
  }

  /* ── the room's light: a lantern, or whatever glows there ── */
  function drawLights(env) {
    const { light, dt, booha } = env;
    room.lights.forEach((l, i) => {
      const near = games >= 4 && Math.hypot(booha.x - l.x, booha.y - l.y) < l.near;
      if (near && !l.was) noise('light', 1.2, 0.5, 0.05, 1500, 240, 'bandpass');
      l.was = near;
      l.out += ((near ? 1 : 0) - l.out) * Math.min(1, dt * (near ? 7 : 1.8));
      if (l.out > 0.01) { light(l.x, l.y, BLACK, l.r, l.ry || l.r, l.out * l.dark); light(l.x, l.y, BLACK, l.r * 0.6, (l.ry || l.r) * 0.6, l.out * l.dark * 0.8); }
      if (l.color && games >= 2) light(l.x, l.y, l.color, l.r * 0.9, l.r * 0.9, (0.13 + (calm ? 0 : 0.05 * Math.sin(now * 13 + i * 5))) * (1 - l.out));
    });
  }

  /* ── someone walking just behind Booha: he has no feet, so whose are they? ── */
  function drawPrints(env) {
    const { ctx, booha } = env, r = room;
    if (booha.moving) { r.path.push({ x: booha.x, y: booha.y, t: now }); if (r.path.length > 400) r.path.shift(); }
    while (r.path.length && now - r.path[0].t > 0.75) {
      const q = r.path.shift(), l = r.last || q, d = Math.hypot(q.x - l.x, q.y - l.y);
      r.walked += d; r.last = q;
      if (games < 5 || r.walked < 30) continue;
      r.walked = 0; r.side = -r.side;
      const a = Math.atan2(q.y - l.y, q.x - l.x);
      r.prints.push({ x: q.x - Math.sin(a) * 8 * r.side, y: q.y + 26 + Math.cos(a) * 5 * r.side, a, side: r.side, t: now });
      noise('step', 0.16, 0.08, 0.035, 420, 160, 'lowpass');
    }
    r.prints = r.prints.filter(p => now - p.t < 7);
    for (const p of r.prints) {
      const k = 0.6 + p.y / 1024 * 0.5;
      ctx.save(); ctx.translate(p.x, p.y); ctx.scale(k, k * 0.62); ctx.rotate(p.a + Math.PI / 2);
      ctx.globalAlpha = (1 - (now - p.t) / 7) * 0.85; ctx.fillStyle = '#0b0604';
      ctx.beginPath(); ctx.ellipse(0, 8, 5, 7, 0, 0, TAU); ctx.ellipse(p.side, -4, 6.4, 8, 0, 0, TAU); ctx.fill();
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc((i - 2) * 3.3 * p.side, -15 + i * 1.3, 2.3 - i * 0.25, 0, TAU); ctx.fill(); }
      ctx.restore();
    }
  }

  /* ── the tall shape: closer whenever Booha moves, never while he stands ── */
  function drawTall(env) {
    const { light, dt, booha } = env, t = room.steps.tall;
    if (!t || games < 7) { room.tall = 0; return; }
    if (booha.moving) { room.tall = Math.min(1, room.tall + dt * 0.13); room.still = now; }
    else if (now - room.still > 5) room.tall = Math.max(0, room.tall - dt * 0.05);
    const x = mix(t.from[0], t.to[0], room.tall), y = mix(t.from[1], t.to[1], room.tall), h = mix(t.size[0], t.size[1], room.tall);
    const sway = calm ? 0 : Math.sin(now * 0.7) * h * 0.012;
    const part = (dx, dy, rx, ry, a) => light(x + dx * h + sway * (1 - dy), y - dy * h, MIST, rx * h, ry * h, a);
    part(0, 0.45, 0.13, 0.5, 0.95); part(0, 0.45, 0.1, 0.46, 0.9); part(0, 0.72, 0.15, 0.16, 0.8);
    part(0.01, 0.95, 0.075, 0.1, 1); part(0.01, 0.95, 0.06, 0.09, 1); part(-0.13, 0.42, 0.045, 0.36, 0.75); part(0.13, 0.4, 0.045, 0.38, 0.75);
  }

  function enter(id, realGames) {
    games = count(realGames);
    const steps = rooms[id].steps;
    if (!wing) bakeWing();
    crowd = root.KarasukiWatchers ? root.KarasukiWatchers.make(steps, Math.random) : null;
    const lights = steps.lights.map(l => Object.assign({ out: 0, was: false }, l));
    room = {
      steps, lights, path: [], prints: [], last: null, walked: 0, side: 1, tall: 0, still: 0,
      moths: Array.from({ length: 6 }, (_, i) => {
        const l = lights[i % lights.length];
        return { l: i % lights.length, a: rnd(0, TAU), r: rnd(26, l.flutter || 74), s: rnd(0.9, 1.9) * (i % 3 ? 1 : -1), z: rnd(8, 13), f: rnd(0, 9), x: l.x + rnd(-160, 160), y: l.y - rnd(40, 140), p: rnd(0, 9) };
      }),
    };
  }

  function draw(ctx, dt, light) {
    if (!room) return;
    now += dt;
    const env = { ctx, dt, light, now, games, calm, booha: where() };
    drawTall(env);
    drawLights(env);
    if (crowd) root.KarasukiWatchers.draw(crowd, env);
    drawPrints(env);
    if (games >= 2) drawMoths(env);
    ctx.globalAlpha = 1;
  }

  /* ── preview bar ── */
  function bar(roomId, change) {
    const doc = root.document, el = doc.createElement('div');
    el.id = 'steps-bar';
    el.style.cssText = 'position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:7000;display:flex;flex-wrap:wrap;justify-content:center;gap:4px;max-width:calc(100vw - 16px);padding:6px 10px;border-radius:16px;background:rgba(8,12,10,.82);color:#f1ead9;font:600 14px/1.3 system-ui,sans-serif;';
    const style = 'min-width:34px;height:34px;border:0;border-radius:17px;padding:0 9px;font:inherit;cursor:pointer;';
    const label = doc.createElement('div'); label.style.cssText = 'width:100%;text-align:center;';
    const show = id => {
      el.querySelectorAll('[data-n]').forEach(b => { const on = Number(b.dataset.n) <= games && Number(b.dataset.n) > 0; b.style.background = on ? '#ffbf66' : '#26302a'; b.style.color = on ? '#2a1603' : '#cfd6cf'; });
      label.textContent = `${games}: ${NAMES[games]}${forced === null ? ' (your real week)' : ''}`;
    };
    el.appendChild(label);
    for (let i = 0; i <= 9; i++) {
      const b = doc.createElement('button'); b.type = 'button'; b.dataset.n = i; b.textContent = i; b.style.cssText = style;
      b.addEventListener('click', () => {
        const before = games; forced = i; change(); if (told) told();
        if (i > before && root.KarasukiWoke) root.KarasukiWoke.show(before, i);
      }); el.appendChild(b);
    }
    const doors = root.KarasukiDoors ? root.KarasukiDoors.DOORS : {};
    const go = doc.createElement('select');
    go.style.cssText = `${style}background:#3a463d;color:#f1ead9;max-width:210px;`;
    go.innerHTML = '<option value="">Go to a room</option>' + Object.keys(rooms).map(id => {
      const door = Object.keys(doors).filter(d => doors[d].room === id).map(d => doors[d].name).join(', ');
      return `<option value="${id}">${door || rooms[id].name}</option>`;
    }).join('');
    go.addEventListener('change', () => {
      if (!go.value) return;
      const next = new URLSearchParams(params); next.set('room', go.value); next.set('games', games); root.location.search = next.toString();
    });
    el.appendChild(go);
    doc.body.appendChild(el);
    show(roomId);
    return show;
  }

  root.KarasukiSteps = Object.freeze({
    preview, has, count, vitality, events, enter, draw, bar, NAMES,
    forced: () => forced,
    hold(n) { held = n; },
    // fn says where Booha is; changed runs when the preview bar changes the number.
    follow(fn, changed) { where = fn; told = changed || null; },
    setGames(real) { games = count(real); },
  });
})(typeof window !== 'undefined' ? window : globalThis);
