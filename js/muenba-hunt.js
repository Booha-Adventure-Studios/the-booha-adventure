/* Walking in Muenba by ear. js/muenba.js moves everyone; this file is what Booha hears
   on the way, and what the dark lets him see.

   The hunt     The ghost Nuppi asked for calls from her room, with her own sound and now
                and then her voice. Louder near the path that leads to her, louder still in
                her room. Other ghosts have their own sounds, and a Jerk only breathes.
                Near a path, whatever waits behind it can be heard.
   Carrying     The band is gone. Booha's heart beats, faster when something is near.
   The dark     Rooms get darker the nearer she is. In hers there is no light left, and
                js/muenba.js goes on with the lantern (js/muenba-catch.js).
   Help         After a while without getting closer, the right path glows. A student who
                hears nothing (a muted iPad) can find her too.
   Everything beats together: pulse() is 1 on a beat and falls to 0; lanterns, paths and
   ghosts use it.

     MuenbaHunt.start(d)      d: what js/muenba.js knows (see there)
       .shade(canvas, x, y, width)  .dark()
       .pulse()  .beat()  .beating()  .listening()  .seen(g, x, y)  .glow(exit)  .state() */
(function (root) {
  'use strict';
  const document = root.document, Sound = root.MuenbaCatchSound, Music = root.MuenbaMusic;
  if (!document || !Sound || !Sound.cry) return;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), away = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const calm = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  // How dark a room is, by how many rooms away she is: her own is black.
  const DARK = [1, .9, .66, .38];
  const FAR = [1, .8, .64, .52, .44, .38, .34, .32], HELP_MS = 30000, DOOR = 205;
  let d = null, thumpAt = 0, nextThump = 0, near = 0, helpLeft = HELP_MS, lastFar = null, lastWho = null, turn = 0, last = 0, now = 0;
  let gloom = 0, wasOpen = false, soonFor = '', hole = null;
  let good = [], heard = null, known = { map: {}, target: null, at: 0, room: '' };
  const nextAt = { far: 0, here: 0, door: 0, wind: 0 };

  /* Rooms between here and there, for every room that can be reached. */
  function distances(to) {
    const rooms = d.rooms, far = { [to]: 0 }, line = [to];
    for (const id of line) for (const e of rooms[id].exits || []) if (!(e.to in far) && rooms[e.to]) { far[e.to] = far[id] + 1; line.push(e.to); }
    return far;
  }
  const side = (x, me) => clamp((x - me.x) / 420, -.9, .9);
  const story = id => root.MuenbaStories && root.MuenbaStories[id];

  function call(ghost, level, pan, voice) {
    const s = story(ghost.id);
    if (!s) return Sound.cry('breath', level * 1.1, pan);
    return (voice && Sound.calls(s, level, pan)) || Sound.cry(s, level, pan);
  }

  function listen(me) {
    const here = d.here(), { map, target } = known, g = d.ghost(), carrying = d.carrying();
    const room = target && Object.keys(map).find(id => map[id].id === target);
    good = [];
    // The one Nuppi asked for, somewhere else.
    if (room && room !== here) {
      const all = distances(room), far = all[here];
      if (target !== lastWho || lastFar === null || far < lastFar) helpLeft = HELP_MS;
      lastFar = far; lastWho = target;
      good = d.rooms[here].exits.filter(e => all[e.to] === far - 1);
      if (far <= 1 && soonFor !== target + d.level()) { soonFor = target + d.level(); d.soon(target); }
      const path = good.slice().sort((a, b) => away(a, me) - away(b, me))[0];
      if (path && now >= nextAt.far) {
        const close = clamp(1 - (away(path, me) - 40) / 480, 0, 1), level = FAR[Math.min(far, 7)] * (.35 + .95 * close) * (g ? .6 : 1);
        const long = call({ id: target }, level, side(path.x, me), turn++ % 3 === 1);
        heard = { what: 'far', far, level, pan: side(path.x, me) };
        nextAt.far = now + (long ? long * 1000 + 1500 : 700);
      }
    } else if (room) { lastFar = 0; lastWho = target; helpLeft = HELP_MS; }
    // Someone in this room.
    if (g && !g.screaming && now >= nextAt.here) {
      const level = clamp(1.12 - away(g, me) / 760, .22, 1);
      const long = call(g.ghost, level, side(g.x, me), g.ghost.id === target && turn++ % 3 === 1);
      heard = { what: 'here', who: g.ghost.id, level };
      nextAt.here = now + (long ? long * 1000 + 1100 : 600);
    }
    // Something behind the nearest path.
    near = g ? clamp(1.05 - away(g, me) / 720, 0, 1) : 0;
    const door = d.rooms[here].exits.filter(e => away(e, me) < DOOR).sort((a, b) => away(a, me) - away(b, me))[0], behind = door && map[door.to];
    if (behind && behind.id !== target) {
      const close = 1 - away(door, me) / DOOR;
      near = Math.max(near, .2 + .4 * close);
      if (now >= nextAt.door) {
        const long = carrying ? Sound.cry('breath', .35 + .6 * close, side(door.x, me) || .01) : call(behind, .2 + .5 * close, side(door.x, me));
        heard = { what: 'door', to: door.to, who: behind.id };
        nextAt.door = now + (long ? long * 1000 + 700 : 600);
      }
    }
    if (carrying && now >= nextAt.wind) { Sound.cry('wind', .3, Math.random() - .5); nextAt.wind = now + 7000 + Math.random() * 5000; }
  }

  function tick() {
    if (!d) return;
    now = root.performance.now();
    const dt = Math.min(200, now - last); last = now;
    const open = !document.hidden && d.open(), beats = !document.hidden && d.heart();
    if (open) {
      if (!d.hiding()) helpLeft -= dt * (Sound.awakeNow() ? 1 : 5);
      if (now > known.at || known.room !== d.here()) known = { map: d.map(), target: d.target(), at: now + 400, room: d.here() };      // both read the save
      listen(d.me());
      if (d.hiding()) near *= .3;
    } else { near = 0; good = []; if (wasOpen) { Sound.quiet(); nextAt.far = nextAt.here = nextAt.door = 0; } }
    wasOpen = open;
    if (open) { const deep = known.target && !d.carrying() && lastFar !== null && lastWho === known.target ? DARK[lastFar] || 0 : 0; gloom += (deep - gloom) * Math.min(1, dt / 260); }
    if (beats && now >= nextThump) {
      Sound.cry('thump', open ? .55 + .4 * near : .4, 0);
      thumpAt = now; nextThump = now + 1050 - 640 * near;
    }
    red.style.opacity = beats && open ? ((calm ? .4 : pulse()) * (.22 + .7 * near)).toFixed(2) : 0;
    const s = open && !d.carrying() && story(known.target), text = s ? s.ask[0] : '';
    if (hint.dataset.en !== text) { hint.dataset.en = text; hint.hidden = !text; if (text) { hint.firstChild.textContent = text; hint.lastChild.textContent = s.ask[1]; } }
  }

  /* The dark round Booha, drawn over the room: a small light goes with him. */
  function shade(c, x, y, w) {
    if (gloom < .02) return;
    if (!hole) { hole = document.createElement('canvas'); hole.width = hole.height = 512; const h = hole.getContext('2d'), r = h.createRadialGradient(256, 256, 0, 256, 256, 256); r.addColorStop(0, 'rgba(1,3,5,0)'); r.addColorStop(.035, 'rgba(1,3,5,.12)'); r.addColorStop(.1, 'rgba(1,3,5,.94)'); r.addColorStop(.14, 'rgb(1,3,5)'); h.fillStyle = r; h.fillRect(0, 0, 512, 512); }
    const size = w * (2.6 - .5 * gloom); c.save(); c.globalAlpha = Math.min(1, gloom * 1.02); c.drawImage(hole, x - size / 2, y - size / 2, size, size); c.restore();
  }

  /* On the beat of what is heard: the heart, or the band. */
  function beat() {
    if (d && d.heart()) return null;
    const b = Music && Music.beat ? Music.beat() : null;
    return Number.isFinite(b) ? b : null;
  }
  function pulse() {
    if (calm) return .35;
    if (d && d.heart()) return Math.exp(-(root.performance.now() - thumpAt) / 170);
    const b = beat();
    return b === null ? .35 : Math.exp(-(b % 1) * 3.6);
  }

  const red = document.createElement('div'), hint = document.createElement('div');
  red.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:60;pointer-events:none;opacity:0;will-change:opacity;background:radial-gradient(ellipse 72% 72% at 50% 50%,transparent 45%,rgba(120,6,18,.55) 82%,rgba(70,0,8,.9))';
  hint.id = 'muenba-hunt-hint'; hint.hidden = true; hint.append(document.createElement('b'), Object.assign(document.createElement('span'), { lang: 'ja' }));
  const style = document.createElement('style');
  style.textContent = `#muenba-hunt-hint{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 12px);transform:translateX(-50%);z-index:90;padding:7px 22px 8px;border:1px solid rgba(255,210,122,.5);border-radius:40px;background:rgba(6,10,8,.72);color:#fdf3dc;font:16px/1.3 Andika,Futura,'Hiragino Maru Gothic ProN','Noto Sans JP',sans-serif;text-align:center;white-space:nowrap;pointer-events:none}#muenba-hunt-hint[hidden]{display:none}#muenba-hunt-hint b{display:block;color:#ffd27a}#muenba-hunt-hint span{font-size:13px}`;

  root.MuenbaHunt = Object.freeze({
    start(next) { d = next; document.head.appendChild(style); document.body.append(red, hint); root.setInterval(tick, 60); },
    pulse, beat,
    listening: () => !!d && !!known.target && !d.carrying(),      // the band plays softer
    beating: () => !!d && d.heart() && Sound.has('thump'),
    // Ghosts come out of the dark as Booha gets near; an angry one is always seen.
    seen: (g, x, y) => (gloom > .5 && g.ghost && g.ghost.id === known.target ? 0 : g.screaming || g.chasing || g.teleporting ? 1 : clamp((470 - 130 * gloom - Math.hypot(g.x - x, g.y - y)) / 170, .06 * (1 - gloom), 1)),
    shade, dark: () => gloom,
    glow: exit => helpLeft <= 0 && good.some(e => e.to === exit.to),
    state: () => ({ dark: gloom, heard, near, helpLeft, good: good.map(e => e.to), beat: beat(), pulse: pulse() }),
  });
})(typeof window !== 'undefined' ? window : globalThis);
