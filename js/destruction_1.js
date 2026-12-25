
/* =====================================================
   BOOHA DESTRUCTION: the engine
   The sling, the ghosts, the blocks and how they fall, and drawing them.

   Around this file: destruction-rooms.js (rooms, levels, the three goals),
   destruction-save.js (what a student has done), destruction-cards.js (menus and
   the bar on top), destruction-sound.js / -songs.js / -music.js, and
   destruction-pop.js (big words). destruction_levels_1.js holds the towers.

   Blocks can carry traits (proof against one ghost) and resist (hurt less by
   one): hasTrait, getResist, powerBlocked.
   ===================================================== */
(() => {
  'use strict';

  const CFG    = window.BOOHA_CFG   || {};

  // ── Layout constants ────────────────────────────────
  const W = 1280, H = 720;
  const FLOOR_Y    = H - 80;
  const SLING_X    = 190;
  const SLING_Y    = FLOOR_Y - 118;
  const MAX_PULL   = 148;
  const B_RADIUS   = 34;
  const GRAVITY    = 0.48;
  const AIR        = 0.999;
  const BOUNCE     = 0.72;
  const MIN_IMPACT = 3.8;
  const REST_THR   = 0.35;
  const SETTLE_NEED = 12;
  // After a ghost goes off, the next one is ready as soon as the field is
  // calm. Counted in physics steps (60 a second), so every device agrees.
  const AFTER_MIN  = 26;
  const AFTER_MAX  = 240;
  const ULTIMATE_REACH = 220;
  const ULTIMATE_FUSE  = 16;
  const HIT_COOL   = 130;
  const ROLL_MIN_SPEED = 0.55, ROLL_MAX_SPEED = 11;
  const FIXED_STEP = 1000 / 60;

  // A block should feel seated, not magically supported by a tiny corner.
  // 42% still allows intentional leaning stacks without making the support
  // graph read as a pile of unrelated floating props.
  const SUPPORT_OVERLAP = 0.42;
  const FALL_CRUSH_SPEED = 9;
  const FLOOR_THRESHOLD = 6;

  const IS_MOBILE = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)
    || window.innerWidth < 768;
  const REDUCED_MOTION = !!(window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const LOW_POWER = IS_MOBILE || REDUCED_MOTION ||
    (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
  // Canvas 2D effects are fill-rate heavy on scaled iPad displays. Start
  // conservatively and let the governor earn quality back after the scene is
  // proven stable. The game should feel responsive before it feels flashy.
  const BURST_SCALE = LOW_POWER ? 0.42 : 0.68;
  const PERF = {
    fxScale: LOW_POWER ? 0.42 : 0.68,
    targetScale: LOW_POWER ? 0.5 : 0.82,
    slowFrames: 0,
    fastFrames: 0,
    frameMs: 0,
    updateMs: 0,
    renderMs: 0,
    frames: 0,
    maxFrameMs: 0,
    qualityChanges: 0,
  };
  // ── Canvas ──────────────────────────────────────────
  const canvas = document.getElementById(CFG.canvasId || 'gameCanvas');
  if (!canvas) { console.error('Booha: no canvas'); return; }
  const ctx = canvas.getContext('2d');
  canvas.width  = W;
  canvas.height = H;
  // What the screen shows of the stage, in stage units. The stage stands at the
  // bottom in the middle; the room's picture (#roomBackdrop) fills the rest.
  let VIEW_W = W, VIEW_H = H, SCENE_X = 0, SCENE_Y = 0, SHARP = 1;

  // ── Phase enum ──────────────────────────────────────
  const P = { HOME:'home', PLAY:'play', CARD:'card' };

  // ── FX pools ────────────────────────────────────────
  const sparks      = [];
  const waves       = [];
  const impactBursts = [];
  const dusts       = [];
  const confetti    = [];
  const powers      = [];
  const scorchMarks = [];
  const shake       = { v:0, decay:0.87 };

  const CAP = {
    // These are intentionally conservative. A short, readable burst is more
    // valuable than hundreds of particles fighting the playfield and HUD.
    sparks: LOW_POWER ? 58 : 78,
    waves:  LOW_POWER ? 8  : 12,
    impactBursts: LOW_POWER ? 5 : 8,
    dusts:  LOW_POWER ? 14 : 20,
    confetti: LOW_POWER ? 42 : 64,
    damageConfetti: LOW_POWER ? 16 : 24,
    scorchMarks: LOW_POWER ? 5 : 7
  };
  function pushCapped(arr, cap, item) {
    const limit = Math.max(1, Math.floor(cap * PERF.fxScale));
    if (arr.length < limit) arr.push(item);
  }
  function burstCount(base, minimum=1) {
    const factor = clamp(PERF.fxScale / 0.68, 0.42, 1);
    return Math.max(minimum, Math.round(base * factor));
  }
  function trimFX() {
    const trim = (arr, cap) => {
      const limit = Math.max(1, Math.floor(cap * PERF.fxScale));
      if (arr.length > limit) arr.splice(0, arr.length - limit);
    };
    trim(sparks, CAP.sparks);
    trim(waves, CAP.waves);
    trim(impactBursts, CAP.impactBursts);
    trim(dusts, CAP.dusts);
    trim(confetti, CAP.confetti);
    trim(scorchMarks, CAP.scorchMarks);
    if (typeof gs !== 'undefined' && gs.damageConfetti) trim(gs.damageConfetti, CAP.damageConfetti);
  }
  // Useful during device testing without adding an on-screen debug panel.
  window.__BOOHA_DESTRUCTION_PERF = PERF;

  // ── Sound ────────────────────────────────────────────
  // Every sound and the music are made in code: destruction-sound.js,
  // destruction-songs.js and destruction-music.js. Words that pop up are in
  // destruction-pop.js. This file only says what happened.
  const Sound = window.DestructionSound, Music = window.DestructionMusic, Pop = window.DestructionPop;
  const Cards = window.DestructionCards, Save = window.DestructionSave;
  const AUDIO_PREF_KEY = 'booha_destruction_muted';
  Pop.init({ sounds: {
    letter: (i, p) => Sound.play('letter', { i, sad:p.sad, pitch:p.pitch }),
    word: p => Sound.play('word', { sad:p.sad }),
  } });

  function readMutePreference() {
    try { Sound.setMuted(window.localStorage?.getItem(AUDIO_PREF_KEY) === '1'); }
    catch (e) { Sound.setMuted(false); }
  }

  function toggleMute() {
    Sound.setMuted(!Sound.isMuted());
    try { window.localStorage?.setItem(AUDIO_PREF_KEY, Sound.isMuted() ? '1' : '0'); }
    catch (e) {}
    Cards.sound(!Sound.isMuted());
    Sound.play('confirm');
  }

  // What the band should be doing just now.
  function tickMusic() {
    const playing = gs.phase===P.PLAY;
    let mood = playing ? 'play' : 'menu';
    if (gs.paused) mood='menu';
    else if (performance.now() < gs.hushUntil) mood='rest';
    else if (playing&&gs.after?.lost) mood='down';
    else if (playing&&gs.dragging) mood='aim';
    Music.tick({ on:!document.hidden, mood, song:currentLevel().room, pct:gs.pct, hurry:playing&&gs.isLastBooha });
  }

  // ── Booha roster ────────────────────────────────────
  const ROSTER = [
    { id:'booha', name:'Yellow Booha', jpName:'イエローブーハー',
      img:'./assets/destruction/optimized/booha_helmet_512.webp',
      thumb:'./assets/destruction/optimized/booha_helmet_256.webp',
      power:'normal', trick:'Bounces off everything', trickJP:'なんでも はねかえる',
      conf:{cols:['#fff','#ffe','#ddf','#fdd','#dfd','#ffd'],sh:['circle','star','sparkle'],sz:[4,10],burst:65,spin:true}},
    { id:'heavy', name:'Heavy Booha', jpName:'ヘビーブーハー',
      img:'./assets/destruction/optimized/heavy_booha_512.webp',
      thumb:'./assets/destruction/optimized/heavy_booha_256.webp',
      power:'heavy', trick:'Hits twice as hard', trickJP:'２ばい つよい',
      conf:{cols:['#f60','#f90','#fc0','#f40','#fa0','#c30'],sh:['chunk','rect','circle'],sz:[7,18],burst:90,spin:false}},
    { id:'rock', name:'Rock Booha', jpName:'ロックブーハー',
      img:'./assets/destruction/optimized/rock_booha_512.webp',
      thumb:'./assets/destruction/optimized/rock_booha_256.webp',
      power:'rock', trick:'Goes right through a block', trickJP:'ブロックを つきぬける',
      conf:{cols:['#9ab','#cde','#678','#e0e','#456','#abc'],sh:['shard','rect','crystal'],sz:[5,13],burst:58,spin:true}},
    { id:'ice', name:'Ice Booha', jpName:'アイスブーハー',
      img:'./assets/destruction/optimized/ice_booha_512.webp',
      thumb:'./assets/destruction/optimized/ice_booha_256.webp',
      power:'ice', trick:'Freezes, then shatters', trickJP:'こおらせて くだく',
      conf:{cols:['#aef','#dff','#8df','#fff','#bcf','#6df'],sh:['crystal','sparkle','star'],sz:[4,12],burst:80,spin:true}},
    { id:'fire', name:'Fire Booha', jpName:'ファイアブーハー',
      img:'./assets/destruction/optimized/fire_booha_512.webp',
      thumb:'./assets/destruction/optimized/fire_booha_256.webp',
      power:'fire', trick:'Hit twice and it burns', trickJP:'２かい あてると もえる',
      conf:{cols:['#f22','#f70','#fa0','#fe0','#f50','#f33'],sh:['flame','circle','sparkle'],sz:[5,14],burst:105,spin:false}},
    { id:'princess', name:'Princess Booha', jpName:'プリンセスブーハー',
      img:'./assets/destruction/optimized/princess_booha_512.webp',
      thumb:'./assets/destruction/optimized/princess_booha_256.webp',
      power:'princess', trick:'Splits into three', trickJP:'３つに わかれる',
      conf:{cols:['#f8c','#fae','#c4a','#fde','#fff','#fbd'],sh:['heart','star','sparkle','circle'],sz:[4,11],burst:125,spin:true}},
    { id:'rainbow', name:'Rainbow Booha', jpName:'レインボーブーハー',
      img:'./assets/destruction/optimized/rainbow_booha_512.webp',
      thumb:'./assets/destruction/optimized/rainbow_booha_256.webp',
      power:'rainbow', trick:'Turns blocks into glass', trickJP:'ブロックを ガラスに かえる',
      conf:{cols:['#f06','#f80','#ff0','#0f6','#08f','#80f','#f0f'],sh:['sparkle','star','crystal'],sz:[5,13],burst:130,spin:true}},
    { id:'nightmare', name:'Nightmare Booha', jpName:'ナイトメアブーハー',
      img:'./assets/destruction/optimized/nightmare_booha_512.webp',
      thumb:'./assets/destruction/optimized/nightmare_booha_256.webp',
      power:'nightmare', trick:'Vanishes and hits from behind', trickJP:'きえて うしろから あたる',
      conf:{cols:['#508','#80c','#b0f','#d4f','#304','#f0f'],sh:['shard','star','sparkle'],sz:[4,13],burst:88,spin:true}},
    { id:'monster', name:'Monster Booha', jpName:'モンスターブーハー',
      img:'./assets/destruction/optimized/monster_booha_512.webp',
      thumb:'./assets/destruction/optimized/monster_booha_256.webp',
      power:'monster', trick:'Grows when it bounces', trickJP:'はねると おおきくなる',
      conf:{cols:['#0c4','#4f8','#cf0','#0f6','#3a0','#8f0'],sh:['chunk','circle','sparkle'],sz:[6,16],burst:95,spin:false}},
    { id:'ultimate', name:'Ultimate Booha', jpName:'アルティメットブーハー',
      img:'./assets/destruction/optimized/ultimate_booha_512.webp',
      thumb:'./assets/destruction/optimized/ultimate_booha_256.webp',
      power:'ultimate', trick:'Hits, then BOOM!', trickJP:'あたると だいばくはつ',
      conf:{cols:['#f08','#f80','#ff0','#0fa','#08f','#c0f','#f48','#4fc'],sh:['star','heart','crystal','sparkle','flame'],sz:[5,16],burst:170,spin:true}},
  ];

  const bst = {
    sel: 0,
    stocks: ROSTER.map(() => 0),        // how many of each are left in this level
    imgs: new Array(ROSTER.length).fill(null),
    thumbs: new Array(ROSTER.length).fill(null),
    left() { return bst.stocks.reduce((a, n) => a + n, 0); }
  };

  // ── Main game state ─────────────────────────────────
  const gs = {
    phase: P.HOME,
    paused: false,
    round: 0,                          // the level, counted from 0
    goldFirst: false, goldGone: false, shotsUsed: 0,   // for the goals
    dragging: false,
    lastHit: 0, flash: 0,
    hitStop: 0,
    pct: 0, totalBlocks: 0, brokenBlocks: 0,
    goalReached: false,
    shotLock: false,
    booha: null,
    blocks: [],
    debTimer: 0,
    fireTrail: [],
    minis: [],
    frozen: new Map(),
    bounces: 0,
    isLastBooha: false,
    timeScale: 1,
    nightmareFlicker: false,
    nightmareFlickerTimer: 0,
    monsterExplodeStage: 0,
    damageConfetti: [],
    after: null,
    chain: 0, lastNope: 0, hushUntil: 0, stretchAt: 0,

    roundTransitionTimer: null,
    roundToken: 0,
  };

  function queueNextRound(fn, delay) {
    clearTimeout(gs.roundTransitionTimer);
    const token = gs.roundToken;
    gs.roundTransitionTimer = setTimeout(() => {
      if (gs.roundToken !== token) return;
      fn();
    }, delay);
  }

  const LEVELS = window.DESTRUCTION_LEVELS || [], ROOMS = window.DESTRUCTION_ROOMS || [];
  if (!LEVELS.length) console.error('Booha: no levels');

  // Retired Nov 2026: round records and roster unlocks used to be device-wide,
  // so one student's progress showed for the next on shared iPads. Progress now
  // lives in the signed-in student's save (destruction-save.js). Remove the old
  // keys without reading them.
  ['booha_destruction_round_records_v1', 'booha_destruction_roster_unlocks_v1'].forEach((key) => {
    try { window.localStorage && window.localStorage.removeItem(key); } catch (_) {}
  });

  // ── Helpers ─────────────────────────────────────────
  const rnd   = (a=0, b=1) => a + Math.random() * (b - a);
  const clamp = (n, mn, mx) => Math.max(mn, Math.min(mx, n));
  const dist  = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  const pick  = arr => arr[Math.floor(Math.random() * arr.length)];
  const currentLevel = () => LEVELS[gs.round] || {};

  function adaptPerformance(frameMs, updateMs=0, renderMs=0) {
    PERF.frameMs = PERF.frameMs ? PERF.frameMs * 0.85 + frameMs * 0.15 : frameMs;
    PERF.updateMs = PERF.updateMs ? PERF.updateMs * 0.85 + updateMs * 0.15 : updateMs;
    PERF.renderMs = PERF.renderMs ? PERF.renderMs * 0.85 + renderMs * 0.15 : renderMs;
    const pressureMs = Math.max(PERF.frameMs, PERF.updateMs + PERF.renderMs);

    if (pressureMs > 24 || renderMs > 14) {
      PERF.slowFrames++;
      PERF.fastFrames = 0;
    } else if (pressureMs < 17 && renderMs < 10) {
      PERF.fastFrames++;
      PERF.slowFrames = 0;
    } else {
      PERF.slowFrames = 0;
      PERF.fastFrames = 0;
    }

    if (PERF.slowFrames >= 8) {
      PERF.fxScale = Math.max(0.30, PERF.fxScale - 0.10);
      PERF.qualityChanges++;
      trimFX();
      PERF.slowFrames = 0;
    } else if (PERF.fastFrames >= 75) {
      PERF.fxScale = Math.min(PERF.targetScale, PERF.fxScale + 0.06);
      PERF.qualityChanges++;
      PERF.fastFrames = 0;
    }
  }

  function offscreen(x, y, r=0) {
    return x + r < -20-SCENE_X || x - r > W + 20 + SCENE_X || y + r < -20-SCENE_Y || y - r > H + 100;
  }

  function hexRGB(hex) {
    const h = hex.replace('#','');
    return h.length === 3
      ? [parseInt(h[0]+h[0],16), parseInt(h[1]+h[1],16), parseInt(h[2]+h[2],16)]
      : [parseInt(h.slice(0,2),16), parseInt(h.slice(2,4),16), parseInt(h.slice(4,6),16)];
  }
  function lighten(hex,a){ const[r,g,b]=hexRGB(hex); return `rgb(${clamp((r+a*255)|0,0,255)},${clamp((g+a*255)|0,0,255)},${clamp((b+a*255)|0,0,255)})`; }
  function darken(hex,a){ return lighten(hex,-a); }

  // ── Material palette ────────────────────────────────
  const MAT = {
    wood:  {base:'#c8895a',mid:'#96532c',dark:'#5e2e10',edge:'#e8a870',spark:'#f0b870',chip:'#d49050',grain:true},
    stone: {base:'#8a939f',mid:'#626b76',dark:'#3d4450',edge:'#b0bac5',spark:'#ccd4de',chip:'#9aaab8',grain:false},
    glass: {base:'#b7ecff',mid:'#70caee',dark:'#3898bb',edge:'#e0f8ff',spark:'#e8faff',chip:'#a0d8ef',grain:false},
    soft:  {base:'#f8c0e0',mid:'#e080b8',dark:'#b04080',edge:'#ffddee',spark:'#ffd0ec',chip:'#eeaad0',grain:false},
    ice:   {base:'#d0f8ff',mid:'#80d8f8',dark:'#3898cc',edge:'#eeffff',spark:'#ccf8ff',chip:'#a0e8f8',grain:false},
    fire:  {base:'#ff9944',mid:'#cc5500',dark:'#882200',edge:'#ffbb66',spark:'#ffcc44',chip:'#ff8833',grain:false},
  };
  const GOLD = {base:'#ffc93d',mid:'#ffc93d',dark:'#b87408',edge:'#fff0a8',spark:'#fff0a8',chip:'#ffc93d',grain:false};
 // ── Resist glow colours (per power) ─────────────────
  const RESIST_COLORS = {
    fire:     '#ff4400',
    ice:      '#00ccff',
    heavy:    '#ffaa00',
    rock:     '#888888',
    rainbow:  '#88ff44',
    ultimate: '#ff00ff',
  };


   
  function matFill(block) {
    if (block.gold) return '#ffc93d';
    if (block.frozen) return '#b8f0ff';
    const m = MAT[block.material] || MAT.wood;
    if (!block.maxHp || block.maxHp <= 1) return m.base;
    const r = clamp(block.hp / block.maxHp, 0, 1);
    return r > 0.66 ? m.base : r > 0.33 ? m.mid : m.dark;
  }

  // ── Image loader ────────────────────────────────────
  const imagePromises = new Map();
  function loadImg(src) {
    if (!src) return Promise.resolve(null);
    if (imagePromises.has(src)) return imagePromises.get(src);
    const promise = new Promise(res => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => res(img); img.onerror = () => res(null); img.src = src;
    });
    imagePromises.set(src, promise);
    return promise;
  }
  async function ensureRosterImage(index) {
    if (bst.imgs[index]) return bst.imgs[index];
    const img = await loadImg(ROSTER[index]?.img);
    bst.imgs[index] = img;
    return img;
  }
  async function ensureRosterThumb(index) {
    if (bst.thumbs[index]) return bst.thumbs[index];
    const img = await loadImg(ROSTER[index]?.thumb || ROSTER[index]?.img);
    bst.thumbs[index] = img;
    return img;
  }
  // Pictures of the ghosts in this level, ready before the first shot.
  function loadGhosts() {
    ROSTER.forEach((_, i) => { if (bst.stocks[i]) { ensureRosterImage(i); ensureRosterThumb(i); } });
  }

  function maybeReachGoal() {
    if (gs.phase !== P.PLAY || gs.goalReached || gs.brokenBlocks < gs.totalBlocks) return;
    gs.goalReached = true;
    Pop.say('won');
    gs.hushUntil=performance.now()+2600;
    Sound.play(gs.round>=LEVELS.length-1?'finale':'win');
    addShake(3);
    showGoals();
    queueNextRound(winLevel, 1500);
  }

  // ── What happened, for the ears ──────────────────────
  function sndHit(mat, spd, x) {
    const now = performance.now(); if (now - gs.lastHit < HIT_COOL) return;
    gs.lastHit = now;
    Sound.play('hit', { mat, hard:spd/20, x });
    gs.flash = Math.max(gs.flash, spd > 12 ? 0.72 : 0.42);
  }
  const deepGhost = power => power==='heavy'||power==='rock'||power==='monster';

  // ── FX Spawners ──────────────────────────────────────
  function spawnSparks(x, y, mat, spd, n=8) {
    const m = MAT[mat] || MAT.wood;
    for (let i = 0; i < burstCount(n); i++) {
      const a = rnd(0, Math.PI*2), mag = rnd(1.5, Math.min(12, spd*0.7)), chip = mat!=='glass' && rnd()<0.4;
      pushCapped(sparks, CAP.sparks, {x, y, vx:Math.cos(a)*mag, vy:Math.sin(a)*mag-rnd(0,3),
        life:1, r:chip?rnd(2.5,5):rnd(1,2.5), col:rnd()<0.5?m.spark:m.chip,
        type:chip?'chip':'dot', grav:chip?0.28:0.12, rot:rnd(0,Math.PI*2), rotV:rnd(-0.2,0.2)});
    }
  }
  function spawnGlass(x, y, w, h) {
    for (let i = 0, n = burstCount(10+~~rnd(0,8), 4); i < n; i++) {
      const a = rnd(0,Math.PI*2), mag = rnd(3,14);
      pushCapped(sparks, CAP.sparks, {x:x+rnd(-w*0.4,w*0.4), y:y+rnd(-h*0.4,h*0.4),
        vx:Math.cos(a)*mag, vy:Math.sin(a)*mag-rnd(1,5),
        life:1, r:rnd(4,12), col:'#b7ecff', type:'shard', grav:0.32,
        rot:rnd(0,Math.PI*2), rotV:rnd(-0.35,0.35), alpha:0.85});
    }
  }
  function spawnIce(x, y, w, h) {
    for (let i = 0; i < burstCount(14, 5); i++) {
      const a = rnd(0,Math.PI*2), mag = rnd(2,9);
      pushCapped(sparks, CAP.sparks, {x:x+rnd(-w*0.3,w*0.3), y:y+rnd(-h*0.3,h*0.3),
        vx:Math.cos(a)*mag, vy:Math.sin(a)*mag-rnd(0,4),
        life:1, r:rnd(3,10), col:pick(['#aaeeff','#ddf8ff','#88ddff','#ffffff']), type:'shard', grav:0.25,
        rot:rnd(0,Math.PI*2), rotV:rnd(-0.3,0.3), alpha:0.9});
    }
  }
  function spawnDust(x, y)          { pushCapped(dusts, CAP.dusts, {x, y, r:4, maxR:rnd(28,48), life:1}); }
  function spawnWave(x, y, col, maxR=60) { pushCapped(waves, CAP.waves, {x, y, r:4, maxR, life:1, col}); }
  function spawnScorch(x, y) {
    pushCapped(scorchMarks, CAP.scorchMarks, {x, y, r:rnd(12,22), life:1, decay:0.005});
  }
  function addShake(v) { shake.v = Math.max(shake.v, v); }
  function spawnImpact(x, y, col='#ffffff', spd=8, kind='hit') {
    const breakHit = kind === 'break' || kind === 'break-weak' || kind === 'collapse';
    const weakHit = kind === 'weak' || kind === 'break-weak';
    pushCapped(impactBursts, CAP.impactBursts, {
      x, y, r:Math.max(3, spd * 0.45),
      maxR:breakHit ? Math.min(92, 38 + spd * 2.4) : kind === 'immune' ? 42 : weakHit ? Math.min(72, 32 + spd * 1.8) : Math.min(58, 24 + spd * 1.5),
      life:1, decay:breakHit ? 0.095 : 0.16,
      col:weakHit ? '#ffcf70' : col, thick:breakHit ? 4 : weakHit ? 4 : kind === 'immune' ? 2.5 : 3,
      kind, weak:weakHit,
    });
  }
  function spawnRingCrack(x, y) {
    pushCapped(waves, CAP.waves, {x, y, r:2, maxR:55, life:1, col:'#ffffff', thick:3});
    pushCapped(waves, CAP.waves, {x, y, r:4, maxR:38, life:1, col:'#aaeeff', thick:2});
  }

  function spawnEmber(x, y) {
    pushCapped(sparks, CAP.sparks, {x, y, vx:rnd(-1.5,1.5), vy:rnd(-2.5,-0.5), life:1, r:rnd(2,5),
      col:pick(['#ff6600','#ff9900','#ffcc00','#ff3300']), type:'dot', grav:0.05+rnd()*0.04,
      rot:0, rotV:0, decay:rnd(0.025,0.05)});
  }
  function spawnRainbow(x, y) {
    const hue = (performance.now()*0.3) % 360;
    pushCapped(sparks, CAP.sparks, {x, y, vx:rnd(-0.3,0.3), vy:rnd(-0.2,0.1), life:1, r:rnd(4,9),
      col:`hsl(${hue},100%,70%)`, type:'dot', grav:0.02, rot:0, rotV:0, decay:rnd(0.012,0.022)});
  }
  function spawnTeleport(x, y) {
    for (let i = 0; i < burstCount(30, 8); i++) {
      const a = rnd(0,Math.PI*2), mag = rnd(5,22);
      pushCapped(sparks, CAP.sparks, {x, y, vx:Math.cos(a)*mag, vy:Math.sin(a)*mag, life:1,
        r:rnd(3,9), col:pick(['#550088','#bb00ff','#ff00ff','#220033']), type:'dot', grav:0.15, rot:0, rotV:0});
    }
    pushCapped(waves, CAP.waves, {x, y, r:10, maxR:100, life:1, col:'#bb00ff'});
    addShake(8);
  }

  function spawnDetonation(x, y) {
    for (let i = 0; i < burstCount(80, 16); i++) {
      const a = rnd(0,Math.PI*2), mag = rnd(8,32);
      pushCapped(sparks, CAP.sparks, {x, y, vx:Math.cos(a)*mag, vy:Math.sin(a)*mag-rnd(0,5), life:1,
        r:rnd(4,14), col:pick(['#ff0088','#ff8800','#ffff00','#00ffaa','#0088ff','#cc00ff']),
        type:'dot', grav:0.2, rot:rnd(0,Math.PI*2), rotV:rnd(-0.3,0.3)});
    }
    [60,90,130].forEach(maxR => pushCapped(waves, CAP.waves, {x, y, r:4, maxR, life:1, col:'#ffffff'}));
    addShake(16);
  }
  function spawnChipTrail(x, y, vx, vy) {
    const ang = Math.atan2(-vy, -vx);
    for (let i = 0; i < 2; i++) {
      const spread = rnd(-0.8, 0.8);
      pushCapped(sparks, CAP.sparks, {x, y,
        vx:Math.cos(ang+spread)*rnd(2,7), vy:Math.sin(ang+spread)*rnd(2,7),
        life:1, r:rnd(1.5,4), col:pick(['#9ab','#cde','#678','#aaa']),
        type:'chip', grav:0.3, rot:rnd(0,Math.PI*2), rotV:rnd(-0.3,0.3), decay:rnd(0.04,0.07)});
    }
  }
  function spawnHeavyDust(x, y) {
    pushCapped(dusts, CAP.dusts, {x:x+rnd(-8,8), y, r:rnd(3,7), maxR:rnd(12,20), life:0.7, falling:true, vy:rnd(1,3)});
  }
  function spawnIceVapor(x, y) {
    pushCapped(sparks, CAP.sparks, {x, y:y+rnd(-4,4), vx:rnd(-1,1), vy:rnd(-1.5,-0.2),
      life:0.6, r:rnd(4,9), col:pick(['#d0f8ff','#aaeeff','#ffffff']),
      type:'dot', grav:-0.02, rot:0, rotV:0, decay:rnd(0.025,0.05), alpha:0.5});
  }
  function spawnGhostTrail(x, y, ri) {
    pushCapped(sparks, CAP.sparks, {x, y, vx:0, vy:0, life:0.55, r:B_RADIUS*1.4,
      col:'#9900ff', type:'ghost', grav:0, rot:0, rotV:0, decay:rnd(0.04,0.07), ri});
  }

  // ── v4: Trait / resist helpers ───────────────────────
  function hasTrait(block, trait) {
    return Array.isArray(block.traits) && block.traits.includes(trait);
  }

  function getResist(block, power) {
    return block.resist && typeof block.resist[power] === 'number'
      ? block.resist[power]
      : 1;
  }

  // Returns true if the hit/effect should be fully blocked.
  // mode: 'hit' | 'burn' | 'freeze' | 'convert'
  function powerBlocked(block, power, mode='hit') {
    if (!block) return false;
    if (mode === 'burn'    && hasTrait(block, 'burnimmune'))    return true;
    if (mode === 'freeze'  && hasTrait(block, 'freezeimmune')) return true;
    if (mode === 'convert' && hasTrait(block, 'convertimmune')) return true;

    if (mode === 'hit') {
      if (power === 'fire'      && hasTrait(block, 'fireproof'))     return true;
      if (power === 'ultimate'  && hasTrait(block, 'ultimateproof')) return true;
      if (power === 'ice'       && hasTrait(block, 'iceproof'))      return true;
      if (power === 'heavy'     && hasTrait(block, 'heavyproof'))    return true;
      if (power === 'rock'      && hasTrait(block, 'rockproof'))     return true;
      if (power === 'rainbow'   && hasTrait(block, 'rainbowproof'))  return true;
    }
    return false;
  }

  // Returns a colour to tint the block border based on its dominant trait.
  // Used by drawBlocks() for visual teaching.
function traitGlowColor(block) {
    if (!block.traits || !block.traits.length) {
      // Resist-only blocks: pick color based on strongest resist key
      if (block.resist) {
        const keys = Object.keys(block.resist);
        if (!keys.length) return null;
        // Lowest value = strongest resistance
        const dominant = keys.reduce((a, b) => block.resist[a] <= block.resist[b] ? a : b);
        return RESIST_COLORS[dominant] || '#dddddd';
      }
      return null;
    }
    if (hasTrait(block, 'ultimateproof')) return '#ff00ff';
    if (hasTrait(block, 'fireproof'))     return '#ff4400';
    if (hasTrait(block, 'iceproof'))      return '#00ccff';
    if (hasTrait(block, 'heavyproof'))    return '#ffaa00';
    if (hasTrait(block, 'rockproof'))     return '#888888';
    if (hasTrait(block, 'rainbowproof'))  return '#88ff44';
    if (hasTrait(block, 'burnimmune'))    return '#ff6600';
    if (hasTrait(block, 'freezeimmune'))  return '#aaddff';
    if (hasTrait(block, 'convertimmune')) return '#ccff88';
    // Has traits but none matched above — fall back to resist dominant
    if (block.resist) {
      const keys = Object.keys(block.resist);
      if (keys.length) {
        const dominant = keys.reduce((a, b) => block.resist[a] <= block.resist[b] ? a : b);
        return RESIST_COLORS[dominant] || '#dddddd';
      }
    }
    return '#dddddd';
  }

  // ── How each ghost leaves ────────────────────────────
  function triggerDeathExplosion(b) {
    const x = b.x, y = b.y, power = b.power, ri = b.ri;
    const isLast  = gs.isLastBooha;
    const scale   = (isLast ? 1.6 : 1) * BURST_SCALE;
    const token   = gs.roundToken;
    Sound.play('leave', { who:ROSTER[ri].id, x });

    switch (power) {
      case 'heavy': {
        addShake(10 * scale);
        for (let i = 0; i < ~~(55 * scale); i++) {
          const ang = rnd(-Math.PI, 0), mag = rnd(3,15);
          pushCapped(confetti, CAP.confetti, {
            x:x+rnd(-20,20), y, vx:Math.cos(ang)*mag, vy:Math.sin(ang)*mag-rnd(2,8),
            life:1, decay:rnd(0.004,0.01), r:rnd(8,18),
            col:pick(['#f60','#f90','#fc0','#f40','#5a3010','#888']),
            sh:pick(['chunk','rect']), grav:rnd(0.5,0.9), bounce:0.45, bounced:false,
            rot:rnd(0,Math.PI*2), rotV:rnd(-0.08,0.08),
            wob:0, wobS:0, wobA:0, pls:0, plsS:0,
            sticky:rnd()<0.35, dustOnLand:true,
          });
        }
        pushCapped(waves, CAP.waves, {x, y:FLOOR_Y, r:4, maxR:90*scale, life:1, col:'#cc5500'});
        spawnDust(x-30,FLOOR_Y); spawnDust(x,FLOOR_Y); spawnDust(x+30,FLOOR_Y);
        break;
      }
      case 'ice': {
        addShake(7 * scale);
        for (let i = 0; i < ~~(60 * scale); i++) {
          const ang = rnd(-Math.PI, 0), mag = rnd(4,14);
          pushCapped(confetti, CAP.confetti, {
            x:x+rnd(-12,12), y, vx:Math.cos(ang)*mag, vy:Math.sin(ang)*mag,
            life:1, decay:rnd(0.002,0.006), r:rnd(5,14),
            col:pick(['#aef','#dff','#8df','#fff','#bcf','#6df']), sh:'crystal',
            grav:0.02, gravRamp:0.005, gravDelay:60, gravDelayT:0, dropGrav:0.55,
            rot:rnd(0,Math.PI*2), rotV:rnd(-0.15,0.15),
            wob:0, wobS:0, wobA:0, pls:0, plsS:0, bounce:0.2, bounced:false,
          });
        }
        gs.flash = 1.4;
        spawnRingCrack(x, y);
        break;
      }
      case 'fire': {
        addShake(8 * scale);
        for (let i = 0; i < ~~(80 * scale); i++) {
          const ang = rnd(-Math.PI, 0), mag = rnd(5,18);
          const dmgEnabled = rnd() < 0.4;
          const dc = {
            x:x+rnd(-15,15), y, vx:Math.cos(ang)*mag, vy:Math.sin(ang)*mag-rnd(1,4),
            life:1, decay:rnd(0.006,0.015), r:rnd(3,9),
            col:pick(['#f22','#f70','#fa0','#fe0','#f50']), sh:'flame',
            grav:rnd(0.04,0.1), rot:rnd(0,Math.PI*2), rotV:rnd(-0.3,0.3),
            wob:rnd(0,Math.PI*2), wobS:rnd(0.08,0.16), wobA:rnd(1,3),
            pls:rnd(0,Math.PI*2), plsS:rnd(0.15,0.25),
            bounce:0.3, bounced:false, hitOnce:false, power:'fire',
          };
          if (dmgEnabled) pushCapped(gs.damageConfetti, CAP.damageConfetti, dc);
          else            pushCapped(confetti, CAP.confetti, dc);
        }
        spawnScorch(x, y);
        pushCapped(waves, CAP.waves, {x, y, r:4, maxR:75*scale, life:1, col:'#ff6600'});
        break;
      }
      case 'princess': {
        addShake(4 * scale);
        for (let i = 0; i < ~~(70 * scale); i++) {
          const spread = rnd(-0.9,0.9), floatSpd = rnd(2.5,8);
          pushCapped(confetti, CAP.confetti, {
            x:x+rnd(-25,25), y, vx:spread*rnd(1,4), vy:-floatSpd,
            life:1, decay:rnd(0.008,0.016), r:rnd(5,12),
            col:pick(['#f8c','#fae','#c4a','#fde','#fff','#fbd','#ff88aa']), sh:'heart',
            grav:-0.04, gravRamp:0,
            rot:rnd(0,Math.PI*2), rotV:rnd(-0.12,0.12),
            wob:rnd(0,Math.PI*2), wobS:rnd(0.05,0.1), wobA:rnd(1,2.5),
            pls:rnd(0,Math.PI*2), plsS:rnd(0.12,0.22),
            popAt:rnd(0.4,0.75), popped:false,
          });
        }
        pushCapped(waves, CAP.waves, {x, y, r:4, maxR:55*scale, life:1, col:'#ff88cc'});
        break;
      }
      case 'rainbow': {
        addShake(7 * scale);
        const hues = [0, 30, 60, 120, 200, 270, 320];
        hues.forEach((h, i) => {
          setTimeout(() => {
            if (gs.roundToken !== token) return;
            pushCapped(waves, CAP.waves, {x, y, r:4, maxR:(80+i*12)*scale, life:1, col:`hsl(${h},100%,65%)`, thick:5-i*0.5});
          }, i * 18);
        });
        setTimeout(() => {
          if (gs.roundToken !== token) return;
          const cnt = ~~(90 * scale);
          for (let i = 0; i < cnt; i++) {
            const ang = rnd(-Math.PI, 0), mag = rnd(6,16), hue = rnd(0,360);
            const dc = {
              x:x+rnd(-18,18), y, vx:Math.cos(ang)*mag, vy:Math.sin(ang)*mag-rnd(2,6),
              life:1, decay:rnd(0.007,0.016), r:rnd(4,11),
              col:`hsl(${hue},100%,65%)`, sh:pick(['sparkle','star','crystal']),
              grav:rnd(0.12,0.22), rot:rnd(0,Math.PI*2), rotV:rnd(-0.2,0.2),
              wob:rnd(0,Math.PI*2), wobS:rnd(0.06,0.14), wobA:rnd(0.5,2.5),
              pls:rnd(0,Math.PI*2), plsS:rnd(0.12,0.22),
              damaging:rnd()<0.25, hitOnce:false, bounce:0.25, bounced:false,
            };
            if (dc.damaging) pushCapped(gs.damageConfetti, CAP.damageConfetti, dc);
            else             pushCapped(confetti, CAP.confetti, dc);
          }
        }, 130);
        break;
      }
      case 'nightmare': {
        gs.nightmareFlicker = true;
        gs.nightmareFlickerTimer = 45;
        setTimeout(() => {
          if (gs.roundToken !== token) return;
          gs.nightmareFlicker = false;
          gs.flash = 1.8;
          addShake(9 * scale);
          const bx = gs.blocks.filter(bl => !bl.broken).map(bl => bl.x);
          const spawnX = bx.length ? Math.max(...bx) + 40 : W * 0.75;
          const spawnY = FLOOR_Y - 80;
          for (let i = 0; i < ~~(70 * scale); i++) {
            const ang = rnd(-Math.PI*0.9, -Math.PI*0.1), mag = rnd(5,18);
            pushCapped(confetti, CAP.confetti, {
              x:spawnX+rnd(-20,20), y:spawnY,
              vx:Math.cos(ang)*mag, vy:Math.sin(ang)*mag,
              life:1, decay:rnd(0.007,0.016), r:rnd(4,12),
              col:pick(['#508','#80c','#b0f','#d4f','#304','#f0f','#fff']),
              sh:pick(['shard','star','sparkle']), grav:rnd(0.14,0.28),
              rot:rnd(0,Math.PI*2), rotV:rnd(-0.2,0.2),
              wob:rnd(0,Math.PI*2), wobS:rnd(0.06,0.14), wobA:rnd(0.5,2.5),
              pls:rnd(0,Math.PI*2), plsS:rnd(0.12,0.22),
              bounce:0.25, bounced:false,
            });
          }
          spawnTeleport(spawnX, spawnY);
        }, 480);
        return;
      }
      case 'monster': {
        const stages = [
          {delay:0,   count:20, magMax:10, rMax:8,  shakeV:5},
          {delay:180, count:35, magMax:18, rMax:13, shakeV:9},
          {delay:380, count:~~(60*scale), magMax:28, rMax:20, shakeV:14},
        ];
        stages.forEach(({delay, count, magMax, rMax, shakeV}) => {
          setTimeout(() => {
            if (gs.roundToken !== token) return;
            addShake(shakeV);
            for (let i = 0; i < count; i++) {
              const ang = rnd(-Math.PI,0), mag = rnd(3, magMax);
              pushCapped(confetti, CAP.confetti, {
                x:x+rnd(-20,20), y,
                vx:Math.cos(ang)*mag, vy:Math.sin(ang)*mag-rnd(1,5),
                life:1, decay:rnd(0.006,0.014), r:rnd(4, rMax),
                col:pick(['#0c4','#4f8','#cf0','#0f6','#3a0','#8f0','#44ff88']),
                sh:pick(['chunk','circle','sparkle']), grav:rnd(0.18,0.32),
                rot:rnd(0,Math.PI*2), rotV:rnd(-0.2,0.2),
                wob:rnd(0,Math.PI*2), wobS:rnd(0.06,0.14), wobA:rnd(0.5,2.5),
                pls:rnd(0,Math.PI*2), plsS:rnd(0.12,0.22),
                bounce:0.35, bounced:false,
              });
            }
            pushCapped(waves, CAP.waves, {x, y, r:4, maxR:(50+count)*scale, life:1, col:'#44ff88'});
          }, delay);
        });
        break;
      }
      case 'ultimate': {
        addShake(18 * scale);
         
        gs.blocks.forEach((block, idx) => {
        if (block.broken) return;
        // Measured to the nearest edge, so long planks count too.
        const nearX = clamp(x, block.x - block.w/2, block.x + block.w/2);
        const nearY = clamp(y, block.y - block.h/2, block.y + block.h/2);
        if (dist(x, y, nearX, nearY) > ULTIMATE_REACH) return;
        if (powerBlocked(block, 'ultimate', 'hit')) return;
           
          const m = MAT[block.material] || MAT.wood;
          const cnt = ~~(rnd(8,18));
          for (let i = 0; i < cnt; i++) {
            const ang = rnd(0, Math.PI*2), mag = rnd(4,16);
            const dc = {
              x:block.x+rnd(-block.w*0.5,block.w*0.5),
              y:block.y+rnd(-block.h*0.5,block.h*0.5),
              vx:Math.cos(ang)*mag, vy:Math.sin(ang)*mag-rnd(1,6),
              life:1, decay:rnd(0.006,0.014), r:rnd(4,12),
              col:pick([m.base,m.mid,m.spark,m.chip]),
              sh:pick(['chunk','shard','rect','sparkle']), grav:rnd(0.15,0.3),
              rot:rnd(0,Math.PI*2), rotV:rnd(-0.25,0.25),
              wob:rnd(0,Math.PI*2), wobS:rnd(0.06,0.14), wobA:rnd(0.5,2),
              pls:rnd(0,Math.PI*2), plsS:rnd(0.12,0.22),
              damaging:true, hitOnce:false, bounce:0.28, bounced:false, power:'ultimate',
            };
            pushCapped(gs.damageConfetti, CAP.damageConfetti, dc);
          }
          damageBlock(block, block.hp, block.x, block.y, 20, idx, false, 'ultimate');
        });
        gs.pct = (gs.brokenBlocks / gs.totalBlocks) * 100;
        const cnt2 = ~~(130 * scale);
        for (let i = 0; i < cnt2; i++) {
          const ang = rnd(-Math.PI,0), mag = rnd(8,26);
          pushCapped(confetti, CAP.confetti, {
            x:x+rnd(-30,30), y, vx:Math.cos(ang)*mag, vy:Math.sin(ang)*mag-rnd(2,8),
            life:1, decay:rnd(0.005,0.013), r:rnd(5,16),
            col:pick(['#f08','#f80','#ff0','#0fa','#08f','#c0f','#f48','#4fc','#fff']),
            sh:pick(['star','heart','crystal','sparkle','flame']), grav:rnd(0.14,0.26),
            rot:rnd(0,Math.PI*2), rotV:rnd(-0.25,0.25),
            wob:rnd(0,Math.PI*2), wobS:rnd(0.06,0.14), wobA:rnd(0.5,2.5),
            pls:rnd(0,Math.PI*2), plsS:rnd(0.12,0.22),
            bounce:0.3, bounced:false,
          });
        }
        spawnDetonation(x, y);
        break;
      }
      default: {
        const r2 = ROSTER[ri], cfg = r2.conf;
        const cnt = ~~(cfg.burst * scale);
        for (let i = 0; i < cnt; i++) {
          const ang = rnd(-Math.PI,0), mag = rnd(4,16);
          pushCapped(confetti, CAP.confetti, {
            x:x+rnd(-20,20), y, vx:Math.cos(ang)*mag, vy:Math.sin(ang)*mag-rnd(2,7),
            life:1, decay:rnd(0.008,0.018), r:rnd(cfg.sz[0], cfg.sz[1]),
            col:pick(cfg.cols), sh:pick(cfg.sh), grav:rnd(0.14,0.28),
            rot:rnd(0,Math.PI*2), rotV:cfg.spin?rnd(-0.2,0.2):0,
            wob:rnd(0,Math.PI*2), wobS:rnd(0.06,0.14), wobA:rnd(0.5,2.5),
            pls:rnd(0,Math.PI*2), plsS:rnd(0.12,0.22),
            bounce:rnd(0.2,0.45), bounced:false,
          });
        }
        addShake(6 * scale);
      }
    }
  }

  // ── Pre-explosion tell ───────────────────────────────
  function initTell(b) {
    b.tell = {phase:'squash', t:0, maxT:8};
    b.tellScaleX = 1; b.tellScaleY = 1; b.tellGlow = 0;
    addShake(2.5);
  }
  function updateTell(b) {
    if (!b.tell) return false;
    const tell = b.tell;
    tell.t++;
    if (tell.phase === 'squash') {
      const p = tell.t / tell.maxT;
      b.tellScaleX = 1 + Math.sin(p*Math.PI)*0.28;
      b.tellScaleY = 1 - Math.sin(p*Math.PI)*0.18;
      b.tellGlow   = Math.sin(p*Math.PI)*0.7;
      if (tell.t >= tell.maxT) { tell.phase='pause'; tell.t=0; tell.maxT=8; addShake(3.5); }
    } else if (tell.phase === 'pause') {
      b.tellScaleX = 1.15; b.tellScaleY = 0.88;
      b.tellGlow = 0.9 + rnd()*0.1;
      gs.flash = Math.max(gs.flash, 0.4);
      if (tell.t >= tell.maxT) {
        tell.phase = 'done'; b.tell = null;
        b.tellScaleX = 1; b.tellScaleY = 1; b.tellGlow = 0;
        return true;
      }
    }
    return false;
  }

  // ── Block x-range index ──────────────────────────────
  let blockXIndex = [];
  let blockIndexDirty = false;
  function markIndexDirty() { blockIndexDirty = true; }
  function buildBlockIndex() {
    blockXIndex = gs.blocks
      .map((b, i) => ({x:b.x, halfW:b.w*0.55, idx:i}))
      .sort((a,b) => a.x - b.x);
    blockIndexDirty = false;
  }
  function flushBlockIndex() {
    if (blockIndexDirty) buildBlockIndex();
  }

  // ── Structural collapse ──────────────────────────────
  function isBlockSupported(block, idx) {
    if (block.y + block.h / 2 >= FLOOR_Y - FLOOR_THRESHOLD) return true;
    const myLeft   = block.x - block.w / 2;
    const myRight  = block.x + block.w / 2;
    const myBottom = block.y + block.h / 2;
    for (let i = 0; i < gs.blocks.length; i++) {
      if (i === idx) continue;
      const other = gs.blocks[i];
      if (other.broken || other.falling) continue;
      const otherTop = other.y - other.h / 2;
      if (Math.abs(otherTop - myBottom) > 16) continue;
      const oLeft  = other.x - other.w / 2;
      const oRight = other.x + other.w / 2;
      const overlapLeft  = Math.max(myLeft,  oLeft);
      const overlapRight = Math.min(myRight, oRight);
      const overlap = overlapRight - overlapLeft;
      const minWidth = Math.min(block.w, other.w);
      if (overlap >= minWidth * SUPPORT_OVERLAP) return true;
    }
    return false;
  }

  // Visual-only companion to isBlockSupported(). It exposes where the stack
  // is carrying weight so the player can read a collapse before committing a
  // shot. This is intentionally cheap: the levels contain only a few dozen
  // blocks, and it runs only while the playfield is being drawn.
  function supportLoad(block, idx) {
    if (block.broken || block.falling) return 0;
    const myLeft=block.x-block.w/2, myRight=block.x+block.w/2;
    const myTop=block.y-block.h/2;
    let load=0;
    for(let i=0;i<gs.blocks.length;i++){
      if(i===idx)continue;
      const above=gs.blocks[i];
      if(above.broken||above.falling)continue;
      const aboveBottom=above.y+above.h/2;
      if(Math.abs(aboveBottom-myTop)>16)continue;
      const overlap=Math.min(myRight,above.x+above.w/2)-Math.max(myLeft,above.x-above.w/2);
      if(overlap>=Math.min(block.w,above.w)*SUPPORT_OVERLAP)load++;
    }
    return load;
  }

  function checkSupport() {
    let changed = true;
    while (changed) {
      changed = false;
      for (let i = 0; i < gs.blocks.length; i++) {
        const block = gs.blocks[i];
        if (block.broken || block.falling) continue;
        if (!isBlockSupported(block, i)) {
          block.falling = true;
          gs.collapseCount++;
          block.vy = block.vy || 0;
          changed = true;
          block.shake = 0.9;
          block.hitFlash = 0.5;
          spawnImpact(block.x, block.y, '#ffd27c', 7, 'collapse');
          spawnDust(block.x, block.y + block.h / 2);
          addShake(2.5);
        }
      }
    }
  }

  // ── Confetti update ──────────────────────────────────
  function updateConfetti() {
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i];
      if (c.gravDelay !== undefined) {
        c.gravDelayT = (c.gravDelayT || 0) + 1;
        if (c.gravDelayT > (c.gravDelay || 60))
          c.grav = Math.min(c.dropGrav || 0.55, c.grav + (c.gravRamp || 0.008));
      }
      c.vy += c.grav; c.wob += (c.wobS||0); c.pls += (c.plsS||0);
      c.x += c.vx + Math.sin(c.wob)*(c.wobA||0); c.y += c.vy;
      c.vx *= 0.987; c.rot += (c.rotV||0);
      if (c.y + c.r > FLOOR_Y) {
        if (!c.bounced) {
          c.bounced = true; c.vy *= -(c.bounce||0.25); c.vx *= 0.72; c.y = FLOOR_Y - c.r;
          if (c.dustOnLand) spawnDust(c.x, FLOOR_Y);
          if (c.sticky) { c.vx=0; c.vy=0; c.grav=0; }
        } else { c.vy *= -0.18; c.vx *= 0.8; c.y = FLOOR_Y-c.r; c.life -= 0.04; }
      }
      if (c.sh==='heart' && !c.popped && c.life < (c.popAt||0.55)) {
        c.popped = true;
        for (let j = 0; j < 6; j++) {
          const ang=rnd(0,Math.PI*2), mag=rnd(2,7);
          pushCapped(confetti, CAP.confetti, {
            x:c.x, y:c.y, vx:Math.cos(ang)*mag, vy:Math.sin(ang)*mag,
            life:0.7, decay:rnd(0.025,0.045), r:rnd(2,5),
            col:pick(['#f8c','#fae','#fbd','#fff','#ff88aa']),
            sh:'sparkle', grav:0.08, rot:rnd(0,Math.PI*2), rotV:rnd(-0.3,0.3),
            wob:0, wobS:0, wobA:0, pls:0, plsS:0, bounce:0.3, bounced:false,
          });
        }
      }
      c.life -= (c.decay||0.014);
      if (c.y > H+200) c.life = 0;
      if (c.life <= 0) confetti.splice(i, 1);
    }

    for (let i = gs.damageConfetti.length - 1; i >= 0; i--) {
      const c = gs.damageConfetti[i];
      if (c.gravDelay !== undefined) {
        c.gravDelayT = (c.gravDelayT||0) + 1;
        if (c.gravDelayT > (c.gravDelay||60))
          c.grav = Math.min(c.dropGrav||0.55, c.grav + (c.gravRamp||0.008));
      }
      c.vy += c.grav; c.wob += (c.wobS||0); c.pls += (c.plsS||0);
      c.x += c.vx + Math.sin(c.wob)*(c.wobA||0); c.y += c.vy;
      c.vx *= 0.987; c.rot += (c.rotV||0);
      if (c.y + c.r > FLOOR_Y) {
        if (!c.bounced) {
          c.bounced = true; c.vy *= -(c.bounce||0.25); c.vx *= 0.72; c.y = FLOOR_Y-c.r;
        } else { c.vy *= -0.15; c.y = FLOOR_Y-c.r; c.life -= 0.05; }
      }

      if (!c.hitOnce) {
        const cx = c.x, cr = c.r;
        let lo = 0, hi = blockXIndex.length;
        while (lo < hi) { const m = (lo+hi)>>1; if (blockXIndex[m].x + blockXIndex[m].halfW < cx - cr) lo=m+1; else hi=m; }
        for (let j = lo; j < blockXIndex.length; j++) {
          const entry = blockXIndex[j];
          if (entry.x - entry.halfW > cx + cr) break;
          const block = gs.blocks[entry.idx];
          if (!block || block.broken) continue;
          if (dist(cx, c.y, block.x, block.y) < entry.halfW + cr) {
            damageBlock(block, 1, cx, c.y, 5, entry.idx, false, c.power || null);
            c.hitOnce = true;
            break;
          }
        }
      }

      c.life -= (c.decay||0.014);
      if (c.life <= 0) gs.damageConfetti.splice(i, 1);
    }
  }

  function drawConfetti() {
    for (const c of confetti) {
      if (offscreen(c.x, c.y, c.r)) continue;
      ctx.save();
      ctx.globalAlpha = clamp(c.life, 0, 1) * (c.alpha||1);
      ctx.fillStyle = c.col;
      ctx.translate(c.x, c.y); ctx.rotate(c.rot);
      drawConfettiShape(c);
      ctx.restore();
    }
    for (const c of gs.damageConfetti) {
      if (offscreen(c.x, c.y, c.r)) continue;
      ctx.save();
      ctx.globalAlpha = clamp(c.life, 0, 1) * (c.alpha||1);
      ctx.fillStyle = c.col;
      ctx.translate(c.x, c.y); ctx.rotate(c.rot);
      drawConfettiShape(c);
      ctx.restore();
    }
  }

  function drawConfettiShape(c) {
    switch(c.sh){
      case 'circle':  ctx.beginPath();ctx.ellipse(0,0,c.r,c.r*0.5,0,0,Math.PI*2);ctx.fill();break;
      case 'rect':    ctx.fillRect(-c.r*0.55,-c.r*0.35,c.r*1.1,c.r*0.7);break;
      case 'star': {
        ctx.beginPath();
        for(let s=0;s<10;s++){const R=s%2?c.r*0.42:c.r,a=s*Math.PI/5-Math.PI/2;s?ctx.lineTo(Math.cos(a)*R,Math.sin(a)*R):ctx.moveTo(Math.cos(a)*R,Math.sin(a)*R);}
        ctx.closePath();ctx.fill();break;}
      case 'sparkle':{
        const pf=0.38+0.28*Math.sin(c.pls||0),r2=c.r*pf;
        ctx.beginPath();ctx.moveTo(0,-c.r);ctx.lineTo(r2*0.25,-r2*0.25);ctx.lineTo(c.r,0);ctx.lineTo(r2*0.25,r2*0.25);ctx.lineTo(0,c.r);ctx.lineTo(-r2*0.25,r2*0.25);ctx.lineTo(-c.r,0);ctx.lineTo(-r2*0.25,-r2*0.25);ctx.closePath();ctx.fill();break;}
      case 'heart':{
        ctx.beginPath();ctx.moveTo(0,c.r*0.35);ctx.bezierCurveTo(-c.r,-c.r*0.1,-c.r,-c.r*0.9,0,-c.r*0.5);ctx.bezierCurveTo(c.r,-c.r*0.9,c.r,-c.r*0.1,0,c.r*0.35);ctx.closePath();ctx.fill();break;}
      case 'shard':   {ctx.beginPath();ctx.moveTo(0,-c.r);ctx.lineTo(c.r*0.55,c.r*0.5);ctx.lineTo(-c.r*0.55,c.r*0.35);ctx.closePath();ctx.fill();break;}
      case 'crystal': {ctx.beginPath();ctx.moveTo(0,-c.r);ctx.lineTo(c.r*0.4,0);ctx.lineTo(0,c.r);ctx.lineTo(-c.r*0.4,0);ctx.closePath();ctx.fill();break;}
      case 'chunk':   {ctx.beginPath();ctx.moveTo(-c.r*0.5,-c.r*0.6);ctx.lineTo(c.r*0.6,-c.r*0.4);ctx.lineTo(c.r*0.4,c.r*0.5);ctx.lineTo(-c.r*0.6,c.r*0.3);ctx.closePath();ctx.fill();break;}
      case 'flame':   {ctx.beginPath();ctx.moveTo(0,c.r*0.5);ctx.quadraticCurveTo(c.r*0.8,0,c.r*0.3,-c.r*0.6);ctx.quadraticCurveTo(0,-c.r,-c.r*0.3,-c.r*0.6);ctx.quadraticCurveTo(-c.r*0.8,0,0,c.r*0.5);ctx.closePath();ctx.fill();break;}
      default:        ctx.beginPath();ctx.arc(0,0,c.r,0,Math.PI*2);ctx.fill();
    }
  }

  // ── Crack system ────────────────────────────────────
  const CRACKS = new Map();
  function getCracks(block, idx) {
    if (!CRACKS.has(idx)) {
      const w=block.w, h=block.h;
      const ml=(n,maxL)=>Array.from({length:n},()=>{
        const ox=rnd(-w*0.35,w*0.35),oy=rnd(-h*0.35,h*0.35),a=rnd(0,Math.PI*2),l=rnd(maxL*0.4,maxL);
        return{x1:ox,y1:oy,x2:ox+Math.cos(a)*l,y2:oy+Math.sin(a)*l,
          br:rnd()<0.4?{x:ox+Math.cos(a)*l*0.5,y:oy+Math.sin(a)*l*0.5,a:a+rnd(0.4,1.1)*(rnd()<0.5?1:-1),l:l*rnd(0.3,0.55)}:null};
      });
      CRACKS.set(idx,{minor:ml(3,Math.min(w,h)*0.35),mid:ml(5,Math.min(w,h)*0.55),heavy:ml(8,Math.min(w,h)*0.75)});
    }
    return CRACKS.get(idx);
  }
  function drawCracks(block, idx) {
    if (block.broken || block.maxHp<=1) return;
    const r = clamp(block.hp/block.maxHp, 0, 1); if (r>=1) return;
    const{minor,mid,heavy} = getCracks(block, idx);
    const lines = r<0.34?[...minor,...mid,...heavy] : r<0.67?[...minor,...mid] : minor;
    const alpha = r<0.34?0.75 : r<0.67?0.55 : 0.35;
    ctx.save(); ctx.globalAlpha=alpha; ctx.strokeStyle='rgba(0,0,0,0.65)'; ctx.lineWidth=1; ctx.lineCap='round';
    rrClip(ctx, block.x-block.w/2, block.y-block.h/2, block.w, block.h, 8);
    for (const l of lines) {
      ctx.beginPath(); ctx.moveTo(block.x+l.x1,block.y+l.y1); ctx.lineTo(block.x+l.x2,block.y+l.y2); ctx.stroke();
      if (l.br) { ctx.beginPath(); ctx.moveTo(block.x+l.br.x,block.y+l.br.y); ctx.lineTo(block.x+l.br.x+Math.cos(l.br.a)*l.br.l,block.y+l.br.y+Math.sin(l.br.a)*l.br.l); ctx.stroke(); }
    }
    ctx.restore();
  }

  // ── Levels ───────────────────────────────────────────
  function resetRound() {
    Sound.endFall(); Pop.clear();
    sparks.length=0; waves.length=0; impactBursts.length=0; dusts.length=0; confetti.length=0;
    powers.length=0; scorchMarks.length=0;
    CRACKS.clear(); shake.v=0;
    gs.dragging=false; gs.pct=0; gs.brokenBlocks=0; gs.goalReached=false;
    gs.shotsUsed=0; gs.goldFirst=false; gs.goldGone=false; gs.collapseCount=0; gs.chain=0; gs.hushUntil=0;
    gs.debTimer=0; gs.shotLock=false; gs.flash=0; gs.hitStop=0;
    gs.fireTrail=[]; gs.minis=[]; gs.frozen=new Map(); gs.bounces=0;
    gs.isLastBooha=false; gs.timeScale=1; gs.after=null;
    gs.nightmareFlicker=false; gs.nightmareFlickerTimer=0;
    gs.damageConfetti=[];
    blockIndexDirty = false;
  }

  // Builds the tower and hands out the ghosts.
  function loadRound(idx) {
    clearTimeout(gs.roundTransitionTimer);
    gs.roundTransitionTimer = null;
    gs.roundToken++;
    resetRound();
    gs.round = clamp(idx, 0, LEVELS.length - 1);
    const level = currentLevel();
    gs.blocks      = level.blocks.map((def, i) => cloneBlock(def, i));
    gs.totalBlocks = gs.blocks.length;
    if (gs.blocks[level.gold]) gs.blocks[level.gold].gold = true;
    bst.stocks = ROSTER.map(r => level.boohas[r.id] || 0);
    bst.sel = bst.stocks.findIndex(n => n > 0);
    buildBlockIndex();
    loadGhosts();
    gs.booha = makeBooha();
    Cards.setRoom(ROOMS[level.room]);
  }

  // A level begins: first meet any ghost that is new, then straight in.
  function openLevel(idx) {
    loadRound(idx);
    const level = currentLevel();
    const fresh = ROSTER.filter(r => level.boohas[r.id] && !Save.hasMet(r.id));
    if (fresh.length) {
      gs.phase = P.CARD;
      Cards.meet(fresh, () => { Save.meet(fresh.map(r => r.id)); startRound(); });
      Sound.play('unlock');
    } else startRound();
  }

  function startRound() {
    const level = currentLevel();
    gs.phase = P.PLAY; gs.paused = false;
    Save.setCurrent(gs.round);
    Cards.play({ number:gs.round+1, room:ROOMS[level.room], hint:gs.round===0&&!Save.goals(level.id) });
    showGoals(); showGhosts();
    Pop.say(level.boss?'boss':'level', { number:gs.round+1 });
    Sound.play(level.boss?'boss':'start');
  }

  // The bar on top: how each goal is going. 'no' means this try can't earn it.
  function showGoals() {
    const left = bst.left();
    Cards.goals([
      gs.goalReached ? 'yes' : 'maybe',
      gs.goalReached ? (left > 0 ? 'yes' : 'no') : (left > 0 ? 'maybe' : 'no'),
      gs.goldFirst ? 'yes' : (gs.goldGone || gs.shotsUsed > 1 || (gs.shotsUsed === 1 && !gs.booha?.launched) ? 'no' : 'maybe'),
    ], gs.pct);
  }
  function showGhosts() {
    Cards.ghosts(ROSTER.map((r, i) => ({ index:i, id:r.id, name:r.name, thumb:r.thumb, left:bst.stocks[i] }))
      .filter(g => currentLevel().boohas[g.id]), bst.sel);
  }

  function winLevel() {
    if (gs.phase !== P.PLAY) return;
    const level = currentLevel(), before = Save.goals(level.id);
    const earned = 1 + (bst.left() > 0 ? 2 : 0) + (gs.goldFirst ? 4 : 0);
    const result = Save.win(gs.round, earned);
    leavePlay();
    Cards.win({
      number:gs.round+1, earned, before, now:Save.goals(level.id),
      last:gs.round>=LEVELS.length-1, all:result.all, stars:Save.stars(),
      roomOpened:gs.round+1<LEVELS.length&&LEVELS[gs.round+1].room!==level.room&&result.opened ? ROOMS[LEVELS[gs.round+1].room] : null,
    });
  }
  function loseLevel() {
    const level = currentLevel();
    Save.miss(level.id);
    leavePlay();
    Cards.miss({ number:gs.round+1, pct:Math.floor(gs.pct), blocks:gs.totalBlocks-gs.brokenBlocks, skip:Save.canSkip(gs.round) });
  }
  function leavePlay() {
    clearTimeout(gs.roundTransitionTimer); gs.roundToken++;
    gs.phase = P.CARD; gs.paused = false; gs.dragging = false; gs.after = null;
    Pop.clear(); Sound.endFall();
  }

  function goHome() { leavePlay(); gs.phase = P.HOME; loadRound(Save.current()); Cards.home(); }
  function pause() {
    if (gs.phase !== P.PLAY || gs.paused || gs.goalReached) return;
    gs.paused = true;
    if (gs.dragging) { gs.dragging = false; if (gs.booha&&!gs.booha.launched) gs.booha = makeBooha(); }
    Sound.endFall();
    Cards.pause({ number:gs.round+1 });
  }

  // ── Game objects ────────────────────────────────────
  function makeBooha(rosterIdx) {
    const ri = rosterIdx ?? bst.sel;
    const r  = ROSTER[ri];
    const radius = r.power==='heavy'    ? B_RADIUS*1.35
                 : r.power==='princess' ? B_RADIUS*0.78
                 : B_RADIUS;
    return {
      launched:false, x:SLING_X, y:SLING_Y, vx:0, vy:0,
      radius, baseRadius:radius,
      settledF:0, confettiFired:false, damageThisShot:0,
      ri, power:r.power,
      piercedOnce:false, spawnedMinis:false,
      trailTimer:0, lifeFrames:0, maxLifeFrames:420,
      tell:null, tellScaleX:1, tellScaleY:1, tellGlow:0,
      _teleported:false,
      impactCompress:0, impactCompressDir:0,
    };
  }

  // v4: cloneBlock reads traits and resist from level def
  function cloneBlock(def, idx) {
    const y = typeof def.floorOffset==='number' ? FLOOR_Y-def.floorOffset : def.y;
    CRACKS.delete(idx);
    return {
      x:def.x, y, w:def.w, h:def.h, material:def.material||'wood',
      hp:def.hp||1, maxHp:def.hp||1,
      broken:false,
      falling:false,
      shake:0, vy:0, fallen:false, hitFlash:0,
      frozen:false, burning:false, burnTimer:0, ringCrack:false, compressY:0,
       
      // v4: trait & resist system
      traits: Array.isArray(def.traits) ? [...def.traits] : [],
      resist: def.resist ? {...def.resist} : {},
      gold: false,
      burnBoost: def.burnBoost === true,
      burnStacks: 0,
    };
  }

  // ── Power helpers ────────────────────────────────────
  function applyFireBurn(block) {
    if (block.broken) return;
    if (powerBlocked(block, 'fire', 'burn')) return;
    // Stack-based: first hit ignites, second hit enables damage ticks
    block.burnStacks = (block.burnStacks || 0) + 1;
    if (block.burnStacks === 1) {
      // First hit — ignite only, no damage yet
      block.burning = true;
      block.burnTimer = block.burnBoost ? 160 : 120;
      block.burnDamageEnabled = false;
    } else {
      // Second hit — enable real damage ticks
      block.burnDamageEnabled = true;
      // Refresh timer so it doesn't immediately expire
      block.burnTimer = Math.max(block.burnTimer, block.burnBoost ? 120 : 80);
    }
  }

  // v4: updateBurning checks burnimmune before ticking
  function updateBurning() {
    gs.blocks.forEach((block, idx) => {
      if (!block.burning || block.broken) return;
      if (powerBlocked(block, 'fire', 'burn')) { block.burning = false; return; }
      block.burnTimer--;
      const tickRate = block.burnBoost ? 28 : 40;
      if (block.burnTimer % tickRate === 0 && block.hp > 0) {
        // Ignited but not stacked — smoke and embers only, no damage
        if (!block.burnDamageEnabled) {
          spawnEmber(block.x + rnd(-block.w/2, block.w/2), block.y - block.h/2);
          spawnEmber(block.x + rnd(-block.w/2, block.w/2), block.y - block.h/2);
        } else {
          // Second stack — real damage ticks
          damageBlock(block, 1, block.x, block.y, 8, idx, false, 'fire');
          spawnEmber(block.x + rnd(-block.w/2, block.w/2), block.y - block.h/2);
          // Spread boost: spread fire faster to nearby blocks
          if (block.burnBoost) {
            gs.blocks.forEach(other => {
              if (!other.broken && other !== block &&
                  dist(other.x, other.y, block.x, block.y) < 70) {
                applyFireBurn(other);
              }
            });
          }
        }
      }
      if (block.burnTimer <= 0) {
        block.burning = false;
        block.burnStacks = 0;
        block.burnDamageEnabled = false;
      }
    });
  }

   
  function updateFrozen() {
    for (const [idx, frames] of gs.frozen.entries()) {
      if (frames<=0) {
        const block = gs.blocks[idx];
        gs.frozen.delete(idx);
        if (block && !block.broken) {
          block.frozen=false;
          damageBlock(block, block.hp, block.x, block.y, 18, idx, true, 'ice');
          spawnIce(block.x, block.y, block.w, block.h);
        }
      } else gs.frozen.set(idx, frames-1);
    }
  }

