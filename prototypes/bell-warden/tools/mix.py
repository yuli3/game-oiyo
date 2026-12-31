# python3 mix.py log.json seconds out.wav: rebuilds the game's sound from the recorded cue log
import json,sys,subprocess,numpy as np
from scipy.io import wavfile
SR=48000;A=str(__import__('pathlib').Path(__file__).parent.parent/'assets/sfx')+'/'
def load(k):
    r=subprocess.run(['ffmpeg','-v','error','-i',A+k+'.mp3','-f','f32le','-ac','2','-ar',str(SR),'-'],capture_output=True).stdout
    return np.frombuffer(r,np.float32).reshape(-1,2)
d=json.load(open(sys.argv[1]));L=d['log'];S=float(sys.argv[2]);n=int(S*SR);o=np.zeros((n,2),np.float32);C={};last={};rng=np.random.default_rng(3)
def add(x,t,v):
    i=int(t*SR);m=min(len(x),n-i)
    if m>0:o[i:i+m]+=x[:m]*v
for t,k,v,r in L:
    if t-last.get(k,-1)<.035 or v<=0:continue
    last[k]=t;C.setdefault(k,load(k));x=C[k];r*=rng.uniform(.95,1.05);p=np.arange(0,len(x)-1,r);j=p.astype(int);f=(p-j)[:,None].astype(np.float32);add(x[j]*(1-f)+x[j+1]*f,t,v)
def bed(k,v):
    x=load(k);reps=int(np.ceil(n/len(x)));return np.tile(x,(reps,1))[:n]*v
T=np.arange(n)/SR;fade=np.minimum(1,T/1.5)[:,None]
o+=bed('amb',.5)*fade+bed('fire',.16)*fade
gate=next(t for t,k,v,r in L if k=='roar' and v==.7)-1.6;won=next(t for t,k,v,r in L if k=='boom' and v==1)
env=np.where(T<gate,0,1-np.exp(-(T-gate)/1.2))*np.where(T<won,1,np.exp(-(T-won)/.8))
w=load('war');i=int(gate*SR);b=np.zeros_like(o);q=np.tile(w,(int(np.ceil((n-i)/len(w))),1))[:n-i];b[i:]=q;o+=b*(env*.42)[:,None].astype(np.float32)
o*=np.minimum(1,(S-T)/1.2)[:,None].astype(np.float32)
print('gate',gate,'won',won,'peak',abs(o).max());wavfile.write(sys.argv[3],SR,o.astype(np.float32))
