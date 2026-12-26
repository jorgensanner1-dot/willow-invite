#!/bin/bash
# The extra places (after make_all.sh): state parks and places outside the first zone.
W="$MVNWR3D_WORK"; H=$W/work/fine/photos; cd $H; P="nice -n 10 $W/venv/bin/python -I"
$P -W ignore zone_more.py
for z in 16 17 18; do $P fetch_utm.py met25 1 3 1920 $z $H/more$z.txt; done
$P fetch_utm.py met25 2 1 3840 15 $H/more15.txt; $P fetch_utm.py met25 4 1 3840 14 $H/more14.txt
for z in 16 17; do $P fetch_utm.py fsa2025_all 1 3 1920 $z $H/more$z.txt; done
$P fetch_utm.py fsa2025_all 2 1 3840 15 $H/more15.txt; $P fetch_utm.py fsa2025_all 4 1 3840 14 $H/more14.txt
$P spring_tiles.py --more 14 15 16 17 18; $P aerial_more.py 14 15 16 17                  # -> out/fine/spring, out/fine/aerial
