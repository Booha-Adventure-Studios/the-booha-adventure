/**
 * practice-week.js
 * The Booha Adventure: last week's and next week's games are practice.
 *
 * Every week is fresh. Only games opened from THIS week's page count toward
 * the nine games, stars, records, unlocks and the family report. A game
 * opened from another week is recorded here instead, by itself:
 *
 *   weekly.practice = { "pb_dec_w4": { "pb:vocab_tap": 87, ... }, ... }
 *                        week page      game, best % while practicing
 *
 * It sits in the weekly part of the save, so it clears with the week.
 * js/game-utils.js (emitGameEnd) asks isPractice() when a game ends.
 * Listen for `booha:practiceRecorded` to show it.
 *
 * If the week page or the calendar cannot be read, nothing is practice.
 */
(function (root) {
  'use strict';

  const SLUG = /^(pb|br|bc)_([a-z]{3})_w([1-5])$/;

  // The page name of the week we are in: "pb_dec_w4". Week 5 repeats week 4.
  function liveSlug(curriculum) {
    try {
      const now = root.CALENDAR.getCurrentCurriculumWeek();
      return `${curriculum}_${now.monthSlug.slice(0, 3)}_w${now.weekNumber}`;
    } catch (_) { return ''; }
  }

  function clean(week) {
    const m = SLUG.exec(String(week || '').toLowerCase());
    return m ? { curriculum: m[1], slug: `${m[1]}_${m[2]}_w${Math.min(4, Number(m[3]))}` } : null;
  }

  function isPractice(week) {
    const page = clean(week);
    if (!page) return false;
    const live = liveSlug(page.curriculum);
    return !!live && page.slug !== live;
  }

  function saveApi() {
    const s = root.BoohaAdventure && root.BoohaAdventure.save;
    return s && typeof s.load === 'function' && typeof s.patchDeep === 'function' ? s : null;
  }

  // { "pb:vocab_tap": 87 } for one week page.
  function results(week) {
    const page = clean(week);
    const s = saveApi();
    if (!page || !s) return {};
    try {
      const all = (s.load().weekly || {}).practice || {};
      return { ...(all[page.slug] || {}) };
    } catch (_) { return {}; }
  }

  function best(week, gameId) {
    return Math.max(0, Number(results(week)[gameId]) || 0);
  }

  function record(week, gameId, score) {
    const page = clean(week);
    const s = saveApi();
    if (!page || !s || !gameId || !Number.isFinite(Number(score))) return false;
    const mine = results(week);
    mine[gameId] = Math.max(best(week, gameId), Math.max(0, Math.min(100, Math.round(Number(score)))));
    let saved = false;
    try { saved = !!s.patchDeep('weekly', 'practice', { [page.slug]: mine }); } catch (_) {}
    if (!saved) return false;
    try { if (root.BoohaSync) root.BoohaSync.checkpoint('adventure'); } catch (_) {}
    try {
      root.document.dispatchEvent(new root.CustomEvent('booha:practiceRecorded', { detail: { week: page.slug, gameId, best: mine[gameId] } }));
    } catch (_) {}
    return true;
  }

  root.BoohaPracticeWeek = Object.freeze({ isPractice, results, best, record });
})(typeof window !== 'undefined' ? window : globalThis);
