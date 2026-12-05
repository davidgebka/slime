// ascii: body (o/@), tubes (#), walls, food; plus tube stats
const {Sim}=require(__dirname + '/../sim.js');
const {SCENARIOS,applyScenario}=require(__dirname + '/../scenarios.js');
const id=process.argv[2], W=+(process.env.GW||389), H=+(process.env.GH||287), N=+(process.env.N||4000), E=+(process.env.E||2000);
const s=new Sim(W,H); applyScenario(s,SCENARIOS.find(x=>x.id===id),+(process.env.SEED||1));
if(process.env.BIG){ s.setModel('plasmodium'); s.clearSlime(); let r=7; const rnd=()=>{r=(r*16807)%2147483647;return r/2147483647;}; s.forDisc(W/2,H/2,+process.env.BIG,(x,y)=>{ if(rnd()<0.6) s.addAgent(x+rnd(),y+rnd(),rnd()*6.28); }); }
for(const kv of process.argv.slice(3)){const [k,v]=kv.split('=');s.p[k]=+v;}
const sx=4, sy=8;
for(let k=1;k<=N;k++){ s.step(); if(k%E===0){
  let tc=0, tmax=0; for(let i=0;i<s.tube.length;i++){ if(s.tube[i]>0.2) tc++; tmax=Math.max(tmax,s.tube[i]); }
  console.log(`t=${k} (${(s.seconds/3600).toFixed(1)}h) n=${s.n} R=${s.reserve.toFixed(0)} tubeCells=${tc} tmax=${tmax.toFixed(2)} wave=${s.tubes.wave.on?('kw='+s.tubes.wave.kw.toFixed(3)+' ax='+s.tubes.wave.ax.toFixed(2)+','+s.tubes.wave.ay.toFixed(2)):'off'} it=${s.tubes.iterations} ms=${s.tubes.solveMs.toFixed(1)}`);
  if(process.env.Q) continue;
  for(let y=0;y<H;y+=sy){ let row=''; for(let x=0;x<W;x+=sx){ let o=0,t=0,w=0,f=0;
    for(let yy=y;yy<Math.min(H,y+sy);yy++) for(let xx=x;xx<Math.min(W,x+sx);xx++){const i=yy*W+xx;o+=s.occ[i];t=Math.max(t,s.tube[i]);if(s.type[i]===1)w++;if(s.type[i]===2)f++;}
    row+= w?'█': f?'F': t>0.5?'#': t>0.2?'+': o>sx*sy*0.5?'@': o>2?'o': o?'.':' '; } console.log(row); }
}}
