/* ============================================================
   Talk Time House save
   js/talk-house-save.js

   Which rooms are lit this week. Kept in the synced save as
   meta.talkHouse[roomId] = the calendar's occurrenceKey, so a room goes
   dark by itself on Sunday and nothing piles up. Not in the parent report.
   ============================================================ */
(function (root) {
  'use strict';

  function weekKey() {
    try { return root.CALENDAR.getCurrentCurriculumWeek().occurrenceKey || null; } catch (_) { return null; }
  }
  function saved() {
    try {
      const rooms = root.BoohaSaveFile.load().meta.talkHouse;
      return rooms && typeof rooms === 'object' && !Array.isArray(rooms) ? rooms : {};
    } catch (_) { return {}; }
  }
  function isLit(room) {
    const key = weekKey();
    return !!key && saved()[room] === key;
  }
  // key: the week the task was done in, for a retry after a failed save.
  function markLit(room, week) {
    const key = week || weekKey();
    if (!key) return false;
    let ok = false;
    try { ok = !!root.BoohaSaveFile.patchDeep('meta', 'talkHouse', { [room]: key }); } catch (_) {}
    if (ok && root.BoohaSync) { try { root.BoohaSync.checkpoint('adventure'); } catch (_) {} }
    return ok;
  }

  root.BoohaTalkHouseSave = Object.freeze({ isLit, markLit, weekKey });
})(typeof window !== 'undefined' ? window : globalThis);
