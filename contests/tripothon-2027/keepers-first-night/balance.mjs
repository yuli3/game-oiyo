import {Sim,Bot,HOURS} from './src/sim.js';
for(const skill of [1,.6,.3,.0]){const agg=HOURS.map(()=>({try:0,fail:0,time:0,lost:0}));let full=0,oil=0;const N=60;
for(let i=0;i<N;i++){const s=new Sim(i*77+5),b=new Bot(s,skill);let T=0,tries=0;
for(let g=0;g<200000;g++){b.step(1/30);s.step(1/30);T+=1/30;const e=s.drain();
if(e.some(x=>x.type==='hour')){const a=agg[s.hour];a.try++;a.time+=s.t;a.lost+=s.lost-s.lostAtStart;if(s.hour===4)break;s.startHour(s.hour+1)}
else if(e.some(x=>x.type==='fail')){agg[s.hour].fail++;agg[s.hour].try++;tries++;if(tries>12)break;s.retry()}}
full+=T;oil+=s.oil}
console.log('skill',skill,'avg min',(full/N/60).toFixed(1),'oil end',(oil/N).toFixed(0),agg.map(a=>`fail ${(a.fail/a.try*100).toFixed(0)}% t${(a.time/(a.try-a.fail||1)).toFixed(0)} lost ${(a.lost/(a.try-a.fail||1)).toFixed(1)}`).join(' | '))}
