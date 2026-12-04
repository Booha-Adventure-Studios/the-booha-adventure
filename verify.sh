#!/usr/bin/env bash
# ============================================================
#  The Booha Adventure — pre-deploy verification
#  Usage: ./verify.sh   (from repo root, before every push)
#  Exit 0 = automated checks passed. Exit 1 = fix something first.
# ============================================================
set -u
cd "$(dirname "$0")"

PASS=0; FAIL=0; WARN=0
ok()   { echo "  ✅ $1"; PASS=$((PASS+1)); }
bad()  { echo "  ❌ $1"; FAIL=$((FAIL+1)); }
warn() { echo "  ⚠️  $1"; WARN=$((WARN+1)); }

echo "🔍 Booha Adventure pre-deploy check"
echo "───────────────────────────────────"

# ── 1. JSON validity with explicit empty-file whitelist ──────
echo "[1/36] Content JSON validity"
json_bad=0; json_empty=0; json_ok=0
# No empty JSON placeholders remain (removed Nov 2026). Add a path here only
# with a reason, and name it in tests/verification-script-audit.cjs.
allowed_empty_json() {
  case "$1" in
    *) return 1 ;;
  esac
}
while IFS= read -r f; do
  compact=$(tr -d '[:space:]' < "$f")
  if [ -z "$compact" ]; then
    if allowed_empty_json "$f"; then
      json_empty=$((json_empty+1))
    else
      bad "unexpected empty JSON: $f"
      json_bad=$((json_bad+1))
    fi
  elif python3 -c "import json,sys; json.load(open(sys.argv[1]))" "$f" 2>/dev/null; then
    json_ok=$((json_ok+1))
  else
    bad "invalid JSON: $f"
    json_bad=$((json_bad+1))
  fi
done < <(find content data -name "*.json" 2>/dev/null)
if [ $json_bad -eq 0 ]; then
  ok "$json_ok JSON files valid ($json_empty explicitly whitelisted empty placeholders)"
fi

# ── 2. Service worker manifest: every CORE_FILES path exists ─
echo "[2/36] sw.js CORE_FILES exist on disk (addAll is all-or-nothing)"
sw_bad=0; sw_ok=0
while IFS= read -r rel; do
  [ -z "$rel" ] && continue
  path="${rel#/}"                    # strip leading slash
  [ -z "$path" ] && path="index.html" # `${BASE}/` root entry
  if [ -f "$path" ]; then
    sw_ok=$((sw_ok+1))
  else
    bad "sw.js lists missing file: $path"
    sw_bad=$((sw_bad+1))
  fi
done < <(sed -n '/const CORE_FILES = \[/,/\];/p' sw.js \
         | grep -oE '\$\{BASE\}/[^`]*' | sed 's|^\${BASE}/||')
[ $sw_bad -eq 0 ] && ok "$sw_ok precached files all present"

# ── 3. Independent cache version constants ──────────────────
echo "[3/36] Independent cache version validation"
cache_bad=0
cache_summary=""
for cache_kind in pages assets decks; do
  cache_versions=$(grep -oE "booha-${cache_kind}-[A-Za-z0-9-]+" sw.js \
                   | sed "s/booha-${cache_kind}-//" | sort -u)
  cache_count=$(printf '%s\n' "$cache_versions" | grep -c . || true)
  if [ "$cache_count" -eq 1 ]; then
    cache_summary="$cache_summary ${cache_kind}=$(printf '%s' "$cache_versions")"
  else
    cache_summary="$cache_summary ${cache_kind}=INVALID"
    cache_bad=1
  fi
done
if [ "$cache_bad" -eq 0 ]; then
  ok "independent cache versions valid:$cache_summary"
else
  bad "invalid cache version entries:$cache_summary"
fi

# ── 4. Cache bump reminder (needs git) ───────────────────────
echo "[4/36] Cache bump vs. changed files"
if git rev-parse --git-dir >/dev/null 2>&1; then
  changed=$(git diff HEAD --name-only 2>/dev/null; git diff --cached --name-only 2>/dev/null)
  # JavaScript is served network-first with the asset cache only as an
  # offline fallback. A JS-only change therefore does not require a cache
  # version bump; keep the reminder for cache-first/content-sensitive files.
  # Test manifests are not shipped content, so a tests/*.json-only change
  # should not produce a false cache-bump reminder.
  cache_relevant_changed=$(echo "$changed" | grep -vE '^tests/[^/]+\.json$' || true)
  cached_changed=$(echo "$cache_relevant_changed" | grep -cE '\.(html|css|json)$' || true)
  network_first_js_changed=$(echo "$changed" | grep -cE '\.m?js$' || true)
  sw_bumped=$(echo "$changed" | grep -c '^sw\.js$' || true)
  if [ "$cached_changed" -gt 0 ] && [ "$sw_bumped" -eq 0 ]; then
    warn "$cached_changed cached file(s) changed but sw.js untouched — did you bump the cache version?"
  elif [ "$network_first_js_changed" -gt 0 ] && [ "$sw_bumped" -eq 0 ]; then
    ok "$network_first_js_changed network-first JavaScript file(s) changed; cache bump not required"
  else
    ok "no bump needed, or sw.js already touched"
  fi
else
  warn "not a git repo here — skipping bump check"
fi

# ── 5. No leading-slash asset paths (GitHub Pages trap) ──────
echo "[5/36] Leading-slash paths"
ls_hits=$(grep -rnE 'src="/[^/t]|href="/[^/t]' --include="*.html" . 2>/dev/null \
          | grep -v '/the-booha-adventure/' | head -5)
if [ -z "$ls_hits" ]; then
  ok "no bad leading-slash paths"
else
  bad "leading-slash paths found:"; echo "$ls_hits" | sed 's/^/       /'
fi

# ── 6. Script order: calendar.js before core stack ───────────
echo "[6/36] calendar.js loads before core stack"
order_bad=0
while IFS= read -r page; do
  cal=$(grep -n 'calendar\.js' "$page" | head -1 | cut -d: -f1)
  core=$(grep -n 'adventure-core\.js' "$page" | head -1 | cut -d: -f1)
  if [ -n "$cal" ] && [ -n "$core" ] && [ "$cal" -gt "$core" ]; then
    bad "$page: calendar.js loads AFTER adventure-core.js"
    order_bad=$((order_bad+1))
  fi
done < <(grep -rlE 'adventure-core\.js' --include="*.html" . 2>/dev/null)
[ $order_bad -eq 0 ] && ok "script order correct on all core-stack pages"


# ── 7. Juku content validation ───────────────────────────────
echo "[7/36] juku.json content checks"
juku_files=$(find content -name "juku.json" 2>/dev/null)
if [ -z "$juku_files" ]; then
  warn "no juku.json files found"
else
  juku_bad=0; juku_ok=0
  while IFS= read -r f; do
    [ -z "$f" ] && continue
    if python3 - "$f" << 'PYEOF'
import json, re, sys
f = sys.argv[1]
try:
    d = json.load(open(f))
except Exception as e:
    print('       cannot parse:', e); sys.exit(1)
errs = []
is_pb = '/pb/' in f
kana = re.compile(r'^[\u3040-\u309F\u30A0-\u30FFー\s]+$')
weeks = d.get('weeks', [])
if [w.get('week') for w in weeks] != [1, 2, 3, 4]:
    errs.append('weeks must be exactly 1-4')
for w in weeks:
    wk = w.get('week', 0)
    lo, hi = (wk - 1) * 15 + 1, wk * 15
    ns = [x.get('n') for x in w.get('definitions', [])]
    if ns != list(range(lo, hi + 1)):
        errs.append(f'w{wk}: definition n range must be {lo}-{hi}')
    for x in w.get('definitions', []):
        if not x.get('pos'):
            errs.append(f'w{wk}: def n{x.get("n")} missing pos')
    p = w.get('passage', {})
    if 'mp3' in p or 'dictation' in p:
        errs.append(f'w{wk}: passage has mp3/dictation (no-juku-audio rule)')
    if not p.get('text') or not p.get('comprehension'):
        errs.append(f'w{wk}: passage needs text + comprehension')
    reads = [q for q in w.get('questions', []) if q.get('type') == 'read']
    for arr, lab in [(p.get('comprehension', []), 'comp'), (reads, 'read')]:
        for q in arr:
            if not (0 <= q.get('correct', -1) < len(q.get('choices', []))):
                errs.append(f'w{wk} {lab} n{q.get("n")}: correct index out of range')
            if len(set(q.get('choices', []))) != len(q.get('choices', [])):
                errs.append(f'w{wk} {lab} n{q.get("n")}: duplicate choices')
    qns = [q.get('n') for q in w.get('questions', [])]
    if qns != list(range(1, len(qns) + 1)):
        errs.append(f'w{wk}: question n not sequential from 1')
    for q in w.get('questions', []):
        t = q.get('type')
        if t == 'translate':
            if re.search(r'[.!?]$', q.get('en', '')):
                errs.append(f'w{wk} translate n{q.get("n")}: terminal punctuation in en')
            tw = set(x.lower() for x in q.get('en', '').split())
            dup = [e for e in q.get('extra', []) if e.lower() in tw]
            if dup:
                errs.append(f'w{wk} translate n{q.get("n")}: extra duplicates target {dup}')
        elif t == 'write':
            if not q.get('en', '').strip():
                errs.append(f'w{wk} write n{q.get("n")}: en must not be empty')
            if is_pb and not kana.match(q.get('jp', '')):
                errs.append(f'w{wk} write n{q.get("n")}: pb write prompt must be kana: {q.get("jp")}')
for e in errs:
    print('       ' + e)
sys.exit(1 if errs else 0)
PYEOF
    then juku_ok=$((juku_ok+1))
    else bad "juku.json checks failed: $f"; juku_bad=$((juku_bad+1)); fi
  done <<< "$juku_files"
  [ $juku_bad -eq 0 ] && ok "$juku_ok juku.json file(s) pass all content checks"
fi

# ── 8. Utsuroba reading contracts ───────────────────────────
echo "[8/36] Utsuroba episode audit"
if node tests/utsuroba-episode-audit.cjs >/dev/null 2>&1; then
  ok "Utsuroba episode data and answer contracts pass"
else
  bad "Utsuroba episode audit failed"
fi

echo "[9/36] Utsuroba resolver audit"
if node tests/utsuroba-resolver-audit.cjs >/dev/null 2>&1; then
  ok "Utsuroba Starter/Case/Deep runtime resolution contracts pass"
else
  bad "Utsuroba resolver audit failed"
fi

echo "[10/36] Utsuroba memory progress audit"
if node tests/utsuroba-memory-progress-audit.cjs >/dev/null 2>&1; then
  ok "Utsuroba Start/Fresh/Deep progress contracts pass"
else
  bad "Utsuroba memory progress audit failed"
fi

echo "[11/36] Utsuroba journal audit"
if node tests/utsuroba-journal-audit.cjs >/dev/null 2>&1; then
  ok "Utsuroba reading journal contracts pass"
else
  bad "Utsuroba journal audit failed"
fi

echo "[12/36] Muenba case audit"
if node tests/muenba-case-audit.cjs >/dev/null 2>&1; then
  ok "Muenba case order and English-only record contracts pass"
else
  bad "Muenba case audit failed"
fi

echo "[13/36] Muenba reading-lock audit"
if node tests/muenba-reading-lock-audit.cjs >/dev/null 2>&1; then
  ok "Muenba reading lock, review, penalty, and rhythm handoff contracts pass"
else
  bad "Muenba reading-lock audit failed"
fi

echo "[14/36] Muenba popup audit"
if node tests/muenba-popup-audit.cjs >/dev/null 2>&1; then
  ok "Muenba popup top anchoring and scroll-reset contracts pass"
else
  bad "Muenba popup audit failed"
fi

echo "[15/36] Muenba celebration audit"
if node tests/muenba-celebration-audit.cjs >/dev/null 2>&1; then
  ok "Muenba center dance and Hide lock contracts pass"
