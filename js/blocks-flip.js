/* Upside Down: gravity stays in the logical grid (rows always increase).
   The scene is reflected vertically at a piece boundary. Left/right keep
   their screen direction, and the player gets a warning before every turn. */
const BLOCK_FLIP_CONFIG={
  first:[18,24],upright:[24,34],inverted:[12,17],
  houseFirst:[5,8],houseUpright:[8,13],houseInverted:[10,15],
  warning:1.4,turn:0.62,minPieces:3
};
const blockFlip={
  side:1,target:1,phase:'stable',progress:1,warning:0,nextIn:BLOCK_FLIP_CONFIG.first[0],
  held:false,pieces:0,room:null
};
const flipStatusNode=document.getElementById('blockFlipStatus');
const flipBackdropNode=document.getElementById('blockRoomBackdrop');
const flipDropNode=document.getElementById('moveDownBtn');
const flipHardDropNode=document.getElementById('hardDropBtn');

function flipSeconds(range){return range[0]+Math.random()*(range[1]-range[0]);}
function blockWorldInverted(){return blockFlip.side<0;}
function blockFlipBusy(){return blockFlip.held||blockFlip.phase==='turning';}
function blockFlipScale(){
  const f=blockFlip;
  if(f.phase!=='turning')return f.side;
  const scale=f.side*Math.cos(Math.PI*f.progress);
  return Math.abs(scale)<0.018?(scale<0?-0.018:0.018):scale;
}
function blockWorldReflected(){return blockFlipScale()<0;}

function flipBlockWorld(context){
  const scale=blockFlipScale();
  if(scale===1)return;
  context.translate(0,CH/2);
  context.scale(1,scale);
  context.translate(0,-CH/2);
}

function updateFlipBackdrop(){
  if(flipBackdropNode){
    const scale=blockFlipScale();
    flipBackdropNode.style.transform=scale===1?'':'scaleY('+scale+')';
  }
}

function updateFlipHud(){
  const f=blockFlip,inverted=blockWorldInverted();
  let text='',jp='';
  if(f.phase==='warning'||f.phase==='queued'){
    text=f.target<0?'FLIP SOON':'FLIP BACK';
    jp=f.target<0?'もうすぐ さかさま！':'もうすぐ もとにもどるよ！';
  }else if(f.phase==='turning'){
    text='TURNING';
    jp='ひっくりかえりちゅう';
  }else if(f.phase==='stable'&&inverted){
    text='UPSIDE DOWN';
    jp='さかさま！';
  }
  if(flipStatusNode){
    flipStatusNode.hidden=!text;
    flipStatusNode.textContent=text;
    flipStatusNode.title=jp;
    flipStatusNode.setAttribute?.('aria-label',text?text+' / '+jp:'');
    flipStatusNode.dataset.state=f.phase==='stable'?'inverted':f.phase;
    flipStatusNode.parentElement?.classList.toggle('flip-active',!!text);
  }
  if(flipDropNode){
    flipDropNode.dataset.label=inverted?'↑ DROP':'↓ DROP';
    flipDropNode.setAttribute?.('aria-label',inverted?'Soft drop upwards / うえに おとす':'Soft drop / ソフトドロップ');
  }
  if(flipHardDropNode){
    flipHardDropNode.dataset.label=inverted?'⇈ HARD DROP':'⇊ HARD DROP';
    flipHardDropNode.setAttribute?.('aria-label',inverted?'Hard drop upwards / うえに ハードドロップ':'Hard drop / ハードドロップ');
  }
}

function resetBlockFlip(){
  Object.assign(blockFlip,{
    side:1,target:1,phase:'stable',progress:1,warning:0,
    nextIn:flipSeconds(BLOCK_FLIP_CONFIG.first),held:false,pieces:0,room:null
  });
  setBlockMusicScene(null);
  updateFlipBackdrop();
  updateFlipHud();
}

function blockFlipWarn(){
  const f=blockFlip;
  if(f.phase!=='stable')return;
  f.target=-f.side;
  f.phase='warning';
  f.warning=BLOCK_FLIP_CONFIG.warning;
  popEvent(f.target<0?'flip':'flipBack');
  playBlockSfx('flipWarn');
  updateFlipHud();
}

function finishBlockTurn(){
  const f=blockFlip;
  f.side=f.target;
  f.phase='stable';
  f.progress=1;
  f.warning=0;
  f.held=false;
  const house=currentBlockRoom().id==='upside-down';
  const range=f.side<0?(house?BLOCK_FLIP_CONFIG.houseInverted:BLOCK_FLIP_CONFIG.inverted):
    (house?BLOCK_FLIP_CONFIG.houseUpright:BLOCK_FLIP_CONFIG.upright);
  f.nextIn=flipSeconds(range);
  frameCounter=0;
  updateFlipBackdrop();
  updateFlipHud();
}

function beginBlockTurn(){
  const f=blockFlip;
  if(!f.held||f.phase==='turning')return;
  f.phase='turning';
  f.progress=0;
  frameCounter=0;
  setBlockMusicScene(f.target<0?'flip':null);
  playBlockSfx('flip');
  triggerShake(6,12);
  triggerFlash(0.22,'rgba(196,148,255,.7)');
  updateFlipHud();
  if(BLOCKS_CALM)finishBlockTurn();
}

// Called from every real next-piece path, including bombs, fever blocks and
// committed clears. A pending turn is never applied to a mid-fall piece.
function onBlockPieceBoundary(){
  const f=blockFlip;
  f.pieces++;
  if(f.phase!=='warning'&&f.phase!=='queued')return;
  f.held=true;
  frameCounter=0;
  releaseControls();
  if(f.phase==='queued')beginBlockTurn();
}

function tickBlockFlip(dt){
  const f=blockFlip;
  if(f.phase==='ended')return;
  const room=currentBlockRoom().id;
  if(f.room!==room){
    f.room=room;
    if(room==='upside-down'&&f.phase==='stable'&&f.side>0)
      f.nextIn=Math.min(f.nextIn,flipSeconds(BLOCK_FLIP_CONFIG.houseFirst));
  }
  if(f.phase==='turning'){
    f.progress=Math.min(1,f.progress+dt/BLOCK_FLIP_CONFIG.turn);
    if(f.progress>=1)finishBlockTurn();
    else updateFlipBackdrop();
    return;
  }
  if(f.phase==='warning'){
    f.warning=Math.max(0,f.warning-dt);
    if(f.warning<=0){
      f.phase='queued';
      updateFlipHud();
      if(f.held)beginBlockTurn();
    }
    return;
  }
  if(f.phase!=='stable')return;
  f.nextIn=Math.max(0,f.nextIn-dt);
  if(f.nextIn===0&&f.pieces>=BLOCK_FLIP_CONFIG.minPieces&&!isClearing&&!blockEvent.kind)blockFlipWarn();
}

function endBlockFlip(){
  const f=blockFlip;
  f.phase='ended';
  f.target=f.side;
  f.progress=1;
  f.warning=0;
  f.held=false;
  updateFlipBackdrop();
  updateFlipHud();
}
