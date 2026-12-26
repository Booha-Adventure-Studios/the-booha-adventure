/* Booha Destruction: the towers, built from the six kinds of block
   (destruction-blocks.js). Which level uses which tower, its ghosts and its gold
   block are in destruction-rooms.js.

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

  window.DESTRUCTION_TOWERS = [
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
    ]),
    // ── Greenhouse ──
    build(113, 'Flower pots', [
      ['cracker', 700, 60, 60], ['jelly', 700, 80, 40], ['bubble', 700, 56, 56],
      ['bell', 850, 44, 110], ['bell', 1010, 44, 110], ['jelly', 930, 90, 60], ['bubble', 930, 60, 50], ['cracker', 930, 230, 28],
      ['cracker', 860, 50, 60], ['bubble', 930, 64, 60], ['cracker', 1000, 50, 60], ['jelly', 930, 210, 32],
      ['cracker', 890, 50, 50], ['cracker', 970, 50, 50], ['bell', 930, 150, 28],
      ['cracker', 1150, 60, 60], ['jelly', 1150, 80, 40], ['bubble', 1150, 56, 56]
    ]),
    build(114, 'Glass house', [
      ['bell', 770, 40, 120], ['bell', 1090, 40, 120], ['bubble', 850, 60, 60], ['bubble', 930, 60, 60], ['bubble', 1010, 60, 60], ['jelly', 930, 230, 34], ['cracker', 930, 370, 28],
      ['cracker', 800, 44, 80], ['cracker', 1060, 44, 80], ['bubble', 865, 60, 60], ['hiccup', 940, 70, 54], ['bubble', 1005, 54, 60], ['cracker', 930, 310, 28],
      ['bubble', 860, 56, 56], ['bell', 930, 50, 50], ['bubble', 1000, 56, 56], ['jelly', 930, 190, 30]
    ]),
    build(115, 'Vine bridge', [
      ['cracker', 760, 50, 90], ['cracker', 880, 50, 90], ['bubble', 820, 50, 50], ['cracker', 820, 180, 26], ['whoopee', 790, 84, 42], ['jelly', 865, 50, 42], ['cracker', 830, 150, 26],
      ['bell', 980, 44, 130], ['bell', 1100, 44, 130], ['hiccup', 1040, 60, 54], ['cracker', 1040, 170, 26], ['bubble', 1000, 56, 56], ['cracker', 1070, 50, 56], ['cracker', 1040, 150, 26],
      ['cracker', 935, 200, 26], ['jelly', 935, 70, 46], ['bubble', 935, 50, 50],
      ['jelly', 670, 60, 50], ['bubble', 670, 50, 50], ['cracker', 1200, 50, 80], ['whoopee', 1200, 80, 40]
    ]),
    build(116, 'Bell jars', [
      ['bubble', 740, 60, 80], ['bell', 740, 84, 30], ['bubble', 740, 50, 50],
      ['bubble', 880, 60, 80], ['bubble', 980, 60, 80], ['bell', 930, 200, 30], ['hiccup', 865, 70, 56], ['jelly', 932, 50, 56], ['cracker', 995, 50, 56], ['cracker', 930, 220, 28],
      ['bubble', 870, 60, 60], ['bubble', 990, 60, 60], ['bell', 930, 200, 30], ['cracker', 890, 50, 46], ['cracker', 970, 50, 46], ['jelly', 930, 140, 30],
      ['bubble', 1120, 60, 80], ['bell', 1120, 84, 30], ['bubble', 1120, 50, 50]
    ]),
    build(117, 'Compost corner', [
      ['cracker', 750, 50, 100], ['whoopee', 840, 90, 46], ['cracker', 930, 50, 100], ['whoopee', 1020, 90, 46], ['cracker', 1110, 50, 100],
      ['cracker', 830, 210, 28], ['cracker', 1045, 190, 28], ['bell', 770, 50, 60], ['jelly', 850, 60, 60], ['cracker', 1000, 50, 60], ['bubble', 1080, 60, 60], ['cracker', 930, 350, 28],
      ['whoopee', 840, 84, 42], ['bell', 930, 56, 50], ['whoopee', 1020, 84, 42], ['cracker', 930, 220, 26], ['bubble', 880, 50, 50], ['jelly', 960, 60, 44]
    ]),
    build(118, 'The great tree', [
      ['bell', 930, 70, 120], ['cracker', 830, 50, 70], ['cracker', 1030, 50, 70], ['jelly', 830, 70, 50], ['jelly', 1030, 70, 50], ['cracker', 930, 300, 28],
      ['bell', 930, 60, 70], ['hiccup', 830, 76, 56], ['whoopee', 1030, 84, 46], ['jelly', 930, 330, 34],
      ['bubble', 805, 60, 60], ['bubble', 870, 60, 60], ['bell', 930, 46, 60], ['bubble', 990, 60, 60], ['bubble', 1055, 60, 60], ['cracker', 930, 290, 28],
      ['cracker', 850, 50, 46], ['whoopee', 930, 80, 42], ['cracker', 1010, 50, 46],
      ['bell', 700, 44, 130], ['bubble', 700, 54, 54], ['bell', 1170, 44, 130], ['bubble', 1170, 54, 54]
    ]),
    // ── Clock Tower ──
    build(119, 'Pendulum', [
      ['bell', 720, 50, 150], ['bubble', 720, 56, 56],
      ['cracker', 850, 50, 80], ['bubble', 930, 64, 80], ['cracker', 1010, 50, 80], ['cracker', 930, 230, 28], ['jelly', 865, 60, 54], ['hiccup', 935, 66, 54], ['jelly', 1005, 56, 54], ['cracker', 930, 210, 28],
      ['cracker', 880, 44, 80], ['bubble', 930, 48, 50], ['cracker', 980, 44, 80], ['bell', 930, 150, 30], ['cracker', 930, 60, 46], ['bubble', 930, 50, 50],
      ['cracker', 1140, 60, 50], ['whoopee', 1140, 84, 42]
    ]),
    build(120, 'Two towers', [
      ['cracker', 770, 44, 80], ['cracker', 850, 44, 80], ['bell', 810, 130, 28], ['jelly', 778, 50, 60], ['bubble', 840, 54, 60], ['cracker', 810, 130, 26], ['cracker', 775, 40, 70], ['cracker', 845, 40, 70],
      ['cracker', 1010, 44, 80], ['cracker', 1090, 44, 80], ['bell', 1050, 130, 28], ['bubble', 1020, 54, 60], ['jelly', 1082, 50, 60], ['cracker', 1050, 130, 26], ['cracker', 1015, 40, 70], ['cracker', 1085, 40, 70],
      ['bell', 930, 60, 110], ['cracker', 930, 370, 28], ['whoopee', 840, 84, 42], ['hiccup', 930, 70, 54], ['whoopee', 1020, 84, 42]
    ]),
    build(121, 'Cogs', [
      ['hiccup', 800, 80, 56], ['bell', 890, 50, 100], ['hiccup', 980, 80, 56], ['jelly', 800, 70, 44], ['jelly', 980, 70, 44], ['cracker', 890, 290, 28],
      ['cracker', 790, 50, 60], ['whoopee', 880, 84, 44], ['cracker', 980, 50, 60], ['cracker', 885, 270, 28], ['hiccup', 820, 76, 54], ['bubble', 890, 54, 56], ['hiccup', 960, 76, 54], ['bell', 890, 210, 28],
      ['bubble', 850, 56, 56], ['bubble', 930, 56, 56], ['cracker', 890, 150, 26],
      ['bell', 1120, 44, 140], ['cracker', 1120, 80, 28], ['jelly', 1120, 56, 44], ['cracker', 680, 50, 60], ['bubble', 680, 50, 50]
    ]),
    build(122, 'Wall of bells', [
      ['bell', 710, 44, 110], ['bell', 710, 44, 110], ['bubble', 710, 50, 50],
      ['cracker', 840, 50, 60], ['bubble', 910, 60, 60], ['cracker', 980, 50, 60], ['cracker', 910, 220, 26], ['jelly', 850, 60, 50], ['cracker', 910, 44, 50], ['jelly', 970, 60, 50], ['cracker', 910, 200, 26],
      ['whoopee', 870, 80, 42], ['bubble', 950, 56, 42], ['cracker', 910, 160, 26], ['cracker', 910, 60, 50],
      ['cracker', 1120, 110, 50], ['bubble', 1090, 44, 50], ['bubble', 1150, 44, 50], ['cracker', 1120, 120, 26], ['hiccup', 1120, 76, 54]
    ]),
    build(123, 'Midnight strikes', [
      ['bell', 800, 50, 120], ['bell', 1020, 50, 120], ['whoopee', 910, 90, 46], ['jelly', 910, 80, 44], ['cracker', 910, 300, 28],
      ['cracker', 800, 44, 90], ['cracker', 1020, 44, 90], ['bubble', 865, 54, 54], ['bubble', 955, 54, 54], ['cracker', 910, 150, 26], ['cracker', 910, 290, 28],
      ['bell', 910, 100, 90], ['bubble', 830, 50, 50], ['bubble', 990, 50, 50], ['jelly', 910, 60, 40],
      ['hiccup', 1150, 76, 54], ['bell', 1150, 60, 44], ['cracker', 680, 50, 80], ['bubble', 680, 50, 50]
    ]),
    build(124, 'The clock tower', [
      ['bell', 850, 50, 90], ['bell', 1010, 50, 90], ['whoopee', 930, 90, 46], ['cracker', 930, 240, 28], ['cracker', 850, 46, 80], ['cracker', 1010, 46, 80], ['hiccup', 930, 76, 56], ['bell', 930, 220, 28],
      ['cracker', 860, 44, 70], ['cracker', 1000, 44, 70], ['bubble', 930, 70, 70], ['cracker', 930, 200, 26], ['jelly', 880, 60, 46], ['jelly', 980, 60, 46], ['cracker', 930, 150, 26], ['bubble', 930, 46, 40],
      ['bell', 730, 44, 160], ['whoopee', 730, 80, 42], ['bell', 1130, 44, 160], ['whoopee', 1130, 80, 42]
    ]),
    // ── Midnight Feast ──
    build(125, 'Set the table', [
      ['bell', 740, 44, 100], ['bubble', 850, 60, 100], ['bell', 950, 50, 100], ['bubble', 1050, 60, 100], ['bell', 1160, 44, 100], ['cracker', 845, 250, 28], ['cracker', 1077, 210, 28],
      ['jelly', 760, 70, 44], ['cracker', 840, 50, 50], ['hiccup', 920, 70, 54], ['bubble', 1010, 56, 56], ['whoopee', 1090, 84, 42], ['jelly', 1160, 44, 44],
      ['cracker', 840, 90, 26], ['jelly', 840, 60, 40], ['cracker', 1010, 80, 26], ['bubble', 1010, 50, 50]
    ]),
    build(126, 'Wedding cake', [
      ['cracker', 790, 60, 60], ['jelly', 870, 90, 60], ['whoopee', 960, 84, 46], ['jelly', 1045, 80, 60], ['cracker', 1120, 60, 60], ['cracker', 955, 390, 28],
      ['bubble', 840, 60, 60], ['jelly', 910, 70, 60], ['hiccup', 985, 70, 56], ['bubble', 1060, 60, 60], ['cracker', 950, 290, 28],
      ['cracker', 880, 50, 54], ['bubble', 950, 60, 54], ['cracker', 1020, 50, 54], ['bell', 950, 200, 28],
      ['jelly', 915, 60, 50], ['jelly', 985, 60, 50], ['cracker', 950, 130, 24], ['bubble', 950, 50, 40]
    ]),
    build(127, 'Cushion fight', [
      ['whoopee', 720, 84, 44], ['whoopee', 720, 84, 44], ['cracker', 720, 60, 40],
      ['bell', 860, 50, 88], ['whoopee', 945, 84, 44], ['whoopee', 945, 84, 44], ['bell', 1030, 50, 88], ['cracker', 945, 240, 28],
      ['jelly', 870, 60, 56], ['whoopee', 950, 84, 44], ['cracker', 1025, 40, 56], ['cracker', 945, 220, 28], ['bell', 900, 60, 60], ['bubble', 985, 64, 60], ['cracker', 940, 170, 26], ['whoopee', 940, 84, 42],
      ['whoopee', 1160, 84, 44], ['bell', 1160, 60, 50], ['whoopee', 1160, 84, 44]
    ]),
    build(128, 'Fizzy pyramid', [
      ['bubble', 790, 60, 70], ['bubble', 870, 60, 70], ['bell', 950, 50, 70], ['bubble', 1030, 60, 70], ['bubble', 1110, 60, 70], ['cracker', 950, 400, 26],
      ['bubble', 830, 60, 70], ['bell', 910, 46, 70], ['bell', 990, 46, 70], ['bubble', 1070, 60, 70], ['cracker', 950, 310, 26],
      ['bubble', 870, 60, 70], ['jelly', 950, 60, 70], ['bubble', 1030, 60, 70], ['cracker', 950, 230, 26],
      ['hiccup', 910, 68, 54], ['bubble', 990, 60, 54], ['cracker', 950, 150, 26], ['jelly', 950, 60, 40]
    ]),
    build(129, 'The kitchen', [
      ['bell', 710, 50, 140], ['cracker', 710, 84, 26], ['hiccup', 710, 70, 54],
      ['cracker', 840, 50, 90], ['jelly', 910, 64, 90], ['cracker', 980, 50, 90], ['bell', 910, 220, 30], ['whoopee', 845, 84, 44], ['bell', 925, 46, 60], ['bubble', 990, 60, 60], ['cracker', 915, 230, 28],
      ['cracker', 840, 44, 70], ['hiccup', 915, 76, 56], ['cracker', 990, 44, 70], ['jelly', 915, 200, 32], ['bubble', 870, 56, 56], ['bubble', 960, 56, 56],
      ['bell', 1120, 50, 140], ['cracker', 1120, 84, 26], ['whoopee', 1120, 84, 44], ['cracker', 1220, 44, 60]
    ]),
    build(130, 'The last tower standing', [
      ['bell', 820, 54, 110], ['bell', 1060, 54, 110], ['whoopee', 900, 84, 46], ['hiccup', 985, 76, 56], ['jelly', 900, 70, 50], ['cracker', 985, 70, 40], ['bell', 940, 310, 30],
      ['cracker', 830, 46, 80], ['cracker', 1050, 46, 80], ['jelly', 900, 60, 60], ['bell', 970, 50, 80], ['cracker', 940, 290, 28],
      ['bubble', 845, 60, 60], ['whoopee', 930, 84, 46], ['bubble', 1010, 60, 60], ['cracker', 930, 240, 26], ['jelly', 865, 56, 46], ['hiccup', 935, 70, 46], ['jelly', 1000, 56, 46], ['cracker', 935, 180, 24],
      ['bell', 690, 50, 170], ['bubble', 690, 56, 56], ['bell', 1190, 50, 170], ['bubble', 1190, 56, 56]
    ])
  ];
})();
