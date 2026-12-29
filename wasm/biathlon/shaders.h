// Everything the graphics card runs. The ground height and the bend of the trail are worked out here the same way as in
// scene.cpp, so skis, trees and posts stand on the snow without any height map.
#pragma once

#define COMMON \
  "#version 300 es\nprecision highp float;precision highp int;precision highp sampler2DShadow;\n" \
  "uniform mat4 uVP,uSVP;uniform vec4 E[9];\n" /* see scene.cpp, env() */ \
  "float bend(float s){return 5.5*sin(.0231*s+E[6].x)+2.6*sin(.0517*s+E[6].y);}\n" \
  "float rise(float s){return 1.1*sin(.0357*s+E[6].y)+.45*sin(.083*s+E[6].x);}\n" \
  "float ground(float x,float s){float u=x-bend(s),a=abs(u),r=rise(s);\n" \
  " float h=r+.42*smoothstep(3.6,5.6,a)+smoothstep(6.,26.,a)*(1.1+1.1*sin(x*.11+s*.05)+.8*sin(x*.05-s*.083+1.3))+smoothstep(30.,130.,a)*(9.+6.*sin(s*.021+x*.013+E[6].x));\n" \
  " for(int k=0;k<2;k++){float R=k==0?E[6].z:E[6].w,F=k==0?E[7].x:E[7].y,q=-(x-E[8][k]);\n" \
  "  float w=smoothstep(27.,15.,abs(s-R))*smoothstep(2.6,4.6,q);h=mix(h,F+3.4*smoothstep(57.5,62.,q)+smoothstep(62.,120.,q)*7.,w);}\n" \
  " return h;}\n"

#define NOISE \
  "float hsh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}\n" \
  "float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x),mix(hsh(i+vec2(0,1)),hsh(i+vec2(1,1)),f.x),f.y);}\n" \
  "float fbm(vec2 p){float a=.5,r=0.;for(int i=0;i<4;i++){r+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.;a*=.5;}return r;}\n"

// Light, haze and the curve from light to screen, the same for every surface.
#define LIGHT \
  "uniform sampler2DShadow uShadow;\n" \
  "float shade(vec3 p,vec3 n){vec4 q=uSVP*vec4(p+n*.035,1);vec3 c=q.xyz*.5+.5;vec2 e=abs(q.xy);float edge=max(e.x,e.y);if(edge>1.)return 1.;\n" \
  " float s=0.,o=.75/2048.;for(int i=0;i<4;i++)s+=texture(uShadow,vec3(c.xy+vec2(i&1,i>>1)*2.*o-o,c.z-.0009));return mix(s*.25,1.,smoothstep(.85,1.,edge));}\n" \
  "vec3 lamps(vec3 p,vec3 n){if(E[1].w<=0.)return vec3(0);vec3 sum=vec3(0);float s=-p.z,k0=floor(s/26.);\n" \
  " for(int i=0;i<2;i++){float k=k0+float(i),ls=k*26.+6.;vec3 L=vec3(bend(ls)+4.1,rise(ls)+6.4,-ls)-p;float d2=dot(L,L);vec3 l=L/sqrt(d2);\n" \
  "  sum+=vec3(1.,.8,.55)*max(0.,dot(n,l)*.85+.15)*smoothstep(.12,.75,l.y)*30./(d2+6.);}\n" \
  " for(int k=0;k<2;k++){float R=k==0?E[6].z:E[6].w,q=-(p.x-E[8][k]);float w=smoothstep(30.,8.,abs(s-R))*smoothstep(-6.,6.,q)*smoothstep(78.,58.,q);sum+=vec3(1.,.93,.82)*w*(.35+.65*max(0.,dot(n,normalize(vec3(.75,.65,.1)))))*.95;}\n" \
  " return sum*E[1].w;}\n" \
  "vec3 lit(vec3 alb,vec3 p,vec3 n,float sh,float wrap){float d=dot(n,E[1].xyz);d=max(0.,(d+wrap)/(1.+wrap));\n" \
  " return alb*(E[2].rgb*d*sh+mix(E[4].rgb,E[3].rgb,n.y*.5+.5)+lamps(p,n));}\n" \
  "vec3 haze(vec3 c,vec3 p){vec3 v=p-E[0].xyz;float d=length(v);v/=d;float f=1.-exp(-pow(d*E[2].w,1.35));float s=pow(max(0.,dot(v,E[1].xyz)),8.);\n" \
  " return mix(c,E[5].rgb+E[2].rgb*s*.16,f);}\n" \
  "vec3 film(vec3 c){c*=E[5].w;c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(1./2.2));}\n"

