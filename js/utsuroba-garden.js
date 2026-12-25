/* ============================================================
   The Memory Garden
   js/utsuroba-garden.js  (utsuroba.html)

   Kurobane, Ned and Chagrin stand together, and each says what they
   understand now, in turn and in their own voice. The same rules as every
   conversation: a line not heard this week plays to its end before the garden
   can be left by its button, replay rests, and the close button always works.
   js/utsuroba.js opens and closes it, saves, and lowers the music.
   Test: tests/utsuroba-garden.test.cjs.
   ============================================================ */
(function (root) {
  'use strict';

  const FIRST_MS = 900;
  const GAP_MS = 700;
  const TYPE_MS = 45;          // per letter, when there is no voice

  const esc = value => String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  /* g: the garden's words. people: [{ drifter, ring, name, en, jpHTML }] */
  function markup(g, people) {
    const petals = Array.from({ length: 9 }, (_, i) =>
      `<i style="left:${6 + i * 11}%;animation-delay:${(-i * 1.7).toFixed(1)}s;animation-duration:${9 + (i % 4) * 2}s">✿</i>`).join('');
    return `<div class="mg-petals" aria-hidden="true">${petals}</div>
      <button class="memory-garden-close" type="button" aria-label="Close memory garden">✕</button>
      <div class="mg-head"><h2>${esc(g.title)}<span lang="ja">${esc(g.titleJP)}</span></h2>
        <p>${esc(g.intro)}<small lang="ja">${esc(g.introJP)}</small></p></div>
      <div class="mg-people">${people.map((person, i) => `
        <article class="memory-garden-quote" data-person="${i}" style="--ring:${esc(person.ring)}">
          <div class="mg-figure"><img src="${esc(person.drifter.sprite1)}" alt=""></div>
          <div class="mg-words"><strong>${esc(person.name)}</strong><p class="mg-en" aria-live="polite"></p><p class="mg-jp" lang="ja">${person.jpHTML}</p>
            <button class="mg-replay" type="button" aria-label="Listen again: ${esc(person.en)}">▶</button></div>
        </article>`).join('')}</div>
      <div class="mg-foot"><button class="mg-continue" type="button" hidden>▶ Listen / <span lang="ja">きく</span></button>
        <button class="memory-garden-close-btn" type="button" id="memory-garden-done" disabled>Leave the garden / <span lang="ja">庭を出る</span></button></div>`;
  }

  /* d: { el, people, voice, loudnessFor(id, text), canHear(id, text),
          isHeard(id, text), markHeard(id, text), calm } */
  function start(d) {
    const { el, people, voice } = d;
    const now = () => performance.now();
    const card = i => el.querySelector(`[data-person="${i}"]`);
    const free = p => !d.canHear(p.drifter.id, p.en) || d.isHeard(p.drifter.id, p.en);
    const done = el.querySelector('#memory-garden-done');
    const more = el.querySelector('.mg-continue');
    let live = true;
    const faces = people.map((p, i) => {
      const face = root.UtsurobaConversation.createFace(card(i).querySelector('.mg-figure'), p.drifter, d.calm);
      face.pose('sprite1');
      return face;
    });
    let index = -1;
    let finished = false;
    let frame = 0;
    const later = (fn, ms) => setTimeout(() => { if (live) fn(); }, ms);
    // Both poses are in memory before they are needed.
    const art = people.flatMap(p => ['spriteSpeaking', 'spriteReacting'].map(key => {
      const image = new Image();
      image.src = p.drifter[key];
      return image;
    }));

    function pose(i, key) {
      const image = card(i).querySelector('img');
      const src = people[i].drifter[key];
      const ready = art.find(a => a.getAttribute('src') === src);
      const show = () => { image.src = src; faces[i].pose(key); };
      if (!ready || (ready.complete && ready.naturalWidth)) show();
      else ready.addEventListener('load', () => { if (live && card(i).dataset.pose === key) show(); }, { once: true });
      card(i).dataset.pose = key;
    }
    function sway(i, levels, seconds) {
      cancelAnimationFrame(frame);
      if (d.calm || !levels) return;
      const figure = card(i).querySelector('.mg-figure');
      const from = now();
      let level = 0;
      (function step() {
        const t = (now() - from) / 1000;
        if (!live || t > seconds) { figure.style.transform = ''; faces[i].quiet(); return; }
        const loud = levels[Math.floor(t / 0.05)] || 0;
        faces[i].loud(loud);
        level += (loud - level) * 0.28;
        figure.style.transform = `translateY(${(-level * 1.8).toFixed(2)}%) rotate(${(Math.sin(t * 2.6) * level * 1.4).toFixed(2)}deg)`;
        frame = requestAnimationFrame(step);
      })();
    }
    function type(i, ms, then) {
      const words = card(i).querySelector('.mg-en');
      const text = people[i].en;
      const from = now();
      (function step() {
        if (card(i).classList.contains('is-said')) return;
        const n = Math.min(text.length, Math.ceil(((now() - from) / ms) * text.length));
        words.textContent = text.slice(0, n);
        if (n >= text.length) { if (then) then(); return; }
        later(step, 33);
      })();
    }
    function said(i) {
      card(i).querySelector('.mg-en').textContent = people[i].en;
      card(i).classList.add('is-said');
    }
    function rest(i) {
      cancelAnimationFrame(frame);
      card(i).querySelector('.mg-figure').style.transform = '';
      faces[i].quiet();
      card(i).classList.remove('is-speaking');
      pose(i, 'spriteReacting');
    }

    function next() {
      index += 1;
      if (index >= people.length) {
        finished = true;
        done.disabled = false;
        el.classList.add('is-done');
        return;
      }
      speak(index);
    }
    function speak(i) {
      const p = people[i];
      if (document.hidden) { pause(i); return; }
      card(i).classList.add('is-here');
      const ok = voice.say(p.drifter.id, p.en, {
        start(seconds) {
          if (!live) return;
          card(i).classList.add('is-speaking');
          pose(i, 'spriteSpeaking');
          sway(i, d.loudnessFor(p.drifter.id, p.en), seconds);
          type(i, seconds * 920);
          if (people[i + 1]) voice.prepare(people[i + 1].drifter.id, people[i + 1].en);
        },
        end(result) {
          if (!live) return;
          if (result === 'heard') d.markHeard(p.drifter.id, p.en);
          if (result === 'interrupted' || result === 'stopped') { rest(i); pause(i); return; }
          const on = () => { rest(i); said(i); later(next, GAP_MS); };
          if (result === 'heard' || card(i).classList.contains('is-said')) { on(); return; }
          card(i).classList.add('is-speaking');
          pose(i, 'spriteSpeaking');
          type(i, p.en.length * TYPE_MS, on);
        },
      });
      if (!ok) pause(i);
    }
    // Cut off by leaving the app: the line waits for a tap and plays again.
    function pause(i) { said(i); more.hidden = false; }
    more.addEventListener('click', () => { more.hidden = true; speak(index); });

    el.querySelectorAll('.mg-replay').forEach((button, i) => button.addEventListener('click', () => {
      if (!finished) return;
      const p = people[i];
      voice.replay(p.drifter.id, p.en, {
        start(seconds) {
          if (!live) return;
          card(i).classList.add('is-speaking');
          pose(i, 'spriteSpeaking');
          sway(i, d.loudnessFor(p.drifter.id, p.en), seconds);
        },
        end() { if (live) rest(i); },
      });
    }));
    const resting = setInterval(() => el.classList.toggle('is-resting', finished && !voice.canReplay()), 150);

    if (people.every(free)) done.disabled = false;
    voice.prepare(people[0].drifter.id, people[0].en);
    later(next, FIRST_MS);

    return {
      hidden: () => voice.stop(),
      close() {
        live = false;
        clearInterval(resting);
        cancelAnimationFrame(frame);
        faces.forEach(face => face.stop());
        voice.stop();
      },
    };
  }

  const CSS = `
    #utsuroba-memory-garden{position:fixed;inset:0;z-index:10000;box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;
      padding:max(12px,env(safe-area-inset-top,0px)) max(18px,env(safe-area-inset-right,0px)) max(12px,env(safe-area-inset-bottom,0px)) max(18px,env(safe-area-inset-left,0px));
      background:radial-gradient(ellipse at 50% 78%,rgba(74,150,104,.62),rgba(10,34,26,.9) 58%,rgba(4,14,12,.96));
      font-family:'Georgia',serif;color:#effff4;animation:mgIn .5s ease-out;-webkit-user-select:none;user-select:none;touch-action:manipulation;}
    .mg-head{text-align:center;padding:0 52px;}
    .mg-head h2{margin:0;font-size:clamp(1.3rem,3vw,2.1rem);color:#eaffef;}
    .mg-head h2 span{margin-left:.6em;font-size:.55em;font-weight:400;color:#b9ebca;}
    .mg-head p{margin:4px 0 0;font-size:clamp(.84rem,1.7vw,1.06rem);line-height:1.4;}
    .mg-head small{display:block;color:#b9ebca;font-size:.86em;}
    .mg-people{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:minmax(0,1fr);gap:clamp(8px,2vw,22px);}
    .memory-garden-quote{display:flex;flex-direction:column;min-height:0;opacity:.5;transition:opacity .5s ease;}
    .memory-garden-quote.is-here{opacity:1;}
    .mg-figure{transform-origin:50% 100%;position:relative;flex:1 1 auto;min-height:0;}
    .mg-figure::before{content:'';position:absolute;left:0;right:0;bottom:0;height:70%;background:radial-gradient(ellipse at 50% 80%,var(--ring),transparent 66%);opacity:0;transition:opacity .4s ease;}
    .is-speaking .mg-figure::before{opacity:.5;}
    .mg-figure img{position:absolute;left:0;bottom:0;width:100%;height:100%;object-fit:contain;object-position:50% 100%;transform:none;}
    .mg-words{position:relative;flex:0 0 auto;min-height:clamp(112px,20vh,168px);box-sizing:border-box;padding:10px 14px 12px;border-radius:14px;border:2px solid var(--ring);
      background:linear-gradient(180deg,#f7f2e8,#ede5d0);color:#181004;}
    .mg-words strong{display:block;font-size:.78rem;letter-spacing:.08em;color:#6a4c26;}
    .mg-en{margin:3px 0 0;font-size:clamp(.98rem,1.9vw,1.24rem);font-weight:700;line-height:1.32;}
    .mg-jp{margin:4px 0 0;font-size:clamp(.78rem,1.45vw,.92rem);line-height:1.6;color:#5a4224;opacity:0;transition:opacity .4s ease;}
    .is-said .mg-jp{opacity:1;}
    .mg-replay{display:none;position:absolute;top:-24px;right:12px;width:46px;height:46px;border-radius:50%;border:2px solid var(--ring);background:#fffaf0;color:#4a3010;font-size:1rem;padding:0 0 0 3px;cursor:pointer;}
    .is-done .mg-replay{display:block;}
    .is-resting .mg-replay{opacity:.4;}
    .mg-foot{display:flex;justify-content:center;gap:12px;padding-top:10px;}
    .mg-foot button{min-height:46px;padding:8px 22px;border-radius:9px;border:1px solid #9fe4ba;background:#17442f;color:#eaffef;font:700 1rem 'Georgia',serif;cursor:pointer;transition:opacity .3s ease;}
    .mg-foot button[hidden]{display:none;}
    .mg-foot button:disabled{opacity:.3;}
    .mg-petals{position:absolute;inset:0;pointer-events:none;overflow:hidden;}
    .mg-petals i{position:absolute;top:-6%;font-style:normal;font-size:18px;color:#ffd6e6;opacity:.7;animation:mgFall 10s linear infinite;}
    #utsuroba-memory-garden .memory-garden-close{position:absolute;right:max(8px,env(safe-area-inset-right,0px));top:max(6px,env(safe-area-inset-top,0px));z-index:2;width:48px;height:48px;border:0;background:transparent;color:#eaffef;font-size:1.25rem;cursor:pointer;}
    @keyframes mgIn{from{opacity:0}to{opacity:1}}
    @keyframes mgFall{to{transform:translate(70px,112vh) rotate(420deg)}}
    @media (max-height:480px){
      .mg-head p{display:none;}  /* the room goes to the people */
      .mg-words{min-height:98px;padding:6px 10px 7px;}
      .mg-en{font-size:.92rem;line-height:1.25;}
      .mg-jp{font-size:.72rem;line-height:1.45;margin-top:1px;}
      .mg-foot{padding-top:6px;}
      .mg-foot button{min-height:44px;padding:4px 18px;font-size:.9rem;}
    }
    @media (prefers-reduced-motion:reduce){#utsuroba-memory-garden{animation:none;}.mg-petals{display:none;}}`;

  if (typeof document !== 'undefined' && document.head) {
    const style = document.createElement('style');
    style.id = 'utsuroba-garden-style';
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  const api = Object.freeze({ markup, start });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.UtsurobaGarden = api;
})(typeof window !== 'undefined' ? window : globalThis);
