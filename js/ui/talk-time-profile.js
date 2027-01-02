/**
 * talk-time-profile.js
 * The Booha Adventure: Talk Time's line on the profile (Dec 2026).
 *
 * Positive only. Shows 「今週のニュースを準備しました」 once the student has
 * saved their news this week, and 「今週の練習：N日」 when they practiced on
 * N different days this week. With neither, the whole section stays hidden,
 * so a student who comes to class ready to talk and skips Talk Time sends
 * no signal home. Reads js/core/talk-time-store.js (this device's record).
 */
(function () {
  'use strict';

  function line(jp, en) {
    const row = document.createElement('div');
    row.className = 'tt-prof-line';
    const j = document.createElement('span');
    j.className = 'tt-prof-jp';
    j.lang = 'ja';
    j.textContent = jp;
    const e = document.createElement('span');
    e.className = 'tt-prof-en';
    e.textContent = en;
    row.appendChild(j);
    row.appendChild(e);
    return row;
  }

  function linesFor(summary) {
    const out = [];
    if (!summary) return out;
    if (summary.prepared) out.push(['今週のニュースを準備しました', 'News prepared this week']);
    const n = summary.practiceDays || 0;
    if (n > 0) out.push([`今週の練習：${n}日`, `Practice this week: ${n} ${n === 1 ? 'day' : 'days'}`]);
    return out;
  }

  function render() {
    const section = document.getElementById('talk-time-section');
    const mount = document.getElementById('talk-time-summary');
    if (!section || !mount) return;
    let summary = null;
    try { summary = window.BoohaTalkTimeStore ? window.BoohaTalkTimeStore.weekSummary() : null; } catch (e) { summary = null; }
    const lines = linesFor(summary);
    mount.textContent = '';
    lines.forEach(([jp, en]) => mount.appendChild(line(jp, en)));
    section.hidden = lines.length === 0;
  }

  window.TALK_TIME_PROFILE = { render, linesFor };

  if (window.BOOHA_READY) render();
  else document.addEventListener('booha:ready', render, { once: true });
  document.addEventListener('booha:talkTimeSaved', render);
})();
