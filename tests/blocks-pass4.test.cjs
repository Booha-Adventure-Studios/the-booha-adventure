// Pass 4: load the page's real scripts against a controllable Web Audio clock.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const scripts=[...read('booha_blocks.html').matchAll(/src="\.\/(js\/blocks-[^"]+\.js)"/g)].map(m=>m[1]);
const noop=()=>{};

class AudioParam {
  constructor(value=0){this.value=value;this.events=[];}
  setValueAtTime(value,time){this.value=value;this.events.push({value,time});}
  exponentialRampToValueAtTime(value,time){assert.ok(value>0);this.value=value;this.events.push({value,time});}
  cancelScheduledValues(){}
  setTargetAtTime(value,time,tau){this.value=value;this.events.push({value,time,tau});}
}
class AudioNode {
  constructor(){this.connections=[];this.disconnected=false;}
  connect(node){this.connections.push(node);return node;}
  disconnect(){this.disconnected=true;}
}
class Source extends AudioNode {
  constructor(context,kind){
    super();this.context=context;this.kind=kind;
    this.frequency=new AudioParam();this.playbackRate=new AudioParam(1);
    this.end=null;this.didEnd=false;
  }
  start(time,offset=0){assert.ok(time>=this.context.currentTime);this.started=time;this.offset=offset;}
  stop(time){
    this.end=time;
    if(time<=this.context.currentTime)this.finish();
  }
  finish(){
    if(this.didEnd)return;
    this.didEnd=true;
    if(this.onended)this.onended();
  }
}
class FakeContext {
  constructor(){
    this.state='suspended';this.currentTime=1;this.sampleRate=24000;
    this.destination=new AudioNode();this.sources=[];this.events={};this.compressors=[];
  }
  createGain(){const node=new AudioNode();node.gain=new AudioParam(1);return node;}
  createDynamicsCompressor(){
    const node=new AudioNode();
    for(const key of ['threshold','knee','ratio','attack','release'])node[key]=new AudioParam();
    this.compressors.push(node);return node;
  }
  createBuffer(channels,length,rate){
    const samples=new Float32Array(length);
    return {duration:length/rate,getChannelData:()=>samples};
  }
  createOscillator(){const node=new Source(this,'oscillator');this.sources.push(node);return node;}
  createBufferSource(){const node=new Source(this,'buffer');this.sources.push(node);return node;}
  createBiquadFilter(){const node=new AudioNode();node.Q=new AudioParam();node.frequency=new AudioParam();return node;}
  createStereoPanner(){const node=new AudioNode();node.pan=new AudioParam();return node;}
  addEventListener(name,listener){this.events[name]=listener;}
  resume(){this.state='running';this.events.statechange?.();return Promise.resolve();}
  interrupt(){this.state='interrupted';this.events.statechange?.();}
  advance(seconds){
    this.currentTime+=seconds;
    for(const source of this.sources)if(source.end!==null&&source.end<=this.currentTime)source.finish();
  }
}
class Media {
  constructor(src){this.src=src;this.paused=true;this.currentTime=0;this.volume=1;this.muted=false;this.playCount=0;this.playMuted=[];}
  addEventListener(){}
  play(){this.paused=false;this.playCount++;this.playMuted.push(this.muted);return Promise.resolve();}
  pause(){this.paused=true;}
}

