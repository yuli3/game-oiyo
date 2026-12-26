// Swell Rescue shaders. Everything on screen is worked out here: no image or video files.
// The sky is ray-marched once per weather into a panorama; the sea, the boats and the haze all read it back.

const NOISE = /* glsl */ `
float hash12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float hash13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float noise2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y); }
float noise3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),f.x),mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),f.x),mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm2(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*noise2(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
`;

/** Shared by everything that is lit: sky lookup, sun, searchlight, haze. */
const LIGHT = /* glsl */ `
uniform sampler2D uSky;
uniform vec3 uSunDir, uSunColor, uCam;
uniform float uHaze, uFlash, uTime;
uniform vec3 uSpotPos, uSpotDir; uniform float uSpot; uniform vec4 uFire;
const float PI=3.14159265;
vec3 skyAt(vec3 d, float lod){
  float el=asin(clamp(abs(d.y),0.,.99999));
  vec3 c=textureLod(uSky, vec2(atan(d.x,d.z)/(2.*PI)+.5, sqrt(el/(PI*.5))), lod).rgb;
  return c*(1.+uFlash*3.)+uFlash*vec3(.32,.36,.5);
}
vec3 ambientAt(vec3 n){ return mix(skyAt(normalize(vec3(n.x,.35,n.z)),6.), skyAt(vec3(0,1,0),6.), clamp(n.y*.5+.5,0.,1.)); }
vec3 spotAt(vec3 p){
  vec3 l=p-uSpotPos; float d=length(l); l/=d;
  float c=smoothstep(.955,.99,dot(l,uSpotDir));
  vec3 f=p-uFire.xyz;
  return uSpot*c*vec3(1.,.95,.82)*900./(60.+d*d)+uFire.w*vec3(1.,.36,.08)*130./(50.+dot(f,f));
}
vec3 haze(vec3 c, vec3 p){
  vec3 v=p-uCam; float d=length(v); v/=d;
  float k=1.-exp(-d*uHaze);
  return mix(c, skyAt(normalize(vec3(v.x,.035,v.z)),3.), k*k*(3.-2.*k)*.6+k*.4);
}
`;

export const FULL_VS = /* glsl */ `
out vec2 vUv;
void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv=p; gl_Position=vec4(p*2.-1.,0.,1.); }
`;

