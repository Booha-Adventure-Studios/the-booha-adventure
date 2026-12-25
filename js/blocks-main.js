/* ── GESTURE LOCK — touch devices only, never mouse ── */
(function(){
  if (!('ontouchstart' in window)) return;
  const o = { passive:false, capture:true };
  let lt = 0;
  document.addEventListener('gesturestart',  e => e.preventDefault(), o);
  document.addEventListener('gesturechange', e => e.preventDefault(), o);
  document.addEventListener('gestureend',    e => e.preventDefault(), o);
  document.addEventListener('touchstart', e => {
    if (e.touches.length > 1) { e.preventDefault(); return; }
    if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
      const now = Date.now();
      if (now - lt < 280) e.preventDefault();
    }
  }, o);
  document.addEventListener('touchend', e => {
    if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
      const now = Date.now();
      if (now - lt < 280) e.preventDefault();
      lt = now;
    }
  }, o);
  document.addEventListener('touchmove', e => {
    if (e.touches.length > 1) e.preventDefault();
  }, o);
  document.getElementById('game')?.addEventListener('contextmenu', e => e.preventDefault(), o);
})();

/* ── HUD ── */
const linesEl=document.getElementById('linesVal');
const scoreEl=document.getElementById('scoreVal');
const levelEl=document.getElementById('levelVal');
const timeEl =document.getElementById('timeVal');
function fmtTime(ms){ const s=Math.floor(ms/1000),m=Math.floor(s/60); return m+':'+(s%60+'').padStart(2,'0'); }
function updateHud(){
  linesEl.textContent=linesTotal; scoreEl.textContent=score; levelEl.textContent=currentLevel;
  drawNextPreview();
  setComboPop(combo);
  timeEl.textContent=fmtTime(elapsedMs);
  /* Booha Fever — HUD softly pulses silver or gold */
  const feverColor = colorOverride==='silver' ? '#dfe7f2' : colorOverride==='gold' ? '#f6c453' : null;
  [linesEl,scoreEl,levelEl].forEach(el=>{
    el.style.color     = feverColor || '';
    el.style.textShadow= feverColor ? '0 0 10px '+feverColor : '';
  });
}

function updateMemoryCard(){
  let entry=null;
  try{ entry=window.BoohaAdventure?.scores?.getEntry(SAVE_ID) || null; }catch(_){}
  const local=getBoard();
  const bestScore=entry?.highScore || local.reduce((m,e)=>Math.max(m,Number(e.score)||0),0);
  const bestLines=entry?.bestLines || local.reduce((m,e)=>Math.max(m,Number(e.lines)||0),0);
  const runs=entry?.attempts || local.length || 0;
  const scoreNode=document.getElementById('memoryBestScore');
  const linesNode=document.getElementById('memoryBestLines');
  const runsNode=document.getElementById('memoryRuns');
  if(scoreNode) scoreNode.textContent=bestScore;
  if(linesNode) linesNode.textContent=bestLines;
  if(runsNode) runsNode.textContent=runs;
}
document.addEventListener('booha:scoreSubmitted',()=>{
  updateMemoryCard();
  if(document.getElementById('memoryOverlay')?.style.display==='flex') renderMemoryHall();
});

