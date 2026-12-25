# Booha Adventure performance budgets

These are enforceable file/cache limits or runtime targets, not claims about every device.

| Budget | Target |
| --- | ---: |
| Initial world image payload | 12 MiB |
| Maximum individual room image | 700 KiB |
| Maximum deployed image file | 700 KiB (2 MiB only for explicit lossless allowlist) |
| Maximum seasonal image | Karasuki rooms 300 KiB; hub, homework and Maze backgrounds 360 KiB; Millersburg rooms 500 KiB; Millersburg fight arenas 240 KiB; lossy WebP, same size as the default |
| Maximum decoded room neighborhood cache | current room + direct exits |
| Maximum decoded Wanderer cache | 48 MiB |
| Maximum deployed image payload | 84 MiB (every raster under assets/img counts, including every seasonal look) |
| Seasonal image directory | 20 MiB total |
| Karasuki in-play image set | defaults plus the largest set one look shows ≤ 6.25 MiB |
| Millersburg in-play image set | defaults plus the largest set one look shows ≤ 12 MiB |
| Seasonal art kept on a device | only the looks today's calendar uses (and the looks they fill from) |
| Profile medal / trophy art | 48 KiB and 256 px per file |
| Oddity (Karasuki find) art, `assets/img/collectibles/` | 48 KiB and 320 px per file, lossy, no metadata; 0.6 MiB directory |
| Profile, Blitz, Menu image directories | 1.6 / 1.4 / 0.5 MiB |
| Lossless WebP policy | explicit allowlist only; all other deployed WebP images must be lossy |
| Root image-directory payload | 8 MiB |
| Drifter image-directory payload | 2.75 MiB |
| Grimmerglen image-directory payload | 12.9 MiB |
| Family Room image-directory payload | 3 MiB |
| Intro pictures, `assets/intro/<look>/` (1536×1024 lossy WebP q80) | 480 KiB per file; 10.5 MiB total |
| Intro audio cues, `assets/intro/audio/` | 160 KiB per file; 768 KiB total |
| Intro title font, `assets/fonts/` (Cinzel 600 and 900, Latin) | 24 KiB per file |
| Booha Invaders fonts, `assets/fonts/` (Lilita One; Mochiy Pop One, kana and the game's kanji) | 24 KiB; 40 KiB for the Japanese |
| Booha Blocks rooms, `assets/blocks/rooms/` (768×1152 lossy WebP) | 160 KiB per photo; 1 MiB total; current, outgoing during a transition and next room decoded |
| Karasuki image-directory payload | 3.5 MiB |
| Millersburg image-directory payload | 4 MiB |
| Talk Time House image directory | 3 MiB |
| Muenba image-directory payload | 9.2 MiB |
| Utsuroba image-directory payload | 5.75 MiB |
| Wanderer image-directory payload | 11.5 MiB |
| Karasuki Cards image-directory payload (300×450 WebP, ~50 KB each, lazy-loaded) | 1 MiB |
| Canvas DPR | high: device-capped; low: 1 |
| High-tier frame target | 60 FPS |
| Low-tier frame target | deliberate 30 FPS |
| Room-transition delay | 1.6 s readiness timeout |
| Acceptable long frame | under 100 ms during active play |

Node audits enforce file sizes, WebP structure, references, dimensions, the
explicit lossless allowlist, Family Room assets outside `assets/img/`, seasonal
look budgets and the decoded Wanderer-cache model. Browser
runtime monitors measure actual frame windows and memory estimates.
Representative-device testing is still required for Safari/iOS thermal
behavior, page hide/resume, audio activity, and visual edge quality.

## Hosting

Audio lives on Cloudflare R2 (root set only in `js/core/media-config.js`).
All art and video, including seasonal art, stay in this repository and are
served from the app's own GitHub Pages site. This is deliberate; do not move
art or video to R2.

Why:
- The service worker caches only same-origin files. Offline starts,
  cache-first art and the new-filename rule for stale iPads all depend on it.
- Canvas worlds draw same-origin images with no CORS setup.
- Local testing shows the local art; code and art deploy together.
- Headroom: the local checkout is about 240 MB against GitHub Pages' 1 GB
  published-site limit.

Audio is different: thousands of clips, recorded per year, never drawn on a
canvas.

One exception: the six intro cues in `assets/intro/audio/` stay in this
repository. They are part of the intros (as their audio was when the intros
were videos), they must play offline from the first visit of the week, and
they total about half a megabyte.

Keep it working:
- Commit finished art only; drafts stay in `_drafts/`.
- Name seasonal art by look, not by year, so a repeat season adds nothing.
- Revisit only if the published site passes about 700 MB. Even then, trim
  art first.

The 84 MiB image ceiling is the complete deployed image inventory, not the
amount a student downloads on one visit. Worlds load their art as needed; the
service worker does not precache world images in bulk. Seasonal files are
only requested when the app selects their look. The global limit guards total
deployment growth; the in-play limits separately bound the assets needed while
a student is in one world.

## Seasonal art

Seasonal art lives outside the default world folders so each world's budget
remains specific to its default assets. Looks are named by season, not year:

```text
assets/img/seasonal/christmas/karasuki/room_01.webp … room_15.webp   (room 1 has the wreath)
assets/img/seasonal/christmas/hub/background-1.webp, hw-background-1.webp
assets/img/seasonal/christmas/millersburg/room_01.webp … room_15.webp
assets/img/seasonal/new-year/karasuki/room_01.webp                   (no wreath)
assets/img/seasonal/winter/karasuki/room_01.webp … room_15.webp
assets/img/seasonal/winter/hub/background-1.webp, hw-background-1.webp, maze.webp
assets/img/seasonal/winter/millersburg/room_01.webp … room_15.webp
assets/img/seasonal/christmas/millersburg-encounters/arena-town.webp, arena-farm.webp, arena-corn.webp
assets/img/seasonal/winter/millersburg-encounters/arena-town.webp, arena-farm.webp, arena-corn.webp
```

Millersburg's fight arenas (`millersburg-encounters`, 1152×768) follow
Millersburg's column of the calendar (`FOLLOWS`), so the fight always matches
the rooms. They load and decode when the quiz starts; a failed seasonal arena
switches to the default, also mid-fight. Ceiling 240 KiB per file (defaults
110–124 KiB, seasonal 94–189 KiB; 0.85 MiB for both looks). The fight deliberately does not wait for its
arena at the tap: the arena has the whole quiz (ten questions and the power
screen) to load, so a bounded wait at the handoff would almost never change
what is shown, and would make every fight start able to hang. A late arena
simply appears over the fight's placeholder.

Every seasonal file uses the same filename and canvas as its default
(`assets/img/<world>/room_NN.webp` for rooms, `assets/img/<name>.webp` for the
hub, homework and Maze backgrounds) and is lossy WebP.

**One table, one calendar.** `js/core/seasonal-backgrounds.js` lists the files
each world has for each look (`FILES`) and the few borrowed files (`FILL`:
New Year Karasuki takes rooms 2–15 from Christmas; the Christmas hub takes the
winter Maze). The dated phases in `js/core/booha-skins.js` name each world's
look (`looks: { karasuki, hub, millersburg }`); a world a phase doesn't name
keeps its default art. Today that is:

| Dates | Karasuki | Hub, homework, Maze | Millersburg |
| --- | --- | --- | --- |
| Dec 1–25 | christmas | christmas (winter Maze) | christmas |
| Dec 26–Jan 30 | new-year | christmas (winter Maze) | winter |
| Jan 31–Feb 28 | winter | winter | winter |

The audit reads the same table: the folders must hold exactly its files, every
look a phase names must have art, and adding a world needs one budget line
(defaults folder, per-file ceiling, optional in-play limit).

**Ceilings.** Karasuki rooms 300 KiB, hub backgrounds 360 KiB, Millersburg
rooms 500 KiB (more detailed; 388–479 KiB at the same q75). In play, a
world's defaults plus the largest set one look shows (its own files plus the
ones it fills from) stay under 6.25 MiB for Karasuki and 12 MiB for
Millersburg. The `seasonal` directory has a 20 MiB ceiling and the 84 MiB
deployment cap counts every look. The seasonal ceiling was raised from 7.5 MiB
and the deployment cap from 64 MiB for Millersburg's Christmas and winter
rooms (December 2026; the winter rooms run 261–343 KiB, 4.57 MiB for the set). Subsequent art additions brought the
deployment cap to 80 MiB; Akiya raises it to 82 MiB,
and the Feed Booha rooms (nine pictures, 1.4 MiB) to 84 MiB. These limits measure what is
published, not what one student downloads. The old-iPad guardrail is the
decoded cache (current room plus direct exits), which a seasonal room does not
change because it replaces the default in the same image slot.

