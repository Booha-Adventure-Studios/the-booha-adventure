
// ============================================================
//  Booha Adventure — Service Worker - I blast the pages/assets/decks in current_cache
//  sw.js
// ============================================================

const CURRENT_CACHES = {
  // Blitz Records redesign adds the scene-backed records popup and collection
  // language to the cached index shell.
  // Muenba Pass C/D profile pass: ship the clarified hunt status and
  // invalidate the cache-first profile/runtime files together.
  // Profile consolidation Pass 1: ship the canonical progress page and its
  // moved progress renderer to returning players.
  // Grimmerglen Pass 2 changes the lifetime-counter profile markup.
  // Hub default-curriculum and Batty Maze-render pass (2026-09-18):
  // invalidate the precached shells for returning iPads.
  // Halloween Booha rotation pass (2026-09-21): invalidate maze.html so
  // scheduled Batty/Mummington popups reach returning clients.
  // Booha spelling consistency pass (2026-10-08): refresh the precached
  // shells after standardizing the Japanese name to ブーハー.
  // Adventure Log game view (2026-10-21): companion hero, weekly trail,
  // lantern Daily Check, collection, travelers, and medal shelf on profile.html;
  // traveler records on karasuki.html and muenba.html.
  // Weekly medals pass (2026-10-21): medal/level-up popups on index, maze,
  // and game results; new profile header, weekly shelf, and record book.
  // Weekly-medal popup deduplication and all-perfect Blitz rule fix.
  // Utsuroba archive redesign, gated Utsuroba portal, teacher dev switch,
  // and Adventure closet/heart fixes (2026-10-21).
  // Muenba field-kit profile, weekly orb jar, and case keyword help (2026-10-21).
  // Grimmerglen scrapbook profile, tree portal icon, maze-order trail (2026-10-22).
  // Games Pass 1 (2026-10-22): game.html loads the shared js/booha-sfx.js
  // sound engine so ding/fart unlock reliably on iPad.
  // Games Pass 2 (2026-10-22): game.html loads js/game-motion.js (shared
  // reduced-motion / low-power tier); game.css motion rules changed.
  // Games Pass 3 (2026-10-22): shared score card (js/game-scorecard.js,
  // game.css .bsc-*) replaces the nine engine results panels.
  // Games Pass 4 (2026-10-22): combo / sharp / points / crown tracker in
  // game-utils, weekly gamePoints/gameCrowns in the save, LEGEND tier.
  // Games Pass 5 (2026-10-22): the three games-index.html menus become thin
  // shells over js/menu-core.js + theme/menu.css; FIRST SCORE label.
  // Games Pass 6 (2026-10-22): extra games outside the nine (game-registry
  // EXTRA_GAMES, "{curriculum}-extra:" save ids) and Booha Bites.
  // Games Pass 7 (2026-10-22): Echo (hear it, type it) as a second extra;
  // extras skipped by aggregates and the nine-game week average.
  // Games Pass 8 (2026-10-22): Week Boss extra (opens after all nine are
  // played this week), week crown on the menu tree; Echo audio/hira fixes.
  // Games Pass 8b (2026-10-22): forest menu art, missing-deck retry screen,
  // practice-week boss message, "Does it match the Japanese?" prompt.
  // Games Pass 9 (2026-10-22): combo celebration (banner, chime, sparks,
  // ×3 gold edge, combo-break crack) in game-utils createRun + game.css.
  // Games Pass 10 (2026-10-22): v2 colour layers (theme/game-skin.css),
  // forest world backdrop, lane chip; Words lane on playing cards.
  // Games Pass 11 (2026-10-22): Sentences lane on notebook paper; Sentence
  // Speed start screen fixed (unclosed results wrapper hid it since Pass 3).
  // Menu forest backgrounds re-encoded to stay under the deployed image budget.
  // Fixes pass (2026-10-22): selected-card glow, Spell the Word keeps words
  // together, synth ding/fart (no recordings), Blitz → skin path rerouted,
  // rank-coin flicker.
  // Games Pass 12 (2026-10-22): Listen lane on the v2 skin: violet sound
  // stage with rippling rings while a clip plays; answers with ✓ / ✗.
  // Games Pass 13 (2026-10-22): Booha Bites, Echo and Week Boss on the v2
  // skin (rose Extra lane); lane chip below the combo counter on phones.
  // Open-issues pass (2026-10-22): old results panels and tier tables
  // removed from the nine engines; Pre-Boo Listen games start in hiragana.
  // Listen fix (2026-10-22): the previous clip is stopped on every new
  // question and can no longer play over it.
  // Week Boss arena (2026-10-22): moving boss, entrance, hits, attacks with
  // taunts, anger phases, KO, synth boss sounds; Japanese instructions.
  // Trophy Case pass (2026-10-22): grouped, data-driven permanent trophies
  // (js/core/trophy-case.js), tier rings, progress, secret trophies, and
  // first-visit world recording for World Traveler.
  // Adventure Tokens + Extra Arcade (2026-10-22): round tokens, profile
  // launch panel for Booha Bites / Echo / Week Boss; world pages load
  // trophy-case.js for the first-visit record.
  // Bonus Games (2026-10-22): the profile's extra-games panel becomes record
  // cards (BONUS stars, done / not yet, best, times played); no launch links.
  // Naming pass: the 9-game ★★ unlock reads "Arcade" in the game menu and
  // the arcade shelf; "Bonus Games" means only the three extra games.
  // Rainbow Pass A (2026-10-22): js/game-utils.js silently records each
  // run's pace (first response vs par) into recentRun for calibration.
  // Rainbow Pass B (2026-10-22): ready-pace runs turn stars rainbow on the
  // score card, menu tiles and profile; replays pause the pace clock.
  // Rainbow fix: the first-rainbow explanation is per student (read from the
  // synced save, not a device flag); shorter READY PACE chip.
  // Trail fix: nameplates keep labels readable where vertical links pass;
  // vertical +1★ chips sit between the label and the next disc.
  // Ready marker pass: profile shows "N / 9 ready games this week" (from the
  // first rainbow); rainbow emoji removed from the score card and profile.
  // Ready Pass 1 (2026-10-24): lane breakdown, Booha ready reactions, Week
  // Sealed ready line, weekLog.ready history, per-student seen flags.
  // Ready Pass 2 (2026-10-24): Rainbow token tier names, Prism Trail (rainbow
  // links, prism gate at 9/9), best ready week + rainbow weeks.
  // Karasuki Cards Pass 2b: karasuki.html loads games/echo.js and the card
  // registry/logic/encounter scripts (feature flag off until Pass 2c).
  // Karasuki Cards Pass 2b.1: shared card face/back (js/karasuki-card-face.js);
  // map card and introduction now show the card back until the card is won.
  // Karasuki Cards Pass 2c: 10-round challenge + flip reveal
  // (js/karasuki-card-challenge.js); cards switched on for students.
  // Karasuki Cards Pass 3: binder shelf on adventure-profile.html
  // (js/ui/karasuki-binder.js); leaving between rounds no longer costs a restart.
  // Profile art pass: medal/trophy/coin URLs carry js/core/profile-art.js's
  // ART_REV; profile pages load js/core/sw-register.js.
  // Karasuki Cards 4a/4b: cinematic reveal sounds (js/utsu-sfx.js) and the
  // binder flip; adventure-profile.html now loads js/utsu-sfx.js.
  // Christmas Pass 1 "First Snow": Grubb greeting + frost on index.html,
  // snowflake visitors and light snowfall in maze.html.
  // Christmas Pass 2 "Lights On": December string lights on index.html,
  // ornament visitors and gold trail sparks in maze.html.
  // Christmas Pass 3: Grubb countdown, Dec 26 / Jan 1 phases with gold
  // winter lights on index.html, and the maze frost border.
  // Grimmerglen Pass G1: shared on-screen keyboard js/booha-keys.js;
  // karasuki.html loads it before the card challenge.
  // Grimmerglen Pass G2: grimmerglen.html loads js/booha-keys.js; Marietta's
  // typing uses the on-screen keyboard instead of the iPad keyboard.
  // Echo Pass E1: game.html loads js/booha-keys.js; Echo types on the
  // on-screen keyboard instead of the iPad keyboard.
  // Hub Pass 1: the Daily Check stamp refreshes when the Tokyo date changes.
  // Hub Pass 2: index.html loads js/core/visit-days.js and records weekly visits.
  // Hub Pass 3: the hub title's string lights become the weekly ornament banner.
  // Hub Pass 3b: quieter ornament banner (smaller art, softer glow, masked December tint).
  // Hub Pass 4: layout A (full-width week card, corner week doors) and the notebook Homework button.
  // Hub: twelve months of ornament art (r2, 192×288) with per-art loop/glow data; December glass tint removed.
  // Hub Pass 6: phone layouts (slim doors upright; two-column hub sideways).
  // Pass 8: Blitz → Maze path (hub new-friend cue) and the Christmas-coloured Maze reveal.
  // Pass 1 seasonal unlock cleanup (2026-11-15): replace legacy Batty-only
  // popup selectors with neutral seasonal unlock names in the cached Maze shell.
  // Pass 9: hub homework ticks move into the student save (weekly.homework).
  // Pass 10: quiet homework count badge replaces NEW on the notebook button.
  // Pass 11a: homework.html loads the save stack; shared js/core/homework-store.js (week-keyed known).
  // Pass 11: hub liveliness levels (glow, fireflies, seasonal drift).
  // Pass 12: weekly postcards (Trophy Case) — profile.html loads postcards + art helpers.
  // Pass 12b: postcard catch-up at load, liveliness on date change, 5-DAY WEEK stamp.
  // Pass 13: Blitz centerpiece on the hub strand (bow art, rays).
  // Two tracks: Maze and Blitz as parallel lanes (profile.html trail), Blitz
  // as an optional warm-up at the Maze entrance (maze.html).
  // Daily Check opening: pending / done / skipped / failed states, confirmed
  // Skip today, hub reminder, Adventure Log event marks (index + profile).
  // Labels pass: one Daily Check streak label on the opening stamp (index).
  // Step 5: Adventure Log summary card under the companion (profile.html).
  // Step 5 fixes: daily-check.js before profile-game.js; Maze/Blitz choice.
  // Summary buttons: accessible names, 44px choice buttons (profile.html).
  // Snap rename: mister_happys_snap_test.html -> mister_happys_snap.html;
  // the old path stays as a tiny redirect page during the transition.
  // Shared-iPad storage pass: booha_blocks.html no longer carries a name
  // between students; refresh the precached page shell for returning iPads.
  // Legacy key retirement: booha_blocks.html removes the old shared name key.
  // Local-record labels: Liar Machine and Snap say their records live on this iPad.
  // Shared AUDIO_ROOT: index/profile/game/study-deck/juku load js/core/media-config.js.
  // Maze production-surface pass: remove the client-side password and debug UI.
  // Player polish 1: maze warm-up greeting spacing, one typeface, Japanese line breaks.
  // Daily Check reminders: maze + games boards load daily-check.js and the reminder.
  // Blitz 3/3: maze skips the warm-up and plays the flyover muted; card shows once filled in.
  // Weekly intros: index, maze, karasuki and utsuroba load js/core/intro-videos.js.
  // Maze arrival: maze loads js/core/maze-arrival.js (earned weekly path, no muted flyover).
  // Maze guide: later earned visits wait for a tap on the flying weekly guide (music in the tap).
  // Maze guide: this week's companion comes first; wording renamed to the guide path.
  // Oddities cabinet: adventure-profile.html now displays the data-driven
  // forgotten-things collection without precaching its lazy-loaded art.
  // Oddities earning pass: hub, Maze, and Adventure Log load the draw logic
  // so completion events can be recorded on the page where they happen.
  // Oddity placement: Karasuki now places earned finds in stable room spots
  // and loads the collectible system before the world script.
  // Oddity fixes: every page re-checks draws on load, the curriculum game
  // boards load the draw logic, and the earn toast keeps the find a mystery.
  // Oddity fixes part 2: adventure-profile.html cabinet shows owned finds
  // only (special shelf hidden until earned, ×2 duplicates).
  // Oddities in Japanese: bilingual cabinet cards with a tap-to-open secret
  // line on adventure-profile.html; bilingual pickup line in Karasuki.
  // Dead code pass: removed empty placeholders and unused data/CSS that no
  // page loads or precaches, so no cache version bump is needed.
  // App text pass: manifest.json description updated. It only shows in
  // install prompts, so the decks cache is not bumped (that would re-download
  // every lesson deck for one line of text).
  // Pass 1 (file size): index, profile and maze move their big inline CSS
  // into theme/hub.css, theme/hub-panels.css, theme/profile.css and
  // theme/maze.css. CSS is now network-first (like JavaScript), so style
  // edits reach iPads with the page; the new files are precached for offline.
  // Japan winter follow-up: the Maze arrival card words a repeat week as a return.
  // Spelling: カラスキ → カラスキー (long ki) on world, profile and arcade pages.
  // Daily Check: a skip followed by the check leaves no mark; real skips get a red dot.
  // Vowel Pop (extra game): menu row, profile pairs.
  // Vowel Pop phone fit: profile boss card no longer overflows a phone.
  // Don't Talk to Poopika (extra game): menu line, profile icon.
  // Poopika rework: menu line "Don't look too long!".
  // Oddities: close-up view and Ambrose in the profile cabinet.
  // Booha is angry: game.html loads js/game-angry.js.
  // Juku practice runs: juku.html gains the practice menu, board and results styles.
  // Juku Pass 2: check-in card, not-recorded banner, teacher tools and rehearsal bar styles.
  // Juku Pass 3: fresh guest panel styles in teacher tools.
  // Juku Pass 2b: juku.html loads the rehearsal autopilot.
  // Juku Pass 4: juku.html loads the shared sound engine and the juku sound set.
  // Juku Pass 5: ghost games preview in teacher tools.
  // Juku Pass 5b: test-screen look (phase hosts, chunky tiles, lettered choices, dots, stamp).
  // Juku Pass 6: juku.html loads the results reveal.
  // Juku Pass 7: profile weekly report styles (theme/profile.css).
  // Juku review fixes 4: space key, teacher-detail fold and approval button styles in juku.html.
  // Juku polish: rehearsal bar wraps on phones, room under the not-recorded pill, bigger cards on tablets.
  // Juku Noir: juku.html loads the Noir fonts and theme/juku-noir.css.
  // Muenba songs: muenba.html adds js/core/media-config.js, js/muenba-stories.js, js/muenba-catch-sound.js
  // js/muenba-catch.js (catching a ghost by listening), js/muenba-nuppi.js, js/muenba-hunt.js, js/muenba-show.js and js/muenba-walk.js; network-first like the page. No bump.
  // Muenba rhythm rounds: muenba.html loads js/muenba-rhythm.js (songs, music and clock) in place of
  // js/muenba-rhythm-bgm.js; network-first like the page. No bump.
  // World exits: world and world-profile pages load js/core/world-return.js (Back to <world>).
  // Snap input pass: touch-down snaps, answer lock, toast no longer blocks taps.
  // Snap pass 1: carnival menu, setup, how-to and records screens.
  // Snap pass 2: game screen (host bottom, villain top, bulbs, badges, SAME/DIFFERENT).
  // Snap pass 3: loud, funny code-made sounds; Happy House music under the menus.
  // Snap pass 4: iris transitions, results screen, records name the opponent (Happy House trophy too).
  // Liar Machine pass 1: Smash the Liar Machine rules, one hand-off, ghost race.
  // Liar Machine pass 2: carnival menu, setup, how-to and records; old styles removed.
  // Liar Machine pass 3: game screen, the kick (smoke, fairy-light orbs, sparks), faces, stamps.
  // Liar Machine pass 4: loud, funny code-made sounds; Happy House music.
  // Liar Machine pass 5: carnival hand-off and results, iris transitions.
  // Duel games review fixes: valid translations never decoys, one load at a time, keyboard activation.
  // Tug-o-War pass 2: tug_o_war.html (menu, setup, how-to, records); Happy House cabinet opens it.
  // Tug-o-War pass 3: the duel screen.
  // Tug-o-War pass 4: js/tug-sfx.js sound kit.
  // Tug-o-War pass 5: Spelling Bee tiebreak, results screen, Happy House records.
  // Tug-o-War review fixes: CPU side locked, tiebreak timing, cancelled loads, week cards, keyboard cabinet.
  // Duel games: Liar Machine and Snap Test use this week's cards; all three cabinets work by keyboard.
  // Millersburg pass 1: maze courthouse entrance (maze.html, theme/maze.css), millersburg.html placeholder.
  // Millersburg: courthouse moved to (793,292), door popup scene; question generator and month banks.
  // Millersburg pass 3: gray-box town, 10-question encounter, horde fight (millersburg.html, theme/millersburg.css).
  // Millersburg testing hold: courthouse shows "Coming soon" to students; console DEV unlock.
  // Millersburg pass 4: rooms, encounter and fight art, October welcome, sounds, save section.
  // Millersburg music: assets/audio/millersburg-music.mp3 on first tap, lowered under voice clips.
  // Millersburg pass 5: brighter, livelier listening test (js/millersburg-quiz-fx.js), music off during it.
  // Millersburg pass 6: October walks the rooms (js/millersburg-walker.js); exits and scarecrows by touch.
  // Millersburg pass 7: October fights; Booha meter and summon in the student's skin (js/millersburg-fight.js).
  // Millersburg: October's new welcome greeting (millersburg.html).
  // Millersburg release: courthouse door opens for students; welcome uses かかし.
  // Talk Time pass 1: entry button under Daily Check (theme/hub.css), js/talk-time.js drawer screen.
  // Talk Time pass 2: building steps (main, details, feeling) and the notebook page (js/talk-time.js).
  // Talk Time pass 3: saved news and practice days on the device (js/core/talk-time-store.js),
  // brain record in the drawer, positive profile line (js/ui/talk-time-profile.js, theme/profile.css).
  // Talk Time: details hold at most one shared time and one shared company line.
  // Talk Time pass 4: Japanese meanings, coaching, follow-up question and ask-back (js/talk-time.js, news.json).
  // Talk Time: step tips fold behind ヒント ? on compact phones.
  // Talk Time: headings readable over the lamp glow.
  // Talk Time redesign pass 3: tips behind ヒント (popup), shorter main-step tip (news.json).
  // Millersburg audio pass 1: one audio queue (js/millersburg-audio.js); only a question's own clips unlock its answers.
  // Talk Time: slips six at a time (ほかの文 / More lines), room for twelve groups (four across on wide landscape).
  // Seasonal rooms pass 1: karasuki.html loads js/core/seasonal-backgrounds.js; Karasuki picks seasonal room art by date.
  // Seasonal pages pass 3b: index.html, maze.html and homework.html load the seasonal page backgrounds.
  // Millersburg courthouse atmosphere: maze.html passes its motion settings to the entrances.
  // Seasonal Daily Check everywhere: profile.html and millersburg.html load the seasonal page backgrounds; the hub re-applies them on date change.
  // Intro player pass C: index.html plays the hub intro with js/core/intro-player.js.
  // Intro player pass D: maze.html plays the Maze and Karasuki intros with the player.
  // Intro player pass E: karasuki.html, utsuroba.html and maze.html play the portal,
  // Grimmerglen, Akiya and Millersburg intros.
  // Intro player final pass: index.html and maze.html drop the intro videos and the
  // rotate prompt; the hub, Maze and Karasuki tree open directly without the player.
  // Maze Back fix: a cached return clears the world-entrance travel lock.
  // Intro calendar: seasonal intro pictures move to the per-look seasonal caches (sw.js);
  // default intro pictures and audio stay in the asset cache. No bump.
  // Millersburg room loading: millersburg.html adds js/millersburg-room-loading.js and the
  // loading line; pages are network-first and an old cached shell keeps the plain fade.
  // Wanderer pose sizes: karasuki.html adds js/karasuki-wanderer-poses.js (map spots,
  // poses, sizes); pages are network-first and an old cached shell keeps the usual spots.
  // Wanderer reveal: karasuki.html adds js/karasuki-wanderer-draw.js (halo, sprite, glitter,
  // reveal); network-first like the page, so they arrive together. No bump.
  // Daily Check deal: any three finished checks cover the week's 15 cards; ▶ rests between
  // plays; same-Japanese choices never appear together (js/daily-check.js).
  // Daily Check listening: two quiz questions are hear it, pick the Japanese; a check opened
  // last week is saved under the day it was opened (js/daily-check.js).
  // Talk Time House step 1 (held for testing): talk-time-house.html and its popup on the maze
  // (theme/maze.css).
  // Talk Time House step 2 (still held for testing): the kitchen's talking task.
  // Talk Time House opens: all five rooms, its seasonal picture on the maze; the Talk Time
  // button leaves the first screen (index.html, theme/hub.css) for the attic. The gramophone
  // is a real button for keyboards and screen readers.
  // Talk Time House ending: the show and the mailbox on the maze (maze.html, theme/maze.css).
  // Talk Time House redesign: one, two, then three lines in each room; the attic opens last and
  // builds their own news in the house's own look; guessing gets them thrown out.
  // Booha Invaders pass 13: booha_invaders.html adds js/invaders-art.js (trimmed sprites, candy
  // shapes); network-first like the page, so they arrive together. No bump.
  // Booha Invaders pass 14: adds js/invaders-boo.js and the new Dotty, Booha and candy art
  // (new filenames, cached on first use). No bump.
  // Booha Invaders pass 15: adds js/invaders-sound.js and js/invaders-march.js; the waves no
  // longer download invaders-bgm.mp3. No bump.
  // Booha Invaders pass 16: Mirror Hall; adds js/invaders-rooms.js, js/invaders-bugs.js and
  // js/invaders-poopika.js. No bump.
  // Booha Invaders pass 17: Lights Out, Upside Down, Giant Booha, King Dotty and the ending; adds
  // js/invaders-dark.js, -flip.js, -king.js, -giant.js and -ending.js. No bump.
  // Booha Invaders pass 18: a Dotty for each room, all music made in code (js/invaders-songs.js)
  // and an outro on the intro player; the recorded music and end video are gone. No bump.
  // Booha Invaders pass 19: adds js/invaders-pop.js (all popup words) and two fonts in
  // assets/fonts/ (cached on first use). No bump.
  // Booha Invaders pass 20: new start screen and How to Play (js/invaders-menu.js); sound that
  // rebuilds itself if it dies. No bump.
  // Booha Invaders pass 21: new energy and boss bars, Pause, Game Over and win screen
  // (js/invaders-hud.js). No bump.
  // Booha Destruction pass 1: round records survive NEXT, START OVER asks first, shorter
  // waits, Ultimate and Nightmare fixed (js/destruction_1.js). No bump.
  // Booha Destruction pass 2: sound, music and pop words in code (js/destruction-sound.js,
  // -songs.js, -music.js, -pop.js); its MP3s are gone. No bump.
  // Booha Destruction pass 3: new menus, thirty levels and saves (js/destruction-cards.js,
  // -rooms.js, -save.js, theme/destruction.css). No bump.
  // Booha Destruction pass 4: tap tricks and exits for five ghosts (js/destruction-tricks.js). No bump.
  // Booha Destruction pass 5: tap tricks and exits for the other five. No bump.
  // Booha Destruction pass 6: six kinds of block (js/destruction-blocks.js) and new
  // towers for rooms 1 and 2 (js/destruction-towers.js). No bump.
  // Booha Destruction pass 7: new towers for rooms 3 to 5 and an ending; the old
  // js/destruction_levels_1.js is gone. No bump.
  // Arcade menus pass 1: the shared look (theme/arcade-menu.css, js/arcade-menu.js) and Booha
  // Dash's new start, Pause, game over and How to Play (booha-dash/dash-menu.js). No bump.
  // Arcade menus pass 2: Booha Blocks' new screens (js/blocks-menu.js), without Google Fonts.
  // Its name scoreboard is gone.
  // Drifter voices pass 1: utsuroba.html and karasuki.html load the voice files
  // (js/utsuroba-voice.js, js/utsuroba-voice-lines.js) and Talk Time House's tap
  // rules; Karasuki clues follow the quest's reading level (js/karasuki.js).
  // Pass 2: spoken conversations with a large Drifter (js/utsuroba-conversation.js).
  // Drifter voices pass 3: karasuki.html loads the conversation scene and
  // js/karasuki-clue.js for voiced memory clues.
  // Drifter voices pass 4: utsuroba.html loads js/utsuroba-return.js, the memory return.
  // Drifter voices pass 5: the voiced Memory Garden and restored Drifters
  // (js/utsuroba-garden.js, js/utsuroba-restored.js), and a gate that can be reached.
  // Memories start fresh every week and are counted for life (utsuroba-profile.html).
  // Akiya: the Utsuroba door and the arcade open akiya.html.
  // Arcade menus last pass: Feed, Destruction and Invaders use the shared look; Invaders' save
  // panel is gone from its page. No bump.
  // Forest Hub: theme/hub-forest.css joins the page cache. Its globes and lettering are
  // cached on first use.
  // Forest first screen: theme/index-start.css joins the page cache.
  // Homework notebook: index.html and theme/hub-panels.css must arrive together.
  // Daily Test: js/daily-test.js, js/daily-check.js, theme/index-start.css, theme/profile.css.
  // Daily Test: persist the final answer immediately, contain dialog focus, record missed cards.
  // Practice weeks: game.html adds js/core/practice-week.js; maze.html and theme/maze.css fix
  // week names, taps and the phone card. All network-first, so they arrive together. No bump.
  // Maze week card: js/maze-week-card.js and theme/maze-week-card.css join the page cache.
  // New Maze: js/maze-camera.js, js/maze-light.js, js/maze-life.js and theme/maze-scene.css
  // join the page cache; its pictures (new filenames) are cached on first use.
  // Maze music and sounds: js/maze-music.js joins the page cache.
  // Safari audio file fallback for Hub and Daily Check, and Maze return fixes.
  // Maze: recover authorized music when returning from a board or world.
  // Wanderer text: karasuki.html adds js/karasuki-wanderer-text.js (stories, spots, furigana
  // moved out of js/karasuki.js); network-first like the page, so they arrive together. No bump.
  // Karasuki turn-your-device screen: karasuki.html adds js/karasuki-turn.js; network-first
  // like the page, so they arrive together. No bump.
  // Karasuki nine steps: karasuki.html adds js/karasuki-steps.js, js/karasuki-watchers.js and
  // js/karasuki-woke.js; network-first like the page, so they arrive together. No bump.
  // Karasuki doors: karasuki.html adds js/karasuki-doors.js; network-first
  // like the page, so they arrive together. No bump.
  // Leaving a world: karasuki, utsuroba, muenba and grimmerglen.html add js/ui/world-leave.js, and
  // utsuroba.html js/utsuroba-echoes.js; network-first like the pages. No bump.
  // Waiting and turn-your-phone screens: js/token.js loads js/ui/world-screens.js, and the pages that ask
  // for a turn add it themselves; network-first like the pages. No bump.
  // The guide in the English games: game.html and the three games-index.html add js/core/booha-skins.js
  // and js/ui/guide.js and js/ui/worlds-open.js; network-first like the pages. No bump.
  // Karasuki music: karasuki.html adds js/booha-band.js (the player) and js/karasuki-music.js
  // (the waltz, in place of karasuki-music.mp3); network-first like the page. No bump.
  // Karasuki air: karasuki.html adds js/karasuki-air.js (what falls); network-first like the page. No bump.
  // Karasuki meetings: karasuki.html adds js/karasuki-meet.js; network-first like the page. No bump.
  // Karasuki walking Wanderers: karasuki.html adds js/karasuki-wanderer-moves.js; the same. No bump.
  // Karasuki visitors up close: karasuki.html adds js/karasuki-visitors.js; the same. No bump.
  // Muenba music: muenba.html adds js/booha-band.js and js/muenba-music.js (the band, in place of its
  // mp3 files); network-first like the page. No bump.
  // Utsuroba music: utsuroba.html adds js/booha-band.js and js/utsuroba-music.js (in place of its
  // mp3 file); network-first like the page. No bump.
  // Grimmerglen daydreams: grimmerglen.html adds js/core/media-config.js, js/grimmerglen-stories.js, js/grimmerglen-sound.js
  // (music in code, in place of two mp3 files), js/grimmerglen-acts.js, js/grimmerglen-tasks.js, js/grimmerglen-maker.js, js/grimmerglen-daydream.js and theme/grimmerglen-daydream.css; network-first like the page. No bump.
  // Week rules: js/core/week-rules.js joins every page that asks what is open; network-first like the pages. No bump.
  // Seasonal waiting and rotation screens use the shared intro artwork.
  pages:  'booha-pages-2026-658',
  // JavaScript is served network-first with a cached fallback (see fetch
  // routing below), so connected pages pick up current scripts promptly.
  // Profile consolidation Pass 1: profile-progress.js is a new cache-first
  // asset, so invalidate the previous script bundle.
  // Connected-doors pass: bumped for js/karasuki.js's UTSUROBA_LOCKED_COPY
  // wording fix. Bump this string on every future /js/-touching fix, not
  // just this one.
  // Wanderer furigana pass (js/karasuki.js), bumped per batch since each
  // lands as its own commit and prior bumps keep shipping to origin/main
  // before the next batch is ready: -351 (Pass 1+2), -352 (Pass 3), -353
  // (committed before Pass 4 landed) — this bump is for Pass 4, the final
  // batch (all 36 wanderers now covered).
  // Wanderer collection profile renderer (Pass 4).
  // Profile Pass 1: remove floating world doors and ship the shared SVG icon set.
  // Shared index assets are now used by all migrated pages; invalidate the
  // prior PNG-serving asset cache after the 22F WebP migration.
  // Karasuki 24A/24B/24C/24D: room, wanderer, and Observer artwork now use
  // genuine transparent WebP assets without duplicate Observer copies.
  // Karasuki 24E also migrates its shared popup/profile artwork.
  // Karasuki 24F gives first-time Wanderer discoveries a gold sparkle state.
  // Utsuroba 25A converts its 15 room backgrounds to genuine WebP.
  // Utsuroba 25B converts its 12 transparent drifter sprites to lossless WebP.
  // Utsuroba 25C defers drifter and dance artwork requests until needed.
  // Utsuroba 25D converts its three transparent dance poses to lossless WebP.
  // Muenba 26A converts its 15 room backgrounds to genuine WebP.
  // Muenba 26B converts its seven transparent ghost sprites to lossless WebP.
  // Muenba 26C converts its remaining transparent support art to lossless WebP.
  // Muenba 26D fixes and defers the shared WebP dance art until celebration.
  // Muenba 26F adds longer textured procedural danger voices to the shared SFX script.
  // Destruction goofy-SFX pass rebuilds js/destruction_1.js's procedural material
  // sounds and drops the pull/launch/wood/stone/soft mp3s from preload.
  // Karasuki popup pass: js/karasuki.js drops "I'm back in Karasuki", fixes the
  // mobile celebration-card overlap in js/utsu-card.js, and wires bespoke
  // nuppiOpen()/observerOpen() cues (js/utsu-sfx.js) into the Nuppi/Observer popups.
  // Destruction goofy-SFX v2: louder across the board, more differentiated
  // per-material character, and the pull sound rebuilt from a stuck-prone
  // held drone into short self-terminating creak pulses.
  // Muenba 27A adds state-aware phone orientation handling to js/muenba.js.
  // Muenba 27B keeps popup focus and layout cycles anchored at the first line.
  // Muenba 27D gives the active rhythm stage an explicit portrait surface.
  // Muenba 27E requests landscape again before exploration resumes.
  // Muenba 27G aligns phone orientation and popup height with visualViewport.
  // Muenba scream asset pass right-sizes six mono MP3 one-shots for the
  // upcoming shared sample-loader pass.
  // Pass 4 defers Karasuki, Utsuroba, and Happy House long-form music until
  // playback. No asset-cache purge is needed: Pass 3's network-first script
  // route fetches the updated loaders online while preserving offline copies.
  // Room-transition readiness and weekly ECHOES fixes continue to use that
  // network-first JavaScript route; retain the cache for offline fallback.
  // Blitz engine audit: shared and standalone speed games now require a
  // flawless 15-card run; network-first JavaScript delivers that contract.
  // Muenba 28A adds the shared decoded sample-loader and pitch variation API.
  // Muenba 28B adds staggered authored scream playback, decay, and danger-state cleanup.
  // Muenba 28C primes all authored clips after the first gesture and avoids immediate repeats.
  // Muenba 28D re-arms every carrying-energy hostile chase after Hide.
  // Muenba 28E removes the retired procedural scream generator from the shared bundle.
  // Muenba 28F pauses authored danger screams while the page is backgrounded.
  // Muenba 28G completes the popup/hunt UI sound pass: direct controls now
  // Muenba 29A/B restores profile-link clicks and gates Muenba room_01 until
  // the weekly hunt is explicitly accepted.
  // Muenba Pass A2 compacts the profile ghost cards and keeps memory status
  // focused on the currently selected reading mode.
  // use the central button cue and Nuppi opens use the bespoke Nuppi cue.
  // Destruction goofy-SFX v3: modal-synthesis rewrite of the pull/creak,
  // block hit/break, and bounce sounds (static-partial materials vs.
  // pitch-bending gesture sounds), based on a reference implementation
  // the user supplied.
  // Destruction goofy-SFX v4: snappier slingshot release, more-bodied
  // stone, a slightly slower block-impact cadence, a live rolling/
  // sliding friction loop, staggered tower-collapse landing impacts,
  // and nine distinct per-power death-explosion sounds.
  // Destruction goofy-SFX v5: normalized hit-sound loudness across all
  // four materials, opened up soft/rubber's muffled lowpass so it's
  // finally audible, louder break/shatter debris on every material,
  // and roughly doubled every death-explosion sound.
  // Destruction real-audio pass: material hit/break/pull/snap/rubble/
  // death sounds are now right-sized recorded MP3 clips instead of
  // WebAudio synthesis; the floor-bounce sound stays procedural.
  // Feed Booha webp + audio right-size pass: 6 booha sprites + candy
  // resized and converted to webp, background recompressed only, the
  // dead double-fetch of the (CSS-only) background image removed from
  // preloadAssets, and the 5 catch/bounce mp3s right-sized.
  // Final passes on the 4 bonus games (2026-08-29): Invaders endscreen
  // video preload=none + uiClick/uiConfirm tones on start/continue/save/
  // exit; Destruction title-screen buttons now play synthPop; Blocks'
  // bgm/danger/gameover audio preload=none, a new WebAudio click system
  // wired into its ~15 previously-silent menu buttons, and its shelf/
  // popup icon (red_block.png) converted to webp.
  // Happy House webp pass (2026-08-29): 6 scene backgrounds + trophy/liar-
  // machine/snap-test/mister-happy PNGs converted to right-sized webp;
  // mister_happy-2.webp re-resized (was never actually downsized before).
  // Battle-games CPU-opponent pass (2026-08-29): The Liar Machine and
  // Mister Happy's Snap Test both gained a solo 1-player mode against a
  // simulated CPU opponent (THE MACHINE / MISTER HAPPY), so a kid without
  // a second player no longer has to pass the device back and forth.
  // Muenba scream volume/taper fix (2026-08-29): authored danger-scream
  // gain raised (headroom the raw samples already had, per ffmpeg
  // volumedetect) and the per-clip fade rewritten to hold full volume for
  // the clip's natural length instead of ramping to near-silence across
  // its entire duration; chase-repeat taper slowed and its floor raised.
  // Weekly occurrence pass (2026-08-31): re-key all weekly consumers by the
  // exact Sunday occurrence so a repeated Week 4 starts locked and empty.
  // Grimmerglen dance/transform pass (2026-08-30): add the six transparent
  // celebration frames, the purple-blue version-1 Booha, and the five-second
  // entry transformation sequence.
  // Grimmerglen room expansion: six new themed forest rooms and calibrated
  // room navigation/Marietta placement.
  // Grimmerglen entry-audio pass: the recorded Booha transformation cue is
  // normalized to compact 44.1 kHz mono 112 kbps MP3 and trimmed to 3 seconds.
  // Weekly rollover pass (2026-08-31): reset each Sunday-started occurrence
  // while preserving the repeated Week 4 content identity.
  // Weekly sync persistence pass (2026-08-31): keep reset weekly buckets and
  // permanent output-world records visible to the cloud-sync emptiness guard.
  // Calendar occurrence-key pass (2026-08-31): preserve Week 4 content while
  // distinguishing a fifth Sunday-started weekly occurrence.
  // Grimmerglen visual polish: room-01 is object-free, room-12 is refreshed,
  // collectibles are smaller, and room-colored vignette leaves are live.
  // Grimmerglen Pass 9A: Marietta's weekly introduction now precedes the
  // quest briefing, with the existing help decision following it.
  // Pass 9B adds the later-week skip action and persists weekly seen/skip
  // state separately from the lifetime first-view marker.
  // Pass 9C makes the explicit help choice the tutorial/navigation gateway.
  // Grimmerglen guide polish: separate the memory hint and use word-level
  // furigana so Japanese readings do not look like duplicate sentences.
  // Grimmerglen Pass 1 adds replay-safe lifetime counters to the shared save
  // layer and world runtime; invalidate the cache-first JavaScript bundle.
  // Muenba Pass 1 repairs target state, Pass 2 clears pins after capture, and
  // Pass 3 pins the card's exact ghost, Pass 4 restores legacy portraits,
  // Pass 5 preserves targets across tier changes, and Pass 6 checks identity.
  // Pass 6 hardens profile rendering/day-record repaint and enforces media
  // budgets; invalidate the cache-first JavaScript bundle.
  // Pass 4 follow-up: Muenba room images/glow canvases are now bounded to
  // the current neighborhood, matching Grimmerglen; invalidate the
  // cache-first JavaScript bundle.
  // Adventure-log Pass 1 adds fail-soft weekly rendering; invalidate the
  // cache-first JavaScript bundle.
  // Pass 2 adds adaptive DPR and visibility-aware Muenba rendering.
  // Grimmerglen Pass 1 mobile target sizing (js/grimmerglen.js).
  // Pass 1: freeze Karasuki during the Grimmerglen popup/exit transition.
  // Pass 2: defer Grimmerglen collectible images until their room needs them.
  // Blitz Pass 1: throttle timer paints and reduce celebration paint pressure.
  // Blitz celebration pass: milestone tiers use the 3/6/9/12/15 ladder and
  // perfect runs reveal their result card after the brief climax; scripts stay
  // network-first with this cached fallback for offline play.
  // Batty Booha photoreal static-sprite refresh (2026-09-18).
  // Halloween six-week skin schedule, dynamic unlock copy, and landing-menu
  // Batty decoration pass (2026-09-23): invalidate cached shells/runtime.
  // Trophy Case pass: nine new medal WebPs and the new trophy stylesheet.
  // Round token art for the nine new tokens and the arcade boss thumbnail.
  // Rainbow Pass B: theme/game.css + theme/menu.css rainbow star styles.
  // Ready Pass 1: score-card Booha line style (theme/game.css).
  // Trophy token refresh: replace the older character/duplicate trophy centers
  // with the shared photorealistic round-token set.
  // Profile art pass: purge in-place-replaced medal art; image misses now
  // fetch with no-store.
  // Christmas pose pass: guide sprites re-encoded in place at 1024 px.
  // Step 4 quiet board: theme/menu.css spotlight + folded extras row.
  // Razzle-dazzle Pass 1: impact kit styles (theme/game.css .bimp-*).
  // Razzle-dazzle Pass 3: Sentence Speed wave styles (theme/game.css .bimp-wave*).
  // Razzle-dazzle Pass 4: listening-game sound-wave arcs (theme/game.css .bimp-arc).
  // Razzle-dazzle Pass 5: built-answer lock-in styles (theme/game.css .bimp-ring.mini, lock/anchor).
  // Razzle-dazzle Pass 6: Tap-game rune styles (theme/game.css .bimp-rune).
  // Palette Pop pass: world palettes (theme/game-skin.css --pal-*) and the
  // poppier combo pill + floating points (theme/game.css .brun-*).
  // Palette Pop pass 2: combo pill contrast (solid hot colours, sweep behind
  // the text), screen-reader line, palette contrast tweaks, Spell the Word.
  // Palette Pop pass 3: js/game-pop.js joins the install-time precache (beside
  // booha-sfx.js / game-motion.js) so a first offline game still has effects.
  // Hiragana answers in the listening games get full ink (theme/game-skin.css).
  // Compact combo pill below 1200 px; smaller on phones (theme/game.css .brun-hud).
  // Japan winter follow-up: Marshy's greetings, snow and Karasuki visit
  // (marshy_booha/karasuki.webp), winter unlock copy, Setsubun repeat week.
  // Travelers: Karasuki records each seasonal visitor by its own id; Grubb
  // and Marshy join the Travelers lists; old Grubb-as-Barba saves read back fixed.
  // Spelling: カラスキ → カラスキー (long ki) in world scripts and Uhibon.
  // Daily Check skip-then-done: adventure-log.js, daily-check.js, theme/profile.css.
  // Shared closet rule: BoohaSkins.closetStates now drives My Adventure and
  // the Blitz Records collection (missed skins hidden in both).
  // Blitz Records: upcoming-season silhouettes are grey, as in My Adventure.
  // Vowel Pop: games/vowel-pop.js, registry, game-core, menu/profile CSS.
  // Vowel Pop phone fit: choices on the pad, card scrolls into view; profile.css.
  // Don't Talk to Poopika: games/poopika.js, registry, game-core, pace zone.
  // Poopika rework: looking clock, shifting silhouette, voice effects (CORS), sized poses.
  // Poopika: choices wait for the question, then glitch and swap places; intro on two lines.
  // Oddities: Ambrose, a reveal popup on pickup in Karasuki, readable Japanese on the clue.
  // Booha is angry: js/game-angry.js (effects bus, voice cooldown, badge); Poopika voice marked.
  // Booha is angry: bail-out record and log scoped per student (booha_userid).
  // Booha is angry sooner: every tap on the game counts (12 in 3 s; tile games 15).
  // Scorecard sound: tier jingles synthesized in js/game-scorecard.js (no mp3s).
  // Muenba rhythm hits share js/booha-sfx.js (muenba.html loads it).
  // Audio Pass 1: utsu-sfx.js shares js/booha-sfx.js (loaded on the world and
  // profile pages); medal toast sparkles where UtsuSfx is absent; dead audio removed.
  // Audio Pass 2: reward jingles in js/ui/medal-toast.js (medal tiers, level-up, finds).
  // Audio Pass 3: Booha Blocks and Feed Booha SFX on decoded buffers (booha-sfx.js),
  // Blocks media unlocked muted, star-following end jingle (js/bonus-jingle.js).
  // Audio Pass 4: BoohaSFX.setVolume routes music through a GainNode where iOS
  // ignores <audio>.volume; worlds, Blocks, Invaders and Happy House use it.
  // Audio Pass 5: speed-game streak stings on buffers + GO cue, locked-tile bonk
  // in menus, portal whoosh/bonk (world-portals.js) with booha-sfx on world profiles.
  // Audio Pass 6: js/ui/tap-sfx.js on profile, adventure profile, homework and the
  // study deck (card mode); quiet while any page video/audio plays.
  // UI sound cooldowns: tap-sfx.js, menu-core.js cues and portal sounds can't be smashed.
  // Game menu: a sound can't restart until it has finished playing, plus 0.25 s.
  // Score card reveal: count-up, stars stamp one by one, tier slam, Booha reacts.
  // Score card: colour rays and rings, sweep and shimmer (no music, no Booha); game taps sit above the voice, louder lock thud.
  // Juku practice runs: past-week practice any time outside class, device-only board.
  // Juku Pass 2: teacher PIN check-in records class runs; sandboxed teacher rehearsal.
  // Juku Pass 3: fresh guest reset archives trial-account records; profile and trophies hide them.
  // Juku Pass 2b: rehearsal autopilot (fast & right, slow & unsure, guessing, gives up).
  // Juku Pass 4: neutral juku sounds (taps, lock-in, phase bells, countdown ticks).
  // Juku Pass 5: ghost games v3 (Pop Party, Candy Rush, Bat Bop, Booha Dance) with game sounds.
  // Juku Pass 5b: phase head, item progress dots and lock-in stamp markup.
  // Juku Pass 6: results reveal (count-up ring, bars, tier slam, Booha) and its sounds.
  // Juku Pass 7: parent-facing weekly report in the profile (js/ui/juku-report-log.js).
  // Juku review fix: a check-in belongs to the device the PIN was typed on; check-in keeps unrecorded answers.
  // Juku review fixes 2: prove-it practice only; 'did they read with you?' on approval; practice away-check every tick.
  // Juku review fixes 3: late check-in recomputes merged scores, hidden tabs count as away, no-reading weeks skip Juku Scholar.
  // Juku review fixes 4: content failure merges drop old scores, labelled space key, plain content-error card, bigger approval buttons, empty practice runs not counted.
  // Juku polish: TAP TO SKIP inside the card, no emoji or em dashes in juku text, quiet empty-run results, game banner in the play area.
  // Juku Noir: theme/juku-noir.css; Noir landing and practice setup; listening stone plays dictation; section ghost entrances; Booha lights the results ring; tablet layouts.
  // Snap pass 3: js/snap-sfx.js joins the install-time precache.
  // Liar Machine pass 1: js/liar-rules.js + js/liar-machine.js precached.
  // Liar Machine pass 4: js/liar-sfx.js precached.
  // Tug-o-War pass 2: its scripts are cached on first play, not precached
  // (the install-time precache is at its 2 MiB budget).
  // Tug-o-War pass 3: js/tug-o-war.js gained the duel.
  // Tug-o-War pass 4: js/tug-sfx.js (cached on first play).
  // Tug-o-War pass 5: Spelling Bee and results in js/tug-o-war.js; two new sounds.
  // Tug-o-War review fixes (js/tug-o-war.js).
  // Duel games week cards: js/liar-machine.js.
  // Seasonal rooms pass 1: js/karasuki.js, js/core/booha-skins.js (karasukiLook, January gold lights).
  // Seasonal atmosphere: js/karasuki-atmos-data.js (snowfall preset) and js/karasuki-atmosphere.js.
  // Seasonal pages pass 3b: theme/hub.css, js/daily-check.js, js/core/seasonal-backgrounds.js, js/ui/seasonal-page-backgrounds.js.
  // Millersburg courthouse atmosphere: js/core/maze-world-entrances.js.
  // Seasonal page backgrounds: apply() for date changes (js/ui/seasonal-page-backgrounds.js).
  // Intro player pass C: js/core/intro-config.js, intro-stings.js, intro-player.js;
  // assets/intro/ pictures and audio and assets/fonts/ are cached on first use.
  // Intro player pass E: js/karasuki.js, js/utsuroba.js, js/core/intro-videos.js.
  // Intro player final pass: the intro videos are retired; js/core/intro-player.js
  // (wall-clock fallback, Millersburg landing point), theme/hub.css, theme/maze.css.
  // Intro player fixes: error guards and Back cleanup (js/core/intro-player.js,
  // js/karasuki.js, js/utsuroba.js).
  // Back fix: Karasuki and Utsuroba restart their music on the next tap after a cached return.
  // Intro timing: pictures follow the page clock; the audio clock no longer ends
  // or silences intros (js/core/intro-player.js).
  // Millersburg winter rooms: snow on the quiz screen (theme/millersburg.css,
  // js/millersburg-quiz-fx.js); CSS and JavaScript are network-first, no bump.
  // Millersburg Pass A: fight endings (straw at dawn, slow motion when caught) and the
  // "how close" bar (js/millersburg-horde.js, js/millersburg.js, millersburg.html,
  // theme/millersburg.css); all network-first, no bump.
  // Millersburg Pass B: a perfect quiz gives October a shield that takes one touch
  // (js/millersburg-encounter.js, js/millersburg-horde.js, js/millersburg-sfx.js,
  // js/millersburg.js); network-first, no bump.
  // Millersburg Pass C: each scarecrow asks its own kind of question; word-order and
  // spelling tiles (js/millersburg-questions.js, js/millersburg-encounter.js,
  // js/millersburg.js, theme/millersburg.css); network-first, no bump.
  // Millersburg fixes: reduced motion falls back to the device setting; a touch on the
  // last tick is dawn (js/millersburg-horde.js); network-first, no bump.
  // Millersburg Pass D: six scarecrows a week, beaten ones gone for the week
  // (js/millersburg-rooms.js, js/millersburg-save.js, js/millersburg.js, millersburg.html,
  // theme/millersburg.css); network-first, no bump.
  // Millersburg Pass E: the big one at 60 seconds (js/millersburg-horde.js, js/millersburg.js,
  // js/millersburg-rooms.js, js/millersburg-save.js, js/millersburg-sfx.js, millersburg.html,
  // theme/millersburg.css); boss-*.webp are fetched on first use like the other
  // encounter art. Network-first, no bump.
  // Millersburg Pass F: the field boss by the welcome sign once all six are beaten
  // (js/millersburg-horde.js, js/millersburg.js, js/millersburg-rooms.js,
  // js/millersburg-save.js, millersburg.html, theme/millersburg.css); network-first, no bump.
  // Millersburg Pass G: October's notebook in the entry room (js/millersburg.js,
  // js/millersburg-save.js, millersburg.html, theme/millersburg.css); network-first, no bump.
  // Millersburg on phones: a turn-back prompt mid-fight, and quiz, power and result screens
  // that scroll (js/millersburg.js, millersburg.html, theme/millersburg.css); network-first, no bump.
  // Blocks pass 9: Booha interruptions (js/blocks-events.js); every sound is made in
  // code, so its recordings are gone. Room photos cache on demand.
  // Akiya room and puzzle WebPs: metadata-only replacements at existing URLs.
  // Feed Booha sprite and prop WebPs: metadata-only replacements at existing URLs.
  // Feed Booha mouth-open sprite: updated artwork and metadata cleanup.
  assets: 'booha-assets-2026-692',
  // Utsuroba episodes gained vocabulary (8 words per memory per level).
  // Drifter clues say "I", word for word as they were recorded.
  // Reading screen: one question at a time, and Bryan's starter line can be answered.
  decks:  'booha-decks-2026-318',
};

