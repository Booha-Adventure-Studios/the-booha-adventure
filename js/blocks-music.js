/* Booha Blocks: existing BGM and danger track playback. */
let bgmIdx=0;
const bgmAudio=new Audio(BASE+SFX.bgm[0]);
const dangerAudio=new Audio(BASE+SFX.danger);
bgmAudio.preload='none'; dangerAudio.preload='none';
/* Audio Pass 4: music volume that also works on iPad (js/booha-sfx.js). */
function setTrackVolume(a,v){ if(window.BoohaSFX&&typeof BoohaSFX.setVolume==='function') BoohaSFX.setVolume(a,v); else a.volume=v; }
setTrackVolume(bgmAudio,0.28); setTrackVolume(dangerAudio,0.55); dangerAudio.loop=true;
bgmAudio.addEventListener('ended',()=>{ bgmIdx=(bgmIdx+1)%SFX.bgm.length; bgmAudio.src=BASE+SFX.bgm[bgmIdx]; resumeBGM(); });
function pauseBGM(){
  bgmAudio.pause();
  dangerAudio.pause();
}
function resumeBGM(){
  if(!audioUnlocked||!gameStarted||isGameOver||isEnding||isPaused||document.hidden) return;
  if(dangerOn){
    bgmAudio.pause();
    dangerAudio.play().catch(()=>{});
  }else{
    dangerAudio.pause();
    bgmAudio.play().catch(()=>{});
  }
}
let dangerOn=false;
function stackH(){ for(let r=0;r<ROWS;r++) if(playfield[r]?.some(Boolean)) return ROWS-r; return 0; }
function updateDanger(){
  if(!gameStarted||isGameOver||isEnding){stopDanger();return;}
  const danger=stackH()>=14;
  if(danger===dangerOn) return;
  if(!danger){stopDanger();return;}
  dangerOn=true;
  popEvent('danger');
  dangerAudio.currentTime=0;
  resumeBGM();
}
function stopDanger(){
  if(!dangerOn)return;
  dangerOn=false;
  cancelPendingPop('danger');
  dangerAudio.pause();
  dangerAudio.currentTime=0;
  resumeBGM();
}
