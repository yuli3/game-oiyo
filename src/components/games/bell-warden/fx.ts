// Sparks, smoke, flames, floor marks, blade trails and the torn cape.
import * as T from 'three';
import { capped } from './model';

export type FxMesh = T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
// instanced quads: sparks stretch along their velocity, smoke is soft and lit by nothing
export class Particles {
  n: number; i: number; p: Float32Array; v: Float32Array; l: Float32Array; L: Float32Array; s: Float32Array; s1: Float32Array; g: Float32Array; dr: Float32Array; c: Float32Array; d: Float32Array;
  aP: T.BufferAttribute; aV: T.BufferAttribute; aD: T.BufferAttribute; aC: T.BufferAttribute; mesh: FxMesh;
  constructor(scene: T.Scene, n: number, additive: boolean) {
    this.n=n;this.i=0;this.p=new Float32Array(n*3);this.v=new Float32Array(n*3);this.l=new Float32Array(n);this.L=new Float32Array(n).fill(1);this.s=new Float32Array(n);this.s1=new Float32Array(n);this.g=new Float32Array(n);this.dr=new Float32Array(n);this.c=new Float32Array(n*3)
    const q=new T.InstancedBufferGeometry();q.setAttribute('position',new T.BufferAttribute(new Float32Array([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0]),3));q.setIndex([0,1,2,0,2,3]);q.instanceCount=n
    const A=(k:string,a:Float32Array,m:number)=>{const b=new T.InstancedBufferAttribute(a,m);b.setUsage(T.DynamicDrawUsage);q.setAttribute(k,b);return b}
    this.aP=A('iP',this.p,3);this.aV=A('iV',this.v,3);this.d=new Float32Array(n*2);this.aD=A('iD',this.d,2);this.aC=A('iC',this.c,3)
    this.mesh=new T.Mesh(q,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:additive?T.AdditiveBlending:T.NormalBlending,uniforms:{uS:{value:additive?.045:0}},
      vertexShader:`attribute vec3 iP,iV,iC;attribute vec2 iD;varying vec2 u;varying vec3 c;varying float a;varying float seed;uniform float uS;
      void main(){u=position.xy*2.;c=iC;a=iD.y;seed=fract(dot(iP.xz,vec2(.13,.71)));vec4 m=viewMatrix*vec4(iP,1.);vec3 v=(viewMatrix*vec4(iV,0.)).xyz;float sp=length(v.xy);vec2 d=sp>.01?v.xy/sp:vec2(1.,0.);float st=iD.x*(1.+min(sp*uS/max(iD.x,.004),26.)*step(.0001,uS));
      vec2 o=d*position.x*st+vec2(-d.y,d.x)*position.y*iD.x;m.xy+=o;gl_Position=projectionMatrix*m;if(iD.y<=0.)gl_Position=vec4(2.);}`,
      fragmentShader:additive?`varying vec2 u;varying vec3 c;varying float a;void main(){float d=dot(u,u);float k=exp(-d*3.2)*smoothstep(1.,.5,d);gl_FragColor=vec4(c*k*a,k);}`
      :`varying vec2 u;varying vec3 c;varying float a;varying float seed;float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.2)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){float d=length(u);float k=n(u*2.2+seed*40.)*.6+n(u*5.+seed*90.)*.4;float m=smoothstep(1.,.15,d+(.5-k)*.9);gl_FragColor=vec4(c*(.7+.6*k),m*a);}`}))
    this.mesh.frustumCulled=false;this.mesh.renderOrder=additive?6:5;scene.add(this.mesh)
  }
  add(x:number,y:number,z:number,vx:number,vy:number,vz:number,life:number,s0:number,s1:number,r:number,g:number,b:number,grav=0,drag=0):void{const i=this.i=(this.i+1)%this.n,j=i*3;this.p[j]=x;this.p[j+1]=y;this.p[j+2]=z;this.v[j]=vx;this.v[j+1]=vy;this.v[j+2]=vz;this.l[i]=this.L[i]=life;this.s[i]=s0;this.s1[i]=s1;this.g[i]=grav;this.dr[i]=drag;this.c[j]=r;this.c[j+1]=g;this.c[j+2]=b}
  step(dt:number,peak=1):void{
    for(let i=0;i<this.n;i++){if(this.l[i]<=0){this.d[i*2+1]=0;continue}this.l[i]-=dt;const j=i*3,k=Math.exp(-this.dr[i]*dt);this.v[j]*=k;this.v[j+1]=this.v[j+1]*k-this.g[i]*dt;this.v[j+2]*=k;this.p[j]+=this.v[j]*dt;this.p[j+1]+=this.v[j+1]*dt;this.p[j+2]+=this.v[j+2]*dt
      if(this.p[j+1]<.03&&this.g[i]>1){this.p[j+1]=.03;this.v[j+1]*=-.38;this.v[j]*=.6;this.v[j+2]*=.6}
      const u=Math.max(0,this.l[i]/this.L[i]);this.d[i*2]=this.s1[i]+(this.s[i]-this.s1[i])*u;this.d[i*2+1]=peak*Math.min(1,u*2.2)*Math.min(1,(1-u)*9+.15)}
    this.aP.needsUpdate=this.aV.needsUpdate=this.aD.needsUpdate=this.aC.needsUpdate=true
  }
}
const N2=`float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.2)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){return n(p)*.5+n(p*2.1+3.)*.27+n(p*4.3+9.)*.15+n(p*8.7)*.08;}`
export function flame(w = 1, h = 1.5): FxMesh {
  const m=new T.Mesh(new T.PlaneGeometry(1,1).translate(0,.5,0),new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{t:{value:0},k:{value:1},s:{value:Math.random()*50}},
    vertexShader:`varying vec2 u;void main(){u=uv;vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.);vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);m.xyz+=vec3(1.,0.,0.)*position.x*${w.toFixed(2)}+up*position.y*${h.toFixed(2)};gl_Position=projectionMatrix*m;}`,
    fragmentShader:`varying vec2 u;uniform float t,k,s;${N2}void main(){vec2 p=vec2((u.x-.5)*2.,u.y);p.x+=(fb(vec2(p.x*1.5,p.y*2.-t*1.9)+s)-.5)*.9*p.y;float w=(1.-p.y)*.62+.08;float f=fb(vec2(p.x*3.2,p.y*2.6-t*2.6)+s);float d=1.-abs(p.x)/max(w,.01)-p.y*.75+f*.95-.32;d*=smoothstep(0.,.13,u.y)*smoothstep(1.,.75,u.y);d=clamp(d,0.,1.2)*k;vec3 c=mix(vec3(.7,.05,.002),vec3(2.1,.36,.02),smoothstep(.12,.6,d));c=mix(c,vec3(2.9,1.05,.2),smoothstep(.6,1.1,d));gl_FragColor=vec4(c*smoothstep(0.,.3,d)*1.1,1.);}`}))
  m.renderOrder=4;m.frustumCulled=false;return m
}
// floor marks: one shader draws the ring, the cone and the line as cracked, burning stone that fills up until it lands
export function mark(): FxMesh {
  const m=new T.Mesh(new T.PlaneGeometry(2,2).rotateX(-Math.PI/2),new T.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,blending:T.AdditiveBlending,uniforms:{kind:{value:0},f:{value:0},t:{value:0},R:{value:1},arc:{value:1},W:{value:1},al:{value:1},tint:{value:new T.Vector3(1.25,.17,.015)}},
    vertexShader:`varying vec2 p;uniform float R;void main(){p=position.xz*R*1.08;vec4 w=modelMatrix*vec4(position.x*R*1.08,.035,position.z*R*1.08,1.);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:`varying vec2 p;uniform float kind,f,t,R,arc,W,al;uniform vec3 tint;${N2}
    void main(){float d=length(p),e,fill;
      if(kind<.5){e=d-R;fill=smoothstep(.0,.12,f*R-d);}
      else if(kind<1.5){float a=abs(atan(p.x,p.y));e=max(d-R,(a-arc)*max(d,.4));fill=smoothstep(.0,.12,f*R-d);}
      else{e=max(max(abs(p.x)-W,p.y-R),-p.y-.1);fill=smoothstep(.0,.25,f*R-p.y);}
      float ins=smoothstep(.02,-.05,e);float edge=smoothstep(.09,0.,abs(e+.03));
      float cr=1.-smoothstep(.0,.055,abs(fb(p*1.7+7.)-.5));float glow=fb(p*2.6+t*.25);
      vec3 c=tint*edge*(1.25+.2*sin(t*6.))+ins*(tint*.16*(.45+glow)+tint*.68*cr*(.3+f*.6))*mix(.4,1.1,fill);
      gl_FragColor=vec4(c*al,1.);}`}))
  m.renderOrder=2;m.frustumCulled=false;return m
}
export function ringWave(): FxMesh {
  const m=new T.Mesh(new T.CylinderGeometry(1,1,1,96,1,true).translate(0,.5,0),new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{t:{value:0},al:{value:1},R:{value:1}},
    vertexShader:`varying vec2 u;varying vec3 w;void main(){u=uv;vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}`,
    fragmentShader:`varying vec2 u;varying vec3 w;uniform float t,al,R;${N2}void main(){float a=u.x*6.283*max(R,1.);float f=fb(vec2(a*1.6,u.y*2.-t*3.));float k=pow(clamp(1.-u.y,0.,1.),1.6)*smoothstep(.1,.75,f+.45-u.y*.8);gl_FragColor=vec4((vec3(1.7,.17,.03)*k+vec3(1.9,.3,.08)*smoothstep(.12,.0,u.y)*.8)*al,1.);}`}))
  m.renderOrder=3;m.frustumCulled=false;return m
}
interface TrailPoint { a: T.Vector3; b: T.Vector3; l: number }
export class Trail {
  n: number; pts: TrailPoint[] = []; pos: Float32Array; a: Float32Array; mesh: FxMesh; q: { a: T.Vector3; b: T.Vector3 } | null = null;
  constructor(scene: T.Scene, n = 22, col: [number, number, number] = [2.2, 1.5, 0.8]) {
    this.n = n; this.pos = new Float32Array(n * 6); this.a = new Float32Array(n * 2);
    const g = new T.BufferGeometry(), e = new Float32Array(n * 2), ix: number[] = [];
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('a', new T.BufferAttribute(this.a, 1).setUsage(T.DynamicDrawUsage));
    for (let i = 0; i < n; i += 1) e[i * 2 + 1] = 1;
    for (let i = 0; i < n - 1; i += 1) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('e', new T.BufferAttribute(e, 1)); g.setIndex(ix);
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { c: { value: new T.Vector3(...col) } }, vertexShader: `attribute float a,e;varying float A,E;void main(){A=a;E=e;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying float A,E;uniform vec3 c;void main(){float k=pow(max(A,0.),1.7)*(pow(clamp(E,0.,1.),2.2)*.75+smoothstep(.86,.97,E)*.9);gl_FragColor=vec4(c*k,1.);}` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; scene.add(this.mesh);
  }
  color(r: number, g: number, b: number): void { (this.mesh.material.uniforms.c.value as T.Vector3).set(r, g, b); }
  /** a, b: root and tip of the blade now; c: who swings it. in-between points follow the arc, not the chord */
  push(a: T.Vector3, b: T.Vector3, dt: number, c: T.Vector3, on: boolean): void {
    if (on) {
      const was = this.q;
      if (was) {
        const polar = (p: T.Vector3, r: T.Vector3) => {
          const x = p.x - c.x, z = p.z - c.z, R = Math.hypot(x, z), X = r.x - c.x, Z = r.z - c.z, S = Math.hypot(X, Z), A = Math.atan2(x, z);
          let d = (Math.atan2(X, Z) - A) % (Math.PI * 2);
          if (d > Math.PI) d -= Math.PI * 2;
          if (d < -Math.PI) d += Math.PI * 2;
          return (u: number) => new T.Vector3(c.x + Math.sin(A + d * u) * (R + (S - R) * u), p.y + (r.y - p.y) * u, c.z + Math.cos(A + d * u) * (R + (S - R) * u));
        };
        const f = polar(was.a, a), g = polar(was.b, b), n = 8;
        for (let i = 1; i <= n; i += 1) this.pts.unshift({ a: f(i / n), b: g(i / n), l: 1 - dt * 7 * (1 - i / n) });
      } else this.pts.unshift({ a: a.clone(), b: b.clone(), l: 1 });
      this.q = { a: a.clone(), b: b.clone() };
    } else this.q = null;
    for (const p of this.pts) p.l -= dt * 7;
    while (this.pts.length && (this.pts.length > this.n || this.pts[this.pts.length - 1].l <= 0)) this.pts.pop();
    for (let i = 0; i < this.n; i += 1) {
      const p = this.pts[Math.min(i, this.pts.length - 1)];
      if (!p) { this.a[i * 2] = this.a[i * 2 + 1] = 0; continue; }
      this.pos.set([p.a.x, p.a.y, p.a.z, p.b.x, p.b.y, p.b.z], i * 6); this.a[i * 2] = this.a[i * 2 + 1] = i < this.pts.length ? Math.max(0, p.l) : 0;
    }
    this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.a.needsUpdate = true;
  }
}
// torn cape: verlet cloth pinned to the shoulders, pushed out of the body
export class Cape {
  w: number; h: number; p: T.Vector3[] = []; o: T.Vector3[] = []; sx: number; sy: number; first = true; t = 0; mesh: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>;
  /** cols: top, middle, hem. at: half width, height and depth of the pins on the chest */
  constructor(scene: T.Scene, w = 9, h = 12, wid = 0.52, public len = 1.12, cols: [string, string, string] = ['#5a1210', '#3c0b0b', '#120606'], public scale = 1) { this.w = w; this.h = h;for(let j=0;j<h;j++)for(let i=0;i<w;i++){this.p.push(new T.Vector3());this.o.push(new T.Vector3())}this.sx=wid/(w-1);this.sy=len/(h-1)
    const g=new T.PlaneGeometry(1,1,w-1,h-1);const cv=document.createElement('canvas');cv.width=cv.height=256;const x=cv.getContext('2d')!;x.fillStyle='#000';x.fillRect(0,0,256,256);let s=5;const r=()=>(s=(s*16807)%2147483647)/2147483647
    x.fillStyle='#fff';x.beginPath();x.moveTo(0,0);x.lineTo(256,0);for(let i=0;i<=24;i++){x.lineTo(256-i*256/24,(i%2?250:196)-r()*38)}x.fill();x.fillStyle='#000';for(let i=0;i<9;i++){x.beginPath();x.ellipse(r()*256,130+r()*90,2+r()*6,5+r()*15,r(),0,7);x.fill()}
    const al=new T.CanvasTexture(cv);const c2=document.createElement('canvas');c2.width=c2.height=256;const y=c2.getContext('2d')!;const gr=y.createLinearGradient(0,0,0,256);gr.addColorStop(0,cols[0]);gr.addColorStop(.6,cols[1]);gr.addColorStop(1,cols[2]);y.fillStyle=gr;y.fillRect(0,0,256,256);for(let i=0;i<2600;i++){y.fillStyle=`rgba(${r()<.5?0:120},${r()*20|0},10,${r()*.14})`;y.fillRect(r()*256,r()*256,1+r()*2,4+r()*22)}const map=new T.CanvasTexture(c2);map.colorSpace=T.SRGBColorSpace
    this.mesh=new T.Mesh(g,capped(new T.MeshStandardMaterial({map,alphaMap:al,alphaTest:.5,side:T.DoubleSide,roughness:.95})));this.mesh.castShadow=true;this.mesh.receiveShadow=true;this.mesh.frustumCulled=false;scene.add(this.mesh)}
  step(dt:number,m:T.Matrix4,body:T.Vector3,wind=0):void{
    const w=this.w,h=this.h,v=new T.Vector3(),d=new T.Vector3();this.t+=dt
    for(let i=0;i<w;i++){const u=i/(w-1)*2-1;v.set(u*.235,.385-Math.abs(u)*.03,-.155+u*u*.07).applyMatrix4(m);this.p[i].copy(v);this.o[i].copy(v)}
    if(this.first){this.first=false;for(let j=1;j<h;j++)for(let i=0;i<w;i++){this.p[j*w+i].copy(this.p[i]).y-=j*this.sy;this.o[j*w+i].copy(this.p[j*w+i])}}
    const sub=2,k=dt/sub;for(let q=0;q<sub;q++){
      for(let n=w;n<w*h;n++){const p=this.p[n],o=this.o[n];v.copy(p).sub(o).multiplyScalar(.968);const l=v.length();if(l>.3)v.multiplyScalar(.3/l);o.copy(p);p.add(v);p.y-=9.8*k*k;p.x+=Math.sin(this.t*2.1+n*.31)*wind*k*k;p.z+=Math.cos(this.t*1.7+n*.27)*wind*k*k}
      for(let it=0;it<4;it++){for(let j=0;j<h;j++)for(let i=0;i<w;i++){const a=j*w+i;if(j<h-1)this.link(a,a+w,this.sy,j===0);if(i<w-1&&j)this.link(a,a+1,this.sx*(1+j*.045),false)}
        for(let n=w;n<w*h;n++){const p=this.p[n];d.set(p.x-body.x,0,p.z-body.z);const R=(.2+.06*(n/w|0)/h)*this.scale,l=d.length();if(l<R&&p.y>body.y+.1){d.multiplyScalar((R-l)/(l||1));p.add(d)}if(p.y<body.y+.04)p.y=body.y+.04}}}
    const a=this.mesh.geometry.attributes.position;for(let n=0;n<w*h;n++)a.setXYZ(n,this.p[n].x,this.p[n].y,this.p[n].z);a.needsUpdate=true;this.mesh.geometry.computeVertexNormals()
  }
  link(a:number,b:number,L:number,pin:boolean):void{const p=this.p[a],q=this.p[b],x=q.x-p.x,y=q.y-p.y,z=q.z-p.z,l=Math.sqrt(x*x+y*y+z*z)||1e-4,k=(l-L)/l*(pin?1:.5);if(!pin){p.x+=x*k;p.y+=y*k;p.z+=z*k}q.x-=x*k;q.y-=y*k;q.z-=z*k}
}