const PAGE_CACHE  = CURRENT_CACHES.pages;
const ASSET_CACHE = CURRENT_CACHES.assets;
const DECK_CACHE  = CURRENT_CACHES.decks;

const BASE = '/the-booha-adventure';

// ── Seasonal art: one cache per look ─────────────────────────
// assets/img/seasonal/<look>/... and the seasonal intro pictures
// (assets/intro/christmas|new-year|winter/...) live in one cache per look, so
// a device keeps only the seasons the calendar uses today. Default intro
// pictures and the intro audio cues stay in the general asset cache. Pages send SEASONAL_KEEP
// (js/core/seasonal-backgrounds.js) with today's looks; other looks' caches
// are deleted. These caches survive app updates; bump a look's number here
// when its files are replaced, so iPads fetch the new version.
const SEASONAL_CACHE_PREFIX = 'booha-seasonal-';
const SEASONAL_ART_VERSIONS = Object.freeze({ christmas: 1, 'new-year': 1, winter: 1 });
const SEASONAL_PATH = /^\/the-booha-adventure\/assets\/img\/seasonal\/([a-z-]+)\//;
const SEASONAL_INTRO_PATH = /^\/the-booha-adventure\/assets\/intro\/([a-z-]+)\//;

function seasonalLookOf(path) {
  const room = SEASONAL_PATH.exec(path);
  if (room) return room[1];
  const intro = SEASONAL_INTRO_PATH.exec(path);
  return intro && Object.prototype.hasOwnProperty.call(SEASONAL_ART_VERSIONS, intro[1]) ? intro[1] : null;
}

