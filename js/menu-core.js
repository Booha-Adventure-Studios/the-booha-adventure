/* ══════════════════════════════════════════════════════════════
   menu-core.js — shared curriculum game menu (Games Pass 5)

   Each curriculum/pb|br|bc/games-index.html is a thin shell: the token
   gate, the core save scripts, <html data-curriculum="…"> and the nine
   <a class="tile" data-game="…"> links in maze order. This file upgrades
   those links in place into the new menu, so the shells keep every
   contract (tile ids, launch URL, back-to-maze handoff, sw.js paths).

   Stars are shown for the LIVE curriculum week only (weekly.gameStars via
   weeklyStarsForGame), exactly like the old overlay; any other week shows
   empty sockets and a "practice" note.
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var BASE = '/the-booha-adventure';

  /* Menu art: one forest per curriculum (keep each image under 700 KB). */
  var MENU_ART = {
    pb: { title: 'Pre-Boo', jp: 'プレ・ブー ゲームズ', tree: 'assets/img/pre-boo.webp', bg: 'assets/img/menu/pre-boo-forest.webp', bgPos: 'center 22%' },
    br: { title: 'Boo-riculum', jp: 'ブー・リキュラム ゲームズ', tree: 'assets/img/boo-tree.webp', bg: 'assets/img/menu/boo-riculum-forest.webp', bgPos: 'center 30%' },
    bc: { title: 'Boo-Continuum', jp: 'ブー・コンティニュアム ゲームズ', tree: 'assets/img/cont-tree.webp', bg: 'assets/img/menu/boo-continuum-forest.webp', bgPos: 'center 28%' },
  };
  var LANES = [
    { en: 'WORDS', jp: 'たんご', from: 0 },
    { en: 'SENTENCES', jp: 'ぶん', from: 3 },
    { en: 'LISTEN', jp: 'きく', from: 6 },
  ];
  var LINES = {
    'vocab-tap': 'Match them up!', 'spell-word': "Let's spell!", 'vocab-speed': 'Fast, fast!',
    'sentence-tap': 'Tap the pairs!', 'sentence-order': 'Line them up!', 'sentence-speed': 'Zoom!',
    'say-word': 'Listen closely!', 'say-sentence': 'Ears ready?', 'ask-question': 'Listen and choose!',
    'booha-bites': 'I ate a word! Find it!', 'echo': 'Listen, then type it!', 'week-boss': 'Beat the boss for the week crown!',
    'vowel-pop': 'Draw the missing vowel!', 'poopika': "Don't look too long!",
  };
  var MONTHS = { jan: 'January', feb: 'February', mar: 'March', apr: 'April', may: 'May', jun: 'June',
    jul: 'July', aug: 'August', sep: 'September', oct: 'October', nov: 'November', dec: 'December' };
  var STAR = 'M12 2.2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.4l-6.1 3.4 1.4-6.8-5.1-4.7 6.9-.8z';
  var CROWN = 'M2 17h22l-2-12-5.5 5L13 2 9.5 10 4 5z';

  /* ── Pure helpers (also used by tests/weekly-star-display.test.cjs) ── */
  function liveWeekSlug(curr, calendar) {
    var current = calendar && calendar.getCurrentCurriculumWeek ? calendar.getCurrentCurriculumWeek() : null;
    return current ? curr + '_' + current.monthSlug.slice(0, 3) + '_w' + current.weekNumber : '';
  }
  function saveIdFor(curr, game) { return curr + ':' + String(game).replace(/-/g, '_'); }
  /* Stars for one tile: weekly stars on the live week, otherwise 0. */
  function tileStars(curr, week, game, calendar, scores) {
    if (!week || week !== liveWeekSlug(curr, calendar)) return 0;
    if (!scores || typeof scores.weeklyStarsForGame !== 'function') return 0;
    var n = 0;
    try { n = scores.weeklyStarsForGame(saveIdFor(curr, game)) || 0; } catch (_) { n = 0; }
    return Math.max(0, Math.min(3, n));
  }
  function weekLabel(week) {
    var p = String(week || '').split('_');
    var m = MONTHS[p[1]] || p[1] || '';
    var n = (p[2] || '').replace('w', '');
    return { en: m + ' Week ' + n, jp: (Object.keys(MONTHS).indexOf(p[1]) + 1) + '月 第' + n + '週' };
  }

  /* Step 4 (2026-11-08): a brand-new week starts quiet. On the live week,
     once the save is ready and nothing on this board has been played, the
     "Try me!" tile is spotlit, the other eight soften slightly (still
     tappable), the extra-games row folds behind one small button and the
     arcade bar waits until the first game. Until the save is ready the row
     stays folded, so it never flashes open and then closes. The student can
     always open it; it opens by itself after the first play. */
  function boardView(o) {
    var live = !!o.live, ready = !!o.ready;
    var fresh = live && ready && !o.anyPlayed;
    return { fresh: fresh, foldExtras: live && !o.extrasOpened && (fresh || !ready) };
  }

  window.BoohaMenu = { liveWeekSlug: liveWeekSlug, tileStars: tileStars, saveIdFor: saveIdFor, weekLabel: weekLabel, boardView: boardView, MENU_ART: MENU_ART };
  if (typeof document === 'undefined' || !document.documentElement || !document.body) return;

  var root = document.documentElement;
  var CURR = root.getAttribute('data-curriculum');
  var art = MENU_ART[CURR];
  if (!art) return;
  var week = new URLSearchParams(window.location.search).get('week') || '';
  if (!/^(pb|br|bc)_[a-z]{3}_w[1-5]$/.test(week)) { window.location.assign(BASE + '/index.html#hub'); return; }
  var reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ── Sound: tiny synthesized UI cues on the shared engine (js/booha-sfx.js) ── */
  var MUTE_KEY = 'booha_menu_sfx_muted';
  var muted = false;
  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (_) {}
  var lastHover = 0;
  function ctx() {
    var S = window.BoohaSFX;
    var c = S && S.context ? S.context() : null;
    return c && c.state === 'running' ? c : null;
  }
  function tone(c, f, at, dur, type, vol) {
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g); g.connect(c.destination); o.start(at); o.stop(at + dur + 0.05);
  }
  var PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19];
  var BASE_HZ = { pb: 523.25, br: 392, bc: 587.33 }[CURR] || 523.25;
  // Cooldown: a smashed button (locked tile, Extras, sound toggle) can't
  // restart its cue until the cue has finished playing, plus a short breath.
  // Mashing gets the sound at its natural pace, never a pile-up; normal taps
  // never notice. Hover keeps its own 70 ms throttle (mouse only).
  var CUE_LENGTH_MS = { select: 600, back: 400, toggle: 130, nope: 340 };
  var CUE_BREATH_MS = 250;
  var cueFreeAt = {};
  function cue(kind, i) {
    if (muted) return;
    if (kind !== 'hover') {
      var now = Date.now();
      if (now < (cueFreeAt[kind] || 0)) return;
      cueFreeAt[kind] = now + (CUE_LENGTH_MS[kind] || 300) + CUE_BREATH_MS;
    }
    var c = ctx(); if (!c) return;
    var t = c.currentTime + 0.01, f = BASE_HZ * Math.pow(2, PENTA[(i || 0) % 9] / 12);
    if (kind === 'hover') { tone(c, f, t, 0.28, 'sine', 0.12); tone(c, f * 4, t, 0.05, 'sine', 0.02); }
    else if (kind === 'select') { tone(c, f, t, 0.22, 'sine', 0.16); tone(c, f * 2, t + 0.07, 0.4, 'sine', 0.13); tone(c, f * 3, t + 0.14, 0.45, 'triangle', 0.04); }
    else if (kind === 'back') { tone(c, BASE_HZ * 1.5, t, 0.18, 'sine', 0.14); tone(c, BASE_HZ, t + 0.09, 0.3, 'sine', 0.14); }
    else if (kind === 'toggle') { tone(c, BASE_HZ * 2, t, 0.12, 'sine', 0.1); }
    // Audio Pass 5: a soft two-note bonk on a locked tile (not yet / boss locked).
    else if (kind === 'nope') { tone(c, BASE_HZ * 0.75, t, 0.14, 'triangle', 0.14); tone(c, BASE_HZ * 0.66, t + 0.11, 0.22, 'triangle', 0.12); }
  }

  /* ── Build ── */
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function svg(path, cls, box) {
    var ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
    s.setAttribute('viewBox', box || '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', cls);
    p.setAttribute('d', path); s.appendChild(p); return s;
  }
  function icon(d, w) { var s = svg(d, '', '0 0 24 24'); s.setAttribute('width', w || 20); s.setAttribute('height', w || 20);
    var p = s.firstChild; p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '2.4');
    p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round'); return s; }

  var tiles = Array.prototype.slice.call(document.querySelectorAll('.bm-static .tile[data-game]'));
  var mainEl = document.querySelector('.bm-root');
  if (!mainEl || tiles.length !== 9) return;

  var bg = el('div', 'bm-bg');
  bg.style.backgroundImage = 'url("' + BASE + '/' + art.bg + '")';
  bg.style.setProperty('--bm-bg-pos', art.bgPos);
  document.body.insertBefore(el('div', 'bm-shade'), document.body.firstChild);
  document.body.insertBefore(bg, document.body.firstChild);
  if (!reducedMotion) {
    [[12, 30, 7, 0], [26, 70, 9, 2], [48, 22, 8, 4], [70, 60, 10, 1], [84, 34, 7, 3], [60, 84, 11, 5]].forEach(function (f) {
      var d = el('div', 'bm-fly');
      d.style.left = f[0] + 'vw'; d.style.top = f[1] + 'vh';
      d.style.setProperty('--t', f[2] + 's'); d.style.setProperty('--d', f[3] + 's');
      document.body.appendChild(d);
    });
  }

  var wl = weekLabel(week);
  var head = el('header', 'bm-head');
  var back = el('button', 'bm-back'); back.type = 'button'; back.setAttribute('aria-label', 'Back to the maze / もどる');
  back.appendChild(icon('M15 5l-7 7 7 7', 20));
  var tree = el('img', 'bm-tree'); tree.src = BASE + '/' + art.tree; tree.alt = ''; tree.decoding = 'async';
  var treeWrap = el('span', 'bm-tree-wrap'); treeWrap.appendChild(tree);   // the Week Boss crown sits on the tree
  var titles = el('div', 'bm-titles');
  titles.appendChild(el('h1', 'bm-title', art.title));
  titles.appendChild(el('div', 'bm-sub', art.jp + ' · ' + wl.en + ' · ' + wl.jp));
  var tools = el('div', 'bm-tools');
  var tally = el('div', 'bm-tally');
  var booha = el('div', 'bm-booha');
  var bimg = el('img'); bimg.src = BASE + '/assets/img/booha_ghost.webp'; bimg.alt = ''; bimg.decoding = 'async'; bimg.loading = 'lazy';
  // The guide earned this week stands here instead (js/ui/guide.js), and speaks by name.
  // A tap: a silent little dance and a kind word.
  var bguide = el('button', 'bm-guide'); bguide.type = 'button'; bguide.appendChild(bimg);
  var bwho = el('b', 'bm-who'); bwho.hidden = true;
  var bubble = el('span', 'bm-say', 'Pick a game! / ゲームをえらぼう！');
  var bbox = el('div', 'bm-bubble'); bbox.appendChild(bwho); bbox.appendChild(bubble);
  booha.appendChild(bguide); booha.appendChild(bbox);
  function paintGuide() {
    var G = window.BoohaGuide, who = G ? G.earned() : null;
    if (G) G.show(bimg, 'still');
    booha.classList.toggle('is-guide', !!who);
    bwho.hidden = !who;
    bwho.textContent = who ? who.name + ' ' : '';
    if (who) bwho.appendChild(el('small', null, who.nameJp));
    bguide.setAttribute('aria-label', who ? who.name : 'Booha');
  }
  var CHEERS = ['You can do it! / きっと できるよ！', 'I am with you! / いっしょに いるよ！', 'One more star? / ほしを もう ひとつ？', 'You are doing great! / すごく いいよ！'];
  var cheerAt = 0, dancing = 0;
  bguide.addEventListener('click', function () {
    bubble.textContent = CHEERS[cheerAt++ % CHEERS.length];
    if (dancing || reducedMotion || !window.BoohaGuide) return;
    var steps = ['wave', 'sway', 'wave', 'cheer'], at = 0;
    window.BoohaGuide.warm();
    dancing = setInterval(function () {
      if (at < steps.length) { window.BoohaGuide.show(bimg, steps[at++]); return; }
      clearInterval(dancing); dancing = 0;
      window.BoohaGuide.show(bimg, 'still');
    }, 320);
  });
  var sound = el('button', 'bm-sound'); sound.type = 'button';
  sound.appendChild(icon('M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7', 20));
  var paintSound = function () { sound.setAttribute('aria-pressed', muted ? 'false' : 'true'); sound.setAttribute('aria-label', muted ? 'Sound off / おと なし' : 'Sound on / おと あり'); };
  paintSound();
  tools.appendChild(tally); tools.appendChild(booha); tools.appendChild(sound);
  head.appendChild(back); head.appendChild(treeWrap); head.appendChild(titles); head.appendChild(tools);

  var lanesEl = el('div', 'bm-lanes');
  LANES.forEach(function (L) {
    var lane = el('section', 'bm-lane');
    lane.setAttribute('aria-label', L.en);
    var lab = el('div', 'bm-lane-label'); lab.appendChild(el('b', null, L.en)); lab.appendChild(el('span', null, L.jp));
    lane.appendChild(lab);
    for (var k = 0; k < 3; k++) lane.appendChild(tiles[L.from + k]);
    lanesEl.appendChild(lane);
  });

  // Extra games (Games Pass 6+): built from the registry, outside the nine.
  // They use data-extra (not data-game) and their own saveId, so nothing that
  // counts the nine — this menu's tally included — ever sees them.
  var R = window.BoohaGameRegistry;
  var extras = R && typeof R.getExtraForCurriculum === 'function' ? R.getExtraForCurriculum(CURR) : [];
  var extraTiles = [];
  var extraLane = null, extraToggle = null, extrasOpened = false;
  if (extras.length) {
    var xl = el('section', 'bm-lane bm-lane-extra');
    xl.id = 'bm-extra-lane';
    xl.setAttribute('aria-label', 'Extra games');
    extraLane = xl;
    extraToggle = el('button', 'bm-extra-toggle', '＋ おまけ ' + extras.length + 'つ · Extra games');
    extraToggle.type = 'button';
    extraToggle.setAttribute('aria-controls', 'bm-extra-lane');
    extraToggle.setAttribute('aria-expanded', 'false');
    extraToggle.hidden = true;
    lanesEl.appendChild(extraToggle);
    var xlab = el('div', 'bm-lane-label');
    xlab.appendChild(el('b', null, 'EXTRA'));
    xlab.appendChild(el('span', null, 'おまけ'));
    xl.appendChild(xlab);
    extras.forEach(function (g, i) {
      var a = el('a', 'tile tile-extra', g.name);
      // A fourth extra starts a new row under the first one (not in the label column).
      if (i > 0 && i % 3 === 0) a.classList.add('bm-row-start');
      a.setAttribute('data-extra', g.gameKey);
      if (g.hira) a.setAttribute('data-hira', g.hira);
      a._saveId = g.saveId;
      if (g.boss) { a._boss = true; a.classList.add('tile-boss'); }
      xl.appendChild(a);
      extraTiles.push(a);
    });
    var note = el('p', 'bm-extra-note', 'Extra games don’t change the 9-game arcade unlock. · アーケードの じょうけんは 9つの ゲームだけ');
    xl.appendChild(note);
    lanesEl.appendChild(xl);
  }

  // Upgrade each static link in place (keeps .tile[data-game] for every consumer).
  var allTiles = tiles.concat(extraTiles);
  allTiles.forEach(function (t, i) {
    var name = t.textContent.trim(), hira = t.getAttribute('data-hira') || '';
    var gameKey = t.dataset.game || t.dataset.extra;
    t.textContent = '';
    t.style.setProperty('--i', i);
    t.href = BASE + '/game.html?week=' + encodeURIComponent(week) + '&game=' + encodeURIComponent(gameKey);
    var stars = el('div', 'bm-stars'); stars.setAttribute('role', 'img');
    for (var s = 0; s < 3; s++) stars.appendChild(svg(STAR, 'bm-star off' + (s === 1 ? ' mid' : '')));
    t.appendChild(stars);
    t.appendChild(el('span', 'bm-name', name));
    if (hira) t.appendChild(el('span', 'bm-hira', hira));
    t.appendChild(el('span', 'bm-best', ''));
    t._bm = { name: name, stars: stars, best: t.lastChild };
  });

  var staticNav = document.querySelector('.bm-static');
  mainEl.insertBefore(head, staticNav);
  mainEl.insertBefore(lanesEl, staticNav);
  if (staticNav) staticNav.remove();
  if (!reducedMotion) { mainEl.classList.add('bm-enter'); setTimeout(function () { mainEl.classList.remove('bm-enter'); }, 1400); }

  /* Rainbow Pass B: a ready-pace run this week turns the tile's stars rainbow
     and gives it a prism edge. One shared SVG gradient for every star. */
  function setRainbow(t, on) {
    t.classList.toggle('rainbow', !!on);
    if (on && !document.getElementById('booha-rainbow-defs')) {
      var ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg');
      s.id = 'booha-rainbow-defs'; s.setAttribute('aria-hidden', 'true');
      s.setAttribute('width', '0'); s.setAttribute('height', '0'); s.style.position = 'absolute';
      s.innerHTML = '<defs><linearGradient id="booha-rainbow" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0%" stop-color="#ff5f6d"/><stop offset="17%" stop-color="#ffb347"/><stop offset="33%" stop-color="#fff36b"/><stop offset="50%" stop-color="#5cffb0"/><stop offset="67%" stop-color="#5cc8ff"/><stop offset="83%" stop-color="#a77bff"/><stop offset="100%" stop-color="#ff7ad9"/>' +
        '</linearGradient></defs>';
      document.body.appendChild(s);
    }
    var lab = t._bm && t._bm.stars;
    if (lab) {
      var base = (lab.getAttribute('aria-label') || '').replace(/, rainbow: ready pace$/, '');
      lab.setAttribute('aria-label', base + (on ? ', rainbow: ready pace' : ''));
    }
  }

  /* ── Fill from the save (after booha:ready) ── */
  function paint() {
    var BA = window.BoohaAdventure, scores = BA && BA.scores, live = week === liveWeekSlug(CURR, window.CALENDAR);
    var total = 0, atTwo = 0, crowns = 0, firstOpen = -1, anyPlayed = false;
    var playedIds = {};   // any score this week, even 0 (the Week Boss counts these)
    if (live) { try { playedIds = (BA.save.load().weekly || {}).gameScores || {}; } catch (_) {} }
    tiles.forEach(function (t, i) {
      var game = t.dataset.game, id = saveIdFor(CURR, game);
      var n = tileStars(CURR, week, game, window.CALENDAR, scores);
      total += n; if (n >= 2) atTwo++;
      var starEls = t._bm.stars.children;
      for (var s = 0; s < 3; s++) starEls[s].setAttribute('class', 'bm-star ' + (s < n ? 'on' : 'off') + (s === 1 ? ' mid' : ''));
      t._bm.stars.setAttribute('aria-label', n + ' of 3 stars this week');
      t.classList.toggle('gold3', n === 3);
      var rainbow = false;
      if (live && scores && scores.weeklyRainbowForGame) { try { rainbow = n > 0 && !!scores.weeklyRainbowForGame(id); } catch (_) {} }
      setRainbow(t, rainbow);
      var crowned = false, pts = 0;
      if (live && scores) {
        try { crowned = !!(scores.weeklyCrownForGame && scores.weeklyCrownForGame(id)); } catch (_) {}
        try { pts = (scores.weeklyPointsForGame && scores.weeklyPointsForGame(id)) || 0; } catch (_) {}
      }
      var oldCrown = t.querySelector('.bm-crown'); if (oldCrown) oldCrown.remove();
      if (crowned) { crowns++; var c = svg(CROWN, 'bm-crown', '0 0 26 20'); c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Crown'); t.insertBefore(c, t.firstChild); }
      var played = Object.prototype.hasOwnProperty.call(playedIds, id);
      t._bm.best.textContent = !live ? '' : pts > 0 ? 'BEST ' + pts.toLocaleString('en-US') : (n || played ? '' : 'NOT PLAYED YET');
      var oldTag = t.querySelector('.bm-tag'); if (oldTag) oldTag.remove();
      if (live && n === 0 && !played && firstOpen < 0) firstOpen = i;
      if (n > 0 || played) anyPlayed = true;
    });
    if (firstOpen >= 0) tiles[firstOpen].appendChild(el('span', 'bm-tag', 'Try me!'));

    // Extra tiles: same live-week rule, their own save ids, never in the tally.
    extraTiles.forEach(function (t) {
      var id = t._saveId, n = 0, crowned = false, pts = 0;
      if (live && scores) {
        try { n = Math.max(0, Math.min(3, scores.weeklyStarsForGame(id) || 0)); } catch (_) {}
        try { crowned = !!(scores.weeklyCrownForGame && scores.weeklyCrownForGame(id)); } catch (_) {}
        try { pts = (scores.weeklyPointsForGame && scores.weeklyPointsForGame(id)) || 0; } catch (_) {}
      }
      var starEls = t._bm.stars.children;
      for (var s = 0; s < 3; s++) starEls[s].setAttribute('class', 'bm-star ' + (s < n ? 'on' : 'off') + (s === 1 ? ' mid' : ''));
      t._bm.stars.setAttribute('aria-label', n + ' of 3 stars this week');
      t.classList.toggle('gold3', n === 3);
      var xr = false;
      if (live && scores && scores.weeklyRainbowForGame) { try { xr = n > 0 && !!scores.weeklyRainbowForGame(id); } catch (_) {} }
      setRainbow(t, xr);
      var oc = t.querySelector('.bm-crown'); if (oc) oc.remove();
      if (crowned) { var cr = svg(CROWN, 'bm-crown', '0 0 26 20'); cr.setAttribute('role', 'img'); cr.setAttribute('aria-label', 'Crown'); t.insertBefore(cr, t.firstChild); }
      t._bm.best.textContent = live && pts > 0 ? 'BEST ' + pts.toLocaleString('en-US') : '';
      // Same rule as the nine: any saved record this week (even a 0 score).
      if (n > 0 || pts > 0 || Object.prototype.hasOwnProperty.call(playedIds, id)) anyPlayed = true;
      var ot = t.querySelector('.bm-tag'); if (ot) ot.remove();
      if (t._boss) {
        // Week Boss: opens once all nine are played this week, live week only.
        var played = 0;
        try { played = live && scores && scores.weeklyPlayedFor ? Math.min(9, scores.weeklyPlayedFor(CURR)) : 0; } catch (_) {}
        var open = live && played >= 9;
        t._bossLeft = 9 - played;
        t._bossLive = live;
        t.classList.toggle('is-locked', !open);
        if (open) t.removeAttribute('aria-disabled'); else t.setAttribute('aria-disabled', 'true');
        if (!open) t._bm.best.textContent = live ? played + ' / 9 played · あと ' + (9 - played) : 'This week only · こんしゅうだけ';
        else if (pts === 0) t.appendChild(el('span', 'bm-tag', 'OPEN!'));
        var oldTc = treeWrap.querySelector('.bm-tree-crown'); if (oldTc) oldTc.remove();
        if (live && crowned) {
          var tc = svg(CROWN, 'bm-tree-crown', '0 0 26 20'); tc.setAttribute('role', 'img'); tc.setAttribute('aria-label', 'Week crown: boss beaten');
          treeWrap.appendChild(tc);
        }
        return;
      }
      if (live && n === 0 && pts === 0) t.appendChild(el('span', 'bm-tag', 'NEW'));
    });

    // Fresh-week quiet mode (boardView above).
    var view = boardView({ live: live, ready: !!window.BOOHA_READY, anyPlayed: anyPlayed, extrasOpened: extrasOpened });
    mainEl.classList.toggle('bm-fresh', view.fresh);
    tiles.forEach(function (t, i) { t.classList.toggle('bm-spotlight', view.fresh && i === firstOpen); });
    if (extraLane) {
      extraLane.hidden = view.foldExtras;
      extraToggle.hidden = !view.foldExtras;
      extraToggle.setAttribute('aria-expanded', view.foldExtras ? 'false' : 'true');
    }

    if (!dancing) paintGuide();
    tally.textContent = '';
    if (!live) {
      tally.className = 'bm-practice';
      tally.textContent = 'Practice week · れんしゅう — stars count on this week’s page';
      bubble.textContent = 'Practice any game! / れんしゅうしよう！';
      return;
    }
    tally.className = 'bm-tally';
    var st = el('div', 'bm-tally-stars');
    var big = el('div', 'bm-tally-big', '★ ' + total); big.appendChild(el('small', null, ' / 27'));
    st.appendChild(big); st.appendChild(el('div', 'bm-tally-lab', 'THIS WEEK · こんしゅう'));
    tally.appendChild(st);
    if (view.fresh) {
      // A brand-new week: one clear next step, no arcade arithmetic yet.
      bubble.textContent = 'Start with the glowing game! / ひかってる ゲームから はじめよう！';
      return;
    }
    tally.appendChild(el('div', 'bm-tally-rule'));
    var bonus = el('div', 'bm-tally-bonus');
    // The arcade needs three things (js/core/week-rules.js). The stars shown are this class's.
    var arcade = { open: false, blitz: 0, daily: false };
    try { arcade = window.BoohaWeekRules.arcade(); } catch (_) {}
    var unlocked = arcade.open;
    var row = el('div', 'bm-row'); row.appendChild(el('span', null, 'Arcade'));
    row.appendChild(el('b', null, unlocked ? 'Open ✓' : atTwo + ' / 9 at ★★'));
    var bar = el('div', 'bm-bar'); var fill = el('i'); bar.appendChild(fill);
    bonus.appendChild(row); bonus.appendChild(bar);
    if (!unlocked) bonus.appendChild(el('div', 'bm-needs', 'Blitz ' + arcade.blitz + ' / 3 · Daily Check ' + (arcade.daily ? '✓' : 'まだ')));
    if (crowns) bonus.appendChild(el('div', 'bm-crowns', '♛ ' + crowns + (crowns === 1 ? ' crown' : ' crowns')));
    tally.appendChild(bonus);
    requestAnimationFrame(function () { requestAnimationFrame(function () { fill.style.setProperty('--p', unlocked ? 1 : atTwo / 9); }); });
    bubble.textContent = total === 27 ? 'Perfect week! 27 stars! / パーフェクト！'
      : unlocked ? 'The arcade is open! / アーケード オープン！'
      : atTwo < 9 ? (9 - atTwo) + ' more at ★★ for the arcade! / あと ' + (9 - atTwo) + ' つ！'
      : arcade.blitz < 3 ? 'All ★★! Now ' + (3 - arcade.blitz) + ' more Blitz for the arcade! / Blitz あと ' + (3 - arcade.blitz) + ' つ！'
      : 'All ★★! Do today’s Daily Check for the arcade! / あとは デイリーチェック！';
  }
  paint();
  document.addEventListener('booha:ready', paint);
  document.addEventListener('booha:scoreSubmitted', paint);

  /* ── Interaction ── */
  var locked = false;
  var swipe = document.getElementById('swipeScreen');
  allTiles.forEach(function (t, i) {
    var key = t.dataset.game || t.dataset.extra;
    t.addEventListener('pointerenter', function (e) {
      if (e.pointerType !== 'mouse') return;
      bubble.textContent = LINES[key] || t._bm.name;
      var now = Date.now(); if (now - lastHover > 70) { lastHover = now; cue('hover', i); }
    });
    t.addEventListener('focus', function () { bubble.textContent = LINES[key] || t._bm.name; });
    t.addEventListener('click', function (e) {
      e.preventDefault();
      if (t.classList.contains('is-locked')) {
        bubble.textContent = t._bossLive
          ? 'Play all 9 games first! あと ' + t._bossLeft + 'つ！'
          : 'The boss is only on this week’s page! / こんしゅうだけ！';
        t.classList.remove('nope'); void t.offsetWidth; t.classList.add('nope');
        cue('nope');
        return;
      }
      if (locked) return;
      locked = true;
      cue('select', i);
      t.classList.add('is-picked');
      var href = t.href;
      setTimeout(function () { if (swipe) swipe.classList.add('go'); }, reducedMotion ? 0 : 220);
      setTimeout(function () { window.location.href = href; }, reducedMotion ? 60 : 420);
    });
  });
  back.addEventListener('click', function () {
    if (locked) return;
    locked = true;
    cue('back');
    sessionStorage.setItem('booha_return_to_checkpoint', '1');
    sessionStorage.setItem('booha_reopen_popup', '1');
    sessionStorage.setItem('booha_return_week', week);
    if (swipe) swipe.classList.add('go');
    setTimeout(function () {
      // Return to the actual Maze history entry where its audio was unlocked.
      try {
        var previous = new URL(document.referrer);
        if (previous.origin === window.location.origin && previous.pathname === BASE + '/maze.html' && history.length > 1) {
          history.back(); return;
        }
      } catch (_) {}
      window.location.href = BASE + '/maze.html?week=' + encodeURIComponent(week);
    }, reducedMotion ? 60 : 320);
  });
  if (extraToggle) extraToggle.addEventListener('click', function () {
    extrasOpened = true;
    cue('toggle');
    paint();
    if (extraTiles[0]) extraTiles[0].focus();
  });
  sound.addEventListener('click', function () {
    muted = !muted;
    try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (_) {}
    paintSound();
    if (!muted) setTimeout(function () { cue('toggle'); }, 30);
  });
  // Coming back from a game with the browser Back button (bfcache).
  window.addEventListener('pageshow', function (e) {
    if (e.persisted) { locked = false; if (swipe) swipe.classList.remove('go'); allTiles.forEach(function (t) { t.classList.remove('is-picked'); }); paint(); }
  });
})();
