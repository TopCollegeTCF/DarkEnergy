"""Bake Eclipse City art and collisions from one set of placed PNG sprites.

Usage: python scripts/build-eclipse-route.py /path/to/Eclipse-City-Assets-v3
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance
import csv, hashlib, json, math, sys
from functools import lru_cache

repo=Path(__file__).resolve().parents[1]
if len(sys.argv)!=2:
    raise SystemExit(__doc__)
catalog=Path(sys.argv[1]).resolve()/'index.csv'
rows=[None,*csv.DictReader(catalog.open(encoding='utf-8-sig'))]
terrain=repo/'src/levels/data/level-02.json'
level=json.loads(terrain.read_text())
out=repo/'src/art/eclipse/route'
out.mkdir(parents=True,exist_ok=True)
W,H=level['width'],level['height']
density=1.5
px=lambda n:round(n*density)
size=(px(W),px(H))
back=Image.new('RGBA',size)
hard=Image.new('RGBA',size)
detail=Image.new('RGBA',size)
used={}

@lru_cache(maxsize=42)
def original(i):
    row=rows[i]
    path=(catalog.parent/row['sprite']).resolve()
    assert path.is_relative_to(catalog.parent) and path.suffix=='.png'
    with path.open('rb') as raw:
        assert hashlib.file_digest(raw,'sha256').hexdigest()==row['sha256']
        raw.seek(0)
        img=Image.open(raw).convert('RGBA')
    assert img.size==(int(row['width']),int(row['height']))
    used[i]={"sprite":row['sprite'],"sha256":row['sha256']}
    return img.crop(img.getbbox())

def scale(im,f):
    return im.resize((max(1,round(im.width*f)),max(1,round(im.height*f))),Image.Resampling.LANCZOS)

def opacity(im,a):
    dst=im.copy()
    dst.putalpha(im.getchannel('A').point(lambda alpha:round(alpha*a)))
    return dst

def sprite(i,width):
    im=original(i)
    im=scale(im,px(abs(width))/im.width)
    return im if width>=0 else im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)

def shade(im,tint,fade=1.):
    dim=ImageEnhance.Brightness(im.convert('RGB')).enhance(tint).convert('RGBA')
    dim.putalpha(im.getchannel('A').point(lambda alpha:round(alpha*fade)))
    return dim

def put(layer,i,x,y,w,a=1.,attach='bottom'):
    im=sprite(i,w)
    if layer is back and i not in (190,191,192,178):
        # Recessed stone and steel have depth via tone, not see-through walls.
        im=shade(im,.62+.29*a,.98)
    elif a<1:
        im=opacity(im,a)
    layer.alpha_composite(im,(px(x)-im.width//2,px(y)-(im.height if attach=='bottom' else 0)))

# Fine, low-contrast masonry in the foundation. The skyline shows through
# instead of rows of large identical rocks. The exact formed crest is solid.
bed=[
[(0,485),(80,485),(155,480),(240,485),(330,480),(449,485),(581,488),(704,485),
 (810,491),(930,487),(1033,488),(1131,492),(1260,489),(1410,487),(1480,487),(1518,487),
 (1650,490),(1740,485),(1740,548),(0,548)],
[(2140,479),(2232,477),(2340,483),(2452,478),(2539,472),(2635,468),
 (2715,469),(2743,485),(2744,546),(2140,546)],
[(3498,479),(3520,457),(3590,452),(3690,450),(3820,452),(3883,434),(3920,429),
 (4038,427),(4220,425),(4370,424),(4520,425),(4520,546),(3498,546)],
]
m=Image.new('L',size)
for points in bed:
    ImageDraw.Draw(m).polygon([(px(x),px(y)) for x,y in points],fill=255)
substrate=Image.new('RGBA',size,(33,27,42,255))
rock=original(99)
sx,sy,ss=round(rock.width*.44),round(rock.height*.48),round(min(rock.size)*.4)
swatch=rock.crop((sx,sy,sx+ss,sy+ss))
swatch=opacity(scale(swatch,px(94)/swatch.width),.57)
mirror=swatch.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
for i,x in enumerate(range(0,size[0],swatch.width)):
    for j,y in enumerate(range(px(423),size[1],swatch.height)):
        substrate.alpha_composite(swatch if (i+j)%2==0 else mirror,(x,y))
edging=Image.new('RGBA',size)
dr=ImageDraw.Draw(edging)
for points in bed:
    top=points[:-2]
    dr.line([(px(x),px(y)) for x,y in top],fill=(139,114,156,135),width=2)
    dr.line([(px(x),px(y+5)) for x,y in top],fill=(21,14,30,121),width=3)
substrate.alpha_composite(edging)
substrate.putalpha(m)
hard.alpha_composite(substrate)

# Background-only vignette pieces are softened; they are not in the mesh.
scenery=[
 (64,139,483,219,.54),(108,288,487,300,.55),(126,329,488,118,.56),
 (110,632,439,223,.64),(120,730,452,113,.61),
 (165,899,482,139,.55),(190,1410,514,290,.57),
 (113,1395,475,287,.57),(123,1004,491,124,.50),
 (151,1691,397,215,.54),(184,1722,414,164,.62),(142,1928,398,405,.67),
 (133,2250,475,307,.62),(63,2240,164,224,.64,'top'),
 (87,2555,423,164,.69),(115,2656,426,141,.54,'top'),
 (192,2915,553,389,.78),(191,3238,552,318,.66),(178,3030,558,432,.61),
 (169,3432,447,187,.57),(140,3549,446,276,.63),
 (167,3610,448,324,.56),(69,3752,448,162,.62),
 (151,3972,435,295,.61),(119,3934,451,112,.58),
 (164,4280,435,250,.91),(158,4455,435,344,.65)
]
for row in scenery:
    put(back,*row)

# Architecture continues visually below the deck, but the darker background
# piers leave the lit foreground flight corridor open.
def deck(i, x, top, width, body_height):
    art=sprite(i,width)
    probe=art.getchannel('A').resize((128,max(1,round(art.height*128/art.width))),Image.Resampling.BOX)
    first=0
    for y in range(min(probe.height,math.ceil(probe.height*.25))):
        line=probe.crop((0,y,128,y+1))
        if sum(v>131 for v in line.getdata())>=76:
            first=round(y*art.height/probe.height)
            break
    art=art.crop((0,first,art.width,art.height))
    hh=min(art.height,px(body_height))
    left=px(x)-art.width//2
    if art.height>hh:
        back.alpha_composite(shade(art.crop((0,hh,art.width,art.height)),.71,.97),(left,px(top)+hh))
    hard.alpha_composite(art.crop((0,0,art.width,hh)),(left,px(top)))

deck(138,1162,177,550,31)
deck(64,1788,209,424,35)
deck(62,2370,381,172,26)

# In the path, each ledge, rock, pipe and ruined wall is one real sprite.
# Their complete opaque silhouettes, not their surrounding boxes, are solid.
forms=[
 (91,453,486,99),(104,655,430,310,1.,'top'),(95,857,486,94),
 (102,1260,425,390,1.,'top'),(93,1432,489,126),
 (67,1945,395,406,1.,'top'),(99,2210,479,145),(96,2635,484,166),
 (182,2902,406,180,1.,'top'),(180,3130,365,164,1.,'top'),
 (183,3313,320,126,1.,'top'),(103,3193,481,211,1.,'top'),
 (94,3587,449,138),(141,3665,237,259),(92,3862,447,93),
 (128,4063,212,125,1.,'top'),
]
for row in forms:
    put(hard,*row)
for x in (2288,2390,2492,2594):
    put(hard,65,x,145,129,1.,'top')

# Small tufts are not obstacles: decoration may overlap rock edges without
# turning every twig or dangling leaf into a hard collider.
for row in [(19,629,434,226,.69),(118,715,445,68,.76),(124,899,493,91,.76),
            (125,1790,414,103,.62),(184,2607,423,127,.56),
            (184,2898,411,118,.61),(124,3080,372,89,.63),(124,3288,338,91,.59),
            (118,3921,434,135,.62),(121,4493,428,150,.61)]:
    put(detail,*row)

# Compile the alpha mask into short convex strips. Comparing both sides and
# the middle prevents a trapezoid from covering a gap or joining two arches.
mask=hard.getchannel('A').resize((W,H),Image.Resampling.BOX)
pix=mask.load()
threshold=128
def intervals(x):
    runs=[]
    begin=None
    for y in range(H):
        solid=pix[x,y]>=threshold
        if solid and begin is None:
            begin=y
        elif not solid and begin is not None:
            if y-begin>=4: runs.append((begin,y))
            begin=None
    if begin is not None and H-begin>=4: runs.append((begin,H+10))
    return runs
columns=[intervals(i) for i in range(W)]
def mesh(x0,x1,out):
    left=columns[x0]; right=columns[x1-1]; mid=columns[(x0+x1-1)//2]
    n=x1-x0
    fit=len(left)==len(right)==len(mid) and all(
        max(a,c,e)<min(b,d,f) and
        max(abs(a-c),abs(b-d))<=max(6,1.35*n) and
        max(abs((a+c)/2-e),abs((b+d)/2-f))<=2.25
        for (a,b),(c,d),(e,f) in zip(left,right,mid)
    )
    if not fit and n>2:
        pivot=(x0+x1)//2
        mesh(x0,pivot,out)
        mesh(pivot,x1,out)
    elif fit:
        for (a,b),(c,d) in zip(left,right):
            out.append((x0,x1,a,b,c,d))
    else:
        for a,b in mid:
            out.append((x0,x1,a,b,a,b))

def merge_runs(pieces):
    # Long flat areas are one body part rather than hundreds of tiny seams.
    lanes={}
    for p in pieces:
        a,b,tl,bl,tr,br=p
        if tl==tr and bl==br:
            lanes.setdefault((tl,bl),[]).append((a,b))
        else:
            yield p
    for (t,b),runs in lanes.items():
        starts,ends=runs[0]
        for x0,x1 in runs[1:]:
            if x0==ends:
                ends=x1
            else:
                yield (starts,ends,t,b,t,b)
                starts,ends=x0,x1
        yield (starts,ends,t,b,t,b)

chunks=[]
for x0 in range(0,W,226):
    x1=min(W,x0+226)
    q=[]
    for a in range(x0,x1,8):
        mesh(a,min(a+8,x1),q)
    shapes=list(merge_runs(q))
    if shapes: chunks.append({"x":x0,"quads":shapes})

# Compare emitted polygon occupancy at player scale with the underlying alpha.
mesh_image=Image.new('L',(W,H))
mesh_draw=ImageDraw.Draw(mesh_image)
for chunk in chunks:
    for x0,x1,a,b,c,d in chunk['quads']:
        mesh_draw.polygon([(x0,a),(x1-1,c),(x1-1,d-1),(x0,b-1)],fill=255)
hitmap=mesh_image.load()
tp=fp=fn=0
for y in range(H):
    for x in range(W):
        hit=hitmap[x,y]>0
        alpha=pix[x,y]>=threshold
        tp+=hit and alpha
        fp+=hit and not alpha
        fn+=alpha and not hit
assert tp/(tp+fp)>.96 and tp/(tp+fn)>.96,(tp,fp,fn)

back.alpha_composite(hard)
back.alpha_composite(detail)
layers=[]
for i,x in enumerate(range(0,W,1130)):
    end=min(x+1130,W)
    im=back.crop((px(x),0,px(end),back.height))
    key='district-'+str(i+1)
    im.save(out/(key+'.webp'),format='webp',quality=90,method=5,exact=False)
    layers.append({"key":key,"x":x,"y":0,"width":end-x})
(out/'layout.json').write_text(json.dumps({
 "levelId":level['id'],"density":density,"tiles":layers,"width":W,
 "levelSHA256":hashlib.sha256(terrain.read_bytes()).hexdigest(),
 "provenance":[used[k] for k in sorted(used)],
},ensure_ascii=False,indent=2)+'\n')
mesh_path=repo/'src/levels/data/eclipse-terrain.json'
mesh_path.write_text(json.dumps({"levelId":level["id"],"threshold":threshold,"chunks":chunks,
    "pixelCheck":{"precision":round(tp/(tp+fp),5),"recall":round(tp/(tp+fn),5)}},separators=(',',':'))+'\n')
print(f"{len(used)} original assets, {sum(len(c['quads']) for c in chunks)} convex shapes from alpha")
print(f"matching opaque pixels: precision {tp/(tp+fp):.3%}, recall {tp/(tp+fn):.3%}")
