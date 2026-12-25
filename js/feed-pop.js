/* Feed Booha: every word that pops up, plus the streak counter.

   say(kind, opts)  the one big message. Only one at a time: a more important
                    one pushes the old one off, a patient one (wait) queues.
   note(text,x,y)   a small floating word in the playfield (bounces, points).
   setStreak(n)     the counter in the top right corner.
   Letters land one by one, each with its own small sound; the finished word
   thumps, then the letters scatter. The engine calls update (seconds), draw
   and drawStreak, and passes its sounds in through init().

   Same look as js/blocks-pop.js. The Japanese font file holds kana and a few
   kanji only (theme/feed_theme_1.css), so keep the Japanese words here in kana. */
(function () {
  'use strict';

  const FONT    = '"Booha Pop","Booha Pop JP",system-ui,sans-serif';
  const FONT_JP = '"Booha Pop JP",system-ui,sans-serif';
  const COLORS = {              // light top, strong bottom
    cream:  ['#ffffff', '#ffe3ad'],
    gold:   ['#fff8bb', '#ffb32d'],
    orange: ['#ffeaa6', '#ff7a2e'],
    pink:   ['#fff0fa', '#ff5eb8'],
    mint:   ['#effff3', '#44e4a1'],
    blue:   ['#effaff', '#50c6ff'],
    lilac:  ['#f8efff', '#ad8aff'],
    red:    ['#fff1ad', '#ff475a']
  };
  const EDGE = '#16091f', BODY = '#341744';
  const LAND = 0.19, LEAVE = 0.25;
  const CALM = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // enter: swoop from below, drop letter by letter, ripple, or swell.
  const EVENTS = {
    level:   { en: 'LEVEL',         jp: 'レベル',             color: 'mint',   enter: 'swoop',  rank: 1, size: 76, hold: 0.42, wait: true },
    room:    { enter: 'swoop', rank: 1, size: 84, hold: 0.95, wait: true },
    yum:     { en: 'MUNCH!',        jp: 'むしゃむしゃ！',        color: 'pink',   enter: 'ripple', rank: 2, size: 96, hold: 0.42 },
    chomp:   { en: 'CHOMP!',        jp: 'ぱくっ！',           color: 'orange', enter: 'ripple', rank: 2, size: 96, hold: 0.42 },
    gulp:    { en: 'GULP!',         jp: 'ごくん！',           color: 'blue',   enter: 'ripple', rank: 2, size: 104, hold: 0.42 },
    tasty:   { en: 'TASTY!',        jp: 'うまい！',           color: 'mint',   enter: 'ripple', rank: 2, size: 96, hold: 0.42 },
    lit:     { en: 'SPARKLING!',    jp: 'きらきら！',         color: 'gold',   enter: 'ripple', rank: 3, size: 84, hold: 0.5 },
    perfect: { en: 'PERFECT!',      jp: 'パーフェクト！',     color: 'gold',   enter: 'swell',  rank: 3, size: 92, hold: 0.5 },
    hot:     { en: 'HOT STREAK!',   jp: 'れんぞく３！',       color: 'gold',   enter: 'drop',   rank: 4, size: 76, hold: 0.5 },
    boo:     { en: 'BOO!',          jp: 'ばあっ！',           color: 'orange', enter: 'swell',  rank: 4, size: 132, hold: 0.55 },
    rush:    { en: 'SUGAR RUSH!',   jp: 'シュガーラッシュ！', color: 'pink',   enter: 'drop',   rank: 4, size: 76, hold: 0.5 },
    booha:   { en: 'BOOHA!',        jp: 'ブーハー！',         color: 'rainbow', enter: 'swell', rank: 4, size: 116, hold: 0.6 },
    wild:    { en: 'UNSTOPPABLE!',  jp: 'とまらない！',       color: 'rainbow', enter: 'drop',  rank: 4, size: 72, hold: 0.55 },
    chapter: { en: 'SO FULL!',     jp: 'おなかいっぱい！',   color: 'rainbow', enter: 'ripple', rank: 5, size: 92, hold: 0.75 },
    giant:   { en: 'GIANT GULP!',  jp: 'でっかいごくん！',   color: 'rainbow', enter: 'swell',  rank: 5, size: 84, hold: 0.55 },
    finale:  { en: 'SO... FULL...', jp: 'おなかがぱんぱん！',         color: 'gold',   enter: 'swell',  rank: 6, size: 80, hold: 1.5 },
    burp:    { en: 'BUUUURP!!',    jp: 'げえーーっぷ！',     color: 'rainbow', enter: 'swell',  rank: 7, size: 104, hold: 1.6 },
    close:   { en: 'SO CLOSE!',     jp: 'おしい！',           color: 'lilac',  enter: 'drop',   rank: 5, size: 80, hold: 0.3, sad: true },
    miss:    { en: 'OOPS!',         jp: 'ざんねん！',         color: 'red',    enter: 'drop',   rank: 5, size: 100, hold: 0.3, sad: true }
  };
  const YUMS = ['yum', 'chomp', 'gulp', 'tasty'];
  const TIERS = [[10, 'rainbow'], [7, 'pink'], [5, 'orange'], [3, 'gold'], [2, 'cream']];

  let active = null, waiting = [], notes = [], shards = [];
  let streak = 0, pulse = 0, clock = 0, yumAt = 0, cornerX = 486;
  let sounds = { letter() {}, word() {} };

  const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
  const back = t => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
  const hue = i => [`hsl(${(clock * 160 + i * 38) % 360},100%,88%)`, `hsl(${(clock * 160 + i * 38) % 360},95%,62%)`];

  function init(options) {
    if (options && options.sounds) sounds = Object.assign(sounds, options.sounds);
    if (document.fonts && document.fonts.load) {
      document.fonts.load('40px "Booha Pop"', 'BOOHA! LEVEL 10').catch(() => {});
      document.fonts.load('24px "Booha Pop JP"', 'ブーハー！おいしい！').catch(() => {});
    }
  }

  // Which word a catch earns. Streak milestones first, then all
  // three lights, then PERFECT, then the yums.
  function wordForCatch(count, perfect, allLights) {
    if (count === 3) return 'hot';
    if (count === 5) return 'boo';
    if (count === 7) return 'rush';
    if (count === 10) return 'booha';
    if (count > 10 && count % 5 === 0) return 'wild';
    if (allLights) return 'lit';
    if (perfect) return 'perfect';
    return YUMS[yumAt++ % YUMS.length];
  }

  function say(kind, opts) {
    const event = EVENTS[kind];
    if (!event) return;
    if (kind === 'room' && !opts) return;
    const en = kind === 'level' ? `LEVEL ${opts && opts.number}` : kind === 'room' ? opts.en : event.en;
    const letters = Array.from(en);
    const gap = letters.length > 9 ? 0.034 : 0.045;
    const p = Object.assign({}, event, {
      kind, en, letters, gap, t: 0, landed: 0, thumped: false, waited: 0,
      jp: kind === 'level' ? `レベル ${opts && opts.number}` : kind === 'room' ? opts.jp : event.jp,
      color: kind === 'room' ? opts.color : event.color,
      pitch: (opts && opts.pitch) || 0
    });
    p.complete = (letters.length - 1) * gap + LAND;
    p.duration = p.complete + event.hold + LEAVE;
    if (!active || p.rank > active.rank) { active = p; return; }
    if (p.wait) { waiting = [p]; return; }
    active = p;                 // same or lower rank but the newest news: replace
  }

  function note(text, x, y, color) {
    notes.push({ text, x, y, color: color || 'gold', t: 0 });
    if (notes.length > 6) notes.shift();
  }

  // A rank slammed down at a slight angle, with its Japanese under it.
  function stamp(text, jp, x, y, color) { notes.push({ text, jp, x, y, color, t: 0, stamp: true }); }

  function setStreak(count) {
    if (count === streak) return;
    if (count > streak) pulse = 1;
    else if (streak >= 2 && !CALM) {          // a lost streak crumbles
      Array.from('×' + streak).forEach((c, i) => shards.push({
        c, x: cornerX - 24 + i * 26, y: 122, vx: (i - 1) * 70 - 30, vy: -180 - i * 40, turn: 0, t: 0
      }));
    }
    streak = count;
  }

  function update(dt) {
    clock += dt;
    pulse = Math.max(0, pulse - dt * 3.2);
    waiting.forEach(p => { p.waited += dt; });
    waiting = waiting.filter(p => p.waited < 2);
    const p = active;
    if (p) {
      p.t += dt;
      while (p.landed < p.letters.length && p.t >= p.landed * p.gap + LAND * 0.7) {
        if (p.letters[p.landed] !== ' ') sounds.letter(p.landed, p);
        p.landed++;
      }
      if (!p.thumped && p.t >= p.complete) { p.thumped = true; sounds.word(p); }
      if (p.t >= p.duration) active = waiting.shift() || null;
    }
    notes.forEach(n => { n.t += dt; });
    notes = notes.filter(n => n.t < (n.stamp ? 1.9 : 1.05));
    shards.forEach(s => { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 900 * dt; s.turn += dt * s.vx / 14; });
    shards = shards.filter(s => s.t < 0.9);
  }

  function word(ctx, text, x, y, size, face, font) {
    ctx.font = `${size}px ${font || FONT}`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.26; ctx.strokeStyle = EDGE;
    ctx.strokeText(text, x, y + size * 0.07);
    ctx.lineWidth = size * 0.15; ctx.strokeStyle = BODY;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = face;
    ctx.fillText(text, x, y);
  }

  function faceOf(ctx, color, size, i) {
    const pair = color === 'rainbow' ? hue(i || 0) : COLORS[color];
    const g = ctx.createLinearGradient(0, -size * 0.42, 0, size * 0.38);
    g.addColorStop(0.24, pair[0]); g.addColorStop(0.82, pair[1]);
    return g;
  }

  function draw(ctx, W, H) {
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const n of notes) {
      if (n.stamp) { drawStamp(ctx, n, W); continue; }
      const u = clamp(n.t / 0.16), out = clamp((n.t - 0.75) / 0.3);
      const s = CALM ? 1 : Math.max(0.01, back(u));
      ctx.save();
      ctx.globalAlpha = u * (1 - out);
      ctx.translate(n.x, n.y - (CALM ? 0 : n.t * 46)); ctx.scale(s, s);
      word(ctx, n.text, 0, 0, 38, faceOf(ctx, n.color, 38));
      ctx.restore();
    }
    drawBig(ctx, W, H);
    ctx.restore();
  }

  function drawStamp(ctx, n, W) {
    const size = 58, u = clamp(n.t / 0.14), s = CALM ? 1 : 1 + (1 - u) * 1.6 + (u >= 1 ? 0.1 * Math.sin((n.t - 0.14) * 24) * Math.exp(-(n.t - 0.14) * 8) : 0);
    ctx.save();
    ctx.font = `${size}px ${FONT}`;
    const half = ctx.measureText(n.text).width / 2 + 14;
    ctx.globalAlpha = u * (1 - clamp((n.t - 1.65) / 0.25));
    ctx.translate(Math.max(half, Math.min(W - half, n.x)), n.y);     // never off the stage
    if (!CALM) ctx.rotate(-0.07);
    ctx.scale(s, s);
    word(ctx, n.text, 0, 0, size, faceOf(ctx, n.color, size));
    word(ctx, n.jp, 0, size * 0.72, 22, '#fff', FONT_JP);
    ctx.restore();
  }

  function drawBig(ctx, W, H) {
    const p = active;
    if (!p || p.t <= 0) return;
    const size = p.size, jpSize = 27;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.font = `${size}px ${FONT}`;
    const widths = p.letters.map(c => ctx.measureText(c).width);
    const total = widths.reduce((n, w) => n + w, 0);
    const fit = Math.min(W > 1000 ? 1.25 : 1, (W - 44) / (total + size * 0.3));
    ctx.translate(W / 2, H * 0.44);
    ctx.scale(fit, fit);
    if (!CALM) ctx.rotate(-0.035);
    const gone = clamp((p.t - p.duration + LEAVE) / LEAVE);
    const placed = [];
    let x = -total / 2;
    for (let i = 0; i < p.letters.length; i++) {
      const c = p.letters[i], cx = x + widths[i] / 2;
      x += widths[i];
      const u = clamp((p.t - i * p.gap) / LAND);
      if (!u || c === ' ') continue;
      let s = 1, dx = 0, dy = 0, turn = 0;
      if (!CALM) {
        s = back(u);
        if (p.enter === 'drop')  { s = 1 + 1.3 * (1 - u); dy = -size * 1.35 * (1 - u * u); }
        if (p.enter === 'swoop') { dy = (1 - back(u)) * size; turn = (1 - u) * 0.7; }
        if (p.enter === 'swell') s *= 1 + 0.22 * Math.sin(u * Math.PI);
        if (u >= 1) {
          const w = p.t - i * p.gap - LAND;
          dy += Math.sin(w * 15 - i * 0.65) * size * (p.enter === 'ripple' ? 0.11 : 0.045) * Math.exp(-w * 3);
          if (p.enter === 'swell') s *= 1 + 0.07 * Math.sin(clamp(w / 0.35) * Math.PI);
        }
        dx = gone * gone * size * (i % 2 ? 0.65 : -0.65);
        dy -= gone * gone * size * (0.55 + (i % 3) * 0.35);
        turn += gone * (i % 2 ? 0.8 : -0.8);
        s *= 1 - gone * 0.75;
      }
      placed.push({ c, i, x: cx + dx, y: dy, s: Math.max(0.01, s), turn, a: clamp(u * 5) * (1 - gone) });
    }
    // Every outline first, so a bouncing letter never covers its neighbour's face.
    ctx.font = `${size}px ${FONT}`;
    const face = faceOf(ctx, p.color, size);
    for (let layer = 0; layer < 3; layer++) {
      ctx.lineWidth = size * (layer === 0 ? 0.25 : 0.17);
      ctx.strokeStyle = layer === 0 ? EDGE : BODY;
      for (const l of placed) {
        ctx.save(); ctx.globalAlpha = l.a;
        ctx.translate(l.x, l.y + (layer === 0 ? size * 0.085 : 0));
        ctx.rotate(l.turn); ctx.scale(l.s, l.s);
        if (layer < 2) ctx.strokeText(l.c, 0, 0);
        else { ctx.fillStyle = p.color === 'rainbow' ? faceOf(ctx, 'rainbow', size, l.i) : face; ctx.fillText(l.c, 0, 0); }
        ctx.restore();
      }
    }
    const jpIn = clamp((p.t - p.complete + 0.04) / 0.16);
    if (jpIn > 0) {
      const s = (CALM ? 1 : Math.max(0.01, back(jpIn))) / fit;
      ctx.globalAlpha = jpIn * (1 - gone);
      ctx.translate(0, size * 0.61 + (jpSize * 0.6) / fit);
      ctx.scale(s, s);
      word(ctx, p.jp, 0, 0, jpSize, '#fff', FONT_JP);
    }
    ctx.restore();
  }

  // Drawn behind the ropes and candy, in the corner no rope hangs from.
  function drawStreak(ctx) {
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const s of shards) {
      ctx.save(); ctx.globalAlpha = 1 - s.t / 0.9;
      ctx.translate(s.x, s.y); ctx.rotate(s.turn);
      word(ctx, s.c, 0, 0, 40, '#b9aec4');
      ctx.restore();
    }
    if (streak >= 2) {
      const color = TIERS.find(t => streak >= t[0])[1];
      const k = CALM ? 0 : pulse;
      const size = Math.min(58, 40 + streak * 1.8);
      ctx.translate(cornerX, 122);
      ctx.save();
      ctx.rotate(k * (streak % 2 ? 0.16 : -0.16) - 0.06); ctx.scale(1 + k * 0.55, 1 + k * 0.55);
      const text = '×' + streak;
      ctx.font = `${size}px ${FONT}`;
      const fit = Math.min(1, 92 / ctx.measureText(text).width);
      ctx.scale(fit, fit);
      word(ctx, text, 0, 0, size, faceOf(ctx, color, size));
      ctx.restore();
      word(ctx, 'れんぞく', 0, size * 0.5 + 15, 15, '#fff', FONT_JP);
    }
    ctx.restore();
  }

  // Words and floating notes go; the streak counter stays.
  function clear() { active = null; waiting = []; notes = []; }

  window.FeedPop = {
    setStage(width) { cornerX = width - 54; },
    init, say, note, stamp, setStreak, update, draw, drawStreak, clear, wordForCatch,
    state: () => ({ active: active && active.kind, waiting: waiting.map(p => p.kind), streak, notes: notes.length, shards: shards.length }),
    EVENTS
  };
})();
