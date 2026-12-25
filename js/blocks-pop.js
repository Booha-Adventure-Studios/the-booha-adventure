/* Booha Blocks: one bilingual arcade popup at a time, plus the combo HUD.
   Time is advanced by the game's fixed simulation step. */
const POP_FONT='"Booha Pop","Booha Pop JP",system-ui,sans-serif';
const POP_JP='"Booha Pop JP","Noto Sans JP",system-ui,sans-serif';
const POP_COLORS={
  gold:['#fff8bb','#ffb32d'],
  mint:['#effff3','#44e4a1'],
  pink:['#fff0fa','#ff5eb8'],
  red:['#fff1ad','#ff475a'],
  lilac:['#f8efff','#ad8aff'],
  blue:['#effaff','#50c6ff'],
  silver:['#ffffff','#a8c4dc']
};
const POP_CALM=!!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
const POP_LAND=0.19, POP_LEAVE=0.25;
const POP_EVENTS={
  go:{en:'GO!',jp:'スタート！',color:'mint',enter:'swoop',rank:1,size:64,hold:0.45},
  clear:{en:'CLEAR!',jp:'クリア！',color:'blue',enter:'ripple',rank:1,size:39,hold:0.23,gap:0.03,sound:false},
  double:{en:'DOUBLE!',jp:'ダブル！',color:'lilac',enter:'ripple',rank:2,size:47,hold:0.32,gap:0.03,sound:false},
  triple:{en:'TRIPLE!',jp:'トリプル！',color:'pink',enter:'ripple',rank:3,size:51,hold:0.42,gap:0.03,sound:false},
  four:{en:'BOOHA!',jp:'ブーハー！',color:'gold',enter:'swell',rank:5,size:63,hold:0.55,gap:0.03,sound:false},
  bomb:{en:'KABOOM!',jp:'ドカーン！',color:'red',enter:'drop',rank:4,size:55,hold:0.48},
  silver:{en:'SILVER!',jp:'シルバー！',color:'silver',enter:'drop',rank:4,size:51,hold:0.48},
  gold:{en:'GOLD!',jp:'ゴールド！',color:'gold',enter:'drop',rank:4,size:60,hold:0.48},
  level:{en:'LEVEL',jp:'レベルアップ！',color:'mint',enter:'swoop',rank:3,size:52,hold:0.4,wait:true},
  room:{color:'lilac',enter:'swoop',rank:4,size:48,hold:0.62,wait:true},
  danger:{en:'PANIC!',jp:'あぶない！',color:'red',enter:'spin',rank:4,size:52,hold:0.45,wait:true},
  flip:{en:'FLIP!',jp:'ひっくりかえるよ！',color:'lilac',enter:'spin',rank:6,size:60,hold:0.6},
  flipBack:{en:'FLIP BACK!',jp:'もとにもどるよ！',color:'mint',enter:'spin',rank:6,size:51,hold:0.6},
  boo:{en:'BOO!',jp:'ばあっ！',color:'pink',enter:'swell',rank:4,size:70,hold:0.5},
  over:{en:'GAME OVER',jp:'ゲームオーバー',color:'red',enter:'drop',rank:6,size:48,hold:0.3,sound:false},
  best:{en:'NEW BEST!',jp:'ベストスコア！',color:'gold',enter:'swell',rank:6,size:52,hold:0.4,sound:false}
};
const popState={active:null,waiting:[],combo:0,comboPulse:0};
const comboBadge=document.getElementById('comboBadge');

if(document.fonts?.load){
  document.fonts.load('40px "Booha Pop"','BOOHA! DOUBLE! LEVEL 10').catch(()=>{});
  document.fonts.load('24px "Booha Pop JP"','ブーハー！スタート！クリア！').catch(()=>{});
}

function clampPop(n,min=0,max=1){return Math.max(min,Math.min(max,n));}
function popEase(t){return 1+2.70158*(t-1)**3+1.70158*(t-1)**2;}

function clearPops(){
  popState.active=null;
  popState.waiting.length=0;
  popState.combo=0;
  popState.comboPulse=0;
  comboBadge.hidden=true;
  comboBadge.parentElement?.classList.remove('combo-active');
  comboBadge.style.transform='';
}

function startPop(p){popState.active=p;}
function popEvent(kind,value){
  const preset=POP_EVENTS[kind];
  if(!preset||(kind==='room'&&!value))return;
  const event=kind==='room'?{...preset,en:value.pop,jp:value.jp,color:value.popColor}:preset;
  const en=kind==='level'?'LEVEL '+value:event.en;
  const letters=Array.from(en);
  const gap=event.gap??(kind==='over'||kind==='best'?0.034:0.045);
  const p={...event,kind,en,letters,gap,t:0,landed:0,thumped:false};
  p.complete=(letters.length-1)*gap+POP_LAND;
  p.duration=p.complete+event.hold+POP_LEAVE;
  const active=popState.active;
  if(!active){startPop(p);return;}
  if(p.rank>active.rank&&kind!=='level'&&kind!=='room'){
    if(active.wait) queuePop(active);
    startPop(p);
  }else queuePop(p);
}
function cancelPendingPop(kind){
  popState.waiting=popState.waiting.filter(p=>p.kind!==kind);
}
function queuePop(p){
  const waiting=popState.waiting;
  const existing=waiting.findIndex(item=>item.kind===p.kind);
  const fresh={...p,t:0,landed:0,thumped:false,waited:0};
  if(existing>=0) waiting.splice(existing,1);
  waiting.push(fresh);
  waiting.sort((a,b)=>b.rank-a.rank);
  if(waiting.length>2) waiting.length=2;
}

