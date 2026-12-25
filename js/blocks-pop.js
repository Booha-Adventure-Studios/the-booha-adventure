/* Booha Blocks: existing callouts, to be expanded in Pass 2. */
const callouts=[];
function spawnCallout(title, subtitle, color){
  callouts.push({title,subtitle,color,x:CW/2,y:CH*.47,life:1,vy:-.55,scale:.72});
}

function drawCallouts(){
  for(let i=callouts.length-1;i>=0;i--){
    const c=callouts[i];
    c.y+=c.vy; c.vy*=.985; c.life-=.024; c.scale+=(1.08-c.scale)*.16;
    if(c.life<=0){callouts.splice(i,1);continue;}
    ctx.save();
    ctx.globalAlpha=Math.min(1,c.life*1.8);
    ctx.translate(c.x,c.y); ctx.scale(c.scale,c.scale);
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.font='900 28px Cinzel, serif'; ctx.fillStyle=c.color;
    ctx.shadowBlur=18; ctx.shadowColor=c.color; ctx.fillText(c.title,0,0);
    ctx.shadowBlur=0; ctx.font='700 11px "Noto Sans JP", sans-serif';
    ctx.fillStyle='rgba(255,255,255,.82)'; ctx.fillText(c.subtitle,0,20);
    ctx.restore();
  }
}
