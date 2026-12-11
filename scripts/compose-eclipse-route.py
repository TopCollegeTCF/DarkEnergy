"""Place PNGs from Eclipse-City-Assets-v3.zip into the first level's parallax strips.
Usage: python scripts/compose-eclipse-route.py Eclipse-City-Assets-v3.zip [--foreground-only]
Requires Pillow; game builds use the checked-in WebP strips, not the archive.
"""
import argparse
import json
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

from PIL import Image

OUT = Path(__file__).resolve().parents[1] / "src/art/eclipse-route"
MIST_SLOTS = OUT.parent / "mist-approved/placements.json"
SCALE = 1.125
HEIGHT = 540
SKY = "06_background/eclipse-sky-v1.png"
# Entries: source from the archive, left, bottom, width in game units, opacity.
PLAN = {
    'far': (2200, [
        ('04_far-purple/mountains-terrain/mountains-terrain_4681_015-redrawn.png', -100, 516, 850, 0.55),
        ('04_far-purple/mountains-terrain/mountains-terrain_4681_012-redrawn.png', 480, 425, 600, 0.62),
        ('04_far-purple/mountains-terrain/mountains-terrain_4681_016-redrawn.png', 985, 560, 780, 0.57),
        ('04_far-purple/mountains-terrain/mountains-terrain_4681_014-redrawn.png', 1470, 475, 680, 0.62),
        ('04_far-purple/clouds/clouds_4681_018-redrawn.png', 270, 337, 595, 0.32),
        ('04_far-purple/clouds/clouds_4681_025-redrawn.png', 850, 367, 670, 0.35),
        ('04_far-purple/clouds/clouds_4681_017-redrawn.png', 1550, 392, 680, 0.36),
        ('04_far-purple/skyline/skyline_4681_001-redrawn.png', -30, 465, 410, 0.79),
        ('04_far-purple/skyline/skyline_4681_003-redrawn.png', 350, 502, 210, 0.7),
        ('04_far-purple/skyline/skyline_4681_006-redrawn.png', 680, 471, 410, 0.82),
        ('04_far-purple/skyline/skyline_4681_002-redrawn.png', 1000, 515, 520, 0.83),
        ('04_far-purple/skyline/skyline_4681_005-redrawn.png', 1500, 475, 285, 0.75),
        ('04_far-purple/skyline/skyline_4681_004-redrawn.png', 1670, 510, 490, 0.82),
    ]),
    'middle': (2900, [
        ('03_midground/terrain-platforms/terrain-platforms_4679_041-redrawn.png', -120, 550, 775, 0.7),
        ('03_midground/terrain-platforms/terrain-platforms_4679_043-redrawn.png', 710, 566, 635, 0.71),
        ('03_midground/terrain-platforms/terrain-platforms_4679_048-redrawn.png', 1740, 570, 960, 0.69),
        ('03_midground/buildings-ruins/buildings-ruins_4679_002-redrawn.png', 70, 417, 340, 0.88),
        ('03_midground/buildings-ruins/buildings-ruins_4679_001-redrawn.png', 435, 532, 354, 0.83),
        ('03_midground/waterfalls/waterfalls_4679_038-redrawn.png', 635, 567, 530, 0.73),
        ('03_midground/bridges-pipes/bridges-pipes_4679_026-redrawn.png', 235, 565, 865, 0.91),
        ('03_midground/buildings-ruins/buildings-ruins_4679_011-redrawn.png', 1010, 523, 460, 0.88),
        ('03_midground/buildings-ruins/buildings-ruins_4679_004-redrawn.png', 1360, 565, 470, 0.92),
        ('03_midground/waterfalls/waterfalls_4679_039-redrawn.png', 1745, 565, 500, 0.82),
        ('03_midground/bridges-pipes/bridges-pipes_4679_023-redrawn.png', 1680, 531, 843, 0.91),
        ('03_midground/buildings-ruins/buildings-ruins_4679_005-redrawn.png', 2225, 472, 320, 0.82),
        ('03_midground/buildings-ruins/buildings-ruins_4679_006-redrawn.png', 2545, 553, 216, 0.87),
        ('03_midground/buildings-ruins/buildings-ruins_4679_017-redrawn.png', 2460, 552, 380, 0.87),
    ]),
    'near': (3900, [
        ('02_near-midground/terrain-platforms/terrain-platforms_4677_077-redrawn.png', -160, 540, 545, 0.94),
        ('02_near-midground/trees-roots/trees-roots_4677_022-redrawn.png', -130, 543, 475, 0.94),
        ('02_near-midground/buildings-ruins/buildings-ruins_4677_005-redrawn.png', 625, 550, 470, 0.88),
        ('02_near-midground/vegetation/vegetation_4677_054-redrawn.png', 372, 525, 140, 0.9),
        ('02_near-midground/buildings-ruins/buildings-ruins_4677_001-redrawn.png', 1185, 546, 390, 0.92),
        ('02_near-midground/trees-roots/trees-roots_4677_033-redrawn.png', 1430, 190, 360, 0.74),
        ('02_near-midground/props-machinery/props-machinery_4677_029-redrawn.png', 1540, 515, 245, 0.94),
        ('02_near-midground/buildings-ruins/buildings-ruins_4677_016-redrawn.png', 1890, 166, 520, 0.91),
        ('02_near-midground/bridges-pipes/bridges-pipes_4677_039-redrawn.png', 1550, 146, 320, 0.8),
        ('02_near-midground/terrain-platforms/terrain-platforms_4677_064-redrawn.png', 2080, 573, 630, 0.96),
        ('02_near-midground/buildings-ruins/buildings-ruins_4677_018-redrawn.png', 2390, 536, 350, 0.9),
        ('02_near-midground/trees-roots/trees-roots_4677_024-redrawn.png', 2470, 527, 430, 0.91),
        ('02_near-midground/vegetation/vegetation_4677_067-redrawn.png', 2790, 528, 168, 0.89),
        ('02_near-midground/buildings-ruins/buildings-ruins_4677_004-redrawn.png', 2880, 540, 340, 0.92),
        ('02_near-midground/props-machinery/props-machinery_4677_031-redrawn.png', 3210, 517, 111, 0.95),
        ('02_near-midground/trees-roots/trees-roots_4677_023-redrawn.png', 3320, 547, 526, 0.94),
    ]),
    'foreground': (5000, [
        ('01_foreground/trees-roots/trees-roots_4676_001-redrawn.png', -185, 318, 610, 0.98),
        ('01_foreground/plants-grass/split-leaf-clump-modular.png', -72, 534, 192, 0.94),
        ('01_foreground/plants-grass/plants-grass_4676_031-redrawn.png', 275, 501, 228, 0.95),
        ('01_foreground/mushrooms/mushrooms_4676_056-redrawn.png', 524, 508, 100, 0.92),
        ('01_foreground/gears/gear-round-base.png', 966, 576, 315, 0.92),
        ('01_foreground/plants-grass/plants-grass_4680_004-redrawn.png', 1145, 527, 204, 0.96),
        ('01_foreground/ropes-vines/ropes-vines_4676_020-redrawn.png', 1030, 129, 410, 0.9),
        ('01_foreground/trees-roots/trees-roots_4680_002-redrawn.png', 1570, 154, 470, 0.93),
        ('01_foreground/structures-debris/structures-debris_4676_101-redrawn.png', 1745, 515, 184, 0.91),
        ('01_foreground/ropes-vines/ropes-vines_4676_019-redrawn.png', 1870, 130, 440, 0.96),
        ('01_foreground/structures-debris/structures-debris_4676_122-redrawn.png', 2070, 574, 367, 0.94),
        ('01_foreground/plants-grass/berry-hedge-modular.png', 2320, 539, 210, 0.91),
        ('01_foreground/trees-roots/trees-roots_4676_007-redrawn.png', 2540, 197, 494, 0.93),
        ('01_foreground/structures-debris/structures-debris_4676_091-redrawn.png', 2840, 537, 216, 0.94),
        ('01_foreground/gears/gear-round-base.png', 3025, 580, 310, 0.96),
        ('01_foreground/plants-grass/plants-grass_4676_034-redrawn.png', 3240, 527, 85, 0.93),
        ('01_foreground/ropes-vines/ropes-vines_4676_005-redrawn.png', 3170, 109, 410, 0.91),
        ('01_foreground/trees-roots/trees-roots_4680_001-redrawn.png', 3670, 211, 430, 0.94),
        ('01_foreground/plants-grass/weeping-shrub-modular.png', 3680, 522, 255, 0.94),
        ('01_foreground/structures-debris/structures-debris_4676_177-redrawn.png', 3985, 540, 149, 0.95),
        ('01_foreground/plants-grass/fern-fountain-modular.png', 4150, 533, 205, 0.95),
        ('01_foreground/trees-roots/trees-roots_4676_007-redrawn.png', 4160, 135, 470, 0.91),
    ]),
}


