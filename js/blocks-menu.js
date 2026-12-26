/* Booha Blocks: every screen that covers the game. Start, countdown, Pause, game
   over, "are you sure?", How to Play, and the records. The markup is in
   booha_blocks.html, the shared look in theme/arcade-menu.css.

   One screen at a time. Some open over another one and give it back when they
   close (coverStack). blocks-engine.js calls showGameOver(); blocks-main.js wires
   the keyboard and boots. Nothing here touches the page until showHome(). */

const BLOCKS_GAME='booha_blocks',BLOCKS_MUTE_KEY='booha_blocks_muted';
const BLOCK_SCREENS=['homeScreen','countScreen','pauseScreen','overScreen','askScreen','nameScreen','recordsScreen','boardScreen','helpScreen'];
const OVER_SLEEP_MS=900;          // so a finger still dropping blocks can't skip the score
const byId=id=>document.getElementById(id);
const grouped=n=>Number(n||0).toLocaleString('en-US');
let blockScreen=null,coverStack=[],askAnswer=null,overWakesAt=0,blocksMuted=false,starting=false,nameSaved=false;

function showScreen(id,focusId){
  BLOCK_SCREENS.forEach(other=>{byId(other).hidden=other!==id;});
  document.body.classList.toggle('is-home',id==='homeScreen');
  blockScreen=id;
  if(focusId)byId(focusId).focus({preventScroll:true});
}
function coverWith(id,focusId){coverStack.push(blockScreen);showScreen(id,focusId);}
// Closes the top screen. False when nothing is open over another.
function uncover(){
  if(!coverStack.length)return false;
  askAnswer=null;
  showScreen(coverStack.pop());
  return true;
}

// ── Little blocks for the pictures ───────────────────────────
// "T" is a tile in that piece's color, "t" the same one with eyes, "." a gap.
const TILE_COLORS={I:PIECE_COLORS.I,J:PIECE_COLORS.J,L:PIECE_COLORS.L,O:PIECE_COLORS.O,S:PIECE_COLORS.S,Z:PIECE_COLORS.Z,T:PIECE_COLORS.T,B:PIECE_COLORS.BOMB,3:PIECE_COLORS.X3};
function buildTiles(){
  document.querySelectorAll('.tiles:empty').forEach(box=>{
    const rows=box.dataset.tiles.split('/');
    box.style.setProperty('--columns',Math.max(...rows.map(row=>row.length)));
    let eyes=0;
    rows.forEach((row,r)=>Array.from(row).forEach((name,c)=>{
      if(name==='.')return;
      const tile=document.createElement('i'),color=TILE_COLORS[name.toUpperCase()];
      tile.style.cssText=`grid-area:${r+1}/${c+1};--c:${color}`;
      if(name==='3')tile.textContent='3x';
      if(name!==name.toUpperCase()){
        const face=document.createElement('u');
        face.style.animationDelay=`${-1.7*eyes++}s`;
        tile.append(face);
      }
      box.append(tile);
    }));
  });
}

// ── Start screen ─────────────────────────────────────────────
function memoryEntry(){
  try{return window.BoohaAdventure?.scores?.getEntry(SAVE_ID)||null;}catch(_){return null;}
}
function showHome(){
  const entry=memoryEntry()||{};
  coverStack=[];
  buildTiles();
  ArcadeMenu.title(byId('homeTitle'),'BOOHA BLOCKS',BLOCKS_GAME);
  byId('homeStats').hidden=!entry.attempts;
  ArcadeMenu.stats(byId('homeStats'),[[grouped(entry.highScore),'BEST','ベスト','gold'],[grouped(entry.bestLines),'LINES','ライン','blue']]);
  const jp=ArcadeMenu.exit('room_02').jp;
  ['pauseExitBtn','overExitBtn'].forEach(id=>ArcadeMenu.label(byId(id),'EXIT',jp));
  showSound();
  showScreen('homeScreen');
}

