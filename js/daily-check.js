
/* ═══════════════════════════════════════════════════════════════════════
   daily-check.js  —  The Booha Adventure  ·  Daily 5-Minute Check-in
   ─────────────────────────────────────────────────────────────────────
   The daily teaching routine. The opening screen asks for it before the
   first adventure entry each day (2026-11-08 decision); a small, honest
   "Skip today" escape exists, and every skip, close or technical failure is
   kept as an event the Adventure Log shows.

   Flow (≈3–4 min, all tap, no typing):
     5 vocab → 5 sentences → 5 questions → 5-item quiz
     (2 listening: hear it, pick the Japanese; 2 reading; 1 older word)
     → today's charm → fade straight to hub.
   Every card: LISTEN (gold sweeps through the English with the voice)
     → YOUR TURN, 3-2-1 → green sweeps while the student says it → NEXT.
   Effects are in js/daily-check-sound.js, the mashing rules in
   js/daily-check-guard.js. The check still works if either is missing.

   Records to  booha_save.meta.checkIn[<todayKey>]  =
       { st:'done'|'skip', pct:<first 0-100|null>, curr, ts:<first ms>,
         retries:[{ pct, curr, ts }, ...], test?:true }
   test:true = the day was cleared by the Daily Test (js/daily-test.js): it is
   a finished day for everything, but moves no cards in the week's deal.
   Flat, dayKey-keyed — the exact shape a future Wix sync will lift as-is.
   Only completions live here ('skip' records are legacy, read-only).

   Everything that is NOT a completion goes to
       booha_save.meta.dailyCheckEvents[<eventId>] =
       { day, type, ts, curr, mode?, detail? }
   type: 'student_skip' | 'closed' | 'load_failure' | 'save_failure'
       | 'test_start' | 'test_miss'   (Daily Test: the try is used / ended).
   A map keyed by unique id (not an array) so syncs merge instead of
   clobbering, and a later completion never erases the history.

   Today's state for the opening screen (todayState):
     'done'    — completed today
     'skipped' — the student confirmed "Skip today" (latest bypass)
     'failed'  — a load or save failure (latest bypass); never "disobedience"
     'missed'  — tried the Daily Test and missed (latest bypass): the Hub is
                 open, the check is still waiting
     'pending' — none of the above. Closing with × does NOT grant entry.
   Streak is COMPUTED at read time (see BoohaDailyCheck.streak); never stored.

   House rules honoured:
     · Day key from CALENDAR (Tokyo) ONLY — never the browser clock.
     · checkIn writes go load → mutate → save.patch('meta', fullMeta).
       save.patch is a SHALLOW Object.assign on meta, so a partial object
       would replace whole maps. Events therefore go through addEvents(),
       which merges into meta.dailyCheckEvents via save.patchDeep.
     · Does NOT dispatch booha:gameEnd — day-record.js would miscount this
       as an adventure game and pollute weekly best-pct. Its own record.
     · textContent for every data string. No innerHTML with card data.
     · One persistent <audio>, src swapped — stays unlocked on iOS after the
       first user gesture (the check-in tap that starts the flow).
   ═══════════════════════════════════════════════════════════════════════ */
