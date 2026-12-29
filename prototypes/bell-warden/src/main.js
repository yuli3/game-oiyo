import {unpack} from './model.js'
import {View} from './view.js'
import {Sound} from './audio.js'
import {Sim,bot} from './sim.js'
import kn from '../assets/knight.bin';import hu from '../assets/husk.bin';import bo from '../assets/boss.bin';import ro from '../assets/room.bin'
import fc from '../assets/floor_c.jpg';import fn from '../assets/floor_n.jpg';import fr from '../assets/floor_r.jpg'
import * as SFX from './sfx.js'
const Q=new URLSearchParams(location.search),$=s=>document.querySelector(s),lang=(Q.get('lang')||navigator.language||'ko').startsWith('ko')?'ko':'en'
const TX={ko:{title:'마지막 종지기',sub:'불빛 안에서 싸우세요. 어둠 속의 칼은 무딥니다.',start:'등불을 들다',boss:'종을 뒤집어쓴 자',how:[['화로 곁','불빛 안의 적은 두 배로 아파합니다'],['종소리','기둥 뒤에 숨거나 구르세요'],['돌진','기둥으로 꾀어 부딪히게 하세요']],
 tkeys:'화면을 끌어 이동 · 베기는 누르고 있으면 이어집니다',burst:['L을 누르면 불이 터집니다','등불 단추를 누르면 불이 터집니다'],keys:'이동 WASD · 베기 J 또는 클릭 · 구르기 Space · 등불 폭발 L',atk:'베기',dash:'구르기',flare:'등불',wave:['','재에서 일어난 자들','더 많은 발소리'],pick:'등불에 무엇을 태울까요',again:'다시',next:'다음 종으로',won:'종이 멎었다',lost:'등불이 꺼졌다',time:'시간',hurt:'맞은 횟수',best:'가장 센 한 방',broke:'무너뜨린 횟수',tier:n=>n?`${n+1}번째 종`:'첫 번째 종',rec:'최고',newrec:'새 기록',dodge:'회피',cover:'기둥이 막음',brk:'무너짐',light:'빛 속',dark:'어둠 속',ready:'등불이 가득 찼습니다',sound:'소리',pause:'잠시 멈춤',resume:'이어서',left:n=>`종지기의 남은 힘 ${n}%`,
 temper:{hasty:'성급한 종지기',echo:'메아리 종지기',ashen:'재투성이 종지기',heavy:'육중한 종지기'},th:{hasty:'모든 동작이 빠릅니다',echo:'종을 한 번 더 울립니다',ashen:'재 병사를 자주 부릅니다',heavy:'단단하고 자주 내리칩니다'},
 boon:{edge:['갈아 세운 날','세 번째 베기가 35% 더 셉니다'],quick:['가벼운 손목','베기가 18% 빨라집니다'],oil:['고래 기름','불빛이 35% 더 멀리 닿습니다'],ember:['불씨 읽기','빛 속에서 급소를 자주 찌릅니다'],heart:['굳은 심지','체력이 35 늘고 모두 찹니다'],trail:['타는 발자국','구른 자리에 불이 남습니다'],flare:['마른 심지','등불이 더 빨리 찹니다'],stone:['돌 갑옷','받는 피해가 22% 줄어듭니다']}},
en:{title:'The Last Bell-Warden',sub:'Fight inside the light. A blade is dull in the dark.',start:'Raise the lantern',boss:'He Who Wears the Bell',how:[['Braziers','Foes in the light take double'],['The bell','Hide behind a pillar, or roll'],['The charge','Lure him into a pillar']],tkeys:'Drag anywhere to move · Hold Slash to keep cutting',burst:['Press L to let it burst','Tap Lantern to let it burst'],keys:'Move WASD · Slash J or click · Roll Space · Lantern burst L',atk:'Slash',dash:'Roll',flare:'Lantern',wave:['','Risen from the ash','More footsteps'],pick:'Feed the lantern',again:'Again',next:'To the next bell',won:'The bell is still',lost:'The lantern is out',time:'Time',hurt:'Hits taken',best:'Hardest blow',broke:'Times broken',tier:n=>`Bell ${n+1}`,rec:'Best',newrec:'New best',dodge:'Dodged',cover:'Pillar held',brk:'Broken',light:'In the light',dark:'In the dark',ready:'The lantern is full',sound:'Sound',pause:'Paused',resume:'Resume',left:n=>`Warden had ${n}% left`,
 temper:{hasty:'The Hasty Warden',echo:'The Echoing Warden',ashen:'The Ashen Warden',heavy:'The Heavy Warden'},th:{hasty:'Every move is quicker',echo:'Rings the bell once more',ashen:'Calls the ash often',heavy:'Tough, and slams often'},
 boon:{edge:['Honed Edge','Third slash hits 35% harder'],quick:['Light Wrist','Slashes are 18% quicker'],oil:['Whale Oil','Light reaches 35% further'],ember:['Ember Reading','More critical hits in the light'],heart:['Hard Wick','+35 health, fully healed'],trail:['Burning Steps','Rolling leaves fire behind'],flare:['Dry Wick','The lantern fills faster'],stone:['Stone Mail','Take 22% less damage']}}}[lang]