/** Sky panorama: u = bearing, v = sqrt(elevation / 90 degrees), so the horizon gets most of the pixels. */
export const SKY_FS = /* glsl */ `
in vec2 vUv; out vec4 o;
uniform vec3 uSun; uniform float uSunPower, uTurbid, uCover, uDark, uSeed, uCirrus; uniform vec3 uBase; uniform int uSteps;
${NOISE}
const float PI=3.14159265, RE=6360e3, RA=6420e3;
const vec3 BR=vec3(5.8e-6,13.5e-6,33.1e-6), BO=vec3(.65e-6,1.88e-6,.085e-6);
float ozone(float h){ return max(0.,1.-abs(h-25e3)/15e3); }
float shell(vec3 o3, vec3 d, float r){ float b=dot(o3,d), c=dot(o3,o3)-r*r; return -b+sqrt(max(b*b-c,0.)); }
vec3 through(vec3 p, vec3 l){
  float t=shell(p,l,RA), dt=t/8.; float r=0.,m=0.,z=0.;
  for(int i=0;i<8;i++){ float h=max(length(p+l*(float(i)+.5)*dt)-RE,0.); r+=exp(-h/8000.)*dt; m+=exp(-h/1200.)*dt; z+=ozone(h)*dt; }
  float b=dot(p,l); float d2=dot(p,p)-b*b; float shade=b<0.&&d2<RE*RE?smoothstep(RE-60e3,RE,sqrt(d2)):1.;
  return exp(-(BR*r+BO*z*1.6+uTurbid*21e-6*1.1*m))*shade;
}
float phaseM(float c,float g){ return (1.-g*g)/(4.*PI*pow(1.+g*g-2.*g*c,1.5)); }
float density(vec3 p, bool fine){
  vec3 q=p*vec3(.00042,.0009,.00042)+vec3(uSeed*7.1,0.,uSeed*3.7);
  float s=noise3(q)*.5+noise3(q*2.03+11.)*.27+noise3(q*4.1+5.)*.14;
  if(fine) s+=noise3(q*8.3)*.07+noise3(q*17.)*.035; else s+=.052;
  float h=clamp((p.y-900.)/1500.,0.,1.);
  float body=smoothstep(0.,.14,h)*smoothstep(1.,.45,h);
  float cover=mix(.74,.24,uCover)+(1.-body)*.28;
  return clamp((s-cover)*4.2,0.,1.);
}
void main(){
  float el=vUv.y*vUv.y*PI*.5, az=(vUv.x-.5)*2.*PI;
  vec3 d=vec3(sin(az)*cos(el),sin(el),cos(az)*cos(el));
  vec3 cam=vec3(0,RE+20.,0);
  float mu=dot(d,uSun), t=shell(cam,d,RA), dt=t/18.;
  vec3 sumR=vec3(0),sumM=vec3(0); float odR=0.,odM=0.,odO=0.;
  for(int i=0;i<18;i++){
    float a=(float(i)+.5)/18.; float s=t*a*a, w=2.*a*dt;
    vec3 p=cam+d*s; float h=length(p)-RE;
    float r=exp(-h/8000.)*w, m=exp(-h/1200.)*w; odR+=r; odM+=m; odO+=ozone(h)*w;
    vec3 T=through(p,uSun)*exp(-(BR*odR+BO*odO*1.6+uTurbid*21e-6*1.1*odM));
    sumR+=T*r; sumM+=T*m;
  }
  vec3 sky=(sumR*BR*3./(16.*PI)*(1.+mu*mu)+sumM*uTurbid*21e-6*phaseM(mu,.78))*uSunPower;
  sky+=sumR*BR*uSunPower*.035+uBase*(.55+.45*d.y);
  // Overcast light: grey, brighter overhead.
  vec3 sunAtCloud=through(vec3(0,RE+1500.,0),uSun)*uSunPower;
  vec3 ambientLow=mix(sky, vec3(dot(sky,vec3(.33))), .35);
  vec3 gloom=(dot(sunAtCloud,vec3(.3,.6,.1))*.021*max(uSun.y+.12,.05)+uBase*1.3)*mix(vec3(1.),vec3(.82,.93,1.08),.8);
  sky=mix(sky, gloom*(.55+.6*d.y), uDark*uDark*.9);
  // High ice cloud, combed by the wind.
  if(uCirrus>0.&&d.y>.02){
    vec2 q=d.xz/(d.y+.12)*vec2(1.1,.34)+uSeed; q+=vec2(fbm2(q*1.7),fbm2(q*1.7+9.))*.9;
    float c=smoothstep(.45,.95,fbm2(q*2.4)*1.25)*uCirrus*smoothstep(.02,.2,d.y);
    sky+=c*(sunAtCloud*(.018+.05*phaseM(mu,.6))+uBase*.4);
  }
  // Low cloud: a slab marched toward the eye, shadowed toward the sun.
  if(d.y>.004){
    float curve=d.y+.045; float t0=900./curve, t1=2400./curve; t1=min(t1,t0+9000.);
    int N=uSteps; float st=(t1-t0)/float(N); float T=1.; vec3 L=vec3(0);
    float jit=hash12(gl_FragCoord.xy);
    float ph=mix(phaseM(mu,.75),phaseM(mu,-.15),.45)+.03;
    for(int i=0;i<N;i++){
      vec3 p=vec3(d.x,0,d.z)*(t0+(float(i)+jit)*st); p.y=mix(900.,2400.,(float(i)+jit)/float(N));
      float den=density(p,true);
      if(den>.01){
        float sh=0.; vec3 ld=normalize(uSun+vec3(0,.12,0));
        for(int k=1;k<=4;k++) sh+=density(p+ld*float(k*k)*42.,false)*float(k)*26.;
        float light=exp(-sh*.028)+.22*exp(-sh*.006);
        float h=(p.y-900.)/1500.;
        vec3 c=sunAtCloud*light*ph*1.25*(1.-.85*uDark)+mix(gloom,ambientLow+gloom*.35,1.-uDark)*(.35+.95*h)*mix(1.,.75,uDark);
        float a=1.-exp(-den*st*.011);
        L+=T*a*c; T*=1.-a; if(T<.015) break;
      }
    }
    float far=smoothstep(.004,.11,d.y);
    sky=mix(sky, sky*T+L, mix(.35,1.,far)*far);
  }
  o=vec4(max(sky,0.),1.);
}
`;

export const BACKDROP_FS = /* glsl */ `
in vec2 vUv; out vec4 o; uniform mat4 uInv; uniform float uDisc;
${LIGHT}
void main(){
  vec4 a=uInv*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(a.xyz/a.w-uCam);
  vec3 c=skyAt(vec3(d.x,max(d.y,.002),d.z),0.);
  // Thick fog hides the skyline and thins out overhead.
  float fog=smoothstep(.0012,.007,uHaze); if(fog>0.) c=mix(c,skyAt(normalize(vec3(d.x,.035,d.z)),3.),fog*exp(-max(d.y,0.)*5.));
  float m=dot(d,uSunDir);
  c+=uDisc*uSunColor*(smoothstep(.99994,.99998,m)*24.+pow(max(m,0.),900.)*.9+pow(max(m,0.),90.)*.06);
  o=vec4(c,1.);
}
`;

const WAVES = /* glsl */ `
uniform sampler2D uDispA0,uDispA1,uDispB,uSlopeA0,uSlopeA1,uSlopeB,uSlopeC;
uniform vec3 uPatch; uniform float uPhase;
`;

/** The sea is a fan of rings around the eye, dense near and wide far, lifted by the three wave grids. */
export const SEA_VS = /* glsl */ `
layout(location=0) in vec2 aAt;
uniform mat4 uViewProj; uniform vec2 uCentre; uniform float uYaw,uHalf;
uniform vec3 uCam;
${WAVES}
out vec2 vSheet; out vec3 vPos; out float vFoam;
void main(){
  float r=.5*pow(26000.,aAt.y), a=uYaw+aAt.x*uHalf;
  vec2 p=uCentre+vec2(sin(a),cos(a))*r;
  float cell=r*.034;
  float la=max(log2(cell*256./uPatch.x),0.), lb=max(log2(cell*128./uPatch.y),0.);
  vec4 d=mix(textureLod(uDispA0,p/uPatch.x,la),textureLod(uDispA1,p/uPatch.x,la),uPhase);
  d+=textureLod(uDispB,p/uPatch.y,lb)*vec4(1,1,1,0)*(1.-smoothstep(120.,420.,r));
  vec3 w=vec3(p.x+d.x,d.y,p.y+d.z);
  float fr=length(w.xz-uCam.xz);
  w.y-=fr*fr/12.7e6;
  vSheet=p; vPos=w; vFoam=d.w;
  gl_Position=uViewProj*vec4(w,1.);
}
`;

