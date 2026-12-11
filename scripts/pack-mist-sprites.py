"""Optimize the approved RGBA originals for the game, keeping their alpha and colors.
Usage: python scripts/pack-mist-sprites.py <folder containing DarkEnergy-*-mist.png>
"""
import sys
from pathlib import Path
from PIL import Image

dest = Path(__file__).resolve().parents[1] / "src/art/mist-approved"
src = Path(sys.argv[1])
for name in ("gear", "vine", "rosette"):
    with Image.open(src / f"DarkEnergy-{name}-mist.png") as original:
        sprite = original.convert("RGBA")
    # Ignore almost invisible export fringes when finding the sprite footprint only.
    box = sprite.getchannel("A").point(lambda n: 255 if n > 24 else 0).getbbox()
    if not box:
        raise ValueError(f"{name} has no visible sprite")
    l, t, r, b = box
    sprite = sprite.crop((max(0, l - 2), max(0, t - 2), min(sprite.width, r + 2), min(sprite.height, b + 2)))
    sprite.thumbnail((640, 640), Image.Resampling.LANCZOS)
    sprite.save(dest / f"{name}.webp", quality=86, method=6, alpha_quality=100)
