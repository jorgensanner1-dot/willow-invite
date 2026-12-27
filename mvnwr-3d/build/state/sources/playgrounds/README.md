# Playgrounds in Minnesota (key: playgrounds)

State of the data: 27 December 2026. All positions are points in EPSG:4326.

## Files

| File | Size | Content |
|---|---|---|
| playgrounds.gpkg, layer `notable` | 1.6 MB for both layers | 82 playgrounds worth a trip, each with two sentences and visitor facts |
| playgrounds.gpkg, layer `all` | | 5,175 playground sites in all of Minnesota |
| facts.json | 0.2 MB | facts for the 82 notable ones, and park hours for 540 other sites |
| sources.json | 0.05 MB | 100 sources with date and terms; the key matches the column `src` |

## Counts

Notable: 82 (56 in the seven Twin Cities counties, 26 elsewhere). 46 are built for children of all abilities, 32 are nature play areas, 30 are very large; a place can be in more than one group.

All: 5,175 sites (2,799 in the seven Twin Cities counties, 2,376 elsewhere).

| Where the playground is (`setting`) | Sites |
|---|---|
| park | 2,978 |
| school | 1,001 |
| not known | 629 |
| housing area | 249 |
| church | 158 |
| campground or resort | 55 |
| child care | 40 |
| other, business, rest area, attraction | 65 |

From OpenStreetMap to the layer: 6,028 mapped objects in Minnesota, minus 234 private ones, 5 wrongly tagged ones and 4 that were replaced since, gives 5,785 objects. Parts of one playground (up to 30 meters apart in the same park or school) were joined, which gives 5,154 sites. 21 were added from the operators themselves.

## How complete it is

| Agency | Number the agency states | In this layer |
|---|---|---|
| Minneapolis Park and Recreation Board | 121 play areas (annual report 2025) | 118 sites on its land |
| City of Saint Paul | 77 playgrounds (fact sheet, no date) | 77 sites on its land |
| Three Rivers Park District | 14 play areas (status page), 16 symbols on its map | 13 of the 16 were in OpenStreetMap, the other 3 were added |
| City of Roseville | 28 parks with a playground (list of March 2025) | 21 found by name, 3 missing, 4 names could not be matched |
| City of Eagan | 40 parks with a playground (parks list) | 21 found by name, 14 missing, 5 names could not be matched |

So the two big cities are nearly complete, but some suburbs are not: in Eagan about a third to a half is missing. 608 of the 856 cities of the state have at least one playground here. Small towns are the largest gap.

## Missing or doubtful

- 793 sites have no known name and are called "Playground" (`named` = 0). 379 sites are named after a school, church or park that is only close by (`name_from` says "next to" or "near").
- Few playgrounds have details in OpenStreetMap: the surface is known for 229 sites, accessibility for 71. An empty field means not known, never "no".
- `access` is "unknown" for 4,498 sites because OpenStreetMap does not say. Many in housing areas are probably for residents only. School playgrounds are marked `school` = 1 and are normally not for the public during school hours.
- Some outlines in OpenStreetMap cover a whole lot, so `area_sqft` can be far too large.
- Five notable places have official sites that refuse automated readers (Woodbury, Eden Prairie, Edina, Savage; for Moorhead the old page is gone and no address is given). Their official text was read through a web search index. The column `url_check` says so.
- For two places the official page is that of a tourism office: Bemidji (state) and Fergus Falls (region). For Rochester it is the city's tourism office. For Jordan the address is the city's general parks page.
- Positions: 64 of the 82 come from OpenStreetMap outlines or points with the right name or park, the other 18 from the operator's own map or plan or from the state's aerial photos. The column `position` says which. Least exact are Ney Nature Center (about 60 meters), Hartley in Duluth (20), Redwood Park in Apple Valley (15) and Commons Park in Fridley (10).
- Left out on purpose: Brewers Bluff Park in Saint Paul (not built yet), Gooseberry Mound Park in Moorhead (old playground removed, new one planned for spring 2027), the ship playground at West Medicine Lake in Plymouth (removed in 2025, though guides still praise it), Promise Park in Buffalo (no official page found) and indoor playgrounds.
- Park hours in facts.json for sites that are not notable were entered by the agencies in 2020.

## What a map maker must know

- Credit "© OpenStreetMap contributors" must be visible. The layer `all` is made from OpenStreetMap; if it is passed on to others, it must stay under the Open Database License.
- Draw by `rank`: 1 notable, 2 in a park, 3 everything else. Show rank 3 only at close range.
- The notable places are also in `all` (`notable` = 1, `notable_id` = id in the other layer; 87 rows because five have two separate parts). Draw them from one layer only.
- Use `name` as the label; `ground` is the park or school around it. Do not show the label "Playground" for `named` = 0.
- Fees and hours are of December 2026. All Three Rivers play areas and the zoo's are closed in winter. The Hartley playscape is open to the public only on Saturday and Sunday from 9 a.m. to 4 p.m.
- `access` = "restricted" means a ticket or fixed hours. Fee places are the Minnesota Zoo, the Landscape Arboretum and the Northland Arboretum; Lake Elmo Park Reserve needs a vehicle permit.
- `acres` is empty in both layers, because these are points.

## How it was made

The task named Geofabrik as the source of the extract. Its server could not be reached from here (the connection was reset each time), so the extract was made with "OSM by the Slice" of OpenStreetMap US, with the same data at 27 December 2026, 15:47 UTC. Names come first from the playground itself, then from the smallest named park, school or other ground around it, then from the Metropolitan Council's park layer, the state's school file and the federal PAD-US database. The scripts are in `scripts/` (20, 30, 40, 50 and 60 are the main steps); the large extract was deleted after use.
