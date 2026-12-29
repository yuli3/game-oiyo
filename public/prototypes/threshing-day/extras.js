'use strict'
// 4라운드 추가 기능: 음소거·진동 토글, 합성 배경음(장단 그루브), 결과 카드·친구 도전, 현대 감성 소품 자리
let muted=false,vibOff=false,master=null
try{muted=localStorage.getItem('tajak.mute')==='1';vibOff=localStorage.getItem('tajak.vib')==='0'}catch{}
function isMuted(){return muted}
function masterOut(){
 if(!audioCtx)return null
 if(!master){
  const compressor=audioCtx.createDynamicsCompressor()
  compressor.threshold.value=-15;compressor.ratio.value=8;compressor.knee.value=10
  compressor.attack.value=.002;compressor.release.value=.15
  master=audioCtx.createGain();master.gain.value=muted?0:1
  master.connect(compressor).connect(audioCtx.destination)
 }
 return master
}
const samples=new Map()
let wood=-1
function nextWood(){
 wood=(wood+1+Math.floor(Math.random()*(wood<0?4:3)))%4
 return 'hit'+wood
}
async function loadSamples(){
 // file:에서는 fetch가 차단되므로 같은 MP3를 담은 스크립트를 사용한다 (R6, 2026-12-28).
 if(location.protocol==='file:'){
  const script=document.createElement('script')
  script.src='sfx/local.js'
  const loaded=await new Promise(resolve=>{
   script.onload=()=>resolve(true);script.onerror=()=>resolve(false)
   document.head.appendChild(script)
  })
  if(!loaded)return
 }
 await Promise.all('hit0 hit1 hit2 hit3 hit-light perfect miss combo clear fail fever shutter coins'.split(' ').map(async name=>{
  try{
   const bytes=window.localSfx?Uint8Array.from(atob(window.localSfx[name]),ch=>ch.charCodeAt(0)).buffer:
    await (await fetch('sfx/'+name+'.mp3')).arrayBuffer()
   samples.set(name,await audioCtx.decodeAudioData(bytes))
  }catch{}
 }))
 delete window.localSfx
}
function sample(name,level,delay=0){
 if(!samples.has(name)||muted||audioCtx.state!=='running')return
 const src=audioCtx.createBufferSource(),gain=audioCtx.createGain()
 src.buffer=samples.get(name);gain.gain.value=level
 src.connect(gain).connect(masterOut())
 src.start(audioCtx.currentTime+delay)
}
function buzz(p){if(!vibOff&&navigator.vibrate)try{navigator.vibrate(p)}catch{}}

