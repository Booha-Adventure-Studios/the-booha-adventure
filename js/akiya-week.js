/* ============================================================
   Akiya: this week's captures and escapes
   js/akiya-week.js

   Kept in the student's save at weekly.worlds.akiya, so the
   Sunday reset clears it with everything else. A capture is written at once and
   sent, so closing the page does not undo it. Three captures lock the house
   until Sunday.

   The week's first escape also adds the charm it won (js/akiya-charms.js),
   in the same write.

   Nuppi's flashlight charges are the week's flashlightCharges beside it
   (js/karasuki.js hands them out); a flash spends one at once.

   akiya.html?test=1 plays without reading or writing any of it.
   ============================================================ */
(function () {
  'use strict';

  const LIMIT = 3;
  const TEST = /[?&]test=1(&|$)/.test(window.location.search);
  let testing = { captures: 0, escapes: 0 };
  let testCharges = 3;
  const whole = v => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0);
  const store = () => window.BoohaAdventure && window.BoohaAdventure.save;

  function read() {
    if (TEST) return { ...testing };
    try {
      const data = store().load();
      const saved = data.weekly && data.weekly.worlds && data.weekly.worlds.akiya;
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
      const house = worlds.akiya || (worlds.akiya = {});
      house.captures = now.captures; house.escapes = now.escapes;
      if (charm) Charms.addTo(data, charm, Date.now());
      store().save(data);
      if (window.BoohaSync && window.BoohaSync.checkpoint) window.BoohaSync.checkpoint('adventure');
    } catch (err) { console.warn('[Akiya] not saved', err); }
    return now;
  }

  function charges() {
    if (TEST) return testCharges;
    try { return Math.min(5, whole(store().load().weekly.worlds.akiya.flashlightCharges)); } catch (_) { return 0; }
  }
  // Spends one. False when there is none, or the save would not take it.
  function spend() {
    if (TEST) { if (testCharges < 1) return false; testCharges -= 1; return true; }
    try {
      const data = store().load(), room = data.weekly.worlds.akiya, left = Math.min(5, whole(room.flashlightCharges));
      if (left < 1) return false;
      room.flashlightCharges = left - 1;
      if (store().save(data) === false) return false;
      if (window.BoohaSync && window.BoohaSync.checkpoint) window.BoohaSync.checkpoint('adventure');
      return true;
    } catch (_) { return false; }
  }
  // The arcade record: an escape finishes the game. Stars are for getting out
  // without many captures this week (scoreMax 7 in js/core/game-registry.js).
  function record(ms) {
    if (TEST) return;
    const score = [7, 4][read().captures] || 1;
    document.dispatchEvent(new CustomEvent('booha:gameEnd', { detail: { saveId: 'bonus:akiya', score, completed: true, time: Math.round(ms), recordEligible: true } }));
  }

  window.BoohaAkiyaWeek = {
    LIMIT, TEST, read, charges, spend, record,
    capture: () => add('captures'),
    escape: charm => add('escapes', charm),
    // The charm waiting in tonight's last box, or null once this week's is won.
    charmTonight: () => (read().escapes ? null : Charms.next(Charms.owned())),
    locked: () => read().captures >= LIMIT,
    // Test mode only: open the house again.
    reset() { testing = { captures: 0, escapes: 0 }; },
  };
})();
