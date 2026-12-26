/* Booha Blocks: every screen that covers the game. Start, countdown, Pause, game
   over, "are you sure?", How to Play, and the records. The markup is in
   booha_blocks.html, the shared look in theme/arcade-menu.css.

   One screen at a time. Some open over another one and give it back when they
   close (coverStack). blocks-engine.js calls showGameOver(); blocks-main.js wires
   the keyboard and boots. Nothing here touches the page until showHome(). */

const BLOCKS_GAME='booha_blocks',BLOCKS_MUTE_KEY='booha_blocks_muted';
const BLOCK_SCREENS=['homeScreen','countScreen','pauseScreen','overScreen','askScreen','recordsScreen','helpScreen'];
const OVER_SLEEP_MS=900;          // so a finger still dropping blocks can't skip the score
const byId=id=>document.getElementById(id);
const grouped=n=>Number(n||0).toLocaleString('en-US');
let blockScreen=null,coverStack=[],askAnswer=null,overWakesAt=0,blocksMuted=false,starting=false;
let blockRunWeek=null;
const GAME_CONTROL_IDS=['pauseBtn','moveLeftBtn','rotateBtn','moveRightBtn','moveDownBtn','hardDropBtn'];
const SCREEN_FOCUS={homeScreen:'startBtn',pauseScreen:'resumeBtn',overScreen:'overScreen',countScreen:'countScreen'};

function showScreen(id,focusId){
  BLOCK_SCREENS.forEach(other=>{byId(other).hidden=other!==id;});
  document.body.classList.toggle('is-home',id==='homeScreen');
  const shell=byId('blockGameShell');
  GAME_CONTROL_IDS.forEach(control=>{byId(control).disabled=id!==null;});
  shell.inert=id!==null;
  shell.setAttribute('aria-hidden',String(id!==null));
  blockScreen=id;
  const focus=byId(focusId||SCREEN_FOCUS[id]||(id===null?'game':id));
  focus?.focus({preventScroll:true});
}
function coverWith(id,focusId){
  const active=document.activeElement;
  const back=byId(blockScreen);
  coverStack.push({screen:blockScreen,focusId:back?.contains?.(active)?active.id:null});
  showScreen(id,focusId);
}
// Closes the top screen. False when nothing is open over another.
function uncover(){
  if(!coverStack.length)return false;
  askAnswer=null;
  const back=coverStack.pop();
  const focus=back.focusId&&byId(back.focusId);
  showScreen(back.screen,focus&&!focus.disabled?back.focusId:null);
  return true;
}

// Keep keyboard navigation inside the currently displayed menu, including
// the countdown and the short lock on the game-over buttons.
document.addEventListener('keydown',e=>{
  if(e.key!=='Tab'||!blockScreen)return;
  const screen=byId(blockScreen),buttons=Array.from(screen.querySelectorAll('button:not([disabled])'));
  const edge=e.shiftKey?buttons[buttons.length-1]:buttons[0];
  const boundary=e.shiftKey?buttons[0]:buttons[buttons.length-1];
  if(!buttons.length||!buttons.includes(document.activeElement)||document.activeElement===boundary){
    e.preventDefault();(edge||screen).focus({preventScroll:true});
  }
});

