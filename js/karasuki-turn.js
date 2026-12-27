/*
 * Karasuki turn-your-device screen.
 *
 * Karasuki is played in landscape. Held upright, the player sees the current
 * room lying on its side in the dark, and someone in it lying down too: two
 * soft lights that keep trying to sit up. Turning the device stands the forest
 * up, the lights straighten and blink once, and the dark lifts off the room
 * underneath, which is the same picture in the same place.
 *
 * It follows the shape of the window (taller than wide), not its width, so
 * large iPads get it too. js/karasuki.js calls start() once, after the first
 * room is on screen, and stops drawing the world while isAsleep() is true.
 *
 *   const turn = KarasukiTurn.start({ picture: () => 'room.webp' });
 *   turn.isAsleep()   the screen covers an upright world
 *   turn.isOpen()     asleep, or still waking up
 *
 * Test: tests/karasuki-turn.test.cjs.
 */
(function (root) {
  'use strict';

  const WAKE_MS = 1650;        // the lights stand up, blink, and the dark lifts
  const CALM_WAKE_MS = 350;    // reduced motion: a plain fade

  const CSS = `
    @font-face{font-family:'Karasuki Title';font-weight:900;font-display:swap;src:url('assets/fonts/cinzel-900.woff2') format('woff2');}
    #rotate-overlay{position:fixed;inset:0;z-index:10005;overflow:hidden;background:#000;visibility:hidden;touch-action:none;user-select:none;-webkit-user-select:none;}
    #rotate-overlay.is-asleep,#rotate-overlay.is-waking{visibility:visible;}
    .kt-forest{position:absolute;left:50%;top:50%;width:100vw;height:100vh;width:100dvw;height:100dvh;transform:translate(-50%,-50%);}
    .is-asleep .kt-forest{width:100vh;height:100vw;width:100dvh;height:100dvw;transform:translate(-50%,-50%) rotate(90deg);}
    .kt-forest img{width:100%;height:100%;object-fit:cover;display:block;}
    .kt-dark{position:absolute;inset:0;background:linear-gradient(90deg,rgba(2,5,8,.3) 45%,rgba(2,5,8,.86) 74%);}
    .kt-who{position:absolute;left:34%;top:50%;width:0;height:0;--u:min(1vh,1vw);transform-origin:0 calc(var(--u)*46);}
    .is-asleep .kt-who{animation:ktTry 5.2s ease-in-out infinite;}
    .kt-body{position:absolute;left:calc(var(--u)*-34);top:calc(var(--u)*-17);width:calc(var(--u)*68);height:calc(var(--u)*96);
      background:radial-gradient(ellipse 18% 19% at 50% 18%,rgba(1,3,5,.96) 55%,transparent 100%),radial-gradient(ellipse 44% 58% at 50% 82%,rgba(1,3,5,.94) 50%,transparent 100%);}
    .kt-eyes{position:absolute;left:0;top:0;animation:ktBlink 4.6s linear infinite;}
    .kt-eyes i{position:absolute;width:calc(var(--u)*13);height:calc(var(--u)*13);margin:calc(var(--u)*-6.5) 0 0 calc(var(--u)*-6.5);
      background:radial-gradient(circle,#fff6de 0,#ffe3a6 9%,rgba(255,196,112,.55) 20%,rgba(255,176,84,.16) 44%,transparent 68%);}
    .kt-eyes i:first-child{left:calc(var(--u)*-5.2);}
    .kt-eyes i:last-child{left:calc(var(--u)*5.2);}
    .kt-words{position:absolute;left:0;right:0;bottom:max(9%,calc(env(safe-area-inset-bottom) + 24px));padding:0 14px;text-align:center;color:#fff0cf;}
    .kt-words p{margin:0;white-space:nowrap;}
    .kt-line{font:900 clamp(17px,5.6vw,46px)/1.25 'Karasuki Title',Georgia,serif;text-shadow:0 2px 10px #000,0 0 26px rgba(255,180,90,.45);}
    .kt-turn{font:900 clamp(34px,12vw,96px)/1.15 'Karasuki Title',Georgia,serif;color:#ffcf83;text-shadow:0 3px 12px #000,0 0 34px rgba(255,160,60,.6);}
    .kt-jp{margin-top:12px!important;font:700 clamp(15px,4.4vw,30px)/1.9 'Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif;text-shadow:0 2px 8px #000;}
    .kt-jp rt{font-size:.55em;color:#ffcf83;}
    .is-waking .kt-words{display:none;}
    .is-waking{background:transparent!important;}
    .is-waking .kt-who{animation:ktStand .75s cubic-bezier(.3,1.6,.5,1) both,ktGone .4s ease-in 1.15s forwards;}
    .is-waking .kt-eyes{animation:ktOnce 1.15s linear both;}
    .is-waking .kt-forest{animation:ktLift .6s ease-in 1.05s forwards;}
    @keyframes ktTry{0%,18%,100%{transform:rotate(0);}40%{transform:rotate(-17deg);}46%{transform:rotate(-14deg);}56%{transform:rotate(-21deg);}68%{transform:rotate(3deg);}74%{transform:rotate(0);}}
    @keyframes ktBlink{0%,46%,50%,54%,100%{transform:scaleY(1);opacity:1;}48%,52%{transform:scaleY(.4);opacity:0;}}
    @keyframes ktStand{from{transform:rotate(-38deg);}to{transform:rotate(0);}}
    @keyframes ktOnce{0%,70%,88%,100%{transform:scaleY(1);opacity:1;}78%{transform:scaleY(.4);opacity:0;}}
    @keyframes ktGone{to{opacity:0;}}
    @keyframes ktLift{to{opacity:0;}}
    @media (prefers-reduced-motion:reduce){
      .is-asleep .kt-who,.is-asleep .kt-eyes,.is-waking .kt-who,.is-waking .kt-eyes{animation:none;}
      .is-waking .kt-forest{animation:ktLift .3s linear forwards;}
    }`;

  const HTML = `
    <div class="kt-forest"><img alt=""><div class="kt-dark"></div>
      <div class="kt-who"><div class="kt-body"></div><div class="kt-eyes"><i></i><i></i></div></div></div>
    <div class="kt-words"><p class="kt-line" id="kt-line">The forest is sideways.</p><p class="kt-turn">Turn me!</p>
      <p class="kt-jp" lang="ja"><ruby>森<rt>もり</rt></ruby>が よこむきだよ。まわしてね！</p></div>`;

  function start(options) {
    const doc = root.document;
    const picture = (options && options.picture) || (() => '');
    const calm = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    let mode = '';             // '', 'asleep' or 'waking'
    let timer = 0;

    const style = doc.createElement('style');
    style.textContent = CSS;
    doc.head.appendChild(style);
    const el = doc.createElement('div');
    el.id = 'rotate-overlay';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'kt-line');
    el.innerHTML = HTML;
    doc.body.appendChild(el);
    const img = el.querySelector('img');

    function set(next) {
      mode = next;
      el.className = next ? 'is-' + next : '';
    }

    function update() {
      const upright = root.innerHeight > root.innerWidth;
      if (upright && mode !== 'asleep') {
        root.clearTimeout(timer);
        const src = picture();
        if (src && img.getAttribute('src') !== src) img.setAttribute('src', src);
        set('asleep');
      } else if (!upright && mode === 'asleep') {
        set('waking');
        timer = root.setTimeout(() => set(''), calm ? CALM_WAKE_MS : WAKE_MS);
      }
    }

    root.addEventListener('resize', update);
    root.addEventListener('orientationchange', update);
    update();
    return Object.freeze({ isAsleep: () => mode === 'asleep', isOpen: () => mode !== '' });
  }

  root.KarasukiTurn = Object.freeze({ start, WAKE_MS, CALM_WAKE_MS });
})(typeof window !== 'undefined' ? window : globalThis);
