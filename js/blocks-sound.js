/* Booha Blocks' Web Audio effects mixer. As in Invaders and Dash, the game
   reports events and the sound kit makes short, playable instruments. */
const blockAudioLevels={music:1,effects:1};
const MAX_BLOCK_VOICES=16;
let audioUnlocked=false,mediaWarmup=null;
let effectContext=null,effectBus=null,effectLimiter=null,effectNoise=null;
const effectVoices=new Set(),effectLastPlayed=new Map();
let resultJingleTimer=null,resultJingleStop=null;

function ensureBlockEffects(gesture=false){
  try{
    if(gesture&&effectContext?.state!=='running')window.BoohaSFX?.unlock?.();
    if(!effectContext||effectContext.state==='closed'||!effectBus){
      const AC=window.AudioContext||window.webkitAudioContext;
      effectContext=window.BoohaSFX?.context?.()||(AC?new AC():null);
      if(!effectContext)return null;
      effectLimiter=effectContext.createDynamicsCompressor();
      effectLimiter.threshold.value=-15;
      effectLimiter.knee.value=10;
      effectLimiter.ratio.value=9;
      effectLimiter.attack.value=0.003;
      effectLimiter.release.value=0.12;
      effectBus=effectContext.createGain();
      effectBus.gain.value=blockAudioLevels.effects*0.78;
      effectBus.connect(effectLimiter);
      effectLimiter.connect(effectContext.destination);

      effectNoise=effectContext.createBuffer(1,Math.ceil(effectContext.sampleRate*0.95),effectContext.sampleRate);
      const data=effectNoise.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      const context=effectContext;
      const onState=()=>{if(context===effectContext&&context.state!=='running')stopBlockSounds();};
      if(context.addEventListener)context.addEventListener('statechange',onState);
      else context.onstatechange=onState;
    }
    if(gesture&&effectContext.state!=='running'&&effectContext.state!=='closed'){
      effectContext.resume()?.catch(()=>{});
    }
    return effectContext;
  }catch(_){
    try{effectBus?.disconnect();effectLimiter?.disconnect();}catch(_){}
    effectBus=null;
    effectLimiter=null;
    effectContext=null;
    return null;
  }
}

// On iPad the media elements have to be warmed up in an actual gesture.
// The countdown is never held indefinitely by a slow or missing music file.
function unlockAudio(){
  ensureBlockEffects(true);
  if(audioUnlocked)return mediaWarmup||Promise.resolve();
  audioUnlocked=true;
  const els=[bgmAudio,dangerAudio];
  els.forEach(a=>{a.muted=true;});
  const attempts=els.map(a=>{
    try{return Promise.resolve(a.play()).catch(()=>{});}catch(_){return Promise.resolve();}
  });
  let timeout;
  mediaWarmup=Promise.race([
    Promise.all(attempts),
    new Promise(resolve=>{timeout=setTimeout(resolve,1000);})
  ]).then(()=>{
    clearTimeout(timeout);
    for(const audio of els){
      try{audio.pause();audio.currentTime=0;}catch(_){}
      audio.muted=blockAudioLevels.music===0;
    }
    mediaWarmup=null;
  });
  return mediaWarmup;
}

function effectGesture(){
  if(!effectContext||effectContext.state!=='running'||!effectBus)ensureBlockEffects(true);
  if(audioUnlocked&&!mediaWarmup&&typeof gameStarted!=='undefined'&&gameStarted){
    const selected=dangerOn?dangerAudio:bgmAudio;
    if(selected.paused)resumeBGM();
  }
}
document.addEventListener('pointerdown',effectGesture,{capture:true,passive:true});
document.addEventListener('touchend',effectGesture,{capture:true,passive:true});
document.addEventListener('keydown',effectGesture,{capture:true,passive:true});

function cancelResultJingle(){
  if(resultJingleTimer!==null)clearTimeout(resultJingleTimer);
  resultJingleTimer=null;
  if(resultJingleStop)resultJingleStop();
  resultJingleStop=null;
}

function stopEffectVoice(voice){
  try{voice.source.stop(0);}catch(_){}
  voice.cleanup();
}
function stopBlockSounds(keepUi=false){
  for(const voice of [...effectVoices]){
    if(!keepUi||!voice.ui)stopEffectVoice(voice);
  }
  effectLastPlayed.clear();
  cancelResultJingle();
  // Also stop popup buffers played through older shared-engine versions.
  for(const name of Object.values(POP_SOUND))window.BoohaSFX?.stop?.(name);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopBlockSounds();});
window.addEventListener('pagehide',()=>stopBlockSounds());

