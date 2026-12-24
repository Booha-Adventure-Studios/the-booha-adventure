/* ============================================================
   Talk Time House save
   js/talk-house-save.js

   Which rooms are lit this week. Kept in the synced save as
   meta.talkHouse[roomId] = the calendar's occurrenceKey, so a room goes
   dark by itself on Sunday and nothing piles up. Not in the parent report.
   ============================================================ */
(function (root) {
  'use strict';

  // This week: { key, start }, read together so they always agree.
  function thisWeek() {
    try {
      const w = root.CALENDAR.getCurrentCurriculumWeek();
      return { key: w.occurrenceKey || null, start: w.weekStart || '' };
    } catch (_) { return { key: null, start: '' }; }
  }
  const weekKey = () => thisWeek().key;
  function saved() {
    try {
      const rooms = root.BoohaSaveFile.load().meta.talkHouse;
      return rooms && typeof rooms === 'object' && !Array.isArray(rooms) ? rooms : {};
    } catch (_) { return {}; }
  }
  function isLit(room, week) {
    const key = week || weekKey();
    return !!key && saved()[room] === key;
  }
  // week: the week the task was started in, so work begun on Saturday never
  // lights Sunday's room. It never replaces a room already lit this week.
  function markLit(room, week) {
    const key = week || weekKey();
    if (!key) return false;
    if (key !== weekKey() && isLit(room)) return true;
    let ok = false;
    try { ok = !!root.BoohaSaveFile.patchDeep('meta', 'talkHouse', { [room]: key }); } catch (_) {}
    if (ok && root.BoohaSync) { try { root.BoohaSync.checkpoint('adventure'); } catch (_) {} }
    return ok;
  }

  root.BoohaTalkHouseSave = Object.freeze({ isLit, markLit, weekKey, thisWeek });
})(typeof window !== 'undefined' ? window : globalThis);
