/**
 * talk-time-store.js
 * The Booha Adventure: Talk Time's record on this device (Dec 2026), and a
 * small weekly summary in the synced save (Jan 2027).
 *
 * One localStorage entry per student (booha_talk_time:v1:<booha_userid>):
 *   news: the student's saved news, newest first (each with its Tokyo day
 *         and the lines they chose, by id and text).
 *   days: per Tokyo day, how many lines they chose to hear to the end
 *         (listens), how many slips they picked or unpicked (edits), how
 *         many times they saved, which lines they heard (clips), and how
 *         many Talk Time House rooms they finished (rooms).
 *   tipsWeek: the week (its start day) the drawer's tips last opened by
 *         themselves, so they open once a week. Not practice.
 *   rooms: { week, items }: the news finished in each room of the Talk Time
 *         House this week, for its mailbox. Not "saved news": it never counts
 *         as prepared, and its letters are not practice: finishing the room
 *         is (recordRoom).
 *   weeks: this device's own copy of the weekly summary below.
 * A practice day is a day with a finished listen, an edit or a finished
 * room. Automatic cues (the drawer greeting, step cues, the first playback
 * of a finished news page) are never recorded; js/talk-time.js only records
 * what the student chose to do.
 *
 * The synced save holds meta.talkWeek[occurrenceKey] = { d, r, n }: the days
 * practised, the rooms finished and how many times their own news was saved.
 * The teacher can see it. The news, its topic and the lines stay on this
 * device: never add them there. Practice from before this summary is not
 * copied into it. The privacy page (booha-world/privacy.html) says all this.
 *
 * The profile (js/ui/talk-time-profile.js) shows only positive lines from
 * weekSummary().
 */
