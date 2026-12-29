import json,gzip,numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as nd
W,H=4096,2048
S=2
im=Image.new('L',(W*S,H*S),0); d=ImageDraw.Draw(im)
pt=lambda r:[((x+180)/360*W*S,(90-y)/180*H*S) for x,y in r]
for poly in json.load(open('land.json')):
    def un(r):
        o=[list(r[0])]
        for x,y in r[1:]:
            while x-o[-1][0]>180: x-=360
            while x-o[-1][0]<-180: x+=360
            o.append([x,y])
        return o
    ring=un(poly[0])
    if abs(ring[-1][0]-ring[0][0])>300: ring+= [[ring[-1][0],-90],[ring[0][0],-90]]
    for off in (-360,0,360):
        d.polygon(pt([[x+off,y] for x,y in ring]),fill=255)
        for h in poly[1:]: d.polygon(pt([[x+off,y] for x,y in un(h)]),fill=0)
cover=np.asarray(im.resize((W,H),Image.BOX),float)/255
land=cover>=.5; land[int(172.5/180*H):]=True
P='node_modules/three-globe/example/img/'
topo=np.asarray(Image.open(P+'earth-topology.png').resize((W,H),Image.BICUBIC),float)
topo=nd.gaussian_filter(topo,1.2,mode='wrap')
print('topo max',topo.max(),'himalaya',topo[int((90-28)/180*H),int((180+86.9)/360*W)],'andes',topo[int((90+32.6)/180*H),int((180-70)/360*W)],'kansas',topo[int((90-38.5)/180*H),int((180-98)/360*W)],'sahara',topo[int((90-23)/180*H),int((180+10)/360*W)])
wrap=lambda a:np.concatenate([a[:,-64:],a,a[:,:64]],1)
din=nd.distance_transform_edt(wrap(land))[:,64:-64]; dout=nd.distance_transform_edt(wrap(~land))[:,64:-64]
# real metres / 100. Coasts ramp up from the beach; the sea floor falls away to 16 m deep.
elev=topo/255*64
h=np.where(land,np.minimum(elev,din*4)+np.minimum(din,3)*.35+.15,-np.minimum(dout*1.6,16)+.3)
code=np.clip(np.round(np.sign(h)*np.sqrt(np.abs(h)/90)*127)+128,0,255).astype(np.uint8)
# biome from satellite colour and latitude
b=Image.open(P+'earth-blue-marble.jpg').convert('RGB').resize((2048,1024),Image.BOX)
rgb=nd.gaussian_filter(np.asarray(b,float),(1.2,1.2,0)); r,g,bl=rgb[...,0],rgb[...,1],rgb[...,2]
lat=np.abs(90-(np.arange(1024)+.5)/1024*180)[:,None]*np.ones((1,2048))
rs=np.random.RandomState(4); lat=lat+nd.gaussian_filter(rs.randn(1024,2048),14,mode='wrap')*260
br=(r+g+bl)/3; green=g-r
L=land.reshape(1024,2,2048,2).mean((1,3))>0
OC,ICE,TUN,BOR,FOR,GRA,DES,JUN,SAV=range(9)
o=np.full((1024,2048),GRA,np.uint8)
o[(green>-3)]=FOR
o[(green<=-3)&(br>70)]=GRA
o[(r-bl>45)&(br>112)]=DES
o[(r-bl>50)&(br>84)&(lat<34)&(lat>17)]=DES
o[(lat<24)&(green<=-3)&(br<=125)&(o!=DES)]=SAV
o[(lat<24)&(green>-6)&(br<72)]=JUN
up=np.asarray(Image.fromarray(elev.astype(np.float32)).resize((2048,1024),Image.BOX)); o[(o==JUN)&(up>11)]=FOR
o[(lat>50)&(br<90)&(o!=DES)]=BOR
o[(lat>62)&(br>=62)]=TUN; o[lat>70]=TUN
o[(br>165)&(lat>55)]=ICE; o[lat>79]=ICE; o[(90-(np.arange(1024)+.5)/1024*180)<-62]=ICE
o=nd.median_filter(o,5,mode='wrap')
# spread land classes a little out to sea so that coasts never read as ocean
raw=code.tobytes()+o.tobytes()
z=gzip.compress(raw,9); open('/home/claude/kamlesh-kd.github.io/earth2-server/client/earth.bin.gz','wb').write(z); print('gz MB',len(z)/1e6)
for n,la,lo in [('Kathmandu',27.7,85.3),('Pokhara',28.2,84),('NYC',40.7,-74),('Cairo',30,31.2),('Manaus',-3.1,-60),('Moscow',55.7,37.6),('Nairobi',-1.3,36.8),('Sydney',-33.9,151.2),('Kansas',38.5,-98),('Siberia',62,110),('Greenland',72,-40),('Paris',48.9,2.3),('Lhasa',29.6,91.1),('Kinshasa',-4.3,15.3),('Tokyo',35.7,139.7)]:
    y=(90-la)/180; x=(lo+180)/360; print(n,round(h[int(y*H),int(x*W)],1),o[int(y*1024),int(x*2048)],rgb[int(y*1024),int(x*2048)].round())
pal=np.array([[40,110,170],[240,245,250],[170,180,140],[60,110,80],[80,150,70],[150,190,90],[225,190,120],[30,120,50],[190,180,90]],np.uint8)
v=pal[o]; v[~L]=pal[0]; Image.fromarray(v).resize((1400,700)).save('/tmp/biome.png')
