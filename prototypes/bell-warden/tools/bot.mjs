import {Sim,bot} from '../src/sim.js'
for(const [sk,tier] of [[1,0],[1,3],[1,6],[1,9],[0,0]]){let w=0,T=[],H=[],g={},att={};const N=60
 for(let s=1;s<=N;s++){const S=new Sim(s,tier);S.start();let i=0;for(;i<60*420&&S.phase!=='won'&&S.phase!=='lost';i++)for(const e of S.step(1/60,bot(S,sk)))if(e.k==='hurt')att[e.src]=(att[e.src]||0)+1
  if(S.phase==='won'){w++;T.push(S.stats.time);H.push(S.stats.hurt);const q=S.grade();g[q]=(g[q]||0)+1}}
 T.sort((a,b)=>a-b);console.log({sk,tier,win:w+'/'+N,med:T[T.length>>1]|0,hurt:(H.reduce((a,b)=>a+b,0)/H.length).toFixed(1),g:JSON.stringify(g),att:JSON.stringify(att)})}
