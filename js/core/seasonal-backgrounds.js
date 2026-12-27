/*
 * Seasonal backgrounds for every world: Karasuki rooms, Millersburg rooms,
 * and the hub, homework and Maze backgrounds.
 *
 * Art lives in assets/img/seasonal/<look>/<world>/ under the default file's
 * name and at the default's pixel size, so swapping an image never moves an
 * exit, a Wanderer spot or a tap target. Looks are named by season, not year:
 * christmas, new-year, winter.
 *
 * Which look each world shows comes from the dated phases in
 * js/core/booha-skins.js: each phase names its looks per world
 * ({ karasuki: 'new-year', hub: 'christmas' }); a world it doesn't name keeps
 * its default art. Dates are defined there and nowhere else.
 *
 * A world may follow another world's column (FOLLOWS): Millersburg's fight
 * arenas (millersburg-encounters) always match its rooms, so the calendar
 * never names them separately.
 *
 * FILES lists the art each world has for each look (the budget audit checks
 * it against the folders). FILL lets a look take the files it lacks from one
 * other look of the same world: January's Karasuki is the Christmas set with
 * the no-wreath room 1, and the Christmas hub uses the winter Maze.
 *
 * Intro pictures (assets/intro/<look>/) follow the phase's looks.intro, kept
 * apart from the room looks. INTRO_FALLBACK mirrors js/core/intro-config.js
 * (a picture missing from a look falls back along it, then to default), so
 * pages that never play an intro still keep the intro's caches.
 *
 * Worlds ask once, when they open. A ?look= preview (christmas, new-year,
 * winter or default) changes only the art, never greetings, visitors or
 * effects. Only the active look's files are ever requested, and pages tell
 * the service worker which looks today's calendar uses, so a device keeps
 * only those (sw.js, SEASONAL_KEEP).
 */
