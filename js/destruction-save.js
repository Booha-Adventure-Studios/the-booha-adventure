/* Booha Destruction: what a student has done. It saves by itself, in the
   signed-in student's own save (pageState.booha_destruction):

   reached   the last open level, counted from 0
   current   the level Continue goes to
   goals     { level id: 1 cleared + 2 one ghost left over + 4 gold block on the first shot }.
             A goal stays once it is earned, in any try that clears the level.
   misses    { level id: tries lost since the last win }
   met       ghosts and blocks already introduced (blocks as 'block:jelly')
   taps      { done: tricks tapped, up to 2, shown: TAP! hints so far, by: [ghosts] }

   Stuck? After five misses a level can be skipped, but only one at a time: the
   next skip has to wait until the skipped level is cleared. */
(function () {
  'use strict';

  const PAGE = 'booha_destruction', SCORE_ID = 'bonus:booha_destruction', VERSION = 3;
  const HINT_TAPS = 2, HINT_MOST = 4;
  const MISSES_TO_SKIP = 5, STAR_POINTS = 1000;
  const levels = window.DESTRUCTION_LEVELS;
  const fresh = () => ({ version: VERSION, reached: 0, current: 0, goals: {}, misses: {}, met: [], taps: { done: 0, shown: 0, by: [] } });
  let data = fresh();

  const whole = (n, max) => Math.max(0, Math.min(max, Math.floor(Number(n)) || 0));
  const starsIn = mask => (mask & 1) + (mask >> 1 & 1) + (mask >> 2 & 1);

  function api() {
    try {
      const save = window.BoohaAdventure && window.BoohaAdventure.save;
      return save && save.load && save.patch && save.key && save.key() ? save : null;
    } catch (_) { return null; }
  }

  // Anything odd in the save becomes something the game can play.
  function tidy(raw) {
    const next = fresh();
    levels.forEach(level => {
      const mask = whole(raw.goals && raw.goals[level.id], 7);
      if (mask & 1) next.goals[level.id] = mask;
      const lost = whole(raw.misses && raw.misses[level.id], 99);
      if (lost) next.misses[level.id] = lost;
    });
    next.reached = whole(raw.reached, levels.length - 1);
    const storedReach = Number(raw.reached);
    next.current = Number.isInteger(storedReach) && storedReach >= 0 && storedReach < levels.length
      ? next.reached : Math.min(next.reached, whole(raw.current, levels.length - 1));
    const names = list => (Array.isArray(list) ? list.filter(id => typeof id === 'string').slice(0, 40) : []);
    next.met = names(raw.met);
    const taps = raw.taps || {};
    next.taps = { done: whole(taps.done, HINT_TAPS), shown: whole(taps.shown, 99), by: names(taps.by) };
    return next;
  }

  function load() {
    data = fresh();
    const save = api();
    if (!save) return;
    try {
      const all = save.load(), page = all.pageState && all.pageState[PAGE];
      if (page && page.version === VERSION) { data = tidy(page); return; }
      if (page || Object.keys(all.unlocks || {}).some(isOldUnlock)) startFresh(save, all);
    } catch (e) { console.warn('[Booha Destruction] Could not read the save:', e); }
  }

  // The thirty new levels start clean, once: the fifty old rounds, their ghosts
  // and the old high score go. Stars already counted in the profile stay.
  const isOldUnlock = id => id.indexOf('booha_destruction:roster:') === 0;
  function startFresh(save, all) {
    Object.keys(all.unlocks || {}).filter(isOldUnlock).forEach(id => { delete all.unlocks[id]; });
    const score = all.scores && all.scores[SCORE_ID];
    if (score) Object.assign(score, { highScore: 0, completed: false, bestTime: null, lastTime: null, totalScore: 0, recentRuns: [] });
    all.pageState = all.pageState || {};
    all.pageState[PAGE] = data;
    save.save(all);
  }

  function write() {
    const save = api();
    if (!save) return false;
    try { return save.patch('pageState', { [PAGE]: data }); } catch (_) { return false; }
  }

  const goals = id => data.goals[id] || 0;
  const stars = () => levels.reduce((n, l) => n + starsIn(goals(l.id)), 0);
  const cleared = index => !!(goals(levels[index].id) & 1);
  const allCleared = () => levels.every((_, i) => cleared(i));
  const allStars = () => stars() === levels.length * 3;

  function win(index, earned) {
    const id = levels[index].id, wasDone = allCleared(), wasFull = allStars(), before = data.reached;
    const previous = JSON.parse(JSON.stringify(data));
    const oldGoals = goals(id);
    data.goals[id] = oldGoals | earned;
    delete data.misses[id];
    data.reached = Math.max(data.reached, Math.min(levels.length - 1, index + 1));
    data.current = Math.max(data.current, Math.min(levels.length - 1, index + 1));
    if (!submit((starsIn(data.goals[id]) - starsIn(oldGoals)) * STAR_POINTS)) { data = previous; return null; }
    return { opened: data.reached > before, all: !wasDone && allCleared(), perfect: !wasFull && allStars() };
  }
  function submit(newPoints) {
    try {
      const scores = window.BoohaScoreSystem || (window.BoohaAdventure && window.BoohaAdventure.scores);
      return !!(scores && scores.submit && scores.submit(SCORE_ID, stars() * STAR_POINTS, {
        completed: allCleared(), totalScoreDelta: newPoints, progress: { pageState: { [PAGE]: data } }
      }));
    } catch (e) { console.warn('[Booha Destruction] Could not save the score:', e); return false; }
  }

  function miss(id) { data.misses[id] = whole((data.misses[id] || 0) + 1, 99); write(); }
  function canSkip(index) {
    if (index !== data.reached || index >= levels.length - 1 || cleared(index)) return false;
    if ((data.misses[levels[index].id] || 0) < MISSES_TO_SKIP) return false;
    for (let i = 0; i < index; i++) if (!cleared(i)) return false;
    return true;
  }
  function skip(index) {
    if (!canSkip(index)) return false;
    const previous = { reached: data.reached, current: data.current };
    data.reached = data.current = index + 1;
    if (!write()) { Object.assign(data, previous); return false; }
    return true;
  }

  // TAP! shows until two tricks have been tapped (four flights at most), and once
  // more on the first flight of each new ghost.
  function wantsHint(id) {
    const t = data.taps, first = !t.by.includes(id);
    const show = first || (t.done < HINT_TAPS && t.shown < HINT_MOST);
    if (show) { t.shown++; if (first) t.by.push(id); write(); }
    return show;
  }
  function tapped() { if (data.taps.done < HINT_TAPS) { data.taps.done++; write(); } }

  window.DestructionSave = {
    wantsHint, tapped,
    load, goals, stars, starsIn, cleared, allCleared, allStars, win, miss, canSkip, skip,
    isOpen: index => index <= data.reached,
    current: () => data.current,
    setCurrent(index) { if (index > data.current && index <= data.reached) { data.current = index; write(); } },
    started: () => data.reached > 0 || stars() > 0,
    hasMet: id => data.met.includes(id),
    meet(ids) { ids.forEach(id => { if (!data.met.includes(id)) data.met.push(id); }); write(); },
    MISSES_TO_SKIP
  };
})();
