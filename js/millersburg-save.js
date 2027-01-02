/* ============================================================
   Millersburg save
   js/millersburg-save.js

   The student's Millersburg records, in the save file's permanent
   "millersburg" section (synced with the rest of the save; sync-client.js
   counts it as progress so it is never mistaken for an empty device):

     welcomed   October's first-arrival welcome has been shown
     history    { [questionId]: { misses, types } } from the question
                generator; question ids carry their month (dec-mb-s01)
     runs       horde fights played
     dawns      fights survived until dawn
     bestKills  most scarecrows in one fight
     lastRoom   where the student was, so the next visit starts there
     bigOnes    big scarecrows beaten (Pass E); its level in the next fight
     fieldBoss  the week key of the last field boss beaten (Pass F)
     devCleared, devFieldBoss  the same two for dev weeks (?month=/?week=
                with the dev unlock), kept apart so testing never touches
                the live week
     bestQuiz   best encounter score, 0-10 (Pass G, October's notebook)
     perfects   10/10 quizzes
     weeksCleared  weeks whose field boss was beaten
     weekStreak    weeks cleared in a row; lastClearWeek is the last one
     bestStreak    the longest run of weeks in a row (never goes down)
     seenMedals    { [trophy id]: tier } already celebrated in the notebook
                   page (millersburg-profile.html)
     cleared    { week, rooms } (Pass D): this week's beaten scarecrows by
                room; another week's key means none are beaten yet

   The student sees these in October's notebook (in town, and in full on
   millersburg-profile.html). They are not in the weekly report;
   the teacher's private page shows the totals.
   ============================================================ */
