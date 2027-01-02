# The Booha Adventure

*[日本語版はこちら](README.ja.md)* · [Visit Booha World ↗](https://booha-adventure-studios.github.io/booha-world/)

The Booha Adventure is a browser-based English-learning adventure for Japanese learners. Weekly curriculum practice, story worlds, mini-games, and persistent progress live inside one strange little world.

It is designed for learners who benefit from short sessions, strong visual and audio feedback, and a reason to return tomorrow.

*Last updated: 2027-01-01*

## What players can do

- **Play the weekly curriculum.** Each week brings nine short games in three lanes, built from that week's lesson content:
  - **Words:** Vocab Tap, Spell the Word, Vocab Speed
  - **Sentences:** Sentence Tap, Sentence Order, Sentence Speed
  - **Listen:** Say a Word, Say a Sentence, Ask a Sentence
- **Choose a course.** Three curricula share the same game system: Pre-Boo (youngest learners, hiragana support), Boo-riculum, and Boo-Continuum.
- **Start each day with the Daily Check.** About five minutes of the week's words, sentences, and questions, then a short quiz. The hub, maze, and game boards remind the player until it is done; it never blocks play.
- **Clear the three Blitz rounds.** Timed Vocab, Sentence, and Question rounds, each with its own look and a best time to beat. Clearing all three unlocks that week's Booha skin and a Karasuki Card challenge.
- **Follow the weekly trail.** Stars on each game light the path between neighbours (+1★ links), and ★ on all nine opens the story worlds. The arcade chest needs ★★ on all nine, the three Blitz rounds, and that day's Daily Check; then it stays open until Sunday. Players who have finished the Daily Check and all three Blitz rounds get an earned path into the maze: a congratulations once a week, then their weekly guide. Each world's intro video plays on the first visit of the week. Everything resets each Sunday (Tokyo time).
- **Try Bonus Games.** Booha Bites (find the missing word), Echo (listen and type), and the Week Boss (a final-boss review that opens after all nine games are played). Bonus Games never change the nine-game unlock.
- **Explore story worlds:**
  - **Karasuki:** the hub world, home of the Wanderers, a collectable cast of characters with their own stories. Karasuki Cards are won here through a word-memory challenge (one card a week), and odd things turn up in the forest for players who keep up their Daily Checks and Blitz rounds.
  - **Grimmerglen:** a house of lost memories, recovered through tiered typing (choices → clues → whole-memory recall).
  - **Utsuroba:** reading-centred episodes with sequence, detail, and inference tasks, plus drifter quests. Akiya (`akiya.html`) is an unlockable horror extra behind a door inside it.
  - **Muenba:** a ghost cemetery with briefings, hunts, hiding, and reading gates.
  - **Mister Happy's House:** the Liar Machine (local two-player, pass-and-play) and the Snap Test.
- **Unlock arcade games:** Booha Invaders, Booha Blocks, Booha Destruction, and Feed Booha.
- **Grow a profile:** levels and rank coins, eight weekly medals (bronze, silver, gold), permanent trophies and Adventure Tokens, weekly postcards, a Wanderer collection, a binder of Karasuki Cards, a cabinet of odd finds, and an adventure calendar.
- **Use English Juku** (for juku students): a classroom lesson mode with dictation, open-response translation, writing, and reading, plus a weekly report.
- **Install it** as a web app (PWA) with offline caching.

## Educational approach

These are the mechanisms the app actually uses:

- **Retrieval practice.** Learners produce answers (typing words and sentences, ordering, listening and choosing) instead of only recognising them. Grimmerglen, Echo, and the Week Boss ask for recall from memory.
- **First-try scoring with recovery.** A right answer on the first try earns full points and builds a combo; a corrected answer still earns partial credit in games where guessing can't pay. Mistakes give feedback and the game continues.
- **Rewarding preparation, not speed.** *Ready pace* (rainbow stars) is awarded when most answers are right on the first try at a steady pace. It uses the median answer time, so pausing to check a notebook never costs it, and frantic tapping is excluded. Speed games judge accuracy only.
- **Short weekly cycles.** Content is organised by curriculum week; progress, medals, and bonus goals reset each Sunday so every week is a fresh start, while permanent records (tokens, ready weeks, collections) carry forward.
- **Japanese support by level.** Instructions are bilingual; Pre-Boo uses hiragana, older courses use kanji with furigana.
- **Visible, personal progress.** Stars, links, lane breakdowns ("Words 2/3 · Sentences 1/3 · Listen 1/3"), and a personal best week give learners a concrete next step.
- **Rewards follow completion.** Rewards come from finishing real work (Daily Checks, Blitz clears, maze games), not from time spent or tapping around. Nobody is ever shown a week they missed: time-limited collections show only what the player earned.
- **Low stakes.** Game activity is practice. In Juku, game results are never used as learning evidence and never change a score.

## Privacy and student data

- The app shows a student's **first name** only. The school's server (Wix) also holds the last name, PIN, class, and the family's contact email if they registered one. None of these are in this repository.
- Progress is saved **per student** (synced to the school's server and kept in the browser), so students can share an iPad without seeing or affecting each other's progress.
- **The teacher can see progress.** Since January 2027 the school's owner, Bryan, has a private page on the school's server. It shows practice days, game and Daily Check results (including skipped checks), collections, Millersburg totals (fights, quiz scores, and how many sentences were answered or need more practice), and a short Talk Time summary for each week (the days practised, the rooms finished, and how many times the student saved their own news). Weekly results count from January 3, 2027; lifetime totals, such as plays and collections, include earlier play. No other account can open it.
- That page does not show PINs, email addresses, Juku work, or the news a student makes in Talk Time. The topic and the lines they chose or heard are not sent to the school's server.
- There is **no parent dashboard**. Families can see progress on the student's own device. A weekly report email to registered families is being prepared.
- The news made in Talk Time, and Juku practice runs outside class, stay **on the student's device**. Juku class work, including typed answers, is saved to the school's server.
- The app contains **no advertising and no third-party analytics scripts**. Fonts load from Google Fonts and some audio from Cloudflare.

## Technical overview

The Booha Adventure is intentionally built as a lightweight, framework-free web application using:

- HTML, CSS, and vanilla JavaScript (no framework, no bundler)
- JSON-driven curriculum and story content
- HTML5 audio and video, plus Web Audio API sound effects
- Progressive Web App features and a service worker for caching and offline support
- Authorized access and per-student progress sync through the school's own backend

**Devices:** older iPads are a primary target. Images follow explicit size budgets ([PERFORMANCE-BUDGETS.md](PERFORMANCE-BUDGETS.md)), animations use transform and opacity only, and motion and effects scale down for reduced-motion settings and slower devices.

## Repository structure

```text
index.html              Main entry point
maze.html               Adventure maze and world navigation
game.html               Shared host for the nine curriculum games and Bonus Games
profile.html            Student profile: trail, medals, tokens, records
utsuroba-profile.html   The memory archive: stories, words and reading medals
millersburg-profile.html  October's notebook: Millersburg records and medals
arcade-profile.html     Booha's prize counter: arcade games, best scores and medals
curriculum/             Curriculum hubs (games and study menus per course)
content/                Weekly lesson decks and story content
games/                  Game engines (nine curriculum games + Bonus Games)
js/                     Application logic and shared systems (js/core/ = save, scores, unlocks, tokens)
theme/                  Page and game styles
assets/                 Artwork, audio, and video
tests/                  Automated content and behaviour audits
tools/                  Maintenance tools (e.g. pace-report.cjs for ready-pace calibration)
verify.sh               Pre-deployment verification script
```

Individual world and game pages, for example `karasuki.html`, `muenba.html`, and `liar_machine.html`, live at the repo root alongside `index.html` and `maze.html`, one file per experience.

Design notes: [PERFORMANCE-BUDGETS.md](PERFORMANCE-BUDGETS.md), [JUKU-ASSESSMENT-DESIGN.md](JUKU-ASSESSMENT-DESIGN.md), [REWARDS-DESIGN.md](REWARDS-DESIGN.md). A plain-text map for AI tools is in [llms.txt](llms.txt).

## Local development

The project is a static web application. A small local preview server is included for development and testing.

```bash
node tests/serve-preview.cjs
```

Then open:

```
http://localhost:8127/index.html
```

The English Juku lesson mode is at `http://localhost:8127/juku.html`. Pages that load files by their production path (`/the-booha-adventure/...`, as on GitHub Pages) work in the preview too.

## Verification

Before deployment, run:

```bash
./verify.sh
```

Release checklist:

- **Replaced any medal, trophy-token, rank-coin or chest art in `assets/img/profile/`?** Change `ART_REV` in `js/core/profile-art.js` (a date is fine), then run `node tests/profile-art-rev-guard.cjs --update`. Installed iPads only fetch replaced art under a new `ART_REV`; `verify.sh` fails until both steps are done.
- Replaced an existing cache-first URL? Bump the matching asset, deck or seasonal-look cache version in `sw.js` with a short comment. HTML, JS, CSS, Talk Time news and Juku preflights revalidate online. New filenames load on demand. `verify.sh` checks the current changes against these routing rules.

The verification suite (about 360 checks) covers content data, navigation contracts, game behaviour, scoring and save rules, weekly rollover, service-worker paths, media assets, responsive behaviour, and performance budgets.

Full verification requires Node.js, Python 3, ffmpeg (ffprobe is included) for the media-inspection checks, and Chrome/Chromium for the headless browser smoke test. Set `CHROME_BIN` if the browser is not in a standard location.

## Project status

The Booha Adventure is an actively developed educational and creative project. New areas, characters, stories, games, and learning activities are added over time.

Interfaces, content, and internal systems may change as the project grows.

## Copyright and use

Unless otherwise noted, The Booha Adventure's original characters, stories, dialogue, artwork, music, authored learning materials, and software are copyright of Bryan Harper. All rights reserved.

Public visibility of this repository does not grant permission to copy, adapt, redistribute, or commercially use the original Booha Adventure content, characters, branding, or assets.

Third-party fonts, libraries, media, and other materials remain subject to their respective licenses and terms.
