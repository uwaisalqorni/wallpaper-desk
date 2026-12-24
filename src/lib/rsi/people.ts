// Penggambar pejalan kaki prosedural (Canvas 2D). Satuan gambar: 100 = 1,65 m,
// titik (0, 0) di tanah di antara kedua kaki, y negatif ke atas.
// Hasilnya dijadikan tekstur three.js; pencahayaan diterapkan di shader.
import { ball, ellipse, limb, line, linear, rect, shade, SKIN, type Ctx } from "./draw";

export const FRAME_W = 64;
export const FRAME_H = 128;
/** Urutan frame per orang: samping, depan, belakang. */
export const SIDE_FRAMES = 12;
export const FRONT_FRAMES = 6;
export const FRAMES_PER_LOOK = SIDE_FRAMES + FRONT_FRAMES * 2;
export const GROUND_Y = 120;
/** Tinggi gambar orang dewasa (px) di dalam frame = 1.65 m. */
export const PERSON_PX = 100;
export const PERSON_M = 1.65;
/** Kerapatan piksel atlas terhadap ukuran frame. */
const DENSITY = 1.25;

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

export const LOOKS: PersonLook[] = [
  { skin: SKIN[0], hijab: "#7a2733", top: "#eadbc8", dress: "#3b3f58", bottom: "#3b3f58", shoes: "#2a2222", bag: "#8a5a3c", height: 0.95, build: 1, speed: 1.2, role: "visitor", weight: 3 },
  { skin: SKIN[2], hijab: "#8fa58a", top: "#5b7360", dress: "#5b7360", bottom: "#5b7360", shoes: "#2b2b2b", height: 0.94, build: 1.05, speed: 1.15, role: "visitor", weight: 3 },
  { skin: SKIN[1], hijab: "#1f1f26", top: "#2c2c36", dress: "#2c2c36", bottom: "#2c2c36", shoes: "#1a1a1a", bag: "#f4f4f2", kresek: true, height: 0.96, build: 1.1, speed: 1.15, role: "visitor", weight: 3 },
  { skin: SKIN[4], hijab: "#d8a531", top: "#f4f1ea", dress: "#6b4a3a", bottom: "#6b4a3a", shoes: "#3a2a20", height: 0.93, build: 0.95, speed: 1.25, role: "visitor", weight: 2 },
  { skin: SKIN[1], hair: "#1b1410", top: "#7b4a1e", pattern: "batik", bottom: "#2f2f36", shoes: "#3a2a20", height: 1.03, build: 1.05, speed: 1.3, role: "visitor", weight: 3 },
  { skin: SKIN[3], peci: "#141414", hair: "#1b1410", top: "#f2f2ee", bottom: "#3d3d44", shoes: "#222222", height: 1.02, build: 1.05, speed: 1.25, role: "visitor", weight: 2 },
  { skin: SKIN[0], hair: "#111111", top: "#3c78b5", shortSleeve: true, bottom: "#3b4b66", shoes: "#e9e9e9", height: 1.04, build: 1, speed: 1.35, role: "visitor", weight: 2 },
  { skin: SKIN[4], hijab: "#24324f", top: "#5c86a8", coat: "#f8f8f6", bottom: "#2f3542", shoes: "#1d1d1d", stetho: true, height: 0.95, build: 0.95, speed: 1.35, role: "doctor", weight: 2 },
  { skin: SKIN[2], hair: "#161210", top: "#9cc3d8", coat: "#f8f8f6", bottom: "#3b3f4a", shoes: "#2a1f18", stetho: true, height: 1.04, build: 1, speed: 1.4, role: "doctor", weight: 2 },
  { skin: SKIN[0], hijab: "#f2f4f4", top: "#eef5f3", bottom: "#eef5f3", shoes: "#ffffff", height: 0.94, build: 0.95, speed: 1.35, role: "nurse", weight: 2 },
  { skin: SKIN[1], hijab: "#246f6c", top: "#3aa39a", bottom: "#3aa39a", shoes: "#f0f0f0", height: 0.95, build: 1, speed: 1.35, role: "nurse", weight: 2 },
  { skin: SKIN[3], peci: "#1c1c1c", hair: "#cfcfcf", top: "#8a7f6a", bottom: "#4b3f35", shoes: "#2a2a2a", cane: true, height: 0.97, build: 1, speed: 0.8, role: "elder", hunch: 0.14, weight: 2 },
  { skin: SKIN[5], hijab: "#efe5d6", top: "#6c5a73", dress: "#3b3443", bottom: "#3b3443", shoes: "#2a2a2a", height: 0.9, build: 1.1, speed: 0.85, role: "elder", hunch: 0.08, weight: 2 },
  { skin: SKIN[2], hair: "#111111", top: "#e3483b", shortSleeve: true, bottom: "#2f3c58", shorts: true, shoes: "#f2f2f2", height: 0.68, build: 0.85, speed: 1.3, role: "child", weight: 1 },
  { skin: SKIN[4], hair: "#1c1410", top: "#f0a9b5", bottom: "#3b4b66", shoes: "#f7f7f7", bag: "#c9a27a", height: 0.95, build: 0.92, speed: 1.3, role: "visitor", weight: 1 },
  { skin: SKIN[1], hair: "#15110f", top: "#2f7f86", shortSleeve: true, bottom: "#2f7f86", shoes: "#ececec", height: 1.03, build: 1.02, speed: 1.4, role: "nurse", weight: 2 },
  { skin: SKIN[2], hijab: "#3b6f9c", top: "#f3f5f5", bottom: "#f3f5f5", shoes: "#fafafa", height: 0.95, build: 1, speed: 1.35, role: "nurse", weight: 2 },
  { skin: SKIN[0], hijab: "#b98a8f", top: "#d9c9c0", dress: "#8a5f68", bottom: "#8a5f68", shoes: "#3a2a2a", bag: "#5a4a48", height: 0.95, build: 1, speed: 1.2, role: "visitor", weight: 2 },
  { skin: SKIN[1], hair: "#121212", top: "#f07a22", bottom: "#22324c", shoes: "#151515", height: 1.03, build: 1.05, speed: 1.55, role: "medic", weight: 0 },
  { skin: SKIN[0], cap: "#1f2a44", hair: "#121212", top: "#f5f5f2", bottom: "#1f2a44", shoes: "#111111", height: 1.04, build: 1.1, speed: 1.1, role: "guard", weight: 0 },
];

