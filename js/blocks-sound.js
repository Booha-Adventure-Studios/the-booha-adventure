/* Booha Blocks' Web Audio effects mixer. As in Invaders and Dash, the game
   reports events and the sound kit makes short, playable instruments. */
const blockAudioLevels={music:1,effects:1};
const MAX_BLOCK_VOICES=16;
let audioUnlocked=false;
let effectContext=null,effectBus=null,effectLimiter=null,effectNoise=null;
let effectBell=null,effectEcho=null;
const effectVoices=new Set(),effectLastPlayed=new Map();
let resultJingleTimer=null,resultJingleStop=null;

// The reward voice: one oscillator with the overtones of a small bell, and a
// short echo so prizes ring instead of stopping dead.
function buildBlockBell(c){
  effectBell=effectEcho=null;
  try{
    if(c.createPeriodicWave){
      const overtones=new Float32Array([0,1,0.38,0.1,0.24,0,0.06,0,0.05]);
      effectBell=c.createPeriodicWave(new Float32Array(overtones.length),overtones);
    }
    if(c.createDelay){
      const delay=c.createDelay(0.5),soft=c.createBiquadFilter(),again=c.createGain(),wet=c.createGain();
      delay.delayTime.value=0.15;soft.type='lowpass';soft.frequency.value=3200;
      again.gain.value=0.3;wet.gain.value=0.26;
      delay.connect(soft);soft.connect(again);again.connect(delay);
      soft.connect(wet);wet.connect(effectBus);
      effectEcho=delay;
    }
  }catch(_){effectEcho=null;}
}

