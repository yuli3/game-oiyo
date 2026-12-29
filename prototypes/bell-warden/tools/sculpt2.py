"""Second set: 24 weapons, the unlit knight's crown, the wax saint, the chained hound, and what the other ash folk carry."""
import sys,numpy as np
from concurrent.futures import ProcessPoolExecutor
import sculpt as S
from sdf import *
from sculpt import IRON,CLOTH,LEA,BRASS,EMBER,STONE,BRONZE,RUST,ASH,BONE,MOSS,GLASS,STEEL,mx,rivets,chain,crack
WAX,WICK,HIDE=20,21,22
M=dict(S.M)
M[STEEL]=dict(M[STEEL],fin=1)          # everything in STEEL takes the colour of the finish
M[WAX]=dict(c=(.43,.36,.25),r=.42,ew=.35,ec=(.72,.64,.48),eb=.7,dw=.75,dc=(.09,.04,.02))
M[WICK]=dict(c=(.5,.2,.04),r=.6,e=1)
M[HIDE]=dict(c=(.05,.045,.045),r=.62,ew=.5,ec=(.17,.15,.14),dw=.85,dc=(.012,.009,.008))
# ───────── weapons. grip at the origin, edge along +y, flat faces +-x
def grip(p,lo,hi,r=.0155,pom=.026,wrap=330):
    P=p.P;p.add(cyl(at(P,0,(lo+hi)/2,0),r+.0018*np.sin(P[1]*wrap),(hi-lo)/2),LEA)
    if pom:p.add(ell(at(P,0,lo-.02,0),pom*.85,pom*.8,pom),BRASS)
def blade(P,ys,ws,t=.0115,curve=None,x0=0):
    """double-edged blade: half widths ws along ys, optional centre line curve in z"""
    z=P[2]-(np.interp(P[1],ys,curve) if curve is not None else 0); w=np.interp(P[1],ys,ws)
    th=t*(1-np.clip(np.abs(z)/np.maximum(w,.001),0,1))+.0016
    return np.maximum(np.maximum((np.abs(z)-w)*.8,(np.abs(P[0]-x0)-th)*.8),np.maximum(ys[0]-P[1],P[1]-ys[-1]))
def single(P,ys,back,edge,t=.012):
    """single-edged: back line and edge line in z"""
    a=np.interp(P[1],ys,back);b=np.interp(P[1],ys,edge);u=np.clip((P[2]-a)/np.maximum(b-a,.002),0,1);th=t*(1-u**1.4)+.0016
    return np.maximum(np.maximum(np.maximum((a-P[2])*.8,(P[2]-b)*.8),(np.abs(P[0])-th)*.8),np.maximum(ys[0]-P[1],P[1]-ys[-1]))
def nick(p,seed,a=.012): p.disp(np.maximum(0,fbm(p.P,24,3,seed)-.24)*a,[STEEL])
def guard(p,y,w,r=.013,curl=0,mat=BRASS):
    P=p.P
    for s in(-1,1):
        p.add(cap(P,(0,y,0),(0,y+curl,s*w),r*1.35,r),mat);p.add(ell(at(P,0,y+curl,s*w),r*1.5,r*1.5,r*1.5),mat)
def w_sword(i):
    p=Part(f'sword{i}',(-.035,-.24,-.2),(.035,1.22,.2),.0056);P=p.P
    if i==0:
        p.add(blade(P,[0,.06,.85,1.02,1.12],[.04,.047,.04,.028,0]),STEEL);p.cut(np.maximum(np.maximum(np.abs(P[2])-.0095,.0065-np.abs(P[0])),np.abs(P[1]-.36)-.3));guard(p,-.01,.115,.013,.018)
    if i==1:   # broad cleaving falchion
        p.add(single(P,[0,.2,.62,.86,1.0],[-.03,-.035,-.05,-.03,.07],[.03,.038,.085,.115,.075],.014),STEEL);p.cut(np.maximum(np.abs(P[2]+.02)-.005,np.maximum(.008-np.abs(P[0]),np.abs(P[1]-.35)-.28)));guard(p,-.01,.09,.014,-.03)
        for y in(.2,.34,.48):p.cut(cyl(rot(at(P,0,y,.004),'z',90),.011,.1))
    if i==2:   # waving blade
        z=lambda y:.018*np.sin(y*21)*np.clip(y*4,0,1);q=np.stack([P[0],P[1],P[2]-z(P[1])]);p.add(blade(q,[0,.05,.8,1.05,1.18],[.034,.044,.038,.02,0]),STEEL);p.cut(np.maximum(np.abs(q[2])-.004,np.maximum(.006-np.abs(P[0]),np.abs(P[1]-.45)-.4)))
        for s in(-1,1):p.add(np.maximum(torus(rot(at(P,0,.035,s*.062),'z',90),.05,.011),-(P[1]+.01)),BRASS)
        guard(p,-.012,.07)
    grip(p,-.17,-.02);nick(p,17+i);return p.mesh(7000,M,17+i)