export const GUARD_LOOK = LOOKS.length - 1;
export const MEDIC_LOOK = LOOKS.length - 2;

type Pt = [number, number];

/** Bayangan kontak lembut di bawah kaki, digambar di belakang orangnya. */
function footShadow(ctx: Ctx, cx: number, rx: number) {
  ctx.save();
  ctx.globalCompositeOperation = "destination-over";
  ctx.translate(cx, -0.6);
  ctx.scale(rx, 3.6);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, "rgba(0,0,0,0.55)");
  g.addColorStop(0.45, "rgba(0,0,0,0.32)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ellipse(ctx, 0, 0, 1, 1, g);
  ctx.restore();
}

/** Cahaya langit dari atas: kepala & bahu terang, kaki sedikit teduh. */
function skylight(ctx: Ctx, x0: number, w: number) {
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = linear(ctx, 0, -104, 0, 0, [
    [0, "rgba(255,255,255,0.10)"],
    [0.3, "rgba(255,255,255,0.02)"],
    [0.55, "rgba(0,0,0,0.03)"],
    [1, "rgba(0,0,0,0.24)"],
  ]);
  ctx.fillRect(x0, -125, w, 135);
  ctx.restore();
}

function curve(ctx: Ctx, fill: string | CanvasGradient, d: string) {
  ctx.fillStyle = fill;
  ctx.fill(new Path2D(d));
}

function fold(ctx: Ctx, c: string, d: string, w = 0.9, a = 0.45) {
  ctx.save();
  ctx.globalAlpha = a;
  ctx.strokeStyle = shade(c, -0.45);
  ctx.lineWidth = w;
  ctx.lineCap = "round";
  ctx.stroke(new Path2D(d));
  ctx.restore();
}

// ------------------------------------------------------------ tampak samping
interface LegPose {
  hip: Pt;
  knee: Pt;
  ankle: Pt;
  footAng: number;
}

function legPose(hipX: number, hipY: number, a: number, flex: number): LegPose {
  const knee: Pt = [hipX + Math.sin(a) * 23.5, hipY + Math.cos(a) * 23.5];
  const s = a - flex;
  const ankle: Pt = [knee[0] + Math.sin(s) * 22.5, knee[1] + Math.cos(s) * 22.5];
  // tumit terangkat saat kaki di belakang, ujung kaki naik saat mendarat
  return { hip: [hipX, hipY], knee, ankle, footAng: s < 0 ? -s * 0.75 : -s * 0.45 };
}

function drawShoe(ctx: Ctx, L: LegPose, c: string) {
  ctx.save();
  ctx.translate(L.ankle[0], L.ankle[1]);
  ctx.rotate(L.footAng);
  curve(ctx, linear(ctx, 0, -2, 0, 4, [[0, shade(c, 0.12)], [0.6, c], [1, shade(c, -0.5)]]), "M-2.8 -1.6C-3.6 1 -3.4 3.4 -2.6 3.6L8 3.6C9 3.4 8.8 2 7.4 1.4L3 -.4L2.4 -1.8Z");
  ctx.restore();
}

function drawLeg(ctx: Ctx, L: LegPose, look: PersonLook, far: boolean) {
  const k = far ? -0.3 : 0;
  const b = look.build;
  const pants = shade(look.bottom, k);
  drawShoe(ctx, L, shade(look.shoes, k));
  if (look.dress) {
    limb(ctx, L.knee[0], L.knee[1], L.ankle[0], L.ankle[1], 6 * b, 4.4 * b, shade(look.bottom, k - 0.25));
    return;
  }
  limb(ctx, L.knee[0], L.knee[1], L.ankle[0], L.ankle[1] - 0.6, (look.shorts ? 5.2 : 7) * b, (look.shorts ? 3.8 : 5.8) * b, look.shorts ? shade(look.skin, k) : pants);
  limb(ctx, L.hip[0], L.hip[1], L.knee[0], L.knee[1], 9.6 * b, 7.2 * b, pants);
}

function drawArm(ctx: Ctx, sx: number, sy: number, a: number, flex: number, look: PersonLook, far: boolean): Pt {
  const k = far ? -0.3 : 0;
  const b = look.build;
  const sleeve = shade(look.coat ?? look.top, k);
  const ex = sx + Math.sin(a) * 15;
  const ey = sy + Math.cos(a) * 15;
  const hx = ex + Math.sin(a + flex) * 13;
  const hy = ey + Math.cos(a + flex) * 13;
  const bare = look.shortSleeve && !look.coat;
  ball(ctx, hx + Math.sin(a + flex) * 1.6, hy + Math.cos(a + flex) * 1.6, 1.9, 2.7, shade(look.skin, k), 0.3, -0.3, -(a + flex));
  limb(ctx, ex, ey, hx, hy, (bare ? 4.1 : 5) * b, (bare ? 3.1 : 4.2) * b, bare ? shade(look.skin, k) : sleeve);
  limb(ctx, sx, sy, ex, ey, 6.2 * b, (bare ? 5.6 : 5) * b, sleeve);
  return [hx, hy];
}