// ---- 화면 UI (토글·결과 카드) ----
const css=document.createElement('style')
css.textContent=`
#tg{position:fixed;top:max(8px,env(safe-area-inset-top));right:8px;display:flex;gap:6px;z-index:20}
#tg button{position:static;width:auto;height:auto;border-radius:16px;background:#fff1cfdd;border:2px solid #6b1f10;color:#5a1a0d;font:700 13px/1 serif;padding:6px 9px;cursor:pointer}
#card{position:fixed;inset:0;display:none;align-items:center;justify-content:center;z-index:30;background:#2a120880}
#card.on{display:flex}
#card .box{position:static;width:min(86vw,360px);background:#fbecc8;border:5px solid #9c2a17;outline:2px solid #3b1a0c;border-radius:14px;padding:18px 16px;text-align:center;color:#3b1a0c;font-family:'AppleMyungjo','Nanum Myeongjo',serif;box-shadow:0 10px 40px #0008}
#card h2{margin:0 0 6px;font-size:22px;color:#811a0c}
#card .grade{font-size:72px;font-weight:900;line-height:1;color:#ae2919;margin:4px 0}
#card table{width:100%;border-collapse:collapse;margin:8px 0 12px;font-size:16px}
#card td{padding:4px 2px;border-bottom:1px dashed #c9a46a}#card td:last-child{text-align:right;font-weight:700}
#card .btns{display:flex;gap:8px}
#card .btns button{position:static;flex:1;width:auto;height:auto;border-radius:10px;border:0;padding:12px 4px;font:700 15px serif;color:#fff6df;background:#ae2919;cursor:pointer}
#card .btns button.alt{background:#20375b}
#card small{display:block;margin-top:8px;color:#7a5a3a}
#toast4{position:fixed;left:50%;bottom:14%;transform:translateX(-50%);background:#3b1a0ce6;color:#ffe1ae;padding:8px 14px;border-radius:8px;font:700 14px serif;opacity:0;transition:opacity .3s;z-index:40;pointer-events:none}`
document.head.appendChild(css)
const tg=document.createElement('div');tg.id='tg'
tg.innerHTML='<button id="bMute"></button><button id="bVib"></button>'
document.body.appendChild(tg)
const card=document.createElement('div');card.id='card'
card.innerHTML='<div class="box"><h2 id="cTitle"></h2><div class="grade" id="cGrade"></div><table><tr><td>점수</td><td id="cScore"></td></tr><tr><td>도달 단계</td><td id="cStage"></td></tr><tr><td>최고 기록</td><td id="cBest"></td></tr><tr><td>최대 연속</td><td id="cCombo"></td></tr></table><div class="btns"><button id="cShare" class="alt">친구에게 도전장</button><button id="cAgain">다시 하기</button></div><small id="cSeed"></small></div>'
document.body.appendChild(card)
const toastEl=document.createElement('div');toastEl.id='toast4';document.body.appendChild(toastEl)
function toast4(t){toastEl.textContent=t;toastEl.style.opacity=1;clearTimeout(toast4.k);toast4.k=setTimeout(()=>toastEl.style.opacity=0,1600)}
const stop=e=>e.stopPropagation()
for(const el of [tg,card])el.addEventListener('pointerdown',stop)
function paintToggles(){
 document.getElementById('bMute').textContent=muted?'소리 꺼짐':'소리 켬'
 document.getElementById('bVib').textContent=vibOff?'진동 꺼짐':'진동 켬'
}
paintToggles()
document.getElementById('bMute').onclick=()=>{muted=!muted;try{localStorage.setItem('tajak.mute',muted?'1':'0')}catch{};if(master)master.gain.value=muted?0:1;paintToggles()}
document.getElementById('bVib').onclick=()=>{vibOff=!vibOff;try{localStorage.setItem('tajak.vib',vibOff?'0':'1')}catch{};paintToggles();buzz(20)}
function grade(){return status==='complete'?'S':stage>=9?'A':stage>=5?'B':'C'}
function challengeUrl(){return location.origin+location.pathname+'?seed='+SEED}
document.getElementById('cShare').onclick=async()=>{
 const text=`타작 ${stage}단계 · ${score.toLocaleString('ko-KR')}점 (등급 ${grade()}) — 같은 판에서 이겨 봐!`
 try{
  if(navigator.share){await navigator.share({title:'타작 도전장',text,url:challengeUrl()});return}
 }catch(e){if(e&&e.name==='AbortError')return}
 try{await navigator.clipboard.writeText(text+' '+challengeUrl());toast4('도전장 링크를 복사했어요')}catch{toast4(challengeUrl())}
}
document.getElementById('cAgain').onclick=()=>{card.classList.remove('on');initAudio();phaseTime=-9;tap(true)}
let cardShownFor=null
setInterval(()=>{
 if(typeof status==='undefined')return
 const end=status==='over'||status==='complete'
 if(end&&!auto&&now()-phaseTime>.8&&cardShownFor!==phaseTime){
  cardShownFor=phaseTime
  document.getElementById('cTitle').textContent=status==='complete'?'열두 마당 완주!':'시간이 다 됐어요'
  document.getElementById('cGrade').textContent=grade()
  document.getElementById('cScore').textContent=score.toLocaleString('ko-KR')+'점'
  document.getElementById('cStage').textContent=stage+' / '+total+'단계'
  document.getElementById('cBest').textContent=high.toLocaleString('ko-KR')+'점'
  document.getElementById('cCombo').textContent=(best||0)+'연속'
  document.getElementById('cSeed').textContent='판 번호 #'+SEED+' · 링크로 열면 같은 판이 나와요'
  card.classList.add('on')
 }
 if(!end)card.classList.remove('on')
},150)

// ---- 합성 배경음: 장구·꽹과리·징 장단 그루브 ----
let bgmNext=0,bgmStep=0
const PENTA=[392,440,523,587,659,784]
setInterval(()=>{
 if(!audioCtx||audioCtx.state!=='running'||muted||typeof status==='undefined'||!ready)return
 const step=status==='playing'?period/2:.42
 const a=audioCtx
 if(bgmNext<a.currentTime)bgmNext=a.currentTime+.05
 while(bgmNext<a.currentTime+.25){
  const d=bgmNext-a.currentTime,s=bgmStep%8,hot=status==='playing'&&(combo>=10||(occasion&&occasion.spirit&&combo>=5))
  if(s===0||s===5)sound(118,72,.11,.16,d)          // 장구 궁편 (덩·쿵)
  if(s===2||s===3||s===6)sound(0,0,.035,.05,d)     // 채편 (기덕)
  if(status==='playing'&&combo>=5&&s%2===1)sound(1650,1540,.02,.07,d)  // 꽹과리 층
  if(hot&&bgmStep%16===0)sound(196,182,.07,1.3,d)  // 징
  if(s===0){const f=PENTA[(bgmStep/8+stage)%PENTA.length|0];sound(f,f*.995,.028,step*3.4,d)} // 피리 선율
  if(status==='playing'){
   const fever=feverLeft()>0
   if((stage>=4||fever)&&(s===0||s===4||fever&&s===7))sound(100,48,.14,.24,d)
   if((stage>=8||fever)&&(s===3||fever&&s===6)){
    const note=PENTA[(Math.floor(bgmStep/8)+stage+2)%PENTA.length]
    sound(note*1.12,note,.032,.085,d)
    sound(note,note*.99,.044,step*1.5,d+.06)
   }
  }
  bgmNext+=step;bgmStep++
 }
},40)