**On the device.** `sw.js` keeps each look in its own cache
(`booha-seasonal-<look>-v<N>`). Pages send `SEASONAL_KEEP` with the looks
today's calendar uses (never a `?look=` preview, never without the calendar
loaded); every other look's cache is deleted, so a device holds only the
current season. These caches survive app updates: bump the look's number in
`SEASONAL_ART_VERSIONS` when its files are replaced. A seasonal file that
isn't cached offline fails, and each world then shows its default art.

`tools/seasonal-art.py` builds the looks from PNG working images. It restores
the default room lighting through reusable greyscale masks in `tools/`, patches
the door of the January lights room 1 to remove the wreath (the December
wreath room is left as generated), and writes lossy WebP at quality 75 to the ignored
`Booha outputs/seasonal/` folder. Promote those built WebPs by copying them as
is; do not re-encode them. The tool still names its outputs by its old working
names: `lights/` rooms 2–15 and `lights-wreath/room_01` go to
`christmas/karasuki/`, `lights/room_01` to `new-year/karasuki/`, `lights/hub`
to `christmas/hub/`, and `snow/` to `winter/`. Source PNGs, masks, and review sheets stay outside
the deployed asset tree.

Its `hub` command builds the hub, homework and Maze backgrounds from named
inputs (`look:image=file`). It checks each file against the image it claims to
be, requires the Maze's glowing lines to stay in place (98% within 2 px inside
the authored maze area), keeps the hub background close to its default
brightness so buttons and text stay readable, and encodes the same way.

