/* ── STATE ── */
let gameStarted=false, isGameOver=false, isPaused=false;
let isEnding=false, endTimer=0;
let score=0, linesTotal=0, currentLevel=1;
let elapsedMs=0;
const STEP_MS=1000/60;
let lastFrame=null, accumulatedMs=0, nextBlockGateCheck=0;
let gravityFrames=42, frameCounter=0, rafId=0;
let scoreMultiplier=1;
let combo=0, maxCombo=0, runSubmitted=false, resultPreviousBest=0;
const SAVE_ID='bonus:booha_blocks';

/* ── COLOR OVERRIDE (Booha Fever) ───────────────────────
   colorOverride = null | 'silver' | 'gold'
   Active for 45 seconds of play after X2/X3 lands.
   Affects DISPLAY ONLY — no cell data ever mutated.
   BOMB is always red regardless.
──────────────────────────────────────────────────────── */
let colorOverride    = null;
let colorOverrideEnd = 0;

/* Draw-time color resolver. Always returns the natural color.
   Fever (X2/X3) is visual overlay only — never touches block color. */
function displayBlockColor(name, naturalColor) {
  if (name === 'BOMB') return PIECE_COLORS.BOMB;
  if (name === 'X2' || name === 'X3') return naturalColor || PIECE_COLORS[name];
  if (colorOverride) return OVERRIDE_COLORS[colorOverride];
  return naturalColor || PIECE_COLORS[name];
}

  
/* Convenience wrappers */
function pieceDisplayColor(name) { return displayBlockColor(name, PIECE_COLORS[name]); }
function lockColor(name)         { return PIECE_COLORS[name]; }

function setColorOverride(type) {
  colorOverride    = type;
  colorOverrideEnd = elapsedMs + 45000;
  const multiBadge = document.getElementById('multiBadge');
  multiBadge.textContent  = type === 'silver' ? '2x SILVER' : '3x GOLD';
  multiBadge.style.display       = 'flex';
  multiBadge.style.background    = type === 'silver' ? 'rgba(203,213,225,.2)' : 'rgba(251,191,36,.2)';
  multiBadge.style.borderColor   = type === 'silver' ? 'rgba(203,213,225,.5)' : 'rgba(251,191,36,.5)';
  multiBadge.style.color         = type === 'silver' ? '#cbd5e1' : '#fbbf24';
}

function clearColorOverride() {
  if (!colorOverride) return;
  colorOverride    = null;
  colorOverrideEnd = 0;
  playBlockSfx('feverEnd');
  scoreMultiplier  = 1;
  /* Hide multiplier badge */
  const multiBadge = document.getElementById('multiBadge');
  multiBadge.style.display    = 'none';
  multiBadge.style.background = '';
  multiBadge.style.borderColor= '';
  multiBadge.style.color      = '';
  /* Restore HUD accent colors to normal CSS-driven state */
  [document.getElementById('linesVal'),
   document.getElementById('scoreVal'),
   document.getElementById('levelVal')].forEach(el => {
    if(el){ el.style.color = ''; el.style.textShadow = ''; }
  });
}

function tickColorOverride() {
  if (!colorOverride) return;
  if (elapsedMs >= colorOverrideEnd) clearColorOverride();
}

/* ── PLAYFIELD ── */
/* Each cell: null = empty, or { name, lockedColor, age } */
const playfield = [];
for (let r = 0; r < ROWS; r++) playfield.push(Array(COLS).fill(null));

let stackAge = 0;

/* ── PIECE BAG + SPECIAL ── */
const NORMAL_PIECES = ['I','J','L','O','S','Z','T'];
const bag = [];
function refillBag(){
  const k=[...NORMAL_PIECES];
  while(k.length){ const i=(Math.random()*k.length)|0; bag.push(k.splice(i,1)[0]); }
}

function pickNextName(){
  const r = Math.random();

  if (r < 0.02) return 'BOMB';              // 2%
  if (r < 0.028) return 'X2';               // 0.8%
  if (currentLevel >= 4 && r < 0.034) return 'X3'; // 0.6%, only level 4+

  if (!bag.length) refillBag();
  return bag.pop();
}

