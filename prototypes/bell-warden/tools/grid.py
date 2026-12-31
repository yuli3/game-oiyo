import sys
from PIL import Image
n=int(sys.argv[2]);im=[Image.open('/tmp/shots/'+x+'.png').convert('RGB') for x in sys.argv[3:]];w,h=im[0].size;r=-(-len(im)//n);W=Image.new('RGB',(w*n,h*r))
for k,i in enumerate(im):W.paste(i,((k%n)*w,(k//n)*h))
W.save('/tmp/shots/'+sys.argv[1]+'.png')