static const char *SKY_VS = COMMON "out vec3 vDir;uniform mat4 uInv;void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;gl_Position=vec4(p,.99999,1);vDir=(uInv*vec4(p,1,1)).xyz;}";
static const char *SKY_FS = COMMON NOISE
    "in vec3 vDir;out vec4 o;uniform vec4 uZen;uniform vec2 uCloud;\n"
    "vec3 film(vec3 c){c*=E[5].w;c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(1./2.2));}\n"
    "float ridge(float a,float k){float h=0.,g=.5;for(int i=0;i<5;i++){h+=g*(1.-abs(2.*vn(vec2(a*k,k*3.7))-1.));k*=2.07;g*=.47;}return h;}\n"
    "float rib(vec2 p){float h=0.,g=.55;for(int i=0;i<5;i++){h+=g*(1.-abs(2.*vn(p)-1.));p=mat2(1.75,.75,-.75,1.75)*p+3.1;g*=.56;}return h;}\n"
    "void main(){vec3 d=normalize(vDir);float y=max(d.y,0.),sd=max(0.,dot(d,E[1].xyz));\n"
    " vec3 c=mix(E[5].rgb,uZen.rgb,1.-exp(-y*4.2));c+=E[2].rgb*(pow(sd,6.)*.10+pow(sd,60.)*.28+smoothstep(.9996,.99985,sd)*9.*(1.-uCloud.x));\n"
    " if(uZen.w>0.){vec2 g=vec2(atan(d.x,-d.z)*95.,d.y*130.);vec2 i=floor(g);float r=hsh(i);vec2 f=fract(g)-.5-(vec2(hsh(i+3.),hsh(i+9.))-.5)*.8;\n"
    "  c+=vec3(.8,.88,1.)*step(.8,r)*exp(-dot(f,f)*170.)*pow((r-.8)*5.,4.)*1.6*uZen.w*smoothstep(.05,.3,y);\n"
    "  float a=atan(d.x,-d.z);float band=fbm(vec2(a*2.2+E[0].w*.02,1.));float w=smoothstep(.12+band*.3,.2+band*.34,y)*exp(-max(0.,y-.2-band*.34)*5.5);\n"
    "  float ray=.45+.55*vn(vec2(a*34.+E[0].w*.25,E[0].w*.1));c+=mix(vec3(.05,.75,.42),vec3(.35,.2,.7),smoothstep(.25,.62,y))*w*ray*.32*smoothstep(.25,.6,fbm(vec2(a*1.1,4.+E[0].w*.01)))*uZen.w;}\n"
    " vec2 q=d.xz/(d.y+.16);float cl=fbm(q*1.1+vec2(E[0].w*.006,0));float cover=smoothstep(.62-uCloud.x*.5,.86-uCloud.x*.42,cl)*smoothstep(.0,.16,d.y);\n"
    " vec3 cc=mix(E[3].rgb*1.25+E[2].rgb*.12,E[2].rgb*.42+E[3].rgb,pow(sd,3.)*.8+smoothstep(.5,.9,cl)*.25);c=mix(c,cc,cover*uCloud.y);\n"
    // Two ranges of snow mountains; the far one is bluer. Ribs and gullies branch downwards from the skyline.
    " float a=atan(d.x,-d.z);for(int L=0;L<2;L++){float k=L==0?2.3:3.7,b=L==0?.05:.02,g=L==0?.17:.08,H=b+g*pow(ridge(a+float(L)*3.,k),1.6);\n"
    "  float m=smoothstep(H+.0014,H-.0014,d.y);if(m>0.){float t=(H-d.y)/g;vec2 q=vec2(a*(L==0?13.:19.)+float(L)*5.,t*1.9);q+=(vec2(vn(q*1.6),vn(q*1.6+9.))-.5)*.35;\n"
    "   vec2 e=vec2(.04,0);float r0=rib(q);vec3 n=normalize(vec3((r0-rib(q+e.xy))/e.x*.3,1.05,.75+(r0-rib(q+e.yx))/e.x*.2));\n"
    "   float az=atan(E[1].x,-E[1].z)-a;float sunny=max(0.,dot(n,normalize(vec3(sin(az),E[1].y+.12,-cos(az)*.55+.25))));\n"
    "   float rock=smoothstep(.62,.45,n.y+vn(q*9.)*.22)*(1.-smoothstep(.5,1.,t));float wood=smoothstep(.42,.75,t+vn(q*vec2(5.,7.))*.35)*(L==1?1.:.6);\n"
    "   vec3 al=mix(mix(vec3(.84,.87,.92),vec3(.24,.24,.27),rock*.75),vec3(.10,.13,.14),wood);\n"
    "   vec3 mc=al*(E[2].rgb*sunny*.95+E[3].rgb*(.55+.35*r0));c=mix(c,mix(mc,E[5].rgb,(L==0?.42:.26)+.34*smoothstep(.1,1.2,t)),m*uCloud.y);}}\n"
    " c+=(hsh(gl_FragCoord.xy)-.5)*.004;o=vec4(film(c),1);}";