def w_great(i):
    p=Part(f'great{i}',(-.05,-.38,-.26),(.05,1.75,.26),.0082);P=p.P
    if i==0:
        p.add(blade(P,[0,.1,1.2,1.45,1.62],[.06,.075,.066,.05,0],.017),STEEL);p.cut(np.maximum(np.maximum(np.abs(P[2])-.018,.009-np.abs(P[0])),np.abs(P[1]-.55)-.46));guard(p,-.01,.19,.019,.04)
        for s in(-1,1):p.add(cap(P,(0,.2,s*.06),(0,.26,s*.125),.016,.004),STEEL)
    if i==1:   # slab of iron
        p.add(np.maximum(single(P,[0,.12,1.2,1.42,1.5],[-.09,-.1,-.1,-.09,-.02],[.06,.1,.115,.12,.12],.022),-9),STEEL)
        p.cut(np.maximum(box(at(P,0,1.2,-.02),.1,.05,.035,.01),-9))
        for y in(.18,.5,.82):p.add(cyl(rot(at(P,0,y,-.05),'z',90),.02,.026),BRASS)
        guard(p,-.01,.12,.022)
    if i==2:   # broken cathedral blade: two prongs
        b=blade(P,[0,.12,.9,1.4,1.68],[.075,.09,.085,.075,.02],.018);p.add(b,STEEL);p.cut(np.maximum(np.abs(P[2])-np.interp(P[1],[.55,.8,1.7],[0,.018,.05]),.55-P[1]));guard(p,-.01,.17,.018,-.05)
        p.add(np.maximum(torus(rot(at(P,0,.33,0),'z',90),.075,.012),-9),BRASS);p.cut(cyl(rot(at(P,0,.33,0),'z',90),.055,.1));p.add(ell(at(P,0,.33,0),.02,.032,.032),GLASS)
    grip(p,-.31,-.02,.019,.036,240);nick(p,27+i,.02);return p.mesh(8000,M,27+i)
def w_dagger(i):
    p=Part(f'dagger{i}',(-.03,-.2,-.14),(.03,.66,.14),.0042);P=p.P
    if i==0:p.add(blade(P,[0,.04,.36,.52],[.028,.036,.026,0],.01),STEEL);guard(p,-.006,.062,.01)
    if i==1:
        c=[0,.004,.035,.1];p.add(single(P,[0,.14,.32,.48],[-.022,-.022,.004,.085],[.026,.032,.062,.095],.01),STEEL)
        for k in range(5):p.cut(cap(P,(0,.05+k*.032,-.034),(0,.05+k*.032,-.018),.0085))
        guard(p,-.006,.045,.011,.012)
    if i==2:p.add(blade(P,[0,.05,.42,.6],[.012,.016,.012,0],.013),STEEL);p.add(np.maximum(torus(at(P,0,-.004,0),.045,.007),-9),BRASS);guard(p,-.004,.07,.007)
    grip(p,-.125,-.012,.0135,.02,420);nick(p,37+i,.008);return p.mesh(5000,M,37+i)
def pole(p,lo,hi,r=.0165,mat=LEA):
    P=p.P;p.add(cyl(at(P,.004*np.sin(0),(lo+hi)/2,0),r+.0025*noise(P,9,3),(hi-lo)/2),mat)
    for y in np.linspace(lo+.12,hi-.12,5):p.add(torus(at(P,0,y,0),r+.001,.005),RUST)
    p.add(ell(at(P,0,lo,0),r*1.5,.03,r*1.5),IRON)
def w_spear(i):
    p=Part(f'spear{i}',(-.05,-.85,-.2),(.05,1.75,.2),.0088);P=p.P;pole(p,-.8,1.3)
    if i==0:p.add(blade(P,[1.2,1.28,1.42,1.7],[.016,.02,.055,0],.016),STEEL);p.add(prof(P,[1.12,1.3],[.026,.018]),IRON)
    if i==1:
        p.add(blade(P,[1.15,1.3,1.6,1.72],[.03,.042,.03,0],.015),STEEL)
        for s in(-1,1):p.add(np.maximum(np.maximum(np.abs(L(P[1]-1.38,P[2]-s*.02)-.13)-.018,np.abs(P[0])-.011),np.maximum(P[1]-1.38,-(P[2]*s-.02))),STEEL)
        p.add(prof(P,[1.08,1.22],[.028,.02]),BRASS)
    if i==2:   # twisted
        a=P[1]*26;q=np.stack([P[0]*np.cos(a)+P[2]*np.sin(a),P[1],-P[0]*np.sin(a)+P[2]*np.cos(a)]);w=np.interp(P[1],[1.12,1.2,1.5,1.72],[.02,.036,.026,0]);p.add(np.maximum(box(np.stack([q[0],P[1]-1.42,q[2]]),1,.3,1,0),np.maximum(np.abs(q[0]),np.abs(q[2]))-w)*.6,STEEL);p.add(torus(at(P,0,1.13,0),.033,.012),BRASS)
        for s in(-1,1):p.add(cap(P,(0,1.13,s*.03),(0,1.2,s*.1),.012,.004),BRASS)
    nick(p,47+i,.012);return p.mesh(7000,M,47+i)
