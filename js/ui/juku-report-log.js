/**
 * juku-report-log.js
 * Student-owned Juku weekly report for profile.html (Pass 7).
 *
 * Only PIN-finalized records are shown, and never archived guest records.
 * The teacher receives no duplicate record: approval/denial and reading
 * evidence live inside the student's existing cloud-synced Juku blob.
 *
 * Parent-facing, Japanese first. The newest approved week is the big card:
 * score ring + Booha + tier, score trend across approved weeks, section
 * bars, strengths and next step, the reading rubric, how they answered
 * (speed and answer changes outside dictation), their guess vs the real
 * score, their own English, and the approval date. Earlier weeks are
 * compact cards that open to the same detail. Everything is built with
 * textContent: student answers are never parsed as markup.
 */
(function () {
  'use strict';

  const CURRICULUM = {
    pb: 'Pre-Boo', br: 'Boo-riculum', bc: 'Boo-continuum'
  };
  const CURRICULUM_JP = {
    pb: 'プレブー', br: 'ブーカリキュラム', bc: 'ブーコンティニュアム'
  };
  const SECTIONS = {
    dictation: ['きいて かく', 'Listening'],
    order: ['ならべる', 'Sentence order'],
    vocab: ['たんご', 'Vocabulary'],
    mixed: ['ミックス', 'Mixed check']
  };
  const SKILLS = {
    listeningWords: ['きいて たんご', 'Listening: words'],
    listeningSentences: ['きいて ぶん', 'Listening: sentences'],
    sentenceOrder: ['ぶんの じゅんばん', 'Sentence order'],
    vocabMeaning: ['たんごの いみ', 'Vocabulary meaning'],
    vocabDefinition: ['せつめい → たんご', 'Definition → word'],
    readingComprehension: ['よんで わかる', 'Reading comprehension'],
    translationBuild: ['やく', 'Translation'],
    spellingBuild: ['つづり', 'Spelling'],
    openWriting: ['じぶんの ぶん', 'Original writing'],
    oralReading: ['おんどく', 'Oral reading']
  };
  const READING = {
    accuracy: ['ことばの せいかくさ', 'Word accuracy'],
    selfCorrection: ['じぶんで なおす', 'Self-correction'],
    phrasing: ['いみの まとまり', 'Phrasing'],
    pace: ['ききやすい はやさ', 'Pace']
  };
  const BAND_JP = {
    '90+': '90〜100', '80-89': '80〜89', '70-79': '70〜79', '60-69': '60〜69', '<60': '〜59'
  };
  const BAND_ORDER = ['<60', '60-69', '70-79', '80-89', '90+'];
  // Same tiers as the results reveal (js/juku-reveal.js); kept here so the
  // profile does not need the reveal script.
  const TIERS = [
    { min: 0,   jp: 'ナイス トライ', en: 'Nice try',   pose: 'booha_ghost.webp',               c: '#ff9a8a' },
    { min: 50,  jp: 'その ちょうし', en: 'Keep going', pose: 'booha_ghost_dance_sway.webp',    c: '#ffb35c' },
    { min: 70,  jp: 'すごい',       en: 'Great',      pose: 'booha_ghost_dance_wave.webp',    c: '#ffd166' },
    { min: 90,  jp: 'すばらしい',    en: 'Amazing',    pose: 'booha_ghost_dance_arms_up.webp', c: '#fff1a8' },
    { min: 100, jp: 'パーフェクト',  en: 'Perfect',    pose: 'booha_ghost_dance_arms_up.webp', c: '#ffffff' }
  ];
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function svgEl(tag, attrs) {
    const n = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs || {}).forEach(([k, v]) => n.setAttribute(k, String(v)));
    return n;
  }

  function tierFor(total) {
    let t = TIERS[0];
    TIERS.forEach(x => { if (total >= x.min) t = x; });
    return t;
  }

  function curriculumOf(week) {
    return week.curriculum ||
      (week.finalReport && week.finalReport.curriculum) ||
      (week.contentStatus && week.contentStatus.curriculum) ||
      (week.slot === 'slot-a' ? 'pb' : week.slot === 'slot-b' ? 'br' : null);
  }

  function displayDate(week) {
    const key = week.weekStart || week.occurrenceKey || week.weekId || '';
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(key);
    return m ? `${Number(m[1])}年${Number(m[2])}月${Number(m[3])}日` : key;
  }

  function shortDate(ms) {
    if (!ms) return '';
    const d = new Date(ms);
    return `${d.getMonth() + 1}/${d.getDate()}`;
  }

  function weekLabel(week) {
    const m = week.monthSlug ? week.monthSlug.charAt(0).toUpperCase() + week.monthSlug.slice(1) : '';
    return m && week.weekNumber ? `${m} week ${week.weekNumber}` : '';
  }

  function totalOf(week) {
    const t = week.report && week.report.total;
    return typeof t === 'number' ? t : null;
  }

  function sortKey(week) {
    return String(week.weekStart || week.occurrenceKey || '') + '|' +
      String((week.finalReport && (week.finalReport.approvedAt || week.finalReport.deniedAt)) || 0).padStart(15, '0');
  }

  // ── evidence ─────────────────────────────────────────────────────────

  function readingEvidence(week) {
    const reading = week.teacherReview && week.teacherReview.reading;
    if (!(reading && reading.complete && reading.scores)) return null;
    const values = Object.keys(READING)
      .map(id => ({ id, label: READING[id], score: reading.scores[id] }))
      .filter(item => typeof item.score === 'number');
    const average = values.length
      ? Math.round(values.reduce((sum, item) => sum + item.score, 0) / values.length * 10) / 10
      : null;
    return { values, average };
  }

  function rankedSkills(week) {
    const report = week.report || {};
    const out = Object.entries(report.skills || {})
      .filter(([, s]) => s && !s.missing && !s.reviewOnly && typeof s.percent === 'number' && s.total > 0)
      .map(([id, s]) => ({ id, label: SKILLS[id] || [id, id], percent: s.percent }));
    const reading = readingEvidence(week);
    if (reading && reading.average !== null) {
      out.push({ id: 'oralReading', label: SKILLS.oralReading, percent: Math.round(reading.average / 3 * 100) });
    }
    return out.sort((a, b) => b.percent - a.percent);
  }

  // How they answered, from the timing the test already records. Dictation
  // is left out: there the clip, not the student, sets the pace.
  function answerStyle(report) {
    let msSum = 0, msN = 0, changes = 0, items = 0;
    ['order', 'vocab', 'mixed'].forEach(id => {
      const s = report.sections && report.sections[id];
      if (!s || s.missing || !s.signals) return;
      if (s.signals.meanFirstMs !== null && s.signals.firstMsCount) {
        msSum += s.signals.meanFirstMs * s.signals.firstMsCount;
        msN += s.signals.firstMsCount;
      }
      changes += s.signals.changes || 0;
      items += s.total || 0;
    });
    if (!items) return null;
    const mean = msN ? msSum / msN : null;
    const perItem = changes / items;
    let style;
    if (perItem > 0.5) style = { jp: 'よく かんがえなおした', en: 'Rethought many answers', tip: 'Changing answers is fine; it shows thinking. Steady review builds sure answers.' };
    else if (mean !== null && mean < 4000 && perItem <= 0.25) style = { jp: 'はやくて まよいなし', en: 'Quick and sure', tip: 'Answers came quickly with few changes.' };
    else style = { jp: 'じっくり ていねい', en: 'Careful and steady', tip: 'Took time to think before answering.' };
    return Object.assign(style, {
      seconds: mean === null ? null : Math.round(mean / 100) / 10,
      changes
    });
  }

  // ── pieces ───────────────────────────────────────────────────────────

  function ring(total, color) {
    const R = 46, C = 2 * Math.PI * R;
    const wrap = el('div', 'jrep-ring');
    const svg = svgEl('svg', { viewBox: '0 0 112 112', 'aria-hidden': 'true' });
    svg.appendChild(svgEl('circle', { cx: 56, cy: 56, r: R, class: 'bg' }));
    const fg = svgEl('circle', { cx: 56, cy: 56, r: R, class: 'fg',
      'stroke-dasharray': C.toFixed(1),
      'stroke-dashoffset': (C * (1 - Math.max(0, Math.min(100, total || 0)) / 100)).toFixed(1) });
    fg.style.stroke = color;
    svg.appendChild(fg);
    wrap.appendChild(svg);
    const num = el('div', 'jrep-ring-num');
    num.appendChild(el('b', '', total === null ? '—' : String(total)));
    if (total !== null) num.appendChild(el('small', '', '%'));
    wrap.appendChild(num);
    return wrap;
  }

  function trendBox(series, currentKey) {
    // series: [{ key, total, label }] oldest → newest, approved only
    const pts = series.filter(s => s.total !== null).slice(-8);
    if (pts.length < 2) return null;
    const box = el('div', 'jrep-trend');
    const head = el('div', 'jrep-trend-head');
    head.appendChild(el('span', '', 'スコアの うつりかわり / Score trend'));
    const last = pts[pts.length - 1], prev = pts[pts.length - 2];
    const delta = last.total - prev.total;
    head.appendChild(el('b', delta > 0 ? 'up' : delta < 0 ? 'down' : '',
      delta > 0 ? `+${delta}` : delta < 0 ? String(delta) : '±0'));
    box.appendChild(head);
    // Stretch to the card; scale to this student's own range so a few
    // points of progress are visible. Dots are HTML so they stay round.
    const lo = Math.max(0, Math.min(...pts.map(p => p.total)) - 10);
    const hi = Math.min(100, Math.max(lo + 25, Math.max(...pts.map(p => p.total)) + 6));
    const xp = i => 4 + i * 92 / (pts.length - 1);                 // % across
    const yp = v => 88 - (v - lo) / (hi - lo) * 76;                 // % down
    const plot = el('div', 'jrep-plot');
    const svg = svgEl('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none',
      class: 'jrep-spark', 'aria-hidden': 'true' });
    svg.appendChild(svgEl('polyline', {
      points: pts.map((p, i) => `${xp(i).toFixed(2)},${yp(p.total).toFixed(2)}`).join(' '),
      class: 'line', 'vector-effect': 'non-scaling-stroke' }));
    plot.appendChild(svg);
    pts.forEach((p, i) => {
      const d = el('span', p.key === currentKey ? 'jrep-dot now' : 'jrep-dot');
      d.style.left = `${xp(i)}%`;
      d.style.top = `${yp(p.total)}%`;
      if (i === pts.length - 1 || i === 0) d.appendChild(el('em', '', `${p.total}`));
      plot.appendChild(d);
    });
    box.appendChild(plot);
    box.setAttribute('aria-label', `Score trend: ${pts.map(p => p.total + '%').join(', ')}`);
    return box;
  }

  function sectionBars(report) {
    const wrap = el('div', 'jrep-bars');
    Object.keys(SECTIONS).forEach(id => {
      const s = report.sections && report.sections[id];
      if (!s || s.missing || !s.total) return;
      const row = el('div', 'jrep-bar');
      const label = el('span', 'jrep-bar-label', SECTIONS[id][0]);
      label.appendChild(el('i', '', SECTIONS[id][1]));
      row.appendChild(label);
      row.appendChild(el('b', 'jrep-bar-val', `${s.percent}%`));
      const track = el('span', 'jrep-bar-track');
      const fill = el('span', 'jrep-bar-fill');
      fill.style.width = `${Math.max(0, Math.min(100, s.percent))}%`;
      track.appendChild(fill);
      row.appendChild(track);
      row.appendChild(el('span', 'jrep-bar-frac', `${s.correct}/${s.total}`));
      wrap.appendChild(row);
    });
    return wrap.childNodes.length ? wrap : null;
  }

  function subhead(jp, en) {
    const h = el('div', 'jrep-subhead', jp);
    h.appendChild(el('span', '', en));
    return h;
  }

  function strengthsBox(week) {
    const ranked = rankedSkills(week);
    if (!ranked.length) return null;
    const box = el('div', 'jrep-story');
    box.appendChild(subhead('こんしゅうの ストーリー', 'This week'));
    const tops = ranked.filter(r => r.percent >= 70).slice(0, 2);
    (tops.length ? tops : ranked.slice(0, 1)).forEach(r => {
      const chip = el('p', 'jrep-chip strength');
      chip.appendChild(el('b', '', 'つよみ'));
      chip.appendChild(document.createTextNode(` ${r.label[0]} `));
      chip.appendChild(el('i', '', `${r.label[1]} · ${r.percent}%`));
      box.appendChild(chip);
    });
    const focus = ranked[ranked.length - 1];
    if (ranked.length > 1 && focus.percent < 100) {
      const chip = el('p', 'jrep-chip focus');
      chip.appendChild(el('b', '', 'つぎの 一歩'));
      chip.appendChild(document.createTextNode(` ${focus.label[0]} `));
      chip.appendChild(el('i', '', `${focus.label[1]} · ${focus.percent}%`));
      box.appendChild(chip);
    }
    return box;
  }

  function readingBox(week) {
    const reading = readingEvidence(week);
    if (!reading) return null;
    const box = el('div', 'jrep-reading');
    box.appendChild(subhead('おんどく（先生チェック）', 'Reading aloud · teacher observed'));
    reading.values.forEach(item => {
      const row = el('div', 'jrep-rub');
      const label = el('span', '', item.label[0]);
      label.appendChild(el('i', '', item.label[1]));
      row.appendChild(label);
      const stars = el('span', 'jrep-stars');
      stars.setAttribute('aria-label', `${item.score} / 3`);
      for (let i = 1; i <= 3; i++) stars.appendChild(el('i', i <= item.score ? 'on' : '', '★'));
      row.appendChild(stars);
      box.appendChild(row);
    });
    return box;
  }

  function styleBox(report) {
    const st = answerStyle(report);
    if (!st) return null;
    const box = el('div', 'jrep-style');
    box.appendChild(subhead('こたえかた', 'How they answered'));
    const line = el('p', 'jrep-style-main', st.jp);
    line.appendChild(el('i', '', st.en));
    box.appendChild(line);
    const facts = [];
    if (st.seconds !== null) facts.push(`さいしょの タップまで 平均 ${st.seconds}秒 / avg. ${st.seconds}s to first tap`);
    facts.push(`こたえを かえた かいすう ${st.changes} / answer changes ${st.changes}`);
    if (report.proveIt) facts.push(`やりなおし チャレンジ ${report.proveIt.correct}/${report.proveIt.total} / second-chance items`);
    facts.forEach(f => box.appendChild(el('p', 'jrep-fact', f)));
    return box;
  }

  function guessBox(report) {
    const cal = report.calibration || {};
    if (!(cal.before || cal.after) || cal.actual == null) return null;
    const box = el('div', 'jrep-guess');
    box.appendChild(subhead('じぶんの よそう', 'Their own guess'));
    const row = el('div', 'jrep-guess-row');
    const cell = (jp, en, val) => {
      const c = el('div', 'jrep-guess-cell');
      c.appendChild(el('b', '', val));
      const l = el('span', '', jp);
      l.appendChild(el('i', '', en));
      c.appendChild(l);
      return c;
    };
    if (cal.before) row.appendChild(cell('テストまえ', 'Before', BAND_JP[cal.before] || cal.before));
    if (cal.after) row.appendChild(cell('テストのあと', 'After', BAND_JP[cal.after] || cal.after));
    row.appendChild(cell('ほんとう', 'Actual', `${cal.actual}%`));
    box.appendChild(row);
    if (cal.after && !(report.partial)) {
      const a = BAND_ORDER.indexOf(cal.actualBand), p = BAND_ORDER.indexOf(cal.after);
      const note = a === p ? ['よそう どおり！', 'Spot on'] :
        a > p ? ['ほんとうの ほうが たかかった', 'Did better than they thought'] :
                ['よそうの ほうが たかかった', 'Expected a little more'];
      const n = el('p', 'jrep-fact strong', note[0]);
      n.appendChild(el('i', '', ` ${note[1]}`));
      box.appendChild(n);
    }
    return box;
  }

  function englishBox(week) {
    const mixed = week.sections && week.sections.mixed;
    const items = (mixed && mixed.items || []).filter(item => item && item.reviewOnly && item.ans);
    if (!items.length) return null;
    const box = el('div', 'jrep-english');
    box.appendChild(subhead('じぶんの English', 'Their own English'));
    items.forEach(item => {
      const label = item.kind === 'translate' ? 'Translation'
        : item.kind === 'openWriting' ? 'Writing' : 'Response';
      const q = el('blockquote', 'jrep-quote', item.ans);
      q.setAttribute('lang', 'en');
      q.setAttribute('translate', 'no');
      const cap = el('span', '', label);
      if (item.kind === 'openWriting' && Array.isArray(item.targetsRequired)) {
        cap.textContent += ` · targets ${(item.targetsUsed || []).length}/${item.targetsRequired.length}`;
      }
      q.appendChild(cap);
      box.appendChild(q);
    });
    return box;
  }

  function detail(week) {
    const report = week.report || {};
    const body = el('div', 'jrep-detail');
    [sectionBars(report), strengthsBox(week), readingBox(week), styleBox(report),
     guessBox(report), englishBox(week)].forEach(n => { if (n) body.appendChild(n); });
    const fr = week.finalReport || {};
    body.appendChild(el('p', 'jrep-approved',
      `✓ 先生かくにんずみ ${shortDate(fr.approvedAt)} / Approved by the teacher`));
    return body;
  }

  // ── cards ────────────────────────────────────────────────────────────

  function hero(week, series) {
    const total = totalOf(week);
    const tier = tierFor(total || 0);
    const curr = curriculumOf(week);
    const card = el('article', 'jrep-hero');
    card.style.setProperty('--jrep-c', tier.c);
    const top = el('div', 'jrep-hero-top');
    const who = el('div', 'jrep-who');
    who.appendChild(el('p', 'jrep-kicker', 'さいしんの レポート · LATEST REPORT'));
    who.appendChild(el('h4', '', `${CURRICULUM_JP[curr] || 'じゅく'} ${CURRICULUM[curr] ? '· ' + CURRICULUM[curr] : ''}`));
    who.appendChild(el('p', 'jrep-date', [displayDate(week), weekLabel(week)].filter(Boolean).join(' · ')));
    top.appendChild(who);
    card.appendChild(top);

    const row = el('div', 'jrep-hero-row');
    const booha = el('img', 'jrep-booha');
    booha.src = `assets/img/${tier.pose}`;
    booha.alt = '';
    booha.decoding = 'async';
    row.appendChild(booha);
    row.appendChild(ring(total, tier.c));
    const t = el('div', 'jrep-tier');
    t.appendChild(el('b', '', total === null ? 'じどうチェック なし' : tier.jp));
    t.appendChild(el('span', '', total === null ? 'No automatic score' : tier.en));
    row.appendChild(t);
    card.appendChild(row);

    const trend = trendBox(series, sortKey(week));
    if (trend) card.appendChild(trend);
    card.appendChild(detail(week));
    return card;
  }

  function compactCard(week) {
    const approved = week.finalReport.status === 'approved';
    const curr = curriculumOf(week);
    const card = el('article', 'juku-log-card');
    const head = el('button', 'juku-log-head');
    head.type = 'button';
    head.setAttribute('aria-expanded', 'false');
    head.appendChild(el('span', '', `${CURRICULUM_JP[curr] || 'じゅく'} ${CURRICULUM[curr] || ''}`.trim()));
    head.appendChild(el('span', 'juku-log-date', [displayDate(week), weekLabel(week)].filter(Boolean).join(' · ')));
    if (approved) {
      const total = totalOf(week);
      const chip = el('span', 'juku-log-score', total != null ? `${total}%` : '✓');
      chip.style.setProperty('--jrep-c', tierFor(total || 0).c);
      head.appendChild(chip);
    } else {
      head.appendChild(el('span', 'juku-log-status', 'NO SCORE'));
    }
    let body;
    if (approved) {
      body = detail(week);
      body.classList.add('juku-log-body');
    } else {
      body = el('div', 'juku-log-body');
      const noReading = week.finalReport.reason === 'no-reading';
      body.appendChild(el('p', 'juku-log-line', noReading
        ? 'おんどく（先生との スピーキング）に さんか しなかったため、スコアは でませんでした。'
        : '先生がこのクラスの点数をみとめなかったため、スコアは発行されませんでした。'));
      body.appendChild(el('p', 'juku-log-line', noReading
        ? 'No reading round with the teacher, so no scored report was issued.'
        : 'No scored report was issued. The lesson evidence remains safely saved.'));
    }
    head.addEventListener('click', () => {
      const open = !body.classList.contains('open');
      body.classList.toggle('open', open);
      head.setAttribute('aria-expanded', String(open));
    });
    card.appendChild(head);
    card.appendChild(body);
    return card;
  }

  function render() {
    const mount = document.getElementById('juku-report-log');
    if (!mount || !(window.JUKU && JUKU.loadSave)) return;
    const section = document.getElementById('juku-report-section');
    const isJuku = localStorage.getItem('booha_is_juku') === '1';
    if (!isJuku) {
      if (section) section.hidden = true;
      return;
    }
    if (section) section.hidden = false;
    mount.textContent = '';
    const save = JUKU.loadSave();
    const finals = Object.values(save.weeks || {})
      .filter(week => week && !week.archived && week.finalReport &&
        ['approved', 'denied'].includes(week.finalReport.status))
      .sort((a, b) => sortKey(b).localeCompare(sortKey(a)));      // newest first
    if (!finals.length) {
      mount.appendChild(el('div', 'juku-log-empty',
        '先生が かくにんしたレポートは、ここに ほぞんされます。 / Teacher-approved weekly reports appear here.'));
      return;
    }
    const approved = finals.filter(w => w.finalReport.status === 'approved');
    const series = approved.slice().reverse()
      .map(w => ({ key: sortKey(w), total: totalOf(w) }));
    const newest = approved[0];
    if (newest) mount.appendChild(hero(newest, series));
    const rest = finals.filter(w => w !== newest);
    if (rest.length) {
      mount.appendChild(el('div', 'jrep-earlier', 'まえの レポート / Earlier reports'));
      const list = el('div', 'juku-log-list');
      rest.forEach(week => list.appendChild(compactCard(week)));
      mount.appendChild(list);
    }
  }

  window.JUKU_REPORT_LOG = { render, answerStyle, tierFor };

  if (window.BOOHA_READY) render();
  else document.addEventListener('booha:ready', render, { once: true });
  document.addEventListener('juku:saved', render);
})();