function setBlockAudioLevel(kind,value){
  if(kind!=='music'&&kind!=='effects')return;
  blockAudioLevels[kind]=Math.min(1,Math.max(0,Number(value)||0));
  if(kind==='music'){
    applyBlocksMusicLevel();
  }else{
    if(effectBus&&effectContext){
      const gain=effectBus.gain,now=effectContext.currentTime;
      if(gain.cancelScheduledValues)gain.cancelScheduledValues(now);
      if(gain.setTargetAtTime)gain.setTargetAtTime(blockAudioLevels.effects*0.78,now,0.018);
      else gain.value=blockAudioLevels.effects*0.78;
    }
    if(blockAudioLevels.effects===0)stopBlockSounds();
  }
}

function canPlayBlockSound(){
  return !document.hidden&&blockAudioLevels.effects>0&&effectContext?.state==='running'&&!!effectBus;
}

function admitEffectVoice(rank){
  if(effectVoices.size<MAX_BLOCK_VOICES)return true;
  let weakest=null;
  for(const voice of effectVoices){
    if(!weakest||voice.rank<weakest.rank)weakest=voice;
  }
  if(!weakest||weakest.rank>rank||(weakest.rank===rank&&rank===0))return false;
  stopEffectVoice(weakest);
  return true;
}

function finishEffectVoice(source,chain,start,duration,meta,offset=0){
  const nodes=[source,...chain];
  let output=chain[chain.length-1];
  if(meta.pan&&effectContext.createStereoPanner){
    const pan=effectContext.createStereoPanner();
    pan.pan.value=meta.pan;
    output.connect(pan);
    nodes.push(pan);
    output=pan;
  }
  output.connect(effectBus);
  let ended=false;
  const voice={
    source,rank:meta.rank,ui:meta.ui,
    cleanup(){
      if(ended)return;
      ended=true;
      effectVoices.delete(voice);
      for(const node of nodes){try{node.disconnect();}catch(_){}}
    }
  };
  source.onended=voice.cleanup;
  effectVoices.add(voice);
  try{
    if(offset)source.start(start,offset);
    else source.start(start);
    source.stop(start+duration+0.025);
    return true;
  }catch(_){voice.cleanup();return false;}
}

function pitch(value){return Math.max(20,Math.min(effectContext.sampleRate*0.44,value));}
function envelope(g,start,duration,level,attack=0.004){
  g.gain.setValueAtTime(0.0001,start);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002,level),start+Math.min(attack,duration*0.35));
  g.gain.exponentialRampToValueAtTime(0.0001,start+duration);
}

function effectTone(meta,o){
  if(!admitEffectVoice(meta.rank))return false;
  const c=effectContext,start=meta.now+(o.at||0);
  const osc=c.createOscillator(),gain=c.createGain();
  osc.type=o.type||'triangle';
  osc.frequency.setValueAtTime(pitch(o.f),start);
  if(o.via)osc.frequency.exponentialRampToValueAtTime(pitch(o.via),start+o.dur*0.35);
  if(o.to)osc.frequency.exponentialRampToValueAtTime(pitch(o.to),start+o.dur);
  envelope(gain,start,o.dur,o.vol,o.attack);
  osc.connect(gain);
  return finishEffectVoice(osc,[gain],start,o.dur,meta);
}

function effectHiss(meta,o){
  if(!admitEffectVoice(meta.rank))return false;
  const c=effectContext,start=meta.now+(o.at||0);
  const source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain();
  source.buffer=effectNoise;
  filter.type=o.kind||'bandpass';
  filter.Q.value=o.q||0.8;
  filter.frequency.setValueAtTime(pitch(o.f),start);
  if(o.to)filter.frequency.exponentialRampToValueAtTime(pitch(o.to),start+o.dur);
  envelope(gain,start,o.dur,o.vol,o.attack);
  source.connect(filter);filter.connect(gain);
  return finishEffectVoice(source,[filter,gain],start,o.dur,meta,Math.random()*0.08);
}

/* Each instrument is a short event, with independent rate limits and voice
   priority. A row of held movement inputs can't drown out a four-line clear. */
