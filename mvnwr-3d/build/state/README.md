# The map of all Minnesota

These scripts make the part of the Android app that lies outside of the refuge map: roads, water, names, parks and other lands with their cards,
playgrounds, the ground, and the owners of land in the seven counties of the Twin Cities. The web link does not have this part, because it may
hold at most 256 MiB.

## What comes from where

| Part | Source | Script |
|---|---|---|
| roads, paths, lakes, rivers, houses, names | OpenStreetMap in the tiles of Protomaps, build of December 26, 2026, cut to Minnesota and its surroundings with `pmtiles extract` | `state.mjs` keeps what the map draws and gives it the names that the refuge map uses; `border.py` joins both maps |
| ground heights | Terrain Tiles on Amazon Web Services (3D Elevation Program, U.S. Geological Survey), zoom 5, 7, 10, 12 and, for the state parks, 14 | `getdem.py`, `getwide.py`, then `raster.py`, `parks_ground.py` |
| parks, forests, wildlife lands, natural areas, playgrounds | the lists in `sources/`; each has a `README.md` with counts, checks and gaps, and a `sources.json` with addresses, dates and terms | `lands.py` |
| state trails | Minnesota Department of Natural Resources | `state_trails.py` |
| owners of land | seven counties, Metropolitan Council, see `sources/owners/README.md` | `owners.py` |
| names of towns, lakes, rivers and sights for the search, borders of the cities | OpenStreetMap; U.S. Census Bureau, TIGER/Line 2026 | `names.mjs`, `names.py` |

The files with the lands themselves are not in this repository: the terms of the state's files do not allow passing the whole data set on, and the owners are the names of
private people. The sources say how to get them again.

## How to run it

The scripts expect a work folder with this one as `state/src/`, the lands as `lands/<kind>/out/<kind>.gpkg` and `facts.json`, and the finished refuge
map (steps 1 to 7 of the [main description](../../README.md)). Their paths point to `/home/user/willow-invite/mvnwr-3d`; change that when the repository lies
elsewhere. Python needs geopandas, shapely, scipy, Pillow with AVIF, requests and pyproj; Node 22 and tippecanoe 2.72 are needed too.

```sh
src/make.sh vec land own ground pack      # about 15 minutes; single parts can be named
```

The result is the folder `mn/`, which `android/build_map.sh` puts into the second Android file. `app/` holds the page and both maps together, for tests in the browser.

## How the tiles are packed

`data/state.json` holds for the ground (`dem`, `relief`) the same kind of list as `tiles.json` of the refuge map, and for each kind of line tiles (`vec` the map, `land` the parks, `own` the owners) a list of blocks: size, first and last zoom level, and the
square `Z/X/Y` whose tiles are in the pack. With `"group": 2` the 16 tiles below one tile two levels up are deflated together, which takes a fifth less room.
Zoom 13 of the map is not stored; the app joins it from the four finer tiles (`join()` in `web/js/tiles-worker.js`).

## Checks

- `src/worktest.mjs` runs the app's own tile program on the finished packs and compares thousands of tiles with the originals.
- `src/jointest.mjs` compares the joined tiles of zoom 13 point by point with their four parts.
- `test/allcards.mjs` opens every card in the page and looks for wrong words, dates, hours and links; `test/search2.mjs` types what a person would type;
  `test/cards2.mjs` taps on the map; `test/state.mjs` makes pictures. They need `test/phone.py <folder app> <port>`, which imitates the phone's side.
- The lands were checked by independent readers against official pages on December 27, 2026; their corrections are applied in `lands.py` and `owners.py`.
