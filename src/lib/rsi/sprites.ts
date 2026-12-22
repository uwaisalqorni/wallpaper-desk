// Penggambar sprite prosedural (Canvas 2D) untuk pejalan kaki & kendaraan.
// Hasilnya dijadikan tekstur three.js; pencahayaan diterapkan di shader.

export const FRAME_W = 64;
export const FRAME_H = 128;
export const FRAMES_PER_LOOK = 16; // 0-7 samping, 8-11 depan, 12-15 belakang
export const GROUND_Y = 123;
/** Tinggi gambar orang dewasa (px) di dalam frame = 1.65 m. */
export const PERSON_PX = 100;
export const PERSON_M = 1.65;

export type Role = "visitor" | "doctor" | "nurse" | "guard" | "elder" | "child" | "medic";

export interface PersonLook {
  skin: string;
  hijab?: string;
  hair?: string;
  peci?: string;
  cap?: string;
  top: string;
  pattern?: "batik" | "stripe";
  shortSleeve?: boolean;
  coat?: string;
  dress?: string;
  bottom: string;
  shorts?: boolean;
  shoes: string;
  bag?: string;
  kresek?: boolean;
  cane?: boolean;
  stetho?: boolean;
  height: number;
  build: number;
  speed: number;
  role: Role;
  hunch?: number;
  weight: number;
}

const SK = ["#c68e63", "#b97a4f", "#d9a57b", "#a86b43", "#e0b48f", "#9c6440"];

export const LOOKS: PersonLook[] = [
  { skin: SK[0], hijab: "#7a2733", top: "#eadbc8", dress: "#3b3f58", bottom: "#3b3f58", shoes: "#2a2222", bag: "#8a5a3c", height: 0.95, build: 1, speed: 1.2, role: "visitor", weight: 3 },
  { skin: SK[2], hijab: "#8fa58a", top: "#5b7360", dress: "#5b7360", bottom: "#5b7360", shoes: "#2b2b2b", height: 0.94, build: 1.05, speed: 1.15, role: "visitor", weight: 3 },
  { skin: SK[1], hijab: "#1f1f26", top: "#2c2c36", dress: "#2c2c36", bottom: "#2c2c36", shoes: "#1a1a1a", bag: "#f4f4f2", kresek: true, height: 0.96, build: 1.1, speed: 1.15, role: "visitor", weight: 3 },
  { skin: SK[4], hijab: "#d8a531", top: "#f4f1ea", dress: "#6b4a3a", bottom: "#6b4a3a", shoes: "#3a2a20", height: 0.93, build: 0.95, speed: 1.25, role: "visitor", weight: 2 },
  { skin: SK[1], hair: "#1b1410", top: "#7b4a1e", pattern: "batik", bottom: "#2f2f36", shoes: "#3a2a20", height: 1.03, build: 1.05, speed: 1.3, role: "visitor", weight: 3 },
  { skin: SK[3], peci: "#141414", hair: "#1b1410", top: "#f2f2ee", bottom: "#3d3d44", shoes: "#222222", height: 1.02, build: 1.05, speed: 1.25, role: "visitor", weight: 2 },
  { skin: SK[0], hair: "#111111", top: "#3c78b5", shortSleeve: true, bottom: "#3b4b66", shoes: "#e9e9e9", height: 1.04, build: 1, speed: 1.35, role: "visitor", weight: 2 },
  { skin: SK[4], hijab: "#24324f", top: "#5c86a8", coat: "#f8f8f6", bottom: "#2f3542", shoes: "#1d1d1d", stetho: true, height: 0.95, build: 0.95, speed: 1.35, role: "doctor", weight: 2 },
  { skin: SK[2], hair: "#161210", top: "#9cc3d8", coat: "#f8f8f6", bottom: "#3b3f4a", shoes: "#2a1f18", stetho: true, height: 1.04, build: 1, speed: 1.4, role: "doctor", weight: 2 },
  { skin: SK[0], hijab: "#f2f4f4", top: "#eef5f3", bottom: "#eef5f3", shoes: "#ffffff", height: 0.94, build: 0.95, speed: 1.35, role: "nurse", weight: 2 },
  { skin: SK[1], hijab: "#246f6c", top: "#3aa39a", bottom: "#3aa39a", shoes: "#f0f0f0", height: 0.95, build: 1, speed: 1.35, role: "nurse", weight: 2 },
  { skin: SK[3], peci: "#1c1c1c", hair: "#cfcfcf", top: "#8a7f6a", bottom: "#4b3f35", shoes: "#2a2a2a", cane: true, height: 0.97, build: 1, speed: 0.8, role: "elder", hunch: 0.14, weight: 2 },
  { skin: SK[5], hijab: "#efe5d6", top: "#6c5a73", dress: "#3b3443", bottom: "#3b3443", shoes: "#2a2a2a", height: 0.9, build: 1.1, speed: 0.85, role: "elder", hunch: 0.08, weight: 2 },
  { skin: SK[2], hair: "#111111", top: "#e3483b", shortSleeve: true, bottom: "#2f3c58", shorts: true, shoes: "#f2f2f2", height: 0.68, build: 0.85, speed: 1.3, role: "child", weight: 1 },
  { skin: SK[4], hair: "#1c1410", top: "#f0a9b5", bottom: "#3b4b66", shoes: "#f7f7f7", bag: "#c9a27a", height: 0.95, build: 0.92, speed: 1.3, role: "visitor", weight: 1 },
  { skin: SK[1], hair: "#121212", top: "#f07a22", bottom: "#22324c", shoes: "#151515", height: 1.03, build: 1.05, speed: 1.55, role: "medic", weight: 0 },
  { skin: SK[0], cap: "#1f2a44", hair: "#121212", top: "#f5f5f2", bottom: "#1f2a44", shoes: "#111111", height: 1.04, build: 1.1, speed: 1.1, role: "guard", weight: 0 },
];

export const GUARD_LOOK = LOOKS.length - 1;
export const MEDIC_LOOK = LOOKS.length - 2;

// ------------------------------------------------------------ util warna
function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))));
  const r = f((n >> 16) & 255);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `rgb(${r},${g},${b})`;
}

type Ctx = CanvasRenderingContext2D;

function limb(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, w: number, c: string) {
  ctx.strokeStyle = c;
  ctx.lineWidth = w;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function circle(ctx: Ctx, x: number, y: number, r: number, c: string) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, c: string, rot = 0) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
}

function poly(ctx: Ctx, pts: number[], c: string) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fill();
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, c: string) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

// ------------------------------------------------------------ orang: tampak samping
interface LegPose {
  hip: [number, number];
  knee: [number, number];
  ankle: [number, number];
  footAng: number;
}