function seasonalCacheName(look) {
  return Object.prototype.hasOwnProperty.call(SEASONAL_ART_VERSIONS, look)
    ? `${SEASONAL_CACHE_PREFIX}${look}-v${SEASONAL_ART_VERSIONS[look]}`
    : null;
}

function currentSeasonalCacheNames() {
  return Object.keys(SEASONAL_ART_VERSIONS).map(seasonalCacheName);
}

// Delete every seasonal cache whose look isn't in keep.
async function keepSeasonalLooks(keep) {
  const keepNames = new Set(keep.map(seasonalCacheName).filter(Boolean));
  const names = await caches.keys();
  await Promise.all(names
    .filter((name) => name.startsWith(SEASONAL_CACHE_PREFIX) && !keepNames.has(name))
    .map((name) => caches.delete(name)));
}

// Seasonal files cached in the general asset cache before per-look caches
// existed are moved, not dropped: each one is copied into its look's cache
// first (so a picture the device already had still works offline after the
// update), then removed from the asset cache. Files under retired folder
// names (lights, lights-wreath, snow) have no look cache; nothing asks for
// those addresses any more, so they are only removed. SEASONAL_KEEP later
// trims whole looks that are not in use.
async function moveSeasonalOutOfAssetCache() {
  const assets = await caches.open(ASSET_CACHE);
  const requests = await assets.keys();
  for (const request of requests) {
    const look = seasonalLookOf(new URL(request.url).pathname);
    if (look === null) continue;
    const cacheName = seasonalCacheName(look);
    if (cacheName) {
      const target = await caches.open(cacheName);
      if (!(await target.match(request))) {
        const response = await assets.match(request);
        if (!response) continue;
        await target.put(request, response);
      }
    }
    await assets.delete(request);
  }
}

