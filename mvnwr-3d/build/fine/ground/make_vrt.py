"""One virtual mosaic (VRT) over all downloaded 0.5 m files; the newer project (Central Miss. River, 2022) lies on top of the Driftless one (2021).
usage: make_vrt.py <folder with tifs> <out.vrt>"""
import os, sys, glob, collections, numpy as np, rasterio
src, out = sys.argv[1:3]; F = sorted(glob.glob(src + "/*.tif"), key=lambda f: ("CentralMiss" in f, f)); M = []; c = collections.Counter()
for f in F:
    with rasterio.open(f) as d:
        M.append((f, d.width, d.height, d.bounds.left, d.bounds.top, d.res[0], d.block_shapes[0])); c[(d.width, d.height, d.res, d.dtypes[0], d.nodata, d.profile.get("compress"), d.crs.to_string()[:60] if d.crs else None)] += 1
for k, v in c.items(): print(v, k)
x0 = min(m[3] for m in M); y1 = max(m[4] for m in M); x1 = max(m[3]+m[1]*m[5] for m in M); y0 = min(m[4]-m[2]*m[5] for m in M); r = .5; w, h = round((x1-x0)/r), round((y1-y0)/r); print("mosaic", w, h, x0, y0, x1, y1)
wkt = rasterio.crs.CRS.from_epsg(26915).to_wkt()
L = [f'<VRTDataset rasterXSize="{w}" rasterYSize="{h}"><SRS>{wkt.replace("&", "&amp;").replace("<", "&lt;")}</SRS><GeoTransform>{x0}, {r}, 0, {y1}, 0, {-r}</GeoTransform><VRTRasterBand dataType="Float32" band="1"><NoDataValue>-999999</NoDataValue>']
for f, fw, fh, l, t, res, bs in M:
    assert res == r, (f, res)
    L.append(f'<ComplexSource><SourceFilename relativeToVRT="0">{f}</SourceFilename><SourceBand>1</SourceBand><SourceProperties RasterXSize="{fw}" RasterYSize="{fh}" DataType="Float32" BlockXSize="{bs[1]}" BlockYSize="{bs[0]}"/><SrcRect xOff="0" yOff="0" xSize="{fw}" ySize="{fh}"/><DstRect xOff="{round((l-x0)/r)}" yOff="{round((y1-t)/r)}" xSize="{fw}" ySize="{fh}"/><NODATA>-999999</NODATA></ComplexSource>')
L.append("</VRTRasterBand></VRTDataset>"); open(out, "w").write("\n".join(L))
