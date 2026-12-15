/*
 * Seasonal Karasuki room backgrounds.
 *
 * Seasonal room art lives in assets/img/seasonal/<look>/karasuki/ and is an
 * edited copy of each default room at the same size, so swapping the image
 * never moves an exit, a Wanderer spot or a tap target. Which look is active
 * comes from the dated season phases in js/core/booha-skins.js (each phase may
 * name a karasukiLook); dates are defined there and nowhere else.
 *
 * The hub, homework and Maze backgrounds use the same looks (hubSrc below);
 * js/ui/seasonal-page-backgrounds.js applies them on those pages.
 *
 * Other worlds (Millersburg so far) keep seasonal rooms in
 * assets/img/seasonal/<look>/<world>/ under the default room's filename; a
 * phase names them in worldLooks. activeWorldLook() and worldRoomSrc() below.
 *
 * Karasuki asks once, when it opens. A ?look= preview (lights, lights-wreath,
 * snow or default) changes only the room art, never greetings, visitors or
 * Maze effects. Only the active look's files are ever requested.
 */
(function attachSeasonalBackgrounds(root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BoohaSeasonalBackgrounds = Object.freeze(api);
})(typeof window !== 'undefined' ? window : globalThis, function createSeasonalBackgrounds(root) {
  'use strict';

  const SEASONAL_ROOT = 'assets/img/seasonal';
  const KARASUKI_ROOMS = Object.freeze(
    Array.from({ length: 15 }, (_, index) => `room_${String(index + 1).padStart(2, '0')}`)
  );

  // A look names its folder; a room may come from another folder. December's
  // lights look is the January lights set with the wreath version of room 1.
  const LOOKS = Object.freeze({
    lights: Object.freeze({ folder: 'lights', rooms: Object.freeze({}) }),
    'lights-wreath': Object.freeze({ folder: 'lights', rooms: Object.freeze({ room_01: 'lights-wreath' }) }),
    snow: Object.freeze({ folder: 'snow', rooms: Object.freeze({}) }),
  });

  function isLook(id) {
    return typeof id === 'string' && Object.prototype.hasOwnProperty.call(LOOKS, id);
  }

  // The look a dated phase names, or null for the default rooms.
  function lookForDate(skins, dateKey) {
    if (!skins || typeof skins.seasonIdForDate !== 'function' || typeof skins.seasonPhase !== 'function') return null;
    const seasonId = skins.seasonIdForDate(dateKey);
    if (!seasonId) return null;
    const look = skins.seasonPhase(seasonId, dateKey)?.karasukiLook;
    return isLook(look) ? look : null;
  }

  // 'default' forces the normal rooms; an unknown value is ignored.
  function previewLook(search) {
    let value = null;
    try { value = new URLSearchParams(search || '').get('look'); } catch (_) { return null; }
    if (value === 'default') return 'default';
    return isLook(value) ? value : null;
  }

  function activeLook(options = {}) {
    const search = Object.prototype.hasOwnProperty.call(options, 'search')
      ? options.search
      : root?.location?.search;
    const preview = previewLook(search);
    if (preview) return preview === 'default' ? null : preview;
    try {
      return lookForDate(options.skins || root?.BoohaSkins, options.dateKey);
    } catch (_) {
      return null;
    }
  }

  // The background for one Karasuki room. Rooms without seasonal art, and
  // every room when no look is active, keep their default image.
  function karasukiRoomSrc(roomId, defaultSrc, look) {
    const entry = isLook(look) ? LOOKS[look] : null;
    if (!entry || !KARASUKI_ROOMS.includes(roomId)) return defaultSrc;
    const folder = entry.rooms[roomId] || entry.folder;
    return `${SEASONAL_ROOT}/${folder}/karasuki/${roomId}.webp`;
  }

  // Hub, homework and Maze backgrounds: image name -> look folder. The lights
  // looks reuse the snow Maze (the app already draws December's lights and
  // sparks over the Maze). Names not listed keep their default image.
  const HUB = Object.freeze({
    lights: Object.freeze({ 'background-1': 'lights', 'hw-background-1': 'lights', maze: 'snow' }),
    'lights-wreath': Object.freeze({ 'background-1': 'lights', 'hw-background-1': 'lights', maze: 'snow' }),
    snow: Object.freeze({ 'background-1': 'snow', 'hw-background-1': 'snow', maze: 'snow' }),
  });
  // CSS custom properties the page styles read, with their default as fallback.
  const HUB_CSS_VARS = Object.freeze({
    'background-1': '--seasonal-background-1',
    'hw-background-1': '--seasonal-hw-background-1',
  });

  function hubSrc(name, look) {
    const folder = isLook(look) ? HUB[look][name] : null;
    return folder ? `${SEASONAL_ROOT}/${folder}/hub/${name}.webp` : null;
  }

  // Other worlds: world -> the looks it has art for and its room names.
  // A phase's worldLooks entry only takes effect for a look listed here.
  const roomNames = count => Object.freeze(
    Array.from({ length: count }, (_, index) => `room_${String(index + 1).padStart(2, '0')}`)
  );
  const WORLD_LOOKS = Object.freeze({
    millersburg: Object.freeze({ looks: Object.freeze(['christmas']), rooms: roomNames(15) }),
  });

  function isWorldLook(world, look) {
    const entry = Object.prototype.hasOwnProperty.call(WORLD_LOOKS, world) ? WORLD_LOOKS[world] : null;
    return Boolean(entry && typeof look === 'string' && entry.looks.includes(look));
  }

  function worldLookForDate(world, skins, dateKey) {
    if (!skins || typeof skins.seasonIdForDate !== 'function' || typeof skins.seasonPhase !== 'function') return null;
    const seasonId = skins.seasonIdForDate(dateKey);
    if (!seasonId) return null;
    const look = skins.seasonPhase(seasonId, dateKey)?.worldLooks?.[world];
    return isWorldLook(world, look) ? look : null;
  }

  // ?look=<look> previews that world's art; ?look=default forces its rooms.
  function previewWorldLook(world, search) {
    let value = null;
    try { value = new URLSearchParams(search || '').get('look'); } catch (_) { return null; }
    if (value === 'default') return 'default';
    return isWorldLook(world, value) ? value : null;
  }

  function activeWorldLook(world, options = {}) {
    const search = Object.prototype.hasOwnProperty.call(options, 'search')
      ? options.search
      : root?.location?.search;
    const preview = previewWorldLook(world, search);
    if (preview) return preview === 'default' ? null : preview;
    try {
      return worldLookForDate(world, options.skins || root?.BoohaSkins, options.dateKey);
    } catch (_) {
      return null;
    }
  }

  // One room's background: the look's file, or the default when no look is
  // active or the world has no art for it.
  function worldRoomSrc(world, roomId, defaultSrc, look) {
    if (!isWorldLook(world, look) || !WORLD_LOOKS[world].rooms.includes(roomId)) return defaultSrc;
    return `${SEASONAL_ROOT}/${look}/${world}/${roomId}.webp`;
  }

  return {
    SEASONAL_ROOT, KARASUKI_ROOMS, LOOKS, HUB, HUB_CSS_VARS, WORLD_LOOKS,
    isLook, lookForDate, previewLook, activeLook, karasukiRoomSrc, hubSrc,
    isWorldLook, worldLookForDate, previewWorldLook, activeWorldLook, worldRoomSrc,
  };
});
