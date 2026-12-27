#!/bin/bash
# Everything of the state map in the right order, from the downloaded and checked data: src/make.sh [vec] [land] [own] [ground] [pack]
cd "$(dirname "$0")/.."; P=../../venv/bin/python; set -e; W=" ${*:-vec land own ground pack} "
[[ $W == *" vec "* ]] && { node src/state.mjs ../lands/osm/minnesota-z15.pmtiles vec | tail -1; $P -I -W ignore src/border.py; node src/names.mjs ../lands/osm/minnesota-z15.pmtiles > vec/names_raw.json; }
[[ $W == *" land "* ]] && { $P -W ignore src/lands.py | head -3; [ -f vec/names_raw.json ] || node src/names.mjs ../lands/osm/minnesota-z15.pmtiles > vec/names_raw.json; $P -I -W ignore src/names.py | grep "kept\|kB"; }
[[ $W == *" own "* ]] && $P -W ignore src/owners.py | tail -1
[[ $W == *" ground "* ]] && { $P -W ignore src/raster.py dem 5,6,7,8,9,10,11 | tail -8; $P -W ignore src/raster.py relief 6,7,8,9,10,11 | tail -7; $P -W ignore src/parks_ground.py | tail -4; }
[[ $W == *" pack "* ]] && { $P -I src/mkapp.py; $P -I src/apppack.py /home/user/willow-invite/mvnwr-3d/web app/data; }
exit 0
