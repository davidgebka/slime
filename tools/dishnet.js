// plasmodium in the dish with a big inoculum: is it one connected network?
const {Sim}=require(__dirname + '/../sim.js');
const {SCENARIOS,applyScenario}=require(__dirname + '/../scenarios.js');
function comps(s){ const W=s.W,H=s.H,m=new Uint8Array(W*H);
  for(let i=0;i<s.n;i++){const x=s.ax[i]|0,y=s.ay[i]|0; for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const X=x+dx,Y=y+dy;if(X>=0&&Y>=0&&X<W&&Y<H)m[Y*W+X]=1;}}
  let c=0,big=0; const st=[]; for(let i=0;i<W*H;i++){ if(m[i]!==1) continue; c++; let sz=0; m[i]=2; st.push(i);
    while(st.length){const j=st.pop(); sz++; const x=j%W,y=(j/W)|0; for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const X=x+dx,Y=y+dy; if(X<0||Y<0||X>=W||Y>=H) continue; const k=Y*W+X; if(m[k]===1){m[k]=2;st.push(k);}}}
    big=Math.max(big,sz);} return c; }
const over=Object.fromEntries(process.argv.slice(2).map(kv=>{const [k,v]=kv.split('=');return [k,+v];}));
const res=[];
for(const seed of [1,2,3]){
  let r=seed*7; const rnd=()=>{r=(r*16807)%2147483647;return r/2147483647;};
  const W=389,H=287,s=new Sim(W,H); applyScenario(s,SCENARIOS.find(x=>x.id==='dish'),seed); s.setModel('plasmodium'); Object.assign(s.p,over);
  s.clearSlime(); s.forDisc(W/2,H/2,20,(x,y)=>{ if(rnd()<0.6) s.addAgent(x+rnd(),y+rnd(),rnd()*6.28); });
  const N=+(process.env.N||10000); const tr=[]; for(let k=1;k<=N;k++){ s.step(); if(process.env.TRACE && k%+process.env.TRACE===0){ let f=0; for(let j=s.tubes.O;j<s.tubes.O+s.tubes.G;j++) f+=s.tubes.nodeFed[j]; tr.push(k+':'+comps(s)+'/'+f); } } if(tr.length) console.log('  seed',seed,tr.join(' '));
  let tc=0; for(let i=0;i<s.tube.length;i++) if(s.tube[i]>0.2) tc++;
  res.push(`n=${s.n} comp=${comps(s)} tubes=${tc} act=${s.tubes.active}`);
}
console.log(JSON.stringify(over), res.join(' | '));