function drawHeadSide(ctx: Ctx, x: number, y: number, look: PersonLook) {
  const s = look.role === "child" ? 1.16 : 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  const skin = look.skin;
  if (!look.hijab) limb(ctx, -0.8, 3, -1.8, 11, 5, 5.6, shade(skin, -0.16));
  // wajah menghadap kanan: dahi, hidung, dagu
  curve(
    ctx,
    linear(ctx, 7, -3, -6, 4, [[0, shade(skin, 0.12)], [0.45, skin], [1, shade(skin, -0.34)]]),
    "M-5.6 -3C-5.2 -7.6 3.6 -8.4 5.3 -3.6L5.6 -1.5L6.9 .9C7 1.5 6.3 1.7 6 1.8L5.9 3.2C5.9 5.6 4.6 7 2.4 7C-1.6 6.8 -5.2 3.4 -5.6 -3Z",
  );
  // cekungan mata & mulut, cukup isyarat pada jarak ini
  ellipse(ctx, 4.2, -1.2, 1.2, 0.8, "rgba(40,20,12,0.5)");
  line(ctx, 4.7, 3.5, 5.6, 3.4, 0.6, "rgba(110,40,30,0.45)");
  if (look.hijab) {
    const c = look.hijab;
    curve(
      ctx,
      linear(ctx, 8, -4, -10, 6, [[0, shade(c, 0.16)], [0.4, c], [1, shade(c, -0.36)]]),
      "M4.7 -5.6C2.6 -9.8 -5.8 -10 -7.7 -3.8C-9 1 -8.6 6 -10.2 13.5C-9 20 7.4 21.5 9.2 15.6C8.6 11.6 6.4 9 5 7C2.8 7.4 1.2 4.6 1.6 .4C1.8 -2.6 3 -4.4 4.7 -5.6Z",
    );
    fold(ctx, c, "M-1 7C0 11 3 14.5 7 16.4M-4.6 6C-5 11 -3 15.5 1 18.6M-3.6 -6.4C-6 -3 -6.2 1 -5.6 4");
    ctx.restore();
    return;
  }
  if (look.hair) {
    const c = look.hair;
    curve(ctx, linear(ctx, 3, -8, -6, 4, [[0, shade(c, 0.18)], [1, shade(c, -0.2)]]), "M5.2 -4C5.4 -8.6 -1 -9.8 -4.6 -7.4C-7.6 -5 -7.2 -.4 -5.8 3.4L-4 3.2L-3 -.8L-1.8 -.8L-1.4 -3.8C1 -3.4 3.2 -4 5.2 -4Z");
  }
  ball(ctx, -2.1, 0.7, 1.15, 1.7, shade(skin, -0.08), 0.2, -0.2);
  if (look.peci) {
    const c = look.peci;
    curve(ctx, linear(ctx, 5, 0, -7, 0, [[0, shade(c, 0.22)], [1, c]]), "M-6.8 -3.4L-6 -10C-3 -10.8 3.4 -10.8 5.4 -9.8L5.8 -4.2C2 -3 -3.6 -2.6 -6.8 -3.4Z");
  }
  if (look.cap) {
    const c = look.cap;
    curve(ctx, linear(ctx, 2, -11, -4, -3, [[0, shade(c, 0.28)], [1, shade(c, -0.2)]]), "M-6.8 -3C-7.6 -8.6 -4 -10.6 0 -10.8C4.4 -10.8 6.4 -8.6 6 -4.4Z");
    curve(ctx, shade(c, -0.5), "M5 -5C8 -5 10.4 -3.8 11 -2.6C8.6 -3 6.6 -3.2 4.6 -3.2Z");
    rect(ctx, 3.4, -8, 1.8, 2, 0.5, "#d9b04a");
  }
  ctx.restore();
}

function batik(ctx: Ctx, x0: number, x1: number, y0: number, y1: number) {
  ctx.save();
  ctx.globalAlpha = 0.55;
  for (let y = y0, r = 0; y < y1; y += 3, r++) {
    for (let x = x0 + (r % 2) * 1.6; x < x1; x += 3.2) {
      ellipse(ctx, x, y, 0.95, 0.6, r % 3 === 0 ? "#e3bd74" : "#3a1f0c", (r % 2 ? 1 : -1) * 0.7);
    }
  }
  ctx.restore();
}

