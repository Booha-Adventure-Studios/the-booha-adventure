/**
 * trophy-case.js — The Booha Adventure permanent Trophy Case (data + rules)
 *
 * One list defines every trophy the profile shows: its group, art, names,
 * how to earn it, an optional tier ladder, and how to read progress from the
 * save. The profile draws whatever evaluate() returns, so a trophy added here
 * appears in the case with nothing else to wire.
 *
 * Rules
 *   - Trophies are permanent. Weekly medals (weekly-medals.js) are separate
 *     and reset every Sunday; nothing here reads weekly data.
 *   - Everything counts from launch (2026-10-22): no grandfathering.
 *   - A student plays one curriculum, so Curriculum trophies follow theirs.
 *     Trophies that need other curricula are "secret": hidden until earned,
 *     so no one stares at a slot they can never fill.
 *   - Juku Scholar only appears for Juku students.
 *
 * Groups: journey · curriculum · utsuroba · muenba · grimmerglen · millersburg · arcade · secret
 */
window.BoohaTrophies = (function () {
  'use strict';

  var CURRS = ['pb', 'br', 'bc'];
  var CURR_NAME = { pb: 'Pre-Boo', br: 'Boo-riculum', bc: 'Boo-Continuum' };
  var CHAMP_JP = { pb: 'プレ・ブー', br: 'ブー・リキュラム', bc: 'ブー・コンティニュアム' };
  var LANES = {
    words:     ['vocab_tap', 'spell_word', 'vocab_speed'],
    sentences: ['sentence_tap', 'sentence_order', 'sentence_speed'],
    listen:    ['say_word', 'say_sentence', 'ask_question'],
  };
  var NINE = LANES.words.concat(LANES.sentences, LANES.listen);
  var WORLDS = ['muenba', 'grimmerglen', 'utsuroba', 'karasuki', 'millersburg'];

  var GROUPS = [
    { id: 'journey',     en: 'JOURNEY',     jp: 'ぼうけん' },
    { id: 'curriculum',  en: 'CURRICULUM',  jp: 'コース' },
    { id: 'utsuroba',    en: 'UTSUROBA',    jp: 'うつろば' },
    { id: 'muenba',      en: 'MUENBA',      jp: 'ムエンバ' },
    { id: 'grimmerglen', en: 'GRIMMERGLEN', jp: 'グリマーグレン' },
    { id: 'millersburg', en: 'MILLERSBURG', jp: 'ミラーズバーグ' },
    { id: 'arcade',      en: 'ARCADE',      jp: 'アーケード' },
    { id: 'secret',      en: 'SECRET',      jp: 'ひみつ' },
  ];

  // Tier names for laddered trophies (index = tier reached - 1).
  var TIER_NAMES = ['bronze', 'silver', 'gold', 'legend'];

  /* ── the arcade's own records, read once for the medals and the cabinets ── */
  var ARCADE_GAMES = ['booha_invaders', 'booha_blocks', 'feed_booha', 'booha_destruction', 'booha_dash', 'akiya'];
  function arcadeRecords(save) {
    var obj = function (v) { return v && typeof v === 'object' ? v : {}; };
    var whole = function (v, max) { return Math.min(max || Infinity, Math.max(0, Math.floor(Number(v)) || 0)); };
    var data = obj(save), pages = obj(data.pageState), scores = obj(data.scores);
    var entry = function (id) { return obj(scores['bonus:' + id]); };
    var levels = obj(obj(data.stats).feed_booha).completedLevels;
    var charms = obj(obj(data.akiya).charms);
    // Destruction was rebuilt with new levels (save version 3). An older high
    // score is wiped when the game next opens, so it must not earn anything.
    var smash = obj(pages.booha_destruction);
    return {
      wave: whole(obj(pages.booha_invaders).bestWave),
      lines: whole(entry('booha_blocks').totalLines),
      candy: Array.isArray(levels) ? Math.min(30, new Set(levels.map(Number).filter(Number.isFinite)).size) : 0,
      stars: Number(smash.version) >= 3 ? whole(Number(entry('booha_destruction').highScore) / 1000, 90) : 0,
      dash: whole(entry('booha_dash').highScore),
      charms: Object.keys(charms).filter(function (id) { return charms[id] && Number(charms[id].n) > 0; }).length,
      played: ARCADE_GAMES.filter(function (id) { return Number(entry(id).attempts) > 0; }).length,
    };
  }

  /* ── Utsuroba's reading records (js/utsuroba.js); none of them can go down ── */
  function readingRecords(save) {
    var obj = function (v) { return v && typeof v === 'object' ? v : {}; };
    var world = obj(save.utsuroba);
    var echoes = obj(world.readingEchoes);
    var stories = Object.keys(echoes).filter(function (id) { return echoes[id] && typeof echoes[id] === 'object'; });
    var words = obj(world.wordCabinet).entries;
    return {
      // Saves from before the running total still have their stories.
      memories: Math.max(Math.floor(Number(world.memoriesRestoredTotal) || 0), stories.length),
      stories: stories.length,
      deep: stories.filter(function (id) { return !!obj(echoes[id].tiers).deep; }).length,
      words: Array.isArray(words) ? words.length : 0,
      echoes: obj(world.flags).convergenceSeen === true,
    };
  }

  /* ── context: everything the rules read, gathered once ─────────────── */
  function context(curr) {
    var save = {};
    try { save = (window.BoohaAdventure && BoohaAdventure.save && BoohaAdventure.save.load()) || {}; } catch (_) {}
    var unlocks = window.BoohaUnlockSystem;
    var isUnlocked = function (id) { try { return !!(unlocks && unlocks.isUnlocked && unlocks.isUnlocked(id)); } catch (_) { return false; } };
    var scores = save.scores || {};
    var meta = save.meta || {};
    var wanderers = (save.collection && save.collection.wanderers && typeof save.collection.wanderers === 'object') ? save.collection.wanderers : {};
    var roster = window.KARASUKI_WANDERER_DATA ? Object.keys(window.KARASUKI_WANDERER_DATA).length : 0;
    var isJuku = false;
    try { isJuku = localStorage.getItem('booha_is_juku') === '1'; } catch (_) {}
    var jukuReports = 0;
    try {
      if (isJuku && window.JUKU && JUKU.loadSave) {
        var js = JUKU.loadSave() || {};
        jukuReports = Object.keys(js.weeks || {}).filter(function (k) {
          var w = js.weeks[k];
          // A week saved as "no reading round" (いいえ) is not a completed lesson.
          if (w && w.finalReport && w.finalReport.reason === 'no-reading') return false;
          return w && !w.archived && w.finalReport && (w.finalReport.status === 'approved' || w.finalReport.status === 'denied');
        }).length;
      }
    } catch (_) {}
    var sum = function (pred, field) {
      return Object.keys(scores).reduce(function (t, id) {
        var e = scores[id];
        return t + (pred(id) && e ? (Number(e[field]) || 0) : 0);
      }, 0);
    };
    var best = function (field) {
      return Object.keys(scores).reduce(function (m, id) { return Math.max(m, Number((scores[id] || {})[field]) || 0); }, 0);
    };
    var readyGames = Object.keys(scores).filter(function (id) {
      return /^(pb|br|bc)(-extra)?:/.test(id) && scores[id] && Number(scores[id].rainbows) > 0;
    }).length;
    var town = save.millersburg && typeof save.millersburg === 'object' ? save.millersburg : {};
    var townCount = function (key) { return Math.max(0, Math.floor(Number(town[key]) || 0)); };
    return {
      arcade: arcadeRecords(save),
      reading: readingRecords(save),
      // Finished days, kept for good in meta.checkIn (js/daily-check.js). A retake adds nothing; a skip is not a finish.
      dailyChecks: Object.keys(meta.checkIn || {}).filter(function (day) { return meta.checkIn[day] && meta.checkIn[day].st === 'done'; }).length,
      town: {
        dawns: townCount('dawns'), bestKills: townCount('bestKills'), perfects: townCount('perfects'),
        weeksCleared: townCount('weeksCleared'), bestStreak: Math.max(townCount('bestStreak'), townCount('weekStreak')),
      },
      curr: CURRS.indexOf(curr) >= 0 ? curr : 'br',
      isUnlocked: isUnlocked,
      scores: scores,
      crowns: sum(function (id) { return !/-extra:week_boss$/.test(id); }, 'crowns'),
      bossWins: sum(function (id) { return /-extra:week_boss$/.test(id); }, 'crowns'),
      bestCombo: best('bestCombo'),
      readyGames: readyGames,
      wanderersMet: Object.keys(wanderers).length,
      roster: roster,
      worldsVisited: WORLDS.filter(function (w) { return !!(meta.worldsVisited && meta.worldsVisited[w]); }),
      isJuku: isJuku,
      jukuReports: jukuReports,
      completedIn: function (c) {
        return Object.keys(scores).some(function (id) { return id.indexOf(c + ':') === 0 && scores[id] && scores[id].completed; });
      },
    };
  }

  function laneProgress(ctx, lane) {
    var n = LANES[lane].filter(function (g) { return ctx.isUnlocked(ctx.curr + ':' + g); }).length;
    return { n: n, of: 3, on: n === 3 };
  }
  function ladder(value, steps) {
    var tier = steps.filter(function (s) { return value >= s; }).length;
    var nextStep = steps[tier];
    return { on: tier > 0, tier: tier, tiers: steps.length, n: Math.min(value, nextStep || steps[steps.length - 1]), of: nextStep || steps[steps.length - 1], steps: steps };
  }
  function unlock(id) { return function (ctx) { return { on: ctx.isUnlocked(id) }; }; }

  /* ── the list ─────────────────────────────────────────────────────── */
  var DEFS = [
    // JOURNEY
    { id: 'first_game', group: 'journey', img: 'medal-first-step.webp', en: 'Adventure Begins!', jp: 'ぼうけんの はじまり',
      how: 'Finish your first game', howJp: 'はじめて ゲームを クリア', rule: unlock('first_game') },
    { id: 'daily_check', group: 'journey', img: 'medal-daily-check.webp', en: 'Practice Star', jp: 'れんしゅう スター',
      how: 'Finish 5 / 30 / 75 / 150 Daily Checks', howJp: 'デイリーチェックを 5・30・75・150かい やろう',
      rule: function (ctx) { return ladder(ctx.dailyChecks, [5, 30, 75, 150]); } },
    { id: 'combo_spark', group: 'journey', img: 'medal-combo-spark.webp', en: 'Combo Spark', jp: 'コンボ スパーク',
      how: 'Reach a ×3 combo (10 in a row)', howJp: '10れんぞく せいかいで ×3 コンボ',
      rule: function (ctx) { return { on: ctx.bestCombo >= 10, n: Math.min(ctx.bestCombo, 10), of: 10 }; } },
    // tierNames: the token's name grows with the tier (locked shows tier 1).
    { id: 'rainbow_master', group: 'journey', img: 'token-rainbow-master.webp', en: 'Rainbow Master', jp: 'にじいろ マスター',
      tierNames: [['Ready Explorer', 'じゅんび たんけんか'], ['Steady Starter', 'コツコツ スターター'],
                  ['Prepared Adventurer', 'じゅんび ばっちり ぼうけんしゃ'], ['Rainbow Master', 'にじいろ マスター']],
      how: 'Earn Rainbow stars on 1 / 3 / 6 / 9 unique games', howJp: '1・3・6・9つの ゲームで にじいろスター',
      rule: function (ctx) { return ladder(ctx.readyGames, [1, 3, 6, 9]); } },
    { id: 'crown_collector', group: 'journey', img: 'medal-crown-collector.webp', en: 'Crown Collector', jp: 'クラウン コレクター',
      how: 'Win crowns: 15 / 15 with no mistakes', howJp: 'ノーミス 15/15 で クラウン',
      rule: function (ctx) { return ladder(ctx.crowns, [1, 10, 25, 50]); } },
    { id: 'week_boss_slayer', group: 'journey', img: 'medal-week-boss-slayer.webp', en: 'Week Boss Slayer', jp: 'ボス バスター',
      how: 'Defeat the Week Boss', howJp: 'ウィークボスを たおそう',
      rule: function (ctx) { return ladder(ctx.bossWins, [1, 5, 10]); } },
    { id: 'juku_scholar', group: 'journey', img: 'medal-juku-scholar.webp', en: 'Juku Scholar', jp: 'じゅく スカラー',
      how: 'Get your first Juku report', howJp: 'はじめての じゅく レポート', onlyIf: function (ctx) { return ctx.isJuku; },
      rule: function (ctx) { return { on: ctx.jukuReports >= 1 }; } },

    // CURRICULUM (the student's own)
    { id: 'word_keeper', group: 'curriculum', img: 'medal-word-keeper.webp', en: 'Word Keeper', jp: 'ことばの まもりて',
      how: 'Clear all 3 Words games', howJp: 'WORDS の 3ゲームを クリア', rule: function (ctx) { return laneProgress(ctx, 'words'); } },
    { id: 'sentence_builder', group: 'curriculum', img: 'medal-sentence-builder.webp', en: 'Sentence Builder', jp: 'ぶんの けんちくか',
      how: 'Clear all 3 Sentences games', howJp: 'SENTENCES の 3ゲームを クリア', rule: function (ctx) { return laneProgress(ctx, 'sentences'); } },
    { id: 'sharp_listener', group: 'curriculum', img: 'medal-sharp-listener.webp', en: 'Sharp Listener', jp: 'ききじょうず',
      how: 'Clear all 3 Listen games', howJp: 'LISTEN の 3ゲームを クリア', rule: function (ctx) { return laneProgress(ctx, 'listen'); } },
    { id: 'champion', group: 'curriculum', img: function (ctx) { return 'medal-' + ctx.curr + '-champion.webp'; },
      en: function (ctx) { return CURR_NAME[ctx.curr] + ' Champion!'; }, jp: function (ctx) { return CHAMP_JP[ctx.curr] + ' チャンピオン'; },
      how: 'Clear all 9 games', howJp: '9ゲーム ぜんぶ クリア',
      rule: function (ctx) {
        var dots = NINE.map(function (g) { return ctx.isUnlocked(ctx.curr + ':' + g); });
        var n = dots.filter(Boolean).length;
        return { on: ctx.isUnlocked(ctx.curr + ':all_complete'), n: n, of: 9, dots: dots };
      } },

    // UTSUROBA: the reading world. Stories differ by level, so words can come from any of them.
    { id: 'utsuroba:memory', group: 'utsuroba', img: 'medal-utsuroba-memory.webp', en: 'Memory Keeper', jp: 'きおくの まもりて',
      how: 'Bring back 1 / 10 / 30 / 60 memories', howJp: 'きおくを 1・10・30・60かい もどそう',
      rule: function (ctx) { return ladder(ctx.reading.memories, [1, 10, 30, 60]); } },
    { id: 'utsuroba:stories', group: 'utsuroba', img: 'medal-utsuroba-stories.webp', en: 'Story Friend', jp: 'ものがたりの ともだち',
      how: "Finish 3 / 6 different people's stories", howJp: '3にん・6にんの ものがたりを よもう',
      rule: function (ctx) { return ladder(ctx.reading.stories, [3, 6]); } },
    { id: 'utsuroba:deep', group: 'utsuroba', img: 'medal-utsuroba-deep.webp', en: 'Deep Reader', jp: 'じっくり リーダー',
      how: 'Finish 1 / 3 / 6 different stories on Deep', howJp: '「ふかい」で 1・3・6つの ものがたりを よもう',
      rule: function (ctx) { return ladder(ctx.reading.deep, [1, 3, 6]); } },
    { id: 'utsuroba:words', group: 'utsuroba', img: 'medal-utsuroba-words.webp', en: 'Word Collector', jp: 'ことば コレクター',
      how: 'Collect 8 / 24 / 48 words from the stories', howJp: 'ものがたりの ことばを 8・24・48こ あつめよう',
      rule: function (ctx) { return ladder(ctx.reading.words, [8, 24, 48]); } },
    { id: 'utsuroba:echoes', group: 'utsuroba', img: 'medal-utsuroba-echoes.webp', en: 'Three Echoes', jp: 'みっつの こだま',
      how: 'Solve the Three Echoes', howJp: 'みっつの こだまの なぞを とこう',
      rule: function (ctx) { return { on: ctx.reading.echoes }; } },

    // MUENBA
    { id: 'muenba:first_briefing', group: 'muenba', img: 'medal-nuppi-trust.webp', en: "Nuppi's Trust", jp: 'ヌーピーの しんらい',
      how: "Finish Nuppi's first briefing", howJp: 'ヌーピーの はじめての ブリーフィング', rule: unlock('muenba:first_briefing') },
    { id: 'muenba:first_ghost', group: 'muenba', img: 'medal-first-ghost.webp', en: 'First Ghost Caught', jp: 'はじめての ゴースト',
      how: 'Catch your first ghost', howJp: 'はじめて ゴーストを つかまえる', rule: unlock('muenba:first_ghost') },
    { id: 'muenba:cleared', group: 'muenba', img: 'medal-muenba-cleared.webp', en: 'Muenba Cleared', jp: 'ムエンバ クリア',
      how: 'Clear Muenba', howJp: 'ムエンバを クリア', rule: unlock('muenba:cleared') },
    { id: 'wanderer_host', group: 'muenba', img: 'medal-wanderer-host.webp', en: 'Wanderer Host', jp: 'たびびとの ホスト',
      how: 'Meet the Wanderers', howJp: 'たびびとに あおう',
      rule: function (ctx) { return ladder(ctx.wanderersMet, ctx.roster > 25 ? [10, 25, ctx.roster] : [10, 25]); } },

    // GRIMMERGLEN
    { id: 'grimmerglen:first_memory', group: 'grimmerglen', img: 'medal-first-memory.webp', en: 'A Memory Found', jp: 'おもいで みつけた',
      how: 'Find your first memory', howJp: 'はじめての おもいでを みつける', rule: unlock('grimmerglen:first_memory') },
    { id: 'grimmerglen:all_memories', group: 'grimmerglen', img: 'medal-memory-garden.webp', en: 'Memory Garden Complete', jp: 'おもいでの にわ',
      how: 'Find every memory', howJp: 'おもいでを ぜんぶ みつける', rule: unlock('grimmerglen:all_memories') },
    { id: 'grimmerglen:rooms_explored', group: 'grimmerglen', img: 'medal-every-corner.webp', en: 'Every Corner Remembered', jp: 'すみずみまで',
      how: 'Explore every room', howJp: 'へやを ぜんぶ たんけん', rule: unlock('grimmerglen:rooms_explored') },
    { id: 'world_traveler', group: 'grimmerglen', img: 'medal-world-traveler.webp', en: 'World Traveler', jp: 'せかい りょこうか',
      // Four worlds earned it before Millersburg opened, so four still does; five is the top tier.
      how: 'Visit 4 / 5 worlds', howJp: '4つ・5つの せかいを たずねよう',
      rule: function (ctx) { return ladder(ctx.worldsVisited.length, [4, WORLDS.length]); } },

    // MILLERSBURG (records from js/millersburg-save.js; none of them can go down)
    { id: 'millersburg:dawn', group: 'millersburg', img: 'medal-millersburg-dawn.webp', en: 'Dawn Keeper', jp: 'あさの みはりばん',
      how: 'Last until dawn 1 / 5 / 15 / 30 times', howJp: 'あさまで がんばろう（1・5・15・30かい）',
      rule: function (ctx) { return ladder(ctx.town.dawns, [1, 5, 15, 30]); } },
    { id: 'millersburg:straw', group: 'millersburg', img: 'medal-millersburg-straw.webp', en: 'Straw Storm', jp: 'わらの あらし',
      how: 'Zap 50 / 100 / 150 scarecrows in one fight', howJp: '1かいの たたかいで かかしを 50・100・150たい',
      rule: function (ctx) { return ladder(ctx.town.bestKills, [50, 100, 150]); } },
    { id: 'millersburg:perfect', group: 'millersburg', img: 'medal-millersburg-perfect.webp', en: 'Perfect Ten', jp: '10もん パーフェクト',
      how: 'Get 10 / 10 on 1 / 5 / 10 quizzes', howJp: 'クイズで 10もん ぜんぶ せいかい（1・5・10かい）',
      rule: function (ctx) { return ladder(ctx.town.perfects, [1, 5, 10]); } },
    { id: 'millersburg:hero', group: 'millersburg', img: 'medal-millersburg-hero.webp', en: 'Town Hero', jp: 'まちの ヒーロー',
      how: 'Beat the field boss in 1 / 3 / 6 / 10 weeks', howJp: 'フィールドボスを たおした しゅう（1・3・6・10）',
      rule: function (ctx) { return ladder(ctx.town.weeksCleared, [1, 3, 6, 10]); } },
    { id: 'millersburg:regular', group: 'millersburg', img: 'medal-millersburg-regular.webp', en: "October's Regular", jp: 'オクトーバーの なかよし',
      how: 'Clear the town 2 / 4 / 8 weeks in a row', howJp: '2・4・8しゅう つづけて まちを クリア',
      rule: function (ctx) { return ladder(ctx.town.bestStreak, [2, 4, 8]); } },

    // ARCADE (each game keeps these records for good)
    { id: 'arcade:explorer', group: 'arcade', img: 'medal-arcade-explorer.webp', en: 'Arcade Explorer', jp: 'アーケード たんけんか',
      how: 'Finish a game on 3 / 6 machines', howJp: '3つ・6つの ゲームを さいごまで あそぼう',
      rule: function (ctx) { return ladder(ctx.arcade.played, [3, 6]); } },
    { id: 'arcade:invaders', group: 'arcade', img: 'medal-arcade-invaders.webp', en: 'Bug Buster', jp: 'むしバスター',
      how: 'Reach wave 5 / 10 / 20 in Invaders', howJp: 'インベーダーズで ウェーブ 5・10・20まで いこう',
      rule: function (ctx) { return ladder(ctx.arcade.wave, [5, 10, 20]); } },
    { id: 'arcade:blocks', group: 'arcade', img: 'medal-arcade-blocks.webp', en: 'Block Builder', jp: 'ブロック めいじん',
      how: 'Clear 50 / 200 / 500 / 1000 lines in Blocks', howJp: 'ブロックで ぜんぶで 50・200・500・1000れつ けそう',
      rule: function (ctx) { return ladder(ctx.arcade.lines, [50, 200, 500, 1000]); } },
    { id: 'arcade:feed', group: 'arcade', img: 'medal-arcade-feed.webp', en: 'Candy Chef', jp: 'キャンディ シェフ',
      how: 'Clear 6 / 15 / 30 levels in Feed Booha', howJp: 'キャンディを あげようで 6・15・30レベル クリア',
      rule: function (ctx) { return ladder(ctx.arcade.candy, [6, 15, 30]); } },
    { id: 'arcade:destruction', group: 'arcade', img: 'medal-arcade-destruction.webp', en: 'Wrecking Booha', jp: 'ドッカン ブーハー',
      how: 'Collect 10 / 45 / 90 stars in Destruction', howJp: 'デストラクションで ★を 10・45・90こ あつめよう',
      rule: function (ctx) { return ladder(ctx.arcade.stars, [10, 45, 90]); } },
    { id: 'arcade:dash', group: 'arcade', img: 'medal-arcade-dash.webp', en: 'Night Runner', jp: 'よるの ランナー',
      how: 'Score 5,000 / 25,000 / 75,000 in Dash', howJp: 'ダッシュで 5000・25000・75000てん とろう',
      rule: function (ctx) { return ladder(ctx.arcade.dash, [5000, 25000, 75000]); } },
    { id: 'arcade:akiya', group: 'arcade', img: 'medal-arcade-akiya.webp', en: 'Charm Collector', jp: 'おまもり コレクター',
      how: 'Bring 1 / 6 / 12 different charms out of the Akiya', howJp: 'あきやから ちがう おまもりを 1・6・12こ もちかえろう',
      rule: function (ctx) { return ladder(ctx.arcade.charms, [1, 6, 12]); } },

    // SECRET — hidden until earned (they need other curricula)
    { id: 'three_courses', group: 'secret', secret: true, img: 'medal-curriculum.webp', en: 'Three Courses', jp: 'みっつの コース',
      how: 'Clear a game in all 3 curricula', howJp: '3つの コースで ゲームを クリア',
      rule: function (ctx) { return { on: CURRS.every(ctx.completedIn) }; } },
    { id: 'other_champions', group: 'secret', secret: true, multi: true },
    { id: 'all_complete', group: 'secret', secret: true, img: 'medal-booha-master.webp', en: 'Booha Master!', jp: 'ブーハ マスター',
      how: 'Clear all 27 games', howJp: '27ゲーム ぜんぶ クリア', rule: unlock('all_complete') },
  ];

  function val(v, ctx) { return typeof v === 'function' ? v(ctx) : v; }

  /* evaluate(curr) → { groups: [{ id, en, jp, items: [...] }], earned, shown } */
  function evaluate(curr) {
    var ctx = context(curr);
    var items = [];
    DEFS.forEach(function (d) {
      if (d.onlyIf && !d.onlyIf(ctx)) return;
      if (d.multi) {
        // The other curricula's Champions: secret, shown only once earned.
        CURRS.filter(function (c) { return c !== ctx.curr; }).forEach(function (c) {
          if (!ctx.isUnlocked(c + ':all_complete')) return;
          items.push({ id: c + ':all_complete', group: 'secret', secret: true, on: true,
            img: 'medal-' + c + '-champion.webp', en: CURR_NAME[c] + ' Champion!', jp: CHAMP_JP[c] + ' チャンピオン',
            how: 'Clear all 9 games', howJp: '9ゲーム ぜんぶ クリア' });
        });
        return;
      }
      var r = d.rule(ctx) || {};
      if (d.secret && !r.on) return;
      var tier = r.tier || 0;
      var tn = Array.isArray(d.tierNames) ? d.tierNames[Math.max(1, Math.min(tier, d.tierNames.length)) - 1] : null;
      items.push({
        id: d.id, group: d.group, secret: !!d.secret, on: !!r.on,
        img: val(d.img, ctx), en: tn ? tn[0] : val(d.en, ctx), jp: tn ? tn[1] : val(d.jp, ctx), how: d.how, howJp: d.howJp,
        n: r.n, of: r.of, dots: r.dots || null,
        tier: tier, tiers: r.tiers || 0, tierName: tier ? TIER_NAMES[Math.min(tier, TIER_NAMES.length) - 1] : '', steps: r.steps || null,
        maxed: !!(r.tiers && tier >= r.tiers),
      });
    });
    var groups = GROUPS.map(function (g) {
      return { id: g.id, en: g.en, jp: g.jp, items: items.filter(function (i) { return i.group === g.id; }) };
    }).filter(function (g) { return g.items.length; });
    return { groups: groups, earned: items.filter(function (i) { return i.on; }).length, shown: items.length, items: items };
  }

  /* World Traveler: adventure-core calls this once a world page has booted. */
  // A teacher dev session (the world switch, or a console dev tool used in
  // this tab) can open worlds a student has not earned. Visits made then are
  // never recorded, so testing can never hand out World Traveler progress.
  function devSessionActive() {
    try {
      return sessionStorage.getItem('booha_dev_worlds') === '1'
        || sessionStorage.getItem('booha_dev_session') === '1';
    } catch (_) { return false; }
  }

  function recordWorldVisit(world) {
    if (WORLDS.indexOf(world) < 0) return false;
    if (devSessionActive()) return false;
    try {
      var S = window.BoohaAdventure && BoohaAdventure.save;
      if (!S || !S.load || !S.patchDeep) return false;
      var meta = (S.load() || {}).meta || {};
      if (meta.worldsVisited && meta.worldsVisited[world]) return false;
      var p = {}; p[world] = Date.now();
      S.patchDeep('meta', 'worldsVisited', p);
      return true;
    } catch (_) { return false; }
  }

  return { evaluate: evaluate, arcadeRecords: arcadeRecords, recordWorldVisit: recordWorldVisit, GROUPS: GROUPS, DEFS: DEFS, WORLDS: WORLDS, LANES: LANES };
})();
