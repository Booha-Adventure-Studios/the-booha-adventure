
// js/juku-phases.js  (Stage 2.1)
// English Juku — phase renderers. Load AFTER juku-engine.js.
//
// Text register: grade-2 kana-friendly (pre-boo students read everything).
// Survey: taps auto-save (device-death insurance); submit is a state on
// top — a できた！ button, a ✓ done card, and えらびなおす to reopen.
// X / navigation exist ONLY outside the lesson: once the clock crosses
// start, it's an exam room. No exit invitation until けっか ends.

(function () {
  'use strict';

  const CFG = window.JUKU_CONFIG;
  const J = window.JUKU;
  const root = document.getElementById('juku-root');

  function fmt(sec) {
    if (sec === null || !Number.isFinite(sec)) return '';
    sec = Math.max(0, Math.floor(sec));
    const m = Math.floor(sec / 60), s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function atmosphere(name) {
    document.body.dataset.jukuPhase = name || 'menu';
  }

  function sfx(name, arg) {
    if (window.BoohaJukuSfx) window.BoohaJukuSfx.play(name, arg);
  }

  // One cue when a phase begins: a calm bell before dictation clips, a
  // yawn for the interval, sparkle for results, a bright bell otherwise.
  let lastCueKey = '';
  function phaseCue(res) {
    // A re-render of the same phase (check-in, retry) rings nothing new.
    const key = `${res.state}|${res.phaseIdx}|${J.slot ? J.slot.id : ''}|${
      J.practiceRun ? J.practiceRun.id : ''}`;
    if (key === lastCueKey) return;
    lastCueKey = key;
    if (res.state === 'lobby') { sfx('phase'); return; }
    if (res.state !== 'phase' || !res.phase) return;
    const kind = res.phase.kind;
    if (kind === 'broadcast') sfx('listen');
    else if (kind === 'interval') sfx('rest');
    else if (kind === 'results') sfx('results');
    else if (kind !== 'paper') sfx('phase');
  }

  // Last ten seconds of a timed section (and of the lobby): soft ticks,
  // higher for the last three. Dictation keeps its own clip timing quiet.
  let lastTickSec = null;
  function countdownCue(res) {
    let left = null;
    if (res.state === 'lobby') left = res.secToStart;
    else if (res.state === 'phase' && res.phase && res.phase.kind !== 'broadcast' &&
             res.phase.kind !== 'results' && Number.isFinite(res.phaseRemainSec)) {
      left = res.phaseRemainSec;
    }
    if (left === null) { lastTickSec = null; return; }
    const s = Math.ceil(left);
    if (s === lastTickSec || s > 10 || s < 1) { lastTickSec = s; return; }
    lastTickSec = s;
    sfx(s <= 3 ? 'tickHi' : 'tick');
  }

  // ── Survey / prediction question sets ────────────────────
  // Authored constant strings only — never user data.

  const SURVEY_QS = [
    { key: 'mood', jp: 'きょうの ちょうしは？', en: 'How are you today?',
      opts: [
        { v: 'genki',  jp: '😄 げんき' },
        { v: 'futsuu', jp: '😐 ふつう' },
        { v: 'nemui',  jp: '😴 ねむい' },
        { v: 'chotto', jp: '😟 ちょっと…' }
      ]},
    { key: 'review', jp: 'こんしゅう、れんしゅう した？', en: 'Did you review this week?',
      opts: [
        { v: 'lots', jp: 'たくさん した' },
        { v: 'some', jp: 'すこし した' },
        { v: 'none', jp: 'してない…' }
      ]},
    { key: 'hardest', jp: 'いちばん むずかしそうなのは？', en: 'Which feels hardest?',
      opts: [
        { v: 'dictation', jp: 'きいてかく' },
        { v: 'reading',   jp: 'おんどく' },
        { v: 'order',     jp: 'じゅんばん' },
        { v: 'vocab',     jp: 'たんご' },
        { v: 'mixed',     jp: 'ミックス' }
      ]},
    { key: 'expect', jp: 'きょうは なんてん とれそう？', en: 'What score do you expect?',
      opts: [
        { v: '90+',   jp: '90〜100' },
        { v: '80-89', jp: '80〜89' },
        { v: '70-79', jp: '70〜79' },
        { v: '60-69', jp: '60〜69' },
        { v: '<60',   jp: '〜59' }
      ]}
  ];

  const PREDICT_QS = [
    { key: 'expect', jp: 'きょうは なんてんだったと おもう？', en: 'How do you think you did?',
      opts: [
        { v: '90+',   jp: '90〜100' },
        { v: '80-89', jp: '80〜89' },
        { v: '70-79', jp: '70〜79' },
        { v: '60-69', jp: '60〜69' },
        { v: '<60',   jp: '〜59' }
      ]},
    { key: 'worst', jp: 'いちばん むずかしかったのは？', en: 'Which was hardest?',
      opts: [
        { v: 'dictation', jp: 'きいてかく' },
        { v: 'reading',   jp: 'おんどく' },
        { v: 'order',     jp: 'じゅんばん' },
        { v: 'vocab',     jp: 'たんご' },
        { v: 'mixed',     jp: 'ミックス' }
      ]}
  ];

  // ── Question block renderer ──────────────────────────────

  function questionsHTML(qs, saved) {
    return qs.map(q => {
      const chosen = saved && saved[q.key];
      const opts = q.opts.map(o =>
        `<button class="juku-opt ${chosen === o.v ? 'sel' : ''}"
                 data-q="${q.key}" data-v="${o.v}">${o.jp}</button>`
      ).join('');
      return `
        <div class="juku-q">
          <p class="juku-q-jp">${q.jp}</p>
          <p class="juku-q-en">${q.en}</p>
          <div class="juku-opts">${opts}</div>
        </div>`;
    }).join('');
  }

  function allAnswered(qs, saved) {
    return !!saved && qs.every(q => saved[q.key]);
  }

  function wireQuestions(container, section, qs, onChange) {
    
    container.querySelectorAll('.juku-opt').forEach(btn => {
      btn.addEventListener('click', () => {
        const q = btn.dataset.q, v = btn.dataset.v;
        
        const prev = container.querySelector(`.juku-opt[data-q="${q}"].sel`);
        container.querySelectorAll(`.juku-opt[data-q="${q}"]`)
          .forEach(b => b.classList.remove('sel'));
        btn.classList.add('sel');
        sfx('pick');
        const ok = J.patchWeek(w => {
          if (!w[section]) w[section] = {};
          w[section][q] = v;
          w[section].at = Date.now();
        });
        if (ok === null) {
          // Roll the highlight back — a selected-looking button that was
          // never written is the same lie as an accepted answer.
          btn.classList.remove('sel');
          if (prev) prev.classList.add('sel');
          return;
        }
        if (onChange) onChange();
        
      });
    });
  }

  // ── Exit controls (outside the lesson only) ──────────────

  function exitX() {
    return `<a class="juku-x" href="index.html" aria-label="とじる">✕</a>`;
  }

  function navFooter() {
    return `
      <div class="juku-nav">
        <a class="juku-nav-btn" href="index.html">スタディデッキへ<br><span class="en">Study Decks</span></a>
        <a class="juku-nav-btn" href="maze.html">めいろへ<br><span class="en">Maze</span></a>
      </div>`;
  }

// ── Attendance ───────────────────────────────────────────
  // Stamped on first lobby or live-phase entry — reaching the scheduled
  // class environment is attendance, survey finished or not. Closed-state
  // report finalization (JUKU_RESULTS.finalize) requires this evidence,
  // so a student opening the app after class never mints a zero report.

function stampAttendance(slot) {
    // finalize() gates the report on this evidence, so a silent failure here
    // means the student sits the whole lesson and gets no report at all.
    // Retried on every lobby/phase render, so a transient failure self-heals.
    const ok = J.patchWeek(w => {
      if (!w.attendance) {
        w.attendance = { firstSeenAt: Date.now(), slot: slot.id,
                         curriculum: slot.curriculum };
      }
    });
    if (ok === null) console.error('[juku] Attendance NOT stamped — report will not finalize.');
  }

  // Load and validate the week's real assessment data during the lobby.
  // The live renderers repeat the same check, so arriving late also fails
  // closed rather than receiving demo questions.
  function runPreflight(el, slot) {
    if (!el || !(window.JUKU_TESTS && JUKU_TESTS.preflight)) return;
    el.className = 'juku-preflight checking';
    el.textContent = '教材を かくにんしています… / Checking lesson content…';
    JUKU_TESTS.preflight(slot).then(result => {
      if (!el.isConnected) return;
      if (result.ok) {
        el.className = 'juku-preflight ready';
        const audio = result.audio;
        el.textContent = audio && audio.required
          ? `✓ 教材・音声 OK (${audio.ready}/${audio.required}) / Lesson and audio ready`
          : '✓ 教材 OK / Lesson content ready';
      } else {
        el.className = 'juku-preflight failed';
        el.textContent = '⚠ 教材を よみこめません。先生を よんでください。 / Content unavailable.';
      }
    }).catch(() => {
      if (!el.isConnected) return;
      el.className = 'juku-preflight failed';
      el.textContent = '⚠ 教材を よみこめません。先生を よんでください。 / Content unavailable.';
    });
  }

  // ── Teacher PIN ──────────────────────────────────────────
  // Same server check as report approval (BoohaSync.verifyTeacherPin). The
  // PIN is cleared from the input at once and never stored. Check-in and
  // the rehearsal tools each need their own PIN entry; neither unlocks
  // report approval.

  let teacherToolsOk = false;   // rehearsal tools, this page only

  function teacherPinHTML(title, en) {
    return `
      <p class="juku-teacher-final-title">${title}</p>
      <p class="en">${en}</p>
      <input class="juku-teacher-pin" data-pin type="password" inputmode="numeric"
        autocomplete="off" maxlength="12" aria-label="Teacher PIN">
      <button class="juku-teacher-entry" data-pin-go type="button">OK</button>
      <p class="juku-teacher-status" data-pin-status></p>`;
  }

  function wireTeacherPin(host, onOk) {
    const pin = host.querySelector('[data-pin]');
    const go = host.querySelector('[data-pin-go]');
    const status = host.querySelector('[data-pin-status]');
    const submit = async () => {
      if (go.disabled) return;
      const value = pin.value.trim();
      if (!value) { status.textContent = 'PINを いれてください。 / Enter the PIN.'; return; }
      go.disabled = true;
      status.textContent = 'かくにんちゅう… / Checking…';
      const verify = window.BoohaSync && BoohaSync.verifyTeacherPin;
      const result = verify
        ? await verify(value, CFG.teacherReview && CFG.teacherReview.purpose || 'juku-report-review')
        : { ok: false, reason: 'AUTH_UNAVAILABLE' };
      pin.value = '';
      if (!result || result.ok !== true) {
        go.disabled = false;
        status.textContent = result && result.reason === 'NETWORK_ERROR'
          ? 'せつぞくを かくにんしてください。 / Check the connection.'
          : 'PINが ちがいます。 / PIN was not accepted.';
        return;
      }
      onOk(status);
    };
    go.addEventListener('click', submit);
    pin.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
  }

  function onCheckedIn(status) {
    if (!J.checkIn()) {
      status.textContent = 'ほぞん できませんでした。 / Could not save the check-in.';
      return;
    }
    sfx('ok');
    // On success the engine re-renders the current screen as recorded.
  }

  // Lobby card: shown until the teacher checks this device in.
  function checkInCardHTML() {
    if (J.isCheckedIn()) {
      return `<p class="juku-checkin-ok">✓ 先生チェックイン OK<br>
        <span class="en">Checked in: this class run is recorded.</span></p>`;
    }
    return `<div class="juku-teacher-final juku-checkin" id="juku-checkin">
      ${teacherPinHTML('先生チェックイン', 'Teacher check-in: only checked-in devices are recorded.')}
    </div>`;
  }

  function wireCheckInCard() {
    const host = document.getElementById('juku-checkin');
    if (host) wireTeacherPin(host, onCheckedIn);
  }

  // Live phases on a device that was never checked in (late arrival, or
  // taking the test at home): a banner, and a PIN card for a late check-in.
  function unrecordedBannerHTML(res) {
    if (res.sandbox || J.isCheckedIn()) return '';
    return `<div class="juku-unrecorded" id="juku-unrecorded">
      <span>きろく なし · Not recorded</span>
      <button class="juku-unrecorded-btn" id="juku-unrecorded-btn" type="button">先生</button>
    </div>`;
  }

  function wireUnrecordedBanner() {
    const btn = document.getElementById('juku-unrecorded-btn');
    if (!btn) return;
    btn.addEventListener('click', () => {
      if (document.getElementById('juku-checkin-late')) return;
      const card = document.createElement('div');
      card.className = 'juku-quit-card';
      card.id = 'juku-checkin-late';
      card.innerHTML = `${teacherPinHTML('先生チェックイン',
        'Late check-in: answers so far are kept and recorded.')}
        <button class="juku-clear" id="juku-checkin-late-close" type="button">とじる</button>`;
      document.body.appendChild(card);
      card.querySelector('#juku-checkin-late-close').addEventListener('click', () => card.remove());
      wireTeacherPin(card, status => {
        if (J.checkIn()) { card.remove(); sfx('ok'); }
        else status.textContent = 'ほぞん できませんでした。 / Could not save the check-in.';
      });
    });
  }

  // ── Teacher rehearsal tools ──────────────────────────────

  const REHEARSAL_SPEEDS = [1, 5, 10, 30];

  function teacherToolsBtnHTML() {
    return `<button class="juku-teacher-tools-btn" id="juku-teacher-tools" type="button">
      先生ツール / Teacher tools</button>`;
  }

  function openTeacherTools() {
    if (teacherToolsOk) { renderRehearsalSetup(); return; }
    atmosphere('menu');
    root.innerHTML = `
      ${exitX()}
      <div class="juku-panel">
        <div class="juku-teacher-final" id="juku-tools-pin">
          ${teacherPinHTML('先生ツール', 'Teacher tools: rehearse the class on this device.')}
        </div>
        <button class="juku-back-btn" id="jt-tools-back" type="button">もどる</button>
      </div>`;
    document.getElementById('jt-tools-back').addEventListener('click', renderMenu);
    wireTeacherPin(document.getElementById('juku-tools-pin'), () => {
      teacherToolsOk = true;
      renderRehearsalSetup();
    });
  }

  function renderRehearsalSetup() {
    atmosphere('menu');
    const currs = J.practiceCurricula();
    let curr = currs[0], startAt = CFG.phases[0].id, speed = 10, pilot = 'off';
    const pilots = (window.JUKU_AUTOPILOT && JUKU_AUTOPILOT.profiles) || [{ id: 'off', jp: 'オフ' }];
    const labelOf = c => (CFG.slots.find(s => s.curriculum === c) || {}).label || c;
    const opts = (attr, list, cur, text) => list.map(v =>
      `<button class="juku-opt ${String(v) === String(cur) ? 'sel' : ''}" data-${attr}="${v}"
        type="button">${text(v)}</button>`).join('');
    root.innerHTML = `
      ${exitX()}
      <div class="juku-panel">
        <h1>リハーサル</h1>
        <p class="en">Class rehearsal · this week · nothing is saved to the class record</p>
        <div class="juku-survey">
          <div class="juku-q"><p class="juku-q-jp">クラス</p>
            <div class="juku-opts" id="jr-class">${opts('rc', currs, curr, labelOf)}</div></div>
          <div class="juku-q"><p class="juku-q-jp">ここから / Start at</p>
            <div class="juku-opts" id="jr-start">${opts('rs', CFG.phases.map(p => p.id), startAt,
              id => CFG.phases.find(p => p.id === id).jp)}</div></div>
          <div class="juku-q"><p class="juku-q-jp">スピード / Speed</p>
            <div class="juku-opts" id="jr-speed">${opts('rv', REHEARSAL_SPEEDS, speed, v => v + '×')}</div></div>
          <div class="juku-q"><p class="juku-q-jp">オートパイロット / Autopilot</p>
            <p class="juku-q-en">Plays as a kind of student. Use 1× for realistic speed results.</p>
            <div class="juku-opts" id="jr-pilot">${opts('rp', pilots.map(x => x.id), pilot,
              id => { const x = pilots.find(y => y.id === id); return x.en ? `${x.jp} / ${x.en}` : x.jp; })}</div></div>
        </div>
        <button class="juku-submit" id="jr-go" type="button">スタート</button>
        <p class="juku-sub2" id="jr-msg"></p>
        ${gamePreviewHTML()}
        ${guestPanelHTML()}
        <button class="juku-back-btn" id="jr-back" type="button">もどる</button>
      </div>`;
    wireGuestPanel();
    root.querySelectorAll('[data-game]').forEach(b =>
      b.addEventListener('click', () => renderGamePreview(b.dataset.game)));
    const pick = (id, attr, set) => {
      const box = document.getElementById(id);
      box.querySelectorAll('.juku-opt').forEach(b => b.addEventListener('click', () => {
        box.querySelectorAll('.juku-opt').forEach(x => x.classList.remove('sel'));
        b.classList.add('sel');
        set(b.dataset[attr]);
      }));
    };
    pick('jr-class', 'rc', v => { curr = v; });
    pick('jr-start', 'rs', v => { startAt = v; });
    pick('jr-speed', 'rv', v => { speed = Number(v); });
    pick('jr-pilot', 'rp', v => { pilot = v; });
    document.getElementById('jr-back').addEventListener('click', renderMenu);
    document.getElementById('jr-go').addEventListener('click', () => {
      if (!J.rehearsalStart(curr, startAt, speed, pilot)) {
        document.getElementById('jr-msg').textContent =
          'いまは はじめられないよ。 / Rehearsal can\'t start during class time.';
      }
    });
  }

  // Try any ghost game now (teacher tools). Scores are saved nowhere.
  function gamePreviewHTML() {
    const modes = (window.JUKU_GHOSTS && JUKU_GHOSTS.modes) || [];
    if (!modes.length) return '';
    return `<div class="juku-q juku-game-try"><p class="juku-q-jp">ミニゲーム / Try the mini games</p>
      <div class="juku-opts">${modes.map(m =>
        `<button class="juku-opt" data-game="${m.id}" type="button">${m.en}</button>`).join('')}</div></div>`;
  }

  function renderGamePreview(mode) {
    atmosphere('interval');
    root.innerHTML = `
      <div class="juku-panel">
        <p class="juku-practice-badge">ミニゲーム プレビュー</p>
        <div class="juku-task" id="juku-game-preview"></div>
        <button class="juku-back-btn" id="jg-preview-back" type="button">もどる</button>
      </div>`;
    if (window.JUKU_GHOSTS) {
      JUKU_GHOSTS.mount(document.getElementById('juku-game-preview'), { mode, venue: 'preview' });
    }
    document.getElementById('jg-preview-back').addEventListener('click', () => {
      if (window.JUKU_GHOSTS) JUKU_GHOSTS.unmount();
      renderRehearsalSetup();
    });
  }

  // Fresh guest reset: trial accounts only (first name starts with a
  // configured prefix). Two taps, with the account name shown.
  function guestPanelHTML() {
    const g = J.guestSummary();
    const who = g.name ? escapeText(g.name) : '—';
    if (!g.allowed) {
      return `<div class="juku-guest">
        <p class="juku-teacher-final-title">ゲスト リセット / Fresh guest</p>
        <p class="en">Only trial accounts can be reset. This account (${who}) is not one.</p>
      </div>`;
    }
    return `<div class="juku-guest" id="juku-guest">
      <p class="juku-teacher-final-title">ゲスト リセット / Fresh guest</p>
      <p class="juku-guest-who">${who}</p>
      <p class="en">Juku records: ${g.records} (reports ${g.reports}) · practice: ${g.practiceFinished} finished,
        ${g.practiceBailed} bailed. Records are archived, not deleted. Adventure progress is not touched.</p>
      <button class="juku-teacher-deny" id="juku-guest-reset" type="button">つぎの ゲストへ / Reset for next guest</button>
      <p class="juku-teacher-status" id="juku-guest-status"></p>
    </div>`;
  }

  function escapeText(t) {
    const d = document.createElement('div');
    d.textContent = t;
    return d.innerHTML;
  }

  function wireGuestPanel() {
    const btn = document.getElementById('juku-guest-reset');
    if (!btn) return;
    const status = document.getElementById('juku-guest-status');
    let armed = false;
    btn.addEventListener('click', () => {
      if (!armed) {
        armed = true;
        btn.textContent = 'ほんとうに？ / Are you sure?';
        status.textContent = 'もう いちど おしてください。 / Tap again to reset.';
        return;
      }
      btn.disabled = true;
      const result = J.guestReset();
      if (!result) {
        btn.disabled = false; armed = false;
        btn.textContent = 'つぎの ゲストへ / Reset for next guest';
        status.textContent = 'リセット できませんでした。 / Reset failed.';
        return;
      }
      if (window.BoohaSync) BoohaSync.checkpoint('juku');
      renderRehearsalSetup();
      const s2 = document.getElementById('juku-guest-status');
      if (s2) s2.textContent = `✓ リセット OK (${result.archived} archived)`;
    });
  }

  function pilotLabel(id) {
    const x = ((window.JUKU_AUTOPILOT && JUKU_AUTOPILOT.profiles) || []).find(y => y.id === id);
    return x ? (x.en || x.jp) : 'Off';
  }

  function rehearsalBarHTML() {
    const run = J.practiceRun;
    if (!run || !run.rehearsal) return '';
    const speeds = REHEARSAL_SPEEDS.map(v => `<button class="juku-rbar-btn ${run.speed === v ? 'sel' : ''}"
      data-speed="${v}" type="button">${v}×</button>`).join('');
    return `<div class="juku-rbar" id="juku-rbar">
      <span class="juku-rbar-label">リハーサル</span>
      ${speeds}
      <button class="juku-rbar-btn ${run.autopilot && run.autopilot !== 'off' ? 'sel' : ''}"
        id="juku-rbar-pilot" type="button">AUTO: ${pilotLabel(run.autopilot)}</button>
      <button class="juku-rbar-btn" id="juku-rbar-next" type="button">▶▶</button>
      <button class="juku-rbar-btn end" id="juku-rbar-end" type="button">おわり</button>
    </div>`;
  }

  function wireRehearsalBar() {
    const bar = document.getElementById('juku-rbar');
    if (!bar) return;
    bar.querySelectorAll('[data-speed]').forEach(b => b.addEventListener('click', () => {
      J.rehearsalSpeed(Number(b.dataset.speed));
      bar.querySelectorAll('[data-speed]').forEach(x => x.classList.toggle('sel', x === b));
    }));
    bar.querySelector('#juku-rbar-next').addEventListener('click', () => J.practiceNext());
    // Cycle the autopilot profile: off → fast & right → … → off.
    bar.querySelector('#juku-rbar-pilot').addEventListener('click', e => {
      const ids = ((window.JUKU_AUTOPILOT && JUKU_AUTOPILOT.profiles) || []).map(x => x.id);
      if (!ids.length) return;
      const cur = (J.practiceRun && J.practiceRun.autopilot) || 'off';
      const next = ids[(ids.indexOf(cur) + 1) % ids.length];
      J.rehearsalAutopilot(next);
      e.currentTarget.textContent = `AUTO: ${pilotLabel(next)}`;
      e.currentTarget.classList.toggle('sel', next !== 'off');
    });
    bar.querySelector('#juku-rbar-end').addEventListener('click', () => {
      J.practiceQuit();
      if (teacherToolsOk) renderRehearsalSetup();
    });
  }

  // ── Screens ──────────────────────────────────────────────

  function renderMenu() {
    atmosphere('menu');
    const tk = J.tokyoNow();
    const buttons = CFG.slots.map(s => {
      const r = J.resolve(s, tk);
      const live = r.state === 'phase' || r.state === 'lobby';
      return `<button class="juku-slot-btn ${live ? 'live' : ''}" data-slot="${s.id}">
        ${s.label}${live ? '<span class="live-dot"></span>' : ''}
      </button>`;
    }).join('');
    root.innerHTML = `
      ${exitX()}
      <div class="juku-panel">
        <div class="juku-crest-wrap" aria-hidden="true">
          <span class="juku-crest-rune"></span>
          <img class="juku-crest" src="assets/img/juku-logo.png" alt="">
        </div>
        <h1>英語塾</h1>
        <p class="en">English Juku</p>
        <p class="juku-sub">クラスを えらんでね<br><span class="en">Choose your class</span></p>
        <div class="juku-slot-list">${buttons}</div>
        ${J.classLive(tk) ? '' : practiceCardHTML()}
        ${navFooter()}
        ${J.classLive(tk) ? '' : teacherToolsBtnHTML()}
      </div>`;
    root.querySelectorAll('.juku-slot-btn').forEach(b => {
      b.addEventListener('click', () => {
        J.selectSlot(b.dataset.slot);
        window.dispatchEvent(new Event('juku:slotChosen'));
      });
    });
    const pr = document.getElementById('juku-practice-open');
    if (pr) pr.addEventListener('click', renderPracticeSetup);
    const tt = document.getElementById('juku-teacher-tools');
    if (tt) tt.addEventListener('click', openTeacherTools);
  }

  // ── Practice runs (outside class time) ───────────────────
  // Board lives in the juku area only: the latest run (overwritten each
  // time) and two counters. Nothing here is synced or reported.

  const PRACTICE_SECTION_JP = {
    dictation: 'きいて かく', order: 'じゅんばん', vocab: 'たんご', mixed: 'ミックス'
  };

  function practiceCardHTML() {
    return `
      <button class="juku-practice-card" id="juku-practice-open" type="button">
        <span class="juku-practice-card-jp">れんしゅう テスト</span>
        <span class="en">Practice run — any time</span>
      </button>`;
  }

  function practiceBoardHTML(board) {
    const b = board || {};
    const last = b.last;
    const lastHTML = last ? `
      <div class="juku-pboard-last">
        <p class="juku-pboard-week">${last.weekLabel} · ${last.length}ふん</p>
        <p class="juku-pboard-total">${last.total === null ? '—' : last.total + '%'}</p>
        ${last.best ? `<p class="juku-pboard-line">つよい: ${PRACTICE_SECTION_JP[last.best] || last.best}</p>` : ''}
        ${last.focus ? `<p class="juku-pboard-line">もうすこし: ${PRACTICE_SECTION_JP[last.focus] || last.focus}</p>` : ''}
      </div>` : `<p class="juku-pboard-empty">まだ ないよ。やってみよう！<br>
        <span class="en">No practice runs yet.</span></p>`;
    return `
      <div class="juku-pboard">
        ${lastHTML}
        <div class="juku-pboard-counts">
          <span><b>${b.finished || 0}</b> さいごまで<br><span class="en">finished</span></span>
          <span><b>${b.bailed || 0}</b> にげた<br><span class="en">bailed</span></span>
        </div>
      </div>`;
  }

  function renderPracticeSetup() {
    atmosphere('menu');
    const board = J.practiceBoard() || {};
    const CFGP = CFG.practice || {};
    const currs = J.practiceCurricula();
    let curr = currs.includes(board.curriculum) ? board.curriculum : currs[0];
    let length = String(board.length || '30');
    const classBtns = currs.map(c => `<button class="juku-opt ${c === curr ? 'sel' : ''}"
      data-pc="${c}" type="button">${(CFGP.labels || {})[c] || c}</button>`).join('');
    const lenBtns = Object.keys(CFGP.lengths || {}).map(l =>
      `<button class="juku-opt ${l === length ? 'sel' : ''}" data-pl="${l}" type="button">${l}ふん</button>`).join('');
    root.innerHTML = `
      ${exitX()}
      <div class="juku-panel">
        <h1>れんしゅう テスト</h1>
        <p class="en">Practice run · a random past week</p>
        ${practiceBoardHTML(board)}
        <div class="juku-survey">
          <div class="juku-q"><p class="juku-q-jp">クラス</p>
            <div class="juku-opts" id="jp-class">${classBtns}</div></div>
          <div class="juku-q"><p class="juku-q-jp">じかん</p>
            <div class="juku-opts" id="jp-len">${lenBtns}</div></div>
        </div>
        <button class="juku-submit" id="jp-start" type="button">スタート！</button>
        <p class="juku-sub2" id="jp-msg"></p>
        <button class="juku-back-btn" id="jp-back" type="button">もどる</button>
      </div>`;
    const pick = (box, attr, set) => box.querySelectorAll('.juku-opt').forEach(b =>
      b.addEventListener('click', () => {
        sfx('pick');
        box.querySelectorAll('.juku-opt').forEach(x => x.classList.remove('sel'));
        b.classList.add('sel');
        set(b.dataset[attr]);
      }));
    pick(document.getElementById('jp-class'), 'pc', v => { curr = v; });
    pick(document.getElementById('jp-len'), 'pl', v => { length = v; });
    document.getElementById('jp-back').addEventListener('click', renderMenu);
    document.getElementById('jp-start').addEventListener('click', () => {
      if (!J.practiceStart(curr, Number(length))) {
        document.getElementById('jp-msg').textContent =
          'いまは はじめられないよ。 / Practice can\'t start right now.';
      }
    });
  }

  // Practice exit: an in-page "quit?" card, never a browser dialog.
  function practiceQuitHTML() {
    return `<button class="juku-x" id="juku-practice-x" type="button" aria-label="やめる">✕</button>`;
  }

  function wirePracticeQuit() {
    const x = document.getElementById('juku-practice-x');
    if (!x) return;
    x.addEventListener('click', () => {
      if (document.getElementById('juku-quit-card')) return;
      const answered = document.body.dataset.jukuPhase !== 'results';
      const card = document.createElement('div');
      card.className = 'juku-quit-card';
      card.id = 'juku-quit-card';
      card.innerHTML = `
        <p class="juku-done-jp">${answered ? 'やめる？' : 'もどる？'}</p>
        <p class="en">${answered ? 'Quitting now counts as a bail if you answered anything.' : 'Back to the menu.'}</p>
        <div class="juku-test-actions">
          <button class="juku-clear" id="jq-no" type="button">つづける</button>
          <button class="juku-lock" id="jq-yes" type="button">${answered ? 'やめる' : 'もどる'}</button>
        </div>`;
      document.body.appendChild(card);
      card.querySelector('#jq-no').addEventListener('click', () => card.remove());
      card.querySelector('#jq-yes').addEventListener('click', () => {
        card.remove();
        J.practiceQuit();
      });
    });
  }

  function renderBefore(res, slot) {
    atmosphere('before');
    root.innerHTML = `
      ${exitX()}
      <div class="juku-panel">
        <img class="juku-crest" src="assets/img/juku-logo.png" alt="">
        <h1>英語塾</h1>
        <p class="juku-sub">${slot.label}</p>
        <div class="juku-count" id="juku-count">${fmt(res.secToStart)}</div>
        <p class="juku-sub2">まだ あいてないよ。じゅんびして まっててね。<br>
        <span class="en">Not open yet — get ready.</span></p>
        <button class="juku-back-btn" id="juku-slot-back">クラスを えらびなおす</button>
      </div>`;
    wireBack();
  }

  function renderUnavailable(slot) {
    atmosphere('before');
    root.innerHTML = `
      ${exitX()}
      <div class="juku-panel">
        <img class="juku-crest" src="assets/img/juku-logo.png" alt="">
        <h1>土よう日の クラスです</h1>
        <p class="en">English Juku opens on Saturday only.</p>
        <p class="juku-sub">${slot.label}</p>
        <button class="juku-back-btn" id="juku-slot-back">クラスを えらびなおす</button>
      </div>`;
    wireBack();
  }

function renderLobby(res, slot) {
    atmosphere('lobby');
    stampAttendance(slot);
    const { week } = J.weekRecord();
    if (week.survey && week.survey.submitted) { renderLobbyReady(res, slot); return; }

    root.innerHTML = `
      <div class="juku-panel">
        <h1>まもなく はじまるよ</h1>
        <p class="en">Starting soon</p>
        <p class="juku-sub">${slot.label}</p>
        <div class="juku-count big" id="juku-count">${fmt(res.secToStart)}</div>
        <p class="juku-sub2">ノート・えんぴつ・きもちの じゅんび。<br>
        <span class="en">Notebook, pencil, mind — ready.</span></p>
        ${checkInCardHTML()}
        <div id="juku-preflight"></div>
        <div class="juku-survey" id="juku-survey"></div>
      </div>`;

    wireCheckInCard();
    runPreflight(document.getElementById('juku-preflight'), slot);
    renderSurveyOpen(document.getElementById('juku-survey'), week);
  }

  // Ghost waiting room: check-in done, the big confirmation box has said
  // its piece. Timer stays (the class is clock-governed) but demoted —
  // it now answers "when do we begin?", not "how long do I have?".
  function renderLobbyReady(res, slot) {
    atmosphere('lobby');
    root.innerHTML = `
      <div class="juku-panel">
        <p class="juku-sub">${slot.label}</p>
        <div class="juku-count" id="juku-count">${fmt(res.secToStart)}</div>
        ${checkInCardHTML()}
        <div id="juku-preflight"></div>
        <div class="juku-ghost-room" id="juku-ghost-room"></div>
        <button class="juku-edit" id="juku-survey-edit">えらびなおす</button>
      </div>`;
    wireCheckInCard();
    runPreflight(document.getElementById('juku-preflight'), slot);
    if (window.JUKU_GHOSTS) {
      window.JUKU_GHOSTS.mount(document.getElementById('juku-ghost-room'),
                               { name: true, venue: 'lobby' });
    }
    document.getElementById('juku-survey-edit').addEventListener('click', () => {
      if (window.JUKU_GHOSTS) window.JUKU_GHOSTS.unmount();
      J.patchWeek(w => { if (w.survey) w.survey.submitted = false; });
      renderLobby(J.resolve(J.slot, J.tokyoNow()), slot);
    });
  }


  
  function renderSurveyOpen(box, week) {
    box.innerHTML = `
      ${questionsHTML(SURVEY_QS, week.survey)}
      <button class="juku-submit ${allAnswered(SURVEY_QS, week.survey) ? '' : 'off'}"
              id="juku-survey-submit">できた！</button>`;
    const submitBtn = document.getElementById('juku-survey-submit');
    wireQuestions(box, 'survey', SURVEY_QS, () => {
      const { week: w2 } = J.weekRecord();
      submitBtn.classList.toggle('off', !allAnswered(SURVEY_QS, w2.survey));
    });
    
   submitBtn.addEventListener('click', () => {
      const rec = J.tryWeekRecord('Cannot read survey before submission');
      if (!rec) {
        submitBtn.textContent = '⚠ ほぞん できなかった — せんせいを よんでね';
        return;
      }
      const w2 = rec.week;
      if (!allAnswered(SURVEY_QS, w2.survey)) return;
      if (J.patchWeek(w => { w.survey.submitted = true; }) === null) {
        submitBtn.textContent = '⚠ ほぞん できなかった — もう いちど';
        return;
      }
      if (window.BoohaSync) BoohaSync.checkpoint('juku');
      sfx('ok');
      renderLobbyReady(J.resolve(J.slot, J.tokyoNow()), J.slot);
    });
    
  }

  function renderPredict(res, slot) {
    atmosphere('predict');
    const { week } = J.weekRecord();
    root.innerHTML = `
      ${spineHTML(res.phaseIdx)}
      ${res.practice ? practiceQuitHTML() : ''}
      ${rehearsalBarHTML()}
      ${unrecordedBannerHTML(res)}
      <div class="juku-panel">
        ${phaseHeadHTML(res)}
        ${res.practice ? practiceBadgeHTML() : ''}
        <div class="juku-count" id="juku-count">${fmt(res.phaseRemainSec)}</div>
        <div class="juku-survey" id="juku-predict">
          ${questionsHTML(PREDICT_QS, week.prediction)}
        </div>
      </div>`;
    const predictEl = document.getElementById('juku-predict');
    if (res.practice) {
      predictEl.insertAdjacentHTML('beforeend',
        `<button class="juku-submit ${allAnswered(PREDICT_QS, week.prediction) ? '' : 'off'}"
          id="juku-predict-done" type="button">けっかを みる！</button>`);
      const doneBtn = document.getElementById('juku-predict-done');
      doneBtn.addEventListener('click', () => { sfx('skip'); J.practiceNext(); });
      wireQuestions(predictEl, 'prediction', PREDICT_QS, () => {
        const rec = J.tryWeekRecord('Cannot read prediction');
        doneBtn.classList.toggle('off', !(rec && allAnswered(PREDICT_QS, rec.week.prediction)));
      });
      return;
    }
    wireQuestions(predictEl, 'prediction', PREDICT_QS);
  }

  // ── Look: a ghost host and a number for every phase ──────
  const PHASE_HOSTS = {
    dictation: 'blue-boo.webp', reading: 'green-boo.webp', order: 'purple-boo.webp',
    interval: 'extra-boo-sky.webp', vocab: 'extra-boo-lime.webp', mixed: 'pink-boo.webp',
    predict: 'extra-boo-gold.webp', results: 'extra-boo-candy.webp'
  };

  function phaseHeadHTML(res) {
    const list = J.phases();
    const host = PHASE_HOSTS[res.phase.id] || 'blue-boo.webp';
    const timed = list.filter(p => p.kind !== 'results');
    const n = timed.indexOf(res.phase) + 1;
    return `<div class="juku-phase-head">
      <img class="juku-phase-host" src="assets/img/${host}" alt="" aria-hidden="true">
      ${n > 0 ? `<p class="juku-phase-kicker">${n} / ${timed.length}</p>` : ''}
      <h1 class="juku-phase-title">${res.phase.jp}</h1>
      <p class="en">${res.phase.en}</p>
    </div>`;
  }

  function practiceBadgeHTML() {
    const run = J.practiceRun;
    if (!run) return '';
    return `<p class="juku-practice-badge">れんしゅう · ${run.cw.monthLabel} week ${run.cw.weekNumber}</p>`;
  }

  function renderPhase(res, slot) {
    if (!res.sandbox) stampAttendance(slot);
    if (res.phase.kind === 'predict') {
      renderPredict(res, slot);
      wirePracticeQuit(); wireRehearsalBar(); wireUnrecordedBanner();
      return;
    }
    atmosphere(res.phase.id || res.phase.kind);
    root.innerHTML = `
      ${spineHTML(res.phaseIdx)}
      ${res.practice ? practiceQuitHTML() : ''}
      ${rehearsalBarHTML()}
      ${unrecordedBannerHTML(res)}
      <div class="juku-panel">
        ${phaseHeadHTML(res)}
        ${res.practice ? practiceBadgeHTML() : ''}
        <div class="juku-count" id="juku-count">${fmt(res.phaseRemainSec)}</div>
        
   <div class="juku-task" id="juku-task">
        </div>
      </div>`;
    
    const taskEl = document.getElementById('juku-task');
    wirePracticeQuit(); wireRehearsalBar(); wireUnrecordedBanner();
    // Results is a phase renderer, not a test task — routed here, never
    // through JUKU_TESTS. Dependency direction: engine → phases → tests
    //                                                          → results.
    if (res.phase.kind === 'results' && window.JUKU_RESULTS) {
      window.JUKU_RESULTS.render(taskEl, res, slot);
      return;
    }
    
    if (!(window.JUKU_TESTS && window.JUKU_TESTS.render(taskEl, res, slot))) {
      taskEl.innerHTML = placeholderFor(res.phase);
      // Interval is a sanctioned waiting state — ghosts allowed.
      if (res.phase.kind === 'interval' && window.JUKU_GHOSTS) {
        window.JUKU_GHOSTS.mount(taskEl, { name: false, venue: 'interval' });
      }
    }
  }

  
  function placeholderFor(p) {
    switch (p.kind) {
      case 'paper':
        return `<div class="juku-book-rune" aria-hidden="true"><span></span><span></span></div>
          <p class="juku-paper">15ふん、こえに だして よみます。<br>
          先生が じゅんばんに ききます。<br>
          <span class="en">Fifteen minutes of reading only. Read aloud while the teacher listens in turn.</span></p>`;
      case 'interval':
        return `<div class="juku-rest-rune" aria-hidden="true"></div>
          <p class="juku-paper">きゅうけい。せのび、みず、えんぴつ。<br><span class="en">Break time.</span></p>`;
        
    default: // window
        
        return `<p class="juku-paper">よみこみちゅう…</p>`;
    }
  }

  function renderClosed(slot) {
    atmosphere('closed');
    // Report compute-if-null, gated on attendance evidence inside
    // finalize() — the closed screen itself creates a week record just
    // by existing, so the gate lives in the results file, not here.
    if (window.JUKU_RESULTS) window.JUKU_RESULTS.finalize();
    root.innerHTML = `
    
      ${exitX()}
      <div class="juku-panel">
        <img class="juku-crest" src="assets/img/juku-logo.png" alt="">
        <h1>きょうは おしまい</h1>
        <p class="en">Finished for today</p>
        <p class="juku-sub">おつかれさま。また らいしゅう！</p>
        <div class="juku-task" id="juku-closed-review"></div>
        <button class="juku-back-btn" id="juku-slot-back">もどる</button>
        ${navFooter()}
      </div>`;
    if (window.JUKU_RESULTS && window.JUKU_RESULTS.renderClosedReview) {
      window.JUKU_RESULTS.renderClosedReview(
        document.getElementById('juku-closed-review'), slot);
    }
    wireBack();
  }

  function wireBack() {
    const b = document.getElementById('juku-slot-back');
    if (b) b.addEventListener('click', () => { J.clearSlot(); });
  }

  // ── Progress spine ───────────────────────────────────────

  function spineHTML(activeIdx) {
    const cells = J.phases().map((p, i) => {
      const cls = i < activeIdx ? 'done' : i === activeIdx ? 'now' : '';
      const flex = p.sec === null ? 1 : (p.sec ? p.sec / 60 : p.min);
      return `<div class="jsp-cell ${cls}" style="flex:${flex}" title="${p.jp}">
        <span class="jsp-node"></span>
      </div>`;
    }).join('');
    return `<div class="juku-spine">${cells}</div>`;
  }

  // ── Engine hookup ────────────────────────────────────────

  function onPhaseChange(res, slot) {
    // A clock-driven section transition is a durable checkpoint for every
    // answer committed during the section that just ended.
    if (window.BoohaSync && !res.sandbox) BoohaSync.checkpoint('juku');
    if (window.JUKU_GHOSTS) window.JUKU_GHOSTS.unmount();
    ['juku-quit-card', 'juku-checkin-late'].forEach(id => {
      const el = document.getElementById(id); if (el) el.remove();
    });
    if (!slot)                    { renderMenu(); return; }
    
    if (res.state === 'before-day') { renderUnavailable(slot); return; }
    if (res.state === 'before')   { renderBefore(res, slot); return; }
    if (res.state === 'lobby')    { renderLobby(res, slot); phaseCue(res); return; }
    if (res.state === 'closed')   { renderClosed(slot); return; }
    renderPhase(res, slot);
    phaseCue(res);
  }

  function onTick(res, slot) {
    // Broadcast phases are clock-driven: the tests file derives the
    // current item from this forward. Fires regardless of #juku-count.
    if (window.JUKU_TESTS && window.JUKU_TESTS.tick) window.JUKU_TESTS.tick(res, slot);
    countdownCue(res);
    const c = document.getElementById('juku-count');
    if (!c) return;
    if (res.state === 'before' || res.state === 'lobby') c.textContent = fmt(res.secToStart);
    else if (res.state === 'phase') c.textContent = fmt(res.phaseRemainSec);
    const left = res.state === 'phase' ? res.phaseRemainSec
      : (res.state === 'before' || res.state === 'lobby') ? res.secToStart : null;
    const timed = Number.isFinite(left);
    c.classList.toggle('soon', timed && left <= 60 && left > 10);
    c.classList.toggle('last', timed && left <= 10);
  }

  
  window.addEventListener('juku:practiceAgain', () => {
    if (!J.isPractice()) renderPracticeSetup();
  });

  window.addEventListener('juku:slotChosen', () => {
    onPhaseChange(J.slot ? J.resolve(J.slot, J.tokyoNow()) : { state: 'menu' }, J.slot);
  });

  function startJuku() {
    J.start(onPhaseChange, onTick);
  }

  // A borrowed device must restore the remote Juku blob before the engine can
  // create or commit a week record. sync-client.js is loaded after juku-engine.
  if (window.BOOHA_SYNC_READY) startJuku();
  else document.addEventListener('booha:syncReady', startJuku, { once: true });

})();
