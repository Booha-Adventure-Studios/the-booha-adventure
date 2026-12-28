/* The show when a ghost's energy is home: Booha and Nuppi dance, and every ghost found
   this week performs. One ghost, a solo; two, a duet; all five, the big one.

   js/muenba-music.js decides the parts (program) and where the music is (danceAt); this
   file draws them on one canvas. Every ghost moves the way its music goes:
     Tinkley jumps too soon and rings    Fuzzle stamps until the ground shakes
     Glimmer dances with her echoes      Nibsy pops up in the wrong place
     Twiddle turns round, and back
   The Jerks are the audience.

     MuenbaShow.play({ ghosts, booha, bg, jerk }) -> done     ghosts: this week's, newest last;
                                    booha: his dance pictures { img, contentScale, offsetX, offsetY }
     MuenbaShow.open()  .state() */
(function (root) {
  'use strict';
  const document = root.document, Music = root.MuenbaMusic;
  if (!document || !Music || !Music.program) return;
  const calm = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches), MOVE = calm ? .35 : 1;
  const TAU = Math.PI * 2, { sin, cos, abs, min, max, floor, PI } = Math, clamp = (v, a, b) => max(a, min(b, v)), ease = x => x * x * (3 - 2 * x);
  const HUE = { tinklet: '#ffd98a', fuzzle: '#ff9d7a', glimmer: '#a9f1ff', nibsy: '#a8f0b4', twiddle: '#c3b2ff' };
  const NUPPI = 'assets/img/wanderers/nuppi-2.webp', WAIT = 7000;
  const box = document.createElement('div'), canvas = document.createElement('canvas'), title = document.createElement('div');
  box.id = 'muenba-show'; box.hidden = true; box.setAttribute('role', 'img'); box.setAttribute('aria-label', 'The band is playing');
  title.className = 'ms-title'; title.append(document.createElement('b'), Object.assign(document.createElement('span'), { lang: 'ja' })); box.append(canvas, title);
  const g = canvas.getContext('2d');
  let on = false, W = 0, H = 0, S = 0, sets = {}, cast = [], sparks = [], rings = [], shake = 0, now = 0, view = 1, bar = 0, frames = 0;

  // A picture that does not come in time is left out: the show goes on.
  const image = src => new Promise(done => { const i = new Image(); root.setTimeout(() => done(null), 4000); i.onload = () => done(i); i.onerror = () => done(null); i.src = src; });
  function sheet(w, h, draw) { const c = document.createElement('canvas'); c.width = max(1, Math.round(w)); c.height = max(1, Math.round(h)); draw(c.getContext('2d'), c.width, c.height); return c; }
  // A ghost's picture is mostly empty: keep the ghost, at the size it is danced.
  const cut = (img, tint) => img && sheet(S * 1.5, S * 1.5, (c, w, h) => { const k = img.naturalWidth; c.drawImage(img, k * .2, k * .2, k * .6, k * .6, 0, 0, w, h); if (tint) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = tint; c.fillRect(0, 0, w, h); } });
  const glow = color => sheet(128, 128, c => { const r = c.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, color); r.addColorStop(.35, color + '66'); r.addColorStop(1, color + '00'); c.fillStyle = r; c.fillRect(0, 0, 128, 128); });
  // A soft cone: many thin ones laid over each other.
  const beam = color => sheet(256, 256, c => { const r = c.createLinearGradient(0, 0, 0, 256); r.addColorStop(0, color + '16'); r.addColorStop(1, color + '03'); c.fillStyle = r; for (let i = 1; i <= 12; i++) { const k = i / 12; c.beginPath(); c.moveTo(128 - 9 * k, 0); c.lineTo(128 + 9 * k, 0); c.lineTo(128 + 122 * k, 256); c.lineTo(128 - 122 * k, 256); c.fill(); } });

  async function build(o) {
    const w = root.innerWidth, h = root.innerHeight, dpr = min(root.devicePixelRatio || 1, 1.5, 1700 / max(w, h));
    W = canvas.width = Math.round(w * dpr); H = canvas.height = Math.round(h * dpr); S = min(H * .3, W * (H > W ? .36 : .24));
    const [bg, nuppi, jerk, ...faces] = await Promise.all([image(o.bg), image(NUPPI), o.jerk ? image(o.jerk) : null, ...o.ghosts.map(x => image(x.img))]);
    sets = {
      bg: sheet(W, H, c => {
        c.fillStyle = '#05070a'; c.fillRect(0, 0, W, H);
        if (bg) { const k = max(W / bg.naturalWidth, H / bg.naturalHeight); c.globalAlpha = .62; c.drawImage(bg, (W - bg.naturalWidth * k) / 2, (H - bg.naturalHeight * k) * .4, bg.naturalWidth * k, bg.naturalHeight * k); c.globalAlpha = 1; }
        const r = c.createRadialGradient(W / 2, H * .56, S * .6, W / 2, H * .56, max(W, H) * .68); r.addColorStop(0, 'rgba(8,6,22,.1)'); r.addColorStop(1, 'rgba(3,3,10,.94)'); c.fillStyle = r; c.fillRect(0, 0, W, H);
      }),
      shadow: sheet(128, 32, c => { const r = c.createRadialGradient(64, 16, 0, 64, 16, 16); r.addColorStop(0, 'rgba(0,0,0,.6)'); r.addColorStop(1, 'rgba(0,0,0,0)'); c.setTransform(4, 0, 0, 1, -192, 0); c.fillStyle = r; c.fillRect(48, 0, 32, 32); }),
      gold: glow('#ffd27a'), white: glow('#ffffff'), beams: {}, glows: {}, jerk: cut(jerk, 'rgba(6,7,14,.84)'),
      nuppi: nuppi && sheet(S * 1.05, S * 1.05 * nuppi.naturalHeight / nuppi.naturalWidth, (c, a, b) => c.drawImage(nuppi, 0, 0, a, b)),
      booha: o.booha.map(f => ({ img: f.img, k: f.contentScale, x: f.offsetX, y: f.offsetY })),
    };
    cast = o.ghosts.map((x, i) => { sets.glows[x.id] = glow(HUE[x.id] || '#ffffff'); sets.beams[x.id] = beam(HUE[x.id] || '#ffffff'); return { id: x.id, name: x.name, kana: x.kana, pic: cut(faces[i]), x: .5, y: .5, k: .1, a: 0, trail: [] }; });
    sets.beams.gold = beam('#ffe2a0');
    actors = { booha: { x: .4, y: .78, k: 1, a: 1 }, nuppi: { x: .6, y: .78, k: 1, a: 1 } };
  }
  let actors = {};

  /* ── little lights ── */
  function spark(x, y, n, color, o = {}) { if (calm) n = Math.ceil(n / 4); for (let i = 0; i < n && sparks.length < 260; i++) { const a = o.up ? -PI / 2 + (Math.random() - .5) * 1.5 : Math.random() * TAU, v = (.35 + Math.random() * .65) * (o.v || 1) * S * .034; sparks.push({ x, y, vx: cos(a) * v, vy: sin(a) * v, life: 1, fade: o.fade || .022, r: (o.r || 1) * S * (.012 + Math.random() * .02), color, note: o.note && Math.random() < .5 ? '♪♫'[floor(Math.random() * 2)] : '' }); } }
  const ring = (x, y, color, flat) => { if (rings.length < 24) rings.push({ x, y, r: S * .1, life: 1, color, flat }); };
  function lights(dt) {
    const f = dt * 60; g.save(); g.globalCompositeOperation = 'lighter';
    rings = rings.filter(r => (r.life -= .03 * f) > 0); rings.forEach(r => { r.r += S * .035 * f; g.globalAlpha = r.life * .8; g.strokeStyle = r.color; g.lineWidth = S * .025 * r.life; g.beginPath(); g.ellipse(r.x, r.y, r.r, r.flat ? r.r * .28 : r.r, 0, 0, TAU); g.stroke(); });
    sparks = sparks.filter(s => (s.life -= s.fade * f) > 0); g.textAlign = 'center';
    sparks.forEach(s => { s.x += s.vx * f; s.y += s.vy * f; s.vy += S * .0009 * f; s.vx *= Math.pow(.985, f); g.globalAlpha = min(1, s.life * 1.5); g.fillStyle = s.color; if (s.note) { g.font = `${s.r * 9}px sans-serif`; g.fillText(s.note, s.x, s.y); } else { g.beginPath(); g.arc(s.x, s.y, s.r, 0, TAU); g.fill(); } });
    g.restore();
  }

  /* ── how each one moves. b: the beat. big: 1 in its solo ── */
  const hop = b => abs(sin(b * PI));
  const STYLE = {
    tinklet(b, big) { const e = b + .16, up = Math.pow(hop(e), .7); return { y: -up * (.2 + .22 * big), rot: sin(e * PI) * .26, sy: 1 + (up - .5) * .12, hit: 0.84 }; },
    fuzzle(b, big) { const p = b % 1, down = Math.exp(-p * 7); return { y: -sin(min(1, p * 1.15) * PI) * (.14 + .2 * big), sx: 1 + down * .28, sy: 1 - down * .26, rot: (floor(b) % 2 ? 1 : -1) * .1, hit: 0 }; },
    glimmer(b, big) { return { x: sin(b * PI / 2) * (.16 + .3 * big), y: -.08 - hop(b / 2) * .1, rot: sin(b * PI / 2) * .14, echo: 3, hit: 0 }; },
    nibsy(b, big) { const n = floor(b), p = b % 1, put = k => [[0, 0], [.55, -.18], [-.5, .02], [.25, -.34], [-.3, -.22]][(k * 3) % 5]; const [x, y] = put(n), pop = min(1, p * 6), go = clamp((p - .86) * 8, 0, 1); return { x: x * (.35 + .75 * big), y: y * (.4 + .6 * big), sx: max(.2, (.3 + .7 * pop) * (1 - go)), sy: (1.5 - .5 * pop) * (1 + go * .25), rot: (n % 3 - 1) * .16, hit: 0 }; },
    twiddle(b, big) { const c = b % 8, t = c < 5 ? c : c < 7 ? 5 - (c - 5) * 1.5 : 2 - (c - 7) * 2; return { x: sin(t * PI * .8) * (.12 + .32 * big), y: -.1 - hop(b) * .06 - big * .06, sx: cos(t * PI * 1.0) * .92 + .08 * Math.sign(cos(t * PI) || 1), rot: sin(b * PI / 2) * .1, hit: 0 }; },
  };

  /* Where everyone belongs in each part: x, y of the feet, in screens; k: size; a: how bright. */
  const tall = () => H > W, SPREAD = [[.5], [.2, .8], [.17, .5, .83], [.12, .34, .66, .88], [.1, .29, .5, .71, .9]];
  function places(part, inside, beat) {
    const n = cast.length, to = {}, back = (SPREAD[n - 1] || []).map((x, i) => ({ x, y: (tall() ? .5 : .56) - (abs(x - .5) < .2 ? .05 : 0), k: .8, a: 1 })), what = part.what, u = inside / part.bars;
    let b = { x: tall() ? .32 : .41, y: .8, k: 1.05 }, p = { x: tall() ? .68 : .59, y: .8, k: 1.05 };
    cast.forEach((c, i) => { to[c.id] = back[i]; });
    if (what === 'enter') { cast.forEach((c, i) => { to[c.id] = i === n - 1 ? { x: .5, y: .46, k: .5, a: inside > .55 ? 1 : 0, now: inside < .55 } : { ...back[i], a: inside > .3 + i * .1 ? 1 : 0 }; }); }
    if (what === 'solo') {
      cast.forEach((c, i) => { to[c.id] = c.id === part.who ? { x: .5, y: .84, k: 1.3, a: 1 } : { ...back[i], y: back[i].y - .03, k: .66, a: .5 }; });
      b = { x: tall() ? .16 : .17, y: .86, k: .85 }; p = { x: tall() ? .84 : .83, y: .86, k: .85 };
    }
    if (what === 'duo' || what === 'together') { const a = beat * PI / 4; b.x = .5 - cos(a) * (tall() ? .2 : .11); p.x = .5 + cos(a) * (tall() ? .2 : .11); b.y = .8 + sin(a) * .045; p.y = .8 - sin(a) * .045; b.k += sin(a) * .1; p.k -= sin(a) * .1; }
    if (what === 'together' && n === 2) cast.forEach((c, i) => { const a = beat * PI / 8 + i * PI; to[c.id] = { x: .5 + cos(a) * .32, y: .58 + sin(a) * .1, k: .95 + sin(a) * .15, a: 1 }; });
    if (what === 'together' && n > 2) cast.forEach((c, i) => { to[c.id] = { ...back[i], x: back[i].x + sin(beat * PI / 4) * .05, k: .95 }; });
    if (what === 'circle') { const all = [...cast.map(c => c.id)]; all.forEach((id, i) => { const a = beat * PI / 8 + i / all.length * TAU; to[id] = { x: .5 + cos(a) * (tall() ? .36 : .33), y: .62 + sin(a) * .17, k: .85 + sin(a) * .22, a: 1 }; }); b = { x: .5 - cos(beat * PI / 2) * .07, y: .68, k: .95 }; p = { x: .5 + cos(beat * PI / 2) * .07, y: .68, k: .95 }; }
    if (what === 'wave') cast.forEach((c, i) => { to[c.id] = { x: .1 + i * .2, y: .56 - max(0, sin(beat * PI / 2 - i * .9)) * .14, k: .95, a: 1 }; });
    if (what === 'fly') cast.forEach((c, i) => { const a = beat * PI / 4 + i * TAU / 5; to[c.id] = { x: .5 + sin(a) * .42, y: .48 + sin(a * 2) * .13, k: .75 + cos(a) * .2, a: 1, trail: true }; });
    if (what === 'epic') { cast.forEach((c, i) => { const s = [[.12, .76], [.29, .6], [.5, .53], [.71, .6], [.88, .76]][i]; to[c.id] = { x: s[0], y: s[1], k: i === 2 ? 1.1 : 1, a: 1 }; }); b.k = p.k = 1.2; const a = beat * PI / 2; b.x = .5 - cos(a) * (tall() ? .16 : .09); p.x = .5 + cos(a) * (tall() ? .16 : .09); b.y = p.y = .84; }
    if (what === 'bow') { cast.forEach((c, i) => { to[c.id] = { ...back[i], y: back[i].y + .03, k: .95, a: 1 }; }); }
    return { to, b, p, u };
  }

  function put(pic, x, y, w, h, m) {      // stands on its feet at x, y
    g.save(); g.translate(x + (m.x || 0) * S, y + (m.y || 0) * S); g.rotate((m.rot || 0) * MOVE); g.scale(m.sx === undefined ? 1 : m.sx, m.sy === undefined ? 1 : m.sy); g.drawImage(pic, -w / 2, -h, w, h); g.restore();
  }
  const shade = (x, y, w, lift) => { g.globalAlpha = .7 * max(.2, 1 - lift * 1.6); g.drawImage(sets.shadow, x - w / 2, y - w * .12, w, w * .24); g.globalAlpha = 1; };

  function draw(part, inside, dt) {
    const beat = bar * 4, onBeat = Math.exp(-(beat % 1) * 4), n = cast.length, epic = part.what === 'epic', bow = part.what === 'bow', struck = floor(beat) !== floor(lastBeat);
    const { to, b, p } = places(part, inside, beat), near = 1 - Math.exp(-dt * 9), solo = part.what === 'solo' && cast.find(c => c.id === part.who);
    const zoom = 1 + (epic ? .05 + onBeat * .025 : solo ? .03 : 0) * MOVE; view += (zoom - view) * near; shake *= Math.exp(-dt * 9);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(sets.bg, 0, 0);
    g.setTransform(view, 0, 0, view, W / 2 * (1 - view) + sin(now * 71) * shake * MOVE, H * .6 * (1 - view) + cos(now * 83) * shake * MOVE);

    // spotlights
    g.globalCompositeOperation = 'lighter';
    const beams = solo ? [[.5, solo.id, 0, 1], [.17, 'gold', .1, .5], [.83, 'gold', -.1, .5]] : [[.3, 'gold', sin(beat * PI / 8) * .28, .75], [.7, 'gold', -sin(beat * PI / 8) * .28, .75], ...(n > 1 || epic ? cast.map((c, i) => [(i + .5) / n, c.id, sin(beat * PI / 8 + i) * .4, epic ? .9 : .4]) : [])];
    beams.forEach(([x, color, a, k]) => { g.save(); g.globalAlpha = k * (part.what === 'enter' ? clamp(inside * 1.4 - .2, 0, 1) : .55 + .45 * onBeat); g.translate(x * W, -H * .06); g.rotate(a); g.drawImage(sets.beams[color], -S * .95, 0, S * 1.9, H * 1.05); g.restore(); });
    g.globalAlpha = .4 + .25 * onBeat; g.drawImage(sets.gold, W / 2 - S * 2, H * .8 - S * .4, S * 4, S * .9);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;

    // the ghosts, farthest first
    cast.forEach(c => { const t = to[c.id], q = t.now ? 1 : near; c.x += (t.x - c.x) * q; c.y += (t.y - c.y) * q; c.k += (t.k - c.k) * q; c.a += (t.a - c.a) * (t.now ? 1 : near); });
    const order = [...cast.map(c => ({ z: c.y, c })), { z: b.y, who: 'booha' }, { z: p.y, who: 'nuppi' }].sort((l, r) => l.z - r.z);
    order.forEach(({ c, who }) => {
      if (who) { lead(who, who === 'booha' ? b : p, beat, near, part, onBeat, struck); return; }
      if (c.a < .02 || !c.pic) return;
      const big = c === solo ? 1 : 0, style = STYLE[c.id] || STYLE.fuzzle, amount = bow ? 0 : part.what === 'enter' ? .3 : 1, m = style(beat, big), x = c.x * W, y = c.y * H, h = S * 1.5 * c.k, foot = h * .115;
      ['x', 'y'].forEach(k => { m[k] = (m[k] || 0) * amount * MOVE * c.k; }); if (bow || calm) m.sx = m.sy = 1; if (bow) { const d = ease(clamp(sin(clamp((inside - .42) / .45, 0, 1) * PI) * 1.4, 0, 1)); m.sy = 1 - d * .3; m.rot = d * .12; }
      shade(x + m.x * S, y, h * .42, -m.y);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = c.a * (.24 + .3 * onBeat + .2 * big); g.drawImage(sets.glows[c.id], x + m.x * S - h * .6, y - h * .95 + m.y * S, h * 1.2, h * 1.2); g.globalCompositeOperation = 'source-over';
      if (to[c.id].trail) { c.trail.unshift([x, y]); c.trail.length = min(c.trail.length, 14); for (let i = 12; i > 0; i -= 4) if (c.trail[i]) { g.globalAlpha = .3 * (1 - i / 16); put(c.pic, c.trail[i][0], c.trail[i][1] + foot, h, h, m); } } else c.trail.length = 0;
      if (m.echo && !bow) for (let i = m.echo; i > 0; i--) { g.globalAlpha = c.a * .5 * Math.pow(.6, i); const e = style(beat - i * .32, big); put(c.pic, x + (big ? sin(i * 2.4) * S * .24 * i / 2 : 0), y + foot, h, h, { ...e, x: e.x * amount * c.k * MOVE, y: e.y * amount * c.k * MOVE }); }
      g.globalAlpha = c.a; put(c.pic, x, y + foot, h, h, m);
      if (struck && c.a > .6 && !bow) { const X = x + m.x * S, Y = y - h * .4; if (big) { spark(X, Y, 9, HUE[c.id], { up: true, note: true, v: 1.5, r: 1.4 }); ring(X, c.id === 'fuzzle' ? y : Y, HUE[c.id], c.id === 'fuzzle'); if (c.id === 'fuzzle') shake = S * .05; } else if (epic || part.what === 'fly') spark(X, Y, 3, HUE[c.id], { v: 1.1 }); }
    });
    if (part.what === 'enter') gift(inside);
    if (epic && struck) { const x = W * (.12 + Math.random() * .76), y = H * (.1 + Math.random() * .24), color = Object.values(HUE)[floor(Math.random() * 5)]; spark(x, y, 34, color, { v: 2.1, fade: .014, r: 1.2 }); ring(x, y, color); if (floor(beat) % 4 === 0) shake = S * .06; }
    if (bow && struck) for (let i = 0; i < 4; i++) spark(W * Math.random(), H * .1, 6, Object.values(HUE)[floor(Math.random() * 5)], { fade: .009, v: .7 });
    lights(dt); audience(beat, n, epic || bow);
    lastBeat = beat;
  }
  let lastBeat = 0;

  // Booha and Nuppi: a new step every bar, and Nuppi answers Booha.
  function lead(who, t, beat, near, part, onBeat, struck) {
    const a = actors[who]; a.x += (t.x - a.x) * near; a.y += (t.y - a.y) * near; a.k += (t.k - a.k) * near;
    const bow = part.what === 'bow', me = who === 'booha', b = me ? beat : beat + 1, step = (floor(beat / 4) + (me ? 0 : 1)) % 4, up = hop(b), q = b % 4, m = { sx: 1, sy: 1, x: 0, y: 0, rot: 0 };
    if (bow) { const d = ease(clamp(sin(clamp((bar % 1 - .42) / .45, 0, 1) * PI) * 1.4, 0, 1)); m.sy = 1 - d * .28; m.rot = (me ? 1 : -1) * d * .16; }
    else if (step === 0) { m.x = sin(b * PI / 2) * .16; m.y = -up * .09; m.rot = sin(b * PI / 2) * .2; }                                       // side to side
    else if (step === 1) { m.y = -up * .26; m.sy = .9 + up * .16; m.sx = 1.08 - up * .12; m.rot = sin(b * PI) * .1; }                          // jumps
    else if (step === 2) { const s = ease(clamp(q < 2 ? q / 2 : (q - 2) / 2, 0, 1)) * TAU * (q < 2 ? 1 : -1); m.sx = cos(s); m.y = -.06 - up * .06; if (abs(m.sx) < .12) m.sx = .12; }      // turns, and back
    else { const k = floor(b * 2) % 2 ? 1 : -1; m.rot = k * .17; m.y = -abs(sin(b * TAU)) * .07; m.x = k * .04; }                              // quick little steps
    if (part.what === 'solo') { m.x *= .4; m.y *= .7; }
    if (part.what === 'epic') { m.y -= up * .12; }
    ['x', 'y'].forEach(k => { m[k] *= MOVE; }); if (calm) m.sx = 1;
    const x = a.x * W, y = a.y * H;
    shade(x + m.x * S, y, S * .62 * a.k, -m.y);
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = .3 + .25 * onBeat; g.drawImage(sets.gold, x - S * .7, y - S * 1.15 + m.y * S, S * 1.4, S * 1.4); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    if (me) {
      const f = sets.booha[bow ? 0 : part.what === 'solo' ? floor(beat) % 2 * 2 : step === 1 ? 0 : floor(beat) % 3], i = f && f.img;
      if (i && i.naturalWidth) { const w = S * .92 * a.k, h = w * i.naturalHeight / i.naturalWidth; put(i, x, y + h * .12, w, h, m); }
    } else if (sets.nuppi) { const h = S * 1.32 * a.k; put(sets.nuppi, x, y + h * .06, h * sets.nuppi.width / sets.nuppi.height, h, m); }
    if (struck && !bow && step === 1) spark(x, y - S * .1, 3, '#ffd27a', { up: true, v: .8 });
  }

  // The three orbs go from Booha to Nuppi, and the newest ghost comes out of their light.
  function gift(u) {
    const a = actors.booha, z = actors.nuppi, c = cast[cast.length - 1]; g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) { const t = ease(clamp((u - .04 - i * .06) / .34, 0, 1)), r = ease(clamp((u - .42) / .13, 0, 1)); if (u > .58) continue; const x0 = a.x + (z.x - a.x) * t, y0 = .62 - sin(t * PI) * .16 - i * .035, x = (x0 + (.5 - x0) * r) * W, y = (y0 + (.36 - y0) * r) * H; g.globalAlpha = 1; g.drawImage(sets.gold, x - S * .24, y - S * .24, S * .48, S * .48); g.drawImage(sets.white, x - S * .09, y - S * .09, S * .18, S * .18); }
    if (u > .55 && u < .8) { g.globalAlpha = (1 - (u - .55) * 4) * .9; const r = S * (1 + (u - .55) * 9); g.drawImage(sets.white, W / 2 - r, H * .36 - r, r * 2, r * 2); }
    g.restore();
    if (u > .55 && !c.born) { c.born = true; spark(W / 2, H * .36, 40, HUE[c.id] || '#fff', { v: 2.2, note: true }); ring(W / 2, H * .36, HUE[c.id] || '#fff'); }
  }

  // The Jerks watch. They like it, but they would never say so.
  function audience(beat, n, wild) {
    if (!sets.jerk) return;
    const many = tall() ? 5 : 9, size = S * .95;
    for (let i = 0; i < many; i++) { const x = (i + .5 + (i % 2 ? .12 : -.1)) / many * W, up = wild ? hop(beat + i * .13) * .2 : max(0, sin(beat * PI / 2 + i * 1.7)) * .04 * n; g.save(); g.translate(x, H + size * .5 - up * S * MOVE); g.rotate(sin(beat * PI / 2 + i) * .07 * MOVE); g.drawImage(sets.jerk, -size / 2, -size, size, size); g.restore(); if (n > 2 || wild) { g.globalCompositeOperation = 'lighter'; const c = cast[i % n]; g.globalAlpha = .75; const r = S * .13, X = x + sin(beat * PI / 2 + i) * S * .09; g.drawImage(sets.glows[c.id], X - r, H - S * .47 - up * S - r, r * 2, r * 2); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; } }
  }

  const ENDS = { 1: ['The band begins!', 'バンドの はじまり！'], 5: ['The band is back together!', 'バンドの なかまが ぜんいん そろった！'] };
  let said = '';
  function say(en, jp) { const key = en || ''; if (said === key) return; said = key; title.classList.remove('on'); if (!en) return; title.firstChild.textContent = en; title.lastChild.textContent = jp || ''; void title.offsetWidth; title.classList.add('on'); }

  async function play(o) {
    if (on || !o.ghosts.length) return;
    on = true; sparks = []; rings = []; shake = 0; view = 1; bar = 0; lastBeat = 0; said = ''; frames = 0; title.classList.remove('on');
    if (!box.isConnected) { document.head.appendChild(style); document.body.appendChild(box); }
    box.classList.remove('out'); box.hidden = false;
    try { await build(o); } catch (e) { console.warn('[Muenba] No show:', e); }
    const parts = Music.program(), whole = parts.reduce((sum, x) => sum + x.bars, 0), born = root.performance.now(); let last = born, silent = born, started = false, heardAt = -1, movedAt = born, shown = 0;
    await new Promise(done => {
      let turns = 0, before = 0;
      function frame(t) {
        const dt = clamp((t - last) / 1000, 0, .1); last = t; now = t / 1000;
        if (document.hidden) { root.setTimeout(() => frame(root.performance.now()), 400); return; }
        // The music leads. Without any (not ready, not allowed, or standing still) the show goes
        // on by the clock, and whatever happens it ends.
        let at = Music.danceAt(); shown += dt * 1000;
        if (at !== heardAt) { heardAt = at; movedAt = t; } else if (at !== null && t - movedAt > 350) at = null;
        if (shown > whole * Music.BAR_MS + WAIT + 4000) { done(); return; }
        if (at !== null) { if (started && at < before - whole / 2) turns += 1; before = at; const heard = at + turns * whole; started = true; silent = t; bar = abs(heard - bar) > .4 ? heard : bar + dt * 1000 / Music.BAR_MS + (heard - bar) * .08; }
        else if (started || heardAt !== null || t - silent > WAIT) bar += dt * 1000 / Music.BAR_MS;
        if (bar >= whole - .02) { done(); return; }
        const part = Music.partAt(parts, bar), inside = bar - part.from, who = part.what === 'solo' && cast.find(c => c.id === part.who);
        try { draw(part, inside, dt); frames++; } catch (e) { console.warn('[Muenba] The show stopped:', e); done(); return; }
        if (who) say(`${who.name}!`, who.kana); else if (part.what === 'bow') say(...(ENDS[cast.length] || ['The band is growing!', 'バンドの なかまが ふえたよ！'])); else say('');
        root.requestAnimationFrame(frame);
      }
      root.requestAnimationFrame(frame);
    });
    box.classList.add('out');
    root.setTimeout(() => { box.hidden = true; on = false; sets = {}; canvas.width = canvas.height = 1; }, 700);
  }

  const style = document.createElement('style');
  style.textContent = `
@font-face{font-family:'Muenba Title';font-weight:900;font-display:swap;src:url('assets/fonts/cinzel-900.woff2') format('woff2')}
#muenba-show{position:fixed;top:0;right:0;bottom:0;left:0;z-index:218;background:#05070a;overflow:hidden;opacity:1;transition:opacity .65s}#muenba-show[hidden]{display:none}#muenba-show.out{opacity:0}
#muenba-show canvas{display:block;width:100%;height:100%}
.ms-title{position:absolute;left:4vw;right:4vw;top:calc(env(safe-area-inset-top,0px) + 2.5vh);text-align:center;opacity:0;pointer-events:none;color:#ffd27a;text-shadow:0 3px 14px #000,0 0 40px rgba(255,190,90,.5)}
.ms-title b{display:block;font:900 clamp(28px,min(6.4vw,9vh),96px)/1.08 'Muenba Title',Georgia,serif}.ms-title span{font:700 clamp(15px,min(2.4vw,3.6vh),32px)/1.4 'Hiragino Maru Gothic ProN','Noto Sans JP',sans-serif;color:#fdf3dc}
.ms-title.on{opacity:1;animation:ms-in .42s cubic-bezier(.2,1.6,.5,1)}@keyframes ms-in{from{opacity:0;transform:scale(.4)}}
@media(prefers-reduced-motion:reduce){.ms-title.on{animation:none}}`;
  root.MuenbaShow = Object.freeze({ play, open: () => on, state: () => ({ on, bar, frames, part: on ? Music.partAt(Music.program(), bar) : null }) });
})(typeof window !== 'undefined' ? window : globalThis);
