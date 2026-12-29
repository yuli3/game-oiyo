import sys,numpy as np
from concurrent.futures import ProcessPoolExecutor
from sdf import *
IRON,CLOTH,LEA,BRASS,EMBER,STONE,BRONZE,RUST,ASH,BONE,MOSS,GLASS,STEEL=range(1,14)
M={IRON:dict(c=(.045,.047,.055),r=.42,m=.95,ew=.85,ec=(.38,.36,.34),eb=.75,dw=.75,dc=(.05,.028,.018)),
 STEEL:dict(c=(.3,.31,.33),r=.3,m=1,ew=.9,ec=(.72,.72,.7),eb=.6,dw=.6,dc=(.07,.045,.03)),
 CLOTH:dict(c=(.105,.012,.012),r=.95,ew=.35,ec=(.2,.05,.035),dw=.8,dc=(.018,.006,.006)),
 LEA:dict(c=(.05,.028,.016),r=.7,ew=.5,ec=(.14,.085,.05),dw=.7,dc=(.015,.009,.006)),
 BRASS:dict(c=(.36,.2,.06),r=.38,m=1,ew=.8,ec=(.85,.6,.28),eb=.6,dw=.85,dc=(.035,.025,.014)),
 EMBER:dict(c=(.22,.05,.012),r=.6,e=1),GLASS:dict(c=(.4,.2,.06),r=.2,e=.8),
 STONE:dict(c=(.105,.104,.108),r=.92,ew=.6,ec=(.3,.29,.275),eb=.55,dw=1.1,dc=(.035,.034,.03)),
 BRONZE:dict(c=(.17,.115,.055),r=.46,m=.9,ew=.75,ec=(.62,.43,.2),eb=.7,dw=.95,dc=(.045,.105,.085)),
 RUST:dict(c=(.12,.055,.03),r=.8,m=.45,ew=.6,ec=(.3,.24,.2),eb=.9,dw=.9,dc=(.05,.018,.008)),
 ASH:dict(c=(.075,.07,.068),r=.95,ew=.5,ec=(.24,.22,.2),dw=.8,dc=(.012,.01,.01)),
 BONE:dict(c=(.33,.28,.2),r=.75,ew=.4,ec=(.5,.45,.34),dw=.9,dc=(.045,.03,.02)),
 MOSS:dict(c=(.04,.06,.02),r=1.)}
def rivets(p,pts,r=.008,mat=BRASS):
    for x,y,z in pts: p.add(ell(at(p.P,x,y,z),r,r,r),mat)
def mx(P): return np.stack([np.abs(P[0]),P[1],P[2]])
V=.0062
# ───────── knight (1.85 m). y up, z forward. every part is built around its joint
def k_pelvis():
    p=Part('pelvis',(-.28,-.36,-.24),(.28,.16,.24),V);P=p.P
    p.add(ell(at(P,0,-.02,0),.16,.13,.125),LEA)
    p.add(prof(at(P,0,.045,0),[-.03,.03],[.168,.165],1,.8),LEA).add(box(at(P,0,.045,.132),.034,.03,.012,.006),BRASS)
    for i in range(3):                                      # skirt plates
        y=-.03-.055*i; s=1+.12*i
        ring=np.abs(L(P[0]/(.178*s),P[2]/(.15*s))-1)*.15-.0065
        gap=np.abs(P[0])-.028
        p.add(smax(smax(ring+(P[1]-y)*.0,np.abs(P[1]-y+.012*np.cos(P[0]*18))-.034,.006),-gap*.0-9,.001),IRON)
    a=np.arctan2(P[0],P[2]); fr=.02*np.sin(a*23)+.014*np.sin(a*41+1)
    cl=np.abs(L(P[0]/(.15-P[1]*.12),P[2]/(.125-P[1]*.14))-1+.05*np.sin(a*11))*.13-.0055
    p.add(smax(smax(cl,P[1]+.04,.004),-(P[1]+.31+fr*1.6),.004),CLOTH)
    rivets(p,[(np.sin(t)*.185,-.03,np.cos(t)*.158) for t in np.arange(0,6.28,.52)],.007)
    return p.mesh(9000,M,3)
