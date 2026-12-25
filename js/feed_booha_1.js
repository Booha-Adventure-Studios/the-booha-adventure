
// =====================================================
// Feed Booha: the engine
// =====================================================
// Page: feed_booha.html. Around this file: feed-stage.js (screen, room picture,
// lights), feed-rooms.js (levels), feed-pop.js (words), feed-sound.js, feed-music.js,
// feed-shelf.js (room card).
// =====================================================

(() => {
  'use strict';

  const canvas         = document.getElementById('gameCanvas');
  const ctx            = canvas.getContext('2d');
  const startOverlay   = document.getElementById('startOverlay');
  const messageOverlay = document.getElementById('messageOverlay');
  const helpPanel      = document.getElementById('helpPanel');
  const exitConfirmOverlay = document.getElementById('exitConfirmOverlay');
  const restartConfirmOverlay = document.getElementById('restartConfirmOverlay');
  const startBtn       = document.getElementById('startBtn');
  const restartBtn     = document.getElementById('restartBtn');
  const retryBtn       = document.getElementById('retryBtn');
  const continueBtn    = document.getElementById('continueBtn');
  const nextBtn        = document.getElementById('nextBtn');
  const helpBtn        = document.getElementById('helpBtn');
  const soundBtn       = document.getElementById('soundBtn');
  const closeHelpBtn   = document.getElementById('closeHelpBtn');
  const confirmExitBtn = document.getElementById('confirmExitBtn');
  const cancelExitBtn  = document.getElementById('cancelExitBtn');
  const bottomRestartBtn = document.getElementById('bottomRestartBtn');
  const bottomExitBtn = document.getElementById('bottomExitBtn');
  const confirmRestartBtn = document.getElementById('confirmRestartBtn');
  const cancelRestartBtn = document.getElementById('cancelRestartBtn');
  const LEVELS         = window.FEED_BOOHA_LEVELS || [];
  const levelText      = document.getElementById('levelText');
  const messageTitle   = document.getElementById('messageTitle');
  const messageText    = document.getElementById('messageText');
  const totalStarsEl   = document.getElementById('totalStars');
  const hudStarsEl     = document.getElementById('hudStars');
  const scoreTextEl    = document.getElementById('scoreText');
  const bestScoreEl    = document.getElementById('bestScoreText');
  const continueStatusEl = document.getElementById('continueStatusText');

  const GAME_ID           = 'bonus:feed_booha';
  const LEVEL_BASE_SCORE  = 1000;
  const LEVEL_STAR_BONUS  = 250;
  const EXTRA_CUT_PENALTY = 150;
  const MAX_CONTINUES     = 3;
  const TOTAL_LEVELS      = LEVELS.length;
  const DEBUG_MODE        = new URLSearchParams(window.location.search).has('debug')
    || window.FEED_BOOHA_DEBUG === true;

  let bestBadge = null;
  let helpReturnFocus = null;
  let exitReturnFocus = null;
  let restartReturnFocus = null;

  // Stage units, not pixels. js/feed-stage.js fits the stage to the screen;
  // setStage() copies its size here for each level, wide or tall.
  const STAGE = window.FeedStage;
  const ROOMS = window.FEED_ROOMS;
  const REWARD = window.FeedReward;
  let W = 540, H = 960, FLOOR_Y = 900, SAFETY_CATCH_Y = 850;
  function setStage(kind) {
    STAGE.setKind(kind);
    W = STAGE.W; H = STAGE.H; FLOOR_Y = STAGE.floor;
    SAFETY_CATCH_Y = FLOOR_Y - 50;
    POP.setStage(W);
    SOUND.setWidth(W);
  }

  const GRAVITY            = 0.45;
  const AIR_DRAG           = 0.999;
  // Generous touch target: the visible rope is narrow, but the playable
  // slash/tap target should feel forgiving on a phone or tablet.
  const ROPE_CUT_RADIUS    = 54;
  const BOOHA_W            = 240;   // the pictures are 3:2
  const BOOHA_H            = 160;
  const CANDY_R            = 26;
  const MOUTH_TRIGGER_DIST = 160;
  const SURPRISED_TRIGGER  = 80;
  const FAIL_BUFFER        = 36;
  const PERFECT_DIST       = 10;   // candy lands this close to the middle of the mouth
  const NEAR_MISS_DIST     = 110;  // a miss this close to Booha earns SO CLOSE!
  const ENTER_MS           = 380;  // a new level swings in; no cutting until it has
  const NEXT_LEVEL_MS      = 2000; // from the catch to the next level: stars, rank, tune
  const HOLD_MUSIC_MS      = 1500; // the band waits this long, so the bite and the tune are heard
  const STREAK_BONUS       = 100;  // extra points per candy in the streak, up to 10
  const TRAIL_LENGTH       = 8;
  const TRAIL_SPEED_THRESH = 6;
  // Keep normal throws skill-based. The rescue only wakes up very late and
  // very close to Booha, so it cannot pull a bad throw across the stage.
  // v8: both assist zones used to reach well past the actual catch radius
  // (52px — see checkSuccess), so most throws were being steered in before
  // a miss was even possible. Tightened to sit just outside that radius.
  const MAGNET_DIST        = 60;
  const MAGNET_FORCE       = 0.09;
  const SAFETY_CATCH_DIST  = 62;
  const SAFETY_CATCH_STEER = 0.045;
  const LAST_CHANCE_DIST   = 90;
  // Fans only push while activated by a tap (see activateFan/tapObjects).
  // Full impulse while active, so a tap reads as a clear, controllable
  // shove instead of a constant ambient breeze the player never asked for.
  const FAN_FORCE          = 0.58;
  // Near-miss camera beat: the instant the safety-catch magnet first grabs
  // a throw (see applyMagnet), briefly slow time and punch the camera in
  // toward the catch point, so the save reads as a dramatic near-miss
  // instead of an invisible nudge — this is also the exact moment that
  // now costs the round a star (see starsForCuts).
  const RESCUE_FX_FRAMES     = 14;   // real frames the beat lasts
  const RESCUE_SLOWMO_SCALE  = 0.35; // time scale while the beat plays
  const RESCUE_ZOOM_MAX      = 0.05; // peak camera punch-in, tapers to 0

  const swipe        = { active: false, x0: 0, y0: 0, x1: 0, y1: 0, startX: 0, startY: 0 };
  // v7: poof effects replace slash effects
  const poofEffects  = [];
  const confetti     = [];
  const POP          = window.FeedPop;
  const images       = {};

  // 'bg' was fetched here too before this pass, but nothing in this file
  // ever draws images.bg — the background is rendered entirely through
  // CSS (.game-wrap's background-image), so loading it a second time via
  // JS was a pure wasted download of the largest image in the set.
  const imageSources = {
    booEat:       './assets/feed/boo-eat.webp',
    booMouthOpen: './assets/feed/boo-mouth-open.webp',
    booSad:       './assets/feed/boo-sad.webp',
    booSurprised: './assets/feed/boo-surprised.webp',
    booWait:      './assets/feed/boo-wait.webp',
    booWin:       './assets/feed/boo-win.webp',
    candy:        './assets/feed/candy-swirl.webp'
  };



  // ─────────────────────────────────────────────────
  // Sound: effects in feed-sound.js, songs in feed-songs.js, band in feed-music.js
  // ─────────────────────────────────────────────────
  const SOUND = window.FeedSound;
  const MUSIC = window.FeedMusic;
  const playSfxClick   = () => SOUND.play('click');
  const playSfxConfirm = () => SOUND.play('confirm');

  // What the band should be doing right now.
  function musicMood() {
    if (state.musicRest) return 'rest';
    if (document.querySelector('.overlay--show, .help-panel--show')) return 'card';
    if (state.lost) return 'down';
    if (state.won && state.lastTime - state.wonAt < HOLD_MUSIC_MS) return 'feast';
    return state.running && !state.candy.attached ? 'hush' : 'play';
  }
  function tickSound() {
    const c = state.candy;
    MUSIC.tick({ playing: state.started, mood: state.started ? musicMood() : 'play',
      room: chapterForLevel(state.levelIndex) - 1, streak: state.streak });
    if (state.started && state.running && c && !c.attached) SOUND.fall(c.x, c.y); else SOUND.endFall();
  }
  function setSoundOff(off) {
    feedProgress.soundOff = !!off;
    SOUND.setMuted(off);
    if (!soundBtn) return;
    soundBtn.classList.toggle('is-off', !!off);
    soundBtn.setAttribute('aria-pressed', String(!off));
  }

  // ─────────────────────────────────────────────────
  // v7 STARS — per-level parCuts, no bounce penalty
  // unless level sets noBounce: true
  //
  // 3★ = cutCount ≤ parCuts
  // 2★ = cutCount ≤ parCuts + 1
  // 1★ = anything else that still clears
  //
  // v8: parCuts is set equal to a level's total rope count for every one
  // of the 50 levels (see tests/feed-level-audit.cjs), and a level can't
  // be won without cutting every rope — so cutCount === par on literally
  // every legitimate clear, and the tiers above always land on 3★ by
  // themselves. The real differentiators are now the two assists below,
  // which dock a star each (floor of 1★) since a round that needed
  // rescuing wasn't actually a clean throw: using a Helper/continue
  // (state.continueAssist — a fresh attempt with a wider, stronger
  // magnet), or needing the last-second safety-catch steer near Booha's
  // mouth (state.usedSafetyCatch, set in applyMagnet()). Most players
  // never touch the Helper, so the safety-catch is the one that actually
  // gives most rounds real variation.
  // ─────────────────────────────────────────────────
  function getParCuts() {
    const lvl = state.currentLevel;
    // Fall back to 1 if level author didn't set parCuts
    return (lvl && lvl.parCuts != null) ? lvl.parCuts : 1;
  }

  function starsForCuts(cutCount, hitBounce) {
    const par = getParCuts();
    // Only penalize bounce if the level explicitly opts in
    const bouncePenalty = hitBounce && state.currentLevel && state.currentLevel.noBounce;
    let stars;
    if (bouncePenalty) {
      // Bounce disqualifies 3★ on noBounce levels
      stars = (cutCount <= par + 1) ? 2 : 1;
    } else if (cutCount <= par) {
      stars = 3;
    } else if (cutCount <= par + 1) {
      stars = 2;
    } else {
      stars = 1;
    }
    if (state.continueAssist)  stars -= 1;
    if (state.usedSafetyCatch) stars -= 1;
    return Math.max(1, Math.min(3, stars));
  }

  // ─────────────────────────────────────────────────
  // v7 POOF FX — replaces slash effects
  // Soft sparkle burst: pastel circles + mini stars
  // ─────────────────────────────────────────────────
  const POOF_COLORS = ['#ffb3d9', '#ffd6f0', '#fff0c0', '#c6eaff', '#e0c6ff', '#ffffff'];

  function spawnPoof(x, y) {
    // Puff cloud particles
    for (let i = 0; i < 10; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 3.5 + 1;
      poofEffects.push({
        type:  'puff',
        x, y,
        vx:    Math.cos(angle) * speed,
        vy:    Math.sin(angle) * speed - 1.5,
        size:  Math.random() * 18 + 8,
        color: POOF_COLORS[Math.floor(Math.random() * POOF_COLORS.length)],
        life:  1.0,
        decay: Math.random() * 0.04 + 0.03
      });
    }
    // Tiny star sparkles
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI * 2 / 6) * i + Math.random() * 0.4;
      const speed = Math.random() * 5 + 2;
      poofEffects.push({
        type:  'star',
        x, y,
        vx:    Math.cos(angle) * speed,
        vy:    Math.sin(angle) * speed - 2,
        size:  Math.random() * 7 + 4,
        color: Math.random() > 0.5 ? '#ffe8a0' : '#ffc8e8',
        life:  1.0,
        decay: Math.random() * 0.05 + 0.03,
        rot:   Math.random() * Math.PI * 2
      });
    }
  }

  function updatePoofEffects(dt) {
    const f = dt / 16.667;
    for (let i = poofEffects.length - 1; i >= 0; i--) {
      const p = poofEffects[i];
      p.x   += p.vx * f;
      p.y   += p.vy * f;
      p.vy  += 0.08 * f;   // gentle gravity
      p.vx  *= 0.94;
      p.life -= p.decay * f;
      if (p.type === 'puff') p.size += 0.6 * f; // puffs expand as they fade
      if (p.life <= 0) poofEffects.splice(i, 1);
    }
  }

  function drawStar5(ctx, cx, cy, r, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle   = color;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a  = (Math.PI * 2 / 5) * i - Math.PI / 2;
      const ai = a + Math.PI / 5;
      i === 0
        ? ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
        : ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.lineTo(cx + Math.cos(ai) * r * 0.42, cy + Math.sin(ai) * r * 0.42);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawPoofEffects() {
    for (const p of poofEffects) {
      const alpha = Math.max(0, p.life);
      if (p.type === 'puff') {
        ctx.save();
        ctx.globalAlpha = alpha * 0.72;
        ctx.fillStyle   = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        // star sparkle
        drawStar5(ctx, p.x, p.y, p.size, p.color, alpha * 0.9);
      }
    }
  }

  // ─────────────────────────────────────────────────
  // Confetti burst (3-star celebration)
  // ─────────────────────────────────────────────────
  const CONFETTI_COLORS = ['#ff5fa8','#ffdd44','#44ddff','#ff8fd1','#ffe066','#a8ffee'];

  // `big` scales the burst up for a chapter/campaign-clear milestone, which
  // deserves more than an ordinary 3★ win regardless of that last level's
  // star count (see checkSuccess).
  function spawnConfetti(x, y, big) {
    confetti.length = 0;
    const count = big ? 110 : 60;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * (big ? 20 : 14) + (big ? 6 : 4);
      confetti.push({
        x, y,
        vx:    Math.cos(angle) * speed,
        vy:    Math.sin(angle) * speed - (big ? 8 : 6),
        size:  Math.random() * (big ? 10 : 8) + 4,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        rot:   Math.random() * Math.PI * 2,
        rotV:  (Math.random() - 0.5) * 0.3,
        life:  1.0,
        shape: Math.random() > 0.5 ? 'rect' : 'circle'
      });
    }
  }

  function updateConfetti(dt) {
    const g = 0.28 * (dt / 16.667);
    for (let i = confetti.length - 1; i >= 0; i--) {
      const p = confetti[i];
      p.vy  += g;
      p.x   += p.vx * (dt / 16.667);
      p.y   += p.vy * (dt / 16.667);
      p.rot += p.rotV;
      p.vx  *= 0.985;
      p.life -= 0.012 * (dt / 16.667);
      if (p.life <= 0 || p.y > H + 40) confetti.splice(i, 1);
    }
  }

  function drawConfetti() {
    for (const p of confetti) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 'rect') {
        ctx.fillRect(-p.size/2, -p.size/4, p.size, p.size/2);
      } else {
        ctx.beginPath(); ctx.arc(0, 0, p.size/2, 0, Math.PI*2); ctx.fill();
      }
      ctx.restore();
    }

  }

  // ─────────────────────────────────────────────────
  // Bounce-chain combo readout
  // state.bounceCombo counts consecutive top-face bounce-pad launches
  // within one fall (see handleBouncePads) — a chain always ends the
  // instant the candy misses (touching the floor is itself a fail
  // condition, see checkFail), so there's no separate "reset on floor
  // touch" case to handle: buildLevel() resetting it per attempt is enough.
  // ×1 isn't shown — the popup only starts once there's an actual chain.
  // ─────────────────────────────────────────────────
  function spawnComboText(x, y, combo) {
    POP.note(`×${combo}`, x, y, combo >= 3 ? 'pink' : 'gold');
  }

  function drawDebugOverlay() {
    if (!DEBUG_MODE || !state.currentLevel || !state.candy || !state.booha) return;
    const c = state.candy;
    const m = boohaMouthPoint();
    ctx.save();
    ctx.font = '12px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    ctx.fillRect(8, 70, 250, 112);
    ctx.fillStyle = '#9fffd0';
    const lines = [
      `DEBUG L${state.levelIndex + 1}  cuts:${state.cutCount}`,
      `candy ${Math.round(c.x)},${Math.round(c.y)} v:${c.vx.toFixed(1)},${c.vy.toFixed(1)}`,
      `booha ${Math.round(state.booha.x)} mouth:${Math.round(m.x)},${Math.round(m.y)}`,
      `attached:${c.attached} ropes:${state.ropes.filter(r => !r.cut).length}`,
      `pending:${state.ropes.filter(r => r.pending).length} dist:${Math.round(Math.hypot(c.x-m.x,c.y-m.y))}`
    ];
    lines.forEach((line, i) => ctx.fillText(line, 16, 78 + i * 19));

    ctx.strokeStyle = 'rgba(120,255,220,0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,120,180,0.65)';
    ctx.beginPath(); ctx.arc(m.x, m.y, 52, 0, Math.PI * 2); ctx.stroke();
    for (const obj of state.objects) {
      if (obj.type === 'bounce') {
        ctx.strokeStyle = 'rgba(255,230,100,0.7)';
        ctx.strokeRect(obj.x - obj.width / 2, obj.y - obj.height / 2, obj.width, obj.height);
      }
      if (obj.type === 'fan') {
        ctx.strokeStyle = 'rgba(120,180,255,0.7)';
        ctx.beginPath(); ctx.arc(obj.x, obj.y, 48, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.restore();
  }

  // ─────────────────────────────────────────────────
  // State
  // ─────────────────────────────────────────────────
  const state = {
    started: false, levelIndex: 0, running: false,
    won: false, lost: false, cutCount: 0,
    hitBounce: false,
    currentLevel: null, candy: null, ropes: [], objects: [],
    booha: null, boohaSprite: 'booWait',
    effectTimers: [], lastTime: 0,
    bounceCooldown: 0,
    pendingSuccessTimeout: null, pendingFailTimeout: null,
    bouncePattern: null,
    shakeFrames: 0, shakeAmt: 0,
    rescueFxFrames: 0, rescueFxX: 0, rescueFxY: 0,
    bounceCombo: 0,
    trail: [],
    lastChanceFired: false, boohaJumpOffset: 0, boohaJumpFrame: 0,
    boohaJumpTotal: 16, boohaJumpAmt: 1,
    cutTimers: {}, missDir: 0,
    streak: 0, enterMs: 0, enterFromX: 0,
    musicRest: false, swingDir: 0, swingPeak: 0, swingEnergy: null, ropesHeld: 0,
    lights: [], lightsGot: 0, wonAt: 0, starsWon: 0, girth: 0, burped: false, replayFrom: null,
    levelStartedAt: 0,
    campaignStartedAt: 0,
    campaignScore: 0,
    campaignStars: 0,
    campaignComplete: false,
    continuesLeft: MAX_CONTINUES,
    continueAssist: false,
    usedSafetyCatch: false
  };

  const DEFAULT_PROGRESS = () => ({
    version: 2,
    currentLevel: 0,
    currentScore: 0,
    currentStars: 0,
    bestScore: 0,
    totalStars: 0,
    levelStars: {},
    levelScores: {},
    completedLevels: [],
    bestStreak: 0,
    soundOff: false,
    attempts: 0,
    campaignComplete: false,
    continuesChapter: 1,
    continuesLeft: MAX_CONTINUES,
    lastPlayedAt: null
  });

  let feedProgress = DEFAULT_PROGRESS();
  let persistenceReady = false;

  function getSaveSystem() {
    try {
      return window.BoohaAdventure && BoohaAdventure.save;
    } catch (e) {
      return null;
    }
  }

  function getScoreSystem() {
    try {
      return window.BoohaScoreSystem || (window.BoohaAdventure && BoohaAdventure.scores);
    } catch (e) {
      return null;
    }
  }

  function levelKey(index) {
    const level = LEVELS[index];
    return String(level && level.id != null ? level.id : index + 1);
  }

  function normalizeProgress(raw) {
    const next = Object.assign(DEFAULT_PROGRESS(), raw || {});
    // Version 1 had 50 levels in chapters of ten. Stars are kept under the old
    // level numbers, so nobody's total goes down.
    if (raw && (Number(raw.version) || 1) < 2) {
      next.currentLevel = window.FEED_FROM_OLD_LEVEL(Number(raw.currentLevel) || 0);
      next.version = 2;
    }
    next.levelStars = Object.assign({}, raw && raw.levelStars);
    next.levelScores = Object.assign({}, raw && raw.levelScores);
    next.completedLevels = Array.isArray(next.completedLevels)
      ? next.completedLevels.map(Number).filter(Number.isFinite)
      : [];
    next.currentLevel = Math.max(0, Math.min(Math.max(0, TOTAL_LEVELS - 1), Number(next.currentLevel) || 0));
    next.currentScore = Math.max(0, Number(next.currentScore) || 0);
    next.currentStars = Math.max(0, Number(next.currentStars) || 0);
    next.bestScore = Math.max(0, Number(next.bestScore) || 0);
    next.totalStars = Math.max(0, Number(next.totalStars) || 0);
    next.bestStreak = Math.max(0, Number(next.bestStreak) || 0);
    next.attempts = Math.max(0, Number(next.attempts) || 0);
    next.continuesChapter = Math.max(1, Number(next.continuesChapter) || 1);
    next.continuesLeft = Math.max(0, Math.min(MAX_CONTINUES, Number(next.continuesLeft) || 0));
    return next;
  }

  function readFeedProgress() {
    const save = getSaveSystem();
    if (!save || typeof save.load !== 'function') return DEFAULT_PROGRESS();
    try {
      const data = save.load();
      return normalizeProgress(data && data.stats && data.stats.feed_booha);
    } catch (e) {
      console.warn('[Feed Booha] Progress load failed:', e);
      return DEFAULT_PROGRESS();
    }
  }

  function writeFeedProgress() {
    const save = getSaveSystem();
    if (!save || typeof save.load !== 'function' || typeof save.save !== 'function') return false;
    try {
      const data = save.load();
      if (!data.stats || typeof data.stats !== 'object') data.stats = {};
      data.stats.feed_booha = normalizeProgress(feedProgress);
      return save.save(data);
    } catch (e) {
      console.warn('[Feed Booha] Progress save failed:', e);
      return false;
    }
  }

  function setBilingual(element, english, japanese) {
    if (!element) return;
    element.replaceChildren();
    const en = document.createElement('span');
    en.className = 'bilingual-en';
    en.textContent = english;
    const ja = document.createElement('span');
    ja.className = 'bilingual-ja';
    ja.textContent = japanese;
    element.append(en, ja);
  }

  function setButtonLabel(button, english, japanese) {
    if (!button) return;
    button.replaceChildren();
    const en = document.createElement('span');
    en.className = 'button-en';
    en.textContent = english === 'Next' || english === 'Play Again' ? `${english} ▶` : english;
    const ja = document.createElement('span');
    ja.className = 'button-ja';
    ja.textContent = japanese;
    button.append(en, ja);
  }

  function syncProgressHud() {
    if (scoreTextEl) {
      const nextScore = Math.round(state.campaignScore || 0);
      const prevScore = Number(scoreTextEl.textContent) || 0;
      scoreTextEl.textContent = String(nextScore);
      // v8: give the score a little punch when it actually goes up, so the
      // board reads as alive instead of a number that silently changes.
      if (nextScore > prevScore) {
        scoreTextEl.classList.remove('score-pop');
        void scoreTextEl.offsetWidth; // restart the animation
        scoreTextEl.classList.add('score-pop');
      }
    }
    if (totalStarsEl) totalStarsEl.textContent = String(feedProgress.totalStars || 0);
    const bestScore = Math.round(feedProgress.bestScore || 0);
    const bestStreak = feedProgress.bestStreak || 0;
    setBilingual(bestScoreEl,
      `Best score: ${bestScore} · Best streak: ${bestStreak}`,
      `ベストスコア: ${bestScore} · ベストれんぞく: ${bestStreak}`);
    setBilingual(continueStatusEl,
      `Helpers left: ${state.continuesLeft} / ${MAX_CONTINUES}`,
      `のこりのたすけ: ${state.continuesLeft} / ${MAX_CONTINUES}`);
  }

  function chapterForLevel(index) {
    const level = LEVELS[Math.max(0, Math.min(TOTAL_LEVELS - 1, index))];
    return ROOMS.findIndex(room => room.id === level.room) + 1;
  }
  const isRoomStart = index => index === 0 || chapterForLevel(index) !== chapterForLevel(index - 1);
  const isRoomEnd   = index => index >= TOTAL_LEVELS - 1 || isRoomStart(index + 1);

  function ensureChapterContinues(index) {
    const chapter = chapterForLevel(index);
    if (feedProgress.continuesChapter !== chapter) {
      feedProgress.continuesChapter = chapter;
      feedProgress.continuesLeft = MAX_CONTINUES;
    }
    state.continuesLeft = Math.max(0, Math.min(MAX_CONTINUES, Number(feedProgress.continuesLeft) || 0));
    syncProgressHud();
  }

  function hydrateProgress() {
    if (persistenceReady) return;
    feedProgress = readFeedProgress();
    const scores = getScoreSystem();
    if (scores && typeof scores.getHighScore === 'function') {
      feedProgress.bestScore = Math.max(
        feedProgress.bestScore,
        Number(scores.getHighScore(GAME_ID)) || 0
      );
    }
    if (feedProgress.campaignComplete) feedProgress.currentLevel = 0;
    state.levelIndex = feedProgress.currentLevel;
    state.campaignScore = feedProgress.currentScore;
    state.campaignStars = feedProgress.currentStars;
    state.campaignComplete = !!feedProgress.campaignComplete;
    ensureChapterContinues(state.levelIndex);
    persistenceReady = true;
    setSoundOff(feedProgress.soundOff);
    syncProgressHud();
  }

  document.addEventListener('booha:ready', hydrateProgress, { once: true });
  if (window.BOOHA_READY) hydrateProgress();

  // ─────────────────────────────────────────────────
  // Assets
  // ─────────────────────────────────────────────────
  function loadImage(src) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img); img.onerror = rej; img.src = src;
    });
  }

  async function preloadAssets() {
    await Promise.all(Object.entries(imageSources).map(async ([k, src]) => {
      try { images[k] = await loadImage(src); } catch(e) { console.warn('img fail:', src); }
    }));
    buildBouncePattern();
  }

  function buildBouncePattern() {
    const sz = 12, pc = document.createElement('canvas');
    pc.width = pc.height = sz;
    const px = pc.getContext('2d');
    px.fillStyle = '#ff8fd1'; px.fillRect(0, 0, sz, sz);
    px.strokeStyle = 'rgba(255,255,255,0.45)'; px.lineWidth = 2;
    px.beginPath(); px.moveTo(0, sz); px.lineTo(sz, 0); px.stroke();
    state.bouncePattern = ctx.createPattern(pc, 'repeat');
  }

  // ─────────────────────────────────────────────────
  // Timers
  // ─────────────────────────────────────────────────
  function stopAllTimers() {
    if (state.pendingSuccessTimeout) { clearTimeout(state.pendingSuccessTimeout); state.pendingSuccessTimeout = null; }
    if (state.pendingFailTimeout)    { clearTimeout(state.pendingFailTimeout);    state.pendingFailTimeout    = null; }
    for (const id of state.effectTimers) clearTimeout(id);
    state.effectTimers = [];
    for (const id of Object.values(state.cutTimers)) clearTimeout(id);
    state.cutTimers = {};
  }

  function setHud(lvl, englishStatus, japaneseStatus = '') {
    if (levelText) levelText.textContent = String(lvl);
  }

  function cloneLevel(l) { return JSON.parse(JSON.stringify(l)); }

  // "New Best!" ribbon on the last card, when the whole run beats the best score.
  // Built once, the first time it is needed.
  function buildBestBadge() {
    if (bestBadge) return;
    const card = messageOverlay.querySelector('.overlay-card');
    if (!card) return;
    bestBadge = document.createElement('div');
    bestBadge.id = 'newBestBadge';
    bestBadge.innerHTML =
      '<span class="bilingual-en">New Best!</span><span class="bilingual-ja">ベストスコア更新！</span>';
    messageText.after(bestBadge);
  }

  function showBestBadge(show) {
    buildBestBadge();
    if (!bestBadge) return;
    bestBadge.classList.toggle('best-badge--show', !!show);
  }

  function calculateLevelScore(cutCount, stars) {
    const extraCuts = Math.max(0, cutCount - getParCuts());
    return Math.max(
      100,
      LEVEL_BASE_SCORE + stars * LEVEL_STAR_BONUS - extraCuts * EXTRA_CUT_PENALTY
    );
  }

  function persistRoundResult(stars, levelScore) {
    state.campaignScore += levelScore;
    state.campaignStars += stars;
    state.campaignComplete = state.levelIndex >= TOTAL_LEVELS - 1;

    if (!persistenceReady) {
      syncProgressHud();
      return false;
    }

    const key = levelKey(state.levelIndex);
    const previousBestStars = Number(feedProgress.levelStars[key]) || 0;
    const previousBestScore = Number(feedProgress.levelScores[key]) || 0;
    // Only a real improvement over an *established* best counts — a level's
    // very first clear trivially "beats" a previousBestScore of 0, but that
    // isn't a meaningful new best worth celebrating.
    const isNewBest = previousBestScore > 0 && levelScore > previousBestScore;

    feedProgress.levelStars[key] = Math.max(previousBestStars, stars);
    feedProgress.levelScores[key] = Math.max(previousBestScore, levelScore);
    feedProgress.totalStars = Object.values(feedProgress.levelStars)
      .reduce((sum, value) => sum + (Number(value) || 0), 0);
    if (!feedProgress.completedLevels.includes(state.levelIndex + 1)) {
      feedProgress.completedLevels.push(state.levelIndex + 1);
    }
    feedProgress.currentLevel = state.campaignComplete ? 0 : state.levelIndex + 1;
    feedProgress.currentScore = state.campaignScore;
    feedProgress.currentStars = state.campaignStars;
    feedProgress.campaignComplete = state.campaignComplete;
    feedProgress.lastPlayedAt = Date.now();

    const scores = getScoreSystem();
    if (scores && typeof scores.submit === 'function') {
      const elapsed = state.campaignComplete && state.campaignStartedAt
        ? performance.now() - state.campaignStartedAt
        : null;
      document.dispatchEvent(new CustomEvent('booha:gameEnd', {
        detail: {
          saveId: GAME_ID,
          score: state.campaignScore,
          completed: state.campaignComplete,
          time: elapsed
        }
      }));
      feedProgress.bestScore = Math.max(
        feedProgress.bestScore,
        Number(scores.getHighScore(GAME_ID)) || 0
      );
    }

    feedProgress.bestScore = Math.max(feedProgress.bestScore, state.campaignScore);
    writeFeedProgress();
    syncProgressHud();
    return isNewBest;
  }

  // Playing a level again from the room card: better stars count, the run's score doesn't.
  function persistReplay(stars, levelScore) {
    const key = levelKey(state.levelIndex);
    feedProgress.levelStars[key] = Math.max(Number(feedProgress.levelStars[key]) || 0, stars);
    feedProgress.levelScores[key] = Math.max(Number(feedProgress.levelScores[key]) || 0, levelScore);
    feedProgress.totalStars = Object.values(feedProgress.levelStars).reduce((sum, n) => sum + (Number(n) || 0), 0);
    writeFeedProgress();
    syncProgressHud();
  }

  // ─────────────────────────────────────────────────
  // Level build
  // ─────────────────────────────────────────────────
  function showRoomPicture(index) {
    const room = chapterForLevel(index) - 1;
    STAGE.showRoom(ROOMS[room], isRoomEnd(index) ? ROOMS[room + 1] : null);
  }

  // The screen turned or changed size. An untouched level is laid out again;
  // once a rope is cut it stays as it is, so turning can't undo a bad drop.
  function onResize() {
    STAGE.fit();
    showRoomPicture(state.levelIndex);
    if (state.started && state.running && state.cutCount === 0
        && STAGE.kindFor(LEVELS[state.levelIndex]) !== STAGE.kind) buildLevel(state.levelIndex);
  }

  function buildLevel(index, options = {}) {
    stopAllTimers();
    poofEffects.length = 0;
    confetti.length    = 0;
    POP.clear();
    swipe.active = false;   // a stroke from the last level can't cut this one
    state.trail.length = 0;

    const rawLevel = LEVELS[index] || LEVELS[0];
    if (!rawLevel) { console.error('No levels.'); return; }
    const level = cloneLevel(STAGE.layoutOf(rawLevel));
    setStage(STAGE.kindFor(rawLevel));
    showRoomPicture(index);

    state.currentLevel    = level;
    state.cutCount        = 0;
    state.hitBounce       = false;
    state.usedSafetyCatch = false;
    state.won             = false;
    state.lost            = false;
    state.missDir         = 0;
    state.running         = true;
    state.boohaSprite     = 'booWait';
    state.effectTimers    = [];
    state.cutTimers       = {};
    state.bounceCooldown  = 0;
    state.shakeFrames     = 0;
    state.rescueFxFrames  = 0;
    state.bounceCombo     = 0;
    state.lastChanceFired = false;
    state.boohaJumpOffset = 0;
    state.boohaJumpFrame  = 0;
    state.boohaJumpTotal  = 16;
    state.boohaJumpAmt    = 1;
    state.continueAssist = !!options.assist;

    ensureChapterContinues(index);

    const ropeCount = (level.ropes || []).length;
    let kickVx;
    if (typeof level.launchVx === 'number') {
      kickVx = level.launchVx;
    } else if (ropeCount >= 2) {
      const avgX = level.ropes.reduce((s, r) => s + r.anchor.x, 0) / ropeCount;
      kickVx = (avgX >= W / 2 ? -1 : 1) * 6;
    } else {
      kickVx = (level.candy.x >= W / 2 ? -1 : 1) * 5.5;
    }

    state.candy = {
      x: level.candy.x, y: level.candy.y,
      vx: kickVx, vy: 0,
      r: CANDY_R, attached: true, alive: true
    };

    state.ropes = (level.ropes || []).map(r => ({
      id:      r.id,
      anchor:  { x: r.anchor.x, y: r.anchor.y },
      cut:     false,
      type:    r.type    || 'normal',
      delayMs: r.delayMs || 400,
      pending: false,
      releaseAt: 0,
      length:  Math.hypot(level.candy.x - r.anchor.x, level.candy.y - r.anchor.y)
    }));

    state.objects = (level.objects || []).map(o => ({
      ...o,
      activated: false,
      fanTimer: 0,
      used: false
    }));

    const bh = level.booha;
    state.enterFromX = state.booha ? state.booha.x : bh.x;
    state.enterMs    = ENTER_MS;
    state.swingDir   = 0;
    state.swingPeak  = 0;
    state.swingEnergy = null;
    state.ropesHeld  = 0;
    state.lights     = (level.lights || []).map(l => ({ x: l.x, y: l.y, got: false }));
    state.lightsGot  = 0;
    state.starsWon   = 0;
    state.burped     = false;
    let initDir = 1;
    if (bh.range) {
      const mid = (bh.range.min + bh.range.max) / 2;
      initDir   = bh.x <= mid ? 1 : -1;
    }
    state.booha = {
      x: bh.x, y: bh.y,
      baseX: bh.x, baseY: bh.y,
      behavior: bh.behavior || 'idle',
      range:    bh.range    || null,
      speed:    bh.speed    || 0,
      dir:      initDir,
      w: BOOHA_W, h: BOOHA_H
    };

    state.levelStartedAt = performance.now();
    if (persistenceReady) {
      feedProgress.attempts++;
      feedProgress.lastPlayedAt = Date.now();
      writeFeedProgress();
    }
    syncProgressHud();
    setHud(
      index + 1,
      options.assist ? 'Helper' : 'Ready',
      options.assist ? 'たすけモード' : '準備OK'
    );
    state.musicRest = false;
    SOUND.play('levelIn');
    if (isRoomStart(index) && state.replayFrom === null) POP.say('room', ROOMS[chapterForLevel(index) - 1]);
    else POP.say('level', { number: index + 1 });
  }

  // ─────────────────────────────────────────────────
  // Flow
  // ─────────────────────────────────────────────────
  function startGame() {
    if (!LEVELS.length) return;
    SOUND.wake();
    if (state.campaignComplete) {
      state.levelIndex = 0;
      state.campaignScore = 0;
      state.campaignStars = 0;
      state.campaignComplete = false;
      feedProgress.currentLevel = 0;
      feedProgress.currentScore = 0;
      feedProgress.currentStars = 0;
      feedProgress.campaignComplete = false;
      writeFeedProgress();
    }
    state.started = true;
    state.campaignStartedAt = performance.now();
    showRoomPicture(state.levelIndex);
    startOverlay.classList.remove('overlay--show');
    startOverlay.setAttribute('aria-hidden', 'true');
    setTimeout(() => { startOverlay.style.display = 'none'; }, 300);
    buildLevel(state.levelIndex);
  }

  // The restart button. A level that is already won is on its way out, and
  // restarting after a cut counts as a miss, so a bad drop can't be undone.
  function restartLevel() {
    if (!state.started || state.won) return;
    if (state.cutCount > 0) breakStreak();
    resetLevel();
  }

  function breakStreak() {
    if (state.streak >= 2) SOUND.play('streakLost');
    state.streak = 0;
    POP.setStreak(0);
  }

  function resetLevel() { buildLevel(state.levelIndex); }

  function useContinue() {
    if (state.continuesLeft <= 0 || state.won) return;
    state.continuesLeft--;
    feedProgress.continuesLeft = state.continuesLeft;
    feedProgress.lastPlayedAt = Date.now();
    writeFeedProgress();
    hideMessage();
    // A helper is a protected restart: Booha's pull is stronger for this attempt.
    buildLevel(state.levelIndex, { assist: true });
  }

  function resetCampaign() {
    state.replayFrom = null;
    breakStreak();
    state.levelIndex = 0;
    state.campaignScore = 0;
    state.campaignStars = 0;
    state.campaignComplete = false;
    state.campaignStartedAt = performance.now();
    feedProgress.currentLevel = 0;
    feedProgress.currentScore = 0;
    feedProgress.currentStars = 0;
    feedProgress.campaignComplete = false;
    writeFeedProgress();
    hideMessage();
    buildLevel(0);
  }

  function nextLevel() {
    if (state.replayFrom !== null) {        // back to the card after a second try
      state.levelIndex = state.replayFrom;
      state.replayFrom = null;
      hideMessage();
      showRoomCard();
      return;
    }
    if (state.campaignComplete) {
      resetCampaign();
      return;
    }
    state.levelIndex++;
    hideMessage();
    buildLevel(state.levelIndex);
  }

  // The card only comes up at the end of a chapter. Ordinary catches go
  // straight on to the next level (see checkSuccess).
  function showMessage(title, text, isNewBest = false) {
    setBilingual(messageTitle, title.en, title.ja);
    setBilingual(messageText, text.en, text.ja);
    nextBtn.style.display = 'inline-flex';
    nextBtn.classList.add('message-primary');
    if (continueBtn) continueBtn.style.display = 'none';
    if (continueStatusEl) continueStatusEl.style.display = 'none';
    setButtonLabel(nextBtn,
      state.campaignComplete ? 'Play Again' : 'Next',
      state.campaignComplete ? 'もう一度' : '次へ');
    retryBtn.style.display = 'none';
    showBestBadge(isNewBest);
    messageOverlay.classList.add('overlay--show');
    messageOverlay.setAttribute('aria-hidden', 'false');
    window.setTimeout(() => nextBtn.focus(), 0);
  }

  function showFailureMessage() {
    setBilingual(messageTitle, 'Try again?', 'もういちど？');
    setBilingual(messageText,
      'Booha missed the candy. Retry for free, or use a helper to make this level easier.',
      'ブーハーがキャンディを逃がしたよ。無料でもう一度やるか、たすけモードでこのレベルをかんたんにできるよ。');
    window.FeedShelf.hide();
    nextBtn.classList.remove('message-primary');
    nextBtn.style.display = state.replayFrom === null ? 'none' : 'inline-flex';
    setButtonLabel(nextBtn, 'Back', 'もどる');
    retryBtn.style.display = 'inline-flex';
    retryBtn.classList.toggle('retry-centered', state.continuesLeft <= 0);
    if (continueBtn) continueBtn.style.display = state.continuesLeft > 0 ? 'inline-flex' : 'none';
    if (continueStatusEl) {
      setBilingual(continueStatusEl,
        `Helpers left: ${state.continuesLeft} / ${MAX_CONTINUES}`,
        `のこりのたすけ: ${state.continuesLeft} / ${MAX_CONTINUES}`);
      continueStatusEl.style.display = 'block';
    }
    showBestBadge(false);
    messageOverlay.classList.add('overlay--show');
    messageOverlay.setAttribute('aria-hidden', 'false');
    window.setTimeout(() => (state.continuesLeft > 0 ? continueBtn : retryBtn).focus(), 0);
  }

  function hideMessage() {
    window.FeedShelf.hide();
    messageOverlay.classList.remove('overlay--show');
    messageOverlay.setAttribute('aria-hidden', 'true');
  }

  function toggleHelp(show) {
    if (show) {
      helpReturnFocus = document.activeElement;
      helpPanel.classList.add('help-panel--show');
      helpPanel.setAttribute('aria-hidden', 'false');
      window.setTimeout(() => closeHelpBtn.focus(), 0);
      return;
    }
    helpPanel.classList.toggle('help-panel--show', show);
    helpPanel.setAttribute('aria-hidden', String(!show));
    if (helpReturnFocus && typeof helpReturnFocus.focus === 'function') {
      window.setTimeout(() => helpReturnFocus.focus(), 0);
    }
  }

  function toggleExitConfirm(show) {
    if (!exitConfirmOverlay) return;
    if (show) {
      exitReturnFocus = document.activeElement;
      exitConfirmOverlay.classList.add('overlay--show');
      exitConfirmOverlay.setAttribute('aria-hidden', 'false');
      window.setTimeout(() => cancelExitBtn.focus(), 0);
      return;
    }
    exitConfirmOverlay.classList.toggle('overlay--show', show);
    exitConfirmOverlay.setAttribute('aria-hidden', String(!show));
    if (exitReturnFocus && typeof exitReturnFocus.focus === 'function') {
      window.setTimeout(() => exitReturnFocus.focus(), 0);
    }
  }

  function requestExit() {
    toggleExitConfirm(true);
  }

  function confirmExit() {
    window.location.href = 'karasuki.html?room=room_10';
  }

  function toggleRestartConfirm(show) {
    if (!restartConfirmOverlay) return;
    if (show) {
      restartReturnFocus = document.activeElement;
      restartConfirmOverlay.classList.add('overlay--show');
      restartConfirmOverlay.setAttribute('aria-hidden', 'false');
      window.setTimeout(() => cancelRestartBtn.focus(), 0);
      return;
    }
    restartConfirmOverlay.classList.remove('overlay--show');
    restartConfirmOverlay.setAttribute('aria-hidden', 'true');
    if (restartReturnFocus && typeof restartReturnFocus.focus === 'function') {
      window.setTimeout(() => restartReturnFocus.focus(), 0);
    }
  }

  function requestRestartGame() {
    toggleRestartConfirm(true);
  }

  function confirmRestartGame() {
    toggleRestartConfirm(false);
    resetCampaign();
  }

  // A pending delayed rope has been requested, but it still holds the candy
  // until its release timer fires. Excluding it here makes delayed ropes
  // release immediately and only delays their visual cleanup.
  function getActiveRopes() { return state.ropes.filter(r => !r.cut); }

  // ─────────────────────────────────────────────────
  // Booha movement
  // ─────────────────────────────────────────────────
  // Starts (or restarts) a Booha hop: `frames` sets how long it lasts,
  // `amt` scales how high it goes (1 = the original last-chance-save
  // hop height). Used both for the last-chance surprise jump and for the
  // per-star-count celebration hop in checkSuccess(), so one curve drives
  // every "Booha physically reacts" moment instead of duplicating it.
  function triggerBoohaHop(frames, amt) {
    state.boohaJumpFrame = frames;
    state.boohaJumpTotal = frames;
    state.boohaJumpAmt   = amt;
  }

  function updateBooha(dt) {
    if (!state.booha) return;
    const b = state.booha;
    if (b.behavior === 'horizontal' && b.range && b.speed > 0) {
      b.x += b.speed * b.dir * (dt / 16.667);
      if (b.x >= b.range.max) { b.x = b.range.max; b.dir = -1; }
      else if (b.x <= b.range.min) { b.x = b.range.min; b.dir = 1; }
    }
    if (state.boohaJumpFrame > 0) {
      state.boohaJumpFrame--;
      const p = 1 - state.boohaJumpFrame / state.boohaJumpTotal;
      state.boohaJumpOffset = -18 * state.boohaJumpAmt * Math.sin(p * Math.PI);
      if (state.boohaJumpFrame === 0) state.boohaJumpOffset = 0;
    }
  }

  // ─────────────────────────────────────────────────
  // Physics
  // ─────────────────────────────────────────────────
  // On one taut rope a rebuilt level's candy keeps its energy, so the swing never
  // dies down and there is always another chance to cut.
  function keepSwinging(c, active) {
    const held = active.length, rope = active[0], before = state.ropesHeld;
    state.ropesHeld = held;
    if (held !== 1) { state.swingEnergy = null; return false; }
    const taut = Math.hypot(c.x - rope.anchor.x, c.y - rope.anchor.y) > rope.length - 1;
    const v2 = c.vx * c.vx + c.vy * c.vy;
    if (before !== 1 || state.swingEnergy === null || !taut) { state.swingEnergy = v2 / 2 - GRAVITY * c.y; return true; }
    const want = 2 * (state.swingEnergy + GRAVITY * c.y);
    if (want > 0.01 && v2 > 0.01) {
      const k = Math.max(0.97, Math.min(1.03, Math.sqrt(want / v2)));
      c.vx *= k; c.vy *= k;
    }
    return true;
  }

  function updateLights() {
    for (const light of STAGE.touchLights(state.lights, state.candy)) {
      state.lightsGot++;
      SOUND.play('light', { x: light.x, n: state.lightsGot });
      spawnPoof(light.x, light.y);
      if (state.lightsGot === 3) POP.note('×3', light.x, light.y - 40, 'gold');
    }
  }

  // Lights are the stars. Old levels have none: there a star is good aim.
  function starsForRound() {
    if (state.lights.length) return state.lightsGot;
    return Math.min(starsForCuts(state.cutCount, state.hitBounce), REWARD.aimStars(Math.abs(state.candy.x - boohaMouthPoint().x)));
  }

  // The candies this room has fed Booha so far; the burp lets it all out.
  function updateGirth() {
    const level = LEVELS[state.levelIndex], room = LEVELS.filter(l => l.room === level.room);
    const eaten = state.burped ? 0 : room.indexOf(level) + (state.won ? 1 : 0);
    state.girth += (REWARD.girth(eaten, room.length) - state.girth) * 0.12;
  }

  // A missed candy: bounce, roll, crack.
  function updateLostCandy() {
    const c = state.candy, hit = REWARD.rollCandy(c, FLOOR_Y, STAGE.view);
    if (!hit) return;
    SOUND.play('clack', { x: c.x, hard: Math.min(1, hit / 16) });
    for (let i = 0; i < 5 + c.cracks * 3; i++) {
      poofEffects.push({ type: 'star', x: c.x, y: FLOOR_Y - 6, vx: (Math.random() - 0.5) * 9, vy: -Math.random() * 6 - 1,
        size: Math.random() * 5 + 3, color: i % 2 ? '#e04ad0' : '#5fd0f0', life: 1, decay: 0.035, rot: 0 });
    }
  }

  function updateAttachedCandy(dt) {
    const active = getActiveRopes();
    if (!active.length) { state.candy.attached = false; return; }
    const c = state.candy;
    const steps = 3, subDt = dt / steps;
    for (let s = 0; s < steps; s++) {
      c.vy += GRAVITY * subDt / 16.667;
      c.x  += c.vx   * subDt / 16.667;
      c.y  += c.vy   * subDt / 16.667;
      for (const rope of active) {
        const dx = c.x - rope.anchor.x, dy = c.y - rope.anchor.y;
        const dist = Math.hypot(dx, dy);
        const len  = rope.length || 120;
        if (dist < 0.001 || dist <= len) continue;
        const over = (dist - len) / dist;
        c.x -= dx * over; c.y -= dy * over;
        const nx = dx/dist, ny = dy/dist;
        const vd = c.vx*nx + c.vy*ny;
        if (vd > 0) { c.vx -= vd*nx; c.vy -= vd*ny; }
      }
    }
    if (!(state.currentLevel.swing && keepSwinging(c, active))) { c.vx *= 0.999; c.vy *= 0.999; }
    // The rope creaks where the swing turns back, until the swing dies down.
    const dir = Math.sign(c.vx);
    if (dir && dir !== state.swingDir) {
      if (state.swingDir && state.swingPeak > 2) SOUND.play('creak', { x: c.x });
      state.swingDir = dir; state.swingPeak = 0;
    }
    state.swingPeak = Math.max(state.swingPeak, Math.abs(c.vx));
  }

  function applyMagnet(dt) {
    if (!state.booha || state.won || state.lost) return;
    const k = dt ? dt / 16.667 : 1;
    const c = state.candy, m = boohaMouthPoint();
    const dx = m.x - c.x, dy = m.y - c.y, dist = Math.hypot(dx, dy);
    if (c.y >= SAFETY_CATCH_Y && dist > 0 && dist <= SAFETY_CATCH_DIST) {
      // Last-second rescue is a small near-floor nudge, not a homing vector:
      // it ADDS a gentle pull on top of the player's real velocity instead
      // of replacing it, so a genuinely bad throw can still miss.
      const steer = SAFETY_CATCH_STEER * k;
      c.vx += dx * steer;
      c.vy += dy * steer;
      if (!state.usedSafetyCatch) {
        // First frame of the rescue only — fire the beat once per attempt,
        // centered on the midpoint of the catch so it reads as "zooming in
        // on the save" rather than snapping toward either point.
        state.rescueFxFrames = RESCUE_FX_FRAMES;
        state.rescueFxX = (c.x + m.x) / 2;
        state.rescueFxY = (c.y + m.y) / 2;
      }
      state.usedSafetyCatch = true;
      return;
    }
    const magnetDist = state.continueAssist ? MAGNET_DIST * 1.35 : MAGNET_DIST;
    const magnetForce = state.continueAssist ? MAGNET_FORCE * 1.35 : MAGNET_FORCE;
    if (dist > magnetDist || dist < 1) return;
    const str = magnetForce * (1 - dist / magnetDist) * k;
    c.vx += (dx/dist) * str; c.vy += (dy/dist) * str;
  }

  function updateFreeCandy(dt) {
    const c = state.candy;
    const k = dt ? dt / 16.667 : 1;
    c.vy += GRAVITY * k; c.x += c.vx * k; c.y += c.vy * k;
    c.vx *= Math.pow(AIR_DRAG, k); c.vy *= Math.pow(AIR_DRAG, k);
    // Screen edges are part of the puzzle: a wide miss can rebound and still
    // be recovered with a well-timed throw, while a near miss remains fair.
    if (c.x < STAGE.view.left + c.r) {
      c.x = STAGE.view.left + c.r;
      if (c.vx < 0) c.vx = Math.abs(c.vx) * 0.82;
    } else if (c.x > STAGE.view.right - c.r) {
      c.x = STAGE.view.right - c.r;
      if (c.vx > 0) c.vx = -Math.abs(c.vx) * 0.82;
    }
  }

  function updateFans(dt) {
    const c = state.candy;
    if (!c || c.attached) return;
    for (const obj of state.objects) {
      if (obj.type !== 'fan' || obj.fanTimer <= 0) continue;
      const f = FAN_FORCE * (dt / 16.667);
      if (obj.direction === 'right') c.vx += f;
      else if (obj.direction === 'left')  c.vx -= f;
      else if (obj.direction === 'up')    c.vy -= f * 1.2;
      obj.fanTimer -= dt;
    }
  }

  function activateFan(obj) {
    obj.fanTimer = 600;
    SOUND.play('fan', { x: obj.x });
    if (navigator.vibrate) navigator.vibrate(30);
  }

  function updateTrail() {
    const c = state.candy;
    if (!c || c.attached) { state.trail.length = 0; return; }
    if (Math.hypot(c.vx, c.vy) >= TRAIL_SPEED_THRESH) {
      state.trail.unshift({ x: c.x, y: c.y, alpha: 1 });
      if (state.trail.length > TRAIL_LENGTH) state.trail.length = TRAIL_LENGTH;
    }
    for (const t of state.trail) t.alpha -= 0.12;
    for (let i = state.trail.length - 1; i >= 0; i--) {
      if (state.trail[i].alpha <= 0) state.trail.splice(i, 1);
    }
  }

  // Swept point-vs-box test: finds where the segment (x0,y0)-(x1,y1) first
  // enters the box [left,right]x[top,bottom], if it does. Returns the entry
  // fraction t and which face was crossed (nx/ny is the outward normal of
  // that face), or null if the segment never enters the box. This replaces
  // a "did we land on the top edge this exact frame" check, which missed
  // fast/diagonal approaches (candy's center can jump clean across a pad's
  // width in one physics step) and had no notion of the other three faces
  // at all, so candy arriving from the side or from underneath just passed
  // through with no collision.
  function sweptBoxHit(x0, y0, x1, y1, left, right, top, bottom) {
    const dx = x1 - x0, dy = y1 - y0;
    let tMin = 0, tMax = 1, nx = 0, ny = 0;

    if (dx !== 0) {
      const tx1 = (left - x0) / dx, tx2 = (right - x0) / dx;
      const txEnter = Math.min(tx1, tx2), txExit = Math.max(tx1, tx2);
      if (txEnter > tMin) { tMin = txEnter; nx = dx > 0 ? -1 : 1; ny = 0; }
      tMax = Math.min(tMax, txExit);
    } else if (x0 <= left || x0 >= right) {
      return null;
    }

    if (dy !== 0) {
      const ty1 = (top - y0) / dy, ty2 = (bottom - y0) / dy;
      const tyEnter = Math.min(ty1, ty2), tyExit = Math.max(ty1, ty2);
      if (tyEnter > tMin) { tMin = tyEnter; nx = 0; ny = dy > 0 ? -1 : 1; }
      tMax = Math.min(tMax, tyExit);
    } else if (y0 <= top || y0 >= bottom) {
      return null;
    }

    if (tMin > tMax || tMin < 0 || tMin > 1) return null;
    if (nx === 0 && ny === 0) return null; // started inside; nothing to resolve
    return { t: tMin, nx, ny };
  }

  function handleBouncePads() {
    if (state.bounceCooldown > 0) state.bounceCooldown--;
    const c = state.candy;
    if (!c || c.attached) return;
    const prevX = c.x - c.vx, prevY = c.y - c.vy;
    for (const obj of state.objects) {
      if (obj.type !== 'bounce' || obj.used) continue;
      // Expand the box by the candy's radius so we can test the swept
      // *center point* against it (Minkowski-sum trick) instead of trying
      // to sweep a full circle, which keeps this a simple line-vs-box test.
      const halfW = obj.width / 2 + c.r, halfH = obj.height / 2 + c.r;
      const hit = sweptBoxHit(prevX, prevY, c.x, c.y,
        obj.x - halfW, obj.x + halfW, obj.y - halfH, obj.y + halfH);
      if (!hit) continue;

      if (hit.ny === -1) {
        // Landed on the top face — the pad's actual launch mechanic.
        obj.used = true;
        c.y = obj.y - obj.height / 2 - c.r;
        c.vy = -Math.max(10, Math.abs(c.vy) * 0.95);
        c.vx = c.vx * 1.02 + (obj.pushX || 0);
        // Only flag hitBounce if level cares about it (noBounce levels)
        if (state.currentLevel && state.currentLevel.noBounce) {
          state.hitBounce = true;
        }
        state.bounceCombo++;
        if (state.bounceCombo >= 2) {
          spawnComboText(obj.x, obj.y - obj.height / 2 - c.r - 14, state.bounceCombo);
        }
      } else if (hit.ny === 1) {
        // Bonked the underside — it's a solid block, not a landing pad:
        // stop the rise and let the candy fall back, don't consume the pad.
        c.y = obj.y + obj.height / 2 + c.r;
        c.vy = Math.abs(c.vy) * 0.5;
      } else if (hit.nx === -1) {
        c.x = obj.x - obj.width / 2 - c.r;
        c.vx = -Math.abs(c.vx) * 0.82;
      } else if (hit.nx === 1) {
        c.x = obj.x + obj.width / 2 + c.r;
        c.vx = Math.abs(c.vx) * 0.82;
      }

      if (state.bounceCooldown <= 0) {
        SOUND.play(hit.ny === -1 ? 'bounce' : 'bonk', { x: obj.x, combo: state.bounceCombo });
        state.shakeFrames = 7; state.shakeAmt = hit.ny === -1 ? 3 : 2;
        state.bounceCooldown = 8;
      }
    }
  }

  function checkLastChance() {
    if (state.lastChanceFired || state.won || state.lost) return;
    const c = state.candy;
    if (!c || c.attached) return;
    if (c.y + c.r >= FLOOR_Y - LAST_CHANCE_DIST && c.vy > 0) {
      state.lastChanceFired = true;
      triggerBoohaHop(16, 1);
    }
  }

  function boohaMouthPoint() {
    return { x: state.booha.x, y: state.booha.y + state.boohaJumpOffset - 12 };
  }

  function updateBoohaMood() {
    if (state.won || state.lost) return;
    const c = state.candy, m = boohaMouthPoint();
    const dist = Math.hypot(c.x - m.x, c.y - m.y);
    if (dist < SURPRISED_TRIGGER && !c.attached) {
      state.boohaSprite = 'booSurprised';
    } else if (dist < MOUTH_TRIGGER_DIST && !c.attached) {
      if (state.boohaSprite === 'booWait') SOUND.play('ooh', { x: state.booha.x });
      state.boohaSprite = 'booMouthOpen';
    } else {
      state.boohaSprite = 'booWait';
    }
  }

  function checkSuccess() {
    if (state.won || state.lost) return;
    const c = state.candy, m = boohaMouthPoint();
    if (Math.hypot(c.x - m.x, c.y - m.y) >= 52) return;
    state.won = true; state.running = false; state.candy.alive = false;
    state.boohaSprite = 'booEat';

    const stars      = starsForRound();
    const perfect    = Math.abs(c.x - m.x) < PERFECT_DIST;
    state.streak++;
    const levelScore = calculateLevelScore(state.cutCount, stars)
      + Math.min(10, state.streak - 1) * STREAK_BONUS;
    const oldBest    = feedProgress.bestScore;
    feedProgress.bestStreak = Math.max(feedProgress.bestStreak || 0, state.streak);
    const replay     = state.replayFrom !== null;
    if (replay) persistReplay(stars, levelScore); else persistRoundResult(stars, levelScore);
    state.wonAt = state.lastTime;
    state.starsWon = stars;
    if (hudStarsEl) {
      hudStarsEl.classList.add('star-flash');
      setTimeout(() => hudStarsEl.classList.remove('star-flash'), 600);
    }

    const milestone = !replay && isRoomEnd(state.levelIndex);
    const word = milestone ? 'chapter' : POP.wordForCatch(state.streak, perfect, stars === 3 && state.lights.length > 0);
    const huge = milestone || ['boo', 'booha', 'wild'].includes(word);

    // The word plays its own rising notes, higher the longer the streak.
    POP.setStreak(state.streak);
    POP.say(word, { pitch: Math.min(5, state.streak - 1) });
    if (!replay) POP.note(`+${levelScore}`, m.x + (m.x > W / 2 ? -150 : 150), m.y - 20, perfect ? 'gold' : 'cream');
    spawnConfetti(m.x, m.y, huge);
    state.shakeFrames = huge ? 26 : perfect ? 18 : 8;
    state.shakeAmt    = huge ? 6 : perfect ? 4 : 2;
    triggerBoohaHop(huge ? 30 : perfect ? 26 : 16, huge ? 1.9 : perfect ? 1.6 : 1);
    SOUND.play(word, { x: c.x });       // every word has its own way of eating
    state.musicRest = milestone;        // the band stops for the fanfare

    // Then the stars slam in, the rank is stamped and the tune says how good it was.
    const later = (seconds, fn) => state.effectTimers.push(setTimeout(fn, seconds * 1000));
    const rank = REWARD.rankOf(stars), stamped = REWARD.rankAt(stars);
    for (let i = 0; i < stars; i++) later(REWARD.starAt(i) + 0.1, () => { SOUND.play('star', { x: m.x, i }); state.shakeFrames = 5; state.shakeAmt = 2; });
    later(stamped, () => {
      POP.stamp(rank.en, rank.jp, m.x, m.y - 128, rank.color);
      if (!milestone) SOUND.play('reward', { stars, streak: state.streak });
    });
    later(0.55, () => { state.boohaSprite = 'booWin'; });
    if (milestone) later(1.2, () => { state.burped = true; state.shakeFrames = 40; state.shakeAmt = 5; });
    if (!milestone) {
      state.pendingSuccessTimeout = setTimeout(nextLevel, NEXT_LEVEL_MS);
      return;
    }
    const newBest = state.campaignComplete && oldBest > 0 && state.campaignScore > oldBest;
    state.pendingSuccessTimeout = setTimeout(() => showRoomCard(newBest), 3000);
  }

  // The end of a room: its stars, and a shelf to play any of its levels again.
  function showRoomCard(newBest) {
    state.musicRest = false;
    const room = LEVELS[state.levelIndex].room;
    const items = LEVELS.map((level, index) => ({ level, index })).filter(item => item.level.room === room)
      .map(({ index }) => ({ index, number: index + 1, stars: Number(feedProgress.levelStars[levelKey(index)]) || 0 }));
    const stars = items.reduce((sum, item) => sum + item.stars, 0), all = items.length * 3;
    showMessage(state.campaignComplete ? { en: 'You did it!', ja: 'ぜんぶクリア！' } : { en: 'Room Clear!', ja: 'へやをクリア！' }, {
      en: `Stars: ${stars} / ${all} · Score: ${Math.round(state.campaignScore)}`,
      ja: `スター: ${stars} / ${all} · スコア: ${Math.round(state.campaignScore)}`
    }, !!newBest);
    SOUND.play('stamp');
    window.FeedShelf.show(messageText, items, REWARD.roomRank(stars, all), index => {
      playSfxConfirm();
      if (state.replayFrom === null) state.replayFrom = state.levelIndex;
      state.levelIndex = index;
      hideMessage();
      buildLevel(index);
    });
  }

  function checkFail() {
    if (state.won || state.lost) return;
    const c = state.candy;
    if (c.y + c.r < FLOOR_Y - FAIL_BUFFER) return;
    state.lost = true; state.running = false;
    const m = boohaMouthPoint();
    state.missDir = c.x < m.x ? -1 : 1;
    state.trail.length = 0;             // it isn't flying any more
    state.boohaSprite = 'booSad';
    setHud(state.levelIndex + 1, 'Miss', 'ミス');
    const word = Math.abs(c.x - m.x) < NEAR_MISS_DIST ? 'close' : 'miss';
    SOUND.play(word, { x: c.x });
    breakStreak();
    POP.say(word);
    state.pendingFailTimeout = setTimeout(showFailureMessage, 1500);
  }

  function clampCandyToFloor() {
    const c = state.candy;
    if (c.y + c.r > FLOOR_Y && !state.won) { c.y = FLOOR_Y - c.r; c.vx *= 0.95; c.vy = 0; }
  }

  // ─────────────────────────────────────────────────
  // Rope cutting
  // ─────────────────────────────────────────────────
  function spawnPoofAtRope(rope) {
    // Poof appears midway along the rope
    const c = state.candy;
    spawnPoof(
      (rope.anchor.x + c.x) / 2,
      (rope.anchor.y + c.y) / 2
    );
  }

  function tryCutRope(rope) {
    if (rope.cut || rope.pending || !state.running || state.enterMs > 0) return false;
    if (rope.type === 'delayed') {
      rope.pending = true;
      rope.releaseAt = performance.now() + rope.delayMs;
      state.cutCount++;
      SOUND.play('fuse', { x: rope.anchor.x, seconds: rope.delayMs / 1000 });
      if (navigator.vibrate) navigator.vibrate(40);
      const id = setTimeout(() => {
        rope.cut = true; rope.pending = false; rope.releaseAt = 0;
        SOUND.play('cut', { x: rope.anchor.x, length: rope.length });
        spawnPoofAtRope(rope);
        if (!getActiveRopes().length) state.candy.attached = false;
      }, rope.delayMs);
      state.cutTimers[rope.id] = id;
      return true;
    }
    rope.cut = true; state.cutCount++;
    spawnPoofAtRope(rope);
    SOUND.play('cut', { x: rope.anchor.x, length: rope.length });
    if (navigator.vibrate) navigator.vibrate(40);
    if (!getActiveRopes().length) state.candy.attached = false;
    return true;
  }

  function ropeCurvePoint(rope, t) {
    const c = state.candy;
    const ax = rope.anchor.x, ay = rope.anchor.y;
    const bx = c.x, by = c.y;
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    const straightD = Math.hypot(bx - ax, by - ay);
    const slack = Math.max(0, (rope.length || straightD) - straightD);
    const sagY = Math.min(slack * 0.5 + straightD * 0.08, 70);
    const u = 1 - t;
    return {
      x: u * u * ax + 2 * u * t * mx + t * t * bx,
      y: u * u * ay + 2 * u * t * (my + sagY) + t * t * by
    };
  }

  function distanceToRopePath(x, y, rope) {
    let best = Infinity;
    let previous = ropeCurvePoint(rope, 0);
    for (let i = 1; i <= 12; i++) {
      const current = ropeCurvePoint(rope, i / 12);
      best = Math.min(best, distPtSeg(x, y, previous.x, previous.y, current.x, current.y));
      previous = current;
    }
    return best;
  }

  function distanceBetweenSegments(ax, ay, bx, by, cx, cy, dx, dy) {
    if (segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy)) return 0;
    return Math.min(
      distPtSeg(ax, ay, cx, cy, dx, dy),
      distPtSeg(bx, by, cx, cy, dx, dy),
      distPtSeg(cx, cy, ax, ay, bx, by),
      distPtSeg(dx, dy, ax, ay, bx, by)
    );
  }

  function cutNearestRope(mx, my) {
    if (!state.currentLevel || state.won || state.lost) return;
    const active = state.ropes.filter(r => !r.cut && !r.pending);
    if (!active.length) return;
    let best = null, bestD = Infinity;
    for (const rope of active) {
      const d = distanceToRopePath(mx, my, rope);
      if (d < bestD) { bestD = d; best = rope; }
    }
    if (best && bestD <= ROPE_CUT_RADIUS) tryCutRope(best);
  }

  function tapObjects(mx, my) {
    for (const obj of state.objects) {
      if (obj.type !== 'fan') continue;
      if (Math.hypot(mx - obj.x, my - obj.y) < 48) { activateFan(obj); return true; }
    }
    return false;
  }

  function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
    const d1x=bx-ax, d1y=by-ay, d2x=dx-cx, d2y=dy-cy;
    const cross = d1x*d2y - d1y*d2x;
    if (Math.abs(cross) < 1e-10) return false;
    const t = ((cx-ax)*d2y - (cy-ay)*d2x) / cross;
    const u = ((cx-ax)*d1y - (cy-ay)*d1x) / cross;
    return t>=0 && t<=1 && u>=0 && u<=1;
  }

  function checkSwipeCuts() {
    if (!state.currentLevel || state.won || state.lost) return;
    for (const rope of state.ropes.filter(r => !r.cut && !r.pending)) {
      const crossed = segmentsIntersect(swipe.x0, swipe.y0, swipe.x1, swipe.y1,
        rope.anchor.x, rope.anchor.y, state.candy.x, state.candy.y);
      let closeToCurve = false;
      let previous = ropeCurvePoint(rope, 0);
      for (let i = 1; i <= 12 && !closeToCurve; i++) {
        const current = ropeCurvePoint(rope, i / 12);
        closeToCurve = distanceBetweenSegments(
          swipe.x0, swipe.y0, swipe.x1, swipe.y1,
          previous.x, previous.y, current.x, current.y
        ) <= ROPE_CUT_RADIUS;
        previous = current;
      }
      if (crossed || closeToCurve) tryCutRope(rope);
    }
  }

  function distPtSeg(px, py, x1, y1, x2, y2) {
    const A=px-x1, B=py-y1, C=x2-x1, D=y2-y1;
    const lenSq = C*C+D*D;
    const t = lenSq ? Math.max(0, Math.min(1, (A*C+B*D)/lenSq)) : 0;
    return Math.hypot(px-(x1+C*t), py-(y1+D*t));
  }

  // ─────────────────────────────────────────────────
  // Update
  // ─────────────────────────────────────────────────
  function update(dt) {
    if (!state.started || !state.currentLevel) return;
    updateBooha(dt);
    if (!state.lost) updateTrail();
    updateGirth();
    updateConfetti(dt);
    updatePoofEffects(dt);   // v7
    if (state.shakeFrames > 0) state.shakeFrames--;
    if (state.enterMs > 0) { state.enterMs -= dt; return; }
    if (state.running) {
      if (state.candy.attached) {
        updateAttachedCandy(dt);
      } else {
        applyMagnet(dt);
        updateFreeCandy(dt);
        updateFans(dt);
        handleBouncePads();
        checkLastChance();
        checkSuccess();
        checkFail();
        clampCandyToFloor();
      }
      if (!state.lost) updateLights();
      updateBoohaMood();
    }
    if (state.lost) updateLostCandy();
  }

  // ─────────────────────────────────────────────────
  // Draw
  // ─────────────────────────────────────────────────
  // Booha floats a little above the floor; his shadow puts him in the room.
  function drawFloor() {
    const b = state.booha, lift = 1 + state.boohaJumpOffset / 90;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath(); ctx.ellipse(b.x, FLOOR_Y + 4, 66 * lift, 12 * lift, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawRopes() {
    const c = state.candy;
    for (const rope of state.ropes) {
      if (rope.cut) continue;
      const ax=rope.anchor.x, ay=rope.anchor.y, bx=c.x, by=c.y;
      const mx=(ax+bx)/2, my=(ay+by)/2;
      const straightD = Math.hypot(bx-ax, by-ay);
      const slack     = Math.max(0, (rope.length||straightD) - straightD);
      const sagY      = Math.min(slack*0.5 + straightD*0.08, 70);
      ctx.save();
      ctx.globalAlpha = rope.pending ? 0.45 : 1;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ax,ay); ctx.quadraticCurveTo(mx, my+sagY, bx,by);
      ctx.strokeStyle='#c8a84b'; ctx.lineWidth=7; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ax,ay); ctx.quadraticCurveTo(mx, my+sagY, bx,by);
      ctx.strokeStyle='#f0d070'; ctx.lineWidth=3; ctx.stroke();
      ctx.setLineDash([6,10]); ctx.lineDashOffset=(state.lastTime*0.02)%16;
      ctx.beginPath(); ctx.moveTo(ax,ay); ctx.quadraticCurveTo(mx, my+sagY, bx,by);
      ctx.strokeStyle='rgba(255,245,200,0.35)'; ctx.lineWidth=2; ctx.stroke();
      ctx.setLineDash([]);
      STAGE.drawHook(ax, ay);
      ctx.restore();
    }
  }

  function drawObjects() {
    const t = state.lastTime * 0.001;
    for (const obj of state.objects) {
      if (obj.type === 'bounce') {
        const x=obj.x-obj.width/2, y=obj.y-obj.height/2;
        ctx.save();
        ctx.fillStyle = state.bouncePattern || '#ff8fd1';
        ctx.fillRect(x,y,obj.width,obj.height);
        ctx.strokeStyle='#fff'; ctx.lineWidth=3; ctx.strokeRect(x,y,obj.width,obj.height);
        ctx.fillStyle='#fff'; ctx.font='bold 13px system-ui';
        ctx.textAlign='center'; ctx.textBaseline='middle';
        ctx.fillText('▲', obj.x, obj.y);
        ctx.restore();
      }
      if (obj.type === 'fan') {
        const active = obj.fanTimer > 0;
        const spinSpeed = active ? 8 : 3;
        ctx.save(); ctx.translate(obj.x, obj.y); ctx.rotate(t * spinSpeed);
        ctx.fillStyle = active ? '#ffcc44' : '#ddbbff';
        ctx.beginPath(); ctx.arc(0,0,10,0,Math.PI*2); ctx.fill();
        for (let i=0;i<4;i++) {
          ctx.save(); ctx.rotate((Math.PI*2/4)*i);
          ctx.fillStyle = active ? 'rgba(255,200,50,0.85)' : 'rgba(200,160,255,0.7)';
          ctx.beginPath(); ctx.ellipse(0,-18,7,16,0,0,Math.PI*2); ctx.fill();
          ctx.restore();
        }
        ctx.restore();
        ctx.save(); ctx.fillStyle='#fff'; ctx.font='14px system-ui';
        ctx.textAlign='center'; ctx.textBaseline='middle';
        ctx.fillText(obj.direction==='left'?'←':obj.direction==='up'?'↑':'→', obj.x, obj.y+28);
        ctx.strokeStyle = active ? 'rgba(255,220,50,0.55)' : 'rgba(200,160,255,0.30)';
        ctx.lineWidth = active ? 2 : 1;
        ctx.setLineDash(active ? [] : [4,6]);
        ctx.beginPath(); ctx.arc(obj.x, obj.y, 40, 0, Math.PI*2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }
  }

  // Interpolates two "#rrggbb" colors at t∈[0,1]. Used to warm the candy's
  // trail up as it nears Booha's mouth (see drawTrail) — a small, reusable
  // helper rather than one-off math dropped inline in the draw loop.
  function lerpHexColor(c1, c2, t) {
    const p = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const [r1, g1, b1] = p(c1), [r2, g2, b2] = p(c2);
    const r = Math.round(r1 + (r2 - r1) * t);
    const g = Math.round(g1 + (g2 - g1) * t);
    const b = Math.round(b1 + (b2 - b1) * t);
    return `rgb(${r},${g},${b})`;
  }

  function drawTrail() {
    const c = state.candy;
    if (!c||!c.alive) return;
    // Warm the trail from pink toward gold as the candy closes in on
    // Booha's mouth — reuses the same "getting close" range Booha's own
    // sprite already reacts to (MOUTH_TRIGGER_DIST), so the cue lines up
    // with behavior the player can already see.
    const m = boohaMouthPoint();
    const dist = Math.hypot(c.x - m.x, c.y - m.y);
    const near = Math.max(0, Math.min(1, 1 - dist / MOUTH_TRIGGER_DIST));
    const trailColor = near > 0 ? lerpHexColor('#ff88cc', '#ffcc44', near) : '#ff88cc';
    for (let i=0;i<state.trail.length;i++) {
      const t=state.trail[i], ratio=1-i/state.trail.length;
      ctx.save(); ctx.globalAlpha=t.alpha*ratio*0.45; ctx.fillStyle=trailColor;
      ctx.beginPath(); ctx.arc(t.x,t.y,CANDY_R*ratio*0.8,0,Math.PI*2); ctx.fill();
      ctx.restore();
    }
  }

  function drawCandy() {
    const c = state.candy;
    if (!c.alive) return;
    // Squash-and-stretch: elongate along the direction of travel when the
    // candy is moving fast in free fall, easing back to round when it's
    // slow or still on a rope — a classic bit of "juice" so the candy
    // reads as something with weight and speed, not a rigid dot.
    const speed = c.attached || state.lost ? 0 : Math.hypot(c.vx, c.vy);
    const stretch = Math.min(0.35, speed * 0.012);
    ctx.save();
    ctx.translate(c.x, c.y);
    if (stretch > 0.01) {
      ctx.rotate(Math.atan2(c.vy, c.vx));
      ctx.scale(1 + stretch, 1 - stretch * 0.7);
    } else if (c.spin) ctx.rotate(c.spin);
    if (images.candy) {
      ctx.drawImage(images.candy, -c.r, -c.r, c.r * 2, c.r * 2);
    } else {
      ctx.fillStyle = '#ff5fa8';
      ctx.beginPath(); ctx.arc(0, 0, c.r, 0, Math.PI * 2); ctx.fill();
    }
    REWARD.drawCracks(ctx, c);
    ctx.restore();
  }

  function drawBooha() {
    const b=state.booha, img=images[state.boohaSprite]||images.booWait;
    // Idle sway: a gentle breathing bob while Booha is just waiting for a
    // throw, so it doesn't read as a static cutout between rounds. Only
    // applies at rest — mid-hop, eating, and win/miss poses are untouched,
    // and the geometry below reduces to the original math when idle=false.
    const idle    = state.boohaSprite === 'booWait' && state.boohaJumpFrame === 0;
    const sway    = idle ? Math.sin(state.lastTime * 0.0025) : 0;
    const yOff    = state.boohaJumpOffset + sway * 3;
    const breathe = 1 + (idle ? 0.015 * sway : 0);
    const cx = b.x + (state.lost && state.missDir ? state.missDir * 8 : 0);
    const cy = b.y + yOff;
    if (img) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(breathe, breathe);
      ctx.drawImage(img, -b.w / 2, -b.h / 2, b.w, b.h);
      ctx.restore();
      return;
    }
    ctx.save(); ctx.fillStyle='#fff';
    ctx.beginPath(); ctx.arc(cx, cy, 70, 0, Math.PI*2); ctx.fill();
    ctx.restore();
  }

  function draw() {
    const sx = state.shakeFrames>0 ? (Math.random()-0.5)*state.shakeAmt*2 : 0;
    const sy = state.shakeFrames>0 ? (Math.random()-0.5)*state.shakeAmt*2 : 0;
    ctx.save(); ctx.translate(sx, sy);
    // Clear in the untransformed frame first — the rescue zoom below only
    // ever scales content *up*, so clearing before it applies keeps the
    // full canvas covered regardless of zoom.
    const v = STAGE.view;
    ctx.clearRect(v.left - 10, v.top - 10, v.right - v.left + 20, v.bottom - v.top + 20);
    if (state.rescueFxFrames > 0) {
      const p    = state.rescueFxFrames / RESCUE_FX_FRAMES; // 1 → 0
      const ease = Math.sin(p * Math.PI / 2);                // eased taper
      const zoom = 1 + RESCUE_ZOOM_MAX * ease;
      ctx.translate(state.rescueFxX, state.rescueFxY);
      ctx.scale(zoom, zoom);
      ctx.translate(-state.rescueFxX, -state.rescueFxY);
    }
    if (!state.currentLevel) { ctx.restore(); return; }
    drawFloor();
    POP.drawStreak(ctx);
    // A new level drops in from above while Booha slides to his new spot.
    const enter = Math.max(0, state.enterMs / ENTER_MS), gap = enter * enter * enter;
    ctx.save(); ctx.translate(0, -620 * gap);
    STAGE.drawLights(state.lights, state.lastTime / 1000);
    drawObjects();
    drawRopes();
    drawPoofEffects();   // v7: poof instead of slash, drawn behind candy
    drawTrail();
    drawCandy();
    ctx.restore();
    ctx.save(); ctx.translate((state.enterFromX - state.booha.x) * gap, 0);
    REWARD.drawFull(ctx, state.booha, state.girth, state.won ? (state.lastTime - state.wonAt) / 1000 : -1, drawBooha);
    ctx.restore();
    drawConfetti();
    if (state.won) REWARD.drawStars(ctx, (state.lastTime - state.wonAt) / 1000, state.booha.x, boohaMouthPoint().y - 196, state.starsWon);
    drawDebugOverlay();
    ctx.restore();
    POP.draw(ctx, W, H);   // after the shake and zoom, so words stay readable
  }

  // ─────────────────────────────────────────────────
  // Main loop
  // ─────────────────────────────────────────────────
  const STEP_MS = 16.667;
  let stepDebt = 0;
  function frame(ts) {
    const rawDt = state.lastTime ? Math.min(ts - state.lastTime, 50) : 16.67;
    state.lastTime = ts;
    // While the near-miss beat is playing, stretch time briefly so the
    // save reads as a beat, not a blip — draw() reads rescueFxFrames for
    // its own zoom-taper below, so decrement after drawing this frame.
    POP.update(rawDt / 1000);
    const rescueActive = state.rescueFxFrames > 0;
    // The world moves in steps of 1/60 s whatever the screen does, so a throw
    // lands the same on every device. A near-60 Hz screen gets exactly one step.
    stepDebt += rescueActive ? rawDt * RESCUE_SLOWMO_SCALE : Math.abs(rawDt - STEP_MS) < 2.5 ? STEP_MS : rawDt;
    while (stepDebt >= STEP_MS - 0.01) { stepDebt -= STEP_MS; update(STEP_MS); }
    tickSound();
    draw();
    if (rescueActive) state.rescueFxFrames--;
    requestAnimationFrame(frame);
  }

  // ─────────────────────────────────────────────────
  // Input
  // ─────────────────────────────────────────────────
  const getCanvasPoint = evt => STAGE.point(evt);

  function handleTap(p) {
    if (!state.started) return;
    if (!tapObjects(p.x, p.y)) cutNearestRope(p.x, p.y);
  }

  function bindEvents() {
    // v8: positive/advancing taps get the cheerful confirm blip; neutral
    // menu/dismiss/confirm-exit taps get the plain click.
    startBtn.addEventListener('click', () => { playSfxConfirm(); startGame(); });
    restartBtn.addEventListener('click', () => { playSfxClick(); restartLevel(); });
    retryBtn.addEventListener('click', () => { playSfxConfirm(); hideMessage(); resetLevel(); });
    continueBtn?.addEventListener('click', () => { playSfxConfirm(); useContinue(); });
    nextBtn.addEventListener('click', () => { playSfxConfirm(); nextLevel(); });
    helpBtn.addEventListener('click', () => { playSfxClick(); toggleHelp(true); });
    soundBtn?.addEventListener('click', () => {
      setSoundOff(!feedProgress.soundOff);
      writeFeedProgress();
      playSfxConfirm();
    });
    closeHelpBtn.addEventListener('click', () => { playSfxClick(); toggleHelp(false); });
    document.getElementById('startExitBtn')?.addEventListener('click', () => { playSfxClick(); requestExit(); });
    bottomExitBtn?.addEventListener('click', () => { playSfxClick(); requestExit(); });
    bottomRestartBtn?.addEventListener('click', () => { playSfxClick(); requestRestartGame(); });
    confirmExitBtn?.addEventListener('click', () => { playSfxClick(); confirmExit(); });
    cancelExitBtn?.addEventListener('click', () => { playSfxConfirm(); toggleExitConfirm(false); });
    confirmRestartBtn?.addEventListener('click', () => { playSfxClick(); confirmRestartGame(); });
    cancelRestartBtn?.addEventListener('click', () => { playSfxConfirm(); toggleRestartConfirm(false); });
    // Pointer events unify touch, stylus, and mouse. A short press is a tap;
    // any longer stroke is treated as a slash across the rope path.
    canvas.addEventListener('pointerdown', evt => {
      if (!state.started) return;
      evt.preventDefault();
      canvas.setPointerCapture?.(evt.pointerId);
      const p = getCanvasPoint(evt);
      swipe.active = true;
      swipe.startX = swipe.x0 = swipe.x1 = p.x;
      swipe.startY = swipe.y0 = swipe.y1 = p.y;
    });
    canvas.addEventListener('pointermove', evt => {
      if (!state.started || !swipe.active) return;
      evt.preventDefault();
      const p = getCanvasPoint(evt);
      swipe.x1 = p.x; swipe.y1 = p.y;
      checkSwipeCuts();
      swipe.x0 = p.x; swipe.y0 = p.y;
    });
    const finishPointerStroke = evt => {
      if (!swipe.active) return;
      evt.preventDefault();
      const p = getCanvasPoint(evt);
      swipe.x1 = p.x; swipe.y1 = p.y;
      checkSwipeCuts();
      if (Math.hypot(swipe.x1 - swipe.startX, swipe.y1 - swipe.startY) < 14) {
        handleTap({ x: swipe.x1, y: swipe.y1 });
      }
      swipe.active = false;
    };
    canvas.addEventListener('pointerup', finishPointerStroke);
    canvas.addEventListener('pointercancel', finishPointerStroke);
  }

  async function boot() {
    setHud(1, 'Loading', '読み込み中');
    STAGE.init(canvas, ctx);
    setStage('tall');
    showRoomPicture(state.levelIndex);
    window.addEventListener('resize', onResize);
    POP.init({ sounds: {
      letter: (i, p) => SOUND.play('letter', { i, pitch: p.pitch, sad: p.sad, quiet: p.kind === 'level' }),
      word:   p => SOUND.play('word', { sad: p.sad, quiet: p.kind === 'level' })
    } });
    bindEvents();
    await preloadAssets();
    setHud(1, 'Ready', '準備OK');
    requestAnimationFrame(frame);
  }

  if (DEBUG_MODE) {
    window.FEED_BOOHA_DEBUG_STATE = () => ({
      levelIndex: state.levelIndex,
      levelId: state.currentLevel && state.currentLevel.id,
      cutCount: state.cutCount,
      candy: state.candy && {
        x: state.candy.x, y: state.candy.y,
        vx: state.candy.vx, vy: state.candy.vy,
        attached: state.candy.attached
      },
      booha: state.booha && { x: state.booha.x, y: state.booha.y },
      ropes: state.ropes.map(rope => ({
        id: rope.id, cut: rope.cut, pending: rope.pending,
        releaseAt: rope.releaseAt
      })),
      objects: state.objects.map(obj => ({
        type: obj.type, x: obj.x, y: obj.y,
        width: obj.width, height: obj.height,
        direction: obj.direction
      }))
    });
  }

  boot();
})();
