# State lands of Minnesota (key: state)

Lands of the Minnesota Department of Natural Resources (called "the state" below), read on 27 December 2026.

## Files

| File | Size | Content |
|---|---|---|
| state.gpkg | 16.5 MB | all map layers, EPSG:4326 |
| facts.json | 1.9 MB | facts for each of the 2,291 places, same ids as in state.gpkg |
| sources.json | 19 KB | 13 sources with address, date and terms |

### Layers in state.gpkg

| Layer | Rows | Type | Content |
|---|---|---|---|
| state | 2,231 | areas | state parks, state recreation areas and state waysides (legal boundary), scientific and natural areas, wildlife management areas, aquatic management areas |
| forests | 60 | areas | state forests, legal boundary |
| park_land | 82 | areas | the land that the state manages inside the parks, recreation areas and waysides |
| forest_land | 60 | areas | the land that the state forestry division manages in the state forests |
| entrances | 82 | points | entrance or visitor center of each park, recreation area and wayside, with address and phone |
| parking | 1,769 | points | parking places of natural areas (214, most with directions) and wildlife management areas (1,555) |
| forest_campgrounds | 49 | points | campgrounds in state forests |
| closed_parts | 16 | areas | parts of 13 places that are closed, closed in some seasons, or have hunting limits |

The first four layers have the columns id, name, kind, manager, county, city, acres, url, access, src. An id is the state's own number, for example spk-00100 (Afton State Park). The same id joins all layers and facts.json. In park_land and forest_land the acres are those of the managed land.

## Counts compared with the numbers of the state