def k_chest():
    p=Part('chest',(-.31,-.06,-.26),(.31,.52,.26),V);P=p.P
    br=ell(at(P,0,.24,.012),.195,.24,.155); ridge=np.abs(P[0])*.35
    br=smax(br+np.where(P[2]>0,np.minimum(ridge,.03)*.55,0),-(P[1]-.02),.02); br=smax(br,P[1]-.43,.03)
    p.add(br,IRON)
    for i in range(3): p.add(smax(np.abs(ell(at(P,0,.06+.045*i,.01),.182-.004*i,.09,.142))-.006,np.abs(P[1]-.035-.04*i)-.021,.006),IRON)
    w=np.abs(P[1]-.24-.11*np.cos(P[0]*9))-.007                           # chased line on the breastplate
    p.cut(smax(np.abs(br)-.006,w,.002),mat=BRASS)
    p.cut(smax(np.abs(br)-.0045,np.abs(np.abs(P[0])-.1+P[1]*.06)-.0028,.002))
    p.add(np.maximum(prof(P,[.36,.4,.47],[.13,.098,.09],1.05,1),-(prof(P,[.3,.6],[.08,.078]))),IRON)    # gorget
    st=smax(np.abs(ell(at(P,0,.24,.0),.202,.25,.168))-.008,np.abs(P[0]*.72+P[1]*.7-.18)-.022,.004); p.add(st,LEA)
    p.add(box(rot(at(P,.055,.2,.172),'z',45),.026,.022,.009,.004),BRASS)
    # ragged hood collar lying over the shoulders
    a=np.arctan2(P[0],P[2]); col=np.abs(ell(at(P,0,.33,-.01),.235,.125,.2)+.012*np.sin(a*9)+.006*np.sin(a*17))-.0075
    p.add(smax(smax(col,-(P[1]-.33-.022*np.sin(a*13)-.012*np.sin(a*29)),.004),-(L(P[0],P[2]-.0)-.1),.01),CLOTH)
    rivets(p,[(s*(.15-.02*i),.33-.07*i,.095+.012*i) for s in(-1,1) for i in range(4)],.007)
    p.disp(.0022*fbm(P,30,3,4),[IRON]); return p.mesh(15000,M,5)
def k_head():
    p=Part('head',(-.2,-.1,-.24),(.2,.36,.22),.0052);P=p.P
    h=ell(at(P,0,.13,.0),.104,.145,.128); h=smax(h,-(P[1]+.015),.015)
    h=smin(h,cap(P,(0,.03,.06),(0,.13,.112),.034,.022),.05); h=smax(h,np.abs(P[0])*.9+P[2]*.55-.128,.012)
    p.add(h,IRON)
    q=mx(P); slit=box(rot(at(q,.034,.128,.12),'z',7),.029,.0062,.06,.002); p.cut(slit)
    p.cut(box(at(P,0,.07,.13),.0038,.058,.06,.001))
    for i in range(3): p.cut(cyl(rot(at(q,.032+.013*(i%2),.075-.02*i,.11),'x',90),.0052,.05,.001))
    p.add(ell(at(P,0,.128,.045),.075,.02,.045),EMBER)
    p.add(smax(np.abs(P[0])-.0065,np.abs(ell(at(P,0,.13,-.002),.1,.158,.142))-.007,.003),BRASS)
    a=np.arctan2(P[0],P[2]); hood=np.abs(ell(at(P,0,.135,-.03),.138+.0*a,.178,.158)+.005*np.sin(P[1]*70+a*4)+.004*np.sin(a*11))-.0075
    op=ell(at(P,0,.1,.16),.108,.158,.15); hood=smax(hood,-op,.012); hood=smax(hood,-(P[1]+.065+.015*np.sin(a*15)),.004)
    peak=cap(P,(0,.285,-.05),(0,.23,-.2),.042,.016); hood=smin(hood,smax(peak,-op,.01),.05)
    p.add(hood,CLOTH); p.disp(.0018*fbm(P,34,3,6),[CLOTH,IRON]); return p.mesh(13000,M,7)
def k_uarm(sd):
    p=Part('uarm'+sd,(-.17,-.33,-.17),(.17,.15,.17),V);P=p.P
    p.add(cap(P,(0,0,0),(0,-.27,0),.052,.044),LEA)
    for i in range(3): 
        y=.02-.052*i; r=.118-.013*i
        e=smax(np.abs(ell(at(P,.0,y,0),r,.092,r*1.03))-.0065,-(P[1]-y+.012),.006); p.add(e,IRON)
    p.add(smax(np.abs(ell(at(P,0,.03,0),.127,.1,.13))-.004,np.abs(P[1]-.032)-.006,.003),BRASS)
    p.add(prof(P,[-.27,-.16],[.056,.06]),IRON)
    p.add(ell(at(P,0,-.29,-.005),.062,.05,.066),IRON); p.add(cap(P,(0,-.29,-.03),(0,-.285,-.082),.03,.008),IRON)
    p.disp(.0022*fbm(P,30,3,8),[IRON]); return p.mesh(7000,M,9)