// 3, 2, 1, GO! The board behind it is already empty.
function startRun(){
  if(starting)return;
  // A new week: load again, and the page's own gate decides.
  if(!ArcadeMenu.unlocked(BLOCKS_GAME)){window.location.reload();return;}
  starting=true;
  coverStack=[];
  const audioReady=unlockAudio();
  gameStarted=false;
  hardReset();draw();
  const count=n=>{
    ArcadeMenu.title(byId('countNumber'),String(n),BLOCKS_GAME);
    playBlockSfx('countdown',{count:n});
  };
  showScreen('countScreen');
  let left=3;
  count(left);
  const timer=setInterval(()=>{
    left--;
    if(left>0){count(left);return;}
    clearInterval(timer);
    setTimeout(async()=>{
      await audioReady;
      starting=false;
      gameStarted=true;
      showScreen(null);
      popEvent('go');
      resumeLoop();
      if(document.hidden)setPaused(true);
    },360);
  },660);
}

// ── Pause ────────────────────────────────────────────────────
function setPaused(on){
  if(!gameStarted||isGameOver||isEnding)return;
  if(on){
    if(blockScreen)return;
    pauseRun();shakeMag=0;shakeFrames=0;
    ArcadeMenu.title(byId('pauseTitle'),'PAUSE',BLOCKS_GAME);
    ArcadeMenu.stats(byId('pauseStats'),[[grouped(score),'SCORE','スコア','gold'],[grouped(linesTotal),'LINES','ライン','blue'],[String(currentLevel),'LEVEL','レベル','mint']]);
    showScreen('pauseScreen','resumeBtn');
  }else{
    coverStack=[];
    showScreen(null);
    resumeLoop();
  }
}

// ── Game over ────────────────────────────────────────────────
function showGameOver(){
  const best=resultPreviousBest>0&&score>resultPreviousBest,over=byId('overScreen');
  coverStack=[];
  nameSaved=false;
  ArcadeMenu.title(byId('overTitle'),best?'NEW BEST!':'BOO... HOO',BLOCKS_GAME);
  byId('overJp').textContent=best?'しんきろく！':'ざんねん！';
  ArcadeMenu.stats(byId('overStats'),[[grouped(score),'SCORE','スコア','gold'],[grouped(Math.max(score,resultPreviousBest)),'BEST','ベスト','pink'],[grouped(linesTotal),'LINES','ライン','blue']]);
  byId('overNameBtn').disabled=false;
  over.classList.toggle('is-best',best);
  over.classList.add('is-waking');
  overWakesAt=performance.now()+OVER_SLEEP_MS;
  setTimeout(()=>{
    over.classList.remove('is-waking');
    if(blockScreen==='overScreen')byId('againBtn').focus({preventScroll:true});
  },OVER_SLEEP_MS);
  showScreen('overScreen');
}
const overAsleep=()=>blockScreen==='overScreen'&&performance.now()<overWakesAt;

// ── Are you sure? ────────────────────────────────────────────
const BLOCK_QUESTIONS={
  restart:{title:'START OVER?',jp:'はじめから？',note:["This score won't be saved",'この スコアは のこらないよ'],yes:['RESTART','はじめから'],no:['KEEP PLAYING','つづける'],color:'gold'},
  exit:{title:'BYE BYE?',jp:'やめる？',note:["This score won't be saved",'この スコアは のこらないよ'],yes:['EXIT','やめる'],no:['KEEP PLAYING','つづける'],color:'red'},
  reset:{title:'ERASE IT ALL?',jp:'ぜんぶ けす？',note:['Every name on the scoreboard','スコアボードの なまえ ぜんぶ'],yes:['ERASE','けす'],no:['KEEP IT','のこす'],color:'red'}
};
function askFirst(kind,yes){
  const q=BLOCK_QUESTIONS[kind];
  ArcadeMenu.title(byId('askTitle'),q.title,BLOCKS_GAME);
  byId('askJp').textContent=q.jp;
  ArcadeMenu.label(byId('askNote'),...q.note);
  ArcadeMenu.label(byId('askYesBtn'),...q.yes);
  ArcadeMenu.label(byId('askNoBtn'),...q.no);
  byId('askYesBtn').className='arc-btn arc-btn--'+q.color;
  coverWith('askScreen','askNoBtn');
  askAnswer=yes;
}
// A run in progress throws its score away, so ask. With no score, just go.
function leaveRun(kind,go){
  if(blockScreen==='pauseScreen'&&score>0)askFirst(kind,go);else go();
}
function exitToAdventure(){
  pauseRun();stopDanger();
  window.location.href=ArcadeMenu.exit('room_02').url;
}