window.BoohaDailyCheck = (function () {
  'use strict';

  // Where the app lives, so the check also works from curriculum/<class>/ pages.
  const SELF = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src || '' : '';
  const BASE = /js\/daily-check\.js/.test(SELF) ? SELF.replace(/js\/daily-check\.js.*$/, '') : '';
  const fromBase = url => (/^(?:[a-z]+:|\/)/i.test(url) ? url : BASE + url);

  /* ── Config mirrors deck-core / curriculum-config ────────────────────── */
  const AUDIO_ROOT = window.BOOHA_MEDIA.audioRoot; // js/core/media-config.js
  const AUDIO_FOLDER = { pb: 'pre_boo', br: 'boo_riculum', bc: 'boo_continuum' };
  const MON_CODE = {
    january:'jan', february:'feb', march:'mar', april:'apr', may:'may',
    june:'jun', july:'jul', august:'aug', september:'sep', october:'oct',
    november:'nov', december:'dec'
  };
  const TYPES = ['vocab', 'sentences', 'questions'];
  const PER_STEP = 5;      // items shown per section
  const QUIZ_LEN = 5;      // quiz questions
  const QUIZ_CHOICES = 4;  // options per quiz question
  const SPACED_REVIEW_MIN_WEEKS = 3;
  const SPACED_REVIEW_MAX_WEEKS = 8;

  /* ── Seeded RNG (mulberry32 over a string hash) — same as juku-engine ─── */
  function hashStr(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return h >>> 0;
  }
  function rng(seedStr) {
    let a = hashStr(seedStr) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function seededShuffle(arr, seedStr) {
    const r = rng(seedStr);
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /* ── Save layer ──────────────────────────────────────────────────────── */
  function todayKey() {
    if (!window.CALENDAR || !CALENDAR.getTodayKey) return null;
    return CALENDAR.getTodayKey();
  }
  function _meta() {
    const save = window.BoohaSaveFile.load();
    const meta = save.meta || {};
    meta.checkIn = meta.checkIn || {};
    return meta;
  }
  /* ── Event log (skips, closes, technical failures) ────────────────────── */
  const EVENT_TYPES = ['student_skip', 'closed', 'load_failure', 'save_failure', 'test_start', 'test_miss'];
  // Events that let the student through the opening for the rest of the day.
  const BYPASS_STATE = { student_skip: 'skipped', load_failure: 'failed', save_failure: 'failed', test_miss: 'missed' };
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);

  // Tab-session mirror: the opening honours a bypass in this tab even when
  // the save itself failed (that is exactly when save_failure is recorded).
  function mirrorKey(day) {
    let uid = '';
    try { uid = localStorage.getItem('booha_userid') || ''; } catch (_) {}
    return 'booha_dc_events:' + uid + ':' + day;
  }
  function mirrorRead(day) {
    try {
      const v = JSON.parse(sessionStorage.getItem(mirrorKey(day)) || '{}');
      return isObj(v) ? v : {};
    } catch (_) { return {}; }
  }
  function mirrorAdd(id, ev) {
    try {
      const m = mirrorRead(ev.day);
      m[id] = ev;
      sessionStorage.setItem(mirrorKey(ev.day), JSON.stringify(m));
    } catch (_) {}
  }
  function savedEvents() {
    try {
      const meta = window.BoohaSaveFile.load().meta || {};
      return isObj(meta.dailyCheckEvents) ? meta.dailyCheckEvents : {};
    } catch (_) { return {}; }
  }
  /* Every event, optionally for one day, oldest first, each with its id. */
  function events(dayKey) {
    const all = Object.assign({}, savedEvents());
    if (dayKey) Object.assign(all, mirrorRead(dayKey));
    return Object.keys(all)
      .map(id => Object.assign({ id }, all[id]))
      .filter(ev => isObj(ev) && EVENT_TYPES.includes(ev.type) && typeof ev.day === 'string' &&
        (!dayKey || ev.day === dayKey))
      .sort((a, b) => (Number(a.ts) || 0) - (Number(b.ts) || 0));
  }
  /* Merge events into meta.dailyCheckEvents without touching the rest.
     BoohaSaveFile.patch() is shallow (Object.assign on meta): passing
     { dailyCheckEvents: { id: ev } } would REPLACE the whole map and erase
     every earlier event. patchDeep merges one level down; the fallback
     merges by hand and writes the full meta back. */
  function addEvents(map) {
    const SF = window.BoohaSaveFile;
    if (typeof SF.patchDeep === 'function') return !!SF.patchDeep('meta', 'dailyCheckEvents', map);
    const meta = SF.load().meta || {};
    meta.dailyCheckEvents = Object.assign({}, isObj(meta.dailyCheckEvents) ? meta.dailyCheckEvents : {}, map);
    return !!SF.patch('meta', meta);
  }

  function recordEvent(type, curr, extra) {
    if (!EVENT_TYPES.includes(type)) return null;
    // extra.day: the Daily Test keeps the day it was opened, past midnight.
    const day = (extra && extra.day) || todayKey();
    if (!day) { console.error('[DailyCheck] CALENDAR missing — event not recorded.'); return null; }
    const ts = Date.now();
    const id = day + '_' + ts.toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    const ev = { day, type, ts, curr: curr || null };
    if (extra && extra.mode) ev.mode = extra.mode;
    if (extra && isObj(extra.detail)) ev.detail = extra.detail;
    mirrorAdd(id, ev);
    // Never write before identity + cloud restore: on a borrowed device that
    // would land in the previous student's save. The mirror still covers it.
    let saved = false;
    if (window.BOOHA_READY) {
      try { saved = addEvents({ [id]: ev }); } catch (_) {}
      if (saved && window.BoohaSync) {
        try { BoohaSync.checkpoint('adventure'); } catch (e) {}
      }
    }
    document.dispatchEvent(new CustomEvent('booha:dailyCheckEvent', { detail: { id, day, type, saved } }));
    return id;
  }
  // Events recorded before identity was ready live only in the tab mirror;
  // copy them into the save once it is safe, so the Adventure Log has them.
  // Yesterday's too: a save can fail just before midnight.
  function flushMirror() {
    const day = todayKey();
    if (!day || !window.BOOHA_READY) return;
    const saved = savedEvents();
    const missing = {};
    const before = new Date(day + 'T00:00:00Z');
    before.setUTCDate(before.getUTCDate() - 1);
    const mirror = Object.assign(mirrorRead(before.toISOString().slice(0, 10)), mirrorRead(day));
    Object.keys(mirror).forEach(id => { if (!saved[id] && isObj(mirror[id])) missing[id] = mirror[id]; });
    if (!Object.keys(missing).length) return;
    try {
      if (addEvents(missing) && window.BoohaSync) {
        try { BoohaSync.checkpoint('adventure'); } catch (e) {}
      }
    } catch (_) {}
  }
  if (window.BOOHA_READY) setTimeout(flushMirror, 0);
  else if (typeof document.addEventListener === 'function') {
    document.addEventListener('booha:ready', flushMirror, { once: true });
  }

  function todayState() {
    const day = todayKey();
    if (!day) return 'pending';
    if (isDoneToday()) return 'done';
    const bypass = events(day).filter(ev => BYPASS_STATE[ev.type]);
    if (bypass.length) return BYPASS_STATE[bypass[bypass.length - 1].type];
    // Legacy: before 2026-11-08 "Enter anyway" wrote checkIn[day].st = 'skip'.
    const rec = recordFor(day);
    return rec && rec.st === 'skip' ? 'skipped' : 'pending';
  }

  function recordFor(dayKey) {
    return _meta().checkIn[dayKey] || null;
  }
  function isDoneToday() {
    const k = todayKey();
    const r = k && recordFor(k);
    return !!(r && r.st === 'done');
  }
  function summarizeRecord(rec) {
    const retries = rec && Array.isArray(rec.retries) ? rec.retries : [];
    const done = !!(rec && rec.st === 'done');
    const first = done && typeof rec.pct === 'number' ? rec.pct : null;
    const comparable = done ? retries.filter(r =>
      r && typeof r.pct === 'number' &&
      (!rec.curr || !r.curr || r.curr === rec.curr)
    ) : [];
    return {
      done,
      first,
      best: first == null ? null : Math.max(first, ...comparable.map(r => r.pct)),
      attempts: done ? 1 + retries.length : 0,
      hasRetakes: done && retries.length > 0,
      curr: rec && rec.curr ? rec.curr : null
    };
  }
  function todaySummary() {
    const key = todayKey();
    const rec = key ? recordFor(key) : null;
    return Object.assign({ key, st: rec ? rec.st : null, state: todayState() }, summarizeRecord(rec));
  }
  /* The day a finished check is saved under: today, except when the check was
     opened in an earlier week (started Saturday, finished after midnight).
     It showed last week's cards, so it is saved as the day it was opened and
     the new week's deal starts clean on the student's next check. */
  function saveDay(content) {
    if (!content || !content.day || !content.week) return todayKey();
    return CALENDAR.getCurrentCurriculumWeek().weekStart === content.week.weekStart
      ? todayKey() : content.day;
  }
  function write(st, pct, curr, day, isTest) {
    const k = day || todayKey();
    if (!k) {
      console.error('[DailyCheck] CALENDAR missing — not recorded.');
      return false;
    }
    const meta = _meta();
    const existing = meta.checkIn[k] || null;
    const now = Date.now();
    const score = typeof pct === 'number' ? pct : null;

    // A skip must never downgrade a day already completed (protects the streak).
    if (st === 'skip' && existing && existing.st === 'done') return true;

    if (st === 'done' && existing && existing.st === 'done') {
      // First-attempt pct/ts/curr are immutable. Every later completion is a
      // retake, so completion count and streak still advance only once.
      const retries = Array.isArray(existing.retries) ? existing.retries.slice() : [];
      retries.push(Object.assign({ pct: score, curr: curr || null, ts: now }, isTest ? { test: true } : null));
      meta.checkIn[k] = Object.assign({}, existing, { retries });
    } else {
      // A prior "skip" means "later," not an attempt; the first completion
      // replaces it and establishes the permanent first-attempt evidence.
      meta.checkIn[k] = {
        st,
        pct: score,
        curr: curr || null,
        ts: now,
        retries: []
      };
      if (isTest) meta.checkIn[k].test = true;
    }

    const ok = window.BoohaSaveFile.patch('meta', meta);
    if (!ok) return false;
    document.dispatchEvent(new CustomEvent('booha:checkIn', { detail: { day: k, st, pct } }));
    if (window.BoohaSync) {
      try { BoohaSync.checkpoint('adventure'); } catch (e) {
        console.warn('[DailyCheck] Cloud checkpoint will retry later:', e);
      }
    }
    return true;
  }

  /* The streak, labelled the same way everywhere (Daily Check result and the
     opening stamp). Seasons show it as candy or gifts, but always say it is
     the check-in streak, so "ギフト 1個" never reads as an awarded item. */
  function streakLabel(n, season) {
    const count = Math.max(0, Number(n) || 0);
    const s = season === undefined
      ? (typeof document !== 'undefined' && document.documentElement ? document.documentElement.dataset.season : '')
      : season;
    if (s === 'halloween') return `チェックれんぞく · キャンディ ${count}個`;
    if (s === 'christmas') return `チェックれんぞく · ギフト ${count}個`;
    return `チェックれんぞく ✓ ${count}日`;
  }

  /* Consecutive completed check-ins, ending today or yesterday. */
  function streak() {
    const meta = _meta();
    const log = meta.checkIn || {};
    const today = todayKey();
    if (!today) return 0;
    const dayBefore = (key) => {
      const d = new Date(key + 'T00:00:00Z');
      d.setUTCDate(d.getUTCDate() - 1);
      return d.toISOString().slice(0, 10);
    };
    let cursor = log[today] && log[today].st === 'done'
      ? today : dayBefore(today);
    let n = 0;
    for (;;) {
      if (log[cursor] && log[cursor].st === 'done') {
        n++;
        cursor = dayBefore(cursor);
      }
      else break;
    }
    return n;
  }

  /* ── Curriculum resolution ───────────────────────────────────────────── */
  // The saved curriculum is canonical; the local key remains a compatibility
  // mirror for older pages and is managed by BoohaCurriculum.
  // The student's class. Pages without curriculum.js (the Adventure Log)
  // read the same mirror it writes, so the picker opens preselected there too.
  function knownCurr() {
    try {
      const curr = window.BoohaCurriculum?.get?.() || localStorage.getItem('booha_last_curr');
      return ['pb', 'br', 'bc'].includes(curr) ? curr : null;
    } catch (_) {
      return null;
    }
  }

  /* ── Content load ────────────────────────────────────────────────────── */
  function weekInfo() {
    const cw = CALENDAR.getCurrentCurriculumWeek();
    const wk = Math.min(cw.weekNumber || 1, 4);       // week 5 clamps to 4
    return {
      monthSlug: cw.monthSlug,
      weekNumber: wk,
      weekId: cw.weekId,
      weekStart: cw.weekStart,
      // Tells a repeated fifth week apart from the Week 4 it repeats.
      occurrenceKey: cw.occurrenceKey || `${cw.weekStart}|${cw.weekId}`
    };
  }
  function weekInfoWeeksAgo(current, weeksAgo) {
    const start = new Date(current.weekStart + 'T12:00:00Z');
    start.setUTCDate(start.getUTCDate() - weeksAgo * 7);
    const cw = CALENDAR.getCurrentCurriculumWeek(start);
    const wk = Math.min(cw.weekNumber || 1, 4);
    return { monthSlug: cw.monthSlug, weekNumber: wk, weekId: cw.weekId };
  }
  function sliceForWeek(cards, wk) {
    const lo = (wk - 1) * 15 + 1, hi = wk * 15;
    return (cards || []).filter(c => c.n >= lo && c.n <= hi);
  }
  function audioUrl(curr, type, mp3, monCode) {
    return `${AUDIO_ROOT}/${monCode}/${AUDIO_FOLDER[curr]}/${type}/${mp3}`;
  }
  async function loadSpacedReview(curr, currentWeek) {
    try {
      const weeksAgo = SPACED_REVIEW_MIN_WEEKS + Math.floor(
        rng(`${todayKey()}|${curr}|spaced-week`)() *
        (SPACED_REVIEW_MAX_WEEKS - SPACED_REVIEW_MIN_WEEKS + 1)
      );
      const week = weekInfoWeeksAgo(currentWeek, weeksAgo);
      const url = `${BASE}content/${curr}/${week.monthSlug}/vocab.json`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`spaced vocab ${res.status}`);
      const data = await res.json();
      const cards = sliceForWeek(data.cards, week.weekNumber);
      if (cards.length < QUIZ_CHOICES) return null;
      const item = seededShuffle(cards, `${todayKey()}|${curr}|spaced-item`)[0];
      return { item, cards, week, weeksAgo };
    } catch (err) {
      console.warn('[DailyCheck] spaced review unavailable:', err.message);
      return null;
    }
  }
  async function loadContent(curr) {
    const day = todayKey();                           // the day this check was opened
    const wi = weekInfo();
    const spacedReviewPromise = loadSpacedReview(curr, wi);
    const monCode = MON_CODE[wi.monthSlug] || 'jan';
    // These files are independent. Loading them in parallel changes the wait
    // from three network round trips to the slowest one, which matters on
    // classroom Wi-Fi and older tablets.
    const entries = await Promise.all(TYPES.map(async type => {
      const url = `${BASE}content/${curr}/${wi.monthSlug}/${type}.json`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${type} ${res.status}`);
      const data = await res.json();
      return [type, sliceForWeek(data.cards, wi.weekNumber)];
    }));
    const out = {};
    entries.forEach(entry => { out[entry[0]] = entry[1]; });
    const spacedReview = await spacedReviewPromise;
    return { curr, day, monCode, week: wi, sets: out, spacedReview };
  }

  /* ── The week's deal (Dec 2026) ─────────────────────────────────────────
     Each class's 15 cards of a type are dealt like a deck: the first check of
     the week shows five, the second five new ones, the third the last five.
     Then a fresh shuffle is dealt the same way. So any three finished checks
     cover all 15, whichever days they fall on. The shuffle is the same for the
     whole class; how far a student is through it is their own.

     dealPosition = dates this week, strictly before today, with a finished
     check in this class. Today never counts, so a retake shows the same cards.
     Retakes are read too: a second class finished on the same date (an old
     tab, a second device) is stored there, and each date counts once a class.
     A Daily Test pass shows no cards, so it never counts; a normal check done
     for practice after it is stored as a retake, and does. */
  function finishedClassOn(rec, curr) {
    if (!isObj(rec) || rec.st !== 'done') return false;
    const same = r => isObj(r) && !r.test && (!r.curr || r.curr === curr);
    return same(rec) || (Array.isArray(rec.retries) && rec.retries.some(same));
  }
  function dealPosition(curr, weekStart, today) {
    const log = _meta().checkIn;
    return Object.keys(log).filter(day =>
      day >= weekStart && day < today && finishedClassOn(log[day], curr)).length;
  }
  function dealCards(cards, position, seed) {
    const hands = Math.max(1, Math.ceil(cards.length / PER_STEP));
    const deck = seededShuffle(cards, seed + '|round' + Math.floor(position / hands));
    const start = (position % hands) * PER_STEP;
    const hand = deck.slice(start, start + PER_STEP);
    // A week with fewer than 15 cards: fill the last hand from the top.
    return hand.concat(deck.slice(0, Math.min(start, PER_STEP - hand.length)));
  }

  /* One question. `shownJp` is the Japanese this class sees. Null when the week
     has too few different answers to choose from. */
  function shownJpFor(curr) {
    const key = curr === 'pb' ? 'hira' : 'jp';
    return c => c[key] || c.jp || c.en;
  }
  function makeQuizItem(curr, item, sameType, type, seed) {
    const shownJp = shownJpFor(curr);
    const jpKey = c => String(shownJp(c) || '').replace(/\s+/g, '');
    const used = new Set([jpKey(item)]);
    const distractors = seededShuffle(
      sameType.filter(c => c.n !== item.n), seed + '|d'
    ).filter(c => {
      const key = jpKey(c);
      if (used.has(key)) return false;
      used.add(key);
      return true;
    }).slice(0, QUIZ_CHOICES - 1);
    if (distractors.length < QUIZ_CHOICES - 1) return null;
    const choices = seededShuffle(
      [item, ...distractors], seed + '|c'
    ).map(c => ({ n: c.n, label: c.en, jp: shownJp(c) }));
    return {
      type,
      mode: 'read',
      prompt: shownJp(item), // Japanese shown
      en: item.en,
      mp3: item.mp3,
      answerN: item.n,
      choices,
    };
  }

  /* Build the day's picks: 5 of each type + a 5-item MIXED quiz drawn from
     those same 15 (so students are tested on exactly what they just reviewed).
     Two are listening: hear the English, pick the Japanese (one word, and one
     sentence or question). The rest are reading, Japanese → English: prompt =
     hira (PB) / jp (BR·BC), the four choices are English. Every item carries
     both, so a listening one whose clip fails becomes reading. Distractors are drawn from the SAME type's week pool
     — a one-word vocab answer never sits beside full-sentence distractors,
     which would give the answer away by length. Two cards that show the same
     Japanese (city / town = まち) are never offered together: both would be right.
     Cards come from the week's deal above; the quiz seed = todayKey + curr, so
     a retake on the same day is the same check. */
  function buildDay(content) {
    const today = content.day || todayKey();
    const seedBase = today + '|' + content.curr;
    const promptKey = content.curr === 'pb' ? 'hira' : 'jp';
    const position = dealPosition(content.curr, content.week.weekStart, today);

    // 5 of each type, tagged with their source type for the quiz + audio path.
    const pick = {};
    const pool = [];
    for (const type of TYPES) {
      const chosen = dealCards(content.sets[type], position,
        [content.week.occurrenceKey, content.curr, type].join('|'))
        .map(c => ({ ...c, _type: type }));
      pick[type] = chosen;
      pool.push(...chosen);
    }

    // Quiz: 5 mixed items sampled from the 15 the student just saw.
    const quizItem = item => makeQuizItem(content.curr, item, content.sets[item._type], item._type,
      seedBase + '|quiz|' + item._type + item.n);
    const mixed = seededShuffle(pool, seedBase + '|quiz');
    const heard = [
      mixed.find(c => c._type === 'vocab' && c.mp3),
      mixed.find(c => c._type !== 'vocab' && c.mp3)
    ].filter(Boolean);
    const listening = heard.map(quizItem).filter(Boolean);
    listening.forEach(q => { q.mode = 'listen'; });
    const reading = mixed.filter(c => !heard.includes(c))
      .slice(0, QUIZ_LEN - listening.length).map(quizItem);

    // Keep study time fixed: one reading slot revisits an older vocabulary
    // word instead of adding another card to the three review sections.
    if (content.spacedReview) {
      const review = content.spacedReview;
      const spaced = makeQuizItem(content.curr, review.item, review.cards, 'vocab',
        seedBase + '|spaced|' + review.item.n);
      if (spaced) {
        spaced.isSpacedReview = true;
        spaced.reviewWeeksAgo = review.weeksAgo;
        reading[reading.length - 1] = spaced;
      }
    }
    const quizItems = seededShuffle(listening.concat(reading), seedBase + '|order');

    return { picks: pick, quiz: quizItems, promptKey };
  }

  /* ═══════════════════════════════════════════════════════════════════════
     RUNNER (UI)  —  self-contained full-screen overlay.
     Reaches into NOTHING in index.html; talks back only through callbacks:
        run({ curr, mode, onDone(pct), onCancel() })
     index.html decides what those do (fade to hub / play the intro video).
     ═══════════════════════════════════════════════════════════════════════ */

  const CURR_TILES = [
    { id: 'pb', name: 'Pre-Boo',      jp: 'プレブー',            hue: 315 },
    { id: 'br', name: 'Boo-riculum',  jp: 'ブーリキュラム',       hue: 190 },
    { id: 'bc', name: 'Boo-Continuum', jp: 'ブーコンティニュアム', hue: 120 }
  ];
  let styleInjected = false;

  /* ── The card (Dec 2026) ────────────────────────────────────────────────
     Three steps, and Next is not on the screen until the third:
       listen  gold sweeps through the English with the voice in the recording
               (not the silence around it: see voiceSpan)
       count   "YOUR TURN" pops and counts 3-2-1
       say     green sweeps through it, longer than the voice (SAY_TIME)
       ready   Listen and Next appear
     Tapping early shows "TOO FAST!"; keep going and Booha gets angry: effects
     off, a short wait, and the same five cards again.
     If a clip fails, gold sweeps at reading speed, so nobody is ever stuck,
     and early taps on that card are not counted. */
  const GATE_CAP_MS = 12000;         // never wait longer than this for 'ended'
  const NO_SOUND_MS = 6000;          // a clip that hasn't started by now is read instead
  const POP_MS = 250;                // YOUR TURN lands, then the count starts
  const COUNT_MS = 350;              // each of 3, 2, 1
  // YOUR TURN: the length of the voice × stretch, never shorter than min.
  const SAY_TIME = {
    vocab:     { stretch: 1.8, min: 2000 },
    sentences: { stretch: 1.4, min: 2500 },
    questions: { stretch: 1.4, min: 2500 }
  };
  const SAY_MAX_MS = 14000;
  const WARN_MS = 1300;
  const ANGRY_MS = 5000;             // how long Booha stays on the screen
  const ANSWER_LOCK_MS = 1500;       // reading answers open after this
  const TAP_GRACE_MS = 450;          // laggy double-taps right after a change are ignored
  const PLAY_START_MS = 2500;        // a ▶ tap with no sound yet may be tried again after this
  const PLAY_REST_MS = 1500;         // ▶ rests this long after each clip
  const PLAY_REST_ANGRY_MS = 3000;   // ... and this long while Booha is angry
  const LISTEN_STALL_MS = 8000;      // a listening clip with no progress this long becomes reading
  const SILENT_WAV = 'data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
  const POP_CSS = `
    @font-face{font-family:BoohaCheckTitle;font-weight:600;font-display:swap;src:url('${BASE}assets/fonts/cinzel-600.woff2') format('woff2');}
    @font-face{font-family:BoohaCheckTitle;font-weight:900;font-display:swap;src:url('${BASE}assets/fonts/cinzel-900.woff2') format('woff2');}
    .dc-root{--gold:#ffc45c;--green:#6ff0c0;--cream:#f3e3b8;
      --title:BoohaCheckTitle,Georgia,'Hiragino Mincho ProN','Yu Mincho',serif;}
    .dc-bar{position:absolute;left:68px;right:14px;top:calc(14px + var(--safe-top,0px));display:flex;
      justify-content:space-between;max-width:980px;margin:0 auto;}
    .dc-bar.one{right:68px;justify-content:center;}
    .dc-bar .grp{display:flex;flex-direction:column;align-items:center;gap:5px;}
    .dc-bar .nm{font:600 clamp(.68rem,1.5vw,1rem)/1 var(--title);color:var(--cream);}
    .dc-bar .nm{white-space:nowrap;}
    .dc-bar .grp.on .nm{color:var(--gold);font-weight:900;transform:scale(1.15);}
    .dc-bar .nm span{display:inline-block;}
    /* A new part starts: its name at the top dances, letter by letter. */
    .dc-bar .nm.dance span{animation:dcDance .62s cubic-bezier(.3,1.4,.5,1) both;animation-delay:calc(var(--i)*45ms);}
    @keyframes dcDance{0%,100%{transform:none}30%{transform:translateY(-.2em) rotate(-10deg) scale(1.4);color:#fff}
      55%{transform:translateY(.12em) rotate(8deg) scale(.92)}78%{transform:translateY(-.16em) rotate(-4deg) scale(1.1)}}
    .dc-bar .row{display:flex;gap:clamp(3px,.6vw,7px);}
    .dc-dot{width:clamp(8px,1.5vw,16px);height:clamp(8px,1.5vw,16px);border-radius:50%;background:rgba(255,255,255,.25);}
    .dc-dot.done{background:var(--gold);}
    .dc-dot.on{background:#fff;}
    .dc-quiet{position:absolute;right:14px;top:calc(62px + var(--safe-top,0px));padding:7px 14px;border-radius:12px;
      background:#7a1d12;border:2px solid #ff8a6a;font-weight:800;font-size:.86rem;line-height:1.3;}
    .dc-head{margin:0;font:900 clamp(1.9rem,5.4vmin + .6rem,3.9rem)/1.1 var(--title);color:var(--cream);
      text-shadow:0 3px 0 #1a120a,0 6px 14px #000;}
    .dc-head.green{color:var(--green);} .dc-head.red{color:#ff9a7a;}
    .dc-head.pop{animation:dcPop .42s cubic-bezier(.3,1.9,.5,1) both;}
    @keyframes dcPop{0%{opacity:0;transform:scale(.35)}60%{opacity:1;transform:scale(1.16)}100%{transform:scale(1)}}
    .dc-under{height:3.6rem;display:flex;align-items:center;justify-content:center;font-weight:800;
      font-size:clamp(1rem,2.6vmin + .35rem,1.5rem);color:#f6ecd4;text-shadow:0 2px 6px #000;}
    .dc-three{font:900 3.3rem/1 var(--title);color:var(--green);animation:dcThree .35s ease-out both;}
    @keyframes dcThree{0%{opacity:0;transform:scale(1.9)}35%{opacity:1;transform:scale(1)}75%{opacity:1}100%{opacity:.15;transform:scale(.8)}}
    .dc-card{position:relative;width:min(94vw,1060px);min-height:min(40vh,330px);display:flex;flex-direction:column;
      align-items:center;justify-content:center;padding:8px 4px;animation:dcCardIn .3s ease-out both;}
    @keyframes dcCardIn{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
    .dc-card .dc-en.big{font-weight:800;line-height:1.24;color:#fff;margin:0;text-wrap:balance;
      filter:drop-shadow(0 3px 8px rgba(0,0,0,.9));}
    .dc-en.s1{font-size:clamp(2.7rem,min(12vw,17vh),6.6rem);}
    .dc-en.s2{font-size:clamp(2.1rem,min(8vw,14vh),5.2rem);}
    .dc-en.s3{font-size:clamp(1.75rem,min(6.4vw,11vh),4.1rem);}
    .dc-en.s4{font-size:clamp(1.45rem,min(4.6vw,8.4vh),3rem);}
    /* The sweep: each word is painted half in one colour, half in the other,
       and the paint slides across it. */
    .dc-en .dc-w{display:inline-block;padding:0 .04em .06em;
      --over:var(--gold);--under:#fff;
      background-image:linear-gradient(90deg,var(--over) 50%,var(--under) 50%);
      background-size:200% 100%;background-position:100% 0;background-repeat:no-repeat;
      -webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent;}
    .dc-en.turn .dc-w{--over:var(--green);--under:var(--gold);}
    .dc-en .dc-w.lit{background-position:0 0;}
    .dc-card .dc-en.big + .dc-jp{font-size:clamp(1rem,2.5vmin + .3rem,1.8rem);font-weight:600;color:#efe5cd;margin:12px 0 0;
      text-shadow:0 2px 8px #000;}
    .dc-acts{display:flex;gap:16px;align-items:stretch;justify-content:center;width:min(92vw,680px);height:112px;margin-top:10px;}
    .dc-acts .dc-btn{margin:0;flex:1;padding:6px 18px;font-size:clamp(1.5rem,3vw,2.2rem);animation:dcPop .34s cubic-bezier(.3,1.6,.5,1) both;}
    .dc-btn small,.dc-audio small{display:block;margin-top:3px;font:800 1rem/1.2 inherit;font-family:inherit;}
    .dc-audio.wide{margin:0;width:clamp(116px,26vw,200px);height:auto;border-radius:16px;font:900 1.35rem/1.15 var(--title);
      animation:dcPop .34s cubic-bezier(.3,1.6,.5,1) both;}
    .dc-audio.nudge{animation:dcNudge 1.2s ease-in-out infinite;}
    @keyframes dcNudge{0%,100%{transform:scale(1)}50%{transform:scale(1.12)}}
    .dc-angry{display:flex;flex-direction:column;align-items:center;}
    html .dc-root.dc-root.angry{background:linear-gradient(rgba(38,4,6,.86),rgba(20,2,4,.95)),#1a0305;}
    .dc-angry .dc-ghost{width:min(38vmin,250px);height:min(38vmin,250px);animation:dcRage .16s linear 8 both;
      filter:saturate(.75) drop-shadow(0 0 30px rgba(255,60,30,.75));}
    @keyframes dcRage{0%,100%{transform:translate(0,0) rotate(0)}25%{transform:translate(-7px,3px) rotate(-3deg)}75%{transform:translate(7px,-3px) rotate(3deg)}}
    .dc-angry .dc-head{color:#ff8a6a;font-size:clamp(2.3rem,9vmin,5rem);margin-top:10px;}
    .dc-angry p{margin:10px 0 0;font-weight:800;font-size:clamp(1rem,2.6vmin + .3rem,1.5rem);line-height:1.5;}
    .dc-wait{position:relative;overflow:hidden;width:min(80vw,380px);height:84px;margin-top:24px;border-radius:16px;
      border:3px solid #ff8a6a;background:rgba(30,8,8,.88);display:grid;place-items:center;font:900 1.6rem/1.1 var(--title);}
    .dc-wait i{position:absolute;inset:0;background:#8b2a1c;transform-origin:left;animation:dcWait ${ANGRY_MS}ms linear both;}
    @keyframes dcWait{from{transform:scaleX(0)}to{transform:scaleX(1)}}
    .dc-wait b{position:relative;}
    .dc-wait small{display:block;font:800 1rem/1.3 inherit;font-family:inherit;}
    .dc-choice{transition:transform .1s,background .2s,border-color .2s,opacity .2s;}
    .dc-choice.locked{opacity:.45;border-color:#6b6555;}
    .dc-cue{font-weight:800;font-size:1.15rem;line-height:1.4;}
    .dc-cue small{display:block;font-size:.86rem;font-weight:700;color:var(--muted,rgba(255,255,255,.75));}
    .dc-quiz .dc-card{min-height:min(17vh,130px);}
    .dc-quiz .dc-jp{font-size:clamp(1.35rem,3.4vmin + .5rem,2.6rem);color:#fff;margin:0;text-shadow:0 3px 10px #000;}
    .dc-listen .dc-audio{width:84px;height:84px;font-size:2rem;margin-top:8px;}
    .dc-listen .dc-en{font-size:clamp(1.4rem,3.4vmin + .5rem,2.4rem);font-weight:800;color:#fff;text-shadow:0 3px 10px #000;}
    .dc-choice.right{animation:dcRight .5s cubic-bezier(.3,1.8,.5,1) both;}
    .dc-choice.wrong{animation:dcShake .4s ease both;}
    @keyframes dcRight{0%{transform:scale(1)}45%{transform:scale(1.04)}100%{transform:scale(1)}}
    @keyframes dcShake{0%,100%{transform:none}20%{transform:translateX(-8px)}40%{transform:translateX(7px)}
      60%{transform:translateX(-5px)}80%{transform:translateX(3px)}}
    .dc-plus{position:absolute;z-index:3;pointer-events:none;font-weight:900;font-size:1.7rem;color:var(--gold);
      text-shadow:0 2px 0 #3a2408;animation:dcPlus .8s ease-out both;}
    @keyframes dcPlus{0%{opacity:0;transform:translate(-50%,0) scale(.5)}25%{opacity:1;transform:translate(-50%,-14px) scale(1.25)}
      100%{opacity:0;transform:translate(-50%,-60px) scale(1)}}
    .dc-charm{height:min(34vh,290px);width:auto;filter:drop-shadow(0 0 30px rgba(255,196,64,.95));}
    .dc-result-score.slam{animation:dcSlam .6s cubic-bezier(.3,1.5,.5,1) both;}
    @keyframes dcSlam{0%{opacity:0;transform:scale(3.2) rotate(-8deg)}55%{opacity:1;transform:scale(.88) rotate(2deg)}
      75%{transform:scale(1.08)}100%{transform:scale(1)}}
    .dc-perfect{font:900 1.5rem/1.2 var(--title);color:var(--gold);margin-top:4px;
      text-shadow:0 0 16px rgba(255,210,80,.8);animation:dcSlam .6s cubic-bezier(.3,1.5,.5,1) .35s both;}
    .dc-ghost.hop,.dc-charm.hop{animation:dcHop .7s cubic-bezier(.3,1.6,.5,1) 2;}
    @keyframes dcHop{0%,100%{transform:translateY(0) scale(1)}40%{transform:translateY(-34px) scale(1.08,.94)}
      70%{transform:translateY(0) scale(1.1,.88)}}
    @media (orientation:landscape) and (max-height:600px){
      .dc-bar .grp{flex-direction:row;} .dc-bar .grp.on .nm{transform:none;} .dc-quiet{top:calc(40px + var(--safe-top,0px));}
      .dc-under{height:2.1rem;} .dc-three{font-size:2rem;}
      .dc-head{font-size:1.7rem;margin-top:16px;} .dc-angry .dc-head{font-size:2rem;}
      .dc-card{min-height:34vh;} .dc-quiz .dc-card{min-height:0;}
      .dc-acts{height:66px;} .dc-acts .dc-btn{font-size:1.4rem;} .dc-audio.wide{font-size:1.1rem;}
      .dc-angry .dc-ghost{width:80px;height:80px;} .dc-wait{height:58px;margin-top:10px;font-size:1.2rem;} .dc-angry p{margin-top:3px;}
      .dc-listen .dc-audio{width:54px;height:54px;font-size:1.4rem;margin-top:0;}
      .dc-quiz .dc-choices{display:grid;grid-template-columns:1fr 1fr;width:min(94vw,820px);}
      .dc-charm{height:26vh;}
    }
    @media (prefers-reduced-motion: reduce){
      .dc-card,.dc-head.pop,.dc-three,.dc-acts .dc-btn,.dc-audio.wide,.dc-audio.nudge,.dc-angry .dc-ghost,
      .dc-bar .nm.dance span,.dc-choice.right,.dc-choice.wrong,.dc-plus,.dc-result-score.slam,.dc-perfect,.dc-ghost.hop,.dc-charm.hop{animation:none;}
    }`;

  function reducedMotion() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
    catch (e) { return false; }
  }

  // Effects live in js/daily-check-sound.js; without it the check is just quiet.
  const sfxWake = () => { window.DailyCheckSound?.wake(); };
  const sfx = (name, value) => { window.DailyCheckSound?.play(name, value); };

  function injectStyles() {
    if (styleInjected) return;
    styleInjected = true;
    const css = `
    .dc-root{position:fixed;inset:0;z-index:10000;display:flex;flex-direction:column;
      align-items:center;justify-content:flex-start;padding:calc(18px + var(--safe-top,0px)) 18px
      calc(18px + var(--safe-bottom,0px));background:linear-gradient(rgba(5,7,16,.70),rgba(5,7,16,.82)),var(--bg,#000)
      var(--seasonal-background-1, url('${BASE}assets/img/background-1.webp')) center/cover no-repeat;color:var(--text,#fff);
      font-family:inherit;text-align:center;overflow-x:hidden;overflow-y:auto;
      -webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;
      -webkit-tap-highlight-color:transparent;}
    .dc-root *{box-sizing:border-box;}
    .dc-root::before,.dc-root::after{content:'';flex:1 0 18px;}
    .dc-root>*{flex-shrink:0;}
    .dc-root button{touch-action:manipulation;-webkit-user-select:none;user-select:none;}
    .dc-ghost{width:132px;height:132px;object-fit:contain;
      filter:drop-shadow(0 8px 24px rgba(255,59,189,.45));animation:dcFloat 3.4s ease-in-out infinite;}
    @keyframes dcFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-12px)}}
    .dc-title{font:900 clamp(1.7rem,6vmin,3rem)/1.2 var(--title);color:var(--cream);margin:14px 0 4px;text-shadow:0 3px 0 #1a120a,0 6px 14px #000;}
    .dc-sub{color:var(--muted,rgba(255,255,255,.7));font-size:.95rem;margin-bottom:18px;}
    .dc-jp{font-size:1.7rem;font-weight:700;line-height:1.4;margin-bottom:10px;word-break:keep-all;overflow-wrap:anywhere;line-break:strict;text-wrap:pretty;}
    .dc-en{font-size:1.05rem;color:var(--muted,rgba(255,255,255,.75));line-height:1.4;
      min-height:1.4em;transition:opacity .2s;}
    .dc-en.hidden{opacity:0;}
    .dc-audio{margin-top:16px;width:60px;height:60px;border-radius:50%;
      border:2px solid #d9b877;background:rgba(10,12,24,.86);color:#fdf0cf;
      font-size:1.5rem;cursor:pointer;box-shadow:0 8px 18px rgba(0,0,0,.5);
      transition:transform .12s,opacity .2s;}
    .dc-audio:active{transform:scale(.92);}
    .dc-audio.locked{opacity:.45;}
    .dc-btn{margin-top:22px;min-width:180px;padding:15px 26px;border:none;border-radius:16px;
      font:900 1.35rem/1.15 var(--title);cursor:pointer;color:#2a1709;
      background:linear-gradient(180deg,#ffe6ab,#e3a443);
      box-shadow:0 10px 24px rgba(0,0,0,.5),0 0 30px rgba(255,190,90,.4);transition:transform .12s;}
    .dc-btn:active{transform:translateY(2px) scale(.98);}
    .dc-btn.dc-start-ready{animation:dcStartGlow 1.8s ease-in-out infinite;}
    @keyframes dcStartGlow{0%,100%{box-shadow:0 10px 24px rgba(0,0,0,.5),0 0 18px rgba(255,190,90,.3)}
      50%{box-shadow:0 10px 24px rgba(0,0,0,.5),0 0 44px rgba(255,190,90,.8)}}
    .dc-btn.ghost{background:transparent;border:1.5px solid rgba(255,255,255,.4);
      box-shadow:none;color:var(--muted,rgba(255,255,255,.8));font-weight:700;}
    .dc-tiles{display:flex;flex-direction:column;gap:12px;width:min(92vw,420px);margin-top:6px;}
    .dc-tile{--h:200deg;display:flex;align-items:center;gap:14px;padding:16px 18px;border-radius:18px;
      border:1.5px solid hsla(var(--h),90%,65%,.5);background:hsla(var(--h),80%,30%,.28);
      color:#fff;cursor:pointer;text-align:left;position:relative;transition:transform .12s,border-color .2s,background .2s,box-shadow .2s;}
    .dc-tile:active{transform:scale(.98);}
    .dc-tile.sel{border-color:hsla(var(--h),95%,72%,1);background:hsla(var(--h),85%,42%,.42);
      box-shadow:0 0 0 3px hsla(var(--h),90%,65%,.5),0 0 24px hsla(var(--h),90%,65%,.45);
      transform:translateY(-2px);}
    .dc-tile.sel::after{content:'✓';display:grid;place-items:center;flex:0 0 28px;width:28px;height:28px;
      margin-left:auto;border-radius:50%;background:hsla(var(--h),95%,72%,1);color:#190b22;
      font-size:1.05rem;font-weight:900;box-shadow:0 0 12px hsla(var(--h),90%,75%,.8);}
    .dc-tile .tn{font-weight:800;font-size:1.1rem;}
    .dc-tile .tj{font-size:.85rem;color:var(--muted,rgba(255,255,255,.75));}
    .dc-choices{display:flex;flex-direction:column;gap:11px;width:min(94vw,880px);margin-top:12px;}
    .dc-choice{padding:clamp(13px,2.1vh,24px) 20px;border-radius:14px;border:2px solid #d9b877;
      background:rgba(12,14,26,.88);color:#fff;font-size:clamp(1.05rem,2.2vmin + .45rem,1.8rem);font-weight:700;line-height:1.3;cursor:pointer;
      text-align:center;transition:transform .1s,background .2s,border-color .2s;}
    .dc-choice:active{transform:scale(.99);}
    .dc-choice.right{border-color:#38e08a;background:linear-gradient(rgba(56,224,138,.28),rgba(56,224,138,.28)),rgba(20,6,24,.72);}
    .dc-choice.wrong{border-color:#ff5a7a;background:linear-gradient(rgba(255,90,122,.28),rgba(255,90,122,.28)),rgba(20,6,24,.72);}
    .dc-choice.dim{opacity:.4;}
    .dc-close{position:absolute;top:calc(10px + var(--safe-top,0px));left:14px;width:46px;height:46px;z-index:2;
      border:2px solid #d9b877;border-radius:12px;background:rgba(12,14,26,.86);color:#f4ead2;font-size:1.5rem;font-weight:700;line-height:1;cursor:pointer;}
    .dc-result-score{font-size:3.2rem;font-weight:900;line-height:1;margin:6px 0;}
    .dc-streak{display:inline-flex;align-items:center;gap:6px;margin-top:10px;padding:8px 16px;
      border-radius:999px;background:rgba(255,121,215,.16);border:1px solid rgba(255,121,215,.4);
      font-weight:800;font-size:1rem;}
    .dc-burst{position:absolute;width:9px;height:9px;border-radius:50%;pointer-events:none;
      will-change:transform,opacity;}
    html[data-season="halloween"] .dc-root{
      --pink:var(--season-orange,#e8731f);--pink2:#ffb45a;
      background:
        radial-gradient(ellipse at 50% 30%,rgba(10,14,34,.55) 0%,rgba(4,6,16,.84) 62%,rgba(2,2,8,.95) 100%),
        var(--bg,#000) var(--seasonal-background-1, url('${BASE}assets/img/background-1.webp')) center/cover no-repeat;}
    html[data-season="halloween"] .dc-ghost{filter:drop-shadow(0 8px 24px rgba(255,138,42,.4));}
    html[data-season="halloween"] .dc-streak{background:rgba(74,31,69,.5);border-color:rgba(255,170,75,.4);color:#ffc46d;}
    html[data-season="halloween"] .dc-btn.ghost{border-color:rgba(202,185,207,.55);}
    html[data-season="christmas"] .dc-root{
      --pink:var(--season-red,#c7354b);--pink2:var(--season-gold,#f2c95c);
      background:
        linear-gradient(rgba(5,7,16,.70),rgba(5,7,16,.82)),
        var(--bg,#000) var(--seasonal-background-1, url('${BASE}assets/img/background-1.webp')) center/cover no-repeat;}
    html[data-season="christmas"] .dc-ghost{filter:drop-shadow(0 8px 24px rgba(242,201,92,.34));}
    html[data-season="christmas"] .dc-streak{background:rgba(38,116,72,.38);border-color:rgba(242,201,92,.5);color:#fffaf0;}
    html[data-season="christmas"] .dc-btn.ghost{border-color:rgba(255,250,240,.58);}
    @media (orientation:landscape) and (max-height:600px){
      html[data-season="halloween"] .dc-ghost{filter:none;}
    }
    @media (orientation:landscape) and (max-height:600px){
      .dc-root{padding-top:calc(8px + var(--safe-top,0px));
        padding-bottom:calc(8px + var(--safe-bottom,0px));}
      .dc-root::before,.dc-root::after{flex-basis:8px;}
      .dc-ghost{width:70px;height:70px;animation:none;filter:none;}
      .dc-title{font-size:1.2rem;margin:5px 0 2px;}
      .dc-sub{font-size:.84rem;margin-bottom:8px;}
      .dc-card{padding:14px 18px;}
      .dc-jp{font-size:1.3rem;margin-bottom:6px;}
      .dc-audio{margin-top:9px;width:48px;height:48px;}
      .dc-btn{margin-top:10px;padding:11px 22px;}
      .dc-tiles{width:min(94vw,720px);flex-direction:row;gap:8px;margin-top:2px;}
      .dc-tile{flex:1;min-width:0;padding:11px 12px;}
      .dc-choices{margin-top:10px;gap:8px;}
      .dc-choice{padding:11px 15px;}
    }
    @media (prefers-reduced-motion: reduce){
      .dc-ghost{animation:none;} .dc-burst{display:none;}
      .dc-btn.dc-start-ready{animation:none;box-shadow:0 10px 24px rgba(0,0,0,.5),0 0 40px rgba(255,190,90,.7);}
    }`;
    const el = document.createElement('style');
    el.id = 'dc-styles';
    el.textContent = css + POP_CSS;
    document.head.appendChild(el);
  }

  // Single persistent audio element — stays unlocked on iOS after first gesture.
  let audioEl = null;
  // Whoever is listening right now (one card or one quiz answer). Events from
  // an older card are ignored because the hook is replaced on every card.
  let audioHook = null;
  function getAudio() {
    if (!audioEl) {
      audioEl = new Audio(); audioEl.preload = 'auto';
      const fire = (name) => () => {
        const h = audioHook;
        if (h && typeof h[name] === 'function' && audioEl.src === h.url) h[name](audioEl);
      };
      audioEl.addEventListener('timeupdate', fire('time'));
      audioEl.addEventListener('playing', fire('playing'));
      audioEl.addEventListener('ended', fire('ended'));
      audioEl.addEventListener('error', fire('error'));
    }
    return audioEl;
  }

  let playSeq = 0;
  function playUrl(url, hook) {
    const a = getAudio();
    const seq = ++playSeq;
    audioHook = hook ? Object.assign(hook, { url }) : null;
    try { a.pause(); } catch (e) {}
    try { a.src = url; a.currentTime = 0; } catch (e) {}
    const failed = (err) => {
      if (seq !== playSeq || audioHook !== hook || !hook) return;
      if (err && err.name === 'AbortError') return;          // replaced by a newer play
      // Autoplay refused (needs a tap) is not a broken clip.
      if (err && err.name === 'NotAllowedError' && typeof hook.blocked === 'function') hook.blocked(a);
      else if (typeof hook.error === 'function') hook.error(a);
    };
    let p = null;
    try { p = a.play(); } catch (e) { failed(e); return; }
    if (p && typeof p.catch === 'function') p.catch(failed);
  }
  /* Where the voice starts and stops inside a recording, in ms: { from, to }.
     Recordings carry silence, so a 2.4 s file can hold 0.8 s of voice. The clip
     is read once in 20 ms steps; voice is 60 ms or more above 5% of its loudest
     step, which leaves out breath and room noise. Resolves null if the clip
     can't be read, and the whole recording is used instead. */
  const voiceSpans = new Map();
  let voiceContext = null;
  function voiceSpan(url) {
    if (voiceSpans.has(url)) return voiceSpans.get(url);
    const p = Promise.resolve().then(async () => {
      const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (!Offline) return null;
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = await res.arrayBuffer();
      voiceContext = voiceContext || new Offline(1, 44100, 44100);
      const buf = await new Promise((resolve, reject) => {     // callback form: older iPads
        const d = voiceContext.decodeAudioData(data, resolve, reject);
        if (d && d.then) d.then(resolve, reject);
      });
      return findVoice(buf.getChannelData(0), buf.sampleRate);
    }).catch(() => null).then(span => {
      if (!span) voiceSpans.delete(url);                       // try again next time
      return span;
    });
    voiceSpans.set(url, p);
    return p;
  }
  function findVoice(samples, rate) {
    const step = Math.round(rate * 0.02), loud = [];
    let peak = 0;
    for (let i = 0; i + step <= samples.length; i += step) {
      let sum = 0;
      for (let k = i; k < i + step; k++) sum += samples[k] * samples[k];
      const v = Math.sqrt(sum / step);
      loud.push(v);
      if (v > peak) peak = v;
    }
    if (peak < 0.001) return null;
    let first = -1, last = -1, run = 0;
    loud.forEach((v, i) => {
      run = v > peak * 0.05 ? run + 1 : 0;
      if (run < 3) return;
      if (first < 0) first = i - 2;
      last = i + 1;
    });
    return first < 0 ? null : { from: first * 20, to: last * 20 };
  }

  /* ▶ cooldown (Dec 2026): mashing ▶ used to restart the clip on every tap.
     Now a clip always plays through: taps do nothing while it is loading or
     playing, and ▶ rests for a moment (dimmed) after it ends. A clip that
     fails makes no sound, so ▶ is ready again at once. wait(fn, ms) is the
     card's own timer; onState hears 'idle' | 'starting' | 'playing' | 'rest'. */
  function createPlayGate(wait, onState, restMs) {
    let state = 'idle', token = 0;
    function to(next, ms, after) {
      state = next;
      const t = ++token;
      onState(next);
      if (ms) wait(() => { if (t === token) after(); }, ms);
    }
    const idle = () => to('idle');
    const rest = () => to('rest', restMs || PLAY_REST_MS, idle);
    return {
      begin() {
        if (state !== 'idle') return false;
        to('starting', PLAY_START_MS, idle);
        return true;
      },
      playing() { if (state !== 'playing') to('playing', GATE_CAP_MS, rest); },
      ended() { if (state !== 'rest') rest(); },
      failed: idle
    };
  }
  // Unlock the shared <audio> inside a tap so the first card can autoplay
  // after the content loads (iOS needs a gesture-started play()).
  function primeAudio() {
    sfxWake();
    const a = getAudio();
    if (a.src) return;
    try {
      a.src = SILENT_WAV;
      const p = a.play();
      if (p && typeof p.then === 'function') {
        p.then(() => { try { if (a.src === SILENT_WAV) a.pause(); } catch (e) {} }).catch(() => {});
      }
    } catch (e) {}
  }

  function burst(root, x, y) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const season = document.documentElement.dataset.season;
    const colors = season === 'halloween'
      ? ['#ff8a2a', '#ffb45a', '#ffd36e', '#9b63e8', '#c9a6ff']
      : season === 'christmas'
        ? ['#ff6f78', '#f4d06f', '#ffe9a3', '#55d486', '#d8ffe3']
        : ['#ff3bbd', '#ff79d7', '#ffd36e', '#7ef0ff', '#a6ff7e'];
    for (let i = 0; i < 12; i++) {
      const d = document.createElement('div');
      d.className = 'dc-burst';
      d.style.left = x + 'px'; d.style.top = y + 'px';
      d.style.background = colors[i % colors.length];
      root.appendChild(d);
      const ang = (Math.PI * 2 * i) / 12, dist = 40 + Math.random() * 50;
      d.animate(
        [{ transform: 'translate(0,0) scale(1)', opacity: 1 },
         { transform: `translate(${Math.cos(ang) * dist}px,${Math.sin(ang) * dist}px) scale(0)`, opacity: 0 }],
        { duration: 620, easing: 'cubic-bezier(.2,.7,.3,1)' }
      ).onfinish = () => d.remove();
    }
  }

  function run(opts) {
    opts = opts || {};
    const onDone = typeof opts.onDone === 'function' ? opts.onDone : function () {};
    const onSkip = typeof opts.onSkip === 'function' ? opts.onSkip : function () {};
    const onCancel = typeof opts.onCancel === 'function' ? opts.onCancel : onSkip;
    const fixedCurr = ['pb', 'br', 'bc'].includes(opts.curr) ? opts.curr : null;
    // The Daily Test uses this same quiz: { build(content) → quiz items,
    // onAnswer(content, number, right, question), onMiss() }. See js/daily-test.js.
    const test = opts.test || null;
    const mode = test ? 'test' : opts.mode === 'retake' ? 'retake' : 'check';
    // Closing today's first check with × is recorded as 'closed' (it does not
    // let the student through). Journal-launched checks and retakes pass
    // recordSkipOnCancel:false and leave no record.
    const recordCloseOnCancel = opts.recordSkipOnCancel !== false && mode === 'check';
    const doneLabel = opts.doneLabel ||
      (mode === 'retake' ? 'ログにもどる' : 'ハブへ');
    injectStyles();

    const root = document.createElement('div');
    root.className = 'dc-root';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'デイリーチェック / Daily Check');
    if (test) root.setAttribute('aria-label', 'デイリーテスト / Daily Test');
    // Everything already on the page sits behind the check: inert keeps
    // keyboard and screen-reader focus inside the dialog until it closes.
    const inertBehind = Array.from(document.body.children)
      .filter(el => el.tagName !== 'SCRIPT' && !el.inert);
    inertBehind.forEach(el => { el.inert = true; });
    document.body.appendChild(root);
    document.dispatchEvent(new CustomEvent('booha:dailyCheckVisibility',
      { detail: { open: true } }));

    let closed = false;
    // Mashing. isEarly is set by each screen: "would a tap right now be too soon?"
    const guard = window.DailyCheckGuard || null;
    const watch = guard ? guard.create() : null;
    const angerDay = todayKey();
    let quiet = !!(guard && guard.isAngry(angerDay));
    let isEarly = null, onAngry = null;
    window.DailyCheckSound?.quiet(quiet);
    root.addEventListener('pointerdown', ev => {
      if (!watch || !isEarly || !isEarly()) return;
      const t = ev.target;
      if (t && t.closest && t.closest('.dc-close')) return;
      const verdict = watch.early();
      if (verdict === 'warn') tooFast();
      else if (verdict === 'angry' && onAngry) onAngry();
    }, { capture: true, passive: true });

    primeAudio();
    // Timers die with the overlay; callbacks never run after teardown.
    function later(fn, ms) {
      return setTimeout(() => { if (!closed) fn(); }, ms);
    }

    /* The words at the top of a screen: big English, Japanese under it. */
    let headEl = null, underEl = null, headNow = null, headToken = 0, warnedOn = null;
    function addHead(en, jp, look) {
      headEl = document.createElement('h2'); headEl.className = 'dc-head';
      underEl = document.createElement('div'); underEl.className = 'dc-under';
      root.appendChild(headEl); root.appendChild(underEl);
      setHead(en, jp, look);
    }
    function paintHead(en, jp, look) {
      headEl.textContent = en;
      headEl.className = 'dc-head' + (look ? ' ' + look : '');
      if (jp != null) underEl.textContent = jp;
    }
    function setHead(en, jp, look) { headToken++; headNow = [en, jp, look]; paintHead(en, jp, look); }
    function tooFast() {
      if (!headEl) return;
      const t = ++headToken;
      paintHead('TOO FAST!', 'はやすぎるよ！ まってね。', 'red');
      if (warnedOn !== headEl) { warnedOn = headEl; sfx('warn'); }      // heard once a card: more taps earn no noise
      later(() => { if (t === headToken) paintHead(headNow[0], headNow[1], headNow[2]); }, WARN_MS);
    }

    // Four groups of five along the top: the three card groups, then the quiz.
    // The Daily Test is one group of ten.
    function addProgress(group, index) {
      const bar = document.createElement('div'); bar.className = test ? 'dc-bar one' : 'dc-bar';
      bar.setAttribute('role', 'img');
      const names = test ? ['Daily Test'] : ['Words', 'Sentences', 'Questions', 'Quiz'];
      const each = test ? test.length : 5;
      if (test) group = 0;
      bar.setAttribute('aria-label', `${names[group]} ${index + 1} / ${each}`);
      names.forEach((name, g) => {
        const grp = document.createElement('div'); grp.className = 'grp' + (g === group ? ' on' : '');
        const nm = document.createElement('div'); nm.className = 'nm';
        if (g === group && index === 0) {
          nm.className = 'nm dance';
          Array.from(name).forEach((letter, i) => {
            const s = document.createElement('span'); s.textContent = letter;
            if (letter === ' ') s.style.whiteSpace = 'pre';
            s.style.setProperty('--i', i); nm.appendChild(s);
          });
        } else nm.textContent = name;
        const row = document.createElement('div'); row.className = 'row';
        for (let i = 0; i < each; i++) {
          const d = document.createElement('div');
          d.className = 'dc-dot' + (g < group || (g === group && i < index) ? ' done' : g === group && i === index ? ' on' : '');
          row.appendChild(d);
        }
        grp.appendChild(nm); grp.appendChild(row); bar.appendChild(grp);
      });
      root.appendChild(bar);
      if (quiet) {
        const q = document.createElement('div'); q.className = 'dc-quiet';
        q.textContent = 'ブーハーが おこってるよ。おとは なし。';
        root.appendChild(q);
      }
    }

    function calmDown() {
      if (!quiet) return;
      quiet = false;
      guard.calm();
      window.DailyCheckSound?.quiet(false);
    }
    // Effects off, a short wait, then `again` puts the student back.
    function getAngry(en, jp, again) {
      audioHook = null;
      try { getAudio().pause(); } catch (e) {}
      sfx('angry');
      quiet = true;
      guard.anger(angerDay);
      window.DailyCheckSound?.quiet(true);
      isEarly = null; onAngry = null; headEl = null;
      watch.forget();
      clear();
      root.classList.add('angry');
      addClose(bailToCancel);
      const box = document.createElement('div'); box.className = 'dc-angry';
      box.setAttribute('role', 'alert');
      box.appendChild(ghost());
      const h = document.createElement('h2'); h.className = 'dc-head'; h.textContent = 'BOOHA IS ANGRY!';
      box.appendChild(h);
      ['ブーハーが おこってるよ！ おとは なし。', en, jp].forEach(line => {
        const p = document.createElement('p'); p.textContent = line; box.appendChild(p);
      });
      const wait = document.createElement('div'); wait.className = 'dc-wait';
      const label = document.createElement('b'); label.textContent = 'Wait...';
      const sm = document.createElement('small'); sm.textContent = 'まってね';
      label.appendChild(sm);
      wait.appendChild(document.createElement('i')); wait.appendChild(label);
      box.appendChild(wait);
      root.appendChild(box);
      later(() => {
        wait.remove();
        const shownAt = Date.now();
        const b = document.createElement('button');
        b.className = 'dc-btn dc-again'; b.type = 'button';
        b.textContent = 'Try again';
        const jpAgain = document.createElement('small'); jpAgain.textContent = 'もういちど';
        b.appendChild(jpAgain);
        b.addEventListener('click', () => {
          if (Date.now() - shownAt < TAP_GRACE_MS) return;       // still mashing
          again();
        });
        box.appendChild(b);
      }, ANGRY_MS);
    }
    function teardown() {
      if (closed) return; closed = true;
      audioHook = null;
      try { getAudio().pause(); } catch (e) {}
      root.remove();
      inertBehind.forEach(el => { el.inert = false; });
      document.dispatchEvent(new CustomEvent('booha:dailyCheckVisibility',
        { detail: { open: false } }));
    }
    function bailToCancel() {
      // Leaving today's first check records 'closed' (history only — it never
      // grants entry). A journal-launched check or retake records nothing.
      if (recordCloseOnCancel) recordEvent('closed', fixedCurr || knownCurr(), { mode });
      teardown(); onCancel();
    }

    function clear() {
      root.textContent = '';
      root.classList.remove('angry', 'dc-quiz');
      headToken++; headEl = null;            // a TOO FAST! timer belongs to the old screen
    }
    function addClose(handler) {
      const b = document.createElement('button');
      b.className = 'dc-close'; b.type = 'button';
      b.setAttribute('aria-label', 'とじる'); b.textContent = '×';
      b.addEventListener('click', handler);
      root.appendChild(b);
    }
    function ghost() {
      const g = document.createElement('img');
      const id = window.BoohaSkins?.menuCharacterId?.();
      const skin = id ? window.BoohaSkins.get(id) : null;
      g.className = 'dc-ghost';
      g.src = fromBase(skin?.assets?.maze
        || (skin?.kind === 'mascot' ? window.BoohaSkins?.mascotAsset?.('static') : null)
        || 'assets/img/booha_ghost.webp');
      g.alt = skin?.name || 'Booha';
      return g;
    }

    /* ── Step 0: curriculum pick ─────────────────────────────────────── */
    function stepCurriculum() {
      clear();
      addClose(bailToCancel);
      root.appendChild(ghost());
      const t = document.createElement('div'); t.className = 'dc-title';
      t.textContent = 'Daily Check'; root.appendChild(t);
      const s = document.createElement('div'); s.className = 'dc-sub';
      s.textContent = 'デイリーチェック · どのクラス？'; root.appendChild(s);

      const wrap = document.createElement('div'); wrap.className = 'dc-tiles';
      let selected = knownCurr();
      const tiles = {};
      CURR_TILES.forEach(c => {
        const tile = document.createElement('button');
        tile.className = 'dc-tile' + (selected === c.id ? ' sel' : '');
        tile.type = 'button'; tile.style.setProperty('--h', c.hue + 'deg');
        tile.setAttribute('aria-pressed', selected === c.id ? 'true' : 'false');
        const nm = document.createElement('div'); nm.className = 'tn'; nm.textContent = c.name;
        const jp = document.createElement('div'); jp.className = 'tj'; jp.textContent = c.jp;
        const col = document.createElement('div'); col.appendChild(nm); col.appendChild(jp);
        tile.appendChild(col);
        tile.addEventListener('click', () => {
          selected = c.id;
          Object.values(tiles).forEach(x => {
            x.classList.remove('sel');
            x.setAttribute('aria-pressed', 'false');
          });
          tile.classList.add('sel');
          tile.setAttribute('aria-pressed', 'true');
          go.disabled = false;
          go.style.opacity = '1';
          go.classList.add('dc-start-ready');
        });
        tiles[c.id] = tile; wrap.appendChild(tile);
      });
      root.appendChild(wrap);

      const go = document.createElement('button');
      go.className = 'dc-btn' + (selected ? ' dc-start-ready' : '');
      go.type = 'button'; go.textContent = 'はじめる';
      go.disabled = !selected;
      if (!selected) go.style.opacity = '.5';
      go.addEventListener('click', () => {
        if (!selected) return;
        primeAudio();
        if (window.BoohaCurriculum?.set) BoohaCurriculum.set(selected);
        else localStorage.setItem('booha_last_curr', selected);
        stepLoading(selected);
      });
      root.appendChild(go);
    }

    /* ── Loading ─────────────────────────────────────────────────────── */
    function stepLoading(curr) {
      clear();
      root.appendChild(ghost());
      const t = document.createElement('div'); t.className = 'dc-title';
      t.textContent = 'よみこみ中…'; root.appendChild(t);

      loadContent(curr).then(content => {
        if (test) { startQuiz(content, { quiz: test.build(content) }); return; }
        const day = buildDay(content);
        // Preload quiz + card audio quietly (best-effort).
        runSections(content, day);
      }).catch(err => {
        console.error('[DailyCheck] load failed:', err);
        // A technical problem, never a skip: the opening lets the student in
        // ("Try Daily Check again" stays available) for the rest of the day.
        recordEvent('load_failure', curr, {
          mode, detail: { message: String((err && err.message) || err || '').slice(0, 120) }
        });
        clear();
        root.appendChild(ghost());
        const m = document.createElement('div'); m.className = 'dc-title';
        m.textContent = 'まだ準備中'; root.appendChild(m);
        const s = document.createElement('div'); s.className = 'dc-sub';
        s.textContent = 'コンテンツをよみこめませんでした。 / Couldn’t load today’s check.'; root.appendChild(s);
        const b = document.createElement('button');
        b.className = 'dc-btn ghost'; b.type = 'button'; b.textContent = 'とじる / CLOSE';
        b.addEventListener('click', () => { teardown(); onCancel(); });
        root.appendChild(b);
      });
    }

    /* ── Tap-through sections ────────────────────────────────────────── */
    function runSections(content, day) {
      const order = ['vocab', 'sentences', 'questions'];
      let si = 0, ci = 0, cardToken = 0;

      function showCard() {
        clear();
        addProgress(si, ci);
        addClose(bailToCancel);
        const tok = ++cardToken;
        const live = () => tok === cardToken && !closed;
        const type = order[si];
        const cards = day.picks[type];
        const card = cards[ci];
        const shownAt = Date.now();
        const last = (si === order.length - 1) && (ci === cards.length - 1);
        let state = 'listen';              // listen → count → say → ready
        let startAt = 0, broken = false;

        addHead('LISTEN', 'きいてね');
        // Early = the clip is really playing, or it is their turn. A clip that is
        // still loading, or broken, is not the student's fault.
        isEarly = () => live() && state !== 'ready' && !broken && startAt > 0
          && Date.now() - shownAt > TAP_GRACE_MS;
        onAngry = () => {
          cardToken++;
          stopSweep();
          getAngry('Do these 5 again. Slowly.', 'この 5まいを もういちど。ゆっくりね。', () => { ci = 0; showCard(); });
        };

        const box = document.createElement('div'); box.className = 'dc-card';
        const en = document.createElement('div');
        const text = String(card.en || '');
        en.className = 'dc-en big s' + (text.length <= 12 ? 1 : text.length <= 24 ? 2 : text.length <= 48 ? 3 : 4);
        // One span a word. The sweep reaches each one in proportion to its letters.
        const words = text.split(/\s+/).filter(Boolean);
        const total = words.reduce((n, w) => n + w.length, 0) || 1;
        let at = 0;
        const spans = words.map((w, i) => {
          const sp = document.createElement('span'); sp.className = 'dc-w';
          sp.textContent = w;
          sp._from = at / total;
          at += w.length;
          sp._to = at / total;
          en.appendChild(sp);
          if (i < words.length - 1) en.appendChild(document.createTextNode ? document.createTextNode(' ') : document.createElement('i'));
          return sp;
        });
        if (!spans.length) en.textContent = text;
        box.appendChild(en);
        const jp = document.createElement('div'); jp.className = 'dc-jp';
        jp.textContent = (content.curr === 'pb' ? card.hira : card.jp) || card.jp || card.en;
        box.appendChild(jp);
        root.appendChild(box);
        // Always there, so nothing moves when the buttons arrive.
        const acts = document.createElement('div'); acts.className = 'dc-acts';
        root.appendChild(acts);

        /* The sweep */
        let anims = [];
        function stopSweep() {
          anims.forEach(a => { try { a.cancel(); } catch (e) {} });
          anims = [];
        }
        function fillAll() { stopSweep(); spans.forEach(sp => sp.classList.add('lit')); }
        // ms: how long the voice is. from: where the clip is now. lead: silence before the voice.
        function sweep(ms, from, lead) {
          stopSweep();
          spans.forEach(sp => sp.classList.remove('lit'));
          anims = spans.map(sp => (sp.animate ? sp.animate(
            [{ backgroundPosition: '100% 0' }, { backgroundPosition: '0% 0' }],
            { delay: (lead || 0) + sp._from * ms, duration: Math.max(1, (sp._to - sp._from) * ms), easing: 'linear', fill: 'both' }) : null)).filter(Boolean);
          if (from) syncSweep(from);
        }
        // Keep the gold on the voice, even if the clip pauses to load.
        function syncSweep(ms) {
          anims.forEach(a => { try { if (Math.abs((a.currentTime || 0) - ms) > 120) a.currentTime = ms; } catch (e) {} });
        }

        const url = audioUrl(content.curr, type, card.mp3, content.monCode);
        let gate = null, audioBtn = null;
        let voice = null;                  // { from, to } once the clip has been read
        voiceSpan(url).then(v => {
          voice = v;
          if (v && live() && state === 'listen' && startAt && !broken) goldSweep(getAudio());
        });
        const after = cards[ci + 1];       // and the next one, so it is ready in time
        if (after) voiceSpan(audioUrl(content.curr, type, after.mp3, content.monCode));
        const readingMs = Math.max(1200, Math.min(7000, 600 + text.length * 60));

        function ready() {
          if (!live() || state !== 'say') return;
          state = 'ready';
          fillAll();
          setHead('GOOD!', 'つぎへ すすもう！', 'green');
          sfx('ready');
          const readyAt = Date.now();
          audioBtn = document.createElement('button');
          audioBtn.className = 'dc-audio wide'; audioBtn.type = 'button';
          audioBtn.setAttribute('aria-label', 'もういちど きく / Listen again');
          audioBtn.textContent = 'Listen';
          const again = document.createElement('small'); again.textContent = 'もういちど';
          audioBtn.appendChild(again);
          gate = createPlayGate(later, st => {
            audioBtn.classList.toggle('locked', st !== 'idle');
            audioBtn.setAttribute('aria-disabled', st === 'idle' ? 'false' : 'true');
          }, quiet ? PLAY_REST_ANGRY_MS : PLAY_REST_MS);
          audioBtn.addEventListener('click', () => {
            sfxWake();
            if (Date.now() - readyAt < TAP_GRACE_MS || !gate.begin()) return;   // mashing: let the clip play
            playUrl(url, replay);
          });
          const next = document.createElement('button');
          next.className = 'dc-btn dc-next'; next.type = 'button';
          next.setAttribute('aria-label', last ? 'クイズへ / To the quiz' : 'つぎ / Next');
          next.textContent = last ? 'Quiz' : 'Next';
          const small = document.createElement('small'); small.textContent = last ? 'クイズへ' : 'つぎ';
          next.appendChild(small);
          next.addEventListener('click', () => {
            if (state !== 'ready' || Date.now() - readyAt < TAP_GRACE_MS) return;
            state = 'left';
            sfx('tap');
            watch?.forget();
            audioHook = null;
            try { getAudio().pause(); } catch (e) {}
            stopSweep();
            ci++;
            if (ci >= cards.length) { si++; ci = 0; calmDown(); }
            if (si >= order.length) startQuiz(content, day);
            else showCard();
          });
          acts.appendChild(audioBtn);
          acts.appendChild(next);
        }

        // The voice is done: YOUR TURN, 3, 2, 1, and the green sweep.
        function yourTurn(heardMs) {
          if (!live() || state !== 'listen') return;
          state = 'count';
          if (!broken) startAt = startAt || shownAt || 1;
          fillAll();
          setHead('YOUR TURN', '', 'green pop');
          sfx('turn');
          const count = n => {
            if (!live()) return;
            if (n === 0) { say(heardMs); return; }
            underEl.textContent = '';
            const num = document.createElement('span'); num.className = 'dc-three'; num.textContent = String(n);
            underEl.appendChild(num);
            sfx('count', n);
            later(() => count(n - 1), COUNT_MS);
          };
          later(() => count(3), POP_MS);
        }
        function say(heardMs) {
          state = 'say';
          setHead('YOUR TURN', 'こえに だして いってみよう！', 'green');
          en.classList.add('turn');
          const { stretch, min } = SAY_TIME[type] || SAY_TIME.sentences;
          const ms = Math.max(min, Math.min(SAY_MAX_MS, (heardMs || 0) * stretch));
          sweep(ms);
          sfx('go');
          later(ready, ms);
        }
        // No usable clip: gold goes through it at reading speed instead.
        function readInstead() {
          if (!live() || state !== 'listen' || broken) return;
          broken = true;
          audioHook = null;
          try { getAudio().pause(); } catch (e) {}
          setHead('READ', 'よんでみよう！');
          sweep(readingMs);
          later(() => yourTurn(readingMs), readingMs);
        }

        const clipMs = a => (a && a.duration && isFinite(a.duration) ? a.duration * 1000 : 0);
        function goldSweep(a) {
          const now = (a.currentTime || 0) * 1000;
          if (voice) sweep(voice.to - voice.from, now, voice.from);
          else sweep(clipMs(a) || readingMs, now);
        }
        const hook = {
          playing(a) {
            if (!live() || state !== 'listen') return;
            if (startAt) { syncSweep((a.currentTime || 0) * 1000); return; }
            startAt = Date.now();
            goldSweep(a);
          },
          time(a) { if (live() && state === 'listen' && startAt) syncSweep((a.currentTime || 0) * 1000); },
          ended(a) { if (live()) yourTurn((voice && voice.to - voice.from) || clipMs(a) || (startAt ? Date.now() - startAt : readingMs)); },
          error() { readInstead(); }
        };
        // Listen again: gold over the finished sentence. Next stays available.
        const replay = {
          playing(a) {
            if (!live()) return;
            gate.playing();
            en.classList.remove('turn');
            goldSweep(a);
          },
          time(a) { if (live()) syncSweep((a.currentTime || 0) * 1000); },
          ended() { if (live()) { gate.ended(); fillAll(); } },
          error() { if (live()) { gate.failed(); fillAll(); } }
        };

        // New part: its name dances at the top first, then the voice.
        const begin = () => {
          if (!live()) return;
          playUrl(url, hook);
          later(() => { if (!startAt) readInstead(); }, NO_SOUND_MS);
          later(() => yourTurn(readingMs), GATE_CAP_MS);         // never stuck
        };
        if (ci === 0) { sfx('section'); later(begin, 800); }
        else begin();
      }
      showCard();
    }

    /* ── Quiz ────────────────────────────────────────────────────────── */
    function startQuiz(content, day) {
      let qi = 0, correct = 0, combo = 0, qToken = 0;
      // Spaced-review items come from an older month's audio folder.
      const reviewMon = content.spacedReview && content.spacedReview.week
        ? (MON_CODE[content.spacedReview.week.monthSlug] || content.monCode) : content.monCode;
      function quizAudioUrl(q) {
        if (!q || !q.mp3) return null;
        return audioUrl(content.curr, q.type, q.mp3, q.isSpacedReview ? reviewMon : content.monCode);
      }

      /* Listening question: ▶ and no text. The choices open once the clip has
         played to its end. Three ways it can go wrong, kept apart:
           autoplay refused, or the clip paused → stay here and wait for a tap
             on ▶ (waiting is never a way to skip the listening)
           broken file                          → the same question as reading
           no progress for LISTEN_STALL_MS      → the same question as reading
         ui: { box, live, onHeard, onFail }. */
      function listenPanel(q, ui) {
        ui.box.classList.add('dc-listen');
        const cue = document.createElement('div'); cue.className = 'dc-cue';
        const cueText = (jp, en) => {
          cue.textContent = jp;
          const sm = document.createElement('small'); sm.textContent = en;
          cue.appendChild(sm);
        };
        ui.box.appendChild(cue);           // empty unless ▶ needs a tap
        const btn = document.createElement('button');
        btn.className = 'dc-audio'; btn.type = 'button';
        btn.setAttribute('aria-label', 'きく / Play'); btn.textContent = '▶';
        ui.box.appendChild(btn);

        let heard = false, talking = false, stallToken = 0;
        const gate = createPlayGate(later, s => {
          btn.classList.toggle('locked', s === 'rest');
          btn.setAttribute('aria-disabled', s === 'idle' ? 'false' : 'true');
        }, quiet ? PLAY_REST_ANGRY_MS : PLAY_REST_MS);
        const stopStall = () => { stallToken++; };
        function waitForTap() {
          stopStall();
          talking = false;
          gate.failed();
          btn.classList.remove('playing');
          btn.classList.add('nudge');
          cueText('▶ を おしてね！', 'Tap ▶ to listen.');
        }
        function watchStall() {
          const t = ++stallToken;
          later(() => {
            if (t !== stallToken || heard || !ui.live()) return;
            if (getAudio().paused) waitForTap();                 // a call, headphones out, app in the background
            else ui.onFail();
          }, LISTEN_STALL_MS);
        }
        let lastTime = 0;
        const hook = {
          playing() {
            if (!ui.live()) return;
            gate.playing();
            talking = true;
            cue.textContent = '';
            btn.classList.remove('nudge'); btn.classList.add('playing');
          },
          time(a) {
            if (heard || !ui.live() || a.currentTime === lastTime) return;
            lastTime = a.currentTime;
            watchStall();
          },
          ended() {
            if (!ui.live()) return;
            gate.ended();
            btn.classList.remove('playing');
            talking = false;
            if (heard) return;
            heard = true;
            stopStall();
            sfx('open');
            ui.onHeard();
          },
          blocked() { if (ui.live()) waitForTap(); },
          error() {
            if (!ui.live()) return;
            btn.classList.remove('playing');
            talking = false;
            if (heard) gate.failed();                            // only a replay: the choices are open
            else { stopStall(); ui.onFail(); }
          }
        };
        const url = quizAudioUrl(q);
        function play() {
          if (!ui.live() || !gate.begin()) return;
          if (!heard) watchStall();
          playUrl(url, hook);
        }
        btn.addEventListener('click', () => { sfxWake(); play(); });
        return {
          play,
          talking: () => talking,
          // Answered: ▶ goes, and the English that was spoken appears.
          reveal() {
            stopStall();
            // Keep the box its size, so the choices do not jump under the finger.
            if (ui.box.offsetHeight) ui.box.style.minHeight = ui.box.offsetHeight + 'px';
            ui.box.classList.add('said');
            btn.remove(); cue.remove();
            const en = document.createElement('div'); en.className = 'dc-en';
            en.textContent = q.en;
            ui.box.appendChild(en);
          }
        };
      }

      function showQ(afterFail) {
        clear();
        root.classList.add('dc-quiz');
        addProgress(3, qi);
        addClose(bailToCancel);
        const q = day.quiz[qi];
        const listen = q.mode === 'listen';
        const shownAt = Date.now();
        // Closed at first: until the clip has played, or long enough to read.
        let open = false, panel = null;
        if (listen) addHead('LISTEN', 'きいて、えらんでね！');
        else addHead('CHOOSE', 'えいごを えらんでね！');

        const box = document.createElement('div'); box.className = 'dc-card';
        if (!listen) {
          const jp = document.createElement('div'); jp.className = 'dc-jp';
          jp.textContent = q.prompt;                  // Japanese prompt
          box.appendChild(jp);
        }
        root.appendChild(box);

        const list = document.createElement('div'); list.className = 'dc-choices';
        let answered = false;
        const tok = ++qToken;
        const openChoices = () => {
          if (tok !== qToken || closed || open) return;
          open = true;
          Array.from(list.children).forEach(cb => {
            cb.classList.remove('locked');
            cb.setAttribute('aria-disabled', 'false');
          });
        };
        isEarly = () => tok === qToken && !answered && !open
          && Date.now() - shownAt > TAP_GRACE_MS && (!listen || (!!panel && panel.talking()));
        // Answers already given stay: getting angry is never a second try.
        onAngry = () => {
          qToken++;
          getAngry('Look first. Then choose.', 'よく みてから えらんでね。', () => showQ());
        };
        q.choices.forEach(choice => {
          const b = document.createElement('button');
          b.className = 'dc-choice' + (open ? '' : ' locked'); b.type = 'button';
          b.textContent = listen ? choice.jp : choice.label;   // listening: Japanese; reading: English
          if (listen) b.lang = 'ja';
          if (!open) b.setAttribute('aria-disabled', 'true');
          b.addEventListener('click', (ev) => {
            if (answered) return;
            if (!open) return;                        // not heard, or not read yet
            // The choices just changed under the finger: ignore a tap meant for the old ones.
            if (afterFail && Date.now() - shownAt < TAP_GRACE_MS) return;
            answered = true;
            watch?.forget();
            if (panel) panel.reveal();
            const isRight = choice.n === q.answerN;
            // Consume the attempt and save a perfect test before feedback.
            if (test) test.onAnswer(content, qi + 1, isRight, q);
            let testSaved;
            if (isRight) {
              correct++;
              if (test && correct === day.quiz.length) {
                testSaved = write('done', 100, content.curr, content.day, true);
              }
              combo++;
              b.classList.add('right');
              const r = root.getBoundingClientRect();
              burst(root, ev.clientX - r.left, ev.clientY - r.top);
              sfx('right', (combo - 1) * 2);
              if (!reducedMotion()) {
                const plus = document.createElement('div'); plus.className = 'dc-plus';
                plus.textContent = combo > 1 ? `+1  ×${combo}` : '+1';
                plus.style.left = (ev.clientX - r.left) + 'px';
                plus.style.top = (ev.clientY - r.top - 20) + 'px';
                root.appendChild(plus);
                later(() => plus.remove(), 820);
              }
            } else {
              combo = 0;
              sfx('wrong');
              b.classList.add('wrong');
              Array.from(list.children).forEach(cb => {
                const n = q.choices[Array.from(list.children).indexOf(cb)].n;
                if (n === q.answerN) cb.classList.add('right');
                else if (cb !== b) cb.classList.add('dim');
              });
            }
            // Play the right answer, and let it finish before moving on
            // (capped, and never shorter than the old feedback beat).
            let waitBeat = true, waitVoice = true, moved = false;
            const go = () => {
              if (moved || waitBeat || waitVoice || tok !== qToken || closed) return;
              moved = true;
              audioHook = null;
              if (test && !isRight) { teardown(); test.onMiss(); return; }
              qi++;
              if (qi >= day.quiz.length) finish(testSaved);
              else showQ();
            };
            const voiceDone = () => { waitVoice = false; go(); };
            const qUrl = quizAudioUrl(q);
            if (qUrl) {
              later(() => playUrl(qUrl, { ended: voiceDone, error: voiceDone }), isRight ? 180 : 320);
              later(voiceDone, 5000);
            } else waitVoice = false;
            later(() => { waitBeat = false; go(); }, isRight ? 620 : 1100);
          });
          list.appendChild(b);
        });
        root.appendChild(list);

        if (listen) {
          const live = () => tok === qToken && !closed && !answered;
          panel = listenPanel(q, {
            box, live,
            onHeard: openChoices,
            onFail() {
              if (!live()) return;
              audioHook = null;
              try { getAudio().pause(); } catch (e) {}
              q.mode = 'read';
              showQ(true);
            }
          });
          later(() => { if (live()) panel.play(); }, 350);
        } else later(openChoices, ANSWER_LOCK_MS);
      }

      function finish(testSaved) {
        const pct = Math.round((correct / day.quiz.length) * 100);
        // A test always belongs to the day it was opened.
        const resultDay = () => (test ? content.day : saveDay(content));
        let saving = false;
        isEarly = null; onAngry = null;
        calmDown();

        let saveFailureLogged = false;
        function renderSaveFailure() {
          if (!saveFailureLogged) {
            saveFailureLogged = true;
            recordEvent('save_failure', content.curr, { mode, day: test ? content.day : null, detail: { pct } });
          }
          clear();
          root.appendChild(ghost());
          const t = document.createElement('div'); t.className = 'dc-title';
          t.textContent = 'まだ保存できていません'; root.appendChild(t);
          const sub = document.createElement('div'); sub.className = 'dc-sub';
          sub.textContent = 'Not saved — please tell your teacher.';
          root.appendChild(sub);
          const b = document.createElement('button');
          b.className = 'dc-btn'; b.type = 'button';
          b.textContent = 'もういちど保存 / RETRY SAVE';
          b.addEventListener('click', persistResult);
          root.appendChild(b);
          // Never a lockout: the student may continue; the failure is logged.
          const later = document.createElement('button');
          later.className = 'dc-btn ghost'; later.type = 'button';
          later.textContent = 'あとで / CONTINUE FOR NOW';
          later.addEventListener('click', () => { teardown(); onCancel(); });
          root.appendChild(later);
        }

        function renderSuccess() {
          const st = streak();
          clear();
          // Today's charm, where the page has the charm art (the Hub does).
          const art = mode !== 'retake' && window.BoohaOrnamentBanner?.artForDay?.(resultDay());
          let g;
          if (art) {
            g = document.createElement('img');
            g.className = 'dc-charm'; g.src = fromBase(art.src); g.alt = "Today's charm";
          } else g = ghost();
          root.appendChild(g);
          const t = document.createElement('div'); t.className = 'dc-title';
          t.textContent = art ? 'Today’s charm!' : 'Good job!'; root.appendChild(t);
          const got = document.createElement('div'); got.className = 'dc-under';
          got.textContent = art ? 'きょうの チャームを ゲット！' : 'よくできました！'; root.appendChild(got);
          const en = document.createElement('div'); en.className = 'dc-sub dc-result-en';
          en.textContent = 'Well done! Daily Check complete.'; root.appendChild(en);
          if (test) en.textContent = 'You passed the Daily Test!';
          const sc = document.createElement('div'); sc.className = 'dc-result-score slam';
          sc.textContent = `${correct}/${day.quiz.length}`; root.appendChild(sc);
          if (correct === day.quiz.length) {
            const pf = document.createElement('div'); pf.className = 'dc-perfect';
            pf.textContent = 'Perfect!'; root.appendChild(pf);
          }
          g.classList.add('hop');
          sfx('finish');
          const sub = document.createElement('div'); sub.className = 'dc-sub';
          const currTile = CURR_TILES.find(c => c.id === content.curr);
          sub.textContent = `${pct}%  ·  ${currTile ? currTile.name : String(content.curr).toUpperCase()}`; root.appendChild(sub);

          const streakEl = document.createElement('div'); streakEl.className = 'dc-streak';
          streakEl.textContent = streakLabel(st);
          root.appendChild(streakEl);

          const b = document.createElement('button');
          b.className = 'dc-btn'; b.type = 'button'; b.textContent = doneLabel;
          b.style.marginTop = '22px';
          b.addEventListener('click', () => { teardown(); onDone(pct); });
          root.appendChild(b);

          // celebration burst from the ghost
          requestAnimationFrame(() => {
            const r = root.getBoundingClientRect();
            const gr = g.getBoundingClientRect();
            burst(root, gr.left + gr.width / 2 - r.left, gr.top + gr.height / 2 - r.top);
            const sr = sc.getBoundingClientRect();
            later(() => burst(root, sr.left + sr.width / 2 - r.left, sr.top + sr.height / 2 - r.top), 260);
            if (correct === day.quiz.length) {
              later(() => burst(root, sr.left - r.left, sr.top - r.top), 480);
              later(() => burst(root, sr.right - r.left, sr.top - r.top), 620);
            }
          });
        }

        function persistResult() {
          if (saving) return;
          saving = true;
          if (write('done', pct, content.curr, resultDay(), !!test)) {
            renderSuccess();
          } else {
            saving = false;
            renderSaveFailure();
          }
        }

        if (testSaved === true) renderSuccess();
        else if (testSaved === false) renderSaveFailure();
        else persistResult();
      }

      showQ();
    }

    // Journal retakes are locked to the curriculum of the first attempt.
    // A fresh check still shows the picker when no curriculum was supplied.
    if (fixedCurr) stepLoading(fixedCurr);
    else stepCurriculum();
  }

  /* Parent-facing weekly summary. Week identity (Sun–Sat) comes from CALENDAR;
     we only enumerate the 7 days inside that boundary — no week arithmetic.
     Returns: { days:[{key,st,attempts,isToday,isFuture}],
                doneCount, total:7, accuracyFirst, accuracyBest,
                hasRetakes, streak } */
  function weekSummary() {
    const cw = CALENDAR.getCurrentCurriculumWeek();
    const today = todayKey();
    const meta = _meta();
    const log = meta.checkIn || {};
    // Step 7 days from CALENDAR's weekStart, UTC-safe (mirrors calendar.js).
    const start = new Date(cw.weekStart + 'T00:00:00Z');
    const days = [];
    let doneCount = 0, firstSum = 0, firstN = 0,
        bestSum = 0, bestN = 0, hasRetakes = false;
    for (let i = 0; i < 7; i++) {
      const d = new Date(start); d.setUTCDate(d.getUTCDate() + i);
      const key = d.toISOString().slice(0, 10);
      const rec = log[key] || null;
      const summary = summarizeRecord(rec);
      const dayEvents = events(key);
      // A completed check wins the day outright: no skip or problem remains.
      const done = !!(rec && rec.st === 'done');
      const skipped = !done && (dayEvents.some(ev => ev.type === 'student_skip') || !!(rec && rec.st === 'skip'));
      const tech = !done && dayEvents.some(ev => ev.type === 'load_failure' || ev.type === 'save_failure');
      const st = rec && rec.st === 'done' ? 'done' : skipped ? 'skip' : tech ? 'tech' : null;
      if (st === 'done') {
        doneCount++;
        if (summary.first != null) {
          firstSum += summary.first;
          firstN++;
          bestSum += summary.best;
          bestN++;
        }
        if (summary.hasRetakes) hasRetakes = true;
      }
      days.push({
        key, st, skipped, tech,
        attempts: summary.attempts,
        isToday: key === today,
        isFuture: today ? key > today : false
      });
    }
    const accuracyFirst = firstN ? Math.round(firstSum / firstN) : null;
    const accuracyBest  = bestN  ? Math.round(bestSum / bestN)   : null;
    return {
      days, doneCount, total: 7,
      accuracy: accuracyFirst, // compatibility for existing consumers
      accuracyFirst,
      accuracyBest,
      hasRetakes,
      streak: streak()
    };
  }

  /* ── Public surface ──────────────────────────────────────────────────── */
  return {
    // state
    isDoneToday, recordFor, todaySummary, todayState, streak, streakLabel, knownCurr, todayKey,
    // records
    markDone: (pct, curr) => write('done', pct, curr),
    // "Skip today", confirmed by the student. Never written into checkIn.
    markSkip: (curr) => recordEvent('student_skip', curr),
    recordEvent, events, EVENT_TYPES,
    // content
    loadContent, buildDay, weekInfo, audioUrl, weekSummary,
    // shared with js/daily-test.js
    makeQuizItem, seededShuffle, dealPosition,
    // runner
    run,
    // constants
    _cfg: {
      PER_STEP, QUIZ_LEN, QUIZ_CHOICES, TYPES,
      SPACED_REVIEW_MIN_WEEKS, SPACED_REVIEW_MAX_WEEKS
    }
  };
})();