// ── Core html pages in the repo───────────────────────────────────────────────
const CORE_FILES = [
  `${BASE}/`,
  `${BASE}/index.html`,
  `${BASE}/adventure-profile.html`,
  `${BASE}/profile.html`,
  `${BASE}/utsuroba-profile.html`,
  `${BASE}/booha_blocks.html`,
  `${BASE}/booha_invaders.html`,
  `${BASE}/feed_booha.html`,
  `${BASE}/booha_destruction.html`,
  // Dash loads on first use through the HTML, script and art runtime routes.
  `${BASE}/game.html`,
  `${BASE}/homework.html`,
  `${BASE}/karasuki.html`,
  `${BASE}/happy_house.html`,
  `${BASE}/liar_machine.html`,
  `${BASE}/tug_o_war.html`,
  `${BASE}/mister_happys_snap.html`,
  // Transition redirect for old bookmarks/cached links; remove after Dec 2026.
  `${BASE}/mister_happys_snap_test.html`,
  `${BASE}/maze.html`,
  `${BASE}/study-deck.html`,
  `${BASE}/utsuroba.html`,
  `${BASE}/muenba-profile.html`,
  `${BASE}/muenba.html`,
  `${BASE}/grimmerglen.html`,
  `${BASE}/grimmerglen-profile.html`,
  `${BASE}/millersburg-profile.html`,
  `${BASE}/arcade-profile.html`,
  `${BASE}/theme/millersburg-profile.css`,
  `${BASE}/theme/arcade-profile.css`,
  `${BASE}/theme/profile-network.css`,
  `${BASE}/theme/medal-voice.css`,
  `${BASE}/js/ui/millersburg-notebook.js`,
  `${BASE}/js/ui/arcade-counter.js`,
  `${BASE}/js/ui/medal-voice.js`,
  `${BASE}/js/ui/world-screens.js`,
  `${BASE}/js/ui/sound-day.js`,
  `${BASE}/js/ui/world-medals.js`,
  `${BASE}/js/ui/millersburg-notebook-sfx.js`,
  `${BASE}/js/ui/arcade-counter-sfx.js`,
  `${BASE}/theme/muenba-profile.css`,
  `${BASE}/theme/grimmerglen-profile.css`,
  `${BASE}/js/ui/grimmerglen-garden.js`,
  `${BASE}/js/ui/grimmerglen-garden-sfx.js`,
  `${BASE}/js/ui/muenba-fog.js`,
  `${BASE}/theme/home-shows.css`,
  `${BASE}/js/ui/home-shows.js`,
  `${BASE}/js/ui/home-shows-sfx.js`,
  `${BASE}/theme/utsuroba-profile.css`,
  `${BASE}/js/ui/utsuroba-lantern.js`,
  `${BASE}/js/ui/utsuroba-lantern-sfx.js`,
  `${BASE}/js/ui/muenba-fog-sfx.js`,
  `${BASE}/akiya.html`,
  `${BASE}/curriculum/bc/games-index.html`,
  `${BASE}/curriculum/bc/study-index.html`,
  `${BASE}/curriculum/br/games-index.html`,
  `${BASE}/curriculum/br/study-index.html`,
  `${BASE}/curriculum/pb/games-index.html`,
  `${BASE}/curriculum/pb/study-index.html`,
  `${BASE}/icons/icon-192.png`,
  `${BASE}/icons/icon-512.png`,
  `${BASE}/icons/icon-maskable-512.png`,
  `${BASE}/juku.html`,
  `${BASE}/assets/img/juku-logo.png`,
  `${BASE}/js/core/adventure-performance.js`,
  `${BASE}/js/core/decoded-image-cache.js`,
  `${BASE}/js/core/seasonal-visuals.js`,
  `${BASE}/js/maze-seasonal-unlock.js`,
  `${BASE}/js/maze-week-card.js`,
  `${BASE}/js/maze-camera.js`,
  `${BASE}/js/maze-light.js`,
  `${BASE}/js/maze-life.js`,
  `${BASE}/js/maze-music.js`,
  // Pass 1 (file size): page styles moved out of index, profile and maze.
  // They were precached here before, inside those pages, so they stay in
  // the page cache (and out of the CORE_ASSETS budget).
  `${BASE}/theme/hub.css`,
  `${BASE}/theme/hub-forest.css`,
  `${BASE}/theme/index-start.css`,
  `${BASE}/theme/hub-panels.css`,
  `${BASE}/theme/profile.css`,
  `${BASE}/theme/juku-noir.css`,
  `${BASE}/theme/maze.css`,
  `${BASE}/theme/maze-week-card.css`,
  `${BASE}/theme/maze-scene.css`,
];