/* mkPiece — NO color stored. Display color always computed at draw time
   via pieceDisplayColor(piece.name). Lock color computed at lock time
   via lockColor(piece.name). piece.name is the only source of truth. */
function mkPiece(name){
  if(!name) name=pickNextName();
  const m = PIECE_MATRICES[name];
  const p={
    name,
    matrix: m.map(r=>r.slice()),
    row: name==='I'?-1:-2,
    col: Math.floor(COLS/2)-Math.ceil(m[0].length/2),
    special: name==='BOMB'||name==='X2'||name==='X3',
    seed: Math.random(),
  };
  p.faceCell=blockFaceCell(blockOccupied(p),p);
  return p;
}
let piece=mkPiece(), nextP=mkPiece();

function valid(m,row,col){
  for(let r=0;r<m.length;r++) for(let c=0;c<m[r].length;c++)
    if(m[r][c]){ const nr=row+r,nc=col+c; if(nc<0||nc>=COLS||nr>=ROWS)return false; if(nr>=0&&playfield[nr][nc])return false; }
  return true;
}
function rotate(m,dir=1){
  return m[0].map((_,i)=>dir>0?m.map(r=>r[i]).reverse():m.map(r=>r[m[0].length-1-i]));
}
function getGhost(){ let g=piece.row; while(valid(piece.matrix,g+1,piece.col))g++; return g; }

/* ── MULTIPLIER BADGE ── */
const multiBadge=document.getElementById('multiBadge');
function setMultiplier(n){
  scoreMultiplier=n;
  if(n>1){ multiBadge.textContent=n+'x'; multiBadge.style.display='flex'; }
  else multiBadge.style.display='none';
}

/* ── LINE CLEAR STATE ── */
let isClearing=false, clearRows=[], clearTick=0, clearN=0, bombClear=false, clearCalled=false;

/* ── SCORING ── */
const LINE_PTS=[0,100,300,500,800];
function scoreLines(n){
  const pts=(LINE_PTS[n]||0)*currentLevel;
  combo=Math.min(99,combo+1);
  maxCombo=Math.max(maxCombo,combo);
  const comboBonus=combo>1 ? (combo-1)*50*currentLevel : 0;
  score+=(pts+comboBonus)*scoreMultiplier;
  /* Color override keeps multiplier alive for its duration.
     Plain (non-override) multiplier is consumed on clear. */
  if(scoreMultiplier>1 && !colorOverride) scoreMultiplier=1;
}
function updateGravity(){ gravityFrames=Math.max(5,42-currentLevel*3); }
function calcLevel(){ return Math.max(1,1+Math.floor(linesTotal/10)); }

// The single next-piece boundary is also the safe point for an inversion.
function advanceBlockPiece(){
  piece=nextP;
  nextP=mkPiece();
  onBlockPieceBoundary();
  updateHud();
  updateDanger();
}

/* ── BOMB HANDLER ── */
function activateBomb(landRow, landCol){
  popEvent('bomb');
  playBlockSfx('bomb',{col:landCol+1});
  triggerShake(9,18);
  triggerFlash(.75,'rgba(255,80,0,.9)');
  const cx=(landCol+1.5)*CELL, cy=(landRow+0.5)*CELL;
  spawnBombExplosion(cx,cy);
  const filledRows=[];
  for(let r=ROWS-1;r>=0;r--){
    if(playfield[r].some(c=>c!==null)) filledRows.push(r);
    if(filledRows.length>=4) break;
  }
  if(filledRows.length>0){
    isClearing=true; bombClear=true; clearRows=filledRows.slice(); clearTick=BLOCK_CLEAR_FRAMES; clearN=filledRows.length;
    spawnLineClear(filledRows, 4);
  } else {
    combo=0;
    advanceBlockPiece();
  }
}

