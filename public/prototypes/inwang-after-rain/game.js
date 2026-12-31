'use strict'
const canvas=$('canvas'),c=canvas.getContext('2d'),card=$('dialog')
function layer(w,h,read=false){
 const el=document.createElement('canvas');el.width=w;el.height=h
 return el.getContext('2d',{willReadFrequently:read})
}
const fog=layer(200,260,true),veil=layer(400,520),paint=layer(400,520)
// 2026-12-29: 투명 PNG를 WebP로 줄이고(2.0MB→0.5MB), 첫 화면에 필요한 그림만 기다린다. 뒤 시대 배경·움직이는 그림은 뒤에서 받는다.
const art=['0.webp','629.webp','objects.webp','mist.webp','seoul.webp','future.webp','fantasy.webp','loop.webp','eras.webp'].map(src=>{
 const img=new Image();img.src='art/'+src;return img
})
const FIRST=[0,1,2,3,8]
// 병맛 그림 8종은 6프레임 고리 그림(200px 칸). 반 박마다 한 프레임씩 넘어가 곡과 같이 움직인다.
const anims={}
function loadAnims(){
 for(const i of [9,13,14,17,18,21,22,23]){const img=new Image();img.src='art/anim/'+i+'.webp';anims[i]=img}
}
const red='#a33622',ink='#26221e',paper='#f8f1e7',period=MUSIC.period,lastStage=16
const names=['바위','소나무','정자','성문','폭포','찰칵!',null,null,null,
 '과거 보러 급행','갓','지하철','아파트','이번 역은 어흥','옥상에 정자 한 채',
 '비행차','공중 정거장','떡 왔습니다','학은 충전 중','하늘섬','청룡',
 '이사 가는 중','브이!','누가 지우래','거꾸로 인왕산']
// R3 (2026-12-29) 1~2 조선, 3 서울, 4 미래 → 웜홀, 5 판타지, 6 화가. 7~11, 12~16은 다섯 시대를 한 단계씩 반복.
const eras=[
 {name:'조선',bg:0,normal:[10,0,1,2,3,4],odd:[9],lines:['인왕산에 비가 개고','또 과거를 보러?','이번엔 급제했나?']},
 {name:'서울',bg:4,normal:[11,12,1,3],odd:[13,14],lines:['산 아래가… 서울?','호랑이도 출근 중','막차도 만석']},
 {name:'2097년',bg:5,normal:[15,16,12],odd:[17,18],lines:['…2097년?','떡이 아직도 따뜻해','배송지 오류']},
 {name:'용궁 위 하늘',bg:6,normal:[19,20,4,2],odd:[21,22],lines:['용이 사는 하늘','거북이도 이사철','용도 집을 샀다']},
 {name:'뒤집힌 인왕산',bg:7,normal:[24,1,0,2],odd:[23],lines:['저쪽도 지우고 있다','화가가 화났다','마지막 한 획']}
]
const eraIndex=n=>n<=2?0:(n-2)%5
const eraAt=n=>eras[eraIndex(n)]
const cycle=n=>Math.max(0,Math.floor((n-2)/5))
const oddities=new Set(eras.flatMap(e=>e.odd))
const outgoing=layer(400,520),vortex=layer(400,520)
let turning=false
let stage=1,score=0,high=+pref('record')||0,status='loading',combo=0,maxCombo=0,goal,revealed=0,
 timeLeft,limit,elapsed,modifier,targets=[],photo,beat,hit,freeze=0,shake=0,auto=false,stroke,pops=[],

 trail=[],drops=[],words=[],between=0,regen,eventDone,flyY,droneX,windY,hand,pressure,scan,clock=0
const left=()=>targets.filter(t=>!t.found)
function state(){
 return {stage,era:eraAt(stage).name,score,status,combo,maxCombo,revealed,goal,targetsLeft:left().length,timeLeft,seed:SEED,modifier,muted}
}
window.__game={state,autoplay(){
 auto=true
 if(status==='ready')start()
 else if(card.open)restart()
 return state()
}}
const rects=[[12,60,233,188],[264,16,244,234],[520,32,235,217],
 [10,299,246,198],[268,267,226,244],[510,266,248,239],
 [18,546,240,196],[284,539,194,200],[512,526,244,229],
 ...Array.from({length:16},(_,i)=>[i%4*200,Math.floor(i/4)*200,200,200])]
