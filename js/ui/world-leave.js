/*
 * Leaving a world: one popup, four worlds.
 *
 * The dark closes in and a window opens onto the place Booha is going to. Its
 * shape, light, lettering and buttons belong to the world he is leaving, and
 * somebody there says goodbye. Yes: the window fades and the world's own little
 * lights (fireflies, embers, ghost lights, petals) float up and go out. Stay closes it.
 *
 * The worlds keep their own rules and what Yes does. They call
 *   BoohaLeave.open(world, options)  options: { onYes, onClose, booha: picture }
 *   BoohaLeave.close()
 *   BoohaLeave.isOpen()
 *   BoohaLeave.ready(inside, world)  may walking open it? After Stay, Booha has
 *                                    to step off the spot first, or it would
 *                                    open again under him.
 */
(function (root) {
  'use strict';

  // look: the place in the picture (x, y) the window is over, and how much of its
  // height shows (all as parts of 1; the pictures are 3:2).
  // {漢字|かんじ} is written with its reading on top.
  const WORLDS = {
    karasuki: { scene: 'assets/img/maze.webp', look: [0.525, 0.53, 0.98], name: 'Back to the Maze?', jp: '{迷路|めいろ}に もどる？',
      text: ['The trees will remember you.', '{森|もり}の {木|き}は、あなたを {覚|おぼ}えているよ。'], yes: ['Go to the Maze', 'めいろへ'], bits: 'fly' },
    utsuroba: { scene: 'assets/img/karasuki/room_15.webp', look: [0.25, 0.24, 0.5], host: 'assets/img/drifters/kurobane_shizuma-1.webp', name: 'Leave Utsuroba?', jp: 'うつろばを {出|で}る？',
      text: ['Kurobane will keep a light on for you.', 'クロバネが {明|あ}かりを つけて、{待|ま}っているよ。'], yes: ['Go to Karasuki', 'カラスキーへ'], bits: 'ember' },
    muenba: { scene: 'assets/img/karasuki/room_13.webp', look: [0.765, 0.27, 0.5], host: 'assets/img/muenba/nuppi_profile.webp', name: 'Leave Muenba?', jp: 'ムエンバを {出|で}る？',
      text: ['The ghosts will wait in the fog.', 'ゴーストは {霧|きり}の {中|なか}で、{待|ま}っているよ。'], yes: ['Go to Karasuki', 'カラスキーへ'], bits: 'orb' },
    grimmerglen: { scene: 'assets/img/karasuki/room_14.webp', look: [0.285, 0.24, 0.56], host: 'assets/img/grimmerglen/marietta/marietta_popup.webp', name: 'Leave Grimmerglen?', jp: 'グリマーグレンを {出|で}る？',
      text: ['Marietta will miss you. Come back soon!', 'マリエッタが さびしがるよ。また {来|き}てね！'], yes: ['Go to Karasuki', 'カラスキーへ'], bits: 'petal' },
  };
  const CANDY = ['#ff6fae', '#8a63e0', '#ff9a4d', '#3fb8a5', '#e0559e', '#5b8def'];

  // Yes: the lights float up for a moment, then the world is told, and fades to
  // black (600 ms) under the popup. The popup itself goes only after that.
  const LIGHTS_MS = 300, GONE_MS = LIGHTS_MS + 600;

  const CSS = `
    @font-face{font-family:'Leave Carved';font-weight:900;font-display:swap;src:url('assets/fonts/cinzel-900.woff2') format('woff2');}
    @font-face{font-family:'Leave Round';font-weight:400;font-display:swap;src:url('assets/fonts/lilita-one-400.woff2') format('woff2');}
    #leave-pop{position:fixed;inset:0;z-index:9300;visibility:hidden;opacity:0;overflow:hidden;transition:opacity .3s,visibility 0s .3s;user-select:none;-webkit-user-select:none;
      --c:#ffc766;--c2:#7be08c;--ink:#fff3d6;--soft:#d5d0bf;--dark:3,6,4;color:var(--ink);font-family:'Century Gothic',Futura,'Hiragino Maru Gothic ProN','Noto Sans JP',sans-serif;}
    #leave-pop.is-open{visibility:visible;opacity:1;transition:opacity .3s;}
    #leave-pop.is-going{visibility:visible;opacity:0;pointer-events:none;transition:opacity .3s ${GONE_MS}ms;}
    .is-going .lv-row{opacity:0;transition:opacity .35s;}
    .is-going .lv-bits i.lv-last{animation:lvLast var(--t) ease-out var(--d) both;}
    @keyframes lvLast{0%{opacity:0;transform:translate(0,14px);}25%{opacity:1;}100%{opacity:0;transform:translate(var(--dx),-110px);}}
    .lv-back{position:absolute;inset:0;background:radial-gradient(circle at 30% 48%,rgba(var(--dark),.72),rgba(var(--dark),.95) 62%);}
    .lv-row{position:absolute;inset:0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:center;gap:3vw;box-sizing:border-box;overflow-y:auto;overscroll-behavior:contain;pointer-events:none;
      padding:max(12px,env(safe-area-inset-top)) max(24px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(24px,env(safe-area-inset-left));}
    .lv-art{position:relative;justify-self:end;width:min(42vw,68vh,500px);aspect-ratio:1;}
    #leave-pop.is-open .lv-art{animation:lvCome .6s cubic-bezier(.2,1.35,.35,1) both;}
    @keyframes lvCome{from{opacity:0;transform:scale(.2) rotate(-8deg);}to{opacity:1;transform:none;}}
    .lv-glow{position:absolute;inset:-16%;border-radius:50%;background:radial-gradient(circle,var(--c),transparent 68%);opacity:.5;animation:lvBreathe 3.4s ease-in-out infinite;}
    @keyframes lvBreathe{50%{opacity:.75;transform:scale(1.05);}}
    .lv-rim,.lv-view{position:absolute;inset:0;}
    .lv-view{overflow:hidden;background:#0b1512;}
    .lv-view img{position:absolute;max-width:none;filter:brightness(1.3) saturate(1.15);opacity:0;transition:opacity .4s;}
    .lv-view img.is-in{opacity:1;}
    .lv-host{position:absolute;left:-14%;bottom:-7%;height:66%;max-width:80%;object-fit:contain;filter:drop-shadow(0 6px 10px rgba(0,0,0,.65)) drop-shadow(0 0 12px var(--c));transform-origin:50% 100%;}
    #leave-pop.is-open .lv-host{animation:lvHop .6s cubic-bezier(.2,1.5,.4,1) .35s both,lvWave 2.4s ease-in-out 1s infinite;}
    @keyframes lvHop{from{opacity:0;transform:translateY(60%) scale(.6);}to{opacity:1;transform:none;}}
    @keyframes lvWave{0%,100%{transform:rotate(-3deg);}50%{transform:rotate(4deg) translateY(-2%);}}
    .lv-text{pointer-events:auto;max-width:30em;min-width:0;}
    .lv-name{margin:0;font-weight:400;font-size:clamp(30px,min(8.6vh,5.2vw),62px);line-height:1.08;text-wrap:balance;}
    .lv-name b{display:inline-block;white-space:nowrap;font-weight:inherit;}
    .lv-name span{display:inline-block;}
    #leave-pop.is-open .lv-name span{animation:lvLetter .5s cubic-bezier(.2,1.6,.4,1) both,lvFloat 3.6s ease-in-out infinite;animation-delay:calc(var(--i)*32ms + .25s),calc(var(--i)*-.45s);}
    @keyframes lvLetter{from{opacity:0;translate:0 -.8em;scale:1.7;}to{opacity:1;translate:0 0;scale:1;}}
    @keyframes lvFloat{0%,100%{transform:translateY(0) rotate(-1.5deg);}50%{transform:translateY(-.07em) rotate(1.5deg);}}
    .lv-jp{margin:6px 0 0;font-size:clamp(16px,2.9vh,21px);font-weight:700;line-height:1.9;}
    .lv-en{margin:12px 0 0;font-size:clamp(18px,3.4vh,24px);line-height:1.4;text-wrap:balance;}
    .lv-enJp{margin:4px 0 0;color:var(--soft);font-size:clamp(14px,2.5vh,18px);line-height:2;text-wrap:balance;}
    .lv-jp,.lv-enJp{word-break:keep-all;overflow-wrap:anywhere;}
    .lv-text rt{font-size:.6em;}
    .lv-go{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-top:18px;}
    .lv-go button{min-height:54px;min-width:110px;padding:8px 26px;border:0;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;font-family:inherit;font-weight:700;font-size:18px;line-height:1.2;transition:transform .12s;}
    .lv-go small{display:block;margin-top:2px;font-size:13px;font-weight:600;}
    .lv-go button:active{transform:translateY(3px) scale(.97);}
    .lv-go button:focus-visible{outline:3px solid #fff;outline-offset:3px;}
    .lv-yes{border-radius:30px;background:linear-gradient(#ffe9a8,var(--c));color:#241603;box-shadow:0 5px 0 rgba(0,0,0,.45),0 0 26px -2px var(--c);}
    .lv-no{border-radius:30px;background:rgba(255,255,255,.1);color:var(--ink);box-shadow:inset 0 0 0 2px rgba(255,255,255,.38);}
    .lv-bits{position:absolute;inset:0;overflow:hidden;pointer-events:none;}
    .lv-bits i{position:absolute;left:var(--x);top:var(--y);width:var(--s);height:var(--s);border-radius:50%;opacity:0;background:var(--k);animation:lvUp var(--t) linear var(--d) infinite;}
    @keyframes lvUp{0%{opacity:0;transform:translate(0,20px);}20%,70%{opacity:.9;}100%{opacity:0;transform:translate(var(--dx),-150px);}}

    /* Karasuki: a hole in the roots, fireflies, carved gold letters */
    .is-karasuki .lv-rim{inset:-4%;border-radius:48% 52% 45% 55%/58% 54% 46% 42%;background:conic-gradient(from 20deg,#2a1c10,#6b4a28,#22160c,#59401f,#1d130a,#74522c,#2a1c10);box-shadow:0 0 0 3px #140c06,0 0 40px rgba(255,190,90,.5);}
    .is-karasuki .lv-view{border-radius:47% 53% 46% 54%/57% 55% 45% 43%;box-shadow:inset 0 0 34px 10px #000;}
    .is-karasuki .lv-name{font-family:'Leave Carved',Georgia,serif;font-weight:900;color:#ffe3a0;text-shadow:0 2px 0 #4a3210,0 0 26px rgba(255,190,90,.75);}
    .is-karasuki .lv-bits i{box-shadow:0 0 12px 3px var(--k);}
    .is-karasuki .lv-host{height:50%;left:-8%;bottom:-6%;}

    /* Utsuroba: the round temple window, a lantern flame, brushed letters */
    #leave-pop.is-utsuroba{--c:#ffb648;--c2:#a77bff;--ink:#ffedc9;--soft:#c9bfe0;--dark:6,4,18;}
    .is-utsuroba .lv-rim{inset:-5%;border-radius:50%;background:repeating-conic-gradient(#3a1410 0 14deg,#5c2018 14deg 15deg);box-shadow:0 0 0 4px #1b0806,0 0 0 8px #c08a3a,0 0 50px rgba(255,170,60,.55);}
    .is-utsuroba .lv-view{border-radius:50%;box-shadow:0 0 0 4px #c08a3a;}
    .is-utsuroba .lv-view::after{content:'';position:absolute;inset:0;border-radius:50%;box-shadow:inset 0 0 40px 12px rgba(6,2,14,.85);}
    .is-utsuroba .lv-name{font-family:'Shippori Mincho B1','Hiragino Mincho ProN',Georgia,serif;font-weight:800;color:#ffd98a;text-shadow:0 0 5px rgba(255,140,40,.8),0 0 30px rgba(255,150,40,.7),0 3px 0 #451c08;animation:lvFlame 2.7s ease-in-out infinite;}
    @keyframes lvFlame{0%,100%{opacity:1;}45%{opacity:.84;}60%{opacity:.97;}74%{opacity:.88;}}
    .is-utsuroba .lv-host{height:84%;left:-10%;}
    .is-utsuroba .lv-yes,.is-utsuroba .lv-no{border-radius:8px;}
    .is-utsuroba .lv-yes{background:linear-gradient(#e2593a,#a82a18);color:#fff3da;box-shadow:0 5px 0 #4c0f08,0 0 26px -2px #ff7a3a,inset 0 0 0 2px #e8b45c;}
    .is-utsuroba .lv-bits i{box-shadow:0 0 9px 2px #ff8a2a;}

    /* Muenba: a hole in the fog, green light, letters that will not stand still */
    #leave-pop.is-muenba{--c:#5dffa4;--c2:#b98cff;--ink:#effff5;--soft:#b2d4c1;--dark:2,10,8;}
    .is-muenba .lv-rim{inset:-11%;border-radius:50%;background:radial-gradient(circle,transparent 52%,rgba(150,255,200,.34) 60%,transparent 71%);animation:lvFog 7s linear infinite;}
    .is-muenba .lv-rim::after{content:'';position:absolute;inset:5%;border-radius:44% 56% 60% 40%;border:9px solid rgba(190,150,255,.24);filter:blur(7px);}
    @keyframes lvFog{0%{transform:rotate(0) scale(1.02,.96);}50%{transform:rotate(180deg) scale(.96,1.04);}100%{transform:rotate(360deg) scale(1.02,.96);}}
    .is-muenba .lv-view{background:none;-webkit-mask:radial-gradient(circle,#000 48%,transparent 70%);mask:radial-gradient(circle,#000 48%,transparent 70%);}
    .is-muenba .lv-name{font-family:'Leave Round',sans-serif;letter-spacing:.02em;color:#f4fff8;text-shadow:0 0 6px rgba(140,255,180,.95),0 0 26px rgba(93,255,164,.8),0 12px 22px rgba(63,214,130,.5);}
    #leave-pop.is-muenba.is-open .lv-name span{animation-name:lvLetter,lvHaunt;}
    @keyframes lvHaunt{0%,100%{transform:translateY(3px) rotate(-4deg);}50%{transform:translateY(-6px) rotate(4deg);}}
    .is-muenba .lv-yes{background:linear-gradient(#d3ffe4,#54e896);color:#04240f;box-shadow:0 5px 0 #0c5a32,0 0 30px -2px #5dffa4;}
    .is-muenba .lv-bits i{background:radial-gradient(circle at 35% 30%,#fff,var(--k) 45%,transparent 72%);}

    /* Grimmerglen: a flower window with a sugar rim, candy letters, petals */
    #leave-pop.is-grimmerglen{--c:#ff8fc4;--c2:#ffd76e;--ink:#4b2a66;--soft:#7d5a93;--dark:255,226,242;}
    .is-grimmerglen .lv-back{background:radial-gradient(circle at 30% 48%,#fff6fb,#ffd9ec 46%,#d9c4ff);opacity:.96;}
    .is-grimmerglen .lv-rim{inset:-5%;background:#fff;clip-path:url(#lv-flower);}
    .is-grimmerglen .lv-view{clip-path:url(#lv-flower);}
    .is-grimmerglen .lv-glow{opacity:.8;}
    .is-grimmerglen .lv-name{font-family:'Leave Round',sans-serif;}
    .is-grimmerglen .lv-name span{color:var(--k);-webkit-text-stroke:.15em #fff;paint-order:stroke fill;filter:drop-shadow(0 .06em 0 rgba(106,75,179,.4));}
    #leave-pop.is-grimmerglen.is-open .lv-name span{animation-name:lvLetter,lvJelly;}
    @keyframes lvJelly{0%,100%{transform:rotate(-3deg);}30%{transform:translateY(-.08em) scale(.95,1.07);}60%{transform:rotate(3deg) scale(1.06,.94);}}
    .is-grimmerglen .lv-yes{background:linear-gradient(#ff9fcf,#e0408f);color:#fff;text-shadow:0 1px 2px rgba(110,10,70,.6);box-shadow:0 6px 0 #a3246a,0 12px 20px rgba(224,64,143,.4),inset 0 3px 0 rgba(255,255,255,.5);}
    .is-grimmerglen .lv-no{background:#fff;color:#6a4bb3;box-shadow:0 6px 0 #cdb8f2,inset 0 0 0 2px #d9c8fa;}
    .is-grimmerglen .lv-go button:focus-visible{outline-color:#6a4bb3;}
    .is-grimmerglen .lv-host{filter:drop-shadow(0 6px 8px rgba(120,50,110,.4));}
    .is-grimmerglen .lv-bits i{border-radius:80% 0 80% 0;animation-name:lvPetal;}
    @keyframes lvPetal{0%{opacity:0;transform:translate(0,-60px) rotate(0);}15%,75%{opacity:.95;}100%{opacity:0;transform:translate(var(--dx),190px) rotate(420deg);}}

    @media (max-aspect-ratio:1/1){
      .lv-row{grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto;align-content:center;justify-items:center;gap:30px;text-align:center;}
      .lv-art{justify-self:center;width:min(66vw,38vh,420px);}
      .lv-name{font-size:clamp(32px,9.4vw,60px);}
      .lv-go{justify-content:center;}
    }
    @media (max-height:430px){.lv-go{margin-top:10px;}.lv-go button{min-height:48px;padding:6px 22px;}.lv-en{margin-top:6px;}.lv-jp{margin-top:2px;line-height:1.7;}.lv-enJp{margin-top:0;line-height:1.8;}}
    @media (prefers-reduced-motion:reduce){#leave-pop,#leave-pop *{animation:none!important;transition:none!important;}.lv-bits{display:none;}}`;

  // Eight round petals and a middle, for clip-path.
  const flower = () => Array.from({ length: 8 }, (_, i) => {
    const a = i / 8 * Math.PI * 2;
    return `<circle cx="${(0.5 + Math.cos(a) * 0.32).toFixed(3)}" cy="${(0.5 + Math.sin(a) * 0.32).toFixed(3)}" r=".18"/>`;
  }).join('') + '<circle cx=".5" cy=".5" r=".36"/>';
  const BITS = { fly: ['#ffd76e', '#a8ff9a', 18], ember: ['#ffc04a', '#ff7a3a', 20], orb: ['#8affbe', '#c9a4ff', 16], petal: ['#ff9fcf', '#ffd98a', 20] };

  const ruby = text => text.replace(/\{([^|}]+)\|([^}]+)\}/g, '<ruby>$1<rt>$2</rt></ruby>');
  const sound = name => { if (root.UtsuSfx && typeof root.UtsuSfx[name] === 'function') root.UtsuSfx[name](); };
  const $ = c => el.querySelector(c);
  let el = null, id = '', leaving = false, current = null, readyAt = 0, before = null, stepOff = false, goneTimer = 0, warm = null;

  function build() {
    const doc = root.document, style = doc.createElement('style');
    style.textContent = CSS; doc.head.appendChild(style);
    el = doc.createElement('section');
    el.id = 'leave-pop';
    [['role', 'dialog'], ['aria-modal', 'true'], ['aria-labelledby', 'leave-name']].forEach(p => el.setAttribute(...p));
    el.innerHTML = `<svg width="0" height="0" aria-hidden="true" style="position:absolute"><clipPath id="lv-flower" clipPathUnits="objectBoundingBox">${flower()}</clipPath></svg>
      <div class="lv-back"></div><div class="lv-bits" aria-hidden="true"></div>
      <div class="lv-row"><div class="lv-art" aria-hidden="true"><div class="lv-glow"></div><div class="lv-rim"></div><div class="lv-view"></div></div>
      <div class="lv-text"><h2 class="lv-name" id="leave-name"></h2><p class="lv-jp" lang="ja"></p><p class="lv-en"></p><p class="lv-enJp" lang="ja"></p>
      <div class="lv-go"><button type="button" class="lv-yes"></button><button type="button" class="lv-no">Stay<small lang="ja">ここに いる</small></button></div></div></div>`;
    doc.body.appendChild(el);
    $('.lv-back').addEventListener('click', close);
    $('.lv-no').addEventListener('click', close);
    $('.lv-yes').addEventListener('click', go);
    // The world behind must not hear these taps or keys.
    ['click', 'pointerdown', 'mousedown', 'touchstart', 'touchend'].forEach(t => el.addEventListener(t, e => e.stopPropagation(), { passive: true }));
    doc.addEventListener('keydown', e => {
      if (!current) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      e.preventDefault();
      (doc.activeElement === $('.lv-yes') ? $('.lv-no') : $('.lv-yes')).focus();
    });
  }

  function dress(id, options) {
    const w = WORLDS[id], doc = root.document, [k1, k2, count] = BITS[w.bits], rnd = (a, b) => a + Math.random() * (b - a);
    let i = 0;
    $('.lv-name').setAttribute('aria-label', w.name);
    $('.lv-name').innerHTML = w.name.split(' ').map(part => `<b aria-hidden="true">${[...part].map(c => `<span style="--i:${i};--k:${CANDY[i++ % CANDY.length]}">${c}</span>`).join('')}</b>`).join(' ');
    $('.lv-jp').innerHTML = ruby(w.jp);
    $('.lv-en').textContent = w.text[0];
    $('.lv-enJp').innerHTML = ruby(w.text[1]);
    $('.lv-yes').innerHTML = `${w.yes[0]}<small lang="ja">${w.yes[1]}</small>`;
    const picture = (src, name) => { const img = doc.createElement('img'); img.alt = ''; img.className = name; img.addEventListener('load', () => img.classList.add('is-in')); img.src = src; return img; };
    $('.lv-view').replaceChildren(picture(w.scene, ''));
    const [x, y, h] = w.look, part = (at, size, mid) => Math.min(size - 1, Math.max(0, at * size - mid)) * -100;
    Object.assign($('.lv-view img').style, { height: `${100 / h}%`, width: `${150 / h}%`, left: `${part(x, 1.5 / h, 0.56)}%`, top: `${part(y, 1 / h, 0.44)}%` });
    const old = $('.lv-host'); if (old) old.remove();
    const host = w.host || options.booha;
    if (host) $('.lv-art').appendChild(picture(host, 'lv-host'));
    $('.lv-bits').innerHTML = Array.from({ length: count }, (_, n) =>
      `<i style="--x:${rnd(2, 96).toFixed(1)}%;--y:${rnd(12, 92).toFixed(1)}%;--s:${rnd(5, w.bits === 'orb' || w.bits === 'petal' ? 20 : 9).toFixed(1)}px;--k:${n % 3 ? k1 : k2};--t:${rnd(3.5, 7).toFixed(2)}s;--d:${rnd(-6, 0).toFixed(2)}s;--dx:${rnd(-50, 50).toFixed(0)}px"></i>`).join('');
  }

  function open(world, options = {}) {
    if (!WORLDS[world] || current || leaving) return false;
    id = world;
    if (!el) build();
    clearTimeout(goneTimer);
    dress(id, options);
    current = options;
    readyAt = root.performance.now() + 450;            // the tap that opened it cannot answer it
    before = root.document.activeElement;
    el.className = `is-${id} is-open`;
    $('.lv-row').scrollTop = 0;
    $('.lv-no').focus({ preventScroll: true });
    sound('popupOpen');
    return true;
  }
  const waiting = () => !current || root.performance.now() < readyAt;
  function close() {
    if (waiting()) return;
    const { onClose } = current;
    current = null; stepOff = true;
    el.classList.remove('is-open');
    if (before && before.focus && root.document.contains(before)) before.focus({ preventScroll: true });
    sound('popupClose');
    if (onClose) onClose();
  }
  // A last little cloud of the world's lights, around where the window was.
  function lights() {
    const [k1, k2] = BITS[WORLDS[id].bits], big = /orb|petal/.test(WORLDS[id].bits), rnd = (a, b) => a + Math.random() * (b - a);
    $('.lv-bits').innerHTML = Array.from({ length: 34 }, (_, n) =>
      `<i class="lv-last" style="--x:${rnd(6, 92).toFixed(1)}%;--y:${rnd(22, 88).toFixed(1)}%;--s:${rnd(6, big ? 20 : 11).toFixed(1)}px;--k:${n % 3 ? k1 : k2};--t:${rnd(0.55, 0.8).toFixed(2)}s;--d:${rnd(0, 0.18).toFixed(2)}s;--dx:${rnd(-45, 45).toFixed(0)}px"></i>`).join('');
  }
  // The world fades to black behind it and changes the page.
  function go() {
    if (waiting()) return;
    const { onYes } = current;
    current = null; stepOff = true; leaving = true;
    el.classList.remove('is-open'); el.classList.add('is-going');
    lights();
    goneTimer = setTimeout(() => el.classList.remove('is-going'), GONE_MS + 350);
    sound('buttonPress');
    setTimeout(() => { leaving = false; if (onYes) onYes(); }, LIGHTS_MS);
  }
  function ready(inside, id) {
    if (id && !warm) {                                 // the pictures are there before the popup is
      warm = [WORLDS[id].scene, WORLDS[id].host].filter(Boolean).map(src => { const img = new root.Image(); img.src = src; return img; });
    }
    if (!inside) stepOff = false;
    return !!inside && !stepOff;
  }

  root.BoohaLeave = Object.freeze({ WORLDS, open, close, ready, isOpen: () => !!current || leaving });
})(typeof window !== 'undefined' ? window : globalThis);