def k_farm(sd):
    p=Part('farm'+sd,(-.1,-.4,-.1),(.1,.05,.12),.0055);P=p.P
    p.add(prof(P,[-.255,-.2,-.06,-.02],[.043,.046,.063,.058],1,1.05),IRON)
    for y in(-.05,-.15,-.235): p.add(torus(at(P,0,y,0),.0545 if y>-.1 else .049,.0055),BRASS if y==-.05 else LEA)
    p.add(prof(P,[-.3,-.245],[.052,.07]),IRON)
    p.add(ell(at(P,0,-.33,.008),.045,.055,.04),IRON)
    for i in range(4): p.add(cap(P,(-.03+.02*i,-.35,.03),(-.03+.02*i,-.372,.012),.0125),IRON); p.add(cap(P,(-.03+.02*i,-.352,.034),(-.03+.02*i,-.33,.043),.0125),IRON)
    p.disp(.0018*fbm(P,36,3,10),[IRON]); return p.mesh(6000,M,11)
def k_thigh(sd):
    p=Part('thigh'+sd,(-.14,-.5,-.14),(.14,.1,.15),V);P=p.P
    p.add(cap(P,(0,.02,0),(0,-.4,0),.082,.06),LEA)
    p.add(smax(prof(P,[-.37,-.06],[.074,.096],1,1.03),-(P[2]+.035),.01),IRON)
    p.add(smax(np.abs(prof(P,[-.1,-.055],[.095,.105],1,1.04))-.005,-(P[2]+.05),.004),BRASS)
    p.add(ell(at(P,0,-.42,.022),.068,.062,.066),IRON); p.add(cap(P,(0,-.42,.06),(0,-.405,.1),.026,.007),IRON)
    p.add(smax(np.abs(ell(at(P,0,-.42,.0),.092,.05,.07))-.005,np.abs(P[0])*-1+.05,.004),IRON)
    p.disp(.0022*fbm(P,30,3,12),[IRON]); return p.mesh(6500,M,13)
def k_shin(sd):
    p=Part('shin'+sd,(-.1,-.51,-.12),(.1,.06,.2),.0058);P=p.P
    p.add(prof(at(P,0,0,-.005),[-.42,-.32,-.13,-.02],[.048,.05,.07,.06],1,1.08),IRON)
    p.add(cap(P,(0,-.03,.056),(0,-.36,.045),.012,.006),IRON,.02)
    for y in(-.1,-.27): p.add(smax(np.abs(prof(P,[-.45,-.32,-.13,0],[.053,.055,.076,.065],1,1.08))-.004,np.abs(P[1]-y)-.012,.003),LEA)
    f=ell(at(P,0,-.455,.055),.05,.045,.125); f=smax(f,-(P[1]+.49),.01); p.add(f,IRON,.015)
    for i in range(4): p.cut(np.maximum(np.abs(P[2]-.04-.028*i)-.0022,np.abs(f)-.006))
    p.disp(.002*fbm(P,34,3,14),[IRON]); return p.mesh(6500,M,15)
def k_sword():
    p=Part('sword',(-.03,-.2,-.16),(.03,1.16,.16),.0052);P=p.P
    w=np.interp(P[1],[.0,.06,.85,1.02,1.12],[.04,.047,.04,.028,.0]); t=.0115*(1-np.clip(np.abs(P[2])/np.maximum(w,.001),0,1))+.0015
    b=np.maximum(np.maximum((np.abs(P[2])-w)*.8,(np.abs(P[0])-t)*.8),-P[1])
    p.add(b,STEEL); p.cut(np.maximum(np.maximum(np.abs(P[2])-.0095,.0065-np.abs(P[0])),np.abs(P[1]-.36)-.3)); 
    p.add(cap(P,(0,.0,-.11),(0,-.012,0),.012,.017),BRASS);p.add(cap(P,(0,.0,.11),(0,-.012,0),.012,.017),BRASS)
    for s in(-1,1):p.add(ell(at(P,0,.008,s*.118),.018,.018,.018),BRASS)
    p.add(cyl(at(P,0,-.09,0),.0155+.0018*np.sin(P[1]*330),.078),LEA); p.add(ell(at(P,0,-.175,0),.026,.022,.026),BRASS)
    n=fbm(P,26,3,17); p.disp(np.maximum(0,n-.22)*.012,[STEEL]); return p.mesh(9000,M,17)
