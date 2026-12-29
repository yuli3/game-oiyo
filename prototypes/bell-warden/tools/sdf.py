"""Small SDF sculpting kit: parts are sculpted as signed distance fields, meshed, decimated and painted per vertex."""
import numpy as np, fast_simplification
from scipy.ndimage import gaussian_filter, map_coordinates
from skimage.measure import marching_cubes
rngs={}
def noise(P,f,seed=0):
    k=seed
    if k not in rngs: rngs[k]=np.random.default_rng(seed+77).random((32,32,32),dtype=np.float32)
    q=np.stack([P[0]*f+seed*3.1,P[1]*f+seed*1.7,P[2]*f+seed*5.3])
    i=np.floor(q); t=q-i; t=t*t*(3-2*t)
    s=q.shape; return map_coordinates(rngs[k],(i+t).reshape(3,-1),order=1,mode='grid-wrap').reshape(s[1:])*2-1
def fbm(P,f,o=4,seed=0):
    r=0;a=.5
    for k in range(o): r=r+a*noise(P,f*2**k,seed+k); a*=.5
    return r
def L(*a): return np.sqrt(sum(x*x for x in a))
def rot(P,ax,deg):
    c,s=np.cos(np.radians(deg)),np.sin(np.radians(deg)); x,y,z=P
    # rotates the shape by deg about ax
    if ax=='x': return np.stack([x,c*y+s*z,-s*y+c*z])
    if ax=='y': return np.stack([c*x-s*z,y,s*x+c*z])
    return np.stack([c*x+s*y,-s*x+c*y,z])
def at(P,*c): return P-np.array(c,dtype=np.float32).reshape(3,1,1,1)
def ell(P,a,b,c):
    k0=L(P[0]/a,P[1]/b,P[2]/c); k1=L(P[0]/a**2,P[1]/b**2,P[2]/c**2)+1e-9
    return k0*(k0-1)/k1
def box(P,a,b,c,r=.01):
    q=[np.abs(P[0])-a+r,np.abs(P[1])-b+r,np.abs(P[2])-c+r]
    return L(*[np.maximum(v,0) for v in q])+np.minimum(np.maximum(np.maximum(q[0],q[1]),q[2]),0)-r
def cap(P,a,b,ra,rb=None):
    rb=ra if rb is None else rb
    a=np.array(a,dtype=np.float32);b=np.array(b,dtype=np.float32);d=b-a
    t=np.clip(((P[0]-a[0])*d[0]+(P[1]-a[1])*d[1]+(P[2]-a[2])*d[2])/(d@d),0,1)
    return L(P[0]-a[0]-t*d[0],P[1]-a[1]-t*d[1],P[2]-a[2]-t*d[2])-(ra+(rb-ra)*t)
def cyl(P,r,h,rd=.004):
    q0=L(P[0],P[2])-r+rd;q1=np.abs(P[1])-h+rd
    return np.minimum(np.maximum(q0,q1),0)+L(np.maximum(q0,0),np.maximum(q1,0))-rd
