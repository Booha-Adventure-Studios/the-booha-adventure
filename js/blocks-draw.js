/* ── CANVAS SHAKE ── */
let shakeFrames=0, shakeMag=0, shakeX=0, shakeY=0;
function triggerShake(mag,frames){
  if(BLOCKS_CALM)return;
  shakeMag    = Math.max(shakeMag,    Math.min(mag,10));
  shakeFrames = Math.max(shakeFrames, Math.min(frames,20));
}
function tickShake(){
  if(shakeFrames<=0){ shakeX=shakeY=0; return; }
  shakeFrames--;
  const m = shakeMag*(shakeFrames/(shakeFrames+4));
  shakeX=(Math.random()-.5)*2*m; shakeY=(Math.random()-.5)*1.4*m;
  if(shakeFrames===0){ shakeMag=0; shakeX=shakeY=0; }
}

/* ── CANVAS FLASH ── */
let flashAlpha=0, flashColor='rgba(255,255,255,1)';
function triggerFlash(a,c){ if(BLOCKS_CALM)a=Math.min(a,0.08); flashAlpha=Math.max(flashAlpha,Math.min(a,1)); flashColor=c||'rgba(255,255,255,1)'; }

/* ── PARTICLES ── */
const parts=[];
const CLEAR_COLORS=[
  ['#67e8f9','#a7f3d0'],
  ['#c084fc','#f472b6','#7dd3fc'],
  ['#fb923c','#facc15','#f87171','#4ade80'],
  ['#fff','#ffd166','#ff7eb9','#7dd3fc','#c084fc','#4ade80','#f87171'],
];

const MAX_BLOCK_PARTICLES=240;
function addParticle(p){
  if(!BLOCKS_CALM&&parts.length<MAX_BLOCK_PARTICLES)parts.push(p);
}
function spawnLineClear(rows,n){
  if(BLOCKS_CALM)return;
  const colors=colorOverride==='silver'?['#fff','#e2e8f0','#94a3b8']:
    colorOverride==='gold'?['#fbbf24','#fde68a','#fff']:CLEAR_COLORS[Math.min(n,4)-1];
  const count=Math.min([0,32,45,55,64][Math.min(n,4)],Math.floor((MAX_BLOCK_PARTICLES-parts.length)/rows.length));
  rows.forEach(r=>{
    for(let i=0;i<count;i++){
      const col=i%COLS,cell=playfield[r][col];
      const color=cell&&i%3!==0?displayBlockColor(cell.name,cell.lockedColor):colors[i%colors.length];
      const ang=Math.random()*Math.PI*2,speed=(1.5+Math.random()*4)*(1+n*0.3);
      addParticle({
        x:(col+0.5)*CELL,y:(r+0.5)*CELL,vx:Math.cos(ang)*speed,vy:Math.sin(ang)*speed-1.8,
        life:1,decay:0.028+Math.random()*0.018,sz:2+Math.random()*(n+2),
        color,kind:i%3===0?'star':'sq',rot:Math.random()*Math.PI*2,
        spin:(Math.random()-0.5)*0.3,glow:n>=3&&i%8===0
      });
    }
  });
}

function spawnLockDust(col,row,color,strength){
  const count=Math.ceil(3+strength*3);
  for(let i=0;i<count;i++){
    const vx=(Math.random()-0.5)*4*strength;
    addParticle({
      x:(col+0.25+Math.random()*0.5)*CELL,y:(row+1)*CELL-2,
      vx,vy:-Math.random()*2*strength,life:1,decay:0.07,
      sz:1.4+Math.random()*2.4,color,kind:'ci',rot:0,spin:0,glow:false
    });
  }
}

