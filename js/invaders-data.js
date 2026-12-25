
// ═══════════════════════════════════════════════════════════
// BOOHA INVADERS — Data & Tuning
// js/invaders-data.js
//
// Edit this file to tune difficulty, add waves, adjust candy
// weights, unlock friends at different waves, change asset paths.
// No game logic lives here — only lookup tables and constants.
// ═══════════════════════════════════════════════════════════

// ── ASSET PATHS ──────────────────────────────────────────────
const ASSET_BASE = "assets/invaders/";

const ASSET_PATHS = {
  background:  ASSET_BASE + "background.webp",
  booIdle:     ASSET_BASE + "booha-invad-1.webp",
  booShoot:    ASSET_BASE + "booha-invad-2.webp",
  booScream:   ASSET_BASE + "booha-scream.webp",   // the BOO
  booHurt:     ASSET_BASE + "booha-hurt.webp",
  booStuffed:  ASSET_BASE + "booha-stuffed.webp",  // Giant Booha
  booLean:     ASSET_BASE + "booha-leaning.webp",  // faces right; mirrored for left
  bugNormal:   ASSET_BASE + "dotty-normal.webp",
  bugDive:     ASSET_BASE + "dotty-diving.webp",
  bugHurt:     ASSET_BASE + "dotty-hit.webp",      // hit flash, and while stunned
  giantCandy:  ASSET_BASE + "candy-rainbow-gobstopper.webp",
  bugBoss:     ASSET_BASE + "bug-3.webp",   // angry boss sprite (phase 2 + 3)
  candies: {
    pink:  ASSET_BASE + "candy-pink-swirl.webp",
    blue:  ASSET_BASE + "candy-blue-wrapped.webp",
    star:  ASSET_BASE + "candy-purple-star.webp",
    gold:  ASSET_BASE + "candy-gold-coins.webp",
    green: ASSET_BASE + "candy-green-jawbreaker.webp",
  },
  // Loaded while the first waves are played.
  rooms: {
    mirror: ASSET_BASE + "haunted-mirror-hall.webp",
    dark:   "assets/img/muenba/room_06.webp",
    flip:   "assets/img/utsuroba/room_14.webp",
  },
  // A Dotty for each room. A pose without a picture (boss, here) gets the
  // room's own colors instead (ROOMS[...].hueShift).
  dotty: {
    mirror: { normal: ASSET_BASE + "dotty-mirror-normal.webp",  dive: ASSET_BASE + "dotty-mirror-diving.webp",  hit: ASSET_BASE + "dotty-mirror-hit.webp" },
    dark:   { normal: ASSET_BASE + "dotty-lantern-normal.webp", dive: ASSET_BASE + "dotty-lantern-diving.webp", hit: ASSET_BASE + "dotty-lantern-hit.webp" },
    flip:   { normal: ASSET_BASE + "dotty-bat-normal.webp",     dive: ASSET_BASE + "dotty-bat-diving.webp",     hit: ASSET_BASE + "dotty-bat-hit.webp" },
  },
  later: {
    king:         ASSET_BASE + "dotty-king.webp",
    bugThief:     ASSET_BASE + "dotty-thief.webp",
    bugUmbrella:  ASSET_BASE + "dotty-umbrella.webp",
    bugConductor: ASSET_BASE + "dotty-conductor.webp",
    poopikaCute:  ASSET_BASE + "poopika-stage-1.webp",
    poopikaUgly:  ASSET_BASE + "poopika-stage-2.webp",
  },
  rocks:       [
    ASSET_BASE + "rock1.webp",
    ASSET_BASE + "rock2.webp",
    ASSET_BASE + "rock3.webp",
    ASSET_BASE + "rock4.webp",
  ],
};

// ── PLAYER ───────────────────────────────────────────────────
const PLAYER_CONFIG = {
  maxLives:    3,
  maxEnergy:   100,
  respawnEnergy: 40,      // energy restored on life loss (if lives remain)
  iFramesDuration: 0.55,  // seconds of invincibility after a hit
  respawnIFrames:  2.0,   // longer iframes on respawn
  graze:           0.15,  // shots that only touch this outer edge of Booha don't hurt
  fireEvery:       0.46,  // seconds between shots, moving or not
  sugarFireBonus:  0.12,  // each pink candy in a row (up to 3): this much faster fire
};

