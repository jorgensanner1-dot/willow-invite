# Regional and county parks, conservation areas and nature preserves of Minnesota (key: regional)

Read on 27 December 2026. State parks, state natural areas, wildlife management areas, federal lands and city parks belong to other readers and are left out, except where a city park is a named regional park.

## Files

| File | Size | Content |
|---|---|---|
| regional.gpkg | 2.5 MB | map layers, EPSG:4326 |
| facts.json | 0.25 MB | facts for 622 places and trails, same ids as in regional.gpkg |
| sources.json | 26 KB | 39 sources with address, date and terms |

### Layers in regional.gpkg

| Layer | Rows | Type | Content |
|---|---|---|---|
| regional | 577 | areas | one row for each place, columns as ordered |
| points | 17 | points | places whose outline could not be found, same columns, acres empty, src "point" |
| trails | 99 | lines | regional trails that are open: 79 in the Twin Cities, 20 in Greater Minnesota. Extra columns: miles, number (T1 to T56 in the plan of the Metropolitan Council, empty for others) |
| trail_land | 67 | areas | land that belongs to the open regional trails of the Twin Cities, for example the wide natural valley of Rice Creek. Same ids as in trails (two have no line: Highway 52 Trail and Grand Rounds Missing Link) |

Draw regional and points together: a place is in one of the two, never in both.

The first letter of an id tells the list: m- Twin Cities regional system and county parks of the seven Twin Cities counties, g- parks named by the Greater Minnesota commission, c- other county parks, n- nature preserves and conservation areas, t- and gt- trails.

## Counts compared with the numbers of the agencies

| Kind | Rows | Acres | What the agency says |
|---|---|---|---|
| regional_park | 92 | 40,698 | Twin Cities: 46 open regional parks, here 52 rows. Greater Minnesota: 39 parks, here 40 rows |
| park_reserve | 16 | 30,851 | Twin Cities: 12 open park reserves, here 16 rows |
| special_feature | 25 | 7,610 | Twin Cities: 8 special recreation features, here 8. Greater Minnesota: 18, here 17 |
| county_park | 268 | 18,391 | no official total exists |
| conservation_area | 56 | 26,373 | no official total exists |
| nature_preserve | 137 | 46,489 | no official total exists |

**Twin Cities regional system.** The tables in the plan of the Metropolitan Council (imagine2050.metrocouncil.org, "What is the Regional Parks and Trails System") name 46 regional parks, 12 park reserves, 8 special recreation features and 56 regional trails that are open. All 66 units and all 56 trails are here. The trails with a number add up to 488.6 miles; the Council says 487. Six units are official pairs or groups of parks that visitors know by separate names, so five of them are split and the fact "part_of" names the official unit:
- Battle Creek and Indian Mounds: Battle Creek, Indian Mounds, Pig's Eye
- Hidden Falls-Crosby Farm: 2 rows
- Lilydale-Harriet Island and Cherokee Heights: 3 rows
- Phalen-Keller: 2 rows
- Hyland-Bush-Anderson Lakes: Hyland Lake, Anderson Lakes, Tierney's Woods, Bush Lake, Normandale Lake
- Mississippi Gorge (Minneapolis and Saint Paul) stays one row.

The split parts together have exactly the area of the official units (56,741 acres). Two planned units, Blakeley Bluffs Park Reserve and Grey Cloud Island Regional Park, are not open and are left out. Only land that the Council marks as open to the public is drawn; Big Marine Park Reserve, for example, shows 212 of 1,753 planned acres.

**Greater Minnesota.** The list of the commission holds 86 designated places: 39 natural resource parks, 18 special recreation parks, 28 trails and one partnership (the Roseau River Water Trail). Its report for 2025 says 84; two were added in 2026. All 57 parks are here, except that the Cook County Mountain Bike Trail System has only a planned line and is left out, and the Great River Park Complex is shown as its two parks, Mississippi River County Park and Bend in the River Regional Park.

**County parks.** 60 counties outside the Twin Cities area have rows. The names come from the web page of each county, 76 county sites were tried. For 15 counties no park run by the county was found: Clay, Cook, Kanabec, Kittson, Mahnomen, Mower, Norman, Pennington, Pine, Pipestone, Pope, Roseau, Stevens, Wabasha and Wilkin. For Cass County only the Deep Portage reserve is here, for St. Louis County only the Boulder Lake area. The official layers of the United States and of the counties were searched again for land of counties that was not in the list; what was left were golf courses, ice arenas, boat landings, fairgrounds and small city parks on county land.

**Nature preserves and conservation areas.** 34 preserves of The Nature Conservancy: every one has its own page that says "open to the public". Its closed lands and those without a page are left out. There are 23 places of counties, cities and non-profit nature centers with facts of their own. The other rows (124) are conservation areas and nature preserves of cities, one township and Dakota County from the official layers; most have only a name, a manager and sometimes an address.

## What was checked

- All shapes are valid multipolygons, all ids are unique, no id is in both layers.
- Overlaps between rows: only Paul Bunyan Savanna inside the Northland Arboretum (that is so in reality) and 17 acres at the Coon Rapids Dam that the Council counts in two parks.
- 175 places have a size stated by their agency. The measured size is within 20 percent for 143 of them; the 24 that differ by more than a quarter are listed below.
- 228 street addresses from the facts were located with the address search of the U.S. Census Bureau. 217 outlines lie within 700 meters of their address. The other 11 were looked at one by one: the search had mixed up two streets, or the address is that of an entrance.
- Every number in the facts (1,362) was searched in the saved pages. Phone numbers of 44 places come from quotes of official pages in a search engine.
- Column url: 365 addresses. Each was opened successfully on the day of reading.

