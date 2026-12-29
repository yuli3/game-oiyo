'use strict'
const screenCanvas=document.querySelector('canvas'), ctx=screenCanvas.getContext('2d')
let c=ctx
const mock=new Image(), ink='#4b2517', cream='#ffe1ae', red='#ae2919', blue='#20375b'
const rand=(a,b)=>a+Math.random()*(b-a), pick=a=>a[Math.floor(Math.random()*a.length)]
function layer(w,h,draw){
 const prev=c, el=document.createElement('canvas')
 el.width=w; el.height=h;c=el.getContext('2d')
 c.lineCap=c.lineJoin='round';draw();c=prev;return el
}
function paint(fill,edge,width){
 if(fill){c.fillStyle=fill;c.fill()}
 if(edge){c.lineWidth=width;c.strokeStyle=edge;c.stroke()}
}
function path(d,fill,edge=ink,w=3){
 const p=new Path2D(d)
 if(fill){c.fillStyle=fill;c.fill(p)}
 if(edge){c.lineWidth=w;c.strokeStyle=edge;c.stroke(p)}
}
function line(d,col=ink,w=2){path(d,null,col,w)}
function oval(x,y,a,b,col,edge=null,w=2,r=0){
 c.beginPath();c.ellipse(x,y,a,b,r,0,Math.PI*2);paint(col,edge,w)
}
function at(x,y,r,fn,sx=1,sy=sx){
 c.save();c.translate(x,y);c.rotate(r);c.scale(sx,sy);fn();c.restore()
}
function label(str,x,y,size,color='#63170d',border='',width=7,max=900){
 c.font='900 '+size+'px "AppleMyungjo","Nanum Myeongjo","Batang","Noto Serif KR",serif'
 c.textAlign='center';c.textBaseline='middle'
 if(border){c.strokeStyle=border;c.lineWidth=width;c.strokeText(str,x,y,max)}
 c.fillStyle=color;c.fillText(str,x,y,max)
}
function cut(d){c.save();c.clip(new Path2D(d));c.drawImage(mock,0,0,940,1672);c.restore()}
let paper,sky,skies,ground,seal,grainPile,texture
function scenery(){
 const tile=layer(100,92,()=>{
  for(let i=0;i<4;i++)at(i%2*100,(i>>1)*92,0,()=>c.drawImage(mock,408,103,50,46,0,0,50,46),i%2?-1:1,i>1?-1:1)
 })
 paper=c.createPattern(tile,'repeat')
 texture=layer(940,1672,()=>{
  c.fillStyle=paper;c.fillRect(0,0,940,1672)
  for(let i=0;i<46000;i++)oval(rand(0,940),rand(0,1672),rand(1,6),rand(.2,1.2),pick(['#fff6ca99','#622d1660']),null,0,rand(0,4))
 })
 skies=[0,1,2].map(view=>layer(940,1672,()=>{
  c.fillStyle='#ffd49c';c.fillRect(0,0,940,1672)
  c.globalAlpha=.44;c.drawImage(texture,0,0);c.globalAlpha=1
  c.save()
  c.translate(0,[-52,-155,-305][view])
  c.globalAlpha=.82
  for(let i=0;i<5;i++)at(i*270-175,rand(537,586),0,()=>{
   c.save();c.clip(new Path2D('M0 155 Q38 124 44 78 Q48 45 69 25 L94 12 Q128 1 148 7 L179 18 L205 52 L222 58 L245 88 L280 111 Q324 83 361 102 L437 163 L450 196 H0Z'))
   c.drawImage(mock,0,1479,450,193,0,0,450,193);c.restore()
  },1.12,1.47)
  path('M-5 803 Q168 659 423 740 Q722 636 945 729 V1000 H-5Z','#8e984c','#514828')
  path('M-5 726 Q223 784 410 774 Q799 736 945 805 V991 H-5Z','#e5aa44','#775126')
  for(let i=0;i<8;i++)line('M0 '+(740+i*19)+' Q220 '+(797+i*12)+' 465 785 T945 '+(820+i*10),'#99612a',3)
  for(let i=0;i<760;i++)oval(rand(0,940),rand(798,925),2,9,pick(['#985420','#ffdb67','#c47b19']),null,0,rand(-1,1))
  if(view===0){
   at(92,681,0,house,.52)
   at(804,668,0,house,.61)
  }else if(view===1){
   at(216,730,0,house,1.02)
   at(697,749,0,house,1.1)
  }
  c.globalAlpha=1
  path('M-5 934 Q440 830 945 915 V2040 H-5Z','#edb574','#9d6632')
  c.globalAlpha=.6;c.drawImage(texture,0,900);c.globalAlpha=1
  for(let i=0;i<680;i++)oval(rand(0,940),rand(930,1470),rand(2,15),rand(.7,3),pick(['#96562266','#ffdf9e','#ffde94']),null,0,rand(-.15,.15))
  c.restore()
  cut('M0 0H940V460L895 418L837 414L775 476L632 435L700 391L558 363L442 379L411 425L308 399L235 495L140 461L0 513Z')
  c.fillStyle=paper;c.fillRect(72,221,199,64);c.fillRect(612,220,280,66)
 }))
 ground=layer(940,1672,()=>{
  cut('M0 1384L28 1380L28 1350L90 1383L130 1393L184 1420L220 1471L286 1483L319 1518L400 1560L500 1572L598 1540L665 1490L740 1460L765 1416L833 1368L862 1350L940 1365V1672H0Z')
 })
 seal=layer(940,1672,()=>{
  cut('M287 1410 Q285 1387 309 1373 Q292 1342 330 1323 Q319 1293 350 1285 Q372 1250 399 1262 Q410 1240 438 1249 Q471 1220 503 1248 Q542 1243 553 1272 Q602 1272 600 1314 Q628 1321 619 1354 Q657 1376 633 1406 Q653 1433 615 1452 Q622 1485 591 1495 Q593 1530 550 1528 Q535 1551 500 1546 Q465 1580 435 1546 Q402 1554 381 1531 Q351 1534 344 1502 Q308 1494 310 1462 Q289 1448 304 1431Z')
 })
 grainPile=layer(940,400,()=>{
  for(let i=0;i<445;i++){
   const x=rand(-460,460)
   if(Math.abs(x)<190&&i%5)continue
   grain(470+x,180+rand(-41,46)+Math.abs(x)*.065+Math.random()**6*150,rand(-.6,.6),rand(.58,1.13))
  }
 })
}
function house(){
 path('M-111 -24H107V72H-111Z',cream)
 for(let x=-98;x<111;x+=51){
  path('M'+x+' -10v80h6v-80Z','#90512c')
  if(x<60)path('M'+(x+13)+' 12h26v49h-26Z',blue)
 }
 path('M-148 0Q-119 -13 -99 -58Q-72 -102 36 -95Q96 -92 111 -50Q124 -15 151 -4Q118 15 6 1Q-86 12 -148 0Z','#c58330')
 for(let i=-18;i<=18;i++)line('M'+i*4+' '+(-88+i*i*.09)+' Q'+i*5+' -29 '+i*7.5+' -4',i%2?'#ffce64':'#925325',2)
 line('M-106 -45Q0 -35 109 -47M-92 -65Q0 -54 97 -66',ink,3)
}
function grain(x,y,r,s,color){
 at(x,y,r,()=>{
  path('M-14 0Q-1 -11 14 0Q1 10 -14 0Z',color||pick(['#ffc443','#ffe077','#ee9b19']),'#a54d12',1.5)
  line('M-8 -1Q-4 -4 5 -2','#fff1ae',1.8)
 },s)
}
function bundle(stage){
 const h=469+stage*8, w=337+stage*8, waist=70+stage*3
 const el=layer(w+100,h+100,()=>{
  c.translate(w/2+50,h+95)
  for(let i=0;i<112;i++){
   const t=i/55.5-1, x=t*waist, y=-h*rand(.48,.66)*(1-.34*Math.abs(t))
   const d='M'+(x*1.57+rand(-9,9))+' '+rand(-12,0)+' Q'+x+' -93 '+x+' -168 Q'+x+' '+(-h*.46)+' '+(t*w*.38)+' '+y
   line(d,'#7c390e',10);line(d,pick(['#e38a14','#f8ac28','#ad5b0f','#ffca48']),7)
   line(d,'#ffdf6e99',1.6)
  }
  for(let i=0;i<60;i++){
   const t=rand(-1,1),x=t*waist, s=t>0?1:-1
   const y=-175-rand(.11,.61)*(h-175),end=t*w*.45
   path('M'+x+' -172 Q'+(x+rand(-17,17))+' '+(y-54)+' '+end+' '+y+' Q'+(x+21*s)+' '+(y-5)+' '+x+' -172','#efa027','#a4500f',1.5)
  }
  for(let i=0;i<47+stage*4;i++){
   const t=rand(-1,1), side=t>0?1:-1
   const endX=t*w*.48, endY=-h+95+Math.abs(t)*h*.28+rand(0,h*.25)+Math.max(0,stage-4)*6*(i%3===0?1:0)
   const x0=endX-side*rand(94,153), y0=endY+rand(-12,60), arch=rand(86,157)
   const d='M'+(t*waist)+' -170 Q'+(t*waist)+' '+(y0+90)+' '+x0+' '+y0+' Q'+(x0+endX)/2+' '+(endY-arch)+' '+endX+' '+endY
   line(d,'#9c500f',6);line(d,'#f2a122',3)
   for(let j=0;j<=11;j++){
    const u=j/11,x=x0+(endX-x0)*u,y=y0*(1-u)**2+2*(1-u)*u*(endY-arch)+u*u*endY
    const r=Math.atan2(2*((endY-arch-y0)*(1-u)+arch*u),endX-x0)
    grain(x,y,r,1.19)
    if(j<11)grain(x+Math.sin(r)*9,y-Math.cos(r)*9,r-.55,1.02)
   }
  }
  for(let i=0;i<3;i++)for(let x=-waist-7;x<=waist+10;x+=12)grain(x,-145+i*14+10*(x/waist)**2,i===1?-.46:.48,1.24)
 })
 return {el,w,h}
}
function logArt(){
 return layer(620,255,()=>{
  oval(310,204,303,34,'#83411a66')
  for(let x of [102,495])for(let s of [-1,1])at(x,71,s*.4,()=>{
   path('M-18 0L-15 151Q0 159 18 150L17 0Z','#8b4420')
   line('M-9 16L-7 144M11 30L12 136','#c37633',4)
  })
  path('M60 12Q300 1 562 14L563 137Q260 151 55 136Q-12 73 60 12Z','#904522')
  for(let i=0;i<28;i++){
   const y=18+i*4
   line('M53 '+y+' Q230 '+(y+rand(-19,19))+' 300 '+y+' T557 '+y,pick(['#4e2616','#b15c24','#e38938','#61351f']),rand(1,5))
  }
  for(let x of [253,386])for(let i=0;i<4;i++)oval(x,72,37-i*9,14-i*3,'#8c4121','#542616',2)
  for(let x of [105,462])for(let i=0;i<4;i++){
   const d='M'+(x+i*11)+' 12q-27 64 0 125'
   line(d,ink,14);line(d,'#dc8d2d',10);line(d,'#ffcf64',3)
  }
  for(let i=0;i<6;i++)oval(554,74,59-i*9,63-i*10,'#e99443','#663216',i?2:5)
  line('M604 49l-25 9 8 -13M528 129l7 -24','#65341a',4)
 })
}

const sheets=Array.from({length:7},()=>new Image())
const crew=[
 [216,1122,.7],[724,1122,.7],
 [124,817,.337],[816,817,.337],
 [177,633,.257],[763,633,.257],[341,623,.228]
]
function person(index,frame){
 const [x,y,size]=crew[index],side=index%2?-1:1
 at(x,y,0,()=>{
  oval(8,-3,181,19,'#652f1466')
  c.drawImage(sheets[index],frame%2*820,Math.floor(frame/2)*680,820,680,-335,-650,820,680)
 },side*size,size)
}
function eventRibbon(name,effect){
 at(470,426,0,()=>{
  path('M-306 -30Q-255 -36 0 -32T306 -30L293 0L306 30Q150 36 0 32T-306 30L-293 0Z','#243b42',ink,4)
  line('M-296 -24Q-235 -29 0 -26T296 -24M-296 24Q-235 29 0 26T296 24','#ecb05a',2)
  label(name,-160,1,35,'#ffd272','',0,198)
  oval(-40,0,4,4,'#ffd272')
  label(effect,117,1,31,'#fff2ce','',0,285)
 })
}
