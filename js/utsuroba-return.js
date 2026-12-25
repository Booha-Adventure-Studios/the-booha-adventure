/* ============================================================
   The memory return
   js/utsuroba-return.js  (utsuroba.html)

   The reward for a finished quest. The three clues the player carried from
   Karasuki leave Booha one at a time and go into the Drifter, each with its
   own note. The conversation scene (js/utsuroba-conversation.js) then shows
   the Drifter remembering, and the dance follows on the world canvas.

     play       the clues going home, drawn over the scene
     dancePose  which pose the Drifter is in at a moment of the dance

   Nothing here saves: the memory is already restored when this begins.
   Test: tests/utsuroba-return.test.cjs.
   ============================================================ */
(function (root) {
  'use strict';

  const FIRST_MS = 900;        // Booha and the Drifter arrive
  const READ_MS = 1250;        // a clue is held up to be read
  const FLY_MS = 650;
  const STEP_MS = READ_MS + FLY_MS;
  const LAST_MS = 900;         // the last glow, before the Drifter reacts

  const lengthMs = count => FIRST_MS + count * STEP_MS + LAST_MS;

  /* d: { clues: [text], boohaSrc, note(i), last(), calm }
     el is the scene; its figure is the Drifter. Returns how long it takes. */
  function play(el, d) {
    const layer = document.createElement('div');
    layer.className = `ur-layer${d.calm ? ' is-calm' : ''}`;
    layer.setAttribute('aria-hidden', 'true');
    const booha = document.createElement('img');
    booha.className = 'ur-booha';
    booha.alt = '';
    booha.src = d.boohaSrc;
    const heart = document.createElement('div');
    heart.className = 'ur-heart';
    layer.append(heart, booha);
    el.appendChild(layer);

    // Closed or replaced: no more notes, no more slips.
    const at = (ms, fn) => setTimeout(() => { if (layer.isConnected && el.classList.contains('open')) fn(); }, ms);
    const box = el.getBoundingClientRect();
    const figure = el.querySelector('.us-figure').getBoundingClientRect();
    const chest = { x: figure.left - box.left + figure.width / 2, y: figure.top - box.top + figure.height * 0.42 };
    heart.style.left = `${chest.x}px`;
    heart.style.top = `${chest.y}px`;

    d.clues.forEach((text, i) => {
      const begin = FIRST_MS + i * STEP_MS;
      at(begin, () => {
        const slip = document.createElement('div');
        slip.className = 'ur-slip';
        slip.textContent = text;
        layer.appendChild(slip);
        booha.classList.remove('is-giving');
        void booha.offsetWidth;            // start the hop again
        booha.classList.add('is-giving');
        const from = slip.getBoundingClientRect();
        slip.style.setProperty('--dx', `${Math.round(chest.x - (from.left - box.left + from.width / 2))}px`);
        slip.style.setProperty('--dy', `${Math.round(chest.y - (from.top - box.top + from.height / 2))}px`);
        slip.classList.add('is-on');
        at(READ_MS, () => slip.classList.add('is-flying'));
        at(STEP_MS, () => {
          slip.remove();
          d.note(i);
          const ring = document.createElement('div');
          ring.className = 'ur-ring';
          ring.style.left = `${chest.x}px`;
          ring.style.top = `${chest.y}px`;
          layer.appendChild(ring);
          heart.dataset.level = String(i + 1);
        });
      });
    });
    const end = lengthMs(d.clues.length);
    at(end - LAST_MS + 350, () => { d.last(); heart.classList.add('is-whole'); });
    at(end, () => layer.classList.add('is-over'));
    return end;
  }

  /* A new pose each time the Drifter lands from a hop: two steps back and
     forth, their own greeting, then the same turned the other way. The last
     pose is held while everything settles. HOP matches the bounce in
     drawDrifters (js/utsuroba.js). */
  const HOP = 6.2;
  const POSES = ['spriteDanceA', 'spriteDanceB', 'spriteDanceA', 'spriteDanceB', 'sprite2', 'spriteDanceB', 'spriteDanceA', 'spriteReacting'];
  function dancePose(at, settling, calm) {
    const seconds = Math.max(0, at);       // the first frame can be a little early
    if (settling) return { key: 'spriteReacting', flip: false, lean: 0 };
    const step = Math.floor((seconds * HOP) / Math.PI);
    const key = POSES[step % POSES.length];
    if (calm) return { key, flip: false, lean: 0 };
    return { key, flip: Math.floor(step / POSES.length) % 2 === 1, lean: Math.sin(seconds * HOP) * 0.055 };
  }

  const CSS = `
    .us-scene.is-intro .us-card{visibility:hidden;opacity:0;}
    .us-scene.is-return .us-card{transition:opacity .45s ease;}
    .us-scene.is-return{background:radial-gradient(ellipse at 24% 52%,var(--card-glow,rgba(8,4,16,.4)),rgba(8,4,16,.9) 58%);}
    .ur-layer{position:absolute;inset:0;pointer-events:none;z-index:3;transition:opacity .5s ease;}
    .ur-layer.is-over{opacity:0;}
    .ur-booha{position:absolute;left:72%;top:62%;width:clamp(88px,15vmin,170px);transform:translate(-50%,-50%);animation:urFloat 2.6s ease-in-out infinite;}
    .ur-booha.is-giving{animation:urGive .7s cubic-bezier(.34,1.56,.64,1),urFloat 2.6s ease-in-out .7s infinite;}
    .ur-slip{position:absolute;left:72%;top:34%;width:max-content;max-width:min(42%,430px);box-sizing:border-box;transform:translate(-50%,-50%) scale(.2);opacity:0;
      padding:14px 20px;border-radius:12px;border:2px solid var(--card-ring,#c8b48a);background:linear-gradient(180deg,#fffdf5,#efe6cd);color:#181004;
      font:700 clamp(1.05rem,2.5vw,1.6rem)/1.35 'Georgia',serif;text-align:center;box-shadow:0 0 34px var(--card-glow,transparent),0 10px 26px rgba(0,0,0,.45);}
    .ur-slip.is-on{animation:urRise .42s cubic-bezier(.34,1.56,.64,1) forwards;}
    .ur-slip.is-flying{animation:urFly ${FLY_MS}ms cubic-bezier(.55,.05,.75,.4) forwards;}
    .ur-heart{position:absolute;width:min(62vmin,520px);height:min(62vmin,520px);transform:translate(-50%,-50%) scale(.3);opacity:0;border-radius:50%;
      background:radial-gradient(circle,#fff 0%,var(--card-ring,#ffd966) 16%,transparent 66%);transition:transform .5s ease-out,opacity .5s ease-out;}
    .ur-heart[data-level="1"]{opacity:.28;transform:translate(-50%,-50%) scale(.5);}
    .ur-heart[data-level="2"]{opacity:.44;transform:translate(-50%,-50%) scale(.72);}
    .ur-heart[data-level="3"]{opacity:.6;transform:translate(-50%,-50%) scale(.95);}
    .ur-heart.is-whole{opacity:.95;transform:translate(-50%,-50%) scale(1.9);}
    .ur-ring{position:absolute;width:120px;height:120px;border-radius:50%;border:4px solid var(--card-ring,#ffd966);transform:translate(-50%,-50%) scale(.2);animation:urRing .8s ease-out forwards;}
    @keyframes urFloat{0%,100%{transform:translate(-50%,-50%)}50%{transform:translate(-50%,-62%)}}
    @keyframes urGive{0%{transform:translate(-50%,-50%) scale(1)}35%{transform:translate(-50%,-78%) scale(.9,1.16)}100%{transform:translate(-50%,-50%) scale(1)}}
    @keyframes urRise{from{transform:translate(-50%,40%) scale(.2);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
    @keyframes urFly{0%{transform:translate(-50%,-50%) scale(1);opacity:1}100%{transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(.12) rotate(-14deg);opacity:.9}}
    @keyframes urRing{0%{opacity:1;transform:translate(-50%,-50%) scale(.2)}100%{opacity:0;transform:translate(-50%,-50%) scale(2.8)}}
    @keyframes urShow{from{opacity:0}to{opacity:1}}
    @keyframes urHide{from{opacity:1}to{opacity:0}}
    @media (orientation:portrait){
      .ur-booha{left:50%;top:86%;}
      .ur-slip{left:50%;top:68%;max-width:84%;}
    }
    .is-calm .ur-booha,.is-calm .ur-booha.is-giving{animation:none;}
    .is-calm .ur-slip{transform:translate(-50%,-50%);}
    .is-calm .ur-slip.is-on{animation:urShow .3s ease forwards;}
    .is-calm .ur-slip.is-flying{animation:urHide ${FLY_MS}ms ease forwards;}
    .is-calm .ur-ring{display:none;}`;

  if (typeof document !== 'undefined' && document.head) {
    const style = document.createElement('style');
    style.id = 'utsuroba-return-style';
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  const api = Object.freeze({ lengthMs, play, dancePose });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.UtsurobaReturn = api;
})(typeof window !== 'undefined' ? window : globalThis);