// ── v4: Block damage ─────────────────────────────────
  // power param (string|null): the Booha power causing this damage.
  // Checks powerBlocked() and applies resist scalar before dealing damage.
  // One shot's blocks are counted together: the bells climb, the number floats
  // up, and 3, 5, 8 and 12 earn a word.
  function countBreak(block, mat) {
    gs.chain++;
    Sound.play('break', { mat, n:gs.chain, x:block.x });
    if (gs.chain>1) Pop.note(`×${gs.chain}`, block.x, block.y-block.h/2-8, gs.chain>=8?'pink':gs.chain>=5?'orange':gs.chain>=3?'gold':'cream');
    const kind=Pop.wordForCount(gs.chain);
    if (kind) Pop.say(kind);
  }

  function damageBlock(block, amount, hx, hy, spd, idx, doSFX=true, power=null) {
    if (block.broken || block.frozen) return;

    // Check full immunity first
    if (power && powerBlocked(block, power, 'hit')) {
      spawnWave(hx, hy, '#ffffff', 26);
      spawnImpact(hx, hy, traitGlowColor(block) || '#ffffff', spd, 'immune');
      block.hitFlash = 0.35;
      block.shake = 0.65;
      addShake(1.5);
      return;
    }

    // Apply damage resistance (scalar 0–1 means less damage)
    const resist = power ? getResist(block, power) : 1;
    const actualAmount = amount * resist;
    if (actualAmount <= 0) return;

    const load=supportLoad(block,idx);
    const weakHit=load>1;
    block.hp -= actualAmount;
    if (gs.booha) gs.booha.damageThisShot=Math.max(gs.booha.damageThisShot,actualAmount);
    block.shake=weakHit?1.45:1.15; block.hitFlash=1;
    block.compressY=Math.max(block.compressY||0,weakHit?8:3);
    const mat=block.material, m=MAT[mat]||MAT.wood;
    spawnSparks(hx, hy, mat, spd, ~~(6+spd*0.5));
    spawnWave(hx, hy, m.spark, 35+spd*2);
    spawnImpact(hx, hy, m.spark, spd, block.hp<=0 ? (weakHit?'break-weak':'break') : (weakHit?'weak':'hit'));
    if (weakHit) {
      spawnWave(hx,hy,'#ffcf70',Math.min(76,42+spd*1.5));
      gs.hitStop=Math.max(gs.hitStop,2);
      gs.flash=Math.max(gs.flash,0.5);
      addShake(Math.min(8,spd*0.5+2));
    } else if (spd>10) addShake(Math.min(6, spd*0.4));
    if (block.hp<=0) {
      block.broken=true; gs.brokenBlocks++;
      gs.pct=(gs.brokenBlocks/gs.totalBlocks)*100;
      maybeReachGoal();
      if (gs.booha) gs.booha.damageThisShot=gs.pct;
      if (mat==='glass') { spawnGlass(block.x,block.y,block.w,block.h); spawnWave(block.x,block.y,'#b7ecff',70); }
      else { spawnSparks(block.x,block.y,mat,spd+4,20); spawnWave(block.x,block.y,m.spark,60); }
      if (gs.pct>50 && rnd()<0.35) {
        const nearby=gs.blocks.filter(bl=>!bl.broken&&dist(bl.x,bl.y,block.x,block.y)<120);
        nearby.slice(0,2).forEach(nb=>{spawnSparks(nb.x,nb.y,nb.material,spd*0.6,8);nb.hitFlash=0.5;});
      }
      gs.hitStop=Math.max(gs.hitStop, spd>12 ? 5 : 3);
      addShake(Math.min(10, spd*0.6+4));
      countBreak(block, mat);
      if (block.gold) {
        gs.goldGone=true;
        if (gs.shotsUsed===1) { gs.goldFirst=true; Pop.say('gold'); Sound.play('gold', { x:block.x }); }
      }
      showGoals();
      gs.debTimer=18;
      markIndexDirty();
      checkSupport();
    }
  }

   
  // Nightmare flies where it is aimed. As it reaches its first block it
  // vanishes and comes back at that block from the far side, at that height.
  function teleportBehind(b, block) {
    b._teleported=true;
    const from=b.x;
    spawnTeleport(b.x,b.y);
    const clear=x=>!gs.blocks.some(bl=>!bl.broken&&
      dist(x,b.y,clamp(x,bl.x-bl.w/2,bl.x+bl.w/2),clamp(b.y,bl.y-bl.h/2,bl.y+bl.h/2))<b.radius+2);
    let x=block.x+block.w/2+b.radius+4;
    while(x<W-b.radius&&!clear(x)) x+=6;
    const speed=Math.max(14,Math.hypot(b.vx,b.vy)*1.3);
    b.x=Math.min(x,W-b.radius); b.vx=-speed; b.vy=Math.min(b.vy,0)*0.3-1;
    Sound.play('vanish', { x:from, to:b.x });
    spawnTeleport(b.x,b.y);
  }

 // ── v4: Block collision ─────────────────────────────
  function blockCollide(block, idx) {
    const b=gs.booha; if(!b||!b.launched||block.broken) return;
    if (b.tell) return;
    const cx=clamp(b.x,block.x-block.w/2,block.x+block.w/2);
    const cy=clamp(b.y,block.y-block.h/2,block.y+block.h/2);
    const dx=b.x-cx, dy=b.y-cy, dsq=dx*dx+dy*dy;
    if (dsq>b.radius*b.radius) return;
    const spd=Math.hypot(b.vx,b.vy);
    if (spd<MIN_IMPACT) return;
    if (b.power==='nightmare'&&!b._teleported) { teleportBehind(b, block); return; }
    if (b.power==='ultimate'&&!b.fuse) { b.fuse=ULTIMATE_FUSE; Sound.play('fuse', { x:b.x }); }
    sndHit(block.material, spd, cx);
    const power=b.power;

    // v4: immunity checks
    const fireImmune     = powerBlocked(block, 'fire',     'hit');
    const iceImmune      = powerBlocked(block, 'ice',      'hit') || powerBlocked(block, 'ice',     'freeze');
    const rainbowImmune  = powerBlocked(block, 'rainbow',  'hit') || powerBlocked(block, 'rainbow', 'convert');
    const ultimateImmune = powerBlocked(block, 'ultimate', 'hit');
    const heavyImmune    = powerBlocked(block, 'heavy',    'hit');
    const rockImmune     = powerBlocked(block, 'rock',     'hit');

    const fullyBlocked =
      (power==='fire'      && fireImmune)     ||
      (power==='ultimate'  && ultimateImmune) ||
      (power==='heavy'     && heavyImmune)    ||
      (power==='rock'      && rockImmune)     ||
      (power==='ice'       && iceImmune)      ||
      (power==='rainbow'   && rainbowImmune);

    if (fullyBlocked) {
      spawnWave(cx, cy, '#ffffff', 32);
      spawnWave(cx, cy, traitGlowColor(block) || '#ffffff', 22);
      spawnImpact(cx, cy, traitGlowColor(block) || '#ffffff', spd, 'immune');
      for (let i = 0; i < 10; i++) {
        const a = rnd(0, Math.PI*2), mag = rnd(2, 7);
        pushCapped(sparks, CAP.sparks, {
          x: cx, y: cy,
          vx: Math.cos(a)*mag, vy: Math.sin(a)*mag - rnd(1, 3),
          life: 1, r: rnd(2, 5),
          col: traitGlowColor(block) || '#ffffff',
          type: 'dot', grav: 0.18, rot: 0, rotV: 0,
          decay: rnd(0.03, 0.06)
        });
      }
      block.hitFlash = 0.6;
      addShake(2.5);
      if (performance.now()-gs.lastNope>260) { gs.lastNope=performance.now(); Pop.note('NOPE!', cx, cy-24, 'blue'); Sound.play('nope', { x:cx }); }
      const nx=dx===0&&dy===0?1:dx/Math.sqrt(dsq||1), ny=dx===0&&dy===0?0:dy/Math.sqrt(dsq||1);
      const dot=b.vx*nx+b.vy*ny;
      b.vx=(b.vx-2*dot*nx)*BOUNCE; b.vy=(b.vy-2*dot*ny)*BOUNCE;
      if(Math.abs(dx)>Math.abs(dy)) b.x=cx+nx*(b.radius+1); else b.y=cy+ny*(b.radius+1);
      return;
    }

     
    // Special effects — only reach here if not fully blocked
    if (power==='ice')      { spawnRingCrack(cx,cy); block.ringCrack=true; }
    if (power==='fire')     { spawnScorch(cx,cy); }
    if (power==='heavy')    { block.compressY=6; }
    if (power==='princess') { b.impactCompress=1; b.impactCompressDir=Math.atan2(dy,dx); }

    if (power==='ice' && !block.frozen) {
      block.frozen=true; gs.frozen.set(idx,90); Sound.play('freeze', { x:cx });
      spawnWave(cx,cy,'#aaeeff',50); spawnSparks(cx,cy,'ice',spd,10); addShake(4);
    }
    if (power==='rainbow') {
      if (block.material!=='glass') { block.material='glass'; block.hp=1; block.maxHp=1; }
      spawnWave(cx,cy,'#ff88ff',55);
      Sound.play('colors', { x:cx });
      // "Convert a whole wall" — everything nearby that isn't already
      // glass and isn't marked convertimmune turns fragile too, so one
      // shot primes a cluster instead of softening a single block.
      const RAINBOW_RADIUS = 130;
      const RAINBOW_COLORS = ['#f06','#f80','#ff0','#0f6','#08f','#80f','#f0f'];
      gs.blocks.forEach((blk,j)=>{
        if (j===idx || blk.broken || blk.material==='glass') return;
        if (dist(blk.x,blk.y,cx,cy) > RAINBOW_RADIUS) return;
        if (powerBlocked(blk,'rainbow','convert')) return;
        blk.material='glass'; blk.hp=1; blk.maxHp=1;
        spawnWave(blk.x,blk.y,RAINBOW_COLORS[j % RAINBOW_COLORS.length],40);
      });
    }
    if (power==='princess' && !b.spawnedMinis) {
      b.spawnedMinis=true;
      Sound.play('split', { x:cx });
      for (let m=0;m<3;m++) {
        const ang=-Math.PI*0.5+rnd(-0.6,0.6);
        gs.minis.push({isMini:true, x:cx, y:cy, vx:Math.cos(ang)*rnd(8,14), vy:Math.sin(ang)*rnd(8,14)-rnd(3,6), radius:B_RADIUS*0.45, launched:true, life:1, ri:b.ri});
      }
    }

    // Damage
    let dmg=0;
    if      (power==='heavy')  dmg=2;
    else if (power==='ice')    dmg=0;
    else dmg = block.material==='stone'?(spd>11?1:0) : block.material==='glass'?1 : block.material==='soft'?(spd>5?1:0) : (spd>7?1:0);
    if (dmg>0) damageBlock(block,dmg,cx,cy,spd,idx,true,power);

    // Fire spread
    if (power==='fire') {
    Sound.play('ignite', { x:cx });
    gs.blocks.forEach((blk,i)=>{
    if(!blk.broken && dist(blk.x,blk.y,block.x,block.y)<80) applyFireBurn(blk);
   });
 }

    if (power==='rock'&&!b.piercedOnce) { b.piercedOnce=true; return; }
    if (power==='monster') { gs.bounces++; Sound.play('grow', { n:Math.min(12,gs.bounces), x:b.x }); b.radius=Math.min(b.baseRadius*(1+gs.bounces*0.22),B_RADIUS*2.8); }

    const nx=dx===0&&dy===0?1:dx/Math.sqrt(dsq||1), ny=dx===0&&dy===0?0:dy/Math.sqrt(dsq||1);
    const dot=b.vx*nx+b.vy*ny;
    b.vx=(b.vx-2*dot*nx)*BOUNCE; b.vy=(b.vy-2*dot*ny)*BOUNCE;
    if(Math.abs(dx)>Math.abs(dy)) b.x=cx+nx*(b.radius+1); else b.y=cy+ny*(b.radius+1);
  }

  function miniCollide(mini) {
    for (let i=0;i<gs.blocks.length;i++) {
      const block=gs.blocks[i]; if(block.broken)continue;
      const cx=clamp(mini.x,block.x-block.w/2,block.x+block.w/2);
      const cy=clamp(mini.y,block.y-block.h/2,block.y+block.h/2);
      if(dist(mini.x,mini.y,cx,cy)<mini.radius){
        damageBlock(block,1,cx,cy,Math.hypot(mini.vx,mini.vy),i,true,null);
        const nx=(mini.x-cx)||1, ny=(mini.y-cy)||0, l=Math.hypot(nx,ny)||1;
        mini.vx=(mini.vx-2*(mini.vx*(nx/l)+mini.vy*(ny/l))*(nx/l))*0.65;
        mini.vy=(mini.vy-2*(mini.vx*(nx/l)+mini.vy*(ny/l))*(ny/l))*0.65;
      }
    }
  }

  // ── updateBlocks ─────────────────────────────────────
  function updateBlocks() {
    flushBlockIndex();
    let anyFallingLanded = false;

    for (let i = 0; i < gs.blocks.length; i++) {
      const block = gs.blocks[i];

      if (block.broken) {
        block.vy += GRAVITY * 0.6;
        block.y  += block.vy;
        if (!block.fallen && block.y + block.h / 2 >= FLOOR_Y) {
          block.y = FLOOR_Y - block.h / 2;
          block.fallen = true;
          const s = Math.abs(block.vy); if (s > 5) Sound.play('land', { hard:s/24, x:block.x });
          if (s > 6) {
            spawnDust(block.x, FLOOR_Y);
            spawnDust(block.x + rnd(-20,20), FLOOR_Y);
            spawnSparks(block.x, FLOOR_Y, block.material, s, 6);
          }
          block.vy *= -0.18;
        }
        block.vy *= 0.985;
        if (block.compressY > 0) { block.compressY *= 0.7; if (block.compressY < 0.5) block.compressY = 0; }
        block.shake *= 0.84; block.hitFlash *= 0.8;
        continue;
      }

      if (block.falling) {
        block.vy += GRAVITY;
        block.y  += block.vy;

        if (block.y + block.h / 2 >= FLOOR_Y) {
          block.y   = FLOOR_Y - block.h / 2;
          const spd = Math.abs(block.vy);
          block.vy  = 0;
          block.falling = false;
          anyFallingLanded = true;

          if (spd > 4) Sound.play('land', { hard:spd/20, x:block.x });
          if (spd > 4) {
            spawnDust(block.x, FLOOR_Y);
            addShake(Math.min(5, spd * 0.25));
            spawnSparks(block.x, FLOOR_Y, block.material, spd, 5);
          }
          if (spd >= FALL_CRUSH_SPEED) {
            const crushDmg = spd >= FALL_CRUSH_SPEED * 1.8 ? 2 : 1;
            damageBlock(block, crushDmg, block.x, block.y, spd, i, true, null);
          }
        } else {
          for (let j = 0; j < gs.blocks.length; j++) {
            if (i === j) continue;
            const other = gs.blocks[j];
            if (other.broken || other.falling) continue;

            const otherTop    = other.y - other.h / 2;
            const blockBottom = block.y + block.h / 2;

            if (blockBottom >= otherTop && blockBottom <= otherTop + block.vy + 2) {
              const overlapL = Math.max(block.x - block.w/2, other.x - other.w/2);
              const overlapR = Math.min(block.x + block.w/2, other.x + other.w/2);
              if (overlapR - overlapL > block.w * SUPPORT_OVERLAP) {
                const spd = Math.abs(block.vy);
                block.y   = otherTop - block.h / 2;
                block.vy  = 0;
                block.falling = false;
                anyFallingLanded = true;

                if (spd > 4) Sound.play('land', { hard:spd/20, x:block.x });
                if (spd > 4) {
                  spawnDust(block.x, otherTop);
                  addShake(Math.min(4, spd * 0.2));
                }
                if (spd >= FALL_CRUSH_SPEED) {
                  const crushDmg = spd >= FALL_CRUSH_SPEED * 1.8 ? 2 : 1;
                  damageBlock(other, crushDmg, other.x, other.y, spd, j, true, null);
                }
                break;
              }
            }
          }
        }
      }

      if (block.compressY > 0) { block.compressY *= 0.7; if (block.compressY < 0.5) block.compressY = 0; }
      block.shake   *= 0.84;
      block.hitFlash *= 0.8;
    }

    if (anyFallingLanded) {
      markIndexDirty();
      checkSupport();
    }

    if (gs.debTimer > 0) { if (gs.debTimer === 18 && gs.chain >= 3) Sound.play('rubble'); gs.debTimer--; }
    updateBurning();
    updateFrozen();

    for (let i = scorchMarks.length - 1; i >= 0; i--) {
      scorchMarks[i].life -= scorchMarks[i].decay;
      if (scorchMarks[i].life <= 0) scorchMarks.splice(i, 1);
    }
  }

  function updateMinis() {
    for(let i=gs.minis.length-1;i>=0;i--){
      const m=gs.minis[i];
      m.vy+=GRAVITY; m.vx*=AIR; m.vy*=AIR; m.x+=m.vx; m.y+=m.vy;
      if(m.y+m.radius>=FLOOR_Y){m.y=FLOOR_Y-m.radius;m.vy*=-0.35;m.vx*=0.8;m.life-=0.12;}
      if(m.x<0||m.x>W)m.life-=0.2;
      miniCollide(m); m.life-=0.008;
      if(m.life<=0)gs.minis.splice(i,1);
    }
  }
  function updateNightmareFlicker() {
    if(!gs.nightmareFlicker)return;
    gs.nightmareFlickerTimer--;
    if(gs.nightmareFlickerTimer<=0)gs.nightmareFlicker=false;
  }

  // ── Between shots ────────────────────────────────────
  // Falling blocks and ice about to shatter always finish first. Fire, minis and
  // burning bits only hold things up when this was the last ghost and they could
  // still win the round.
  function waitForCalm(least) { gs.after={least, steps:0}; }
  function fieldIsBusy() {
    if (gs.frozen.size>0 || gs.blocks.some(bl=>!bl.broken&&bl.falling)) return true;
    if (bst.stocks.some(n=>n>0)) return false;
    return gs.minis.length>0 || gs.damageConfetti.some(c=>!c.hitOnce&&!c.bounced) ||
      gs.blocks.some(bl=>!bl.broken&&bl.burning&&bl.burnDamageEnabled);
  }
  function updateAfterShot() {
    const after=gs.after; if(!after||gs.goalReached)return;
    after.steps++;
    if(after.steps<after.least||(!after.lost&&after.steps<AFTER_MAX&&fieldIsBusy()))return;
    // A lost round gets its word before the card covers it.
    if(!after.lost&&gs.phase===P.PLAY&&!bst.left()){
      sayLost(gs.totalBlocks-gs.brokenBlocks<=2?'close':'lost');
      return;
    }
    gs.after=null;
    if(after.lost) loseLevel(); else finishShot();
  }
  function sayLost(kind) {
    Pop.say(kind); Sound.play(kind==='close'?'close':'lose');
    gs.after={least:84, steps:0, lost:true};
  }

  // ── Update: booha ────────────────────────────────────
  function updateBooha() {
    updateAfterShot();
    const b=gs.booha; if(!b||!b.launched){ Sound.endFall(); return; }
    if(b.confettiFired){ Sound.endFall(); return; }
    if(b.tell){
      Sound.endFall();
      const fire=updateTell(b);
      if(fire){ b.confettiFired=true; triggerDeathExplosion(b); waitForCalm(b.power==='fire'||b.power==='rainbow'?AFTER_MIN+18:AFTER_MIN); }
      return;
    }
    if(b.launched&&!b.confettiFired&&!gs.shotLock){
      b.lifeFrames++;
      if(b.lifeFrames>=b.maxLifeFrames){
        b.y=FLOOR_Y-b.radius; b.vx=0; b.vy=0;
        if(b.power==='nightmare'){
          b.confettiFired=true; triggerDeathExplosion(b);
          waitForCalm(AFTER_MIN+30);
        } else { initTell(b); }
        return;
      }
    }
    // Ultimate: a short fuse after the first hit, then it stops and blows.
    if(b.fuse>0&&--b.fuse===0){ initTell(b); return; }
    const ts=gs.timeScale;
    b.vy+=GRAVITY*ts; b.vx*=Math.pow(AIR,ts); b.vy*=Math.pow(AIR,ts);
    b.x+=b.vx*ts; b.y+=b.vy*ts;
    b.trailTimer++;
    const tt=b.trailTimer;
    switch(b.power){
      case 'heavy':     if(tt%4===0)spawnHeavyDust(b.x,b.y); break;
      case 'rock':      if(tt%3===0)spawnChipTrail(b.x,b.y,b.vx,b.vy); break;
      case 'ice':       if(tt%3===0)spawnIceVapor(b.x,b.y); break;
      case 'fire':      if(rnd()<0.45)spawnEmber(b.x,b.y); break;
      case 'rainbow':   if(tt%2===0){const so=Math.sin(tt*0.18)*12;spawnRainbow(b.x,b.y+so);} break;
      case 'nightmare': if(tt%5===0)spawnGhostTrail(b.x-b.vx*3,b.y-b.vy*3,b.ri); break;
      case 'monster':   if(tt%3===0){const thk=1+gs.bounces*0.5;for(let i=0;i<thk;i++)spawnEmber(b.x+rnd(-4,4),b.y+rnd(-4,4));} break;
      case 'princess':  if(tt%4===0)pushCapped(sparks,CAP.sparks,{x:b.x+rnd(-8,8),y:b.y+rnd(-8,8),vx:rnd(-1,1),vy:rnd(-1,0.5),life:0.8,r:rnd(2,5),col:pick(['#f8c','#fae','#fff']),type:'dot',grav:0.02,rot:0,rotV:0,decay:rnd(0.025,0.045)}); break;
    }
    if(b.impactCompress>0){b.impactCompress*=0.8;if(b.impactCompress<0.05)b.impactCompress=0;}
    if(b.x-b.radius<0){b.x=b.radius;b.vx*=-BOUNCE;}
    if(b.x+b.radius>W){b.x=W-b.radius;b.vx*=-BOUNCE;}
    if(b.y+b.radius>=FLOOR_Y){
      const s=Math.abs(b.vy)*ts;
      if(s>4)Sound.play('bounce',{hard:s/24,x:b.x});
      if(s>8){spawnDust(b.x,FLOOR_Y);addShake(Math.min(4,s*0.2)*(gs.isLastBooha?1.8:1));}
      b.y=FLOOR_Y-b.radius; b.vy*=-0.38; b.vx*=0.86;
      if(b.power==='heavy'&&s>10){for(let i=0;i<20;i++)spawnSparks(b.x,FLOOR_Y,'stone',s,1);addShake(8*(gs.isLastBooha?1.8:1));}
      if(b.power==='monster'){gs.bounces++;b.radius=Math.min(b.baseRadius*(1+gs.bounces*0.22),B_RADIUS*2.8);}
    }
    for(let i=0;i<gs.blocks.length;i++)blockCollide(gs.blocks[i],i);
    const spd=Math.hypot(b.vx,b.vy), onFloor=Math.abs(b.y-(FLOOR_Y-b.radius))<3;
    if(onFloor||b.settledF>0){ Sound.endFall(); if(spd>ROLL_MIN_SPEED)Sound.play('roll',{k:clamp(spd/ROLL_MAX_SPEED,0,1),x:b.x}); }
    else Sound.fly(b.x,b.y,deepGhost(b.power));
    if(spd<REST_THR&&onFloor){
      b.vx*=0.985; b.vy*=0.985; b.settledF++;
      if(!b.confettiFired&&b.settledF>=SETTLE_NEED){
        if(!b.tell&&b.power!=='nightmare'){
          initTell(b);
        } else if(b.power==='nightmare'&&!b.confettiFired){
          b.confettiFired=true; triggerDeathExplosion(b);
          waitForCalm(AFTER_MIN+30);
        }
      }
    } else b.settledF=0;
    if(gs.isLastBooha&&b.launched&&gs.timeScale>0.55)gs.timeScale=Math.max(0.55,gs.timeScale-0.008);
    if((b.y>H+200||b.x<-200||b.x>W+200)&&!gs.shotLock)finishShot();
  }

  // ── The next ghost ───────────────────────────────────
  function finishShot() {
    if (gs.shotLock || gs.goalReached) return;
    Sound.endFall();
    gs.timeScale=1;
    if (!bst.left()) { sayLost('lost'); gs.booha=null; return; }
    if (gs.booha && gs.booha.damageThisShot <= 0) { Pop.say('miss'); Sound.play('miss'); }
    advanceSelector();
    gs.isLastBooha=bst.left()===1;
    if (gs.isLastBooha) { Pop.say('last'); Sound.play('lastone'); }
    gs.booha=makeBooha(); gs.bounces=0;
    gs.fireTrail=[]; gs.minis=[]; gs.frozen=new Map(); gs.damageConfetti=[];
    showGoals(); showGhosts();
  }
  function advanceSelector() {
    for(let i=0;i<ROSTER.length;i++){const t=(bst.sel+i)%ROSTER.length;if(bst.stocks[t]>0){bst.sel=t;return;}}
  }

  // ── FX update ────────────────────────────────────────
  function updateFX() {
    for(let i=sparks.length-1;i>=0;i--){
      const p=sparks[i];
      p.vy+=p.grav; p.x+=p.vx; p.y+=p.vy; p.vx*=0.97;
      if(p.rot!==undefined)p.rot+=p.rotV;
      p.life-=(p.decay||0.025)+0.005*rnd();
      if(p.y>FLOOR_Y-p.r&&(p.type==='chip'||p.type==='shard')){p.y=FLOOR_Y-p.r;p.vy*=-0.38;p.vx*=0.78;if(Math.abs(p.vy)>5)spawnDust(p.x,FLOOR_Y);}
      if(p.life<=0)sparks.splice(i,1);
    }
    for(let i=waves.length-1;i>=0;i--){const w=waves[i];w.r+=(w.maxR-w.r)*0.18;w.life-=0.07;if(w.life<=0)waves.splice(i,1);}
    for(let i=impactBursts.length-1;i>=0;i--){
      const p=impactBursts[i];
      p.r+=(p.maxR-p.r)*0.28;
      p.life-=p.decay;
      if(p.life<=0)impactBursts.splice(i,1);
    }
    for(let i=dusts.length-1;i>=0;i--){
      const d=dusts[i];
      if(d.falling){d.y=(d.y||0)+(d.vy||2);}
      d.r+=(d.maxR-d.r)*0.12; d.life-=0.05; if(d.life<=0)dusts.splice(i,1);
    }
    shake.v*=shake.decay;
    updateConfetti();
    updateMinis();
    updateNightmareFlicker();
  }

  // ── Input ────────────────────────────────────────────
  function worldPt(evt) {
    const r=canvas.getBoundingClientRect(), at=evt.touches?evt.touches[0]:evt;
    return {x:(at.clientX-r.left)*(VIEW_W/r.width)-SCENE_X, y:(at.clientY-r.top)*(VIEW_H/r.height)-SCENE_Y};
  }

  function selectGhost(i) {
    if (gs.phase!==P.PLAY||gs.paused||!bst.stocks[i]||!gs.booha||gs.booha.launched||gs.shotLock) return;
    bst.sel=i; gs.dragging=false; gs.booha=makeBooha();
    Sound.play('pick', { n:i });
    showGhosts();
  }

  function onDown(evt){
    if(gs.phase!==P.PLAY||gs.paused)return;
    Sound.wake();
    const p=worldPt(evt);
    if(!gs.booha||gs.booha.launched||gs.shotLock||gs.goalReached)return;
    if(dist(p.x,p.y,gs.booha.x,gs.booha.y)>gs.booha.radius+34)return;
    gs.dragging=true;gs.stretchAt=0;Sound.play('grab');
    evt.preventDefault();evt.stopPropagation();
  }
  function onMove(evt){
    if(!gs.dragging||!gs.booha||gs.booha.launched)return;
    const p=worldPt(evt);
    const dx=p.x-SLING_X,dy=p.y-SLING_Y,d=Math.min(MAX_PULL,Math.hypot(dx,dy)),a=Math.atan2(dy,dx);
    gs.booha.x=SLING_X+Math.cos(a)*d;
    gs.booha.y=Math.min(SLING_Y+Math.sin(a)*d,FLOOR_Y-gs.booha.radius-4);
    const notch=Math.round(d/MAX_PULL*12);          // the rubber creaks a little higher at each notch
    if(notch!==gs.stretchAt){gs.stretchAt=notch;Sound.play('stretch',{k:d/MAX_PULL});}
    evt.preventDefault();
  }
  function onUp(evt){
    if(!gs.dragging)return;
    gs.dragging=false;
    if(!gs.booha||gs.booha.launched||gs.shotLock)return;
    const dx=SLING_X-gs.booha.x,dy=SLING_Y-gs.booha.y,mag=Math.hypot(dx,dy);
    if(mag<12){gs.booha.x=SLING_X;gs.booha.y=SLING_Y;Sound.play('letgo');return;}
    Sound.play('twang', { k:mag/MAX_PULL });
    gs.chain=0;
    bst.stocks[bst.sel]=Math.max(0,bst.stocks[bst.sel]-1);
    gs.shotsUsed++;
    gs.booha.vx=dx*0.19;gs.booha.vy=dy*0.19;gs.booha.launched=true;gs.booha.damageThisShot=0;
    gs.isLastBooha=bst.left()===0;
    showGoals(); showGhosts(); Cards.hint(false);
    if(gs.isLastBooha){addShake(5);gs.timeScale=0.8;}
    spawnWave(SLING_X,SLING_Y,ROSTER[bst.sel]?.conf?.cols?.[0]||'#7cfff8',26);
    Sound.play('shout', { who:ROSTER[bst.sel].id });
  }

  // ── Draw helpers ─────────────────────────────────────
  function rr(c,x,y,w,h,r,fill,stroke){
    c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();
    if(fill)c.fill();if(stroke)c.stroke();
  }
  function drawImageContain(img, x, y, w, h, pad=0) {
    if (!img || !img.naturalWidth || !img.naturalHeight) return false;
    const boxW = Math.max(1, w - pad * 2), boxH = Math.max(1, h - pad * 2);
    const scale = Math.min(boxW / img.naturalWidth, boxH / img.naturalHeight);
    const dw = img.naturalWidth * scale, dh = img.naturalHeight * scale;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    return true;
  }
  function rrClip(c,x,y,w,h,r){
    c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();c.clip();
  }

  function drawScorchMarks(){
    for(const s of scorchMarks){
      if(offscreen(s.x,s.y,s.r))continue;
      ctx.save();ctx.globalAlpha=s.life*0.46;ctx.fillStyle='#20140d';
      ctx.beginPath();ctx.arc(s.x,s.y,s.r,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=s.life*0.22;ctx.strokeStyle='#c75b22';ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(s.x,s.y,s.r*0.72,0,Math.PI*2);ctx.stroke();ctx.restore();
    }
  }
  function drawSling(){
    const b=gs.booha||makeBooha(0);
    const baseX=SLING_X,baseY=FLOOR_Y+4,topY=SLING_Y-52,lx=SLING_X-26,rx=SLING_X+26;
    ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
    ctx.beginPath();ctx.ellipse(baseX,baseY+7,14,5,0,0,Math.PI*2);ctx.fillStyle='rgba(0,0,0,0.3)';ctx.fill();
    for(const[sx,ex]of[[-6,lx],[6,rx]]){
      ctx.beginPath();ctx.moveTo(baseX+sx,baseY);ctx.quadraticCurveTo(baseX+sx*4.5,baseY-80,ex,topY);
      ctx.lineWidth=18;ctx.strokeStyle='#2a1608';ctx.stroke();
      ctx.lineWidth=13;ctx.strokeStyle='#5c3318';ctx.stroke();
    }
    ctx.beginPath();ctx.moveTo(baseX,baseY);ctx.lineTo(baseX,baseY-45);
    ctx.lineWidth=20;ctx.strokeStyle='#2a1608';ctx.stroke();ctx.lineWidth=15;ctx.strokeStyle='#5c3318';ctx.stroke();
    ctx.globalAlpha=0.18;ctx.strokeStyle='#e8a060';ctx.lineWidth=2;
    for(const[gsx,gex]of[[-3,lx+2],[3,rx-2]]){ctx.beginPath();ctx.moveTo(baseX+gsx,baseY-10);ctx.quadraticCurveTo(baseX+gsx*8,baseY-75,gex,topY+10);ctx.stroke();}
    ctx.globalAlpha=1;
    for(const[kx,ky]of[[lx,topY],[rx,topY]]){
      ctx.beginPath();ctx.arc(kx,ky,9,0,Math.PI*2);ctx.fillStyle='#2a1608';ctx.fill();
      ctx.beginPath();ctx.arc(kx,ky,7,0,Math.PI*2);ctx.fillStyle='#6e3e1e';ctx.fill();
      ctx.beginPath();ctx.arc(kx-2,ky-2,3,0,Math.PI*2);ctx.fillStyle='rgba(220,160,80,0.38)';ctx.fill();
      ctx.beginPath();ctx.arc(kx,ky,7,0,Math.PI*2);ctx.strokeStyle='#1a0e04';ctx.lineWidth=1.5;ctx.stroke();
    }
    if(!b.launched){
      const bx=gs.dragging?b.x:SLING_X,by=gs.dragging?b.y:SLING_Y;
      const stretch=Math.hypot(bx-SLING_X,by-SLING_Y)/MAX_PULL,bw=Math.max(2.5,6-stretch*3);
      ctx.globalAlpha=0.6;ctx.strokeStyle='#4a2a18';ctx.lineWidth=bw+2;
      ctx.beginPath();ctx.moveTo(lx,topY);ctx.lineTo(bx,by);ctx.stroke();
      ctx.beginPath();ctx.moveTo(rx,topY);ctx.lineTo(bx,by);ctx.stroke();
      ctx.globalAlpha=1;
      ctx.strokeStyle='#b06e35';ctx.lineWidth=bw;
      ctx.beginPath();ctx.moveTo(lx,topY);ctx.lineTo(bx,by);ctx.stroke();
      ctx.beginPath();ctx.moveTo(rx,topY);ctx.lineTo(bx,by);ctx.stroke();
      if(!gs.dragging){ctx.fillStyle='#5c3018';ctx.strokeStyle='#3a1e08';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(bx,by,12,9,0,0,Math.PI*2);ctx.fill();ctx.stroke();}
    }
    ctx.restore();
  }
  function drawBooha(){
    const b=gs.booha; if(!b)return;
    if(b.power==='nightmare'&&gs.nightmareFlicker)return;
    if(b.power==='monster'&&gs.bounces>0){ctx.save();ctx.globalAlpha=0.28;ctx.strokeStyle='#44ff44';ctx.lineWidth=5;ctx.beginPath();ctx.arc(b.x,b.y,b.radius+5,0,Math.PI*2);ctx.stroke();ctx.restore();}
    if(b.power==='ice'){ctx.save();ctx.globalAlpha=0.35;ctx.beginPath();ctx.arc(b.x,b.y,b.radius+4,0,Math.PI*2);ctx.fillStyle='#aaeeff';ctx.fill();ctx.restore();}
    if(b.power==='rainbow'){ctx.save();ctx.globalAlpha=0.38;ctx.strokeStyle='#d68cff';ctx.lineWidth=5;ctx.beginPath();ctx.arc(b.x,b.y,b.radius+6,0,Math.PI*2);ctx.stroke();ctx.restore();}
    if(b.tellGlow>0){ctx.save();ctx.globalAlpha=b.tellGlow*0.85;ctx.strokeStyle='#ffffff';ctx.lineWidth=4;ctx.beginPath();ctx.arc(b.x,b.y,b.radius*b.tellScaleX*1.1,0,Math.PI*2);ctx.stroke();ctx.restore();}
    if(gs.isLastBooha&&b.launched){const pulse=0.5+0.5*Math.sin(performance.now()*0.006);ctx.save();ctx.globalAlpha=0.3*pulse;ctx.strokeStyle='#ffdd44';ctx.lineWidth=5;ctx.beginPath();ctx.arc(b.x,b.y,b.radius+10,0,Math.PI*2);ctx.stroke();ctx.restore();}
    const img=bst.imgs[b.ri];
    ctx.save();ctx.translate(b.x,b.y);
    if(b.launched)ctx.rotate(Math.atan2(b.vy,b.vx)*0.2);
    ctx.scale(b.tellScaleX||1,b.tellScaleY||1);
    if(b.impactCompress>0){const ic=b.impactCompress;ctx.scale(1+ic*0.3,1-ic*0.2);}
    if(img){drawImageContain(img,-b.radius*1.4,-b.radius*1.4,b.radius*2.8,b.radius*2.8);}
    else{ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,0,b.radius,Math.PI,0,false);ctx.lineTo(b.radius,22);ctx.quadraticCurveTo(0,b.radius+12,-b.radius,22);ctx.closePath();ctx.fill();}
    ctx.restore();
  }
  function drawGhostSparks(){
    for(const p of sparks){
      if(p.type!=='ghost')continue;
      ctx.globalAlpha=clamp(p.life,0,1)*0.35;
      const img=bst.imgs[p.ri];
      if(img)drawImageContain(img,p.x-p.r,p.y-p.r,p.r*2,p.r*2);
      else{ctx.beginPath();ctx.arc(p.x,p.y,p.r*0.5,0,Math.PI*2);ctx.fillStyle='#9900ff';ctx.fill();}
    }
    ctx.globalAlpha=1;
  }
  function drawMinis(){
    for(const m of gs.minis){
      ctx.globalAlpha=clamp(m.life,0,1)*0.85;
      const img=bst.imgs[m.ri];
      if(img)drawImageContain(img,m.x-m.radius*1.4,m.y-m.radius*1.4,m.radius*2.8,m.radius*2.8);
      else{ctx.fillStyle='#ffaacc';ctx.beginPath();ctx.arc(m.x,m.y,m.radius,0,Math.PI*2);ctx.fill();}
    }
    ctx.globalAlpha=1;
  }

  // Static block art is rendered once and reused. The old path rebuilt these
  // gradients, grain dots, and glass highlights on every animation frame.
  const BLOCK_TEXTURE_CACHE = new Map();
  // Deterministic 0..1 hash, used for speckle/grain placement so a block's
  // texture only ever gets *lighter or darker* as its damage tier changes —
  // never re-randomized. Seeding on (w, h, index) rather than on hp/fill
  // means every tier's rebuild lands on the exact same dot layout.
  function detRand(a, b) {
    const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
    return s - Math.floor(s);
  }
  function getBlockTexture(block) {
    const fill = matFill(block);
    const key = [block.gold ? 'gold' : block.material, fill, Math.round(block.w), Math.round(block.h)].join('|');
    if (BLOCK_TEXTURE_CACHE.has(key)) return BLOCK_TEXTURE_CACHE.get(key);

    const w = Math.max(1, Math.ceil(block.w));
    const h = Math.max(1, Math.ceil(block.h));
    const out = document.createElement('canvas');
    out.width = w * 2; out.height = h * 2;             // twice as fine: screens are sharper than the stage
    const c = out.getContext('2d');
    c.scale(2, 2);
    const m = block.gold ? GOLD : MAT[block.material] || MAT.wood;
    const fg = c.createLinearGradient(0, 0, 0, h);
    fg.addColorStop(0, lighten(fill, 0.12));
    fg.addColorStop(0.5, fill);
    fg.addColorStop(1, darken(fill, 0.14));
    c.fillStyle = fg;
    c.strokeStyle = darken(m.edge, 0.3);
    c.lineWidth = 2;
    rr(c, 0, 0, w, h, 8, true, true);

    if (block.material === 'glass' || block.gold) {
      const sg = c.createLinearGradient(0, 0, w * 0.7, h * 0.7);
      sg.addColorStop(0, 'rgba(255,255,255,0.9)');
      sg.addColorStop(0.5, 'rgba(255,255,255,0)');
      c.save(); c.globalAlpha = 0.22; c.fillStyle = sg;
      rrClip(c, 0, 0, w, h, 8); c.fillRect(0, 0, w, h); c.restore();
    } else if (block.material === 'stone') {
      c.save(); c.globalAlpha = 0.08; rrClip(c, 0, 0, w, h, 8);
      const n = ~~(w * h / 200);
      for (let d = 0; d < n; d++) {
        const dx = 6 + detRand(w, d * 1.7 + 1) * Math.max(1, w - 12);
        const dy = 6 + detRand(h, d * 2.3 + 7) * Math.max(1, h - 12);
        const dr = 1 + detRand(d, w + h) * 1.5;
        c.beginPath();
        c.arc(dx, dy, dr, 0, Math.PI * 2);
        c.fillStyle = detRand(d * 3.1, h - w) < 0.5 ? 'rgba(255,255,255,0.8)' : 'rgba(0,0,0,0.6)';
        c.fill();
      }
      c.restore();
    } else if (block.material === 'soft') {
      c.save(); c.globalAlpha = 0.13; rrClip(c, 0, 0, w, h, 8);
      for (let d = 0; d < 6; d++) {
        const dx = 6 + detRand(w, d * 2.9 + 3) * Math.max(1, w - 12);
        const dy = 6 + detRand(h, d * 4.1 + 5) * Math.max(1, h - 12);
        const dr = 1.5 + detRand(d, w * h) * 1.5;
        c.beginPath();
        c.arc(dx, dy, dr, 0, Math.PI * 2);
        c.fillStyle = 'rgba(255,255,255,0.9)'; c.fill();
      }
      c.restore();
    } else if (m.grain) {
      c.save(); c.globalAlpha = 0.09; c.strokeStyle = 'rgba(255,210,160,0.5)'; c.lineWidth = 1;
      rrClip(c, 0, 0, w, h, 8);
      for (let y = 0, gi = 0; y < h; y += 8, gi++) {
        const j1 = (detRand(w, gi * 5.3 + 2) - 0.5) * 2;
        const j2 = (detRand(h, gi * 6.1 + 9) - 0.5) * 2;
        c.beginPath(); c.moveTo(0, y + j1); c.lineTo(w, y + j2); c.stroke();
      }
      c.restore();
    }

    // Cheap baked edge lighting makes the blocks read as objects with mass,
    // rather than flat interface cards. It costs nothing during animation.
    c.save();
    rrClip(c, 0, 0, w, h, 8);
    c.lineCap='round';c.lineWidth=2;
    c.strokeStyle='rgba(255,255,255,0.22)';
    c.beginPath();c.moveTo(7,1);c.lineTo(Math.max(7,w-8),1);c.moveTo(1,7);c.lineTo(1,Math.max(7,h-8));c.stroke();
    c.strokeStyle='rgba(0,0,0,0.24)';c.lineWidth=2;
    c.beginPath();c.moveTo(7,h-1);c.lineTo(Math.max(7,w-8),h-1);c.moveTo(w-1,7);c.lineTo(w-1,Math.max(7,h-8));c.stroke();
    c.restore();

    BLOCK_TEXTURE_CACHE.set(key, out);
    return out;
  }

  // A block one of this level's ghosts can't hurt wears that ghost's face, crossed out.
  const PROOF = { heavy:'heavyproof', rock:'rockproof', ice:'iceproof', fire:'fireproof', rainbow:'rainbowproof', ultimate:'ultimateproof' };
  function drawProof(block, bx, by, bw) {
    let n = 0;
    ROSTER.forEach((r, i) => {
      if (!PROOF[r.power] || !currentLevel().boohas[r.id] || !hasTrait(block, PROOF[r.power])) return;
      const x = bx + bw - 8 - n * 34, y = by; n++;
      ctx.save();
      ctx.beginPath(); ctx.arc(x, y, 18, 0, Math.PI * 2);
      ctx.fillStyle = '#f7ead0'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#e0263f'; ctx.stroke();
      if (bst.thumbs[i]) drawImageContain(bst.thumbs[i], x - 15, y - 15, 30, 30);
      ctx.beginPath(); ctx.moveTo(x - 13, y + 13); ctx.lineTo(x + 13, y - 13); ctx.stroke();
      ctx.restore();
    });
  }

  // v4: drawBlocks — adds trait glow border on immune/resistant blocks
  function drawBlocks(){
    const glowTime=performance.now();
    for(let i=0;i<gs.blocks.length;i++){
      const block=gs.blocks[i];
      if(offscreen(block.x,block.y,Math.max(block.w,block.h)))continue;
      const sx=block.shake ? (rnd()-0.5)*8*block.shake : 0;
      const sy=block.shake ? (rnd()-0.5)*6*block.shake : 0;
      const compY=block.compressY||0;
      const bx=block.x-block.w/2,by=block.y-block.h/2+compY,bw=block.w,bh=block.h-compY;

      ctx.save();
      ctx.globalAlpha = block.broken ? 0.28 : (block.falling ? 0.88 : 1);
      ctx.translate(sx, sy);

      if (block.falling) {
        const tilt = clamp(block.vy * 0.012, -0.26, 0.26);
        ctx.translate(block.x, block.y);
        ctx.rotate(tilt);
        ctx.translate(-block.x, -block.y);
      }

      if(block.frozen){
        ctx.fillStyle='#c0f0ff';ctx.strokeStyle='#88ddff';ctx.lineWidth=2;rr(ctx,bx,by,bw,bh,8,true,true);
        ctx.globalAlpha*=0.5;ctx.fillStyle='rgba(170,240,255,0.4)';rr(ctx,bx,by,bw,bh,8,true,false);ctx.restore();continue;
      }
      if(!block.broken&&!block.falling){
        ctx.save();ctx.globalAlpha=0.22;ctx.fillStyle='#071014';
        ctx.beginPath();ctx.ellipse(block.x,by+bh+3,Math.max(8,bw*0.34),3,0,0,Math.PI*2);ctx.fill();ctx.restore();
      }
      if(block.burning&&!block.broken){ctx.save();ctx.globalAlpha=(block.burnTimer/120)*0.4;ctx.fillStyle='#ff6600';rr(ctx,bx-2,by-2,bw+4,bh+4,10,true,false);ctx.restore();}
      ctx.drawImage(getBlockTexture(block), bx, by, bw, bh);
      if(!block.broken&&block.maxHp>1){
        const hr=clamp(block.hp/block.maxHp,0,1);
        ctx.fillStyle='rgba(0,0,0,0.35)';rr(ctx,bx+8,by+bh-12,bw-16,7,3,true,false);
        ctx.fillStyle=hr>0.66?'#44ee77':hr>0.33?'#ffcc33':'#ff4444';rr(ctx,bx+8,by+bh-12,(bw-16)*hr,7,3,true,false);
      }
      if(block.hitFlash>0){
        ctx.save();
        ctx.globalCompositeOperation='lighter';
        ctx.fillStyle=`rgba(255,255,255,${0.22*block.hitFlash})`;
        rr(ctx,bx,by,bw,bh,8,true,false);
        ctx.restore();
      }
      ctx.strokeStyle='rgba(0,0,0,0.25)';ctx.lineWidth=1.5;rr(ctx,bx+1.5,by+1.5,bw-3,bh-3,7,false,true);

      if (!block.broken && block.gold) {
        ctx.save();
        ctx.globalAlpha = REDUCED_MOTION ? 0.8 : 0.6 + 0.35 * Math.sin(glowTime * 0.006);
        ctx.strokeStyle = '#fff3b0'; ctx.lineWidth = 4;
        rr(ctx, bx - 3, by - 3, bw + 6, bh + 6, 11, false, true);
        ctx.restore();
        const size = Math.min(34, Math.max(18, Math.min(bw, bh) * 0.8));
        ctx.font = `${size}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#8a4a00'; ctx.fillText('★', block.x, by + bh / 2 + 1);
      }
      ctx.restore();
      if(!block.broken)drawCracks(block,i);
    }
  }

  function drawProofs(){ for(const b of gs.blocks) if(!b.broken) drawProof(b,b.x-b.w/2,b.y-b.h/2,b.w); }

  const TRAJ_POINTS = Array.from({length:22}, () => ({x:0,y:0}));
  function drawTraj(){
    if(!gs.dragging||!gs.booha)return;
    const b=gs.booha;
    let tx=b.x,ty=b.y,tvx=(SLING_X-b.x)*0.19,tvy=(SLING_Y-b.y)*0.19;
    for(let i=0;i<22;i++){
      tvy+=GRAVITY;tvx*=AIR;tvy*=AIR;tx+=tvx;ty+=tvy;
      TRAJ_POINTS[i].x=tx;TRAJ_POINTS[i].y=ty;
    }
    const accent=ROSTER[bst.sel]?.conf?.cols?.[0] || '#7cfff8';
    ctx.save();
    for(let i=0;i<TRAJ_POINTS.length;i++){
      const point=TRAJ_POINTS[i], fade=(1-i/TRAJ_POINTS.length)*0.72;
      const radius=Math.max(1.8,5.5-i*0.2);
      // A dark keyline keeps the guide visible over bright forest and blocks.
      ctx.globalAlpha=fade*0.85;ctx.fillStyle='rgba(0,0,0,0.72)';
      ctx.beginPath();ctx.arc(point.x,point.y,radius+2.2,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=fade;ctx.fillStyle=accent;
      ctx.beginPath();ctx.arc(point.x,point.y,radius,0,Math.PI*2);ctx.fill();
    }
    const end=TRAJ_POINTS[TRAJ_POINTS.length-1];
    if(end){
      ctx.globalAlpha=0.82;ctx.strokeStyle=accent;ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(end.x,end.y,11,0,Math.PI*2);ctx.stroke();
      ctx.globalAlpha=0.5;ctx.beginPath();ctx.moveTo(end.x-17,end.y);ctx.lineTo(end.x+17,end.y);ctx.moveTo(end.x,end.y-17);ctx.lineTo(end.x,end.y+17);ctx.stroke();
    }
    ctx.restore();
  }
  function drawFXBehind(){
    for(const d of dusts){if(offscreen(d.x,d.y||0,d.r))continue;ctx.globalAlpha=d.life*0.22;ctx.beginPath();ctx.arc(d.x,d.y||0,d.r,0,Math.PI*2);ctx.fillStyle='rgba(200,190,180,0.5)';ctx.fill();}
    for(const w of waves){if(offscreen(w.x,w.y,w.r))continue;ctx.globalAlpha=w.life*0.7;ctx.strokeStyle=w.col;ctx.lineWidth=(w.thick||2.5)*w.life;ctx.beginPath();ctx.arc(w.x,w.y,w.r,0,Math.PI*2);ctx.stroke();}
    ctx.globalAlpha=1;
  }
  function drawFXFront(){
    drawGhostSparks();
    for(const p of impactBursts){
      if(offscreen(p.x,p.y,p.maxR))continue;
      ctx.globalAlpha=clamp(p.life,0,1)*0.9;
      ctx.strokeStyle=p.col;ctx.lineWidth=p.thick*(0.65+0.35*p.life);
      ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.stroke();
      if(p.kind==='break'||p.kind==='break-weak'){
        ctx.globalAlpha*=0.55;ctx.lineWidth=1.5;
        ctx.beginPath();ctx.arc(p.x,p.y,Math.max(2,p.r*0.58),0,Math.PI*2);ctx.stroke();
      }
      if(p.weak){
        ctx.globalAlpha*=0.7;ctx.lineWidth=1.5;
        const tick=Math.max(5,p.r*0.32),gap=Math.max(7,p.r*0.58);
        ctx.beginPath();
        ctx.moveTo(p.x-gap,p.y-tick);ctx.lineTo(p.x-gap,p.y-tick-4);ctx.lineTo(p.x-gap+4,p.y-tick-4);
        ctx.moveTo(p.x+gap,p.y+tick);ctx.lineTo(p.x+gap,p.y+tick+4);ctx.lineTo(p.x+gap-4,p.y+tick+4);
        ctx.stroke();
      }
    }
    for(const p of sparks){
      if(p.type==='ghost')continue;
      if(offscreen(p.x,p.y,p.r))continue;
      ctx.globalAlpha=clamp(p.life,0,1)*(p.alpha||1);ctx.fillStyle=p.col;
      if(p.type==='shard'){
        ctx.save();ctx.translate(p.x,p.y);if(p.rot!==undefined)ctx.rotate(p.rot);
        const s=p.r;ctx.beginPath();ctx.moveTo(0,-s);ctx.lineTo(s*0.7,s*0.6);ctx.lineTo(-s*0.7,s*0.4);ctx.closePath();ctx.fillStyle=p.col;ctx.strokeStyle='rgba(180,240,255,0.6)';ctx.lineWidth=0.8;ctx.fill();ctx.stroke();ctx.restore();
      } else if(p.type==='chip'){
        ctx.fillRect(p.x-p.r*0.6,p.y-p.r*0.4,p.r*1.2,p.r*0.8);
      } else {
        ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();
      }
    }
    ctx.globalAlpha=1;
    drawScorchMarks();
  }
  function drawFlash(){
    if(gs.flash<=0)return;
    ctx.save();ctx.fillStyle=`rgba(255,255,255,${0.11*gs.flash})`;ctx.fillRect(-SCENE_X,-SCENE_Y,VIEW_W,VIEW_H);ctx.restore();
    gs.flash*=0.74;
  }

  // ── Render ───────────────────────────────────────────
  // The canvas is clear glass over the room's picture.
  function render(){
    const sx=shake.v>0.3?(rnd()-0.5)*shake.v*2:0,sy=shake.v>0.3?(rnd()-0.5)*shake.v*1.4:0;
    ctx.setTransform(SHARP,0,0,SHARP,0,0);
    ctx.clearRect(0,0,VIEW_W,VIEW_H);
    if(gs.phase===P.HOME)return;
    ctx.translate(SCENE_X,SCENE_Y);
    ctx.save();
    if(sx||sy)ctx.translate(sx,sy);
    if(gs.nightmareFlicker&&gs.nightmareFlickerTimer%8<4){ctx.fillStyle='rgba(50,0,90,0.3)';ctx.fillRect(-SCENE_X,-SCENE_Y,VIEW_W,VIEW_H);}
    drawFXBehind();
    drawTraj();drawBlocks();drawProofs();drawSling();drawBooha();drawMinis();
    drawFXFront();drawConfetti();drawFlash();
    ctx.restore();
    if(gs.phase===P.PLAY) Pop.draw(ctx,W,H);
  }

  // ── Main loop ────────────────────────────────────────
  let lastT=0;
  let physicsCarry=0;
  let lastStill='';
  function tick(now){
    const frameMs = lastT ? Math.min(now-lastT,50) : FIXED_STEP;
    lastT=now;
    const workStart = performance.now();

    const live=gs.phase===P.PLAY&&!gs.paused;
    if(live) Pop.update(frameMs/1000);
    Sound.check(now/1000);
    tickMusic();
    if(live){
      physicsCarry=Math.min(FIXED_STEP*4,physicsCarry+frameMs);
      let steps=0;
      while(physicsCarry>=FIXED_STEP&&steps<4){
        updateFX();
        if(gs.hitStop>0) gs.hitStop--;
        else { updateBlocks(); updateBooha(); }
        physicsCarry-=FIXED_STEP;steps++;
        if(gs.phase!==P.PLAY){physicsCarry=0;break;}
      }
    } else physicsCarry=0;
    const updateMs = performance.now() - workStart;
    // Behind a card nothing moves, so it is drawn once.
    const still=live?'':`${gs.phase}:${gs.round}:${gs.paused}:${VIEW_W}:${VIEW_H}:${SHARP}`;
    let renderMs = 0;
    if (live || still!==lastStill) {
      const renderStart = performance.now();
      render();
      renderMs = performance.now() - renderStart;
    }
    lastStill=still;
    PERF.frames++;
    PERF.maxFrameMs=Math.max(PERF.maxFrameMs,frameMs);
    adaptPerformance(frameMs, updateMs, renderMs);
    requestAnimationFrame(tick);
  }

  // ── Resize ───────────────────────────────────────────
  // The canvas covers the screen. The stage keeps its size and stands at the
  // bottom in the middle, so a shot flies the same on every device.
  function resize(){
    const vw=Math.max(1,window.innerWidth), vh=Math.max(1,window.innerHeight);
    const scale=Math.min(vw/W,vh/H);
    VIEW_W=vw/scale; VIEW_H=vh/scale;
    SCENE_X=(VIEW_W-W)/2; SCENE_Y=VIEW_H-H;
    const fine=Math.max(1,Math.min(2,window.devicePixelRatio||1,Math.sqrt(2.4e6/(vw*vh))));   // old iPads: full Retina is too much
    canvas.width=Math.round(vw*fine); canvas.height=Math.round(vh*fine);
    SHARP=scale*fine;
    lastStill='';
    Cards.fit(scale);
    if(vh>vw) pause();                 // turned upright: the page asks to turn it back
  }

  // ── Boot ─────────────────────────────────────────────
  function boot(){
    Cards.init({
      levels:LEVELS, rooms:ROOMS, roster:ROSTER, save:Save,
      sound:(kind, o) => { Sound.wake(); Sound.play(kind, o); },
      play:openLevel,
      retry:() => { loadRound(gs.round); startRound(); },
      skip:() => { Save.skip(gs.round); openLevel(gs.round+1); },
      resume:() => { gs.paused=false; },
      home:goHome, pause, select:selectGhost, mute:toggleMute,
      preview:room => Cards.setRoom(ROOMS[room]),
      exit:() => { window.location.href='karasuki.html?room=room_12'; },
    });
    readMutePreference();
    Cards.sound(!Sound.isMuted());
    resize();
    window.addEventListener('resize',resize);
    canvas.addEventListener('mousedown',  onDown);
    window.addEventListener('mousemove',  onMove);
    window.addEventListener('mouseup',    onUp);
    canvas.addEventListener('touchstart', onDown, {passive:false});
    window.addEventListener('touchmove',  onMove, {passive:false});
    window.addEventListener('touchend',   onUp,   {passive:false});
    canvas.addEventListener('touchcancel', onUp,  {passive:false});
    window.addEventListener('blur', () => { if (gs.dragging) onUp({preventDefault(){}}); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
    // The student's save is ready once the core has booted.
    const open=() => { Save.load(); goHome(); };
    if (!window.BoohaAdventure || window.BOOHA_READY) open();
    else document.addEventListener('booha:ready', open, { once:true });
    requestAnimationFrame(tick);
  }

  boot();
})();
