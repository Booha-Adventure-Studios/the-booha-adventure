/* ============================================================
   Medals that talk
   js/ui/medal-voice.js   (profile, utsuroba-, arcade- and millersburg-profile)

   Tap a medal you have won and it says one short English sentence about what
   you did: "I caught my first ghost!" Then it is your turn to say it. A medal
   you have not won yet only shows how to win it.

   LINES holds one sentence for every medal in js/core/trophy-case.js, true
   from its first tier to its last. The recordings are <file>.mp3 in the
   medals/ folder, beside the curriculum audio (js/core/media-config.js).
   Without a recording, or without a connection, the sentence is still there
   to read and say. Nothing is recorded, scored or saved.

   It can't be mashed: one voice at a time, always to its end, then a short
   rest before the next. Pages ask busy() first and ignore the tap if it is,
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
  const VOICE_AFTER_MS = 650;   // the medal's own little sound goes first
  const REST_MS = 1500;         // quiet after a voice: the student's turn to say it
  const TAP_MS = 900;           // one medal at a time; longer than VOICE_AFTER_MS, so mashing can't hold a voice back
  const clock = () => (root.performance ? root.performance.now() : Date.now());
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

  let card = null, shown = null, turn = 0, playing = '';
  let waiting = false, freeAt = -Infinity, tapAt = -Infinity;

  const busy = () => !!playing || clock() - tapAt < TAP_MS;
  // Stop the voice (or its quiet ending) and start the rest.
  function silence() {
    if (!playing) return;
    if (root.BoohaSFX) root.BoohaSFX.stop(playing);
    playing = '';
    freeAt = clock() + REST_MS;
    if (card) card.classList.add('is-resting');
    setTimeout(() => { if (card && !waiting && !playing && clock() >= freeAt) card.classList.remove('is-resting'); }, REST_MS + 30);
  }
  function hush() {
    turn++;
    waiting = false;
    silence();
    if (card) card.classList.remove('is-talking');
    if (shown && shown.quiet) shown.quiet(false);
  }
  function close() {
    hush();
    if (card) card.hidden = true;
    shown = null;
  }
  async function speak(wait) {
    if (!shown || !shown.line || playing || waiting) return;
    waiting = true;
    card.classList.add('is-resting');
    const mine = ++turn, now = shown, S = root.BoohaSFX, url = clipUrl(now.line.file), name = `medal ${now.line.file}`;
    card.classList.remove('is-yours');
    const rest = new Promise(done => setTimeout(done, Math.max(wait, freeAt - clock())));
    const ok = !!(S && url) && await S.load(name, url);
    await rest;
    if (mine !== turn) return;
    waiting = false;
    card.classList.remove('is-resting');
    if (!ok || !S.isRunning()) { card.classList.toggle('no-voice', !ok); card.classList.add('is-yours'); return; }
    playing = name;
    if (now.quiet) now.quiet(true);
    card.classList.add('is-talking');
    const yourTurn = () => {
      if (mine !== turn) return;
      turn++;
      silence();
      card.classList.remove('is-talking');
      card.classList.add('is-yours');
      if (now.quiet) now.quiet(false);
    };
    S.play(name, { onEnd: yourTurn });
    setTimeout(yourTurn, spokenSeconds(S.buffer(name)) * 1000);
  }

  function build() {
    card = document.createElement('div');
    card.className = 'mv-card';
    card.hidden = true;
    card.setAttribute('role', 'status');
    document.body.appendChild(card);
    card.addEventListener('click', event => {
      if (event.target.closest('.mv-close')) close();
      else if (event.target.closest('.mv-play') && clock() >= freeAt) speak(0);
    });
    document.addEventListener('click', event => {
      if (shown && !card.contains(event.target) && !event.target.closest('[data-medal-voice], .medal, .prize')) close();
    });
    document.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); });
    root.addEventListener('pagehide', hush);
  }

  /* show(medal, options): medal is an item from BoohaTrophies.evaluate().
     options.img    the medal's picture
     options.quiet  called with true while the voice plays, then false
     Returns false, and changes nothing, while busy(). */
  function show(medal, options) {
    if (!medal || busy()) return false;
    tapAt = clock();
    if (!card) build();
    hush();
    const line = medal.on ? lineFor(medal.id) : null;
    shown = { line, quiet: options && options.quiet };
    card.className = `mv-card${line ? '' : ' is-locked'}`;
    card.innerHTML = `
      <img src="${esc(options && options.img)}" alt="" width="256" height="256">
      <div class="mv-words"><b class="mv-name">${esc(medal.en)}</b>
        <p class="mv-line" lang="en">${esc(line ? line.en : medal.how)}<span class="jp mv-jp" lang="ja">${esc(line ? line.jp : medal.howJp)}</span></p>
        ${line ? '<p class="mv-you">Now you say it!<span class="jp" lang="ja"> きみも いってみよう！</span></p>' : ''}</div>
      ${line ? '<button type="button" class="mv-play" aria-label="Listen / きく"><svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>' : ''}
      <button type="button" class="mv-close" aria-label="Close / とじる">×</button>`;
    card.hidden = false;
    if (line) speak(VOICE_AFTER_MS);
    return true;
  }

  root.BoohaMedalVoice = Object.freeze({ LINES, lineFor, clipUrl, spokenSeconds, busy, show, close });
})(typeof window !== 'undefined' ? window : globalThis);
