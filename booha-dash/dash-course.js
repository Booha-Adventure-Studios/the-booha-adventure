/* Booha Dash: the course (no drawing, no sound).
   Everything is measured in BEATS of the music, never in pixels or seconds,
   so an obstacle always lands on the beat however fast the song gets.

   The week number seeds the course: everybody gets the same one all week.
   Talks to: dash-engine.js, which asks for section(0), section(1), ... */
(function (root) {
  'use strict';

  const DOORS = ['flip', 'giant', 'float', 'five', 'shadow'];
  const TITLES = {
    run: '', flip: 'UPSIDE DOWN!', giant: 'GIANT BOOHA!', float: 'FLOAT!',
    five: 'FIVE GHOSTS!', shadow: 'BEHIND YOU!'
  };
  const FIRST_BPM = 112;
  const BPM_STEP = 5;
  const TOP_BPM = 168;

  // hw = half width, h = height, bottom = how far off the floor (world units).
  const KINDS = {
    teeth:    { type: 'low',  hw: 22, h: 52 },
    root:     { type: 'low',  hw: 24, h: 44 },
    grave:    { type: 'low',  hw: 20, h: 60 },
    clock:    { type: 'tall', hw: 18, h: 172 },
    cases:    { type: 'tall', hw: 20, h: 165 },
    umbrella: { type: 'fly',  hw: 24, h: 60, bottom: 120 },
    teapot:   { type: 'fly',  hw: 24, h: 50, bottom: 120 },
    gate:     { type: 'gate', hw: 22, gap: 205 },
    candle:   { type: 'candle',  hw: 26, h: 44 },
    lantern:  { type: 'lantern', hw: 28, h: 50 },
    wisp:     { type: 'wisp',    hw: 16, h: 24 }
  };

  /* Phrases: 8 beats, written as 16 half-beat steps. The letter sits where the
     student TAPS; the obstacle itself is half a beat later.
       j  jump          J  jump, but not twice (something flies above)
       d  double jump   f  do not jump          .  nothing            */
  const PHRASES = [
    [ // 0: hello
      '....j.......j...', '....j...j.......', '........j...j...'
    ],
    [ // 1
      '..j...j...j...j.', 'j...j...f...j...', 'j...d.....j...j.',
      '..j...f...j.....', 'j...j...j.j.....', '....d.......j...'
    ],
    [ // 2
      'j.j...j.j...j...', 'j...d.....J...j.', 'J...J...j.j...j.',
      'j.j.f...j.j.....', 'd.....j...d.....', 'j...f...J...j...'
    ],
    [ // 3
      'j.j.j...j.j.j...', 'j..j..j...j..j..', 'd.....d.....j...',
      'j.j...d.....J.j.', 'J..J..J...j.j...', 'j.j.j.j...d.....'
    ]
  ];

  function rng(seed) {
    let a = (seed ^ 0x9e3779b9) >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Weeks run Sunday to Saturday, by the device's own date.
  function weekSeed(date) {
    const d = date || new Date();
    const days = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    return Math.floor((days + 4) / 7);
  }

  function make(kind, b, extra) {
    return Object.assign({ kind, b, y: KINDS[kind].bottom || 0, done: false, hit: false }, KINDS[kind], extra || {});
  }

  // opts.only: test one doorway, over and over.
  function createCourse(seed, opts) {
    const only = opts && opts.only;
    const random = rng(seed);
    const pick = list => list[Math.floor(random() * list.length)];
    const sections = [];
    let bag = [];

    function nextDoor() {
      if (only) return only;
      if (!bag.length) {
        bag = DOORS.slice();
        for (let i = bag.length - 1; i > 0; i--) {
          const j = Math.floor(random() * (i + 1));
          [bag[i], bag[j]] = [bag[j], bag[i]];
        }
      }
      return bag.pop();
    }

    // Little lights along the path of a good jump: they show when to tap.
    function lights(objs, tap, tall) {
      if (!tall) {
        [0.22, 0.5, 0.78].forEach(p => objs.push(make('wisp', tap + p, { y: 600 * p * (1 - p) + 10 })));
      } else {
        [0.25, 0.5].forEach(p => objs.push(make('wisp', tap + p, { y: 600 * p * (1 - p) + 10 })));
        [0.3, 0.55].forEach(p => objs.push(make('wisp', tap + 0.5 + p, { y: 150 + 720 * p - 1200 * p * p + 10 })));
      }
    }

    function addPhrase(objs, start, phrase, quietSteps) {
      [...phrase].forEach((c, i) => {
        if (c === '.' || i < quietSteps) return;
        const tap = start + i / 2;
        if (c === 'j' || c === 'J') {
          objs.push(make(pick(['teeth', 'root', 'grave']), tap + 0.5, { tap }));
          if (c === 'J') objs.push(make(pick(['umbrella', 'teapot']), tap + 0.5, { y: 235, over: true }));
          lights(objs, tap, false);
        } else if (c === 'd') {
          objs.push(make(pick(['clock', 'cases']), tap + 0.8, { tap, tap2: tap + 0.5 }));
          lights(objs, tap, true);
        } else if (c === 'f') {
          objs.push(make(pick(['umbrella', 'teapot']), tap + 0.5));
        }
      });
    }

    // A candle or lantern takes the top light of one jump, so a good jump earns it.
    function treat(objs, kind) {
      const jumps = objs.filter(o => o.type === 'low' && !objs.some(p => p.over && p.b === o.b));
      if (!jumps.length) return;
      const at = pick(jumps).b;
      const i = objs.findIndex(o => o.type === 'wisp' && o.b === at);
      if (i >= 0) objs.splice(i, 1, make(kind, at, { y: 142 }));
    }

    function build(i) {
      const before = sections[i - 1];
      const start = before ? before.start + before.beats : 0;
      const mode = i % 2 ? nextDoor() : 'run';
      const beats = mode === 'giant' ? 16 : 32;
      const night = Math.floor(i / 10) + 1;
      const tier = i < 1 ? 0 : i < 3 ? 1 : i < 7 ? 2 : 3;
      const objs = [];

      if (mode === 'giant') {
        for (let b = 2; b < beats - 1; b += 0.5) {
          if (random() < 0.8) objs.push(make(pick(['teeth', 'root', 'grave', 'clock', 'cases', 'teapot']), start + b));
        }
      } else if (mode === 'float') {
        const reach = tier > 2 ? 130 : 95;
        let c = 200;
        for (let b = 4; b <= beats - 2; b += 2) {
          c = Math.max(125, Math.min(315, c + (random() * 2 - 1) * reach));
          objs.push(make('gate', start + b, { c }));
          if (b < beats - 2) objs.push(make('wisp', start + b, { y: c - 12 }));
        }
      } else {
        const level = Math.min(3, mode === 'shadow' ? tier + 1 : mode === 'flip' ? Math.max(1, tier - 1) : tier);
        for (let p = 0; p < 4; p++) {
          const pool = p === 0 && level > 0 ? PHRASES[level - 1] : PHRASES[level];
          addPhrase(objs, start + p * 8, pick(pool), p === 0 && i > 0 ? 4 : 0);
        }
        if (mode === 'run' && i > 0 && (night === 1 || i % 4 === 0)) treat(objs, 'candle');
        if (i % 4 === 2) treat(objs, 'lantern');
      }
      objs.sort((a, b) => a.b - b.b);
      return { i, start, beats, mode, night, bpm: Math.min(TOP_BPM, FIRST_BPM + i * BPM_STEP), title: TITLES[mode], objs };
    }

    return {
      seed,
      section(i) {
        while (sections.length <= i) sections.push(build(sections.length));
        return sections[i];
      }
    };
  }

  const api = { DOORS, TITLES, KINDS, PHRASES, createCourse, weekSeed, rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BoohaDashCourse = api;
})(typeof window !== 'undefined' ? window : null);