(function (root) {
  'use strict';

  const BASE = 'booha_talk_time';
  const KEEP_NEWS = 30;     // saved news entries
  const KEEP_DAYS = 120;    // days of practice record
  const KEEP_CLIPS = 80;    // distinct lines heard per day
  const KEEP_WEEKS = 8;     // weeks of the summary a device can put back

  function storage() { try { return root.localStorage || null; } catch (e) { return null; } }
  function userId() {
    const ls = storage();
    try { return (ls && ls.getItem('booha_userid')) || ''; } catch (e) { return ''; }
  }
  function key() {
    const uid = userId();
    return uid ? `${BASE}:v1:${uid}` : null;
  }
  function empty() { return { v: 1, news: [], days: {} }; }

  function load() {
    const k = key();
    const ls = storage();
    if (!k || !ls) return empty();
    try {
      const raw = ls.getItem(k);
      const data = Object.assign(empty(), raw ? JSON.parse(raw) : {});
      if (!Array.isArray(data.news)) data.news = [];
      if (!data.days || typeof data.days !== 'object' || Array.isArray(data.days)) data.days = {};
      return data;
    } catch (e) {
      // An unreadable record is not worth blocking practice: start fresh.
      return empty();
    }
  }

  function prune(data) {
    data.news = data.news.slice(0, KEEP_NEWS);
    const days = Object.keys(data.days).sort();
    days.slice(0, Math.max(0, days.length - KEEP_DAYS)).forEach((d) => { delete data.days[d]; });
    if (data.weeks) Object.keys(data.weeks).sort().slice(0, -KEEP_WEEKS).forEach((k) => { delete data.weeks[k]; });
  }

  function write(data) {
    const k = key();
    const ls = storage();
    if (!k || !ls) return false;
    try {
      prune(data);
      ls.setItem(k, JSON.stringify(data));
    } catch (e) {
      return false;
    }
    try {
      if (root.document && typeof root.CustomEvent === 'function') {
        root.document.dispatchEvent(new root.CustomEvent('booha:talkTimeSaved'));
      }
    } catch (e) {}
    return true;
  }

  /* ── Tokyo days and the Sunday-to-Saturday week ── */
  function tokyoDay(now) {
    const d = now ? new Date(now) : new Date();
    const cal = root.CALENDAR;
    if (cal && typeof cal.getTodayKey === 'function') return cal.getTodayKey(d);
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  }
  function week(now) {
    const d = now ? new Date(now) : new Date();
    const cal = root.CALENDAR;
    if (cal && typeof cal.getCurrentCurriculumWeek === 'function') {
      const cw = cal.getCurrentCurriculumWeek(d);
      if (cw && cw.weekStart && cw.weekEnd) return { start: cw.weekStart, end: cw.weekEnd };
    }
    const [y, m, day] = tokyoDay(d).split('-').map(Number);
    const t = new Date(Date.UTC(y, m - 1, day));
    const start = new Date(t.getTime() - t.getUTCDay() * 86400000);
    const end = new Date(start.getTime() + 6 * 86400000);
    const iso = (x) => x.toISOString().slice(0, 10);
    return { start: iso(start), end: iso(end) };
  }

  function dayRecord(data, dayKey) {
    const r = data.days[dayKey] || (data.days[dayKey] = {});
    r.listens = r.listens || 0;
    r.edits = r.edits || 0;
    r.saves = r.saves || 0;
    if (!Array.isArray(r.clips)) r.clips = [];
    return r;
  }
  function isPracticeDay(r) { return !!r && ((r.listens || 0) > 0 || (r.edits || 0) > 0 || (r.rooms || 0) > 0); }

  /* ── The weekly summary in the synced save ── */
  function weekKeyAt(now) {
    try { return root.CALENDAR.getCurrentCurriculumWeek(now ? new Date(now) : new Date()).occurrenceKey || null; } catch (e) { return null; }
  }
  function weekEntry(e) {
    const v = e || {};
    return { d: Array.isArray(v.d) ? v.d.slice() : [], r: Array.isArray(v.r) ? v.r.slice() : [], n: Number(v.n) || 0 };
  }
  // add = { day, room, news }. Goes into this device's own copy (data.weeks,
  // written with the rest of the record), then shareWeek() after that write.
  function addToWeek(data, weekKey, add) {
    if (!weekKey) return;
    if (!data.weeks || typeof data.weeks !== 'object' || Array.isArray(data.weeks)) data.weeks = {};
    const e = data.weeks[weekKey] = weekEntry(data.weeks[weekKey]);
    if (add.day && !e.d.includes(add.day)) e.d.push(add.day);
    if (add.room && !e.r.includes(add.room)) e.r.push(add.room);
    if (add.news) e.n += 1;
  }
  // Adds what this device knows about a week to the synced save. Writes only
  // when something is missing there, so most listens never touch the save.
  // A failed write shows the app's "can't save" banner and never stops the
  // student's own record; the next practice or visit tries again.
  function shareWeek(data, weekKey, newNews) {
    const save = root.BoohaSaveFile;
    if (!weekKey || !save || !key() || !data.weeks || !data.weeks[weekKey]) return;
    try {
      const weeks = save.load().meta.talkWeek;
      const mine = weekEntry(data.weeks[weekKey]), kept = weekEntry(weeks && weeks[weekKey]);
      const next = {
        d: [...new Set(kept.d.concat(mine.d))],
        r: [...new Set(kept.r.concat(mine.r))],
        n: Math.max(mine.n, kept.n + (newNews ? 1 : 0)),
      };
      if (next.d.length > kept.d.length || next.r.length > kept.r.length || next.n !== kept.n) {
        save.patchDeep('meta', 'talkWeek', { [weekKey]: next });
      }
    } catch (e) {}
  }
  // When two devices were used without syncing in between, the online save
  // replaces this device's copy, and its Talk Time days go with it. Once the
  // save has loaded, put back any that are missing.
  function repairWeeks() {
    const data = load();
    Object.keys(data.weeks || {}).forEach((k) => shareWeek(data, k));
  }

  /* ── Recording ── */
  function writeAndShare(data, now, started) {
    const today = weekKeyAt(now);
    addToWeek(data, today, { day: tokyoDay(now) });
    const ok = write(data);
    shareWeek(data, today);
    if (started && started !== today) shareWeek(data, started);
    return ok;
  }
  // A line the student chose to hear, played to its end.
  function recordListen(clipId, now) {
    if (!key()) return false;
    const data = load();
    const r = dayRecord(data, tokyoDay(now));
    r.listens += 1;
    if (clipId && !r.clips.includes(clipId)) {
      r.clips.push(String(clipId));
      if (r.clips.length > KEEP_CLIPS) r.clips.shift();
    }
    return writeAndShare(data, now);
  }
  // A slip picked or unpicked while building their news.
  function recordEdit(now) {
    if (!key()) return false;
    const data = load();
    dayRecord(data, tokyoDay(now)).edits += 1;
    return writeAndShare(data, now);
  }
  // A Talk Time House room finished. weekKey: the week it was started in, so
  // the room belongs to that week and the practice day to today.
  function recordRoom(room, weekKey, now) {
    if (!key() || !room) return false;
    const data = load();
    const r = dayRecord(data, tokyoDay(now));
    r.rooms = (r.rooms || 0) + 1;
    const started = weekKey || weekKeyAt(now);
    addToWeek(data, started, { room: String(room) });
    return writeAndShare(data, now, started);
  }
  // Saves the student's own news. entry = { group, lines: [{ id, text }] }.
  function saveNews(entry, now) {
    if (!key() || !entry || !Array.isArray(entry.lines) || !entry.lines.length) return null;
    const data = load();
    const t = now ? new Date(now) : new Date();
    const dayKey = tokyoDay(t);
    const item = {
      id: `${dayKey}-${t.getTime().toString(36)}`,
      day: dayKey,
      at: t.toISOString(),
      group: String(entry.group || ''),
      lines: entry.lines.map((l) => ({ id: String(l.id), text: String(l.text) })),
    };
    data.news.unshift(item);
    dayRecord(data, dayKey).saves += 1;
    addToWeek(data, weekKeyAt(now), { news: true });
    if (!write(data)) return null;
    shareWeek(data, weekKeyAt(now), true);
    return item;
  }

  /* ── The Talk Time House mailbox ── */
  // weekKey: the calendar's occurrenceKey for the week the news was started in.
  // The mailbox only ever shows this week, so news from a week that is over is
  // ignored: finishing Saturday's news on Sunday must not clear Sunday's letters.
  // entry = { group, lines: [{ id, text }] }.
  function saveRoomNews(room, weekKey, entry) {
    if (!key() || !weekKey || !entry || !Array.isArray(entry.lines) || !entry.lines.length) return false;
    try { if (root.CALENDAR.getCurrentCurriculumWeek().occurrenceKey !== weekKey) return false; } catch (e) {}
    const data = load();
    if (!data.rooms || data.rooms.week !== weekKey || !data.rooms.items) data.rooms = { week: weekKey, items: {} };
    data.rooms.items[room] = { group: String(entry.group || ''), lines: entry.lines.map((l) => ({ id: String(l.id), text: String(l.text) })) };
    return write(data);
  }
  function roomNews(weekKey) {
    const rooms = load().rooms;
    return rooms && rooms.week === weekKey && rooms.items ? rooms.items : {};
  }

  /* ── The weekly tips popup ── */
  function tipsSeenThisWeek(now) { return load().tipsWeek === week(now).start; }
  function markTipsSeen(now) {
    if (!key()) return false;
    const data = load();
    data.tipsWeek = week(now).start;
    return write(data);
  }

  /* ── Reading ── */
  // The two positive signals for the profile: saved news this week, and
  // the number of distinct practice days this week.
  function weekSummary(now) {
    const data = load();
    const w = week(now);
    const inWeek = (d) => typeof d === 'string' && d >= w.start && d <= w.end;
    const saved = data.news.filter((n) => inWeek(n.day));
    const practiceDays = Object.keys(data.days).filter((d) => inWeek(d) && isPracticeDay(data.days[d])).length;
    return { weekStart: w.start, weekEnd: w.end, prepared: saved.length > 0, savedThisWeek: saved.length, practiceDays, latest: saved[0] || null };
  }
  // The full record for the brain ledger, newest first.
  function ledger() {
    const data = load();
    return {
      news: data.news.slice(),
      days: Object.keys(data.days).sort().reverse().map((d) => Object.assign({ day: d }, dayRecord(data, d))),
    };
  }

  root.BoohaTalkTimeStore = Object.freeze({
    key, load, recordListen, recordEdit, recordRoom, saveNews, weekSummary, ledger, isPracticeDay, tipsSeenThisWeek, markTipsSeen, saveRoomNews, roomNews,
    today: tokyoDay, week,
  });
  // booha:ready comes after the online save has loaded.
  if (root.BOOHA_READY) repairWeeks();
  else if (root.document && root.document.addEventListener) root.document.addEventListener('booha:ready', repairWeeks, { once: true });
})(typeof window !== 'undefined' ? window : globalThis);
