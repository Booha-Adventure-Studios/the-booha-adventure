/* ============================================================
   Akiya: this week's captures and escapes
   js/akiya-week.js

   Kept in the student's save at weekly.worlds.familyRoom.akiya, so the
   Sunday reset clears it with everything else (family_room is the old name
   of this game and stays its save name). A capture is written at once and
   sent, so closing the page does not undo it. Three captures lock the house
   until Sunday.

   The week's first escape also adds the charm it won (js/akiya-charms.js),
   in the same write.

   akiya.html?test=1 plays without reading or writing any of it.
   ============================================================ */
(function () {
  'use strict';

  const LIMIT = 3;
  const TEST = /[?&]test=1(&|$)/.test(window.location.search);
  let testing = { captures: 0, escapes: 0 };
  const whole = v => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0);
  const store = () => window.BoohaAdventure && window.BoohaAdventure.save;

  function read() {
    if (TEST) return { ...testing };
    try {
      const data = store().load();
      const saved = data.weekly && data.weekly.worlds && data.weekly.worlds.familyRoom && data.weekly.worlds.familyRoom.akiya;
      return { captures: whole(saved && saved.captures), escapes: whole(saved && saved.escapes) };
    } catch (_) { return { ...testing }; }
  }
  const Charms = window.BoohaAkiyaCharms;
  if (TEST) Charms.pretend({});
  function add(what, charm) {
    const now = read(); now[what] += 1;
    testing = { ...now };                                 // still counts if the save will not take it
    if (TEST) { if (charm) { const box = { akiya: { charms: Charms.owned() } }; Charms.addTo(box, charm, Date.now()); Charms.pretend(box.akiya.charms); } return now; }
    try {
      const data = store().load();
      const weekly = data.weekly || (data.weekly = {});
      const worlds = weekly.worlds || (weekly.worlds = {});
      const room = worlds.familyRoom || (worlds.familyRoom = {});
      room.akiya = { captures: now.captures, escapes: now.escapes };
      if (charm) Charms.addTo(data, charm, Date.now());
      store().save(data);
      if (window.BoohaSync && window.BoohaSync.checkpoint) window.BoohaSync.checkpoint('adventure');
    } catch (err) { console.warn('[Akiya] not saved', err); }
    return now;
  }

  window.BoohaAkiyaWeek = {
    LIMIT, TEST, read,
    capture: () => add('captures'),
    escape: charm => add('escapes', charm),
    // The charm waiting in tonight's last box, or null once this week's is won.
    charmTonight: () => (read().escapes ? null : Charms.next(Charms.owned())),
    locked: () => read().captures >= LIMIT,
    // Test mode only: open the house again.
    reset() { testing = { captures: 0, escapes: 0 }; },
  };
})();