/* ── LOCK PIECE ── */
function lockPiece(strength=0.7,hard=false){
  if(piece.name==='BOMB'){
    let landRow=piece.row, landCol=piece.col;
    for(let r=0;r<piece.matrix.length;r++) for(let c=0;c<piece.matrix[r].length;c++)
      if(piece.matrix[r][c]){
        const pr=piece.row+r, pc=piece.col+c;
        if(pr<0){triggerGameOver();return;}
        landRow=pr; landCol=pc-1;
      }
    activateBomb(landRow, landCol);
    return;
  }

  const isX2 = piece.name==='X2';
  const isX3 = piece.name==='X3';

  if(piece.matrix.some((row,r)=>piece.row+r<0&&row.some(Boolean))){triggerGameOver();return;}

  // The face and object identity travel with each locked cell as rows settle.
  const cells=blockOccupied(piece);
  const faceCell=piece.faceCell||blockFaceCell(cells,piece);
  for(const {r,c} of cells){
    const pr=piece.row+r,pc=piece.col+c;
    playfield[pr][pc]={
      name:piece.name, lockedColor:lockColor(piece.name), age:stackAge,
      face:r===faceCell.r&&c===faceCell.c, seed:piece.seed
    };
  }
  animateBlockLock(piece,cells,strength);
  if(!hard)playBlockSfx('lock',{strength,col:piece.col+piece.matrix[0].length/2-0.5});
  if(strength>1)triggerShake(2.5,7);

  /* X2/X3: activate color override AFTER locking (so the special block
     itself locks in with its own color, not the override it just started) */
  if(isX2){ scoreMultiplier=2; setColorOverride('silver'); popEvent('silver'); playBlockSfx('silver'); }
  if(isX3){ scoreMultiplier=3; setColorOverride('gold'); popEvent('gold'); playBlockSfx('gold'); }

  const full=[];
  for(let r=0;r<ROWS;r++) if(playfield[r].every(c=>c!==0&&c!==null)) full.push(r);

  if(full.length){
    isClearing=true; clearRows=full.slice(); clearTick=BLOCK_CLEAR_FRAMES; clearN=full.length;
    stackAge++;
    /* During Booha Fever, flashes use the fever color and hit harder */
    const feverFlash = colorOverride==='silver' ? 'rgba(220,230,242,' : colorOverride==='gold' ? 'rgba(246,196,83,' : null;
    const fMult = colorOverride ? 1.4 : 1.0;  // fever boosts flash intensity
    if(clearN===4){ triggerShake(9,18);         triggerFlash(Math.min(1,.85*fMult), feverFlash ? feverFlash+'.95)' : 'rgba(255,230,100,.9)'); tetrisCelebration(); }
    else if(clearN===3){ triggerShake(5,13);    triggerFlash(Math.min(1,.55*fMult), feverFlash ? feverFlash+'.9)'  : 'rgba(200,130,255,.85)'); }
    else if(clearN===2){ triggerShake(3,9);     triggerFlash(Math.min(1,.30*fMult), feverFlash ? feverFlash+'.85)' : 'rgba(125,211,252,.8)'); }
    else              { triggerShake(1.5,5);    triggerFlash(Math.min(1,.12*fMult), feverFlash ? feverFlash+'.7)'  : 'rgba(255,255,255,.7)'); }
    spawnLineClear(full, clearN);
    playBlockSfx('clear',{lines:clearN,combo:combo+1});
    // The word starts with the hit, so its last letter lands with the rows.
    callClear(clearN);clearCalled=true;
    return;
  }
  combo=0;
  advanceBlockPiece();
}

function callClear(n){popEvent(['','clear','double','triple','four'][Math.min(n,4)]);}
function commitClear(){
  const n=clearRows.length;
  animateRowCollapse(clearRows);
  clearRows.sort((a,b)=>b-a).forEach(r=>playfield.splice(r,1));
  for(let i=0;i<n;i++) playfield.unshift(Array(COLS).fill(null));
  linesTotal+=n; scoreLines(n);
  if(combo>1)playBlockSfx('combo',{combo});
  playBlockSfx('land',{lines:n,combo});
  if(!bombClear&&!clearCalled)callClear(n);
  const party=n>=4&&!bombClear;
  bombClear=clearCalled=false;
  const nl=calcLevel();
  if(nl!==currentLevel){
    currentLevel=nl;
    if(!applyTheme(currentLevel,true))popEvent('level',currentLevel);
    playBlockSfx('level');
    updateGravity();
  }
  isClearing=false; clearRows=[];
  advanceBlockPiece();
  if(party)startGhostParty();
}