def w_axe(i):
    p=Part(f'axe{i}',(-.05,-.34,-.34),(.05,1.12,.36),.0072);P=p.P;pole(p,-.3,.98)
    def head(s,z1,h,c):
        z=P[2]*s;u=np.clip((z-.02)/(z1-.02),0,1);hh=.045+(h-.045)*u**1.6;th=.026*(1-u)+.0016;y=P[1]-.8+c*u*u
        return np.maximum(np.maximum(np.abs(y)-hh,(np.abs(P[0])-th)*.9),np.maximum(-z-.01,L(z-(z1-.16-h*.35),y*.75)-(.16+h*.35)))*.75
    if i==0:p.add(head(1,.24,.17,0),STEEL);p.add(cap(P,(0,.8,-.02),(0,.82,-.14),.026,.004),STEEL)
    if i==1:p.add(head(1,.25,.21,.13),STEEL);p.cut(cyl(rot(at(P,0,.77,.11),'z',90),.024,.1));p.add(cap(P,(0,.8,-.02),(0,.76,-.1),.03,.022),IRON)
    if i==2:p.add(head(1,.22,.19,0),STEEL);p.add(head(-1,.22,.19,0),STEEL);p.add(cap(P,(0,.9,0),(0,1.1,0),.02,.004),STEEL)
    p.add(box(at(P,0,.8,0),.031,.055,.036,.01),IRON);nick(p,57+i,.014);return p.mesh(7500,M,57+i)
def w_mace(i):
    p=Part(f'mace{i}',(-.19,-.32,-.19),(.19,1.1,.19),.0078);P=p.P;pole(p,-.28,.78,.0175)
    if i==0:
        p.add(prof(P,[.66,.7,.86,.94],[.03,.05,.05,.02]),IRON)
        for k in range(6):
            Q=rot(P,'y',k*60);p.add(np.maximum(np.abs(Q[0])-.0095,np.maximum(np.abs(P[1]-.79)-np.interp(Q[2],[.03,.1,.14],[.12,.09,.03]),np.maximum(-Q[2],Q[2]-.14)))*.8,STEEL)
        p.add(ell(at(P,0,.95,0),.026,.04,.026),BRASS)
    if i==1:   # little bell
        p.add(np.maximum(prof(at(P,0,0,0),[.6,.63,.72,.86,.96,1.0],[.15,.148,.115,.095,.075,.02]),-prof(P,[.55,.63,.72,.84],[.135,.13,.095,.06])),STEEL)
        for y,r in((.655,.142),(.86,.1)):p.add(torus(at(P,0,y,0),r,.007),BRASS)
        p.add(ell(at(P,0,.6,0),.035,.05,.035),IRON);p.add(torus(rot(at(P,0,1.03,0),'x',90),.03,.01),BRASS)
    if i==2:   # spiked stone
        p.add(ell(at(P,0,.84,0),.1,.115,.1)+.02*fbm(P,11,3,6),STEEL);g=(1+5**.5)/2
        for k in range(18):
            y=1-2*(k+.5)/18;a=k*6.283/g;r=(1-y*y)**.5;d=np.array([r*np.cos(a),y,r*np.sin(a)]);c=np.array([0,.84,0]);p.add(cap(P,c+d*.085,c+d*.17,.019,.002),IRON)
        p.add(torus(at(P,0,.71,0),.035,.012),BRASS)
    nick(p,67+i,.012);return p.mesh(8000,M,67+i)
def w_scythe(i):
    p=Part(f'scythe{i}',(-.05,-.7,-.2),(.05,1.6,.95),.0092);P=p.P;pole(p,-.65,1.38,.0165)
    # curved blade reaching to +z, edge below
    R,w,y0=((.75,.085,1.36),(.52,.12,1.42),(.95,.06,1.36))[i];c=(y0-R,.0);z=P[2];y=P[1]-(y0-R)
    a=np.arctan2(z,y);r=L(z,y);A=(1.15,1.45,.95)[i];u=np.clip(a/A,0,1);ww=w*(1-u**1.7)+.002;th=.013*np.clip((r-(R-ww))/ww,0,1)+.0016
    p.add(np.maximum(np.maximum(np.maximum(r-R,(R-ww)-r),(np.abs(P[0])-th)*.9),np.maximum(-a*R-.02,(a-A)*R))*.8,STEEL)
    if i==1:
        for k in range(4):b=.3+.24*k;p.add(cap(P,(0,y0-R+np.cos(b)*(R-.005),np.sin(b)*(R-.005)),(0,y0-R+np.cos(b-.12)*(R+.06),np.sin(b-.12)*(R+.06)),.016,.003),STEEL)
    if i==2:p.add(cap(P,(0,1.34,0),(0,1.2,-.16),.018,.004),STEEL)
    p.add(box(at(P,0,1.34,0),.028,.06,.03,.01),IRON)
    for y1 in(.1,.55):p.add(cap(P,(0,y1,0),(0,y1+.02,.12),.012,.014),LEA)
    nick(p,77+i,.01);return p.mesh(8000,M,77+i)
