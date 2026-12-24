// Penggambar kendaraan prosedural. Satuan gambar = meter, y ke atas, 0 = aspal.
// Kamera foto kira-kira 3,9 m di atas jalan, jadi sisi jauh kendaraan tampak
// sedikit lebih tinggi: itulah strip atap, kap, dan roda seberang.
import { ball, ellipse, limb, line, linear, rect, shade, SKIN, type Ctx } from "./draw";

export type VehicleKind = "motor" | "mpv" | "hatch" | "angkot" | "ambulance" | "pickup";

export interface VehicleSpec {
  kind: VehicleKind;
  len: number;
  height: number;
  wheelR: number;
  wheels: number[];
  /** Kolom di atlas roda. */
  wheelTile: number;
  head: [number, number];
  tail: [number, number];
  beacon?: [number, number];
  speed: [number, number];
}

const VSCALE = 116; // px per meter di kanvas
const MARGIN_X = 0.5;
const MARGIN_BOTTOM = 0.22;
const MARGIN_TOP = 0.3;

export const VEHICLE_SPECS: Record<VehicleKind, VehicleSpec> = {
  motor: { kind: "motor", len: 1.88, height: 1.76, wheelR: 0.275, wheels: [0.3, 1.57], wheelTile: 1, head: [1.53, 0.9], tail: [0.04, 0.78], speed: [5.5, 8] },
  mpv: { kind: "mpv", len: 4.4, height: 1.74, wheelR: 0.32, wheels: [0.82, 3.5], wheelTile: 0, head: [4.3, 0.82], tail: [0.06, 1.0], speed: [5, 7.5] },
  hatch: { kind: "hatch", len: 3.76, height: 1.52, wheelR: 0.295, wheels: [0.62, 3.06], wheelTile: 3, head: [3.62, 0.74], tail: [0.05, 0.92], speed: [5.5, 8] },
  angkot: { kind: "angkot", len: 3.95, height: 2.06, wheelR: 0.29, wheels: [0.78, 2.98], wheelTile: 2, head: [3.9, 0.78], tail: [0.03, 0.88], speed: [4.5, 6.5] },
  ambulance: { kind: "ambulance", len: 5.38, height: 2.44, wheelR: 0.345, wheels: [1.07, 4.2], wheelTile: 2, head: [5.24, 0.9], tail: [0.05, 1.2], beacon: [3.46, 2.42], speed: [6, 8.5] },
  pickup: { kind: "pickup", len: 4.2, height: 1.95, wheelR: 0.31, wheels: [0.82, 3.36], wheelTile: 2, head: [4.1, 0.8], tail: [0.03, 0.74], speed: [4.5, 6] },
};

export interface VehicleVariant {
  kind: VehicleKind;
  canvas: HTMLCanvasElement;
  spec: VehicleSpec;
  /** Sudah digambar menghadap kiri (jangan di-flip lagi). */
  mirrored: boolean;
}

export interface VehicleOptions {
  passenger?: boolean;
  jacket?: string;
  helmet?: string;
  /** Motor bebek (bukan skutik). */
  bebek?: boolean;
  mirror?: boolean;
}

export function vehicleSpriteSize(spec: VehicleSpec) {
  return {
    w: spec.len + MARGIN_X * 2,
    h: spec.height + MARGIN_BOTTOM + MARGIN_TOP,
    bottom: MARGIN_BOTTOM,
  };
}

const p2 = (d: string) => new Path2D(d);

/** Transformasi ke bidang sisi jauh kendaraan (lihat catatan kamera di atas). */
function farSide(ctx: Ctx, len: number, fn: () => void) {
  ctx.save();
  ctx.translate(len * 0.0075, 0.27);
  ctx.scale(0.985, 0.931);
  fn();
  ctx.restore();
}

/** Bayangan kontak: inti gelap di bawah bodi, memudar halus ke luar. */
function groundShadow(ctx: Ctx, x0: number, x1: number, k = 1) {
  const cx = (x0 + x1) / 2;
  const hw = (x1 - x0) / 2;
  const blob = (w: number, y: number, h: number, a: number) => {
    ctx.save();
    ctx.translate(cx, y);
    ctx.scale(w, h);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(0,0,0,${a})`);
    g.addColorStop(0.72, `rgba(0,0,0,${a * 0.75})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ellipse(ctx, 0, 0, 1, 1, g);
    ctx.restore();
  };
  blob(hw + 0.38, 0.07, 0.27, 0.42 * k);
  blob(hw + 0.02, 0.09, 0.16, 0.6 * k);
}

/** Cat mobil: langit di atap & bahu bodi, garis cakrawala di pintu, pantulan aspal di bawah. */
function paint(ctx: Ctx, path: Path2D, c: string, y0: number, y1: number, belt: number, x0: number, x1: number) {
  const at = (y: number) => Math.min(1, Math.max(0, (y1 - y) / (y1 - y0)));
  ctx.save();
  ctx.clip(path);
  ctx.fillStyle = linear(ctx, 0, y1, 0, y0, [
    [0, shade(c, 0.3)],
    [at(y1 - 0.12), shade(c, 0.06)],
    [at(belt + 0.05), shade(c, -0.1)],
    [at(belt), shade(c, 0.34)],
    [at(belt - 0.1), shade(c, 0.1)],
    [at(belt - 0.27), shade(c, -0.1)],
    [at(belt - 0.33), shade(c, -0.24)],
    [at(y0 + 0.14), shade(c, -0.2)],
    [1, shade(c, -0.55)],
  ]);
  ctx.fillRect(x0 - 0.1, y0 - 0.1, x1 - x0 + 0.2, y1 - y0 + 0.2);
  // ujung depan & belakang membulat menjauhi kamera
  ctx.fillStyle = linear(ctx, x0, 0, x1, 0, [
    [0, "rgba(0,0,0,0.42)"],
    [0.05, "rgba(0,0,0,0.14)"],
    [0.13, "rgba(0,0,0,0)"],
    [0.86, "rgba(0,0,0,0)"],
    [0.95, "rgba(0,0,0,0.12)"],
    [1, "rgba(0,0,0,0.36)"],
  ]);
  ctx.fillRect(x0 - 0.1, y0 - 0.1, x1 - x0 + 0.2, y1 - y0 + 0.2);
  ctx.restore();
}

