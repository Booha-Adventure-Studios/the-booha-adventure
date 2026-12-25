/* Booha Blocks: an original live band on the same context as the effects.
   It plays one eighth note at a time, so the score can change pace, layers
   and instrumentation with the board. All timing uses the Web Audio clock. */
const BLOCK_MUSIC_VOLUME=0.68;
const BLOCK_MUSIC_LOOKAHEAD=0.14;
const BLOCK_MUSIC_MAX_LATE=0.065;
const MAX_BLOCK_MUSIC_VOICES=24;
const blockMusic={
  context:null,master:null,filter:null,duck:null,limiter:null,
  channel:null,channels:[],playing:false,song:null,step:0,nextAt:null,
  tempo:0,energy:0,filterTarget:0,lastBeat:null,beats:[],
  scene:null,sceneUntil:null,booUntil:null
};
const blockMusicVoices=new Set();
let dangerOn=false;

function stackH(){for(let r=0;r<ROWS;r++)if(playfield[r]?.some(Boolean))return ROWS-r;return 0;}
function updateDanger(){
  if(!gameStarted||isGameOver||isEnding){stopDanger();return;}
  // On at 14 rows, off again at 11, so one clear can't flick the song back and forth.
  const danger=stackH()>=(dangerOn?12:14);
  if(danger===dangerOn)return;
  if(!danger){stopDanger();return;}
  dangerOn=true;
  popEvent('danger');
  playBlockSfx('danger');
}
function stopDanger(){
  if(!dangerOn)return;
  dangerOn=false;
  cancelPendingPop('danger');
}

// Flip is a room state; BOO is a temporary interruption that returns to
// that room when it ends. Their timers use play time, including on pause.
function setBlockMusicScene(scene,seconds=0){
  if(scene==='boo'){
    blockMusic.booUntil=elapsedMs+(seconds>0?seconds:1.6)*1000;
    return;
  }
  if(scene!==null&&scene!=='flip')return;
  blockMusic.scene=scene;
  blockMusic.sceneUntil=scene&&seconds>0?elapsedMs+seconds*1000:null;
}

function blockMusicProfile(){
  const height=stackH(),pressure=height/ROWS;
  if(blockMusic.sceneUntil!==null&&elapsedMs>=blockMusic.sceneUntil)setBlockMusicScene(null);
  if(blockMusic.booUntil!==null&&elapsedMs>=blockMusic.booUntil)blockMusic.booUntil=null;
  let name=blockRoomForLevel(currentLevel).music;
  if(blockMusic.booUntil!==null) name='boo';
  else if(dangerOn||height>=14) name='danger';
  else if(blockMusic.scene==='flip') name='flip';
  else if(colorOverride==='silver'||colorOverride==='gold') name=colorOverride;
  else if(combo>=5) name='fast';

  const song=BLOCK_SONGS[name],inverted=blockMusic.scene==='flip';
  const levelRise=Math.min(15,(currentLevel-1)*2.2);
  const comboRise=Math.min(9,combo*0.85);
  const tempo=name==='boo'?song.tempo:Math.min(174,song.tempo+levelRise+comboRise+pressure*10+(inverted?7:0));
  const fever=colorOverride?0.12:0;
  const energy=Math.min(1,0.12+pressure*0.55+Math.min(0.28,combo*0.055)+Math.min(0.24,(currentLevel-1)*0.035)+fever+(inverted?0.10:0));
  const cutoff=name==='danger'?(inverted?2200:2600):name==='boo'?1700:name==='silver'?8300:inverted?4800:7200-pressure*1400;
  return {name,song,tempo,energy,cutoff,inverted};
}

function musicTarget(param,value,at,tau){
  param.cancelScheduledValues?.(at);
  if(param.setTargetAtTime)param.setTargetAtTime(value,at,tau);
  else param.value=value;
}

// Reward notes: the major chord of the song's home key, climbing 1-3-5-1-3-5.
function blockWinNote(step){
  const song=BLOCK_SONGS[blockMusic.song]||BLOCK_SONGS[blockRoomForLevel(currentLevel).music];
  const i=Math.max(0,Math.min(9,Math.round(step)));
  return blockMusicHz(67+(song.home+5)%12+[0,4,7][i%3]+12*Math.floor(i/3));
}