| Kind | Rows | Acres (measured) | What the state says |
|---|---|---|---|
| state_park | 64 | 256,856 inside the legal boundary, 214,070 managed | "64 state parks, nine state recreation areas and nine state waysides, totaling over 235,000 acres" (https://www.dnr.state.mn.us/parks-trails/index.html). The managed land here adds up to 235,833 acres. |
| state_rec | 9 | 25,338 and 21,142 | same sentence |
| state_wayside | 9 | 630 and 621 | same sentence |
| sna | 172 | 197,049 | "171 locations", "over 193,000 acres" (https://www.dnr.state.mn.us/mcvmagazine/issues/2026/sep-oct/rare.html) |
| wma | 1,499 | 1,388,122 | "1,521 public wildlife areas encompassing 1.39 million acres" (https://www.dnr.state.mn.us/wmas/index.html) |
| ama | 478 | 28,870 | "more than 700 AMAs" (https://www.dnr.state.mn.us/amas/index.html) |
| state_forest | 60 | 8,293,893 inside the legal boundary, 3,178,641 managed | "60 state forests" (https://www.dnr.state.mn.us/forestry/index.html) |

### How completeness was checked

- The map data was compared with the lists behind the state's own search pages. All 1,753 units of wildlife management areas, 478 aquatic management areas, 172 natural areas and 60 forests are in both, with the same ids.
- Parks, recreation areas and waysides match the official numbers exactly, and the managed acres match too.
- Natural areas: 172 against 171. The extra one is Maurice O'Link Ribbed Fen, which lies completely inside Red Lake Peatland and is missing from the state's website list. It is kept, because the state has a record for it.
- Wildlife management areas: 1,499 against 1,521. The acres agree. The public map layer holds only areas that the public can reach. In the state's land records 55 more project numbers exist that are not in the public layer.
- Aquatic management areas: 478 against "more than 700" (48,000 acres in a state fact sheet of 2025). The state writes that its public layer holds only parcels that are open to the public. The other areas are therefore not in these files.

## What is missing or doubtful

- About 220 aquatic management areas and about 20 to 55 wildlife management areas that the state does not publish on its public map.
- Upper Sioux Agency (closed on 16 February 2024, land given to the Upper Sioux Community) and Hill-Annex Mine (ended in 2024) are no longer state parks and are not in the files.
- Banning State Park is closed for construction and is planned to reopen in October 2027. Its access is "closed" for that reason.
- St. Croix Islands State Recreation Area: the state has no page and gives no visitor facts. Access is "unknown".
- Wawina Peatland Scientific and Natural Area: the state owns no land there. Access is "unknown".
- Cold Spring Heron Colony: the land data says that there is no public access, but the website lists it with a parking place. It is marked "open".
- Seven places are smaller than half an acre and have 0 in the column acres. The exact size is in facts.json (acres_exact).
- Five places in the layer state and 27 forests have no city, because the nearest one is too far away or the forest is very large.
- Seven of the 82 entrance points for parks and recreation areas have no street address, because the state gives none or only a mailing address. The nine waysides have none either.
- Notices about closures were read on 27 December 2026 and will become outdated. They carry their date in the text.
- Special deer hunts are given for the season 2026 to 2027 only (hunts_2026_2027).
- Descriptions of 1,430 wildlife management areas and all aquatic management areas were put together by rule from data fields of the state (land cover, kinds of game, name of the water). The other descriptions were written by hand from the state's pages and records.

## What a map maker must know

1. **Private land inside boundaries.** The legal boundary of a park or forest contains private land. The state writes: "We strongly urge all users of this data to display the Statutory Boundary polygons on maps by means of an outline rather than a solid fill". So draw parks (layer state) and forests as an outline, and fill only park_land and forest_land. The Richard J. Dorer Memorial Hardwood State Forest, for example, covers 1,016,227 acres, of which 48,840 are managed by the state.
2. **Fishing strips on private land.** 181 aquatic management areas have access "restricted". They are private land where the state only holds the right for anglers to walk and fish. Do not color them like a park.
3. **Overlaps.** 44 pairs of places overlap by more than an acre, for example natural areas inside state parks. Draw natural areas above parks and wildlife areas. A tap can hit two places.
4. **Closed parts.** The layer closed_parts has the kinds closed, seasonal, sanctuary, no_way_in and hunting_limit, each with one sentence in the column rule. Other closed parts have no shape and are named in facts.json (closed).
5. **Meaning of access.** open: visitors may enter, within the rules in facts.json. restricted: closed in some seasons, permit needed, no public way in, or fishing only. closed: nobody may enter now. unknown: the state gives no clear answer.
6. **Terms.** The state allows derived maps for personal use, asks to be named ("MNDNR must be acknowledged as having contributed to any derivative work"), and does not allow the data set as a whole to be passed on. Its name as a brand and its logos may not be used. Suggested credit: "Land data: Minnesota Department of Natural Resources". The boundaries are for reference only, not for navigation or legal questions.
7. **Addresses of pages.** Each page address with an id was checked against the state's record service, which fills these pages. Pages of the state also answer when an id is wrong, so a normal link check proves nothing. The nine waysides share one page. All 170 map files (map_pdf) were opened as a test.
8. **Size on a phone.** The four area layers have about 870,000 corner points. Simplify them for small scales, and keep full detail only for large scales.

## Fields in facts.json

Fields are left out when the source gives nothing.

- All: known_for, hunting, closed, notes, acres_exact (only for places under 10 acres), established, phone, office
- Parks, recreation areas, waysides: hours, fee, address, phone_note, campground (true or false), camping, activities, trails, dogs, hunts_2026_2027, managed_acres, private_land, map_pdf
- Natural areas: dogs, trails, also_allowed, rules, directions, owner (when the land belongs mostly to somebody else)
- Wildlife management areas: game, dogs, trails, camping, rules, restrictions, alerts, wheelchair, directions, parking_lots, water_accesses, parts (name, acres, url of each unit), map_pdf
- Aquatic management areas: allowed_uses, waters, trout_stream, shoreline, parts_count
- State forests: activities, camping, campground, campgrounds, fee, managed_acres, private_land, alerts, map_pdf

## How to build it again

Run from raw/, in this order: scripts/fetch_detail.py, scripts/build_geom.py, scripts/build_facts.py (it also runs build_facts2.py), scripts/build_gpkg.py, scripts/build_sources.py. The checks are in scripts/check_out.py and scripts/chk_text.py.