/* ── SOUND CONTROLS ── */
function syncBlockAudioControls(){
  document.querySelectorAll?.('[data-block-volume]').forEach(input=>{
    const value=Math.round(blockAudioLevels[input.dataset.blockVolume]*100);
    if(Number(input.value)!==value)input.value=value;
  });
  document.querySelectorAll?.('[data-block-volume-value]').forEach(output=>{
    output.textContent=Math.round(blockAudioLevels[output.dataset.blockVolumeValue]*100)+'%';
  });
}
function mountBlockAudioControls(){
  document.querySelectorAll?.('[data-block-audio-panel]').forEach(panel=>{
    if(panel.querySelector('[data-block-volume]'))return;
    panel.innerHTML=`
      <label class="blocks-audio-row">
        <span>Music <small>音楽</small></span>
        <input type="range" min="0" max="100" step="5" value="100" data-block-volume="music" aria-label="Music volume / 音楽の音量">
        <output data-block-volume-value="music">100%</output>
      </label>
      <label class="blocks-audio-row">
        <span>Effects <small>効果音</small></span>
        <input type="range" min="0" max="100" step="5" value="100" data-block-volume="effects" aria-label="Effects volume / 効果音の音量">
        <output data-block-volume-value="effects">100%</output>
      </label>`;
  });
  syncBlockAudioControls();
}
document.addEventListener('input',e=>{
  const kind=e.target.dataset?.blockVolume;
  if(kind!=='music'&&kind!=='effects')return;
  setBlockAudioLevel(kind,Number(e.target.value)/100);
  syncBlockAudioControls();
});
document.addEventListener('change',e=>{
  if(e.target.dataset?.blockVolume==='effects')playUiConfirm();
});

/* ── INPUT ── */
const keyboardActions={
  ArrowLeft:stepL, ArrowRight:stepR, ArrowUp:stepRot,
  ArrowDown:stepD, ' ':hardDrop
};
document.addEventListener('keydown',e=>{
  if(!canInput()||!Object.prototype.hasOwnProperty.call(keyboardActions,e.key)) return;
  e.preventDefault();
  keyboardActions[e.key]();
});

const heldControls=[];
function releaseControls(){ heldControls.forEach(stop=>stop()); }

function bindHold(btn,fn,DAS=115,ARR=50){
  if(!btn)return;
  let hold=null,rep=null,active=false;
  const stop=()=>{active=false;clearTimeout(hold);clearInterval(rep);hold=rep=null;};
  const go=e=>{e.preventDefault();e.stopPropagation();if(active||!canInput())return;active=true;fn();if(!active)return;hold=setTimeout(()=>{if(active)rep=setInterval(fn,ARR);},DAS);};
  btn.addEventListener('pointerdown',e=>{try{btn.setPointerCapture(e.pointerId);}catch(_){}go(e);},{passive:false});
  btn.addEventListener('pointerup',   stop,{passive:true});
  btn.addEventListener('pointercancel',stop,{passive:true});
  btn.addEventListener('pointerleave', stop,{passive:true});
  btn.addEventListener('lostpointercapture', stop,{passive:true});
  heldControls.push(stop);
}
function bindTap(btn,fn){ if(!btn)return; btn.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();fn();},{passive:false}); }

bindHold(document.getElementById('moveLeftBtn'), stepL,115,50);
bindHold(document.getElementById('moveRightBtn'),stepR,115,50);
bindTap( document.getElementById('rotateBtn'),   stepRot);
bindHold(document.getElementById('moveDownBtn'), stepD,90,35);
const hardDropBtn=document.getElementById('hardDropBtn');
bindTap(hardDropBtn,hardDrop);
hardDropBtn?.addEventListener('click',e=>{if(e.detail===0)hardDrop();});

/* ── PAUSE ── */
const pauseBtn=document.getElementById('pauseBtn');
const pauseOverlay=document.getElementById('pauseOverlay');
function exitToAdventure(){
  pauseRun(); stopDanger();
  window.location.href='karasuki.html?room=room_02';
}
function setPaused(v){
  pauseOverlay.style.display=v?'flex':'none';
  if(v){pauseRun();shakeMag=0;shakeFrames=0;}
  else resumeLoop();
}
pauseBtn?.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(!gameStarted||isGameOver||isEnding)return;playUiClick();setPaused(!isPaused);},{passive:false});
document.getElementById('pauseResumeBtn')?.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();playUiConfirm();setPaused(false);},{passive:false});
document.getElementById('pauseExitBtn')?.addEventListener('pointerdown',e=>{
  e.preventDefault(); e.stopPropagation();
  playUiClick();
  exitToAdventure();
},{passive:false});
document.getElementById('headerExitBtn')?.addEventListener('pointerdown',e=>{
  e.preventDefault(); e.stopPropagation(); playUiClick(); exitToAdventure();
},{passive:false});