function ensureBlockMusicGraph(){
  const c=effectContext;
  if(!c||c.state!=='running')return false;
  if(blockMusic.context===c&&blockMusic.master)return true;
  pauseBGM();
  for(const node of [blockMusic.master,blockMusic.filter,blockMusic.duck,blockMusic.limiter]){
    try{node?.disconnect();}catch(_){}
  }
  blockMusic.master=null;
  try{
    const master=c.createGain(),filter=c.createBiquadFilter(),duck=c.createGain(),limiter=c.createDynamicsCompressor();
    master.gain.value=0;
    filter.type='lowpass';filter.frequency.value=7200;filter.Q.value=0.65;
    duck.gain.value=1;
    limiter.threshold.value=-16;limiter.knee.value=10;limiter.ratio.value=7;
    limiter.attack.value=0.004;limiter.release.value=0.16;
    filter.connect(duck);duck.connect(master);master.connect(limiter);limiter.connect(c.destination);
    Object.assign(blockMusic,{context:c,master,filter,duck,limiter,filterTarget:7200});
    return true;
  }catch(_){return false;}
}

function blockMusicAllowed(){
  return audioUnlocked&&gameStarted&&!isGameOver&&!isEnding&&!isPaused&&!document.hidden&&blockAudioLevels.music>0;
}

function resumeBGM(){
  if(!blockMusicAllowed()||!ensureBlockMusicGraph())return;
  if(blockMusic.playing)return;
  blockMusic.playing=true;
  blockMusic.nextAt=null;
  musicTarget(blockMusic.master.gain,blockAudioLevels.music*BLOCK_MUSIC_VOLUME,blockMusic.context.currentTime,0.035);
  musicTarget(blockMusic.duck.gain,1,blockMusic.context.currentTime,0.025);
}

function stopMusicVoice(voice){
  try{voice.source.stop(0);}catch(_){}
  voice.cleanup();
}
function closeMusicChannel(channel){
  for(const voice of [...blockMusicVoices])if(voice.channel===channel)stopMusicVoice(voice);
  try{channel.gain.disconnect();}catch(_){}
}
function silenceMusicChannels(){
  for(const voice of [...blockMusicVoices])stopMusicVoice(voice);
  for(const channel of blockMusic.channels)closeMusicChannel(channel);
  blockMusic.channels.length=0;
  blockMusic.channel=null;
}

function pauseBGM(){
  blockMusic.playing=false;
  blockMusic.nextAt=null;
  blockMusic.lastBeat=null;
  blockMusic.beats.length=0;
  if(blockMusic.master&&blockMusic.context){
    const now=blockMusic.context.currentTime;
    try{
      blockMusic.master.gain.cancelScheduledValues?.(now);
      blockMusic.master.gain.setValueAtTime(0,now);
    }catch(_){}
  }
  silenceMusicChannels();
}

function resetBlockMusic(){
  pauseBGM();
  Object.assign(blockMusic,{song:null,step:0,tempo:0,energy:0,scene:null,sceneUntil:null,booUntil:null});
  dangerOn=false;
}

function applyBlocksMusicLevel(){
  if(blockAudioLevels.music===0){pauseBGM();return;}
  if(!blockMusicAllowed())return;
  resumeBGM();
  if(blockMusic.master&&blockMusic.playing)
    musicTarget(blockMusic.master.gain,blockAudioLevels.music*BLOCK_MUSIC_VOLUME,blockMusic.context.currentTime,0.025);
}

function duckBlockMusic(seconds,amount=0.48){
  if(!blockMusic.playing||!blockMusic.duck)return;
  const now=blockMusic.context.currentTime,g=blockMusic.duck.gain;
  musicTarget(g,amount,now,0.025);
  if(g.setTargetAtTime)g.setTargetAtTime(1,now+seconds,0.13);
}

