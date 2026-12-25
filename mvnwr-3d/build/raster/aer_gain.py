"""Slowly varying colour correction for the photos, so the different flight days do not show as patches; also the far surroundings."""
from common_r import *
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
us = np.asarray(Image.open(W+"/raw/usgs_img/outer10.jpg"), np.float32); mn = np.empty_like(us)
for bx in range(60, 63):
    for by in range(91, 94): mn[(by-91)*2048:(by-90)*2048, (bx-60)*2048:(bx-59)*2048] = np.asarray(Image.open(f"{W}/raw/img_z10/8_{bx}_{by}.jpg").convert("RGB"), np.float32)
K = 4; dn = lambda a: a.reshape(a.shape[0]//K, K, a.shape[1]//K, K, 3).mean((1, 3)); us4, mn4 = dn(us), dn(mn)      # 217 m cells
def land(a): l = a.mean(-1); return ((l > 48) & (l < 175) & (a[..., 1] >= a[..., 2]-2)).astype(np.float32)
def low(a, w, s): g = lambda v: ndimage.gaussian_filter(v, s, mode="nearest"); d = g(w)+1e-3; return np.dstack([g(a[..., i]*w)/d for i in range(3)])
wm = land(mn4)*(mn4.min(-1) < 235); wu = land(us4)
# aim: the average land colour of the river country in the 2025 photos, a little lighter and warmer
H = 6144//K; yy, xx = np.mgrid[0:H, 0:H]; lonlat = lambda px, py: D.lonlat((60*D.span(8)-D.H)+px*K*D.span(10)/512, D.H-91*D.span(8)-py*K*D.span(10)/512)
def pix(lon, lat): x, y = D.merc(lon, lat); return (x+D.H-60*D.span(8))/(D.span(10)/512)/K, (D.H-y-91*D.span(8))/(D.span(10)/512)/K
x0, y0 = pix(D.A[0], D.A[3]); x1, y1 = pix(D.A[2], D.A[1]); box = np.zeros((H, H), bool); box[int(y0):int(y1), int(x0):int(x1)] = True
x2, y2 = pix(D.B[0], D.B[3]); x3, y3 = pix(D.B[2], D.B[1]); box[int(y2):int(y3)+1, int(x2):int(x3)] = True
goal = np.array([(mn4[..., i][box & (wm > 0)]).mean() for i in range(3)]); print("goal", goal)
def gain(a, w, s, k): L = low(a, w, s); t = k*goal+(1-k)*L; return np.clip(t/np.maximum(L, 20), .68, 1.5).astype(np.float32)
gm, gu = gain(mn4, wm, 6, .62), gain(us4, wu, 6, .75)
np.save(W+"/out/ras/gain_mn.npy", gm)
up = lambda g: np.dstack([ndimage.zoom(g[..., i], K, order=1) for i in range(3)])
A = mn*up(gm); B = us*up(gu)
f = ndimage.distance_transform_edt(np.kron(box, np.ones((K, K), bool)))*54.3*.71; m = np.clip(f/3500, 0, 1)[..., None]
o = A*m+B*(1-m); Image.fromarray(o.clip(0, 255).astype(np.uint8)).save(W+"/out/ras/aer10.png")
print(o.shape)
