// Pass 7: inversion is a render transform committed at a piece boundary.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const html=read('booha_blocks.html');
const scripts=[...html.matchAll(/src="\.\/(js\/blocks-[^"]+\.js)"/g)].map(m=>m[1]);
const noop=()=>{};

function boot(calm=false){
  const nodes=new Map(),painted=[],transforms=[];
  const identity=()=>[1,0,0,1,0,0];
  let matrix=identity();
  const stack=[];
  function multiply([a,b,c,d,e,f]){
    const [A,B,C,D,E,F]=matrix;
    matrix=[A*a+C*b,B*a+D*b,A*c+C*d,B*c+D*d,A*e+C*f+E,B*e+D*f+F];
  }
  function mark(text,x,y){
    painted.push({text,x:matrix[0]*x+matrix[2]*y+matrix[4],
      y:matrix[1]*x+matrix[3]*y+matrix[5],det:matrix[0]*matrix[3]-matrix[1]*matrix[2]});
  }
  const ctx=new Proxy({},{
    get:(target,key)=>target[key]??({
      save:()=>stack.push(matrix.slice()),
      restore:()=>{assert.ok(stack.length,'canvas stack must balance');matrix=stack.pop();},
      translate:(x,y)=>multiply([1,0,0,1,x,y]),
      scale:(x,y)=>{transforms.push([x,y]);multiply([x,0,0,y,0,0]);},
      rotate:a=>multiply([Math.cos(a),Math.sin(a),-Math.sin(a),Math.cos(a),0,0]),
      measureText:text=>({width:String(text).length*20}),
      createLinearGradient:()=>({addColorStop:noop}),
      fillText:mark
    }[key]||noop)
  });
  function node(id){
    if(!nodes.has(id))nodes.set(id,{
      id,width:id==='game'?300:48,height:id==='game'?600:36,
      style:{setProperty:noop},dataset:{},addEventListener:noop,
      setAttribute:noop,getContext:()=>ctx
    });
    return nodes.get(id);
  }
  const document={
    getElementById:node,documentElement:node('root'),body:node('body'),
    hidden:false,dispatchEvent:noop,addEventListener:noop
  };
  const box={
    ArcadeMenu:{unlocked:()=>true},
    CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}},
    document,matchMedia:()=>({matches:calm}),
    localStorage:{removeItem:noop,getItem:()=>null},
    requestAnimationFrame:()=>1,cancelAnimationFrame:noop,
    clearTimeout:noop,setTimeout:noop,clearInterval:noop,setInterval:noop,
    addEventListener:noop,performance:{now:()=>0},console
  };
  box.window=box;
  vm.createContext(box);
  scripts.forEach(file=>vm.runInContext(read(file),box,{filename:file}));
  const run=code=>vm.runInContext(code,box);
  run("globalThis.cues=[];playBlockSfx=(kind)=>{cues.push(kind);return true;};hardReset();gameStarted=true;piece=mkPiece('T');piece.row=5");
  return {run,node,painted,transforms,matrix:()=>matrix.slice()};
}

const {run,node,painted,transforms,matrix}=boot();
run('blockFlip.nextIn=0;blockFlip.pieces=2;tickBlockFlip(0.1)');
assert.equal(run('blockFlip.phase'),'stable','new players get several pieces before the first flip');
run('blockFlip.pieces=3;tickBlockFlip(0.1)');
assert.equal(run('blockFlip.phase'),'warning');
assert.equal(run('blockFlip.target'),-1);
assert.equal(run('blockFlipScale()'),1,'warning does not move the world');
assert.equal(run("cues.at(-1)"),'flipWarn');
assert.equal(node('blockFlipStatus').textContent,'FLIP SOON');
assert.ok(run('canInput()'));
run('tickBlockFlip(BLOCK_FLIP_CONFIG.warning+0.1)');
assert.equal(run('blockFlip.phase'),'queued');
assert.ok(run('canInput()'),'the current piece remains playable after the warning');
const beforeCol=run('piece.col');
run('stepL()');
assert.equal(run('piece.col'),beforeCol-1);
run('hardDrop()');
assert.equal(run('blockFlip.phase'),'turning','a real piece lock begins the queued inversion');
assert.ok(run('blockFlipBusy()'));
assert.ok(run("cues.includes('flip')"));
assert.equal(run('blockMusic.scene'),'flip');
const nextPiece=run('piece');
const locked=run('JSON.stringify(playfield)');
const score=run('score');
const row=run('piece.row');
run('stepR();stepD();stepRot();hardDrop();tickGame()');
assert.equal(run('piece'),nextPiece);
assert.equal(run('piece.row'),row,'the next piece is frozen while the scene turns');
assert.equal(run('JSON.stringify(playfield)'),locked,'no collision data is moved during a flip');
assert.equal(run('score'),score);
assert.ok(run('blockFlipScale()<1'));