// Static images are fetched from ASSET_CACHE, so these must be pre-cached
// there rather than added to CORE_FILES (which belongs to PAGE_CACHE).
// Grimmerglen perf pass: this used to also list all 15 room backgrounds,
// all 5 Marietta poses, all 6 dance frames, the 8 collectibles, and the
// bgm/dance/transform audio -- ~35.5MB pre-cached in one install event on
// EVERY device, competing with whatever heavy world (Karasuki included) was
// already resident in memory when that install happened to land. Weaker
// devices (old iPads, Fire tablets) would stall hard enough for the audio
// buffer to buzz or the whole PWA to appear frozen. Grimmerglen's own
// loaders already fetch these lazily and correctly on demand -- getImage()/
// preloadAdjacent() for rooms (current + exits only), ensureGrimmerglenDanceImages()
// for dance frames (only once the celebration begins), and the transform
// audio only once the change prompt is accepted -- so the service worker
// forcing them all in eagerly was pure redundancy, not a real caching win.
// Keep only the small, always-needed shell here: the world's own scripts,
// stylesheet, and default sprite.
const CORE_ASSETS = [
  // Blocks pass 1: the formerly inline game shell is needed for offline starts.
  `${BASE}/theme/arcade-menu.css`,
  `${BASE}/js/arcade-menu.js`,
  `${BASE}/theme/blocks.css`,
  `${BASE}/js/blocks-data.js`,
  `${BASE}/js/blocks-rooms.js`,
  `${BASE}/js/blocks-songs.js`,
  `${BASE}/js/blocks-music.js`,
  `${BASE}/js/blocks-sound.js`,
  `${BASE}/js/blocks-pop.js`,
  `${BASE}/js/blocks-motion.js`,
  `${BASE}/js/blocks-flip.js`,
  `${BASE}/js/blocks-events.js`,
  `${BASE}/js/blocks-draw.js`,
  `${BASE}/js/blocks-engine.js`,
  `${BASE}/js/blocks-menu.js`,
  `${BASE}/js/blocks-main.js`,
  // Blocks pass 2: local arcade fonts.
  `${BASE}/assets/fonts/lilita-one-400.woff2`,
  `${BASE}/assets/fonts/mochiy-pop-one-kana.woff2`,
  // Blocks room photographs load when the player enters or approaches a room.
  // The assets runtime route caches each requested photo for subsequent offline play.
  // Akiya: its rooms and pieces are cached on first use.
  `${BASE}/theme/akiya.css`,
  `${BASE}/theme/akiya-charms.css`,
  `${BASE}/js/akiya-rooms.js`,
  `${BASE}/js/akiya-puzzles.js`,
  `${BASE}/js/akiya-draw.js`,
  `${BASE}/js/akiya-things.js`,
  `${BASE}/js/akiya-sound.js`,
  `${BASE}/js/akiya-shadow.js`,
  `${BASE}/js/akiya-charms.js`,
  `${BASE}/js/akiya-week.js`,
  `${BASE}/js/akiya.js`,
  `${BASE}/js/utsu-sfx.js`,
  `${BASE}/js/grimmerglen-data.js`,
  `${BASE}/js/grimmerglen-stories.js`,
  `${BASE}/js/grimmerglen-sound.js`,
  `${BASE}/js/grimmerglen-acts.js`,
  `${BASE}/js/grimmerglen-tasks.js`,
  `${BASE}/js/grimmerglen-maker.js`,
  `${BASE}/js/grimmerglen-daydream.js`,
  `${BASE}/theme/grimmerglen-daydream.css`,
  `${BASE}/js/grimmerglen.js`,
  `${BASE}/assets/img/grimmerglen/grimmerglen.css`,
  `${BASE}/assets/img/grimmerglen/booha_grimmerglen_version_1.webp`,
  `${BASE}/assets/img/background-1.webp`,
  `${BASE}/assets/img/booha_ghost.webp`,
  // Games Pass 5: shared curriculum game menu (small, needed by all three menus)
  `${BASE}/theme/menu.css`,
  `${BASE}/js/menu-core.js`,
  `${BASE}/js/booha-sfx.js`,
  // Snap pass 3: Mister Happy's Snap sound kit (code-made, no audio files).
  `${BASE}/js/snap-sfx.js`,
  // Liar Machine pass 1: rules and screen logic moved out of liar_machine.html.
  `${BASE}/js/liar-rules.js`,
  `${BASE}/js/liar-machine.js`,
  // Liar Machine pass 4: its code-made sound kit.
  `${BASE}/js/liar-sfx.js`,
  // Audio Pass 3: end jingle for the standalone bonus pages (Booha Blocks).
  `${BASE}/js/bonus-jingle.js`,
  // Audio Pass 6: small UI sounds for profile pages, the study deck and homework.
  `${BASE}/js/ui/tap-sfx.js`,
  `${BASE}/js/game-motion.js`,
  `${BASE}/js/game-pop.js`,
  `${BASE}/assets/img/profile.webp`,
  `${BASE}/assets/img/pre-boo.webp`,
  `${BASE}/assets/img/boo-tree.webp`,
  `${BASE}/assets/img/cont-tree.webp`,
  `${BASE}/js/core/booha-skins.js`,
  // Batty's art is no longer precached: the Maze unlock popup has no default
  // image and loads each week's character when it shows.
];

