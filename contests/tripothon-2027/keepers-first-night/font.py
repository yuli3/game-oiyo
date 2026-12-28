import glob,re
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.merge import Merger
t=set(open('src/text.js').read()+open('public/index.html').read()+''.join(map(chr,range(32,127)))+'“”‘’·…')
for w,o in(('400','k'),('700','kb')):
    parts=[];have=set()
    fs=sorted(glob.glob(f'node_modules/@fontsource/gowun-batang/files/*-{w}-normal*.woff2'),key=lambda f:('latin-' not in f or 'ext' in f,f))
    for i,f in enumerate(fs):
        ft=TTFont(f);c=set(ft.getBestCmap());need={ord(x) for x in t}&c-have
        if not need: continue
        have|=need;op=subset.Options();op.layout_features=['kern'];op.drop_tables+=['GSUB','GPOS','vhea','vmtx','VORG','GDEF','BASE'];s=subset.Subsetter(op);s.populate(unicodes=need);s.subset(ft);ft.flavor=None
        p=f'/tmp/kfn/part{i}.ttf';ft.save(p);parts.append(p)
    m=Merger().merge(parts);m.flavor='woff2';m.save(f'public/f/{o}.woff2');print(o,len(parts),sorted(chr(x) for x in {ord(x) for x in t}-have if x>32))