function switchBlockSong(name,at){
  const c=blockMusic.context;
  if(blockMusic.channel){
    const old=blockMusic.channel;
    musicTarget(old.gain.gain,0,at,0.055);
    old.until=at+0.3;
  }
  const gain=c.createGain();
  gain.gain.value=0;
  gain.connect(blockMusic.filter);
  musicTarget(gain.gain,1,at,0.045);
  const channel={name,gain,until:Infinity};
  blockMusic.channels.push(channel);
  blockMusic.channel=channel;
  blockMusic.song=name;
  blockMusic.step=0;
}

function cleanMusicChannels(now){
  blockMusic.channels=blockMusic.channels.filter(channel=>{
    if(channel.until>now)return true;
    closeMusicChannel(channel);
    return false;
  });
}

function admitMusicVoice(rank){
  if(blockMusicVoices.size<MAX_BLOCK_MUSIC_VOICES)return true;
  let weakest=null;
  for(const voice of blockMusicVoices)if(!weakest||voice.rank<weakest.rank)weakest=voice;
  if(!weakest||weakest.rank>=rank)return false;
  stopMusicVoice(weakest);
  return true;
}

function finishMusicVoice(source,chain,channel,start,dur,rank,offset=0){
  const nodes=[source,...chain],last=chain[chain.length-1];
  last.connect(channel.gain);
  let ended=false;
  const voice={
    source,rank,channel,
    cleanup(){
      if(ended)return;
      ended=true;
      blockMusicVoices.delete(voice);
      for(const node of nodes){try{node.disconnect();}catch(_){}}
    }
  };
  source.onended=voice.cleanup;
  blockMusicVoices.add(voice);
  try{
    if(offset)source.start(start,offset);
    else source.start(start);
    source.stop(start+dur+0.025);
  }catch(_){voice.cleanup();}
}

const blockMusicHz=midi=>440*Math.pow(2,(midi-69)/12);
function musicTone(frame,o){
  const rank=o.rank??1;
  if(!admitMusicVoice(rank))return;
  const c=blockMusic.context,start=Math.max(c.currentTime,frame.at+(o.delay||0));
  const osc=c.createOscillator(),gain=c.createGain();
  osc.type=o.type||'triangle';
  osc.frequency.setValueAtTime(pitch(o.f),start);
  if(o.to)osc.frequency.exponentialRampToValueAtTime(pitch(o.to),start+o.dur);
  envelope(gain,start,o.dur,o.vol,o.attack||0.005);
  const chain=[];
  if(o.cut){
    const filter=c.createBiquadFilter();
    filter.type='lowpass';filter.frequency.value=pitch(o.cut);filter.Q.value=0.72;
    osc.connect(filter);filter.connect(gain);chain.push(filter);
  }else osc.connect(gain);
  chain.push(gain);
  finishMusicVoice(osc,chain,frame.channel,start,o.dur,rank);
}
function musicNote(frame,midi,o){musicTone(frame,{...o,f:blockMusicHz(midi)});}

function musicNoise(frame,o){
  const rank=o.rank??0;
  if(!effectNoise||!admitMusicVoice(rank))return;
  const c=blockMusic.context,start=Math.max(c.currentTime,frame.at+(o.delay||0));
  const src=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain();
  src.buffer=effectNoise;
  filter.type='bandpass';filter.Q.value=o.q||0.85;filter.frequency.setValueAtTime(pitch(o.f),start);
  if(o.to)filter.frequency.exponentialRampToValueAtTime(pitch(o.to),start+o.dur);
  envelope(gain,start,o.dur,o.vol,0.003);
  src.connect(filter);filter.connect(gain);
  finishMusicVoice(src,[filter,gain],frame.channel,start,o.dur,rank,Math.random()*0.1);
}

/* Instruments: soft kick, wooden pluck, glass bell, rubber bass and brass.
   The written melody remains independent of the timbre and drum arrangement. */
