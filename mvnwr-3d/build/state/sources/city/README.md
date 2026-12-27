# City parks of Minnesota (key: city)

State of the data: December 27, 2026. All files were made by the scripts in ../scripts from the downloads in ../raw.

## What is here

| File | Content | Size |
|---|---|---|
| city.gpkg | four layers, see below, EPSG:4326 | 6.5 MB |
| facts.json | facts for 4,474 places of the layer city, by id | 1.0 MB |
| sources.json | 83 sources with title, publisher, page, download address, date and terms | 0.1 MB |

| Layer of city.gpkg | Rows | What it is |
|---|---|---|
| city | 5,685 | the result: one row per named park of a city, a township or a city park board, with its outline |
| points | 62 | named parks of small towns for which no list gives an outline; only the position is known |
| unnamed | 690 | park land of cities without a name; the column label holds a word from the source where there is one ("Open Space #2") |
| elsewhere | 208 | places that the park lists of cities also name but that belong to a regional park, a county, a state recreation area or a non-profit organisation |

### Columns of the layer city

- id, name, kind (always city_park), manager (empty for 215 places where nothing official says who runs them), county, city (town in which the park lies, or the nearest one for townships), acres (whole number; 0 means less than half an acre), acres_exact (two decimals), url (tested, the page of this very park; 1,579 places), access, src.
- type: a finer word for the kind of place, taken from its name or its class in the source (park 4,609; nature area 239; sports ground 217; open space 215; square or plaza 101; greenway or trail 63; beach 49; playground 48; dog park 36; recreation center 33; garden 25; water access 17; overlook 17; memorial 8; nature center 7; zoo 1).
- playground: yes, no or empty (not known). yes 2,855; not known 2,663; no 167. "yes" comes from the lists of the cities, from their web pages, or from a playground that lies inside the outline (OpenStreetMap or the list of playgrounds of the other reader).
- access: open 4,699; unknown 983; closed 2; restricted 1. "open" only where a list says so or where the city has a page about the park; "unknown" does not mean closed.
- address: street address where a list or a page gives one (3,098 places).
- also_in: other lists that have the same place. basis: what the row rests on. outline: who drew the outline.
- inside: id of a larger place of this layer in which the place lies (8 rows). regional_id: id of the same place in the file of the reader for regional and county parks (123 rows, compared with that file as of December 27, 17:36 UTC).

## Numbers

- Named places with an outline: 5,685 (3,110 in the seven counties of the Twin Cities, 2,575 in the other counties), in all 87 counties; 83 of them are run by townships. Together 87,753 acres.
- What the rows rest on: list of the county 2,127; list of the city or park board 1,859; national list of 2023 998; OpenStreetMap only 587; OpenStreetMap and the web site of the city 44; municipal map of the state 36; web site or list of the city, outline from land parcels 19; metro list of 2020 11; federal names file of 2021 4.
- Who drew the outline: mapped by the agency 3,962; national list 1,005; OpenStreetMap 654; land parcel 53; metro list of 2020 11.
- facts.json: activities 3,496; about 3,415; address 3,098; phone 1,792; hours 1,479; note 152; fee 32. The text "about" was written by hand for 244 well-known places; for the others it is a sentence made from the list of features that the city or county gives.

## Which source is best where

No official statewide list of city parks exists. The Metropolitan Council has a joint file of city and county parks for the seven metro counties, but it is from February 2020. The U.S. Geological Survey's national database (PAD-US 4.1) has the city parks from a data share of May 2023. OpenStreetMap is uneven outside the larger cities. I compared each of them with the own lists of the cities. "Found" is the share of the parks on the city's own list that the other source has at the same place; "same shape" is the common area divided by the joint area.

| City (parks on its own list) | OpenStreetMap: found, same shape | PAD-US: found, same shape | Metro file of 2020: found |
|---|---|---|---|
| Minneapolis (189) | 72 %, 0.87 | 83 %, 0.91 | 63 % |
| Saint Paul (178) | 71 %, 0.85 | 94 %, 0.97 | 79 % |
| Duluth (142) | 39 %, 0.76 | 40 %, 0.72 | |
| Rochester (121) | 74 %, 0.87 | 60 %, 0.81 | |
| Bloomington (91) | 69 %, 0.90 | 71 %, 0.97 | 70 % |
| Burnsville (85) | 55 %, 0.83 | 87 %, 1.00 | 86 % |
| Moorhead (53) | 79 %, 0.91 | 94 %, 1.00 | |
| Minnetonka (52) | 75 %, 0.76 | 92 %, 0.97 | 88 % |
| Mankato (51) | 47 %, 0.85 | 71 %, 0.83 | |
| Edina (46) | 87 %, 0.92 | 85 %, 0.96 | 87 % |
| Faribault (41) | 76 %, 0.73 | 85 %, 0.97 | |