def k_lantern():
    p=Part('lantern',(-.11,-.36,-.11),(.11,.06,.11),.0048);P=p.P;Q=at(P,0,-.2,0)
    p.add(np.maximum(torus(rot(at(P,0,-.02,0),'x',90),.032,.006),-9),IRON)
    p.add(prof(P,[-.115,-.09,-.055,-.045],[.078,.06,.022,.01]),BRASS); p.add(prof(P,[-.318,-.3,-.286],[.05,.075,.07]),BRASS)
    p.add(prof(P,[-.127,-.113],[.082,.08]),BRASS)
    for i in range(6):
        a=i*np.pi/3; x,z=np.cos(a)*.064,np.sin(a)*.064; p.add(cap(P,(x,-.295,z),(x,-.12,z),.0052),IRON)
    p.add(torus(at(P,0,-.205,0),.064,.0042),IRON); p.add(prof(P,[-.285,-.24,-.2,-.135],[.02,.042,.034,.004]),GLASS)
    return p.mesh(8000,M,19)
# ───────── ash husk (minion, 1.7 m): dried body, ribs open on embers
def crack(P,f,seed,w): return np.maximum(np.abs(fbm(P,f,3,seed))-w,(.3-noise(P,f*.6,seed+4))*.2)
def h_part(name,lo,hi,fn,tris,seed,emb=True):
    p=Part(name,lo,hi,.0072); fn(p,p.P); p.disp(.026*fbm(p.P,13,4,seed)+.0015*np.sin(p.P[1]*95+6*fbm(p.P,9,2,seed)),[ASH]);p.disp(.01*fbm(p.P,16,4,seed),[BONE])
    if emb: p.cut(np.maximum(crack(p.P,6,seed+3,.02),np.abs(p.d)-.012),mat=EMBER)
    return p.mesh(tris,M,seed)
def h_torso(p,P):
    p.add(ell(at(P,0,.0,0),.12,.085,.085),ASH); p.add(cap(P,(0,0,-.02),(0,.3,-.045),.042),ASH,.03)
    for i in range(5):
        y=.13+.055*i; r=.105+.028*np.sin(i*.75); t=at(P,0,y-.04*0,.0); t=rot(t,'x',14)
        p.add(np.maximum(torus(np.stack([t[0],t[1],t[2]*1.18]),r,.0155),-9),BONE,.008)
    p.add(ell(at(P,0,.23,0),.062,.11,.05),EMBER)
    p.add(cap(P,(-.17,.4,-.02),(.17,.4,-.02),.042),ASH,.05); p.add(cap(P,(0,.38,-.04),(0,.47,.0),.036),ASH,.03)
    a=np.arctan2(P[0],P[2]); cl=np.abs(L(P[0]/(.125-P[1]*.1),P[2]/(.095-P[1]*.12))-1+.06*np.sin(a*9))*.11-.007
    p.add(smax(smax(cl,P[1]-.0,.005),-(P[1]+.3+.09*np.sin(a*5+1)+.03*np.sin(a*17)),.005),LEA)
def h_head(p,P):
    p.add(ell(at(P,0,.13,0),.085,.105,.1),BONE); p.add(ell(at(P,0,.055,.035),.055,.055,.06),BONE,.03)
    q=mx(P); p.cut(ell(at(q,.034,.125,.09),.024,.021,.045),.008); p.add(ell(at(q,.034,.125,.066),.013,.012,.012),EMBER)
    p.cut(ell(at(P,0,.09,.098),.011,.017,.03),.004); p.cut(ell(at(P,0,.04,.095),.036,.018,.05),.006)
    p.add(np.maximum(np.abs(ell(at(P,0,.13,-.012),.098,.125,.115))-.007,-(P[1]-.15-.05*np.sin(P[0]*30)+P[2]*.7)),RUST)
def h_uarm(p,P): p.add(cap(P,(0,0,0),(0,-.28,0),.043,.03),ASH); p.add(ell(at(P,0,-.28,0),.036,.036,.036),BONE,.02)
def h_farm(p,P):
    p.add(cap(P,(0,0,0),(0,-.27,0),.033,.022),ASH)
    for i in range(4):
        x=-.03+.02*i; p.add(cap(P,(x*.6,-.27,0),(x,-.34,.015),.0115,.01),BONE,.01); p.add(cap(P,(x,-.34,.015),(x*1.4,-.44,.05),.0105,.0035),BONE)
def h_thigh(p,P): p.add(cap(P,(0,0,0),(0,-.4,0),.058,.036),ASH); p.add(ell(at(P,0,-.4,.012),.043,.045,.043),BONE,.02)
def h_shin(p,P): p.add(cap(P,(0,0,0),(0,-.4,-.01),.036,.024),ASH); p.add(cap(P,(0,-.42,-.02),(0,-.44,.12),.03,.018),ASH,.03)
# ───────── bell-warden (boss, 4.4 m)
def blocks(P,sx,sy,sz,seed,gap=.022):
    """masonry: distance to staggered block joints, >0 inside a groove"""
    y=P[1]/sy; ry=np.floor(y); off=(ry%2)*.5+np.sin(ry*12.9+seed)*.17
    a=P[0]/sx+off; b=P[2]/sz+off*.7
    f=lambda u,s:(.5-np.abs(u-np.floor(u)-.5))*s
    return gap-np.minimum(np.minimum(f(a,sx),f(b,sz)),f(y,sy))
