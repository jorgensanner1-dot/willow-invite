# The area of the refuge map as a ring in Web Mercator, 0 to 1 over the world: its lines were cut to two boxes (see domain.py), the wide one and the one north of it for the Round Lake Unit, with a margin
import json, numpy as np, shapely; from shapely.geometry import box
A, B = (-94.115, 44.506, -92.982, 44.905), (-93.335, 44.905, -93.000, 45.125); mx, my = .025, .018
Y = lambda lat: (.5 - np.log((1 + np.sin(np.radians(lat))) / (1 - np.sin(np.radians(lat)))) / (4 * np.pi)) * 16384; X = lambda lon: (lon + 180) / 360 * 16384
b = lambda w, s, e, n: box(X(w), Y(n), X(e), Y(s)); p = b(A[0] - mx, A[1] - my, A[2] + mx, A[3] + my).union(b(B[0] - mx, B[1], B[2] + mx, B[3] + my)); assert p.geom_type == 'Polygon' and not p.interiors
q = np.array(shapely.segmentize(p, .5).exterior.coords)[:-1] / 16384; json.dump(q.round(12).tolist(), open('region.json', 'w')); print(len(q), 'points', [round(v, 3) for v in p.bounds], 'north part from x', round(X(B[0] - mx), 3), 'to', round(X(B[2] + mx), 3), 'edge between at y', round(Y(A[3] + my), 3))
