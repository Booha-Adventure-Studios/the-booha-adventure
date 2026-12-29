/**
 * Shared Bonus Games renderer for the profile pages.
 *
 * Bonus games keep their weekly unlock rules and score records, but live on
 * the arcade's own profile (arcade-profile.html): one cabinet per game, with
 * its records and a PLAY button once this week's gate is open. Records are
 * permanent, so a locked cabinet still shows them. The Adventure profile only
 * has the OPEN / LOCKED sign and a link.
 */
(() => {
  'use strict';

  // Display copy for each bonus game.
  const BONUS_GAME_META = {
    booha_invaders:    { icon:'assets/invaders/bug-1.webp',                         label:'INVADERS',    jp:'ブーハー・インベーダーズ',  neon:'#b6ff4a' },
    booha_blocks:      { icon:'assets/blocks/red_block.webp',                       label:'BLOCKS',      jp:'ブーハー・ブロック',        neon:'#ff5f6d' },
    feed_booha:        { icon:'assets/feed/boo-eat.webp',                          label:'FEED BOOHA',  jp:'キャンディを あげよう',      neon:'#ffe45c' },
    booha_destruction: { icon:'assets/destruction/optimized/booha_helmet_256.webp', label:'DESTRUCTION', jp:'ブーハー・デストラクション', neon:'#3de8ff' },
    booha_dash:        { icon:'booha-dash/art/lantern.webp',                       label:'DASH',        jp:'ブーハー・ダッシュ',          neon:'#ffd27a' },
    akiya:       { icon:'assets/img/akiya/flashlight.webp',             label:'AKIYA',       jp:'くらい あきや',          neon:'#ff9fe0', name:'Akiya', wide:true },
  };

  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({
      '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
    }[ch]));
  }

  function shelfStatus(game) {
    const meta = game.shelfMeta || {};
    if (game.id !== 'akiya') return meta.status || 'Case file';
    try {
      const data = window.BoohaAdventure?.save?.load?.() || {};
      const escaped = Number(data.weekly?.worlds?.akiya?.escapes) > 0;
      return escaped ? (meta.statusCompleted || meta.status || 'Case file') : (meta.status || 'Case file');
    } catch (_) {
      return meta.status || 'Case file';
    }
  }

  // One more line of permanent records under the score.
  function recordLine(game, records) {
    const n = v => Number(v).toLocaleString('en-US');
    switch (records && game.id) {
      case 'booha_invaders': return records.wave ? `WAVE ${n(records.wave)}` : '';
      case 'booha_blocks': return records.lines ? `${n(records.lines)} LINES` : '';
      case 'feed_booha': return records.candy ? `LEVELS ${records.candy} / 30` : '';
      case 'booha_destruction': return records.stars ? `★ ${records.stars} / 90` : '';
      case 'akiya': return records.charms ? `CHARMS ${records.charms}` : '';
      default: return '';
    }
  }

  function renderGate(open) {
    const status = document.getElementById('arcade-status');
    if (status) {
      status.textContent = open ? 'OPEN!' : 'LOCKED';
      status.classList.toggle('open', open);
    }
    const note = document.getElementById('bonus-games-requirement');
    const progress = document.getElementById('arcade-progress');
    if (note) note.hidden = open;
    if (progress) {
      progress.hidden = open;
      if (!open) {
        // Three parts (js/core/week-rules.js): the bar is all of them together.
        const a = window.BoohaWeekRules ? BoohaWeekRules.arcade() : { games: 0, blitz: 0, daily: false };
        const fill = progress.querySelector('.arcade-progress-fill');
        const text = progress.querySelector('.arcade-progress-text');
        if (fill) fill.style.width = `${Math.round((a.games + a.blitz + (a.daily ? 1 : 0)) / 13 * 100)}%`;
        if (text) text.textContent = `★★ ${a.games} / 9 · Blitz ${a.blitz} / 3 · デイリーチェック ${a.daily ? '✓' : 'まだ'}`;
      }
    }
  }

  function gateOpen() {
    try { return BoohaAdventure.registry.getBonusGames().some(game => BoohaAdventure.unlocks.isBonusGameUnlocked(game.id)); } catch (_) { return false; }
  }

  function render(host = document.getElementById('games-grid')) {
    const R = window.BoohaAdventure && BoohaAdventure.registry;
    const S = window.BoohaAdventure && BoohaAdventure.scores;
    const U = window.BoohaAdventure && BoohaAdventure.unlocks;
    if (!host || !R || !S || !U) return false;

    host.textContent = '';
    let anyOpen = false;
    let records = null;
    try { records = window.BoohaTrophies.arcadeRecords(BoohaAdventure.save.load()); } catch (_) {}
    R.getBonusGames().forEach(game => {
      const meta = BONUS_GAME_META[game.id] || { label: game.name, jp: '', neon: '#3de8ff' };
      const unlocked = U.isBonusGameUnlocked(game.id);
      if (unlocked) anyOpen = true;
      const entry = S.getEntry(game.saveId);
      const played = entry.attempts > 0;
      const name = meta.name || game.name;
      const record = recordLine(game, records);
      const scoreText = game.shelfMeta?.showScore === false
        ? (unlocked ? shelfStatus(game).replace('CASE FILE', 'CASE') : played ? game.shelfMeta.statusCompleted : game.shelfMeta.status)
        : played ? `HI ${entry.highScore.toLocaleString()}` : 'HI ---';
      const cab = document.createElement(unlocked ? 'a' : 'div');
      cab.className = `arcade-cab${unlocked ? ' unlocked' : ' locked'}${meta.wide ? ' wide' : ''}`;
      cab.style.setProperty('--neon', meta.neon);
      if (unlocked) cab.href = game.file;
      cab.setAttribute('aria-label', `${name}: ${unlocked ? scoreText + ', play' : (played ? scoreText : 'no score yet') + ', locked this week'}`);
      cab.innerHTML = `
        <span class="arcade-marquee">${escapeHTML(meta.label)}</span>
        <span class="arcade-screen"><img src="${escapeHTML(meta.icon || '')}" alt="" loading="lazy" decoding="async"></span>
        <span class="arcade-jp">${escapeHTML(meta.jp)}</span>
        <span class="arcade-foot">
          <span class="arcade-score">${escapeHTML(scoreText)}</span>
          ${record ? `<span class="arcade-record">${escapeHTML(record)}</span>` : ''}
          <span class="arcade-play">${unlocked ? 'PLAY ▶' : 'CLOSED<span class="jp" lang="ja"> · おやすみ</span>'}</span>
        </span>`;
      host.appendChild(cab);
    });
    renderGate(anyOpen);
    return true;
  }

  function boot() {
    const shelf = !!document.getElementById('games-grid');
    if (!shelf && !document.getElementById('arcade-status')) return;
    const draw = () => (shelf ? render() : renderGate(gateOpen()));
    draw();
    ['booha:saved', 'booha:weeklyReset', 'booha:newWeek'].forEach(name => document.addEventListener(name, draw));
  }

  window.BoohaBonusGames = Object.freeze({ render, boot, META: BONUS_GAME_META });
  if (window.BOOHA_READY) boot();
  else document.addEventListener('booha:ready', boot, { once: true });
})();