/* ── HELP ── */
const helpBtn=document.getElementById('helpBtn');
const helpOverlay=document.getElementById('helpOverlay');
const helpClose=document.getElementById('helpClose');
helpBtn?.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(!gameStarted||isGameOver||isEnding)return;playUiClick();pauseRun();pauseOverlay.style.display='none';helpOverlay.style.display='flex';},{passive:false});
helpClose?.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();playUiClick();helpOverlay.style.display='none';resumeLoop();},{passive:false});

/* ── LEADERBOARD ── */
function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
}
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
  updateMemoryCard();
}
const lbOverlay=document.getElementById('leaderboardOverlay');
const lbList=document.getElementById('leaderList');
let lbFromGame=false;
function renderBoard(){
  const b=getBoard();
  if(!b.length){lbList.innerHTML='<div class="lb-empty">まだスコアはありません<br>No scores yet</div>';return;}
  lbList.innerHTML=b.map((e,i)=>{
    const rc=i===0?'r1':i===1?'r2':i===2?'r3':'';
    const rl=i===0?'g':i===1?'p':i===2?'a':'';
    const d=new Date(e.at).toLocaleDateString('ja-JP',{timeZone:'Asia/Tokyo',month:'2-digit',day:'2-digit'});
    return`<div class="lb-row ${rc}"><div class="lb-rank ${rl}">#${i+1}</div><div class="lb-info"><div class="lb-name">${escapeHTML(e.name)}</div><div class="lb-meta"><div class="lb-chip">Score <span>${e.score}</span><small>スコア</small></div><div class="lb-chip">Lv <span>${e.level}</span><small>レベル</small></div><div class="lb-chip">${fmtTime(e.time||0)}<small>時間</small></div><div class="lb-chip">${d}<small>日付</small></div></div></div><div class="lb-lines">${e.lines}<small>LINES<br>ライン</small></div></div>`;
  }).join('');
}