function legPose(hipX: number, hipY: number, a: number, flex: number): LegPose {
  const knee: [number, number] = [hipX + Math.sin(a) * 24, hipY + Math.cos(a) * 24];
  const s = a - flex;
  const ankle: [number, number] = [knee[0] + Math.sin(s) * 23, knee[1] + Math.cos(s) * 23];
  return { hip: [hipX, hipY], knee, ankle, footAng: Math.min(0, s) * 0.6 };
}

function drawLeg(ctx: Ctx, L: LegPose, look: PersonLook, far: boolean) {
  const k = far ? -0.22 : 0;
  const pants = shade(look.bottom, k);
  const shinCol = look.shorts ? shade(look.skin, k) : pants;
  if (!look.dress) limb(ctx, L.hip[0], L.hip[1], L.knee[0], L.knee[1], 7 * look.build, pants);
  limb(ctx, L.knee[0], L.knee[1], L.ankle[0], L.ankle[1], 5.6 * look.build, look.dress ? shade(look.bottom, k - 0.25) : shinCol);
  if (look.shorts) limb(ctx, L.hip[0], L.hip[1], L.hip[0] + (L.knee[0] - L.hip[0]) * 0.55, L.hip[1] + (L.knee[1] - L.hip[1]) * 0.55, 7.6 * look.build, pants);
  ctx.save();
  ctx.translate(L.ankle[0], L.ankle[1]);
  ctx.rotate(L.footAng);
  roundRect(ctx, -2.6, -1.2, 9.5, 3.8, 1.6, shade(look.shoes, k));
  ctx.restore();
}

function drawArm(ctx: Ctx, sx: number, sy: number, a: number, flex: number, look: PersonLook, far: boolean) {
  const k = far ? -0.22 : 0;
  const sleeve = shade(look.coat ?? look.top, k);
  const ex = sx + Math.sin(a) * 15;
  const ey = sy + Math.cos(a) * 15;
  const fa = a + flex;
  const hx = ex + Math.sin(fa) * 14;
  const hy = ey + Math.cos(fa) * 14;
  limb(ctx, sx, sy, ex, ey, 5.4 * look.build, sleeve);
  const fore = look.shortSleeve && !look.coat ? shade(look.skin, k) : sleeve;
  limb(ctx, ex, ey, hx, hy, 4.6 * look.build, fore);
  circle(ctx, hx, hy, 2.5, shade(look.skin, k));
  return [hx, hy] as [number, number];
}

function drawHeadSide(ctx: Ctx, hx: number, hy: number, look: PersonLook) {
  const hr = look.role === "child" ? 8.3 : 7.2;
  if (look.hijab) {
    // kerudung menutup kepala, leher & bahu
    ctx.fillStyle = look.hijab;
    ctx.beginPath();
    ctx.arc(hx - 0.4, hy - 0.4, hr + 1.6, 0, Math.PI * 2);
    ctx.fill();
    poly(ctx, [hx - 8.6, hy + 2, hx - 10, hy + 19, hx + 9, hy + 21, hx + 8, hy + 6, hx + 4, hy + 6], look.hijab);
    ellipse(ctx, hx + 3.2, hy + 0.8, 4.4, 5.6, look.skin);
    ctx.strokeStyle = shade(look.hijab, -0.15);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(hx + 3.2, hy + 0.8, 4.9, 6.1, 0, -Math.PI / 2, Math.PI / 2, true);
    ctx.stroke();
    circle(ctx, hx + 7.2, hy + 0.6, 1.2, look.skin);
    circle(ctx, hx + 4.6, hy - 1, 0.75, "#1b1210");
    return;
  }
  limb(ctx, hx - 0.5, hy + 4, hx - 0.8, hy + 10, 4.6, look.skin);
  circle(ctx, hx, hy, hr, look.skin);
  circle(ctx, hx + hr - 0.2, hy + 0.8, 1.4, look.skin);
  if (look.hair) {
    ctx.fillStyle = look.hair;
    ctx.beginPath();
    ctx.arc(hx - 0.6, hy - 0.8, hr + 0.4, Math.PI * 0.92, Math.PI * 2.08);
    ctx.lineTo(hx - hr + 1.5, hy + 3.2);
    ctx.closePath();
    ctx.fill();
  }
  circle(ctx, hx - 1.4, hy + 0.6, 1.4, shade(look.skin, -0.12));
  circle(ctx, hx + 3.9, hy - 1.2, 0.75, "#1b1210");
  if (look.peci) {
    poly(ctx, [hx - 6.6, hy - 4.4, hx - 6.1, hy - 9.8, hx + 5.6, hy - 9.8, hx + 6.2, hy - 4.4], look.peci);
  }
  if (look.cap) {
    poly(ctx, [hx - 6.8, hy - 3.6, hx - 6.2, hy - 10.6, hx + 6.4, hy - 9.2, hx + 6.6, hy - 3.6], look.cap);
    poly(ctx, [hx + 5, hy - 4.6, hx + 11.6, hy - 3.4, hx + 5, hy - 2.6], shade(look.cap, -0.35));
    roundRect(ctx, hx - 1, hy - 8.4, 3.2, 2.4, 0.6, "#e0b84a");
  }
}

function drawTorsoSide(ctx: Ctx, sx: number, sy: number, hipX: number, hipY: number, look: PersonLook) {
  const w = 7.6 * look.build;
  const base = look.top;
  poly(ctx, [sx - w, sy - 1, sx + w * 0.9, sy - 1, hipX + w * 0.95, hipY + 3, hipX - w, hipY + 3], base);
  if (look.pattern === "batik") {
    ctx.save();
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 6; i++) {
      const py = sy + 3 + i * 4.6;
      ctx.strokeStyle = i % 2 ? "#e7c27a" : "#3e220c";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = -w; x <= w; x += 2) ctx.lineTo(sx + x, py + Math.sin(x * 1.3 + i) * 1.2);
      ctx.stroke();
    }
    ctx.restore();
  }
  if (look.role === "guard") {
    roundRect(ctx, hipX - w, hipY - 2, w * 1.95, 3.4, 0.8, "#151515");
    roundRect(ctx, sx + w * 0.2, sy + 4, 3, 3.6, 0.5, "#e0b84a");
  }
  if (look.role === "medic") {
    roundRect(ctx, sx - w, sy + 14, w * 1.9, 3, 0.4, "#f4f4f0");
  }
  if (look.coat) {
    const cw = w * 1.08;
    poly(ctx, [sx - cw, sy - 1.5, sx + cw * 0.75, sy - 1.5, hipX + cw * 1.05, hipY + 20, hipX - cw * 1.05, hipY + 20], look.coat);
    poly(ctx, [sx + cw * 0.75, sy - 1.5, sx + cw * 0.95, sy, hipX + cw * 1.05, hipY + 20, hipX + cw * 0.78, hipY + 20], shade(look.top, 0));
    limb(ctx, sx + cw * 0.3, sy + 8, sx + cw * 0.55, sy + 16, 1, "rgba(0,0,0,0.25)");
    if (look.stetho) {
      ctx.strokeStyle = "#2b2f3a";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(sx + 3, sy + 1);
      ctx.quadraticCurveTo(sx + cw + 1, sy + 9, sx + cw * 0.6, sy + 15);
      ctx.stroke();
      circle(ctx, sx + cw * 0.6, sy + 15.5, 1.5, "#9aa3ad");
    }
  }
}