function musicKick(frame,vol,delay=0){
  musicTone(frame,{f:145,to:43,dur:0.14,vol,type:'sine',rank:3,delay});
}
function musicSnare(frame,vol){
  musicNoise(frame,{f:1900,to:880,dur:0.105,vol,rank:1});
  if(vol>0.075)musicTone(frame,{f:190,to:105,dur:0.065,vol:vol*0.42,type:'triangle'});
}
function musicHat(frame,vol){
  musicNoise(frame,{f:6900,to:4400,dur:0.039,vol,q:1.1});
}
function musicBass(frame,midi,vol=0.105,dur=frame.len*0.78){
  musicNote(frame,midi,{dur,vol,type:'triangle',rank:3,cut:1600});
}
function musicPluck(frame,midi,vol=0.09){
  musicNote(frame,midi,{dur:frame.len*0.82,vol,type:'triangle',rank:2,cut:3000});
  musicNote(frame,midi+12,{dur:0.065,vol:vol*0.18,type:'sine',rank:0});
}
function musicBell(frame,midi,vol=0.075){
  const dur=Math.min(0.56,frame.len*1.7);
  musicNote(frame,midi,{dur,vol,type:'sine',rank:2});
  musicTone(frame,{f:blockMusicHz(midi)*2.73,dur:Math.min(0.18,dur),vol:vol*0.18,type:'sine'});
}
function musicBrass(frame,midi,vol=0.085){
  const dur=frame.len*0.98;
  musicNote(frame,midi,{dur,vol,type:'sawtooth',cut:2200,rank:2,attack:0.018});
  musicNote(frame,midi-12,{dur,vol:vol*0.32,type:'triangle',rank:1});
}
function musicChord(frame,chord,vol,style='rubber'){
  for(const midi of chord.slice(1)){
    musicNote(frame,midi,{dur:frame.len*(style==='brass'?0.95:0.53),vol,
      type:style==='brass'?'sawtooth':'triangle',cut:style==='brass'?1450:2600,
      attack:style==='brass'?0.014:0.005,rank:1});
  }
}
function musicPad(frame,chord,vol){
  const dur=frame.len*frame.song.steps*0.88;
  for(const midi of chord.slice(1,3)){
    musicNote(frame,midi,{dur,vol,type:'sine',attack:dur*0.22,rank:0});
  }
}

function scheduleBlockMusicStep(song,index,at,len,energy,channel,inverted=false){
  const s=index%song.steps,bar=Math.floor(index/song.steps);
  // The ceiling arrangement plays each written melody bar backwards.
  const chord=song.chords[bar],melody=song.melody[bar][inverted?song.steps-1-s:s];
  const frame={at,len,song,channel};
  const style=song.style,root=chord[0],active=energy>=0.35,hot=energy>=0.63;

  if(style==='danger'){
    if(s===0||s===4){musicKick(frame,0.18);musicBass(frame,root-12,0.13,len*1.2);}
    if(s===1||s===5)musicKick(frame,0.095);
    if(s===2||s===6){musicSnare(frame,0.085);musicBass(frame,root,0.082);}
    if(s%2)musicHat(frame,0.035+energy*0.02);
    if(melody)musicNote(frame,melody,{dur:len*0.66,vol:0.10,type:'square',cut:1350,rank:2});
    if(hot&&s===0)musicPad(frame,chord,0.038);
    return;
  }

  if(style==='ghost'){
    if(s===0){musicKick(frame,0.10);musicPad(frame,chord,0.055);}
    if(s===4)musicBass(frame,root-12,0.07,len*1.8);
    if(melody){
      const f=blockMusicHz(melody);
      musicTone(frame,{f:f*0.72,to:f,dur:len*1.9,vol:0.083,type:'sine',attack:0.045,rank:2});
    }
    if(s===6)musicNoise(frame,{f:500,to:1650,dur:len,vol:0.035});
    return;
  }

  if(style==='glass'){
    if(s===0){musicKick(frame,0.08);musicBass(frame,root-12,0.08,len*2.5);musicPad(frame,chord,0.04);}
    if(s===3)musicBass(frame,root,0.055,len*1.4);
    if(s%2===1)musicBell(frame,chord[1+(s%3)],0.035);
    if(melody)musicBell(frame,melody,0.085);
    if(active&&s===4)musicHat(frame,0.025);
    if(hot&&s===5)musicBell(frame,chord[3]+12,0.043);
    return;
  }

  if(style==='circus'||style==='twist'){
    if(s===0){musicKick(frame,0.16);musicBass(frame,root-12,0.13,len*1.5);}
    if(s===2||s===4){
      musicChord(frame,chord,style==='twist'?0.028:0.043);
      musicSnare(frame,0.045+energy*0.035);
    }
    if(active&&(s===3||s===5))musicBass(frame,root+(s===5?7:0),0.06,len*0.55);
    if(s%2)musicHat(frame,0.028+energy*0.02);
    if(melody){
      if(style==='twist')musicBell(frame,melody,0.088);
      else musicBrass(frame,melody,0.082);
    }
    if(hot&&s===0)musicPad(frame,chord,0.028);
    return;
  }

  // The regular arcade groove and the gold parade share a four-beat pulse.
  if(s===0||s===4){
    musicKick(frame,0.16+energy*0.045);
    musicBass(frame,s===0?root-12:root,0.12,len*1.3);
  }
  if(s===2||s===6){
    musicChord(frame,chord,style==='brass'?0.048:0.035,style);
    musicSnare(frame,0.042+energy*0.045);
  }
  if(s%2)musicHat(frame,0.026+energy*0.024);
  if(active&&(s===3||s===7))musicBass(frame,root+(s===7?7:0),0.078,len*0.55);
  if(melody){
    if(style==='brass')musicBrass(frame,melody,0.10);
    else musicPluck(frame,melody,0.10);
  }
  if(hot&&s===0)musicPad(frame,chord,0.027);
  if(hot&&s===7)musicBell(frame,chord[3]+12,0.05);
}

