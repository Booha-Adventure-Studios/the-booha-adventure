/**
 * talk-time.js
 * The Booha Adventure: Talk Time, optional home prep for the opening talk of
 * class (Dec 2026). A student picks one thing from their week and gets it
 * ready to say. Students who already come in ready to talk can skip it.
 *
 * No button opens this screen now (Dec 2026): the attic of the Talk Time House
 * (js/talk-house-play.js) builds their news in the house's own look. The house
 * and its mailbox still use this file's content, line order, audio addresses
 * and furigana. open() still works from code.
 *
 * Pass 1: the entry button opens the drawer screen
 * (nine news tiles on the writing desk, museum tags, prep note) and plays
 * "What's your news this week?".
 * Pass 2: picking a tile opens the building steps (one main line, one or
 * two details, one feeling, each a paper slip that plays when tapped), then
 * "your news" on a notebook page, played back line by line. The quiet week
 * opens straight on its example with a way to make your own.
 * Pass 3: the feeling is optional, and lines that do not make sense together
 * (news.json "conflicts", and a group's "hide" list) are never offered
 * together. Done saves the news on this device (js/core/talk-time-store.js).
 * A practice day is a Tokyo date with a listen the student chose that played
 * to the end, or a slip picked; automatic cues never count. The brain button
 * in the drawer opens the student's record and their saved news.
 * Pass 4: Japanese coaching at the point it helps (topic, each step, the
 * notebook page), a tap-to-reveal Japanese meaning on every slip and line,
 * and on the notebook page one follow-up question the news has not answered
 * yet (two candidates per main line; none when both are answered) plus
 * "How about you?" to ask back.
 *
 * Mash guard (Dec 2026): Talk Time is not on game.html, so "Booha is angry"
 * never sees it; it keeps its own guard. Every button goes through one tap
 * guard: 8 taps inside 2 s is mashing and starts a 3 s "ゆっくりね" pause
 * (buttons dim, sound stops). Slips and あ wait a moment between taps, Next,
 * Back and the other screen changes lock briefly, a voice button ignores taps
 * while its own clip is still playing, and only the first pick of each slip
 * in a build counts toward the practice record. The ✕ always works.
 *
 * Pass 2 look (Dec 2026): Andika for English (made for early readers: the
 * a and g kids write) and Klee One for Japanese (school textbook shapes,
 * clear under furigana); nothing in italics. Every sentence and label stays
 * on one line: fitText() shrinks a line that is too wide (down to 62%; tile
 * labels 80%, then a long label breaks at its ・), and
 * only a line that still cannot fit is allowed to wrap. Object pictures are
 * shown whole. Wide landscape screens (iPad) put the drawer's title beside
 * the tiles, and a step's object and cue side by side.
 *
 * Pass 3 (Dec 2026): less on screen. Each screen keeps its title, one voice
 * button, the choices and its main button. Tips live behind a ヒント button
 * (top right) in a popup with the English behind "English ›": the drawer's
 * topic tip and prep note, each step's tip, and the news page's rehearse tip.
 * The follow-up question and "How about you?" open from two small buttons on
 * the news page. The drawer's tips open by themselves once a week.
 *
 * Pass 4 (Dec 2026): colour for choices. Each of the nine objects has its
 * own muted pastel (GROUP_COLORS) that follows the student through: the
 * band on its tag, the step dots, and the picked slip, which fills with it
 * and gets a check. On the notebook page each line carries a coloured label
 * (できごと what happened, くわしく details, きもち feeling), so students see
 * how a good piece of news is built. Main buttons are filled.
 *
 * Focus (Dec 2026): Talk Time and each popup keep keyboard focus inside
 * them. Opening moves focus in and makes what is behind inert; closing
 * gives focus back to the button that opened it. That button is passed in
 * (the click's currentTarget), never read from document.activeElement:
 * iPad Safari does not focus a tapped button, and the weekly tips open by
 * themselves, so they name ヒント as their return target. The weekly drawer tips
 * have their own timer and are marked seen only once they really open.
 *
 * Content: content/talk_time/news.json. Audio lives in R2 at talk_time/,
 * a sibling of the curriculum audio folder, so its URL is derived from
 * window.BOOHA_MEDIA.audioRoot (js/core/media-config.js), never copied.
 * Japanese text marks readings as 漢字[よみ]; ruby() turns that into <ruby>.
 */