export function drawPersonSide(ctx: Ctx, look: PersonLook, phase: number, opts: { noArms?: boolean } = {}) {
  const t = phase * Math.PI * 2;
  const amp = look.role === "elder" ? 0.3 : look.role === "child" ? 0.5 : 0.44;
  const aN = amp * Math.sin(t);
  const aF = amp * Math.sin(t + Math.PI);
  const fN = 0.1 + 0.95 * Math.pow(Math.max(0, Math.cos(t)), 2);
  const fF = 0.1 + 0.95 * Math.pow(Math.max(0, Math.cos(t + Math.PI)), 2);
  let legN = legPose(0, -50, aN, fN);
  let legF = legPose(0, -50, aF, fF);
  const low = Math.max(legN.ankle[1], legF.ankle[1]);
  const dy = -2.4 - low;
  const shift = (L: LegPose): LegPose => ({
    hip: [L.hip[0], L.hip[1] + dy],
    knee: [L.knee[0], L.knee[1] + dy],
    ankle: [L.ankle[0], L.ankle[1] + dy],
    footAng: L.footAng,
  });
  legN = shift(legN);
  legF = shift(legF);
  const hipX = 0;
  const hipY = -50 + dy;
  const hunch = look.hunch ?? 0;
  const sx = hipX + Math.sin(hunch) * 29 + 1;
  const sy = hipY - 29 * Math.cos(hunch);
  const headX = sx + 1.5 + hunch * 20;
  const headY = sy - 11.5;

  ellipse(ctx, 0, -1, 13, 2.8, "rgba(0,0,0,0.3)");

  const armAmp = look.role === "elder" ? 0.2 : 0.4;
  const armN = -armAmp * Math.sin(t);
  const armF = armAmp * Math.sin(t);
  const bagSide = look.bag ? "far" : null;
  if (!opts.noArms) drawArm(ctx, sx - 1, sy + 1.5, bagSide === "far" ? armF * 0.35 : armF, 0.25 + Math.max(0, armF), look, true);
  if (look.bag && !opts.noArms) {
    const hx = sx - 1 + Math.sin(armF * 0.35) * 15 + Math.sin(armF * 0.35 + 0.25) * 14;
    const hy = sy + 1.5 + Math.cos(armF * 0.35) * 15 + Math.cos(armF * 0.35 + 0.25) * 14;
    if (look.kresek) {
      ellipse(ctx, hx, hy + 6, 5.5, 6.5, "rgba(244,244,240,0.95)");
      ellipse(ctx, hx - 1.5, hy + 5, 2, 2.2, "rgba(230,120,60,0.55)");
    } else {
      roundRect(ctx, hx - 5, hy + 1, 10, 8, 2, shade(look.bag, -0.1));
    }
  }
  drawLeg(ctx, legF, look, true);
  if (look.dress) drawLeg(ctx, legN, look, false);
  if (look.dress) {
    const xs = [legN.ankle[0], legF.ankle[0], legN.knee[0], legF.knee[0]];
    const l = Math.min(...xs) - 4;
    const r = Math.max(...xs) + 6;
    const hemY = Math.max(legN.ankle[1], legF.ankle[1]) - 4.2;
    ctx.fillStyle = look.dress;
    ctx.beginPath();
    ctx.moveTo(hipX - 7.6 * look.build, hipY);
    ctx.lineTo(hipX + 7.4 * look.build, hipY);
    ctx.quadraticCurveTo(r - 2, hipY + 20, r, hemY);
    ctx.lineTo(l, hemY + 0.6);
    ctx.quadraticCurveTo(l + 2, hipY + 20, hipX - 7.6 * look.build, hipY);
    ctx.fill();
    ctx.strokeStyle = shade(look.dress, -0.2);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(hipX + 1, hipY + 6);
    ctx.lineTo((l + r) / 2 + 1, hemY - 1);
    ctx.stroke();
  }
  drawTorsoSide(ctx, sx, sy, hipX, hipY, look);
  if (!look.dress) drawLeg(ctx, legN, look, false);
  drawHeadSide(ctx, headX, headY, look);
  if (opts.noArms) return;
  const hand = drawArm(ctx, sx + 0.5, sy + 1.5, look.cane ? 0.55 + armN * 0.3 : armN, 0.25 + Math.max(0, armN) * 0.8, look, false);
  if (look.cane) {
    limb(ctx, hand[0], hand[1] - 1, hand[0] + 5 + Math.sin(t) * 3, -1, 1.8, "#4a3220");
    limb(ctx, hand[0] - 2, hand[1] - 1.5, hand[0] + 2, hand[1] - 1.5, 2, "#4a3220");
  }
}

