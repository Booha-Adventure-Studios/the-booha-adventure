// Pass 2: exercise the actual page scripts, event hooks and popup clock.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const html=read('booha_blocks.html');
const scripts=[...html.matchAll(/src="\.\/(js\/blocks-[^"]+\.js)"/g)].map(m=>m[1]);
const noop=()=>{};
const nodes=new Map(), frames=new Map(), sounds=[], painted=[];
let frameId=0;
const ctx=new Proxy({},{
  get:(target,key)=>target[key]??({
    measureText:text=>({width:String(text).length*20}),
    createLinearGradient:()=>({addColorStop:noop}),
    fillText:text=>painted.push(text)
  }[key]||noop)
});
function node(id){
  if(!nodes.has(id)) nodes.set(id,{
    id,width:id==='game'?300:48,height:id==='game'?600:36,
    style:{setProperty:noop},dataset:{},addEventListener:noop,
    getContext:()=>ctx
  });
  return nodes.get(id);
}
const document={
  getElementById:node,documentElement:node('root'),body:node('body'),
  hidden:false,addEventListener:noop,dispatchEvent:noop
};
class Audio {
  constructor(){this.paused=true;this.currentTime=0;}
  addEventListener(){}
  play(){this.paused=false;return Promise.resolve();}
  pause(){this.paused=true;}
}
const box={
  document,Audio,localStorage:{removeItem:noop,getItem:()=>null},
  requestAnimationFrame:fn=>{frames.set(++frameId,fn);return frameId;},
  cancelAnimationFrame:id=>frames.delete(id),
  clearTimeout:noop,setTimeout:noop,setInterval:noop,clearInterval:noop,
  addEventListener:noop,performance:{now:()=>0},console,
  BoohaSFX:{
    setVolume:noop,load:noop,has:()=>true,isRunning:()=>true,
    play:(name,opts)=>{sounds.push({name,opts});return 1;}
  }
};
box.window=box;
vm.createContext(box);
for(const file of scripts)vm.runInContext(read(file),box,{filename:file});
const run=code=>vm.runInContext(code,box);
const advance=seconds=>run(`for(let i=0;i<${Math.round(seconds*60)};i++) updatePops(1/60)`);
run("hardReset();gameStarted=true;audioUnlocked=true;popEvent('go')");
assert.equal(run('popState.active.en'),'GO!');
advance(0.1);
assert.equal(sounds.length,0,'no sound before a letter lands');
advance(0.5);
assert.equal(sounds.filter(s=>s.name.includes('pop-letter')).length,3);
assert.equal(sounds.filter(s=>s.name.includes('pop-word')).length,1);
run('drawPops()');
assert.ok(painted.includes('G')&&painted.includes('スタート！'),'English glyphs and Japanese subtitle are drawn');
advance(1);
assert.equal(run('popState.active'),null);

run("popEvent('four');popEvent('level',2);popEvent('danger')");
assert.equal(run('popState.active.en'),'BOOHA!');
assert.equal(run('popState.waiting.length'),2,'only one active popup and a bounded priority queue');
advance(1.4);
assert.equal(run('popState.active.kind'),'danger');
run("cancelPendingPop('level');clearPops();popEvent('double');popEvent('bomb')");
assert.equal(run('popState.active.kind'),'bomb','big events preempt less important words');

run("hardReset();gameStarted=true;clearRows=[19,18];commitClear()");
assert.equal(run('popState.active.en'),'DOUBLE!');
assert.equal(run('combo'),1);
run("clearRows=[19];commitClear()");
assert.equal(run('combo'),2);
assert.equal(node('comboBadge').textContent,'×2 COMBO');
assert.equal(node('comboBadge').hidden,false);
run('hardReset()');
assert.equal(node('comboBadge').hidden,true);
assert.equal(run('popState.active'),null);
assert.equal(run('popState.waiting.length'),0);

run("gameStarted=true;popEvent('go');resumeLoop()");
const frame=(now)=>{
  assert.equal(frames.size,1);
  const fn=[...frames.values()][0];
  frames.clear();fn(now);
};
frame(0);frame(100);
const popupTime=run('popState.active.t');
run('pauseRun()');
assert.equal(frames.size,0);
run('resumeLoop()');frame(10000);
assert.equal(run('popState.active.t'),popupTime,'pause does not age text or play queued cues');

for(const file of ['assets/fonts/lilita-one-400.woff2','assets/fonts/mochiy-pop-one-kana.woff2',
  'assets/blocks/pop-letter.mp3','assets/blocks/pop-word.mp3']){
  assert.ok(fs.existsSync(path.join(root,file)),file);
  assert.ok(read('sw.js').includes(file),file+' is precached');
}
console.log('Blocks pass 2: bilingual rendering, synchronized cues, popup priority, clear combo, pause and reset passed.');