(function (root) {
  'use strict';

  const CONTENT_URL = 'content/talk_time/news.json';
  const ART = 'assets/talk_time/';
  const FONT_URL = 'https://fonts.googleapis.com/css2?family=Andika:wght@400;700&family=Klee+One:wght@400;600&display=swap';
  // Drawer order. A group missing from news.json is simply left out, so the
  // code can ship before a new group's lines and art are ready.
  const GROUP_ORDER = ['went', 'played', 'watched', 'ate', 'got', 'school', 'helped', 'special', 'funny', 'tough', 'plans', 'nothing'];
  // Muted pastels, one per object (dark text #2b1c10 reads on all of them).
  const GROUP_COLORS = Object.freeze({
    went: '#a9c3de', played: '#e7b9a0', watched: '#beb0dc', ate: '#e9cf95', got: '#ddb0c2',
    funny: '#b3d3a8', tough: '#a8bdb9', plans: '#9fcfc8', nothing: '#d8cbb4',
    school: '#c9d79c', helped: '#bfdde6', special: '#f0c088',
  });
  function colorFor(group) { return GROUP_COLORS[group && group.id ? group.id : group] || '#e9cf95'; }
  // What part of the news a line is, from its id: the main line, a feeling,
  // or a detail (the group's details and the shared when/who lines).
  const ROLES = Object.freeze({
    main: { ja: 'できごと', en: 'What happened' },
    detail: { ja: 'くわしく', en: 'Details' },
    feeling: { ja: 'きもち', en: 'Feeling' },
  });
  function lineRole(id) {
    const s = String(id || '');
    if (/-main-/.test(s)) return 'main';
    if (/(^|-)feeling-/.test(s)) return 'feeling';
    return 'detail';
  }

  /* ── Audio URLs ─────────────────────────────────────────── */
  // The trailing slash makes URL treat audio-2027/ as a directory, so
  // ../talk_time/ lands beside it instead of inside it.
  function talkTimeRoot(audioRoot) {
    const base = String(audioRoot || '').replace(/\/+$/, '') + '/';
    return new URL('../talk_time/', base).href;
  }
  function clipUrl(clip, audioRoot) {
    const rootUrl = audioRoot === undefined
      ? (root.BOOHA_MEDIA && root.BOOHA_MEDIA.audioRoot) || ''
      : audioRoot;
    const rel = typeof clip === 'string' ? clip : clip && clip.audio;
    return new URL(rel, talkTimeRoot(rootUrl)).href;
  }

  /* ── Furigana ───────────────────────────────────────────── */
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  // 今週[こんしゅう] → <ruby>今週<rt>こんしゅう</rt></ruby>; the reading goes
  // over the run of kanji just before the brackets.
  function ruby(text) {
    return escapeHtml(text).replace(/([々一-鿿]+)\[([^\]]+)\]/g, '<ruby>$1<rt>$2</rt></ruby>');
  }

  // Japanese has no spaces, so a narrow tag can break mid-word
  // (おもしろかっ/たこと). Keep each phrase whole and allow breaks only
  // after ・ and の.
  // (No regex lookbehind: older iPad Safari cannot parse it.)
  function splitAfter(text, marks) {
    const out = [];
    let cur = '';
    const s = String(text);
    for (let i = 0; i < s.length; i++) {
      cur += s[i];
      if (marks.includes(s[i]) && s[i + 1] !== '・' && i < s.length - 1) { out.push(cur); cur = ''; }
    }
    if (cur) out.push(cur);
    return out;
  }
  // "One. Two?" → ["One.", "Two?"] (no regex lookbehind for old iPads).
  function sentences(text) {
    const out = [];
    let cur = '';
    const s = String(text || '');
    for (let i = 0; i < s.length; i++) {
      cur += s[i];
      if (!'.?!'.includes(s[i])) continue;
      // A closing quote stays with its sentence: …"How about you?" If…
      // (only when a new sentence starts after it, with a capital letter).
      if ('"”'.includes(s[i + 1]) && s[i + 2] === ' ' && /[A-Z]/.test(s[i + 3] || '')) { cur += s[i + 1]; out.push(cur.trim()); cur = ''; i += 2; continue; }
      if (s[i + 1] === ' ') { out.push(cur.trim()); cur = ''; i++; }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  // Popup lines: one sentence each; a sentence too long for a phone may
  // break after 、 (never mid-phrase).
  function jaSoft(ja) {
    return splitAfter(ja, '。').map((l) => `<span class="tt-pop-ja">${splitAfter(l, '、').map((p) => `<span class="nw">${ruby(p)}</span>`).join('')}</span>`);
  }
  function phrases(text) {
    return splitAfter(text, '・の').map((p) => `<span class="nw">${ruby(p)}</span>`).join('<wbr>');
  }

  /* ── Content ────────────────────────────────────────────── */
  let contentPromise = null;
  function loadContent() {
    if (!contentPromise) {
      contentPromise = fetch(CONTENT_URL, { cache: 'no-cache' })
        .then((r) => { if (!r.ok) throw new Error('talk time content ' + r.status); return r.json(); })
        .catch((e) => { contentPromise = null; throw e; });
    }
    return contentPromise;
  }
  function orderedGroups(data) {
    const byId = new Map((data.groups || []).map((g) => [g.id, g]));
    return GROUP_ORDER.map((id) => byId.get(id)).filter(Boolean);
  }
  function openingPrompt(data) {
    return (data.prompts || []).find((p) => p.step === 'news' && !p.override_only) || null;
  }

  /* ── Building flow (pure, tested in tests/talk-time.test.cjs) ── */
  // The prompt for a step: the group's own override (plans asks about what
  // you are going to do) or the default for that step.
  function promptFor(data, group, step) {
    const id = group && group.prompt_overrides && group.prompt_overrides[step];
    const prompts = data.prompts || [];
    return (id && prompts.find((p) => p.id === id)) || prompts.find((p) => p.step === step && !p.override_only) || null;
  }
  function sharedFor(data, group, slot) {
    return (group.uses_shared || []).includes(slot) ? ((data.shared || {})[slot] || []) : [];
  }
  // Three steps: one main line, then one or two details (the group's own
  // first, then when and who), then an optional feeling. A group's "hide"
  // list removes shared lines that never fit it (no "It was so funny" after
  // something hard).
  function stepsFor(data, group) {
    const hidden = new Set(group.hide || []);
    const keep = (list) => list.filter((o) => !hidden.has(o.id));
    return [
      { key: 'main', prompt: promptFor(data, group, 'pick'), options: keep(group.main || []), min: 1, max: 1 },
      { key: 'detail', prompt: promptFor(data, group, 'detail'),
        options: keep([...(group.detail || []), ...sharedFor(data, group, 'when'), ...sharedFor(data, group, 'who')]), min: 1, max: 2 },
      { key: 'feeling', prompt: promptFor(data, group, 'feeling'),
        options: keep([...(group.feeling || []), ...sharedFor(data, group, 'feeling')]), min: 0, max: 1 },
    ];
  }
  // Lines that do not make sense together, both ways round.
  function conflictMap(data) {
    const map = new Map();
    (data.conflicts || []).forEach(([a, b]) => {
      if (!map.has(a)) map.set(a, new Set());
      if (!map.has(b)) map.set(b, new Set());
      map.get(a).add(b);
      map.get(b).add(a);
    });
    return map;
  }
  // The slips step i offers, given the picks on this step and the steps
  // before it: a slip that clashes with one of those is left out (a picked
  // slip always stays). Later steps never hide earlier slips; going back
  // and changing a pick prunes later picks instead (prunePicks).
  function availableOptions(data, steps, i, picks) {
    const clash = conflictMap(data);
    const step = steps[i];
    const mine = picks[step.key] || [];
    const before = [];
    steps.slice(0, i + 1).forEach((st) => before.push(...(picks[st.key] || [])));
    return step.options.filter((o) => {
      if (mine.includes(o.id)) return true;
      const c = clash.get(o.id);
      return !(c && before.some((id) => c.has(id)));
    });
  }
  // After a change, drop any later pick that now clashes with an earlier
  // one (a new main line can rule out a detail picked before).
  function prunePicks(data, steps, picks) {
    const clash = conflictMap(data);
    const out = { main: [], detail: [], feeling: [] };
    const kept = [];
    steps.forEach((st) => {
      (picks[st.key] || []).forEach((id) => {
        const c = clash.get(id);
        if (c && kept.some((k) => c.has(k))) return;
        out[st.key].push(id);
        kept.push(id);
      });
    });
    return out;
  }
  // Single-choice steps swap; two-choice steps add, and a third pick
  // replaces the oldest.
  // A shared "when" or "who" line swaps out another of the same kind, so
  // the two detail slots never hold two times ("Saturday" and "Sunday
  // morning") or two companies ("with my mom" and "by myself"); a group's
  // own detail can still sit beside either.
  function sharedSlot(id) {
    const m = /^shared-(when|who)-/.exec(String(id));
    return m ? m[1] : null;
  }
  function toggleChoice(picked, id, max) {
    if (picked.includes(id)) return picked.filter((x) => x !== id);
    if (max === 1) return [id];
    const slot = sharedSlot(id);
    const next = (slot ? picked.filter((x) => sharedSlot(x) !== slot) : picked).concat(id);
    return next.length > max ? next.slice(next.length - max) : next;
  }
  // The finished news, in speaking order: main, details, feeling.
  function newsLines(steps, picks) {
    const out = [];
    steps.forEach((st) => {
      (picks[st.key] || []).forEach((id) => {
        const item = st.options.find((o) => o.id === id);
        if (item) out.push(item);
      });
    });
    return out;
  }
  // The follow-up for a news: the first of its main line's two questions
  // that nothing in the news already answers. A question is answered by a
  // line in its "skip" list, or by any shared line of a kind in
  // "skip_shared" (who: any "I was with..." or "by myself"). Every line
  // counts, the optional feeling too. Null when both are answered.
  function followupFor(lines) {
    const main = (lines || []).find((o) => Array.isArray(o.followups) && o.followups.length);
    if (!main) return null;
    const ids = (lines || []).map((o) => o.id);
    const answered = (q) => (q.skip || []).some((id) => ids.includes(id))
      || (q.skip_shared || []).some((kind) => ids.some((id) => String(id).indexOf(`shared-${kind}-`) === 0));
    return main.followups.find((q) => !answered(q)) || null;
  }
  function exampleLines(group) {
    const pool = [...(group.main || []), ...(group.detail || []), ...(group.feeling || [])];
    return (group.example || []).map((id) => pool.find((o) => o.id === id)).filter(Boolean);
  }
  // A long list of slips shows SLIP_PAGE at a time, with "More lines" to
  // turn the page (it wraps back to the first). Slips keep news.json's
  // order, so the first lines of each list (the plain starters, like
  // "I played a game.") are page one: reorder the file to change that.
  // A picked slip that is not on this page stays on screen, in front, so it
  // can always be seen and unpicked.
  const SLIP_PAGE = 6;
  function slipPage(options, picked, page, size) {
    const per = size || SLIP_PAGE;
    const list = options.slice();
    const pages = Math.max(1, Math.ceil(list.length / per));
    const at = ((Math.floor(page) || 0) % pages + pages) % pages;
    const shown = list.slice(at * per, at * per + per);
    const pinned = list.filter((o) => (picked || []).includes(o.id) && !shown.includes(o));
    return { items: pinned.concat(shown), page: at, pages };
  }

  /* ── Sounds (made in code: drawer, paper, close, stamp) ──── */
  let ctx = null;
  function audioCtx() {
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) { try { ctx = new AC(); } catch (e) { return null; } }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }
  function noise(c, seconds) {
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    return src;
  }
  function sfx(name) {
    if (guard.calming()) return;
    const c = audioCtx();
    if (!c) return;
    try {
      const t = c.currentTime + 0.01;
      if (name === 'drawer' || name === 'close') {
        // Wood sliding on wood, then a soft stop.
        const len = name === 'drawer' ? 0.42 : 0.26;
        const n = noise(c, len);
        const f = c.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(name === 'drawer' ? 900 : 500, t);
        f.frequency.linearRampToValueAtTime(name === 'drawer' ? 320 : 260, t + len);
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.22, t + 0.05);
        g.gain.linearRampToValueAtTime(0.12, t + len * 0.8);
        g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        n.connect(f); f.connect(g); g.connect(c.destination);
        n.start(t); n.stop(t + len);
        const o = c.createOscillator();
        const og = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(95, t + len - 0.04);
        o.frequency.exponentialRampToValueAtTime(55, t + len + 0.12);
        og.gain.setValueAtTime(0.0001, t + len - 0.04);
        og.gain.linearRampToValueAtTime(0.25, t + len);
        og.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.16);
        o.connect(og); og.connect(c.destination);
        o.start(t + len - 0.04); o.stop(t + len + 0.2);
      } else if (name === 'paper') {
        const len = 0.16;
        const n = noise(c, len);
        const f = c.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.setValueAtTime(3200, t);
        f.Q.value = 0.8;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.16, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        n.connect(f); f.connect(g); g.connect(c.destination);
        n.start(t); n.stop(t + len);
      } else if (name === 'stamp') {
        // An ink stamp: a soft thud with a little paper slap on top.
        const o = c.createOscillator();
        const og = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(140, t);
        o.frequency.exponentialRampToValueAtTime(48, t + 0.18);
        og.gain.setValueAtTime(0.0001, t);
        og.gain.linearRampToValueAtTime(0.45, t + 0.008);
        og.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        o.connect(og); og.connect(c.destination);
        o.start(t); o.stop(t + 0.25);
        const n = noise(c, 0.07);
        const f = c.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 1800;
        const g = c.createGain();
        g.gain.setValueAtTime(0.18, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
        n.connect(f); f.connect(g); g.connect(c.destination);
        n.start(t); n.stop(t + 0.07);
      }
    } catch (e) {}
  }

  /* ── Voice clips ────────────────────────────────────────── */
  let voice = null;
  let seqToken = 0;
  let playingId = null;    // the clip playing right now (its id), or null
  let seqBusy = false;     // a played-back sequence is running
  // onEnd(finished) fires once: finished is true only when the clip really
  // played to its end. An error or the safety timer also ends it (false),
  // so a played-back sequence can never stall on one bad clip.
  function playClip(clip, onEnd) {
    if (!clip) { if (onEnd) onEnd(false); return; }
    let done = false;
    const id = (clip && clip.id) || String(clip);
    playingId = id;
    const finish = (finished) => {
      if (done) return; done = true;
      if (playingId === id) playingId = null;
      if (onEnd) onEnd(finished === true);
    };
    try {
      if (!voice) { voice = new Audio(); voice.preload = 'auto'; }
      voice.pause();
      voice.onended = () => finish(true);
      voice.onerror = () => finish(false);
      voice.src = clipUrl(clip);
      const p = voice.play();
      if (p && p.catch) p.catch(() => finish(false));
      if (onEnd) setTimeout(() => finish(false), 9000);
    } catch (e) { finish(false); }
  }
  // A tap always wins: it cancels any playback sequence and pending cue.
  // A line the student chose to hear counts as practice once it plays to
  // the end; a cue replay (prompts) does not.
  function playNow(clip, practice) {
    if (clip && playingId && playingId === (clip.id || String(clip)) && !seqBusy) return;   // already playing: a re-tap does nothing
    cancelPlayback();
    playClip(clip, practice ? (finished) => { if (finished) recordListen(clip); } : null);
  }
  function stopClip() { playingId = null; try { if (voice) { voice.onended = null; voice.onerror = null; voice.pause(); } } catch (e) {} }
  function cancelPlayback() { seqToken++; seqBusy = false; clearPending(); stopClip(); }
  // Plays items in order with a short breath between them; onIndex(i) marks
  // the line being spoken, and onIndex(-1) the end. onFinished(item) runs
  // for each item that played to its end.
  function playSequence(items, onIndex, onFinished) {
    cancelPlayback();
    seqBusy = true;
    const token = seqToken;
    let i = 0;
    const next = () => {
      if (token !== seqToken) return;
      if (i >= items.length) { seqBusy = false; if (onIndex) onIndex(-1); return; }
      const at = i++;
      if (onIndex) onIndex(at);
      playClip(items[at], (finished) => {
        if (finished && onFinished && token === seqToken) onFinished(items[at]);
        if (token === seqToken) later(next, 280);
      });
    };
    next();
  }

  /* ── Practice record (device only, js/core/talk-time-store.js) ── */
  function store() { return root.BoohaTalkTimeStore || null; }
  function recordListen(clip) { const s = store(); if (s && clip && !/^prompts-/.test(clip.id)) s.recordListen(clip.id); }
  function recordEdit() { const s = store(); if (s) s.recordEdit(); }
  let pending = [];
  function later(fn, ms) { pending.push(setTimeout(fn, ms)); }
  function clearPending() { pending.forEach((t) => { try { clearTimeout(t); } catch (e) {} }); pending = []; }

  /* ── Tap guard (button mashing) ─────────────────────────── */
  const TAP = { mashTaps: 8, mashWindowMs: 2000, calmMs: 3000, slipMs: 500, meanMs: 300, navMs: 450 };
  // tap(key, ms): 'ok', 'wait' (this key was tapped less than ms ago),
  // 'calm' (a pause is running) or 'mash' (this tap starts a pause).
  // Every tap counts toward mashing, even one that has to wait.
  function makeTapGuard(now) {
    let taps = [];
    let calmUntil = 0;
    const last = {};
    return {
      tap(key, ms) {
        const t = now();
        if (t < calmUntil) return 'calm';
        taps.push(t);
        while (taps.length && t - taps[0] > TAP.mashWindowMs) taps.shift();
        if (taps.length >= TAP.mashTaps) { taps = []; calmUntil = t + TAP.calmMs; return 'mash'; }
        if (key && ms && last[key] !== undefined && t - last[key] < ms) return 'wait';
        if (key) last[key] = t;
        return 'ok';
      },
      calming: () => now() < calmUntil,
    };
  }
  let guard = makeTapGuard(() => Date.now());
  // A click handler that goes through the guard first.
  function guarded(key, ms, fn) {
    return (e) => {
      const r = guard.tap(key, ms);
      if (r === 'ok') fn(e);
      else if (r === 'mash') calmDown();
    };
  }
  /* ── Focus ──────────────────────────────────────────────── */
  function focusEl(el) {
    try { if (el && typeof el.focus === 'function') { el.focus({ preventScroll: true }); return true; } } catch (e) {}
    return false;
  }
  function activeEl() { try { return document.activeElement || null; } catch (e) { return null; } }
  function isLive(el) {
    if (!el || el.hidden) return false;
    try { return el.isConnected !== false; } catch (e) { return true; }
  }
  // inert: no focus, no taps, hidden from screen readers.
  function setInert(el, on) {
    if (!el) return;
    try { el.inert = !!on; } catch (e) {}
    try { if (on) el.setAttribute('inert', ''); else if (el.removeAttribute) el.removeAttribute('inert'); } catch (e) {}
  }
  // After a screen change the focused button may be gone: keep focus inside.
  function keepFocusInside() {
    if (!rootEl || (state && state.popup)) return;
    const a = activeEl();
    try { if (a && typeof rootEl.contains === 'function' && rootEl.contains(a)) return; } catch (e) {}
    focusEl(rootEl);
  }

  /* ── Tips popup (ヒント) ──────────────────────────────────── */
  const LAMP_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  // The tips for the screen showing now: [{ ja, text }], or [].
  function tipsFor() {
    if (!state || !state.data) return [];
    const c = state.data.coaching || {};
    const ok = (t) => t && t.ja;
    if (state.view === 'drawer') return [c.topic, state.data.prep_note].filter(ok);
    if (state.view === 'step') return [stepCoach(state.data, state.group, state.steps[state.step])].filter(ok);
    if (state.view === 'news' && state.mode !== 'saved') return [c.rehearse].filter(ok);
    return [];
  }
  // Shows or hides the ヒント button for the screen showing now.
  function syncHint() {
    if (!rootEl) return;
    const btn = rootEl.querySelector('.tt-hint-open');
    if (btn) btn.hidden = !tipsFor().length;
  }
  // kind: 'tips' (this screen's tips), 'follow' or 'askback' (news page).
  let popEl = null;
  let popOpener = null;
  let popSeq = 0;
  // opener: the button that opened it (focus returns there on close).
  function openPopup(kind, opener) {
    if (!rootEl || !state) return;
    closePopup(true);
    const c = state.data.coaching || {};
    const titleId = `tt-pop-title-${++popSeq}`;
    let head = `<span class="tt-pop-icon">${LAMP_SVG}</span><span class="tt-pop-title" id="${titleId}" lang="ja">ヒント</span>`;
    let tips = [];
    let extra = '';
    if (kind === 'tips') tips = tipsFor();
    else if (kind === 'follow' && state.follow) {
      head = `<span class="tt-pop-icon q">?</span><span class="tt-pop-title" id="${titleId}" lang="ja">${ruby('先生[せんせい]に聞[き]かれるかも')}</span>`;
      tips = [c.question].filter((t) => t && t.ja);
      extra = `<button class="tt-say tt-follow-say" type="button">${SPEAKER_SVG}<span>${escapeHtml(state.follow.text)}</span></button><span class="tt-card-ja" lang="ja">${ruby(state.follow.ja)}</span>`;
    } else if (kind === 'askback') {
      const askback = (state.data.prompts || []).find((p) => p.step === 'askback');
      if (!askback) return;
      head = `<span class="tt-pop-icon back">&#8644;</span><span class="tt-pop-title" id="${titleId}" lang="ja">${ruby('聞[き]きかえそう')}</span>`;
      tips = [c.askback].filter((t) => t && t.ja);
      extra = `<button class="tt-say tt-askback-say" type="button">${SPEAKER_SVG}<span>${escapeHtml(askback.text)}</span></button><span class="tt-card-ja" lang="ja">${ruby(askback.ja)}</span>`;
    }
    if (!tips.length && !extra) return;
    const lines = [];
    tips.forEach((t) => { jaSoft(t.ja).forEach((l) => lines.push(l)); });
    const en = [];
    tips.forEach((t) => { sentences(t.text || '').forEach((l) => en.push(l)); });
    const pop = document.createElement('div');
    pop.className = 'tt-pop';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-modal', 'true');
    pop.setAttribute('aria-labelledby', titleId);   // its name: the popup's own title
    pop.innerHTML = `<div class="tt-pop-card">
        <div class="tt-pop-head">${head}</div>
        <div class="tt-pop-lines" lang="ja">${lines.map((l, i) => `<p class="tt-pop-line"><i class="tt-pop-dot d${i % 4}"></i>${l}</p>`).join('')}</div>
        ${en.length ? `<div class="tt-pop-en-lines" hidden>${en.map((l) => `<span class="tt-pop-en">${escapeHtml(l)}</span>`).join('')}</div>` : ''}
        ${extra ? `<div class="tt-pop-extra">${extra}</div>` : ''}
        <div class="tt-pop-foot">
          ${en.length ? '<button class="tt-pop-en-btn" type="button" aria-pressed="false">English &rsaquo;</button>' : '<span></span>'}
          <button class="tt-pop-ok" type="button" lang="ja">わかった！</button>
        </div>
      </div>`;
    rootEl.appendChild(pop);
    popEl = pop;
    state.popup = kind;
    // Keyboard focus moves into the popup; the screen behind is inert.
    popOpener = opener && opener !== rootEl && isLive(opener) ? opener : null;
    behindPopup().forEach((el) => setInert(el, true));
    pop.querySelector('.tt-pop-ok').addEventListener('click', guarded('pop', TAP.navMs, closePopup));
    // A tap outside the card closes it too.
    pop.addEventListener('click', (e) => { if (e && e.target === pop) closePopup(); });
    const enBtn = pop.querySelector('.tt-pop-en-btn');
    if (enBtn && en.length) enBtn.addEventListener('click', guarded('pop-en', TAP.meanMs, () => {
      const on = enBtn.getAttribute('aria-pressed') !== 'true';
      enBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      const box = pop.querySelector('.tt-pop-en-lines');
      if (box) box.hidden = !on;
      sfx('paper');
      scheduleFit();
    }));
    // A follow-up the student chose to hear is practice; the ask-back cue is not.
    const fsay = pop.querySelector('.tt-follow-say');
    if (fsay && kind === 'follow') fsay.addEventListener('click', guarded('say', 0, () => playNow(state.follow, true)));
    const asay = pop.querySelector('.tt-askback-say');
    if (asay && kind === 'askback') {
      const askback = (state.data.prompts || []).find((p) => p.step === 'askback');
      asay.addEventListener('click', guarded('say', 0, () => playNow(askback)));
    }
    focusEl(pop.querySelector('.tt-pop-ok'));
    sfx('paper');
    scheduleFit();
  }
  // What sits behind a popup: the screen, ヒント and ✕.
  function behindPopup() {
    if (!rootEl) return [];
    return ['.tt-body', '.tt-hint-open', '.tt-close'].map((sel) => rootEl.querySelector(sel)).filter(Boolean);
  }
  // replacing: true when another popup opens straight away (keep focus there).
  function closePopup(replacing) {
    const pop = popEl;
    popEl = null;
    if (!pop) return;
    if (pop.remove) pop.remove();
    if (state) state.popup = null;
    behindPopup().forEach((el) => setInert(el, false));
    if (replacing === true) return;
    // Focus goes back to the button that opened it; if that is gone (the
    // screen changed) or the popup opened by itself, to ヒント, else Talk Time.
    const opener = popOpener;
    popOpener = null;
    const hint = rootEl && rootEl.querySelector('.tt-hint-open');
    if (!(isLive(opener) && focusEl(opener)) && !(isLive(hint) && focusEl(hint))) focusEl(rootEl);
  }

  /* ── One line each (fitText) ───────────────────────────── */
  const FIT = ['.tt-title', '.tt-title-en', '.tt-say > span', '.tt-cue-ja', '.tt-hint', '.tt-page-hint', '.tt-ja', '.tt-en',
    '.tt-slip > span', '.tt-slip-ja', '.tt-line-text', '.tt-line-ja', '.tt-card-ja', '.tt-btn > span', '.tt-btn > small', '.tt-back > span', '.tt-saved-note', '.tt-sofar',
    '.tt-saved-text', '.tt-calm-en', '.tt-root-link', '.tt-pop-ja', '.tt-pop-en', '.tt-ticket > span', '.tt-hint-open > span'].join(',');
  // Shrinks each line that is wider than its box, down to 62% of its size;
  // a line that still cannot fit may wrap (better than cut off).
  function fitText() {
    if (!rootEl || typeof getComputedStyle !== 'function') return;
    rootEl.querySelectorAll(FIT).forEach((el) => {
      el.style.fontSize = '';
      el.classList.remove('tt-wrap');
      const box = el.clientWidth;
      if (!box || el.scrollWidth <= box + 1) return;
      const base = parseFloat(getComputedStyle(el).fontSize) || 16;
      // Tile labels stop at 80%: a label too long for a phone tile breaks at ・ instead.
      const min = base * (el.matches('.tt-ja,.tt-en') ? 0.8 : el.matches('.tt-pop-ja') ? 0.72 : 0.62);
      let size = Math.max(min, Math.floor(base * box / el.scrollWidth * 2) / 2);
      el.style.fontSize = `${size}px`;
      while (el.scrollWidth > el.clientWidth + 1 && size > min) { size -= 0.5; el.style.fontSize = `${size}px`; }
      if (el.scrollWidth > el.clientWidth + 1) { el.style.fontSize = ''; el.classList.add('tt-wrap'); }
    });
  }
  let fitFrame = 0;
  function scheduleFit() {
    if (typeof requestAnimationFrame !== 'function') return;
    cancelAnimationFrameSafe(fitFrame);
    fitFrame = requestAnimationFrame(() => { fitFrame = 0; fitText(); keepFocusInside(); });
  }
  function cancelAnimationFrameSafe(id) { try { if (id && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id); } catch (e) {} }
  // Which screen the body shows (the landscape layouts key off it).
  let tipsTimer = 0;
  function cancelTips() { if (tipsTimer) { try { clearTimeout(tipsTimer); } catch (e) {} tipsTimer = 0; } }
  function setView(b, view) {
    cancelTips();
    if (b) b.className = `tt-body tt-v-${view}`;
    // The object's colour for dots, picked slips and buttons on this screen.
    try { if (b && b.style && b.style.setProperty) b.style.setProperty('--c', colorFor(state && state.group)); } catch (e) {}
    closePopup();
    syncHint();
  }
  let calmTimer = 0;
  function calmDown() {
    if (!rootEl) return;
    cancelPlayback();
    const el = rootEl;
    el.classList.add('tt-calm');
    let toast = el.querySelector('.tt-calm-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'tt-calm-toast';
      toast.setAttribute('role', 'status');
      toast.innerHTML = '<span class="tt-calm-ja" lang="ja">ゆっくりね。</span><span class="tt-calm-en">Slow down. One tap is enough.</span><span class="tt-calm-bar"><i></i></span>';
      el.appendChild(toast);
    }
    clearTimeout(calmTimer);
    calmTimer = setTimeout(() => { el.classList.remove('tt-calm'); }, TAP.calmMs);
  }

  /* ── Styles ─────────────────────────────────────────────── */
  let styled = false;
  function injectStyles() {
    if (styled) return;
    styled = true;
    if (!document.querySelector('link[data-tt-font]')) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = FONT_URL;
      link.dataset.ttFont = '1';
      document.head.appendChild(link);
    }
    const css = `
    .tt-root{position:fixed;inset:0;z-index:10000;display:flex;flex-direction:column;align-items:center;
      padding:calc(14px + var(--safe-top,0px)) 14px calc(16px + var(--safe-bottom,0px));
      background:#120a06 url('${ART}desk.webp') center top/cover no-repeat;color:#eadcc2;
      overflow-x:hidden;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;
      touch-action:pan-y;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;
      --tile:max(84px,min(calc((100vw - 52px) / 3),170px,calc((100svh - 460px) / var(--rows,3))));
      --tt-ja:'Klee One','Hiragino Maru Gothic ProN','Hiragino Sans','Yu Gothic',sans-serif;
      --tt-en:'Andika','Avenir Next','Helvetica Neue',Arial,sans-serif;font-family:var(--tt-en);
      opacity:0;transition:opacity .35s ease;}
    .tt-root em,.tt-root i,.tt-root small{font-style:normal;}
    .tt-root.show{opacity:1;}
    .tt-root *{box-sizing:border-box;}
    /* Talk Time button classes are written .tt-root .x so they win over this base rule. */
    .tt-root button{touch-action:manipulation;-webkit-user-select:none;user-select:none;font:inherit;color:inherit;}
    .tt-root .tt-close{position:absolute;top:calc(10px + var(--safe-top,0px));right:12px;width:44px;height:44px;
      border-radius:50%;border:1px solid rgba(234,220,194,.35);background:rgba(18,10,6,.55);
      font-size:1.5rem;line-height:1;cursor:pointer;}
    .tt-head{display:flex;flex-direction:column;align-items:center;margin:clamp(72px,13svh,112px) 0 14px;text-align:center;}
    .tt-title{font-family:var(--tt-ja);font-size:1.75rem;
      font-weight:600;letter-spacing:.08em;color:#f3e6cc;text-shadow:0 2px 10px rgba(0,0,0,.8);}
    .tt-title rt{font-size:.42em;letter-spacing:0;color:#d9c6a2;}
    .tt-title-en{font-family:var(--tt-en);font-size:1rem;letter-spacing:.06em;
      color:#c9a86a;margin-top:4px;}
    .tt-root .tt-say{margin-top:10px;display:inline-flex;align-items:center;gap:8px;padding:7px 14px 7px 10px;border-radius:999px;
      border:1px solid rgba(201,168,106,.55);background:rgba(18,10,6,.6);font-family:var(--tt-en);font-size:1.05rem;max-width:100%;
      cursor:pointer;color:#eadcc2;}
    .tt-root .tt-say svg{width:20px;height:20px;fill:currentColor;}
    .tt-root .tt-say.playing{border-color:#c9a86a;}
    .tt-body{display:flex;flex-direction:column;align-items:center;width:100%;flex:1 0 auto;}
    .tt-drawer{width:max-content;display:grid;grid-template-columns:repeat(3,var(--tile));gap:12px;padding:14px;border-radius:6px;
      background:linear-gradient(#2b1a0f,#1d1209);border:1px solid #4a3220;
      box-shadow:inset 0 2px 10px rgba(0,0,0,.75),0 18px 40px rgba(0,0,0,.6);}
    .tt-tile{display:flex;flex-direction:column;align-items:stretch;gap:0;padding:0;border:0;background:none;cursor:pointer;height:100%;
      transition:transform .18s ease;}
    .tt-tile:active{transform:translateY(1px) scale(.985);}
    .tt-pic{display:block;width:var(--tile);height:var(--tile);border-radius:3px;overflow:hidden;
      box-shadow:inset 0 0 0 1px rgba(0,0,0,.6),0 4px 10px rgba(0,0,0,.6);background:#1a0f08;}
    .tt-pic img{display:block;width:100%;height:100%;object-fit:contain;pointer-events:none;-webkit-user-drag:none;}
    .tt-tag{position:relative;flex:1;display:flex;flex-direction:column;justify-content:center;margin:6px 0 0;padding:13px 4px 7px;border-radius:2px;background:#e9dcc0;color:#2b1c10;
      border-top:7px solid var(--c,#c9a86a);
      box-shadow:0 3px 8px rgba(0,0,0,.55);text-align:center;line-height:1.25;transition:box-shadow .2s,background .2s;}
    .tt-tag::before{content:'';position:absolute;top:3px;left:50%;width:7px;height:7px;margin-left:-3.5px;border-radius:50%;
      background:radial-gradient(circle at 35% 35%,#f2d58f,#9a7432 70%);box-shadow:0 1px 2px rgba(0,0,0,.5);}
    .tt-ja{display:block;margin-top:5px;font-family:var(--tt-ja);
      font-size:min(1rem,max(12px,calc(var(--tile) * .1)));font-weight:600;}
    .tt-ja .nw{white-space:nowrap;}
    .tt-ja rt{font-size:.55em;font-weight:400;}
    .tt-en{display:block;font-family:var(--tt-en);font-size:min(.9rem,max(11px,calc(var(--tile) * .088)));color:#5a4630;}
    .tt-tile.picked .tt-tag{background:#f6ecd4;box-shadow:0 0 0 2px #c9a86a,0 3px 10px rgba(0,0,0,.6);}
    .tt-tile.picked .tt-pic{box-shadow:0 0 0 2px #c9a86a,0 6px 16px rgba(0,0,0,.7);}
    .tt-msg{margin-top:40px;padding:16px 18px;max-width:min(90vw,420px);border-radius:4px;background:#e9dcc0;color:#2b1c10;
      text-align:center;font-family:var(--tt-en);line-height:1.6;}
    .tt-bar{position:relative;width:min(94vw,720px);min-height:44px;display:flex;align-items:center;justify-content:center;margin-bottom:6px;}
    .tt-root .tt-back{position:absolute;left:0;top:0;height:44px;padding:0 14px;border-radius:999px;border:1px solid rgba(234,220,194,.35);
      background:rgba(18,10,6,.55);cursor:pointer;font-family:var(--tt-en);font-size:.9rem;display:inline-flex;align-items:center;gap:6px;}
    .tt-root .tt-back small{color:#c9a86a;font-size:.85rem;}
    .tt-dots{display:flex;gap:8px;}
    .tt-dot{width:9px;height:9px;border-radius:50%;background:rgba(234,220,194,.22);}
    .tt-dot.on{width:26px;border-radius:5px;background:var(--c,#c9a86a);box-shadow:0 0 10px rgba(0,0,0,.4);}
    .tt-dot.done{background:var(--c,#8d7447);opacity:.55;}
    .tt-obj{display:flex;align-items:center;gap:12px;margin:clamp(18px,5svh,52px) 0 10px;}
    .tt-obj img{width:84px;height:84px;border-radius:3px;object-fit:contain;background:#1a0f08;box-shadow:0 0 0 1px rgba(0,0,0,.6),0 6px 14px rgba(0,0,0,.6);}
    .tt-obj .tt-tag{flex:0 0 auto;margin:0;padding:10px 14px 8px;--tile:150px;}
    .tt-cue{text-align:center;margin:4px 0 12px;display:flex;flex-direction:column;align-items:center;}
    .tt-cue-ja{font-family:var(--tt-ja);font-size:1.5rem;font-weight:600;
      color:#f3e6cc;text-shadow:0 2px 10px rgba(0,0,0,.8);line-height:1.7;}
    .tt-cue-ja rt{font-size:.45em;color:#d9c6a2;}
    /* Headings sit under the lamp's glow: a soft dark plate and a tight
       shadow keep the cream text readable on the bright shade and its light. */
    .tt-title,.tt-cue-ja{display:inline-block;padding:2px 18px 4px;border-radius:40px;
      background:radial-gradient(ellipse at center,rgba(12,7,3,.8) 0%,rgba(12,7,3,.62) 50%,rgba(12,7,3,0) 78%);
      text-shadow:0 0 1px #000,0 1px 2px #000,0 2px 10px rgba(0,0,0,.95);}
    .tt-title rt,.tt-cue-ja rt{color:#efe0c2;text-shadow:0 0 1px #000,0 1px 3px #000;}
    .tt-title-en{color:#ecd49c;text-shadow:0 0 1px #000,0 1px 3px #000,0 0 10px rgba(0,0,0,.9);}
    .tt-page-hint,.tt-hint{color:#f0dfba;text-shadow:0 0 1px #000,0 1px 3px #000,0 0 8px rgba(0,0,0,.85);}
    .tt-hint em,.tt-page-hint em{color:#e2c88f;}
    .tt-hint{display:block;font-family:var(--tt-ja);font-size:.85rem;color:#c9a86a;margin-top:6px;}
    .tt-hint rt{font-size:.5em;}
    .tt-slips{width:min(94vw,560px);display:grid;grid-template-columns:1fr;gap:10px;}
    @media (min-width:760px){.tt-slips{width:min(94vw,760px);grid-template-columns:1fr 1fr;}}
    .tt-more-row{display:flex;justify-content:center;width:100%;margin:12px 0 2px;}
    .tt-more-row[hidden]{display:none;}
    .tt-root .tt-more{display:inline-flex;align-items:center;gap:10px;min-height:44px;padding:0 18px;border-radius:999px;cursor:pointer;
      border:1px solid rgba(201,168,106,.6);background:rgba(18,10,6,.7);color:#eadcc2;font-family:var(--tt-en);font-size:.95rem;}
    .tt-root .tt-more span[lang="ja"]{font-family:var(--tt-ja);font-weight:600;}
    .tt-root .tt-more rt{font-size:.55em;}
    .tt-root .tt-more b{font-weight:400;color:#c9a86a;font-size:.85rem;}
    .tt-root .tt-slip{position:relative;display:flex;align-items:center;gap:10px;min-height:52px;padding:10px 14px 10px 40px;border:0;border-radius:2px;
      background:#e9dcc0;color:#2b1c10;text-align:left;cursor:pointer;font-family:var(--tt-en);font-size:1.18rem;line-height:1.3;
      box-shadow:0 3px 8px rgba(0,0,0,.55);transform:rotate(-.35deg);transition:transform .15s ease,background .2s,box-shadow .2s;}
    .tt-root .tt-slip:nth-child(2n){transform:rotate(.3deg);}
    .tt-root .tt-slip svg{position:absolute;left:12px;top:50%;width:18px;height:18px;margin-top:-9px;fill:#9a7a48;opacity:.75;}
    .tt-root .tt-slip.on{background:var(--c,#f6ecd4);transform:translateX(6px) rotate(0);box-shadow:0 0 0 3px #f6ebd6,0 0 0 7px rgba(246,235,214,.15),0 6px 14px rgba(0,0,0,.6);}
    .tt-root .tt-slip.on svg{fill:#2b1c10;opacity:.8;}
    .tt-root .tt-slip.on::after{content:'\\2713';position:absolute;left:-11px;top:-11px;width:26px;height:26px;border-radius:50%;
      background:#2b1c10;color:var(--c,#f6ecd4);border:2px solid #f6ebd6;display:grid;place-items:center;font:700 15px/1 var(--tt-en);
      box-shadow:0 2px 6px rgba(0,0,0,.5);}
    .tt-root .tt-slip.speaking{background:#fff4dc;}
    .tt-foot{position:sticky;bottom:calc(-16px - var(--safe-bottom,0px));width:calc(100% + 28px);margin-left:-14px;margin-right:-14px;display:flex;flex-direction:column;align-items:center;gap:8px;
      margin-top:auto;padding:30px 0 calc(16px + var(--safe-bottom,0px));background:linear-gradient(rgba(18,10,6,0),rgba(18,10,6,.88) 55%);}
    /* The foot sits at the bottom of the screen (margin-top:auto in a body
       that fills the screen), so its dark fade always ends at the screen's
       edge, never as a hard band partway down a tall screen. */
    .tt-root.tt-calm .tt-body{opacity:.35;filter:grayscale(.6);pointer-events:none;transition:opacity .2s;}
    .tt-calm-toast{position:fixed;left:50%;top:42%;z-index:2;width:min(86vw,360px);padding:20px 20px 16px;border-radius:16px;
      background:#2b1c10;border:2px solid #e9cf95;box-shadow:0 0 40px rgba(233,207,149,.35),0 12px 30px rgba(0,0,0,.7);
      display:none;flex-direction:column;align-items:center;gap:8px;text-align:center;transform:translate(-50%,-50%);}
    .tt-root.tt-calm .tt-calm-toast{display:flex;}
    .tt-calm-ja{font-family:var(--tt-ja);font-size:1.5rem;font-weight:600;color:#f6ebd6;}
    .tt-calm-en{font-family:var(--tt-en);font-size:1rem;color:#e9dcc4;white-space:nowrap;}
    .tt-calm-bar{align-self:stretch;height:8px;border-radius:4px;background:rgba(246,235,214,.15);overflow:hidden;margin-top:6px;}
    .tt-calm-bar i{display:block;height:100%;width:100%;background:#e9cf95;transform-origin:left;}
    .tt-root.tt-calm .tt-calm-bar i{animation:ttCalm 3s linear forwards;}
    @keyframes ttCalm{from{transform:scaleX(1)}to{transform:scaleX(0)}}
    .tt-sofar{max-width:min(92vw,560px);text-align:center;font-family:var(--tt-en);font-size:1rem;color:#d9c6a2;min-height:1.2em;}
    .tt-root .tt-btn{min-width:170px;padding:12px 26px;border-radius:999px;border:1px solid #c9a86a;cursor:pointer;
      background:linear-gradient(#3a2716,#24170c);color:#f3e6cc;font-family:var(--tt-ja);
      font-size:1.02rem;font-weight:600;display:inline-flex;flex-direction:column;align-items:center;line-height:1.25;
      box-shadow:0 6px 16px rgba(0,0,0,.55);transition:opacity .2s,transform .12s;}
    .tt-root .tt-btn small{font-family:var(--tt-en);font-weight:400;font-size:.85rem;color:#c9a86a;}
    .tt-root .tt-btn rt{font-size:.5em;}
    .tt-root .tt-btn:active{transform:translateY(1px);}
    .tt-root .tt-btn[disabled]{cursor:default;color:rgba(243,230,204,.38);border-color:rgba(201,168,106,.28);background:#1c120a;box-shadow:none;}
    .tt-root .tt-btn[disabled] small{color:rgba(201,168,106,.38);}
    .tt-root .tt-btn.quiet{background:rgba(18,10,6,.55);border-color:rgba(234,220,194,.35);}
    .tt-page{position:relative;width:min(92vw,560px);margin:8px 0 6px;padding:22px 20px 26px 58px;border-radius:2px;background-color:#efe4cb;
      background-image:linear-gradient(90deg,transparent 44px,rgba(170,60,50,.45) 44px,rgba(170,60,50,.45) 46px,transparent 46px),
        repeating-linear-gradient(transparent 0,transparent 37px,rgba(70,90,130,.28) 37px,rgba(70,90,130,.28) 38px);
      background-position:0 0,0 22px;box-shadow:0 10px 28px rgba(0,0,0,.65);transform:rotate(-.4deg);color:#2b1c10;}
    .tt-line{margin:0;min-height:38px;padding:2px 6px;font-family:var(--tt-en);font-size:1.32rem;line-height:38px;border-radius:2px;
      transition:background .2s,color .2s;}
    .tt-line.speaking{background:rgba(201,168,106,.35);}
    .tt-page-hint{display:block;margin-top:4px;font-family:var(--tt-en);font-size:.98rem;color:#d9c6a2;}
    .tt-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin:16px 0 8px;}
    .tt-root .tt-brain{position:absolute;top:calc(10px + var(--safe-top,0px));left:12px;width:44px;height:44px;border-radius:50%;
      border:1px solid rgba(201,168,106,.55);background:rgba(18,10,6,.55);color:#c9a86a;cursor:pointer;display:grid;place-items:center;padding:0;}
    .tt-root .tt-brain svg{width:26px;height:26px;}
    .tt-saved-note{display:block;margin-top:8px;font-family:var(--tt-ja);font-size:.82rem;color:#c9a86a;}
    .tt-saved-note rt{font-size:.5em;}
    .tt-saved-note em{font-family:var(--tt-en);font-size:.74rem;color:#b9a27c;}
    .tt-stamp{position:absolute;right:-10px;top:-26px;width:84px;height:84px;background:rgba(239,228,203,.55);border-radius:50%;border:3px solid rgba(160,40,32,.85);
      color:rgba(160,40,32,.9);display:flex;flex-direction:column;align-items:center;justify-content:center;transform:rotate(-14deg) scale(1.6);
      opacity:0;pointer-events:none;font-family:var(--tt-ja);font-weight:700;font-size:1.05rem;
      box-shadow:inset 0 0 0 2px rgba(160,40,32,.25);}
    .tt-stamp small{font-family:var(--tt-en);font-size:.6rem;letter-spacing:.18em;}
    .tt-page.stamped .tt-stamp{opacity:1;transform:rotate(-14deg) scale(1);transition:transform .16s cubic-bezier(.3,1.6,.5,1),opacity .1s;}
    .tt-save-msg{margin:4px 0 0;padding:8px 14px;border-radius:3px;background:#e9dcc0;color:#6b1d16;font-family:var(--tt-en);font-size:.85rem;text-align:center;}
    .tt-save-msg[hidden]{display:none;}
    .tt-ledger-head{margin-top:clamp(18px,5svh,48px);}
    .tt-ledger{width:min(92vw,560px);display:flex;flex-direction:column;gap:10px;margin-bottom:24px;}
    .tt-ledger h4{margin:14px 0 2px;font-family:var(--tt-ja);font-size:1rem;color:#f3e6cc;font-weight:600;}
    .tt-ledger h4 small,.tt-week small,.tt-empty small{font-family:var(--tt-en);font-weight:400;font-size:.76rem;color:#c9a86a;margin-left:6px;}
    .tt-ledger rt{font-size:.5em;}
    .tt-week{list-style:none;margin:0;padding:12px 16px;border-radius:2px;background:#e9dcc0;color:#2b1c10;box-shadow:0 4px 12px rgba(0,0,0,.55);
      font-family:var(--tt-ja);font-size:1.02rem;line-height:1.9;}
    .tt-week small{color:#6b5436;}
    .tt-saved{display:flex;flex-direction:column;gap:8px;}
    .tt-root .tt-saved-item{display:flex;flex-direction:column;gap:3px;text-align:left;padding:10px 14px;border:0;border-radius:2px;cursor:pointer;
      background:#efe4cb;color:#2b1c10;box-shadow:0 3px 8px rgba(0,0,0,.5);font-family:var(--tt-en);}
    .tt-saved-day{font-size:.78rem;color:#6b5436;font-family:var(--tt-ja);}
    .tt-saved-day .nw{white-space:nowrap;}
    .tt-saved-text{font-size:1rem;line-height:1.4;}
    .tt-days{display:flex;flex-direction:column;gap:6px;}
    .tt-day{border-radius:2px;background:rgba(233,220,192,.92);color:#2b1c10;box-shadow:0 2px 6px rgba(0,0,0,.45);}
    .tt-day summary{display:flex;justify-content:space-between;gap:10px;padding:9px 14px;cursor:pointer;list-style:none;font-family:var(--tt-en);}
    .tt-day summary::-webkit-details-marker{display:none;}
    .tt-day-date{font-weight:700;font-family:var(--tt-ja);}
    .tt-day-stats{font-size:.85rem;color:#4a3826;font-family:var(--tt-ja);}
    .tt-day-stats i{font-style:normal;margin:0 6px;color:#9a7a48;}
    .tt-day ul{margin:0;padding:0 14px 10px 32px;font-family:var(--tt-en);font-size:.92rem;line-height:1.5;}
    .tt-day .tt-empty{padding:0 14px 10px;margin:0;}
    .tt-empty{margin:0;font-family:var(--tt-ja);color:#d9c6a2;font-size:.9rem;}
    .tt-slip-row{position:relative;display:flex;flex-direction:column;}
    .tt-root .tt-slip-row .tt-slip{padding-right:56px;}
    .tt-root .tt-mean{position:absolute;right:8px;top:8px;width:36px;height:36px;border-radius:50%;border:1px solid #b58f4a;
      background:#f3e7cc;color:#6b4a1e;font-family:var(--tt-ja);font-size:.95rem;
      font-weight:700;cursor:pointer;display:grid;place-items:center;padding:0;box-shadow:0 1px 3px rgba(0,0,0,.35);}
    .tt-root .tt-mean.on{background:#c9a86a;color:#2b1c10;}
    .tt-slip-ja{margin:-2px 6px 0;padding:8px 12px;background:rgba(24,14,8,.85);border-radius:0 0 3px 3px;color:#efe2c6;
      font-family:var(--tt-ja);font-size:.92rem;line-height:1.9;}
    .tt-slip-ja[hidden],.tt-line-ja[hidden]{display:none;}
    .tt-slip-ja rt,.tt-line-ja rt,.tt-card-ja rt{font-size:.55em;}
    .tt-line-ja{display:block;margin:-6px 0 4px;font-family:var(--tt-ja);font-size:.86rem;
      line-height:1.8;color:#5a4630;}
    .tt-root .tt-root-link{background:none;border:0;cursor:pointer;color:#e2d2b2;text-decoration:underline;text-underline-offset:3px;
      font-family:var(--tt-ja);font-size:.86rem;padding:6px 10px;margin-top:2px;}
    .tt-root .tt-root-link small{font-family:var(--tt-en);color:#b9a27c;}
    .tt-root .tt-root-link rt{font-size:.5em;}
    .tt-card-ja{display:block;max-width:100%;font-family:var(--tt-ja);font-size:.9rem;color:#4a3826;padding-left:4px;}
    @media (prefers-reduced-motion:reduce){.tt-page.stamped .tt-stamp{transition:none;}}
    @media (orientation:landscape){.tt-head{margin-bottom:10px;}.tt-root .tt-say{margin-top:6px;}.tt-obj{margin-top:4px;}}
    @media (prefers-reduced-motion:reduce){.tt-root{transition:none;}.tt-tile{transition:none;}.tt-root.tt-calm .tt-calm-bar i{animation:none;}}
    /* One line each: fitText() shrinks what is too wide; .tt-wrap is the last resort. */
    .tt-title,.tt-title-en,.tt-say > span,.tt-cue-ja,.tt-hint,.tt-page-hint,.tt-ja,.tt-en,.tt-slip > span,.tt-slip-ja,.tt-line-text,.tt-line-ja,
    .tt-card-ja,.tt-btn > span,.tt-btn > small,.tt-back > span,.tt-saved-note,
    .tt-sofar,.tt-saved-text,.tt-calm-en,.tt-root-link,.tt-pop-ja,.tt-pop-en,.tt-ticket > span,.tt-hint-open > span{white-space:nowrap;max-width:100%;min-width:0;}
    .tt-root .tt-wrap{white-space:normal;}
    .tt-ja .nw{white-space:nowrap;}
    .tt-slip > span{flex:1 1 auto;}
    .tt-line-text{display:block;}
    .tt-title,.tt-cue-ja{max-width:100%;}
    .tt-top{display:flex;flex-direction:column;align-items:center;width:100%;}
    /* Phones: a tighter drawer frame gives the tiles (and their labels) more room. */
    @media (max-width:480px){.tt-root{padding-left:8px;padding-right:8px;}.tt-drawer{padding:8px;gap:8px;}
      .tt-foot{width:calc(100% + 16px);margin-left:-8px;margin-right:-8px;}}
    /* Wide landscape (iPad): title beside the tiles; object beside the cue. */
    @media (orientation:landscape) and (min-width:900px){
      .tt-body.tt-v-drawer{display:grid;grid-template-columns:minmax(300px,420px) auto;grid-template-areas:"head drawer";
        justify-content:center;align-content:center;align-items:center;column-gap:clamp(28px,4vw,64px);row-gap:8px;}
      .tt-v-drawer .tt-head{grid-area:head;margin:0;align-self:center;}
      .tt-body.tt-v-drawer{padding-top:48px;}
      .tt-v-drawer .tt-drawer{grid-area:drawer;grid-template-columns:repeat(var(--cols-wide,3),var(--tile));
        --tile:max(110px,min(190px,calc((100svh - 190px) / var(--rows-wide,3) - 64px)));}
      .tt-top{flex-direction:row;justify-content:center;gap:28px;width:min(94vw,1100px);margin-top:clamp(8px,3svh,32px);}
      .tt-top .tt-obj{margin:0;flex:none;}
      .tt-top .tt-cue{margin:0;align-items:flex-start;text-align:left;min-width:0;flex:0 1 auto;}
    }
    /* Pass 3: the ヒント button and the tips popup. */
    .tt-root .tt-hint-open{position:absolute;top:calc(10px + var(--safe-top,0px));right:66px;height:44px;padding:0 16px 0 12px;border-radius:999px;
      border:1px solid rgba(201,168,106,.55);background:rgba(18,10,6,.6);color:#f3e6cc;cursor:pointer;display:inline-flex;align-items:center;gap:6px;
      font-family:var(--tt-ja);font-weight:600;font-size:1rem;z-index:3;}
    .tt-root .tt-hint-open[hidden]{display:none;}
    .tt-root .tt-hint-open svg{width:20px;height:20px;color:#e9cf95;}
    .tt-root .tt-close{z-index:3;}
    .tt-pop{position:fixed;inset:0;z-index:5;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(10,6,3,.72);}
    .tt-pop-card{width:min(94vw,640px);max-height:calc(100svh - 32px);overflow-y:auto;padding:24px 26px 22px;border-radius:18px;background:#f3ead3;color:#2b1c10;
      box-shadow:0 20px 60px rgba(0,0,0,.7);display:flex;flex-direction:column;gap:14px;}
    .tt-pop-head{display:flex;align-items:center;gap:12px;}
    .tt-pop-icon{flex:none;width:44px;height:44px;border-radius:50%;background:#e9cf95;color:#2b1c10;display:grid;place-items:center;
      font-family:var(--tt-en);font-weight:700;font-size:1.3rem;}
    .tt-pop-icon.q{background:#beb0dc;}.tt-pop-icon.back{background:#9fcfc8;}
    .tt-pop-icon svg{width:24px;height:24px;}
    .tt-pop-title{font-family:var(--tt-ja);font-weight:600;font-size:1.5rem;}
    .tt-pop-title rt{font-size:.45em;}
    .tt-pop-lines{display:flex;flex-direction:column;gap:6px;}
    .tt-pop-line{margin:0;display:flex;align-items:flex-start;gap:12px;}
    .tt-pop-dot{flex:none;width:12px;height:12px;border-radius:50%;margin-top:.85em;background:#b3d3a8;}
    .tt-pop-dot.d1{background:#a9c3de;}.tt-pop-dot.d2{background:#ddb0c2;}.tt-pop-dot.d3{background:#e9cf95;}
    .tt-pop-ja{flex:1 1 auto;font-family:var(--tt-ja);font-weight:600;font-size:1.2rem;line-height:1.9;}
    .tt-pop-ja rt{font-size:.5em;font-weight:400;}
    .tt-pop-ja .nw{white-space:nowrap;}
    .tt-pop-ja.tt-wrap .nw{display:inline-block;}   /* last resort: break only after 、 */
    .tt-pop-en-lines{display:flex;flex-direction:column;gap:2px;padding:10px 14px;border-radius:10px;background:rgba(43,28,16,.07);}
    .tt-pop-en-lines[hidden]{display:none;}
    .tt-pop-en{display:block;font-family:var(--tt-en);font-size:1.05rem;line-height:1.5;color:#4a3826;}
    .tt-pop-extra{display:flex;flex-direction:column;align-items:flex-start;gap:6px;}
    .tt-root .tt-pop-extra .tt-say{margin:0;background:#2b1c10;border-color:#2b1c10;color:#f3e6cc;font-size:1.15rem;padding:10px 18px 10px 12px;}
    .tt-pop-extra .tt-card-ja{font-size:1.05rem;color:#4a3826;padding-left:6px;}
    .tt-pop-foot{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:4px;}
    .tt-root .tt-pop-en-btn{height:44px;padding:0 16px;border-radius:22px;border:1.5px solid rgba(43,28,16,.3);background:transparent;color:#5a4630;
      font-family:var(--tt-en);font-weight:700;font-size:1rem;cursor:pointer;}
    .tt-root .tt-pop-en-btn[aria-pressed="true"]{background:#2b1c10;color:#f3e6cc;border-color:#2b1c10;}
    .tt-root .tt-pop-ok{height:54px;padding:0 30px;border-radius:27px;border:0;background:#2b1c10;color:#f6ebd6;font-family:var(--tt-ja);font-weight:600;
      font-size:1.2rem;cursor:pointer;box-shadow:0 4px 0 rgba(0,0,0,.3);}
    .tt-root.tt-calm .tt-pop{pointer-events:none;opacity:.35;}
    .tt-tickets{display:flex;gap:12px;width:min(92vw,560px);margin:14px 0 24px;}
    .tt-root .tt-ticket{flex:1 1 0;min-width:0;display:flex;align-items:center;gap:10px;padding:12px 14px;border-radius:12px;cursor:pointer;text-align:left;
      border:1.5px dashed rgba(201,168,106,.75);background:rgba(18,10,6,.6);color:#f3e6cc;font-family:var(--tt-ja);font-weight:600;font-size:1.05rem;}
    .tt-ticket-icon{flex:none;width:36px;height:36px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-family:var(--tt-en);
      font-weight:700;font-size:1.15rem;color:#2b1c10;background:#beb0dc;}
    .tt-ticket-icon.back{background:#9fcfc8;}
    .tt-ticket rt{font-size:.5em;}
    @media (max-height:480px){.tt-pop{padding:8px;}.tt-pop-card{max-height:calc(100svh - 16px);padding:12px 20px;gap:4px;}.tt-pop-lines{gap:0;}
      .tt-pop-icon{width:32px;height:32px;}.tt-pop-title{font-size:1.2rem;}.tt-pop-ja{font-size:1.02rem;line-height:1.75;}
      .tt-pop-foot{position:sticky;bottom:-12px;margin:0;padding:6px 0;background:#f3ead3;}.tt-root .tt-pop-ok{height:44px;}}
    @media (max-width:480px){.tt-root .tt-hint-open{right:60px;}.tt-tickets{flex-direction:column;}.tt-pop-card{padding:20px 18px 18px;}.tt-pop-ja{font-size:1.08rem;}}
    .tt-root:focus{outline:none;}
    .tt-root button:focus-visible{outline:3px solid #f6ebd6;outline-offset:2px;box-shadow:0 0 0 6px rgba(43,28,16,.65);}
    /* Pass 4: colour for choices and main buttons. */
    .tt-root .tt-say{background:#e9cf95;color:#2b1c10;border-color:#e9cf95;font-weight:700;box-shadow:0 3px 0 rgba(0,0,0,.35);}
    .tt-root .tt-btn.tt-play,.tt-root .tt-btn.tt-make,.tt-root .tt-btn.tt-next:not([disabled]){background:#e9cf95;border-color:#e9cf95;color:#2b1c10;}
    .tt-root .tt-btn.tt-done{background:#b3d3a8;border-color:#b3d3a8;color:#2b1c10;}
    .tt-root .tt-btn.tt-play small,.tt-root .tt-btn.tt-make small,.tt-root .tt-btn.tt-next:not([disabled]) small,.tt-root .tt-btn.tt-done small{color:#4a3826;}
    .tt-obj .tt-tag{border-top-color:var(--c,#c9a86a);}
    .tt-line{display:flex;flex-wrap:wrap;align-items:center;column-gap:12px;}
    .tt-line-text{flex:1 1 0;}
    .tt-line .tt-line-ja{flex:0 0 100%;padding-left:calc(5.4em + 12px);}
    .tt-role{flex:none;width:5.4em;height:26px;border-radius:13px;display:grid;place-items:center;font-family:var(--tt-ja);font-weight:600;
      font-size:.8rem;line-height:1;color:#2b1c10;white-space:nowrap;}
    .tt-role.r-main{background:#a9c3de;}.tt-role.r-detail{background:#e7b9a0;}.tt-role.r-feeling{background:#ddb0c2;}
    /* Phones: a narrower margin and smaller labels leave the English its size. */
    @media (max-width:480px){
      .tt-page{padding-left:36px;padding-right:12px;background-image:linear-gradient(90deg,transparent 26px,rgba(170,60,50,.45) 26px,rgba(170,60,50,.45) 28px,transparent 28px),
        repeating-linear-gradient(transparent 0,transparent 37px,rgba(70,90,130,.28) 37px,rgba(70,90,130,.28) 38px);}
      .tt-line{column-gap:8px;padding:2px 2px;}
      .tt-role{width:4.2em;font-size:.7rem;height:22px;}
      .tt-line .tt-line-ja{padding-left:calc(4.2em * .7 / .86 + 8px);}
    }
    .tt-line.speaking .tt-line-text{text-decoration:underline;text-decoration-color:rgba(43,28,16,.35);text-underline-offset:6px;}
    `;
    const style = document.createElement('style');
    style.id = 'tt-styles';
    style.textContent = css;
    document.head.appendChild(style);
  }

  const SPEAKER_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>';

  /* ── Screen ─────────────────────────────────────────────── */
  let rootEl = null;
  let onKey = null;

  function tileHtml(g) {
    return `<button class="tt-tile" type="button" data-group="${escapeHtml(g.id)}" style="--c:${colorFor(g)}">
        <span class="tt-pic"><img src="${ART}news/${escapeHtml(g.id)}.webp" alt="" width="512" height="512" decoding="async" draggable="false"></span>
        <span class="tt-tag"><span class="tt-ja" lang="ja">${phrases(g.label_ja)}</span><span class="tt-en">${escapeHtml(g.label)}</span></span>
      </button>`;
  }

  // state for the open screen; reset on open and on Start over.
  let state = null;
  function body() { return rootEl && rootEl.querySelector('.tt-body'); }
  function scrollTop() { try { rootEl.scrollTop = 0; } catch (e) {} }
  // The tip for a building step: the group's own tip for details.
  function stepCoach(data, group, st) {
    const c = data.coaching || {};
    if (st.key === 'main') return c.main;
    if (st.key === 'detail') return (group && group.coach_detail) || c.detail;
    if (st.key === 'feeling') return c.feeling;
    return null;
  }
  const MEAN_BTN = (open) => `<button class="tt-mean${open ? ' on' : ''}" type="button" aria-label="日本語" aria-pressed="${open ? 'true' : 'false'}" lang="ja">あ</button>`;
  function stepCue(st) {
    return `<div class="tt-cue">
        <div class="tt-cue-ja" lang="ja">${st.prompt ? ruby(st.prompt.ja) : ''}</div>
        ${st.prompt ? `<button class="tt-say" type="button">${SPEAKER_SVG}<span>${escapeHtml(st.prompt.text)}</span></button>` : ''}
        ${st.max > 1 ? `<span class="tt-hint" lang="ja">${ruby('一[ひと]つか二[ふた]つえらんでね')} <em>Pick one or two</em></span>` : ''}
        ${st.min === 0 ? `<span class="tt-hint" lang="ja">えらばなくてもいいよ <em>You can skip this one</em></span>` : ''}
      </div>`;
  }
  function objectHtml(group) {
    return `<div class="tt-obj" style="--c:${colorFor(group)}"><img src="${ART}news/${escapeHtml(group.id)}.webp" alt="" width="512" height="512" decoding="async" draggable="false">
        <span class="tt-tag"><span class="tt-ja" lang="ja">${phrases(group.label_ja)}</span><span class="tt-en">${escapeHtml(group.label)}</span></span></div>`;
  }
  function dotsHtml(index) {
    return `<div class="tt-dots" aria-hidden="true">${[0, 1, 2, 3].map((i) => `<span class="tt-dot${i === index ? ' on' : i < index ? ' done' : ''}"></span>`).join('')}</div>`;
  }
  const BACK = `<button class="tt-back" type="button">&lsaquo; <span lang="ja">もどる</span><small>Back</small></button>`;

  // Every line in the bank by id, for saved news and the record.
  function lineIndex(data) {
    const map = new Map();
    const add = (o) => { if (o && o.id) map.set(o.id, o); };
    (data.prompts || []).forEach(add);
    Object.values(data.shared || {}).forEach((list) => list.forEach(add));
    (data.groups || []).forEach((g) => [...(g.main || []), ...(g.detail || []), ...(g.feeling || [])].forEach(add));
    return map;
  }
  function groupById(data, id) { return (data.groups || []).find((g) => g.id === id) || null; }
  function prettyDay(dayKey) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey || '');
    if (!m) return escapeHtml(dayKey || '');
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    const wd = ['日', '月', '火', '水', '木', '金', '土'][d.getUTCDay()];
    return `${+m[2]}/${+m[3]} (${wd})`;
  }

  const BRAIN_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3.5a3 3 0 0 0-3 2.6A3 3 0 0 0 3.6 9a3 3 0 0 0 .3 4.8A3 3 0 0 0 6 18.5 3 3 0 0 0 11 19.6V4.6A3 3 0 0 0 9 3.5zm6 0a3 3 0 0 1 3 2.6A3 3 0 0 1 20.4 9a3 3 0 0 1-.3 4.8 3 3 0 0 1-2.1 4.7 3 3 0 0 1-5 1.1V4.6a3 3 0 0 1 2-1.1z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M7.5 9.5c1 0 1.8.6 2 1.5M16.5 9.5c-1 0-1.8.6-2 1.5M7.8 14.5c.9-.2 1.8.2 2.2 1M16.2 14.5c-.9-.2-1.8.2-2.2 1" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';

  function renderDrawer(data, quiet) {
    if (!rootEl) return;
    cancelPlayback();
    state = { data, view: 'drawer' };
    const prompt = openingPrompt(data);
    const st = store();
    const week = st ? st.weekSummary() : null;
    const body = rootEl.querySelector('.tt-body');
    setView(body, 'drawer');
    body.innerHTML = `
      <button class="tt-brain" type="button" aria-label="My record">${BRAIN_SVG}</button>
      <header class="tt-head">
        <div class="tt-title" lang="ja">${prompt ? ruby(prompt.ja) : ''}</div>
        ${prompt ? `<button class="tt-say" type="button">${SPEAKER_SVG}<span>${escapeHtml(prompt.text)}</span></button>` : ''}
        ${week && week.prepared ? `<span class="tt-saved-note" lang="ja">${ruby('今週[こんしゅう]のニュースはほぞんずみ')} <em>Saved this week</em></span>` : ''}
      </header>
      <div class="tt-drawer">${orderedGroups(data).map(tileHtml).join('')}</div>`;
    // Rows of three tiles share the screen height. Wide landscape (iPad)
    // takes four across once there are more than nine, so it stays three rows.
    const tiles = orderedGroups(data).length;
    const wideCols = tiles > 9 ? 4 : 3;
    try {
      rootEl.style.setProperty('--rows', String(Math.max(3, Math.ceil(tiles / 3))));
      rootEl.style.setProperty('--cols-wide', String(wideCols));
      rootEl.style.setProperty('--rows-wide', String(Math.max(3, Math.ceil(tiles / wideCols))));
    } catch (e) {}
    const say = body.querySelector('.tt-say');
    if (say) say.addEventListener('click', guarded('say', 0, () => playNow(prompt)));
    body.querySelector('.tt-brain').addEventListener('click', guarded('nav', TAP.navMs, () => { sfx('paper'); renderLedger(); }));
    body.querySelectorAll('.tt-tile').forEach((btn) => {
      btn.addEventListener('click', guarded('nav', TAP.navMs, () => pick(btn.dataset.group)));
    });
    scrollTop();
    scheduleFit();
    if (!quiet) later(() => playClip(prompt), 450);
    // The drawer's tips open by themselves once a week (per student).
    // Its own timer (a sound starting does not cancel it), and it is marked
    // seen only once it has really opened.
    if (!quiet && st && st.key() && typeof st.tipsSeenThisWeek === 'function' && !st.tipsSeenThisWeek()) {
      const dialog = rootEl;
      tipsTimer = setTimeout(() => {
        tipsTimer = 0;
        if (rootEl !== dialog || !state || state.view !== 'drawer' || state.popup) return;
        openPopup('tips', rootEl.querySelector('.tt-hint-open'));
        if (state && state.popup === 'tips') st.markTipsSeen();
      }, 700);
    }
  }

  // One building step: the object, the cue, the slips, and Next.
  function renderStep() {
    const b = body();
    if (!b || !state) return;
    cancelPlayback();
    const st = state.steps[state.step];
    state.view = 'step';
    setView(b, 'step');
    b.innerHTML = `
      <div class="tt-bar">${BACK}${dotsHtml(state.step)}</div>
      <div class="tt-top">${objectHtml(state.group)}${stepCue(st)}</div>
      <div class="tt-slips"></div>
      <div class="tt-more-row" hidden><button class="tt-more" type="button"><span lang="ja">${ruby('ほかの文[ぶん]')}</span>More lines<b></b></button></div>
      <div class="tt-foot"><div class="tt-sofar"></div>
        <button class="tt-btn tt-next" type="button" disabled><span lang="ja">つぎへ</span><small>Next</small></button></div>`;
    b.querySelector('.tt-back').addEventListener('click', guarded('nav', TAP.navMs, back));
    const say = b.querySelector('.tt-say');
    if (say) say.addEventListener('click', guarded('say', 0, () => playNow(st.prompt)));
    b.querySelector('.tt-next').addEventListener('click', guarded('nav', TAP.navMs, next));
    b.querySelector('.tt-more').addEventListener('click', guarded('more', TAP.navMs, morePage));
    state.page = 0;
    refreshStep();
    scrollTop();
    later(() => playClip(st.prompt), 350);
  }
  // Redraws the slips (a pick can rule others out), the news so far, and
  // whether Next is ready.
  function refreshStep() {
    const b = body();
    if (!b || !state || state.view !== 'step') return;
    const st = state.steps[state.step];
    const picked = state.picks[st.key];
    const slips = b.querySelector('.tt-slips');
    if (slips) {
      const open = state.meanings || (state.meanings = []);
      const pg = slipPage(availableOptions(state.data, state.steps, state.step, state.picks), picked, state.page || 0);
      state.page = pg.page;
      state.pages = pg.pages;
      slips.innerHTML = pg.items
        .map((o) => `<div class="tt-slip-row" data-id="${escapeHtml(o.id)}"><button class="tt-slip${picked.includes(o.id) ? ' on' : ''}" type="button" data-id="${escapeHtml(o.id)}">${SPEAKER_SVG}<span>${escapeHtml(o.text)}</span></button>${o.ja ? `${MEAN_BTN(open.includes(o.id))}<div class="tt-slip-ja" lang="ja"${open.includes(o.id) ? '' : ' hidden'}>${ruby(o.ja)}</div>` : ''}</div>`).join('');
      slips.querySelectorAll('.tt-slip').forEach((el) => el.addEventListener('click', guarded(`slip:${el.dataset.id}`, TAP.slipMs, () => choose(el.dataset.id))));
      slips.querySelectorAll('.tt-slip-row').forEach((row) => {
        const btn = row.querySelector('.tt-mean');
        if (btn) btn.addEventListener('click', guarded(`mean:${row.dataset.id}`, TAP.meanMs, () => toggleMeaning(row.dataset.id)));
      });
    }
    const moreRow = b.querySelector('.tt-more-row');
    if (moreRow) {
      moreRow.hidden = !(state.pages > 1);
      const count = moreRow.querySelector('b');
      if (count) count.textContent = state.pages > 1 ? `${state.page + 1}/${state.pages}` : '';
    }
    const sofar = b.querySelector('.tt-sofar');
    if (sofar) sofar.textContent = newsLines(state.steps, state.picks).map((o) => o.text).join(' ');
    const nx = b.querySelector('.tt-next');
    if (nx) nx.disabled = picked.length < st.min;
    scheduleFit();
  }
  // Turns to the next page of slips (after the last, back to the first).
  function morePage() {
    if (!state || state.view !== 'step' || !(state.pages > 1)) return;
    state.page = (state.page + 1) % state.pages;
    sfx('paper');
    refreshStep();
    try { const sl = body().querySelector('.tt-slips'); if (sl && sl.scrollIntoView) sl.scrollIntoView({ block: 'nearest' }); } catch (e) {}
  }
  // Shows or hides one slip's Japanese meaning (not practice, not an edit).
  function toggleMeaning(id) {
    if (!state || state.view !== 'step') return;
    const open = state.meanings || (state.meanings = []);
    state.meanings = open.includes(id) ? open.filter((x) => x !== id) : open.concat(id);
    sfx('paper');
    refreshStep();
  }
  function choose(id) {
    if (!state || state.view !== 'step') return;
    const st = state.steps[state.step];
    if (!availableOptions(state.data, state.steps, state.step, state.picks).some((o) => o.id === id)) return;
    const item = st.options.find((o) => o.id === id);
    const was = state.picks[st.key].includes(id);
    state.picks[st.key] = toggleChoice(state.picks[st.key], id, st.max);
    state.picks = prunePicks(state.data, state.steps, state.picks);
    sfx('paper');
    // Only the first pick of each slip in this build is practice, so
    // tapping one slip on and off again and again adds nothing.
    const counted = state.counted || (state.counted = []);
    if (!was && !counted.includes(id)) { counted.push(id); recordEdit(); }
    if (!was && item) playNow(item, true);
    refreshStep();
  }
  function next() {
    if (!state || state.view !== 'step') return;
    const st = state.steps[state.step];
    if (state.picks[st.key].length < st.min) return;
    sfx('paper');
    if (state.step < state.steps.length - 1) { state.step++; renderStep(); }
    else renderNews(newsLines(state.steps, state.picks), 'draft');
  }
  function back() {
    if (!state) return;
    sfx('paper');
    if (state.view === 'news' && state.mode === 'draft') { state.step = state.steps.length - 1; renderStep(); return; }
    if (state.view === 'news' && state.mode === 'saved') { renderLedger(); return; }
    if (state.view === 'step' && state.step > 0) { state.step--; renderStep(); return; }
    renderDrawer(state.data, true);
  }

  // The notebook page, in three modes:
  //   draft   the student's finished news: Listen, Start over, Done (saves)
  //   example the quiet-week example: Listen, Make my own
  //   saved   a saved news reopened from the record: Listen
  // The page plays itself once on arrival (draft: with the "say it all
  // together" cue); that automatic playback is not practice.
  function renderNews(lines, mode) {
    const b = body();
    if (!b || !state) return;
    cancelPlayback();
    state.view = 'news';
    state.mode = mode;
    state.lines = lines;
    const together = promptFor(state.data, state.group, 'together');
    const follow = followupFor(lines);
    const askback = (state.data.prompts || []).find((p) => p.step === 'askback') || null;
    state.follow = follow;
    const head = mode === 'example'
      ? `<div class="tt-cue"><div class="tt-cue-ja" lang="ja">${ruby('こんなふうに言[い]えるよ')}</div><span class="tt-page-hint">You could say it like this.</span></div>`
      : mode === 'saved'
        ? `<div class="tt-cue"><div class="tt-cue-ja" lang="ja">${ruby('ほぞんしたニュース')}</div><span class="tt-page-hint">${prettyDay(state.savedDay)} &middot; Saved news</span></div>`
        : `<div class="tt-cue"><div class="tt-cue-ja" lang="ja">${together ? ruby(together.ja) : ''}</div><span class="tt-page-hint">${together ? escapeHtml(together.text) : ''}</span></div>`;
    const actions = mode === 'example'
      ? `<button class="tt-btn tt-make" type="button"><span lang="ja">${ruby('自分[じぶん]のを作[つく]る')}</span><small>Make my own</small></button>`
      : mode === 'draft'
        ? `<button class="tt-btn quiet tt-redo" type="button"><span lang="ja">やりなおす</span><small>Start over</small></button>
           <button class="tt-btn tt-done" type="button"><span lang="ja">できた</span><small>Done</small></button>`
        : '';
    setView(b, 'news');
    b.innerHTML = `
      <div class="tt-bar">${BACK}${mode === 'draft' ? dotsHtml(3) : ''}</div>
      <div class="tt-top">${state.group ? objectHtml(state.group) : ''}${head}</div>
      <div class="tt-page">${lines.map((o, i) => `<p class="tt-line" data-i="${i}"><span class="tt-role r-${lineRole(o.id)}" lang="ja" title="${ROLES[lineRole(o.id)].en}">${ROLES[lineRole(o.id)].ja}</span><span class="tt-line-text">${escapeHtml(o.text)}</span>${o.ja ? `<span class="tt-line-ja" lang="ja" hidden>${ruby(o.ja)}</span>` : ''}</p>`).join('')}<div class="tt-stamp" aria-hidden="true"><span lang="ja">ほぞん</span><small>SAVED</small></div></div>
      <p class="tt-save-msg" role="status" hidden></p>
      <div class="tt-actions">
        <button class="tt-btn tt-play" type="button"><span lang="ja">${ruby('ぜんぶ聞[き]く')}</span><small>Listen to it all</small></button>
        ${actions}
      </div>
      ${lines.some((o) => o.ja) ? `<button class="tt-root-link tt-page-mean" type="button" aria-pressed="false"><span lang="ja">${ruby('日本語[にほんご]を見[み]る')}</span> <small>Show the Japanese</small></button>` : ''}
      ${follow || (mode !== 'example' && askback) ? `<div class="tt-tickets">
        ${follow ? `<button class="tt-ticket tt-follow-open" type="button"><i class="tt-ticket-icon q">?</i><span lang="ja">${ruby('先生[せんせい]に聞[き]かれるかも')}</span></button>` : ''}
        ${mode !== 'example' && askback ? `<button class="tt-ticket tt-askback-open" type="button"><i class="tt-ticket-icon back">&#8644;</i><span lang="ja">${ruby('聞[き]きかえそう')}</span></button>` : ''}
      </div>` : ''}`;
    b.querySelector('.tt-back').addEventListener('click', guarded('nav', TAP.navMs, back));
    // Listen to it all: a tap while the page is being read does nothing.
    b.querySelector('.tt-play').addEventListener('click', guarded('play', 0, () => { if (!seqBusy) playNews(false, true); }));
    const make = b.querySelector('.tt-make');
    if (make) make.addEventListener('click', guarded('nav', TAP.navMs, () => { sfx('paper'); startBuild(state.group); }));
    const redo = b.querySelector('.tt-redo');
    if (redo) redo.addEventListener('click', guarded('nav', TAP.navMs, () => { sfx('paper'); renderDrawer(state.data, true); }));
    const done = b.querySelector('.tt-done');
    if (done) done.addEventListener('click', guarded('nav', TAP.navMs, saveDraft));
    const mean = b.querySelector('.tt-page-mean');
    if (mean) mean.addEventListener('click', guarded('mean:page', TAP.meanMs, () => {
      const on = mean.getAttribute('aria-pressed') !== 'true';
      mean.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.querySelectorAll('.tt-line-ja').forEach((el) => { el.hidden = !on; });
      scheduleFit();
      sfx('paper');
    }));
    const fopen = b.querySelector('.tt-follow-open');
    if (fopen && follow) fopen.addEventListener('click', guarded('nav', TAP.navMs, (e) => openPopup('follow', e && e.currentTarget)));
    const aopen = b.querySelector('.tt-askback-open');
    if (aopen && askback) aopen.addEventListener('click', guarded('nav', TAP.navMs, (e) => openPopup('askback', e && e.currentTarget)));
    scrollTop();
    scheduleFit();
    if (mode !== 'saved') later(() => playNews(mode === 'draft', false), 400);
  }
  // practice: true when the student pressed Listen (counts each line that
  // plays to its end); false for the automatic first playback.
  function playNews(withCue, practice) {
    if (!state || state.view !== 'news') return;
    const together = promptFor(state.data, state.group, 'together');
    const items = (withCue && together ? [together] : []).concat(state.lines);
    const offset = items.length - state.lines.length;
    playSequence(items, (i) => {
      const b = body();
      if (!b) return;
      b.querySelectorAll('.tt-line').forEach((el) => el.classList.toggle('speaking', Number(el.dataset.i) === i - offset));
    }, practice ? recordListen : null);
  }
  // Done: save on this device, stamp the page, then back to the drawer.
  function saveDraft() {
    if (!state || state.view !== 'news' || state.mode !== 'draft' || state.saving) return;
    const st = store();
    const saved = st ? st.saveNews({ group: state.group.id, lines: state.lines }) : null;
    const b = body();
    if (!saved) {
      const msg = b && b.querySelector('.tt-save-msg');
      if (msg) {
        msg.hidden = false;
        msg.innerHTML = `<span lang="ja">${ruby('ほぞんできませんでした。もう一度[いちど]ためしてね。')}</span> Could not save. Please try again.`;
      }
      return;
    }
    state.saving = true;
    cancelPlayback();
    sfx('stamp');
    if (b) {
      const page = b.querySelector('.tt-page');
      if (page) page.classList.add('stamped');
      b.querySelectorAll('.tt-actions .tt-btn, .tt-back').forEach((el) => { el.disabled = true; });
    }
    const data = state.data;
    later(() => { if (state && state.data === data) renderDrawer(data, true); }, 1400);
  }

  // The brain: this week's two signals, saved news to reopen, and a dated
  // record of practice (which lines they heard, how many slips they picked).
  function renderLedger() {
    const b = body();
    if (!b || !state) return;
    cancelPlayback();
    setView(b, 'ledger');
    const data = state.data;
    state = { data, view: 'ledger' };
    const st = store();
    const week = st ? st.weekSummary() : { prepared: false, practiceDays: 0 };
    const rec = st ? st.ledger() : { news: [], days: [] };
    const index = lineIndex(data);
    const days = rec.days.filter((d) => st && st.isPracticeDay(d) || d.saves > 0).slice(0, 21);
    const weekLines = [
      week.prepared ? `<li lang="ja">${ruby('今週[こんしゅう]のニュースを準備[じゅんび]しました')}<small>News saved this week</small></li>` : '',
      week.practiceDays > 0 ? `<li lang="ja">${ruby(`今週[こんしゅう]の練習[れんしゅう]：${week.practiceDays}日[にち]`)}<small>Practice this week: ${week.practiceDays} ${week.practiceDays === 1 ? 'day' : 'days'}</small></li>` : '',
    ].join('');
    b.innerHTML = `
      <div class="tt-bar">${BACK}</div>
      <header class="tt-head tt-ledger-head">
        <div class="tt-title" lang="ja">${ruby('わたしのきろく')}</div>
        <div class="tt-title-en">My record</div>
      </header>
      <div class="tt-ledger">
        ${weekLines ? `<ul class="tt-week">${weekLines}</ul>` : ''}
        <h4 lang="ja">${ruby('ほぞんしたニュース')} <small>Saved news</small></h4>
        ${rec.news.length ? `<div class="tt-saved">${rec.news.slice(0, 10).map((n, i) => {
          const g = groupById(data, n.group);
          return `<button class="tt-saved-item" type="button" data-i="${i}"><span class="tt-saved-day">${prettyDay(n.day)}${g ? ` &middot; <span lang="ja">${phrases(g.label_ja)}</span>` : ''}</span><span class="tt-saved-text">${escapeHtml(n.lines.map((l) => l.text).join(' '))}</span></button>`;
        }).join('')}</div>` : `<p class="tt-empty" lang="ja">${ruby('まだありません')} <small>Nothing yet</small></p>`}
        <h4 lang="ja">${ruby('れんしゅうした日[ひ]')} <small>Practice days</small></h4>
        ${days.length ? `<div class="tt-days">${days.map((d) => `<details class="tt-day"><summary><span class="tt-day-date">${prettyDay(d.day)}</span>
            <span class="tt-day-stats"><span lang="ja">${ruby('聞[き]いた')}</span> ${d.listens}<i>&middot;</i><span lang="ja">えらんだ</span> ${d.edits}${d.saves ? `<i>&middot;</i><span lang="ja">ほぞん</span> ${d.saves}` : ''}</span></summary>
            ${d.clips.length ? `<ul>${d.clips.map((id) => `<li>${escapeHtml((index.get(id) || { text: id }).text)}</li>`).join('')}</ul>` : `<p class="tt-empty"><small>No lines heard to the end</small></p>`}</details>`).join('')}</div>`
          : `<p class="tt-empty" lang="ja">${ruby('まだありません')} <small>Nothing yet</small></p>`}
      </div>`;
    b.querySelector('.tt-back').addEventListener('click', guarded('nav', TAP.navMs, back));
    b.querySelectorAll('.tt-saved-item').forEach((el) => el.addEventListener('click', guarded('nav', TAP.navMs, () => {
      const n = rec.news[Number(el.dataset.i)];
      if (n) openSaved(n);
    })));
    scrollTop();
    scheduleFit();
  }
  function openSaved(n) {
    if (!state) return;
    sfx('paper');
    const index = lineIndex(state.data);
    state = { data: state.data, group: groupById(state.data, n.group), savedDay: n.day };
    renderNews(n.lines.map((l) => index.get(l.id) || { id: l.id, text: l.text }), 'saved');
  }

  function startBuild(group) {
    state = { data: state.data, group, steps: stepsFor(state.data, group), step: 0, picks: { main: [], detail: [], feeling: [] }, view: 'step' };
    renderStep();
  }

  function renderError() {
    const body = rootEl && rootEl.querySelector('.tt-body');
    if (!body) return;
    body.innerHTML = `<p class="tt-msg"><span lang="ja">${ruby('読[よ]み込[こ]めませんでした。もう一度[いちど]ためしてね。')}</span><br>Talk Time could not load. Please try again.</p>`;
  }

  // A tile opens its building steps; the quiet week opens on its example.
  function pick(groupId) {
    if (!rootEl || !state) return;
    const group = groupById(state.data, groupId);
    if (!group) return;
    sfx('paper');
    if (groupId === 'nothing' && exampleLines(group).length) {
      state = { data: state.data, group, steps: stepsFor(state.data, group), step: 0, picks: { main: [], detail: [], feeling: [] } };
      renderNews(exampleLines(group), 'example');
    } else {
      startBuild(group);
    }
  }

  let pageOpener = null;
  let pageInert = [];
  // e: the click on the Talk Time button (its currentTarget is the return
  // target); opened from code, the Talk Time button is.
  function open(e) {
    if (rootEl) return;
    const opener = (e && e.currentTarget) || document.getElementById('talkTimeBtn');
    injectStyles();
    sfx('drawer');
    guard = makeTapGuard(() => Date.now());
    rootEl = document.createElement('div');
    rootEl.className = 'tt-root';
    rootEl.setAttribute('role', 'dialog');
    rootEl.setAttribute('aria-modal', 'true');
    rootEl.setAttribute('aria-label', 'Talk Time');
    rootEl.setAttribute('translate', 'no');
    rootEl.innerHTML = `<button class="tt-hint-open" type="button" hidden>${LAMP_SVG}<span lang="ja">ヒント</span></button><button class="tt-close" type="button" aria-label="Close">×</button><div class="tt-body"></div>`;
    rootEl.querySelector('.tt-close').addEventListener('click', close);
    rootEl.setAttribute('tabindex', '-1');
    rootEl.querySelector('.tt-hint-open').addEventListener('click', guarded('nav', TAP.navMs, (e) => openPopup('tips', e && e.currentTarget)));
    document.body.appendChild(rootEl);
    const dialog = rootEl;
    requestAnimationFrame(() => { if (rootEl === dialog) dialog.classList.add('show'); });
    // Keyboard focus moves into Talk Time; the page behind it is inert.
    pageOpener = opener;
    pageInert = Array.prototype.slice.call(document.body.children || []).filter((el) => el !== dialog && !el.inert);
    pageInert.forEach((el) => setInert(el, true));
    focusEl(dialog);
    onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (state && state.popup) closePopup(); else close();
    };
    document.addEventListener('keydown', onKey);
    if (typeof root.addEventListener === 'function') root.addEventListener('resize', scheduleFit);
    try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleFit); } catch (e) {}
    loadContent().then(
      (data) => { if (rootEl === dialog) renderDrawer(data); },
      () => { if (rootEl === dialog) renderError(); }
    );
  }

  function close() {
    if (!rootEl) return;
    cancelPlayback();
    cancelTips();
    closePopup(true);
    state = null;
    sfx('close');
    // The page comes back, and so does focus, to the button that opened Talk Time.
    pageInert.forEach((el) => setInert(el, false));
    pageInert = [];
    const back = pageOpener || document.getElementById('talkTimeBtn');
    pageOpener = null;
    document.removeEventListener('keydown', onKey);
    if (typeof root.removeEventListener === 'function') root.removeEventListener('resize', scheduleFit);
    const el = rootEl;
    rootEl = null;
    el.classList.remove('show');
    setTimeout(() => el.remove(), 360);
    try { document.dispatchEvent(new root.CustomEvent('booha:talkTimeClosed')); } catch (err) {}
    if (isLive(back)) focusEl(back);
  }

  /* ── Entry button (any page with a #talkTimeBtn) ── */
  function wireEntry() {
    const btn = document.getElementById('talkTimeBtn');
    if (!btn || btn.dataset.ttWired) return;
    btn.dataset.ttWired = '1';
    btn.addEventListener('click', open);
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireEntry);
    else wireEntry();
  }

  root.BoohaTalkTime = Object.freeze({
    open, close, loadContent, talkTimeRoot, clipUrl, ruby, GROUP_ORDER: GROUP_ORDER.slice(),
    // Pure flow helpers and screen actions, exposed for tests.
    _flow: Object.freeze({ promptFor, stepsFor, toggleChoice, newsLines, exampleLines, availableOptions, prunePicks, followupFor, stepCoach, slipPage, SLIP_PAGE }),
    _guard: Object.freeze({ makeTapGuard, TAP: Object.freeze(Object.assign({}, TAP)) }),
    _look: Object.freeze({ sentences, FIT, GROUP_COLORS, lineRole }),
    _screen: Object.freeze({
      pick: (id) => pick(id), choose: (id) => choose(id), next: () => next(), back: () => back(),
      done: () => saveDraft(), listen: () => playNews(false, true), ledger: () => renderLedger(),
      meaning: (id) => toggleMeaning(id), more: () => morePage(),
      tips: () => tipsFor(), popup: (kind, opener) => openPopup(kind, opener), closePopup: () => closePopup(),
      openSaved: (i) => { const st = store(); const n = st && st.ledger().news[i]; if (n) openSaved(n); },
      state: () => state,
    }),
  });
})(typeof window !== 'undefined' ? window : globalThis);