def w_flail(i):
    p=Part(f'flail{i}',(-.05,-.32,-.05),(.05,.52,.05),.0062);P=p.P;pole(p,-.28,.42,.018);p.add(prof(P,[.36,.4,.46],[.022,.028,.018]),BRASS);p.add(torus(rot(at(P,0,.485,0),'x',90),.018,.006),IRON);return p.mesh(3500,M,87)
def w_flailh(i):
    p=Part(f'flailh{i}',(-.17,-.17,-.17),(.17,.2,.17),.0066);P=p.P
    if i==0:
        p.add(ell(P,.085,.085,.085),STEEL);g=(1+5**.5)/2
        for k in range(14):
            y=1-2*(k+.5)/14;a=k*6.283/g;r=(1-y*y)**.5;d=np.array([r*np.cos(a),y,r*np.sin(a)]);p.add(cap(P,d*.07,d*.15,.02,.002),STEEL)
    if i==1:   # censer: a pierced lantern full of embers
        s=np.abs(ell(P,.11,.12,.11))-.008;q=np.abs(rot(P,'y',22));p.add(s,STEEL)
        for k in range(8):Q=rot(P,'y',k*45);p.cut(np.maximum(ell(at(Q,0,.0,.11),.022,.05,.05),-9))
        p.add(ell(P,.08,.085,.08),EMBER);p.add(torus(P,.113,.008),BRASS);p.add(cap(P,(0,-.12,0),(0,-.16,0),.018,.006),BRASS)
    if i==2:   # skull-like knuckle of iron rings
        for ax in(0,90):p.add(torus(rot(P,'x',ax),.095,.024),STEEL)
        p.add(torus(rot(P,'z',90),.095,.024),STEEL);p.add(ell(P,.05,.05,.05),IRON)
    p.add(torus(rot(at(P,0,.13,0),'x',90),.022,.007),IRON);nick(p,97+i,.01);return p.mesh(5500,M,97+i)
def ringlet():
    p=Part('link',(-.02,-.035,-.03),(.02,.035,.03),.0026);P=p.P;p.add(L(L(np.maximum(np.abs(P[1])-.013,0),P[2])-.012,P[0])-.0048,IRON);return p.mesh(160,M,3)
# ───────── the unlit knight: a crown of dead candles and a cold visor over the knight's own armour
def n_head():
    p=Part('nhead',(-.24,-.12,-.24),(.24,.62,.24),.0068);P=p.P
    h=ell(at(P,0,.13,.0),.112,.16,.135);h=smax(h,-(P[1]+.03),.012);h=smax(h,np.abs(P[0])*.95+P[2]*.5-.13,.01);p.add(h,IRON);q=mx(P)
    p.cut(box(rot(at(q,.036,.135,.12),'z',-9),.034,.009,.07,.002));p.cut(np.maximum(box(at(P,0,.05,.13),.006,.07,.06,.002),-9))
    p.add(ell(at(P,0,.135,.045),.08,.024,.05),EMBER);p.add(smax(np.abs(P[0])-.008,np.abs(ell(at(P,0,.135,0),.108,.175,.15))-.008,.003),STEEL)
    p.add(np.maximum(np.abs(L(P[0]/1.,P[2]/1.12)-.118)-.009,np.abs(P[1]-.225-.012*np.cos(np.arctan2(P[0],P[2])*8))-.026),BRASS)
    r=np.random.default_rng(4)
    for k in range(9):
        a=k*6.283/9+.35;x,z=np.sin(a)*.118,np.cos(a)*.132;t=.05+.11*r.random()+(.06 if k in(0,8) else 0);top=(x*1.2,.25+t,z*1.2);p.add(cap(P,(x,.22,z),top,.026,.022),WAX)
        for d in range(2):b=r.uniform(-.4,.4);p.add(cap(P,(x*1.08+.012*np.sin(b),.25+t*.6,z*1.08),(x*1.1,.19-.06*r.random(),z*1.1),.0125,.009),WAX,.01)
        p.add(cap(P,top,(top[0],top[1]+.02,top[2]),.003),IRON)
    p.disp(.002*fbm(P,30,3,7),[IRON]);return p.mesh(13000,M,107)
def n_pauldron():
    p=Part('npaul',(-.24,-.2,-.22),(.24,.32,.22),.0082);P=p.P
    for i in range(3):y=.03-.06*i;r=.155-.012*i;p.add(smax(np.abs(ell(at(P,0,y,0),r,.12,r))-.0085,-(P[1]-y+.015),.006),IRON)
    for k in range(4):a=-.9+k*.6;p.add(cap(P,(.1*np.cos(a)+.02,.09,.11*np.sin(a)),(.19*np.cos(a)+.03,.2+.05*np.cos(a*2),.17*np.sin(a)),.018,.003),STEEL)
    p.disp(.003*fbm(P,24,3,8),[IRON]);return p.mesh(6000,M,108)