/* ── LOOP ── */
// Fixed 60 Hz simulation keeps gravity, clears and animation speed consistent.
function tickGame(){
  if(isEnding){
    endTimer--; tickShake(); updateBlockRoom(STEP_MS/1000); tickBlockMotion(STEP_MS/1000); updatePops(STEP_MS/1000); draw();
    ctx.save();
    ctx.fillStyle=`rgba(255,255,255,${BLOCKS_CALM?0.08:0.28+0.28*Math.sin(endTimer*0.3)})`;
    ctx.fillRect(0,0,CW,CH);
    if(endTimer<50){ ctx.globalAlpha=1-endTimer/50; ctx.fillStyle='#000'; ctx.fillRect(0,0,CW,CH); }
    ctx.restore();
    drawPops();
    if(endTimer<=0) finalizeGameOver();
    return;
  }
  elapsedMs+=STEP_MS;
  const wasTurning=blockFlipBusy();
  tickBlockFlip(STEP_MS/1000);
  tickBlockEvents(STEP_MS/1000);
  tickBlockMusic();
  updateBlockRoom(STEP_MS/1000);
  tickShake(); tickColorOverride(); tickBlockMotion(STEP_MS/1000); updateHud(); updatePops(STEP_MS/1000);
  if(isClearing){
    clearTick--; draw(); drawPops();
    if(clearTick<=0) commitClear();
    return;
  }
  if(wasTurning||blockFlipBusy()){draw();drawPops();return;}
  frameCounter++;
  if(frameCounter>=gravityFrames){
    frameCounter=0;
    stepD(false);
  }
  draw(); drawPops();
}

function loop(now){
  rafId=0;
  if(isGameOver||(!isEnding&&(isPaused||!gameStarted))) return;
  if(!isEnding&&blockRunWeek!==null&&now>=nextBlockGateCheck){
    nextBlockGateCheck=now+1000;
    if(!blockRunAccessValid()){expireBlockRun();return;}
  }
  if(lastFrame===null) lastFrame=now;
  accumulatedMs+=Math.min(100,Math.max(0,now-lastFrame));
  lastFrame=now;
  while(accumulatedMs+0.001>=STEP_MS&&!isGameOver){
    accumulatedMs=Math.max(0,accumulatedMs-STEP_MS);
    tickGame();
  }
  if(!isGameOver) rafId=requestAnimationFrame(loop);
}

function resumeLoop(){
  if(isGameOver||isEnding||!gameStarted) return;
  isPaused=false;
  if(rafId) cancelAnimationFrame(rafId);
  lastFrame=null;
  accumulatedMs=0;
  rafId=requestAnimationFrame(loop);
  resumeBGM();
}

function pauseRun(){
  isPaused=true;
  if(rafId&&!isEnding) cancelAnimationFrame(rafId);
  if(!isEnding) rafId=0;
  lastFrame=null;
  accumulatedMs=0;
  releaseControls();
  stopBlockSounds(true);
  pauseBGM();
}

