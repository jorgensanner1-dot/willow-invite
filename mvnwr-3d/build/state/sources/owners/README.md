# Owners of land in the seven Twin Cities counties

Prepared on 27 December 2026 from the tax records of Anoka, Carver, Dakota, Hennepin, Ramsey, Scott and Washington counties, for a private map of one person.

## The most important points

- The file holds 1,041,440 pieces of land. 1,037,068 of them (99.6 percent) carry a name.
- In Anoka, Dakota, Hennepin and Ramsey counties the name is the **owner**. In Carver, Scott and Washington counties the public file only gives the **taxpayer**. That is usually the owner, but not always. The card must say "Taxpayer" there (column `name_is`).
- For some parcels a county withholds the name. The law provides for this, among others for judges and for people in the state program that keeps addresses secret. These names are not in the file. They must never be filled in from another or an older file.
- The names may be shown on the private map of one person. They must not be put on a web address that other people can open. The reasons are in the section "Rules".

## Files

| File | Content |
|---|---|
| `owners.gpkg` (406 megabytes) | seven layers, one per county: `anoka`, `carver`, `dakota`, `hennepin`, `ramsey`, `scott`, `washington`; longitude and latitude (EPSG:4326), one row per shape, multipolygons |
| `top200_owners.csv` | the 200 most frequent owners with kind, number of parcels, acres and counties, as a check of the rules; there is no private person among them |
| `tiles_estimate.json` | number of parcels and points per county, measured tile sizes |
| `sources.json` | all sources with address, date and terms |

## Columns

| Column | Meaning |
|---|---|
| `pin` | the county's parcel number; for several units on one shape, the lowest number; empty for 1,398 common areas in Dakota County and some shapes in other counties |
| `owner` | the name exactly as the record writes it (only repeated blanks removed). Two name fields are joined with "; ". Several owners on one shape: "12 owners". Empty when the public record gives no name |
| `owner_kind` | `public`, `business`, `person`, or `unknown` when there is no name |
| `address` | street address of the land in normal capitals, with the usual short forms (St, Ave, NE). "and 3 more" means that further addresses lie on the same shape |
| `city` | city or township |
| `acres` | measured from the shape in EPSG:26915, two decimals, because most city lots are smaller than one acre |
| `use` | land use or tax class in plain words |
| `units` | number of separately taxed units on the shape: 1 for a normal parcel, more for condominiums and similar buildings, 0 when there is no tax record. Garages and storage units are not counted when there are homes in the same building |
| `name_is` | `owner` or `taxpayer`; empty when there is no name |
| `src` | key of the source in `sources.json` |

Mailing addresses, values, sales and phone numbers were never downloaded.

## Which file is used, and how complete it is

| County | Newest and best public file | The name is | Records | With a name | Share |
|---|---|---|---|---|---|
| Anoka | county file, published 23 December 2026 | owner | 140,587 | 139,267 | 99.06 % |
| Carver | county file, exported 26 December 2026 | taxpayer | 48,759 | 48,240 | 98.94 % |
| Dakota | county file, updated 23 December 2026 | owner | 167,343 | 167,334 | 99.99 % |
| Hennepin | county file, monthly extract with sales up to November 2026 | owner | 448,388 | 443,213 | 98.85 % |
| Ramsey | county file, tax data of 24 December 2026 | owner | 167,895 | 164,743 | 99.90 % |
| Scott | county file, updated 23 December 2026 | taxpayer | 62,301 | 62,073 | 99.63 % |
| Washington | regional file, exported 1 October 2026 (the county refers to it) | taxpayer | 119,454 | 119,393 | 99.95 % |

