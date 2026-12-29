
/**
 * adventure-core.js
 * The Booha Adventure — Core System Hub
 * v2: adds weekly reset detection using window.CALENDAR at boot.
 */
const BoohaAdventure = (() => {
  'use strict';
  const VERSION = '2.0.0';
  let _initialized = false;
  let _weeklyRefreshScheduled = false;

  // ── Subsystem registry ────────────────────────────────────────────────────
  const _systems = {};

  function registerSystem(name, instance) {
    _systems[name] = instance;
    if (_initialized) _bootSystem(name, instance);
  }

  function getSystem(name) {
    if (!_systems[name]) {
      console.warn(`[BoohaAdventure] System "${name}" not found.`);
      return null;
    }
    return _systems[name];
  }

  function _bootSystem(name, instance) {
    if (typeof instance.init === 'function') {
      try {
        instance.init();
      } catch (e) {
        console.error(`[BoohaAdventure] Failed to init system "${name}":`, e);
      }
    }
  }

  // ── Weekly reset key ──────────────────────────────────────────────────────
  /**
   * Returns the calendar occurrence key, such as
   * "2026-08-30|august-w4". The content identity remains Week 4 during a
   * fifth Sunday-started occurrence, but the occurrence itself is new.
   * If CALENDAR isn't loaded yet, returns null — reset is skipped safely.
   */
  function _getWeekKey() {
    try {
      if (!window.CALENDAR) return null;
      const cw = window.CALENDAR.getCurrentCurriculumWeek();
      if (typeof window.CALENDAR.getCurriculumWeekOccurrenceKey === 'function') {
        return window.CALENDAR.getCurriculumWeekOccurrenceKey(cw);
      }
      return cw.occurrenceKey || `${cw.weekStart}|${cw.year}-${cw.monthSlug}-w${cw.weekNumber}`;
    } catch (e) {
      console.warn('[BoohaAdventure] Could not read week key:', e);
      return null;
    }
  }

  /**
   * Check if the week has changed since last boot.
   * If yes, run the weekly reset and save the new key.
   * This runs after saveFile is booted so the save is readable.
   */
  function _checkWeeklyReset() {
    const saveFile = _systems['saveFile'];
    if (!saveFile) return;

    const weekKey = _getWeekKey();

    

    if (!weekKey) return; // CALENDAR not available, skip

    const data          = saveFile.load();
    const storedKey     = (data.meta && data.meta.lastWeeklyKey) || '';

    if (storedKey === weekKey) return; // same week, nothing to do

    console.log(`[BoohaAdventure] New week detected: ${storedKey} → ${weekKey}. Resetting weekly data.`);

    // Reset all weekly state and stamp the new occurrence in one durable save.
    // If the write fails, leave the old key in place so the next boot retries.
    const saved = saveFile.resetWeekly(weekKey);
    if (!saved) {
      console.error('[BoohaAdventure] Weekly reset could not be saved; will retry.');
      return;
    }

    // Weekly rollover is a durable boundary: do not leave the reset waiting
    // for the background debounce if the student closes the page immediately.
    if (window.BoohaSync) BoohaSync.checkpoint('adventure');

    document.dispatchEvent(new CustomEvent('booha:newWeek', {
      detail: { previousWeekKey: storedKey, weekKey }
    }));
  }

  /**
   * A page can be alive across the Sunday boundary. The save reset event lets
   * individual surfaces repaint their small counters, but world scripts also
   * hold seeded layouts and in-memory hunt caches. Reload once after the
   * durable reset so every page starts from the same occurrence-scoped state.
   * Hidden tabs wait for their normal visibility/pageshow check instead.
   */
  function _refreshLivePageAfterWeeklyReset(e) {
    if (!e || !e.detail || !e.detail.weekKey || _weeklyRefreshScheduled) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (!window.location || typeof window.location.reload !== 'function') return;

    _weeklyRefreshScheduled = true;
    setTimeout(() => {
      _weeklyRefreshScheduled = false;
      if (typeof document !== 'undefined' && document.hidden) return;
      try { window.location.reload(); } catch (error) {
        console.warn('[BoohaAdventure] Could not refresh after weekly reset:', error);
      }
    }, 0);
  }

  // ── Init ──────────────────────────────────────────────────────────────────
  function init() {
    if (_initialized) return;
    _initialized = true;

    // Boot order matters — saveFile must come first so the weekly check can read it
    const bootOrder = [
      'saveFile', 'saveUtils', 'saveCode',
      'gameRegistry', 'weekSystem',
      'scoreSystem', 'unlockSystem', 'statsSystem', 'collectibleSystem',
      'pageState',
      'saveMenu', 'memoryCodeUI',
    ];

    bootOrder.forEach(name => {
      if (_systems[name]) _bootSystem(name, _systems[name]);
    });

    // Boot any remaining systems not in the explicit order
    Object.keys(_systems).forEach(name => {
      if (!bootOrder.includes(name)) _bootSystem(name, _systems[name]);
    });

    // ── Weekly reset check — runs after all systems are booted ───────────────
    _checkWeeklyReset();

    // If CALENDAR was not ready yet at boot, retry briefly until it appears.
    if (!window.CALENDAR) {
      let tries = 0;
      const retry = setInterval(() => {
        tries++;

        if (window.CALENDAR) {
          clearInterval(retry);
          _checkWeeklyReset();
          return;
        }

        if (tries >= 30) {
          clearInterval(retry);
          console.warn('[BoohaAdventure] CALENDAR never became ready; weekly reset check skipped.');
        }
      }, 100);
    }

    // ── Auto-submit scores from booha:gameEnd ────────────────────────────────
    document.addEventListener('booha:gameEnd', (e) => {
      const { saveId, score, completed, time, lines, level, maxCombo, recentRun, points, crown, rainbow, totalScoreDelta, progress } = e.detail || {};
      if (!saveId || score == null) {
        console.warn('[BoohaAdventure] booha:gameEnd missing saveId or score.', e.detail);
        return;
      }
      if (BoohaAdventure.scores) {
        let saved = false;
        try {
          saved = BoohaAdventure.scores.submit(saveId, score, { completed, time, lines, level, maxCombo, recentRun, points, crown, rainbow, totalScoreDelta, progress });
        } catch (err) { console.warn('[BoohaAdventure] Score save failed:', err); }
        e.detail.saved = !!saved;
        if (!saved) { e.stopImmediatePropagation?.(); return; }
        if (window.BoohaSync) BoohaSync.checkpoint('adventure');
      } else {
        e.detail.saved = false;
        e.stopImmediatePropagation?.();
        console.warn('[BoohaAdventure] booha:gameEnd fired before scoreSystem ready.');
      }
    }, true);

    // Adventure Tokens "World Traveler": trophy-case.js owns the save write
    // (recordWorldVisit); the five world pages load it, and this just says
    // which world booted. It writes once per world, ever.
    try {
      const m = (location.pathname || '').match(/(muenba|grimmerglen|utsuroba|karasuki|millersburg)\.html$/);
      if (m && window.BoohaTrophies && BoohaTrophies.recordWorldVisit) BoohaTrophies.recordWorldVisit(m[1]);
    } catch (_) {}

    window.BOOHA_READY = true;
    console.log(`[BoohaAdventure] v${VERSION} ready. Systems: ${Object.keys(_systems).join(', ')}`);
    document.dispatchEvent(new CustomEvent('booha:ready', { detail: { version: VERSION } }));
  }

// ── Boot gate: identity before storage ────────────────────────────────────
  // saveFile keys on booha_userid, which token.js writes only after its async
  // verify returns — always after DOMContentLoaded. Booting on DOM ready meant
  // _checkWeeklyReset() could read, reset and rewrite the *legacy* save before
  // the student was known. Wait for the identity signal; fall back on a timer
  // so a page without token.js, or a stalled verify, still boots.

 // There is no legitimate unidentified mode. All pages loading this file
  // are token-gated, and every save consumer now routes through BoohaSaveFile,
  // which refuses to write without an identity. Booting anyway would only
  // produce a world rendered from an empty save.
  //
  // The listener is NOT consumed on timeout — a slow verify still boots
  // normally when it lands. token.js already shows the connecting banner from
  // 4s, so the student sees "saves are paused" rather than a silent stall.
  const IDENTITY_WARN_MS = 8000;

 function _bootWhenReady() {
    if (window.BOOHA_SYNC_READY) { init(); return; }

    // Waits for SYNC, not identity: booting before the restore completes
    // would let a game write land on a save that is about to be replaced,
    // and would allow a push from a session that never loaded.
    document.addEventListener('booha:syncReady', init, { once: true });

    setTimeout(() => {
      if (window.BOOHA_SYNC_READY) return;
      console.error('[BoohaAdventure] No sync after ' + (IDENTITY_WARN_MS / 1000) +
                    's — Adventure NOT initialized. Waiting for booha:syncReady.');
    }, IDENTITY_WARN_MS);
   
  }
  

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _bootWhenReady);
  } else {
    setTimeout(_bootWhenReady, 0);
  }

  // A page can remain alive across the Sunday boundary, or be restored from
  // the browser back-forward cache after the boundary. Re-check the durable
  // occurrence key when the page becomes active so in-memory views cannot
  // keep showing the previous week's completion state.
  function _recheckWeeklyBoundary() {
    if (!_initialized) return;
    _checkWeeklyReset();
  }
  if (typeof window.addEventListener === 'function') {
    window.addEventListener('pageshow', _recheckWeeklyBoundary);
  }
  if (typeof document.addEventListener === 'function') {
    document.addEventListener('booha:newWeek', _refreshLivePageAfterWeeklyReset);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) _recheckWeeklyBoundary();
    });
  }

  // ── Public API ────────────────────────────────────────────────────────────
  return {
    VERSION,
    registerSystem,
    getSystem,
    init,
    get save()        { return getSystem('saveFile'); },
    get scores()      { return getSystem('scoreSystem'); },
    get unlocks()     { return getSystem('unlockSystem'); },
    get stats()       { return getSystem('statsSystem'); },
    get collectibles(){ return getSystem('collectibleSystem'); },
    get pageState()   { return getSystem('pageState'); },
    get registry()    { return getSystem('gameRegistry'); },
    get weeks()       { return getSystem('weekSystem'); },
  };
})();

window.BoohaAdventure = BoohaAdventure;
