/* Feed Booha: the end of the game. After the giant candy Booha swells up, holds
   it in, and lets out the biggest burp of all: every candy comes back out as
   candy rain. Then the last card opens.

   begin(booha) starts it at the catch; the engine calls step() 60 times a second
   and draw() after everything else. Seconds below count from the catch. */
(function () {
  'use strict';

  const SWELL = 2.8, BURP = 5.5, RAIN = 6, CARD = 10.4;
  const DROPS = 90, KEEP = 0.45;                        // KEEP: how high a candy bounces back
  let t = -1, booha = null, on = {}, drops = [], fell = 0, done = {}, room = { left: 0, right: 1200 };

  // handlers: swell(), burp(), cheer(), card() are each called once.
  function begin(theBooha, handlers) { t = 0; booha = theBooha; on = handlers; drops = []; fell = 0; done = {}; }
  function stop() { t = -1; drops = []; }

  const once = (name, at) => { if (t >= at && !done[name]) { done[name] = true; if (on[name]) on[name](); } };

  function step(view, floor) {
    if (t < 0) return;
    t += 1 / 60;
    room = view;
    once('swell', SWELL); once('burp', BURP); once('cheer', RAIN + 0.2); once('card', CARD);
    if (t >= BURP && drops.length < 26) {               // the first ones fly out of his mouth
      const side = drops.length % 2 ? 1 : -1;
      drops.push({ x: booha.x, y: booha.y - 90, vx: side * (2 + Math.random() * 11), vy: -14 - Math.random() * 13, r: 12 + Math.random() * 16, turn: 0 });
    }
    if (t >= RAIN && fell < DROPS && Math.floor(t * 60) % 3 === 0) {
      fell++;
      drops.push({ x: view.left + Math.random() * (view.right - view.left), y: view.top - 40, vx: Math.random() * 3 - 1.5, vy: 2 + Math.random() * 5, r: 11 + Math.random() * 19, turn: 0 });
    }
    for (const d of drops) {
      const rest = floor + 34 - d.r + (d.r - 11) * 0.8;  // smaller ones lie a little further back
      if (d.still) continue;
      d.vy += 0.42; d.x += d.vx; d.y += d.vy; d.turn += d.vx / d.r;
      if (d.x < view.left + d.r) { d.x = view.left + d.r; d.vx = Math.abs(d.vx) * 0.7; }
      if (d.x > view.right - d.r) { d.x = view.right - d.r; d.vx = -Math.abs(d.vx) * 0.7; }
      if (d.y >= rest && d.vy > 0) {
        d.y = rest; d.vx *= 0.7;
        if (d.vy > 3) { if (on.land) on.land(d.x, d.vy); d.vy *= -KEEP; } else { d.vy = 0; d.vx *= 0.9; d.still = Math.abs(d.vx) < 0.1; }
      }
    }
  }

  const ease = u => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

  // How much bigger Booha is than usual (his width; 1 = as he was).
  function size() {
    if (t < SWELL) return 1;
    const wide = 1 + 1.15 * ease((t - SWELL) / 1.7);
    if (t < BURP) return wide + (t > SWELL + 1.5 ? Math.sin(t * 60) * 0.02 * (t - SWELL - 1.5) : 0);    // he trembles
    return 1.25 + 0.9 * Math.exp(-(t - BURP) * 5) + Math.sin((t - BURP) * 16) * 0.12 * Math.exp(-(t - BURP) * 3);
  }

  // So big that he has to move in from the edge of the screen.
  const place = wide => Math.max(room.left + wide / 2 + 8, Math.min(room.right - wide / 2 - 8, booha.x));

  // Draws Booha instead of the engine between the swelling and the burp.
  function drawBooha(ctx, pictures) {
    if (t < SWELL) return false;
    const k = size(), foot = booha.y + booha.h / 2, full = t < BURP;
    const img = full ? pictures.booStuffed : t < BURP + 0.55 ? pictures.booMouthOpen : pictures.booWin;
    if (!img) return false;
    const wide = full ? 175 * k : booha.w * k, high = full ? wide : booha.h * k * (1 + 0.04 * Math.sin(t * 7));
    ctx.drawImage(img, place(wide * (full ? 1 : 0.7)) - wide / 2, foot - high + (full ? wide * 0.05 : 0), wide, high);
    return true;
  }
  function draw(ctx, candy) {
    if (t < BURP || !candy) return;
    for (const d of drops) {
      ctx.save();
      ctx.translate(d.x, d.y); ctx.rotate(d.turn);
      ctx.drawImage(candy, -d.r, -d.r, d.r * 2, d.r * 2);
      ctx.restore();
    }
  }

  window.FeedFinale = { begin, stop, step, draw, drawBooha, size, isOn: () => t >= 0, isSwelling: () => t >= SWELL, seconds: () => t, CARD };
})();
