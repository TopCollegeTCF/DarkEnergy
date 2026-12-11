"""Compose the artist's city structures in game coordinates.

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
density=1.5
px=lambda n:round(n*density)
world=Image.new('RGBA',(px(level['width']),px(level['height'])))
used={}

@lru_cache(maxsize=48)
def original(i):
    row=rows[i]
    path=(catalog.parent/row['sprite']).resolve()
    assert path.is_relative_to(catalog.parent) and path.suffix=='.png'
    with path.open('rb') as raw:
        assert hashlib.file_digest(raw,'sha256').hexdigest()==row['sha256']
        raw.seek(0)
        im=Image.open(raw).convert('RGBA')
    assert im.size==(int(row['width']),int(row['height']))
    used[i]={"sprite":row['sprite'],"sha256":row['sha256']}
    return im.crop(im.getbbox())

def scale(im,f):
    return im.resize((max(1,round(im.width*f)),max(1,round(im.height*f))),Image.Resampling.LANCZOS)
def opacity(im,a):
    im=im.copy()
    im.putalpha(im.getchannel('A').point(lambda alpha:round(alpha*a)))
    return im
def place(i,x,y,w,a=.95,anchor='bottom',dh=480):
    im=original(i)
    im=scale(im,min(px(abs(w))/im.width,px(dh)/im.height))
    if w<0: im=im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    if a<1: im=opacity(im,a)
    top=px(y)-(im.height if anchor=='bottom' else 0)
    world.alpha_composite(im,(px(x)-im.width//2,top))

# World-locked silhouettes animate behind the same camera as the real collision
# paths; their darker ground-contact ends are scenery, not invisible walls.
scenery=[
    # Overgrown outskirts and entrance span.
    (108,283,489,321,.80),(64,119,477,244,.60),(126,328,487,166,.8),
    (110,615,438,275,.82),(120,748,445,114,.85),
    (165,897,486,154,.75),(190,1410,514,290,.76),
    (113,1404,486,304,.72),(94,1430,488,214,.9),(123,1004,494,122,.78),
    # Pump station: drain, window bridge and the two offset pipes.
    (134,1791,225,475,.84,'top'),(151,1687,396,231,.72),(184,1722,414,168,.91),
    (142,1952,405,437,.93),(133,2248,478,323,.88),(63,2240,163,264,.96,'top'),

    (90,2608,481,174,.87),(87,2555,423,164,.94),(115,2656,425,144,.89,'top'),
    # Broken viaduct: solid crowns with fallen supports over the cascade.
    (192,2915,553,376,.92),(191,3238,552,318,.82),(178,3054,559,428,.68),

    (169,3432,447,187,.79),(140,3549,446,276,.88),
    # Hanging watchtower, old gate and final terrace.
    (167,3610,246,324,.86,'top'),(69,3740,448,193,.87),
    (151,3972,435,295,.86),(119,3934,451,112,.84),
    (164,4280,444,267,1),(158,4455,445,344,.93),(122,4428,436,117,.92),
]
for row in scenery:
    place(*row)

def cover(im,w,h,top=.54):
    a=scale(im,max(w/im.width,h/im.height))
    x=(a.width-w)//2
    y=round((a.height-h)*top)
    return a.crop((x,y,x+w,y+h))

# Collider faces. Source artwork never sets a collider: each face is trimmed
# to the exact published level rectangle, with plants and ruin arches behind.
profiles=[
 (99,'scree'),(98,'scree'),(99,'scree'),(98,'scree'),
 (104,'scree'),(127,'stone'),(102,'scree'),
 (62,'metal'),(67,'stone'),(65,'metal'),
 (64,'metal'),(96,'scree'),(104,'scree'),
 (106,'scree'),(107,'stone'),(103,'stone'),
 (150,'tower'),(77,'stone'),(138,'stone'),
]
assert len(profiles)==len(level['platforms'])
continuous={4:104,5:138,6:102,7:64,10:62,12:182,13:180,14:183,15:103,18:128}
facades={}
for idx,art_id in continuous.items():
    p=level['platforms'][idx]
    x,y=px(p['x']-p['width']/2),px(p['y']-p['height']/2)
    span_w=px(p['x']+p['width']/2)-x
    span_h=px(p['y']+p['height']/2)-y
    img=original(art_id)
    # Anchor the actual deck, not isolated decorative tips above it. This
    # places the sprite's continuous surface on the collision crown.
    alpha=img.getchannel('A')
    small=alpha.resize((160, max(1,round(img.height*160/img.width))),Image.Resampling.BOX)
    scan=min(small.height-1,round(small.height*.30))
    boundary=0
    limit=.60 if idx in (5,7,10,18) else .43
    for row in range(scan+1):
        if sum(v>132 for v in small.crop((0,row,small.width,row+1)).getdata())/small.width>=limit:
            boundary=row
            break
    crop_y=round(boundary*img.height/small.height)
    img=img.crop((0,crop_y,img.width,img.height))
    img=scale(img,span_w/img.width)
    if img.height>span_h:
        world.alpha_composite(opacity(img.crop((0,span_h,img.width,img.height)),.83),(x,y+span_h))
    facades[idx]=img.crop((0,0,span_w,span_h))
# Neutral masonry below every silhouette avoids flat unreadable rectangles
# where the original is partly transparent.
rock=original(99)
sx=round(rock.width*.44);sy=round(rock.height*.48)
sw=round(min(rock.width,rock.height)*.37)
stone=cover(rock.crop((sx,sy,sx+sw,sy+sw)),px(81),px(60))
stone=opacity(stone,.43)
reverse=stone.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
for idx,(p,(i,style)) in enumerate(zip(level['platforms'],profiles)):
    left=p['x']-p['width']/2; top=p['y']-p['height']/2
    x,y=px(left),px(top)
    w,h=px(left+p['width'])-x,px(top+p['height'])-y
    shell=Image.new('RGBA',(w,h),(23,19,32,255))
    for j,left_px in enumerate(range(0,w,stone.width)):
        for t,upper_px in enumerate(range(0,h,stone.height)):
            shell.alpha_composite(stone if (j+t)%2==0 else reverse,(left_px,upper_px))
    if style=='scree' and p['height']>40:
        height=max(px(65),h)
        block_width=max(px(105),min(w,px(245)))
    else:
        height=h
        block_width=w
    im=original(i)
    # Use a short horizontal ledge excerpt, not a shallow squeeze of the full sprite.
    if idx in facades:
        shell.alpha_composite(facades[idx],(0,0))
    elif idx==9:
        # Pipes are repeated at their own aspect; end caps are never flattened.
        tube=scale(im,h/im.height)
        stride=max(1,round(tube.width*.83))
        for j,k in enumerate(range(0,w,stride)):
            shell.alpha_composite(tube if j%2==0 else tube.transpose(Image.Transpose.FLIP_LEFT_RIGHT),(k,0))
    else:
        focal=.20 if style in ('scree','stone') and p['height']<=48 else .53
        tile=cover(im,block_width,max(h,height),focal).crop((0,0,block_width,h))
        for j,k in enumerate(range(0,w,block_width)):
            shell.alpha_composite(tile if j%2==0 else tile.transpose(Image.Transpose.FLIP_LEFT_RIGHT),(k,0))
    shading=Image.new('RGBA',shell.size)
    dr=ImageDraw.Draw(shading,'RGBA')
    for line in range(h):
        shadow=round(13+42*line/max(1,h-1))
        dr.line((0,line,w,line),fill=(14,9,24,shadow))
    # A thin worn ledge is the only collision cue; never draw a rectangular frame.
    dr.line((0,0,w-1,0),fill=(132,108,155,146),width=1)
    if h>px(24) and idx not in facades:
        dr.line((0,h-2,w-1,h-2),fill=(56,43,71,100),width=1)
    shell.alpha_composite(shading)
    world.alpha_composite(shell,(x,y))

# Crown fluting and foreground rock tufts are drawn below the strict edge or
# are tiny ground trim. Floors stay readable even behind non-solid scaffolding.
after=[
 (19,635,438,234,.80),(24,722,437,62,.89),
 (89,1850,553,200,.65),(186,2148,481,163,.80),
 (91,2602,426,110,.74),(184,2714,426,144,.72),
 (184,2884,411,109,.77),(124,3079,371,111,.74),(184,3252,324,139,.68),
 (95,3505,542,177,.79),(113,3889,455,131,.76),
 (118,3921,428,132,.72),(121,4493,429,150,.83),
]
for row in after: place(*row)

layers=[]
for i,x in enumerate(range(0,level['width'],1130)):
    end=min(x+1130,level['width'])
    im=world.crop((px(x),0,px(end),world.height))
    key='district-'+str(i+1)
    im.save(out/(key+'.webp'),format='webp',quality=89,method=5,exact=False)
    layers.append({"key":key,"x":x,"y":0,"width":end-x})
(out/'layout.json').write_text(json.dumps({
 "levelId":level['id'],"density":density,"tiles":layers,"width":level['width'],
 "levelSHA256":hashlib.sha256(terrain.read_bytes()).hexdigest(),
 "provenance":[used[k] for k in sorted(used)],
},ensure_ascii=False,indent=2)+'\n')
print(f"{len(used)} real artist assets / {len(layers)} authored districts")
