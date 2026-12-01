// Isolated normalized study; no production imports. Run: node docs/military/tools/mil00r_delivery_compare.mjs
const cases=[
 {name:"normal",d:w=>1000,f:w=>100,hold:w=>false},
 {name:"partial 50% weeks 1–20",d:w=>w<=20?50:1000,f:w=>100,hold:w=>false},
 {name:"zero deliveries weeks 1–20",d:w=>w<=20?0:1000,f:w=>100,hold:w=>false},
 {name:"funding 50% weeks 1–8",d:w=>1000,f:w=>w<=8?50:100,hold:w=>false},
 {name:"Hold weeks 9–24, embargo weeks 1–20",d:w=>w<=20?0:1000,f:w=>100,hold:w=>w>=9&&w<=24},
 {name:"persistent 50% delivery capacity",d:w=>50,f:w=>100,hold:w=>false},
 {name:"combined funding and delivery shortfall",d:w=>w<=20?20:1000,f:w=>w<=8?50:100,hold:w=>false}
];
function simulate(c,mode){
 let s={cohorts:[],trained:0,credits:0,backlog:0,accepted:0,paid:0,deployed:0,peakGap:0,peakBacklog:0,trace:[]};
 for(let w=1;w<=40;w++){
  const intake=c.hold(w)?0:c.f(w);s.accepted+=intake;s.backlog+=intake;
  if(intake)s.cohorts.push({n:intake,ready:w+12,paid:0,used:0});
  let delivered=Math.min(s.backlog,c.d(w));s.backlog-=delivered;s.paid+=delivered;
  if(mode==="C"){let rest=delivered;for(const x of s.cohorts){const n=Math.min(rest,x.n-x.paid);x.paid+=n;rest-=n;}if(rest)throw Error("unallocated delivery");}
  else s.credits+=delivered;
  let deploy=0;
  if(mode==="C"){for(const x of s.cohorts)if(x.ready<=w){let n=x.paid-x.used;x.used+=n;deploy+=n;}}
  else {let graduated=s.cohorts.filter(x=>x.ready===w).reduce((a,x)=>a+x.n,0);s.trained+=graduated;deploy=mode==="A"?s.trained:Math.min(s.trained,s.credits);s.trained-=deploy;if(mode==="B")s.credits-=deploy;}
  s.deployed+=deploy;s.peakGap=Math.max(s.peakGap,s.deployed-s.paid);s.peakBacklog=Math.max(s.peakBacklog,s.backlog);
  const graduated=s.cohorts.filter(x=>x.ready<=w).reduce((a,x)=>a+x.n,0);
  if(s.paid+s.backlog!==s.accepted||s.deployed>graduated||mode!=="A"&&s.deployed>s.paid)throw Error("identity");
  if([12,20,24,32,40].includes(w))s.trace.push([w,s.deployed,s.backlog,graduated-s.deployed]);
 }
 return {accepted:s.accepted,paid:s.paid,peakGap:s.peakGap,peakBacklog:s.peakBacklog,trace:s.trace};
}
for(const c of cases){const rows=["A","B","C"].map(m=>({m,...simulate(c,m)}));if(JSON.stringify(rows)!==JSON.stringify(["A","B","C"].map(m=>({m,...simulate(c,m)}))))throw Error("nondeterministic");console.log(JSON.stringify({case:c.name,rows}));}
