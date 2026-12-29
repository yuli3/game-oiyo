// key poses in radians. bones hang along -y; right side is -x. missing joints fall back to the rest pose of the actor
const L=(a,b,t)=>a+(b-a)*t, S=t=>t<0?0:t>1?1:t*t*(3-2*t), O=t=>t<0?0:t>1?1:1-(1-t)**3
export const mix=(A,B,t)=>{const o={};for(const k of new Set([...Object.keys(A),...Object.keys(B)])){const a=A[k]||[0,0,0],b=B[k]||[0,0,0];o[k]=[L(a[0],b[0],t),L(a[1],b[1],t),L(a[2],b[2],t)]}return o}
const add=(A,B)=>{const o={...A};for(const k in B){const a=o[k]||[0,0,0];o[k]=[a[0]+B[k][0],a[1]+B[k][1],a[2]+B[k][2]]}return o}
const seq=(t,ks)=>{for(let i=0;i<ks.length-1;i++)if(t<ks[i+1][0])return mix(ks[i][1],ks[i+1][1],(ks[i+1][2]||S)((t-ks[i][0])/(ks[i+1][0]-ks[i][0])));return ks[ks.length-1][1]}
// ── knight
const K={chest:[.12,-.18,0],head:[-.05,.16,0],uR:[-.25,-.1,-.32],fR:[-.75,0,0],hR:[.55,0,0],uL:[-.55,.1,.3],fL:[-.95,0,0],hL:[1.45,0,0],tL:[-.22,0,.08],sL:[.32,0,0],tR:[.12,0,-.1],sR:[.3,0,0],hips:[0,.12,0],pos:[0,-.045,0]}
const kn=o=>({...K,...o})
const SW=[[kn({hips:[0,-.5,0],chest:[.1,-.75,0],head:[0,.8,0],uR:[-1.35,-1.05,-.5],fR:[-.7,0,0],hR:[.9,0,0],tL:[-.5,0,.1],sL:[.5,0,0],tR:[.35,0,-.1],sR:[.25,0,0],pos:[0,-.08,0]}),
           kn({hips:[0,.35,0],chest:[.3,.75,0],head:[-.1,-.6,0],uR:[-1.25,1.0,.1],fR:[-.12,0,0],hR:[1.45,0,0],uL:[.3,.2,.75],tL:[-.75,0,.05],sL:[.75,0,0],tR:[.55,0,-.05],sR:[.2,0,0],pos:[0,-.16,.1]})],
          [kn({hips:[0,.45,0],chest:[.15,.85,0],head:[0,-.8,0],uR:[-1.5,1.25,.2],fR:[-.9,0,0],hR:[1,0,0],tL:[-.5,0,.05],sL:[.6,0,0],tR:[.4,0,-.05],pos:[0,-.1,0]}),
           kn({hips:[0,-.35,0],chest:[.22,-.7,-.1],head:[-.1,.6,0],uR:[-1.2,-1.25,-.4],fR:[-.1,0,0],hR:[1.4,0,0],uL:[-.9,.3,.5],tL:[.4,0,.05],sL:[.2,0,0],tR:[-.75,0,-.05],sR:[.75,0,0],pos:[0,-.14,.1]})],
          [kn({hips:[0,0,0],chest:[-.4,-.1,0],head:[.3,.1,0],uR:[-2.75,0,-.25],fR:[-.8,0,0],hR:[.5,0,0],uL:[-2.0,.2,.3],fL:[-.5,0,0],tL:[-.6,0,.05],sL:[.7,0,0],tR:[.3,0,-.05],pos:[0,.02,0]}),
           kn({hips:[.25,0,0],chest:[.6,.1,0],head:[-.35,-.1,0],uR:[-.95,.25,-.05],fR:[-.1,0,0],hR:[1.35,0,0],uL:[.5,0,.7],tL:[-1.15,0,.1],sL:[1.2,0,0],tR:[.75,0,-.1],sR:[.5,0,0],pos:[0,-.32,.15]})]]