Order used: own list of the city, then the list of the county, then older city lists, then the metro file of 2020, then PAD-US, then OpenStreetMap. A lower source only adds places that the higher ones do not have. In a city with an own list, a place that only a lower source names was left out unless it lies on city land or the web site of the city names it. Places known only from OpenStreetMap were checked against the owner of the land where the county publishes its parcels.

The municipal maps of the Minnesota Department of Transportation (2025 and 2026) name local parks in small towns and give their position, but no outline. They were read for towns that have no list of their own. Every park that only these maps or the federal names file of 2021 have was looked at on the aerial photo of 2025 before it was taken over.

## How complete it is

Numbers that the cities themselves state, compared with this file:

| City | The city states | Here | Address |
|---|---|---|---|
| Minneapolis (Park and Recreation Board) | 185 park properties | 152 + 56 in the layer elsewhere | https://www.minneapolisparks.org/about-us/ |
| Saint Paul | 186 parks and open spaces | 170 + 14 in the layer elsewhere | https://www.stpaul.gov/departments/parks-and-recreation/about-us |
| Duluth | 129 parks (annual report 2016, read through a search index; the address does not answer any more) | 134 + 3 in the layer elsewhere | https://duluthmn.gov/media/5507/annual-2016-final.pdf |
| Rochester | over 115 public parks | 115 + 4 in the layer elsewhere | https://www.rochestermn.gov/council-administration/plans-reports-studies/natural-area-management-plan/ |
| Bloomington | 97 parks and green spaces | 89 + 4 in the layer elsewhere | https://www.bloomingtonmn.gov/pr/parks-and-recreation-department |
| Lakeville | 68 parks and 20 conservation areas | 94 | https://lakevillemn.gov/1291/City-Parks-and-Park-Facilities |
| Plymouth | 79 park properties (plan for 2040, read through a search index) | 75 + 1 in the layer elsewhere | https://greenstep.pca.state.mn.us/sites/default/files/2024-04/ParkSystemPlan.pdf |
| Burnsville | 76 parks | 77 | https://burnsvillemn.gov/138/Parks-Trails |
| Brooklyn Park | 60 parks | 57 + 3 in the layer elsewhere | https://www.brooklynpark.org/parks/ |
| Maple Grove | more than 50 parks (the list on the site has 62 names) | 67 + 2 in the layer elsewhere | https://www.maplegrovemn.gov/540/Parks-and-trails |
| Elk River | 41 parks and one conservation area | 41 + 3 in the layer elsewhere | https://www.elkrivermn.gov/parks |
| Fridley | 39 neighborhood parks | 38 + 1 in the layer elsewhere | https://www.fridleymn.gov/Community-Recreation/Parks-Trails |
| North Mankato | 21 parks (comprehensive plan of 2023) | 22 |  |
| Willmar | over 30 parks | 26 + 1 in the layer elsewhere + 2 points | https://willmarmn.gov/parks_and_trails/ |

- The names on the web sites of 81 cities were compared with the file: 1,034 names were found; the ones that were missing were added where an outline or a position could be found. The rest is listed below.
- Second check with another official source: the municipal maps of 699 towns show 1,060 local parks with a name. 881 of them are in these files at the same place under the same or a very similar name, 60 more at the same place under another name. The others were looked at on the photo; 36 were added with an outline and 55 as points, the rest shows no park any more, lies on school ground, or is outside the towns without a list.
- Size check: the pages of the cities state a size for 564 of the parks. The measured size is within 10 % of it for 348, within 25 % for 437. Most of the others are pages that count only the developed part, or that include a lake or a golf course.
- Photo check: of 24 random places that only PAD-US has, all 24 show a park or open city land; of 30 random places that only OpenStreetMap has, 29 do (the thirtieth, a school stadium, was taken out).
- Towns: of the 856 cities of Minnesota, 585 have at least one named park here, 95 more have only park land without a name, and 176 have none. The 176 are small (48,290 of 4,932,797 people); the largest are Northern (3,905), Rock Creek (1,782), Winnebago (1,393), New Richland (1,206), Mahnomen (1,183), East Gull Lake (1,090), Watkins (1,033), Lilydale (991), Pine River (934), St. Stephen (824), Rushford Village (806), Sebeka (749).

