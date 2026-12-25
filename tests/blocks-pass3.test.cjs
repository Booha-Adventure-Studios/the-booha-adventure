// Pass 3: visual motion follows legal engine actions and never modifies grid timing.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const html=read('booha_blocks.html');
const scripts=[...html.matchAll(/src="\.\/(js\/blocks-[^"]+\.js)"/g)].map(m=>m[1]);
const noop=()=>{};

function boot(reducedMotion=false){
  const nodes=new Map(), frames=new Map(), draws=[], sprites=[], documentEvents={}, submitted=[];
  let frameId=0;
  const ctx=new Proxy({},{
    get:(target,key)=>target[key]??({
      measureText:text=>({width:String(text).length*20}),
      createLinearGradient:()=>({addColorStop:noop}),
      ellipse:(...args)=>draws.push(args),
      drawImage:noop
    }[key]||noop)
  });
  function node(id){
    if(!nodes.has(id)){
      const events={};
      nodes.set(id,{
        id,events,width:id==='game'?300:48,height:id==='game'?600:36,
        style:{setProperty:noop},dataset:{},
        addEventListener:(name,listener)=>{events[name]=listener;},
        getContext:()=>ctx
      });
    }
    return nodes.get(id);
  }
  const document={
    getElementById:node,documentElement:node('root'),body:node('body'),
    hidden:false,addEventListener:(name,listener)=>{documentEvents[name]=listener;},dispatchEvent:event=>{if(event.type==='booha:gameEnd')submitted.push(event.detail);},
    createElement:()=>{const sprite={getContext:()=>ctx};sprites.push(sprite);return sprite;}
  };
  class Audio{
    constructor(){this.paused=true;this.currentTime=0;}
    addEventListener(){}
    play(){this.paused=false;return Promise.resolve();}
    pause(){this.paused=true;}
  }
  const box={
    document,Audio,location:{href:''},CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}},matchMedia:()=>({matches:reducedMotion}),
    localStorage:{removeItem:noop,getItem:()=>null},
    requestAnimationFrame:fn=>{frames.set(++frameId,fn);return frameId;},
    cancelAnimationFrame:id=>frames.delete(id),
    clearTimeout:noop,setTimeout:noop,setInterval:noop,clearInterval:noop,
    addEventListener:noop,performance:{now:()=>0},console
  };
  box.window=box;
  vm.createContext(box);
  scripts.forEach(file=>vm.runInContext(read(file),box,{filename:file}));
  const run=code=>vm.runInContext(code,box);
  run("hardReset();gameStarted=true;piece=mkPiece('T');piece.row=5");
  return {run,node,draws,frames,sprites,documentEvents,submitted};
}

const {run,node,draws,frames,sprites,documentEvents}=boot();
const originalCol=run('piece.col');
run('stepL()');
assert.equal(run('piece.col'),originalCol-1,'move commits immediately');
assert.equal(run('blockMotion.x'),30,'render begins from the former column');
run('stepRot()');
assert.ok(run('blockMotion.angle')<0,'new matrix animates from its former rotation');
assert.ok(run('piece.matrix[piece.faceCell.r][piece.faceCell.c]'),'face remains on an occupied cell');
run('stepD()');
assert.equal(run('piece.row'),6);
assert.equal(run('blockMotion.y'),-30);
assert.ok(run('blockMotion.stretch')>0);
run('draw()');
assert.ok(draws.length>=2,'active piece has drawn eyes');
const cachedSprites=sprites.length;
assert.ok(cachedSprites>0,'block shells are rendered into cached sprites');
run('draw();draw()');
assert.equal(sprites.length,cachedSprites,'same palette reuses its cached sprites');
run('for(let i=0;i<35;i++)tickBlockMotion(1/60)');
assert.equal(run('blockMotion.x'),0);
assert.equal(run('blockMotion.angle'),0);
assert.equal(run('blockMotion.stretch'),0);
run("piece=mkPiece('O');piece.col=0;piece.row=5;syncBlockMotion(piece);stepL()");
assert.equal(run('piece.col'),0,'blocked movement does not change collision state');
assert.equal(run('blockMotion.x'),0,'blocked movement does not create an offset');