function canInput(){return gameStarted&&!isGameOver&&!isEnding&&!isPaused&&!isClearing&&!blockFlipBusy();}
function moveBlock(dx){
  if(!canInput()||!valid(piece.matrix,piece.row,piece.col+dx))return;
  piece.col+=dx;
  animateBlockMove(piece,dx,0);
  playBlockSfx('move',{col:piece.col+piece.matrix[0].length/2-0.5});
}
function stepL(){moveBlock(-1);}
function stepR(){moveBlock(1);}
function stepRot(){
  if(!canInput())return;
  // A vertical reflection reverses handedness. Keep clockwise rotation
  // clockwise from the player's point of view in both orientations.
  const dir=blockWorldInverted()?-1:1;
  const turned=rotate(piece.matrix,dir);
  if(!valid(turned,piece.row,piece.col))return;
  if(piece.faceCell){
    const {r,c}=piece.faceCell;
    piece.faceCell=dir>0?{r:c,c:piece.matrix.length-1-r}:{r:piece.matrix[0].length-1-c,c:r};
  }
  piece.matrix=turned;
  animateBlockRotate(piece,dir);
  playBlockSfx('rotate',{col:piece.col+piece.matrix[0].length/2-0.5});
}
function stepD(soft=true){
  if(!canInput())return;
  if(valid(piece.matrix,piece.row+1,piece.col)){
    piece.row++;
    animateBlockMove(piece,0,1,soft);
    playBlockSfx(soft?'softDrop':'fall',{col:piece.col+piece.matrix[0].length/2-0.5});
  }else lockPiece(soft?0.85:0.7);
}
function hardDrop(){
  if(!canInput())return;
  const from=piece.row,to=getGhost();
  animateHardDrop(piece,from,to);
  piece.row=to;
  const strength=Math.min(1.45,0.9+(to-from)*0.055);
  playBlockSfx('hardDrop',{strength,col:piece.col+piece.matrix[0].length/2-0.5});
  lockPiece(strength,true);
}

/* ── GAME OVER ── */
function triggerGameOver(){
  if(isGameOver||isEnding)return;
  let previousBest=0;
  try{previousBest=Number(window.BoohaAdventure?.scores?.getHighScore?.(SAVE_ID))||0;}catch(_){}
  resultPreviousBest=previousBest;
  clearPops();
  popEvent(previousBest>0&&score>previousBest?'best':'over');
  isEnding=true;endTimer=80;isPaused=true;endBlockFlip();resetBlockEvents();stopDanger();pauseBGM();releaseControls();
  stopBlockSounds();
  playBlockSfx('over');
  submitBlockRun();
}

// Record the finished run at top-out, before the animation or any navigation.
function submitBlockRun(){
  if(runSubmitted)return;
  runSubmitted=true;
  if(!blockRunAccessValid()){expireBlockRun();return;}
  document.dispatchEvent(new CustomEvent('booha:gameEnd',{detail:{
    saveId:SAVE_ID, score, completed:linesTotal>0, time:elapsedMs,
    lines:linesTotal, level:currentLevel, maxCombo,
    recentRun:{lines:linesTotal, level:currentLevel, maxCombo, time:elapsedMs, completed:linesTotal>0}
  }}));
}
function finalizeGameOver(){
  if(isGameOver)return;
  isEnding=false;isGameOver=true;
  clearPops();
  ctx.fillStyle='#000';ctx.fillRect(0,0,CW,CH);
  shakeMag=0;shakeFrames=0;showGameOver();
  // Preserve the previous best from before submission for the result jingle.
  try{
    const prevBest=resultPreviousBest;
    const stars=window.BoohaGameRegistry?BoohaGameRegistry.starsForScore(SAVE_ID,score):0;
    queueBlockResultJingle(stars,prevBest>0&&score>prevBest);
  }catch(_){}
  submitBlockRun();
}

/* ── RESET ── */
function hardReset(){
  stopBlockSounds();
  resetBlockMusic();
  isGameOver=isPaused=isEnding=isClearing=false;
  score=linesTotal=frameCounter=0;
  lastFrame=null; accumulatedMs=0; nextBlockGateCheck=0;
  currentLevel=1;gravityFrames=42;elapsedMs=0;endTimer=0;
  combo=0;maxCombo=0;runSubmitted=false;resultPreviousBest=0;
  clearRows=[];clearTick=0;clearN=0;bombClear=clearCalled=false;parts.length=0;clearPops();clearBlockMotion();resetBlockFlip();resetBlockEvents();
  flashAlpha=0;shakeMag=0;shakeFrames=0;stackAge=0;
  /* Clear override state — do NOT call clearColorOverride() here because
     that scans the playfield; just zero the vars directly */
  colorOverride=null; colorOverrideEnd=0; scoreMultiplier=1;
  multiBadge.style.display='none';
  for(let r=0;r<ROWS;r++) playfield[r].fill(null);
  bag.length=0;piece=mkPiece();nextP=mkPiece();
  applyTheme(1);updateHud();
}