// ── Asset folder prefixes (matched at runtime) ───────────────
const ASSET_PREFIXES = [
  // These broad prefixes intentionally cover Grimmerglen's page-local JS
  // and WebP art as well as the rest of the app's cache-first assets.
  `${BASE}/js/`,
  `${BASE}/theme/`,
  `${BASE}/audio/`,
  `${BASE}/icons/`,
  `${BASE}/assets/`,
  `${BASE}/booha-dash/art/`,
];

// ── Study deck / content patterns ────────────────────────────
const DECK_PATTERNS = [
  /\/the-booha-adventure\/content\//,
  /\.json$/,
];

// Cache each URL independently. Cache.addAll() rejects the whole operation
// when one request fails, which can leave an otherwise valid cache empty after
// a typo, removed file, or transient install-time network error.
async function cacheOne(cache, url) {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  await cache.put(url, response.clone());
}

async function cacheUrlsIndividually(cache, urls, label) {
  const results = await Promise.allSettled(urls.map((url) => cacheOne(cache, url)));
  const failures = results
    .map((result, index) => result.status === 'rejected'
      ? { url: urls[index], error: String(result.reason) }
      : null)
    .filter(Boolean);
  if (failures.length) {
    console.warn(`[SW] ${label}: ${failures.length} URL(s) could not be cached`, failures);
  }
  return failures;
}