## Intro art

Intros are still pictures, not videos: one 1536×1024 picture per world per
look, a slow camera move, the title and an audio cue. Pictures live outside
`assets/img` (like Family Room) with their own budget, because the
`assets/img` total was already near its 64 MiB ceiling:

```text
assets/intro/default/<world>.webp     every world (required)
assets/intro/christmas/<world>.webp   December
assets/intro/new-year/<world>.webp    New Year (Utsuroba, Muenba and Akiya: Japanese year-end art)
assets/intro/winter/<world>.webp      winter
assets/intro/audio/<world>.m4a        the original intro cues, copied without re-encoding
```

Worlds: hub, maze, karasuki, happy-house, happy-house-inside (Mister Happy's
hall, the second shot), utsuroba, muenba, millersburg, grimmerglen, akiya. A
seasonal look may leave a world out: New Year then shows the Christmas
picture, and Christmas or winter show the default. The four looks use about
7.6 MiB, so the 10.5 MiB ceiling leaves room for New Year art for the other
worlds. Adding a look needs its folder in the audit first.

The intro look comes from the same calendar as the rooms: each phase's
`looks.intro` in `js/core/booha-skins.js` (Christmas through Dec 31, New Year
Jan 1–10, winter Jan 11–Feb 28), kept separate from the room looks.
`js/core/intro-config.js` keeps only each phase's snow. On devices, the
seasonal intro pictures (christmas, new-year, winter) share their season's
cache with the room art and leave with it; default pictures and the audio
cues stay in the general asset cache. Seasonal files cached in the general
cache before this change are moved into their look's cache on the update
(copied first, then removed), so a device keeps working offline. Room and intro
schedules overlap, so from Dec 26 to Jan 30 a device can hold all three looks
at once: a look's intro pictures leave only when the whole look falls out of
use, not at each intro date change. Every page that trims caches knows the
intro look and its fallbacks (`INTRO_FALLBACK` in
`js/core/seasonal-backgrounds.js`, kept identical to intro-config's
`FALLBACK` by tests/intro-player.test.cjs), so a page that never plays an
intro can't clear the intro's season.

Outros (`OUTROS` in `js/core/intro-config.js`) use the same player with story
captions. Their pictures stay with their own game (Booha Invaders:
`assets/invaders/outro-*.webp`, 1600×900, about 0.7 MiB) under the same
480 KiB per-picture ceiling, and their sound is made in code.

`tools/intro-art.py SOURCE_DIR` builds the pictures from PNGs named
`<world>_<look>.png` (`year_end` and `new_year` fill the new-year slot,
`happy_house_<look>_interior.png` is the hall) into the ignored
`Booha outputs/intro/` folder at WebP q80. q80 rather than q75 because the
camera starts 1.38× in, which enlarges compression artefacts. Promote the
built files by copying them as is. PNG masters stay in `_drafts/intro-art/`.