// ------------------------------------------------------------ orang: tampak depan / belakang
export function drawPersonFront(ctx: Ctx, look: PersonLook, phase: number, back: boolean) {
  const t = phase * Math.PI * 2;
  const bw = look.build;
  const liftL = Math.max(0, Math.sin(t)) * 4.5;
  const liftR = Math.max(0, -Math.sin(t)) * 4.5;
  const bob = -Math.abs(Math.cos(t)) * 1.1;
  const hipY = -49 + bob;
  const sy = hipY - 29;
  const hy = sy - 11.5;
  ellipse(ctx, 0, -1, 11, 2.6, "rgba(0,0,0,0.3)");

  const legC = back ? shade(look.bottom, -0.08) : look.bottom;
  const legs: Array<[number, number]> = [
    [-4.2 * bw, liftL],
    [4.2 * bw, liftR],
  ];
  for (const [lx, lift] of legs) {
    const ay = -3 - lift;
    if (!look.dress) limb(ctx, lx * 0.9, hipY, lx, ay, 6.6 * bw, legC);
    if (look.shorts) limb(ctx, lx, hipY + 14, lx, ay, 5, look.skin);
    if (look.dress) limb(ctx, lx, ay - 6, lx, ay, 5, shade(look.bottom, -0.25));
    roundRect(ctx, lx - 3.4, ay - 1, 6.8, 3.6, 1.6, look.shoes);
  }
  if (look.dress) {
    const hem = -6.5 - Math.min(liftL, liftR) * 0.3;
    poly(ctx, [-8 * bw, hipY, 8 * bw, hipY, 10.5 * bw, hem, -10.5 * bw, hem], look.dress);
  }
  const sw = Math.sin(t) * 2.2;
  const armCol = look.coat ?? look.top;
  for (const side of [-1, 1]) {
    const ax = side * (9.2 * bw + 0.8);
    const hx = side * (10.8 * bw + 1) + (back ? -sw : sw) * side * 0.2;
    const handY = hipY + 2 + side * sw;
    limb(ctx, ax, sy + 2, hx, handY - 6, 5.2 * bw, armCol);
    limb(ctx, hx, handY - 6, hx, handY, 4.4 * bw, look.shortSleeve && !look.coat ? look.skin : armCol);
    circle(ctx, hx, handY + 1, 2.4, look.skin);
    if (look.bag && side === 1) {
      if (look.kresek) ellipse(ctx, hx + 1, handY + 8, 5, 6.5, "rgba(244,244,240,0.95)");
      else roundRect(ctx, hx - 3, handY + 2, 7, 8, 2, look.bag);
    }
  }
  roundRect(ctx, -9 * bw, sy - 1, 18 * bw, 30, 4, look.top);
  if (look.coat) {
    poly(ctx, [-9.6 * bw, sy - 1, -2 * bw, sy - 1, -1 * bw, hipY + 20, -10.6 * bw, hipY + 20], look.coat);
    poly(ctx, [9.6 * bw, sy - 1, 2 * bw, sy - 1, 1 * bw, hipY + 20, 10.6 * bw, hipY + 20], look.coat);
    if (look.stetho && !back) {
      ctx.strokeStyle = "#2b2f3a";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-3, sy);
      ctx.quadraticCurveTo(-4, sy + 12, 0, sy + 14);
      ctx.quadraticCurveTo(4, sy + 12, 3, sy);
      ctx.stroke();
    }
  }
  if (look.role === "guard") {
    roundRect(ctx, -9 * bw, hipY - 2, 18 * bw, 3.4, 0.8, "#151515");
    if (!back) roundRect(ctx, -6, sy + 4, 3.4, 4, 0.6, "#e0b84a");
  }
  if (look.role === "medic") roundRect(ctx, -9 * bw, sy + 14, 18 * bw, 3, 0.4, "#f4f4f0");
  if (look.pattern === "batik") {
    ctx.save();
    ctx.globalAlpha = 0.45;
    for (let i = 0; i < 6; i++) limb(ctx, -8 * bw, sy + 3 + i * 4.6, 8 * bw, sy + 3 + i * 4.6, 1, i % 2 ? "#e7c27a" : "#3e220c");
    ctx.restore();
  }
  const hr = look.role === "child" ? 8.3 : 7.2;
  if (look.hijab) {
    circle(ctx, 0, hy, hr + 1.8, look.hijab);
    poly(ctx, [-9.5, hy + 3, -11.5 * bw, sy + 15, 11.5 * bw, sy + 15, 9.5, hy + 3], look.hijab);
    if (!back) {
      ellipse(ctx, 0, hy + 0.8, 4.6, 5.8, look.skin);
      circle(ctx, -1.8, hy - 0.4, 0.75, "#1b1210");
      circle(ctx, 1.8, hy - 0.4, 0.75, "#1b1210");
    }
    return;
  }
  limb(ctx, 0, hy + 4, 0, sy + 1, 4.8, look.skin);
  circle(ctx, 0, hy, hr, look.skin);
  if (look.hair) {
    ctx.fillStyle = look.hair;
    ctx.beginPath();
    if (back) ctx.arc(0, hy - 0.5, hr + 0.4, 0, Math.PI * 2);
    else ctx.arc(0, hy - 0.5, hr + 0.4, Math.PI * 1.02, Math.PI * 1.98);
    ctx.fill();
  }
  if (!back) {
    circle(ctx, -2.4, hy + 0.2, 0.8, "#1b1210");
    circle(ctx, 2.4, hy + 0.2, 0.8, "#1b1210");
  }
  if (look.peci) roundRect(ctx, -6.4, hy - 10, 12.8, 5.6, 1.2, look.peci);
  if (look.cap) {
    roundRect(ctx, -7, hy - 10.6, 14, 6.4, 2, look.cap);
    if (!back) roundRect(ctx, -6.4, hy - 5, 12.8, 1.8, 0.8, shade(look.cap, -0.35));
  }
}

/** Atlas semua tampilan orang: baris = LOOK, kolom = frame. */
export function buildPersonAtlas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = FRAME_W * FRAMES_PER_LOOK;
  c.height = FRAME_H * LOOKS.length;
  const ctx = c.getContext("2d")!;
  LOOKS.forEach((look, row) => {
    for (let f = 0; f < FRAMES_PER_LOOK; f++) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(f * FRAME_W, row * FRAME_H, FRAME_W, FRAME_H);
      ctx.clip();
      ctx.translate(f * FRAME_W + FRAME_W / 2, row * FRAME_H + GROUND_Y);
      ctx.scale(look.height, look.height);
      if (f < 8) drawPersonSide(ctx, look, f / 8);
      else if (f < 12) drawPersonFront(ctx, look, (f - 8) / 4, false);
      else drawPersonFront(ctx, look, (f - 12) / 4, true);
      ctx.restore();
    }
  });
  return c;
}

// ------------------------------------------------------------ kursi roda
export const WC_W = 128;
export const WC_FRAMES = 8;