def stone(p,seed,blk=(.42,.3,.42),depth=.035):
    P=p.P; g=np.clip(blocks(P+.03*np.stack([noise(P,2,seed),noise(P,2,seed+1),noise(P,2,seed+2)]),*blk,seed),0,.022)/.022
    n=fbm(P,2.6,4,seed+3); chip=np.maximum(0,fbm(P,4,3,seed+5)-.16)*.28
    p.disp(depth*g+.055*n+chip,[STONE])
B=.021
def bpart(name,lo,hi,fn,tris,seed,**k):
    p=Part(name,lo,hi,k.pop('vox',B)); p.scale=2.4; fn(p,p.P); stone(p,seed,**k)
    if getattr(p,'after',None): p.after()
    c=np.maximum(np.maximum((np.abs(fbm(p.P,1.7,4,seed+8))-.014)*.9,np.abs(p.d)-.06),(.32-noise(p.P,.9,seed+21))*.3)
    w=(-c>p.d)&(p.m==STONE); 
    p.d=np.where(p.m==STONE,np.maximum(p.d,-c),p.d).astype(np.float32); p.m=np.where(w,EMBER,p.m)
    return p.mesh(tris,M,seed)
def chain(P,pts,r=.055,t=.018,every=.105):
    d=np.full(P.shape[1:],9.,np.float32); pts=np.array(pts,float); seg=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]
    for i,s in enumerate(np.arange(0,seg[-1],every)):
        c=np.array([np.interp(s,seg,pts[:,k]) for k in range(3)]); e=np.array([np.interp(s+.05,seg,pts[:,k]) for k in range(3)])-c; e/=np.linalg.norm(e)+1e-9
        up=np.array([0,0,1.]) if abs(e[2])<.8 else np.array([1.,0,0]); u=np.cross(up,e);u/=np.linalg.norm(u); v=np.cross(e,u)
        if i%2:u,v=v,u
        Q=P-c.reshape(3,1,1,1); a=sum(Q[k]*e[k] for k in range(3)); b=sum(Q[k]*u[k] for k in range(3)); w=sum(Q[k]*v[k] for k in range(3))
        d=np.minimum(d,L(L(np.maximum(np.abs(a)-r*.45,0),b)-r*.62,w)-t)
    return d
def b_pelvis(p,P):
    p.add(box(P,.52,.3,.36,.16),STONE); p.add(ell(at(P,0,-.12,0),.5,.34,.38),STONE,.12)
    band=np.abs(L(P[0]/.62,P[2]/.47)-1)*.5-.035; p.add(smax(band,np.abs(P[1]-.12)-.09,.02),RUST)
    rivets(p,[(np.sin(t)*.65,.12,np.cos(t)*.5) for t in np.arange(0,6.28,.45)],.038,RUST)
    a=np.arctan2(P[0],P[2]); cl=np.abs(L(P[0]/(.56-P[1]*.12),P[2]/(.42-P[1]*.2))-1+.05*np.sin(a*8)+.03*np.sin(a*19))*.42-.022
    side=np.abs(np.sin(a))-.62; p.add(smax(smax(smax(cl,P[1]-.04,.01),-(P[1]+.86+.2*np.sin(a*7)+.08*np.sin(a*23)),.02),side*.5,.02),CLOTH)
    p.add(chain(P,[(-.62,.1,.12),(-.35,-.22,.5),(.1,-.3,.56),(.5,-.05,.42),(.66,.1,.1)],.07,.022,.13),RUST)
