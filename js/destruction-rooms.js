/* Booha Destruction: five rooms of six levels, and what each level hands out.

   tower   which tower (its id in destruction_levels_1.js)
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
    // Night Forest: Yellow, Heavy, then Rock
    { tower: 1,  boohas: { booha: 2, heavy: 3 }, gold: 5 },
    { tower: 3,  boohas: { booha: 3, heavy: 2 }, gold: 2 },
    { tower: 8,  boohas: { booha: 2, heavy: 2, rock: 1 }, gold: 0 },
    { tower: 2,  boohas: { booha: 1, heavy: 2, rock: 2 }, gold: 14 },
    { tower: 6,  boohas: { booha: 1, heavy: 2, rock: 1 }, gold: 0 },
    { tower: 10, boohas: { booha: 1, heavy: 1, rock: 2 }, gold: 0 },
    // Pantry: Ice, then Fire
    { tower: 13, boohas: { heavy: 1, rock: 1, ice: 3 }, gold: 6 },
    { tower: 14, boohas: { rock: 2, ice: 3 }, gold: 4 },
    { tower: 15, boohas: { booha: 1, ice: 1, fire: 3 }, gold: 6 },
    { tower: 16, boohas: { booha: 1, heavy: 1, rock: 1, ice: 1, fire: 1 }, gold: 15 },
    { tower: 19, boohas: { booha: 1, heavy: 2, ice: 2 }, gold: 2 },
    { tower: 20, boohas: { heavy: 1, rock: 1, ice: 1, fire: 1 }, gold: 17 },
    // Greenhouse: Princess, then Rainbow
    { tower: 23, boohas: { booha: 2, heavy: 1, ice: 1, princess: 1 }, gold: 16 },
    { tower: 22, boohas: { heavy: 2, fire: 1, princess: 2 }, gold: 18 },
    { tower: 21, boohas: { booha: 1, heavy: 2, fire: 1, rainbow: 1 }, gold: 4 },
    { tower: 24, boohas: { booha: 1, ice: 1, princess: 1, rainbow: 2 }, gold: 15 },
    { tower: 27, boohas: { booha: 1, heavy: 1, ice: 1, princess: 1, rainbow: 1 }, gold: 15 },
    { tower: 30, boohas: { booha: 1, rock: 2, princess: 1, rainbow: 1 }, gold: 11 },
    // Clock Tower: Nightmare, then Monster
    { tower: 38, boohas: { booha: 1, heavy: 1, ice: 2, nightmare: 1 }, gold: 0 },
    { tower: 34, boohas: { fire: 1, rainbow: 2, nightmare: 1 }, gold: 7 },
    { tower: 33, boohas: { booha: 1, heavy: 1, rock: 1, fire: 1, monster: 1 }, gold: 0 },
    { tower: 31, boohas: { booha: 1, heavy: 1, ice: 1, princess: 1, nightmare: 1 }, gold: 16 },
    { tower: 37, boohas: { rock: 1, ice: 1, rainbow: 3 }, gold: 0 },
    { tower: 40, boohas: { heavy: 1, ice: 1, princess: 1, rainbow: 1, monster: 1 }, gold: 4 },
    // Midnight Feast: Ultimate
    { tower: 41, boohas: { ice: 1, nightmare: 1, monster: 1, ultimate: 1 }, gold: 22 },
    { tower: 42, boohas: { rock: 1, princess: 1, rainbow: 1, nightmare: 1, monster: 1 }, gold: 2 },
    { tower: 46, boohas: { nightmare: 1, monster: 1, ultimate: 2 }, gold: 17 },
    { tower: 44, boohas: { ice: 1, fire: 2, ultimate: 1 }, gold: 2 },
    { tower: 48, boohas: { rock: 1, princess: 1, monster: 2, ultimate: 1 }, gold: 5 },
    { tower: 50, boohas: { ice: 1, fire: 1, rainbow: 1, nightmare: 1, ultimate: 1 }, gold: 4 }
  ];

  window.DESTRUCTION_ROOMS = ROOMS;
  window.DESTRUCTION_LEVELS = PLAN.map((plan, i) => {
    const tower = window.DESTRUCTION_TOWERS.find(t => t.id === plan.tower);
    return { id: i + 1, room: Math.floor(i / 6), boss: i % 6 === 5, boohas: plan.boohas, gold: plan.gold, blocks: tower.blocks };
  });
})();