(function attachSeasonalBackgrounds(root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BoohaSeasonalBackgrounds = Object.freeze(api);
  if (root) api.reportSeasonToServiceWorker();
})(typeof window !== 'undefined' ? window : globalThis, function createSeasonalBackgrounds(root) {
  'use strict';

  const SEASONAL_ROOT = 'assets/img/seasonal';
  const LOOK_NAMES = Object.freeze(['christmas', 'new-year', 'winter']);
  const roomNames = count => Object.freeze(
    Array.from({ length: count }, (_, index) => `room_${String(index + 1).padStart(2, '0')}`)
  );
  const KARASUKI_ROOMS = roomNames(15);
  const MILLERSBURG_ROOMS = roomNames(15);
  const MILLERSBURG_ARENAS = Object.freeze(['arena-town', 'arena-farm', 'arena-corn']);

  // world -> look -> the files it has (names without .webp).
  const FILES = Object.freeze({
    karasuki: Object.freeze({
      christmas: KARASUKI_ROOMS,
      'new-year': Object.freeze(['room_01']),
      winter: KARASUKI_ROOMS,
    }),
    hub: Object.freeze({
      christmas: Object.freeze(['background-1', 'hw-background-1', 'maze-talk-house']),
      winter: Object.freeze(['background-1', 'hw-background-1', 'maze', 'maze-path', 'maze-light',
        'maze-karasuki', 'maze-courthouse', 'maze-courthouse-open', 'maze-talk-house']),
    }),
    millersburg: Object.freeze({
      christmas: MILLERSBURG_ROOMS,
      winter: MILLERSBURG_ROOMS,
    }),
    'millersburg-encounters': Object.freeze({
      christmas: MILLERSBURG_ARENAS,
      winter: MILLERSBURG_ARENAS,
    }),
  });
  // world -> the world whose calendar column it uses.
  const FOLLOWS = Object.freeze({ 'millersburg-encounters': 'millersburg' });
  // world -> look -> the one look it borrows missing files from.
  const FILL = Object.freeze({
    karasuki: Object.freeze({ 'new-year': 'christmas' }),
    hub: Object.freeze({ christmas: 'winter' }),
  });
  const WORLDS = Object.freeze(Object.keys(FILES));
  // Intro look -> the seasonal folders its pictures may come from (default
  // pictures live in the general cache and aren't listed).
  const INTRO_FALLBACK = Object.freeze({
    christmas: Object.freeze(['christmas']),
    'new-year': Object.freeze(['new-year', 'christmas']),
    winter: Object.freeze(['winter']),
  });

  // CSS custom properties the page styles read, with their default as fallback.
  const HUB_CSS_VARS = Object.freeze({
    'background-1': '--seasonal-background-1',
    'hw-background-1': '--seasonal-hw-background-1',
  });

  const own = (object, key) => Boolean(object) && Object.prototype.hasOwnProperty.call(object, key);

  function isLook(id) {
    return typeof id === 'string' && LOOK_NAMES.includes(id);
  }

  function hasLook(world, look) {
    return isLook(look) && own(FILES, world) && own(FILES[world], look);
  }

  // The look today's (or dateKey's) phase names for a world, or null.
  function lookForDate(world, skins, dateKey) {
    if (!skins || typeof skins.seasonIdForDate !== 'function' || typeof skins.seasonPhase !== 'function') return null;
    const seasonId = skins.seasonIdForDate(dateKey);
    if (!seasonId) return null;
    const column = own(FOLLOWS, world) ? FOLLOWS[world] : world;
    const look = skins.seasonPhase(seasonId, dateKey)?.looks?.[column];
    return hasLook(world, look) ? look : null;
  }

  // 'default' forces the normal art; an unknown value is ignored.
  function previewLook(search) {
    let value = null;
    try { value = new URLSearchParams(search || '').get('look'); } catch (_) { return null; }
    if (value === 'default') return 'default';
    return isLook(value) ? value : null;
  }

  // options: world (default 'karasuki'), skins, dateKey, search.
  function activeLook(options = {}) {
    const world = options.world || 'karasuki';
    const search = own(options, 'search') ? options.search : root?.location?.search;
    const preview = previewLook(search);
    if (preview) return preview === 'default' || !hasLook(world, preview) ? null : preview;
    try {
      return lookForDate(world, options.skins || root?.BoohaSkins, options.dateKey);
    } catch (_) {
      return null;
    }
  }

  // The look folder a world's file comes from under a look (its own, or the
  // look it fills from), or null for the default.
  function folderFor(world, file, look) {
    if (!hasLook(world, look)) return null;
    if (FILES[world][look].includes(file)) return look;
    const fill = own(FILL, world) ? FILL[world][look] : null;
    return fill && hasLook(world, fill) && FILES[world][fill].includes(file) ? fill : null;
  }

  // One file's address: the seasonal file, or defaultSrc when there is none.
  function src(world, file, defaultSrc, look) {
    const folder = folderFor(world, file, look);
    return folder ? `${SEASONAL_ROOT}/${folder}/${world}/${file}.webp` : defaultSrc;
  }

  function karasukiRoomSrc(roomId, defaultSrc, look) {
    return src('karasuki', roomId, defaultSrc, look);
  }

  // Hub, homework and Maze backgrounds; null keeps the default image.
  function hubSrc(name, look) {
    return src('hub', name, null, look);
  }

  // The intro look today's (or dateKey's) phase names, or null (default).
  function introLookForDate(skins, dateKey) {
    if (!skins || typeof skins.seasonIdForDate !== 'function' || typeof skins.seasonPhase !== 'function') return null;
    const seasonId = skins.seasonIdForDate(dateKey);
    if (!seasonId) return null;
    const look = skins.seasonPhase(seasonId, dateKey)?.looks?.intro;
    return own(INTRO_FALLBACK, look) ? look : null;
  }

  // Every look today's calendar uses, rooms and intro, with the folders they
  // fill or fall back from. Never from a ?look= or ?intro-season= preview,
  // so a preview can't clear real art.
  function looksInUse(skins, dateKey) {
    const keep = new Set();
    for (const world of WORLDS) {
      const look = lookForDate(world, skins, dateKey);
      if (!look) continue;
      keep.add(look);
      const fill = own(FILL, world) ? FILL[world][look] : null;
      if (fill) keep.add(fill);
    }
    const intro = introLookForDate(skins, dateKey);
    if (intro) INTRO_FALLBACK[intro].forEach(look => keep.add(look));
    return [...keep].sort();
  }

  function reportSeasonToServiceWorker() {
    try {
      const controller = root?.navigator?.serviceWorker?.controller;
      // Without the calendar, say nothing: an empty list would clear every look.
      if (!controller || !root.BoohaSkins || typeof root.BoohaSkins.seasonIdForDate !== 'function') return false;
      controller.postMessage({ type: 'SEASONAL_KEEP', looks: looksInUse(root.BoohaSkins) });
      return true;
    } catch (_) {
      return false;
    }
  }

  return {
    SEASONAL_ROOT, LOOK_NAMES, KARASUKI_ROOMS, MILLERSBURG_ROOMS, MILLERSBURG_ARENAS, FILES, FILL, FOLLOWS, WORLDS, INTRO_FALLBACK, HUB_CSS_VARS,
    isLook, hasLook, lookForDate, introLookForDate, previewLook, activeLook, folderFor, src,
    karasukiRoomSrc, hubSrc, looksInUse, reportSeasonToServiceWorker,
  };
});
