/*
 * Grimmerglen world shell — Pass 8 placement and pickup foundation.
 *
 * This is the room-walker engine: 15 rooms, fade transitions, exit arrows,
 * entry drift, movement/collision, Marietta's card, and the 24-object memory
 * hunt. Cloned from Muenba's engine shape (js/muenba.js) with everything
 * Muenba-specific stripped out (no ghosts, rhythm game, or case/briefing
 * content).
 *
 * The world gate follows the shared nine-game weekly readiness gate. DEV mode
 * still bypasses that gate for room and coordinate calibration.
 *
 * Per-room walkable/exit calibration remains a later follow-up after someone
 * has walked all nine rooms with the DEV overlay.
 *   - Exit coordinates and walkable rectangles are placeholders (see
 *     grimmerglen-data.js) — tune them per room with the DEV overlay below
 *     once someone has actually walked all 15 rooms.
 */
(() => {
  'use strict';

  const DATA = window.GRIMMERGLEN_DATA;
  if (!DATA) {
    console.error('[Grimmerglen] GRIMMERGLEN_DATA is missing.');
    return;
  }

  const WORLD_W = DATA.world?.width || DATA.worldWidth || 1536;
  const WORLD_H = DATA.world?.height || DATA.worldHeight || 1024;
  const BOOHA_R = 26;
  const CENTER_X = WORLD_W / 2;
  const CENTER_Y = WORLD_H / 2;
  const INITIAL_VIEWPORT_WIDTH = Number(window.visualViewport?.width) || Number(window.innerWidth) || 0;
  const BASE_SPEED = ('ontouchstart' in window || navigator.maxTouchPoints > 0) && INITIAL_VIEWPORT_WIDTH < 768 ? 8 : 5.5;
  const TARGET_DT = 1000 / 60;
  const FADE_MS = 600;
  const TRANSITION_COOLDOWN_MS = 1400;
  const ARRIVAL_ARROW_DELAY_MS = 1300;
  const ARRIVAL_ARROW_BACK_DELAY_MS = 3800;
  const ARROW_MOVE_THRESHOLD = 30;
  const CLICK_STOP_DIST = 6;
  const ENTRY_DRIFT_MAX_MS = 3200;
  const EXIT_RADIUS = 42;
  const DIR_ANGLE = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
  const OPPOSITE = { left: 'right', right: 'left', up: 'down', down: 'up' };
  const MARIETTA = DATA.marietta || null;

  // Pass 3: the return trip out. Placed at the same spot the player spawns
  // in from Karasuki (room_01, the fromKarasuki spawn point) so the way
  // back is exactly where they arrived, mirroring Muenba's own
  // KARASUKI_RETURN_PORTAL convention.
  const MARIETTA_RETURN_PORTAL = { roomId: 'room_01', x: 768, y: 820, r: 44, triggerR: 36 };
  const GRIMMERGLEN_PROFILE_PORTAL = { roomId: 'room_01', x: 1111, y: 787 };
  const POPUP_COOLDOWN_MS = 900;
  // ?dev=1 only opens worlds on a teacher browser: the session-only switch
  // (sessionStorage booha_dev_worlds) or a console dev tool used in this tab.
  function devAccessAllowed() {
    try {
      return sessionStorage.getItem('booha_dev_worlds') === '1'
        || sessionStorage.getItem('booha_dev_session') === '1';
    } catch (_) { return false; }
  }
  const params = new URLSearchParams(window.location.search);
  const DEV_MODE = params.get('dev') === '1' && devAccessAllowed();
  if (DEV_MODE) window.__devGrimmerglen = true;
  const requestedRoom = params.get('room');
  const TOUCH_DEVICE = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const REDUCED_MOTION = typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const LOW_POWER_HINT = Boolean(
    (typeof navigator !== 'undefined' && navigator.connection && navigator.connection.saveData)
    || REDUCED_MOTION
  );

  const state = {
    roomId: DATA.rooms[requestedRoom] ? requestedRoom : DATA.startRoom,
    spawnId: params.get('from') === 'karasuki' ? 'fromKarasuki' : 'default',
    x: CENTER_X,
    y: CENTER_Y,
    clickTarget: null,
    moving: false,
    transitioning: false,
    transitionReadyAt: 0,
    arrivalDir: null,
    distMovedSinceSpawn: 0,
    spawnLockUntil: 0,
    inputLocked: false,
    lastTickTime: 0,
    speed: BASE_SPEED,
    returnExiting: false,
    boohaTransformed: false,
    boohaTransforming: false,
    boohaTransformStartedAt: 0,
    boohaTransformPoofUntil: 0,
    entryWelcomePending: false,
    navigationUnlocked: false,
    helpAccepted: false
  };

  let app, stage, roomLayer, atmosphereCanvas, atmosphereCtx, actorCanvas, actorCtx, fadeEl, currentBg;
  let grimmerglenStageScale = 1;
  let grimmerglenViewportRefreshFrame = 0;
  let grimmerglenRotateOverlay = null;
  let rafHandle = null;
  let pageHidden = document.hidden;
  let worldInitialized = false;
  let perfTier = LOW_POWER_HINT ? 'low' : 'high';
  let shadowsEnabled = perfTier !== 'low';
  const worldPerf = window.BoohaPerformance.create({
    name: 'Grimmerglen',
    lowPowerHint: LOW_POWER_HINT,
    onTierChange: tier => {
      perfTier = tier;
      shadowsEnabled = tier !== 'low';
      resizeCanvas();
      reseedSparkles(state.roomId);
    },
  });
  let devPanel, devReadout, devMousePoint = null;
  let entryDrift = null;
  let mariettaPanel = null, mariettaPanelOpen = false, mariettaPanelCooldown = 0;
  let grimmerglenProfilePortal = null;
  let boohaChangeOverlay = null;
  let returnPortalOverlay = null, returnPortalOpen = false, returnPortalCooldownUntil = 0;
  let objectProgressCache = null, objectProgressCacheTier = null;
  let objectSlotsCache = null, objectSlotsCacheTier = null, activeTargetTypeCache = null, activeTargetTypeCacheTier = null;
  let lastTouchEnd = 0;
  const imageCache = new Map();
  const roomGlowCache = new Map();
  const sparkles = [];
  const edgeLeaves = [];

  const boohaImg = new Image();
  boohaImg.decoding = 'async';
  boohaImg.src = 'assets/img/booha_ghost.webp';
  function applyBoohaSkin() {
    boohaImg.src = window.BoohaSkins?.asset('grimmerglen') || 'assets/img/booha_ghost.webp';
  }

  // Booha's Grimmerglen sprite -- swapped in after the player accepts the
  // entry-change prompt (see triggerBoohaTransformIfNeeded()/playBoohaTransform()
  // near the tutorial section below), with a full recorded change cue.
  const boohaGrimmerglenImg = new Image();
  boohaGrimmerglenImg.decoding = 'async';
  boohaGrimmerglenImg.src = (DATA.booha && DATA.booha.sprite) || 'assets/img/grimmerglen/booha_grimmerglen_version_1.webp';
  let boohaShakeUntil = 0;
  let boohaShakeSeed = Math.random() * 1000;
  const boohaTransformParticles = [];
  const BOOHA_CHANGE_FALLBACK_MS = 3000;
  const BOOHA_CHANGE_START_DELAY_MS = 900;
  const BOOHA_TRANSFORM_POOF_MS = 620;

  // The music is made in code (js/grimmerglen-sound.js): each daydream is one
  // phrase of the garden's tune, and everyone plays for a dance.
  const GRIMMERGLEN_MUSIC_VOLUME = 0.7;
  // Audio Pass 4: music volume that also works on iPad (js/booha-sfx.js).
  function setTrackVolume(audio, volume) {
    if (window.BoohaSFX && typeof window.BoohaSFX.setVolume === 'function') window.BoohaSFX.setVolume(audio, volume);
    else audio.volume = volume;
  }
  // Perf pass: this is small (44K) but was still set to 'auto' and
  // constructed at module load, well before the change prompt is ever
  // shown -- 'none' defers the actual fetch to beginBoohaChange()'s own
  // .play() call, i.e. the moment the player accepts the prompt.
  const boohaChangeAudio = new Audio('assets/img/grimmerglen/booha_change.mp3');
  boohaChangeAudio.preload = 'none';
  boohaChangeAudio.loop = false;
  setTrackVolume(boohaChangeAudio, 0.88);
  let boohaChangePromptOpen = false;
  let boohaChangeStartTimer = 0;
  let daydreamOpen = false;   // Marietta's daydream, her welcome or the Daydream maker is on the screen

  // The garden's tune, without the phrases of the daydreams that are still lost.
  function grimmerglenTune() {
    const progress = getGrimmerglenObjectsProgress();
    const lost = Object.entries(window.GrimmerglenStories?.MEMORIES || {}).filter(([type]) => !(progress[type]?.found >= 3));
    return ['tune', ...lost.map(([, memory]) => memory.phrase)].join(' ');
  }

  function startGrimmerglenMusic() {
    if (state.returnExiting || daydreamOpen) return;
    window.GrimmerglenSound?.music(grimmerglenTune(), GRIMMERGLEN_MUSIC_VOLUME);
  }

  function stopGrimmerglenMusic() {
    window.GrimmerglenSound?.music(null);
  }

  const mariettaImg = new Image();
  if (MARIETTA && MARIETTA.poses && MARIETTA.poses[0]) {
    mariettaImg.decoding = 'async';
    mariettaImg.src = MARIETTA.poses[0];
  }
  const mariettaWaitingImg = new Image();
  if (MARIETTA && MARIETTA.poses && MARIETTA.poses[4]) {
    mariettaWaitingImg.decoding = 'async';
    mariettaWaitingImg.src = MARIETTA.poses[4];
  }

  // ── Pastel room glow (cached gradient, built once per room, drawn with
  //    drawImage every frame — same discipline the Maze/Utsuroba/Muenba
  //    audits all independently landed on for cheap per-frame cost) ──────
  function hexToRgb(hex) {
    const clean = String(hex || '#ffffff').replace('#', '');
    const n = parseInt(clean.length === 3
      ? clean.split('').map(c => c + c).join('')
      : clean, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function getRoomGlow(roomId) {
    if (roomGlowCache.has(roomId)) return roomGlowCache.get(roomId);
    const color = DATA.rooms[roomId]?.color?.glow || '#ffffff';
    const rgb = hexToRgb(color);
    const canvas = document.createElement('canvas');
    canvas.width = WORLD_W;
    canvas.height = WORLD_H;
    const ctx = canvas.getContext('2d');
    // Two soft, off-center light pools rather than one centered spotlight —
    // reads as an ambient wash instead of a colored circle sitting behind
    // Booha.
    const spots = [
      { x: WORLD_W * 0.32, y: WORLD_H * 0.38, r: WORLD_W * 0.55 },
      { x: WORLD_W * 0.7,  y: WORLD_H * 0.62, r: WORLD_W * 0.5 }
    ];
    for (const spot of spots) {
      const gradient = ctx.createRadialGradient(spot.x, spot.y, 0, spot.x, spot.y, spot.r);
      gradient.addColorStop(0, `rgba(${rgb.r},${rgb.g},${rgb.b},.34)`);
      gradient.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},0)`);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    }
    roomGlowCache.set(roomId, canvas);
    return canvas;
  }

  function getRoomGlowRgb(roomId) {
    return hexToRgb(DATA.rooms[roomId]?.color?.glow || '#ffffff');
  }

  function reseedSparkles(roomId) {
    sparkles.length = 0;
    edgeLeaves.length = 0;
    const seed = Number(roomId.slice(-2)) || 1;
    const count = perfTier === 'low' ? 5 : 10;
    for (let i = 0; i < count; i++) {
      sparkles.push({
        x: (Math.sin(seed * 13.1 + i * 7.7) * .5 + .5) * WORLD_W,
        y: (Math.sin(seed * 5.3 + i * 11.9) * .5 + .5) * WORLD_H,
        phase: (seed + i) * 1.7,
        speed: 0.4 + (i % 3) * 0.15,
        size: 1.6 + (i % 4) * 0.6
      });
    }
    // Keep the leaves petite, but make the edge vignette feel fuller. Each
    // edge gets an even lane distribution so the extra leaves add coverage
    // instead of clustering in a few corners.
    const EDGE_LEAF_COUNT = 72;
    const leavesPerSide = EDGE_LEAF_COUNT / 4;
    const activeLeafCount = perfTier === 'low' ? 36 : EDGE_LEAF_COUNT;
    const activeLeavesPerSide = activeLeafCount / 4;
    for (let i = 0; i < activeLeafCount; i++) {
      const side = i % 4;
      const lane = (Math.floor(i / 4) + .5) / activeLeavesPerSide;
      const inset = 28 + ((seed * 19 + i * 23) % 105);
      edgeLeaves.push({
        side,
        x: side < 2 ? lane * WORLD_W : (side === 2 ? inset : WORLD_W - inset),
        y: side < 2 ? (side === 0 ? inset : WORLD_H - inset) : lane * WORLD_H,
        phase: seed * .7 + i * 1.83,
        size: 5.5 + (i % 4) * 1.2,
        speed: .34 + (i % 4) * .07,
        baseAlpha: .3 + ((seed * 17 + i * 29) % 8) * .055
      });
    }
  }

  function drawSparkles(now) {
    if (REDUCED_MOTION) return;
    const rgb = getRoomGlowRgb(state.roomId);
    const seconds = now / 1000;
    for (const sparkle of sparkles) {
      const drift = Math.sin(seconds * sparkle.speed + sparkle.phase) * 26;
      const bob = Math.cos(seconds * sparkle.speed * 1.3 + sparkle.phase) * 18;
      const twinkle = .35 + .35 * Math.sin(seconds * 2.4 + sparkle.phase * 2);
      atmosphereCtx.save();
      atmosphereCtx.globalAlpha = Math.max(0, twinkle);
      atmosphereCtx.shadowBlur = 8;
      atmosphereCtx.shadowColor = `rgba(${rgb.r},${rgb.g},${rgb.b},.9)`;
      atmosphereCtx.fillStyle = '#ffffff';
      atmosphereCtx.beginPath();
      atmosphereCtx.arc(sparkle.x + drift, sparkle.y + bob, sparkle.size, 0, Math.PI * 2);
      atmosphereCtx.fill();
      atmosphereCtx.restore();
    }
  }

  function drawEdgeLeaves(now) {
    if (REDUCED_MOTION) return;
    const rgb = getRoomGlowRgb(state.roomId);
    const seconds = now / 1000;
    for (const leaf of edgeLeaves) {
      const sway = Math.sin(seconds * leaf.speed + leaf.phase) * 30;
      const bob = Math.cos(seconds * leaf.speed * 1.35 + leaf.phase) * 22;
      let x = leaf.x;
      let y = leaf.y;
      if (leaf.side < 2) { x += sway; y += bob; }
      else { x += bob; y += sway; }
      const rotation = seconds * (leaf.side % 2 ? -.18 : .18) + leaf.phase;
      const alpha = Math.max(.22, Math.min(.78, leaf.baseAlpha + .07 * Math.sin(seconds * 1.4 + leaf.phase)));
      atmosphereCtx.save();
      atmosphereCtx.translate(x, y);
      atmosphereCtx.rotate(rotation);
      atmosphereCtx.globalAlpha = alpha;
      atmosphereCtx.fillStyle = `rgb(${rgb.r},${rgb.g},${rgb.b})`;
      atmosphereCtx.shadowColor = `rgba(${rgb.r},${rgb.g},${rgb.b},.75)`;
      atmosphereCtx.shadowBlur = 11;
      atmosphereCtx.beginPath();
      atmosphereCtx.moveTo(0, -leaf.size);
      atmosphereCtx.quadraticCurveTo(leaf.size * 1.15, -leaf.size * .15, 0, leaf.size);
      atmosphereCtx.quadraticCurveTo(-leaf.size * 1.15, -leaf.size * .15, 0, -leaf.size);
      atmosphereCtx.fill();
      atmosphereCtx.shadowBlur = 0;
      atmosphereCtx.strokeStyle = 'rgba(255,255,255,.3)';
      atmosphereCtx.lineWidth = .8;
      atmosphereCtx.beginPath();
      atmosphereCtx.moveTo(0, -leaf.size * .72);
      atmosphereCtx.lineTo(0, leaf.size * .68);
      atmosphereCtx.stroke();
      atmosphereCtx.restore();
    }
  }

  function drawPastelVignette() {
    const rgb = getRoomGlowRgb(state.roomId);
    const radius = Math.max(WORLD_W, WORLD_H) * .72;
    const gradient = atmosphereCtx.createRadialGradient(CENTER_X, CENTER_Y, radius * .18, CENTER_X, CENTER_Y, radius);
    gradient.addColorStop(0, 'rgba(255,255,255,0)');
    gradient.addColorStop(.62, `rgba(${rgb.r},${rgb.g},${rgb.b},.025)`);
    gradient.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},.3)`);
    atmosphereCtx.save();
    atmosphereCtx.fillStyle = gradient;
    atmosphereCtx.fillRect(0, 0, WORLD_W, WORLD_H);
    atmosphereCtx.restore();
  }

  function drawAtmosphere(now) {
    atmosphereCtx.clearRect(0, 0, WORLD_W, WORLD_H);
    const seed = Number(state.roomId.slice(-2)) || 1;
    const pulse = REDUCED_MOTION ? .85 : .78 + .22 * Math.sin(now / 2100 + seed);
    atmosphereCtx.save();
    atmosphereCtx.globalAlpha = pulse * .72;
    atmosphereCtx.globalCompositeOperation = 'screen';
    atmosphereCtx.drawImage(getRoomGlow(state.roomId), 0, 0);
    atmosphereCtx.restore();
    drawPastelVignette();
    drawEdgeLeaves(now);
    drawSparkles(now);
  }

  // ── Room / spawn / transition ───────────────────────────────────────────
  function getRoom() { return DATA.rooms[state.roomId]; }

  function getImage(roomId) {
    if (imageCache.has(roomId)) return imageCache.get(roomId);
    const image = new Image();
    image.decoding = 'async';
    image.src = DATA.rooms[roomId].bg;
    imageCache.set(roomId, image);
    return image;
  }

  function getRoomExits(roomId) {
    return (DATA.rooms[roomId]?.exits || []).filter(exit => exit && DATA.rooms[exit.to]);
  }

  // Keep decoded room art bounded to the room the player sees and its direct
  // exits. The service-worker cache still retains fetched responses, so a
  // later return remains network-cheap without retaining every decoded
  // bitmap in this page's JavaScript heap.
  function trimRoomCachesToNeighborhood(roomId) {
    const keep = new Set([roomId, ...getRoomExits(roomId).map(exit => exit.to)]);
    for (const cachedRoomId of imageCache.keys()) {
      if (!keep.has(cachedRoomId)) imageCache.delete(cachedRoomId);
    }
    for (const cachedRoomId of roomGlowCache.keys()) {
      if (!keep.has(cachedRoomId)) roomGlowCache.delete(cachedRoomId);
    }
  }

  function preloadAdjacent(roomId) {
    getImage(roomId);
    for (const exit of getRoomExits(roomId)) getImage(exit.to);
  }

  function getSpawn(room, spawnId) {
    return room.spawns?.[spawnId] || room.spawns?.default || { x: CENTER_X, y: CENTER_Y };
  }

  function showRoom(roomId) {
    preloadAdjacent(roomId);
    trimRoomCachesToNeighborhood(roomId);
    const image = getImage(roomId);
    roomLayer.replaceChildren(image);
    image.className = DATA.roomClass || 'grimmerglen-bg';
    currentBg = image;
  }

  // Avoid revealing a newly selected room while its background is still
  // decoding. Safari can report the image as loaded before its first paint,
  // so prefer decode() when available, but always retain a bounded fallback
  // for older browsers and failed/unsupported decode promises.
  function waitForGrimmerglenImage(image, timeoutMs = 1600) {
    if (!image) return Promise.resolve(false);
    if (image.complete) {
      if (image.naturalWidth === 0) return Promise.resolve(false);
      return typeof image.decode === 'function'
        ? image.decode().then(() => true).catch(() => true)
        : Promise.resolve(true);
    }
    return new Promise(resolve => {
      let settled = false;
      let timer = 0;
      const settle = ready => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        image.removeEventListener('load', onLoad);
        image.removeEventListener('error', onError);
        resolve(ready);
      };
      const onLoad = () => {
        if (typeof image.decode !== 'function') { settle(true); return; }
        image.decode().then(() => settle(true)).catch(() => settle(true));
      };
      const onError = () => settle(false);
      image.addEventListener('load', onLoad, { once: true });
      image.addEventListener('error', onError, { once: true });
      timer = window.setTimeout(() => settle(image.naturalWidth > 0), timeoutMs);
    });
  }

  function updateGrimmerglenProfilePortal() {
    if (!grimmerglenProfilePortal) return;
    // Pass 29A: the profile remains usable throughout ordinary navigation.
    // Booha's dance is the only state that intentionally makes it inert.
    const visible = state.roomId === GRIMMERGLEN_PROFILE_PORTAL.roomId && !daydreamOpen;
    grimmerglenProfilePortal.classList.toggle('is-visible', visible);
    grimmerglenProfilePortal.setAttribute('aria-hidden', visible ? 'false' : 'true');
    grimmerglenProfilePortal.tabIndex = visible ? 0 : -1;
    // The dream bubble of rooms 10 to 15 (js/grimmerglen-maker.js) comes and goes with it.
    const dreams = !daydreamOpen && mayMakeDaydreams(), kept = keptDaydreams()[state.roomId];
    window.GrimmerglenMaker?.bubble(stage, dreams ? state.roomId : null, kept, () => { if (!state.transitioning && !state.inputLocked && !mariettaPanelOpen && !returnPortalOpen) openDaydreamMaker(state.roomId); });
  }

  function buildGrimmerglenProfilePortal() {
    if (grimmerglenProfilePortal) return;
    grimmerglenProfilePortal = document.createElement('a');
    grimmerglenProfilePortal.id = 'grimmerglen-profile-portal';
    grimmerglenProfilePortal.href = 'grimmerglen-profile.html';
    grimmerglenProfilePortal.setAttribute('aria-label', 'Open Grimmerglen profile / グリマーグレンプロフィールをひらく');
    grimmerglenProfilePortal.title = 'Open Grimmerglen profile';
    grimmerglenProfilePortal.innerHTML = '<span aria-hidden="true">G</span>';
    grimmerglenProfilePortal.addEventListener('click', event => {
      // Keep the stage click handler from turning a profile tap into a move.
      event.stopPropagation();
      // Lets grimmerglen-profile.html offer "Back to Grimmerglen".
      try { window.BoohaWorldReturn?.mark('grimmerglen', state.roomId); } catch (_) {}
    });
    grimmerglenProfilePortal.addEventListener('pointerdown', event => {
      event.stopPropagation();
    });
    grimmerglenProfilePortal.addEventListener('touchend', event => {
      // Let the browser synthesize the anchor click, but keep the stage
      // touch handler from turning the profile tap into a move.
      event.stopPropagation();
    }, { passive: false });
    stage.appendChild(grimmerglenProfilePortal);
    updateGrimmerglenProfilePortal();
  }

  function setRoom(roomId, spawnId, arrivalDir) {
    state.roomId = roomId;
    state.spawnId = spawnId || 'default';
    state.arrivalDir = arrivalDir || null;
    const spawn = getSpawn(getRoom(), state.spawnId);
    state.x = spawn.x;
    state.y = spawn.y;
    state.clickTarget = null;
    state.moving = false;
    state.entryWelcomePending = false;
    state.inputLocked = false;
    state.distMovedSinceSpawn = 0;
    state.transitionReadyAt = performance.now() + TRANSITION_COOLDOWN_MS;
    state.spawnLockUntil = performance.now() + 700;
    showRoom(roomId);
    updateGrimmerglenProfilePortal();
    markGrimmerglenRoomVisited(roomId);
    reseedSparkles(roomId);
    updateDevReadout();
    entryDrift = null;
    if (state.spawnId === 'fromKarasuki' || state.arrivalDir) beginEntryDrift();
  }

  function beginEntryDrift() {
    entryDrift = {
      targetX: CENTER_X,
      targetY: CENTER_Y,
      maxUntil: performance.now() + ENTRY_DRIFT_MAX_MS
    };
    state.inputLocked = true;
    state.clickTarget = null;
    state.moving = false;
  }

  function tickEntryDrift(now) {
    if (!entryDrift) return false;
    const dx = entryDrift.targetX - state.x;
    const dy = entryDrift.targetY - state.y;
    const distance = Math.hypot(dx, dy);
    if (distance <= 24) {
      state.x = entryDrift.targetX;
      state.y = entryDrift.targetY;
      entryDrift = null;
      // Do not leave a clickable frame between arriving at the center and
      // starting the transformation sequence.
      state.inputLocked = state.spawnId === 'fromKarasuki';
      return false;
    }
    if (now >= entryDrift.maxUntil) entryDrift.maxUntil = now + ENTRY_DRIFT_MAX_MS;
    const step = Math.min(distance, state.speed * 1.1);
    state.x += (dx / distance) * step;
    state.y += (dy / distance) * step;
    state.moving = true;
    return true;
  }

  function pointInRect(px, py, rect) {
    return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
  }

  function clampToWorld(x, y, radius = BOOHA_R) {
    return {
      x: Math.max(radius, Math.min(WORLD_W - radius, x)),
      y: Math.max(radius, Math.min(WORLD_H - radius, y))
    };
  }

  function canMoveTo(x, y) {
    const point = clampToWorld(x, y, BOOHA_R);
    return (getRoom().walkable || []).some(rect => pointInRect(point.x, point.y, rect));
  }

  function tryMove(x, y) {
    const point = clampToWorld(x, y, BOOHA_R);
    if (canMoveTo(point.x, point.y)) { state.x = point.x; state.y = point.y; return true; }
    const horizontal = clampToWorld(x, state.y, BOOHA_R);
    if (canMoveTo(horizontal.x, horizontal.y)) { state.x = horizontal.x; state.y = horizontal.y; return true; }
    const vertical = clampToWorld(state.x, y, BOOHA_R);
    if (canMoveTo(vertical.x, vertical.y)) { state.x = vertical.x; state.y = vertical.y; return true; }
    return false;
  }

  function handleMovement() {
    if (!state.clickTarget) { state.moving = false; return; }
    const dx = state.clickTarget.x - state.x;
    const dy = state.clickTarget.y - state.y;
    const distance = Math.hypot(dx, dy);
    if (distance <= CLICK_STOP_DIST) { state.clickTarget = null; state.moving = false; return; }
    const moved = tryMove(state.x + (dx / distance) * state.speed, state.y + (dy / distance) * state.speed);
    state.moving = moved;
    if (!moved) state.clickTarget = null;
    else state.distMovedSinceSpawn += state.speed;
  }

  function getAvailableExit(now) {
    if (!state.navigationUnlocked) return null;
    if (state.inputLocked || state.transitioning || state.returnExiting) return null;
    if (now < state.transitionReadyAt || now < state.spawnLockUntil) return null;
    if (state.distMovedSinceSpawn < ARROW_MOVE_THRESHOLD) return null;
    const backDir = state.arrivalDir ? OPPOSITE[state.arrivalDir] : null;
    for (const exit of getRoomExits(state.roomId)) {
      if (Math.hypot(state.x - exit.x, state.y - exit.y) > EXIT_RADIUS) continue;
      if (exit.dir === backDir && now < state.spawnLockUntil + ARRIVAL_ARROW_BACK_DELAY_MS) continue;
      return exit;
    }
    return null;
  }

  function transitionTo(exit) {
    if (!exit || state.transitioning || state.returnExiting) return;
    state.transitioning = true;
    state.inputLocked = true;
    state.clickTarget = null;
    state.moving = false;
    fadeEl.style.transition = `opacity ${FADE_MS / 2}ms ease-in`;
    fadeEl.style.opacity = '1';
    window.setTimeout(() => {
      setRoom(exit.to, exit.spawn, exit.dir);
      waitForGrimmerglenImage(currentBg).then(() => {
        fadeEl.style.transition = `opacity ${FADE_MS / 2}ms ease-out`;
        fadeEl.style.opacity = '0';
        window.setTimeout(() => { state.transitioning = false; }, FADE_MS / 2 + 30);
      });
    }, FADE_MS / 2 + 20);
  }

  // ── Drawing ──────────────────────────────────────────────────────────────
  function drawExitArrows(now) {
    if (!state.navigationUnlocked) return;
    if (state.returnExiting) return;
    const exits = getRoomExits(state.roomId);
    // Help is the visibility gate. Once navigation is unlocked, show every
    // real room connection as soon as the room is ready, including when the
    // player has not moved yet in a newly entered room.
    const reveal = 1;
    const backDir = state.arrivalDir ? OPPOSITE[state.arrivalDir] : null;
    const seconds = now / 1000;
    const glow = getRoomGlowRgb(state.roomId);
    const glowStr = `${glow.r},${glow.g},${glow.b}`;
    exits.forEach((exit, index) => {
      const hiddenUntil = exit.dir === backDir
        ? state.spawnLockUntil + ARRIVAL_ARROW_BACK_DELAY_MS
        : state.spawnLockUntil + ARRIVAL_ARROW_DELAY_MS;
      if (now < hiddenUntil) return;
      const fade = Math.min(1, (now - hiddenUntil) / 450) * reveal;
      const distanceToExit = Math.hypot(state.x - exit.x, state.y - exit.y);
      const proximity = Math.max(0, Math.min(1, 1 - distanceToExit / (EXIT_RADIUS * 5)));
      const angle = DIR_ANGLE[exit.dir] || 0;
      const bob = REDUCED_MOTION ? 0 : Math.sin(seconds * 2.4 + index) * 5;
      const x = exit.x + Math.cos(angle) * bob;
      const y = exit.y + Math.sin(angle) * bob;
      const twinkle = REDUCED_MOTION ? .9 : .78 + .2 * Math.sin(seconds * 3.1 + index * 1.6);
      const arrowAlpha = fade * Math.min(1, .66 + twinkle * .18 + proximity * .16);

      actorCtx.save();
      actorCtx.translate(x, y);
      actorCtx.rotate(angle);
      actorCtx.scale(responsiveVisualScale(26, 20), responsiveVisualScale(26, 20));
      // A broad low-opacity halo makes the direction discoverable without
      // enlarging the hitbox or changing the room's calibrated exit point.
      actorCtx.globalAlpha = arrowAlpha;
      actorCtx.strokeStyle = `rgba(${glowStr},.34)`;
      actorCtx.shadowColor = `rgba(${glowStr},.95)`;
      actorCtx.shadowBlur = 30 + twinkle * 12;
      actorCtx.lineWidth = 11;
      actorCtx.lineCap = 'round';
      actorCtx.lineJoin = 'round';
      actorCtx.beginPath();
      actorCtx.moveTo(-12, -8);
      actorCtx.lineTo(1, 0);
      actorCtx.lineTo(-12, 8);
      actorCtx.stroke();
      // Keep a crisp white-edged arrow inside the halo so the glow never
      // replaces the directional shape itself.
      actorCtx.shadowBlur = 15 + twinkle * 5;
      actorCtx.globalAlpha = fade * (.82 + twinkle * .18);
      actorCtx.strokeStyle = `rgba(${glowStr},.98)`;
      actorCtx.lineWidth = 4.8;
      actorCtx.beginPath();
      actorCtx.moveTo(-12, -8);
      actorCtx.lineTo(1, 0);
      actorCtx.lineTo(-12, 8);
      actorCtx.stroke();
      actorCtx.shadowBlur = 8;
      actorCtx.fillStyle = '#ffffff';
      actorCtx.beginPath();
      actorCtx.arc(1, 0, 2.4 + twinkle, 0, Math.PI * 2);
      actorCtx.fill();
      actorCtx.restore();
    });
  }

  function drawMarietta(now) {
    if (!MARIETTA || state.roomId !== MARIETTA.roomId) return;
    const waitingForMemory = isMariettaWaitingForMemory();
    const sprite = waitingForMemory && mariettaWaitingImg.complete && mariettaWaitingImg.naturalWidth > 0
      ? mariettaWaitingImg : mariettaImg;
    if (!sprite.complete || sprite.naturalWidth === 0) return;
    const seconds = now / 1000;
    const pulse = REDUCED_MOTION ? .82 : .72 + Math.sin(seconds * 2.2) * .1;
    const size = responsiveWorldSize(MARIETTA.drawR * 2, 32);
    const haloRadius = size * (waitingForMemory ? 1.78 : 1.45);
    actorCtx.save();
    const halo = actorCtx.createRadialGradient(MARIETTA.x, MARIETTA.y, 5, MARIETTA.x, MARIETTA.y, haloRadius);
    halo.addColorStop(0, `rgba(255,245,252,${.72 * pulse})`);
    halo.addColorStop(.45, `rgba(255,159,194,${(waitingForMemory ? .48 : .28) * pulse})`);
    halo.addColorStop(1, 'rgba(184,164,255,0)');
    actorCtx.fillStyle = halo;
    actorCtx.beginPath();
    actorCtx.arc(MARIETTA.x, MARIETTA.y, haloRadius, 0, Math.PI * 2);
    actorCtx.fill();
    if (waitingForMemory) {
      actorCtx.globalAlpha = .28 + pulse * .1;
      actorCtx.strokeStyle = '#ff9fc2';
      actorCtx.shadowColor = 'rgba(255,159,194,.9)';
      actorCtx.shadowBlur = 22;
      actorCtx.lineWidth = 3;
      actorCtx.beginPath();
      actorCtx.arc(MARIETTA.x, MARIETTA.y, size * 1.2 + Math.sin(seconds * 2) * 3, 0, Math.PI * 2);
      actorCtx.stroke();
    }
    actorCtx.globalAlpha = .98;
    actorCtx.shadowColor = waitingForMemory ? 'rgba(255,159,194,.72)' : 'transparent';
    actorCtx.shadowBlur = waitingForMemory ? 12 : 0;
    const wide = size * sprite.naturalWidth / sprite.naturalHeight;
    actorCtx.drawImage(sprite, MARIETTA.x - wide / 2, MARIETTA.y - size / 2, wide, size);
    actorCtx.restore();
  }

  function drawBooha(now) {
    const seconds = now / 1000;
    const bob = Math.sin(seconds * 4.18) * 8;
    const wobble = Math.sin(seconds * 8.36) * 2.2;
    // Keep the normal yellow Booha visibly shaking for the full recorded
    // reveal. The sprite swaps only at the end, so the player sees the
    // transformation instead of arriving to an already-changed character.
    const shakeActive = !REDUCED_MOTION && (state.boohaTransforming || now < boohaShakeUntil);
    const shakeT = state.boohaTransforming ? 1 : (shakeActive ? (boohaShakeUntil - now) / 520 : 0);
    const shakeX = shakeActive ? Math.sin(now * 0.12 + boohaShakeSeed) * 7 * shakeT : 0;
    const shakeY = shakeActive ? Math.cos(now * 0.17 + boohaShakeSeed) * 5 * shakeT : 0;
    const shakeWobble = shakeActive ? Math.sin(now * 0.2 + boohaShakeSeed) * 10 * shakeT : 0;
    actorCtx.save();
    actorCtx.translate(state.x + shakeX, state.y + bob + shakeY);
    actorCtx.rotate((wobble + shakeWobble) * Math.PI / 180);
    actorCtx.globalAlpha = .96;
    const sprite = state.boohaTransformed ? boohaGrimmerglenImg : boohaImg;
    if (sprite.complete && sprite.naturalWidth > 0) {
      const boxSize = responsiveWorldSize(BOOHA_R * 2, 32);
      actorCtx.drawImage(sprite, -boxSize / 2, -boxSize / 2, boxSize, boxSize);
    } else {
      actorCtx.fillStyle = '#ffe56d';
      actorCtx.beginPath();
      actorCtx.arc(0, 0, responsiveWorldSize(BOOHA_R * 2, 32) * .36, 0, Math.PI * 2);
      actorCtx.fill();
    }
    actorCtx.restore();
  }

  // Sparkle-burst particles for the transform reveal -- canvas-native
  // (drawn on actorCtx, same as drawBooha itself) rather than the DOM/CSS
  // particle technique grimmerglen-typing.js uses for its correct-answer
  // celebration, since Booha lives on a <canvas>, not in the DOM.
  const BOOHA_TRANSFORM_COLORS = ['#ff9fc2', '#ffe066', '#8fd0ff', '#b8a4ff', '#8fe6c4'];
  function spawnBoohaTransformSparkles() {
    if (REDUCED_MOTION) return;
    boohaTransformParticles.length = 0;
    const count = 16;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.3;
      const dist = 46 + Math.random() * 40;
      boohaTransformParticles.push({
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist,
        size: 3 + Math.random() * 3,
        color: BOOHA_TRANSFORM_COLORS[i % BOOHA_TRANSFORM_COLORS.length],
        bornAt: performance.now(),
        lifeMs: 620 + Math.random() * 180
      });
    }
  }

  function drawBoohaTransformFX(now) {
    if (state.boohaTransforming && !REDUCED_MOTION && Math.random() < .42) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 32 + Math.random() * 58;
      boohaTransformParticles.push({
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist,
        size: 2 + Math.random() * 4,
        color: BOOHA_TRANSFORM_COLORS[Math.floor(Math.random() * BOOHA_TRANSFORM_COLORS.length)],
        bornAt: now,
        lifeMs: 520 + Math.random() * 380
      });
    }
    if (state.boohaTransformPoofUntil > now) {
      const poofT = Math.max(0, (state.boohaTransformPoofUntil - now) / BOOHA_TRANSFORM_POOF_MS);
      actorCtx.save();
      actorCtx.globalAlpha = poofT * .72;
      actorCtx.strokeStyle = '#fff4fb';
      actorCtx.shadowColor = '#b8a4ff';
      actorCtx.shadowBlur = 26;
      actorCtx.lineWidth = 4 + poofT * 5;
      actorCtx.beginPath();
      actorCtx.arc(state.x, state.y, 28 + (1 - poofT) * 70, 0, Math.PI * 2);
      actorCtx.stroke();
      actorCtx.restore();
    }
    if (!boohaTransformParticles.length) return;
    for (let i = boohaTransformParticles.length - 1; i >= 0; i--) {
      const p = boohaTransformParticles[i];
      const age = now - p.bornAt;
      if (age >= p.lifeMs) { boohaTransformParticles.splice(i, 1); continue; }
      const t = age / p.lifeMs;
      const ease = 1 - Math.pow(1 - t, 2);
      const x = state.x + p.dx * ease;
      const y = state.y + p.dy * ease;
      actorCtx.save();
      actorCtx.globalAlpha = (1 - t) * .95;
      actorCtx.shadowBlur = 10;
      actorCtx.shadowColor = p.color;
      actorCtx.fillStyle = p.color;
      actorCtx.beginPath();
      actorCtx.arc(x, y, (1 - t * .55) * p.size, 0, Math.PI * 2);
      actorCtx.fill();
      actorCtx.restore();
    }
  }

  function getBoohaChangeDurationMs() {
    const duration = Number(boohaChangeAudio.duration);
    return Number.isFinite(duration) && duration > 0
      ? Math.round(duration * 1000)
      : BOOHA_CHANGE_FALLBACK_MS;
  }

  function playBoohaChangeAudio() {
    boohaChangeAudio.pause();
    try { boohaChangeAudio.currentTime = 0; } catch (_) {}
    const playback = boohaChangeAudio.play();
    if (playback && typeof playback.catch === 'function') playback.catch(() => {});
  }

  function playBoohaTransform() {
    if (state.boohaTransformed || state.boohaTransforming) return;
    state.boohaTransforming = true;
    state.boohaTransformStartedAt = performance.now();
    state.boohaTransformPoofUntil = 0;
    state.inputLocked = true;
    state.clickTarget = null;
    state.moving = false;
    const durationMs = getBoohaChangeDurationMs();
    boohaShakeUntil = state.boohaTransformStartedAt + durationMs;
    boohaShakeSeed = Math.random() * 1000;
    spawnBoohaTransformSparkles();
    window.setTimeout(() => {
      if (!state.boohaTransforming) return;
      state.boohaTransforming = false;
      state.boohaTransformed = true;
      state.inputLocked = false;
      // A quest accepted earlier this week must stay open across the
      // transformation/re-entry path. A fresh weekly quest still begins
      // behind Marietta's help choice.
      state.entryWelcomePending = state.spawnId === 'fromKarasuki' && !state.helpAccepted;
      state.boohaTransformPoofUntil = performance.now() + BOOHA_TRANSFORM_POOF_MS;
      boohaShakeUntil = 0;
      spawnBoohaTransformSparkles();
    }, durationMs);
  }

  // Fires once, right as the player actually arrives via the Karasuki
  // portal (after entry drift finishes), then waits for the player's cute
  // readiness confirmation. A direct/DEV
  // entry (no fromKarasuki spawn) skips the reveal and starts already
  // transformed -- Booha is just always the Grimmerglen sprite once
  // you're actually inside, whether or not you saw the moment it happened.
  function triggerBoohaTransformIfNeeded() {
    if (state.spawnId !== 'fromKarasuki') { state.boohaTransformed = true; return; }
    const waitForArrival = () => {
      if (!entryDrift) openBoohaChangePrompt();
      else window.requestAnimationFrame(waitForArrival);
    };
    window.requestAnimationFrame(waitForArrival);
  }

  function drawFrame(now) {
    atmosphereCtx.clearRect(0, 0, WORLD_W, WORLD_H);
    actorCtx.clearRect(0, 0, WORLD_W, WORLD_H);
    drawAtmosphere(now);
    drawExitArrows(now);
    drawReturnPortal(now);
    drawMarietta(now);
    drawBooha(now);
    drawBoohaTransformFX(now);
  }

  function updatePerfTier(now, countForTier = true) {
    worldPerf.sample(now, { countForTier });
    perfTier = worldPerf.getTier();
  }

  function staticFrameOverlayOpen() {
    return mariettaPanelOpen || returnPortalOpen || boohaChangePromptOpen || daydreamOpen;
  }

  function scheduleGrimmerglenFrame() {
    // Pass 6: modal surfaces own the screen, so the world does not need a
    // battery-costly animation frame until the surface closes again.
    if (worldInitialized && !pageHidden && !staticFrameOverlayOpen() && !rafHandle) {
      rafHandle = window.requestAnimationFrame(tick);
    }
  }


  /* ═══════════════════════════════════════════
     MARIETTA'S ENTRY POPUP + THE RETURN TRIP
  ═══════════════════════════════════════════ */
  // Foundation pass 3: the "Talk to Marietta / Leave Grimmerglen" choice
  // card the player sees on arrival, built on the shared utsu-card.js
  // parchment-card shell (the same .utsu-card/.dp-* system Utsuroba's
  // drifter panel and Karasuki's orb panel already use) rather than a
  // sixth hand-copied popup. The card owns the welcome, memory hint, and
  // help handoff, while the return portal remains a separate confirmation.
  function furiJP(text, readings) {
    const renderer = window.UtsuFurigana && window.UtsuFurigana.sentence;
    return renderer ? renderer(text, readings || {}) : text;
  }

  function mariettaButtonLabel(en, jp, readings = MARIETTA_UI_READINGS) {
    return `<span class="mg-btn-en">${escapeHTML(en)}</span><small class="mg-btn-jp">${furiJP(jp, readings)}</small>`;
  }

  // Short UI readings use the same term-level convention as authored prose.
  // Keeping each reading on its word prevents the ruby annotation from
  // looking like a second copy of the whole Japanese sentence.
  const MARIETTA_UI_READINGS = {
    '来てくれて': 'きてくれて',
    '嬉しい': 'うれしい',
    '手伝う': 'てつだう',
    '出る': 'でる',
    '閉じる': 'とじる',
    '戻る': 'もどる',
    '道': 'みち',
    '今週': 'こんしゅう',
    'もう一度': 'もういちど',
    '聞く': 'きく',
    '探し続ける': 'さがしつづける',
    '見る': 'みる',
    '踊ろう': 'おどろう',
    '話': 'はなし',
    '行こう': 'いこう',
  };

  function buildMariettaPanel() {
    if (mariettaPanel) return;
    mariettaPanel = document.createElement('div');
    mariettaPanel.id = 'grimmerglen-marietta-panel';
    mariettaPanel.className = 'utsu-card is-floating';
    // A fixed pastel-pink/gold motif rather than the per-drifter lookup
    // UtsuCard.motifForDrifter() does -- Grimmerglen has one host, not six.
    mariettaPanel.style.setProperty('--card-ring', '#ff9fc2');
    mariettaPanel.style.setProperty('--card-glow', 'rgba(255,159,194,.5)');
    document.body.appendChild(mariettaPanel);
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && mariettaPanelOpen) closeMariettaPanel();
    });
    // One delegated listener covers every .dp-btn this panel will ever
    // render (its innerHTML is rebuilt per screen), matching the drifter
    // panel's own delegated-click pattern in utsuroba.js.
    mariettaPanel.addEventListener('click', event => {
      if (window.UtsuSfx && event.target.closest('.dp-btn')) window.UtsuSfx.buttonPress();
    });
    ['copy', 'cut', 'paste'].forEach(type => {
      mariettaPanel.addEventListener(type, event => event.preventDefault());
    });
  }

  function renderMariettaQuestBriefing() {
    if (!mariettaPanel || !MARIETTA) return;
    const targetType = getActiveGrimmerglenTargetType();
    mariettaPanel.innerHTML = `
      <span class="dp-handle"></span>
      <div class="dp-inner">
        <div class="dp-portrait-wrap"><span class="dp-portrait-halo"></span>
          <div class="dp-portrait"><img src="${MARIETTA.poses[0]}" alt="Marietta"></div>
        </div>
        <div class="dp-body">
          <p class="dp-name-en mg-guide-title">GRIMMERGLEN GUIDE</p>
          <p class="dp-name-kanji mg-character-name">Marietta <span>・マリエッタ</span></p>
          <div class="dp-divider"></div>
          <p class="dp-line-en mg-welcome-en">Marietta is so happy you're here!</p>
          <p class="dp-line-jp mg-welcome-jp">${furiJP('マリエッタは、あなたが来てくれてとても嬉しいです！', MARIETTA_UI_READINGS)}</p>
          <p class="dp-line-en mg-memory-lead">${targetType ? 'I am trying to remember something...' : 'The memories are all safe now.'}</p>
          <div class="dp-btns">
            <button class="dp-btn yes" id="mg-help-btn">${targetType ? mariettaButtonLabel("I'll help Marietta!", 'マリエッタを手伝う') : mariettaButtonLabel("Let's dance!", '踊ろう！')}</button>
            ${mayMakeDaydreams() ? `<button class="dp-btn yes" id="mg-make-btn">${mariettaButtonLabel('Make a daydream', 'おひるのゆめを つくる')}</button>` : ''}
            <button class="dp-btn no" id="mg-leave-btn">${mariettaButtonLabel('Leave Grimmerglen', 'グリマーグレンを出る')}</button>
          </div>
        </div>
      </div>`;
    const helpBtn = mariettaPanel.querySelector('#mg-help-btn');
    const leaveBtn = mariettaPanel.querySelector('#mg-leave-btn');
    if (helpBtn) helpBtn.addEventListener('click', acceptMariettaHelp);
    mariettaPanel.querySelector('#mg-make-btn')?.addEventListener('click', () => { closeMariettaPanel(); openDaydreamMaker(); });
    if (leaveBtn) leaveBtn.addEventListener('click', () => { closeMariettaPanel(); returnToKarasuki(); });
  }

  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Marietta's own typewriter blip -- foundation pass 4. Distinct timbre
  // from Utsuroba's playTypeTick() (a flat square-wave buzz): a sine tone
  // with a quick upward pitch glide, higher and rounder, matching
  // Grimmerglen's "cute bubbly pastel" identity.
  /* ===============================================
     SAVE LAYER
  =============================================== */
  // window.BoohaSaveFile (from js/core/save-file.js, already included on this
  // page) exposes load()/save()/patch() directly, so this mirrors Muenba's
  // own readMuenba()/writeMuenba() shape without a second local save layer.
  function readGrimmerglen() {
    try {
      const d = window.BoohaSaveFile ? window.BoohaSaveFile.load() : {};
      return (d && typeof d.grimmerglen === 'object' && d.grimmerglen) || {};
    } catch (e) {
      console.error('[Grimmerglen] Save read failed:', e);
      return {};
    }
  }

  function ensureWeeklyGrimmerglen(data) {
    if (!data.weekly || typeof data.weekly !== 'object' || Array.isArray(data.weekly)) data.weekly = {};
    if (!data.weekly.worlds || typeof data.weekly.worlds !== 'object' || Array.isArray(data.weekly.worlds)) data.weekly.worlds = {};
    if (!data.weekly.worlds.grimmerglen || typeof data.weekly.worlds.grimmerglen !== 'object' || Array.isArray(data.weekly.worlds.grimmerglen)) data.weekly.worlds.grimmerglen = {};
    const world = data.weekly.worlds.grimmerglen;
    if (!world.objects || typeof world.objects !== 'object' || Array.isArray(world.objects)) world.objects = {};
    if (!world.objectSlots || typeof world.objectSlots !== 'object' || Array.isArray(world.objectSlots)) world.objectSlots = {};
    const priorTierProgressSchema = Number(world.tierProgressSchema) || 0;
    const hadTierProgress = !!(world.tierProgress && typeof world.tierProgress === 'object' && !Array.isArray(world.tierProgress)
      && ['start', 'case', 'deep'].some(tier => world.tierProgress[tier] && typeof world.tierProgress[tier] === 'object' && !Array.isArray(world.tierProgress[tier])));
    const legacyObjects = world.objects;
    const legacyObjectSlots = world.objectSlots;
    const legacyActiveTarget = world.activeTargetType;
    const legacyCarriedObject = world.carriedObjectId;
    if (!world.tierProgress || typeof world.tierProgress !== 'object' || Array.isArray(world.tierProgress)) {
      world.tierProgress = {};
    }
    ['start', 'case', 'deep'].forEach(tier => {
      if (!world.tierProgress[tier] || typeof world.tierProgress[tier] !== 'object' || Array.isArray(world.tierProgress[tier])) {
        world.tierProgress[tier] = { objects: {}, objectSlots: {}, activeTargetType: null, carriedObjectId: null };
      }
      const progress = world.tierProgress[tier];
      if (!progress.objects || typeof progress.objects !== 'object' || Array.isArray(progress.objects)) progress.objects = {};
      if (!progress.objectSlots || typeof progress.objectSlots !== 'object' || Array.isArray(progress.objectSlots)) progress.objectSlots = {};
      if (progress.activeTargetType === undefined) progress.activeTargetType = tier === 'start' && typeof world.activeTargetType === 'string' ? world.activeTargetType : null;
      if (progress.carriedObjectId === undefined) progress.carriedObjectId = tier === 'start' && typeof world.carriedObjectId === 'string' ? world.carriedObjectId : null;
    });
    const shouldCopyLegacy = !hadTierProgress || (priorTierProgressSchema < 2 &&
      Object.keys(world.tierProgress.start.objects).length === 0 && Object.keys(world.tierProgress.start.objectSlots).length === 0 &&
      (Object.keys(legacyObjects).length > 0 || Object.keys(legacyObjectSlots).length > 0));
    if (shouldCopyLegacy) {
      world.tierProgress.start.objects = Object.assign({}, legacyObjects);
      world.tierProgress.start.objectSlots = Object.assign({}, legacyObjectSlots);
      world.tierProgress.start.activeTargetType = typeof legacyActiveTarget === 'string' ? legacyActiveTarget : null;
      world.tierProgress.start.carriedObjectId = typeof legacyCarriedObject === 'string' ? legacyCarriedObject : null;
    }
    world.tierProgressSchema = 2;
    if (world.activeTargetType === undefined) world.activeTargetType = null;
    if (world.carriedObjectId === undefined) world.carriedObjectId = null;
    if (world.memoryQuestAccepted === undefined) world.memoryQuestAccepted = false;
    return world;
  }

  function loadGrimmerglenSave() {
    try { return window.BoohaSaveFile ? window.BoohaSaveFile.load() : {}; }
    catch (e) { console.error('[Grimmerglen] Full save read failed:', e); return {}; }
  }

  function readGrimmerglenWeekly() {
    const data = loadGrimmerglenSave();
    const world = ensureWeeklyGrimmerglen(data);
    const root = data.grimmerglen;
    // Old root counts are preserved as lifetime history. The first live
    // occurrence after this migration starts with a fresh item hunt.
    if (root && root.weeklyReplayInitialized !== true) {
      root.weeklyReplayInitialized = true;
      delete root.activeTargetType;
      delete root.carriedObjectId;
      try { if (window.BoohaSaveFile) window.BoohaSaveFile.save(data); } catch (_) {}
    }
    return world;
  }

  function writeGrimmerglenWeekly(patchObj) {
    const data = loadGrimmerglenSave();
    Object.assign(ensureWeeklyGrimmerglen(data), patchObj);
    return window.BoohaSaveFile && typeof window.BoohaSaveFile.save === 'function'
      ? window.BoohaSaveFile.save(data)
      : false;
  }

  const GRIMMERGLEN_MEMORY_TIERS = ['start', 'case', 'deep'];

  function getSelectedGrimmerglenTier(data = null) {
    const source = data || loadGrimmerglenSave();
    const selected = source.grimmerglen?.memoryTier;
    return GRIMMERGLEN_MEMORY_TIERS.includes(selected) ? selected : 'start';
  }

  function getSelectedGrimmerglenTierProgress(data = null) {
    const source = data || loadGrimmerglenSave();
    const world = ensureWeeklyGrimmerglen(source);
    return { world, tier: getSelectedGrimmerglenTier(source), progress: world.tierProgress[getSelectedGrimmerglenTier(source)] };
  }

  function syncLegacyGrimmerglenWeeklyFields(world, progress) {
    // Keep the pre-tier fields synchronized for older profile/sync readers;
    // the selected tier bucket remains the authoritative live state.
    world.objects = progress.objects;
    world.objectSlots = progress.objectSlots;
    world.activeTargetType = progress.activeTargetType;
    world.carriedObjectId = progress.carriedObjectId;
  }

  function writeGrimmerglenTierProgress(patchObj) {
    const data = loadGrimmerglenSave();
    const selected = getSelectedGrimmerglenTierProgress(data);
    Object.assign(selected.progress, patchObj);
    syncLegacyGrimmerglenWeeklyFields(selected.world, selected.progress);
    return window.BoohaSaveFile && typeof window.BoohaSaveFile.save === 'function'
      ? window.BoohaSaveFile.save(data)
      : false;
  }

  function writeGrimmerglen(patchObj) {
    try {
      if (window.BoohaSaveFile && typeof window.BoohaSaveFile.patch === 'function') {
        return window.BoohaSaveFile.patch('grimmerglen', patchObj);
      }
      console.error('[Grimmerglen] Save system unavailable -- progress NOT written.');
      return false;
    } catch (e) {
      console.error('[Grimmerglen] Save write failed:', e);
      return false;
    }
  }

  function hasMariettaIntroBeenSeenThisWeek() {
    return readGrimmerglenWeekly().mariettaIntroSeen === true;
  }

  function hasMariettaIntroEverBeenSeen() {
    return readGrimmerglen().mariettaIntroEverSeen === true;
  }

  function markMariettaIntroSeenThisWeek(skipped) {
    const data = loadGrimmerglenSave();
    const weekly = ensureWeeklyGrimmerglen(data);
    weekly.mariettaIntroSeen = true;
    weekly.mariettaIntroSkipped = skipped === true;
    if (!data.grimmerglen || typeof data.grimmerglen !== 'object') data.grimmerglen = {};
    data.grimmerglen.mariettaIntroEverSeen = true;
    return window.BoohaSaveFile && typeof window.BoohaSaveFile.save === 'function'
      ? window.BoohaSaveFile.save(data)
      : false;
  }

  // Room-visit running totals, mirroring Muenba's own
  // markMuenbaRoomVisited() -- first-time-per-room timestamps plus an
  // always-incrementing total, called once per setRoom() (not per tick).
  function markGrimmerglenRoomVisited(roomId) {
    try {
      const d = readGrimmerglen();
      if (!d.visitedRooms || typeof d.visitedRooms !== 'object') d.visitedRooms = {};
      if (!Number.isInteger(d.roomVisitsTotal) || d.roomVisitsTotal < 0) d.roomVisitsTotal = 0;
      if (!d.visitedRooms[roomId]) d.visitedRooms[roomId] = Date.now();
      d.roomVisitsTotal += 1;
      writeGrimmerglen(d);
    } catch (_) {}
  }

  // A garden visit is an entry into Grimmerglen from Karasuki, not a room
  // transition or an in-garden page refresh. This remains separate from the
  // roomVisitsTotal counter.
  function markGrimmerglenGardenVisited() {
    try {
      const d = readGrimmerglen();
      if (!Number.isSafeInteger(d.gardenVisitsTotal) || d.gardenVisitsTotal < 0) d.gardenVisitsTotal = 0;
      d.gardenVisitsTotal += 1;
      writeGrimmerglen(d);
    } catch (_) {}
  }

  function getGrimmerglenObjectsProgress() {
    const selected = getSelectedGrimmerglenTierProgress();
    if (objectProgressCache && objectProgressCacheTier === selected.tier) return objectProgressCache;
    const stored = selected.progress.objects || {};
    const progress = {};
    (DATA.objectTypes || []).forEach(type => {
      const entry = stored[type];
      const found = Number.isInteger(entry && entry.found)
        ? Math.max(0, Math.min(3, entry.found))
        : 0;
      progress[type] = { found, tier: selected.tier };
    });
    objectProgressCache = progress;
    objectProgressCacheTier = selected.tier;
    return progress;
  }

  function getGrimmerglenObjectSlots() {
    const selected = getSelectedGrimmerglenTierProgress();
    if (objectSlotsCache && objectSlotsCacheTier === selected.tier) return objectSlotsCache;
    const slots = selected.progress.objectSlots;
    objectSlotsCache = slots && typeof slots === 'object' ? slots : {};
    objectSlotsCacheTier = selected.tier;
    return objectSlotsCache;
  }

  function isMariettaWaitingForMemory() {
    if (!state.helpAccepted) return false;
    return Object.values(getGrimmerglenObjectsProgress()).some(entry => entry.found < 3);
  }

  function getActiveGrimmerglenTargetType() {
    const selected = getSelectedGrimmerglenTierProgress();
    if (activeTargetTypeCache && activeTargetTypeCacheTier === selected.tier && getGrimmerglenObjectsProgress()[activeTargetTypeCache]?.found < 3) {
      return activeTargetTypeCache;
    }
    const progress = getGrimmerglenObjectsProgress();
    const unfinished = (DATA.objectTypes || []).filter(type => progress[type] && progress[type].found < 3);
    if (!unfinished.length) {
      activeTargetTypeCache = null;
      activeTargetTypeCacheTier = selected.tier;
      if (selected.progress.activeTargetType) writeGrimmerglenTierProgress({ activeTargetType: null });
      return null;
    }

    const savedTarget = selected.progress.activeTargetType;
    if (unfinished.includes(savedTarget)) {
      activeTargetTypeCache = savedTarget;
      activeTargetTypeCacheTier = selected.tier;
      return savedTarget;
    }

    // The next memory is chosen once and saved: it stays until it is back.
    const nextTarget = unfinished[Math.floor(Math.random() * unfinished.length)];
    activeTargetTypeCache = nextTarget;
    activeTargetTypeCacheTier = selected.tier;
    writeGrimmerglenTierProgress({ activeTargetType: nextTarget });
    return nextTarget;
  }

  function writeGrimmerglenObjectFound(type, slotId) {
    if (!DATA.objectTypes || !DATA.objectTypes.includes(type)) return false;
    const progress = getGrimmerglenObjectsProgress();
    const weeklyStored = {};
    Object.keys(progress).forEach(t => { weeklyStored[t] = { found: progress[t].found }; });
    weeklyStored[type] = { found: Math.min(3, progress[type].found + 1) };
    const weeklySlots = Object.assign({}, getGrimmerglenObjectSlots());
    if (slotId) weeklySlots[slotId] = true;

    const data = loadGrimmerglenSave();
    if (!data.grimmerglen || typeof data.grimmerglen !== 'object') data.grimmerglen = {};
    const lifetimeObjects = data.grimmerglen.objects && typeof data.grimmerglen.objects === 'object'
      ? data.grimmerglen.objects : {};
    const lifetimeStored = {};
    (DATA.objectTypes || []).forEach(t => {
      const found = Number.isInteger(lifetimeObjects[t]?.found) ? lifetimeObjects[t].found : 0;
      lifetimeStored[t] = { found: Math.max(0, Math.min(3, found)) };
    });
    lifetimeStored[type] = { found: Math.min(3, lifetimeStored[type].found + 1) };
    const lifetimeSlots = Object.assign({}, data.grimmerglen.objectSlots || {});
    if (slotId) lifetimeSlots[slotId] = true;

    const weekly = ensureWeeklyGrimmerglen(data);
    const selectedTier = getSelectedGrimmerglenTier(data);
    const selectedProgress = weekly.tierProgress[selectedTier];
    const wasWeeklyMemoryComplete = Number(selectedProgress.objects?.[type]?.found) >= 3;
    selectedProgress.objects = weeklyStored;
    selectedProgress.objectSlots = weeklySlots;
    selectedProgress.carriedObjectId = null;
    syncLegacyGrimmerglenWeeklyFields(weekly, selectedProgress);
    data.grimmerglen.objects = lifetimeStored;
    data.grimmerglen.objectSlots = lifetimeSlots;
    if (!Number.isSafeInteger(data.grimmerglen.cluesReturnedTotal) || data.grimmerglen.cluesReturnedTotal < 0) {
      data.grimmerglen.cluesReturnedTotal = Object.values(lifetimeStored).reduce((sum, entry) => sum + entry.found, 0);
    }
    data.grimmerglen.cluesReturnedTotal += 1;
    if (!wasWeeklyMemoryComplete && selectedProgress.objects[type]?.found >= 3) {
      const reviewTiers = data.grimmerglen.reviewTiers || {};
      data.grimmerglen.reviewTiers = Object.assign({}, reviewTiers, { [type]: selectedTier });
      if (!Number.isSafeInteger(data.grimmerglen.memoriesRestoredTotal) || data.grimmerglen.memoriesRestoredTotal < 0) {
        data.grimmerglen.memoriesRestoredTotal = Object.values(lifetimeStored).filter(entry => entry.found >= 3).length;
      }
      data.grimmerglen.memoriesRestoredTotal += 1;
    }
    data.grimmerglen.weeklyReplayInitialized = true;
    const ok = window.BoohaSaveFile && typeof window.BoohaSaveFile.save === 'function'
      ? window.BoohaSaveFile.save(data)
      : false;
    if (ok) {
      objectProgressCache = null;
      objectProgressCacheTier = null;
      objectSlotsCache = weeklySlots;
      objectSlotsCacheTier = selectedTier;
      activeTargetTypeCache = null;
      activeTargetTypeCacheTier = null;
    }
    return ok;
  }

  /* ===============================================
     TUTORIAL (pass 6)
  =============================================== */
  // Her welcome, spoken: who she is, what this place is, what "wibble" means. It is played to its end.
  function playMariettaWelcome() {
    closeMariettaPanel();
    playMariettaDaydream('ticket', null, false, null, true).then(how => {
      if (how !== 'done') return;
      markMariettaIntroSeenThisWeek(false);
      mariettaPanelCooldown = 0;
      openMariettaPanel();
    });
  }

  function skipMariettaIntroduction() {
    markMariettaIntroSeenThisWeek(true);
    renderMariettaQuestBriefing();
  }

  // Returning students: the full introduction plays once ever. After that,
  // the first Marietta tap of each week asks whether to hear it again, and
  // either answer records the week so later taps go straight to the quest.
  function renderMariettaReplayPrompt() {
    if (!mariettaPanel || !MARIETTA) return;
    mariettaPanel.innerHTML = `
      <span class="dp-handle"></span>
      <div class="dp-inner">
        <div class="dp-portrait-wrap"><span class="dp-portrait-halo"></span>
          <div class="dp-portrait"><img src="${MARIETTA.poses[0]}" alt="Marietta"></div>
        </div>
        <div class="dp-body">
          <p class="dp-name-en mg-guide-title">GRIMMERGLEN GUIDE</p>
          <p class="dp-name-kanji mg-character-name">Marietta <span>・マリエッタ</span></p>
          <div class="dp-divider"></div>
          <p class="dp-line-en mg-welcome-en">Welcome back! Do you want to hear my story again?</p>
          <p class="dp-line-jp mg-welcome-jp">${furiJP('おかえり！わたしのお話を、もう一度聞く？', MARIETTA_UI_READINGS)}</p>
          <div class="dp-btns">
            <button class="dp-btn yes" id="mg-replay-yes-btn" type="button">${mariettaButtonLabel('Yes, tell me again!', 'もう一度聞く')}</button>
            <button class="dp-btn no" id="mg-replay-no-btn" type="button">${mariettaButtonLabel("No, let's go!", 'ううん、行こう！')}</button>
          </div>
        </div>
      </div>`;
    mariettaPanel.querySelector('#mg-replay-yes-btn')?.addEventListener('click', event => {
      event.stopPropagation();
      playMariettaWelcome();
    });
    mariettaPanel.querySelector('#mg-replay-no-btn')?.addEventListener('click', event => {
      event.stopPropagation();
      skipMariettaIntroduction();
      mariettaPanel.scrollTop = 0;
    });
  }

  // The explicit help choice reveals the room arrows and begins the next daydream; with all eight back, the last dance again.
  function acceptMariettaHelp() {
    state.helpAccepted = true;
    writeGrimmerglenWeekly({ memoryQuestAccepted: true });
    unlockGrimmerglenNavigation();
    const daydream = getActiveGrimmerglenTargetType();
    closeMariettaPanel();
    playMariettaDaydream(daydream || 'ticket', null, !daydream);
  }

  // The player's own daydreams of this week, one for each bubble: { room_10: { w, d, p, n } }. They open with two memories back, of any level.
  function keptDaydreams() {
    const kept = readGrimmerglenWeekly().daydreams;
    return kept && typeof kept === 'object' && !Array.isArray(kept) ? kept : {};
  }
  function mayMakeDaydreams() {
    if (!window.GrimmerglenMaker) return false;
    return Object.values(readGrimmerglenWeekly().tierProgress || {}).reduce((sum, tier) => sum + Object.values(tier?.objects || {}).filter(entry => entry?.found >= 3).length, 0) >= 2;
  }
  function openDaydreamMaker(room = null, practiceTier = null) {
    const kept = keptDaydreams();
    playMariettaDaydream('ticket', practiceTier, false, {
      saved: room ? kept[room] : null,
      room,
      destination() {
        const now = keptDaydreams(), place = this.room || window.GrimmerglenMaker.free(now);
        return { place, saved: now[place] };
      },
      keep(daydream, destination) {
        const now = keptDaydreams(), { place, saved } = destination;
        if (JSON.stringify(now[place]) !== JSON.stringify(saved)) return null;
        const n = 1 + Math.max(0, ...Object.values(now).map(old => old?.n || 0));
        return practiceTier || writeGrimmerglenWeekly({ daydreams: Object.assign({}, now, { [place]: Object.assign({ n }, daydream) }) }) ? place : null;
      }
    });
  }

  // Each finished part of a daydream is saved as one of the memory's three steps.
  async function playMariettaDaydream(type, practiceTier = null, finale = false, maker = null, welcome = false) {
    if (daydreamOpen || !window.GrimmerglenDaydream?.has(type)) return Promise.resolve('failed');
    const foundNow = () => getGrimmerglenObjectsProgress()[type]?.found || 0;
    const saveStep = () => {
      if (practiceTier) return true;
      const slots = getGrimmerglenObjectSlots();
      const slot = [1, 2, 3].map(n => `${type}-${n}`).find(id => !slots[id]);
      return foundNow() >= 3 || writeGrimmerglenObjectFound(type, slot || null);
    };
    daydreamOpen = true;
    state.clickTarget = null;
    state.moving = false;
    let how;
    try {
      updateGrimmerglenProfilePortal();
      how = await window.GrimmerglenDaydream.play({
        type, tier: practiceTier || getSelectedGrimmerglenTier(), from: practiceTier ? 0 : foundNow(), tune: grimmerglenTune, rooms: DATA.rooms,
        booha: DATA.booha.sprite, dance: DATA.dance.booha, onStep: saveStep,
        count: () => { const all = Object.keys(window.GrimmerglenStories.MEMORIES), progress = getGrimmerglenObjectsProgress(); return [all.filter(id => progress[id]?.found >= 3).length, all.length]; },
        finale, maker, welcome, canMake: () => !practiceTier && mayMakeDaydreams(),
        // A step that could not be saved is tried again here.
        kept: () => { for (let n = 0; n < 3 && !practiceTier && !finale && !welcome && foundNow() < 3; n += 1) saveStep(); return !!practiceTier || finale || foundNow() >= 3; }
      });
    } catch (error) {
      console.error('[grimmerglen] daydream failed:', error);
      how = 'failed';
    }
    daydreamOpen = false;
    mariettaPanelCooldown = performance.now() + POPUP_COOLDOWN_MS;
    updateGrimmerglenProfilePortal();
    startGrimmerglenMusic();
    scheduleGrimmerglenFrame();
    if (how === 'make') openDaydreamMaker();
    return how;
  }

  function openMariettaPanel() {
    if (!mariettaPanel || mariettaPanelOpen || performance.now() < mariettaPanelCooldown) return;
    // The first time ever, her welcome comes before the card.
    const met = hasMariettaIntroBeenSeenThisWeek(), before = hasMariettaIntroEverBeenSeen();
    if (!met && !before) { playMariettaWelcome(); return; }
    if (window.UtsuSfx) window.UtsuSfx.panelOpen();
    mariettaPanelOpen = true;
    state.clickTarget = null;
    state.moving = false;
    if (met) renderMariettaQuestBriefing();
    else renderMariettaReplayPrompt();
    mariettaPanel.scrollTop = 0;
    mariettaPanel.classList.add('open');
  }

  function closeMariettaPanel() {
    if (!mariettaPanel) return;
    if (window.UtsuSfx) window.UtsuSfx.panelClose();
    mariettaPanelCooldown = performance.now() + POPUP_COOLDOWN_MS;
    mariettaPanelOpen = false;
    mariettaPanel.classList.remove('open');
    scheduleGrimmerglenFrame();
  }

  function unlockGrimmerglenNavigation() {
    if (!state.helpAccepted) return;
    state.navigationUnlocked = true;
    state.entryWelcomePending = false;
    state.inputLocked = false;
    state.clickTarget = null;
    state.moving = false;
    // Let the player walk a little before exit arrows fade in.
    state.distMovedSinceSpawn = 0;
  }

  // Marietta's card is deliberately player-opened. Arrival from Karasuki
  // never opens a popup by itself; after the transformation, Marietta is the
  // first memory-world interaction and remains clickable later in the visit.
  function clickCheckMarietta(worldX, worldY) {
    if (!MARIETTA || state.roomId !== MARIETTA.roomId || mariettaPanelOpen || state.boohaTransforming || !state.boohaTransformed) return false;
    const bob = REDUCED_MOTION ? 0 : Math.sin(performance.now() / 1000 * 2.6) * 6;
    if (Math.hypot(worldX - MARIETTA.x, worldY - (MARIETTA.y + bob)) > responsiveWorldRadius(MARIETTA.hitR, 44)) return false;
    openMariettaPanel();
    return true;
  }

  // ── Return portal: a small standalone confirm popup (raw markup, not
  //    the utsu-card system, matching Muenba's own KARASUKI_RETURN_PORTAL
  //    treatment exactly) so a player who dismissed Marietta's welcome and
  //    went exploring still has a clear way back without hunting her down
  //    again. Grimmerglen's own spec asks for furigana on every button,
  //    instruction, and direction -- unlike Muenba's plain-kana return
  //    popup, this one furigana's its Japanese throughout. ──────────────
  function buildReturnPortalOverlay() {
    if (returnPortalOverlay) return;
    returnPortalOverlay = document.createElement('div');
    returnPortalOverlay.id = 'grimmerglen-return-overlay';
    returnPortalOverlay.innerHTML = `
      <div class="grimmerglen-return-box">
        <h2>Leave Grimmerglen?</h2>
        <p class="jp">${furiJP('カラスキーに戻りますか？', MARIETTA_UI_READINGS)}</p>
        <p>The path back to Karasuki is open here.</p>
        <p class="jp-line">${furiJP('ここからカラスキーへ戻る道が開いています。', MARIETTA_UI_READINGS)}</p>
        <div class="grimmerglen-return-actions">
          <button id="grimmerglen-return-yes" type="button"><span>Yes, return</span><small>${furiJP('はい、戻る', MARIETTA_UI_READINGS)}</small></button>
          <button id="grimmerglen-return-no" type="button"><span>Stay</span><small>ここにいる</small></button>
        </div>
      </div>`;
    document.body.appendChild(returnPortalOverlay);
    const yesBtn = document.getElementById('grimmerglen-return-yes');
    const noBtn  = document.getElementById('grimmerglen-return-no');
    yesBtn.addEventListener('click', () => {
      if (window.UtsuSfx) window.UtsuSfx.buttonPress();
      closeReturnPortalPopup();
      returnToKarasuki();
    });
    noBtn.addEventListener('click', () => {
      if (window.UtsuSfx) window.UtsuSfx.buttonPress();
      closeReturnPortalPopup();
    });
    returnPortalOverlay.addEventListener('click', event => {
      if (event.target === returnPortalOverlay) closeReturnPortalPopup();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && returnPortalOpen) closeReturnPortalPopup();
    });
  }

  function openReturnPortalPopup() {
    if (returnPortalOpen || state.returnExiting || performance.now() < returnPortalCooldownUntil) return;
    if (!returnPortalOverlay) buildReturnPortalOverlay();
    returnPortalOpen = true;
    state.clickTarget = null;
    state.moving = false;
    if (window.UtsuSfx) window.UtsuSfx.popupOpen();
    const returnBox = returnPortalOverlay.querySelector('.grimmerglen-return-box');
    if (returnBox) returnBox.scrollTop = 0;
    returnPortalOverlay.classList.add('open');
  }

  function closeReturnPortalPopup() {
    if (!returnPortalOverlay) return;
    returnPortalOpen = false;
    if (window.UtsuSfx) window.UtsuSfx.popupClose();
    returnPortalCooldownUntil = performance.now() + POPUP_COOLDOWN_MS;
    returnPortalOverlay.classList.remove('open');
    scheduleGrimmerglenFrame();
  }

  function inReturnPortalRoom() { return state.roomId === MARIETTA_RETURN_PORTAL.roomId; }

  function checkReturnPortalProximity(now) {
    if (!inReturnPortalRoom() || returnPortalOpen || mariettaPanelOpen || state.returnExiting) return;
    if (now < returnPortalCooldownUntil) return;
    if (state.distMovedSinceSpawn < ARROW_MOVE_THRESHOLD) return;
    const d = Math.hypot(state.x - MARIETTA_RETURN_PORTAL.x, state.y - MARIETTA_RETURN_PORTAL.y);
    if (d <= responsiveWorldRadius(MARIETTA_RETURN_PORTAL.triggerR, 44)) openReturnPortalPopup();
  }

  function clickCheckReturnPortal(worldX, worldY) {
    if (!inReturnPortalRoom() || returnPortalOpen || mariettaPanelOpen || state.returnExiting) return false;
    if (performance.now() < returnPortalCooldownUntil) return false;
    const d = Math.hypot(worldX - MARIETTA_RETURN_PORTAL.x, worldY - MARIETTA_RETURN_PORTAL.y);
    if (d <= responsiveWorldRadius(MARIETTA_RETURN_PORTAL.r, 44)) { openReturnPortalPopup(); return true; }
    return false;
  }

  function drawReturnPortal(now) {
    if (!inReturnPortalRoom()) return;
    const seconds = now / 1000;
    const pulse = REDUCED_MOTION ? .78 : .58 + .22 * Math.sin(seconds * 1.7);
    const cx = MARIETTA_RETURN_PORTAL.x;
    const cy = MARIETTA_RETURN_PORTAL.y;
    actorCtx.save();
    const glowRadius = responsiveWorldRadius(46, 36);
    const ringRadius = responsiveWorldRadius(22, 28);
    const gradient = actorCtx.createRadialGradient(cx, cy, 0, cx, cy, glowRadius);
    gradient.addColorStop(0, `rgba(255,214,140,${.55 * pulse})`);
    gradient.addColorStop(1, 'rgba(255,214,140,0)');
    actorCtx.fillStyle = gradient;
    actorCtx.beginPath(); actorCtx.arc(cx, cy, glowRadius, 0, Math.PI * 2); actorCtx.fill();
    actorCtx.globalAlpha = .8 + pulse * .2;
    actorCtx.strokeStyle = 'rgba(255,255,255,.85)';
    actorCtx.lineWidth = responsiveWorldSize(2.4, 2);
    actorCtx.beginPath(); actorCtx.arc(cx, cy, ringRadius, 0, Math.PI * 2); actorCtx.stroke();
    actorCtx.restore();
  }

  function returnToKarasuki() {
    if (state.returnExiting) return;
    state.returnExiting = true;
    stopGrimmerglenMusic();
    state.clickTarget = null;
    state.moving = false;
    try { sessionStorage.setItem('grimmerglen_return_room', 'room_14'); } catch (_) {}
    // She says goodbye while the garden fades, and nothing cuts her off.
    const Sound = window.GrimmerglenSound, bye = Sound?.canSpeak('bye') ? Sound.say('bye') : null, fade = Math.max(FADE_MS, bye ? bye.sec * 1000 - 200 : 0);
    fadeEl.style.transition = `opacity ${fade}ms ease-in`;
    fadeEl.style.opacity = '1';
    Promise.all([bye?.done, new Promise(resolve => window.setTimeout(resolve, fade + 60))]).then(() => { window.location.href = 'karasuki.html'; });
  }

  // ── DEV overlay (foundation tool for calibrating exits/walkables later) ──
  function updateDevReadout(worldX, worldY) {
    if (!DEV_MODE || !devReadout) return;
    if (typeof worldX === 'number' && typeof worldY === 'number') {
      devMousePoint = { x: worldX, y: worldY };
    }
    const room = DATA.rooms[state.roomId]?.color?.name || state.roomId;
    const mouseText = devMousePoint
      ? `mouse: ${Math.round(devMousePoint.x)}, ${Math.round(devMousePoint.y)}`
      : 'mouse: —, —';
    const boohaText = `booha: ${Math.round(state.x)}, ${Math.round(state.y)}`;
    devReadout.textContent = `${state.roomId} (${room}) — ${mouseText} · ${boohaText}`;
  }

  function clearDevMouseReadout() {
    devMousePoint = null;
    updateDevReadout();
  }

  function buildDevPanel() {
    if (!DEV_MODE) return;
    devPanel = document.createElement('div');
    devPanel.id = 'grimmerglen-dev';
    const select = document.createElement('select');
    select.id = 'grimmerglen-dev-jump';
    Object.keys(DATA.rooms).forEach(roomId => {
      const opt = document.createElement('option');
      opt.value = roomId;
      opt.textContent = `${roomId} — ${DATA.rooms[roomId].color?.name || ''}`;
      select.appendChild(opt);
    });
    select.value = state.roomId;
    select.addEventListener('change', () => setRoom(select.value, 'default', null));
    devReadout = document.createElement('div');
    devReadout.id = 'grimmerglen-dev-readout';
    devPanel.append(select, devReadout);
    document.body.appendChild(devPanel);
    updateDevReadout();
  }

  // Pass 1: keep important world targets legible and comfortably tappable
  // after the fixed world is scaled down to fit a small landscape phone.
  function responsiveWorldSize(baseSize, minimumCssPixels) {
    if (!TOUCH_DEVICE) return baseSize;
    return Math.max(baseSize, minimumCssPixels / Math.max(grimmerglenStageScale, .001));
  }

  function responsiveWorldRadius(baseRadius, minimumDiameterCssPixels) {
    if (!TOUCH_DEVICE) return baseRadius;
    return Math.max(baseRadius, (minimumDiameterCssPixels / 2) / Math.max(grimmerglenStageScale, .001));
  }

  function responsiveVisualScale(baseSize, minimumCssPixels) {
    return responsiveWorldSize(baseSize, minimumCssPixels) / baseSize;
  }
  // ── Input / tick / init ─────────────────────────────────────────────────
  function stagePoint(clientX, clientY) {
    const rect = stage.getBoundingClientRect();
    return {
      x: (clientX - rect.left) * WORLD_W / rect.width,
      y: (clientY - rect.top) * WORLD_H / rect.height
    };
  }

  function handleInput(clientX, clientY) {
    if (mariettaPanelOpen || returnPortalOpen || daydreamOpen || state.inputLocked || state.boohaTransforming) return;
    startGrimmerglenMusic();
    const point = stagePoint(clientX, clientY);
    if (entryDrift) {
      if (Math.hypot(point.x - state.x, point.y - state.y) < 30) return;
      entryDrift = null;
      state.inputLocked = false;
      state.distMovedSinceSpawn = Math.max(state.distMovedSinceSpawn, ARROW_MOVE_THRESHOLD);
      state.clickTarget = point;
      return;
    }
    if (state.inputLocked || state.transitioning) return;
    if (clickCheckMarietta(point.x, point.y)) return;
    if (clickCheckReturnPortal(point.x, point.y)) return;
    if (DEV_MODE) updateDevReadout(point.x, point.y);
    if (Math.hypot(point.x - state.x, point.y - state.y) < 30) return;
    state.distMovedSinceSpawn = Math.max(state.distMovedSinceSpawn, ARROW_MOVE_THRESHOLD);
    state.clickTarget = point;
  }

  function bindInput() {
    if (DEV_MODE) {
      stage.addEventListener('mousemove', event => {
        const point = stagePoint(event.clientX, event.clientY);
        updateDevReadout(point.x, point.y);
      });
      stage.addEventListener('mouseleave', clearDevMouseReadout);
    }
    stage.addEventListener('click', event => {
      if (performance.now() - lastTouchEnd < 500) return;
      handleInput(event.clientX, event.clientY);
    });
    stage.addEventListener('touchend', event => {
      if (!event.changedTouches.length) return;
      lastTouchEnd = performance.now();
      const touch = event.changedTouches[0];
      handleInput(touch.clientX, touch.clientY);
      event.preventDefault();
    }, { passive: false });
  }

  function buildBoohaChangeOverlay() {
    if (boohaChangeOverlay) return;
    boohaChangeOverlay = document.createElement('div');
    boohaChangeOverlay.id = 'grimmerglen-change-overlay';
    boohaChangeOverlay.setAttribute('role', 'dialog');
    boohaChangeOverlay.setAttribute('aria-modal', 'true');
    boohaChangeOverlay.setAttribute('aria-labelledby', 'grimmerglen-change-title');
    boohaChangeOverlay.innerHTML = `
      <div class="grimmerglen-change-box">
        <div class="grimmerglen-change-stars" aria-hidden="true">✦　✧　✦</div>
        <p class="grimmerglen-change-kicker">A pastel surprise is waiting...</p>
        <h2 id="grimmerglen-change-title">Grimmerglen changes everyone who comes in.</h2>
        <p class="grimmerglen-change-jp">グリマーグレンは<ruby>入<rt>はい</rt></ruby>る<ruby>人<rt>ひと</rt></ruby>を<ruby>変<rt>か</rt></ruby>える！！</p>
        <p class="grimmerglen-change-copy">Are you ready to be cute?</p>
        <p class="grimmerglen-change-jp">かわいい<ruby>姿<rt>すがた</rt></ruby>に<ruby>変身<rt>へんしん</rt></ruby>する<ruby>準備<rt>じゅんび</rt></ruby>はできた？</p>
        <button type="button" id="grimmerglen-change-ready">
          <span>I'm super ready!!</span>
          <small>すっごく<ruby>準備<rt>じゅんび</rt></ruby>できたよ！！</small>
        </button>
      </div>`;
    document.body.appendChild(boohaChangeOverlay);
    boohaChangeOverlay.querySelector('#grimmerglen-change-ready')?.addEventListener('click', beginBoohaChange);
  }

  function openBoohaChangePrompt() {
    if (state.boohaTransformed || state.boohaTransforming || boohaChangePromptOpen) return;
    buildBoohaChangeOverlay();
    boohaChangePromptOpen = true;
    state.inputLocked = true;
    boohaChangeOverlay.classList.add('open');
    const changeBox = boohaChangeOverlay.querySelector('.grimmerglen-change-box');
    if (changeBox) changeBox.scrollTop = 0;
    window.setTimeout(() => boohaChangeOverlay.querySelector('#grimmerglen-change-ready')?.focus(), 0);
    // Marietta reads it out, if the browser lets her speak already. The button waits for her.
    const Sound = window.GrimmerglenSound, ready = boohaChangeOverlay.querySelector('#grimmerglen-change-ready');
    if (ready && Sound?.canSpeak('change')) { ready.disabled = true; Sound.say('change').done.then(() => { ready.disabled = false; ready.focus(); }); }
  }

  function closeBoohaChangePrompt() {
    boohaChangePromptOpen = false;
    boohaChangeOverlay?.classList.remove('open');
    scheduleGrimmerglenFrame();
  }

  function beginBoohaChange() {
    if (!boohaChangePromptOpen || state.boohaTransforming || state.boohaTransformed) return;
    const button = boohaChangeOverlay.querySelector('#grimmerglen-change-ready');
    if (button) {
      button.disabled = true;
      button.innerHTML = '<span>Get ready... ✦</span><small>わくわく<ruby>待<rt>ま</rt></ruby>ってね！！</small>';
    }
    // Start the media element from the user gesture so browser autoplay
    // rules are satisfied. It stays silent during the tiny anticipation beat,
    // then resets and becomes audible exactly when the visual change begins.
    setTrackVolume(boohaChangeAudio, 0);
    const primingPlayback = boohaChangeAudio.play();
    if (primingPlayback && typeof primingPlayback.catch === 'function') primingPlayback.catch(() => {});
    window.clearTimeout(boohaChangeStartTimer);
    boohaChangeStartTimer = window.setTimeout(() => {
      closeBoohaChangePrompt();
      try { boohaChangeAudio.currentTime = 0; } catch (_) {}
      setTrackVolume(boohaChangeAudio, 0.88);
      playBoohaChangeAudio();
      playBoohaTransform();
    }, BOOHA_CHANGE_START_DELAY_MS);
  }

  function resizeCanvas() {
    const maxDpr = perfTier === 'low' ? 1 : (TOUCH_DEVICE ? 1.5 : 2);
    const dpr = Math.min(maxDpr, Math.max(1, window.devicePixelRatio || 1));
    for (const canvas of [atmosphereCanvas, actorCanvas]) {
      canvas.width = Math.round(WORLD_W * dpr);
      canvas.height = Math.round(WORLD_H * dpr);
      canvas.style.width = `${WORLD_W}px`;
      canvas.style.height = `${WORLD_H}px`;
      canvas.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    roomGlowCache.clear();
  }

  // Pass 2: mobile browser chrome can leave window.innerHeight one resize
  // behind the pixels the player can actually see. Keep the world fit and
  // popup metrics on the same visible viewport measurement.
  function currentGrimmerglenViewport() {
    const viewport = window.visualViewport;
    const width = Number(viewport?.width) || Number(window.innerWidth) || WORLD_W;
    const height = Number(viewport?.height) || Number(window.innerHeight) || WORLD_H;
    return { width: Math.max(1, width), height: Math.max(1, height) };
  }

  // Pass 5: Grimmerglen is a landscape world on phone-sized touch devices,
  // but tablets and desktop windows should not be blocked by a broad CSS
  // portrait rule. Use the same visible viewport as Pass 2 so browser chrome
  // and rotation update the gate together.
  function isGrimmerglenPhoneViewport() {
    const { width, height } = currentGrimmerglenViewport();
    return TOUCH_DEVICE && Math.min(width, height) <= 540;
  }

  function updateGrimmerglenOrientationGate() {
    if (!grimmerglenRotateOverlay) return;
    const { width, height } = currentGrimmerglenViewport();
    const needsLandscape = isGrimmerglenPhoneViewport() && height > width;
    grimmerglenRotateOverlay.classList.toggle('is-visible', needsLandscape);
    grimmerglenRotateOverlay.setAttribute('aria-hidden', String(!needsLandscape));
  }

  function fitStage() {
    const { width, height } = currentGrimmerglenViewport();
    const scale = Math.max(width / WORLD_W, height / WORLD_H);
    grimmerglenStageScale = scale;
    stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
    stage.style.setProperty('--grimmerglen-profile-portal-size', `${responsiveWorldSize(70, 44)}px`);
  }

  function updateGrimmerglenViewportMetrics() {
    const { width, height } = currentGrimmerglenViewport();
    const viewport = window.visualViewport;
    const viewportOffsetTop = Number(viewport?.offsetTop) || 0;
    const layoutHeight = Number(window.innerHeight) || height;
    const keyboardInset = Math.max(0, layoutHeight - height - viewportOffsetTop);
    document.documentElement.style.setProperty('--grimmerglen-viewport-width', `${Math.round(width)}px`);
    document.documentElement.style.setProperty('--grimmerglen-viewport-height', `${Math.round(height)}px`);
    document.documentElement.style.setProperty('--grimmerglen-keyboard-inset', `${Math.round(keyboardInset)}px`);
  }

  function bindGrimmerglenViewportMetrics() {
    const refresh = () => {
      if (grimmerglenViewportRefreshFrame) return;
      grimmerglenViewportRefreshFrame = window.requestAnimationFrame(() => {
        grimmerglenViewportRefreshFrame = 0;
        updateGrimmerglenViewportMetrics();
        updateGrimmerglenOrientationGate();
        fitStage();
        resizeCanvas();
      });
    };
    refresh();
    window.addEventListener('resize', refresh, { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', refresh, { passive: true });
      window.visualViewport.addEventListener('scroll', refresh, { passive: true });
    }
  }

  function buildApp() {
    app = document.createElement('div');
    app.id = 'grimmerglen-app';
    stage = document.createElement('div');
    stage.id = 'grimmerglen-stage';
    roomLayer = document.createElement('div');
    roomLayer.id = 'grimmerglen-room-layer';
    atmosphereCanvas = document.createElement('canvas');
    atmosphereCanvas.id = 'grimmerglen-atmosphere';
    actorCanvas = document.createElement('canvas');
    actorCanvas.id = 'grimmerglen-canvas';
    fadeEl = document.createElement('div');
    fadeEl.id = 'grimmerglen-fade';
    stage.append(roomLayer, atmosphereCanvas, actorCanvas, fadeEl);
    app.appendChild(stage);
    document.body.replaceChildren(app);
    buildGrimmerglenProfilePortal();

    grimmerglenRotateOverlay = document.createElement('div');
    grimmerglenRotateOverlay.id = 'grimmerglen-rotate-overlay';
    grimmerglenRotateOverlay.setAttribute('role', 'status');
    grimmerglenRotateOverlay.setAttribute('aria-live', 'polite');
    grimmerglenRotateOverlay.setAttribute('aria-hidden', 'true');
    grimmerglenRotateOverlay.innerHTML = '<span class="grimmerglen-rotate-phone" aria-hidden="true"><svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2.4"></rect><line x1="11" y1="18.4" x2="13" y2="18.4"></line></svg></span><div class="grimmerglen-rotate-bar"></div><p class="grimmerglen-rotate-title">Turn your phone sideways!</p><p class="grimmerglen-rotate-sub">Explore Grimmerglen in landscape mode.<br>スマホを<ruby>横向<rt>よこむ</rt></ruby>きにしてね。</p>';
    document.body.appendChild(grimmerglenRotateOverlay);
    updateGrimmerglenOrientationGate();

    atmosphereCtx = atmosphereCanvas.getContext('2d');
    actorCtx = actorCanvas.getContext('2d');
    buildDevPanel();
    buildMariettaPanel();
    buildReturnPortalOverlay();
    buildBoohaChangeOverlay();
  }

  function injectStyles() {
    const style = document.createElement('style');
    style.textContent = `
      html, body { margin:0; padding:0; width:100%; height:100%; overflow:hidden; background:#fff6fa; }
      body { font-family: system-ui, -apple-system, sans-serif; }
      #grimmerglen-app { position:relative; width:var(--grimmerglen-viewport-width,100vw); height:var(--grimmerglen-viewport-height,100dvh); min-height:var(--grimmerglen-viewport-height,100dvh); overflow:hidden; background:#fff6fa; }
      #grimmerglen-stage { position:absolute; left:50%; top:50%; width:${WORLD_W}px; height:${WORLD_H}px; transform-origin:50% 50%; overflow:hidden; cursor:pointer; }
      #grimmerglen-room-layer, #grimmerglen-atmosphere, #grimmerglen-canvas, #grimmerglen-fade { position:absolute; inset:0; }
      #grimmerglen-room-layer { z-index:1; }
      .grimmerglen-bg, .grimmerglen-room { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; object-position:center center; display:block; pointer-events:none; user-select:none; }
      #grimmerglen-atmosphere { z-index:4; pointer-events:none; }
      #grimmerglen-canvas { z-index:10; pointer-events:none; }
      #grimmerglen-fade { z-index:30; background:#fff; opacity:0; pointer-events:none; }
      #grimmerglen-rotate-overlay { display:none; position:fixed; inset:0; z-index:9999; background:#fff0f6; flex-direction:column; align-items:center; justify-content:center; gap:18px; text-align:center; padding:max(20px,env(safe-area-inset-top,0px)) max(20px,env(safe-area-inset-right,0px)) max(20px,env(safe-area-inset-bottom,0px)) max(20px,env(safe-area-inset-left,0px)); box-sizing:border-box; overscroll-behavior:none; touch-action:none; }
      #grimmerglen-rotate-overlay.is-visible { display:flex; }
      .grimmerglen-rotate-phone { display:inline-flex; align-items:center; justify-content:center; color:#e0559e; transform-origin:center; animation:grimmerglenRotateHint 2.4s ease-in-out infinite; }
      @keyframes grimmerglenRotateHint { 0%,100% { transform:rotate(0deg); } 40%,60% { transform:rotate(-90deg); } }
      .grimmerglen-rotate-bar { width:120px; height:3px; border-radius:999px; background:linear-gradient(90deg,#ffb3c6,#ffe066,#ffb3c6); background-size:200%; animation:grimmerglenBarShimmer 2s linear infinite; box-shadow:0 0 14px rgba(255,179,198,.55); }
      @keyframes grimmerglenBarShimmer { 0% { background-position:0%; } 100% { background-position:200%; } }
      .grimmerglen-rotate-title { font-family:system-ui,-apple-system,sans-serif; font-size:clamp(18px,5vw,28px); font-weight:900; letter-spacing:.02em; color:#a3306e; margin:0; }
      .grimmerglen-rotate-sub { font-size:14px; color:#c46b96; margin:0; line-height:1.7; }
      @media (prefers-reduced-motion: reduce) { .grimmerglen-rotate-phone, .grimmerglen-rotate-bar { animation:none; } }
      #grimmerglen-change-overlay { position:fixed; inset:0; z-index:9400; display:none; align-items:center; justify-content:center; overflow:hidden; overscroll-behavior:contain; padding:max(16px,env(safe-area-inset-top,0px)) max(16px,env(safe-area-inset-right,0px)) max(16px,calc(env(safe-area-inset-bottom,0px) + var(--grimmerglen-keyboard-inset,0px))) max(16px,env(safe-area-inset-left,0px)); box-sizing:border-box; background:rgba(92,54,112,.38); }
      #grimmerglen-change-overlay.open { display:flex; }
      .grimmerglen-change-box { box-sizing:border-box; width:min(510px,calc(100% - 12px)); max-height:calc(var(--grimmerglen-viewport-height,100dvh) - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px) - 20px); overflow-x:hidden; overflow-y:auto; overscroll-behavior:contain; touch-action:pan-y; scrollbar-gutter:stable; -webkit-overflow-scrolling:touch; padding:28px 26px 26px; border:2px solid rgba(255,255,255,.78); border-radius:28px; background:linear-gradient(155deg,rgba(255,248,253,.98),rgba(238,229,255,.98) 52%,rgba(225,247,255,.98)); box-shadow:0 25px 80px rgba(92,54,112,.25),0 0 42px rgba(255,159,194,.52),inset 0 0 45px rgba(255,255,255,.78); text-align:center; color:#703b70; animation:grimmerglenChangePop .42s cubic-bezier(.34,1.56,.64,1) both; }
      @keyframes grimmerglenChangePop { from { opacity:0; transform:scale(.84) rotate(-2deg); } to { opacity:1; transform:scale(1) rotate(0deg); } }
      .grimmerglen-change-stars { margin:0 0 9px; color:#d886c2; font-size:19px; letter-spacing:.08em; text-shadow:0 0 12px rgba(255,159,194,.65); }
      .grimmerglen-change-kicker { margin:0 0 7px; color:#b06a94; font:800 .7rem/1.3 ui-monospace,monospace; letter-spacing:.15em; text-transform:uppercase; }
      .grimmerglen-change-box h2 { margin:0 0 9px; color:#8b3d76; font:900 clamp(1.35rem,4vw,1.9rem)/1.15 system-ui,-apple-system,sans-serif; letter-spacing:-.02em; }
      .grimmerglen-change-jp { margin:0 0 10px; color:#a85291; font:700 1rem/1.75 system-ui,-apple-system,sans-serif; }
      .grimmerglen-change-jp rt, .grimmerglen-change-box button rt { font-size:.58em; }
      .grimmerglen-change-copy { margin:14px 0 3px; color:#764b83; font:700 1rem/1.5 Georgia,'Times New Roman',serif; }
      .grimmerglen-change-box button { display:inline-flex; flex-direction:column; align-items:center; justify-content:center; gap:3px; min-width:min(310px,100%); min-height:48px; margin-top:11px; padding:13px 24px 12px; border:2px solid rgba(224,85,158,.72); border-radius:999px; color:#6c2c58; background:linear-gradient(135deg,#ff9fc9,#d9c2ff 54%,#aee6ff); box-shadow:0 0 22px rgba(255,159,194,.42),inset 0 0 12px rgba(255,255,255,.7); font:900 1rem/1.15 system-ui,-apple-system,sans-serif; cursor:pointer; touch-action:manipulation; transition:transform .15s ease,filter .15s ease; }
      .grimmerglen-change-box button:hover,.grimmerglen-change-box button:focus-visible { transform:translateY(-2px) scale(1.02); filter:saturate(1.12) brightness(1.04); outline:none; }
      .grimmerglen-change-box button:focus-visible { outline:3px solid rgba(216,93,154,.72); outline-offset:4px; }
      .grimmerglen-change-box button:disabled { cursor:wait; opacity:.86; transform:none; }
      .grimmerglen-change-box button small { font:700 .73rem/1.3 system-ui,-apple-system,sans-serif; color:#8a4c86; }
      @media (prefers-reduced-motion: reduce) { .grimmerglen-change-box { animation:none; } .grimmerglen-change-box button { transition:none; } }
      #grimmerglen-dev { position:fixed; left:10px; bottom:10px; z-index:9500; display:flex; flex-direction:column; gap:6px; padding:8px 10px; background:rgba(0,0,0,.72); border-radius:10px; font:11px ui-monospace,monospace; color:#fff; }
      #grimmerglen-dev select { font:11px ui-monospace,monospace; }
      #grimmerglen-return-overlay { position:fixed; inset:0; z-index:9300; display:none; align-items:center; justify-content:center; overflow:hidden; overscroll-behavior:contain; touch-action:pan-y; padding:max(16px,env(safe-area-inset-top,0px)) max(16px,env(safe-area-inset-right,0px)) max(16px,calc(env(safe-area-inset-bottom,0px) + var(--grimmerglen-keyboard-inset,0px))) max(16px,env(safe-area-inset-left,0px)); background:rgba(120,40,80,0); transition:background .35s ease; }
      #grimmerglen-return-overlay.open { display:flex; background:rgba(120,40,80,.4); }
      .grimmerglen-return-box { box-sizing:border-box; width:min(420px,calc(100% - 40px)); max-height:calc(var(--grimmerglen-viewport-height,100dvh) - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px) - 20px); overflow-x:hidden; overflow-y:auto; overscroll-behavior:contain; touch-action:pan-y; scrollbar-gutter:stable; -webkit-overflow-scrolling:touch; padding:26px 24px 24px; border:1px solid rgba(255,150,190,.55); border-radius:16px; background:linear-gradient(155deg,rgba(255,244,249,.98),rgba(255,228,239,.99)); box-shadow:0 24px 70px rgba(224,85,158,.2),0 0 45px rgba(255,150,190,.28),inset 0 0 60px rgba(255,255,255,.6); text-align:center; font-family:Georgia,'Times New Roman',serif; color:#7a1f4b; transform:scale(.94); opacity:0; transition:transform .3s cubic-bezier(.34,1.56,.64,1),opacity .25s ease; }
      #grimmerglen-return-overlay.open .grimmerglen-return-box { transform:scale(1); opacity:1; }
      .grimmerglen-return-box h2 { margin:0 0 4px; font-size:1.2rem; font-weight:400; letter-spacing:.06em; text-transform:uppercase; color:#a3306e; }
      .grimmerglen-return-box .jp { margin:0 0 16px; color:#c07aa3; font-size:.85rem; letter-spacing:.1em; }
      .grimmerglen-return-box p { margin:0 0 20px; color:#8a3d68; font-size:.92rem; line-height:1.6; }
      .grimmerglen-return-box p.jp-line { margin-top:-10px; color:#b06a94; font-size:.82rem; line-height:1.55; }
      .grimmerglen-return-box ruby { ruby-position:over; } .grimmerglen-return-box rt { font-size:.72em; }
      .grimmerglen-return-actions { display:flex; gap:10px; justify-content:center; }
      .grimmerglen-return-actions button { flex:1; max-width:150px; min-height:44px; padding:9px 14px; border-radius:999px; font:700 12px ui-monospace,monospace; letter-spacing:.04em; cursor:pointer; touch-action:manipulation; }
      .grimmerglen-return-actions button:focus-visible { outline:3px solid rgba(224,85,158,.72); outline-offset:4px; }
      #grimmerglen-return-yes { background:linear-gradient(135deg,#ff8fc0,#ffd166); border:1px solid rgba(224,85,158,.7); color:#5a1638; }
      #grimmerglen-return-no { background:transparent; border:1px solid rgba(224,85,158,.4); color:#a9548a; }
      .utsu-card#grimmerglen-marietta-panel .dp-btn.no { color:#a9548a; border-color:rgba(224,85,158,.4); }
      #grimmerglen-marietta-panel { box-sizing:border-box; bottom:max(8px,calc(env(safe-area-inset-bottom,0px) + var(--grimmerglen-keyboard-inset,0px))); max-height:min(620px,calc(var(--grimmerglen-viewport-height,100dvh) - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px) - 16px)); overflow-x:hidden; overflow-y:auto; overscroll-behavior:contain; touch-action:pan-y; scrollbar-gutter:stable; -webkit-overflow-scrolling:touch; padding-bottom:max(12px,env(safe-area-inset-bottom,0px)); }
      #grimmerglen-marietta-panel .dp-btn { display:inline-flex; flex-direction:column; align-items:center; justify-content:center; gap:3px; min-height:44px; text-align:center; touch-action:manipulation; }
      #grimmerglen-marietta-panel .dp-btn:focus-visible { outline:3px solid rgba(216,93,154,.62); outline-offset:3px; }
      #grimmerglen-marietta-panel .mg-btn-en { display:block; }
      #grimmerglen-marietta-panel .mg-btn-jp { display:block; color:inherit; font-size:.82em; font-weight:400; letter-spacing:0; line-height:1.35; }
      #grimmerglen-marietta-panel .mg-btn-jp ruby { ruby-position:over; }
      #grimmerglen-marietta-panel .mg-btn-jp rt { font-size:.68em; color:#a07851; }
      #grimmerglen-marietta-panel .mg-guide-title{font-size:clamp(.72rem,1.7vw,.86rem);font-weight:800;letter-spacing:.16em;color:#9a7850;margin-bottom:4px;}
      #grimmerglen-marietta-panel .mg-character-name{font-size:clamp(1.15rem,2.8vw,1.45rem);font-weight:700;margin-bottom:4px;}
      #grimmerglen-marietta-panel .mg-character-name span{font-weight:400;color:#9a7850;}
      #grimmerglen-marietta-panel .mg-welcome-en{font-size:clamp(.98rem,2.3vw,1.16rem);font-weight:700;line-height:1.35;margin-bottom:3px;}
      #grimmerglen-marietta-panel .mg-welcome-jp{font-size:clamp(.78rem,1.9vw,.94rem);color:#7c5a38;line-height:1.55;margin-bottom:8px;}
      #grimmerglen-marietta-panel .mg-memory-lead{margin-top:10px!important;font-size:clamp(.94rem,2.1vw,1.08rem);font-weight:700;color:#a9548a!important;line-height:1.35;}
      #grimmerglen-profile-portal{position:absolute;left:${GRIMMERGLEN_PROFILE_PORTAL.x}px;top:${GRIMMERGLEN_PROFILE_PORTAL.y}px;z-index:15;display:none;place-items:center;width:var(--grimmerglen-profile-portal-size,70px);height:var(--grimmerglen-profile-portal-size,70px);transform:translate(-50%,-50%);border:2px solid rgba(255,159,194,.8);border-radius:50%;background:radial-gradient(circle at 38% 30%,#fff8fd 0%,#ffd1e8 42%,#d8c7ff 100%);color:#8f4c9f;text-decoration:none;box-shadow:0 0 12px rgba(255,159,194,.75),0 0 28px rgba(184,164,255,.58),inset 0 0 14px rgba(255,255,255,.92);cursor:pointer;touch-action:manipulation;transition:transform .18s ease,filter .18s ease,box-shadow .18s ease;}
      #grimmerglen-profile-portal.is-visible{display:grid;}
      #grimmerglen-profile-portal::before{content:'';position:absolute;inset:-9px;border:1px solid rgba(255,224,102,.42);border-radius:50%;box-shadow:0 0 17px rgba(255,224,102,.42);animation:grimmerglenProfilePortalPulse 2.5s ease-in-out infinite;}
      #grimmerglen-profile-portal span{position:relative;display:grid;place-items:center;color:#a24c9e;font:900 2rem/1 ui-rounded,'Avenir Next Rounded','Trebuchet MS',sans-serif;letter-spacing:-.08em;text-shadow:0 2px 0 #fff,0 0 9px rgba(255,255,255,.9);}
      #grimmerglen-profile-portal span::before{content:'✧';position:absolute;left:-22px;bottom:-13px;color:#fff;font-size:.7rem;line-height:1;text-shadow:0 0 8px #fff,0 0 12px #ffd166;}
      #grimmerglen-profile-portal span::after{content:'✦';position:absolute;top:-16px;right:-19px;color:#fff;font-size:.72rem;line-height:1;text-shadow:0 0 8px #fff,0 0 12px #ffd166;}
      #grimmerglen-profile-portal::after{content:'✦  ✧  ✦';position:absolute;left:0;right:0;bottom:7px;color:#fff;font-size:.58rem;letter-spacing:.28em;line-height:1;text-align:center;text-shadow:0 0 7px #fff,0 0 12px rgba(255,209,102,.9);pointer-events:none;}
      #grimmerglen-profile-portal:hover,#grimmerglen-profile-portal:focus-visible{transform:translate(-50%,-50%) scale(1.08);filter:saturate(1.12) brightness(1.05);box-shadow:0 0 16px rgba(255,159,194,.95),0 0 38px rgba(184,164,255,.8),inset 0 0 16px rgba(255,255,255,1);outline:none;}
      @keyframes grimmerglenProfilePortalPulse{0%,100%{transform:scale(.88);opacity:.58;}50%{transform:scale(1.08);opacity:1;}}
      @media(prefers-reduced-motion:reduce){#grimmerglen-profile-portal::before{animation:none;opacity:.8;}#grimmerglen-profile-portal{transition:none;}}
      /* Pass 3: short landscape phones need a contained reading surface, not
         a panel that pushes controls below the browser's visible edge. */
      @media (orientation:landscape) and (max-height:480px) {
        #grimmerglen-change-overlay,#grimmerglen-return-overlay{align-items:flex-start;padding-top:max(8px,env(safe-area-inset-top,0px));padding-bottom:max(8px,calc(env(safe-area-inset-bottom,0px) + var(--grimmerglen-keyboard-inset,0px)));}
        .grimmerglen-change-box{width:min(620px,calc(100% - 16px));max-height:calc(var(--grimmerglen-viewport-height,100dvh) - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px) - 16px);padding:18px 18px 16px;border-radius:20px;}
        .grimmerglen-change-stars{margin-bottom:4px;font-size:16px;}
        .grimmerglen-change-kicker{margin-bottom:4px;}
        .grimmerglen-change-box h2{margin-bottom:6px;font-size:clamp(1.25rem,3.4vw,1.7rem);}
        .grimmerglen-change-jp{margin-bottom:6px;line-height:1.45;}
        .grimmerglen-change-copy{margin:8px 0 2px;line-height:1.35;}
        .grimmerglen-change-box button{margin-top:8px;}
        .grimmerglen-return-box{width:min(620px,calc(100% - 16px));max-height:calc(var(--grimmerglen-viewport-height,100dvh) - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px) - 16px);padding:18px 18px 16px;}
        .grimmerglen-return-box .jp{margin-bottom:8px;}
        .grimmerglen-return-box p{margin-bottom:10px;line-height:1.45;}
        .grimmerglen-return-box p.jp-line{margin-top:-6px;}
        #grimmerglen-marietta-panel{max-height:calc(var(--grimmerglen-viewport-height,100dvh) - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px) - 8px);bottom:max(8px,calc(env(safe-area-inset-bottom,0px) + var(--grimmerglen-keyboard-inset,0px)));}
        #grimmerglen-marietta-panel .dp-inner{gap:10px;padding:8px 12px 10px;}
        #grimmerglen-marietta-panel .dp-portrait{width:48px;height:48px;}
        #grimmerglen-marietta-panel .dp-btns{gap:6px;margin-top:6px;}
        #grimmerglen-marietta-panel .dp-btn{padding:8px 10px;}
      }
    `;
    document.head.appendChild(style);
  }

  function tick(now) {
    rafHandle = null;
    if (pageHidden) return;
    if (staticFrameOverlayOpen()) worldPerf.pause();
    else updatePerfTier(now, !state.transitioning);
    const dt = Math.min(50, Math.max(8, now - (state.lastTickTime || now)));
    state.lastTickTime = now;
    state.speed = BASE_SPEED * (dt / TARGET_DT);
    const drifting = !state.transitioning && tickEntryDrift(now);
    if (!state.transitioning && !drifting && !state.inputLocked && !mariettaPanelOpen && !returnPortalOpen && !daydreamOpen) {
      handleMovement();
      const exit = getAvailableExit(now);
      if (exit) transitionTo(exit);
      checkReturnPortalProximity(now);
      if (DEV_MODE) updateDevReadout();
    }
    if (!staticFrameOverlayOpen() && worldPerf.shouldRender(now)) drawFrame(now);
    scheduleGrimmerglenFrame();
  }

  // Grimmerglen opens after the shared nine-game weekly gate. DEV_MODE / the
  // dev panel checkbox bypasses it for room and coordinate calibration.
  function worldGateOpen() {
    if (DEV_MODE || window.__devGrimmerglen) return true;
    return window.BoohaUnlockSystem &&
      typeof BoohaUnlockSystem.isGrimmerglenUnlocked === 'function'
      ? BoohaUnlockSystem.isGrimmerglenUnlocked()
      : false;
  }

  function showLockedWorld() {
    const style = document.createElement('style');
    style.textContent = `
      html,body{margin:0;min-height:100%;background:#fff3f8;color:#7a1f4b;}
      body{display:grid;place-items:center;font-family:Georgia,'Times New Roman',serif;}
      .grimmerglen-lock{box-sizing:border-box;width:min(460px,calc(100% - 36px));padding:28px 26px 30px;border:1px solid rgba(255,150,190,.55);border-radius:18px;background:linear-gradient(155deg,rgba(255,244,249,.97),rgba(255,228,239,.98));box-shadow:0 24px 70px rgba(224,85,158,.18),0 0 55px rgba(255,150,190,.28),inset 0 0 70px rgba(255,255,255,.65);text-align:center;}
      .grimmerglen-lock img{display:block;width:min(150px,38vw);height:auto;max-height:180px;object-fit:contain;margin:0 auto 10px;filter:drop-shadow(0 0 18px rgba(255,150,190,.35));}
      .grimmerglen-lock h1{margin:6px 0 3px;font-size:clamp(1.25rem,5vw,1.8rem);font-weight:400;letter-spacing:.08em;text-transform:uppercase;color:#a9548a;}
      .grimmerglen-lock .jp{margin:0;color:#c07aa3;font-size:.88rem;letter-spacing:.12em;}
      .grimmerglen-lock p{margin:20px auto 0;max-width:31em;color:#8a3d68;font-size:.94rem;line-height:1.7;}
      .grimmerglen-lock p small{display:block;margin-top:8px;color:#b06a94;font-size:.86em;}
      .grimmerglen-lock p.jp-line{margin-top:6px;color:#b06a94;font-size:.86em;letter-spacing:0;}
      .grimmerglen-lock a{display:inline-block;margin-top:22px;padding:9px 16px;border:1px solid rgba(224,85,158,.5);border-radius:999px;color:#7a1f4b;text-decoration:none;font-size:.78rem;letter-spacing:.05em;background:rgba(255,150,190,.14);}
      .grimmerglen-lock a:hover,.grimmerglen-lock a:focus-visible{background:rgba(255,150,190,.26);outline:none;}
      .grimmerglen-lock a small{display:block;margin-top:2px;color:#b06a94;font-size:.9em;}
    `;
    document.head.appendChild(style);
    document.body.innerHTML = `<main class="grimmerglen-lock" aria-labelledby="grimmerglen-lock-title"><img src="assets/img/grimmerglen/marietta/marietta_idle.webp" alt="Marietta"><h1 id="grimmerglen-lock-title">This world is locked</h1><p class="jp">この世界は封印されています</p><p>Something dreamy waits beyond this path.<small>Complete nine lessons in one path this week before it will open to you.</small></p><p class="jp-line">この<ruby>道<rt>みち</rt></ruby>の<ruby>先<rt>さき</rt></ruby>で、<ruby>夢<rt>ゆめ</rt></ruby>のような<ruby>何<rt>なに</rt></ruby>かが<ruby>待<rt>ま</rt></ruby>っている。<br><small>今週、ひとつの道で九つの学びを終えよ。それまで、ここは開かない。</small></p><a href="karasuki.html">Return to Karasuki<small>カラスキーに<ruby>戻<rt>もど</rt></ruby>る</small></a></main>`;
  }

  function init() {
    // Entering any world ends a profile round trip (js/core/world-return.js).
    try { window.BoohaWorldReturn?.clear(); } catch (_) {}
    if (!worldGateOpen()) {
      showLockedWorld();
      return;
    }
    applyBoohaSkin();
    // The weekly quest is the source of truth for the live entry lock. Keep
    // both runtime flags in sync before the room/transform path starts so a
    // reload in room_01 does not require Marietta's Help button again.
    const weekly = readGrimmerglenWeekly();
    state.helpAccepted = weekly.memoryQuestAccepted === true;
    state.navigationUnlocked = state.helpAccepted;
    injectStyles();
    buildApp();
    fitStage();
    resizeCanvas();
    bindGrimmerglenViewportMetrics();
    if (state.spawnId === 'fromKarasuki') markGrimmerglenGardenVisited();
    setRoom(state.roomId, state.spawnId, null);
    bindInput();
    ['guide/change', 'guide/bye'].forEach(clip => window.GrimmerglenSound?.fetch(clip));
    worldInitialized = true;
    worldPerf.enableOverlay(() => ({
      dpr: Math.min(perfTier === 'low' ? 1 : (TOUCH_DEVICE ? 1.5 : 2), Math.max(1, window.devicePixelRatio || 1)),
      loadedRoomImageCount: imageCache.size,
      loadedCharacterImageCount: 2,
      decodedImageMemoryBytes: 0,
      wandererCacheUsageBytes: 0,
      wandererCacheBudgetBytes: 0,
      roomLoadDecodeMs: 0,
      activeAudioBufferCount: 0,
      serviceWorkerCacheVersion: 'booha-assets-2026-580',
      averageFps: worldPerf.metrics().averageFps,
    }));
    scheduleGrimmerglenFrame();
    const practice = DEV_MODE && params.get('daydream');      // ?dev=1&daydream=ticket&level=deep (or daydream=finale, maker, welcome): nothing is saved
    if (practice === 'maker') { openDaydreamMaker(null, GRIMMERGLEN_MEMORY_TIERS.includes(params.get('level')) ? params.get('level') : 'start'); return; }
    if (practice === 'finale') { playMariettaDaydream('ticket', 'start', true); return; }
    if (practice === 'welcome') { playMariettaDaydream('ticket', 'start', false, null, true); return; }
    if (practice) { playMariettaDaydream(practice, GRIMMERGLEN_MEMORY_TIERS.includes(params.get('level')) ? params.get('level') : 'start'); return; }
    triggerBoohaTransformIfNeeded();
  }

  document.addEventListener('visibilitychange', () => {
    pageHidden = document.hidden;
    if (pageHidden) {
      if (rafHandle) window.cancelAnimationFrame(rafHandle);
      rafHandle = null;
      worldPerf.pause();
      return;
    }
    state.lastTickTime = 0;
    scheduleGrimmerglenFrame();
  });

  if (window.BOOHA_READY) init();
  else document.addEventListener('booha:ready', init, { once: true });

  Object.defineProperty(window, 'b_grimmerglen', {
    value: () => {
      window.__devGrimmerglen = true;
      try { sessionStorage.setItem('booha_dev_session', '1'); } catch (_) {}
      if (!DEV_MODE) window.location.href = 'grimmerglen.html?dev=1';
    },
    writable: false,
    configurable: false,
    enumerable: false
  });
})();