function spawnBombExplosion(cx,cy){
  for(let i=0;i<80;i++){
    const ang=Math.random()*Math.PI*2,spd=3+Math.random()*9;
    addParticle({x:cx,y:cy,vx:Math.cos(ang)*spd,vy:Math.sin(ang)*spd-2,life:1,
      decay:0.014+Math.random()*0.016,sz:2+Math.random()*7,
      color:['#ff4444','#ff8800','#ffdd00','#fff'][i%4],
      kind:i%2?'sq':'ci',rot:Math.random()*Math.PI*2,spin:(Math.random()-0.5)*0.35,glow:i%5===0});
  }
}

function tickParts(){
  for(let i=parts.length-1;i>=0;i--){
    const p=parts[i];
    p.x+=p.vx;p.y+=p.vy;p.vy+=0.09;
    p.rot+=p.spin;p.life-=p.decay;
    if(p.life<=0)parts.splice(i,1);
  }
}

function drawParts(){
  for(let i=parts.length-1;i>=0;i--){
    const p=parts[i];
    ctx.save();
    ctx.globalAlpha=Math.max(0,p.life)*.88;
    ctx.fillStyle=p.color;
    if(p.glow){ ctx.shadowBlur=10; ctx.shadowColor=p.color; }
    if(p.kind==='sq'){
      ctx.translate(p.x,p.y); ctx.rotate(p.rot);
      ctx.fillRect(-p.sz/2,-p.sz/2,p.sz,p.sz);
    } else if(p.kind==='star'){
      ctx.translate(p.x,p.y); ctx.rotate(p.rot);
      const s=p.sz;
      ctx.beginPath();
      ctx.moveTo(0,-s*2); ctx.lineTo(s*.4,-s*.4);
      ctx.lineTo(s*2,0);  ctx.lineTo(s*.4,s*.4);
      ctx.lineTo(0,s*2);  ctx.lineTo(-s*.4,s*.4);
      ctx.lineTo(-s*2,0); ctx.lineTo(-s*.4,-s*.4);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(p.x,p.y,p.sz,0,Math.PI*2); ctx.fill();
    }
    ctx.restore();
  }
}

/* Four-line confetti shares the board clock and the particle budget. */
function tetrisCelebration(){
  for(let i=0;i<44;i++){
    addParticle({
      x:Math.random()*CW,y:-Math.random()*CH*0.25,
      vx:(Math.random()-0.5)*3,vy:1.5+Math.random()*3,
      life:1,decay:0.011+Math.random()*0.006,sz:3+Math.random()*5,
      color:CLEAR_COLORS[3][i%CLEAR_COLORS[3].length],kind:'sq',
      rot:Math.random()*Math.PI*2,spin:(Math.random()-0.5)*0.3,glow:false
    });
  }
}

function roundedTile(x,y,w,h,r,context=ctx){
  const radius=Math.min(r,w/2,h/2);
  context.beginPath();
  if(context.roundRect){
    context.roundRect(x,y,w,h,radius);
  }else{
    context.moveTo(x+radius,y);
    context.lineTo(x+w-radius,y);
    context.quadraticCurveTo(x+w,y,x+w,y+radius);
    context.lineTo(x+w,y+h-radius);
    context.quadraticCurveTo(x+w,y+h,x+w-radius,y+h);
    context.lineTo(x+radius,y+h);
    context.quadraticCurveTo(x,y+h,x,y+h-radius);
    context.lineTo(x,y+radius);
    context.quadraticCurveTo(x,y,x+radius,y);
    context.closePath();
  }
}

function paintTileShell(context,x,y,w,h,color){
  context.fillStyle=color;
  roundedTile(x,y,w,h,6,context);context.fill();
  context.strokeStyle='rgba(17,8,34,.72)';context.lineWidth=1.25;context.stroke();
  context.fillStyle='rgba(38,14,55,.22)';
  roundedTile(x+w*0.1,y+h*0.75,w*0.8,h*0.19,3,context);context.fill();
  context.fillStyle='rgba(255,255,255,.38)';
  roundedTile(x+w*0.14,y+h*0.12,w*0.58,h*0.13,2,context);context.fill();
  context.fillStyle='rgba(255,255,255,.2)';
  roundedTile(x+w*0.78,y+h*0.13,w*0.1,h*0.12,2,context);context.fill();
}