export function buildWheelchairAtlas(): HTMLCanvasElement {
  const variants: Array<{ pusher: PersonLook; patient: { skin: string; hijab?: string; peci?: string; gown: string } }> = [
    { pusher: LOOKS[9], patient: { skin: SK[3], peci: "#1c1c1c", gown: "#9fc4dc" } },
    { pusher: LOOKS[4], patient: { skin: SK[0], hijab: "#5d3b56", gown: "#9fc4dc" } },
    { pusher: LOOKS[MEDIC_LOOK], patient: { skin: SK[2], hijab: "#2c4a6e", gown: "#b8d3c4" } },
  ];
  const c = document.createElement("canvas");
  c.width = WC_W * WC_FRAMES;
  c.height = FRAME_H * variants.length;
  const ctx = c.getContext("2d")!;
  variants.forEach((v, row) => {
    for (let f = 0; f < WC_FRAMES; f++) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(f * WC_W, row * FRAME_H, WC_W, FRAME_H);
      ctx.clip();
      ctx.translate(f * WC_W + 36, row * FRAME_H + GROUND_Y);
      const s = v.pusher.height;
      ctx.save();
      ctx.scale(s, s);
      ellipse(ctx, 34, -1, 40, 3, "rgba(0,0,0,0.28)");
      // kursi roda
      const wx = 46;
      const wr = 13;
      const ang = (f / WC_FRAMES) * Math.PI * 2;
      limb(ctx, 30, -60, 34, -36, 2.4, "#8d969f");
      limb(ctx, 34, -36, 60, -36, 3, "#8d969f");
      limb(ctx, 60, -36, 66, -6, 2.2, "#8d969f");
      limb(ctx, 66, -6, 72, -6, 2.6, "#8d969f");
      roundRect(ctx, 33, -40, 28, 5, 2, "#2b3a55");
      roundRect(ctx, 31, -64, 5, 26, 2, "#2b3a55");
      limb(ctx, 26, -62, 33, -62, 3, "#1c1c1c");
      // pasien duduk
      const p = v.patient;
      limb(ctx, 40, -41, 58, -43, 8, p.gown);
      limb(ctx, 58, -43, 62, -14, 6, p.gown);
      roundRect(ctx, 58, -14, 9, 4, 1.5, "#2a2a2a");
      roundRect(ctx, 34, -70, 14, 31, 5, p.gown);
      roundRect(ctx, 37, -54, 26, 9, 4, "#e9e2d2");
      limb(ctx, 44, -64, 54, -50, 4.6, p.gown);
      circle(ctx, 55, -49, 2.4, p.skin);
      if (p.hijab) {
        circle(ctx, 43, -79, 8.6, p.hijab);
        poly(ctx, [35, -77, 34, -62, 51, -62, 50, -76], p.hijab);
        ellipse(ctx, 46.2, -78.2, 4.3, 5.4, p.skin);
      } else {
        circle(ctx, 43, -79, 7.2, p.skin);
        if (p.peci) poly(ctx, [36.4, -83.4, 36.9, -88.8, 48.6, -88.8, 49.2, -83.4], p.peci);
        circle(ctx, 46.8, -80.2, 0.75, "#1b1210");
      }
      // roda besar
      circle(ctx, wx, -wr, wr, "#1d1d20");
      circle(ctx, wx, -wr, wr - 2.4, "#aeb5bc");
      circle(ctx, wx, -wr, wr - 3.6, "#3d4249");
      for (let i = 0; i < 6; i++) {
        const a = ang + (i * Math.PI) / 3;
        limb(ctx, wx, -wr, wx + Math.cos(a) * (wr - 3), -wr + Math.sin(a) * (wr - 3), 0.8, "#c9ced3");
      }
      circle(ctx, wx, -wr, 2, "#c9ced3");
      circle(ctx, 70, -3.6, 3.6, "#1d1d20");
      ctx.restore();
      // pendorong berjalan, tangan ke pegangan
      ctx.save();
      ctx.scale(s, s);
      const look = { ...v.pusher, bag: undefined, cane: false };
      limb(ctx, 0, -77, 16, -67, 5.2, shade(look.coat ?? look.top, -0.22));
      limb(ctx, 16, -67, 26, -63, 4.6, shade(look.coat ?? look.top, -0.22));
      drawPersonSide(ctx, look, f / WC_FRAMES, { noArms: true });
      ctx.restore();
      ctx.save();
      ctx.scale(s, s);
      limb(ctx, 2, -77, 18, -66, 5.2, look.coat ?? look.top);
      limb(ctx, 18, -66, 27, -62, 4.6, look.coat ?? look.top);
      circle(ctx, 28, -62, 2.5, look.skin);
      ctx.restore();
      ctx.restore();
    }
  });
  return c;
}

// ------------------------------------------------------------ payung
export const UMBRELLA_COLORS = ["#c0392b", "#1f5fa8", "#2c8a5a", "#e0a020", "#6b3fa0", "#1d1d22", "#d35486", "#e8e8e8"];
export const UMB_W = 96;
export const UMB_H = 72;

export function buildUmbrellaAtlas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = UMB_W * UMBRELLA_COLORS.length;
  c.height = UMB_H;
  const ctx = c.getContext("2d")!;
  UMBRELLA_COLORS.forEach((col, i) => {
    const cx = i * UMB_W + UMB_W / 2;
    limb(ctx, cx, 14, cx, UMB_H - 4, 2, "#3a3a3a");
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(cx - 44, 30);
    ctx.quadraticCurveTo(cx - 40, 4, cx, 3);
    ctx.quadraticCurveTo(cx + 40, 4, cx + 44, 30);
    for (let k = 0; k < 6; k++) {
      const x0 = cx + 44 - (k * 88) / 6;
      const x1 = cx + 44 - ((k + 1) * 88) / 6;
      ctx.quadraticCurveTo((x0 + x1) / 2, 24, x1, 30);
    }
    ctx.fill();
    ctx.strokeStyle = shade(col, -0.3);
    ctx.lineWidth = 1;
    for (let k = 1; k < 6; k++) {
      ctx.beginPath();
      ctx.moveTo(cx, 4);
      ctx.lineTo(cx + 44 - (k * 88) / 6, 29);
      ctx.stroke();
    }
    const g = ctx.createLinearGradient(cx - 44, 0, cx + 44, 0);
    g.addColorStop(0, "rgba(255,255,255,0.18)");
    g.addColorStop(0.5, "rgba(255,255,255,0)");
    g.addColorStop(1, "rgba(0,0,0,0.18)");
    ctx.fillStyle = g;
    ctx.fillRect(cx - 44, 3, 88, 28);
    limb(ctx, cx, UMB_H - 4, cx + 4, UMB_H - 1, 2, "#3a3a3a");
  });
  return c;
}

// ------------------------------------------------------------ kendaraan
export type VehicleKind = "motor" | "mpv" | "sedan" | "angkot" | "ambulance" | "pickup";

export interface VehicleSpec {
  kind: VehicleKind;
  len: number;
  height: number;
  wheelR: number;
  wheels: number[];
  head: [number, number];
  tail: [number, number];
  beacon?: [number, number];
  speed: [number, number];
}

export const VSCALE = 80; // px per meter di kanvas
const MARGIN_X = 0.25;
const MARGIN_BOTTOM = 0.1;
const MARGIN_TOP = 0.25;

export const VEHICLE_SPECS: Record<VehicleKind, VehicleSpec> = {
  motor: { kind: "motor", len: 1.85, height: 1.62, wheelR: 0.24, wheels: [0.32, 1.52], head: [1.6, 0.98], tail: [0.05, 0.66], speed: [5.5, 8] },
  mpv: { kind: "mpv", len: 4.3, height: 1.7, wheelR: 0.32, wheels: [0.85, 3.45], head: [4.24, 0.88], tail: [0.03, 1.05], speed: [5, 7.5] },
  sedan: { kind: "sedan", len: 4.4, height: 1.46, wheelR: 0.31, wheels: [0.9, 3.5], head: [4.33, 0.75], tail: [0.05, 0.85], speed: [5.5, 8] },
  angkot: { kind: "angkot", len: 3.95, height: 2.1, wheelR: 0.29, wheels: [0.75, 3.15], head: [3.9, 0.75], tail: [0.03, 0.95], speed: [4.5, 6.5] },
  ambulance: { kind: "ambulance", len: 5.1, height: 2.42, wheelR: 0.35, wheels: [1.0, 4.05], head: [5.05, 0.92], tail: [0.03, 1.2], beacon: [3.65, 2.33], speed: [6, 8.5] },
  pickup: { kind: "pickup", len: 4.2, height: 1.95, wheelR: 0.3, wheels: [0.8, 3.4], head: [4.15, 0.8], tail: [0.03, 0.85], speed: [4.5, 6] },
};

