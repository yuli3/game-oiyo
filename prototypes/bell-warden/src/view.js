import * as T from 'three'
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js'
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import {ShaderPass} from 'three/examples/jsm/postprocessing/ShaderPass.js'
import {sculptMaterial,buildRig,capped} from './model.js'
import {Particles,flame,mark,ringWave,Trail,Cape} from './fx.js'
import {knightPose,huskPose,bossPose,applyPose} from './anim.js'
import {ROOM,LIGHT_R} from './sim.js'
const R=Math.random,TAU=Math.PI*2,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const Final={uniforms:{tDiffuse:{value:null},t:{value:0},hurt:{value:0},ab:{value:0},dead:{value:0},asp:{value:1}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec2 u;uniform sampler2D tDiffuse;uniform float t,hurt,ab,dead,asp;
 vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.2))+t)*43758.5);}
 void main(){vec2 c=u-.5;float d=dot(c,c);vec2 o=c*d*ab*.09;vec3 x=vec3(texture2D(tDiffuse,u-o).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u+o).b);
 x*=1.22;x=aces(x);float l=dot(x,vec3(.25,.65,.1));x=mix(vec3(l),x,1.06-.8*dead);x=mix(x*vec3(.92,.95,1.1),x*vec3(1.06,.99,.93),smoothstep(.0,.5,l));x=pow(max(x,0.),vec3(1./2.2))*1.;
 float v=smoothstep(.95,.18,length(c*vec2(min(asp,1.35),1.)*vec2(1.,1.1)));x*=mix(.34,1.,v);x=mix(x,vec3(.42,.02,.01)*(.4+l),hurt*(1.-v)*.95);x+=(h(u*900.)-.5)*.014;gl_FragColor=vec4(x,1.);}`}
const Cap={uniforms:{tDiffuse:{value:null}},vertexShader:Final.vertexShader,fragmentShader:`varying vec2 u;uniform sampler2D tDiffuse;void main(){vec4 c=texture2D(tDiffuse,u);float m=max(c.r,max(c.g,c.b));gl_FragColor=m>=0.&&m<1e4?vec4(max(c.rgb,0.)*min(1.,3.2/max(m,1e-4)),1.):vec4(0.,0.,0.,1.);}`}
export class View{
  constructor(canvas,A,{low=false,calm=false}={}){
    this.A=A;this.low=low;this.calm=calm
    const r=this.r=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;r.toneMapping=T.NoToneMapping
    const s=this.s=new T.Scene();s.background=new T.Color(.004,.005,.008);s.fog=new T.FogExp2(0x05070b,.021)
    this.cam=new T.PerspectiveCamera(30,1,1,90);this.focus=V(0,0,2);this.shake=0;this.zoom=1
    this.env();this.mats()
    s.add(new T.HemisphereLight(0x4a5f8c,0x1c120c,.8))
    const m=this.moon=new T.SpotLight(0x86a6e8,1500,60,.52,.75,2);m.position.set(-9,19,-9);m.target.position.set(1.5,0,.5);m.castShadow=true;m.shadow.mapSize.set(low?1024:2048,low?1024:2048);m.shadow.bias=-.0006;m.shadow.normalBias=.03;m.shadow.camera.near=6;m.shadow.camera.far=40;s.add(m,m.target)
    this.lamp=new T.PointLight(0xff9a4a,30,11,1.9);s.add(this.lamp)
    if(!low){this.lamp.castShadow=true;this.lamp.shadow.mapSize.set(512,512);this.lamp.shadow.bias=-.004;this.lamp.shadow.normalBias=.05;this.lamp.shadow.camera.near=.25}
    this.fl=new T.PointLight(0xffc080,0,16,1.8);s.add(this.fl);this.bl=new T.PointLight(0xff5a18,0,9,1.8);s.add(this.bl)
    this.fireL=[0,1,2,3].map(()=>{const l=new T.PointLight(0xff8a38,0,10.5,1.7);s.add(l);return l})
    this.sp=new Particles(s,low?700:1400,true);this.sm=new Particles(s,low?160:300,false)
    this.trail=new Trail(s,72);this.btrail=new Trail(s,90,[1.5,.42,.08]);this.marks=[...Array(20)].map(()=>{const k=mark();k.visible=false;s.add(k);return k});this.rings=[...Array(8)].map(()=>{const k=ringWave();k.visible=false;s.add(k);return k})
    this.fires=[...Array(26)].map(()=>{const f=flame(.8,1);f.visible=false;s.add(f);return f})
    this.room()
    const K=this.K=buildRig('knight',A.knight,this.mk);s.add(K.root);K.sword=new T.Mesh(A.knight.sword,this.mk);K.sword.castShadow=true;K.sword.rotation.x=1.35;K.J.hR.add(K.sword);K.lan=new T.Mesh(A.knight.lantern,this.mk);K.J.hL.add(K.lan);K.root.scale.setScalar(1.12)
    // seen through whatever stands in front of the player
    const gh=new T.ShaderMaterial({vertexShader:'varying vec3 n,e;void main(){vec4 m=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;e=-m.xyz;gl_Position=projectionMatrix*m;}',fragmentShader:'varying vec3 n,e;void main(){float f=pow(clamp(1.-abs(dot(normalize(n),normalize(e))),0.,1.),2.4);gl_FragColor=vec4(vec3(.95,.42,.13)*(f*.75+.018),1.);}',depthFunc:T.GreaterDepth,depthWrite:false,blending:T.AdditiveBlending});for(const m of[...K.meshes,K.sword]){const g=new T.Mesh(m.geometry,gh);g.renderOrder=9;m.renderOrder=10;m.add(g)}
    this.cape=new Cape(s);this.cape.mesh.renderOrder=10;this.glow=flame(.13,.24);s.add(this.glow);this.run={ph:0,k:0}
    this.hp=[...Array(14)].map(()=>{const mat=sculptMaterial({scale:2.4,rim:[.14,.17,.27]});const h=buildRig('husk',A.husk,mat);h.root.visible=false;s.add(h.root);return h})
    const B=this.B=buildRig('boss',A.boss,this.mb);B.root.visible=false;s.add(B.root);B.ham=new T.Mesh(A.boss.hammer,this.mb);B.ham.castShadow=true;B.ham.rotation.x=1.5;B.J.hR.add(B.ham)
    this.halo();this.dust()
    const t=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,samples:low?2:4});this.c=new EffectComposer(r,t);this.c.addPass(new RenderPass(s,this.cam));this.c.addPass(new ShaderPass(Cap));this.bloom=new UnrealBloomPass(new T.Vector2(4,4),.42,.55,1.05);this.c.addPass(this.bloom);this.f=new ShaderPass(Final);this.c.addPass(this.f)
    this.nums=[];this.T=0;this.stop=0;this.ghost=0
  }
  mats(){this.mk=sculptMaterial({scale:2.2,rim:[.24,.3,.48]});this.mb=sculptMaterial({scale:.75,rim:[.11,.14,.23],bump:.9});this.mr=sculptMaterial({scale:.55,rim:[.015,.02,.035],bump:1})}
  env(){const s=new T.Scene();s.background=new T.Color(.012,.016,.026);const b=(x,y,z,w,h,c)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(...c),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);s.add(m)};b(-6,9,-6,6,3,[1.6,2.2,3.6]);b(8,2,2,2,4,[4,1.7,.5]);b(-8,2,4,2,3,[2.8,1.1,.3]);b(1,2,9,3,2,[1.5,.7,.25]);b(0,-6,0,20,20,[.05,.035,.025]);const p=new T.PMREMGenerator(this.r);this.s.environment=p.fromScene(s,.05).texture;this.s.environmentIntensity=.55}
  room(){
    const A=this.A,s=this.s,t=(i,srgb)=>{const x=new T.Texture(A.img[i]);x.wrapS=x.wrapT=T.RepeatWrapping;x.repeat.set(7,7);x.anisotropy=8;if(srgb)x.colorSpace=T.SRGBColorSpace;x.needsUpdate=true;return x}
    const f=new T.Mesh(new T.PlaneGeometry(46,46),capped(new T.MeshStandardMaterial({map:t(0,1),normalMap:t(1),roughnessMap:t(2),aoMap:t(2),metalness:0,normalScale:new T.Vector2(1.1,1.1),color:0x9a9aa2})));f.rotation.x=-Math.PI/2;f.receiveShadow=true;s.add(f)
    const put=(g,x,z,ry,sc=1,y=0)=>{const m=new T.Mesh(A.room[g],this.mr);m.position.set(x,y,z);m.rotation.y=ry;m.scale.setScalar(sc);m.castShadow=m.receiveShadow=true;s.add(m);return m}
    const W=ROOM.w+.55,D=ROOM.d+.5;put('gate',0,-D,0,1.02);[[-8.2,'wall0'],[-4.1,'wall1'],[4.1,'wall1'],[8.2,'wall2']].forEach(([x,g])=>put(g,x,-D,0,1.03))
    ;[[-5.6,'wall1'],[-1.5,'wall0'],[2.6,'wall2'],[6.7,'wall0']].forEach(([z,g])=>put(g,-W,z,Math.PI/2,1.03));[[-5.6,'wall2'],[-1.5,'wall1'],[2.6,'wall0'],[6.7,'wall2']].forEach(([z,g])=>put(g,W,z,-Math.PI/2,1.03))
    const dark=new T.Mesh(new T.PlaneGeometry(3.4,5),new T.MeshBasicMaterial({color:0x020203}));dark.position.set(0,2,-D-.9);s.add(dark);this.gateGlow=flame(3.4,3.6);this.gateGlow.position.set(0,0,-D-.5);this.gateGlow.material.uniforms.k.value=0;s.add(this.gateGlow)
    for(const [x,z,g,sc] of[[-9.6,-6.6,'rubble0',1.5],[9.4,-6.7,'rubble2',1.7],[9.7,3.8,'rubble1',1.3],[-9.8,5.9,'rubble2',1.6],[6.6,7.7,'rubble0',1.3],[-5.4,7.8,'rubble1',1.5]])put(g,x,z,x*z,sc)
    put('bell',-7.6,8.9,.7,.95,-.1);this.pil=[];this.bra=[];this.dyn=new T.Group();s.add(this.dyn)
    // moonlight through the broken roof
    const g=new T.CylinderGeometry(1.2,4.6,20,24,1,true),b=new T.Mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{t:{value:0}},vertexShader:'varying vec2 u;varying vec3 n,e;void main(){u=uv;vec4 m=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;e=-m.xyz;gl_Position=projectionMatrix*m;}',fragmentShader:'varying vec2 u;varying vec3 n,e;uniform float t;void main(){float f=pow(abs(dot(normalize(n),normalize(e))),2.2);float s=.7+.3*sin(u.x*44.+t*.2)*sin(u.x*17.);gl_FragColor=vec4(vec3(.16,.22,.36)*f*s*smoothstep(0.,.35,u.y)*.34,1.);}'}));b.position.set(-3.4,9,-4);b.rotation.set(-.42,0,-.5);s.add(b);this.beam=b
  }
  halo(){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),g=x.createRadialGradient(64,64,2,64,64,64);g.addColorStop(0,'rgba(255,130,45,.34)');g.addColorStop(.3,'rgba(255,80,18,.1)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,128,128);const t=new T.CanvasTexture(c);this.hl=[...Array(6)].map(()=>{const s=new T.Sprite(new T.SpriteMaterial({map:t,blending:T.AdditiveBlending,depthWrite:false,transparent:true}));s.visible=false;this.s.add(s);return s})
    const lr=new T.Mesh(new T.RingGeometry(.965,1,72).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xff9440,transparent:true,opacity:.2,blending:T.AdditiveBlending,depthWrite:false}));this.lr=[0,1,2,3].map(()=>{const m=lr.clone();m.position.y=.03;this.s.add(m);return m})}
  dust(){for(let i=0;i<60;i++)this.mote()}
  mote(){const a=R();this.sp.add((R()*2-1)*10,R()*4+.2,(R()*2-1)*7,(R()-.5)*.25,.05+R()*.12,(R()-.5)*.25,4+R()*5,.018,.012,a<.5?.5:.18,a<.5?.26:.24,a<.5?.1:.4)}
  load(sim){
    for(const m of this.marks){m.own=null;m.visible=false}
    this.dyn.clear();this.pil=sim.pillars.map(p=>{const m=new T.Mesh(this.A.room.pillar,this.mr);m.position.set(p.x,0,p.z);m.rotation.y=p.rot;m.scale.set(1,p.h,1);m.castShadow=m.receiveShadow=true;this.dyn.add(m);return m})
    this.bra=sim.fires.map(f=>{const mt=sculptMaterial({scale:1.2,rim:[.03,.03,.05]});const m=new T.Mesh(this.A.room.brazier,mt);m.position.set(f.x,0,f.z);m.rotation.y=f.x;m.castShadow=m.receiveShadow=true;this.dyn.add(m);return m})
    for(const h of this.hp){h.root.visible=false;h.id=0}this.B.root.visible=false;this.B.root.position.y=0;this.mb.userData.u.uDis.value=0;this.mb.userData.u.uFlash.value=0;this.cape.first=1;this.nums=[];this.won=0;this.dead=0;this.kPrev=null
    this.focus.set(0,0,5.8);applyPose(this.K,knightPose(sim.p,0,this.run),0,1)
  }
  size(w,h,d){this.w=w;this.h=h;this.r.setPixelRatio(d);this.r.setSize(w,h,false);this.c.setPixelRatio(d);this.c.setSize(w,h);this.cam.aspect=w/h;this.cam.updateProjectionMatrix();this.f.uniforms.asp.value=w/h}
  spark(x,y,z,n,dir,sp=7,col=[2.6,1.3,.4]){for(let i=0;i<n;i++){const a=dir==null?R()*TAU:dir+(R()-.5)*1.7,v=sp*(.3+R()),u=R();this.sp.add(x+(R()-.5)*.2,y+(R()-.5)*.3,z+(R()-.5)*.2,Math.sin(a)*v,1.5+R()*sp*.7,Math.cos(a)*v,.25+R()*.5,.035+u*.03,.01,col[0]*(.6+u),col[1]*(.6+u),col[2]*(.6+u),14,1.5)}}
  smoke(x,z,n,r=.6,c=[.09,.085,.08],y=.2,sp=1){for(let i=0;i<n;i++){const a=R()*TAU,k=R();this.sm.add(x+Math.sin(a)*r*k,y+R()*.3,z+Math.cos(a)*r*k,Math.sin(a)*sp*(.5+R()),.3+R()*.9,Math.cos(a)*sp*(.5+R()),.9+R()*1.1,.45+R()*.4,1.5+R()*1.4,c[0],c[1],c[2],0,1.3)}}
  // room light for a blow: soft, slow to fade, and never more than about twice a second (WCAG 2.3.1 allows three)
  flash(x,y,z,k,c=0xffc080){if(this.calm)return;const w=this.T-(this.flT??-9);if(w<.5&&k<45||w<.34)return;this.flT=this.T;this.fl.position.set(x,Math.max(y,1.8),z);this.fl.color.set(c);this.flP=Math.min(16,k*.24)}
  num(x,y,z,s,o={}){this.nums.push({x:x+(R()-.5)*.5,y,z,s,t:0,vx:(R()-.5)*40,...o})}
  react(sim,e){
    const big=e.boss?2.3:1.15
    switch(e.k){
      case'hit':{const d=Math.hypot(e.px-e.x,e.pz-e.z)||1,off=e.boss?1.05:.25,x=e.x+(e.px-e.x)/d*off,z=e.z+(e.pz-e.z)/d*off,y=e.boss?1.25+R()*.7:1.1
        const trail=e.kind==='trail';if(!trail){this.spark(x,y,z,(e.big?30:15)*(this.low?.6:1)|0,e.ang,e.big?10:7,e.lit?[3,1.5,.4]:[1.5,1.5,1.9]);this.sp.add(x,y,z,0,0,0,.09,e.big?1.25:.95,.2,e.lit?.7:.34,e.lit?.3:.36,e.lit?.09:.46);this.flash(x,y+.3,z,e.big?20:12,e.lit?0xffb060:0xa0b8ff);this.stop=Math.max(this.stop,e.big?.085:.045);this.kick(e.big?.42:.17);if(e.boss)this.smoke(x,z,3,.3,[.12,.11,.1],y,.8);else this.smoke(x,z,2,.2,[.05,.045,.045],1,.6)}
        this.num(x,y+big*.55,z,e.dmg,{lit:e.lit,crit:e.crit,sm:trail});break}
      case'swing':break
      case'dash':this.smoke(e.x,e.z,5,.3,[.1,.095,.09],.1,1.4);break
      case'dodge':this.num(e.x,2.3,e.z,this.tx?.dodge||'회피',{txt:1});this.spark(e.x,1,e.z,14,null,4,[.45,.6,1]);break
      case'cover':this.num(e.x,2.3,e.z,this.tx?.cover||'기둥 뒤',{txt:1});break
      case'hurt':this.kick(.7);this.hurtK=1;this.stop=Math.max(this.stop,.08);this.spark(e.x,1.1,e.z,18,null,6,[2.4,.35,.1]);this.num(e.x,2.2,e.z,'-'+e.dmg,{bad:1});break
      case'heal':this.num(e.x,2.2,e.z,'+'+e.v,{heal:1});for(let i=0;i<16;i++)this.sp.add(e.x+(R()-.5)*.8,R()*.6,e.z+(R()-.5)*.8,0,1.5+R()*2,0,.8,.05,.01,1.6,1.1,.4,-1,.5);break
      case'rise':this.smoke(e.x,e.z,9,.6,[.07,.062,.06],.1,.8);this.spark(e.x,.1,e.z,12,null,3);break
      case'kill':this.smoke(e.x,e.z,8,.4,[.045,.042,.042],.8,.9);for(let i=0;i<34;i++)this.sp.add(e.x+(R()-.5)*.7,R()*1.6,e.z+(R()-.5)*.7,(R()-.5)*1.6,.6+R()*2.2,(R()-.5)*1.6,.7+R()*1.1,.05,.015,2.2,.7,.12,-.6,.8);break
      case'tell':if(e.m==='toll')this.gloom=1;break
      case'slam':this.kick(1.05);this.stop=.05;this.flash(e.x,1,e.z,70,0xff7a28);this.smoke(e.x,e.z,18,1.6,[.11,.1,.09],.1,3.2);this.spark(e.x,.15,e.z,46,null,9);this.ember(e.x,e.z,2.2);break
      case'sweep':this.kick(.6);for(let i=0;i<9;i++){const a=e.a+(R()*2-1)*1.7;this.smoke(e.x+Math.sin(a)*3.6,e.z+Math.cos(a)*3.6,2,.5,[.1,.095,.085],.1,2)}break
      case'toll':this.kick(.75);this.flash(e.x,3.6,e.z,40,0xffc070);this.spark(e.x,3.4,e.z,20,null,6,[2.6,1.7,.6]);break
      case'charge':this.smoke(e.x,e.z,10,1,[.1,.095,.085],.1,2.4);break
      case'wall':this.kick(1);this.smoke(e.x,e.z,18,1.4,[.11,.1,.09],.6,2.4);this.spark(e.x,1.6,e.z,24,null,7);break
      case'pillar':{const m=this.pil[e.i];this.smoke(e.x,e.z,e.hp?7:22,e.hp?.7:1.2,[.12,.11,.1],e.hp?1:.7,2);this.spark(e.x,1.3,e.z,e.hp?12:30,null,6,[1.2,1,.8]);this.kick(e.hp?.35:.95);if(!e.hp){m.geometry=this.A.room.rubble2;m.scale.set(1.75,1.5,1.75)}else{m.rotation.z=.045;m.position.y=-.05}break}
      case'break':this.kick(1.1);this.stop=.16;this.flash(e.x,2,e.z,75,0xffc070);this.spark(e.x,2.2,e.z,70,null,11,[3,2,.7]);this.num(e.x,4.4,e.z,this.tx?.broke||'무너짐',{txt:1,big:1});break
      case'snuffed':this.smoke(e.x,e.z,9,.2,[.075,.075,.085],1.15,.4);break
      case'light':this.flash(e.x,1.6,e.z,60,0xff9a40);this.spark(e.x,1.2,e.z,26,null,4.5);break
      case'flareBurst':this.kick(.8);this.stop=.09;this.flash(e.x,2,e.z,85,0xffb050);this.nova={x:e.x,z:e.z,t:0};this.spark(e.x,1.5,e.z,80,null,12);break
      case'roar':this.kick(.9);this.smoke(e.x,e.z,14,1.5,[.1,.09,.085],.1,3.4);break
      case'phase':this.stop=.18;this.kick(.8);break
      case'fissure':{const n=16;for(let i=0;i<n;i++){const d=i/n*e.r;this.sp.add(e.x+Math.sin(e.a)*d,.1,e.z+Math.cos(e.a)*d,(R()-.5)*1.5,3+R()*4,(R()-.5)*1.5,.5+R()*.3,.12,.02,2.6,.8,.12,8,.5)}this.smoke(e.x+Math.sin(e.a)*3,e.z+Math.cos(e.a)*3,4,2,[.08,.07,.065],.1,.6);this.kick(.25);break}
      case'won':this.won=.001;this.stop=.35;this.kick(1.2);this.flash(e.x,2.5,e.z,90,0xffb060);this.spark(e.x,2.4,e.z,90,null,12);break
      case'lost':this.stop=.3;break
    }
  }
  ember(x,z,r){for(let i=0;i<22;i++){const a=R()*TAU,d=R()*r;this.sp.add(x+Math.sin(a)*d,.05,z+Math.cos(a)*d,(R()-.5)*.6,.4+R()*1.5,(R()-.5)*.6,.8+R()*1.4,.05,.012,2.2,.6,.1,-.5,.8)}}
  kick(k){if(!this.calm)this.shake=Math.min(.8,Math.max(this.shake,k*.72)+k*.1)}
  // returns the time that the rules should advance: hit-stop freezes them for a few frames
  time(dt){if(this.stop>0){this.stop-=dt;return dt*(this.calm?1:.04)}return this.won&&this.won<1.6?dt*.35:dt}
  frame(sim,dt,sdt){
    const p=sim.p,b=sim.boss,K=this.K;this.T+=dt;const t=this.T
    // knight
    const run=this.run;const mv=p.st==='idle'?p.moving:0;run.k+=(mv-run.k)*Math.min(1,dt*12);const ph0=run.ph;run.ph+=sdt*11.2*Math.max(run.k,.0);if(run.k>.4&&Math.sin(ph0)*Math.sin(run.ph)<0){this.foot=1;this.smoke(p.x,p.z,1,.15,[.06,.058,.055],.02,.3)}
    K.root.position.set(p.x,0,p.z);let da=(p.a-K.root.rotation.y)%TAU;if(da>Math.PI)da-=TAU;if(da<-Math.PI)da+=TAU;K.root.rotation.y+=da*(1-Math.exp(-dt*26));applyPose(K,knightPose(p,t,run),sdt)
    K.root.updateMatrixWorld(true);const tip=V(0,1.1,0).applyMatrix4(K.sword.matrixWorld),bs=V(0,.35,0).applyMatrix4(K.sword.matrixWorld);this.trail.push(bs,tip,sdt,K.root.position,p.st==='atk'&&p.t>.05&&p.t<[.2,.2,.32][p.c])
    this.cape.step(Math.min(.034,Math.max(sdt,.0005)),K.J.chest.matrixWorld,K.root.position,1.3)
    const lp=V(0,-.21,0).applyMatrix4(K.lan.matrixWorld),fk=.96+.03*Math.sin(t*2.9)+.02*Math.sin(t*6.7);
    // the light hangs over the knight, not on the swinging hand: a swinging lamp throws every shadow in the hall back and forth
    {const L=this.lamp.position,k=this.lampSet?1-Math.exp(-dt*9):1;this.lampSet=1;L.x+=(p.x-L.x)*k;L.z+=(p.z+.25-L.z)*k;L.y=2.35}
    this.lamp.intensity=26*fk*(p.st==='dead'?Math.max(.12,1-p.t*.7):1);this.glow.position.copy(lp);this.glow.position.y-=.08;this.glow.material.uniforms.t.value=t
    this.mk.userData.u.uFlash.value=p.hitT>0?p.hitT*1.1:0
    // braziers
    sim.fires.forEach((f,i)=>{f.heat+=((f.lit?1:0)-f.heat)*Math.min(1,dt*5);const L=this.fireL[i],k=f.heat*(.93+.05*Math.sin(t*2.7+i*3)+.03*Math.sin(t*6.1+i));L.position.set(f.x,1.75,f.z);L.intensity=52*k;const F=this.fires[i];F.visible=f.heat>.03;F.position.set(f.x,.86,f.z);F.scale.setScalar(1.55);F.material.uniforms.k.value=f.heat;F.material.uniforms.t.value=t+i*7;this.bra[i].material.userData.u.uEmis.value.setRGB(1.9*f.heat+.03,.42*f.heat,.045*f.heat)
      const H=this.hl[i];H.visible=f.heat>.03;H.position.set(f.x,1.5,f.z);H.scale.setScalar(3.6*k);const Q=this.lr[i];Q.position.set(f.x,.03,f.z);Q.scale.setScalar(LIGHT_R*(sim.has('oil')?1.35:1));Q.material.opacity=0;Q.visible=false;if(f.lit&&R()<dt*16)this.sp.add(f.x+(R()-.5)*.35,1.2,f.z+(R()-.5)*.35,(R()-.5)*.5,1.2+R()*1.7,(R()-.5)*.5,.9+R()*1.2,.035,.01,2.4,.8,.14,-.5,.6)})
    const HL=this.hl[4];HL.visible=true;HL.position.copy(lp);HL.scale.setScalar(1.7*fk)
    // husks
    const live=new Set(sim.husks.map(h=>h.id));for(const h of this.hp)if(h.id&&!live.has(h.id)){h.id=0;h.root.visible=false}
    for(const h of sim.husks){let r=this.hp.find(q=>q.id===h.id);if(!r){r=this.hp.find(q=>!q.id);if(!r)continue;r.id=h.id;applyPose(r,huskPose({...h,st:'rise',t:0},t),0,1)}r.root.visible=h.st!=='rise'||h.t>0;r.root.position.set(h.x,0,h.z);r.root.rotation.y=h.a;r.root.scale.setScalar(h.big?1.34:1.02);applyPose(r,huskPose(h,t),sdt);const u=r.mat.userData.u;u.uFlash.value=h.hitT>0?h.hitT*3.4:h.st==='wind'?Math.min(.18,h.t*.35):0;u.uDis.value=h.st==='die'?Math.max(0,(h.t-.25)/.8):0;u.uEmis.value.setRGB(h.st==='wind'?4.5:1.9,h.st==='wind'?1.1:.42,.06)}
    // orbs share the flame pool
    let fi=4;for(const o of sim.orbs){if(fi>=this.fires.length)break;const F=this.fires[fi++];F.visible=true;F.position.set(o.x,.28+Math.sin(t*4+o.x)*.06,o.z);F.scale.setScalar(.62);F.material.uniforms.k.value=1.1;F.material.uniforms.t.value=t+o.x}
    for(const z of sim.zones)if(z.k==='fire'&&fi<this.fires.length){const F=this.fires[fi++];F.visible=true;F.position.set(z.x,0,z.z);F.scale.setScalar(.95);F.material.uniforms.k.value=Math.min(1,(z.life-z.t)*2);F.material.uniforms.t.value=t+z.x*3}
    for(;fi<this.fires.length;fi++)this.fires[fi].visible=false
    // boss
    const B=this.B;if(b){
      B.root.visible=true;const pv=this.bp||{x:b.x,z:b.z},sp=sdt>0?Math.hypot(b.x-pv.x,b.z-pv.z)/sdt:0;this.bp={x:b.x,z:b.z};this.bm=(this.bm||0)+(((b.st==='stalk'||b.st==='enter')?Math.min(1,sp/1.7):0)-(this.bm||0))*Math.min(1,dt*6);B.root.position.x=b.x;B.root.position.z=b.z;B.root.rotation.y=b.a;B.root.scale.setScalar(.94);applyPose(B,bossPose(b,sim.t,this.bm),sdt)
      if(this.bm>.4){const s=Math.sin(sim.t*3.1);if((this.bs||0)*s<0){this.bstep=1;this.kick(.16);this.smoke(b.x+(R()-.5),b.z+(R()-.5),4,.4,[.1,.092,.085],.05,.9)}this.bs=s}
      B.root.updateMatrixWorld(true);const h0=V(0,.6,0).applyMatrix4(B.ham.matrixWorld),h1=V(0,1.6,0).applyMatrix4(B.ham.matrixWorld);this.btrail.push(h0,h1,sdt*.7,B.root.position,b.st==='sweep'&&b.t>.76&&b.t<1)
      const u=this.mb.userData.u,rage=[0,.9,1.15,1.45][b.ph],ch=b.st==='toll'||b.st==='snuff'||b.st==='charge'?1+Math.min(1,b.t)*1.2:1,k=(b.st==='broken'?.35:rage)*ch*(.85+.2*Math.sin(t*6));u.uEmis.value.setRGB(1.9*k,.42*k,.045*k);u.uFlash.value=b.hitT>0?b.hitT*1.5:0;const c=V(0,.9,.9).applyMatrix4(B.J.chest.matrixWorld);this.bl.position.copy(c);this.bl.intensity=(b.st==='die'?Math.max(0,1-b.t*.5):1)*12*k
      if(b.st==='snuff'&&b.t<1.65)for(const f of sim.fires)if(f.lit&&R()<dt*50){const d=Math.hypot(b.x-f.x,b.z-f.z)||1,v=d/.7*(.75+R()*.5);this.sp.add(f.x+(R()-.5)*.7,1.1+R()*.7,f.z+(R()-.5)*.7,(b.x-f.x)/d*v+(R()-.5)*2.6,.6+R()*2.2,(b.z-f.z)/d*v+(R()-.5)*2.6,.65,.07,.03,2.6,.8,.12,-.6)}
      if(b.st==='die'){u.uDis.value=Math.max(0,(b.t-3)/3.2);if(b.t>2.9&&!this.fell){this.fell=1;this.kick(1.2);this.smoke(b.x,b.z,26,2.2,[.1,.092,.085],.1,3)}if(b.t>3&&b.t<6&&R()<dt*60){const a=R()*TAU,d=R()*1.6;this.sp.add(b.x+Math.sin(a)*d,R()*1.5,b.z+Math.cos(a)*d+1,(R()-.5),1.5+R()*2.5,(R()-.5),1.6,.07,.01,2.5,.8,.14,-.8,.5)}B.root.visible=b.t<6.4}else this.fell=0
    }else{this.bl.intensity=0;this.bp=null}
    this.gateGlow.material.uniforms.t.value=t*.6;const gk=this.gateGlow.material.uniforms.k;gk.value+=((sim.phase==='gate'||(b&&b.st==='enter')?.9:0)-gk.value)*Math.min(1,dt*3)
    // floor marks, waves
    // a mark belongs to one attack; when the attack lands the mark burns out over a quarter second instead of vanishing in one frame
    const mk=(key,o)=>{let m=this.marks.find(m=>m.own===key)||this.marks.find(m=>!m.own);if(!m)return;m.own=key;m.seen=this.T;const u=m.material.uniforms;u.kind.value=o.kind;u.f.value=o.f;u.R.value=o.R;u.arc.value=o.arc||1;u.W.value=o.W||1;m.top=o.al;m.position.set(o.x,0,o.z);m.rotation.y=o.a||0}
    for(const z of sim.zones)if(z.own==='boss')mk(z,{kind:z.k==='circle'?0:z.k==='cone'?1:2,f:z.t/z.life,R:z.r,arc:z.arc,W:z.w,al:Math.min(1,z.t*7),x:z.x,z:z.z,a:z.a})
    for(const h of sim.husks)if(h.st==='wind')mk(h,{kind:1,f:Math.min(1,h.t/.55),R:h.big?3:2.5,arc:.55,al:Math.min(1,h.t*9)*.85,x:h.x,z:h.z,a:h.a})
    for(const m of this.marks){if(!m.own){m.visible=false;continue}const k=1-(this.T-m.seen)/.26;if(k<=0){m.own=null;m.visible=false;continue}m.visible=true;m.material.uniforms.t.value=t;m.material.uniforms.al.value=m.top*k}
    let ri=0;for(const w of sim.waves){if(ri>=7)break;const m=this.rings[ri++],u=m.material.uniforms;m.visible=true;m.position.set(w.x,0,w.z);m.scale.set(w.r,1.05,w.r);u.t.value=t;u.R.value=w.r;u.al.value=Math.min(1,(22-w.r)/12)*Math.min(1,w.r/1.5);if(R()<dt*40){const a=R()*TAU;this.sm.add(w.x+Math.sin(a)*w.r,.15,w.z+Math.cos(a)*w.r,Math.sin(a)*2,.6,Math.cos(a)*2,.7,.4,1.3,.1,.09,.08,0,1.5)}}
    if(this.nova){const n=this.nova;n.t+=dt;const m=this.rings[7],u=m.material.uniforms,k=n.t/.55;m.visible=k<1;m.position.set(n.x,0,n.z);const r=.4+7*(1-(1-Math.min(1,k))**3);m.scale.set(r,2.2,r);u.t.value=t;u.R.value=r;u.al.value=.75*(1-k);if(k>=1)this.nova=null}else this.rings[7].visible=false
    for(;ri<7;ri++)this.rings[ri].visible=false
    if(R()<dt*9)this.mote();this.sp.step(sdt||.0001);this.sm.step(sdt||.0001,.5);this.flP=(this.flP||0)*Math.exp(-dt*4.5);this.fl.intensity+=(this.flP-this.fl.intensity)*Math.min(1,dt*22)
    const dim=b&&(b.st==='toll'||b.st==='snuff')?.55:1;this.mo=(this.mo??1)+((dim-(this.mo??1))*Math.min(1,dt*4));this.moon.intensity=1500*this.mo
    // camera
    const port=this.h>this.w,tx=b&&b.st!=='die'&&p.st!=='dead'?port?(p.x+b.x)/2:p.x*.68+b.x*.32:p.x*(port?.97:.85),tz=b&&b.st!=='die'&&p.st!=='dead'?port?(p.z+b.z)/2:p.z*.68+b.z*.32:p.z*.85;let zt=b?1.12:1;if(sim.phase==='intro')zt=.62;if(b&&b.st==='enter')zt=.95;if(this.won){this.won+=dt;zt=.86}if(p.st==='dead')zt=.72
    if(port&&b&&b.st!=='enter'&&!this.won&&p.st!=='dead')zt=Math.max(1.2,Math.min(1.5,(Math.abs(p.x-b.x)+5.2)/(.536*this.w/this.h)/20));this.s.fog.density=port?.013:.021;
    this.zoom+=(zt-this.zoom)*Math.min(1,dt*1.6);const e=sim.phase==='intro'?[port?0:0,p.z+(port?1.6:1.25)]:b&&b.st==='enter'?[0,b.z+1.2]:this.won&&b?[b.x*.7+p.x*.3,b.z*.7+p.z*.3]:[tx,tz];const lx=port?8.6:5.4;this.focus.x+=(Math.max(-lx,Math.min(lx,e[0]))-this.focus.x)*Math.min(1,dt*3.4);this.focus.z+=(Math.max(-5,Math.min(sim.phase==='intro'?9:4.4,e[1]))-this.focus.z)*Math.min(1,dt*3.4)
    this.shake=Math.max(0,this.shake-dt*2.6);const q=this.shake**2*.42,sx=q*(Math.sin(t*31)+Math.sin(t*19))*.6,sy=q*(Math.sin(t*27+1)+Math.sin(t*21))*.6,D=(port?21.5:14.2)*this.zoom,pi=.86
    this.cam.position.set(this.focus.x+sx,Math.sin(pi)*D+.8+sy,this.focus.z+Math.cos(pi)*D);this.cam.lookAt(this.focus.x+sx*.6,.8+sy*.6,this.focus.z);this.cam.rotation.z+=q*Math.sin(t*23)*.015;this.cam.updateMatrixWorld()
    this.hurtK=Math.max(0,(this.hurtK||0)-dt*1.8);const F=this.f.uniforms;F.t.value=t%7;F.hurt.value=Math.max(this.hurtK,p.hp<p.max*.3&&p.st!=='dead'?.4+.05*Math.sin(t*2.6):0);F.ab.value=this.shake*.5;this.dead=(this.dead||0)+((p.st==='dead'?1:0)-(this.dead||0))*Math.min(1,dt*1.5);F.dead.value=this.dead;this.beam.material.uniforms.t.value=t
    this.c.render()
  }
  drawNums(x,dt,k){
    x.clearRect(0,0,this.w*k,this.h*k);x.textAlign='center';x.lineJoin='round';const v=V(),base=Math.max(17,Math.min(28,this.h*.034))
    for(const n of this.nums){n.t+=dt;const L=n.big?1.2:n.txt?.9:.85,u=n.t/L;if(u>=1){n.dead=1;continue}v.set(n.x,n.y,n.z).project(this.cam);const pop=n.t<.09?.6+n.t/.09*.9:1.5-Math.min(1,(n.t-.09)/.1)*.5,s=base*(n.crit?1.7:n.big?1.7:n.txt?.86:n.sm?.7:n.lit?1.15:.95)*pop*k,X=((v.x*.5+.5)*this.w+n.vx*n.t)*k,Y=((-v.y*.5+.5)*this.h-(1-(1-u)**2)*46)*k
      x.globalAlpha=Math.min(1,(1-u)*2.6);x.font=`${n.txt?700:800} ${s}px "Noto Serif KR",Georgia,serif`;x.lineWidth=s*.17;x.strokeStyle='rgba(8,4,2,.85)';x.fillStyle=n.bad?'#ff4b34':n.heal?'#ffe3a0':n.txt?'#cfe2ff':n.crit?'#ffd257':n.lit?'#ffb45c':'#cdd3de';if(n.big)x.fillStyle='#ffe3a0';x.strokeText(n.s,X,Y);x.fillText(n.s,X,Y)}
    x.globalAlpha=1;this.nums=this.nums.filter(n=>!n.dead)
  }
}
