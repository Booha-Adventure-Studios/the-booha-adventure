/**
 * week-rules.js
 * The Booha Adventure: what opens this week, in one place.
 *
 *   Worlds (Utsuroba, Muenba, Grimmerglen, Millersburg)
 *     at least 1 star in each of the nine Maze games.
 *   Arcade (every arcade game, and the Akiya)
 *     at least 2 stars in each of the nine, all three Blitz, and today's
 *     Daily Check. Once open it stays open until the Sunday reset.
 *
 * The nine games must be in one class (pb, br or bc). The three Blitz must be
 * in one class too, but it may be a different one, as on the Maze.
 * A game counts by its best stars this week (weekly.gameStars), so a finished
 * game with no star lights nothing and opens nothing.
 *
 * Nothing here needs another file except the save and the calendar, because the
 * Hub needs the arcade rule too: Blitz and the Daily Check are done there, and
 * score-system.js must not be loaded there (it would count each Blitz clear as
 * a Maze game). Every save is looked at, so whichever part comes last, on
 * whichever page, opens the arcade at once.
 *
 * js/core/unlock-system.js is what the worlds and arcade games ask. The words
 * that explain these rules are in js/karasuki-doors.js, js/karasuki-woke.js,
 * js/utsuroba.js, js/menu-core.js, js/ui/profile-game.js, adventure-profile.html
 * and js/core/maze-world-entrances.js.
 */
(function (root) {
  'use strict';

  const CLASSES = ['pb', 'br', 'bc'];
  const NINE = 9;
  const WORLD_STARS = 1;
  const ARCADE_STARS = 2;
  const BLITZ = ['vocab', 'sentences', 'questions'];
  const ARCADE_GAMES = ['booha_invaders', 'booha_blocks', 'feed_booha', 'booha_destruction', 'booha_dash', 'akiya'];

  const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
  function store() { return root.BoohaAdventure && root.BoohaAdventure.save; }
  function load() {
    try { return store().load() || {}; } catch (_) { return {}; }
  }
  function weekKey() {
    try {
      const week = root.CALENDAR.getCurrentCurriculumWeek();
      return (root.CALENDAR.getCurriculumWeekOccurrenceKey && root.CALENDAR.getCurriculumWeekOccurrenceKey(week)) || week.occurrenceKey || null;
    } catch (_) { return null; }
  }

  // How many of a class's nine games have at least this many stars this week.
  // Extra games ("pb-extra:") and arcade games ("bonus:") never match.
  function withStars(curr, stars, data) {
    const weekly = (data || load()).weekly;
    const have = weekly && isObject(weekly.gameStars) ? weekly.gameStars : {};
    return Math.min(NINE, Object.keys(have).filter(id => id.startsWith(`${curr}:`) && have[id] >= stars).length);
  }
  const cleared = (curr, data) => withStars(curr, WORLD_STARS, data);
  function best(stars, data) {
    const save = data || load();
    return Math.max(...CLASSES.map(curr => withStars(curr, stars, save)));
  }
  const bestCleared = data => best(WORLD_STARS, data);
  const worldsOpen = data => bestCleared(data) >= NINE;

  function blitzCleared(data) {
    const blitz = (data || load()).meta && (data || load()).meta.blitz, key = weekKey();
    if (!isObject(blitz) || !key || blitz.weeklyKey !== key || !isObject(blitz.weekly)) return 0;
    return Math.max(...CLASSES.map(curr => BLITZ.filter(type => blitz.weekly[type] && blitz.weekly[type][curr]).length));
  }

  // A skip is not done. A passed Daily Test is.
  function dailyDone(data) {
    try {
      const meta = (data || load()).meta, today = meta.checkIn[root.CALENDAR.getTodayKey()];
      return !!today && today.st === 'done';
    } catch (_) { return false; }
  }

  // Everything the arcade needs, and how far this student has come.
  function arcade(data) {
    const save = data || load(), weekly = isObject(save.weekly) ? save.weekly : {};
    const last = save.meta && save.meta.lastWeeklyKey, key = weekKey();
    const thisWeek = !last || !key || last === key;     // a page left open past Sunday still holds last week
    const games = best(ARCADE_STARS, save), blitz = blitzCleared(save), daily = dailyDone(save);
    return {
      games, blitz, daily, gamesTotal: NINE, blitzTotal: BLITZ.length,
      ready: thisWeek && games >= NINE && blitz >= BLITZ.length && daily,
      open: !!(isObject(weekly.unlockedBonusGames) && weekly.unlockedBonusGames[ARCADE_GAMES[0]]),
    };
  }

  // Opens the arcade if it has been earned. True when something new opened.
  function openArcade(data) {
    const save = data || load(), now = arcade(save);
    const have = isObject(save.weekly) && isObject(save.weekly.unlockedBonusGames) ? save.weekly.unlockedBonusGames : {};
    // An arcade already open this week keeps every cabinet, one added later too.
    if (ARCADE_GAMES.every(id => have[id]) || !(now.open || now.ready)) return false;
    const all = {};
    ARCADE_GAMES.forEach(id => { all[id] = true; });
    if (!store().patchDeep('weekly', 'unlockedBonusGames', all)) return false;
    document.dispatchEvent(new CustomEvent('booha:bonusGamesUnlocked', { detail: { games: ARCADE_GAMES } }));
    return true;
  }

  // After the save that caused it has finished, so neither write covers the other.
  let waiting = false;
  function look() {
    if (waiting) return;
    waiting = true;
    setTimeout(() => {
      waiting = false;
      try { openArcade(); } catch (e) { console.warn('[BoohaWeekRules] arcade check failed:', e); }
    }, 0);
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('booha:saved', look);
    document.addEventListener('booha:ready', look);
  }

  root.BoohaWeekRules = Object.freeze({
    CLASSES, NINE, WORLD_STARS, ARCADE_STARS, ARCADE_GAMES,
    cleared, bestCleared, worldsOpen, blitzCleared, dailyDone, arcade, openArcade,
  });
})(typeof window !== 'undefined' ? window : globalThis);