/* ── MEMORY HALL ── */
const memoryOverlay=document.getElementById('memoryOverlay');
const memoryRecentList=document.getElementById('memoryRecentList');
let memoryFromGame=false;
function memoryEntry(){
  try{return window.BoohaAdventure?.scores?.getEntry(SAVE_ID)||null;}catch(_){return null;}
}
function memoryDate(ts){
  if(!ts)return '—';
  try{return new Date(ts).toLocaleDateString('ja-JP',{timeZone:'Asia/Tokyo',month:'2-digit',day:'2-digit'});}catch(_){return '—';}
}
function renderMemoryHall(){
  const entry=memoryEntry()||{};
  const local=getBoard();
  const bestScore=entry.highScore||local.reduce((m,e)=>Math.max(m,Number(e.score)||0),0);
  const bestLines=entry.bestLines||local.reduce((m,e)=>Math.max(m,Number(e.lines)||0),0);
  const bestCombo=entry.bestCombo||0;
  const runs=entry.attempts||local.length||0;
  const totalLines=entry.totalLines||local.reduce((m,e)=>m+(Number(e.lines)||0),0);
  document.getElementById('hallBestScore').textContent=Number(bestScore).toLocaleString('en-US');
  document.getElementById('hallBestLines').textContent=bestLines;
  document.getElementById('hallBestCombo').textContent=bestCombo;
  document.getElementById('hallRuns').textContent=runs;
  document.getElementById('hallTotalLines').textContent=totalLines;

  let recent=Array.isArray(entry.recentRuns)?entry.recentRuns:[];
  if(!recent.length) recent=local.slice(0,8).map(e=>({score:e.score,lines:e.lines,level:e.level,maxCombo:0,time:e.time,playedAt:e.at}));
  if(!recent.length){memoryRecentList.innerHTML='<div class="memory-empty">No memories yet.<br>まだ記録がありません。<br>Play a run and your history will appear here.</div>';return;}
  memoryRecentList.innerHTML=recent.slice(0,8).map((run,i)=>{
    const scoreValue=Number(run.score||0).toLocaleString('en-US');
    const time=run.time!=null?fmtTime(run.time):'—';
    return `<div class="memory-run"><div class="memory-run-index">#${i+1}</div><div class="memory-run-main"><div class="memory-run-score">${scoreValue} <span style="font-size:.55rem;color:rgba(255,255,255,.35);">SCORE</span></div><div class="memory-run-meta"><span>${run.lines||0} lines<small>ライン</small></span><span>Lv ${run.level||1}<small>レベル</small></span><span>Combo ${run.maxCombo||0}<small>コンボ</small></span><span>${time}<small>時間</small></span></div></div><div class="memory-run-date">${memoryDate(run.playedAt)}</div></div>`;
  }).join('');
}
function openMemoryHall(){
  memoryFromGame=gameStarted&&!isGameOver&&!isEnding;
  if(memoryFromGame){pauseRun();pauseOverlay.style.display='none';}
  renderMemoryHall();memoryOverlay.style.display='flex';
}
function closeMemoryHall(){
  memoryOverlay.style.display='none';
  if(memoryFromGame){resumeLoop();}
  else if(isGameOver){showStartOverlay();}
}
document.getElementById('trophyBtn')?.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();playUiClick();openMemoryHall();},{passive:false});
document.getElementById('memoryClose')?.addEventListener('pointerdown',e=>{e.preventDefault();playUiClick();closeMemoryHall();},{passive:false});
document.getElementById('memoryDone')?.addEventListener('pointerdown',e=>{e.preventDefault();playUiClick();closeMemoryHall();},{passive:false});
document.getElementById('memoryLocalBtn')?.addEventListener('pointerdown',e=>{e.preventDefault();playUiClick();memoryOverlay.style.display='none';openLeaderboard();},{passive:false});
memoryOverlay?.addEventListener('pointerdown',e=>{if(e.target===memoryOverlay)closeMemoryHall();},{passive:false});

function openLeaderboard(){lbFromGame=gameStarted&&!isGameOver;if(lbFromGame){pauseRun();}renderBoard();lbOverlay.style.display='flex';}
function closeLeaderboard(){lbOverlay.style.display='none';if(isGameOver){showStartOverlay();return;}if(lbFromGame){resumeLoop();}else showStartOverlay();}
document.getElementById('lbClose')?.addEventListener('pointerdown', e=>{e.preventDefault();playUiClick();closeLeaderboard();},{passive:false});
document.getElementById('lbDone')?.addEventListener('pointerdown',  e=>{e.preventDefault();playUiClick();closeLeaderboard();},{passive:false});
document.getElementById('lbClear')?.addEventListener('pointerdown', e=>{e.preventDefault();playUiClick();if(confirm('スコアをリセットしますか？')){setBoard([]);renderBoard();}},{passive:false});
lbOverlay?.addEventListener('pointerdown',e=>{if(e.target===lbOverlay)closeLeaderboard();},{passive:false});

/* ── NAME OVERLAY ── */
const nameOverlay=document.getElementById('nameOverlay');
const nameInput=document.getElementById('nameInput');
function openNameOverlay(){
  document.getElementById('goLines').textContent=linesTotal;
  document.getElementById('goScore').textContent=score;
  document.getElementById('goLevel').textContent=currentLevel;
  document.getElementById('goTime').textContent=fmtTime(elapsedMs);
  // Names are entered per run; do not carry one student's name to the next.
  nameInput.value='';
  nameOverlay.style.display='flex';
  setTimeout(()=>{try{nameInput.focus();}catch(_){}},80);
}
function submitName(){saveScore(nameInput.value);nameOverlay.style.display='none';openLeaderboard();}
document.getElementById('nameOkBtn')?.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();playUiConfirm();submitName();},{passive:false});
document.getElementById('nameSkipBtn')?.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();playUiClick();nameOverlay.style.display='none';showStartOverlay();},{passive:false});
nameInput?.addEventListener('keydown',e=>{if(e.key==='Enter')submitName();});