function drawTorsoSide(ctx: Ctx, sx: number, sy: number, hx: number, hy: number, look: PersonLook) {
  const b = look.build;
  const c = look.top;
  const hem = look.dress || look.hijab ? 9 : 5; // tunik perempuan jatuh lebih panjang
  const back = sx - 6.6 * b;
  const front = sx + 6.6 * b;
  const tone = (col: string) => linear(ctx, front + 1, 0, back - 1, 0, [[0, shade(col, 0.1)], [0.42, col], [1, shade(col, -0.38)]]);
  const torso = `M${sx - 4 * b} ${sy - 2.4}C${back - 1.6} ${sy + 2} ${back - 0.6} ${sy + 13} ${hx - 6 * b} ${hy - 6}L${hx - 6.9 * b} ${hy + hem}L${hx + 6.7 * b} ${hy + hem}L${hx + 5.9 * b} ${hy - 7}C${front + 0.8} ${sy + 15} ${front + 1.6} ${sy + 6} ${sx + 3.2 * b} ${sy - 2}Z`;
  const p = new Path2D(torso);
  ctx.fillStyle = tone(c);
  ctx.fill(p);
  if (look.pattern === "batik") {
    ctx.save();
    ctx.clip(p);
    batik(ctx, back - 2, front + 3, sy - 1, hy + hem);
    ctx.restore();
  }
  fold(ctx, c, `M${hx + 5 * b} ${hy - 6}C${hx + 1} ${hy - 4} ${hx - 2} ${hy - 5} ${hx - 5 * b} ${hy - 8}M${hx + 5.6 * b} ${hy}C${hx + 2} ${hy + 1.5} ${hx} ${hy + 1} ${hx - 3} ${hy - 1}`);
  if (look.role === "guard") {
    rect(ctx, hx - 6.6 * b, hy - 1.5, 13 * b, 3, 0.6, "#141416");
    rect(ctx, hx + 3.6 * b, hy - 1.4, 2, 2.8, 0.4, "#c9ced2");
    rect(ctx, sx + 2.6 * b, sy + 6, 2.2, 2.8, 0.5, "#d9b04a");
  }
  if (look.role === "medic") {
    rect(ctx, sx - 7 * b, sy + 13, 14 * b, 2.6, 0.3, "#eef0ea");
    rect(ctx, sx - 7 * b, sy + 13.9, 14 * b, 0.8, 0, "#a9b7bd");
  }
  if (look.coat) {
    const w = look.coat;
    curve(
      ctx,
      linear(ctx, front, 0, back - 1, 0, [[0, w], [0.4, shade(w, -0.05)], [1, shade(w, -0.33)]]),
      `M${sx - 4.2 * b} ${sy - 2.8}C${back - 2.6} ${sy + 3} ${back - 1.6} ${sy + 14} ${hx - 6.8 * b} ${hy - 4}L${hx - 8.6 * b} ${hy + 20}L${hx + 6.2 * b} ${hy + 20.6}L${hx + 5 * b} ${hy - 6}C${sx + 6 * b} ${sy + 12} ${sx + 5.4 * b} ${sy + 5} ${sx + 2 * b} ${sy - 2.4}Z`,
    );
    fold(ctx, w, `M${hx - 2} ${hy + 1}L${hx - 3.4} ${hy + 18}M${hx + 3} ${hy + 2}L${hx + 3.4} ${hy + 19}M${hx + 0.4} ${hy - 1}L${hx + 4.4} ${hy - 1.6}`, 0.8, 0.35);
    if (look.stetho) {
      ctx.strokeStyle = "#2a2f38";
      ctx.lineWidth = 1;
      ctx.stroke(new Path2D(`M${sx} ${sy - 1.5}C${sx + 7 * b} ${sy + 2} ${sx + 6.6 * b} ${sy + 9} ${sx + 5.4 * b} ${sy + 13}`));
      ellipse(ctx, sx + 5.4 * b, sy + 13.6, 1.3, 1.3, "#aeb6bd");
    }
  }
}

function drawDressSide(ctx: Ctx, look: PersonLook, hx: number, hy: number, legN: LegPose, legF: LegPose) {
  const c = look.dress!;
  const b = look.build;
  const xs = [legN.ankle[0], legF.ankle[0]];
  const l = Math.min(...xs) - 4.6;
  const hem = Math.max(legN.ankle[1], legF.ankle[1]) - 1.6;
  const kr = Math.max(legN.knee[0], legF.knee[0]) + 5;
  const r = Math.max(Math.max(...xs) + 5.4, kr + 0.5);
  curve(
    ctx,
    linear(ctx, r, 0, l, 0, [[0, shade(c, 0.12)], [0.35, c], [0.7, shade(c, -0.14)], [1, shade(c, -0.4)]]),
    `M${hx - 6.6 * b} ${hy - 2}C${hx - 8.4 * b} ${hy + 14} ${l + 1} ${hem - 14} ${l} ${hem - 0.6}C${l + (r - l) * 0.3} ${hem + 1.4} ${l + (r - l) * 0.7} ${hem - 1.2} ${r} ${hem}C${r - 0.6} ${hem - 14} ${kr} ${hy + 20} ${hx + 6.4 * b} ${hy - 2}Z`,
  );
  const m = (l + r) / 2;
  fold(ctx, c, `M${hx + 2} ${hy + 8}C${hx + 3} ${hy + 22} ${m + 3} ${hem - 12} ${m + 3.4} ${hem - 1}M${hx - 2} ${hy + 10}C${hx - 3} ${hy + 24} ${l + 5} ${hem - 12} ${l + 4.6} ${hem - 1}M${kr - 2} ${hy + 22}L${r - 3} ${hem - 2}`, 1.1);
}

function drawBag(ctx: Ctx, look: PersonLook, x: number, y: number) {
  if (look.kresek) {
    curve(ctx, linear(ctx, x + 5, y, x - 5, y + 12, [[0, "#f4f4ef"], [1, "#a9aba8"]]), `M${x - 1} ${y}C${x - 6} ${y + 4} ${x - 6} ${y + 12} ${x - 2} ${y + 13}C${x + 4} ${y + 13.6} ${x + 6} ${y + 9} ${x + 1} ${y}Z`);
    return;
  }
  const c = look.bag!;
  ctx.strokeStyle = shade(c, -0.4);
  ctx.lineWidth = 1;
  ctx.stroke(new Path2D(`M${x - 3} ${y + 4}C${x - 2} ${y - 2} ${x + 2} ${y - 2} ${x + 3} ${y + 4}`));
  rect(ctx, x - 5, y + 3, 10, 7.6, 1.6, linear(ctx, x + 4, y + 2, x - 5, y + 11, [[0, shade(c, 0.18)], [1, shade(c, -0.4)]]));
}