/** Atap/kap yang terlihat dari atas + kaca depan yang menyambung ke sisi jauh. */
function topSide(ctx: Ctx, path: Path2D, c: string, len: number, y1: number, windshield: [number, number, number, number]) {
  farSide(ctx, len, () => {
    ctx.fillStyle = linear(ctx, 0, y1, 0, 0.5, [
      [0, shade(c, 0.42)],
      [0.4, shade(c, 0.3)],
      [1, shade(c, 0.1)],
    ]);
    ctx.fill(path);
  });
  const far = (x: number, y: number): [number, number] => [len * 0.0075 + x * 0.985, 0.27 + y * 0.931];
  const [xa, ya, xb, yb] = windshield;
  const a = far(xa, ya);
  const b = far(xb, yb);
  ctx.fillStyle = linear(ctx, xa, ya, xb, yb, [
    [0, "#8fa9ba"],
    [0.5, "#4c5f6d"],
    [1, "#26313a"],
  ]);
  ctx.beginPath();
  ctx.moveTo(xa, ya);
  ctx.lineTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.lineTo(xb, yb);
  ctx.fill();
}

/** Kaca samping: gelap, memantulkan langit di atas dan deretan pohon di bawah. */
function glass(ctx: Ctx, path: Path2D, y0: number, y1: number, inside?: () => void) {
  ctx.fillStyle = linear(ctx, 0, y1, 0, y0, [
    [0, "#4a5a66"],
    [0.4, "#2b363e"],
    [1, "#161c20"],
  ]);
  ctx.fill(path);
  ctx.save();
  ctx.clip(path);
  inside?.();
  ctx.fillStyle = linear(ctx, 0, y1, 0, y0, [
    [0, "rgba(176,205,226,0.62)"],
    [0.3, "rgba(150,182,205,0.3)"],
    [0.52, "rgba(120,150,170,0.10)"],
    [0.56, "rgba(8,16,14,0.20)"],
    [1, "rgba(8,12,14,0.05)"],
  ]);
  ctx.fillRect(-1, y0 - 0.1, 8, y1 - y0 + 0.2);
  // kilap miring lembut
  for (let x = -0.4; x < 5.5; x += 1.25) {
    ctx.fillStyle = linear(ctx, x, 0, x + 0.42, 0, [
      [0, "rgba(255,255,255,0)"],
      [0.5, "rgba(235,245,255,0.16)"],
      [1, "rgba(255,255,255,0)"],
    ]);
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.lineTo(x + 0.22, y0);
    ctx.lineTo(x + 0.6, y1);
    ctx.lineTo(x + 0.3, y1);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(8,10,12,0.85)";
  ctx.lineWidth = 0.022;
  ctx.stroke(path);
}

function occupant(ctx: Ctx, x: number, y: number, skin: string, cloth: string) {
  ellipse(ctx, x - 0.04, y - 0.3, 0.17, 0.24, shade(cloth, -0.45));
  ellipse(ctx, x, y, 0.085, 0.11, shade(skin, -0.42));
  ellipse(ctx, x - 0.03, y + 0.035, 0.09, 0.09, "#12100f");
}

function seat(ctx: Ctx, x: number, y: number) {
  rect(ctx, x - 0.09, y - 0.5, 0.17, 0.42, 0.06, "rgba(12,14,16,0.75)");
  rect(ctx, x - 0.07, y - 0.12, 0.13, 0.16, 0.05, "rgba(12,14,16,0.75)");
}

function wheelArch(ctx: Ctx, wx: number, r: number, c: string, bottom: number) {
  const R = r + 0.055;
  ctx.strokeStyle = shade(c, 0.12);
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.arc(wx, r, R + 0.012, 0.05, Math.PI - 0.05);
  ctx.stroke();
  ctx.fillStyle = "#0b0c0d";
  ctx.beginPath();
  ctx.arc(wx, r, R, 0, Math.PI);
  ctx.lineTo(wx - R, bottom);
  ctx.lineTo(wx + R, bottom);
  ctx.fill();
}

function farWheel(ctx: Ctx, wx: number, r: number) {
  ellipse(ctx, wx, r, r, r, "#111214");
  ellipse(ctx, wx, r, r * 0.55, r * 0.55, "#1d1f22");
}

function seam(ctx: Ctx, d: string) {
  const p = p2(d);
  ctx.lineWidth = 0.016;
  ctx.strokeStyle = "rgba(0,0,0,0.5)";
  ctx.stroke(p);
  ctx.save();
  ctx.translate(0.013, 0);
  ctx.lineWidth = 0.009;
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.stroke(p);
  ctx.restore();
}

function handle(ctx: Ctx, x: number, y: number, c: string) {
  rect(ctx, x, y - 0.03, 0.2, 0.05, 0.02, "rgba(0,0,0,0.38)");
  rect(ctx, x + 0.01, y - 0.012, 0.18, 0.03, 0.012, shade(c, 0.25));
}

function headlamp(ctx: Ctx, d: string, x: number, y: number) {
  const p = p2(d);
  const g = ctx.createRadialGradient(x, y, 0.01, x, y, 0.24);
  g.addColorStop(0, "#fffdf4");
  g.addColorStop(0.35, "#dfe4e6");
  g.addColorStop(1, "#7d878d");
  ctx.fillStyle = g;
  ctx.fill(p);
  ctx.strokeStyle = "rgba(0,0,0,0.45)";
  ctx.lineWidth = 0.014;
  ctx.stroke(p);
}

function taillamp(ctx: Ctx, d: string, x: number, y0: number, y1: number) {
  const p = p2(d);
  ctx.fillStyle = linear(ctx, x, y1, x, y0, [
    [0, "#d8323a"],
    [0.55, "#96141c"],
    [0.56, "#c8622a"],
    [1, "#7a1218"],
  ]);
  ctx.fill(p);
  ctx.strokeStyle = "rgba(0,0,0,0.4)";
  ctx.lineWidth = 0.012;
  ctx.stroke(p);
}

function mirrorCap(ctx: Ctx, x: number, y: number, c: string) {
  rect(ctx, x - 0.09, y, 0.17, 0.13, 0.05, linear(ctx, 0, y + 0.13, 0, y, [
    [0, shade(c, 0.25)],
    [1, shade(c, -0.45)],
  ]));
}

interface CarShape {
  body: string;
  color: string;
  belt: number;
  bottom: number;
  windshield: [number, number, number, number];
}

function carBase(ctx: Ctx, spec: VehicleSpec, s: CarShape) {
  const path = p2(s.body);
  groundShadow(ctx, 0.05, spec.len - 0.05);
  farSide(ctx, spec.len, () => spec.wheels.forEach((w) => farWheel(ctx, w, spec.wheelR)));
  // kolong
  rect(ctx, 0.25, 0.13, spec.len - 0.5, 0.4, 0.08, "#08090a");
  topSide(ctx, path, s.color, spec.len, spec.height, s.windshield);
  paint(ctx, path, s.color, s.bottom, spec.height, s.belt, 0, spec.len);
  return path;
}

type Label = (str: string, x: number, y: number, size: number, color: string, font: string, squeeze?: number) => void;

// ------------------------------------------------------------ mobil
function drawMpv(ctx: Ctx, spec: VehicleSpec, c: string) {
  carBase(ctx, spec, {
    body: "M.12 .27C.03 .3 0 .45 .02 .7L.05 1.02C.08 1.22 .2 1.5 .33 1.62C.42 1.69 .6 1.71 .9 1.73L2.2 1.73C2.62 1.72 2.84 1.65 3.02 1.54L3.56 1.12C3.9 1.08 4.14 1.01 4.28 .89C4.38 .78 4.41 .62 4.39 .42C4.38 .33 4.3 .27 4.2 .26Z",
    color: c, belt: 1.05, bottom: 0.26, windshield: [2.86, 1.62, 3.52, 1.13],
  });
  glass(ctx, p2("M.3 1.14L.47 1.5C.55 1.6 .75 1.62 1 1.62L2.3 1.61C2.58 1.6 2.74 1.53 2.9 1.42L3.3 1.13Z"), 1.13, 1.62, () => {
    seat(ctx, 0.75, 1.52);
    seat(ctx, 1.6, 1.52);
    seat(ctx, 2.4, 1.5);
    occupant(ctx, 2.52, 1.42, SKIN[1], "#5b6b80");
  });
  for (const [a, b] of [[0.95, 1.02], [1.95, 2.04]]) {
    ctx.fillStyle = "#101315";
    ctx.fillRect(a, 1.12, b - a, 0.5);
  }
  // lis krom bawah kaca, plastik bawah
  line(ctx, 0.3, 1.115, 3.32, 1.105, 0.018, "rgba(225,232,236,0.75)");
  ctx.fillStyle = "rgba(12,13,15,0.72)";
  ctx.fill(p2("M1.24 .27L3.08 .27L3.08 .37L1.24 .37Z"));
  seam(ctx, "M1.0 1.1C.98 .9 1.1 .78 1.2 .66M2.0 1.1L1.99 .4M3.14 1.1C3.1 .85 3.02 .6 3.02 .4M3.56 1.1L4.2 .99");
  handle(ctx, 1.12, 0.98, c);
  handle(ctx, 2.12, 0.98, c);
  mirrorCap(ctx, 3.06, 1.12, c);
  headlamp(ctx, "M3.98 .97C4.12 .94 4.25 .88 4.33 .78L4.18 .77C4.08 .8 4.0 .87 3.98 .97Z", 4.24, 0.84);
  taillamp(ctx, "M.03 .86L.2 .9C.2 1.05 .18 1.14 .16 1.22L.09 1.16C.05 1.08 .03 .97 .03 .86Z", 0.1, 0.86, 1.22);
  rect(ctx, 4.2, 0.42, 0.18, 0.12, 0.03, "#17191b");
  spec.wheels.forEach((w) => wheelArch(ctx, w, spec.wheelR, c, 0.24));
}

function drawHatch(ctx: Ctx, spec: VehicleSpec, c: string) {
  carBase(ctx, spec, {
    body: "M.1 .26C.01 .3 0 .55 .03 .8C.06 1.0 .16 1.22 .3 1.38C.4 1.47 .6 1.5 .85 1.51L1.66 1.51C2.04 1.5 2.28 1.42 2.48 1.29L2.94 1.0C3.24 .97 3.48 .9 3.61 .79C3.72 .69 3.76 .55 3.74 .4C3.73 .31 3.65 .26 3.55 .26Z",
    color: c, belt: 0.93, bottom: 0.26, windshield: [2.36, 1.38, 2.9, 1.02],
  });
  glass(ctx, p2("M.4 1.06L.52 1.3C.6 1.39 .74 1.41 .95 1.41L1.72 1.4C2.02 1.39 2.2 1.32 2.36 1.2L2.66 1.0Z"), 1.0, 1.41, () => {
    seat(ctx, 0.85, 1.36);
    seat(ctx, 1.75, 1.34);
    occupant(ctx, 1.86, 1.26, SKIN[3], "#7a4a3a");
  });
  ctx.fillStyle = "#101315";
  ctx.fillRect(1.36, 0.98, 0.08, 0.43);
  seam(ctx, "M.66 1.04C.68 .9 .84 .78 .94 .66M1.4 1.0L1.4 .38M2.54 .98C2.52 .75 2.5 .55 2.44 .38M2.94 .98L3.5 .86");
  handle(ctx, 0.92, 0.88, c);
  handle(ctx, 1.52, 0.88, c);
  mirrorCap(ctx, 2.44, 1.0, c);
  ctx.fillStyle = "rgba(12,13,15,0.6)";
  ctx.fill(p2("M1.0 .27L2.66 .27L2.66 .35L1.0 .35Z"));
  headlamp(ctx, "M3.26 .9C3.42 .87 3.56 .81 3.64 .72L3.5 .69C3.36 .72 3.28 .8 3.26 .9Z", 3.55, 0.77);
  taillamp(ctx, "M.03 .78L.17 .82C.2 .95 .2 1.03 .18 1.12C.1 1.02 .05 .9 .03 .78Z", 0.1, 0.78, 1.12);
  rect(ctx, 3.58, 0.4, 0.15, 0.1, 0.03, "#17191b");
  spec.wheels.forEach((w) => wheelArch(ctx, w, spec.wheelR, c, 0.24));
}

/** Angkot GL. Sisi kiri (varian mirror) adalah sisi pintu penumpang yang terbuka. */
function drawAngkot(ctx: Ctx, spec: VehicleSpec, c: string, openDoor: boolean, label: Label) {
  const H = 1.91;
  groundShadow(ctx, 0.05, spec.len - 0.05);
  farSide(ctx, spec.len, () => spec.wheels.forEach((w) => farWheel(ctx, w, spec.wheelR)));
  rect(ctx, 0.25, 0.13, spec.len - 0.5, 0.4, 0.08, "#08090a");
  const body = p2("M.08 .3C.01 .33 0 .45 0 .7L.02 1.7C.04 1.86 .12 1.9 .3 1.91L2.94 1.91C3.12 1.91 3.22 1.87 3.3 1.76L3.67 1.1C3.86 1.04 3.93 .93 3.95 .75L3.95 .42C3.95 .34 3.9 .3 3.8 .3Z");
  topSide(ctx, body, c, spec.len, H, [3.2, 1.82, 3.64, 1.12]);
  paint(ctx, body, c, 0.3, H, 1.1, 0, spec.len);
  glass(ctx, p2("M.14 1.18L.15 1.68C.16 1.74 .2 1.76 .28 1.76L2.22 1.76L2.22 1.18Z"), 1.18, 1.76, () => {
    occupant(ctx, 0.62, 1.48, SKIN[0], "#8a4a5a");
    occupant(ctx, 1.28, 1.5, SKIN[2], "#d8d2c0");
    occupant(ctx, 1.85, 1.47, SKIN[1], "#3a6a5a");
  });
  for (const x of [0.86, 1.54]) {
    ctx.fillStyle = shade(c, -0.1);
    ctx.fillRect(x, 1.17, 0.07, 0.6);
  }
  if (openDoor) {
    const door = p2("M2.3 .42L2.3 1.72C2.31 1.77 2.34 1.79 2.4 1.79L2.86 1.79L2.86 .42Z");
    ctx.fillStyle = linear(ctx, 0, 1.79, 0, 0.42, [[0, "#1c2226"], [0.6, "#2a2624"], [1, "#0e0f10"]]);
    ctx.fill(door);
    ctx.save();
    ctx.clip(door);
    rect(ctx, 2.28, 0.86, 0.5, 0.12, 0.04, "#6a4030");
    occupant(ctx, 2.52, 1.38, SKIN[4], "#4a6a9a");
    ctx.restore();
    ctx.strokeStyle = shade(c, -0.45);
    ctx.lineWidth = 0.03;
    ctx.stroke(door);
  } else {
    glass(ctx, p2("M2.36 1.18L2.36 1.76L2.86 1.76L2.86 1.18Z"), 1.18, 1.76);
    seam(ctx, "M2.29 1.84L2.29 .42M2.92 1.84L2.92 1.1");
  }
  glass(ctx, p2("M2.98 1.16L2.98 1.76L3.1 1.76C3.16 1.75 3.18 1.73 3.21 1.68L3.5 1.16Z"), 1.16, 1.76, () => {
    if (!openDoor) occupant(ctx, 3.06, 1.46, SKIN[3], "#c8b070");
  });
  // lis putih khas angkot & lis bawah
  const strip = (x0: number, x1: number) => {
    ctx.fillStyle = linear(ctx, 0, 1.0, 0, 0.84, [[0, "#f3f4f1"], [1, "#b9bdbb"]]);
    ctx.fillRect(x0, 0.84, x1 - x0, 0.15);
  };
  strip(0.03, openDoor ? 2.28 : 3.9);
  if (openDoor) strip(2.88, 3.9);
  seam(ctx, "M2.94 1.1L2.94 .62M3.56 1.1C3.5 .9 3.42 .75 3.36 .62");
  handle(ctx, 3.0, 1.05, c);
  rect(ctx, 2.72, 1.95, 0.52, 0.2, 0.05, linear(ctx, 0, 2.15, 0, 1.95, [[0, "#ffffff"], [1, "#b8bcc0"]]));
  label("GL", 2.98, 1.985, 0.17, "#1f4f9a", "800 1px 'Segoe UI', Arial, sans-serif");
  label("GONDANGLEGI", 1.18, 0.865, 0.13, "#1b3f7c", "800 1px 'Segoe UI', Arial, sans-serif");
  headlamp(ctx, "M3.8 .92L3.94 .9L3.95 .7L3.8 .7Z", 3.9, 0.8);
  taillamp(ctx, "M.0 .7L.1 .7L.1 .83L.01 .83ZM.01 1.0L.1 1.0L.1 1.12L.015 1.12Z", 0.05, 0.7, 1.12);
  mirrorCap(ctx, 3.52, 1.2, "#2a2d30");
  spec.wheels.forEach((w) => wheelArch(ctx, w, spec.wheelR, c, 0.24));
}

/** Ambulans RSI Gondanglegi, mengikuti foto unit aslinya: HiAce perak beratap tinggi. */
function drawAmbulance(ctx: Ctx, spec: VehicleSpec, c: string, driverSide: boolean, label: Label) {
  const H = 2.28;
  groundShadow(ctx, 0.05, spec.len - 0.05);
  farSide(ctx, spec.len, () => spec.wheels.forEach((w) => farWheel(ctx, w, spec.wheelR)));
  rect(ctx, 0.25, 0.13, spec.len - 0.5, 0.4, 0.08, "#08090a");
  const body = p2("M.1 .28C.02 .31 .01 .5 .02 .8L.05 1.7C.07 2.02 .12 2.18 .28 2.23C.5 2.28 .9 2.28 1.4 2.28L3.1 2.27C3.6 2.25 3.92 2.16 4.16 1.98L4.78 1.24C5.04 1.18 5.22 1.08 5.3 .92C5.36 .8 5.39 .62 5.37 .44C5.36 .33 5.28 .28 5.18 .28Z");
  topSide(ctx, body, c, spec.len, H, [4.1, 2.03, 4.75, 1.27]);
  paint(ctx, body, c, 0.28, H, 1.17, 0, spec.len);
  // garis sambungan atap tinggi
  ctx.save();
  ctx.clip(body);
  ctx.fillStyle = linear(ctx, 0, 1.86, 0, 1.7, [[0, "rgba(0,0,0,0)"], [0.3, "rgba(20,28,34,0.22)"], [1, "rgba(20,28,34,0)"]]);
  ctx.fillRect(0, 1.66, 4.1, 0.2);
  ctx.restore();

  // deretan kaca samping gelap, tirai hijau pucat di dalamnya
  glass(ctx, p2("M.2 1.24L.23 1.62C.24 1.68 .28 1.7 .34 1.7L3.3 1.7C3.36 1.7 3.38 1.66 3.36 1.61L3.2 1.28C3.18 1.24 3.14 1.22 3.08 1.22L.26 1.21C.22 1.21 .2 1.22 .2 1.24Z"), 1.21, 1.7, () => {
    for (const [a, b, k] of [[1.28, 1.72, 0.5], [2.0, 3.06, 0.85]]) {
      ctx.globalAlpha = k;
      ctx.fillStyle = linear(ctx, a, 0, b, 0, [[0, "#6d7a58"], [0.3, "#a3ad84"], [0.55, "#8b966e"], [0.8, "#b0b98f"], [1, "#737e5a"]]);
      ctx.fillRect(a, 1.26, b - a, 0.4);
      ctx.globalAlpha = 1;
    }
  });
  for (const x of [0.96, 1.82]) {
    ctx.fillStyle = "#0b0e10";
    ctx.fillRect(x, 1.21, 0.08, 0.49);
  }
  glass(ctx, p2("M3.56 1.27L3.5 1.66C3.5 1.72 3.54 1.75 3.6 1.75L4.02 1.75C4.1 1.75 4.14 1.72 4.18 1.67L4.52 1.26Z"), 1.26, 1.75, () => {
    seat(ctx, 3.62, 1.66);
    if (driverSide) occupant(ctx, 3.78, 1.54, SKIN[1], "#e8e8e4");
    else occupant(ctx, 3.8, 1.52, SKIN[0], "#3aa39a");
  });
  line(ctx, 3.5, 1.78, 4.12, 1.78, 0.03, "#14181b");
  seam(ctx, "M3.42 1.94L3.42 .9M3.42 .84L3.42 .36M4.56 1.22C4.55 .98 4.6 .86 4.66 .76M2.02 1.16L2.02 1.12M2.02 .78L2.02 .38M1.72 .5L3.4 .5");
  handle(ctx, 3.5, 1.14, c);

  // strip hijau: panah merah, nama rumah sakit, palang merah
  const y0 = 0.82;
  const y1 = 1.07;
  ctx.save();
  ctx.clip(body);
  ctx.fillStyle = linear(ctx, 0, y1, 0, y0, [[0, "#12a07a"], [0.5, "#0c8f6c"], [1, "#0a7257"]]);
  ctx.fillRect(0, y0, 3.36, y1 - y0);
  for (const x of [0.12, 0.42, 0.72]) {
    const arrow = p2(`M${x} ${y1 - 0.025}L${x + 0.12} ${y1 - 0.025}L${x + 0.22} ${(y0 + y1) / 2}L${x + 0.12} ${y0 + 0.025}L${x} ${y0 + 0.025}L${x + 0.08} ${(y0 + y1) / 2}Z`);
    ctx.strokeStyle = "#f6f6f2";
    ctx.lineWidth = 0.035;
    ctx.stroke(arrow);
    ctx.fillStyle = "#cf2029";
    ctx.fill(arrow);
  }
  ctx.restore();
  label("RSI GONDANGLEGI", 1.99, y0 + 0.052, 0.21, "#fdfdfb", "800 1px 'Segoe UI', Arial, sans-serif", 1.88);
  const cross = p2("M3.18 .74L3.32 .74L3.32 .875L3.455 .875L3.455 1.015L3.32 1.015L3.32 1.15L3.18 1.15L3.18 1.015L3.045 1.015L3.045 .875L3.18 .875Z");
  ctx.strokeStyle = "#f2f2ee";
  ctx.lineWidth = 0.035;
  ctx.stroke(cross);
  ctx.fillStyle = "#cf2029";
  ctx.fill(cross);
  label("AMBULANCE", 1.2, 1.83, 0.29, "#c81d27", "900 1px Georgia, 'Times New Roman', serif", 1.9);

  // lampu, spion, bemper
  headlamp(ctx, "M4.96 1.06C5.12 1.02 5.24 .96 5.3 .84L5.2 .78C5.08 .82 4.98 .92 4.96 1.06Z", 5.2, 0.92);
  taillamp(ctx, "M.03 1.02L.13 1.02L.15 1.6L.06 1.6Z", 0.08, 1.02, 1.6);
  ctx.fillStyle = "rgba(14,16,18,0.55)";
  ctx.fill(p2("M4.7 .28L5.2 .28C5.3 .29 5.37 .34 5.37 .44L5.375 .52L4.68 .52Z"));
  line(ctx, 4.46, 1.3, 4.6, 1.4, 0.03, "#1a1d20");
  mirrorCap(ctx, 4.62, 1.34, "#3a3f44");
  // lampu rotator putih-merah seperti unit aslinya
  rect(ctx, 3.06, 2.26, 0.8, 0.05, 0.01, "#1a1c1f");
  rect(ctx, 3.02, 2.31, 0.88, 0.09, 0.03, linear(ctx, 0, 2.4, 0, 2.31, [[0, "#d23a40"], [1, "#7c1319"]]));
  rect(ctx, 3.02, 2.39, 0.88, 0.09, 0.03, linear(ctx, 0, 2.48, 0, 2.39, [[0, "#ffffff"], [1, "#ccd2d6"]]));
  spec.wheels.forEach((w) => wheelArch(ctx, w, spec.wheelR, c, 0.26));
}

/** Pikap pengangkut tebu, pemandangan khas musim giling di Gondanglegi. */
function drawPickup(ctx: Ctx, spec: VehicleSpec, c: string) {
  groundShadow(ctx, 0.05, spec.len - 0.05);
  farSide(ctx, spec.len, () => spec.wheels.forEach((w) => farWheel(ctx, w, spec.wheelR)));
  rect(ctx, 0.2, 0.16, spec.len - 0.45, 0.4, 0.05, "#08090a");
  // tumpukan tebu: baris belakang lebih gelap, ujung tidak rata
  const cane = ["#8d6a4a", "#7a4f4a", "#9a7c4e", "#6d5238", "#866048"];
  for (let row = 11; row >= 0; row--) {
    for (let j = 0; j < 2; j++) {
      const i = row * 2 + j;
      const y = 1.02 + row * 0.066 + j * 0.03;
      const sag = Math.sin(i * 12.9) * 0.02;
      const x0 = -0.22 + Math.abs(Math.sin(i * 7.7)) * 0.2 + row * 0.012;
      const x1 = 2.92 - Math.abs(Math.sin(i * 4.1)) * 0.18 - Math.max(0, row - 8) * 0.07;
      limb(ctx, x0, y, x1, y + sag, 0.06, 0.066, shade(cane[i % 5], 0.1 - (11 - row) * 0.02), 1);
      for (let n = x0 + 0.2 + (i % 3) * 0.08; n < x1; n += 0.3) line(ctx, n, y - 0.02, n, y + 0.025, 0.012, "rgba(40,24,16,0.45)");
    }
  }
  for (let i = 0; i < 12; i++) {
    const y = 1.12 + i * 0.055;
    ctx.strokeStyle = i % 3 ? "#7d8f45" : "#a3a35c";
    ctx.lineWidth = 0.022;
    ctx.beginPath();
    ctx.moveTo(-0.08, y);
    ctx.quadraticCurveTo(-0.34, y + 0.08, -0.36 + (i % 4) * 0.05, y - 0.24);
    ctx.stroke();
  }
  for (const x of [0.75, 1.95]) line(ctx, x, 1.0, x + 0.03, 1.82, 0.022, "#d8c27a");
  const bed = p2("M0 .42L0 1.04L2.8 1.04L2.8 .42Z");
  paint(ctx, bed, shade(c, -0.08), 0.42, 1.04, 0.98, 0, 2.8);
  for (const x of [0.02, 0.7, 1.4, 2.1, 2.76]) seam(ctx, `M${x} .44L${x} 1.02`);
  seam(ctx, "M.02 .74L2.78 .74");
  const cab = p2("M2.86 .3L2.86 1.72C2.87 1.82 2.92 1.86 3.02 1.87L3.42 1.87C3.6 1.86 3.68 1.8 3.76 1.68L4.02 1.12C4.13 1.06 4.18 .98 4.19 .85L4.2 .42C4.2 .34 4.14 .3 4.06 .3Z");
  ctx.save();
  ctx.beginPath();
  ctx.rect(2.84, 0, 2, 3);
  ctx.clip();
  topSide(ctx, cab, c, spec.len, 1.87, [3.68, 1.78, 4.0, 1.14]);
  ctx.restore();
  paint(ctx, cab, c, 0.3, 1.87, 1.1, 2.6, spec.len);
  glass(ctx, p2("M3.0 1.18L3.0 1.7L3.46 1.72C3.54 1.71 3.58 1.68 3.62 1.62L3.84 1.18Z"), 1.18, 1.72, () => occupant(ctx, 3.24, 1.45, SKIN[3], "#6a7a4a"));
  seam(ctx, "M2.95 1.78L2.95 .5M3.9 1.1C3.86 .9 3.8 .76 3.72 .66");
  handle(ctx, 3.0, 1.05, c);
  mirrorCap(ctx, 3.86, 1.2, "#2a2d30");
  headlamp(ctx, "M4.02 .94L4.18 .92L4.19 .72L4.02 .72Z", 4.12, 0.82);
  taillamp(ctx, "M0 .62L.08 .62L.08 .86L0 .86Z", 0.04, 0.62, 0.86);
  rect(ctx, 3.86, 0.34, 0.34, 0.1, 0.02, "#1b1d20");
  spec.wheels.forEach((w) => wheelArch(ctx, w, spec.wheelR, "#2a2d30", 0.28));
}

// ------------------------------------------------------------ motor & pengendara
interface RiderPose {
  hip: [number, number];
  shoulder: [number, number];
  head: [number, number];
  knee: [number, number];
  foot: [number, number];
  elbow: [number, number];
  hand: [number, number];
}

const RIDER: RiderPose = { hip: [0.6, 0.87], shoulder: [0.69, 1.36], head: [0.78, 1.58], knee: [1.03, 0.84], foot: [1.06, 0.4], elbow: [0.93, 1.1], hand: [1.24, 1.07] };
const PILLION: RiderPose = { hip: [0.25, 0.92], shoulder: [0.33, 1.4], head: [0.43, 1.61], knee: [0.66, 0.84], foot: [0.6, 0.44], elbow: [0.5, 1.12], hand: [0.74, 1.05] };

function drawRider(ctx: Ctx, q: RiderPose, o: { top: string; pants: string; skin: string; helmet: string; hijab?: string; skirt?: boolean }) {
  const lower = o.pants;
  // kaki
  limb(ctx, q.knee[0], q.knee[1], q.foot[0], q.foot[1] + 0.07, 0.135, 0.09, shade(lower, -0.06), 1);
  if (o.skirt) limb(ctx, q.hip[0] + 0.1, q.hip[1] - 0.06, q.foot[0] - 0.05, q.foot[1] + 0.12, 0.2, 0.2, shade(lower, -0.04), 1);
  limb(ctx, q.hip[0], q.hip[1], q.knee[0], q.knee[1], 0.2, 0.145, lower, 1);
  const shoe = p2("M-.06 .06C-.08 .0 -.08 -.05 -.06 -.06L.16 -.06C.18 -.03 .16 .0 .1 .015L.04 .06Z");
  ctx.save();
  ctx.translate(q.foot[0], q.foot[1]);
  ctx.fillStyle = "#1c1b1c";
  ctx.fill(shoe);
  ctx.restore();
  // badan: punggung melengkung, dada ke depan
  const [hx, hy] = q.hip;
  const [sx, sy] = q.shoulder;
  ctx.fillStyle = linear(ctx, sx + 0.16, 0, hx - 0.18, 0, [
    [0, shade(o.top, 0.12)],
    [0.45, o.top],
    [1, shade(o.top, -0.38)],
  ]);
  ctx.beginPath();
  ctx.moveTo(hx - 0.14, hy - 0.06);
  ctx.bezierCurveTo(hx - 0.2, hy + 0.2, sx - 0.2, sy - 0.12, sx - 0.09, sy + 0.05);
  ctx.quadraticCurveTo(sx, sy + 0.09, sx + 0.08, sy + 0.02);
  ctx.bezierCurveTo(sx + 0.15, sy - 0.12, hx + 0.2, hy + 0.2, hx + 0.16, hy - 0.03);
  ctx.quadraticCurveTo(hx, hy - 0.1, hx - 0.14, hy - 0.06);
  ctx.fill();
  // lipatan jaket
  ctx.strokeStyle = shade(o.top, -0.42);
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 0.012;
  ctx.beginPath();
  ctx.moveTo(hx + 0.12, hy + 0.08);
  ctx.quadraticCurveTo(hx, hy + 0.1, hx - 0.1, hy + 0.16);
  ctx.moveTo(hx + 0.12, hy + 0.17);
  ctx.quadraticCurveTo(hx + 0.04, hy + 0.17, hx - 0.03, hy + 0.23);
  ctx.stroke();
  ctx.globalAlpha = 1;
  // kepala
  const [x, y] = q.head;
  if (o.hijab) {
    ctx.fillStyle = linear(ctx, x + 0.12, 0, x - 0.16, 0, [[0, shade(o.hijab, 0.08)], [1, shade(o.hijab, -0.35)]]);
    ctx.fill(p2(`M${x - 0.12} ${y}L${sx - 0.12} ${sy - 0.12}L${sx + 0.11} ${sy - 0.12}L${x + 0.09} ${y - 0.08}Z`));
  } else {
    limb(ctx, x - 0.03, y - 0.04, sx + 0.01, sy + 0.03, 0.1, 0.11, shade(o.skin, -0.2), 1);
  }
  ball(ctx, x + 0.035, y - 0.03, 0.085, 0.1, o.skin, 0.4, 0.2);
  // helm setengah dengan kaca
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - 0.15, y - 0.09);
  ctx.bezierCurveTo(x - 0.19, y + 0.09, x - 0.08, y + 0.165, x + 0.02, y + 0.165);
  ctx.bezierCurveTo(x + 0.12, y + 0.16, x + 0.16, y + 0.08, x + 0.15, y + 0.03);
  ctx.lineTo(x + 0.03, y + 0.02);
  ctx.lineTo(x - 0.01, y - 0.11);
  ctx.closePath();
  const g = ctx.createRadialGradient(x + 0.03, y + 0.11, 0.01, x, y, 0.21);
  g.addColorStop(0, shade(o.helmet, 0.6));
  g.addColorStop(0.3, shade(o.helmet, 0.1));
  g.addColorStop(1, shade(o.helmet, -0.45));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "rgba(28,38,46,0.55)";
  ctx.fill(p2(`M${x + 0.03} ${y + 0.03}L${x + 0.155} ${y + 0.04}C${x + 0.17} ${y - 0.02} ${x + 0.155} ${y - 0.07} ${x + 0.13} ${y - 0.1}L${x + 0.05} ${y - 0.06}Z`));
  line(ctx, x + 0.13, y - 0.02, x + 0.145, y + 0.02, 0.012, "rgba(230,242,250,0.7)");
  // lengan
  limb(ctx, sx, sy - 0.02, q.elbow[0], q.elbow[1], 0.125, 0.095, o.top, 1);
  limb(ctx, q.elbow[0], q.elbow[1], q.hand[0], q.hand[1], 0.095, 0.07, o.top, 1);
  ball(ctx, q.hand[0] + 0.02, q.hand[1], 0.042, 0.036, o.skin, 0.2, 0.4);
}

