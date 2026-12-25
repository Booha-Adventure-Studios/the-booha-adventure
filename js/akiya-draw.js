/* ============================================================
   Akiya drawing: the dark, the arrows and the shadow
   js/akiya-draw.js

   Nothing here moves Booha or changes a room; js/akiya.js calls it.
   - dark(): a small black sheet with holes for the lights, stretched over
     the room. Small on purpose: it is soft anyway, and old iPads thank us.
   - arrow(): smoke in the shape of an arrow. It leans toward Booha and
     sometimes flinches.
   - upright(): the faceless figure that comes when the screen is upright.
   - shadow(): the same figure in the house. grab(): it has Booha.
   ============================================================ */
(function () {
  'use strict';

  const DARK_SCALE = 0.2;
  const DARKNESS = 0.84;
  const ANGLE = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

  function sheet(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    return c;
  }
  function puffSprite(rgb) {
    const c = sheet(64, 64), x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, `rgba(${rgb},.9)`); g.addColorStop(0.35, `rgba(${rgb},.36)`); g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return c;
  }
  const puff = puffSprite('176,205,198');
  const ember = puffSprite('238,250,244');

  /* ── The dark ───────────────────────────────────────────── */
  const darkSheet = sheet(1, 1);
  // `lights` are in screen pixels: { x, y, r, power }.
  function dark(ctx, w, h, lights, extra) {
    const sw = Math.round(w * DARK_SCALE), sh = Math.round(h * DARK_SCALE);
    if (darkSheet.width !== sw || darkSheet.height !== sh) { darkSheet.width = sw; darkSheet.height = sh; }
    const d = darkSheet.getContext('2d');
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, sw, sh);
    d.fillStyle = `rgba(3,3,7,${Math.min(1, DARKNESS + (extra || 0))})`;
    d.fillRect(0, 0, sw, sh);
    d.globalCompositeOperation = 'destination-out';
    lights.forEach(l => {
      if (l.power <= 0.004) return;
      const x = l.x * DARK_SCALE, y = l.y * DARK_SCALE, r = l.r * DARK_SCALE;
      const g = d.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${l.power})`);
      g.addColorStop(0.42, `rgba(0,0,0,${l.power * 0.72})`);
      g.addColorStop(0.75, `rgba(0,0,0,${l.power * 0.2})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = g; d.fillRect(x - r, y - r, r * 2, r * 2);
    });
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(darkSheet, 0, 0, w, h);
  }

  // How bright a lamp is right now (0-1).
  function flicker(kind, now, calm) {
    if (calm || kind === 'steady' || kind === 'hang') return 1;
    if (kind === 'moon') return 0.85 + 0.15 * Math.sin(now / 2600);
    if (kind === 'flame') return 0.84 + 0.1 * Math.sin(now / 130) + 0.06 * Math.sin(now / 47);
    const beat = Math.sin(now / 1900) + Math.sin(now / 733 + 2);
    if (kind === 'tube') return beat > 1.25 ? (Math.sin(now / 31) > 0 ? 0.1 : 0.9) : 0.94;
    return beat > 1.62 ? 0.25 + 0.3 * Math.abs(Math.sin(now / 60)) : 0.93 + 0.05 * Math.sin(now / 90);
  }

  /* ── Arrows ─────────────────────────────────────────────── */
  const SHAPE = [];
  (function build() {
    for (let i = 0; i <= 13; i++) SHAPE.push([-46 + i * 6, Math.sin(i * 0.8) * 3.5, 0.72 + i * 0.02]);
    for (let i = 1; i <= 7; i++) { SHAPE.push([38 - i * 5.6, -i * 4.9, 1 - i * 0.05]); SHAPE.push([38 - i * 5.6, i * 4.9, 1 - i * 0.05]); }
  })();
  // near: 0 far away, 1 touching. shown: 0-1 fade.
  const ARROW_SIZE = 0.6;
  function arrow(ctx, exit, near, shown, now, calm, booha) {
    if (shown <= 0) return;
    const seed = exit.x * 0.013 + exit.y * 0.007;
    const flinch = !calm && Math.sin(now / 1700 + seed * 9) > 0.985;
    const reach = near * 13;
    const away = Math.atan2(booha.y - exit.y, booha.x - exit.x);
    ctx.save();
    ctx.translate(exit.x + Math.cos(away) * reach, exit.y + Math.sin(away) * reach);
    ctx.rotate(ANGLE[exit.dir] + (flinch ? 0.16 : 0)); ctx.scale(ARROW_SIZE, ARROW_SIZE);
    ctx.globalCompositeOperation = 'lighter';
    const breathe = calm ? 0.7 : 0.62 + 0.2 * Math.sin(now / 640 + seed * 5);
    SHAPE.forEach(([px, py, weight], i) => {
      const t = calm ? 0 : now / 900 + i * 1.7 + seed;
      const x = px + Math.sin(t) * 3.2, y = py + Math.cos(t * 1.3) * 3.2;
      const r = 19 + 6 * Math.sin(t * 0.7);
      ctx.globalAlpha = shown * weight * breathe * (0.3 + near * 0.26);
      ctx.drawImage(puff, x - r, y - r, r * 2, r * 2);
      ctx.globalAlpha = shown * weight * (0.13 + near * 0.3);
      ctx.drawImage(ember, x - 9, y - 9, 18, 18);
    });
    ctx.restore();
    // Wisps come off it and rise.
    if (calm) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const p = (now / 2600 + i / 5 + seed) % 1;
      const r = 6 + p * 10;
      ctx.globalAlpha = shown * Math.sin(p * Math.PI) * (0.1 + near * 0.12);
      ctx.drawImage(puff, exit.x - 18 + i * 9 + Math.sin(p * 6 + i) * 7 - r, exit.y - p * 48 - r, r * 2, r * 2);
    }
    ctx.restore();
  }

  /* ── The shadow ─────────────────────────────────────────── */
  // Painted tiny and stretched, so its edges are never sharp.
  const figure = (function build() {
    const c = sheet(96, 192), x = c.getContext('2d');
    x.fillStyle = '#000';
    x.beginPath(); x.ellipse(51, 24, 10, 16, 0.3, 0, Math.PI * 2); x.fill();
    x.fillRect(44, 36, 8, 14);
    x.beginPath();
    x.moveTo(46, 43); x.bezierCurveTo(27, 48, 28, 60, 34, 86);
    x.bezierCurveTo(38, 112, 33, 150, 27, 192); x.lineTo(70, 192);
    x.bezierCurveTo(64, 150, 58, 112, 62, 86); x.bezierCurveTo(69, 60, 70, 48, 52, 43); x.fill();
    x.strokeStyle = '#000'; x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = 5;
    x.beginPath(); x.moveTo(32, 54); x.quadraticCurveTo(17, 92, 20, 143); x.stroke();
    x.beginPath(); x.moveTo(65, 54); x.quadraticCurveTo(81, 96, 75, 152); x.stroke();
    x.lineWidth = 1.7;
    [[19, 141, -5], [19, 141, 0], [19, 141, 5], [76, 150, -5], [76, 150, 0], [76, 150, 5]].forEach(([a, b, s]) => {
      x.beginPath(); x.moveTo(a, b); x.lineTo(a + s, b + 21); x.stroke();
    });
    const small = sheet(48, 96), s = small.getContext('2d');
    s.imageSmoothingEnabled = true; s.drawImage(c, 0, 0, 48, 96);
    // No feet: it thins out toward the floor.
    const thin = s.createLinearGradient(0, 70, 0, 95);
    thin.addColorStop(0, 'rgba(0,0,0,0)'); thin.addColorStop(1, 'rgba(0,0,0,1)');
    s.globalCompositeOperation = 'destination-out'; s.fillStyle = thin; s.fillRect(0, 70, 48, 26);
    return small;
  })();

  // An upright screen: a pale doorway, and something walking out of it.
  // `near` 0-1. Each step brings it closer; it never slides.
  function upright(ctx, w, h, near, now, calm) {
    ctx.fillStyle = '#020204'; ctx.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h * 0.47;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, h * 0.42);
    const pale = calm ? 0.42 : 0.4 + 0.05 * Math.sin(now / 210) + 0.03 * Math.sin(now / 67);
    glow.addColorStop(0, `rgba(126,140,150,${pale})`); glow.addColorStop(0.5, `rgba(58,66,76,${pale * 0.7})`); glow.addColorStop(1, 'rgba(2,2,4,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
    const tall = h * (0.2 + Math.pow(near, 1.7) * 2.1);
    const wide = tall * 0.5;
    const sway = calm ? 0 : Math.sin(now / 540) * wide * 0.018;
    const top = cy - tall * (0.42 - near * 0.24);
    ctx.save(); ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 0.45; ctx.drawImage(figure, cx - wide * 0.53 + sway * 2, top - tall * 0.01, wide * 1.06, tall * 1.02);
    ctx.globalAlpha = 1; ctx.drawImage(figure, cx - wide / 2 + sway, top, wide, tall);
    ctx.restore();
  }

  // In a room, standing on x, y. Black on black would be nothing, so a little
  // cold light stands behind it.
  function shadow(ctx, x, y, tall, shown, now, calm, lean) {
    if (shown <= 0.01) return;
    const wide = tall * 0.5, sway = calm ? 0 : Math.sin(now / 430) * tall * 0.008;
    ctx.save();
    ctx.translate(x + sway, y); ctx.rotate(lean || 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.2 * shown; ctx.drawImage(puff, -wide * 0.85, -tall * 1.16, wide * 1.7, tall * 1.25);
    ctx.globalAlpha = 0.13 * shown; ctx.drawImage(puff, -wide * 0.5, -tall * 1.12, wide, tall * 0.55);
    ctx.globalCompositeOperation = 'source-over';
    if (!calm) for (let i = 0; i < 3; i++) { ctx.globalAlpha = 0.24 * shown; ctx.drawImage(figure, -wide / 2 + Math.sin(now / 260 + i * 2.1) * wide * 0.07, -tall * (1.01 + i * 0.012), wide, tall); }
    ctx.globalAlpha = 0.94 * shown; ctx.drawImage(figure, -wide / 2, -tall, wide, tall);
    ctx.restore();
  }
  // Caught: it fills the screen. `p` 0-1, then only black.
  function grab(ctx, w, h, p, from) {
    const q = p * p, tall = from.tall + (h * 4.2 - from.tall) * q;
    const x = from.x + (w / 2 - from.x) * p, top = (from.y - from.tall) * (1 - p) - h * 0.55 * q;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 * (1 - q); ctx.drawImage(puff, x - tall * 0.5, top - tall * 0.1, tall, tall); ctx.restore();
    ctx.drawImage(figure, x - tall * 0.25, top, tall * 0.5, tall);
    ctx.fillStyle = `rgba(2,2,4,${Math.pow(p, 5)})`; ctx.fillRect(0, 0, w, h);
  }

  // A soft cold light, for prizes and glints. The caller sets the alpha.
  function glow(ctx, x, y, r) { ctx.drawImage(puff, x - r, y - r, r * 2, r * 2); }
  function glint(ctx, x, y, r) { ctx.drawImage(ember, x - r, y - r, r * 2, r * 2); }

  window.BoohaAkiyaDraw = { dark, flicker, arrow, upright, shadow, grab, glow, glint };
})();