## File size budget

Student-facing code (`.js`, `.html` and `.css` outside `tests/` and `tools/`)
stays at or under **2,000 lines per file**. Smaller files are easier to read,
review and change safely, by hand or with AI help. The budget is enforced by
`tests/file-size-budget.test.cjs`, with the list in
`tests/file-size-budget.json`:

- **split-later:** large files that come down over time. Split a section into
  its own file when that area is being worked on, rather than on a schedule.
- **exception:** files documented as fine to stay large (self-contained
  arcade games and their level data, the Liar Machine page).

Each listed file has a ceiling (its size when listed plus 100 lines of
headroom, so small fixes still pass). Ceilings only go down: once a file is
200 or more lines under its ceiling, lower the ceiling; once it is under 2,000
lines, take it off the list. New files over 2,000 lines fail.

When a file is split, register its parts in `tests/source-families.json`.
Tests that check the file's code read it through `tests/lib/source-family.cjs`,
so moving code between the main file and its parts does not break them.

## Blitz pre-release check

Before shipping a Blitz visual or performance change, run the three games
with `?blitzdiag=1` and check the following in Chrome DevTools:

1. Use Performance CPU throttling at 6×, then 20×, and confirm the runtime
   tier settles to `reduced` or `minimal` without making the run unusable.
2. In Rendering, emulate `prefers-reduced-motion` and confirm the game stays
   readable, answerable, and restartable.
3. Use the device toolbar at `1024 × 600` landscape and confirm all six
   answers remain reachable; repeat at `1280 × 600` and `960 × 540`.
4. Verify a clean perfect run updates the HUB pill immediately, and a weekly
   reset updates it without requiring a tab switch or page reload.

The diagnostic overlay reports the active hardware/runtime tier, average frame
time, slow-frame ratio, and sample window. These checks complement the static
audits in `verify.sh`; they do not replace testing on a representative phone
or tablet when one is available.

## Trophy Case pass (2026-10-22)

The global image total moved from 50 MiB to 52 MiB, and it now counts every
PNG/JPG/GIF under `assets/img`, not only WebP. The ten unreferenced PNG
source originals (13 MB, all with WebP twins) were deleted from the repo; the
only remaining non-WebP raster is the 70 KB Juku logo, allowlisted with its
own ceiling.

The total is not what makes the app smooth. Frame time and memory come from
the per-file ceilings (700 KiB, 48 KiB for medals), per-directory budgets,
lossy-by-default encoding, lazy loading and the decoded-image cache limits
above. The total only bounds what a student downloads after visiting every
world, and the service worker never precaches world art in bulk. A small raise
for the new trophy art keeps every per-file and per-directory ceiling in place.

## Replacing art

Every committed version of a binary file remains in Git history unless
history is deliberately rewritten, whether the file is overwritten in place or
replaced under a new filename. A new filename protects students from stale
cached art; it does not keep the old version out of the repository. The way to
keep history small is fewer, more deliberate art swaps.

1. **Drafts stay out of Git.** Source masters, experiments and work-in-progress
   art live outside the repository or in the local-only, ignored `_drafts/`
   folder. Only finished art is promoted into the live asset tree.
2. **Batch art changes.** Group related replacements into one visual pass or
   release. Avoid tiny iterative swaps; replace art only when the improvement
   is worth another permanent copy in history.
3. **New filename for student-visible replacements.** When a replacement must
   reach iPads that may hold the old file in cache, give it a new filename
   rather than overwriting. Art not yet deployed to students can be
   overwritten.
4. **Update everything together.** Update every reference (HTML, JS, JSON).
   If replacing bytes at an existing cache-first URL, bump the matching
   `assets`, `decks` or seasonal-look version in `sw.js`. Profile art that
   carries `ART_REV` uses its own revision guard. HTML, JS, CSS, Talk Time news
   and Juku preflights revalidate online. Add or remove precache entries when
   applicable. Runtime assets under `/assets/` load through cache-first even
   when they are outside `CORE_ASSETS`.
5. **Check before committing.** Run `./verify.sh`; the asset-budget,
   tracked-file and video-loading guards must pass. Review the size of the
   change with `git diff --cached --stat` before committing art.
