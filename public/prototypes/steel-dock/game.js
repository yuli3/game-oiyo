const $=id=>document.getElementById(id)
const field=$('field'),ctx=field.getContext('2d'),hud=$('hud'),modal=$('overlay')
const sheet=new Image()
sheet.src='units.webp'
const extra=new Image()
const atlas=document.createElement('canvas')
atlas.width=0
extra.onload=()=>{
 atlas.width=extra.naturalWidth;atlas.height=extra.naturalHeight
 const mask=atlas.getContext('2d')
 mask.drawImage(extra,0,0)
 // Repeated alpha masking removes the pale fringe from the second sheet on wet pavement (2026-12-28).
 mask.globalCompositeOperation='destination-in'
 for(let i=0;i<4;i++)mask.drawImage(extra,0,0)
}
extra.src='cargo.webp'
const sprites=[[0,0,620,585],[630,0,624,583],[0,590,590,664],[600,558,654,696],[0,0,620,627],[635,0,619,620],[0,688,615,539],[633,696,621,545]]
const icons={
 move:'M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4',
 fire:'M12 2v5M12 17v5M2 12h5M17 12h5M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M11 12h2',
 guard:'M12 2l9 4v5q-1 7-9 11Q4 18 3 11V6ZM12 7v9',
 wait:'M4 3h16M4 21h16M6 3v4l5 5-5 5v4M18 3v4l-5 5 5 5v4',
 sound:'M3 9h4l5-5v16l-5-5H3ZM16 8q4 4 0 8M19 5q7 7 0 14',
 mute:'M3 9h4l5-5v16l-5-5H3ZM16 10l5 5M21 10l-5 5'
}
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[k]+'"/></svg>'
let sound=true,audioCtx
function beep(type='tap'){
 if(!sound||!audioCtx)return
 const a=audioCtx
 function tone(f,end,d,volume,kind,delay=0){
  const o=a.createOscillator(),g=a.createGain(),t=a.currentTime+delay
  o.type=kind;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(end,t+d)
  g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.0001,t+d)
  o.connect(g);g.connect(master);o.start(t);o.stop(t+d)
 }
 if(type==='attack'||type==='kill'){
  tone(160,25,.5,.4,'triangle')
  let buffer=a.createBuffer(1,a.sampleRate*.6,a.sampleRate),data=buffer.getChannelData(0)
  for(let j=0;j<data.length;j++)data[j]=(Math.random()-.5)*Math.exp(-j/(a.sampleRate*(type==='kill'?.16:.065)))
  const source=a.createBufferSource();source.buffer=buffer;source.connect(master);source.start()
 }else if(type==='drill'){
  tone(75,175,.21,.04,'sawtooth');tone(240,690,.19,.025,'triangle')
 }else if(type==='rivet'){
  tone(540,62,.105,.085,'square');tone(160,45,.15,.18,'triangle')
 }else if(type==='move'){tone(95,36,.17,.23,'triangle');tone(320,45,.09,.045,'square')}
 else if(type==='guard')tone(300,900,.24,.08,'sine')
 else tone(800,500,.07,.05,'sine')
}
document.addEventListener('pointerdown',()=>{
 initAudio()
 if(audioCtx?.state==='suspended')audioCtx.resume()
})
$('audio').innerHTML=icon('sound')
$('audio').onclick=()=>{sound=!sound;if(master)master.gain.value=sound?1:0;$('audio').innerHTML=icon(sound?'sound':'mute');beep()}
let W,H,tw,th,topY,side,selected,target,mode,arm,part,reachable,auto=false,busy=false,help=false,garageId=0,fx=null,walk=null
const rain=Array.from({length:180},()=>[Math.random(),Math.random(),Math.random()])
function resize(){
 W=field.clientWidth;H=field.clientHeight
 let scale=Math.min(devicePixelRatio,2)
 field.width=W*scale;field.height=H*scale;ctx.setTransform(scale,0,0,scale,0,0)
 side=W<$('hud').parentElement.clientWidth*.8
 tw=W/5
 // 공격 부위 선택 시에도 지도 좌표가 바뀌지 않도록 가장 높은 조작 바와 안내문 공간을 항상 확보한다 (2026-12-28).
 const reserve=H<=740?248:W<=480?282:302
 const bottom=side?H*.92:H-reserve-parseFloat(getComputedStyle(hud).bottom)
 topY=side?H*.31:H*.278
 th=(bottom-topY)/7
 noticePosition()
}
function noticePosition(){$('notice').style.bottom=(H-hud.offsetTop+9)+'px'}
function pos(u){const p=visualCell(u);return [W/2+p.c*tw/2,topY+p.r*th/2]}
function tile(p,fill,stroke,width=1){
 let [x,y]=pos(p)
 ctx.beginPath();ctx.moveTo(x-tw/2,y);ctx.lineTo(x,y-th/2);ctx.lineTo(x+tw/2,y);ctx.lineTo(x,y+th/2);ctx.closePath()
 ctx.fillStyle=fill;ctx.fill();ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke()
}
function sprite(u){return u.boss?3:u.enemy?(u.gear.includes(0)?5:2):u.gear.includes(0)?0:u.gear[0]===1?4:1}
function size(u){
 return Math.min(tw,th*2.05)*(u.boss?1.77:1.08+visualCell(u).r*.027)
}
function drawUnit(u){
 const [x,y]=pos(u),w=size(u)
 const pose=stance(u)
 if(!pose)return
 articulated(ctx,pose,true)
 ctx.save();ctx.translate(x,y);ctx.scale(1,.34)
 let shadow=ctx.createRadialGradient(0,0,0,0,0,w*.55)
 shadow.addColorStop(0,'#000e');shadow.addColorStop(1,'#0000');ctx.fillStyle=shadow;ctx.fillRect(-w,-w,w*2,w*2);ctx.restore()
 const active=selected===u&&phase==='player'&&!target
 if(active||target===u){
  ctx.save();ctx.shadowBlur=11;ctx.shadowColor=active?'#55ecff':'#ff493b'
  tile(u,active?'#45caff48':'#ff604140',active?'#e2ffff':'#ff8e75',2.3);ctx.restore()
 }
 articulated(ctx,pose)
}
function marker(u){
 const [x,y]=pos(u),w=size(u),s=sprites[sprite(u)]
 return [x,y+w*.11-w*s[3]/s[2]-10,Math.max(26,w*.37)]
}
function drawMarker(u){
 let [x,by,bar]=marker(u)
 const active=selected===u&&phase==='player'&&!target
 let color=u.enemy?'#ff6051':u.done?'#a4aab5':'#64e6ff'
 ctx.fillStyle='#060b12e6';ctx.fillRect(x-bar/2-2,by-2,bar+4,7)
 ctx.fillStyle=color;ctx.fillRect(x-bar/2,by,bar*u.hp[1]/u.max[1],3)
 if(active||target===u){
  ctx.beginPath();ctx.moveTo(x-6,by-13);ctx.lineTo(x+6,by-13);ctx.lineTo(x,by-6);ctx.fill()
 }
 if(u.guard||u.done||!u.hp[4]){
  ctx.font='bold 12px sans-serif';ctx.fillStyle='#fff';ctx.shadowBlur=3;ctx.shadowColor='black';ctx.fillText(u.guard?'⬡':u.done?'✓':'!',x+bar/2+3,by+5);ctx.shadowBlur=0
 }
}
function drawCargo(p){
 if(!atlas.width)return
 const [x,y]=pos(p),w=tw*.79,h=Math.min(w*.85,th*1.12)
 ctx.save()
 ctx.shadowBlur=7;ctx.shadowColor='#03050c';ctx.shadowOffsetY=3
 ctx.drawImage(atlas,...sprites[p.type],x-w/2,y+th*.32-h,w,h)
 ctx.restore()
}
function render(t){
 paintBeat(t)
 if(fx&&!reduced.matches)t-=Math.min(50,Math.max(0,t-fx.start))
 frame=t
 if(walk){
  const q=clamp((t-walk.start)/walk.duration)
  walk.progress=q*q*(3-2*q)
 }
 ctx.clearRect(0,0,W,H)
 for(let p of cells)tile(p,'#10202b17','#d6e5fa42',.7)
 if(!busy&&phase==='player'){
  if(mode==='move')for(let p of reachable)tile(p,'#13aeff49','#6edcffca',1.1)
  if(mode==='fire')for(let p of cells)if(canHit(selected,p,arm))tile(p,'#ff552822','#ff956766')
 }
 puddles(t)
 const list=units.filter(v=>alive(v)||(fx?.v===v&&t-fx.start<85))
 for(let u of [...list,...cargo].sort((a,b)=>visualCell(a).r-visualCell(b).r))u.type?drawCargo(u):drawUnit(u)
 wreckage(t)
 weaponEffect(t)
 for(let u of list)drawMarker(u)
 if(!busy&&!auto&&phase==='player'&&selected&&alive(selected)&&typeof drawBeatRing==='function'){const [bx,by]=pos(selected);drawBeatRing(ctx,bx,by,tw*.62,t)}
 for(let [a,b,z] of rain){
  let x=((a-t*.000036+10)%1+1)%1*W,y=(b+t*(z+.8)*.00067)%1*H
  ctx.strokeStyle='rgba(214,233,255,'+(.08+.22*z)+')';ctx.lineWidth=.5+z*.4
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-1-z,y+6+z*13);ctx.stroke()
 }
 impact(t)
 requestAnimationFrame(render)
}
function btn(id,label,style='',disabled=false){
 return '<button data-action="'+id+'" class="'+style+'" '+(disabled?'disabled':'')+'>'+label+'</button>'
}
const pad=n=>String(n).padStart(2,'0')
function health(u,select=false){
 return '<div class="health">'+parts.map((name,j)=>{
  let hp=u.hp[j],ratio=hp/u.max[j]
  let color=ratio>.55?'#8cd963':ratio>.25?'#ffbd3d':'#ef564e'
  let content=name+'<span class="meter"><i style="--fill:'+color+';width:'+ratio*100+'%"></i></span><strong>'+(hp||'파괴')+'</strong>'
  return select?btn('part'+j,content,j===part?'pick':'',!hp):'<div>'+content+'</div>'
 }).join('')+'</div>'
}
function select(u){
 selected=u;target=null;part=1
 arm=weapons(u).sort((a,b)=>reach(u,b)-reach(u,a))[0]
 reachable=moves(u)
 mode=u.moved?'fire':'move'
}
function aim(v){
 mode='fire';target=v;part=1
 const possible=weapons(selected).filter(i=>canHit(selected,v,i))
 if(possible.length)arm=possible.sort((a,b)=>power(selected,v,b)-power(selected,v,a))[0]
}
function info(u,cycle=false){
 return '<div class="row"><b class="'+(u.enemy?'red':'gold')+'">'+u.name+'</b>'+(cycle?btn('cycle','다음 적 ›','cycle'):'')+'<span>'+[0,1].map(i=>(i?'우':'좌')+' · '+(u.hp[i+2]?weapon(u,i).name:'파괴')).join('　')+'</span></div>'
}
let hint='',pauseUntil=0,origin=null
function update(message=''){
 $('condition').textContent=conditions[modifier]
 paintChains()
 $('stage').textContent='작전 '+pad(stage)+' / 10'
 $('mission').textContent=missions[stage-1]
 $('turn').className=phase==='enemy'?'red':'blue'
 $('turn').textContent=turn+'턴  ·  '+(phase==='enemy'?'적군 차례':'아군 차례')
 const locked=busy||auto||phase!=='player'
 let u=selected
 if(!u)return
 let html='',note=''
 if(mode==='fire'&&!locked){
  let valid=target&&canHit(u,target,arm)
  let buttons=weapons(u).map(i=>btn('arm'+i,['왼팔','오른팔','비상'][i]+' '+weapon(u,i).name+' · '+reach(u,i)+'칸',i===arm?'pick':'')).join('')
  html=(target?info(target,team(true).length>1):'<div class="row"><b>공격 대상 선택</b><span>주황색 칸 안의 적</span></div>')+
  '<div class="choices">'+buttons+'</div>'+(target?health(target,true):'')+
  '<div class="row">'+btn('back',u.moved?'행동 선택':'돌아가기')+btn('strike',valid?icon('fire')+parts[part]+' 공격  −'+power(u,target,arm):target?'사거리 밖':'대상 미선택','active',!valid)+'</div>'
  note=target?valid?'초록 링에 공격 · 피해 +15%':'다른 무기나 가까운 적을 선택하세요':'공격할 적 기체를 선택하세요'
 }else{
  html=info(u)+health(u)+'<nav>'+['move','fire','guard','wait'].map((key,i)=>btn(key,icon(key)+[u.moved&&origin?'이동 취소':'이동','공격','방어','대기'][i],mode===key?'active':'',locked||(!i&&u.moved&&!origin))).join('')+'</nav>'
  note=u.moved?'이동 완료 · 다음 행동을 선택하세요':'푸른 칸을 눌러 이동하세요'
  if(phase==='enemy')note='적군이 행동 중입니다'
  if(auto)note='자동 전투 중 · 누르면 해제'
 }
 hud.innerHTML=html
 $('notice').style.pointerEvents=auto?'auto':'none'
 hint=note
 $('notice').textContent=message||hint
 $('notice').prepend(pulse)
 noticePosition()
}
function panel(content){
 modal.hidden=false;modal.innerHTML='<section class="panel">'+content+'</section>'
}
function closePanel(){modal.hidden=true;modal.innerHTML='';help=false}
function garage(){
 let g=gear[garageId]
 const choices=(list,action,current)=>'<div class="choices">'+list.map((label,j)=>btn(action+j,label,current===j?'pick':'')).join('')+'</div>'
 panel('<small>작전 '+pad(stage)+' 성공　·　'+score+'점</small><h2>정비고</h2>'+
 '<div class="row"><span>전 기체 수리 완료</span><span>다음 작전 · '+missions[stage]+'</span></div>'+
 choices(units.slice(0,3).map(u=>u.name),'unit',garageId)+'<canvas id="model"></canvas>'+
 '<div class="row"><b class="gold">무게 '+weight(g)+' 톤</b><span>이동 '+(weight(g)>=14?3:4)+'칸 · 14톤부터 1칸 감소</span></div>'+
 '<table><tr><th>장비</th><th>무게</th><th>위력</th><th>사거리</th></tr>'+
 tools.slice(0,3).map(w=>'<tr><td>'+w.name+'</td><td>'+w.weight+' 톤</td><td>'+w.power+'</td><td>'+w.range+'칸</td></tr>').join('')+'</table>'+
 [0,1].map(j=>'<b>'+parts[j+2]+'</b>'+choices(tools.slice(0,3).map(w=>w.name),'gear'+j,g[j])).join('')+
 btn('next','작전 '+pad(stage+1)+' 출격 →','active wide'))
 const canvas=$('model')
 canvas.width=canvas.clientWidth*2;canvas.height=canvas.clientHeight*2
 const s=sprite({gear:g}),[sx,sy,sw,sh]=sprites[s],w=canvas.height*.94,h=w*sh/sw
 canvas.getContext('2d').drawImage(s>=4?atlas:sheet,sx,sy,sw,sh,(canvas.width-w)/2,canvas.height*.97-h,w,h)
}
function outcome(){
 if(phase==='garage'){garageId=0;garage();return}
 let won=phase==='won'
 panel('<small>강철 부두　/　작전 '+pad(stage)+'</small><h2>'+(won?'항만 탈환 성공':'작전 실패')+'</h2><p>'+(won?'거대 크레인이 무너졌습니다. 조선소에 다시 작업등이 켜집니다.':'아군 기체가 모두 격파되었습니다. 적의 무장을 먼저 파괴하거나 한 기체에 화력을 집중하세요.')+'</p><b>'+turn+'턴　·　'+score+'점</b>'+btn(won?'again':'retry',won?'새 작전 시작':'현재 작전 재도전','wide active'))
}
$('help').onclick=()=>{
 if(!modal.hidden||busy||phase!=='player')return
 help=true
 panel('<small>강철 부두　/　전술 안내</small><h2>적 기체를 모두 격파하세요</h2>'+
 '<p><b>이동</b> 푸른 체력 막대가 있는 기체의 발밑을 눌러 아군을 고르고 푸른 칸을 누르세요. 화물과 방벽은 돌아가야 합니다. 기체마다 한 턴에 이동 한 번과 행동 한 번이 가능합니다.</p>'+
 '<p><b>공격</b> 적을 누르고 팔과 부위를 고르세요. 몸통이 파괴되면 격파됩니다. 팔은 무기, 다리는 이동력, 머리는 사거리에 영향을 줍니다.</p>'+
 '<p><b>96 BPM</b> 초록 링이 켜질 때 공격을 확정하면 PERFECT로 피해가 15% 증가합니다. 연속 성공은 두 번째부터 50점씩 보너스가 커집니다. 같은 턴 연속 격파는 두 번째부터 150점씩 늘어납니다.</p>'+
 '<p><b>방어</b> 다음 아군 차례까지 피해를 55% 줄입니다. 대기는 행동을 마칩니다.</p>'+
 '<p><b>정비</b> 전투 후 전원이 복구됩니다. 장비를 바꿔 열 번째 작전의 거대 크레인에 대비하세요.</p>'+
 '<p>현재 점수　'+score+'점</p>'+btn('resume','전투로 복귀','wide active'))
}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function travel(u,p){
 let foot=2,leading=0
 for(const [index,to] of p.path.entries()){
  const duration=auto?96:235
  const dir=Math.sign(to.c-u.c)
  const trailing=index===p.path.length-1?0:dir
  walk={u,to,foot,dir,destination:p,leading,trailing,start:performance.now(),duration,progress:0}
  await sleep(duration)
  walk.progress=1
  const pose=stance(u)
  move(u,to);walk=null
  if(pose){
   const j=pose.joints[u.hp[4]?foot:2]
   landings.push({x:j.ex,y:j.ey,r:pose.w*.21,start:performance.now()})
  }
  sample('step',.46);beep('move');foot=5-foot;leading=-trailing
 }
}
async function hit(u,v,i,j,perfect=false){
 sample('shot',.52)
 const [a,b]=pos(u),[c,d]=pos(v)
 const dx=(c-a)/Math.hypot(c-a,d-b),dy=(d-b)/Math.hypot(c-a,d-b)
 const kind=i===2?4:u.gear[i],wind=auto?110:kind===1?185:245
 shot={u,v,i,j,kind,dx,dy,wind,start:performance.now()}
 if(kind===0)beep('drill')
 if(kind===1){
  await sleep(wind*.38)
  beep('rivet')
  await sleep(wind*.62)
 }else await sleep(wind)
 const [x,y]=impactPoint(v,j)
 const dmg=attack(u,v,i,j,perfect)
 if(!dmg){
  if(!sample('miss'))tick(180)
  update(u.name+' → '+v.name+' · 빗나감')
  await sleep(auto?315:730)
  return
 }
 sample(j===1?'hit-plate':'hit'+(hitIndex++%3),.64)
 if(!alive(v))sample(v.boss?'boom':'explode',.8)
 const broken=!v.hp[j]
 if(broken&&j>=2)detach(v,j)
 const label=!alive(v)?'격파':parts[j]+(broken?' 파괴':' −'+dmg)
 fx={u,v,dmg,j,perfect,start:performance.now(),label,x:x/W,y:y/H,dx,big:broken||dmg>=32}
 beep(alive(v)?'attack':'kill')
 update((perfect?'PERFECT · ':u.name+' → '+v.name+' · ')+label)
 await sleep(50+(auto?315:broken?970:730))
}
function nextActor(){
 origin=null
 if(!['player','enemy'].includes(phase)){busy=false;pauseUntil=performance.now()+1300;outcome();return}
 select(team(phase==='enemy').find(u=>!u.done))
 busy=false;update()
}
async function playerAction(action,p,perfect=false){
 busy=true
 let u=selected
 update()
 if(action==='move'){
  origin={c:u.c,r:u.r}
  await travel(u,p)
  select(u);mode='idle';busy=false;update();return
 }
 if(action==='strike')await hit(u,target,arm,part,perfect)
 if(action==='guard')beep('guard')
 finish(u,action==='guard');nextActor()
}
function launch(key){
 debris.length=landings.length=0;fx=shot=null;$('scene').style.transform=''
 closePanel()
 if(key==='again'){auto=false;campaign()}
 else if(key==='retry'){score=baseScore;startStage(stage,auto)}
 else startStage(stage+1)
 nextActor()
}
async function run(){
 if(busy||help)return
 if(phase==='garage'||phase==='lost'){
  if(auto&&performance.now()>=pauseUntil)launch(phase==='lost'?'retry':'next')
  return
 }
 if(phase!=='enemy'&&!(phase==='player'&&auto))return
 busy=true
 const u=selected,{p,v,i,part:j}=plan(u)
 update()
 await sleep(auto?60:260)
 if(p!==u)await travel(u,p)
 if(v)await hit(u,v,i,j)
 else{beep('guard');update(u.name+' 방어');await sleep(auto?80:330)}
 finish(u,!v);nextActor()
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-action]')
 if(!b||busy)return
 beep()
 const key=b.dataset.action,i=Number(key.at(-1))
 if(key==='resume'){closePanel();return}
 if(['next','retry','again'].includes(key)){launch(key);return}
 if(key.startsWith('unit')){garageId=i;garage();return}
 if(key.startsWith('gear')){gear[garageId][Number(key[4])]=i;garage();return}
 if(auto||phase!=='player')return
 if(key==='move'&&origin){
  Object.assign(selected,origin,{moved:false});origin=null;select(selected)
 }
 if(key==='move'||key==='back'){target=null;mode=selected.moved?'idle':'move'}
 if(key==='cycle'){
  const enemies=team(true)
  aim(enemies[(enemies.indexOf(target)+1)%enemies.length])
 }
 if(key==='fire'){
  const v=team(true).filter(t=>weapons(selected).some(a=>canHit(selected,t,a))).sort((a,b)=>distance(a,selected)-distance(b,selected))[0]
  aim(v||team(true).sort((a,b)=>distance(a,selected)-distance(b,selected))[0])
 }
 if(key.startsWith('part'))part=i
 if(key.startsWith('arm'))arm=i
 if(['strike','guard','wait'].includes(key)){playerAction(key,null,key==='strike'&&onBeat(e.timeStamp));return}
 update()
})
field.addEventListener('click',e=>{
 if(busy||auto||phase!=='player'||help)return
 const {left,top}=field.getBoundingClientRect(),x=e.clientX-left,y=e.clientY-top
 const inside=p=>{let [a,b]=pos(p);return Math.abs(x-a)*2/tw+Math.abs(y-b)*2/th<=1}
 const living=units.filter(alive).sort((a,b)=>b.r-a.r)
 const cell=living.find(inside)
 const mech=living.find(u=>{
  let [a,b]=pos(u)
  return Math.abs(x-a)<size(u)*.4&&y<b&&y>b-size(u)*.89
 })
 let dest=reachable.find(inside)
 beep()
 const badge=living.find(v=>{
  const [a,b,w]=marker(v)
  return Math.abs(x-a)<=w/2+3&&Math.abs(y-b)<=8
 })
 const u=cell||(mode==='move'&&dest?null:badge||mech)
 if(u){
  if(u.enemy)aim(u)
  else if(u.done){update('이미 행동을 마친 기체입니다');return}
  else if(selected.moved&&selected!==u){update('현재 기체의 행동을 마치세요');return}
  else{select(u);if(u.moved)mode='idle'}
 }else if(dest&&mode==='move'){playerAction('move',dest);return}
 else if(mode==='fire'){target=null;mode=selected.moved?'idle':'move'}
 else if(cargo.some(inside)){update('화물과 방벽 위로는 이동할 수 없습니다');return}
 else{update(selected.moved?'이동은 한 턴에 한 번만 가능합니다':'푸른 칸 안에서 이동하세요');return}
 update()
})
$('notice').onclick=()=>{if(auto){auto=false;update()}}
window.__game={
 state:()=>structuredClone({stage,score,turn,phase,cargo,auto,busy,units,gear,selected:selected.id,mode,target:target?.id,arm,part}),
 autoplay(){auto=true;if(help)closePanel();run()}
}
// 로딩 화면: 기체·배경 이미지를 모두 받은 뒤에 첫 프레임을 그린다 (기체 없는 프레임 방지)
const loader=document.createElement('div')
loader.id='loading'
loader.setAttribute('role','status')
loader.style.cssText='position:fixed;inset:0;z-index:50;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#0b1118 url(bg.webp) center/cover;color:#f4c84a;font:700 18px/1.4 system-ui,sans-serif;text-shadow:0 2px 6px #000'
loader.innerHTML='<div style="background:#0b1118d9;padding:18px 26px;border:1px solid #f4c84a66;border-radius:10px;text-align:center">작업기 정비 중…<div style="margin-top:10px;width:180px;height:6px;background:#ffffff22;border-radius:3px;overflow:hidden"><i id="loadbar" style="display:block;height:100%;width:0;background:#f4c84a"></i></div></div>'
document.body.appendChild(loader)
const bgImg=new Image();bgImg.src='bg.webp'
const waits=[sheet,extra,bgImg].map(im=>new Promise(res=>{
 const done=()=>{const bar=document.getElementById('loadbar');if(bar)bar.style.width=(parseFloat(bar.style.width)+33.4)+'%';res()}
 if(im.complete&&im.naturalWidth)done();else{im.addEventListener('load',done,{once:true});im.addEventListener('error',done,{once:true})}
}))
let started=false
const boot=()=>{
 if(document.readyState==='loading')return
 if(started)return;started=true
 campaign();select(units[0]);resize();update()
 window.addEventListener('resize',resize)
 setInterval(run,180)
 requestAnimationFrame(()=>{render(performance.now());requestAnimationFrame(()=>loader.remove())})
}
if(document.readyState==='loading')waits.push(new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true})))
Promise.all(waits).then(()=>setTimeout(boot,0))
setTimeout(boot,15000)
