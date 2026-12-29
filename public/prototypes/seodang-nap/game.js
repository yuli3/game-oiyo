'use strict'
const card=$('dialog'),main=$('main'),period=MUSIC.period
// 2026-12-28 첫 네 단계은 경고 동작을 익히고 후반은 박자 보너스로 시간 단축.
// 단계별 [목표점, 제한초, 기본 예고ms, 가짜%, 연속%, 고자질%]
const levels=[
 [390,12,1150,0,0,0],[450,12,1050,0,0,0],[490,12,960,0,0,0],[510,12,880,0,0,0],
 [535,11,780,10,0,0],[550,11,710,12,5,0],[570,11,650,14,8,5],[585,11,580,15,9,7],
 [600,11,530,16,12,9],[610,11,485,17,13,10],[620,11,450,18,14,12],[630,11,420,19,15,14],
 [635,11,400,20,16,16],[640,11,390,21,17,18],[650,11,380,22,18,20],[660,11,370,23,19,21],
 [670,11,360,24,20,22],[675,11,350,25,21,23],[680,11,340,26,22,24],[685,11,335,27,23,25],
 [690,11,330,28,24,26],[700,11,325,29,25,27],[710,11,320,30,26,28],[720,11,315,31,27,29],
 [730,11,310,32,28,30]]
const cues=['헛기침…','책장을 넘긴다…','안경을 고친다…','회초리를 든다…','옆자리의 고자질!']
const sounds=['sneeze','page','rustle','tap','giggle']
let bonus=0,stage=1,score=0,status='ready',combo=0,maxCombo=0,lives=3,goal,progress,timeLeft,modifier,teacher,
 high=+pref('record')||0,auto=false,held=false,holdTime=0,elapsed,beat,lastHit,phaseTime,rng,botRng,
 reaction,fake,chain,cue,phoneAt,phone,freeze=0,shock=0,between=0,notice='',ttl=0,base=0,points=0,hitFx=0