// ── How to Play ──────────────────────────────────────────────
function showHelp(){
  buildTiles();
  ArcadeMenu.title(byId('helpTitle'),'HOW TO PLAY',BLOCKS_GAME);
  coverWith('helpScreen','helpCloseBtn');
}

// ── Sound ────────────────────────────────────────────────────
function readSound(){
  try{blocksMuted=localStorage.getItem(BLOCKS_MUTE_KEY)==='1';}catch(_){blocksMuted=false;}
  if(blocksMuted)applySound();
}
function applySound(){['music','effects'].forEach(kind=>setBlockAudioLevel(kind,blocksMuted?0:1));}
function showSound(){
  const icon=byId('homeSoundBtn'),button=byId('pauseSoundBtn');
  [icon,button].forEach(b=>{b.classList.toggle('is-off',blocksMuted);b.setAttribute('aria-pressed',String(!blocksMuted));});
  ArcadeMenu.label(button,blocksMuted?'SOUND OFF':'SOUND ON',blocksMuted?'サウンド オフ':'サウンド オン');
}
function toggleSound(){
  blocksMuted=!blocksMuted;
  try{localStorage.setItem(BLOCKS_MUTE_KEY,blocksMuted?'1':'0');}catch(_){}
  applySound();showSound();
  if(!blocksMuted){ensureBlockEffects(true);playUiConfirm();}
}

// ── Records: the player's own, kept with their save ──────────
function shortDate(ts){
  if(!ts)return '';
  try{return new Date(ts).toLocaleDateString('ja-JP',{timeZone:'Asia/Tokyo',month:'2-digit',day:'2-digit'});}catch(_){return '';}
}
function listRow(place,name,points,details){
  const row=document.createElement('li'),number=document.createElement('span'),who=document.createElement('em'),big=document.createElement('b'),small=document.createElement('small');
  number.textContent=place;who.textContent=name;big.textContent=grouped(points);small.textContent=details.filter(Boolean).join(' ・ ');
  row.append(number,big,who,small);
  return row;
}
function emptyRow(en,jp){
  const row=document.createElement('li');
  row.className='is-empty';
  ArcadeMenu.label(row,en+' ',jp);
  return row;
}
function renderRecords(){
  const entry=memoryEntry()||{},recent=Array.isArray(entry.recentRuns)?entry.recentRuns:[];
  ArcadeMenu.stats(byId('recordsStats'),[
    [grouped(entry.highScore),'BEST','ベスト','gold'],
    [grouped(entry.bestLines),'LINES','ライン','blue'],
    [grouped(entry.bestCombo),'COMBO','コンボ','pink'],
    [grouped(entry.attempts),'RUNS','プレイ','mint'],
    [grouped(entry.totalLines),'TOTAL','ぜんぶ','orange']
  ]);
  byId('recentList').replaceChildren(...(recent.length
    ?recent.slice(0,8).map((run,i)=>listRow(`${i+1}`,`${run.lines||0} LINES`,run.score,[`LV ${run.level||1}`,run.time!=null?fmtTime(run.time):'',shortDate(run.playedAt)]))
    :[emptyRow('No runs yet. Go and play!','まだ きろくが ないよ。あそんでみよう！')]));
}
function showRecords(){
  ArcadeMenu.title(byId('recordsTitle'),'RECORDS',BLOCKS_GAME);
  renderRecords();
  coverWith('recordsScreen','recordsBackBtn');
}

