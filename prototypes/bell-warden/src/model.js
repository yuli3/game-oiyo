import * as T from 'three'
export function unpack(buf){
  const n=new DataView(buf).getUint32(0,true), h=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n))), b=4+n, out={}
  for(const p of h){
    let o=b+p.o; const g=new T.BufferGeometry(), A=(C,k,norm)=>{const a=new T.BufferAttribute(new C(buf,o,p.nv*4),4,norm);o+=p.nv*4*C.BYTES_PER_ELEMENT;g.setAttribute(k,a)}
    A(Uint16Array,'position',true);A(Int8Array,'normal',true);A(Uint8Array,'color',true);A(Uint8Array,'mat',true)
    g.setIndex(new T.BufferAttribute(p.i32?new Uint32Array(buf,o,p.ni):new Uint16Array(buf,o,p.ni),1))
    // dequantise into floats once: keeps bounds, shadows and raycasts simple
    const q=g.attributes.position.array,f=new Float32Array(p.nv*3)
    for(let i=0;i<p.nv;i++)for(let k=0;k<3;k++)f[i*3+k]=q[i*4+k]/65535*p.s+p.lo[k]
    g.setAttribute('position',new T.BufferAttribute(f,3))
    const m=g.attributes.normal.array,nn=new Float32Array(p.nv*3);for(let i=0;i<p.nv;i++)for(let k=0;k<3;k++)nn[i*3+k]=m[i*4+k]/127
    g.setAttribute('normal',new T.BufferAttribute(nn,3))
    g.computeBoundingSphere();out[p.name]=g
  }
  return out
}
// a one-pixel highlight on wet iron can be hundreds of times brighter than the room; bloom then lights the whole screen for one frame
export const CAP='gl_FragColor.rgb=clamp(gl_FragColor.rgb,vec3(0.),vec3(3.));'
export const capped=m=>{const o=m.onBeforeCompile;m.onBeforeCompile=(s,r)=>{o?.call(m,s,r);s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','#include <opaque_fragment>\n'+CAP)};return m}
let detail
function detailTex(){
  if(detail)return detail
  const S=256,d=new Uint8Array(S*S*4),r=[];let s=7;const rnd=()=>(s=(s*16807)%2147483647)/2147483647
  const g=[8,16,32,64,128].map(n=>({n,v:Float32Array.from({length:n*n},rnd)}))
  const at=(L,x,y)=>{const n=L.n,X=x/S*n,Y=y/S*n,i=X|0,j=Y|0;let a=X-i,b=Y-j;a=a*a*(3-2*a);b=b*b*(3-2*b);const v=(p,q)=>L.v[(q%n)*n+p%n];return (v(i,j)*(1-a)+v(i+1,j)*a)*(1-b)+(v(i,j+1)*(1-a)+v(i+1,j+1)*a)*b}
  const H=new Float32Array(S*S);for(let y=0;y<S;y++)for(let x=0;x<S;x++){let a=.5,h=0;for(const L of g){h+=a*at(L,x,y);a*=.62}H[y*S+x]=h}
  const h=(x,y)=>H[((y+S)%S)*S+(x+S)%S]
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const i=(y*S+x)*4;d[i]=128+(h(x-1,y)-h(x+1,y))*300;d[i+1]=128+(h(x,y-1)-h(x,y+1))*300;d[i+2]=Math.min(255,h(x,y)*200);d[i+3]=255}
  detail=new T.DataTexture(d,S,S);detail.wrapS=detail.wrapT=T.RepeatWrapping;detail.magFilter=T.LinearFilter;detail.minFilter=T.LinearMipmapLinearFilter;detail.generateMipmaps=true;detail.anisotropy=4;detail.needsUpdate=true;return detail
}
// one PBR material: vertex colour, roughness/metal/ao/emissive from the sculpt, triplanar micro detail, hit flash, rim, dissolve
export function sculptMaterial({scale=3,rim=[.10,.13,.2],emis=[1.9,.42,.045],bump=.7}={}){
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:1,envMapIntensity:1})
  m.userData.u={uFlash:{value:0},uEmis:{value:new T.Color(...emis)},uRim:{value:new T.Color(...rim)},uDis:{value:0},uDetail:{value:detailTex()},uScale:{value:scale},uBump:{value:bump}}
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,m.userData.u)
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 mat;varying vec4 vMat;varying vec3 vRP;varying vec3 vRN;varying mat3 vNM;').replace('#include <begin_vertex>','#include <begin_vertex>\nvMat=mat;vRP=position;vRN=normal;vNM=normalMatrix;')
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec4 vMat;varying vec3 vRP;varying vec3 vRN;varying mat3 vNM;uniform float uFlash,uDis,uScale,uBump;uniform vec3 uEmis,uRim;uniform sampler2D uDetail;vec3 dT;')
    .replace('#include <color_fragment>',`vec3 tw=pow(abs(normalize(vRN)),vec3(4.));tw/=dot(tw,vec3(1.));
      vec3 dx=texture2D(uDetail,vRP.zy*uScale).xyz,dy=texture2D(uDetail,vRP.xz*uScale).xyz,dz=texture2D(uDetail,vRP.xy*uScale).xyz;
      dT=dx*tw.x+dy*tw.y+dz*tw.z; vec3 vc=vColor.rgb*vColor.rgb; diffuseColor.rgb*=vc*(.35+1.3*dT.z)*(.75+.5*texture2D(uDetail,vRP.xz*uScale*3.1+vRP.y*uScale*2.3).z);
      if(uDis>0.){float dd=dT.z*1.1-uDis*1.05;if(dd<0.)discard;}`)
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(vMat.x+(dT.z-.5)*.3,.26,1.);').replace('#include <metalnessmap_fragment>','float metalnessFactor=vMat.y;')
    .replace('#include <normal_fragment_maps>',`{vec2 a=dx.xy*2.-1.,b2=dy.xy*2.-1.,c2=dz.xy*2.-1.;vec3 o=vec3(0.,a.y,a.x)*tw.x+vec3(b2.x,0.,b2.y)*tw.y+vec3(c2.x,c2.y,0.)*tw.z;normal=normalize(normal-normalize(vNM*o+1e-5)*length(o)*uBump*(gl_FrontFacing?1.:-1.));}`)
    .replace('#include <emissivemap_fragment>',`float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);totalEmissiveRadiance+=uEmis*smoothstep(.25,.95,vMat.w)*(.65+.7*dT.z)+uRim*fr*vMat.z+vec3(1.,.82,.6)*uFlash*(.05+fr*.8);
      if(uDis>0.)totalEmissiveRadiance+=vec3(5.,1.4,.2)*(1.-smoothstep(0.,.12,dT.z*1.1-uDis*1.05));`)
    .replace('#include <opaque_fragment>','#include <opaque_fragment>\n'+CAP)
    .replace('#include <aomap_fragment>','float ao=vMat.z;reflectedLight.indirectDiffuse*=ao;reflectedLight.indirectSpecular*=ao;reflectedLight.directDiffuse*=mix(1.,ao,.6);reflectedLight.directSpecular*=mix(1.,ao,.7);')
  }
  return m
}
// rigs: [joint, parent, x,y,z, part?, mirror?]
export const RIGS={
 knight:[['root',0,0,0,0],['hips','root',0,.98,0,'pelvis'],['chest','hips',0,.07,0,'chest'],['head','chest',0,.45,.012,'head'],
  ['uL','chest',.225,.35,-.005,'uarmL',1],['fL','uL',0,-.29,0,'farmL',1],['uR','chest',-.225,.35,-.005,'uarmL'],['fR','uR',0,-.29,0,'farmL'],
  ['tL','hips',.098,-.03,0,'thighL',1],['sL','tL',0,-.425,0,'shinL',1],['tR','hips',-.098,-.03,0,'thighL'],['sR','tR',0,-.425,0,'shinL'],['hR','fR',0,-.345,.012],['hL','fL',0,-.35,.012]],
 husk:[['root',0,0,0,0],['hips','root',0,.9,0],['chest','hips',0,.0,0,'torso'],['head','chest',0,.45,.02,'head'],
  ['uL','chest',.19,.4,-.02,'uarmL',1],['fL','uL',0,-.28,0,'farmL',1],['uR','chest',-.19,.4,-.02,'uarmL'],['fR','uR',0,-.28,0,'farmL'],
  ['tL','hips',.085,-.03,0,'thighL',1],['sL','tL',0,-.41,0,'shinL',1],['tR','hips',-.085,-.03,0,'thighL'],['sR','tR',0,-.41,0,'shinL']],
 boss:[['root',0,0,0,0],['hips','root',0,1.68,0,'pelvis'],['chest','hips',0,.2,0,'chest'],['head','chest',0,1.42,.36,'head'],
  ['uL','chest',1.12,1.02,-.02,'uarmL',1],['fL','uL',0,-.9,0,'farmL',1],['uR','chest',-1.12,1.02,-.02,'uarmL'],['fR','uR',0,-.9,0,'farmL'],
  ['tL','hips',.46,-.12,0,'thighL',1],['sL','tL',0,-.7,.02,'shinL',1],['tR','hips',-.46,-.12,0,'thighL'],['sR','tR',0,-.7,.02,'shinL'],['hR','fR',0,-1.2,.06],['hL','fL',0,-1.2,.06]]}
export function buildRig(kind,parts,mat,shadow=true){
  const J={},meshes=[]
  for(const [n,p,x,y,z,part,mir] of RIGS[kind]){
    const o=new T.Group();o.position.set(x,y,z);o.rotation.order='YXZ';o.userData.rest=[x,y,z];J[n]=o;if(p)J[p].add(o)
    if(part){const g=parts[part]||parts[part.replace(/L$/,'')],m=new T.Mesh(g,mat);if(mir)m.scale.x=-1;m.castShadow=shadow;m.receiveShadow=true;o.add(m);meshes.push(m)}
  }
  return{J,root:J.root,meshes,mat}
}
