"""Makes the three recoloured posters from public/art/arena.webp. Needs numpy and Pillow.
Run from the arena folder: python3 scripts/recolour-art.py
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
src=Image.open('public/art/arena.webp').convert('RGB'); W,H=src.size
a=np.asarray(src).astype(float)/255
r,g,b=a[...,0],a[...,1],a[...,2]
mx,mn=a.max(-1),a.min(-1); sat=np.where(mx>0,(mx-mn)/np.maximum(mx,1e-6),0)
lum=.2126*r+.7152*g+.0722*b
warm=np.clip((sat-.42)/.22,0,1)*(r>b)*np.clip((mx-.12)/.2,0,1)      # gold leaf and lamps
cool=np.clip((sat-.35)/.25,0,1)*(b>r)
sm=lambda m:np.asarray(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.1))).astype(float)/255
warm,cool=sm(warm),sm(cool)
def mix(x,y,m): return x*(1-m[...,None])+y*m[...,None]
def col(c): return np.array([int(c[i:i+2],16) for i in(1,3,5)])/255
def save(x,n,q):
    Image.fromarray((np.clip(x,0,1)*255).astype('uint8')).save('public/art/'+n,quality=q,method=6)
# Redlight: ink, paper and one red
L=np.clip((lum-.035)/.80,0,1); L=L*L*(3-2*L)*.55+L*.45
yy,xx=np.mgrid[0:H,0:W]; t=np.pi/4; p=5.2
u=(xx*np.cos(t)+yy*np.sin(t))*2*np.pi/p; v=(-xx*np.sin(t)+yy*np.cos(t))*2*np.pi/p
dots=(np.cos(u)+np.cos(v))/4+.5
mid=np.clip(1-abs(L-.38)/.34,0,1)*.30
L=np.clip(L+(dots-.5)*mid*.55,0,1)
ink=col('#0a0a0b')+(col('#faf9f5')-col('#0a0a0b'))*L[...,None]
red=col('#ff2239')*np.clip(lum*1.9+.12,0,1)[...,None]+np.clip(lum-.62,0,1)[...,None]*.9
x=mix(ink,red,warm)
# the red thread: in from the left, through the spark between the rivals, out to the right
S=2; K=W/2000
P=[(-40,470),(230,590),(640,630),(1010,628),(1270,560),(1345,440),(1377,318),(1392,190),(1440,70),(1530,-40)]
def cat(P,n=80):
    o=[];Q=[P[0]]+P+[P[-1]]
    for i in range(1,len(Q)-2):
        p0,p1,p2,p3=map(np.array,Q[i-1:i+3])
        for s in np.linspace(0,1,n): o.append(tuple(.5*((2*p1)+(p2-p0)*s+(2*p0-5*p1+4*p2-p3)*s*s+(3*p1-p0-3*p2+p3)*s**3)*K*S))
    return o
im=Image.new('L',(W*S,H*S)); ImageDraw.Draw(im).line(cat(P),fill=255,width=int(3.4*S*K),joint='curve')
im=im.resize((W,H),Image.LANCZOS); line=np.asarray(im)/255.
glow=np.asarray(im.filter(ImageFilter.GaussianBlur(9)))/255.
cx,cy=1377*K,318*K; d=np.hypot(xx-cx,yy-cy)
near=np.exp(-(d/(150*K))**2)
x=x+col('#ff2239')*(np.clip(glow*1.1,0,.5)+near*.5)[...,None]
x=mix(x,np.broadcast_to(col('#ff2239'),x.shape),line*.95)
core=np.clip(np.exp(-(d/(17*K))**2)*1.3,0,1); x=mix(x,np.broadcast_to(col('#fff0e0'),x.shape),core)
save(x,'arena-redlight.webp',80)
# Mind Palace: same gold leaf, teal turned to moonlit lavender on true black
gray=np.clip((lum-.04)/.9,0,1)[...,None]
lav=col('#b7a4e8')*np.clip(lum*2.3-.10,0,1)[...,None]
x=mix(a*.9+gray*.05,lav,cool); x=x*np.clip((lum-.012)/.05,0,1)[...,None]
save(x,'arena-palace.webp',78)
# After Hours: violet shadow, rose light
vio=col('#0b0912')+(col('#b79bea')-col('#0b0912'))*np.clip(lum*2.2-.08,0,1)[...,None]
base=col('#0b0912')+(col('#f5eef3')-col('#0b0912'))*np.clip((lum-.03)/.85,0,1)[...,None]
rose=col('#f58aa8')*np.clip(lum*1.6+.12,0,1)[...,None]+np.clip(lum-.6,0,1)[...,None]*.8
x=mix(mix(base,vio,cool),rose,warm); save(x,'arena-hours.webp',78)