// ── BOSS ─────────────────────────────────────────────────────
const BOSS_CONFIG = {
  every:       5,          // boss appears every N waves
  baseHp:      55,
  hpGainPerBoss: 45,       // +HP per successive boss
  baseSize:    1.6,        // size multiplier relative to normal bug
  sizeGrowth:  0.35,       // +size per successive boss
  cinematicDur: 2.2,       // seconds for boss intro cinematic
  shotDamage:  10,         // energy lost per boss bullet (a normal bug's does 10)
  shotDamageGain: 2,       // +damage per successive boss
  shotDamageMax: 20,
  fireEvery:   1.9,        // seconds between attacks in phase 1 (later phases are faster)
  spiteEvery:  1.4,        // hurting a boss makes it fire back, at most this often
};

// ── ROOMS ────────────────────────────────────────────────────
// Five waves each, boss included, then the next; after the last, from the top.
const ROOM_ORDER = ["forest", "mirror", "dark", "flip"];
const FINAL_WAVE = 20;       // beating this boss wins the game; after that it goes on for ever
const ROOMS = {
  forest: { id: "forest", boss: "dotty" },
  mirror: {
    id: "mirror", boss: "poopika", hue: 32, hueShift: 140,
    reflection: true,
    mendSec: 4.5,            // how long a broken reflection stays away
    title: { en: "MIRROR HALL", jp: "かがみの ろうか" },
    hint:  { en: "Your reflection fights too!", jp: "かがみの ブーハーも たたかうよ！" },
  },
  dark: {
    id: "dark", boss: "dotty", hue: 225, hueShift: 200,
    dark: true,
    title: { en: "LIGHTS OUT", jp: "まっくら" },
    hint:  { en: "Your shots light the way!", jp: "うった ひかりで さがそう！" },
  },
  flip: {
    id: "flip", boss: "king", hue: 275, hueShift: -45,
    flips: true,
    title: { en: "UPSIDE DOWN", jp: "さかさまの みち" },
    hint:  { en: "Hold on tight!", jp: "しっかり つかまってね！" },
  },
};
const ROOM_TITLE_SEC = 3.8;

const BOSS_NAMES = {
  dotty:   { en: "BIG DOTTY",  jp: "ビッグ ドッティ" },
  poopika: { en: "POOPIKA",    jp: "プピカ" },
  king:    { en: "KING DOTTY", jp: "キング ドッティ" },
};
const DARK_CONFIG = {
  depth:       0.93,   // how black: 0 = normal light, 1 = pitch black
  booLightSec: 2.4,    // a BOO lights the room this long
  blownLamp:   0.38,   // Booha's light after the boss blows on it
  blownSec:    3,
  blowEvery:   8,
};
const FLIP_CONFIG = {
  firstAfter: 6,       // seconds into the room
  every:      [11, 16],
  warnSec:    1.1,
  turnSec:    0.8,
  drop:       58,      // px a hanging Booha is lowered, to clear the score
};
const KING_CONFIG = {
  hp:            240,
  hpGainPerBoss: 60,
  damage:        12,
  fireEvery:     1.9,
  callEvery:     7,
  maxHelpers:    2,
};
const GIANT_CONFIG = {
  size:      2.5,
  eatSec:    5,
  fullSec:   1.3,      // sitting there stuffed, before the burp
  atOnce:    4,        // bugs in the air at the same time
  bossPower: 2,        // his shots on a boss meanwhile
  luck:      0.012,    // chance per beaten bug, besides one sure one in each room
};

// ── POOPIKA ──────────────────────────────────────────────────
const POOPIKA_CONFIG = {
  hp:            130,
  hpGainPerBoss: 45,
  damage:        12,
  swellSec:      1.8,        // staring this long makes her as big and ugly as she gets
  calmSec:       2.4,        // and looking away this long makes her small again
  swell:         0.55,       // how much bigger
  uglyArmor:     0.25,       // Booha's own shots while she is ugly
  mirrorPower:   2,          // the reflection's shots, and shots sent back by a BOO
  booCalms:      0.6,
  kissEvery:     1.7,
  shardEvery:    1.5,
  swapEvery:     9,
  swapWarn:      0.9,
  hintSec:       5,
};
const POOPIKA_LINES = {
  cute: [{ en: "Am I cute?", jp: "かわいい？" }, { en: "Look at me!", jp: "わたしを みて！" }, { en: "Am I cute? Am I cute?", jp: "ねえ、かわいい？" }],
  ugly: [{ en: "Keep looking...", jp: "もっと みて…" }, { en: "Why did you stop smiling?", jp: "どうして わらわないの？" }],
  swap: [{ en: "Switch!", jp: "いれかわれ！" }],
};

