/*
 * The screens between things, dressed for the world they are in.
 *
 *   BoohaWait  while a page checks who is playing and brings the save from the
 *              cloud. js/token.js loads this file; it opens by itself while <html>
 *              has the class token-checking, and js/sync-client.js holds it open
 *              during a restore.
 *                hold(why) / release(why)   open while anyone holds it
 *                stop({ en, jp, noteEn, noteJp, button, onTap })   it cannot go on: say why
 *   BoohaTurn  "turn your phone": the room lies on its side and gently tries
 *              to stand up (the idea is js/karasuki-turn.js's, which
 *              Karasuki keeps). The page decides when it shows.
 *                dress(element, world, { fade })   face(element, 'side' or 'up')
 *
 * The seasonal world artwork is the scene. Text and atmospheric effects appear
 * immediately, even if the picture is still arriving.
 * Test: tests/world-screens.test.cjs.
 */
(function (root) {
  'use strict';
  if (root.BoohaWait) return;
  const doc = root.document;
  const own = doc.currentScript && doc.currentScript.src || '';
  const BASE = /js\/ui\/world-screens\.js/.test(own) ? own.replace(/js\/ui\/world-screens\.js.*$/, '') : '';

  // {漢字|かんじ} is written with its reading on top. turn: what lies on its side.
  const WORLDS = {
    home: { picture: 'hub', season: 'hub', who: 'booha', bits: 'fly', turn: ['The forest is sideways.', '{森|もり}が よこむきだよ。'],
      lines: [['Booha is coming!', 'ブーハーが くるよ！'], ['Follow the little lights.', 'ちいさな ひかりに ついてきてね。']] },
    maze: { picture: 'maze', season: 'hub', bits: 'fly', turn: ['The maze is sideways.', 'めいろが よこむきだよ。'],
      lines: [['The path is lighting up.', 'みちが ひかっているよ。'], ['Follow the golden path.', '{金色|きんいろ}の みちを たどってね。']] },
    karasuki: { picture: 'karasuki', season: 'karasuki', who: 'eyes', bits: 'fly', turn: ['The forest is sideways.', '{森|もり}が よこむきだよ。'],
      lines: [['The forest is waking up.', '{森|もり}が おきるよ。'], ['Somebody sees you.', 'だれかが みているよ。']] },
    utsuroba: { picture: 'utsuroba', bits: 'ember', turn: ['The shrine is sideways.', '{神社|じんじゃ}が よこむきだよ。'],
      lines: [['Kurobane is lighting the lanterns.', 'クロバネが {明|あ}かりを つけているよ。'], ['The path is lighting up.', 'みちが ひかっているよ。']] },
    muenba: { picture: 'muenba', bits: 'orb', turn: ['The forest is sideways.', '{森|もり}が よこむきだよ。'],
      lines: [['The fog is opening.', '{霧|きり}が ひらくよ。'], ['The ghosts can hear you.', 'ゴーストに きこえているよ。']] },
    grimmerglen: { picture: 'grimmerglen', bits: 'petal', turn: ['The woodland is sideways.', '{森|もり}が よこむきだよ。'],
      lines: [['The forest is sparkling.', '{森|もり}が きらきら しているよ。'], ['Marietta is putting on her shoes.', 'マリエッタが くつを はいているよ。']] },
    millersburg: { picture: 'millersburg', season: 'millersburg', bits: 'leaf', turn: ['The town is sideways.', '{町|まち}が よこむきだよ。'],
      lines: [['The town is waking up.', '{町|まち}が おきるよ。'], ['Welcome to Millersburg!', 'ミラーズバーグへ ようこそ！']] },
    akiya: { picture: 'akiya', bits: 'dust', turn: ['The house is sideways.', 'おうちが よこむきだよ。'],
      lines: [['Who turned off the lights?', 'だれが {明|あ}かりを けしたの？'], ['Stay close to the light.', '{明|あ}かりの そばに いてね。']] },
    happy: { picture: 'happy-house', turnPicture: 'happy-house-inside', bits: 'fly', turn: ['The house is sideways.', 'おうちが よこむきだよ。'],
      lines: [['Somebody is at the door.', 'ドアに だれか いるよ。'], ['Keep the light on.', '{明|あ}かりを けさないでね。']] },
    talk: { picture: 'talk-time-house', bits: 'ember', turn: ['The house is sideways.', 'おうちが よこむきだよ。'],
      lines: [['Knock, knock!', 'コンコン！'], ['Somebody is home.', 'だれか いるよ。']] },
    arcade: { src: 'assets/invaders/haunted-mirror-hall.webp', who: 'arcade', bits: 'fly', turn: ['The game is sideways.', 'ゲームが よこむきだよ。'],
      lines: [['Waking up the machines!', 'ゲームを おこしているよ！'], ['Get your coins ready!', 'コインを よういしてね！']] },
  };
  const PAGES = [[/\/maze\.html$/, 'maze'], [/karasuki/, 'karasuki'], [/utsuroba/, 'utsuroba'], [/muenba/, 'muenba'], [/grimmerglen/, 'grimmerglen'], [/millersburg/, 'millersburg'],
    [/akiya/, 'akiya'], [/happy_house/, 'happy'], [/talk-time/, 'talk'],
    [/booha_(invaders|blocks|destruction)|feed_booha|booha-dash|arcade|liar_machine|tug_o_war|snap/, 'arcade']];
  const worldOf = path => {
    const file = String(path || '').replace(/^\/the-booha-adventure/, '');
    const hit = PAGES.find(([name]) => name.test(file));
    return hit ? hit[1] : 'home';
  };

  // Reuse the intro picture registry and the same date-driven seasonal phases.
  // Room-backed worlds have their own look column, separate from the intro look.
  function artwork(id, turning = false) {
    const w = WORLDS[id];
    if (w.src) return { src: w.src, fallback: w.src, bits: w.bits, x: .5 };
    const picture = turning && w.turnPicture || w.picture;
    const config = root.BoohaIntroConfig, skins = root.BoohaSkins;
    const search = root.location?.search || '';
    const phase = skins?.seasonPhase(skins.seasonIdForDate());
    const preview = config?.previewSeason(search);
    const roomPreview = root.BoohaSeasonalBackgrounds?.previewLook(search);
    const season = preview || config?.seasonForPhase(phase) || { look: 'default', snow: null };
    const look = roomPreview || preview?.look || (w.season ? phase?.looks?.[w.season] || 'default' : season.look);
    const fallback = `assets/intro/default/${picture}.webp`;
    const used = config?.pictureLook(picture, look) || 'default';
    let src = config?.pictureSrc(picture, look) || fallback;
    if (id === 'karasuki' && look === 'new-year') {
      src = root.BoohaSeasonalBackgrounds?.karasukiRoomSrc('room_01', src, look) || src;
    }
    const indoor = picture === 'happy-house-inside';
    const snowy = roomPreview !== 'default' && (season.snow || used === 'winter' || used === 'christmas');
    const focus = config?.PICTURES[picture]?.[used]?.lx ?? .5;
    // A full-height phone crops much more of the sign than an intro frame.
    const x = id === 'millersburg' ? Math.max(0, focus - .10) : focus;
    return { src, fallback, bits: indoor ? 'dust' : snowy ? 'snow' : w.bits, x };
  }

  const BITS = { fly: ['#ffd76e', '#a8ff9a'], ember: ['#ffc04a', '#ff7a3a'], orb: ['#8affbe', '#c9a4ff'], petal: ['#ff9fcf', '#ffd98a'], leaf: ['#e8772e', '#c93f24'], dust: ['#cfd8d2', '#f3e6bd'], snow: ['#ffffff', '#cfe7ff'] };
  const image = src => `<img alt="" src="${BASE}${src}">`;
  const WHO = {
    booha: () => image('assets/img/booha_ghost.webp'),
    eyes: () => '<b></b><i></i><i></i>',
    arcade: () => image('assets/invaders/booha-leaning.webp') + image('assets/invaders/dotty-thief.webp'),
  };

  const css = () => `
    @font-face{font-family:'Booha Carved';font-weight:900;font-display:swap;src:url('${BASE}assets/fonts/cinzel-900.woff2') format('woff2');}
    @font-face{font-family:'Booha Round';font-weight:400;font-display:swap;src:url('${BASE}assets/fonts/lilita-one-400.woff2') format('woff2');}
    #booha-wait{position:fixed;inset:0;z-index:2147483000;visibility:visible;overflow:hidden;touch-action:none;transition:opacity .45s;}
    #booha-wait.is-going{opacity:0;pointer-events:none;}
    #booha-wait .bs-room,#booha-wait .bs-words{animation:bsIn .5s ease-out both;}
    @keyframes bsIn{from{opacity:0;}}
    .bs,.bs *{box-sizing:border-box;-webkit-user-select:none;user-select:none;}
    .bs{overflow:hidden;--c:#ffc766;--ink:#fff3d6;--soft:#e2d8bd;--bg:#0a0d08;--dark:4,7,4;--u:min(1vh,1vw);background:var(--bg);color:var(--ink);font-family:'Century Gothic',Futura,'Hiragino Maru Gothic ProN','Noto Sans JP',sans-serif;}
    .bs-room{position:absolute;inset:0;}
    .bs-pic{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .8s;}
    .bs-pic.is-in{opacity:1;}
    .bs-dark{position:absolute;inset:0;background:linear-gradient(to bottom,rgba(var(--dark),.13) 0%,rgba(var(--dark),.06) 35%,rgba(var(--dark),.48) 66%,rgba(var(--dark),.95) 100%);}
    .bs-who{position:absolute;left:50%;top:37%;width:calc(var(--u)*46);height:calc(var(--u)*46);margin:calc(var(--u)*-23) 0 0 calc(var(--u)*-23);animation:bsBob 3.2s ease-in-out infinite;}
    .bs-who::before{content:'';position:absolute;inset:-35%;border-radius:50%;background:radial-gradient(closest-side,var(--c),transparent);opacity:.5;animation:bsGlow 2.6s ease-in-out infinite;}
    .bs-who svg,.bs-who img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;overflow:visible;}
    @keyframes bsBob{0%,100%{transform:translateY(3%) rotate(-3deg);}50%{transform:translateY(-4%) rotate(3deg);}}
    @keyframes bsGlow{50%{opacity:.75;transform:scale(1.1);}}
    .bs-bits{position:absolute;inset:0;overflow:hidden;pointer-events:none;}
    .bs-bits i{position:absolute;left:var(--x);top:var(--y);width:var(--s);height:var(--s);border-radius:50%;opacity:0;background:var(--k);box-shadow:0 0 12px 3px var(--k);animation:bsUp var(--t) linear var(--d) infinite;}
    @keyframes bsUp{0%{opacity:0;transform:translate(0,20px);}20%,70%{opacity:.9;}100%{opacity:0;transform:translate(var(--dx),-150px);}}
    @keyframes bsFall{0%{opacity:0;transform:translate(0,-60px) rotate(0);}15%,75%{opacity:.95;}100%{opacity:0;transform:translate(var(--dx),190px) rotate(420deg);}}
    .bs-words{position:absolute;left:0;right:0;bottom:max(7%,calc(env(safe-area-inset-bottom) + 18px));padding:0 max(18px,env(safe-area-inset-right)) 0 max(18px,env(safe-area-inset-left));text-align:center;}
    .bs-words p{margin:0;}
    .bs .bs-line{font:400 clamp(25px,min(6.4vw,8.4vh),58px)/1.14 'Booha Round','Hiragino Maru Gothic ProN',sans-serif;text-shadow:0 2px 10px rgba(var(--dark),.9),0 0 28px var(--c);text-wrap:balance;}
    .bs-line b{display:inline-block;white-space:nowrap;font-weight:inherit;}
    .bs-line span{display:inline-block;animation:bsWave 2.6s ease-in-out calc(var(--i)*70ms) infinite;}
    @keyframes bsWave{0%,60%,100%{transform:none;}30%{transform:translateY(-.13em);}}
    .bs .bs-big{font:400 clamp(38px,12vw,96px)/1.15 'Booha Round',sans-serif;color:var(--c);text-shadow:0 3px 12px rgba(var(--dark),1),0 0 34px var(--c);}
    .bs .bs-jp{margin-top:6px;font-weight:700;font-size:clamp(16px,min(3.8vw,4.6vh),28px);line-height:1.9;text-shadow:0 2px 8px rgba(var(--dark),1);word-break:keep-all;overflow-wrap:anywhere;}
    .bs-jp rt{font-size:.55em;}
    .bs .bs-note{margin-top:8px;color:var(--soft);font-size:clamp(15px,min(2.4vw,3.4vh),21px);line-height:1.5;text-shadow:0 1px 6px rgba(var(--dark),1);}
    .bs-note span{display:inline-block;margin:0 .35em;}
    .bs-go{min-height:54px;margin-top:14px;padding:8px 30px;border:0;border-radius:30px;background:linear-gradient(#fff3c9,var(--c));color:#241603;font:700 18px/1.2 inherit;font-family:inherit;box-shadow:0 5px 0 rgba(0,0,0,.45);cursor:pointer;touch-action:manipulation;}
    .bs-go small{display:block;font-size:13px;}
    .bs-go:active{transform:translateY(3px);}
    .bs-go:focus-visible{outline:3px solid #fff;outline-offset:3px;}

    .bs-home,.bs-maze,.bs-karasuki{--bg:#020706;--dark:2,5,8;}
    .bs-home .bs-who img{filter:drop-shadow(0 0 16px rgba(255,214,110,.7));}
    .bs-karasuki .bs-who{width:calc(var(--u)*25);height:calc(var(--u)*25);margin:calc(var(--u)*-12.5) 0 0 calc(var(--u)*-12.5);top:48%;animation:none;}
    .bs-karasuki .bs-who::before{display:none;}
    .bs-karasuki .bs-who i{position:absolute;top:26%;left:24%;width:34%;height:34%;background:radial-gradient(circle,#fff6de 0,#ffe3a6 9%,rgba(255,196,112,.55) 20%,rgba(255,176,84,.16) 44%,transparent 68%);animation:bsBlink 3.8s linear infinite;}
    .bs-karasuki .bs-who i+i{left:50%;}
    @keyframes bsBlink{0%,46%,50%,54%,100%{transform:none;opacity:1;}48%,52%{transform:scaleY(.4);opacity:0;}}
    .bs-utsuroba{--c:#ffb648;--ink:#ffedc9;--soft:#d6cbe8;--bg:#080414;--dark:6,4,18;}
    .bs-muenba{--c:#8eeac1;--ink:#effff5;--soft:#b9dcc8;--bg:#030b08;--dark:2,10,8;}
    .bs-grimmerglen{--c:#ffd5ec;--ink:#fff3fa;--soft:#f0d8eb;--bg:#21162b;--dark:30,18,40;}
    .bs-millersburg{--c:#ffc477;--ink:#fff3db;--soft:#eed5ae;--bg:#160c05;--dark:20,10,4;}
    .bs-akiya{--c:#dfe9d2;--ink:#e9efe8;--soft:#b7c4bd;--bg:#050707;--dark:3,5,5;}
    .bs-happy{--c:#ffd966;--ink:#fff6d8;--bg:#050402;--dark:5,4,2;}
    .bs-talk{--c:#f3b45a;--ink:#ffe9c4;--bg:#07060b;--dark:7,6,11;}
    .bs-arcade{--c:#ffd94a;--ink:#fff;--soft:#c4e2ff;--bg:#0d1230;--dark:13,12,40;}
    .bs:not(.bs-arcade) .bs-line,.bs:not(.bs-arcade) .bs-big{font-family:'Booha Carved',Georgia,serif;font-weight:900;}
    .bs:not(.bs-arcade) .bs-line{font-size:clamp(21px,min(5.2vw,7.4vh),50px);}
    .bs-arcade .bs-who::before{display:none;}
    .bs-arcade .bs-who{width:min(76vw,460px);margin-left:max(-38vw,-230px);animation:bsChase 5s ease-in-out infinite;}
    .bs-arcade .bs-who img{width:48%;height:100%;filter:drop-shadow(0 0 12px rgba(255,214,110,.5));}
    .bs-arcade .bs-who img+img{left:52%;}
    @keyframes bsChase{0%,100%{transform:translateX(-8%);}50%{transform:translateX(8%);}}

    /* Soft lights are part of the scene, using its own palette and composition. */
    .bs-scene-light{position:absolute;inset:0;pointer-events:none;opacity:0;mix-blend-mode:screen;}
    .bs-pic.is-in~.bs-scene-light{animation:bsSceneLight 4.8s ease-in-out infinite;}
    .bs-maze .bs-scene-light,.bs-karasuki .bs-scene-light{background:radial-gradient(ellipse at 50% 67%,#f9bc47 0,transparent 26%);}
    .bs-utsuroba .bs-scene-light{background:radial-gradient(ellipse at 22% 62%,#ffb24f 0,transparent 15%);}
    .bs-utsuroba .bs-scene-light::after{content:'';position:absolute;inset:0;background:radial-gradient(ellipse at 78% 62%,#ffb24f 0,transparent 15%);animation:bsLantern 4.8s ease-in-out 1.2s infinite;}
    @keyframes bsLantern{0%,100%{opacity:.2;}50%{opacity:1;}}
    .bs-muenba .bs-scene-light{background:radial-gradient(ellipse 30% 13% at 33% 65%,#c1eadf,transparent),radial-gradient(ellipse 30% 12% at 72% 66%,#92c9bc,transparent);}
    .bs-muenba .bs-pic.is-in~.bs-scene-light{animation:bsMist 9s ease-in-out infinite;}
    @keyframes bsMist{0%,100%{opacity:.08;transform:translateX(-9%);}50%{opacity:.26;transform:translateX(9%);}}
    .bs-grimmerglen .bs-scene-light{background:radial-gradient(ellipse at 49% 32%,#f7c4ff 0,transparent 45%);}
    .bs-millersburg .bs-scene-light{background:radial-gradient(ellipse at 30% 65%,#f9bd66 0,transparent 26%);}
    .bs-akiya .bs-scene-light{background:radial-gradient(ellipse at 50% 62%,#e5bc78 0,transparent 17%);}
    .bs-happy .bs-scene-light,.bs-talk .bs-scene-light{background:radial-gradient(ellipse at 50% 59%,#ffd98e 0,transparent 30%);}
    @keyframes bsSceneLight{0%,100%{opacity:.07;}50%{opacity:.26;}}
    .bs-snow .bs-bits i{box-shadow:none;animation-name:bsFall;}
    .bs-petal .bs-bits i,.bs-leaf .bs-bits i{border-radius:80% 0 80% 0;box-shadow:none;animation-name:bsFall;}
    .bs-dust .bs-bits i{box-shadow:none;scale:.5;}

    /* Lying on its side: the room is turned, the words are not. */
    .bs.bs-turn{background:var(--bg)!important;}
    .bs-turn .bs-room{inset:auto;left:50%;top:50%;width:100vh;height:100vw;width:100dvh;height:100dvw;transform:translate(-50%,-50%) rotate(90deg);}
    .bs-turn .bs-dark{background:linear-gradient(90deg,rgba(var(--dark),.15) 40%,rgba(var(--dark),.88) 72%);}
    .bs-turn .bs-who{left:33%;top:50%;transform-origin:50% 110%;animation:bsTry 5.2s ease-in-out infinite;}
    .bs-turn .bs-line{font-size:clamp(19px,5.6vw,46px);}
    @keyframes bsTry{0%,18%,100%{transform:none;}40%{transform:rotate(-17deg);}46%{transform:rotate(-14deg);}56%{transform:rotate(-21deg);}68%{transform:rotate(3deg);}74%{transform:none;}}
    .bs-turn:not(.bs-arcade) .bs-room{animation:bsSceneTry 5.2s ease-in-out infinite;}
    @keyframes bsSceneTry{0%,18%,100%{transform:translate(-50%,-50%) rotate(90deg);}40%,56%{transform:translate(-50%,-50%) rotate(86deg) scale(1.09);}74%{transform:translate(-50%,-50%) rotate(90deg);}}
    @media (orientation:portrait){.bs-millersburg:not(.bs-turn) .bs-scene-light{background:radial-gradient(ellipse at 50% 60%,#f9bd66 0,transparent 26%);}}
    @media (max-height:480px){.bs-turn .bs-line{font-size:clamp(18px,7vh,30px);}.bs-turn .bs-big{font-size:clamp(30px,13vh,56px);}.bs-turn .bs-who{left:28%;scale:.8;}}
    .bs-fade{display:block!important;visibility:hidden;opacity:0;transition:opacity .55s ease-in,visibility 0s .55s;}
    .bs-fade.is-visible{visibility:visible;opacity:1;transition:none;}
    .bs-fade:not(.is-visible) *{animation:none!important;}
    @media (prefers-reduced-motion:reduce){.bs *, .bs *::before, .bs *::after, #booha-wait{animation:none!important;transition:none!important;}.bs-bits{display:none;}}`;

  const ruby = text => text.replace(/\{([^|}]+)\|([^}]+)\}/g, '<ruby>$1<rt>$2</rt></ruby>');
  const letters = text => { let i = 0; return text.split(' ').map(w => `<b aria-hidden="true">${[...w].map(c => `<span style="--i:${i++}">${c}</span>`).join('')}</b>`).join(' '); };
  const both = (en, jp) => `<span>${en}</span><span lang="ja">${jp}</span>`;
  const say = (el, en, jp) => {
    const line = el.querySelector('.bs-line');
    line.setAttribute('aria-label', en);
    line.innerHTML = letters(en);
    el.querySelector('.bs-jp').innerHTML = ruby(jp);
  };
  let styled = false;
  function style() {
    if (styled) return;
    styled = true;
    const el = doc.createElement('style');
    el.textContent = css();
    (doc.head || doc.documentElement).appendChild(el);
  }

  function fill(el, id, words, turning = false) {
    style();
    const w = WORLDS[id], rnd = (a, b) => a + Math.random() * (b - a);
    el.classList.add('bs', `bs-${id}`);
    el.innerHTML = `<div class="bs-room" aria-hidden="true"><img class="bs-pic" alt=""><div class="bs-scene-light"></div><div class="bs-dark"></div>${w.who ? `<div class="bs-who">${WHO[w.who]()}</div>` : ''}</div><div class="bs-bits" aria-hidden="true"></div><div class="bs-words">${words}</div>`;
    const pic = el.querySelector('.bs-pic');
    const addBits = kind => {
      const [k1, k2] = BITS[kind];
      el.classList.add(`bs-${kind}`);
      el.querySelector('.bs-bits').innerHTML = Array.from({ length: 16 }, (_, i) => `<i style="--x:${rnd(2, 97).toFixed(1)}%;--y:${rnd(18, 92).toFixed(1)}%;--s:${rnd(3, kind === 'petal' || kind === 'leaf' ? 13 : 7).toFixed(1)}px;--dx:${rnd(-50, 50).toFixed(0)}px;--t:${rnd(4, 8).toFixed(1)}s;--d:-${rnd(0, 8).toFixed(1)}s;--k:${i % 2 ? k1 : k2}"></i>`).join('');
    };
    let shown = false;
    function showArtwork() {
      const art = artwork(id, turning);
      addBits(art.bits);
      pic.setAttribute('style', `object-position:${art.x * 100}% center`);
      pic.addEventListener('load', () => pic.classList.add('is-in'), { once: true });
      pic.addEventListener('error', () => {
        if (pic.getAttribute('src') !== BASE + art.fallback) pic.setAttribute('src', BASE + art.fallback);
      }, { once: true });
      pic.setAttribute('src', BASE + art.src);
    }
    function show() {
      if (shown) return;
      shown = true;
      // Authentication can outlast the parser. If the seasonal scripts are
      // still arriving, show the text immediately and resolve the art once.
      const seasonReady = () => root.BoohaIntroConfig && root.BoohaSkins && (!w.season || root.BoohaSeasonalBackgrounds);
      if (!w.src && !seasonReady() && doc.readyState === 'loading') {
        const finish = () => {
          doc.removeEventListener('load', onLoad, true);
          doc.removeEventListener('DOMContentLoaded', finish);
          if (el.isConnected !== false) showArtwork();
        };
        const onLoad = () => { if (seasonReady()) finish(); };
        doc.addEventListener('load', onLoad, true);
        doc.addEventListener('DOMContentLoaded', finish, { once: true });
      } else {
        showArtwork();
      }
    }
    return { pic, show };
  }

  /* ── waiting ───────────────────────────────────────── */
  const OPEN_MS = 250;    // a quick check shows nothing at all
  const SLOW_MS = 5000;   // then say that the Wi-Fi is slow
  const GONE_MS = 450;
  const world = worldOf(root.location && root.location.pathname);
  const holds = new Set();
  let el = null, openTimer = 0, slowTimer = 0;

  function calm() {
    if (!el) return;
    el.querySelector('.bs-note').innerHTML = both(holds.has('sync') ? 'Restoring your adventure…' : 'Loading your adventure…', 'ぼうけんを よみこみちゅう…');
    const go = el.querySelector('.bs-go');
    if (go) go.remove();
    root.clearTimeout(slowTimer);
    slowTimer = root.setTimeout(() => { if (el) el.querySelector('.bs-note').innerHTML = both('The Wi-Fi is slow. Please wait.', 'もうすこし まってね。'); }, SLOW_MS);
  }
  function open() {
    root.clearTimeout(openTimer); openTimer = 0;
    if (el) return;
    el = doc.createElement('section');
    el.id = 'booha-wait';
    const room = fill(el, world, '<p class="bs-line"></p><p class="bs-jp" lang="ja"></p><p class="bs-note" role="status"></p>');
    const lines = WORLDS[world].lines;
    say(el, ...lines[Math.floor(Math.random() * lines.length)]);
    // On <html>, not in <body>: the body is hidden until the check is done, and
    // the worlds empty it when they start.
    doc.documentElement.appendChild(el);
    room.show();
    calm();
  }
  function hold(why) {
    const again = holds.has(why);
    holds.add(why);
    if (el) { if (again || why === 'sync') calm(); return; }
    if (why !== 'token') open();
    else if (!openTimer) openTimer = root.setTimeout(open, OPEN_MS);
  }
  function release(why) {
    holds.delete(why);
    if (holds.size) { if (el && why === 'sync' && !holds.has('stop')) calm(); return; }
    root.clearTimeout(openTimer); root.clearTimeout(slowTimer); openTimer = 0;
    if (!el) return;
    const old = el;
    el = null;
    old.classList.add('is-going');
    root.setTimeout(() => old.remove(), GONE_MS);
  }
  function stop(what) {
    holds.add('stop');
    open();
    root.clearTimeout(slowTimer);
    say(el, what.en, what.jp);
    el.querySelector('.bs-note').innerHTML = both(what.noteEn, what.noteJp);
    const before = el.querySelector('.bs-go');
    if (before) before.remove();
    if (!what.button) return;
    const go = doc.createElement('button');
    go.type = 'button'; go.className = 'bs-go';
    go.innerHTML = `${what.button[0]}<small lang="ja">${what.button[1]}</small>`;
    go.addEventListener('click', () => { holds.delete('stop'); what.onTap(); }, { once: true });
    el.querySelector('.bs-words').appendChild(go);
  }

  /* ── turning ───────────────────────────────────────── */
  function dress(target, id, options) {
    if (!target) return;
    // The Maze has historically requested the home prompt. Keep its cached
    // page compatible while giving the Maze its own scene and message.
    if (id === 'home' && world === 'maze') id = 'maze';
    const room = fill(target, id, `<p class="bs-line"></p><p class="bs-big"></p><p class="bs-jp" lang="ja"></p>`, true);
    target.classList.add('bs-turn');
    if (options && options.fade) target.classList.add('bs-fade');
    target.boohaTurn = { id, way: '' };
    face(target, 'side');
    // The picture is only needed by somebody who holds the device the other way.
    const look = () => { if (root.getComputedStyle(target).visibility !== 'hidden' && target.offsetWidth) { room.show(); root.removeEventListener('resize', later); } };
    const later = () => root.setTimeout(look, 300);
    root.addEventListener('resize', later);
    later();
  }
  function face(target, way) {
    const t = target && target.boohaTurn;
    if (!t || t.way === way) return;
    t.way = way;
    const [en, jp] = WORLDS[t.id].turn;
    say(target, en, jp + (way === 'up' ? 'たてに してね！' : 'まわしてね！'));
    target.querySelector('.bs-big').textContent = way === 'up' ? 'Stand me up!' : 'Turn me!';
  }

  root.BoohaWait = Object.freeze({ hold, release, stop, isOpen: () => !!el, worldOf, WORLDS, artwork });
  root.BoohaTurn = Object.freeze({ dress, face });

  // Watch the class itself, not a call from token.js: an older saved copy of that
  // file would never call, and the student would be left waiting.
  const html = doc.documentElement, checking = () => html.classList.contains('token-checking');
  if (checking()) {
    hold('token');
    const watch = new root.MutationObserver(() => {
      if (checking()) return;
      watch.disconnect();
      release('token');
    });
    watch.observe(html, { attributes: true, attributeFilter: ['class'] });
  }
})(typeof window !== 'undefined' ? window : globalThis);
