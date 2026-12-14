// Instrument the number of draw calls for an Auto-preset crowded landing.
// GAME_ROOT can point at the original ZIP contents for a matched comparison.
import {game} from './harness.mjs';
const {page,close}=await game({root:process.env.GAME_ROOT,freeze:true,seed:47});
try{
  const stats=await page.evaluate(()=>{
    GUIDE.end(); G.wantTut=false;deploy();G.intro=null;G.player.dropT=0;
    Math.random=mulberry32(47);
    G.zoom=VIEW_ZOOM;SCALE=BASE_SCALE*G.zoom;
    G.world.hour=12;envStart();G.aliens.length=0;G.maxAliens=100;
    const {x,y}=G.player;
    for(let i=0;i<96;i++){
      const a=spawnAlien(['skitter','hunter','spitter','brute'][i%4],x+(i%12-6)*58,y+Math.floor(i/12)*52-180,true,true);
      a.emerge=0;
    }
    buildAlienGrid();
    const proto=CanvasRenderingContext2D.prototype;
    const saved=proto.drawImage;
    let all=0,legs=0;
    const sheets=new Set(['tan','red','amb'].flatMap(k=>[pimg('buglegs-'+k),pimg('buglegs-'+k)?.mip]).filter(Boolean));
    proto.drawImage=function(im,...args){all++;if(sheets.has(im))legs++;return saved.call(this,im,...args);};
    const costs=[];
    for(let n=-15;n<30;n++) {
      G.t=4+n/60;for(const a of G.aliens){a.gait=n/9+a.x;a.ang=n*.024+a.y;}
      const t=performance.now();draw(1/60);ctx.getImageData(0,0,1,1);
      if(n>=0)costs.push(performance.now()-t);
      if(n===-1)all=legs=0;
    }
    proto.drawImage=saved;
    costs.sort((a,b)=>a-b);
    return {frames:costs.length,drawImage:all/costs.length,legSegments:legs/costs.length,median:costs[15],p95:costs[28]};
  });
  console.log(JSON.stringify(stats));
}finally{await close();}