// ── BUGS WITH A JOB ──────────────────────────────────────────
// from = first wave; minGroup = only in groups this big; max = at once.
const BUG_JOBS = {
  thief:     { from: 6, chance: 0.08, minGroup: 4, max: 1, size: 1.25, ratio: 0.97, extraHp: 2,
               staySec: 11, runSpeed: 170, chaseSpeed: 300, fleeSpeed: 260, drops: ["star", "gold", "green", "blue"] },
  umbrella:  { from: 7, chance: 0.14, minGroup: 4, max: 4, size: 1.30, ratio: 1.11, extraHp: 0,
               openSec: 2.6, foldedSec: 1.8 },
  conductor: { from: 8, chance: 0.10, minGroup: 8, max: 1, size: 1.50, ratio: 1.07, extraHp: 5,
               beats: 8, volley: 8, confusedSec: 1.6 },
};

// ── WEAPON LEVELS ────────────────────────────────────────────
// Combo thresholds that unlock higher spread levels
const WEAPON_COMBO_THRESHOLDS = {
  level2: 7,   // spread gun
  level3: 15,  // burst gun
  level4: 30,  // pierce gun
};

// Weapon identity matters more than raw projectile count. Combo weapons stay
// readable and capped; candy weapons temporarily grant a distinct mode.
const WEAPON_MODES = {
  pulse:  { en: "PULSE",  jp: "パルス",  color: "#fff0a8" },
  spread: { en: "SPREAD", jp: "ひろがる", color: "#74d9ff" },
  burst:  { en: "BURST",  jp: "れんしゃ", color: "#ff8bd8" },
  pierce: { en: "PIERCE", jp: "かんつう", color: "#d2a5ff" },
};

// ── CANDY ────────────────────────────────────────────────────
const CANDY_TYPES = ["pink", "blue", "gold", "green", "star"];

// Pool of candy types to randomly pick from per wave bracket.
// pink  = energy + faster fire (stacks to 3, lost when hit)
// blue  = 30s spread gun
// star  = 30s pierce gun
// gold  = score bomb (wipes all normal bugs)
// green = shield (8s)
const CANDY_WEIGHTS = {
  early:  ["pink","pink","pink","blue"],               // wave 1–4
  mid:    ["pink","pink","pink","blue","blue"],         // wave 5–9
  late:   ["pink","pink","blue","blue","blue","gold"],  // wave 10–14
  chaos:  ["pink","pink","blue","blue","star","gold","green"], // wave 15+
};

const CANDY_CONFIG = {
  shieldDuration:   8.0,   // seconds shield lasts
  timedWeaponSecs:  30,    // seconds timed weapons last
  // Candy falls out of beaten bugs, never from the sky.
  firstAfterKills:  3,       // bugs to beat for the first candy of a run
  killsBetween:     [5, 8],  // then one candy per this many bugs (+1 every 4 waves)
  bossHitsPerCandy: 14,      // bosses drop one this often, and at each phase
  maxOnScreen:      2,
  mercyEnergy:      30,      // with this little energy left, the candy is always pink
};

// ── WAVE TIERS ───────────────────────────────────────────────
// Each tier defines how many bugs spawn per group (4 groups per wave).
// Progress within a tier smoothly interpolates between min and max group sizes.
const WAVE_TIERS = [
  // The first four waves are the onboarding runway. Keep four formations,
  // but make them small enough that the player reaches the first boss quickly.
  // "extra" bugs per group are added little by little over the tier.
  { from:  1, to:  4,  groups: [2,  3,  4,  4],  extra: 0  },
  { from:  5, to: 10,  groups: [4,  6,  8,  10], extra: 3  },
  { from: 11, to: 20,  groups: [5,  8,  10, 13], extra: 4  },
  { from: 21, to: 30,  groups: [8,  13, 18, 24], extra: 10 },
  { from: 31, to: 50,  groups: [12, 20, 28, 36], extra: 14 },
];

// ── WAVE PACING ──────────────────────────────────────────────
const WAVE_SCALE = {
  introDelaySec:         0.35,  // short breath before the wave begins
  waveCardSec:           1.15,  // cards should announce, not block play

  spawnIntervalBase:     0.38,  // seconds between bug spawns at wave 1
  spawnIntervalMin:      0.09,  // fastest possible spawn interval
  spawnIntervalDropPerWave: 0.010, // how much faster each wave gets

  // These follow the wave number (and the skill multiplier), so a run
  // continued at wave 12 is as hard as one that got there on foot.
  driftBase:             12,    // px of side-to-side drift at wave 1
  driftGainPerWave:      1.8,   // drift increase per wave
  driftMax:              62,    // hard cap on drift

  fireCooldownBase:      3.6,   // seconds between a bug's shots at wave 1
  fireCooldownMin:       1.6,   // fastest a bug can fire
  fireCooldownDropPerWave: 0.09, // how much faster each wave gets
  aimedShotChance:       0.28,  // this share of bug shots is aimed at Booha
};

