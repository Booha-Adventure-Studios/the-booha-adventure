/* ============================================================
   The world remembers
   js/utsuroba-restored.js  (utsuroba.html)

   How Utsuroba shows a memory restored this week, drawn on the world canvas.
   No state and no saving: js/utsuroba.js says who is restored.
     restedPose   a restored Drifter is glad: hands to the heart, and now and
                  then their own greeting (Ned waves, Kurobane bows)
     drawMotes    the three clues, now small lights circling the Drifter
     drawEcho     the place in the world where the memory settled
   Test: tests/utsuroba-garden.test.cjs.
   ============================================================ */
(function (root) {
  'use strict';

  const CYCLE_S = 13;
  const GREET_S = 3;

  function restedPose(seconds, calm) {
    const t = ((seconds % CYCLE_S) + CYCLE_S) % CYCLE_S;
    return {
      key: t < CYCLE_S - GREET_S ? 'spriteReacting' : 'sprite2',
      breath: calm ? 1 : 1 + Math.sin(seconds * 1.5) * 0.011,
    };
  }

  // '#ffd966' -> '255,217,102'
  function rgb(hex) {
    const n = parseInt(String(hex).slice(1), 16);
    return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
  }

  function light(ctx, x, y, r, colour, alpha) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, `rgba(255,255,255,${alpha})`);
    glow.addColorStop(0.28, `rgba(${colour},${alpha * 0.85})`);
    glow.addColorStop(1, `rgba(${colour},0)`);
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }

  /* front: the half of the circle nearer the player, drawn after the Drifter;
     the other half is drawn before, so the lights pass behind. */
  function drawMotes(ctx, x, footY, height, colour, seconds, front, calm) {
    const turn = calm ? 0.6 : seconds * 0.75;
    for (let i = 0; i < 3; i += 1) {
      const a = turn + (i * Math.PI * 2) / 3;
      if ((Math.sin(a) > 0) !== front) continue;
      const near = 0.75 + 0.25 * Math.sin(a);
      light(ctx, x + Math.cos(a) * height * 0.36,
        footY - height * (0.34 + i * 0.17) + Math.sin(a) * height * 0.06,
        Math.max(9, height * 0.062) * near, colour, 0.95 * near);
    }
  }

  function drawEcho(ctx, x, y, colour, seconds, index, calm, low) {
    const pulse = calm ? 0.5 : 0.5 + 0.5 * Math.sin(seconds * 0.75 + index * 1.7);
    ctx.save();
    const radius = 165 + pulse * 26;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, `rgba(${colour},${0.34 + pulse * 0.12})`);
    glow.addColorStop(0.4, `rgba(${colour},${0.15 + pulse * 0.06})`);
    glow.addColorStop(1, `rgba(${colour},0)`);
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(${colour},${0.3 + pulse * 0.16})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(x, y, 34 + pulse * 7, 0, Math.PI * 2); ctx.stroke();
    light(ctx, x, y, 20 + pulse * 5, colour, 0.9);
    // Little lights rise from it and fade.
    const sparks = calm ? 0 : low ? 3 : 7;
    for (let i = 0; i < sparks; i += 1) {
      const life = (seconds * 0.17 + i / sparks) % 1;
      const drift = Math.sin(seconds * 0.8 + i * 2.1) * 12;
      light(ctx, x + Math.cos(i * 2.4) * 62 + drift, y + 24 - life * 150, 6.5, colour, Math.sin(life * Math.PI) * 0.85);
    }
    ctx.restore();
  }

  const api = Object.freeze({ CYCLE_S, restedPose, rgb, drawMotes, drawEcho });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.UtsurobaRestored = api;
})(typeof window !== 'undefined' ? window : globalThis);