function ensureBlockEffects(gesture=false){
  try{
    if(gesture&&effectContext?.state!=='running')window.BoohaSFX?.unlock?.();
    if(!effectContext||effectContext.state==='closed'||!effectBus){
      const AC=window.AudioContext||window.webkitAudioContext;
      effectContext=window.BoohaSFX?.context?.()||(AC?new AC():null);
      if(!effectContext)return null;
      effectLimiter=effectContext.createDynamicsCompressor();
      effectLimiter.threshold.value=-10;
      effectLimiter.knee.value=10;
      effectLimiter.ratio.value=5;
      effectLimiter.attack.value=0.003;
      effectLimiter.release.value=0.12;
      effectBus=effectContext.createGain();
      effectBus.gain.value=blockAudioLevels.effects*0.78;
      effectBus.connect(effectLimiter);
      effectLimiter.connect(effectContext.destination);

      effectNoise=effectContext.createBuffer(1,Math.ceil(effectContext.sampleRate*0.95),effectContext.sampleRate);
      const data=effectNoise.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      buildBlockBell(effectContext);
      const context=effectContext;
      const onState=()=>{if(context===effectContext&&context.state!=='running'){pauseBGM();stopBlockSounds();}};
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

// The first real tap wakes the one shared Web Audio context. There are no
// remote tracks to warm up or wait for during the countdown.
function unlockAudio(){
  audioUnlocked=true;
  ensureBlockEffects(true);
  return Promise.resolve();
}

function effectGesture(){
  if(!effectContext||effectContext.state!=='running'||!effectBus)ensureBlockEffects(true);
  if(audioUnlocked&&typeof gameStarted!=='undefined'&&gameStarted)resumeBGM();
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
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){pauseBGM();stopBlockSounds();}});
window.addEventListener('pagehide',()=>{pauseBGM();stopBlockSounds();});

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
  if(meta.echo&&effectEcho)output.connect(effectEcho);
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
  if(o.type==='bell'&&effectBell)osc.setPeriodicWave(effectBell);
  else osc.type=o.type==='bell'?'triangle':o.type||'triangle';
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

/* Three families. Moves are tiny steady ticks. Landings are low knocks. Prizes
   are bells that climb the song's major chord. No noise sweeps and no falling
   slides in the first and last groups: together those read as a record needle
   being dragged. Only the bomb still uses swept noise. */
const BLOCK_SOUNDS={
  move:{gap:0.046,rank:0,play({tone,v}){
    tone({f:520*v,dur:0.036,vol:0.04,type:'triangle',attack:0.002});
  }},
  rotate:{gap:0.07,rank:1,play({tone,v}){
    tone({f:440*v,dur:0.05,vol:0.05,type:'triangle',attack:0.002});
    tone({f:660*v,dur:0.075,vol:0.055,type:'triangle',attack:0.002,at:0.038});
  }},
  fall:{gap:0.13,rank:0,play({tone,v}){
    tone({f:165*v,dur:0.04,vol:0.017,type:'sine'});
  }},
  softDrop:{gap:0.075,rank:0,play({tone,v}){
    tone({f:290*v,dur:0.045,vol:0.043,type:'sine'});
  }},
  lock:{gap:0.055,rank:2,play({tone,hiss,v,strength}){
    tone({f:175*v,to:98,dur:0.12,vol:0.17*strength,type:'sine',attack:0.002});
    hiss({f:1100,dur:0.022,vol:0.05*strength,attack:0.001});
  }},
  hardDrop:{gap:0.09,rank:3,play({tone,hiss,v,strength}){
    tone({f:130*v,to:46,dur:0.24,vol:0.26*strength,type:'sine',attack:0.002});
    tone({f:260*v,to:180,dur:0.06,vol:0.07*strength,type:'triangle',attack:0.001});
    hiss({f:1500,dur:0.026,vol:0.075*strength,attack:0.001});
  }},
  // The rows pop for 14 frames (0.23s): a knock on the first frame, then one
  // bell after another climbing until the rows are gone.
  clear:{gap:0.045,rank:4,echo:true,duck:[0.3,0.5],play({tone,lines,combo,win}){
    const count=lines+2,first=Math.min(3,combo-1),span=BLOCK_CLEAR_FRAMES/60;
    tone({f:165,to:82,dur:0.1,vol:0.13+lines*0.015,type:'sine',attack:0.002});
    for(let i=0;i<count;i++)
      tone({f:win(first+i),dur:0.36,vol:0.12+i*0.008,type:'bell',at:span*i/count,attack:0.002});
  }},
  // The prize. The rows above land 0.1s after they start to fall, and the
  // whole chord rings with them. Four lines add a fanfare on top.
  land:{gap:0.09,rank:4,echo:true,duck:[0.55,0.38],play({tone,lines,combo,win}){
    const at=0.1,top=Math.min(3,combo-1)+lines+1,ring=0.55+lines*0.12;
    tone({f:120,to:55,dur:0.16+lines*0.02,vol:0.13+lines*0.03,type:'sine',at,attack:0.002});
    tone({f:win(top+1),dur:ring,vol:0.17,type:'bell',at,attack:0.002});
    tone({f:win(top),dur:ring,vol:0.085,type:'bell',at,attack:0.002});
    if(lines>=2)tone({f:win(top-1),dur:ring,vol:0.085,type:'bell',at,attack:0.002});
    if(lines===3)tone({f:win(top+2),dur:ring,vol:0.14,type:'bell',at:at+0.13,attack:0.002});
    if(lines>=4){
      tone({f:win(top),dur:0.2,vol:0.13,type:'bell',at:at+0.2,attack:0.002});
      tone({f:win(top+1),dur:0.2,vol:0.14,type:'bell',at:at+0.3,attack:0.002});
      tone({f:win(top+2),dur:1.1,vol:0.17,type:'bell',at:at+0.4,attack:0.002});
      tone({f:win(top),dur:1.1,vol:0.09,type:'bell',at:at+0.4,attack:0.002});
    }
  }},
  // A two-note coin, one step higher for every clear in a row.
  combo:{gap:0.09,rank:3,echo:true,play({tone,combo,win}){
    const n=Math.min(8,combo+2);
    tone({f:win(n),dur:0.09,vol:0.08,type:'bell',at:0.24,attack:0.002});
    tone({f:win(n+1),dur:0.42,vol:0.1,type:'bell',at:0.31,attack:0.002});
  }},
  bomb:{gap:0.15,rank:5,duck:[0.5,0.35],play({tone,hiss,v}){
    tone({f:165*v,to:29,dur:0.48,vol:0.34,type:'sine',attack:0.002});
    hiss({f:700,to:85,dur:0.43,vol:0.29,kind:'lowpass',attack:0.002});
    hiss({f:1300,to:180,dur:0.24,vol:0.13,kind:'lowpass',at:0.05});
    tone({f:98,to:41,dur:0.3,vol:0.12,type:'triangle',at:0.1});
  }},
  silver:{gap:0.2,rank:4,echo:true,play({tone,win}){
    for(let i=0;i<3;i++)tone({f:win(3+i),dur:i===2?0.7:0.3,vol:0.11,type:'bell',at:i*0.075,attack:0.002});
  }},
  gold:{gap:0.2,rank:4,echo:true,play({tone,win}){
    for(let i=0;i<5;i++)tone({f:win(2+i),dur:i===4?0.9:0.3,vol:0.12,type:'bell',at:i*0.07,attack:0.002});
  }},
  feverEnd:{gap:0.2,rank:2,play({tone,win}){
    tone({f:win(3),dur:0.18,vol:0.06,type:'bell'});
    tone({f:win(1),dur:0.3,vol:0.06,type:'bell',at:0.12});
  }},
  danger:{gap:0.75,rank:4,play({tone}){
    for(let i=0;i<4;i++)tone({f:i%2?466:554,dur:0.11,vol:0.1,type:'triangle',at:i*0.13});
  }},
  // After the clear's own chord, so a level-up is a second prize.
  level:{gap:0.2,rank:4,echo:true,play({tone,win}){
    [2,2,3,5].forEach((n,i)=>tone({f:win(n),dur:i===3?0.8:0.16,vol:0.12,type:'bell',at:0.6+[0,0.1,0.2,0.32][i],attack:0.002}));
  }},
  flipWarn:{gap:0.3,rank:4,play({tone}){
    tone({f:330,dur:0.13,vol:0.09,type:'triangle'});
    tone({f:494,dur:0.2,vol:0.09,type:'triangle',at:0.14});
  }},
  flip:{gap:0.3,rank:5,play({tone}){
    tone({f:260,via:780,to:390,dur:0.6,vol:0.13,type:'sine',attack:0.03});
    tone({f:120,to:50,dur:0.2,vol:0.18,type:'sine',at:0.58});
  }},
  boo:{gap:0.3,rank:4,duck:[0.22,0.35],play({tone}){
    tone({f:250,via:560,to:220,dur:0.42,vol:0.16,type:'triangle',attack:0.02});
    tone({f:125,via:280,to:110,dur:0.42,vol:0.1,type:'sine',attack:0.02});
  }},
  over:{gap:0.3,rank:5,play({tone}){
    [392,370,349].forEach((f,i)=>tone({f,dur:0.2,vol:0.14,type:'triangle',at:i*0.19}));
    tone({f:330,to:311,dur:0.65,vol:0.15,type:'triangle',at:0.57});
    tone({f:82,dur:0.65,vol:0.14,type:'sine',at:0.57});
  }},
  letter:{gap:0.025,rank:1,play({tone,index,win}){
    tone({f:win(Math.min(index,8)),dur:0.09,vol:0.035,type:'bell',attack:0.002});
  }},
  word:{gap:0.075,rank:3,echo:true,play({tone,win}){
    tone({f:130,to:65,dur:0.15,vol:0.13,type:'sine',attack:0.002});
    tone({f:win(3),dur:0.4,vol:0.085,type:'bell',attack:0.002});
    tone({f:win(5),dur:0.4,vol:0.065,type:'bell',attack:0.002});
  }},
  uiClick:{gap:0.06,rank:1,ui:true,play({tone,v}){
    tone({f:560*v,dur:0.045,vol:0.05,type:'triangle',attack:0.002});
  }},
  uiConfirm:{gap:0.06,rank:2,ui:true,play({tone}){
    tone({f:523,dur:0.07,vol:0.065,type:'triangle'});
    tone({f:784,dur:0.12,vol:0.065,type:'triangle',at:0.06});
  }},
  countdown:{gap:0.25,rank:2,play({tone,count,win}){
    tone({f:win(3-count),dur:0.22,vol:0.1,type:'bell',attack:0.002});
  }}
};

function playBlockSfx(kind,opts={}){
  const sound=BLOCK_SOUNDS[kind];
  if(!sound||!canPlayBlockSound())return false;
  const now=effectContext.currentTime,last=effectLastPlayed.get(kind);
  if(last!==undefined&&now-last<sound.gap)return false;
  effectLastPlayed.set(kind,now);
  const pan=Number.isFinite(opts.col)?Math.max(-0.65,Math.min(0.65,((opts.col+0.5)/COLS*2-1)*0.65)):0;
  const meta={now,rank:sound.rank,ui:!!sound.ui,echo:!!sound.echo,pan};
  try{
    let played=false;
    sound.play({
      tone:o=>{played=effectTone(meta,o)||played;},
      hiss:o=>{played=effectHiss(meta,o)||played;},
      v:0.97+Math.random()*0.06,
      strength:Math.max(0.4,Math.min(1.45,opts.strength??1)),
      lines:Math.max(1,Math.min(4,opts.lines||1)),
      combo:Math.max(1,opts.combo||1),index:Math.max(0,opts.index||0),count:opts.count||1,
      win:blockWinNote
    });
    if(played&&sound.rank>=4)duckBlockMusic(...(sound.duck||[0.22,0.6]));
    return played;
  }catch(_){return false;}
}

function playUiClick(){playBlockSfx('uiClick');}
function playUiConfirm(){playBlockSfx('uiConfirm');}

// Popup letters and the word itself: small bells in the song's key.
function playPopupSound(kind,index=0){
  if(kind==='letter'||kind==='word')playBlockSfx(kind,{index});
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