else
  bad "Muenba celebration audit failed"
fi

echo "[16/36] Muenba spawn audit"
if node tests/muenba-spawn-audit.cjs >/dev/null 2>&1; then
  ok "Muenba hunt-target spawn safety contracts pass"
else
  bad "Muenba spawn audit failed"
fi

echo "[17/36] Muenba return-threat audit"
if node tests/muenba-return-threat-audit.cjs >/dev/null 2>&1; then
  ok "Muenba return-trip Jerk escalation and cleanup contracts pass"
else
  bad "Muenba return-threat audit failed"
fi

echo "[18/36] Muenba Pass 17 regression audit"
if node tests/muenba-pass17-regression-audit.cjs >/dev/null 2>&1; then
  ok "Muenba Pass 17 integration contracts pass"
else
  bad "Muenba Pass 17 regression audit failed"
fi

echo "[19/36] Muenba 19H journey audit"
if node tests/muenba-journey-audit.cjs >/dev/null 2>&1; then
  ok "Muenba full hunt-to-reward journey contracts pass"
else
  bad "Muenba journey audit failed"
fi

echo "[20/36] Muenba 19I entry audit"
if node tests/muenba-entry-audit.cjs >/dev/null 2>&1; then
  ok "Muenba live page boot, portal, and cache wiring contracts pass"
else
  bad "Muenba entry audit failed"
fi

echo "[21/36] Muenba memory progress audit"
if node tests/muenba-memory-progress-audit.cjs >/dev/null 2>&1; then
  ok "Muenba memory migration and per-mode progress contracts pass"
else
  bad "Muenba memory progress audit failed"
fi

echo "[22/36] Muenba navigation audit"
if node tests/muenba-navigation-audit.cjs >/dev/null 2>&1; then
  ok "Muenba room entry and arrow reveal contracts pass"
else
  bad "Muenba navigation audit failed"
fi

echo "[23/36] Muenba ghost audit"
if node tests/muenba-ghost-audit.cjs >/dev/null 2>&1; then
  ok "Muenba ghost tension and carried-energy behavior pass"
else
  bad "Muenba ghost audit failed"
fi

echo "[24/36] Muenba audio audit"
if node tests/muenba-audio-audit.cjs >/dev/null 2>&1 && node tests/muenba-rhythm-performance-audit.cjs >/dev/null 2>&1 && node tests/muenba-rhythm-clarity-audit.cjs >/dev/null 2>&1; then
  ok "Muenba audio, rhythm performance, and clarity contracts pass"
else
  bad "Muenba audio, rhythm performance, or clarity audit failed"
fi

echo "[24A/36] Muenba rhythm balance audit"
if node tests/muenba-rhythm-balance-audit.cjs >/dev/null 2>&1; then
  ok "Muenba rhythm approach speed and decoy fairness contracts pass"
else
  bad "Muenba rhythm balance audit failed"
fi

echo "[24B/36] Muenba rhythm mode audit"
if node tests/muenba-rhythm-mode-audit.cjs >/dev/null 2>&1; then
  ok "Muenba rhythm touch, keyboard, practice, danger, and reduced-motion contracts pass"
else
  bad "Muenba rhythm mode audit failed"
fi

echo "[24C/36] Muenba handoff audit"
if node tests/muenba-handoff-audit.cjs >/dev/null 2>&1; then
  ok "Muenba case, danger, return-trip, cleanup, and reward handoff contracts pass"
else
  bad "Muenba handoff audit failed"
fi

echo "[24D/36] Muenba content integrity audit"
if node tests/muenba-content-integrity-audit.cjs >/dev/null 2>&1; then
  ok "Muenba room, ghost, case, asset, tier, and shared-data contracts pass"
else
  bad "Muenba content integrity audit failed"
fi

echo "[24E/36] Grimmerglen profile-link audit"
if node tests/grimmerglen-profile-link-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen profile link and dance-only lock contracts pass"
else
  bad "Grimmerglen profile-link audit failed"
fi

echo "[24F/36] Muenba room_01 gate audit"
if node tests/muenba-room-gate-audit.cjs >/dev/null 2>&1; then
  ok "Muenba hunt acceptance, room gate, and dance-only control contracts pass"
else
  bad "Muenba room_01 gate audit failed"
fi

echo "[25/36] Feed Booha level audit"
if node tests/feed-level-audit.cjs >/dev/null 2>&1; then
  ok "Feed Booha geometry and timing guardrails pass"
else
  bad "Feed Booha level audit failed"
fi

# ── 10. Feed Booha playability simulation ───────────────────
echo "[26/36] Feed Booha playability simulation"
if node tests/feed-playability-audit.cjs >/dev/null 2>&1; then
  ok "Feed Booha has a simulated successful feed path for all 50 levels"
else
  bad "Feed Booha playability simulation failed"
fi

echo "[27/36] UtsuCard 20A celebration audit"
if node tests/utsu-card-celebration-audit.cjs >/dev/null 2>&1; then
  ok "UtsuCard stable celebration foundation contracts pass"
else
  bad "UtsuCard celebration audit failed"
fi

echo "[28/36] Karasuki 20B Wanderer celebration audit"
if node tests/karasuki-wanderer-celebration-audit.cjs >/dev/null 2>&1; then
  ok "Karasuki Wanderer discovery celebration contracts pass"
else
  bad "Karasuki Wanderer celebration audit failed"
fi

echo "[29/36] Karasuki 20C return celebration audit"
if node tests/karasuki-wanderer-return-celebration-audit.cjs >/dev/null 2>&1; then
  ok "Karasuki Wanderer return celebration contracts pass"
else
  bad "Karasuki return celebration audit failed"
fi

echo "[30/36] Karasuki 20D Nuppi furigana audit"
if node tests/karasuki-nuppi-furigana-audit.cjs >/dev/null 2>&1; then
  ok "Karasuki Nuppi furigana contracts pass"
else
  bad "Karasuki Nuppi furigana audit failed"
fi

echo "[31/36] Karasuki 20E Observer audit"
if node tests/karasuki-observer-audit.cjs >/dev/null 2>&1; then
  ok "Karasuki Observer upgrade contracts pass"
else
  bad "Karasuki Observer audit failed"
fi

echo "[32/36] Karasuki 20F celebration audio audit"
if node tests/karasuki-celebration-audio-audit.cjs >/dev/null 2>&1; then
  ok "Karasuki celebration audio contracts pass"
else
  bad "Karasuki celebration audio audit failed"
fi

echo "[33/36] Karasuki 20G integration regression audit"
if node tests/karasuki-celebration-regression-audit.cjs >/dev/null 2>&1; then
  ok "Karasuki celebration integration contracts pass"
else
  bad "Karasuki celebration integration audit failed"
fi

echo "[34/36] Karasuki 20H visual audit"
if node tests/karasuki-celebration-visual-audit.cjs >/dev/null 2>&1; then
  ok "Karasuki celebration visual contracts pass"
else
  bad "Karasuki celebration visual audit failed"
fi

echo "[35/36] Karasuki 20I popup foreground audit"
if node tests/karasuki-popup-foreground-audit.cjs >/dev/null 2>&1; then
  ok "Karasuki popup foreground and Nuppi contracts pass"
else
  bad "Karasuki popup foreground audit failed"
fi

echo "[transition] Karasuki Grimmerglen exit audit"
if node tests/karasuki-grimmerglen-transition-audit.cjs >/dev/null 2>&1; then
  ok "Karasuki Grimmerglen popup freeze and single-exit contracts pass"
else
  bad "Karasuki Grimmerglen transition audit failed"
fi

echo "[performance] Grimmerglen collectible image lifecycle audit"
if node tests/grimmerglen-collectible-image-lifecycle-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen collectible art loads on demand"
else
  bad "Grimmerglen collectible image lifecycle audit failed"
fi

echo "[36/36] Karasuki 20J Wanderer consistency audit"
if node tests/karasuki-wanderer-consistency-audit.cjs >/dev/null 2>&1; then
  ok "Karasuki Wanderer consistency contracts pass"
else
  bad "Karasuki Wanderer consistency audit failed"
fi

echo "[37/37] Popup procedural audio audit"
if node tests/popup-sfx-audit.cjs >/dev/null 2>&1; then
  ok "shared popup and click audio contracts pass"
else
  bad "popup procedural audio audit failed"
fi

echo "[38/38] Karasuki 21A weekly Wanderer popup audit"
if node tests/karasuki-wanderer-weekly-popup-audit.cjs >/dev/null 2>&1; then
  ok "weekly Wanderer popup cadence contracts pass"
else
  bad "weekly Wanderer popup audit failed"
fi

echo "[39/39] Karasuki 21B Wanderer mobile audit"
if node tests/karasuki-wanderer-mobile-audit.cjs >/dev/null 2>&1; then
  ok "Wanderer mobile popup contracts pass"
else
  bad "Wanderer mobile popup audit failed"
fi

echo "[40/40] UtsuCard 21C celebration accessibility audit"
if node tests/utsu-card-celebration-a11y-audit.cjs >/dev/null 2>&1; then
  ok "celebration modal accessibility contracts pass"
else
  bad "celebration modal accessibility audit failed"
fi

echo "[41/41] UtsuCard 21D celebration containment audit"
if node tests/utsu-card-celebration-containment-audit.cjs >/dev/null 2>&1; then
  ok "celebration modal containment contracts pass"
else
  bad "celebration modal containment audit failed"
fi

echo "[42/42] UtsuCard 21E celebration mobile audit"
if node tests/utsu-card-celebration-mobile-audit.cjs >/dev/null 2>&1; then
  ok "celebration modal mobile contracts pass"
else
  bad "celebration modal mobile audit failed"
fi

echo "[43/43] Index 22A+22B image performance audit"
if node tests/index-performance-audit.cjs >/dev/null 2>&1; then
  ok "index WebP and asset precache contracts pass"
else
  bad "index image performance audit failed"
fi

echo "[44/44] Index 22C CSS and image hint audit"
if node tests/index-css-hints-audit.cjs >/dev/null 2>&1; then
  ok "index CSS and decoding hint contracts pass"
else
  bad "index CSS and image hint audit failed"
fi

echo "[45/45] Index 22D WebAudio SFX audit"
if node tests/index-sfx-audit.cjs >/dev/null 2>&1; then
  ok "index WebAudio button contracts pass"
else
  bad "index WebAudio SFX audit failed"
fi

echo "[46/46] Index 22E final performance/runtime audit"
if node tests/index-final-audit.cjs >/dev/null 2>&1; then
  ok "index final performance and runtime guardrails pass"
else
  bad "index final performance/runtime audit failed"
fi

echo "[47/47] Maze 23A WebP asset audit"
if node tests/maze-performance-audit.cjs >/dev/null 2>&1; then
  ok "Maze WebP asset contracts pass"
else
  bad "Maze WebP asset audit failed"
fi

echo "[48/48] Maze 23B deferred image-loading audit"
if node tests/maze-image-loading-audit.cjs >/dev/null 2>&1; then
  ok "Maze deferred image-loading contracts pass"
else
  bad "Maze deferred image-loading audit failed"
fi

echo "[49/49] Maze 23C deferred media-loading audit"
if node tests/maze-media-loading-audit.cjs >/dev/null 2>&1; then
  ok "Maze deferred media-loading contracts pass"
else
  bad "Maze deferred media-loading audit failed"
fi

echo "[50/50] Maze 23D travel audit"
if node tests/maze-travel-audit.cjs >/dev/null 2>&1; then
  ok "Maze automatic travel contracts pass"
else
  bad "Maze travel audit failed"
fi

echo "[51/51] Maze 23E arrival celebration audit"
if node tests/maze-arrival-audit.cjs >/dev/null 2>&1; then
  ok "Maze arrival celebration contracts pass"
else
  bad "Maze arrival celebration audit failed"
fi

echo "[52/52] Maze PNG retirement audit"
if node tests/png-retirement-audit.cjs >/dev/null 2>&1; then
  ok "Maze PNG retirement contracts pass"
