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
  let pending = null;
  let lastOccurrence = '';
  const whole = v => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0);
  const store = () => window.BoohaAdventure && window.BoohaAdventure.save;

  function counters(data) {
    const worlds = data.weekly && data.weekly.worlds;
    const saved = worlds && worlds.akiya;
    const occurrence = (worlds && worlds.occurrenceKey) || '';
    lastOccurrence = occurrence;
    if (pending && pending.occurrence !== occurrence) pending = null;
    return {
      captures: Math.max(whole(saved && saved.captures), pending ? pending.captures : 0),
      escapes: Math.max(whole(saved && saved.escapes), pending ? pending.escapes : 0),
    };
  }
  function read() {
    if (TEST) return { ...testing };
    try { testing = counters(store().load()); return { ...testing }; }
    catch (_) { return { ...testing }; }
  }
  const Charms = window.BoohaAkiyaCharms;
  if (TEST) Charms.pretend({});
  function add(what, charm) {
    if (TEST) {
      testing[what] += 1;
      if (charm) {
        const box = { akiya: { charms: Charms.owned() } };
        Charms.addTo(box, charm, Date.now()); Charms.pretend(box.akiya.charms);
      }
      return { ...testing };
    }
    let data;
    try { data = store().load(); }
    catch (err) { console.warn('[Akiya] could not load save', err); }
    const now = data ? counters(data) : { ...testing };
    now[what] += 1;
    testing = { ...now };
    pending = { ...now, occurrence: lastOccurrence, charm: pending && pending.charm || charm };
    if (data) {
      try {
        const weekly = data.weekly || (data.weekly = {});
        const worlds = weekly.worlds || (weekly.worlds = {});
        const house = worlds.akiya || (worlds.akiya = {});
        house.captures = now.captures; house.escapes = now.escapes;
        if (pending.charm) Charms.addTo(data, pending.charm, Date.now());
        if (store().save(data) === false) return now;
        pending = null;
        if (window.BoohaSync && window.BoohaSync.checkpoint) window.BoohaSync.checkpoint('adventure');
      } catch (err) { console.warn('[Akiya] not saved', err); }
    }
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
    locked: () => !TEST && read().captures >= LIMIT,
    // Test mode only: open the house again.
    reset() { testing = { captures: 0, escapes: 0 }; },
  };
})();
