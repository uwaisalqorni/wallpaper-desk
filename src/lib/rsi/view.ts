// Pemetaan foto ke layar. Dipakai kamera three.js dan elemen DOM (kucing)
// supaya keduanya selalu berpijak pada titik foto yang sama.
export const IMG_W = 1659;
export const IMG_H = 948;
export const HORIZON_Y = 575;

/** Tepi trotoar tempat kucing berpijak. */
export const CAT_Y = 749;
/**
 * Kucing adalah elemen DOM di atas adegan. Kanvas ini menempel di atas tubuhnya;
 * engine menggambar ulang di sana kendaraan & orang yang berada di depan kucing.
 */
export const catCover = { canvas: null as HTMLCanvasElement | null };

/** Bagian foto (px) yang tampak pada layar w × h, setara object-fit: cover. */
export function photoView(w: number, h: number) {
  const aspect = w / h;
  if (aspect > IMG_W / IMG_H) {
    const vh = IMG_W / aspect;
    return { x: 0, y: (IMG_H - vh) * 0.62, w: IMG_W, h: vh };
  }
  const vw = IMG_H * aspect;
  return { x: Math.min(Math.max(828 - vw / 2, 0), IMG_W - vw), y: 0, w: vw, h: IMG_H };
}

/** Jalan melengkung menjauh di kiri & kanan: y tanah di x untuk garis yang di tengah berada di `base`. */
export function groundY(base: number, x: number) {
  const d = x - 760;
  const off = d < 0 ? -1.73e-5 * d * d : -3.46e-5 * d * d;
  return HORIZON_Y + (base - HORIZON_Y) * Math.max(0.62, 1 + off / 236);
}