function updatePops(dt){
  for(const queued of popState.waiting) queued.waited+=dt;
  popState.waiting=popState.waiting.filter(queued=>queued.waited<(queued.wait?2.5:1.2));
  const p=popState.active;
  if(p){
    p.t+=dt;
    while(p.landed<p.letters.length&&p.t>=p.landed*p.gap+POP_LAND*0.7){
      if(p.sound!==false&&p.letters[p.landed]!==' ') playPopupSound('letter',p.landed);
      p.landed++;
    }
    if(!p.thumped&&p.t>=p.complete){
      p.thumped=true;
      if(p.sound!==false) playPopupSound('word');
    }
    if(p.t>=p.duration){
      popState.active=null;
      if(popState.waiting.length) startPop(popState.waiting.shift());
    }
  }
  popState.comboPulse=Math.max(0,popState.comboPulse-dt*4);
  const pulse=POP_CALM?0:popState.comboPulse;
  if(popState.combo>=2) comboBadge.style.transform='scale('+(1+pulse*0.22)+') rotate('+(pulse*(popState.combo%2?4:-4))+'deg)';
}

function setComboPop(count){
  if(count===popState.combo)return;
  if(count>popState.combo&&count>=2) popState.comboPulse=1;
  else popState.comboPulse=0;
  popState.combo=count;
  comboBadge.hidden=count<2;
  comboBadge.parentElement?.classList.toggle('combo-active',count>=2);
  if(count<2){comboBadge.style.transform='';return;}
  comboBadge.textContent='×'+count+' COMBO';
  comboBadge.dataset.tier=count>=10?'4':count>=7?'3':count>=5?'2':count>=3?'1':'0';
}

function popText(text,x,y,size,face,font=POP_FONT){
  ctx.font=size+'px '+font;
  ctx.lineJoin='round';
  ctx.lineWidth=size*0.22;
  ctx.strokeStyle='#16091f';
  ctx.strokeText(text,x,y+size*0.065);
  ctx.lineWidth=size*0.13;
  ctx.strokeStyle='#341744';
  ctx.strokeText(text,x,y);
  ctx.fillStyle=face;
  ctx.fillText(text,x,y);
}

function drawPops(){
  const p=popState.active;
  if(!p||p.t<=0)return;
  const size=p.size, jpSize=16, colors=POP_COLORS[p.color];
  ctx.save();
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
  ctx.font=size+'px '+POP_FONT;
  const widths=p.letters.map(c=>ctx.measureText(c).width);
  const total=widths.reduce((n,w)=>n+w,0);
  ctx.font=jpSize+'px '+POP_JP;
  const fit=Math.min(1,(CW-22)/Math.max(total+size*0.3,ctx.measureText(p.jp).width+jpSize*0.3));
  // Keep the message above the usual bottom stack; text stays upright when the world flips.
  ctx.translate(CW/2,CH*(0.5-0.13*blockFlipScale()));
  ctx.scale(fit,fit);
  if(!POP_CALM) ctx.rotate(-0.035);
  const gone=clampPop((p.t-p.duration+POP_LEAVE)/POP_LEAVE);
  const placed=[];
  let x=-total/2;
  for(let i=0;i<p.letters.length;i++){
    const c=p.letters[i], cx=x+widths[i]/2;
    x+=widths[i];
    const u=clampPop((p.t-i*p.gap)/POP_LAND);
    if(!u||c===' ')continue;
    let s=1,dy=0,turn=0,dx=0;
    if(!POP_CALM){
      s=popEase(u);
      if(p.enter==='drop'){s=1+1.3*(1-u);dy=-size*1.35*(1-u*u);}
      if(p.enter==='swoop'){dy=(1-popEase(u))*size;turn=(1-u)*0.7;}
      if(p.enter==='spin'){turn=(1-u)*Math.PI;}
      if(p.enter==='swell')s*=1+0.22*Math.sin(u*Math.PI);
      if(u>=1){
        const w=p.t-i*p.gap-POP_LAND;
        dy+=Math.sin(w*15-i*0.65)*size*(p.enter==='ripple'?0.11:0.045)*Math.exp(-w*3);
      }
      dx=gone*gone*size*(i%2?0.65:-0.65);
      dy-=gone*gone*size*(0.55+i%3*0.35);
      turn+=gone*(i%2?0.8:-0.8);
      s*=1-gone*0.75;
    }
    placed.push({c,x:cx+dx,y:dy,s:Math.max(0.01,s),turn,a:clampPop(u*5)*(1-gone)});
  }
  const face=ctx.createLinearGradient(0,-size*0.42,0,size*0.38);
  face.addColorStop(0.24,colors[0]);face.addColorStop(0.82,colors[1]);
  // Paint all outlines first so adjacent bouncing letters never cover each other's faces.
  ctx.font=size+'px '+POP_FONT;
  for(let layer=0;layer<3;layer++){
    ctx.lineWidth=size*(layer===0?0.25:0.17);
    ctx.strokeStyle=layer===0?'#16091f':'#341744';
    ctx.fillStyle=face;
    for(const l of placed){
      ctx.save();ctx.globalAlpha=l.a;
      ctx.translate(l.x,l.y+(layer===0?size*0.085:0));
      ctx.rotate(l.turn);ctx.scale(l.s,l.s);
      if(layer<2)ctx.strokeText(l.c,0,0);else ctx.fillText(l.c,0,0);
      ctx.restore();
    }
  }
  const jpIn=clampPop((p.t-p.complete+0.04)/0.16);
  if(jpIn>0){
    ctx.save();
    ctx.globalAlpha=jpIn*(1-gone);
    ctx.translate(0,size*0.61+jpSize*0.5);
    const scale=POP_CALM?1:popEase(jpIn);
    ctx.scale(scale,scale);
    popText(p.jp,0,0,jpSize,'#fff',POP_JP);
    ctx.restore();
  }
  ctx.restore();
}