function tickBlockMusic(){
  if(!blockMusicAllowed()||effectContext?.state!=='running'){
    if(blockMusic.playing)pauseBGM();
    return;
  }
  resumeBGM();
  if(!blockMusic.playing)return;
  const music=blockMusic,now=music.context.currentTime,profile=blockMusicProfile();
  cleanMusicChannels(now);
  while(music.beats.length&&music.beats[0]<=now)music.lastBeat=music.beats.shift();

  if(music.nextAt===null||music.nextAt<now-BLOCK_MUSIC_MAX_LATE){
    // No overdue notes, even after a stalled frame or an interruption.
    const oldSong=music.song;
    const oldStep=music.step;
    silenceMusicChannels();
    music.beats.length=0;
    music.lastBeat=null;
    music.nextAt=now+0.045;
    switchBlockSong(profile.name,music.nextAt);
    if(oldSong===profile.name){
      const length=profile.song.steps*profile.song.melody.length;
      music.step=Math.floor(oldStep/profile.song.steps)*profile.song.steps%length;
    }
    music.tempo=profile.tempo;
    music.energy=profile.energy;
  }

  music.tempo+=(profile.tempo-music.tempo)*0.045;
  music.energy+=(profile.energy-music.energy)*0.065;
  if(Math.abs(profile.cutoff-music.filterTarget)>80){
    music.filterTarget=profile.cutoff;
    musicTarget(music.filter.frequency,profile.cutoff,now,0.18);
  }

  // Changes begin on a beat (BOO on the next eighth note), with the previous
  // arrangement fading out instead of letting two transport clocks drift.
  let guard=0;
  while(music.nextAt<=now+BLOCK_MUSIC_LOOKAHEAD&&guard++<5){
    if(profile.name!==music.song&&(music.step%2===0||profile.name==='boo'))
      switchBlockSong(profile.name,music.nextAt);
    const song=BLOCK_SONGS[music.song],len=30/music.tempo;
    if(music.step%2===0)music.beats.push(music.nextAt);
    try{scheduleBlockMusicStep(song,music.step,music.nextAt,len,music.energy,music.channel,profile.inverted);}catch(_){}
    music.nextAt+=len;
    music.step=(music.step+1)%(song.steps*song.melody.length);
  }
}

function blockMusicPulse(){
  if(!blockMusic.playing||blockMusic.lastBeat===null||!blockMusic.context)return 0;
  return Math.exp(-Math.max(0,blockMusic.context.currentTime-blockMusic.lastBeat)*12);
}
function blockMusicTint(){
  return BLOCK_SONGS[blockMusic.song]?.tint||BLOCK_SONGS.normal.tint;
}