else
  bad "Maze PNG retirement audit failed"
fi

echo "[53/53] Karasuki 24A room WebP audit"
if node tests/karasuki-room-webp-audit.cjs >/dev/null 2>&1; then
  ok "Karasuki room WebP contracts pass"
else
  bad "Karasuki room WebP audit failed"
fi

echo "[54/54] Karasuki 24B wanderer WebP audit"
if node tests/karasuki-wanderer-webp-audit.cjs >/dev/null 2>&1; then
  ok "Karasuki wanderer WebP contracts pass"
else
  bad "Karasuki wanderer WebP audit failed"
fi

echo "[55/55] Karasuki 24C Observer WebP audit"
if node tests/karasuki-observer-webp-audit.cjs >/dev/null 2>&1; then
  ok "Karasuki Observer WebP contracts pass"
else
  bad "Karasuki Observer WebP audit failed"
fi

echo "[56/56] Karasuki 24D Observer dedupe audit"
if node tests/karasuki-observer-dedupe-audit.cjs >/dev/null 2>&1; then
  ok "Karasuki Observer dedupe contracts pass"
else
  bad "Karasuki Observer dedupe audit failed"
fi

echo "[57/57] Karasuki 24E supporting-art WebP audit"
if node tests/karasuki-supporting-webp-audit.cjs >/dev/null 2>&1; then
  ok "Karasuki supporting-art WebP contracts pass"
else
  bad "Karasuki supporting-art WebP audit failed"
fi

echo "[58/58] Karasuki 24F discovery-gold audit"
if node tests/karasuki-wanderer-discovery-gold-audit.cjs >/dev/null 2>&1; then
  ok "Karasuki discovery-gold contracts pass"
else
  bad "Karasuki discovery-gold audit failed"
fi

echo "[59/59] Utsuroba 25A room WebP audit"
if node tests/utsuroba-room-webp-audit.cjs >/dev/null 2>&1; then
  ok "Utsuroba room WebP contracts pass"
else
  bad "Utsuroba room WebP audit failed"
fi

echo "[60/60] Utsuroba 25B drifter WebP audit"
if node tests/utsuroba-drifter-webp-audit.cjs >/dev/null 2>&1; then
  ok "Utsuroba drifter WebP contracts pass"
else
  bad "Utsuroba drifter WebP audit failed"
fi

echo "[61/61] Utsuroba 25C image-loading audit"
if node tests/utsuroba-image-loading-audit.cjs >/dev/null 2>&1; then
  ok "Utsuroba image-loading contracts pass"
else
  bad "Utsuroba image-loading audit failed"
fi

echo "[62/62] Utsuroba 25D dance WebP audit"
if node tests/utsuroba-dance-webp-audit.cjs >/dev/null 2>&1; then
  ok "Utsuroba dance WebP contracts pass"
else
  bad "Utsuroba dance WebP audit failed"
fi

echo "[63/67] Muenba 26A room WebP audit"
if node tests/muenba-room-webp-audit.cjs >/dev/null 2>&1; then
  ok "Muenba room WebP contracts pass"
else
  bad "Muenba room WebP audit failed"
fi

echo "[64/67] Muenba 26B ghost WebP audit"
if node tests/muenba-ghost-webp-audit.cjs >/dev/null 2>&1; then
  ok "Muenba ghost WebP contracts pass"
else
  bad "Muenba ghost WebP audit failed"
fi

echo "[65/67] Muenba 26C supporting-art WebP audit"
if node tests/muenba-supporting-webp-audit.cjs >/dev/null 2>&1; then
  ok "Muenba supporting-art WebP contracts pass"
else
  bad "Muenba supporting-art WebP audit failed"
fi

echo "[66/67] Muenba 26D media-loading audit"
if node tests/muenba-media-loading-audit.cjs >/dev/null 2>&1; then
  ok "Muenba media-loading contracts pass"
else
  bad "Muenba media-loading audit failed"
fi

echo "[67/67] Muenba 26F danger-audio audit"
if node tests/muenba-danger-audio-audit.cjs >/dev/null 2>&1; then
  ok "Muenba danger-audio contracts pass"
else
  bad "Muenba danger-audio audit failed"
fi

echo "[68/68] Muenba 27A orientation audit"
if node tests/muenba-orientation-audit.cjs >/dev/null 2>&1; then
  ok "Muenba orientation contracts pass"
else
  bad "Muenba orientation audit failed"
fi

echo "[69/69] Muenba 27B popup-top audit"
if node tests/muenba-popup-top-audit.cjs >/dev/null 2>&1; then
  ok "Muenba popup-top contracts pass"
else
  bad "Muenba popup-top audit failed"
fi

echo "[70/70] Muenba 27C portrait-popup audit"
if node tests/muenba-portrait-popup-audit.cjs >/dev/null 2>&1; then
  ok "Muenba portrait-popup contracts pass"
else
  bad "Muenba portrait-popup audit failed"
fi

echo "[71/71] Muenba 27D rhythm-portrait audit"
if node tests/muenba-rhythm-portrait-audit.cjs >/dev/null 2>&1; then
  ok "Muenba rhythm-portrait contracts pass"
else
  bad "Muenba rhythm-portrait audit failed"
fi

echo "[72/72] Muenba 27E landscape-return audit"
if node tests/muenba-landscape-return-audit.cjs >/dev/null 2>&1; then
  ok "Muenba landscape-return contracts pass"
else
  bad "Muenba landscape-return audit failed"
fi

echo "[73/73] Muenba 27F mobile-surface audit"
if node tests/muenba-mobile-surface-audit.cjs >/dev/null 2>&1; then
  ok "Muenba mobile-surface contracts pass"
else
  bad "Muenba mobile-surface audit failed"
fi

echo "[74/74] Muenba 27G visual-viewport audit"
if node tests/muenba-visual-viewport-audit.cjs >/dev/null 2>&1; then
  ok "Muenba visual-viewport contracts pass"
else
  bad "Muenba visual-viewport audit failed"
fi

echo "[74A/75] Muenba Pass 4 viewport audit"
if node tests/muenba-pass4-viewport-audit.cjs >/dev/null 2>&1; then
  ok "Muenba visible-viewport shell and stage-fit contracts pass"
else
  bad "Muenba Pass 4 viewport audit failed"
fi

echo "[74B/76] Muenba Pass 5 touch-target audit"
if node tests/muenba-pass5-touch-target-audit.cjs >/dev/null 2>&1; then
  ok "Muenba final mobile touch-target contracts pass"
else
  bad "Muenba Pass 5 touch-target audit failed"
fi

echo "[75/75] Muenba scream asset audit"
if node tests/muenba-scream-assets-audit.cjs >/dev/null 2>&1; then
  ok "Muenba scream assets pass"
else
  bad "Muenba scream asset audit failed"
fi

echo "[76/76] Muenba scream loader audit"
if node tests/muenba-scream-loader-audit.cjs >/dev/null 2>&1; then
  ok "Muenba scream loader contracts pass"
else
  bad "Muenba scream loader audit failed"
fi

echo "[77/77] Muenba authored-scream behavior audit"
if node tests/muenba-authored-scream-behavior-audit.cjs >/dev/null 2>&1; then
  ok "Muenba authored-scream behavior contracts pass"
else
  bad "Muenba authored-scream behavior audit failed"
fi

echo "[78/78] Muenba visibility-audio audit"
if node tests/muenba-visibility-audio-audit.cjs >/dev/null 2>&1; then
  ok "Muenba visibility-audio contracts pass"
else
  bad "Muenba visibility-audio audit failed"
fi

echo "[79/79] Muenba popup-SFX audit"
if node tests/muenba-popup-sfx-audit.cjs >/dev/null 2>&1; then
  ok "Muenba popup-SFX contracts pass"
else
  bad "Muenba popup-SFX audit failed"
fi

echo "[80/80] Muenba scream loudness audit"
if node tests/muenba-scream-volume-audit.cjs >/dev/null 2>&1; then
  ok "Muenba scream loudness pass"
else
  bad "Muenba scream loudness audit failed"
fi

echo "[81/81] Grimmerglen Pass 8 audit"
if node tests/grimmerglen-pass8-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen room placement, pickup, typing, and cache contracts pass"
else
  bad "Grimmerglen Pass 8 audit failed"
fi

echo "[82/82] Grimmerglen Pass 9B audit"
if node tests/grimmerglen-pass9b-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen weekly introduction gating contracts pass"
else
  bad "Grimmerglen Pass 9B audit failed"
fi

echo "[83/83] Grimmerglen Pass 9C audit"
if node tests/grimmerglen-pass9c-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen help/tutorial/navigation contracts pass"
else
  bad "Grimmerglen Pass 9C audit failed"
fi

echo "[84/84] Grimmerglen Pass 9D audit"
if node tests/grimmerglen-pass9d-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen Marietta ordering, persistence, and weekly reset contracts pass"
else
  bad "Grimmerglen Pass 9D audit failed"
fi

echo "[85/85] Grimmerglen Pass 9E audit"
if node tests/grimmerglen-pass9e-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen weekly shortcut, world gate, and DEV coordinate contracts pass"
else
  bad "Grimmerglen Pass 9E audit failed"
fi

echo "[86/93] Grimmerglen Pass 9F memory-return audit"
if node tests/grimmerglen-pass9f-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen repeated-hint and final-memory replay contracts pass"
else
  bad "Grimmerglen Pass 9F memory-return audit failed"
fi

echo "[87/93] Grimmerglen Pass 9G pose and answer-order audit"
if node tests/grimmerglen-pass9g-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen waiting-pose and shuffled-answer contracts pass"
else
  bad "Grimmerglen Pass 9G pose and answer-order audit failed"
fi

echo "[88/93] Grimmerglen Pass 9H final-memory celebration audit"
if node tests/grimmerglen-pass9h-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen final celebration, replay, dance, and deferred-hint contracts pass"
else
  bad "Grimmerglen Pass 9H final-memory celebration audit failed"
fi

echo "[regression] Grimmerglen reload-state audit"
if node tests/grimmerglen-reload-state-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen accepted quests survive leave/reload and new weeks relock exits"
else
  bad "Grimmerglen reload-state audit failed"
fi

echo "[89/94] Grimmerglen Pass 9I leaf-vignette audit"
if node tests/grimmerglen-pass9i-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen denser small-leaf vignette and opacity-variation contracts pass"
else
  bad "Grimmerglen Pass 9I leaf-vignette audit failed"
fi

echo "[90/95] Grimmerglen Pass 9J mobile object visibility audit"
if node tests/grimmerglen-pass9j-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen mobile object viewport-safety contracts pass"
else
  bad "Grimmerglen Pass 9J mobile object visibility audit failed"
fi

echo "[90A/95] Grimmerglen Pass 1 mobile target audit"
if node tests/grimmerglen-pass1-mobile-target-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen small-device visual and touch-target contracts pass"
else
  bad "Grimmerglen Pass 1 mobile target audit failed"
fi

echo "[90B/95] Grimmerglen Pass 2 viewport audit"
if node tests/grimmerglen-pass2-viewport-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen visible-viewport sizing contracts pass"
else
  bad "Grimmerglen Pass 2 viewport audit failed"
fi

echo "[90C/95] Grimmerglen Pass 3 mobile-surface audit"
if node tests/grimmerglen-pass3-mobile-surface-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen compact popup and touch-surface contracts pass"
else
  bad "Grimmerglen Pass 3 mobile-surface audit failed"
fi

echo "[90D/95] Grimmerglen Pass 4 mobile-typing audit"
if node tests/grimmerglen-pass4-mobile-typing-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen mobile typing and keyboard contracts pass"
else
  bad "Grimmerglen Pass 4 mobile-typing audit failed"
fi

echo "[90E/95] Grimmerglen Pass 5 orientation audit"
if node tests/grimmerglen-pass5-orientation-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen phone orientation and safe-area contracts pass"
else
  bad "Grimmerglen Pass 5 orientation audit failed"
fi