def b_chest(p,P):
    c=ell(at(P,0,.72,-.02),.98,.72,.66); c=smin(c,ell(at(P,0,.28,0),.62,.5,.46),.25); c=smin(c,ell(at(P,0,1.08,-.3),.82,.5,.55),.3); p.add(c,STONE)
    q=mx(P); p.add(ell(at(q,.45,.82,.42),.44,.34,.26),STONE,.1)
    # broken gothic window in the chest: embers behind iron bars
    w=np.maximum(np.maximum(np.abs(P[0])-.23+np.maximum(0,P[1]-.72)*.75,np.abs(P[1]-.68)-.34),.3-P[2]); p.cut(w,.03)
    p.add(np.maximum(np.maximum(np.abs(P[0])-.24,np.abs(P[1]-.68)-.34),np.abs(P[2]-.36)-.03),EMBER)
    for x in(-.13,0,.13): p.add(cap(P,(x,.3,.62),(x,1.02,.58),.022),RUST)
    for y in(.5,.78): p.add(cap(P,(-.25,y,.63),(.25,y,.63),.02),RUST)
    fr=np.abs(w+.02)-.045; p.add(np.maximum(fr,np.abs(P[2]-.66)-.07),STONE)
    p.add(chain(P,[(-.85,1.2,.1),(-.55,.9,.66),(.0,.42,.72),(.55,.12,.6),(.72,.02,.1)],.085,.026,.155),RUST)
    # a stump of bell tower on the back
    for x,h in((-.42,1.75),(.38,1.62),(.02,1.9)): p.add(box(rot(at(P,x,h-.35,-.5),'z',x*-22),.15,.42,.15,.02),STONE,.04)
    p.add(box(at(P,0,1.42,-.52),.62,.07,.17,.02),STONE)
def b_head(p,P):
    ys=[-.42,-.36,-.26,0,.26,.42,.52,.58]; rs=[.56,.545,.47,.385,.335,.29,.2,.08]
    out=prof(P,ys,rs); inn=prof(at(P,0,-.06,0),ys,[r-.055 for r in rs]); p.add(np.maximum(out,-inn),BRONZE)
    for y,r in((-.3,.505),(-.24,.468),(.24,.345),(.3,.335),(.05,.385)): p.add(torus(at(P,0,y,0),r,.017),BRONZE)
    a=np.arctan2(P[0],P[2])
    for k in range(4):
        t=k*np.pi/2+np.pi/4; Q=rot(P,'y',-np.degrees(t)); p.add(np.maximum(ell(at(Q,0,.14,.365),.085,.07,.03),-9),BRONZE)
        for i in(-1,0,1): p.add(ell(at(Q,i*.05,.15,.39),.018,.018,.022),BRONZE)
    # crack that opens into a face
    cr=np.abs(P[0]+.05*np.sin(P[1]*19)+.02*np.sin(P[1]*47))-np.interp(P[1],[-.45,-.1,.12,.34],[.1,.05,.026,.0]); p.cut(np.maximum(np.maximum(cr,-P[2]),np.abs(P[1])-.45))
    q=mx(P); p.cut(np.maximum(box(rot(at(q,.17,.0,.4),'z',14),.1,.034,.3,.01),-P[2]))
    p.add(ell(at(P,0,-.06,0),.24,.28,.24),EMBER)
    for i in(-1,1): p.add(torus(rot(at(P,i*.0,.64,0),'x',90),.09,.032),BRONZE)
def b_uarm(p,P):
    p.add(ell(at(P,0,.02,0),.46,.44,.44),STONE); p.add(cap(P,(0,0,0),(0,-.78,0),.27,.23),STONE,.1)
    p.add(torus(at(P,0,-.52,0),.285,.045),RUST); p.add(ell(at(P,0,-.84,0),.27,.25,.27),STONE,.06)
    for t in np.arange(0,6.28,.7): p.add(cap(P,(np.sin(t)*.36,.2,np.cos(t)*.34),(np.sin(t)*.62,.42+.1*np.sin(t*3),np.cos(t)*.58),.055,.008),RUST)
def b_farm(p,P):
    p.add(prof(P,[-1.0,-.8,-.4,-.02],[.3,.4,.36,.22],1,1),STONE); p.add(torus(at(P,0,-.3,0),.365,.05),RUST); p.add(torus(at(P,0,-.72,0),.41,.05),RUST)
    rivets(p,[(np.sin(t)*.45,-.72,np.cos(t)*.45) for t in np.arange(0,6.28,.52)],.04,RUST)
    p.add(box(at(P,0,-1.12,.02),.26,.22,.25,.09),STONE,.05)
    for i in range(4): p.add(box(at(P,-.21+.14*i,-1.27,.12),.062,.17,.12,.035),STONE)
    p.add(chain(P,[(.38*np.cos(t),-.35-.05*t,.38*np.sin(t)) for t in np.linspace(0,7,40)],.075,.022,.135),RUST)
def b_thigh(p,P): p.add(cap(P,(0,.05,0),(0,-.62,0),.34,.27),STONE); p.add(ell(at(P,0,-.68,.06),.3,.27,.3),STONE,.05); p.add(torus(at(P,0,-.3,0),.33,.045),RUST)
def b_shin(p,P):
    p.add(prof(P,[-.68,-.45,-.1,0],[.42,.33,.3,.24]),STONE); p.add(box(at(P,0,-.72,.1),.4,.15,.5,.08),STONE,.05); p.add(torus(at(P,0,-.24,0),.32,.045),RUST)
    for i in(-1,0,1): p.add(box(at(P,.24*i,-.76,.58),.1,.1,.14,.04),STONE)
