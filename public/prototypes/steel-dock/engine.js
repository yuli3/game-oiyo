const parts=['머리','몸통','왼팔','오른팔','다리']
const tools=[
 {name:'드릴',weight:8,power:46,range:1},
 {name:'리벳건',weight:5,power:24,range:4},
 {name:'집게',weight:6,power:35,range:2},
 {name:'인양 훅',weight:16,power:40,range:4},
 {name:'충각',weight:0,power:12,range:1}
]
const missions=['부두 탈환','하역장 돌파','적재 구역','철판 절단장','외항 방어선','선체 조립동','침수 도크','야간 봉쇄','최후의 방벽','거대 크레인']
const cells=[]
for(let r=0;r<=14;r++)for(let c=-4;c<=4;c++)if((r+c)%2===0) cells.push({r,c})
const distance=(a,b)=>Math.max(Math.abs(a.c-b.c),Math.abs(a.r-b.r))
const same=(a,b)=>a.c===b.c&&a.r===b.r
let roll=Math.random, modifier
const conditions=['강풍 · 이동 −1','정전 · 적 사거리 −1','폭우 · 적 원거리 빗나감 20%','야간 특근 · 점수 +20%']
const choose=list=>list[Math.floor(roll()*list.length)]
const alive=u=>u.hp[1]>0
const team=side=>units.filter(u=>alive(u)&&u.enemy===side)
const opponents=u=>team(!u.enemy)
const arms=u=>[0,1].filter(i=>u.hp[i+2]>0)
const weapons=u=>arms(u).length?arms(u):[2]
const weapon=(u,i)=>tools[i===2?4:u.gear[i]]
const weight=g=>tools[g[0]].weight+tools[g[1]].weight
const speed=u=>u.hp[4]===0?1:(u.boss||weight(u.gear)>=14?3:4)-(modifier===0?1:0)
const reach=(u,i)=>Math.max(1,weapon(u,i).range-(u.hp[0]?0:2)-(modifier===1&&u.enemy?1:0))
const canHit=(u,v,i)=>distance(u,v)<=reach(u,i)
let cargo,stage,turn,units,phase,score,baseScore,gear
function campaign(){
 gear=[[0,1],[1,2],[2,1]]
 score=0
 startStage(1)
}
function startStage(n){
 stage=n;turn=1;phase='player';baseScore=score
 units=[]
 modifier=Math.floor(roll()*conditions.length)
 const flank=choose([-1,1])
 cargo=[{r:choose([6,8]),c:flank*4,type:6},{r:choose([6,8]),c:-flank*4,type:7}]
 if(stage>=3)cargo.push({r:choose([6,8]),c:2*flank,type:choose([6,7])})
 if(stage>=6)cargo.push({r:choose([6,8]),c:-2*flank,type:7})
 if(roll()<.65)cargo.push({r:7,c:choose([-3,-1,1,3]),type:choose([6,7])})
 function add(c,r,name,g,enemy=false,boss=false){
  let h=boss?218:enemy?38+stage*4:96
  let hp=[.28,1,.42,.42,.53].map(x=>Math.ceil(x*h))
  units.push({id:units.length,c,r,name,gear:g,enemy,boss,hp,max:hp.slice(),guard:false,moved:false,done:false})
 }
 add(0,12,'해머',gear[0])
 add(-3,choose([9,11]),'볼트',gear[1])
 add(3,choose([9,11]),'앵커',gear[2])
 let loc=[[0,2],[-3,3],[3,3],[-1,5],[1,5]]
 let count=n===10?4:n>=8?5:n>=4?4:3
 if(count===4&&roll()<.5)loc[3]=loc[4]
 for(let i=0;i<count;i++){
  let [c,r]=loc[i],boss=n===10&&!i
  if(i===1||i===2)r=choose([1,3,5])
  if(!i&&!boss)r=choose([2,4])
  add(c,r,boss?'개조 거대 크레인':'경비기 '+(i+1),boss?[3,0]:[choose([0,2,0,2,1]),choose(n<4?[1,2,2]:[1,1,2])],true,boss)
 }
}
function moves(u){
 const result=[{c:u.c,r:u.r,path:[]}]
 if(!u.moved)for(const tile of result){
  if(tile.path.length>=speed(u))continue
  for(const p of cells)if(distance(p,tile)===1&&!result.some(q=>same(p,q))&&!cargo.some(b=>same(b,p))&&!units.some(v=>alive(v)&&same(p,v)))
    result.push({...p,path:[...tile.path,p]})
 }
 return result.slice(1)
}
function move(u,p){u.c=p.c;u.r=p.r;u.moved=true}
function power(u,v,i){
 const factor=u.boss?1:u.enemy?.48+.036*stage:1
 return Math.max(1,Math.round(weapon(u,i).power*factor*(v.guard?.45:1)))
}
function award(points){score+=modifier===3?Math.round(points*1.2):points}
function attack(u,v,i,part,perfect=false){
 if(modifier===2&&u.enemy&&distance(u,v)>1&&roll()<.2)return 0
 const amount=Math.min(Math.round(power(u,v,i)*(perfect?1.15:1)),v.hp[part])
 v.hp[part]-=amount
 if(v.enemy)award(amount+(alive(v)?0:v.boss?1000:100))
 return amount
}
function finish(u,guard=false){
 u.done=true;u.guard=guard
 if(!team(true).length){award(Math.max(0,20-turn)*10);phase=stage===10?'won':'garage';return}
 if(!team(false).length){phase='lost';return}
 if(!team(u.enemy).some(v=>!v.done)){
  phase=u.enemy?'player':'enemy'
  if(u.enemy)turn++
  for(const v of opponents(u))v.moved=v.done=v.guard=false
 }
}
function plan(u){
 let best=-Infinity,choice
 const targets=opponents(u)
 for(const p of [u,...moves(u)]){
  let d=Math.min(...targets.map(v=>distance(v,p)))
  let value=-d*4-distance(p,u)*.1
  if(value>best){best=value;choice={p}}
  for(const v of targets)for(const i of weapons(u)){
   if(distance(p,v)>reach(u,i))continue
   let dmg=power(u,v,i)
   let rank=100+dmg+(v.hp[1]<=dmg?100:0)-v.hp[1]*.25-distance(p,u)*.25
   if(rank>best){
    best=rank
    let part=1
    if(u.enemy&&v.hp[1]>dmg&&roll()<.48)
     part=choose([0,2,3,4].filter(j=>v.hp[j]))??1
    choice={p,v,i,part}
   }
  }
 }
 return choice
}