echo "[90F/95] Grimmerglen Pass 6 performance audit"
if node tests/grimmerglen-pass6-performance-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen modal render-pause and adaptive performance contracts pass"
else
  bad "Grimmerglen Pass 6 performance audit failed"
fi

echo "[90G/95] Utsuroba Pass 1 viewport audit"
if node tests/utsuroba-pass1-viewport-audit.cjs >/dev/null 2>&1; then
  ok "Utsuroba visible-viewport, safe-area, and phone orientation contracts pass"
else
  bad "Utsuroba Pass 1 viewport audit failed"
fi

echo "[90H/95] Utsuroba Pass 2 popup audit"
if node tests/utsuroba-pass2-popup-audit.cjs >/dev/null 2>&1; then
  ok "Utsuroba popup touch, scroll, and focus contracts pass"
else
  bad "Utsuroba Pass 2 popup audit failed"
fi

echo "[90I/95] Utsuroba Pass 3 performance audit"
if node tests/utsuroba-pass3-performance-audit.cjs >/dev/null 2>&1; then
  ok "Utsuroba touch DPR and modal frame-loop contracts pass"
else
  bad "Utsuroba Pass 3 performance audit failed"
fi

echo "[90J/95] Pass 9 mobile/input regression audit"
if node tests/mobile-input-regression-audit.cjs >/dev/null 2>&1; then
  ok "Cross-world visible-viewport and mobile input contracts pass"
else
  bad "Pass 9 mobile/input regression audit failed"
fi

echo "[91/96] Grimmerglen Pass 10A release-entrance audit"
if node tests/grimmerglen-pass10a-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen live entrance, locked arrow, sparkle, and popup contracts pass"
else
  bad "Grimmerglen Pass 10A release-entrance audit failed"
fi

echo "[92/97] Grimmerglen Pass 10B profile-doorway audit"
if node tests/grimmerglen-pass10b-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen room_01 profile doorway and glowing G contracts pass"
else
  bad "Grimmerglen Pass 10B profile-doorway audit failed"
fi

echo "[93/98] Grimmerglen Pass 10C return-handoff audit"
if node tests/grimmerglen-pass10c-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen room_14 return-handoff contracts pass"
else
  bad "Grimmerglen Pass 10C return-handoff audit failed"
fi

echo "[weekly] Grimmerglen Pass 10D content/accessibility audit"
if node tests/grimmerglen-pass10d-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen typing furigana and Ticket station-content contracts pass"
else
  bad "Grimmerglen Pass 10D content/accessibility audit failed"
fi

echo "[weekly] Grimmerglen Pass 10E quest-visibility audit"
if node tests/grimmerglen-pass10e-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen quest-gated memories, final replay, and remaining-item cues pass"
else
  bad "Grimmerglen Pass 10E quest-visibility audit failed"
fi

echo "[weekly] Grimmerglen Pass 10F dance-lock audit"
if node tests/grimmerglen-pass10f-dance-lock-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen dance locks exits, return navigation, and profile doorway access"
else
  bad "Grimmerglen Pass 10F dance-lock audit failed"
fi

echo "[content] Grimmerglen Content Pass 1 audit"
if node tests/grimmerglen-content-pass1-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen Starter, Case, and Deep authoring records pass"
else
  bad "Grimmerglen Content Pass 1 audit failed"
fi

echo "[content] Grimmerglen Content Pass 2 wiring audit"
if node tests/grimmerglen-content-pass2-wiring-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen tiered content is wired to quest, replay, and profile surfaces"
else
  bad "Grimmerglen Content Pass 2 wiring audit failed"
fi

echo "[content] Grimmerglen Pass 3 difficulty audit"
if node tests/grimmerglen-pass3-difficulty-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen Starter, Case, and Deep difficulty progression is clear"
else
  bad "Grimmerglen Pass 3 difficulty audit failed"
fi

echo "[content] Grimmerglen Pass 4 QA audit"
if node tests/grimmerglen-pass4-qa-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen 24-tier content and answer matrix is clean"
else
  bad "Grimmerglen Pass 4 QA audit failed"
fi

echo "[content] Grimmerglen selector Pass 1 audit"
if node tests/grimmerglen-tier-selector-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen saved memory-tier selector is in the profile"
else
  bad "Grimmerglen selector Pass 1 audit failed"
fi

echo "[weekly] Grimmerglen tier-progress Pass 2 audit"
if node tests/grimmerglen-tier-progress-schema-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen Starter/Case/Deep weekly buckets migrate and reset safely"
else
  bad "Grimmerglen tier-progress Pass 2 audit failed"
fi

echo "[weekly] Grimmerglen tier-routing Pass 3 audit"
if node tests/grimmerglen-tier-routing-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen selected tier routes live content and weekly progress"
else
  bad "Grimmerglen tier-routing Pass 3 audit failed"
fi

echo "[weekly] Grimmerglen tier-profile Pass 4 audit"
if node tests/grimmerglen-tier-profile-state-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen profile shows independent weekly tier states"
else
  bad "Grimmerglen tier-profile Pass 4 audit failed"
fi

echo "[weekly] Grimmerglen tier-lifecycle Pass 5 audit"
if node tests/grimmerglen-tier-lifecycle-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen tier isolation survives reload and weekly rollover"
else
  bad "Grimmerglen tier-lifecycle Pass 5 audit failed"
fi

echo "[weekly] Grimmerglen tier-readiness Pass 6 audit"
if node tests/grimmerglen-tier-readiness-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen completed tiers recommend the next challenge without locking choice"
else
  bad "Grimmerglen tier-readiness Pass 6 audit failed"
fi

echo "[profile] Grimmerglen profile counters audit"
if node tests/grimmerglen-profile-counters-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen lifetime profile cards use plain running totals"
else
  bad "Grimmerglen profile counters audit failed"
fi

echo "[visual] Grimmerglen arrow glow audit"
if node tests/grimmerglen-arrow-glow-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen exit arrows use a stronger halo and crisp directional core"
else
  bad "Grimmerglen arrow glow audit failed"
fi

echo "[regression] Grimmerglen Pass 4 audit"
if node tests/grimmerglen-pass4-regression-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen counters, profile totals, weekly separation, and arrow glow remain intact"
else
  bad "Grimmerglen Pass 4 regression audit failed"
fi

echo "[lifetime] Grimmerglen lifetime counters audit"
if node tests/grimmerglen-lifetime-counters-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen lifetime counters migrate, increment, and survive weekly reset"
else
  bad "Grimmerglen lifetime counters audit failed"
fi

echo "[content] Grimmerglen memory-assistance audit"
if node tests/grimmerglen-memory-assistance-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen memory returns use full, partial, and hint-only assistance"
else
  bad "Grimmerglen memory-assistance audit failed"
fi

echo "[94/98] Grimmerglen navigation audit"
if node tests/grimmerglen-navigation-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen grid links, boundary arrows, and help-gated movement contracts pass"
else
  bad "Grimmerglen navigation audit failed"
fi

echo "[95/98] Calendar fifth-week audit"
if node tests/calendar-week-audit.cjs >/dev/null 2>&1; then
  ok "Calendar Sunday boundary and repeat-week occurrence contracts pass"
else
  bad "Calendar fifth-week audit failed"
fi

echo "[96/98] Weekly rollover audit"
if node tests/weekly-rollover-audit.cjs >/dev/null 2>&1; then
  ok "Occurrence-based weekly reset and permanent-state preservation pass"
else
  bad "Weekly rollover audit failed"
fi

echo "[seasonal] Grubb Karasuki art guard"
if node tests/grubb-karasuki-art-guard.cjs >/dev/null 2>&1; then
  ok "Karasuki's floating Grubb matches the start-screen Grubb"
else
  bad "Grubb Karasuki art guard failed (re-export the Karasuki copy from static.webp)"
fi

echo "[weekly] Batty Booha weekly unlock audit"
if node tests/batty-booha-weekly-audit.cjs >/dev/null 2>&1; then
  ok "Batty Booha unlocks, relocks, and can be earned again each week"
else
  bad "Batty Booha weekly unlock audit failed"
fi

echo "[97/98] Weekly occurrence consumer audit"
if node tests/weekly-occurrence-consumers-audit.cjs >/dev/null 2>&1; then
  ok "All weekly consumers distinguish repeated Week 4 occurrences"
else
  bad "Weekly occurrence consumer audit failed"
fi

echo "[98/98] Weekly boundary refresh audit"
if node tests/weekly-boundary-refresh-audit.cjs >/dev/null 2>&1; then
  ok "Live page-boundary rollover resets exactly once"
else
  bad "Weekly boundary refresh audit failed"
fi

echo "[weekly] Weekly replay schema audit"
if node tests/weekly-replay-schema-audit.cjs >/dev/null 2>&1; then
  ok "Occurrence-scoped world schema and lifetime preservation pass"
else
  bad "Weekly replay schema audit failed"
fi

echo "[weekly] Weekly live-refresh audit"
if node tests/weekly-live-refresh-audit.cjs >/dev/null 2>&1; then
  ok "Live weekly reset refresh contracts pass"
else
  bad "Weekly live-refresh audit failed"
fi

echo "[weekly] Utsuroba weekly replay audit"
if node tests/utsuroba-weekly-replay-audit.cjs >/dev/null 2>&1; then
  ok "Utsuroba weekly replay contracts pass"
else
  bad "Utsuroba weekly replay audit failed"
fi

echo "[weekly] Muenba weekly replay audit"
if node tests/muenba-weekly-replay-audit.cjs >/dev/null 2>&1; then
  ok "Muenba weekly replay contracts pass"
else
  bad "Muenba weekly replay audit failed"
fi

echo "[weekly] Muenba target recovery audit"
if node tests/muenba-target-recovery-audit.cjs >/dev/null 2>&1; then
  ok "Muenba accepted-hunt target recovery contracts pass"
else
  bad "Muenba target recovery audit failed"
fi

echo "[weekly] Muenba target consistency audit"
if node tests/muenba-target-consistency-audit.cjs >/dev/null 2>&1; then
  ok "Muenba Pass 6 target consistency contracts pass"
else
  bad "Muenba target consistency audit failed"
fi

echo "[weekly] Muenba profile weekly audit"
if node tests/muenba-profile-weekly-audit.cjs >/dev/null 2>&1; then
  ok "Muenba weekly versus lifetime profile labels pass"
else
  bad "Muenba profile weekly audit failed"
fi

echo "[profile] Muenba Pass A1 profile audit"
if node tests/muenba-profile-a1-audit.cjs >/dev/null 2>&1; then
  ok "Muenba compact case-record and spoiler-safe profile contracts pass"
else
  bad "Muenba Pass A1 profile audit failed"
fi

echo "[profile] Muenba Pass A2 profile audit"
if node tests/muenba-profile-a2-audit.cjs >/dev/null 2>&1; then
  ok "Muenba compact ghost-card and current-memory contracts pass"
else
  bad "Muenba Pass A2 profile audit failed"
fi

echo "[profile] Muenba Pass A3 profile audit"
if node tests/muenba-profile-a3-audit.cjs >/dev/null 2>&1; then
  ok "Muenba concise lifetime-stat and weekly-summary contracts pass"
else
  bad "Muenba Pass A3 profile audit failed"
fi

echo "[profile] Muenba world-access audit"
if node tests/muenba-profile-access-audit.cjs >/dev/null 2>&1; then
  ok "Muenba physical entrance, status, and Nuppi asset contracts pass"
else
  bad "Muenba world-access audit failed"
fi

echo "[popup] Muenba Pass B popup-shell audit"
if node tests/muenba-popup-b-audit.cjs >/dev/null 2>&1; then
  ok "Muenba single-scroll popup and responsive rhythm-shell contracts pass"
else
  bad "Muenba Pass B popup-shell audit failed"
fi

echo "[language] Muenba Pass C language-consistency audit"
if node tests/muenba-language-consistency-audit.cjs >/dev/null 2>&1; then
  ok "Muenba bilingual instructional and status contracts pass"
