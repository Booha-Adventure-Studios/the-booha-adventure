/* ══════════════════════════════════════════════════════════════
   liar-rules.js  —  The Liar Machine: the rules, with no screen code
   (so they can be tested on their own). Used by js/liar-machine.js.

   Smash the Liar Machine: each card is the Machine telling you
   something. Call TRUE or LIAR!.
   - Every right call is a hit. 12 hits wrecks the Machine.
   - Fooled (TRUE on a lie): the Machine repairs one hit and you lose
     a heart. False alarm (LIAR! on a true card): you lose a heart.
   - 3 hearts. Out of hearts = the Machine wins that run.
   - Score = time to wreck it. Both players get the same cards.
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  var HITS_TO_WRECK = 12;
  var HEARTS = 3;
  // Most cards a run can need: 12 hits + 2 repairs + 3 mistakes.
  var DECK_SIZE = 18;

  var CPU_PROFILES = {
    // slow but steady / quick / very quick; all three usually finish
    sleepy: { label: 'SLEEPY', jp: 'ねむい', avgMs: 2900, jitterMs: 800, errorRate: 0.08 },
    alert:  { label: 'ALERT',  jp: 'げんき', avgMs: 2000, jitterMs: 600, errorRate: 0.06 },
    genius: { label: 'GENIUS', jp: '天才',   avgMs: 1400, jitterMs: 400, errorRate: 0.03 },
  };

  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* Every translation a deck knows for an English prompt. A prompt can list
     alternatives ("plan／think"), and the same prompt can appear twice with
     different translations ("bag" = かばん and バッグ), so each part of a
     prompt is its own key. A lie must never use one of these: it would be a
     true card marked as a lie. */
  function promptKeys(en) {
    return String(en || '').toLowerCase().split(/[／/]/).map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
  }
  function knownTranslations(cards) {
    var map = {};
    cards.forEach(function (c) {
      var jp = String(c.jp || '').trim();
      if (!jp) return;
      promptKeys(c.en).forEach(function (k) { (map[k] = map[k] || {})[jp] = true; });
    });
    return map;
  }
  function isValidFor(known, en, jp) {
    var j = String(jp || '').trim();
    return promptKeys(en).some(function (k) { return !!(known[k] && known[k][j]); });
  }

  /* The deck both players share. Roughly half the cards are lies: the
     English stays, the Japanese comes from a different card. Cards are
     reused only if the week has fewer than DECK_SIZE, never twice in a row. */
  function buildDeck(cards, seed) {
    var rng = mulberry32(seed >>> 0);
    var known = knownTranslations(cards);
    var pool = shuffle(cards, rng);
    var deck = [];
    for (var i = 0; deck.length < DECK_SIZE && pool.length; i++) {
      var card = pool[i % pool.length];
      if (deck.length && pool.length > 1 && deck[deck.length - 1]._src === card) { continue; }
      var isLiar = rng() < 0.5;
      var pair = { en: card.en, jp: card.jp, hira: card.hira || '', isLiar: false, _src: card };
      if (isLiar) {
        var others = cards.filter(function (c) { return c !== card && c.jp && c.jp !== card.jp && !isValidFor(known, card.en, c.jp); });
        if (others.length) {
          var fake = others[Math.floor(rng() * others.length)];
          pair.jp = fake.jp; pair.hira = fake.hira || ''; pair.isLiar = true;
        }
      }
      deck.push(pair);
    }
    return deck.map(function (p) { return { en: p.en, jp: p.jp, hira: p.hira, isLiar: p.isLiar }; });
  }

  function newRun(name) {
    return {
      name: name,
      hits: 0, hearts: HEARTS,
      answered: 0, correct: 0, wrong: 0,
      caught: 0, confirmed: 0, fooled: 0, falseAlarms: 0,
      combo: 0, bestCombo: 0,
      events: [{ t: 0, hits: 0 }],   // for the ghost: hits over time
      done: false, wrecked: false, timeMs: 0,
    };
  }

  /* One answer. saidLiar: true if they called LIAR!. atMs: run clock.
     Returns 'caught' | 'confirmed' | 'fooled' | 'falseAlarm'. */
  function applyAnswer(run, pair, saidLiar, atMs) {
    if (run.done) return null;
    run.answered++;
    var outcome;
    if (saidLiar === !!pair.isLiar) {
      outcome = pair.isLiar ? 'caught' : 'confirmed';
      run.correct++;
      if (pair.isLiar) run.caught++; else run.confirmed++;
      run.hits++;
      run.combo++;
      if (run.combo > run.bestCombo) run.bestCombo = run.combo;
    } else {
      outcome = pair.isLiar ? 'fooled' : 'falseAlarm';
      run.wrong++;
      run.hearts--;
      run.combo = 0;
      if (pair.isLiar) { run.fooled++; run.hits = Math.max(0, run.hits - 1); }
      else run.falseAlarms++;
    }
    run.events.push({ t: Math.round(atMs), hits: run.hits });
    if (run.hits >= HITS_TO_WRECK) { run.done = true; run.wrecked = true; run.timeMs = Math.round(atMs); }
    else if (run.hearts <= 0) { run.done = true; run.wrecked = false; run.timeMs = Math.round(atMs); }
    return outcome;
  }

  function accuracy(run) {
    return run.answered ? Math.round(run.correct / run.answered * 100) : 0;
  }

  /* How many hits a recorded run had at time t (for the ghost marker). */
  function hitsAt(events, t) {
    var h = 0;
    for (var i = 0; i < events.length; i++) { if (events[i].t <= t) h = events[i].hits; else break; }
    return h;
  }

  /* The Machine's own run in 1-player mode: a ghost the player races. */
  function simulateCpuRun(deck, difficulty, name, seed) {
    var p = CPU_PROFILES[difficulty] || CPU_PROFILES.alert;
    var rng = mulberry32((seed >>> 0) ^ 0x5EED);
    var run = newRun(name);
    var t = 0;
    for (var i = 0; i < deck.length && !run.done; i++) {
      t += Math.max(600, p.avgMs + (rng() + rng() - 1) * p.jitterMs);
      var right = rng() >= p.errorRate;
      applyAnswer(run, deck[i], right ? !!deck[i].isLiar : !deck[i].isLiar, t);
    }
    if (!run.done) { run.done = true; run.timeMs = Math.round(t); }
    return run;
  }

  /* Both wrecked: faster wins. One wrecked: they win. Neither: more hits. */
  function decideWinner(a, b) {
    if (a.wrecked && b.wrecked) {
      if (a.timeMs < b.timeMs) return { winner: 'p1', reason: 'faster' };
      if (b.timeMs < a.timeMs) return { winner: 'p2', reason: 'faster' };
      return { winner: 'draw', reason: 'same time' };
    }
    if (a.wrecked) return { winner: 'p1', reason: 'only one wrecked it' };
    if (b.wrecked) return { winner: 'p2', reason: 'only one wrecked it' };
    if (a.hits > b.hits) return { winner: 'p1', reason: 'more hits' };
    if (b.hits > a.hits) return { winner: 'p2', reason: 'more hits' };
    return { winner: 'draw', reason: 'same hits' };
  }

  root.LiarRules = {
    HITS_TO_WRECK: HITS_TO_WRECK, HEARTS: HEARTS, DECK_SIZE: DECK_SIZE, CPU_PROFILES: CPU_PROFILES,
    mulberry32: mulberry32, buildDeck: buildDeck, knownTranslations: knownTranslations, isValidFor: isValidFor, newRun: newRun, applyAnswer: applyAnswer,
    accuracy: accuracy, hitsAt: hitsAt, simulateCpuRun: simulateCpuRun, decideWinner: decideWinner,
  };
})(typeof window !== 'undefined' ? window : this);