// ============================================================
//  INSTALL — pre-cache core files - Keep chacking this
// ============================================================
self.addEventListener('install', (event) => {
  const precachePages = caches.open(PAGE_CACHE)
    .then((cache) => {
      console.log('[SW] Pre-caching core files');
      return cacheUrlsIndividually(cache, CORE_FILES, 'Core files');
    })
    .catch((err) => {
      console.warn('[SW] Some core files could not be cached:', err);
    });
  const precacheAssets = caches.open(ASSET_CACHE)
    .then((cache) => {
      console.log('[SW] Pre-caching index image assets');
      return cacheUrlsIndividually(cache, CORE_ASSETS, 'Core assets');
    })
    .catch((err) => {
      console.warn('[SW] Some index image assets could not be cached:', err);
    });
  event.waitUntil(Promise.all([precachePages, precacheAssets]).then(() => self.skipWaiting()));
});

// ============================================================
//  ACTIVATE — clean up old caches - Checked 06/26
// ============================================================
self.addEventListener('activate', (event) => {
  // Current seasonal caches are kept across updates (SEASONAL_KEEP decides
  // which looks stay); an older version of a look's cache is removed.
  const expectedCacheNamesSet = new Set([...Object.values(CURRENT_CACHES), ...currentSeasonalCacheNames()]);

  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((cacheName) => !expectedCacheNamesSet.has(cacheName))
            .map((cacheName) => {
              console.log('[SW] Cleaning up obsolete cache:', cacheName);
              return caches.delete(cacheName);
            })
        );
      })
      .then(() => moveSeasonalOutOfAssetCache())
      .catch((err) => console.warn('[SW] Seasonal cleanup failed:', err))
      .then(() => self.clients.claim())
  );
});

