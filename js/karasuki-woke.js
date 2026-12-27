/*
 * Karasuki's "something woke up" moment.
 *
 * Each game cleared this week wakes one more thing (js/karasuki-steps.js). The
 * first time Booha comes back after clearing one, the forest is still as he
 * left it. Then the light dips, these words come, and the new thing wakes.
 * Nothing to tap: he can keep walking, and it goes by itself.
 *
 * What he has already been shown is in his save, weekly.karasukiWoke.games, so
 * it is told once on any device and starts again with the new week.
 *
 *   start({ busy(), arcadeAwake() })   once, before the first room is drawn
 *   show(before, games)                the words only (the ?preview=steps bar)
 */
(function (root) {
  'use strict';

  const LINES = [null,
    ['The fireflies came out.', 'ほたるが 出てきた。'],
    ['Moths found the light.', 'ガが 光に 集まってきた。'],
    ['Someone is standing beside a tree.', '木のそばに、だれかが 立っている。'],
    ['The light goes out when you come close.', '近づくと、明かりが 消える。'],
    ['Someone is walking behind you.', 'だれかが、うしろを 歩いている。'],
    ['More people are watching you.', '見ている人が、ふえた。'],
    ['Something tall is in the mist.', 'きりの中に、背の高い 何かがいる。'],
    ['Someone strange is here.', '変な だれかが、ここにいる。'],
    ['The whole forest is awake.', '森の ぜんぶが、目をさました。']];
  const ARCADE = {
    awake: ['The arcade games are awake too.', 'アーケードゲームも、目をさましたよ。'],
    asleep: ['Get 2 stars in all nine games to wake the arcade.', '9つのゲームで、ぜんぶ星を2つ取ると、アーケードも 目をさますよ。'],
  };
  const READ = { '出てきた': 'でてきた', '光': 'ひかり', '集まって': 'あつまって', '木': 'き', '立って': 'たって', '近づく': 'ちかづく', '明かり': 'あかり', '消える': 'きえる',
    '歩いて': 'あるいて', '見て': 'みて', '人': 'ひと', '中': 'なか', '背': 'せ', '高い': 'たかい', '何か': 'なにか', '変': 'へん', '森': 'もり', '目': 'め', '星': 'ほし', '取る': 'とる' };
  const CSS = `
    @font-face{font-family:'Karasuki Title';font-weight:900;font-display:swap;src:url('assets/fonts/cinzel-900.woff2') format('woff2');}
    #kara-woke{position:fixed;inset:0;z-index:8200;pointer-events:none;opacity:0;visibility:hidden;transition:opacity .7s,visibility 0s .7s;display:grid;align-content:end;justify-items:center;padding:0 max(20px,env(safe-area-inset-right)) max(6vh,env(safe-area-inset-bottom)) max(20px,env(safe-area-inset-left));text-align:center;color:#f1ead9;font-family:'Century Gothic',Futura,'Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif;text-shadow:0 0 12px #000,0 0 4px #000;background:linear-gradient(to top,rgba(2,3,4,.92),rgba(2,3,4,.8) 32%,rgba(2,3,4,0) 66%);}
    /* The light dips first; when it returns, the new thing is there. */
    #kara-woke::before{content:'';position:absolute;inset:0;z-index:-1;background:#020304;opacity:0;}
    #kara-woke.is-on::before{animation:wokeDip 2.6s ease-in-out both;}
    @keyframes wokeDip{0%,100%{opacity:0;}35%,50%{opacity:.8;}}
    #kara-woke.is-on{opacity:1;visibility:visible;transition:opacity .5s;}
    #kara-woke h2{margin:0;font:900 clamp(26px,7.4vh,56px)/1.12 'Karasuki Title',Georgia,serif;color:#fff3d6;text-shadow:0 2px 0 #3a2a12,0 0 26px #ffae44;}
    #kara-woke h2 b{display:inline-block;white-space:nowrap;font-weight:900;}
    #kara-woke h2 span{display:inline-block;}
    #kara-woke.is-on h2 span{animation:wokeIn .55s cubic-bezier(.2,1.5,.4,1) both;animation-delay:calc(var(--i)*32ms + .25s);}
    @keyframes wokeIn{from{opacity:0;transform:translateY(.5em) scale(.6);}to{opacity:1;transform:none;}}
    #kara-woke p{margin:0;}
    #kara-woke .wk-lights{display:flex;gap:10px;margin:12px 0 10px;}
    .wk-lights i{width:clamp(12px,2.6vh,18px);aspect-ratio:1;border-radius:50%;background:#1a1d1b;box-shadow:inset 0 0 0 1.5px #4b514c;}
    .wk-lights i.on{background:radial-gradient(circle,#fff6d8,#ffbf66 48%,#a85c14);box-shadow:0 0 12px rgba(255,174,68,.75);}
    #kara-woke.is-on .wk-lights i.new{animation:wokeLight .6s cubic-bezier(.2,1.8,.4,1) both;animation-delay:calc(var(--i)*140ms + 1s);}
    @keyframes wokeLight{from{opacity:0;transform:scale(.1);}60%{opacity:1;transform:scale(1.7);}to{opacity:1;transform:none;}}
    .wk-en{font-size:clamp(18px,3.8vh,26px);line-height:1.4;}
    .wk-jp{color:#d5d0bf;font-size:clamp(14px,2.7vh,19px);line-height:2;}
    .wk-more{margin-top:8px!important;font-size:clamp(14px,2.7vh,19px);line-height:1.5;color:#ffcf83;}
    .wk-more:empty{display:none;}
    #kara-woke rt{font-size:.6em;color:#ffcf83;}
    @media (prefers-reduced-motion:reduce){#kara-woke::before,#kara-woke *{animation:none!important;}}`;

  let el = null, timer = 0, arcadeAwake = () => false;
  const furi = text => (root.UtsuFurigana && root.UtsuFurigana.sentence ? root.UtsuFurigana.sentence(text, READ) : text);

  // This week's cleared games, counted as the forest counts them (no extra games).
  const cleared = save => Math.min(9, Object.keys((save.weekly && save.weekly.completedGames) || {}).filter(id => !/^[a-z]+-extra:/.test(id)).length);
  const shown = save => Number(save.weekly && save.weekly.karasukiWoke && save.weekly.karasukiWoke.games) || 0;

  function hide() { root.clearTimeout(timer); if (el) el.className = ''; }

  function show(before, games) {
    const line = LINES[games]; if (!line) return;
    const doc = root.document;
    if (!el) {
      const style = doc.createElement('style'); style.textContent = CSS; doc.head.appendChild(style);
      el = doc.createElement('div'); el.id = 'kara-woke'; el.setAttribute('role', 'status'); doc.body.appendChild(el);
    }
    const n = games - before, title = n > 1 ? `${n} things woke up` : 'Something woke up';
    const more = games === 9 ? ARCADE[arcadeAwake() ? 'awake' : 'asleep'] : null;
    let i = 0;
    el.innerHTML = `<h2 aria-label="${title}">${title.split(' ').map(word => `<b>${[...word].map(c => `<span style="--i:${i++}">${c}</span>`).join('')}</b>`).join(' ')}</h2>
      <p class="wk-lights" aria-hidden="true">${Array.from({ length: 9 }, (_, k) => `<i class="${k < games ? 'on' : ''}${k >= before && k < games ? ' new' : ''}" style="--i:${k - before}"></i>`).join('')}</p>
      <p class="wk-en">${line[0]}</p><p class="wk-jp" lang="ja">${furi(line[1])}</p>
      <p class="wk-more">${more ? `${more[0]}<br><span lang="ja">${furi(more[1])}</span>` : ''}</p>`;
    void el.offsetWidth;
    el.className = 'is-on';
    if (root.UtsuSfx && typeof root.UtsuSfx.popupOpen === 'function') root.UtsuSfx.popupOpen();
    root.clearTimeout(timer); timer = root.setTimeout(hide, more ? 7500 : 5200);
  }

  function start(world) {
    const steps = root.KarasukiSteps, store = root.BoohaAdventure && root.BoohaAdventure.save;
    arcadeAwake = world.arcadeAwake || arcadeAwake;
    if (!steps || !store || steps.forced() !== null) return;
    let games, before;
    try { const save = store.load(); games = cleared(save); before = shown(save); } catch (_) { return; }
    if (games <= before) return;
    steps.hold(before);
    // It waits for the turn-your-device screen and for any popup, and the forest waits with it.
    let quiet = 0;
    const wait = root.setInterval(() => {
      quiet = world.busy() ? 0 : quiet + 1;
      if (quiet < 4) return;
      root.clearInterval(wait);
      show(before, games);
      try { store.patchDeep('weekly', 'karasukiWoke', { games }); } catch (_) { /* told again next time */ }
      root.setTimeout(() => { steps.hold(null); if (root.KarasukiAtmos) root.KarasukiAtmos.refreshVitality(); }, 1300);
      // A popup opened meanwhile has the screen to itself.
      const watch = root.setInterval(() => { if (!el.className) root.clearInterval(watch); else if (world.busy()) { root.clearInterval(watch); hide(); } }, 200);
    }, 400);
  }

  root.KarasukiWoke = Object.freeze({ LINES, start, show });
})(typeof window !== 'undefined' ? window : globalThis);
