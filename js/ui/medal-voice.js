/* ============================================================
   Medals that talk
   js/ui/medal-voice.js   (profile.html and every world's profile)

   Tap a medal you have won and it opens in the middle of the screen, in that
   world's own style, with one short English sentence about what you did:
   "I caught my first ghost!" Tap Listen to hear it; then it is your turn to
   say it. A medal you have not won yet shows how to win it, and how close you are.

   Nothing plays by itself (Safari wants a tap first, and so does a classroom).
   After a voice, Listen rests for REST_MS on every medal, and a ring fills up
   around the button. Closing the card or loading the page again does not skip it.

   LINES holds one sentence for every medal in js/core/trophy-case.js, true
   from its first tier to its last. The recordings are <file>.mp3 in the
   medals/ folder, beside the curriculum audio (js/core/media-config.js).
   Without a recording, or without a connection, the sentence is still there
   to read and say. Nothing is recorded, scored or saved.

   It can't be mashed: one voice at a time, always to its end, then the rest
   before the next. Pages ask busy() first and ignore the tap if it is,
   so their own medal sounds can't pile up on the voice either.
   ============================================================ */
(function (root) {
  'use strict';

  const LINES = Object.freeze({
    // medal id: [file, what it says, in Japanese]
    'first_game': ['first-game', 'I finished my first game!', 'はじめて ゲームを クリアしたよ！'],
    'daily_check': ['daily-check', 'I keep practicing my English!', 'えいごの れんしゅうを つづけているよ！'],
    'combo_spark': ['combo-spark', 'I got ten in a row!', '10れんぞく せいかいしたよ！'],
    'rainbow_master': ['rainbow-master', 'I got a rainbow star!', 'にじいろスターを とったよ！'],
    'crown_collector': ['crown-collector', 'I got a perfect score!', 'まんてんを とったよ！'],
    'week_boss_slayer': ['week-boss', 'I beat the Week Boss!', 'ウィークボスを たおしたよ！'],
    'juku_scholar': ['juku-scholar', 'I got my first report!', 'はじめての レポートを もらったよ！'],
    'word_keeper': ['word-keeper', 'I finished all the word games!', 'たんごの ゲームを ぜんぶ クリアしたよ！'],
    'sentence_builder': ['sentence-builder', 'I can make sentences!', 'えいごの ぶんが つくれるよ！'],
    'sharp_listener': ['sharp-listener', "I'm a good listener!", 'きくのが とくいだよ！'],
    'champion': ['champion', 'I finished all nine games!', '9つの ゲームを ぜんぶ クリアしたよ！'],
    'utsuroba:memory': ['utsuroba-memory', 'I helped someone remember!', 'おもいだす おてつだいを したよ！'],
    'utsuroba:stories': ['utsuroba-stories', 'I read lots of stories!', 'ものがたりを たくさん よんだよ！'],
    'utsuroba:deep': ['utsuroba-deep', 'I read a really hard story!', 'とっても むずかしい ものがたりを よんだよ！'],
    'utsuroba:words': ['utsuroba-words', 'I learned new words!', 'あたらしい ことばを おぼえたよ！'],
    'utsuroba:echoes': ['utsuroba-echoes', 'I put the clues together!', 'てがかりを つなげたよ！'],
    'muenba:first_briefing': ['muenba-friend', 'I made a new friend!', 'あたらしい ともだちが できたよ！'],
    'muenba:first_ghost': ['muenba-first-ghost', 'I caught my first ghost!', 'はじめて ゴーストを つかまえたよ！'],
    'muenba:cleared': ['muenba-all-ghosts', 'I caught all five ghosts!', '5たいの ゴーストを ぜんぶ つかまえたよ！'],
    'wanderer_host': ['wanderer-host', 'I met so many travelers!', 'たくさんの たびびとに あったよ！'],
    'grimmerglen:first_memory': ['grimmerglen-memory', 'I found a memory!', 'おもいでを みつけたよ！'],
    'grimmerglen:all_memories': ['grimmerglen-all-memories', 'I found every memory!', 'おもいでを ぜんぶ みつけたよ！'],
    'grimmerglen:rooms_explored': ['grimmerglen-rooms', 'I looked in every room!', 'ぜんぶの へやを みてきたよ！'],
    'world_traveler': ['world-traveler', 'I visited so many worlds!', 'たくさんの せかいに いってきたよ！'],
    'millersburg:dawn': ['millersburg-dawn', 'I stayed up until morning!', 'あさまで がんばったよ！'],
    'millersburg:straw': ['millersburg-straw', 'I zapped a lot of scarecrows!', 'かかしを いっぱい やっつけたよ！'],
    'millersburg:perfect': ['millersburg-perfect', 'I got ten out of ten!', '10もん ぜんぶ せいかいしたよ！'],
    'millersburg:hero': ['millersburg-hero', 'I saved the town!', 'まちを まもったよ！'],
    'millersburg:regular': ['millersburg-regular', 'I came back again and again!', 'なんども なんども きたよ！'],
    'arcade:explorer': ['arcade-explorer', 'I played lots of games!', 'いろんな ゲームで あそんだよ！'],
    'arcade:invaders': ['arcade-invaders', 'I stopped the space bugs!', 'うちゅうの むしを やっつけたよ！'],
    'arcade:blocks': ['arcade-blocks', "I'm really good at blocks!", 'ブロックが とっても とくいだよ！'],
    'arcade:feed': ['arcade-feed', 'Booha ate all the candy!', 'ブーハーが キャンディを ぜんぶ たべたよ！'],
    'arcade:destruction': ['arcade-destruction', 'I broke everything!', 'ぜんぶ こわしちゃった！'],
    'arcade:dash': ['arcade-dash', 'I ran all night!', 'ひとばんじゅう はしったよ！'],
    'arcade:akiya': ['arcade-akiya', 'I got out of the scary house!', 'こわい いえから にげだしたよ！'],
    'three_courses': ['three-courses', 'I tried all three courses!', '3つの コースに ちょうせんしたよ！'],
    'all_complete': ['booha-master', 'I finished every game!', 'ぜんぶの ゲームを クリアしたよ！']
  });

  // The other courses' Champions (br:all_complete…) say what a Champion says.
  function lineFor(id) {
    const line = LINES[/^(pb|br|bc):all_complete$/.test(id) ? 'champion' : id];
    return line ? { file: line[0], en: line[1], jp: line[2] } : null;
  }
  function clipUrl(file) {
    const base = String((root.BOOHA_MEDIA && root.BOOHA_MEDIA.audioRoot) || '').replace(/\/+$/, '');
    return base ? new URL(`../medals/${file}.mp3`, `${base}/`).href : '';
  }

  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const REST_MS = 5000;         // quiet after a voice: time to say it once, and no mashing
  const LEAD = 0.4;             // seconds a speaker gets to wake up before the first word (js/booha-sfx.js)
  const TAP_MS = 900;           // one medal at a time
  const REST_KEY = 'booha_medal_rest';
  const clock = () => Date.now();   // also right after the page is loaded again
  // Seconds until the voice stops. Recordings can end in a second or two of
  // quiet, and the student's turn should not wait for that.
  function spokenSeconds(buffer) {
    const data = buffer.getChannelData(0), size = Math.max(1, Math.round(buffer.sampleRate / 50));
    const loud = [];
    for (let i = 0; i < data.length; i += size) {
      let sum = 0;
      const end = Math.min(data.length, i + size);
      for (let j = i; j < end; j++) sum += data[j] * data[j];
      loud.push(Math.sqrt(sum / (end - i)));
    }
    const floor = loud.reduce((top, v) => Math.max(top, v), 0) * 0.03;
    let last = loud.length - 1;
    while (last > 0 && loud[last] <= floor) last--;
    return Math.min(buffer.duration, (last + 1) * size / buffer.sampleRate + 0.12);
  }

  // The page's own look and sounds: setup({ look, quiet }).
  const page = { look: 'log', quiet: null };
  const setup = options => { Object.assign(page, options); };
  const quiet = value => { if (page.quiet) page.quiet(value); };
  const moves = !!root.matchMedia && !root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // What flies out of a medal: [shapes, colors].
  const BITS = {
    log: ['★✦●', ['#ffd34d', '#ffe9a8', '#ff9ed0']],
    arcade: ['■●▲✚', ['#ff5fc8', '#3de8ff', '#b6ff4a', '#ffe45c']],
    millersburg: ['★✶❘', ['#ffc94a', '#e3b252', '#ff8a3c']],
    muenba: ['●○✦', ['#8cffb4', '#d9ffe6', '#4fd98a']],
    grimmerglen: ['✿❀♥★', ['#ff8fc8', '#b89cf0', '#7fd6c2', '#ffd36b']],
    utsuroba: ['●◆✦', ['#ffcf6b', '#ffe7b0', '#d0543d']]
  };
  function sparkle(count) {
    const from = moves && card.querySelector('.mv-medal');
    if (!from) return;
    const box = from.getBoundingClientRect(), [shapes, colors] = BITS[page.look] || BITS.log;
    for (let i = 0; i < count; i++) {
      const bit = document.createElement('i'), way = Math.random() * Math.PI * 2, far = box.width * (0.6 + Math.random() * 0.8);
      bit.className = 'mv-bit';
      bit.textContent = shapes[i % shapes.length];
      bit.style.cssText = `left:${box.left + box.width / 2}px;top:${box.top + box.height / 2}px;color:${colors[i % colors.length]}`;
      card.appendChild(bit);
      const x = Math.cos(way) * far, y = Math.sin(way) * far;
      bit.animate([
        { transform: 'translate(-50%,-50%) scale(.2)', opacity: 1 },
        { transform: `translate(${x}px,${y}px) scale(1.3) rotate(${x}deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${x * 1.15}px,${y + 70}px) scale(.3) rotate(${x * 2}deg)`, opacity: 0 }
      ], { duration: 900 + Math.random() * 700, easing: 'cubic-bezier(.15,.7,.4,1)' }).onfinish = () => bit.remove();
    }
  }

  let card = null, shown = null, turn = 0, playing = '', from = null;
  let waiting = false, freeAt = 0, tapAt = -Infinity, restTimer = 0;
  try { freeAt = Number(sessionStorage.getItem(REST_KEY)) || 0; } catch (_) {}
  // Never more than one rest, even if the clock of the iPad was changed.
  const restLeft = () => (freeAt - clock() > REST_MS ? 0 : Math.max(0, freeAt - clock()));

  const busy = () => !!playing || clock() - tapAt < TAP_MS;
  // Stop the voice (or its quiet ending) and start the rest.
  function silence() {
    if (!playing) return;
    if (root.BoohaSFX) root.BoohaSFX.stop(playing);
    playing = '';
    freeAt = clock() + REST_MS;
    try { sessionStorage.setItem(REST_KEY, String(freeAt)); } catch (_) {}
    rest();
  }
  // The ring around Listen: it starts as full as the rest is old.
  function rest() {
    const play = card && card.querySelector('.mv-play'), left = restLeft();
    clearTimeout(restTimer);
    if (!play) return;
    play.setAttribute('aria-disabled', left > 0 ? 'true' : 'false');
    play.setAttribute('aria-label', left > 0 ? 'Listen again soon / もうすこし まってね' : 'Listen / きく');
    if (!left) {
      if (card.classList.contains('is-resting')) { card.classList.remove('is-resting'); card.classList.add('is-ready'); }
      return;
    }
    play.style.setProperty('--rest', `${REST_MS}ms`);
    play.style.setProperty('--gone', `${left - REST_MS}ms`);
    card.classList.remove('is-ready');
    card.classList.add('is-resting');
    restTimer = setTimeout(rest, left + 30);
  }
  function hush() {
    turn++;
    waiting = false;
    silence();
    if (card) { card.classList.remove('is-talking'); card.classList.remove('is-loading'); }
    if (shown) quiet(false);
  }
  function close() {
    if (!shown) return;
    hush();
    card.hidden = true;
    shown = null;
    document.documentElement.classList.remove('mv-open');
    if (from && from.isConnected) from.focus({ preventScroll: true });
    from = null;
  }
  async function speak() {
    if (!shown || !shown.line || playing || waiting || restLeft()) return;
    waiting = true;
    card.classList.remove('is-ready'); card.classList.remove('is-new');
    card.classList.add('is-loading');
    const mine = ++turn, now = shown, S = root.BoohaSFX, url = clipUrl(now.line.file), name = `medal ${now.line.file}`;
    card.classList.remove('is-yours');
    const ok = !!(S && url) && await S.load(name, url, { lead: LEAD });
    // The tap wakes the audio, and that can take a moment.
    for (let i = 0; ok && i < 12 && mine === turn && !S.isRunning(); i++) await new Promise(done => setTimeout(done, 100));
    if (mine !== turn) return;
    waiting = false;
    card.classList.remove('is-loading');
    if (!ok || !S.isRunning()) { card.classList.toggle('no-voice', !ok); card.classList.add('is-yours'); return; }
    playing = name;
    quiet(true);
    card.classList.add('is-talking');
    const yourTurn = () => {
      if (mine !== turn) return;
      turn++;
      silence();
      card.classList.remove('is-talking');
      card.classList.add('is-yours');
      quiet(false);
    };
    S.play(name, { onEnd: yourTurn });
    setTimeout(yourTurn, spokenSeconds(S.buffer(name)) * 1000);
  }

  function build() {
    card = document.createElement('div');
    card.hidden = true;
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'mv-name');
    card.setAttribute('aria-describedby', 'mv-line');
    document.body.appendChild(card);
    card.addEventListener('click', event => {
      if (event.target.closest('.mv-play')) speak();
      else if (event.target.closest('.mv-close') || !event.target.closest('.mv-card')) close();
    });
    document.addEventListener('keydown', event => {
      if (!shown) return;
      if (event.key === 'Escape') close();
      // Only the card's own buttons while it is open.
      if (event.key === 'Tab') {
        const buttons = Array.from(card.querySelectorAll('button')).filter(b => b.offsetWidth);
        event.preventDefault();
        buttons[(buttons.indexOf(document.activeElement) + 1) % buttons.length].focus();
      }
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); });
    root.addEventListener('pagehide', hush);
  }

  const words = text => String(text).split(' ').map((w, i) => `<span class="mv-w" style="--w:${i}">${esc(w)}</span>`).join(' ');
  const count = n => Number(n).toLocaleString('en-US');

  /* show(medal, options): medal is an item from BoohaTrophies.evaluate().
     options.img    the medal's picture
     Returns false, and changes nothing, while busy(). */
  function show(medal, options) {
    if (!medal || busy()) return false;
    tapAt = clock();
    if (!card) build();
    hush();
    if (!shown) from = document.activeElement;
    const line = medal.on ? lineFor(medal.id) : null;
    shown = { id: medal.id, line };
    const close = medal.of > 0 && !medal.maxed ? Math.max(0, Math.min(1, medal.n / medal.of)) : -1;
    card.className = `mv-back mv-${page.look}${medal.on ? ' is-new' : ' is-locked'}`;
    card.innerHTML = `
      <div class="mv-card">
        <div class="mv-stage"><i class="mv-rays" aria-hidden="true"></i><div class="mv-medal"><img src="${esc(options && options.img)}" alt="" width="256" height="256"></div></div>
        <b class="mv-name" id="mv-name">${esc(medal.en)}<span class="jp" lang="ja">${esc(medal.jp)}</span></b>
        <p class="mv-line" id="mv-line" lang="en">${words(line ? line.en : medal.how)}</p>
        <p class="mv-jp jp" lang="ja">${esc(line ? line.jp : medal.howJp)}</p>
        ${close >= 0 ? `<div class="mv-next"><i class="mv-bar" aria-hidden="true"><i style="--p:${close}"></i></i><span>${count(medal.n)} / ${count(medal.of)}</span></div>` : ''}
        ${line ? '<p class="mv-you">Now you say it!<span class="jp" lang="ja"> きみも いってみよう！</span></p>' : ''}
        <div class="mv-buttons">${line ? '<button type="button" class="mv-play" aria-label="Listen / きく"><svg class="mv-ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46"/><circle class="mv-fill" cx="50" cy="50" r="46" pathLength="100"/></svg><svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>' : ''}
        <button type="button" class="mv-close">Close<span class="jp" lang="ja"> · とじる</span></button></div>
      </div>`;
    card.hidden = false;
    document.documentElement.classList.add('mv-open');
    const first = card.querySelector('.mv-play') || card.querySelector('.mv-close');
    if (first) first.focus({ preventScroll: true });
    rest();
    if (medal.on) setTimeout(() => { if (shown && shown.id === medal.id) sparkle(24); }, 420);
    // Fetched now, so Listen answers at once.
    if (line && root.BoohaSFX) { const url = clipUrl(line.file); if (url) Promise.resolve(root.BoohaSFX.load(`medal ${line.file}`, url, { lead: LEAD })).catch(() => {}); }
    return true;
  }
  const isOpen = () => !!shown;

  root.BoohaMedalVoice = Object.freeze({ LINES, lineFor, clipUrl, spokenSeconds, setup, busy, isOpen, show, close });
})(typeof window !== 'undefined' ? window : globalThis);