static const char *GROUND_VS = COMMON "layout(location=0) in vec2 aP;out vec3 vP;out float vU;uniform vec2 uAt;\n"
    "void main(){float s=uAt.y+aP.y,x=bend(s)+aP.x;vP=vec3(x,ground(x,s),-s);vU=aP.x;gl_Position=uVP*vec4(vP,1);}";
static const char *GROUND_FS = COMMON NOISE LIGHT
    "in vec3 vP;in float vU;out vec4 o;uniform float uMarks;\n"
    "void main(){float s=-vP.z,x=vP.x,u=x-bend(s);vec3 e=vec3(.25,0,0);float h=vP.y;vec3 n=normalize(vec3(ground(x-.25,s)-ground(x+.25,s),.5,-(ground(x,s-.25)-ground(x,s+.25))));\n"
    " float d=distance(vP,E[0].xyz),px=max(fwidth(u),fwidth(s)*.35);float trail=smoothstep(3.9,3.5,abs(u)),wide=trail;\n"
    " for(int k=0;k<2;k++){float R=k==0?E[6].z:E[6].w,q=-(x-E[8][k]);wide=max(wide,.75*smoothstep(12.,10.,abs(s-R))*smoothstep(1.,3.,q)*smoothstep(12.,10.,q));}\n"
    // Groomed corduroy: ridges three centimetres apart that run along the trail, softened as they get too fine to see.
    " float wx=u+.02*sin(s*.7);float fine=exp(-px*px*2600.);n.x+=wide*fine*.34*cos(wx*2.*3.14159/.042);\n"
    " float broad=cos(wx*2.*3.14159/1.45);n.x+=wide*.045*broad*exp(-px*px*6.);\n"
    // The set track for the classic style, and skate marks across the middle.
    " float gx=min(abs(u-2.62),abs(u-2.86));float gr=smoothstep(.075+px,.03,gx)*trail;n.x+=gr*sign(u-(abs(u-2.62)<abs(u-2.86)?2.62:2.86))*.55*exp(-px*px*300.);\n"
    " for(int i=0;i<2;i++){float g=i==0?1.:-1.;float w=(u*g+.2)*.26;vec2 c=vec2(u*g-.28*0.,s+g*1.4);float row=floor((c.y-c.x*3.4)/5.6);float t=fract((c.y-c.x*3.4)/5.6)*5.6;\n"
    "  float j=hsh(vec2(row,g+7.));float on=smoothstep(.02+px,.0,abs(t-1.5-j*2.4)*.28)*smoothstep(.1,.35,c.x)*smoothstep(1.5+j*.5,1.1+j*.4,c.x)*trail;n.xz+=on*vec2(.55*g,.15)*exp(-px*px*240.);gr=max(gr,on*.7);}\n"
    " float soft=1.-wide;float a=.35*exp(-d*.012);vec2 p=vec2(x,s);n.x+=soft*(fbm(p*1.1+.3)-fbm(p*1.1))*2.4*a;n.z+=soft*(fbm(p*1.1+vec2(0,.3))-fbm(p*1.1))*2.4*a;\n"
    " float grain=exp(-px*px*9000.);n.xz+=(vec2(vn(p*170.),vn(p*170.+40.))-.5)*.34*grain;n=normalize(n);\n"
    " float sh=shade(vP,vec3(0,1,0));float far=smoothstep(26.,36.,d);float wood=smoothstep(7.,13.,abs(u));\n"
    // Beyond the shadow map: long soft tree shadows lying the way the sun does.
    " vec2 sd=normalize(E[1].xz+1e-4);vec2 q=vec2(dot(vec2(x,vP.z),vec2(-sd.y,sd.x)),dot(vec2(x,vP.z),sd));float ts=smoothstep(.44,.6,vn(vec2(q.x*.42,q.y*.07))*.7+vn(vec2(q.x*1.7,q.y*.2))*.3);sh=min(sh,mix(1.,ts,far*(.35+.65*wood)));\n"
    " vec3 alb=mix(vec3(.80,.83,.88),vec3(.86,.88,.91),fbm(p*.35));alb*=1.-.13*gr;alb*=mix(1.,.96,wide);\n"
    " vec3 c=lit(alb,vP,n,sh,.22);vec3 v=normalize(E[0].xyz-vP),hv=normalize(v+E[1].xyz);\n"
    // Light carried under the crust, and single crystals that catch the sun.
    " c+=alb*E[3].rgb*vec3(.02,.05,.1)*(1.-sh);vec2 cell=floor(p*62.);float r=hsh(cell);vec3 cn=normalize(vec3(hsh(cell+5.)-.5,.55,hsh(cell+11.)-.5));\n"
    " float gl=step(.93,r)*pow(max(0.,dot(cn,hv)),180.)*smoothstep(11.,2.,d)*sh;c+=E[2].rgb*gl*5.;c+=E[2].rgb*pow(max(0.,dot(n,hv)),24.)*.05*sh;\n"
    " o=vec4(film(haze(c,vP)),1);}";

