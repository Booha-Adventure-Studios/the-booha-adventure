// Pass 8: sleepy block eyes, and prize sounds that follow the picture of a clear.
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

/* Eyes */
const share=run(`(()=>{let open=0,n=0;
  for(let s=0;s<20;s++)for(let t=0;t<120;t++){blockClock=t*0.37;n++;if(blockEyeState({seed:s/20}).open>0.3)open++;}
  blockClock=0;return open/n;})()`);
assert.ok(share>0.1&&share<0.4,'most blocks sleep and a few are awake at any moment: '+share);
assert.ok(run('blockEyeState({seed:.5,target:{x:-4,y:0}}).x')<-0.9,'an awake block looks at its target');
run("piece=mkPiece('O');piece.row=5;piece.col=4;playfield[19][6]={name:'T',lockedColor:PIECE_COLORS.T,age:0,face:true,seed:.2};playfield[19][0]={name:'T',lockedColor:PIECE_COLORS.T,age:0,face:true,seed:.2};hardDrop()");
assert.ok(run('playfield[19][6].wake>blockClock'),'a landing wakes the block beside it');
assert.ok(run('playfield[19][6].wakeAt.x')<0,'and it looks toward the newcomer');
assert.ok(!run('playfield[19][0].wake'),'blocks far away stay asleep');
assert.ok(run('playfield[19][4].seed>=0&&playfield[19][4].seed===playfield[18][4].seed'),'eye timing travels with the block');
assert.equal(boot(true).run('blockEyeState({seed:.5}).open'),1,'reduced motion keeps still, open eyes');
run('draw()');

/* Clears: the hit, the climb and the landing follow the animation. */
const rows=n=>`hardReset();gameStarted=true;for(let r=${20-n};r<20;r++)for(let c=0;c<9;c++)playfield[r][c]={name:'S',lockedColor:PIECE_COLORS.S,age:0};
  piece=mkPiece('I');piece.matrix=rotate(piece.matrix);piece.col=9-blockOccupied(piece)[0].c;piece.row=16;stopBlockSounds();`;
for(const n of [1,2,3,4]){
  context.advance(3);
  run(rows(n));
  let from=context.sources.length;
  const t0=context.currentTime;
  run('lockPiece()');
  assert.equal(run('clearN'),n);
  assert.equal(run('popState.active.kind'),['','clear','double','triple','four'][n],'the word starts with the hit');
  const word=run('popState.active.complete');
  const bells=context.sources.slice(from).filter(s=>s.kind==='oscillator'&&s.frequency.events[0].value>380);
  const climb=bells.map(s=>s.frequency.events[0].value);
  assert.equal(climb.length,n+2,'more lines play more notes');
  assert.ok(climb.every((f,i)=>!i||f>climb[i-1]),'the notes climb');
  assert.ok(bells.every(s=>s.frequency.events.length===1),'and never slide');
  assert.ok(bells.every(s=>s.started-t0<14/60),'the climb ends with the rows');
  context.advance(14/60);
  from=context.sources.length;
  const t1=context.currentTime;
  run('commitClear()');
  const prize=context.sources.slice(from).filter(s=>s.kind==='oscillator');
  assert.ok(Math.abs(Math.min(...prize.map(s=>s.started))-t1-0.1)<0.001,'the prize chord rings when the rows land');
  assert.ok(Math.max(...prize.map(s=>s.frequency.events[0].value))>climb.at(-1),'and tops the climb');
  assert.ok(Math.abs(word-(14/60+0.1))<0.05,'the last letter lands with it');
  assert.ok(run('popState.active.kind')!=='level'&&run('popState.waiting.length')===0,'the word is called once');
}

/* No swept noise outside the bomb. */
assert.ok(run('Object.keys(BLOCK_SOUNDS).length')>20);
const swept=run(`(()=>{const bad=[];for(const [k,s] of Object.entries(BLOCK_SOUNDS))s.play({tone(){},hiss(o){if(o.to&&k!=='bomb')bad.push(k);},win:()=>440,v:1,strength:1,lines:4,combo:3,index:1,count:1});return bad.join();})()`);
assert.equal(swept,'','noise sweeps sound like a dragged record needle');

/* PANIC has a margin before it lets go. */
run("hardReset();gameStarted=true;for(let r=6;r<20;r++)playfield[r][0]={name:'T',lockedColor:PIECE_COLORS.T,age:0};updateDanger()");
assert.equal(run('dangerOn'),true);
run('playfield[6][0]=playfield[7][0]=null;updateDanger()');
assert.equal(run('dangerOn'),true,'12 rows is still panic');
run('playfield[8][0]=null;updateDanger()');
assert.equal(run('dangerOn'),false,'11 rows is safe again');
console.log('Blocks pass 8: sleeping and watching eyes, clear sounds matched to the animation, home-key prizes, no noise sweeps and a steady PANIC passed.');