export interface VehicleVariant {
  kind: VehicleKind;
  canvas: HTMLCanvasElement;
  spec: VehicleSpec;
  /** Sudah digambar menghadap kiri (jangan di-flip lagi). */
  mirrored?: boolean;
}

function vcanvas(spec: VehicleSpec) {
  const c = document.createElement("canvas");
  c.width = Math.ceil((spec.len + MARGIN_X * 2) * VSCALE);
  c.height = Math.ceil((spec.height + MARGIN_BOTTOM + MARGIN_TOP) * VSCALE);
  const ctx = c.getContext("2d")!;
  const X = (x: number) => (x + MARGIN_X) * VSCALE;
  const Y = (y: number) => c.height - (y + MARGIN_BOTTOM) * VSCALE;
  const P = (pts: number[]) => pts.map((v, i) => (i % 2 === 0 ? X(v) : Y(v)));
  return { c, ctx, X, Y, P };
}

export function vehicleSpriteSize(spec: VehicleSpec) {
  return {
    w: spec.len + MARGIN_X * 2,
    h: spec.height + MARGIN_BOTTOM + MARGIN_TOP,
    bottom: MARGIN_BOTTOM,
  };
}

function bodyGradient(ctx: Ctx, y0: number, y1: number, color: string) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, shade(color, 0.22));
  g.addColorStop(0.45, color);
  g.addColorStop(1, shade(color, -0.3));
  return g;
}

function glass(ctx: Ctx, pts: number[], y0: number, y1: number) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, "#5d7894");
  g.addColorStop(0.35, "#22303f");
  g.addColorStop(1, "#141b24");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = "rgba(255,255,255,0.13)";
  const minX = Math.min(...pts.filter((_, i) => i % 2 === 0));
  const maxX = Math.max(...pts.filter((_, i) => i % 2 === 0));
  for (let x = minX - 60; x < maxX; x += 90) {
    ctx.beginPath();
    ctx.moveTo(x, y1);
    ctx.lineTo(x + 26, y1);
    ctx.lineTo(x + 70, y0);
    ctx.lineTo(x + 44, y0);
    ctx.fill();
  }
  ctx.restore();
}

function archCut(ctx: Ctx, X: (v: number) => number, Y: (v: number) => number, wx: number, r: number) {
  ctx.fillStyle = "#121214";
  ctx.beginPath();
  ctx.arc(X(wx), Y(r), (r + 0.06) * VSCALE, Math.PI, 0);
  ctx.lineTo(X(wx + r + 0.06), Y(0.15));
  ctx.lineTo(X(wx - r - 0.06), Y(0.15));
  ctx.fill();
}

function drawRider(ctx: Ctx, X: (v: number) => number, Y: (v: number) => number, o: { jacket: string; pants: string; helmet: string; skin: string; x: number; hijab?: string; passenger?: boolean }) {
  const s = VSCALE;
  const hip: [number, number] = [X(o.x), Y(0.86)];
  const sh: [number, number] = [X(o.x + 0.12), Y(1.36)];
  const knee: [number, number] = [X(o.x + (o.passenger ? 0.22 : 0.4)), Y(0.9)];
  const foot: [number, number] = [X(o.x + (o.passenger ? 0.3 : 0.42)), Y(0.48)];
  limb(ctx, hip[0], hip[1], knee[0], knee[1], 0.15 * s, o.pants);
  limb(ctx, knee[0], knee[1], foot[0], foot[1], 0.12 * s, o.pants);
  roundRect(ctx, foot[0] - 0.04 * s, foot[1] - 0.03 * s, 0.17 * s, 0.07 * s, 3, "#222");
  ctx.fillStyle = o.jacket;
  ctx.beginPath();
  ctx.moveTo(hip[0] - 0.12 * s, hip[1] + 0.02 * s);
  ctx.lineTo(sh[0] - 0.12 * s, sh[1]);
  ctx.lineTo(sh[0] + 0.1 * s, sh[1]);
  ctx.lineTo(hip[0] + 0.12 * s, hip[1] + 0.02 * s);
  ctx.fill();
  if (!o.passenger) {
    const el: [number, number] = [X(o.x + 0.36), Y(1.18)];
    const hand: [number, number] = [X(o.x + 0.62), Y(1.1)];
    limb(ctx, sh[0], sh[1] + 4, el[0], el[1], 0.1 * s, o.jacket);
    limb(ctx, el[0], el[1], hand[0], hand[1], 0.09 * s, o.jacket);
    circle(ctx, hand[0], hand[1], 0.045 * s, "#2a2a2a");
  } else {
    limb(ctx, sh[0], sh[1] + 4, X(o.x + 0.25), Y(1.0), 0.09 * s, o.jacket);
  }
  const hx = X(o.x + 0.15);
  const hy = Y(1.5);
  if (o.hijab) {
    circle(ctx, hx, hy, 0.13 * s, o.hijab);
    ellipse(ctx, hx + 0.05 * s, hy + 0.01 * s, 0.06 * s, 0.075 * s, o.skin);
    poly(ctx, [hx - 0.12 * s, hy + 0.04 * s, hx - 0.13 * s, hy + 0.22 * s, hx + 0.1 * s, hy + 0.22 * s, hx + 0.1 * s, hy + 0.08 * s], o.hijab);
  } else {
    circle(ctx, hx, hy, 0.15 * s, o.helmet);
    ctx.fillStyle = "rgba(20,26,34,0.92)";
    ctx.beginPath();
    ctx.arc(hx, hy, 0.15 * s, -0.55, 0.55);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    ctx.beginPath();
    ctx.arc(hx - 0.03 * s, hy - 0.05 * s, 0.08 * s, Math.PI * 1.1, Math.PI * 1.6);
    ctx.lineTo(hx - 0.03 * s, hy - 0.05 * s);
    ctx.fill();
  }
}

