#!/bin/bash
# Everything from nothing, in this order (about 10 minutes of downloads, 2 to 3 hours of work with two processes). Finished tiles are skipped: delete a level to make it again.
W="$MVNWR3D_WORK"; H=$W/work/fine/photos; cd $H; P="nice -n 10 $W/venv/bin/python -I"
ls $W/out/tiles/aerial/13 | sed 's/.avif//; s/_/ /' > list13.txt
$P spring_grid.py                                                  # coarse pictures, coverage, blend mask, slow colour fields
$P fetch_utm.py met25 1 3 1920 16 detail16.txt near16.txt           # spring photo: true pixels (0.3 m), asked three times finer and averaged
$P fetch_utm.py met25 2 1 3840 15 detail15.txt; $P fetch_utm.py met25 4 1 3840 14 detail14.txt; $P fetch_utm.py met25 8 1 3840 13 $H/list13.txt
$P fetch_utm.py met25 16 1 3840 12 domain; $P fetch_utm.py met25 32 1 3840 11 domain; $P fetch_utm.py met25 64 1 3840 10 domain
$P fetch_utm.py fsa2025 1 1 3840 15 detail15.txt; $P fetch_utm.py fsa2025 2 1 3840 14 detail14.txt; $P fetch_utm.py fsa2025 4 1 3840 13 $H/list13.txt      # summer photo, only where it fills in
$P fetch_utm.py fsa2025 8 1 3840 12 domain; $P fetch_utm.py fsa2025 16 1 3840 11 domain; $P fetch_utm.py fsa2025 32 1 3840 10 domain
$P spring_fill.py; $P spring_tiles.py 10 11 12 13 14 15 16 17 18; $P spring_far.py                  # -> out/fine/spring
$P coarse_fetch.py hen22 dak26; $P zone19.py                       # level 19 from the photos with true pixels of 0.15 m
$P fetch_utm.py hen22_all 1 3 1920 19 $H/list19_hen.txt; $P fetch_utm.py dak26_all 1 3 1920 19 $H/list19_dak.txt
$P spring19.py prepare; $P spring19.py tiles                       # -> out/fine/spring19
$P fetch_utm.py fsa2025_all 1 3 1920 16 detail16.txt; $P aerial_fine.py 16; $P aerial_fine.py 17      # -> out/fine/aerial
$P verify.py $W/out/fine/spring; $P verify.py $W/out/fine/spring19; $P verify.py $W/out/fine/aerial; $P verify_b.py
