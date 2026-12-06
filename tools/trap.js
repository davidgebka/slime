const {Sim}=require(__dirname + '/../sim.js');
const {SCENARIOS,applyScenario}=require(__dirname + '/../scenarios.js');
const id=process.argv[2], maxSteps=+process.argv[3]||6000;
const over=Object.fromEntries(process.argv.slice(4).map(kv=>{const [k,v]=kv.split('=');return [k,+v];}));
let res=[];
for(const seed of [1,2,3,4,5,6]){
  const s=new Sim(+(process.env.GW||584),+(process.env.GH||430)); applyScenario(s,SCENARIOS.find(x=>x.id===id),seed); Object.assign(s.p,over);
  let fx=0,fy=0,c=0; for(let i=0;i<s.type.length;i++) if(s.type[i]===2){fx+=i%s.W;fy+=(i/s.W)|0;c++;} fx/=c; fy/=c;
  let hit=-1;
  for(let k=0;k<maxSteps;k++){ s.step(); if(k%20===0){ for(let i=0;i<s.n;i++) if(Math.hypot(s.ax[i]-fx,s.ay[i]-fy)<12*(+(process.env.GW||584))/584){hit=k;break;} if(hit>=0) break; } }
  res.push(hit<0?'—':hit);
}
console.log(id, JSON.stringify(over), res.join(' '));
