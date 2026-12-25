/* Render-only motion. The engine updates the grid immediately; these offsets
   settle toward the resulting positions on the fixed simulation clock. */
const BLOCKS_CALM=!!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
const blockMotion={piece:null,x:0,y:0,angle:0,lean:0,stretch:0};
const blockImpacts=new Map();
const blockSettles=new Map();
const dropTrails=[];
let blockClock=0;

function clearBlockMotion(){
  Object.assign(blockMotion,{piece:null,x:0,y:0,angle:0,lean:0,stretch:0});
  blockImpacts.clear();
  blockSettles.clear();
  dropTrails.length=0;
  blockClock=0;
}

function syncBlockMotion(p){
  if(blockMotion.piece!==p){
    Object.assign(blockMotion,{piece:p,x:0,y:0,angle:0,lean:0,stretch:0});
  }
  return blockMotion;
}

function animateBlockMove(p,dx,dy,soft=false){
  const m=syncBlockMotion(p);
  if(BLOCKS_CALM)return;
  m.x=Math.max(-CELL,Math.min(CELL,m.x-dx*CELL));
  m.y=Math.max(-CELL,Math.min(CELL,m.y-dy*CELL));
  if(dx) m.lean=dx*0.095;
  if(dy) m.stretch=soft?0.17:0.09;
}

function animateBlockRotate(p,dir=1){
  const m=syncBlockMotion(p);
  if(BLOCKS_CALM)return;
  // A quarter-turn of the previous square matrix maps exactly to the new one.
  m.angle=Math.max(-Math.PI,Math.min(Math.PI,m.angle-dir*Math.PI/2));
  m.stretch=-0.09;
}

function blockOccupied(p){
  const cells=[];
  p.matrix.forEach((row,r)=>row.forEach((value,c)=>{
    if(value)cells.push({r,c});
  }));
  return cells;
}

// One expressive face in each piece, rather than four competing faces.
function blockFaceCell(cells,p){
  const mid=(p.matrix.length-1)/2;
  const distance=xy=>(xy.r-mid)**2+(xy.c-mid)**2;
  return cells.reduce((best,cell)=>{
    return distance(cell)<distance(best)?cell:best;
  });
}

function animateHardDrop(p,from,to){
  if(BLOCKS_CALM||to<=from)return;
  const columns=new Map();
  for(const {r,c} of blockOccupied(p)){
    const band=columns.get(c);
    if(band){band.top=Math.min(band.top,r);band.bottom=Math.max(band.bottom,r);}
    else columns.set(c,{top:r,bottom:r});
  }
  for(const [c,band] of columns){
    dropTrails.push({
      x:(p.col+c)*CELL,y:Math.max(0,(from+band.top)*CELL),
      height:Math.max(0,(to+band.bottom+1)*CELL-Math.max(0,(from+band.top)*CELL)),
      color:pieceDisplayColor(p.name),t:0
    });
  }
  if(dropTrails.length>20)dropTrails.splice(0,dropTrails.length-20);
}

function animateBlockLock(p,cells,strength){
  if(BLOCKS_CALM)return;
  wakeBlockEyes(p);
  const own=new Set(cells.map(({r,c})=>playfield[p.row+r][p.col+c]));
  for(const {r,c} of cells){
    const row=p.row+r,col=p.col+c;
    const cell=playfield[row][col];
    blockImpacts.set(cell,{t:0,strength});
    for(const [dr,dc] of [[1,0],[0,-1],[0,1]]){
      const neighbor=playfield[row+dr]?.[col+dc];
      if(neighbor&&!own.has(neighbor))
        blockImpacts.set(neighbor,{t:0,strength:strength*0.35});
    }
    const touchesFloor=row===ROWS-1||!!playfield[row+1]?.[col];
    if(!p.matrix[r+1]?.[c]&&touchesFloor)spawnLockDust(col,row,pieceDisplayColor(p.name),strength);
  }
}

// Blocks near a landing open their eyes and stare at the newcomer.
function wakeBlockEyes(p){
  const row=p.row+(p.matrix.length-1)/2,col=p.col+(p.matrix[0].length-1)/2;
  for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){
    const cell=playfield[r][c];
    if(!cell?.face||Math.hypot(r-row,c-col)>3.6)continue;
    cell.wake=blockClock+0.7+(cell.seed??0.3)*0.7;
    cell.wakeAt={x:col-c,y:row-r};
  }
}

function settleOffset(cell){
  const motion=blockSettles.get(cell);
  if(!motion)return 0;
  const t=Math.min(1,motion.t/0.23);
  // Quick fall, tiny overshoot, and settle on the exact destination.
  const ease=1+2.25*(t-1)**3+1.25*(t-1)**2;
  return motion.offset*(1-ease);
}

function animateRowCollapse(rows){
  const cleared=new Set(rows);
  for(let r=0;r<ROWS;r++){
    const distance=rows.reduce((total,row)=>total+(row>r?1:0),0);
    for(const cell of playfield[r]){
      if(!cell)continue;
      if(cleared.has(r)){
        blockImpacts.delete(cell);
        blockSettles.delete(cell);
      }else if(distance&&!BLOCKS_CALM){
        blockSettles.set(cell,{t:0,offset:settleOffset(cell)-distance*CELL});
      }
    }
  }
}

function blockImpactPose(cell,clearing){
  const impact=blockImpacts.get(cell);
  const t=impact?impact.t/0.27:1;
  const wave=impact?impact.strength*Math.exp(-5*t)*Math.cos(t*Math.PI*3):0;
  let sx=1+0.17*wave,sy=1-0.26*wave,alpha=1;
  let y=settleOffset(cell)+(1-sy)*CELL*0.45;
  if(clearing){
    const progress=1-clearTick/BLOCK_CLEAR_FRAMES;
    alpha=Math.max(0.08,1-progress*0.85);
    if(!BLOCKS_CALM){
      sx*=1+0.12*Math.sin(progress*Math.PI);
      sy*=Math.max(0.12,1-progress*progress*0.9);
      y-=progress*5;
    }
  }
  return {sx,sy,y,alpha};
}

function tickBlockMotion(dt){
  blockClock+=dt;
  const m=syncBlockMotion(piece);
  m.x*=0.65;m.y*=0.62;m.angle*=0.69;m.lean*=0.71;m.stretch*=0.72;
  for(const key of ['x','y','angle','lean','stretch']){
    if(Math.abs(m[key])<0.001)m[key]=0;
  }
  for(const [cell,impact] of blockImpacts){
    impact.t+=dt;
    if(impact.t>=0.27)blockImpacts.delete(cell);
  }
  for(const [cell,motion] of blockSettles){
    motion.t+=dt;
    if(motion.t>=0.23)blockSettles.delete(cell);
  }
  for(let i=dropTrails.length-1;i>=0;i--){
    dropTrails[i].t+=dt;
    if(dropTrails[i].t>=0.16)dropTrails.splice(i,1);
  }
  tickParts();
}
