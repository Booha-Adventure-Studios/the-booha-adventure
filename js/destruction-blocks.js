/* Booha Destruction: the six kinds of block, how they look and what they do.

     Cracker   crunch! One good hit.
     Bubble    pops at the lightest touch, and whatever it held up comes down.
               Ghosts fly straight through.
     Jelly     bouncy. Ghosts fly off it faster than they came, and it never
               breaks by falling.
     Bell      three hits, each one a note higher.
     Whoopee   the cushion. When it goes it shoves everything beside it away.
     Hiccup    one hit gives it the hiccups: it jumps by itself, lands on things
               and wears itself out.

   The engine calls: hurts, bounce (a ghost met it), after (it was damaged),
   step (every step), pose, paint, pips (drawing). It hands over its tools once,
   through init(kit). Gold is a color over any kind, not a kind. */
(function () {
  'use strict';

  const PUFF_REACH = 78, HIC_WAIT = 38, HIC_JUMP = 10.5;
  const LOOK = {
    cracker: { base: '#e6ab5e', light: '#fbd592', dark: '#a8662b', edge: '#7d4517', spark: '#ffdc9a', chip: '#d49546' },
    bubble:  { base: '#bfeaff', light: '#f2fbff', dark: '#6fb4e6', edge: '#e6f8ff', spark: '#e8faff', chip: '#a0d8ef' },
    jelly:   { base: '#ff79bb', light: '#ffc0df', dark: '#c93783', edge: '#8c1f59', spark: '#ffb5dc', chip: '#ff8fc6' },
    bell:    { base: '#92abc2', light: '#e4eff8', dark: '#4d647c', edge: '#2b3b4d', spark: '#e3f0fb', chip: '#a9bfd2' },
    whoopee: { base: '#ee4b5f', light: '#ff919c', dark: '#a51c38', edge: '#610d22', spark: '#ffb3a8', chip: '#d93450' },
    hiccup:  { base: '#8fd95a', light: '#d2f7a4', dark: '#6a48b5', edge: '#2d1b5c', spark: '#dcffa8', chip: '#8b63d8' }
  };
  const GOLD = { base: '#ffc93d', light: '#fff0a8', dark: '#c47d0c', edge: '#8a4a00', spark: '#fff0a8', chip: '#ffc93d' };
  const HITS = { cracker: 1, bubble: 1, jelly: 2, bell: 3, whoopee: 1, hiccup: 3 };
  // How fast a ghost has to be going to hurt it.
  const NEEDS = { cracker: 7, bubble: 0, jelly: 5, bell: 11, whoopee: 4, hiccup: 5 };
  const INFO = {
    cracker: { name: 'Cracker', jpName: 'クラッカー', trick: 'Crunch!', trickJP: 'サクッ！' },
    bubble:  { name: 'Bubble',  jpName: 'あわ', trick: 'Touch it: pop!', trickJP: 'さわると パチン！' },
    jelly:   { name: 'Jelly',   jpName: 'ゼリー', trick: 'Boing! You bounce', trickJP: 'ボヨーン！ はねかえる' },
    bell:    { name: 'Bell',    jpName: 'ベル', trick: 'Hit it three times', trickJP: '３かい あてよう' },
    whoopee: { name: 'Whoopee cushion', jpName: 'ブーブークッション', trick: 'Pffft! It pushes', trickJP: 'ブーッ！ まわりを とばす' },
    hiccup:  { name: 'Hiccup',  jpName: 'しゃっくり', trick: 'Hic! It jumps', trickJP: 'ヒック！ はねる' }
  };
  let k = null;

  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const look = block => (block.gold ? GOLD : LOOK[block.look || block.material] || LOOK.cracker);

  // ── A ghost meets one ──────────────────────────────────────
  const hurts = (block, speed) => speed > (NEEDS[block.material] ?? 7);
  const bounce = block => (block.material === 'jelly' ? 1.16 : null);

  // ── It was damaged ─────────────────────────────────────────
  function after(block, x, y) {
    const kind = block.material;
    if (kind === 'bell') k.sound('ring', { n: Math.round((block.maxHp - Math.max(0, block.hp)) * (3 / block.maxHp)), x: block.x });
    if (kind === 'jelly') { block.wobble = 1; if (!block.broken) k.sound('boing', { x: block.x }); }
    if (kind === 'hiccup' && !block.broken) block.hic = HIC_WAIT;
    if (kind === 'whoopee' && block.broken) puff(block);
  }
  // Pffft. Neighbours slide away and break where they land, ghosts get a push.
  function puff(block) {
    const left = block.x - block.w / 2, right = block.x + block.w / 2, top = block.y - block.h / 2, bottom = block.y + block.h / 2;
    k.sound('pfft', { x: block.x }); k.shake(6); k.note('PFFFT!', block.x, top - 14, 'pink');
    [-1, 1].forEach(side => { for (let i = 0; i < 3; i++) k.puff(block.x + side * (block.w / 2 + 6), block.y + (i - 1) * 9, side); });
    k.gs.blocks.forEach(other => {
      if (other === block || other.broken || other.clump || other.frozen || k.adrift(other)) return;
      const gapX = Math.max(left - (other.x + other.w / 2), other.x - other.w / 2 - right, 0), gapY = Math.max(top - (other.y + other.h / 2), other.y - other.h / 2 - bottom, 0);
      if (Math.hypot(gapX, gapY) > PUFF_REACH) return;
      const side = Math.sign(other.x - block.x) || 1, heavy = other.material === 'bell' ? 0.6 : 1;
      Object.assign(other, { falling: true, thrown: true, vx: side * 7 * heavy, vy: -4.5 * heavy, shake: 1, hitFlash: 1 });
    });
    const b = k.gs.booha;
    if (b && b.launched && !b.leaving && !b.stuck && !b.pull && Math.hypot(b.x - block.x, b.y - block.y) < PUFF_REACH + 60) { b.vx += Math.sign(b.x - block.x || -1) * 6; b.vy -= 5; }
    k.support();
  }

  // ── Every step: wobbles settle, hiccups come ───────────────
  function step() {
    k.gs.blocks.forEach(block => {
      if (block.wobble) block.wobble = block.wobble < 0.03 ? 0 : block.wobble * 0.94;
      if (!block.hic || block.broken || block.falling || block.clump || block.frozen || k.adrift(block)) return;
      if (--block.hic > 0) return;
      block.hic = 0;
      k.sound('hic', { x: block.x }); k.note('HIC!', block.x, block.y - block.h / 2 - 12, 'mint');
      const top = block.y - block.h / 2;
      Object.assign(block, { falling: true, thrown: true, hop: true, vy: -HIC_JUMP, vx: 0 });
      k.gs.blocks.forEach(up => {                // what stood on it gets tossed too
        if (up === block || up.broken || up.falling || up.clump || k.adrift(up) || Math.abs(up.y + up.h / 2 - top) > 16) return;
        if (Math.abs(up.x - block.x) < (up.w + block.w) / 2 - 4) Object.assign(up, { falling: true, vy: -HIC_JUMP - 1 });
      });
      k.support();
    });
  }
  const busy = block => !block.broken && !!block.hic;

  // ── Drawing ────────────────────────────────────────────────
  // How it is standing just now: scaled from its feet.
  function pose(block, now) {
    if (block.wobble) { const w = Math.sin(now * 0.028) * block.wobble * 0.16; return { sx: 1 + w, sy: 1 - w, x: 0 }; }
    if (block.hic && block.hic < 16 && !block.broken) { const u = 1 - block.hic / 16; return { sx: 1 + u * 0.1, sy: 1 - u * 0.2, x: Math.sin(block.hic * 2.4) * 2 }; }
    if (block.hop && block.vy < 0) return { sx: 0.92, sy: 1.12, x: 0 };
    return null;
  }
  function box(c, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(r, 1); c.arcTo(w - 1, 1, w - 1, h - 1, r); c.arcTo(w - 1, h - 1, 1, h - 1, r); c.arcTo(1, h - 1, 1, 1, r); c.arcTo(1, 1, w - 1, 1, r); c.closePath();
  }
  function shade(c, h, p, mid) { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, p.light); g.addColorStop(mid || 0.4, p.base); g.addColorStop(1, p.dark); return g; }
  const dot = (c, x, y, r, color) => { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };

  const PAINT = {
    // A biscuit: bumpy toasted edge and rows of little holes.
    cracker(c, w, h, p) {
      const bump = 5, nx = Math.max(2, Math.round(w / 11)), ny = Math.max(2, Math.round(h / 11));
      const rim = () => {
        c.beginPath();
        for (let i = 0; i < nx; i++) dotPath(c, bump + (w - 2 * bump) * (i + 0.5) / nx, bump, (w - 2 * bump) / nx / 2 + 0.6);
        for (let i = 0; i < nx; i++) dotPath(c, bump + (w - 2 * bump) * (i + 0.5) / nx, h - bump, (w - 2 * bump) / nx / 2 + 0.6);
        for (let i = 0; i < ny; i++) dotPath(c, bump, bump + (h - 2 * bump) * (i + 0.5) / ny, (h - 2 * bump) / ny / 2 + 0.6);
        for (let i = 0; i < ny; i++) dotPath(c, w - bump, bump + (h - 2 * bump) * (i + 0.5) / ny, (h - 2 * bump) / ny / 2 + 0.6);
      };
      c.save(); box(c, w, h, 7); c.clip();
      rim(); c.fillStyle = p.dark; c.fill(); c.strokeStyle = p.edge; c.lineWidth = 1.5; c.stroke();
      c.restore();
      c.save(); c.translate(3, 3); box(c, w - 6, h - 6, 6); c.fillStyle = shade(c, h - 6, p, 0.35); c.fill(); c.restore();
      const cols = Math.max(1, Math.floor((w - 14) / 17)), rows = Math.max(1, Math.floor((h - 10) / 17));
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const x = w * (i + 0.5) / cols, y = h * (j + 0.5) / rows; dot(c, x, y + 0.8, 2.5, p.light); dot(c, x, y, 2.1, p.edge); }
    },
    bubble(c, w, h, p) {
      box(c, w, h, Math.min(w, h) * 0.42); const g = c.createRadialGradient(w * 0.4, h * 0.35, 1, w / 2, h / 2, Math.max(w, h) * 0.6);
      g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(0.65, 'rgba(170,225,255,0.3)'); g.addColorStop(1, 'rgba(190,235,255,0.72)');
      c.fillStyle = g; c.fill(); c.save(); box(c, w, h, Math.min(w, h) * 0.42); c.clip();
      const ring = c.createLinearGradient(0, 0, w, h); ['#ff9ecb', '#ffe58a', '#8df0c0', '#8fc3ff', '#d6a6ff'].forEach((col, i) => ring.addColorStop(i / 4, col));
      c.strokeStyle = p === GOLD ? p.base : ring; c.lineWidth = 7; box(c, w, h, Math.min(w, h) * 0.42); c.stroke(); c.restore();
      c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 3.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(w * 0.2, h * 0.42); c.quadraticCurveTo(w * 0.22, h * 0.22, w * 0.42, h * 0.2); c.stroke();
      dot(c, w * 0.76, h * 0.74, Math.min(3.5, h * 0.1), 'rgba(255,255,255,0.9)');
    },
    jelly(c, w, h, p) {
      box(c, w, h, 13); c.fillStyle = shade(c, h, p, 0.5); c.globalAlpha = 0.92; c.fill(); c.globalAlpha = 1; c.strokeStyle = p.edge; c.lineWidth = 2; c.stroke();
      c.save(); box(c, w, h, 13); c.clip(); c.fillStyle = 'rgba(255,255,255,0.5)';
      const s = Math.min(14, h * 0.26); c.beginPath(); c.ellipse(w * 0.36, s * 0.8 + 3, Math.max(5, w * 0.24), s * 0.42, 0, 0, Math.PI * 2); c.fill();
      for (let i = 0, n = Math.max(3, Math.round(w * h / 700)); i < n; i++) dot(c, 7 + (i * 37 % Math.max(1, w - 14)), h * 0.42 + (i * 23 % Math.max(1, h * 0.5)), 1.6 + i % 3, 'rgba(255,255,255,0.3)');
      c.restore();
    },
    // Shiny metal, with a bell on it.
    bell(c, w, h, p) {
      box(c, w, h, 6); c.fillStyle = shade(c, h, p, 0.28); c.fill(); c.strokeStyle = p.edge; c.lineWidth = 2.5; c.stroke();
      c.save(); box(c, w, h, 6); c.clip();
      c.fillStyle = 'rgba(255,255,255,0.3)'; c.beginPath(); c.moveTo(w * 0.12, 0); c.lineTo(w * 0.3, 0); c.lineTo(w * 0.3 - h * 0.4, h); c.lineTo(w * 0.12 - h * 0.4, h); c.fill();
      [[6, 6], [w - 6, 6], [6, h - 6], [w - 6, h - 6]].forEach(([x, y]) => { if (w > 34 && h > 22) dot(c, x, y, 2, p.edge); });
      const s = clamp(Math.min(w, h) * 0.34, 6, 17); c.translate(w / 2, h / 2 - (h > 34 ? 3 : 0)); c.fillStyle = p.edge;
      c.beginPath(); c.moveTo(-s, s * 0.55); c.quadraticCurveTo(-s * 0.62, s * 0.3, -s * 0.6, -s * 0.2); c.quadraticCurveTo(-s * 0.5, -s, 0, -s); c.quadraticCurveTo(s * 0.5, -s, s * 0.6, -s * 0.2); c.quadraticCurveTo(s * 0.62, s * 0.3, s, s * 0.55); c.closePath(); c.fill(); dot(c, 0, s * 0.74, s * 0.24, p.edge);
      c.restore();
    },
    // A rubber cushion with its spout.
    whoopee(c, w, h, p) {
      const out = Math.min(12, w * 0.2), body = w - out;
      c.fillStyle = p.dark; c.strokeStyle = p.edge; c.lineWidth = 2;
      c.beginPath(); c.moveTo(body - 6, h * 0.36); c.lineTo(w - 1, h * 0.24); c.lineTo(w - 1, h * 0.76); c.lineTo(body - 6, h * 0.64); c.closePath(); c.fill(); c.stroke();
      box(c, body, h, Math.min(body, h) * 0.46); c.fillStyle = shade(c, h, p, 0.42); c.fill(); c.stroke();
      c.save(); c.translate(5, 5); box(c, body - 10, h - 10, Math.min(body, h) * 0.36); c.setLineDash([5, 4]); c.strokeStyle = p.light; c.lineWidth = 1.6; c.stroke(); c.restore();
      const size = clamp(Math.min(body / 4.2, h * 0.42), 0, 17);
      if (size >= 8 && p !== GOLD) { c.fillStyle = '#fff4e2'; c.font = `400 ${size}px "Booha Pop","Arial Black",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('PFFT', body / 2, h / 2 + 1); }
    },
    // Green and purple stripes on a spring.
    hiccup(c, w, h, p) {
      const foot = Math.min(10, h * 0.22), top = h - foot;
      c.strokeStyle = p.edge; c.lineWidth = 3; c.lineJoin = 'round'; c.beginPath(); const n = Math.max(4, Math.round(w / 9)); for (let i = 0; i <= n; i++) c.lineTo(4 + (w - 8) * i / n, i % 2 ? h - 1.5 : top); c.stroke();
      box(c, w, top + 1, 9); c.fillStyle = shade(c, top, { light: p.light, base: p.base, dark: p.base }, 0.4); c.fill();
      c.save(); box(c, w, top + 1, 9); c.clip(); c.fillStyle = p.dark; for (let x = -top; x < w; x += 26) { c.beginPath(); c.moveTo(x, top); c.lineTo(x + 11, top); c.lineTo(x + 11 + top * 0.6, 0); c.lineTo(x + top * 0.6, 0); c.fill(); } c.restore();
      box(c, w, top + 1, 9); c.strokeStyle = p.edge; c.lineWidth = 2; c.stroke();
      const size = clamp(Math.min(w / 2.9, top * 0.6), 0, 20);
      if (size >= 8 && p !== GOLD) { c.font = `400 ${size}px "Booha Pop","Arial Black",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 5; c.strokeStyle = p.edge; c.strokeText('HIC!', w / 2, top / 2 + 1); c.fillStyle = '#fff'; c.fillText('HIC!', w / 2, top / 2 + 1); }
    }
  };
  function dotPath(c, x, y, r) { c.moveTo(x + r, y); c.arc(x, y, r, 0, Math.PI * 2); }

  // Each size of each kind is painted once and kept.
  const kept = new Map();
  function paint(block) {
    const w = Math.max(1, Math.ceil(block.w)), h = Math.max(1, Math.ceil(block.h)), kind = PAINT[block.look || block.material] ? block.look || block.material : 'cracker';
    const key = `${kind}|${block.gold ? 1 : 0}|${w}|${h}`;
    if (kept.has(key)) return kept.get(key);
    const out = document.createElement('canvas'); out.width = w * 2; out.height = h * 2;      // twice as fine: screens are sharper than the stage
    const c = out.getContext('2d'); c.scale(2, 2);
    PAINT[kind](c, w, h, look(block));
    kept.set(key, out);
    return out;
  }
  // One dot for each hit it still takes.
  function pips(ctx, block, x, y) {
    const n = Math.ceil(block.maxHp), left = Math.ceil(block.hp), r = Math.min(4, block.w / n / 3), gap = r * 2.7;
    for (let i = 0; i < n; i++) {
      ctx.beginPath(); ctx.arc(x + (i - (n - 1) / 2) * gap, y, r + 1.6, 0, Math.PI * 2); ctx.fillStyle = '#1b1024'; ctx.fill();
      dot(ctx, x + (i - (n - 1) / 2) * gap, y, r, i < left ? '#7dffa8' : '#5b5266');
    }
  }
  // For the "new block" card.
  function card(kind) { return Object.assign({ id: `block:${kind}`, thumb: paint({ material: kind, w: 96, h: 64 }).toDataURL() }, INFO[kind]); }

  window.DestructionBlocks = {
    init(kit) { k = kit; },
    KINDS: Object.keys(LOOK), HITS, look, hurts, bounce, after, step, busy, pose, paint, pips, card,
    repaint() { kept.clear(); }                  // the font has arrived
  };
})();
