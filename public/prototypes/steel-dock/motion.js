// 원본 두 시트의 좌표를 그대로 써서 작은 화면에서도 절단면과 회전축이 맞도록 한다 (2026-12-28).
// 왼팔, 오른팔, 화면 왼쪽 다리, 화면 오른쪽 다리 순서. 앞 두 점은 관절과 끝점이다.
const rigs=[
 [
  [350,195,608,240,'M340 0H620V250H360L335 230L345 192L325 153L357 119Z'],
  [160,208,94,234,'M0 96H135L137 175L218 190L212 275L135 263H0Z'],
  [176,282,101,495,'M0 263H138L206 279L240 358V585H0Z'],
  [332,286,350,545,'M313 251L399 237H468V585H246V366L285 324Z']
 ],[
  [1065,211,1156,250,'M1056 185L1197 150V282H1091L1056 273Z'],
  [904,199,700,296,'M630 0H950L945 125L921 176L926 248L860 266L780 318H630Z'],
  [927,304,895,540,'M781 322L865 267L939 265L964 324L992 358V583H770Z'],
  [1100,302,1158,487,'M1040 340L1087 284L1210 258V583H1000V374Z']
 ],[
  [462,768,528,791,'M425 741L545 706V837L455 848L419 807Z'],
  [259,781,42,853,'M0 640H310L368 656L311 704L255 801L268 845L156 899H0Z'],
  [256,877,145,1140,'M0 903L164 898L263 847L301 878L288 945L335 1000V1254H0Z'],
  [422,902,448,1198,'M357 947L418 848L537 841L590 895V1254H349Z']
 ],[
  [911,728,1184,875,'M862 649L935 627L1040 558H1254V902H1148L1062 799L970 814L919 789L916 739L865 715Z'],
  [735,758,653,793,'M600 593H773L787 698L759 745L790 809L703 823H600Z'],
  [817,890,745,1200,'M600 830L789 836L848 847L887 946L917 1001V1254H600Z'],
  [1015,907,1116,1166,'M961 971L1003 851L1065 831L1123 913L1254 986V1254H930Z']
 ],[
  [393,115,568,58,'M326 0H620V143L466 169L412 207L390 144L340 113Z'],
  [351,204,603,175,'M279 181L336 137L390 151L422 214L465 170L620 143V323H401L308 277Z'],
  [160,311,78,525,'M0 285L137 289L234 338L220 422V627H0Z'],
  [312,330,321,581,'M250 356L280 296L335 285L433 346L461 627H226V422Z']
 ],[
  [1148,173,1182,397,'M1078 0H1254V421H1141L1135 302L1101 219L1096 132Z'],
  [890,114,648,470,'M635 0H957L907 114L887 199L843 294L797 358L759 493H635Z'],
  [919,303,838,571,'M772 407L855 289L903 258L957 286L975 351L967 620H755Z'],
  [1080,281,1140,488,'M1033 341L1065 255L1100 231L1140 304L1138 405L1215 456V620H997Z']
 ]
]
const layers=[]
function prepareRig(s){
 const [sx,sy,sw,sh]=sprites[s],source=s>=4?atlas:sheet
 if(!source.width)return
 const make=()=>{
  const c=document.createElement('canvas')
  c.width=Math.ceil(sw/2);c.height=Math.ceil(sh/2)
  const g=c.getContext('2d')
  g.scale(c.width/sw,c.height/sh);g.translate(-sx,-sy)
  g.imageSmoothingQuality='high'
  if(s===3)g.clip(new Path2D('M600 642H927L1032 558H1254V1254H600Z'))
  return g
 }
 const body=make(),intact=make()
 body.drawImage(source,0,0)
 intact.drawImage(source,0,0)
 const limbs=rigs[s].map(([ax,ay,ex,ey,path])=>{
  const g=make(),mask=new Path2D(path)
  g.clip(mask);g.drawImage(body.canvas,sx,sy,sw,sh)
  body.globalCompositeOperation='destination-out';body.fill(mask)
  return {image:g.canvas,x:ax-sx,y:ay-sy,endX:ex-sx,endY:ey-sy}
 })
 return layers[s]={body:body.canvas,intact:intact.canvas,limbs,sw,sh}
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const clamp=v=>Math.max(0,Math.min(1,v))
const mix=(a,b,k)=>a+(b-a)*k
function facing(s,u){
 const c=walk?.u===u?walk.destination.c:u.c
 return ((s===0||s===4)&&c>0)||([1,2,5].includes(s)&&c<0)?-1:1
}
let frame=0,shot=null
const debris=[],landings=[]
function visualCell(u){
 if(walk?.u!==u)return u
 const k=walk.progress
 return {c:mix(u.c,walk.to.c,k),r:mix(u.r,walk.to.r,k)}
}
function stance(u){
 const s=sprite(u),rig=layers[s]||prepareRig(s)
 if(!rig)return
 const {sw,sh,limbs}=rig,w=size(u),scale=w/sw,flip=facing(s,u)
 let [x,y]=pos(u)
 const stride=walk?.u===u?walk:null
 const q=stride?.progress||0
 const lift=Math.sin(Math.PI*q)
 const crushed=u.hp&&!u.hp[4]
 const recoil=shot?.u===u?shot:null
 const age=fx?.v===u?Math.max(0,frame-fx.start):Infinity
 const flash=clamp(1-age/155)
 let kick=0,swing=0,extend=0
 if(recoil){
  const d=(frame-recoil.start)/recoil.wind
  const pulse=Math.sin(Math.PI*clamp((d-.83)/.58))
  if(recoil.kind===1){
   kick=-.056*Math.sin(Math.PI*clamp((d-.38)/1.08))
   swing=kick*.8
  }else{
   extend=.15*Math.sin(Math.PI*clamp((d-.46)/1.09))-.045*Math.sin(Math.PI*clamp(d/.55))
   kick=extend*.58-.09*pulse
   swing=(recoil.kind===0?.055*Math.sin(d*38):.22)*Math.sin(Math.PI*clamp(d/1.7))
  }
 }
 const dx=(recoil?recoil.dx*kick:0)+flash*.045*(fx?.dx||0)
 const dy=(recoil?recoil.dy*kick:0)-lift*.035+flash*.018
 const bob=q>.78?Math.sin(Math.PI*(q-.78)/.22)*.025:0
 const base=y+w*.11
 const offset=crushed?.14:0
 const ox=x+w*dx,oy=base+w*(dy+offset+bob)
 const joints=limbs.map((l,i)=>{
  const leg=i>=2,active=recoil?.i===i&&i<2
  const raised=leg&&stride&&(crushed||i===stride.foot)
  // 발이 닿은 동안 골반 이동을 역회전으로 상쇄하고, 마지막 칸에서 양발을 모은다 (2026-12-28).
  let angle=leg?0:(i?1:-1)*lift*.07
  if(leg&&stride){
   const lead=mix(stride.leading,stride.trailing,q)
   angle=lead*(raised?-1:1)*flip*.36
   if(raised)angle+=Math.sin(q*2*Math.PI)*stride.dir*flip*.16
  }
  if(active)angle+=swing*flip
  const pull=active?(recoil.kind===1?kick:extend):0
  const jx=leg?x+(ox-x)*.35:ox+w*pull*(recoil?.dx||0)
  const jy=leg?base+w*(dy*.4-(raised?.105*lift:0)):oy+w*pull*(recoil?.dy||0)
  const px=jx+flip*(l.x-sw/2)*scale,py=jy+(l.y-sh)*scale
  const a=(l.endX-l.x)*scale*flip,b=(l.endY-l.y)*scale
  return {px,py,angle:angle*flip,ex:px+a*Math.cos(angle)-b*Math.sin(angle),ey:py+a*Math.sin(angle)+b*Math.cos(angle),lost:i!==2&&!u.hp[i===3?4:i+2]}
 })
 const idle=!stride&&!recoil&&!flash&&!joints.some(j=>j.lost)
 return {rig,x,base,w,scale,flip,ox,oy,joints,flash,idle}
}
function articulated(g,p,reflect=false){
 const {rig,base,scale,flip,ox,oy,joints,flash}=p
 const {sw,sh,body,limbs}=rig
 g.save()
 if(reflect){g.translate(0,base*1.56);g.scale(1,-.56);g.globalAlpha=.19}
 if(p.idle){
  g.translate(ox,oy);g.scale(scale*flip,scale)
  g.drawImage(rig.intact,-sw/2,-sh,sw,sh);g.restore();return
 }
 if(flash&&!reflect&& !('filter' in g))g.globalCompositeOperation='lighter'
 if(flash&&!reflect)g.filter='brightness('+(1+flash*(reduced.matches?1:4))+') saturate(.45)'
 function limb(i){
  const {px,py,angle,lost}=joints[i],l=limbs[i]
  if(lost)return
  g.save();g.translate(px,py);g.rotate(angle);g.scale(scale*flip,scale)
  g.drawImage(l.image,-l.x,-l.y,sw,sh);g.restore()
 }
 limb(2);limb(3)
 g.save();g.translate(ox,oy);g.scale(scale*flip,scale)
 g.drawImage(body,-sw/2,-sh,sw,sh);g.restore()
 limb(0);limb(1)
 g.restore()
 for(const j of joints)if(j.lost&&!reflect)glow(j.px,j.py,p.w*.064,'#ff7518')
}
function glow(x,y,r,color){
 const light=ctx.createRadialGradient(x,y,0,x,y,r)
 light.addColorStop(0,'#fffad9');light.addColorStop(.27,color);light.addColorStop(1,'transparent')
 ctx.save();ctx.globalCompositeOperation='lighter';ctx.fillStyle=light;ctx.fillRect(x-r,y-r,2*r,2*r);ctx.restore()
}
function detach(u,part){
 const p=stance(u)
 if(!p)return
 const i=part===4?3:part-2
 const {px,py,ex,ey}=p.joints[i]
 const x=(px+ex)/2,y=(py+ey)/2
 const dir=x>W*.78?-1:x<W*.22?1:ex>p.x?1:-1
 debris.push({start:performance.now(),rig:p.rig,i,flip:p.flip,dir,
  x:x/W,y:y/H,ground:(p.base-p.w*.075)/H,w:p.w/tw})
}
function sparks(x,y,d,r,count){
 if(d<0||d>=1)return
 ctx.save();ctx.globalAlpha=(1-d)**1.4;ctx.globalCompositeOperation='lighter'
 for(let k=0;k<count;k++){
  const a=k*2.4,len=r*(.3+(k*17%31)/40),vx=Math.sin(a)*len,vy=(Math.cos(a)-.53)*len
  const px=x+vx*d,py=y+vy*d+d*d*r*.78
  ctx.strokeStyle=k%3?'#ff901c':'#fff5ac';ctx.lineWidth=k%4?1.4:2.6
  ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px-vx*.092,py-(vy+d*r*1.56)*.092);ctx.stroke()
 }
 ctx.restore()
}
function smoke(x,y,d,w){
 if(d<0||d>=1)return
 ctx.save()
 for(let k=0;k<9;k++){
  const q=d-k*.054
  if(q<=0)continue
  const r=w*(.045+q*.17),a=x+w*(q*.17+.065*Math.sin(k*5+q*4)),b=y-w*q*.64
  const puff=ctx.createRadialGradient(a,b,0,a,b,r)
  puff.addColorStop(0,k%2?'#10141b':'#91959a');puff.addColorStop(1,'#353c4400')
  ctx.globalAlpha=.73*(1-d);ctx.fillStyle=puff;ctx.fillRect(a-r,b-r,r*2,r*2)
 }
 ctx.restore()
}
function wreckage(t){
 for(let n=debris.length-1;n>=0;n--){
  const o=debris[n],d=Math.max(0,t-o.start)/1000
  if(d>3.4){debris.splice(n,1);continue}
  const {sw,sh,limbs}=o.rig,l=limbs[o.i],w=o.w*tw
  const q=clamp(d/.43),roll=clamp((d-.43)/.68),ground=o.ground*H
  const bounce=.128*Math.sin(Math.PI*clamp((d-.43)/.24))+.044*Math.sin(Math.PI*clamp((d-.67)/.16))
  const x=mix(o.x*W,Math.max(w*.18,Math.min(W-w*.18,o.x*W+o.dir*w*.63)),q*.62+.38*roll*(2-roll))
  const angle=o.dir*(q*3.4+roll*(2-roll)*3.9)
  const scale=w/sw*(1-.25*q)
  const radius=Math.abs(o.flip*(l.endX-l.x)*Math.sin(angle)+(l.endY-l.y)*Math.cos(angle))*scale*.45
  const y=mix(o.y*H,ground-radius,q*q)-w*(.62*q*(1-q)+bounce)
  ctx.save()
  ctx.globalAlpha=clamp(3.4-d)
  ctx.fillStyle='#08090788';ctx.beginPath();ctx.ellipse(x,ground+w*.1,w*.19,w*.046,0,0,7);ctx.fill()
  ctx.translate(x,y);ctx.rotate(angle)
  ctx.scale(o.flip*scale,scale)
  ctx.drawImage(l.image,-(l.x+l.endX)/2,-(l.y+l.endY)/2,sw,sh)
  ctx.restore()
  if(d>=.43&&!o.landed){o.landed=true;beep('move')}
  sparks(x,ground+w*.06,(d-.43)/.42,w*.57,17)
  sparks(x,ground+w*.06,(d-.67)/.28,w*.27,9)
  if(d<1.4)glow(x,y,w*.092*(1-d/1.4),'#fb5615')
  smoke(x,y,d/2.7,w*1.24)
 }
}
function splash(x,y,q,r){
 if(q<0||q>=1)return
 ctx.save();ctx.globalAlpha=(1-q)*.78;ctx.strokeStyle='#d7efff';ctx.lineWidth=.8
 ctx.beginPath();ctx.ellipse(x,y,r*(.18+q),r*(.06+q*.28),0,0,7);ctx.stroke()
 if(q<.55){
  ctx.beginPath()
  for(let k=-1;k<=1;k++){
   const a=x+k*q*r,b=y-r*(k?.54:.86)*Math.sin(q*5.7)
   ctx.moveTo(a,b);ctx.lineTo(a-k*.7,b+1.6)
  }
  ctx.stroke()
 }
 ctx.restore()
}
function puddles(t){
 for(let i=0;i<48;i++){
  const [a,b,z]=rain[i],d=b+t*.00083
  const x=((a+Math.floor(d)*.382)%1)*W,y=mix(topY-th*.48,topY+th*7.6,z)
  const progress=d%1
  if(progress>.82){
   const h=(1-progress)*H*.72
   ctx.strokeStyle='rgba(207,235,255,.39)';ctx.lineWidth=.8
   ctx.beginPath();ctx.moveTo(x+h*.14,y-h);ctx.lineTo(x+h*.14+1.7,y-h-12);ctx.stroke()
  }
  splash(x,y,progress*3.4,4+6*z)
 }
 for(let n=landings.length-1;n>=0;n--){
  const o=landings[n],q=(t-o.start)/345
  if(q>=1)landings.splice(n,1)
  else splash(o.x,o.y,q,o.r)
 }
}
function impactPoint(v,j){
 const p=stance(v)
 if(!p)return pos(v)
 if(j<2)return [p.ox,p.oy-p.w*(j?.55:.78)]
 const a=p.joints[j===4?3:j-2]
 return [mix(a.px,a.ex,.4),mix(a.py,a.ey,.4)]
}
function weaponEffect(t){
 if(!shot)return
 const {u,v,i,j,kind,start,wind}=shot,d=(t-start)/wind
 if(d>2){shot=null;return}
 const p=stance(u)
 if(!p||kind===4)return
 const {ex:x,ey:y}=p.joints[i],[tx,ty]=impactPoint(v,j)
 ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(ty-y,tx-x))
 const length=Math.hypot(tx-x,ty-y)
 if(kind===1&&d>.38&&d<1.2){
  const k=clamp((d-.38)/.62)
  ctx.globalCompositeOperation='lighter';ctx.globalAlpha=clamp((1.2-d)*4)
  glow(0,0,p.w*(.27-.19*k),'#ff8b19')
  ctx.fillStyle='#fff4b1';ctx.beginPath();ctx.moveTo(0,-4);ctx.lineTo(23*(1-k),0);ctx.lineTo(0,4);ctx.fill()
  ctx.shadowColor='#ff5c0e';ctx.shadowBlur=6
  ctx.fillRect(length*Math.max(0,k-.41),-1,length*Math.min(k,.41),2)
  glow(k*length,0,6,'#ff9620')
 }else if(kind!==1&&d>.45&&d<1.55){
  const k=Math.sin((d-.45)/1.1*Math.PI)
  ctx.globalAlpha=k
  if(kind===0){
   for(let n=0;n<4;n++){
    const a=(n+d*14)%4
    ctx.strokeStyle='#ffdb8c';ctx.lineWidth=1.5
    ctx.beginPath();ctx.ellipse(-a*4,0,2+a,2+2*a,-.32,0,Math.PI*1.55);ctx.stroke()
   }
  }
  ctx.strokeStyle=kind===3?'#191e23':'#ffbd5f';ctx.lineWidth=kind===3?4:2
  ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(length*k,0);ctx.stroke()
  if(kind===3){ctx.strokeStyle='#b2b8b8';ctx.lineWidth=1;ctx.stroke()}
  glow(length*k,0,9,'#ff7722')
 }
 ctx.restore()
}
function impact(t){
 const scene=$('scene')
 if(!fx)return
 const {v,start,label,dx,big,x:rx,y:ry}=fx,d=Math.max(0,t-start)/850
 let x=rx*W,y=ry*H
 if(!reduced.matches&&d<.41){
  const force=Math.min(7,1+fx.dmg*.09+(big?1:0))*[.85,1,.66,.66,.92][fx.j]
  const k=Math.sin(Math.PI*Math.sqrt(d/.41))*(1-d/.41)
  scene.style.transform='translate('+(-dx*k*force*Math.cos(d*36))+'px,'+(-k*force*(fx.j===4?1:.6))+'px) scale('+(1+k*force*.007)+')'
 }else if(scene.style.transform)scene.style.transform=''
 const r=size(v)*(big?.99:.58)
 if(d<.25)glow(x,y,r*.56*(1-d*4),'#ff6713')
 sparks(x,y,d*1.4,r,big?40:20)
 if(big)smoke(x,y,d,r)
 ctx.save()
 if(fx.perfect){
  ctx.globalAlpha=clamp(1-d*1.7);ctx.strokeStyle='#83ffde';ctx.lineWidth=3
  ctx.beginPath();ctx.arc(x,y,r*(.25+Math.sqrt(d)*1.65),0,Math.PI*2);ctx.stroke()
  ctx.font='900 17px system-ui';ctx.textAlign='center';ctx.fillStyle='#83ffde';ctx.strokeStyle='#08211f'
  const cx=Math.max(58,Math.min(W-58,x))
  ctx.strokeText('PERFECT',cx,y+26);ctx.fillText('PERFECT',cx,y+26)
 }
 if(!reduced.matches)for(let n=0;n<(big?11:5);n++){
  ctx.save();ctx.globalAlpha=clamp(1-d*1.5)
  ctx.translate(x+r*Math.sin(n*7)*d*2,y+r*d*(2.8*d-1.4+Math.cos(n*5)))
  ctx.rotate(n+d*13);ctx.fillStyle=n%2?'#a2bfd0':'#463535';ctx.fillRect(-3,-2,6,4)
  ctx.fillStyle='#ffbd64';ctx.fillRect(-3,-2,6,1);ctx.restore()
 }
 ctx.restore()
 ctx.save();ctx.globalAlpha=clamp(1-d*d)
 ctx.textAlign='center';ctx.font='900 16px sans-serif';ctx.lineWidth=4;ctx.strokeStyle='#160e09';ctx.fillStyle='#ffe3ab'
 x=Math.min(W-58,Math.max(58,x));y-=25+d*44
 ctx.strokeText(label,x,y);ctx.fillText(label,x,y);ctx.restore()
 if(d>=1)fx=null
}