export const SEA_FS = /* glsl */ `
in vec2 vSheet; in vec3 vPos; in float vFoam; out vec4 o;
${LIGHT}
${NOISE}
${WAVES}
uniform sampler2D uWake,uFoamTex,uMirror,uShadow; uniform vec4 uWakeAt; uniform vec2 uScreen;
uniform vec3 uDeep,uShallow; uniform float uWind,uMirrorOn,uRain; uniform vec2 uWindDir; uniform mat4 uShadowMat; uniform float uShadowOn;
uniform vec4 uOil[14]; uniform vec4 uOilBox;
float ggx(float nh,float a){ float a2=a*a, d=nh*nh*(a2-1.)+1.; return a2/(PI*d*d); }
void main(){
  vec3 V=uCam-vPos; float dist=length(V); V/=dist;
  vec4 a=mix(texture(uSlopeA0,vSheet/uPatch.x),texture(uSlopeA1,vSheet/uPatch.x),uPhase);
  vec4 b=texture(uSlopeB,vSheet/uPatch.y);
  vec4 c=texture(uSlopeC,vSheet/uPatch.z)*(1.-smoothstep(60.,260.,dist));
  vec4 s=a+b+c;
  vec2 slope=s.xy/max(vec2(1.)+s.zw,vec2(.35));
  // Capillary ripples run with the wind, only near.
  float near=1.-smoothstep(8.,55.,dist);
  if(near>0.){
    vec2 q=vSheet*3.1+uWindDir*uTime*1.3; float e=.13;
    float n0=noise2(q)+.5*noise2(q*2.7+uTime*.9);
    slope+=near*.05*vec2(noise2(q+vec2(e,0))+.5*noise2((q+vec2(e,0))*2.7+uTime*.9)-n0,noise2(q+vec2(0,e))+.5*noise2((q+vec2(0,e))*2.7+uTime*.9)-n0)/e*(.4+uWind*.03);
  }
  // Rain rings.
  if(uRain>0.&&dist<45.){
    vec2 q=vPos.xz*2.2; vec2 id=floor(q); vec2 f=fract(q)-.5; float h=hash12(id); float t=fract(uTime*1.7+h*9.);
    vec2 off=(vec2(hash12(id+7.),hash12(id+3.))-.5)*.5; vec2 v=f-off; float l=length(v)+1e-3;
    float ring=sin((l-t*.42)*46.)*exp(-pow((l-t*.42)*15.,2.))*(1.-t);
    slope+=v/l*ring*.5*uRain*(1.-dist/45.);
  }
  // The boat's own wake.
  vec2 wu=(vPos.xz-uWakeAt.xy)/uWakeAt.z+.5; vec4 wake=vec4(0);
  if(all(greaterThan(wu,vec2(.01)))&&all(lessThan(wu,vec2(.99)))){
    wake=texture(uWake,wu); float e=1./512.;
    vec2 g=vec2(texture(uWake,wu+vec2(e*2.,0)).g-texture(uWake,wu-vec2(e*2.,0)).g,texture(uWake,wu+vec2(0,e*2.)).g-texture(uWake,wu-vec2(0,e*2.)).g);
    slope-=g*1.6; slope*=1.-.45*wake.b;
  }
  // Oil lies on the water in one ragged sheet, and flattens the small waves under it.
  float oil=0., film=0.;
  if(uOilBox.w>0.&&length(vPos.xz-uOilBox.xy)<uOilBox.z){
    for(int i=0;i<14;i++){ vec2 q=(vPos.xz-uOil[i].xy)/uOil[i].z; film+=exp(-dot(q,q)); }
    vec2 q=vPos.xz*.16; film+=(noise2(q)+.5*noise2(q*2.7+3.)-.75)*.55*smoothstep(.05,.5,film);
    oil=smoothstep(.34,.5,film); slope*=1.-.72*oil;
  }
  vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
  // What the mip levels smoothed away comes back as roughness.
  float lost=smoothstep(30.,2600.,dist);
  float rough=mix(.055,.2+uWind*.006,sqrt(lost));
  // Facets turned away from the eye are hidden behind their neighbours: bend them back smoothly, more so far off.
  float nv0=dot(N,V), soft=.09+.12*sqrt(smoothstep(10.,900.,dist));
  float nv=min(.5*(nv0+sqrt(nv0*nv0+4.*soft*soft)),1.); N=normalize(N+V*(nv-nv0));
  float sigma=rough*1.1;
  float F=.02+.98*pow(1.-nv,5.*exp(-2.69*sigma))/(1.+22.7*pow(sigma,1.5));
  vec3 R=reflect(-V,N); float blocked=smoothstep(.02,-.22,R.y); R.y=.5*(R.y+sqrt(R.y*R.y+.012))+.012+.05*lost; R=normalize(R);
  vec3 refl=skyAt(R,1.2+rough*14.);
  if(uMirrorOn>0.){
    vec2 uv=gl_FragCoord.xy/uScreen; vec2 bend=vec2(dot(N.xz,normalize(vec2(V.z,-V.x)+1e-4)),dot(N.xz,normalize(V.xz+1e-4)))*vec2(.10,.16)/(1.+dist*.018);
    vec4 m=texture(uMirror,uv+bend); refl=mix(refl,m.rgb/max(m.a,.001),clamp(m.a,0.,1.)*.92);
  }
  float shade=1.;
  if(uShadowOn>0.){ vec4 q=uShadowMat*vec4(vPos,1.); vec3 u=q.xyz*.5+.5; if(all(greaterThan(u.xy,vec2(0.)))&&all(lessThan(u.xy,vec2(1.)))) { float z=0.; for(int i=0;i<4;i++){ vec2 k=vec2(i&1,i>>1)-.5; z+=step(u.z-.002,texture(uShadow,u.xy+k*.0022).r); } shade=mix(.35,1.,z*.25); } }
  // Sun glitter.
  vec3 H=normalize(uSunDir+V); float nh=max(dot(N,H),0.), nl=max(dot(N,uSunDir),0.);
  float ga=max(rough*1.05,.05);
  float spec=ggx(nh,ga)*nl*(.02+.98*pow(1.-clamp(dot(H,V),0.,1.),5.))/(4.*mix(nv*nl,1.,.35)+.02);
  vec3 glitter=uSunColor*min(spec,60.)*shade;
  // Light that has been through the water: glows where a thin crest stands against the sun.
  vec3 amb=ambientAt(vec3(0,1,0));
  float crest=clamp(vPos.y*.22+.35,0.,1.6)*clamp(length(slope)*1.6,0.,1.);
  float back=pow(max(dot(uSunDir,-V)*.5+.5,0.),3.);
  vec3 sun=uSunColor*max(uSunDir.y+.1,0.);
  vec3 body=uDeep*(amb*2.6+sun*.35*shade)+uShallow*(uSunColor*back*crest*.24*shade+amb*crest*.30+sun*.05*nv);
  // A ray that would dive meets the next wave instead of the sky.
  refl=mix(refl,body*1.5+refl*.22,blocked*.8);
  vec3 spot=spotAt(vPos);
  if(oil>0.){
    // Thick in the middle and black, thin at the rim, where the film splits the light into colours.
    float rim=smoothstep(.34,.48,film)*(1.-smoothstep(.55,1.05,film));
    float turn=film*7.+noise2(vPos.xz*.35)*3.+nv*4.;
    vec3 bow=mix(vec3(.62),.5+.5*cos(turn+vec3(0.,2.1,4.2)),.42);
    body=mix(body,vec3(.006,.005,.004)*(amb*2.+sun*.4),oil*.96);
    refl*=mix(vec3(1.),mix(vec3(.30,.27,.25),bow*1.25,rim),oil);
    F=mix(F,max(F,.05),oil);
  }
  body+=uShallow*spot*.05;
  // Foam: fresh from folding crests, streaked by the wind, plus the wake.
  float fa=mix(vFoam,texture(uDispA1,vSheet/uPatch.x).a,.6), fb=texture(uDispB,vSheet/uPatch.y).a;
  vec2 along=uWindDir, side=vec2(-along.y,along.x);
  vec2 fq=vec2(dot(vSheet,side),dot(vSheet,along)*.45);
  float pat=texture(uFoamTex,vSheet*.11).r*.6+texture(uFoamTex,vSheet*.37+.3).r*.4;
  float streak=texture(uFoamTex,fq*.045).g;
  float cover=fa*2.7+fb*3.*smoothstep(5.,14.,uWind);
  float foam=smoothstep(1.-cover,1.25-cover*.55,pat+.12)*step(.01,cover);
  foam=max(foam, smoothstep(.52,.95,streak)*smoothstep(11.,28.,uWind)*.6*(.35+pat));
  float wk=wake.r; foam=max(foam, smoothstep(1.-wk,1.3-wk*.6,pat+.16)*step(.01,wk));
  foam=mix(foam, cover*.55, smoothstep(300.,1600.,dist));
  foam=clamp(foam,0.,1.)*(1.-.82*oil);
  vec3 foamLit=vec3(.86,.9,.92)*(amb*1.0+uSunColor*(.24*nl+.06)*shade+spot*.5);
  foamLit*=.72+.4*pat;
  vec3 col=body*(1.-F)+refl*F+glitter;
  // Water full of bubbles under the foam is milky.
  col+=uShallow*(amb*.7+sun*.18+spot*.12)*clamp(wk*.8+fa*.55,0.,1.)*(1.-F);
  float hs=max(dot(N,normalize(normalize(uSpotPos-vPos)+V)),0.);
  col+=spot*ggx(hs,.12)*.05;
  if(uFire.w>0.){ vec3 fl=uFire.xyz-vPos; float d2=dot(fl,fl); col+=uFire.w*vec3(1.,.34,.07)*ggx(max(dot(N,normalize(fl/sqrt(d2)+V)),0.),.24)*(.05+.6*pow(1.-nv,4.))*14./(18.+sqrt(d2)*4.); }
  col=mix(col,foamLit,foam*.93);
  o=vec4(haze(col,vPos),1.);
}
`;

