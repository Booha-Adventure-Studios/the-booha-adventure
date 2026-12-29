/* ============================================================
   Marietta's memory garden comes alive
   js/ui/grimmerglen-garden.js   (grimmerglen-profile.html)

   Wobbly candy letters, flowers that ripple under a finger, and the wibble game:
   Marietta loses a word, the picture is the hint, and the student says the
   real word before it comes back. Nothing is scored, and nothing is written
   to the save. The page redraws itself after every save, so taps are caught
   on the document, not on the pieces.
   ============================================================ */
(function () {
  'use strict';

  const SFX = window.GlenGardenSFX;
  const moves = !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const CANDY = ['#ee4f9b', '#8a63e0', '#1f9f8a', '#e58a12', '#d94f7a', '#4f83dc', '#b04fc4'];
  const GUESS_MS = 3200;

  // [picture, before the word, the lost word, after it, Japanese once it is back,
  //  Marietta's recording: grimmerglen/wibble/<name>.mp3, beside her other clips]
  const WIBBLES = [
    ['pillow', 'I sleep on my ', 'pillow', '.', 'まくらで ねるよ。', 'pillow'],
    ['book', 'I read my ', 'book', '.', 'ほんを よむよ。', 'book'],
    ['ball', 'I throw my ', 'ball', '.', 'ボールを なげるよ。', 'ball'],
    ['teddyBear', 'I hug my ', 'teddy bear', '.', 'ぬいぐるみを ぎゅっと するよ。', 'teddy-bear'],
    ['toGoCoffeeCup', 'Careful! My ', 'coffee', ' is hot!', 'きをつけて！ コーヒーは あついよ。', 'coffee'],
    ['ticket', 'I show my ', 'ticket', '.', 'チケットを みせるよ。', 'ticket'],
    ['backpack', 'I carry my ', 'backpack', '.', 'リュックを せおうよ。', 'backpack'],
    ['banner', 'I hang up my ', 'banner', '.', 'かざりを つけるよ。', 'banner']
  ];

  /* ── Little movements ────────────────────────────────────────────── */
  function act(el, frames, duration) {
    if (moves && el) el.animate(frames, { duration, easing: 'ease-in-out' });
  }
  const JELLY = [{ transform: 'none' }, { transform: 'scale(1.25,.75)' }, { transform: 'scale(.82,1.22)' }, { transform: 'scale(1.08,.94)' }, { transform: 'none' }];
  function petals(el, count, marks) {
    if (!moves) return;
    const box = el.getBoundingClientRect(), shapes = marks || '✿❀♥';
    for (let i = 0; i < count; i++) {
      const bit = document.createElement('i');
      bit.className = 'petal-bit';
      bit.textContent = shapes[i % shapes.length];
      bit.style.cssText = `left:${box.left + box.width / 2}px;top:${box.top + box.height / 2}px;color:${CANDY[Math.floor(Math.random() * CANDY.length)]}`;
      document.body.appendChild(bit);
      const x = (Math.random() - 0.5) * (box.width + 110), y = 50 + Math.random() * 60;
      bit.animate([
        { transform: 'translate(-50%,-50%) scale(.3)', opacity: 1 },
        { transform: `translate(${x * 0.7}px,${-y}px) rotate(${x}deg) scale(1)`, opacity: 1, offset: 0.4 },
        { transform: `translate(${x}px,${y * 0.8}px) rotate(${x * 3}deg) scale(.7)`, opacity: 0 }
      ], { duration: 1100 + Math.random() * 600, easing: 'ease-out' }).onfinish = () => bit.remove();
    }
  }

  /* ── The title: every letter is a piece of candy and a note ──────── */
  const title = document.getElementById('page-title');
  title.setAttribute('aria-label', 'Grimmerglen');
  title.querySelectorAll('.jp, .en-only').forEach(word => {
    word.setAttribute('aria-hidden', 'true');
    word.innerHTML = Array.from(word.textContent).map((ch, i) => `<span class="candy" data-letter="${i}" style="--i:${i};--c:${CANDY[i % CANDY.length]}">${ch}</span>`).join('');
  });

  /* ── The wibble game ─────────────────────────────────────────────── */
  const marietta = document.getElementById('marietta'), face = marietta.querySelector('img');
  const FACES = 'assets/img/grimmerglen/marietta/marietta_';
  const RESTING = face.getAttribute('src');
  const bubble = document.createElement('div');
  bubble.className = 'glen-say';
  bubble.setAttribute('role', 'status');
  bubble.hidden = true;
  document.body.appendChild(bubble);
  let turn = -1, lost = null, timer = 0;

  // Her voice says the whole sentence once the real word is back, each one
  // once a day. Without it (offline, sound off) the game plays the same.
  const S = window.BoohaSFX, DAY = window.BoohaSoundDay;
  const ready = new Set(), missing = new Set();
  let speaking = '';
  function fetchVoice(name) {
    if (!S || !SFX.isOn() || ready.has(name) || missing.has(name) || DAY.heard(`wibble:${name}`)) return;
    const base = String((window.BOOHA_MEDIA || {}).audioRoot || '').replace(/\/+$/, '');
    if (!base) return;
    S.load(`wibble ${name}`, new URL(`../grimmerglen/wibble/${name}.mp3`, `${base}/`).href).then(ok => (ok ? ready : missing).add(name));
  }
  function hush() {
    if (!speaking) return;
    const name = speaking;
    speaking = '';
    S.stop(name);
    SFX.duck(false);
  }
  function speak(name) {
    // The day's big show finishes first; this sentence keeps its turn for later.
    if (!ready.has(name) || SFX.showing() || window.BoohaMedalVoice.isOpen() || !DAY.first(`wibble:${name}`, SFX)) return;
    const mine = speaking = `wibble ${name}`;
    SFX.duck(true);
    S.play(mine, { onEnd: () => { if (speaking === mine) hush(); } });
  }

  function place() {
    const box = marietta.getBoundingClientRect(), wide = document.documentElement.clientWidth, w = bubble.offsetWidth;
    const middle = box.left + box.width / 2;
    const left = Math.max(10, Math.min(wide - w - 10, middle - w / 2));
    bubble.style.left = `${left + window.scrollX}px`;
    bubble.style.top = `${Math.max(10, box.top - bubble.offsetHeight - 10) + window.scrollY}px`;
    bubble.style.setProperty('--tail', `${middle - left}px`);
  }
  function rest() {
    bubble.hidden = true;
    face.src = RESTING;
  }
  function loseWord() {
    turn = (turn + 1) % WIBBLES.length;
    lost = WIBBLES[turn];
    const picture = ((window.GRIMMERGLEN_DATA || {}).collectibles || {})[lost[0]] || '';
    bubble.innerHTML = `<img src="${picture}" alt="" width="58" height="58"><div><p lang="en">${lost[1]}<b class="wibble">wibble</b>${lost[3]}</p><span class="hint">What’s the real word?<span class="jp" lang="ja"> ほんとうの ことばは？</span></span></div>`;
    bubble.hidden = false;
    place();
    face.src = `${FACES}lost.webp`;
    act(marietta, JELLY, 520);
    fetchVoice(lost[5]);
    clearTimeout(timer);
    timer = setTimeout(findWord, GUESS_MS);
  }
  function findWord() {
    if (!lost) return;
    const line = lost;
    lost = null;
    const word = bubble.querySelector('.wibble');
    word.className = 'real';
    word.textContent = line[2];
    bubble.querySelector('.hint').innerHTML = `<span class="jp" lang="ja">${line[4]}</span>`;
    face.src = `${FACES}laugh.webp`;
    place();
    act(word, JELLY, 520);
    petals(word, 12);
    speak(line[5]);
    clearTimeout(timer);
    timer = setTimeout(rest, 4200);
  }

  /* ── Flowers: tap one, or slide across them all ──────────────────── */
  let lastFlower = null;
  function flowerAt(event) {
    const under = document.elementFromPoint(event.clientX, event.clientY);
    const flower = under && under.closest('.blooms span');
    if (!flower || flower === lastFlower) { lastFlower = flower; return; }
    // A fast finger jumps over flowers: ripple the ones it passed as well.
    const all = Array.from(flower.parentNode.children), to = all.indexOf(flower), from = all.indexOf(lastFlower);
    const back = to < from ? -1 : 1, passed = from >= 0 && Math.abs(to - from) < 12 ? Math.abs(to - from) : 1;
    for (let i = 0; i < passed; i++) {
      const n = to - back * (passed - 1 - i);
      setTimeout(() => {
        act(all[n], [{ transform: 'none' }, { transform: 'translateY(-9px) scale(1.5) rotate(20deg)' }, { transform: 'none' }], 420);
        if (all[n].classList.contains('on')) petals(all[n], 2, '✿');
      }, i * 45);
    }
    lastFlower = flower;
  }
  document.addEventListener('pointerdown', event => {
    lastFlower = null;
    if (event.target.closest('.blooms')) flowerAt(event);
  }, { passive: true });
  document.addEventListener('pointermove', event => {
    if (event.buttons && event.target.closest && event.target.closest('.blooms')) flowerAt(event);
  }, { passive: true });

  /* ── Taps ────────────────────────────────────────────────────────── */
  document.addEventListener('click', event => {
    const hit = selector => event.target.closest(selector);
    const nth = el => Array.prototype.indexOf.call(el.parentNode.children, el);
    let el;
    if ((el = hit('[data-letter]'))) {
      act(el, JELLY, 560);
      petals(el, 5);
    } else if (hit('#marietta')) {
      if (speaking) act(marietta, JELLY, 520);   // she finishes her sentence first
      else if (lost) findWord();
      else loseWord();
    } else if (hit('.wm, a[href]')) {
      hush();                                    // a medal speaks alone
    } else if ((el = hit('.memory-photo'))) {
      const card = el.closest('.memory-card');
      act(el.firstElementChild, JELLY, 520);
      if (card.dataset.found === 'true') petals(el, 5, '♥');
    } else if ((el = hit('[data-jar]'))) {
      const count = Number(el.dataset.jar) || 0;
      act(el, [0, -4, 4, -3, 2, 0].map(r => ({ transform: `rotate(${r}deg)` })), 560);
      if (count) petals(el, 10, '★✦');
    } else if ((el = hit('.dream-ball'))) {
      act(el, [{ transform: 'none' }, { transform: 'translateY(-16px) scale(1.05)' }, { transform: 'none' }], 900);
    }
  }, true);

  /* ── The day's first tap: the garden wakes up ────────────────────── */
  window.BoohaMedalVoice.setup({ look: 'grimmerglen', isOn: SFX.isOn, quiet: SFX.duck });
  window.BoohaSoundDay.opening('grimmerglen', SFX, () => {
    SFX.show();
    const letters = Array.from(title.querySelectorAll('.candy')).filter(l => l.offsetWidth);
    const wave = (at, gap) => letters.forEach((l, i) => setTimeout(() => { act(l, JELLY, 560); petals(l, 4); }, at + i * gap));
    wave(0, 110);
    [1050, 3690].forEach(at => wave(at, 330));
    document.querySelectorAll('.blooms span').forEach((f, i) => setTimeout(() => act(f, [{ transform: 'none' }, { transform: 'translateY(-9px) scale(1.5) rotate(20deg)' }, { transform: 'none' }], 420), i * 45));
    setTimeout(() => act(marietta, JELLY, 520), 6400);
    setTimeout(() => petals(marietta, 24), 7500);
  }, () => !!speaking);

  /* ── Sound switch ────────────────────────────────────────────────── */
  const toggle = document.getElementById('sound-toggle');
  const show = () => toggle.setAttribute('aria-pressed', String(SFX.isOn()));
  toggle.addEventListener('click', () => { SFX.set(!SFX.isOn()); if (!SFX.isOn()) hush(); show(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); });
  window.addEventListener('pagehide', hush);
  show();
})();
