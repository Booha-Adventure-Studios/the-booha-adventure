// Pass 6: exercise the exact page scripts, including asynchronous photo loading.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const page=read('booha_blocks.html');
const scripts=[...page.matchAll(/src="\.\/(js\/blocks-[^"]+\.js)"/g)].map(m=>m[1]);
const noop=()=>{};

function boot(calm=false){
  const nodes=new Map(),requests=[],painted=[],css=new Map();
  const ctx=new Proxy({globalAlpha:1},{
    get:(o,k)=>o[k]??({
      measureText:text=>({width:String(text).length*20}),
      createLinearGradient:()=>({addColorStop:noop}),
      drawImage:(img,...args)=>painted.push({src:img.src,args,alpha:ctx.globalAlpha})
    }[k]||noop)
  });
  function node(id){
    if(!nodes.has(id))nodes.set(id,{
      id,width:id==='game'?300:48,height:id==='game'?600:36,
      style:{setProperty:(key,value)=>css.set(key,value)},dataset:{},
      addEventListener:noop,setAttribute:noop,getContext:()=>ctx
    });
    return nodes.get(id);
  }
  class Image {
    constructor(){this.complete=false;this.naturalWidth=0;this.naturalHeight=0;}
    set src(value){this.url=value;requests.push(this);}
    get src(){return this.url;}
    load(){
      this.complete=true;this.naturalWidth=768;this.naturalHeight=1152;
      this.onload?.();
    }
    fail(){this.complete=true;this.onerror?.();}
  }
  const document={
    getElementById:node,documentElement:node('root'),body:node('body'),
    hidden:false,addEventListener:noop,dispatchEvent:noop
  };
  const box={
    Image,document,matchMedia:()=>({matches:calm}),
    localStorage:{removeItem:noop,getItem:()=>null},
    requestAnimationFrame:()=>1,cancelAnimationFrame:noop,
    clearTimeout:noop,setTimeout:noop,clearInterval:noop,setInterval:noop,
    addEventListener:noop,performance:{now:()=>0},console
  };
  box.window=box;
  vm.createContext(box);
  scripts.forEach(file=>vm.runInContext(read(file),box,{filename:file}));
  return {
    run:code=>vm.runInContext(code,box),node,requests,painted,css,
    latest:id=>[...requests].reverse().find(img=>img.src.endsWith('/'+id+'.webp'))
  };
}

const {run,node,requests,painted,css,latest}=boot();
assert.equal(run('BLOCK_ROOMS.length'),6);
assert.equal(run('blockRoomForLevel(7).id'),'factory','the rooms cycle with the original scoring rules');
assert.deepEqual(requests.map(img=>img.src),['assets/blocks/rooms/factory.webp','assets/blocks/rooms/mushroom.webp'],
  'only the current and next photo are requested on entry');
latest('factory').load();
latest('mushroom').load();
assert.equal(run('roomView.art.room.id'),'factory');
assert.equal(node('blockRoomLayerA').style.opacity,'1');
assert.equal(node('roomName').textContent,'BLOCK FACTORY');
assert.equal(css.get('--c0'),'#55d6d9');

run("hardReset();gameStarted=true;linesTotal=8;clearRows=[18,19];commitClear()");
assert.equal(run('currentLevel'),2,'existing ten-line progression advances the room');
assert.equal(run('currentBlockRoom().id'),'mushroom');
assert.equal(run('blockMusicProfile().name'),'jelly','new room defines its existing music mood');
assert.equal(node('roomName').textContent,'MUSHROOM BASEMENT');
assert.equal(run('roomView.outgoing.room.id'),'factory');
assert.equal(run('roomView.art.room.id'),'mushroom');
assert.equal(run('roomView.fade'),0);
assert.equal(run('popState.active.en'),'DOUBLE!','line clear gets to speak before the room reveal');
assert.ok(run("popState.waiting.some(p=>p.kind==='room'&&p.en==='MUSHROOMS!')"));
assert.ok(latest('upside-down'),'the next room is requested on approach');
assert.equal(run('roomView.images.size'),3,'outgoing image is retained only for the crossfade');