export const SOLID_VS = /* glsl */ `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec3 aCol; layout(location=3) in float aMat;
uniform mat4 uViewProj,uModel;
out vec3 vPos,vNor,vCol,vLocal; flat out float vMat;
void main(){ vec4 w=uModel*vec4(aPos,1.); vPos=w.xyz; vNor=mat3(uModel)*aNor; vCol=aCol; vLocal=aPos; vMat=aMat; gl_Position=uViewProj*w; }
`;

export const SOLID_FS = /* glsl */ `
in vec3 vPos,vNor,vCol,vLocal; flat in float vMat; out vec4 o;
${LIGHT}
${NOISE}
uniform sampler2D uShadow; uniform mat4 uShadowMat; uniform float uShadowOn,uWet,uLamp,uScale,uClip,uClipOn,uSnow;
float ggx(float nh,float a){ float a2=a*a, d=nh*nh*(a2-1.)+1.; return a2/(PI*d*d); }
void main(){
  if(uClipOn>0.&&vPos.y<uClip-.12) discard;
  vec3 V=uCam-vPos; float dist=length(V); V/=dist;
  float nl0=dot(vNor,vNor); vec3 N=nl0>1e-8?vNor/sqrt(nl0):V; if(dot(N,V)<0.) N=-N;
  vec3 col=vCol; float rough=.42, metal=0., glow=0., spec=.04;
  int m=int(vMat+.5);
  vec3 p=vLocal;
  float grime=noise3(p*1.7)*.5+noise3(p*6.3)*.3+noise3(p*19.)*.2;
  if(m==0){ rough=.28+.16*grime; col*=.93+.12*grime; }
  else if(m==1){ rough=.72; col*=.8+.5*grime; }
  else if(m==2){ rough=.32+.2*grime; metal=.75; }
  else if(m==3){ rough=.05; spec=.09; col*=.6; }
  else if(m==4){ rough=.78; col*=.75+.35*noise3(p*42.)+.16*grime; vec2 g=abs(fract(vec2(p.x*.9+.5,p.z*.62))-.5); col*=.62+.38*smoothstep(.0,.022,min(.5-g.x,.5-g.y)); }
  else if(m==5){ rough=.85; col*=.86+.26*grime; }
  else if(m==6){
    // Sea stack: strata, cracks, weed below, guano on top.
    vec3 q=vPos*.55; float n=noise3(q)*.5+noise3(q*2.7)*.3+noise3(q*7.1)*.2; float e=.35;
    vec3 g=vec3(noise3(q*1.9+vec3(e,0,0)),noise3(q*1.9+vec3(0,e,0)),noise3(q*1.9+vec3(0,0,e)))-noise3(q*1.9);
    vec3 g2=vec3(noise3(q*6.+vec3(e,0,0)),noise3(q*6.+vec3(0,e,0)),noise3(q*6.+vec3(0,0,e)))-noise3(q*6.);
    N=normalize(N-g*1.5-g2*.8);
    float band=noise2(vec2(vPos.y*1.7+n*2.2,3.));
    col=mix(vec3(.052,.049,.047),vec3(.23,.20,.165),n*.75+band*.35);
    float wet=smoothstep(3.6,.4,vPos.y+n*1.6); col=mix(col,vec3(.012,.018,.012)+vec3(.02,.035,.01)*n,wet*.9);
    float top=smoothstep(.55,.85,N.y)*smoothstep(4.,9.,vPos.y); col=mix(col,vec3(.42,.42,.38)*(.6+.5*n),top*(.45+.3*uSnow));
    rough=mix(.9,.3,wet);
  }
  else if(m==9){
    float n=fbm2(vPos.xz*.012)+fbm2(vPos.xz*.05)*.5; float steep=1.-N.y;
    col=mix(vec3(.035,.055,.018),vec3(.10,.095,.05),n*.7); col=mix(col,vec3(.17,.15,.13)*(.6+n*.6),smoothstep(.12,.34,steep));
    col=mix(col,vec3(.2,.18,.15),smoothstep(7.,2.,vPos.y)); col=mix(col,vec3(.75,.8,.86),uSnow*smoothstep(.4,.05,steep)*.9*smoothstep(3.,14.,vPos.y));
    rough=.95;
  }
  else if(m==8){
    float drip=noise2(vec2((abs(N.x)>abs(N.z)?p.z:p.x)*5.,p.y*.7)); float r=smoothstep(.52,.86,drip*.62+grime*.55);
    col=mix(col*(.72+.4*grime),vec3(.13,.045,.016)*(.6+grime),r*.7); rough=.6+.3*r;
  }
  else if(m==10){
    // Rescue chevrons across the stern.
    float k=fract((abs(p.x)+p.y*1.05)*1.15); float e=fwidth((abs(p.x)+p.y)*1.15);
    float on=smoothstep(.5-e,.5+e,k)*(1.-smoothstep(1.-e,1.,k)); float top=smoothstep(.16,.18,p.y)*smoothstep(1.06,1.04,p.y);
    col=mix(col,vec3(.93,.78,.05),on*top); rough=.3+.2*grime; col*=.9+.14*grime;
  }
  else if(m==11){
    // Lifeboat livery: sheer band, a slash behind the bow, boot line and dark bottom. Plate seams catch a little shade.
    float up=max(0.,(p.z/14.+.15)/.65), top=1.25+.62*up*up, e=fwidth(p.y)+.002, s=p.z-p.y*.75, es=fwidth(s)+.002;
    vec3 ivory=vec3(.879,.831,.716);
    float band=smoothstep(top-.62-e,top-.62+e,p.y)*(1.-smoothstep(top-.3-e,top-.3+e,p.y));
    col=mix(col,vec3(.005,.159,.188),smoothstep(top-.68-e,top-.68+e,p.y)*(1.-smoothstep(top-.62-e,top-.62+e,p.y)));
    col=mix(col,ivory,max(band,smoothstep(2.1-es,2.1+es,s)*(1.-smoothstep(2.9-es,2.9+es,s))));
    col=mix(col,vec3(.005,.159,.188),smoothstep(3.05-es,3.05+es,s)*(1.-smoothstep(3.3-es,3.3+es,s)));
    col=mix(ivory,col,smoothstep(.2-e,.2+e,p.y));
    col=mix(vec3(.017,.023,.033),col,smoothstep(.13-e,.13+e,p.y));
    float seam=abs(fract(p.z*.42)-.5), ew=fwidth(p.z*.42);
    col*=1.-.16*(1.-smoothstep(.004,.004+ew,seam))*step(.2,p.y);
    rough=.26+.18*grime; col*=.9+.14*grime;
  }
  if(m==7){ glow=uLamp; rough=.2; }
  // Spray keeps the sides dark and shiny.
  float damp=m==6||m==9?0.:uWet*(.35+.65*smoothstep(2.2,.1,p.y*uScale)); col*=1.-.28*damp; rough=mix(rough,.14,damp*.6);
  float shade=1.;
  if(uShadowOn>0.){
    vec4 q=uShadowMat*vec4(vPos+N*.05,1.); vec3 u=q.xyz*.5+.5;
    if(all(greaterThan(u,vec3(0.)))&&all(lessThan(u,vec3(1.)))){ float z=0.; for(int i=0;i<9;i++){ vec2 k=vec2(i%3,i/3)-1.; z+=step(u.z-.0016,texture(uShadow,u.xy+k*.0011).r); } shade=z/9.; }
  }
  float nv=clamp(dot(N,V),.02,1.), nl=max(dot(N,uSunDir),0.); vec3 H=normalize(V+uSunDir); float a=rough*rough;
  vec3 f0=mix(vec3(spec),col,metal), dif=col*(1.-metal);
  float vis=.25/mix(nv*nl+.01,1.,a*.5+.1);
  vec3 F=f0+(1.-f0)*pow(1.-clamp(dot(H,V),0.,1.),5.);
  vec3 lit=uSunColor*nl*shade*(dif/PI*3.1*.27+min(ggx(max(dot(N,H),0.),max(a,.02))*vis,20.)*F*.32);
  float ao=m==9?1.:clamp(.62+.38*N.y+.12*p.y*uScale,.42,1.);
  vec3 R=reflect(-V,N);
  vec3 fr=f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-nv,5.);
  vec3 under=mix(vec3(1.),vec3(.16,.23,.25),smoothstep(.15,-.35,R.y));
  lit+=dif*ambientAt(N)*ao*mix(.45,1.,N.y*.5+.5)+skyAt(R,rough*7.)*fr*under*mix(1.,ao,.7);
  vec3 spot=spotAt(vPos); lit+=dif*spot*max(dot(N,normalize(uSpotPos-vPos)),0.)*.5;
  lit+=vCol*glow;
  o=vec4(haze(lit,vPos),1.);
}
`;

