
/**
 * game-registry.js
 * The Booha Adventure — Game Registry
 * Single source of truth for all curriculum games plus bonus-game definitions.
 *
 * Save IDs are scoped per curriculum: e.g. "bc:ask_question"
 * This keeps scores separate per curriculum as intended.
 *
 * Curriculums: 'bc' | 'br' | 'pb'
 */

const BoohaGameRegistry = (() => {
  'use strict';

  const CURRICULUMS = ['bc', 'br', 'pb'];

  /**
   * BASE GAME DEFINITIONS (curriculum-agnostic)
   * id          — base key; final save key = "{curriculum}:{id}"
   * name        — display name
   * file        — JS file in games/ (each curriculum loads its own data)
   * category    — game mechanic type
   * scoreMax    — maximum achievable score
   * starThresholds — [1-star min, 2-star min, 3-star min]
   */
  const BASE_GAMES = [
    {
      id:             'ask_question',
      name:           'Ask a Sentence',
      file:           'games/ask-question.js',
      category:       'speaking',
      scoreMax:       100,
      starThresholds: [40, 70, 90],
    },
    {
      id:             'say_sentence',
      name:           'Say a Sentence',
      file:           'games/say-sentence.js',
      category:       'speaking',
      scoreMax:       100,
      starThresholds: [40, 70, 90],
    },
    {
      id:             'say_word',
      name:           'Say a Word',
      file:           'games/say-word.js',
      category:       'speaking',
      scoreMax:       100,
      starThresholds: [40, 70, 90],
    },
    {
      id:             'sentence_order',
      name:           'Sentence Order',
      file:           'games/sentence-order.js',
      category:       'ordering',
      scoreMax:       100,
      starThresholds: [40, 70, 90],
    },
    {
      id:             'sentence_speed',
      name:           'Sentence Speed',
      file:           'games/sentence-speed.js',
      category:       'speed',
      scoreMax:       100,
      starThresholds: [30, 60, 90],
    },
    {
      id:             'sentence_tap',
      name:           'Sentence Tap',
      file:           'games/sentence-tap.js',
      category:       'tap',
      scoreMax:       100,
      starThresholds: [40, 70, 90],
    },
    {
      id:             'spell_word',
      name:           'Spell a Word',
      file:           'games/spell-word.js',
      category:       'spelling',
      scoreMax:       100,
      starThresholds: [40, 70, 90],
    },
    {
      id:             'vocab_speed',
      name:           'Vocab Speed',
      file:           'games/vocab-speed.js',
      category:       'speed',
      scoreMax:       100,
      starThresholds: [30, 60, 90],
    },
    {
      id:             'vocab_tap',
      name:           'Vocab Tap',
      file:           'games/vocab-tap.js',
      category:       'tap',
      scoreMax:       100,
      starThresholds: [40, 70, 90],
    },
  ];

  // Bonus games are intentionally kept outside the curriculum summaries.
  // They still receive the same score/stars machinery through their saveId.
  const BONUS_GAMES = [
    {
      id:             'booha_blocks',
      name:           'Booha Blocks',
      file:           'booha_blocks.html',
      category:       'bonus',
      scoreMax:       50000,
      starThresholds: [2500, 10000, 25000],
      saveId:         'bonus:booha_blocks',
      bonus:          true,
    },
    {
      id:             'feed_booha',
      name:           'Feed Booha',
      file:           'feed_booha.html',
      category:       'bonus',
      scoreMax:       87500,
      starThresholds: [20000, 50000, 75000],
      saveId:         'bonus:feed_booha',
      bonus:          true,
    },
    {
      id:             'booha_destruction',
      name:           'Booha Destruction',
      file:           'booha_destruction.html',
      category:       'bonus',
      scoreMax:       100000,
      starThresholds: [15000, 40000, 80000],
      saveId:         'bonus:booha_destruction',
      bonus:          true,
    },
    {
      id:             'booha_invaders',
      name:           'Booha Invaders',
      file:           'booha_invaders.html',
      category:       'bonus',
      scoreMax:       100000,
      starThresholds: [2500, 10000, 25000],
      saveId:         'bonus:booha_invaders',
      bonus:          true,
    },
    {
      id:             'booha_dash',
      name:           'Booha Dash',
      file:           'booha-dash/play.html',
      category:       'bonus',
      scoreMax:       150000,
      starThresholds: [5000, 25000, 75000],
      saveId:         'bonus:booha_dash',
      bonus:          true,
    },
    {
      id:             'family_room',
      name:           'The Family Room',
      file:           'family-room.html',
      category:       'bonus',
      scoreMax:       7,
      starThresholds: [1, 4, 7],
      saveId:         'bonus:family_room',
      bonus:          true,
      shelfMeta:      { showScore: false, status: 'CASE FILE 01 / OPEN', statusCompleted: 'CASE FILE 01 / SEALED' },
    },
  ];

  // ── Extra curriculum games (Games Pass 6+) ───────────────────────────────
  // Optional games that use the week's cards but are NOT part of the nine.
  // They save under "{curriculum}-extra:{id}" so every per-curriculum count
  // (completedFor, starsFor, the 9-game bonus unlock, the world gate, level
  // stars) — all of which filter on the "{curriculum}:" prefix — ignore them
  // by construction. getForCurriculum() keeps returning exactly the nine.
  const EXTRA_BASE_GAMES = [
    {
      id:             'booha_bites',
      gameKey:        'booha-bites',
      name:           'Booha Bites',
      file:           'games/booha-bites.js',
      category:       'context',
      hira:           'ぬけた ことばを みつけよう！',
      scoreMax:       100,
      starThresholds: [40, 70, 90],
    },
    {
      id:             'echo',
      gameKey:        'echo',
      name:           'Echo',
      file:           'games/echo.js',
      category:       'dictation',
      hira:           'きいて、かこう！',
      scoreMax:       100,
      starThresholds: [40, 70, 90],
    },
    {
      id:             'week_boss',
      gameKey:        'week-boss',
      name:           'Week Boss',
      file:           'games/week-boss.js',
      category:       'boss',
      hira:           'ボスを たおそう！',
      boss:           true,      // opens once all nine are played this week (live week only)
      scoreMax:       100,
      starThresholds: [40, 70, 90],
    },
    {
      id:             'vowel_pop',
      gameKey:        'vowel-pop',
      name:           'Vowel Pop',
      file:           'games/vowel-pop.js',
      category:       'spelling',
      hira:           'ゆびで かこう！',
      scoreMax:       100,
      starThresholds: [40, 70, 90],
    },
    {
      id:             'poopika',
      gameKey:        'poopika',
      name:           "Don't Talk to Poopika",
      file:           'games/poopika.js',
      category:       'questions',
      hira:           'じっと みないでね！',
      scoreMax:       100,
      starThresholds: [40, 70, 90],
    },
  ];
  const EXTRA_GAMES = [];
  CURRICULUMS.forEach(curriculum => {
    EXTRA_BASE_GAMES.forEach(base => {
      EXTRA_GAMES.push({
        ...base,
        curriculum,
        core:      false,
        extra:     true,
        saveId:    `${curriculum}-extra:${base.id}`,
        indexFile: `curriculum/${curriculum}/games-index.html`,
      });
    });
  });

  // ── Build full entries (9 games × 3 curriculums = 27) ────────────────────
  const GAMES = [];
  CURRICULUMS.forEach(curriculum => {
    BASE_GAMES.forEach(base => {
      GAMES.push({
        ...base,
        curriculum,
        saveId: `${curriculum}:${base.id}`,   // e.g. "bc:ask_question"
        indexFile: `curriculum/${curriculum}/games-index.html`,
      });
    });
  });

  // ── Internal indexes ──────────────────────────────────────────────────────
  const _bySaveId     = {};   // "bc:ask_question" → entry
  const _byBaseId     = {};   // "ask_question"    → [bc entry, br entry, pb entry]
  const _byCurriculum = {};   // "bc"              → [9 entries]

  GAMES.forEach(g => {
    _bySaveId[g.saveId] = g;

    if (!_byBaseId[g.id])         _byBaseId[g.id] = [];
    _byBaseId[g.id].push(g);

    if (!_byCurriculum[g.curriculum]) _byCurriculum[g.curriculum] = [];
    _byCurriculum[g.curriculum].push(g);
  });

  BONUS_GAMES.forEach(g => { _bySaveId[g.saveId] = g; });
  EXTRA_GAMES.forEach(g => { _bySaveId[g.saveId] = g; });

  /** Extra (non-core) games for one curriculum; never counted in the nine. */
  function getExtraForCurriculum(curriculum) {
    return EXTRA_GAMES.filter(g => g.curriculum === curriculum);
  }

  // ── Public API ────────────────────────────────────────────────────────────

  /** All 27 curriculum entries */
  function getAll() { return [...GAMES]; }

  /** Lookup by full save ID e.g. "bc:ask_question" */
  function getById(saveId) { return _bySaveId[saveId] || null; }

  /** All entries for one curriculum e.g. getForCurriculum('bc') */
  function getForCurriculum(curriculum) { return _byCurriculum[curriculum] || []; }

  /**
   * The order students meet the nine games in the maze (curriculum
   * games-index tiles). BASE_GAMES is stored in a different order, so any
   * screen that shows "game 1 → game 9" should use this.
   */
  const MAZE_ORDER = Object.freeze([
    'vocab_tap', 'spell_word', 'vocab_speed',
    'sentence_tap', 'sentence_order', 'sentence_speed',
    'say_word', 'say_sentence', 'ask_question',
  ]);
  function getForCurriculumInMazeOrder(curriculum) {
    const rank = id => {
      const i = MAZE_ORDER.indexOf(id);
      return i < 0 ? MAZE_ORDER.length : i;
    };
    return getForCurriculum(curriculum).slice().sort((a, b) => rank(a.baseId || a.id) - rank(b.baseId || b.id));
  }

  /** All curriculum variants of one base game e.g. getAllVariants('vocab_tap') */
  function getAllVariants(baseId) { return _byBaseId[baseId] || []; }

  /** All base game definitions (9, curriculum-agnostic) */
  function getBaseGames() { return [...BASE_GAMES]; }

  /** Bonus games, kept separate from curriculum game summaries */
  function getBonusGames() { return [...BONUS_GAMES]; }

  /** All valid save IDs, including bonus and extra games */
  function getAllSaveIds() {
    return [...GAMES, ...BONUS_GAMES, ...EXTRA_GAMES].map(g => g.saveId);
  }

  /**
   * Build the save ID from parts — use this in game pages instead of
   * hardcoding strings, so typos are caught early.
   * @param {'bc'|'br'|'pb'} curriculum
   * @param {string} baseId  e.g. 'vocab_tap'
   */
  function saveId(curriculum, baseId) {
    return `${curriculum}:${baseId}`;
  }

  /**
   * Calculate star rating for a given score.
   * Accepts either a full saveId or a base game id (thresholds are the same).
   * @returns {0|1|2|3}
   */
  function starsForScore(gameIdOrSaveId, score) {
    const game = _bySaveId[gameIdOrSaveId]
      || (_byBaseId[gameIdOrSaveId] && _byBaseId[gameIdOrSaveId][0])
      || null;
    if (!game) return 0;
    const [s1, s2, s3] = game.starThresholds;
    if (score >= s3) return 3;
    if (score >= s2) return 2;
    if (score >= s1) return 1;
    return 0;
  }

  // ── System interface ──────────────────────────────────────────────────────
  const api = {
    CURRICULUMS,
    BASE_GAMES,
    BONUS_GAMES,
    getAll,
    getById,
    getForCurriculum,
    getForCurriculumInMazeOrder,
    MAZE_ORDER,
    getAllVariants,
    getBaseGames,
    getBonusGames,
    EXTRA_GAMES,
    getExtraForCurriculum,
    getAllSaveIds,
    saveId,
    starsForScore,
    init() { /* static data, no async init needed */ }
  };

  BoohaAdventure.registerSystem('gameRegistry', api);
  return api;
})();

window.BoohaGameRegistry = BoohaGameRegistry;
