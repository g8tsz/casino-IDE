"""Builds assets/bmb-logo.svg: the Blood Moon Ball nameplate, pixel by pixel from the game's display font."""
from PIL import Image, ImageDraw, ImageFont
import math
W,H=148,48
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent.parent
font=ImageFont.truetype(str(ROOT/'frontend/assets/bmb-display.ttf'),16)
px={}
def text(s,x,y):
    im=Image.new('L',(160,30),0); d=ImageDraw.Draw(im); d.text((0,0),s,font=font,fill=255)
    bb=im.getbbox(); top=bb[1]; hgt=bb[3]-bb[1]
    for yy in range(bb[1],bb[3]):
        for xx in range(bb[0],bb[2]):
            if im.getpixel((xx,yy))>110:
                px[(x+xx,y+yy-top)]='#ffd8de' if (yy-top)<hgt*.38 else '#ec3a52'
    return bb[2]-bb[0]
w1=text('BLOOD',46,7); w2=text('MOON BALL',46+12,26)
# icon: a blood moon with a bat across it
cx,cy,r=22,22,11
for y in range(cy-r,cy+r+1):
    for x in range(cx-r,cx+r+1):
        d=math.hypot(x+.5-cx,y+.5-cy)
        if d<=r: px[(x,y)]='#7a1020' if d>r-1.2 else ('#ff6a5a' if (x-cx)+(y-cy)<-6 else '#d8283a')
for (x,y,rr) in [(18,18,2),(26,25,2.5),(24,15,1.5)]:
    for yy in range(int(y-rr),int(y+rr)+1):
        for xx in range(int(x-rr),int(x+rr)+1):
            if math.hypot(xx+.5-x,yy+.5-y)<=rr: px[(xx,yy)]='#a8182c'
bat=["1000000000001","1100000000011","1110011001111","1111111111111","0111111111110","0011111111100","0001101011000","0000100010000"]
for j,row in enumerate(bat):
    for i,c in enumerate(row):
        if c=='1': px[(16+i,24+j)]='#14060c'
for (x,y) in [(18,26),(26,26)]: px[(x,y)]='#ff3a4a'
out=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 148 48" shape-rendering="crispEdges">',
     '<path fill="#1c0710" d="M8 0H140V4H148V44H140V48H8V44H0V4H8Z"/>',
     '<path fill="none" stroke="#8a2a3c" d="M8 2H140V6H146V42H138V46H10V42H2V6H8Z"/>']
for (x,y),c in sorted(px.items(),key=lambda k:(k[0][1],k[0][0])):
    out.append(f'<rect x="{x}" y="{y}" width="1" height="1" fill="{c}"/>')
out.append('</svg>')
open(ROOT/'frontend/assets/bmb-logo.svg','w').write(''.join(out))
print('logo', len(px), w1, w2)
