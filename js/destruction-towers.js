/* Booha Destruction: the towers, built from the six kinds of block
   (destruction-blocks.js). Rooms 1 and 2 are here; the other rooms still use
   destruction_levels_1.js.

   A tower is a list of blocks dropped one after another: [kind, x, width, height].
   Each lands on the highest thing under it, so nothing can hang in the air. x is
   the block's middle. The floor is at 640; the sling is at x 190, so leave
   everything left of about 600 free. A fifth value names special ghosts that
   can't hurt the block, such as 'rockproof'. */
(function () {
  'use strict';

  const FLOOR = 640, HITS = window.DestructionBlocks.HITS;

  function build(id, name, drops) {
    const blocks = [];
    drops.forEach(([kind, x, w, h, ...traits]) => {
      let ground = FLOOR;
      blocks.forEach(b => { if (Math.min(b.x + b.w / 2, x + w / 2) - Math.max(b.x - b.w / 2, x - w / 2) > 1) ground = Math.min(ground, b.y - b.h / 2); });
      blocks.push(Object.assign({ x, y: ground - h / 2, w, h, material: kind, hp: HITS[kind] }, traits.length ? { traits } : {}));
    });
    return { id, name, blocks };
  }

  const NEW = [
    // ── Night Forest ──
    build(101, 'Cracker barrel', [
      ['cracker', 800, 50, 70], ['cracker', 1000, 50, 70], ['bubble', 900, 70, 70], ['cracker', 900, 270, 28],
      ['cracker', 820, 50, 60], ['cracker', 980, 50, 60], ['bubble', 900, 60, 60], ['cracker', 900, 220, 28],
      ['cracker', 860, 56, 48], ['cracker', 940, 56, 48], ['bubble', 900, 90, 56],
      ['cracker', 680, 60, 46], ['bubble', 680, 54, 54], ['cracker', 1130, 60, 46], ['bubble', 1130, 54, 54]
    ]),
    build(102, 'Bouncy castle', [
      ['jelly', 690, 80, 56], ['jelly', 690, 56, 48], ['cracker', 850, 60, 60], ['cracker', 1010, 60, 60], ['bubble', 930, 72, 60],
      ['jelly', 930, 240, 34], ['cracker', 860, 50, 74], ['cracker', 1000, 50, 74], ['bubble', 930, 60, 60],
      ['cracker', 930, 210, 28], ['jelly', 930, 80, 50], ['cracker', 930, 60, 40],
      ['bubble', 1150, 60, 60], ['cracker', 1150, 80, 28], ['jelly', 1150, 50, 44]
    ]),
    build(103, 'First bells', [
      ['bell', 780, 46, 130], ['cracker', 860, 60, 50], ['bubble', 950, 60, 50], ['cracker', 1040, 60, 50], ['cracker', 950, 250, 28],
      ['cracker', 870, 54, 60], ['bubble', 950, 60, 60], ['cracker', 1030, 54, 60], ['bell', 950, 220, 30],
      ['cracker', 900, 60, 44], ['cracker', 1000, 60, 44], ['jelly', 950, 110, 40],
      ['jelly', 680, 60, 44], ['cracker', 680, 44, 50], ['bubble', 1170, 60, 60], ['cracker', 1170, 74, 28]
    ]),
    build(104, 'On tiptoe', [
      ['bubble', 850, 40, 96], ['bubble', 930, 40, 96], ['bubble', 1010, 40, 96], ['cracker', 930, 230, 28],
      ['jelly', 860, 60, 50], ['jelly', 1000, 60, 50], ['bell', 930, 56, 50], ['cracker', 930, 230, 28],
      ['cracker', 870, 40, 80], ['cracker', 990, 40, 80], ['bubble', 930, 60, 60], ['cracker', 930, 190, 26], ['bell', 930, 70, 40],
      ['cracker', 700, 40, 90], ['jelly', 700, 74, 36], ['cracker', 1160, 40, 90], ['jelly', 1160, 74, 36]
    ]),
    build(105, 'The long table', [
      ['cracker', 740, 44, 90], ['bell', 840, 50, 90], ['bubble', 940, 60, 90], ['bell', 1040, 50, 90], ['cracker', 1140, 44, 90],
      ['cracker', 790, 170, 28], ['jelly', 940, 110, 28], ['cracker', 1090, 170, 28],
      ['bubble', 770, 50, 50], ['cracker', 840, 50, 50], ['bubble', 940, 70, 70], ['cracker', 1040, 50, 50], ['bubble', 1110, 50, 50],
      ['cracker', 800, 150, 26], ['cracker', 1080, 150, 26], ['jelly', 800, 60, 44], ['jelly', 1080, 60, 44]
    ]),
    build(106, 'Forest castle', [
      ['bell', 740, 56, 120], ['bell', 1120, 56, 120], ['cracker', 740, 76, 28], ['cracker', 1120, 76, 28], ['bubble', 740, 56, 56], ['bubble', 1120, 56, 56],
      ['cracker', 850, 54, 70], ['cracker', 1010, 54, 70], ['jelly', 930, 80, 70], ['cracker', 930, 240, 28],
      ['cracker', 860, 50, 70], ['cracker', 1000, 50, 70], ['bubble', 930, 60, 70], ['bell', 930, 210, 30],
      ['cracker', 880, 50, 60], ['cracker', 980, 50, 60], ['cracker', 930, 160, 26], ['jelly', 930, 66, 46], ['bubble', 930, 50, 50]
    ]),
    // ── Pantry ──
    build(107, 'Mind the cushion', [
      ['cracker', 800, 56, 70], ['whoopee', 890, 90, 46], ['cracker', 980, 56, 70], ['cracker', 890, 240, 28],
      ['bubble', 820, 50, 56], ['cracker', 890, 56, 56], ['bubble', 960, 50, 56], ['jelly', 890, 200, 32],
      ['cracker', 840, 50, 54], ['cracker', 940, 50, 54], ['cracker', 890, 160, 26],
      ['bell', 1090, 50, 110], ['whoopee', 1090, 84, 42], ['cracker', 670, 60, 50], ['bubble', 670, 54, 54]
    ]),
    build(108, 'Jelly shelves', [
      ['bell', 800, 40, 100], ['bell', 1080, 40, 100], ['jelly', 870, 70, 60], ['whoopee', 950, 80, 44], ['jelly', 1020, 60, 60], ['cracker', 940, 320, 28],
      ['cracker', 820, 40, 80], ['cracker', 1060, 40, 80], ['jelly', 900, 70, 50], ['bubble', 980, 60, 60], ['cracker', 940, 290, 28],
      ['jelly', 860, 64, 46], ['cracker', 940, 60, 46], ['jelly', 1020, 64, 46],
      ['bubble', 680, 56, 56], ['cracker', 680, 76, 28], ['bubble', 680, 50, 50]
    ]),
    build(109, 'Kindling', [
      ['cracker', 780, 44, 80], ['cracker', 860, 44, 80], ['whoopee', 940, 84, 44], ['cracker', 1020, 44, 80], ['cracker', 820, 130, 26], ['cracker', 980, 130, 26],
      ['cracker', 800, 44, 70], ['bubble', 860, 50, 56], ['bubble', 940, 50, 56], ['cracker', 1000, 44, 70], ['cracker', 900, 250, 26],
      ['cracker', 850, 44, 60], ['bell', 900, 40, 60], ['cracker', 950, 44, 60], ['cracker', 900, 150, 26], ['jelly', 900, 60, 44],
      ['bell', 1120, 44, 130], ['bubble', 1120, 50, 50], ['cracker', 1200, 44, 60]
    ]),
    build(110, 'Hic!', [
      ['hiccup', 880, 84, 60], ['cracker', 790, 50, 60], ['cracker', 970, 50, 60], ['cracker', 880, 240, 28],
      ['bubble', 810, 56, 56], ['jelly', 880, 60, 56], ['bubble', 950, 56, 56], ['cracker', 880, 210, 28],
      ['cracker', 830, 50, 54], ['hiccup', 930, 76, 54], ['cracker', 880, 170, 26], ['bell', 880, 70, 40],
      ['hiccup', 1110, 76, 54], ['bubble', 1110, 60, 60], ['cracker', 680, 56, 60], ['jelly', 680, 66, 40]
    ]),
    build(111, 'The snack bar', [
      ['bell', 720, 44, 110], ['cracker', 810, 50, 60], ['hiccup', 890, 76, 60], ['whoopee', 980, 84, 46], ['cracker', 1070, 50, 60], ['cracker', 850, 150, 28], ['jelly', 1020, 160, 28],
      ['cracker', 800, 44, 70], ['bubble', 870, 60, 60], ['bubble', 970, 60, 60], ['cracker', 1060, 44, 70], ['cracker', 930, 310, 28],
      ['jelly', 850, 70, 46], ['bell', 930, 60, 46], ['whoopee', 1020, 84, 42], ['cracker', 1170, 50, 80], ['bubble', 1170, 54, 54]
    ]),
    build(112, 'The big pantry', [
      ['bell', 730, 50, 140], ['bell', 1130, 50, 140], ['bubble', 730, 56, 56], ['bubble', 1130, 56, 56],
      ['cracker', 830, 50, 76], ['whoopee', 930, 96, 48], ['cracker', 1030, 50, 76], ['cracker', 930, 270, 28],
      ['hiccup', 850, 74, 56], ['jelly', 930, 60, 56], ['hiccup', 1010, 74, 56], ['bell', 930, 240, 30],
      ['cracker', 860, 46, 64], ['bubble', 930, 60, 60], ['cracker', 1000, 46, 64], ['cracker', 930, 190, 26], ['whoopee', 930, 84, 42], ['cracker', 930, 60, 36]
    ])
  ];

  window.DESTRUCTION_TOWERS = NEW.concat(window.DESTRUCTION_TOWERS || []);
})();
