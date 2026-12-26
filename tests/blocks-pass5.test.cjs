// Pass 5: exercise the original score and the real adaptive band transport.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {FakeContext}=require('./blocks-pass4.test.cjs');
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const html=read('booha_blocks.html');
const scripts=[...html.matchAll(/src="\.\/(js\/blocks-[^"]+\.js)"/g)].map(m=>m[1]);
const noop=()=>{};

async function main(){
  const context=new FakeContext(),nodes=new Map(),events=new Map();
  let contextCalls=0;
  const ctx=new Proxy({},{get:(target,key)=>target[key]??({
    measureText:text=>({width:String(text).length*20}),
    createLinearGradient:()=>({addColorStop:noop})
  }[key]||noop)});
  function element(id){
    if(!nodes.has(id))nodes.set(id,{
      id,width:id==='game'?300:48,height:id==='game'?600:36,
      style:{setProperty:noop},dataset:{},addEventListener:noop,getContext:()=>ctx
    });
    return nodes.get(id);
  }
  const document={
    getElementById:element,documentElement:element('root'),body:element('body'),
    hidden:false,dispatchEvent:noop,
    addEventListener:(name,listener)=>{
      if(!events.has(name))events.set(name,[]);
      events.get(name).push(listener);
    }
  };
  const box={
    document,Audio:class{constructor(){throw Error('Music must not request a media element');}},
    localStorage:{removeItem:noop,getItem:()=>null},
    requestAnimationFrame:()=>1,cancelAnimationFrame:noop,
    setTimeout:noop,clearTimeout:noop,setInterval:noop,clearInterval:noop,
    addEventListener:noop,performance:{now:()=>0},console,
    BoohaSFX:{
      context:()=>{contextCalls++;return context;},
      unlock:()=>context.resume(),load:noop,stop:noop,
      isRunning:()=>context.state==='running',buffer:()=>null
    }
  };
  box.window=box;vm.createContext(box);
  scripts.forEach(file=>vm.runInContext(read(file),box,{filename:file}));
  const run=code=>vm.runInContext(code,box);
  run('setPaused=on=>on?pauseRun():resumeLoop()');   // no screens here: see arcade-menus-blocks.test.cjs
  const score=JSON.parse(run('JSON.stringify(BLOCK_SONGS)'));
  assert.equal(Object.keys(score).length,8);
  assert.equal(new Set(Object.values(score).map(song=>JSON.stringify(song.melody))).size,8,'each mood has its own melody');
  for(const song of Object.values(score)){
    assert.ok(song.chords.length>=4&&song.chords.length===song.melody.length,song.name);
    assert.ok(song.steps===6||song.steps===8);
    assert.ok(song.tempo>=90&&song.tempo<=160);
    for(const bar of song.melody){
      assert.equal(bar.length,song.steps);
      assert.ok(bar.every(n=>Number.isInteger(n)&&(n===0||(n>=48&&n<=100))));
    }
    for(const chord of song.chords)assert.ok(chord.every(n=>Number.isInteger(n)&&n>=38&&n<=76));
  }
  assert.ok(read('sw.js').includes('js/blocks-songs.js'),'the new score is precached');
  assert.ok(read('js/blocks-engine.js').includes('tickBlockMusic()'),'the normal simulation drives the band');

  const advance=seconds=>{
    for(let i=0;i<Math.round(seconds*60);i++){
      context.advance(1/60);
      run('elapsedMs+=STEP_MS;tickBlockMusic()');
      assert.ok(run('blockMusicVoices.size<=MAX_BLOCK_MUSIC_VOICES'),'the live band respects its voice budget');
    }
  };
  const awaitSong=name=>{
    for(let i=0;i<65&&run('blockMusic.song')!==name;i++)advance(1/60);
    assert.equal(run('blockMusic.song'),name,'switches to '+name+' on a nearby beat');
  };

  await run('unlockAudio()');
  assert.equal(contextCalls,1);
  assert.equal(run('blockMusic.playing'),false,'no menu BGM before the run');
  run('hardReset();gameStarted=true;resumeBGM();tickBlockMusic()');
  assert.equal(run('blockMusic.song'),'normal');
  assert.equal(run('blockMusic.context===effectContext'),true);
  assert.ok(run('blockMusicVoices.size')>0,'the opening step actually schedules instruments');
  assert.equal(run('blockMusic.master.gain.value'),run('BLOCK_MUSIC_VOLUME'));
  assert.equal(run('blockMusicPulse()'),0,'visual pulse does not anticipate a scheduled beat');
  advance(0.07);
  assert.ok(run('blockMusicPulse()')>0.5,'visual beat happens on the audio clock');
  const firstTempo=run('blockMusic.tempo'),firstEnergy=run('blockMusic.energy');
  run("playfield[11][0]={name:'T',lockedColor:PIECE_COLORS.T,age:0};combo=3");
  advance(1.4);
  assert.ok(run('blockMusic.tempo')>firstTempo,'stack and combo speed up the groove');
  assert.ok(run('blockMusic.energy')>firstEnergy+0.15,'the band gains layers under pressure');

  run('currentLevel=2');
  awaitSong('jelly');
  assert.ok(run('blockMusic.channels.length')>=2,'a new mood crossfades with the outgoing arrangement');
  advance(0.5);
  assert.equal(run('blockMusic.channels.length'),1,'outgoing channel and its notes are reclaimed');
  run('combo=5');
  awaitSong('fast');
  run('combo=3;currentLevel=3');
  awaitSong('flip');
  run('currentLevel=4');
  awaitSong('gold');
  run('currentLevel=5');
  awaitSong('silver');
  run('currentLevel=6');
  awaitSong('fast');
  advance(0.4);
  run("setColorOverride('silver')");
  awaitSong('silver');
  advance(0.4);
  run("setColorOverride('gold')");
  awaitSong('gold');
  run("playfield[6][0]={name:'I',lockedColor:PIECE_COLORS.I,age:0};updateDanger()");
  awaitSong('danger');
  advance(0.4);
  assert.equal(run('blockMusic.filterTarget'),2600,'danger darkens the live band');
  run('playfield[6][0]=null;stopDanger()');
  awaitSong('gold');
  run("setBlockMusicScene('flip')");
  awaitSong('flip');
  assert.ok(run('blockMusicProfile().inverted'));
  assert.equal(run('blockMusicProfile().cutoff'),4800);
  // The underlying room may already use Ceiling Carnival. The actual
  // inversion still reverses the written melody bar, rather than leaving
  // its music identical to the upright room.
  run("globalThis.savedBell=musicBell;globalThis.flipLead=[];musicBell=(frame,midi)=>flipLead.push(midi);scheduleBlockMusicStep(BLOCK_SONGS.flip,0,effectContext.currentTime,0.23,0.2,blockMusic.channel,false);scheduleBlockMusicStep(BLOCK_SONGS.flip,0,effectContext.currentTime,0.23,0.2,blockMusic.channel,true);musicBell=savedBell");
  assert.equal(run('flipLead[0]'),run('BLOCK_SONGS.flip.melody[0][0]'));
  assert.equal(run('flipLead[1]'),run('BLOCK_SONGS.flip.melody[0].at(-1)'));
  run("setBlockMusicScene('boo',1.25)");
  awaitSong('boo');
  advance(1.6);
  awaitSong('flip');
  run('setBlockMusicScene(null)');
  awaitSong('gold');

  // Samples are scheduled at the correct time and a large stall never
  // produces a catch-up burst of overdue notes.
  context.advance(7);
  const before=context.sources.length;
  run('tickBlockMusic()');
  assert.ok(context.sources.length-before>0&&context.sources.length-before<12);
  assert.ok(context.sources.slice(before).every(source=>source.started>=context.currentTime));
  assert.ok(run('blockMusic.nextAt')>context.currentTime);
  run("playBlockSfx('bomb')");
  assert.ok(run('blockMusic.duck.gain.events.some(e=>e.value===0.35&&e.time!==undefined)'),'a loud special event ducks the BGM');
  run('pauseRun()');
  assert.equal(run('blockMusic.playing'),false);
  assert.equal(run('blockMusicVoices.size'),0);
  assert.equal(run('blockMusicPulse()'),0);
  const pausedSources=context.sources.length;
  context.advance(20);
  run('tickBlockMusic()');
  assert.equal(context.sources.length,pausedSources,'no notes play during pause');
  run('resumeLoop();tickBlockMusic()');
  assert.ok(run('blockMusicVoices.size')>0);
  context.interrupt();
  assert.equal(run('blockMusicVoices.size'),0,'interruption cancels all queued band notes');
  assert.equal(run('blockMusic.playing'),false);
  run('effectGesture();tickBlockMusic()');
  assert.equal(contextCalls,1,'resume does not create another AudioContext');
  assert.equal(run('blockMusic.playing'),true);

  run("setBlockAudioLevel('music',0)");
  assert.equal(run('blockMusicVoices.size'),0);
  assert.equal(run('blockMusic.master.gain.value'),0);
  assert.ok(run("playBlockSfx('rotate')"),'effects still work with music muted');
  run("setBlockAudioLevel('music',0.4);tickBlockMusic()");
  assert.ok(run('blockMusic.playing'));
  assert.ok(Math.abs(run('blockMusic.master.gain.value')-0.4*run('BLOCK_MUSIC_VOLUME'))<1e-9);
  run("setBlockAudioLevel('effects',0)");
  assert.equal(run('blockMusic.playing'),true,'effect mute does not mute the band');

  document.hidden=true;
  for(const listener of events.get('visibilitychange'))listener();
  assert.equal(run('blockMusicVoices.size'),0);
  assert.equal(run('blockMusic.playing'),false);
  document.hidden=false;
  run('hardReset()');
  assert.equal(run('blockMusic.song'),null);
  assert.equal(run('blockMusic.channels.length'),0);
  assert.equal(run('blockMusic.scene'),null);
  console.log('Blocks pass 5: eight original scores, live arrangement, tempo, crossfades, danger/fever/flip/BOO, visual beat, stalls, mute and recovery passed.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
