/* ============================================================
   October's notebook: the Millersburg profile
   js/ui/millersburg-notebook.js   (millersburg-profile.html)

   Draws the student's own Millersburg records (js/millersburg-save.js) as
   pages of a farm notebook: WANTED posters for this week, a sunrise for
   every fight survived, the sentences that still get away, medals
   (js/core/trophy-case.js) and tallies.

   The records are permanent, so the page works in any week, open town or
   not, and in months when the town is asleep. The only thing it saves is
   which medals it has already celebrated.
   Sounds: js/ui/millersburg-notebook-sfx.js.
   ============================================================ */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const S = window.BoohaMillersburgSave;
  const R = window.BoohaMillersburgRooms;
  const Q = window.BoohaMillersburgQuestions;
  const SFX = window.MillersburgNotebookSFX;
  const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const moves = !calm && typeof Element.prototype.animate === 'function';

  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const jp = text => `<span class="jp-line jp" lang="ja">${esc(text)}</span>`;

  // What each scarecrow is wanted for: a clue to the kind of question it asks.
  const POSTERS = {
    corn: { name: 'Corn scarecrow', crime: 'For mumbling', crimeJp: 'もごもご しゃべった つみ', tip: 'Listen well and choose the answer.', tipJp: 'よく きいて、こたえを えらぼう。' },
    farm: { name: 'Farm scarecrow', crime: 'For stealing words', crimeJp: 'ことばを ぬすんだ つみ', tip: 'Find the missing word.', tipJp: 'ぬけた ことばを さがそう。' },
    town: { name: 'Town scarecrow', crime: 'For mixing up sentences', crimeJp: 'ぶんを ごちゃまぜに した つみ', tip: 'Put the words in order.', tipJp: 'ことばを ならべよう。' },
    groundskeeper: { name: 'The groundskeeper', crime: 'For hiding letters', crimeJp: 'もじを かくした つみ', tip: 'Spell the missing word. He is big and slow.', tipJp: 'ぬけた ことばを つづろう。おおきくて おそいよ。' }
  };
  const AREAS = { town: ['In town', 'まち'], farm: ['On the farm', 'のうじょう'], corn: ['In the corn', 'トウモロコシばたけ'] };

  /* ── What the page knows ─────────────────────────────────────────── */
  function look() {
    let week = null;
    try { week = window.CALENDAR.getCurrentCurriculumWeek(); } catch (_) {}
    const awake = !!(week && Q.isMonthReady(week.monthSlug));
    let gate = false;
    try { gate = window.BoohaUnlockSystem.isWeeklyWorldGateOpen(); } catch (_) {}
    const weekKey = week ? String(week.occurrenceKey || week.weekNumber) : '';
    const save = S.read(R.isRoom);
    const cleared = S.clearedFor(weekKey);
    const layout = R.weeklyLayout(weekKey);
    return {
      save, weekKey, awake, layout, cleared,
      open: awake && !!gate,
      left: layout.filter(spot => !cleared.includes(spot.room)).length,
      boss: S.fieldBossBeaten(weekKey)
    };
  }

  /* ── Small moving parts ──────────────────────────────────────────── */
  function pop(el, big) {
    if (!moves || !el) return;
    el.animate([
      { transform: 'scale(1)' }, { transform: `scale(${big ? 1.3 : 1.14}, ${big ? 0.8 : 0.9})` },
      { transform: 'scale(.94, 1.08)' }, { transform: 'scale(1)' }
    ], { duration: 380, easing: 'cubic-bezier(.3,1.5,.5,1)' });
  }
  // Straw, leaves or sparks flying out of something.
  function burst(el, kind, count) {
    if (!moves || !el) return;
    const box = el.getBoundingClientRect();
    const layer = $('bits');
    if (layer.childElementCount > 60) return;
    for (let i = 0; i < (count || 10); i++) {
      const bit = document.createElement('i');
      bit.className = `bit bit-${kind}`;
      bit.style.left = `${box.left + box.width / 2}px`;
      bit.style.top = `${box.top + box.height / 2}px`;
      layer.appendChild(bit);
      const a = Math.random() * Math.PI * 2;
      const far = 40 + Math.random() * 90;
      const x = Math.cos(a) * far;
      const y = Math.sin(a) * far - 40;
      const turn = Math.random() * 720 - 360;
      const fly = bit.animate([
        { transform: 'translate(-50%,-50%) rotate(0)', opacity: 1 },
        { transform: `translate(${x}px,${y}px) rotate(${turn}deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${x * 1.15}px,${y + 110}px) rotate(${turn * 1.5}deg)`, opacity: 0 }
      ], { duration: 800 + Math.random() * 400, easing: 'cubic-bezier(.2,.7,.5,1)' });
      fly.onfinish = () => bit.remove();
    }
  }
  function countUp(el) {
    const end = Number(el.dataset.count) || 0;
    if (calm || end < 2) { el.textContent = String(end); return; }
    const steps = Math.min(end, 14);
    let n = 0;
    el.textContent = '0';
    const timer = setInterval(() => {
      n++;
      el.textContent = String(Math.round(end * n / steps));
      if (richDay) SFX.tick(n);
      if (n >= steps || !el.isConnected) { clearInterval(timer); el.textContent = String(end); pop(el, true); }
    }, 45);
  }

  // The parts make their own sounds only on the day's first visit.
  const richDay = !window.BoohaSoundDay.heard('show:millersburg');

  // Each part comes alive the first time it is scrolled to.
  const arrived = new Set();
  const arrive = {
    week(host) {
      host.querySelectorAll('.poster.is-beaten').forEach((poster, i) => {
        setTimeout(() => { poster.classList.add('is-stamped'); if (richDay) SFX.stamp(); if (moves) poster.animate([{ transform: 'translateY(3px) rotate(1deg)' }, { transform: 'none' }], 160); }, 260 + i * 230);
      });
    },
    dawns(host) { if (richDay) SFX.roll(2, Math.min(8, host.querySelectorAll('.sun').length), 0.07); },
    records(host) { host.querySelectorAll('[data-count]').forEach((el, i) => setTimeout(() => countUp(el), i * 160)); }
  };
  const watcher = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    entries.forEach(entry => { if (entry.isIntersecting) { watcher.unobserve(entry.target); come(entry.target); } });
  }, { threshold: 0.2 }) : null;
  function come(section) {
    const name = section.dataset.part;
    if (arrived.has(name)) return;
    arrived.add(name);
    section.classList.add('is-in');
    if (arrive[name]) arrive[name](section);
  }

  /* ── The town sign: every letter is a banjo string ───────────────── */
  function sign() {
    const word = 'MILLERSBURG';
    $('sign').innerHTML = Array.from(word).map((letter, i) =>
      `<span class="letter" data-i="${i}" style="--i:${i};--tilt:${[-4, 3, -2, 4, -3, 2, -4, 3, -2, 4, -3][i]}deg"><b>${letter}</b></span>`).join('');
    let last = null;
    const touch = event => {
      const under = document.elementFromPoint(event.clientX, event.clientY);
      const letter = under && under.closest ? under.closest('.letter') : null;
      if (!letter || letter === last) return;
      last = letter;
      pop(letter.firstElementChild, true);
    };
    $('sign').addEventListener('pointerdown', event => { last = null; touch(event); });
    $('sign').addEventListener('pointermove', event => { if (event.buttons || event.pointerType === 'mouse') touch(event); });
    $('sign').addEventListener('pointerleave', () => { last = null; });
  }

  /* ── October ─────────────────────────────────────────────────────── */
  let lineAt = 0;
  function lines(now) {
    const out = [];
    const { save } = now;
    if (!now.awake) out.push(['The town is asleep right now. My notebook is not.', 'まちは いま おやすみちゅう。でも、ノートは いつでも みれるよ。']);
    else if (!now.open) out.push(['The road is closed for now. But hey, you can always read my notebook.', 'みちは まだ しまってる。でも、ノートは いつでも みていいよ。']);
    else if (now.boss) out.push(['We cleared the whole town. Not bad. Not bad at all.', 'まち、ぜんぶ クリア。やるじゃん。']);
    else if (now.left === 0) out.push(['All six are gone. So who is that by the welcome sign?', '6たい ぜんぶ たおした。…で、かんばんの そばに いるの、だれ？']);
    else if (now.left < now.layout.length) out.push([`${now.left} more scarecrow${now.left === 1 ? '' : 's'}. They are still staring at me.`, `あと ${now.left}たい。まだ こっち みてるんだけど。`]);
    else out.push(['Six new scarecrows this week. Great. Just great.', 'こんしゅうも あたらしい かかしが 6たい。はあ、さいこう。']);
    if (save.perfects) out.push(['Ten out of ten? Okay, show-off.', '10もん ぜんぶ せいかい？ はいはい、すごい すごい。']);
    if (save.dawns) out.push(['Every sunrise in here is one we earned.', 'ここの あさひは、ぜんぶ ふたりで かちとった やつ。']);
    out.push(['Run your finger across the town sign. Go on.', 'まちの かんばんを、ゆびで なぞってみて。ほら。']);
    out.push(['If a scarecrow waves at you, do not wave back.', 'かかしが てを ふってきても、ふりかえしちゃ だめ。']);
    return out;
  }
  function say(now) {
    const all = lines(now);
    const [en, ja] = all[lineAt % all.length];
    $('october-says').innerHTML = `<span class="say-en">${en.split(' ').map((w, i) => `<span style="--i:${i}">${esc(w)}</span>`).join(' ')}</span>${jp(ja)}`;
  }

  /* ── This week ───────────────────────────────────────────────────── */
  function poster(kind, state, where, boss) {
    const p = POSTERS[kind];
    const name = boss ? 'The field boss' : p.name;
    const label = { beaten: 'Beaten', out: 'Still out there', locked: 'Hiding', waiting: 'By the welcome sign!' }[state];
    return `<button type="button" class="poster is-${state}${boss ? ' is-boss' : ''}${arrived.has('week') && state === 'beaten' ? ' is-stamped' : ''}" data-kind="${kind}" data-state="${state}"${boss ? ' data-boss="1"' : ''} aria-label="${esc(`${name}. ${label}.`)}">
      <span class="poster-wanted">WANTED</span>
      <span class="poster-photo"><img src="${esc(R.ART.portrait(kind))}" alt="" width="384" height="384" loading="lazy" decoding="async"></span>
      <span class="poster-name">${esc(name)}</span>
      <span class="poster-crime">${esc(boss ? 'For being way too big' : p.crime)}${jp(boss ? 'でかすぎる つみ' : p.crimeJp)}</span>
      <span class="poster-where">${esc(where[0])}<span class="jp" lang="ja"> · ${esc(where[1])}</span></span>
      ${state === 'beaten' ? '<span class="poster-stamp" aria-hidden="true">BEATEN</span>' : ''}
    </button>`;
  }
  function renderWeek(now) {
    const host = $('week');
    if (!now.awake) {
      $('week-count').textContent = '';
      host.innerHTML = `<p class="scrawl wide">Nobody is wanted this month. The scarecrows come back in winter.${jp('こんげつは だれも いないよ。かかしは ふゆに もどってくる。')}</p>`;
      $('week-tip').textContent = '';
      return;
    }
    const total = now.layout.length + 1;
    $('week-count').innerHTML = `${now.layout.length - now.left + (now.boss ? 1 : 0)}<small> / ${total}</small>`;
    host.innerHTML = now.layout.map(spot =>
      poster(spot.kind, now.cleared.includes(spot.room) ? 'beaten' : 'out', AREAS[R.areaOf(spot.room)])).join('') +
      poster(R.fieldBossKind(now.weekKey), now.boss ? 'beaten' : now.left ? 'locked' : 'waiting', ['By the welcome sign', 'かんばんの そば'], true);
    $('week-tip').innerHTML = `Tap a poster. The crime is a clue.${jp('ポスターを タップしてね。つみが ヒントだよ。')}`;
  }
  function tapPoster(button) {
    const p = POSTERS[button.dataset.kind];
    const state = button.dataset.state;
    let tip = [p.tip, p.tipJp];
    if (state === 'locked') tip = ['Beat all six first. Then it comes out.', 'さきに 6たい ぜんぶ たおそう。そしたら でてくるよ。'];
    else if (state === 'beaten') tip = ['Nothing left but straw.', 'もう、わらしか のこってないよ。'];
    $('week-tip').innerHTML = `${esc(tip[0])}${jp(tip[1])}`;
    burst(button, 'straw', state === 'beaten' ? 18 : 9);
    if (moves) button.animate([0, -5, 5, -3, 2, 0].map(d => ({ transform: `rotate(${d}deg)` })), { duration: 420 });
  }

  /* ── Dawns: a sunrise for every fight survived ───────────────────── */
  const SUNS_SHOWN = 24;
  function renderDawns(now) {
    const n = now.save.dawns;
    $('dawn-count').textContent = String(n);
    // Tens become one big sun, so a long winter still fits on the page.
    const tens = n > SUNS_SHOWN ? Math.floor(n / 10) : 0;
    const ones = Math.min(SUNS_SHOWN, n - tens * 10);
    const bigs = Math.min(12, tens);
    const suns = [...Array(bigs).fill(true), ...Array(ones).fill(false)];
    $('dawns').innerHTML = suns.length
      ? suns.map((big, i) => `<button type="button" class="sun${big ? ' is-ten' : ''}" style="--i:${i}" data-i="${i}" aria-label="${big ? 'Ten sunrises' : 'A sunrise'}"><span></span>${big ? '<b>10</b>' : ''}</button>`).join('')
      : `<p class="scrawl wide">No sunrises yet. Last until dawn and I will draw one here.${jp('まだ あさひは ないよ。あさまで がんばったら、ここに かくね。')}</p>`;
    $('dawn-play').hidden = suns.length < 3;
    $('dawn-ten').hidden = !bigs;
  }
  // The suns are the notes: more sunrises, a longer tune. It sounds once a
  // day; after that they still dance.
  let tuneTimer = null;
  function playSuns() {
    clearInterval(tuneTimer);
    const loud = window.BoohaSoundDay.heard('show:millersburg') && window.BoohaSoundDay.first('suns', SFX);
    const suns = Array.from($('dawns').querySelectorAll('.sun'));
    let i = 0;
    const next = () => {
      if (i >= suns.length || !suns[i].isConnected) { clearInterval(tuneTimer); return; }
      if (loud) SFX.pluck(SFX.TUNE[i % SFX.TUNE.length], 0, 0.45);
      pop(suns[i], true);
      i++;
    };
    next();
    tuneTimer = setInterval(next, 190);
  }

  /* ── The ones that got away: sentences to hear again ─────────────── */
  const AWAY_SHOWN = 4;
  const banks = {};
  let clip = null;
  let awayDrawn = '';
  let clipFreeAt = 0;
  function stopClip() {
    if (clip) { clip.onended = clip.onerror = null; clip.pause(); clip = null; clipFreeAt = Date.now() + 1500; }
    SFX.duck(false);
    document.querySelectorAll('.away.is-playing').forEach(card => card.classList.remove('is-playing'));
  }
  function loadBank(folder) {
    if (!banks[folder]) {
      banks[folder] = fetch(Q.bankUrl(folder)).then(r => { if (!r.ok) throw new Error(`${folder}: ${r.status}`); return r.json(); })
        .catch(err => { delete banks[folder]; throw err; });
    }
    return banks[folder];
  }
  async function renderAway(now) {
    const history = now.save.history;
    const ids = Object.keys(history);
    const away = ids.filter(id => history[id].misses > 0).sort((a, b) => history[b].misses - history[a].misses || (a < b ? -1 : 1));
    const caught = ids.length - away.length;
    const key = `${away.join()}|${caught}`;
    if (key === awayDrawn) return;
    awayDrawn = key;
    stopClip();
    $('away-caught').innerHTML = caught ? `<b>${caught}</b> sentence${caught === 1 ? '' : 's'} caught${jp(`つかまえた ぶん ${caught}こ`)}` : '';
    const host = $('away');
    if (!away.length) {
      host.innerHTML = `<p class="scrawl wide">${ids.length ? 'Nothing got away. Not one. Nice ears.' : 'Nothing here yet. Go and talk to a scarecrow.'}${jp(ids.length ? 'ひとつも にげられてない。いい みみ してるね。' : 'まだ なにも ないよ。かかしに はなしかけてみて。')}</p>`;
      return;
    }
    const shown = away.slice(0, AWAY_SHOWN);
    try {
      const folders = [...new Set(shown.map(id => id.slice(0, 3)))];
      const found = {};
      (await Promise.all(folders.map(loadBank))).forEach(bank => bank.questions.forEach(q => { found[q.id] = q; }));
      if (awayDrawn !== key) return;
      host.innerHTML = shown.filter(id => found[id]).map(id => `
        <article class="away" data-id="${esc(id)}">
          <button type="button" class="away-play" aria-label="Listen to the sentence"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg></button>
          <p class="away-text" aria-live="polite"><span class="away-hidden">${found[id].transcript.split(' ').map(w => `<i style="width:${Math.min(9, w.length) * 0.5 + 0.5}em"></i>`).join('')}</span></p>
          <button type="button" class="away-show">Check<span class="jp" lang="ja"> · みる</span></button>
        </article>`).join('') + (away.length > shown.length ? `<p class="scrawl">…and a few more hiding in the corn.${jp('…あと すこし、トウモロコシばたけに かくれてる。')}</p>` : '');
      host.querySelectorAll('.away').forEach(card => { card.sentence = found[card.dataset.id]; });
    } catch (err) {
      console.warn('[Notebook] sentences could not load:', err);
      awayDrawn = '';
      host.innerHTML = `<p class="scrawl wide">This page is stuck. Try again when you are online.${jp('この ページは いま ひらけないよ。ネットに つながったら、また みてね。')}</p>`;
    }
  }
  function playSentence(card) {
    // One sentence at a time, always to its end, then a short rest.
    if (clip || Date.now() < clipFreeAt) return;
    if (!SFX.isOn()) { showSentence(card); return; }
    const id = card.dataset.id;
    clip = new Audio(Q.audioUrl((window.BOOHA_MEDIA || {}).audioRoot || '', id.slice(0, 3), card.sentence.audio));
    card.classList.add('is-playing');
    SFX.duck(true);
    clip.onended = stopClip;
    const failed = () => { stopClip(); showSentence(card); };   // no sound: the words still help
    clip.onerror = failed;
    const mine = clip;
    clip.play().catch(() => { if (clip === mine) failed(); });
  }
  function showSentence(card) {
    if (card.classList.contains('is-shown')) return;
    card.classList.add('is-shown');
    card.querySelector('.away-text').innerHTML = card.sentence.transcript.split(' ').map((w, i) => `<span class="ink" style="--i:${i}">${esc(w)}</span>`).join(' ');
    card.querySelector('.away-show').hidden = true;
  }

  /* ── Medals ──────────────────────────────────────────────────────── */
  const art = file => (window.BoohaProfileArt ? window.BoohaProfileArt.url(file) : `assets/img/profile/${file}`);
  function medals() {
    try {
      const group = window.BoohaTrophies.evaluate().groups.find(g => g.id === 'millersburg');
      return group ? group.items : [];
    } catch (_) { return []; }
  }
  function renderMedals(now) {
    const list = medals();
    const fresh = list.filter(m => m.on && m.tier > (now.save.seenMedals[m.id] || 0));
    $('medal-count').innerHTML = `${list.filter(m => m.on).length}<small> / ${list.length}</small>`;
    $('medals').innerHTML = list.map(m => `
      <button type="button" class="medal${m.on ? ` on t-${m.tierName}` : ''}${fresh.includes(m) ? ' is-new' : ''}" data-id="${esc(m.id)}">
        <span class="medal-coin"><img src="${esc(art(m.img))}" alt="" width="256" height="256" loading="lazy" decoding="async"></span>
        <b>${esc(m.en)}</b><span class="jp medal-jp" lang="ja">${esc(m.jp)}</span>
        <span class="medal-pips" aria-hidden="true">${Array.from({ length: m.tiers }, (_, i) => `<i${i < m.tier ? ' class="on"' : ''}></i>`).join('')}</span>
        <span class="medal-n">${m.maxed ? 'MAX' : `${m.n} / ${m.of}`}</span>
      </button>`).join('');
    return fresh;
  }
  function medalTip(id) {
    const m = medals().find(x => x.id === id);
    if (m) $('medal-tip').innerHTML = `<b>${esc(m.en)}</b> ${esc(m.how)}${jp(m.howJp)}`;
  }
  // One celebration for everything new, once, when the medals are in view.
  function celebrate() {
    const fresh = Array.from($('medals').querySelectorAll('.is-new'));
    if (!fresh.length) return;
    const seen = {};
    medals().forEach(m => { if (m.on) seen[m.id] = m.tier; });
    fresh.forEach((el, i) => setTimeout(() => { if (!i) SFX.medal(); burst(el, 'spark', 14); pop(el, true); }, 300 + i * 620));
    // The newest medal comes off the barn door by itself, and speaks.
    const newest = medals().find(m => m.id === fresh[0].dataset.id);
    setTimeout(() => { if (!clip) window.BoohaMedalVoice.show(newest, { img: art(newest.img) }); }, 1500);
    medalTip(fresh[0].dataset.id);
    S.markMedalsSeen(seen);
  }
  arrive.medals = celebrate;

  /* ── Tallies ─────────────────────────────────────────────────────── */
  function tally(n) {
    const shown = Math.min(n, 50);
    return `<span class="tally" aria-hidden="true">${Array.from({ length: Math.ceil(shown / 5) }, (_, g) => {
      const c = Math.min(5, shown - g * 5);
      return `<svg viewBox="0 0 44 34" width="40" height="31">${Array.from({ length: Math.min(4, c) }, (_, i) => `<path d="M${7 + i * 9} ${4 + (i % 2)}q2 12-1 25"/>`).join('')}${c === 5 ? '<path d="M1 26Q22 14 42 6"/>' : ''}</svg>`;
    }).join('')}</span>`;
  }
  function renderRecords({ save }) {
    const cob = `<span class="cob" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i${i < save.bestQuiz ? ' class="on"' : ''} style="--i:${i}"></i>`).join('')}</span>`;
    const row = (en, ja, n, extra, after) => `<div class="record"><dt>${esc(en)}${jp(ja)}</dt><dd>${extra || ''}<span class="record-n"><b data-count="${n}">${arrived.has('records') ? n : 0}</b>${after || ''}</span></dd></div>`;
    $('records').innerHTML =
      row('Best quiz', 'クイズの さいこう', save.bestQuiz, cob, ' / 10') +
      row('Perfect quizzes', 'ぜんぶ せいかい', save.perfects) +
      row('Fights', 'たたかった かず', save.runs, tally(save.runs)) +
      row('Most scarecrows in one fight', '1かいで たおした かかし', save.bestKills) +
      row('Big ones beaten', 'でかい やつを たおした', save.bigOnes) +
      row('Weeks cleared', 'クリアした しゅう', save.weeksCleared) +
      row('Best weeks in a row', 'つづけて クリアした しゅう', save.bestStreak);
  }

  /* ── The whole page ──────────────────────────────────────────────── */
  function renderDoors(now) {
    const pill = $('town-status');
    const [en, ja] = now.open ? ['THE TOWN IS OPEN', 'まちは あいているよ'] : now.awake ? ['THE ROAD IS CLOSED', '9ゲームで ★を 1つずつ とると ひらくよ'] : ['THE TOWN IS ASLEEP', 'まちは おやすみちゅう'];
    pill.classList.toggle('open', now.open);
    pill.innerHTML = `<i aria-hidden="true"></i><span>${en}${jp(ja)}</span>`;
    // Back to the room only after coming from town (js/core/world-return.js).
    const back = $('back-town');
    let href = null;
    try { href = now.open && window.BoohaWorldReturn ? window.BoohaWorldReturn.returnHref('millersburg') : null; } catch (_) {}
    back.hidden = !href;
    if (href) back.href = href;
  }

  let drawn = '';
  function render() {
    const now = look();
    const key = JSON.stringify([now.save, now.weekKey, now.open, now.awake, now.cleared, now.boss]);
    if (key === drawn) return;
    const first = !drawn;
    drawn = key;
    renderDoors(now);
    say(now);
    renderWeek(now);
    renderDawns(now);
    renderAway(now);
    // The save that marks medals as seen must not wipe their celebration.
    if (first || medals().some(m => m.on && m.tier > (now.save.seenMedals[m.id] || 0))) {
      renderMedals(now);
      if (!first && arrived.has('medals')) celebrate();
    }
    renderRecords(now);
  }

  function wire() {
    const season = R.seasonalLook();
    document.body.classList.toggle('is-snowy', !!season);
    const photo = $('town-photo');
    photo.addEventListener('error', () => { if (R.roomArtFailed('room_01')) photo.src = R.ART.room('room_01'); });
    photo.src = R.ART.room('room_01');
    sign();

    const sound = $('sound-toggle');
    const showSound = () => { sound.setAttribute('aria-pressed', String(SFX.isOn())); };
    sound.addEventListener('click', () => { SFX.set(!SFX.isOn()); if (!SFX.isOn()) stopClip(); showSound(); });
    showSound();
    document.addEventListener('visibilitychange', () => { if (document.hidden) { stopClip(); clearInterval(tuneTimer); } });
    window.addEventListener('pagehide', stopClip);

    const jpToggle = $('jp-toggle');
    const root = document.documentElement;
    const showJp = () => jpToggle.setAttribute('aria-pressed', String(!root.classList.contains('jp-off')));
    jpToggle.addEventListener('click', () => {
      const off = root.classList.toggle('jp-off');
      try { localStorage.setItem('booha_utsu_jp', off ? '0' : '1'); } catch (_) {}
      showJp();
    });
    showJp();

    $('october').addEventListener('click', () => { lineAt++; say(look()); pop($('october').querySelector('img')); });
    $('week').addEventListener('click', event => { const b = event.target.closest('.poster'); if (b) tapPoster(b); });
    $('dawns').addEventListener('click', event => {
      const sun = event.target.closest('.sun');
      if (!sun) return;
      pop(sun, true);
      burst(sun, 'spark', 6);
    });
    $('dawn-play').addEventListener('click', playSuns);
    $('away').addEventListener('click', event => {
      const card = event.target.closest('.away');
      if (!card || !card.sentence) return;
      if (event.target.closest('.away-play')) playSentence(card);
      else if (event.target.closest('.away-show')) showSentence(card);
    });
    $('medals').addEventListener('click', event => {
      const m = event.target.closest('.medal');
      if (!m || window.BoohaMedalVoice.busy()) return;
      medalTip(m.dataset.id);
      const medal = medals().find(x => x.id === m.dataset.id);
      stopClip();
      window.BoohaMedalVoice.show(medal, { img: art(medal.img) });
      pop(m, true);
    });
    $('maze-link').addEventListener('click', () => { try { window.BoohaWorldReturn.clear(); } catch (_) {} });
  }

  // The day's first tap: night falls on the farm, and the sign plays along.
  function opening() {
    SFX.show(look().save.dawns);
    const letters = Array.from($('sign').querySelectorAll('.letter'));
    const wave = (at, gap) => letters.forEach((letter, i) => setTimeout(() => { pop(letter.firstElementChild, true); burst(letter, i % 2 ? 'spark' : 'straw', 5); }, at + i * gap));
    wave(200, 330);
    wave(4200, 210);
    setTimeout(() => pop($('october').querySelector('img')), 4200);
  }

  function boot() {
    window.BoohaMedalVoice.setup({ look: 'millersburg', isOn: SFX.isOn, quiet: SFX.duck });
    wire();
    render();
    window.BoohaSoundDay.opening('millersburg', SFX, opening, () => !!clip);
    document.querySelectorAll('[data-part]').forEach(part => { if (watcher) watcher.observe(part); else come(part); });
    ['booha:saved', 'booha:weeklyReset', 'booha:newWeek', 'booha:devWorldsChanged'].forEach(name => document.addEventListener(name, render));
  }
  if (window.BOOHA_READY) boot();
  else document.addEventListener('booha:ready', boot, { once: true });
})();
