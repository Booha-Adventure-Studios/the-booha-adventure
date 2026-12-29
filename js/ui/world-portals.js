/**
 * world-portals.js
 * The Booha Adventure — shared lock state for the world portals on the
 * Adventure Log and Adventure profile headers.
 *
 * Every world stays visible. A locked world shows a dark silhouette and a
 * padlock, says "LOCKED", and cannot be followed until its gate opens; a
 * visible locked door tells students there is somewhere new to reach.
 * Each page keeps its own small gate script and calls setLocked().
 */
window.BoohaPortals = (function () {
  'use strict';

  // A profile page is a record. Once a student has been inside a world, its
  // page stays open for good, also after the Sunday reset. Before the first
  // visit it stays locked, because the page shows that world's characters and
  // case names. The world itself still needs its own gate.
  var VISITS = {
    'pnet-utsuroba': ['utsuroba', 'roomVisitsTotal', 'visitedRooms'],
    'pnet-muenba': ['muenba', 'roomVisitsTotal', 'visitedRooms'],
    'pnet-grimmerglen': ['grimmerglen', 'roomVisitsTotal', 'gardenVisitsTotal', 'visitedRooms']
  };
  function hasVisited(id) {
    var rule = VISITS[id], world = null;
    if (!rule) return false;
    try { world = window.BoohaSaveFile.load()[rule[0]]; } catch (_) {}
    if (!world) return false;
    return rule.slice(1).some(function (key) {
      var value = world[key];
      return value && typeof value === 'object' ? Object.keys(value).length > 0 : Number(value) > 0;
    });
  }

  function setLocked(link, locked) {
    if (!link) return;
    if (locked && hasVisited(link.id)) locked = false;
    link.hidden = false;
    if (!link.dataset.href && link.getAttribute('href')) link.dataset.href = link.getAttribute('href');
    var small = link.querySelector('.pn-label small');
    if (small && !small.dataset.en) small.dataset.en = small.textContent;
    link.classList.toggle('is-locked', !!locked);
    if (locked) {
      link.removeAttribute('href');
      link.setAttribute('aria-disabled', 'true');
      link.setAttribute('role', 'link');
      if (small) small.textContent = 'LOCKED';
      var label = link.getAttribute('data-label') || '';
      link.setAttribute('aria-label', label + ' (locked)');
    } else {
      if (link.dataset.href) link.setAttribute('href', link.dataset.href);
      link.removeAttribute('aria-disabled');
      link.removeAttribute('role');
      if (small && small.dataset.en) small.textContent = small.dataset.en;
      if (link.getAttribute('data-label')) link.setAttribute('aria-label', link.getAttribute('data-label'));
    }
  }

  // Keep one portal in step with its gate: check(), a function returning
  // true when the world is open, is re-read whenever the save or week changes.
  function watch(id, check) {
    var link = document.getElementById(id);
    if (!link) return;
    function update() {
      var open = false;
      try { open = !!check(); } catch (_) {}
      setLocked(link, !open);
    }
    if (window.BOOHA_READY) update();
    else document.addEventListener('booha:ready', update, { once: true });
    document.addEventListener('booha:saved', update);
    document.addEventListener('booha:weeklyReset', update);
    document.addEventListener('booha:newWeek', update);
    document.addEventListener('booha:devWorldsChanged', update);
  }

  // Millersburg: open with the weekly gate, and for good once October has
  // welcomed the student, because her notebook keeps their permanent records.
  function millersburgOpen() {
    var town = null;
    try { town = window.BoohaSaveFile.load().millersburg; } catch (_) {}
    if (town && (town.welcomed === true || Number(town.runs) > 0)) return true;
    return !!(window.BoohaUnlockSystem && window.BoohaUnlockSystem.isWeeklyWorldGateOpen());
  }
  if (document.getElementById) watch('pnet-millersburg', millersburgOpen);

  /* ── A tap is for the eyes ────────────────────────────────────────
     These links sit on every profile page, and those pages are open in class,
     so they make no sound. A locked world shakes its head; an open one jumps
     as the page leaves. */
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (document.addEventListener) {
    document.addEventListener('click', function (e) {
      var link = e.target && e.target.closest ? e.target.closest('a[id^="pnet-"]') : null;
      var orb = link && (link.querySelector('.pn-orb') || link);
      if (!orb || !orb.animate || still) return;
      var locked = link.classList.contains('is-locked');
      orb.animate(locked
        ? [0, -6, 6, -5, 4, 0].map(function (x) { return { transform: 'translateX(' + x + 'px)' }; })
        : [{ transform: 'none' }, { transform: 'scale(1.22)' }, { transform: 'scale(1.1)' }], { duration: locked ? 380 : 260, easing: 'ease-out' });
    });
  }

  return { setLocked: setLocked, watch: watch };
})();