# ───────── the wax saint (3.3 m): a robe of poured wax that never touches the floor
def drips(P,seed,f=9,a=.05):
    t=np.arctan2(P[0],P[2]);return a*(np.sin(t*f+seed)*.5+.5)*(np.sin(t*f*2.3+seed*2)*.3+.7)
def wpart(name,lo,hi,vox,fn,tris,seed,amp=.018):
    p=Part(name,lo,hi,vox);p.scale=1.7;fn(p,p.P);P=p.P;stretch=np.stack([P[0],P[1]*.28,P[2]]);p.disp(amp*1.6*fbm(stretch,7,3,seed)+amp*.4*fbm(P,16,3,seed+3),[WAX])
    c=np.maximum(np.maximum(np.abs(fbm(np.stack([P[0],P[1]*.45,P[2]]),3.1,3,seed+8))-.012,np.abs(p.d)-.04),(.34-noise(P,1.3,seed+5))*.3);w=(-c>p.d)&(p.m==WAX);p.d=np.where(p.m==WAX,np.maximum(p.d,-c),p.d).astype(np.float32);p.m=np.where(w,EMBER,p.m);return p.mesh(tris,M,seed)
def candle(p,x,y,z,h,r=.035):
    P=p.P;p.add(cap(P,(x,y,z),(x,y+h,z),r*1.1,r),WAX,.02);p.add(ell(at(P,x,y+h+r*.7,z),r*.42,r*1.5,r*.42),WICK)
    for k in range(3):a=k*2.1+x*9;p.add(cap(P,(x+r*np.sin(a),y+h-.02,z+r*np.cos(a)),(x+r*1.15*np.sin(a),y+h*(.3+.2*k%1),z+r*1.15*np.cos(a)),r*.3,r*.22),WAX,.01)
def s_gown(p,P):
    a=np.arctan2(P[0],P[2]);y=P[1];r=np.interp(y,[-1.55,-1.2,-.6,-.1,.12],[.8,.66,.44,.3,.24]);f=.09*np.sin(a*9+1.3*np.sin(y*2))*np.clip(-y*.9,0,1)+.035*np.sin(a*21+y*3)*np.clip(-y,0,1)
    d=(L(P[0],P[2]/.9)-r-f)*.62;hem=-(y+1.42+.24*np.sin(a*7+1)+.13*np.sin(a*17)+.06*np.sin(a*31));p.add(smax(smax(d,y-.12,.03),hem*.7,.04),WAX);p.cut(np.maximum(d+.07,y+.5))
    p.add(ell(at(P,0,-.95,0),.3,.42,.28),EMBER)
    p.add(chain(P,[(-.33,-.05,.1),(-.1,-.16,.3),(.2,-.12,.27),(.34,.0,.05)],.045,.014,.085),BRASS)
def s_chest(p,P):
    c=ell(at(P,0,.34,0),.27,.42,.2);c=smin(c,cap(P,(-.36,.62,-.02),(.36,.62,-.02),.12),.14);p.add(c,WAX)
    for i in range(4):y=.2+.105*i;p.cut(np.maximum(np.abs(P[1]-y-.05*np.cos(P[0]*8))-.017,np.maximum(np.abs(P[0])-.2,.06-P[2])),.015)
    p.add(ell(at(P,0,.36,.05),.19,.24,.12),EMBER)
    for x,z,h in((-.42,-.06,.3),(-.31,-.13,.46),(-.5,.02,.2),(.42,-.06,.34),(.3,-.14,.5),(.51,.03,.18),(-.15,-.2,.36),(.13,-.2,.42)):candle(p,x,.66,z,h,.038)
    p.add(cap(P,(0,.62,0),(0,.86,.05),.085,.07),WAX,.05)
def s_head(p,P):
    p.add(ell(at(P,0,.16,.02),.125,.185,.145),WAX);p.add(ell(at(P,0,.02,.06),.075,.07,.075),WAX,.05);q=mx(P);p.cut(ell(at(q,.05,.17,.15),.032,.022,.05),.02)
    for x in(-.05,.05):p.add(cap(P,(x,.16,.13),(x*1.15,-.14,.12),.014,.009),WAX,.015)       # wax tears over the eyes
    p.cut(ell(at(P,0,.03,.14),.035,.016,.04),.01);a=np.arctan2(P[0],P[2])
    v=np.abs(ell(at(P,0,.17,-.04),.175,.24,.19)+.012*np.sin(a*13))-.012;v=smax(v,-ell(at(P,0,.1,.2),.13,.22,.17),.02);v=smax(v,-(P[1]+.2+.06*np.sin(a*11)),.02);p.add(v,WAX)
    p.add(np.maximum(torus(rot(at(P,0,.3,-.16),'x',90),.36,.015),-9),BRASS);p.add(torus(rot(at(P,0,.3,-.16),'x',90),.27,.008),BRASS)
    for k in range(11):
        t=(k-5)*.36;x,y=np.sin(t)*.36,.3+np.cos(t)*.36;p.add(cap(P,(x,y,-.16),(x*1.22,.3+(y-.3)*1.22+.02,-.16),.021,.018),WAX,.01);p.add(ell(at(P,x*1.3,.3+(y-.3)*1.3+.03,-.16),.011,.034,.011),WICK)
