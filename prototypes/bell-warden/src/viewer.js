import * as T from 'three'
import {unpack,sculptMaterial,buildRig} from './model.js'
const q=new URLSearchParams(location.search)
const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(innerWidth,innerHeight);document.body.append(r.domElement);r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.25;r.shadowMap.enabled=true
const s=new T.Scene();s.background=new T.Color(.035,.037,.045);const c=new T.PerspectiveCamera(28,innerWidth/innerHeight,.1,100)
const f=new T.Mesh(new T.PlaneGeometry(40,40),new T.MeshStandardMaterial({color:0x26262a,roughness:.9}));f.rotation.x=-Math.PI/2;f.receiveShadow=true;s.add(f)
s.add(new T.HemisphereLight(0x6a7ca0,0x201810,1.2));const k=new T.SpotLight(0xffb070,500,40,.6,.6);k.position.set(4,7,6);k.castShadow=true;s.add(k);const b=new T.DirectionalLight(0x6f8fd0,2);b.position.set(-5,6,-6);s.add(b)
const L=async n=>unpack(await(await fetch('/assets/'+n+'.bin')).arrayBuffer())
const [kn,hu,bo,ro]=await Promise.all(['knight','husk','boss','room'].map(L))
const add=(kind,p,x,sc,ry=0)=>{const R=buildRig(kind,p,sculptMaterial({scale:sc*.6}));R.root.position.x=x;R.root.rotation.y=ry;s.add(R.root);return R}
const w=q.get('w')||'all',ry=+(q.get('ry')||.5)
if(w=='knight'||w=='all'){const K=add('knight',kn,w=='all'?-3.6:0,3,ry);const m=new T.Mesh(kn.sword,K.mat);m.rotation.x=1.4;K.J.hR.add(m);K.J.uR.rotation.set(-.3,0,-.25);K.J.fR.rotation.x=-.6;K.J.uL.rotation.set(-.6,0,.3);K.J.fL.rotation.x=-.9;const l=new T.Mesh(kn.lantern,K.mat);l.rotation.x=1.5;K.J.hL.add(l)}
if(w=='husk'||w=='all'){const H=add('husk',hu,w=='all'?-2.2:0,4,ry);H.J.uL.rotation.set(-1,0,.3);H.J.uR.rotation.set(-.4,0,-.3)}
if(w=='boss'||w=='all'){const B=add('boss',bo,w=='all'?.8:0,1,ry);const m=new T.Mesh(bo.hammer,B.mat);m.rotation.x=1.5;B.J.hR.add(m);B.J.uR.rotation.set(-.3,0,-.35);B.J.uL.rotation.set(-.2,0,.35);B.J.fR.rotation.x=B.J.fL.rotation.x=-.5}
if(w=='room'||w=='all'){let x=w=='all'?3.2:-8;for(const n of['pillar','brazier','rubble0','rubble1','rubble2','wall1','wall0','wall2','gate','bell']){const m=new T.Mesh(ro[n],sculptMaterial({scale:1}));m.position.set(x,0,w=='all'?-1:0);m.castShadow=m.receiveShadow=true;s.add(m);x+=n>'s'||n=='gate'?3.5:w=='all'?.9:1.1}}
const H={knight:[.95,4.6],husk:[.85,4.4],boss:[2.1,11.5],room:[2,34],all:[1.8,14]}[w],el=+(q.get('el')||.15);c.position.set(0,H[0]+Math.sin(el)*H[1],Math.cos(el)*H[1]);c.lookAt(0,H[0],0)
r.render(s,c);window.done=1
