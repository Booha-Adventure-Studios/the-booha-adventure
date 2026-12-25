/* Feed Booha: the rooms, and the rebuilt levels.

   A rebuilt level has two layouts: `wide` (1200×800) for landscape and `tall`
   (540×960) for portrait. In each: where the candy starts, the ropes ([x, y] of
   the hook), where Booha waits, and three lights. A light is a star, so a catch is 0 to 3 stars.
   tests/feed-pass3.test.cjs plays every layout and checks it can be won with
   all three lights, with time to react.

   So far only the Forest is rebuilt. The other rooms still play the old
   portrait levels 11 to 50 from feed_booha_levels_1.js (one layout, no lights). */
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
  // Hanging still or let go at rest, the candy swings by itself and never tires.
  const layout = (candy, ropes, booha, lights) => ({
    swing: true, launchVx: 0, booha, objects: [],
    candy: { x: candy[0], y: candy[1] },
    ropes: ropes.map((r, i) => ({ id: `r${i + 1}`, anchor: { x: r[0], y: r[1] }, type: 'normal' })),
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
  ].map((level, i) => Object.assign({ id: `forest-${i + 1}`, room: 'forest', parCuts: level.wide.ropes.length }, level));

  const old = (window.FEED_BOOHA_LEVELS || []).slice(10)
    .map((level, i) => Object.assign({ room: window.FEED_ROOMS[1 + Math.floor(i / 10)].id }, level));
  window.FEED_BOOHA_LEVELS = forest.concat(old);

  // Where a save from before the rooms (50 levels) picks up again.
  window.FEED_FROM_OLD_LEVEL = index => (index < 10 ? Math.floor(index * 0.6) : index - 4);
})();
