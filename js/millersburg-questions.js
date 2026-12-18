/* ============================================================
   Millersburg questions
   js/millersburg-questions.js

   Builds the 10 listening questions a scarecrow asks before a horde
   fight. Pure logic: no DOM, no audio playback, no storage. The arena
   loads a month's bank, asks this file for a round, and keeps the
   student's history (misses and question types seen) in its save.

   Bank: content/millersburg/<dec|jan|feb>/questions.json
     40 sentences a month, 10 a week (week 1 = s01-s10 ... week 4 = s31-s40).
     A fifth calendar week keeps Week 4 (calendar.js), so the mix below
     still changes from week to week.
   Audio (R2): <audioRoot>/<month>/millersburg/<file>
               <audioRoot>/shared/millersburg/<file>

   Question types, all from the same recordings:
     comprehension   the written question for the sentence; every choice
                     has its own recording (non-readers can play).
     which-sentence  "Which sentence did you hear?"; the choices are this
                     month's sentences, each played from its own clip.
     missing-word    the sentence with one word blanked; reading only.
     word-order      (Pass C) the sentence's words as tiles, tapped in order.
     spell           (Pass C) one word blanked; its letters (and two extra)
                     as tiles, tapped in order to spell it.

   Formats by scarecrow (Pass C): each kind asks its own kind of question,
   so the student can see how hard a fight will be before walking into it.
     corn            comprehension and which-sentence (listen and choose)
     farm            missing-word
     town            word-order
     groundskeeper   spell
   A sentence that cannot take its kind's format falls back to comprehension.

   Round: this week's sentences, plus earlier weeks of the month once there
   are any (6 + 4). Sentences the student missed come back more often, and
   each sentence rotates through the types it has been asked least.

   To add a month: put its questions.json in content/millersburg/<folder>/,
   upload its audio, and add the month to MONTH_FOLDERS.

   Testing another month (dev unlock only, ignored for students):
     millersburg.html?month=dec           December, week 1
     millersburg.html?month=jan&week=3    January, week 3
   ============================================================ */
