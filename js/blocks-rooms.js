/* The scenery, palette and room music advance with the existing level system.
   Only the current/transition rooms and the next room hold decoded images. */
const BLOCK_ROOMS=[
  {id:'factory',en:'BLOCK FACTORY',jp:'ブロックこうじょう',pop:'FACTORY!',popColor:'blue',
    c0:'#55d6d9',c1:'#c078ff',music:'normal',ambient:'sparks',glow:'#ffb65c'},
  {id:'mushroom',en:'MUSHROOM BASEMENT',jp:'きのこちかしつ',pop:'MUSHROOMS!',popColor:'mint',
    c0:'#55e0b7',c1:'#e651b0',music:'jelly',ambient:'spores',glow:'#9bffd8'},
  {id:'upside-down',en:'UPSIDE-DOWN HOUSE',jp:'さかさまのいえ',pop:'UPSIDE DOWN!',popColor:'lilac',
    c0:'#a5b5ff',c1:'#d496f5',music:'flip',ambient:'dust',glow:'#dbb9ff'},
  {id:'golden-toilet',en:'GOLDEN TOILET',jp:'きんのトイレ',pop:'GOLDEN TOILET!',popColor:'gold',
    c0:'#ffd474',c1:'#e26a78',music:'gold',ambient:'glints',glow:'#ffdf9e',focus:0.94},
  {id:'ghost-kitchen',en:'GHOST KITCHEN',jp:'おばけキッチン',pop:'GHOST KITCHEN!',popColor:'pink',
    c0:'#f6a264',c1:'#6edbca',music:'silver',ambient:'steam',glow:'#b7efe1'},
  {id:'booha-brain',en:"BOOHA'S BRAIN",jp:'ブーハーのあたま',pop:"BOOHA'S BRAIN!",popColor:'lilac',
    c0:'#ec78ed',c1:'#62d5ff',music:'fast',ambient:'synapses',glow:'#79efff'}
].map(room=>({...room,art:BASE+'rooms/'+room.id+'.webp'}));

const BLOCK_ROOM_FADE=0.82;
const ROOM_CALM=!!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
const roomView={room:BLOCK_ROOMS[0],art:null,outgoing:null,fade:1,front:0,images:new Map()};
const roomBackdropLayers=[
  document.getElementById('blockRoomLayerA'),document.getElementById('blockRoomLayerB')
];

function blockRoomForLevel(level){
  const i=(Math.max(1,Math.floor(Number(level)||1))-1)%BLOCK_ROOMS.length;
  return BLOCK_ROOMS[i];
}
function currentBlockRoom(){return roomView.room;}
function nextBlockRoom(room=roomView.room){
  return BLOCK_ROOMS[(BLOCK_ROOMS.indexOf(room)+1)%BLOCK_ROOMS.length];
}

function roomLayer(index,entry,opacity){
  const layer=roomBackdropLayers[index];
  if(!layer)return;
  layer.style.backgroundImage=entry?'url("'+entry.room.art+'")':'none';
  layer.style.backgroundPosition=entry?((entry.room.focus??0.5)*100)+'% center':'center';
  layer.style.opacity=String(opacity);
}
function roomLayerOpacity(index,opacity){
  const layer=roomBackdropLayers[index];
  if(layer)layer.style.opacity=String(opacity);
}
function roomFadeEase(){const t=roomView.fade;return t*t*(3-2*t);}

function trimBlockRoomImages(){
  const keep=new Set([roomView.room.id,nextBlockRoom().id,roomView.art?.room.id,roomView.outgoing?.room.id]);
  for(const key of roomView.images.keys())if(!keep.has(key))roomView.images.delete(key);
}

function finishBlockRoomFade(){
  roomView.fade=1;
  roomView.outgoing=null;
  roomLayer(roomView.front,roomView.art,1);
  roomLayer(1-roomView.front,null,0);
  trimBlockRoomImages();
}

function activateBlockRoomArt(entry){
  if(roomView.art===entry)return;
  if(roomView.fade<1)finishBlockRoomFade();
  const hasRun=typeof gameStarted!=='undefined'&&gameStarted;
  if(ROOM_CALM||(!roomView.art&&!hasRun)){
    roomView.art=entry;
    finishBlockRoomFade();
    return;
  }
  roomView.outgoing=roomView.art;
  roomView.art=entry;
  roomView.front=1-roomView.front;
  roomView.fade=0;
  roomLayer(roomView.front,entry,0);
  roomLayer(1-roomView.front,roomView.outgoing,1);
  trimBlockRoomImages();
}