def s_uarm(p,P):
    p.add(cap(P,(0,0,0),(0,-.5,0),.075,.05),WAX);a=np.arctan2(P[0],P[2]);y=P[1];s=(L(P[0],P[2])-np.interp(y,[-.62,-.3,0],[.2,.14,.11])-.02*np.sin(a*7))*.7;p.add(smax(np.abs(s)-.014,np.maximum(y-.02,-(y+.5+.09*np.sin(a*5)+.05*np.sin(a*13))),.02),WAX)
def s_farm(p,P):
    p.add(cap(P,(0,0,0),(0,-.5,0),.045,.032),WAX);p.add(ell(at(P,0,-.55,.01),.055,.07,.035),WAX,.03)
    for i in range(4):
        x=-.045+.03*i;p.add(cap(P,(x,-.59,.01),(x*1.5,-.75,.05),.0145,.012),WAX,.01);p.add(cap(P,(x*1.5,-.75,.05),(x*1.8,-.93-.02*(i%2),.03),.012,.005),WAX)
    p.add(cap(P,(.05,-.53,.02),(.1,-.66,.07),.014,.007),WAX,.01);p.add(torus(at(P,0,-.44,0),.045,.012),BRASS)
# ───────── the chained hound (1.9 m at the shoulder)
def hpart(name,lo,hi,vox,fn,tris,seed,amp=.03):
    p=Part(name,lo,hi,vox);p.scale=1.9;fn(p,p.P);P=p.P;p.disp(amp*fbm(P,5,4,seed)+.005*np.sin(P[1]*42+7*fbm(P,3.5,2,seed)),[HIDE]);p.disp(.012*fbm(P,9,4,seed+2),[BONE])
    c=np.maximum(np.maximum(np.abs(fbm(P,2.4,3,seed+8))-.016,np.abs(p.d)-.05),(.36-noise(P,1.1,seed+5))*.3);w=(-c>p.d)&(p.m==HIDE);p.d=np.where(p.m==HIDE,np.maximum(p.d,-c),p.d).astype(np.float32);p.m=np.where(w,EMBER,p.m);return p.mesh(tris,M,seed)
# body frame: z forward, y up, joint at the shoulders
def d_chest(p,P):
    c=ell(at(P,0,-.05,-.1),.44,.56,.66);c=smin(c,cap(P,(0,.12,.1),(0,.3,.62),.3,.21),.2);p.add(c,HIDE)
    for i in range(5):
        z=-.52+.17*i;t=rot(at(P,0,-.08,z),'x',82);p.add(np.maximum(torus(np.stack([t[0]/.92,t[1],t[2]]),.5-.04*abs(i-2.5),.034),P[1]-.36),BONE,.03)
    p.cut(np.maximum(ell(at(P,0,-.27,-.2),.6,.15,.33),-9),.05);p.add(ell(at(P,0,-.18,-.18),.34,.32,.42),EMBER)
    for i in range(7):z=-.6+.2*i;p.add(cap(P,(0,.42+.02*i,z),(0,.66+.09*np.sin(i*.6),z-.12),.055,.012),BONE,.04)
    for i in range(30):t=i*2.4;u=.72+.28*np.sin(i*5.1);p.add(cap(P,(.27*np.sin(t),.3+.27*np.cos(t),.3),(.43*np.sin(t)*u,.26+.44*np.cos(t)*u,.02),.06,.006),HIDE,.03)
    p.add(torus(rot(at(P,0,.3,.55),'x',62),.27,.055),RUST);rivets(p,[(.32*np.cos(t),.3+.3*np.sin(t)*.47,.55+.3*np.sin(t)*-.88) for t in np.arange(0,6.28,.5)],.034,RUST)
    p.add(chain(P,[(.2,.5,.42),(.5,.3,.0),(.46,.0,-.45),(.2,.34,-.62)],.075,.022,.135),RUST)
def d_hips(p,P):
    c=ell(at(P,0,-.02,-.18),.33,.36,.46);c=smin(c,cap(P,(0,.03,.45),(0,.0,-.1),.24,.27),.15);p.add(c,HIDE)
    for i in range(4):z=.35-.2*i;p.add(cap(P,(0,.28,z),(0,.46-.04*i,z-.1),.045,.01),BONE,.03)
    p.add(torus(rot(at(P,0,.0,.22),'x',84),.33,.04),RUST)
