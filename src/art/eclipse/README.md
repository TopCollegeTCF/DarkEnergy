# Eclipse City

The second level uses the supplied Eclipse-City-Assets-v3 art pack. The five
atmosphere bands, sky, clouds and modular rotors move separately. The source
gear pivot is preserved. Narrow screens pull back the parallax scenery without
stretching any artist sprite.

The interactive route in `src/levels/data/level-02.json` uses the real silhouettes
of rock shelves, pipes and foreground bridge crowns. The route compiler
layers non-solid scenery separately, derives the collision mesh from the
opacity of the solid art, and checks polygon coverage against that mask.
Bridge openings and transparent corners do not get invisible walls. The
first level continues to use its original rectangular platforms.

The atmosphere `layout.json` and `route/layout.json` preserve the source
filenames and hashes. The route compiler embeds a digest of its level layout
so art and collision positions cannot silently drift apart. The WebP files are
tracked. To regenerate them you need the original pack and Pillow:

```sh
python scripts/build-eclipse-art.py /path/to/Eclipse-City-Assets-v3
python scripts/build-eclipse-route.py /path/to/Eclipse-City-Assets-v3
```