(function (root) {
  'use strict';

  const SECTION = 'millersburg';
  const MAX_HISTORY = 400;

  function count(v) {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function normalizeHistory(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).slice(-MAX_HISTORY).forEach(id => {
      const entry = raw[id];
      if (!/^[a-z]{3}-mb-s\d{2}$/.test(id) || !entry || typeof entry !== 'object') return;
      const types = {};
      if (entry.types && typeof entry.types === 'object' && !Array.isArray(entry.types)) {
        Object.keys(entry.types).forEach(t => { const n = count(entry.types[t]); if (n) types[t] = n; });
      }
      out[id] = { misses: count(entry.misses), types };
    });
    return out;
  }

  function normalizeCleared(raw, isRoom) {
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const week = typeof src.week === 'string' ? src.week.slice(0, 80) : '';
    const rooms = Array.isArray(src.rooms)
      ? src.rooms.filter((r, i, all) => typeof r === 'string' && (!isRoom || isRoom(r)) && all.indexOf(r) === i).slice(0, 20)
      : [];
    return { week, rooms: week ? rooms : [] };
  }

  function normalizeSeen(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).slice(0, 40).forEach(id => { const n = count(raw[id]); if (n && /^millersburg:[a-z]+$/.test(id)) out[id] = n; });
    return out;
  }

  function normalize(raw, isRoom) {
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const room = typeof src.lastRoom === 'string' && (!isRoom || isRoom(src.lastRoom)) ? src.lastRoom : null;
    return {
      welcomed: src.welcomed === true,
      history: normalizeHistory(src.history),
      runs: count(src.runs),
      dawns: count(src.dawns),
      bestKills: count(src.bestKills),
      bigOnes: count(src.bigOnes),
      lastRoom: room,
      cleared: normalizeCleared(src.cleared, isRoom),
      fieldBoss: typeof src.fieldBoss === 'string' ? src.fieldBoss.slice(0, 80) : '',
      devCleared: normalizeCleared(src.devCleared, isRoom),
      devFieldBoss: typeof src.devFieldBoss === 'string' ? src.devFieldBoss.slice(0, 80) : '',
      bestQuiz: Math.min(10, count(src.bestQuiz)),
      perfects: count(src.perfects),
      weeksCleared: count(src.weeksCleared),
      weekStreak: count(src.weekStreak),
      bestStreak: Math.max(count(src.bestStreak), count(src.weekStreak)),
      seenMedals: normalizeSeen(src.seenMedals),
      lastClearWeek: typeof src.lastClearWeek === 'string' ? src.lastClearWeek.slice(0, 80) : ''
    };
  }

  function store() {
    return root && root.BoohaSaveFile;
  }

  function read(isRoom) {
    const sf = store();
    if (!sf) return normalize(null, isRoom);
    try { return normalize(sf.load()[SECTION], isRoom); }
    catch (_) { return normalize(null, isRoom); }
  }

  function write(patchObj) {
    const sf = store();
    if (!sf) return false;
    try { return sf.patch(SECTION, patchObj); }
    catch (_) { return false; }
  }

  function markWelcomed() { return write({ welcomed: true }); }
  function saveHistory(history) { return write({ history: normalizeHistory(history) }); }
  function saveRoom(roomId) { return write({ lastRoom: String(roomId) }); }

  // Dev weeks (a "|dev-" key) live in their own fields.
  function isDevKey(weekKey) { return String(weekKey || '').includes('|dev-'); }
  function clearedField(weekKey) { return isDevKey(weekKey) ? 'devCleared' : 'cleared'; }
  function bossField(weekKey) { return isDevKey(weekKey) ? 'devFieldBoss' : 'fieldBoss'; }

  // This week's beaten rooms (empty when the save holds another week).
  function clearedFor(weekKey) {
    const c = read()[clearedField(weekKey)];
    return weekKey && c.week === weekKey ? c.rooms.slice() : [];
  }
  function markCleared(weekKey, roomId) {
    if (!weekKey || !roomId) return [];
    const rooms = clearedFor(weekKey);
    if (!rooms.includes(roomId)) rooms.push(String(roomId));
    write({ [clearedField(weekKey)]: { week: weekKey, rooms } });
    return rooms;
  }
  // Dev only: brings back that week's six and its field boss (live or dev).
  function resetCleared(weekKey) {
    if (isDevKey(weekKey)) return write({ devCleared: { week: '', rooms: [] }, devFieldBoss: '' });
    return write({ cleared: { week: '', rooms: [] }, fieldBoss: '' });
  }
  function fieldBossBeaten(weekKey) { return !!weekKey && read()[bossField(weekKey)] === weekKey; }
  // The week's start date from its key ("2026-12-13|december-w2"); null for
  // a dev key, which never counts toward a streak.
  function weekStartOf(weekKey) {
    const k = String(weekKey || '');
    if (k.includes('|dev-')) return null;
    const m = k.match(/^(\d{4})-(\d{2})-(\d{2})\|/);
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
  }
  // The field boss is beaten: the week is clear. Counted once per week;
  // the streak grows when last week was cleared too.
  function markFieldBoss(weekKey) {
    if (!weekKey) return false;
    const now = read();
    if (now[bossField(weekKey)] === weekKey) return true;
    const patch = { [bossField(weekKey)]: weekKey };
    const start = weekStartOf(weekKey);
    // Counted once per week, even if the boss record was reset since.
    if (start !== null && now.lastClearWeek !== weekKey) {
      const last = weekStartOf(now.lastClearWeek);
      patch.weeksCleared = now.weeksCleared + 1;
      patch.weekStreak = last !== null && start - last === 7 * 86400000 ? now.weekStreak + 1 : 1;
      patch.bestStreak = Math.max(now.bestStreak, patch.weekStreak);
      patch.lastClearWeek = weekKey;
    }
    return write(patch);
  }
  // A finished quiz (0-10 right).
  function recordQuiz(score) {
    const n = Math.min(10, count(score));
    const now = read();
    return write({ bestQuiz: Math.max(now.bestQuiz, n), perfects: now.perfects + (n >= 10 ? 1 : 0) });
  }

  // Medals the notebook page has already celebrated.
  function markMedalsSeen(seen) { return write({ seenMedals: normalizeSeen(Object.assign({}, read().seenMedals, seen)) }); }

  // One finished fight. Returns the updated totals and whether it is a new best.
  function recordRun(result) {
    const now = read();
    const kills = count(result && result.kills);
    const next = {
      runs: now.runs + 1,
      dawns: now.dawns + (result && result.dawn ? 1 : 0),
      bestKills: Math.max(now.bestKills, kills),
      // The field boss is not a big one: it does not raise their level.
      bigOnes: now.bigOnes + (result && result.dawn && !result.fieldBoss ? 1 : 0)
    };
    write(next);
    return Object.assign({ newBest: kills > now.bestKills && kills > 0 }, next);
  }

  const api = {
    SECTION, normalize, normalizeHistory, normalizeCleared, read, markWelcomed, saveHistory, saveRoom, recordRun,
    clearedFor, markCleared, resetCleared, fieldBossBeaten, markFieldBoss, recordQuiz, weekStartOf, markMedalsSeen
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BoohaMillersburgSave = api;
})(typeof window !== 'undefined' ? window : null);