def stamp(surface, archive, name, left, bottom, width, opacity):
    with archive.open(name) as f:
        sprite = Image.open(BytesIO(f.read())).convert("RGBA")
    bbox = sprite.getbbox(alpha_only=True)
    if bbox:
        sprite = sprite.crop(bbox)
    w = round(width * SCALE)
    h = max(1, round(w * sprite.height / sprite.width))
    sprite = sprite.resize((w, h), Image.Resampling.LANCZOS)
    if opacity < 1:
        sprite.putalpha(sprite.getchannel("A").point(lambda n: round(n * opacity)))
    surface.alpha_composite(sprite, (round(left * SCALE), round(bottom * SCALE) - h))


def build(path, foreground_only=False):
    OUT.mkdir(parents=True, exist_ok=True)
    approved_slots = {(row["replaces"], row["left"], row["bottom"])
                      for row in json.loads(MIST_SLOTS.read_text())}
    existing_slots = {(source, left, bottom) for source, left, bottom, *_ in PLAN["foreground"][1]}
    if not approved_slots <= existing_slots:
        raise ValueError("An approved foreground placement no longer matches an atlas slot.")
    with ZipFile(path) as archive:
        used = {SKY}
        if not foreground_only:
            sky = Image.open(BytesIO(archive.read(SKY))).convert("RGB")
            sky.save(OUT / "sky.webp", quality=81, method=5)
        for layer, (width, placements) in PLAN.items():
            kept = [stamp_spec for stamp_spec in placements
                    if layer != "foreground" or stamp_spec[:3] not in approved_slots]
            used.update(spec[0] for spec in kept)
            if foreground_only and layer != "foreground":
                continue
            surface = Image.new("RGBA", (round(width * SCALE), round(HEIGHT * SCALE)))
            for source, *pos in kept:
                stamp(surface, archive, source, *pos)
            surface.save(OUT / (layer + ".webp"), quality=82, method=5)
        (OUT / "sources.json").write_text(json.dumps(sorted(used), indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive")
    parser.add_argument("--foreground-only", action="store_true")
    args = parser.parse_args()
    build(args.archive, args.foreground_only)