- The **regional parcel file** of the Metropolitan Council holds all seven counties in one form. Its present edition was exported between 25 September and 19 October 2026. Six counties offer a file of their own that is two to three months newer, so those were taken. Washington County refers to the regional file.
- The ZIP file of the regional data carries a server date of 8 December 2026 but holds the edition of July 2026. Its names are out of date and were not used.
- The **statewide file** of the Minnesota Geospatial Information Office is made from the regional file and is no newer. The marks for withheld names that the county files and the regional file carry in Dakota, Hennepin, Scott and Washington counties are missing in it. What stands there instead was not looked up. For this reason the statewide file must not be used for names.
- How the counties mark a withheld name: Anoka, Carver and Ramsey write the parcel number in place of the name, Washington writes "PIN#" and the number, Dakota "TAXPAYER", Hennepin "NAME UNAVAILABLE", Scott "PRIVATE DATA". Some of these marks were newer than the regional file, which is one more reason to use the newest files.
- The records in the table are the numbers that the counties' own services state (addresses in `sources.json`, field `agency_count_url`). Every record was received.

## Counts

| County | Shapes | With a name | Person | Business | Public | Unknown | Shapes with several units | Points |
|---|---|---|---|---|---|---|---|---|
| Anoka | 139,461 | 138,229 | 121,152 | 11,945 | 5,132 | 1,232 | 536 | 1,193,809 |
| Carver | 48,092 | 47,842 | 39,507 | 6,000 | 2,335 | 250 | 254 | 466,379 |
| Dakota | 150,573 | 149,168 | 129,177 | 13,924 | 6,067 | 1,405 | 399 | 1,214,563 |
| Hennepin | 379,815 | 378,707 | 328,111 | 39,023 | 11,573 | 1,108 | 2,906 | 2,843,799 |
| Ramsey | 149,579 | 149,467 | 128,659 | 16,770 | 4,038 | 112 | 1,031 | 985,040 |
| Scott | 61,939 | 61,729 | 52,008 | 6,988 | 2,733 | 210 | 176 | 546,362 |
| Washington | 111,981 | 111,926 | 93,145 | 12,149 | 6,632 | 55 | 1,028 | 1,009,587 |
| **All** | **1,041,440** | **1,037,068** | **891,759** | **106,799** | **38,510** | **4,372** | **6,330** | **8,259,539** |

There are fewer shapes than records because units on the same shape were joined (condominiums, townhouse groups drawn as one shape). 2,985 manufactured homes in Ramsey County were left out: their owners own the home, not the land. The land shows the owner of the park.

## How the shapes were made

- Units with the same shape became one row. Units that overlap because they lie on different floors of one building were joined. Where homes were drawn on top of a larger common area, the homes were cut out of the common area.
- Borders between neighbours were simplified once and used for both sides, so no gaps open. No border moved by more than 0.25 metres (checked on 20,000 shapes in each county, or on all).
- All shapes are valid. Small overlaps that the counties' own records contain remain: about 30 acres in all seven counties, most of them in Washington County.

## How completeness and correctness were checked

- **Number of records:** equal to the number stated by each service (see above).
- **Area:** the parcels cover 84 to 97 percent of the land of each county according to the Census Bureau; the rest is streets and highways. Of about 29,500 squares of 500 by 500 metres, 837 have less than 30 percent parcels, and 779 of these are mostly lakes or rivers. The others lie at highways and small waters.
- **Comparison with the regional file of October:** parcels that no longer exist in the newer county files are covered by newer parcels. What is not covered adds up to less than 70 acres. In Ramsey County the regional file also has road land and water without an owner; these were left out.
- **Random check:** for 3,000 parcels in each county, owner, address and place agree with the county record in all 21,000 cases.
- **Known places:** for example Mall of America, the State Capitol, Minnesota Zoo, Mystic Lake (land held in trust by the United States) and the refuge land in Bloomington, Carver and Louisville Township show the right owner.
- **Owner kinds:** of 38,339 parcels that the Metropolitan Council lists as publicly owned, 98.9 percent are `public` here. Most of the others belong to companies of public agencies or have been sold since. All 200 most frequent owners were read one by one. In a sample of 170 difficult personal names and 110 names of organisations, 4 were wrong; 3 of these patterns were corrected afterwards.

## What is missing or doubtful

