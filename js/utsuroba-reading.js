/* ============================================================
   Utsuroba reading challenge
   js/utsuroba-reading.js  (utsuroba.html)

   The last step before a memory goes home. One small thing on each screen,
   with the Drifter standing by:

     order    tap three cards in the order it happened
     line     find the line in the story that answers the question
     meaning  choose what it means, then (proof) find the line that shows it
     done     the memory is whole; a postcard is there for those who want it

   The place begins almost without color. Every right answer lights a lantern
   and brings some of the color back. Each Drifter has a room of Utsuroba and
   three lantern colors for the cards (LOOKS).

   The story, word help and the Japanese are one tap away and never in the way.
   Utsuroba only says which Drifter and quest this is, and what to do at the
   end. Stories: content/utsuroba/episodes/*.json.
   Tests: tests/utsuroba-reading-shuffle.test.cjs, tests/utsuroba-reading-screen.test.cjs.
   ============================================================ */
(function () {
  'use strict';

  /* room: its lanterns fit the mood. lights: three card colors. */
  const LOOKS = {
    ks:  { room: 'room_12', lights: ['#ffca6b', '#ff9f78', '#b9c9ee'], dark: '#1c0c0a' },   // embers, a red mask, moonlight
    nto: { room: 'room_04', lights: ['#ff9dba', '#a5e8c8', '#d2b0ff'], dark: '#1d0b1c' },   // candy pink, mint, grape
    cg:  { room: 'room_06', lights: ['#a3e4fa', '#ffdc8a', '#c4bfff'], dark: '#07141f' },   // cold glass, his lantern, dusk
    bh:  { room: 'room_11', lights: ['#97e8cb', '#ffdb92', '#a6c9f7'], dark: '#08160f' },   // wet leaves, a lit window, rain
    bk:  { room: 'room_09', lights: ['#f29a7c', '#e6c56f', '#b8cd90'], dark: '#1b0d08' },   // rust, old brass, moss
    ph:  { room: 'room_05', lights: ['#d9b8ff', '#ffafc8', '#f7e2bd'], dark: '#150a20' },   // lavender, rose, cream
  };
  const DEFAULT_LOOK = { room: 'room_14', lights: ['#d9b8ff', '#ffdc8a', '#a3e4fa'], dark: '#120a1c' };
  const STAMPS = { lantern: '✦', candy: '●', reflection: '◈', window: '▱', thorn: '✣', ribbon: '❧' };

  const RIGHT_MS = 1700;       // the Drifter reacts, the color comes back
  const WRONG_MS = 750;        // cards shake; no taps count
  const SETTLE_MS = 350;       // a new screen ignores a tap already on its way

  const FURI = (window.UtsuFurigana && window.UtsuFurigana.sentence)
    ? window.UtsuFurigana
    : { sentence: value => String(value == null ? '' : value) };
  const furi = (text, readings) => FURI.sentence(text, readings || {});
  const calm = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sound = (name, value) => { if (window.UtsuSfx && window.UtsuSfx[name]) window.UtsuSfx[name](value); };

  let overlay = null;
  let closeCallback = null;
  let previousFocus = null;
  let stopFace = null;         // the blinking
  let session = 0;             // goes up when a reading opens or closes

  function escapeText(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ── Keyboard ── */
  function controlsOnTop() {
    const sheet = overlay.querySelector('.rd-sheet:not([hidden])');
    return Array.from((sheet || overlay).querySelectorAll('button:not([disabled])')).filter(control => control.getClientRects().length > 0);
  }
  function focusFirstControl() {
    if (!overlay) return;
    const control = controlsOnTop().find(button => !button.closest('.rd-top'));
    if (control) requestAnimationFrame(() => { try { control.focus({ preventScroll: true }); } catch (_) {} });
  }
  function trapFocus(event) {
    if (event.key !== 'Tab' || !overlay) return;
    const controls = controlsOnTop();
    if (!controls.length) return;
    const at = controls.indexOf(document.activeElement);
    const last = controls.length - 1;
    if (at < 0 || (event.shiftKey ? at === 0 : at === last)) {
      event.preventDefault();
      controls[event.shiftKey ? last : 0].focus();
    }
  }

  function close() {
    const callback = closeCallback;
    closeCallback = null;
    session += 1;
    if (stopFace) stopFace();
    stopFace = null;
    if (overlay) overlay.remove();
    overlay = null;
    if (callback) callback();
    if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
    previousFocus = null;
  }

  /* Lines that answer a question: the listed one, and any other the story
     file names as evidence for it. */
  function answerLines(question) {
    const main = question.type === 'inference' ? question.supportingLine : question.matchLine;
    return [...new Set([main, ...(question.evidenceLines || [])])].filter(Number.isInteger);
  }

  /* Colors for the lines to choose from. Never by speaker, and no line is the
     only one of its color (unless all are), or it would look like the answer. */
  function lineColor(i, count, turn) {
    return count <= 3 ? i : ((i % 2) + turn) % 3;
  }

  async function start(options) {
    const opts = options || {};
    if (overlay) close();
    previousFocus = document.activeElement;
    closeCallback = typeof opts.onClose === 'function' ? opts.onClose : null;
    const mine = ++session;
    const drifter = opts.drifter || {};
    const look = LOOKS[drifter.id] || DEFAULT_LOOK;
    const rooms = (window.UTSUROBA_DATA && window.UTSUROBA_DATA.rooms) || {};

    overlay = document.createElement('div');
    overlay.id = 'utsuroba-reading-challenge';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Reading memory');
    look.lights.forEach((color, i) => overlay.style.setProperty(`--l${i}`, color));
    overlay.style.setProperty('--dark', look.dark);
    overlay.innerHTML = `
      <img class="rd-room" alt="" src="${escapeText(rooms[look.room] ? rooms[look.room].bg : '')}">
      <div class="rd-shade"></div>
      <div class="rd-dim"></div>
      <div class="rd-motes" aria-hidden="true">${Array.from({ length: 9 }, (_, i) => `<i style="--n:${i};--c:var(--l${i % 3})"></i>`).join('')}</div>
      <div class="rd-figure is-${escapeText(drifter.id)}" aria-hidden="true">${drifter.sprite1 ? `<img class="rd-pose is-on" alt="" src="${escapeText(drifter.sprite1)}"><img class="rd-pose" alt="">` : ''}</div>
      <div class="rd-top">
        <div class="rd-lanterns"></div>
        <button class="rd-tool" id="reading-story-btn" type="button" hidden>Story / ${furi('おはなし')}</button>
        <button class="rd-tool" id="reading-japanese-btn" type="button" aria-pressed="false" hidden><span lang="ja">${furi('日本語', { '日本語': 'にほんご' })}</span></button>
        <button class="rd-close" id="reading-close-btn" type="button" aria-label="Close / 閉じる">✕</button>
      </div>
      <main class="rd-stage"><p class="rd-ask">Opening the memory…</p></main>
      <div class="rd-sheet" hidden></div>`;
    document.body.appendChild(overlay);
    const $ = selector => overlay.querySelector(selector);

    overlay.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if ($('.rd-sheet').hidden) close(); else closeStory();
        return;
      }
      trapFocus(event);
    });
    $('#reading-close-btn').addEventListener('click', close);
    // Mashing ends the quest here too. A quiet review from the journal has no
    // quest to end, so it passes no onMash.
    if (typeof opts.onMash === 'function' && window.BoohaTalkHouseRules) {
      const mash = window.BoohaTalkHouseRules.createMash(() => performance.now());
      overlay.addEventListener('pointerdown', event => {
        if (mine !== session || event.target.closest('.rd-close') || !mash.tap()) return;
        close();
        opts.onMash();
      }, true);
    }

    let episode;
    try {
      await window.UTSUROBA_EPISODES_READY;
      episode = window.UTSUROBA_EPISODES_RESOLVE(opts.quest && opts.quest.episodeId, opts.quest && opts.quest.readingDifficulty);
      if (!episode) throw new Error(`Unknown episode: ${opts.quest && opts.quest.episodeId}`);
    } catch (error) {
      console.error('[Utsuroba Reading] Could not open episode:', error);
      if (mine !== session) return false;
      $('.rd-stage').innerHTML = `<p class="rd-ask">This memory is cloudy. Please try again.</p>
        <p class="rd-ask-jp" lang="ja">${furi('記憶がぼやけています。もう一度試してください。', { '記憶': 'きおく', '一度': 'いちど', '試': 'ため' })}</p>
        <div class="rd-actions"><button class="rd-main" id="reading-error-close" type="button">Close / ${furi('閉じる', { '閉': 'と' })}</button></div>`;
      $('#reading-error-close').addEventListener('click', close);
      focusFirstControl();
      return false;
    }
    if (mine !== session) return false;

    const replayLens = (opts.reviewLens && episode.replayLenses && episode.replayLenses[opts.reviewLens]) || null;
    const questions = replayLens ? [replayLens] : episode.checks;
    const motif = episode.worldEcho && episode.worldEcho.motif;
    const mechanic = episode.mechanic || null;
    // 'independent' (a second look from the journal) offers help later.
    const supportLevel = opts.adaptiveMode === 'independent' ? 'independent' : 'guided';
    let questionIndex = !replayLens && Number.isInteger(opts.quest && opts.quest.readingIndex) ? opts.quest.readingIndex : 0;
    let mechanicIndex = Number.isInteger(opts.quest && opts.quest.mechanicIndex) ? opts.quest.mechanicIndex : questionIndex;
    let mistakeCount = 0;
    let triesHere = 0;         // mistakes on this screen
    let usedEvidence = false;
    let postcardSaved = !!(opts.quest && opts.quest.postcard && opts.quest.postcard.text);
    let locked = false;

    /* The files list the right answer (and the right order) first. Players get
       a shuffled one, kept while they think and dealt again after a mistake. */
    const deals = {};
    const deal = (key, count) => {
      if (!deals[key]) {
        const order = Array.from({ length: count }, (_, index) => index);
        do {
          for (let i = count - 1; i > 0; i -= 1) {
            const j = Math.floor(Math.random() * (i + 1));
            [order[i], order[j]] = [order[j], order[i]];
          }
        } while (count > 1 && order.every((value, index) => value === index));   // never handed out solved
        deals[key] = order;
      }
      return deals[key];
    };
    const redeal = key => { delete deals[key]; };

    const later = (fn, ms) => setTimeout(() => { if (mine === session) fn(); }, ms);
    const tell = name => { if (typeof opts.onReadingEvent === 'function') opts.onReadingEvent(name); };

    /* ── The Drifter and the place ── */
    const face = window.UtsurobaConversation.createFace($('.rd-figure'), drifter, calm());
    stopFace = face.stop;
    face.pose('sprite1');
    function pose(key) {
      const src = drifter[key] || drifter.sprite1;
      const [front, back] = [$('.rd-pose.is-on'), $('.rd-pose:not(.is-on)')];
      if (!src || !back || front.getAttribute('src') === src) return;
      face.pose('');
      back.onload = () => { back.classList.add('is-on'); front.classList.remove('is-on'); face.pose(key); };
      back.src = src;
    }
    function paintPlace() {
      const lit = Math.min(questionIndex, questions.length);
      overlay.style.setProperty('--color', String(0.3 + 0.95 * (lit / questions.length)));
      $('.rd-lanterns').innerHTML = questions.map((_, i) =>
        `<span class="rd-lantern${i < lit ? ' is-lit' : ''}${i === lit ? ' is-now' : ''}" style="--c:var(--l${i % 3})">${STAMPS[motif] || '✦'}</span>`).join('')
        + `<span class="rd-count" role="status">${lit} / ${questions.length}</span>`;
    }

    /* ── One screen ──────────────────────────────────────────────────────── */
    function screen(name, html) {
      const stage = $('.rd-stage');
      stage.className = `rd-stage is-${name}`;
      stage.innerHTML = html;
      stage.scrollTop = 0;
      void stage.offsetWidth;
      stage.classList.add('is-in');
      triesHere = 0;
      locked = true;
      later(() => { locked = false; }, SETTLE_MS);
      $('#reading-story-btn').hidden = name === 'line' || name === 'proof';   // the story is the screen
      $('#reading-japanese-btn').hidden = !stage.querySelector('.rd-jp');
      paintPlace();
      focusFirstControl();
    }
    const ask = (en, jp, jpIsHTML) => `<h2 class="rd-ask">${escapeText(en)}</h2><p class="rd-ask-jp" lang="ja">${jpIsHTML ? jp : escapeText(jp)}</p>`;
    const NOTE = '<div class="rd-note" aria-live="polite"></div>';
    // The color belongs to the place on the screen, so it never gives the answer away.
    const card = (i, slot, en, jp, extra) => `<button class="rd-card" type="button" data-choice="${i}" style="--c:var(--l${slot % 3});--slot:${slot}">${extra || ''}<span class="rd-words"><span class="rd-en">${escapeText(en)}</span>${jp ? `<small class="rd-jp" lang="ja">${escapeText(jp)}</small>` : ''}</span></button>`;

    function onTap(selector, run) {
      overlay.querySelectorAll(selector).forEach(button => button.addEventListener('click', () => { if (!locked) run(button); }));
    }

    function right(words, wordsJP, then) {
      locked = true;
      sound('correct', motif);
      pose('spriteReacting');
      $('.rd-stage').classList.add('is-right');
      $('.rd-note').innerHTML = `<p class="rd-good">${escapeText(words)}<small lang="ja">${escapeText(wordsJP)}</small></p>`;
      later(() => { pose('sprite1'); then(); }, RIGHT_MS);
    }
    // showHelp: what the Show me button does on this screen. again: deal anew.
    function wrong(showHelp, again) {
      locked = true;
      sound('wrong');
      mistakeCount += 1;
      triesHere += 1;
      pose('spriteSpeaking');
      const stage = $('.rd-stage');
      stage.classList.add('is-wrong');
      const tries = triesHere;
      later(() => {
        stage.classList.remove('is-wrong');
        if (again) again();
        triesHere = tries;
        const help = supportLevel === 'guided' || tries >= 2;
        $('.rd-note').innerHTML = `<p class="rd-again">Not quite. Read it again.<small lang="ja">${furi('おしい！ もう一度、読んでみよう。', { '一度': 'いちど', '読': 'よ' })}</small></p>
          ${help ? `<button class="rd-tool" id="reading-evidence-btn" type="button">Show me / ${furi('ヒント')}</button>` : ''}`;
        if (help) $('#reading-evidence-btn').addEventListener('click', () => {
          usedEvidence = true;
          tell('evidence');
          showHelp();
        });
        locked = false;
        later(() => { if (!locked) pose('sprite1'); }, 900);
      }, WRONG_MS);
    }

    /* Three cards, numbered by tapping. Tap a numbered card to take the number
       back. The third one checks the order by itself. */
    function orderScreen(name, head, texts, textsJP, solution, onRight) {
      const key = name === 'order' ? questionIndex : name;
      let showFirst = null;      // the help: puts the 1 on the cards now on screen
      const build = () => {
        const picked = [];
        screen(name, `${head}<div class="rd-cards">${deal(key, texts.length).map((i, slot) =>
          card(i, slot, texts[i], textsJP[i], '<b class="rd-number" aria-hidden="true"></b>')).join('')}</div>${NOTE}`);
        const paint = () => overlay.querySelectorAll('.rd-card').forEach(button => {
          const at = picked.indexOf(Number(button.dataset.choice));
          button.classList.toggle('is-picked', at >= 0);
          button.setAttribute('aria-pressed', String(at >= 0));
          button.querySelector('.rd-number').textContent = at >= 0 ? at + 1 : '';
        });
        const pick = i => {
          const at = picked.indexOf(i);
          if (at >= 0) picked.splice(at); else picked.push(i);
          sound('cardTick', picked.length * 2);
          paint();
          if (picked.length < texts.length) return;
          locked = true;
          later(() => {
            if (picked.every((value, i2) => value === solution[i2])) {
              overlay.querySelectorAll('.rd-card').forEach(button => { button.style.order = picked.indexOf(Number(button.dataset.choice)); });
              onRight();
            } else {
              redeal(key);
              wrong(() => showFirst(), build);
            }
          }, 420);
        };
        onTap('.rd-card', button => pick(Number(button.dataset.choice)));
        showFirst = () => { picked.length = 0; pick(solution[0]); };
      };
      build();
    }

    function lineScreen(name, question, head, onRight) {
      const answers = answerLines(question);
      screen(name, `${head}<div class="rd-cards rd-lines">${episode.lines.map((line, i) =>
        card(i, lineColor(i, episode.lines.length, questionIndex), line.en, '', `<b class="rd-speaker">${escapeText(line.speaker)}</b>`)).join('')}</div>${NOTE}`);
      onTap('.rd-card', button => {
        if (answers.includes(Number(button.dataset.choice))) { button.classList.add('is-picked'); onRight(); return; }
        button.classList.add('is-miss');
        wrong(() => overlay.querySelectorAll('.rd-card').forEach(line =>
          line.classList.toggle('is-shown', answers.includes(Number(line.dataset.choice)))));
        later(() => button.classList.remove('is-miss'), WRONG_MS);
      });
    }

    function meaningScreen(question, onRight) {
      const build = () => {
        screen('meaning', `${ask(question.prompt, question.promptJP)}<div class="rd-cards">${deal(questionIndex, question.choices.length).map((i, slot) =>
          card(i, slot, question.choices[i], question.choicesJP[i])).join('')}</div>${NOTE}`);
        onTap('.rd-card', button => {
          if (Number(button.dataset.choice) === question.correct) { button.classList.add('is-picked'); onRight(); return; }
          button.classList.add('is-miss');
          redeal(questionIndex);
          wrong(() => openStory(answerLines(question)), build);
        });
      };
      build();
    }

    /* ── Which screen is next ── */
    function advanceQuestion(question) {
      questionIndex += 1;
      if (question.revealAct != null) mechanicIndex = Math.max(mechanicIndex, question.revealAct + 1);
      paintPlace();
      if (opts.persist) {
        const progress = { readingIndex: questionIndex, mechanicIndex };
        if (mechanic && mechanic.type === 'memory-theatre') progress.theatreIndex = mechanicIndex;
        opts.persist(progress);
        if (mine !== session) return;
      }
      right(question.restoreText || 'You found it.', question.restoreTextJP || 'みつけました。', render);
    }

    function render() {
      const question = questions[questionIndex];
      if (!question) { doneScreen(); return; }
      if (question.type === 'sequence') {
        orderScreen('order', ask('What happened first, next and last?', furi('おきた順番に タップしよう。', { '順番': 'じゅんばん' }), true),
          question.choices, question.choicesJP, question.sequenceOrder || question.choices.map((_, i) => i), () => advanceQuestion(question));
        return;
      }
      if (question.type === 'detail') {
        lineScreen('line', question, ask(question.prompt, question.promptJP), () => advanceQuestion(question));
        return;
      }
      meaningScreen(question, () => {
        if (question.type !== 'inference') { advanceQuestion(question); return; }
        right('Yes. Now find the line that shows it.', 'せいかい！ それが わかる ぶんを さがそう。', () => proofScreen(question));
      });
    }
    function proofScreen(question) {
      lineScreen('proof', question, `<p class="rd-idea">${escapeText(question.choices[question.correct])}</p>${
        ask('Which line shows it?', furi('それが わかるのは どの文？', { '文': 'ぶん' }), true)}`, () => advanceQuestion(question));
    }

    /* ── The story and word help ── */
    function openStory(marked) {
      const show = marked || [];
      const speakers = [...new Set(episode.lines.map(line => line.speaker))];
      const words = Array.isArray(episode.vocabulary) ? episode.vocabulary : [];
      const sheet = $('.rd-sheet');
      sheet.innerHTML = `<div class="rd-paper">
        <h2>${escapeText(episode.title)}<small lang="ja">${escapeText(episode.titleJP)}</small></h2>
        ${episode.lines.map((line, i) => `<p class="rd-story-line${show.includes(i) ? ' is-shown' : ''}" style="--c:var(--l${speakers.indexOf(line.speaker) % 3})"><b>${escapeText(line.speaker)}</b>${escapeText(line.en)}</p>`).join('')}
        <div class="rd-words-row">${words.map((item, i) => `<button class="rd-word" type="button" data-vocab="${i}" style="--c:var(--l${i % 3})">${escapeText(item.word)}</button>`).join('')}</div>
        <p class="rd-meaning" aria-live="polite">${words.length ? `Tap a word. / ${furi('ことばを タップしよう。')}` : ''}</p>
        <button class="rd-main" id="reading-story-close" type="button">Back / ${furi('もどる')}</button></div>`;
      sheet.hidden = false;
      sound('panelOpen');
      sheet.querySelectorAll('[data-vocab]').forEach(button => button.addEventListener('click', () => {
        const item = words[Number(button.dataset.vocab)];
        sheet.querySelector('.rd-meaning').innerHTML = `<strong>${escapeText(item.word)}</strong> ${escapeText(item.definition)}<small lang="ja">${escapeText(item.definitionJP)}</small>`;
        sheet.querySelector('.rd-meaning').scrollIntoView({ block: 'nearest' });
      }));
      $('#reading-story-close').addEventListener('click', closeStory);
      try { $('#reading-story-close').focus({ preventScroll: true }); } catch (_) {}
    }
    function closeStory() {
      $('.rd-sheet').hidden = true;
      sound('panelClose');
      focusFirstControl();
    }
    $('#reading-story-btn').addEventListener('click', () => { if (!locked) openStory(); });
    $('#reading-japanese-btn').addEventListener('click', () => {
      const on = overlay.classList.toggle('show-jp');
      $('#reading-japanese-btn').setAttribute('aria-pressed', String(on));
    });

    /* ── The memory is whole ── */
    function finish() {
      if (opts.reviewOnly) {
        if (replayLens) tell('lens');
        if (typeof opts.onReviewComplete === 'function') {
          opts.onReviewComplete({ supportLevel, mistakes: mistakeCount, usedEvidence, totalQuestions: questions.length });
        }
        close();
        return;
      }
      const onComplete = opts.onComplete;
      close();
      if (onComplete) onComplete();
    }

    function readAgain() {
      Object.keys(deals).forEach(redeal);
      questionIndex = 0;
      mechanicIndex = 0;
      mistakeCount = 0;
      usedEvidence = false;
      if (opts.persist) {
        const progress = { state: 'reading', readingState: 'review', readingIndex: 0, mechanicIndex: 0 };
        if (mechanic && mechanic.type === 'memory-theatre') progress.theatreIndex = 0;
        opts.persist(progress);
        if (mine !== session) return;
      }
      render();
    }

    const LENSES = [
      ['detail', 'Find the Detail', '細部ハント', { '細部': 'さいぶ' }],
      ['emotion', 'Find the Feeling', '気持ちハント', { '気持': 'きも' }],
      ['inference', 'Guess Why', '理由ハント', { '理由': 'りゆう' }],
    ];
    function renderLensReplay() {
      if (!opts.reviewOnly || replayLens || !episode.replayLenses) return '';
      return `<div class="rd-cards rd-lenses">${LENSES.filter(([id]) => episode.replayLenses[id]).map(([id, en, jp, readings], slot) =>
        `<button class="rd-card" type="button" data-reading-lens="${id}" style="--c:var(--l${slot});--slot:${slot}"><span class="rd-words"><span class="rd-en">${en}</span><small lang="ja">${furi(jp, readings)}</small></span></button>`).join('')}</div>`;
    }

    function doneScreen() {
      const postcard = !replayLens && episode.postcard;
      const small = (id, html) => `<button class="rd-tool" id="${id}" type="button">${html}</button>`;
      screen('done', `
        <p class="rd-stamp" aria-hidden="true">${STAMPS[motif] || '✦'}</p>
        <h2 class="rd-ask">${escapeText(episode.title)}</h2>
        <p class="rd-success">${escapeText(episode.success)}</p>
        <p class="rd-ask-jp" lang="ja">${escapeText(episode.successJP)}</p>
        ${renderLensReplay()}
        <div class="rd-actions">
          <button class="rd-main" id="reading-return-btn" type="button">${opts.reviewOnly
            ? `Close / ${furi('閉じる', { '閉': 'と' })}`
            : `Restore the memory / ${furi('記憶を戻す', { '記憶': 'きおく', '戻': 'もど' })}`}</button>
        </div>
        <div class="rd-actions">
          ${postcard ? (postcardSaved
            ? `<span class="rd-saved">Postcard saved ✓ / ${furi('カードを保存しました', { '保存': 'ほぞん' })}</span>`
            : small('reading-postcard-open', `Make a postcard / ${furi('カードを作る', { '作': 'つく' })}`)) : ''}
          ${small('reading-review-btn', `Read again / ${furi('もう一度読む', { '一度': 'いちど', '読': 'よ' })}`)}
        </div>`);
      pose('spriteReacting');
      $('#reading-return-btn').addEventListener('click', () => { if (!locked) finish(); });
      $('#reading-review-btn').addEventListener('click', () => { if (!locked) { pose('sprite1'); readAgain(); } });
      const open = $('#reading-postcard-open');
      if (open) open.addEventListener('click', () => { if (!locked) { pose('sprite1'); renderPostcard(); } });
      onTap('[data-reading-lens]', button => {
        start({ ...opts, reviewLens: button.dataset.readingLens, quest: { ...(opts.quest || {}), readingIndex: 0, mechanicIndex: 0 } });
      });
    }

    function renderPostcard() {
      const postcard = episode.postcard;
      orderScreen('postcard', ask('Put your postcard in order.', furi('カードの文を 順番に タップしよう。', { '文': 'ぶん', '順番': 'じゅんばん' }), true),
        postcard.chunks, postcard.chunksJP || [], postcard.order, () => {
          const payload = { text: postcard.order.map(index => postcard.chunks[index]).join(' '), savedAt: Date.now() };
          if (opts.persist) {
            const saved = opts.persist({ postcard: payload });
            if (mine !== session) return;
            if (!saved) { renderPostcard(); return; }
            tell('postcard');
            if (mine !== session) return;
          }
          if (typeof opts.onPostcardSave === 'function') opts.onPostcardSave(payload);
          postcardSaved = true;
          right('Saved in your Journal.', 'ノートに ほぞんしました。', doneScreen);
        });
    }

    if (opts.persist) {
      const progress = { state: 'reading', readingState: 'active', readingIndex: questionIndex, mechanicIndex };
      if (mechanic && mechanic.type === 'memory-theatre') progress.theatreIndex = mechanicIndex;
      opts.persist(progress);
      if (mine !== session) return false;
    }
    ['spriteReacting', 'spriteSpeaking'].forEach(key => { if (drifter[key]) new Image().src = drifter[key]; });
    if (calm()) overlay.classList.add('is-calm');
    render();
    return true;
  }

  const CSS = `
    #utsuroba-reading-challenge{position:fixed;inset:0;z-index:10000;overflow:hidden;background:var(--dark);color:#fff8ee;font-family:Georgia,serif;
      --color:.3;-webkit-user-select:none;user-select:none;touch-action:manipulation;overscroll-behavior:contain;animation:rdShow .35s ease-out;}
    #utsuroba-reading-challenge *{box-sizing:border-box;}
    #utsuroba-reading-challenge button{font-family:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;}
    #utsuroba-reading-challenge button:focus-visible{outline:3px solid #fff;outline-offset:3px;}
    #utsuroba-reading-challenge [hidden]{display:none !important;}
    #utsuroba-reading-challenge ruby rt{font-size:.62em;opacity:.95;color:inherit;}
    .rd-room{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:saturate(var(--color)) brightness(calc(.62 + var(--color) * .5));transition:filter 1.4s ease;}
    .rd-shade{position:absolute;inset:0;background:radial-gradient(ellipse at 18% 78%,var(--l0),transparent 46%),radial-gradient(ellipse at 96% 4%,var(--l2),transparent 42%),radial-gradient(ellipse at 70% 108%,var(--l1),transparent 44%);
      opacity:calc(var(--color) * .3);transition:opacity 1.4s ease;}
    .rd-dim{position:absolute;inset:0;background:linear-gradient(90deg,transparent 18%,rgba(6,3,12,.5) 46%);}
    .rd-motes i{position:absolute;left:calc(4% + var(--n) * 11.4%);bottom:-4%;width:9px;height:9px;border-radius:50%;background:var(--c);box-shadow:0 0 16px 5px var(--c);opacity:0;
      animation:rdRise calc(9s + var(--n) * 1.3s) linear calc(var(--n) * -2.7s) infinite;}
    .rd-figure{position:absolute;left:0;bottom:0;width:32%;height:88%;pointer-events:none;}
    .rd-figure::before{content:'';position:absolute;left:50%;bottom:2%;width:130%;height:74%;transform:translateX(-50%);background:radial-gradient(ellipse,var(--l0),transparent 66%);opacity:calc(var(--color) * .42);transition:opacity 1.4s ease;}
    .rd-pose{position:absolute;left:50%;bottom:0;height:100%;width:auto;max-width:none;transform:translateX(-50%);opacity:0;transition:opacity .2s ease;filter:drop-shadow(0 10px 18px rgba(0,0,0,.6));}
    .rd-pose.is-on{opacity:1;}
    .rd-pose:not([src]){display:none;}

    .rd-top{position:absolute;z-index:3;left:32%;right:max(12px,env(safe-area-inset-right,0px));top:max(10px,env(safe-area-inset-top,0px));display:flex;align-items:center;gap:10px;}
    .rd-lanterns{display:flex;align-items:center;gap:9px;margin-right:auto;}
    .rd-lantern{display:grid;place-items:center;width:34px;height:42px;border-radius:9px 9px 12px 12px;border:2px solid rgba(255,255,255,.34);background:rgba(10,6,16,.62);color:rgba(255,255,255,.4);font-size:1rem;transition:background .6s ease,box-shadow .6s ease;}
    .rd-lantern.is-now{border-color:var(--c);color:var(--c);}
    .rd-lantern.is-lit{border-color:var(--c);background:radial-gradient(circle at 50% 45%,#fff,var(--c) 68%);color:#2a1220;box-shadow:0 0 22px var(--c);}
    .rd-count{font-size:.95rem;font-weight:700;text-shadow:0 1px 4px #000;}
    .rd-tool{min-height:44px;padding:6px 15px;border-radius:22px;border:2px solid var(--l1);background:rgba(10,6,16,.74);color:#fff8ee;font-size:.95rem;font-weight:700;line-height:1.5;}
    .rd-tool[aria-pressed="true"]{background:var(--l1);color:#21101c;}
    .rd-close{flex:0 0 46px;height:46px;border-radius:50%;border:2px solid rgba(255,255,255,.4);background:rgba(10,6,16,.74);color:#fff;font-size:1.05rem;}

    .rd-stage{position:absolute;z-index:2;left:32%;right:max(20px,env(safe-area-inset-right,0px));top:62px;bottom:max(8px,env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;justify-content:center;gap:10px;
      overflow-y:auto;-webkit-overflow-scrolling:touch;padding:6px 6px 6px 0;}
    .rd-stage::before,.rd-stage::after{content:'';flex:0 0 0;margin:auto 0;}     /* centered, and still scrolls from the top */
    .rd-stage>*{flex:0 0 auto;}
    .rd-ask{margin:0;font-size:clamp(1.3rem,3vw,2rem);line-height:1.25;text-shadow:0 2px 10px #000,0 0 3px #000;text-wrap:balance;}
    .rd-ask-jp{margin:0 0 6px;font-size:clamp(.95rem,1.8vw,1.15rem);line-height:1.8;color:#fbeedd;text-shadow:0 1px 6px #000,0 0 3px #000;}
    .rd-cards{display:flex;flex-direction:column;gap:12px;}
    .rd-card{position:relative;display:flex;align-items:center;gap:14px;width:100%;min-height:78px;padding:12px 20px;text-align:left;color:#21101c;border:0;border-radius:16px;
      background:linear-gradient(175deg,rgba(255,255,255,.62),rgba(255,255,255,.12) 62%),var(--c);box-shadow:0 0 26px -4px var(--c),0 6px 16px rgba(0,0,0,.5),inset 0 0 0 2px rgba(255,255,255,.4);transition:transform .16s ease,box-shadow .16s ease;}
    .is-in .rd-card{animation:rdCard .42s cubic-bezier(.22,1.2,.36,1) calc(var(--slot) * 70ms) both;}
    .rd-card:active{transform:scale(.98);}
    .rd-words{flex:1;min-width:0;}
    .rd-en{display:block;font-size:clamp(1.12rem,2.35vw,1.5rem);font-weight:700;line-height:1.3;}
    .rd-card small{display:block;margin-top:3px;font-size:clamp(.86rem,1.6vw,1rem);line-height:1.7;color:#3d2433;}
    #utsuroba-reading-challenge .rd-jp{display:none;}
    #utsuroba-reading-challenge.show-jp .rd-jp{display:block;}
    .rd-number{flex:0 0 46px;height:46px;display:grid;place-items:center;border-radius:50%;border:3px dashed rgba(33,16,28,.45);font-size:1.45rem;}
    .is-picked .rd-number{border:0;background:#21101c;color:var(--c);}
    .rd-card.is-picked{box-shadow:0 0 38px 2px var(--c),inset 0 0 0 4px #fff;}
    .rd-lines{gap:9px;}
    .rd-lines .rd-card{display:block;min-height:0;padding:7px 18px 10px;}
    .rd-speaker{display:block;font-size:.85rem;color:#4a2c3e;}
    .rd-card.is-shown,.rd-story-line.is-shown{animation:rdShown 1.1s ease-in-out 3;box-shadow:0 0 34px 3px var(--c),inset 0 0 0 4px #fff;}
    .is-wrong .rd-card{animation:rdNo .34s ease-in-out;}
    .rd-card.is-miss{opacity:.6;}
    .is-right .rd-card:not(.is-picked){opacity:.32;transition:opacity .4s ease;}
    .rd-idea{align-self:flex-start;margin:0;padding:7px 16px;border-radius:14px;border-left:5px solid var(--l1);background:rgba(10,6,16,.7);font-size:clamp(1rem,2vw,1.2rem);font-weight:700;}
    .rd-note{display:flex;align-items:center;gap:14px;min-height:56px;}
    .rd-note p{margin:0;font-size:clamp(1.02rem,2vw,1.25rem);font-weight:700;line-height:1.3;text-shadow:0 1px 6px #000,0 0 3px #000;animation:rdShow .3s ease-out;}
    .rd-note small{display:block;font-size:.8em;font-weight:400;line-height:1.7;}
    .rd-good{color:var(--l1);}

    .rd-stage.is-done{text-align:center;gap:8px;}
    .rd-stamp{align-self:center;display:grid;place-items:center;width:74px;height:74px;margin:0;border-radius:50%;font-size:2.1rem;color:#21101c;background:radial-gradient(circle,#fff,var(--l0) 70%);box-shadow:0 0 44px 8px var(--l0);animation:rdCard .6s cubic-bezier(.22,1.4,.36,1);}
    .rd-success{margin:0;font-size:clamp(1.08rem,2.2vw,1.4rem);line-height:1.4;text-shadow:0 1px 8px #000,0 0 3px #000;text-wrap:balance;}
    .rd-actions{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:12px;margin-top:6px;}
    .rd-main{min-height:56px;padding:8px 28px;border:0;border-radius:28px;background:linear-gradient(175deg,#fff,var(--l1) 70%);color:#21101c;font-size:1.15rem;font-weight:700;line-height:1.6;box-shadow:0 0 28px var(--l1);}
    .rd-saved{font-weight:700;text-shadow:0 1px 6px #000;}
    .rd-lenses{flex-direction:row;}
    .rd-lenses .rd-card{padding:10px 12px;text-align:center;}
    .rd-lenses .rd-en{font-size:1.1rem;}

    .rd-sheet{position:absolute;inset:0;z-index:5;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(6,3,12,.8);animation:rdShow .2s ease-out;}
    .rd-paper{width:min(800px,100%);max-height:100%;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:18px 24px;border-radius:20px;border:2px solid var(--l0);background:var(--dark);box-shadow:0 0 50px -8px var(--l0);text-align:center;}
    .rd-paper h2{margin:0 0 10px;font-size:1.35rem;color:var(--l0);}
    .rd-paper h2 small{margin-left:.7em;font-size:.7em;font-weight:400;color:#fbeedd;}
    .rd-story-line{margin:0 0 7px;padding:6px 14px;border-radius:10px;border-left:6px solid var(--c);background:rgba(255,255,255,.09);font-size:clamp(1.05rem,2.1vw,1.28rem);line-height:1.35;text-align:left;}
    .rd-story-line b{display:block;font-size:.82rem;color:var(--c);}
    .rd-words-row{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:12px;}
    .rd-word{min-height:40px;padding:5px 14px;border:0;border-radius:20px;background:var(--c);color:#21101c;font-size:1rem;font-weight:700;}
    .rd-meaning{min-height:3.4em;margin:9px 0;font-size:1.05rem;line-height:1.6;}
    .rd-meaning small{display:block;font-size:.9em;color:#fbeedd;}
    .rd-meaning strong{color:var(--l1);margin-right:.5em;}

    @keyframes rdShow{from{opacity:0}to{opacity:1}}
    @keyframes rdCard{from{opacity:0;transform:translateY(22px) scale(.96)}to{opacity:1;transform:none}}
    @keyframes rdNo{0%,100%{transform:none}25%{transform:translateX(-9px)}75%{transform:translateX(9px)}}
    @keyframes rdShown{0%,100%{transform:none}50%{transform:scale(1.02)}}
    @keyframes rdRise{0%{transform:translate(0,0);opacity:0}12%{opacity:.75}70%{opacity:.5}100%{transform:translate(34px,-96vh);opacity:0}}

    @media (orientation:landscape){          /* wide figures stay whole in a narrow window */
      .rd-figure{height:min(88%,70vw);}
      .rd-figure.is-cg{height:min(88%,56vw);}
    }
    @media (orientation:portrait){
      .rd-figure{width:100%;height:36%;top:7%;bottom:auto;}
      .rd-top{left:14px;}
      .rd-dim{background:linear-gradient(180deg,transparent 30%,rgba(6,3,12,.5) 52%);}
      .rd-stage{left:18px;right:18px;top:43%;padding-right:0;}
    }
    @media (max-height:480px){
      .rd-top{top:6px;left:27%;}
      .rd-figure{width:27%;}
      .rd-stage{left:27%;top:50px;bottom:4px;gap:5px;}
      .rd-lantern{width:27px;height:33px;font-size:.8rem;}
      .rd-tool{min-height:40px;padding:3px 12px;font-size:.88rem;}
      .rd-close{flex-basis:42px;height:42px;}
      .rd-ask{font-size:1.18rem;}
      .rd-ask-jp{margin:0;font-size:.86rem;line-height:1.6;}
      .rd-cards{gap:7px;}
      .rd-card{min-height:56px;padding:5px 14px;}
      .rd-en{font-size:1.06rem;}
      .rd-lines{gap:5px;}
      .rd-lines .rd-card{display:flex;gap:10px;min-height:42px;padding:4px 12px;}
      .rd-speaker{flex:0 0 66px;font-size:.78rem;}
      .rd-number{flex-basis:38px;height:38px;}
      .rd-note{min-height:0;}
      .rd-note:not(:empty){position:sticky;bottom:0;z-index:2;padding:4px 14px;border-radius:14px;background:rgba(6,3,12,.9);}
      .rd-note p{font-size:1rem;}
      .rd-note small{display:inline;margin-left:.8em;}
      .rd-idea{padding:3px 12px;}
      .rd-stamp{display:none;}
      .rd-main{min-height:46px;}
      .rd-paper{padding:10px 16px;}
      .rd-meaning{min-height:1.6em;}
      .rd-meaning small{display:inline;margin-left:.8em;}
    }
    #utsuroba-reading-challenge.is-calm *,#utsuroba-reading-challenge.is-calm{animation:none !important;}
    @media (prefers-reduced-motion:reduce){
      #utsuroba-reading-challenge *{animation-duration:.01ms !important;animation-iteration-count:1 !important;transition-duration:.01ms !important;}
    }`;
  if (typeof document !== 'undefined' && document.head) {
    const style = document.createElement('style');
    style.id = 'utsuroba-reading-style';
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  window.UtsurobaReading = { start, close, isOpen: () => !!overlay, answerLines, lineColor, LOOKS };
})();