export function knightPose(p,t,run){
  let P=add(K,{chest:[Math.sin(t*1.9)*.02,0,0],uL:[Math.sin(t*1.9)*.03,0,0]}),r=14
  if(run>.02){const w=run.ph,s=Math.sin(w),c=Math.cos(w),R=kn({hips:[.16,s*.14,0],chest:[.24,-s*.2,0],head:[-.22,s*.08,0],tL:[-.18-s*.78,0,.05],sL:[.35+Math.max(0,c)*1.05,0,0],tR:[-.18+s*.78,0,-.05],sR:[.35+Math.max(0,-c)*1.05,0,0],uR:[.15-s*.35,0,-.35],fR:[-.85,0,0],hR:[.2,0,0],uL:[-.75+s*.15,.1,.3],fL:[-.85,0,0],hL:[1.4+s*.12,0,0],pos:[0,-.06+Math.abs(c)*.05,0]});P=mix(P,R,run.k)}
  if(p.st==='atk'){const [a,b]=SW[p.c],C=[[.4,.13],[.4,.12],[.62,.24]][p.c];P=seq(p.t,[[0,P],[C[1]*.55,a],[C[1]+.035,b,O],[C[0]*.72,b],[C[0]+.12,K]]);r=60}
  if(p.st==='dash'){P=kn({hips:[.75,0,0],chest:[.35,0,0],head:[-.7,0,0],uR:[.9,0,-.5],fR:[-.3,0,0],hR:[1.1,0,0],uL:[.2,0,.5],fL:[-.6,0,0],hL:[.6,0,0],tL:[-1.35,0,.1],sL:[1.3,0,0],tR:[.55,0,-.1],sR:[.9,0,0],pos:[0,-.38,0]});r=34}
  if(p.st==='hit'){P=kn({chest:[-.4,.35,0],head:[-.35,0,0],uR:[.3,0,-.8],uL:[.2,0,.8],tL:[.3,0,.1],tR:[-.4,0,-.1],pos:[0,-.08,-.05]});r=30}
  if(p.st==='flare'){P=kn({chest:[-.25,.3,0],head:[-.4,0,0],uL:[-2.95,0,.15],fL:[-.15,0,0],hL:[3.0,0,0],uR:[.35,0,-.7],tL:[-.3,0,.1],tR:[.35,0,-.12],pos:[0,.0,0]});r=22}
  if(p.st==='dead'){P=seq(p.t,[[0,K],[.5,kn({hips:[.1,0,0],chest:[.5,0,0],head:[.5,0,0],uR:[-.2,0,-.2],fR:[-.2,0,0],uL:[-.2,0,.3],fL:[-.2,0,0],hL:[.4,0,0],tL:[-1.45,0,.1],sL:[2.4,0,0],tR:[-.1,0,-.1],sR:[1.6,0,0],pos:[0,-.5,0]})],[1.5,kn({hips:[1.45,.2,0],chest:[.15,0,0],head:[.1,.6,0],uR:[-2.4,0,-.4],fR:[-.3,0,0],uL:[-1.6,0,.6],fL:[-.2,0,0],hL:[.2,0,0],tL:[.0,0,.1],sL:[.2,0,0],tR:[.05,0,-.1],sR:[.3,0,0],pos:[0,-.84,.2]})]]);r=40}
  return[P,r]
}
// ── husk
const H={hips:[.25,0,0],chest:[.25,0,0],head:[-.35,0,.15],uL:[-.55,0,.2],fL:[-.8,0,0],uR:[-.35,0,-.2],fR:[-.6,0,0],tL:[-.35,0,.05],sL:[.6,0,0],tR:[-.1,0,-.05],sR:[.45,0,0],pos:[0,-.07,0]}
export function huskPose(h,t){
  const w=t*(h.mv||2)*2.6+h.id,s=Math.sin(w),c=Math.cos(w);let P=add(H,{tL:[-s*.6,0,0],tR:[s*.6,0,0],sL:[Math.max(0,c)*.7,0,0],sR:[Math.max(0,-c)*.7,0,0],chest:[0,s*.18,s*.08],head:[Math.sin(t*3+h.id)*.1,0,Math.sin(t*2.3+h.id)*.2],uL:[s*.2,0,0],uR:[-s*.2,0,0],pos:[0,Math.abs(c)*.05,0]}),r=12
  if(h.st==='rise'){const k=S(h.t/.9);P=mix({...H,hips:[1.3,0,0],chest:[.6,0,0],head:[.5,0,0],uL:[-2.4,0,.4],uR:[-2.2,0,-.4],pos:[0,-1.25,0]},P,k);r=60}
  if(h.st==='wind'){P={...H,hips:[-.05,-.3,0],chest:[-.35,-.5,0],head:[-.2,.6,0],uR:[-2.7,-.2,-.5],fR:[-.6,0,0],uL:[-2.2,.2,.5],fL:[-.9,0,0],tL:[-.5,0,.1],tR:[.35,0,-.1],pos:[0,-.12,-.08]};r=13}
  if(h.st==='lunge'){P={...H,hips:[.5,.3,0],chest:[.55,.45,0],head:[-.7,-.4,0],uR:[-1.05,.4,.1],fR:[-.1,0,0],uL:[-1.0,-.3,0],fL:[-.15,0,0],tL:[-1.0,0,.1],sL:[.9,0,0],tR:[.6,0,-.1],sR:[.5,0,0],pos:[0,-.26,.1]};r=32}
  if(h.st==='stun'){P={...H,hips:[-.35,0,0],chest:[-.5,.4,0],head:[-.7,.3,0],uR:[.4,0,-1],uL:[.3,0,1],tL:[-.4,0,.1],tR:[.2,0,-.1],pos:[0,-.05,-.1]};r=30}
  if(h.st==='die'){const k=S(h.t/.55);P=mix(P,{...H,hips:[-1.4,.4,0],chest:[-.35,0,0],head:[-.6,.5,0],uR:[-1.6,0,-1.1],uL:[-1.9,0,1.1],tL:[.2,0,.2],sL:[.5,0,0],tR:[-.3,0,-.2],sR:[.9,0,0],pos:[0,-.72,-.2]},k);r=60}
  return[P,r]
}
// ── bell-warden
const B={hips:[.08,0,0],chest:[.14,0,0],head:[-.06,0,0],uR:[-.35,0,-.42],fR:[-.5,0,0],hR:[.1,0,0],uL:[-.15,0,.42],fL:[-.6,0,0],tL:[-.18,0,.08],sL:[.3,0,0],tR:[-.12,0,-.08],sR:[.3,0,0],pos:[0,-.06,0]}
const bb=o=>({...B,...o})
const UP=bb({chest:[-.42,-.12,0],head:[.35,0,0],uR:[-2.75,.1,-.25],fR:[-.55,0,0],hR:[.9,0,0],uL:[-2.5,-.2,.25],fL:[-.8,0,0],tL:[-.35,0,.12],pos:[0,.02,-.1]}),DOWN=bb({hips:[.4,0,0],chest:[.62,.05,0],head:[-.5,0,0],uR:[-1.0,.25,-.05],fR:[-.12,0,0],hR:[1.45,0,0],uL:[-.9,-.3,.1],fL:[-.3,0,0],tL:[-.95,0,.1],sL:[1.05,0,0],tR:[.2,0,-.1],sR:[.6,0,0],pos:[0,-.4,.25]})
const SA=bb({hips:[0,-.35,0],chest:[.2,-.85,0],head:[0,.85,0],uR:[-1.15,-1.1,-.4],fR:[-.35,0,0],hR:[1.2,0,0],uL:[-.9,.2,.4],pos:[0,-.12,0]}),SB=bb({hips:[0,.4,0],chest:[.3,.95,0],head:[-.05,-.7,0],uR:[-1.15,1.15,.1],fR:[-.1,0,0],hR:[1.5,0,0],uL:[.4,0,.9],tL:[-.6,0,.1],sL:[.7,0,0],tR:[.35,0,-.1],pos:[0,-.2,.1]})
const RING=bb({chest:[-.3,.0,0],head:[-.25,0,.25],uL:[-2.35,-.5,.35],fL:[-1.2,0,0],uR:[.2,0,-.7],pos:[0,-.05,0]}),RING2=bb({chest:[.28,-.1,0],head:[.25,0,-.35],uL:[-2.2,-1.15,.1],fL:[-1.75,0,0],uR:[.1,0,-.8],pos:[0,-.2,0]})
export function bossPose(b,t,mv){
  const w=t*3.1,s=Math.sin(w),c=Math.cos(w);let P=add(B,{chest:[Math.sin(t*1.4)*.035,0,0],uL:[0,0,Math.sin(t*1.4)*.03]}),r=7
  if(mv>.05)P=add(P,{tL:[-s*.5*mv,0,0],tR:[s*.5*mv,0,0],sL:[Math.max(0,c)*.6*mv,0,0],sR:[Math.max(0,-c)*.6*mv,0,0],hips:[0,s*.12*mv,c*.05*mv],chest:[0,-s*.16*mv,-c*.05*mv],uL:[s*.3*mv,0,0],uR:[-s*.12*mv,0,0],pos:[0,Math.abs(c)*.09*mv,0]})
  const T=b.t
  if(b.st==='enter')P=T<1.3?P:seq(T-1.3,[[0,P],[.35,bb({chest:[-.45,0,0],head:[-.4,0,0],uR:[-.2,0,-1.1],uL:[-.2,0,1.1],pos:[0,.03,0]})],[1.1,bb({chest:[-.42,0,Math.sin(t*22)*.03],head:[-.45,0,Math.sin(t*26)*.06],uR:[-.2,0,-1.15],uL:[-.2,0,1.15]})],[1.6,B]]),r=T<1.3?7:30
  if(b.st==='roar'){P=seq(T,[[0,P],[.45,bb({chest:[.5,0,0],head:[.3,0,0],uR:[-.8,0,-.2],uL:[-.8,0,.2],pos:[0,-.35,0]})],[.62,bb({chest:[-.45,0,Math.sin(t*24)*.03],head:[-.45,0,Math.sin(t*27)*.07],uR:[-.3,0,-1.2],uL:[-.3,0,1.2]}),O],[1.2,bb({chest:[-.4,0,Math.sin(t*24)*.03],head:[-.4,0,Math.sin(t*27)*.06],uR:[-.3,0,-1.15],uL:[-.3,0,1.15]})],[1.5,B]]);r=30}
  if(b.st==='slam'){P=seq(T,[[0,P],[.62,UP],[.9,add(UP,{chest:[-.08,0,0]})],[1.0,DOWN,x=>x*x],[1.35,DOWN],[1.7,B]]);r=40}
  if(b.st==='sweep'){P=seq(T,[[0,P],[.5,SA],[.76,add(SA,{chest:[0,-.12,0]})],[.95,SB,O],[1.2,SB],[1.55,B]]);r=40}
  if(b.st==='toll'){const n=(b.f||0),u=T-(1.15+(n-1)*.62);P=T<1.0?seq(T,[[0,P],[.75,RING],[1.0,add(RING,{uL:[0,.25,0]})]]):n===0?seq(T-1,[[0,RING],[.15,RING2,O]]):u<.3?mix(RING2,add(RING,{head:[Math.sin(t*40)*.05,0,Math.sin(t*33)*.12]}),S(u/.3)):seq(u,[[.3,RING],[.5,RING],[.62,RING2,O]]);r=40}
  if(b.st==='charge'){P=T<.95?seq(T,[[0,P],[.6,bb({hips:[.35,0,0],chest:[.6,.4,0],head:[-.7,-.2,0],uR:[.5,0,-.5],uL:[-1.3,-.3,.2],fL:[-1.5,0,0],tL:[-.9,0,.1],sL:[1.1,0,0],tR:[.5,0,-.1],sR:[.6,0,0],pos:[0,-.35,-.2]})]]):(()=>{const q=t*11,s=Math.sin(q),c=Math.cos(q);return bb({hips:[.45,s*.15,0],chest:[.5,.35,0],head:[-.7,-.2,0],uR:[.6,0,-.6],uL:[-1.4,-.35,.15],fL:[-1.5,0,0],tL:[-.3-s*.8,0,.1],sL:[.4+Math.max(0,c)*.9,0,0],tR:[-.3+s*.8,0,-.1],sR:[.4+Math.max(0,-c)*.9,0,0],pos:[0,-.2+Math.abs(c)*.12,.1]})})();r=26}
  if(b.st==='snuff'){P=T<1.6?seq(T,[[0,P],[.7,bb({chest:[-.35,0,0],head:[-.3,0,0],uR:[-1.2,-.7,-.6],fR:[-.5,0,0],uL:[-1.2,.7,.6],fL:[-.5,0,0]})],[1.6,bb({chest:[-.5,0,Math.sin(t*16)*.03],head:[-.4,0,Math.sin(t*19)*.05],uR:[-1.3,-.9,-.6],uL:[-1.3,.9,.6],pos:[0,.06,0]})]]):seq(T-1.6,[[0,UP],[.12,bb({chest:[.5,0,0],uR:[-.9,.3,0],uL:[-.9,-.3,0],pos:[0,-.3,0]}),O],[.6,B]]);r=26}
  if(b.st==='call'){P=seq(T,[[0,P],[.55,UP],[.78,add(DOWN,{pos:[0,.15,0]}),x=>x*x],[1.1,DOWN],[1.45,B]]);r=36}
  if(b.st==='daze'){P=bb({chest:[.35,Math.sin(t*4)*.15,0],head:[.25,Math.sin(t*4)*.3,.2],uR:[-.3,0,-.3],uL:[-.6,0,.3],pos:[0,-.2,0]});r=10}
  const KNEEL=bb({hips:[.25,0,0],chest:[.6+Math.sin(t*2.6)*.04,0,.08],head:[.4,.1,.2],uR:[-.75,0,-.2],fR:[-.2,0,0],hR:[1.1,0,0],uL:[-1.05,0,.2],fL:[-.15,0,0],tL:[-1.5,0,.15],sL:[1.75,0,0],tR:[-.15,0,-.1],sR:[1.85,0,0],pos:[0,-.82,0]})
  if(b.st==='broken'){P=T<.35?seq(T,[[0,P],[.18,bb({chest:[-.6,.3,0],head:[-.6,0,.4],uR:[.3,0,-1.2],uL:[.2,0,1.2]}),O],[.35,KNEEL]]):T>2.85?mix(KNEEL,B,S((T-2.85)/.45)):KNEEL;r=24}
  if(b.st==='die'){P=seq(T,[[0,B],[.4,bb({chest:[-.6,.2,0],head:[-.6,0,.4],uR:[.3,0,-1.2],uL:[.2,0,1.2]}),O],[1.3,KNEEL],[2.2,add(KNEEL,{chest:[.15,0,0]})],[3.1,{...KNEEL,hips:[1.25,0,.1],chest:[.3,0,0],head:[.3,0,.3],uR:[-1.8,0,-.5],uL:[-1.8,0,.5],tL:[-.3,0,.2],sL:[.8,0,0],tR:[0,0,-.2],sR:[.6,0,0],pos:[0,-1.15,.6]},x=>x*x]]);r=30}
  return[P,r]
}
export function applyPose(R,[P,rate],dt,snap){
  const k=snap?1:1-Math.exp(-rate*dt)
  for(const n in R.J){const o=R.J[n];if(n==='root')continue;const a=P[n]||[0,0,0];o.rotation.x+=(a[0]-o.rotation.x)*k;o.rotation.y+=(a[1]-o.rotation.y)*k;o.rotation.z+=(a[2]-o.rotation.z)*k}
  const h=R.J.hips,rs=h.userData.rest,q=P.pos||[0,0,0];h.position.x+=(rs[0]+q[0]-h.position.x)*k;h.position.y+=(rs[1]+q[1]-h.position.y)*k;h.position.z+=(rs[2]+q[2]-h.position.z)*k
}