export function drawPersonSide(ctx: Ctx, look: PersonLook, phase: number, opts: { noArms?: boolean } = {}) {
  const t = phase * Math.PI * 2;
  const amp = look.role === "elder" ? 0.27 : look.dress ? 0.33 : look.role === "child" ? 0.46 : 0.42;
  const aN = amp * Math.sin(t) + 0.03;
  const aF = -amp * Math.sin(t) + 0.03;
  const fN = 0.1 + 0.85 * Math.pow(Math.max(0, Math.cos(t)), 2);
  const fF = 0.1 + 0.85 * Math.pow(Math.max(0, -Math.cos(t)), 2);
  let legN = legPose(0, -50, aN, fN);
  let legF = legPose(0, -50, aF, fF);
  const dy = -3.6 - Math.max(legN.ankle[1], legF.ankle[1]);
  const down = (L: LegPose): LegPose => ({
    ...L,
    hip: [L.hip[0], L.hip[1] + dy],
    knee: [L.knee[0], L.knee[1] + dy],
    ankle: [L.ankle[0], L.ankle[1] + dy],
  });
  legN = down(legN);
  legF = down(legF);
  const hx = 0;
  const hy = -50 + dy;
  const lean = (look.hunch ?? 0) + 0.035;
  const sx = hx + Math.sin(lean) * 30;
  const sy = hy - 30 * Math.cos(lean);
  const armAmp = look.role === "elder" ? 0.2 : 0.38;
  const armN = -armAmp * Math.sin(t);
  const armF = armAmp * Math.sin(t) * (look.bag ? 0.3 : 1);

  if (!opts.noArms) {
    const h = drawArm(ctx, sx, sy + 2, armF, 0.22 + Math.max(0, armF), look, true);
    if (look.bag) drawBag(ctx, look, h[0], h[1] + 1);
  }
  drawLeg(ctx, legF, look, true);
  drawLeg(ctx, legN, look, false);
  if (look.dress) drawDressSide(ctx, look, hx, hy, legN, legF);
  drawTorsoSide(ctx, sx, sy, hx, hy, look);
  drawHeadSide(ctx, sx + 1.6 + lean * 14, sy - 11.6 + lean * 8, look);
  if (opts.noArms) return;
  const hand = drawArm(ctx, sx - 0.4, sy + 2, look.cane ? 0.5 + armN * 0.3 : armN, 0.22 + Math.max(0, armN) * 0.8, look, false);
  if (look.cane) {
    line(ctx, hand[0] + 1, hand[1], hand[0] + 5 + Math.sin(t) * 3, -1, 1.6, "#4a3220");
    line(ctx, hand[0] - 1.6, hand[1] - 0.6, hand[0] + 2.6, hand[1] - 0.6, 2, "#5b3f29");
  }
}

