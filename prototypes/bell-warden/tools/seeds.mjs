import {Sim,bot} from '../src/sim.js'
for(let s=1;s<=60;s++){const S=new Sim(s,0);S.start();const m=[];let t=0,bs=0;while(S.phase!='won'&&S.phase!='lost'&&t<200){t+=1/120;for(const e of S.step(1/120,bot(S,1))){if(e.k=='tell')m.push(e.m);if(e.k=='pillar'&&S.boss?.st=='broken')m.push('PILLAR');if(e.k=='boss')bs=t;if(e.k=='flareBurst')m.push('*')}}
if(new Set(m).size>=7&&m.includes('PILLAR'))console.log(s,S.phase,S.temper,t.toFixed(0),bs.toFixed(0),'hp'+S.p.hp,m.join(' '))}
