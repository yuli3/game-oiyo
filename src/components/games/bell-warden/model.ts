// Sculpted parts, the one lit material they share, and the skeletons they hang on.
import * as T from 'three';
export type Parts = Record<string, T.BufferGeometry>;
interface PartHead { name: string; nv: number; ni: number; i32: boolean; lo: [number, number, number]; s: number; o: number }
export function unpack(buf: ArrayBuffer): Parts {
  const n=new DataView(buf).getUint32(0,true), h=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n))), b=4+n, out:Parts={}
  for(const p of h as PartHead[]){
    let o=b+p.o; const g=new T.BufferGeometry(), A=(C:Uint16ArrayConstructor|Int8ArrayConstructor|Uint8ArrayConstructor,k:string,norm:boolean)=>{const a=new T.BufferAttribute(new C(buf,o,p.nv*4),4,norm);o+=p.nv*4*C.BYTES_PER_ELEMENT;g.setAttribute(k,a);return a.array as ArrayLike<number>}
    const q=A(Uint16Array,'position',true),m=A(Int8Array,'normal',true);A(Uint8Array,'color',true);A(Uint8Array,'mat',true)
    g.setIndex(new T.BufferAttribute(p.i32?new Uint32Array(buf,o,p.ni):new Uint16Array(buf,o,p.ni),1))
    // dequantise into floats once: keeps bounds, shadows and raycasts simple
    const f=new Float32Array(p.nv*3)
    for(let i=0;i<p.nv;i++)for(let k=0;k<3;k++)f[i*3+k]=q[i*4+k]!/65535*p.s+p.lo[k as 0|1|2]
    g.setAttribute('position',new T.BufferAttribute(f,3))
    const nn=new Float32Array(p.nv*3);for(let i=0;i<p.nv;i++)for(let k=0;k<3;k++)nn[i*3+k]=m[i*4+k]!/127
    g.setAttribute('normal',new T.BufferAttribute(nn,3))
    g.computeBoundingSphere();out[p.name]=g
  }
  return out
}
// a one-pixel highlight on wet iron can be hundreds of times brighter than the room; bloom then lights the whole screen for one frame
export const CAP='gl_FragColor.rgb=clamp(gl_FragColor.rgb,vec3(0.),vec3(3.));'
export const capped=<M extends T.Material>(m:M):M=>{const o=m.onBeforeCompile;m.onBeforeCompile=(s,r)=>{o?.call(m,s,r);s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','#include <opaque_fragment>\n'+CAP)};return m}
let detail: T.DataTexture | undefined;
function detailTex(): T.DataTexture {
  if (detail) return detail;
  const S = 256, d = new Uint8Array(S * S * 4), H = new Float32Array(S * S);
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const grids = [8, 16, 32, 64, 128].map((n) => ({ n, v: Float32Array.from({ length: n * n }, rnd) }));
  for (let y = 0; y < S; y += 1) for (let x = 0; x < S; x += 1) {
    let amp = 0.5, h = 0;
    for (const { n, v } of grids) {
      const X = (x / S) * n, Y = (y / S) * n, i = X | 0, j = Y | 0;
      let a = X - i, b = Y - j;
      a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
      const at = (p: number, q: number) => v[(q % n) * n + (p % n)]!;
      h += amp * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b);
      amp *= 0.62;
    }
    H[y * S + x] = h;
  }
  const h = (x: number, y: number) => H[((y + S) % S) * S + ((x + S) % S)]!;
  for (let y = 0; y < S; y += 1) for (let x = 0; x < S; x += 1) d.set([128 + (h(x - 1, y) - h(x + 1, y)) * 300, 128 + (h(x, y - 1) - h(x, y + 1)) * 300, Math.min(255, h(x, y) * 200), 255], (y * S + x) * 4);
  detail = new T.DataTexture(d, S, S);
  detail.wrapS = detail.wrapT = T.RepeatWrapping; detail.magFilter = T.LinearFilter; detail.minFilter = T.LinearMipmapLinearFilter;
  detail.generateMipmaps = true; detail.anisotropy = 4; detail.needsUpdate = true;
  return detail;
}
// one PBR material: vertex colour, roughness/metal/ao/emissive from the sculpt, triplanar micro detail, hit flash, rim, dissolve
type V3 = [number, number, number];
export interface SculptUniforms { uFlash: { value: number }; uEmis: { value: T.Color }; uRim: { value: T.Color }; uDis: { value: number }; uDetail: { value: T.Texture }; uScale: { value: number }; uBump: { value: number }; uTint: { value: T.Color }; uFin: { value: T.Vector4 }; uGlow: { value: T.Color }; uWash: { value: T.Vector4 } }
export type SculptMaterial = T.MeshStandardMaterial & { userData: { u: SculptUniforms } };
/** uWash recolours everything (last number = how much). uTint/uFin colour only the parts marked as blade: uFin = how much, roughness, metal, glowing cracks */
export function sculptMaterial({ scale = 3, rim = [0.1, 0.13, 0.2] as V3, emis = [1.9, 0.42, 0.045] as V3, bump = 0.7 } = {}): SculptMaterial {
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:1,envMapIntensity:1}) as SculptMaterial;
  m.userData.u={uFlash:{value:0},uEmis:{value:new T.Color(...emis)},uRim:{value:new T.Color(...rim)},uDis:{value:0},uDetail:{value:detailTex()},uScale:{value:scale},uBump:{value:bump},uTint:{value:new T.Color(1,1,1)},uFin:{value:new T.Vector4(0,.4,1,0)},uGlow:{value:new T.Color(0,0,0)},uWash:{value:new T.Vector4(1,1,1,0)}}
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,m.userData.u)
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 mat;varying vec4 vMat;varying vec3 vRP;varying vec3 vRN;varying mat3 vNM;').replace('#include <begin_vertex>','#include <begin_vertex>\nvMat=mat;vRP=position;vRN=normal;vNM=normalMatrix;')
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec4 vMat;varying vec3 vRP;varying vec3 vRN;varying mat3 vNM;uniform float uFlash,uDis,uScale,uBump;uniform vec3 uEmis,uRim,uTint,uGlow;uniform vec4 uFin,uWash;float fin;uniform sampler2D uDetail;vec3 dT;')
    .replace('#include <color_fragment>',`vec3 tw=pow(abs(normalize(vRN)),vec3(4.));tw/=dot(tw,vec3(1.));
      vec3 dx=texture2D(uDetail,vRP.zy*uScale).xyz,dy=texture2D(uDetail,vRP.xz*uScale).xyz,dz=texture2D(uDetail,vRP.xy*uScale).xyz;
      dT=dx*tw.x+dy*tw.y+dz*tw.z; fin=(1.-vColor.a)*uFin.x; vec3 vc=vColor.rgb*vColor.rgb; vc=mix(vc,uWash.rgb*(.12+dot(vc,vec3(.45,.4,.15)))*1.1,uWash.a); vc=mix(vc,uTint*(.25+dot(vc,vec3(.33))*1.5),fin); diffuseColor.rgb*=vc*(.35+1.3*dT.z)*(.75+.5*texture2D(uDetail,vRP.xz*uScale*3.1+vRP.y*uScale*2.3).z);
      if(uDis>0.){float dd=dT.z*1.1-uDis*1.05;if(dd<0.)discard;}`)
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(mix(vMat.x,uFin.y,fin*.8)+(dT.z-.5)*.3,.26,1.);').replace('#include <metalnessmap_fragment>','float metalnessFactor=mix(vMat.y,uFin.z*vMat.y,fin);')
    .replace('#include <normal_fragment_maps>',`{vec2 a=dx.xy*2.-1.,b2=dy.xy*2.-1.,c2=dz.xy*2.-1.;vec3 o=vec3(0.,a.y,a.x)*tw.x+vec3(b2.x,0.,b2.y)*tw.y+vec3(c2.x,c2.y,0.)*tw.z;normal=normalize(normal-normalize(vNM*o+1e-5)*length(o)*uBump*(gl_FrontFacing?1.:-1.));}`)
    .replace('#include <emissivemap_fragment>',`float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);totalEmissiveRadiance+=uEmis*smoothstep(.25,.95,vMat.w)*(.65+.7*dT.z)+uRim*fr*vMat.z+(1.-vColor.a)*uGlow*(fr*1.6+.05)+fin*uFin.w*uEmis*smoothstep(.055,.0,abs(dT.z-.52))*1.3+vec3(1.,.82,.6)*uFlash*(.05+fr*.8);
      if(uDis>0.)totalEmissiveRadiance+=vec3(5.,1.4,.2)*(1.-smoothstep(0.,.12,dT.z*1.1-uDis*1.05));`)
    .replace('#include <opaque_fragment>','#include <opaque_fragment>\n'+CAP)
    .replace('#include <aomap_fragment>','float ao=vMat.z;reflectedLight.indirectDiffuse*=ao;reflectedLight.indirectSpecular*=ao;reflectedLight.directDiffuse*=mix(1.,ao,.6);reflectedLight.directSpecular*=mix(1.,ao,.7);')
  }
  return m
}
/** joint, parent, x, y, z, part, mirrored */
type Joint = [string, string | 0, number, number, number, string?, 1?];
const limbs = (a: Joint[]): Joint[] => a;
const KNIGHT: Joint[] = limbs([['root', 0, 0, 0, 0], ['hips', 'root', 0, 0.98, 0, 'pelvis'], ['chest', 'hips', 0, 0.07, 0, 'chest'], ['head', 'chest', 0, 0.45, 0.012, 'head'],
  ['uL', 'chest', 0.225, 0.35, -0.005, 'uarmL', 1], ['fL', 'uL', 0, -0.29, 0, 'farmL', 1], ['uR', 'chest', -0.225, 0.35, -0.005, 'uarmL'], ['fR', 'uR', 0, -0.29, 0, 'farmL'],
  ['tL', 'hips', 0.098, -0.03, 0, 'thighL', 1], ['sL', 'tL', 0, -0.425, 0, 'shinL', 1], ['tR', 'hips', -0.098, -0.03, 0, 'thighL'], ['sR', 'tR', 0, -0.425, 0, 'shinL'], ['hR', 'fR', 0, -0.345, 0.012], ['hL', 'fL', 0, -0.35, 0.012]]);
