
(() => {
  const DATA = window.KARASUKI_DATA;
  if (!DATA || !DATA.rooms) { console.error("KARASUKI_DATA not found."); return; }

  /* ═══════════════════════════════════════════
     CONSTANTS
  ═══════════════════════════════════════════ */
  const WORLD_W         = 1536;
  const WORLD_H         = 1024;
  const GHOST_R         = 26;
  const GHOST_RADIUS    = 18;
  
  const IS_PHONE        = ('ontouchstart' in window || navigator.maxTouchPoints > 0) && window.innerWidth < 768;
  const BASE_SPEED      = IS_PHONE ? 8.0 : 5.5;
  
  const FADE_MS         = 600;
  const CLICK_STOP_DIST = 6;
  const HOVER_AMP       = 9;
  const HOVER_PERIOD    = 1500;
  const TRAIL_MAX       = 90;

  const TARGET_DT       = 1000 / 60;
  let   lastTickTime    = 0;
  let   SPEED           = BASE_SPEED;
  let   rafHandle       = null;
  let   pageHidden      = document.hidden;
  let   worldInitialized = false;
  const LOW_POWER_HINT  = Boolean(
    (typeof navigator !== 'undefined' && navigator.connection && navigator.connection.saveData)
    || (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  );
  let   perfTier        = LOW_POWER_HINT ? 'low' : 'high';
  let   shadowsEnabled  = perfTier !== 'low';
  const worldPerf = window.BoohaPerformance.create({
    name: 'Karasuki',
    lowPowerHint: LOW_POWER_HINT,
    onTierChange: tier => {
      perfTier = tier;
      shadowsEnabled = tier !== 'low';
      resizeCanvas();
    },
  });

  const PORTAL = { x: 357, y: 342, r: 40, href: "adventure-profile.html" };
  const PAGE_ID = 'karasuki';

  function isProfileEntry() {
    try { return new URLSearchParams(window.location.search).get('from') === 'profile'; }
    catch (_) { return false; }
  }

  function saveCurrentRoom() {
    try {
      const pageState = window.BoohaAdventure && BoohaAdventure.pageState;
      if (pageState && typeof pageState.setSpawnPoint === 'function') {
        pageState.setSpawnPoint({ roomId: state.roomId, spawnId: state.spawnId }, PAGE_ID);
      }
    } catch (_) {}
  }

  function restoreProfileRoom() {
    if (!isProfileEntry()) return;
    try {
      const pageState = window.BoohaAdventure && BoohaAdventure.pageState;
      const saved = pageState && typeof pageState.getSpawnPoint === 'function'
        ? pageState.getSpawnPoint(PAGE_ID)
        : null;
      if (saved && DATA.rooms[saved.roomId]) {
        state.roomId = saved.roomId;
        state.spawnId = saved.spawnId || 'default';
      }
    } catch (_) {}
  }

  const MAZE_EXIT = {
    roomId  : "room_03",
    x       : 754,
    y       : 663,
    r       : 44,
    mazeUrl : "maze.html",
    treeIX  : 500,   // the tree on the Maze's painting (KR_TREE in maze.html)
    treeIY  : 310,
  };

const HAPPY_HOUSE_PORTAL = {
    roomId  : "room_01",
    x       : 546,
    y       : 293,
    r       : 44,
    href    : "happy_house.html",
  };
 
  let happyHouseCooldownUntil = 0;

  
  const UTSUROBA_PORTAL = {
    roomId  : "room_15",
    x       : 381,
    y       : 264,
    r       : 48,
    href    : "utsuroba.html",
  };

  const MUENBA_PORTAL = {
    roomId  : "room_13",
    x       : 1182,
    y       : 305,
    r       : 44,
    href    : "muenba.html?from=karasuki",
  };

  // Grimmerglen is a live weekly output-world entrance. Its doorway fades to
  // black and plays the Grimmerglen intro on the first visit of the week.
  const GRIMMERGLEN_PORTAL = {
    roomId: "room_14",
    x     : 799,
    y     : 199,
    r     : 44,
    href  : "grimmerglen.html?from=karasuki",
  };

  const ARRIVAL_ARROW_DELAY_MS        = 2000;
  const ARRIVAL_ARROW_BACK_MULTIPLIER = 3;
  const TRANSITION_COOLDOWN_MS        = 1400;
  const ARROW_MOVE_THRESHOLD          = 30;
  const PORTAL_TRIGGER_R              = 36;

  const POPUP_COOLDOWN_MS  = 900;
  
  const TAP_COOLDOWN_MS        = 180;   // base cooldown after any movement tap
  const TAP_NEAR_COOLDOWN_MS   = 600;   // longer cooldown if tap is near last tap
  const TAP_NEAR_DIST          = 60;    // distance threshold for "near last tap"
  const TAP_MIN_DIST           = 30;    // ignore taps too close to ghost   
  
  let   bonusPopCooldownUntil       = 0;
  let   wandererPopCooldownUntil    = 0;
  let   utsurobaCooldownUntil       = 0;
  let   muenbaCooldownUntil         = 0;
  let   muenbaPopOverlay             = null;
  let   grimmerglenCooldownUntil    = 0;
  let   grimmerglenPopOverlay       = null;
  let   observerPopCooldownUntil    = 0;

  /* ═══════════════════════════════════════════
     DEV MODE
  ═══════════════════════════════════════════ */

  const MONTH_COLORS = window.BoohaSkins.MONTH_COLORS;

  function monthPrimary(w)   { return window.BoohaSkins.monthColorsForWeek(w)[0]; }
  function monthSecondary(w) { return window.BoohaSkins.monthColorsForWeek(w)[1]; }

  function roomColorPair(roomId) {
    const n = parseInt((roomId || "room_01").replace(/\D/g,""), 10) || 1;
    return MONTH_COLORS[(n - 1) % MONTH_COLORS.length];
  }

  // CALENDAR is loaded before this file. Use its numeric academic week for
  // seeded orb placement so layouts can change intentionally by curriculum
  // week instead of silently falling back to week 1.
  function academicWeek() {
    try {
      const cw = window.CALENDAR.getCurrentCurriculumWeek();
      const w  = window.CALENDAR.getAcademicWeekNumber(cw);
      if (Number.isInteger(w) && w >= 1) return w;
    } catch (e) {
      console.error('[Karasuki] Week resolution failed:', e);
    }
    return 1;
  }
  const boohaWeek = academicWeek();
  const primary   = monthPrimary(boohaWeek);
  const secondary = monthSecondary(boohaWeek);

  const NPP_RADIUS = 40;

  const NPP = {
    room_01: [
      { dir: "right", x: 1199, y: 638,  to: "room_02", spawn: "fromLeft"  },
      { dir: "up",    x: 1035, y: 339,  to: "room_06", spawn: "fromDown"  }
    ],
    room_02: [
      { dir: "left",  x: 439,  y: 473,  to: "room_01", spawn: "fromRight" },
      { dir: "right", x: 1133, y: 642,  to: "room_03", spawn: "fromLeft"  },
      { dir: "up",    x: 765,  y: 230,  to: "room_07", spawn: "fromDown"  }
    ],
    room_03: [
      { dir: "left",  x: 410,  y: 377,  to: "room_02", spawn: "fromRight" },
      { dir: "right", x: 1093, y: 371,  to: "room_04", spawn: "fromLeft"  },
      { dir: "up",    x: 785,  y: 270,  to: "room_08", spawn: "fromDown"  }
    ],
    room_04: [
      { dir: "left",  x: 382,  y: 606,  to: "room_03", spawn: "fromRight" },
      { dir: "right", x: 1146, y: 660,  to: "room_05", spawn: "fromLeft"  },
      { dir: "up",    x: 548,  y: 270,  to: "room_09", spawn: "fromDown"  }
    ],
    room_05: [
      { dir: "left",  x: 314,  y: 630,  to: "room_04", spawn: "fromRight" },
      { dir: "up",    x: 480,  y: 341,  to: "room_10", spawn: "fromDown"  }
    ],
    room_06: [
      { dir: "right", x: 1229, y: 652,  to: "room_07", spawn: "fromLeft"  },
      { dir: "up",    x: 1033, y: 314,  to: "room_11", spawn: "fromDown"  },
      { dir: "down",  x: 718,  y: 740,  to: "room_01", spawn: "fromUp"    }
    ],
    room_07: [
      { dir: "left",  x: 366,  y: 642,  to: "room_06", spawn: "fromRight" },
      { dir: "right", x: 1108, y: 611,  to: "room_08", spawn: "fromLeft"  },
      { dir: "up",    x: 561,  y: 300,  to: "room_12", spawn: "fromDown"  },
      { dir: "down",  x: 820,  y: 740,  to: "room_02", spawn: "fromUp"    }
    ],
    room_08: [
      { dir: "left",  x: 436,  y: 692,  to: "room_07", spawn: "fromRight" },
      { dir: "right", x: 1186, y: 585,  to: "room_09", spawn: "fromLeft"  },
      { dir: "up",    x: 963,  y: 298,  to: "room_13", spawn: "fromDown"  },
      { dir: "down",  x: 825,  y: 740,  to: "room_03", spawn: "fromUp"    }
    ],
    room_09: [
      { dir: "left",  x: 304,  y: 666,  to: "room_08", spawn: "fromRight" },
      { dir: "right", x: 1148, y: 493,  to: "room_10", spawn: "fromLeft"  },
      { dir: "up",    x: 465,  y: 318,  to: "room_14", spawn: "fromDown"  },
      { dir: "down",  x: 781,  y: 740,  to: "room_04", spawn: "fromUp"    }
    ],
    room_10: [
      { dir: "left",  x: 394,  y: 655,  to: "room_09", spawn: "fromRight" },
      { dir: "up",    x: 838,  y: 270,  to: "room_15", spawn: "fromDown"  },
      { dir: "down",  x: 776,  y: 740,  to: "room_05", spawn: "fromUp"    }
    ],
    room_11: [
      { dir: "right", x: 1167, y: 468,  to: "room_12", spawn: "fromLeft"  },
      { dir: "down",  x: 804,  y: 740,  to: "room_06", spawn: "fromUp"    }
    ],
    room_12: [
      { dir: "left",  x: 431,  y: 494,  to: "room_11", spawn: "fromRight" },
      { dir: "right", x: 1092, y: 642,  to: "room_13", spawn: "fromLeft"  },
      { dir: "down",  x: 733,  y: 740,  to: "room_07", spawn: "fromUp"    }
    ],
    room_13: [
      { dir: "left",  x: 361,  y: 564,  to: "room_12", spawn: "fromRight" },
      { dir: "right", x: 1192, y: 518,  to: "room_14", spawn: "fromLeft"  },
      { dir: "down",  x: 813,  y: 740,  to: "room_08", spawn: "fromUp"    }
    ],
    room_14: [
      { dir: "left",  x: 390,  y: 602,  to: "room_13", spawn: "fromRight" },
      { dir: "right", x: 1170, y: 684,  to: "room_15", spawn: "fromLeft"  },
      { dir: "down",  x: 758,  y: 740,  to: "room_09", spawn: "fromUp"    }
    ],
    room_15: [
      { dir: "left",  x: 407,  y: 645,  to: "room_14", spawn: "fromRight" },
      { dir: "down",  x: 717,  y: 740,  to: "room_10", spawn: "fromUp"    }
    ]
  };

  const DIR_ANGLE = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

  let arrivalArrowHiddenUntil     = 0;
  let arrivalArrowBackHiddenUntil = 0;

  /* ═══════════════════════════════════════════
     AUTO-DRIFT ON ROOM ENTRY
  ═══════════════════════════════════════════ */
  const DRIFT_CENTER_X    = WORLD_W / 2;
  const DRIFT_CENTER_Y    = WORLD_H / 2;
  const DRIFT_ARRIVE_DIST = 30;
  const DRIFT_LOCK_MAX_MS = 2200;

  const entryDrift = { active: false, lockUntil: 0 };

  function startEntryDrift() {
    entryDrift.active    = true;
    entryDrift.lockUntil = performance.now() + DRIFT_LOCK_MAX_MS;
    state.clickTarget    = null;  // drift drives itself via tickEntryDrift
    state.moving         = true;
  }

  function tickEntryDrift(now) {
    if (!entryDrift.active) return;
    if (now >= entryDrift.lockUntil) { entryDrift.active = false; state.clickTarget = null; state.moving = false; return; }
    const dx = DRIFT_CENTER_X - state.x, dy = DRIFT_CENTER_Y - state.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= DRIFT_ARRIVE_DIST) { entryDrift.active = false; state.clickTarget = null; state.moving = false; return; }
    // Bypass collision — direct lerp so frame-rate variance can't stall drift on Android
    const step = Math.min(dist, SPEED * 1.1);
    state.x += (dx / dist) * step;
    state.y += (dy / dist) * step;
    state.moving = true;
  }

  function isEntryDriftActive() { return entryDrift.active; }

  /* ═══════════════════════════════════════════
     ORB SYSTEM
  ═══════════════════════════════════════════ */
  const MEMORY_BOX_W       = 58;
  const MEMORY_BOX_H       = 43;
  const MEMORY_BOX_HIT_R   = 36;
  const MEMORY_BOX_GLOW    = 46;

  /* Each evidence pickup is a locked memory box, not another round orb.
     The motif tint keeps the story identity while the lid, clasp, and
     keyhole make it visually different from room-navigation arrows. */
  const ORB_MOTIF_COLORS = {
    lantern:    { glowRGBA: '255,240,180', coreHi: '#fffde0', coreMid: '#ffd966', coreLo: '#c8860a', shadow: '#ffd966' },
    candy:      { glowRGBA: '255,190,205', coreHi: '#fff0f4', coreMid: '#ff85a1', coreLo: '#c23a5e', shadow: '#ff85a1' },
    reflection: { glowRGBA: '190,235,255', coreHi: '#eafcff', coreMid: '#a8edff', coreLo: '#3b8fbf', shadow: '#a8edff' },
    window:     { glowRGBA: '180,255,230', coreHi: '#effff9', coreMid: '#8ff0d0', coreLo: '#2d9d82', shadow: '#8ff0d0' },
    /* Pass 9 (Blakesly + Patricia): kept deliberately apart from the hues
       above so neither reads as a recolor of an existing memory — thorn is
       a hot brick-red (sharp/guarded), ribbon a soft lavender-pink (warm,
       gentler than candy's brighter pink). */
    thorn:      { glowRGBA: '255,150,120', coreHi: '#ffe8e0', coreMid: '#d9503a', coreLo: '#6b1f10', shadow: '#d9503a' },
    ribbon:     { glowRGBA: '230,190,255', coreHi: '#fff5ff', coreMid: '#d9a8ff', coreLo: '#7a3fa0', shadow: '#d9a8ff' },
  };

  const ORB_MIN_FROM_CENTER   = 220;
  const ORB_MIN_FROM_WANDERER = 90;
  const ORB_MIN_FROM_TREE     = 80;
  const ORB_MIN_FROM_NPP      = 70;

  let orbPopCooldownUntil = 0;
  let weeklyOrbs  = [];

  function seededRng(seed) {
    let s = seed >>> 0;
    return function() {
      s ^= s << 13; s ^= s >> 17; s ^= s << 5;
      return ((s >>> 0) / 0xffffffff);
    };
  }

  function getWandererCoordsForRoom(roomId) {
    return WANDERER_DEFS_WEBP.filter(w => w.roomId === roomId).flatMap(w => {
      const original = { x: w.x, y: w.y };
      const alternate = WANDERER_MAP_POSES[w.frames[0]];
      return alternate ? [original, alternate] : [original];
    });
  }
  function getBonusTreeCoordsForRoom(roomId) {
    return BONUS_TREES.filter(t => t.roomId === roomId).map(t => ({ x: t.x, y: t.y }));
  }
  function getNppCoordsForRoom(roomId) {
    return (NPP[roomId] || []).map(n => ({ x: n.x, y: n.y }));
  }

  function isOrbPositionClear(x, y, roomId) {
    if (Math.hypot(x - DRIFT_CENTER_X, y - DRIFT_CENTER_Y) < ORB_MIN_FROM_CENTER) return false;
    for (const w of getWandererCoordsForRoom(roomId)) { if (Math.hypot(x - w.x, y - w.y) < ORB_MIN_FROM_WANDERER) return false; }
    for (const t of getBonusTreeCoordsForRoom(roomId)) { if (Math.hypot(x - t.x, y - t.y) < ORB_MIN_FROM_TREE) return false; }
    for (const n of getNppCoordsForRoom(roomId)) { if (Math.hypot(x - n.x, y - n.y) < ORB_MIN_FROM_NPP) return false; }
    if (x < 120 || x > WORLD_W - 120 || y < 150 || y > WORLD_H - 150) return false;
    return true;
  }

  function generateOrbPosition(roomId, rng) {
    const cx = WORLD_W / 2, cy = WORLD_H / 2;
    for (let attempt = 0; attempt < 30; attempt++) {
      const angle  = rng() * Math.PI * 2;
      const radius = 260 + rng() * 280;
      const x = Math.round(cx + Math.cos(angle) * radius);
      const y = Math.round(cy + Math.sin(angle) * radius * 0.65);
      if (isOrbPositionClear(x, y, roomId)) return { x, y };
    }
    const quadrants = [
      { x: cx - 360, y: cy - 200 }, { x: cx + 360, y: cy - 200 },
      { x: cx - 360, y: cy + 200 }, { x: cx + 360, y: cy + 200 },
      { x: cx,       y: cy - 280 }, { x: cx,       y: cy + 280 },
    ];
    for (const q of quadrants) {
      const x = Math.max(120, Math.min(WORLD_W - 120, Math.round(q.x)));
      const y = Math.max(150, Math.min(WORLD_H - 150, Math.round(q.y)));
      if (isOrbPositionClear(x, y, roomId)) return { x, y };
    }
    return { x: Math.round(cx + 300), y: Math.round(cy + 250) };
  }

  /* Oddities are earned elsewhere, but their physical home is Karasuki. A
     stable hash keeps a find in the same room after a reload, while the
     existing orb placement rules keep it away from doors and characters. */
  // Each oddity has its own drawn size (collectibles-data.js `size`, longest
  // side in world px). The tap target grows with it and never drops below 34.
  const ODDITY_DEFAULT_SIZE = 56;
  function odditySize(item) {
    const n = Number(item && item.size);
    return Number.isFinite(n) && n > 0 ? n : ODDITY_DEFAULT_SIZE;
  }
  function oddityHitRadius(item) {
    return Math.max(34, Math.round(odditySize(item) * 0.6));
  }

  /* oddity-placement:start
     The stage is scaled to COVER the screen, so edges are cropped: about 85
     world px off each side on a 4:3 iPad, about 158 off the top and bottom on
     a wide phone in landscape. A find must sit fully inside the part every
     landscape screen shows, with a margin, and clear of the top-left HUD
     (memory trail and clue panel). */
  const ODDITY_SAFE = { left: 126, right: 1410, top: 198, bottom: 826 };
  const ODDITY_HUD  = { right: 520, bottom: 330 };
  const ODDITY_PAD  = 8;   // bob, glow and the glint sparkle

  function oddityFits(x, y, size) {
    const half = size / 2 + ODDITY_PAD;
    if (x - half < ODDITY_SAFE.left || x + half > ODDITY_SAFE.right) return false;
    if (y - half < ODDITY_SAFE.top || y + half > ODDITY_SAFE.bottom) return false;
    if (x - half < ODDITY_HUD.right && y - half < ODDITY_HUD.bottom) return false;
    return true;
  }

  // Pure: picks a spot from the seed, trying rooms in a seeded order. isClear
  // is the room's own obstacle check (trees, doors, Wanderers, centre).
  function pickOddityPlacement(rooms, size, seed, index, used, isClear) {
    if (!rooms.length) return null;
    const start = seed % rooms.length;
    const rng = seededRng(seed ^ 0x9e3779b9);
    const half = size / 2 + ODDITY_PAD;
    const spanX = ODDITY_SAFE.right - ODDITY_SAFE.left - half * 2;
    const spanY = ODDITY_SAFE.bottom - ODDITY_SAFE.top - half * 2;
    const ok = (roomId, x, y) => oddityFits(x, y, size) && isClear(x, y, roomId)
      && !used.some(o => o.room === roomId && Math.hypot(x - o.x, y - o.y) < 150);
    for (let roomOffset = 0; roomOffset < rooms.length; roomOffset++) {
      const roomId = rooms[(start + roomOffset + index) % rooms.length];
      for (let attempt = 0; attempt < 40; attempt++) {
        const x = Math.round(ODDITY_SAFE.left + half + rng() * spanX);
        const y = Math.round(ODDITY_SAFE.top + half + rng() * spanY);
        if (ok(roomId, x, y)) return { room: roomId, x, y };
      }
      // Fallback: a coarse grid over the safe area, so a spot is always found.
      for (let gy = ODDITY_SAFE.top + half; gy <= ODDITY_SAFE.bottom - half; gy += 40) {
        for (let gx = ODDITY_SAFE.left + half; gx <= ODDITY_SAFE.right - half; gx += 40) {
          const x = Math.round(gx), y = Math.round(gy);
          if (ok(roomId, x, y)) return { room: roomId, x, y };
        }
      }
    }
    return null;
  }
  /* oddity-placement:end */
  let oddityFinds = [];
  let oddityClueEl = null;
  let oddityRevealOverlay = null;
  // Ambrose looks after the oddities: he is their icon and their keeper.
  const AMBROSE_ART = 'assets/img/oddities/ambrose-book-glasses.webp';

  function oddityHash(value) {
    let hash = 2166136261;
    for (const char of String(value)) {
      hash ^= char.charCodeAt(0);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function oddityPlacementFor(find, index, used) {
    const rooms = Object.keys(NPP).filter(roomId => DATA.rooms[roomId]);
    // earnedAt is unique to this student's draw, so classmates who drew the
    // same item still hunt in different spots. The spot is saved once placed.
    const seed = oddityHash(`${find.week}|${find.pool}|${find.item.id}|${find.record.earnedAt || 0}`);
    return pickOddityPlacement(rooms, odditySize(find.item), seed, index, used, isOrbPositionClear);
  }

  function refreshOddityFinds() {
    if (!window.BoohaCollectibleSystem || typeof BoohaCollectibleSystem.pendingFinds !== 'function') {
      oddityFinds = [];
      renderOddityClue();
      return;
    }
    const used = [];
    oddityFinds = BoohaCollectibleSystem.pendingFinds().map((find, index) => {
      const saved = find.record.room && Number.isFinite(Number(find.record.x)) && Number.isFinite(Number(find.record.y))
        ? { room: find.record.room, x: Number(find.record.x), y: Number(find.record.y) }
        : null;
      // A spot saved before the safe-area rule (or with an older, smaller
      // size) is moved once if it would be cut off; otherwise it never moves.
      const savedFits = saved && DATA.rooms[saved.room] && oddityFits(saved.x, saved.y, odditySize(find.item));
      let placement = savedFits ? saved : oddityPlacementFor(find, index, used);
      if (placement && !savedFits && BoohaCollectibleSystem.recordPlacement(find.item.id, placement, { replace: !!saved })) {
        find.record.room = placement.room;
        find.record.x = placement.x;
        find.record.y = placement.y;
      }
      if (!placement) return null;
      used.push(placement);
      const image = new Image();
      image.decoding = 'async';
      image.src = find.item.asset;
      return { ...find, roomId: placement.room, x: placement.x, y: placement.y, image, collected: false };
    }).filter(Boolean);
    renderOddityClue();
  }

  function currentOddities() {
    return oddityFinds.filter(find => find.roomId === state.roomId && !find.collected);
  }

  /* Players never see room numbers, so the clue gives a direction: the first
     exit on the shortest path through Karasuki's doors (NPP) to the find. */
  const ODDITY_DIRECTION = {
    right: { arrow: '→', en: 'Go right.', jp: 'みぎへ いこう。' },
    left:  { arrow: '←', en: 'Go left.',  jp: 'ひだりへ いこう。' },
    up:    { arrow: '↑', en: 'Go up.',    jp: 'うえへ いこう。' },
    down:  { arrow: '↓', en: 'Go down.',  jp: 'したへ いこう。' },
  };

  function oddityFirstStep(fromRoom, toRoom) {
    if (!fromRoom || !toRoom || fromRoom === toRoom) return null;
    const seen = new Set([fromRoom]);
    const queue = (NPP[fromRoom] || []).map(exit => ({ room: exit.to, first: exit.dir }));
    while (queue.length) {
      const { room, first } = queue.shift();
      if (room === toRoom) return first;
      if (seen.has(room)) continue;
      seen.add(room);
      (NPP[room] || []).forEach(exit => { if (!seen.has(exit.to)) queue.push({ room: exit.to, first }); });
    }
    return null;
  }

  function oddityClueText() {
    const next = oddityFinds.find(find => !find.collected);
    if (!next) return null;
    if (next.roomId === state.roomId) {
      return { here: true, arrow: '✦', en: 'It is in this room. Look for the glint.', jp: 'この へやに あるよ。ひかりを さがそう。' };
    }
    const dir = ODDITY_DIRECTION[oddityFirstStep(state.roomId, next.roomId)];
    return dir
      ? { here: false, arrow: dir.arrow, en: `Something strange is that way. ${dir.en}`, jp: `ふしぎな ものは あっちだよ。${dir.jp}` }
      : { here: false, arrow: '?', en: 'Something strange is somewhere in Karasuki.', jp: 'からすきの どこかに ふしぎな ものが あるよ。' };
  }

  function renderOddityClue() {
    if (!oddityClueEl) return;
    const clue = oddityClueText();
    if (!clue) {
      oddityClueEl.hidden = true;
      return;
    }
    oddityClueEl.hidden = false;
    oddityClueEl.innerHTML = `<span class="oddity-clue-en"><b class="oddity-clue-arrow" aria-hidden="true">${clue.arrow}</b> ${clue.en}</span><span class="oddity-clue-jp">${clue.jp}</span>`;
  }

  /* The clue popup: dark, odd, and it has to be closed. Shown once per visit
     to Karasuki while a find is waiting, at a quiet moment (no other dialog
     open), using the shared world-popup frame. */
  const ODDITY_THEME = {
    bg: 'linear-gradient(160deg,#07050b 0%,#120a18 60%,#050307 100%)',
    border: 'rgba(255,226,112,.38)',
    accent1: '#ffe270', accent2: '#8f6bd8',
    glow1: 'rgba(255,226,112,.18)', glow2: 'rgba(120,80,200,.22)',
    shadow: '0 0 0 1px rgba(255,226,112,.2),0 0 46px rgba(0,0,0,.9),0 0 80px rgba(120,80,200,.25),inset 0 0 60px rgba(0,0,0,.85)',
  };
  let oddityPopOverlay = null;
  let oddityPopShown = false;

  function anyDialogOpen() {
    return Array.from(document.querySelectorAll('[aria-modal="true"]'))
      .some(el => el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden');
  }

  function closeOddityPopup() {
    if (oddityPopOverlay) closeWpopOverlay(oddityPopOverlay, 400);
  }

  function openOddityPopup() {
    const clue = oddityClueText();
    if (!clue) return;
    if (!oddityPopOverlay) {
      oddityPopOverlay = document.createElement('div');
      oddityPopOverlay.id = 'oddity-pop-overlay';
      oddityPopOverlay.className = 'wpop-overlay';
      oddityPopOverlay.innerHTML = wpopMarkup('oddity-pop');
      document.body.appendChild(oddityPopOverlay);
    }
    wpopThemeBox('oddity-pop', ODDITY_THEME);
    wpopSetIconImage('oddity-pop', AMBROSE_ART, 'Ambrose', 'image-ambrose');
    wpopSetLock('oddity-pop', false);
    const count = oddityFinds.filter(find => !find.collected).length;
    wpopSetText(document.getElementById('oddity-pop-eyebrow-en'), 'SOMETHING STRANGE');
    wpopSetText(document.getElementById('oddity-pop-eyebrow-jp'), 'ふしぎな もの');
    wpopSetText(document.getElementById('oddity-pop-title-en'), '');
    wpopSetText(document.getElementById('oddity-pop-title-jp'), '');
    const bodyEn = document.getElementById('oddity-pop-body-en');
    const bodyJp = document.getElementById('oddity-pop-body-jp');
    bodyEn.style.color = '#f3e9c6';
    bodyJp.style.color = 'rgba(243,233,198,.7)';
    wpopSetText(bodyEn, `${count > 1 ? 'Things that do not belong here are' : 'Something that does not belong here is'} hiding in Karasuki.\n${clue.arrow} ${clue.en}`);
    wpopSetText(bodyJp, `からすきに ふしぎな ものが かくれているよ。\n${clue.arrow} ${clue.jp}`);
    wpopSetActions('oddity-pop', [
      { en: 'Close', jp: 'とじる', border: '1px solid rgba(255,226,112,.45)', color: '#ffe270', onClick: closeOddityPopup },
    ]);
    const closeX = document.getElementById('oddity-pop-close');
    if (closeX) closeX.onclick = closeOddityPopup;
    openWpopOverlay(oddityPopOverlay, 'rgba(0,0,0,.82)');
  }

  function maybeShowOddityPopup(tries = 0) {
    if (oddityPopShown || !oddityFinds.some(find => !find.collected)) return;
    // Held upright, the clue waits for as long as it takes to turn the device.
    if (turn && turn.isOpen()) { window.setTimeout(() => maybeShowOddityPopup(tries), 800); return; }
    if (anyDialogOpen()) {
      if (tries < 20) window.setTimeout(() => maybeShowOddityPopup(tries + 1), 1500);
      return;
    }
    oddityPopShown = true;
    openOddityPopup();
  }

  /* The pickup is the reveal (the earn toast never named the item): the
     oddity itself, big and glowing, its name, and its discovery line, in a
     popup that waits to be closed. Ambrose files it in the cabinet. */
  function closeOddityReveal() {
    if (oddityRevealOverlay) closeWpopOverlay(oddityRevealOverlay, 400);
  }
  function showOddityPickup(item, duplicate, copies) {
    const line = item.discovery || `You found ${item.name}.`;
    const lineJp = item.discoveryJp || '';
    const special = item.pool === 'special';
    if (!oddityRevealOverlay) {
      oddityRevealOverlay = document.createElement('div');
      oddityRevealOverlay.id = 'oddity-reveal-overlay';
      oddityRevealOverlay.className = 'wpop-overlay';
      oddityRevealOverlay.innerHTML = wpopMarkup('oddity-reveal');
      const actions = oddityRevealOverlay.querySelector('#oddity-reveal-actions');
      actions.insertAdjacentHTML('beforebegin', `<div class="oddity-reveal-note"><img src="${AMBROSE_ART}" alt="Ambrose" width="40" height="60"><span id="oddity-reveal-note-en"></span><span id="oddity-reveal-note-jp" class="oddity-pickup-jp"></span></div>`);
      document.body.appendChild(oddityRevealOverlay);
      oddityRevealOverlay.addEventListener('click', event => { if (event.target === oddityRevealOverlay) closeOddityReveal(); });
    }
    wpopThemeBox('oddity-reveal', special
      ? Object.assign({}, ODDITY_THEME, { accent2: '#ff7ad9', border: 'rgba(255,226,112,.6)' })
      : ODDITY_THEME);
    wpopSetIconImage('oddity-reveal', item.asset, item.name, 'image-oddity');
    const wrap = document.getElementById('oddity-reveal-icon-wrap');
    if (wrap) { wrap.classList.remove('arrive'); void wrap.offsetWidth; wrap.classList.add('arrive'); wrap.classList.toggle('special', special); }
    wpopSetLock('oddity-reveal', false);
    wpopSetText(document.getElementById('oddity-reveal-eyebrow-en'), duplicate ? 'ANOTHER ONE!' : (special ? 'SPECIAL ODDITY FOUND' : 'ODDITY FOUND'));
    wpopSetText(document.getElementById('oddity-reveal-eyebrow-jp'), duplicate ? 'もう ひとつ！' : (special ? 'とくべつな ふしぎな もの！' : 'ふしぎな もの みつけた！'));
    wpopSetText(document.getElementById('oddity-reveal-title-en'), item.name);
    wpopSetText(document.getElementById('oddity-reveal-title-jp'), item.nameJp || '');
    const bodyEn = document.getElementById('oddity-reveal-body-en');
    const bodyJp = document.getElementById('oddity-reveal-body-jp');
    bodyEn.style.color = '#f3e9c6';
    bodyJp.classList.add('oddity-pickup-jp');
    wpopSetText(bodyEn, duplicate ? `${line} Another one!` : line);
    wpopSetText(bodyJp, duplicate ? `${lineJp} もう ひとつ！`.trim() : lineJp);
    const n = Math.max(2, Number(copies) || 2);
    wpopSetText(document.getElementById('oddity-reveal-note-en'), duplicate ? `Ambrose adds it to your cabinet: ×${n}.` : 'Ambrose puts it in your Oddities Cabinet.');
    wpopSetText(document.getElementById('oddity-reveal-note-jp'), duplicate ? `キャビネットに ついか。これで ×${n}。` : 'ふしぎな もの キャビネットに はいったよ。');
    wpopSetActions('oddity-reveal', [
      { en: 'See my cabinet', jp: 'キャビネットを みる', border: '1px solid rgba(255,226,112,.45)', color: '#ffe270',
        onClick: () => { window.location.href = 'adventure-profile.html#adv-collectibles'; } },
      { en: 'Keep exploring', jp: 'たんけんを つづける', border: '1px solid rgba(243,233,198,.25)', color: '#f3e9c6', onClick: closeOddityReveal },
    ]);
    const closeX = document.getElementById('oddity-reveal-close');
    if (closeX) closeX.onclick = closeOddityReveal;
    openWpopOverlay(oddityRevealOverlay, 'rgba(0,0,0,.84)');
  }

  function drawOddities(now) {
    const finds = currentOddities();
    if (!finds.length) return;
    const sec = now / 1000;
    finds.forEach((find, index) => {
      const base = odditySize(find.item);
      const bob = Math.sin(sec * 1.5 + index * 1.7) * 3;
      const pulse = 0.5 + 0.5 * Math.sin(sec * 2.2 + index);
      const x = find.x;
      const y = find.y + bob;
      ctx.save();
      const glow = ctx.createRadialGradient(x, y, 0, x, y, base * 1.25 + pulse * 7);
      glow.addColorStop(0, 'rgba(255,226,112,.30)');
      glow.addColorStop(1, 'rgba(255,226,112,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, y, base * 1.25 + pulse * 7, 0, Math.PI * 2); ctx.fill();
      const image = find.image;
      if (image && image.complete && image.naturalWidth > 0) {
        const ratio = image.naturalWidth / image.naturalHeight;
        const w = ratio >= 1 ? base : base * ratio;
        const h = ratio >= 1 ? base / ratio : base;
        ctx.globalAlpha = 0.98;
        ctx.shadowBlur = shadowsEnabled ? 9 : 0;
        ctx.shadowColor = '#ffe270';
        ctx.drawImage(image, x - w / 2, y - h / 2, w, h);
      } else {
        ctx.fillStyle = '#ffe270';
        ctx.globalAlpha = 0.9;
        ctx.beginPath(); ctx.moveTo(x, y - 12); ctx.lineTo(x + 12, y); ctx.lineTo(x, y + 12); ctx.lineTo(x - 12, y); ctx.closePath(); ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#fff6bd';
      ctx.translate(x + base * 0.42, y - base * 0.46);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-2, -7, 4, 14); ctx.fillRect(-7, -2, 14, 4);
      ctx.restore();
    });
  }

  function clickCheckOddities(worldX, worldY) {
    for (const find of currentOddities()) {
      const radius = oddityHitRadius(find.item);
      if (Math.hypot(worldX - find.x, worldY - find.y) > radius) continue;
      const result = BoohaCollectibleSystem.collect(find.item.id);
      if (!result || result.saveFailed) return true;
      find.collected = true;
      playCollectChime();
      showOddityPickup(find.item, !!result.duplicate, result.copies);
      renderOddityClue();
      return true;
    }
    return false;
  }

  // The clue must match the reading level the quest was accepted at.
  function getQuestEpisode(quest) {
    return quest && quest.episodeId && window.UTSUROBA_EPISODES_RESOLVE
      ? window.UTSUROBA_EPISODES_RESOLVE(quest.episodeId, quest.readingDifficulty) || null : null;
  }

  function buildWeeklyOrbs() {
    const quest = loadDrifterQuest();
    const scope = clueQuestScope(quest);
    if (!scope) return [];
    const memIdx    = scope.memIdx;
    const drifterId = scope.active;
    const correctMemoryId = `${drifterId}_a${String(memIdx).padStart(2, '0')}`;

    /* Pass 3: an episode with a trail gets one authored evidence box at a
       time. The next room is earned by reading the current fragment, not by
       sweeping Karasuki for an invisible random target. */
    const episode = getQuestEpisode(quest);
    if (quest && quest.active === drifterId && episode && Array.isArray(episode.trail) && episode.trail.length) {
      const trailIndex = scope.trailIndex;
      const entry = episode.trail[trailIndex];
      if (!entry) return [];
      // Two boxes: this clue and a false memory (js/karasuki-clue.js). The deal
      // holds through a reload and changes when a false one was taken.
      const others = window.UTSUROBA_DATA.drifters.map(d => ({ drifterId: d.id, trail: window.UTSUROBA_EPISODES_RESOLVE(d.episodeId, quest.readingDifficulty)?.trail }));
      const taken = scope.falseTaken;
      const seed = academicWeek() * 7919 + others.findIndex(o => o.drifterId === drifterId) * 613 + trailIndex * 97 + 5;
      const rngFrom = n => { const rng = seededRng(n); for (let i = 0; i < 8; i++) rng(); return rng; };   // small seeds start out alike
      const wrong = window.KarasukiClue.falseClue(others, drifterId, trailIndex, rngFrom(seed)(), taken);
      const deal = rngFrom(seed + taken * 31);
      // Inside what every screen shows, clear of the trail card, and apart.
      const place = from => {
        let spot = null;
        for (let i = 0; i < 60; i++) {
          spot = generateOrbPosition(entry.roomId, deal);
          if (spot.y > ODDITY_SAFE.top + 20 && spot.y < ODDITY_SAFE.bottom - 20 && !(spot.x < ODDITY_HUD.right && spot.y < ODDITY_HUD.bottom)
            && (!from || Math.hypot(spot.x - from.x, spot.y - from.y) >= 220)) break;
        }
        return spot;
      };
      const pos = Number.isFinite(entry.x) && Number.isFinite(entry.y) ? { x: entry.x, y: entry.y } : place(null);
      const away = place(pos);
      // Carry the episode's motif onto the box so drawOrbs() can tint it.
      const motif = (episode.worldEcho && ORB_MOTIF_COLORS[episode.worldEcho.motif])
        ? episode.worldEcho.motif : 'lantern';
      const orbs = [{
        memoryId: entry.id,
        questScope: scope,
        finalMemoryId: correctMemoryId,
        trailId: entry.id,
        trailIndex,
        trailEntry: entry,
        roomId: entry.roomId,
        x: pos.x,
        y: pos.y,
        collected: false,
        isCorrect: true,
        isTrail: true,
        motif,
      }];
      if (wrong) orbs.push({ ...orbs[0], memoryId: `${entry.id}_false`, trailEntry: wrong.entry, falseFrom: wrong.from, x: away.x, y: away.y, isCorrect: false });
      return orbs;
    }

    return [];
  }

  // Routed through BoohaSaveFile. Utsuroba writes the quest to the scoped
  // save, so reading the bare key here meant Karasuki never saw an accepted
  // quest and no orbs ever spawned.
  //
  // Cached: loadDrifterQuest() is called from getOrbsForRoom(), which runs
  // inside drawOrbs() every frame. An uncached read is a full localStorage
  // read + JSON.parse + schema migration at 60fps.
  let _questCache = null, _questCacheAt = 0;
  const QUEST_CACHE_MS = 500;

  function invalidateQuestCache() { _questCacheAt = 0; }

  function weeklyUtsurobaState(data) {
    if (!data.weekly || typeof data.weekly !== 'object' || Array.isArray(data.weekly)) data.weekly = {};
    if (!data.weekly.worlds || typeof data.weekly.worlds !== 'object' || Array.isArray(data.weekly.worlds)) data.weekly.worlds = {};
    if (!data.weekly.worlds.utsuroba || typeof data.weekly.worlds.utsuroba !== 'object' || Array.isArray(data.weekly.worlds.utsuroba)) data.weekly.worlds.utsuroba = {};
    if ((data.weekly.worlds.utsuroba.drifterQuest === undefined || data.weekly.worlds.utsuroba.drifterQuest === null) && data.weekly.drifterQuest) {
      data.weekly.worlds.utsuroba.drifterQuest = data.weekly.drifterQuest || null;
    }
    return data.weekly.worlds.utsuroba;
  }

  function weeklyAkiyaState(data) {
    if (!data.weekly || typeof data.weekly !== 'object' || Array.isArray(data.weekly)) data.weekly = {};
    if (!data.weekly.worlds || typeof data.weekly.worlds !== 'object' || Array.isArray(data.weekly.worlds)) data.weekly.worlds = {};
    if (!data.weekly.worlds.akiya || typeof data.weekly.worlds.akiya !== 'object' || Array.isArray(data.weekly.worlds.akiya)) data.weekly.worlds.akiya = {};
    const akiya = data.weekly.worlds.akiya;
    const charges = Number(akiya.flashlightCharges);
    akiya.flashlightCharges = Number.isFinite(charges) ? Math.max(0, Math.min(MAX_FLASHLIGHT_CHARGES, Math.floor(charges))) : 0;
    akiya.nuppiChargeClaimed = akiya.nuppiChargeClaimed === true;
    return akiya;
  }

  function refreshNuppiChargeState() {
    try {
      const data = BoohaAdventure?.save?.load?.();
      const akiya = data ? weeklyAkiyaState(data) : null;
      nuppiChargeClaimable = Boolean(akiya && !akiya.nuppiChargeClaimed && akiya.flashlightCharges < MAX_FLASHLIGHT_CHARGES);
    } catch (_) {
      nuppiChargeClaimable = false;
    }
  }

  function updateNuppiFlashlightUi(statusOverride = '') {
    const status = document.getElementById('nuppi-flashlight-status');
    const button = document.getElementById('nuppi-flashlight-button');
    if (!status || !button) return;
    try {
      const data = BoohaAdventure?.save?.load?.();
      const akiya = data ? weeklyAkiyaState(data) : null;
      if (statusOverride) status.textContent = statusOverride;
      else if (!akiya) status.textContent = 'The charge is waiting somewhere in the house.';
      else if (akiya.nuppiChargeClaimed) status.textContent = 'Nuppi has already given Booha this week\'s charges.';
      else if (akiya.flashlightCharges >= MAX_FLASHLIGHT_CHARGES) status.textContent = 'Booha\'s charge pouch is full.';
      else status.textContent = `Nuppi can give Booha ${NUPPI_FLASHLIGHT_REWARD} charges for the Akiya.`;
      button.disabled = Boolean(akiya?.nuppiChargeClaimed || akiya?.flashlightCharges >= MAX_FLASHLIGHT_CHARGES);
      button.textContent = akiya?.nuppiChargeClaimed ? 'CHARGES RECEIVED' : `TAKE ${NUPPI_FLASHLIGHT_REWARD} FLASHLIGHT CHARGES`;
      nuppiChargeClaimable = Boolean(akiya && !akiya.nuppiChargeClaimed && akiya.flashlightCharges < MAX_FLASHLIGHT_CHARGES);
    } catch (_) {
      status.textContent = statusOverride || 'The charge is waiting somewhere in the house.';
      button.disabled = false;
    }
  }

  function claimNuppiFlashlightCharge() {
    const status = document.getElementById('nuppi-flashlight-status');
    const button = document.getElementById('nuppi-flashlight-button');
    try {
      if (!BoohaAdventure?.save) return;
      const data = BoohaAdventure.save.load();
      const akiya = weeklyAkiyaState(data);
      if (akiya.nuppiChargeClaimed) {
        updateNuppiFlashlightUi('Nuppi has already given Booha this week\'s charge.');
        return;
      }
      if (akiya.flashlightCharges >= MAX_FLASHLIGHT_CHARGES) {
        updateNuppiFlashlightUi('Booha\'s charge pouch is full.');
        return;
      }
      const previousCharges = akiya.flashlightCharges;
      akiya.flashlightCharges = Math.min(MAX_FLASHLIGHT_CHARGES, akiya.flashlightCharges + NUPPI_FLASHLIGHT_REWARD);
      akiya.nuppiChargeClaimed = true;
      if (!BoohaAdventure.save.save(data)) {
        akiya.flashlightCharges = previousCharges;
        akiya.nuppiChargeClaimed = false;
        updateNuppiFlashlightUi('Nuppi could not pass the charge right now.');
        return;
      }
      if (window.BoohaSync) BoohaSync.checkpoint('adventure');
      updateNuppiFlashlightUi(`${akiya.flashlightCharges - previousCharges} flashlight charges are tucked into Booha\'s light.`);
      if (window.UtsuSfx && typeof window.UtsuSfx.buttonPress === 'function') window.UtsuSfx.buttonPress();
    } catch (_) {
      if (status) status.textContent = 'Nuppi could not pass the charge right now.';
      if (button) button.disabled = false;
    }
  }

  // Bind each dealt box to the student, occurrence, quest, and exact trail step.
  function clueQuestScope(quest) {
    const week = wandererWeekKey();
    const student = window.BoohaSaveFile?.key?.();
    if (!week || !student || !quest?.active || quest.state !== 'accepted' ||
        (quest.weekKey && quest.weekKey !== week)) return null;
    return {
      week, student, active: quest.active, questId: quest.questId, memIdx: quest.memIdx ?? 1,
      episodeId: quest.episodeId, difficulty: quest.readingDifficulty,
      trailIndex: Number.isInteger(quest.trailIndex) ? quest.trailIndex : 0,
      falseTaken: Number(quest.falseTaken) || 0,
    };
  }

  function isCurrentClue(orb, data, sameDeal = true) {
    const expected = orb?.questScope;
    if (!expected || !data) return false;
    const quest = weeklyUtsurobaState(data).drifterQuest;
    const actual = clueQuestScope(quest);
    if (!actual ||
        expected.student !== actual.student || expected.week !== actual.week ||
        expected.active !== actual.active || expected.questId !== actual.questId || expected.memIdx !== actual.memIdx ||
        expected.episodeId !== actual.episodeId || expected.difficulty !== actual.difficulty ||
        expected.trailIndex !== actual.trailIndex || orb.trailIndex !== actual.trailIndex ||
        (sameDeal && expected.falseTaken !== actual.falseTaken)) return false;
    return getQuestEpisode(quest)?.trail?.[actual.trailIndex]?.id === orb.trailId;
  }

  function loadDrifterQuest() {
    const now = performance.now();
    if (_questCacheAt && (now - _questCacheAt) < QUEST_CACHE_MS) return _questCache;
    try {
      const data = (window.BoohaAdventure && BoohaAdventure.save)
        ? BoohaAdventure.save.load()
        : null;
      const quest = data ? weeklyUtsurobaState(data).drifterQuest : null;
      const week = wandererWeekKey();
      _questCache = quest?.active && week && (!quest.weekKey || quest.weekKey === week) ? quest : null;
      _questCacheAt = now;
      return _questCache;
    } catch (e) {
      console.error('[Karasuki] Quest read failed:', e);
      return null;
    }
  }

  function saveDrifterQuest(orb, makePatch) {
    try {
      if (!window.BoohaAdventure || !BoohaAdventure.save) {
        console.error('[Karasuki] Save system unavailable.');
        return false;
      }
      const data = BoohaAdventure.save.load();
      if (!isCurrentClue(orb, data)) return false;
      const quest = weeklyUtsurobaState(data).drifterQuest;
      Object.assign(quest, makePatch(quest));
      if (!quest.weekKey) quest.weekKey = orb.questScope.week;
      delete data.weekly.drifterQuest;
      const ok = BoohaAdventure.save.save(data);
      invalidateQuestCache();
      if (!ok) console.error('[Karasuki] Quest write blocked.');
      if (ok && window.BoohaSync) { try { BoohaSync.checkpoint('adventure'); } catch (_) {} }
      return ok;
    } catch (e) {
      console.error('[Karasuki] Quest write failed:', e);
      return false;
    }
  }

  function refreshMemoryTrail() {
    invalidateQuestCache();
    weeklyOrbs = buildWeeklyOrbs();
    updateTrailHud();
    renderEchoesTracker();
  }

  function refreshMemoryTrailOnReturn() {
    if (clue) clue.closeIfStale();
    lastTrailStep = null;
    lastLitEchoIds = null;
    refreshMemoryTrail();
  }

  function clueSaveFailed() {
    refreshMemoryTrail();
    showToast('Clue could not be saved. Try again. / ほぞんできませんでした。');
  }

  function initOrbs() {
    weeklyOrbs = buildWeeklyOrbs();
    if (window.UTSUROBA_EPISODES_READY) {
      window.UTSUROBA_EPISODES_READY.then(refreshMemoryTrail).catch(() => {});
    }
  }

  /* Persistent "Three Echoes" tracker — display-only mirror of
     Utsuroba's tracker. The required episode IDs come from the shared
     episode index loaded on this page, so adding a convergence memory
     does not require editing Karasuki's runtime code too.
     Round 2 Pass 2: rebuilt on the shared .utsu-hud-chip shape/layout
     from js/utsu-card.js (same "food label" fix as Utsuroba's own
     tracker and the Memory Trail hint below) — dropped the separate
     ECHO_STYLE_FOR gradient table since .utsu-hud-chip-dot.motif-*.is-lit
     already provides the same per-motif glow, one definition instead
     of two. */
  const ECHO_ICON_FOR = { lantern: '✦', candy: '●', reflection: '◈', window: '▱' };
  let echoesTrackerEl = null;
  // Round 2 Pass 16: see the matching comment in utsuroba.js's own
  // renderEchoesTracker() — null until the first render, so the tracker
  // never plays the "just lit" flourish for state it merely loaded.
  let lastLitEchoIds = null;

  function injectEchoesTracker() {
    if (echoesTrackerEl) return;
    echoesTrackerEl = document.createElement('div');
    echoesTrackerEl.id = 'karasuki-echoes-tracker';
    echoesTrackerEl.className = 'utsu-hud-chip is-right is-passive';
    echoesTrackerEl.style.display = 'none';
    document.body.appendChild(echoesTrackerEl);
  }

  function renderEchoesTracker() {
    if (!echoesTrackerEl || !window.UTSUROBA_EPISODES) return;
    const episodes = window.UTSUROBA_EPISODES;
    const convergenceEpisodeIds = Array.isArray(window.UTSUROBA_CONVERGENCE_EPISODE_IDS)
      ? window.UTSUROBA_CONVERGENCE_EPISODE_IDS : [];
    if (!convergenceEpisodeIds.length) { echoesTrackerEl.style.display = 'none'; return; }
    let data = null;
    try {
      data = (window.BoohaAdventure && BoohaAdventure.save) ? BoohaAdventure.save.load() : null;
    } catch (_) {}
    const mode = ['start', 'fresh', 'deep'].includes(window.UTSUROBA_READING_DIFFICULTY?.())
      ? window.UTSUROBA_READING_DIFFICULTY() : 'start';
    const weeklyDrifters = data?.weekly?.worlds?.utsuroba?.drifters || {};
    const nextLitEchoIds = new Set();
    const dots = convergenceEpisodeIds.map(episodeId => {
      const episode = episodes[episodeId];
      const motif = episode?.worldEcho?.motif && ECHO_ICON_FOR[episode.worldEcho.motif] ? episode.worldEcho.motif : 'lantern';
      const drifter = window.UTSUROBA_DATA?.drifters?.find(item => item.episodeId === episodeId);
      const weekly = drifter ? weeklyDrifters[drifter.id] : null;
      const isLit = weekly?.statusByMode?.[mode] === 'complete'
        || (Array.isArray(weekly?.completedModes?.[mode]) && weekly.completedModes[mode].length > 0);
      if (isLit) nextLitEchoIds.add(episodeId);
      const justLit = isLit && lastLitEchoIds && !lastLitEchoIds.has(episodeId);
      return `<span class="utsu-hud-chip-dot motif-${motif}${isLit ? ' is-lit' : ''}${justLit ? ' is-just-lit' : ''}"><span aria-hidden="true">${ECHO_ICON_FOR[motif]}</span></span>`;
    }).join('');
    lastLitEchoIds = nextLitEchoIds;
    echoesTrackerEl.style.display = 'flex';
    echoesTrackerEl.innerHTML = `<div class="utsu-hud-chip-dots">${dots}</div><div class="utsu-hud-chip-text"><span class="utsu-hud-chip-primary">Three Echoes</span><span class="utsu-hud-chip-secondary">三つの残響</span></div>`;
  }

  function getOrbsForRoom(roomId) {
    const quest = loadDrifterQuest();
    if (!quest || quest.state !== 'accepted') return [];
    return weeklyOrbs.filter(o => o.roomId === roomId && !o.collected);
  }

  function clickCheckOrbs(worldX, worldY) {
    if (performance.now() < orbPopCooldownUntil) return false;
    if (isEntryDriftActive()) return false;
    const orbs = getOrbsForRoom(state.roomId);
    for (const orb of orbs) {
      if (Math.hypot(worldX - orb.x, worldY - orb.y) <= MEMORY_BOX_HIT_R) { openOrbPanel(orb); return true; }
    }
    return false;
  }

  function drawOrbs(now) {
    const orbs = getOrbsForRoom(state.roomId);
    if (!orbs.length) return;
    drawOrbTrail(now, orbs);
    const sec = now / 1000;
    orbs.forEach((orb, i) => {
      const colors = ORB_MOTIF_COLORS[orb.motif] || ORB_MOTIF_COLORS.lantern;
      const pulse  = 0.5 + 0.5 * Math.sin(sec * 1.8 + i * 1.1);
      const pulse2 = 0.5 + 0.5 * Math.sin(sec * 2.6 + i * 0.7);
      const bob    = Math.sin(sec * 1.4 + i * 0.9) * 5;
      const ox = orb.x, oy = orb.y + bob;
      ctx.save();
      const boxW = MEMORY_BOX_W + pulse * 2;
      const boxH = MEMORY_BOX_H + pulse * 1.5;
      const left = ox - boxW / 2, top = oy - boxH / 2;
      const glowCx = ox, glowCy = oy + boxH * 0.1;

      /* A soft motif-tinted glow keeps the chest legible against dark
         rooms. Was a flat, solid-color ellipse with shadowBlur softening
         only its rim — at a glance that reads as a plain translucent
         disc/circle behind the chest (flagged directly: "odd circle
         around it"), not a glow. A true radial gradient fading to
         transparent reads as a glow because it actually has no edge. */
      const glowR = Math.max(boxW, boxH) * 0.95 + pulse2 * 7;
      const glow = ctx.createRadialGradient(glowCx, glowCy, 0, glowCx, glowCy, glowR);
      glow.addColorStop(0,    `rgba(${colors.glowRGBA},${(0.30 + pulse * 0.16).toFixed(3)})`);
      glow.addColorStop(0.55, `rgba(${colors.glowRGBA},${(0.12 + pulse * 0.06).toFixed(3)})`);
      glow.addColorStop(1,    'transparent');
      ctx.globalAlpha = 1;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(glowCx, glowCy, glowR, 0, Math.PI * 2);
      ctx.fill();

      /* A couple of small twinkling sparkles — cheap (plain filled dots,
         no per-sparkle gradient) rather than a second glow layer, same
         cost discipline as the orb trail dots below. */
      for (let s = 0; s < 2; s++) {
        const sAngle = sec * (s === 0 ? 1.3 : -1.7) + s * Math.PI;
        const sR = boxW * (0.42 + s * 0.12);
        const sx = glowCx + Math.cos(sAngle) * sR;
        const sy = glowCy + Math.sin(sAngle) * sR * 0.7;
        const twinkle = 0.5 + 0.5 * Math.sin(sec * 3.4 + i * 2 + s * 2.6);
        ctx.globalAlpha = twinkle * 0.85;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(sx, sy, 1.1 + twinkle * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }

      /* Round 2 Pass 16 ("razzle-dazzle"): slow-rising embers on top of
         the twinkle dots above — those twinkle in a fixed orbit near the
         box, these actually drift up and away before fading, so an
         uncollected box reads as "quietly alive" instead of just lit.
         Looped via a sawtooth on `sec` (no per-particle state to track)
         — same cost discipline as everything else here: plain filled
         dots, no extra gradients. */
      for (let e = 0; e < 2; e++) {
        const period = 2.6 + e * 0.5;
        const t = (((sec * 0.6) + i * 0.37 + e * 1.3) % period) / period;
        const emberX = glowCx + Math.sin(sec * 0.8 + i + e * 2) * (boxW * 0.3);
        const emberY = glowCy - t * (boxH * 1.8 + 14);
        const emberAlpha = Math.sin(t * Math.PI) * 0.75;
        if (emberAlpha > 0.02) {
          ctx.globalAlpha = emberAlpha;
          ctx.fillStyle = colors.coreHi;
          ctx.beginPath();
          ctx.arc(emberX, emberY, 1.3 - t * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (memoryBoxImg.complete && memoryBoxImg.naturalWidth > 0) {
        ctx.globalAlpha = 0.96;
        ctx.shadowBlur = 17 + pulse2 * 9;
        ctx.shadowColor = colors.shadow;
        ctx.drawImage(memoryBoxImg, left, top, boxW, boxH);
      } else {
        // Keep the pickup visible for the brief image-load race on first entry.
        ctx.globalAlpha = 0.9;
        ctx.shadowBlur = 14;
        ctx.fillStyle = colors.coreMid;
        roundedRectPath(left, top, boxW, boxH, 6);
        ctx.fill();
      }
      ctx.restore();
    });
  }

  function roundedRectPath(x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  /* A soft glowing trail from the player to the active memory box,
     tinted to match it, so finding it is "follow the glow" instead of
     parsing the trail-hint text. Cheap on purpose: a handful of small
     filled dots along a gently curved line, no per-point gradients
     (the Maze audit flagged createRadialGradient-per-particle as the
     real perf trap — this avoids that entirely). Only draws once the
     player is far enough away that the orb's own glow doesn't already
     cover the gap. */
  const ORB_TRAIL_POINTS = 7;
  function drawOrbTrail(now, orbs) {
    if (!orbs.length || state.transitioning) return;
    const sec = now / 1000;
    orbs.forEach(orb => {
      const colors = ORB_MOTIF_COLORS[orb.motif] || ORB_MOTIF_COLORS.lantern;
      const dx = orb.x - state.x, dy = orb.y - state.y;
      const dist = Math.hypot(dx, dy);
      if (dist < MEMORY_BOX_GLOW * 1.25) return;
      const nx = -dy / dist, ny = dx / dist;
      const flowPos = (sec * 2.1) % 1;
      for (let i = 1; i < ORB_TRAIL_POINTS; i++) {
        const t = i / ORB_TRAIL_POINTS;
        const wave = Math.sin(t * Math.PI) * 12 * Math.sin(sec * 1.5);
        const px = state.x + dx * t + nx * wave;
        const py = state.y + dy * t + ny * wave;
        const flowDist = Math.abs(((t - flowPos + 1.5) % 1) - 0.5);
        const alpha = 0.10 + 0.28 * Math.max(0, 1 - flowDist * 2.4);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = `rgba(${colors.glowRGBA},1)`;
        ctx.shadowBlur = 7; ctx.shadowColor = colors.shadow;
        const size = 3 + t * 1.8;
        ctx.translate(px, py);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-size / 2, -size / 2, size, size);
        ctx.restore();
      }
    });
  }

  /* ═══════════════════════════════════════════
     ORB PANEL
  ═══════════════════════════════════════════ */
  let clue = null;             // js/karasuki-clue.js
  let trailHudEl = null;

  /* Round 2 Pass 14: the room a quest-in-progress trail step is waiting
     in. Set by updateTrailHud() (called on init and every collect/quest
     -state change — the only things that ever move the target room);
     read every frame by drawExitArrows() together with the player's
     current state.roomId, which changes far more often than the target
     does. Caching it here means drawExitArrows() never has to re-derive
     the quest/episode/trail chain itself, just run the room-graph BFS. */
  let questNavTargetRoomId = null;

  /* Round 2 Pass 2: was a bordered rectangle with five stacked text
     rows (title, JP title, step counter, EN hint, JP hint) — textbook
     "food label" anatomy per the audit. Rebuilt on the shared
     .utsu-hud-chip shape: an icon + progress badge replace the old
     title/step rows, leaving just the hint (primary) and its JP
     translation (secondary, smaller) — two rows instead of five.
     Round 2 Pass 14: the counter moved out of the icon's corner into its
     own bigger pill (was 9px, unreadable as "a counter" per feedback),
     and a nav line was added that points at the highlighted exit arrow
     (see findNextDirTo() / drawExitArrows()) instead of only offering
     the authored, scene-setting hint text — which on its own doesn't
     say which physical room to walk to. */
  function injectTrailHud() {
    if (trailHudEl) return;
    trailHudEl = document.createElement('div');
    trailHudEl.id = 'memory-trail-hud';
    trailHudEl.className = 'memory-trail-hud-shell';
    trailHudEl.style.display = 'none';
    const R = window.UtsuFurigana ? window.UtsuFurigana.rb : (kanji) => kanji;
    trailHudEl.innerHTML = `
      <div class="utsu-hud-chip is-left is-trail is-passive">
        <div class="utsu-hud-chip-icon"><span aria-hidden="true">❖</span></div>
        <div class="utsu-hud-chip-count" id="trail-hud-count"></div>
        <div class="utsu-hud-chip-text">
          <span class="utsu-hud-chip-primary" id="trail-hud-hint"></span>
          <span class="utsu-hud-chip-secondary" id="trail-hud-hint-jp"></span>
        </div>
      </div>
      <div class="utsu-hud-chip-nav-below" id="trail-hud-nav">
        <span class="trail-hud-nav-en">Follow the gold arrows</span>
        <span class="trail-hud-nav-jp">${R('金色','きんいろ')}の${R('矢印','やじるし')}について${R('行','い')}こう</span>
      </div>`;
    const style = document.createElement('style');
    style.textContent = `
      #memory-trail-hud{position:fixed;left:14px;top:14px;z-index:7000;display:flex;flex-direction:column;align-items:flex-start;gap:6px;max-width:min(340px,calc(100vw - 28px));pointer-events:none;}
      #memory-trail-hud>.utsu-hud-chip{position:static;left:auto;top:auto;max-width:100%;}
      #memory-trail-hud .utsu-hud-chip-nav-below{display:none;max-width:100%;padding:6px 11px 7px 15px;clip-path:polygon(10px 0,100% 0,100% 100%,0 100%,0 9px);background:rgba(29,19,6,.92);border:1px solid rgba(255,217,102,.42);box-shadow:0 0 12px rgba(180,130,10,.18);color:#fff3d2;font:700 .76rem/1.35 Georgia,serif;}
      #memory-trail-hud .utsu-hud-chip-nav-below.is-shown{display:flex;flex-direction:column;}
      #memory-trail-hud .trail-hud-nav-jp{display:block;margin-top:2px;color:rgba(255,244,207,.68);font-size:.9em;font-weight:400;}
      @media(max-width:700px){#memory-trail-hud{left:9px;top:9px;max-width:calc(100vw - 18px);}#memory-trail-hud>.utsu-hud-chip{max-width:100%;}}
    `;
    document.head.appendChild(style);
    document.body.appendChild(trailHudEl);
  }

  // Round 2 Pass 16: last step this HUD actually painted, so a real
  // advance (collect a piece, walk into the right room) can get a bump
  // flourish while a fresh quest starting back at step 0 — a decrease,
  // not a step forward — never does. null whenever the HUD is hidden, so
  // the next quest's first paint doesn't compare against a stale number.
  let lastTrailStep = null;

  const DRIFTER_RETURN_LABELS = {
    ks:  { en: 'Kurobane',  jp: 'クロバネ' },
    nto: { en: 'Ned',       jp: 'ネド' },
    cg:  { en: 'Chagrin',   jp: 'チャグリン' },
    bh:  { en: 'Bryan',     jp: 'ブライアン' },
    bk:  { en: 'Blakesly',  jp: 'ブレイクスリー' },
    ph:  { en: 'Patricia',  jp: 'パトリシア' },
  };

  function drifterReturnLabel(id) {
    const known = DRIFTER_RETURN_LABELS[id];
    if (known) return known;
    const drifter = window.UTSUROBA_DATA?.drifters?.find(item => item.id === id);
    if (drifter) {
      return {
        en: String(drifter.name || 'your drifter').split(/\s+/)[0],
        jp: drifter.nameKanji || drifter.name || 'その人',
      };
    }
    return { en: 'your drifter', jp: 'その人' };
  }

  function updateTrailHud() {
    if (!trailHudEl) return;
    const quest = loadDrifterQuest();
    const episode = getQuestEpisode(quest);
    const trail = episode && Array.isArray(episode.trail) ? episode.trail : null;
    if (!quest || !quest.active || !trail || !trail.length) {
      trailHudEl.style.display = 'none';
      questNavTargetRoomId = null;
      lastTrailStep = null;
      return;
    }
    const step = Math.max(0, Math.min(trail.length, Number.isInteger(quest.trailIndex) ? quest.trailIndex : 0));
    const next = trail[step];
    questNavTargetRoomId = next ? next.roomId : null;
    if (next && clue) clue.prepare(weeklyOrbs, quest.active);
    trailHudEl.style.display = 'flex';
    const countEl = trailHudEl.querySelector('#trail-hud-count');
    countEl.textContent = `${step} / ${trail.length}`;
    if (lastTrailStep !== null && step > lastTrailStep) {
      countEl.classList.remove('is-bump');
      void countEl.offsetWidth; /* retrigger even if a prior bump is still mid-animation */
      countEl.classList.add('is-bump');
    }
    lastTrailStep = step;
    const returnTarget = drifterReturnLabel(quest.active);
    trailHudEl.querySelector('#trail-hud-hint').textContent = next
      ? next.hint : `Return to ${returnTarget.en}.`;
    /* trail[].hintJP now carries authored <ruby> furigana markup (single
       consumer — only this line reads it, confirmed by grep before
       editing the episode JSON), so this needs innerHTML, not
       textContent, to actually render the ruby instead of showing the
       tags as text. The fallback line gets its own inline ruby call. */
    const hintJPHTML = next
      ? next.hintJP
      : `${returnTarget.jp}のところへ${window.UtsuFurigana ? window.UtsuFurigana.rb('戻', 'もど') : '戻'}りましょう。`;
    trailHudEl.querySelector('#trail-hud-hint-jp').innerHTML = hintJPHTML;
    trailHudEl.querySelector('#trail-hud-nav').classList.toggle('is-shown', !!questNavTargetRoomId);
  }

  /* Round 2 Pass 14: room-graph pathfinding so the exit arrows themselves
     can point toward a quest's target room, instead of the corner hint
     being the only (and, per feedback, not very helpful) navigation aid.
     NPP already IS a small adjacency graph — every room lists its exits
     with a direction and a destination room id — so this is a plain
     breadth-first search over it: cheap (≈15 rooms, a few edges each),
     safe to re-run every frame in drawExitArrows() rather than caching,
     since the player's current room changes far more often than the
     quest's target room does. Returns the first-hop direction to take
     from fromRoomId, or null if there's no path (or already there). */
  function findNextDirTo(fromRoomId, targetRoomId) {
    if (!fromRoomId || !targetRoomId || fromRoomId === targetRoomId) return null;
    const visited = new Set([fromRoomId]);
    const queue = [{ room: fromRoomId, firstDir: null }];
    while (queue.length) {
      const { room, firstDir } = queue.shift();
      const exits = NPP[room];
      if (!exits) continue;
      for (const exit of exits) {
        if (!exit.to) continue;
        const dir = firstDir || exit.dir;
        if (exit.to === targetRoomId) return dir;
        if (!visited.has(exit.to)) {
          visited.add(exit.to);
          queue.push({ room: exit.to, firstDir: dir });
        }
      }
    }
    return null;
  }

  function furi(value, readings) {
    return window.UtsuFurigana && window.UtsuFurigana.sentence
      ? window.UtsuFurigana.sentence(value, readings || {}) : value;
  }

  function injectOrbPanel() {
    if (clue) return;
    clue = window.KarasukiClue.createClue({
      loadSave: () => BoohaAdventure.save.load(),
      writeSave: data => BoohaAdventure.save.save(data),
      weekly: weeklyUtsurobaState,
      isCurrent: (orb, data) => isCurrentClue(orb, data, false),
      duck(low) { voiceOn = low; },
      onTake: doCollect,
      onFalse(orb) {
        const saved = saveDrifterQuest(orb, quest => ({ falseTaken: (Number(quest.falseTaken) || 0) + 1 }));
        if (saved) refreshMemoryTrail();
        return saved;
      },
      onSaveFailed: clueSaveFailed,
      onClosed() {
        orbPopCooldownUntil = performance.now() + POPUP_COOLDOWN_MS;
        scheduleKarasukiFrame();
      },
      onQuestEnded() {
        if (window.BoohaSync) BoohaSync.checkpoint('adventure');
        refreshMemoryTrail();
      },
      boohaSrc: () => ghostImg.src,
      calm: typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    });
  }

  function openOrbPanel(orb) {
    if (!isCurrentClue(orb, window.BoohaAdventure?.save?.load?.())) { refreshMemoryTrail(); return; }
    const colors = ORB_MOTIF_COLORS[orb.motif] || ORB_MOTIF_COLORS.lantern;
    state.clickTarget = null;
    clue.open(orb, orb.questScope.active, { ring: colors.shadow, glow: `rgba(${colors.glowRGBA},.45)` });
  }

  function isOrbPanelOpen() { return !!clue && clue.isOpen(); }

  function doCollect(orb) {
    if (!orb.isTrail || !orb.isCorrect || orb.falseFrom) return false;
    let nextIndex, trailLength, complete;
    const saved = saveDrifterQuest(orb, quest => {
      const trail = getQuestEpisode(quest).trail;
      const fragments = Array.isArray(quest.collectedFragments) ? quest.collectedFragments.slice() : [];
      if (!fragments.includes(orb.trailId)) fragments.push(orb.trailId);
      nextIndex = orb.trailIndex + 1;
      trailLength = trail.length;
      complete = nextIndex >= trailLength;
      return {
        collectedFragments: fragments,
        trailIndex: nextIndex,
        collectedMemoryId: complete ? orb.finalMemoryId : null,
        orbIsCorrect: complete,
        state: complete ? 'collected' : 'accepted',
      };
    });
    if (!saved) { clueSaveFailed(); return false; }
    orb.collected = true;
    playCollectChime();
    refreshMemoryTrail();
    if (window.UtsuCard) {
      window.UtsuCard.showRewardPop(complete ? {
        motif: orb.motif, icon: '✦',
        title: 'Memory complete!',
        subHTML: window.UtsuFurigana?.sentence
          ? window.UtsuFurigana.sentence('記憶が完成した！', { '記憶': 'きおく', '完成': 'かんせい' })
          : '記憶が完成した！',
      } : {
        motif: orb.motif, icon: '❖',
        title: `Clue found! ${nextIndex} / ${trailLength}`,
        subHTML: window.UtsuFurigana?.sentence
          ? `${window.UtsuFurigana.sentence('手がかりを見つけた！', { '手がかり': 'てがかり', '見つけた': 'みつけた' })} ${nextIndex} / ${trailLength}`
          : `手がかりを見つけた！ ${nextIndex} / ${trailLength}`,
      });
    }
    return true;
  }

/* ═══════════════════════════════════════════
     WANDERER DEFINITIONS
  ═══════════════════════════════════════════ */
 // Stories, spots and furigana: js/karasuki-wanderer-text.js. If that file did
 // not load, the world still opens, without Wanderers.
 const WANDERER_TEXT = window.KARASUKI_WANDERER_TEXT || { defs: [], furigana: {} };
 const WANDERER_DEFS = WANDERER_TEXT.defs;

 // Pass 24B: the shared wanderer artwork is served as transparent WebP.
 // Keep the definitions readable while normalizing the runtime frame names.
 const WANDERER_DEFS_WEBP = WANDERER_DEFS.map(def => ({
   ...def,
   frames: Array.isArray(def.frames)
     ? def.frames.map(filename => filename.replace(/\.png$/i, '.webp'))
     : def.frames,
 }));

  // Furigana for nameJP and descJP, keyed by w.name. A Wanderer with no entry
  // renders plain Japanese (UtsuFurigana.sentence() handles an empty map).
  const WANDERER_FURIGANA = WANDERER_TEXT.furigana;

  // Permanent collection copy and visit records live outside the weekly
  // wanderer rotation. This lets a found wanderer stay found while the room
  // roster still resets each week.
  function wandererComment(w) {
    return (window.KARASUKI_WANDERER_DATA && w && w.name)
      ? window.KARASUKI_WANDERER_DATA[w.name] || null
      : null;
  }

  function wandererSaveId(w) {
    const comment = wandererComment(w);
    if (comment && comment.id) return comment.id;
    const fallback = String((w && (w.name || w.index)) || 'wanderer');
    return fallback.normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'wanderer';
  }

  // Wanderer celebration cadence uses the same Tokyo curriculum week as the
  // rest of the adventure. Keep the year in the key so an old collection
  // record cannot accidentally replay a welcome-back card twelve months
  // later just because the month/week label matches.
  function wandererWeekKey() {
    try {
      if (!window.CALENDAR || typeof CALENDAR.getCurrentCurriculumWeek !== 'function') return null;
      const cw = CALENDAR.getCurrentCurriculumWeek();
      if (!cw || !cw.year || !cw.monthSlug || !cw.weekNumber) return null;
      return CALENDAR.getCurriculumWeekOccurrenceKey?.(cw) || cw.occurrenceKey ||
        (cw.weekStart && cw.weekId
          ? `${cw.weekStart}|${cw.weekId}`
          : `${cw.year}-${cw.monthSlug}-w${cw.weekNumber}`);
    } catch (e) {
      console.warn('[Karasuki] Wanderer week resolution failed:', e);
      return null;
    }
  }

  function recordWandererVisit(w) {
    if (!w || !w.name || window.__devAllWanderers) return null;
    try {
      if (!window.BoohaAdventure || !BoohaAdventure.save) return null;
      const data = BoohaAdventure.save.load();
      if (!data.collection || typeof data.collection !== 'object' || Array.isArray(data.collection)) {
        data.collection = {};
      }
      if (!data.collection.wanderers || typeof data.collection.wanderers !== 'object' || Array.isArray(data.collection.wanderers)) {
        data.collection.wanderers = {};
      }
      const id = wandererSaveId(w);
      const previous = data.collection.wanderers[id] && typeof data.collection.wanderers[id] === 'object'
        ? data.collection.wanderers[id]
        : {};
      const firstVisit = !previous.firstFoundAt && !(Number(previous.visits) > 0);
      const weekKey = wandererWeekKey();
      const weeklyReturn = !firstVisit && !!weekKey && previous.lastPopupWeek !== weekKey;
      const popupKind = firstVisit ? 'discovery' : weeklyReturn ? 'return' : 'story';
      const now = Date.now();
      const record = {
        ...previous,
        id,
        name: w.name,
        visits: Math.max(0, Number(previous.visits) || 0) + 1,
        firstFoundAt: Number(previous.firstFoundAt) || now,
        lastFoundAt: now,
        lastPopupWeek: (firstVisit || weeklyReturn) && weekKey ? weekKey : previous.lastPopupWeek,
      };
      data.collection.wanderers[id] = record;
      if (!BoohaAdventure.save.save(data)) {
        console.warn('[Karasuki] Wanderer collection write blocked.');
        return null;
      }
      return { ...record, firstVisit, popupKind, weekKey };
    } catch (e) {
      console.error('[Karasuki] Wanderer collection write failed:', e);
      return null;
    }
  }

  function rewardHTMLText(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function wandererCelebrationGlow(color) {
    const value = String(color || '').trim();
    const match = value.match(/^#([0-9a-f]{6})$/i);
    if (!match) return 'rgba(255,217,102,.42)';
    const hex = match[1];
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r},${g},${b},.44)`;
  }

  function wandererCelebrationPortrait(w) {
    const pose = w && w.images && w.images.length > 1 ? w.images[1] : w && w.images && w.images[0];
    if (pose && pose.src) return pose.src;
    const filename = w && w.frames && (w.frames[1] || w.frames[0]);
    return filename ? `${WANDERER_IMG_BASE}${filename}` : '';
  }

  // Pass 24F: discovery celebrations use a shared gold palette so a new
  // Wanderer reads as a reward, while returning Wanderers retain cool blue.
  const WANDERER_DISCOVERY_ACCENT = '#facc15';
  const WANDERER_DISCOVERY_GLOW   = 'rgba(250,204,21,.58)';
  const WANDERER_RETURN_ACCENT = '#7dd3fc';
  const WANDERER_RETURN_GLOW   = 'rgba(125,211,252,.46)';

  function showWandererDiscovery(w) {
    if (!window.UtsuCard || typeof window.UtsuCard.showCelebrationPop !== 'function' || !w || !w.name) return;
    setWandererProtection(w, 'celebration', true);
    const comment = wandererComment(w);
    const furiMap = { ...(WANDERER_FURIGANA[w.name] || {}), ...((comment && comment.furigana) || {}) };
    const jp = window.UtsuFurigana && window.UtsuFurigana.sentence
      ? window.UtsuFurigana.sentence('新しい旅人を見つけた！', { '新しい': 'あたらしい', '旅人': 'たびびと', '見つけた': 'みつけた' })
      : '新しい旅人を見つけた！';
    const nameJP = w.nameJP && window.UtsuFurigana && window.UtsuFurigana.sentence
      ? window.UtsuFurigana.sentence(w.nameJP, furiMap)
      : rewardHTMLText(w.nameJP || '');
    const translation = nameJP
      ? `${jp}<br><span aria-label="Wanderer name in Japanese">${nameJP}</span>`
      : jp;
    window.UtsuCard.showCelebrationPop({
      eyebrow: 'KARASUKI DISCOVERY',
      title: 'NEW WANDERER FOUND!',
      sub: w.name,
      translationHTML: translation,
      portraitSrc: wandererCelebrationPortrait(w),
      portraitAlt: `${w.name} wanderer`,
      accent: WANDERER_DISCOVERY_ACCENT,
      glow: WANDERER_DISCOVERY_GLOW,
      discovery: true,
      actionLabel: 'Meet this wanderer',
      actionSubHTML: '<ruby>旅人<rt>たびびと</rt></ruby>に<ruby>会<rt>あ</rt></ruby>おう',
      copyOverlay: true,
      copyCompact: true,
      sfx: 'wandererFound',
      onClose: () => setWandererProtection(w, 'celebration', false),
    });
  }

  function showWandererReturn(w) {
    if (!window.UtsuCard || typeof window.UtsuCard.showCelebrationPop !== 'function' || !w || !w.name) return;
    setWandererProtection(w, 'celebration', true);
    const jp = window.UtsuFurigana && window.UtsuFurigana.sentence
      ? window.UtsuFurigana.sentence('また会えたね！戻ってきたよ。', {
        '会': 'あ',
        '戻': 'もど',
      })
      : 'また会えたね！戻ってきたよ。';
    window.UtsuCard.showCelebrationPop({
      eyebrow: 'KARASUKI RETURN',
      title: 'HELLO AGAIN!',
      sub: "I'm back.",
      translationHTML: jp,
      portraitSrc: wandererCelebrationPortrait(w),
      portraitAlt: `${w.name} wanderer returning`,
      accent: WANDERER_RETURN_ACCENT,
      glow: WANDERER_RETURN_GLOW,
      actionLabel: 'Say hello',
      actionSubHTML: '<ruby>あいさつ<rt>あいさつ</rt></ruby>しよう',
      copyOverlay: true,
      copyCompact: true,
      sfx: 'wandererReturn',
      onClose: () => setWandererProtection(w, 'celebration', false),
    });
  }

  // Relative, like every other asset: local testing loads local art and the
  // service worker caches it under the app's own origin.
  const WANDERER_IMG_BASE = 'assets/img/wanderers/';
  const DRIFT_SPEED      = 0.28;
  const DRIFT_STOP_DIST  = 90;

  // Wanderer halo, sprite, glitter and reveal: js/karasuki-wanderer-draw.js.
  // If it failed to load, drawWandererPlain shows the intended poses instead.
  const WDRAW = window.KarasukiWandererDraw;

  /* ═══════════════════════════════════════════
     WANDERER RUNTIME
  ═══════════════════════════════════════════ */
  // Alternate map spots, poses and sizes live in js/karasuki-wanderer-poses.js.
  // A page cached before that file existed simply keeps the usual spots.
  const WANDERER_MAP_POSES = window.KARASUKI_WANDERER_MAP_POSES || {};
  const alternateLayoutByRoom = new Map();
  let activeWanderers  = [];
  const WANDERER_CACHE_BUDGET_BYTES = 48 * 1024 * 1024;
  const WANDERER_TEMP_BYTES = 8 * 1024 * 1024;
  const wandererImageCache = new window.BoohaDecodedImageCache({
    budgetBytes: WANDERER_CACHE_BUDGET_BYTES,
    temporaryBytes: WANDERER_TEMP_BYTES,
  });
  const WANDERER_SIZE  = 22;
  const WANDERER_READY_CAP_MS = 300;

  function getWandererImage(filename, options = {}) {
    return wandererImageCache.get(filename, { src: WANDERER_IMG_BASE + filename, ...options });
  }

  function setWandererProtection(w, kind, value) {
    if (!w || !w.frames) return;
    w.frames.forEach(filename => wandererImageCache.protect(filename, kind, value));
  }

  function preloadWandererImages(defs) {
    wandererImageCache.clearProtection('required');
    (defs || []).forEach(def => {
      if (!def.frames) return;
      def.frames.forEach(filename => {
        getWandererImage(filename, { required: true });
      });
    });
    wandererImageCache.evictIfNeeded();
  }

 // The Wanderers a room shows on this visit, with its current layout.
 function visitDefsFor(roomId) {
  let unlockedIndices = [];
  if (window.__devAllWanderers) {
    unlockedIndices = WANDERER_DEFS_WEBP.map(d => d.index);
  } else {
    
    try {
      const data = (window.BoohaAdventure && BoohaAdventure.save)
        ? BoohaAdventure.save.load()
        : null;
      if (data && data.weekly && data.weekly.wanderers) {
        unlockedIndices = data.weekly.wanderers;
      }
    } catch (e) { console.error('[Karasuki] Wanderer read failed:', e); }
    
  }
  const useAlternateLayout = !!alternateLayoutByRoom.get(roomId);
  const roomDefs = WANDERER_DEFS_WEBP
    .filter(def => def.roomId === roomId && unlockedIndices.includes(def.index));
  // Karasuki Cards: the host appears at its usual slot even when this
  // week's roster would not include it. Status is read here only, never in
  // the animation loop.
  readCardHost();
  const hostDef = cardHost
    ? WANDERER_DEFS_WEBP.find(def => def.roomId === roomId && wandererSaveId(def) === cardHost.status.wandererId)
    : null;
  if (hostDef && !roomDefs.includes(hostDef)) roomDefs.push(hostDef);
  const visitDefs = roomDefs.map(def => {
    const alternate = useAlternateLayout && WANDERER_MAP_POSES[def.frames[0]];
    if (!alternate || def === hostDef) return def;
    const { x, y, mapPose, scale } = alternate;
    return { ...def, x, y, frames: [...def.frames, mapPose], mapPoseScale: scale || 1 };
  });
  return { visitDefs, hostDef };
 }

 // `entry` is a walk or page load; any other refresh keeps each reveal.
 function refreshWanderersForRoom(entry) {
  if (!alternateLayoutByRoom.has(state.roomId)) {
    alternateLayoutByRoom.set(state.roomId, Math.random() < 0.5);
  }
  const { visitDefs, hostDef } = visitDefsFor(state.roomId);
  // Keep the original map pose available while the alternate loads.
  preloadWandererImages(visitDefs);
  const previous = new Map(activeWanderers.map(w => [w.index, w]));
  activeWanderers = visitDefs
    .map(def => ({ ...def, rx: def.x, ry: def.y, wobblePhase: Math.random() * Math.PI * 2, hauntAngle: Math.random() * Math.PI * 2, pose: 0, frozen: false, glitter: [], glitterNextAt: 0, images: (def.frames || []).map(getWandererImage).filter(Boolean) }));
  if (hostDef) markCardHost(activeWanderers.find(w => w.index === hostDef.index));
  if (!WDRAW) return;
  const fresh = activeWanderers.filter(w => entry || !WDRAW.carry(previous.get(w.index), w));
  WDRAW.beginEntry(fresh);
  if (!entry) WDRAW.beginReveal(fresh, performance.now());
}

  /* ── Karasuki Cards host takeover (Pass 2b) ──────────────────────────
     Rules: js/karasuki-cards.js. Intro overlay: js/karasuki-card-encounter.js.
     The card is drawn on the canvas at the host's own slot, with a fixed
     size and a larger hit area than any sprite: on a landscape phone the
     stage scale is ≈0.55, so 136×190 world px stays above a 44pt target. */
  const CARD_DRAW_W = 100;
  const CARD_DRAW_H = 150;
  const CARD_HIT_W  = 136;
  const CARD_HIT_H  = 190;
  const CARD_TEASER_TINT = '#c9b8ff';
  let cardHost = null;   // { status, card, kind, dev }

  function cardsEnabled() {
    return window.KARASUKI_CARDS_ENABLED === true || window.__devCards === true;
  }

  function cardCurriculum() {
    try {
      const curr = BoohaAdventure.save.load().meta.curriculum;
      return ['pb', 'br', 'bc'].includes(curr) ? curr : 'pb';
    } catch (_) { return 'pb'; }
  }

  // Teacher dev switch: force any presentation without touching the save.
  function devCardStatus(phase) {
    const K = window.KarasukiCards;
    const picked = window.__devCardHost && K.getCard(window.__devCardHost);
    const fallback = K.registry().find(K.isShipped);
    const id = (picked && K.isShipped(picked) ? picked : fallback || {}).id || null;
    const base = { phase: 'ready', hostId: id, wandererId: id, map: 'card', featureSeen: true, surprise: false,
      hostActive: false, attemptsLeft: 2, nextTry: 1, round: 0, score: 0 };
    const table = {
      surprise:      { phase: 'ready', map: 'card', surprise: true, featureSeen: false, hostActive: true },
      ready:         { phase: 'ready', map: 'card', hostActive: true, nextTry: 2, attemptsLeft: 1 },
      inProgress:    { phase: 'inProgress', map: 'card', hostActive: true, round: 4, score: 3 },
      teaserLocked:  { phase: 'locked', map: 'teaser' },
      tomorrow:      { phase: 'tomorrow', map: 'teaser', attemptsLeft: 1, nextTry: 2 },
      outOfAttempts: { phase: 'outOfAttempts', map: 'teaser', attemptsLeft: 0, nextTry: 3 },
      won:           { phase: 'wonThisWeek', map: 'plain' },
      hidden:        { phase: 'locked', map: 'hidden', featureSeen: false },
    };
    return Object.assign(base, table[phase] || { map: 'none' });
  }

  function readCardHost() {
    cardHost = null;
    if (!cardsEnabled() || !window.KarasukiCards) return;
    const forced = window.__devCardPhase && window.__devCardPhase !== 'auto';
    let st = null;
    try {
      st = forced ? devCardStatus(window.__devCardPhase) : window.KarasukiCards.current();
    } catch (e) {
      console.error('[Karasuki] Card status failed:', e);
      return;
    }
    if (!st || !st.wandererId || !['card', 'teaser', 'plain'].includes(st.map)) return;
    cardHost = { status: st, card: window.KarasukiCards.getCard(st.wandererId), dev: !!forced };
  }

  function markCardHost(w) {
    if (!w || !cardHost) return;
    const comment = wandererComment(w);
    w.cardHost = cardHost;
    w.cardMode = cardHost.status.map;
    w.cardKind = (comment && comment.kind) || 'friendly';
    // A floating card stays on its slot: haunting Wanderers (Sumiyo, Jubei)
    // stop orbiting while they are a card, so the target never drifts away.
    if (w.cardMode === 'card') { w.frozen = true; w.rx = w.x; w.ry = w.y; }
    // Face down until won: the map shows the shared card back. The won
    // card's own art is only requested by the reveal and the binder.
    if (w.cardMode === 'card' && window.KARASUKI_CARD_BACK) {
      w.cardImage = wandererImageCache.get('card:back', { src: window.KARASUKI_CARD_BACK, required: true });
    }
  }

  function cardMotionReduced() {
    const root = document.documentElement;
    return LOW_POWER_HINT || perfTier === 'low'
      || root.getAttribute('data-motion') === 'reduced'
      || (!!root.getAttribute('data-power') && root.getAttribute('data-power') !== 'full');
  }

  // Manual rounded rectangle: CanvasRenderingContext2D.roundRect is missing
  // on the older iPads this world targets.
  function cardRoundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawCardHosts(now) {
    for (const w of activeWanderers) if (w.cardMode === 'card') drawCardHost(w, now);
  }

  function drawCardHost(w, now) {
    const sec = now / 1000;
    const still = cardMotionReduced();
    const accent = (window.KarasukiCardEncounter && KarasukiCardEncounter.KIND[w.cardKind] || {}).accent || '#F2C14E';
    const img = w.cardImage && w.cardImage.complete && w.cardImage.naturalWidth > 0 ? w.cardImage : null;
    const cw = CARD_DRAW_W, ch = CARD_DRAW_H;
    const bob = still ? 0 : Math.sin(sec * 2.1 + w.wobblePhase) * 5;
    const tilt = still ? 0 : Math.sin(sec * 1.3 + w.wobblePhase) * 0.035;
    const pulse = still ? 0.5 : 0.5 + 0.5 * Math.sin(sec * 2.4 + w.wobblePhase);
    ctx.save();
    ctx.translate(w.rx, w.ry + bob);
    const haloR = ch * 0.95;
    const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, haloR);
    halo.addColorStop(0, accent + '66'); halo.addColorStop(1, 'transparent');
    ctx.globalAlpha = 0.45 + pulse * 0.3; ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(0, 0, haloR, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(tilt);
    ctx.globalAlpha = 1;
    if (shadowsEnabled) { ctx.shadowBlur = 18; ctx.shadowColor = 'rgba(0,0,0,.55)'; }
    cardRoundRect(-cw / 2, -ch / 2, cw, ch, 9);
    ctx.fillStyle = accent; ctx.fill();
    ctx.shadowBlur = 0;
    ctx.save();
    cardRoundRect(-cw / 2 + 3, -ch / 2 + 3, cw - 6, ch - 6, 7);
    ctx.clip();
    if (img) ctx.drawImage(img, -cw / 2 + 3, -ch / 2 + 3, cw - 6, ch - 6);
    else { ctx.fillStyle = '#1A0F24'; ctx.fill(); }
    ctx.restore();
    // Badge: "!" = a new challenge, "…" = an unfinished one.
    const inProgress = w.cardHost && w.cardHost.status.phase === 'inProgress';
    ctx.fillStyle = accent; ctx.strokeStyle = '#14111E'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cw / 2 - 4, -ch / 2 + 4, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#14111E'; ctx.font = '900 20px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(inProgress ? '…' : '!', cw / 2 - 4, -ch / 2 + 5);
    if (w.cardHost && w.cardHost.status.surprise) {
      cardRoundRect(-26, ch / 2 - 13, 52, 24, 12);
      ctx.fillStyle = '#14111E'; ctx.fill();
      ctx.strokeStyle = accent; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = accent; ctx.font = '900 13px system-ui, sans-serif';
      ctx.fillText('NEW', 0, ch / 2 - 1);
    }
    ctx.restore();
  }

  // Teaser: the ordinary sprite with one faint, unusual shimmer — never a
  // card shape, so the collection stays hidden.
  function drawCardTeaser(w, now) {
    const sz = w.size || WANDERER_SIZE;
    const sec = now / 1000;
    const still = cardMotionReduced();
    const r = sz * 1.25;
    ctx.save();
    ctx.globalAlpha = still ? 0.35 : 0.22 + 0.18 * Math.sin(sec * 0.9 + w.wobblePhase);
    ctx.strokeStyle = CARD_TEASER_TINT; ctx.lineWidth = 2; ctx.setLineDash([3, 7]);
    ctx.beginPath(); ctx.arc(w.rx, w.ry, r, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    if (!still) {
      const a = sec * 0.8 + w.wobblePhase;
      ctx.globalAlpha = 0.85; ctx.fillStyle = '#efe9ff';
      ctx.beginPath(); ctx.arc(w.rx + Math.cos(a) * r, w.ry + Math.sin(a) * r * 0.6, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function cardHostHit(worldX, worldY) {
    for (const w of activeWanderers) {
      if (w.cardMode !== 'card') continue;
      // Never smaller than the host's own sprite hit box (Mister Happy is 110).
      const spriteHalf = (w.size || WANDERER_SIZE) * 0.85;
      const halfW = Math.max(CARD_HIT_W / 2, spriteHalf);
      const halfH = Math.max(CARD_HIT_H / 2, spriteHalf);
      if (Math.abs(worldX - w.rx) <= halfW && Math.abs(worldY - w.ry) <= halfH) return w;
    }
    return null;
  }

  function isCardEncounterOpen() {
    return !!(window.KarasukiCardEncounter && KarasukiCardEncounter.isOpen());
  }

  function openCardEncounter(w) {
    const host = w.cardHost;
    if (!host || !window.KarasukiCardEncounter) { openWandererPop(w); return; }
    // featureSeen means the student genuinely opened an introduction.
    if (!host.dev && window.KarasukiCards) {
      try { KarasukiCards.seen(); } catch (e) { console.error('[Karasuki] Card seen write failed:', e); }
    }
    const comment = wandererComment(w);
    state.clickTarget = null;
    KarasukiCardEncounter.open({
      name: w.name,
      nameJP: w.nameJP,
      furigana: { ...(WANDERER_FURIGANA[w.name] || {}), ...((comment && comment.furigana) || {}) },
      kind: w.cardKind,
      card: host.card,
      comment,
      status: host.status,
      curriculum: cardCurriculum(),
      // Start / Continue is a tap, so the challenge can raise the iPad keyboard.
      onStart: host.dev || !window.KarasukiCardChallenge ? undefined : () => {
        const furigana = { ...(WANDERER_FURIGANA[w.name] || {}), ...((host.card && host.card.nameFurigana) || {}) };
        const challenge = {
          mode: host.status.phase === 'inProgress' ? 'continue' : 'start',
          name: w.name, nameJP: w.nameJP, furigana, kind: w.cardKind, curriculum: cardCurriculum(),
          onClose: () => {
            wandererPopCooldownUntil = performance.now() + POPUP_COOLDOWN_MS;
            refreshWanderersForRoom();
          },
        };
        KarasukiCardEncounter.close();
        KarasukiCardChallenge.open(challenge);
      },
      onClose: () => {
        wandererPopCooldownUntil = performance.now() + POPUP_COOLDOWN_MS;
        refreshWanderersForRoom();
      },
    });
  }

  // Teacher dev tool: clears ONLY data.karasukiCards for the signed-in
  // student (host, tries, attempt, won cards, first-sighting flag). Blitz,
  // Wanderers and every other part of the save are left untouched.
  function devResetCards() {
    if (!window.KarasukiCards || !window.BoohaAdventure || !BoohaAdventure.save) return;
    try {
      if (window.KarasukiCardChallenge && KarasukiCardChallenge.isOpen()) KarasukiCardChallenge.close();
      if (window.KarasukiCardEncounter && KarasukiCardEncounter.isOpen()) KarasukiCardEncounter.close();
      const data = BoohaAdventure.save.load();
      data.karasukiCards = KarasukiCards.defaultState();
      showToast(BoohaAdventure.save.save(data) ? 'Karasuki Cards reset for this student' : 'Reset failed: save blocked');
    } catch (e) {
      console.error('[Karasuki] Card reset failed:', e);
      showToast('Reset failed');
    }
    refreshWanderersForRoom();
  }

  function isCardChallengeOpen() {
    return !!(window.KarasukiCardChallenge && KarasukiCardChallenge.isOpen());
  }

  function initWanderers() {
    refreshWanderersForRoom(true);
    if (WDRAW) WDRAW.beginReveal(activeWanderers, performance.now());
  }
  
  // A walk picks the next room's layout as it starts and asks for the
  // sprites that layout shows, so they load while the screen fades.
  let layoutEnteredFor = null;
  function prepareWanderersFor(roomId) {
    const poses = window.KarasukiWandererPoses;
    if (!poses) return;
    poses.enterLayout(alternateLayoutByRoom, roomId, Math.random);
    layoutEnteredFor = roomId;
    visitDefsFor(roomId).visitDefs.forEach(def => getWandererImage(def.frames[def.frames.length > 2 ? 2 : 0]));
  }
  function whenWanderersReady(capMs) {
    const poses = window.KarasukiWandererPoses;
    return poses ? poses.whenReady(activeWanderers.map(poses.shownImage), capMs, window) : Promise.resolve(true);
  }

  function onRoomChanged() {
    if (layoutEnteredFor !== state.roomId && alternateLayoutByRoom.has(state.roomId)) {
      alternateLayoutByRoom.set(state.roomId, !alternateLayoutByRoom.get(state.roomId));
    }
    layoutEnteredFor = null;
    refreshWanderersForRoom(true);
    onRoomChangedNuppi();
    onRoomChangedBarba();
    KarasukiAtmos.setRoom(state.roomId);
    renderOddityClue();
    readDoors();
  }

  function updateWanderers(now) {
    if (!activeWanderers.length) return;
    const sec = now / 1000;
    activeWanderers.forEach(w => {
      if (w.type === 'haunt' && !w.frozen) {
        // Slow elliptical orbit around anchor — one loop every ~10s
        w.hauntAngle = (w.hauntAngle || 0) + 0.0063;
        w.rx = w.x + Math.cos(w.hauntAngle) * 55;
        w.ry = w.y + Math.sin(w.hauntAngle) * 28;
      }
      if (WDRAW) WDRAW.tick(w, now, w.size || WANDERER_SIZE);
    });
  }

  /* ── Wanderer popup ── */
  let wandererPopOverlay = null;
  let currentPopWanderer = null;

  function injectWandererPopOverlay() {
    if (wandererPopOverlay) return;
    wandererPopOverlay = document.createElement('div');
    wandererPopOverlay.id = 'wanderer-pop-overlay';
    wandererPopOverlay.style.cssText = `display:none;position:fixed;inset:0;z-index:9200;align-items:center;justify-content:center;background:rgba(0,0,0,0);transition:background 0.3s ease;`;
    wandererPopOverlay.innerHTML = `
      <div id="wanderer-pop-box" style="background:#080810;border-radius:8px;padding:0 0 28px;max-width:min(360px,90vw);width:90vw;text-align:center;font-family:'Georgia',serif;position:relative;animation:portalAppear 0.25s ease-out;max-height:85vh;overflow-y:auto;overflow-x:hidden;">
        <button id="wanderer-pop-close" style="position:sticky;top:10px;float:right;margin-right:12px;background:transparent;border:none;cursor:pointer;font-size:1.1rem;line-height:1;padding:4px 8px;z-index:10;color:rgba(255,255,255,.45);transition:color .18s;">✕</button>
        <div id="wanderer-pop-portrait" style="width:100%;height:160px;position:relative;overflow:hidden;border-radius:8px 8px 0 0;flex-shrink:0;margin-bottom:18px;background:#0a0a18;display:flex;align-items:center;justify-content:center;">
          <img id="wanderer-pop-img" src="" alt="" style="max-width:90%;max-height:150px;width:auto;height:auto;object-fit:contain;display:none;"/>
          <div id="wanderer-pop-portrait-fade" style="position:absolute;bottom:0;left:0;right:0;height:50px;background:linear-gradient(to bottom,transparent,#080810);pointer-events:none;"></div>
        </div>
        <div style="padding:0 28px;">
          <div id="wanderer-pop-card-banner" class="kc-teaser" role="note" style="display:none;"></div>
          <h2 id="wanderer-pop-name" style="font-size:clamp(1.2rem,4vw,1.5rem);margin:0 0 4px;letter-spacing:.06em;"></h2>
          <p id="wanderer-pop-jp" style="font-size:clamp(.82rem,2.6vw,.96rem);margin:0 0 20px;line-height:2;opacity:.85;letter-spacing:.08em;font-family:'Georgia',serif;color:#ffffff;"></p>

          <p id="wanderer-pop-desc" style="font-size:clamp(.84rem,2.8vw,.98rem);line-height:1.7;color:#ffffff;margin:0 0 14px;font-family:'Georgia',serif;text-align:left;white-space:pre-line;"></p>
          <p id="wanderer-pop-desc-jp" style="font-size:clamp(.84rem,2.8vw,.98rem);line-height:2;color:#ffffff;opacity:1;margin:18px 0 0;padding-top:14px;border-top:1px solid rgba(255,255,255,.14);font-family:'Georgia',serif;text-align:left;display:none;white-space:pre-line;"></p>
          
        </div>
      </div>`;
    document.body.appendChild(wandererPopOverlay);
    document.getElementById('wanderer-pop-close').addEventListener('click', closeWandererPop);
    wandererPopOverlay.addEventListener('click', e => { if (e.target === wandererPopOverlay) closeWandererPop(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeWandererPop(); });
  }

  function openWandererPop(w) {
    if (!w.name) return;
    const visit = recordWandererVisit(w);
    currentPopWanderer = w; w.pose = 1;
    setWandererProtection(w, 'popup', true);
    if (w.type === 'drift') w.frozen = true;
    const box        = document.getElementById('wanderer-pop-box');
    const portrait   = document.getElementById('wanderer-pop-portrait');
    const imgEl      = document.getElementById('wanderer-pop-img');
    const portraitFade = document.getElementById('wanderer-pop-portrait-fade');
    const nameEl     = document.getElementById('wanderer-pop-name');
    const jpEl       = document.getElementById('wanderer-pop-jp');
    const descEl     = document.getElementById('wanderer-pop-desc');
    const descJpEl   = document.getElementById('wanderer-pop-desc-jp');
    const closeEl    = document.getElementById('wanderer-pop-close');
    const c = w.color;
    box.style.border     = `1px solid ${c}44`;
    box.style.boxShadow  = `0 0 0 1px ${c}33,0 0 30px ${c}55,0 0 70px ${c}22`;
    const images = w.images || [];
    const poseImg = [images[1], images[0], images[2]].find(image => image?.complete && image.naturalWidth > 0);
    portrait.style.background   = '#0a0a18';
    portrait.style.borderBottom = `1px solid ${c}22`;
    portraitFade.style.background = `linear-gradient(to bottom,transparent,#080810)`;
    if (poseImg) { imgEl.src = poseImg.src; imgEl.style.display = 'block'; imgEl.style.filter = `drop-shadow(0 0 14px ${c}bb) drop-shadow(0 0 6px ${c}66)`; }
    else         { imgEl.style.display = 'none'; portrait.style.background = `radial-gradient(circle at 50% 60%,${c}22,#0a0a18)`; }
    closeEl.style.color  = c;
    nameEl.style.color   = c;
    nameEl.style.textShadow = `0 0 18px ${c}88`;
    const comment = wandererComment(w);
    const furiMap = { ...(WANDERER_FURIGANA[w.name] || {}), ...((comment && comment.furigana) || {}) };
    nameEl.textContent   = w.name || '';
    jpEl.innerHTML       = w.nameJP ? `「${UtsuFurigana.sentence(w.nameJP, furiMap)}」` : '';
    descEl.textContent   = w.desc || '';
    if (w.descJP) { descJpEl.innerHTML = UtsuFurigana.sentence(w.descJP, furiMap); descJpEl.style.display = 'block'; }
    else          { descJpEl.style.display = 'none'; }
    const cardBanner = document.getElementById('wanderer-pop-card-banner');
    const teaserHTML = w.cardMode === 'teaser' && w.cardHost && window.KarasukiCardEncounter
      ? KarasukiCardEncounter.teaserHTML(w.cardHost.status.phase, cardCurriculum()) : '';
    cardBanner.innerHTML = teaserHTML;
    cardBanner.style.display = teaserHTML ? 'block' : 'none';
    wandererPopOverlay.style.display    = 'flex';
    wandererPopOverlay.style.background = 'rgba(0,0,0,0.82)';
    state.clickTarget = null;
    if (visit && visit.popupKind === 'discovery') showWandererDiscovery(w);
    else if (visit && visit.popupKind === 'return') showWandererReturn(w);
    else if (window.UtsuSfx && typeof window.UtsuSfx.popupOpen === 'function') window.UtsuSfx.popupOpen();
  }

  function closeWandererPop() {
    if (currentPopWanderer) {
      setWandererProtection(currentPopWanderer, 'popup', false);
      setWandererProtection(currentPopWanderer, 'celebration', false);
      currentPopWanderer.pose = 0;
      if (currentPopWanderer.type === 'drift') currentPopWanderer.frozen = false;
      currentPopWanderer = null;
    }
    if (window.UtsuSfx && typeof window.UtsuSfx.popupClose === 'function') window.UtsuSfx.popupClose();
    wandererPopCooldownUntil = performance.now() + POPUP_COOLDOWN_MS;
    wandererPopOverlay.style.background = 'rgba(0,0,0,0)';
    setTimeout(() => { wandererPopOverlay.style.display = 'none'; }, 300);
  }

  function isWandererPopOpen() { return wandererPopOverlay && wandererPopOverlay.style.display === 'flex'; }

  function clickCheckWanderers(worldX, worldY) {
    if (performance.now() < wandererPopCooldownUntil) return false;
    const cardTarget = cardHostHit(worldX, worldY);
    if (cardTarget) { openCardEncounter(cardTarget); return true; }
    for (const w of activeWanderers) {
      if (!w.name || !w.frames) continue;
      const poses = window.KarasukiWandererPoses;
      const image = WDRAW ? WDRAW.intendedImage(w) : poses ? poses.shownImage(w) : w.images?.[0];
      if (!image?.complete || !image.naturalWidth || (WDRAW && WDRAW.progress(w, performance.now()) <= 0)) continue;
      const sz = w.size || WANDERER_SIZE;
      // A scaled map pose grows upward from the feet, so its tap area does too.
      const k = wandererPoseScale(w);
      const half = sz * 0.85 * k;
      const cy = w.ry - (k - 1) * sz * 0.85;
      if (Math.abs(worldX - w.rx) <= half && Math.abs(worldY - cy) <= half) { openWandererPop(w); return true; }
    }
    return false;
  }

  function wandererPoseScale(w) {
    return window.KarasukiWandererPoses ? window.KarasukiWandererPoses.poseScale(w) : 1;
  }

  function drawWanderers(now) {
    if (!activeWanderers.length) return;
    activeWanderers.forEach(w => {
      if (w.cardMode === 'card') return;   // drawn above everything by drawCardHosts()
      const sz = w.size || WANDERER_SIZE;
      if (WDRAW) WDRAW.drawBody(ctx, w, now, sz); else drawWandererPlain(w, sz);
      if (w.cardMode === 'teaser') drawCardTeaser(w, now);
      if (WDRAW) WDRAW.drawGlitter(ctx, w, now);
    });
  }

  // Without the draw file (a page that loaded while it failed): the intended
  // pose, as before the reveal, so Wanderers are never invisible but tappable.
  function drawWandererPlain(w, sz) {
    const ok = i => !!(i && i.complete && i.naturalWidth > 0);
    const poses = window.KarasukiWandererPoses, images = w.images || [];
    const img = w.pose === 1 && ok(images[1]) ? images[1] : poses ? poses.shownImage(w) : images[0];
    if (!ok(img)) return;
    const rat = img.naturalWidth / (img.naturalHeight || 1);
    const dw = rat >= 1 ? sz * 2 : sz * 2 * rat, dh = rat >= 1 ? sz * 2 / rat : sz * 2;
    const k = img === images[2] ? wandererPoseScale(w) : 1;
    ctx.drawImage(img, w.rx - dw * k / 2, w.ry + dh / 2 - dh * k, dw * k, dh * k);
  }


  /* ═══════════════════════════════════════════
     WORLD POPUP — shared shell for every destination
     confirm dialog (locked games, Happy House, Utsuroba,
     profile). One responsive, bilingual template themed
     per call, instead of four hand-copied implementations.
  ═══════════════════════════════════════════ */
  const WPOP_LOCK_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>';

  function wpopMarkup(p) {
    return `
      <div id="${p}-box" class="wpop-box" role="dialog" aria-modal="true" aria-labelledby="${p}-title-en">
        <div class="wpop-shimmer"></div>
        <div class="wpop-corner wpop-corner--tl"></div>
        <div class="wpop-corner wpop-corner--tr"></div>
        <div class="wpop-corner wpop-corner--bl"></div>
        <div class="wpop-corner wpop-corner--br"></div>
        <button id="${p}-close" class="wpop-close" type="button" aria-label="Close / 閉じる">&#10005;</button>
        <div id="${p}-icon-wrap" class="wpop-icon-wrap">
          <img id="${p}-icon-img" alt="" style="display:none;" />
          <div id="${p}-icon-orb" class="wpop-icon-orb" style="display:none;"></div>
          <div id="${p}-lock-badge" class="wpop-lock-badge" style="display:none;" aria-hidden="true">${WPOP_LOCK_SVG}</div>
        </div>
        <p id="${p}-eyebrow-en" class="wpop-eyebrow-en"></p>
        <p id="${p}-eyebrow-jp" class="wpop-eyebrow-jp"></p>
        <h2 id="${p}-title-en" class="wpop-title-en"></h2>
        <p id="${p}-title-jp" class="wpop-title-jp"></p>
        <p id="${p}-body-en" class="wpop-body-en"></p>
        <p id="${p}-body-jp" class="wpop-body-jp"></p>
        <div id="${p}-actions" class="wpop-actions"></div>
      </div>`;
  }

  function wpopSetText(el, text) {
    if (!el) return;
    if (text) { el.textContent = text; el.style.display = ''; }
    else      { el.textContent = '';   el.style.display = 'none'; }
  }

  function wpopSetIconImage(prefix, src, alt, variant) {
    const img = document.getElementById(prefix + '-icon-img');
    const orb = document.getElementById(prefix + '-icon-orb');
    const wrap = document.getElementById(prefix + '-icon-wrap');
    if (wrap) {
      wrap.classList.add('image-mode');
      wrap.classList.remove('orb-mode', 'image-feed', 'image-blocks', 'image-invaders',
        'image-destruction', 'image-happy', 'image-utsuroba', 'image-profile', 'image-grimmerglen');
      if (variant) wrap.classList.add(variant);
    }
    if (orb) orb.style.display = 'none';
    if (img) { img.src = src; img.alt = alt || ''; img.style.display = ''; }
  }

  function wpopSetIconOrb(prefix, background, glow) {
    const img = document.getElementById(prefix + '-icon-img');
    const orb = document.getElementById(prefix + '-icon-orb');
    const wrap = document.getElementById(prefix + '-icon-wrap');
    if (wrap) { wrap.classList.add('orb-mode'); wrap.classList.remove('image-mode'); }
    if (img) img.style.display = 'none';
    if (orb) {
      orb.style.display    = '';
      orb.style.background = background;
      orb.style.boxShadow  = glow || '';
    }
  }

  function wpopSetLock(prefix, show) {
    const badge = document.getElementById(prefix + '-lock-badge');
    if (badge) badge.style.display = show ? 'flex' : 'none';
  }

  function wpopButton(en, jp, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'wpop-btn';
    b.innerHTML = `<span>${en}</span><span class="wbtn-jp">${jp}</span>`;
    b.addEventListener('click', event => {
      if (window.UtsuSfx && typeof window.UtsuSfx.buttonPress === 'function') window.UtsuSfx.buttonPress();
      if (typeof onClick === 'function') onClick(event);
    });
    return b;
  }

  function wpopSetActions(prefix, buttons) {
    const el = document.getElementById(prefix + '-actions');
    if (!el) return;
    el.innerHTML = '';
    buttons.forEach(cfg => {
      const b = wpopButton(cfg.en, cfg.jp, cfg.onClick);
      if (cfg.border)     b.style.border     = cfg.border;
      if (cfg.color)      b.style.color      = cfg.color;
      if (cfg.background) b.style.background = cfg.background;
      if (cfg.boxShadow)  b.style.boxShadow  = cfg.boxShadow;
      el.appendChild(b);
    });
  }

  // Applies an accent-color theme to a popup box: border, glow,
  // the shimmer bar / corner CSS vars, and the title color.
  function wpopThemeBox(prefix, theme) {
    const box = document.getElementById(prefix + '-box');
    if (!box) return;
    box.style.background = theme.bg;
    box.style.border     = `1px solid ${theme.border}`;
    box.style.boxShadow  = theme.shadow ||
      `0 0 0 1px ${theme.accent1}44,0 0 40px ${theme.glow1},0 0 90px ${theme.glow2},inset 0 0 50px rgba(0,0,0,.5)`;
    box.style.setProperty('--wc1', theme.accent1);
    box.style.setProperty('--wc2', theme.accent2 || theme.accent1);
    const titleEn = document.getElementById(prefix + '-title-en');
    if (titleEn) { titleEn.style.color = theme.accent1; titleEn.style.textShadow = `0 0 16px ${theme.accent1}99`; }
    const eyebrowEn = document.getElementById(prefix + '-eyebrow-en');
    if (eyebrowEn) eyebrowEn.style.color = theme.accent1;
  }

  function openWpopOverlay(overlay, bg) {
    overlay.style.display    = 'flex';
    overlay.style.background = bg || 'rgba(0,0,0,0.86)';
    state.clickTarget = null;
    if (window.UtsuSfx && typeof window.UtsuSfx.popupOpen === 'function') window.UtsuSfx.popupOpen();
  }

  function closeWpopOverlay(overlay, delay) {
    overlay.style.background = 'rgba(0,0,0,0)';
    if (window.UtsuSfx && typeof window.UtsuSfx.popupClose === 'function') window.UtsuSfx.popupClose();
    setTimeout(() => { overlay.style.display = 'none'; }, delay || 300);
  }

  /* ═══════════════════════════════════════════
     BONUS TREES
  ═══════════════════════════════════════════ */
  const BONUS_TREES = [
    { id:'booha_invaders',      roomId:'room_07', x:1019, y:381, r:44, url:'booha_invaders.html', label:'INVADERS', color:'#44ff88', theme:'invaders', nameEN:'Booha Invaders',  nameJP:'ブーハー・インベーダーズ', nameKanji:'侵略者', descUnlocked:'You\'ve unlocked this game! Do you want to play?', descUnlockedJP:'このゲームがつかえます！あそびますか？', descUnlockedKanji:'このゲームが使えます。遊びますか？', descLocked:'It is still asleep. Get 2 stars in all nine games this week to wake it.', descLockedJP:'まだ ねむっているよ。こんしゅうの9つのゲームで、ぜんぶほしを2つとると、目をさますよ。', descLockedKanji:'まだ ねむっているよ。今週の9つのゲームで、ぜんぶ星を2つ取ると、目をさますよ。' },
    { id:'booha_blocks',       roomId:'room_02', x:1084, y:365,  r:44, url:'booha_blocks.html',       label:'BLOCKS',      color:'#44aaff', theme:'blocks',      nameEN:'Booha Blocks',       nameJP:'ブーハー・ブロック',       nameKanji:'積木',   descUnlocked:'You\'ve unlocked this game! Do you want to play?', descUnlockedJP:'このゲームがつかえます！あそびますか？', descUnlockedKanji:'このゲームが使えます。遊びますか？', descLocked:'It is still asleep. Get 2 stars in all nine games this week to wake it.', descLockedJP:'まだ ねむっているよ。こんしゅうの9つのゲームで、ぜんぶほしを2つとると、目をさますよ。', descLockedKanji:'まだ ねむっているよ。今週の9つのゲームで、ぜんぶ星を2つ取ると、目をさますよ。' },
    { id:'feed_booha',         roomId:'room_10', x:346,  y:389,  r:44, url:'feed_booha.html',         label:'FEED',        color:'#ff88cc', theme:'feed',        nameEN:'Feed Booha',         nameJP:'ブーハーにキャンディをあげよう', nameKanji:'給食', descUnlocked:'You\'ve unlocked this game! Do you want to play?', descUnlockedJP:'このゲームがつかえます！あそびますか？', descUnlockedKanji:'このゲームが使えます。遊びますか？', descLocked:'It is still asleep. Get 2 stars in all nine games this week to wake it.', descLockedJP:'まだ ねむっているよ。こんしゅうの9つのゲームで、ぜんぶほしを2つとると、目をさますよ。', descLockedKanji:'まだ ねむっているよ。今週の9つのゲームで、ぜんぶ星を2つ取ると、目をさますよ。' },
    { id:'booha_destruction',  roomId:'room_12', x:986,  y:361,  r:44, url:'booha_destruction.html',  label:'DESTROY',     color:'#ff6644', theme:'destruction', nameEN:'Booha Destruction',  nameJP:'ブーハー・デストラクション',   nameKanji:'破壊', descUnlocked:'You\'ve unlocked this game! Do you want to play?', descUnlockedJP:'このゲームがつかえます！あそびますか？', descUnlockedKanji:'このゲームが使えます。遊びますか？', descLocked:'It is still asleep. Get 2 stars in all nine games this week to wake it.', descLockedJP:'まだ ねむっているよ。こんしゅうの9つのゲームで、ぜんぶほしを2つとると、目をさますよ。', descLockedKanji:'まだ ねむっているよ。今週の9つのゲームで、ぜんぶ星を2つ取ると、目をさますよ。' },
    { id:'booha_dash',         roomId:'room_11', x:506,  y:416,  r:44, url:'booha-dash/play.html?from=karasuki', label:'DASH', color:'#ffd27a', theme:'dash', nameEN:'Booha Dash', nameJP:'ブーハー・ダッシュ', nameKanji:'疾走', descUnlocked:'You\'ve unlocked this game! Do you want to play?', descUnlockedJP:'このゲームがつかえます！あそびますか？', descUnlockedKanji:'このゲームが使えます。遊びますか？', descLocked:'It is still asleep. Get 2 stars in all nine games this week to wake it.', descLockedJP:'まだ ねむっているよ。こんしゅうの9つのゲームで、ぜんぶほしを2つとると、目をさますよ。', descLockedKanji:'まだ ねむっているよ。今週の9つのゲームで、ぜんぶ星を2つ取ると、目をさますよ。' },
   ];

  let bonusPopOverlay     = null;
  let bonusPopCurrentTree = null;

  const BONUS_THEMES = {
    invaders: { bg:'#060e0a', border:'#1a3d20', accent1:'#44ff88', accent2:'#ff9922', accent3:'#22ffcc', glow1:'rgba(68,255,136,.55)', glow2:'rgba(255,153,34,.35)', btnBorder:'rgba(68,255,136,.85)', btnColor:'#ccffdd', orbColors:['#44ff88','#22bb55','#ff9922'] },
    blocks:   { bg:'#060812', border:'#1a1a40', accent1:'#44aaff', accent2:'#aa44ff', accent3:'#88ddff', glow1:'rgba(68,170,255,.60)', glow2:'rgba(170,68,255,.40)', btnBorder:'rgba(68,170,255,.85)', btnColor:'#cce8ff', orbColors:['#44aaff','#aa44ff','#88ddff'] },
   mystery:     { bg:'#080810', border:'#3a1055', accent1:'#cc88ff', accent2:'#ffcc44', accent3:'#ffaacc', glow1:'rgba(160,40,220,.55)', glow2:'rgba(255,200,68,.3)',  btnBorder:'rgba(160,70,210,.9)',  btnColor:'#e8d8ff', orbColors:['#cc88ff','#aa44cc','#ffcc44'] },
    feed:        { bg:'#0e0610', border:'#3d1a30', accent1:'#ff88cc', accent2:'#ffaaee', accent3:'#ffccee', glow1:'rgba(255,136,204,.55)', glow2:'rgba(255,170,238,.35)', btnBorder:'rgba(255,136,204,.85)', btnColor:'#ffddee', orbColors:['#ff88cc','#ee44aa','#ffaaee'] },
    destruction: { bg:'#0e0800', border:'#3d1a00', accent1:'#ff6644', accent2:'#ffaa22', accent3:'#ffcc88', glow1:'rgba(255,102,68,.55)',  glow2:'rgba(255,170,34,.35)',  btnBorder:'rgba(255,102,68,.85)',  btnColor:'#ffddcc', orbColors:['#ff6644','#cc3311','#ffaa22'] },
    dash: { bg:'#100d24', border:'#604425', accent1:'#ffd27a', accent2:'#aa7cf2', accent3:'#ffe5b8', glow1:'rgba(255,210,122,.55)', glow2:'rgba(170,124,242,.35)', btnBorder:'rgba(255,210,122,.85)', btnColor:'#fff0cc', orbColors:['#ffd27a','#9f71df','#ff9d5c'] },
  };

  const BONUS_POP_IMAGES = {
    booha_destruction: { src: 'assets/destruction/optimized/booha_helmet_256.webp', alt: 'Booha helmet' },
    booha_dash:        { src: 'booha-dash/art/lantern.webp',                   alt: 'Booha Dash lantern' },
    feed_booha:        { src: 'assets/feed/boo-eat.webp',                      alt: 'Booha eating' },
    booha_invaders:    { src: 'assets/invaders/bug-1.webp',                     alt: 'Booha invader' },
    booha_blocks:      { src: 'assets/blocks/red_block.webp',                   alt: 'Red block' },
  };

  function injectBonusPopOverlay() {
    if (bonusPopOverlay) return;
    bonusPopOverlay = document.createElement('div');
    bonusPopOverlay.id = 'bonus-pop-overlay';
    bonusPopOverlay.className = 'wpop-overlay';
    bonusPopOverlay.innerHTML = wpopMarkup('bonus-pop');
    document.body.appendChild(bonusPopOverlay);
    document.getElementById('bonus-pop-close').addEventListener('click', closeBonusPop);
    bonusPopOverlay.addEventListener('click', e => { if (e.target === bonusPopOverlay) closeBonusPop(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && isBonusPopOpen()) closeBonusPop(); });
  }

  function openBonusPop(tree) {
    if (openDoor(tree.id, _bonusUnlocked(tree.id), () => {
      try { sessionStorage.setItem('booha_bonus_return_room', tree.roomId); } catch (_) {}
      window.location.href = tree.url;
    }, () => { bonusPopCooldownUntil = performance.now() + POPUP_COOLDOWN_MS; })) return;
    bonusPopCurrentTree = tree;
    const unlocked = _bonusUnlocked(tree.id);
    if (!unlocked && window.UtsuSfx && typeof window.UtsuSfx.lockedRattle === 'function') window.UtsuSfx.lockedRattle();
    const t = BONUS_THEMES[tree.theme] || BONUS_THEMES.mystery;
    wpopThemeBox('bonus-pop', t);

    const bonusImage = BONUS_POP_IMAGES[tree.id];
    if (bonusImage) {
      wpopSetIconImage('bonus-pop', bonusImage.src, bonusImage.alt, `image-${tree.theme}`);
    } else {
      wpopSetIconOrb('bonus-pop',
        `radial-gradient(circle at 35% 32%,#ffffff,${t.orbColors[0]},${t.orbColors[1]})`,
        `0 0 14px ${t.orbColors[0]}cc,0 0 32px ${t.orbColors[0]}88,0 0 60px ${t.orbColors[1]}55`);
    }
    wpopSetLock('bonus-pop', !unlocked);

    wpopSetText(document.getElementById('bonus-pop-eyebrow-en'), unlocked ? 'GAME UNLOCKED' : 'GAME LOCKED');
    const eyebrowJp = document.getElementById('bonus-pop-eyebrow-jp');
    wpopSetText(eyebrowJp, unlocked ? 'ゲーム解放ずみ' : 'ゲームはロック中');
    eyebrowJp.style.color = t.accent3;

    wpopSetText(document.getElementById('bonus-pop-title-en'), tree.nameEN);
    const jpEl = document.getElementById('bonus-pop-title-jp');
    wpopSetText(jpEl, tree.nameJP);
    jpEl.style.color = t.accent3;

    const bodyEn = document.getElementById('bonus-pop-body-en');
    const bodyJp = document.getElementById('bonus-pop-body-jp');
    bodyEn.style.color = '#ffffff'; bodyJp.style.color = '#ffffff';
    if (unlocked) { wpopSetText(bodyEn, tree.descUnlocked); wpopSetText(bodyJp, tree.descUnlockedJP); }
    else          { wpopSetText(bodyEn, tree.descLocked);   wpopSetText(bodyJp, tree.descLockedJP);   }

    if (unlocked) {
      wpopSetActions('bonus-pop', [
        { en: 'Yes', jp: 'はい', border: `1.5px solid ${t.btnBorder}`, color: t.btnColor, background: `${t.accent1}1e`,
          onClick: () => { try { sessionStorage.setItem('booha_bonus_return_room', tree.roomId); } catch(_) {} window.location.href = tree.url; } },
        { en: 'No', jp: 'いいえ', border: `1.5px solid ${t.accent1}44`, color: `${t.accent3}99`,
          onClick: closeBonusPop }
      ]);
    } else {
      wpopSetActions('bonus-pop', [
        { en: 'OK', jp: 'わかった', border: `1.5px solid ${t.btnBorder}`, color: t.btnColor, background: `${t.accent1}1e`,
          onClick: closeBonusPop }
      ]);
    }

    openWpopOverlay(bonusPopOverlay, 'rgba(0,0,0,0.85)');
  }

  function closeBonusPop() {
    closeWpopOverlay(bonusPopOverlay, 300);
    bonusPopCurrentTree   = null;
    bonusPopCooldownUntil = performance.now() + POPUP_COOLDOWN_MS;
  }

  function isBonusPopOpen() { return bonusPopOverlay && bonusPopOverlay.style.display === 'flex'; }

  function _bonusUnlocked(bonusId) {
    if (window.__devAllGames) return true;
    try { if (window.BoohaAdventure && BoohaAdventure.unlocks) return BoohaAdventure.unlocks.isBonusGameUnlocked(bonusId); } catch (_) {}
    return false;
  }

  function handleBonusTreeInteraction(tree) { openBonusPop(tree); }

  function checkBonusTrees() {
    if (performance.now() < bonusPopCooldownUntil) return;
    const trees = BONUS_TREES.filter(t => t.roomId === state.roomId);
    if (!trees.length || state.distMovedSinceSpawn < ARROW_MOVE_THRESHOLD) return;
    for (const tree of trees) {
      if (Math.hypot(state.x - tree.x, state.y - tree.y) <= tree.r) { handleBonusTreeInteraction(tree); state.clickTarget = null; return; }
    }
  }

  function clickBonusTree(worldX, worldY) {
    if (performance.now() < bonusPopCooldownUntil) return false;
    const trees = BONUS_TREES.filter(t => t.roomId === state.roomId);
    for (const tree of trees) { if (Math.hypot(worldX - tree.x, worldY - tree.y) <= tree.r) { handleBonusTreeInteraction(tree); return true; } }
    return false;
  }

  function drawBonusTrees(now) {
    const trees = BONUS_TREES.filter(t => t.roomId === state.roomId);
    if (!trees.length) return;
    const sec = now / 1000;
    const moveReveal = Math.min(1, state.distMovedSinceSpawn / ARROW_MOVE_THRESHOLD);
    trees.forEach(tree => {
      const unlocked = _bonusUnlocked(tree.id);
      const t        = BONUS_THEMES[tree.theme] || BONUS_THEMES.mystery;
      const pulse    = 0.5 + 0.5 * Math.sin(sec * 2.1);
      const pulse2   = 0.5 + 0.5 * Math.sin(sec * 1.4 + 1.1);
      const bounce   = Math.sin(sec * 1.8) * 6;
      ctx.save();
      if (unlocked) {
        const cloud = ctx.createRadialGradient(tree.x, tree.y + bounce, 0, tree.x, tree.y + bounce, 88);
        cloud.addColorStop(0, t.accent1+'55'); cloud.addColorStop(0.4, t.accent1+'22'); cloud.addColorStop(0.7, t.accent2+'11'); cloud.addColorStop(1, 'transparent');
        ctx.globalAlpha = moveReveal * (0.55 + pulse * 0.3); ctx.fillStyle = cloud;
        ctx.beginPath(); ctx.arc(tree.x, tree.y + bounce, 88, 0, Math.PI * 2); ctx.fill();
        const mid = ctx.createRadialGradient(tree.x, tree.y + bounce, 14, tree.x, tree.y + bounce, 52);
        mid.addColorStop(0, 'transparent'); mid.addColorStop(0.4, t.accent2+'33'); mid.addColorStop(0.7, t.accent2+'55'); mid.addColorStop(1, 'transparent');
        ctx.globalAlpha = moveReveal * (0.4 + pulse2 * 0.3); ctx.fillStyle = mid;
        ctx.beginPath(); ctx.arc(tree.x, tree.y + bounce, 52, 0, Math.PI * 2); ctx.fill();
        for (let i = 0; i < 6; i++) {
          const ring = i < 3 ? 28 : 42; const speed = i < 3 ? 0.9 : -0.6;
          const angle = sec * speed + (i / 3) * Math.PI * 2;
          const sx = tree.x + Math.cos(angle) * ring; const sy = tree.y + bounce + Math.sin(angle) * ring;
          const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(sec * 5.5 + i * 1.3));
          const sCol    = i % 2 === 0 ? t.accent1 : t.accent2;
          ctx.globalAlpha = moveReveal * twinkle * (0.7 + pulse * 0.25);
          ctx.fillStyle = sCol; ctx.shadowBlur = 8; ctx.shadowColor = sCol;
          ctx.beginPath(); ctx.arc(sx, sy, 1.8 + pulse * 0.8, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
        }
        const coreR = 10 + pulse * 5;
        const core  = ctx.createRadialGradient(tree.x - 2, tree.y + bounce - 2, 0, tree.x, tree.y + bounce, coreR * 1.8);
        core.addColorStop(0, '#ffffff'); core.addColorStop(0.25, t.accent1); core.addColorStop(0.6, t.accent2+'aa'); core.addColorStop(1, 'transparent');
        ctx.globalAlpha = moveReveal * (0.92 + pulse * 0.07); ctx.shadowBlur = 24 + pulse * 18; ctx.shadowColor = t.accent1;
        ctx.fillStyle = core; ctx.beginPath(); ctx.arc(tree.x, tree.y + bounce, coreR * 1.8, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
        
      } else {
  const t      = BONUS_THEMES[tree.theme] || BONUS_THEMES.mystery;
  const pulse  = 0.5 + 0.5 * Math.sin(sec * 1.4);
  const bounce = Math.sin(sec * 1.4) * 4;
  const lockGlow = ctx.createRadialGradient(tree.x, tree.y + bounce, 0, tree.x, tree.y + bounce, 55);
  lockGlow.addColorStop(0, t.accent1 + '28');
  lockGlow.addColorStop(0.5, t.accent1 + '0e');
  lockGlow.addColorStop(1, 'transparent');
  ctx.globalAlpha = moveReveal * (0.5 + pulse * 0.2); ctx.fillStyle = lockGlow;
  ctx.beginPath(); ctx.arc(tree.x, tree.y + bounce, 55, 0, Math.PI * 2); ctx.fill();
  const coreR = 6 + pulse * 2;
  const core  = ctx.createRadialGradient(tree.x, tree.y + bounce, 0, tree.x, tree.y + bounce, coreR);
  core.addColorStop(0, '#ffffff');
  core.addColorStop(0.4, t.accent1 + '88');
  core.addColorStop(1, 'transparent');
  ctx.globalAlpha = moveReveal * (0.28 + pulse * 0.12);
  ctx.shadowBlur = 10 + pulse * 6; ctx.shadowColor = t.accent1;
  ctx.fillStyle = core; ctx.beginPath(); ctx.arc(tree.x, tree.y + bounce, coreR, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = moveReveal * (0.18 + pulse * 0.08);
  ctx.strokeStyle = t.accent1 + '55'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(tree.x, tree.y + bounce, 18, 0, Math.PI * 2); ctx.stroke();
}
      
      ctx.restore();
    });
  }

 /* ═══════════════════════════════════════════
     HAPPY HOUSE PORTAL
  ═══════════════════════════════════════════ */
 
  // Warm amber/coral funhouse palette — was an exact copy of the profile
  // portal's colors, so the two were visually indistinguishable on the map.
  const HAPPY_HOUSE_PORTAL_COLORS = ['#ff9a3c','#ffcf5c','#ff5e7e','#ff7b54','#ffb347','#ff477e'];
 
  function drawHappyHouseOrb(now) {
    if (state.roomId !== HAPPY_HOUSE_PORTAL.roomId) return;
    const sec    = now / 1000;
    const cx     = HAPPY_HOUSE_PORTAL.x;
    const cy     = HAPPY_HOUSE_PORTAL.y;
    const moveReveal = Math.min(1, state.distMovedSinceSpawn / ARROW_MOVE_THRESHOLD);
 
    const cycleT = (sec * 0.28) % HAPPY_HOUSE_PORTAL_COLORS.length;
    const idx0   = Math.floor(cycleT) % HAPPY_HOUSE_PORTAL_COLORS.length;
    const idx1   = (idx0 + 1) % HAPPY_HOUSE_PORTAL_COLORS.length;
    const t      = cycleT - Math.floor(cycleT);
    const col    = lerpHex(HAPPY_HOUSE_PORTAL_COLORS[idx0], HAPPY_HOUSE_PORTAL_COLORS[idx1], t);
    const col2   = lerpHex(
      HAPPY_HOUSE_PORTAL_COLORS[(idx1 + 1) % HAPPY_HOUSE_PORTAL_COLORS.length],
      HAPPY_HOUSE_PORTAL_COLORS[(idx1 + 2) % HAPPY_HOUSE_PORTAL_COLORS.length], t
    );
 
    const pulse  = 0.5 + 0.5 * Math.sin(sec * 2.6);
    const pulse2 = 0.5 + 0.5 * Math.sin(sec * 1.8 + 1.2);
    const bob    = Math.sin(sec * 1.4) * 5;
 
    ctx.save();
 
    // Outer ambient glow
    const ambient = ctx.createRadialGradient(cx, cy + bob, 0, cx, cy + bob, 72);
    ambient.addColorStop(0,   col + '00');
    ambient.addColorStop(0.3, col + '28');
    ambient.addColorStop(0.6, col + '44');
    ambient.addColorStop(1,   'transparent');
    ctx.globalAlpha = moveReveal * (0.55 + pulse * 0.35);
    ctx.fillStyle   = ambient;
    ctx.beginPath(); ctx.arc(cx, cy + bob, 72, 0, Math.PI * 2); ctx.fill();
 
    // Secondary colour cloud
    const cloud2 = ctx.createRadialGradient(cx, cy + bob, 0, cx, cy + bob, 52);
    cloud2.addColorStop(0,    col2 + '00');
    cloud2.addColorStop(0.25, col2 + '22');
    cloud2.addColorStop(0.55, col2 + '38');
    cloud2.addColorStop(1,    'transparent');
    ctx.globalAlpha = moveReveal * (0.4 + pulse2 * 0.3);
    ctx.fillStyle   = cloud2;
    ctx.beginPath(); ctx.arc(cx, cy + bob, 52, 0, Math.PI * 2); ctx.fill();
 
    // Energy ring
    const innerR = 10 + pulse * 6;
    const energy = ctx.createRadialGradient(cx, cy + bob, 0, cx, cy + bob, innerR * 2.8);
    energy.addColorStop(0,    'transparent');
    energy.addColorStop(0.25, col + '55');
    energy.addColorStop(0.55, col + 'cc');
    energy.addColorStop(0.75, col + '66');
    energy.addColorStop(1,    'transparent');
    ctx.globalAlpha = moveReveal * (0.85 + pulse * 0.13);
    ctx.shadowBlur  = 18 + pulse * 16; ctx.shadowColor = col;
    ctx.fillStyle   = energy;
    ctx.beginPath(); ctx.arc(cx, cy + bob, innerR * 2.8, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur  = 0;
 
    // Orbiting confetti — alternating dots and tiny tumbling squares,
    // a festive funhouse touch distinct from the profile portal's
    // plain energy-dot ring (the two used to share this exact loop).
    const dotCount = 8;
    for (let d = 0; d < dotCount; d++) {
      const ringR  = 18 + pulse * 4 + (d % 2) * 8;
      const speed  = d % 2 === 0 ? 0.7 : -0.5;
      const angle  = (sec * speed) + (d / dotCount) * Math.PI * 2;
      const dx     = cx + Math.cos(angle) * ringR;
      const dy     = cy + bob + Math.sin(angle) * ringR;
      const sparkA = 0.3 + 0.7 * Math.abs(Math.sin(sec * 2.5 + d * 0.8));
      const sparkR = 1.4 + pulse * 1.1;
      ctx.globalAlpha = moveReveal * sparkA;
      const sparkCol = d % 2 === 0 ? col : col2;
      ctx.fillStyle  = sparkCol; ctx.shadowBlur = 8; ctx.shadowColor = sparkCol;
      if (d % 3 === 0) {
        ctx.save(); ctx.translate(dx, dy); ctx.rotate(sec * 3 + d);
        ctx.fillRect(-sparkR, -sparkR, sparkR * 2, sparkR * 2);
        ctx.restore();
      } else {
        ctx.beginPath(); ctx.arc(dx, dy, sparkR, 0, Math.PI * 2); ctx.fill();
      }
      ctx.shadowBlur = 0;
    }

    // Sweep arcs
    for (let w = 0; w < 3; w++) {
      const wAngle = (sec * 0.4) + (w / 3) * Math.PI * 2;
      const wR     = 14 + pulse2 * 5;
      ctx.globalAlpha = moveReveal * (0.18 + pulse * 0.14);
      ctx.strokeStyle = w % 2 === 0 ? col : col2;
      ctx.lineWidth   = 1.5; ctx.shadowBlur = 10; ctx.shadowColor = col;
      ctx.beginPath(); ctx.arc(cx, cy + bob, wR, wAngle, wAngle + Math.PI * 0.7); ctx.stroke();
      ctx.shadowBlur  = 0;
    }
 
    ctx.restore();
  }
 
  /* ── Happy House popup DOM ── */
  let happyHousePopOverlay = null;
 
  function injectHappyHousePop() {
    if (happyHousePopOverlay) return;
    happyHousePopOverlay = document.createElement('div');
    happyHousePopOverlay.id = 'happy-house-pop-overlay';
    happyHousePopOverlay.className = 'wpop-overlay';
    happyHousePopOverlay.innerHTML = wpopMarkup('happy-house-pop');
    document.body.appendChild(happyHousePopOverlay);
    document.getElementById('happy-house-pop-close').addEventListener('click', closeHappyHousePop);
    happyHousePopOverlay.addEventListener('click', e => { if (e.target === happyHousePopOverlay) closeHappyHousePop(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && isHappyHousePopOpen()) closeHappyHousePop(); });
  }

  // Warm amber/coral funhouse identity — matches the map orb above,
  // and no longer borrows Utsuroba's purple.
  const HAPPY_HOUSE_THEME = {
    bg: 'linear-gradient(160deg,#1a0e05 0%,#2a1206 55%,#160a02 100%)',
    border: 'rgba(255,154,60,.55)',
    accent1: '#ff9a3c', accent2: '#ff5e7e', accent3: '#ffcf5c',
    glow1: 'rgba(255,154,60,.6)', glow2: 'rgba(255,94,126,.4)',
    btnBorder: 'rgba(255,154,60,.9)', btnColor: '#ffe6c2',
  };

  function openHappyHousePop() {
    if (openDoor('happy', true, _startHappyHouseTransition, () => { happyHouseCooldownUntil = performance.now() + POPUP_COOLDOWN_MS; })) return;
    wpopThemeBox('happy-house-pop', HAPPY_HOUSE_THEME);
    wpopSetIconImage('happy-house-pop', 'assets/happy_house/mister_happy-2.webp', 'Mister Happy', 'image-happy');
    wpopSetLock('happy-house-pop', false);

    wpopSetText(document.getElementById('happy-house-pop-eyebrow-en'), 'AN INVITATION');
    const eyebrowJp = document.getElementById('happy-house-pop-eyebrow-jp');
    wpopSetText(eyebrowJp, 'しょうたい');
    eyebrowJp.style.color = HAPPY_HOUSE_THEME.accent3;

    wpopSetText(document.getElementById('happy-house-pop-title-en'), '');
    wpopSetText(document.getElementById('happy-house-pop-title-jp'), '');

    const bodyEn = document.getElementById('happy-house-pop-body-en');
    const bodyJp = document.getElementById('happy-house-pop-body-jp');
    bodyEn.style.color = '#fff0dd'; bodyJp.style.color = '#e8cbb0';
    wpopSetText(bodyEn, "Do you want to go into Mister Happy's house?");
    wpopSetText(bodyJp, 'ミスター・ハッピーの家に入りますか？');

    wpopSetActions('happy-house-pop', [
      { en: 'Yes', jp: 'はい', border: `1.5px solid ${HAPPY_HOUSE_THEME.btnBorder}`, color: HAPPY_HOUSE_THEME.btnColor, background: `${HAPPY_HOUSE_THEME.accent1}22`,
        onClick: _startHappyHouseTransition },
      { en: 'No', jp: 'いいえ', border: `1.5px solid ${HAPPY_HOUSE_THEME.accent1}44`, color: `${HAPPY_HOUSE_THEME.accent3}99`,
        onClick: closeHappyHousePop }
    ]);

    openWpopOverlay(happyHousePopOverlay, 'rgba(0,0,0,0.88)');
  }

  function closeHappyHousePop() {
    happyHouseCooldownUntil = performance.now() + POPUP_COOLDOWN_MS;
    closeWpopOverlay(happyHousePopOverlay, 300);
  }

  function isHappyHousePopOpen() {
    return happyHousePopOverlay && happyHousePopOverlay.style.display === 'flex';
  }
 
  function _startHappyHouseTransition() {
    _unlockIntro();
    happyHousePopOverlay.style.background = 'rgba(0,0,0,0)';
    happyHousePopOverlay.style.display    = 'none';
    state.clickTarget = null; state.moving = false;
    MUSIC.park();
    const fadeEl = document.getElementById('kara-fade');
    fadeEl.style.transition = `opacity ${FADE_MS}ms ease-in`;
    fadeEl.style.opacity    = '1';
    setTimeout(() => {
      try { sessionStorage.setItem('happy_house_return_room', HAPPY_HOUSE_PORTAL.roomId); } catch (_) {}
      _playHappyHouseVideo();
    }, FADE_MS + 60);
  }
 
  function _playHappyHouseVideo() {
    // Portal intros play on the first visit of the week (js/core/intro-videos.js).
    if (window.BoohaIntroVideos && !BoohaIntroVideos.shouldPlay('happyHouse')) {
      window.location.href = HAPPY_HOUSE_PORTAL.href;
      return;
    }
    _playPortalIntro('happyHouse', HAPPY_HOUSE_PORTAL.href);
  }

  // Portal intros (js/core/intro-player.js). _unlockIntro() runs inside the
  // Yes tap so iPads allow the sound; the intro plays once the fade is black,
  // then the portal opens. It counts as seen for the week only if it played or
  // was skipped; a failed load or a missing player opens the portal directly.
  function _unlockIntro() {
    try { if (window.BoohaIntroPlayer) BoohaIntroPlayer.unlock(); } catch (_) {}
  }
  function _playPortalIntro(id, href) {
    let gone = false;
    const go = () => { if (gone) return; gone = true; window.location.href = href; };
    if (!window.BoohaIntroPlayer) { go(); return; }
    BoohaIntroPlayer.play(id).then(result => {
      if (result !== 'error' && window.BoohaIntroVideos) BoohaIntroVideos.markSeen(id);
      go();
    }, go);
  }
 
  function checkHappyHousePortal() {
    if (state.roomId !== HAPPY_HOUSE_PORTAL.roomId) return;
    if (performance.now() < happyHouseCooldownUntil) return;
    if (state.distMovedSinceSpawn < ARROW_MOVE_THRESHOLD) return;
    if (Math.hypot(state.x - HAPPY_HOUSE_PORTAL.x, state.y - HAPPY_HOUSE_PORTAL.y) <= HAPPY_HOUSE_PORTAL.r) {
      state.clickTarget = null; state.moving = false; openHappyHousePop();
    }
  }
 
  function clickCheckHappyHousePortal(worldX, worldY) {
    if (state.roomId !== HAPPY_HOUSE_PORTAL.roomId) return false;
    if (performance.now() < happyHouseCooldownUntil) return false;
    if (Math.hypot(worldX - HAPPY_HOUSE_PORTAL.x, worldY - HAPPY_HOUSE_PORTAL.y) <= HAPPY_HOUSE_PORTAL.r) {
      openHappyHousePop(); return true;
    }
    return false;
  }

  
  /* ═══════════════════════════════════════════
     UTSUROBA PORTAL
  ═══════════════════════════════════════════ */
  function drawUtsurobPortalMarker(now) {
    if (state.roomId !== UTSUROBA_PORTAL.roomId) return;
    const sec        = now / 1000;
    const moveReveal = Math.max(0.18, Math.min(1, state.distMovedSinceSpawn / ARROW_MOVE_THRESHOLD));
    const cx       = UTSUROBA_PORTAL.x, cy = UTSUROBA_PORTAL.y;
    const unlocked = _utsurobaCurriculumUnlocked();
    // An unlocked entrance must remain readable before Booha moves. Movement
    // can still reveal the locked state gradually, but it should never dim an
    // available world gate.
    const masterAlpha = unlocked ? 1 : moveReveal * 0.38;
    const pulse  = 0.5 + 0.5 * Math.sin(sec * 1.1);
    const pulse2 = 0.5 + 0.5 * Math.sin(sec * 1.7 + 0.8);
    const bob    = Math.sin(sec * 1.3) * 4;
    ctx.save();
    const hazeR = 72 + pulse * 10;
    const haze  = ctx.createRadialGradient(cx, cy + bob, 0, cx, cy + bob, hazeR);
    haze.addColorStop(0, 'rgba(255,248,220,0.22)'); haze.addColorStop(0.45, 'rgba(255,220,100,0.12)'); haze.addColorStop(1, 'transparent');
    ctx.globalAlpha = masterAlpha * (0.6 + pulse * 0.3); ctx.fillStyle = haze;
    ctx.beginPath(); ctx.arc(cx, cy + bob, hazeR, 0, Math.PI * 2); ctx.fill();
    if (unlocked) {
      const rings = [{ r: 32, speed: 0.55, dotR: 2.2, count: 5 }, { r: 46, speed: -0.38, dotR: 1.6, count: 7 }];
      rings.forEach(ring => {
        for (let i = 0; i < ring.count; i++) {
          const angle   = sec * ring.speed + (i / ring.count) * Math.PI * 2;
          const dx      = cx + Math.cos(angle) * ring.r;
          const dy      = cy + bob + Math.sin(angle) * ring.r * 0.55;
          const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(sec * 4.5 + i * 1.4));
          ctx.globalAlpha = masterAlpha * twinkle * 0.85;
          ctx.fillStyle   = i % 2 === 0 ? '#ffd966' : '#fff8d0';
          ctx.shadowBlur  = 6; ctx.shadowColor = '#ffd966';
          ctx.beginPath(); ctx.arc(dx, dy, ring.dotR, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
        }
      });
    }
    const midR = 18 + pulse2 * 6;
    const midG = ctx.createRadialGradient(cx, cy + bob, midR * 0.2, cx, cy + bob, midR);
    midG.addColorStop(0, 'rgba(255,240,160,0.55)'); midG.addColorStop(0.6, 'rgba(255,200,60,0.28)'); midG.addColorStop(1, 'transparent');
    ctx.globalAlpha = masterAlpha * (0.7 + pulse * 0.25); ctx.fillStyle = midG;
    ctx.beginPath(); ctx.arc(cx, cy + bob, midR, 0, Math.PI * 2); ctx.fill();
    const coreR = 9 + pulse * 3.5;
    const core  = ctx.createRadialGradient(cx - coreR * 0.3, cy + bob - coreR * 0.3, 0, cx, cy + bob, coreR);
    core.addColorStop(0, '#ffffff'); core.addColorStop(0.3, '#fffde8'); core.addColorStop(0.65, '#ffd966'); core.addColorStop(1, '#c8860a');
    ctx.globalAlpha = masterAlpha * (0.95 + pulse * 0.05); ctx.shadowBlur = 22 + pulse * 18; ctx.shadowColor = '#ffeea0';
    ctx.fillStyle = core; ctx.beginPath(); ctx.arc(cx, cy + bob, coreR, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    ctx.globalAlpha = masterAlpha * (0.6 + pulse2 * 0.25); ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(cx - coreR * 0.3, cy + bob - coreR * 0.3, coreR * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  let utsurubaPopOverlay = null;

  function injectUtsuobaPopOverlay() {
    if (utsurubaPopOverlay) return;
    utsurubaPopOverlay = document.createElement('div');
    utsurubaPopOverlay.id = 'utsuroba-pop-overlay';
    utsurubaPopOverlay.className = 'wpop-overlay';
    utsurubaPopOverlay.innerHTML = wpopMarkup('utsuroba-pop');
    document.body.appendChild(utsurubaPopOverlay);
    document.getElementById('utsuroba-pop-close').addEventListener('click', closeUtsurobaPopClose);
    utsurubaPopOverlay.addEventListener('click', e => { if (e.target === utsurubaPopOverlay) closeUtsurobaPopClose(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && isUtsuobaPopOpen()) closeUtsurobaPopClose(); });
  }

  // Utsuroba keeps its established deep-violet "sealed world" identity.
  const UTSUROBA_THEME = {
    bg: 'linear-gradient(160deg,#06000f 0%,#0c0018 60%,#04000a 100%)',
    border: 'rgba(120,0,200,.45)',
    accent1: '#b866ff', accent2: '#66c8ff', accent3: '#d8b8f8',
    glow1: 'rgba(60,0,110,.85)', glow2: 'rgba(30,0,70,.6)',
    btnBorder: 'rgba(160,60,255,.85)', btnColor: '#e0c0ff',
    shadow: '0 0 0 1px rgba(100,0,160,.4),0 0 50px rgba(60,0,110,.85),0 0 110px rgba(30,0,70,.6),0 0 200px rgba(15,0,40,.4),inset 0 0 80px rgba(0,0,0,.6)',
  };

  const UTSUROBA_LOCKED_COPY = {
    en: 'Something waits behind this light.\nComplete nine lessons in one path\nthis week before it will open to you.',
    jp: 'この光の奥に、何かが待っている。\n今週、ひとつの道で九つの学びを終えよ。\nそれまで、ここは開かない。',
  };
  const UTSUROBA_UNLOCKED_COPY = {
    en: 'A new world has opened.\nDo you want to enter Utsuroba?',
    jp: '新しい世界が開いた。\nうつろばに入りますか？',
  };

  function openUtsuobaPopup() {
    if (openDoor('utsuroba', _utsurobaCurriculumUnlocked(), startUtsuobaTransition, () => { utsurobaCooldownUntil = performance.now() + POPUP_COOLDOWN_MS; })) return;
    const unlocked = _utsurobaCurriculumUnlocked();
    if (!unlocked && window.UtsuSfx && typeof window.UtsuSfx.lockedRattle === 'function') window.UtsuSfx.lockedRattle();
    wpopThemeBox('utsuroba-pop', UTSUROBA_THEME);
    wpopSetIconImage('utsuroba-pop', 'assets/img/utsuroba_icon.webp', 'Utsuroba', 'image-utsuroba');
    wpopSetLock('utsuroba-pop', false);
    wpopSetText(document.getElementById('utsuroba-pop-title-en'), '');
    wpopSetText(document.getElementById('utsuroba-pop-title-jp'), '');

    const eyebrowEn = document.getElementById('utsuroba-pop-eyebrow-en');
    const eyebrowJp = document.getElementById('utsuroba-pop-eyebrow-jp');
    const bodyEn    = document.getElementById('utsuroba-pop-body-en');
    const bodyJp    = document.getElementById('utsuroba-pop-body-jp');

    if (unlocked) {
      wpopSetText(eyebrowEn, 'A NEW WORLD');
      wpopSetText(eyebrowJp, '新しい世界'); eyebrowJp.style.color = UTSUROBA_THEME.accent3;
      bodyEn.style.color = '#d8b8f8'; bodyEn.style.textShadow = '0 0 24px rgba(180,80,255,.45)';
      bodyJp.style.color = '#c0a0e8';
      wpopSetText(bodyEn, UTSUROBA_UNLOCKED_COPY.en);
      wpopSetText(bodyJp, UTSUROBA_UNLOCKED_COPY.jp);
      wpopSetActions('utsuroba-pop', [
        { en: 'Yes', jp: 'はい', border: `1px solid ${UTSUROBA_THEME.btnBorder}`, color: UTSUROBA_THEME.btnColor,
          background: 'rgba(60,0,100,.35)', boxShadow: '0 0 18px rgba(140,40,220,.3)', onClick: startUtsuobaTransition },
        { en: 'No', jp: 'いいえ', border: '1px solid rgba(60,20,80,.65)', color: '#c0a0e0', onClick: closeUtsurobaPopClose }
      ]);
    } else {
      wpopSetText(eyebrowEn, 'SEALED');
      wpopSetText(eyebrowJp, '封印'); eyebrowJp.style.color = 'rgba(180,130,230,.85)';
      bodyEn.style.color = '#c8b8d8'; bodyEn.style.textShadow = 'none';
      bodyJp.style.color = '#a890c0';
      wpopSetText(bodyEn, UTSUROBA_LOCKED_COPY.en);
      wpopSetText(bodyJp, UTSUROBA_LOCKED_COPY.jp);
      wpopSetActions('utsuroba-pop', [
        { en: 'Close', jp: '閉じる', border: '1px solid rgba(80,0,120,.5)', color: '#c0a0e0', onClick: closeUtsurobaPopClose }
      ]);
    }

    openWpopOverlay(utsurubaPopOverlay, 'rgba(0,0,0,0.88)');
  }

  function closeUtsurobaPopClose() {
    utsurobaCooldownUntil = performance.now() + POPUP_COOLDOWN_MS;
    closeWpopOverlay(utsurubaPopOverlay, 400);
  }

  function isUtsuobaPopOpen() { return utsurubaPopOverlay && utsurubaPopOverlay.style.display === 'flex'; }

  function startUtsuobaTransition() {
    _unlockIntro();
    utsurubaPopOverlay.style.background = 'rgba(0,0,0,0)'; utsurubaPopOverlay.style.display = 'none';
    state.clickTarget = null; state.moving = false;
    MUSIC.park();
    const fadeEl = document.getElementById('kara-fade');
    fadeEl.style.transition = `opacity ${FADE_MS}ms ease-in`; fadeEl.style.opacity = '1';
    setTimeout(() => {
      try { sessionStorage.setItem('utsuroba_return_room', 'room_15'); } catch (_) {}
      _playUtsuobaIntroVideo();
    }, FADE_MS + 60);
  }

  function _playUtsuobaIntroVideo() {
    // Portal intros play on the first visit of the week (js/core/intro-videos.js).
    if (window.BoohaIntroVideos && !BoohaIntroVideos.shouldPlay('utsuroba')) {
      window.location.href = window.__devUtsuroba ? `${UTSUROBA_PORTAL.href}?dev=1` : UTSUROBA_PORTAL.href;
      return;
    }
    _playPortalIntro('utsuroba', window.__devUtsuroba ? `${UTSUROBA_PORTAL.href}?dev=1` : UTSUROBA_PORTAL.href);
  }

  function checkUtsuobaPortal() {
    if (state.roomId !== UTSUROBA_PORTAL.roomId) return;
    if (performance.now() < utsurobaCooldownUntil) return;
    if (state.distMovedSinceSpawn < ARROW_MOVE_THRESHOLD) return;
    if (Math.hypot(state.x - UTSUROBA_PORTAL.x, state.y - UTSUROBA_PORTAL.y) <= UTSUROBA_PORTAL.r) {
      state.clickTarget = null; state.moving = false; openUtsuobaPopup();
    }
  }

  function clickCheckUtsuobaPortal(worldX, worldY) {
    if (state.roomId !== UTSUROBA_PORTAL.roomId) return false;
    if (performance.now() < utsurobaCooldownUntil) return false;
    if (Math.hypot(worldX - UTSUROBA_PORTAL.x, worldY - UTSUROBA_PORTAL.y) <= UTSUROBA_PORTAL.r) { openUtsuobaPopup(); return true; }
    return false;
  }

  /* ═══════════════════════════════════════════
     MUENBA PORTAL
  ═══════════════════════════════════════════ */
  function drawMuenbaOrb(now) {
    if (state.roomId !== MUENBA_PORTAL.roomId) return;
    const sec = now / 1000;
    const moveReveal = Math.max(0.18, Math.min(1, state.distMovedSinceSpawn / ARROW_MOVE_THRESHOLD));
    const unlocked = muenbaUnlocked();
    // Keep the locked orb quiet, but make the available entrance readable as
    // soon as the room is visible, even before Booha takes a movement step.
    const masterAlpha = unlocked ? 1 : moveReveal;
    const pulse = 0.5 + 0.5 * Math.sin(sec * 1.65);
    const pulse2 = 0.5 + 0.5 * Math.sin(sec * 2.7 + 1.2);
    const bob = Math.sin(sec * 1.25) * 3;
    const cx = MUENBA_PORTAL.x;
    const cy = MUENBA_PORTAL.y + bob;

    ctx.save();
    ctx.globalAlpha = masterAlpha;

    // Locked Muenba stays quiet. Once available, it becomes a vivid spectral
    // presence with a sickly mint edge and a violet shadow beneath it.
    const haze = ctx.createRadialGradient(cx, cy, 2, cx, cy, 78 + pulse * 9);
    haze.addColorStop(0, unlocked ? 'rgba(78,255,166,0.30)' : 'rgba(0,0,0,0.46)');
    haze.addColorStop(0.38, unlocked ? 'rgba(112,46,154,0.22)' : 'rgba(12,5,20,0.24)');
    haze.addColorStop(0.72, unlocked ? 'rgba(18,75,54,0.14)' : 'rgba(48,19,58,0.10)');
    haze.addColorStop(1, 'transparent');
    ctx.globalAlpha = masterAlpha * (0.72 + pulse * 0.16);
    ctx.fillStyle = haze;
    ctx.beginPath(); ctx.arc(cx, cy, 78 + pulse * 9, 0, Math.PI * 2); ctx.fill();

    ctx.globalAlpha = masterAlpha * (unlocked ? 0.58 + pulse2 * 0.20 : 0.34 + pulse2 * 0.18);
    ctx.strokeStyle = unlocked ? '#75f2b5' : '#9b7da9';
    ctx.lineWidth = unlocked ? 1.8 : 1.4;
    ctx.shadowBlur = unlocked ? 12 : 0;
    ctx.shadowColor = unlocked ? '#54d995' : 'transparent';
    ctx.beginPath(); ctx.arc(cx, cy, 30 + pulse2 * 5, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;

    const coreR = 16 + pulse * 3;
    const core = ctx.createRadialGradient(cx - 5, cy - 6, 1, cx, cy, coreR);
    core.addColorStop(0, unlocked ? '#f1fff5' : '#30243a');
    core.addColorStop(0.25, unlocked ? '#9df7bd' : '#0d0912');
    core.addColorStop(0.62, unlocked ? '#2c9d66' : '#020205');
    core.addColorStop(0.82, unlocked ? '#092216' : '#020205');
    core.addColorStop(1, unlocked ? '#010806' : '#000000');
    ctx.globalAlpha = masterAlpha * (0.92 + pulse * 0.06);
    ctx.fillStyle = core;
    ctx.shadowBlur = 18 + pulse * 12;
    ctx.shadowColor = unlocked ? 'rgba(49,239,145,0.92)' : 'rgba(76,36,92,0.72)';
    ctx.beginPath(); ctx.arc(cx, cy, coreR, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;

    ctx.globalAlpha = masterAlpha * (0.24 + pulse2 * 0.18);
    ctx.fillStyle = unlocked ? '#d8ffe8' : '#cbb2d5';
    ctx.beginPath(); ctx.arc(cx - coreR * 0.32, cy - coreR * 0.34, 2.2, 0, Math.PI * 2); ctx.fill();

    if (unlocked) {
      // Broken spirit marks and six tiny wisps give the orb a haunted shape
      // without adding images, particles, or per-frame allocations.
      ctx.globalAlpha = masterAlpha * (0.34 + pulse * 0.20);
      ctx.strokeStyle = '#c4ffe0';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 7]);
      ctx.beginPath(); ctx.arc(cx, cy, 41 + pulse * 3, sec * 0.35, sec * 0.35 + Math.PI * 1.45); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 47 + pulse2 * 3, -sec * 0.28 + 1.8, -sec * 0.28 + 1.8 + Math.PI * 1.05); ctx.stroke();
      ctx.setLineDash([]);

      for (let i = 0; i < 6; i++) {
        const angle = sec * (i % 2 ? -0.42 : 0.30) + i * Math.PI / 3;
        const radius = 38 + Math.sin(sec * 2 + i) * 4;
        const wx = cx + Math.cos(angle) * radius;
        const wy = cy + Math.sin(angle) * radius * 0.64 - 3;
        const mote = 1.4 + 0.8 * Math.abs(Math.sin(sec * 3.4 + i));
        ctx.globalAlpha = masterAlpha * (0.42 + 0.38 * Math.abs(Math.sin(sec * 3 + i)));
        ctx.fillStyle = i % 2 ? '#b6ffd2' : '#bd72e8';
        ctx.shadowBlur = 8;
        ctx.shadowColor = i % 2 ? '#54d995' : '#8f43bd';
        ctx.beginPath(); ctx.arc(wx, wy, mote, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
      }
    }
    ctx.restore();
  }

  function enterMuenba() {
    if (state.muenbaExiting) return;
    state.muenbaExiting = true;
    _unlockIntro();
    state.clickTarget = null;
    state.moving = false;
    try { sessionStorage.setItem('muenba_return_room', 'room_13'); } catch (_) {}
    MUSIC.park();
    const fadeEl = document.getElementById('kara-fade');
    fadeEl.style.transition = `opacity ${FADE_MS}ms ease-in`;
    fadeEl.style.opacity = '1';
    setTimeout(() => {
      _playMuenbaIntroVideo();
    }, FADE_MS + 60);
  }

  // Plays once the kara-fade is black, so the intro IS the transition.
  function _playMuenbaIntroVideo() {
    // Portal intros play on the first visit of the week (js/core/intro-videos.js).
    if (window.BoohaIntroVideos && !BoohaIntroVideos.shouldPlay('muenba')) {
      window.location.href = window.__devMuenba ? `${MUENBA_PORTAL.href}&dev=1` : MUENBA_PORTAL.href;
      return;
    }
    _playPortalIntro('muenba', window.__devMuenba ? `${MUENBA_PORTAL.href}&dev=1` : MUENBA_PORTAL.href);
  }

  function muenbaUnlocked() {
    // Muenba is live now and follows the same weekly nine-game gate as
    // Utsuroba. The unlock system also preserves the explicit dev bypass.
    if (window.__devMuenba) return true;
    return window.BoohaUnlockSystem &&
      typeof BoohaUnlockSystem.isMuenbaUnlocked === 'function'
      ? BoohaUnlockSystem.isMuenbaUnlocked()
      : false;
  }

  const MUENBA_THEME = {
    bg: 'linear-gradient(160deg,#020605 0%,#071512 58%,#010202 100%)',
    border: 'rgba(111,166,145,.46)',
    accent1: '#9ccbb6', accent2: '#536f66', accent3: '#c9ddd3',
    glow1: 'rgba(35,88,69,.72)', glow2: 'rgba(8,26,20,.86)',
    btnBorder: 'rgba(156,203,182,.82)', btnColor: '#e0f4e9',
    shadow: '0 0 0 1px rgba(111,166,145,.22),0 0 55px rgba(8,38,27,.92),0 0 130px rgba(0,0,0,.88),inset 0 0 80px rgba(0,0,0,.72)',
  };

  function injectMuenbaPopOverlay() {
    if (muenbaPopOverlay) return;
    muenbaPopOverlay = document.createElement('div');
    muenbaPopOverlay.id = 'muenba-pop-overlay';
    muenbaPopOverlay.className = 'wpop-overlay';
    muenbaPopOverlay.innerHTML = wpopMarkup('muenba-pop');
    document.body.appendChild(muenbaPopOverlay);
    document.getElementById('muenba-pop-close').addEventListener('click', closeMuenbaPopup);
    muenbaPopOverlay.addEventListener('click', event => {
      if (event.target === muenbaPopOverlay) closeMuenbaPopup();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && isMuenbaPopupOpen()) closeMuenbaPopup();
    });
  }

  function openMuenbaPopup() {
    if (openDoor('muenba', muenbaUnlocked(), enterMuenba, () => { muenbaCooldownUntil = performance.now() + POPUP_COOLDOWN_MS; })) return;
    if (!muenbaPopOverlay) injectMuenbaPopOverlay();
    const unlocked = muenbaUnlocked();
    if (!unlocked && window.UtsuSfx && typeof window.UtsuSfx.lockedRattle === 'function') window.UtsuSfx.lockedRattle();
    wpopThemeBox('muenba-pop', MUENBA_THEME);
    wpopSetIconImage('muenba-pop', 'assets/img/muenba/muenba_logo.webp', 'Muenba', 'image-muenba');
    wpopSetText(document.getElementById('muenba-pop-title-en'), '');
    wpopSetText(document.getElementById('muenba-pop-title-jp'), '');

    const eyebrowEn = document.getElementById('muenba-pop-eyebrow-en');
    const eyebrowJp = document.getElementById('muenba-pop-eyebrow-jp');
    const bodyEn = document.getElementById('muenba-pop-body-en');
    const bodyJp = document.getElementById('muenba-pop-body-jp');
    eyebrowJp.style.color = MUENBA_THEME.accent3;
    bodyEn.style.color = '#dceee3';
    bodyJp.style.color = '#aec8bb';

    if (unlocked) {
      wpopSetLock('muenba-pop', false);
      wpopSetText(eyebrowEn, 'A NEW WORLD');
      wpopSetText(eyebrowJp, '新しい世界');
      wpopSetText(bodyEn, 'A dark path has opened.\nDo you want to enter Muenba?');
      wpopSetText(bodyJp, '暗い道が開いた。\nムエンバに入りますか？');
      wpopSetActions('muenba-pop', [
        { en: 'Yes', jp: 'はい', border: `1px solid ${MUENBA_THEME.btnBorder}`, color: MUENBA_THEME.btnColor, background: 'rgba(52,104,78,.28)', boxShadow: '0 0 18px rgba(93,162,124,.25)', onClick: () => { closeMuenbaPopup(); enterMuenba(); } },
        { en: 'No', jp: 'いいえ', border: '1px solid rgba(90,130,112,.55)', color: '#aec8bb', onClick: closeMuenbaPopup }
      ]);
    } else {
      wpopSetLock('muenba-pop', true);
      wpopSetText(eyebrowEn, 'THIS WORLD IS LOCKED');
      wpopSetText(eyebrowJp, 'この世界は封印されています');
      wpopSetText(bodyEn, 'Something waits beyond this path.\nComplete nine lessons in one path this week before it will open to you.');
      wpopSetText(bodyJp, 'この道の先で、何かが待っている。\n今週、ひとつの道で九つの学びを終えよ。それまで、ここは開かない。');
      wpopSetActions('muenba-pop', [
        { en: 'Close', jp: '閉じる', border: '1px solid rgba(80,120,98,.55)', color: '#b6cfc2', onClick: closeMuenbaPopup }
      ]);
    }
    openWpopOverlay(muenbaPopOverlay, 'rgba(0,0,0,0.90)');
  }

  function closeMuenbaPopup() {
    muenbaCooldownUntil = performance.now() + POPUP_COOLDOWN_MS;
    closeWpopOverlay(muenbaPopOverlay, 400);
  }

  function isMuenbaPopupOpen() {
    return muenbaPopOverlay && muenbaPopOverlay.style.display === 'flex';
  }

  function checkMuenbaPortal() {
    if (state.roomId !== MUENBA_PORTAL.roomId) return;
    if (performance.now() < muenbaCooldownUntil) return;
    if (state.distMovedSinceSpawn < ARROW_MOVE_THRESHOLD) return;
    if (Math.hypot(state.x - MUENBA_PORTAL.x, state.y - MUENBA_PORTAL.y) <= MUENBA_PORTAL.r) {
      state.clickTarget = null; state.moving = false; openMuenbaPopup();
    }
  }

  function clickCheckMuenbaPortal(worldX, worldY) {
    if (state.roomId !== MUENBA_PORTAL.roomId) return false;
    if (performance.now() < muenbaCooldownUntil) return false;
    if (Math.hypot(worldX - MUENBA_PORTAL.x, worldY - MUENBA_PORTAL.y) <= MUENBA_PORTAL.r) {
      openMuenbaPopup();
      return true;
    }
    return false;
  }

  /* ═══════════════════════════════════════════
     GRIMMERGLEN PORTAL
  ═══════════════════════════════════════════ */
  // Release pass: the portal itself (a visibly dulled arrow while locked, a
  // glowing/sparkling pastel arrow once open) and the Karasuki-side gate
  // popup. Marietta's
  // own welcome popup inside Grimmerglen, her dialogue, and the typing
  // engine are later passes -- this popup only decides whether the door
  // opens, the same scope Utsuroba/Muenba's own portal popups have here.
  const GRIMMERGLEN_ARROW_COLORS = ['#ff9fc2', '#ffe066', '#8fd0ff', '#b8a4ff', '#8fe6c4'];
  const GRIMMERGLEN_LOCKED_ARROW = '#98929f';

  function grimmerglenUnlocked() {
    // Same temporary-scaffold shape Muenba used before it shipped for
    // real: an independent build-ready flag on top of the shared weekly
    // gate, so real students can't wander in before the area is finished.
    // See BoohaUnlockSystem.isGrimmerglenUnlocked() for the shared weekly gate.
    if (window.__devGrimmerglen) return true;
    return window.BoohaUnlockSystem &&
      typeof BoohaUnlockSystem.isGrimmerglenUnlocked === 'function'
      ? BoohaUnlockSystem.isGrimmerglenUnlocked()
      : false;
  }

  function drawGrimmerglenPortal(now) {
    if (state.roomId !== GRIMMERGLEN_PORTAL.roomId) return;
    const sec = now / 1000;
    const moveReveal = Math.max(0.18, Math.min(1, state.distMovedSinceSpawn / ARROW_MOVE_THRESHOLD));
    const unlocked = grimmerglenUnlocked();
    const cx = GRIMMERGLEN_PORTAL.x;
    const cy = GRIMMERGLEN_PORTAL.y;

    if (!unlocked) {
      // Keep a recognizable but unmistakably dulled arrow in place so the
      // player can discover the entrance and open its locked-world popup.
      const pulse = 0.5 + 0.5 * Math.sin(sec * 1.1);
      ctx.save();
      const haze = ctx.createRadialGradient(cx, cy, 2, cx, cy, 58);
      haze.addColorStop(0, 'rgba(190,178,196,.55)');
      haze.addColorStop(1, 'transparent');
      ctx.globalAlpha = moveReveal * (0.18 + pulse * 0.07);
      ctx.fillStyle = haze;
      ctx.beginPath(); ctx.arc(cx, cy, 58, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-Math.PI / 2);
      [{ ox: -11, a: 0.48 }, { ox: 4, a: 0.74 }].forEach(({ ox, a }) => {
        ctx.globalAlpha = moveReveal * a * (0.5 + pulse * 0.16);
        ctx.strokeStyle = GRIMMERGLEN_LOCKED_ARROW;
        ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(ox - 7, -10); ctx.lineTo(ox + 7, 0); ctx.lineTo(ox - 7, 10); ctx.stroke();
      });
      ctx.globalAlpha = moveReveal * (0.32 + pulse * 0.1);
      ctx.fillStyle = '#d0c8d3';
      ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      return;
    }

    // Unlocked: the same two-stroke chevron + halo + bright core dot
    // drawExitArrows() uses for Karasuki's own room-exit arrows, just
    // glowing through a cycling bright pastel palette rather than one
    // room's fixed accent pair, since this points out of Karasuki rather
    // than toward one of its own rooms.
    const cycleT = (sec * 0.35) % GRIMMERGLEN_ARROW_COLORS.length;
    const idx0 = Math.floor(cycleT) % GRIMMERGLEN_ARROW_COLORS.length;
    const idx1 = (idx0 + 1) % GRIMMERGLEN_ARROW_COLORS.length;
    const t = cycleT - Math.floor(cycleT);
    const arrowCol1 = lerpHex(GRIMMERGLEN_ARROW_COLORS[idx0], GRIMMERGLEN_ARROW_COLORS[idx1], t);
    const arrowCol2 = lerpHex(GRIMMERGLEN_ARROW_COLORS[idx1], GRIMMERGLEN_ARROW_COLORS[(idx1 + 1) % GRIMMERGLEN_ARROW_COLORS.length], t);
    const pulse = 0.5 + 0.5 * Math.sin(sec * 2.2);
    const bounce = Math.sin(sec * 3.4) * 9;
    const angle = -Math.PI / 2;
    const ax = cx + Math.cos(angle) * bounce;
    const ay = cy + Math.sin(angle) * bounce;

    ctx.save(); ctx.translate(ax, ay); ctx.rotate(angle);
    const haloR = 56;
    const ga = ctx.createRadialGradient(0, 0, 0, 0, 0, haloR);
    ga.addColorStop(0, arrowCol1); ga.addColorStop(1, 'transparent');
    ctx.globalAlpha = 0.26 + pulse * 0.16; ctx.fillStyle = ga;
    ctx.beginPath(); ctx.arc(0, 0, haloR, 0, Math.PI * 2); ctx.fill();
    [{ ox: -11, a: 0.65 }, { ox: 4, a: 1.0 }].forEach(({ ox, a }) => {
      ctx.globalAlpha = a * (0.5 + pulse * 0.4);
      ctx.strokeStyle = arrowCol1; ctx.lineWidth = 3.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.shadowBlur = shadowsEnabled ? 20 : 0; ctx.shadowColor = arrowCol2;
      ctx.beginPath(); ctx.moveTo(ox - 7, -10); ctx.lineTo(ox + 7, 0); ctx.lineTo(ox - 7, 10); ctx.stroke();
      ctx.shadowBlur = 0;
    });
    ctx.globalAlpha = 0.7 + pulse * 0.3; ctx.fillStyle = '#fff';
    ctx.shadowBlur = shadowsEnabled ? 22 : 0; ctx.shadowColor = arrowCol1;
    ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, Math.PI * 2); ctx.fill();
    // Tiny rotating glints make the open doorway feel alive without making
    // the arrow itself larger or harder to read.
    [
      { x: -34, y: -24, phase: .1, size: 3.2 },
      { x: 30, y: -27, phase: 1.5, size: 2.6 },
      { x: -39, y: 20, phase: 2.7, size: 2.3 },
      { x: 36, y: 18, phase: 4.1, size: 3.0 },
      { x: 4, y: -42, phase: 5.2, size: 2.1 }
    ].forEach(glint => {
      const shimmer = 0.28 + 0.72 * (0.5 + 0.5 * Math.sin(sec * 2.8 + glint.phase));
      ctx.globalAlpha = shimmer * (0.42 + pulse * 0.38);
      ctx.fillStyle = glint.phase % 2 > 1 ? arrowCol2 : '#fff';
      ctx.shadowBlur = shadowsEnabled ? 13 : 0; ctx.shadowColor = arrowCol1;
      ctx.beginPath();
      ctx.moveTo(glint.x, glint.y - glint.size);
      ctx.lineTo(glint.x + glint.size * .42, glint.y);
      ctx.lineTo(glint.x, glint.y + glint.size);
      ctx.lineTo(glint.x - glint.size * .42, glint.y);
      ctx.closePath(); ctx.fill();
    });
    ctx.shadowBlur = 0; ctx.restore();
  }

  function enterGrimmerglen() {
    if (state.grimmerglenExiting) return;
    state.grimmerglenExiting = true;
    state.clickTarget = null;
    state.moving = false;
    _unlockIntro();
    MUSIC.park();
    const fadeEl = document.getElementById('kara-fade');
    fadeEl.style.transition = `opacity ${FADE_MS}ms ease-in`;
    fadeEl.style.opacity = '1';
    setTimeout(() => {
      const href = window.__devGrimmerglen ? `${GRIMMERGLEN_PORTAL.href}&dev=1` : GRIMMERGLEN_PORTAL.href;
      // First visit of the week plays the intro (js/core/intro-videos.js).
      if (window.BoohaIntroVideos && !BoohaIntroVideos.shouldPlay('grimmerglen')) { window.location.href = href; return; }
      _playPortalIntro('grimmerglen', href);
    }, FADE_MS + 60);
  }

  // Back after a portal or Maze exit can restore this page from the
  // back-forward cache with the fade still black and the exit flags set:
  // clear them so Karasuki is usable and every portal opens again. The music
  // carries on from where it was.
  window.addEventListener('pageshow', e => {
    if (!e.persisted) return;
    const fadeEl = document.getElementById('kara-fade');
    if (fadeEl) { fadeEl.style.transition = 'none'; fadeEl.style.opacity = '0'; }
    state.mazeExiting = false; state.muenbaExiting = false; state.grimmerglenExiting = false;
    startMusic();
    refreshMemoryTrailOnReturn();
  });

  const GRIMMERGLEN_THEME = {
    bg: 'linear-gradient(160deg,#fff2f8 0%,#ffe4ef 55%,#fff9fb 100%)',
    border: 'rgba(255,150,190,.6)',
    accent1: '#e0559e', accent2: '#f2b705', accent3: '#8a4bbf',
    glow1: 'rgba(255,150,190,.55)', glow2: 'rgba(255,224,102,.45)',
    btnBorder: 'rgba(224,85,158,.7)', btnColor: '#7a1f4b',
    shadow: '0 0 0 1px rgba(255,150,190,.4),0 0 40px rgba(255,150,190,.4),0 0 90px rgba(255,224,102,.3),inset 0 0 40px rgba(255,255,255,.6)',
  };

  function injectGrimmerglenPopOverlay() {
    if (grimmerglenPopOverlay) return;
    grimmerglenPopOverlay = document.createElement('div');
    grimmerglenPopOverlay.id = 'grimmerglen-pop-overlay';
    grimmerglenPopOverlay.className = 'wpop-overlay';
    grimmerglenPopOverlay.innerHTML = wpopMarkup('grimmerglen-pop');
    document.body.appendChild(grimmerglenPopOverlay);
    document.getElementById('grimmerglen-pop-close').addEventListener('click', closeGrimmerglenPopup);
    grimmerglenPopOverlay.addEventListener('click', event => {
      if (event.target === grimmerglenPopOverlay) closeGrimmerglenPopup();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && isGrimmerglenPopupOpen()) closeGrimmerglenPopup();
    });
  }

  function openGrimmerglenPopup() {
    if (isGrimmerglenPopupOpen()) return;
    if (openDoor('grimmerglen', grimmerglenUnlocked(), enterGrimmerglen, () => { grimmerglenCooldownUntil = performance.now() + POPUP_COOLDOWN_MS; })) return;
    if (!grimmerglenPopOverlay) injectGrimmerglenPopOverlay();
    const unlocked = grimmerglenUnlocked();
    if (!unlocked && window.UtsuSfx && typeof window.UtsuSfx.lockedRattle === 'function') window.UtsuSfx.lockedRattle();
    wpopThemeBox('grimmerglen-pop', GRIMMERGLEN_THEME);
    // The sprite in this popup is Marietta, not a logo -- same as how the
    // wanderer popups show a portrait rather than an icon.
    wpopSetIconImage('grimmerglen-pop', 'assets/img/grimmerglen/marietta/marietta_01_popup.webp', 'Marietta', 'image-grimmerglen');
    wpopSetText(document.getElementById('grimmerglen-pop-title-en'), '');
    wpopSetText(document.getElementById('grimmerglen-pop-title-jp'), '');

    const eyebrowEn = document.getElementById('grimmerglen-pop-eyebrow-en');
    const eyebrowJp = document.getElementById('grimmerglen-pop-eyebrow-jp');
    const bodyEn = document.getElementById('grimmerglen-pop-body-en');
    const bodyJp = document.getElementById('grimmerglen-pop-body-jp');
    eyebrowJp.style.color = GRIMMERGLEN_THEME.accent3;
    bodyEn.style.color = '#7a1f4b';
    bodyJp.style.color = '#a9548a';

    if (unlocked) {
      wpopSetLock('grimmerglen-pop', false);
      wpopSetText(eyebrowEn, 'A NEW WORLD');
      wpopSetText(eyebrowJp, '新しい世界');
      wpopSetText(bodyEn, 'A dreamy path has opened.\nDo you want to enter Grimmerglen?');
      wpopSetText(bodyJp, '夢のような道が開いた。\nグリマーグレンに入りますか？');
      wpopSetActions('grimmerglen-pop', [
        { en: 'Yes', jp: 'はい', border: `1px solid ${GRIMMERGLEN_THEME.btnBorder}`, color: '#fff', background: 'linear-gradient(135deg,#ff8fc0,#ffd166)', boxShadow: '0 0 18px rgba(255,150,190,.5)', onClick: () => { enterGrimmerglen(); } },
        { en: 'No', jp: 'いいえ', border: '1px solid rgba(224,85,158,.4)', color: '#a9548a', onClick: closeGrimmerglenPopup }
      ]);
    } else {
      wpopSetLock('grimmerglen-pop', true);
      wpopSetText(eyebrowEn, 'THIS WORLD IS LOCKED');
      wpopSetText(eyebrowJp, 'この世界は封印されています');
      wpopSetText(bodyEn, 'Something dreamy waits beyond this path.\nComplete nine lessons in one path this week before it will open to you.');
      wpopSetText(bodyJp, 'この道の先で、夢のような何かが待っている。\n今週、ひとつの道で九つの学びを終えよ。それまで、ここは開かない。');
      wpopSetActions('grimmerglen-pop', [
        { en: 'Close', jp: '閉じる', border: '1px solid rgba(224,85,158,.35)', color: '#a9548a', onClick: closeGrimmerglenPopup }
      ]);
    }
    openWpopOverlay(grimmerglenPopOverlay, 'rgba(48,12,34,.72)');
  }

  function closeGrimmerglenPopup() {
    grimmerglenCooldownUntil = performance.now() + POPUP_COOLDOWN_MS;
    closeWpopOverlay(grimmerglenPopOverlay, 400);
  }

  function isGrimmerglenPopupOpen() {
    return grimmerglenPopOverlay && grimmerglenPopOverlay.style.display === 'flex';
  }

  function checkGrimmerglenPortal() {
    if (state.roomId !== GRIMMERGLEN_PORTAL.roomId) return;
    if (performance.now() < grimmerglenCooldownUntil) return;
    if (state.distMovedSinceSpawn < ARROW_MOVE_THRESHOLD) return;
    if (Math.hypot(state.x - GRIMMERGLEN_PORTAL.x, state.y - GRIMMERGLEN_PORTAL.y) <= GRIMMERGLEN_PORTAL.r) {
      state.clickTarget = null; state.moving = false; openGrimmerglenPopup();
    }
  }

  function clickCheckGrimmerglenPortal(worldX, worldY) {
    if (state.roomId !== GRIMMERGLEN_PORTAL.roomId) return false;
    if (performance.now() < grimmerglenCooldownUntil) return false;
    if (Math.hypot(worldX - GRIMMERGLEN_PORTAL.x, worldY - GRIMMERGLEN_PORTAL.y) <= GRIMMERGLEN_PORTAL.r) {
      openGrimmerglenPopup();
      return true;
    }
    return false;
  }

  /* ═══════════════════════════════════════════
     STATE
  ═══════════════════════════════════════════ */
  const state = {
    
    roomId: (() => {
      const p = new URLSearchParams(window.location.search);
      const r = p.get('room');
      return (r && DATA.rooms[r]) ? r : DATA.startRoom;
    })(),
    
    spawnId: "default", x: 742, y: 717, spawnX: 742, spawnY: 717,
    arrivalDir: null, transitioning: false, transitionReadyAt: 0,
    clickTarget: null, moving: false, distMovedSinceSpawn: 0,
    mazeExiting: false, muenbaExiting: false, coordMode: false,
    
    lastTrailT: 0, spawnLockUntil: 0, tapCooldownUntil: 0, lastTapPos: null,
  };

  (function checkReturnFromProfile() {
    try { const ret = sessionStorage.getItem('karasuki_return_room'); if (ret === 'room_08') { state.roomId = 'room_08'; state.spawnId = 'default'; sessionStorage.removeItem('karasuki_return_room'); } } catch (_) {}
  })();

  (function checkReturnFromUtsuroba() {
    try {
      const ret = sessionStorage.getItem('utsuroba_return_room');
      if (!ret) return;
      sessionStorage.removeItem('utsuroba_return_room');
      if (DATA.rooms[ret]) { state.roomId = ret; state.spawnId = 'default'; }
    } catch (_) {}
  })();

  (function checkReturnFromMuenba() {
    try {
      const ret = sessionStorage.getItem('muenba_return_room');
      if (!ret) return;
      sessionStorage.removeItem('muenba_return_room');
      if (DATA.rooms[ret]) { state.roomId = ret; state.spawnId = 'default'; }
    } catch (_) {}
  })();

  (function checkReturnFromGrimmerglen() {
    try {
      const ret = sessionStorage.getItem('grimmerglen_return_room');
      if (!ret) return;
      sessionStorage.removeItem('grimmerglen_return_room');
      if (DATA.rooms[ret]) { state.roomId = ret; state.spawnId = 'default'; }
    } catch (_) {}
  })();

  (function checkReturnFromBonusGame() {
    try {
      const ret = sessionStorage.getItem('booha_bonus_return_room');
      if (!ret) return;
      sessionStorage.removeItem('booha_bonus_return_room');
      if (DATA.rooms[ret]) { state.roomId = ret; state.spawnId = 'default'; }
    } catch (_) {}
  })();

 (function checkReturnFromHappyHouse() {
    try {
      
     const ret = sessionStorage.getItem('happy_house_return_room');
      if (!ret) return;
      sessionStorage.removeItem('happy_house_return_room');
      if (DATA.rooms[ret]) {
        state.roomId  = ret;
        state.spawnId = 'default';
      }
      
    } catch (_) {}
  })();
  
  

  let pins = [], trail = [], ripples = [];
  const ghostImg = new Image(); ghostImg.src = "assets/img/booha_ghost.webp";
  function applyBoohaSkin() {
    ghostImg.src = window.BoohaSkins?.asset('karasuki') || 'assets/img/booha_ghost.webp';
  }
  const memoryBoxImg = new Image(); memoryBoxImg.src = 'assets/img/memory_box.webp';
  const observerImg = new Image();
  observerImg.src = 'assets/img/karasuki/observer-1.webp';
  // The waltz and the forest's sounds (js/karasuki-music.js): made in code and
  // played the way the Maze plays its music, so Safari on a Mac is heard too.
  const MUSIC = window.KarasukiMusic || { play() {}, park() {}, follow() {} };
  let voiceOn = false;                       // a memory clue is being read aloud
  function startMusic(returning) {
    MUSIC.follow(() => (voiceOn ? 0 : staticFrameOverlayOpen() ? 0.5 : 1));
    MUSIC.play(() => (window.KarasukiSteps ? window.KarasukiSteps.games() : getGamesThisWeek()), returning === true);
  }

  /* Small SFX (Pass 1) — a light chime on evidence pickup. Same
     ding.mp3 used as the "correct/success" cue across the
     curriculum games, so it stays consistent with house sound. */
  function playCollectChime() {
    try {
      const a = new Audio('assets/audio/ding.mp3');
      a.volume = 0.5;
      a.play().catch(() => {});
    } catch (_) {}
  }

  // The turn-your-device screen (js/karasuki-turn.js), once init() has started it.
  let turn = null;
  let app, stage, canvas, ctx, roomLayer, coordToggle, coordReadout, pinLog;
  let portalOverlay = null;

  /* ═══════════════════════════════════════════
     STYLES
  ═══════════════════════════════════════════ */
  function injectStyles() {
    const s = document.createElement("style");
    s.textContent = `
      html,body{margin:0;padding:0;width:100%;height:100%;background:#000;overflow:hidden;}
      body{display:grid;place-items:center;}
      #karasuki-app{position:relative;width:100vw;height:100vh;overflow:hidden;background:#000;}
      #karasuki-stage{position:absolute;left:50%;top:50%;width:${WORLD_W}px;height:${WORLD_H}px;transform-origin:50% 50%;overflow:hidden;cursor:crosshair;}
      #karasuki-room-layer{position:absolute;inset:0;}
      .karasuki-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center center;display:block;pointer-events:none;user-select:none;}
      #kara-canvas{position:absolute;inset:0;z-index:10;pointer-events:none;}
      #kara-fade{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;z-index:20;}
      #coord-toggle{position:fixed;bottom:18px;right:18px;z-index:200;display:flex;align-items:center;gap:8px;background:rgba(0,0,0,.80);color:#ff8ae2;font:700 11px/1 monospace;padding:7px 13px;border-radius:20px;cursor:pointer;border:1px solid rgba(255,138,226,.40);user-select:none;letter-spacing:.06em;}
      .toggle-pill{width:30px;height:16px;border-radius:8px;background:rgba(255,138,226,.18);position:relative;transition:background .2s;}
      .toggle-pill::after{content:"";position:absolute;top:3px;left:3px;width:10px;height:10px;border-radius:50%;background:#ff8ae2;transition:transform .2s;}
      #coord-toggle.active .toggle-pill{background:rgba(255,138,226,.55);}
      #coord-toggle.active .toggle-pill::after{transform:translateX(14px);}
      #coord-readout{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:200;background:rgba(0,0,0,.80);color:#ff8ae2;font:700 13px/1.4 monospace;padding:6px 16px;border-radius:20px;pointer-events:none;border:1px solid rgba(255,138,226,.30);letter-spacing:.05em;opacity:0;transition:opacity .2s;white-space:nowrap;text-align:center;}
      #coord-readout.show{opacity:1;}
      #coord-readout .hint{font-size:10px;color:rgba(255,138,226,.55);display:block;margin-top:2px;}
      #pin-log{position:fixed;right:18px;top:50%;transform:translateY(-50%);z-index:200;max-height:60vh;overflow-y:auto;background:rgba(0,0,0,.85);border:1px solid rgba(255,138,226,.25);border-radius:14px;padding:10px 12px;font:700 11px/1.6 monospace;color:#ff8ae2;letter-spacing:.04em;display:none;min-width:160px;}
      #pin-log.show{display:block;}
      #pin-log .pin-row{display:flex;align-items:center;gap:8px;padding:3px 0;border-bottom:1px solid rgba(255,138,226,.12);cursor:pointer;}
      #pin-log .pin-row:last-child{border-bottom:none;}
      #pin-log .pin-row:hover{color:#fff;}
      #pin-log .pin-idx{min-width:18px;text-align:right;color:rgba(255,138,226,.55);font-size:10px;}
      #pin-log .pin-coords{flex:1;}
      #pin-log .pin-copy{font-size:9px;color:rgba(255,138,226,.45);padding:1px 5px;border-radius:6px;border:1px solid rgba(255,138,226,.2);}
      #pin-log .pin-row:hover .pin-copy{color:#fff;border-color:rgba(255,138,226,.6);}
      #pin-log .log-header{font-size:9px;color:rgba(255,138,226,.45);letter-spacing:.12em;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;}
      #pin-log .clear-btn{font-size:9px;color:rgba(255,138,226,.4);cursor:pointer;padding:1px 6px;border-radius:6px;border:1px solid rgba(255,138,226,.18);}
      #pin-log .clear-btn:hover{color:#fff;border-color:rgba(255,138,226,.6);}
      #copy-toast{position:fixed;top:52px;left:50%;transform:translateX(-50%);z-index:300;background:rgba(20,0,30,.92);color:#fff;font:700 12px/1 monospace;padding:6px 18px;border-radius:20px;pointer-events:none;opacity:0;transition:opacity .18s;letter-spacing:.05em;}
      #copy-toast.show{opacity:1;}
      #oddity-clue{position:fixed;left:14px;top:82px;z-index:6999;max-width:min(330px,calc(100vw - 28px));padding:7px 12px 8px;border:1px solid rgba(255,226,112,.34);border-radius:10px;background:rgba(20,12,3,.84);box-shadow:0 0 18px rgba(255,196,50,.12);color:#fff4c2;font:700 12px/1.35 Georgia,serif;pointer-events:none;text-shadow:0 1px 2px #000;}
      #oddity-clue[hidden]{display:none;}
      #oddity-clue .oddity-clue-en,#oddity-clue .oddity-clue-jp{display:block;}
      #oddity-clue .oddity-clue-jp{margin-top:2px;color:rgba(255,244,194,.68);font-size:.9em;font-weight:400;}
      .wpop-icon-wrap.image-mode.image-ambrose{width:clamp(76px,16vw,96px);height:clamp(114px,24vw,144px);}
      .wpop-icon-wrap.image-mode.image-ambrose img{filter:drop-shadow(0 0 10px rgba(255,226,112,.35));}
      .wpop-icon-wrap.image-mode.image-oddity{width:clamp(170px,46vw,230px);height:clamp(150px,40vw,200px);margin-bottom:18px;animation:none;}
      .wpop-icon-wrap.image-mode.image-oddity::before{inset:-10%;opacity:.3;}
      .wpop-icon-wrap.image-mode.image-oddity::after{content:"";position:absolute;left:50%;top:50%;width:150%;aspect-ratio:1;transform:translate(-50%,-50%);z-index:0;border-radius:50%;pointer-events:none;
        background:repeating-conic-gradient(from 0deg,rgba(255,226,112,.22) 0deg 7deg,transparent 7deg 22deg);-webkit-mask:radial-gradient(circle,#000 28%,transparent 68%);mask:radial-gradient(circle,#000 28%,transparent 68%);animation:oddityRays 14s linear infinite;}
      .wpop-icon-wrap.image-mode.image-oddity.special::after{background:repeating-conic-gradient(from 0deg,rgba(255,226,112,.26) 0deg 6deg,rgba(255,122,217,.18) 6deg 12deg,transparent 12deg 22deg);}
      .wpop-icon-wrap.image-mode.image-oddity img{filter:drop-shadow(0 0 10px rgba(255,226,112,.55)) drop-shadow(0 10px 24px rgba(0,0,0,.7));}
      .wpop-icon-wrap.image-oddity.arrive img{animation:oddityArrive .8s cubic-bezier(.2,1.5,.4,1) both;}
      @keyframes oddityArrive{0%{transform:scale(.15) rotate(-24deg);opacity:0;filter:blur(6px) brightness(3);}55%{transform:scale(1.14) rotate(5deg);opacity:1;filter:blur(0) brightness(1.5);}100%{transform:none;}}
      @keyframes oddityRays{to{transform:translate(-50%,-50%) rotate(360deg);}}
      #oddity-reveal-box .wpop-title-en{font-size:clamp(1.15rem,4.4vw,1.45rem);line-height:1.3;margin-top:4px;}
      #oddity-pop-box .wpop-eyebrow-jp,#oddity-reveal-box .wpop-eyebrow-jp{color:rgba(255,226,112,.72);opacity:1;}
      #oddity-reveal-box .wpop-title-jp{color:rgba(243,233,198,.82);opacity:1;font-family:sans-serif;font-size:.95rem;}
      #oddity-reveal-box .oddity-pickup-jp{color:rgba(243,233,198,.72);font-family:sans-serif;font-size:.9em;line-height:1.6;}
      .oddity-reveal-note{display:grid;grid-template-columns:auto 1fr;column-gap:10px;align-items:center;text-align:left;margin:16px auto 4px;padding:8px 12px;max-width:340px;border-radius:12px;background:rgba(255,226,112,.07);border:1px solid rgba(255,226,112,.18);color:#ffe9a8;font-size:.86rem;line-height:1.35;}
      .oddity-reveal-note img{grid-row:span 2;width:34px;height:auto;}
      .oddity-reveal-note .oddity-pickup-jp{font-size:.8rem;}
      @media(prefers-reduced-motion:reduce){.wpop-icon-wrap.image-oddity::after,.wpop-icon-wrap.image-oddity.arrive img{animation:none;}}
      @media(max-width:700px){#oddity-clue{left:9px;top:72px;max-width:calc(100vw - 18px);}}
      /* ── Shared "world popup" component ───────────────
         One shell used by every destination confirm dialog
         (locked games, Happy House, Utsuroba, profile). Themed
         per-open via inline styles + the --wc1/--wc2 CSS vars. */
      .wpop-overlay{display:none;position:fixed;inset:0;z-index:9300;align-items:center;justify-content:center;background:rgba(0,0,0,0);transition:background .32s ease;padding:16px;box-sizing:border-box;}
      .wpop-box{position:relative;width:100%;max-width:min(440px,94vw);max-height:88vh;overflow-y:auto;overflow-x:hidden;border-radius:14px;padding:clamp(30px,5.5vw,46px) clamp(22px,6vw,44px) clamp(22px,4vw,34px);text-align:center;font-family:'Georgia',serif;animation:wpopAppear .32s cubic-bezier(.22,.8,.36,1) both;box-sizing:border-box;}
      @keyframes wpopAppear{from{opacity:0;transform:scale(.92) translateY(10px);}to{opacity:1;transform:scale(1) translateY(0);}}
      @keyframes portalAppear{from{opacity:0;transform:scale(0.92) translateY(8px);}to{opacity:1;transform:scale(1) translateY(0);}} /* kept for #wanderer-pop-box, outside this pass's scope */
      .wpop-shimmer{position:absolute;top:0;left:0;height:2px;width:100%;background:linear-gradient(90deg,transparent,var(--wc1,#fff),var(--wc2,#fff),var(--wc1,#fff),transparent);background-size:200% 100%;animation:wpopShimmer 2.6s ease-in-out infinite;opacity:.85;}
      @keyframes wpopShimmer{0%{background-position:0% 0;}100%{background-position:200% 0;}}
      .wpop-corner{position:absolute;width:16px;height:16px;border-style:solid;border-width:0;border-color:var(--wc1,rgba(255,255,255,.4));opacity:.75;pointer-events:none;}
      .wpop-corner--tl{top:12px;left:12px;border-width:1.5px 0 0 1.5px;}
      .wpop-corner--tr{top:12px;right:12px;border-width:1.5px 1.5px 0 0;}
      .wpop-corner--bl{bottom:12px;left:12px;border-width:0 0 1.5px 1.5px;}
      .wpop-corner--br{bottom:12px;right:12px;border-width:0 1.5px 1.5px 0;}
      .wpop-close{position:absolute;top:2px;right:2px;width:44px;height:44px;display:flex;align-items:center;justify-content:center;background:transparent;border:none;cursor:pointer;font-size:1.05rem;line-height:1;padding:0;opacity:.5;transition:opacity .18s;z-index:3;color:inherit;}
      .wpop-close:hover,.wpop-close:focus-visible{opacity:1;}
      .wpop-icon-wrap{width:clamp(60px,15vw,80px);height:clamp(60px,15vw,80px);margin:0 auto 14px;position:relative;border-radius:50%;display:flex;align-items:center;justify-content:center;animation:wpopIconPulse 2.8s ease-in-out infinite;}
      .wpop-icon-wrap.image-mode{width:clamp(86px,18vw,116px);height:clamp(88px,19vw,122px);border-radius:0;background:transparent;filter:none;overflow:visible;}
      .wpop-icon-wrap.image-mode::before{content:"";position:absolute;inset:-18%;z-index:0;border-radius:50%;background:radial-gradient(ellipse,var(--wc1,#fff) 0%,var(--wc2,#fff) 38%,transparent 72%);opacity:.16;filter:blur(15px);pointer-events:none;animation:wpopGlowPulse 2.8s ease-in-out infinite;}
      @keyframes wpopIconPulse{0%,100%{transform:scale(1);}50%{transform:scale(1.025);}}
      @keyframes wpopGlowPulse{0%,100%{opacity:.11;transform:scale(.92);}50%{opacity:.27;transform:scale(1.08);}}
      .wpop-icon-wrap.image-mode img{width:100%;height:100%;object-fit:contain;border-radius:0;background:transparent;border:0;box-shadow:none;padding:0;position:relative;z-index:1;filter:drop-shadow(0 0 6px var(--wc1,#fff)) drop-shadow(0 0 18px var(--wc2,#fff));}
      .wpop-icon-wrap.image-mode.image-feed{width:clamp(148px,30vw,188px);height:clamp(98px,20vw,124px);margin-bottom:10px;}
      .wpop-icon-wrap.image-mode.image-feed img{transform:scale(1.06);}
      .wpop-icon-wrap.image-mode.image-blocks{width:clamp(78px,16vw,94px);height:clamp(78px,16vw,94px);}
      .wpop-icon-wrap.image-mode.image-blocks img{transform:scale(.86);mix-blend-mode:screen;}
      .wpop-icon-wrap.image-mode.image-invaders{width:clamp(92px,19vw,122px);height:clamp(92px,19vw,122px);}
      .wpop-icon-wrap.image-mode.image-destruction{width:clamp(96px,20vw,126px);height:clamp(96px,20vw,126px);}
      .wpop-icon-wrap.image-mode.image-happy{width:clamp(104px,22vw,136px);height:clamp(120px,25vw,154px);}
      .wpop-icon-wrap.image-mode.image-utsuroba{width:clamp(96px,20vw,126px);height:clamp(96px,20vw,126px);}
      .wpop-icon-wrap.image-mode.image-profile{width:clamp(96px,20vw,126px);height:clamp(96px,20vw,126px);}
      .wpop-icon-wrap.image-mode.image-grimmerglen{width:clamp(96px,20vw,126px);height:clamp(96px,20vw,126px);}
      .wpop-icon-wrap img{width:100%;height:100%;object-fit:contain;border-radius:10px;position:relative;z-index:1;}
      .wpop-icon-wrap.orb-mode img{border-radius:50%;}
      .wpop-icon-wrap .wpop-icon-orb{width:100%;height:100%;border-radius:50%;position:relative;z-index:1;}
      .wpop-lock-badge{position:absolute;bottom:-2px;right:-2px;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;z-index:2;background:#170f22;border:1.5px solid rgba(255,255,255,.3);color:#fff;}
      .wpop-eyebrow-en{font-size:clamp(.6rem,1.7vw,.68rem);letter-spacing:.22em;text-transform:uppercase;margin:0 0 2px;opacity:.75;font-family:'Nunito',system-ui,sans-serif;font-weight:800;}
      .wpop-eyebrow-jp{font-size:clamp(.62rem,1.9vw,.7rem);letter-spacing:.1em;margin:0 0 14px;opacity:.55;}
      .wpop-title-en{font-size:clamp(1.02rem,3.6vw,1.3rem);margin:0 0 3px;letter-spacing:.05em;line-height:1.35;}
      .wpop-title-jp{font-size:clamp(.74rem,2.6vw,.86rem);margin:0 0 16px;letter-spacing:.05em;opacity:.72;line-height:1.5;}
      .wpop-body-en{font-size:clamp(.84rem,2.8vw,.98rem);line-height:1.65;margin:0 0 6px;white-space:pre-line;}
      .wpop-body-jp{font-size:clamp(.74rem,2.3vw,.85rem);line-height:1.6;margin:0 0 22px;opacity:.78;white-space:pre-line;}
      .wpop-actions{display:flex;gap:14px;justify-content:center;flex-wrap:wrap;margin-top:4px;}
      .wpop-btn{min-height:44px;min-width:104px;display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;background:transparent;font-family:'Georgia',serif;font-size:clamp(.8rem,2.6vw,.92rem);letter-spacing:.1em;cursor:pointer;padding:8px 22px;border-radius:7px;transition:all .2s;border:1.5px solid transparent;}
      .wpop-btn .wbtn-jp{font-size:.76em;letter-spacing:.06em;opacity:.85;}
      #wanderer-pop-box::-webkit-scrollbar{width:4px;}
      #wanderer-pop-box::-webkit-scrollbar-track{background:transparent;}
      #wanderer-pop-box::-webkit-scrollbar-thumb{background:rgba(255,255,255,.18);border-radius:4px;}
      .wpop-box::-webkit-scrollbar{width:4px;}
      .wpop-box::-webkit-scrollbar-track{background:transparent;}
      .wpop-box::-webkit-scrollbar-thumb{background:rgba(255,255,255,.18);border-radius:4px;}
      /* Keep the reading card vertically scrollable on touch screens while
         still preventing horizontal gesture leakage into the world. */
    `;
    document.head.appendChild(s);
  }

  /* ═══════════════════════════════════════════
     DEV PANEL
  ═══════════════════════════════════════════ */
  function injectDevPanel() {
    if (document.getElementById('dev-panel')) return;
    const panel = document.createElement('div');
    panel.id = 'dev-panel';
    panel.style.cssText = `position:fixed;bottom:18px;right:18px;z-index:9999;pointer-events:auto;background:rgba(0,0,0,.88);border:1px solid rgba(255,200,0,.4);border-radius:10px;padding:10px 14px;font:700 11px/1.8 monospace;color:#ffd700;letter-spacing:.06em;min-width:160px;max-height:calc(100vh - 56px);overflow:auto;box-shadow:0 0 20px rgba(255,200,0,.2);`;
    panel.innerHTML = `
      <div style="font-size:9px;color:rgba(255,200,0,.5);letter-spacing:.14em;margin-bottom:6px;">DEV MODE</div>
      <button id="dev-forest" type="button" style="margin-bottom:4px;font:700 11px monospace;color:#1b1400;background:#ffd700;border:0;border-radius:4px;padding:5px 8px;cursor:pointer;width:100%;">Try 0-9 games / any room</button>
      <button id="dev-sounds" type="button" style="margin-bottom:4px;font:700 11px monospace;color:#ffd700;background:transparent;border:1px solid rgba(255,200,0,.4);border-radius:4px;padding:3px 8px;cursor:pointer;width:100%;">Test sounds</button>
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-bottom:4px;"><input type="checkbox" id="dev-all-wanderers"> All wanderers</label>
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-bottom:4px;"><input type="checkbox" id="dev-all-games"> All games unlocked</label>
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-bottom:4px;"><input type="checkbox" id="dev-utsuroba"> Utsuroba unlocked</label>
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-bottom:4px;"><input type="checkbox" id="dev-muenba"> Muenba unlocked</label>
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-bottom:4px;"><input type="checkbox" id="dev-grimmerglen"> Grimmerglen unlocked</label>
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-bottom:4px;"><input type="checkbox" id="dev-all-orbs"> Show all memory boxes</label>
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-bottom:4px;"><input type="checkbox" id="dev-coords-toggle"> Coord mode</label>
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-bottom:4px;"><input type="checkbox" id="dev-cards"> Karasuki Cards on</label>
      <select id="dev-card-phase" aria-label="Card host state" style="width:100%;margin-bottom:4px;font:700 11px monospace;background:#111;color:#ffd700;border:1px solid rgba(255,200,0,.4);border-radius:4px;">
        <option value="auto">card: real save</option><option value="surprise">card: surprise (new)</option><option value="ready">card: ready (seen)</option><option value="inProgress">card: in progress</option><option value="teaserLocked">teaser: Blitz not done</option><option value="tomorrow">teaser: come back tomorrow</option><option value="outOfAttempts">teaser: out of tries</option><option value="won">won this week (plain)</option><option value="hidden">hidden (never seen)</option>
      </select>
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-bottom:4px;"><input type="checkbox" id="dev-reveal-fast"> Card reveal 4× (dev)</label>
      <button id="dev-card-reset" type="button" style="margin-bottom:4px;font:700 11px monospace;color:#ff9a9a;background:transparent;border:1px solid rgba(255,120,120,.5);border-radius:4px;padding:3px 8px;cursor:pointer;width:100%;">Reset my cards</button>
      <button id="dev-card-preview" type="button" style="margin-bottom:4px;font:700 11px monospace;color:#ffd700;background:transparent;border:1px solid rgba(255,200,0,.4);border-radius:4px;padding:3px 8px;cursor:pointer;width:100%;">Preview card faces</button>
      <select id="dev-card-host" aria-label="Card host" style="width:100%;margin-bottom:4px;font:700 11px monospace;background:#111;color:#ffd700;border:1px solid rgba(255,200,0,.4);border-radius:4px;"></select>
      <button id="dev-clear-quest" style="margin-top:4px;font:700 11px monospace;color:#ffd700;background:transparent;border:1px solid rgba(255,200,0,.4);border-radius:4px;padding:3px 8px;cursor:pointer;width:100%;">Clear quest</button>
      <div id="dev-room-info" style="font-size:9px;color:rgba(255,200,0,.45);margin-top:8px;"></div>`;
    document.body.appendChild(panel);
    // The session-only teacher switch (sessionStorage booha_dev_worlds, read in
    // unlock-system.js) keeps the three world flags on; otherwise start off.
    const keepWorlds = window.__devWorldsSwitch === true;
    window.__devAllGames = false; window.__devAllWanderers = false; window.__devUtsuroba = keepWorlds; window.__devMuenba = keepWorlds; window.__devGrimmerglen = keepWorlds; window.__devAllOrbs = false;
    ['dev-utsuroba', 'dev-muenba', 'dev-grimmerglen'].forEach(id => { const box = document.getElementById(id); if (box) box.checked = keepWorlds; });
    // The bar of js/karasuki-steps.js: any number of games, any room. Never saved.
    document.getElementById('dev-forest').addEventListener('click', () => {
      const p = new URLSearchParams(window.location.search); p.set('from', 'maze'); p.set('preview', 'steps'); p.set('room', state.roomId); window.location.search = p.toString();
    });
    // Popup, then the ding, then the forest: three sounds, a second apart.
    document.getElementById('dev-sounds').addEventListener('click', function() {
      const S = window.BoohaSFX, how = S.filesOnly() ? 'files' : 'live';
      this.textContent = `${how}: 1 popup, 2 ding, 3 forest`;
      window.UtsuSfx.popupOpen();
      S.load('dev-ding', 'assets/audio/ding.mp3').then(ok => setTimeout(() => { if (!ok || !S.play('dev-ding', { volume: 0.6 })) this.textContent = 'the ding did not load'; }, 1000));
      setTimeout(() => window.KarasukiMusic.sound('woke'), 2200);
    });
    // A switch above also wakes or locks the doors on the map.
    panel.addEventListener('change', () => readDoors());
    document.getElementById('dev-all-games').addEventListener('change',     function() { window.__devAllGames = this.checked; });
    document.getElementById('dev-all-wanderers').addEventListener('change', function() { window.__devAllWanderers = this.checked; refreshWanderersForRoom(); });
    document.getElementById('dev-utsuroba').addEventListener('change',      function() { window.__devUtsuroba = this.checked; });
    document.getElementById('dev-muenba').addEventListener('change',        function() { window.__devMuenba = this.checked; });
    document.getElementById('dev-grimmerglen').addEventListener('change',   function() { window.__devGrimmerglen = this.checked; });
    document.getElementById('dev-all-orbs').addEventListener('change',      function() { window.__devAllOrbs = this.checked; });
    document.getElementById('dev-coords-toggle').addEventListener('change', function() { if (this.checked !== state.coordMode) toggleCoordMode(); });
    window.__devCards = false; window.__devCardPhase = 'auto'; window.__devCardHost = '';
    const devHostSelect = document.getElementById('dev-card-host');
    if (window.KarasukiCards) {
      devHostSelect.innerHTML = '<option value="">host: first unwon</option>' + KarasukiCards.registry().filter(KarasukiCards.isShipped)
        .map(c => `<option value="${c.id}">host: No.${String(c.no).padStart(2, '0')} ${c.name}</option>`).join('');
    }
    document.getElementById('dev-cards').addEventListener('change', function() { window.__devCards = this.checked; refreshWanderersForRoom(); });
    document.getElementById('dev-card-phase').addEventListener('change', function() { window.__devCardPhase = this.value; refreshWanderersForRoom(); });
    devHostSelect.addEventListener('change', function() { window.__devCardHost = this.value; refreshWanderersForRoom(); });
    window.__devRevealFast = false;
    document.getElementById('dev-reveal-fast').addEventListener('change', function() { window.__devRevealFast = this.checked; });
    document.getElementById('dev-card-preview').addEventListener('click', () => { if (window.KarasukiCardFace) KarasukiCardFace.preview(); });
    // Two taps (no browser dialog): the first arms it for 3 seconds.
    const resetBtn = document.getElementById('dev-card-reset');
    let resetArmed = 0;
    resetBtn.addEventListener('click', () => {
      if (Date.now() > resetArmed) {
        resetArmed = Date.now() + 3000;
        resetBtn.textContent = 'Tap again to reset';
        setTimeout(() => { if (Date.now() > resetArmed) resetBtn.textContent = 'Reset my cards'; }, 3100);
        return;
      }
      resetArmed = 0;
      resetBtn.textContent = 'Reset my cards';
      devResetCards();
    });
    document.getElementById('dev-clear-quest').addEventListener('click', () => {

      try {
        if (window.BoohaAdventure && BoohaAdventure.save) {
          const data = BoohaAdventure.save.load();
          weeklyUtsurobaState(data).drifterQuest = null;
          delete data.weekly.drifterQuest;
          BoohaAdventure.save.save(data);
          invalidateQuestCache();
        }
        refreshMemoryTrailOnReturn();
      } catch(_) {}
      
    });

    setInterval(() => {
      const el = document.getElementById('dev-room-info');
      if (el) {
        const quest    = loadDrifterQuest();
        const orbsHere = weeklyOrbs.filter(o => o.roomId === state.roomId && !o.collected);
        const qInfo = quest
          ? `q:${quest.active} m:${quest.memIdx} ${quest.collectedMemoryId ? 'carrying:'+quest.collectedMemoryId : 'carrying:none'}`
          : 'quest:none';
        el.innerHTML = `room:${state.roomId} | orbs:${orbsHere.length}<br>${qInfo}`;
      }
    }, 200);
  }

  function _utsurobaCurriculumUnlocked() {
    if (window.__devUtsuroba) return true;
    return window.BoohaUnlockSystem &&
      typeof BoohaUnlockSystem.isWeeklyWorldGateOpen === 'function'
      ? BoohaUnlockSystem.isWeeklyWorldGateOpen()
      : false;
  }

  function hasTrustedKarasukiEntry() {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('from') === 'maze' || params.has('room')) return true;
      return [
        'booha_return_to_checkpoint', 'booha_bonus_return_room',
        'happy_house_return_room', 'utsuroba_return_room',
        'grimmerglen_return_room',
      ].some(key => sessionStorage.getItem(key));
    } catch (_) { return false; }
  }

  function showLockedWorld(worldName, worldNameJP) {
    const style = document.createElement('style');
    style.textContent = `
      html,body{margin:0;min-height:100%;background:#05030a;color:#f5eaff;}
      body{display:grid;place-items:center;font-family:Georgia,'Times New Roman',serif;}
      .world-lock{width:min(440px,calc(100% - 36px));padding:34px 26px 30px;border:1px solid rgba(216,168,255,.32);border-radius:20px;background:linear-gradient(155deg,rgba(40,18,55,.92),rgba(8,5,15,.96));box-shadow:0 24px 70px rgba(0,0,0,.55),0 0 36px rgba(150,75,210,.12);text-align:center;}
      .world-lock-mark{font-size:2.2rem;color:#d8a8ff;text-shadow:0 0 24px rgba(216,168,255,.7);}
      .world-lock h1{margin:12px 0 6px;font-size:clamp(1.35rem,5vw,1.9rem);font-weight:400;letter-spacing:.04em;}
      .world-lock-jp{margin:0;color:#b9a9c8;font-size:.9rem;letter-spacing:.12em;}
      .world-lock p{margin:22px auto 0;max-width:31em;color:#c9bad5;font-size:.92rem;line-height:1.65;}
      .world-lock p small{display:block;margin-top:7px;color:#81718f;font-size:.86em;}
      .world-lock-actions{display:flex;justify-content:center;flex-wrap:wrap;gap:10px;margin-top:24px;}
      .world-lock-actions a{padding:9px 15px;border:1px solid rgba(216,168,255,.42);border-radius:999px;color:#f5eaff;text-decoration:none;font-size:.78rem;letter-spacing:.04em;background:rgba(216,168,255,.08);}
      .world-lock-actions a:hover,.world-lock-actions a:focus-visible{border-color:#d8a8ff;background:rgba(216,168,255,.18);outline:none;}
    `;
    document.head.appendChild(style);
    document.body.innerHTML = `<main class="world-lock" aria-labelledby="world-lock-title"><div class="world-lock-mark" aria-hidden="true">✦</div><h1 id="world-lock-title">${worldName}</h1><p class="world-lock-jp">${worldNameJP}</p><p>This room opens after the 9 games for this week.<small>今週の9つのゲームを終えると、この部屋がひらきます。</small></p><div class="world-lock-actions"><a href="profile.html">Output profile</a><a href="maze.html">Back to Maze</a></div></main>`;
  }

  function guardWorldEntry() {
    if (_utsurobaCurriculumUnlocked() || hasTrustedKarasukiEntry()) return true;
    showLockedWorld('Karasuki', 'カラスキー');
    return false;
  }

  /* ═══════════════════════════════════════════
     DOM BUILD
  ═══════════════════════════════════════════ */
  function buildApp() {
    app       = document.createElement("div"); app.id = "karasuki-app";
    stage     = document.createElement("div"); stage.id = "karasuki-stage";
    roomLayer = document.createElement("div"); roomLayer.id = "karasuki-room-layer";
    canvas    = document.createElement("canvas"); canvas.id = "kara-canvas";
    const fade = document.createElement("div"); fade.id = "kara-fade";
    stage.appendChild(roomLayer); stage.appendChild(canvas); stage.appendChild(fade);
    app.appendChild(stage);
    
    
    coordReadout = document.createElement("div"); coordReadout.id = "coord-readout";
    coordReadout.innerHTML = `<span id="coord-xy">—</span><span class="hint">click to pin · hover to read</span>`;
    pinLog = document.createElement("div"); pinLog.id = "pin-log";
    pinLog.innerHTML = `<div class="log-header"><span>PINS — ${state.roomId}</span><span class="clear-btn" id="clear-pins">CLEAR</span></div><div id="pin-rows"></div>`;
    const toast = document.createElement("div"); toast.id = "copy-toast"; toast.textContent = "copied!";
    portalOverlay = document.createElement("div"); portalOverlay.id = "portal-overlay"; portalOverlay.className = "wpop-overlay";
    portalOverlay.innerHTML = wpopMarkup('portal');
    document.body.innerHTML = "";
    document.body.appendChild(app);
    
    // dev UI removed
    
    document.body.appendChild(toast);
    oddityClueEl = document.createElement('div');
    oddityClueEl.id = 'oddity-clue';
    oddityClueEl.hidden = true;
    document.body.appendChild(oddityClueEl);
    document.body.appendChild(portalOverlay);
    injectBonusPopOverlay(); injectWandererPopOverlay(); injectUtsuobaPopOverlay(); injectMuenbaPopOverlay(); injectOrbPanel(); injectObserverPop(); injectHappyHousePop();
    
    ctx = canvas.getContext("2d");

    // Teal/gold "personal" identity — was a copy-pasted purple that made
    // this indistinguishable from the Utsuroba popup.
    const PROFILE_THEME = {
      bg: 'linear-gradient(160deg,#031a18 0%,#052a24 55%,#02120f 100%)',
      border: 'rgba(45,212,191,.5)',
      accent1: '#2dd4bf', accent2: '#ffd66b', accent3: '#8be8d8',
      glow1: 'rgba(45,212,191,.6)', glow2: 'rgba(255,214,107,.35)',
      btnBorder: 'rgba(45,212,191,.9)', btnColor: '#d6fff6',
    };
    wpopThemeBox('portal', PROFILE_THEME);
    wpopSetIconImage('portal', 'assets/img/boo-moon.webp', 'Your profile', 'image-profile');
    wpopSetLock('portal', false);
    wpopSetText(document.getElementById('portal-title-en'), '');
    wpopSetText(document.getElementById('portal-title-jp'), '');
    wpopSetText(document.getElementById('portal-eyebrow-en'), 'YOUR PROFILE');
    const portalEyebrowJp = document.getElementById('portal-eyebrow-jp');
    wpopSetText(portalEyebrowJp, 'プロフィール');
    portalEyebrowJp.style.color = PROFILE_THEME.accent3;
    const portalBodyEn = document.getElementById('portal-body-en');
    const portalBodyJp = document.getElementById('portal-body-jp');
    portalBodyEn.style.color = '#e6fff9'; portalBodyEn.style.textShadow = '0 0 20px rgba(45,212,191,.4)';
    portalBodyJp.style.color = '#b8ece2';
    wpopSetText(portalBodyEn, 'Do you want to go to your profile page?');
    wpopSetText(portalBodyJp, 'プロフィールページに行きますか？');
    wpopSetActions('portal', [
      { en: 'Yes', jp: 'はい', border: `1.5px solid ${PROFILE_THEME.btnBorder}`, color: PROFILE_THEME.btnColor, background: `${PROFILE_THEME.accent1}22`,
        onClick: () => { try { sessionStorage.setItem('karasuki_return_room', 'room_08'); } catch (_) {} window.location.href = PORTAL.href; } },
      { en: 'No', jp: 'いいえ', border: `1.5px solid ${PROFILE_THEME.accent1}44`, color: `${PROFILE_THEME.accent3}99`,
        onClick: closePortal }
    ]);
    portalOverlay.addEventListener("click", (e) => { if (e.target === portalOverlay) closePortal(); });
  }

  function openPortal() {
    if (performance.now() < portalCooldownUntil) return;
    if (openDoor('profile', true, () => {
      try { sessionStorage.setItem('karasuki_return_room', 'room_08'); } catch (_) {}
      window.location.href = PORTAL.href;
    }, () => { portalCooldownUntil = performance.now() + POPUP_COOLDOWN_MS; })) return;
    openWpopOverlay(portalOverlay, 'rgba(0,0,0,0.86)');
  }
  function closePortal()  { closeWpopOverlay(portalOverlay, 300); }
  function isPortalOpen() { return portalOverlay && portalOverlay.style.display === 'flex'; }

  function exitToMaze() {
    if (state.mazeExiting) return;
    state.mazeExiting = true; state.clickTarget = null;
    MUSIC.park();
    try {
      sessionStorage.setItem('booha_return_to_checkpoint', '1');
      const storedWeek  = sessionStorage.getItem('booha_active_week');
      const storedGhost = sessionStorage.getItem('booha_active_ghost');
      if (storedWeek)  sessionStorage.setItem('booha_return_week',  storedWeek);
      if (storedGhost) sessionStorage.setItem('booha_return_ghost', storedGhost);
      sessionStorage.setItem('booha_return_ix', String(MAZE_EXIT.treeIX));
      sessionStorage.setItem('booha_return_iy', String(MAZE_EXIT.treeIY));
    } catch (_) {}
    const fadeEl = document.getElementById("kara-fade");
    fadeEl.style.transition = `opacity ${FADE_MS}ms ease-in`; fadeEl.style.opacity = "1";
    setTimeout(() => {
      // Keep the Maze's existing page and its authorized music player if possible.
      try {
        const previous = new URL(document.referrer);
        const maze = new URL(MAZE_EXIT.mazeUrl, window.location.href);
        if (previous.origin === maze.origin && previous.pathname === maze.pathname && history.length > 1) {
          history.back(); return;
        }
      } catch (_) {}
      window.location.href = MAZE_EXIT.mazeUrl;
    }, FADE_MS + 60);
  }

  /* ═══════════════════════════════════════════
     CANVAS / FIT
  ═══════════════════════════════════════════ */
 function resizeCanvas() {
  // Android phones can report very high DPR values.
  // A huge internal canvas + gradients/shadows = laggy Booha.
  const rawDpr = window.devicePixelRatio || 1;
  const dprCap = perfTier === 'low' ? 1 : (IS_PHONE ? 1.5 : 2);
  const dpr = Math.min(rawDpr, dprCap);

  canvas.style.width = WORLD_W + "px";
  canvas.style.height = WORLD_H + "px";

  canvas.width = Math.round(WORLD_W * dpr);
  canvas.height = Math.round(WORLD_H * dpr);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
  
  function fitStage() {
    const scale = Math.max(window.innerWidth / WORLD_W, window.innerHeight / WORLD_H);
    stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
  }

  /* ═══════════════════════════════════════════
     COORD MODE
  ═══════════════════════════════════════════ */
  function toggleCoordMode() {
    state.coordMode = !state.coordMode;
    
    if (coordToggle) coordToggle.classList.toggle("active", state.coordMode);
    coordReadout.classList.toggle("show",  state.coordMode);
    pinLog.classList.toggle("show",        state.coordMode);
    pinLog.querySelector(".log-header span").textContent = `PINS — ${state.roomId}`;
    const cb = document.getElementById("dev-coords-toggle");
    if (cb && cb.checked !== state.coordMode) cb.checked = state.coordMode;
  }
  function dropPin(wx, wy) { const label = `${Math.round(wx)}, ${Math.round(wy)}`; pins.push({ x: wx, y: wy, label }); renderPinLog(); copyText(label); showToast(`pinned ${label}`); }
  function renderPinLog() {
    const rows = document.getElementById("pin-rows"); if (!rows) return;
    rows.innerHTML = pins.map((p, i) => `<div class="pin-row" data-i="${i}"><span class="pin-idx">${i+1}</span><span class="pin-coords">${p.label}</span><span class="pin-copy">copy</span></div>`).join("");
    rows.querySelectorAll(".pin-row").forEach(row => { row.addEventListener("click", () => { const pin = pins[+row.dataset.i]; if (pin) { copyText(pin.label); showToast(`copied ${pin.label}`); } }); });
  }
  let toastTimer = null;
  function showToast(msg) { const t = document.getElementById("copy-toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 1400); }
  async function copyText(txt) { try { await navigator.clipboard.writeText(txt); return; } catch (_) {} try { const ta = document.createElement("textarea"); ta.value = txt; ta.style.cssText = "position:fixed;left:-9999px"; document.body.appendChild(ta); ta.focus(); ta.select(); document.execCommand("copy"); document.body.removeChild(ta); } catch (_) {} }

  /* ═══════════════════════════════════════════
     ROOM HELPERS
  ═══════════════════════════════════════════ */
  function getRoom() { return DATA.rooms[state.roomId]; }
  function getSpawn(room, spawnId) { return room.spawns?.[spawnId] || room.spawns?.default || { x: 480, y: 270 }; }
  function placeGhost(x, y) { state.x = x; state.y = y; }
  const imageCache = new Map();
  let roomLoadDecodeMs = 0;

  // Seasonal room art (js/core/seasonal-backgrounds.js). The look is chosen
  // once when Karasuki opens. The cache stays keyed by room so neighbourhood
  // pruning is unchanged; each image remembers the address it was made for.
  const SEASONAL_LOOK = window.BoohaSeasonalBackgrounds ? window.BoohaSeasonalBackgrounds.activeLook() : null;
  function roomBackgroundSrc(roomId, room) {
    return SEASONAL_LOOK
      ? window.BoohaSeasonalBackgrounds.karasukiRoomSrc(roomId, room.bg, SEASONAL_LOOK)
      : room.bg;
  }

  function getImage(roomId) {
    const room = DATA.rooms[roomId];
    if (!room) return null;
    const src = roomBackgroundSrc(roomId, room);
    const cached = imageCache.get(roomId);
    if (cached && cached.dataset.bgSrc === src) return cached;
    const image = new Image();
    image.decoding = 'async';
    image.dataset.bgSrc = src;
    if (src !== room.bg) {
      // A seasonal image that fails (offline, not cached yet) shows the
      // room's default instead. Registered first, so the room-ready wait
      // never sees this error and simply waits for the default to load.
      image.addEventListener('error', event => {
        if (image.dataset.bgFallback) return;
        image.dataset.bgFallback = 'default';
        event.stopImmediatePropagation();
        image.src = room.bg;
      });
    }
    image.src = src;
    imageCache.set(roomId, image);
    return image;
  }

  function getRoomExits(roomId) {
    return (NPP[roomId] || []).filter(exit => exit && DATA.rooms[exit.to]);
  }

  function trimRoomCachesToNeighborhood(roomId) {
    const keep = new Set([roomId, ...getRoomExits(roomId).map(exit => exit.to)]);
    for (const cachedRoomId of imageCache.keys()) {
      if (!keep.has(cachedRoomId)) imageCache.delete(cachedRoomId);
    }
  }

  function preloadAdjacent(roomId) {
    getImage(roomId);
    for (const exit of getRoomExits(roomId)) getImage(exit.to);
  }

  function showRoom(roomId) {
    preloadAdjacent(roomId);
    trimRoomCachesToNeighborhood(roomId);
    const image = getImage(roomId);
    if (!image) return null;
    image.className = 'karasuki-bg';
    roomLayer.replaceChildren(image);
    currentBg = image;
    return image;
  }

  function waitForKarasukiImage(image, timeoutMs = 1600) {
    if (!image) return Promise.resolve(false);
    const startedAt = performance.now();
    return new Promise(resolve => {
      let settled = false;
      let timer = 0;
      const settle = ready => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        image.removeEventListener('load', onLoad);
        image.removeEventListener('error', onError);
        roomLoadDecodeMs = Math.round(performance.now() - startedAt);
        resolve(ready);
      };
      const decode = () => {
        if (typeof image.decode !== 'function') { settle(image.naturalWidth > 0); return; }
        image.decode().then(() => settle(image.naturalWidth > 0)).catch(() => settle(image.naturalWidth > 0));
      };
      const onLoad = () => decode();
      const onError = () => settle(false);
      image.addEventListener('load', onLoad, { once: true });
      image.addEventListener('error', onError, { once: true });
      timer = window.setTimeout(() => settle(image.naturalWidth > 0), timeoutMs);
      if (image.complete) {
        if (image.naturalWidth > 0) decode();
        else settle(false);
      }
    });
  }

  let currentBg;

  function renderInitialRoom() {
    const room = getRoom(); showRoom(state.roomId);
    const spawn = getSpawn(room, state.spawnId); placeGhost(spawn.x, spawn.y);
    state.spawnX = spawn.x; state.spawnY = spawn.y;
    const now = performance.now();
    state.transitionReadyAt = now + TRANSITION_COOLDOWN_MS;
    arrivalArrowHiddenUntil = now + ARRIVAL_ARROW_DELAY_MS;
    arrivalArrowBackHiddenUntil = now + ARRIVAL_ARROW_DELAY_MS * ARRIVAL_ARROW_BACK_MULTIPLIER;
    
   state.distMovedSinceSpawn = 0; state.clickTarget = null; state.moving = false;
    state.spawnLockUntil = now + 500;
    saveCurrentRoom();
    KarasukiAtmos.setRoom(state.roomId);

    startEntryDrift();
  }

  /* ═══════════════════════════════════════════
     COLLISION
  ═══════════════════════════════════════════ */
  function clampToWorld(nx, ny) { return { x: Math.max(GHOST_RADIUS, Math.min(WORLD_W - GHOST_RADIUS, nx)), y: Math.max(GHOST_RADIUS, Math.min(WORLD_H - GHOST_RADIUS, ny)) }; }
  function pointInRect(px, py, r) { return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h; }
  function canMoveTo(nx, ny) { const rects = getRoom()?.collisions || []; if (!rects.length) return true; for (const r of rects) { if (pointInRect(nx, ny, r)) return true; } return false; }
  function tryMove(nx, ny) {
    const c = clampToWorld(nx, ny); if (canMoveTo(c.x, c.y)) { placeGhost(c.x, c.y); return true; }
    const tx = clampToWorld(nx, state.y); if (canMoveTo(tx.x, tx.y)) { placeGhost(tx.x, tx.y); return true; }
    const ty = clampToWorld(state.x, ny); if (canMoveTo(ty.x, ty.y)) { placeGhost(ty.x, ty.y); return true; }
    return false;
  }

  /* ═══════════════════════════════════════════
     FADE TRANSITION
  ═══════════════════════════════════════════ */
  function transitionTo(exit) {
    if (!exit?.to || state.transitioning) return;
    const nextRoom = DATA.rooms[exit.to]; if (!nextRoom) return;
    // Ask for the next room before covering the current one so warm-cache
    // walks stay instant and cold-cache walks can spend the fade time loading.
    const nextImage = getImage(exit.to);
    preloadAdjacent(exit.to);
    prepareWanderersFor(exit.to);
    state.transitioning = true; state.inputLocked = true; state.clickTarget = null;
    const fadeEl = document.getElementById("kara-fade");
    fadeEl.style.transition = `opacity ${FADE_MS/2}ms ease-in`; fadeEl.style.opacity = "1";
    setTimeout(async () => {
      try {
        showRoom(exit.to);
        state.roomId = exit.to; onRoomChanged(); state.spawnId = exit.spawn || "default";
        saveCurrentRoom();
        const spawn = getSpawn(nextRoom, state.spawnId); placeGhost(spawn.x, spawn.y);
        state.spawnX = spawn.x; state.spawnY = spawn.y; state.arrivalDir = exit.dir || null;
        trail = []; pins = [];
        const now = performance.now();
        state.transitionReadyAt = now + TRANSITION_COOLDOWN_MS;
        arrivalArrowHiddenUntil = now + ARRIVAL_ARROW_DELAY_MS;
        arrivalArrowBackHiddenUntil = now + ARRIVAL_ARROW_DELAY_MS * ARRIVAL_ARROW_BACK_MULTIPLIER;
        state.distMovedSinceSpawn = 0; state.spawnLockUntil = now + 500;
        const lh = pinLog.querySelector(".log-header span"); if (lh) lh.textContent = `PINS — ${state.roomId}`;
        renderPinLog();
        await waitForKarasukiImage(nextImage);
        // Then a short, capped wait for the sprites, so they don't pop in.
        await whenWanderersReady(WANDERER_READY_CAP_MS);
      } catch (error) {
        console.warn('[Karasuki] Room image readiness failed; revealing fallback room.', error);
      }
      // The reveal starts as the screen clears, not behind the black.
      if (WDRAW) WDRAW.beginReveal(activeWanderers, performance.now());
      fadeEl.style.transition = `opacity ${FADE_MS/2}ms ease-out`; fadeEl.style.opacity = "0";
      setTimeout(() => { state.transitioning = false; state.inputLocked = false; startEntryDrift(); }, FADE_MS/2 + 30);
    }, FADE_MS/2 + 20);
  }

  function getNPPExit(now) {
    if (now < state.transitionReadyAt) return null;
    if (isEntryDriftActive()) return null;
    const npps = NPP[state.roomId]; if (!npps) return null;
    const OPPOSITE = { left:'right', right:'left', up:'down', down:'up' };
    const arrivalExit = state.arrivalDir ? OPPOSITE[state.arrivalDir] : null;
    for (const npp of npps) {
      if (Math.hypot(state.x - npp.x, state.y - npp.y) <= NPP_RADIUS) {
        if (npp.dir === arrivalExit && now < arrivalArrowBackHiddenUntil) return null;
        return npp;
      }
    }
    return null;
  }

  /* ═══════════════════════════════════════════
     TRAIL
  ═══════════════════════════════════════════ */
  function addTrailParticle(x, y, now) {
    const interval = perfTier === 'low' ? 90 : 45;
    const maxTrail = perfTier === 'low' ? 30 : TRAIL_MAX;
    if (now - state.lastTrailT < interval) return; state.lastTrailT = now;
    const [col1, col2] = roomColorPair(state.roomId);
    trail.push({ x: x + (Math.random()-0.5)*10, y: y + GHOST_R*0.55 + (Math.random()-0.5)*8, vx: (Math.random()-0.5)*0.4, vy: -Math.random()*0.5, life: 1, size: 2+Math.random()*4.5, color: Math.random()>0.5?col1:col2 });
    if (trail.length > maxTrail) trail.shift();
  }

  /* ═══════════════════════════════════════════
     DRAW EXIT ARROWS
  ═══════════════════════════════════════════ */
  function drawExitArrows(now) {
    const npps = NPP[state.roomId]; if (!npps) return;
    const moveReveal = Math.min(1, state.distMovedSinceSpawn / ARROW_MOVE_THRESHOLD); if (moveReveal <= 0) return;
    const sec = now/1000; const [col1,col2] = roomColorPair(state.roomId);
    const OPPOSITE = { left:"right", right:"left", up:"down", down:"up" };
    const arrivalExit = state.arrivalDir ? OPPOSITE[state.arrivalDir] : null;
    /* Round 2 Pass 14: which exit (if any) leads toward the active
       quest's next trail room — see findNextDirTo(). Re-derived every
       frame (cheap BFS, ~15 rooms) since state.roomId changes far more
       than questNavTargetRoomId does. */
    const questNextDir = questNavTargetRoomId ? findNextDirTo(state.roomId, questNavTargetRoomId) : null;
    npps.forEach((npp, i) => {
      if (!npp.dir) return;
      const isBackDir = (npp.dir === arrivalExit);
      const hiddenUntil = isBackDir ? arrivalArrowBackHiddenUntil : arrivalArrowHiddenUntil;
      const delayRemaining = hiddenUntil - now; if (delayRemaining > 400) return;
      const revealFade = Math.min(1, Math.max(0, 1-(delayRemaining/(isBackDir?ARRIVAL_ARROW_DELAY_MS*ARRIVAL_ARROW_BACK_MULTIPLIER:ARRIVAL_ARROW_DELAY_MS))));
      const isQuestDir = npp.dir === questNextDir;
      const arrowCol1 = isQuestDir ? '#ffd966' : col1;
      const arrowCol2 = isQuestDir ? '#fff4cf' : col2;
      const angle = DIR_ANGLE[npp.dir]??0; const pulse = 0.5+0.5*Math.sin(sec*2.2+i*1.3);
      const bounce = Math.sin(sec*(isQuestDir?3.4:2.2)+i*1.3)*(isQuestDir?9:6);
      const ax = npp.x+Math.cos(angle)*bounce; const ay = npp.y+Math.sin(angle)*bounce;
      const fadeAlpha = revealFade*moveReveal;
      ctx.save(); ctx.translate(ax,ay); ctx.rotate(angle);
      const haloR = isQuestDir ? 52 : 40;
      const ga = ctx.createRadialGradient(0,0,0,0,0,haloR); ga.addColorStop(0,arrowCol1); ga.addColorStop(1,"transparent");
      ctx.globalAlpha = fadeAlpha*((isQuestDir?0.20:0.10)+pulse*(isQuestDir?0.14:0.08)); ctx.fillStyle = ga; ctx.beginPath(); ctx.arc(0,0,haloR,0,Math.PI*2); ctx.fill();
      [{ox:-11,a:0.65},{ox:4,a:1.0}].forEach(({ox,a}) => {
        ctx.globalAlpha = fadeAlpha*a*(0.38+pulse*0.32); ctx.strokeStyle = arrowCol1; ctx.lineWidth = isQuestDir?3.4:2.5; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.shadowBlur = isQuestDir?18:12; ctx.shadowColor = arrowCol2;
        ctx.beginPath(); ctx.moveTo(ox-7,-10); ctx.lineTo(ox+7,0); ctx.lineTo(ox-7,10); ctx.stroke(); ctx.shadowBlur = 0;
      });
      ctx.globalAlpha = fadeAlpha*(0.60+pulse*0.38); ctx.fillStyle = "#fff"; ctx.shadowBlur = isQuestDir?20:14; ctx.shadowColor = arrowCol1;
      ctx.beginPath(); ctx.arc(0,0,isQuestDir?6.5:5,0,Math.PI*2); ctx.fill(); ctx.shadowBlur = 0; ctx.restore();
    });
  }

  /* ═══════════════════════════════════════════
     DRAW PORTAL ORB
  ═══════════════════════════════════════════ */
  // Teal/gold "waypoint" palette — this used to be an exact copy of
  // Happy House's color array, making the two indistinguishable on the map.
  const PORTAL_COLORS = ['#2dd4bf','#5eead4','#ffd66b','#38bdf8','#7dd8c6','#ffe08a'];

  function drawPortalOrb(now) {
    if (state.roomId !== "room_08") return;
    const sec = now/1000;
    const cycleT = (sec*0.28)%PORTAL_COLORS.length;
    const idx0 = Math.floor(cycleT)%PORTAL_COLORS.length; const idx1 = (idx0+1)%PORTAL_COLORS.length;
    const t = cycleT-Math.floor(cycleT);
    const col = lerpHex(PORTAL_COLORS[idx0],PORTAL_COLORS[idx1],t);
    const col2 = lerpHex(PORTAL_COLORS[(idx1+1)%PORTAL_COLORS.length],PORTAL_COLORS[(idx1+2)%PORTAL_COLORS.length],t);
    const pulse = 0.5+0.5*Math.sin(sec*2.6); const pulse2 = 0.5+0.5*Math.sin(sec*1.8+1.2);
    ctx.save();
    const ambient = ctx.createRadialGradient(PORTAL.x,PORTAL.y,0,PORTAL.x,PORTAL.y,72);
    ambient.addColorStop(0,col+"00"); ambient.addColorStop(0.3,col+"28"); ambient.addColorStop(0.6,col+"44"); ambient.addColorStop(1,"transparent");
    ctx.globalAlpha = 0.55+pulse*0.35; ctx.fillStyle = ambient; ctx.beginPath(); ctx.arc(PORTAL.x,PORTAL.y,72,0,Math.PI*2); ctx.fill();
    const cloud2 = ctx.createRadialGradient(PORTAL.x,PORTAL.y,0,PORTAL.x,PORTAL.y,52);
    cloud2.addColorStop(0,col2+"00"); cloud2.addColorStop(0.25,col2+"22"); cloud2.addColorStop(0.55,col2+"38"); cloud2.addColorStop(1,"transparent");
    ctx.globalAlpha = 0.4+pulse2*0.3; ctx.fillStyle = cloud2; ctx.beginPath(); ctx.arc(PORTAL.x,PORTAL.y,52,0,Math.PI*2); ctx.fill();
    const innerR = 10+pulse*6;
    const energy = ctx.createRadialGradient(PORTAL.x,PORTAL.y,0,PORTAL.x,PORTAL.y,innerR*2.8);
    energy.addColorStop(0,"transparent"); energy.addColorStop(0.25,col+"55"); energy.addColorStop(0.55,col+"cc"); energy.addColorStop(0.75,col+"66"); energy.addColorStop(1,"transparent");
    ctx.globalAlpha = 0.85+pulse*0.13; ctx.shadowBlur = 18+pulse*16; ctx.shadowColor = col; ctx.fillStyle = energy; ctx.beginPath(); ctx.arc(PORTAL.x,PORTAL.y,innerR*2.8,0,Math.PI*2); ctx.fill(); ctx.shadowBlur = 0;
    const dotCount = 8;
    for (let d = 0; d < dotCount; d++) {
      const ringR = 18+pulse*4+(d%2)*8; const speed = d%2===0?0.7:-0.5;
      const angle = (sec*speed)+(d/dotCount)*Math.PI*2;
      const dx = PORTAL.x+Math.cos(angle)*ringR; const dy = PORTAL.y+Math.sin(angle)*ringR;
      const sparkA = 0.3+0.7*Math.abs(Math.sin(sec*2.5+d*0.8)); const sparkR = 1.2+pulse*1.0;
      ctx.globalAlpha = sparkA; const sparkCol = d%2===0?col:col2;
      ctx.fillStyle = sparkCol; ctx.shadowBlur = 8; ctx.shadowColor = sparkCol;
      ctx.beginPath(); ctx.arc(dx,dy,sparkR,0,Math.PI*2); ctx.fill(); ctx.shadowBlur = 0;
    }
    for (let w = 0; w < 3; w++) {
      const wAngle = (sec*0.4)+(w/3)*Math.PI*2; const wR = 14+pulse2*5;
      ctx.globalAlpha = 0.18+pulse*0.14; ctx.strokeStyle = w%2===0?col:col2; ctx.lineWidth = 1.5; ctx.shadowBlur = 10; ctx.shadowColor = col;
      ctx.beginPath(); ctx.arc(PORTAL.x,PORTAL.y,wR,wAngle,wAngle+Math.PI*0.7); ctx.stroke(); ctx.shadowBlur = 0;
    }
    // Waypoint ring — small compass-like tick marks, giving the profile
    // portal its own "personal marker" silhouette instead of just being
    // Happy House's swirl in a different color.
    const tickCount = 12;
    for (let i = 0; i < tickCount; i++) {
      const tickAngle = (i / tickCount) * Math.PI * 2 + sec * 0.15;
      const tickR1 = 34, tickR2 = i % 3 === 0 ? 41 : 38;
      const x1 = PORTAL.x + Math.cos(tickAngle) * tickR1, y1 = PORTAL.y + Math.sin(tickAngle) * tickR1;
      const x2 = PORTAL.x + Math.cos(tickAngle) * tickR2, y2 = PORTAL.y + Math.sin(tickAngle) * tickR2;
      ctx.globalAlpha = 0.35 + pulse2 * 0.25;
      ctx.strokeStyle = i % 3 === 0 ? col2 : col; ctx.lineWidth = i % 3 === 0 ? 1.8 : 1.1;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.restore();
  }

  /* ═══════════════════════════════════════════
     DRAW MAZE EXIT ARROW
  ═══════════════════════════════════════════ */
  function drawMazeExitArrow(now) {
    if (state.roomId !== MAZE_EXIT.roomId) return;
    const moveReveal = Math.min(1,state.distMovedSinceSpawn/ARROW_MOVE_THRESHOLD); if (moveReveal<=0) return;
    const sec = now/1000; const pulse = 0.5+0.5*Math.sin(sec*2.4); const bounce = Math.sin(sec*2.4)*7;
    const ax = MAZE_EXIT.x; const ay = MAZE_EXIT.y+bounce;
    const col1="#44ff88"; const col2="#aa44ff"; const col3="#aaffcc";
    ctx.save(); ctx.globalAlpha = moveReveal;
    const ambient = ctx.createRadialGradient(ax,ay,0,ax,ay,56);
    ambient.addColorStop(0,col1+"44"); ambient.addColorStop(0.5,col2+"22"); ambient.addColorStop(1,"transparent");
    ctx.globalAlpha = moveReveal*(0.18+pulse*0.14); ctx.fillStyle = ambient; ctx.beginPath(); ctx.arc(ax,ay,56,0,Math.PI*2); ctx.fill();
    ctx.save(); ctx.translate(ax,ay); ctx.rotate(Math.PI/2);
    [{ox:-12,a:0.55},{ox:5,a:1.0}].forEach(({ox,a}) => {
      ctx.globalAlpha = moveReveal*a*(0.42+pulse*0.38); ctx.strokeStyle = col1; ctx.lineWidth = 3.0; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.shadowBlur = 16; ctx.shadowColor = col2;
      ctx.beginPath(); ctx.moveTo(ox-9,-12); ctx.lineTo(ox+9,0); ctx.lineTo(ox-9,12); ctx.stroke(); ctx.shadowBlur = 0;
    });
    ctx.restore();
    ctx.globalAlpha = moveReveal*(0.70+pulse*0.28); ctx.shadowBlur = 18; ctx.shadowColor = col1;
    const dotG = ctx.createRadialGradient(ax,ay,0,ax,ay,7);
    dotG.addColorStop(0,col3); dotG.addColorStop(0.5,col1); dotG.addColorStop(1,"transparent");
    ctx.fillStyle = dotG; ctx.beginPath(); ctx.arc(ax,ay,7,0,Math.PI*2); ctx.fill(); ctx.shadowBlur = 0;
    ctx.globalAlpha = moveReveal*(0.55+pulse*0.25); ctx.font = "bold 13px monospace"; ctx.fillStyle = col3; ctx.textAlign = "center"; ctx.shadowBlur = 10; ctx.shadowColor = col1;
    ctx.fillText("MAZE",ax,ay-28); ctx.shadowBlur = 0; ctx.textAlign = "left"; ctx.restore();
  }

  function lerpHex(a, b, t) {
    const ah = parseInt(a.replace('#',''),16), bh = parseInt(b.replace('#',''),16);
    const ar=(ah>>16)&0xff, ag=(ah>>8)&0xff, ab=ah&0xff;
    const br=(bh>>16)&0xff, bg=(bh>>8)&0xff, bb=bh&0xff;
    const rr=Math.round(ar+(br-ar)*t), rg=Math.round(ag+(bg-ag)*t), rb=Math.round(ab+(bb-ab)*t);
    
    return '#'+[rr,rg,rb].map(v=>v.toString(16).padStart(2,'0')).join('');
  }

 

  /* ═══════════════════════════════════════════
     DRAW PINS
  ═══════════════════════════════════════════ */
  function drawPins(now) {
    if (!state.coordMode || !pins.length) return;
    const sec = now/1000;
    pins.forEach((p,i) => {
      const pulse = 0.5+0.5*Math.sin(sec*3+i);
      ctx.save();
      ctx.globalAlpha=0.80+pulse*0.18; ctx.strokeStyle="#ff8ae2"; ctx.lineWidth=1; ctx.setLineDash([3,3]);
      ctx.beginPath(); ctx.moveTo(p.x-14,p.y); ctx.lineTo(p.x+14,p.y); ctx.moveTo(p.x,p.y-14); ctx.lineTo(p.x,p.y+14); ctx.stroke(); ctx.setLineDash([]);
      ctx.globalAlpha=1; ctx.fillStyle="#ff4fc8";
      if (shadowsEnabled) { ctx.shadowBlur=8; ctx.shadowColor="#ff8ae2"; }
      ctx.beginPath(); ctx.arc(p.x,p.y,4,0,Math.PI*2); ctx.fill(); ctx.shadowBlur=0;
      ctx.font="bold 10px monospace"; const tw=ctx.measureText(p.label).width; const bx=p.x+10, by=p.y-18;
      ctx.globalAlpha=0.88; ctx.fillStyle="rgba(0,0,0,.75)"; ctx.beginPath(); ctx.roundRect(bx-4,by-11,tw+10,15,5); ctx.fill();
      ctx.fillStyle="#ff8ae2"; ctx.globalAlpha=1; ctx.fillText(`${i+1}. ${p.label}`,bx+1,by); ctx.restore();
    });
  }

  /* ═══════════════════════════════════════════
     DOORS (js/karasuki-doors.js)
     The rules and what Yes does stay in this file.
  ═══════════════════════════════════════════ */
  // If that file did not load, the old orbs and popups below still work.
  const DOORS = window.KarasukiDoors || null;
  // The number of games being tried with ?preview=steps, or null for the real week.
  const triedGames = () => (window.KarasukiSteps ? window.KarasukiSteps.forced() : null);
  let portalCooldownUntil = 0;
  // Read once per room and per popup, not on every frame: each check loads the save.
  const doorsAwake = {};
  function readDoors() {
    if (!DOORS) return;
    const forced = triedGames();
    const real = { utsuroba: _utsurobaCurriculumUnlocked(), muenba: muenbaUnlocked(), grimmerglen: grimmerglenUnlocked() };
    BONUS_TREES.forEach(tree => { real[tree.id] = _bonusUnlocked(tree.id); });
    Object.keys(real).forEach(id => { doorsAwake[id] = forced === null ? real[id] : forced >= 9; });
  }
  const doorEnv = {
    booha: state, unlocked: id => !!doorsAwake[id],
    calm: !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches),
  };
  // This week's best class: games cleared (worlds) or games with 2 stars
  // (arcade: checkWeeklyBonusGames in unlock-system.js), and for the arcade each game's stars.
  function doorProgress(id) {
    const forced = triedGames();
    try {
      const A = window.BoohaAdventure;
      if (DOORS.DOORS[id].kind !== 'game') return { games: forced !== null ? forced : Math.max(...['pb', 'br', 'bc'].map(c => A.scores.weeklyCompletedFor(c))) };
      const stars = (A.save.load().weekly || {}).gameStars || {};
      return ['pb', 'br', 'bc'].map(c => {
        const list = A.registry.getForCurriculum(c).map((g, i) => ({ name: g.name, stars: forced !== null ? (i < forced ? 2 : i === forced ? 1 : 0) : stars[g.saveId] || 0 }));
        return { list, games: list.filter(g => g.stars >= 2).length, all: list.reduce((n, g) => n + g.stars, 0) };
      }).reduce((best, c) => (c.games > best.games || (c.games === best.games && c.all > best.all) ? c : best));
    } catch (_) { return { games: forced || 0 }; }
  }
  function openDoor(id, unlocked, onYes, onClose) {
    if (!DOORS) return false;
    readDoors();
    // Trying nine games shows the open door, but only a door that is really open lets him in.
    if (triedGames() !== null && !unlocked) onYes = onClose;
    state.clickTarget = null; state.moving = false;
    const [x, y] = DOORS.DOORS[id].light, r = stage.getBoundingClientRect();
    return DOORS.open(id, {
      ...doorProgress(id), unlocked: id in doorsAwake ? doorsAwake[id] : unlocked, onYes, onClose,
      at: [r.left + x / WORLD_W * r.width, r.top + y / WORLD_H * r.height],
    });
  }

  /* ═══════════════════════════════════════════
     MAIN DRAW FRAME
  ═══════════════════════════════════════════ */
  function drawFrame(now) {
    ctx.clearRect(0,0,WORLD_W,WORLD_H);
  
    
    const sec = now/1000; const [col1,col2] = roomColorPair(state.roomId);
    for (let i=ripples.length-1;i>=0;i--) {
      const rp=ripples[i]; rp.life-=0.038; if(rp.life<=0){ripples.splice(i,1);continue;}
      ctx.save(); ctx.globalAlpha=rp.life*0.72; ctx.strokeStyle="rgba(255,138,226,.95)"; ctx.lineWidth=1.5;
      ctx.beginPath(); ctx.arc(rp.x,rp.y,(1-rp.life)*38+5,0,Math.PI*2); ctx.stroke(); ctx.restore();
    }
    for (let i=trail.length-1;i>=0;i--) {
      const p=trail[i];
      if (shadowsEnabled) {
        const gr=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,p.size*2.4);
        gr.addColorStop(0,p.color); gr.addColorStop(1,"transparent");
        ctx.globalAlpha=p.life*0.48; ctx.fillStyle=gr; ctx.beginPath(); ctx.arc(p.x,p.y,p.size*2.4,0,Math.PI*2); ctx.fill();
      }
      ctx.globalAlpha=p.life*0.90; ctx.fillStyle="#fff"; ctx.beginPath(); ctx.arc(p.x,p.y,p.size*0.3,0,Math.PI*2); ctx.fill();
      ctx.globalAlpha=1; p.life-=0.022; p.x+=p.vx; p.y+=p.vy;
    }
    trail=trail.filter(p=>p.life>0);
    if (DOORS) { DOORS.draw(ctx, state.roomId, now, doorEnv); drawExitArrows(now); drawMazeExitArrow(now); }
    else { drawPortalOrb(now); drawMuenbaOrb(now); drawGrimmerglenPortal(now); drawExitArrows(now); drawMazeExitArrow(now); drawHappyHouseOrb(now); drawBonusTrees(now); drawUtsurobPortalMarker(now); }
    drawWanderers(now); drawObserver(now); drawOrbs(now); drawOddities(now); drawBarba(now); drawNuppi(now); drawCardHosts(now);
    
    const bobFreq=(Math.PI*2)/(HOVER_PERIOD/1000); const bobPhase=sec*bobFreq;
    const bob=Math.sin(bobPhase)*HOVER_AMP; const wobble=Math.sin(bobPhase*2)*2.2;
    const gx=state.x, gy=state.y+bob;
    const pulse=0.5+0.5*Math.sin(sec*2.1);
    const sx=1-Math.sin(bobPhase)*0.07; const sy=(1+Math.sin(bobPhase)*0.10)*(state.moving?1.08:1.0);
    ctx.save(); ctx.globalAlpha=0.22+pulse*0.12;
    const halo=ctx.createRadialGradient(gx,gy+3,0,gx,gy+3,GHOST_R*2.2);
    halo.addColorStop(0,col1); halo.addColorStop(0.5,col2); halo.addColorStop(1,"transparent");
    ctx.fillStyle=halo; ctx.beginPath(); ctx.arc(gx,gy+3,GHOST_R*2.2,0,Math.PI*2); ctx.fill();
    ctx.globalAlpha=0.18+pulse*0.07;
    const shd=ctx.createRadialGradient(gx,gy+GHOST_R*0.85,0,gx,gy+GHOST_R*0.85,GHOST_R*0.9);
    shd.addColorStop(0,"rgba(0,0,0,.65)"); shd.addColorStop(1,"transparent");
    ctx.fillStyle=shd; ctx.beginPath(); ctx.arc(gx,gy+GHOST_R*0.85,GHOST_R*0.9,0,Math.PI*2); ctx.fill(); ctx.restore();
    ctx.save(); ctx.translate(gx,gy); ctx.rotate(wobble*Math.PI/180); ctx.scale(sx,sy);
    if(ghostImg.complete&&ghostImg.naturalWidth>0){ctx.drawImage(ghostImg,-GHOST_R,-GHOST_R,GHOST_R*2,GHOST_R*2);}
    else{ctx.globalAlpha=1;ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(0,0,GHOST_R*0.7,0,Math.PI*2);ctx.fill();}
    ctx.restore(); drawPins(now);
  }

  /* ═══════════════════════════════════════════
     MOVEMENT
  ═══════════════════════════════════════════ */
  function handleClickMovement(now) {
    if (!state.clickTarget) { state.moving = false; return; }
    const tx=state.clickTarget.x, ty=state.clickTarget.y;
    const dx=tx-state.x, dy=ty-state.y, dist=Math.hypot(dx,dy);
    if (dist<=CLICK_STOP_DIST) { state.clickTarget=null; state.moving=false; return; }
    const prevX=state.x, prevY=state.y;
    const moved=tryMove(state.x+(dx/dist)*SPEED, state.y+(dy/dist)*SPEED);
    state.moving=moved;
    if (!moved) { state.clickTarget=null; state.moving=false; }
    else { state.distMovedSinceSpawn+=Math.hypot(state.x-prevX,state.y-prevY); addTrailParticle(state.x,state.y,now); }
  }

  /* ═══════════════════════════════════════════
     MODAL GUARD
  ═══════════════════════════════════════════ */
   function anyModalOpen() {
    return (
      (turn && turn.isOpen())    ||      // until the dark has lifted off the turned forest
      (DOORS && DOORS.isOpen())  ||
      state.transitioning        ||
      state.mazeExiting          ||
      state.muenbaExiting        ||
      state.grimmerglenExiting   ||
      isPortalOpen()             ||
      isBonusPopOpen()           ||
      isWandererPopOpen()        ||
      isUtsuobaPopOpen()         ||
      isMuenbaPopupOpen()        ||
      isObserverPopOpen()        ||
      isBarbaPopOpen()           ||
      isNuppiPopOpen()           ||
      isOrbPanelOpen()           ||
      isHappyHousePopOpen()      ||
      isGrimmerglenPopupOpen()   ||
      isCardEncounterOpen()      ||
      isCardChallengeOpen()
    );
  }

  function updatePerfTier(now, countForTier = true) {
    worldPerf.sample(now, { countForTier });
    perfTier = worldPerf.getTier();
  }

  function staticFrameOverlayOpen() {
    return (turn && turn.isAsleep()) || (DOORS && DOORS.isOpen()) || state.mazeExiting || state.muenbaExiting || isPortalOpen()
      || isBonusPopOpen() || isWandererPopOpen() || isUtsuobaPopOpen()
      || isMuenbaPopupOpen() || isObserverPopOpen() || isBarbaPopOpen() || isNuppiPopOpen()
      || isOrbPanelOpen() || isHappyHousePopOpen() || isGrimmerglenPopupOpen()
      || isCardEncounterOpen() || isCardChallengeOpen() || state.grimmerglenExiting;
  }

  function scheduleKarasukiFrame() {
    if (worldInitialized && !pageHidden && !rafHandle) rafHandle = requestAnimationFrame(tick);
  }

  /* ═══════════════════════════════════════════
     MAIN LOOP
  ═══════════════════════════════════════════ */
function tick(now) {
  rafHandle = null;
  if (pageHidden) return;
  if (staticFrameOverlayOpen()) worldPerf.pause();
  else updatePerfTier(now, !state.transitioning);
  // Keep motion stable on Android when frames stutter.
  // 32ms max = about a 30fps floor.
  const dt = Math.min(32, Math.max(8, now - (lastTickTime || now)));
  lastTickTime = now;

  // Cap speed multiplier so one bad frame does not make Booha lurch forward.
  const speedMult = Math.min(1.6, dt / TARGET_DT);
  SPEED = BASE_SPEED * speedMult;

  if (!anyModalOpen()) {
    tickEntryDrift(now);
    handleClickMovement(now);
    updateWanderers(now);
    updateBarba(now);
    updateNuppi(now);

    const driftDone = !isEntryDriftActive();
    const spawnUnlocked =
      driftDone &&
      now >= (state.spawnLockUntil || 0) &&
      state.distMovedSinceSpawn >= ARROW_MOVE_THRESHOLD;

    if (state.roomId === "room_08" && state.moving && driftDone) {
      if (Math.hypot(state.x - PORTAL.x, state.y - PORTAL.y) <= PORTAL_TRIGGER_R) {
        state.clickTarget = null;
        state.moving = false;
        openPortal();
      }
    }

    if (spawnUnlocked && state.roomId === MAZE_EXIT.roomId) {
      if (Math.hypot(state.x - MAZE_EXIT.x, state.y - MAZE_EXIT.y) <= MAZE_EXIT.r) {
        state.clickTarget = null;
        state.moving = false;
        exitToMaze();
      }
    }

    if (spawnUnlocked) checkUtsuobaPortal();
    if (spawnUnlocked) checkMuenbaPortal();
    if (spawnUnlocked) checkGrimmerglenPortal();
    if (spawnUnlocked) checkHappyHousePortal();

    if (spawnUnlocked) {
      const exit = getNPPExit(now);
      if (exit) {
        state.clickTarget = null;
        state.moving = false;
        transitionTo(exit);
      }
    }
  }

  if (!staticFrameOverlayOpen() && worldPerf.shouldRender(now)) drawFrame(now);
  scheduleKarasukiFrame();
}

  /* ═══════════════════════════════════════════
     INPUT
  ═══════════════════════════════════════════ */
  function getGamesThisWeek() {
  try {
    const data = (window.BoohaAdventure && BoohaAdventure.save)
      ? BoohaAdventure.save.load()
      : null;
    const cg = data?.weekly?.completedGames;
    return cg && typeof cg === 'object' ? Object.keys(cg).length : 0;
  } catch (_) { return 0; }
}

function getBoohaFirstName() {
  try {
    const direct = localStorage.getItem('booha_first_name');
    if (direct) return direct.charAt(0).toUpperCase() + direct.slice(1).toLowerCase().slice(0, 12);
    return '';
  } catch (_) { return ''; }
}

function getObserverRoomId() {
  const rooms = Object.keys(window.KARASUKI_DATA.OBSERVER_COORDS);
  const cal   = window.CALENDAR.getCurrentCurriculumWeek();
  const m = (cal && cal.month)      || 1;
  const w = (cal && cal.weekNumber) || 1;
  const running = (m - 1) * 4 + w;              // month 7, week 3 → 27
  return rooms[(running * 7) % rooms.length];   // stride 7 is coprime with 15 → full cycle
}

  
let observerPopEl   = null;
let observerPopOpen = false;

function injectObserverPop() {
  if (observerPopEl) return;
  observerPopEl = document.createElement('div');
  observerPopEl.id = 'observer-pop';
  observerPopEl.style.cssText = `
    display:none;position:fixed;inset:0;z-index:9250;
    align-items:center;justify-content:center;
    background:rgba(0,0,0,0);transition:background 0.3s ease;`;
  observerPopEl.innerHTML = `
   <section role="dialog" aria-modal="true" aria-labelledby="obs-pop-title" aria-describedby="obs-pop-line-en" style="
      background:radial-gradient(circle at 50% 18%,rgba(132,204,22,.14),transparent 36%),linear-gradient(160deg,#071108 0%,#0c1a12 58%,#030804 100%);
      border:1px solid rgba(163,230,53,0.72);border-radius:18px;padding:0 0 30px;
      width:min(520px,92vw);max-height:92vh;overflow-y:auto;text-align:center;
      font-family:'Georgia',serif;position:relative;
      box-shadow:0 0 0 1px rgba(190,242,100,0.16),0 0 42px rgba(101,163,13,0.5),0 0 96px rgba(132,204,22,0.28),inset 0 0 34px rgba(132,204,22,0.06);">
      <div style="height:4px;margin:0 22% 8px;border-radius:99px;background:linear-gradient(90deg,transparent,#84cc16,#d9f99d,transparent);box-shadow:0 0 15px rgba(163,230,53,0.82);"></div>
      <div style="padding:20px 0 12px;display:flex;align-items:center;justify-content:center;">
        <img src="assets/img/karasuki/observer-2.webp"
          alt="The Observers"
          style="max-width:88%;max-height:min(210px,38vw);object-fit:contain;
                 filter:drop-shadow(0 0 18px rgba(163,230,53,0.72)) drop-shadow(0 0 34px rgba(132,204,22,0.32));"/>
      </div>
      <button id="obs-pop-close" style="
        position:absolute;top:12px;right:14px;background:transparent;
        border:none;cursor:pointer;font-size:1rem;
        color:rgba(217,249,157,0.78);padding:7px 10px;">✕</button>
      <p style="font-family:monospace;font-size:clamp(.62rem,2.2vw,.76rem);font-weight:700;letter-spacing:.2em;color:#a3e635;margin:0 24px 5px;text-shadow:0 0 12px rgba(163,230,53,.7);">OBSERVER LOG</p>
      <p style="font-family:'Noto Sans JP',serif;font-size:clamp(.72rem,2.8vw,.9rem);color:#c7e89a;margin:0 24px 4px;">観察記録</p>
      <h2 id="obs-pop-title" style="font-size:clamp(1.65rem,6vw,2.2rem);letter-spacing:.08em;color:#f7fee7;margin:0 22px 3px;text-shadow:0 0 18px rgba(163,230,53,0.62),0 0 34px rgba(132,204,22,0.3);">THE OBSERVERS</h2>
      <p style="font-family:'Noto Sans JP',serif;font-size:clamp(.9rem,3.4vw,1.1rem);color:#bef264;margin:0 24px 18px;">観察者たち</p>
      <section style="margin:0 22px 18px;padding:15px 18px 14px;border:1px solid rgba(163,230,53,0.58);border-radius:13px;background:rgba(9,28,12,0.78);text-align:left;box-shadow:0 0 22px rgba(101,163,13,0.22),inset 0 0 18px rgba(132,204,22,0.08);">
        <div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;">
          <span style="font-family:monospace;font-size:clamp(.68rem,2.5vw,.82rem);font-weight:700;letter-spacing:.12em;color:#bef264;text-shadow:0 0 10px rgba(163,230,53,.55);">WEEKLY ACTIVITY</span>
          <span id="obs-pop-count" style="font-family:monospace;font-size:clamp(.82rem,3vw,1rem);font-weight:700;color:#f7fee7;letter-spacing:.04em;"></span>
        </div>
        <div aria-hidden="true" style="height:10px;margin:11px 0 8px;border-radius:99px;background:rgba(54,83,20,0.56);overflow:hidden;box-shadow:inset 0 0 0 1px rgba(190,242,100,0.26),0 0 10px rgba(132,204,22,0.18);">
          <span id="obs-pop-meter" style="display:block;height:100%;width:0%;border-radius:99px;background:linear-gradient(90deg,#365314,#65a30d,#a3e635,#d9f99d);box-shadow:0 0 14px rgba(163,230,53,0.86);transition:width .35s ease;"></span>
        </div>
        <p id="obs-pop-count-jp" style="font-family:'Noto Sans JP',serif;font-size:clamp(.75rem,2.8vw,.92rem);line-height:1.55;color:rgba(190,242,100,0.78);margin:0;"></p>
      </section>
      <div style="margin:0 22px;padding:18px 20px 19px;border-left:3px solid #a3e635;border-radius:0 12px 12px 0;background:rgba(27,46,13,0.72);text-align:left;box-shadow:inset 0 0 25px rgba(132,204,22,0.1),0 0 18px rgba(101,163,13,0.16);">
      <p id="obs-pop-line-en" style="
        font-size:clamp(1rem,3.8vw,1.25rem);line-height:1.6;
        color:#f7fee7;margin:0 0 8px;letter-spacing:.02em;text-shadow:0 0 12px rgba(163,230,53,.18);"></p>
      <p id="obs-pop-line-jp" style="
        font-size:clamp(.88rem,3.4vw,1.05rem);line-height:1.75;
        color:rgba(217,249,157,0.82);margin:0;
        font-family:'Noto Sans JP',serif;letter-spacing:.04em;"></p>
      </div>
    </section>`;
  document.body.appendChild(observerPopEl);
  document.getElementById('obs-pop-close')
    .addEventListener('click', closeObserverPop);
  observerPopEl.addEventListener('click', e => {
    if (e.target === observerPopEl) closeObserverPop();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && observerPopOpen) closeObserverPop();
  });
}

function openObserverPop() {
  const games   = getGamesThisWeek();
  const lines   = window.KARASUKI_DATA.OBSERVER_LINES;
  const line    = lines[Math.min(games, lines.length - 1)];
  const name    = getBoohaFirstName();
  const en      = name ? line.en.replace('{name}', name) : line.en.replace('{name}, ', '').replace('{name}、', '');
  const jp      = name ? line.jp.replace('{name}', name) : line.jp.replace('{name}、', '').replace('{name}, ', '');
  const target  = 9;
  const percent = Math.min(100, Math.round((games / target) * 100));
  document.getElementById('obs-pop-line-en').textContent = en;
  document.getElementById('obs-pop-line-jp').innerHTML = furi(jp, line.furigana || {});
  document.getElementById('obs-pop-count').textContent = `${games} / ${target} GAMES PLAYED`;
  document.getElementById('obs-pop-count-jp').innerHTML = furi(`${games}回プレイした。`, { '回': 'かい' });
  document.getElementById('obs-pop-meter').style.width = `${percent}%`;
  observerPopOpen = true;
  observerPopEl.style.display    = 'flex';
  observerPopEl.style.background = 'rgba(1,8,1,0.90)';
  state.clickTarget = null;
  if (window.UtsuSfx && typeof window.UtsuSfx.observerOpen === 'function') window.UtsuSfx.observerOpen();
}

function closeObserverPop() {
  observerPopOpen = false;
  if (window.UtsuSfx && typeof window.UtsuSfx.skeletonClose === 'function') window.UtsuSfx.skeletonClose();
  observerPopEl.style.background = 'rgba(0,0,0,0)';
  setTimeout(() => { if (!observerPopOpen) observerPopEl.style.display = 'none'; }, 300);
  observerPopCooldownUntil = performance.now() + POPUP_COOLDOWN_MS;
}

function isObserverPopOpen() { return observerPopOpen; }

function clickCheckObserver(worldX, worldY) {
  if (performance.now() < observerPopCooldownUntil) return false;
  const roomId = getObserverRoomId();
  if (state.roomId !== roomId) return false;
  const coord  = window.KARASUKI_DATA.OBSERVER_COORDS[roomId];
  if (!coord) return false;
  if (Math.hypot(worldX - coord.x, worldY - coord.y) <= 80) {
    openObserverPop(); return true;
  }
  return false;
}

 /* ── Nuppi images ── */
  const nuppiImg1 = new Image();
  nuppiImg1.src = 'assets/img/wanderers/nuppi-1.webp';
  const nuppiImg2 = new Image();
  nuppiImg2.src = 'assets/img/wanderers/nuppi-2.webp';
  const barbaImg = new Image();
 
  /* ── Nuppi constants ── */
  const NUPPI_SIZE        = 52;
  const NUPPI_HIT_R       = 80;
  const NUPPI_SPEED       = 0.55;
  const NUPPI_WOBBLE_AMP  = 6;
  const NUPPI_WOBBLE_FREQ = 0.0009;
  const NUPPI_AWARE_DIST  = 480;
  const NUPPI_EXIT_DIST   = 60;
  const NUPPI_IDLE_DRIFT  = 0.18;
  const NUPPI_GLOW_R      = 90;
  const NUPPI_FLASHLIGHT_REWARD = 3;
  const MAX_FLASHLIGHT_CHARGES = 5;
  let nuppiChargeClaimable = false;
 
 /* ── Nuppi dialogue ── */
const NUPPI_LINES = [
  {
    en: "{name}, you came back.",
    jp: "{name}、また来たね。"
  },
  {
    en: "{name}, something followed you here. Not me.",
    jp: "{name}、何かがついてきたよ。私じゃない。"
  },
  {
    en: "{name}, I heard your name once. I kept it.",
    jp: "{name}、名前を一回聞いたよ。取っておいた。"
  },
  {
    en: "{name}, you looked sad before. I watched.",
    jp: "{name}、さっき悲しそうだったね。見てたよ。"
  },
  {
    en: "{name}, I gave something to someone like you. They threw it away.",
    jp: "{name}、きみに似た子に何かあげたよ。捨てられたけど。"
  },

  {
    en: "{name}, don’t worry. I only remember small things.",
    jp: "{name}、だいじょうぶ。小さいことしか覚えてないよ。"
  },
  {
    en: "{name}, your shadow came first.",
    jp: "{name}、影のほうが先に来たよ。"
  },
  {
    en: "{name}, I found a lost thought. Is it yours?",
    jp: "{name}、なくした考えを見つけたよ。きみの？"
  },
  {
    en: "{name}, I was quiet. That doesn’t mean I wasn’t listening.",
    jp: "{name}、静かにしてたよ。聞いてなかったわけじゃないよ。"
  },
  {
    en: "{name}, Booha trusts you. I’m still thinking.",
    jp: "{name}、ブーハーはきみを信じてるよ。私はまだ考え中。"
  },
  {
    en: "{name}, the maze changed when you blinked.",
    jp: "{name}、まばたきした時に、めいろが変わったよ。"
  },
  {
    en: "{name}, I saved a sound for you. It was very small.",
    jp: "{name}、きみに音を取っておいたよ。すごく小さい音。"
  },
  {
    en: "{name}, someone forgot this place. Maybe on purpose.",
    jp: "{name}、だれかがここを忘れたよ。わざとかも。"
  },
  {
    en: "{name}, if you hear your name twice, don’t answer the second one.",
    jp: "{name}、名前を二回聞いたら、二回目には返事しないで。"
  },
  {
    en: "{name}, I like your name. It fits in my pocket.",
    jp: "{name}、その名前、いいね。ポケットに入る。"
  },
  {
    en: "{name}, I saw a door pretending to be a wall.",
    jp: "{name}、壁のふりをしてるドアを見たよ。"
  },
  {
    en: "{name}, I’m not lost. I just don’t agree with the map.",
    jp: "{name}、私はまいごじゃないよ。地図と意見が合わないだけ。"
  },
  {
    en: "{name}, one of the lights blinked when you looked away.",
    jp: "{name}、きみが見てない時、光が一つまばたきしたよ。"
  },
  {
    en: "{name}, I found a button. Not the kind you press.",
    jp: "{name}、ボタンを見つけたよ。押すほうじゃないやつ。"
  },
  {
    en: "{name}, don’t step on the quiet parts.",
    jp: "{name}、静かなところはふまないでね。"
  },
  {
    en: "{name}, I think the maze likes you. That might be bad.",
    jp: "{name}、めいろはきみが好きみたい。ちょっとこわいね。"
  },
  {
    en: "{name}, I heard Booha laughing behind the trees.",
    jp: "{name}、木の後ろでブーハーが笑ってたよ。"
  },
  {
    en: "{name}, I had a dream, but it ran away.",
    jp: "{name}、夢を見たよ。でも逃げちゃった。"
  },
  {
    en: "{name}, if you find a key, ask what it forgot.",
    jp: "{name}、カギを見つけたら、何を忘れたか聞いてね。"
  },
  {
    en: "{name}, your footsteps sound different today.",
    jp: "{name}、今日の足音、いつもとちがうね。"
  },
  {
    en: "{name}, I put your worry under a rock. Don’t lift it.",
    jp: "{name}、心配を石の下に入れたよ。持ち上げないでね。"
  },
  {
    en: "{name}, the forest said hello. Very quietly.",
    jp: "{name}、森がこんにちはって言ったよ。すごく小さく。"
  },
  {
    en: "{name}, I’m smiling. You can tell because I said so.",
    jp: "{name}、私は笑ってるよ。そう言ったからわかるでしょ。"
  },
  {
    en: "{name}, something shiny is pretending not to be important.",
    jp: "{name}、キラキラしたものが、大事じゃないふりをしてるよ。"
  },
  {
    en: "{name}, I don’t bite. I collect.",
    jp: "{name}、かまないよ。集めるだけ。"
  },
  {
    en: "{name}, if Booha runs, follow. If I run, maybe don’t.",
    jp: "{name}、ブーハーが走ったらついていって。私が走ったら……どうかな。"
  },
  {
    en: "{name}, I found a memory with no owner.",
    jp: "{name}、持ち主のいない思い出を見つけたよ。"
  },
  {
    en: "{name}, the dark isn’t empty. It’s just shy.",
    jp: "{name}、暗いところは空っぽじゃないよ。はずかしがりなだけ。"
  },
  {
    en: "{name}, I was here before I arrived.",
    jp: "{name}、来る前からここにいたよ。"
  },
  {
    en: "{name}, don’t worry. I only know some of your secrets.",
    jp: "{name}、だいじょうぶ。秘密は少ししか知らないよ。"
  }
];

  // Pass 20D: Nuppi's short Japanese dialogue uses the shared renderer so
  // the reading aid stays visible without duplicating every line as HTML.
  // Terms are intentionally phrase-sized where possible; UtsuFurigana sorts
  // them longest-first before applying the ruby markup.
  const NUPPI_FURIGANA = {
    '何か': 'なにか',
    '名前': 'なまえ',
    '一回': 'いっかい',
    '聞いた': 'きいた',
    '取っておいた': 'とっておいた',
    '悲しそう': 'かなしそう',
    '影': 'かげ',
    '先': 'さき',
    '来た': 'きた',
    '考え中': 'かんがえちゅう',
    '考え': 'かんがえ',
    '見つけた': 'みつけた',
    '静かな': 'しずかな',
    '静か': 'しずか',
    '聞いて': 'きいて',
    '信じて': 'しんじて',
    '時': 'とき',
    '音': 'おと',
    '忘れた': 'わすれた',
    '二回': 'にかい',
    '返事': 'へんじ',
    '壁': 'かべ',
    '地図': 'ちず',
    '意見': 'いけん',
    '合わない': 'あわない',
    '見てない': 'みてない',
    '光': 'ひかり',
    '一つ': 'ひとつ',
    '押す': 'おす',
    '好き': 'すき',
    '木': 'き',
    '後ろ': 'うしろ',
    '夢': 'ゆめ',
    '今日': 'きょう',
    '足音': 'あしおと',
    '心配': 'しんぱい',
    '石': 'いし',
    '下': 'した',
    '持ち上げ': 'もちあげ',
    '森': 'もり',
    '私': 'わたし',
    '笑って': 'わらって',
    '言った': 'いった',
    '大事': 'だいじ',
    '集める': 'あつめる',
    '走った': 'はしった',
    '持ち主': 'もちぬし',
    '思い出': 'おもいで',
    '暗い': 'くらい',
    '空っぽ': 'からっぽ',
    '来る': 'くる',
    '秘密': 'ひみつ',
    '少し': 'すこし',
    '覚えて': 'おぼえて'
  };
 
  /* ── Nuppi state ── */
  const nuppi = {
    roomId:    null,
    x:         0,
    y:         0,
    wobbleT:   0,
    aware:     false,
    exitTarget: null,
    frozen:    false,
    idleAngle: Math.random() * Math.PI * 2,
    idleTimer: 0,
  };
 
  let nuppiPopEl            = null;
  let nuppiPopOpen          = false;
  let nuppiPopCooldownUntil = 0;
 
  function nuppiRandomRoom(exclude) {
    const pool = Object.keys(DATA.rooms).filter(r => r !== exclude);
    return pool[Math.floor(Math.random() * pool.length)];
  }
 
  function nuppiPlaceInRoom(roomId) {
    nuppi.roomId     = roomId;
    nuppi.x          = WORLD_W / 2 + (Math.random() - 0.5) * 300;
    nuppi.y          = WORLD_H / 2 + (Math.random() - 0.5) * 180;
    nuppi.aware      = false;
    nuppi.exitTarget = null;
    nuppi.frozen     = false;
    nuppi.idleAngle  = Math.random() * Math.PI * 2;
    nuppi.idleTimer  = 0;
  }
 
  function nuppiPickExit() {
    const exits = NPP[nuppi.roomId];
    if (!exits || !exits.length) {
      const edgeTargets = [
        { x: 200,           y: WORLD_H / 2 },
        { x: WORLD_W - 200, y: WORLD_H / 2 },
        { x: WORLD_W / 2,   y: 200         },
        { x: WORLD_W / 2,   y: WORLD_H - 200 },
      ];
      return edgeTargets[Math.floor(Math.random() * edgeTargets.length)];
    }
    const exit = exits[Math.floor(Math.random() * exits.length)];
    return { x: exit.x, y: exit.y };
  }
 
  function initNuppi() {
    nuppiPlaceInRoom(nuppiRandomRoom(state.roomId));
    injectNuppiPop();
    refreshNuppiChargeState();
  }
 
  function onRoomChangedNuppi() {
    if (nuppi.roomId === state.roomId) {
      nuppi.aware      = true;
      nuppi.exitTarget = nuppiPickExit();
    }
  }
 
 function updateNuppi(now) {
    if (nuppi.frozen) return;
    // Use actual elapsed time so movement is frame-rate independent
    const dt = Math.min(50, Math.max(8, now - (nuppi._lastNow || now)));
    nuppi._lastNow = now;
    const dtScale  = dt / (1000 / 60); // normalize to 60fps baseline
    nuppi.wobbleT += dt;

    if (nuppi.roomId !== state.roomId) {
      _nuppiIdleDrift(dtScale);
      return;
    }

    if (nuppi.aware && nuppi.exitTarget) {
      const dx   = nuppi.exitTarget.x - nuppi.x;
      const dy   = nuppi.exitTarget.y - nuppi.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= NUPPI_EXIT_DIST) {
        nuppiPlaceInRoom(nuppiRandomRoom(state.roomId));
        return;
      }
      nuppi.x += (dx / dist) * NUPPI_SPEED * dtScale;
      nuppi.y += (dy / dist) * NUPPI_SPEED * dtScale;
    } else if (!nuppi.aware) {
      if (Math.hypot(state.x - nuppi.x, state.y - nuppi.y) < NUPPI_AWARE_DIST) {
        nuppi.aware      = true;
        nuppi.exitTarget = nuppiPickExit();
      } else {
        _nuppiIdleDrift(dtScale);
      }
    }

    nuppi.x = Math.max(120, Math.min(WORLD_W - 120, nuppi.x));
    nuppi.y = Math.max(120, Math.min(WORLD_H - 120, nuppi.y));
  }

  function _nuppiIdleDrift(dtScale) {
    nuppi.idleTimer -= 16 * dtScale;
    if (nuppi.idleTimer <= 0) {
      nuppi.idleAngle = Math.random() * Math.PI * 2;
      nuppi.idleTimer = 2000 + Math.random() * 3000;
    }
    nuppi.x += Math.cos(nuppi.idleAngle) * NUPPI_IDLE_DRIFT * dtScale;
    nuppi.y += Math.sin(nuppi.idleAngle) * NUPPI_IDLE_DRIFT * dtScale;
    nuppi.x  = Math.max(200, Math.min(WORLD_W - 200, nuppi.x));
    nuppi.y  = Math.max(200, Math.min(WORLD_H - 200, nuppi.y));
  }


  
 function drawNuppi(now) {
    if (nuppi.roomId !== state.roomId) return;
    const sec   = now / 1000;
    const bob   = Math.sin(nuppi.wobbleT * NUPPI_WOBBLE_FREQ) * NUPPI_WOBBLE_AMP;
    const pulse = 0.5 + 0.5 * Math.sin(sec * 1.3);
    const nx    = nuppi.x;
    const ny    = nuppi.y + bob;

    ctx.save();

    // Keep the weekly flashlight reward discoverable with a compact blue
    // pulse, while the normal Nuppi state keeps its softer pink glow.
    const halo = ctx.createRadialGradient(nx, ny, 0, nx, ny, NUPPI_GLOW_R * (nuppiChargeClaimable ? 0.95 : 1.4));
    halo.addColorStop(0,   nuppiChargeClaimable ? 'rgba(225,248,255,0.46)' : 'rgba(255,180,220,0.38)');
    halo.addColorStop(0.4, nuppiChargeClaimable ? 'rgba(130,204,255,0.24)' : 'rgba(220,140,200,0.18)');
    halo.addColorStop(0.8, nuppiChargeClaimable ? 'rgba(74,154,255,0.10)' : 'rgba(180,100,200,0.06)');
    halo.addColorStop(1,   'transparent');
    ctx.globalAlpha = nuppiChargeClaimable ? 0.48 + pulse * 0.16 : 0.7 + pulse * 0.25;
    ctx.fillStyle   = halo;
    ctx.beginPath();
    ctx.arc(nx, ny, NUPPI_GLOW_R * (nuppiChargeClaimable ? 0.95 : 1.4), 0, Math.PI * 2);
    ctx.fill();

    // Inner glow stays close to her sprite; it is blue only while a charge
    // can be claimed, and pink otherwise.
    const core = ctx.createRadialGradient(nx, ny, 0, nx, ny, NUPPI_GLOW_R * (nuppiChargeClaimable ? 0.42 : 0.55));
    core.addColorStop(0,   nuppiChargeClaimable ? 'rgba(235,252,255,0.58)' : 'rgba(255,200,240,0.55)');
    core.addColorStop(0.5, nuppiChargeClaimable ? 'rgba(120,201,255,0.30)' : 'rgba(255,140,200,0.28)');
    core.addColorStop(1,   'transparent');
    ctx.globalAlpha = nuppiChargeClaimable ? 0.56 + pulse * 0.18 : 0.55 + pulse * 0.35;
    ctx.fillStyle   = core;
    ctx.beginPath();
    ctx.arc(nx, ny, NUPPI_GLOW_R * (nuppiChargeClaimable ? 0.42 : 0.55), 0, Math.PI * 2);
    ctx.fill();

    // Sprite drawn last — sits on top of glow
    if (nuppiImg1.complete && nuppiImg1.naturalWidth > 0) {
      const ratio = nuppiImg1.naturalWidth / (nuppiImg1.naturalHeight || 1);
      const dw    = NUPPI_SIZE * 2;
      const dh    = dw / ratio;
      ctx.globalAlpha = 0.96;
      ctx.drawImage(nuppiImg1, nx - dw / 2, ny - dh / 2, dw, dh);
    } else {
      ctx.globalAlpha = 0.88;
      ctx.fillStyle   = 'rgba(220,180,200,0.7)';
      ctx.beginPath();
      ctx.arc(nx, ny, NUPPI_SIZE * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
 }

 
  function clickCheckNuppi(worldX, worldY) {
    if (performance.now() < nuppiPopCooldownUntil) return false;
    if (nuppi.roomId !== state.roomId) return false;
    const bob = Math.sin(nuppi.wobbleT * NUPPI_WOBBLE_FREQ * 1000) * NUPPI_WOBBLE_AMP;
    if (Math.hypot(worldX - nuppi.x, worldY - (nuppi.y + bob)) <= NUPPI_HIT_R) {
      openNuppiPop();
      return true;
    }
    return false;
  }
 
  function injectNuppiPop() {
    if (nuppiPopEl) return;
    nuppiPopEl = document.createElement('div');
    nuppiPopEl.id = 'nuppi-pop';
    nuppiPopEl.style.cssText = `
      display:none;position:fixed;inset:0;z-index:9260;
      align-items:center;justify-content:center;
      background:rgba(0,0,0,0);transition:background 0.3s ease;`;
    nuppiPopEl.innerHTML = `
      <div style="
        background:radial-gradient(circle at 50% 0%,rgba(255,119,200,.22),transparent 34%),linear-gradient(165deg,#160812 0%,#08040b 58%,#030205 100%);
        border:2px solid rgba(255,105,180,0.62);
        border-radius:24px;padding:0 0 30px;
        width:min(390px,90vw);max-height:90vh;overflow-y:auto;
        text-align:center;font-family:'Georgia',serif;position:relative;
        box-shadow:0 0 0 1px rgba(255,209,236,.12),0 0 28px rgba(255,79,163,.52),0 0 74px rgba(255,20,147,.25),inset 0 0 34px rgba(255,105,180,.08);">
        <div style="height:4px;margin:0 22% 5px;border-radius:99px;background:linear-gradient(90deg,transparent,#ff4fa3,#ffd1ec,#ff4fa3,transparent);box-shadow:0 0 16px rgba(255,105,180,.9);"></div>
        <div style="padding:22px 0 8px;display:flex;align-items:center;justify-content:center;">
          <img src="assets/img/wanderers/nuppi-2.webp"
            alt="Nuppi"
            style="max-width:76%;max-height:min(210px,42vw);object-fit:contain;
                   filter:drop-shadow(0 0 10px rgba(255,119,200,.9)) drop-shadow(0 0 28px rgba(255,20,147,.45));"/>
        </div>
        <button id="nuppi-pop-close" style="
          position:absolute;top:12px;right:14px;background:transparent;
          border:none;cursor:pointer;font-size:1rem;
          color:rgba(255,209,236,0.72);padding:6px 9px;border-radius:50%;">✕</button>
        <p style="font-family:monospace;font-size:clamp(.66rem,2.4vw,.8rem);font-weight:800;letter-spacing:.2em;color:#ff77c8;margin:0 22px 6px;text-shadow:0 0 12px rgba(255,105,180,.8);">NUPPI SAYS ♡</p>
        <p style="font-family:'Noto Sans JP',serif;font-size:clamp(.72rem,2.8vw,.9rem);color:#ffd1ec;margin:0 24px 16px;">ヌーピーからのひとこと</p>
        <div style="position:relative;margin:0 20px;padding:20px 18px 18px;border:1px solid rgba(255,119,200,.54);border-radius:20px;background:linear-gradient(180deg,rgba(31,7,23,.92),rgba(7,3,10,.9));box-shadow:0 0 22px rgba(255,20,147,.24),inset 0 0 22px rgba(255,105,180,.06);">
        <p id="nuppi-pop-en" style="
          font-size:clamp(.88rem,3.6vw,1.06rem);line-height:1.65;
          color:#fff0f8;margin:0 0 10px;
          letter-spacing:.04em;font-style:italic;text-shadow:0 0 10px rgba(255,119,200,.2);"></p>
        <p id="nuppi-pop-jp" style="
          font-size:clamp(.8rem,3.2vw,.95rem);line-height:1.6;
          color:rgba(255,209,236,0.78);margin:0;
          font-family:'Noto Sans JP',serif;letter-spacing:.06em;"></p>
        </div>
        <p style="margin:15px 24px 0;color:rgba(220,238,255,.78);font:600 .76rem/1.55 system-ui,sans-serif;">Something walks in the Akiya. A flashlight charge makes it vanish, but only for a little while.</p>
        <p style="margin:6px 24px 0;color:rgba(185,221,255,.62);font:500 .72rem/1.55 system-ui,sans-serif;">あきやには なにかが いる。フラッシュライトを つかうと きえる。でも、すこしの あいだだけ。</p>
        <div style="margin:18px 20px 0;padding:15px 16px;border:1px solid rgba(110,182,255,.52);border-radius:16px;background:rgba(21,55,91,.32);box-shadow:inset 0 0 18px rgba(110,182,255,.08);">
          <p style="font-family:monospace;font-size:.68rem;font-weight:800;letter-spacing:.14em;color:#b9ddff;margin:0 0 7px;">NUPPI'S GIFT / ヌーピーの おくりもの</p>
          <p id="nuppi-flashlight-status" aria-live="polite" style="font-family:system-ui,sans-serif;font-size:.76rem;line-height:1.5;color:rgba(220,238,255,.78);margin:0 0 11px;"></p>
          <button id="nuppi-flashlight-button" type="button" style="min-height:42px;padding:9px 12px;border:1px solid rgba(185,221,255,.72);border-radius:8px;color:#06101b;background:#b9ddff;cursor:pointer;font:800 .68rem monospace;letter-spacing:.08em;">TAKE A FLASHLIGHT CHARGE</button>
        </div>
      </div>`;
    document.body.appendChild(nuppiPopEl);
    document.getElementById('nuppi-pop-close').addEventListener('click', closeNuppiPop);
    document.getElementById('nuppi-flashlight-button').addEventListener('click', claimNuppiFlashlightCharge);
    nuppiPopEl.addEventListener('click', e => { if (e.target === nuppiPopEl) closeNuppiPop(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && nuppiPopOpen) closeNuppiPop(); });
  }
 
  function openNuppiPop() {
    const line = NUPPI_LINES[Math.floor(Math.random() * NUPPI_LINES.length)];
    
    const name = getBoohaFirstName();
    const en = name ? line.en.replace('{name}', name) : line.en.replace('{name}, ', '').replace('{name}、', '');
    const jp = name ? line.jp.replace('{name}', name) : line.jp.replace('{name}、', '').replace('{name}, ', '');
    document.getElementById('nuppi-pop-en').textContent = en;
    document.getElementById('nuppi-pop-jp').innerHTML = furi(jp, NUPPI_FURIGANA);
    updateNuppiFlashlightUi();
    
    nuppiPopOpen              = true;
    nuppi.frozen              = true;
    nuppiPopEl.style.display    = 'flex';
    nuppiPopEl.style.background = 'rgba(10,0,8,0.92)';
    state.clickTarget = null;
    if (window.UtsuSfx && typeof window.UtsuSfx.nuppiOpen === 'function') window.UtsuSfx.nuppiOpen();
    if (window.BoohaTravelers) BoohaTravelers.record('nuppi');
  }
 
  function closeNuppiPop() {
    nuppiPopOpen  = false;
    nuppi.frozen  = false;
    if (window.UtsuSfx && typeof window.UtsuSfx.popupClose === 'function') window.UtsuSfx.popupClose();
    nuppiPopEl.style.background = 'rgba(0,0,0,0)';
    setTimeout(() => { if (!nuppiPopOpen) nuppiPopEl.style.display = 'none'; }, 300);
    nuppiPopCooldownUntil = performance.now() + POPUP_COOLDOWN_MS;
  }
 
  function isNuppiPopOpen() { return nuppiPopOpen; }

  /* ── Seasonal Karasuki visitor ──
     This visitor is seasonal atmosphere, not a collectible wanderer. Keeping
     the state separate means Barba never enters the profile, unlock count, or
     weekly evidence systems used by the permanent wanderers. */
  const barba = {
    roomId: null,
    x: 0,
    y: 0,
    wobbleT: 0,
    aware: false,
    exitTarget: null,
    frozen: false,
    idleAngle: Math.random() * Math.PI * 2,
    idleTimer: 0,
  };
  const BARBA_SIZE        = 52;
  const BARBA_HIT_R       = 80;
  const BARBA_SPEED       = 0.55;
  const BARBA_WOBBLE_AMP  = 6;
  const BARBA_WOBBLE_FREQ = 0.0009;
  const BARBA_AWARE_DIST  = 480;
  const BARBA_EXIT_DIST   = 60;
  const BARBA_IDLE_DRIFT  = 0.18;
  const BARBA_GLOW_R      = 94;
  const BARBA_MIN_VISIBLE_MS = 10000;
  let barbaPopEl = null;
  let barbaPopOpen = false;
  let barbaPopCooldownUntil = 0;
  let barbaLineBag = [];
  let barbaLineBagKey = '';

  function seasonalKarasukiConfig() {
    return window.BoohaSkins?.seasonalKarasuki?.() || null;
  }

  function barbaIsActive() {
    return !!seasonalKarasukiConfig();
  }

  function barbaRandomRoom(exclude) {
    let observerRoom = null;
    try { observerRoom = getObserverRoomId(); } catch (_) {}
    const blocked = new Set([exclude, nuppi.roomId, observerRoom]);
    const pool = Object.keys(DATA.rooms).filter(roomId => !blocked.has(roomId));
    const fallback = Object.keys(DATA.rooms).filter(roomId => roomId !== exclude);
    const choices = pool.length ? pool : fallback;
    return choices[Math.floor(Math.random() * choices.length)] || null;
  }

  function barbaPlaceInRoom(roomId) {
    barba.roomId = roomId;
    barba.x = WORLD_W / 2 + (Math.random() - 0.5) * 300;
    barba.y = WORLD_H / 2 + (Math.random() - 0.5) * 180;
    barba.aware = false;
    barba.exitTarget = null;
    barba.frozen = false;
    barba.idleAngle = Math.random() * Math.PI * 2;
    barba.idleTimer = 0;
    barba.visibleSince = 0;
  }

  function barbaPickExit() {
    const exits = NPP[barba.roomId];
    if (!exits || !exits.length) {
      const edgeTargets = [
        { x: 200, y: WORLD_H / 2 },
        { x: WORLD_W - 200, y: WORLD_H / 2 },
        { x: WORLD_W / 2, y: 200 },
        { x: WORLD_W / 2, y: WORLD_H - 200 },
      ];
      return edgeTargets[Math.floor(Math.random() * edgeTargets.length)];
    }
    const exit = exits[Math.floor(Math.random() * exits.length)];
    return { x: exit.x, y: exit.y };
  }

  function initBarba() {
    const config = seasonalKarasukiConfig();
    if (!config) return;
    if (!barbaImg.getAttribute('src')) barbaImg.src = config.asset;
    barbaPlaceInRoom(barbaRandomRoom(state.roomId));
    injectBarbaPop();
  }

  function onRoomChangedBarba() {
    if (!barbaIsActive()) return;
    if (barba.roomId === state.roomId) {
      barba.aware = false;
      barba.exitTarget = null;
      barba.visibleSince = performance.now();
    }
  }

  function updateBarba(now) {
    if (!barbaIsActive() || barba.frozen || !barba.roomId) return;
    const dt = Math.min(50, Math.max(8, now - (barba._lastNow || now)));
    barba._lastNow = now;
    const dtScale = dt / (1000 / 60);
    barba.wobbleT += dt;

    if (barba.roomId !== state.roomId) {
      barbaIdleDrift(dtScale);
      return;
    }

    if (!barba.visibleSince) barba.visibleSince = now;
    const canLeave = now - barba.visibleSince >= BARBA_MIN_VISIBLE_MS;

    if (canLeave && barba.aware && barba.exitTarget) {
      const dx = barba.exitTarget.x - barba.x;
      const dy = barba.exitTarget.y - barba.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= BARBA_EXIT_DIST) {
        barbaPlaceInRoom(barbaRandomRoom(state.roomId));
        return;
      }
      barba.x += (dx / dist) * BARBA_SPEED * dtScale;
      barba.y += (dy / dist) * BARBA_SPEED * dtScale;
    } else if (!barba.aware) {
      if (canLeave && Math.hypot(state.x - barba.x, state.y - barba.y) < BARBA_AWARE_DIST) {
        barba.aware = true;
        barba.exitTarget = barbaPickExit();
      } else {
        barbaIdleDrift(dtScale);
      }
    }

    barba.x = Math.max(120, Math.min(WORLD_W - 120, barba.x));
    barba.y = Math.max(120, Math.min(WORLD_H - 120, barba.y));
  }

  function barbaIdleDrift(dtScale) {
    barba.idleTimer -= 16 * dtScale;
    if (barba.idleTimer <= 0) {
      barba.idleAngle = Math.random() * Math.PI * 2;
      barba.idleTimer = 2000 + Math.random() * 3000;
    }
    barba.x += Math.cos(barba.idleAngle) * BARBA_IDLE_DRIFT * dtScale;
    barba.y += Math.sin(barba.idleAngle) * BARBA_IDLE_DRIFT * dtScale;
    barba.x = Math.max(200, Math.min(WORLD_W - 200, barba.x));
    barba.y = Math.max(200, Math.min(WORLD_H - 200, barba.y));
  }

  // How much of a picture's height is the character (the rest is empty margin).
  const tallness = new Map();
  function tallnessOf(img) {
    if (tallness.has(img.src)) return tallness.get(img.src);
    let part = 1;
    try {
      const c = document.createElement('canvas'); c.width = c.height = 96;
      const q = c.getContext('2d'); q.drawImage(img, 0, 0, 96, 96);
      const px = q.getImageData(0, 0, 96, 96).data, rows = [];
      for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) if (px[(y * 96 + x) * 4 + 3] > 40) { rows.push(y); break; }
      if (rows.length) part = (rows[rows.length - 1] - rows[0] + 1) / 96;
    } catch (_) {}
    tallness.set(img.src, part);
    return part;
  }
  // 1, or for a visitor with a boohaSize: that many times as tall as the player's Booha.
  function visitorScale(config) {
    if (!config?.boohaSize || !barbaImg.complete || !barbaImg.naturalWidth || !ghostImg.complete || !ghostImg.naturalWidth) return config?.boohaSize ? config.boohaSize * GHOST_R / BARBA_SIZE : 1;
    const height = BARBA_SIZE * 2 * barbaImg.naturalHeight / barbaImg.naturalWidth;
    return config.boohaSize * GHOST_R * 2 * tallnessOf(ghostImg) / (height * tallnessOf(barbaImg));
  }

  function drawBarba(now) {
    if (!barbaIsActive() || barba.roomId !== state.roomId) return;
    const config = seasonalKarasukiConfig();
    const sec = now / 1000;
    const bob = Math.sin(barba.wobbleT * BARBA_WOBBLE_FREQ) * BARBA_WOBBLE_AMP;
    const pulse = 0.5 + 0.5 * Math.sin(sec * 1.3);
    const bx = barba.x;
    const by = barba.y + bob;
    const color = config?.color || '#b44dff';
    const scale = visitorScale(config), glowR = BARBA_GLOW_R * 1.45 * scale;
    ctx.save();
    const halo = ctx.createRadialGradient(bx, by, 0, bx, by, glowR);
    halo.addColorStop(0, 'rgba(196,102,255,0.52)');
    halo.addColorStop(0.42, 'rgba(180,77,255,0.22)');
    halo.addColorStop(0.82, 'rgba(255,105,180,0.07)');
    halo.addColorStop(1, 'transparent');
    ctx.globalAlpha = 0.7 + pulse * 0.2;
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(bx, by, glowR, 0, Math.PI * 2); ctx.fill();
    if (barbaImg.complete && barbaImg.naturalWidth > 0) {
      const ratio = barbaImg.naturalWidth / (barbaImg.naturalHeight || 1);
      const dw = BARBA_SIZE * 2 * scale;
      const dh = dw / ratio;
      ctx.globalAlpha = 0.96;
      ctx.shadowBlur = 14 + pulse * 8;
      ctx.shadowColor = color;
      ctx.drawImage(barbaImg, bx - dw / 2, by - dh / 2, dw, dh);
      ctx.shadowBlur = 0;
    } else {
      ctx.globalAlpha = 0.86;
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(bx, by, BARBA_SIZE * 0.7 * scale, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function clickCheckBarba(worldX, worldY) {
    if (performance.now() < barbaPopCooldownUntil) return false;
    if (!barbaIsActive() || barba.roomId !== state.roomId) return false;
    const bob = Math.sin(barba.wobbleT * BARBA_WOBBLE_FREQ) * BARBA_WOBBLE_AMP;
    if (Math.hypot(worldX - barba.x, worldY - (barba.y + bob)) <= Math.max(44, BARBA_HIT_R * visitorScale(seasonalKarasukiConfig()))) {
      openBarbaPop();
      return true;
    }
    return false;
  }

  function injectBarbaPop() {
    if (barbaPopEl) return;
    const config = seasonalKarasukiConfig() || {};
    const asset = config.asset || 'assets/img/wanderers/barba.webp';
    const name = config.name || 'Barba';
    const label = config.popupLabel || `${name.toUpperCase()} SAYS ✦`;
    const labelJp = config.popupLabelJp || `${config.nameJp || name}からの ひとこと`;
    barbaPopEl = document.createElement('div');
    barbaPopEl.id = 'barba-pop';
    barbaPopEl.style.cssText = 'display:none;position:fixed;inset:0;z-index:9260;align-items:center;justify-content:center;background:rgba(0,0,0,0);transition:background .3s ease;padding:12px;';
    barbaPopEl.innerHTML = `
      <div style="background:radial-gradient(circle at 50% 0%,rgba(180,77,255,.24),transparent 35%),linear-gradient(165deg,#10091c 0%,#08040d 58%,#030205 100%);border:2px solid rgba(180,77,255,.68);border-radius:24px;padding:0 0 24px;width:min(390px,92vw);max-height:min(90vh,650px);overflow-y:auto;text-align:center;font-family:'Georgia',serif;position:relative;box-shadow:0 0 0 1px rgba(255,209,236,.12),0 0 28px rgba(180,77,255,.52),0 0 74px rgba(255,20,147,.2),inset 0 0 34px rgba(180,77,255,.08);">
        <div style="height:4px;margin:0 22% 5px;border-radius:99px;background:linear-gradient(90deg,transparent,#b44dff,#ffd1ec,#b44dff,transparent);box-shadow:0 0 16px rgba(180,77,255,.9);"></div>
        <button id="barba-pop-close" type="button" aria-label="Close / 閉じる" style="position:absolute;top:12px;right:14px;background:transparent;border:none;cursor:pointer;font-size:1rem;color:rgba(255,209,236,.78);padding:6px 9px;border-radius:50%;">✕</button>
        <div style="height:min(210px,31vh);padding:18px 0 4px;display:flex;align-items:center;justify-content:center;">
          <img src="${asset}" alt="${name}" style="max-width:76%;max-height:100%;width:auto;height:auto;object-fit:contain;filter:drop-shadow(0 0 10px rgba(180,77,255,.9)) drop-shadow(0 0 28px rgba(255,20,147,.42));" />
        </div>
        <p style="font-family:monospace;font-size:clamp(.66rem,2.4vw,.8rem);font-weight:800;letter-spacing:.2em;color:#d19aff;margin:0 22px 6px;text-shadow:0 0 12px rgba(180,77,255,.8);">${label}</p>
        <p style="font-family:'Noto Sans JP',serif;font-size:clamp(.72rem,2.8vw,.9rem);color:#ead6ff;margin:0 24px 16px;">${labelJp}</p>
        <div style="position:relative;margin:0 20px;padding:18px 16px 16px;border:1px solid rgba(180,77,255,.58);border-radius:20px;background:linear-gradient(180deg,rgba(31,7,43,.92),rgba(7,3,10,.9));box-shadow:0 0 22px rgba(180,77,255,.24),inset 0 0 22px rgba(180,77,255,.06);">
          <p id="barba-pop-en" style="font-size:clamp(.88rem,3.6vw,1.06rem);line-height:1.6;color:#fff0f8;margin:0 0 10px;letter-spacing:.02em;font-style:italic;text-shadow:0 0 10px rgba(180,77,255,.2);"></p>
          <p id="barba-pop-jp" style="font-size:clamp(.8rem,3.2vw,.95rem);line-height:1.8;color:rgba(255,225,248,.84);margin:0;font-family:'Noto Sans JP',serif;letter-spacing:.04em;"></p>
        </div>
      </div>`;
    document.body.appendChild(barbaPopEl);
    document.getElementById('barba-pop-close').addEventListener('click', closeBarbaPop);
    barbaPopEl.addEventListener('click', event => { if (event.target === barbaPopEl) closeBarbaPop(); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && barbaPopOpen) closeBarbaPop(); });
  }

  function nextBarbaLine(lines) {
    if (!Array.isArray(lines) || !lines.length) return null;
    const key = lines.map(line => line.en || '').join('\u0001');
    if (key !== barbaLineBagKey || !barbaLineBag.length) {
      barbaLineBag = lines.map((_, index) => index);
      for (let i = barbaLineBag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [barbaLineBag[i], barbaLineBag[j]] = [barbaLineBag[j], barbaLineBag[i]];
      }
      barbaLineBagKey = key;
    }
    return lines[barbaLineBag.shift()];
  }

  function openBarbaPop() {
    const config = seasonalKarasukiConfig();
    const lines = config?.lines || [];
    if (!lines.length || !barbaPopEl) return;
    const line = nextBarbaLine(lines);
    const name = getBoohaFirstName();
    const en = name ? line.en.replace('{name}', name) : line.en.replace('{name}, ', '');
    const jp = name ? line.jp.replace('{name}', name) : line.jp.replace('{name}、', '');
    document.getElementById('barba-pop-en').textContent = en;
    document.getElementById('barba-pop-jp').innerHTML = furi(jp, line.furigana || {});
    barbaPopOpen = true;
    barba.frozen = true;
    barbaPopEl.style.display = 'flex';
    barbaPopEl.style.background = 'rgba(8,0,15,.92)';
    state.clickTarget = null;
    if (window.UtsuSfx && typeof window.UtsuSfx.popupOpen === 'function') window.UtsuSfx.popupOpen();
    // Record the visitor actually tapped (Barba, Grubb, Marshy, ...), not
    // always Barba: the popup is shared by every season's Karasuki visitor.
    if (window.BoohaTravelers) {
      BoohaTravelers.record(config?.kind || 'barba', { seasonId: window.BoohaSkins?.seasonIdForDate?.() || null });
    }
  }

  function closeBarbaPop() {
    barbaPopOpen = false;
    barba.frozen = false;
    if (window.UtsuSfx && typeof window.UtsuSfx.popupClose === 'function') window.UtsuSfx.popupClose();
    if (barbaPopEl) {
      barbaPopEl.style.background = 'rgba(0,0,0,0)';
      setTimeout(() => { if (!barbaPopOpen) barbaPopEl.style.display = 'none'; }, 300);
    }
    barbaPopCooldownUntil = performance.now() + POPUP_COOLDOWN_MS;
  }

  function isBarbaPopOpen() { return barbaPopOpen; }


  
function drawObserver(now) {
  const roomId = getObserverRoomId();
  if (state.roomId !== roomId) return;
  const coord = window.KARASUKI_DATA.OBSERVER_COORDS[roomId];
  if (!coord) return;
  const sec   = now / 1000;
  const pulse = 0.85 + 0.15 * Math.sin(sec * 0.0015 * 1000);
  const W     = 140;
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.drawImage(observerImg, coord.x - W / 2, coord.y - W, W, W * 1.2);
  ctx.restore();
}

  function stagePointToWorld(clientX, clientY) {
    // rect already reflects the CSS scale on all DPRs — fraction gives correct world coord.
    const rect = stage.getBoundingClientRect();
    const fx = (clientX - rect.left) / rect.width;
    const fy = (clientY - rect.top)  / rect.height;
    return clampToWorld(fx * WORLD_W, fy * WORLD_H);
  }

  function isNearPortal(p) { return state.roomId==="room_08"&&Math.hypot(p.x-PORTAL.x,p.y-PORTAL.y)<=PORTAL.r; }

  function handleInput(clientX, clientY) {
    if (anyModalOpen()) return;
    if (isEntryDriftActive()) return;
    const now = performance.now();
    const p=stagePointToWorld(clientX,clientY);
    if(state.coordMode){dropPin(p.x,p.y);ripples.push({x:p.x,y:p.y,life:1});return;}
    // Interactive elements always respond immediately regardless of tap cooldown
    if(clickCheckOddities(p.x,p.y)){ripples.push({x:p.x,y:p.y,life:1});return;}
    if(clickCheckOrbs(p.x,p.y)){ripples.push({x:p.x,y:p.y,life:1});return;}
    if(isNearPortal(p)){openPortal();ripples.push({x:p.x,y:p.y,life:1});return;}
    if(clickCheckUtsuobaPortal(p.x,p.y)){ripples.push({x:p.x,y:p.y,life:1});return;}
    if(clickCheckMuenbaPortal(p.x,p.y)){ripples.push({x:p.x,y:p.y,life:1});return;}
    if(clickCheckGrimmerglenPortal(p.x,p.y)){ripples.push({x:p.x,y:p.y,life:1});return;}
    if(clickCheckWanderers(p.x,p.y)){ripples.push({x:p.x,y:p.y,life:1});return;}
    if(clickBonusTree(p.x,p.y)){ripples.push({x:p.x,y:p.y,life:1});return;}
    
    if(clickCheckObserver(p.x,p.y)){ripples.push({x:p.x,y:p.y,life:1});return;}
    if(clickCheckHappyHousePortal(p.x,p.y)){ripples.push({x:p.x,y:p.y,life:1});return;}
    
    if(clickCheckBarba(p.x,p.y)){ripples.push({x:p.x,y:p.y,life:1});return;}
    if(clickCheckNuppi(p.x,p.y)){ripples.push({x:p.x,y:p.y,life:1});return;}
 
      // AFTER all the early returns, BEFORE the movement logic:

    
    ripples.push({x:p.x, y:p.y, life:1});   // always show tap feedback
    
   // Block all movement taps until ghost has fully arrived
    if(state.moving) return;
    // Block if still in cooldown
    if(now < state.tapCooldownUntil) return;
    // Ignore taps too close to the ghost's current position
    if(Math.hypot(p.x - state.x, p.y - state.y) < TAP_MIN_DIST) return;
    // Longer cooldown if tapping near the same spot as last tap
    const nearLastTap = state.lastTapPos &&
      Math.hypot(p.x - state.lastTapPos.x, p.y - state.lastTapPos.y) < TAP_NEAR_DIST;
    state.clickTarget  = {x: p.x, y: p.y};
    state.lastTapPos   = {x: p.x, y: p.y};
    state.tapCooldownUntil = now + (nearLastTap ? TAP_NEAR_COOLDOWN_MS : TAP_COOLDOWN_MS);
    
  }

  function bindInput() {
    let lastTouchEnd = 0;
    
    stage.addEventListener("mousemove",(e)=>{ if(!state.coordMode)return; const p=stagePointToWorld(e.clientX,e.clientY); const el=document.getElementById("coord-xy"); if(el)el.textContent=`${Math.round(p.x)}, ${Math.round(p.y)}`; });
    stage.addEventListener("click",(e)=>{ if(performance.now() - lastTouchEnd < 500) return; handleInput(e.clientX,e.clientY); });
    stage.addEventListener("touchend",(e)=>{ if(!e.changedTouches.length)return; lastTouchEnd=performance.now(); const t0=e.changedTouches[0]; handleInput(t0.clientX,t0.clientY); e.preventDefault(); },{passive:false});
  
    document.addEventListener("keydown",(e)=>{ if(e.key==="Escape")closePortal(); });
  }

  /* ═══════════════════════════════════════════
     INIT
  ═══════════════════════════════════════════ */
  function init() {
    if (!guardWorldEntry()) return;
    applyBoohaSkin();
    injectStyles(); buildApp(); injectTrailHud(); injectEchoesTracker(); KarasukiAtmos.init(stage);
    if (window.KarasukiSteps) window.KarasukiSteps.follow(() => state, readDoors);
    readDoors();
    restoreProfileRoom();
    fitStage(); resizeCanvas();
    if (window.KarasukiWoke) window.KarasukiWoke.start({ busy: () => staticFrameOverlayOpen() || anyModalOpen() || anyDialogOpen(), arcadeAwake: () => BONUS_TREES.some(tree => doorsAwake[tree.id]) });
    initOrbs(); refreshOddityFinds(); window.setTimeout(maybeShowOddityPopup, 1200); updateTrailHud(); renderInitialRoom();
    if (window.KarasukiTurn) turn = window.KarasukiTurn.start({ picture: () => roomBackgroundSrc(state.roomId, getRoom()) });
    initWanderers(); initNuppi(); initBarba(); bindInput(); startMusic(true);
    worldPerf.enableOverlay(() => {
      const cache = wandererImageCache.stats();
      return {
        dpr: Math.min(window.devicePixelRatio || 1, perfTier === 'low' ? 1 : (IS_PHONE ? 1.5 : 2)),
        loadedRoomImageCount: imageCache.size,
        loadedCharacterImageCount: cache.loaded,
        decodedImageMemoryBytes: cache.usageBytes,
        wandererCacheUsageBytes: cache.usageBytes,
        wandererCacheBudgetBytes: cache.budgetBytes,
        wandererProtectedBytes: cache.protectedBytes,
        wandererCacheOverBudget: cache.overBudget,
        roomLoadDecodeMs,
        activeAudioBufferCount: 0,
        serviceWorkerCacheVersion: 'booha-assets-2026-580',
        averageFps: worldPerf.metrics().averageFps,
      };
    });
    KarasukiAtmos.setRenderPolicy({
      isBlocked: () => pageHidden || staticFrameOverlayOpen(),
      shouldRender: now => worldPerf.shouldRender(now),
    });
    document.addEventListener('booha:weeklyReset', () => {
      refreshWanderersForRoom();
      refreshNuppiChargeState();
      refreshMemoryTrailOnReturn();
    });
    
    window.addEventListener("resize",()=>{ fitStage(); resizeCanvas(); });
    worldInitialized = true;
    scheduleKarasukiFrame();
  }

  document.addEventListener('visibilitychange', () => {
    pageHidden = document.hidden;
    if (pageHidden) {
      if (clue) clue.hidden();
      if (rafHandle) cancelAnimationFrame(rafHandle);
      rafHandle = null;
      worldPerf.pause();
      return;
    }
    lastTickTime = 0;
    if (worldInitialized) refreshMemoryTrailOnReturn();
    scheduleKarasukiFrame();
  });

  // The save is keyed on booha_userid, which token.js writes only after its
  // async verify returns. init() reads the quest, wanderers and vitality
  // immediately, so it must not run before identity lands. The page is
  // already hidden by token-checking until then.
  if (window.BOOHA_READY) init();
  else document.addEventListener('booha:ready', init, { once: true });



  Object.defineProperty(window, 'b_3910', {
    value: () => {
      try { sessionStorage.setItem('booha_dev_session', '1'); } catch (_) {}
      if (typeof injectDevPanel === 'function') injectDevPanel();
    },
    writable: false,
    configurable: false,
    enumerable: false
  });

})();
