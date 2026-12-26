/* Booha Destruction: five rooms of six levels, and what each level hands out.

   tower   which tower (its id in destruction-towers.js)
   boohas  the ghosts for this level. Few on purpose: the last star needs a plan.
   gold    the gold block (its place in the tower's list, counted from 0)
   The sixth level of a room is its boss tower.

   Every line was checked by playing it thousands of times in code: random shots
   should almost never win, careful ones should. After changing one, run
   tests/destruction-pass3.test.cjs. A level keeps its number for good, because
   students' stars are saved under it. */
(function () {
  'use strict';

  const FEED = './assets/feed/rooms/';
  const ROOMS = [
    { id: 'forest',     en: 'NIGHT FOREST',  jp: 'よるの もり',       art: './booha-dash/art/far-scene.webp', thumb: './booha-dash/art/far-scene.webp' },
    { id: 'pantry',     en: 'PANTRY',        jp: 'おかしの へや',     art: FEED + 'pantry-wide.webp',      thumb: FEED + 'pantry-thumb.webp' },
    { id: 'greenhouse', en: 'GREENHOUSE',    jp: 'おんしつ',          art: FEED + 'greenhouse-wide.webp',  thumb: FEED + 'greenhouse-thumb.webp' },
    { id: 'clock',      en: 'CLOCK TOWER',   jp: 'とけいとう',        art: FEED + 'clock-tower-wide.webp', thumb: FEED + 'clock-tower-thumb.webp' },
    { id: 'banquet',    en: 'MIDNIGHT FEAST', jp: 'まよなかの ごちそう', art: FEED + 'banquet-wide.webp',  thumb: FEED + 'banquet-thumb.webp' }
  ];

  const PLAN = [
    // Night Forest: Yellow, Heavy, then Rock. Cracker, Bubble, Jelly, Bell
    { tower: 101, boohas: { booha: 2, heavy: 3 }, gold: 0 },
    { tower: 102, boohas: { booha: 3, heavy: 2 }, gold: 2 },
    { tower: 103, boohas: { booha: 2, heavy: 2, rock: 1 }, gold: 9 },
    { tower: 104, boohas: { booha: 1, heavy: 2, rock: 2 }, gold: 14 },
    { tower: 105, boohas: { heavy: 2, rock: 3 }, gold: 10 },
    { tower: 106, boohas: { booha: 1, heavy: 3, rock: 1 }, gold: 0 },
    // Pantry: Ice, then Fire. Whoopee, Hiccup
    { tower: 107, boohas: { heavy: 1, rock: 1, ice: 1 }, gold: 2 },
    { tower: 108, boohas: { heavy: 2, ice: 2 }, gold: 11 },
    { tower: 109, boohas: { booha: 1, ice: 1, fire: 1 }, gold: 12 },
    { tower: 110, boohas: { booha: 1, rock: 2 }, gold: 15 },
    { tower: 111, boohas: { heavy: 2, rock: 1, ice: 1 }, gold: 2 },
    { tower: 112, boohas: { heavy: 1, ice: 1, fire: 1 }, gold: 17 },
    // Greenhouse: Princess, then Rainbow
    { tower: 113, boohas: { booha: 2, heavy: 1, ice: 1, princess: 1 }, gold: 12 },
    { tower: 114, boohas: { booha: 1, ice: 1, princess: 1 }, gold: 10 },
    { tower: 115, boohas: { booha: 1, heavy: 2, fire: 1, rainbow: 1 }, gold: 5 },
    { tower: 116, boohas: { rock: 1, princess: 1, rainbow: 1 }, gold: 5 },
    { tower: 117, boohas: { booha: 1, heavy: 1, rainbow: 1 }, gold: 15 },
    { tower: 118, boohas: { heavy: 1, ice: 1, princess: 1, rainbow: 1 }, gold: 1 },
    // Clock Tower: Nightmare, then Monster
    { tower: 119, boohas: { booha: 1, heavy: 1, ice: 1, nightmare: 1 }, gold: 5 },
    { tower: 120, boohas: { fire: 1, rainbow: 2, nightmare: 1 }, gold: 19 },
    { tower: 121, boohas: { booha: 1, heavy: 1, rock: 1, fire: 1, monster: 1 }, gold: 0 },
    { tower: 122, boohas: { heavy: 1, ice: 1, princess: 1, nightmare: 1 }, gold: 1 },
    { tower: 123, boohas: { rock: 1, ice: 1, rainbow: 1, monster: 1 }, gold: 0 },
    { tower: 124, boohas: { heavy: 1, rock: 1, ice: 1, nightmare: 1, monster: 1 }, gold: 7 },
    // Midnight Feast: Ultimate
    { tower: 125, boohas: { ice: 1, nightmare: 1, monster: 1, ultimate: 1 }, gold: 14 },
    { tower: 126, boohas: { ice: 1, princess: 1, ultimate: 1 }, gold: 2 },
    { tower: 127, boohas: { heavy: 1, nightmare: 2 }, gold: 17 },
    { tower: 128, boohas: { rock: 1, nightmare: 1, monster: 1 }, gold: 2 },
    { tower: 129, boohas: { rock: 2, monster: 1, ultimate: 1 }, gold: 0 },
    { tower: 130, boohas: { ice: 1, fire: 1, rainbow: 1, nightmare: 1, ultimate: 1 }, gold: 13 }
  ];

  window.DESTRUCTION_ROOMS = ROOMS;
  window.DESTRUCTION_LEVELS = PLAN.map((plan, i) => {
    const tower = window.DESTRUCTION_TOWERS.find(t => t.id === plan.tower);
    return { id: i + 1, room: Math.floor(i / 6), boss: i % 6 === 5, boohas: plan.boohas, gold: plan.gold, blocks: tower.blocks };
  });
})();