def b_hammer():
    # the tongue of the great bell, used as a maul
    p=Part('hammer',(-.42,-1.35,-.42),(.42,1.75,.42),.019);p.scale=2.4;P=p.P
    p.add(cap(P,(0,-1.0,0),(0,1.0,0),.062),RUST)
    for y in np.arange(-.9,.8,.22): p.add(torus(at(P,0,y,0),.066,.018),LEA)
    p.add(prof(at(P,0,1.25,0),[-.4,-.28,-.05,.16,.32,.4],[.1,.2,.36,.38,.26,.1]),BRONZE)
    for y,r in((1.1,.31),(1.42,.395),(1.22,.375)): p.add(torus(at(P,0,y,0),r,.022),BRONZE)
    p.disp(.014*fbm(P,5,4,71),[BRONZE]); return p.mesh(9000,M,71)
# ───────── room pieces
def pillar():
    p=Part('pillar',(-.62,-.02,-.62),(.62,3.9,.62),.024);p.scale=2.4;P=p.P
    p.add(box(at(P,0,.14,0),.56,.16,.56,.03),STONE);p.add(box(at(P,0,.36,0),.47,.08,.47,.03),STONE)
    q=np.abs(P); s=cyl(at(P,0,2.1,0),.3,1.7,.02)
    for a in range(4): s=np.minimum(s,cyl(at(P,.27*np.cos(a*np.pi/2),2.1,.27*np.sin(a*np.pi/2)),.115,1.7,.02))
    p.add(s,STONE); top=2.9+.35*noise(P,1.6,5)+.2*noise(P,4,6)+.3*P[0]; p.d=np.maximum(p.d,(P[1]-top)*.8).astype(np.float32)
    stone(p,81,(.9,.44,.9),.03); return p.mesh(9000,M,81)
def rubble(i):
    p=Part('rubble%d'%i,(-.5,-.1,-.5),(.5,.55,.5),.017);p.scale=2.4;P=p.P;r=np.random.default_rng(i)
    for k in range(7+i): 
        a=r.uniform(0,6.28);d=r.uniform(0,.3);s=r.uniform(.07,.17); Q=rot(rot(at(P,d*np.cos(a),s*.6,d*np.sin(a)),'y',r.uniform(0,90)),'x',r.uniform(-30,30)); p.add(box(Q,s,s*.7,s*.9,.02),STONE)
    p.disp(.05*fbm(P,5,4,90+i)); return p.mesh(3500,M,90+i)
def brazier():
    p=Part('brazier',(-.34,-.02,-.34),(.34,1.16,.34),.0125);p.scale=1.8;P=p.P
    bowl=np.maximum(prof(P,[.82,.86,.98,1.06],[.1,.2,.27,.29]),-prof(at(P,0,.05,0),[.82,.86,.98,1.1],[.08,.17,.24,.27])); p.add(bowl,RUST)
    for a in range(3):
        t=a*2.094; c,s=np.cos(t),np.sin(t); p.add(cap(P,(.23*c,.0,.23*s),(.06*c,.5,.06*s),.022),RUST);p.add(cap(P,(.06*c,.5,.06*s),(.2*c,.9,.2*s),.022),RUST)
    p.add(torus(at(P,0,.5,0),.075,.022),RUST);p.add(torus(at(P,0,1.05,0),.285,.02),RUST)
    for t in np.arange(0,6.28,.785): p.add(cap(P,(.285*np.cos(t),1.04,.285*np.sin(t)),(.31*np.cos(t),1.15,.31*np.sin(t)),.016,.004),RUST)
    p.add(ell(at(P,0,.97,0),.21,.06,.21)+.03*noise(P,18,3),EMBER); return p.mesh(6000,M,95)
def wall(i):
    # 4 m bay of the bell chamber; i=0 plain, 1 window niche with bars, 2 broken
    p=Part('wall%d'%i,(-2.06,-.1,-.62),(2.06,4.7,.55),.034);p.scale=2.4;P=p.P
    p.add(box(at(P,0,2.0,-.2),2.0,2.6,.24,.02),STONE); p.add(box(at(P,0,.2,.06),2.0,.26,.2,.03),STONE); p.add(box(at(P,0,3.55,.04),2.0,.1,.17,.03),STONE)
    for x in(-1.98,1.98): p.add(box(at(P,x,2.0,.06),.3,2.3,.22,.03),STONE)
    if i==1:
        w=np.maximum(np.abs(P[0])-.62+np.maximum(0,P[1]-2.1)**1.5*.75,np.abs(P[1]-1.75)-1.05)
        p.cut(np.maximum(w,-.28-P[2]),.03); p.add(np.maximum(np.abs(w-.06)-.07,np.abs(P[2]-.06)-.1),STONE)
        for x in(-.36,-.12,.12,.36): p.add(cap(P,(x,.7,-.02),(x,2.75,-.02),.026),RUST)
        for y in(1.2,1.9): p.add(cap(P,(-.6,y,-.02),(.6,y,-.02),.024),RUST)
    top=(4.25,4.3,2.3)[i]+(.25,.25,1.0)[i]*noise(P,.8,5+i)+.3*noise(P,2.2,8+i); p.d=np.maximum(p.d,(P[1]-top)*.75).astype(np.float32)
    stone(p,120+i,(.62,.36,.62),.045); return p.mesh(9000,M,120+i)
