/*
 * The screens between things, dressed for the world they are in.
 *
 *   BoohaWait  while a page checks who is playing and brings the save from the
 *              cloud. js/token.js loads this file; it opens by itself while <html>
 *              has the class token-checking, and js/sync-client.js holds it open
 *              during a restore.
 *                hold(why) / release(why)   open while anyone holds it
 *                stop({ en, jp, noteEn, noteJp, button, onTap })   it cannot go on: say why
 *   BoohaTurn  "turn your phone": the room lies on its side and somebody in it
 *              keeps trying to sit up (the idea is js/karasuki-turn.js's, which
 *              Karasuki keeps). The page decides when it shows.
 *                dress(element, world, { fade })   face(element, 'side' or 'up')
 *
 * The figures are drawn here, so they never wait for a picture. The room behind
 * them fades in if it arrives.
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
    home: { pic: 'menu/pre-boo-forest', turnPic: 'maze', who: 'booha', bits: 'fly', turn: ['The maze is sideways.', 'めいろが よこむきだよ。'],
      lines: [['Booha is coming!', 'ブーハーが くるよ！'], ['Follow the little lights.', 'ちいさな ひかりに ついてきてね。']] },
    karasuki: { pic: 'karasuki/room_01', who: 'eyes', bits: 'fly', turn: ['The forest is sideways.', '{森|もり}が よこむきだよ。'],
      lines: [['The forest is waking up.', '{森|もり}が おきるよ。'], ['Somebody sees you.', 'だれかが みているよ。']] },
    utsuroba: { pic: 'utsuroba/room_03', who: 'lantern', bits: 'ember', turn: ['The lanterns are sideways.', 'ちょうちんが よこむきだよ。'],
      lines: [['Kurobane is lighting the lanterns.', 'クロバネが {明|あ}かりを つけているよ。'], ['Shh. The lanterns are waking up.', 'しーっ。ちょうちんが おきるよ。']] },
    muenba: { pic: 'muenba/room_01', who: 'flames', bits: 'orb', turn: ['The ghosts are sideways.', 'ゴーストが よこむきだよ。'],
      lines: [['The fog is opening.', '{霧|きり}が ひらくよ。'], ['The ghosts can hear you.', 'ゴーストに きこえているよ。']] },
    grimmerglen: { pic: 'grimmerglen/room_01', who: 'flower', bits: 'petal', turn: ['The flowers are sideways.', 'お{花|はな}が よこむきだよ。'],
      lines: [['The flowers are opening.', 'お{花|はな}が ひらくよ。'], ['Marietta is putting on her shoes.', 'マリエッタが くつを はいているよ。']] },
    millersburg: { pic: 'millersburg/room_01', who: 'pumpkin', bits: 'leaf', turn: ['The pumpkins are sideways.', 'かぼちゃが よこむきだよ。'],
      lines: [['The pumpkins are waking up.', 'かぼちゃが おきるよ。'], ['The leaves are dancing.', 'はっぱが おどっているよ。']] },
    akiya: { pic: 'akiya/roka', who: 'torch', bits: 'dust', turn: ['The house is sideways.', 'おうちが よこむきだよ。'],
      lines: [['Who turned off the lights?', 'だれが {明|あ}かりを けしたの？'], ['Stay close to the light.', '{明|あ}かりの そばに いてね。']] },
    happy: { pic: '../happy_house/entry', who: 'bulb', bits: 'dust', turn: ['The house is sideways.', 'おうちが よこむきだよ。'],
      lines: [['Somebody is at the door.', 'ドアに だれか いるよ。'], ['Keep the light on.', '{明|あ}かりを けさないでね。']] },
    talk: { pic: 'talk-time/hallway', who: 'house', bits: 'ember', turn: ['The house is sideways.', 'おうちが よこむきだよ。'],
      lines: [['Knock, knock!', 'コンコン！'], ['Somebody is home.', 'だれか いるよ。']] },
    arcade: { pic: 'blitz/records-backdrop', who: 'marquee', bits: 'fly', turn: ['The game is sideways.', 'ゲームが よこむきだよ。'],
      lines: [['Waking up the machines!', 'ゲームを おこしているよ！'], ['Get your coins ready!', 'コインを よういしてね！']] },
  };
  const PAGES = [[/karasuki/, 'karasuki'], [/utsuroba/, 'utsuroba'], [/muenba/, 'muenba'], [/grimmerglen/, 'grimmerglen'], [/millersburg/, 'millersburg'],
    [/akiya/, 'akiya'], [/happy_house/, 'happy'], [/talk-time/, 'talk'],
    [/booha_(invaders|blocks|destruction)|feed_booha|booha-dash|arcade|liar_machine|tug_o_war|snap/, 'arcade']];
  const worldOf = path => {
    const file = String(path || '').replace(/^\/the-booha-adventure/, '');
    const hit = PAGES.find(([name]) => name.test(file));
    return hit ? hit[1] : 'home';
  };

  const BITS = { fly: ['#ffd76e', '#a8ff9a'], ember: ['#ffc04a', '#ff7a3a'], orb: ['#8affbe', '#c9a4ff'], petal: ['#ff9fcf', '#ffd98a'], leaf: ['#e8772e', '#c93f24'], dust: ['#cfd8d2', '#f3e6bd'] };
  const SVG = (box, inside) => `<svg viewBox="${box}">${inside}</svg>`;
  const ghost = () => `<img alt="" src="${BASE}assets/img/booha_ghost.webp">`;
  const WHO = {
    booha: ghost,
    eyes: () => '<b></b><i></i><i></i>',
    flames: () => [0, 1, 2].map(i => `<i style="--n:${i}">${SVG('0 0 40 60', '<path d="M20 2C24 16 37 24 37 40a17 17 0 0 1-34 0C3 28 14 22 20 2Z"/><circle cx="14" cy="39" r="3"/><circle cx="26" cy="39" r="3"/>')}</i>`).join(''),
    lantern: () => SVG('0 0 100 130', '<path d="M50 0V16" stroke="#c08a3a" stroke-width="3"/><rect x="34" y="14" width="32" height="8" rx="2" fill="#2a0f0a"/><path class="paper" d="M34 22C6 32 6 88 34 98H66C94 88 94 32 66 22Z" fill="#e2492c"/><path d="M20 38H80M13 52H87M13 67H87M20 82H80" stroke="#7c1c10" stroke-width="2" opacity=".6"/><ellipse class="flame" cx="50" cy="62" rx="20" ry="30" fill="#ffe9a0"/><rect x="34" y="97" width="32" height="8" rx="2" fill="#2a0f0a"/><path d="M50 105V128M44 105V122M56 105V122" stroke="#c08a3a" stroke-width="2.5"/>'),
    flower: () => SVG('-60 -60 120 120', `<g class="petals">${Array.from({ length: 8 }, (_, i) => `<ellipse cx="0" cy="-32" rx="15" ry="24" fill="${['#ff8fc4', '#ffc2de', '#c9a6ff', '#ffd76e'][i % 4]}" stroke="#fff" stroke-width="3" transform="rotate(${i * 45})"/>`).join('')}</g><circle r="19" fill="#ffe27a" stroke="#fff" stroke-width="3"/><g class="blink"><circle cx="-6" cy="-2" r="2.6" fill="#6a4bb3"/><circle cx="6" cy="-2" r="2.6" fill="#6a4bb3"/></g><path d="M-5 5Q0 10 5 5" fill="none" stroke="#6a4bb3" stroke-width="2.2" stroke-linecap="round"/>`),
    pumpkin: () => SVG('0 0 120 110', '<path d="M56 24C54 12 62 6 70 4L74 12C67 14 66 18 67 26Z" fill="#5c6b2e"/><ellipse cx="60" cy="64" rx="52" ry="42" fill="#c9551a"/><ellipse cx="60" cy="64" rx="35" ry="43" fill="#e2701f"/><ellipse cx="60" cy="64" rx="16" ry="43" fill="#f08a2e"/><g class="face" fill="#ffe27a"><path d="M32 58L42 42L52 58ZM68 58L78 42L88 58Z"/><path d="M28 70Q60 82 92 70Q84 96 60 96Q36 96 28 70Z"/></g><path d="M48 75V83H57V77M66 95V87H75V93" fill="#e2701f"/>'),
    torch: () => '<i></i>',
    bulb: () => SVG('0 0 60 150', '<path d="M30 0V78" stroke="#2c2618" stroke-width="3"/><rect x="21" y="76" width="18" height="16" rx="3" fill="#6b5a34"/><path class="flame" d="M22 92C22 102 8 106 8 122a22 22 0 0 0 44 0C52 106 38 102 38 92Z" fill="#ffe9a0"/>'),
    house: () => `<img alt="" src="${BASE}assets/img/talk-time/house.webp">`,
    marquee: () => Array.from({ length: 14 }, (_, i) => `<i style="--a:${(i * 360 / 14).toFixed(1)}deg;--n:${i % 2}"></i>`).join('') + ghost(),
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
    .bs-dark{position:absolute;inset:0;background:radial-gradient(circle at 50% 38%,rgba(var(--dark),.12),rgba(var(--dark),.72) 52%,rgba(var(--dark),.95));}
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

    .bs-home .bs-who img,.bs-arcade .bs-who img{filter:drop-shadow(0 0 16px rgba(255,214,110,.7));}
    .bs-karasuki{--bg:#020406;--dark:2,5,8;}
    .bs-karasuki .bs-line,.bs-karasuki .bs-big,.bs-home .bs-line,.bs-home .bs-big{font-family:'Booha Carved',Georgia,serif;font-weight:900;color:#ffe3a0;}
    .bs-home .bs-line,.bs-karasuki .bs-line{font-size:clamp(21px,min(5.2vw,7.4vh),50px);}
    .bs-karasuki .bs-who{animation:none;}
    .bs-karasuki .bs-who::before{display:none;}
    .bs-karasuki .bs-who b{position:absolute;inset:-25% -20% -60%;background:radial-gradient(ellipse 20% 21% at 50% 38%,rgba(1,3,5,.96) 55%,transparent 100%),radial-gradient(ellipse 46% 46% at 50% 88%,rgba(1,3,5,.94) 45%,transparent 100%);}
    .bs-karasuki .bs-who i{position:absolute;top:26%;left:24%;width:34%;height:34%;background:radial-gradient(circle,#fff6de 0,#ffe3a6 9%,rgba(255,196,112,.55) 20%,rgba(255,176,84,.16) 44%,transparent 68%);animation:bsBlink 3.8s linear infinite;}
    .bs-karasuki .bs-who i+i{left:50%;}
    @keyframes bsBlink{0%,46%,50%,54%,100%{transform:none;opacity:1;}48%,52%{transform:scaleY(.4);opacity:0;}}

    .bs-utsuroba{--c:#ffb648;--ink:#ffedc9;--soft:#d6cbe8;--bg:#080414;--dark:6,4,18;}
    .bs-utsuroba .bs-line,.bs-utsuroba .bs-big{font-family:'Shippori Mincho B1','Hiragino Mincho ProN',Georgia,serif;font-weight:800;color:#ffd98a;}
    .bs-utsuroba .bs-line{font-size:clamp(22px,min(5.4vw,7.4vh),50px);}
    .bs-utsuroba .bs-who,.bs-happy .bs-who{transform-origin:50% -30%;animation-name:bsSwing;}
    @keyframes bsSwing{0%,100%{transform:rotate(-8deg);}50%{transform:rotate(8deg);}}
    .bs .flame{filter:blur(3px);transform-origin:50% 60%;transform-box:fill-box;animation:bsFlame 1.7s ease-in-out infinite;}
    @keyframes bsFlame{0%,100%{opacity:.95;transform:none;}35%{opacity:.7;transform:scale(.93,1.06);}60%{opacity:1;}80%{opacity:.78;transform:scale(1.05,.95);}}

    .bs-muenba{--c:#5dffa4;--ink:#effff5;--soft:#b9dcc8;--bg:#030b08;--dark:2,10,8;}
    .bs-muenba .bs-who{animation:bsRing 9s linear infinite;}
    .bs-muenba .bs-who i{position:absolute;left:34%;top:28%;width:32%;height:46%;transform:rotate(calc(var(--n)*120deg)) translateY(-78%) rotate(calc(var(--n)*-120deg));}
    .bs-muenba .bs-who svg{fill:#9dffcb;filter:drop-shadow(0 0 10px #5dffa4);animation:bsRing 9s linear infinite reverse;}
    .bs-muenba .bs-who i:nth-child(2) svg{fill:#d3b6ff;filter:drop-shadow(0 0 10px #b98cff);}
    .bs-muenba .bs-who circle{fill:#04240f;}
    @keyframes bsRing{to{transform:rotate(360deg);}}
    .bs-muenba .bs-room::after{content:'';position:absolute;inset:-10% -60%;background:radial-gradient(ellipse 26% 16% at 28% 62%,rgba(190,235,212,.32),transparent),radial-gradient(ellipse 30% 18% at 68% 46%,rgba(190,235,212,.26),transparent),radial-gradient(ellipse 22% 14% at 50% 80%,rgba(200,180,255,.22),transparent);animation:bsFog 11s ease-in-out infinite alternate;pointer-events:none;}
    @keyframes bsFog{from{transform:translateX(-14%);}to{transform:translateX(14%);}}

    .bs-grimmerglen{--c:#ff8fc4;--ink:#4b2a66;--soft:#6d4a85;--bg:#ffe3f1;--dark:255,236,247;}
    .bs-grimmerglen .bs-dark{background:radial-gradient(circle at 50% 38%,rgba(255,240,249,.25),rgba(255,226,242,.8) 56%,rgba(240,222,255,.96));}
    .bs-grimmerglen .bs-line,.bs-grimmerglen .bs-big{color:#e0408f;text-shadow:none;}
    .bs-grimmerglen .bs-line span,.bs-grimmerglen .bs-big{-webkit-text-stroke:.15em #fff;paint-order:stroke fill;filter:drop-shadow(0 .06em 0 rgba(106,75,179,.4));}
    .bs-grimmerglen .bs-line b:nth-of-type(3n+2) span{color:#8a63e0;}
    .bs-grimmerglen .bs-line b:nth-of-type(3n) span{color:#e8772e;}
    .bs-grimmerglen .petals{animation:bsBloom 3.6s ease-in-out infinite;}
    @keyframes bsBloom{0%,100%{transform:rotate(-30deg) scale(.62);}50%{transform:rotate(30deg) scale(1.06);}}
    .bs .blink{animation:bsWink 3.6s linear infinite;}
    @keyframes bsWink{0%,44%,48%,100%{transform:none;}46%{transform:scaleY(.1);}}
    .bs-grimmerglen .bs-go{background:linear-gradient(#ff9fcf,#d1347f);color:#fff;box-shadow:0 5px 0 #a3246a;}

    .bs-millersburg{--c:#ffb45a;--ink:#fff3db;--soft:#eed5ae;--bg:#160c05;--dark:20,10,4;}
    .bs-millersburg .bs-line,.bs-millersburg .bs-big{font-family:Georgia,serif;font-weight:700;color:#ffd9a0;}
    .bs-millersburg .bs-line{font-size:clamp(23px,min(5.6vw,7.6vh),52px);}
    .bs-millersburg .face{animation:bsFlame 1.9s ease-in-out infinite;filter:drop-shadow(0 0 7px #ffb347);}

    .bs-akiya{--c:#dfe9d2;--ink:#e9efe8;--soft:#b7c4bd;--bg:#050707;--dark:3,5,5;}
    .bs-akiya .bs-line,.bs-akiya .bs-big{font-family:Georgia,'Hiragino Mincho ProN',serif;letter-spacing:.03em;text-shadow:0 2px 10px #000;}
    .bs-akiya .bs-dark{inset:-100%;background:radial-gradient(circle at 50% 46%,rgba(255,244,200,.2) 0,rgba(3,5,5,.1) calc(var(--u)*17),rgba(3,5,5,.95) calc(var(--u)*30));animation:bsSweep 7s ease-in-out infinite;}
    @keyframes bsSweep{0%,100%{transform:translate(-15%,0);}30%{transform:translate(8%,-4%);}45%{transform:translate(6%,2%);}75%{transform:translate(17%,1%);}}
    .bs-akiya .bs-who{display:none;}
    .bs-happy{--c:#ffd966;--ink:#fff6d8;--bg:#050402;--dark:5,4,2;}
    .bs-happy .bs-line,.bs-happy .bs-big{font-family:Georgia,serif;font-weight:700;}
    .bs-talk{--c:#f3b45a;--ink:#ffe9c4;--bg:#07060b;--dark:7,6,11;}
    .bs-talk .bs-line,.bs-talk .bs-big{font-family:'Avenir Next','Century Gothic',system-ui,sans-serif;font-weight:700;}
    .bs-talk .bs-who{animation:none;}
    .bs-talk .bs-who img{animation:bsFlameLight 2.8s ease-in-out infinite;}
    @keyframes bsFlameLight{0%,100%{filter:brightness(1.05) drop-shadow(0 0 12px rgba(255,180,80,.5));}50%{filter:brightness(1.4) drop-shadow(0 0 26px rgba(255,190,90,.9));}}

    .bs-arcade{--c:#ffd94a;--ink:#fff;--soft:#c4e2ff;--bg:#0d1230;--dark:13,12,40;}
    .bs-arcade .bs-line{color:#ffd94a;-webkit-text-stroke:.16em #3a1a5e;paint-order:stroke fill;}
    .bs-arcade .bs-who{animation:none;}
    .bs-arcade .bs-who img{inset:16%;width:68%;height:68%;animation:bsBob 1.6s ease-in-out infinite;}
    .bs-arcade .bs-who i{position:absolute;left:46%;top:46%;width:8%;height:8%;border-radius:50%;background:#ff5fa8;box-shadow:0 0 12px 3px #ff5fa8;transform:rotate(var(--a)) translateY(calc(var(--u)*-22));animation:bsBulb 1s steps(1) calc(var(--n)*-.5s) infinite;}
    .bs-arcade .bs-who i:nth-child(3n){background:#5ff0ff;box-shadow:0 0 12px 3px #5ff0ff;}
    @keyframes bsBulb{50%{opacity:.25;}}

    .bs-petal .bs-bits i,.bs-leaf .bs-bits i{border-radius:80% 0 80% 0;box-shadow:none;animation-name:bsFall;}
    .bs-dust .bs-bits i{box-shadow:none;scale:.5;}

    /* Lying on its side: the room is turned, the words are not. */
    .bs-turn .bs-room{inset:auto;left:50%;top:50%;width:100vh;height:100vw;width:100dvh;height:100dvw;transform:translate(-50%,-50%) rotate(90deg);}
    .bs-turn .bs-dark{background:linear-gradient(90deg,rgba(var(--dark),.15) 40%,rgba(var(--dark),.88) 72%);}
    .bs-turn .bs-who{display:block;left:33%;top:50%;transform-origin:50% 110%;animation:bsTry 5.2s ease-in-out infinite;}
    .bs-turn .bs-line{font-size:clamp(19px,5.6vw,46px);}
    @keyframes bsTry{0%,18%,100%{transform:none;}40%{transform:rotate(-17deg);}46%{transform:rotate(-14deg);}56%{transform:rotate(-21deg);}68%{transform:rotate(3deg);}74%{transform:none;}}
    @media (max-height:480px){.bs-turn .bs-line{font-size:clamp(18px,7vh,30px);}.bs-turn .bs-big{font-size:clamp(30px,13vh,56px);}.bs-turn .bs-who{left:28%;scale:.8;}}
    .bs-fade{display:block!important;visibility:hidden;opacity:0;transition:opacity .55s ease-in,visibility 0s .55s;}
    .bs-fade.is-visible{visibility:visible;opacity:1;transition:none;}
    .bs-fade:not(.is-visible) *{animation:none!important;}
    @media (prefers-reduced-motion:reduce){.bs *,#booha-wait{animation:none!important;transition:none!important;}.bs-bits{display:none;}}`;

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

  function fill(el, id, words, picture) {
    style();
    const w = WORLDS[id], [k1, k2] = BITS[w.bits], rnd = (a, b) => a + Math.random() * (b - a);
    el.classList.add('bs', `bs-${id}`, `bs-${w.bits}`);
    const bits = Array.from({ length: 16 }, (_, i) => `<i style="--x:${rnd(2, 97).toFixed(1)}%;--y:${rnd(18, 92).toFixed(1)}%;--s:${rnd(4, w.bits === 'petal' || w.bits === 'leaf' ? 17 : 9).toFixed(1)}px;--dx:${rnd(-50, 50).toFixed(0)}px;--t:${rnd(4, 8).toFixed(1)}s;--d:-${rnd(0, 8).toFixed(1)}s;--k:${i % 2 ? k1 : k2}"></i>`).join('');
    el.innerHTML = `<div class="bs-room" aria-hidden="true"><img class="bs-pic" alt=""><div class="bs-dark"></div><div class="bs-who">${WHO[w.who]()}</div></div><div class="bs-bits" aria-hidden="true">${bits}</div><div class="bs-words">${words}</div>`;
    const pic = el.querySelector('.bs-pic');
    pic.addEventListener('load', () => pic.classList.add('is-in'), { once: true });
    return { pic, show: () => { if (!pic.getAttribute('src')) pic.setAttribute('src', `${BASE}assets/img/${picture || w.pic}.webp`); } };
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
    el.querySelector('.bs-note').innerHTML = both('Loading your adventure…', 'ぼうけんを よみこみちゅう…');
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
    room.show();
    const lines = WORLDS[world].lines;
    say(el, ...lines[Math.floor(Math.random() * lines.length)]);
    // On <html>, not in <body>: the body is hidden until the check is done, and
    // the worlds empty it when they start.
    doc.documentElement.appendChild(el);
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
    if (holds.size) return;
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
    const room = fill(target, id, `<p class="bs-line"></p><p class="bs-big"></p><p class="bs-jp" lang="ja"></p>`, WORLDS[id].turnPic);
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

  root.BoohaWait = Object.freeze({ hold, release, stop, isOpen: () => !!el, worldOf, WORLDS });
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
