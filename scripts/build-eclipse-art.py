from pathlib import Path
from PIL import Image
import csv, json, hashlib, sys
from functools import lru_cache

if len(sys.argv) != 2:
    raise SystemExit("Usage: python scripts/build-eclipse-art.py /path/to/Eclipse-City-Assets-v3")
src = Path(sys.argv[1]).resolve() / 'index.csv'
rows = [None,*csv.DictReader(src.open(encoding='utf-8-sig'))]
out = Path(__file__).resolve().parents[1] / 'src/art/eclipse'
out.mkdir(parents=True,exist_ok=True)
used = {}

@lru_cache(maxsize=32)
def load(i):
    rec = rows[i]
    used[i]=dict(source=rec['sprite'],sha256=rec['sha256'])
    original=(src.parent/rec['sprite']).resolve()
    if not original.is_relative_to(src.parent) or original.suffix.lower() != '.png':
        raise ValueError(f'Unexpected asset path: {rec["sprite"]}')
    with original.open('rb') as raw:
        if hashlib.file_digest(raw,'sha256').hexdigest() != rec['sha256']:
            raise ValueError(f'Asset checksum mismatch: {rec["sprite"]}')
        raw.seek(0)
        im=Image.open(raw).convert('RGBA')
    if im.size != (int(rec['width']),int(rec['height'])):
        raise ValueError(f'Asset dimensions mismatch: {rec["sprite"]}')
    return im if i == 1 else im.crop(im.getbbox())

S = 1.4
def raster(n):
    return round(n*S)
def store(sprite,name,quality=88):
    sprite.save(out/(name+'.webp'),format='webp', quality=quality, method=5, exact=False)
def uniform_resize(im, scale):
    exact = (im.width*scale,im.height*scale)
    size=tuple(max(1,round(n)) for n in exact)
    assert all(abs(n-m)<=.51 for n,m in zip(size,exact))
    return im.resize(size,Image.Resampling.LANCZOS)