static const char *PROP_VS = COMMON "layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec3 aC;uniform mat4 uM;uniform vec4 uFlap;out vec3 vP,vN,vC,vL;\n"
    "void main(){vec3 p=aP;vec3 n=aN;if(uFlap.x>0.){float t=p.x;float w=sin(t*8.-uFlap.y*9.)*.07*t*uFlap.x+sin(t*13.-uFlap.y*14.)*.03*t*uFlap.x;p.z+=w;float k=clamp(uFlap.x,0.,1.);p.y-=t*(1.-k)*.95;p.x*=.35+.65*k;n=normalize(vec3(-cos(t*8.-uFlap.y*9.)*.5*uFlap.x,0.,1.));}\n"
    " vec4 w=uM*vec4(p,1);vP=w.xyz;vN=mat3(uM)*n;vC=aC;vL=aP;gl_Position=uVP*w;}";
static const char *PROP_FS = COMMON NOISE LIGHT
    "in vec3 vP,vN,vC,vL;out vec4 o;uniform vec4 uTint;uniform int uPaint;uniform vec4 uPlate[5];uniform vec4 uMiss[5];uniform vec2 uGloss;\n"
    "void main(){vec3 n=normalize(vN);vec3 v=normalize(E[0].xyz-vP);if(dot(n,v)<0.)n=-n;vec3 c=vC;\n"
    " if(uPaint==1&&vC.r>.8)c=mix(uTint.rgb,vec3(.9),step(.72,vL.y)+step(vL.y,.09)+step(1.2,abs(vL.x))*step(abs(vL.y-.42),.18));\n"
    " if(uPaint==2)c=uTint.rgb;\n"
    " float hole=0.;if(uPaint==3&&vC.r>.7&&vC.g>.7){for(int i=0;i<5;i++){vec2 q=vec2(vL.z,vL.y)-uPlate[i].xy;float r=uPlate[i].z,d=length(q),w=fwidth(d)+1e-5;\n"
    "   if(i==0){float wear=fbm(vL.zy*vec2(9.,5.));c*=.86+.2*wear;c=mix(c,vec3(.42,.33,.27),smoothstep(.62,.8,wear)*.35);}float in1=smoothstep(r+w,r-w,d);vec3 pl=uPlate[i].w>.5?vec3(.93)*(1.-.35*smoothstep(r*.75,r,d)):vec3(.012);c=mix(c,vec3(.32),smoothstep(r*1.16+w,r*1.16-w,d)*(1.-in1));c=mix(c,pl,in1);if(uPlate[i].w<.5)hole=max(hole,in1);}\n"
    "  for(int i=0;i<5;i++)if(uMiss[i].z>0.){float d=length(vec2(vL.z,vL.y)-uMiss[i].xy),w=fwidth(d);c=mix(c,vec3(.05),smoothstep(.012+w,.012-w,d));}}\n"
    " float sh=shade(vP,n);vec3 r=lit(c,vP,n,sh,0.);vec3 h=normalize(v+E[1].xyz);r+=E[2].rgb*sh*pow(max(0.,dot(n,h)),uGloss.y)*uGloss.x;r+=(E[3].rgb)*pow(1.-max(0.,dot(n,v)),5.)*uGloss.x*.8;if(vC.r>1.5)r=vC*E[1].w*2.+c*.0+r*.12;\n"
    " o=vec4(film(mix(haze(r,vP),vec3(.012),hole*.93)),1);}";

