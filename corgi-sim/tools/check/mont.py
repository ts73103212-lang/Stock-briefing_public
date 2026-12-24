import sys
from PIL import Image
D=__import__('os').path.dirname(__import__('os').path.abspath(__file__))+('/'+__import__('os').environ.get('SHOTS','shots')+'/')
ns=sys.argv[2:]; ims=[Image.open(D+n+'.png').convert('RGB') for n in ns]
h=max(i.height for i in ims); W=Image.new('RGB',(sum(i.width for i in ims)+12*(len(ims)-1),h),(90,90,90)); x=0
for i in ims: W.paste(i,(x,0)); x+=i.width+12
W.save(D+sys.argv[1]+'.png'); print(W.size)