## Missing

- 12 county parks have no known position and are not in the file: Clason Memorial Park and Pine Grove Rest Area (Becker County), Lone Pine Park (Blue Earth), Pat's Grove Park and Schoper-Bush Reservoir (Cottonwood), Rollie Johnson islands (Crow Wing), Seminary Park (Dodge), Boy Scout Triangle (Itasca), Lake Jefferson Fishing Pier (Le Sueur), Hawkeye, Midway and Sunrise Prairie parks (Nobles). Buffalo Lake County Park (Chippewa) and Lake Louisa (Wright) are named in lists, but nothing more was found.
- Trails of Greater Minnesota without a finished part are not drawn: Plains to Port, Glacial Edge, Lake Vermilion, Henderson Scenic Byway, the Soo Line Trail of Mille Lacs County and the Cook County mountain bike trails. The Red Lake River Corridor is a water trail with an unusable line. Songbird and Great Northern trails have no line yet.
- The web sites of Anoka, Blue Earth, Carver, Chisago, Isanti, Lyon and Rice counties and of some cities refuse programs. Their column url is empty. The address is in the fact "web_page_not_tested" (91 places); it was seen in a search engine but not opened.
- Open spaces of Ramsey County with the status "unknown" (Holloway Marsh, Kohlman Creek, Turtle Creek, Willow Lake) are left out.
- Colleges with nature land (Carleton, Saint John's, Gustavus) are left out.

## Doubtful

- **Outline and stated size differ by more than a quarter** (measured / stated acres):
  - larger: Bluffs Traverse 1,279 / 523, Milford Mine 161 / 50, West Ripley 12 / 5.6, Marsh's Landing 2 / 1, Frame's Landing 24 / 14, Clearwater Wayside 9 / 6, Sandy Point 35 / 24, Big Falls 27 / 19, Spring Prairie 629 / 470
  - smaller: Redhead Mountain Bike Park 1,601 / 3,000, Henderson Station 28 / 52, Marcoux Prairie 401 / 713, Moe Woods 121 / 312, Town Hall Prairie 157 / 278, Indian Lake Conservation Area 69 / 120, Finnish Memorial 11 / 17, Fury's Island 7 / 10, Pine Valley 172 / 243, Hole in the Mountain County Park 463 / 647, Pickerel Lake 11 / 15, Ray's Lake 7 / 9.5, Granite Falls Memorial Park 105 / 141
  - Sand Lake/Seven Beavers and Glacial Ridge show only the part that The Nature Conservancy itself owns.
- Shapes with src "gmrptc" are general outlines; the commission calls them approximate.
- Farmers Community Park (Winona County) is drawn with 258 acres as on the county map; the county itself owns only 43 acres there.
- Stone Point Park (Winona County) stands on the county map, but no description was found. Access is "unknown".
- Places with access "unknown" may not be open: Deep Lake, Northerly Park, Lake Minnetonka Islands, Pine Tree Park, Heron Island, some conservation areas of Dakota County and a few city preserves.
- Dakota County gives its park conservation areas no names of their own. They are named here after the nearest city, with a number where needed.
- Wegdahl Park, Schoneman Park, Pine Ridge Park and the three parks of Koochiching County have few facts because no county page was found.

## What a map maker must know

- **Closed now:** Pig's Eye Regional Park (restoration) and Rapidan Dam Park. **Restricted:** Mississippi High Banks (permit needed) and Belwin Conservancy (only some trails). Show the notes.
- Weaver Dunes, Agassiz Dunes, Bluestem Prairie, Quarry Park and Pig's Eye overlap with state natural areas of the state reader, and river parks lie inside the Mississippi National River and Recreation Area of the federal reader. Draw this file above those layers.
- Nine preserves of The Nature Conservancy that are fully state natural areas are left to the state reader: Pembina Trail, Western Prairie (north and south), Twin Valley, Blazing Star, Malmberg, Helen Allison Savanna, Roscoe and Frenchman's Bluff.
- Becklin Homestead shows only the 45 acres of the county; the state wildlife area of the same name lies around it.
- Some city conservation areas may also stand in the list of the city reader. Compare by name and overlap before drawing both.
- 105 shapes come from OpenStreetMap (src "osm"). The app must show "© OpenStreetMap contributors"; the licence is the Open Database License.
- Winona County asks for credit: "Winona County GIS". Lyon, Wright and Faribault counties give their data without any warranty.
- Shapes with src "parcels" are pieces of land that the county owns. No private owner is stored in the output. A parcel layer of Cottonwood County is marked "Internal Use Only"; it was removed, and those parks are points or missing.
- Hours, fees and phone numbers change. The facts are of December 2026.
- The site of the Three Rivers Park District asks some robots of artificial intelligence services not to visit. About 105 of its pages had been read before this was seen; it was not read again. Pages of Ramsey County were opened only once each to test the address.

## Facts

Keys in facts.json: known_for, address, phone, hours, fee, activities (list), notes, other_names, part_of, designated, web_page_not_tested. A key is missing when the source says nothing about it. All texts are written in own words.