static const char *PERSON_VS = COMMON "layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aB;uniform vec4 uB[39];out vec3 vP,vN,vL;flat out int vM;\n"
    "void main(){vec4 p=vec4(aP,1),n=vec4(aN,0);int a=int(aB.y)*3,b=int(aB.z)*3;vec3 pa=vec3(dot(uB[a],p),dot(uB[a+1],p),dot(uB[a+2],p)),pb=vec3(dot(uB[b],p),dot(uB[b+1],p),dot(uB[b+2],p));\n"
    " vec3 na=vec3(dot(uB[a],n),dot(uB[a+1],n),dot(uB[a+2],n)),nb=vec3(dot(uB[b],n),dot(uB[b+1],n),dot(uB[b+2],n));vP=mix(pb,pa,aB.w);vN=mix(nb,na,aB.w);vL=aP;vM=int(aB.y);gl_Position=uVP*vec4(vP,1);}";
// Clothes are painted per pixel from the resting pose, so that seams stay sharp however coarse the body is.
static const char *PERSON_FS = COMMON NOISE LIGHT
    "in vec3 vP,vN,vL;flat in int vM;out vec4 o;uniform vec4 uMat[8];\n"
    "float seg(vec2 p,vec2 a,vec2 b){vec2 e=b-a,q=p-a;return length(q-e*clamp(dot(q,e)/dot(e,e),0.,1.));}\n"
    "void main(){vec3 n=normalize(vN),v=normalize(E[0].xyz-vP);vec3 p=vL;float w=fwidth(p.x)+fwidth(p.y)+1e-5,X=abs(p.x);\n"
    "#define ON(e,x) smoothstep(e-w*.5,e+w*.5,x)\n"
    " float head=vM==2?1.:0.,arm=vM>=3&&vM<=6?1.:0.,leg=vM>=7||vM==0?1.:0.;vec4 m=uMat[0];float cloth=1.;\n"
    " if(arm>0.){m=mix(m,uMat[1],ON(.3,X));m=mix(m,vec4(.92,.92,.94,.1),ON(.285,X)*(1.-ON(.305,X)));m=mix(m,uMat[5],ON(.585,X));}\n"
    " else if(head>0.){float hat=max(ON(1.7,p.y),ON(1.652,p.y)*ON(.028,p.z));m=mix(uMat[4],uMat[1],1.-ON(1.553,p.y));cloth=max(hat,1.-ON(1.553,p.y));\n"
    "  float hair=ON(1.60,p.y)*ON(.05-.03*smoothstep(1.62,1.66,p.y),p.z);m=mix(m,vec4(.12,.07,.045,.05),hair);m=mix(m,uMat[3],hat);float band=ON(1.668,p.y)*(1.-ON(1.7,p.y));m=mix(m,vec4(.9,.9,.92,.03),hat*band);}\n"
    " else if(leg>0.){m=mix(uMat[0],uMat[2],1.-ON(1.035,p.y));float side=ON(.72,abs(n.x)*.0+abs(normalize(vec2(X-.115,p.z)).x))*step(.115,X);m=mix(m,uMat[1],side*ON(.2,p.y)*(1.-ON(.93,p.y)));m=mix(uMat[6],m,ON(.2,p.y));m=mix(m,vec4(.8,.8,.82,.1),ON(.185,p.y)*(1.-ON(.2,p.y)));}\n"
    " else{float bib=ON(1.115,p.y)*(1.-ON(1.375,p.y))*(1.-ON(.158,X));m=mix(m,uMat[7],bib);float hem=max(ON(1.36,p.y),1.-ON(1.13,p.y));m=mix(m,uMat[1]*vec4(.8,.8,.8,1),bib*hem);\n"
    "  vec2 q=vec2(p.z>0.?p.x:-p.x,p.y-1.245);float num=min(seg(q,vec2(-.055,.055),vec2(-.055,-.055)),seg(q,vec2(-.055,.055),vec2(-.078,.035)));\n"
    "  num=min(num,uMat[7].w>.03?min(seg(q,vec2(.0,.055),vec2(.07,.055)),seg(q,vec2(.07,.055),vec2(.025,-.055))):min(seg(q,vec2(.055,.055),vec2(.055,-.055)),min(seg(q,vec2(.055,.055),vec2(.0,-.02)),seg(q,vec2(.0,-.02),vec2(.08,-.02)))));\n"
    "  m=mix(m,vec4(.02,.022,.03,.03),bib*(1.-ON(.0125,num)));}\n"
    " vec3 c=m.rgb;if(cloth>.5){float fold=vn(vec2(p.x*18.+p.z*9.,p.y*26.))-.5;c*=.95+.05*vn(p.xy*90.);n=normalize(n+vec3(fold,fold*.6,0.)*.26);}\n"
    " float sh=shade(vP,n);vec3 r=lit(c,vP,n,sh,head*(1.-cloth)>.5?.35:.08);vec3 h=normalize(v+E[1].xyz);r+=E[2].rgb*sh*pow(max(0.,dot(n,h)),18.)*m.w;float rim=pow(1.-max(0.,dot(n,v)),3.);r+=(E[3].rgb+E[2].rgb*.25*max(0.,dot(-v,E[1].xyz)))*rim*.22;\n"
    " o=vec4(film(haze(r,vP)),1);}";

