"""Coarse pictures of the whole map area at 9.6 m on one grid, in pieces of 5000 x 3800 pixels. coarse_fetch.py <layer> ..."""
import sys, time; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from src import *
import concurrent.futures as cf
# grid: whole multiples of 9.6 m from the photo origin; 32 x 0.3 m
R = 9.6; CX0, CY1 = X0-32*.3*1000, Y1-32*.3*3500; NX, NY = 10000, 7600             # x 406138.5 .. 502138.5, y 4998124.8 .. 4925164.8
def piece(a):
    layer, i, j = a; w, h = NX//2, NY//2; x = CX0+i*w*R; y = CY1-j*h*R; b, im = getmap(layer, (x, y-h*R, x+w*R, y), w, h); return layer, i, j, b, im
if __name__ == "__main__":
    os.makedirs(RAW+"/coarse", exist_ok=True); jobs = [(l, i, j) for l in sys.argv[1:] for j in range(2) for i in range(2)]; t = time.time(); full = {}
    with cf.ThreadPoolExecutor(3) as ex:
        for l, i, j, b, im in ex.map(piece, jobs):
            full.setdefault(l, Image.new("RGB", (NX, NY))).paste(im, (i*NX//2, j*NY//2)); print(l, i, j, f"{len(b)/1e6:.1f} MB {time.time()-t:.0f}s", flush=True)
    for l, im in full.items(): im.save(f"{RAW}/coarse/{l}.png", compress_level=1)
