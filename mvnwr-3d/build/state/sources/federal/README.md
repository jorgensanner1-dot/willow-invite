# Federal lands of Minnesota (key: federal)

Data read on 27 December 2026.

## Files

| File | Content | Size |
|---|---|---|
| `federal.gpkg` | map layers, EPSG:4326 | 7.7 MB |
| `facts.json` | facts for 974 places and for the trail (`trail-north-country`) | 1.2 MB |
| `sources.json` | 20 sources with publisher, addresses, date and terms | 12 KB |

### Layers in `federal.gpkg`

| Layer | Rows | What it is |
|---|---|---|
| `federal` (first layer) | 974 | one row per place, with the columns asked for |
| `trails` | 54 | North Country National Scenic Trail in Minnesota, 866 miles. `way` is `path` or `road`. Further columns: `section`, `local_name`, `type`, `surface`, `off_trail_camping`, `miles`, `place_id` |
| `nps_land` | 5 | land that the National Park Service really owns, same `id` as the park |
| `usfs_land` | 2 | land that the Forest Service really owns, same `id` as the forest (added) |
| `outside_minnesota` | 4 | the rest of three places that cross the state line, same `id` (added) |

## Counts

| kind | rows | acres of the shapes |
|---|---|---|
| national_park | 1 | 204,378 |
| national_monument | 2 | 1,011 |
| national_river | 2 | 76,506 |
| national_forest | 2 | 5,482,131 |
| wilderness | 3 | 1,103,921 |
| refuge | 13 | 249,857 |
| wpa | 951 | 228,658 |

Two small wilderness areas inside refuges, Agassiz and Tamarac, were added to the Boundary Waters.

## What a map maker must know

1. **Outlines are not always public land.** The Mississippi National River and Recreation Area is mostly private and city land: the National Park Service owns 67 of about 53,800 acres. The Forest Service owns 56 percent of the Superior outline and 41 percent of the Chippewa outline. Draw the outline lightly and the layers `nps_land` and `usfs_land` as solid colour.
2. **Water in Voyageurs.** The big lakes are part of the park but are not owned by the National Park Service, so they are missing in `nps_land`.
3. **Places inside places.** The Boundary Waters lies inside the Superior National Forest, the two small wilderness areas inside their refuges. Voyageurs and the Superior outline share 1,229 acres at their border. Draw wilderness above forest and refuge.
4. **State line.** The Saint Croix riverway, the Upper Mississippi refuge and the Northern Tallgrass Prairie refuge are cut at the state line, and `acres` counts only Minnesota. Add `outside_minnesota` if the base map reaches that far; otherwise the Saint Croix shows only its western bank.
5. **Same names.** 47 names of Waterfowl Production Areas occur more than once (for example Anderson six times). Always show the county with the name.
6. **`access`.** `open` 967, `restricted` 6 (three wilderness areas, Agassiz, Sherburne and Tamarac refuges), `closed` 1 (Mille Lacs refuge). The reasons are in `facts.json`, field `notes`.
7. **Link column.** Only addresses that answered a test are in `url`. Production areas have no page of their own (one exception, Townsend); use `district_page` in `facts.json`. The two forests have no `url`, because www.fs.usda.gov refuses automated visitors. Their likely addresses are in `page_not_tested`.
8. **Facts that will go out of date:** opening dates of visitor centers (Voyageurs, Grand Portage, Tamarac) and the hunting rules for 2026-2027.
9. **Fields in `facts.json`.** `about`, `phone`, `hours`, `fee`, `activities`, `hunting`, `rules`, `notes`, `parking` (points with latitude and longitude, 988 places in 566 areas), `trails` (name and miles), `map_pdf` (official map sheet, 32 areas), `public_since` (year when the first piece of land was acquired), `official_acres`, `other_names`, `sources`, `checked`. A missing field means that the source says nothing.

## How completeness was checked

**Waterfowl Production Areas.** The agency's yearly report lists the federal acres for every county on 30 September 2025. In 33 of the 47 Minnesota counties with such land the tracts used here match that report to the tenth of an acre. In 7 more the difference is exactly the land bought since then. In 3 (Big Stone, Douglas, Kandiyohi) it comes from tracts without a purchase date, 559 acres together. In the last 4 a difference of 0.4 to 25 acres is left (Grant, Stevens, Otter Tail, Wright). Total: 227,296 acres now, 225,608 in the report.