def d_head(p,P):
    # skull with a bronze bell-mouth fused over the brow
    q0=mx(P);h=ell(at(P,0,.06,.12),.24,.21,.3);h=smin(h,cap(P,(0,-.01,.3),(0,-.05,.53),.165,.125),.1);h=smin(h,ell(at(q0,.15,.0,.2),.11,.13,.17),.06);p.add(h,BONE);q=mx(P)
    p.cut(ell(rot(at(q,.13,.1,.36),'z',-24),.065,.036,.11),.02);p.add(ell(at(q,.12,.095,.29),.038,.03,.04),EMBER);p.cut(ell(at(q,.045,.03,.655),.026,.034,.06),.012);p.add(cap(P,(0,.17,.3),(0,.07,.6),.05,.035),BONE,.05);[p.cut(np.maximum(np.abs(P[2]-.42-.05*k-.12*np.abs(P[0]))-.007,.03-P[1]),.01) for k in range(3)];p.cut(np.maximum(np.abs(P[1]+.13)-.03,.25-P[2]),.02)
    for s in(-1,1):
        for i in range(6):z=.24+.068*i;x=.15-.012*i;p.add(cap(P,(s*x,-.1,z),(s*x*.97,-.2-(.12 if i==4 else 0),z+.02),.026,.004),BONE)
        p.add(cap(P,(s*.17,.18,-.02),(s*.3,.33,-.2),.06,.035),BONE,.04);p.add(cap(P,(s*.3,.33,-.2),(s*.36,.52,-.12),.036,.006),BONE,.02);p.add(np.maximum(ell(rot(at(P,s*.27,.1,-.16),'z',s*-50),.03,.2,.09),-9),HIDE,.03)
    p.add(np.maximum(np.maximum(np.abs(ell(at(P,0,.1,.06),.27,.24,.33))-.022,-(P[1]-.1-.06*np.sin(P[0]*22)-.3*np.maximum(0,P[2]-.2))),-(P[2]+.24)),BRONZE)
    p.add(cap(P,(0,.0,-.3),(0,.04,.05),.2,.17),HIDE,.08)
def d_jaw(p,P):
    for s in(-1,1):
        p.add(cap(P,(s*.15,.02,0),(s*.08,-.04,.36),.055,.046),BONE)
        for i in range(5):z=.12+.062*i;x=s*(.13-.012*i);p.add(cap(P,(x,-.02,z),(x,.1+(.09 if i==4 else 0),z+.01),.022,.004),BONE)
    p.add(ell(at(P,0,-.04,.37),.1,.055,.08),BONE,.04);p.add(ell(at(P,0,-.0,.18),.08,.025,.18),EMBER)
def d_fup(p,P):p.add(cap(P,(0,.05,0),(0,-.62,-.06),.19,.105),HIDE);p.add(ell(at(P,0,.04,.02),.2,.26,.24),HIDE,.08);p.add(torus(at(P,0,-.42,-.03),.125,.03),RUST)
def d_flo(p,P):
    p.add(cap(P,(0,0,0),(0,-.62,.05),.1,.075),HIDE);p.add(cap(P,(0,.02,-.06),(0,-.55,.0),.04,.03),BONE,.03);p.add(ell(at(P,0,-.7,.12),.13,.085,.2),HIDE,.05)
    for i in range(4):x=-.09+.06*i;p.add(cap(P,(x,-.7,.24),(x*1.2,-.76,.4),.034,.008),BONE,.01)
    p.add(torus(at(P,0,-.3,.02),.1,.032),RUST)
def d_hup(p,P):p.add(cap(P,(0,.05,0),(0,-.5,.16),.2,.1),HIDE);p.add(ell(at(P,0,-.06,.02),.18,.3,.26),HIDE,.07)
def d_hlo(p,P):
    p.add(cap(P,(0,0,0),(0,-.4,-.26),.095,.06),HIDE);p.add(cap(P,(0,-.4,-.26),(0,-.72,-.1),.058,.055),HIDE,.04);p.add(ell(at(P,0,-.8,.0),.11,.075,.18),HIDE,.05)
    for i in range(3):x=-.07+.07*i;p.add(cap(P,(x,-.8,.12),(x*1.2,-.85,.27),.03,.008),BONE,.01)
def d_tail(p,P):
    p.add(chain(P,[(0,0,0),(0,-.05,-.4),(0,-.3,-.75),(0,-.75,-1.0),(0,-1.0,-1.35)],.07,.022,.13),RUST);p.add(cap(P,(0,.02,.05),(0,-.04,-.35),.09,.03),HIDE);p.add(np.maximum(prof(rot(at(P,0,-1.05,-1.4),'x',30),[-.16,-.12,0,.1,.14],[.14,.13,.09,.07,.02]),-9),BRONZE)
# ───────── what the other ash folk carry
def e_cap():   # candle snuffer worn as a helmet
    p=Part('snufcap',(-.16,-.02,-.17),(.16,.5,.17),.0062);P=p.P;p.add(np.maximum(prof(P,[.06,.1,.4,.46],[.135,.125,.03,.012],1,1.08),-prof(P,[.0,.1,.36],[.125,.112,.02],1,1.08)),BRONZE);p.add(torus(np.stack([P[0],P[1]-.075,P[2]/1.08]),.134,.009),BRASS);p.add(ell(at(P,0,.47,0),.02,.025,.02),BRASS);q=mx(P);p.cut(box(at(q,.04,.13,.13),.026,.01,.08,.002));p.disp(.004*fbm(P,16,3,5));return p.mesh(3000,M,111)