// Bake the tiny palette of candy shells once. A full board then needs one
// image draw per tile, while the animated faces remain independently drawn.
const tileSprites=new Map();
function tileSprite(color){
  if(tileSprites.has(color))return tileSprites.get(color);
  if(!document.createElement)return null;
  const sprite=document.createElement('canvas');
  sprite.width=CELL*2;sprite.height=CELL*2;
  const context=sprite.getContext('2d');
  if(!context)return null;
  context.scale(2,2);
  paintTileShell(context,1,1,CELL-2,CELL-2,color);
  tileSprites.set(color,sprite);
  return sprite;
}

function drawCell(x,y,color,alpha=1,sx=1,sy=1,age=0,face=null){
  const w=(CELL-2)*sx,h=(CELL-2)*sy;
  const cx=x+(CELL-w)/2,cy=y+(CELL-h)/2;
  const ageFactor=Math.max(0.76,1-age*0.035);
  ctx.save();
  ctx.globalAlpha=alpha*ageFactor;
  const sprite=tileSprite(color);
  if(sprite)ctx.drawImage(sprite,cx-sx,cy-sy,CELL*sx,CELL*sy);
  else paintTileShell(ctx,cx,cy,w,h,color);
  if(face&&h>13)drawBlockFace(cx,cy,w,h,face);
  ctx.restore();
}

// Booha's own eyes: black ovals with one white dot. Locked blocks sleep, and
// now and then one wakes, looks left and right, blinks and closes again.
function blockEyeState(face){
  if(BLOCKS_CALM)return {open:1,x:0,y:0};
  if(face.target){
    const d=Math.hypot(face.target.x,face.target.y)||1;
    const blink=(blockClock+face.seed*9)%3.1<0.1?0.08:1;
    return {open:blink*(face.wide?1.18:1),x:face.target.x/d,y:face.target.y/d};
  }
  const period=6+face.seed*6,t=(blockClock+face.seed*41)%period;
  if(t>=2.3)return {open:0,x:0,y:0};
  let open=Math.min(1,t/0.14,(2.3-t)/0.09);
  if(t>1.42&&t<1.54)open=0.08;
  const x=t<0.4?0:t<0.95?-1:t<1.6?1:0;
  return {open,x,y:t>1.75?-0.7:0};
}
function drawBlockFace(x,y,w,h,face){
  const eye=blockEyeState(face),odd=face.seed>0.5?-1:1;
  const cx=x+w*0.5,cy=y+h*0.51,gap=w*(0.19+face.seed*0.035);
  ctx.save();
  for(const side of [-1,1]){
    // One eye is always a little bigger than the other.
    const size=side===odd?1.1:0.88,rx=w*0.135*size,ry=h*0.215*size*eye.open;
    const ex=cx+side*gap;
    if(ry<h*0.03){
      ctx.strokeStyle='rgba(12,6,20,.5)';ctx.lineWidth=Math.max(1,w*0.05);ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(ex-rx*0.8,cy+h*0.03);ctx.lineTo(ex+rx*0.8,cy+h*0.03);ctx.stroke();
      continue;
    }
    ctx.fillStyle='#0b0610';
    ctx.beginPath();ctx.ellipse(ex,cy,rx,ry,0,0,Math.PI*2);ctx.fill();
    if(eye.open>0.35){
      ctx.fillStyle='#fff';
      ctx.beginPath();ctx.ellipse(ex+eye.x*rx*0.46,cy+eye.y*ry*0.5,rx*0.36,rx*0.36,0,0,Math.PI*2);ctx.fill();
    }
  }
  ctx.restore();
}

