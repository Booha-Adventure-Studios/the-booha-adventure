/* Booha Blocks: shared audio unlock and existing sound effects. */
let audioUnlocked=false;
const goAudio=new Audio(BASE+SFX.gameOver);
goAudio.preload='none';
setTrackVolume(goAudio,0.95);
/* Audio Pass 3: unlock all three media elements inside the start tap, muted.
   iPad ignores .volume, so the old volume-0 trick was audible there, and the
   danger loop and game-over sound (started by a falling piece, not a tap)
   were never unlocked at all. */
async function unlockAudio(){ if(audioUnlocked) return; audioUnlocked=true;
  if(window.BoohaSFX) BoohaSFX.unlock();
  const els=[bgmAudio,dangerAudio,goAudio];
  els.forEach(a=>{ a.muted=true; });
  await Promise.all(els.map(a=>{ try{ return a.play().then(()=>{ a.pause(); a.currentTime=0; }).catch(()=>{}); }catch(_){ return null; } }));
  els.forEach(a=>{ a.muted=false; }); }
/* Short SFX play from decoded buffers on the shared js/booha-sfx.js context:
   no new <audio> per sound, no load lag, and nothing for iPad to block when
   a line clears from a falling piece. The old element path stays as a fallback. */
const SFX_BUF={};
if(window.BoohaSFX){ [SFX.line,SFX.levelUp,SFX.bomb,SFX.gameOver].forEach(f=>{ const n='blocks:'+f; SFX_BUF[f]=n; BoohaSFX.load(n,BASE+f); }); }
function playBuffered(f,v){ const n=SFX_BUF[f]; if(!n||!window.BoohaSFX||!BoohaSFX.isRunning()||!BoohaSFX.has(n)) return false; return BoohaSFX.play(n,{volume:v})>0; }
function playSFX(f,v=1){ if(!audioUnlocked) return; if(playBuffered(f,v)) return; try{const a=new Audio(BASE+f);a.volume=v;a.play().catch(()=>{});}catch(_){} }
/* ── UI click tones (WebAudio, not the recorded SFX above) ── */
let _uiAC=null;
function getUiAC(){ if(_uiAC) return _uiAC; try{ _uiAC=(window.BoohaSFX&&BoohaSFX.context())||new (window.AudioContext||window.webkitAudioContext)(); }catch(_){ _uiAC=null; } return _uiAC; }
function playUiTone(freq,end,dur,vol){
  if(!audioUnlocked) return;
  try{
    const ac=getUiAC(); if(!ac) return;
    const o=ac.createOscillator(), g=ac.createGain();
    o.type='square';
    o.frequency.setValueAtTime(freq, ac.currentTime);
    o.frequency.exponentialRampToValueAtTime(end, ac.currentTime+dur);
    g.gain.setValueAtTime(vol, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime+dur);
    o.connect(g).connect(ac.destination);
    o.start(ac.currentTime); o.stop(ac.currentTime+dur+0.01);
  }catch(_){}
}
function playUiClick(){ playUiTone(500,650,0.045,0.05); }
function playUiConfirm(){ playUiTone(480,720,0.09,0.07); }


// Existing Booha effects trimmed to short, non-overlapping popup cues.
// A cue is played only on the actual simulation step where a glyph lands.
const POP_SOUND={letter:'blocks:pop-letter.wav',word:'blocks:pop-word.wav'};
if(window.BoohaSFX){
  BoohaSFX.load(POP_SOUND.letter,BASE+'pop-letter.wav');
  BoohaSFX.load(POP_SOUND.word,BASE+'pop-word.wav');
}
function playPopupSound(kind){
  if(!audioUnlocked||!window.BoohaSFX||!BoohaSFX.isRunning())return;
  const name=POP_SOUND[kind];
  if(!name||!BoohaSFX.has(name))return;
  BoohaSFX.play(name,{volume:kind==='letter'?0.14:0.42});
}