// ── Little blocks for the pictures ───────────────────────────
// "T" is a tile in that piece's color, "t" the same one with eyes, "." a gap.
const TILE_COLORS={I:PIECE_COLORS.I,J:PIECE_COLORS.J,L:PIECE_COLORS.L,O:PIECE_COLORS.O,S:PIECE_COLORS.S,Z:PIECE_COLORS.Z,T:PIECE_COLORS.T,B:PIECE_COLORS.BOMB,2:PIECE_COLORS.X2,3:PIECE_COLORS.X3};
function buildTiles(){
  document.querySelectorAll('.tiles:empty').forEach(box=>{
    const rows=box.dataset.tiles.split('/');
    box.style.setProperty('--columns',Math.max(...rows.map(row=>row.length)));
    let eyes=0;
    rows.forEach((row,r)=>Array.from(row).forEach((name,c)=>{
      if(name==='.')return;
      const tile=document.createElement('i'),color=TILE_COLORS[name.toUpperCase()];
      tile.style.cssText=`grid-area:${r+1}/${c+1};--c:${color}`;
      if(name==='2'||name==='3')tile.textContent=name+'x';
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

// The weekly permission belongs to the occurrence in which this run began.
function currentBlockWeek(){
  const calendar=window.CALENDAR;
  return calendar?calendar.getCurriculumWeekOccurrenceKey(calendar.getCurrentCurriculumWeek()):null;
}
function blockRunAccessValid(){
  return ArcadeMenu.unlocked(BLOCKS_GAME)&&currentBlockWeek()===blockRunWeek;
}
function expireBlockRun(){
  starting=false;gameStarted=false;isEnding=false;
  pauseRun();stopDanger();
  window.location.reload();
}

// 3, 2, 1, GO! The board behind it is already empty.
function startRun(){
  if(starting)return;
  // A new week: load again, and the page's own gate decides.
  if(!ArcadeMenu.unlocked(BLOCKS_GAME)){window.location.reload();return;}
  starting=true;
  blockRunWeek=currentBlockWeek();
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
      if(!blockRunAccessValid()){expireBlockRun();return;}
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
    if(blockScreen!=='pauseScreen')return;
    if(!blockRunAccessValid()){expireBlockRun();return;}
    coverStack=[];
    showScreen(null);
    resumeLoop();
  }
}

// ── Game over ────────────────────────────────────────────────
function showGameOver(){
  const best=resultPreviousBest>0&&score>resultPreviousBest,over=byId('overScreen');
  coverStack=[];
  ArcadeMenu.title(byId('overTitle'),best?'NEW BEST!':'BOO... HOO',BLOCKS_GAME);
  byId('overJp').textContent=best?'しんきろく！':'ざんねん！';
  ArcadeMenu.stats(byId('overStats'),[[grouped(score),'SCORE','スコア','gold'],[grouped(Math.max(score,resultPreviousBest)),'BEST','ベスト','pink'],[grouped(linesTotal),'LINES','ライン','blue']]);
  over.classList.toggle('is-best',best);
  over.classList.add('is-waking');
  const buttons=['againBtn','overRecordsBtn','overExitBtn'];
  buttons.forEach(id=>{byId(id).disabled=true;});
  overWakesAt=performance.now()+OVER_SLEEP_MS;
  setTimeout(()=>{
    over.classList.remove('is-waking');
    buttons.forEach(id=>{byId(id).disabled=false;});
    if(blockScreen==='overScreen')byId('againBtn').focus({preventScroll:true});
  },OVER_SLEEP_MS);
  showScreen('overScreen');
}
const overAsleep=()=>blockScreen==='overScreen'&&performance.now()<overWakesAt;

// ── Are you sure? ────────────────────────────────────────────
const BLOCK_QUESTIONS={
  restart:{title:'START OVER?',jp:'はじめから？',note:["This score won't be saved",'この スコアは のこらないよ'],yes:['RESTART','はじめから'],no:['KEEP PLAYING','つづける'],color:'gold'},
  exit:{title:'BYE BYE?',jp:'やめる？',note:["This score won't be saved",'この スコアは のこらないよ'],yes:['EXIT','やめる'],no:['KEEP PLAYING','つづける'],color:'red'}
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

// Retired Nov and Dec 2026: names once typed on this device. The scoreboard that
// showed them is gone, so remove them without reading them.
try{localStorage.removeItem('booha_blocks_name');localStorage.removeItem('booha_blocks_lb_v2');}catch(_){}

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
menuButton('overRecordsBtn',playUiClick,showRecords);
menuButton('overExitBtn',playUiClick,exitToAdventure);
menuButton('askNoBtn',playUiConfirm,uncover);
menuButton('askYesBtn',playUiClick,()=>{const yes=askAnswer;uncover();if(yes)yes();});
menuButton('recordsBackBtn',playUiClick,uncover);
menuButton('helpCloseBtn',playUiConfirm,uncover);
document.addEventListener('booha:scoreSubmitted',()=>{if(blockScreen==='recordsScreen')renderRecords();});
