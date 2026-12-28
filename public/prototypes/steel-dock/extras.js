'use strict'
// 4라운드 추가 기능: 같은 판(시드), 연속 격파 보너스, 정비고 박자 미니게임, 합성 배경음, 진동, 결과 카드, 현대 감성 소품
// ---- 시드 ----
const SEED=(()=>{const n=parseInt(new URLSearchParams(location.search).get('seed'),10);return Number.isFinite(n)&&n>0?n%1000000:100000+Math.floor(Math.random()*900000)})()
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
let dropStart=0,botRetry=0
const bonusHp={}
const _startStage=startStage
startStage=function(n,retry=false){
 botRetry=retry?botRetry+1:0
 roll=mulberry32(SEED*131+n*7919)
 _startStage(n)
 // 2026-12-28 자동 재도전의 패배 반복을 막되 배치와 같은 재도전 순서의 재현성을 유지한다.
 if(botRetry)roll=mulberry32(SEED*131+n*7919+botRetry*31337)
 dropStart=performance.now()
 for(const u of units)if(!u.enemy&&bonusHp[u.name]){u.max[1]+=bonusHp[u.name];u.hp[1]=u.max[1]}
 perfectChain=0;streak=0;streakTurn=-1
 if(typeof clockIn==='function')clockIn()
}
// ---- 저장된 설정 ----
let vibOff=false
try{if(localStorage.getItem('mecha.mute')==='1'){sound=false;$('audio').innerHTML=icon('mute')};vibOff=localStorage.getItem('mecha.vib')==='0'}catch{}
const _audioClick=$('audio').onclick
$('audio').onclick=()=>{_audioClick();try{localStorage.setItem('mecha.mute',sound?'0':'1')}catch{}}
function paintVib(){$('vib').textContent=vibOff?'⊘':'≋';$('vib').title=vibOff?'진동 꺼짐':'진동 켬';$('vib').setAttribute('aria-label',vibOff?'진동 꺼짐':'진동 켬')}
paintVib()
$('vib').onclick=()=>{vibOff=!vibOff;try{localStorage.setItem('mecha.vib',vibOff?'0':'1')}catch{};paintVib();buzz(20)}
function buzz(p){if(!vibOff&&navigator.vibrate)try{navigator.vibrate(p)}catch{}}
// ---- 알림 띠 ----
const css=document.createElement('style')
css.textContent=`#vib{font:800 18px system-ui}
#combo4{position:fixed;left:50%;top:22%;transform:translate(-50%,0) scale(.8);opacity:0;z-index:25;pointer-events:none;background:#0b111be6;border:2px solid #f4c84a;color:#f4c84a;padding:10px 18px;border-radius:10px;font:900 22px system-ui;text-shadow:0 2px 4px #000;transition:opacity .25s,transform .25s;white-space:nowrap}
#combo4.on{opacity:1;transform:translate(-50%,0) scale(1)}
#combo4:has(img){top:18%;width:min(92vw,360px);padding:6px 6px 10px;text-align:center;white-space:normal;word-break:keep-all;font-size:clamp(14px,4vw,17px)}
#combo4 img{display:block;width:min(100%,40vh);margin:0 auto 8px;border-radius:5px}
#subway.framed{background-size:100% 100%;background-origin:border-box;border-color:transparent}
#subway.framed span{mask-image:radial-gradient(circle,#000 55%,#0009 70%);mask-size:2px 2px}
#subway{position:fixed;left:50%;transform:translateX(-50%);top:calc(max(8px,env(safe-area-inset-top)) + 122px);width:min(78vw,300px);height:24px;overflow:hidden;background:#05080c;border:2px solid #333b44;border-radius:4px;z-index:4;pointer-events:none;box-shadow:0 0 12px #ff8a2a33}
#subway span{position:absolute;white-space:nowrap;color:#ff9a2e;font:700 13px/20px monospace;text-shadow:0 0 6px #ff7a00;animation:sw 22s linear infinite;left:0}
[data-action="strike"],[data-action="fire"]{position:relative;box-shadow:0 0 0 calc(2px + var(--beat,0)*4px) rgba(112,255,218,calc(var(--beat,0)*.55))}
.beat-hot{background:#1f8f70!important;color:#eafff8!important;box-shadow:0 0 0 6px #70ffda,0 0 22px #28edbc!important}
@keyframes sw{to{transform:translateX(-50%)}}
.beat4{margin:10px 0;padding:10px;border:1px solid #f4c84a55;border-radius:8px;background:#0006;text-align:center}
.beat4 .bolts{display:flex;justify-content:center;gap:10px;margin:8px 0;font:900 22px system-ui}
.beat4 .bolts i{display:inline-flex;width:38px;height:38px;border-radius:50%;align-items:center;justify-content:center;border:2px solid #667;font-style:normal;color:#889}
.beat4 .bolts i.now{border-color:#f4c84a;box-shadow:0 0 12px #f4c84a}
.beat4 .bolts i.ok{border-color:#7be36b;color:#7be36b}.beat4 .bolts i.good{border-color:#f4c84a;color:#f4c84a}.beat4 .bolts i.bad{border-color:#ff6a55;color:#ff6a55}
.card4{margin:10px 0;padding:12px;border:2px solid #f4c84a;border-radius:10px;background:#0b111b;text-align:center}
.card4 .g{font:900 64px/1 system-ui;color:#f4c84a;text-shadow:0 3px 0 #000}
.card4 table{width:100%;margin:8px 0;border-collapse:collapse}.card4 td{padding:4px;border-bottom:1px dashed #ffffff22}.card4 td:last-child{text-align:right;font-weight:800}
.card4 .row4{display:flex;gap:8px}.card4 .row4 button{flex:1}
.card4 .seed4{margin-top:6px;color:#9fb0bf;font-size:12px}`
document.head.appendChild(css)
const comboEl=document.createElement('div');comboEl.id='combo4';document.body.appendChild(comboEl)
function flash4(t,ms=1300){comboEl.textContent=t;comboEl.classList.add('on');clearTimeout(flash4.k);flash4.k=setTimeout(()=>comboEl.classList.remove('on'),ms)}
// ---- 연속 격파 보너스 + 진동 ----
let streak=0,streakTurn=-1,streakBest=0
let perfectChain=0
function paintChains(){
 const counts=[phase==='player'&&turn===streakTurn?streak:0,perfectChain]
 Array.from($('chains').children).forEach((el,i)=>{
  const n=counts[i]
  if(el.dataset.count===String(n))return
  el.dataset.count=n
  el.innerHTML=n<2?'':(i?'PERFECT ':'격파 ')+'<b style="font-size:'+Math.min(26,15+n*2)+'px">×'+n+'</b>'
 })
}
const _attack=attack
attack=function(u,v,i,part,perfect=false){
 const was=alive(v)
 const amount=_attack(u,v,i,part,perfect)
 if(!amount)return 0
 if(!u.enemy){
  perfectChain=perfect?perfectChain+1:0
  if(perfect){
   if(!sample('perfect'))tick(1320)
   if(perfectChain>1){award(50*(perfectChain-1));if(alive(v)||streakTurn!==turn)sample('combo',.32)}
  }
 }
 if(!u.enemy)buzz(was&&!alive(v)?[30,50,30]:perfect?[20,25,35]:15)
 else if(!v.enemy)buzz(40)
 if(!u.enemy&&was&&!alive(v)){
  if(streakTurn===turn)streak++;else{streak=1;streakTurn=turn}
  if(streak>=2){
   const bonus=150*(streak-1)
   const before=score;award(bonus);streakBest=Math.max(streakBest,streak)
   flash4('연속 격파 ×'+streak+'!  +'+(score-before)+'점')
   sample('combo');buzz([20,30,20,30,60])
  }
 }
 return amount
}
// ---- 정비고 박자 미니게임: 박자에 맞춰 볼트를 조이면 몸통 내구도 보너스 ----
let tuneDone=-1
const _garage=garage
garage=function(){
 _garage()
 const sec=document.createElement('div');sec.className='beat4'
 const u=units.slice(0,3)[garageId]
 if(auto&&tuneDone!==stage){const hits=1+Math.floor(roll()*4);applyTune(u,hits,4-hits)}
 if(tuneDone===stage){sec.innerHTML='<b>볼트 조이기 완료</b><div style="color:#9fb0bf;font-size:13px">다음 작전에서 몸통 보너스가 적용돼요</div>'}
 else sec.innerHTML='<b>볼트 조이기 장단</b><div style="color:#9fb0bf;font-size:13px">불이 들어오는 순간 「조이기」를 누르세요 · 정확할수록 '+u.name+' 몸통 내구 +</div><div class="bolts">'+'<i>●</i>'.repeat(4)+'</div><button id="tune" class="active wide">장단 시작</button>'
 const panelEl=modal.querySelector('.panel');const nextBtn=panelEl.querySelector('[data-action="next"]')
 panelEl.insertBefore(sec,nextBtn)
 if(tuneDone!==stage)sec.querySelector('#tune').onclick=e=>{e.stopPropagation();tune(sec,u)}
}
function tick(f,d=.06,v=.08){if(!sound||!audioCtx)return;const o=audioCtx.createOscillator(),g=audioCtx.createGain(),t=audioCtx.currentTime;o.type='square';o.frequency.setValueAtTime(f,t);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(master);o.start(t);o.stop(t+d)}
function tune(sec,u){
 const bolts=[...sec.querySelectorAll('.bolts i')],btn=sec.querySelector('#tune')
 const t0=Math.ceil((performance.now()+450)/period)*period,gap=period,beats=[0,1,2,3].map(k=>t0+k*gap),res=[null,null,null,null]
 btn.textContent='조이기!'
 beats.forEach((b,k)=>{setTimeout(()=>{if(!sec.isConnected)return;bolts.forEach(x=>x.classList.remove('now'));if(!res[k])bolts[k].classList.add('now');if(!sample('bolt'))tick(880)},b-performance.now())})
 btn.onclick=e=>{
  e.stopPropagation();const n=e.timeStamp
  let k=-1,best=1e9;beats.forEach((b,j)=>{if(!res[j]&&Math.abs(n-b)<best){best=Math.abs(n-b);k=j}})
  if(k<0)return
  res[k]=best<=windowMs?'ok':best<170?'good':'bad'
  bolts[k].classList.remove('now');bolts[k].classList.add(res[k]);bolts[k].textContent=res[k]==='bad'?'✕':'✓'
  sample(res[k]==='bad'?'miss':'bolt-ok')
  if(res[k]==='ok')sample('perfect',.32)
  tick(res[k]==='bad'?160:res[k]==='ok'?1320:990,.09,.1);buzz(res[k]==='bad'?8:18)
 }
 setTimeout(()=>{
  if(!sec.isConnected)return
  const ok=res.filter(x=>x==='ok').length,good=res.filter(x=>x==='good').length
  applyTune(u,ok,good)
  garage()
 },beats[3]-performance.now()+400)
}
function applyTune(u,ok,good){
 const add=ok*4+good*2
 bonusHp[u.name]=(bonusHp[u.name]||0)+add
 tuneDone=stage
 flash4('볼트 조임 '+(ok+good)+'/4 · '+u.name+' 몸통 +'+add)
}
// ---- 결과 카드 + 친구 도전 ----
let best=0;try{best=Number(localStorage.getItem('mecha.best'))||0}catch{}
function grade(){return phase==='won'?'S':stage>=8?'A':stage>=5?'B':'C'}
const challenge=()=>location.origin+location.pathname+'?seed='+SEED
const _outcome=outcome
outcome=function(){
 if(!sample(phase==='lost'?'fail':'clear'))tick(phase==='lost'?130:980,.25)
 _outcome()
 if(phase==='garage')return
 if(score>best){best=score;try{localStorage.setItem('mecha.best',best)}catch{}}
 const c=document.createElement('div');c.className='card4'
 c.innerHTML='<div class="g">'+grade()+'</div><table><tr><td>점수</td><td>'+score.toLocaleString('ko-KR')+'점</td></tr><tr><td>도달 작전</td><td>'+stage+' / 10</td></tr><tr><td>최고 기록</td><td>'+best.toLocaleString('ko-KR')+'점</td></tr><tr><td>최대 연속 격파</td><td>'+(streakBest||1)+'기</td></tr></table><div class="row4"><button id="share4">친구에게 도전장</button></div><div class="seed4">판 번호 #'+SEED+' · 링크로 열면 같은 판이 나와요</div>'
 const panelEl=modal.querySelector('.panel');panelEl.insertBefore(c,panelEl.querySelector('[data-action]'))
 c.querySelector('#share4').onclick=async e=>{
  e.stopPropagation()
  const text='강철 부두 작전 '+stage+' · '+score.toLocaleString('ko-KR')+'점 (등급 '+grade()+') — 같은 판에서 이겨 봐!'
  try{if(navigator.share){await navigator.share({title:'강철 부두 도전장',text,url:challenge()});return}}catch(err){if(err&&err.name==='AbortError')return}
  try{await navigator.clipboard.writeText(text+' '+challenge());flash4('도전장 링크를 복사했어요')}catch{flash4(challenge(),3000)}
 }
}
// ---- 합성 배경음: 빗소리 + 낮은 신스 패드 + 먼 쇳소리 ----
const period=60000/96,windowMs=110
let beatZero=0 // 배경음 루프가 시작된 시각(performance.now 기준). 음악과 박자 창을 맞춘다
const beatT=t=>t-beatZero
const onBeat=t=>{const b=beatT(t);return Math.abs(b-Math.round(b/period)*period)<=windowMs}
const beatPhase=t=>{const b=beatT(t)/period;return b-Math.floor(b)} // 0=박, 0.99=다음 박 직전
const pulse=document.createElement('span')
pulse.id='pulse';pulse.innerHTML='<i></i>';pulse.title='96 BPM · 초록빛에 공격하면 피해 +15%'
function paintBeat(t){
 const hot=onBeat(t),b=beatT(t)/period
 pulse.classList.toggle('hot',hot)
 if(!reduced.matches)pulse.firstChild.style.transform='scale('+(1+Math.abs(b-Math.round(b))*1.7)+')'
 // 공격 버튼에도 박자: 박에 가까울수록 초록 링이 조여 든다
 for(const el of document.querySelectorAll('[data-action="strike"],[data-action="fire"]')){
  el.classList.toggle('beat-hot',hot&&!el.disabled)
  el.style.setProperty('--beat',(1-Math.min(1,Math.abs(b-Math.round(b))*2)).toFixed(3))
 }
}
// 선택한 기체 발밑의 큰 박자 링: 바깥 링이 줄어들어 박에 고정 링과 겹치면 PERFECT
function drawBeatRing(c,x,y,r,t){
 const hot=onBeat(t),ph=beatPhase(t),shrink=1+1.6*(1-ph)
 c.save();c.translate(x,y);c.scale(1,.5)
 c.lineWidth=4;c.strokeStyle=hot?'#7dffd8':'#ffffff55';c.shadowColor='#2cf0b9';c.shadowBlur=hot?24:0
 c.beginPath();c.arc(0,0,r,0,7);c.stroke()
 if(hot){c.fillStyle='#2cf0b933';c.fill()}
 c.lineWidth=3;c.shadowBlur=0;c.strokeStyle='rgba(125,255,216,'+(.25+.75*ph)+')'
 c.beginPath();c.arc(0,0,r*shrink,0,7);c.stroke()
 c.restore()
 if(hot){c.save();c.font='900 15px system-ui';c.textAlign='center';c.fillStyle='#7dffd8';c.shadowColor='#000';c.shadowBlur=4;c.fillText('지금!',x,y+r*.5+20);c.restore()}
}
let master,hitIndex=0,nextBeat=0
const samples=new Map()
function initAudio(){
 if(audioCtx||!window.AudioContext)return
 try{audioCtx=new AudioContext()}catch{return}
 const a=audioCtx,limiter=a.createDynamicsCompressor()
 limiter.threshold.value=-10;limiter.ratio.value=16;limiter.attack.value=.003;limiter.release.value=.16
 master=a.createGain();master.gain.value=sound?1:0
 master.connect(limiter);limiter.connect(a.destination)
 for(const name of 'hit0 hit1 hit2 hit-plate shot explode boom perfect miss bolt bolt-ok badge clear fail combo step'.split(' ')){
  fetch('sfx/'+name+'.mp3').then(r=>r.arrayBuffer()).then(data=>a.decodeAudioData(data))
   .then(buf=>samples.set(name,buf)).catch(()=>{})
 }
}
function sample(name,volume=.56,time=audioCtx?.currentTime){
 if(!sound||!samples.has(name)||audioCtx.state!=='running')return false
 const src=audioCtx.createBufferSource(),gain=audioCtx.createGain()
 src.buffer=samples.get(name);gain.gain.value=volume
 src.connect(gain);gain.connect(master);src.start(time)
 return true
}
// 2026-12-28 렌더 프레임과 무관하게 같은 입력 시계의 다음 반 박을 미리 예약한다.
setInterval(()=>{
 const a=audioCtx
 if(!sound||a?.state!=='running'||!started)return
 const now=performance.now(),step=period/2
 nextBeat=Math.max(nextBeat,Math.ceil(now/step))
 while(nextBeat*step<now+105){
  const k=nextBeat++,time=a.currentTime+(k*step-now)/1000
  const danger=team(true).some(u=>u.boss)||team(false).some(u=>u.hp[1]<u.max[1]*.35)
  const drum=(f,end,d,level,type)=>{
   const o=a.createOscillator(),g=a.createGain()
   o.type=type;o.frequency.setValueAtTime(f,time);o.frequency.exponentialRampToValueAtTime(end,time+d)
   g.gain.setValueAtTime(level,time);g.gain.exponentialRampToValueAtTime(.0001,time+d)
   o.connect(g);g.connect(master);o.start(time);o.stop(time+d)
  }
  if(k%2===0)drum(155,42,.22,k%8?.16:.23,'sine')
  else drum(5300,2700,.048,.013,'square')
  if(danger)drum(k%2?93:330,55,.13,.052,'triangle')
 }
},30)
initAudio()

