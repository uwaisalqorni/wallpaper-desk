#!/usr/bin/env python3
"""
Generator aset tema "RSI Gondanglegi" dari foto Khanza.png.

Foto asli dipakai sebagai "albedo", lalu shader three.js menyalakan ulang
(relight) foto tersebut sesuai jam & cuaca. Skrip ini membuat peta-peta bantu:

  photo.webp    foto dasar (kualitas tinggi)
  masks_a.png   R = langit, G = 1 bila jendela atas (0 = lantai dasar), B = ID acak per ruangan
  masks_b.png   R = huruf papan nama, G = arah hadap permukaan (0 kiri, .5 depan, 1 kanan),
                B = lubang panel kerawang
  interior.webp cahaya ruangan yang terlihat lewat kaca saat lampu menyala (gamma 2.2)
  glow.png      (akar kuadrat, agar gradasi gelap halus) R = halo papan nama, G = halo jendela/kaca (bloom palsu), B = halo lampu kanopi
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
sky &= ~rect(690, 428, 970, 500)  # huruf papan nama bukan langit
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
rng = np.random.default_rng(11)
interior = np.zeros((H, W, 3), np.float32)  # linear
upper = np.zeros((H, W), np.float32)
win_id = np.zeros((H, W), np.float32)
# rangka kaca lebih terang daripada kacanya: dari dalam ruangan terang ia jadi siluet
frame = lum - ndi.gaussian_filter(ndi.grey_opening(lum, size=(9, 9)), 1.0)
glass = 1 - smoothstep(14, 40, frame)

AMBERS = [(1.0, 0.56, 0.22), (1.0, 0.62, 0.29), (1.0, 0.50, 0.17), (1.0, 0.70, 0.42)]


def person(cx, foot, h):
    """Siluet orang berdiri setinggi h piksel."""
    head = ((xx - cx) / (h * 0.075)) ** 2 + ((yy - (foot - h * 0.92)) / (h * 0.085)) ** 2 < 1
    body = ((xx - cx) / (h * 0.14)) ** 2 + ((yy - (foot - h * 0.42)) / (h * 0.44)) ** 2 < 1
    return ndi.gaussian_filter((head | body).astype(np.float32), 0.7)


for n, (x0, x1, yt, yb) in enumerate(WINDOWS):
    cx, rad = (x0 + x1) / 2, (x1 - x0) / 2
    yc = yt + rad
    arch = rect(x0, yc, x1, yb) | (((xx - cx) ** 2 + (yy - yc) ** 2) <= rad * rad) & (yy < yc)
    tower = n < 2
    shape = ndi.gaussian_filter(arch.astype(np.float32), 0.6)
    warm = np.array(AMBERS[n % 4], np.float32)
    # tiap lantai: plafon terang di atas, meredup ke bawah (menara punya beberapa lantai)
    floor_h = (yb - yt) / (2.5 if tower else 1.0)
    v = ((yy - yt) / floor_h) % 1.0 if tower else (yy - yt) / floor_h
    ceil = np.exp(-((v - 0.16) ** 2) / 0.012)
    level = 0.34 + 0.42 * np.exp(-v * 2.0) + 0.42 * ceil
    if tower:
        level *= smoothstep(0.0, 0.05, v) * (1 - 0.6 * smoothstep(0.95, 1.0, v))
    # tirai di kedua sisi dengan lipatan halus
    u = (xx - x0) / (x1 - x0)
    side = np.minimum(u, 1 - u)
    curtain = 1 - smoothstep(0.17, 0.23, side)
    folds = 0.62 + 0.2 * np.sin(xx * 1.55 + n)
    level = level * (1 - curtain) + (0.30 + 0.38 * np.exp(-v * 1.1)) * folds * curtain
    if n in (3, 6, 8):
        level *= 1 - 0.8 * person(cx + (rad * 0.28 if n != 6 else -rad * 0.3), yb + 6, (yb - yt) * 0.72)
    level *= {5: 0.42, 7: 0.7, 2: 0.8}.get(n, 1.0)
    interior += (shape * glass * level)[..., None] * warm
    upper = np.maximum(upper, shape)
    win_id[ndi.binary_dilation(arch, iterations=2)] = 0.25 + 0.75 * rng.random()

# ---------------------------------------------------------------- papan nama
sign = rect(715, 430, 945, 488) & (g > r + 30) & (g > 100)
sign_f = ndi.gaussian_filter(sign.astype(np.float32), 0.6) * 1.4

# ---------------------------------------------------------------- kaca lantai dasar
# (x0, y0, x1, y1, terang)
BAYS = [
    (110, 640, 124, 685, 0.55),
    (172, 645, 232, 690, 1.0), (264, 645, 317, 705, 0.9),
    (390, 645, 412, 706, 0.8), (432, 650, 453, 706, 0.7),
    (519, 636, 572, 696, 0.85), (584, 634, 656, 696, 1.0),
    (674, 634, 739, 656, 0.8), (915, 634, 981, 656, 0.8),
    (1000, 634, 1081, 694, 1.0), (1096, 636, 1141, 690, 0.8),
    (1190, 650, 1217, 690, 0.7), (1245, 645, 1268, 690, 0.8),
    (1298, 640, 1376, 687, 0.55), (1384, 640, 1399, 686, 0.8),
    (1431, 642, 1478, 704, 1.0), (1561, 640, 1574, 680, 0.6),
]
plant = ((g > r + 8) & (g > b + 14) & (lum > 45)) | ((r > b + 14) & (lum > 50))
solid = (1 - ndi.gaussian_filter(plant.astype(np.float32), 0.7)) * (1 - smoothstep(75, 125, lum))
detail = np.clip(0.75 + (lum - ndi.gaussian_filter(lum, 6)) / 60, 0.55, 1.2)  # tekstur asli kaca
for n, (x0, y0, x1, y1, k) in enumerate(BAYS):
    shape = ndi.gaussian_filter(rect(x0, y0, x1, y1).astype(np.float32), 0.6)
    v = (yy - 632) / 74
    level = 0.20 + 0.50 * np.exp(-np.clip(v, 0, None) * 2.4)
    for lx in np.arange(x0 + 7, x1, 15):  # lampu plafon
        level = level + 0.75 * gauss(lx, 641 + (n % 3), 3.2, 1.5)
    level *= 1 - 0.45 * smoothstep(0.62, 0.72, v)  # perabot/kursi di bagian bawah
    if (x1 - x0) > 50 and y1 > 680:
        level *= 1 - 0.75 * person(x0 + (x1 - x0) * (0.3 + 0.4 * (n % 2)), 700, 36)
    warm = np.array(AMBERS[(n * 3 + 1) % 4], np.float32)
    interior += (shape * glass * solid * detail * level * k)[..., None] * warm
    win_id[ndi.binary_dilation(rect(x0, y0, x1, y1), iterations=2)] = 0.25 + 0.75 * rng.random()

# lobi pintu utama: putih hangat, meja resepsionis, dinding beraksen hijau RS
ent = ndi.gaussian_filter(rect(752, 630, 905, 708).astype(np.float32), 0.6)
# rangka pintu digambar dari koordinat (kacanya memantulkan pohon, jadi foto tak bisa dipakai)
bars = rect(778, 644, 876, 650) | rect(750, 644, 907, 646) | rect(750, 684, 780, 686) | rect(876, 684, 907, 686)
for bx in (780, 803, 827.5, 852, 876):
    bars |= rect(bx - 1.2, 630 if bx in (780, 876) else 650, bx + 1.2, 709)
ent_frame = 1 - 0.85 * ndi.gaussian_filter(bars.astype(np.float32), 0.6)
v = (yy - 630) / 78
lobby = 0.50 + 0.35 * np.exp(-v * 2.2) + 0.12 * gauss(828, 676, 60, 26)
for ly, step, sx in ((634, 22, 5.0), (640, 17, 3.4), (653, 13, 2.2)):
    for lx in np.arange(828 - step * 4, 828 + step * 4 + 1, step):
        lobby = lobby + 0.9 * gauss(lx, ly, sx, 1.3)
desk = ndi.gaussian_filter(rect(792, 681, 864, 698).astype(np.float32), 0.8)
lobby = lobby * (1 - 0.55 * desk) * (1 - 0.35 * smoothstep(0.86, 0.92, v))
for px, ph in ((806, 34), (846, 33), (770, 38), (889, 37)):
    lobby = lobby * (1 - 0.7 * person(px, 702, ph))
lob = lobby[..., None] * np.array([1.0, 0.80, 0.56], np.float32)
band = ndi.gaussian_filter(rect(786, 660, 870, 667).astype(np.float32), 0.7)[..., None]
lob = lob * (1 - band) + band * np.array([0.12, 0.62, 0.36], np.float32)
interior += (ent * ent_frame)[..., None] * lob
win_id[rect(748, 626, 909, 710)] = 0.31

# ---------------------------------------------------------------- arah hadap permukaan
# Dipakai cahaya matahari rendah: sisi yang menghadap matahari menyala keemasan.
face = np.full((H, W), 0.5, np.float32)
bld = (yy > 320) & (yy < 712)
face[bld & (xx < 380)] = 0.30
face[bld & (xx >= 380) & (xx < 497)] = 0.95
face[bld & (xx >= 1180) & (xx < 1297)] = 0.05
face[bld & (xx >= 1297)] = 0.70
mid = bld & (xx >= 497) & (xx < 1180)
face[mid] = (0.68 - 0.36 * (xx - 497) / 683)[mid]
for tx, ty, rx, ry in ((60, 505, 130, 155), (1615, 510, 85, 145), (506, 610, 42, 28), (1342, 607, 48, 32)):
    d2 = ((xx - tx) / rx) ** 2 + ((yy - ty) / ry) ** 2
    leaf = (d2 < 1.15) & (g > r - 4) & (g > b + 6)
    face[leaf] = np.clip(0.5 + 0.5 * (xx - tx) / rx, 0, 1)[leaf]
face = ndi.gaussian_filter(face, 0.8)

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
) * 1.3 + ndi.gaussian_filter(sign.astype(np.float32), 34) * 1.6
em_l = np.clip(interior.mean(-1), 0, 1) + screen * 0.12
win_halo = ndi.gaussian_filter(em_l, 5) * 0.55 + ndi.gaussian_filter(em_l, 20) * 0.9

# ---------------------------------------------------------------- lightmap lampu gedung
L = np.zeros((H, W, 3), np.float32)
WARM = np.array([1.0, 0.66, 0.34], np.float32)
COOL = np.array([1.0, 0.86, 0.66], np.float32)
AMBER = np.array([1.0, 0.62, 0.30], np.float32)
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
    uplight(lx, 580, 340, AMBER, 1.25)
for lx in (1410, 1512):
    uplight(lx, 578, 340, AMBER, 1.25)
for lx in (304, 337, 370):
    uplight(lx, 582, 345, WARM, 0.8)
for lx in (1304, 1337, 1370):
    uplight(lx, 580, 345, WARM, 0.8)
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
Image.fromarray(np.dstack([to8(sky_f), to8(upper), to8(win_id)])).save(OUT / "masks_a.png", optimize=True)
Image.fromarray(np.dstack([to8(sign_f), to8(face), to8(screen)])).save(OUT / "masks_b.png", optimize=True)
Image.fromarray(np.dstack([to8(np.sqrt(np.clip(h, 0, 1))) for h in (sign_halo, win_halo, canopy_halo)])).save(OUT / "glow.png", optimize=True)
interior8 = to8(np.clip(interior / 1.6, 0, 1) ** (1 / 2.2))  # shader mengalikan 1.6
Image.fromarray(interior8).save(OUT / "interior.webp", quality=92, method=6)
lm = Image.fromarray(to8(L)).resize((W // 2, H // 2), Image.BILINEAR)
lm.save(OUT / "lightmap.png", optimize=True)

for f in sorted(OUT.iterdir()):
    print(f"{f.name:14s} {f.stat().st_size / 1024:8.1f} KB")
