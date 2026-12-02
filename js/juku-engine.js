
// js/juku-engine.js
// English Juku — the clock. Load AFTER calendar.js and juku-config.js.
//
// Core principle: THERE ARE NO TIMERS. The wall clock (Tokyo) is the only
// state. Phase is derived from (now − slot start) every second. Refresh,
// crash, or late arrival all self-heal because nothing is counted, only read.

(function () {
  'use strict';

  const CFG = window.JUKU_CONFIG;
  const SAVE_BASE   = 'booha_juku_save';
  const JUKU_EPOCH  = 2;     // key generation, independent of ADVENTURE_EPOCH
  const SLOT_KEY    = 'booha_juku_slot';   // sessionStorage: today's chosen slot
  const KEY_USER_ID = 'booha_userid';

  // Juku records are scoped to the logged-in student. There is deliberately
  // NO legacy adoption here: Juku runs on shared classroom tablets, where
  // inheriting an anonymous record would attribute one student's exam to
  // another. An unidentified student gets a clean record instead.
  function jukuUid() {
    try { return localStorage.getItem(KEY_USER_ID) || ''; } catch (e) { return ''; }
  }
  
  // Null when unidentified — juku.html is token-gated, so no identity means a
  // broken session. An assessment record written to an unscoped key on a shared
  // classroom tablet attributes one student's exam to another.
  function saveKey() {
    const uid = jukuUid();
    return uid ? `${SAVE_BASE}:v${JUKU_EPOCH}:${uid}` : null;
  }

  // ── Tokyo clock ──────────────────────────────────────────
  // Week arithmetic stays in calendar.js (the authority). Time-of-day in
  // Tokyo is computed here via Intl so device timezone settings are ignored.
  // Dev time machine (b_1730) applies an offset anchored at activation, so
  // the overridden clock still advances in real time.

  let _tmOffsetMs = 0;         // 0 = real time
  let _tmWeekday = null;       // null = real Tokyo weekday

  function tokyoNow() {
    const real = new Date(Date.now() + _tmOffsetMs);
    // Parts of "now" as seen in Asia/Tokyo
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tokyo',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hour12: false
    }).formatToParts(real);
    const get = t => parts.find(p => p.type === t).value;
    const y = +get('year'), mo = +get('month'), d = +get('day');
    return {
      y, mo, d,
      // Date.UTC turns the already-resolved Tokyo calendar date into a
      // timezone-neutral weekday lookup (0=Sunday … 6=Saturday).
      weekday: _tmWeekday === null
        ? new Date(Date.UTC(y, mo - 1, d)).getUTCDay()
        : _tmWeekday,
      h: +get('hour') % 24, mi: +get('minute'), s: +get('second'),
      dateStr: `${get('year')}-${get('month')}-${get('day')}`,
      minOfDay: (+get('hour') % 24) * 60 + (+get('minute')),
      secOfDay: (+get('hour') % 24) * 3600 + (+get('minute')) * 60 + (+get('second'))
    };
  }

  // ── Schedule math ────────────────────────────────────────

  function parseHM(hm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hm || ''));
    if (!m || +m[1] > 23 || +m[2] > 59) {
      throw new Error(`[JUKU] Invalid schedule time: ${String(hm)}`);
    }
    return (+m[1]) * 60 + (+m[2]);   // minutes from midnight
  }

  const TOTAL_MIN = CFG.phases.reduce((a, p) => a + p.min, 0);

  // Cumulative start minute of each phase within the lesson
  const PHASE_OFFSETS = (() => {
    let acc = 0;
    return CFG.phases.map(p => { const o = acc; acc += p.min; return o; });
  })();

  // Resolve engine state for a slot at a given Tokyo second-of-day.
  // Returns { state, phase?, phaseIdx?, phaseElapsedSec?, phaseRemainSec?,
  //           lessonElapsedSec?, secToStart? }
  // state: 'before-day' | 'before' | 'lobby' | 'phase' | 'closed'
  function resolve(slot, tk) {
    const startSec = parseHM(slot.start) * 60;
    if (Number.isInteger(slot.day) && tk.weekday !== slot.day) {
      return { state: 'before-day', requiredDay: slot.day };
    }
    const lobbySec = startSec - CFG.lobbyOpenMin * 60;
    const endSec   = startSec + TOTAL_MIN * 60;
    const now      = tk.secOfDay;

    if (now < lobbySec) return { state: 'before', secToStart: startSec - now };
    if (now < startSec) return { state: 'lobby',  secToStart: startSec - now };
    if (now >= endSec)  return { state: 'closed' };

    const lessonElapsedSec = now - startSec;
    const lessonElapsedMin = lessonElapsedSec / 60;
    let idx = CFG.phases.length - 1;
    for (let i = 0; i < CFG.phases.length; i++) {
      if (lessonElapsedMin < PHASE_OFFSETS[i] + CFG.phases[i].min) { idx = i; break; }
    }
    const phaseStartSec = PHASE_OFFSETS[idx] * 60;
    return {
      state: 'phase',
      phase: CFG.phases[idx],
      phaseIdx: idx,
      lessonElapsedSec,
      phaseElapsedSec: lessonElapsedSec - phaseStartSec,
      phaseRemainSec: (PHASE_OFFSETS[idx] + CFG.phases[idx].min) * 60 - lessonElapsedSec
    };
  }

  // ── Slot selection ───────────────────────────────────────
  // Chosen slot persists for the day in sessionStorage. If exactly one
  // slot's window contains "now", it is auto-selected (a student opening
  // the app mid-class lands in their lesson without a menu).

  let _slot = null;

  function loadSlotChoice(tk) {
    try {
      const raw = sessionStorage.getItem(SLOT_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (obj.date !== tk.dateStr || obj.uid !== jukuUid()) {
        sessionStorage.removeItem(SLOT_KEY);
        return null;
      }
      return CFG.slots.find(s => s.id === obj.id) || null;
    } catch (e) { return null; }
  }

  function selectSlot(id) {
    const tk = tokyoNow();
    const slot = CFG.slots.find(s => s.id === id);
    if (!slot) return null;
    _slot = slot;
    try {
      sessionStorage.setItem(SLOT_KEY, JSON.stringify({
        id: slot.id, date: tk.dateStr, uid: jukuUid()
      }));
    } catch (e) {}
    return slot;
  }

  function autoSlot(tk) {
    const live = CFG.slots.filter(s => {
      const r = resolve(s, tk);
      return r.state === 'phase' || r.state === 'lobby';
    });
    return live.length === 1 ? live[0] : null;
  }

  // ── Seeded RNG (mulberry32 over a string hash) ───────────
 // Broadcast phases: seed = weekId   (every device identical)
  // Test phases:      seed = booha_userid — stable for the life of the
  //                   account, so a re-login no longer reshuffles order.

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

  function studentSeedBase() {
    // Per-student and stable for the life of the account: the Wix record _id.
    // Replaces the token, which rotated on every login and reshuffled question
    // order mid-term, and whose 'anon' fallback collided across all devices.
    // A practice run adds its run id, so every practice run shuffles fresh.
    const base = jukuUid() || (localStorage.getItem('booha_token') || 'anon');
    return _practiceRun ? `${base}|${_practiceRun.id}` : base;
  }

  // calendar.js intentionally exposes a human-friendly weekId such as
  // "july-w1". Juku records and randomization need an occurrence key that
  // cannot collide with the same curriculum week next year.
  function curriculumWeekKey(cw) {
    if (_practiceRun) {
      cw = cw || _practiceRun.cw;
      return `practice:${_practiceRun.id}|${cw.weekId}`;
    }
    cw = cw || window.CALENDAR.getCurrentCurriculumWeek();
    return `${cw.weekStart}|${cw.weekId}`;
  }

  // The week whose content the tests load: the real calendar week in class,
  // the run's chosen past week in practice.
  function contentCw() {
    return _practiceRun ? _practiceRun.cw : window.CALENDAR.getCurrentCurriculumWeek();
  }

  // ── Save file (booha_juku_save) ──────────────────────────
  // Its own key: the Juku world is quarantined from booha_save entirely.
  // Items are written the moment they are committed; the report is
  // computed once in the results phase and then locked.

  function loadSave() {
    const k = saveKey();
    try {
      const s = JSON.parse((k && localStorage.getItem(k)) || '{"v":1,"weeks":{}}');
      if (!s.v) s.v = 1;
      if (!s.weeks) s.weeks = {};
      return s;
    }
    catch (e) {
      // Preserve malformed records before a later successful write replaces
      // the active key. The quarantined raw blob can be recovered manually.
      console.error('[JUKU] Save parse failed; quarantining raw data:', e);
      try {
        const raw = k && localStorage.getItem(k);
        if (raw) localStorage.setItem(`${k}:corrupt:${Date.now()}`, raw);
      } catch (_) {}
      return { v: 1, weeks: {} };
    }
  }
  
  function writeSave(s) {
    
    const k = saveKey();
    if (!k) {
      console.error('[JUKU] Save write BLOCKED — no identity.');
      document.dispatchEvent(new CustomEvent('juku:saveFailed', { detail: { error: 'NO_IDENTITY' } }));
      return false;
    }
    
    try {
      localStorage.setItem(k, JSON.stringify(s));
      document.dispatchEvent(new Event('juku:saved'));
      return true;
      
    } catch (e) {
      // Quota or private-mode failure. Silently swallowing this meant a student
      // could sit a full 90-minute exam with nothing being recorded.
      console.error('[JUKU] Save write FAILED:', e);
      document.dispatchEvent(new CustomEvent('juku:saveFailed', { detail: { error: String(e) } }));
      return false;
    }
  }

  // ── Teacher check-in ─────────────────────────────────────
  // Only a device the teacher checked in with the teacher PIN records a
  // class run. Until then every class write goes to an unrecorded scratch
  // copy in sessionStorage: the student can still sit the test (at home,
  // or before check-in), but nothing reaches the class save or the cloud,
  // and no report can be approved. Checking in moves the scratch copy into
  // the class save, so a student checked in late keeps their answers.

  const SCRATCH_BASE = 'booha_juku_unrecorded';

  // A check-in belongs to the DEVICE the teacher typed the PIN on, not just
  // to the student: the week record syncs, so a stamp alone would let a
  // student checked in on a classroom iPad keep recording at home. Each
  // device keeps its own id (never synced); a class run records only where
  // that id is on the week's check-in list. A replacement device is simply
  // checked in again and joins the list.
  const DEVICE_KEY = 'booha_juku_device:v1';

  function deviceId() {
    try {
      let id = localStorage.getItem(DEVICE_KEY);
      if (!id) {
        id = 'jd-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
        localStorage.setItem(DEVICE_KEY, id);
      }
      return id;
    } catch (e) { return null; }
  }

  function checkedInHere(w) {
    const id = deviceId();
    return !!(id && w && w.checkIn && Array.isArray(w.checkIn.devices) &&
              w.checkIn.devices.includes(id));
  }

  function itemCount(sec) { return ((sec && sec.items) || []).length; }

  // Fold the unrecorded copy (this device, this lesson) into the saved
  // record at check-in. Nothing the student just answered is thrown away:
  // a section, survey or prediction only the copy has is taken, and where
  // both have a section the one with more answers wins.
  // A week the teacher already finalized (approved or denied) is never
  // changed: the device only joins the check-in list. Otherwise, any
  // provisional score is dropped whenever the answers or the content status
  // change, so results recompute it from the merged evidence (results
  // compute-if-null). A copy that saw the content fail must never leave an
  // old score sitting beside that failure.
  function mergeIntoRecord(rec, copy) {
    if (!copy || rec.finalReport) return rec;
    const evidence = () => JSON.stringify([rec.sections || {}, rec.survey || null,
      rec.prediction || null, rec.contentStatus || null]);
    const before = evidence();
    rec.sections = rec.sections || {};
    Object.keys(copy.sections || {}).forEach(id => {
      if (itemCount(copy.sections[id]) > itemCount(rec.sections[id])) rec.sections[id] = copy.sections[id];
      else if (!rec.sections[id]) rec.sections[id] = copy.sections[id];
    });
    ['survey', 'prediction', 'attendance', 'contentStatus'].forEach(k => {
      if (!rec[k] && copy[k]) rec[k] = copy[k];
    });
    if (rec.survey && copy.survey && !rec.survey.submitted && copy.survey.submitted) rec.survey = copy.survey;
    if (evidence() !== before) rec.report = null;
    return rec;
  }

  function scratchKey() {
    const uid = jukuUid();
    return uid ? `${SCRATCH_BASE}:v1:${uid}` : null;
  }

  function loadScratch() {
    const k = scratchKey();
    try { return k ? JSON.parse(sessionStorage.getItem(k) || 'null') : null; }
    catch (e) { return null; }
  }

  function writeScratch(sc) {
    const k = scratchKey();
    if (!k) return false;
    try { sessionStorage.setItem(k, JSON.stringify(sc)); return true; }
    catch (e) { console.error('[JUKU] Unrecorded copy write failed:', e); return false; }
  }

  function clearScratch() {
    const k = scratchKey();
    try { if (k) sessionStorage.removeItem(k); } catch (e) {}
  }

  function newWeek(cw, occurrenceKey) {
    return {
      weekId: cw.weekId, weekStart: cw.weekStart, year: cw.year,
      occurrenceKey, monthSlug: cw.monthSlug, weekNumber: cw.weekNumber,
      slot: _slot ? _slot.id : null,
      curriculum: _slot ? _slot.curriculum : null,
      survey: null, prediction: null,
      sections: {}, behavioral: {}, report: null
    };
  }

  function classWeekKey() {
    // calendar.js is the week authority — never derive weeks here.
    // Records key by week + slot: a shared tablet serving the 17:00 and
    // 19:00 classes on the same day can never collide.
    if (!window.CALENDAR || typeof CALENDAR.getCurrentCurriculumWeek !== 'function') {
      throw new Error('[JUKU] Cannot open a week record before CALENDAR is ready.');
    }
    if (!_slot) {
      throw new Error('[JUKU] Cannot open a week record before a class slot is selected.');
    }
    const uid = jukuUid();
    if (!uid) {
      throw new Error('[JUKU] Cannot open a week record without a student identity.');
    }

    const cw = window.CALENDAR.getCurrentCurriculumWeek();
    const occurrenceKey = curriculumWeekKey(cw);
    return { cw, occurrenceKey, key: `${occurrenceKey}|${_slot.id}|${uid}` };
  }

  function weekRecord() {
    if (_practiceRun) return practiceWeekRecord();
    const { cw, occurrenceKey, key } = classWeekKey();
    const s = loadSave();
    if (!s.weeks[key] || !checkedInHere(s.weeks[key])) {
      // Not checked in on THIS device: the unrecorded copy, never the class
      // save (even when the record itself was checked in somewhere else).
      let sc = loadScratch();
      if (!sc || sc.key !== key) {
        sc = { key, week: Object.assign(newWeek(cw, occurrenceKey), { unrecorded: true }) };
        writeScratch(sc);
      }
      return { save: sc, week: sc.week, weekId: cw.weekId, occurrenceKey, scratch: true };
    }
    return { save: s, week: s.weeks[key], weekId: cw.weekId, occurrenceKey };
  }

  function isCheckedIn() {
    if (_practiceRun || !_slot || !jukuUid()) return false;
    try {
      const { key } = classWeekKey();
      return checkedInHere(loadSave().weeks[key]);
    } catch (e) { return false; }
  }

  // Call only after BoohaSync.verifyTeacherPin succeeded on this device.
  function checkIn() {
    if (_practiceRun || !_slot) return false;
    let k;
    try { k = classWeekKey(); } catch (e) { reportRuntimeFailure('Check-in failed', e); return false; }
    const id = deviceId();
    if (!id) { reportRuntimeFailure('Check-in failed', new Error('no device id')); return false; }
    const s = loadSave();
    const sc = loadScratch();
    const copy = sc && sc.key === k.key ? sc.week : null;
    if (!s.weeks[k.key]) {
      s.weeks[k.key] = copy || newWeek(k.cw, k.occurrenceKey);
    } else {
      // An existing record (checked in on another device, or made by an
      // older app version) keeps its answers and gains this device's.
      mergeIntoRecord(s.weeks[k.key], copy);
    }
    const w = s.weeks[k.key];
    delete w.unrecorded;
    if (!w.checkIn) w.checkIn = { at: Date.now(), slot: _slot.id, by: 'teacher-pin', devices: [] };
    if (!Array.isArray(w.checkIn.devices)) w.checkIn.devices = [];
    if (!w.checkIn.devices.includes(id)) w.checkIn.devices.push(id);
    w.checkIn.lastAt = Date.now();
    if (!writeSave(s)) return false;
    clearScratch();
    _lastKey = '';            // re-render the current screen as recorded
    tick();
    return true;
  }
  

  function reportRuntimeFailure(context, error) {
    const message = error && error.message ? error.message : String(error);
    console.error(`[JUKU] ${context}:`, message);
    document.dispatchEvent(new CustomEvent('juku:saveFailed',
      { detail: { error: message } }));
  }

  // Event handlers sometimes need to read before they can commit. Give those
  // paths the same fail-closed contract as patchWeek instead of letting a
  // broken invariant escape as an uncaught click-handler exception.
  function tryWeekRecord(context) {
    try {
      return weekRecord();
    } catch (e) {
      reportRuntimeFailure(context || 'Cannot open week record', e);
      return null;
    }
  }

// Returns null when the write did not land. Callers in the answer-commit
  // path MUST check: a mutated in-memory object with no successful write is
  // exactly the state where a student sees an accepted answer that was never
  // recorded. writeSave() dispatches juku:saveFailed for the banner; the null
  // return is what lets the commit flow refuse to advance.
  function patchWeek(fn) {
    const rec = tryWeekRecord('Cannot open week record for commit');
    if (!rec) return null;
    fn(rec.week);
    const ok = rec.practice ? writePractice(rec.save)
      : rec.scratch ? writeScratch(rec.save) : writeSave(rec.save);
    return ok ? rec.week : null;
  }


  // ── Practice runs ────────────────────────────────────────
  // The same test on a random past week, any time outside class. A run lives
  // in its own per-student key on this device: never synced, never reported,
  // never shown in the profile. The class record (saveKey) is never touched:
  // weekRecord/patchWeek route here while a run is active, and practice
  // writes never dispatch juku:saved (the sync trigger).
  //
  // Practice sections jump ahead when finished; class sections wait.
  // Leaving for longer than PRACTICE_STALE_MS with at least one answer
  // counts as a bail. A refresh inside that window resumes the run.

  const PRACTICE_BASE = 'booha_juku_practice';
  const PRACTICE_STALE_MS = 3 * 60 * 1000;
  const PRACTICE_BEAT_MS = 15 * 1000;
  const MONTH_SLUGS = ['january', 'february', 'march', 'april', 'may', 'june',
    'july', 'august', 'september', 'october', 'november', 'december'];
  const MONTH_LABELS = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];

  let _practiceRun = null;   // the active run, refreshed every tick
  let _lastBeat = 0;

  function pageVisible() {
    try { return document.visibilityState !== 'hidden'; } catch (e) { return true; }
  }

  function practiceKey() {
    const uid = jukuUid();
    return uid ? `${PRACTICE_BASE}:v1:${uid}` : null;
  }

  function emptyPractice() {
    return { v: 1, finished: 0, bailed: 0, last: null, lastWeekId: null,
             curriculum: null, length: null, run: null };
  }

  function loadPractice() {
    const k = practiceKey();
    if (!k) return null;
    try {
      const raw = localStorage.getItem(k);
      return Object.assign(emptyPractice(), raw ? JSON.parse(raw) : {});
    } catch (e) {
      // A broken board is not worth an exam-grade quarantine: start fresh.
      console.error('[JUKU] Practice board unreadable; starting fresh:', e);
      return emptyPractice();
    }
  }

  function writePractice(p) {
    const k = practiceKey();
    if (!k || !p) return false;
    try {
      localStorage.setItem(k, JSON.stringify(p));
      document.dispatchEvent(new Event('juku:practiceSaved'));
      return true;
    } catch (e) {
      console.error('[JUKU] Practice write failed:', e);
      return false;
    }
  }

  function practiceWeekRecord() {
    const p = loadPractice();
    if (!p || !p.run) throw new Error('[JUKU] No practice run is active.');
    return { save: p, week: p.run.week, weekId: p.run.cw.weekId,
             occurrenceKey: p.run.week.occurrenceKey, practice: true };
  }

  // A real answer is anything the student did. Dictation's clock saves a
  // blank item when time runs out (forced, nothing placed): that is not an
  // answer, so it never turns quitting into a bail or an idle run into a finish.
  function realAnswer(it) {
    return !!it && !(it.forced && !String(it.ans == null ? '' : it.ans).trim());
  }

  function practiceAnswered(run) {
    const secs = (run && run.week && run.week.sections) || {};
    return Object.keys(secs).reduce((n, id) =>
      n + (((secs[id] && secs[id].items) || []).filter(realAnswer).length), 0);
  }

  function classLive(tk) {
    tk = tk || tokyoNow();
    return CFG.slots.some(s => {
      const r = resolve(s, tk);
      return r.state === 'lobby' || r.state === 'phase';
    });
  }

  function practiceSettings(length) {
    const P = CFG.practice || {};
    return (P.lengths || {})[length || (_practiceRun && _practiceRun.length)] || null;
  }

  function practiceCurricula() {
    const seen = [];
    CFG.slots.forEach(s => { if (!seen.includes(s.curriculum)) seen.push(s.curriculum); });
    return seen;
  }

  // Academic week index 1..48 (month * 4 + week), same as calendar.js.
  function weekFromIndex(i, cw) {
    const month = Math.ceil(i / 4);
    const weekNumber = ((i - 1) % 4) + 1;
    const slug = MONTH_SLUGS[month - 1];
    const nowIdx = (cw.month - 1) * 4 + CFG.content.contentWeek(cw);
    return {
      year: i < nowIdx ? cw.year : cw.year - 1,
      month, monthSlug: slug, monthLabel: MONTH_LABELS[month - 1],
      weekNumber, weekId: `${slug}-w${weekNumber}`,
      weekStart: null, practice: true
    };
  }

  // Every week already covered this year. Early in the year, when there is
  // almost nothing yet, last year's weeks join (the curricula repeat
  // yearly) except the one matching this week, which is this week's test.
  function practicePool(cw) {
    cw = cw || window.CALENDAR.getCurrentCurriculumWeek();
    const nowIdx = (cw.month - 1) * 4 + CFG.content.contentWeek(cw);
    const minPool = (CFG.practice && CFG.practice.minPool) || 4;
    const idx = [];
    for (let i = 1; i < nowIdx; i++) idx.push(i);
    if (idx.length < minPool) for (let i = nowIdx + 1; i <= 48; i++) idx.push(i);
    return idx.map(i => weekFromIndex(i, cw));
  }

  function practicePhases(curr, length) {
    const L = practiceSettings(length);
    const D = CFG.content.dictation;
    const prof = dictProfile(curr, length);
    const dictSec = prof.words * prof.wordSec + D.transitionSec +
                    prof.sentences * prof.sentenceSec + 5;
    const base = id => CFG.phases.find(p => p.id === id) || {};
    const out = L.phases.map(ph => {
      const b = base(ph.id);
      return { id: ph.id, kind: b.kind, jp: b.jp, en: b.en,
               sec: ph.id === 'dictation' ? dictSec : Math.round(ph.min * 60) };
    });
    const r = base('results');
    out.push({ id: 'results', kind: 'results', jp: r.jp, en: r.en, sec: null });
    return out;
  }

  function practiceElapsedSec(run) {
    return Math.max(0,
      (Date.now() - run.startedAt) / 1000 * (run.speed || 1) + (run.skipSec || 0));
  }

  // Same shape as resolve(), on the run's own clock. Results never ends.
  function resolvePractice(run) {
    const el = practiceElapsedSec(run);
    let acc = 0;
    for (let i = 0; i < run.phases.length; i++) {
      const ph = run.phases[i];
      if (ph.sec === null || el < acc + ph.sec) {
        return {
          state: 'phase', practice: !run.rehearsal, rehearsal: !!run.rehearsal,
          sandbox: true, phase: ph, phaseIdx: i,
          lessonElapsedSec: el, phaseElapsedSec: el - acc,
          phaseRemainSec: ph.sec === null ? null : acc + ph.sec - el
        };
      }
      acc += ph.sec;
    }
    return { state: 'phase', practice: !run.rehearsal, rehearsal: !!run.rehearsal,
             sandbox: true, phase: run.phases[run.phases.length - 1],
             phaseIdx: run.phases.length - 1, lessonElapsedSec: el,
             phaseElapsedSec: 0, phaseRemainSec: null };
  }

  // On page load and before a new run: a finished run has been seen, and
  // a run left alone too long is over (a bail if anything was answered).
  function settlePractice(p) {
    if (!p || !p.run) return false;
    const r = p.run;
    if (r.finished) { p.run = null; return true; }
    if (Date.now() - (r.seenAt || r.startedAt) > PRACTICE_STALE_MS) {
      if (!r.rehearsal && practiceAnswered(r) >= 1) p.bailed++;
      p.run = null;
      return true;
    }
    return false;
  }

  // The away half of settlePractice, for the live tick: a finished run's
  // results stay on screen; an unfinished run left too long ends.
  function expireIfAway(p) {
    const r = p && p.run;
    if (!r || r.finished) return false;
    if (Date.now() - (r.seenAt || r.startedAt) <= PRACTICE_STALE_MS) return false;
    if (!r.rehearsal && practiceAnswered(r) >= 1) p.bailed++;
    p.run = null;
    return true;
  }

  function practiceStart(curr, length) {
    if (!jukuUid() || classLive()) return false;
    if (!practiceSettings(length) || !practiceCurricula().includes(curr)) return false;
    const p = loadPractice();
    settlePractice(p);
    const pool = practicePool();
    const choices = pool.length > 1 ? pool.filter(w => w.weekId !== p.lastWeekId) : pool;
    if (!choices.length) return false;
    const cw = choices[Math.floor(Math.random() * choices.length)];
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    p.curriculum = curr;
    p.length = length;
    p.run = {
      id, startedAt: Date.now(), seenAt: Date.now(), skipSec: 0,
      length, curriculum: curr, cw, finished: false,
      phases: practicePhases(curr, length),
      week: {
        weekId: cw.weekId, monthSlug: cw.monthSlug, weekNumber: cw.weekNumber,
        year: cw.year, occurrenceKey: `practice:${id}|${cw.weekId}`,
        slot: 'practice', curriculum: curr, practice: true,
        survey: null, prediction: null, sections: {}, behavioral: {}, report: null
      }
    };
    if (!writePractice(p)) return false;
    _lastKey = '';
    tick();
    return true;
  }

  // Jump the run's clock forward. A finished section skips to the next
  // one; a locked dictation item skips to the next item.
  function practiceAdvance(sec) {
    const p = loadPractice();
    if (!p || !p.run || !(sec > 0)) return false;
    p.run.skipSec = (p.run.skipSec || 0) + sec;
    if (!writePractice(p)) return false;
    tick();
    return true;
  }

  function practiceNext() {
    if (!_practiceRun) return false;
    const r = resolvePractice(_practiceRun);
    return r.phaseRemainSec === null ? false : practiceAdvance(r.phaseRemainSec + 0.05);
  }

  // Results reached: count it once and keep the latest summary only.
  // A run with no answers at all still reaches its results (and leaving
  // them is not a bail), but it is not a finish: the counter and the
  // latest-run board keep the student's last real run.
  function practiceFinish(summary) {
    const p = loadPractice();
    if (!p || !p.run) return null;
    if (p.run.rehearsal) return p;
    if (!p.run.finished) {
      p.run.finished = true;
      if (practiceAnswered(p.run) >= 1) {
        p.finished++;
        p.last = summary;
        p.lastWeekId = p.run.cw.weekId;
      } else {
        p.run.empty = true;
      }
      if (!writePractice(p)) return null;
    }
    return p;
  }

  // Quit mid-run (bail if anything was answered) or leave the results.
  function practiceQuit() {
    const p = loadPractice();
    if (!p || !p.run) return false;
    if (!p.run.rehearsal && !p.run.finished && practiceAnswered(p.run) >= 1) p.bailed++;
    p.run = null;
    writePractice(p);
    _lastKey = '';
    tick();
    return true;
  }

  function practiceSlot(run) {
    if (run.rehearsal) {
      const real = CFG.slots.find(s => s.curriculum === run.curriculum) || {};
      return { id: 'rehearsal', rehearsal: true, curriculum: run.curriculum,
               label: `${real.label || run.curriculum} (リハーサル)` };
    }
    const labels = (CFG.practice && CFG.practice.labels) || {};
    return { id: 'practice', practice: true, curriculum: run.curriculum,
             label: labels[run.curriculum] || run.curriculum };
  }

  // ── Fresh guest reset ────────────────────────────────────
  // For trial accounts (Tester One / Tester Two) passed from guest to guest.
  // Nothing is deleted from the class save: every record is renamed
  // archived:<time>:<old key> and flagged, so the next guest starts clean,
  // the profile and trophy case hide them, and the save never looks empty
  // to sync (an empty juku save would reinstall the cloud copy). The
  // device-only practice board and unrecorded copy are simply cleared.

  function firstName() {
    try { return String(localStorage.getItem('booha_first_name') || '').trim(); }
    catch (e) { return ''; }
  }

  function isGuestAccount() {
    const name = firstName().toLowerCase();
    const prefixes = (CFG.guestReset && CFG.guestReset.namePrefixes) || [];
    return !!name && prefixes.some(p => name.startsWith(String(p).toLowerCase()));
  }

  function guestSummary() {
    const s = loadSave();
    const live = Object.values(s.weeks || {}).filter(w => w && !w.archived);
    const p = loadPractice() || {};
    return {
      name: firstName(), allowed: isGuestAccount(),
      records: live.length,
      reports: live.filter(w => w.finalReport).length,
      practiceFinished: p.finished || 0, practiceBailed: p.bailed || 0
    };
  }

  // Call only from the PIN-unlocked teacher tools.
  function guestReset() {
    if (!jukuUid() || !isGuestAccount() || classLive()) return null;
    const s = loadSave();
    const at = Date.now();
    const weeks = {};
    let archived = 0;
    Object.keys(s.weeks || {}).forEach(k => {
      const w = s.weeks[k];
      if (!w || w.archived) { weeks[k] = w; return; }
      weeks[`archived:${at}:${k}`] = Object.assign({}, w, { archived: { at, by: 'guest-reset' } });
      archived++;
    });
    if (archived) {
      s.weeks = weeks;
      if (!writeSave(s)) return null;
    }
    try { const k = practiceKey(); if (k) localStorage.removeItem(k); } catch (e) {}
    clearScratch();
    try { sessionStorage.removeItem(SLOT_KEY); } catch (e) {}
    _practiceRun = null;
    _slot = null;
    _lastKey = '';
    return { archived };
  }

  // ── Teacher rehearsal ────────────────────────────────────
  // The real class (this week's content, class timing, sections that wait)
  // started now, at any phase, at 1×/5×/10×/30× speed. Sandboxed exactly
  // like practice: device-only, never synced, never on the practice board.
  // The page only offers it after the teacher PIN.

  function rehearsalStart(curr, startPhaseId, speed, autopilot) {
    if (!jukuUid() || classLive()) return false;
    if (!practiceCurricula().includes(curr)) return false;
    const p = loadPractice();
    settlePractice(p);
    const cw = window.CALENDAR.getCurrentCurriculumWeek();
    const id = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const phases = CFG.phases.map(ph => ({ id: ph.id, kind: ph.kind, jp: ph.jp, en: ph.en,
      sec: ph.kind === 'results' ? null : ph.min * 60 }));
    const startIdx = Math.max(0, phases.findIndex(ph => ph.id === startPhaseId));
    const skipSec = phases.slice(0, startIdx).reduce((a, ph) => a + ph.sec, 0);
    p.run = {
      id, rehearsal: true, startedAt: Date.now(), seenAt: Date.now(),
      skipSec, speed: Number(speed) || 1, length: null, curriculum: curr,
      autopilot: autopilot || 'off',
      cw: Object.assign({}, cw), finished: false, phases,
      week: Object.assign({}, {
        weekId: cw.weekId, monthSlug: cw.monthSlug, weekNumber: cw.weekNumber,
        year: cw.year, occurrenceKey: `practice:${id}|${cw.weekId}`,
        slot: 'rehearsal', curriculum: curr, rehearsal: true,
        survey: null, prediction: null, sections: {}, behavioral: {}, report: null
      })
    };
    if (!writePractice(p)) return false;
    _lastKey = '';
    tick();
    return true;
  }

  // Autopilot profile for the running rehearsal (js/juku-autopilot.js).
  function rehearsalAutopilot(profile) {
    const p = loadPractice();
    if (!p || !p.run || !p.run.rehearsal) return false;
    p.run.autopilot = profile || 'off';
    if (!writePractice(p)) return false;
    tick();
    return true;
  }

  // Change speed without jumping: bank the elapsed time, restart the clock.
  function rehearsalSpeed(speed) {
    const p = loadPractice();
    if (!p || !p.run || !p.run.rehearsal) return false;
    p.run.skipSec = practiceElapsedSec(p.run);
    p.run.startedAt = Date.now();
    p.run.speed = Number(speed) || 1;
    if (!writePractice(p)) return false;
    tick();
    return true;
  }

  // Item counts and dictation profile for the active session.
  function counts() {
    const L = _practiceRun ? practiceSettings() : null;
    return Object.assign({}, CFG.content.counts || {}, (L && L.counts) || {});
  }

  function dictProfile(curr, length) {
    const D = CFG.content.dictation || {};
    const base = (D.profiles && D.profiles[curr]) || D;
    const L = length ? practiceSettings(length)
                     : (_practiceRun ? practiceSettings() : null);
    const over = L && L.dictation && L.dictation[curr];
    return over ? Object.assign({}, base, over) : base;
  }

  function phases() {
    return _practiceRun ? _practiceRun.phases : CFG.phases;
  }

  // ── Tick loop ────────────────────────────────────────────
  // Re-render on phase change; per-second update callbacks otherwise.

  let _lastKey = '';
  let _onPhaseChange = null;  // (resolution, slot) => void   full re-render
  let _onTick = null;         // (resolution, slot, tk) => void  countdown updates

  function tick() {
    const tk = tokyoNow();

    // Practice first: class time wins, so a live class drops an unfinished
    // practice run without counting a bail.
    const p = practiceKey() ? loadPractice() : null;
    if (p && p.run && classLive(tk)) {
      p.run = null;
      writePractice(p);
    }
    // Same away rule as a reload: a tab that slept or sat in the background
    // longer than PRACTICE_STALE_MS ends the run (a bail if anything was
    // answered) instead of quietly resuming or jumping to results.
    if (p && p.run && expireIfAway(p)) writePractice(p);
    if (p && p.run) {
      _practiceRun = p.run;
      // Only a visible page counts as "here": a hidden tab whose timers
      // keep firing must not keep the run alive.
      if (!p.run.finished && pageVisible() && Date.now() - _lastBeat > PRACTICE_BEAT_MS) {
        p.run.seenAt = Date.now();
        _lastBeat = Date.now();
        writePractice(p);
      }
      dispatch(resolvePractice(p.run), practiceSlot(p.run),
               r => `practice|${p.run.id}|${r.phaseIdx}`, tk);
      return;
    }
    _practiceRun = null;

    if (!_slot) _slot = loadSlotChoice(tk) || autoSlot(tk);

    const res = _slot ? resolve(_slot, tk) : { state: 'menu' };
    dispatch(res, _slot, r => _slot
      ? `${_slot.id}|${r.state}|${r.phaseIdx !== undefined ? r.phaseIdx : ''}`
      : 'menu', tk);
  }

  function dispatch(res, slot, keyOf, tk) {
    const key = keyOf(res);
    if (key !== _lastKey) {
      _lastKey = key;
      if (_onPhaseChange) {
        try {
          _onPhaseChange(res, slot);
        } catch (e) {
          // The key was already advanced. Clear it so a transient render
          // failure retries on the next wall-clock tick instead of leaving
          // the phase blank permanently.
          reportRuntimeFailure('Phase render failed; retrying next tick', e);
          _lastKey = '';
        }
      }
    }
    if (_onTick) {
      try {
        _onTick(res, slot, tk);
      } catch (e) {
        // Tick work is naturally retried one second later. Catching here also
        // protects dictation reads, which occur outside the phase renderer.
        reportRuntimeFailure('Tick update failed; retrying next tick', e);
      }
    }
  }

  function start(onPhaseChange, onTick) {
    _onPhaseChange = onPhaseChange;
    _onTick = onTick;
    const p = practiceKey() ? loadPractice() : null;
    // Class time first: a run open when the class starts is dropped, never a bail.
    if (p && p.run && classLive()) { p.run = null; writePractice(p); }
    else if (settlePractice(p)) writePractice(p);
    tick();
    setInterval(tick, 1000);
  }

  // ── Dev time machine ─────────────────────────────────────
  // b_1730('17:25')     → clock jumps to 17:25 Tokyo today and keeps running
  // b_1730('17:25', 6)  → same, with a Saturday weekday override for testing
  // b_1730_off()     → back to real time
  // Console-only; not enumerable; affects display only, never the save's
  // integrity rules (a report already written stays written).

  Object.defineProperty(window, 'b_1730', {
    enumerable: false,
    value: function (hm, weekday) {
      const m = /^(\d{1,2}):(\d{2})$/.exec(String(hm || ''));
      if (!m) { console.log('usage: b_1730("17:25")'); return false; }
      if (weekday !== undefined && (!Number.isInteger(weekday) || weekday < 0 || weekday > 6)) {
        console.log('weekday must be 0 (Sunday) through 6 (Saturday)');
        return false;
      }
      _tmOffsetMs = 0;                       // measure from real Tokyo now
      _tmWeekday = weekday === undefined ? null : weekday;
      const tk = tokyoNow();
      const targetSec = ((+m[1]) * 60 + (+m[2])) * 60;
      _tmOffsetMs = (targetSec - tk.secOfDay) * 1000;
      _lastKey = '';                          // force re-render
      tick();
      console.log('⏰ juku clock →', hm,
        _tmWeekday === null ? '(Tokyo, still advancing)' : `(weekday ${_tmWeekday}, still advancing)`);
      return true;
    }
  });

  Object.defineProperty(window, 'b_1730_off', {
    enumerable: false,
    value: function () {
      _tmOffsetMs = 0; _tmWeekday = null; _lastKey = ''; tick();
      console.log('⏰ juku clock → real time');
      return true;
    }
  });

  // ── Public API ───────────────────────────────────────────
 window.JUKU = {
    saveKey,          // for sync-client.js — see save-file.js note
    tokyoNow, resolve, selectSlot, autoSlot,
    
    seededShuffle, rng, studentSeedBase, curriculumWeekKey,
    loadSave, weekRecord, tryWeekRecord, patchWeek,
    start,
    contentCw, counts, dictProfile, phases, classLive,
    isCheckedIn, checkIn, rehearsalStart, rehearsalSpeed, rehearsalAutopilot,
    isGuestAccount, guestSummary, guestReset,
    // Practice: the student practice run (jumps ahead). Rehearsal: the
    // teacher's sandboxed class run (waits like class). Sandbox: either.
    isPractice() { return !!_practiceRun && !_practiceRun.rehearsal; },
    isRehearsal() { return !!_practiceRun && !!_practiceRun.rehearsal; },
    isSandbox() { return !!_practiceRun; },
    get practiceRun() { return _practiceRun; },
    practiceBoard() { return loadPractice(); },
    practiceCurricula, practicePool, practiceStart, practiceAdvance,
    practiceNext, practiceFinish, practiceQuit,
    TOTAL_MIN, PHASE_OFFSETS,
    get slot() { return _slot; },
    clearSlot() { _slot = null; _lastKey = ''; try { sessionStorage.removeItem(SLOT_KEY); } catch (e) {} }
  };

})();