const BLOCK_SOUNDS={
  move:{gap:0.046,rank:0,play({tone,v}){
    tone({f:470*v,to:255*v,dur:0.048,vol:0.038,type:'triangle'});
  }},
  rotate:{gap:0.07,rank:1,play({tone,hiss,v}){
    tone({f:290*v,via:740*v,to:360*v,dur:0.102,vol:0.075,type:'sine'});
    hiss({f:1550,to:510,dur:0.055,vol:0.025});
  }},
  fall:{gap:0.13,rank:0,play({tone,v}){
    tone({f:185*v,to:120*v,dur:0.045,vol:0.017,type:'sine'});
  }},
  softDrop:{gap:0.075,rank:0,play({tone,v}){
    tone({f:350*v,to:185*v,dur:0.063,vol:0.043,type:'sine'});
  }},
  lock:{gap:0.055,rank:2,play({tone,hiss,v,strength}){
    tone({f:205*v,to:62,dur:0.14,vol:0.16*strength,type:'sine'});
    hiss({f:850,to:220,dur:0.095,vol:0.067*strength});
  }},
  hardDrop:{gap:0.09,rank:3,play({tone,hiss,v,strength}){
    hiss({f:2900,to:460,dur:0.12,vol:0.09*strength});
    tone({f:145*v,to:38,dur:0.23,vol:0.25*strength,type:'sine',at:0.025});
    hiss({f:350,to:100,dur:0.17,vol:0.12*strength,kind:'lowpass',at:0.025});
  }},
  clear:{gap:0.045,rank:4,play({tone,hiss,v,lines}){
    const impact=0.13+lines*0.035;
    hiss({f:1350+lines*480,to:220,dur:0.12+lines*0.055,vol:impact});
    tone({f:(410+lines*55)*v,via:(910+lines*135)*v,to:260,dur:0.19+lines*0.035,vol:0.105,type:'triangle'});
    if(lines>=2)tone({f:155,to:45,dur:0.18+lines*0.04,vol:0.12,type:'sine'});
    if(lines>=4){
      tone({f:1460*v,to:2300,dur:0.22,vol:0.085,type:'sine',at:0.035});
      hiss({f:4400,to:750,dur:0.28,vol:0.065,at:0.08});
    }
  }},
  combo:{gap:0.09,rank:3,play({tone,v,combo}){
    const f=(350+Math.min(combo,12)*68)*v;
    tone({f:f*0.63,via:f*1.22,to:f,dur:0.14,vol:0.095,type:'triangle'});
    tone({f:f*2.13,to:f*1.8,dur:0.085,vol:0.035,type:'sine',at:0.02});
  }},
  bomb:{gap:0.15,rank:5,play({tone,hiss,v}){
    tone({f:165*v,to:29,dur:0.48,vol:0.32,type:'sine'});
    hiss({f:700,to:85,dur:0.43,vol:0.29,kind:'lowpass'});
    hiss({f:3200,to:480,dur:0.29,vol:0.16,at:0.045});
    tone({f:370,to:110,dur:0.25,vol:0.075,type:'triangle',at:0.06});
  }},
  silver:{gap:0.2,rank:4,play({tone,v}){
    tone({f:580*v,to:920,dur:0.28,vol:0.11,type:'sine'});
    tone({f:1740*v,to:2200,dur:0.17,vol:0.045,type:'sine'});
  }},
  gold:{gap:0.2,rank:4,play({tone,hiss,v}){
    tone({f:390*v,via:820,to:640,dur:0.32,vol:0.15,type:'triangle'});
    tone({f:1470*v,to:1800,dur:0.25,vol:0.065,type:'sine'});
    hiss({f:4200,to:1050,dur:0.25,vol:0.045});
  }},
  feverEnd:{gap:0.2,rank:2,play({tone,v}){
    tone({f:790*v,to:195,dur:0.22,vol:0.075,type:'sine'});
  }},
  danger:{gap:0.75,rank:4,play({tone}){
    tone({f:320,via:515,to:290,dur:0.2,vol:0.12,type:'triangle'});
    tone({f:320,via:515,to:290,dur:0.2,vol:0.1,type:'triangle',at:0.23});
  }},
  level:{gap:0.2,rank:4,play({tone,hiss,v}){
    tone({f:440*v,via:1050,to:1450,dur:0.25,vol:0.11,type:'triangle'});
    hiss({f:2100,to:4800,dur:0.13,vol:0.04});
  }},
  flipWarn:{gap:0.3,rank:4,play({tone}){
    tone({f:260,via:430,to:300,dur:0.25,vol:0.10,type:'triangle'});
  }},
  flip:{gap:0.3,rank:5,play({tone,hiss,v}){
    hiss({f:340,to:3600,dur:0.28,vol:0.13});
    tone({f:460*v,via:1080,to:92,dur:0.39,vol:0.15,type:'sine'});
    tone({f:155,to:38,dur:0.19,vol:0.18,type:'sine',at:0.21});
  }},
  boo:{gap:0.3,rank:4,play({tone,hiss,v}){
    tone({f:250*v,via:830,to:135,dur:0.29,vol:0.17,type:'triangle'});
    hiss({f:1800,to:380,dur:0.24,vol:0.07});
  }},
  over:{gap:0.3,rank:5,play({tone,hiss}){
    tone({f:390,via:300,to:54,dur:0.72,vol:0.17,type:'triangle'});
    tone({f:150,to:32,dur:0.6,vol:0.20,type:'sine',at:0.09});
    hiss({f:930,to:130,dur:0.43,vol:0.09});
  }},
  letter:{gap:0.025,rank:1,play({tone,v,index}){
    const f=(680+Math.min(index,8)*55)*v;
    tone({f:f*0.75,to:f,dur:0.09,vol:0.043,type:'sine'});
  }},
  word:{gap:0.075,rank:3,play({tone,hiss}){
    tone({f:175,to:47,dur:0.22,vol:0.18,type:'sine'});
    hiss({f:760,to:180,dur:0.12,vol:0.06});
  }},
  uiClick:{gap:0.06,rank:1,ui:true,play({tone,v}){
    tone({f:500*v,to:650*v,dur:0.045,vol:0.05,type:'triangle'});
  }},
  uiConfirm:{gap:0.06,rank:2,ui:true,play({tone}){
    tone({f:480,to:720,dur:0.09,vol:0.075,type:'triangle'});
  }},
  countdown:{gap:0.25,rank:2,play({tone,count}){
    tone({f:360+(3-count)*100,to:520+(3-count)*100,dur:0.13,vol:0.08,type:'triangle'});
  }}
};

