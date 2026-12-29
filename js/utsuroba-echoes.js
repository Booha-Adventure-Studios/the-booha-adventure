/*
 * An echo is found.
 *
 * Utsuroba has three echoes (Kurobane's lantern, the candy, the mirror). There
 * is no counter on screen while walking: this opens only when a Drifter gets a
 * memory back that was still missing this week. The three hang in the dark, the
 * new one catches light, and it goes away by itself. It never blocks a tap.
 *
 *   UtsurobaEchoes.show(echoes, { gate })
 *     echoes: [{ motif, lit, isNew, name }]   in order
 *     gate:   { title } once all three are lit: what opened, and where
 */
(function (root) {
  'use strict';

  const LIGHT = { lantern: '#ffc44d', candy: '#ff7fb0', reflection: '#8fe6ff', window: '#8ff0d0' };
  const PICTURE = {
    lantern: '<path d="M32 6v8M22 14h20M24 14c-9 8-9 28 0 36h16c9-8 9-28 0-36M22 50h20M32 50v8"/><path d="M19 26h26M19 38h26"/><path class="ec-fill" d="M32 24c6 7 5 14 0 16-5-2-6-9 0-16z"/>',
    candy: '<circle cx="32" cy="32" r="13"/><path d="M20 26 7 18l3 14-3 14 13-8M44 26l13-8-3 14 3 14-13-8"/><path class="ec-fill" d="M32 24a8 8 0 1 1-8 8c4 3 9 1 8-8z"/>',
    reflection: '<ellipse cx="32" cy="25" rx="16" ry="19"/><path d="M32 44v14M24 58h16"/><path class="ec-fill" d="M24 26 34 13l5 4-12 16z"/>',
    window: '<path d="M16 54V26a16 16 0 0 1 32 0v28zM32 10v44M16 32h32"/><path class="ec-fill" d="M35 35h10v16H35z"/>',
  };
  const CSS = `
    #echo-found{position:fixed;inset:0;z-index:7600;display:grid;place-content:center;justify-items:center;pointer-events:none;visibility:hidden;opacity:0;transition:opacity .5s,visibility 0s .5s;color:#fff1d2;text-align:center;
      font-family:'Hiragino Maru Gothic ProN','Zen Maru Gothic','Noto Sans JP',sans-serif;background:radial-gradient(ellipse 60% 56% at 50% 48%,rgba(8,4,26,.9),rgba(8,4,26,.62) 60%,transparent 100%);padding:16px;box-sizing:border-box;}
    #echo-found.is-shown{visibility:visible;opacity:1;transition:opacity .3s;}
    .ec-row{display:flex;justify-content:center;gap:clamp(14px,4vw,40px);}
    .ec-one{position:relative;width:clamp(78px,min(21vw,24vh),136px);aspect-ratio:1;border-radius:50%;display:grid;place-items:center;border:2px dashed rgba(255,255,255,.3);color:rgba(255,255,255,.34);box-sizing:border-box;}
    .ec-one:nth-child(2){translate:0 -14%;}
    .ec-one svg{width:62%;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round;overflow:visible;}
    .ec-fill{fill:none;stroke:none;}
    .ec-one.is-lit{border:0;color:#fffaf0;background:radial-gradient(circle at 34% 26%,rgba(255,255,255,.95),transparent 40%),radial-gradient(circle at 50% 40%,transparent 45%,rgba(20,4,50,.5)),var(--l);box-shadow:0 0 0 3px rgba(255,255,255,.55),0 0 34px var(--l),inset 0 -8px 18px rgba(20,4,50,.45);}
    .ec-one.is-lit svg{filter:drop-shadow(0 2px 3px rgba(20,4,50,.85));}
    .ec-one.is-lit .ec-fill{fill:#fff;}
    #echo-found.is-shown .is-lit:not(.is-new){animation:ecSway 3s ease-in-out infinite;}
    @keyframes ecSway{50%{transform:translateY(-5px);}}
    #echo-found.is-shown .is-new{animation:ecCatch .9s cubic-bezier(.2,1.6,.4,1) .45s both,ecSway 3s ease-in-out 1.4s infinite;}
    @keyframes ecCatch{0%{transform:scale(.1) rotate(-120deg);filter:brightness(3.5);}60%{filter:brightness(2);}100%{transform:none;filter:none;}}
    .ec-ring,.ec-spark{position:absolute;pointer-events:none;opacity:0;}
    .ec-ring{inset:0;border-radius:50%;border:4px solid var(--l);animation:ecRing 1s ease-out .75s;}
    .ec-ring + .ec-ring{animation-delay:.95s;}
    @keyframes ecRing{0%{opacity:1;transform:scale(.7);}100%{opacity:0;transform:scale(2.7);}}
    .ec-spark{left:50%;top:50%;width:10px;height:10px;margin:-5px;background:#fff;box-shadow:0 0 10px 3px var(--l);clip-path:polygon(50% 0,60% 40%,100% 50%,60% 60%,50% 100%,40% 60%,0 50%,40% 40%);scale:2;animation:ecSpark 1.1s cubic-bezier(.15,.75,.3,1) .75s;}
    @keyframes ecSpark{0%{opacity:1;transform:none;}100%{opacity:0;transform:translate(var(--dx),var(--dy)) rotate(200deg) scale(.3);}}
    .ec-title{margin:clamp(14px,3.4vh,30px) 0 0;font:800 clamp(32px,min(8.4vw,10vh),60px)/1.1 'Shippori Mincho B1','Hiragino Mincho ProN',Georgia,serif;color:#ffe2a0;text-shadow:0 0 24px var(--l),0 3px 0 #3c1a50;}
    #echo-found.is-shown .ec-title{animation:ecDrop .6s cubic-bezier(.2,1.6,.4,1) .85s both;}
    @keyframes ecDrop{from{opacity:0;transform:translateY(-24px) scale(1.4);}to{opacity:1;transform:none;}}
    .ec-line{margin:8px 0 0;font-size:clamp(18px,3.2vh,23px);font-weight:700;line-height:1.4;text-wrap:balance;}
    .ec-jp{margin:3px 0 0;font-size:clamp(14px,2.6vh,18px);line-height:1.9;color:#d9cbef;}
    #echo-found.is-shown .ec-line,#echo-found.is-shown .ec-jp{animation:ecFade .5s 1.2s both;}
    @keyframes ecFade{from{opacity:0;}to{opacity:1;}}
    @media (prefers-reduced-motion:reduce){#echo-found,#echo-found *{animation:none!important;transition:none!important;}.ec-ring,.ec-spark{display:none;}}`;

  let el = null, timer = 0;

  // The words, apart from the drawing, so a test can read them.
  function words(echoes, options = {}) {
    const lit = echoes.filter(e => e.lit).length, fresh = echoes.find(e => e.isNew) || {}, all = lit === echoes.length;
    if (all && options.gate) return { title: 'All three echoes!', jp: 'みっつの こだまが そろったよ！',
      line: `${options.gate.title} is open. Go up from the first room.`, lineJp: 'さいしょの へやから、<ruby>上<rt>うえ</rt></ruby>へ <ruby>行<rt>い</rt></ruby>こう！' };
    return { title: 'Echo found!', jp: 'こだまを <ruby>見<rt>み</rt></ruby>つけた！', line: `${fresh.name ? `${fresh.name}’s echo. ` : ''}${lit} of ${echoes.length}`, lineJp: `みっつの こだま ${lit} / ${echoes.length}` };
  }

  function show(echoes, options = {}) {
    const doc = root.document, w = words(echoes, options), fresh = echoes.find(e => e.isNew);
    if (!el) {
      const style = doc.createElement('style'); style.textContent = CSS; doc.head.appendChild(style);
      el = doc.createElement('div'); el.id = 'echo-found'; el.setAttribute('role', 'status'); doc.body.appendChild(el);
    }
    const burst = '<span class="ec-ring"></span><span class="ec-ring"></span>' + Array.from({ length: 14 }, (_, i) => {
      const a = i / 14 * Math.PI * 2, far = 90 + (i % 3) * 42;
      return `<span class="ec-spark" style="--dx:${Math.round(Math.cos(a) * far)}px;--dy:${Math.round(Math.sin(a) * far)}px"></span>`;
    }).join('');
    el.style.setProperty('--l', LIGHT[fresh && fresh.motif] || LIGHT.lantern);
    el.innerHTML = `<div class="ec-row" aria-hidden="true">${echoes.map(e =>
      `<div class="ec-one${e.lit ? ' is-lit' : ''}${e.isNew ? ' is-new' : ''}" style="--l:${LIGHT[e.motif] || LIGHT.lantern}"><svg viewBox="0 0 64 64">${PICTURE[e.motif] || PICTURE.lantern}</svg>${e.isNew ? burst : ''}</div>`).join('')}</div>
      <p class="ec-title">${w.title}</p><p class="ec-jp" lang="ja">${w.jp}</p><p class="ec-line">${w.line}</p><p class="ec-jp" lang="ja">${w.lineJp}</p>`;
    el.classList.remove('is-shown'); void el.offsetWidth; el.classList.add('is-shown');
    if (root.UtsuSfx) setTimeout(() => (options.gate ? root.UtsuSfx.mischiefReward() : root.UtsuSfx.correct(fresh && fresh.motif)), 700);
    clearTimeout(timer);
    timer = setTimeout(() => el.classList.remove('is-shown'), options.gate ? 8000 : 5500);
  }

  root.UtsurobaEchoes = Object.freeze({ show, words, LIGHT });
})(typeof window !== 'undefined' ? window : globalThis);
