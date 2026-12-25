/* Feed Booha: the five rooms and their thirty levels.

   A level has two layouts: `wide` (1200×800) for landscape and `tall`
   (540×960) for portrait. In each: where the candy starts, the ropes ([x, y] of
   the hook), where Booha waits, three lights, and the things in the room.
   A light is a star, so a catch is 0 to 3 stars.
   tests/feed-pass3.test.cjs plays every layout and checks it can be won with
   all three lights, with time to react. */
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
  const clasp = (x, y) => [x, y, 'clasp'];
  // angle: how far it swings (radians); time: steps there and back, the same as the candy's
  // swing (or twice it), so the same chance comes round again; start: where in its swing (0 to 1).
  const pendulum = (x, y, length, angle, time, start) => ({ type: 'pendulum', x, y, length, angle, time, start });
  const giant = (radius, level) => Object.assign(level, { giant: radius });
  // Hanging still or let go at rest, the candy swings by itself and never tires.
  const layout = (candy, ropes, booha, lights, objects = []) => ({
    booha, objects,
    candy: { x: candy[0], y: candy[1] },
    ropes: ropes.map((r, i) => ({ id: `r${i + 1}`, anchor: { x: r[0], y: r[1] }, type: r[2] === 'clasp' ? 'clasp' : 'normal', moth: r[2] === 'clasp' ? null : r[2] })),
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

  const clock = [
    { // 1. The clasp: cut its rope and it opens one second later.
      wide: layout([410, 295], [clasp(585, 155)], still(920, 650), [[694, 387], [783, 428], [860, 502]]),
      tall: layout([100, 310], [clasp(180, 180)], still(350, 800), [[256, 334], [276, 476], [288, 605]])
    },
    { // 2. The pendulum knocks the candy to Booha.
      wide: layout([270, 250], [[430, 110]], still(1030, 650), [[602, 310], [744, 410], [872, 482]],
        [pendulum(755, 160, 310, 0.35, 142.878, 0.25)]),
      tall: layout([170, 305], [[225, 175]], still(230, 800), [[225, 373], [206, 466], [210, 546]],
        [pendulum(260, 120, 310, 0.34, 112.213, 0.75)])
    },
    { // 3. A rope and a clasp.
      wide: layout([505, 285], [[375, 115], clasp(660, 180)], still(1020, 650), [[782, 375], [860, 436], [923, 524]]),
      tall: layout([270, 295], [[150, 130], clasp(360, 170)], still(115, 800), [[338, 349], [273, 453], [200, 628]])
    },
    { // 4. The clasp, and Booha goes for a walk in time with the swing.
      wide: layout([450, 270], [clasp(590, 155)], walks(925, 650, 405, 925, 1.571), [[665, 339], [763, 400], [806, 488]]),
      tall: layout([185, 255], [clasp(250, 170)], walks(405, 800, 145, 405, 1.3066), [[327, 288], [317, 391], [325, 597]])
    },
    { // 5. Off the pendulum, then off the jelly.
      wide: layout([400, 265], [[500, 115]], still(980, 650), [[693, 299], [853, 409], [957, 397]],
        [pendulum(665, 145, 285, 0.45, 256.71, 0.25), jelly(705, 610, 170)]),
      tall: layout([330, 285], [[210, 120]], still(410, 800), [[249, 449], [277, 691], [328, 496]],
        [pendulum(250, 110, 300, 0.5, 136.98, 0.25), jelly(265, 770, 135)])
    },
    { // 6. The clasp and the pendulum.
      wide: layout([415, 255], [clasp(555, 175)], still(990, 650), [[723, 278], [784, 356], [854, 450]],
        [pendulum(790, 145, 280, 0.33, 127.545, 0)]),
      tall: layout([150, 320], [clasp(195, 160)], still(405, 800), [[243, 350], [322, 474], [388, 565]],
        [pendulum(305, 130, 335, 0.43, 121.142, 0)])
    }
  ];

  const banquet = [
    { // 1. The fan and the jelly.
      wide: layout([420, 270], [[515, 100]], still(1045, 650), [[636, 483], [760, 354], [942, 466]],
        [fan(175, 385, 'right'), jelly(715, 585, 170)]),
      tall: layout([335, 260], [[385, 130]], still(175, 800), [[293, 420], [196, 367], [116, 430]],
        [fan(70, 620, 'right'), jelly(280, 570, 145)])
    },
    { // 2. The clasp and two jellies.
      wide: layout([340, 310], [clasp(425, 175)], still(1055, 650), [[474, 415], [746, 465], [915, 395]],
        [jelly(545, 585, 170), jelly(790, 630, 160)]),
      tall: layout([345, 305], [clasp(400, 160)], still(125, 800), [[324, 383], [214, 309], [153, 456]],
        [jelly(285, 695, 140), jelly(260, 440, 125)])
    },
    { // 3. The pendulum and the fan.
      wide: layout([345, 280], [[480, 110]], still(825, 650), [[624, 315], [721, 362], [815, 424]],
        [pendulum(695, 165, 305, 0.36, 141.83, 0), fan(1105, 530, 'left')]),
      tall: layout([115, 295], [[170, 120]], still(280, 800), [[202, 334], [321, 410], [358, 631]],
        [pendulum(210, 215, 245, 0.39, 254.825, 0.75), fan(470, 490, 'left')])
    },
    { // 4. The moth and the jelly.
      wide: layout([555, 340], [moth(585, 190, 195, 35, 265)], still(1040, 650), [[708, 492], [820, 369], [929, 485]],
        [jelly(715, 580, 180)]),
      tall: layout([220, 330], [moth(235, 190, 80, 25, 280)], still(200, 800), [[295, 372], [272, 558], [215, 475]],
        [jelly(230, 615, 130)])
    },
    { // 5. A rope, a clasp and a fan (and a jelly where there is room).
      wide: layout([525, 335], [[315, 100], clasp(650, 155)], still(1015, 650), [[567, 460], [710, 440], [881, 428]],
        [fan(165, 460, 'right'), jelly(590, 630, 170)]),
      tall: layout([255, 270], [[120, 120], clasp(355, 180)], still(395, 800), [[366, 335], [375, 449], [397, 577]],
        [fan(70, 355, 'right')])
    },
    { // 6. The giant candy: three ropes, one of them a clasp. Then the ending.
      wide: giant(74, layout([460, 340], [[255, 105], [450, 110], clasp(580, 175)], still(1050, 650), [[665, 542], [762, 397], [863, 425]],
        [jelly(660, 640, 300)])),
      tall: giant(62, layout([285, 330], [[105, 110], [225, 135], clasp(355, 175)], still(130, 800), [[378, 453], [251, 655], [186, 485]],
        [jelly(355, 740, 190)]))
    }
  ];

  const inRoom = (room, levels) => levels.map((level, i) => Object.assign({ id: `${room}-${i + 1}`, room, parCuts: level.wide.ropes.length }, level));
  window.FEED_BOOHA_LEVELS = [].concat(inRoom('forest', forest), inRoom('pantry', pantry), inRoom('greenhouse', greenhouse), inRoom('clock', clock), inRoom('banquet', banquet));

  // Where a level from an older save is now. The rooms had ten levels each and were
  // rebuilt with six: version 1 before that, 2 after the Forest, 3 after the
  // Pantry and the Greenhouse, 4 is this list.
  window.FEED_LEVEL_NOW = (index, version) => {
    const at = Math.max(0, Number(index) || 0), rebuilt = [0, 0, 1, 3][Number(version) || 1];
    if (rebuilt === undefined) return at;
    if (at < rebuilt * 6) return at;
    const old = at - rebuilt * 6, room = Math.min(4, rebuilt + Math.floor(old / 10));
    return room * 6 + Math.min(5, Math.floor((old - (room - rebuilt) * 10) * 0.6));
  };
})();