// ── SOUND ────────────────────────────────────────────────────
const SOUND_CONFIG = {
  master:       0.8,
  effects:      1.9,
  music:        1.35,    // the march
  boo:          0.17,    // the shout, before "effects" makes it louder
  duckTo:       0.5,     // how far the music steps back for a BOO (1 = not at all)
  bookAhead:    0.3,     // seconds of music booked ahead; hides short stutters
  tempoPerWave: 1.6,      // beats per minute added each wave (songs set their own start)
  tempoRise:    0.55,     // this much faster by the last bug of a wave
  bossTempoRise: 0.32,    // and by a boss's last bit of health
  dangerEnergy: 25,       // heartbeat from here down
  maxVoices:    44,
  keptForMusic: 8,       // of those, never used by effects
};

// ── THE BOO ──────────────────────────────────────────────────
// Booha's shout (js/invaders-boo.js). 100 breath = one BOO.
const BOO_CONFIG = {
  startCharge:   40,
  perKill:       7,
  perBossHit:    1.5,
  perNearMiss:   9,      // a shot that just misses Booha
  nearMissGap:   34,     // px between Booha and that shot
  poseSec:       0.75,   // how long he screams
  crossSec:      0.55,   // seconds for the wave to cross the whole screen
  safeSec:       0.7,    // nothing hurts him while he shouts
  stunSec:       1.8,
  bossStunSec:   1.0,
  returnSpeed:   820,    // px/s of a shot sent back
  returnDamage:  2,
  hintShouts:    2,      // show the TAP hint until he has shouted this often
};

// ── DIVES ────────────────────────────────────────────────────
// A bug shivers, swoops at Booha, leaves by the bottom and comes back on top.
const DIVE_CONFIG = {
  startWave:     2,
  waitMin:       5,     // seconds before a bug wants to dive (again)
  waitMax:       13,
  restlessSec:   22,    // a group not beaten by then dives on any wave
  warnSec:       0.55,  // the shiver before it goes
  maxAtOnce:     3,     // one until wave 5, two until wave 10, then three
  speedMin:      240,   // px/s at the start of the swoop
  speedStartMax: 340,
  accel:         700,
  speedMax:      820,
  damage:        15,
};

// ── SKILL HEAT ───────────────────────────────────────────────
// Skill multiplier adjusts difficulty dynamically based on how
// quickly the player clears each group of bugs.
const SKILL_CONFIG = {
  initial:     1.0,
  carryMult:   0.88, // how much of last wave's skill carries over (0=reset, 1=full carry)
  carryAdd:    0.12,
  min:         0.70,
  max:         2.0,
  // Bonus HP added to bugs when skill is elevated
  bonusHpTiers: [
    { threshold: 1.3, bonus: 1 },
    { threshold: 1.6, bonus: 2 },
    { threshold: 1.9, bonus: 3 },
  ],
};

// ── COMBO ────────────────────────────────────────────────────
const COMBO_CONFIG = {
  decaySeconds: 2.8,  // seconds before combo resets with no kills
};

// ── FRIEND UNLOCKS ───────────────────────────────────────────
// Friends join the fight when the player reaches the given wave.
// img is loaded at runtime; src points to the asset.
const FRIENDS_UNLOCK = [
  { wave:  5, id: "blue",   src: ASSET_BASE + "blue-boo.webp",   color: "rgba(100,200,255,1)", shotColor: "#a8e8ff" },
  { wave: 10, id: "green",  src: ASSET_BASE + "green-boo.webp",  color: "rgba(100,255,160,1)", shotColor: "#afffcc" },
  { wave: 15, id: "pink",   src: ASSET_BASE + "pink-boo.webp",   color: "rgba(255,140,220,1)", shotColor: "#ffcfee" },
  { wave: 20, id: "purple", src: ASSET_BASE + "purple-boo.webp", color: "rgba(180,100,255,1)", shotColor: "#d4aaff" },
];

