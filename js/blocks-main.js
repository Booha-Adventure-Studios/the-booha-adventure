/* ── GESTURE LOCK — touch devices only, never mouse ── */
(function(){
  if (!('ontouchstart' in window)) return;
  // Fields, menu buttons and lists look after themselves (touch-action).
  const free = t => t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || !!t.closest?.('.arc-btn, .arc-list');
  const o = { passive:false, capture:true };
  let lt = 0;
  document.addEventListener('gesturestart',  e => e.preventDefault(), o);
  document.addEventListener('gesturechange', e => e.preventDefault(), o);
  document.addEventListener('gestureend',    e => e.preventDefault(), o);
  document.addEventListener('touchstart', e => {
    if (e.touches.length > 1) { e.preventDefault(); return; }
    if (!free(e.target)) {
      const now = Date.now();
      if (now - lt < 280) e.preventDefault();
    }
  }, o);
  document.addEventListener('touchend', e => {
    if (!free(e.target)) {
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

/* ── INPUT ── */
const keyboardActions={
  ArrowLeft:stepL, ArrowRight:stepR, ArrowUp:stepRot,
  ArrowDown:stepD, ' ':hardDrop
};
document.addEventListener('keydown',e=>{
  if(!canInput()||!Object.prototype.hasOwnProperty.call(keyboardActions,e.key)) return;
  if(e.key===' '&&e.target?.closest?.('button'))return;
  e.preventDefault();
  if(e.key===' '&&e.repeat)return;
  keyboardActions[e.key]();
});

const heldControls=[];
function releaseControls(){ heldControls.forEach(stop=>stop()); }

function bindHold(btn,fn,DAS=115,ARR=50){
  if(!btn)return;
  let hold=null,rep=null,active=false;
  const stop=()=>{active=false;clearTimeout(hold);clearInterval(rep);hold=rep=null;};
  const go=e=>{e.preventDefault();e.stopPropagation();if(active||!canInput())return;active=true;fn();if(!active)return;hold=setTimeout(()=>{if(active)rep=setInterval(fn,ARR);},DAS);};
  btn.addEventListener('pointerdown',e=>{if(e.button>0)return;try{btn.setPointerCapture(e.pointerId);}catch(_){}go(e);},{passive:false});
  btn.addEventListener('pointerup',   stop,{passive:true});
  btn.addEventListener('pointercancel',stop,{passive:true});
  btn.addEventListener('pointerleave', stop,{passive:true});
  btn.addEventListener('lostpointercapture', stop,{passive:true});
  btn.addEventListener('click',e=>{if(e.detail===0)fn();});
  heldControls.push(stop);
}
function bindTap(btn,fn){
  if(!btn)return;
  btn.addEventListener('pointerdown',e=>{if(e.button>0)return;e.preventDefault();e.stopPropagation();fn();},{passive:false});
  btn.addEventListener('click',e=>{if(e.detail===0)fn();});
}

bindHold(document.getElementById('moveLeftBtn'), stepL,115,50);
bindHold(document.getElementById('moveRightBtn'),stepR,115,50);
bindTap( document.getElementById('rotateBtn'),   stepRot);
bindHold(document.getElementById('moveDownBtn'), stepD,90,35);
const hardDropBtn=document.getElementById('hardDropBtn');
bindTap(hardDropBtn,hardDrop);

document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&gameStarted&&!isGameOver&&!isEnding&&!isPaused) setPaused(true);
});
window.addEventListener('pagehide',()=>{
  if(gameStarted&&!isGameOver&&!isEnding&&!isPaused) setPaused(true);
  else {releaseControls();pauseBGM();}
});
window.addEventListener('blur',releaseControls);

// Escape or P: closes what is open, otherwise pauses and goes on again.
document.addEventListener('keydown',e=>{
  if(e.repeat||e.target?.tagName==='INPUT'&&e.key!=='Escape')return;
  if(e.key!=='Escape'&&e.key!=='p'&&e.key!=='P')return;
  if(uncover())return;
  setPaused(!isPaused);
});

readSound();
applyTheme(1);
updateHud();
draw();
// The start screen shows the player's best, so it waits for their save.
if(window.BOOHA_READY)showHome();
else document.addEventListener('booha:ready',showHome,{once:true});