else
  bad "Muenba Pass C language-consistency audit failed"
fi

echo "[weekly] Muenba tier-routing audit"
if node tests/muenba-tier-routing-audit.cjs >/dev/null 2>&1; then
  ok "Muenba selected-tier completion and case routing pass"
else
  bad "Muenba tier-routing audit failed"
fi

echo "[weekly] Utsuroba profile weekly audit"
if node tests/utsuroba-profile-weekly-audit.cjs >/dev/null 2>&1; then
  ok "Utsuroba weekly versus lifetime profile labels pass"
else
  bad "Utsuroba profile weekly audit failed"
fi

echo "[weekly] Grimmerglen weekly replay audit"
if node tests/grimmerglen-weekly-replay-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen weekly replay contracts pass"
else
  bad "Grimmerglen weekly replay audit failed"
fi

echo "[weekly] Grimmerglen profile weekly audit"
if node tests/grimmerglen-profile-weekly-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen weekly versus lifetime profile labels pass"
else
  bad "Grimmerglen profile weekly audit failed"
fi

echo "[weekly] Sync weekly-world audit"
if node tests/sync-weekly-world-emptiness-audit.cjs >/dev/null 2>&1; then
  ok "Weekly world sync visibility contracts pass"
else
  bad "Sync weekly-world audit failed"
fi

echo "[sync] Session restore audit"
if node tests/sync-session-restore-audit.cjs >/dev/null 2>&1; then
  ok "Bounded same-tab restore contracts pass"
else
  bad "Sync session-restore audit failed"
fi

echo "[sync] Session restore runtime test"
if node tests/sync-session-restore-runtime.test.cjs >/dev/null 2>&1; then
  ok "Session restore keeps both blobs after successive marks"
else
  bad "Sync session-restore runtime test failed"
fi

echo "[popup] Grimmerglen popup runtime test"
if node tests/grimmerglen-popup-runtime.test.cjs >/dev/null 2>&1; then
  ok "Repeated Grimmerglen popup opens are deduplicated"
else
  bad "Grimmerglen popup runtime test failed"
fi

echo "[popup] Karasuki Grimmerglen portal runtime test"
if node tests/karasuki-grimmerglen-portal-runtime.test.cjs >/dev/null 2>&1; then
  ok "Karasuki Grimmerglen portal popup opens are deduplicated"
else
  bad "Karasuki Grimmerglen portal runtime test failed"
fi

echo "[service-worker] Pass 1 precache resilience audit"
if node tests/service-worker-precache-audit.cjs >/dev/null 2>&1; then
  ok "Service-worker install and runtime precache resilience contracts pass"
else
  bad "Service-worker Pass 1 precache resilience audit failed"
fi

echo "[service-worker] Pass 3 HTML/JavaScript coherence audit"
if node tests/service-worker-coherence-audit.cjs >/dev/null 2>&1; then
  ok "Service-worker JavaScript network-first coherence contracts pass"
else
  bad "Service-worker Pass 3 HTML/JavaScript coherence audit failed"
fi

echo "[transitions] Room-transition readiness audit"
if node tests/room-transition-readiness-audit.cjs >/dev/null 2>&1; then
  ok "Room-transition cache, decode-gate, and canvas-motion contracts pass"
else
  bad "Room-transition readiness audit failed"
fi

echo "[weekly] Utsuroba weekly ECHOES audit"
if node tests/utsuroba-weekly-echoes-audit.cjs >/dev/null 2>&1; then
  ok "Utsuroba lifetime/weekly ECHOES separation contracts pass"
else
  bad "Utsuroba weekly ECHOES audit failed"
fi

echo "[stats] Tokyo daily-stats audit"
if node tests/stats-tokyo-date-audit.cjs >/dev/null 2>&1; then
  ok "Tokyo-anchored daily stats and legacy date migration contracts pass"
else
  bad "Tokyo daily-stats audit failed"
fi

echo "[blitz] Pass 1 finish execution test"
if node tests/blitz-finish-execution.test.cjs >/dev/null 2>&1; then
  ok "Blitz perfect, record, failed, and fallback finishes render safely"
else
  bad "Blitz finish execution test failed"
fi

echo "[blitz] perfect-run contract test"
if node tests/blitz-perfect-run-contract.test.cjs >/dev/null 2>&1; then
  ok "Weekly speed engines finish normal 15-card runs and submit score/stars"
else
  bad "Blitz perfect-run contract test failed"
fi

echo "[blitz] Pass 2 result-model test"
if node tests/blitz-result-model.test.cjs >/dev/null 2>&1; then
  ok "Blitz perfect completions persist as weekly results"
else
  bad "Blitz result-model test failed"
fi

echo "[blitz] Pass 1 performance audit"
if node tests/blitz-pass1-performance-audit.cjs >/dev/null 2>&1; then
  ok "Blitz timer, low-power effects, batched particles, and blur fallback contracts pass"
else
  bad "Blitz Pass 1 performance audit failed"
fi

echo "[blitz] Pass 2 shared-engine audit"
if node tests/blitz-pass2-shared-engine-audit.cjs >/dev/null 2>&1; then
  ok "Blitz shared-engine lifecycle, score, and public-API contracts pass"
else
  bad "Blitz Pass 2 shared-engine audit failed"
fi

echo "[blitz] Pass 3 player-reward audit"
if node tests/blitz-pass3-player-reward-audit.cjs >/dev/null 2>&1; then
  ok "Blitz player-name, streak, sprite-free, and final-card contracts pass"
else
  bad "Blitz Pass 3 player-reward audit failed"
fi

echo "[blitz] Pass 4 performance diagnostic audit"
if node tests/blitz-pass4-diagnostic-audit.cjs >/dev/null 2>&1; then
  ok "Blitz performance diagnostic telemetry contracts pass"
else
  bad "Blitz Pass 4 performance diagnostic audit failed"
fi

echo "[blitz] Pass 5 performance audit"
if node tests/blitz-pass5-performance-audit.cjs >/dev/null 2>&1; then
  ok "Blitz minimal node, layout, and deferred-loading contracts pass"
else
  bad "Blitz Pass 5 performance audit failed"
fi

echo "[blitz] Pass 6 accessibility audit"
if node tests/blitz-pass6-accessibility-audit.cjs >/dev/null 2>&1; then
  ok "Blitz reduced-motion accessibility contracts pass"
else
  bad "Blitz Pass 6 accessibility audit failed"
fi

echo "[blitz] Pass 4 compositor audit"
if node tests/blitz-pass4-compositor-audit.cjs >/dev/null 2>&1; then
  ok "Blitz compositor-friendly glow and celebration contracts pass"
else
  bad "Blitz Pass 4 compositor audit failed"
fi

echo "[blitz] Pass 5 polish audit"
if node tests/blitz-pass5-polish-audit.cjs >/dev/null 2>&1; then
  ok "Blitz responsive HUD, finish, leaderboard, and furigana contracts pass"
else
  bad "Blitz Pass 5 polish audit failed"
fi

echo "[blitz] Pass 6 color/feel audit"
if node tests/blitz-pass6-color-feel-audit.cjs >/dev/null 2>&1; then
  ok "Blitz curriculum personalities and reward finish contracts pass"
else
  bad "Blitz Pass 6 color/feel audit failed"
fi

echo "[blitz] Pass 7 shared theme-source audit"
if node tests/blitz-pass7-theme-source-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 7 shared theme-source audit passed"
else
  bad "Blitz Pass 7 shared theme-source audit failed"
fi

echo "[blitz] Pass 2 personality audit"
if node tests/blitz-pass8-personality-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 2 personality audit passed"
else
  bad "Blitz Pass 2 personality audit failed"
fi

echo "[blitz] Pass 3 composition audit"
if node tests/blitz-pass9-composition-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 3 composition audit passed"
else
  bad "Blitz Pass 3 composition audit failed"
fi

echo "[blitz] Pass 4 feedback audit"
if node tests/blitz-pass10-feedback-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 4 feedback audit passed"
else
  bad "Blitz Pass 4 feedback audit failed"
fi

echo "[blitz] Pass 5 streak audit"
if node tests/blitz-pass11-streak-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 5 streak audit passed"
else
  bad "Blitz Pass 5 streak audit failed"
fi

echo "[blitz] Pass 6 final-card audit"
if node tests/blitz-pass12-final-card-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 6 final-card audit passed"
else
  bad "Blitz Pass 6 final-card audit failed"
fi

echo "[blitz] Pass 1 streak-events audit"
if node tests/blitz-pass13-streak-events-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 1 streak-events audit passed"
else
  bad "Blitz Pass 1 streak-events audit failed"
fi

echo "[blitz] Pass 2 correct-feedback audit"
if node tests/blitz-pass14-correct-feedback-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 2 correct-feedback audit passed"
else
  bad "Blitz Pass 2 correct-feedback audit failed"
fi

echo "[blitz] Pass 3 final-energy audit"
if node tests/blitz-pass15-final-energy-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 3 final-energy audit passed"
else
  bad "Blitz Pass 3 final-energy audit failed"
fi

echo "[blitz] Pass 4 wrong-recovery audit"
if node tests/blitz-pass16-wrong-recovery-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 4 wrong-recovery audit passed"
else
  bad "Blitz Pass 4 wrong-recovery audit failed"
fi

echo "[blitz] Pass 5 start-card audit"
if node tests/blitz-pass17-start-card-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 5 start-card audit passed"
else
  bad "Blitz Pass 5 start-card audit failed"
fi

echo "[blitz] Pass 6 audio-variation audit"
if node tests/blitz-pass18-audio-variation-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 6 audio-variation audit passed"
else
  bad "Blitz Pass 6 audio-variation audit failed"
fi

echo "[blitz] Pass 7 motion audit"
if node tests/blitz-pass19-motion-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 7 motion audit passed"
else
  bad "Blitz Pass 7 motion audit failed"
fi

echo "[blitz] Pass 8 extra-juice audit"
if node tests/blitz-pass20-juice-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 8 extra-juice audit passed"
else
  bad "Blitz Pass 8 extra-juice audit failed"
fi

echo "[blitz] Pass 1 contrast audit"
if node tests/blitz-pass21-contrast-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 1 contrast audit passed"
else
  bad "Blitz Pass 1 contrast audit failed"
fi

echo "[blitz] Pass 2 streak-meter audit"
if node tests/blitz-pass22-streak-meter-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 2 streak-meter audit passed"
else
  bad "Blitz Pass 2 streak-meter audit failed"
fi

echo "[blitz] Pass 3 particle audit"
if node tests/blitz-pass23-particle-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 3 particle audit passed"
else
  bad "Blitz Pass 3 particle audit failed"
fi

echo "[blitz] Pass 4 finish-contrast audit"
if node tests/blitz-pass24-finish-contrast-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 4 finish-contrast audit passed"
else
  bad "Blitz Pass 4 finish-contrast audit failed"
fi

echo "[blitz] Pass 5 correct-contrast audit"
if node tests/blitz-pass25-correct-contrast-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 5 correct-contrast audit passed"
else
  bad "Blitz Pass 5 correct-contrast audit failed"
fi

echo "[blitz] Pass 1 furigana-layout audit"
if node tests/blitz-pass26-furigana-layout-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 1 furigana-layout audit passed"
else
  bad "Blitz Pass 1 furigana-layout audit failed"
fi

echo "[blitz] Pass 2 streak-container audit"
if node tests/blitz-pass27-streak-container-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 2 streak-container audit passed"
else
  bad "Blitz Pass 2 streak-container audit failed"
fi

echo "[blitz] Pass 3 fire-wallpaper audit"
if node tests/blitz-pass28-fire-wallpaper-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Pass 3 fire-wallpaper audit passed"
else
  bad "Blitz Pass 3 fire-wallpaper audit failed"
fi

echo "[blitz] wrong-retry BGM audit"
if node tests/blitz-pass29-wrong-retry-bgm-audit.cjs >/dev/null 2>&1; then
  ok "Blitz wrong-retry BGM audit passed"
