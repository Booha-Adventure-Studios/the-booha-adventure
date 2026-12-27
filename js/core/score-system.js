
/**
 * score-system.js
 * The Booha Adventure — Score System
 * v2: writes to weekly.* and updates meta.allTimeStars on every submit.
 */

const BoohaScoreSystem = (() => {
  'use strict';

  function _getScores() {
    return BoohaAdventure.save.load().scores || {};
  }

  // Extra games (Games Pass 6+, "{curriculum}-extra:{id}") record their own
  // score, stars, points and crowns, but stay out of every aggregate below
  // (all-time stars, totals, weekly totals) so nothing built on them can
  // count an extra as one of the nine. Bonus-game behaviour is unchanged.
  function isExtraId(id) { return /^[a-z]+-extra:/.test(String(id || '')); }
  function _aggregateEntries() {
    return Object.entries(_getScores()).filter(([id]) => !isExtraId(id));
  }

  function _defaultEntry(gameId) {
    return {
      gameId,
      highScore:    0,
      stars:        0,
      completed:    false,
      attempts:     0,
      bestTime:     null,
      lastTime:     null,
      bestLines:    0,
      lastLines:    0,
      bestLevel:    0,
      bestCombo:    0,
      bestPoints:   0,       // Games Pass 4: best combo/sharp points
      crowns:       0,       // Games Pass 4: 15/15 first-try runs (lifetime)
      totalScore:   0,
      totalLines:   0,
      recentRuns:   [],
      lastPlayedAt: null,
    };
  }

  // ── Submit ────────────────────────────────────────────────────────────────
  function submit(gameId, score, opts = {}) {
    const registry = BoohaAdventure.registry;

    // ── 1. Update permanent scores ─────────────────────────────────────────
    const data        = JSON.parse(JSON.stringify(BoohaAdventure.save.load()));
    const scores      = data.scores || {};
    const entry       = scores[gameId] || _defaultEntry(gameId);
    const prevStars   = entry.stars;

    const isHighScore = score > entry.highScore;
    if (isHighScore) entry.highScore = score;

    const newStars = registry ? registry.starsForScore(gameId, score) : 0;
    if (newStars > entry.stars) entry.stars = newStars;

    const wasCompleted = !entry.completed && opts.completed;
    if (opts.completed) entry.completed = true;

    let isBestTime = false;
    if (opts.time != null) {
      entry.lastTime = opts.time;
      if (entry.bestTime === null || opts.time < entry.bestTime) {
        entry.bestTime = opts.time;
        isBestTime = true;
      }
    }

    if (Number.isFinite(opts.lines)) {
      entry.lastLines = Math.max(0, opts.lines);
      entry.bestLines = Math.max(entry.bestLines || 0, opts.lines);
    }
    if (Number.isFinite(opts.level)) entry.bestLevel = Math.max(entry.bestLevel || 0, opts.level);
    if (Number.isFinite(opts.maxCombo)) entry.bestCombo = Math.max(entry.bestCombo || 0, opts.maxCombo);

    // Games Pass 4: points and crowns are a reward layer on top of stars.
    // They never feed stars, completion, unlocks or medals.
    const points = Number.isFinite(opts.points) ? Math.max(0, Math.round(opts.points)) : null;
    let isBestPoints = false;
    if (points !== null && points > (entry.bestPoints || 0)) {
      entry.bestPoints = points;
      isBestPoints = true;
    }
    const crowned = opts.crown === true;
    if (crowned) entry.crowns = (entry.crowns || 0) + 1;
    // Rainbow Pass B: ready-pace run (decided by GAME_UTILS.readyPace). It is
    // a look for the stars, not more stars: it needs at least one star from
    // this run and never feeds totals, unlocks or medals.
    const runStars = registry ? registry.starsForScore(gameId, score) : 0;
    const rainbow = opts.rainbow === true && runStars >= 1;
    if (rainbow) {
      entry.rainbows = (entry.rainbows || 0) + 1;
      if (!entry.firstRainbowAt) entry.firstRainbowAt = Date.now();
    }

    // Optional run memory for arcade games. The shared score entry remains
    // compact, but can still recall a player's recent attempts and lifetime
    // totals without creating a second unscoped save system in each game.
    // A cumulative collection score can supply just its newly earned points.
    const totalScoreDelta = Number.isFinite(opts.totalScoreDelta) ? opts.totalScoreDelta : Number(score);
    entry.totalScore = (entry.totalScore || 0) + Math.max(0, totalScoreDelta || 0);
    if (Number.isFinite(opts.lines)) {
      entry.totalLines = (entry.totalLines || 0) + Math.max(0, opts.lines);
    }
    // An arcade run can first submit at victory and later extend its score.
    let continuedRun = false;
    if (opts.recentRun && typeof opts.recentRun === 'object' && !Array.isArray(opts.recentRun)) {
      const previous = Array.isArray(entry.recentRuns) ? entry.recentRuns : [];
      const runId = opts.recentRun.runId;
      continuedRun = typeof runId === 'string' && !!runId && previous.some(run => run?.runId === runId);
      entry.recentRuns = [
        { ...opts.recentRun, score: Math.max(0, Number(score) || 0), playedAt: Date.now() },
        ...previous.filter(run => !continuedRun || run?.runId !== runId),
      ].slice(0, 8);
    }

    if (!continuedRun) entry.attempts++;
    entry.lastPlayedAt = Date.now();

    scores[gameId] = entry;
    data.scores = scores;

    // ── 2. Update weekly data ──────────────────────────────────────────────
    const weekly       = data.weekly || {};
    data.weekly = weekly;
    const wScores      = weekly.gameScores      || {};
    const wStars       = weekly.gameStars       || {};
    const wCompleted   = weekly.completedGames  || {};
    const wWanderers   = weekly.wanderers       || [];
    const wPoints      = weekly.gamePoints      || {};
    const wCrowns      = weekly.gameCrowns      || {};
    const wRainbow     = weekly.gameRainbow     || {};

    // A saved 0 is a play too, so replaying a 0% game never gives a second Wanderer.
    const wasNewGame = !Object.prototype.hasOwnProperty.call(wScores, gameId);

    // Weekly high score
    if (!wScores[gameId] || score > wScores[gameId]) {
      wScores[gameId] = score;
    }

    // Weekly stars (best this week)
    const weeklyStars = registry ? registry.starsForScore(gameId, score) : 0;
    if (!wStars[gameId] || weeklyStars > wStars[gameId]) {
      wStars[gameId] = weeklyStars;
    }

    // Weekly completion
    if (opts.completed) {
      wCompleted[gameId] = true;
    }

    // Weekly best points and crowns (Games Pass 4; reset with the week)
    if (points !== null && (!wPoints[gameId] || points > wPoints[gameId])) {
      wPoints[gameId] = points;
    }
    if (crowned) wCrowns[gameId] = true;
    if (rainbow) wRainbow[gameId] = true;

    // ── 3. Unlock wanderer for this game ───────────────────────────────────
    if (wasNewGame) {
      const TOTAL_WANDERERS = 36;
      const remaining = [];

      for (let i = 0; i < TOTAL_WANDERERS; i++) {
        if (!wWanderers.includes(i)) remaining.push(i);
      }

      if (remaining.length > 0) {
        const randIndex = Math.floor(Math.random() * remaining.length);
        const chosen = remaining[randIndex];
        wWanderers.push(chosen);
      }
    }

    // ── 4. Write weekly mutations back into data before saving ─────────────
    data.weekly.gameScores     = wScores;
    data.weekly.gameStars      = wStars;
    data.weekly.completedGames = wCompleted;
    data.weekly.wanderers      = wWanderers;
    data.weekly.gamePoints     = wPoints;
    data.weekly.gameCrowns     = wCrowns;
    data.weekly.gameRainbow    = wRainbow;

    // ── 5. Update meta.allTimeStars ────────────────────────────────────────
    // Only add the improvement in stars (delta) to avoid double-counting.
    const starDelta = entry.stars - prevStars;
    if (starDelta > 0 && !isExtraId(gameId)) {
      if (!data.meta) data.meta = { lastWeeklyKey: '', allTimeStars: 0 };
      if (typeof data.meta.allTimeStars !== 'number') data.meta.allTimeStars = 0;
      data.meta.allTimeStars += starDelta;
    }

    // An arcade can include its checkpoint in this same save, so its progress
    // and score cannot be committed independently of each other.
    for (const section of ['pageState', 'stats']) {
      if (opts.progress?.[section]) data[section] = { ...data[section], ...opts.progress[section] };
    }
    if (!BoohaAdventure.save.save(data)) return false;

    // ── 6. Fire events ─────────────────────────────────────────────────────
    const detail = { gameId, score, isHighScore, isBestTime, stars: entry.stars, wasCompleted, points, isBestPoints, crown: crowned, rainbow };
    document.dispatchEvent(new CustomEvent('booha:scoreSubmitted', { detail }));

    // Trigger unlock checks (achievements + bonus games)
    try { if (BoohaAdventure.unlocks) BoohaAdventure.unlocks.checkAll(); }
    catch (e) { console.warn('[BoohaScoreSystem] Unlock check failed:', e); }

    return detail;
  }

  // ── Permanent read helpers ────────────────────────────────────────────────
  function getEntry(gameId) {
    return _getScores()[gameId] || _defaultEntry(gameId);
  }
  function getHighScore(gameId)  { return getEntry(gameId).highScore; }
  function getStars(gameId)      { return getEntry(gameId).stars; }
  function isCompleted(gameId)   { return getEntry(gameId).completed; }
  function getBestTime(gameId)   { return getEntry(gameId).bestTime; }
  function getLastTime(gameId)   { return getEntry(gameId).lastTime; }
  function getAll()              { return _getScores(); }

  function formatTime(ms) {
    if (ms == null) return '—';
    const totalSec = Math.floor(ms / 1000);
    const mins     = Math.floor(totalSec / 60);
    const secs     = totalSec % 60;
    const cents    = Math.floor((ms % 1000) / 10);
    return `${mins}:${String(secs).padStart(2,'0')}.${String(cents).padStart(2,'0')}`;
  }

  function totalStars() {
    return _aggregateEntries().reduce((s, [, e]) => s + (e.stars || 0), 0);
  }
  function totalStarsFor(curriculum) {
    return Object.entries(_getScores())
      .filter(([id]) => id.startsWith(`${curriculum}:`))
      .reduce((s, [,e]) => s + (e.stars || 0), 0);
  }
  function totalCompleted() {
    return _aggregateEntries().filter(([, e]) => e.completed).length;
  }
  function totalCompletedFor(curriculum) {
    return Object.entries(_getScores())
      .filter(([id]) => id.startsWith(`${curriculum}:`))
      .filter(([,e]) => e.completed).length;
  }

  // ── Weekly read helpers ───────────────────────────────────────────────────
  function _getWeekly() {
    const data = BoohaAdventure.save.load();
    return data.weekly || {};
  }

  function weeklyStars() {
    const wStars = _getWeekly().gameStars || {};
    return Object.entries(wStars).filter(([id]) => !isExtraId(id)).reduce((s, [, n]) => s + (n || 0), 0);
  }

  function weeklyStarsFor(curriculum) {
    const wStars = _getWeekly().gameStars || {};
    return Object.entries(wStars)
      .filter(([id]) => id.startsWith(`${curriculum}:`))
      .reduce((s, [,n]) => s + (n || 0), 0);
  }

  function weeklyCompleted() {
    return Object.keys(_getWeekly().completedGames || {}).filter(id => !isExtraId(id)).length;
  }

  function weeklyCompletedFor(curriculum) {
    return Object.keys(_getWeekly().completedGames || {})
      .filter(id => id.startsWith(`${curriculum}:`)).length;
  }

  // Games Pass 8: how many of a curriculum's nine have been played this week
  // (any score, even 0). Opens the Week Boss; never part of any unlock.
  function weeklyPlayedFor(curriculum) {
    return Object.keys(_getWeekly().gameScores || {})
      .filter(id => id.startsWith(`${curriculum}:`)).length;
  }

  function weeklyStarsForGame(saveId) {
    return (_getWeekly().gameStars || {})[saveId] || 0;
  }

  function weeklyScoreForGame(saveId) {
    return (_getWeekly().gameScores || {})[saveId] || 0;
  }

  // Games Pass 4 read helpers
  function getBestPoints(saveId) { return getEntry(saveId).bestPoints || 0; }
  function weeklyPointsForGame(saveId) {
    return (_getWeekly().gamePoints || {})[saveId] || 0;
  }
  function weeklyCrownForGame(saveId) {
    return !!(_getWeekly().gameCrowns || {})[saveId];
  }
  function weeklyRainbowForGame(saveId) {
    return !!(_getWeekly().gameRainbow || {})[saveId];
  }
  function weeklyCrownsFor(curriculum) {
    return Object.keys(_getWeekly().gameCrowns || {})
      .filter(id => id.startsWith(`${curriculum}:`)).length;
  }

  function isCompletedWeekly(saveId) {
    return !!(_getWeekly().completedGames || {})[saveId];
  }

  function allTimeStars() {
    const data = BoohaAdventure.save.load();
    return (data.meta && data.meta.allTimeStars) || 0;
  }

  // ── Summary helpers ───────────────────────────────────────────────────────
  /**
   * Weekly summary for one curriculum — used by profile page.
   */
  function weeklySummaryFor(curriculum) {
    const registry  = BoohaAdventure.registry;
    const games     = registry ? registry.getForCurriculum(curriculum) : [];
    const wStars    = _getWeekly().gameStars    || {};
    const wScores   = _getWeekly().gameScores   || {};
    const wDone     = _getWeekly().completedGames || {};

    const entries = games.map(g => ({
      ...g,
      stars:      wStars[g.saveId]  || 0,
      highScore:  wScores[g.saveId] || 0,
      completed:  !!wDone[g.saveId],
    }));

    return {
      curriculum,
      completed:  entries.filter(e => e.completed).length,
      totalGames: entries.length,
      stars:      entries.reduce((s, e) => s + e.stars, 0),
      totalStars: entries.length * 3,
      entries,
    };
  }

  function weeklySummaryAll() {
    const curriculums = BoohaAdventure.registry
      ? BoohaAdventure.registry.CURRICULUMS
      : ['bc', 'br', 'pb'];
    const perCurriculum = curriculums.map(weeklySummaryFor);
    return {
      perCurriculum,
      completed:  weeklyCompleted(),
      totalGames: perCurriculum.reduce((s, c) => s + c.totalGames, 0),
      stars:      weeklyStars(),
      totalStars: perCurriculum.reduce((s, c) => s + c.totalStars, 0),
    };
  }

  // Permanent summary (kept for compatibility)
  function summaryFor(curriculum) {
    const scores  = _getScores();
    const registry = BoohaAdventure.registry;
    const games   = registry ? registry.getForCurriculum(curriculum) : [];
    const entries = games.map(g => ({
      ...g,
      ...(scores[g.saveId] || _defaultEntry(g.saveId)),
    }));
    return {
      curriculum,
      completed:  entries.filter(e => e.completed).length,
      totalGames: entries.length,
      stars:      entries.reduce((s, e) => s + (e.stars || 0), 0),
      totalStars: entries.length * 3,
      entries,
    };
  }

  function summaryAll() {
    const curriculums = BoohaAdventure.registry
      ? BoohaAdventure.registry.CURRICULUMS
      : ['bc', 'br', 'pb'];
    const perCurriculum = curriculums.map(summaryFor);
    return {
      perCurriculum,
      completed:  totalCompleted(),
      totalGames: perCurriculum.reduce((s, c) => s + c.totalGames, 0),
      stars:      totalStars(),
      totalStars: perCurriculum.reduce((s, c) => s + c.totalStars, 0),
    };
  }

  // ── System interface ──────────────────────────────────────────────────────
  const api = {
    submit,
    getEntry, getHighScore, getStars, isCompleted,
    getBestTime, getLastTime, formatTime, getAll,
    totalStars, totalStarsFor, totalCompleted, totalCompletedFor,
    weeklyStars, weeklyStarsFor, weeklyCompleted, weeklyCompletedFor, weeklyPlayedFor,
    weeklyStarsForGame, weeklyScoreForGame, isCompletedWeekly,
    getBestPoints, weeklyPointsForGame, weeklyCrownForGame, weeklyCrownsFor, weeklyRainbowForGame,
    isExtraId,
    allTimeStars,
    weeklySummaryFor, weeklySummaryAll,
    summaryFor, summaryAll,
    init() {}
  };

  BoohaAdventure.registerSystem('scoreSystem', api);
  return api;
})();

window.BoohaScoreSystem = BoohaScoreSystem;
