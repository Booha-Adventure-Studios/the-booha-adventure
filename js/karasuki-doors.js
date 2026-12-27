/*
 * Karasuki's doors: the ways out to other worlds, the arcade games, Mister
 * Happy's House and the profile.
 *
 * On the map a door is light coming out of something that is already in the
 * picture (the shrine gate, the hollow trunk, the block tree), and an arcade
 * game is a real thing from that game sitting in the light. Locked, the light
 * is only a seam that stirs now and then, and the thing is a dark shape.
 *
 * The popup has no box. The dark closes in around the door, the thing comes
 * forward and the name lands letter by letter. Locked, it stays a shape, and
 * nine small lights show how far the week has come. For an arcade game the nine
 * are named, each with its two stars, so players see which ones to play again,
 * and a line under them says how the Blitz and today's Daily Check stand.
 *
 * js/karasuki.js keeps the rules, the hit areas and what Yes does; it calls
 *   draw(ctx, roomId, now, env)   env: { booha, unlocked(id), calm }
 *   open(id, options)             options: { unlocked, onYes, onClose, at: [x, y] on screen,
 *                                games: 0-9, list: [{ name, stars }], blitz: 0-3, daily }
 */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;
  // light: where it comes from, and the size of the opening. spill: the ground
  // it falls on. thing: a picture, its centre and height on the map.
  const DOORS = {
    utsuroba: { room: 'room_15', kind: 'world', light: [366, 222, 62, 58], spill: [392, 292, 96, 34], colors: [[255, 205, 120], [178, 120, 255]],
      art: 'assets/img/utsuroba_icon.webp', name: 'Utsuroba', jp: 'うつろば',
      text: ['A new world has opened. Do you want to go in?', '新しい世界が開いた。入りますか？'] },
    muenba: { room: 'room_13', kind: 'world', light: [1184, 280, 50, 74], spill: [1150, 372, 96, 30], colors: [[90, 235, 160], [150, 80, 200]],
      art: 'assets/img/muenba/muenba_logo.webp', name: 'Muenba', jp: 'ムエンバ',
      text: ['A dark path has opened. Do you want to go in?', '暗い道が開いた。入りますか？'] },
    grimmerglen: { room: 'room_14', kind: 'world', light: [797, 176, 40, 60], spill: [797, 262, 60, 60], colors: [[255, 150, 195], [255, 215, 130]],
      art: 'assets/img/grimmerglen/marietta/marietta_01_popup.webp', name: 'Grimmerglen', jp: 'グリマーグレン',
      text: ['A dreamy path has opened. Do you want to go in?', '夢のような道が開いた。入りますか？'] },
    // Always open: the lamplit hall shows through the doorway and falls down the
    // steps, and he leans out to look. doorway: its corners. steps: pools of light.
    happy: { room: 'room_01', kind: 'house', light: [558, 264, 15, 30], spill: [580, 312, 64, 26],
      doorway: [[549, 245], [571, 242], [573, 308], [551, 314]], steps: [[572, 322, 44, 15, 0.62], [604, 348, 58, 19, 0.5], [640, 378, 72, 23, 0.4], [690, 416, 92, 28, 0.28]],
      windows: [[516, 262, 13, 19], [595, 252, 9, 20]], host: [563, 282, 66], colors: [[255, 160, 80], [255, 90, 60]],
      art: 'assets/happy_house/mister_happy-2.webp', name: 'Mister Happy’s House', jp: 'ミスター・ハッピーの家',
      text: ['He has been waiting for you. Do you want to go in?', 'ずっと待っていたよ。入りますか？'] },
    profile: { room: 'room_08', kind: 'house', light: [357, 340, 46, 44], spill: [400, 398, 70, 20], colors: [[190, 215, 255], [255, 230, 150]],
      thing: [357, 340, 54], art: 'assets/img/boo-moon.webp', name: 'Your Profile', jp: 'プロフィール',
      text: ['Everything you found is in here. Do you want to look?', '見つけたものは、ぜんぶここに。見に行きますか？'] },
    booha_invaders: { room: 'room_07', kind: 'game', light: [1019, 372, 40, 30], spill: [1000, 398, 70, 20], colors: [[150, 235, 90], [255, 90, 170]],
      thing: [1019, 368, 54], map: 'assets/invaders/dotty-normal.webp', art: 'assets/invaders/dotty-king.webp', name: 'Booha Invaders', jp: 'ブーハー・インベーダーズ' },
    booha_blocks: { room: 'room_02', kind: 'game', light: [1084, 350, 26, 28], spill: [1064, 396, 66, 22], colors: [[255, 190, 90], [120, 180, 255]],
      thing: [1084, 352, 44], art: 'blocks', name: 'Booha Blocks', jp: 'ブーハー・ブロック' },
    feed_booha: { room: 'room_10', kind: 'game', light: [346, 382, 44, 26], spill: [346, 412, 78, 18], colors: [[255, 110, 210], [90, 220, 235]],
      thing: [346, 380, 42], art: 'assets/feed/giant-candy.webp', spin: true, name: 'Feed Booha', jp: 'ブーハーにキャンディをあげよう' },
    booha_destruction: { room: 'room_12', kind: 'game', light: [986, 350, 40, 34], spill: [960, 396, 72, 20], colors: [[255, 110, 50], [255, 200, 90]],
      thing: [986, 352, 50], map: 'assets/destruction/optimized/booha_helmet_256.webp', art: 'assets/destruction/optimized/booha_helmet_512.webp', name: 'Booha Destruction', jp: 'ブーハー・デストラクション' },
    booha_dash: { room: 'room_11', kind: 'game', light: [506, 404, 34, 34], spill: [520, 436, 74, 20], colors: [[255, 200, 100], [170, 124, 242]],
      thing: [506, 400, 64], art: 'booha-dash/art/lantern.webp', name: 'Booha Dash', jp: 'ブーハー・ダッシュ' },
  };
  const GAME_TEXT = ['It is awake. Do you want to play?', '目をさましたよ。あそびますか？'];
  const LOCKED = {
    game: { text: ['It is still asleep. Finish all three to wake it.', 'まだ ねむっているよ。3つ ぜんぶ できたら、目をさますよ。'], count: ['games with 2 stars', 'ゲーム（星2つ）'] },
    world: { name: 'Not Yet', jp: 'まだ ひらかない', text: ['Something waits in there. Get a star in all nine games this week and it will open.', 'この奥で、何かが待っている。今週の9つのゲームで、ぜんぶ星を1つ取ると開くよ。'], count: ['games with a star', 'ゲーム（星1つ）'] },
  };
  const READ = { '新しい': 'あたらしい', '世界': 'せかい', '開いた': 'ひらいた', '開く': 'ひらく', '入り': 'はいり', '暗い': 'くらい', '道': 'みち', '夢': 'ゆめ',
    '家': 'いえ', '待って': 'まって', '見つけた': 'みつけた', '見に行き': 'みにいき', '目': 'め', '今週': 'こんしゅう', '今日': 'きょう', '星': 'ほし', '取る': 'とる', '奥': 'おく', '何か': 'なにか' };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);

  /* ── soft light, baked once per colour ── */
  const baked = new Map();
  function light(ctx, x, y, col, rx, ry, alpha) {
    if (alpha <= 0.004) return;
    const key = col.join();
    let c = baked.get(key);
    if (!c) {
      c = root.document.createElement('canvas'); c.width = c.height = 128;
      const q = c.getContext('2d'), g = q.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, `rgba(${key},1)`); g.addColorStop(0.35, `rgba(${key},.42)`); g.addColorStop(1, `rgba(${key},0)`);
      q.fillStyle = g; q.fillRect(0, 0, 128, 128); baked.set(key, c);
    }
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(c, x - rx, y - ry, rx * 2, ry * 2);
  }

  /* ── things ── */
  // Booha Blocks: four stones from the block tree, each with a lit window.
  function bakeBlocks(size) {
    const c = root.document.createElement('canvas'), s = size; c.width = s * 3; c.height = s * 2;
    const q = c.getContext('2d');
    for (const [cx, cy] of [[0, 0], [1, 0], [1, 1], [2, 1]]) {
      const x = cx * s, y = cy * s, p = s * 0.04;
      const g = q.createLinearGradient(x, y, x + s, y + s); g.addColorStop(0, '#8d8a7c'); g.addColorStop(0.5, '#5f5d52'); g.addColorStop(1, '#2d2c27');
      q.save(); q.beginPath(); q.rect(x + p, y + p, s - p * 2, s - p * 2); q.clip(); q.fillStyle = g; q.fillRect(x, y, s, s);
      for (let i = 0; i < s * 5; i++) { q.fillStyle = i % 2 ? '#1b1a16' : '#c9c4ae'; q.globalAlpha = rnd(0.03, 0.2); q.fillRect(x + rnd(0, s), y + rnd(0, s), rnd(0.5, s * 0.05), rnd(0.5, s * 0.035)); }
      q.globalAlpha = 1;
      // The window: square like the tree's, its light spilling onto the stone.
      const w = q.createRadialGradient(x + s / 2, y + s / 2, s * 0.2, x + s / 2, y + s / 2, s * 0.6);
      w.addColorStop(0, 'rgba(255,190,80,.6)'); w.addColorStop(1, 'rgba(255,130,30,0)');
      q.fillStyle = w; q.fillRect(x, y, s, s);
      q.fillStyle = '#2a1c0a'; q.fillRect(x + s * 0.24, y + s * 0.24, s * 0.52, s * 0.52);
      const pane = q.createLinearGradient(x, y + s * 0.28, x, y + s * 0.72); pane.addColorStop(0, '#fff3b8'); pane.addColorStop(1, '#ffc04a');
      q.fillStyle = pane; q.fillRect(x + s * 0.28, y + s * 0.28, s * 0.44, s * 0.44); q.restore();
    }
    return c;
  }
  const pictures = new Map();
  function picture(id) {
    let p = pictures.get(id);
    if (p) return p;
    const d = DOORS[id];
    p = { img: null, dark: null };
    if (d.art === 'blocks') p.img = bakeBlocks(48);
    else { p.img = new root.Image(); p.img.src = d.map || d.art; }
    pictures.set(id, p);
    return p;
  }
  const sizeOf = img => [img.naturalWidth || img.width || 0, img.naturalHeight || img.height || 0];
  // The same thing as a dark shape: it is there, but it is asleep.
  function shapeOf(p) {
    if (p.dark) return p.dark;
    const [w, h] = sizeOf(p.img); if (!w || p.img.complete === false) return null;
    const k = Math.min(1, 160 / h), c = root.document.createElement('canvas'); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
    const q = c.getContext('2d'); q.drawImage(p.img, 0, 0, c.width, c.height);
    q.globalCompositeOperation = 'source-atop'; q.fillStyle = 'rgba(5,8,10,.93)'; q.fillRect(0, 0, c.width, c.height);
    return (p.dark = c);
  }

  /* ── on the map ── */
  const motes = new Map();
  function drawDoor(ctx, id, now, env) {
    const d = DOORS[id], [lx, ly, rx, ry] = d.light, [a, b] = d.colors, sec = now / 1000, calm = env.calm;
    const awake = d.kind === 'house' || env.unlocked(id);
    const near = clamp(1 - (Math.hypot(env.booha.x - lx, env.booha.y - ly) - 70) / 170, 0, 1);
    const breath = calm ? 0.5 : 0.5 + 0.5 * Math.sin(sec * 1.1);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (awake) {
      const k = 0.8 + breath * 0.2 + near * 0.35;
      light(ctx, lx, ly, a, rx * 2.7, ry * 2.5, 0.24 * k);
      light(ctx, lx, ly, b, rx * 1.9, ry * 1.8, 0.20 * k);
      light(ctx, lx, ly, a, rx * 1.05, ry * 1.05, 0.62 * k);
      light(ctx, lx, ly + ry * 0.1, [255, 248, 228], rx * 0.5, ry * 0.6, 0.55 * k);
      light(ctx, d.spill[0], d.spill[1], a, d.spill[2], d.spill[3], 0.34 * k);
      let list = motes.get(id);
      if (!list) { list = Array.from({ length: 10 }, (_, i) => ({ t: i / 10, s: rnd(0.09, 0.17), x: rnd(-1, 1), y: rnd(-1.2, 0.4), p: rnd(0, 9), c: i % 2 })); motes.set(id, list); }
      const step = calm ? 0 : clamp((now - (list.at || now)) / 1000, 0, 0.05); list.at = now;
      for (const m of list) {
        m.t += step * m.s; if (m.t > 1) { m.t = 0; m.x = rnd(-1, 1); m.y = rnd(-1.2, 0.4); }
        const far = 0.3 + m.t * 1.9, size = 3 + m.t * 6;
        light(ctx, lx + m.x * rx * far + Math.sin(sec * 1.3 + m.p) * 6, ly + m.y * ry * far, d.colors[m.c], size, size, Math.sin(m.t * Math.PI) * 0.85);
      }
    } else {
      // A seam of light. Every few seconds something in there stirs.
      const beat = (sec + lx) % 6.5, stir = calm ? 0 : beat < 0.9 ? Math.sin(beat / 0.9 * Math.PI) * (0.6 + 0.4 * Math.sin(sec * 31)) : 0;
      const k = 0.55 + breath * 0.25 + near * 0.5 + stir * 1.1;
      light(ctx, lx, ly, a, rx * 2, ry * 1.9, 0.30 * k);
      light(ctx, lx, ly, a, rx * 0.95, ry * 1.05, 0.34 * k);
      // Behind a sleeping thing, enough light to see its outline.
      if (d.thing) light(ctx, d.thing[0], d.thing[1], a, d.thing[2], d.thing[2] * 0.95, 0.75 * k);
    }
    ctx.globalCompositeOperation = 'source-over';
    if (d.thing) {
      const p = picture(id), img = awake ? p.img : shapeOf(p), [w, h] = img ? sizeOf(img) : [0, 0];
      if (w && img.complete !== false) {
        const [tx, ty, th] = d.thing, tw = th * w / h, lift = awake && !calm ? Math.sin(sec * 1.5 + lx) * 4 : 0;
        light(ctx, tx, ty + th * 0.52, [0, 0, 0], tw * 0.5, th * 0.11, 0.6);
        ctx.globalAlpha = awake ? 1 : 0.92;
        ctx.translate(tx, ty + (awake ? lift - 3 : 3));
        if (awake && !calm) ctx.rotate(d.spin ? sec * 0.5 : Math.sin(sec * 0.9 + lx) * 0.06);
        ctx.drawImage(img, -tw / 2, -th / 2, tw, th);
      }
    }
    ctx.restore();
  }
  /* An open door: a lit hall behind the doorway, light down the steps, and
     whoever lives there, a dark shape against the light, leaning out to look. */
  let hall = null;
  function bakeHall(d) {
    const xs = d.doorway.map(p => p[0]), ys = d.doorway.map(p => p[1]), x = Math.min(...xs) - 4, y = Math.min(...ys) - 4;
    const w = Math.max(...xs) - x + 4, h = Math.max(...ys) - y + 4, k = 4;
    const c = root.document.createElement('canvas'); c.width = w * k; c.height = h * k;
    const q = c.getContext('2d'), g = q.createRadialGradient(w * k * 0.62, h * k * 0.42, 2, w * k * 0.62, h * k * 0.5, h * k * 0.62), mx = xs.reduce((a, b) => a + b) / 4, my = ys.reduce((a, b) => a + b) / 4;
    // A lamp somewhere inside: bright in the middle, brown in the corners.
    g.addColorStop(0, '#fff0bd'); g.addColorStop(0.22, '#ffc766'); g.addColorStop(0.55, '#d97a26'); g.addColorStop(1, '#4a210c');
    q.fillStyle = g; q.globalAlpha = 0.24;
    // Drawn many times, each a little smaller, so its edge is soft.
    for (let i = 0; i < 12; i++) {
      const s = 1.07 - i * 0.022;
      q.beginPath(); d.doorway.forEach(([px, py]) => q.lineTo((mx + (px - mx) * s - x) * k, (my + (py - my) * s - y) * k)); q.closePath(); q.fill();
    }
    return { c, x, y, w, h };
  }
  // Him at about the size he is drawn, so the light softens his edges.
  let host = null;
  function hostShape(id) {
    const p = picture(id), full = host || shapeOf(p); if (host || !full) return host;
    const h = 52, w = Math.ceil(h * full.width / full.height);
    host = root.document.createElement('canvas'); host.width = w + 4; host.height = h + 4;
    const q = host.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(full, 2, 2, w, h);
    q.globalCompositeOperation = 'source-atop'; const g = q.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(12,6,3,.9)'); g.addColorStop(0.7, 'rgba(24,10,4,.6)'); g.addColorStop(1, 'rgba(150,70,20,.55)'); q.fillStyle = g; q.fillRect(0, 0, w + 4, h + 4);
    return host;
  }
  function drawOpenDoor(ctx, id, now, env) {
    const d = DOORS[id], sec = now / 1000, near = clamp(1 - (Math.hypot(env.booha.x - d.light[0], env.booha.y - d.light[1]) - 90) / 200, 0, 1);
    const fire = env.calm ? 1 : 0.93 + 0.05 * Math.sin(sec * 7.3) + 0.04 * Math.sin(sec * 11.9 + 1), k = fire * (1 + near * 0.15), warm = d.colors[0], [lx, ly] = d.light;
    if (!hall) hall = bakeHall(d);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    light(ctx, lx, ly, warm, 78, 84, 0.34 * k);
    (d.windows || []).forEach(([x, y, rx, ry]) => light(ctx, x, y, [255, 180, 90], rx, ry, 0.5 * k));
    (d.steps || []).forEach(([x, y, rx, ry, a]) => light(ctx, x, y, [255, 170, 84], rx, ry, a * k));
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = Math.min(1, 0.94 * k); ctx.drawImage(hall.c, hall.x, hall.y, hall.w, hall.h);
    const who = hostShape(id);
    if (who) {
      // Behind the door frame most of the time; every so often he leans out. Near him, he stays.
      const turn = (sec % 11) / 11, peek = env.calm || near > 0.35 ? 1 : turn < 0.12 ? turn / 0.12 : turn < 0.5 ? 1 : turn < 0.62 ? 1 - (turn - 0.5) / 0.12 : 0;
      const ease = peek * peek * (3 - 2 * peek), [x, y, h] = d.host, w = h * who.width / who.height;
      ctx.save();
      ctx.beginPath(); d.doorway.forEach(([px, py]) => ctx.lineTo(px, py)); ctx.closePath(); ctx.clip();
      ctx.translate(x + 26 * (1 - ease), y + h / 2); ctx.rotate(-0.10 * ease + (env.calm ? 0 : Math.sin(sec * 1.7) * 0.03));
      ctx.globalAlpha = 0.93; ctx.drawImage(who, -w / 2, -h, w, h);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'lighter';
    light(ctx, lx, ly + 6, [255, 206, 130], 26, 40, 0.22 * k);
    ctx.restore();
  }

  function draw(ctx, roomId, now, env) {
    for (const id in DOORS) if (DOORS[id].room === roomId) (DOORS[id].doorway ? drawOpenDoor : drawDoor)(ctx, id, now, env);
  }

  /* ── the popup ── */
  const CSS = `
    @font-face{font-family:'Karasuki Title';font-weight:900;font-display:swap;src:url('assets/fonts/cinzel-900.woff2') format('woff2');}
    #door-pop{position:fixed;inset:0;z-index:9300;visibility:hidden;overflow:hidden;color:#f1ead9;font-family:'Century Gothic',Futura,'Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif;--c:#fff;--x:50%;--y:50%;user-select:none;-webkit-user-select:none;}
    #door-pop.is-open{visibility:visible;}
    .dr-dark{position:absolute;inset:0;opacity:0;transition:opacity .4s;background:radial-gradient(circle at var(--x) var(--y),transparent 0,rgba(2,3,4,.5) 14vh,rgba(2,3,4,.93) 40vh,rgba(2,3,4,.96) 100%);}
    #door-pop.is-open .dr-dark{opacity:1;}
    .dr-row{position:absolute;inset:0;display:grid;grid-template-columns:minmax(0,44fr) minmax(0,56fr);align-items:center;padding:max(10px,env(safe-area-inset-top)) max(20px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(20px,env(safe-area-inset-left));pointer-events:none;}
    .dr-art{position:relative;height:min(74vh,560px);display:grid;place-items:center;transform-origin:50% 60%;}
    .dr-art::before{content:'';position:absolute;inset:-6%;background:radial-gradient(ellipse 46% 48% at 50% 52%,var(--c),transparent 100%);opacity:.42;}
    .dr-art img,.dr-art canvas{position:relative;max-width:86%;max-height:100%;height:auto;object-fit:contain;filter:drop-shadow(0 0 22px var(--c));}
    .dr-art .is-small{width:min(56vh,86%);}
    #door-pop.is-open .dr-art{animation:drCome .6s cubic-bezier(.2,1.3,.35,1) .12s both;}
    @keyframes drCome{from{opacity:0;transform:translate(var(--fx,0),var(--fy,0)) scale(.12);}to{opacity:1;transform:none;}}
    #door-pop.is-locked .dr-art img,#door-pop.is-locked .dr-art canvas{filter:brightness(.06) drop-shadow(0 0 3px var(--c)) drop-shadow(0 0 16px var(--c));}
    #door-pop.is-locked .dr-art::before{opacity:.13;}
    #door-pop.is-locked .dr-art{animation:drCome .6s ease-out .1s both,drStir .5s ease-in-out .85s;}
    @keyframes drStir{0%,100%{transform:none;}20%{transform:translateX(-7px) rotate(-1.5deg);}45%{transform:translateX(6px) rotate(1.3deg);}70%{transform:translateX(-4px);}}
    .dr-text{pointer-events:auto;max-width:34em;padding-left:2%;}
    .dr-name{margin:0;font:900 clamp(28px,8.2vh,62px)/1.08 'Karasuki Title',Georgia,serif;color:#fff3d6;text-shadow:0 2px 0 #3a2a12,0 0 26px var(--c);text-wrap:balance;}
    .dr-name b{display:inline-block;white-space:nowrap;font-weight:900;}
    .dr-name span{display:inline-block;}
    #door-pop.is-open .dr-name span{animation:drLetter .5s cubic-bezier(.2,1.6,.4,1) both;animation-delay:calc(var(--i)*38ms + .3s);}
    @keyframes drLetter{from{opacity:0;transform:translateY(-.7em) rotate(-14deg) scale(1.7);}to{opacity:1;transform:none;}}
    #door-pop.is-locked .dr-name{color:#b9b4a4;text-shadow:0 2px 0 #14100a;}
    .dr-jp{margin:4px 0 0;color:#c8c4b4;font-size:clamp(14px,2.5vh,18px);line-height:1.8;}
    .dr-en{margin:14px 0 0;font-size:clamp(17px,3.5vh,24px);line-height:1.45;text-wrap:balance;}
    .dr-lineJp{margin:6px 0 0;color:#c8c4b4;font-size:clamp(14px,2.6vh,18px);line-height:2;text-wrap:balance;}
    .dr-text rt{font-size:.6em;color:#ffcf83;}
    .dr-lights{display:flex;align-items:center;flex-wrap:wrap;gap:4px 10px;margin:12px 0 0;font-size:clamp(14px,2.4vh,17px);}
    .dr-lights[hidden]{display:none;}
    .dr-lights i{width:clamp(13px,2.7vh,19px);aspect-ratio:1;border-radius:50%;background:#1a1d1b;box-shadow:inset 0 0 0 1.5px #4b514c;}
    .dr-lights i.on{background:radial-gradient(circle,#fff6d8,#ffbf66 48%,#a85c14);box-shadow:0 0 12px rgba(255,174,68,.75);}
    .dr-lights p{margin:0;width:100%;}
    .dr-lights span{margin-left:1.2em;color:#c8c4b4;}
    .dr-lights .dr-need{color:#c8c4b4;}
    .dr-lights .dr-need.done{color:#ffcf83;}
    .dr-list{display:grid;grid-template-columns:repeat(3,max-content);gap:3px 20px;margin:12px 0 0;padding:0;list-style:none;font-size:clamp(14px,2.4vh,17px);line-height:1.5;}
    .dr-list[hidden]{display:none;}
    .dr-list li{white-space:nowrap;color:#c8c4b4;}
    .dr-list li.done{color:#fff3d6;}
    .dr-list b{margin-right:6px;font-weight:400;letter-spacing:1px;color:#555c56;}
    .dr-list b i{font-style:normal;color:#ffbf66;text-shadow:0 0 9px rgba(255,174,68,.8);}
    .dr-go{display:flex;align-items:center;gap:14px;margin:18px 0 0;}
    .dr-go button{min-height:48px;border:0;cursor:pointer;font-family:inherit;font-weight:700;font-size:17px;line-height:1.2;}
    .dr-go small{display:block;font-size:12px;font-weight:400;margin-top:2px;}
    .dr-yes{padding:6px 30px;border-radius:26px;background:#f1ead9;color:#1c1712;box-shadow:0 0 24px -4px var(--c);}
    .dr-no{padding:6px 12px;background:none;color:#f1ead9;}
    .dr-go button:focus-visible{outline:2px solid #ffbf66;outline-offset:3px;}
    @media (max-width:760px){.dr-row{grid-template-columns:minmax(0,34fr) minmax(0,66fr);}.dr-list{column-gap:12px;font-size:13px;}}
    @media (max-height:430px){.dr-list{margin-top:6px;line-height:1.35;}.dr-lights .dr-need{font-size:13px;line-height:1.3;}.dr-en{margin-top:8px;}.dr-lights{margin-top:6px;}.dr-go{margin-top:10px;}.dr-go button{min-height:44px;}.dr-lineJp{line-height:1.8;margin-top:2px;}}
    @media (prefers-reduced-motion:reduce){#door-pop *,#door-pop.is-open *{animation:none!important;transition:none!important;}}`;

  let el = null, current = null, readyAt = 0;
  const furi = text => (root.UtsuFurigana && root.UtsuFurigana.sentence ? root.UtsuFurigana.sentence(text, READ) : text);
  const $ = c => el.querySelector(c);

  function build() {
    const doc = root.document, style = doc.createElement('style');
    style.textContent = CSS; doc.head.appendChild(style);
    el = doc.createElement('section');
    el.id = 'door-pop';
    ['role:dialog', 'aria-modal:true', 'aria-labelledby:door-name'].forEach(p => el.setAttribute(...p.split(':')));
    el.innerHTML = `<div class="dr-dark"></div><div class="dr-row"><div class="dr-art"></div><div class="dr-text">
      <h2 class="dr-name" id="door-name"></h2><p class="dr-jp" lang="ja"></p><p class="dr-en"></p><p class="dr-lineJp" lang="ja"></p>
      <ul class="dr-list"></ul><div class="dr-lights"></div><div class="dr-go"><button type="button" class="dr-yes"></button><button type="button" class="dr-no"></button></div></div></div>`;
    doc.body.appendChild(el);
    $('.dr-dark').addEventListener('click', close);
    $('.dr-no').addEventListener('click', close);
    $('.dr-yes').addEventListener('click', () => {
      if (!current || root.performance.now() < readyAt) return;
      const { onYes, unlocked } = current;
      if (!unlocked) { close(); return; }
      sound('buttonPress'); hide(); if (onYes) onYes();
    });
    doc.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  }
  const sound = name => { if (root.UtsuSfx && typeof root.UtsuSfx[name] === 'function') root.UtsuSfx[name](); };
  function hide() { el.className = ''; current = null; }
  function close() {
    if (!current || root.performance.now() < readyAt) return;
    const { onClose } = current;
    hide(); sound('popupClose'); if (onClose) onClose();
  }

  // What the popup says. games: this week's count toward this kind of door.
  function words(id, unlocked) {
    const d = DOORS[id];
    if (unlocked) return { name: d.name, jp: d.jp, text: d.text || GAME_TEXT };
    const l = LOCKED[d.kind];
    // A locked world keeps its name to itself.
    return { name: l.name || d.name, jp: l.jp || d.jp, text: l.text, count: l.count };
  }

  // The three things the arcade needs (js/core/week-rules.js).
  function needs(games, { blitz = 0, daily = false }) {
    const one = (done, en, jp) => `<p class="dr-need${done ? ' done' : ''}">${done ? '✓' : '○'} ${en}<span lang="ja">${jp}</span></p>`;
    return one(games >= 9, `${games} of 9 ${LOCKED.game.count[0]}`, `${games} / 9 ${furi(LOCKED.game.count[1])}`)
      + one(blitz >= 3, `Blitz: ${blitz} of 3`, `ブリッツ ${blitz} / 3`)
      + one(!!daily, `Today’s Daily Check: ${daily ? 'done' : 'not yet'}`, `${furi('今日')}のデイリーチェック ${daily ? 'できた' : 'まだ'}`);
  }

  function open(id, options) {
    const d = DOORS[id]; if (!d) return false;
    if (!el) build();
    const unlocked = d.kind === 'house' || !!options.unlocked, w = words(id, unlocked), games = clamp(options.games || 0, 0, 9);
    current = Object.assign({}, options, { unlocked });
    readyAt = root.performance.now() + 450;            // the tap that opened it cannot answer it
    const art = $('.dr-art'); art.innerHTML = '';
    let pic;
    if (d.art === 'blocks') { pic = bakeBlocks(150); } else { pic = root.document.createElement('img'); pic.src = d.art; pic.alt = ''; }
    if (d.kind === 'game' || id === 'grimmerglen') pic.className = 'is-small';
    if (id === 'booha_dash') pic.className = '';
    if (id === 'booha_dash' || id === 'muenba' || id === 'utsuroba' || id === 'happy') pic.style.height = '100%';
    art.appendChild(pic);
    let i = 0;
    $('.dr-name').innerHTML = w.name.split(' ').map(part => `<b>${[...part].map(c => `<span style="--i:${i++}">${c}</span>`).join('')}</b>`).join(' ');
    $('.dr-jp').innerHTML = furi(w.jp);
    $('.dr-en').textContent = w.text[0];
    $('.dr-lineJp').innerHTML = furi(w.text[1]);
    const list = !unlocked && options.list && options.list.length === 9 ? options.list : null, stars = $('.dr-list');
    stars.hidden = !list;
    stars.innerHTML = (list || []).map(g => `<li class="${g.stars >= 2 ? 'done' : ''}" aria-label="${g.name}: ${Math.min(2, g.stars)} of 2 stars"><b><i>${'★'.repeat(Math.min(2, g.stars))}</i>${'★'.repeat(Math.max(0, 2 - g.stars))}</b>${g.name}</li>`).join('');
    const row = $('.dr-lights'); row.hidden = unlocked;
    row.innerHTML = unlocked ? '' : (list ? '' : Array.from({ length: 9 }, (_, n) => `<i class="${n < games ? 'on' : ''}"></i>`).join(''))
      + (d.kind === 'game' ? needs(games, options) : `<p>${games} of 9 ${w.count[0]}<span lang="ja">${games} / 9 ${furi(w.count[1])}</span></p>`);
    $('.dr-yes').innerHTML = unlocked ? 'Yes<small lang="ja">はい</small>' : 'OK<small lang="ja">わかった</small>';
    $('.dr-no').innerHTML = 'No<small lang="ja">いいえ</small>';
    $('.dr-no').hidden = !unlocked;
    const [x, y] = options.at || [root.innerWidth / 2, root.innerHeight / 2];
    el.style.setProperty('--c', `rgb(${d.colors[0]})`);
    el.style.setProperty('--x', `${x}px`); el.style.setProperty('--y', `${y}px`);
    el.style.setProperty('--fx', `${x - root.innerWidth * 0.23}px`); el.style.setProperty('--fy', `${y - root.innerHeight / 2}px`);
    el.className = 'is-open' + (unlocked ? '' : ' is-locked');
    sound(unlocked ? 'popupOpen' : 'lockedRattle');
    return true;
  }

  root.KarasukiDoors = Object.freeze({ DOORS, draw, open, close, words, isOpen: () => !!current });
})(typeof window !== 'undefined' ? window : globalThis);