const tx=t=>Math.min(396-targetWidth(t)/2,Math.max(4+targetWidth(t)/2,t.x))
function targetWidth(t){
 if(oddities.has(t.i))return Math.min(150,112+eraIndex(stage)*8+cycle(stage)*10)
 return t.i===10?52:t.i===5?78:t.i>=9?90:68
}
function sprite(ctx,i,x,y,w){
 const [a,b,d,e]=rects[i],h=w*e/d,m=anims[i]
 if(m&&m.complete&&m.naturalWidth){
  const f=((Math.floor(bt()/(period/2))%6)+6)%6
  ctx.drawImage(m,f*200,0,200,200,x-w/2,y-h/2,w,h);return
 }
 ctx.drawImage(art[i>=9?8:2],a,b,d,e,x-w/2,y-h/2,w,h)
}
function haze(ctx,x,y,r,color){
 const g=ctx.createRadialGradient(x,y,0,x,y,r)
 g.addColorStop(0,color);g.addColorStop(ctx===fog?.52:.13,color);g.addColorStop(1,color.slice(0,7)+'00')
 ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)
}
function setup(){
 const rng=stageRng(stage)
 modifier=['산바람','소나기','짙은 안개','해 질 녘'][Math.floor(rng()*4)]
 // R2 (2026-12-28)   단계   초    목표%   표적   기본 재생률(/s)
 //                    1   23.35    60     3      .040
 //                    4   21.4     65     3      .058
 //                    8   10.4     75     6      .218
 //                   12    7.8     85     8      .378
 //                   16    5.2     95    10      .538
 pressure=Math.max(0,stage-4)
 goal=Math.round(60+Math.min(3,stage-1)*5/3+pressure*2.5)/100
 limit=timeLeft=pressure?13-pressure*.65:24-stage*.65
 regen=.034+stage*.006+pressure*.034+(modifier==='짙은 안개'?.025+pressure*.025:0)
 elapsed=revealed=combo=scan=0;hit=beat=-1;eventDone=false;droneX=null
 hand={x:200,y:380,next:.35,rng:mulberry32(SEED*317+stage)}
 flyY=230+rng()*220;windY=170+rng()*360
 trail=[];drops=[];words=[];stroke=null
 turning=false
 const era=eraAt(stage),spots=[],types=era.normal.slice()
 const jokes=era.odd.slice()
 if(cycle(stage)&&jokes.length===1)jokes.push(eraIndex(stage)===4?9:23)
 for(let j=0;j<4;j++)for(let i=0;i<3;i++)spots.push({x:Math.min(338,Math.max(62,65+133*i+rng()*32-16)),y:188+j*122+rng()*8-4}) // 가장자리에서 그림이 잘리지 않게
 function pick(arr){return arr.splice(Math.floor(rng()*arr.length),1)[0]}
 const count=pressure?4+Math.floor(pressure/2):3
 const special=[jokes.shift()]
 if(count===3&&jokes.length&&rng()<.5)special[0]=jokes[0]
 if(jokes.length&&count>=4)special.push(pick(jokes))
 targets=Array.from({length:count},(_,j)=>{
  const i=special[j]??(types.length?pick(types):era.normal[Math.floor(rng()*era.normal.length)])
  return {...pick(spots),i}
 })
 photo={...pick(spots),i:5}
 fog.globalCompositeOperation='source-over';fog.fillStyle='white';fog.fillRect(0,0,200,260)
 veil.clearRect(0,0,400,520)
 const g=veil.createLinearGradient(0,0,0,520)
 for(const [p,a] of [[0,0],[.22,.1],[.62,.32],[.88,.5],[1,.04]])g.addColorStop(p,'rgba(250,245,236,'+a+')')
 veil.fillStyle=g;veil.fillRect(0,0,400,520)
 veil.globalAlpha=modifier==='짙은 안개'?.85:.56
 for(let j=0;j<3;j++)veil.drawImage(art[3],-rng()*230,85+j*154,660,225)
 veil.globalAlpha=1
 for(const t of [...targets,photo]){
  veil.save();veil.translate(t.x,t.y-100);veil.scale(1.8,.85)
  haze(veil,0,0,73,'#faf6eeb0');veil.restore()
 }
 const fade=veil.createLinearGradient(0,0,0,520)
 fade.addColorStop(0,'#fff0');fade.addColorStop(.08,'#fff');fade.addColorStop(.9,'#fff');fade.addColorStop(1,'#fff0')
 veil.globalCompositeOperation='destination-in';veil.fillStyle=fade;veil.fillRect(0,0,400,520)
 veil.globalCompositeOperation='source-over'
}
const bt=()=>beatClock(elapsed)
function start(){
 status='playing';beat=0;rhythm(0,stage,0)
}
function restart(){
 card.close();score=maxCombo=0;stage=1;setup();status='ready'
 musicLevel(1)
 if(auto)start()
}
function splash(t){
 for(let j=0;j<20;j++){
  const a=Math.random()*6.283,v=20+Math.random()*90
  drops.push({x:t.x,y:t.y,vx:v*Math.cos(a),vy:v*Math.sin(a),r:1+Math.random()*4,life:.65})
 }
}
function say(text,x,y,target=false){
 if(target){
  const edge=12+text.length*9
  x=Math.min(400-edge,Math.max(edge,x))
  y=Math.max(128,y)
  const shift=y>475?-30:30
  while(words.some(w=>w.target&&Math.abs(w.y-y)<30&&Math.abs(w.x-x)<(w.text.length+text.length)*9)){
   y+=shift
  }
 }
 if(y===594)words=words.filter(w=>w.y!==594)

 words.push({text,x:Math.min(346,Math.max(54,x)),y,target,life:target?.8:1})
}
function begin(x,y,id){
 if(status==='ready')start()
 if(status!=='playing')return
 const b=bt(),n=Math.round(b/period),off=b-n*period,good=Math.abs(off)<.135&&hit!==n
 if(good){
  hit=n;maxCombo=Math.max(maxCombo,++combo);score+=25*combo
  freeze=.04;shake=.115;buzz(25);play('perfect',.32)
  // 박에 맞춘 획은 붉은 낙관이 찍히고 먹 고리가 퍼진다 (2026-12-29)
  pops.push({kind:'ring',x,y,life:.5,max:.5})
  let sx=Math.min(352,Math.max(48,x)),sy=Math.max(140,y-56)
  if(words.some(w=>Math.abs(w.y-sy)<40&&Math.abs(w.x-sx)<50+w.text.length*9))sy+=sy<560?80:-80 // 점수 글자와 겹치지 않게
  pops.push({kind:'seal',x:sx,y:sy,text:['좋다','얼쑤','옳지','지화자'][combo%4],life:.62,max:.62})
  if(combo%4===0){
   play('combo')
   pops.push({kind:'tier',text:combo>=12?'바람 신선 ×'+combo:combo>=8?'큰바람 ×'+combo:'장단 탔다 ×'+combo,life:1.1,max:1.1})
  }
  say('바람 장단 ×'+combo,200,594)
 }else{
  if(combo)play('miss',.22)
  combo=0
  if(hit!==n)pops.push({kind:'hint',x:Math.min(340,Math.max(60,x)),y:Math.max(150,y-40),text:off<0?'조금 빠름':'조금 늦음',life:.55,max:.55})
 }
 play('wind'+wind++%3,.31)
 stroke={x,y,id,good,start:elapsed}
 move(x,y)
}
function sweep(x,y,u,v,r){
 fog.globalCompositeOperation='destination-out'
 const steps=Math.ceil(Math.hypot(u-x,v-y)/(r*.32))||1
 for(let j=0;j<=steps;j++)haze(fog,(x+(u-x)*j/steps)/2,(y-100+(v-y)*j/steps)/2,r/2,'#ffffff')
 trail.push({x,y,u,v,r,life:.42})
}
function move(x,y){
 const s=stroke,dx=x-s.x,dy=y-s.y
 // 한 번 맞춘 뒤 계속 누르고 있어도 다음 장단까지 강풍이 이어지지 않게 한다 (R2).
 const strong=s.good&&elapsed-s.start<(pressure?.48:.62) // 초반도 한 박 남짓만 강풍: 박마다 다시 맞추게 (2026-12-29)
 const k=(strong?32:7)/Math.max(12,Math.hypot(dx,dy))
 fog.globalAlpha=strong?1:Math.max(.035,Math.exp(-pressure*.56))
 sweep(s.x,s.y,x+k*dx,y+k*dy,strong?84:Math.max(26,49-pressure*3))
 fog.globalAlpha=1
 s.x=x;s.y=y
}
function measure(){
 const pixels=fog.getImageData(0,0,200,260).data
 let sum=0
 for(let i=3;i<pixels.length;i+=4)sum+=pixels[i]
 revealed=1-sum/(255*200*260)
 for(const t of [...left(),photo]){
  if(t.found)continue
  let density=0
  for(let j=-8;j<=8;j+=4)for(let i=-8;i<=8;i+=4)
   density+=pixels[4*((Math.floor(t.y/2)-50+j)*200+Math.floor(t.x/2)+i)+3]
  if(density>25*255*.23)continue
  t.found=true;splash(t);buzz(17)
  const bonus=t===photo?500:150
  const odd=oddities.has(t.i)
  score+=bonus;play(odd?'silly':t===photo?'shutter':'reveal')
  const [,,w,h]=rects[t.i]
  const cy=t.y-targetWidth(t)*h/w/2-18
  pops=pops.filter(p=>p.kind!=='seal'||Math.abs(p.y-cy)>45||Math.abs(p.x-tx(t))>110) // 새 이름표를 도장이 가리지 않게
  say(odd?'「'+names[t.i]+'」':names[t.i]+' +'+bonus,tx(t),cy,true)
 }
 if(revealed>=goal||!left().length){
  score+=Math.round(300+timeLeft*20);play('clear');stroke=null
  if(stage===lastStage)finish('complete')
  else{status='clear';between=1.25;droneX=null}
 }else if(!timeLeft)finish('over')
}
function finish(result){
 status=result;auto=false;musicLevel(.45)
 if(status==='over')play('fail')
 high=Math.max(score,high);pref('record',high)
 const grade=result==='complete'?'S':stage>=10?'A':stage>=5?'B':'C'
 $('h2').textContent=result==='complete'?'인왕산이 맑게 갰습니다':'다시 안개가 내렸습니다'
 $('strong').textContent=grade+' · '+score.toLocaleString()+'점'
 $('dl').innerHTML=[['도달 시대',eraAt(stage).name],['도달 단계',stage],['최대 콤보',maxCombo],['최고 기록',high.toLocaleString()+'점'],['판 번호',SEED]].map(([k,v])=>'<dt>'+k+'</dt><dd>'+v+'</dd>').join('')
 $('output').textContent='';card.showModal()
}
card.oncancel=e=>e.preventDefault()
$('#again').onclick=()=>{unlock();play('tap');restart()}
$('#share').onclick=async()=>{
 const url=location.protocol==='file:'?'?seed='+SEED:location.href.split(/[?#]/)[0]+'?seed='+SEED
 const text='인왕 비 갠 뒤 '+stage+'단계 · '+eraAt(stage).name+'까지 지움 · 판 번호 '+SEED+' · '+$('strong').textContent+' — 같은 판에 도전해 봐!'
 try{if(navigator.share&&location.protocol!=='file:'){await navigator.share({title:'인왕 비 갠 뒤',text,url});return}}catch(e){if(e.name==='AbortError')return}
 try{await navigator.clipboard.writeText(text+' '+url);$('output').textContent='도전장을 복사했어요'}catch{$('output').textContent=url}
}
function point(e){const b=canvas.getBoundingClientRect(),r=canvas.width/b.width;return [((e.clientX-b.left)*r-view.x)/view.k,((e.clientY-b.top)*r-view.y)/view.k]}
canvas.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0||status==='loading')return
 unlock();auto=false;hand.aim=null;canvas.setPointerCapture(e.pointerId);begin(...point(e),e.pointerId)
}
canvas.onpointermove=e=>{if(stroke?.id===e.pointerId)move(...point(e))}
canvas.onpointerup=canvas.onlostpointercapture=canvas.onpointercancel=e=>{if(stroke?.id===e.pointerId)stroke=null}
function bot(dt){
 const h=hand
 if(!h.aim){
  const t=left()[0]
  if(!t)return
  const x=t.x-42,y=t.y+48*(h.rng()-.5)
  const ready=Math.max(h.next,elapsed+Math.hypot(x-h.x,y-h.y)/460)
  const d=bt()-elapsed,onBeat=Math.ceil((ready+d)/period)*period-d
  h.aim={x,y,at:h.rng()<.6?onBeat+h.rng()*.1:ready+h.rng()*.25}
 }
 const {x,y,at}=h.aim
 if(elapsed<at){
  const k=Math.min(1,460*dt/(Math.hypot(x-h.x,y-h.y)||1))
  h.x+=(x-h.x)*k;h.y+=(y-h.y)*k
  return
 }
 if(stroke?.id!=='bot')begin(h.x,h.y,'bot')
 h.x=Math.min(x+100,h.x+380*dt)
 move(h.x,h.y)
 if(h.x>=x+100){stroke=null;h.aim=null;h.next=elapsed+.17}
}
function update(dt){
 clock+=dt
 for(const a of [trail,drops]){
  for(const p of a)p.life-=dt
  while(a.length&&a[0].life<=0)a.shift()
 }
 words=words.filter(p=>(p.life-=dt)>0)
 pops=pops.filter(p=>(p.life-=dt)>0)
 if(status==='clear'){
  between-=dt
  if(!turning&&between<=1){
   turning=true
   if(eraIndex(stage)===2)words=[] // 웜홀 전에 남은 점수 글자 지움
   play(eraIndex(stage)===2?'wormhole':'era',.4)
  }
  if(between<=0){
   stage++;setup();start()
   if(eraIndex(stage)===2)play('future')
   if(eraIndex(stage)===3){play('era',.24);play('fantasy')}
  }
  return
 }
 if(status!=='playing')return
 elapsed+=dt;timeLeft=Math.max(0,limit-elapsed)
 startMusic()
 const b=bt(),n=Math.floor(b/period)
 if(n>beat){beat=n;rhythm(n,stage,combo)}
 if(combo&&b>period*(hit+1)+.135){combo=0;play('miss',.18)}
 if(auto)bot(dt)
 scan+=dt
 if(scan>=.05||!timeLeft){
  fog.globalCompositeOperation='source-over';fog.fillStyle='rgba(255,255,255,'+(1-Math.exp(-regen*scan))+')';fog.fillRect(0,0,200,260)
  scan=0
  if(!eventDone&&modifier==='소나기'&&elapsed>=limit*(.5-pressure*.015)){
   eventDone=true;fog.fillStyle='rgba(255,255,255,'+(.67+pressure*.025)+')';fog.fillRect(0,0,200,260);play('fog-close');say('소나기!',200,380)
  }
  if(!eventDone&&modifier==='산바람'&&elapsed>2){
   eventDone=true;sweep(0,windY,400,windY-75,65);play('wind1')
  }
  if(stage%2===0&&elapsed>1.1&&elapsed<5.1){
   const x=(elapsed-1.1)*125-50
   if(droneX===null)play('drone',.22)
   sweep(droneX??x,flyY,x,flyY,40);droneX=x
  }else droneX=null
  measure()
 }
}
function label(text,x,y,size,color=ink,align='center',halo=false){
 c.font='bold '+size+'px AppleMyungjo,"바탕",serif'
 c.textAlign=align;c.textBaseline='middle'
 if(halo){c.strokeStyle='#faf4ebe6';c.lineJoin='round';c.lineWidth=4;c.strokeText(text,x,y)}
 c.fillStyle=color;c.fillText(text,x,y)
}
function dot(x,y,r,color){
 c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
}
function landscape(n){
 const bg=eraAt(n).bg
 if(!bg){c.drawImage(art[n%2?0:1],0,0,400,800);return}
 const img=art[bg]
 c.drawImage(art[0],0,0,400,800)
 c.drawImage(img,0,100,400,520)
}
function whirl(p){
 const ctx=vortex
 // file:// paintings block pixel readback. Rotate clipped disks, feathering their outer edge into ink (R3, 2026-12-29).
 ctx.setTransform(1,0,0,1,200,260)
 ctx.globalAlpha=1
 ctx.fillStyle=paper;ctx.fillRect(-200,-260,400,520)
 const scale=1-.78*p**3
 ctx.scale(scale,scale)
 for(let r=330;r>0;r-=10){ // 원판 83장→33장: 폰에서 웜홀이 끊기지 않게 (2026-12-29)
  ctx.save();ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.clip()
  ctx.rotate(p*p*12*(1-r/330)**2)
  ctx.drawImage(outgoing.canvas,-200,-260)
  ctx.restore()
 }
 // R3 수정: 검은 사각 대신 먹 소용돌이 팔 + 가운데 먹점, 가장자리는 종이로 번짐
 ctx.globalAlpha=Math.min(1,p*2.5)
 ctx.lineCap='round'
 for(let k=0;k<5;k++){
  ctx.beginPath()
  for(let a=0;a<9;a+=.08){
   const r=310*Math.exp(-a*.33),th=a+k*Math.PI*2/5+p*p*9
   a?ctx.lineTo(r*Math.cos(th),r*Math.sin(th)):ctx.moveTo(r*Math.cos(th),r*Math.sin(th))
  }
  ctx.strokeStyle='rgba(38,34,30,.28)';ctx.lineWidth=26;ctx.stroke()
  ctx.strokeStyle='rgba(38,34,30,.55)';ctx.lineWidth=7;ctx.stroke()
 }
 const core=ctx.createRadialGradient(0,0,0,0,0,40+150*p*p)
 core.addColorStop(0,ink);core.addColorStop(.55,'#26221ee0');core.addColorStop(1,'#26221e00')
 ctx.fillStyle=core;ctx.fillRect(-330,-330,660,660)
 ctx.setTransform(1,0,0,1,200,260)
 const edge=ctx.createRadialGradient(0,0,105,0,0,205)
 edge.addColorStop(0,'#f8f1e700');edge.addColorStop(1,paper)
 ctx.globalAlpha=1;ctx.fillStyle=edge;ctx.fillRect(-200,-260,400,520)
 c.globalAlpha=Math.min(1,(1-p)*3)
 c.drawImage(ctx.canvas,0,100)
}
function transition(){
 const p=1-between,worm=eraIndex(stage)===2
 outgoing.drawImage(canvas,view.x,view.y+100*view.k,400*view.k,520*view.k,0,0,400,520)
 landscape(stage+1)
 c.save()
 c.beginPath();c.rect(0,100,400,520);c.clip()
 if(worm){
  whirl(p)
 }else{
  c.globalAlpha=1-p*p
  c.drawImage(outgoing.canvas,0,100-70*p)
 }
 c.restore()
 if(p>.45){
  c.save();c.globalAlpha=Math.min(1,(p-.45)*7)
  haze(c,200,358,170,'#faf4eaf5')
  label('「'+eraAt(stage+1).lines[cycle(stage+1)]+'」',200,348,26,ink,'center',true)
  label((stage+1)+'단계  ·  '+eraAt(stage+1).name,200,389,17,red,'center',true)
  c.restore()
 }
}
function render(){
 if(view.y>0||view.x>0){c.save();c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,canvas.width,canvas.height);c.restore()}
 c.save()
 landscape(stage)
 if(shake>0)c.translate(2*Math.sin(shake*130),2*Math.cos(shake*110))
 for(const t of [...targets,photo]){
  if(!t.found)continue
  haze(c,t.x,t.y,47,'#faf4e6b5')
  sprite(c,t.i,tx(t),t.y,targetWidth(t))
 }
 paint.globalCompositeOperation='source-over'
 paint.clearRect(0,0,400,520);paint.drawImage(veil.canvas,0,0)
 paint.globalCompositeOperation='destination-in';paint.drawImage(fog.canvas,0,0,400,520)
 c.drawImage(paint.canvas,0,100)
 if(modifier==='해 질 녘'){c.fillStyle='#27222125';c.fillRect(0,0,400,800)}
 for(const t of left()){
  const pulse=(clock%1.6)/1.6
  c.globalAlpha=.55*(1-pulse);sprite(c,8,t.x,t.y,18+pulse*30);c.globalAlpha=1
  dot(t.x,t.y,6,paper);dot(t.x,t.y,4,red)
 }
 if(!photo.found){
  c.globalAlpha=.32;sprite(c,5,photo.x,photo.y,48);c.globalAlpha=1
 }
 if(droneX!==null)sprite(c,6,droneX,flyY+Math.sin(clock*8)*4,68)
 for(const p of trail){
  c.globalAlpha=p.life*.45;c.lineCap='round'
  for(let j=-1;j<=1;j++){
   c.strokeStyle=j?ink:paper;c.lineWidth=j?1:p.r*.19
   c.beginPath();c.moveTo(p.x,p.y+j*5);c.quadraticCurveTo((p.x+p.u)/2,p.y+j*10,p.u,p.v+j*3);c.stroke()
  }
 }
 for(const p of drops){
  const a=.65-p.life
  c.globalAlpha=p.life;dot(p.x+p.vx*a,p.y+p.vy*a+70*a*a,p.r,ink)
 }
 c.restore()
 if(turning)transition()
 label('단계 '+stage,18,34,25,ink,'left')
 label('걷힌 비율 '+Math.floor(revealed*100)+'%',382,34,23,ink,'right')
 c.fillStyle='#49383033';c.fillRect(20,60,360,2)
 c.fillStyle=red;c.fillRect(20,60,360*timeLeft/limit,2)
 label(Math.ceil(timeLeft)+'초',20,81,16,red,'left')
 label(eraAt(stage).name+' · '+modifier,200,81,15,'#60544a')
 label(score.toLocaleString()+'점',380,81,16,ink,'right')
 const bb=status==='ready'?clock:bt(),phase=((bb%period)+period)%period/period,bar=((Math.floor(bb/period)%4)+4)%4
 const r=54+32*(1-phase)
 sprite(c,8,200,678,r)
 dot(200,678,phase<.18?11:5,red)
 // 한 마디 네 박: 지금 박이 붉게 커진다
 if(status==='playing'&&phase<.2){
  // 박마다 화면 테두리가 먹빛으로 숨쉰다, 콤보가 쌓이면 붉게
  c.save();c.globalAlpha=(1-phase/.2)*(combo>=4?.55:.32);c.strokeStyle=combo>=4?red:ink;c.lineWidth=combo>=8?14:9
  c.strokeRect(4,4,392,792);c.restore()
 }
 sprite(c,7,368,684,28)
 label('목표 '+Math.round(goal*100)+'%  또는  표적 '+(targets.length-left().length)+' / '+targets.length,200,627,16,ink,'center',true)
 label(status==='ready'?'화면을 문질러 바람을 보내세요':combo?'바람 장단  × '+combo:'먹 원이 작아질 때 한 획',200,746,21,combo?red:ink)
 if(status==='ready')label('붉은 점을 찾아보세요',200,775,14,'#6a5a48')
 else for(let j=0;j<4;j++)dot(152+j*32,776,j===bar?(phase<.25?8:6):3.5,j===bar?red:'#8a7a6a')
 c.save()
 if(!turning||between>.55)for(const p of words){
  const y=p.target?Math.max(115,p.y-12*(1-p.life/.8)):p.y-38*(1-p.life)
  c.globalAlpha=Math.min(1,p.life*3)
  label(p.text,p.x,y,18,red,'center',true)
 }
 c.restore()
 for(const p of pops){
  const a=p.life/p.max,g=1-a
  c.save();c.globalAlpha=Math.min(1,a*2.2)
  if(p.kind==='ring'){c.strokeStyle=red;c.lineWidth=5*a+1;c.beginPath();c.arc(p.x,p.y,18+g*90,0,6.283);c.stroke()}
  else if(p.kind==='seal'){
   const k=g<.15?1.7-g*4.7:1
   c.translate(p.x,p.y-g*18);c.rotate(-.12);c.scale(k,k)
   c.fillStyle=red;c.fillRect(-40,-21,80,42);c.strokeStyle=paper;c.lineWidth=2;c.strokeRect(-36,-17,72,34)
   label(p.text,0,1,23,paper,'center')
  }
  else if(p.kind==='hint')label(p.text,p.x,p.y-g*14,17,'#6a5a48','center',true)
  else{const k=g<.12?1.5-g*4.2:1;c.translate(200,300);c.scale(k,k);label(p.text,0,0,34,red,'center',true)}
  c.restore()
 }
}
// 2026-12-29: 가로세로를 같은 배율로 맞춘다(그림이 세로로 늘어나지 않게). 남는 띠는 종이색 바탕.
let view={k:1,x:0,y:0}
function fit(){
 const b=canvas.getBoundingClientRect(),d=Math.min(3,devicePixelRatio||1)
 canvas.width=Math.round(b.width*d);canvas.height=Math.round(b.height*d)
 const k=Math.min(canvas.width/400,canvas.height/800)
 view={k,x:(canvas.width-400*k)/2,y:(canvas.height-800*k)/2}
 c.setTransform(k,0,0,k,view.x,view.y)
}
let previous=performance.now()
function frame(now){
 const dt=Math.min(.12,(now-previous)/1000);previous=now
 if(!document.hidden||auto){
  shake-=dt;update(dt)
  if(freeze>0)freeze-=dt
  else render()
 }
 requestAnimationFrame(frame)
}
addEventListener('resize',fit)
Promise.all(FIRST.map(i=>art[i].decode())).then(()=>{
 fit();setup();status='ready';if(auto)start();requestAnimationFrame(frame)
 setTimeout(loadAnims,300)
})