// ── Scoreboard: names typed in on this device ────────────────
const LB_KEY='booha_blocks_lb_v2';
// Retired Nov 2026: a device-wide saved name carried one student's name to the
// next on shared iPads. Remove the old key without reading its value.
try{localStorage.removeItem('booha_blocks_name');}catch(_){}
function getBoard(){try{const b=JSON.parse(localStorage.getItem(LB_KEY)||'[]');return Array.isArray(b)?b:[];}catch(_){return[];}}
function setBoard(a){try{localStorage.setItem(LB_KEY,JSON.stringify(a));}catch(_){}}
function saveScore(name){
  name=String(name||'').trim().slice(0,18)||'ブーハー';
  const b=getBoard();
  b.push({name,lines:linesTotal,score,level:currentLevel,time:elapsedMs,at:Date.now()});
  b.sort((a,b2)=>(b2.score-a.score)||(b2.lines-a.lines)||(b2.at-a.at));
  setBoard(b.slice(0,20));
}
function renderBoard(){
  const board=getBoard();
  byId('boardList').replaceChildren(...(board.length
    ?board.map((e,i)=>listRow(`${i+1}`,String(e.name??''),e.score,[`${e.lines||0} LINES`,`LV ${e.level||1}`,shortDate(e.at)]))
    :[emptyRow('No names yet','まだ なまえが ないよ')]));
  byId('boardResetBtn').disabled=!board.length;
}
function showBoard(){
  ArcadeMenu.title(byId('boardTitle'),'SCOREBOARD',BLOCKS_GAME);
  renderBoard();
  coverWith('boardScreen','boardBackBtn');
}
function showName(){
  if(nameSaved)return;
  const nameInput=byId('nameInput');
  ArcadeMenu.title(byId('nameTitle'),'YOUR NAME?',BLOCKS_GAME);
  // Names are entered per run; do not carry one student's name to the next.
  nameInput.value='';
  coverWith('nameScreen','nameInput');
}
function submitName(){
  if(blockScreen!=='nameScreen'||nameSaved)return;
  nameSaved=true;
  saveScore(byId('nameInput').value);
  byId('overNameBtn').disabled=true;       // one name for each run
  uncover();
  showBoard();
}

// ── Buttons ──────────────────────────────────────────────────
function menuButton(id,sound,action){
  byId(id)?.addEventListener('click',()=>{
    if(starting||overAsleep())return;
    if(sound)sound();
    action();
  });
}
menuButton('startBtn',null,startRun);
menuButton('homeExitBtn',playUiClick,exitToAdventure);
menuButton('homeSoundBtn',null,toggleSound);
menuButton('homeHelpBtn',playUiClick,showHelp);
menuButton('homeRecordsBtn',playUiClick,showRecords);
menuButton('pauseBtn',playUiClick,()=>setPaused(true));
menuButton('resumeBtn',playUiConfirm,()=>setPaused(false));
menuButton('restartBtn',playUiClick,()=>leaveRun('restart',startRun));
menuButton('pauseSoundBtn',null,toggleSound);
menuButton('pauseHelpBtn',playUiClick,showHelp);
menuButton('pauseExitBtn',playUiClick,()=>leaveRun('exit',exitToAdventure));
menuButton('againBtn',null,startRun);
menuButton('overNameBtn',playUiClick,showName);
menuButton('overRecordsBtn',playUiClick,showRecords);
menuButton('overExitBtn',playUiClick,exitToAdventure);
menuButton('askNoBtn',playUiConfirm,uncover);
menuButton('askYesBtn',playUiClick,()=>{const yes=askAnswer;uncover();if(yes)yes();});
menuButton('nameOkBtn',playUiConfirm,submitName);
menuButton('nameBackBtn',playUiClick,uncover);
menuButton('boardBtn',playUiClick,showBoard);
menuButton('recordsBackBtn',playUiClick,uncover);
menuButton('boardResetBtn',playUiClick,()=>askFirst('reset',()=>{setBoard([]);renderBoard();}));
menuButton('boardBackBtn',playUiClick,uncover);
menuButton('helpCloseBtn',playUiConfirm,uncover);
byId('nameInput')?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();submitName();}});
document.addEventListener('booha:scoreSubmitted',()=>{if(blockScreen==='recordsScreen')renderRecords();});
