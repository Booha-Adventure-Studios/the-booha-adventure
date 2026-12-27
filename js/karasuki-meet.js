/*
 * Meeting a Wanderer.
 *
 *   The first time ever   open(): no box. The dark closes in around him, he
 *                         comes forward and changes his pose, his name lands
 *                         letter by letter, and his story comes a page at a time.
 *   After that            speak(): he says his line in a bubble, right where he
 *                         stands, and the forest goes on. Tap him or the bubble
 *                         again for his story.
 *
 * js/karasuki.js decides which it is and keeps the visit record.
 *   open({ fresh, name, jpHTML, color, note, pages: [{ en, jpHTML }], art: [on the map, up close],
 *          from: { x, y, h } on screen (his middle, his height), sound, onClose })
 *        Others come up close on the same stage (js/karasuki-visitors.js) and may add:
 *          tag (the small line over the name), more (html under the words),
 *          actions: [{ en, jp, onClick, stay }] in place of Next, Back and Bye,
 *          tall (how much of the screen, 0..1), quick, alt (what the picture shows),
 *          play() and bye() for their own sounds
 *   update({ more, actions }) changes those two while it is open
 *   speak({ hello, more, ms, en, jpHTML, where() -> { x, top, w } on screen or null, onStory })
 *   pages(english, japanese)  the stories cut into matching pages
 */