function plastic(ctx: Ctx, d: string, c: string, y1: number, y0: number) {
  const p = p2(d);
  ctx.fillStyle = linear(ctx, 0, y1, 0, y0, [
    [0, shade(c, 0.45)],
    [0.22, shade(c, 0.08)],
    [0.6, shade(c, -0.12)],
    [1, shade(c, -0.5)],
  ]);
  ctx.fill(p);
}

function drawMotor(ctx: Ctx, c: string, o: VehicleOptions) {
  groundShadow(ctx, 0.08, 1.82, 0.85);
  const metal = "#5d646a";
  // garpu, knalpot, mesin
  limb(ctx, 1.4, 0.82, 1.57, 0.28, 0.06, 0.05, "#8d959b", 1);
  if (o.bebek) {
    plastic(ctx, "M.62 .3L.98 .28C1.06 .34 1.06 .46 1.0 .54L.66 .56C.6 .48 .58 .38 .62 .3Z", "#6c7378", 0.56, 0.28);
    for (let i = 0; i < 4; i++) line(ctx, 0.84 + i * 0.045, 0.34, 0.86 + i * 0.045, 0.52, 0.014, "rgba(0,0,0,0.4)");
    limb(ctx, 0.96, 0.3, 0.06, 0.28, 0.05, 0.09, "#a9b0b4", 1);
    limb(ctx, 0.3, 0.3, 0.75, 0.42, 0.06, 0.07, metal, 1);
    limb(ctx, 0.3, 0.32, 0.36, 0.7, 0.05, 0.05, "#b9bfc3", 1);
  } else {
    plastic(ctx, "M.2 .2C.16 .3 .22 .42 .36 .46L.86 .46C.96 .4 .96 .28 .88 .22L.5 .2Z", metal, 0.46, 0.2);
    ellipse(ctx, 0.78, 0.33, 0.085, 0.085, "#3a3f43");
    limb(ctx, 0.7, 0.24, 0.1, 0.33, 0.06, 0.11, "#33373a", 1);
    limb(ctx, 0.62, 0.27, 0.16, 0.36, 0.02, 0.03, "#9aa1a6", 1);
  }
  // sepatbor depan
  ctx.strokeStyle = shade(c, -0.06);
  ctx.lineWidth = 0.06;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(1.57, 0.275, 0.315, 0.62, 2.5);
  ctx.stroke();
  // bodi belakang + jok
  if (o.bebek) {
    plastic(ctx, "M.0 .8C.12 .84 .4 .82 .62 .76L1.0 .62C1.02 .54 .96 .48 .84 .5C.6 .6 .3 .62 .12 .68C.04 .72 0 .76 0 .8Z", c, 0.84, 0.48);
    plastic(ctx, "M.96 .5C1.08 .54 1.2 .7 1.27 .92C1.34 .98 1.44 .97 1.47 .9C1.48 .72 1.42 .5 1.24 .34C1.14 .3 1.0 .36 .96 .5Z", c, 0.98, 0.3);
    line(ctx, 0.8, 0.31, 1.12, 0.31, 0.03, "#2b2d30");
  } else {
    plastic(ctx, "M.02 .79C.12 .83 .4 .82 .98 .73C1.04 .64 .98 .5 .88 .44L.64 .45C.48 .58 .24 .64 .1 .68C.03 .71 0 .75 .02 .79Z", c, 0.83, 0.44);
    plastic(ctx, "M.86 .4L1.14 .27L1.26 .29L1.28 .4L1.12 .38L.94 .47Z", "#2c2f33", 0.47, 0.27);
    plastic(ctx, "M1.14 .28C1.2 .46 1.24 .78 1.3 .95C1.36 1.03 1.48 1.0 1.52 .92C1.56 .84 1.54 .72 1.5 .62C1.46 .48 1.38 .34 1.28 .28C1.22 .25 1.16 .25 1.14 .28Z", c, 1.02, 0.26);
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.fill(p2("M1.18 .32C1.24 .5 1.28 .74 1.33 .92L1.36 .9C1.32 .7 1.3 .48 1.24 .32Z"));
  }
  ctx.fillStyle = linear(ctx, 0, 0.9, 0, 0.74, [[0, "#4a4c50"], [0.4, "#232427"], [1, "#0f1011"]]);
  ctx.fill(p2("M.1 .83C.14 .9 .3 .9 .48 .83C.62 .79 .86 .83 .98 .8C1.03 .78 1.02 .73 .96 .73L.5 .78L.12 .81Z"));
  // lampu, setang, spion
  headlamp(ctx, o.bebek ? "M1.38 .98C1.48 .98 1.53 .92 1.52 .85L1.42 .82C1.37 .86 1.36 .93 1.38 .98Z" : "M1.42 .97C1.5 .96 1.56 .9 1.55 .82L1.46 .8C1.42 .85 1.4 .91 1.42 .97Z", 1.5, 0.9);
  taillamp(ctx, "M.0 .72L.1 .74L.1 .81L.01 .81Z", 0.05, 0.72, 0.81);
  rect(ctx, 0.0, 0.5, 0.05, 0.17, 0.01, "#16181a");
  line(ctx, 1.36, 0.96, 1.26, 1.06, 0.045, "#1b1d1f");
  line(ctx, 1.29, 1.06, 1.34, 1.21, 0.014, "#1b1d1f");
  ellipse(ctx, 1.33, 1.24, 0.06, 0.04, "#23272a");
  if (o.passenger) drawRider(ctx, PILLION, { top: "#8c5f78", pants: "#3b3443", skin: SKIN[0], helmet: "#e4e4e0", hijab: "#a04a5a", skirt: true });
  drawRider(ctx, RIDER, { top: o.jacket ?? "#2d3f5c", pants: "#2a2f3c", skin: SKIN[1], helmet: o.helmet ?? "#c93030" });
}