export function buildVehicle(kind: VehicleKind, color: string, opts: { passenger?: boolean; riderJacket?: string; helmet?: string; mirror?: boolean } = {}): VehicleVariant {
  const spec = VEHICLE_SPECS[kind];
  const { c, ctx, X, Y, P } = vcanvas(spec);
  // Varian menghadap kiri: gambar dicerminkan, tetapi tulisan tetap terbaca
  if (opts.mirror) {
    ctx.translate(c.width, 0);
    ctx.scale(-1, 1);
  }
  const label = (str: string, x: number, y: number) => {
    if (!opts.mirror) {
      ctx.fillText(str, x, y);
      return;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(-1, 1);
    ctx.fillText(str, 0, 0);
    ctx.restore();
  };
  const S = VSCALE;
  const fillPoly = (pts: number[], style: string | CanvasGradient) => {
    const q = P(pts);
    ctx.fillStyle = style;
    ctx.beginPath();
    ctx.moveTo(q[0], q[1]);
    for (let i = 2; i < q.length; i += 2) ctx.lineTo(q[i], q[i + 1]);
    ctx.closePath();
    ctx.fill();
  };
  // bayangan kontak
  ctx.fillStyle = "rgba(0,0,0,0.32)";
  ctx.beginPath();
  ctx.ellipse(X(spec.len / 2), Y(0.02), (spec.len / 2 + 0.15) * S, 0.09 * S, 0, 0, Math.PI * 2);
  ctx.fill();

  if (kind === "motor") {
    const jacket = opts.riderJacket ?? "#2d3f5c";
    limb(ctx, X(1.52), Y(0.24), X(1.5), Y(0.62), 0.05 * S, "#3a3d42");
    fillPoly([0.05, 0.45, 0.12, 0.72, 1.05, 0.78, 1.12, 0.55, 0.88, 0.38, 0.28, 0.36], bodyGradient(ctx, Y(0.8), Y(0.35), color));
    fillPoly([0.22, 0.78, 1.02, 0.8, 1.02, 0.87, 0.3, 0.88], "#1a1a1c");
    fillPoly([1.0, 0.38, 1.32, 0.38, 1.32, 0.47, 1.0, 0.47], "#2a2b2e");
    fillPoly([1.25, 0.38, 1.42, 1.0, 1.56, 1.04, 1.64, 0.62, 1.58, 0.4], bodyGradient(ctx, Y(1.05), Y(0.38), color));
    fillPoly([0.02, 0.58, 0.1, 0.58, 0.1, 0.68, 0.02, 0.68], "#c0262d");
    roundRect(ctx, X(1.53), Y(1.03), 0.12 * S, 0.08 * S, 2, "#f3f0e2");
    limb(ctx, X(1.44), Y(1.06), X(1.32), Y(1.13), 0.04 * S, "#222");
    if (opts.passenger) drawRider(ctx, X, Y, { jacket: "#7a5a8a", pants: "#3b3443", helmet: "#eee", skin: SK[0], x: 0.34, hijab: "#a04a5a", passenger: true });
    drawRider(ctx, X, Y, { jacket, pants: "#2a2d36", helmet: opts.helmet ?? "#d33", skin: SK[1], x: 0.62 });
  } else if (kind === "mpv") {
    fillPoly([0.05, 0.28, 0.0, 0.45, 0.02, 1.05, 0.12, 1.55, 0.3, 1.68, 2.9, 1.7, 3.05, 1.66, 3.6, 1.08, 4.15, 0.96, 4.3, 0.76, 4.3, 0.38, 4.2, 0.28], bodyGradient(ctx, Y(1.7), Y(0.28), color));
    glass(ctx, P([0.2, 1.12, 0.32, 1.56, 2.88, 1.58, 3.47, 1.1]), Y(1.58), Y(1.1));
    for (const px of [1.0, 1.95]) fillPoly([px, 1.1, px + 0.1, 1.1, px + 0.1, 1.58, px, 1.58], color);
    fillPoly([0.0, 0.3, 4.3, 0.3, 4.3, 0.5, 0.0, 0.5], shade(color, -0.45));
    limb(ctx, X(1.95), Y(0.5), X(1.95), Y(1.1), 1.2, "rgba(0,0,0,0.35)");
    limb(ctx, X(3.0), Y(0.5), X(3.05), Y(1.1), 1.2, "rgba(0,0,0,0.35)");
    roundRect(ctx, X(1.68), Y(0.98), 0.18 * S, 0.04 * S, 2, "rgba(0,0,0,0.4)");
    roundRect(ctx, X(2.75), Y(0.98), 0.18 * S, 0.04 * S, 2, "rgba(0,0,0,0.4)");
    fillPoly([4.16, 0.82, 4.3, 0.8, 4.3, 0.94, 4.12, 0.96], "#f5f1df");
    fillPoly([0.0, 0.92, 0.08, 0.92, 0.08, 1.2, 0.02, 1.2], "#b8202a");
    fillPoly([3.38, 1.1, 3.5, 1.12, 3.5, 1.22, 3.4, 1.2], shade(color, -0.4));
    archCut(ctx, X, Y, 0.85, spec.wheelR);
    archCut(ctx, X, Y, 3.45, spec.wheelR);
  } else if (kind === "sedan") {
    fillPoly([0.05, 0.3, 0.0, 0.5, 0.04, 0.86, 0.65, 1.0, 1.3, 1.43, 2.7, 1.46, 3.2, 1.02, 4.25, 0.88, 4.4, 0.66, 4.38, 0.32], bodyGradient(ctx, Y(1.46), Y(0.3), color));
    glass(ctx, P([1.38, 1.02, 1.5, 1.37, 2.66, 1.39, 3.06, 1.02]), Y(1.39), Y(1.02));
    fillPoly([2.08, 1.02, 2.16, 1.02, 2.16, 1.39, 2.08, 1.39], color);
    fillPoly([0.0, 0.32, 4.4, 0.32, 4.4, 0.48, 0.0, 0.48], shade(color, -0.45));
    limb(ctx, X(2.12), Y(0.5), X(2.12), Y(1.0), 1.2, "rgba(0,0,0,0.35)");
    fillPoly([4.24, 0.7, 4.4, 0.68, 4.38, 0.8, 4.2, 0.84], "#f5f1df");
    fillPoly([0.0, 0.76, 0.12, 0.78, 0.1, 0.92, 0.02, 0.9], "#b8202a");
    archCut(ctx, X, Y, 0.9, spec.wheelR);
    archCut(ctx, X, Y, 3.5, spec.wheelR);
  } else if (kind === "angkot") {
    fillPoly([0.0, 0.3, 0.0, 1.85, 0.08, 1.9, 3.68, 1.9, 3.86, 1.76, 3.95, 1.0, 3.95, 0.3], bodyGradient(ctx, Y(1.9), Y(0.3), color));
    glass(ctx, P([0.12, 1.15, 0.12, 1.72, 2.18, 1.72, 2.18, 1.15]), Y(1.72), Y(1.15));
    fillPoly([0.8, 1.15, 0.86, 1.15, 0.86, 1.72, 0.8, 1.72], color);
    fillPoly([1.5, 1.15, 1.56, 1.15, 1.56, 1.72, 1.5, 1.72], color);
    fillPoly([2.3, 0.42, 2.95, 0.42, 2.95, 1.78, 2.3, 1.78], "#1a1f26");
    roundRect(ctx, X(2.38), Y(1.12), 0.5 * S, 0.12 * S, 3, "#3b2f2a");
    circle(ctx, X(2.6), Y(1.35), 0.11 * S, "#2f2a26");
    glass(ctx, P([3.05, 1.12, 3.05, 1.74, 3.66, 1.74, 3.84, 1.12]), Y(1.74), Y(1.12));
    fillPoly([0.0, 0.92, 2.3, 0.92, 2.3, 1.02, 0.0, 1.02], "#f4f4f0");
    fillPoly([2.95, 0.92, 3.95, 0.92, 3.95, 1.02, 2.95, 1.02], "#f4f4f0");
    fillPoly([0.0, 0.3, 3.95, 0.3, 3.95, 0.46, 0.0, 0.46], "#22272e");
    roundRect(ctx, X(3.3), Y(2.08), 0.55 * S, 0.17 * S, 3, "#f4f4f0");
    ctx.fillStyle = "#1f4f9a";
    ctx.font = `bold ${0.14 * S}px Segoe UI, sans-serif`;
    ctx.textAlign = "center";
    label("GL", X(3.575), Y(1.94));
    fillPoly([3.86, 0.66, 3.95, 0.66, 3.95, 0.82, 3.84, 0.82], "#f5f1df");
    fillPoly([0.0, 0.85, 0.07, 0.85, 0.07, 1.08, 0.0, 1.08], "#b8202a");
    archCut(ctx, X, Y, 0.75, spec.wheelR);
    archCut(ctx, X, Y, 3.15, spec.wheelR);
  } else if (kind === "ambulance") {
    fillPoly([0.0, 0.3, 0.0, 2.2, 0.08, 2.25, 3.6, 2.27, 3.86, 2.2, 4.3, 1.46, 4.95, 1.24, 5.1, 0.92, 5.1, 0.32], bodyGradient(ctx, Y(2.27), Y(0.3), "#f4f5f2"));
    glass(ctx, P([3.72, 1.34, 3.72, 2.0, 3.92, 2.0, 4.24, 1.34]), Y(2.0), Y(1.34));
    fillPoly([0.25, 1.6, 1.2, 1.6, 1.2, 2.0, 0.25, 2.0], "rgba(210,226,236,0.9)");
    fillPoly([0.0, 0.95, 5.1, 0.95, 5.1, 1.12, 0.0, 1.12], "#d42a2a");
    fillPoly([0.0, 1.14, 5.1, 1.14, 5.1, 1.2, 0.0, 1.2], "#1f9a63");
    fillPoly([0.0, 0.3, 5.1, 0.3, 5.1, 0.45, 0.0, 0.45], "#2a2d33");
    ctx.fillStyle = "#d42a2a";
    ctx.font = `900 ${0.3 * S}px Segoe UI, Arial, sans-serif`;
    ctx.textAlign = "center";
    label("AMBULANS", X(2.0), Y(1.34));
    ctx.fillStyle = "#1f8a58";
    ctx.font = `bold ${0.14 * S}px Segoe UI, Arial, sans-serif`;
    label("RSI GONDANGLEGI", X(2.0), Y(0.62));
    limb(ctx, X(3.68), Y(0.48), X(3.68), Y(1.98), 1.2, "rgba(0,0,0,0.3)");
    fillPoly([3.25, 2.27, 4.05, 2.27, 4.05, 2.4, 3.25, 2.4], "#2b2e33");
    fillPoly([3.27, 2.29, 3.64, 2.29, 3.64, 2.39, 3.27, 2.39], "#e23a3a");
    fillPoly([3.66, 2.29, 4.03, 2.29, 4.03, 2.39, 3.66, 2.39], "#2f6fe0");
    fillPoly([4.98, 0.86, 5.1, 0.84, 5.1, 0.98, 4.95, 1.0], "#f5f1df");
    fillPoly([0.0, 1.22, 0.08, 1.22, 0.08, 1.5, 0.0, 1.5], "#b8202a");
    archCut(ctx, X, Y, 1.0, spec.wheelR);
    archCut(ctx, X, Y, 4.05, spec.wheelR);
  } else if (kind === "pickup") {
    // muatan tebu khas Gondanglegi
    for (let i = 0; i < 26; i++) {
      const y = 1.08 + (i % 9) * 0.085 + Math.floor(i / 9) * 0.04;
      const x0 = -0.22 + (i % 4) * 0.03;
      const x1 = 2.95 - (i % 3) * 0.05;
      const cane = i % 3 === 0 ? "#7a4a5a" : i % 3 === 1 ? "#8c6a3c" : "#6e5236";
      limb(ctx, X(x0), Y(y), X(x1), Y(y + 0.02), 0.075 * S, cane);
    }
    for (let i = 0; i < 7; i++) {
      ctx.strokeStyle = i % 2 ? "#6f8f3a" : "#89a84a";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(X(-0.2), Y(1.2 + i * 0.09));
      ctx.quadraticCurveTo(X(-0.5), Y(1.3 + i * 0.09), X(-0.22 - (i % 3) * 0.05), Y(0.95 + i * 0.12));
      ctx.stroke();
    }
    fillPoly([0.0, 0.32, 0.0, 1.08, 2.85, 1.08, 2.85, 0.32], bodyGradient(ctx, Y(1.08), Y(0.32), shade(color, -0.1)));
    for (const px of [0.7, 1.4, 2.1]) limb(ctx, X(px), Y(0.36), X(px), Y(1.06), 1.4, "rgba(0,0,0,0.3)");
    fillPoly([2.85, 0.32, 2.85, 1.86, 3.82, 1.86, 4.08, 1.5, 4.2, 1.0, 4.2, 0.32], bodyGradient(ctx, Y(1.86), Y(0.32), color));
    glass(ctx, P([3.0, 1.16, 3.0, 1.74, 3.76, 1.74, 4.02, 1.16]), Y(1.74), Y(1.16));
    fillPoly([0.0, 0.3, 4.2, 0.3, 4.2, 0.45, 0.0, 0.45], "#22272e");
    fillPoly([4.1, 0.72, 4.2, 0.72, 4.2, 0.88, 4.08, 0.88], "#f5f1df");
    fillPoly([0.0, 0.75, 0.07, 0.75, 0.07, 0.95, 0.0, 0.95], "#b8202a");
    archCut(ctx, X, Y, 0.8, spec.wheelR);
    archCut(ctx, X, Y, 3.4, spec.wheelR);
  }
  return { kind, canvas: c, spec, mirrored: Boolean(opts.mirror) };
}

/** Tekstur roda (0: mobil, 1: motor). */
export function buildWheelAtlas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext("2d")!;
  // roda mobil
  circle(ctx, 32, 32, 31, "#18181b");
  circle(ctx, 32, 32, 20, "#b9bfc6");
  circle(ctx, 32, 32, 17, "#5c6168");
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    limb(ctx, 32, 32, 32 + Math.cos(a) * 17, 32 + Math.sin(a) * 17, 5, "#c6ccd2");
  }
  circle(ctx, 32, 32, 5, "#e2e5e8");
  // roda motor
  circle(ctx, 96, 32, 31, "#1a1a1d");
  circle(ctx, 96, 32, 21, "#3a3e44");
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 + 0.3;
    limb(ctx, 96, 32, 96 + Math.cos(a) * 20, 32 + Math.sin(a) * 20, 3.5, "#9aa1a8");
  }
  circle(ctx, 96, 32, 5, "#c9ced3");
  return c;
}
