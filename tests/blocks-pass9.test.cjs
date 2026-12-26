// Pass 9: Booha interruptions are occasional, never stack up and never touch play.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const {FakeContext}=require('./blocks-pass4.test.cjs');
const scripts=[...read('booha_blocks.html').matchAll(/src="\.\/(js\/blocks-[^"]+\.js)"/g)].map(m=>m[1]);
const noop=()=>{};

function boot(calm=false){
  const context=new FakeContext(),nodes=new Map();
  const draw=new Proxy({},{get:(o,k)=>o[k]??({
    measureText:text=>({width:String(text).length*20}),
    createLinearGradient:()=>({addColorStop:noop})
  }[k]||noop)});
  const element=id=>{
    if(!nodes.has(id))nodes.set(id,{id,width:id==='game'?300:48,height:id==='game'?600:36,
      style:{setProperty:noop},dataset:{},addEventListener:noop,getContext:()=>draw});
    return nodes.get(id);
  };
  const box={
    ArcadeMenu:{unlocked:()=>true},
    CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}},
    document:{getElementById:element,documentElement:element('root'),body:element('body'),
      hidden:false,dispatchEvent:noop,addEventListener:noop},
    localStorage:{removeItem:noop,getItem:()=>null},
    requestAnimationFrame:()=>1,cancelAnimationFrame:noop,setTimeout:noop,clearTimeout:noop,
    setInterval:noop,clearInterval:noop,addEventListener:noop,performance:{now:()=>0},console,
    matchMedia:()=>({matches:calm}),
    BoohaSFX:{unlock(){context.resume();},context:()=>context,isRunning:()=>context.state==='running'}
  };
  box.window=box;vm.createContext(box);
  scripts.forEach(file=>vm.runInContext(read(file),box,{filename:file}));
  const run=code=>vm.runInContext(code,box);
  run('unlockAudio();setBlockAudioLevel("music",0);hardReset();gameStarted=true');
  return {run,context};
}

const {run,context}=boot();

const tick=seconds=>run(`for(let i=0;i<${Math.round(seconds*60)};i++)tickBlockEvents(1/60)`);
const fresh=()=>{context.advance(3);run("hardReset();gameStarted=true;clearPops();piece=mkPiece('T');piece.row=4");};

fresh();
tick(19);
assert.equal(run('blockEvent.kind'),null,'the player settles in first');
tick(1.2);
assert.equal(run('blockEvent.kind'),'giant');
assert.equal(run('blockMusicProfile().name'),'boo','the ghost song plays while he watches');
assert.equal(run("startBlockEvent('hiccup')"),false,'one interruption at a time');

/* He watches; the game does not change. */
const board=run('JSON.stringify([playfield,piece.row,piece.col,score,gravityFrames])');
tick(2);
assert.equal(run('JSON.stringify([playfield,piece.row,piece.col,score,gravityFrames])'),board);
assert.equal(run('canInput()'),true,'controls stay live');
assert.ok(run('giantEyeTarget({seed:.5},19,0).x>0&&giantEyeTarget({seed:.5},19,9).x<0'),'blocks on both sides look at him');
run('blockFlip.nextIn=0;blockFlip.pieces=9;tickBlockFlip(1/60)');
assert.equal(run('blockFlip.phase'),'stable','a flip waits until he has gone');
run('draw()');
run('dangerOn=true');tick(0.1);
assert.ok(run('blockEvent.t>=GIANT_SECONDS-GIANT_LEAVE'),'PANIC sends him away early');
assert.equal(run('blockMusicProfile().name'),'danger');
tick(1);
assert.equal(run('blockEvent.kind'),null);
assert.ok(run('blockEvent.nextIn>24&&blockEvent.nextIn<=42'),'then a long quiet gap');

/* Hiccup: two of them, and the scenery returns exactly to rest. */
fresh();
run("playfield[19][2]={name:'T',lockedColor:PIECE_COLORS.T,age:0,face:true,seed:.4}");
assert.equal(run("startBlockEvent('hiccup')"),true);
tick(0.1);
assert.equal(run('blockEvent.hics'),1);
assert.ok(run('hiccupOffset()')<-10,'the world jumps');
assert.ok(run('playfield[19][2].wake>blockClock'),'and wakes the blocks');
tick(0.95);
assert.equal(run('blockEvent.hics'),2);
tick(1);
assert.equal(run('hiccupOffset()'),0);