/* ── START ── */
const startOverlay=document.getElementById('startOverlay');
const startInner=document.getElementById('startInner');
function showStartOverlay(){
  resetBlockFlip();
  pauseBGM();
  stopBlockSounds();
  gameStarted=false;
  updateMemoryCard();
  startOverlay.style.display='flex';startOverlay.style.pointerEvents='auto';
  startInner.innerHTML=`
    <span class="corner corner-tl"></span><span class="corner corner-tr"></span>
    <span class="corner corner-bl"></span><span class="corner corner-br"></span>
    <div class="start-blocks">
      <div class="sblk"></div><div class="sblk"></div><div class="sblk"></div>
      <div class="sblk"></div><div class="sblk"></div><div class="sblk"></div>
    </div>
    <div class="start-title">Booha Blocks</div>
    <div class="start-sub">BOOHA ADVENTURE</div>
    <div class="start-tap menu-label">TAP TO START<small>タップしてスタート</small></div>
    <div class="start-desc">Move blocks · clear lines · go!<br><span>ブロックを動かしてラインを消そう</span></div>
    <div class="blocks-audio-panel" data-block-audio-panel></div>
    <div class="start-memory" id="memoryCard">
      <div class="memory-heading"><span>YOUR MEMORY</span><small>きろく</small></div>
      <div class="memory-grid">
        <div class="memory-stat"><strong class="memory-value" id="memoryBestScore">0</strong><span>BEST SCORE</span><small>最高スコア</small></div>
        <div class="memory-stat"><strong class="memory-value" id="memoryBestLines">0</strong><span>BEST LINES</span><small>最高ライン</small></div>
        <div class="memory-stat"><strong class="memory-value" id="memoryRuns">0</strong><span>RUNS</span><small>プレイ回数</small></div>
      </div>
    </div>
    <button id="startExitBtn" class="start-exit" type="button">✕ EXIT GAME<small>ゲームを終了 · カラスキーに戻る</small></button>`;
  mountBlockAudioControls();
  updateMemoryCard();
}
let starting=false;
function startFromOverlay(){
  if(gameStarted||starting)return;
  starting=true;
  const audioReady=unlockAudio();
  let count=3;
  playBlockSfx('countdown',{count});
  startInner.innerHTML=`<div class="big-countdown">${count}</div>`;
  const t=setInterval(()=>{
    count--;
    if(count>0){ playBlockSfx('countdown',{count}); startInner.innerHTML=`<div class="big-countdown">${count}</div>`; }
    else{
      clearInterval(t);
      setTimeout(async()=>{
        startOverlay.style.display='none';startOverlay.style.pointerEvents='none';
        await audioReady;hardReset();
        starting=false;
        gameStarted=true;
        popEvent('go');
        resumeLoop();
        if(document.hidden) setPaused(true);
      },360);
    }
  },660);
}
startOverlay?.addEventListener('pointerdown',e=>{
  if(e.target.closest && e.target.closest('.start-tap')){
    e.preventDefault();e.stopPropagation();startFromOverlay();
  }
},{passive:false});

document.addEventListener('pointerdown', e => {
  if (e.target && e.target.id === 'startExitBtn') {
    e.preventDefault(); e.stopPropagation();
    window.location.href = 'karasuki.html?room=room_02';
  }
}, { passive: false });  

document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&gameStarted&&!isGameOver&&!isEnding&&!isPaused) setPaused(true);
});
window.addEventListener('pagehide',()=>{
  if(gameStarted&&!isGameOver&&!isEnding&&!isPaused) setPaused(true);
  else {releaseControls();pauseBGM();}
});
window.addEventListener('blur',releaseControls);

mountBlockAudioControls();
applyTheme(1);
updateHud();
updateMemoryCard();
draw();
