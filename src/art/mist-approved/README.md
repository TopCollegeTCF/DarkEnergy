# Approved mist sprites
Three DarkEnergy textures approved with lavender mist in the material. The PNG originals
are named `DarkEnergy-gear-mist.png`, `DarkEnergy-vine-mist.png` and `DarkEnergy-rosette-mist.png`.
`scripts/pack-mist-sprites.py` makes the runtime WebPs without tinting the artwork.

In First Flight, `placements.json` keeps the original positions on the closest parallax
plane. Those slots are reserved when rebuilding the Eclipse City atlas with
`scripts/compose-eclipse-route.py <Eclipse-City-Assets-v3.zip> --foreground-only`.
Routes 02–04 keep their authored placement and use the new vine and rosette wherever
the original fg-09 and fg-07 assets are used. No collision data is affected.