fresh();run("startBlockEvent('hiccup')");tick(0.1);
run('dangerOn=true');tick(0.1);
assert.equal(run('blockEvent.kind'),null,'PANIC cancels an active hiccup');
assert.equal(run('hiccupOffset()'),0,'the board returns to rest immediately');
tick(1);
assert.equal(run('blockEvent.hics'),1,'the second hiccup is suppressed');
assert.ok(run('blockEvent.nextIn>24'),'PANIC cancellation starts the quiet gap');

/* Ghost party: only a real four-line clear, in time with the band. */
const fill=n=>`for(let r=${20}-${n};r<20;r++)for(let c=0;c<COLS;c++)playfield[r][c]={name:'S',lockedColor:PIECE_COLORS.S,age:0};clearRows=[];for(let r=20-${n};r<20;r++)clearRows.push(r);`;
for(const n of [1,2,3]){fresh();run(fill(n)+'commitClear()');assert.equal(run('blockEvent.kind'),null,n+' lines is no party');}
fresh();run(fill(4)+'bombClear=true;commitClear()');
assert.equal(run('blockEvent.kind'),null,'a bomb is no party');
fresh();
run("startBlockEvent('giant')");tick(1);
run(fill(4)+'commitClear()');
assert.equal(run('blockEvent.kind'),'party','four lines sends random visitors home');
assert.equal(run('blockMusicProfile().name')==='boo',false);
assert.equal(run('score'),800,'the party pays nothing extra');
assert.equal(run('canInput()'),true,'play goes on during the party');
run("playfield[15][4]={name:'T',lockedColor:PIECE_COLORS.T,age:0}");
assert.equal(run('partyGround(2)'),450,'Booha stands on the stack under him');
assert.equal(run('partyGround(0)'),600,'a ghost over empty columns stands on the floor');
run('draw()');
run('for(let i=0;i<20;i++)tickBlockEvents(1/60)');
assert.ok(Math.abs(run('partyFloor[2]')-450)<5,'and is lifted when the stack grows');
tick(6);
assert.equal(run('blockEvent.kind'),null,'it ends by itself');
assert.ok(run('blockEvent.nextIn>24'),'then the usual quiet gap');
fresh();run('dangerOn=true');
assert.equal(run('startGhostParty()'),false,'never during PANIC');
fresh();run('startGhostParty()');tick(1);run('dangerOn=true');tick(0.5);
assert.equal(run('blockEvent.kind'),null,'and PANIC ends it');
for(const name of ['green-boo','blue-boo','pink-boo','purple-boo','booha_ghost_dance_arms_up','booha_ghost_dance_sway','booha_ghost_dance_wave'])
  assert.ok(fs.existsSync(path.join(root,'assets/img/'+name+'.webp')),name);

/* Never in the way. */
for(const [why,code] of [['a clear','isClearing=true'],['a flip',"blockFlip.phase='warning'"],['PANIC','dangerOn=true'],['a pause','isPaused=true']]){
  fresh();run(code);
  assert.equal(run("startBlockEvent('giant')"),false,'not during '+why);
}
fresh();
run("startBlockEvent('giant');triggerGameOver()");
assert.equal(run('blockEvent.kind'),null,'game over clears the stage');
const calm=boot(true).run;
calm('startGhostParty();for(let i=0;i<6000;i++)tickBlockEvents(1/60)');
assert.equal(calm('blockEvent.kind'),null,'reduced motion has no interruptions');

/* The same one never comes three times in a row. */
fresh();
const seen=run("(()=>{const a=[];for(let i=0;i<300;i++){const k=pickBlockEvent();blockEvent.repeats=k===blockEvent.last?blockEvent.repeats+1:1;blockEvent.last=k;a.push(k[0]);}return a.join('');})()");
assert.ok(!/ggg|hhh/.test(seen)&&/gg/.test(seen),'order is not predictable');

/* Cached for offline play, and the old recordings are gone. */
const sw=read('sw.js');
assert.ok(sw.includes('js/blocks-events.js')&&sw.includes('assets/img/booha_ghost.webp'));
assert.ok(!sw.includes('assets/blocks/pop-'));
assert.deepEqual(fs.readdirSync(path.join(root,'assets/blocks')).filter(f=>f.endsWith('.mp3')),[],'every Blocks sound is made in code');
console.log('Blocks pass 9: Giant Booha, hiccups, four-line ghost party, quiet gaps, flip and PANIC priority, untouched play, reduced motion and no unused recordings passed.');
