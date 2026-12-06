const {Sim}=require(__dirname + '/../sim.js');
const {SCENARIOS,applyScenario}=require(__dirname + '/../scenarios.js');
const [id,W,H,steps]=[process.argv[2],+process.argv[3],+process.argv[4],+process.argv[5]||8000];
const over=Object.fromEntries(process.argv.slice(6).map(kv=>{const [k,v]=kv.split('=');return [k,+v];}));
const s=new Sim(W,H); applyScenario(s,SCENARIOS.find(x=>x.id===id),1); Object.assign(s.p,over);
const out=[];
for(let k=0;k<=steps;k++){ if(k%1000===0) out.push(`${k}:${s.n}/${s.reserve.toFixed(0)}`); s.step(); }
console.log(id,W,H,JSON.stringify(over),out.join(' '));