export const DEPTH_FS = /* glsl */ `void main(){}`;

/** Trail painted from above into a map around the boat: r foam, g raised water, b smoothed water. */
export const WAKE_VS = /* glsl */ `
layout(location=0) in vec2 aPos; layout(location=1) in vec4 aVal; layout(location=2) in vec2 aAcross; uniform vec4 uWakeAt; out vec4 vVal; out vec2 vAcross;
void main(){ vVal=aVal; vAcross=aAcross; gl_Position=vec4((aPos-uWakeAt.xy)/uWakeAt.z*2.,0.,1.); }
`;
export const WAKE_FS = /* glsl */ `
in vec4 vVal; in vec2 vAcross; out vec4 o;
void main(){ float e=length(vAcross); float k=smoothstep(1.,.25,e); float rim=exp(-pow((e-.62)*4.5,2.)); o=vec4(mix(k,rim*1.2,vVal.a)*vVal.r, k*vVal.g, k*vVal.b, 1.); }
`;

/** Tileable foam: r = bubbles and lace, g = long streaks. */
export const FOAM_FS = /* glsl */ `
in vec2 vUv; out vec4 o;
vec2 h2(vec2 p,float n){ p=mod(p,n); vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float cell(vec2 p,float n){ p*=n; vec2 i=floor(p),f=fract(p); float a=9.,b=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); float d=length(g+h2(i+g,n)-f); if(d<a){b=a;a=d;}else if(d<b)b=d; } return b-a; }
float vn(vec2 p,float n){ p*=n; vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i,n).x,h2(i+vec2(1,0),n).x,f.x),mix(h2(i+vec2(0,1),n).x,h2(i+vec2(1,1),n).x,f.x),f.y); }
void main(){
  vec2 w=vUv+vec2(vn(vUv,6.),vn(vUv+.37,6.))*.05;
  float big=1.-smoothstep(.0,.34,cell(w,7.)), mid=1.-smoothstep(.0,.42,cell(w+.2,15.)), small=1.-smoothstep(.0,.55,cell(w,41.));
  float n=vn(vUv,4.)*.5+vn(vUv,9.)*.3+vn(vUv,23.)*.2;
  float lace=big*.38+mid*.33+small*.2+n*.42-.08;
  vec2 s=vec2(vUv.x+vn(vUv,3.)*.05,vUv.y); float st=0.,a=.5; for(int i=0;i<4;i++){ float k=float(6<<i); vec2 q=s*vec2(k,2.); vec2 c=floor(q),f=fract(q); f=f*f*(3.-2.*f); float v=mix(mix(h2(c,k).x,h2(c+vec2(1,0),k).x,f.x),mix(h2(vec2(c.x,mod(c.y+1.,2.)),k).x,h2(vec2(c.x+1.,mod(c.y+1.,2.)),k).x,f.x),f.y); st+=a*v; a*=.5; }
  o=vec4(clamp(lace,0.,1.),st,0.,1.);
}
`;