def e_pole():
    p=Part('snufpole',(-.09,-.75,-.1),(.09,1.05,.2),.0082);P=p.P;pole(p,-.7,.85,.014,RUST);p.add(np.maximum(prof(at(P,0,0,.1),[.72,.76,.94,.99],[.075,.07,.016,.006]),-prof(at(P,0,0,.1),[.68,.76,.9],[.066,.06,.008])),BRONZE);p.add(cap(P,(0,.85,0),(0,.98,.09),.012,.01),RUST);return p.mesh(2600,M,112)
def e_hood():
    p=Part('casthood',(-.2,-.14,-.24),(.2,.42,.2),.0072);P=p.P;a=np.arctan2(P[0],P[2]);h=np.abs(ell(at(P,0,.13,-.02),.135,.185,.155)+.006*np.sin(a*9))-.009;h=smax(h,-ell(at(P,0,.1,.15),.1,.15,.14),.012);h=smax(h,-(P[1]+.09+.03*np.sin(a*9)),.006);p.add(h,CLOTH)
    for s in(-1,1):
        p.add(cap(P,(s*.09,.22,.0),(s*.16,.33,-.04),.02,.014),BONE,.01);p.add(cap(P,(s*.16,.33,-.04),(s*.13,.41,.03),.014,.003),BONE,.01)
    return p.mesh(3600,M,113)
def e_blades():
    p=Part('runblade',(-.04,-.5,-.1),(.04,.04,.14),.0056);P=p.P;p.add(single(np.stack([P[0],-P[1],P[2]]),[.02,.2,.46],[-.03,-.02,.07],[.02,.04,.08],.01),RUST);p.add(torus(at(P,0,-.02,0),.03,.01),LEA);return p.mesh(1500,M,114)
def rag():
    p=Part('collar',(-.32,-.2,-.24),(.32,.2,.24),.0095);P=p.P;a=np.arctan2(P[0],P[2]);c=np.abs(ell(P,.26,.14,.19)+.014*np.sin(a*9))-.009;p.add(smax(smax(c,-(P[1]+.05+.06*np.sin(a*7)+.03*np.sin(a*17)),.006),-(L(P[0],P[2])-.09),.01),CLOTH);return p.mesh(2600,M,115)
W=[(f,(i,)) for f in(w_sword,w_great,w_dagger,w_spear,w_axe,w_mace,w_scythe,w_flailh) for i in range(3)]+[(w_flail,(0,)),(ringlet,())]
SETS=dict(arms=W,
 unlit=[(n_head,()),(n_pauldron,())],
 saint=[(wpart,('gown',(-1.05,-1.95,-1.0),(1.05,.2,1.0),.0245,s_gown,17000,121)),(wpart,('chest',(-.64,-.12,-.36),(.64,1.28,.36),.0135,s_chest,17000,122,.012)),(wpart,('head',(-.52,-.36,-.3),(.52,.85,.32),.0105,s_head,16000,123,.007)),(wpart,('uarmL',(-.27,-.68,-.27),(.27,.12,.27),.0098,s_uarm,5000,124,.01)),(wpart,('farmL',(-.14,-1.0,-.1),(.16,.08,.14),.0062,s_farm,6000,125,.005))],
 hound=[(hpart,('chest',(-.66,-.85,-.95),(.66,.95,1.0),.0205,d_chest,20000,131)),(hpart,('hips',(-.45,-.5,-.75),(.45,.6,.8),.017,d_hips,9000,132)),(hpart,('head',(-.5,-.4,-.55),(.5,.58,.78),.0135,d_head,17000,133,.012)),(hpart,('jaw',(-.2,-.16,-.1),(.2,.24,.62),.0085,d_jaw,6000,134,.008)),(hpart,('fupL',(-.3,-.8,-.32),(.3,.4,.34),.0135,d_fup,5000,135)),(hpart,('floL',(-.2,-.86,-.2),(.2,.14,.48),.0105,d_flo,6000,136,.02)),(hpart,('hupL',(-.28,-.7,-.36),(.28,.4,.38),.0135,d_hup,5000,137)),(hpart,('hloL',(-.18,-.94,-.42),(.18,.14,.34),.0105,d_hlo,5500,138,.02)),(hpart,('tail',(-.2,-1.35,-1.65),(.2,.16,.18),.0135,d_tail,7000,139,.01))],
 folk=[(e_cap,()),(e_pole,()),(e_hood,()),(e_blades,()),(rag,())])
def run(t): return t[0](*t[1])
if __name__=='__main__':
    for n in sys.argv[1:] or SETS:
        with ProcessPoolExecutor(4) as ex: pack(f'../assets/{n}.bin',list(ex.map(run,SETS[n])))
