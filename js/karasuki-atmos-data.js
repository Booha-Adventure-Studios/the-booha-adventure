
/* ═══════════════════════════════════════════════════════════
   KARASUKI — ATMOSPHERE DATA
   Design layer only. No logic lives here.
   Engine: js/karasuki-atmosphere.js
   Load order: after karasuki-data.js, before karasuki.js

   Coordinates are WORLD pixels (1536 x 1024), same space as
   spawns / NPP / OBSERVER_COORDS.

   SAFE BAND: fitStage() scales with Math.max, so the world is
   cropped, not letterboxed. On a landscape phone only roughly
   y 165–865 is ever visible. Keep anything that must be seen
   inside that band. Horizontal is safe (landscape is enforced).
   ═══════════════════════════════════════════════════════════ */

window.KARASUKI_ATMOS = {

  /* ── Vitality ladder ──────────────────────────────────────
     Life APPEARS in stages rather than fading up linearly.
     Values are 0..1 on the combined vitality score.        */
  thresholds: {
    motes  : 0.20,   // particles fill in
    flies  : 0.35,   // fireflies wake
    life   : 0.55,   // moths, butterflies, critters
    secret : 0.75,   // this room's signature event
    deep   : 0.90    // crow, silence beat, observer glints
  },

  /* ── Particle presets ─────────────────────────────────────
     cols  : pool of RGB triples, one picked per mote
     size  : [min,max] radius in world px
     fall  : base speed (px/sec at mid depth)
     sway  : lateral wander
     glow  : true = soft sprite, false = solid flake
     rise  : true = drifts upward
     dens  : density multiplier vs the global count       */
  presets: {
    dust      : { cols:[[214,224,224]],                                   size:[1.2,3.0], fall:6,  sway:18, glow:true,  rise:true,  dens:1.00 },
    sparse    : { cols:[[206,218,220]],                                   size:[1.0,2.6], fall:5,  sway:16, glow:true,  rise:true,  dens:0.55 },
    ember     : { cols:[[236,192,124],[255,214,150]],                     size:[1.3,3.2], fall:7,  sway:16, glow:true,  rise:true,  dens:1.00 },
    spark     : { cols:[[255,140,60],[255,190,90]],                       size:[1.2,3.0], fall:11, sway:13, glow:true,  rise:true,  dens:1.15 },
    bluespore : { cols:[[120,190,255],[160,215,255]],                     size:[1.3,3.0], fall:5,  sway:22, glow:true,  rise:true,  dens:1.00 },
    colormote : { cols:[[255,150,190],[140,200,255],[255,214,130],[180,255,200]], size:[1.4,3.2], fall:6, sway:20, glow:true, rise:true, dens:1.10 },
    petal     : { cols:[[244,186,208],[255,214,224]],                     size:[4,8],     fall:26, sway:38, glow:false, rise:false, dens:0.90 },
    candy     : { cols:[[255,150,180],[150,205,255],[255,220,130],[190,160,255]], size:[4,8],   fall:24, sway:40, glow:false, rise:false, dens:0.95 },
    autumn    : { cols:[[212,132,60],[186,96,44],[224,168,86]],           size:[4,9],     fall:34, sway:44, glow:false, rise:false, dens:0.95 },
    snowfall  : { cols:[[238,243,248],[214,226,238]],                     size:[1.6,3.6], fall:18, sway:30, glow:false, rise:false, dens:0.85 }
  },

  /* ── Seasonal rooms ───────────────────────────────────────
     While a seasonal room look is active (snowy art, see
     js/core/seasonal-backgrounds.js), falling leaves and petals
     become snow and butterflies stay away. Vitality stages and
     everything else are unchanged.                          */
  seasonal: {
    presetSwap: { autumn: 'snowfall', petal: 'snowfall' },
    noEvents: ['butterfly']
  },

  /* ── Firefly palettes ──────────────────────────────────── */
  flyColors: {
    teal  : [150,235,205],
    amber : [255,200,120],
    blue  : [130,190,255],
    pink  : [255,170,205]
  },

  /* ── Per-room configuration ───────────────────────────────
     preset      : key from presets above
     fog / cloud : 0..1 amount, 0 = off
     pathLight   : [x,y] the spot the room breathes around,
                   and where memory-motes travel to
     flyZones    : [x, y, w, h] rects fireflies live in
     flyPalette  : keys from flyColors
     events      : weights for the rare-event scheduler.
                   'observer' is auto-suppressed in whichever
                   room the real Observer occupies this week.
     steps       : the nine steps in this room
                   (js/karasuki-steps.js, js/karasuki-watchers.js).
                   ground [horizon, scale]: how tall a person is at y.
                   Phones crop above y 157: keep heads below it.
     signature   : this room's one secret. Types:
                   glowPulse | wisp | darkShape | sparkle
                   orbit | emberRise | sway                */
  rooms: {

    room_01: {
      name: 'The Overgrown Home',
      mood: 'Someone lived here, and the forest took it back.',
      preset: 'dust', fog: 0.90, cloud: 0.00,
      pathLight: [740, 500],
      flyZones: [[60, 290, 220, 150], [950, 240, 540, 220]],
      flyPalette: ['teal', 'amber'],
      events: { crow: 2, critter: 2, moth: 2, observer: 2.5, hush: 2 },
      steps: {
        ground: [130, 0.7],
        lights: [
          { x: 258, y: 254, r: 74, near: 250, dark: 0.96, color: [255, 170, 80] },
          { x: 620, y: 232, r: 58, near: 230, dark: 0.96, color: [255, 170, 80] },
          { x: 398, y: 262, r: 60, near: 230, dark: 0.9 }],
        watchers: [[1322, 318, 1, 3], [850, 262, -1, 6], [1258, 262, -1, 6], [1455, 332, -1, 6],
          [738, 272, -1, 9], [1185, 248, 1, 9], [178, 300, -1, 9]],
        // Step 8: the upstairs window.
        someone: { need: 8, lights: [[554, 172, 4.5], [400, 262, 4]] },
        tall: { from: [1075, 212], to: [1062, 296], size: [60, 180] },
      },
      signature: {
        type: 'glowPulse',
        label: 'a window dims, then remembers itself',
        points: [[250, 238], [400, 232], [545, 228]],
        color: [255, 196, 110], radius: 34
      }
    },

    room_02: {
      name: 'The Lantern Tree',
      mood: 'A tree full of small lit windows. Somebody is home.',
      preset: 'ember', fog: 0.00, cloud: 0.00,
      pathLight: [745, 470],
      flyZones: [[60, 210, 420, 200], [900, 190, 600, 210]],
      flyPalette: ['blue', 'teal', 'amber'],
      events: { moth: 3, butterfly: 2, critter: 2, crow: 1.5, observer: 1.5 },
      steps: {
        ground: [130, 0.7],
        lights: [
          { x: 1056, y: 203, r: 40, near: 190, dark: 0.95, color: [255, 205, 110], flutter: 60 },
          { x: 1186, y: 218, r: 40, near: 190, dark: 0.95, color: [255, 205, 110], flutter: 60 },
          { x: 1120, y: 266, r: 40, near: 190, dark: 0.95, color: [255, 205, 110], flutter: 60 },
          { x: 1022, y: 240, r: 40, near: 190, dark: 0.95, color: [255, 205, 110], flutter: 60 },
          { x: 1178, y: 292, r: 40, near: 190, dark: 0.95, color: [255, 205, 110], flutter: 60 },
          { x: 1060, y: 310, r: 40, near: 190, dark: 0.95, color: [255, 205, 110], flutter: 60 },
          { x: 1133, y: 322, r: 40, near: 190, dark: 0.95, color: [255, 205, 110], flutter: 60 },
          { x: 994, y: 293, r: 40, near: 190, dark: 0.95, color: [255, 205, 110], flutter: 60 },
          { x: 1218, y: 262, r: 40, near: 190, dark: 0.95, color: [255, 205, 110], flutter: 60 }],
        watchers: [[375, 262, -1, 3], [165, 318, -1, 6], [1395, 318, 1, 6], [540, 240, -1, 6],
          [275, 258, 1, 9], [660, 240, 1, 9], [1490, 345, -1, 9]],
        // Step 8: somebody inside, leaning into the big window.
        someone: { need: 8, people: [[1127, 356, 100, [1110, 254, 20, 24]], [1180, 312, 105, [1178, 207, 16, 23]], [1064, 294, 98, [1048, 193, 18, 20]]] },
        tall: { from: [745, 192], to: [742, 288], size: [60, 180] },
      },
      signature: {
        type: 'glowPulse',
        label: 'a dark window lights — someone came home',
        points: [[1075, 205], [1155, 265], [1195, 300]],
        color: [255, 206, 124], radius: 30
      }
    },

    room_03: {
      name: 'The Forked Path',
      mood: 'Two ways, one light at the end. The room that asks you to choose.',
      preset: 'ember', fog: 0.50, cloud: 0.35,
      pathLight: [768, 220],
      flyZones: [[30, 270, 320, 280], [1180, 240, 330, 320]],
      flyPalette: ['teal', 'amber'],
      events: { moth: 2, butterfly: 2, critter: 2, crow: 2, observer: 3, hush: 2.5 },
      steps: {
        ground: [130, 0.7],
        lights: [
          { x: 278, y: 418, r: 70, near: 240, dark: 0.95, color: [255, 180, 90] },
          { x: 285, y: 297, r: 62, near: 230, dark: 0.95, color: [130, 235, 225] },
          { x: 1266, y: 485, r: 70, near: 240, dark: 0.95, color: [255, 180, 90] }],
        watchers: [[678, 284, -1, 3], [1108, 296, -1, 6], [425, 312, -1, 6], [878, 248, 1, 6],
          [320, 305, 1, 9], [998, 285, 1, 9], [1270, 300, 1, 9]],
        // Step 8: someone standing in the only light, not moving.
        someone: { need: 8, x: 785, feet: 268, h: 100 },
        tall: { from: [480, 215], to: [462, 300], size: [60, 180] },
      },
      signature: {
        type: 'wisp',
        label: 'a wisp drifts down the left fork and is gone',
        from: [660, 430], to: [180, 600],
        color: [190, 230, 225]
      }
    },

    room_04: {
      name: 'The Pumpkin Patch',
      mood: 'Harvest left out in the dark. Round, patient, faintly comic.',
      preset: 'autumn', fog: 0.25, cloud: 0.55,
      pathLight: [768, 470],
      flyZones: [[40, 250, 260, 200], [900, 200, 600, 240]],
      flyPalette: ['amber', 'teal'],
      events: { critter: 4, moth: 2, crow: 2, observer: 1.5, hush: 1.5 },
      steps: {
        ground: [130, 0.7],
        lights: [
          { x: 291, y: 245, r: 80, near: 240, dark: 0.95, color: [255, 180, 90] },
          { x: 202, y: 316, r: 60, near: 220, dark: 0.95, color: [130, 235, 225] },
          { x: 862, y: 262, r: 50, near: 220, dark: 0.95, color: [130, 235, 225] }],
        watchers: [[885, 292, 1, 3], [375, 262, -1, 6], [985, 258, -1, 6], [205, 330, -1, 6],
          [745, 245, 1, 9], [310, 252, 1, 9], [1455, 330, -1, 9]],
        // Step 8: the pumpkins are looking at you.
        someone: { need: 8, lights: [[1181, 354, 11], [1158, 244, 8], [1239, 254, 8], [1117, 282, 8], [1204, 283, 8], [1066, 299, 8], [1110, 366, 9]] },
        tall: { from: [545, 188], to: [562, 280], size: [60, 180] },
      },
      signature: {
        type: 'darkShape',
        label: 'something small vanishes into the pumpkins',
        from: [960, 430], to: [1180, 330], size: 11
      }
    },

    room_05: {
      name: 'The Lit House',
      mood: 'Warm windows, a white fence. The one place that looks safe.',
      preset: 'dust', fog: 0.00, cloud: 0.25,
      pathLight: [768, 530],
      flyZones: [[20, 280, 240, 180], [900, 240, 600, 220]],
      flyPalette: ['teal', 'amber'],
      events: { moth: 4, butterfly: 2, critter: 2, crow: 1, observer: 1 },
      steps: {
        ground: [130, 0.7],
        lights: [
          { x: 1037, y: 203, r: 56, near: 240, dark: 0.95, color: [255, 180, 90] },
          { x: 1150, y: 203, r: 56, near: 240, dark: 0.95, color: [255, 180, 90] },
          { x: 973, y: 223, r: 74, ry: 52, near: 240, dark: 0.93 },
          { x: 1244, y: 223, r: 74, ry: 52, near: 240, dark: 0.93 }],
        watchers: [[735, 292, 1, 3], [612, 262, 1, 6], [150, 320, -1, 6], [1482, 332, -1, 6],
          [320, 250, -1, 9], [690, 262, -1, 9], [838, 288, -1, 9]],
        // Step 8: somebody is home, at the window.
        someone: { need: 8, people: [[1264, 316, 112, [1201, 197, 86, 50]], [958, 316, 112, [934, 197, 80, 50]]] },
        tall: { from: [430, 196], to: [442, 288], size: [60, 180] },
      },
      signature: {
        type: 'orbit',
        label: 'a moth circles the porch lantern, then leaves',
        at: [1053, 205], r: 26, color: [236, 224, 190]
      }
    },

    room_06: {
      name: 'The Watchers',
      mood: 'Three figures that do not move. The wind moves them instead.',
      preset: 'sparse', fog: 0.85, cloud: 0.00,
      pathLight: [768, 430],
      flyZones: [[20, 300, 180, 180], [1200, 240, 320, 240]],
      flyPalette: ['teal'],
      events: { crow: 3, observer: 4, hush: 4, critter: 1.5, moth: 1 },
      steps: {
        ground: [110, 0.68],
        // the pool of light on the three figures
        lights: [{ x: 440, y: 290, r: 330, ry: 210, near: 300, dark: 0.8, flutter: 150 }],
        watchers: [[1290, 300, 1, 3], [800, 250, -1, 6], [1185, 245, 1, 6], [1440, 352, -1, 6], [62, 372, 1, 6],
          [690, 243, 1, 9], [872, 236, -1, 9], [1262, 250, -1, 9], [1508, 330, -1, 9]],
        someone: { need: 8, lights: [[442, 215, 5], [290, 218, 5], [590, 216, 5]] },   // the middle one first
        tall: { from: [1090, 182], to: [1068, 280], size: [66, 175] },
      },
      signature: {
        type: 'sway',
        label: 'their straw arms stir, though nothing else does',
        at: [300, 270], spread: 210
      }
    },

    room_07: {
      name: 'The Candy Bloom',
      mood: 'Something sugary growing where it has no business growing.',
      preset: 'candy', fog: 0.15, cloud: 0.20,
      pathLight: [768, 380],
      flyZones: [[20, 260, 220, 220], [900, 190, 600, 250]],
      flyPalette: ['pink', 'amber', 'teal'],
      events: { butterfly: 5, moth: 3, critter: 2, observer: 1, crow: 1 },
      steps: {
        ground: [130, 0.7],
        lights: [
          { x: 243, y: 298, r: 80, near: 240, dark: 0.95, color: [255, 180, 90] },
          { x: 289, y: 230, r: 55, near: 220, dark: 0.95, color: [130, 235, 225] },
          { x: 1395, y: 352, r: 66, near: 230, dark: 0.95, color: [130, 235, 225] }],
        watchers: [[885, 282, 1, 3], [222, 322, -1, 6], [720, 254, 1, 6], [372, 252, -1, 6],
          [822, 250, -1, 9], [1368, 322, -1, 9], [100, 325, 1, 9]],
        // Step 8: small ones, low down in the flowers.
        someone: { need: 8, lights: [[1062, 328, 6], [1150, 304, 6], [1212, 322, 5], [1108, 292, 5]] },
        tall: { from: [560, 186], to: [566, 282], size: [60, 180] },
      },
      signature: {
        type: 'sparkle',
        label: 'a petal comes loose and dissolves into sugar',
        at: [1130, 245], color: [255, 180, 205]
      }
    },

    room_08: {
      name: 'The Tunnel Mouth',
      mood: 'A brick arch going under. Two lanterns, and dark that does not end.',
      preset: 'dust', fog: 1.00, cloud: 0.00,
      pathLight: [880, 420],
      flyZones: [[20, 290, 200, 200], [950, 190, 560, 260]],
      flyPalette: ['teal', 'amber'],
      events: { observer: 4, crow: 2, hush: 3, critter: 2, moth: 1.5 },
      steps: {
        ground: [130, 0.7],
        lights: [{ x: 257, y: 278, r: 105, near: 285, dark: 0.97, color: [255, 170, 70] },
          { x: 480, y: 250, r: 105, near: 285, dark: 0.97, color: [255, 170, 70] }],
        watchers: [[590, 254, -1, 3], [1158, 236, 1, 6], [1346, 292, 1, 6], [724, 242, -1, 6], [118, 372, 1, 6], [1462, 338, -1, 6],
          [520, 244, 1, 9], [1214, 238, -1, 9], [1262, 248, 1, 9], [48, 345, 1, 9], [1512, 318, -1, 9]],
        someone: { need: 8, x: 350, feet: 388, h: 128 },   // in the tunnel
        tall: { from: [992, 172], to: [972, 262], size: [64, 185] },
      },
      signature: {
        type: 'darkShape',
        label: 'something crosses the opening, inside',
        from: [300, 290], to: [440, 290], size: 26
      }
    },

    room_09: {
      name: 'The Revel',
      mood: 'Four skeletons caught mid-dance. Nobody told them the music stopped.',
      preset: 'sparse', fog: 0.45, cloud: 0.00,
      pathLight: [860, 330],
      flyZones: [[20, 230, 240, 260], [1300, 300, 220, 200]],
      flyPalette: ['teal', 'amber'],
      events: { critter: 4, crow: 2, moth: 2, hush: 2, observer: 2 },
      steps: {
        ground: [130, 0.7],
        lights: [
          { x: 209, y: 326, r: 82, near: 240, dark: 0.95, color: [255, 180, 90] },
          { x: 312, y: 227, r: 66, near: 230, dark: 0.95, color: [255, 180, 90] },
          { x: 76, y: 396, r: 96, near: 250, dark: 0.95, color: [130, 235, 225] }],
        watchers: [[655, 288, 1, 3], [175, 300, -1, 6], [1192, 300, -1, 6], [258, 262, 1, 6],
          [570, 248, 1, 9], [1465, 302, 1, 9], [380, 250, -1, 9]],
        // Step 8: one skeleton opens its eyes.
        someone: { need: 8, lights: [[911.5, 216, 4], [1019.5, 217.5, 5], [1123.5, 261, 3.6]] },
        tall: { from: [452, 190], to: [464, 288], size: [60, 180] },
      },
      signature: {
        type: 'glowPulse',
        label: 'the light on them pulses, like a beat',
        points: [[960, 400]],
        color: [236, 214, 150], radius: 70
      }
    },

    room_10: {
      name: 'The Festival Tree',
      mood: 'Hung with lights someone tied there. A celebration nobody attended.',
      preset: 'petal', fog: 0.20, cloud: 0.20,
      pathLight: [768, 560],
      flyZones: [[20, 200, 600, 240], [1280, 220, 240, 220]],
      flyPalette: ['blue', 'pink', 'amber'],
      events: { butterfly: 4, moth: 3, critter: 2, observer: 1.5, crow: 1 },
      steps: {
        ground: [130, 0.7],
        lights: [
          { x: 450, y: 152, r: 48, near: 200, dark: 0.95, color: [150, 200, 255], flutter: 60 },
          { x: 173, y: 213, r: 48, near: 200, dark: 0.95, color: [150, 200, 255], flutter: 60 },
          { x: 229, y: 268, r: 48, near: 200, dark: 0.95, color: [150, 200, 255], flutter: 60 },
          { x: 371, y: 260, r: 48, near: 200, dark: 0.95, color: [150, 200, 255], flutter: 60 },
          { x: 535, y: 270, r: 48, near: 200, dark: 0.95, color: [150, 200, 255], flutter: 60 },
          { x: 577, y: 220, r: 48, near: 200, dark: 0.95, color: [150, 200, 255], flutter: 60 },
          { x: 624, y: 237, r: 48, near: 200, dark: 0.95, color: [150, 200, 255], flutter: 60 },
          { x: 677, y: 290, r: 48, near: 200, dark: 0.95, color: [150, 200, 255], flutter: 60 },
          { x: 730, y: 207, r: 48, near: 200, dark: 0.95, color: [150, 200, 255], flutter: 60 }],
        watchers: [[1186, 276, 1, 3], [1390, 324, 1, 6], [1482, 340, -1, 6], [1050, 252, -1, 6],
          [960, 250, 1, 9], [1276, 278, -1, 9], [900, 262, 1, 9]],
        // Step 8: the tree itself.
        someone: { need: 8, lights: [[418, 222, 11], [1436, 210, 8]] },
        tall: { from: [850, 200], to: [848, 304], size: [60, 180] },
      },
      signature: {
        type: 'sway',
        label: 'every hanging light sways at once',
        at: [220, 240], spread: 360
      }
    },

    room_11: {
      name: 'The Ember Heart',
      mood: 'A tree burning from the inside and never burning down.',
      preset: 'spark', fog: 0.00, cloud: 0.00,
      pathLight: [768, 530],
      flyZones: [[20, 250, 220, 220], [880, 190, 620, 250]],
      flyPalette: ['amber'],
      events: { crow: 2.5, observer: 3, critter: 2, moth: 1.5, hush: 2 },
      steps: {
        ground: [130, 0.7],
        lights: [
          { x: 343, y: 188, r: 40, near: 210, dark: 0.95, color: [255, 130, 60], flutter: 60 },
          { x: 358, y: 240, r: 40, near: 210, dark: 0.95, color: [255, 130, 60], flutter: 60 },
          { x: 219, y: 237, r: 40, near: 210, dark: 0.95, color: [255, 130, 60], flutter: 60 },
          { x: 403, y: 166, r: 40, near: 210, dark: 0.95, color: [255, 130, 60], flutter: 60 },
          { x: 540, y: 187, r: 40, near: 210, dark: 0.95, color: [255, 130, 60], flutter: 60 },
          { x: 573, y: 166, r: 40, near: 210, dark: 0.95, color: [255, 130, 60], flutter: 60 },
          { x: 537, y: 304, r: 40, near: 210, dark: 0.95, color: [255, 130, 60], flutter: 60 },
          { x: 460, y: 200, r: 40, near: 210, dark: 0.95, color: [255, 130, 60], flutter: 60 }],
        watchers: [[1186, 280, 1, 3], [1480, 336, -1, 6], [1030, 252, -1, 6], [1382, 322, 1, 6],
          [900, 250, 1, 9], [1264, 274, -1, 9], [148, 330, -1, 9]],
        // Step 8: someone standing against the fire.
        someone: { need: 8, x: 436, feet: 392, h: 172 },
        tall: { from: [800, 205], to: [798, 304], size: [60, 180] },
      },
      signature: {
        type: 'emberRise',
        label: 'an ember works loose and climbs',
        at: [420, 300], color: [255, 132, 54]
      }
    },

    room_12: {
      name: 'The Bloom Tree',
      mood: 'Colour spilling out of a hollow trunk. Generous, and slightly too much.',
      preset: 'colormote', fog: 0.15, cloud: 0.15,
      pathLight: [768, 470],
      flyZones: [[20, 220, 440, 260], [830, 190, 700, 280]],
      flyPalette: ['blue', 'pink', 'amber', 'teal'],
      events: { butterfly: 4, moth: 3, critter: 2, observer: 1.5, crow: 1 },
      steps: {
        ground: [130, 0.7],
        lights: [
          { x: 900, y: 255, r: 52, near: 200, dark: 0.93, color: [255, 215, 90], flutter: 60 },
          { x: 1276, y: 240, r: 52, near: 200, dark: 0.93, color: [255, 215, 90], flutter: 60 },
          { x: 961, y: 248, r: 42, near: 200, dark: 0.93, color: [110, 200, 255], flutter: 60 },
          { x: 881, y: 305, r: 44, near: 200, dark: 0.93, color: [110, 200, 255], flutter: 60 },
          { x: 1272, y: 393, r: 58, near: 200, dark: 0.93, color: [255, 110, 100], flutter: 60 },
          { x: 1240, y: 432, r: 46, near: 200, dark: 0.93, color: [110, 220, 255], flutter: 60 },
          { x: 1346, y: 268, r: 44, near: 200, dark: 0.93, color: [110, 200, 255], flutter: 60 }],
        watchers: [[362, 268, -1, 3], [165, 334, -1, 6], [272, 262, 1, 6], [522, 246, -1, 6],
          [655, 246, 1, 9], [1412, 332, 1, 9], [450, 240, 1, 9]],
        // Step 8: something in the hollow under the roots.
        someone: { need: 8, lights: [[1146, 374, 6], [1172, 388, 4]] },
        tall: { from: [750, 200], to: [746, 302], size: [60, 180] },
      },
      signature: {
        type: 'glowPulse',
        label: 'a hollow lights — something inside woke up',
        points: [[990, 353], [1160, 374]],
        color: [150, 210, 255], radius: 36
      }
    },

    room_13: {
      name: 'The Hearth Hollow',
      mood: 'A warm mouth in a cold trunk. It is an invitation. Probably.',
      preset: 'ember', fog: 0.40, cloud: 0.00,
      pathLight: [660, 460],
      flyZones: [[20, 220, 240, 240], [950, 190, 560, 240]],
      flyPalette: ['teal', 'amber'],
      events: { moth: 4, crow: 2, observer: 2.5, critter: 2, hush: 2 },
      steps: {
        ground: [130, 0.7],
        lights: [
          { x: 1118, y: 316, r: 104, near: 230, dark: 0.96, color: [255, 200, 70] },
          { x: 286, y: 237, r: 60, near: 230, dark: 0.95, color: [255, 180, 90] },
          { x: 63, y: 336, r: 74, near: 230, dark: 0.95, color: [130, 235, 225] }],
        watchers: [[705, 272, 1, 3], [222, 312, -1, 6], [362, 254, -1, 6], [860, 262, 1, 6],
          [1345, 314, 1, 6], [600, 250, 1, 9], [932, 272, -1, 9], [120, 322, 1, 9], [1432, 302, -1, 9]],
        // Step 8: someone waiting beside the lantern.
        someone: { need: 8, x: 1062, feet: 372, h: 160 },
        tall: { from: [470, 182], to: [496, 280], size: [60, 180] },
      },
      signature: {
        type: 'orbit',
        label: 'a moth finds the hollow and goes in',
        at: [1130, 305], r: 30, color: [240, 222, 186]
      }
    },

    room_14: {
      name: 'The Spirit Tree',
      mood: 'Blue light in the roots. Cold, sacred, and not interested in you.',
      preset: 'bluespore', fog: 0.70, cloud: 0.00,
      pathLight: [768, 430],
      flyZones: [[20, 210, 620, 260], [1260, 190, 260, 240]],
      flyPalette: ['blue'],
      events: { observer: 4, hush: 3, crow: 2, moth: 2, critter: 1.5 },
      steps: {
        ground: [105, 0.68],
        // the tree itself
        lights: [{ x: 450, y: 215, r: 270, ry: 230, near: 300, dark: 0.72, flutter: 130 }],
        watchers: [[1372, 330, 1, 3], [150, 335, -1, 6], [1160, 236, 1, 6], [1256, 240, -1, 6], [1502, 332, -1, 6],
          [28, 342, 1, 9], [992, 226, 1, 9], [1086, 230, -1, 9], [668, 250, -1, 9]],
        someone: { need: 8, x: 498, feet: 386, h: 128 },   // on the steps, against the glow
        tall: { from: [884, 200], to: [872, 292], size: [66, 175] },
      },
      signature: {
        type: 'wisp',
        label: 'a wisp lets go of the tree and rises',
        from: [420, 270], to: [660, 180],
        color: [120, 190, 255]
      }
    },

    room_15: {
      name: 'The Shrine Gate',
      mood: 'A torii, three stone lanterns, and the manners to be quiet here.',
      preset: 'sparse', fog: 0.55, cloud: 0.00,
      pathLight: [790, 470],
      flyZones: [[20, 280, 240, 240], [950, 220, 560, 260]],
      flyPalette: ['teal', 'amber'],
      events: { hush: 4, observer: 3, crow: 2.5, moth: 2, critter: 1.5 },
      steps: {
        ground: [130, 0.7],
        lights: [
          { x: 262, y: 197, r: 66, near: 240, dark: 0.96, color: [255, 200, 110] },
          { x: 308, y: 258, r: 72, near: 240, dark: 0.96, color: [255, 200, 110] },
          { x: 485, y: 217, r: 72, near: 240, dark: 0.96, color: [255, 200, 110] }],
        watchers: [[1140, 284, 1, 3], [674, 292, -1, 6], [566, 294, 1, 6], [1242, 284, -1, 6],
          [850, 250, 1, 9], [1386, 342, 1, 9], [90, 322, 1, 9], [1492, 346, -1, 9]],
        // Step 8: someone waiting by the last stone lantern.
        someone: { need: 8, x: 530, feet: 338, h: 142 },
        tall: { from: [1000, 190], to: [986, 288], size: [60, 180] },
      },
      signature: {
        type: 'glowPulse',
        label: 'the lantern flames gutter together, then steady',
        points: [[265, 190], [318, 253], [490, 213]],
        color: [255, 206, 130], radius: 26
      }
    }

  }
};