/** Spray and halos: round soft cards facing the eye. aAt = position + size, aVal = colour + strength. */
export const CARD_VS = /* glsl */ `
layout(location=0) in vec4 aAt; layout(location=1) in vec4 aVal;
uniform mat4 uViewProj; uniform vec3 uRight,uUp; out vec2 vUv; out vec4 vVal; out vec3 vPos; flat out float vSeed;
void main(){ vec2 c=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.; vUv=c; vVal=aVal; vSeed=float(gl_InstanceID); vPos=aAt.xyz+(uRight*c.x+uUp*c.y)*aAt.w; gl_Position=uViewProj*vec4(vPos,1.);
  // Judge depth a little nearer, so a card does not cut a straight line into the water behind it.
  vec4 q=uViewProj*vec4(aAt.xyz+cross(uRight,uUp)*aAt.w*1.6,1.); gl_Position.z=q.z/q.w*gl_Position.w; }
`;
export const SPRAY_FS = /* glsl */ `
in vec2 vUv; in vec4 vVal; in vec3 vPos; flat in float vSeed; out vec4 o;
${LIGHT}
${NOISE}
void main(){
  float r=length(vUv); if(r>1.) discard;
  float n=noise2(vUv*2.6+vSeed*3.1)*.6+noise2(vUv*7.+vSeed)*.4;
  float a=smoothstep(1.,.2,r+n*.55)*vVal.a; if(a<.01) discard;
  vec3 V=normalize(uCam-vPos); float f=pow(max(dot(-V,uSunDir),0.),6.);
  vec3 c=(ambientAt(vec3(0,1,0))*1.05+uSunColor*(.10+.55*f)+spotAt(vPos)*.7)*vVal.rgb;
  o=vec4(haze(c,vPos)*a,a);
}
`;
export const HALO_FS = /* glsl */ `
in vec2 vUv; in vec4 vVal; in vec3 vPos; flat in float vSeed; out vec4 o;
void main(){ float r=length(vUv); if(r>1.) discard; float g=exp(-r*r*60.)*1.6+pow(1.-r,3.)*.13; o=vec4(vVal.rgb*g*vVal.a,0.); }
`;