(function (root) {
  'use strict';

  const SPEAK_MS = 10000;
  const CSS = `
    @font-face{font-family:'Karasuki Title';font-weight:900;font-display:swap;src:url('assets/fonts/cinzel-900.woff2') format('woff2');}
    #kara-meet{position:fixed;inset:0;z-index:9200;visibility:hidden;overflow:hidden;color:#f1ead9;font-family:'Century Gothic',Futura,'Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif;--c:#fff;--x:50%;--y:50%;--k:1;user-select:none;-webkit-user-select:none;outline:none;}
    #kara-meet.is-on{visibility:visible;}
    .mt-dark{position:absolute;inset:0;opacity:0;transition:opacity .5s;background:radial-gradient(circle at var(--x) var(--y),transparent 0,transparent 7vh,rgba(2,3,4,.9) 26vh,rgba(2,3,4,.96) 100%);}
    .mt-full{position:absolute;inset:0;opacity:0;transition:opacity .35s;background:linear-gradient(90deg,rgba(2,3,4,.72),rgba(2,3,4,.95) 44%);}
    .is-on .mt-dark,.is-big .mt-full{opacity:1;}
    .mt-flash{position:absolute;inset:0;opacity:0;pointer-events:none;background:radial-gradient(circle at 24% 50%,var(--c),transparent 55%);}
    .is-big.is-fresh .mt-flash{animation:mtFlash .9s ease-out;}
    @keyframes mtFlash{from{opacity:.8;}to{opacity:0;}}
    .mt-who{position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none;}
    .mt-who img{position:absolute;top:0;height:100%;width:auto;max-width:none;transform:translateX(-50%);filter:drop-shadow(0 0 24px var(--c));}
    .mt-who img:last-child{opacity:0;}
    .is-big .mt-who img:last-child{opacity:1;transition:opacity .18s .1s;}
    .is-big .mt-who img:first-child{opacity:0;transition:opacity .2s .16s;}
    .mt-text{position:absolute;left:46%;right:max(4%,env(safe-area-inset-right));top:max(8px,env(safe-area-inset-top));bottom:max(8px,env(safe-area-inset-bottom));display:flex;flex-direction:column;justify-content:center;opacity:0;pointer-events:none;}
    .is-big .mt-text{opacity:1;pointer-events:auto;}
    .mt-text p{margin:0;}
    .mt-new{color:var(--c);filter:brightness(1.25);font-weight:700;font-size:clamp(14px,2.4vh,18px);}
    .mt-new span{margin-left:1em;font-weight:400;font-size:.88em;}
    .mt-name{margin:0;font:900 clamp(28px,8.2vh,64px)/1.06 'Karasuki Title',Georgia,serif;color:#fff3d6;text-shadow:0 2px 0 #3a2a12,0 0 26px var(--c);text-wrap:balance;}
    .mt-name b{display:inline-block;white-space:nowrap;font-weight:900;}
    .mt-name span{display:inline-block;}
    .is-big .mt-name span{animation:mtLetter .5s cubic-bezier(.2,1.6,.4,1) both;animation-delay:calc(var(--i)*50ms + .1s);}
    @keyframes mtLetter{from{opacity:0;transform:translateY(-.7em) rotate(-14deg) scale(1.7);}to{opacity:1;transform:none;}}
    .mt-jp{color:#c8c4b4;font-size:clamp(14px,2.4vh,18px);line-height:1.9;}
    .mt-note{margin-top:6px!important;font-size:clamp(13px,2.1vh,15px);line-height:1.5;color:#dcd2ff;}
    .mt-note:empty{display:none;}
    .mt-note p{margin:0;}
    .mt-story{margin-top:clamp(4px,1.6vh,14px);min-height:0;flex:0 1 auto;box-sizing:border-box;overflow-y:auto;opacity:0;transition:opacity .45s;}
    .is-read .mt-story{opacity:1;}
    .mt-story.turning{opacity:0;transition:none;}
    .mt-en{font-size:calc(clamp(17px,3.1vh,23px)*var(--k));line-height:1.45;text-wrap:pretty;}
    .mt-jpText{margin-top:clamp(4px,1.3vh,12px)!important;color:#c8c4b4;font-size:calc(clamp(14px,2.3vh,17px)*var(--k));line-height:1.95;}
    #kara-meet rt,#kara-say rt{font-size:.6em;color:#ffcf83;}
    .mt-more{flex:none;margin-top:clamp(5px,1.6vh,14px);font-size:clamp(14px,2.3vh,17px);line-height:1.4;opacity:0;transition:opacity .45s;}
    .mt-more:empty{display:none;}
    .is-read .mt-more{opacity:1;}
    .mt-moreJp{color:#c8c4b4;font-size:.86em;line-height:1.75;}
    .mt-lights{display:flex;gap:10px;margin-bottom:6px;}
    .mt-lights i{width:clamp(13px,2.7vh,19px);aspect-ratio:1;border-radius:50%;background:#1a1d1b;box-shadow:inset 0 0 0 1.5px #4b514c;}
    .mt-lights i.on{background:radial-gradient(circle,#f8ffe6,var(--c) 48%,#2f5210);box-shadow:0 0 12px var(--c);}
    .mt-way,.mt-ambrose{display:flex;align-items:center;gap:16px;}
    .mt-way b{font-size:clamp(34px,8vh,60px);line-height:1;color:var(--c);text-shadow:0 0 22px var(--c);}
    .mt-ambrose img{height:clamp(44px,9vh,72px);width:auto;}
    .mt-name.is-long{font-size:clamp(22px,5.2vh,42px);line-height:1.12;}
    .is-big .mt-name.is-long span{animation-delay:calc(var(--i)*18ms + .1s);}
    .mt-acts{display:flex;align-items:center;flex-wrap:wrap;gap:4px 12px;}
    .mt-acts:empty{display:none;}
    .mt-nav{display:flex;align-items:center;gap:12px;margin-top:clamp(6px,1.6vh,16px);flex:none;opacity:0;transition:opacity .45s;}
    .is-read .mt-nav{opacity:1;}
    .mt-nav button{min-height:46px;border:0;cursor:pointer;font-family:inherit;font-weight:700;font-size:16px;line-height:1.15;color:#f1ead9;background:none;padding:4px 10px;}
    .mt-nav button[hidden]{display:none;}
    .mt-nav small{display:block;font-size:11px;font-weight:400;margin-top:1px;}
    .mt-nav .mt-next{padding:4px 28px;border-radius:24px;background:#f1ead9;color:#1c1712;box-shadow:0 0 24px -4px var(--c);}
    .mt-nav button:focus-visible{outline:2px solid #ffbf66;outline-offset:3px;}
    .mt-dots{display:flex;gap:7px;margin-left:auto;}
    .mt-dots i{width:8px;height:8px;border-radius:50%;background:rgba(255,255,255,.22);}
    .mt-dots i.on{background:#ffbf66;}
    #kara-say{position:fixed;z-index:8000;width:max-content;max-width:min(330px,60vw);padding:9px 15px 10px;border:0;border-radius:15px;background:#f1ead9;color:#1c1712;box-shadow:0 6px 24px rgba(0,0,0,.5);font:600 16px/1.35 'Century Gothic',Futura,'Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif;text-align:center;text-wrap:balance;cursor:pointer;opacity:0;visibility:hidden;transform:translate(-50%,-100%) scale(.7);transform-origin:50% 100%;transition:opacity .16s,transform .25s cubic-bezier(.2,1.6,.4,1),visibility 0s .25s;}
    #kara-say.is-on{opacity:1;visibility:visible;transform:translate(-50%,-100%);transition:opacity .16s,transform .25s cubic-bezier(.2,1.6,.4,1);}
    #kara-say.is-below{transform:translate(-50%,0);transform-origin:50% 0;}
    #kara-say span{display:block;}
    #kara-say .sy-hello{color:#8a4b12;font-size:13px;}
    #kara-say .sy-jp{font-weight:400;font-size:13px;line-height:1.95;}
    #kara-say .sy-more{margin-top:2px;color:#8a4b12;font-size:12px;}
    #kara-say rt{color:#8a4b12;}
    #kara-say::after{content:'';position:absolute;left:calc(50% + var(--tip,0px));bottom:-8px;margin-left:-8px;border:8px solid transparent;border-top-color:#f1ead9;border-bottom:0;}
    #kara-say.is-below::after{bottom:auto;top:-8px;border:8px solid transparent;border-bottom-color:#f1ead9;border-top:0;}
    @media (max-height:430px){.mt-nav button{min-height:44px;}.mt-jp{line-height:1.6;}.mt-jpText{line-height:1.8;}#kara-say{font-size:14px;}#kara-say .sy-jp{font-size:12px;}}
    @media (prefers-reduced-motion:reduce){#kara-meet *,#kara-say{animation:none!important;transition:none!important;}}`;

  const calm = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const sound = name => { if (root.KarasukiMusic) root.KarasukiMusic.sound(name); };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let styled = false;
  function style() {
    if (styled) return;
    styled = true;
    const s = root.document.createElement('style'); s.textContent = CSS; root.document.head.appendChild(s);
  }

  // The two languages side by side. If one has more paragraphs, its last ones share a page.
  function pages(english, japanese) {
    const cut = text => String(text || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
    const en = cut(english), jp = cut(japanese), n = Math.min(en.length, jp.length) || Math.max(en.length, jp.length);
    const page = (list, i) => (i < n - 1 ? list[i] || '' : list.slice(i).join('\n'));
    return Array.from({ length: n }, (_, i) => ({ en: page(en, i), jp: page(jp, i) }));
  }

  /* ── the meeting ── */
  let el = null, now = null, page = 0, readyAt = 0, timers = [];
  const $ = c => el.querySelector(c);
  const later = (fn, ms) => timers.push(root.setTimeout(fn, calm ? 0 : ms));
  function build() {
    const doc = root.document;
    style();
    el = doc.createElement('section'); el.id = 'kara-meet';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'mt-name'); el.tabIndex = -1;
    el.innerHTML = `<div class="mt-dark"></div><div class="mt-full"></div><div class="mt-flash"></div><div class="mt-who"><img alt=""><img alt=""></div>
      <div class="mt-text"><p class="mt-new"></p><h2 class="mt-name" id="mt-name"></h2><p class="mt-jp" lang="ja"></p><div class="mt-note"></div>
      <div class="mt-story" aria-live="polite"><p class="mt-en"></p><p class="mt-jpText" lang="ja"></p></div>
      <div class="mt-more" aria-live="polite"></div>
      <div class="mt-nav"><div class="mt-acts"></div><button type="button" class="mt-next"></button><button type="button" class="mt-back">Back<small lang="ja">もどる</small></button><button type="button" class="mt-leave">Bye<small lang="ja">バイバイ</small></button><div class="mt-dots" aria-hidden="true"></div></div></div>`;
    doc.body.appendChild(el);
    $('.mt-full').addEventListener('click', close);
    $('.mt-leave').addEventListener('click', close);
    $('.mt-back').addEventListener('click', () => turn(-1));
    $('.mt-next').addEventListener('click', () => turn(1));
    doc.addEventListener('keydown', e => {
      if (!now) return;
      if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight' || (e.key === 'Enter' && e.target === el)) { if (now.actions) { if (e.key === 'Enter') act(now.actions[0]); } else turn(1); } else if (e.key === 'ArrowLeft') turn(-1);
    });
    root.addEventListener('resize', () => { if (now && el.classList.contains('is-big')) { forward(); fitText(); } });
  }
  function show() {
    const p = now.pages[page], last = page === now.pages.length - 1, story = $('.mt-story');
    $('.mt-en').textContent = p.en; $('.mt-jpText').innerHTML = p.jpHTML;
    $('.mt-next').innerHTML = last ? 'The end<small lang="ja">おわり</small>' : 'Next<small lang="ja">つぎへ</small>';
    $('.mt-back').hidden = !!now.actions || page === 0; $('.mt-next').hidden = $('.mt-leave').hidden = !!now.actions;
    $('.mt-dots').innerHTML = now.pages.length > 1 ? now.pages.map((_, i) => `<i class="${i === page ? 'on' : ''}"></i>`).join('') : '';
    story.scrollTop = 0;
    story.classList.add('turning'); void story.offsetWidth; story.classList.remove('turning');
  }
  function act(a) {
    if (!now || root.performance.now() < readyAt) return;
    if (a.stay) { readyAt = root.performance.now() + 250; a.onClick(); return; }
    close();
    if (a.onClick) a.onClick();
  }
  function showMore() {
    $('.mt-more').innerHTML = now.more || '';
    const row = $('.mt-acts'); row.textContent = '';
    (now.actions || []).forEach((a, i) => {
      const b = root.document.createElement('button'); b.type = 'button'; if (!i) b.className = 'mt-next';
      b.innerHTML = `${a.en}<small lang="ja">${a.jp}</small>`; b.addEventListener('click', () => act(a)); row.appendChild(b);
    });
  }
  function update(o) {
    if (!now) return;
    const more = $('.mt-more'); more.style.minHeight = `${more.offsetHeight}px`;      // the words above stay put
    Object.assign(now, o); showMore(); fitText(); el.focus({ preventScroll: true });
  }
  // One size for the whole story, from its longest page, so the name and the
  // buttons stay put. On a small screen the words shrink a little before they scroll.
  function fitText() {
    const story = $('.mt-story'), en = $('.mt-en'), jp = $('.mt-jpText'), top = story.scrollTop;
    for (let k = 1; k > 0.78; k -= 0.05) {
      el.style.setProperty('--k', k.toFixed(2));
      story.style.height = 'auto'; let tall = 0;
      now.pages.forEach(p => { en.textContent = p.en; jp.innerHTML = p.jpHTML; tall = Math.max(tall, en.offsetHeight + jp.offsetHeight + 14); });
      story.style.height = `${tall}px`;
      if (story.clientHeight >= tall - 1) break;
    }
    en.textContent = now.pages[page].en; jp.innerHTML = now.pages[page].jpHTML; story.scrollTop = top;
  }
  function turn(step) {
    if (!now || root.performance.now() < readyAt) return;
    readyAt = root.performance.now() + 250;
    if (page + step >= now.pages.length) { readyAt = 0; close(); return; }
    if (page + step < 0) return;
    page += step; show(); sound('page');
  }
  // Up close: as big as the left side allows.
  function forward() {
    const vw = root.innerWidth, vh = root.innerHeight, big = Math.min(vh * (now.tall || 0.9), vw * 0.42 / now.ratio), who = $('.mt-who');
    who.style.height = `${big}px`;
    who.style.transform = `translate(${vw * 0.235}px,${(vh - big) / 2}px)`;
  }
  function open(o) {
    if (now || !o.pages.length) return false;
    if (!el) build();
    hush();
    const who = $('.mt-who'), [small, large] = who.children, vh = root.innerHeight;
    now = Object.assign({ ratio: 0.6 }, o); page = 0;
    small.src = o.art[0]; large.src = o.art[1] || o.art[0]; large.alt = o.alt || '';
    const measure = () => { if (large.naturalWidth && now) { now.ratio = large.naturalWidth / large.naturalHeight; if (el.classList.contains('is-big')) forward(); } };
    large.onload = measure; if (large.complete) measure();
    el.style.setProperty('--c', o.color); el.style.setProperty('--x', `${o.from.x}px`); el.style.setProperty('--y', `${o.from.y}px`);
    // He starts exactly where he stands on the map.
    const first = vh * (o.tall || 0.9);
    who.style.transition = 'none'; who.style.height = `${first}px`;
    who.style.transform = `translate(${o.from.x}px,${o.from.y - o.from.h / 2}px) scale(${o.from.h / first})`;
    let i = 0;
    $('.mt-new').innerHTML = o.tag || (o.fresh ? 'New Wanderer found!<span lang="ja">あたらしい <ruby>旅人<rt>たびびと</rt></ruby>を みつけた！</span>' : 'Karasuki Wanderer<span lang="ja">カラスキーの <ruby>旅人<rt>たびびと</rt></ruby></span>');
    $('.mt-name').innerHTML = o.name.split(' ').map(word => `<b>${[...word].map(c => `<span style="--i:${i++}">${c}</span>`).join('')}</b>`).join(' ');
    $('.mt-name').classList.toggle('is-long', o.name.length > 20);
    $('.mt-name').setAttribute('aria-label', o.name);
    $('.mt-jp').innerHTML = o.jpHTML || ''; $('.mt-note').innerHTML = o.note || '';
    el.className = `is-on${o.fresh ? ' is-fresh' : ''}`;
    $('.mt-more').style.minHeight = '';
    show(); showMore(); fitText(); el.focus({ preventScroll: true });
    if (o.play) o.play(); else sound(o.fresh ? o.sound || 'meet1' : 'page');
    const slow = o.fresh && !o.quick, wait = slow ? 560 : 60;
    readyAt = root.performance.now() + (calm ? 300 : slow ? 1500 : 450);
    void who.offsetWidth;
    later(() => { who.style.transition = calm ? 'none' : 'transform .42s cubic-bezier(.2,1.25,.35,1)'; forward(); el.classList.add('is-big'); }, wait);
    later(() => { el.classList.add('is-read'); }, wait + (slow ? 1000 : 160));
    return true;
  }
  function close() {
    if (!now || root.performance.now() < readyAt) return;
    const { onClose, bye } = now;
    timers.forEach(root.clearTimeout); timers = [];
    now = null; el.className = ''; if (bye) bye(); else sound('leave');
    if (onClose) onClose();
  }

  /* ── the bubble ── */
  let say = null, talk = null, until = 0;
  function hush() { talk = null; if (say) say.classList.remove('is-on'); }
  function follow() {
    if (!talk) return;
    const at = root.performance.now() < until ? talk.where() : null;
    if (!at) { hush(); return; }
    const w = say.offsetWidth, h = say.offsetHeight, x = clamp(at.x, w / 2 + 8, root.innerWidth - w / 2 - 8), below = at.top - h - 14 < 6;
    say.classList.toggle('is-below', below);
    say.style.left = `${x}px`; say.style.top = `${below ? at.top + at.h + 14 : at.top - 14}px`;
    say.style.setProperty('--tip', `${clamp(at.x - x, 18 - w / 2, w / 2 - 18)}px`);
    root.requestAnimationFrame(follow);
  }
  function speak(o) {
    if (now) return false;
    if (!say) {
      style();
      say = root.document.createElement('button'); say.id = 'kara-say'; say.type = 'button';
      say.addEventListener('click', () => { const t = talk; if (t) { hush(); t.onStory(); } });
      root.document.body.appendChild(say);
    }
    const running = !!talk;
    talk = o; until = root.performance.now() + (o.ms || SPEAK_MS);
    say.innerHTML = `${o.hello ? '<span class="sy-hello">Hello again! <span lang="ja" style="display:inline">また <ruby>会<rt>あ</rt></ruby>えたね！</span></span>' : ''}<span class="sy-en"></span><span class="sy-jp" lang="ja">${o.jpHTML}</span><span class="sy-more">${o.more || 'Tap for the story / おはなしを よむ'}</span>`;
    say.querySelector('.sy-en').textContent = o.en;
    say.classList.remove('is-on'); void say.offsetWidth; say.classList.add('is-on');
    sound(o.hello ? 'hello' : 'bubble');
    if (!running) follow();
    return true;
  }

  root.KarasukiMeet = Object.freeze({ open, close, update, speak, hush, pages, isOpen: () => !!now, speaking: () => (talk ? talk.who : null) });
})(typeof window !== 'undefined' ? window : globalThis);