run("hardReset();gameStarted=true;piece=mkPiece('O');piece.row=3;piece.col=3;nextP=mkPiece('I');playfield[19][2]={name:'T',lockedColor:PIECE_COLORS.T,age:0,face:true};");
node('hardDropBtn').events.pointerdown({preventDefault:noop,stopPropagation:noop});
assert.equal(run('piece.name'),'I','mobile hard drop locks and spawns next immediately');
assert.equal(run('playfield[19][3].name'),'O');
assert.equal(run('playfield[18][4].name'),'O');
assert.equal(run('dropTrails.length'),2,'one trail for each occupied column');
assert.equal(run('blockImpacts.size'),5,'both locked cells and touching neighbor respond');
assert.ok(run('blockImpactPose(playfield[19][3],false).sy')<1,'new block squashes');
assert.ok(run('blockImpactPose(playfield[19][2],false).sy')<1,'neighbor wobbles');
assert.ok(run('blockImpactPose(playfield[19][2],false).sy')>run('blockImpactPose(playfield[19][3],false).sy'));
assert.ok(run('parts.length')>0,'landing creates dust at the grid surface');
run('resumeLoop();pauseRun()');
assert.equal(frames.size,0);
const oldClock=run('blockClock');
const oldImpact=run('blockImpacts.get(playfield[19][3]).t');
assert.equal(run('blockClock'),oldClock);
assert.equal(run('blockImpacts.get(playfield[19][3]).t'),oldImpact);
run('for(let i=0;i<22;i++)tickBlockMotion(1/60)');
assert.equal(run('dropTrails.length'),0);
assert.equal(run('blockImpacts.size'),0);

run("hardReset();gameStarted=true;playfield[16][3]={name:'S',lockedColor:PIECE_COLORS.S,age:0,face:true};globalThis.survivor=playfield[16][3];for(let c=0;c<COLS;c++){playfield[18][c]={name:'T',lockedColor:PIECE_COLORS.T,age:0};playfield[19][c]={name:'O',lockedColor:PIECE_COLORS.O,age:0};}clearRows=[18,19];commitClear()");
assert.ok(run('playfield[18][3]===survivor'),'surviving cell retains identity when rows clear');
assert.equal(run('settleOffset(survivor)'),-60,'animation starts from the old rendered row');
assert.equal(run('linesTotal'),2);
assert.equal(run('score'),300,'line clear scoring is preserved');
run('for(let i=0;i<20;i++)tickBlockMotion(1/60)');
assert.equal(run('settleOffset(survivor)'),0);
assert.equal(run('blockSettles.size'),0);
run('for(let i=0;i<6;i++)spawnBombExplosion(150,300)');
assert.ok(run('parts.length<=MAX_BLOCK_PARTICLES'),'particles stay within the board budget');
run('hardReset()');
assert.equal(run('parts.length+blockImpacts.size+blockSettles.size+dropTrails.length'),0);

// Multiplier pieces can complete rows and earn their newly activated multiplier.
for(const [name,multiplier] of [['X2',2],['X3',3]]){
  run(`hardReset();gameStarted=true;piece=mkPiece('${name}');piece.row=18;piece.col=3;nextP=mkPiece('I');
    for(let c=0;c<COLS;c++)if(c<3||c>5)playfield[19][c]={name:'T',lockedColor:PIECE_COLORS.T,age:0};
    lockPiece()`);
  assert.equal(run('isClearing'),true);
  assert.equal(run('clearRows[0]'),19);
  run('commitClear()');
  assert.equal(run('score'),100*multiplier);
  assert.equal(run('linesTotal'),1);
  assert.equal(run('piece.name'),'I');
  assert.equal(run('scoreMultiplier'),multiplier);
}

// Native keyboard/assistive clicks invoke one action; pointer clicks do not repeat it.
for(const id of ['moveLeftBtn','moveRightBtn','rotateBtn','moveDownBtn','hardDropBtn']){
  assert.match(html,new RegExp('<button[^>]*id="'+id+'"[^>]*aria-label='));
}
assert.match(html,/<button[^>]*class="start-tap menu-label"/);
assert.match(read('js/blocks-main.js'),/<button[^>]*class="start-tap menu-label"/);
run("hardReset();gameStarted=true;piece=mkPiece('T');piece.row=5");
const col=run('piece.col');
node('moveLeftBtn').events.click({detail:0});
assert.equal(run('piece.col'),col-1);
node('moveLeftBtn').events.click({detail:1});
assert.equal(run('piece.col'),col-1);
node('moveRightBtn').events.click({detail:0});
assert.equal(run('piece.col'),col);
const beforeRotate=run('JSON.stringify(piece.matrix)');
node('rotateBtn').events.click({detail:0});
assert.notEqual(run('JSON.stringify(piece.matrix)'),beforeRotate);
node('moveDownBtn').events.click({detail:0});
assert.equal(run('piece.row'),6);
let prevented=false;
documentEvents.keydown({key:' ',target:{closest:()=>true},preventDefault:()=>{prevented=true;}});
assert.equal(prevented,false,'focused button receives native Space activation');
assert.equal(run('piece.row'),6);
node('hardDropBtn').events.click({detail:0});
assert.ok(run('playfield.some(row=>row.some(Boolean))'));
run('gameStarted=false;starting=false');
node('startOverlay').events.click({detail:0,target:{closest:()=>true},preventDefault:noop,stopPropagation:noop});
assert.equal(run('starting'),true,'keyboard click starts the countdown');

// Personal memory must never borrow another player's device scoreboard.
run(`localStorage.getItem=()=>JSON.stringify([{name:'Other student',score:9000,lines:40,level:5,at:1}]);
  window.BoohaAdventure={scores:{getEntry:()=>({highScore:0,bestLines:0,attempts:0,recentRuns:[]})}};
  updateMemoryCard();renderMemoryHall()`);
