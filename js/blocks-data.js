/* Booha Blocks: board dimensions, piece definitions and palette. */
/* ── CANVAS ── */
const canvas = document.getElementById('game');
const ctx    = canvas.getContext('2d');
const COLS   = 10, ROWS = 20;
const CW = canvas.width, CH = canvas.height;  // 300 × 600
const CELL   = CW / COLS;                     // 30 exact
const BLOCK_CLEAR_FRAMES=14;

/* ══════════════════════════════════════════════════════
   PIECE COLORS — BOOHA PALETTE. Fixed forever.
   Color is NEVER stored. Always computed at draw time
   via displayBlockColor(name, lockedColor).
══════════════════════════════════════════════════════ */
const PIECE_COLORS = {
  I:    '#7dd3fc',   // sky
  J:    '#c084fc',   // violet
  L:    '#ff8dc7',   // pink
  O:    '#ffd166',   // soft gold
  S:    '#7ee7c1',   // mint
  Z:    '#ff7a90',   // coral pink
  T:    '#9b8cff',   // booha purple
  BOMB: '#ff3b30',   // flashing red — override-immune
  X2:   '#dfe7f2',   // silver
  X3:   '#f6c453',   // gold
};

/* Override tints for Booha Fever mode */
const OVERRIDE_COLORS = { silver: '#dfe7f2', gold: '#f6c453' };

/* ── PIECES ── */
const PIECE_MATRICES = {
  I:[[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],
  J:[[1,0,0],[1,1,1],[0,0,0]],
  L:[[0,0,1],[1,1,1],[0,0,0]],
  O:[[1,1],[1,1]],
  S:[[0,1,1],[1,1,0],[0,0,0]],
  Z:[[1,1,0],[0,1,1],[0,0,0]],
  T:[[0,1,0],[1,1,1],[0,0,0]],
  BOMB:[[0,1,0],[1,1,1],[0,0,0]],
  X2:  [[0,1,0],[1,1,1],[0,0,0]],
  X3:  [[0,1,0],[1,1,1],[0,0,0]],
};

/* Existing audio asset paths. */
const BASE='assets/blocks/';
const SFX={ bgm:['booha-tetris-january.mp3','booha-tetris-january-2.mp3','booha-tetris-january-3.mp3','bgm4.mp3'], line:'booha-tetris-sound.mp3', levelUp:'correct.mp3', danger:'too-high.mp3', gameOver:'game-over.mp3', bomb:'clear.mp3' };