const bt=()=>beatClock(elapsed)
function state(){
 return {stage,score,status,combo,maxCombo,lives,goal,progress,timeLeft,seed:SEED,modifier,teacher,muted}
}
function prepare(){
 rng=stageRng(stage);botRng=stageRng(stage+1000)
 ;[goal,timeLeft]=levels[stage-1]
 base=score;progress=points=elapsed=phone=shock=ttl=0
 beat=lastHit=-1;chain=false;cue=0
 phoneAt=stage===2||rng()<.36?2.5+rng()*1.4:Infinity
 reading()
}
function reading(){
 teacher='reading';modifier='normal'
 phaseTime=chain?.32+rng()*.23:1.55+rng()*.85+Math.max(0,6-stage)*.14
 react()
}
function react(){
 reaction=.25+botRng()*.15
 if(botRng()<.055)reaction+=.32+botRng()*.22
}
function change(){
 const [,,ms,bluff,double,tattle]=levels[stage-1]
 if(teacher==='reading'){
  teacher='cue'
  cue=rng()*100<tattle?4:Math.floor(rng()*4)
  fake=!chain&&cue!==4&&rng()*100<bluff
  const fast=chain||stage>=8&&rng()<.17
  modifier=cue===4?'giggle':chain?'double':fast?'quick':['cough','page','glasses','cane'][cue]
  phaseTime=ms/1000*(.92+rng()*.19)*(fast?.81:1)
  play(sounds[cue],.68);react()
 }else if(teacher==='cue'&&!fake){
  teacher='looking';phaseTime=.66+rng()*.41
  chain=!chain&&rng()*100<double
  if(held)caught()
 }else{
  if(teacher==='cue')flash('휴, 가짜 신호!',.47)
  reading()
 }
}
function flash(msg,t=.5){notice=msg;ttl=t}
function caught(){
 held=false;lives--;combo=0;shock=.55;freeze=.105
 play('rod',.95);buzz([60,30,55]);flash('딱!   −1 ♥')
}
function mult(){return (1+Math.min(holdTime*.26,.8))*(1+Math.min(combo,10)*.06)}
function input(down){
 if(status!=='playing'||held===down||shock>0||!lives)return
 if(down&&teacher==='looking'){caught();return}
 held=down;holdTime=0
 const b=bt(),near=Math.round(b/period),off=b-near*period
 if(near!==lastHit&&Math.abs(off)<.115){
  lastHit=near;maxCombo=Math.max(maxCombo,++combo)
  play(combo%4?'perfect':'combo',.27);buzz(15)
  // 박에 맞으면 박 고리가 터지고, 네 박마다 큰 칭찬 (2026-12-29)
  hitFx=.4
  if(combo%4===0){flash((combo>=12?'신선 꿀잠':combo>=8?'꿀잠 장단':'장단 탔다')+'!  × '+combo,.8);if(combo>=8)play('coins',.18)}
  else flash('장단 졸기  × '+combo,.42)
 }else{
  if(combo)play('miss',.15)
  combo=0;play('rustle',.28)
  if(near!==lastHit&&Math.abs(off)<.3)flash(off<0?'조금 빠름':'조금 늦음',.4)
 }
}
function start(){status='playing';prepare()}
function restart(){musicLevel(1);card.close();stage=1;score=combo=maxCombo=freeze=0;lives=3;start()}
window.__game={state,autoplay(){
 unlock();auto=true
 if(card.open)restart()
 else if(status==='ready')start()
 return state()
}}
function update(dt){
 if(freeze>0){freeze-=dt;return}
 if(status==='clear'){
  if((between-=dt)<=0){
   if(stage===levels.length)finish('complete')
   else{stage++;start();if(pointer!==null&&!auto)input(true)}
  }
  return
 }
 if(status!=='playing')return
 ttl-=dt;shock-=dt;hitFx-=dt
 if(lives===0){if(shock<=0)finish('over');return}
 elapsed+=dt;timeLeft=Math.max(0,timeLeft-dt)
 startMusic()
 {const n=Math.floor(bt()/period);if(n>beat){beat=n;rhythm(n,stage,combo)}}
 if(elapsed>=phoneAt&&teacher==='reading'){
  phoneAt=Infinity;phaseTime+=1.55;phone=1.55;modifier='phone'
  play('phone');flash('알림 찬스!  × 1.5',.8)
 }
 if(phone>0&&(phone-=dt)<=0)modifier='normal'
 if((phaseTime-=dt)<=0)change()
 if(auto&&(reaction-=dt)<=0)input(teacher==='reading')
 if(held){
  holdTime+=dt;points+=dt*100*mult()*(phone>0?1.5:1)
  progress=Math.min(goal,Math.floor(points));score=base+progress
 }
 if(progress===goal){
  bonus=Math.floor(timeLeft*10);score+=bonus
  status='clear';between=.83;held=false;ttl=0;play('clear');buzz(20)
  if(stage%5===0)play('coins',.22)
 }else if(!timeLeft)finish('over')
}
function finish(result){
 status=result;auto=false;held=false;pointer=null;musicLevel(.45)
 if(status==='over')play('fail')
 high=Math.max(score,high);pref('record',high)
 const grade=result==='complete'?'S':stage>=14?'A':stage>=7?'B':'C'
 $('h2').textContent=result==='complete'?'서당 졸업!':lives?'시간이 다 됐어요':'훈장님께 들켰어요!'
 $('strong').textContent=grade+' · '+score.toLocaleString()+'점'
 $('dl').innerHTML=[['도달 단계',stage],['최대 콤보',maxCombo],['최고 기록',high.toLocaleString()+'점'],['판 번호',SEED]].map(([k,v])=>'<dt>'+k+'</dt><dd>'+v+'</dd>').join('')
 $('output').textContent='';card.showModal()
}
card.oncancel=e=>e.preventDefault()
$('#again').onclick=()=>{unlock();play('tap');restart()}
$('#share').onclick=async()=>{
 const url=location.protocol==='file:'?'?seed='+SEED:location.href.split(/[?#]/)[0]+'?seed='+SEED
 const text='서당 몰래 졸기 '+stage+'단계 · 판 번호 '+SEED+' · '+$('strong').textContent+' — 같은 판에 도전해 봐!'
 try{if(navigator.share&&location.protocol!=='file:'){await navigator.share({title:'서당 몰래 졸기',text,url});return}}catch(e){if(e.name==='AbortError')return}
 try{await navigator.clipboard.writeText(text+' '+url);$('output').textContent='도전장을 복사했어요'}catch{$('output').textContent=url}
}
let pointer=null
function press(id){
 if(card.open||pointer!==null)return
 unlock();pointer=id;auto=false
 if(status==='ready')start()
 input(true)
}
function release(id){
 if(id!==null&&id===pointer){pointer=null;input(false)}
}
main.onpointerdown=e=>{
 if(!e.isPrimary||e.button||e.target.closest('button'))return
 main.setPointerCapture(e.pointerId);press(e.pointerId)
}
main.onlostpointercapture=main.onpointerup=main.onpointercancel=e=>release(e.pointerId)
main.oncontextmenu=e=>e.preventDefault()
window.onkeydown=e=>{if(e.code==='Space'&&!e.repeat&&!e.target.closest('button'))press('key')}
window.onkeyup=e=>{if(e.code==='Space')release('key')}
window.onblur=()=>release(pointer)
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){release(pointer);audioCtx?.suspend()}
 else if(audioCtx)unlock()
})
prepare()
function draw(clock){
 const ready=status==='ready',clear=status==='clear',warn=teacher==='cue',look=teacher==='looking'
 const text=(q,v)=>{const el=$(q);if(el.textContent!==v+'')el.textContent=v}
 text('#stage',stage);text('#lives','♥'.repeat(lives)+'♡'.repeat(3-lives))
 text('#score',score.toLocaleString())
 text('#banner',ready?'서당 몰래 졸기':clear?stage+'단계 통과!':shock>0?'훈장님께 들켰다!':look?'훈장님이 보신다!':warn?cues[cue]+' 손 떼기!':phone>0?'한눈파신다! 꾹 누르기':'훈장님은 독서 중')
 $('#banner').classList.toggle('alert',look||warn)
 text('#goal',progress+' / '+goal+'점');text('#time',timeLeft.toFixed(1)+'초')
 $('#fill').style.transform='scaleX('+progress/goal+')'
 text('#float',ttl>0?notice:clear?'시간 보너스 +'+bonus+'점':'')
 text('#tip',ready?'꾹 눌러 졸기 · 훈장님이 보면 떼기':clear?'잘 잤다!':look||warn?'손 떼고 책 읽기':held?'졸음 × '+(mult()*(phone>0?1.5:1)).toFixed(2)+'　장단 '+combo+'콤보':'박자에 맞춰 꾹 누르기')
 const chant=['하늘','천','따','지'],t=(ready?clock:bt())/period,f=((t%1)+1)%1,n=((Math.floor(t)%4)+4)%4
 text('#prev',chant[(n+3)%4]);text('#beat span',chant[n]);text('#next',chant[(n+1)%4])
 const beatEl=$('#beat')
 beatEl.style.setProperty('--r',1.38-.43*f)
 beatEl.style.setProperty('--a',.3+.7*f)
 beatEl.style.color=f<.18?'#ffcb59':''
 beatEl.classList.toggle('on',f<.16&&!ready)
 beatEl.classList.toggle('hit',hitFx>0)
 beatEl.classList.toggle('hot',combo>=4)
 for(let j=0;j<4;j++)$('#bar'+j).classList.toggle('now',j===n&&!ready)
 main.classList.toggle('pulse',status==='playing'&&f<.14)
 const pose=(id,i)=>{
  const img=$('#'+id+' img'),src='art/'+id+i+'.webp'
  if(img.getAttribute('src')!==src)img.src=src
 }
 pose('master',shock>0?3:look?2:warn?cue===3?3:1:0)
 pose('boy',ready?2:shock>0?3:held?holdTime<.42||holdTime%2.3>2.04?1:2:0)
 $('#boy').style.transform='scaleY('+(1+.009*Math.sin(clock*4))+')'
 $('#master').style.transform=phone>0?'translateX(4%)':warn?'translateY(-1.5%)':''
 $('#right').style.transform='scaleX(-1) translateY('+(warn&&cue===4?3*Math.sin(clock*35):0)+'%)'
 $('#phone').hidden=phone<=0;$('#rod').hidden=shock<.26
 $('#room').style.transform=shock>.25?'translate('+Math.sin(clock*122)*4+'px,'+Math.cos(clock*95)*5+'px)':''
}
let last=performance.now(),bank=0
function frame(now){
 bank+=Math.min(.1,(now-last)/1000);last=now
 while(bank>=1/120){update(1/120);bank-=1/120}
 draw(now/1000);requestAnimationFrame(frame)
}
for(const name of ['boy','master'])for(let i=0;i<4;i++)new Image().src='art/'+name+i+'.webp'
requestAnimationFrame(frame)