// Who is a locked block looking at? Panic: the falling piece. A landing close
// by: the block that landed. Otherwise nobody, and it goes back to sleep.
function blockEyeTarget(cell,r,c,danger){
  if(danger>=0.7||clearRows.includes(r))
    return {x:piece.col+1-c,y:Math.max(-2,piece.row)-r||-1};
  const guest=giantEyeTarget(cell,r,c)||partyEyeTarget();
  if(guest)return guest;
  if(cell.wake>blockClock)return cell.wakeAt;
  return null;
}

function drawHardDropTrails(){
  for(const trail of dropTrails){
    const fade=Math.max(0,1-trail.t/0.16);
    if(trail.height<=0)continue;
    ctx.save();
    ctx.globalAlpha=fade*0.36;
    const g=ctx.createLinearGradient(0,trail.y,0,trail.y+trail.height);
    g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(0.65,trail.color);g.addColorStop(1,'#fff');
    ctx.fillStyle=g;
    ctx.fillRect(trail.x+CELL*0.16,trail.y,CELL*0.68,trail.height);
    ctx.restore();
  }
}

function drawActivePiece(danger,beat=0){
  if(isClearing||blockFlipBusy())return;
  const m=syncBlockMotion(piece),cells=blockOccupied(piece);
  const cx=(piece.col+piece.matrix[0].length/2)*CELL;
  const cy=(piece.row+piece.matrix.length/2)*CELL;
  const faceCell=piece.faceCell||blockFaceCell(cells,piece);
  ctx.save();
  ctx.translate(cx+m.x,cy+m.y);
  ctx.rotate(m.angle+m.lean);
  const stretch=m.stretch+(BLOCKS_CALM?0:Math.sin(blockClock*6)*0.022+beat*0.035);
  ctx.scale(1-stretch*0.46,1+stretch);
  ctx.translate(-cx,-cy);
  for(const {r,c} of cells){
    const x=(piece.col+c)*CELL,y=(piece.row+r)*CELL;
    const face=r===faceCell.r&&c===faceCell.c&&piece.name!=='X2'&&piece.name!=='X3'
      ?{seed:piece.seed??0.3,wide:danger>=0.7,target:{x:m.lean*30,y:1}}:null;
    drawCell(x,y,pieceDisplayColor(piece.name),1,1,1,0,face);
    if(piece.special&&(piece.name==='BOMB'||(r===faceCell.r&&c===faceCell.c)))drawSpecialLabel(x,y,piece.name);
  }
  ctx.restore();
}

/* Draw special overlays on top of a cell.
   BOMB  = no text/emoji, just a pulsing red glow border.
   X2/X3 = strong glow + bright border + bold text label. */