// ------------------------------------------------------------ tampak depan / belakang
export function drawPersonFront(ctx: Ctx, look: PersonLook, phase: number, back: boolean, still = false) {
  const t = phase * Math.PI * 2;
  const b = look.build;
  const lift = still ? [0, 0] : [Math.max(0, Math.sin(t)) * 5, Math.max(0, -Math.sin(t)) * 5];
  const hy = -49.5 - (still ? 0 : Math.abs(Math.cos(t)) * 1.2);
  const sy = hy - 30;
  const sway = still ? 0 : Math.sin(t) * 0.5;
  // cahaya dari kiri-atas
  const tone = (c: string, w: number) => linear(ctx, -w, 0, w, 0, [[0, shade(c, -0.06)], [0.32, shade(c, 0.1)], [0.6, c], [1, shade(c, -0.34)]]);

  for (const side of [-1, 1]) {
    const up = lift[side < 0 ? 0 : 1];
    const ax = side * 4.4 * b;
    const ay = -3.8 - up;
    const k = up > 1.5 ? -0.16 : 0; // kaki yang terangkat berada di belakang
    curve(ctx, linear(ctx, 0, ay - 2, 0, ay + 4, [[0, shade(look.shoes, k)], [1, shade(look.shoes, -0.5)]]), `M${ax - 2.8} ${ay - 2}C${ax - 4} ${ay + 2} ${ax - 3.6} ${ay + 3.6} ${ax} ${ay + 3.8}C${ax + 3.6} ${ay + 3.6} ${ax + 4} ${ay + 2} ${ax + 2.8} ${ay - 2}Z`);
    if (look.dress) continue;
    const c = shade(look.bottom, k);
    if (look.shorts) {
      limb(ctx, ax, hy + 18, ax, ay - 1, 5.6 * b, 4 * b, shade(look.skin, k));
      limb(ctx, side * 3.8 * b, hy, ax, hy + 20, 9 * b, 9 * b, c);
    } else {
      limb(ctx, side * 3.8 * b, hy, ax, (hy + ay) / 2, 9.2 * b, 7.6 * b, c);
      limb(ctx, ax, (hy + ay) / 2, ax, ay - 1.4, 7.6 * b, 6.2 * b, c);
    }
  }
  if (look.dress) {
    const c = look.dress;
    const hem = -5;
    curve(ctx, tone(c, 11 * b), `M${-7 * b} ${hy - 2}C${-9 * b} ${hy + 18} ${-10.4 * b + sway} ${hem - 14} ${-10.8 * b + sway} ${hem}C${-4 * b} ${hem + 2} ${4 * b} ${hem + 2} ${10.8 * b + sway} ${hem}C${10.4 * b + sway} ${hem - 14} ${9 * b} ${hy + 18} ${7 * b} ${hy - 2}Z`);
    fold(ctx, c, `M${-3 * b} ${hy + 12}L${-5 * b + sway} ${hem - 1}M${2 * b} ${hy + 10}L${3 * b + sway * 2} ${hem - 1}M${6 * b} ${hy + 16}L${7.6 * b + sway} ${hem - 2}`, 1.1);
  }
  const sleeve = look.coat ?? look.top;
  const bare = look.shortSleeve && !look.coat;
  for (const side of [-1, 1]) {
    const sw = still ? 0 : Math.sin(t) * side * 1.8;
    const ax = side * 8.4 * b;
    const ex = side * 10.6 * b;
    const wx = side * 10.4 * b;
    const wy = hy + 1 + sw;
    const k = side > 0 ? -0.1 : 0;
    ball(ctx, wx, wy + 2, 2, 2.8, shade(look.skin, k), -0.3, -0.3);
    limb(ctx, ex, sy + 16, wx, wy, (bare ? 4.2 : 5) * b, (bare ? 3.2 : 4.2) * b, shade(bare ? look.skin : sleeve, k));
    limb(ctx, ax, sy + 2.4, ex, sy + 16, 6.4 * b, (bare ? 6 : 5) * b, shade(sleeve, k));
    if (look.bag && side === 1) drawBag(ctx, look, wx, wy + 3);
  }
  const c = look.top;
  const hem = look.dress || look.hijab ? 9 : 5;
  const torso = new Path2D(`M${-3.4 * b} ${sy - 2.6}C${-7 * b} ${sy - 1.8} ${-9.8 * b} ${sy - 0.6} ${-9.6 * b} ${sy + 4}L${-7.6 * b} ${hy - 8}L${-8.4 * b} ${hy + hem}L${8.4 * b} ${hy + hem}L${7.6 * b} ${hy - 8}L${9.6 * b} ${sy + 4}C${9.8 * b} ${sy - 0.6} ${7 * b} ${sy - 1.8} ${3.4 * b} ${sy - 2.6}Z`);
  ctx.fillStyle = tone(c, 9.4 * b);
  ctx.fill(torso);
  if (look.pattern === "batik") {
    ctx.save();
    ctx.clip(torso);
    batik(ctx, -10 * b, 10 * b, sy - 1, hy + hem);
    ctx.restore();
  }
  fold(ctx, c, `M${-6.6 * b} ${hy - 5}C-3 ${hy - 2} 1 ${hy - 2} 4 ${hy - 4}M${7 * b} ${hy + 1}C4 ${hy + 2} 1 ${hy + 2} -2 ${hy}`);
  if (!back && !look.hijab) fold(ctx, c, `M0 ${sy + 1}L0 ${hy + hem - 1}`, 0.8, 0.35);
  if (look.role === "guard") {
    rect(ctx, -8 * b, hy - 1.5, 16 * b, 3, 0.6, "#141416");
    if (!back) {
      rect(ctx, -1.5, hy - 1.7, 3, 3.2, 0.5, "#c9ced2");
      rect(ctx, -6, sy + 6, 3, 3.6, 0.6, "#d9b04a");
      rect(ctx, 3, sy + 6.6, 4, 1.6, 0.2, "#1f2a44");
      line(ctx, -8 * b, sy + 0.6, -5 * b, sy - 0.8, 1.6, "#1f2a44");
      line(ctx, 8 * b, sy + 0.6, 5 * b, sy - 0.8, 1.6, "#1f2a44");
    }
  }
  if (look.role === "medic") {
    rect(ctx, -8.8 * b, sy + 13, 17.6 * b, 2.6, 0.3, "#eef0ea");
    rect(ctx, -8.8 * b, sy + 13.9, 17.6 * b, 0.8, 0, "#a9b7bd");
  }
  if (look.coat) {
    const w = look.coat;
    const half = (s: number) =>
      curve(ctx, tone(w, 10 * b), `M${s * 3 * b} ${sy - 2.8}C${s * 7.4 * b} ${sy - 2} ${s * 10.4 * b} ${sy - 1} ${s * 10 * b} ${sy + 4}L${s * 8.2 * b} ${hy - 6}L${s * 9.8 * b} ${hy + 20}L${s * (back ? -0.2 : 0.8) * b} ${hy + 20}L${s * (back ? -0.2 : 0.8) * b} ${sy + (back ? -2 : 12)}Z`);
    half(-1);
    half(1);
    fold(ctx, w, back ? `M0 ${hy}L0 ${hy + 19}` : `M${-3 * b} ${sy - 1}L-.8 ${sy + 11}M${3 * b} ${sy - 1}L.8 ${sy + 11}M${3 * b} ${hy + 2}L${7 * b} ${hy + 2}M${-3 * b} ${hy + 2}L${-7 * b} ${hy + 2}`, 0.8, 0.4);
    if (look.stetho && !back) {
      ctx.strokeStyle = "#2a2f38";
      ctx.lineWidth = 1;
      ctx.stroke(new Path2D(`M-3 ${sy - 1}C-5 ${sy + 9} -2 ${sy + 13} 0 ${sy + 13}C2 ${sy + 13} 5 ${sy + 9} 3 ${sy - 1}`));
      ellipse(ctx, 0.4, sy + 15, 1.3, 1.3, "#aeb6bd");
    }
  }
  ctx.save();
  ctx.translate(sway * 0.4, sy - 11.8);
  const s = look.role === "child" ? 1.16 : 1;
  ctx.scale(s, s);
  const skin = look.skin;
  if (!look.hijab) limb(ctx, 0, 4, 0, 11, 5.6, 6.4, shade(skin, -0.18));
  if (!back) {
    curve(ctx, linear(ctx, -5, 0, 5.4, 0, [[0, shade(skin, 0.02)], [0.35, shade(skin, 0.13)], [0.65, skin], [1, shade(skin, -0.3)]]), "M-5.2 -2.4C-5.2 -8.4 5.2 -8.4 5.2 -2.4C5.2 2.4 3 7 0 7.2C-3 7 -5.2 2.4 -5.2 -2.4Z");
    ellipse(ctx, -2.1, -0.8, 1.1, 0.7, "rgba(40,20,12,0.5)");
    ellipse(ctx, 2.1, -0.8, 1.1, 0.7, "rgba(40,20,12,0.5)");
    ellipse(ctx, 0.5, 1.7, 0.8, 0.5, "rgba(80,40,25,0.3)");
    line(ctx, -1.2, 3.9, 1.2, 3.9, 0.6, "rgba(110,40,30,0.45)");
  }
  if (look.hijab) {
    const h = look.hijab;
    const outer = "M0 -9.4C-6.4 -9.4 -7.6 -4 -7.4 1C-7.4 6 -9.4 10 -10 15C-6 21.6 6 21.6 10 15C9.4 10 7.4 6 7.4 1C7.6 -4 6.4 -9.4 0 -9.4Z";
    const face = "M0 -5.4C-3.4 -5.4 -4.6 -2.8 -4.4 .2C-4.2 4 -2.4 6.6 0 6.6C2.4 6.6 4.2 4 4.4 .2C4.6 -2.8 3.4 -5.4 0 -5.4Z";
    ctx.fillStyle = tone(h, 9.4);
    ctx.fill(new Path2D(back ? outer : outer + face), "evenodd");
    fold(ctx, h, back ? "M-3 -4C-4 4 -4 12 -5 17M3 -4C4 4 4 12 5 17" : "M-4 6C-2 10 3 13 7.6 15.6M4.4 5C3 9 -2 14 -7 16.4M-1 11C1 14 2 17 2 19");
    ctx.restore();
    return;
  }
  if (look.hair) {
    const h = look.hair;
    const g = linear(ctx, -5, -8, 5, 2, [[0, shade(h, 0.2)], [1, shade(h, -0.2)]]);
    curve(ctx, g, back ? "M0 -9C-6.6 -9 -6.8 -2 -5.6 3C-4 5.6 4 5.6 5.6 3C6.8 -2 6.6 -9 0 -9Z" : "M-5.6 -.6C-6.6 -7.4 -3 -9 0 -9C3 -9 6.6 -7.4 5.6 -.6L4.8 -3.6C2.4 -5 -1.6 -4.8 -4.6 -4Z");
  }
  if (look.peci) curve(ctx, tone(look.peci, 6), "M-6 -4L-5.4 -10.2C-2 -11 2 -11 5.4 -10.2L6 -4C2 -3 -2 -3 -6 -4Z");
  if (look.cap) {
    curve(ctx, tone(look.cap, 7), "M-6 -4.4C-7.8 -8.4 -5 -10.8 0 -10.8C5 -10.8 7.8 -8.4 6 -4.4Z");
    if (!back) {
      curve(ctx, shade(look.cap, -0.5), "M-5.6 -4.6C-3 -5.6 3 -5.6 5.6 -4.6C5.4 -2.6 3 -3 0 -3C-3 -3 -5.4 -2.6 -5.6 -4.6Z");
      rect(ctx, -1.1, -8.6, 2.2, 2.4, 0.6, "#d9b04a");
    }
  }
  ctx.restore();
}