/** Fire: tongues that lick upward. aVal = heat, seed, 0, strength. */
export const FIRE_FS = /* glsl */ `
in vec2 vUv; in vec4 vVal; in vec3 vPos; flat in float vSeed; out vec4 o; uniform float uTime;
${NOISE}
void main(){
  float y=vUv.y*.5+.5, t=uTime*(1.7+vVal.g*.5)+vVal.g*17.;
  float n=noise2(vec2(vUv.x*1.7+vVal.g*9.,y*1.9-t))*.62+noise2(vec2(vUv.x*4.1-vVal.g*5.,y*4.3-t*1.9))*.38;
  float wide=mix(.78,.12,pow(y,.8)); float x=abs(vUv.x+(n-.5)*.7*y);
  float k=(1.-smoothstep(wide*.25,wide,x))*smoothstep(0.,.16,y)*(1.-smoothstep(.55,1.,y+(n-.5)*.7));
  k*=.45+n; if(k<.01) discard;
  vec3 c=mix(vec3(1.,.07,.006),vec3(1.,.36,.05),smoothstep(.2,.8,k)); c=mix(c,vec3(1.,.8,.38),smoothstep(.75,1.15,k));
  o=vec4(c*k*vVal.a,min(1.,k*.95));
}
`;

/** Rain streaks or snow in a box that travels with the eye. */
export const FALL_VS = /* glsl */ `
layout(location=0) in vec4 aSeed; uniform mat4 uViewProj; uniform vec3 uCam,uFall,uRight; uniform float uTime,uSnowy; out float vA; out vec2 vUv;
void main(){
  vec3 box=vec3(44.,30.,44.); vec3 p=aSeed.xyz*box+uFall*uTime*(.8+.4*aSeed.w);
  if(uSnowy>0.) p+=vec3(sin(uTime*1.3+aSeed.w*40.),0.,cos(uTime*1.1+aSeed.x*40.))*.5;
  p=mod(p-uCam+box*.5,box)-box*.5+uCam;
  vec2 c=vec2(gl_VertexID&1,(gl_VertexID>>1)&1); vUv=c*2.-1.;
  vec3 v=uSnowy>0.?normalize(cross(uRight,normalize(uCam-p)))*.05:uFall*.021;
  vec3 s=uSnowy>0.?uRight*.05:normalize(cross(uFall,uCam-p))*.007;
  float d=length(p-uCam); s*=1.+d*.05;
  p+=s*vUv.x+v*vUv.y; vA=smoothstep(22.,8.,d)*smoothstep(1.5,5.,d); gl_Position=uViewProj*vec4(p,1.);
}
`;
export const FALL_FS = /* glsl */ `
in float vA; in vec2 vUv; out vec4 o; uniform float uSnowy;
${LIGHT}
void main(){ float k=uSnowy>0.?smoothstep(1.,.3,length(vUv)):(1.-abs(vUv.x))*(1.-vUv.y*vUv.y); float a=vA*k*mix(.24,.8,uSnowy); o=vec4(ambientAt(vec3(0,1,0))*mix(1.5,2.2,uSnowy)*a,a); }
`;