else
  bad "Blitz wrong-retry BGM audit failed"
fi

echo "[blitz] mastery-retry audit"
if node tests/blitz-pass30-mastery-retry-audit.cjs >/dev/null 2>&1; then
  ok "Blitz mastery-retry audit passed"
else
  bad "Blitz mastery-retry audit failed"
fi

echo "[blitz] landscape-scaling audit"
if node tests/blitz-pass31-landscape-scaling-audit.cjs >/dev/null 2>&1; then
  ok "Blitz landscape-scaling audit passed"
else
  bad "Blitz landscape-scaling audit failed"
fi

echo "[blitz] ruby-popup audit"
if node tests/blitz-pass32-ruby-popup-audit.cjs >/dev/null 2>&1; then
  ok "Blitz ruby-popup audit passed"
else
  bad "Blitz ruby-popup audit failed"
fi

echo "[blitz] viewport-safe-area audit"
if node tests/blitz-pass33-viewport-safe-area-audit.cjs >/dev/null 2>&1; then
  ok "Blitz viewport-safe-area audit passed"
else
  bad "Blitz viewport-safe-area audit failed"
fi

echo "[blitz] viewport runtime test"
if node tests/blitz-viewport-runtime.test.cjs >/dev/null 2>&1; then
  ok "Blitz viewport metrics update and clean up at runtime"
else
  bad "Blitz viewport runtime test failed"
fi

echo "[blitz] runtime-performance audit"
if node tests/blitz-pass34-runtime-performance-audit.cjs >/dev/null 2>&1; then
  ok "Blitz runtime-performance audit passed"
else
  bad "Blitz runtime-performance audit failed"
fi

echo "[blitz] timer-repaint audit"
if node tests/blitz-pass35-timer-repaint-audit.cjs >/dev/null 2>&1; then
  ok "Blitz timer-repaint audit passed"
else
  bad "Blitz timer-repaint audit failed"
fi

echo "[blitz] visibility-lifecycle audit"
if node tests/blitz-pass36-visibility-lifecycle-audit.cjs >/dev/null 2>&1; then
  ok "Blitz visibility-lifecycle audit passed"
else
  bad "Blitz visibility-lifecycle audit failed"
fi

echo "[blitz] record-integrity audit"
if node tests/blitz-pass37-record-integrity-audit.cjs >/dev/null 2>&1; then
  ok "Blitz record-integrity audit passed"
else
  bad "Blitz record-integrity audit failed"
fi

echo "[blitz] performance-tier audit"
if node tests/blitz-pass38-performance-tier-audit.cjs >/dev/null 2>&1; then
  ok "Blitz performance-tier audit passed"
else
  bad "Blitz performance-tier audit failed"
fi

echo "[blitz] separate-furigana popup audit"
if node tests/blitz-pass39-separate-furigana-popup-audit.cjs >/dev/null 2>&1; then
  ok "Blitz separate-furigana popup audit passed"
else
  bad "Blitz separate-furigana popup audit failed"
fi

echo "[blitz] input-lock audit"
if node tests/blitz-pass40-input-lock-audit.cjs >/dev/null 2>&1; then
  ok "Blitz input-lock audit passed"
else
  bad "Blitz input-lock audit failed"
fi

echo "[blitz] input-lock runtime test"
if node tests/blitz-pass40-input-runtime.test.cjs >/dev/null 2>&1; then
  ok "Blitz input-lock runtime test passed"
else
  bad "Blitz input-lock runtime test failed"
fi

echo "[blitz] scene-SFX audit"
if node tests/blitz-scene-sfx-audit.cjs >/dev/null 2>&1; then
  ok "Blitz scene-SFX audit passed"
else
  bad "Blitz scene-SFX audit failed"
fi

echo "[blitz] wrong-answer strip audit"
if node tests/blitz-wrong-strip-audit.cjs >/dev/null 2>&1; then
  ok "Blitz wrong-answer strip audit passed"
else
  bad "Blitz wrong-answer strip audit failed"
fi

echo "[blitz] records redesign audit"
if node tests/blitz-records-redesign-audit.cjs >/dev/null 2>&1; then
  ok "Blitz Records redesign audit passed"
else
  bad "Blitz Records redesign audit failed"
fi

echo "[games] nine-engine audio polish audit"
if node tests/games-audio-polish-audit.cjs >/dev/null 2>&1; then
  ok "Nine-engine audio polish audit passed"
else
  bad "Nine-engine audio polish audit failed"
fi

echo "[games] nine-engine motion and smoothness audit"
if node tests/games-motion-audit.cjs >/dev/null 2>&1; then
  ok "Nine-engine motion audit passed"
else
  bad "Nine-engine motion audit failed"
fi

echo "[games] shared score card audit"
if node tests/games-scorecard-audit.cjs >/dev/null 2>&1; then
  ok "Shared score card audit passed"
else
  bad "Shared score card audit failed"
fi

echo "[games] combo, points and crown audit"
if node tests/games-points-audit.cjs >/dev/null 2>&1; then
  ok "Combo/points/crown audit passed"
else
  bad "Combo/points/crown audit failed"
fi

echo "[games] fixes-pass audit"
if node tests/games-fixes-pass-audit.cjs >/dev/null 2>&1; then
  ok "Fixes-pass audit passed"
else
  bad "Fixes-pass audit failed"
fi

echo "[games] impact kit (razzle-dazzle pass 1)"
if node tests/impact-kit.test.cjs >/dev/null 2>&1; then
  ok "Impact kit test passed (escalation, smaller misses, tiers, ≤320 ms, Vocab Speed pilot)"
else
  bad "Impact kit test failed"
fi

echo "[profile] Adventure Log summary card"
if node tests/profile-summary-card.test.cjs >/dev/null 2>&1; then
  ok "Profile summary card test passed (next action, progress, nearest unlock)"
else
  bad "Profile summary card test failed"
fi

echo "[board] quiet brand-new week"
if node tests/board-fresh-week.test.cjs >/dev/null 2>&1; then
  ok "Board fresh-week test passed (spotlight, folded extras, no arcade bar until the first play)"
else
  bad "Board fresh-week test failed"
fi

echo "[labels] Sharp chip and Daily Check streak label"
if node tests/labels-pass-audit.cjs >/dev/null 2>&1; then
  ok "Labels pass audit passed (Sharp hidden at 0 and bilingual; one streak label)"
else
  bad "Labels pass audit failed"
fi

echo "[daily check] opening states and event log"
if node tests/daily-check-states.test.cjs >/dev/null 2>&1; then
  ok "Daily Check states passed (pending/done/skipped/failed; × never grants entry; events kept apart)"
else
  bad "Daily Check states test failed"
fi


echo "[games] engine markup audit"
if node tests/games-markup-audit.cjs >/dev/null 2>&1; then
  ok "Engine markup audit passed"
else
  bad "Engine markup audit failed"
fi

echo "[games] v2 colour system audit"
if node tests/games-skin-audit.cjs >/dev/null 2>&1; then
  ok "Colour system audit passed"
else
  bad "Colour system audit failed"
fi

echo "[games] combo celebration audit"
if node tests/games-combo-fx-audit.cjs >/dev/null 2>&1; then
  ok "Combo celebration audit passed"
else
  bad "Combo celebration audit failed"
fi

echo "[games] shared curriculum menu audit"
if node tests/games-menu-audit.cjs >/dev/null 2>&1; then
  ok "Shared curriculum menu audit passed"
else
  bad "Shared curriculum menu audit failed"
fi

echo "[games] extra games (outside the nine) audit"
if node tests/games-extras-audit.cjs >/dev/null 2>&1; then
  ok "Extra games audit passed"
else
  bad "Extra games audit failed"
fi

echo "[profile] Utsuroba physical-entry audit"
if node tests/utsuroba-profile-access-audit.cjs >/dev/null 2>&1; then
  ok "Utsuroba world gate, Karasuki route, status, and Kurobane asset contracts pass"
else
  bad "Utsuroba physical-entry profile audit failed"
fi

echo "[profile] Adventure-log Pass 1 fail-soft audit"
if node tests/adventure-log-fail-soft-audit.cjs >/dev/null 2>&1; then
  ok "Adventure-log weekly loading and error-state contracts pass"
else
  bad "Adventure-log Pass 1 fail-soft audit failed"
fi

echo "[grimmerglen/muenba] Pass 4 room memory-cache audit"
if node tests/room-memory-cache-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen and Muenba room-cache contracts pass; Grimmerglen decode-gate contracts pass"
else
  bad "Pass 4 room memory-cache audit failed"
fi

echo "[performance] Pass 5 adaptive low-power audit"
if node tests/adaptive-low-power-audit.cjs >/dev/null 2>&1; then
  ok "Adaptive low-power, hidden-page, and static-overlay contracts pass"
else
  bad "Adaptive low-power, hidden-page, and static-overlay contracts failed"
fi

echo "[audio] Pass 4 deferred world-music audit"
if node tests/deferred-world-music-audit.cjs >/dev/null 2>&1; then
  ok "Karasuki, Utsuroba, and Happy House music-loading contracts pass"
else
  bad "Pass 4 deferred world-music audit failed"
fi

echo "[assets] Pass 3 weight audit"
if node tests/asset-weight-audit.cjs >/dev/null 2>&1; then
  ok "Unused masters, audio bitrates, and Grimmerglen room WebP weights pass"
else
  bad "Pass 3 asset-weight audit failed"
fi

echo "[assets] Pass 5 production asset audit"
if node tests/pass5-production-asset-audit.cjs >/dev/null 2>&1; then
  ok "Live homework, Juku, Uhibon, and Utsuroba payload contracts pass"
else
  bad "Pass 5 production asset audit failed"
fi

echo "[hub] Current-week card audit"
if node tests/index-week-card-audit.cjs >/dev/null 2>&1; then
  ok "Current-week hub hierarchy and keyboard contracts pass"
else
  bad "Current-week card audit failed"
fi

echo "[hub] Hub render runtime test"
if node tests/index-hub-runtime.test.cjs >/dev/null 2>&1; then
  ok "Hub week metadata, side-tab rendering, and default routing run without throwing"
else
  bad "Hub render runtime test failed"
fi

echo "[hub] Daily Check stamp date refresh"
if node tests/hub-daily-stamp-refresh.test.cjs >/dev/null 2>&1; then
  ok "Daily Check stamp hides after midnight and redraws on date change and check-in"
else
  bad "Daily Check stamp date refresh test failed"
fi

echo "[hub] Weekly visit record"
if node tests/hub-visit-days.test.cjs >/dev/null 2>&1; then
  ok "weekly.visitDays: once per day, per student, after identity, carried across the Sunday reset"
else
  bad "Weekly visit record test failed"
fi

echo "[hub] Weekly ornament banner"
if node tests/hub-ornament-banner.test.cjs >/dev/null 2>&1; then
  ok "Ornament banner: month art, earned-only ornaments, gold check-ins, in-place updates, motion gates"
else
  bad "Weekly ornament banner test failed"
fi

echo "[hub] Layout A + notebook Homework"
if node tests/hub-layout-a-homework.test.cjs >/dev/null 2>&1; then
  ok "Wide hub: full-width week card with corner doors; notebook Homework with per-student NEW badge"
else
  bad "Layout A / Homework test failed"
fi

echo "[hub] Ornament banner across months (live page)"
if node tests/hub-ornament-months.test.cjs >/dev/null 2>&1; then
  ok "Banner on an open page: Nov→Dec lights, Sunday reset, Dec→Jan, Jan→Feb, Feb→Mar hide, leap day"
else
  bad "Ornament banner month-boundary test failed"
fi

echo "[token] Offline boot before <body> exists"
if node tests/token-offline-body.test.cjs >/dev/null 2>&1; then
  ok "token.js offline: banner and block screen wait for <body>; identity still signalled"
else
  bad "token.js offline boot test failed"
fi

