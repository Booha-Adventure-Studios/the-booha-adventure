/**
 * adventure-game.js
 * The Booha Adventure — Adventure profile ("candy moon arcade").
 *
 * Mounts (adventure-profile.html):
 *   #adv-title        "<NAME>の ぼうけん"
 *   #adv-score        collection ring: wanderers + skins + arcade records
 *   #adv-closet       seasonal skin closet
 *   #adv-collectibles forgotten things cabinet
 *   #adv-travelers    Nuppi and seasonal travelers the player has tapped
 *
 * Skins: only this week's skin can be worn (after the Blitz triple), so past
 * skins show as collected trophies. A weekly skin from a past week that the
 * player did not earn is not shown at all: no locked slots, no gaps, and it
 * never counts toward the totals. This week's skin and future "coming soon"
 * skins stay visible.
 */
const BoohaAdventureGame = (() => {
  'use strict';

  const BLITZ_TYPES = ['vocab', 'sentences', 'questions'];
  const SEASON_STYLE = {
    halloween: { jp: 'ハロウィン', cls: 'halloween' },
    christmas: { jp: 'クリスマス', cls: 'christmas' },
    winter: { jp: 'ふゆ', cls: 'winter' },
  };
  const TRAVELERS = [
    { id: 'nuppi', name: 'Nuppi', img: 'assets/img/wanderers/nuppi-1.webp', note: 'いつも たびしてる', always: true },
    { id: 'barba', name: 'Barba', img: 'assets/img/wanderers/barba.webp', seasonId: 'halloween-2026', note: 'ハロウィン 2026' },
    { id: 'grubb', name: 'Grubb', img: 'assets/skins/grubb_booha/karasuki-knit.webp', seasonId: 'christmas-2026', note: 'クリスマス 2026' },
    { id: 'marshy', name: 'Marshy', img: 'assets/skins/marshy_booha/karasuki.webp', seasonId: 'japan-winter-2027', note: 'ふゆ 2027' },
  ];

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function isObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  function fallback(host, label, error) {
    console.error(`[AdventureGame] ${label} failed:`, error);
    if (host) host.innerHTML = `<div class="adv-fallback" role="status"><strong>${esc(label)} is temporarily unavailable.</strong><small>Try refreshing this page.</small></div>`;
  }

  function todayKey() {
    try { return window.CALENDAR && CALENDAR.getTodayKey ? CALENDAR.getTodayKey() : new Date().toISOString().slice(0, 10); } catch (_) { return ''; }
  }

  function weekKey() {
    try {
      const cw = CALENDAR.getCurrentCurriculumWeek();
      return { key: CALENDAR.getCurriculumWeekOccurrenceKey ? CALENDAR.getCurriculumWeekOccurrenceKey(cw) : cw.occurrenceKey, start: cw.weekStart };
    } catch (_) {
      return { key: '', start: '' };
    }
  }

  function shortDate(key) {
    const m = String(key || '').match(/^\d{4}-(\d{2})-(\d{2})/);
    return m ? `${Number(m[1])}/${Number(m[2])}` : '';
  }

  /** Blitz clears this week in the best curriculum (for the weekly skin). */
  function blitzCount(data) {
    const blitz = data && data.meta && data.meta.blitz;
    const wk = weekKey().key;
    if (!isObject(blitz) || !wk || blitz.weeklyKey !== wk || !isObject(blitz.weekly)) return 0;
    let best = 0;
    ['pb', 'br', 'bc'].forEach(curr => {
      best = Math.max(best, BLITZ_TYPES.filter(type => !!(blitz.weekly[type] && blitz.weekly[type][curr])).length);
    });
    return best;
  }

  // The closet rule lives in BoohaSkins.closetStates, shared with the Blitz
  // Records collection so both screens always show the same skins.
  function skinStates(data) {
    const S = window.BoohaSkins;
    return S.closetStates(S, { today: todayKey(), weekStart: weekKey().start });
  }

  /* ── renderers ──────────────────────────────────────────────── */

  function renderTitle() {
    const el = document.getElementById('adv-title');
    if (!el) return;
    let name = '';
    try { name = (localStorage.getItem('booha_first_name') || '').trim().slice(0, 12).toUpperCase(); } catch (_) {}
    const who = name ? `${name}の` : 'ぼくの';
    // On a phone the title takes two lines, and it may only break at the space
    // (word-break: keep-all). A long name shrinks just enough to stay in one piece.
    if (el.style && el.parentElement) {
      el.style.fontSize = '';
      el.style.whiteSpace = 'nowrap';
      el.textContent = who;
      const room = el.parentElement.clientWidth, wide = el.getBoundingClientRect().width;
      if (room && wide > room) el.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(el).fontSize) * room / wide * 0.98)}px`;
      el.style.whiteSpace = '';
    }
    el.textContent = `${who} ぼうけん`;
  }

  function renderScore(data, closet) {
    const host = document.getElementById('adv-score');
    if (!host) return;
    const source = window.KARASUKI_WANDERER_DATA || {};
    const wanderers = isObject(data.collection) && isObject(data.collection.wanderers) ? data.collection.wanderers : {};
    const total = Object.keys(source).length;
    const found = Object.keys(source).filter(name => wanderers[source[name].id]).length;
    const skinsAll = closet.reduce((n, c) => n + c.skins.length, 0);
    const skinsGot = closet.reduce((n, c) => n + c.skins.filter(s => s.collected).length, 0);
    let arcadeAll = 0;
    let arcadePlayed = 0;
    try {
      const R = BoohaAdventure.registry;
      const S = BoohaAdventure.scores;
      R.getBonusGames().forEach(g => {
        arcadeAll++;
        if (S.getEntry(g.saveId).attempts > 0) arcadePlayed++;
      });
    } catch (_) {}
    const all = total + skinsAll + arcadeAll;
    const pct = all ? Math.round((found + skinsGot + arcadePlayed) / all * 100) : 0;
    host.innerHTML = `
      <div class="adv-ring" style="--pct:${pct}%">
        <div class="adv-ring-inner"><b>${pct}%</b><span>コレクション</span></div>
      </div>
      <div class="adv-score-rows">
        <a class="adv-score-row lime" href="#atlas"><span>たびびと</span><b>${found}/${total}</b></a>
        <a class="adv-score-row pink" href="#closet"><span>スキン</span><b>${skinsGot}/${skinsAll}</b></a>
        <a class="adv-score-row cyan" href="#arcade"><span>アーケード きろく</span><b>${arcadePlayed}/${arcadeAll}</b></a>
      </div>`;
  }

  const TAG = {
    wearing: 'きている！',
    wearable: 'きる',
    owned: 'ゲット！',
    soon: '',
  };

  // First visit to the closet: explain the weekly rule once. It only talks
  // about what the player can still earn, never about weeks they missed.
  const CLOSET_INTRO_KEY = 'booha_closet_intro_v1';
  function closetIntroSeen() {
    try { return localStorage.getItem(CLOSET_INTRO_KEY) === '1'; } catch (_) { return true; }
  }

  function renderCloset(data, closet) {
    const host = document.getElementById('adv-closet');
    if (!host) return;
    const blitz = blitzCount(data);
    const got = closet.reduce((n, c) => n + c.skins.filter(s => s.collected).length, 0);
    const all = closet.reduce((n, c) => n + c.skins.length, 0);
    const NOW_FIRST = { wearing: 0, wearable: 0, thisweek: 0 };
    const shelves = closet.map(({ season, started, skins: allSkins, mascot }) => {
      // This week's skin (the one a student can still get) leads its shelf.
      const skins = allSkins.slice().sort((a, b) => (a.state in NOW_FIRST ? 0 : 1) - (b.state in NOW_FIRST ? 0 : 1));
      const mascotSrc = mascot && mascot.assets ? mascot.assets.static : '';
      // A started season with nothing left to show (every past skin missed,
      // nothing this week or ahead) gets no shelf at all.
      if (started && !skins.length) return '';
      const style = SEASON_STYLE[season.themeId] || { jp: season.name, cls: 'other' };
      const year = String(season.startDate || '').slice(0, 4);
      if (!started) {
        return `
          <div class="closet-shelf soon ${style.cls}">
            <div class="closet-head"><span>${esc(style.jp)} ${esc(year)}</span><b>${esc(shortDate(season.startDate))} から！</b></div>
            <div class="closet-preview">
              ${mascot ? `<img class="closet-mascot" src="${esc(mascot.assets.static)}" alt="${esc(mascot.name)}" width="70" height="70" loading="lazy" decoding="async">` : ''}
              <div><p>${mascot ? `${esc(mascot.name)} が やってくる！ ` : ''}あたらしい スキン ${skins.length}こ</p>
              <div class="closet-silhouettes">${skins.map(s => `<img src="${esc(s.src)}" alt="" width="26" height="26" loading="lazy" decoding="async" data-fallback="${esc(mascotSrc)}">`).join('')}</div></div>
            </div>
          </div>`;
      }
      return `
        <div class="closet-shelf ${style.cls}">
          <div class="closet-head"><span>${esc(style.jp)} ${esc(year)}</span><b>${skins.filter(s => s.collected).length} / ${skins.length}</b></div>
          <span class="closet-rail" aria-hidden="true"></span>
          <div class="closet-grid">
            ${skins.map(s => {
              const label = s.state === 'thisweek' ? `Blitz ${blitz}/3` : s.state === 'soon' ? (s.date ? `${shortDate(s.date)}〜` : 'まだ') : TAG[s.state];
              const action = s.state === 'wearable'
                ? `<button type="button" class="closet-tag wearable" data-equip="${esc(s.id)}">きる</button>`
                : `<span class="closet-tag ${s.state}">${esc(label)}</span>`;
              return `
              <div class="closet-skin ${s.state}${s.state in NOW_FIRST ? ' now' : ''}">
                <span class="closet-hanger" aria-hidden="true"></span>
                ${s.state === 'thisweek' ? '<span class="closet-now-tag">こんしゅう！</span>' : ''}
                <img src="${esc(s.src)}" alt="${esc(s.name)} Booha${s.collected ? '' : ' (not collected)'}" width="72" height="72" loading="lazy" decoding="async" data-fallback="${esc(mascotSrc)}">
                <span class="closet-name">${esc(s.name)}</span>
                ${action}
              </div>`;
            }).join('')}
          </div>
        </div>`;
    }).join('');
    host.innerHTML = `
      <div class="adv-head">
        <div><h2>ワードローブ</h2><span class="adv-kicker pink">SKIN CLOSET</span></div>
        <b class="adv-head-num pink">${got}/${all}</b>
      </div>
      ${closetIntroSeen() ? '' : `<div class="closet-intro" role="note">
        <b>スキンは 1しゅうかんに 1つ！</b>
        <p>こんしゅうの スキンは Blitz を 3つ クリアすると ゲットできるよ。ゲットした スキンは ずっと ここに のこるよ！</p>
        <button type="button" class="closet-intro-ok" data-closet-intro>わかった！</button>
      </div>`}
      <p class="adv-note"${closetIntroSeen() ? '' : ' hidden'}>こんしゅうの スキンは Blitz を 3つ クリアすると きられるよ。ゲットした スキンは ずっと ここに のこるよ！</p>
      ${shelves || '<p class="adv-note">スキンは まだ ないよ。</p>'}`;
    // Art for later skins may not exist yet. Show the season mascot as a
    // dashed "coming soon" silhouette instead; if that fails too, a "?".
    host.querySelectorAll('.closet-shelf img').forEach(img => {
      function toQuestion() {
        const q = document.createElement('span');
        q.className = img.classList.contains('closet-mascot') ? 'closet-q mascot' : 'closet-q';
        q.textContent = '?';
        q.setAttribute('aria-hidden', 'true');
        img.replaceWith(q);
      }
      img.addEventListener('error', function onError() {
        const fb = img.getAttribute('data-fallback');
        if (fb && img.getAttribute('src') !== fb) {
          img.classList.add('closet-ph');
          const skin = img.closest('.closet-skin');
          if (skin) skin.classList.add('placeholder');
          img.setAttribute('src', fb);
          return;
        }
        img.removeEventListener('error', onError);
        toQuestion();
      });
    });
    const introOk = host.querySelector('[data-closet-intro]');
    if (introOk) introOk.addEventListener('click', () => {
      try { localStorage.setItem(CLOSET_INTRO_KEY, '1'); } catch (_) {}
      const card = introOk.closest('.closet-intro');
      if (card) card.remove();
      const note = host.querySelector('.adv-note[hidden]');
      if (note) note.hidden = false;
    });
    host.querySelectorAll('[data-equip]').forEach(btn => {
      btn.addEventListener('click', () => {
        try {
          if (window.BoohaSkins && BoohaSkins.equip(btn.getAttribute('data-equip'))) { render(); dressed(host); }
        } catch (e) { console.warn('[AdventureGame] equip failed:', e); }
      });
    });
  }

  function renderTravelers() {
    const host = document.getElementById('adv-travelers');
    if (!host) return;
    const met = window.BoohaTravelers ? BoohaTravelers.all() : {};
    let season = null;
    try { season = window.BoohaSkins && BoohaSkins.seasonIdForDate ? BoohaSkins.seasonIdForDate() : null; } catch (_) {}
    const cards = TRAVELERS.filter(t => t.always || met[t.id] || t.seasonId === season).map(t => {
      const rec = met[t.id];
      if (!rec) return `<div class="adv-traveler unknown"><span class="adv-q" aria-hidden="true">?</span><b>???</b><span>${esc(t.always ? 'からすき や むえんば で' : t.note)}</span></div>`;
      return `<div class="adv-traveler ${t.always ? 'always' : 'seasonal'}"><img src="${esc(t.img)}" alt="${esc(t.name)}" width="70" height="70" loading="lazy" decoding="async"><b>${esc(t.name)}</b><span>${esc(t.note)} · ×${Number(rec.visits) || 1}</span></div>`;
    });
    cards.push('<div class="adv-traveler unknown"><span class="adv-q" aria-hidden="true">?</span><b>???</b><span>つぎの きせつに…</span></div>');
    host.innerHTML = `
      <div class="adv-head"><div><h2>たびの なかま</h2><span class="adv-kicker cyan">TRAVELERS · SEASONAL GUESTS</span></div></div>
      <div class="adv-traveler-row">${cards.join('')}</div>`;
  }

  // Oddities cabinet: only what the student owns. No ??? slots and no total,
  // so the pool can grow without creating gaps. The special shelf stays
  // hidden until the first special find. Duplicates show as ×2.
  function renderCollectibles() {
    const host = document.getElementById('adv-collectibles');
    if (!host) return;
    const system = window.BoohaCollectibleSystem;
    const owned = (system && system.getAll ? system.getAll() : []).filter(item => item.found);
    const newest = owned.reduce((best, item) => (!best || (item.foundAt || 0) > (best.foundAt || 0) ? item : best), null);
    const card = item => {
      const special = item.pool === 'special';
      const copies = Number(item.copies) > 1 ? `<span class="collectible-copies">×${Number(item.copies)}</span>` : '';
      return `<article class="collectible-card found${special ? ' special' : ''}${newest && item.id === newest.id ? ' newest' : ''}" data-oddity-card="${esc(item.id)}">
        <button type="button" class="collectible-art" data-oddity="${esc(item.id)}" aria-label="Look closer · よく みる: ${esc(item.name)}"><img src="${esc(item.asset)}" alt="${esc(item.name)}" width="160" height="112" loading="lazy" decoding="async">${copies}<span class="collectible-zoom" aria-hidden="true">⤢</span></button>
        ${special ? '<span class="collectible-badge special">SPECIAL</span>' : ''}
        <b class="collectible-name">${esc(item.name)}</b>
        ${item.nameJp ? `<span class="collectible-name-jp">${esc(item.nameJp)}</span>` : ''}
        <span class="collectible-material">${esc(item.material)}${item.materialJp ? ` · ${esc(item.materialJp)}` : ''}</span>
        <span class="collectible-copy">${esc(item.collection)}</span>
        ${item.collectionJp ? `<span class="collectible-copy jp">${esc(item.collectionJp)}</span>` : ''}
        ${item.storyHook ? `<details class="collectible-secret"><summary>✦ ひみつ · A secret</summary><p>${esc(item.storyHook)}</p>${item.storyHookJp ? `<p class="jp">${esc(item.storyHookJp)}</p>` : ''}</details>` : ''}
      </article>`;
    };
    const standard = owned.filter(item => item.pool !== 'special');
    const special = owned.filter(item => item.pool === 'special');
    const shelves = [
      standard.length ? `<div class="collectible-grid" aria-live="polite">${standard.map(card).join('')}</div>` : '',
      special.length ? `<h3 class="collectible-shelf-title">SPECIAL · とくべつ</h3><div class="collectible-grid special-shelf">${special.map(card).join('')}</div>` : '',
    ].join('');
    host.innerHTML = `
      <div class="adv-head">
        <div class="collectible-head"><img class="collectible-keeper" src="assets/img/oddities/ambrose-book-glasses.webp" alt="Ambrose" width="40" height="60"><div><h2 id="oddities-title">ふしぎな もの</h2><span class="adv-kicker cyan">ODDITIES CABINET · Forgotten Things</span></div></div>
        <b class="adv-head-num cyan">${owned.length}</b>
      </div>
      ${owned.length
        ? `<p class="collectible-note">${owned.length} found · ${owned.length}こ みつけた</p>${shelves}`
        : '<p class="adv-note">The cabinet is waiting for its first strange thing. · まだ なにも ないよ。からすきで ふしぎな ものを さがそう。</p>'}`;
    // Arriving from a Karasuki find: go to the cabinet and light up the newest.
    const hash = typeof location !== 'undefined' ? location.hash : '';
    if (hash === '#adv-collectibles' && !renderCollectibles.arrived && newest) {
      renderCollectibles.arrived = true;
      setTimeout(() => {
        const el = Array.from(host.querySelectorAll('[data-oddity-card]')).find(c => c.dataset.oddityCard === newest.id) || host;
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        if (el.classList) el.classList.add('arrived');
      }, 350);
    }
  }

  /* New clothes: a burst of stars every time. The sparkle sound is a treat for
     the day's first change only (js/ui/sound-day.js), so swapping back and
     forth stays quiet in class. */
  function dressed(host) {
    const day = window.BoohaSoundDay, taps = window.BoohaTapSfx, sound = window.HomeShowsSFX;
    if (day && taps && sound && sound.isOn() && !sound.showing() && !day.heard('skin') && taps.play('equip')) day.mark('skin');
    const button = host.querySelector('.closet-tag.wearing') || host;
    if (!button.animate || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    const box = button.getBoundingClientRect();
    button.animate([{ transform: 'none' }, { transform: 'scale(1.06) rotate(-1deg)' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
    for (let i = 0; i < 14; i++) {
      const star = document.createElement('i'), turn = i / 14 * Math.PI * 2, far = 60 + (i % 3) * 26;
      star.textContent = '★✦♥'[i % 3];
      star.setAttribute('aria-hidden', 'true');
      star.style.cssText = `position:fixed;z-index:9999;pointer-events:none;font-style:normal;font-size:20px;color:${['#ffd77a', '#ff9ecb', '#8fe3ff'][i % 3]};left:${box.left + box.width / 2}px;top:${box.top + box.height / 2}px`;
      document.body.appendChild(star);
      star.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 1 }, { transform: `translate(${Math.cos(turn) * far}px,${Math.sin(turn) * far}px) rotate(${far * 2}deg) scale(1.2)`, opacity: 0 }], { duration: 800 + (i % 4) * 90, easing: 'ease-out' }).onfinish = () => star.remove();
    }
  }

  /* Look closer: an oddity opens big, with everything about it, so it can be
     admired and read. Tap the picture in the cabinet; close with ✕, the
     backdrop or Escape. */
  let lookEl = null, lookReturn = null;

  function closeOddityLook() {
    if (!lookEl || lookEl.hidden) return;
    lookEl.classList.remove('open');
    setTimeout(() => { lookEl.hidden = true; }, 220);
    document.documentElement.classList.remove('oddity-look-on');
    if (lookReturn && lookReturn.focus) lookReturn.focus({ preventScroll: true });
  }
  function openOddityLook(id, from) {
    const system = window.BoohaCollectibleSystem;
    const item = (system && system.getAll ? system.getAll() : []).find(x => x.id === id && x.found);
    if (!item) return;
    if (!lookEl) {
      lookEl = document.createElement('div');
      lookEl.className = 'oddity-look';
      lookEl.hidden = true;
      lookEl.setAttribute('role', 'dialog');
      lookEl.setAttribute('aria-modal', 'true');
      lookEl.setAttribute('aria-labelledby', 'oddity-look-name');
      document.body.appendChild(lookEl);
      lookEl.addEventListener('click', event => { if (event.target === lookEl || event.target.closest('[data-look-close]')) closeOddityLook(); });
      document.addEventListener('keydown', event => { if (event.key === 'Escape') closeOddityLook(); });
    }
    const special = item.pool === 'special';
    const copies = Number(item.copies) > 1 ? `<span class="oddity-look-copies">×${Number(item.copies)}</span>` : '';
    lookEl.innerHTML = `
      <article class="oddity-look-card${special ? ' special' : ''}">
        <button type="button" class="oddity-look-close" data-look-close aria-label="Close / とじる">✕</button>
        <div class="oddity-look-art"><img src="${esc(item.asset)}" alt="${esc(item.name)}">${copies}</div>
        ${special ? '<span class="collectible-badge special">SPECIAL · とくべつ</span>' : ''}
        <h3 id="oddity-look-name">${esc(item.name)}</h3>
        ${item.nameJp ? `<p class="oddity-look-jp-name">${esc(item.nameJp)}</p>` : ''}
        <p class="oddity-look-material">${esc(item.material)}${item.materialJp ? ` · ${esc(item.materialJp)}` : ''}</p>
        <p class="oddity-look-copy">${esc(item.collection)}</p>
        ${item.collectionJp ? `<p class="oddity-look-copy jp">${esc(item.collectionJp)}</p>` : ''}
        ${item.storyHook ? `<details class="collectible-secret oddity-look-secret"><summary>✦ ひみつ · A secret</summary><p>${esc(item.storyHook)}</p>${item.storyHookJp ? `<p class="jp">${esc(item.storyHookJp)}</p>` : ''}</details>` : ''}
        <button type="button" class="oddity-look-done" data-look-close>Close · とじる</button>
      </article>`;
    lookReturn = from || null;
    lookEl.hidden = false;
    document.documentElement.classList.add('oddity-look-on');
    requestAnimationFrame(() => { lookEl.classList.add('open'); const c = lookEl.querySelector('.oddity-look-close'); if (c) c.focus({ preventScroll: true }); });
  }
  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('click', event => {
    const b = event.target.closest && event.target.closest('[data-oddity]');
    if (b) openOddityLook(b.dataset.oddity, b);
  });

  function render() {
    renderTitle();
    let data = {};
    try { data = BoohaAdventure.save.load() || {}; } catch (_) {}
    let closet = [];
    try { closet = window.BoohaSkins ? skinStates(data) : []; } catch (e) { console.warn('[AdventureGame] skins unavailable:', e); }
    [
      [() => renderScore(data, closet), 'adv-score', 'Collection score'],
      [() => renderCloset(data, closet), 'adv-closet', 'Skin closet'],
      [renderCollectibles, 'adv-collectibles', 'Oddities cabinet'],
      [renderTravelers, 'adv-travelers', 'Travelers'],
    ].forEach(([fn, id, label]) => {
      try { fn(); } catch (error) { fallback(document.getElementById(id), label, error); }
    });
  }

  if (window.BOOHA_READY) render();
  else document.addEventListener('booha:ready', render, { once: true });
  document.addEventListener('booha:saved', render);
  document.addEventListener('booha:collectibleFound', render);
  document.addEventListener('booha:weeklyReset', render);
  // The title fits itself to the screen, and again once its own lettering has loaded.
  if (window.addEventListener) window.addEventListener('resize', renderTitle);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(renderTitle);

  return { render, _test: { skinStates, blitzCount } };
})();

window.BoohaAdventureGame = BoohaAdventureGame;
