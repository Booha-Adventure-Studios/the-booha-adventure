/* ============================================================
   Talk Time House rules
   js/talk-house-rules.js

   The talking task, with no screen code (tests/talk-house-task.test.cjs):
   which news the gramophone plays, which paper slips lie on the floor,
   what counts as right, and which lines can make the news your own.
   Also the two mash rules: the gramophone's rest, and Angry Booha.

   Lines come from content/talk_time/news.json. steps = the groups' lines as
   js/talk-time.js sorts them (main, detail, feeling), so "hide" lists and
   Talk Time's order hold here too.
   ============================================================ */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BoohaTalkHouseRules = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const SLIPS = 6;

  function shuffle(list, rand) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Lines that do not make sense together (news.json "conflicts"), both ways.
  function clashes(data) {
    const map = new Map();
    (data.conflicts || []).forEach(([a, b]) => {
      [[a, b], [b, a]].forEach(([x, y]) => { if (!map.has(x)) map.set(x, new Set()); map.get(x).add(y); });
    });
    return (a, b) => !!(map.get(a) && map.get(a).has(b));
  }

  // Pre-Boo hears two lines, the other classes three.
  const partsFor = curr => (curr === 'pb' ? ['main', 'detail'] : ['main', 'detail', 'feeling']);

  // This week's topic: the room's topics take turns, one a week.
  function topicFor(topics, weekStart, extra) {
    const week = Math.floor(Date.parse(weekStart + 'T00:00:00Z') / 604800000);
    const n = (Number.isFinite(week) ? week : 0) + (extra || 0);
    return topics[((n % topics.length) + topics.length) % topics.length];
  }

  /* One news and its slips. steps: [{ key, options }]. Returns
     { lines: [{ part, item }], slips: [{ part, item, right }] }. */
  function makeStory(data, steps, curr, rand) {
    const clash = clashes(data);
    const by = Object.fromEntries(steps.map(s => [s.key, s.options]));
    const lines = [];
    partsFor(curr).forEach(part => {
      const fits = by[part].filter(o => !lines.some(l => clash(l.item.id, o.id)));
      lines.push({ part, item: fits[Math.floor(rand() * fits.length)] });
    });
    // The others: a fair share of each part, never the same words twice.
    const words = new Set(lines.map(l => l.item.text));
    const spare = lines.map(l => shuffle(by[l.part].filter(o => !words.has(o.text)), rand).map(item => ({ part: l.part, item, right: false })));
    const others = [];
    for (let i = 0; others.length < SLIPS - lines.length && spare.some(s => s.length); i++) {
      const next = spare[i % spare.length].shift();
      if (next && !words.has(next.item.text)) { words.add(next.item.text); others.push(next); }
    }
    return { lines, slips: shuffle(lines.map(l => ({ part: l.part, item: l.item, right: true })).concat(others), rand) };
  }

  // The full places: which slips stay. All right = the news is built.
  function check(slips) {
    const wrong = slips.filter(s => !s.right);
    return { done: wrong.length === 0, wrong };
  }

  // Make it yours: other lines for one place that still make sense with the rest.
  function choicesFor(data, steps, lines, index, rand) {
    const clash = clashes(data);
    const here = lines[index];
    const rest = lines.filter((_, i) => i !== index);
    const step = steps.find(s => s.key === here.part);
    return shuffle(step.options.filter(o => o.id !== here.item.id && o.text !== here.item.text &&
      !rest.some(l => clash(l.item.id, o.id))), rand);
  }

  /* ── The gramophone's rest ──────────────────────────────────────────────
     A record always plays to the end, then rests. Tapping it over and over
     while it plays or rests makes the next rest longer: 1.5, 3, then 6
     seconds. One calm turn (a rest and the play after it) brings it back
     to 1.5. */
  const RESTS = [1500, 3000, 6000];
  const IMPATIENT = 5;       // extra taps in one turn that count as mashing
  function createRest(now) {
    let level = 0, extra = 0, playing = false, until = 0;
    return {
      ready: () => !playing && now() >= until,
      tap() {
        if (!playing && now() >= until) return true;
        extra += 1;
        return false;
      },
      start() { playing = true; },             // taps during the last rest still count
      stop() {
        if (!playing) return 0;
        playing = false;
        level = extra >= IMPATIENT ? Math.min(RESTS.length - 1, level + 1) : 0;
        until = now() + RESTS[level];
        extra = 0;
        return RESTS[level];
      },
    };
  }

  /* ── One record at a time ───────────────────────────────────────────────
     begin() stops any record still on and returns the new one's number;
     end(number) does nothing unless that record is still the one playing, so
     an old record can never tidy up after a newer one. */
  function createTurntable(onStart, onStop) {
    let last = 0, current = 0;
    const end = n => {
      if (!current || n !== current) return false;
      current = 0;
      onStop();
      return true;
    };
    return {
      begin() { end(current); current = ++last; onStart(); return current; },
      end,
      stop: () => end(current),
      owns: n => !!current && n === current,
      playing: () => !!current,
    };
  }

  /* ── Angry Booha ────────────────────────────────────────────────────────
     12 taps anywhere within 3 seconds (the limit in js/game-angry.js). */
  const MASH = { taps: 12, windowMs: 3000 };
  function createMash(now) {
    let taps = [];
    return {
      tap() {
        const t = now();
        taps.push(t);
        taps = taps.filter(x => t - x <= MASH.windowMs);
        if (taps.length < MASH.taps) return false;
        taps = [];
        return true;
      },
    };
  }

  return Object.freeze({ SLIPS, RESTS, IMPATIENT, MASH, clashes, partsFor, topicFor, makeStory, check, choicesFor, createRest, createTurntable, createMash });
});