// ---- 생뚱맞은 현대 감성 ----
const MODERN_SPRITES={deliveryRider:null,chickenSet:null,selfieWorker:null,earphones:null}
for(const [key,file] of Object.entries({deliveryRider:'delivery',chickenSet:'chicken',selfieWorker:'selfie',earphones:'earphones'})){
 const img=new Image()
 img.onload=()=>{MODERN_SPRITES[key]=img}
 img.src='prop-'+file+'.webp'
}
const earPositions=[[330,140],[320,157],[480,282],[428,214]]
function drawEarphones(){
 const [x,y,size]=crew[0], [ex,ey]=earPositions[pose()]
 // 한쪽 이어폰만 귀 옆에 크게(먹선 테두리로 민화 위에서도 보이게)
 const px=x+(ex-335)*size-30,py=y+(ey-650)*size-16
 c.save();c.shadowColor='#4b2517';c.shadowBlur=3
 c.drawImage(MODERN_SPRITES.earphones,0,0,60,60,px,py,34,34)
 c.restore()
}
let selfieT=-9
function onModernHit(cmb,g){if(g&&cmb>0&&cmb%15===0){selfieT=now();sample("shutter",.45);buzz([10,30,10])}}
function deliveryLane(){
 if(!delivery||status!=='playing'||elapsed>=4)return
 // 발끝 y=1143 아래, 버튼과 판정 안내 오른쪽에 그림 전체를 유지한다 (R6, 2026-12-28).
 const enter=Math.min(1,elapsed/arrival),exit=Math.max(0,(elapsed-2.6)/1.4)
 const x=784-110*(1-(1-enter)**2)+110*exit**2
 c.save()
 c.globalAlpha=Math.min(1,elapsed*4,1-exit**3)
 if(MODERN_SPRITES.deliveryRider)at(x+26,1222,0,()=>{ // r7: 144→220px, 일꾼 발(1108)과 꽃 테두리(1313) 사이 길
  c.drawImage(MODERN_SPRITES.deliveryRider,-110,-90,220,183)
 },exit>0?-1:1,1)
 c.restore()
}
function feverHud(){
 const left=feverLeft()
 c.save()
 c.shadowColor='#ffbe14';c.shadowBlur=46
 c.strokeStyle='#ffda52';c.lineWidth=16
 c.strokeRect(0,-padY,940,1672+2*padY)
 c.restore()
 at(149,1270,0,()=>{
  c.beginPath();c.roundRect(-125,-54,250,108,24);paint('#661d10','#ffce4a',5)
  label('치킨 피버!',0,-22,38,'#ffdf65')
  label('점수 ×2',0,13,29,'#fff4ce')
  meter(-110,32,220,18,left/feverDuration,'#ffcf38')
 })
 if(MODERN_SPRITES.chickenSet)c.drawImage(MODERN_SPRITES.chickenSet,96,1146,104,78)
}
function modernLayer(){
 if(combo>=10&&MODERN_SPRITES.earphones)drawEarphones()
 const st=now()-selfieT
 if(st>=0&&st<1.1){
  if(MODERN_SPRITES.selfieWorker){ // 즉석 사진 한 장처럼: 흰 테두리 카드, 살짝 기울여 오른쪽 위 언덕에
   const pop=Math.min(1,st/.18),fade=st>.85?1-(st-.85)/.25:1
   c.save();c.globalAlpha=Math.max(0,fade);c.translate(752,767);c.rotate(.07);c.scale(.7+.3*pop,.7+.3*pop)
   c.shadowColor='#0006';c.shadowBlur=18;c.fillStyle='#fffaf0';c.fillRect(-150,-170,300,350);c.shadowBlur=0
   c.fillStyle='#e9d9b8';c.fillRect(-134,-154,268,268)
   c.save();c.beginPath();c.rect(-134,-154,268,268);c.clip()
   c.drawImage(MODERN_SPRITES.selfieWorker,-150,-160,300,355);c.restore()
   c.fillStyle='#4b2517';c.font='bold 30px serif';c.textAlign='center';c.fillText('타작 인증샷',0,152)
   c.restore()
  }
  else{ // PLACEHOLDER(codex-sprite): selfieWorker
   c.save();c.translate(250,860);c.rotate(-.2)
   c.fillStyle='#222';c.strokeStyle='#4b2517';c.lineWidth=4;c.beginPath();c.roundRect(-30,-55,60,110,10);c.fill();c.stroke()
   c.fillStyle='#8fd3ff';c.fillRect(-24,-46,48,86)
   c.restore()
  }
  label('찰칵! 셀카 한 장',MODERN_SPRITES.selfieWorker?752:300,MODERN_SPRITES.selfieWorker?558:780,40,'#20375b','#fff1bc',8)
  if(st<.12){c.fillStyle='rgba(255,255,255,'+(1-st/.12)*.7+')';c.fillRect(0,0,940,1672)}
 }
}
