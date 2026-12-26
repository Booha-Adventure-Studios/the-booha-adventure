/* Booha Invaders: how a run ends, and where the next one starts.

   Losing: Retry goes back to the start of the room you reached. Only runs
   from wave 1 count for the high score.
   Winning (King Dotty, wave FINAL_WAVE): candy rains, Booha and the Dotties
   share it, and the outro tells the secret. Then play on for ever, or go.

   The engine calls: tickEnding, drawEnding, tapEnding, startEnding, and asks
   roomStart(wave). "run" facts live in thisRun. */

const thisRun = { full: true, won: false };
const ending = { on: false, t: 0, rain: [], playing: false };
const END_BTNS = { secret: { x:0,y:0,w:0,h:0 }, more: { x:0,y:0,w:0,h:0 }, exit: { x:0,y:0,w:0,h:0 } };

const endingButtons = Object.entries(END_BTNS).map(([id, bounds]) => {
  const button = document.getElementById(`ending-${id}`);
  button?.addEventListener("click", () => chooseEnding(id));
  return { button, bounds };
});
function hideEndingButtons() {
  for (const { button } of endingButtons) if (button) button.hidden = true;
}
function syncEndingButtons() {
  if (!endingReady() || !invadersCanPlayHere() || accessExpired) { hideEndingButtons(); return; }
  for (const { button, bounds } of endingButtons) {
    if (!button) continue;
    Object.assign(button.style, { left:`${bounds.x}px`, top:`${bounds.y}px`, width:`${bounds.w}px`, height:`${bounds.h}px` });
    button.hidden = false;
  }
}

function roomStart(wave) { return Math.floor((wave - 1) / BOSS_CONFIG.every) * BOSS_CONFIG.every + 1; }

function startEnding() {
  if (ending.on || !invadersAccessOpen()) return;
  ending.on = true; ending.t = 0; ending.playing = false;
  thisRun.won = true;
  saveInvadersVictory();
  ending.rain = Array.from({ length: 46 }, () => newDrop(true));
  bugs.length = 0; activeFriends.length = 0;
  bugShots.length = 0; booShots.length = 0; candies.length = 0; droppers.length = 0;
  giant.t = 0; giant.size = 1; resetFlip();
  pointerDown = false; pointerX = null; dragId = null; keys.clear();
  clearPops();
  if (IS_COARSE && mobileControls) mobileControls.style.display = "none";
  if (window.BoohaIntroPlayer) BoohaIntroPlayer.preload("invadersOutro", BoohaIntroConfig.DEFAULT_SEASON);   // ready by the time it is asked for
  playSfx("win");
}
function newDrop(anywhere) {
  const types = Object.keys(ASSET_PATHS.candies);
  return { type: types[Math.floor(Math.random()*types.length)], x: rand(0, W()), y: anywhere ? rand(-H()*1.4, -20) : -40,
    v: rand(130, 290), size: rand(26, 54), a: rand(0, 6.3), spin: rand(-2.5, 2.5) };
}

function tickEnding(dt) {
  if (ending.playing) return;
  ending.t += dt;
  for (let i = 0; i < ending.rain.length; i++) {
    const d = ending.rain[i];
    d.y += d.v*dt; d.a += d.spin*dt;
    if (d.y > H() + 60) ending.rain[i] = newDrop(false);
  }
}
function endingReady() { return ending.on && !ending.playing && ending.t > 3.2; }

const WIN_WORDS = { en: "YOU WIN!", jp: "クリア！ おめでとう！", color: "gold", gap: 0.07, tilt: -0.04, enter: "drop", ripple: true, dur: Infinity };