// ── MILESTONES ───────────────────────────────────────────────
// The banner after a boss goes down, by wave.
const MILESTONE_TEXT = {
   5: { en: "BOSS DOWN!",       jp: "ボスを たおした！" },
  10: { en: "TWO BOSSES DOWN!", jp: "２ひきめも たおした！" },
  15: { en: "UNSTOPPABLE!",     jp: "だれにも とめられない！" },
  20: { en: "INCREDIBLE!",      jp: "つよすぎ！！" },
  other: { en: "BOSS DOWN!",    jp: "ボスを たおした！" },
};

// ── STAR RATING THRESHOLDS ───────────────────────────────────
// Stars shown on game over screen based on wave reached.
const STAR_RATING_WAVES = [
  { stars: 3, wave: 20 },
  { stars: 2, wave: 10 },
  { stars: 1, wave:  5 },
  { stars: 0, wave:  0 },
];

const STAR_LABELS = [
  { jp: "まだまだ！",   en: "Keep trying!" },
  { jp: "いいね！",     en: "Nice job!" },
  { jp: "すごい！",     en: "Awesome!" },
  { jp: "かんぺき！",   en: "Perfect!" },
];

// ── DROPPER (! BOMBERS) ──────────────────────────────────────
const DROPPER_CONFIG = {
  startWave:       3,          // droppers begin spawning at this wave
  intervalBase:    12,         // seconds between spawns at wave 3
  intervalMin:     5,          // fastest spawn interval
  intervalDropPerWave: 0.4,    // how much faster each wave
  fallSpeedMin:    220,        // px/s min fall speed
  fallSpeedMax:    320,        // px/s max fall speed
  aimSpread:       0.20,       // ±fraction of screen width aim randomness
  playerDamage:    22,         // energy damage on direct player hit
  rockDamage:      3,          // bomber contact damages a rock; it does not delete it
};

// ── HIT STOP ─────────────────────────────────────────────────
// Brief game-freeze on kill — makes every shot feel weighted.
const HIT_STOP = {
  normalKill:  0.04,   // seconds to freeze on a normal bug kill
  bossHit:     0.05,   // seconds to freeze each time boss is damaged
  bossDeath:   0.10,   // seconds to freeze at the start of boss death sequence
};

// ── BOSS DEATH SEQUENCE ───────────────────────────────────────
// Staged explosion — small pops, then the big bang.
const BOSS_DEATH = {
  popCount:    6,      // number of small pre-explosions
  popInterval: 0.09,   // seconds between each small pop
  popSpread:   0.40,   // fraction of boss size for pop position spread
  bigDelay:    0.55,   // seconds after first pop before the main explosion
};

// ── DOTTY SPRITE STATES ───────────────────────────────────────
const DOTTY_SPRITES = {
  hurtFlashDur: 0.10,  // seconds the hurt sprite shows after taking a hit
};

// ── ENEMY SHADOW ─────────────────────────────────────────────
const SHADOW_CONFIG = {
  yOffset:     8,      // px below enemy centre
  xScale:      0.70,   // shadow ellipse width as fraction of enemy width
  yScale:      0.18,   // shadow ellipse height as fraction of enemy width
  alphaBase:   0.28,   // opacity at normal height
  alphaBoost:  0.14,   // extra opacity added as enemy gets closer to player
};

// ── SCREEN SHAKE MAGNITUDES ──────────────────────────────────
// Centralised so you can tune feel without hunting through engine code.
const SHAKE_CONFIG = {
  bugHit:       { mag:  8, dur: 0.20 },
  playerHit:    { mag:  8, dur: 0.20 },
  lifeLoss:     { mag: 22, dur: 1.00 },
  bossPhase:    { mag: 10, dur: 0.25 },
  bossPhase3:   { mag: 14, dur: 0.30 },
  bossDeath:    { mag: 28, dur: 1.20 },
  dropperRock:  { mag:  4, dur: 0.10 }, // small impact cue when a bomber damages a rock
  dropperPlayer:{ mag: 10, dur: 0.30 },
  bossCinematic:{ mag: 25, dur: 1.00 },
  boo:          { mag: 14, dur: 0.45 },
};

// ── TILT CONTROLS ────────────────────────────────────────────
const TILT_CONFIG = {
  deadZone:  4,    // degrees of tilt ignored (prevents drift)
  maxAngle:  8,    // degrees at which max speed is reached
  speed:     380,  // px/s at full tilt
};

// ── ROCK HP ──────────────────────────────────────────────────
const ROCK_CONFIG = {
  count:       4,
  baseHp:      8,
  hpGainPerWave: 2,
  maxHp:       30,
  shotDamage:  1,
};
