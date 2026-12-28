# Minnesota Valley in 3D

An interactive 3D map of the Minnesota Valley National Wildlife Refuge for a phone. It covers the whole area of the printed
wall map in [`../mvnwr-map`](../mvnwr-map), from Fort Snelling to Henderson, and the separate Round Lake Unit in Arden Hills,
with the same colors, lettering and refuge borders. The Android app also holds a map of all Minnesota with its parks, wildlife lands,
playgrounds, roads, lakes, rivers and towns, and all of that works without internet. More maps can be switched on there that come from the
internet: the sharpest and the newest public aerial photos, OpenTopoMap and the map of the U.S. Geological Survey.

This is an unofficial map. It was not made or approved by the U.S. Fish and Wildlife Service or any other agency.

## Two ways to use it

| | Web link | Android app |
|---|---|---|
| Where | a private page on claude.ai; its owner has the link | two files: the app (about 210 MB) and the map of all Minnesota (about 300 MB); GitHub does not take files of that size, so they are not in this repository, but they can be built from it (see below) |
| Covers | the refuge from Fort Snelling to Henderson | the same, and all of Minnesota |
| Needs | an internet connection and a current browser | Android 8 or newer; no connection after it is installed, except for the maps from the internet |
| Shows where you are standing | no, the page's host does not allow it | yes, with the round button at the right; the position itself is not sent to anyone, but the makers of a map from the internet see which piece of it is around you |
| Heat map of your own photos | from the copy that Google Photos makes for download | from the photos on the phone, and from that copy |
| Notes on places, routes from GPX files | yes, kept in the browser | yes, kept on the phone |
| Records your routes | no | yes, also while the screen is off |
| Parks, forests, wildlife lands and natural areas of all Minnesota, 5,175 playgrounds | no | yes |
| Owners of land in the seven counties of the Twin Cities | no | yes |
| OpenTopoMap, map of the U.S. Geological Survey, newest and sharpest public photos of all Minnesota | no | yes, from the internet, once they are allowed |
| Who can open it | only its owner, until the owner shares it | anyone who has the file |

### Installing the Android app

1. On the phone, open the file `minnesota-valley-3d.apk`, and after it `minnesota-map.apk` in the same way. The first one is the app. The second one holds
   only the map of all Minnesota and gets no icon of its own; without it the app shows the refuge and says that the second file is missing.
2. Android says that the app you opened it with (the browser, for example) is not allowed to install apps. Tap **Settings**,
   switch on **Allow from this source**, go back.
3. Tap **Install**. The app is called **MN Valley 3D**.

About 1.5 GB must be free while it is installed; the downloaded file can be deleted afterwards. Two things can get in the way:

- On many Samsung phones a setting called **Auto Blocker** stops every app that does not come from a store
  ([Samsung's explanation](https://www.samsung.com/us/support/answer/ANS10003636/)). Switch it off under Settings, Security and privacy,
  install the app, and switch it on again; the same for later versions.
- Google Play Protect may say that it has never seen this app and offer to scan it. Let it scan, then install.

The app uses the internet only for the maps under **Layers, From the internet**, and only after the switch there is on; it is off at first. Then the
servers of these maps see the internet address of the phone and which piece of the map is looked at, as with any website, but nothing about photos, notes
and routes. Only one part of the program can use the network, [`OnlineMaps.java`](android/src/org/mvnwr/map3d/OnlineMaps.java); the page with the map is kept away
from it. What has been looked at stays on the phone (up to 400 MB, the oldest goes first) and can be seen again without a connection,
except Microsoft's photo, which is never stored.

The app asks for the location only when the position button is pressed or a route is
recorded, for the photos only when the heat map is switched on, and for messages only when a route is recorded (Android shows the
distance and the time in one as long as the recording runs).

A new version is installed over the old one in the same way; settings, notes and routes stay.

From 2027 on, Google asks for one more step before an app from a maker who is not registered with Google can be installed or
updated this way: a setting under *Developer options* that takes 24 hours to become active
([Google's explanation](https://support.google.com/android/answer/17588095)).

## What it does

- moves in 3D with two fingers: turn, tilt, zoom; the height of the hills can be changed on the Layers page
- has three views: the map in the wall map's colors, an aerial photo from summer 2025, and a much sharper one from spring 2025,
  when the trees were bare; in the spring photo parked cars, footpaths and single trees can be seen in the whole refuge
- shows 100,000 buildings at their real height, and ground heights measured every 3.4 meters near the refuge
- in the Android app, from the internet: the sharpest public aerial photo of each place (one point is 2 to 12 inches of ground, the photos are from 2013 to 2025), the newest one
  (2025 or 2026; where two are from the same year, the sharper one), OpenTopoMap, the topographic map of the U.S. Geological Survey, and Microsoft's aerial photo for people who have a key of their own for Azure Maps;
  all in 3D, with the trails, parks, notes, routes and the heat map on top
- light and dark colors, or the same as the phone
- has a card for each of the 13 refuge units, 30 trails and 96 places: what to see, hours, parking, rules, what is closed, with sources
- lays a heat map of all your photos over any of these maps; a tap on a colored spot shows the photos that were taken there
- keeps notes on places: hold a finger on the map where the note belongs
- shows where you are and in which direction you are heading, and turns the map with you, so that this direction is at the top of the screen;
  a tap on the compass puts north there instead
- records walks, runs, hikes and bicycle rides with distance, time, pace and height, shows them mile by mile, and lets you watch them in 3D;
  reads and writes GPX files, the format of OsmAnd and most other map apps
- finds units, trails, places, towns, lakes, creeks, parks, animals, activities and rules by name
- in the Android app: the whole state in the same drawing, with the hills of the North Shore and the river bluffs in 3D; cards for about 9,500 state,
  national, regional, county and city parks, forests, wildlife lands and natural areas (what to do there, hours, fees, hunting, dogs, camping, where to park);
  notable playgrounds; and, where the switch "Owners of land" is on, the owner of each piece of land in the Twin Cities from the tax records of the counties
- flies along the 68 miles of river from Henderson to Fort Snelling, and walks along each trail with a drawing of its ups and downs
- raises the river by up to 24 feet above its level on this map (the level of May 2022, when the ground was measured), with marks for the start of
  flooding in Savage, June 2024 and April 1965
- shows the areas for hunting in the 2026 to 2027 season, and the boundary within which the refuge may buy land

## What is in this folder

| Folder | Content |
|---|---|
| `web/` | the app: `index.html`, `style.css`, `js/` (its program), `fonts/`, `img/`, `vendor/` (MapLibre GL JS 6.22.0, which draws the map), `data/` (cards, labels, borders) |
| `web/data/tiles/` | the ground heights, shading, photos and map lines, 263 MB. Too large for this repository; they are inside the Android file and in the web link |
| `android/` | the Android app around it and its build script |
| `build/` | the scripts that make everything in `web/data/`, and `layers.tar.xz`, the finished map layers and the checked facts with their sources |
| `build/state/` | the scripts that make the map of all Minnesota for the Android app, and what is known about each source |

The web link may hold at most 256 MiB in one version. The tiles use nearly all of that, so the closest photos follow the trails and places.

### Getting the map tiles back

An Android file is a zip archive. From this folder:

```sh
unzip -o minnesota-valley-3d.apk 'assets/www/data/tiles*' -d /tmp/apk
mkdir -p web/data/tiles && cp /tmp/apk/assets/www/data/tiles/* web/data/tiles/ && cp /tmp/apk/assets/www/data/tiles.json web/data/
```

Then any small web server shows the app, for example `python3 -m http.server --directory web 8000`.

A pack is a JSON file with one map tile per line: its place `zoom/x/y` and its content as text (base85, as Python's `base64.b85decode` reads it).

### Building it again

`MVNWR3D_WORK` is a work folder with `raw/`, `out/` and `work/`; `MVNWR3D_WEB` is the path of `web/`.

1. Unpack `build/layers.tar.xz` into `$MVNWR3D_WORK/out/vec0`. These are the finished layers for roads, water, trails, refuge land, buildings and places; `build/corrections.py` has already been applied to them.
2. `build/raster/` downloads and prepares ground heights and the summer photo for all levels, in this order: `fetch_dem.py`, `dem_s3.py`,
   `fetch_img.py`, `fetch_usgs.py`, `detail_area.py`, `near16.py`, `rem.py`, `build_dem.py`, `build_relief.py`, `build_rem.py`, `aer_gain.py`,
   `build_aerial.py`, `edge10.py`, `edge_rem.py`.
3. `build/fine/ground/` makes the finer ground (order: `list_opr`, `plan_opr`, `fetch_opr detail15.txt`, `make_vrt`, `fetch_1m`, `build_dem_fine`,
   `build_rem_fine`, `build_relief_fine`, `edge_relief`). `build/fine/photos/make_all.sh` and then `more.sh` make the spring photo and the closer
   summer photo. These scripts expect to lie in `$MVNWR3D_WORK/work/fine/`, beside `work/raster/`.
4. `build/vector.py <layers> <work> <tiles>` makes the map tiles from the layers (needs tippecanoe 2.72; `TIPPECANOE` is its path).
5. `build/fine/zones.py` chooses which photo tiles are used (it reads the places from `web/data/app.json`, so run step 6 first when a place was moved), `build/fine/make.py <folder>` stores everything tightly, and
   `build/fine/pits.py <folder>/rem` keeps the high water out of two dry gravel pits.
6. `build/app_data.py <layers> <facts.json> <height grid> web/data` makes the cards, labels, borders and trail profiles.
7. `build/pack.py <folder> web/data` puts all tiles into JSON packs, because the web host accepts only common file types.
8. `android/build.sh web minnesota-valley-3d.apk` makes the Android app. A new version needs a higher `VERSION_CODE` (1 to 5 are used)
   and the same signing key, or phones refuse it as an update. The key is not in this repository; the owner of the app has it as
   two files, `release.p12` and `password`, which belong into `android/keys/`.
9. `build/state/` makes the map of all Minnesota, see [its own description](build/state/README.md), and `android/build_map.sh <folder mn> minnesota-map.apk` puts it
   into the second Android file (`VERSION_CODE` 1 is used). It needs the same signing key, because the app reads only a map from the same maker.

## Sources

For the refuge map all data is public and official. The full list, with the pages behind each card and the day they were read, is in the app:
Layers, then "About this map". The main ones:

- refuge land, trails, hunting areas, parking: U.S. Fish and Wildlife Service
- ground heights: U.S. Geological Survey, 3D Elevation Program
- summer photo: U.S. Department of Agriculture, Farm Service Agency, 2025; spring photo: Metropolitan Council and partners, 2025; both
  through the Minnesota Geospatial Information Office
- buildings: drawn from laser measurements of the U.S. Geological Survey, with outlines from Ramsey County, Scott County and the City of Bloomington
- water, state parks, state trails: Minnesota Department of Natural Resources; U.S. Geological Survey
- regional parks and trails: Metropolitan Council
- roads and railroads: U.S. Census Bureau; Minnesota Department of Transportation; the counties
- river gauge heights: National Weather Service; river flow: U.S. Geological Survey

The maps from the internet are not in this repository; the Android app loads them piece by piece:
the photos from the [server of the Minnesota Geospatial Information Office](https://imageserver.gisdata.mn.gov/cgi-bin/wms?SERVICE=WMS&REQUEST=GetCapabilities)
(which photo is used where is in `web/data/photos.json`, made by `build/state/src/photos.py`; the photos of Dakota County belong to Nearmap US, Inc., and may be used
but not sold), [OpenTopoMap](https://opentopomap.org/about)
(map data © OpenStreetMap contributors, SRTM; map style © OpenTopoMap, CC-BY-SA), and
[The National Map](https://www.usgs.gov/programs/national-geospatial-program/national-map) of the U.S. Geological Survey.

The map of all Minnesota outside of the refuge region is drawn from [OpenStreetMap](https://www.openstreetmap.org/copyright), © OpenStreetMap contributors, under the
Open Database License, taken from the tiles of [Protomaps](https://protomaps.com). Parks and lands come from the Minnesota Department of Natural
Resources, the National Park Service, the U.S. Fish and Wildlife Service, the U.S. Forest Service, the Metropolitan Council, counties, cities and the
Protected Areas Database of the U.S. Geological Survey; ground heights from the 3D Elevation Program of the U.S. Geological Survey through the Terrain
Tiles on Amazon Web Services; owners of land from the seven counties through the Metropolitan Council (MetroGIS). The lists with addresses, dates and terms
are in `build/state/sources/`.

The owners of land are only inside the second Android file, not in this repository and not in the web link: the records are public, but they hold the names of
private people, so the file should not be passed on. The app shows a name only for a piece of land that is tapped or seen from close by, and has no search for names of people.

## Text that will go out of date

Everything was read on December 25, 2026. These parts change soonest:

- the closings and work listed under "Closings and work" (a notice with an end date disappears by itself after that day)
- the hunting areas and seasons, which are for 2026 to 2027 only
- opening hours of Fort Snelling, the zoo, the arboretum and other neighbors

## Licenses

MapLibre GL JS: 3-Clause BSD (`web/vendor/MAPLIBRE-LICENSE.txt`). EB Garamond and Source Sans 3: SIL Open Font License
(`web/fonts/`). The government data is in the public domain or free to use with credit.