run('tickBlockFlip(BLOCK_FLIP_CONFIG.turn)');
assert.equal(run('blockFlip.phase'),'stable');
assert.equal(run('blockFlip.side'),-1);
assert.equal(run('blockFlipScale()'),-1);
assert.equal(node('blockRoomBackdrop').style.transform,'scaleY(-1)');
assert.equal(node('blockFlipStatus').textContent,'UPSIDE DOWN');
assert.equal(node('moveDownBtn').dataset.label,'↑ DROP');
assert.equal(node('hardDropBtn').dataset.label,'⇈ HARD DROP');
assert.ok(run('blockMusicProfile().inverted'));
assert.equal(run('blockMusicProfile().name'),'flip');
assert.equal(run('JSON.stringify(playfield)'),locked);
assert.ok(run('canInput()'));

run("piece=mkPiece('T');piece.row=4;piece.col=3;nextP=mkPiece('L');updateHud()");
assert.equal(run('previewInverted'),true,'preview reflects the next shape');
const screenCol=run('piece.col');
const logicalRow=run('piece.row');
run('stepL();stepD()');
assert.equal(run('piece.col'),screenCol-1,'left is still screen-left');
assert.equal(run('piece.row'),logicalRow+1,'drop still travels toward the logical stack, now at the ceiling');
const desired=run('JSON.stringify(rotate(piece.matrix,-1))');
run('stepRot()');
assert.equal(run('JSON.stringify(piece.matrix)'),desired,'clockwise screen rotation uses the reflected logical direction');
assert.ok(run('piece.matrix[piece.faceCell.r][piece.faceCell.c]'));
assert.ok(run('blockMotion.angle>0'));

run("piece=mkPiece('X2');piece.row=6;piece.col=3;clearPops();popEvent('go');updatePops(0.45)");
painted.length=0;transforms.length=0;
run('draw();drawPops()');
assert.ok(transforms.some(([x,y])=>x===1&&y===-1),'the board actually reflects on the canvas');
assert.ok(painted.some(p=>p.text==='2x'&&p.det>0),'multiplier text is counter-reflected and readable');
assert.ok(painted.some(p=>p.text==='G'&&p.det>0),'major popup text is drawn outside the world transform');
assert.deepEqual(matrix(),[1,0,0,1,0,0],'world transforms are restored after drawing');

run('blockFlip.nextIn=0;tickBlockFlip(0.01)');
assert.equal(run('blockFlip.target'),1);
assert.equal(node('blockFlipStatus').textContent,'FLIP BACK');
run('hardDrop()');
assert.equal(run('blockFlip.phase'),'warning','a quick lock retains the full warning');
assert.ok(run('blockFlip.held'));
assert.equal(run('canInput()'),false);
const heldRow=run('piece.row'),warning=run('blockFlip.warning');
run('pauseRun();loop(40000)');
assert.equal(run('blockFlip.warning'),warning,'pause freezes the warning');
assert.equal(run('piece.row'),heldRow);
run('resumeLoop();tickBlockFlip(BLOCK_FLIP_CONFIG.warning+0.1)');
assert.equal(run('blockFlip.phase'),'turning');
assert.equal(run('blockMusic.scene'),null,'returning upright restores the current room score');
run('tickBlockFlip(BLOCK_FLIP_CONFIG.turn+0.1)');
assert.equal(run('blockFlip.side'),1);
assert.equal(node('blockRoomBackdrop').style.transform,'');
assert.equal(node('blockFlipStatus').hidden,true);
assert.equal(node('moveDownBtn').dataset.label,'↓ DROP');

