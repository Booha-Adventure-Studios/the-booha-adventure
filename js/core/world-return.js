/* ============================================================
   World -> profile -> world return marker
   js/core/world-return.js

   When a student opens Muenba, Grimmerglen, Utsuroba or Millersburg's profile from
   inside that world, the world records where they were for this browser
   session. The profile then offers "Back to <world>" alongside the
   Karasuki exit. Opened any other way (the main profile menu), the
   profile keeps its Karasuki-only exit, because worlds are entered
   through Karasuki.

   The marker is cleared when the student enters any world (the trip is
   over) or takes the profile's Karasuki exit.
   ============================================================ */
(function () {
  'use strict';

  const KEY = 'booha_world_profile_return';
  const MAX_AGE_MS = 3 * 60 * 60 * 1000;
  const WORLDS = {
    muenba: 'muenba.html',
    grimmerglen: 'grimmerglen.html',
    utsuroba: 'utsuroba.html',
    millersburg: 'millersburg.html'
  };

  function read() {
    try { return JSON.parse(window.sessionStorage.getItem(KEY) || 'null'); }
    catch (_) { return null; }
  }

  function mark(world, roomId) {
    if (!WORLDS[world]) return;
    const room = /^room_\d+$/.test(String(roomId || '')) ? String(roomId) : null;
    try { window.sessionStorage.setItem(KEY, JSON.stringify({ world, room, at: Date.now() })); }
    catch (_) {}
  }

  function peek(world) {
    const record = read();
    if (!record || record.world !== world || !WORLDS[world]) return null;
    if (!(Date.now() - Number(record.at) < MAX_AGE_MS)) return null;
    return record;
  }

  function clear() {
    try { window.sessionStorage.removeItem(KEY); } catch (_) {}
  }

  // The URL that puts the student back where they left. Utsuroba reads
  // ?from=profile to resume its saved room when no room is given.
  function returnHref(world) {
    const record = peek(world);
    if (!record) return null;
    const params = new URLSearchParams({ from: 'profile' });
    if (record.room) params.set('room', record.room);
    return `${WORLDS[world]}?${params.toString()}`;
  }

  window.BoohaWorldReturn = { mark, peek, clear, returnHref };
})();
