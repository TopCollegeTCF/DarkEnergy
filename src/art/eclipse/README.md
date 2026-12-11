# Eclipse City

Artwork compiled from the supplied Eclipse-City-Assets-v3 pack for the second
level's environment. The original sprites (232 PNGs) are not duplicated in
this project; see `layout.json` for the filenames and SHA-256 values of the
88 used sprites.

Five depth bands, the sky, the cloud and individual rotor sprites are
composited in the atmosphere canvas. The gear's original pivot (627, 634)
is preserved in the 1254 px source image. Its art is not baked into a band.
The solid platform skins follow the same existing colliders and do not
introduce new collision bodies, movement, or routes. A single scale factor
is used per sprite. Ledge art is cropped to fit instead of being squeezed;
the foundation is tiled. The decorative camera pulls back uniformly on
narrow screens.

The optimized WebP files are tracked, so the game does not need Pillow or
the artist archive to build. To regenerate them if you have the original
pack and Python with Pillow:
```sh
python scripts/build-eclipse-art.py /path/to/Eclipse-City-Assets-v3
```