def gate():
    p=Part('gate',(-2.06,-.1,-.7),(2.06,5.3,.6),.034);p.scale=2.4;P=p.P
    p.add(box(at(P,0,2.4,-.15),2.0,2.7,.34,.02),STONE)
    w=np.maximum(L(P[0],np.maximum(0,P[1]-2.6))-1.32,-(P[1]+.2)); p.cut(w); p.add(np.maximum(np.abs(w-.1)-.13,np.abs(P[2]-.1)-.36),STONE)
    top=4.7+.4*noise(P,.9,5)+.25*noise(P,2.4,8); p.d=np.maximum(p.d,(P[1]-top)*.75).astype(np.float32)
    stone(p,130,(.62,.36,.62),.045); return p.mesh(10000,M,130)
def bellgreat():
    # the fallen great bell half sunk in the floor
    p=Part('bell',(-1.25,-.1,-1.25),(1.25,1.75,1.25),.028);p.scale=2.4;P=p.P;Q=rot(at(P,0,.55,0),'x',62)
    ys=[-.95,-.8,-.55,0,.5,.85,1.0];rs=[1.12,1.08,.92,.74,.62,.5,.2]; p.add(np.maximum(prof(Q,ys,rs),-prof(at(Q,0,-.1,0),ys,[r-.1 for r in rs])),BRONZE)
    for y,r in((-.68,.99),(-.45,.87),(.42,.65),(.55,.62)): p.add(torus(at(Q,0,y,0),r,.03),BRONZE)
    p.disp(.02*fbm(P,4,4,140),[BRONZE]); return p.mesh(8000,M,140)
SETS=dict(
 knight=[(k_pelvis,()),(k_chest,()),(k_head,()),(k_uarm,('L',)),(k_farm,('L',)),(k_thigh,('L',)),(k_shin,('L',)),(k_sword,()),(k_lantern,())],
 husk=[(h_part,('torso',(-.27,-.42,-.2),(.27,.53,.2),h_torso,6500,31)),(h_part,('head',(-.13,-.03,-.16),(.13,.29,.17),h_head,4500,32)),(h_part,('uarmL',(-.08,-.35,-.08),(.08,.08,.08),h_uarm,1600,33)),(h_part,('farmL',(-.1,-.48,-.08),(.1,.06,.1),h_farm,2400,34)),(h_part,('thighL',(-.09,-.48,-.09),(.09,.09,.09),h_thigh,1600,35)),(h_part,('shinL',(-.08,-.5,-.09),(.08,.06,.17),h_shin,1800,36))],
 boss=[(bpart,('pelvis',(-.85,-1.25,-.75),(.85,.42,.75),b_pelvis,13000,51)),(bpart,('chest',(-1.35,-.3,-1.05),(1.35,2.1,.95),b_chest,26000,52)),(bpart,('head',(-.62,-.5,-.62),(.62,.82,.62),b_head,16000,53)),(bpart,('uarmL',(-.75,-1.15,-.72),(.75,.65,.72),b_uarm,11000,54)),(bpart,('farmL',(-.6,-1.5,-.6),(.6,.12,.6),b_farm,12000,55)),(bpart,('thighL',(-.48,-1.0,-.46),(.48,.45,.46),b_thigh,6500,56)),(bpart,('shinL',(-.52,-.92,-.5),(.52,.1,.85),b_shin,7500,57)),(b_hammer,())],
 room=[(pillar,()),(rubble,(0,)),(rubble,(1,)),(rubble,(2,)),(brazier,()),(wall,(0,)),(wall,(1,)),(wall,(2,)),(gate,()),(bellgreat,())])
def run(t): return t[0](*t[1])
if __name__=='__main__':
    for n in sys.argv[1:] or SETS:
        with ProcessPoolExecutor(4) as ex: pack(f'../assets/{n}.bin',list(ex.map(run,SETS[n])))