export function buildVehicle(kind: VehicleKind, color: string, opts: VehicleOptions = {}): VehicleVariant {
  const spec = VEHICLE_SPECS[kind];
  const size = vehicleSpriteSize(spec);
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(size.w * VSCALE);
  canvas.height = Math.ceil(size.h * VSCALE);
  const ctx = canvas.getContext("2d")!;
  const mirrored = Boolean(opts.mirror);
  const baseY = canvas.height - MARGIN_BOTTOM * VSCALE;
  ctx.setTransform(mirrored ? -VSCALE : VSCALE, 0, 0, -VSCALE, mirrored ? canvas.width - MARGIN_X * VSCALE : MARGIN_X * VSCALE, baseY);
  // Tulisan selalu terbaca, juga pada varian yang menghadap kiri
  const label: Label = (str, x, y, size, fill, font, squeeze) => {
    ctx.save();
    ctx.translate(x, y);
    const px = 40;
    ctx.scale((mirrored ? -1 : 1) / px, -1 / px);
    ctx.font = font.replace("1px", `${size * px}px`);
    ctx.textAlign = "center";
    ctx.fillStyle = fill;
    ctx.fillText(str, 0, 0, squeeze ? squeeze * px : undefined);
    ctx.restore();
  };
  if (kind === "motor") drawMotor(ctx, color, opts);
  else if (kind === "mpv") drawMpv(ctx, spec, color);
  else if (kind === "hatch") drawHatch(ctx, spec, color);
  else if (kind === "angkot") drawAngkot(ctx, spec, color, mirrored, label);
  else if (kind === "ambulance") drawAmbulance(ctx, spec, color, !mirrored, label);
  else drawPickup(ctx, spec, color);
  return { kind, canvas, spec, mirrored };
}

