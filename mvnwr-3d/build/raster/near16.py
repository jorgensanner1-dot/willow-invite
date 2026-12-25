import os
import geopandas as gpd, numpy as np, json
from shapely.ops import unary_union
from shapely.geometry import box, Point
import domain as D
V=os.environ["MVNWR3D_WORK"]+"/out/pdfvec/"; k=1/np.cos(np.radians(44.7)); rd=lambda n: gpd.read_file(V+n+".gpkg").to_crs(3857).geometry
tr=unary_union(list(rd("fws_trail"))); print("trail km", tr.length/k/1000)
P=[(44.859841,-93.216298),(44.718348,-93.628795),(44.847805,-93.235759),(44.830658,-93.244938),(44.801748,-93.288998),(44.813968,-93.272231),(44.787005,-93.275746),(44.800558,-93.285541),(44.825879,-93.230736),(44.799668,-93.386888),(44.795388,-93.419608),(44.792188,-93.403088),(44.802108,-93.526208),(44.780157,-93.610041),(44.767029,-93.617457),(44.750228,-93.636228),(44.734608,-93.647818),(44.718638,-93.637268),(44.739718,-93.597698),(44.715777,-93.595079),(44.693108,-93.627838),(44.692109,-93.641118),(44.611148,-93.876818),(44.604488,-93.888948),(44.531718,-93.890878),(44.529798,-93.899558),(44.734419,-93.619752),(44.733413,-93.596721),(44.718861,-93.603766),(44.725303,-93.632668),(44.858857,-93.212963),(44.832611,-93.243639),(44.893067,-93.185671),(44.891148,-93.182468),(44.896753,-93.150698)]
pts=unary_union([Point(*D.merc(lo,la)).buffer(260*k) for la,lo in P])
full=[tuple(map(int,l.split())) for l in open("detail16.txt")]
for b in (60,120,200):
    g=unary_union([tr.buffer(b*k),pts]); T=[t for t in D.domain_tiles(16) if g.intersects(box(*D.bounds(16,*t)))]; print(b,len(T),"in fetched set",len(set(T)&set(full)))
g=unary_union([tr.buffer(100*k),pts]); T=[t for t in D.domain_tiles(16) if g.intersects(box(*D.bounds(16,*t)))]
open("near16.txt","w").write("\n".join("%d %d"%t for t in T)); have={tuple(map(int,l.split())) for l in open("blocks16.txt")}
need=sorted({(a//4,b//4) for a,b in T}-have); print("missing blocks",len(need)); open("blocks16b.txt","w").write("\n".join("%d %d"%t for t in need))