#define TREE_IN "layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec2 aT;layout(location=3) in float aS;layout(location=4) in vec4 aI;layout(location=5) in vec4 aJ;\n"
static const char *TREE_VS = COMMON TREE_IN "out vec3 vP,vN;out vec2 vT;out float vS,vH;uniform float uSway;\n"
    "void main(){vec3 p=aP*aI.w;p=vec3(p.x*aJ.x+p.z*aJ.y,p.y,-p.x*aJ.y+p.z*aJ.x);float k=p.y*p.y*.0007;p.x+=k*(E[7].z*.5+sin(E[0].w*1.3+aI.x)*uSway);vP=p+aI.xyz;vN=vec3(aN.x*aJ.x+aN.z*aJ.y,aN.y,-aN.x*aJ.y+aN.z*aJ.x);vT=aT;vS=aS*aJ.z;vH=aP.y/9.;gl_Position=uVP*vec4(vP,1);}";
static const char *TREE_FS = COMMON LIGHT "in vec3 vP,vN;in vec2 vT;in float vS,vH;out vec4 o;uniform sampler2D uTex;uniform int uPortrait;\n"
    "void main(){vec3 c;float a=1.;if(vT.x<-.5){c=vec3(.13,.085,.06);}else{vec4 t=texture(uTex,vT);a=t.a;a=clamp((a-.42)/max(fwidth(a),.0001)+.5,0.,1.);if(a<.08)discard;c=t.rgb*t.rgb;}\n"
    " vec3 n=normalize(vN);float snow=smoothstep(.35,.7,c.r);c=mix(c*1.25,c,snow);float ao=mix(.35,1.,vS);if(uPortrait==1){o=vec4(sqrt(c*ao),1);return;}\n"
    " vec3 v=normalize(vP-E[0].xyz);float sh=shade(vP,vec3(0));float back=pow(max(0.,dot(v,E[1].xyz)),3.)*(1.-snow);vec3 r=lit(c,vP,n,sh,.45)*ao+c*E[2].rgb*back*.5*sh;o=vec4(film(haze(r,vP)),a);}";
static const char *FAR_VS = COMMON "layout(location=0) in vec2 aP;layout(location=4) in vec4 aI;layout(location=5) in vec4 aJ;out vec3 vP;out vec2 vT,vQ;out float vS;\n"
    "void main(){vec3 r=normalize(vec3(-(aI.z-E[0].z),0.,aI.x-E[0].x));vP=aI.xyz+vec3(r.x,0.,r.z)*aP.x*2.6*aI.w+vec3(0,aP.y*9.2*aI.w-.1,0);vQ=aP;vT=vec2((aP.x*.5+.5)*.5+aJ.w*.5,aP.y);vS=aJ.z;gl_Position=uVP*vec4(vP,1);}";
