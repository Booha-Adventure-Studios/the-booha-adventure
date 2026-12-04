/* ══════════════════════════════════════════════════════════════
   tug-rules.js  —  Beatrix's Tug-o-War: the rules, with no screen
   code (so they can be tested on their own).

   Both players see the same card: a Japanese word and four English
   answers. The first right answer pulls the rope one notch toward
   that player, and the next card comes up for both.
   - 5 notches past the middle wins.
   - A wrong answer: 1 second dizzy (that player's buttons stop).
   - 3 wrong answers in a row: Beatrix stings, that player is OUT
     and the other player wins. A right answer resets the count.
   - Honey round: about 1 card in 6, never two in a row, never the
     first card. A right answer on it pulls 2 notches.
   - Time up: the rope's side wins. Dead centre: Spelling Bee
     tiebreak (listen, spell it with letter tiles, first one wins).
   rope > 0 is toward p1 (the device holder, bottom half).
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  var NOTCHES_TO_WIN = 5;
  var MISS_LIMIT = 3;
  var DIZZY_MS = 1000;
  var ROUND_MS = 90000;
  var HONEY_ODDS = 1 / 6;
  var HONEY_PULL = 2;
  var DECK_SIZE = 60;        // more cards than any round can use
  var CHOICES = 4;
  var TILE_DECOYS = 2;

  var CPU_PROFILES = {
    // Mister Happy's speed per card; same names as the Liar Machine.
    sleepy: { label: 'SLEEPY', jp: 'ねむい', avgMs: 2900, jitterMs: 800, errorRate: 0.08 },
    alert:  { label: 'ALERT',  jp: 'げんき', avgMs: 2000, jitterMs: 600, errorRate: 0.06 },
    genius: { label: 'GENIUS', jp: '天才',   avgMs: 1400, jitterMs: 400, errorRate: 0.03 },
  };

  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* An English prompt can list alternatives ("plan／think"); each part is
     its own key. */
  function enKeys(en) {
    return String(en || '').toLowerCase().split(/[／/]/).map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
  }
  /* Every English answer the week's deck accepts for each Japanese word.
     The same word can appear twice ("bag" and "handbag" = かばん), so a
     decoy is never one of these: it would be a right answer marked wrong. */
  function validAnswers(cards) {
    var map = {};
    cards.forEach(function (c) {
      var jp = String(c.jp || '').trim();
      if (!jp) return;
      enKeys(c.en).forEach(function (k) { (map[jp] = map[jp] || {})[k] = true; });
    });
    return map;
  }
  function isValidAnswer(valid, jp, en) {
    var ok = valid[String(jp || '').trim()] || {};
    return enKeys(en).some(function (k) { return !!ok[k]; });
  }

  /* Decoys that look alike (same first letter, close length) come first,
     so the answer can't be found by shape alone. */
  function pickDecoys(card, cards, valid, rng) {
    var seen = {}; seen[String(card.en).toLowerCase()] = true;
    var pool = shuffle(cards, rng).filter(function (c) {
      var key = String(c.en || '').toLowerCase();
      if (!key || seen[key] || isValidAnswer(valid, card.jp, c.en)) return false;
      seen[key] = true; return true;
    });
    var first = String(card.en).charAt(0).toLowerCase();
    var len = String(card.en).length;
    pool.sort(function (a, b) {
      var sa = (a.en.charAt(0).toLowerCase() === first ? 0 : 2) + (Math.abs(a.en.length - len) <= 2 ? 0 : 1);
      var sb = (b.en.charAt(0).toLowerCase() === first ? 0 : 2) + (Math.abs(b.en.length - len) <= 2 ? 0 : 1);
      return sa - sb;
    });
    return pool.slice(0, CHOICES - 1).map(function (c) { return c.en; });
  }

  /* The deck both players share, in order. Cards repeat (reshuffled) when
     the week is small, never the same card twice in a row. */
  function buildDeck(cards, seed) {
    var rng = mulberry32(seed >>> 0);
    var valid = validAnswers(cards);
    var deck = [];
    var last = null, lastHoney = true;   // true: the first card is never honey
    while (deck.length < DECK_SIZE) {
      var pass = shuffle(cards, rng);
      var before = deck.length;
      for (var i = 0; i < pass.length && deck.length < DECK_SIZE; i++) {
        var card = pass[i];
        if (card === last && cards.length > 1) continue;
        var decoys = pickDecoys(card, cards, valid, rng);
        if (decoys.length < CHOICES - 1) continue;   // not enough safe decoys
        var choices = shuffle([card.en].concat(decoys), rng);
        var honey = !lastHoney && rng() < HONEY_ODDS;
        deck.push({ id: deck.length, jp: card.jp, hira: card.hira || '', en: card.en, mp3: card.mp3 || '',
          choices: choices, answer: choices.indexOf(card.en), honey: honey });
        last = card; lastHoney = honey;
      }
      if (deck.length === before) break;              // no card can be dealt
    }
    return deck;
  }

  function newPlayer(name) {
    return { name: name, missStreak: 0, right: 0, wrong: 0, honey: 0, dizzyUntil: 0, out: false, bestStreak: 0, streak: 0 };
  }
  function newMatch(opts) {
    return {
      mode: opts.mode === 'cpu' ? 'cpu' : '2p',
      deck: opts.deck, cardIndex: 0, rope: 0,
      p1: newPlayer(opts.p1Name || 'P1'), p2: newPlayer(opts.p2Name || 'P2'),
      over: false, winner: null, reason: null, tiebreak: null, endMs: 0,
    };
  }
  function currentCard(m) { return m.deck[m.cardIndex % m.deck.length]; }
  function other(who) { return who === 'p1' ? 'p2' : 'p1'; }
  function finish(m, winner, reason, atMs) {
    m.over = true; m.winner = winner; m.reason = reason; m.endMs = Math.round(atMs || 0);
  }

  /* One tap on an answer. cardId: the card the tap was for (a late tap on
     a card that has gone is 'stale' and changes nothing). Returns
     { result: 'right'|'wrong'|'dizzy'|'stale'|'over', pull, honey, sting, misses, won }. */
  function answer(m, who, cardId, choiceIndex, atMs) {
    if (m.over || m.tiebreak) return { result: 'over' };
    var p = m[who];
    var card = currentCard(m);
    if (cardId !== card.id) return { result: 'stale' };
    if (atMs < p.dizzyUntil) return { result: 'dizzy' };
    if (choiceIndex === card.answer) {
      var pull = card.honey ? HONEY_PULL : 1;
      m.rope += who === 'p1' ? pull : -pull;
      p.right++; p.missStreak = 0; p.streak++;
      if (p.streak > p.bestStreak) p.bestStreak = p.streak;
      if (card.honey) p.honey++;
      m.cardIndex++;
      var won = Math.abs(m.rope) >= NOTCHES_TO_WIN;
      if (won) finish(m, who, 'pulled', atMs);
      return { result: 'right', pull: pull, honey: card.honey, sting: false, misses: 0, won: won };
    }
    p.wrong++; p.missStreak++; p.streak = 0;
    p.dizzyUntil = atMs + DIZZY_MS;
    if (p.missStreak >= MISS_LIMIT) {
      p.out = true;
      finish(m, other(who), 'stung', atMs);
      return { result: 'wrong', pull: 0, honey: card.honey, sting: true, misses: p.missStreak, won: false };
    }
    return { result: 'wrong', pull: 0, honey: card.honey, sting: false, misses: p.missStreak, won: false };
  }

  /* The round clock ran out. Off-centre: that side wins. Centre: the
     Spelling Bee tiebreak starts (or, with no spellable word, the next
     right answer wins: sudden death). */
  function timeUp(m, cards, seed, atMs) {
    if (m.over || m.tiebreak) return m;
    if (m.rope > 0) finish(m, 'p1', 'time', atMs);
    else if (m.rope < 0) finish(m, 'p2', 'time', atMs);
    else {
      var spell = buildSpelling(cards, seed);
      m.tiebreak = spell || { sudden: true };
    }
    return m;
  }

  /* Spelling Bee: one plain word (letters only, 3 to 8 long, with its
     recording), its letters plus 2 extra letters as tiles. */
  function spellable(c) { return !!c.mp3 && /^[a-z]{3,8}$/i.test(String(c.en || '').trim()); }
  function buildSpelling(cards, seed) {
    var rng = mulberry32((seed >>> 0) ^ 0xBEE5);
    var pool = cards.filter(spellable);
    if (!pool.length) return null;
    var c = pool[Math.floor(rng() * pool.length)];
    var word = String(c.en).trim().toLowerCase();
    var letters = word.split('');
    var abc = 'abcdefghijklmnopqrstuvwxyz'.split('').filter(function (l) { return word.indexOf(l) < 0; });
    for (var i = 0; i < TILE_DECOYS; i++) letters.push(abc.splice(Math.floor(rng() * abc.length), 1)[0]);
    return { word: word, jp: c.jp, hira: c.hira || '', mp3: c.mp3, tiles: shuffle(letters, rng),
      progress: { p1: 0, p2: 0 }, dizzyUntil: { p1: 0, p2: 0 } };
  }
  /* One letter tile. Right letter: one more slot filled. Wrong letter:
     1 second dizzy, no sting (the tiebreak is about spelling, not luck).
     Returns 'right' | 'wrong' | 'dizzy' | 'over', and wins when complete. */
  function spellTap(m, who, letter, atMs) {
    var t = m.tiebreak;
    if (m.over || !t || t.sudden) return { result: 'over' };
    if (atMs < t.dizzyUntil[who]) return { result: 'dizzy' };
    if (String(letter).toLowerCase() === t.word.charAt(t.progress[who])) {
      t.progress[who]++;
      var won = t.progress[who] >= t.word.length;
      if (won) finish(m, who, 'spelled', atMs);
      return { result: 'right', filled: t.progress[who], won: won };
    }
    t.dizzyUntil[who] = atMs + DIZZY_MS;
    return { result: 'wrong', filled: t.progress[who], won: false };
  }
  /* Sudden death (no word to spell): first right answer wins, misses
     still sting. */
  function suddenAnswer(m, who, cardId, choiceIndex, atMs) {
    if (m.over || !m.tiebreak || !m.tiebreak.sudden) return { result: 'over' };
    var saved = m.tiebreak; m.tiebreak = null;
    var r = answer(m, who, cardId, choiceIndex, atMs);
    if (r.result === 'right' && !m.over) finish(m, who, 'sudden', atMs);
    if (!m.over) m.tiebreak = saved;
    r.won = m.over && m.winner === who;
    return r;
  }

  /* Mister Happy's go at one card: how long he thinks and whether he gets
     it right. Seeded per card so a rematch on the same seed plays the same. */
  function cpuTurn(card, difficulty, seed) {
    var p = CPU_PROFILES[difficulty] || CPU_PROFILES.alert;
    var rng = mulberry32(((seed >>> 0) ^ 0x5EED) + card.id * 7919);
    var delayMs = Math.max(700, Math.round(p.avgMs + (rng() + rng() - 1) * p.jitterMs));
    var right = rng() >= p.errorRate;
    var choice = card.answer;
    if (!right) {
      var wrong = [0, 1, 2, 3].filter(function (i) { return i !== card.answer && i < card.choices.length; });
      choice = wrong[Math.floor(rng() * wrong.length)];
    }
    return { delayMs: delayMs, choice: choice, right: right };
  }

  root.TugRules = {
    NOTCHES_TO_WIN: NOTCHES_TO_WIN, MISS_LIMIT: MISS_LIMIT, DIZZY_MS: DIZZY_MS, ROUND_MS: ROUND_MS,
    HONEY_ODDS: HONEY_ODDS, HONEY_PULL: HONEY_PULL, DECK_SIZE: DECK_SIZE, CHOICES: CHOICES, CPU_PROFILES: CPU_PROFILES,
    mulberry32: mulberry32, validAnswers: validAnswers, isValidAnswer: isValidAnswer, buildDeck: buildDeck,
    newMatch: newMatch, currentCard: currentCard, answer: answer, timeUp: timeUp,
    buildSpelling: buildSpelling, spellTap: spellTap, suddenAnswer: suddenAnswer, cpuTurn: cpuTurn,
  };
})(typeof window !== 'undefined' ? window : this);
