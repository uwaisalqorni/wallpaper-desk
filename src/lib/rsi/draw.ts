// Alat gambar Canvas 2D bersama untuk sprite orang & kendaraan.

export type Ctx = CanvasRenderingContext2D;

/** Warna kulit yang dipakai pejalan kaki, pengendara, dan pasien. */
export const SKIN = ["#c68e63", "#b97a4f", "#d9a57b", "#a86b43", "#e0b48f", "#9c6440"];

/** Terangkan (k > 0) atau gelapkan (k < 0) warna hex. */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))));
  const h = (v: number) => f(v).toString(16).padStart(2, "0");
  return `#${h((n >> 16) & 255)}${h((n >> 8) & 255)}${h(n & 255)}`;
}

export function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, w: number, c: string) {
  ctx.strokeStyle = c;
  ctx.lineWidth = w;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

export function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, c: string | CanvasGradient, rot = 0) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
}

export function rect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, c: string | CanvasGradient) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

export function linear(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, stops: Array<[number, string]>) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

/** Bola dengan sisi terang di (lx, ly) relatif terhadap pusat. */
export function ball(ctx: Ctx, x: number, y: number, rx: number, ry: number, c: string, lx: number, ly: number, rot = 0) {
  const r = Math.max(rx, ry);
  const g = ctx.createRadialGradient(x + lx * r, y + ly * r, r * 0.1, x, y, r * 1.12);
  g.addColorStop(0, shade(c, 0.16));
  g.addColorStop(0.5, c);
  g.addColorStop(1, shade(c, -0.36));
  ellipse(ctx, x, y, rx, ry, g, rot);
}

/**
 * Lengan/kaki meruncing dengan gradasi silinder: sisi depan-atas terang,
 * sisi belakang-bawah teduh. `up` = arah atas sumbu y kanvas (-1 atau 1).
 */
export function limb(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, c: string, up = -1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const d = Math.hypot(dx, dy) || 1;
  let nx = -dy / d;
  let ny = dx / d;
  if (nx * 0.8 + ny * up < 0) {
    nx = -nx;
    ny = -ny;
  }
  const w = Math.max(w0, w1) / 2;
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  ctx.fillStyle = linear(ctx, mx + nx * w, my + ny * w, mx - nx * w, my - ny * w, [
    [0, shade(c, 0.02)],
    [0.28, shade(c, 0.13)],
    [0.58, c],
    [1, shade(c, -0.36)],
  ]);
  const a = Math.atan2(ny, nx);
  ctx.beginPath();
  // busur ujung harus menjauhi batang
  const ccw = nx * dy - ny * dx < 0;
  ctx.arc(x0, y0, w0 / 2, a, a + Math.PI, !ccw);
  ctx.arc(x1, y1, w1 / 2, a + Math.PI, a, !ccw);
  ctx.closePath();
  ctx.fill();
}