function playBlockSfx(kind,opts={}){
  const sound=BLOCK_SOUNDS[kind];
  if(!sound||!canPlayBlockSound())return false;
  const now=effectContext.currentTime,last=effectLastPlayed.get(kind);
  if(last!==undefined&&now-last<sound.gap)return false;
  effectLastPlayed.set(kind,now);
  const pan=Number.isFinite(opts.col)?Math.max(-0.65,Math.min(0.65,((opts.col+0.5)/COLS*2-1)*0.65)):0;
  const meta={now,rank:sound.rank,ui:!!sound.ui,pan};
  try{
    let played=false;
    sound.play({
      tone:o=>{played=effectTone(meta,o)||played;},
      hiss:o=>{played=effectHiss(meta,o)||played;},
      v:0.91+Math.random()*0.18,
      strength:Math.max(0.4,Math.min(1.45,opts.strength??1)),
      lines:Math.max(1,Math.min(4,opts.lines||1)),
      combo:Math.max(1,opts.combo||1),index:Math.max(0,opts.index||0),count:opts.count||1
    });
    return played;
  }catch(_){return false;}
}

function playUiClick(){playBlockSfx('uiClick');}
function playUiConfirm(){playBlockSfx('uiConfirm');}

// Keep the local popup effects from Pass 2, but route them through this same
// bus. The synthesized cue is also available when a buffer isn't ready.
const POP_SOUND={letter:'blocks:pop-letter.wav',word:'blocks:pop-word.wav'};
if(window.BoohaSFX){
  BoohaSFX.load(POP_SOUND.letter,BASE+'pop-letter.wav');
  BoohaSFX.load(POP_SOUND.word,BASE+'pop-word.wav');
}
function playPopupSound(kind,index=0){
  if(blockAudioLevels.effects===0||document.hidden)return;
  const name=POP_SOUND[kind],shared=window.BoohaSFX;
  if(!name)return;
  const volume=kind==='letter'?0.14:0.42;
  const rate=kind==='letter'?0.92+Math.min(index,8)*0.025:1;
  const buffer=shared?.buffer?.(name);
  if(buffer&&canPlayBlockSound()){
    const rank=kind==='letter'?1:3;
    if(!admitEffectVoice(rank))return;
    try{
      const c=effectContext,source=c.createBufferSource(),gain=c.createGain();
      source.buffer=buffer;source.playbackRate.value=rate;gain.gain.value=volume;
      source.connect(gain);
      finishEffectVoice(source,[gain],c.currentTime,buffer.duration/rate,{rank,pan:0,ui:false});
      return;
    }catch(_){}
  }
  // Older cached shared engines do not expose their decoded buffer.
  if(!shared?.buffer&&shared?.isRunning?.()&&shared.has?.(name)){
    shared.play(name,{volume:volume*blockAudioLevels.effects,rate});
    return;
  }
  playBlockSfx(kind,{index});
}

function queueBlockResultJingle(stars,newBest){
  cancelResultJingle();
  if(!window.BoohaBonusJingle)return;
  resultJingleTimer=setTimeout(()=>{
    resultJingleTimer=null;
    if(!gameStarted||!isGameOver||!canPlayBlockSound())return;
    BoohaBonusJingle.play({stars,newBest,output:effectBus,registerStop:stop=>{resultJingleStop=stop;}});
  },1900);
}