function loadBlockRoomArt(room,retry=false){
  const cached=roomView.images.get(room.id);
  if(cached&&(cached.status!=='error'||!retry))return cached;
  if(typeof window.Image!=='function')return null;
  const img=new window.Image();
  const entry={room,img,status:'loading'};
  roomView.images.set(room.id,entry);
  img.decoding='async';
  const completed=()=>{
    if(roomView.images.get(room.id)!==entry||entry.status!=='loading')return;
    entry.status=img.naturalWidth>0?'ready':'error';
    if(roomView.room===room)activateBlockRoomArt(entry.status==='ready'?entry:null);
    trimBlockRoomImages();
  };
  img.onload=completed;
  img.onerror=()=>{
    if(roomView.images.get(room.id)!==entry||entry.status!=='loading')return;
    entry.status='error';
    if(roomView.room===room)activateBlockRoomArt(null);
    trimBlockRoomImages();
  };
  img.src=room.art;
  if(img.complete&&img.naturalWidth>0)completed();
  return entry;
}

function applyTheme(lvl,announce=false){
  const room=blockRoomForLevel(lvl),changed=roomView.room!==room;
  roomView.room=room;
  document.documentElement.style.setProperty('--c0',room.c0);
  document.documentElement.style.setProperty('--c1',room.c1);
  const label=document.getElementById('roomName');
  if(label){
    label.textContent=room.en;
    label.setAttribute?.('aria-label',room.en+' / '+room.jp);
    label.title=room.jp;
  }
  const entry=loadBlockRoomArt(room,true);
  if(entry?.status==='ready')activateBlockRoomArt(entry);
  else if(!entry||entry.status==='error')activateBlockRoomArt(null);
  loadBlockRoomArt(nextBlockRoom());
  trimBlockRoomImages();
  if(announce&&changed)popEvent('room',room);
  return changed;
}

function updateBlockRoom(dt){
  if(roomView.fade>=1)return;
  roomView.fade=Math.min(1,roomView.fade+dt/BLOCK_ROOM_FADE);
  const a=roomFadeEase();
  roomLayerOpacity(roomView.front,a);
  roomLayerOpacity(1-roomView.front,1-a);
  if(roomView.fade>=1)finishBlockRoomFade();
}

function drawRoomPhoto(entry,opacity){
  if(!entry||entry.status!=='ready'||opacity<=0)return;
  const img=entry.img,w=img.naturalWidth,h=img.naturalHeight;
  if(!w||!h)return;
  const scale=Math.max(CW/w,CH/h),sw=CW/scale,sh=CH/scale;
  ctx.save();
  try{
    ctx.globalAlpha=opacity;
    ctx.drawImage(img,(w-sw)*(entry.room.focus??0.5),(h-sh)/2,sw,sh,0,0,CW,CH);
  }catch(_){}
  finally{ctx.restore();}
}

function drawBlockRoomBackground(beat){
  const fade=roomFadeEase();
  // A dark, translucent board treatment preserves the brilliant tile colors
  // and the ghost outline against the photographs.
  drawRoomPhoto(roomView.outgoing,0.52*(1-fade));
  drawRoomPhoto(roomView.art,0.52*fade);
  if(ROOM_CALM)return;
  drawBlockRoomAmbient(beat);
}

// Small, edge-confined light and atmospheric details live behind the grid.
// The photos themselves are never distorted or given character faces.
function drawBlockRoomAmbient(beat=0){
  const room=roomView.room,t=blockClock;
  ctx.save();
  ctx.strokeStyle=room.glow;
  ctx.fillStyle=room.glow;
  ctx.lineWidth=1;
  for(let i=0;i<10;i++){
    const side=i%2,phase=(t*(0.065+(i%3)*0.025)+i*0.173)%1;
    const edge=9+(i%5)*6+Math.sin(t*0.8+i)*3;
    const x=side?CW-edge:edge;
    const y=room.ambient==='dust'?phase*CH:(1-phase)*CH;
    const alpha=(0.035+beat*0.07)*Math.sin(phase*Math.PI);
    ctx.globalAlpha=alpha;
    if(room.ambient==='sparks'){
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(side?-4:4),y-8);ctx.stroke();
    }else if(room.ambient==='glints'){
      const r=2+beat*3;
      ctx.beginPath();ctx.moveTo(x-r,y);ctx.lineTo(x+r,y);ctx.moveTo(x,y-r);ctx.lineTo(x,y+r);ctx.stroke();
    }else if(room.ambient==='steam'){
      ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+5,y-8,x,y-17);ctx.stroke();
    }else if(room.ambient==='synapses'){
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(side?-8:8),y-4);ctx.lineTo(x+(side?-12:12),y-14);ctx.stroke();
    }else{
      ctx.beginPath();ctx.arc(x,y,room.ambient==='spores'?2.2:1.2,0,Math.PI*2);ctx.fill();
    }
  }
  ctx.restore();
}
