/* ============================================================
   Muenba's ghost ledger comes alive
   js/ui/muenba-fog.js   (muenba-profile.html)

   Drifting title letters, a flashlight in the fog, and short English lines
   from Nuppi, the ghosts and the Jerks. Only for looking and listening: it
   reads the page and never writes to the save. The page redraws itself after
   every save, so taps are caught here on the document, not on the pieces.
   ============================================================ */
(function () {
  'use strict';

  const SFX = window.MuenbaFogSFX;
  const moves = !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  // [English, Japanese in kana]. Short sentences a beginner can read aloud.
  const LINES = {
    nuppi: [
      ['Hello! It is foggy today.', 'こんにちは！ きょうは きりが ふかいね。'],
      ['Shh! Can you hear a ghost?', 'しーっ！ ゴーストの おとが きこえる？'],
      ['Use your flashlight!', 'ライトを つかってね！'],
      ['Please bring me some orbs!', 'オーブを もってきてね！'],
      ['Be careful! Jerks are near.', 'きをつけて！ イジワルが ちかくに いるよ。']
    ],
    fuzzle: [['Boo! Were you scared?', 'ばあ！ びっくりした？'], ['Wait! I can do it better!', 'まって！ もっと うまく できるよ！']],
    glimmer: [['Look! It is so shiny!', 'みて！ ぴかぴかだよ！'], ['Come back, little sparkle!', 'もどってきて、ちいさな きらきら！']],
    nibsy: [['Did you hear that?', 'いまの おと、きこえた？'], ['I found a tiny noise!', 'ちいさな おとを みつけたよ！']],
    tinklet: [['Ding-dong! Too loud?', 'りんりん！ うるさかった？'], ['Listen to my bell!', 'わたしの ベルを きいて！']],
    twiddle: [['Round and round I go!', 'くるくる まわるよ！'], ['Left or right? I don’t know!', 'ひだり？ みぎ？ わからない！']],
    hiding: [['I am not here!', 'ここには いないよ！'], ['Shh! I am hiding.', 'しーっ！ かくれているの。'], ['You can’t see me!', 'みえないでしょ！']],
    jerk: [['Go away!', 'あっちへ いって！'], ['You can’t catch me!', 'つかまらないよ！']],
    jar: [['What pretty lights!', 'きれいな ひかりだね！'], ['Let’s find more orbs!', 'もっと オーブを さがそう！']],
    empty: [['The jar is empty. Let’s go!', 'びんは からっぽ。さあ いこう！']]
  };
  const turn = {};
  function nextLine(kind) {
    const list = LINES[kind];
    turn[kind] = turn[kind] === undefined ? 0 : (turn[kind] + 1) % list.length;
    return list[turn[kind]];
  }

  /* ── One speech bubble, placed over whoever is talking ───────────── */
  const bubble = document.createElement('p');
  bubble.className = 'spook-say';
  bubble.setAttribute('role', 'status');
  bubble.hidden = true;
  document.body.appendChild(bubble);
  let hush = 0;
  function say(kind, el, rude) {
    const line = nextLine(kind);
    const en = document.createElement('b'), jp = document.createElement('span');
    en.textContent = line[0];
    jp.textContent = line[1];
    jp.className = 'jp';
    jp.lang = 'ja';
    bubble.replaceChildren(en, jp);
    bubble.classList.toggle('is-rude', !!rude);
    bubble.hidden = false;
    const box = el.getBoundingClientRect(), wide = document.documentElement.clientWidth;
    const w = bubble.offsetWidth, middle = box.left + box.width / 2;
    const left = Math.max(10, Math.min(wide - w - 10, middle - w / 2));
    // Above the speaker, or just inside its top edge when there is no room.
    const top = Math.max(10, box.top - bubble.offsetHeight - 12);
    bubble.style.left = `${left + window.scrollX}px`;
    bubble.style.top = `${top + window.scrollY}px`;
    bubble.style.setProperty('--tail', `${Math.max(20, Math.min(w - 20, middle - left))}px`);
    if (moves) bubble.animate([{ opacity: 0, transform: 'translateY(10px) scale(.85)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,1.5,.4,1)' });
    clearTimeout(hush);
    hush = setTimeout(() => { bubble.hidden = true; }, 4200);
  }

  /* ── Little movements ────────────────────────────────────────────── */
  function act(el, frames, duration) {
    if (moves && el) el.animate(frames, { duration, easing: 'ease-in-out' });
  }
  const DANCE = {
    fuzzle: [{ transform: 'none' }, { transform: 'scale(1.45)' }, { transform: 'scale(.9)' }, { transform: 'none' }],
    glimmer: [{ filter: 'brightness(1)' }, { filter: 'brightness(2) drop-shadow(0 0 18px #fff)' }, { filter: 'brightness(1)' }],
    nibsy: [0, -5, 5, -4, 4, 0].map(x => ({ transform: `translateX(${x}px)` })),
    tinklet: [0, -18, 16, -10, 6, 0].map(r => ({ transform: `rotate(${r}deg)` })),
    twiddle: [{ transform: 'rotate(0)' }, { transform: 'rotate(720deg)' }]
  };
  function wisps(el, count, color) {
    if (!moves) return;
    const box = el.getBoundingClientRect();
    for (let i = 0; i < count; i++) {
      const bit = document.createElement('i');
      bit.className = 'wisp-bit';
      bit.style.cssText = `left:${box.left + box.width * Math.random()}px;top:${box.top + box.height * (0.3 + Math.random() * 0.5)}px;--c:${color}`;
      document.body.appendChild(bit);
      const side = Math.random() * 50 - 25;
      bit.animate([
        { transform: 'translate(0,0) scale(.5)', opacity: 0 },
        { transform: `translate(${side}px,-34px) scale(1)`, opacity: 0.95, offset: 0.35 },
        { transform: `translate(${-side}px,-${80 + Math.random() * 60}px) scale(.2)`, opacity: 0 }
      ], { duration: 1000 + Math.random() * 700, easing: 'ease-out' }).onfinish = () => bit.remove();
    }
  }
  const ECTO = '#8cffb4', PINK = '#ff7aa8';

  /* ── The title: every letter floats, and is a ghost note ─────────── */
  const title = document.getElementById('page-title');
  title.setAttribute('aria-label', 'Muenba');
  title.querySelectorAll('.jp, .en-only').forEach(word => {
    word.setAttribute('aria-hidden', 'true');
    word.innerHTML = Array.from(word.textContent).map((ch, i) => `<span class="ghost-letter" data-letter="${i}" style="--i:${i}">${ch}</span>`).join('');
  });

  /* ── Taps ────────────────────────────────────────────────────────── */
  document.addEventListener('click', event => {
    const hit = selector => event.target.closest(selector);
    let el;
    if ((el = hit('[data-letter]'))) {
      act(el, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-22px) scale(1.2)', opacity: 0.15 }, { transform: 'none', opacity: 1 }], 900);
      wisps(el, 6, ECTO);
    } else if ((el = hit('#nuppi'))) {
      say('nuppi', el);
      act(el.querySelector('img'), [{ transform: 'none' }, { transform: 'rotate(-5deg) scale(1.05)' }, { transform: 'rotate(4deg)' }, { transform: 'none' }], 600);
    } else if ((el = hit('[data-ghost]'))) {
      const id = el.dataset.ghost, img = el.querySelector('img') || el;
      if (el.dataset.found === '1') {
        say(LINES[id] ? id : 'fuzzle', el);
        act(img, DANCE[id] || DANCE.fuzzle, 850);
        wisps(img, 7, ECTO);
      } else {
        say('hiding', el);
        act(img, [{ transform: 'none' }, { transform: 'translateY(-10px)' }, { transform: 'translateY(34px) scale(.7)', opacity: 0 }, { transform: 'none' }], 1100);
      }
    } else if ((el = hit('.jerk, .jerk-crowd'))) {
      say('jerk', el, true);
      act(el, [0, -7, 7, -6, 5, 0].map(x => ({ transform: `translateX(${x}px)` })), 420);
      wisps(el, 6, PINK);
    } else if ((el = hit('[data-jar]'))) {
      const count = Number(el.dataset.jar) || 0;
      say(count ? 'jar' : 'empty', el);
      act(el, [0, -3, 3, -2, 1, 0].map(r => ({ transform: `rotate(${r}deg)` })), 520);
      if (count) wisps(el, 10, ECTO);
    }
  }, true);

  /* ── The flashlight: follows a finger or the mouse over the fog ──── */
  function light(event) {
    const fog = event.target.closest && event.target.closest('.fog');
    if (!fog) return;
    const box = fog.getBoundingClientRect();
    fog.style.setProperty('--lx', `${event.clientX - box.left}px`);
    fog.style.setProperty('--ly', `${event.clientY - box.top}px`);
    fog.classList.add('is-lit');
  }
  document.addEventListener('pointermove', light, { passive: true });
  document.addEventListener('pointerdown', light, { passive: true });

  /* ── The day's first tap: the fog rolls in ───────────────────────── */
  window.BoohaMedalVoice.setup({ look: 'muenba', isOn: SFX.isOn, quiet: SFX.duck });
  window.BoohaSoundDay.opening('muenba', SFX, () => {
    SFX.show();
    const letters = Array.from(title.querySelectorAll('.ghost-letter')).filter(l => l.offsetWidth);
    const rise = at => letters.forEach((l, i) => setTimeout(() => {
      act(l, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-26px) scale(1.25)', opacity: 0.2 }, { transform: 'none', opacity: 1 }], 1100);
      wisps(l, 5, ECTO);
    }, at + i * 260));
    [250, 2400, 4600].forEach(rise);
    document.querySelectorAll('[data-ghost]').forEach((g, i) => setTimeout(() => act(g.querySelector('img') || g, DANCE[g.dataset.ghost] || DANCE.fuzzle, 850), 2200 + (i % 5) * 900));
    setTimeout(() => act(document.querySelector('#nuppi img'), [{ transform: 'none' }, { transform: 'rotate(-5deg) scale(1.05)' }, { transform: 'rotate(4deg)' }, { transform: 'none' }], 700), 6700);
    setTimeout(() => letters.forEach(l => { act(l, [0, -7, 7, -6, 5, 0].map(x => ({ transform: `translateX(${x}px)` })), 420); wisps(l, 3, PINK); }), 8200);
  });

  /* ── Sound switch ────────────────────────────────────────────────── */
  const toggle = document.getElementById('sound-toggle');
  const show = () => toggle.setAttribute('aria-pressed', String(SFX.isOn()));
  toggle.addEventListener('click', () => { SFX.set(!SFX.isOn()); show(); });
  show();
})();