function drawEnding() {
  if (!ending.on) return;
  const t = ending.t, k = clamp(H()/640, 0.58, 1.1), cx = W()/2;
  ctx.save();
  ctx.fillStyle = `rgba(20,8,30,${clamp(t, 0, 1)*0.55})`; ctx.fillRect(0, 0, W(), H());
  for (const d of ending.rain) {
    const pic = IMG.candies?.[d.type];
    if (!pic) continue;
    const z = d.size / Math.sqrt(pic.width*pic.height);
    ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.a);
    ctx.drawImage(pic, -pic.width*z/2, -pic.height*z/2, pic.width*z, pic.height*z); ctx.restore();
  }
  // No more fighting: everyone hops together.
  const floor = H() - 14, size = 74*k, pals = Math.min(8, Math.floor(W() / (size*1.5)) - 1);
  for (let i = 0; i < pals; i++) {
    const side = i % 2 ? 1 : -1, n = Math.floor(i/2) + 1;
    const x = cx + side*(n*size*1.28 + size*0.25), hop = Math.abs(Math.sin(t*4.2 + i*1.1)) * 22*k;
    const looks = Object.values(IMG.dotty || {}), pic = (looks.length && looks[i % looks.length].normal) || IMG.bugNormal;
    const walk = clamp(t*0.9 - n*0.18, 0, 1), px = x + side*(1-walk)*W()*0.6;
    if (pic) drawSpriteWide(pic, px - size/2, floor - size*0.88 - hop, size, size*0.88);
  }
  if (IMG.booStuffed || IMG.booIdle) {
    const h = 150*k*(1 + Math.sin(t*4.2)*0.03);
    drawSprite(t > 1.4 && IMG.booStuffed ? IMG.booStuffed : IMG.booIdle, cx - h/2, floor - h, h, h);
  }
  ctx.textAlign = "center";
  drawPop(WIN_WORDS, t, cx, H()*0.07 + 42*k, 82*k);
  const points = POP_CALM ? score : Math.round(score * clamp((t - 1)/1.4, 0, 1));
  hudText(points.toLocaleString(), cx, H()*0.07 + 163*k, 50*k, "#ffd94a"); hudText("SCORE ・ スコア", cx, H()*0.07 + 200*k, Math.max(12, 16*k), "#fff");
  const gap = 22, bw = clamp((W() - 60 - gap*2)/3, 140, 260), bh = clamp(H()*0.13, 52, 76), y = H()*0.07 + 232*k, x0 = cx - (bw*3 + gap*2)/2;
  const list = [["secret", "THE SECRET", "ひみつを みる", "pink"], ["more", "KEEP PLAYING", "もっと あそぶ", "mint"], ["exit", "EXIT", "もどる", "red"]];
  ctx.globalAlpha = clamp((t - 2.6)*2, 0, 1) * (endingReady() ? 1 : 0.5);
  list.forEach(([id, en, jp, color], i) => popButton(setBtn(END_BTNS[id], x0 + i*(bw+gap), y, bw, bh), en, jp, color, clamp(bw*0.105, 17, 27)));
  ctx.restore();
  syncEndingButtons();
}

function chooseEnding(id) {
  if (!endingReady() || !invadersCanPlayHere() || !invadersAccessOpen()) return;
  if (id === "secret") playSecret();
  else if (id === "more") keepPlaying();
  else if (id === "exit") {
    playSfx("uiClick");
    finishInvadersRun(true);
    exitInvaders();
  }
}
function tapEnding(x, y) {
  const choice = Object.keys(END_BTNS).find(id => inBtn(END_BTNS[id], x, y));
  if (choice) chooseEnding(choice);
}
function keepPlaying() {
  if (!invadersCanPlayHere() || !invadersAccessOpen()) return;
  if (invadersSaveApi() && !saveInvadersVictory()) return;
  ending.on = false;
  hideEndingButtons();
  playSfx("uiConfirm");
  if (IS_COARSE && mobileControls) mobileControls.style.display = "block";
  startWave(WS.wave + 1);            // the friends come back with it
}

// The outro runs on the app's intro player (js/core/intro-player.js), started
// inside the tap, which is what iPads ask for. The end, a tap to skip, or a
// picture that will not load all lead back to the buttons.
function playSecret() {
  if (!window.BoohaIntroPlayer || ending.playing) return;
  playSfx("uiConfirm");
  ending.playing = true;
  hideEndingButtons();
  const back = () => { BoohaIntroPlayer.close(); ending.playing = false; syncEndingButtons(); };
  BoohaIntroPlayer.play("invadersOutro", { season: BoohaIntroConfig.DEFAULT_SEASON, silent: muted }).then(back, back);
}
