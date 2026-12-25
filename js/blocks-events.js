/* Booha interruptions: short, odd moments between the player's own events.
   One at a time, never during a flip, a clear or PANIC. They are pictures and
   sound only: the grid, gravity, scoring and input never change. */
const BLOCK_EVENT_FIRST=20,BLOCK_EVENT_GAP=[26,42];
const GIANT_SECONDS=5.2,GIANT_LEAVE=0.55,HICCUP_SECONDS=1.5,HICCUP_SECOND=0.95;
const blockEvent={kind:null,t:0,nextIn:BLOCK_EVENT_FIRST,last:null,repeats:0,hics:0};

// His picture loads a few seconds before the first visit, not at page start.
let giantArt=null;
function loadGiantArt(){
  if(giantArt||typeof window.Image!=='function')return;
  giantArt=new window.Image();
  giantArt.decoding='async';
  giantArt.src='assets/img/booha_ghost.webp';
}

Object.assign(BLOCK_SOUNDS,{
  // A slow, low "hmmm?" as he comes up behind the board.
  giant:{gap:1,rank:4,duck:[1.2,0.45],play({tone}){
    tone({f:62,via:98,to:70,dur:1.5,vol:0.2,type:'triangle',attack:0.4});
    tone({f:124,via:199,to:139,dur:1.4,vol:0.08,type:'sine',attack:0.4,at:0.08});
  }},
  hiccup:{gap:0.1,rank:4,play({tone,hiss,count}){
    const lift=count===2?1.3:1;
    tone({f:230*lift,to:900*lift,dur:0.085,vol:0.19,type:'triangle',attack:0.002});
    hiss({f:2200,dur:0.02,vol:0.06,attack:0.001});
    tone({f:120,to:58,dur:0.13,vol:0.17,type:'sine',at:0.17,attack:0.002});
  }}
});

function resetBlockEvents(){
  Object.assign(blockEvent,{kind:null,t:0,nextIn:BLOCK_EVENT_FIRST,last:null,repeats:0,hics:0});
}
function startBlockEvent(kind){
  const e=blockEvent;
  if(e.kind||BLOCKS_CALM||dangerOn||!canInput()||blockFlip.phase!=='stable')return false;
  e.repeats=kind===e.last?e.repeats+1:1;
  Object.assign(e,{kind,t:0,last:kind,hics:0});
  if(kind==='giant'){
    loadGiantArt();
    playBlockSfx('giant');
    setBlockMusicScene('boo',GIANT_SECONDS-GIANT_LEAVE);
  }
  return true;
}
function endBlockEvent(){
  const [from,to]=BLOCK_EVENT_GAP;
  blockEvent.kind=null;
  blockEvent.nextIn=from+Math.random()*(to-from);
}
function pickBlockEvent(){
  const e=blockEvent,other=e.last==='giant'?'hiccup':'giant';
  return e.last&&e.repeats<2&&Math.random()<0.3?e.last:other;
}

function tickBlockEvents(dt){
  const e=blockEvent;
  if(!e.kind){
    e.nextIn=Math.max(0,e.nextIn-dt);
    if(e.nextIn<12)loadGiantArt();
    if(e.nextIn===0&&!popState.active)startBlockEvent(pickBlockEvent());
    return;
  }
  e.t+=dt;
  if(e.kind==='hiccup'){
    // The second one comes just when it seems to be over.
    const due=e.t>=HICCUP_SECOND?2:1;
    if(e.hics<due){
      e.hics=due;
      playBlockSfx('hiccup',{count:due});
      wakeAllBlockEyes(1.1);
    }
  }else if(dangerOn&&e.t<GIANT_SECONDS-GIANT_LEAVE){
    // The player needs the board now, so he ducks away.
    e.t=GIANT_SECONDS-GIANT_LEAVE;
    blockMusic.booUntil=null;
  }
  if(e.t>=(e.kind==='giant'?GIANT_SECONDS:HICCUP_SECONDS))endBlockEvent();
}

function wakeAllBlockEyes(seconds){
  for(const row of playfield)for(const cell of row){
    if(cell?.face){cell.wake=blockClock+seconds;cell.wakeAt={x:0,y:-1};}
  }
}
// Where every block looks while he is behind them; each notices in its own time.
function giantEyeTarget(cell,r,c){
  if(blockEvent.kind!=='giant'||blockEvent.t<0.7+(cell.seed??0.3)*0.9)return null;
  return {x:4.5-c,y:7-r};
}

function hiccupOffset(){
  if(blockEvent.kind!=='hiccup')return 0;
  const t=blockEvent.t>=HICCUP_SECOND?blockEvent.t-HICCUP_SECOND:blockEvent.t;
  return t<0.17?-26*Math.sin(t/0.17*Math.PI):7*Math.sin((t-0.17)*34)*Math.exp(-(t-0.17)*11);
}

/* He rises behind the grid and his pupils follow the falling piece. */
function drawGiantBooha(){
  if(blockEvent.kind!=='giant'||!giantArt?.naturalWidth)return;
  const t=blockEvent.t,ease=u=>{u=Math.max(0,Math.min(1,u));return u*u*(3-2*u);};
  const up=ease(t/1.3)*(1-ease((t-GIANT_SECONDS+GIANT_LEAVE)/GIANT_LEAVE));
  const size=CW*1.75,x=CW/2-size*0.463,y=CH+size*0.02-up*CH*0.9+Math.sin(t*1.7)*4;
  const px=(piece.col+1)*CELL,py=(piece.row+1)*CELL;
  const blink=(t>2.5&&t<2.62)||(t>2.75&&t<2.85);
  ctx.save();
  // Faint enough that gold blocks and the landing outline stay clear.
  ctx.globalAlpha=0.46;
  ctx.drawImage(giantArt,x,y,size,size);
  ctx.globalAlpha=1;
  for(const [ex,ey] of [[0.381,0.356],[0.546,0.358]]){
    const cx=x+ex*size,cy=y+ey*size,rx=size*0.058,ry=size*0.081;
    if(blink){ctx.fillStyle='#80610f';ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,0,0,Math.PI*2);ctx.fill();}
    ctx.fillStyle='#0b0508';
    ctx.beginPath();ctx.ellipse(cx,cy,rx,blink?ry*0.08:ry,0,0,Math.PI*2);ctx.fill();
    if(blink)continue;
    const d=Math.hypot(px-cx,py-cy)||1,far=Math.min(1,d/60);
    ctx.fillStyle='#fff';ctx.beginPath();
    ctx.arc(cx+(px-cx)/d*rx*0.5*far,cy+(py-cy)/d*ry*0.55*far,rx*0.36,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
}