/** Tow line, drawn as a camera-facing ribbon. */
export const LINE_VS = /* glsl */ `
layout(location=0) in vec4 aAt; uniform mat4 uViewProj; uniform vec3 uCam; layout(location=1) in vec3 aDir; out vec3 vPos;
void main(){ vec3 s=normalize(cross(aDir,uCam-aAt.xyz)); float d=length(uCam-aAt.xyz); vPos=aAt.xyz+s*aAt.w*max(.04,d*.0011); gl_Position=uViewProj*vec4(vPos,1.); }
`;
export const LINE_FS = /* glsl */ `
in vec3 vPos; out vec4 o; uniform vec3 uTint;
${LIGHT}
void main(){ o=vec4(haze(uTint*(ambientAt(vec3(0,1,0))+uSunColor*.25+spotAt(vPos)*.4),vPos),1.); }
`;

export const DOWN_FS = /* glsl */ `
in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; uniform float uFirst;
vec3 t(vec2 k){ vec3 c=texture(uTex,vUv+k*uPx).rgb; if(uFirst>0.){ c=min(c,vec3(30.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.9,2.6,l); } return c; }
void main(){ o=vec4((t(vec2(0))*4.+t(vec2(-1,-1))+t(vec2(1,-1))+t(vec2(-1,1))+t(vec2(1,1))+(t(vec2(-2,0))+t(vec2(2,0))+t(vec2(0,-2))+t(vec2(0,2)))*.5)/10.,1.); }
`;
export const UP_FS = /* glsl */ `
in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx;
void main(){ vec3 c=vec3(0); c+=texture(uTex,vUv+vec2(-2,0)*uPx).rgb+texture(uTex,vUv+vec2(2,0)*uPx).rgb+texture(uTex,vUv+vec2(0,2)*uPx).rgb+texture(uTex,vUv+vec2(0,-2)*uPx).rgb;
 c+=2.*(texture(uTex,vUv+vec2(-1,1)*uPx).rgb+texture(uTex,vUv+vec2(1,1)*uPx).rgb+texture(uTex,vUv+vec2(-1,-1)*uPx).rgb+texture(uTex,vUv+vec2(1,-1)*uPx).rgb); o=vec4(c/12.,1.); }
`;

export const FINISH_FS = /* glsl */ `
in vec2 vUv; out vec4 o; uniform sampler2D uTex,uBloom; uniform float uExposure,uTime,uDrops,uSat; uniform vec3 uTint; uniform vec2 uScreen;
${NOISE}
// AgX (Troy Sobotka), polynomial fit by Benjamin Wrensch, MIT.
vec3 agx(vec3 v){
  v=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104)*v;
  v=clamp((log2(max(v,1e-10))+12.47393)/16.5,0.,1.); vec3 x2=v*v,x4=x2*x2;
  v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;
  float l=dot(v,vec3(.2126,.7152,.0722)); v=pow(max(v,0.),vec3(1.18)); v=l+(v-l)*uSat;
  return mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116)*v;
}
void main(){
  vec2 uv=vUv;
  // Water on the lens.
  if(uDrops>0.){
    vec2 q=uv*vec2(uScreen.x/uScreen.y,1.)*9.; vec2 id=floor(q); float h=hash12(id+17.); float life=fract(uTime*.11*(.5+h)+h*7.);
    vec2 c=vec2(hash12(id+3.),hash12(id+5.))*.6+.2; c.y-=life*life*.25*h; vec2 f=fract(q)-c; f.y*=.8; float r=.04+.2*pow(hash12(id+29.),3.); float l=length(f);
    float on=step(.86,h)*(1.-life)*(1.-life)*uDrops; if(l<r) uv+=f/r*pow(l/r,2.)*-.04*on*smoothstep(1.,.6,l/r);
  }
  vec3 c=texture(uTex,uv).rgb+texture(uBloom,uv).rgb*.05;
  vec2 d=vUv-.5; c*=1.-dot(d,d)*.62;
  c=agx(c*uExposure*uTint);
  c+=(hash12(gl_FragCoord.xy+fract(uTime)*61.)-.5)/160.;
  o=vec4(c,1.);
}
`;