def sprite(canvas, i, x, y, w, a=1., edge=False, *, max_height):
    im=load(i); sign=1 if w>0 else -1
    im=uniform_resize(im, S * min(abs(w)/im.width,max_height/im.height))
    if sign<0: im=im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    if a<1: im.putalpha(im.getchannel('A').point(lambda alpha:round(alpha*a)))
    canvas.alpha_composite(im,(raster(x)-im.width//2, raster(y) if edge else raster(y)-im.height))
def band(name,width,placements,max_height,quality=88):
    can=Image.new('RGBA',(raster(width),raster(540)))
    for row in placements: sprite(can,*row,max_height=max_height)
    actual=can.getbbox()
    can=can.crop((0,actual[1],can.width,actual[3]))
    store(can,name,quality)
    return dict(name=name,top=actual[1]/S,width=width)
load(232).convert('RGB').save(out/'sky.webp',quality=91,method=6)
store(uniform_resize(load(1),432/load(1).width),'gear',90)
store(uniform_resize(load(215),576/load(215).width),'cloud',85)

# Each group is arranged from farthest to nearest; each sprite's coordinate
# is its horizontal midpoint and bottom edge in this group's design space.
blue = band('blue',2200,[
 (219,240,488,750,.62),(220,625,455,490,.75),(221,1060,472,730,.6),
 (224,560,500,630,.66),(228,810,504,340,.72),(227,1115,491,555,.67),
 (226,1435,518,550,.81),(225,1700,491,470,.68),(230,1990,512,525,.74),
 (231,400,540,505,.5),(213,1270,522,700,.62),(223,620,541,1010,.6)
], max_height=290)
purple = band('purple',2520,[
 (201,242,544,700,.7),(211,475,470,540,.83),(208,810,471,200,.83),
 (207,1086,513,470,.78),(210,1180,492,180,.72),(206,1520,492,500,.82),
 (209,1900,510,425,.78),(209,2280,490,-390,.71),
 (194,800,540,540,.84),(212,1390,553,610,.65),(193,1810,500,745,.78),
 (202,2050,533,700,.7)
], max_height=335)
mid = band('mid',3160,[
 (139,383,499,290,.98),(142,592,496,285,.96),(147,797,500,194,.86),
 (135,575,485,415,.9),(191,760,549,350,.89),
 (154,1125,492,240,.97),(151,1278,495,320,.94),(145,1430,450,230,.93),
 (149,1665,498,300,.98),(131,1450,463,585,.94),(183,1380,540,585,.87),
 (143,1890,500,265,.98),(153,2100,497,210,.98),(156,2220,454,320,.95),
 (192,1900,565,425,.84),(133,2340,515,280,.98),(158,2540,480,335,.94),
 (141,2880,508,252,.96),(138,2640,512,520,.91),(180,2820,552,570,.88)
], max_height=345)
near = band('near',3830,[
 (63,147,515,280,.86),(111,192,509,183,.8),(77,510,532,354,.94),(95,605,525,280,.92),
 (67,770,496,286,.95),(76,1000,497,118,.93),(79,1014,520,335,.97),(124,877,535,210,.94),
 (69,1244,540,265,.89),(114,1438,541,100,.88),(108,1620,549,370,.96),
 (62,1800,544,385,.96),(93,1930,541,270,.87),(86,2100,518,255,.92),
 (87,2340,518,110,.88),(125,2368,541,196,.92),(74,2570,511,250,.97),
 (80,2770,518,270,.91),(99,2850,544,300,.93),(122,2960,544,185,.94),
 (113,3150,537,320,.88),(95,3300,544,-340,.96),(67,3530,540,-310,.92)
], max_height=382)
front = band('front',4370,[
 (55,114,558,350,.94),(37,3677,-20,345,.9,True),(40,1974,-7,472,.78,True),
 (19,380,557,364,.98),(8,541,553,132,.95),(30,865,555,215,.94),
 (47,1145,557,208,.91),(15,1445,558,318,.98),(34,1760,558,292,.92),
 (19,1880,552,415,.97),(14,2016,557,124,.95),(18,2495,557,267,.96),
 (27,2830,563,454,.95),(45,3270,558,215,.95),(17,3500,555,108,.9),
 (24,3725,555,151,.96),(60,4199,555,330,.94)
], max_height=270, quality=84)
# Panels have exact in-game pixel dimensions at a fixed density. Source art
# is uniformly scaled, then clipped to the ledge bounds (never squeezed).
PD = 2
panels=[(67,294,232,.48),(104,350,116,.15),(73,252,190,.48),(82,108,242,.50),
        (142,292,292,.47),(127,298,68,.17),(77,284,178,.27),(69,158,135,.38),
        (102,178,24,.10)]
stone=load(99)
stone_size=min(stone.width,stone.height)*.43
stone_left=round(stone.width*.48-stone_size/2)
stone_top=round(stone.height*.69-stone_size/2)
stone=stone.crop((stone_left,stone_top,stone_left+round(stone_size),stone_top+round(stone_size)))
stone=uniform_resize(stone, (112*PD)/stone.width)
stone.putalpha(stone.getchannel('A').point(lambda a: round(a*.36)))
mirrored_stone=stone.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
for k,(i,w,h,top) in enumerate(panels,1):
    im=load(i)
    tw,th=(w-2)*PD,(h-4)*PD
    im=uniform_resize(im,max(tw/im.width,th/im.height))
    x,y=(im.width-tw)//2,round((im.height-th)*top)
    block=Image.new('RGBA',(tw,th),(26,21,34,255))
    for j,left in enumerate(range(0,tw,stone.width)):
        for t,upper in enumerate(range(0,th,stone.height)):
            block.alpha_composite(stone if (j+t)%2==0 else mirrored_stone,(left,upper))
    block.alpha_composite(im.crop((x,y,x+tw,y+th)))
    store(block,'panel-'+str(k),90)

# Assemble and mirror a strip of small rock forms at their natural proportions.
# The resulting tile repeats horizontally, without stretching one rock across
# hundreds of game units.
tile=Image.new('RGBA',(245*PD,40*PD))
for i,x,w,alpha in ((99,25,120,.72),(93,110,136,.87),(99,202,130,.86)):
    im=load(i)
    im=uniform_resize(im,w*PD/im.width)
    im.putalpha(im.getchannel('A').point(lambda a:round(a*alpha)))
    tile.alpha_composite(im,(x*PD-im.width//2,40*PD-im.height+3))
mirrored=Image.new('RGBA',(tile.width*2,tile.height))
mirrored.alpha_composite(tile,(0,0))
mirrored.alpha_composite(tile.transpose(Image.Transpose.FLIP_LEFT_RIGHT),(tile.width,0))
store(mirrored,'foundation',88)

def entries(rows):
    return [{"sprite":rec["source"],"sha256":rec["sha256"]} for _,rec in sorted(rows.items())]
(out/'layout.json').write_text(json.dumps({"bands":[blue,purple,mid,near,front],"panelPixelsPerUnit":PD,"provenance":entries(used)},ensure_ascii=False,indent=2)+'\n')
print(f'{len(used)} original assets selected, {sum(f.stat().st_size for f in out.iterdir()):,} bytes packed')