export const RIGS = {
  knight: KNIGHT,
  unlit: KNIGHT.map((j): Joint => (j[0] === 'head' ? ['head', 'chest', 0, 0.45, 0.012, 'nhead'] : j)),
  husk: limbs([['root', 0, 0, 0, 0], ['hips', 'root', 0, 0.9, 0], ['chest', 'hips', 0, 0, 0, 'torso'], ['head', 'chest', 0, 0.45, 0.02, 'head'],
    ['uL', 'chest', 0.19, 0.4, -0.02, 'uarmL', 1], ['fL', 'uL', 0, -0.28, 0, 'farmL', 1], ['uR', 'chest', -0.19, 0.4, -0.02, 'uarmL'], ['fR', 'uR', 0, -0.28, 0, 'farmL'],
    ['tL', 'hips', 0.085, -0.03, 0, 'thighL', 1], ['sL', 'tL', 0, -0.41, 0, 'shinL', 1], ['tR', 'hips', -0.085, -0.03, 0, 'thighL'], ['sR', 'tR', 0, -0.41, 0, 'shinL'], ['hR', 'fR', 0, -0.3, 0.012], ['hL', 'fL', 0, -0.3, 0.012]]),
  warden: limbs([['root', 0, 0, 0, 0], ['hips', 'root', 0, 1.68, 0, 'pelvis'], ['chest', 'hips', 0, 0.2, 0, 'chest'], ['head', 'chest', 0, 1.42, 0.36, 'head'],
    ['uL', 'chest', 1.12, 1.02, -0.02, 'uarmL', 1], ['fL', 'uL', 0, -0.9, 0, 'farmL', 1], ['uR', 'chest', -1.12, 1.02, -0.02, 'uarmL'], ['fR', 'uR', 0, -0.9, 0, 'farmL'],
    ['tL', 'hips', 0.46, -0.12, 0, 'thighL', 1], ['sL', 'tL', 0, -0.7, 0.02, 'shinL', 1], ['tR', 'hips', -0.46, -0.12, 0, 'thighL'], ['sR', 'tR', 0, -0.7, 0.02, 'shinL'], ['hR', 'fR', 0, -1.2, 0.06], ['hL', 'fL', 0, -1.2, 0.06]]),
  saint: limbs([['root', 0, 0, 0, 0], ['hips', 'root', 0, 1.95, 0, 'gown'], ['chest', 'hips', 0, 0.05, 0, 'chest'], ['head', 'chest', 0, 0.88, 0.06, 'head'],
    ['uL', 'chest', 0.38, 0.62, -0.02, 'uarmL', 1], ['fL', 'uL', 0, -0.5, 0, 'farmL', 1], ['uR', 'chest', -0.38, 0.62, -0.02, 'uarmL'], ['fR', 'uR', 0, -0.5, 0, 'farmL'], ['hR', 'fR', 0, -0.8, 0.03], ['hL', 'fL', 0, -0.8, 0.03]]),
  hound: limbs([['root', 0, 0, 0, 0], ['hips', 'root', 0, 1.42, 0], ['chest', 'hips', 0, 0.08, 0.45, 'chest'], ['neck', 'chest', 0, 0.32, 0.72], ['head', 'neck', 0, 0.06, 0.16, 'head'], ['jaw', 'head', 0, -0.13, 0.2, 'jaw'],
    ['back', 'hips', 0, 0.02, -0.5, 'hips'], ['tail', 'back', 0, 0.12, -0.6, 'tail'],
    ['uL', 'chest', 0.32, -0.14, 0.32, 'fupL', 1], ['fL', 'uL', 0, -0.58, -0.05, 'floL', 1], ['uR', 'chest', -0.32, -0.14, 0.32, 'fupL'], ['fR', 'uR', 0, -0.58, -0.05, 'floL'],
    ['tL', 'back', 0.24, -0.1, -0.25, 'hupL', 1], ['sL', 'tL', 0, -0.46, 0.14, 'hloL', 1], ['tR', 'back', -0.24, -0.1, -0.25, 'hupL'], ['sR', 'tR', 0, -0.46, 0.14, 'hloL']]),
};
export type RigKind = keyof typeof RIGS;
export interface Rig { J: Record<string, T.Object3D>; root: T.Object3D; meshes: T.Mesh[]; mat: SculptMaterial }
export function buildRig(kind: RigKind, parts: Parts, mat: SculptMaterial, shadow = true): Rig {
  const J: Record<string, T.Object3D> = {}, meshes: T.Mesh[] = [];
  for (const [n, p, x, y, z, part, mir] of RIGS[kind]) {
    const o = new T.Group();
    o.position.set(x, y, z); o.rotation.order = 'YXZ'; o.userData.rest = [x, y, z]; J[n] = o;
    if (p) J[p]!.add(o);
    if (part) {
      const m = new T.Mesh(parts[part] ?? parts[part.replace(/L$/, '')], mat);
      if (mir) m.scale.x = -1;
      m.castShadow = shadow; m.receiveShadow = true; o.add(m); meshes.push(m);
    }
  }
  return { J, root: J.root!, meshes, mat };
}