run('updateBlockRoom(0.3)');
const front=run('roomView.front'),fade=run('roomView.fade');
assert.ok(fade>0&&fade<1);
const names=['blockRoomLayerA','blockRoomLayerB'];
const a=Number(node(names[front]).style.opacity),b=Number(node(names[1-front]).style.opacity);
assert.ok(Math.abs(a+b-1)<1e-9,'two photo layers crossfade');
painted.length=0;
run('drawBlockRoomBackground(0.5)');
assert.equal(painted.length,2,'both layers are visible behind the grid during the transition');
assert.ok(painted.reduce((sum,picture)=>sum+picture.alpha,0)<=0.521,'board artwork stays dimmer than the foreground');
assert.ok(painted.every(p=>p.args[6]===300&&p.args[7]===600),'photo covers the logical board');
run('pauseRun();loop(12345)');
assert.equal(run('roomView.fade'),fade,'pause freezes room crossfade');
run('resumeLoop();updateBlockRoom(1)');
assert.equal(run('roomView.outgoing'),null);
assert.equal(run('roomView.images.size'),2,'the former photo is released after the fade');
assert.equal(node(names[1-front]).style.backgroundImage,'none');

const stale=latest('upside-down');
run('currentLevel=4;applyTheme(4,true)');
assert.equal(node('roomName').textContent,'GOLDEN TOILET');
assert.equal(run('blockMusicProfile().name'),'gold');
assert.equal(run('roomView.art.room.id'),'mushroom','a loading picture does not blank the board');
stale.load();
assert.equal(run('roomView.art.room.id'),'mushroom','a previously discarded load cannot switch into the wrong room');
latest('golden-toilet').fail();
run('updateBlockRoom(1)');
assert.equal(run('roomView.art'),null,'a failed photo falls back to the room palette');
assert.equal(run('canInput()'),true,'missing artwork does not stop gameplay');
run('applyTheme(4)');
latest('golden-toilet').load();
run('updateBlockRoom(1)');
assert.equal(run('roomView.art.room.id'),'golden-toilet','later room entry retries a failed photo');

run('currentLevel=6;applyTheme(6)');
assert.equal(run('blockMusicProfile().name'),'fast');
assert.ok(latest('factory'),'final room preloads the cycle back to the factory');
run("setColorOverride('silver')");
assert.equal(run('blockMusicProfile().name'),'silver','fever still overrides the room score');
run("playfield[6][0]={name:'O',lockedColor:PIECE_COLORS.O,age:0};updateDanger()");
assert.equal(run('blockMusicProfile().name'),'danger','danger remains the highest normal gameplay priority');

const reduced=boot(true);
reduced.latest('factory').load();
reduced.latest('mushroom').load();
reduced.run('gameStarted=true;currentLevel=2;applyTheme(2)');
assert.equal(reduced.run('roomView.fade'),1);
assert.equal(reduced.run('roomView.outgoing'),null);
assert.equal(reduced.run('roomView.art.room.id'),'mushroom','reduced motion switches the photo immediately');

const sw=read('sw.js');
const coreAssets=sw.match(/const CORE_ASSETS = \[(.*?)\];/s)[1];
const assetPrefixes=sw.match(/const ASSET_PREFIXES = \[(.*?)\];/s)[1];
assert.ok(assetPrefixes.includes('${BASE}/assets/')&&sw.includes('cacheFirst(request, ASSET_CACHE)'),'requested room photos use the runtime asset cache');
for(const id of ['factory','mushroom','upside-down','golden-toilet','ghost-kitchen','booha-brain']){
  const relative='assets/blocks/rooms/'+id+'.webp';
  assert.ok(fs.existsSync(path.join(root,relative)),relative);
  assert.ok(!coreAssets.includes(relative),relative+' must load on demand within the install budget');
}
console.log('Blocks pass 6: six rooms, real level progression, room music, photo loading, crossfades, cached-image limits, fallback and reduced motion passed.');
