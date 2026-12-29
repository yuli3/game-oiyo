// Pure rules of the fight. No rendering, no clock, no Math.random: a seed and a list of inputs give the same fight.
export const ROOM={w:10.4,d:7.6}, LIGHT_R=4.1
export const BOONS=['edge','quick','oil','ember','heart','trail','flare','stone']
export const TEMPERS=['hasty','echo','ashen','heavy']
const TAU=Math.PI*2,clamp=(v,a,b)=>v<a?a:v>b?b:v,hyp=Math.hypot
export const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
const angd=(a,b)=>{let d=(a-b)%TAU;if(d>Math.PI)d-=TAU;if(d<-Math.PI)d+=TAU;return d}
export const COMBO=[{t:.4,hit:.13,dmg:13,r:2.5,arc:1.35,step:3.2},{t:.4,hit:.12,dmg:15,r:2.5,arc:1.35,step:3.2},{t:.62,hit:.24,dmg:28,r:2.9,arc:1.0,step:5}]
export const HP={player:100,husk:44,boss:2300}
export class Sim{
  constructor(seed=1,tier=0){
    this.seed=seed;this.tier=tier;this.r=rng(seed*7919+tier*31);this.t=0;this.ev=[];this.phase='intro';this.pt=0;this.wave=0
    this.p={x:0,z:4.6,a:Math.PI,hp:HP.player,max:HP.player,st:'idle',t:0,c:0,q:0,vx:0,vz:0,dash:0,inv:0,flare:0,stam:2,hitT:0,moving:0,rest:0}
    this.boons=[];this.offer=null;this.husks=[];this.orbs=[];this.zones=[];this.waves=[];this.id=1
    this.stats={hurt:0,taken:0,dealt:0,best:0,combo:0,maxCombo:0,comboT:0,broke:0,time:0,perfect:0}
    this.temper=TEMPERS[this.r()*TEMPERS.length|0]
    this.layout();this.boss=null
  }
  layout(){
    const r=this.r,pick=(n,min,ok)=>{const o=[];for(let k=0;k<900&&o.length<n;k++){const p={x:(r()*2-1)*(ROOM.w-2),z:(r()*2-1)*(ROOM.d-1.9)};if(o.every(q=>hyp(q.x-p.x,q.z-p.z)>min)&&ok(p))o.push(p)}return o}
    this.pillars=pick(4+(r()*3|0),4.3,p=>hyp(p.x,p.z-4.6)>2.6&&hyp(p.x,p.z+4.5)>3.2&&hyp(p.x,p.z)>1.6).map((p,i)=>({...p,i,hp:2,r:.62,rot:(r()*4|0)*Math.PI/2+r()*.2,h:.75+r()*.35}))
    const q=[[-1,-1],[1,-1],[-1,1],[1,1]]
    this.fires=q.map(([a,b],i)=>{let p;for(let k=0;k<200;k++){p={x:a*(3.6+r()*4.8),z:b*(2.6+r()*3)};if(this.pillars.every(c=>hyp(c.x-p.x,c.z-p.z)>1.7)&&hyp(p.x,p.z-4.6)>1.8)break}return{...p,i,lit:1,heat:1,r:.36}})
  }
  has(b){return this.boons.includes(b)}
  emit(k,o={}){this.ev.push({k,...o})}
  lit(x,z){return this.fires.some(f=>f.lit&&hyp(f.x-x,f.z-z)<LIGHT_R*(this.has('oil')?1.35:1))}
  start(){if(this.phase==='intro'){this.phase='fight';this.nextWave()}}
  nextWave(){
    this.wave++;const n=[0,5,7][this.wave]+Math.min(3,this.tier/2|0);this.emit('wave',{n:this.wave})
    for(let i=0;i<n;i++)this.spawn(i*.28)
  }
  spawn(delay=0,x,z){
    if(x==null){const s=this.r()*3|0,u=this.r()*2-1;x=s===0?u*8:s===1?-9.4:9.4;z=s===0?-6.6:u*5}
    const big=this.wave===2&&this.husks.length===0&&!this.boss
    const hp=(HP.husk+this.tier*3)*(big?2.4:1)
    this.husks.push({id:this.id++,x,z,a:0,hp,max:hp,st:'rise',t:-delay,big,vx:0,vz:0,cd:.4+this.r(),spd:(big?2.1:2.7+this.r()*.7)+this.tier*.08,hitT:0,side:this.r()<.5?-1:1})
  }
  choose(i){
    if(this.phase!=='boon')return;const b=this.offer[i];if(!b)return;this.boons.push(b);if(b==='heart'){this.p.max+=35;this.p.hp=this.p.max}else this.p.hp=Math.min(this.p.max,this.p.hp+35)
    this.offer=null;this.phase='gate';this.pt=0;for(const f of this.fires)f.lit=1;this.emit('boon',{b});this.emit('gate')
  }
  summonBoss(){
    const hp=HP.boss*(1+.12*this.tier)*(this.temper==='heavy'?1.12:1)
    this.boss={x:0,z:-5.6,a:0,hp,max:hp,st:'enter',t:0,ph:1,brk:0,brkMax:230,last:'',n:0,spd:(this.temper==='hasty'?1.12:1)*(1+.03*this.tier),hitT:0,cd:0,move:0};this.phase='boss';this.emit('boss')
  }
  collide(o,r){
    o.x=clamp(o.x,-ROOM.w+r,ROOM.w-r);o.z=clamp(o.z,-ROOM.d+r,ROOM.d-r)
    for(const c of[...this.pillars,...this.fires]){if(c.hp===0)continue;const dx=o.x-c.x,dz=o.z-c.z,d=hyp(dx,dz)||.01,m=c.r+r;if(d<m){o.x=c.x+dx/d*m;o.z=c.z+dz/d*m;o.bump=c}}
  }
  hurt(dmg,x,z,src){
    const p=this.p;if(p.st==='dead'||this.phase==='won')return false
    if(p.inv>0){if(p.st==='dash'&&!p.saved){p.saved=1;this.stats.perfect++;p.flare=Math.min(100,p.flare+14);this.emit('dodge',{x:p.x,z:p.z})}return false}
    dmg=Math.round(dmg*(1+.06*this.tier)*(this.has('stone')?.78:1));p.hp-=dmg;p.inv=.75;p.hitT=.3;this.stats.hurt++;this.stats.taken+=dmg;this.stats.combo=0
    const d=hyp(p.x-x,p.z-z)||1;p.vx=(p.x-x)/d*7;p.vz=(p.z-z)/d*7;if(p.st!=='dash'){p.st='hit';p.t=0;p.q=0}
    this.emit('hurt',{x:p.x,z:p.z,dmg,src});if(p.hp<=0){p.hp=0;p.st='dead';p.t=0;this.phase='lost';this.pt=0;this.emit('lost')}return true
  }
  strike(e,base,kind,ang){
    const boss=e===this.boss,lit=this.lit(e.x,e.z)||kind==='flare',p=this.p
    let m=lit?1.5:.75;if(boss&&e.st==='broken')m*=1.6;const crit=this.r()<.12+(lit&&this.has('ember')?.2:0);if(crit)m*=1.7
    if(this.has('edge')&&p.c===2)m*=1.35
    const dmg=Math.max(1,Math.round(base*m*(.92+this.r()*.16)));e.hp-=dmg;e.hitT=.12;this.stats.dealt+=dmg;this.stats.best=Math.max(this.stats.best,dmg);this.stats.combo++;this.stats.comboT=2.6;this.stats.maxCombo=Math.max(this.stats.maxCombo,this.stats.combo)
    if(kind!=='flare'&&kind!=='trail')p.flare=Math.min(100,p.flare+(this.has('flare')?7:4.5))
    this.emit('hit',{x:e.x,z:e.z,dmg,crit,lit,boss,big:kind===2||crit,ang,id:e.id,kind,px:p.x,pz:p.z})
    if(boss){
      if(e.st!=='broken'&&e.st!=='enter'&&e.st!=='roar'){e.brk+=dmg*(kind===2?.75:.42)*(kind==='flare'?2:1);if(e.st==='snuff')e.brk+=dmg*.6
        if(e.brk>=e.brkMax){this.breakBoss()}}
      if(e.hp<=0&&e.st!=='die'){e.hp=0;e.st='die';e.t=0;this.zones=[];this.waves=[];for(const h of this.husks)h.hp=0;this.phase='won';this.pt=0;this.emit('won',{x:e.x,z:e.z})}
    }else{
      const k=(kind===2?9:5)/(e.big?2:1);e.vx=Math.sin(ang)*k;e.vz=Math.cos(ang)*k;if(!e.big||kind===2||kind==='flare'){if(e.st!=='rise'){e.st='stun';e.t=kind==='flare'?-.9:0}}
      if(e.hp<=0){e.st='die';e.t=0;this.emit('kill',{x:e.x,z:e.z,big:e.big});if(this.r()<(e.big?1:.34))this.orbs.push({x:e.x,z:e.z,t:0,v:e.big?25:12});}
    }
  }
  breakBoss(){const b=this.boss;b.st='broken';b.t=0;b.brk=0;b.brkMax*=1.18;this.stats.broke++;this.zones=this.zones.filter(z=>z.own!=='boss');this.emit('break',{x:b.x,z:b.z})}
  light(f){if(!f.lit){f.lit=1;this.emit('light',{x:f.x,z:f.z,i:f.i})}}
  // input: mx,mz in room axes (-1..1); atk, dash, flare are presses
  step(dt,inp={}){
    this.ev=[];if(this.phase==='boon')return this.ev
    this.t+=dt;this.pt+=dt;if(this.phase==='fight'||this.phase==='boss')this.stats.time+=dt
    const S=this.stats;if(S.comboT>0&&(S.comboT-=dt)<=0)S.combo=0
    this.player(dt,inp);this.huskStep(dt);if(this.boss)this.bossStep(dt);this.zoneStep(dt)
    for(const o of this.orbs){o.t+=dt;const d=hyp(o.x-this.p.x,o.z-this.p.z);if(o.t>.4&&d<3.2){o.x+=(this.p.x-o.x)/d*dt*9;o.z+=(this.p.z-o.z)/d*dt*9}if(o.t>.4&&d<.6){o.dead=1;this.p.hp=Math.min(this.p.max,this.p.hp+o.v);this.emit('heal',{x:this.p.x,z:this.p.z,v:o.v})}}
    this.orbs=this.orbs.filter(o=>!o.dead);this.husks=this.husks.filter(h=>!(h.st==='die'&&h.t>1.1))
    if(this.phase==='fight'&&!this.husks.some(h=>h.st!=='die')&&this.pt>1){
      if(this.wave<2){if(!this.gap)this.gap=.9;if((this.gap-=dt)<=0){this.gap=0;this.nextWave()}}
      else if((this.gap=(this.gap||1.2)-dt)<=0){this.gap=0;this.phase='boon';const l=BOONS.slice();this.offer=[];while(this.offer.length<3)this.offer.push(l.splice(this.r()*l.length|0,1)[0]);this.emit('offer')}
    }
    if(this.phase==='gate'&&this.pt>1.4)this.summonBoss()
    return this.ev
  }
  player(dt,inp){
    const p=this.p;p.t+=dt;p.inv=Math.max(0,p.inv-dt);p.hitT=Math.max(0,p.hitT-dt);if(p.stam<2)p.stam=Math.min(2,p.stam+dt/.85)
    if(p.st==='dead')return
    let mx=inp.mx||0,mz=inp.mz||0;const ml=hyp(mx,mz);if(ml>1){mx/=ml;mz/=ml}
    if(inp.atk)p.q=.28;p.q=Math.max(0,p.q-dt)
    const foes=[...this.husks.filter(h=>h.st!=='die'&&h.st!=='rise'),...(this.boss&&this.boss.st!=='die'?[this.boss]:[])]
    if(inp.dash&&p.stam>=1&&p.st!=='dash'){p.stam-=1;p.st='dash';p.t=0;p.saved=0;p.inv=Math.max(p.inv,.3);p.da=ml>.15?Math.atan2(mx,mz):p.a;p.a=p.da;p.q=0;this.emit('dash',{x:p.x,z:p.z,a:p.da})}
    if(inp.flare&&p.flare>=100&&p.st!=='dash'){p.flare=0;p.st='flare';p.t=0;p.inv=.7;this.emit('flare',{x:p.x,z:p.z});p.fl=0}
    if(p.st==='dash'){
      const v=14.5*(1-p.t/.3*.55);p.x+=Math.sin(p.da)*v*dt;p.z+=Math.cos(p.da)*v*dt
      if(this.has('trail')&&(p.tr=(p.tr||0)-dt)<=0){p.tr=.06;this.zones.push({k:'fire',own:'p',x:p.x,z:p.z,r:.75,t:0,life:1.6,tick:0})}
      if(p.t>.28){p.st='idle';p.t=0}
    }else if(p.st==='flare'){
      if(p.t>.3&&!p.fl){p.fl=1;this.emit('flareBurst',{x:p.x,z:p.z});for(const f of this.fires)if(hyp(f.x-p.x,f.z-p.z)<7.5)this.light(f);for(const e of foes)if(hyp(e.x-p.x,e.z-p.z)<(e===this.boss?6.2:5.2))this.strike(e,e===this.boss?46:40,'flare',Math.atan2(e.x-p.x,e.z-p.z))}
      if(p.t>.62){p.st='idle';p.t=0}
    }else if(p.st==='hit'){if(p.t>.26){p.st='idle';p.t=0}}
    else if(p.st==='atk'){
      const C=COMBO[p.c],k=this.has('quick')?1.18:1,tt=p.t*k
      if(tt<C.hit+.05){p.x+=Math.sin(p.a)*C.step*dt;p.z+=Math.cos(p.a)*C.step*dt}
      if(tt>=C.hit&&!p.done){p.done=1;let any=0
        for(const e of foes){const br=e===this.boss?1.25:.4,dx=e.x-p.x,dz=e.z-p.z,d=hyp(dx,dz);if(d<C.r+br&&(d<br+.9||Math.abs(angd(Math.atan2(dx,dz),p.a))<C.arc)){this.strike(e,C.dmg,p.c,p.a);any=1}}
        for(const f of this.fires)if(!f.lit&&hyp(f.x-p.x,f.z-p.z)<C.r+.4)this.light(f)
        this.emit('swing',{c:p.c,any})}
      if(tt>=C.t){if(p.q>0&&p.c<2){p.c++;this.beginAtk(foes,mx,mz,ml)}else{p.st='idle';p.t=0;p.rest=p.c===2?.16:.0;p.c=0}}
    }
    if(p.st==='idle'){
      p.rest=Math.max(0,p.rest-dt)
      if(ml>.12){const v=5.6*Math.min(1,ml);p.x+=mx*v*dt;p.z+=mz*v*dt;p.a+=angd(Math.atan2(mx,mz),p.a)*Math.min(1,dt*16);p.moving=Math.min(1,p.moving+dt*7)}else p.moving=Math.max(0,p.moving-dt*7)
      if(p.q>0&&p.rest<=0){p.c=0;this.beginAtk(foes,mx,mz,ml)}
    }else p.moving=0
    p.x+=p.vx*dt;p.z+=p.vz*dt;const f=Math.exp(-dt*9);p.vx*=f;p.vz*=f
    if(this.boss&&this.boss.st!=='die'&&p.st!=='dash'){const b=this.boss,d=hyp(p.x-b.x,p.z-b.z)||.01;if(d<1.55){p.x=b.x+(p.x-b.x)/d*1.55;p.z=b.z+(p.z-b.z)/d*1.55}}
    this.collide(p,.38)
  }
  beginAtk(foes,mx,mz,ml){
    const p=this.p;p.st='atk';p.t=0;p.done=0;p.q=0;let best=null,bs=1e9;const ma=ml>.15?Math.atan2(mx,mz):p.a
    for(const e of foes){const d=hyp(e.x-p.x,e.z-p.z)-(e===this.boss?1.2:0),da=Math.abs(angd(Math.atan2(e.x-p.x,e.z-p.z),ma));if(d<4.2){const s=d+da*(ml>.15?1.6:.7);if(s<bs){bs=s;best=e}}}
    if(!best)for(const f of this.fires)if(!f.lit&&hyp(f.x-p.x,f.z-p.z)<3)best=f
    p.a=best?Math.atan2(best.x-p.x,best.z-p.z):ma
  }
  huskStep(dt){
    const p=this.p,act=this.husks.filter(h=>h.st==='wind'||h.st==='lunge').length;let slots=(this.boss?1:2)-act
    for(const h of this.husks){
      h.t+=dt;h.hitT=Math.max(0,h.hitT-dt);h.x+=h.vx*dt;h.z+=h.vz*dt;const f=Math.exp(-dt*8);h.vx*=f;h.vz*=f
      if(h.hp<=0&&h.st!=='die'){h.st='die';h.t=0;this.emit('kill',{x:h.x,z:h.z})}
      if(h.st==='die')continue
      const dx=p.x-h.x,dz=p.z-h.z,d=hyp(dx,dz)||.01,to=Math.atan2(dx,dz)
      if(h.st==='rise'){if(h.t<=0){h.a=to;continue}if(!h.born){h.born=1;this.emit('rise',{x:h.x,z:h.z})}if(h.t>.9){h.st='walk';h.t=0}}
      else if(h.st==='walk'){
        h.a+=angd(to,h.a)*Math.min(1,dt*6);h.cd-=dt;let v=h.spd,vx=dx/d,vz=dz/d
        if(d<2.6&&(slots<=0||h.cd>0)){v*=.55;const s=h.side;[vx,vz]=[vz*s-vx*(d<2?.8:0),-vx*s-vz*(d<2?.8:0)]}
        for(const o of this.husks)if(o!==h&&o.st!=='die'){const ex=h.x-o.x,ez=h.z-o.z,e=hyp(ex,ez)||.01;if(e<1.1){vx+=ex/e*(1.1-e)*2.4;vz+=ez/e*(1.1-e)*2.4}}
        for(const c of this.pillars)if(c.hp){const ex=h.x-c.x,ez=h.z-c.z,e=hyp(ex,ez);if(e<1.7){const s=Math.sign(ex*dz-ez*dx)||1;vx+=(-dz/d)*-s*.9;vz+=(dx/d)*-s*.9}}
        h.x+=vx*v*dt;h.z+=vz*v*dt;h.mv=v
        if(d<2.3&&h.cd<=0&&slots>0&&p.st!=='dead'){slots--;h.st='wind';h.t=0;h.aim=to;this.emit('wind',{x:h.x,z:h.z,id:h.id})}
      }else if(h.st==='wind'){h.aim+=angd(to,h.aim)*Math.min(1,dt*3);h.a=h.aim;if(h.t>(h.big?.75:.55)-Math.min(.12,this.tier*.015)){h.st='lunge';h.t=0;h.did=0;this.emit('claw',{x:h.x,z:h.z})}}
      else if(h.st==='lunge'){const v=h.t<.16?9:0;h.x+=Math.sin(h.a)*v*dt;h.z+=Math.cos(h.a)*v*dt;if(!h.did&&h.t>.05&&d<(h.big?1.75:1.35)&&Math.abs(angd(to,h.a))<1){h.did=1;this.hurt(h.big?17:10,h.x,h.z,'husk')}if(h.t>.5){h.st='walk';h.t=0;h.cd=1.1+this.r()*1.3;h.side*=-1}}
      else if(h.st==='stun'&&h.t>.32){h.st='walk';h.t=0;h.cd=Math.max(h.cd,.35)}
      this.collide(h,h.big?.5:.36)
    }
  }
  bossPick(){
    const b=this.boss,p=this.p,d=hyp(p.x-b.x,p.z-b.z),lit=this.fires.filter(f=>f.lit).length
    const W={slam:d<6?3:1,sweep:d<4.6?3.4:0,toll:2,charge:d>4?3:1.1,snuff:lit>1?1.5:0,call:b.ph>1&&this.husks.length<2?1.3:0};W[b.last]=0
    if(this.temper==='echo')W.toll*=1.8;if(this.temper==='ashen')W.call*=2,W.snuff*=1.4;if(this.temper==='heavy')W.slam*=1.7
    if(b.n<1){W.toll=W.snuff=W.charge=0}
    let s=0;for(const k in W)s+=W[k];let x=this.r()*s;for(const k in W){x-=W[k];if(x<=0)return k}return'slam'
  }
  zone(o){this.zones.push({t:0,own:'boss',...o})}
  bossStep(dt){
    const b=this.boss,p=this.p,dx=p.x-b.x,dz=p.z-b.z,d=hyp(dx,dz)||.01,to=Math.atan2(dx,dz),k=b.spd*(1+.1*(b.ph-1)),turn=r=>{b.a+=clamp(angd(to,b.a),-r*dt,r*dt)}
    b.hitT=Math.max(0,b.hitT-dt);if(b.st==='die'){b.t+=dt;return}
    b.t+=dt*(['broken','enter','roar'].includes(b.st)?1:k);b.brk=Math.max(0,b.brk-dt*3);const go=(s)=>{b.st=s;b.t=0;b.f=0}
    if(this.phase!=='boss'&&b.st!=='enter'){turn(1);return}
    const ph=b.hp>b.max*.66?1:b.hp>b.max*.33?2:3
    if(ph>b.ph&&b.st!=='broken'){b.ph=ph;this.zones=this.zones.filter(z=>z.own!=='boss');go('roar');this.emit('phase',{ph,x:b.x,z:b.z});for(const f of this.fires)if(f.lit&&this.r()<.5){f.lit=0;this.emit('snuffed',{x:f.x,z:f.z,i:f.i})}return}
    switch(b.st){
      case'enter':b.z=Math.min(-3.6,-7.4+b.t*2.2);if(!b.f&&b.t>1.5){b.f=1;this.emit('roar',{x:b.x,z:b.z})}if(b.t>2.9)go('stalk');break
      case'roar':if(!b.f&&b.t>.5){b.f=1;this.emit('roar',{x:b.x,z:b.z});this.waves.push({x:b.x,z:b.z,r:.3,v:8,dmg:12});this.emit('toll',{x:b.x,z:b.z})}if(b.t>1.5)go('stalk');break
      case'stalk':{turn(2.4);const v=d>3?1.75+.3*b.ph:0;b.x+=Math.sin(b.a)*v*dt;b.z+=Math.cos(b.a)*v*dt;b.move=v
        if(b.t>(b.n?.75-.12*b.ph:.4)&&(d<6.5||b.t>1.6)){const m=this.bossPick();b.last=m;b.n++;go(m);this.emit('tell',{m,x:b.x,z:b.z})
          if(m==='slam'){b.tx=p.x;b.tz=p.z;const m2=Math.min(d,4.6);b.tx=b.x+Math.sin(to)*m2;b.tz=b.z+Math.cos(to)*m2;b.a=to;this.zone({k:'circle',x:b.tx,z:b.tz,r:2.35,life:1.0/k,dmg:26,kn:'slam'})}
          if(m==='sweep'){b.sa=to;b.a=to;this.zone({k:'cone',x:b.x,z:b.z,r:4.9,a:to,arc:1.75,life:.85/k,dmg:21,kn:'sweep'})}
          if(m==='charge'){b.a=to;b.ca=to;this.zone({k:'line',x:b.x,z:b.z,a:to,w:1.45,r:15,life:.95/k,dmg:0,kn:'chargeTell'})}
        }break}
      case'slam':if(b.t>1&&!b.f){b.f=1;this.emit('slam',{x:b.tx,z:b.tz});this.smash(b.tx,b.tz,2.35)
          if(b.ph>1){const n=b.ph===3?5:3;for(let i=0;i<n;i++){const a=b.a+(i-(n-1)/2)*.42;this.zone({k:'line',x:b.tx,z:b.tz,a,w:.5,r:8,life:.62,dmg:15,kn:'fissure'})}}}
        if(b.t>(this.temper==='heavy'&&b.ph>1?1.9:1.65))go('stalk');break
      case'sweep':if(b.t>.85&&!b.f){b.f=1;this.emit('sweep',{x:b.x,z:b.z,a:b.sa})}if(b.t>1.5)go('stalk');break
      case'toll':{const n=b.ph+(this.temper==='echo'?1:0),gap=.62;if(b.t>1.15+(b.f||0)*gap&&(b.f||0)<n){b.f=(b.f||0)+1;this.waves.push({x:b.x,z:b.z,r:.3,v:8.2+b.ph*.4,dmg:17});this.emit('toll',{x:b.x,z:b.z})}if(b.t>1.15+n*gap+.55)go('stalk');break}
      case'charge':
        if(b.t>.95){if(!b.f){b.f=1;this.emit('charge',{x:b.x,z:b.z,a:b.ca})}const v=13.5;b.x+=Math.sin(b.ca)*v*dt;b.z+=Math.cos(b.ca)*v*dt
          if(d<1.95&&b.f===1&&this.hurt(24,b.x-Math.sin(b.ca),b.z-Math.cos(b.ca),'charge'))b.f=2
          const c=this.pillars.find(c=>c.hp&&hyp(c.x-b.x,c.z-b.z)<1.75)
          if(c){c.hp=0;this.emit('pillar',{x:c.x,z:c.z,i:c.i,hp:0});this.breakBoss();b.x-=Math.sin(b.ca)*.4;b.z-=Math.cos(b.ca)*.4;break}
          if(Math.abs(b.x)>ROOM.w-1.3||Math.abs(b.z)>ROOM.d-1.3||b.t>2.2){this.emit('wall',{x:b.x,z:b.z});go('daze')}
        }else if(b.t<.5){turn(1.5);b.ca=b.a;const z=this.zones.find(z=>z.kn==='chargeTell');if(z)z.a=b.a}break
      case'daze':if(b.t>1.15)go('stalk');break
      case'snuff':if(b.t>1.7&&!b.f){b.f=1;const l=this.fires.filter(f=>f.lit).sort((a,c)=>hyp(a.x-p.x,a.z-p.z)-hyp(c.x-p.x,c.z-p.z)).slice(0,b.ph===1?1:2);for(const f of l){f.lit=0;this.emit('snuffed',{x:f.x,z:f.z,i:f.i})}this.emit('snuff',{x:b.x,z:b.z})}if(b.t>2.2)go('stalk');break
      case'call':if(b.t>.8&&!b.f){b.f=1;for(let i=0;i<b.ph;i++){const a=this.r()*TAU;this.spawn(i*.2,clamp(b.x+Math.sin(a)*3,-9,9),clamp(b.z+Math.cos(a)*3,-6.5,6.5))}this.emit('call',{x:b.x,z:b.z})}if(b.t>1.4)go('stalk');break
      case'broken':if(b.t>3.3){go('roar');b.f=1;b.t=.9}break
    }
    if(b.st!=='enter'){b.x=clamp(b.x,-ROOM.w+1.2,ROOM.w-1.2);b.z=clamp(b.z,-ROOM.d+1.2,ROOM.d-1.2)}
    if(b.st==='stalk')for(const c of this.pillars)if(c.hp){const ex=b.x-c.x,ez=b.z-c.z,e=hyp(ex,ez);if(e<1.7){b.x=c.x+ex/e*1.7;b.z=c.z+ez/e*1.7}}
  }
  smash(x,z,r){for(const c of this.pillars)if(c.hp&&hyp(c.x-x,c.z-z)<r+.3){c.hp--;this.emit('pillar',{x:c.x,z:c.z,i:c.i,hp:c.hp})}}
  covered(wx,wz,x,z){const dx=x-wx,dz=z-wz,L=hyp(dx,dz)||1;return this.pillars.find(c=>{if(!c.hp)return false;const t=((c.x-wx)*dx+(c.z-wz)*dz)/(L*L);if(t<=0||t>=1)return false;return hyp(c.x-wx-dx*t,c.z-wz-dz*t)<c.r+.35})}
  inZone(z,x,y,pad=.3){
    const dx=x-z.x,dz=y-z.z,d=hyp(dx,dz);if(z.k==='circle'||z.k==='fire')return d<z.r+pad
    if(z.k==='cone')return d<z.r+pad&&(d<1.6||Math.abs(angd(Math.atan2(dx,dz),z.a))<z.arc)
    const u=dx*Math.sin(z.a)+dz*Math.cos(z.a),v=Math.abs(dx*Math.cos(z.a)-dz*Math.sin(z.a));return u>-.2&&u<z.r&&v<z.w+pad
  }
  zoneStep(dt){
    const p=this.p
    for(const z of this.zones){z.t+=dt
      if(z.own==='p'){if((z.tick-=dt)<=0){z.tick=.35;for(const e of[...this.husks,this.boss])if(e&&e.st!=='die'&&e.st!=='rise'&&hyp(e.x-z.x,e.z-z.z)<z.r+(e===this.boss?1.2:.4))this.strike(e,5,'trail',Math.atan2(e.x-z.x,e.z-z.z))}if(z.t>z.life)z.dead=1}
      else if(z.t>=z.life){z.dead=1;if(z.dmg&&this.inZone(z,p.x,p.z,.22))this.hurt(z.dmg,z.kn==='slam'?z.x:this.boss?.x??z.x,z.kn==='slam'?z.z:this.boss?.z??z.z,z.kn);if(z.kn==='fissure')this.emit('fissure',{x:z.x,z:z.z,a:z.a,r:z.r})}
    }
    this.zones=this.zones.filter(z=>!z.dead)
    for(const w of this.waves){w.r+=w.v*dt;const d=hyp(p.x-w.x,p.z-w.z);if(!w.did&&Math.abs(d-w.r)<.45){const c=this.covered(w.x,w.z,p.x,p.z);if(c){w.did=1;c.hp--;this.emit('pillar',{x:c.x,z:c.z,i:c.i,hp:c.hp,cover:1});this.emit('cover',{x:p.x,z:p.z})}else if(this.hurt(w.dmg,w.x,w.z,'toll')||p.saved)w.did=1}if(w.r>22)w.dead=1}
    this.waves=this.waves.filter(w=>!w.dead)
  }
  grade(){const s=this.stats,k=s.hurt*7+Math.max(0,s.time-150)*.22;return k<16?'S':k<38?'A':k<70?'B':'C'}
}
// a bot that plays with the same inputs a person has; skill 0 = mash, 1 = reads the tells
export function bot(sim,skill=1){
  const p=sim.p,b=sim.boss,o={mx:0,mz:0};if(sim.phase==='boon'){sim.choose(0);return o}
  const foes=[...sim.husks.filter(h=>h.st!=='die'&&h.st!=='rise'),...(b&&b.st!=='die'&&b.st!=='enter'?[b]:[])];let near=null,nd=99;for(const e of foes){const d=hyp(e.x-p.x,e.z-p.z)-(e===b?1.2:0);if(d<nd){nd=d;near=e}}
  const away=(x,z)=>{const d=hyp(p.x-x,p.z-z)||1;o.mx=(p.x-x)/d;o.mz=(p.z-z)/d}
  if(skill&&p.flare>=100&&near&&(nd<4||sim.fires.filter(f=>f.lit).length<2)){o.flare=1;return o}
  if(skill){
    for(const z of sim.zones)if(z.own==='boss'&&sim.inZone(z,p.x,p.z,.6)){if(z.k==='line'){const s=Math.sign((p.x-z.x)*Math.cos(z.a)-(p.z-z.z)*Math.sin(z.a))||1;o.mx=Math.cos(z.a)*s;o.mz=-Math.sin(z.a)*s}else away(z.x,z.z);if(z.life-z.t<.24)o.dash=1;return o}
    for(const w of sim.waves){const d=hyp(p.x-w.x,p.z-w.z)-w.r;if(!w.did&&d>-.3&&d<1.35){o.mx=(w.x-p.x);o.mz=(w.z-p.z);o.dash=1;return o}}
    if(b&&b.st==='charge'&&b.t<.5){let c=null,cd=6;for(const q of sim.pillars)if(q.hp){const e=hyp(q.x-p.x,q.z-p.z);if(e<cd){cd=e;c=q}}if(c){const k=hyp(c.x-b.x,c.z-b.z)||1,x=c.x+(c.x-b.x)/k*1.5,z=c.z+(c.z-b.z)/k*1.5,e=hyp(x-p.x,z-p.z);if(e>.3){o.mx=(x-p.x)/e;o.mz=(z-p.z)/e;if(e>2.2&&p.stam>=1)o.dash=1}return o}}
    if(b&&b.st==='charge'&&b.f&&hyp(b.x-p.x,b.z-p.z)<5){o.mx=Math.cos(b.ca);o.mz=-Math.sin(b.ca);o.dash=1;return o}
    const h=sim.husks.find(h=>(h.st==='wind'&&h.t>.38||h.st==='lunge'&&h.t<.1)&&hyp(h.x-p.x,h.z-p.z)<2.4);if(h){away(h.x,h.z);o.dash=1;return o}
    const orb=sim.orbs[0];if(orb&&p.hp<p.max*.7&&nd>2){away(orb.x,orb.z);o.mx*=-1;o.mz*=-1;return o}
    const f=sim.fires.filter(f=>!f.lit).sort((a,c)=>hyp(a.x-p.x,a.z-p.z)-hyp(c.x-p.x,c.z-p.z))[0]
    if(f&&b&&b.st!=='broken'&&hyp(f.x-p.x,f.z-p.z)<5&&nd>1.6){const d=hyp(f.x-p.x,f.z-p.z);if(d<2)o.atk=1;else{away(f.x,f.z);o.mx*=-1;o.mz*=-1}return o}
  }
  if(near){if(nd<1.9)o.atk=1;else{const d=hyp(near.x-p.x,near.z-p.z);o.mx=(near.x-p.x)/d;o.mz=(near.z-p.z)/d;for(const c of sim.pillars)if(c.hp){const e=hyp(c.x-p.x,c.z-p.z);if(e<1.35){o.mx+=(p.z-c.z)*.9;o.mz-=(p.x-c.x)*.9}}}}
  return o
}