static const char *FAR_FS = COMMON LIGHT "in vec3 vP;in vec2 vT,vQ;in float vS;out vec4 o;uniform sampler2D uTex;\n"
    "void main(){vec4 t=texture(uTex,vT);float a=clamp((t.a-.4)/max(fwidth(t.a),.0001)+.5,0.,1.);if(a<.08)discard;vec3 c=t.rgb/max(t.a,.05);c*=c;vec3 v=normalize(E[0].xyz-vP),rt=normalize(vec3(v.z,0,-v.x));\n"
    " vec3 n=normalize(v*.75+rt*vQ.x*1.3+vec3(0,.55,0));vec3 r=lit(c,vP,n,1.,.35)*vS;o=vec4(film(haze(r,vP)),a);}";

static const char *DEPTH_VS = COMMON "layout(location=0) in vec3 aP;uniform mat4 uM;void main(){gl_Position=uSVP*uM*vec4(aP,1);}";
static const char *DEPTH_PERSON_VS = COMMON "layout(location=0) in vec3 aP;layout(location=2) in vec4 aB;uniform vec4 uB[39];\n"
    "void main(){vec4 p=vec4(aP,1);int a=int(aB.y)*3;gl_Position=uSVP*vec4(dot(uB[a],p),dot(uB[a+1],p),dot(uB[a+2],p),1);}";
static const char *DEPTH_FS = "#version 300 es\nprecision mediump float;void main(){}";
static const char *DEPTH_TREE_VS = COMMON TREE_IN "out vec2 vT;void main(){vec3 p=aP*aI.w;p=vec3(p.x*aJ.x+p.z*aJ.y,p.y,-p.x*aJ.y+p.z*aJ.x);vT=aT;gl_Position=uSVP*vec4(p+aI.xyz,1);}";
static const char *DEPTH_TREE_FS = "#version 300 es\nprecision mediump float;in vec2 vT;uniform sampler2D uTex;void main(){if(vT.x>-.5&&texture(uTex,vT).a<.4)discard;}";

// Falling snow: points in a box that travels with the camera. Kicked-up snow: points placed by the core.
static const char *SNOW_VS = COMMON "layout(location=0) in vec4 aP;uniform vec4 uBox;uniform float uPx;out float vA;\n"
    "void main(){vec3 p=aP.xyz;float a=aP.w;if(uBox.w>0.){vec3 S=vec3(26,16,30);p=p*S+vec3(uBox.x+sin(E[0].w*1.1+a*40.)*.35,uBox.y+sin(E[0].w*.7+a*70.)*.1,uBox.z);p=mod(p-E[0].xyz+S*.5,S)-S*.5+E[0].xyz;a=.75;}\n"
    " vec4 q=uVP*vec4(p,1);gl_Position=q;float r=uBox.w>0.?.022+.02*aP.w:.05+.09*(1.-aP.w);gl_PointSize=clamp(uPx*r/q.w,1.,26.);vA=a*min(1.,uPx*r/q.w)*smoothstep(.5,1.6,q.w);}";
static const char *SNOW_FS = "#version 300 es\nprecision highp float;in float vA;uniform vec4 uCol;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float a=smoothstep(1.,.15,dot(q,q))*vA*uCol.w;o=vec4(uCol.rgb*a,a);}";

// The rear and front sights: a dark tube around the eye and a ring that must sit round the black plate.
static const char *SIGHT_VS = "#version 300 es\nout vec2 vP;void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;vP=p;gl_Position=vec4(p,0,1);}";
static const char *SIGHT_FS = "#version 300 es\nprecision highp float;in vec2 vP;out vec4 o;uniform vec4 uS;uniform vec4 uR;\n" // aspect x, aspect y, show, kick; ring, thickness, tube, ready
    "void main(){vec2 p=vP*uS.xy;float d=length(p),w=fwidth(d);float tube=smoothstep(uR.z,uR.z+.10,d);float inner=smoothstep(uR.z-.32,uR.z,d)*.42;\n"
    " float ring=smoothstep(uR.y+w,uR.y-w,abs(d-uR.x));float outer=smoothstep(.022+w,.022-w,abs(d-uR.z*.82));float post=smoothstep(.011+w,.011-w,min(abs(p.x)+step(-uR.z*.82,p.y)*step(p.y,-uR.x-uR.y*.5)*0.+(p.y>-uR.x?9.:0.),9.));if(d>uR.z*.82||d<uR.x)post=0.;\n"
    " float dark=max(max(tube*.93,inner),max(max(ring,outer),post)*.94);vec3 c=vec3(.012,.013,.016);float a=dark*uS.z;o=vec4(c*a,a);}";
