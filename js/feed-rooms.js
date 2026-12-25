/* Feed Booha: the rooms, and the rebuilt levels.

   A rebuilt level has two layouts: `wide` (1200×800) for landscape and `tall`
   (540×960) for portrait. In each: where the candy starts, the ropes ([x, y] of
   the hook), where Booha waits, three lights, and the things in the room. A light is a star, so a catch is 0 to 3 stars.
   tests/feed-pass3.test.cjs plays every layout and checks it can be won with
   all three lights, with time to react.

   The Clock Tower and the Banquet still play the old portrait levels 31 to 50
   from feed_booha_levels_1.js (one layout, no lights). */
(function () {
  'use strict';

  const art = (name, ext) => ({ thumb: `./assets/feed/rooms/${name}-thumb.webp`, wide: `./assets/feed/rooms/${name}-wide.webp`, tall: ext || `./assets/feed/rooms/${name}-tall.webp` });
  window.FEED_ROOMS = [
    { id: 'forest',     en: 'FOREST PATH',      jp: 'もりのみち',         color: 'mint',   art: art('forest', './assets/feed/feed_booha-1.webp') },
    { id: 'pantry',     en: 'THE PANTRY',       jp: 'おかしのへや',       color: 'orange', art: art('pantry') },
    { id: 'greenhouse', en: 'THE GREENHOUSE',   jp: 'ガラスのおんしつ',   color: 'blue',   art: art('greenhouse') },
    { id: 'clock',      en: 'THE CLOCK TOWER',  jp: 'とけいのとう',       color: 'gold',   art: art('clock-tower') },
    { id: 'banquet',    en: 'MIDNIGHT BANQUET', jp: 'まよなかのパーティー', color: 'pink', art: art('banquet') }
  ];

  const still = (x, y) => ({ x, y, behavior: 'idle' });
  const walks = (x, y, min, max, speed) => ({ x, y, behavior: 'horizontal', range: { min, max }, speed });
  // What the things in a room do: js/feed-props.js.
  const jelly = (x, y, width) => ({ type: 'bounce', x, y, width, height: 50, bounces: 3 });
  const fan = (x, y, direction) => ({ type: 'fan', x, y, direction, reach: true });
  const moth = (x, y, wide, high, time) => [x, y, { wide, high, time }];   // time: steps for one loop
  // Hanging still or let go at rest, the candy swings by itself and never tires.
  const layout = (candy, ropes, booha, lights, objects = []) => ({
    swing: true, launchVx: 0, booha, objects,
    candy: { x: candy[0], y: candy[1] },
    ropes: ropes.map((r, i) => ({ id: `r${i + 1}`, anchor: { x: r[0], y: r[1] }, type: 'normal', moth: r[2] })),
    lights: lights.map(l => ({ x: l[0], y: l[1] }))
  });

  const forest = [
    { // 1. One short rope over Booha: let go near the end of a swing. The lights are on the right.
      wide: layout([555, 305], [[600, 115]], still(600, 650), [[638, 320], [655, 415], [656, 514]]),
      tall: layout([235, 275], [[270, 115]], still(270, 800), [[305, 314], [321, 414], [320, 577]])
    },
    { // 2. A long swing: let go on the way to Booha.
      wide: layout([265, 270], [[480, 115]], still(880, 650), [[443, 380], [762, 347], [806, 498]]),
      tall: layout([65, 215], [[225, 125]], still(395, 800), [[140, 280], [486, 452], [478, 592]])
    },
    { // 3. Two ropes: the first cut starts the swing, the second throws.
      wide: layout([450, 310], [[405, 125], [625, 120]], still(940, 650), [[526, 359], [721, 397], [828, 498]]),
      tall: layout([170, 340], [[125, 120], [340, 110]], still(380, 800), [[257, 384], [458, 455], [480, 613]])
    },
    { // 4. Booha goes for a walk.
      wide: layout([510, 270], [[600, 105]], walks(405, 650, 350, 870, 2.25), [[682, 272], [581, 392], [547, 491]]),
      tall: layout([190, 265], [[270, 120]], walks(150, 800, 130, 410, 2.2), [[340, 261], [196, 414], [149, 574]])
    },
    { // 5. The high throw: cut while the candy is still rising.
      wide: layout([175, 150], [[415, 110]], still(1045, 650), [[676, 283], [793, 299], [972, 443]]),
      tall: layout([90, 145], [[195, 135]], still(420, 800), [[320, 242], [423, 320], [454, 561]])
    },
    { // 6. The trapeze: the third rope catches the candy in mid-air.
      wide: layout([300, 290], [[110, 105], [395, 115], [690, 105]], still(1015, 650), [[496, 479], [867, 499], [1088, 403]]),
      tall: layout([150, 270], [[85, 120], [215, 125], [385, 125]], still(440, 800), [[263, 322], [380, 401], [459, 540]])
    }
  ];

  const pantry = [
    { // 1. One jelly: the candy bounces up to Booha.
      wide: layout([355, 325], [[490, 100]], still(990, 650), [[566, 428], [690, 430], [801, 398]],
        [jelly(625, 580, 190)]),
      tall: layout([110, 260], [[155, 140]], still(430, 800), [[276, 372], [355, 567], [363, 418]],
        [jelly(265, 700, 150)])
    },
    { // 2. Two jellies, one after the other.
      wide: layout([325, 290], [[415, 100]], still(1015, 650), [[595, 383], [692, 416], [904, 426]],
        [jelly(480, 625, 170), jelly(760, 600, 170)]),
      tall: layout([135, 230], [[155, 130]], still(430, 800), [[201, 443], [316, 324], [437, 350]],
        [jelly(195, 700, 130), jelly(330, 495, 130)])
    },
    { // 3. Two ropes: the second one throws the candy at the jelly.
      wide: layout([555, 280], [[395, 120], [635, 115]], still(1020, 650), [[655, 358], [796, 380], [898, 379]],
        [jelly(715, 625, 180)]),
      tall: layout([290, 320], [[135, 110], [350, 120]], still(130, 800), [[316, 454], [213, 577], [174, 431]],
        [jelly(295, 700, 140)])
    },
    { // 4. Booha goes for a walk while you aim at the jelly.
      wide: layout([440, 320], [[550, 110]], walks(740, 650, 620, 1000, 1.3), [[621, 383], [740, 409], [846, 395]],
        [jelly(610, 545, 180)]),
      tall: layout([100, 320], [[160, 125]], walks(140, 800, 140, 380, 1.1), [[243, 618], [259, 519], [279, 374]],
        [jelly(210, 710, 145)])
    },
    { // 5. Two bounces, with the lights high up.
      wide: layout([255, 265], [[345, 105]], still(1030, 650), [[411, 430], [600, 331], [888, 392]],
        [jelly(565, 615, 160), jelly(805, 650, 160)]),
      tall: layout([325, 285], [[305, 120]], still(130, 800), [[221, 463], [206, 560], [104, 463]],
        [jelly(365, 775, 130), jelly(180, 615, 105)])
    },
    { // 6. Two ropes and more than one jelly.
      wide: layout([355, 315], [[240, 105], [450, 105]], still(1050, 650), [[512, 468], [749, 440], [956, 427]],
        [jelly(605, 620, 160), jelly(860, 630, 160), jelly(415, 630, 150)]),
      tall: layout([350, 240], [[80, 130], [365, 135]], still(160, 800), [[273, 443], [225, 526], [151, 394]],
        [jelly(225, 620, 130), jelly(415, 500, 115)])
    }
  ];

  const greenhouse = [
    { // 1. The fan: tap it, then cut. It blows for three seconds.
      wide: layout([355, 305], [[515, 110]], still(915, 650), [[578, 386], [684, 456], [765, 520]],
        [fan(210, 440, 'right')]),
      tall: layout([145, 285], [[210, 115]], still(420, 800), [[273, 355], [270, 471], [329, 628]],
        [fan(70, 485, 'right')])
    },
    { // 2. The moth: the hook itself flies. No fan here.
      wide: layout([600, 335], [moth(600, 165, 210, 45, 280)], still(950, 650), [[727, 391], [797, 463], [862, 549]]),
      tall: layout([265, 340], [moth(270, 165, 150, 20, 295)], still(395, 800), [[334, 387], [381, 512], [423, 653]])
    },
    { // 3. A fan from the right: the wind brings the candy back.
      wide: layout([595, 305], [[720, 95]], still(375, 650), [[736, 365], [658, 421], [524, 535]],
        [fan(1000, 415, 'left')]),
      tall: layout([345, 245], [[310, 110]], still(155, 800), [[260, 312], [244, 455], [182, 549]],
        [fan(460, 445, 'left')])
    },
    { // 4. The moth, and Booha goes for a walk: one way for each loop of the moth.
      wide: layout([610, 355], [moth(605, 155, 255, 40, 295)], walks(980, 650, 390, 980, 2), [[825, 297], [763, 374], [709, 468]]),
      tall: layout([295, 345], [moth(270, 155, 145, 40, 265)], walks(410, 800, 145, 410, 1), [[388, 331], [353, 427], [314, 586]])
    },
    { // 5. Two fans: tap both, then cut.
      wide: layout([430, 205], [[510, 115]], still(865, 650), [[527, 277], [602, 350], [737, 502]],
        [fan(210, 340, 'right'), fan(1025, 580, 'left')]),
      tall: layout([165, 225], [[320, 120]], still(235, 800), [[297, 354], [288, 500], [291, 602]],
        [fan(65, 390, 'right'), fan(475, 620, 'left')])
    },
    { // 6. The moth and the fan together.
      wide: layout([400, 325], [moth(455, 170, 210, 25, 290)], still(905, 650), [[556, 373], [674, 451], [747, 539]],
        [fan(270, 455, 'right')]),
      tall: layout([275, 390], [moth(205, 160, 85, 35, 295)], still(435, 800), [[180, 401], [277, 495], [345, 597]],
        [fan(70, 475, 'right')])
    }
  ];

  const rebuilt = (room, levels) => levels.map((level, i) => Object.assign({ id: `${room}-${i + 1}`, room, parCuts: level.wide.ropes.length }, level));
  // The last two rooms still have their old levels (31 to 50).
  const old = (window.FEED_BOOHA_LEVELS || []).slice(30)
    .map((level, i) => Object.assign({ room: window.FEED_ROOMS[3 + Math.floor(i / 10)].id }, level));
  window.FEED_BOOHA_LEVELS = rebuilt('forest', forest).concat(rebuilt('pantry', pantry), rebuilt('greenhouse', greenhouse), old);

  // Where a level from an older save is now. Version 1: 50 levels, ten a room.
  // Version 2: six in the Forest, then ten a room. Version 3: this list.
  window.FEED_LEVEL_NOW = (index, version) => {
    let at = Math.max(0, Number(index) || 0);
    const from = Number(version) || 1, six = (start, to) => to + Math.floor((at - start) * 0.6);
    if (from < 2) at = at < 10 ? six(0, 0) : at - 4;
    if (from < 3) at = at < 6 ? at : at < 16 ? six(6, 6) : at < 26 ? six(16, 12) : at - 8;
    return at;
  };
})();