echo "[hub] Phone layouts B + C"
if node tests/hub-phone-layouts.test.cjs >/dev/null 2>&1; then
  ok "Phones: slim week doors upright; two-column hub sideways with Maze on the first screen"
else
  bad "Phone layout test failed"
fi

echo "[maze] Christmas unlock reveal"
if node tests/maze-seasonal-unlock-christmas.test.cjs >/dev/null 2>&1; then
  ok "Every seasonal Booha has reveal copy; Thumpkin reveal shows; marked seen only on equip"
else
  bad "Christmas unlock reveal test failed"
fi

echo "[maze] Blitz → Maze path + Christmas reveal"
if node tests/blitz-maze-path.test.cjs >/dev/null 2>&1; then
  ok "Unlocking Blitz links to the Maze; hub Maze button shows the new friend until the reveal is seen; Christmas reveal colours"
else
  bad "Blitz → Maze path test failed"
fi

echo "[hub] Homework ticks in the student save"
if node tests/homework-ticks-save.test.cjs >/dev/null 2>&1; then
  ok "Homework ticks: per student, sync with the save, reset on Sunday, old device-wide ticks never reappear"
else
  bad "Homework ticks test failed"
fi

echo "[hub] Homework count badge"
if node tests/homework-count-badge.test.cjs >/dev/null 2>&1; then
  ok "Notebook badge: quiet count of items left to copy, per student, hidden at zero"
else
  bad "Homework count badge test failed"
fi

echo "[homework] Study sheet hides in the student save"
if node tests/homework-known-store.test.cjs >/dev/null 2>&1; then
  ok "homework.html hides: per student, week-keyed last/this/next, rolled on Sunday, shared store with the hub"
else
  bad "Homework known-store test failed"
fi

echo "[hub] Liveliness levels"
if node tests/hub-liveliness.test.cjs >/dev/null 2>&1; then
  ok "Hub liveliness: quiet/glowing/lively/festival from distinct Maze games; only adds; motion gated"
else
  bad "Hub liveliness test failed"
fi

echo "[hub] Weekly postcards"
if node tests/postcards.test.cjs >/dev/null 2>&1; then
  ok "Postcards: one per week visited, 5-DAY WEEK deluxe, per student, permanent, Trophy Case shelf"
else
  bad "Weekly postcards test failed"
fi

echo "[hub] Blitz centerpiece"
if node tests/hub-blitz-centerpiece.test.cjs >/dev/null 2>&1; then
  ok "Blitz 3/3 hangs the bow centerpiece; only adds; hangs itself once, never under a Blitz game"
else
  bad "Blitz centerpiece test failed"
fi

echo "[hub] Weekly homework list audit"
if node tests/index-homework-list-audit.cjs >/dev/null 2>&1; then
  ok "Current-week homework action and readable list contracts pass"
else
  bad "Weekly homework list audit failed"
fi

echo "[hub] Pass 16 shell audit"
if node tests/index-hub-shell-audit.cjs >/dev/null 2>&1; then
  ok "New hub header, hero actions, curriculum control, and Blitz mount contracts pass"
else
  bad "Pass 16 hub shell audit failed"
fi

echo "[hub] Pass 18 Blitz strip audit"
if node tests/index-blitz-strip-audit.cjs >/dev/null 2>&1; then
  ok "Saved-track Blitz medals, dashed/gold states, Records, and mobile contracts pass"
else
  bad "Pass 18 Blitz strip audit failed"
fi

echo "[hub] Pass 19 visual polish audit"
if node tests/index-hub-polish-audit.cjs >/dev/null 2>&1; then
  ok "Hub glow roles, reduced-motion/low-power behavior, and responsive contracts pass"
else
  bad "Pass 19 visual polish audit failed"
fi

echo "[hub] QA Pass 1 navigation guard audit"
if node tests/hub-navigation-audit.cjs >/dev/null 2>&1; then
  ok "Maze and curriculum redirects are idempotent under rapid taps"
else
  bad "QA Pass 1 navigation guard audit failed"
fi

echo "[hub] Curriculum state runtime test"
if node tests/curriculum-state-runtime.test.cjs >/dev/null 2>&1; then
  ok "Per-student curriculum save and mirror runtime contracts pass"
else
  bad "Curriculum state runtime test failed"
fi

echo "[hub] QA Pass 2 identity-scope runtime test"
if node tests/curriculum-identity-scope-runtime.test.cjs >/dev/null 2>&1; then
  ok "Shared-tablet isolation, durable return, and second-device hydration contracts pass"
else
  bad "QA Pass 2 identity-scope runtime test failed"
fi

echo "[hub] Curriculum state source audit"
if node tests/curriculum-state-audit.cjs >/dev/null 2>&1; then
  ok "Curriculum migration, login, picker, Blitz, and Homework contracts pass"
else
  bad "Curriculum state source audit failed"
fi

echo "[profile/performance] Pass 6 hardening and budgets audit"
if node tests/pass6-hardening-budget-audit.cjs >/dev/null 2>&1; then
  ok "Profile fail-soft rendering, day-record repaint, and performance budgets pass"
else
  bad "Pass 6 profile/performance audit failed"
fi

echo "[performance] Shared runtime monitor audit"
if node tests/performance-runtime-audit.cjs >/dev/null 2>&1; then
  ok "Shared rolling monitor, 30fps low mode, overlay, and budget document contracts pass"
else
  bad "Shared performance runtime audit failed"
fi

echo "[performance] Wanderer decoded-image cache audit"
if node tests/karasuki-wanderer-cache-audit.cjs >/dev/null 2>&1 && node tests/karasuki-wanderer-cache.test.cjs >/dev/null 2>&1 && node tests/karasuki-wanderer-cache-traversal.test.cjs >/dev/null 2>&1 && node tests/adventure-performance.test.cjs >/dev/null 2>&1; then
  ok "Wanderer LRU protection/eviction and rolling performance tests pass"
else
  bad "Wanderer cache or shared performance tests failed"
fi

echo "[performance] Passes 6–7 image lifecycle audit"
if node tests/performance-image-lifecycle-audit.cjs >/dev/null 2>&1; then
  ok "Room-scoped Drifter and celebration-scoped dance image lifecycles pass"
else
  bad "Performance image lifecycle audit failed"
fi

echo "[performance] Pass 10 Maze shared-performance audit"
if node tests/maze-shared-performance-audit.cjs >/dev/null 2>&1; then
  ok "Maze shared rolling monitor, low-mode scheduler, and overlay contracts pass"
else
  bad "Maze shared-performance audit failed"
fi

echo "[assets] Performance asset-budget audit"
if node tests/performance-asset-budget-audit.cjs >/dev/null 2>&1; then
  ok "WebP container, alpha, character-size, and deployed-image payload budgets pass"
else
  bad "Performance asset-budget audit failed"
fi

echo "[repo] Tracked-file guard"
if node tests/tracked-file-guard.test.cjs >/dev/null 2>&1; then
  ok "no forbidden archives/masters; audio ≤5 MiB, video ≤10 MiB, other ≤5 MiB (1 named exception)"
else
  bad "tracked-file guard failed"
fi

echo "[media] Image metadata guard"
if node tests/image-metadata-guard.test.cjs >/dev/null 2>&1; then
  ok "tracked images: no provenance manifests, XMP, text chunks, or sensitive EXIF"
else
  bad "image metadata guard failed"
fi

echo "[blitz] Feedback B1 (equal taps, correct, wrong)"
if node tests/blitz-feedback-b1.test.cjs >/dev/null 2>&1; then
  ok "all three Blitz: same bounce, motif spray on right answers, distinct right/wrong sounds"
else
  bad "Blitz feedback B1 test failed"
fi

echo "[blitz] Streak heat B2 (pill colour levels, sweep, meter)"
if node tests/blitz-streak-heat-b2.test.cjs >/dev/null 2>&1; then
  ok "all three Blitz: same five hot streak levels, sweep on each step, colour on at every power tier"
else
  bad "Blitz streak heat B2 test failed"
fi

echo "[blitz] Milestones B3 (3/6/9/12/15 in each game's motif)"
if node tests/blitz-milestone-b3.test.cjs >/dev/null 2>&1; then
  ok "all three Blitz: lightbulbs, pink smoke, fireflies at each streak milestone, equally strong"
else
  bad "Blitz milestone B3 test failed"
fi

echo "[blitz] Sound balance B4 (equal volume across the three games)"
if node tests/blitz-sound-balance-b4.test.cjs >/dev/null 2>&1; then
  ok "all three Blitz: right, wrong and milestone sounds at the same volume"
else
  bad "Blitz sound balance B4 test failed"
fi

echo "[player] Weekly intro videos"
if node tests/intro-videos-weekly.test.cjs >/dev/null 2>&1; then
  ok "7 intro videos play on the first visit of the calendar week, per student"
else
  bad "weekly intro videos test failed"
fi

echo "[player] Maze arrival (earned path)"
if node tests/maze-arrival.test.cjs >/dev/null 2>&1; then
  ok "Daily Check + Blitz done: congratulations once a week, then tap the flying guide; otherwise reminder + flyover with music; no muted video"
else
  bad "Maze arrival test failed"
fi

echo "[player] Daily Check reminders"
if node tests/daily-check-reminder.test.cjs >/dev/null 2>&1; then
  ok "Daily Check reminded on hub, maze and games boards until done; opens in place; never a gate"
else
  bad "Daily Check reminder test failed"
fi

echo "[player] Pre-Boo hiragana default"
if node tests/preboo-hiragana-default.test.cjs >/dev/null 2>&1; then
  ok "Pre-Boo games start in hiragana; the switch still works; Replay keeps the default"
else
  bad "Pre-Boo hiragana default test failed"
fi

echo "[player] Polish pass 1"
if node tests/player-polish-pass1.test.cjs >/dev/null 2>&1; then
  ok "warm-up greeting, Japanese line breaks, Daily Check names/results/inert, compact combo pill"
else
  bad "player polish pass 1 test failed"
fi

echo "[media] Audio root single source"
if node tests/audio-root-single-source.test.cjs >/dev/null 2>&1; then
  ok "remote audio location defined once in js/core/media-config.js; every page loads it first"
else
  bad "audio root single-source test failed"
fi

echo "[media] Video loading guard"
if node tests/video-loading-guard.test.cjs >/dev/null 2>&1; then
  ok "every <video> is preload=none without autoplay; JS videos inventoried; no video precached"
else
  bad "video loading guard failed"
fi

echo "[security] Maze production surface guard"
if node tests/maze-production-surface.test.cjs >/dev/null 2>&1; then
  ok "Maze ships without the client-side password or private debug bypass"
else
  bad "Maze production surface guard failed"
fi

echo "[privacy] Shared-iPad storage boundary audit"
if node tests/storage-scope-audit.test.cjs >/dev/null 2>&1; then
  ok "student progress is identity-scoped; explicit device-wide preferences remain allowed"
else
  bad "shared-iPad storage boundary audit failed"
fi

echo "[storage] Dead homework code removed"
if node tests/dead-homework-removed.test.cjs >/dev/null 2>&1; then
  ok "js/homework.js stays removed; no file loads it or uses booha_hw_known_* keys"
else
  bad "dead homework guard failed"
fi

echo "[repo] Snap rename redirect"
if node tests/snap-rename.test.cjs >/dev/null 2>&1; then
  ok "Mister Happy's Snap lives at mister_happys_snap.html; old path is a precached redirect"
else
  bad "snap rename test failed"
fi

echo "[repo] Snap input"
if node tests/snap-input.test.cjs >/dev/null 2>&1; then
  ok "Mister Happy's Snap: touch-down snaps, first touch wins, answer lock, toast never blocks taps"
else
  bad "snap input test failed"
fi

echo "[repo] Snap menu"
if node tests/snap-menu.test.cjs >/dev/null 2>&1; then
  ok "Mister Happy's Snap: carnival menu, HOST and CLASSMATE labels, HOW TO, student curriculum default"
else
  bad "snap menu test failed"
fi

