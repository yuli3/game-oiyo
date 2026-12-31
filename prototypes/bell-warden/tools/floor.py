import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G, distance_transform_edt as D
S=1024;r=np.random.default_rng(4)
def fb(o0,o1,a=.55):
    h=np.zeros((S,S));w=1
    for k in range(o0,o1):
        n=2**k; g=r.random((n,n)); yy,xx=np.mgrid[0:S,0:S]*n/S; i=yy.astype(int);j=xx.astype(int);u=yy-i;v=xx-j;u=u*u*(3-2*u);v=v*v*(3-2*v)
        h+=w*((g[i%n,j%n]*(1-v)+g[i%n,(j+1)%n]*v)*(1-u)+(g[(i+1)%n,j%n]*(1-v)+g[(i+1)%n,(j+1)%n]*v)*u);w*=a
    return (h-h.mean())/h.std()
# irregular flagstones on a wrapped 5x5 split grid
lab=np.zeros((S,S),int);k=1;N=5;c=S//N+1
wx=(fb(2,5)*5).astype(int);wy=(fb(2,5)*5).astype(int)
for i in range(N):
    off=int(r.integers(0,c))
    for j in range(N):
        y0,x0=i*S//N,(j*S//N+off); h=(i+1)*S//N-y0; w=(j+1)*S//N-j*S//N
        cut=int(w*r.uniform(.35,.65)) if r.random()<.45 else 0; cy=int(h*r.uniform(.4,.6)) if r.random()<.3 else 0
        for a in range(h):
            xs=(x0+np.arange(w))%S; lab[y0+a,xs]=k+(np.arange(w)>cut if cut else 0)+(2 if cy and a>cy else 0)
        k+=4
yy,xx=np.mgrid[0:S,0:S]; lab=lab[(yy+wy)%S,(xx+wx)%S]
e=(lab!=np.roll(lab,1,0))|(lab!=np.roll(lab,1,1)); T=np.tile(~e,(3,3)); d=D(T)[S:2*S,S:2*S]
edge=np.clip(d/np.maximum(5,9+3*fb(3,6)),0,1); f1=fb(3,9,.6); f2=fb(5,10,.7); 
rv=np.abs(fb(2,7,.6)); crackm=(np.clip(1-rv/.035,0,1))*(fb(1,3)>.55)
tone=r.uniform(-1,1,k+8)[lab]; tilt=r.uniform(-1,1,(k+8,2)); hgt=edge**.6*1.0+.16*f1*edge+.05*f2+tone*.12-crackm*.5
h=hgt*9; gx=np.roll(h,-1,1)-np.roll(h,1,1);gy=np.roll(h,-1,0)-np.roll(h,1,0)
n=np.stack([-gx*.55,gy*.55,np.ones_like(h)*1.0],-1);n/=np.linalg.norm(n,axis=-1,keepdims=True)
Image.fromarray(((n*.5+.5)*255).astype('u1')).save('../assets/floor_n.jpg',quality=88)
base=np.array([.36,.35,.355])[None,None]*(1+.16*tone+.1*f1+.07*f2)[...,None]
moss=np.clip((1-edge)*1.3+.25*fb(2,7)-.5,0,1)[...,None]; dirt=np.clip(.45*fb(2,8)-.1,0,1)[...,None]
col=base*(1-dirt*.45)+np.array([.2,.15,.11])*dirt*.45; col=col*(1-moss*.75)+np.array([.13,.15,.085])*moss*.75; col*=(.35+.65*edge**.7)[...,None]*(1-.6*crackm)[...,None]
Image.fromarray((np.clip(col,0,1)*255).astype('u1')).save('../assets/floor_c.jpg',quality=86)
wet=np.clip(.9*fb(1,6)-.35,0,1); ro=np.clip(.86-.1*f2*.5-.52*wet+.1*(1-edge),.16,1)
Image.fromarray((np.stack([np.clip(.3+.7*edge,0,1),ro,np.zeros_like(ro)],-1)*255).astype('u1')).save('../assets/floor_r.jpg',quality=84)
