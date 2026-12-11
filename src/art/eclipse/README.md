# Eclipse City

The second level uses the supplied Eclipse-City-Assets-v3 art pack. The five
atmosphere bands, sky, clouds and modular rotors move separately. The source
gear pivot is preserved. Narrow screens pull back the parallax scenery without
stretching any artist sprite.

The interactive route is authored in `src/levels/data/level-02.json`:
the overgrown approach, lower or upper viaduct routes, pumping station,
waterfall chasm and the gate. The four world-space foreground tiles place each
real bridge crown, rock shelf and pipe frame in the same coordinates as the
game terrain. Shaded supports and vegetation behind those surfaces are scenery.
The three caches are optional. The chasm and a missed exit restart this stage.

The atmosphere `layout.json` and `route/layout.json` preserve the source
filenames and hashes. The route compiler embeds a digest of its level layout
so art and collision positions cannot silently drift apart. The WebP files are
tracked. To regenerate them you need the original pack and Pillow:

```sh
python scripts/build-eclipse-art.py /path/to/Eclipse-City-Assets-v3
python scripts/build-eclipse-route.py /path/to/Eclipse-City-Assets-v3
```
