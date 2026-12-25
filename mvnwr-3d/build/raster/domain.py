"""Area of the app and the tile grid (Web Mercator, 512 px tiles)."""
import math
A = (-94.115, 44.506, -92.982, 44.905)      # the wall map
B = (-93.335, 44.905, -93.000, 45.125)      # north extension: Round Lake Unit
OUTER = (-95.35, 43.85, -91.75, 45.75)      # low-detail surroundings, so the horizon is real ground
R = 6378137.0; H = math.pi * R
def merc(lon, lat): return R*math.radians(lon), R*math.log(math.tan(math.pi/4 + math.radians(lat)/2))
def lonlat(x, y): return math.degrees(x/R), math.degrees(2*math.atan(math.exp(y/R)) - math.pi/2)
def span(z): return 2*H/2**z
def bounds(z, x, y):
    s = span(z); return (-H + x*s, H - (y+1)*s, -H + (x+1)*s, H - y*s)
def tiles(box, z):
    x0, y0 = merc(box[0], box[1]); x1, y1 = merc(box[2], box[3]); s = span(z)
    for x in range(int((x0+H)//s), int((x1+H)//s)+1):
        for y in range(int((H-y1)//s), int((H-y0)//s)+1): yield (x, y)
def domain_tiles(z): return sorted(set(tiles(A, z)) | set(tiles(B, z)))
if __name__ == "__main__":
    for z in range(6, 17):
        d = len(domain_tiles(z)); o = len(list(tiles(OUTER, z)))
        print(z, "domain", d, "outer", o, "m/px", round(span(z)/512*math.cos(math.radians(44.7)), 2), "tile km", round(span(z)*math.cos(math.radians(44.7))/1000, 2))
