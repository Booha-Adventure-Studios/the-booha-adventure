/*
 * Intro settings: which picture, title, timing and sound each intro uses.
 * js/core/intro-player.js plays them. Data only; no page code here.
 *
 * Every intro is the same move: the camera starts CAMERA.startZoom in on a
 * point of the picture and eases back to the full frame, with the same fades.
 * Pictures live in assets/intro/<look>/<picture>.webp (see
 * PERFORMANCE-BUDGETS.md, "Intro art"). PICTURES lists each picture's looks.
 * A look a picture doesn't have falls back: New Year to Christmas to default,
 * Christmas and winter to default.
 *   x, y  where the camera starts, as fractions of the picture (0..1)
 *   lx    optional: where the full frame lands across (default 0.5, the
 *         centre); used when the subject is off-centre and a portrait
 *         screen would crop it (Millersburg's sign)
 *   glow  0..1, the soft dark glow behind the title on bright pictures
 *
 * The season comes from the dated phases in js/core/booha-skins.js (dates
 * live there and nowhere else): a phase's looks.intro names the pictures and
 * PHASES gives its snow; any other phase, or no season, uses the default
 * pictures and each world's own effect. Preview any look with ?intro-season=default,
 * christmas, new-year or winter.
 */
(function attachIntroConfig(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BoohaIntroConfig = api;
})(typeof window !== 'undefined' ? window : globalThis, function createIntroConfig() {
  'use strict';

  const ROOT = 'assets/intro';
  const LOOKS = Object.freeze(['default', 'christmas', 'new-year', 'winter']);
  const FALLBACK = Object.freeze({
    default: ['default'], christmas: ['christmas', 'default'],
    'new-year': ['new-year', 'christmas', 'default'], winter: ['winter', 'default'],
  });
  const CAMERA = Object.freeze({ startZoom: 1.38, fadeIn: 0.35, fadeOut: 0.45, crossfade: 0.3 });

  // The intro look comes from the shared calendar: each phase's looks.intro
  // in js/core/booha-skins.js (christmas, new-year or winter; none means the
  // default pictures). PHASES only holds each phase's snow. FALLBACK is
  // mirrored in js/core/seasonal-backgrounds.js (INTRO_FALLBACK), which
  // every page loads to decide which seasonal caches a device keeps;
  // tests/intro-player.test.cjs keeps the two identical.
  const PHASES = Object.freeze({
    'first-snow': Object.freeze({ snow: 'light' }),
    'lights-on': Object.freeze({ snow: 'light' }),
    'year-end': Object.freeze({ snow: 'light' }),
    'new-year': Object.freeze({ snow: 'light' }),
    'deep-winter': Object.freeze({ snow: 'heavy' }),
    setsubun: Object.freeze({ snow: 'heavy' }),
    'late-winter': Object.freeze({ snow: 'heavy' }),
  });
  // Phases that deliberately keep the default pictures and world effects.
  const DEFAULT_PHASES = Object.freeze(['hinamatsuri']);
  const DEFAULT_SEASON = Object.freeze({ look: 'default', snow: null });
  const PREVIEW = Object.freeze({
    default: DEFAULT_SEASON,
    christmas: Object.freeze({ look: 'christmas', snow: 'light' }),
    'new-year': Object.freeze({ look: 'new-year', snow: 'light' }),
    winter: Object.freeze({ look: 'winter', snow: 'heavy' }),
  });

  const p = (x, y, glow, lx = 0.5) => Object.freeze({ x, y, glow, lx });
  const PICTURES = Object.freeze({
    hub: { default: p(0.53, 0.62, 0.08), christmas: p(0.5, 0.62, 0.44), winter: p(0.47, 0.6, 0.82) },
    maze: { default: p(0.53, 0.6, 0), christmas: p(0.45, 0.62, 0), winter: p(0.48, 0.58, 0.31) },
    karasuki: { default: p(0.5, 0.7, 0.02), christmas: p(0.52, 0.72, 0.03), winter: p(0.52, 0.72, 0.66) },
    'happy-house': { default: p(0.5, 0.62, 0), christmas: p(0.54, 0.62, 0.07), winter: p(0.5, 0.6, 0) },
    'happy-house-inside': { default: p(0.4, 0.52, 0), christmas: p(0.56, 0.6, 0), winter: p(0.4, 0.52, 0) },
    utsuroba: { default: p(0.5, 0.55, 0), 'new-year': p(0.5, 0.55, 0.09), winter: p(0.5, 0.52, 0.31) },
    muenba: { default: p(0.5, 0.53, 0.27), 'new-year': p(0.5, 0.55, 0.37), winter: p(0.55, 0.55, 0.73) },
    millersburg: { default: p(0.28, 0.6, 0.87, 0.31), christmas: p(0.32, 0.55, 0.49, 0.34), winter: p(0.3, 0.55, 0.91, 0.32) },
    grimmerglen: { default: p(0.52, 0.4, 1), christmas: p(0.55, 0.42, 0.64), winter: p(0.55, 0.42, 0.85) },
    'talk-time-house': { default: p(0.505, 0.62, 0.12), christmas: p(0.505, 0.62, 0.1), winter: p(0.505, 0.62, 0.25) },
    akiya: { default: p(0.5, 0.6, 0), 'new-year': p(0.5, 0.6, 0), winter: p(0.5, 0.62, 0.1) },
  });

  // Ids match js/core/intro-videos.js (the weekly once-per-week rule).
  // Timings for the first six were measured from the original intro videos. The
  // Maze has its own live opening now (js/maze-camera.js); its entry keeps the
  // sound's name.
  //   whole   always played to its end: a tap does not skip it
  //   effect  the world's own layer outside snow seasons: fireflies, mist,
  //           embers (rise from the camera's start point), sparks, orbs,
  //           leaves, sparkles, dust. Indoor shots always use dust, never snow.
  const WORLDS = Object.freeze({
    hub: { kicker: 'Welcome to the', lines: ['BOOHA', 'ADVENTURE'], size: [0.12, 0.072],
      sting: 'hub', duration: 5.94, titleIn: 0.8, titleOut: 4.8, effect: 'fireflies', shots: [{ picture: 'hub' }] },
    maze: { kicker: "Let's go to the", lines: ['MAZE!'], size: [0.13],
      sting: 'maze', duration: 5.94, titleIn: 0.9, titleOut: 4.8, effect: 'mist', shots: [{ picture: 'maze' }] },
    karasuki: { lines: ['KARASUKI'], size: [0.1],
      audio: 'karasuki.m4a', duration: 5.58, titleIn: 1.0, titleOut: null, effect: 'embers', shots: [{ picture: 'karasuki' }] },
    happyHouse: { lines: ["MISTER HAPPY'S", 'HOUSE'], size: [0.062, 0.1],
      audio: 'happy-house.m4a', duration: 6.97, titleIn: 2.25, titleOut: 6.6, effect: 'fireflies',
      shots: [{ picture: 'happy-house', until: 2.25 }, { picture: 'happy-house-inside', indoor: true }] },
    utsuroba: { lines: ['UTSUROBA'], size: [0.1],
      audio: 'utsuroba.m4a', duration: 5.0, titleIn: 0.9, titleOut: null, effect: 'sparks', shots: [{ picture: 'utsuroba' }] },
    muenba: { lines: ['MUENBA'], size: [0.11],
      sting: 'muenba', duration: 5.89, titleIn: 2.8, titleOut: null, effect: 'orbs', shots: [{ picture: 'muenba' }] },
    millersburg: { lines: ['MILLERSBURG'], size: [0.078],
      sting: 'millersburg', duration: 6.0, titleIn: 1.6, titleOut: 4.4, effect: 'leaves', shots: [{ picture: 'millersburg' }] },
    grimmerglen: { lines: ['GRIMMERGLEN'], size: [0.075],
      sting: 'grimmerglen', whole: true, duration: 6.2, titleIn: 2.5, titleOut: null, effect: 'sparkles', shots: [{ picture: 'grimmerglen' }] },
    talkHouse: { lines: ['TALK TIME'], size: [0.1],
      sting: 'talkHouse', duration: 6.0, titleIn: 1.5, titleOut: null, effect: 'fireflies', shots: [{ picture: 'talk-time-house' }] },
    akiya: { lines: ['AKIYA'], size: [0.12],
      sting: 'akiya', duration: 6.0, titleIn: 2.0, titleOut: null, effect: 'dust', shots: [{ picture: 'akiya' }] },
  });

  // Outros use the same player but are not worlds: no weekly rule, no seasonal
  // looks. Their pictures are named by path (src), and captions tell a story:
  // en and jp, shown from "from" to "to" seconds. titleY moves the title off
  // a face (0 top, 1 bottom; the middle when left out).
  const OUTROS = Object.freeze({
    invadersOutro: { kicker: 'Booha Invaders', lines: ['THE END'], size: [0.12],
      sting: 'invadersOutro', duration: 31, titleIn: 25.4, titleOut: null, titleY: 0.72, effect: 'sparkles',
      shots: [
        { src: 'assets/invaders/outro-booha.webp', until: 9.2, x: 0.5, y: 0.52, glow: 0 },
        { src: 'assets/invaders/outro-meadow.webp', until: 16.4, x: 0.5, y: 0.42, glow: 0 },
        { src: 'assets/invaders/outro-candy.webp', until: 23.6, x: 0.5, y: 0.6, glow: 0 },
        { src: 'assets/invaders/outro-friends.webp', x: 0.5, y: 0.5, glow: 0.9 },
      ],
      captions: [
        { from: 1.0, to: 3.8, en: 'Wow, that was wild!', jp: 'すごかった〜！' },
        { from: 4.4, to: 8.9, en: 'Do you know why Booha and Dotty started fighting?', jp: 'ブーハーとドッティは、どうして戦いはじめたと思う？' },
        { from: 9.8, to: 12.7, en: "You'll never, ever, ever guess!", jp: 'ぜったい、ぜったい、ぜったい当たらないよ！' },
        { from: 13.2, to: 16.1, en: "Okay, I'll give you a hint.", jp: 'じゃあ、ヒントをあげるね。' },
        { from: 17.0, to: 19.6, en: 'Look at the ground...', jp: '地面を見て……' },
        { from: 20.0, to: 23.4, en: "They're fighting over candy!!", jp: 'キャンディを取り合ってたんだ！！' },
        { from: 26.4, to: 30.8, en: '', jp: 'おしまい' },
      ] },
  });
  const entry = id => WORLDS[id] || OUTROS[id];

  // phase: a dated phase from booha-skins.js (its id picks the snow, its
  // looks.intro the pictures). A phase with neither keeps the default.
  function seasonForPhase(phase) {
    const id = phase && phase.id;
    const asked = phase && phase.looks && phase.looks.intro;
    const look = asked && asked !== 'default' && LOOKS.includes(asked) ? asked : 'default';
    const entry = Object.prototype.hasOwnProperty.call(PHASES, id) ? PHASES[id] : null;
    if (!entry && look === 'default') return DEFAULT_SEASON;
    return Object.freeze({ look, snow: entry ? entry.snow : null });
  }

  // skins: window.BoohaSkins. dateKey: 'YYYY-MM-DD' (Tokyo), or today.
  function seasonFor(skins, dateKey) {
    try {
      const seasonId = dateKey ? skins.seasonIdForDate(dateKey) : skins.seasonIdForDate();
      const phase = seasonId ? (dateKey ? skins.seasonPhase(seasonId, dateKey) : skins.seasonPhase(seasonId)) : null;
      return seasonForPhase(phase);
    } catch (_) {
      return DEFAULT_SEASON;
    }
  }

  function previewSeason(search) {
    let value = null;
    try { value = new URLSearchParams(search || '').get('intro-season'); } catch (_) { return null; }
    return Object.prototype.hasOwnProperty.call(PREVIEW, value) ? PREVIEW[value] : null;
  }

  function pictureLook(picture, look) {
    const entry = PICTURES[picture];
    if (!entry) return null;
    return (FALLBACK[look] || FALLBACK.default).find(l => entry[l]) || 'default';
  }

  function pictureSrc(picture, look, root = ROOT) {
    const used = pictureLook(picture, look);
    return used ? `${root}/${used}/${picture}.webp` : null;
  }

  // Where a shot's picture is: its own path, or the look's folder.
  function shotSrc(shot, look, root = ROOT) { return shot.src || pictureSrc(shot.picture, look, root); }

  // The shots of one intro for a look, with their times and camera points.
  function shotsFor(id, look) {
    const world = entry(id);
    if (!world) return [];
    let start = 0;
    return world.shots.map((shot, index) => {
      const end = index === world.shots.length - 1 ? world.duration : shot.until;
      const used = shot.src ? 'default' : pictureLook(shot.picture, look);
      const point = shot.src ? p(shot.x, shot.y, shot.glow) : PICTURES[shot.picture][used];
      const result = { picture: shot.picture, src: shot.src || null, look: used, t0: start, t1: end, indoor: !!shot.indoor,
        x: point.x, y: point.y, lx: point.lx, glow: point.glow };
      start = end;
      return result;
    });
  }

  return Object.freeze({
    ROOT, LOOKS, FALLBACK, CAMERA, PHASES, DEFAULT_PHASES, DEFAULT_SEASON, PREVIEW, PICTURES, WORLDS, OUTROS,
    entry, seasonForPhase, seasonFor, previewSeason, pictureLook, pictureSrc, shotSrc, shotsFor,
  });
});
