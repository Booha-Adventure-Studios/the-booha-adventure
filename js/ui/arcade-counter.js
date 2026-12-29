/* ============================================================
   The prize counter: the arcade's profile
   js/ui/arcade-counter.js   (arcade-profile.html)

   Booha keeps shop behind a glass counter. On its shelves are the arcade's
   seven permanent medals (js/core/trophy-case.js), a claw machine picks the
   next challenge, and the six machines show their best scores
   (js/ui/bonus-games.js).

   The page and its records are open in any week. Only playing waits for the
   arcade to open (js/core/week-rules.js). The one thing saved here is which
   medals have been celebrated: pageState.arcade_counter.seen.
   Sounds: js/ui/arcade-counter-sfx.js.
   ============================================================ */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const SFX = window.ArcadeCounterSFX;
  const calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const moves = !calm && typeof Element.prototype.animate === 'function';
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const jp = text => `<span class="jp-line jp" lang="ja">${esc(text)}</span>`;
  const art = file => (window.BoohaProfileArt ? window.BoohaProfileArt.url(file) : `assets/img/profile/${file}`);
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const NEON = ['#ff5fc8', '#ffe45c', '#3de8ff', '#b6ff4a', '#ff9a3c', '#c58bff'];

  // The next step for each medal: what the claw hands out.
  const NEXT = {
    'arcade:invaders': { game: 'booha_invaders', en: n => `Reach wave ${n} in Invaders!`, jp: n => `インベーダーズで ウェーブ ${n}まで いこう！` },
    'arcade:blocks': { game: 'booha_blocks', en: (n, left) => `Clear ${left} more line${left === 1 ? '' : 's'} in Blocks!`, jp: (n, left) => `ブロックで あと ${left}れつ けそう！` },
    'arcade:feed': { game: 'feed_booha', en: (n, left) => `Clear ${left} more level${left === 1 ? '' : 's'} in Feed Booha!`, jp: (n, left) => `キャンディを あげようで あと ${left}レベル！` },
    'arcade:destruction': { game: 'booha_destruction', en: (n, left) => `Find ${left} more star${left === 1 ? '' : 's'} in Destruction!`, jp: (n, left) => `デストラクションで ★を あと ${left}こ！` },
    'arcade:dash': { game: 'booha_dash', en: n => `Score ${n.toLocaleString('en-US')} in Dash!`, jp: n => `ダッシュで ${n}てん とろう！` },
    'arcade:akiya': { game: 'akiya', en: () => 'Bring a new charm out of the Akiya!', jp: () => 'あきやから あたらしい おまもりを もちかえろう！' },
    'arcade:explorer': { game: '', en: () => 'Finish a game on a machine you have never beaten!', jp: () => 'まだ クリアしていない ゲームを さいごまで あそぼう！' }
  };

  const load = () => { try { return window.BoohaSaveFile.load() || {}; } catch (_) { return {}; } };
  function medals() {
    try { return window.BoohaTrophies.evaluate().groups.find(g => g.id === 'arcade').items; } catch (_) { return []; }
  }
  function look() {
    const save = load();
    const counter = save.pageState && save.pageState.arcade_counter;
    const isOpen = id => { try { return window.BoohaUnlockSystem.isBonusGameUnlocked(id); } catch (_) { return false; } };
    return {
      list: medals(),
      seen: counter && counter.seen && typeof counter.seen === 'object' ? counter.seen : {},
      open: isOpen('booha_invaders'), isOpen,
      records: window.BoohaTrophies.arcadeRecords(save)
    };
  }

  /* ── Little pieces of light ──────────────────────────────────────── */
  function burst(el, count) {
    if (!moves || !el) return;
    const box = el.getBoundingClientRect();
    for (let i = 0; i < count; i++) {
      const bit = document.createElement('i');
      const angle = Math.random() * Math.PI * 2, far = 50 + Math.random() * 90;
      bit.className = 'bit';
      bit.style.cssText = `left:${box.left + box.width / 2}px;top:${box.top + box.height / 2}px;background:${pick(NEON)}`;
      $('bits').append(bit);
      bit.animate([
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
        { transform: `translate(${Math.cos(angle) * far}px,${Math.sin(angle) * far + 50}px) rotate(${angle * 200}deg) scale(.3)`, opacity: 0 }
      ], { duration: 650 + Math.random() * 450, easing: 'cubic-bezier(.15,.7,.4,1)' }).onfinish = () => bit.remove();
    }
  }
  function squash(el) {
    if (moves && el) el.animate([{ transform: 'none' }, { transform: 'scale(1.12,.86)' }, { transform: 'scale(.92,1.12)' }, { transform: 'none' }], { duration: 380, easing: 'ease-out' });
  }

  /* ── The sign ────────────────────────────────────────────────────── */
  function sign() {
    $('sign').innerHTML = Array.from('ARCADE').map((ch, i) => `<button type="button" class="tube" tabindex="-1" data-i="${i}" style="--c:${NEON[i]};--i:${i}">${ch}</button>`).join('');
    $('sign').addEventListener('click', event => {
      const tube = event.target.closest('.tube');
      if (!tube) return;
      squash(tube);
      burst(tube, 7);
    });
  }

  /* ── Booha, the shopkeeper ───────────────────────────────────────── */
  let lineAt = 0;
  function lines(now) {
    const got = now.list.filter(m => m.on).length;
    const out = [];
    if (now.list.length && now.list.every(m => m.maxed)) out.push(['You took every prize. My shelves are so shiny!', 'ぜんぶ とっちゃった！ たなが ぴっかぴか！']);
    out.push(now.open ? ['The machines are on! Go, go, go!', 'ゲームが うごいてるよ！ いって いって！'] : ['Shh. The machines are sleeping. But look at my prizes!', 'しーっ。ゲームは おやすみちゅう。でも けいひんを みてみて！']);
    if (!got) out.push(['Every prize here is waiting for you.', 'ここの けいひんは、ぜんぶ きみを まってるよ。']);
    else out.push([`You won ${got} prize${got === 1 ? '' : 's'}! I polished ${got === 1 ? 'it' : 'them'} with my tummy.`, `${got}こ とったね！ おなかで みがいておいたよ。`]);
    if (now.records.candy) out.push(['Yes, I ate the candy. No, I am not sorry.', 'キャンディ？ たべたよ。ごめんなさい…とは いわないよ。']);
    if (now.records.charms) out.push(['You went into the Akiya? I only watched. With my eyes shut.', 'あきやに はいったの？ ぼくは みてただけ。めを つぶって。']);
    out.push(['Try the claw. It never misses. I think.', 'クレーンを やってみて。ぜったい はずれないよ。…たぶん。']);
    return out;
  }
  function say(now) {
    const list = lines(now), line = list[lineAt % list.length];
    $('booha-says').innerHTML = `${esc(line[0])}${jp(line[1])}`;
  }

  /* ── The glass shelves ───────────────────────────────────────────── */
  const isFresh = (m, seen) => m.on && m.tier > (Number(seen[m.id]) || 0);
  function renderPrizes(now) {
    $('prize-count').innerHTML = `${now.list.filter(m => m.on).length}<small> / ${now.list.length}</small>`;
    $('prizes').innerHTML = now.list.map(m => `
      <button type="button" class="prize${m.on ? ` on t-${m.tierName}` : ''}${isFresh(m, now.seen) ? ' is-new' : ''}" data-id="${esc(m.id)}" aria-label="${esc(`${m.en}. ${m.how}. ${m.maxed ? 'Complete' : `${m.n} of ${m.of}`}`)}">
        <span class="prize-coin"><img src="${esc(art(m.img))}" alt="" width="256" height="256" decoding="async"></span>
        <b>${esc(m.en)}</b><span class="jp prize-jp" lang="ja">${esc(m.jp)}</span>
        <span class="prize-pips" aria-hidden="true">${Array.from({ length: m.tiers }, (_, i) => `<i${i < m.tier ? ' class="on"' : ''}></i>`).join('')}</span>
        <span class="prize-n">${m.maxed ? 'MAX' : `${m.n.toLocaleString('en-US')} / ${m.of.toLocaleString('en-US')}`}</span>
      </button>`).join('');
  }
  function prizeTip(id) {
    const m = medals().find(x => x.id === id);
    if (m) $('prize-tip').innerHTML = `<b>${esc(m.en)}</b> ${esc(m.how)}${jp(m.howJp)}`;
  }
  // One celebration for everything new, once, when the shelves are in view.
  let inView = false;
  function celebrate() {
    const fresh = Array.from($('prizes').querySelectorAll('.is-new'));
    if (!inView || !fresh.length) return;
    const seen = Object.assign({}, look().seen);
    medals().forEach(m => { if (m.on) seen[m.id] = Math.max(Number(seen[m.id]) || 0, m.tier); });
    fresh.forEach((el, i) => {
      el.classList.remove('is-new');
      setTimeout(() => { if (!i) SFX.prize(); burst(el, 16); squash(el); }, 350 + i * 650);
    });
    // The newest prize comes out of the case by itself, and speaks.
    const newest = medals().find(m => m.id === fresh[0].dataset.id);
    setTimeout(() => { if (!clawBusy) window.BoohaMedalVoice.show(newest, { img: art(newest.img) }); }, 1500);
    prizeTip(fresh[0].dataset.id);
    try { window.BoohaSaveFile.patch('pageState', { arcade_counter: { seen } }); }
    catch (err) { console.warn('[Arcade counter] not saved:', err); }
  }

  /* ── The claw machine: always wins, and hands over a challenge ───── */
  let clawBusy = false, lastChallenge = '';
  function fillClaw() {
    $('claw-open').src = art('arcade-claw-open.webp');
    $('claw-shut').src = art('arcade-claw-shut.webp');
    $('claw-pile').innerHTML = Array.from({ length: 13 }, (_, i) => `<i style="--c:${NEON[i % NEON.length]};--x:${(i % 7) * 14 + (i > 6 ? 8 : 1)}%;--y:${i > 6 ? 27 : 0}px;--r:${(i * 47) % 70 - 35}deg"></i>`).join('');
  }
  function challenge() {
    const now = look();
    const all = now.list.filter(m => !m.maxed && NEXT[m.id]);
    const open = all.filter(m => m.id !== lastChallenge);
    const m = pick(open.length ? open : all);
    if (!m) return { en: 'No challenges left. You beat the whole arcade!', jp: 'チャレンジは もう ないよ。ぜんぶ クリア！' };
    lastChallenge = m.id;
    const next = NEXT[m.id];
    const left = m.of - m.n;
    const game = next.game && now.isOpen(next.game) ? window.BoohaAdventure.registry.getBonusGames().find(g => g.id === next.game) : null;
    return { en: next.en(m.of, left), jp: next.jp(m.of, left), img: art(m.img), href: game ? game.file : '' };
  }
  function showChallenge(color, loud) {
    const c = challenge();
    const card = $('claw-card');
    card.style.setProperty('--c', color);
    card.innerHTML = `${c.img ? `<img src="${esc(c.img)}" alt="" width="256" height="256">` : ''}<p>${esc(c.en)}${jp(c.jp)}</p>${c.href ? `<a class="btn go" href="${esc(c.href)}">PLAY ▶</a>` : ''}`;
    card.classList.add('is-full');
    if (loud) SFX.pop();
    burst(card, 14);
    squash(card);
  }
  async function grab() {
    if (clawBusy) return;
    const color = pick(NEON);
    const loud = window.BoohaSoundDay.first('claw', SFX);   // the machine is noisy once a day
    if (!moves) { showChallenge(color, loud); return; }
    clawBusy = true;
    const button = $('claw-go'), claw = $('claw'), ball = $('claw-ball');
    button.setAttribute('aria-disabled', 'true');
    ball.style.setProperty('--c', color);
    const half = $('claw-glass').clientWidth / 2 - 70;
    const x = Math.round((Math.random() * 2 - 1) * half);
    const down = $('claw-glass').clientHeight - 158;
    // Moved with left/top, not transform: Safari loses the whole hand (with its
    // long chain) when it slides as its own layer inside the rounded glass.
    const at = (tx, ty) => ({ left: `calc(50% + ${tx}px)`, top: `${ty}px` });
    const go = (from, to, duration) => claw.animate([from, to], { duration, easing: 'ease-in-out', fill: 'forwards' }).finished;
    try {
      if (loud) { SFX.coin(); SFX.motor(0.6, 0.25); }
      await go(at(0, 0), at(x, 0), 850);
      if (loud) SFX.motor(0.6);
      await go(at(x, 0), at(x, down), 650);
      claw.classList.add('is-shut');
      ball.hidden = false;
      if (loud) { SFX.grab(); SFX.motor(0.7, 0.12, true); }
      await go(at(x, down), at(x, 0), 800);
      await go(at(x, 0), at(0, 0), 450);
      showChallenge(color, loud);
    } catch (_) {
      showChallenge(color, loud);   // the animation was cut off: the prize still counts
    } finally {
      claw.getAnimations().forEach(a => a.cancel());
      claw.classList.remove('is-shut');
      ball.hidden = true;
      button.removeAttribute('aria-disabled');
      clawBusy = false;
    }
  }

  /* ── The whole page ──────────────────────────────────────────────── */
  let drawn = '';
  function render() {
    const now = look();
    const key = JSON.stringify([now.list.map(m => [m.id, m.tier, m.n]), now.open, now.records]);
    if (key === drawn) return;           // saving what was celebrated changes nothing on the page
    drawn = key;
    document.body.classList.toggle('is-open', now.open);
    say(now);
    renderPrizes(now);
    celebrate();
  }

  function wire() {
    sign();
    fillClaw();
    const sound = $('sound-toggle');
    const showSound = () => sound.setAttribute('aria-pressed', String(SFX.isOn()));
    sound.addEventListener('click', () => { SFX.set(!SFX.isOn()); showSound(); });
    showSound();

    const jpToggle = $('jp-toggle'), root = document.documentElement;
    const showJp = () => jpToggle.setAttribute('aria-pressed', String(!root.classList.contains('jp-off')));
    jpToggle.addEventListener('click', () => {
      const off = root.classList.toggle('jp-off');
      try { localStorage.setItem('booha_utsu_jp', off ? '0' : '1'); } catch (_) {}
      showJp();
    });
    showJp();

    $('booha').addEventListener('click', () => { lineAt++; say(look()); squash($('booha').querySelector('img')); });
    $('prizes').addEventListener('click', event => {
      const prize = event.target.closest('.prize');
      if (!prize || window.BoohaMedalVoice.busy()) return;
      prizeTip(prize.dataset.id);
      const medal = medals().find(m => m.id === prize.dataset.id);
      window.BoohaMedalVoice.show(medal, { img: art(medal.img) });
      squash(prize);
    });
    $('claw-go').addEventListener('click', grab);
    $('games-grid').addEventListener('click', event => {
      const cab = event.target.closest('.arcade-cab');
      if (cab && cab.classList.contains('locked')) squash(cab);
    });

    if ('IntersectionObserver' in window) {
      const eye = new IntersectionObserver(found => {
        if (!found.some(f => f.isIntersecting)) return;
        eye.disconnect(); inView = true; celebrate();
      }, { threshold: 0.35 });
      eye.observe($('prizes'));
    } else inView = true;
  }

  // The day's first tap switches the whole arcade on.
  function opening() {
    SFX.show();
    const tubes = Array.from($('sign').children);
    const flash = (at, gap) => tubes.forEach((tube, i) => setTimeout(() => { squash(tube); burst(tube, 9); }, at + i * gap));
    flash(350, 220);
    [2600, 4840, 7750].forEach(at => setTimeout(() => { flash(0, 60); squash($('booha').querySelector('img')); }, at));
  }

  function boot() {
    window.BoohaMedalVoice.setup({ look: 'arcade', isOn: SFX.isOn, quiet: SFX.duck });
    wire();
    render();
    window.BoohaSoundDay.opening('arcade', SFX, opening, () => clawBusy);
    ['booha:saved', 'booha:weeklyReset', 'booha:newWeek', 'booha:bonusGamesUnlocked'].forEach(name => document.addEventListener(name, render));
  }
  if (window.BOOHA_READY) boot();
  else document.addEventListener('booha:ready', boot, { once: true });
})();