async function main(){
  const context=new FakeContext(),nodes=new Map(),timers=new Map(),listeners=new Map();
  let timerId=0,unlockCount=0,contextCount=0;
  const drawContext=new Proxy({},{get:(o,k)=>o[k]??({
    measureText:text=>({width:String(text).length*20}),
    createLinearGradient:()=>({addColorStop:noop})
  }[k]||noop)});
  function element(id){
    if(!nodes.has(id))nodes.set(id,{
      id,width:id==='game'?300:48,height:id==='game'?600:36,
      style:{setProperty:noop},dataset:{},addEventListener:noop,getContext:()=>drawContext
    });
    return nodes.get(id);
  }
  const document={
    getElementById:element,documentElement:element('root'),body:element('body'),
    hidden:false,dispatchEvent:noop,
    addEventListener:(name,listener)=>{
      if(!listeners.has(name))listeners.set(name,[]);
      listeners.get(name).push(listener);
    }
  };
  const popupBuffers={
    'blocks:pop-letter.mp3':{duration:0.14},
    'blocks:pop-word.mp3':{duration:0.26}
  };
  const box={
    document,Audio:Media,localStorage:{removeItem:noop,getItem:()=>null},
    requestAnimationFrame:()=>1,cancelAnimationFrame:noop,
    setTimeout:(fn,delay)=>{timers.set(++timerId,{fn,delay});return timerId;},
    clearTimeout:id=>timers.delete(id),setInterval:noop,clearInterval:noop,
    addEventListener:noop,performance:{now:()=>0},console,
    BoohaSFX:{
      unlock(){unlockCount++;context.resume();},
      context(){contextCount++;return context;},load:noop,
      setVolume:(media,volume)=>{media.volume=volume;},
      isRunning:()=>context.state==='running',
      has:name=>!!popupBuffers[name],buffer:name=>popupBuffers[name]||null,stop:noop
    }
  };
  box.window=box;vm.createContext(box);
  vm.runInContext(read('js/bonus-jingle.js'),box,{filename:'js/bonus-jingle.js'});
  scripts.forEach(file=>vm.runInContext(read(file),box,{filename:file}));
  const run=code=>vm.runInContext(code,box);
  assert.equal(run("playBlockSfx('move')"),false,'no game sound before audio unlock');
  assert.equal(contextCount,0);
  await run('unlockAudio()');
  assert.equal(contextCount,1,'all effects use the one shared context');
  assert.equal(unlockCount,1);
  assert.equal(context.compressors.length,1,'one dedicated effects limiter');
  assert.equal(run('effectBus.connections[0]===effectLimiter'),true);
  assert.equal(run('blockMusic.master'),null,'the band does not start before gameplay');

  run("hardReset();gameStarted=true;piece=mkPiece('T');piece.row=6;");
  let before=context.sources.length;
  run("stepL()");
  assert.equal(context.sources.length,before+1,'valid horizontal input plays its tick');
  run("stepR()");
  assert.equal(context.sources.length,before+1,'held moves respect per-effect rate limiting');
  context.advance(0.1);
  run("stepRot()");
  assert.ok(context.sources.length>=before+3,'rotation has a different layered effect');
  context.advance(0.1);
  before=context.sources.length;
  run("stepD();stepD(false)");
  assert.equal(context.sources.length,before+2,'soft drop and gravity have separate cues');
  context.advance(0.1);
  before=context.sources.length;
  run("piece=mkPiece('O');piece.row=8;piece.col=0;stepL()");
  assert.equal(context.sources.length,before,'blocked movement stays silent');

  context.advance(0.15);
  before=context.sources.length;
  run('hardDrop()');
  assert.equal(context.sources.length,before+3,'hard drop has its own three-layer impact');
  assert.ok(run('playfield[19][0]'));
  context.advance(0.4);
  assert.equal(run('effectVoices.size'),0,'finished voices disconnect from the mixer');
  assert.ok(context.sources.every(source=>source.disconnected));

  // Completing real rows, locking specials and entering danger must actually
  // dispatch the effects, rather than merely having presets available.
  run("hardReset();gameStarted=true;piece=mkPiece('O');piece.row=8;piece.col=4;for(let r=18;r<20;r++)for(let c=0;c<COLS;c++)if(c!==4&&c!==5)playfield[r][c]={name:'I',lockedColor:PIECE_COLORS.I,age:0};hardDrop()");
  assert.equal(run('clearN'),2);
  assert.equal(run("effectLastPlayed.has('clear')"),true);
  run('commitClear()');
  context.advance(0.3);
  run("clearRows=[19];commitClear()");
  assert.equal(run('combo'),2);
  assert.equal(run("effectLastPlayed.has('combo')"),true);
  context.advance(0.3);
  run("hardReset();gameStarted=true;piece=mkPiece('X2');piece.row=8;hardDrop()");
  assert.equal(run("effectLastPlayed.has('silver')"),true);
  context.advance(0.3);
  run("hardReset();gameStarted=true;piece=mkPiece('X3');piece.row=8;hardDrop()");
  assert.equal(run("effectLastPlayed.has('gold')"),true);
  context.advance(0.3);
  run("hardReset();gameStarted=true;piece=mkPiece('BOMB');piece.row=8;playfield[19][0]={name:'O',lockedColor:PIECE_COLORS.O,age:0};hardDrop()");
  assert.equal(run("effectLastPlayed.has('bomb')"),true);
  run("playfield[6][0]={name:'T',lockedColor:PIECE_COLORS.T,age:0};updateDanger()");
  assert.equal(run("effectLastPlayed.has('danger')"),true);
  run('stopDanger();stopBlockSounds()');

  for(let i=0;i<40;i++){
    context.advance(0.05);
    run("playBlockSfx('rotate');playBlockSfx('move');playBlockSfx('clear',{lines:4});playBlockSfx('bomb')");
    assert.ok(run('effectVoices.size<=MAX_BLOCK_VOICES'),'heavy overlapping actions stay within the voice ceiling');
  }
  run("stopBlockSounds()");
  assert.equal(run('effectVoices.size'),0);
  run("for(let i=0;i<MAX_BLOCK_VOICES;i++)effectTone({now:effectContext.currentTime,rank:0,ui:false,pan:0},{f:400,to:200,dur:.5,vol:.04})");
  assert.equal(run('effectVoices.size'),16);
  run("playBlockSfx('bomb')");
  assert.equal(run('effectVoices.size'),16);
  assert.equal(run('[...effectVoices].filter(voice=>voice.rank===5).length'),4,'a bomb displaces low-priority movement voices');
  run('stopBlockSounds()');
  before=context.sources.length;
  run("playBlockSfx('combo',{combo:9});playPopupSound('letter',3);playPopupSound('word')");
  assert.equal(context.sources.length,before+4,'combos and both popup cues play through the mixer');
  assert.ok(context.sources.slice(-2).every(source=>source.kind==='buffer'));
  run("setBlockAudioLevel('effects',0)");
  assert.equal(run('effectBus.gain.value'),0);
  assert.equal(run('effectVoices.size'),0,'mute cuts active sounds');
  assert.equal(run("playBlockSfx('bomb')"),false);
  run("setBlockAudioLevel('music',0.5);resumeBGM()");
  assert.equal(run('blockMusic.playing'),true);
  assert.equal(run('blockMusic.master.gain.value'),0.5*run('BLOCK_MUSIC_VOLUME'),'music volume is independent from effects');
  assert.equal(run('blockMusic.context===effectContext'),true,'BGM and effects share the same context');
  assert.equal(run('effectBus.gain.value'),0);
  run("setBlockAudioLevel('music',0)");
  assert.equal(run('blockMusic.playing'),false);
  assert.equal(run('blockMusic.master.gain.value'),0);
  run("setBlockAudioLevel('effects',0.65)");
  assert.ok(Math.abs(run('effectBus.gain.value')-0.507)<0.001);
  run("playBlockSfx('lock');pauseRun()");
  assert.equal(run('effectVoices.size'),0,'pause stops gameplay effects');
  run('resumeLoop()');
  context.advance(0.2);
  run("playBlockSfx('bomb')");
  context.interrupt();
  assert.equal(run('effectVoices.size'),0,'interruption cancels active and scheduled effects');
  assert.equal(run("playBlockSfx('move')"),false);
  run('effectGesture()');
  assert.equal(context.state,'running');
  assert.equal(contextCount,1,'gesture recovery does not create another context');

  run("isGameOver=true;queueBlockResultJingle(3,true)");
  const resultTimer=[...timers.values()].find(timer=>timer.delay===1900);
  assert.ok(resultTimer,'end jingle is scheduled after game-over cue');
  resultTimer.fn();
  assert.equal(run('typeof resultJingleStop'),'function','shared jingle has a cancellable output');
  assert.ok(context.compressors.at(-1).connections.includes(run('effectBus')),'jingle routes through effect volume');
  run('hardReset()');
  assert.equal(run('resultJingleStop'),null);
  assert.ok(context.compressors.at(-1).disconnected,'replay cannot leak the previous jingle');
  document.hidden=true;
  assert.equal(run("playBlockSfx('bomb')"),false,'hidden pages do not trigger effects');
  console.log('Blocks pass 4: shared Web Audio, event cues, rate limits, priority cap, independent volume, interruption, pause and result jingle passed.');
}
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
module.exports={FakeContext};
