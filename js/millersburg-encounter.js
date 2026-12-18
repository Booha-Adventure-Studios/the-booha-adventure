/* ============================================================
   Millersburg encounter
   js/millersburg-encounter.js

   One scarecrow encounter: 10 listening questions, then Booha's power
   for the horde fight. Pure logic: the page (js/millersburg.js) draws
   the questions and plays the audio; this file keeps score.

   Power: every right answer is one power level (0-10). Even 0 still
   fights, so a hard round never locks a student out of the fun part.
   A perfect 10/10 also gives October a shield (Pass B): the first touch
   in the fight breaks it instead of ending the run.
   ============================================================ */
(function (root) {
  'use strict';

  const MAX_POWER = 10;

  // What each power level gives Booha in the horde fight.
  // fireMs: time between volleys. shots: bullets per volley (spread).
  // pierce: scarecrows a bullet passes through before it stops.
  function weaponFor(power) {
    const p = Math.max(0, Math.min(MAX_POWER, Math.floor(Number(power) || 0)));
    return {
      power: p,
      fireMs: Math.round(600 - p * 30),
      shots: p >= 7 ? 3 : p >= 3 ? 2 : 1,
      pierce: p >= 10 ? 1 : 0,
      bulletSpeed: 520 + p * 18,
      perfect: p >= MAX_POWER,
      shield: p >= MAX_POWER ? 1 : 0
    };
  }

  // round: items from BoohaMillersburgQuestions.buildRound().
  // recordAnswer: optional (history, item, correct) => history.
  function createEncounter(round, options) {
    const items = Array.isArray(round) ? round.slice() : [];
    const opts = options || {};
    let index = 0;
    let correct = 0;
    let history = opts.history || {};
    const answers = [];

    function current() {
      return index < items.length ? items[index] : null;
    }

    // Answer the current question. Returns what the page needs to show.
    // how.heard === false: the question's sound never played, so the answer
    // still counts for power but stays out of the miss history.
    function answer(choiceIndex, how) {
      const heard = !(how && how.heard === false);
      const item = current();
      if (!item) return null;
      const right = !!(item.choices[choiceIndex] && item.choices[choiceIndex].correct);
      return score(item, right, choiceIndex, heard);
    }

    // Tile questions (word order, spelling): the page says whether the
    // student built it with no wrong taps.
    function answerAs(right, how) {
      const heard = !(how && how.heard === false);
      const item = current();
      if (!item) return null;
      return score(item, !!right, null, heard);
    }

    function score(item, right, choiceIndex, heard) {
      if (right) correct++;
      answers.push({ id: item.id, type: item.type, choice: choiceIndex, correct: right, heard });
      if (heard && typeof opts.recordAnswer === 'function') history = opts.recordAnswer(history, item, right);
      index++;
      return {
        correct: right,
        answerIndex: item.answerIndex,
        power: correct,
        done: index >= items.length
      };
    }

    return {
      get total() { return items.length; },
      get index() { return index; },
      get correct() { return correct; },
      get done() { return index >= items.length; },
      get history() { return history; },
      get answers() { return answers.slice(); },
      current,
      // The item `offset` questions ahead (1 = the next one), for preloading audio.
      peek(offset) { const k = index + (Number(offset) || 0); return k >= 0 && k < items.length ? items[k] : null; },
      answer,
      answerAs,
      weapon() { return weaponFor(correct); }
    };
  }

  const api = { MAX_POWER, weaponFor, createEncounter };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BoohaMillersburgEncounter = api;
})(typeof window !== 'undefined' ? window : null);