(function (root) {
  'use strict';

  const MONTH_FOLDERS = { december: 'dec', january: 'jan', february: 'feb' };
  const PER_WEEK = 10;
  const ROUND_SIZE = 10;
  const CURRENT_WEEK_SHARE = 6;
  const TYPES = ['comprehension', 'which-sentence', 'missing-word', 'word-order', 'spell'];
  const FORMATS = {
    corn: ['comprehension', 'which-sentence'],
    farm: ['missing-word'],
    town: ['word-order'],
    groundskeeper: ['spell']
  };
  const WORD_ORDER_PROMPT = 'Put the words in order.';
  const SPELL_PROMPT = 'Spell the missing word.';
  const SPELL_DECOYS = 'aeioulnrstdm';
  const MAX_ORDER_TILES = 8;
  const SHARED_LINES = {
    listen: 'listen.mp3',
    whichSentence: 'which-sentence.mp3',
    correct: 'correct.mp3',
    notQuite: 'not-quite.mp3',
    poweredUp: 'booha-powered-up.mp3',
    hereTheyCome: 'here-they-come.mp3'
  };
  const WHICH_SENTENCE_PROMPT = 'Which sentence did you hear?';
  const BLANK = '_____';
  // Words never blanked: too small or too common to test listening.
  const STOPWORDS = new Set((
    'a an the and but or so to of in on at by for from with into onto than then ' +
    'i me my we our us you your he him his she her it its they them their ' +
    'is am are was were be been being do does did have has had will would can could ' +
    'this that these those there here what when where why how which who ' +
    'not no yes very too also just up out off over about before after because'
  ).split(' '));

  /* ── Months and URLs ─────────────────────────────────────────────────── */
  function monthFolder(monthSlug) {
    return MONTH_FOLDERS[String(monthSlug || '').toLowerCase()] || null;
  }
  function isMonthReady(monthSlug) {
    return !!monthFolder(monthSlug);
  }
  // Which bank and week to load. Students always get the calendar's month
  // (folder null when that month has no bank). With the dev unlock, ?month=
  // (dec or december) and ?week= (1-4) pick any month that has a bank.
  function resolveMonth(opts) {
    const o = opts || {};
    const calendarFolder = monthFolder(o.monthSlug);
    const calendarWeek = Math.min(4, Math.max(1, Math.floor(Number(o.weekNumber)) || 1));
    let params = null;
    if (o.dev) { try { params = new URLSearchParams(o.search || ''); } catch (_) { params = null; } }
    const asked = params && String(params.get('month') || '').toLowerCase();
    const folders = Object.keys(MONTH_FOLDERS).map(k => MONTH_FOLDERS[k]);
    const devFolder = asked ? (folders.includes(asked) ? asked : monthFolder(asked)) : null;
    if (!devFolder) return { folder: calendarFolder, week: calendarWeek, override: false };
    const askedWeek = Math.floor(Number(params.get('week')));
    const week = askedWeek >= 1 && askedWeek <= 4 ? askedWeek
      : devFolder === calendarFolder ? calendarWeek : 1;
    return { folder: devFolder, week, override: true };
  }

  function bankUrl(folder) {
    return `content/millersburg/${folder}/questions.json`;
  }
  function audioUrl(audioRoot, folder, file) {
    return `${audioRoot}/${folder}/millersburg/${file}`;
  }
  function sharedAudioUrl(audioRoot, key) {
    const file = SHARED_LINES[key] || key;
    return `${audioRoot}/shared/millersburg/${file}`;
  }

  /* ── Bank checks ─────────────────────────────────────────────────────── */
  function validateBank(bank) {
    const errors = [];
    const qs = bank && Array.isArray(bank.questions) ? bank.questions : null;
    if (!qs) return ['bank has no questions array'];
    if (qs.length !== PER_WEEK * 4) errors.push(`expected ${PER_WEEK * 4} questions, found ${qs.length}`);
    const ids = new Set();
    const audioForChoice = new Map();
    qs.forEach((q, i) => {
      const n = String(i + 1).padStart(2, '0');
      const where = q && q.id ? q.id : `question ${i + 1}`;
      if (!q || typeof q !== 'object') { errors.push(`${where}: not an object`); return; }
      if (!q.id || ids.has(q.id)) errors.push(`${where}: missing or repeated id`);
      ids.add(q.id);
      if (q.audio !== `mb_s${n}.mp3`) errors.push(`${where}: audio should be mb_s${n}.mp3`);
      if (q.question_audio !== `mb_q${n}.mp3`) errors.push(`${where}: question_audio should be mb_q${n}.mp3`);
      ['transcript', 'question'].forEach(k => {
        if (typeof q[k] !== 'string' || !q[k].trim()) errors.push(`${where}: missing ${k}`);
      });
      if (!Array.isArray(q.choices) || q.choices.length < 2) errors.push(`${where}: needs at least 2 choices`);
      else {
        if (!Array.isArray(q.choice_audio) || q.choice_audio.length !== q.choices.length) {
          errors.push(`${where}: choice_audio must match choices`);
        } else {
          q.choices.forEach((c, j) => {
            const known = audioForChoice.get(q.choice_audio[j]);
            if (known !== undefined && known !== c) errors.push(`${where}: ${q.choice_audio[j]} used for two different choices`);
            audioForChoice.set(q.choice_audio[j], c);
          });
        }
        if (!Number.isInteger(q.answer_index) || q.answer_index < 0 || q.answer_index >= q.choices.length) {
          errors.push(`${where}: answer_index out of range`);
        }
        if (new Set(q.choices.map(c => String(c).toLowerCase())).size !== q.choices.length) {
          errors.push(`${where}: repeated choice text`);
        }
      }
    });
    return errors;
  }

  /* ── Small helpers ───────────────────────────────────────────────────── */
  function shuffle(list, rng) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
  function clampWeek(week) {
    const w = Math.floor(Number(week) || 1);
    return Math.max(1, Math.min(4, w));
  }
  function weekOf(index) {
    return Math.floor(index / PER_WEEK) + 1;
  }
  function entryFor(history, id) {
    return (history && history[id]) || {};
  }
  function missesFor(history, id) {
    return Math.max(0, Number(entryFor(history, id).misses) || 0);
  }

  // Weighted pick without replacement: a missed sentence counts extra.
  function weightedPick(pool, count, history, rng) {
    const left = pool.slice();
    const picked = [];
    while (picked.length < count && left.length) {
      const weights = left.map(q => 1 + 2 * Math.min(missesFor(history, q.id), 3));
      const total = weights.reduce((s, w) => s + w, 0);
      let r = rng() * total;
      let k = 0;
      while (k < left.length - 1 && r >= weights[k]) { r -= weights[k]; k++; }
      picked.push(left.splice(k, 1)[0]);
    }
    return picked;
  }

  /* ── Missing word ────────────────────────────────────────────────────── */
  function tokens(sentence) {
    return String(sentence).split(/(\s+)/);
  }
  function bare(word) {
    return String(word).replace(/^[^A-Za-z']+|[^A-Za-z']+$/g, '');
  }
  function ending(word) {
    const w = String(word).toLowerCase();
    if (w.endsWith('ing')) return 'ing';
    if (w.endsWith('ed')) return 'ed';
    if (w.endsWith('ly')) return 'ly';
    if (w.endsWith('s') && !w.endsWith('ss')) return 's';
    return '';
  }
  function blankableWords(q) {
    const answer = String(q.choices[q.answer_index] || '').toLowerCase();
    const seen = new Set();
    return tokens(q.transcript)
      .map((tok, i) => ({ tok, i, word: bare(tok) }))
      // Lower-case words only: a capital would give the answer away.
      .filter(t => t.i > 0 && /^[a-z]{3,}$/.test(t.word) && !STOPWORDS.has(t.word))
      .filter(t => { const k = t.word.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
      // Words from the comprehension answer first: they carry the meaning.
      .sort((a, b) => Number(answer.includes(b.word.toLowerCase())) - Number(answer.includes(a.word.toLowerCase())));
  }
  function canBlank(q) {
    return blankableWords(q).length > 0;
  }
  function missingWordItem(q, bankQs, rng) {
    const options = blankableWords(q);
    const target = options[0];
    const word = target.word;
    const lower = word.toLowerCase();
    const inSentence = new Set(tokens(q.transcript).map(t => bare(t).toLowerCase()));
    const candidates = new Map();
    bankQs.forEach(other => {
      if (other.id === q.id) return;
      tokens(other.transcript).forEach((tok, i) => {
        const w = bare(tok);
        const k = w.toLowerCase();
        if (i === 0 || !/^[a-z]{3,}$/.test(w) || STOPWORDS.has(k) || inSentence.has(k) || candidates.has(k)) return;
        candidates.set(k, w);
      });
    });
    // Prefer words with the same ending (-ing, -ed, -ly, -s) and a similar
    // length, so grammar alone does not give the answer away.
    const all = [...candidates.values()];
    const sameEnd = all.filter(w => ending(w) === ending(word));
    const close = list => list.filter(w => Math.abs(w.length - word.length) <= 2);
    const pool = [close(sameEnd), sameEnd, close(all), all].find(list => list.length >= 2) || all;
    const distractors = shuffle(pool, rng).slice(0, 2);
    const parts = tokens(q.transcript);
    parts[target.i] = parts[target.i].replace(word, BLANK);
    const choices = shuffle([
      { text: word, audio: null, correct: true },
      ...distractors.map(text => ({ text, audio: null, correct: false }))
    ], rng);
    return {
      type: 'missing-word',
      reading: true,
      prompt: parts.join(''),
      promptAudio: null,
      answerWord: lower,
      choices
    };
  }

  /* ── Word order and spelling (Pass C) ───────────────────────────────── */
  // Shuffled so the tiles never start in the right order (when they can).
  function shuffleAway(list, rng) {
    let out = list.slice();
    for (let k = 0; k < 6; k++) {
      out = shuffle(list, rng);
      if (out.some((x, i) => x !== list[i])) break;
    }
    return out;
  }
  // The sentence's words; the full stop (or ? or !) stays fixed at the end.
  function orderWords(q) {
    const words = String(q.transcript).trim().split(/\s+/).filter(Boolean);
    let end = '';
    const last = words[words.length - 1] || '';
    const m = last.match(/[.?!]+$/);
    if (m) { end = m[0]; words[words.length - 1] = last.slice(0, -end.length); }
    return { words: words.filter(Boolean), end };
  }
  function canOrder(q) {
    return orderWords(q).words.length >= 3;
  }
  // Long sentences start with their opening words already placed, so
  // there are never more than MAX_ORDER_TILES tiles to sort.
  function wordOrderItem(q, rng) {
    const { words, end } = orderWords(q);
    const cut = Math.max(0, words.length - MAX_ORDER_TILES);
    const answer = words.slice(cut);
    return {
      type: 'word-order',
      reading: true,
      prompt: WORD_ORDER_PROMPT,
      promptAudio: null,
      given: words.slice(0, cut),
      answer,
      end,
      tiles: shuffleAway(answer, rng),
      choices: []
    };
  }
  // A word to spell: a meaning word of 4-8 letters when there is one.
  function spellWord(q) {
    const options = blankableWords(q);
    return options.find(t => t.word.length >= 4 && t.word.length <= 8) || options[0] || null;
  }
  function canSpell(q) {
    return !!spellWord(q);
  }
  function spellItem(q, rng) {
    const target = spellWord(q);
    const word = target.word.toLowerCase();
    const parts = tokens(q.transcript);
    parts[target.i] = parts[target.i].replace(target.word, BLANK);
    const decoys = shuffle(SPELL_DECOYS.split(''), rng).slice(0, 2);
    return {
      type: 'spell',
      reading: true,
      prompt: parts.join(''),
      promptAudio: null,
      answerWord: word,
      given: [],
      answer: word.split(''),
      end: '',
      tiles: shuffleAway(word.split('').concat(decoys), rng),
      choices: []
    };
  }

  /* ── Item builders ───────────────────────────────────────────────────── */
  function comprehensionItem(q, rng) {
    const choices = shuffle(q.choices.map((text, j) => ({
      text,
      audio: q.choice_audio[j],
      correct: j === q.answer_index
    })), rng);
    return { type: 'comprehension', reading: false, prompt: q.question, promptAudio: q.question_audio, choices };
  }
  function whichSentenceItem(q, bankQs, rng) {
    const index = bankQs.indexOf(q);
    const sameWeek = bankQs.filter((o, i) => o !== q && weekOf(i) === weekOf(index));
    const others = bankQs.filter((o, i) => o !== q && weekOf(i) !== weekOf(index));
    const picks = shuffle(sameWeek, rng).slice(0, 2);
    if (picks.length < 2) picks.push(...shuffle(others, rng).slice(0, 2 - picks.length));
    const choices = shuffle([
      { text: q.transcript, audio: q.audio, correct: true },
      ...picks.map(o => ({ text: o.transcript, audio: o.audio, correct: false }))
    ], rng);
    return {
      type: 'which-sentence',
      reading: false,
      prompt: WHICH_SENTENCE_PROMPT,
      promptAudio: SHARED_LINES.whichSentence,
      promptAudioShared: true,
      choices
    };
  }

  // allowed: the scarecrow's format (FORMATS), or null for the old mix.
  function typesFor(q, includeReading, allowed) {
    const list = allowed || ['comprehension', 'which-sentence', 'missing-word'];
    const ok = list.filter(t =>
      t === 'missing-word' ? includeReading && canBlank(q)
        : t === 'word-order' ? includeReading && canOrder(q)
          : t === 'spell' ? includeReading && canSpell(q)
            : true);
    return ok.length ? ok : ['comprehension'];
  }
  function formatFor(kind) {
    return FORMATS[kind] ? FORMATS[kind].slice() : null;
  }
  // The type this sentence has been asked least; ties broken at random.
  function pickType(q, history, includeReading, rng, allowed) {
    const seen = entryFor(history, q.id).types || {};
    const options = shuffle(typesFor(q, includeReading, allowed), rng);
    let best = options[0];
    options.forEach(t => { if ((seen[t] || 0) < (seen[best] || 0)) best = t; });
    return best;
  }

  function buildItem(q, type, bankQs, rng) {
    const base = type === 'which-sentence' ? whichSentenceItem(q, bankQs, rng)
      : type === 'missing-word' ? missingWordItem(q, bankQs, rng)
        : type === 'word-order' ? wordOrderItem(q, rng)
          : type === 'spell' ? spellItem(q, rng)
            : comprehensionItem(q, rng);
    const item = Object.assign({
      id: q.id,
      week: weekOf(bankQs.indexOf(q)),
      sentenceAudio: q.audio,
      transcript: q.transcript
    }, base);
    item.answerIndex = item.choices.findIndex(c => c.correct);
    return item;
  }

  /* ── Round ───────────────────────────────────────────────────────────── */
  // options: { bank, week, history, rng, size, includeReading, kind }
  // kind: the scarecrow (FORMATS); unknown or missing keeps the old mix.
  function buildRound(options) {
    const opts = options || {};
    const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    const bankQs = opts.bank && Array.isArray(opts.bank.questions) ? opts.bank.questions : [];
    const week = clampWeek(opts.week);
    const size = Math.max(1, Math.min(ROUND_SIZE, Number(opts.size) || ROUND_SIZE));
    const includeReading = opts.includeReading !== false;
    const history = opts.history || {};
    const allowed = formatFor(opts.kind);

    const current = bankQs.filter((q, i) => weekOf(i) === week);
    const earlier = bankQs.filter((q, i) => weekOf(i) < week);
    const fromCurrent = earlier.length ? Math.min(CURRENT_WEEK_SHARE, current.length) : Math.min(size, current.length);
    let picked = weightedPick(current, fromCurrent, history, rng);
    picked = picked.concat(weightedPick(earlier, size - picked.length, history, rng));
    if (picked.length < size) {
      const rest = current.filter(q => !picked.includes(q));
      picked = picked.concat(weightedPick(rest, size - picked.length, history, rng));
    }

    return shuffle(picked, rng).map(q => buildItem(q, pickType(q, history, includeReading, rng, allowed), bankQs, rng));
  }

  function isCorrect(item, choiceIndex) {
    return !!(item && item.choices && item.choices[choiceIndex] && item.choices[choiceIndex].correct);
  }

  // Returns a new history with this answer counted. A correct answer
  // pays off one earlier miss, so a sentence stops coming back once learned.
  function recordAnswer(history, item, correct) {
    const next = Object.assign({}, history || {});
    const prev = entryFor(next, item.id);
    const types = Object.assign({}, prev.types || {});
    types[item.type] = (types[item.type] || 0) + 1;
    const misses = Math.max(0, (Number(prev.misses) || 0) + (correct ? -1 : 1));
    next[item.id] = { misses, types };
    return next;
  }

  const api = {
    MONTH_FOLDERS, PER_WEEK, ROUND_SIZE, TYPES, FORMATS, WORD_ORDER_PROMPT, SPELL_PROMPT, MAX_ORDER_TILES, SHARED_LINES, WHICH_SENTENCE_PROMPT, BLANK,
    monthFolder, isMonthReady, resolveMonth, bankUrl, audioUrl, sharedAudioUrl,
    validateBank, buildRound, isCorrect, recordAnswer, canBlank, canOrder, canSpell, formatFor
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BoohaMillersburgQuestions = api;
})(typeof window !== 'undefined' ? window : null);