## Missing or doubtful

- Parks named on city web sites for which I found neither an outline nor a safe position: Alexandria (Lake Burgen); Albert Lea (Summer Park); Clearwater (Depot Park, Riverside Park, Veterans Memorial Park); Cottonwood (North Star Park); Delano (Big Rock Park, Sunset Community Park); Fosston (Veterans Memorial Park); Ghent (Bluebird Park); Hugo (Prairie Park); International Falls (Riverside Park); Lakeville (Middle Creek Park, Voyageur Park); Le Sueur (Pierre Le Sueur Park); Little Canada (Veterans Memorial); Little Falls (Gamradt Park); Lynd (Parkside Rest); Maple Grove (Village Park); Maple Plain (Tot Lot); Mounds View (Tribute Park); New London (Ryane Clark Park); Otsego (Friedrich Park, Highlands of River Pointe Park); Pequot Lakes (Paul Park); Rogers (Territorial Park); Roseau (Gilbertson Field); Sartell (Lake Francis Park, Linear Park); Sauk Rapids (Little Acorn Park, Tower Park, Lions Sunset Park); St. James (Downtown City Park, Rotary Park); St. Joseph (Cloverdale Park, Monument Park, Rivers Bend Park); St. Peter (Hallett Park); Stanford Township (Stanford Township Park, Lyndon Cedarblade Township Park: named in the federal file of 2021, but nothing can be seen on the photo); Vadnais Heights (Maybell Park); Waite Park (Rock Island Park); Windom (Dynamite Park).
- In 33 counties no open parcel data exist, so places known only from OpenStreetMap could not be checked against the owner there. For 215 places the manager is empty, mostly for this reason.
- PAD-US is of 2023: parks opened since then are missing in cities without an own list, and closed ones may still be there.
- Rows with outline "land parcel" (53) show the parcel of the city at the address or position of the park, which can be a little larger or smaller than the park itself.
- Some cities list open space and undeveloped park land. Where the city says that nothing has been built yet, facts.json has a note.
- Web sites that refuse automatic readers (among others plymouthmn.gov, blainemn.gov, woodburymn.gov, edenprairiemn.gov, minnetonkamn.gov, edinamn.gov, chanhassenmn.gov, cityofsavage.com) could not be tested, so these places have no url. cityofeagan.com could not be reached.
- ParkServe (Trust for Public Land), the origin of most city parks in PAD-US, has newer data, but its terms do not allow this use; only the public release inside PAD-US was used.

## What a map maker must know

1. Draw the layer city, larger places first, so that a small park inside a larger one stays visible and can be touched.
2. 123 city nature preserves and conservation areas are also in the file for regional and county parks. Use the column regional_id to draw them only once. The row here usually has the better name, address and page, because it comes from the city.
3. The layer elsewhere is not meant to be drawn as city parks. It is useful in two ways: the names of well-known parts of the regional parks (Boom Island Park, Lake Harriet Park, Harriet Island and so on) can be used as labels, and rows with in_regional = no (23) are not in the file for regional parks, so take them from here if they are wanted. relation and belongs_to say why a row is there.
4. The layer points can be shown as small markers. The position is good to about 100 meters.
5. The layer unnamed can be drawn as plain green land without a card.
6. acres is 0 for 448 very small places; write "less than half an acre" there.
7. A few names have Dakota letters (Waḳaƞ Ṭípi, Uŋči Makȟa, Míča, Mni Waṡte, Wic̣aḣapi). The font of the map must have these letters.
8. Credit: "© OpenStreetMap contributors" is needed because 654 outlines and many playground marks come from there. The Open Database License asks that a changed database that is passed on to others stays under the same license. Winona County asks for this credit: "Winona County GIS Department, Minnesota Department of Natural Resources and US Geological Survey, Gap Analysis Program (GAP)". The other sources are named in sources.json.
9. Hours, phone numbers and features are from December 2026 and can change; the page in url is the place to check them.

## Not used, not done

- The Overpass servers of OpenStreetMap were not used after a note in raw/osm said that they had blocked this address; a full extract of Minnesota was used instead.
- Where a server refused, it was left alone. No page behind a sign-in was read.