function drawSpecialLabel(x,y,name){
  const s = CELL-1;
  const cx = x+(CELL-s)/2, cy = y+(CELL-s)/2;
  const t  = blockClock*1000;

  if(name==='BOMB'){
    /* Pulsing red glow border — no text */
    const pulse = BLOCKS_CALM?0.8:0.55+0.45*Math.sin(t/120);
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.shadowBlur  = 14;
    ctx.shadowColor = '#ff3b30';
    ctx.strokeStyle = '#ff6b60';
    ctx.lineWidth   = 2;
    ctx.beginPath();
    if(ctx.roundRect) ctx.roundRect(cx+1,cy+1,s-2,s-2,3);
    else ctx.rect(cx+1,cy+1,s-2,s-2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  /* X2 / X3 */
  const label = name==='X2' ? '2x' : '3x';
  const color = PIECE_COLORS[name]; // silver or gold
  const pulse = BLOCKS_CALM?0.8:0.8+0.2*Math.sin(t/180);

  ctx.save();
  /* Glow border */
  ctx.globalAlpha = pulse;
  ctx.shadowBlur  = 18;
  ctx.shadowColor = color;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth   = 1.5;
  ctx.beginPath();
  if(ctx.roundRect) ctx.roundRect(cx+1,cy+1,s-2,s-2,3);
  else ctx.rect(cx+1,cy+1,s-2,s-2);
  ctx.stroke();
  /* Label text */
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = name==='X2' ? '#1a1a2e' : '#1a1000';
  ctx.font = `bold ${Math.floor(CELL*.4)}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if(blockWorldReflected()){
    ctx.translate(0,2*y+CELL);
    ctx.scale(1,-1);
  }
  ctx.fillText(label, x+CELL/2, y+CELL/2+1);
  ctx.restore();
}

function draw(){
  ctx.save();
  // Paint a full, dark board first. The reflected world can then squash
  // through the middle without producing transparent or stale pixels.
  ctx.clearRect(0,0,CW,CH);
  ctx.fillStyle='#030610';ctx.fillRect(0,0,CW,CH);
  ctx.save();
  if(shakeFrames>0)ctx.translate(shakeX,shakeY);
  flipBlockWorld(ctx);
  ctx.translate(0,hiccupOffset());

  /* Board BG */
  ctx.fillStyle='#030610';ctx.fillRect(0,0,CW,CH);
  const beat=BLOCKS_CALM?0:blockMusicPulse();
  drawBlockRoomBackground(beat);
  drawGiantBooha();
  drawGhostParty();
  if(beat>0.015){
    ctx.fillStyle='rgba('+blockMusicTint()+','+beat*0.055+')';
    ctx.fillRect(0,0,CW,CH);
  }

  /* Grid — the playfield becomes warmer and more urgent as the stack rises. */
  const danger=Math.min(1,stackH()/20);
  const pulse=BLOCKS_CALM?0.5:0.5+0.5*Math.sin(blockClock*1000/180);
  ctx.strokeStyle=`rgba(${125+120*danger},${211-95*danger},${252-125*danger},${.025+danger*.09+pulse*danger*.025+beat*.025})`; ctx.lineWidth=.5;
  for(let c=1;c<COLS;c++){ctx.beginPath();ctx.moveTo(c*CELL,0);ctx.lineTo(c*CELL,CH);ctx.stroke();}
  for(let r=1;r<ROWS;r++){ctx.beginPath();ctx.moveTo(0,r*CELL);ctx.lineTo(CW,r*CELL);ctx.stroke();}

  /* ── BOOHA FEVER — fog + sparkle drift overlay ──────── */
  if(colorOverride){
    const fc   = colorOverride==='silver' ? 'rgba(220,230,242,' : 'rgba(246,196,83,';
    const t    = blockClock*1000;
    const fog  = BLOCKS_CALM?0.04:0.04+0.02*Math.sin(t/900);
    ctx.save();
    ctx.fillStyle = fc+fog+')';
    ctx.fillRect(0,0,CW,CH);
    /* Tiny sparkle drift — 3 random specks per frame */
    ctx.globalCompositeOperation='screen';
    for(let i=0;i<(BLOCKS_CALM?0:3);i++){
      const sx=Math.random()*CW, sy=Math.random()*CH;
      const sr=0.6+Math.random()*1.4;
      const sa=0.15+0.35*Math.random();
      ctx.globalAlpha=sa;
      ctx.fillStyle=colorOverride==='silver'?'#fff':'#ffd166';
      ctx.beginPath(); ctx.arc(sx,sy,sr,0,Math.PI*2); ctx.fill();
    }
    ctx.restore();
  }

  drawHardDropTrails();

  /* Locked cells follow their identities through impacts and row collapse. */
  const clearing=new Set(isClearing?clearRows:[]);
  for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){
    const cell=playfield[r][c];
    if(!cell||typeof cell!=='object')continue;
    const pose=blockImpactPose(cell,clearing.has(r));
    const face=cell.face&&cell.name!=='X2'&&cell.name!=='X3'
      ?{seed:cell.seed??0.3,wide:danger>=0.7||clearing.has(r),target:blockEyeTarget(cell,r,c,danger)}:null;
    drawCell(c*CELL,r*CELL+pose.y,displayBlockColor(cell.name,cell.lockedColor),
      pose.alpha,pose.sx,pose.sy,stackAge-cell.age,face);
  }

  /* Clearing shimmer */
  if(isClearing&&clearRows.length){
    const colors=CLEAR_COLORS[Math.min(clearN,4)-1];
    clearRows.forEach(r=>{
      ctx.save(); ctx.globalCompositeOperation='screen';
      ctx.globalAlpha=BLOCKS_CALM?0.22:0.35+0.25*Math.sin(blockClock*1000/35+r);
      const g=ctx.createLinearGradient(0,r*CELL,CW,r*CELL);
      g.addColorStop(0,'rgba(255,255,255,0)');
      g.addColorStop(.4,colors[0]);
      g.addColorStop(.65,colors[1]||colors[0]);
      g.addColorStop(1,'rgba(255,255,255,0)');
      ctx.fillStyle=g; ctx.fillRect(0,r*CELL,CW,CELL); ctx.restore();
    });
  }

  /* Ghost piece: brighter while Booha is on the board behind it */
  if(!isClearing&&!blockFlipBusy()){
    const gr=getGhost();
    if(gr!==piece.row) piece.matrix.forEach((row,r)=>row.forEach((v,c)=>{
      if(v){ ctx.save();ctx.globalAlpha=blockEvent.kind?.75:.27;ctx.strokeStyle=displayBlockColor(piece.name, PIECE_COLORS[piece.name]);ctx.lineWidth=1.5;ctx.strokeRect((piece.col+c)*CELL+1,(gr+r)*CELL+1,CELL-2,CELL-2);ctx.restore(); }
    }));
  }

  drawActivePiece(danger,beat);

  /* Particles */
  drawParts();
  ctx.restore(); // The world reflects; the flash and text remain screen-upright.

  /* Canvas flash */
  if(flashAlpha>0.005){
    ctx.save(); ctx.globalCompositeOperation='screen';
    ctx.globalAlpha=flashAlpha; ctx.fillStyle=flashColor;
    ctx.fillRect(0,0,CW,CH); ctx.restore();
    flashAlpha*=.40;
    if(flashAlpha<.005) flashAlpha=0;
  }

  ctx.restore();
}


// Small, centered preview uses the same palette and matrix as the board.
const nextPreview=document.getElementById('nextPreview');
const previewCtx=nextPreview.getContext('2d');
let previewName=null, previewColor=null, previewInverted=false;
function drawNextPreview(){
  const color=pieceDisplayColor(nextP.name),inverted=blockWorldInverted();
  if(previewName===nextP.name&&previewColor===color&&previewInverted===inverted)return;
  previewName=nextP.name;previewColor=color;previewInverted=inverted;
  const cells=[];
  nextP.matrix.forEach((row,y)=>row.forEach((value,x)=>{
    if(value) cells.push({x,y:inverted?nextP.matrix.length-1-y:y});
  }));
  const minX=Math.min(...cells.map(c=>c.x)), maxX=Math.max(...cells.map(c=>c.x));
  const minY=Math.min(...cells.map(c=>c.y)), maxY=Math.max(...cells.map(c=>c.y));
  const size=10;
  const left=(nextPreview.width-(maxX-minX+1)*size)/2;
  const top=(nextPreview.height-(maxY-minY+1)*size)/2;
  previewCtx.clearRect(0,0,nextPreview.width,nextPreview.height);
  cells.forEach(c=>{
    const x=left+(c.x-minX)*size,y=top+(c.y-minY)*size;
    previewCtx.fillStyle=color;
    if(previewCtx.roundRect){
      previewCtx.beginPath();previewCtx.roundRect(x,y,size-1,size-1,2);previewCtx.fill();
    }else previewCtx.fillRect(x,y,size-1,size-1);
    previewCtx.fillStyle='rgba(255,255,255,.42)';
    previewCtx.fillRect(x+2,y+1,4,1);
  });
}