document.documentElement.lang=lang
const store={get(k,d){try{return JSON.parse(localStorage.getItem('oiyo:bell-warden:'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('oiyo:bell-warden:'+k,JSON.stringify(v))}catch{}}}
const touch=matchMedia('(pointer:coarse)').matches||Q.has('touch'),calm=matchMedia('(prefers-reduced-motion:reduce)').matches,REC=Q.has('rec')
document.body.classList.toggle('touch',touch)
const buf=u=>u.buffer.slice(u.byteOffset,u.byteOffset+u.byteLength),img=s=>new Promise(r=>{const i=new Image;i.onload=()=>r(i);i.src=s})
const snd=new Sound(Object.fromEntries(Object.entries(SFX).map(([k,u])=>[k,async()=>buf(u)])),store.get('mute',false))
if(REC){let s=9;Math.random=()=>(s=(s*16807)%2147483647)/2147483647}
let sim,view,tier=Math.min(9,+(Q.get('tier')??store.get('tier',0))),state='title',paused=false,hint=0,trailHp=1,tb=0
const newSeed=()=>Q.has('seed')?+Q.get('seed'):(Math.random()*1e9|0)
const cv=$('#c'),nc=$('#n'),nx=nc.getContext('2d');let dpr=1,maxD=Math.min(devicePixelRatio||1,touch?1.6:1.75)
function size(){const w=innerWidth,h=innerHeight;view.size(w,h,dpr);const k=Math.min(2,devicePixelRatio||1);nc.width=w*k;nc.height=h*k;view.nk=k}
const T=(s,t)=>{$(s).textContent=t}
function show(id){for(const e of document.querySelectorAll('.pane'))e.hidden=e.id!==id;document.body.dataset.s=id||'play'}
function title(){T('#t1',TX.title);T('#t2',TX.sub);T('#go',TX.start);T('#keys',touch?TX.tkeys:TX.keys);$('#how').replaceChildren(...TX.how.map(([a,b])=>{const d=document.createElement('li'),s=document.createElement('b');s.textContent=a;d.append(s,b);return d}));T('#tier',TX.tier(tier));show('title')}
function fresh(){sim=new Sim(newSeed(),tier);view.load(sim);trailHp=1;hint=0;ui(1)}
function begin(){snd.start();state='play';show('');sim.start();$('#hud').hidden=false;touchUI()}
let cap=0;function caption(a,b='',ms=2400){T('#cap b',a);T('#cap span',b);$('#cap').classList.add('on');cap=ms/1000}
function offer(){if(!sim.offer)return;show('boon');T('#boon h2',TX.pick);$('#cards').replaceChildren(...sim.offer.map((b,i)=>{const c=document.createElement('button'),h=document.createElement('b'),p=document.createElement('span');h.textContent=TX.boon[b][0];p.textContent=TX.boon[b][1];c.append(h,p);c.onclick=()=>{sim.choose(i);show('');for(const e of sim.ev)handle(e)};return c}))}
function finish(won){state='end';const s=sim.stats,g=won?sim.grade():'',best=store.get('best'+tier,null),rec=won&&(!best||s.time<best);if(rec)store.set('best'+tier,Math.round(s.time*10)/10);const f=t=>`${t/60|0}:${String(t%60|0).padStart(2,'0')}`
  if(won&&tier<9){store.set('tier',tier+1)}
  T('#e1',won?TX.won:TX.lost);T('#e2',won?`${TX.tier(tier)} · ${TX.temper[sim.temper]}`:sim.boss?TX.left(Math.ceil(sim.boss.hp/sim.boss.max*100)):TX.wave[sim.wave]);T('#grade',g);$('#end').dataset.w=won?1:0
  $('#stats').replaceChildren(...[[TX.time,f(s.time)+(rec?`  ${TX.newrec}`:best?`  (${TX.rec} ${f(best)})`:'')],[TX.hurt,s.hurt],[TX.best,s.best],[TX.broke,s.broke]].flatMap(([a,b])=>{const d=document.createElement('dt'),e=document.createElement('dd');d.textContent=a;e.textContent=b;return[d,e]}))
  T('#re',won&&tier<9?TX.next:TX.again);show('end')}
function handle(e){
  view.react(sim,e);snd.react(e)
  if(e.k==='wave')caption(TX.wave[e.n]);if(e.k==='offer')setTimeout(offer,REC?0:500);if(e.k==='gate')snd.war(1)
  if(e.k==='boss'){caption(TX.temper[sim.temper],TX.th[sim.temper],2200)}if(e.k==='won'){snd.war(0);setTimeout(()=>finish(true),REC?1e8:4600)}if(e.k==='lost'){snd.war(0);setTimeout(()=>finish(false),REC?1e8:2300)}
  if(touch&&navigator.vibrate&&!calm){if(e.k==='hurt')navigator.vibrate(60);else if(e.k==='break'||e.k==='won')navigator.vibrate([40,40,90]);else if(e.k==='hit'&&e.big)navigator.vibrate(18)}
}
const W=(s,v)=>{$(s).style.transform=`scaleX(${Math.max(0,Math.min(1,v))})`}
function ui(){const p=sim.p,b=sim.boss;W('#hp i',p.hp/p.max);if(p.flare>=100&&!hint&&state==='play'){hint=1;caption(TX.ready,TX.burst[touch?1:0],2200)}T('#hp em',`${Math.max(0,p.hp)}`);W('#lan i',p.flare/100);$('#lan').classList.toggle('full',p.flare>=100);$('#bFl').classList.toggle('full',p.flare>=100);$('#bFl').style.setProperty('--k',p.flare/100);$('#bDa').style.setProperty('--k',Math.min(1,p.stam/2));W('#sta i',p.stam/2)
  const on=b&&b.st!=='enter';$('#boss').classList.toggle('on',!!on&&state==='play');if(b){const v=b.hp/b.max;trailHp+=(v-trailHp)*.045;W('#boss .h',v);W('#boss .g',trailHp);W('#boss .k',b.st==='broken'?1-b.t/3.3:b.brk/b.brkMax);$('#boss').classList.toggle('br',b.st==='broken');T('#boss b',TX.boss);const l=sim.lit(b.x,b.z);T('#boss span',l?TX.light:TX.dark);$('#boss').classList.toggle('lit',l)}
  const c=sim.stats.combo;$('#combo').classList.toggle('on',c>2);if(c>2)T('#combo b',c)}
// input
const key={},press={};const map={KeyW:'u',ArrowUp:'u',KeyS:'d',ArrowDown:'d',KeyA:'l',ArrowLeft:'l',KeyD:'r',ArrowRight:'r'},act={KeyJ:'atk',KeyZ:'atk',Space:'dash',KeyK:'dash',ShiftLeft:'dash',KeyL:'flare',KeyX:'flare'}
addEventListener('keydown',e=>{if(e.code==='Escape'||e.code==='KeyP'){pause(!paused);return}if(map[e.code])key[map[e.code]]=1;else if(act[e.code]&&!e.repeat)press[act[e.code]]=1;else return;if(state==='play')e.preventDefault()})
addEventListener('keyup',e=>{if(map[e.code])key[map[e.code]]=0});addEventListener('blur',()=>{for(const k in key)key[k]=0})
const joy={id:null,x:0,y:0,mx:0,mz:0},el=$('#joy')
cv.addEventListener('contextmenu',e=>e.preventDefault())
cv.addEventListener('pointerdown',e=>{if(state!=='play')return;if(e.pointerType==='touch'||touch){if(joy.id==null){joy.id=e.pointerId;joy.x=e.clientX;joy.y=e.clientY;joy.mx=joy.mz=0;el.classList.add('on');el.style.transform=`translate(${e.clientX}px,${e.clientY}px)`;el.firstElementChild.style.transform='';cv.setPointerCapture?.(e.pointerId)}}else if(e.button===2)press.dash=1;else{press.atk=1;key.m=1}})
addEventListener('pointermove',e=>{if(e.pointerId!==joy.id)return;let x=e.clientX-joy.x,y=e.clientY-joy.y;const d=Math.hypot(x,y),m=46;if(d>m){x*=m/d;y*=m/d}joy.mx=Math.abs(x)<5&&Math.abs(y)<5?0:x/m;joy.mz=Math.abs(x)<5&&Math.abs(y)<5?0:y/m;el.firstElementChild.style.transform=`translate(${x}px,${y}px)`})
const up=e=>{if(e.pointerId===joy.id){joy.id=null;joy.mx=joy.mz=0;el.classList.remove('on')}key.m=0};addEventListener('pointerup',up);addEventListener('pointercancel',up)
let hold=0;for(const [id,k] of[['#bAt','atk'],['#bDa','dash'],['#bFl','flare']]){const b=$(id);b.addEventListener('pointerdown',e=>{e.preventDefault();press[k]=1;if(k==='atk')hold=1;b.classList.add('dn')});for(const u of['pointerup','pointercancel','pointerleave'])b.addEventListener(u,()=>{b.classList.remove('dn');if(k==='atk')hold=0})}
function touchUI(){$('#pad').hidden=!touch}
function pause(v){if(state!=='play'||sim.phase==='boon')return;paused=v;if(v){T('#pause h2',TX.pause);T('#rs',TX.resume);show('pause')}else show('')}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause(true)});$('#pz').onclick=()=>pause(true);$('#rs').onclick=()=>pause(false)
const mb=$('#mu');const mu=()=>{mb.setAttribute('aria-pressed',snd.on);mb.setAttribute('aria-label',TX.sound);mb.classList.toggle('off',!snd.on)};mb.onclick=()=>{snd.mute(snd.on);store.set('mute',!snd.on);mu()};mu();$('#pz').setAttribute('aria-label',TX.pause)
T('#bAt',TX.atk);T('#bDa',TX.dash);T('#bFl',TX.flare)
$('#go').onclick=begin;$('#re').onclick=()=>{if($('#end').dataset.w==='1'&&tier<9)tier++;view.B.root.visible=false;fresh();begin()}
function input(){if(REC||Q.has('auto'))return window.__in?window.__in(sim):bot(sim,1);const o={mx:(key.r?1:0)-(key.l?1:0)+joy.mx,mz:(key.d?1:0)-(key.u?1:0)+joy.mz,atk:press.atk||hold||key.m,dash:press.dash,flare:press.flare};press.atk=press.dash=press.flare=0;return o}
let acc=0;const H=1/120
function tick(dt){
  let s=0;if(!paused&&state!=='title'){s=view.time(dt);acc+=s;let inp=input();while(acc>=H){acc-=H;for(const e of sim.step(H,inp))handle(e);inp={mx:inp.mx,mz:inp.mz}}}else s=state==='title'?dt:0
  if(cap>0&&(cap-=dt)<=0)$('#cap').classList.remove('on');view.frame(sim,dt,s);if(view.foot){view.foot=0;snd.play('step',.07,2.1)}if(view.bstep){view.bstep=0;snd.play('step',.5,.8)}ui();view.drawNums(nx,paused?0:dt,view.nk)
}
async function main(){
  const [a,b,c]=await Promise.all([fc,fn,fr].map(img));const A={knight:unpack(buf(kn)),husk:unpack(buf(hu)),boss:unpack(buf(bo)),room:unpack(buf(ro)),img:[a,b,c]}
  try{view=new View(cv,A,{low:touch,calm})}catch(e){T('#load',lang==='ko'?'이 브라우저에서는 3D 화면을 열 수 없습니다.':'This browser cannot open the 3D view.');return}
  view.tx={dodge:TX.dodge,cover:TX.cover,broke:TX.brk};dpr=REC?+(Q.get('d')||1):Math.min(maxD,touch?1.25:1.5);size();addEventListener('resize',size);fresh();title();$('#load').hidden=true
  window.__g={get sim(){return sim},view,snd,begin,tick,offer,finish};if(REC){view.frame(sim,.016,.016);window.done=1;return}
  // resizing clears the canvas, so it happens before a frame is drawn, only downwards, and at most a few times: going up and down again showed as black blinks
  let last=performance.now(),n=0,sum=0,cut=0;const loop=t=>{requestAnimationFrame(loop);const dt=Math.min(.05,(t-last)/1000);last=t;n++;sum+=dt;if(n===90){if(sum/n>.024&&dpr>.75&&cut<4){cut++;dpr=Math.max(.75,dpr*.85);size()}n=sum=0}tick(dt)};requestAnimationFrame(loop);window.done=1
}
main()