let bgm=null
setInterval(()=>{
 if(!audioCtx||audioCtx.state!=='running')return
 if(!bgm){
  const a=audioCtx,out=a.createGain();out.gain.value=0;out.connect(master)
  const len=a.sampleRate*2,buf=a.createBuffer(1,len,a.sampleRate),d=buf.getChannelData(0)
  for(let i=0;i<len;i++)d[i]=Math.random()*2-1
  const rainSrc=a.createBufferSource();rainSrc.buffer=buf;rainSrc.loop=true
  const bp=a.createBiquadFilter();bp.type='bandpass';bp.frequency.value=2600;bp.Q.value=.6
  const rg=a.createGain();rg.gain.value=.05;rainSrc.connect(bp);bp.connect(rg);rg.connect(out);rainSrc.start()
  const lp=a.createBiquadFilter();lp.type='lowpass';lp.frequency.value=420;lp.Q.value=4;lp.connect(out)
  const lfo=a.createOscillator(),lg=a.createGain();lfo.frequency.value=.07;lg.gain.value=180;lfo.connect(lg);lg.connect(lp.frequency);lfo.start()
  const oscs=[55,82.4,110,130.8].map((f,k)=>{const o=a.createOscillator(),g=a.createGain();o.type=k%2?'sawtooth':'triangle';o.frequency.value=f;o.detune.value=(k-1.5)*7;g.gain.value=.035;o.connect(g);g.connect(lp);o.start();return o})
  bgm={out,oscs,next:a.currentTime+3,chord:0}
 }
 const a=audioCtx,want=sound?.9:0
 bgm.out.gain.setTargetAtTime(want,a.currentTime,.3)
 if(a.currentTime>bgm.next){
  const chords=[[55,82.4,110,130.8],[49,73.4,98,116.5],[43.65,65.4,87.3,103.8],[51.9,77.8,103.8,123.5]]
  bgm.chord=(bgm.chord+1)%chords.length
  bgm.oscs.forEach((o,k)=>o.frequency.setTargetAtTime(chords[bgm.chord][k],a.currentTime,1.2))
  if(sound){const o=a.createOscillator(),g=a.createGain(),t=a.currentTime;o.type='square';o.frequency.setValueAtTime(1900+Math.random()*700,t);o.frequency.exponentialRampToValueAtTime(600,t+.5);g.gain.setValueAtTime(.006,t);g.gain.exponentialRampToValueAtTime(.0001,t+.6);o.connect(g);g.connect(bgm.out);o.start(t);o.stop(t+.6)}
  bgm.next=a.currentTime+6+Math.random()*3
 }
},250)
// ---- 생뚱맞은 현대 감성 ----
const MODERN_SPRITES={badgeMech:null,vendingCrate:null,subwayBoard:null}
const board=document.createElement('div');board.id='subway'
for(const [key,file] of Object.entries({badgeMech:'badge',vendingCrate:'vending',subwayBoard:'subway'})){
 const img=new Image()
 img.alt=''
 img.onload=()=>{
  MODERN_SPRITES[key]=img
  if(key==='subwayBoard'){
   board.style.backgroundImage='url("'+img.src+'")'
   board.classList.add('framed')
  }
 }
 img.src='prop-'+file+'.webp'
}
const drawOriginalCargo=drawCargo
drawCargo=function(p){
 const img=MODERN_SPRITES.vendingCrate
 if(!img||p!==cargo[(stage-1)%cargo.length]||(p.type!==6&&p.type!==7))return drawOriginalCargo(p)
 const [x,y]=pos(p),size=Math.min(tw*.97,Math.max(tw*.82,th*1.65))
 const q=reduced.matches?1:clamp((frame-dropStart)/430)
 const lift=q<.6?(1-q/.6)**2:.12*Math.sin((q-.6)*Math.PI/.4)
 ctx.save()
 ctx.translate(x,y+th*.4-lift*size)
 ctx.shadowBlur=11;ctx.shadowColor='#39ffdb'
 ctx.drawImage(img,-size/2,-size,size,size)
 ctx.shadowColor='#ff932a';ctx.shadowBlur=5
 ctx.drawImage(img,-size/2,-size,size,size)
 ctx.shadowBlur=0;ctx.fillStyle='#062324';ctx.strokeStyle='#72ffdc'
 ctx.beginPath();ctx.roundRect(-23,-size-15,46,17,4);ctx.fill();ctx.stroke()
 ctx.fillStyle='#abffeb';ctx.font='800 11px sans-serif';ctx.textAlign='center'
 ctx.fillText('자판기',0,-size-3)
 ctx.restore()
}
const trains=['부두역 07:42 · 3분 지연','조선소앞 07:51 · 혼잡','외항역 08:03 · 정상 운행','크레인역 08:10 · 우천 서행']
function paintBoard(){const t='출근 지하철 시간표 ▶ '+trains.slice(stage%4).concat(trains.slice(0,stage%4)).join('　/　')+'　·　오늘도 무사고 '+(stage*7+3)+'일째　　　';board.innerHTML='<span>'+t+t+'</span>'} // 같은 문구 두 번: 끊김 없이 흐르게
document.body.appendChild(board)
setInterval(()=>{board.style.display=modal.hidden?'':'none'},200)
function clockIn(){
 paintBoard()
 const who=units.filter(u=>!u.enemy).map(u=>u.name)
 setTimeout(()=>{
  if(!modal.hidden)return
  sample('badge')
  if(busy)return
  flash4('삑! 사원증 확인 · '+who.join('·')+' 출근 완료',1600)
  if(MODERN_SPRITES.badgeMech)comboEl.prepend(MODERN_SPRITES.badgeMech)
  tick(1760,.05,.06);setTimeout(()=>tick(2350,.07,.06),70)
 },500)
}
// ---- 봇 인터페이스 확장 ----
const _state=window.__game.state
window.__game.state=()=>Object.assign(_state(),{seed:SEED,modifier:conditions[modifier],perfectChain,streakBest,best,bonusHp:{...bonusHp},muted:!sound})
window.__game.forceEnd=()=>{phase='lost';outcome()}