| District | Areas here | Agency's own number |
|---|---|---|
| Morris | 252 | 255 |
| Fergus Falls | 224 | 223 |
| Detroit Lakes | 184 | "hundreds" on one page, 165 on another |
| Litchfield | 156 | 156 |
| Windom | 81 | about 80 |
| Minnesota Valley | 36 | over 30 |
| Big Stone | 24 | 27 |

Six areas lie in two districts and are counted in both. The Tamarac district has only easements on private land, so it has no rows. The land is complete; the small differences come from how the agency splits or joins areas. As a second check, 30 official map sheets of the Minnesota Valley district print the acres of an area. 26 agree with the shapes here within 5 percent, and Minnesota Pheasants differs by 1.5 acres. Tiger Lake and Straight River Marsh have grown since their sheets were made, and the Felber sheet also counts the neighbouring Pheasants Forever area.

**Refuges.** All 13 national wildlife refuges with land in Minnesota are in. A search for any other wildlife land of the agency in the state found only Beltrami (see below).

**National Park Service**, shape against its acreage report of 30 September 2026: Grand Portage 709 and 710, Pipestone 302 and 297, Mississippi 53,763 and 53,775. Voyageurs measures 204,378 acres, the report says 218,223. The outline of the Census Bureau measures 204,629, so the shape looks complete; the reported number probably comes from land records and not from the map. Use the official number on the card.

**Forest Service**, shape against its own numbers: Superior 3,884,962 and 3,887,906, Chippewa 1,597,169 and 1,598,139; owned land 2,177,896 and 2,173,343, and 659,253 and 659,251.

**Trail.** 866 miles here, 875 in the yearly report of the trail association; 133 miles along roads in both.

## Choices made here

- Easements on private land were left out everywhere: they are not open to visitors.
- Parts with the same name were joined when they lie within 5 kilometres. In fact the gaps are below 1.8 kilometres inside an area and above 13 kilometres between different areas of the same name.
- Slits narrower than 3 metres between neighbouring tracts were closed.
- Eleven tracts have no name in the source. They went to the named neighbour with the longest common border: Heinola, Forada, Pelican Lake, Howard Farm, Loen, 5-Mile Corner, Svor, Karsky, Doran Lake, Pauley, Des Moines River. Two tracts without a neighbour are called "Unnamed Waterfowl Production Area".
- Some names follow the agency's pages, map sheets and parking list instead of the land table: Tiger Lake (Carver County), Cobb River, Evans Slough, Perbix, Perch Lake, Straight River Marsh, Minnesota Pheasants, Helliksen Prairie, Zillmer Prairie, Hitterdal, Knofczynski, Brookfield, Pheasants Forever. One tract moved from Lincoln to Robert Kaul for the same reason.

## Missing or doubtful

- **Saint Croix below Stillwater** is not in the outline. The National Park Service does not manage that stretch.
- **Upper Mississippi refuge:** 32,392 acres here, 35,113 in the report. The open river channel is not drawn as refuge.
- **Agassiz Wilderness:** the agency's shape measures 5,096 acres, the law says 4,000.
- **Superior Hiking Trail:** these lines are from January 2024, the other trail sections from December 2026. Two gaps remain, 0.7 kilometres near the Split Rock River in Lake County and 0.9 kilometres on the Wisconsin line beside Carlton County.
- **Tiger Lake and Strom Lake:** older map sheets say no hunting, the current hunting map shows them open. The facts say so.
- **Fees** for Grand Portage and the Mississippi area are missing, because those pages did not load.
- **Facts for the two forests** come partly from a search engine's extracts of Forest Service pages.
- **Not included, because no kind was given for them:** campgrounds and day-use areas of the U.S. Army Corps of Engineers, and the Beltrami land in the northwest (87,669 acres, federal land that the state runs).

## Building it again

Scripts in `scripts/`, in this order: `get_nps.py`, `get_fws.py`, `get_usfs.py`, `cmp_usfs.py`, `get_nct.py`, `probe9.py`, `get_wild.py`, `get_hunt.py`, `get_fwstrails.py`, `base.py`, then `build_places.py`, `build_trails.py`, `joins.py`, `facts.py`, `export.py`. `ag.py`, `facts_large.py` and `draw.py` are helpers.