/** Atlas semua tampilan orang: baris = LOOK, kolom = frame. */
export function buildPersonAtlas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = FRAME_W * FRAMES_PER_LOOK * DENSITY;
  c.height = FRAME_H * LOOKS.length * DENSITY;
  const ctx = c.getContext("2d")!;
  ctx.scale(DENSITY, DENSITY);
  LOOKS.forEach((look, row) => {
    for (let f = 0; f < FRAMES_PER_LOOK; f++) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(f * FRAME_W, row * FRAME_H, FRAME_W, FRAME_H);
      ctx.clip();
      ctx.translate(f * FRAME_W + FRAME_W / 2, row * FRAME_H + GROUND_Y);
      ctx.scale(look.height, look.height);
      const front = f - SIDE_FRAMES;
      // Satpam lebih sering berdiri: frame depannya tanpa langkah
      if (front < 0) drawPersonSide(ctx, look, f / SIDE_FRAMES);
      else drawPersonFront(ctx, look, (front % FRONT_FRAMES) / FRONT_FRAMES, front >= FRONT_FRAMES, look.role === "guard");
      skylight(ctx, -50, 100);
      footShadow(ctx, front < 0 ? 1.5 : 0, front < 0 ? 17 : 14);
      ctx.restore();
    }
  });
  return c;
}

// ------------------------------------------------------------ kursi roda
export const WC_W = 128;
export const WC_FRAMES = 12;
/** Posisi pendorong (px frame) dari tepi kiri. */
export const WC_ORIGIN = 36;

