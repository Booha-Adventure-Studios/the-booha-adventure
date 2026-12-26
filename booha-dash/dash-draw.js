/* Booha Dash: all the drawing. Antiques are transparent sprites; the shapes
   are fallbacks while the artwork loads or if an image is missing.

   Talks to: dash-main.js, which calls resize(), event() and draw(run). */
(function (root) {
  'use strict';

  const ART = {
    teethClosed: 'art/teeth-closed.webp', teethOpen: 'art/teeth-open.webp',
    root: 'art/root.webp', grave: 'art/grave.webp', clock: 'art/clock.webp',
    cases: 'art/cases.webp', umbrella: 'art/umbrella.webp', teapot: 'art/teapot.webp',
    door: 'art/door.webp', candle: 'art/candle.webp', lantern: 'art/lantern.webp',
    shadow: 'art/shadow.webp', farScene: 'art/far-scene.webp', trees: 'art/trees.webp'
  };
  // How tall each sprite stands, in world units (its bump box is in
  // dash-course.js and is a little smaller, so near misses feel fair), the
  // glow that lifts it off the forest, and how far to lower it.
  const LOOKS = {
    teethClosed: [66, '#ff8a4a'], teethOpen: [66, '#ff8a4a'],
    root: [56, '#ff8a4a'], grave: [70, '#ff8a4a'],
    clock: [182, '#ff8a4a'], cases: [172, '#ff8a4a'],
    umbrella: [84, '#ff6f8f', 14], teapot: [64, '#ff6f8f', 5],
    candle: [60, '#7dffa0', 6], lantern: [70, '#ffd35c', 8],
    door: [278, null], shadow: [470, '#e0202c']
  };
  const DENSITY = 2.2;           // prepared pixels per world unit
  const GLOW = 16;               // room around a sprite for its glow, in world units
  const BOOHA = '../assets/invaders/booha-invad-1.webp';
  const GHOSTS = ['green', 'purple', 'blue', 'pink'].map(c => `../assets/invaders/${c}-boo.webp`);
  const BOOHA_SAD = '../assets/feed/boo-sad.webp';

  // Night colors for each doorway: sky top, sky bottom, light.
  const MOODS = {
    run:    ['#0d1230', '#34385f', '#ffd9a0'],
    flip:   ['#2a0b3d', '#6a2c74', '#ff9df0'],
    giant:  ['#35100c', '#7d3a1d', '#ffc266'],
    float:  ['#052a33', '#1c6a6c', '#9dffe4'],
    five:   ['#141a4a', '#4b46a0', '#c9d4ff'],
    shadow: ['#0a0306', '#4a0f1a', '#ff8a7a']
  };
  const MAX_BITS = 130;
  const POP = '"Booha Pop","Booha Pop JP",system-ui,sans-serif';   // theme/arcade-menu.css

  function image(src) { const i = new Image(); i.decoding = 'async'; i.src = src; return i; }
  const ready = i => !!(i && i.complete && i.naturalWidth);
  const mix = (a, b, k) => {
    const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
    const x = p(a), y = p(b);
    return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('');
  };

  function createView(canvas, engine) {
    const ctx = canvas.getContext('2d', { alpha: false });
    const UNITS = engine.UNITS, LANE = engine.LANE;
    const pics = {};
    const cuts = {};           // sprites at playing size, with their glow
    const skies = {};          // the far scene in each doorway's colors
    let woods = null;          // the near trees, darkened
    Object.keys(ART).forEach(k => {
      const pic = pics[k] = new Image();
      pic.onload = () => {     // prepared once on arrival, never during a jump
        if (LOOKS[k]) cuts[k] = prepare(pic, LOOKS[k]);
        if (k === 'farScene') Object.keys(MOODS).forEach(m => { skies[m] = paintSky(pic, m); });
        if (k === 'trees') woods = darken(pic);
      };
      pic.src = ART[k];
    });
    const booha = image(BOOHA), sad = image(BOOHA_SAD), ghosts = GHOSTS.map(image);
    const calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    let view = { w: 900, h: 600, scale: 1, px: 230, ground: 500 };
    let layers = null;
    let bits = [];             // sparks, splinters and smoke
    let words = [];            // points that float up
    let trail = [];            // where Booha has been (for the four ghosts)
    let skyNow = null, skyBefore = null, skyFade = 1;
    let shake = 0, squash = 0, spin = 0, flip = 0, size = 1, mood = MOODS.run.slice(), title = null, sadFor = 0, ouch = 0;

    /* ── Pictures made ready once, so each frame only copies them ───── */
    function prepare(pic, [height, glow]) {
      const pad = glow ? GLOW : 0;
      const width = height * pic.naturalWidth / pic.naturalHeight;
      const c = document.createElement('canvas');
      c.width = Math.ceil((width + pad * 2) * DENSITY); c.height = Math.ceil((height + pad * 2) * DENSITY);
      const g = c.getContext('2d');
      g.scale(DENSITY, DENSITY);
      if (glow) {
        g.shadowColor = glow;
        [[13, 1], [5, 2]].forEach(([blur, times]) => {
          g.shadowBlur = blur * DENSITY;
          for (let i = 0; i < times; i++) g.drawImage(pic, pad, pad, width, height);
        });
        g.shadowBlur = 0; g.shadowColor = 'transparent';
      }
      g.drawImage(pic, pad, pad, width, height);
      return { c, pad, width, height };
    }
    // The far scene, joined to itself with a soft overlap and dyed for a doorway.
    function paintSky(pic, mode) {
      const w = 768, h = 512, lap = 170;
      const c = document.createElement('canvas');
      c.width = w - lap; c.height = h;
      const g = c.getContext('2d');
      const edge = document.createElement('canvas');
      edge.width = lap; edge.height = h;
      const e = edge.getContext('2d');
      e.drawImage(pic, -(w - lap), 0, w, h);
      const fade = e.createLinearGradient(0, 0, lap, 0);
      fade.addColorStop(0, '#000'); fade.addColorStop(1, 'rgba(0,0,0,0)');
      e.globalCompositeOperation = 'destination-in'; e.fillStyle = fade; e.fillRect(0, 0, lap, h);
      g.drawImage(pic, 0, 0, w, h);
      g.drawImage(edge, 0, 0);
      if (mode !== 'run') {
        g.globalCompositeOperation = 'color'; g.globalAlpha = 0.86; g.fillStyle = MOODS[mode][1]; g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = 'screen'; g.globalAlpha = mode === 'shadow' ? 0.2 : 0.34; g.fillRect(0, 0, w, h);
      }
      return c;
    }
    // Scenery stays dark and blue; only things that matter are bright.
    function darken(pic) {
      const c = document.createElement('canvas');
      c.width = 1170; c.height = 780;
      const g = c.getContext('2d');
      g.drawImage(pic, 0, 0, c.width, c.height);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(9,10,28,.66)'; g.fillRect(0, 0, c.width, c.height);
      return c;
    }

    function resize() {
      const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);   // older iPads stay smooth
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      const scale = Math.min(h / 600, w / 700);
      const vh = h / scale, vw = w / scale;
      view = { w: vw, h: vh, scale: scale * dpr, px: Math.min(260, vw * 0.24), ground: vh - 84 - Math.max(0, vh - 600) * 0.36 };
      layers = makeLayers();
    }

    /* ── The forest, drawn once into strips that repeat ─────────────── */
    function strip(w, h, paint) {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      paint(c.getContext('2d'), w, h);
      return c;
    }
    function makeLayers() {
      let n = 7;
      const r = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
      const H = 520;
      function tree(g, x, base, height, color) {
        g.strokeStyle = color; g.lineCap = 'round';
        const lean = (r() - 0.5) * 40;
        g.lineWidth = height / 13;
        g.beginPath(); g.moveTo(x, base + 6); g.quadraticCurveTo(x - lean, base - height * 0.5, x + lean, base - height); g.stroke();
        for (let i = 0; i < 6; i++) {
          const up = 0.38 + i * 0.11, side = i % 2 ? 1 : -1, reach = height * (0.34 - i * 0.03);
          const sx = x + lean * (up - 0.4), sy = base - height * up;
          g.lineWidth = Math.max(1.5, height / 38 - i * 0.5);
          g.beginPath(); g.moveTo(sx, sy);
          g.quadraticCurveTo(sx + side * reach * 0.6, sy - 6, sx + side * reach, sy - reach * 0.5);
          g.lineTo(sx + side * reach * 1.1, sy - reach * 0.85); g.stroke();
        }
      }
      return {
        far: strip(1024, H, (g, w) => { for (let i = 0; i < 13; i++) tree(g, 40 + i * 76 + r() * 24, H, 230 + r() * 150, 'rgba(12,14,36,.42)'); }),
        near: strip(1280, H, (g, w) => {
          for (let i = 0; i < 6; i++) tree(g, 110 + i * 205 + r() * 50, H, 380 + r() * 110, 'rgba(7,8,22,.86)');
          // antiques lost in the wood: a lamp post, a frame, a hanging chandelier
          g.strokeStyle = 'rgba(7,8,22,.95)'; g.lineWidth = 6;
          g.beginPath(); g.moveTo(215, H); g.lineTo(215, H - 190); g.stroke();
          g.fillStyle = 'rgba(255,200,120,.16)'; g.beginPath(); g.arc(215, H - 205, 62, 0, 7); g.fill();
          g.fillStyle = 'rgba(255,214,150,.85)'; g.beginPath(); g.arc(215, H - 205, 11, 0, 7); g.fill();
          g.strokeStyle = 'rgba(150,110,70,.7)'; g.lineWidth = 7; g.strokeRect(610, H - 150, 74, 96);
          g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(612, H - 148, 70, 92);
          g.fillStyle = 'rgba(255,240,200,.75)'; [632, 660].forEach(x => { g.beginPath(); g.arc(x, H - 108, 4, 0, 7); g.fill(); });
          g.strokeStyle = 'rgba(160,125,80,.7)'; g.lineWidth = 3;
          g.beginPath(); g.moveTo(1010, 0); g.lineTo(1010, 120); g.moveTo(965, 128); g.quadraticCurveTo(1010, 165, 1055, 128); g.stroke();
          [965, 1010, 1055].forEach(x => { g.fillStyle = 'rgba(255,200,120,.14)'; g.beginPath(); g.arc(x, 116, 26, 0, 7); g.fill(); g.fillStyle = 'rgba(255,220,160,.9)'; g.beginPath(); g.arc(x, 118, 5, 0, 7); g.fill(); });
        }),
        fog: strip(512, 120, (g, w, h) => {
          [0, w].forEach(off => [[90, 70, 120], [250, 60, 150], [430, 74, 110]].forEach(([x, y, rad]) => {
            [-w, 0].forEach(o => {
              const cx = x + off + o, grd = g.createRadialGradient(cx, y, 0, cx, y, rad);
              grd.addColorStop(0, 'rgba(200,210,255,.13)'); grd.addColorStop(1, 'rgba(200,210,255,0)');
              g.fillStyle = grd; g.fillRect(0, 0, w, h);
            });
          }));
          // Feather the top and bottom of the fog strip so it blends into
          // the photographed forest without a visible horizontal seam.
          const feather = g.createLinearGradient(0, 0, 0, h);
          feather.addColorStop(0, 'rgba(0,0,0,0)');
          feather.addColorStop(0.32, 'rgba(0,0,0,1)');
          feather.addColorStop(0.78, 'rgba(0,0,0,1)');
          feather.addColorStop(1, 'rgba(0,0,0,0)');
          g.globalCompositeOperation = 'destination-in';
          g.fillStyle = feather; g.fillRect(0, 0, w, h);
        })
      };
    }
    // Already joins up with itself, so it repeats without a mirror.
    function sky2(pic, travel) {
      const h = view.h, w = h * pic.width / pic.height;
      for (let x = -((travel * 0.06) % w + w) % w; x < view.w; x += w) ctx.drawImage(pic, x, 0, w + 1, h);
    }
    // Every other copy is mirrored, so any picture joins up with itself.
    // sheer: a see-through picture must not overlap itself, or a line shows.
    function repeat(pic, w, h, shift, y, sheer) {
      let i = Math.floor(shift / w);
      const snap = v => Math.round(v * view.scale) / view.scale;
      for (let x = i * w - shift; x < view.w; x += w, i++) {
        const from = snap(x), wide = snap(x + w) - from + (sheer ? 0 : 1);
        if (i % 2) { ctx.save(); ctx.translate(from + (sheer ? wide : w), y); ctx.scale(-1, 1); ctx.drawImage(pic, 0, 0, wide, h); ctx.restore(); }
        else ctx.drawImage(pic, from, y, wide, h);
      }
    }

    /* ── Small lively things ─────────────────────────────────────────── */
    function burst(x, y, n, colors, power, kind) {
      for (let i = 0; i < n && bits.length < MAX_BITS; i++) {
        const a = Math.random() * 6.283, v = (0.3 + Math.random()) * power;
        bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.4, r: 3 + Math.random() * 6, a: Math.random() * 6, life: 1, fade: 1.1 + Math.random(), color: colors[i % colors.length], kind: kind || 'spark' });
      }
    }
    function word(text, x, y, color, big) {
      if (words.length > 6) words.shift();
      words.push({ text, x, y, color, big, life: 1 });
    }
    // Where something in the lane is on the screen. up = height off Booha's floor.
    const laneX = (b, s) => view.px + (b - s.beat) * UNITS;
    const laneY = (up, over) => over ? view.ground - LANE + up : view.ground - up;

    function event(e, s) {
      const over = s.mode === 'flip';
      const y = laneY(s.y + 26, over);
      const x = view.px;
      if (e.type === 'jump') { squash = -0.34; if (e.n === 2) { spin = 1; burst(x, y, 9, ['#fff3c4', '#ffd27a'], 160); } }
      if (e.type === 'land') { squash = 0.42; burst(x, laneY(2, over), 4, ['#b9a58a'], 80, 'smoke'); }
      if (e.type === 'clear') { word('+' + 100 * s.mult, x + 30, y - 60, '#ffe7a8', false); }
      if (e.type === 'wisp') burst(x + 14, laneY(e.o.y + 12, over), 4, ['#d9fff2', '#8ff0d2'], 90);
      if (e.type === 'smash') {
        burst(laneX(e.o.b, s), laneY((e.o.c || e.o.y + e.o.h / 2), over), 12, ['#c58b4e', '#7d4f2a', '#ffe0a0', '#e9dccb'], 380, 'chip');
        shake = Math.max(shake, 9);
      }
      if (e.type === 'stomp') { shake = 20; burst(x + 60, laneY(6, false), 12, ['#b9a58a', '#8f7b63'], 300, 'smoke'); }
      if (e.type === 'hurt') { shake = 17; sadFor = 1; ouch = 1; burst(x, y, 16, ['#ff8a7a', '#ffd0c4', '#fff'], 300); }
      if (e.type === 'candle') { burst(x, y, 18, ['#9dffb8', '#e6ffd9'], 220); word('+ENERGY', x + 20, y - 70, '#a8ffc0', true); }
      if (e.type === 'blast') { burst(x, y, 26, ['#ffd27a', '#fff3c4', '#ff9d5c'], 340); word('BLAST!', x + 30, y - 80, '#ffd27a', true); }
      if (e.type === 'mult') word('×' + e.mult, x + 70, y - 96, '#ff9df0', true);
      if (e.type === 'door' && e.title) { title = { text: e.title, life: 1 }; shake = Math.max(shake, 10); }
      if (e.type === 'dead') { shake = 26; burst(x, y, 40, ['#ffe066', '#fff', '#ffb347'], 420); }
    }
    function reset() { bits = []; words = []; trail = []; shake = squash = spin = flip = sadFor = ouch = 0; size = 1; title = null; mood = MOODS.run.slice(); }

    /* ── Stand-in antiques. Each is drawn standing on (0,0), going up. ── */
    const rim = (c, w) => { ctx.strokeStyle = c || '#ffe7b8'; ctx.lineWidth = w || 3; ctx.stroke(); };
    const rect = (x, y, w, h, r) => {
      ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    };
    const SHAPES = {
      teeth(o, beat) {
        const open = 8 + 12 * Math.abs(Math.sin(beat * Math.PI * 2));
        [0, 1].forEach(top => {
          ctx.save(); ctx.translate(0, top ? -24 - open : 0);
          ctx.fillStyle = '#d9606c'; rect(-29, -20, 58, 20, 8); ctx.fill(); rim('#ffc9c4');
          ctx.fillStyle = '#fff6e0';
          for (let i = 0; i < 6; i++) ctx.fillRect(-25 + i * 8.6, top ? -7 : -25, 7, 11);
          ctx.restore();
        });
      },
      root() {
        ctx.fillStyle = '#6b4526'; ctx.beginPath(); ctx.moveTo(-36, 0); ctx.quadraticCurveTo(-22, -54, 2, -42); ctx.quadraticCurveTo(26, -58, 36, 0);
        ctx.quadraticCurveTo(16, -26, 4, -18); ctx.quadraticCurveTo(-12, -28, -20, 0); ctx.closePath(); ctx.fill(); rim('#e0b477');
      },
      grave() {
        ctx.fillStyle = '#7d8398'; ctx.beginPath(); ctx.moveTo(-24, 0); ctx.lineTo(-24, -40); ctx.arc(0, -40, 24, Math.PI, 0); ctx.lineTo(24, 0); ctx.closePath(); ctx.fill(); rim('#dfe6ff');
        ctx.beginPath(); ctx.moveTo(6, -62); ctx.lineTo(-4, -44); ctx.lineTo(7, -32); ctx.lineTo(-2, -16); rim('#3c4054', 3);
      },
      clock(o, beat) {
        ctx.fillStyle = '#5b321c'; rect(-24, -176, 48, 176, 6); ctx.fill(); rim('#ffce8a');
        ctx.fillStyle = '#1d0f0a'; ctx.fillRect(-14, -112, 28, 84);
        const swing = Math.sin(beat * Math.PI) * 10;
        ctx.beginPath(); ctx.moveTo(0, -112); ctx.lineTo(swing, -52); rim('#ffd27a', 3);
        ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.arc(swing, -48, 8, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(0, -146, 19, 0, 7); ctx.fill();
        ctx.fillStyle = '#2a1408'; [-7, 7].forEach(x => { ctx.beginPath(); ctx.arc(x, -150, 3.4, 0, 7); ctx.fill(); }); ctx.beginPath(); ctx.arc(0, -141, 6, 0, Math.PI); ctx.fill();
      },
      cases() {
        [['#8a4b32', 62, 44], ['#48685f', 54, 42], ['#94763a', 58, 42], ['#6d3b56', 46, 40]].reduce((y, [c, w, h], i) => {
          const x = (i % 2 ? 5 : -4); ctx.fillStyle = c; rect(x - w / 2, y - h, w, h - 2, 6); ctx.fill(); rim('#ffe0b0', 2.5);
          ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x - w / 2 + 9, y - h, 5, h - 2); ctx.fillRect(x + w / 2 - 14, y - h, 5, h - 2);
          return y - h;
        }, 0);
      },
      umbrella(o, beat) {
        const flap = Math.sin(beat * Math.PI * 2) * 5;
        ctx.fillStyle = '#a33a6a'; ctx.beginPath(); ctx.moveTo(-36, -26 + flap); ctx.quadraticCurveTo(0, -84, 36, -26 + flap); ctx.quadraticCurveTo(18, -36, 0, -26); ctx.quadraticCurveTo(-18, -36, -36, -26 + flap); ctx.fill(); rim('#ffc4e4');
        ctx.beginPath(); ctx.moveTo(0, -28); ctx.lineTo(0, -2); ctx.arc(-6, -2, 6, 0, Math.PI); rim('#ffe0a0', 3.5);
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -44, 9, 0, 7); ctx.fill(); ctx.fillStyle = '#20101c'; ctx.beginPath(); ctx.arc(-3, -43, 4.5, 0, 7); ctx.fill();
      },
      teapot(o, beat) {
        ctx.save(); ctx.rotate(Math.sin(beat * Math.PI * 2) * 0.16);
        ctx.fillStyle = '#4b8fa8'; ctx.beginPath(); ctx.ellipse(2, -22, 25, 20, 0, 0, 7); ctx.fill(); rim('#d2f6ff');
        ctx.beginPath(); ctx.moveTo(-20, -22); ctx.quadraticCurveTo(-34, -24, -38, -42); rim('#d2f6ff', 6);
        ctx.beginPath(); ctx.arc(28, -24, 11, -1.3, 1.5); rim('#d2f6ff', 4);
        ctx.fillStyle = '#ffde7a'; ctx.beginPath(); ctx.moveTo(-14, -30); ctx.lineTo(-3, -25); ctx.lineTo(-13, -22); ctx.moveTo(14, -30); ctx.lineTo(3, -25); ctx.lineTo(13, -22); ctx.fill();
        ctx.restore();
        ctx.fillStyle = 'rgba(255,255,255,.35)'; [0, 1, 2].forEach(i => { const k = (beat * 1.5 + i / 3) % 1; ctx.beginPath(); ctx.arc(-38 - k * 22, -44 - k * 20, 3 + k * 7, 0, 7); ctx.fill(); });
      },
      candle(o, beat) {
        const g = 24 + Math.sin(beat * 6) * 3;
        ctx.fillStyle = 'rgba(140,255,170,.22)'; ctx.beginPath(); ctx.arc(0, -24, g + 14, 0, 7); ctx.fill();
        ctx.fillStyle = '#efffe6'; rect(-9, -26, 18, 26, 4); ctx.fill(); rim('#8dffae');
        ctx.fillStyle = '#7dffa0'; ctx.beginPath(); ctx.ellipse(0, -36, 7, 12, 0, 0, 7); ctx.fill();
      },
      lantern(o, beat) {
        ctx.fillStyle = 'rgba(255,200,90,.25)'; ctx.beginPath(); ctx.arc(0, -24, 44 + Math.sin(beat * 6) * 4, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffcf5c'; rect(-17, -44, 34, 40, 9); ctx.fill(); rim('#fff3c4', 4);
        ctx.beginPath(); ctx.arc(0, -46, 10, Math.PI, 0); rim('#fff3c4', 3);
      },
      wisp(o, beat) {
        const k = 1 + Math.sin(beat * 6 + o.b * 9) * 0.18;
        ctx.fillStyle = 'rgba(160,255,225,.2)'; ctx.beginPath(); ctx.arc(0, -10, 15 * k, 0, 7); ctx.fill();
        ctx.fillStyle = '#dcfff4'; ctx.beginPath(); ctx.arc(0, -10, 5.5, 0, 7); ctx.fill();
      }
    };
    // The visible bottom of a sprite sits exactly on (0,0).
    function sprite(key) {
      const p = cuts[key];
      if (!p) return null;
      ctx.drawImage(p.c, -p.width / 2 - p.pad, -p.height - p.pad, p.width + p.pad * 2, p.height + p.pad * 2);
      return p;
    }

    function pendulum(frame, beat) {
      ctx.save();
      // Coordinates from the original 1024 x 1536 clock picture; draw only within its dark
      // pendulum window. One full swing spans two music beats.
      ctx.translate(-frame.width / 2, -frame.height);
      ctx.scale(frame.width / 406, frame.height / 1522);
      ctx.translate(-290, -8);
      ctx.beginPath();
      ctx.moveTo(401, 1095);
      ctx.lineTo(401, 715);
      ctx.bezierCurveTo(401, 655, 418, 607, 450, 607);
      ctx.bezierCurveTo(480, 607, 495, 655, 495, 715);
      ctx.lineTo(495, 1095);
      ctx.quadraticCurveTo(450, 1130, 401, 1095);
      ctx.closePath();
      ctx.clip();
      ctx.translate(448, 637);
      ctx.rotate(Math.sin(beat * Math.PI) * (calm ? 0.035 : 0.09));

      const rod = ctx.createLinearGradient(-7, 0, 7, 0);
      rod.addColorStop(0, '#65401d');
      rod.addColorStop(0.44, '#ffe4a0');
      rod.addColorStop(1, '#92612a');
      ctx.fillStyle = rod;
      ctx.fillRect(-7, 0, 14, 346);
      const metal = ctx.createRadialGradient(-9, 339, 3, 0, 350, 31);
      metal.addColorStop(0, '#fff1b1');
      metal.addColorStop(0.42, '#dfac54');
      metal.addColorStop(1, '#71421d');
      ctx.fillStyle = metal;
      ctx.beginPath(); ctx.ellipse(0, 348, 25, 29, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffda8c'; ctx.lineWidth = 3; ctx.stroke();
      ctx.restore();
    }

    function thing(o, s, over) {
      const x = laneX(o.b, s);
      if (x < -140 || x > view.w + 140) return;
      ctx.save();
      if (o.type === 'gate') { gate(o, x, s); ctx.restore(); return; }
      ctx.translate(x, laneY(o.y, over));
      if (over) ctx.scale(1, -1);

      let key = o.kind;
      if (o.kind === 'teeth') {
        // Open on the first half of each beat. Use the available pose
        // if the other one is still loading.
        const phase = ((s.beat % 1) + 1) % 1;
        key = phase < 0.5 ? 'teethOpen' : 'teethClosed';
        if (!cuts[key]) key = key === 'teethOpen' ? 'teethClosed' : 'teethOpen';
      }
      if (cuts[key]) {
        if (LOOKS[key][2]) ctx.translate(0, LOOKS[key][2]);
        const pump = 1 + (calm ? 0 : 0.06 * Math.pow(1 - ((s.beat % 1) + 1) % 1, 3));
        ctx.scale(1 / Math.sqrt(pump), pump);   // everything breathes with the music
        if (o.kind === 'teapot' || o.kind === 'umbrella') {
          ctx.rotate(Math.sin(s.beat * Math.PI * 2) * (calm ? 0 : 0.07));
        }
        const frame = sprite(key);
        if (o.kind === 'clock') pendulum(frame, s.beat);
      } else {
        const pulse = 1 + (calm ? 0 : 0.07 * Math.pow(1 - ((s.beat % 1) + 1) % 1, 3));
        ctx.scale(1 / Math.sqrt(pulse), pulse);
        SHAPES[o.kind](o, s.beat);
      }
      ctx.restore();
    }
    // Float: two haunted curtains with a gap to slip through.
    function gate(o, x, s) {
      const top = laneY(o.c + o.gap / 2), low = laneY(o.c - o.gap / 2), roof = view.ground - LANE;
      const velvet = ctx.createLinearGradient(x - 28, 0, x + 28, 0);
      [0, 1, 2, 3].forEach(i => {
        velvet.addColorStop(i / 4 + 0.02, '#3a0d20'); velvet.addColorStop(i / 4 + 0.13, '#b8344f'); velvet.addColorStop(i / 4 + 0.23, '#4a1228');
      });
      ctx.fillStyle = velvet;
      ctx.fillRect(x - 28, roof - 200, 56, top - roof + 200); ctx.fillRect(x - 28, low, 56, view.ground - low);
      // gold fringe, swaying a little, marks the edges of the gap
      [[top, -1], [low, 1]].forEach(([y, dir]) => {
        ctx.fillStyle = '#ffce7a'; rect(x - 33, dir < 0 ? y - 11 : y, 66, 11, 5); ctx.fill();
        ctx.fillStyle = '#d9943c';
        for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(x - 29 + i * 7.2, y + dir * 13, 3, 0, 7); ctx.fill(); }
      });
    }

    function door(section, s) {
      if (section.mode === 'run') return;
      const x = laneX(section.start, s);
      if (x < -140 || x > view.w + 140) return;
      const glow = MOODS[section.mode][2], g = view.ground;
      ctx.save(); ctx.translate(x, g);
      // The light fills only the opening of the frame.
      const open = ctx.createLinearGradient(0, -235, 0, 0);
      open.addColorStop(0, glow); open.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = 0.5 + 0.12 * Math.sin(s.beat * 6); ctx.fillStyle = open;
      ctx.beginPath(); ctx.moveTo(-68, 0); ctx.lineTo(-68, -166); ctx.arc(0, -166, 68, Math.PI, 0); ctx.lineTo(68, 0); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      if (cuts.door) {
        sprite('door');
      } else {
        ctx.fillStyle = '#120a14';
        ctx.beginPath(); ctx.moveTo(-54, 0); ctx.lineTo(-54, -180); ctx.arc(0, -180, 54, Math.PI, 0); ctx.lineTo(54, 0); ctx.closePath(); ctx.fill();
        rim('#5b321c', 17); rim(glow, 4);
      }
      ctx.strokeStyle = glow; ctx.lineWidth = 4;
      for (let i = 0; i < 3; i++) { ctx.globalAlpha = 0.65 - i * 0.18; ctx.beginPath(); ctx.arc(0, -124, 14 + i * 13, s.beat * 4 + i, s.beat * 4 + i + 4.2); ctx.stroke(); }
      ctx.restore();
    }

    function ghostAt(pic, x, y, d, turn, sx, sy, over) {
      ctx.save(); ctx.translate(x, y); if (over) ctx.scale(1, -1);
      ctx.rotate(turn); ctx.scale(sx, sy);
      if (ready(pic)) ctx.drawImage(pic, -d / 2, -d * 0.62, d, d * pic.naturalHeight / pic.naturalWidth);
      else { ctx.fillStyle = '#ffd83d'; ctx.beginPath(); ctx.arc(0, 0, d * 0.36, 0, 7); ctx.fill(); }
      ctx.restore();
    }

    function drawBooha(s, dt) {
      const wantSize = s.mode === 'giant' ? 2.6 : 1;
      size += (wantSize - size) * Math.min(1, dt * 9);
      squash += -squash * Math.min(1, dt * 11);
      spin = Math.max(0, spin - dt * 2.6);
      const wantFlip = s.mode === 'flip' ? 1 : 0;
      flip += Math.sign(wantFlip - flip) * Math.min(Math.abs(wantFlip - flip), dt * 4.5);
      const low = laneY(s.y, false), high = laneY(s.y, true);
      const y = low + (high - low) * flip;
      const over = flip > 0.5;
      const up = over ? 1 : -1;
      trail.unshift({ beat: s.beat, y: s.y });
      if (trail.length > 90) trail.pop();

      if (s.mode === 'five') {
        for (let i = 4; i >= 1; i--) {
          const at = trail.find(p => p.beat <= s.beat - i * 0.17) || trail[trail.length - 1];
          ghostAt(ghosts[i - 1], view.px - i * 0.17 * UNITS, laneY(at.y + 24), 62, 0, 1, 1, false);
        }
      }
      const d = 78 * size;
      const mid = y + up * 26 * size;
      if (!calm && (s.air || s.blast > 0)) {
        for (let i = 3; i >= 1; i--) {
          const at = trail[Math.min(trail.length - 1, i * 3)];
          ctx.globalAlpha = 0.13 * (4 - i) / 2;
          ghostAt(booha, view.px - (s.beat - at.beat) * UNITS, laneY(at.y, over) + up * 26 * size, d, 0, 1, 1, over);
        }
        ctx.globalAlpha = 1;
      }
      if (s.blast > 0) {
        const fading = s.blast < 1.5 && Math.floor(s.beat * 4) % 2;
        ctx.fillStyle = fading ? 'rgba(255,200,90,.14)' : 'rgba(255,200,90,.36)';
        ctx.beginPath(); ctx.arc(view.px, mid, 54 * size + Math.sin(s.beat * 9) * 5, 0, 7); ctx.fill();
      }
      const run = s.air ? 0 : Math.sin(s.beat * Math.PI * 2) * 0.09;
      let turn = s.mode === 'float' ? -s.v / 1100 : s.air ? -s.v / 2600 : run;
      turn += (1 - Math.pow(1 - spin, 2)) * -6.283 * (spin > 0 ? 1 : 0);
      const hop = s.air ? 0 : Math.abs(Math.sin(s.beat * Math.PI * 2)) * 5 * size;
      if (s.safe > 0 && s.status === 'playing') ctx.globalAlpha = 0.62;
      const k = 0.7 / size;
      const unhappy = sadFor > 0 && ready(sad);
      ghostAt(unhappy ? sad : booha, view.px, mid + up * hop, unhappy ? d * 1.75 : d, turn, 1 + squash * k, 1 - squash * k, over);
      ctx.globalAlpha = 1;
    }

    function shadowBehind(s) {
      const near = Math.min(1, (s.beat - s.section.start) / 3) * (0.75 + 0.25 * Math.sin(s.beat * Math.PI)) + s.close * 0.35;
      const x = -175 + near * 105, y = view.ground - 190;
      ctx.save();
      if (cuts.shadow) {
        ctx.translate(x + 112, view.ground + 15);
        const breathing = 1 + (calm ? 0 : Math.sin(s.beat * Math.PI) * 0.025);
        ctx.scale(breathing, 1 / breathing);
        sprite('shadow');
        ctx.restore();
        return;
      }
      ctx.fillStyle = 'rgba(6,0,6,.93)';
      ctx.beginPath(); ctx.moveTo(x - 260, view.ground + 10);
      for (let i = 0; i <= 12; i++) {
        const a = -Math.PI / 2 + i / 12 * Math.PI, wob = 1 + 0.07 * Math.sin(s.beat * 7 + i * 2.1);
        ctx.lineTo(x + Math.cos(a) * 190 * wob, y + Math.sin(a) * 235 * wob);
      }
      ctx.lineTo(x - 260, view.ground + 10); ctx.fill();
      ctx.fillStyle = '#ff5a48';
      [-62, 6].forEach((dy, i) => { ctx.beginPath(); ctx.ellipse(x + 118 + i * 12, y - 70 + dy * 0.2 + i * 6, 15, 22 * (0.7 + 0.3 * Math.abs(Math.sin(s.beat * 3))), 0.3, 0, 7); ctx.fill(); });
      ctx.fillStyle = '#ffe6d6';
      const jaw = 12 + 20 * Math.abs(Math.sin(s.beat * Math.PI));
      for (let i = 0; i < 6; i++) {
        const tx = x + 92 + i * 15;
        ctx.beginPath(); ctx.moveTo(tx, y + 8); ctx.lineTo(tx + 13, y + 8); ctx.lineTo(tx + 6, y + 26); ctx.fill();
        ctx.beginPath(); ctx.moveTo(tx, y + 44 + jaw); ctx.lineTo(tx + 13, y + 44 + jaw); ctx.lineTo(tx + 6, y + 27 + jaw); ctx.fill();
      }
      ctx.restore();
    }

    function drawGround(y, thick, light, s, hanging) {
      ctx.fillStyle = '#17111f'; ctx.fillRect(0, hanging ? y - thick : y, view.w, thick);
      ctx.fillStyle = light; ctx.globalAlpha = 0.85; ctx.fillRect(0, y - (hanging ? 0 : 3), view.w, 4); ctx.globalAlpha = 1;
      // a mark on every beat, a bigger one on every bar: you can see the music
      const first = Math.floor(s.beat - view.px / UNITS);
      for (let b = first; laneX(b, s) < view.w; b++) {
        const bar = ((b % 4) + 4) % 4 === 0, h = bar ? 22 : 11;
        ctx.fillStyle = bar ? 'rgba(255,230,180,.42)' : 'rgba(255,230,180,.2)';
        ctx.fillRect(laneX(b, s) - 2, hanging ? y - h - 4 : y + 5, 4, h);
      }
    }

    // scenery: only the forest and the road, for behind the start screen.
    function draw(run, dt, scenery) {
      const s = run.state;
      const want = MOODS[s.mode];
      if (mood[0] !== want[0]) mood = mood.map((c, i) => mix(c, want[i], Math.min(1, dt * 4)));
      if (mood.every((c, i) => mix(c, want[i], 0.5) === c)) mood = want.slice();
      const pulse = Math.pow(1 - ((s.beat % 1) + 1) % 1, 3);
      const { w, h, ground } = view;
      const travel = s.beat * UNITS;

      ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
      if (!skies[s.mode]) {        // only until the far scene arrives
        const sky = ctx.createLinearGradient(0, 0, 0, ground);
        sky.addColorStop(0, mood[0]); sky.addColorStop(1, mood[1]);
        ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
      }

      shake = Math.max(0, shake - dt * 60);
      if (!calm && shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

      if (skies[s.mode]) {
        if (s.mode !== skyNow) { skyBefore = skyNow; skyNow = s.mode; skyFade = skyBefore ? 0 : 1; }
        skyFade = Math.min(1, skyFade + dt * 2.5);
        if (skyFade < 1) sky2(skies[skyBefore], travel);
        ctx.globalAlpha = skyFade;
        sky2(skies[skyNow], travel);
        ctx.globalAlpha = 1;
      }

      // Keep the code-rendered, music-driven moon above the opaque far scene
      // and behind the transparent foreground trees.
      const mx = w * 0.78, my = Math.max(80, ground - 380);
      ctx.fillStyle = mood[2];
      ctx.globalAlpha = 0.1 + pulse * 0.07; ctx.beginPath(); ctx.arc(mx, my, 92 + (calm ? 0 : pulse * 12), 0, 7); ctx.fill();
      ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(mx, my, 46, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;

      if (!skies.run) repeat(layers.far, 1024, 520, travel * 0.14, ground - 516);
      if (woods) repeat(woods, 780, 520, travel * 0.38, ground - 490);
      else repeat(layers.near, 1280, 520, travel * 0.38, ground - 516);
      repeat(layers.fog, 512, 120, travel * 0.55 + s.beat * 14, ground - 96, true);

      const over = s.mode === 'flip';
      drawGround(ground, h - ground + 40, mood[2], s, false);
      if (flip > 0.02) { ctx.save(); ctx.translate(0, -(1 - flip) * 160); drawGround(ground - LANE, 200, mood[2], s, true); ctx.restore(); }

      if (scenery) return;
      door(s.section, s);
      const next = run.next();
      door(next, s);
      run.objects().forEach(o => {
        const here = o.b >= next.start ? next.mode : o.b < s.section.start ? 'past' : s.mode;
        if (o.hit) return;
        thing(o, s, here === 'past' ? false : here === 'flip');
      });
      if (s.mode === 'shadow' && s.status === 'playing') shadowBehind(s);
      if (s.status === 'playing') drawBooha(s, dt);

      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        b.life -= dt * b.fade;
        if (b.life <= 0) { bits.splice(i, 1); continue; }
        b.x += b.vx * dt; b.y += b.vy * dt; if (b.kind !== 'smoke') b.vy += 700 * dt;
        ctx.globalAlpha = Math.min(1, b.life * 1.4) * (b.kind === 'smoke' ? 0.35 : 1);
        ctx.fillStyle = b.color;
        if (b.kind === 'chip') { ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a + b.life * 9); ctx.fillRect(-b.r * 1.5, -b.r / 2, b.r * 3, b.r); ctx.restore(); }
        else { ctx.beginPath(); ctx.arc(b.x, b.y, b.kind === 'smoke' ? b.r * (3 - b.life * 2) : b.r * b.life, 0, 7); ctx.fill(); }
      }
      ctx.globalAlpha = 1;

      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let i = words.length - 1; i >= 0; i--) {
        const t = words[i];
        t.life -= dt * 1.3; t.y -= dt * 70;
        if (t.life <= 0) { words.splice(i, 1); continue; }
        ctx.globalAlpha = Math.min(1, t.life * 2);
        ctx.font = `${t.big ? 36 : 23}px ${POP}`;
        ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(10,6,20,.8)'; ctx.strokeText(t.text, t.x, t.y);
        ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y);
      }
      ctx.globalAlpha = 1;
      sadFor = Math.max(0, sadFor - dt);

      // A hit reddens the edges only. Nothing here ever flashes the whole screen.
      ouch = Math.max(0, ouch - dt * 1.6);
      if (ouch > 0 || s.mode === 'shadow') {
        const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.66);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, ouch > 0 ? `rgba(190,25,35,${0.65 * ouch})` : 'rgba(0,0,0,.62)');
        ctx.fillStyle = g; ctx.fillRect(-20, -20, w + 40, h + 40);
      }
      if (title) {
        title.life -= dt * 0.75;
        if (title.life <= 0) title = null;
        else {
          const grow = 1 + (calm ? 0 : Math.pow(title.life, 6) * 1.6);
          ctx.save(); ctx.translate(w / 2, Math.max(110, ground - 330)); ctx.scale(grow, grow); if (!calm) ctx.rotate(-0.05);
          ctx.globalAlpha = Math.min(1, title.life * 3);
          ctx.font = `${Math.min(82, w / 9)}px ${POP}`;
          ctx.lineWidth = 14; ctx.lineJoin = 'round'; ctx.strokeStyle = '#120a14'; ctx.strokeText(title.text, 0, 0);
          ctx.fillStyle = want[2]; ctx.fillText(title.text, 0, 0);
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
    }

    resize();
    return { resize, draw, event, reset, get bits() { return bits.length; }, get road() { return view.ground / view.h; } };
  }

  if (root) root.BoohaDashDraw = { createView, ART };
})(typeof window !== 'undefined' ? window : null);