- Carver, Scott and Washington counties: taxpayer instead of owner (see above). The names of Washington County are of 1 October 2026.
- Dakota County gives the buyer when land is sold in instalments, and at most one further owner. The name fields are short (35 characters in Hennepin, 40 in Dakota, 50 in Scott County), so long names are cut off.
- 4,372 shapes have no name: new lots whose record is not complete, common areas, vacated streets, and the withheld names. The file does not say which of them are withheld, because such a mark would point at people who need protection. They look the same as other shapes without a tax record: no name, no address, no use.
- `owner_kind` is worked out from the words in the name. Family trusts and estates count as `person`. A land trust, a company with one member or a nonprofit counts as `business`. Tribal governments, including land that the United States holds in trust, count as `public`; this does not mean that the land is open to visitors. For "12 owners" the kind is that of most owners.
- The same public body is written in many ways ("CITY OF MPLS", "CITY OF MINNEAPOLIS", "CITY OF MPLS PARK BOARD").
- The land use in Hennepin County for tax-exempt land comes from the regional file of October 2026.
- Shelters and group homes are shown only as "Charity", because their location is sensitive.
- Parcel borders are drawings for tax purposes. They are not a survey.

## Rules that apply to this data on 27 December 2026

This is a summary of the texts, not legal advice.

**Government data are public unless a law says otherwise.**

- Minnesota Statutes, section 13.01, subdivision 3: the chapter "establishes a presumption that government data are public and are accessible by the public for both inspection and copying unless there is federal law, a state statute, or a temporary classification of data that provides that certain data are not public." https://www.revisor.mn.gov/statutes/cite/13.01
- Section 13.03, subdivision 1: "All government data collected, created, received, maintained or disseminated by a government entity shall be public unless classified by statute, or temporary classification pursuant to section 13.06, or federal law, as nonpublic or protected nonpublic, or with respect to data on individuals, as private or confidential." https://www.revisor.mn.gov/statutes/cite/13.03
- The name of the owner and of the taxpayer in the tax record is therefore public, except in the cases below.

**What is not public.**

- Section 13.51: assessors' data on income properties such as "detailed income and expense figures" and "lease information", and "Income information on individuals". None of this is in the file. https://www.revisor.mn.gov/statutes/cite/13.51
- Section 13.045, subdivision 4a (Safe at Home, the state program that keeps addresses secret, for example for victims of domestic violence): after a participant's notice, "the government entity must not disclose the program participant's identity data in conjunction with the property identified in the written notice in the entity's real property records", with a few exceptions. https://www.revisor.mn.gov/statutes/cite/13.045

**Judges and other judicial officials.**

- Section 480.50, subdivision 2 (in force since 1 January 2026): "the personal information of all judicial officials collected, created, or maintained in real property records is private data on individuals". It applies once the official has filed a notice for the parcel (subdivision 3). Then the county "must not disclose the individual's personal information in conjunction with the property identified in the written notice" (subdivision 4). https://www.revisor.mn.gov/statutes/cite/480.50
- Section 480.40, subdivision 2: "no person, business, association, or government entity shall knowingly publicly post, display, publish, sell, or otherwise make available on the Internet the personal information of any judicial official." Personal information includes the home address. Subdivision 3 names exceptions: "the display of a property address on a real estate or mapping platform when the address is not displayed or disclosed in connection with any ownership or occupancy information", and paragraph (b): "Subdivision 2 does not apply to personal information of judicial officials collected, created, or maintained in real property records." https://www.revisor.mn.gov/statutes/cite/480.40
- Section 480.45: if such information is posted on the Internet by anyone, the official may send a sworn statement, and the person who posted it "shall remove the publicly posted personal information within 30 days". For property records only government entities, and postings that a statute requires, are free from this duty. https://www.revisor.mn.gov/statutes/cite/480.45
- Section 13.991 says the same for data outside property records and refers to section 480.50 for property records. https://www.revisor.mn.gov/statutes/cite/13.991
- Federal judges: Public Law 117-263, section 5934(d): "no person, business, or association shall publicly post or publicly display on the internet covered information of an at-risk individual or immediate family member if the at-risk individual has made a written request". A home address is covered information. https://www.congress.gov/117/plaws/publ263/PLAW-117publ263.htm

