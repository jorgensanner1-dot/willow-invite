"""Shaded ground for the drawn map: an image that the app multiplies over the flat colours.
Flat ground = FLAT, lit slopes go up to 1, shadows go down with a warm tint; the valley floor gets a faint green-blue tint."""
import numpy as np
from scipy import ndimage
FLAT = 0.955
SHADOW = np.array([0x6F, 0x62, 0x52], np.float32)/255.0
TINT = np.array([0xE5, 0xE8, 0xDA], np.float32)/np.array([0xF2, 0xEA, 0xD8], np.float32)
TINT = TINT/TINT.max()
def hill(z, cell, az, alt, zf):
    gx = ndimage.sobel(z, 1, mode="nearest")/(8*cell)*zf; gy = -ndimage.sobel(z, 0, mode="nearest")/(8*cell)*zf
    a, b = np.radians(az), np.radians(alt)
    s = (-gx*np.sin(a)*np.cos(b) - gy*np.cos(a)*np.cos(b) + np.sin(b))/np.sqrt(gx*gx+gy*gy+1)
    return np.clip(s, 0, 1)/np.sin(b)
def shade(z, cell, rem, zf=1.6, alt=42, ks=0.86, kh=1.0, ao=0.10, ao_m=140.0, ao_z=9.0, smooth_m=0.0, tint_full=2.5, tint_zero=9.0):
    """z: heights with cell metres per pixel, rem: height above the river, same shape. returns uint8 RGB"""
    z = z.astype(np.float32)
    if smooth_m > 0: z = ndimage.gaussian_filter(z, smooth_m/cell)
    s = 0.0
    for az, w in ((315, .56), (270, .16), (0, .14), (225, .14)): s = s + w*hill(z, cell, az, alt, zf).astype(np.float32)
    low = ndimage.gaussian_filter(z, max(1.0, ao_m/cell)); o = np.tanh((z-low)/ao_z)          # hollows a little darker, crests a little lighter
    dark = np.clip(1-s, 0, 1)*ks + np.clip(-o, 0, 1)*ao; lit = np.clip(s-1, 0, 1)*kh*0.35 + np.clip(o, 0, 1)*ao*0.25
    v = FLAT + np.clip(lit, 0, 1-FLAT)
    m = np.clip(dark, 0, 0.92)[..., None]*(1-SHADOW)
    rgb = v[..., None]*(1-m)
    t = np.clip((tint_zero-rem)/(tint_zero-tint_full), 0, 1)
    t = ndimage.gaussian_filter(t, 18.0/cell) if cell < 30 else t
    rgb = rgb*(1-t[..., None]*(1-TINT))
    return (np.clip(rgb, 0, 1)*255+0.5).astype(np.uint8)
