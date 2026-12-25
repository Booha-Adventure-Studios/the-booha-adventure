/* ── CANVAS SHAKE ── */
let shakeFrames=0, shakeMag=0, shakeX=0, shakeY=0;
function triggerShake(mag,frames){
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
function triggerFlash(a,c){ flashAlpha=Math.max(flashAlpha,Math.min(a,1)); flashColor=c||'rgba(255,255,255,1)'; }

/* ── PARTICLES ── */
const parts=[];
const CLEAR_COLORS=[
  ['#67e8f9','#a7f3d0'],
  ['#c084fc','#f472b6','#7dd3fc'],
  ['#fb923c','#facc15','#f87171','#4ade80'],
  ['#fff','#ffd166','#ff7eb9','#7dd3fc','#c084fc','#4ade80','#f87171'],
];

function spawnLineClear(rows, n){
  if(colorOverride){
    const sparkColor = colorOverride==='silver'
      ? ['#fff','#e2e8f0','#cbd5e1','#f8fafc','#94a3b8']
      : ['#fbbf24','#fde68a','#fff','#f59e0b','#fef3c7'];
    rows.forEach(r=>{
      for(let i=0;i<80;i++){
        const x=Math.random()*CW, y=r*CELL+Math.random()*CELL;
        const ang=-Math.PI/2+(Math.random()-.5)*Math.PI*.9;
        const spd=2+Math.random()*5;
        parts.push({x,y,vx:Math.cos(ang)*spd,vy:Math.sin(ang)*spd,life:1,decay:.018+Math.random()*.02,sz:.8+Math.random()*2.5,color:sparkColor[(Math.random()*sparkColor.length)|0],kind:Math.random()<.7?'star':'ci',rot:Math.random()*Math.PI*2,spin:(Math.random()-.5)*.4,glow:true});
      }
    });
    return;
  }
  const colors = CLEAR_COLORS[Math.min(n,4)-1];
  const countPerRow = [0,30,55,85,130][Math.min(n,4)];
  const speedMult   = [0,1.0,1.4,1.9,2.8][Math.min(n,4)];
  const sizeMult    = [0,1.0,1.3,1.7,2.4][Math.min(n,4)];
  const lifeMult    = [0,1.0,1.2,1.4,1.8][Math.min(n,4)];
  rows.forEach(r => {
    for(let i=0;i<countPerRow;i++){
      const x=Math.random()*CW, y=r*CELL+Math.random()*CELL;
      const ang=Math.random()*Math.PI*2;
      const spd=(1.8+Math.random()*5)*speedMult;
      const sz=(1.6+Math.random()*3.5)*sizeMult;
      let kind='ci';
      if(n===4) kind=Math.random()<.5?'sq':'ci';
      else if(n===3) kind=Math.random()<.35?'sq':'ci';
      parts.push({x,y,vx:Math.cos(ang)*spd,vy:Math.sin(ang)*spd-(n>2?2:0.5),life:1.0,decay:(0.018+Math.random()*.018)/lifeMult,sz,color:colors[(Math.random()*colors.length)|0],kind,rot:Math.random()*Math.PI*2,spin:(Math.random()-.5)*.25,glow:n===4});
    }
  });
}

function spawnLockDust(col,row){
  for(let i=0;i<8;i++){
    const a=(i/8)*Math.PI*2;
    parts.push({x:(col+.5)*CELL,y:(row+1)*CELL,vx:Math.cos(a)*.9,vy:Math.sin(a)*.9-.4,life:1,decay:.065,sz:1.4+Math.random()*2,color:lockColor(piece.name),kind:'ci',rot:0,spin:0,glow:false});
  }
}

function spawnBombExplosion(cx,cy){
  for(let i=0;i<80;i++){
    const ang=Math.random()*Math.PI*2;
    const spd=3+Math.random()*9;
    parts.push({x:cx,y:cy,vx:Math.cos(ang)*spd,vy:Math.sin(ang)*spd-2,life:1,decay:.014+Math.random()*.016,sz:2+Math.random()*7,color:['#ff4444','#ff8800','#ffdd00','#fff'][Math.floor(Math.random()*4)],kind:Math.random()<.5?'sq':'ci',rot:Math.random()*Math.PI*2,spin:(Math.random()-.5)*.35,glow:true});
  }
}

function drawParts(){
  for(let i=parts.length-1;i>=0;i--){
    const p=parts[i];
    p.x+=p.vx; p.y+=p.vy; p.vy+=.09;
    p.rot+=p.spin; p.life-=p.decay;
    if(p.life<=0){parts.splice(i,1);continue;}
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

/* ── LOCK SQUISH ── */
const lockAnims=[];
function spawnLockAnim(col,row,color){ lockAnims.push({col,row,t:1.0,color}); }

/* ── 4-LINE CELEBRATION ── */
function tetrisCelebration(){
  if(document.body.dataset.tc==='1')return;
  document.body.dataset.tc='1';
  playSFX(SFX.levelUp,.95);
  const cc=document.createElement('canvas');
  cc.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:9990;';
  const dpr=devicePixelRatio||1;
  cc.width=Math.ceil(innerWidth*dpr); cc.height=Math.ceil(innerHeight*dpr);
  cc.style.width=innerWidth+'px'; cc.style.height=innerHeight+'px';
  document.body.appendChild(cc);
  const cx=cc.getContext('2d'); cx.scale(dpr,dpr);
  const W=innerWidth,H=innerHeight;
  const conf=Array.from({length:70},()=>({
    x:Math.random()*W, y:-20-Math.random()*H*.35,
    vx:(Math.random()-.5)*9, vy:4+Math.random()*9,
    sz:5+Math.random()*11, rot:Math.random()*Math.PI*2, spin:(Math.random()-.5)*.32,
    color:['#ffd166','#c084fc','#7dd3fc','#ff7eb9','#4ade80','#f87171','#fb923c'][(Math.random()*7)|0],
  }));
  const start=performance.now(),dur=1800;
  (function frame(now){
    const t=now-start; cx.clearRect(0,0,W,H);
    conf.forEach(p=>{ p.x+=p.vx;p.y+=p.vy;p.vy+=.15;p.rot+=p.spin; cx.save();cx.translate(p.x,p.y);cx.rotate(p.rot);cx.fillStyle=p.color;cx.globalAlpha=Math.max(0,1-t/dur);cx.fillRect(-p.sz/2,-p.sz/2,p.sz,p.sz*.6);cx.restore(); });
    if(t<dur) requestAnimationFrame(frame); else{cc.remove();document.body.dataset.tc='0';}
  })(start);
}

function drawCell(x,y,color,alpha=1,sx=1,sy=1,age=0){
  const s=CELL-1;
  const cx=x+(CELL-s*sx)/2, cy=y+(CELL-s*sy)/2;
  const ageFactor=Math.max(0.45, 1-age*0.07);

  ctx.save();
  ctx.globalAlpha = alpha*ageFactor;
  ctx.fillStyle = color;

  ctx.beginPath(); // ✅ ADD THIS
  if (ctx.roundRect) ctx.roundRect(cx,cy,s*sx,s*sy,3);
  else ctx.rect(cx,cy,s*sx,s*sy);
  ctx.fill();

  ctx.fillStyle = `rgba(255,255,255,${0.14*ageFactor})`;
  ctx.fillRect(cx+2,cy+2,s*.28*sx,s*.28*sy);
  ctx.restore();
}

/* Draw special overlays on top of a cell.
   BOMB  = no text/emoji, just a pulsing red glow border.
   X2/X3 = strong glow + bright border + bold text label. */
function drawSpecialLabel(x,y,name){
  const s = CELL-1;
  const cx = x+(CELL-s)/2, cy = y+(CELL-s)/2;
  const t  = Date.now();

  if(name==='BOMB'){
    /* Pulsing red glow border — no text */
    const pulse = 0.55 + 0.45*Math.sin(t/120);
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
  const pulse = 0.8 + 0.2*Math.sin(t/180);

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
  ctx.fillText(label, x+CELL/2, y+CELL/2+1);
  ctx.restore();
}

function draw(){
  ctx.save();
  if(shakeFrames>0) ctx.translate(shakeX,shakeY);
  ctx.clearRect(-20,-20,CW+40,CH+40);

  /* Board BG */
  ctx.fillStyle='#030610'; ctx.fillRect(0,0,CW,CH);

  /* Grid — the playfield becomes warmer and more urgent as the stack rises. */
  const danger=Math.min(1,stackH()/20);
  const pulse=.5+.5*Math.sin(Date.now()/180);
  ctx.strokeStyle=`rgba(${125+120*danger},${211-95*danger},${252-125*danger},${.025+danger*.09+pulse*danger*.025})`; ctx.lineWidth=.5;
  for(let c=1;c<COLS;c++){ctx.beginPath();ctx.moveTo(c*CELL,0);ctx.lineTo(c*CELL,CH);ctx.stroke();}
  for(let r=1;r<ROWS;r++){ctx.beginPath();ctx.moveTo(0,r*CELL);ctx.lineTo(CW,r*CELL);ctx.stroke();}

  /* ── BOOHA FEVER — fog + sparkle drift overlay ──────── */
  if(colorOverride){
    const fc   = colorOverride==='silver' ? 'rgba(220,230,242,' : 'rgba(246,196,83,';
    const t    = Date.now();
    const fog  = 0.04 + 0.02*Math.sin(t/900);
    ctx.save();
    ctx.fillStyle = fc+fog+')';
    ctx.fillRect(0,0,CW,CH);
    /* Tiny sparkle drift — 3 random specks per frame */
    ctx.globalCompositeOperation='screen';
    for(let i=0;i<3;i++){
      const sx=Math.random()*CW, sy=Math.random()*CH;
      const sr=0.6+Math.random()*1.4;
      const sa=0.15+0.35*Math.random();
      ctx.globalAlpha=sa;
      ctx.fillStyle=colorOverride==='silver'?'#fff':'#ffd166';
      ctx.beginPath(); ctx.arc(sx,sy,sr,0,Math.PI*2); ctx.fill();
    }
    ctx.restore();
  }

  /* Locked cells */
  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){
    const cell=playfield[r][c];
    if(cell && typeof cell === 'object'){
      const age=stackAge-cell.age;
      drawCell(c*CELL, r*CELL, displayBlockColor(cell.name, cell.lockedColor), 1, 1, 1, age);
    }
  }

  /* Clearing shimmer */
  if(isClearing&&clearRows.length){
    const colors=CLEAR_COLORS[Math.min(clearN,4)-1];
    clearRows.forEach(r=>{
      ctx.save(); ctx.globalCompositeOperation='screen';
      ctx.globalAlpha=.5+.4*Math.sin(Date.now()/35+r);
      const g=ctx.createLinearGradient(0,r*CELL,CW,r*CELL);
      g.addColorStop(0,'rgba(255,255,255,0)');
      g.addColorStop(.4,colors[0]);
      g.addColorStop(.65,colors[1]||colors[0]);
      g.addColorStop(1,'rgba(255,255,255,0)');
      ctx.fillStyle=g; ctx.fillRect(0,r*CELL,CW,CELL); ctx.restore();
    });
  }

  /* Ghost piece */
  if(!isClearing){
    const gr=getGhost();
    if(gr!==piece.row) piece.matrix.forEach((row,r)=>row.forEach((v,c)=>{
      if(v){ ctx.save();ctx.globalAlpha=.16;ctx.strokeStyle=displayBlockColor(piece.name, PIECE_COLORS[piece.name]);ctx.lineWidth=1.5;ctx.strokeRect((piece.col+c)*CELL+1,(gr+r)*CELL+1,CELL-2,CELL-2);ctx.restore(); }
    }));
  }

  /* Lock squish anims */
  for(let i=lockAnims.length-1;i>=0;i--){
    const la=lockAnims[i]; la.t-=.1;
    if(la.t<=0){lockAnims.splice(i,1);continue;}
    const bump=Math.sin((1-la.t)*Math.PI)*.28;
    drawCell(la.col*CELL,la.row*CELL,la.color,la.t*.4,1+bump*.6,1-bump*.4,0);
  }

  /* Active piece */
  piece.matrix.forEach((row,r)=>row.forEach((v,c)=>{
    if(v){
      const px=(piece.col+c)*CELL, py=(piece.row+r)*CELL;
      drawCell(px,py,displayBlockColor(piece.name, PIECE_COLORS[piece.name]),1,1,1,0);
      if(piece.special && v){
        /* BOMB pulses on every cell; X2/X3 label only on top row */
        if(piece.name==='BOMB' || r===0) drawSpecialLabel(px,py,piece.name);
      }
    }
  }));

  /* Particles */
  drawParts();
  drawCallouts();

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
let previewName=null, previewColor=null;
function drawNextPreview(){
  const color=pieceDisplayColor(nextP.name);
  if(previewName===nextP.name&&previewColor===color) return;
  previewName=nextP.name; previewColor=color;
  const cells=[];
  nextP.matrix.forEach((row,y)=>row.forEach((value,x)=>{
    if(value) cells.push({x,y});
  }));
  const minX=Math.min(...cells.map(c=>c.x)), maxX=Math.max(...cells.map(c=>c.x));
  const minY=Math.min(...cells.map(c=>c.y)), maxY=Math.max(...cells.map(c=>c.y));
  const size=10;
  const left=(nextPreview.width-(maxX-minX+1)*size)/2;
  const top=(nextPreview.height-(maxY-minY+1)*size)/2;
  previewCtx.clearRect(0,0,nextPreview.width,nextPreview.height);
  previewCtx.fillStyle=color;
  cells.forEach(c=>previewCtx.fillRect(left+(c.x-minX)*size,top+(c.y-minY)*size,size-1,size-1));
}
