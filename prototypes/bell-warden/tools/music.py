import numpy as np,subprocess
sr=32000;r=np.random.default_rng(3)
def lp(x,k): 
    n=len(x);f=np.fft.rfft(x);w=np.fft.rfftfreq(n,1/sr);return np.fft.irfft(f/(1+(w/k)**4),n)
def bp(x,a,b): n=len(x);f=np.fft.rfft(x);w=np.fft.rfftfreq(n,1/sr);return np.fft.irfft(f/(1+(w/b)**4)*(w**2/(w**2+a*a)),n)
def rev(x,l=2.6,m=.35): 
    n=int(l*sr);ir=r.normal(size=n)*np.exp(-np.arange(n)/sr*2.6);ir=bp(ir,120,3200);ir/=np.sqrt((ir**2).sum());N=len(x)
    y=np.fft.irfft(np.fft.rfft(x)*np.fft.rfft(ir,N),N);return x*(1-m)+y*m*1.3    # circular: loops cleanly
def drone(L,notes,am=1):
    t=np.arange(int(L*sr))/sr;x=0*t
    for f,a in notes:
        f=round(f*L)/L
        for d in(-1,0,1):
            g=f+d/L;ph=2*np.pi*g*t+r.uniform(0,6.28)
            for h in range(1,7): x+=a*np.sin(h*ph)/h**1.7*(.6+.4*np.sin(2*np.pi*t*(1+h%3)/L+h))
    return x
def drum(f0,f1,L,noise): 
    t=np.arange(int(L*sr))/sr;f=f1+(f0-f1)*np.exp(-t*22);return np.sin(2*np.pi*np.cumsum(f)/sr)*np.exp(-t*5.5)+noise*lp(r.normal(size=len(t)),2400)*np.exp(-t*38)*3
def put(b,s,at,g):
    i=int(at*sr);idx=(i+np.arange(len(s)))%len(b);np.add.at(b,idx,s*g)
def save(x,n,I): 
    x=x/np.abs(x).max()*.85;subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(sr),'-ac','1','-i','-','-af',f'loudnorm=I={I}:TP=-2','-ar','32000','-b:a','64k',f'../assets/sfx/{n}.mp3'],input=x.astype('<f4').tobytes())
A=55*2**(-2/12)
L=24.;x=drone(L,[(A/1,.8),(A*1.5,.35),(A*2,.2),(A*2*2**(1/12),.09)]);x=lp(x,700)
n=len(x);w=bp(r.normal(size=n),180,900)*(1+.8*np.sin(2*np.pi*np.arange(n)/n*3))*.5;save(rev(x+w*2.2,3,.5),'amb',-27)
bpm=92;b=60/bpm;L=b*32;x=lp(drone(L,[(A,.8),(A*2**(1/12)*2,.12),(A*1.5,.3)]),900)*.35
for bar in range(8):
    o=bar*4*b
    for at,g in((0,1),(1.5,.6),(2,.85),(3,.5),(3.5,.7)): put(x,drum(150,46,1.1,.5),o+at*b,g*3.2)
    for k in range(16):
        if k%4!=0 and (k*7+bar*3)%5<3: put(x,drum(320,120,.35,.9),o+k*b/4,.55+.3*((k*3)%4==1))
    nt=[A*4,A*4*2**(1/12),A*4*2**(-2/12),A*4*2**(-4/12)][bar//2]                  # low string stabs, two bars each
    t=np.arange(int(b*8*sr if bar%2==0 else 1))/sr
    if bar%2==0:
        s=sum(np.sin(2*np.pi*nt*(1+d)*h*t)/h for h in range(1,9) for d in(-.004,0,.005));s=lp(s,1400)*(1-np.exp(-t*2.5))*np.exp(-t*.35)*(1+.25*np.sin(2*np.pi*5.2*t));put(x,s,o,.42)
        s2=sum(np.sin(2*np.pi*nt/2*1.5*(1+d)*h*t)/h for h in range(1,7) for d in(-.003,.004));put(x,lp(s2,900)*(1-np.exp(-t*2))*np.exp(-t*.35),o,.4)
save(rev(x,2.4,.3),'war',-20)
