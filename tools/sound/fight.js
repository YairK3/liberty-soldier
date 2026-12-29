// A fixed heavy fight for record.mjs: 100 bugs, two sentries, a mortar, grenades, barrages, your gun. Reports time in AU.play / AU.update, nodes, voices by family, level per bus.
const p=G.player, spot={x:p.x,y:p.y}; AUTOQ=0;
const R=window.__report={ms:0,plays:0,max:0,upd:0,updN:0,nodes:0};
for(const k of Object.getOwnPropertyNames(BaseAudioContext.prototype)) if(k.startsWith('create')&&k!=='createBuffer'){const f=BaseAudioContext.prototype[k];BaseAudioContext.prototype[k]=function(...a){R.nodes++;return f.apply(this,a);};}
const pl=AU.play, up=AU.update; AU.play=(...a)=>{const t=performance.now();const r=pl(...a);const d=performance.now()-t;R.ms+=d;R.plays++;R.max=Math.max(R.max,d);return r;};
AU.update=(...a)=>{const t=performance.now();const r=up(...a);R.upd+=performance.now()-t;R.updN++;return r;};
let on=true; const T0=performance.now(); const el=()=>(performance.now()-T0)/1000;
G.turrets.push({type:'sentry',x:p.x+120,y:p.y-60,ang:0,ammo:999,maxAmmo:999,life:99,maxLife:99,fireT:1,target:null,retarget:0,losT:0,ringT:3,warned:false});
G.turrets.push({type:'sentry',x:p.x-140,y:p.y+50,ang:0,ammo:999,maxAmmo:999,life:99,maxLife:99,fireT:1,target:null,retarget:0,losT:0,ringT:3,warned:false});
G.turrets.push({type:'mortar',x:p.x-40,y:p.y-150,ang:0,ammo:99,maxAmmo:99,life:99,maxLife:99,fireT:1,target:null,retarget:0,losT:0,ringT:3,warned:false});
const ty=['skitter','skitter','skitter','skitter','hunter','hunter','spitter','spitter','brute','charger','spewer'];let ti=0,gren=3,bar=5,stk=9;
const st=setInterval(()=>{ if(!on||G.state!=='play') return; p.hp=1e9; p.weapons[0].ammo=Math.max(p.weapons[0].ammo||0,p.weapons[0].mag||0,5); if(p.weapons[0].mags!=null)p.weapons[0].mags=5;
 let n=G.aliens.length; for(let i=0;n+i<100&&i<8;i++){const a=Math.random()*6.28,d=380+Math.random()*700;spawnAlien(ty[ti++%ty.length],p.x+Math.cos(a)*d,p.y+Math.sin(a)*d,true);}
 const t=el(); mouse.sx=VW/2+Math.cos(t*.9)*220; mouse.sy=VH/2+Math.sin(t*.9)*220; mouse.down=(t%5)<3.6;
 if(t>gren){gren+=4;p.nades=4;throwGrenade();}
 if(t>bar){bar+=12;AU.play('barrage');for(let i=0;i<14;i++){const a=Math.random()*6.28,d=250+Math.random()*900;setTimeout(()=>{explode(p.x+Math.cos(a)*d,p.y+Math.sin(a)*d,110,300,true);},900+i*420);}}
 if(t>stk){stk+=8;AU.play('jet',1);setTimeout(()=>explode(p.x+300,p.y,150,500,true),700);}
},50);

if(AU.mix){R.fams={};AU.mix.onStart(o=>R.fams[o.fam]=(R.fams[o.fam]||0)+1);R.stats=AU.mix.stats;R.gr=0;R.place={};setInterval(()=>{R.gr=Math.min(R.gr,Math.round(AU.mix.limiter.reduction*10)/10);R.grs=(R.grs||0)+AU.mix.limiter.reduction;R.grn=(R.grn||0)+1;R.place[AU.mix.where]=1;},100);}
if(AU.mix&&AU.mix.buses){R.bus={};const an={};for(const b in AU.mix.buses){const a=AU.ctx.createAnalyser();a.fftSize=2048;AU.mix.buses[b].connect(a);an[b]=[a,0,0];}const mu=AU.ctx.createAnalyser();mu.fftSize=2048;AU.kit.music.connect(mu);an.music=[mu,0,0];const v=AU.ctx.createAnalyser();v.fftSize=2048;AU.mix.tone.connect(v);an.verb=[v,0,0];const buf=new Float32Array(2048);setInterval(()=>{for(const b in an){an[b][0].getFloatTimeDomainData(buf);let s=0;for(const x of buf)s+=x*x;an[b][1]+=s/2048;an[b][2]++;R.bus[b]=Math.round(100*Math.log10(an[b][1]/an[b][2]))/10;}},90);}
