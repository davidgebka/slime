// diet experiment: protein share of the diet and body size over time, 3 seeds
const {Sim}=require(__dirname + '/../sim.js');
const {SCENARIOS,applyScenario}=require(__dirname + '/../scenarios.js');
const id=process.argv[2], N=+process.argv[3]||8000;
const over=Object.fromEntries(process.argv.slice(4).map(kv=>{const [k,v]=kv.split('=');return [k,+v];}));
for(const seed of [1,2,3]){
  const s=new Sim(389,287); applyScenario(s,SCENARIOS.find(x=>x.id===id),seed); Object.assign(s.p,over);
  const out=[]; let eatenP=0;
  for(let k=1;k<=N;k++){ s.step(); if(k%2000===0) out.push(`${k}: diet ${(s.diet*100).toFixed(0)}% n ${s.n} src ${s.tubes.active}`); }
  console.log(id, 'seed', seed, out.join(' | '));
}
