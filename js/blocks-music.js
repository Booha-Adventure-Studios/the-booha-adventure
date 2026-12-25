/* Booha Blocks: existing BGM and danger track playback. */
let bgmIdx=0;
const bgmAudio=new Audio(BASE+BLOCK_TRACKS.bgm[0]);
const dangerAudio=new Audio(BASE+BLOCK_TRACKS.danger);
bgmAudio.preload='none'; dangerAudio.preload='none';
/* Audio Pass 4: music volume that also works on iPad (js/booha-sfx.js). */
function setTrackVolume(a,v){ if(window.BoohaSFX&&typeof BoohaSFX.setVolume==='function') BoohaSFX.setVolume(a,v); else a.volume=v; }
setTrackVolume(bgmAudio,0.28); setTrackVolume(dangerAudio,0.55); dangerAudio.loop=true;
function applyBlocksMusicLevel(){
  const level=blockAudioLevels.music;
  setTrackVolume(bgmAudio,0.28*level);
  setTrackVolume(dangerAudio,0.55*level);
  if(!mediaWarmup){
    bgmAudio.muted=level===0;
    dangerAudio.muted=level===0;
  }
  if(level===0)pauseBGM();
  else if(!mediaWarmup)resumeBGM();
}
bgmAudio.addEventListener('ended',()=>{ bgmIdx=(bgmIdx+1)%BLOCK_TRACKS.bgm.length; bgmAudio.src=BASE+BLOCK_TRACKS.bgm[bgmIdx]; resumeBGM(); });
function pauseBGM(){
  bgmAudio.pause();
  dangerAudio.pause();
}
function resumeBGM(){
  if(!audioUnlocked||mediaWarmup||!gameStarted||isGameOver||isEnding||isPaused||document.hidden) return;
  if(blockAudioLevels.music===0){pauseBGM();return;}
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
  playBlockSfx('danger');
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