// ============================================================
//  FETCH that SHIT — routing strategy
// ============================================================
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Only handle same-origin GET requests
  if (request.method !== 'GET' || url.origin !== location.origin) return;

  const path = url.pathname;

  // Only handle requests under our base path
  if (!path.startsWith(BASE)) return;

  // Juku preflights must see the published assessment before class. Keep the
  // last verified response as the offline fallback, but do not let a stale
  // cache silently win while the network is available.
  if (url.searchParams.get('juku') === '1') {
    event.respondWith(networkFirst(request, DECK_CACHE));
    return;
  }

  // Talk Time should pick up updated prompts and slips while online.
  if (path === `${BASE}/content/talk_time/news.json`) {
    event.respondWith(networkFirst(request, DECK_CACHE));
    return;
  }

  // ── Study decks / JSON → Cache-first, then network ───────
  if (DECK_PATTERNS.some((pattern) => pattern.test(path))) {
    event.respondWith(cacheFirst(request, DECK_CACHE));
    return;
  }

  // ── JavaScript and CSS → Network-first, fall back to cached copy ─
  // Keep the HTML/JavaScript/CSS set coherent whenever the device is online;
  // the cached copy remains available for offline and weak-network starts.
  // (CSS joined this rule in Pass 1, when page styles moved out of the HTML:
  // style edits must keep reaching iPads as soon as the page does.)
  if (/\.(m?js|css)$/.test(path)) {
    event.respondWith(networkFirst(request, ASSET_CACHE));
    return;
  }

  // ── Seasonal art → its look's own cache, cache-first ─────
  const seasonalLook = seasonalLookOf(path);
  if (seasonalLook !== null) {
    const cacheName = seasonalCacheName(seasonalLook);
    event.respondWith(cacheName
      ? cacheFirst(request, cacheName)
      : fetch(request).catch(() => offlineFallback(request)));
    return;
  }

  // ── Static assets → Cache-first, then network ────────────
  if (ASSET_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    event.respondWith(cacheFirst(request, ASSET_CACHE));
    return;
  }

  // ── HTML pages → Network-first, fall back to cache ───────
  if (
    request.headers.get('accept')?.includes('text/html') ||
    path.endsWith('.html') ||
    path === `${BASE}/`
  ) {
    // Dash uses query parameters for its return destination and practice mode,
    // but serves the same HTML at every entry point.
    const matchOptions = path === `${BASE}/booha-dash/play.html` ? { ignoreSearch: true } : undefined;
    event.respondWith(networkFirst(request, PAGE_CACHE, matchOptions));
    return;
  }

  // ── Everything else → Stale-while-revalidate ─────────────
  event.respondWith(staleWhileRevalidate(request, ASSET_CACHE));
});

// ============================================================
//  Strategy helpers
// ============================================================

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);

  const fetchPromise = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);

  return cached || await fetchPromise || offlineFallback(request);
}

// Static images are sometimes replaced in place under the same filename.
// On a cache miss (e.g. after an assets-cache bump) fetch them with
// no-store, so the browser's HTTP cache can never hand back the old file.
// Scoped to images only; other cache-first assets keep normal HTTP caching.
const STATIC_IMAGE = /\.(webp|png|jpe?g|gif|svg|avif)$/i;

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const isImage = STATIC_IMAGE.test(new URL(request.url).pathname);
    const response = isImage ? await fetch(request, { cache: 'no-store' }) : await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    return offlineFallback(request);
  }
}

async function networkFirst(request, cacheName, matchOptions) {
  const cache = await caches.open(cacheName);

  try {
    const response = await fetch(request, { cache: 'no-cache' });
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request, matchOptions);
    // Precached page styles live in the page cache; look there too.
    return cached || (await caches.match(request, matchOptions)) || offlineFallback(request);
  }
}

async function offlineFallback(request) {
  if (request.headers.get('accept')?.includes('text/html')) {
    const cache = await caches.open(PAGE_CACHE);
    return (
      await cache.match(`${BASE}/index.html`)
    ) || new Response(
      '<h1>Booha Adventure — Offline</h1><p>Please connect to the internet to load this page for the first time.</p>',
      { headers: { 'Content-Type': 'text/html' } }
    );
  }

  return new Response('Offline', { status: 503 });
}

// ============================================================
//  MESSAGE
// ============================================================
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  // Today's seasonal looks (never a preview); every other look's cache goes.
  if (event.data?.type === 'SEASONAL_KEEP') {
    if (!Array.isArray(event.data.looks)) return;
    const keep = event.data.looks.filter((look) => typeof look === 'string');
    event.waitUntil(keepSeasonalLooks(keep)
      .catch((err) => console.warn('[SW] Seasonal caches could not be trimmed:', err)));
    return;
  }

  if (event.data?.type === 'CACHE_URLS') {
    const urls = Array.isArray(event.data.payload)
      ? event.data.payload.filter((url) => typeof url === 'string')
      : [];
    // Seasonal files go to their look's cache, like a normal request.
    const groups = new Map();
    for (const url of urls) {
      let cacheName = ASSET_CACHE;
      try {
        const look = seasonalLookOf(new URL(url, self.location.href).pathname);
        if (look !== null) cacheName = seasonalCacheName(look);
      } catch (_) { /* keep the asset cache */ }
      if (!cacheName) continue;
      if (!groups.has(cacheName)) groups.set(cacheName, []);
      groups.get(cacheName).push(url);
    }
    event.waitUntil(Promise.all([...groups].map(([cacheName, urls]) =>   // this group's urls
      caches.open(cacheName)
        .then((cache) => cacheUrlsIndividually(cache, urls, 'Runtime assets'))
        .catch((err) => console.warn('[SW] Runtime assets could not be cached:', err)))));
  }
});
