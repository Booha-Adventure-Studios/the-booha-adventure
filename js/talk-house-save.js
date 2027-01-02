/* ============================================================
   Talk Time House save
   js/talk-house-save.js

   Which rooms are lit this week. Kept in the synced save as
   meta.talkHouse[roomId] = the calendar's occurrenceKey, so a room goes
   dark by itself on Sunday and nothing piles up. meta.talkHouse.gone is the
   week whose show has played: the house is away until Sunday. Not in the
   parent report. A finished room also goes into Talk Time's weekly summary
   (js/core/talk-time-store.js), which the teacher can see.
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
    const ok = light(room, week);
    if (ok) push();
    return ok;
  }
  function push() {
    if (root.BoohaSync) { try { root.BoohaSync.checkpoint('adventure'); } catch (_) {} }
  }
  function light(room, week) {
    const key = week || weekKey();
    if (!key) return false;
    if (key !== weekKey() && isLit(room)) return true;
    let ok = false;
    try { ok = !!root.BoohaSaveFile.patchDeep('meta', 'talkHouse', { [room]: key }); } catch (_) {}
    return ok;
  }

  // A listening room is complete only once its current-week mailbox letter
  // has been saved. Old-week letters are intentionally discarded at rollover.
  function completeRoom(room, week, news) {
    const current = weekKey();
    if (news && (!week || !current)) return false;
    if (news && week === current) {
      try { if (!root.BoohaTalkTimeStore.saveRoomNews(room, week, news)) return false; }
      catch (_) { return false; }
    }
    if (!isLit(room, week) && !light(room, week)) return false;
    // Before the push, so the light and the summary go up together.
    try { root.BoohaTalkTimeStore.recordRoom(room, week || current); } catch (_) {}
    push();
    return true;
  }

  // Every room lit this week, and has the house already gone?
  function allLit() {
    const rooms = root.BoohaTalkHouseRooms;
    return !!rooms && Object.keys(rooms.ROOMS).every(id => isLit(id));
  }
  // The attic finishes the week, so its door shows once the others are lit.
  function atticOpen() {
    const rooms = root.BoohaTalkHouseRooms;
    return !!rooms && Object.keys(rooms.ROOMS).every(id => rooms.ROOMS[id].last || isLit(id));
  }
  // If that save fails, this tab remembers it (session storage), so the show is
  // not offered again on the next visit to the maze, and it can be retried.
  function studentId() {
    try { return root.localStorage.getItem('booha_userid') || ''; } catch (_) { return ''; }
  }
  // An old unscoped pending marker has no identifiable owner.
  try { root.sessionStorage.removeItem('booha_talk_house_gone_pending'); } catch (_) {}
  function pendingKey(student = studentId()) {
    return student ? `booha_talk_house_gone_pending:${student}` : null;
  }
  function gonePending() {
    const k = pendingKey();
    if (!k) return null;
    try { return root.sessionStorage.getItem(k) || null; } catch (_) { return null; }
  }
  function setPending(week, student) {
    const k = pendingKey(student);
    if (!k) return;
    try {
      if (week) root.sessionStorage.setItem(k, week);
      else root.sessionStorage.removeItem(k);
    } catch (_) {}
  }
  const isGone = () => isLit('gone') || (!!weekKey() && gonePending() === weekKey());
  function markGone(week = weekKey(), student = studentId()) {
    if (!student || student !== studentId() || !week || week !== weekKey()) return false;
    const kept = markLit('gone', week);
    setPending(kept ? null : week, student);
    return kept;
  }

  root.BoohaTalkHouseSave = Object.freeze({ isLit, markLit, completeRoom, weekKey, thisWeek, allLit, atticOpen, isGone, markGone, gonePending, studentId });
})(typeof window !== 'undefined' ? window : globalThis);