/** Atlas roda. Kolom: 0 velg mobil, 1 motor, 2 velg baja, 3 velg LCGC. */
export const WHEEL_TILES = 4;

export function buildWheelAtlas(): HTMLCanvasElement {
  const T = 128;
  const c = document.createElement("canvas");
  c.width = T * WHEEL_TILES;
  c.height = T;
  const ctx = c.getContext("2d")!;
  const at = (i: number, fn: () => void) => {
    ctx.save();
    ctx.translate(i * T + T / 2, T / 2);
    ctx.scale(T / 2, T / 2);
    fn();
    ctx.restore();
  };
  const ring = (r: number, col: string) => ellipse(ctx, 0, 0, r, r, col);
  const tyre = (rim: number) => {
    const g = ctx.createRadialGradient(0, 0, rim, 0, 0, 0.97);
    g.addColorStop(0, "#0e0f10");
    g.addColorStop(0.25, "#26282a");
    g.addColorStop(0.7, "#1b1c1e");
    g.addColorStop(1, "#0c0d0e");
    ellipse(ctx, 0, 0, 0.97, 0.97, g);
  };
  const spokes = (n: number, r0: number, r1: number, w0: number, w1: number, col: string) => {
    for (let i = 0; i < n; i++) {
      const a = (i * Math.PI * 2) / n;
      limb(ctx, Math.cos(a) * r0, Math.sin(a) * r0, Math.cos(a) * r1, Math.sin(a) * r1, w0, w1, col);
    }
  };
  at(0, () => {
    tyre(0.66);
    ring(0.67, "#a9b0b5");
    ring(0.61, "#1a1c1e");
    ring(0.4, "#3a3432");
    spokes(5, 0.1, 0.6, 0.2, 0.14, "#b4babf");
    ring(0.15, "#8a9196");
    ring(0.08, "#d4d9dc");
  });
  at(1, () => {
    tyre(0.72);
    ring(0.73, "#2a2c2f");
    ctx.globalCompositeOperation = "destination-out";
    ring(0.62, "#000");
    ctx.globalCompositeOperation = "source-over";
    ring(0.62, "rgba(20,22,24,0.55)");
    ring(0.3, "#6d7479");
    ring(0.24, "#2c2f32");
    spokes(6, 0.12, 0.66, 0.1, 0.07, "#4b5054");
    ring(0.13, "#a3aaaf");
  });
  at(2, () => {
    tyre(0.62);
    ring(0.63, "#6b7176");
    ring(0.55, "#4a4f54");
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI * 2) / 10;
      ellipse(ctx, Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0.06, 0.06, "#141618");
    }
    ring(0.27, "#7d8489");
    ring(0.2, "#3a3f43");
    ring(0.11, "#979ea3");
  });
  at(3, () => {
    tyre(0.64);
    ring(0.65, "#8f969b");
    ring(0.59, "#24272a");
    spokes(7, 0.1, 0.58, 0.13, 0.15, "#9aa1a6");
    ring(0.16, "#6e757a");
    ring(0.08, "#c6ccd0");
  });
  return c;
}