**What changed in 2026.**

- Laws 2026, chapter 97, article 10 changed only the definitions in sections 480.40 and 480.50: appeals judges of unemployment insurance and paid leave were added to the first list and excluded for property records. https://www.revisor.mn.gov/laws/2026/0/Session+Law/Chapter/97/
- Laws 2026, chapter 101 takes street addresses in campaign reports, and the home address of candidates who ask for it, out of the public data. It does not concern property records. https://www.revisor.mn.gov/laws/2026/0/Session+Law/Chapter/101/
- Laws 2026, chapter 67 changed the Safe at Home program, not its rules for property records. https://www.revisor.mn.gov/laws/2026/0/Session+Law/Chapter/67/
- A bill to protect the addresses of public safety officers (House File 1567) and a bill on the home addresses of elected officials (Senate File 4412) did not become law. There was no special session in 2026.

**Terms of the files.**

- Regional file: "None. This dataset is public domain under the Minnesota Government Data Practices Act (Minnesota Statutes Chapter 13)." https://gis.data.mn.gov/maps/136b28bd0d874076b702ca55b9aafffc/about
- Dakota County: Open Database License. Whoever passes the data on "must provide a copy of this disclaimer and the accompanying metadata for this dataset to the user", and a public map must name Dakota County. https://gis.data.mn.gov/maps/9785dd74842d4d7781be0fe7c0cbfe62/about
- The other counties: free download, no warranty, for reference and not for legal, engineering or surveying purposes. Carver and Scott counties add that the user does not hold the county liable for damages. Anoka County states no terms. The texts are in `sources.json`.

## What the private map may show, and what it must not do

The law does not forbid showing names that are public in the property records. But a name can be withdrawn from the public record at any time, and in the case of a judge everyone who has posted it on the Internet must remove it on request (sections 480.45 and 5934(d) above). A map that only one person can open avoids this. Some of the following limits therefore go further than the law.

It may:

- show the name, address, size and use of a parcel when this one person taps on it, on their own phone;
- colour the land by owner kind, and find land by address, by parcel number, or by the name of a public body or a business.

It must not:

- put the names of private persons on a web address, in a shared link or in a file that other people can open. If the map is ever shared, take the names of all owners of the kind `person` out and leave "Private owner". The names of public bodies and businesses can stay, with the credit for each county;
- fill in names that the counties withhold, from an older copy, from the statewide file or from any other source, or tell the reader that a name is withheld;
- keep old copies. Names can be withdrawn at any time, so each new file must replace the old one completely;
- offer a search by the name of a private person, or join the names with phone numbers, e-mail addresses, photographs or notes about people. Dakota County's own public search also works only "by parcel ID, house number or street address".

## What a map maker must know

- Text for the card: with `name_is` = `owner` write "Owner", with `taxpayer` write "Taxpayer (usually the owner)". Without a name write "The public record gives no owner". Nothing more.
- Give the date: "Tax records of December 2026", for Washington County "of October 2026".
- Streets, highways and most lakes are not parcels. A tap there finds nothing.
- `public` does not mean open to visitors. Airports, waterworks, schools and tribal land are in this group.
- Measured size of the tiles with owner, address, acres and owner kind: 4.3 megabytes for Bloomington (26,247 parcels) and 184.5 megabytes for all seven counties at zoom 14 to 16. Zoom 14 and 15 alone take about 106 megabytes and are precise enough to be enlarged. Zoom 15 alone takes 58.7 megabytes.
- Credit line: "Parcels: Anoka, Carver, Dakota, Hennepin, Ramsey, Scott and Washington counties, Metropolitan Council (MetroGIS)".

## Renewing the data

`scripts/update.sh` in the folder above this one downloads everything again and rebuilds the file (about half an hour). For this edition its steps were run one by one, not yet in one run, so read its output the first time. The regional file with Washington County is renewed every three months; the next edition can be expected in January 2027. The downloads and all lists of withheld parcels were deleted after this file was made.