// Clearing a row must commit scoring and collapse before a pending turn.
run("hardReset();gameStarted=true;piece=mkPiece('O');piece.row=8;piece.col=4;for(let c=0;c<COLS;c++)if(c!==4&&c!==5)playfield[19][c]={name:'I',lockedColor:PIECE_COLORS.I,age:0};blockFlip.pieces=3;blockFlip.nextIn=0;tickBlockFlip(0.01);tickBlockFlip(BLOCK_FLIP_CONFIG.warning);hardDrop()");
assert.equal(run('isClearing'),true);
assert.equal(run('blockFlip.phase'),'queued');
assert.equal(run('blockFlip.held'),false);
assert.equal(run('linesTotal'),0);
run('commitClear()');
assert.equal(run('linesTotal'),1);
assert.equal(run('score'),100);
assert.equal(run('blockFlip.phase'),'turning');
assert.equal(run('isClearing'),false);
run('tickBlockFlip(BLOCK_FLIP_CONFIG.turn+0.1)');
assert.equal(run('blockFlip.side'),-1);

// Every alternative next-piece path is a legitimate boundary, too.
for(const name of ['X2','X3','BOMB']){
  run("hardReset();gameStarted=true;piece=mkPiece('"+name+"');piece.row=5;blockFlip.pieces=3;blockFlip.nextIn=0;tickBlockFlip(0.01);tickBlockFlip(BLOCK_FLIP_CONFIG.warning);hardDrop()");
  assert.equal(run('blockFlip.phase'),'turning',name+' advances at the same safe boundary');
  if(name==='X2')assert.equal(run('scoreMultiplier'),2);
  if(name==='X3')assert.equal(run('scoreMultiplier'),3);
}
run("hardReset();gameStarted=true;piece=mkPiece('BOMB');piece.row=5;playfield[19][0]={name:'T',lockedColor:PIECE_COLORS.T,age:0};blockFlip.pieces=3;blockFlip.nextIn=0;tickBlockFlip(0.01);tickBlockFlip(BLOCK_FLIP_CONFIG.warning);hardDrop()");
assert.equal(run('isClearing'),true,'the bomb clears the occupied row first');
assert.equal(run('blockFlip.phase'),'queued');
run('commitClear()');
assert.equal(run('blockFlip.phase'),'turning');
run('tickBlockFlip(BLOCK_FLIP_CONFIG.turn+0.1);triggerGameOver()');
assert.equal(run('blockFlip.phase'),'ended');
assert.equal(node('blockFlipStatus').hidden,true);
run('hardReset()');
assert.equal(run('blockFlip.side'),1);
assert.equal(run('blockFlip.pieces'),0);
assert.equal(run('blockFlipBusy()'),false);
assert.equal(node('blockRoomBackdrop').style.transform,'');

// The named flip room accelerates the same clock, without flipping on entry.
run("gameStarted=true;currentLevel=3;applyTheme(3);blockFlip.pieces=3;blockFlip.nextIn=40;tickBlockFlip(0.01)");
assert.ok(run('blockFlip.nextIn<=BLOCK_FLIP_CONFIG.houseFirst[1]'));
assert.equal(run('blockFlip.side'),1);
assert.ok(run('blockFlip.nextIn>0'),'entering the room gives the player time to orient');

// Reduced motion still delivers the gameplay state with an instant turn.
const calm=boot(true);
calm.run("blockFlip.pieces=3;blockFlip.nextIn=0;tickBlockFlip(0.01);tickBlockFlip(BLOCK_FLIP_CONFIG.warning);hardDrop()");
assert.equal(calm.run('blockFlip.side'),-1);
assert.equal(calm.run('blockFlip.phase'),'stable');
assert.equal(calm.run('blockFlipBusy()'),false);
assert.equal(calm.run('shakeFrames'),0);
assert.ok(calm.run('canInput()'));
assert.ok(read('sw.js').includes('js/blocks-flip.js'),'offline app includes the flip module');
console.log('Blocks pass 7: warning, piece boundaries, rotation, reflection, controls, scoring, popup readability, pause, return and reduced motion passed.');
