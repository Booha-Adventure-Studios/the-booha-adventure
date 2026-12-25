/* Booha Destruction: every word that pops up.

   say(kind, opts)  the one big message. Only one at a time: a more important
                    one pushes the old one off, a patient one (wait) queues.
   note(text,x,y)   a small word that floats up from a block (x3, NOPE!).
   wordForCount(n)  the word n blocks in one shot earns, if any.
   Letters land one by one, each with its own small sound; the finished word
   thumps, then the letters scatter. The engine calls update (seconds) and draw,
   and passes its sounds in through init().

   Same look as js/feed-pop.js and js/blocks-pop.js. The Japanese font file holds
   kana and a few kanji only, so keep the Japanese words here in kana. */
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
  const LAND = 0.19, LEAVE = 0.25, HEIGHT = 0.31;       // HEIGHT: above the towers, below the numbers
  const CALM = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // enter: swoop from below, drop letter by letter, ripple, or swell.
  const EVENTS = {
    level:  { en: 'LEVEL',         jp: 'レベル',             color: 'mint',    enter: 'swoop',  rank: 1, size: 92,  hold: 0.5 },
    boss:   { en: 'BOSS TOWER!',   jp: 'ボスタワー！',       color: 'red',     enter: 'drop',   rank: 1, size: 100, hold: 0.7 },
    miss:   { en: 'WHOOSH!',       jp: 'スカッ！',           color: 'lilac',   enter: 'swoop',  rank: 2, size: 84,  hold: 0.25, sad: true },
    boo:    { en: 'BOO!',          jp: 'ばあっ！',           color: 'gold',    enter: 'swell',  rank: 3, size: 120, hold: 0.3 },
    last:   { en: 'LAST BOOHA!',   jp: 'さいごのブーハー！', color: 'red',     enter: 'swell',  rank: 2, size: 88,  hold: 0.5, wait: true },
    crash:  { en: 'CRASH!',        jp: 'ガシャーン！',       color: 'gold',    enter: 'drop',   rank: 3, size: 104, hold: 0.35 },
    smash:  { en: 'SMASH!',        jp: 'バキバキ！',         color: 'orange',  enter: 'ripple', rank: 4, size: 116, hold: 0.4 },
    kaboom: { en: 'KABOOM!',       jp: 'ドッカーン！',       color: 'pink',    enter: 'swell',  rank: 5, size: 126, hold: 0.5 },
    mayhem: { en: 'TOTAL MAYHEM!', jp: 'めちゃくちゃ！',     color: 'rainbow', enter: 'drop',   rank: 6, size: 110, hold: 0.6 },
    gold:   { en: 'GOLD FIRST!',   jp: 'きんを ゲット！',    color: 'gold',    enter: 'swell',  rank: 7, size: 104, hold: 0.6 },
    won:    { en: 'FLATTENED!',    jp: 'ぜんぶ こわした！',  color: 'rainbow', enter: 'ripple', rank: 8, size: 124, hold: 0.9 },
    close:  { en: 'SO CLOSE!',     jp: 'おしい！',           color: 'lilac',   enter: 'drop',   rank: 7, size: 104, hold: 0.6, sad: true },
    lost:   { en: 'OH NO!',        jp: 'ざんねん！',         color: 'red',     enter: 'drop',   rank: 7, size: 110, hold: 0.6, sad: true }
  };
  const COUNTS = [[12, 'mayhem'], [8, 'kaboom'], [5, 'smash'], [3, 'crash']];

  let active = null, waiting = [], notes = [], clock = 0;
  let sounds = { letter() {}, word() {} };

  const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
  const back = t => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
  const hue = i => [`hsl(${(clock * 160 + i * 38) % 360},100%,88%)`, `hsl(${(clock * 160 + i * 38) % 360},95%,62%)`];

  function init(options) {
    if (options && options.sounds) sounds = Object.assign(sounds, options.sounds);
    if (document.fonts && document.fonts.load) {
      document.fonts.load('40px "Booha Pop"', 'KABOOM! LEVEL 10').catch(() => {});
      document.fonts.load('24px "Booha Pop JP"', 'ドッカーン！レベル').catch(() => {});
    }
  }

  const wordForCount = n => { const hit = COUNTS.find(c => c[0] === n); return hit ? hit[1] : ''; };

  function say(kind, opts) {
    const event = EVENTS[kind];
    if (!event) return;
    const n = opts && opts.number, tail = kind === 'level' ? ` ${n}` : '';
    const letters = Array.from(event.en + tail);
    const gap = letters.length > 9 ? 0.034 : 0.045;
    const p = Object.assign({}, event, { kind, letters, gap, t: 0, landed: 0, thumped: false, waited: 0, jp: event.jp + tail, pitch: event.rank });
    p.complete = (letters.length - 1) * gap + LAND;
    p.duration = p.complete + event.hold + LEAVE;
    if (!active || p.rank > active.rank) { active = p; return; }
    if (p.wait) { waiting = [p]; return; }
    if (p.rank === active.rank) active = p;       // a smaller word never cuts off a bigger one
  }

  function note(text, x, y, color) {
    notes.push({ text, x, y, color: color || 'gold', t: 0 });
    if (notes.length > 7) notes.shift();
  }

  function update(dt) {
    clock += dt;
    waiting.forEach(p => { p.waited += dt; });
    waiting = waiting.filter(p => p.waited < 2.5);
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
    notes = notes.filter(n => n.t < 0.95);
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
    if (!active && !notes.length) return;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const n of notes) {
      const u = clamp(n.t / 0.14), out = clamp((n.t - 0.65) / 0.3), s = CALM ? 1 : Math.max(0.01, back(u));
      ctx.save();
      ctx.globalAlpha = u * (1 - out);
      ctx.translate(clamp(n.x, 60, W - 60), n.y - (CALM ? 0 : n.t * 52)); ctx.scale(s, s);
      word(ctx, n.text, 0, 0, 36, faceOf(ctx, n.color, 36));
      ctx.restore();
    }
    drawBig(ctx, W, H);
    ctx.restore();
  }

  function drawBig(ctx, W, H) {
    const p = active;
    if (!p || p.t <= 0) return;
    const size = p.size, jpSize = 30;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.font = `${size}px ${FONT}`;
    const widths = p.letters.map(c => ctx.measureText(c).width);
    const total = widths.reduce((n, w) => n + w, 0);
    const fit = Math.min(1, (W - 80) / (total + size * 0.3));
    ctx.translate(W / 2, H * HEIGHT);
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

  // The first few flights only: a hand-sized TAP! that keeps up with the ghost.
  function tapHint(ctx, x, y, radius) {
    const beat = CALM ? 0.5 : (clock * 1.8) % 1;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.globalAlpha = 1 - beat; ctx.lineWidth = 6; ctx.strokeStyle = '#fff';
    ctx.beginPath(); ctx.arc(x, y, radius + 8 + beat * 42, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.translate(x, y - radius - 62);
    const s = CALM ? 1 : 1 + 0.1 * Math.sin(clock * 11);
    ctx.scale(s, s);
    word(ctx, 'TAP!', 0, 0, 58, faceOf(ctx, 'mint', 58));
    word(ctx, 'タップ！', 0, 39, 23, '#fff', FONT_JP);
    ctx.restore();
  }

  function clear() { active = null; waiting = []; notes = []; }

  window.DestructionPop = {
    init, say, note, update, draw, clear, tapHint, wordForCount, EVENTS,
    state: () => ({ active: active && active.kind, waiting: waiting.map(p => p.kind), notes: notes.length })
  };
})();
