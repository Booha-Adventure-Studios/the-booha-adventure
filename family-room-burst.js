/* ============================================================
   Family Room flashlight burst (drawing only)
   family-room-burst.js

   A throbbing white-blue core, a soft shockwave that blurs as it spreads,
   and wisps of smoke curling outward and cooling to grey. No hard lines.
   family-room.js owns the timing, gameplay and the defeated-Pataskala
   dissolve; this file only paints the energy on its canvas context.

   API: window.FamilyRoomBurst.create(x, y, reducedMotion)
        window.FamilyRoomBurst.draw(ctx, burst, elapsedMs, baseRadius,
          { flashMs, visualMs, reducedMotion })
   ============================================================ */
(function () {
  'use strict';

  const SMOKE_COUNT = 36;
  const SMOKE_COUNT_REDUCED = 12;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function create(x, y, reducedMotion) {
    const count = reducedMotion ? SMOKE_COUNT_REDUCED : SMOKE_COUNT;
    const wisps = Array.from({ length: count }, (_, index) => ({
      angle: (Math.PI * 2 * index) / count + (Math.random() - .5) * .55,
      reach: .35 + Math.random() * .7,
      size: .3 + Math.random() * .3,
      curl: (Math.random() - .5) * 1.4,
      delay: Math.random() * .18,
      phase: Math.random() * Math.PI * 2,
    }));
    return { x, y, startedAt: performance.now(), wisps };
  }

  function drawSmoke(ctx, burst, t, base, reducedMotion) {
    burst.wisps.forEach(wisp => {
      const p = clamp((t - wisp.delay) / (1 - wisp.delay), 0, 1);
      if (p <= 0 || p >= 1) return;
      const eased = 1 - Math.pow(1 - p, 2.2);
      const wobble = reducedMotion ? 0 : Math.sin(wisp.phase + p * 4) * .16;
      const angle = wisp.angle + wisp.curl * p + wobble;
      const distance = base * (.2 + wisp.reach * eased * 1.4);
      const px = burst.x + Math.cos(angle) * distance;
      const py = burst.y + Math.sin(angle) * distance - base * .25 * p;
      const radius = base * wisp.size * (.7 + p * 1.5);
      const alpha = Math.pow(Math.sin(Math.PI * p), .9) * .17;
      // Fresh energy is blue-white; it cools to grey smoke as it spreads.
      const r = Math.round(200 - 70 * p), g = Math.round(225 - 80 * p), b = Math.round(255 - 95 * p);
      const puff = ctx.createRadialGradient(px, py, 0, px, py, radius);
      puff.addColorStop(0, `rgba(${r},${g},${b},${alpha})`);
      puff.addColorStop(.45, `rgba(${r},${g},${b},${alpha * .6})`);
      puff.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = puff;
      ctx.beginPath(); ctx.arc(px, py, radius, 0, Math.PI * 2); ctx.fill();
    });
  }

  function draw(ctx, burst, elapsed, base, options) {
    if (!ctx || !burst) return;
    const flashMs = options.flashMs;
    const reducedMotion = options.reducedMotion === true;
    const { x, y } = burst;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    drawSmoke(ctx, burst, clamp(elapsed / options.visualMs, 0, 1), base, reducedMotion);

    const flashT = clamp(elapsed / flashMs, 0, 1);
    if (flashT < 1) {
      // Full-strength flash first, then three quick throbs as it fades.
      const throb = reducedMotion || flashT < .12 ? 1 : .72 + .28 * Math.cos((flashT - .12) * Math.PI * 6);
      const fade = Math.pow(1 - flashT, 1.6);
      const coreRadius = base * (1.3 + flashT * 1.1);
      const core = ctx.createRadialGradient(x, y, 0, x, y, coreRadius);
      core.addColorStop(0, `rgba(255,255,255,${.95 * fade * throb})`);
      core.addColorStop(.3, `rgba(175,218,255,${.75 * fade * throb})`);
      core.addColorStop(.65, `rgba(80,150,255,${.3 * fade * throb})`);
      core.addColorStop(1, 'rgba(60,120,255,0)');
      ctx.fillStyle = core;
      ctx.beginPath(); ctx.arc(x, y, coreRadius, 0, Math.PI * 2); ctx.fill();
    }

    const waveT = clamp(elapsed / (flashMs * 1.3), 0, 1);
    if (waveT < 1) {
      const eased = 1 - Math.pow(1 - waveT, 3);
      const ringRadius = base * (.8 + eased * 3);
      const band = base * (.16 + eased * .55);
      const inner = Math.max(0, ringRadius - band);
      const outer = ringRadius + band;
      const alpha = (1 - waveT) * .5;
      const wave = ctx.createRadialGradient(x, y, inner, x, y, outer);
      wave.addColorStop(0, 'rgba(120,180,255,0)');
      wave.addColorStop(.5, `rgba(190,228,255,${alpha})`);
      wave.addColorStop(1, 'rgba(120,180,255,0)');
      ctx.fillStyle = wave;
      ctx.beginPath(); ctx.arc(x, y, outer, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  window.FamilyRoomBurst = { create, draw };
})();