export function buildWheelchairAtlas(): HTMLCanvasElement {
  const variants: Array<{ pusher: PersonLook; patient: { skin: string; hijab?: string; peci?: string; gown: string } }> = [
    { pusher: LOOKS[9], patient: { skin: SKIN[3], peci: "#1c1c1c", gown: "#9fc4dc" } },
    { pusher: LOOKS[4], patient: { skin: SKIN[0], hijab: "#5d3b56", gown: "#9fc4dc" } },
    { pusher: LOOKS[MEDIC_LOOK], patient: { skin: SKIN[2], hijab: "#2c4a6e", gown: "#b8d3c4" } },
  ];
  const c = document.createElement("canvas");
  c.width = WC_W * WC_FRAMES * DENSITY;
  c.height = FRAME_H * variants.length * DENSITY;
  const ctx = c.getContext("2d")!;
  ctx.scale(DENSITY, DENSITY);
  variants.forEach((v, row) => {
    const look = { ...v.pusher, bag: undefined, cane: false };
    const sleeve = look.coat ?? look.top;
    for (let f = 0; f < WC_FRAMES; f++) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(f * WC_W, row * FRAME_H, WC_W, FRAME_H);
      ctx.clip();
      ctx.translate(f * WC_W + WC_ORIGIN, row * FRAME_H + GROUND_Y);
      ctx.scale(look.height, look.height);
      const steel = "#9aa3aa";
      // lengan jauh pendorong + rangka
      limb(ctx, 2, -76, 15, -66, 6, 5, shade(sleeve, -0.3));
      limb(ctx, 15, -66, 27, -60, 5, 4, shade(sleeve, -0.3));
      limb(ctx, 30, -60, 35, -34, 2.2, 2.2, steel);
      limb(ctx, 35, -34, 61, -34, 2.6, 2.6, steel);
      limb(ctx, 61, -34, 67, -8, 2, 2, steel);
      limb(ctx, 67, -7, 75, -7, 2.2, 2.2, steel);
      rect(ctx, 33, -39, 29, 5, 2, linear(ctx, 0, -39, 0, -34, [[0, "#3d4d6b"], [1, "#1a2336"]]));
      rect(ctx, 31, -62, 4.6, 25, 2, "#25324b");
      limb(ctx, 25, -61, 33, -61, 3, 3, "#26282b");
      // pasien duduk, berselimut
      const p = v.patient;
      const g = p.gown;
      limb(ctx, 60, -41, 65, -12, 8, 6, shade(g, -0.12));
      limb(ctx, 40, -41, 60, -42, 11, 9, g);
      curve(ctx, linear(ctx, 70, -9, 70, -13, [[0, "#1b1c1e"], [1, "#4a4d52"]]), "M61 -13L69 -13C73 -12 74 -10 73 -8.6L61 -8.6Z");
      curve(ctx, linear(ctx, 50, 0, 34, 0, [[0, shade(g, 0.12)], [0.5, g], [1, shade(g, -0.32)]]), "M38 -69C34 -66 34 -48 35 -38L49 -38C52 -48 52 -62 47 -69Z");
      curve(ctx, linear(ctx, 0, -48, 0, -14, [[0, "#ece5d6"], [0.4, "#cfc6b4"], [1, "#8f8778"]]), "M40 -46C48 -48 58 -48 64 -46L68 -20C64 -17 60 -18 58 -20L56 -38L40 -37Z");
      limb(ctx, 43, -64, 48, -52, 6, 5, g);
      limb(ctx, 48, -52, 57, -48, 5, 4, g);
      ball(ctx, 59, -47.6, 2.4, 2, p.skin, 0.2, -0.4);
      drawHeadSide(ctx, 44, -79, { ...LOOKS[0], skin: p.skin, hijab: p.hijab, peci: p.peci, hair: p.hijab ? undefined : "#b9b9b9", role: "elder" });
      // roda besar & roda kecil
      const wx = 45;
      const wr = 14;
      const spin = (f / WC_FRAMES) * Math.PI * 2 * 0.6;
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = "#1a1b1d";
      ctx.beginPath();
      ctx.arc(wx, -wr, wr - 1.1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 0.9;
      ctx.strokeStyle = "#c3cacf";
      ctx.beginPath();
      ctx.arc(wx, -wr, wr - 3.4, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 10; i++) {
        const a = spin + (i * Math.PI) / 5;
        line(ctx, wx, -wr, wx + Math.cos(a) * (wr - 2.4), -wr + Math.sin(a) * (wr - 2.4), 0.5, "rgba(190,198,204,0.85)");
      }
      ball(ctx, wx, -wr, 2, 2, "#aab2b8", -0.3, -0.3);
      ball(ctx, 69, -3.8, 3.8, 3.8, "#26282b", -0.3, -0.3);
      ball(ctx, 69, -3.8, 1.4, 1.4, "#9aa3aa", -0.3, -0.3);
      // pendorong
      drawPersonSide(ctx, look, f / WC_FRAMES, { noArms: true });
      limb(ctx, 1, -76, 16, -65, 6.2, 5, sleeve);
      limb(ctx, 16, -65, 26, -61, 5, 4.2, sleeve);
      ball(ctx, 28, -61, 2.4, 2.1, look.skin, -0.2, -0.4);
      skylight(ctx, -40, 140);
      footShadow(ctx, 2, 17);
      footShadow(ctx, 54, 28);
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
    line(ctx, cx, 14, cx, UMB_H - 4, 2, "#3a3a3a");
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
    line(ctx, cx, UMB_H - 4, cx + 4, UMB_H - 1, 2, "#3a3a3a");
  });
  return c;
}

