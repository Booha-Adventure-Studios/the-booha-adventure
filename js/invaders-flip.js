/* Booha Invaders: Upside Down.

   Every so often the whole room turns over: Booha hangs from the ceiling and
   the bugs come up from the floor. Only the picture turns. The game itself
   goes on exactly as before, so steering, hits and scores need no changes.

   invaders-rooms.js calls updateFlip. While drawing, the engine calls
   flipWorld (before the world) and screenY (for things drawn on top).
   Numbers: FLIP_CONFIG in invaders-data.js. */

const flip = { side: 1, turn: 1, nextIn: 5, warnT: 0 };   // side: where we are going; turn: 1 upright ... -1 over

function flipRoom() { return !!room.now && room.now.flips === true; }
function worldTurned() { return flip.turn < 0; }

function resetFlip() { flip.side = 1; flip.turn = 1; flip.nextIn = FLIP_CONFIG.firstAfter; flip.warnT = 0; }

function updateFlip(dt) {
  const c = FLIP_CONFIG;
  if (!flipRoom()) flip.side = 1;
  else if (flip.warnT > 0) {
    flip.warnT -= dt;
    if (flip.warnT <= 0) { flip.side = -flip.side; playSfx("flip"); doShake(9, 0.4); }
  } else if (WS.phase === "run" || WS.phase === "boss") {
    flip.nextIn -= dt * (bossAlive ? 1.25 : 1);
    if (flip.nextIn <= 0) { flip.nextIn = rand(c.every[0], c.every[1]); flip.warnT = c.warnSec; playSfx("flipWarn"); }
  }
  const step = dt * 2 / c.turnSec;
  flip.turn = flip.turn < flip.side ? Math.min(flip.side, flip.turn + step) : Math.max(flip.side, flip.turn - step);
}

// Eased: slow, quick through the middle, slow.
function flipScale() { return Math.sin(flip.turn * Math.PI / 2); }
// Hanging Booha is lowered a little, clear of the score and energy bar.
function flipDrop() { return (1 - flipScale()) / 2 * (SAFE.top + FLIP_CONFIG.drop); }

function flipWorld(withDrop) {
  const k = flipScale();
  if (k >= 0.999) return;
  ctx.translate(0, H()/2 + (withDrop ? flipDrop() : 0));
  ctx.scale(1, Math.abs(k) < 0.02 ? 0.02 : k);
  ctx.translate(0, -H()/2);
}
function screenY(y) { const k = flipScale(); return H()/2 + (y - H()/2) * k + flipDrop(); }

// Words inside the turned world stay readable: turn them back in place.
let inWorld = false;
function uprightText(y, height) {
  if (!inWorld || !worldTurned()) return;
  ctx.translate(0, 2*y + height);
  ctx.scale(1, -1);
}

function drawFlipWarning() {
  if (flip.warnT <= 0) return;
  const size = clamp(Math.min(W()*0.07, H()*0.14), 34, 72), beat = 0.6 + 0.4*Math.sin(flip.warnT*22);
  ctx.save();
  ctx.globalAlpha = beat;
  ctx.shadowBlur = 22; ctx.shadowColor = "rgba(190,120,255,0.95)";
  drawBilingual("FLIP!", "ひっくりかえるよ！", W()/2, H()*0.42, size, size*0.4, "#e6ccff", "#fff");
  ctx.restore();
}