def torus(P,R,r): return L(L(P[0],P[2])-R,P[1])-r
def prof(P,ys,rs,sx=1.,sz=1.):
    """surface of revolution through (y,r) points, squashed in x/z"""
    r=np.interp(P[1],ys,rs); d=L(P[0]/sx,P[2]/sz)-r
    d=np.maximum(d*min(sx,sz),np.maximum(ys[0]-P[1],P[1]-ys[-1]))
    return d*.8
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*h-k*h*(1-h)
def smax(a,b,k): return -smin(-a,-b,k)
def shell(d,t): return np.abs(d+t)-t
class Part:
    def __init__(s,name,lo,hi,vox):
        s.name=name; s.lo=np.array(lo,dtype=np.float32); s.vox=vox
        n=[int((h-l)/vox)+2 for l,h in zip(lo,hi)]
        g=np.meshgrid(*[np.arange(k,dtype=np.float32)*vox+l for k,l in zip(n,lo)],indexing='ij')
        s.P=np.stack(g); s.d=np.full(n,9.,dtype=np.float32); s.m=np.zeros(n,dtype=np.uint8)
    def add(s,d,mat,k=0):
        w=d<s.d; s.m=np.where(w,mat,s.m); s.d=(smin(s.d,d,k) if k else np.minimum(s.d,d)).astype(np.float32); return s
    def cut(s,d,k=0,mat=None):
        w=(-d>s.d); s.d=(smax(s.d,-d,k) if k else np.maximum(s.d,-d)).astype(np.float32)
        if mat is not None: s.m=np.where(w,mat,s.m)
        return s
    def disp(s,n,mats=None):
        s.d=(s.d+(n if mats is None else np.where(np.isin(s.m,mats),n,0))).astype(np.float32); return s
    def mesh(s,tris,mats,seed=1):
        d=s.d; d[[0,-1]]=.5;d[:,[0,-1]]=.5;d[:,:,[0,-1]]=.5
        v,f,_,_=marching_cubes(d,0); 
        for a in (4,6,8,10):
            if len(f)>tris*1.1: v,f=fast_simplification.simplify(v.astype(np.float32),f.astype(np.int32),target_count=int(tris),agg=a)
        S=lambda a,c,o=1: map_coordinates(a,c.T,order=o,mode='nearest')
        ds=gaussian_filter(d,.8); G=np.stack(np.gradient(ds)); n=np.stack([S(G[i],v) for i in range(3)],1); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
        # winding outward
        fn=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])
        if (fn*n[f[:,0]]).sum()<0: f=f[:,::-1]
        ins=(d<0).astype(np.float32); ao=np.ones(len(v))
        for r in (2.,5.,11.):
            b=gaussian_filter(ins,r); ao*=1-np.clip(S(b,v+n*r*1.1)*1.5,0,.75)
        curv=S(gaussian_filter(d,2.2)-d,v)          # >0 on edges, <0 in creases
        cs=np.std(curv)+1e-6; curv=np.clip(curv/cs,-2.5,2.5)
        m=S(s.m.astype(np.float32),v-n*.6,0).astype(int)
        w=v*s.vox+s.lo; Q=w.T.reshape(3,-1,1,1).astype(np.float32)
        n1=fbm(Q,9/ s.scale,4,seed).ravel(); n2=fbm(Q,40/s.scale,3,seed+9).ravel()
        fin=np.zeros(len(v)); col=np.zeros((len(v),3)); rg=np.zeros(len(v)); mt=np.zeros(len(v)); em=np.zeros(len(v))
        for k,M in mats.items():
            i=m==k
            if not i.any(): continue
            c=np.array(M['c'],float)[None]*(1+.45*n1[i,None]+.35*n2[i,None])
            r=np.full(i.sum(),M['r'])+.18*n1[i]+.1*n2[i]; e=np.full(i.sum(),M.get('m',0.))
            t=np.clip((curv[i]+.35*n2[i]*2-M.get('eb',.7))/1.1,0,1)*M.get('ew',0)   # edge wear
            c=c*(1-t[:,None])+np.array(M.get('ec',M['c']))[None]*t[:,None]; r=r-.18*t
            g=np.clip((-curv[i]+n1[i]*2.2+.1)/1.6,0,1)*M.get('dw',.6)               # dirt / rust in creases
            c=c*(1-g[:,None])+np.array(M.get('dc',(.05,.04,.03)))[None]*g[:,None]; r=r*(1-g)+.92*g; e=e*(1-g*.85)
            col[i]=c; rg[i]=r; mt[i]=e; em[i]=M.get('e',0); fin[i]=M.get('fin',0)*(1-g*.6)
        return dict(fin=fin,name=s.name,v=w,n=n,f=f,c=np.clip(col,0,1),mat=np.clip(np.stack([rg,mt,ao**1.15,em],1),0,1))
    scale=1.
def pack(path,parts):
    """[u32 header length][json][buffers]"""
    import json
    hdr=[];buf=b''
    for p in parts:
        lo=p['v'].min(0);hi=p['v'].max(0);sz=(hi-lo).max()
        P=np.round((p['v']-lo)/sz*65535).astype('<u2'); N=np.round(p['n']*127).astype('i1')
        C=np.round(np.sqrt(p['c'])*255).astype('u1'); M=np.round(p['mat']*255).astype('u1')
        P4=np.zeros((len(P),4),'<u2');P4[:,:3]=P; N4=np.zeros((len(P),4),'i1');N4[:,:3]=N; C4=np.full((len(P),4),255,'u1');C4[:,:3]=C; C4[:,3]=255-np.round(np.clip(p['fin'],0,1)*255).astype('u1')
        F=p['f'].astype('<u2' if len(P)<65536 else '<u4').ravel(); fb=F.tobytes(); fb+=b'\0'*(-len(fb)%4)
        hdr.append(dict(name=p['name'],nv=len(P),ni=len(F),i32=len(P)>=65536,lo=lo.tolist(),s=float(sz),o=len(buf)))
        buf+=P4.tobytes()+N4.tobytes()+C4.tobytes()+M.tobytes()+fb
    h=json.dumps(hdr).encode(); h+=b' '*(-len(h)%4)
    open(path,'wb').write(len(h).to_bytes(4,'little')+h+buf); print(path,sum(len(p['f']) for p in parts),'tris',len(buf)//1024,'KB')
