#!/usr/bin/env python3
"""
Generator aset tema "RSI Gondanglegi" dari foto Khanza.png.

Foto asli dipakai sebagai "albedo", lalu shader three.js menyalakan ulang
(relight) foto tersebut sesuai jam & cuaca. Skrip ini membuat peta-peta bantu:

  photo.webp    foto dasar (kualitas tinggi)
  masks_a.png   R = langit, G = bobot cahaya jendela atas, B = ID acak per jendela
  masks_b.png   R = huruf papan nama, G = kaca lantai dasar, B = lubang panel kerawang
  glow.png      R = halo papan nama, G = halo jendela/kaca (bloom palsu), B = halo lampu kanopi
  lightmap.png  RGB cahaya lampu gedung (kanopi, uplight fasad, pintu utama) – setengah resolusi

Pemakaian:
  python scripts/gen-rsi-assets.py [path/ke/Khanza.png]

Koordinat di bawah dalam piksel foto 1659x948. Jika foto diganti dengan
ukuran/komposisi berbeda, sesuaikan daftar WINDOWS, SCREENS, CANOPIES, dll.
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parents[1]
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "Khanza.png"
OUT = ROOT / "src" / "assets" / "rsi"
OUT.mkdir(parents=True, exist_ok=True)

img = Image.open(SRC).convert("RGB")
W, H = img.size
im = np.asarray(img).astype(np.float32)
r, g, b = im[..., 0], im[..., 1], im[..., 2]
mx, mn = im.max(-1), im.min(-1)
lum = 0.299 * r + 0.587 * g + 0.114 * b
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)


def smoothstep(e0, e1, v):
    t = np.clip((v - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def rect(x0, y0, x1, y1):
    return (xx >= x0) & (xx < x1) & (yy >= y0) & (yy < y1)


def gauss(cx, cy, sx, sy):
    return np.exp(-(((xx - cx) ** 2) / (2 * sx * sx) + ((yy - cy) ** 2) / (2 * sy * sy)))


def to8(a):
    return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)


# ---------------------------------------------------------------- sky mask
blue = (b > r + 25) & (b > 120)
cloud = (mn > 165) & ((mx - mn) < 60) & (b >= r - 4)
cand = blue | cloud
strong = (r > b + 45) | (mx < 125) | ((g > b + 5) & (mx < 200))
guard = np.full(W, H, dtype=np.int32)
for x in range(W):
    run = np.convolve(strong[:, x].astype(np.int32), np.ones(3, np.int32), "same") >= 3
    ys = np.nonzero(run)[0]
    guard[x] = ys[0] if len(ys) else H
allowed = cand & (yy < guard[None, :])
lab, _ = ndi.label(allowed)
top = [l for l in np.unique(lab[0, :]) if l != 0]
sky = np.isin(lab, top)
# celah langit di antara daun pohon & potongan langit biru muda kecil
treezone = rect(0, 300, 150, 740) | rect(1545, 300, W, 740)
sky |= treezone & blue & (b > r + 45)
lightblue = (b > 215) & (g > 160) & (r > 70) & (r < 175) & (yy < 470)
sky |= lightblue
sky_f = ndi.gaussian_filter(sky.astype(np.float32), 0.8)

# ---------------------------------------------------------------- jendela lengkung
# (x0, x1, y_puncak_lengkung, y_bawah)
WINDOWS = [
    (187, 249, 391, 580),   # menara kiri
    (1429, 1491, 392, 576),  # menara kanan
    (521, 562, 541, 610),
    (596, 644, 532, 607),
    (681, 730, 528, 604),
    (796, 859, 524, 596),   # jendela tengah (di atas kanopi pintu utama)
    (925, 975, 527, 604),
    (1014, 1061, 532, 607),
    (1107, 1148, 540, 609),
]
rng = np.random.default_rng(7)
win_w = np.zeros((H, W), np.float32)
win_id = np.zeros((H, W), np.float32)
for (x0, x1, yt, yb) in WINDOWS:
    cx = (x0 + x1) / 2
    rad = (x1 - x0) / 2
    yc = yt + rad
    arch = rect(x0, yc, x1, yb) | (((xx - cx) ** 2 + (yy - yc) ** 2) <= rad * rad) & (yy < yc)
    weight = arch * (1 - smoothstep(115, 185, lum))  # kusen putih tetap gelap
    win_w = np.maximum(win_w, weight)
    # ID dibagi per "ruangan" (blok vertikal ~55px) agar jendela tinggi menara bervariasi
    for k, y0 in enumerate(np.arange(yt - 2, yb + 2, 55)):
        seg = arch & (yy >= y0) & (yy < y0 + 55)
        win_id[ndi.binary_dilation(seg, iterations=2)] = 0.25 + 0.75 * rng.random()

# ---------------------------------------------------------------- papan nama
sign = rect(715, 425, 945, 488) & (g > r + 30) & (g > 100)
sign_f = ndi.gaussian_filter(sign.astype(np.float32), 0.6) * 1.4

# ---------------------------------------------------------------- kaca lantai dasar
greenish = (g > r + 8) & (g > b + 8)
band = rect(40, 626, 1600, 707)
band &= ~rect(45, 688, 304, 735) & ~rect(1065, 684, 1401, 735)  # dinding batu
band &= ~rect(0, 590, 62, 740) & ~rect(1598, 590, W, 740)       # batang pohon besar
band &= ~(rect(488, 585, 552, 745) & ~(lum < 22))                # pohon palem kiri
band &= ~(rect(1312, 580, 1385, 745) & ~(lum < 22))              # pohon palem kanan
band &= ~rect(1368, 500, 1382, 740)                              # tiang lampu lalu lintas
ground = band * (1 - smoothstep(16, 46, lum)) * (~greenish)
entrance = rect(750, 627, 906, 707)
ground = np.where(entrance, np.maximum(ground, 0.55) * (1 - smoothstep(60, 140, lum)), ground * 0.72)
ground = np.clip(ndi.gaussian_filter(ground, 1.3) * 1.1, 0, 1)  # lebih lembut, tidak seperti negatif foto

# ---------------------------------------------------------------- panel kerawang (screen)
SCREENS = [
    (395, 358, 443, 588, 1.0),
    (457, 395, 496, 600, 1.0),
    (1180, 405, 1219, 600, 1.0),
    (1235, 362, 1282, 590, 1.0),
    (494, 444, 694, 516, 0.55),   # pagar atap tengah kiri
    (962, 444, 1178, 516, 0.55),  # pagar atap tengah kanan
]
screen = np.zeros((H, W), np.float32)
for (x0, y0, x1, y1, k) in SCREENS:
    m = rect(x0, y0, x1, y1) & ~sky
    screen = np.maximum(screen, m * (1 - smoothstep(38, 88, lum)) * k)

# ---------------------------------------------------------------- halo (bloom palsu)
sign_halo = ndi.gaussian_filter(sign.astype(np.float32), 3.5) * 1.6 + ndi.gaussian_filter(
    sign.astype(np.float32), 11
) * 1.8
win_halo = ndi.gaussian_filter(win_w + ground * 0.8 + screen * 0.5, 7) * 1.3

# ---------------------------------------------------------------- lightmap lampu gedung
L = np.zeros((H, W, 3), np.float32)
WARM = np.array([1.0, 0.78, 0.52], np.float32)
COOL = np.array([0.90, 0.95, 1.0], np.float32)
AMBER = np.array([1.0, 0.60, 0.30], np.float32)
MINT = np.array([0.55, 1.0, 0.85], np.float32)


def add(light, color, k=1.0):
    L[...] += light[..., None] * color[None, None, :] * k


# kanopi: (x0, x1, y_bawah_kanopi)
CANOPIES = [(150, 470, 600), (480, 728, 617), (926, 1180, 617), (1185, 1520, 600)]
FLOOR_Y = 711
for (x0, x1, yc) in CANOPIES:
    seg = rect(x0, yc - 4, x1, yc + 5)
    add(ndi.gaussian_filter(seg.astype(np.float32), 2.0), WARM, 0.55)  # soffit
    for lx in np.arange(x0 + 16, x1 - 8, 38):
        down = np.clip((yy - yc) / 6, 0, 1) * np.exp(-np.clip(yy - yc, 0, None) / 110)
        cone = np.exp(-((xx - lx) ** 2) / (2 * (9 + np.clip(yy - yc, 0, None) * 0.16) ** 2)) * down
        cone *= yy < FLOOR_Y + 4
        add(cone, WARM, 0.55)
        add(gauss(lx, FLOOR_Y + 3, 26, 8), WARM, 0.45)

# pintu utama
add(gauss(828, 722, 125, 20), COOL, 0.85)
add(gauss(828, 668, 80, 40) * (yy > 618), COOL, 0.55)
add(ndi.gaussian_filter(rect(728, 608, 927, 621).astype(np.float32), 2.5), COOL, 0.9)

# uplight fasad menara (cahaya menyapu ke atas dari atas kanopi)
def uplight(lx, base, top, color, k, spread=0.20):
    h = np.clip(base - yy, 0, None)
    vert = (yy <= base + 2) * (yy >= top) * np.exp(-h / 175) * np.clip(h / 8, 0, 1)
    horiz = np.exp(-((xx - lx) ** 2) / (2 * (7 + h * spread) ** 2))
    add(vert * horiz, color, k)


for lx in (170, 268):
    uplight(lx, 580, 340, AMBER, 0.9)
for lx in (1410, 1512):
    uplight(lx, 578, 340, AMBER, 0.9)
for lx in (312, 362):
    uplight(lx, 582, 345, WARM, 0.55)
for lx in (1302, 1360):
    uplight(lx, 580, 345, WARM, 0.55)
# pilar abu-abu di antara jendela tengah: aksen mint senada papan nama
for lx in (576, 664, 748, 906, 993, 1091, 1162):
    uplight(lx, 606, 505, MINT, 0.55, spread=0.10)
# strip LED di bawah papan nama
add(ndi.gaussian_filter(rect(700, 488, 960, 495).astype(np.float32), 3.0), COOL, 0.8)
# cahaya umum plaza & PJU di luar bingkai
add(gauss(828, 738, 640, 20), WARM, 0.22)
add(gauss(420, 870, 240, 60), WARM, 0.33)
add(gauss(1250, 860, 250, 60), WARM, 0.33)

L = L / 2.0  # disimpan setengah, shader mengalikan 2
canopy_halo = ndi.gaussian_filter(np.clip(L.mean(-1) * 2 - 0.35, 0, None), 4)

# ---------------------------------------------------------------- simpan
img.save(OUT / "photo.webp", quality=90, method=6)
img.resize((320, round(320 * H / W)), Image.LANCZOS).save(OUT / "thumb.webp", quality=80, method=6)
Image.fromarray(np.dstack([to8(sky_f), to8(win_w), to8(win_id)])).save(OUT / "masks_a.png", optimize=True)
Image.fromarray(np.dstack([to8(sign_f), to8(ground), to8(screen)])).save(OUT / "masks_b.png", optimize=True)
Image.fromarray(np.dstack([to8(sign_halo), to8(win_halo), to8(canopy_halo)])).save(OUT / "glow.png", optimize=True)
lm = Image.fromarray(to8(L)).resize((W // 2, H // 2), Image.BILINEAR)
lm.save(OUT / "lightmap.png", optimize=True)

for f in sorted(OUT.iterdir()):
    print(f"{f.name:14s} {f.stat().st_size / 1024:8.1f} KB")
