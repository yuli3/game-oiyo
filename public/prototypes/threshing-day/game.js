'use strict'
const places=["마당","초가","산마루"]
const total=12, button=document.querySelector('button')
const events=[
 {name:'참새 떼',effect:'한 번에 한 알 감소',grain:-1},
 {name:'소나기 예보',effect:'제한 시간 1초 감소',time:1},
 {name:'새참 막걸리',effect:'연속 신명 3배',spirit:3},
 {name:'풍물패',effect:'빠른 장단 · 두 알 추가',grain:2,speed:1.09}
]
const contact=.087, reduced=matchMedia('(prefers-reduced-motion: reduce)')
let stage,score,status,goal=0,amount=0,combo=0,best,workers=2,period=.58,limit,remaining,elapsed,beat,lastTap,luckyBeat,phaseTime,auto=false,ready=false,straw,log,particles=[],noise,audioCtx,high=0,roundStart
let occasion,lastBeat,hit,modifier,delivery,beatTimes,luckyBeats,freeze
const mods=[
 {name:'바람 부는 날',effect:'엇박 장단',wind:true},
 {name:'풍년',effect:'목표 +10% · 점수 +25%',yield:1.1},
 {name:'새참 시간',effect:'연속 신명 2배',bonus:2},
 {name:'가뭄',effect:'제한 시간 1초 감소',dry:1}
]
const beatPosition=(time=elapsed)=>beat+(time-beatTimes[beat])/period
const arrival=2.2,feverDuration=5
const feverLeft=(time=elapsed)=>delivery&&time>=arrival?Math.max(0,arrival+feverDuration-time):0
try{high=Number(localStorage.getItem('tajak.record'))||0}catch{}
const now=()=>performance.now()/1000
function setup(n){
 let r
 stage=n;amount=combo=elapsed=beat=freeze=0;lastTap=-9
 // 재도전에도 같은 네 단계 묶음을 복원한다 (R6, 2026-12-28).
 const bag=events.slice(),first=n-(n-1)%4
 for(let i=first;i<=n;i++){
  r=stageRng(i)
  delivery=r()<.45||i===2
  occasion=bag.splice(Math.floor(r()*bag.length),1)[0]
 }
 modifier=mods[Math.floor(r()*mods.length)]
 workers=Math.min(7,2+Math.floor((n-1)/2)+(n>1&&r()<.45?1:0))
 for(let i=2;i<workers;i++){
  const x=[124,816,177,763,341][i-2]
  crew[i]=[x+Math.round(r()*40-20),(i<4?850:694)+Math.round(r()*22-11),i<4 ? .33:.23]
 }
 lastBeat=-1;hit=null;selfieT=-9
 const tempo=(.58-.019*(n-1))/(occasion.speed||1)
 limit=remaining=15-(n-1)*.26-(occasion.time||0)-(modifier.dry||0)
 goal=Math.round((10+1.33*(n-1)+(r()*.5-.25))*(6+workers)*(modifier.yield||1))
 beatTimes=[0]
 while(beatTimes.at(-1)<=limit)beatTimes.push(beatTimes.at(-1)+tempo*(modifier.wind ? .88+r()*.24:1))
 period=beatTimes[1]
 luckyBeats=[]
 for(let i=3+Math.floor(r()*5);i<beatTimes.length;i+=4+Math.floor(r()*5))luckyBeats.push(i)
 luckyBeat=luckyBeats.shift()
 sky=skies[Math.floor((n-1)/4)]
 straw=bundle(stage);particles=[]
 phaseTime=now();status=n===1?'ready':'intro'
 roundStart=score
}
function initAudio(resume=true){
 try{
  if(!audioCtx){
   audioCtx=new AudioContext()
   loadSamples()
   noise=audioCtx.createBuffer(1,audioCtx.sampleRate*.27,audioCtx.sampleRate)
   const data=noise.getChannelData(0)
   for(let i=0;i<data.length;i++)data[i]=rand(-1,1)
  }
  if(resume&&audioCtx.state==='suspended')audioCtx.resume()
 }catch{}
}
function sound(freq,to,volume,duration,delay=0){
 if(!audioCtx||audioCtx.state!=='running')return
 const a=audioCtx,t=a.currentTime+delay,g=a.createGain(),src=freq?a.createOscillator():a.createBufferSource()
 if(freq){
  src.frequency.setValueAtTime(freq,t);src.frequency.exponentialRampToValueAtTime(to,t+duration)
 }else src.buffer=noise
 g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.0001,t+duration)
 src.connect(g);g.connect(masterOut());src.start(t);src.stop(t+duration)
}
function finish(win){
 status=win?(stage===total?'complete':'clear'):'over'
 phaseTime=now()
 if(score>high){
  high=score
  try{localStorage.setItem('tajak.record',high)}catch{}
 }
 sample(win?'clear':'fail',.43,win ? .14:0)
 sound(win?490:220,win?600:73,.16,.58,.1)
 if(win)sound(940,950,.1,.6,.29)
}
function drum(){
 sound(153,62,.34,.21)
 sound(318,160,.09,.073)
 sound(0,0,.055,.05)
}
function strike(time=elapsed){
 if(status!=='playing'||elapsed-lastTap<.18)return
 const pos=beatPosition(time),nearest=Math.round(pos),error=Math.abs(pos-nearest)
 const grade=lastBeat===nearest||error>.23?0:error<=.11?2:1
 if(grade){
  combo=lastBeat===nearest-1?combo+1:1
  lastBeat=nearest
  best=Math.max(best,combo)
 }else combo=0
 const lucky=grade>0&&nearest===luckyBeat
 if(lucky)luckyBeat=luckyBeats.shift()
 const base=grade?6+workers+Math.min(3,Math.floor(combo/5))-(grade===1?2:0):3+Math.floor(workers/2)
 const gained=base+(occasion.grain||0)+(lucky?4:0)
 const multiplier=combo*(grade===2?1:.6)*(occasion.spirit||1)
 const factor=modifier.yield?1.25:1,boost=feverLeft(time)?2:1
 const spirit=Math.round(5*multiplier*(modifier.bonus||1)*factor)*boost
 const points=Math.round(gained*10*factor)*boost+spirit
 amount=Math.min(goal,amount+gained)
 score+=points
 lastTap=elapsed
 hit={age:0,grade,lucky,points,gained,spirit,judge:['헛방','좋다!','얼쑤!'][grade]}
 buzz(combo>0&&combo%10===0?[25,40,25]:grade===2?25:grade?12:6)
 onModernHit(combo,grade)
 if(amount>=goal){
  remaining=limit-time
  score+=Math.ceil(remaining)*30
  finish(true)
 }
}
function impact(){
 const strength=hit.lucky?3:hit.grade
 if(hit.grade===2&&!reduced.matches)freeze=.052
 for(let i=0;i<[7,26,52,72][strength];i++){
  const side=i%2?-1:1
  particles.push({x:rand(365,575),y:1070,vx:side*rand(80,320+strength*145),vy:rand(-440-strength*220,-200-strength*100),
   r:rand(0,6),s:rand(.6,1.32),color:pick(["#fff28d","#ffac21","#ffcf4c"]),floor:rand(1130,1320),age:0})
 }
 for(let i=2;i<workers;i++){
  const [x,y,k]=crew[i]
  for(let j=0;j<4+strength*2;j++){
   particles.push({x:x+(i%2?-1:1)*310*k,y:y-12,vx:rand(-420,420)*k,vy:rand(-600,-330)*k*2,
    r:rand(0,6),s:k*1.6,color:'#ffdb53',floor:y,age:0})
  }
 }
 if(!hit.grade)sample('miss',.52)
 else{
  sample(nextWood(),.48)
  if(hit.grade===2)sample('perfect',.17)
  else sample('hit-light',.23)
  if(combo&&combo%10===0)sample('combo',.36,.05)
  else if(hit.lucky||hit.points>=350)sample('coins',.22,.04)
 }
 sound(184,47,hit.grade ? .19:.05,.18);sound(0,0,.13,.13);sound(0,0,.038,.25,.06)
 if(hit.grade)sound(810+Math.min(combo,24)*21,705,.075,.22,.03)
}
function tap(manual=false){
 if(!ready)return
 if(status==='complete'||status==='over'){
  if(now()-phaseTime<.65)return
  if(status==='complete'){if(manual)auto=false;score=best=0;setup(1)}
  else{score=roundStart;setup(stage)}
 }
 if(status==='ready'||status==='intro'){status='playing';drum()}
 strike()
}
document.querySelector('main').addEventListener('pointerdown',e=>{
 if(e.button!==0)return
 e.preventDefault();initAudio();tap(true)
})
button.onclick=e=>{if(!e.detail){initAudio();tap(true)}}
window.addEventListener('keydown',e=>{
 if(e.code==='Space'||e.code==='Enter'){e.preventDefault();if(!e.repeat){initAudio();tap(true)}}
})
function state(){
 return {stage,place:places[Math.floor((stage-1)/4)],score,status,goal,amount,combo,bestCombo:best,workers,timeLeft:+remaining.toFixed(2),beatSeconds:period,modifier:modifier?.name,delivery,feverLeft:status==="playing"?+feverLeft().toFixed(2):0,luckyBeat,event:occasion?.name,judgement:hit?.judge,spirit:hit?.spirit,frame:pose(),autoplay:auto,highScore:high,seed:SEED,maxCombo:best,muted:isMuted()}
}
window.__game={state,autoplay(){auto=true;if(ready&&status!=='playing')tap();return state()}}
function update(dt,t){
 if(status==='clear'&&t-phaseTime>1.28)setup(stage+1)
 if(status==='intro'&&t-phaseTime>.96){if(auto)tap();else{status="playing";drum()}}
 // 멈춤은 타격 연출에만 적용해 판정과 장단을 유지한다 (R6, 2026-12-28).
 const motion=Math.max(0,dt-freeze)
 freeze=Math.max(0,freeze-dt)
 if(hit){
  const before=hit.age
  hit.age+=motion
  if(before<contact&&hit.age>=contact){
   impact()
   if(freeze)hit.age=contact
  }
 }
 if(auto&&(status==='ready'||status==='over'))tap()
 if(status==='playing'){
  if(delivery&&elapsed<arrival&&elapsed+dt>=arrival)sample("fever",.42)
  elapsed+=dt;remaining=Math.max(0,limit-elapsed)
  if(!remaining)finish(false)
  else if(elapsed>=beatTimes[beat+1]){
   beat++;period=beatTimes[beat+1]-beatTimes[beat]
   drum()
   if(auto)strike(beatTimes[beat])
  }
  if(beatPosition()>luckyBeat+.23)luckyBeat=luckyBeats.shift()
  if(beatPosition()>lastBeat+1.23)combo=0
 }
 if(freeze||!motion)return
 dt=motion
 for(const p of particles){
  p.age+=dt;p.vy+=2280*dt;p.y+=dt*p.vy;p.x+=dt*p.vx;p.r+=dt*p.vx*.02
  if(p.y>p.floor){p.y=p.floor;p.vy*=-.3;p.vx*=.61}
 }
 particles=particles.filter(p=>p.age<1.27&&p.x>-25&&p.x<965)
}
function pose(){
 if(!hit)return 0
 if(hit.age<contact)return 1
 if(hit.age<.171)return 2
 if(hit.age<Math.min(.316,period*.86))return 3
 return 0
}
function meter(x,y,width,height,f,color){
 c.beginPath();c.roundRect(x,y,width,height,height/2);paint('#472319','#ffda93',4)
 if(f>0){
  c.beginPath();c.roundRect(x+4,y+4,(width-8)*f,height-8,(height-8)/2);paint(color)
 }
}
function hud(t){
 c.save();c.clip(new Path2D("M18 258 Q5 190 58 200 H270 Q311 179 320 224 L319 278 Q310 321 273 308 H63 Q15 332 18 258Z M575 258 Q563 185 616 200 H873 Q928 176 927 236 V273 Q929 321 880 308 H620 Q571 330 575 258Z"));c.drawImage(sky,0,0);c.restore()
 label('단계 '+stage,171,256,52,'#661307','#661307',1.3,210)
 label('점수 '+score.toLocaleString('ko-KR'),751,256,50,'#661307','#661307',1.1,282)
 const f=remaining/limit
 meter(332,240,231,31,f,f<.25?'#ed3817':'#ffb52c')
 label(Math.ceil(remaining)+'초',448,209,40,'#5e160a',cream,8)
 meter(287,344,366,31,amount/goal,'#ec9a13')
 label('목표 '+amount+' / '+goal+' 알',470,318,35,'#58160c',cream,9)
 eventRibbon(occasion.name,occasion.effect)
 label(modifier.name+' · '+modifier.effect,470,502,34,ink,cream,8,720)
 const ph=status==='playing'?beatPosition()%1:t/period%1
 const pulse=Math.max(0,1-Math.min(ph,1-ph)*5)
 const pressed=status==='playing'?Math.max(0,1-(elapsed-lastTap)*7):0
 if(status==='playing'){
  const soon=beatPosition()>=luckyBeat-.88&&beatPosition()<luckyBeat-.11
  label(soon?'풍년 박자!':combo>1?combo+' 연속 · 신명 +'+hit.spirit:'북소리에 맞춰 탭!',470,1193,41,cream,ink,9,404)
  if(feverLeft())feverHud()
 }
 at(466,1398,0,()=>{
  c.drawImage(seal,-466,-1398)
  if(pulse>.3){
   for(let i=0;i<16;i++)at(0,0,i*Math.PI/8,()=>{
    line('M0 168v'+Math.round(21*pulse),'#fff2a8',6)
   })
  }
  oval(1,2,133+54*(1-ph),132+54*(1-ph),null,'rgba(255,238,136,'+(.5+pulse*.5)+')',5+pulse*5)
 },1+pulse*.037-pressed*.072)
 if(status==='ready')label('금빛 원에 맞춰 탭!',470,1193,37,'#62190e',cream,9)
 if((status==='clear'||status==='complete')&&t-phaseTime<.4)return
 if(status!=='playing'&&status!=='ready'){
  const cleared=status==='clear', intro=status==='intro', done=status==='complete'
  const title=cleared?'풍년이로다!':intro?places[Math.floor((stage-1)/4)]+' · '+stage+'단계':done?'열두 마당 완주!':'시간이 다 됐어요'
  const sub=cleared?'남은 시간 보너스 +'+Math.ceil(remaining)*30:intro?('일꾼 '+workers+'명 · 목표 '+goal+'알'):'점수 '+score.toLocaleString('ko-KR')+'  ·  최고 '+high.toLocaleString('ko-KR')
  const dim=c.createLinearGradient(0,980,0,1230);dim.addColorStop(0,'#36140866');dim.addColorStop(1,'#36140800');c.fillStyle=dim;c.fillRect(0,0,940,1230)
  path('M85 614Q120 613 127 581H813Q820 613 855 614V873Q820 874 813 907H127Q120 874 85 873Z',paper,ink,12)
  path('M100 628Q134 621 140 598H800Q806 621 840 628V860Q806 866 800 890H140Q134 866 100 860Z',null,red,6)
  label(title,470,695,83,'#811a0c','#811a0c',2,651)
  label(sub,470,817,45,ink,cream,4,651)
  if(!intro&&!cleared)label(done?'처음부터 다시':'이 단계 다시 도전',470,1130,51,cream,ink,9)
 }
}
function draw(t){
 c.lineCap=c.lineJoin='round'

 const age=hit?hit.age-contact:10
 const shake=age<0||reduced.matches?0:Math.max(0,1-age/.144)**2*(hit?.lucky?9:hit?.grade===2?6:hit?.grade?3:1)
 const squash=age<0?0:Math.exp(-age*15)*Math.cos(age*30)
 c.drawImage(sky,0,0)
 c.save();c.translate(Math.sin(age*124)*shake,Math.cos(age*149)*shake)
 c.drawImage(grainPile,0,965)
 deliveryLane()
 const frame=pose()
 for(let i=workers-1;i>=2;i--)person(i,frame)
 c.drawImage(log,313,1064,314,132)
 at(470,1083,0,()=>{
  c.drawImage(straw.el,-straw.el.width/2,-straw.el.height+5)
 },1+.12*squash,1-.18*squash)
 person(0,frame);person(1,frame)
 modernLayer()
 if(age>=0&&age<.115&&!reduced.matches){
  c.globalAlpha=(1-age/.115)*.9
  for(let i=0;i<=12;i++)at(470,1083,Math.PI*i/12,()=>{
   const r=84+age*350+(i%3)*11
   path('M'+r+' -6l'+(i%2?41:66)+' 6L'+r+' 6Z','#fffacc','#e09a31',2)
  })
 }
 for(const p of particles){
  c.globalAlpha=Math.min(1,(1.27-p.age)*4)
  grain(p.x,p.y,p.r,p.s,p.color)
 }
 c.restore()
 c.drawImage(ground,0,0)
 if(hit&&age>=0&&age<.48){
  c.globalAlpha=Math.min(1,(.48-age)*7)
  const y=719-125*age
  label(hit.judge,470,y,hit.grade?76:58,hit.grade?red:ink,'#fff1bc',12)
  label((hit.lucky?'대풍년! ':'')+'+'+hit.gained+'알',470,y+74,46,cream,ink,8)
  c.globalAlpha=1
 }
 hud(t)
 c.globalCompositeOperation='multiply';c.globalAlpha=.19;c.drawImage(texture,0,0);c.globalAlpha=1;c.globalCompositeOperation='source-over'
}
let prev=0
// 세로로 긴 화면에서는 캔버스를 위아래로 늘려 레터박스 없이 채운다 (가로 940 기준)
let padY=0
function fit(){
 const r=screenCanvas.getBoundingClientRect()
 const h=Math.max(1672,Math.round(940*r.height/Math.max(1,r.width)))
 if(screenCanvas.height!==h){screenCanvas.height=h}
 padY=(h-1672)/2
}
function frame(){
 const t=now(),dt=Math.min(.1,t-prev);prev=t
 if(!document.hidden||auto){
  update(dt,t);fit()
  if(padY>0&&typeof sky!=='undefined'&&sky){
   const k=Math.min(padY,1672)
   ctx.save();ctx.translate(0,padY);ctx.scale(1,-1);ctx.drawImage(sky,0,0,940,k,0,0,940,k);ctx.restore()
   ctx.save();ctx.translate(0,padY+1672);ctx.scale(1,-1);ctx.drawImage(sky,0,1672-k,940,k,0,-k,940,k);ctx.drawImage(ground,0,1672-k,940,k,0,-k,940,k);ctx.restore()
  }
  ctx.save();ctx.translate(0,padY);draw(t);ctx.restore()
 }
 requestAnimationFrame(frame)
}
score=best=0;status='loading';stage=1;remaining=0
function loadImage(img,url){
 return new Promise((resolve,reject)=>{
  img.onload=resolve;img.onerror=reject;img.src=url
 })
}
initAudio(false)
Promise.all([loadImage(mock,'mock.webp'),...sheets.map((img,i)=>loadImage(img,'worker'+(i+1)+'.webp'))]).then(()=>{
 scenery();log=logArt();setup(1);ready=true;frame()
}).catch(()=>label('그림 파일을 확인해 주세요',470,836,54))