for(const id of ['memoryBestScore','memoryBestLines','memoryRuns','hallBestLines','hallRuns','hallTotalLines']){
  assert.equal(Number(node(id).textContent),0,id);
}
assert.equal(node('hallBestScore').textContent,'0');
assert.match(node('memoryRecentList').innerHTML,/No memories yet/);
run('window.BoohaAdventure=undefined;updateMemoryCard();renderMemoryHall()');
assert.equal(node('memoryBestScore').textContent,0);
assert.match(node('memoryRecentList').innerHTML,/No memories yet/);
run(`window.BoohaAdventure={scores:{getEntry:()=>({highScore:200,bestLines:2,attempts:1,totalLines:2,recentRuns:[{score:200,lines:2}]})}};
  updateMemoryCard();renderMemoryHall()`);
assert.equal(node('memoryBestScore').textContent,200);
assert.equal(node('hallRuns').textContent,1);
assert.match(node('memoryRecentList').innerHTML,/200/);
assert.equal(run('getBoard()[0].score'),9000,'device scoreboard remains available');

// Fever doubles or triples the whole clear, including its combo bonus.
for(const multiplier of [1,2,3]){
  const {run:scoreRun}=boot();
  scoreRun(`combo=1;scoreMultiplier=${multiplier};colorOverride='silver';scoreLines(1)`);
  assert.equal(scoreRun('score'),150*multiplier);
}

// The record is submitted at top-out, even if the player leaves during the
// ending. The normal animation completion must never submit a second time.
{
  const {run:r,node:n,submitted}=boot();
  r('score=1234;linesTotal=4;currentLevel=2;maxCombo=3;elapsedMs=15000;triggerGameOver()');
  assert.equal(r('isEnding'),true);
  assert.equal(submitted.length,1);
  assert.equal(submitted[0].score,1234);
  assert.equal(submitted[0].lines,4);
  n('headerExitBtn').events.click({detail:0});
  assert.equal(r('window.location.href'),'karasuki.html?room=room_02');
  r('finalizeGameOver();finalizeGameOver()');
  assert.equal(submitted.length,1);
  r('hardReset();gameStarted=true;score=200;triggerGameOver()');
  assert.equal(submitted.length,2,'a new run is recorded independently');
}

// Help keeps gameplay paused even if the header Pause button is activated.
// Closing Help restores the pause state with which it was opened.
{
  const {run:r,node:n}=boot();
  const click=id=>n(id).events.click({detail:0});
  click('helpBtn');
  assert.equal(r('isPaused'),true);
  click('pauseBtn');
  assert.equal(r('isPaused'),true);
  assert.equal(n('helpOverlay').style.display,'flex');
  click('helpClose');
  assert.equal(r('isPaused'),false);
  click('pauseBtn');
  assert.equal(n('pauseOverlay').style.display,'flex');
  click('helpBtn');click('helpClose');
  assert.equal(r('isPaused'),true);
  assert.equal(n('pauseOverlay').style.display,'flex');
  click('trophyBtn');click('memoryClose');
  assert.equal(r('isPaused'),true,'closing Memory Hall restores the pause');
  click('pauseResumeBtn');
  assert.equal(r('isPaused'),false);
  click('pauseBtn');click('pauseExitBtn');
  assert.equal(r('window.location.href'),'karasuki.html?room=room_02');
}

// Holding Space drops only one piece, while a fresh keypress drops the next.
{
  const {run:r,documentEvents:events}=boot();
  r("piece=mkPiece('O');piece.row=3;nextP=mkPiece('O')");
  const key=repeat=>events.keydown({key:' ',repeat,preventDefault:noop});
  key(false);key(true);key(true);
  assert.equal(r('playfield.flat().filter(Boolean).length'),4);
  key(false);
  assert.equal(r('playfield.flat().filter(Boolean).length'),8);
}

// A native keyboard click on the start screen Exit button also works when
// its bilingual child label is the pointer target.
{
  const {run:r,node:n}=boot();
  r('gameStarted=false');
  const target={closest:selector=>selector==='#startExitBtn'?{}:null};
  n('startOverlay').events.click({detail:0,target,preventDefault:noop,stopPropagation:noop});
  assert.equal(r('window.location.href'),'karasuki.html?room=room_02');
}

const calm=boot(true).run;
calm("stepL();stepRot();stepD();hardDrop()");
assert.equal(calm('blockMotion.x'),0);
assert.equal(calm('blockMotion.angle'),0);
assert.equal(calm('dropTrails.length+blockImpacts.size+parts.length+shakeFrames'),0);
assert.ok(calm('playfield.some(row=>row.some(Boolean))'),'reduced motion preserves gameplay');
assert.ok(read('sw.js').includes('js/blocks-motion.js'),'motion module is precached');
console.log('Blocks pass 3: legal movement, rotation, mobile hard drop, contact bounce, row settling, particle budget and reduced motion passed.');