echo "[repo] Snap game screen"
if node tests/snap-game.test.cjs >/dev/null 2>&1; then
  ok "Mister Happy's Snap: host bottom / villain top, bulbs, badges, SAME/DIFFERENT, Mister Happy's half guarded"
else
  bad "snap game test failed"
fi

echo "[repo] Snap sounds"
if node tests/snap-sound.test.cjs >/dev/null 2>&1; then
  ok "Mister Happy's Snap: code-made sound for every moment, silent until unlocked, music ducks under play"
else
  bad "snap sound test failed"
fi

echo "[repo] Snap results"
if node tests/snap-results.test.cjs >/dev/null 2>&1; then
  ok "Mister Happy's Snap: iris transitions, carnival results, records name the opponent"
else
  bad "snap results test failed"
fi

echo "[repo] Liar Machine rules and flow"
if node tests/liar-rules.test.cjs >/dev/null 2>&1 && node tests/liar-flow.test.cjs >/dev/null 2>&1; then
  ok "Liar Machine: 12 hits / 3 hearts / repairs, host first, one hand-off, ghost race, answer lock"
else
  bad "liar machine rules/flow test failed"
fi

echo "[repo] Liar Machine menu"
if node tests/liar-menu.test.cjs >/dev/null 2>&1; then
  ok "Liar Machine: carnival menu with the Machine, CLASSMATE, HOW TO, records"
else
  bad "liar machine menu test failed"
fi

echo "[repo] Liar Machine game screen"
if node tests/liar-game.test.cjs >/dev/null 2>&1; then
  ok "Liar Machine: kick with smoke, orbs and sparks; faces; cackle and repair; heart crack; stamps"
else
  bad "liar machine game test failed"
fi

echo "[repo] Liar Machine sounds"
if node tests/liar-sound.test.cjs >/dev/null 2>&1; then
  ok "Liar Machine: code-made sounds for every moment, silent until unlocked, music ducks"
else
  bad "liar machine sound test failed"
fi

echo "[repo] Liar Machine hand-off and results"
if node tests/liar-results.test.cjs >/dev/null 2>&1; then
  ok "Liar Machine: carnival hand-off, results with a wrecked or gloating Machine, iris transitions"
else
  bad "liar machine results test failed"
fi

echo "[repo] Tug-o-War rules"
if node tests/tug-rules.test.cjs >/dev/null 2>&1; then
  ok "Tug-o-War: first right answer pulls, 5 notches, dizzy, 3 misses in a row stung OUT, honey x2, Spelling Bee tiebreak"
else
  bad "tug-o-war rules test failed"
fi

echo "[repo] Tug-o-War menu"
if node tests/tug-menu.test.cjs >/dev/null 2>&1; then
  ok "Tug-o-War: carnival menu with the cabinet and Beatrix, CLASSMATE, vocab setup, HOW TO, records, cabinet opens it"
else
  bad "tug-o-war menu test failed"
fi

echo "[repo] Tug-o-War duel"
if node tests/tug-game.test.cjs >/dev/null 2>&1; then
  ok "Tug-o-War: face-to-face halves, pulls, dizzy, Beatrix stings OUT, honey, clock, sudden death, Mister Happy"
else
  bad "tug-o-war game test failed"
fi

echo "[repo] Tug-o-War sounds"
if node tests/tug-sound.test.cjs >/dev/null 2>&1; then
  ok "Tug-o-War: code-made sounds for every moment (creak, buzz, sting, snap, honey), levelled, music ducks"
else
  bad "tug-o-war sound test failed"
fi

echo "[repo] Tug-o-War Spelling Bee and results"
if node tests/tug-results.test.cjs >/dev/null 2>&1; then
  ok "Tug-o-War: Spelling Bee tiebreak, results with Beatrix pleased, Happy House records"
else
  bad "tug-o-war results test failed"
fi

echo "[repo] Tug-o-War review fixes"
if node tests/tug-review-fixes.test.cjs >/dev/null 2>&1; then
  ok "Tug-o-War: Mister Happy's side locked, one transition at a time, cancelled loads, this week's 15 cards, keyboard cabinet"
else
  bad "tug-o-war review fixes test failed"
fi

echo "[repo] Duel games use this week's cards"
if node tests/duel-games-week-cards.test.cjs >/dev/null 2>&1; then
  ok "Liar Machine, Snap Test, Tug-o-War: this curriculum week's 15 cards, not the whole month"
else
  bad "duel games week cards test failed"
fi

echo "[repo] Duel games fairness"
if node tests/duel-games-fairness.test.cjs >/dev/null 2>&1; then
  ok "Snap + Liar Machine: no valid translation as a decoy, one load at a time, keyboard activation"
else
  bad "duel games fairness test failed"
fi

echo "[storage] Whole-codebase storage inventory"
if node tests/device-storage-inventory.test.cjs >/dev/null 2>&1; then
  ok "every localStorage/sessionStorage key is classified; retired keys removal-only; no clear()"
else
  bad "storage inventory failed (classify the new key in tests/device-storage-inventory.test.cjs)"
fi

echo "[games] Pace record audit (Rainbow Pass A, silent)"
if node tests/games-pace-record-audit.cjs >/dev/null 2>&1; then
  ok "Run tracker records first responses vs par; saved silently in recentRun; report tool reads saves"
else
  bad "Pace record audit failed"
fi

echo "[storage] Local record labels"
if node tests/local-record-labels.test.cjs >/dev/null 2>&1; then
  ok "Liar Machine and Snap label their shared records as stored on this iPad"
else
  bad "local record labels test failed"
fi

echo "[profile] Trophy Case audit"
if node tests/profile-trophy-case-audit.cjs >/dev/null 2>&1; then
  ok "Adventure Tokens (round, tiered, secret) and Bonus Games record cards pass"
else
  bad "Trophy Case audit failed"
fi

echo "[family-room] state-machine audit"
if family_room_output=$(node tests/family-room-state.test.cjs 2>&1); then
  ok "Family Room hidden progression, lantern, marking, and gameEnd contracts pass"
else
  bad "Family Room state-machine audit failed"
  printf '%s\n' "$family_room_output" | sed 's/^/       /'
fi

echo "[security] Liar Machine name HTML-safety audit"
if node tests/liar-machine-name-safety-audit.cjs >/dev/null 2>&1; then
  ok "Liar Machine live and stored-name HTML escaping contracts pass"
else
  bad "Liar Machine name HTML-safety audit failed"
fi

# ── Test inventory and manifest-wired current tests ─────────
echo "[karasuki] Karasuki Cards Pass 2a logic"
if node tests/karasuki-cards.test.cjs >/dev/null 2>&1; then
  ok "Karasuki Cards rules, attempts, interruptions, rollover, checker, and word snapshot pass"
else
  bad "Karasuki Cards logic test failed"
fi

echo "[karasuki] Karasuki Cards Pass 2b host takeover audit"
if node tests/karasuki-cards-takeover-audit.cjs >/dev/null 2>&1; then
  ok "Karasuki Cards takeover: script order, flag, refresh-only status, hit test, teaser copy pass"
else
  bad "Karasuki Cards takeover audit failed"
fi

echo "[karasuki] Karasuki Cards Pass 2b.1 card face audit"
if node tests/karasuki-card-face-audit.cjs >/dev/null 2>&1; then
  ok "Karasuki card face/back renderer, face-down map and intro, cards budget pass"
else
  bad "Karasuki card face audit failed"
fi

echo "[keys] Shared on-screen keyboard audit (Grimmerglen Pass G1)"
if node tests/booha-keys-audit.cjs >/dev/null 2>&1; then
  ok "Shared keyboard: keys, physical-key mapping, iPad touch handling, 44 px keys, motion pass"
else
  bad "Shared keyboard audit failed"
fi

echo "[grimmerglen] On-screen keyboard audit (Pass G2)"
if node tests/grimmerglen-keys-audit.cjs >/dev/null 2>&1; then
  ok "Grimmerglen typing: on-screen keys, comma-safe grading, display capitals, dock + panel inset pass"
else
  bad "Grimmerglen on-screen keyboard audit failed"
fi

echo "[games] Booha Bites fun audit (Pass B1)"
if node tests/booha-bites-fun-audit.cjs >/dev/null 2>&1; then
  ok "Booha Bites: Booha bites, burps back, gobbles wrong choices (transform/opacity, calm modes)"
else
  bad "Booha Bites fun audit failed"
fi

echo "[games] Echo on-screen keyboard audit (Pass E1)"
if node tests/echo-keys-audit.cjs >/dev/null 2>&1; then
  ok "Echo types on the shared on-screen keyboard (no iPad keyboard, suggestions or paste)"
else
  bad "Echo on-screen keyboard audit failed"
fi

echo "[karasuki] Karasuki Cards Pass 2c challenge audit"
if node tests/karasuki-card-challenge-audit.cjs >/dev/null 2>&1; then
  ok "Karasuki card challenge: on-screen keyboard, countdown, timers, interruptions, reveal, motion, wiring pass"
else
  bad "Karasuki card challenge audit failed"
fi

echo "[karasuki] Karasuki Cards Pass 3 binder audit"
if node tests/karasuki-binder-audit.cjs >/dev/null 2>&1; then
  ok "Karasuki Cards binder: hidden until first win, no totals, NEW per student, zoom pass"
else
  bad "Karasuki binder audit failed"
fi

echo "[cache] Profile art revision + service-worker image refresh audit"
if node tests/profile-art-cache-audit.cjs >/dev/null 2>&1; then
  ok "Profile art URLs versioned, image misses no-store, profile pages register the service worker"
else
  bad "Profile art cache audit failed"
fi

echo "[cache] Profile art ART_REV guard"
if node tests/profile-art-rev-guard.test.cjs >/dev/null 2>&1 && node tests/profile-art-rev-guard.cjs >/dev/null 2>&1; then
  ok "Profile art unchanged since its ART_REV was recorded"
else
  bad "Profile art guard: $(node tests/profile-art-rev-guard.cjs 2>&1 | tail -1)"
fi

echo "[inventory] Test manifest and current orphan tests"
# MANIFEST_EXTRA_TESTS: status=verify entries are executed below.
if node tests/status-message-audit.cjs >/dev/null 2>&1; then
  ok "status message copy and pink status treatment pass"
else
  bad "status message copy and pink status treatment failed"
fi
if node tests/verify-and-load-audit.cjs >/dev/null 2>&1; then
  ok "combined verify-and-load bootstrap contracts pass"
else
  bad "combined verify-and-load bootstrap contracts failed"
fi
if node tests/verification-script-audit.cjs >/dev/null 2>&1; then
  ok "verify.sh shebang, empty-JSON whitelist, and failure exit contracts pass"
else
  bad "verification-script hardening audit failed"
fi
if node tests/verification-manifest-audit.cjs >/dev/null 2>&1; then
  ok "all tests are wired or explicitly classified in the verification manifest"
else
  bad "verification manifest audit failed"
fi
manifest_extra_bad=0
while IFS= read -r manifest_test; do
  [ -z "$manifest_test" ] && continue
  if node "$manifest_test" >/dev/null 2>&1; then
    ok "manifest-wired test passed: $manifest_test"
  else
    bad "manifest-wired test failed: $manifest_test"
    manifest_extra_bad=$((manifest_extra_bad+1))
  fi
done < <(python3 - <<'PYEOF'
import json
with open('tests/verification-manifest.json', encoding='utf-8') as handle:
    manifest = json.load(handle)
for entry in manifest.get('exceptions', []):
    if entry.get('status') == 'verify':
        print(entry['path'])
PYEOF
)
if [ $manifest_extra_bad -eq 0 ]; then
  ok "all manifest-wired current tests pass"
fi

# ── Summary ──────────────────────────────────────────────────
echo "───────────────────────────────────"
echo "✅ $PASS passed   ⚠️  $WARN warnings   ❌ $FAIL failed"
if [ $FAIL -gt 0 ]; then
  echo "🚫 DO NOT DEPLOY"
  exit 1
fi
echo "🚀 Automated checks passed"
exit 0
