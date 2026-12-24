// Hiasan hari besar di gedung RSI: ornamen gantung, lampu hias, spanduk, umbul-umbul.
// Semua digambar ke satu atlas dan dirender dalam satu draw call.
// Koordinat = piksel foto. Papan nama & pintu utama sengaja tidak tertutup.
import * as THREE from "three";
import { line, linear, rect, shade, type Ctx } from "./draw";
import { rsiAge, seasonBanners, type Season } from "./season";
import { common } from "./shaders";

const vert = /* glsl */ `
attribute vec2 aPivot;
attribute vec4 aMeta; // jenis (0 diam, 1 gantung, 2 umbul-umbul, 3 lampu), benih, posisi lokal 0..1
attribute vec3 aColor;
uniform float uTime;
uniform float uWind;
uniform vec2 uRes;
varying vec2 vUv;
varying vec2 vPhoto;
varying vec2 vLocal;
varying vec3 vColor;
varying float vKind;
varying float vSeed;
void main() {
  vec2 o = position.xy;
  if (aMeta.x > 0.5 && aMeta.x < 1.5) {
    float a = (sin(uTime * 1.25 + aMeta.y * 6.3) * 0.06 + sin(uTime * 0.7 + aPivot.x * 0.02) * 0.05) * uWind;
    o = mat2(cos(a), sin(a), -sin(a), cos(a)) * o;
  }
  vec2 p = aPivot + o;
  vUv = uv;
  vPhoto = p / uRes;
  vLocal = aMeta.zw;
  vKind = aMeta.x;
  vSeed = aMeta.y;
  vColor = aColor;
  gl_Position = projectionMatrix * viewMatrix * vec4(p.x, -p.y, 0.0, 1.0);
}
`;

const frag = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tEmit;
uniform sampler2D tLight;
uniform vec3 uAmbient;
uniform vec3 uFogColor;
uniform float uFogAmt;
uniform float uTime;
uniform float uWind;
uniform float uLampK;
uniform float uSat;
uniform float uOn;
uniform float uFade;
varying vec2 vUv;
varying vec2 vPhoto;
varying vec2 vLocal;
varying vec3 vColor;
varying float vKind;
varying float vSeed;
${common}
void main() {
  if (vKind > 2.5) {
    // bohlam kecil: inti padat di siang hari, berpendar saat menyala
    float d = length(vLocal * 2.0 - 1.0);
    float tw = 0.72 + 0.28 * sin(uTime * 1.7 + vSeed * 40.0);
    float core = 1.0 - smoothstep(0.10, 0.2, d);
    float halo = exp(-d * d * 9.0) * (1.0 - smoothstep(0.75, 1.0, d));
    vec3 off = vColor * 0.55 * (uAmbient * 0.8 + 0.05);
    vec3 col = mix(encode(off) * core * 0.8, vColor * halo * 0.55 * tw + mix(vColor, vec3(1.0), 0.55) * core, uOn);
    gl_FragColor = vec4(col, core * 0.8) * uFade * (1.0 - uFogAmt * 0.6);
    return;
  }
  vec2 uv = vUv;
  float fold = 0.0;
  if (vKind > 1.5) {
    // kain berkibar: makin jauh dari tiang makin besar ayunannya
    float w = sin(vLocal.y * 13.0 - uTime * 3.1 + vSeed * 9.0) + 0.5 * sin(vLocal.y * 23.0 - uTime * 4.7);
    uv.y += w * vLocal.x * 0.0032 * uWind;
    uv.x += w * vLocal.x * vLocal.x * 0.0045 * uWind;
    fold = w * smoothstep(0.1, 0.8, vLocal.x) * 0.12;
  }
  vec4 c = texture2D(tColor, uv);
  if (c.a < 0.01) discard;
  vec3 e = toLin(texture2D(tEmit, uv).rgb);
  vec3 L = texture2D(tLight, vec2(vPhoto.x, 1.0 - vPhoto.y)).rgb * 2.0;
  vec3 col = toLin(c.rgb / c.a) * (uAmbient + (L + 0.10) * uLampK * 1.2) * (1.0 + fold);
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uSat);
  col += e * uOn * (0.94 + 0.06 * sin(uTime * 2.3 + vSeed * 20.0));
  col = grade(mix(col, uFogColor, uFogAmt));
  float a = c.a * uFade;
  gl_FragColor = vec4(encode(col) * a, a);
}
`;

// ------------------------------------------------------------ titik pasang pada foto
type Pt = [number, number];
/** Tepi bawah kanopi, kiri ke kanan. */
const CANOPY: Pt[][] = [
  [[178, 602], [248, 597], [310, 592], [372, 587], [420, 598], [452, 606]],
  [[556, 625], [612, 623], [660, 621], [700, 620], [732, 619]],
  [[732, 600], [780, 597], [828, 596], [876, 597], [924, 600]],
  [[926, 619], [958, 620], [1000, 621], [1052, 623], [1106, 625], [1150, 623]],
  [[1180, 611], [1236, 597], [1282, 588]],
  [[1398, 590], [1450, 596], [1510, 601], [1560, 604]],
];
/** Bibir atas pagar atap. */
const PARAPET: Pt[][] = [
  [[497, 470], [560, 461], [630, 453], [696, 446]],
  [[964, 446], [1030, 453], [1100, 460], [1176, 468]],
];
const HANG_X = [212, 282, 342, 402, 586, 636, 684, 756, 900, 978, 1026, 1078, 1210, 1262, 1424, 1480, 1536];
const POLE_X = [196, 322, 440, 604, 700, 962, 1060, 1180, 1290, 1440, 1548];

function edgeY(paths: Pt[][], x: number): number {
  for (const p of paths) {
    for (let i = 0; i < p.length - 1; i++) {
      const [x0, y0] = p[i];
      const [x1, y1] = p[i + 1];
      if (x >= x0 && x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return 612;
}

// ------------------------------------------------------------ gambar atlas
const AW = 1024;
const AH = 1024;
interface Tile { x: number; y: number; w: number; h: number }
const ORN: Tile[] = [0, 1, 2].map((i) => ({ x: i * 128, y: 0, w: 128, h: 224 }));
const TOP: Tile = { x: 400, y: 0, w: 224, h: 224 };
const FLAG: Tile = { x: 896, y: 0, w: 120, h: 640 };
const BAN: Tile[] = [0, 1].map((i) => ({ x: 0, y: 240 + i * 150, w: 740, h: 140 }));

type Paint = (c: Ctx, e: Ctx) => void;

/** Lentera fanous: kaca berwarna dalam rangka kuningan. */
function lantern(glassCol: string): Paint {
  return (c, e) => {
    const brass = (x: Ctx) => linear(x, 28, 0, 100, 0, [[0, "#7a5418"], [0.3, "#f0c766"], [0.6, "#b98a2e"], [1, "#5e3f10"]]);
    line(c, 64, 0, 64, 34, 3, "#6d532a");
    const glass = "M38 92L90 92L98 160L30 160Z";
    c.fillStyle = linear(c, 0, 92, 0, 160, [[0, shade(glassCol, -0.1)], [1, shade(glassCol, -0.45)]]);
    c.fill(new Path2D(glass));
    const g = e.createRadialGradient(64, 132, 3, 64, 128, 52);
    g.addColorStop(0, "#fff3c8");
    g.addColorStop(0.3, shade(glassCol, 0.35));
    g.addColorStop(1, shade(glassCol, -0.35));
    e.fillStyle = g;
    e.fill(new Path2D(glass));
    c.fillStyle = brass(c);
    c.fill(new Path2D("M64 28C50 44 44 60 34 84L94 84C84 60 78 44 64 28Z"));
    rect(c, 28, 82, 72, 11, 3, brass(c));
    rect(c, 22, 158, 84, 12, 3, brass(c));
    c.fill(new Path2D("M32 170L96 170L84 184L44 184Z"));
    for (const x of [[40, 34], [64, 64], [88, 94]]) {
      line(c, x[0], 92, x[1], 160, 4, "#c89a3c");
      line(e, x[0], 92, x[1], 160, 4, "#000000");
    }
    line(c, 64, 184, 64, 214, 5, "#b98a2e");
  };
}

/** Ketupat: anyaman janur dengan juntaian. */
function ketupat(a: string, b: string): Paint {
  return (c, e) => {
    line(c, 64, 0, 64, 50, 3, "#8a7a3a");
    for (const ctx of [c, e]) {
      const dim = ctx === e;
      ctx.save();
      ctx.translate(64, 102);
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.rect(-36, -36, 72, 72);
      ctx.clip();
      for (let i = 0; i < 6; i++) {
        for (let j = 0; j < 6; j++) {
          const col = (i + j) % 2 ? a : b;
          rect(ctx, -36 + i * 12, -36 + j * 12, 12, 12, 1, dim ? shade(col, -0.72) : col);
          if (!dim) {
            ctx.fillStyle = (i + j) % 2 ? "rgba(255,255,255,0.20)" : "rgba(0,0,0,0.14)";
            ctx.fillRect(-36 + i * 12, -36 + j * 12, (i + j) % 2 ? 12 : 3, (i + j) % 2 ? 3 : 12);
          }
        }
      }
      ctx.restore();
    }
    const tail = (d: string, col: string) => {
      c.strokeStyle = col;
      c.lineWidth = 6;
      c.lineCap = "round";
      c.stroke(new Path2D(d));
    };
    tail("M60 150C54 172 44 184 36 206", shade(a, -0.15));
    tail("M64 150C66 174 62 190 64 216", b);
    tail("M68 150C76 170 84 184 94 202", shade(a, -0.05));
  };
}

function star(ctx: Ctx, x: number, y: number, r: number, n = 5) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i * Math.PI) / n - Math.PI / 2;
    const k = i % 2 ? r * 0.42 : r;
    ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  ctx.closePath();
}

/** Bintang gantung bercahaya. */
function hangingStar(col: string): Paint {
  return (c, e) => {
    line(c, 64, 0, 64, 70, 3, "#6d6a60");
    c.fillStyle = linear(c, 30, 80, 98, 150, [[0, shade(col, 0.4)], [1, shade(col, -0.35)]]);
    star(c, 64, 110, 44);
    c.fill();
    e.fillStyle = shade(col, -0.1);
    star(e, 64, 110, 44);
    e.fill();
  };
}

/** Rangkaian bendera segitiga. */
function pennants(cols: [string, string, string]): Paint {
  return (c) => {
    line(c, 0, 4, 128, 4, 4, "#e8e4da");
    cols.forEach((col, i) => {
      const x = 4 + i * 42;
      c.fillStyle = linear(c, x, 0, x + 36, 0, [[0, shade(col, 0.1)], [1, shade(col, -0.24)]]);
      c.fill(new Path2D(`M${x} 6L${x + 36} 6L${x + 18} 74Z`));
    });
  };
}

/** Tiga balon terikat di bibir kanopi, mengambang ke atas. */
function balloons(cols: [string, string, string]): Paint {
  return (c, e) => {
    const at: Array<[number, number]> = [[38, 74], [92, 66], [64, 40]];
    at.forEach(([x, y]) => line(c, x, y + 34, 64, 222, 2, "rgba(240,240,235,0.8)"));
    at.forEach(([x, y], i) => {
      const col = cols[i];
      for (const ctx of [c, e]) {
        const k = ctx === e ? -0.72 : 0;
        const g = ctx.createRadialGradient(x - 9, y - 13, 2, x, y, 38);
        g.addColorStop(0, shade(shade(col, 0.6), k));
        g.addColorStop(0.35, shade(col, k));
        g.addColorStop(1, shade(shade(col, -0.4), k));
        ctx.fillStyle = g;
        ctx.fill(new Path2D(`M${x} ${y - 36}C${x + 36} ${y - 36} ${x + 34} ${y + 14} ${x + 3} ${y + 34}L${x + 6} ${y + 40}L${x - 6} ${y + 40}L${x - 3} ${y + 34}C${x - 34} ${y + 14} ${x - 36} ${y - 36} ${x} ${y - 36}Z`));
      }
    });
  };
}

/** Angka ulang tahun RSI dalam lingkaran neon. */
function ageSign(age: number): Paint {
  return (c, e) => {
    rect(c, 108, 196, 8, 28, 2, "#4b4f52");
    c.fillStyle = linear(c, 0, 8, 0, 200, [[0, "#12966f"], [1, "#07503b"]]);
    c.beginPath();
    c.arc(112, 104, 94, 0, Math.PI * 2);
    c.fill();
    e.fillStyle = "#06382a";
    e.beginPath();
    e.arc(112, 104, 94, 0, Math.PI * 2);
    e.fill();
    for (const ctx of [c, e]) {
      ctx.strokeStyle = "#f6b23c";
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.arc(112, 104, 94, 0, Math.PI * 2);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "900 118px 'Segoe UI', Arial, sans-serif";
      ctx.fillStyle = "#fff6d8";
      ctx.fillText(String(age), 112, 108, 160);
    }
  };
}

/** Palang hijau kecil untuk Hari Kesehatan. */
const hangingCross: Paint = (c, e) => {
  line(c, 64, 0, 64, 64, 3, "#6d6a60");
  const d = new Path2D("M50 64L78 64L78 92L106 92L106 120L78 120L78 148L50 148L50 120L22 120L22 92L50 92Z");
  c.fillStyle = linear(c, 22, 64, 106, 148, [[0, "#3fd39a"], [1, "#0b7a54"]]);
  c.fill(d);
  e.fillStyle = "#22c98a";
  e.fill(d);
};

/** Mahkota di atas papan nama: rangka lampu neon. */
function crescent(col: string): Paint {
  return (c, e) => {
    rect(c, 108, 176, 8, 48, 2, "#4b4f52");
    const moon = new Path2D("M136 26A78 78 0 1 0 190 142A64 64 0 1 1 136 26Z");
    c.fillStyle = linear(c, 40, 20, 170, 180, [[0, shade(col, 0.45)], [0.5, col], [1, shade(col, -0.4)]]);
    c.fill(moon);
    star(c, 158, 88, 26);
    c.fill();
    e.fillStyle = shade(col, 0.15);
    e.fill(moon);
    star(e, 158, 88, 26);
    e.fill();
  };
}
const bigCross: Paint = (c, e) => {
  rect(c, 108, 176, 8, 48, 2, "#4b4f52");
  const d = new Path2D("M86 24L138 24L138 76L190 76L190 128L138 128L138 180L86 180L86 128L34 128L34 76L86 76Z");
  c.fillStyle = linear(c, 34, 24, 190, 180, [[0, "#4fe0a8"], [1, "#0a7a54"]]);
  c.fill(d);
  c.strokeStyle = "#f3f6f4";
  c.lineWidth = 7;
  c.stroke(d);
  e.fillStyle = "#1fc487";
  e.fill(d);
  e.strokeStyle = "#e8fff6";
  e.lineWidth = 7;
  e.stroke(d);
};

/** Umbul-umbul: tiang bambu melengkung, kain merah putih. */
const umbul: Paint = (c) => {
  c.lineCap = "round";
  c.lineWidth = 7;
  c.strokeStyle = linear(c, 6, 0, 18, 0, [[0, "#d9bf7a"], [1, "#8a6c34"]]);
  c.stroke(new Path2D("M12 636L12 110C12 50 30 14 84 8"));
  const cloth = new Path2D("M18 92C24 50 40 26 78 14L96 44C92 60 104 70 98 88C112 104 96 122 104 142C114 160 96 178 102 198C112 216 92 236 98 256C106 274 88 292 92 312C100 332 82 350 84 370C90 390 72 408 74 430C76 452 58 470 56 494L18 520Z");
  c.fillStyle = linear(c, 0, 14, 0, 520, [[0, "#d8232d"], [0.5, "#c11822"], [0.505, "#f7f6f2"], [1, "#e2e0da"]]);
  c.fill(cloth);
  c.save();
  c.clip(cloth);
  c.fillStyle = linear(c, 18, 0, 108, 0, [[0, "rgba(0,0,0,0.28)"], [0.3, "rgba(255,255,255,0.14)"], [0.6, "rgba(0,0,0,0.06)"], [1, "rgba(0,0,0,0.22)"]]);
  c.fillRect(0, 0, 120, 640);
  c.restore();
};

function banner(text: string, bg: string, fg: string, trim: string): Paint {
  return (c, e) => {
    rect(c, 0, 0, 740, 140, 4, linear(c, 0, 0, 0, 140, [[0, shade(bg, 0.12)], [0.5, bg], [1, shade(bg, -0.22)]]));
    rect(c, 0, 0, 740, 9, 0, trim);
    rect(c, 0, 131, 740, 9, 0, trim);
    // lipatan kain di sudut ikatan
    for (const x of [0, 740]) {
      c.fillStyle = linear(c, x, 0, x ? x - 60 : 60, 0, [[0, "rgba(0,0,0,0.3)"], [1, "rgba(0,0,0,0)"]]);
      c.fillRect(x ? x - 60 : 0, 0, 60, 140);
    }
    for (const ctx of [c, e]) {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      let px = 88;
      do ctx.font = `800 ${px}px 'Segoe UI', Arial, sans-serif`;
      while (ctx.measureText(text).width > 690 && (px -= 2) > 30);
      ctx.fillStyle = ctx === e ? shade(fg, -0.35) : fg;
      ctx.fillText(text, 370, 72);
    }
    // sorot lampu tipis agar terbaca malam hari
    e.globalCompositeOperation = "lighten";
    rect(e, 0, 0, 740, 140, 4, shade(bg, -0.62));
    e.globalCompositeOperation = "source-over";
  };
}

interface Look {
  orn: Paint[];
  ornSize: number;
  top?: Paint;
  /** Mahkota yang bergantung tahun (angka HUT). */
  topYear?: (year: number) => Paint;
  /** Ornamen pertama disambung menjadi rangkaian; ornamen kedua (bila ada) adalah balon. */
  garland?: boolean;
  banner: [string, string, string];
  bulbs: string[];
  poles?: boolean;
  /** Warna sorot pada dinding (linear). */
  wash: [number, number, number];
}

const LOOKS: Record<Season, Look> = {
  hutrsi: { orn: [pennants(["#12966f", "#f28a1e", "#f7f5ee"]), balloons(["#12a078", "#f28a1e", "#f4c430"])], ornSize: 34, garland: true, topYear: (y) => ageSign(rsiAge(y)), banner: ["#0c8562", "#ffffff", "#f6a62c"], bulbs: ["#ffb84a", "#5fe0ac", "#fff2dc"], wash: [0.36, 0.24, 0.05] },
  ramadhan: { orn: [lantern("#e8a020"), lantern("#1f9c78"), lantern("#c23b2e")], ornSize: 19, top: crescent("#f2c14e"), banner: ["#0f6b52", "#fff4cf", "#e2b64a"], bulbs: ["#ffc561"], wash: [0.34, 0.22, 0.07] },
  idulfitri: { orn: [ketupat("#7fbf3f", "#f0dc78"), ketupat("#3f9a4a", "#c9e07a"), hangingStar("#f2c14e")], ornSize: 20, top: crescent("#f2c14e"), banner: ["#1c7a3e", "#ffffff", "#f0cf5a"], bulbs: ["#ffd070", "#7ee08a"], wash: [0.14, 0.34, 0.12] },
  iduladha: { orn: [ketupat("#5aa84a", "#efe0a0"), hangingStar("#f2c14e"), lantern("#1f9c78")], ornSize: 20, top: crescent("#e8e0c0"), banner: ["#17594a", "#fff6da", "#d8b45a"], bulbs: ["#ffe0a0", "#6fd8b0"], wash: [0.10, 0.30, 0.20] },
  merdeka: { orn: [pennants(["#d8232d", "#fafaf7", "#d8232d"])], ornSize: 34, garland: true, banner: ["#c4161f", "#ffffff", "#f5f3ee"], bulbs: ["#ff4a40", "#fff2ea"], poles: true, wash: [0.46, 0.05, 0.05] },
  hkn: { orn: [hangingCross, hangingStar("#e8fff6")], ornSize: 17, top: bigCross, banner: ["#0e8a63", "#ffffff", "#ffffff"], bulbs: ["#4fe0a8", "#f0fff8"], wash: [0.03, 0.42, 0.22] },
};

export interface DecorLight {
  ambient: THREE.Vector3;
  fogColor: THREE.Vector3;
  fog: number;
  lampK: number;
  on: number;
  sat: number;
  wind: number;
}

export function createDecor(scene: THREE.Scene, light: THREE.Texture, res: THREE.Vector2, grade: Record<string, { value: THREE.Vector3 }>, time: { value: number }) {
  const uniforms = {
    ...grade,
    uTime: time,
    uRes: { value: res },
    tLight: { value: light },
    tColor: { value: null as THREE.Texture | null },
    tEmit: { value: null as THREE.Texture | null },
    uAmbient: { value: new THREE.Vector3(1, 1, 1) },
    uFogColor: { value: new THREE.Vector3() },
    uFogAmt: { value: 0 },
    uLampK: { value: 0 },
    uOn: { value: 0 },
    uSat: { value: 1 },
    uWind: { value: 1 },
    uFade: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: vert,
    fragmentShader: frag,
    transparent: true,
    side: THREE.DoubleSide, // y dibalik & umbul-umbul kanan dicerminkan
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 8; // di atas foto, di bawah orang & kendaraan
  scene.add(mesh);
  /** Sorot warna dinding untuk shader gedung (sudah dikali tingkat nyala). */
  const wash = new THREE.Vector3();

  let shown = "";
  let look: Look | null = null;

  function freeTextures() {
    uniforms.tColor.value?.dispose();
    uniforms.tEmit.value?.dispose();
    uniforms.tColor.value = uniforms.tEmit.value = null;
  }

  function build(season: Season, year: number, hijriYear: number) {
    const L = LOOKS[season];
    const canvases = [0, 1].map(() => {
      const c = document.createElement("canvas");
      c.width = AW;
      c.height = AH;
      return c;
    });
    const [c, e] = canvases.map((k) => k.getContext("2d")!);
    const paint = (t: Tile, fn: Paint) => {
      for (const x of [c, e]) {
        x.save();
        x.beginPath();
        x.rect(t.x, t.y, t.w, t.h);
        x.clip();
        x.translate(t.x, t.y);
      }
      fn(c, e);
      c.restore();
      e.restore();
    };
    L.orn.forEach((fn, i) => paint(ORN[i], fn));
    const top = L.topYear?.(year) ?? L.top;
    if (top) paint(TOP, top);
    if (L.poles) paint(FLAG, umbul);
    seasonBanners(season, year, hijriYear).forEach((t, i) => paint(BAN[i], banner(t, ...L.banner)));
    freeTextures();
    const tex = canvases.map((k) => {
      const t = new THREE.CanvasTexture(k);
      t.colorSpace = THREE.NoColorSpace;
      t.premultiplyAlpha = true; // cegah tepi gelap saat diperkecil
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true;
      return t;
    });
    uniforms.tColor.value = tex[0];
    uniforms.tEmit.value = tex[1];

    const pos: number[] = [];
    const uv: number[] = [];
    const piv: number[] = [];
    const meta: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    // x0..y1 = kotak relatif terhadap titik gantung; skew = beda tinggi ujung kanan
    const quad = (px: number, py: number, x0: number, y0: number, x1: number, y1: number, t: Tile, kind: number, seed: number, color: THREE.Color, skew = 0) => {
      const o = pos.length / 3;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        pos.push(x0 + (x1 - x0) * u, y0 + (y1 - y0) * v + skew * (u - 0.5), 0);
        uv.push((t.x + t.w * u) / AW, 1 - (t.y + t.h * v) / AH);
        piv.push(px, py);
        meta.push(kind, seed, u, v);
        col.push(color.r, color.g, color.b);
      }
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    };
    const white = new THREE.Color(1, 1, 1);
    const rnd = (i: number) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;

    // spanduk mengikuti kemiringan pagar atap
    quad(604, 482, -76, -14.5, 76, 14.5, BAN[0], 0, 0.1, white, -17);
    quad(1062, 482, -76, -14.5, 76, 14.5, BAN[1], 0, 0.4, white, 17);
    if (top) {
      const r = L.topYear ? 27 : 21; // angka perlu lebih besar agar terbaca
      quad(829, 427, -r, 3 - r * 2, r, 3, TOP, 0, 0.7, white);
    }

    if (L.garland) {
      // rangkaian bendera menyambung sepanjang kanopi
      for (const p of CANOPY) {
        for (let x = p[0][0]; x + L.ornSize <= p[p.length - 1][0] + 6; x += L.ornSize) {
          const y = edgeY(CANOPY, Math.min(x + 2, p[p.length - 1][0]));
          const y1 = edgeY(CANOPY, Math.min(x + L.ornSize, p[p.length - 1][0]));
          quad(x, (y + y1) / 2, 0, 0, L.ornSize, (L.ornSize * 224) / 128, ORN[0], 0, rnd(x), white, y1 - y);
        }
      }
      if (L.orn[1]) {
        for (const x of [236, 372, 560, 700, 742, 916, 958, 1100, 1262, 1420, 1520]) {
          quad(x, edgeY(CANOPY, x), -14, -49, 14, 0, ORN[1], 1, rnd(x), white);
        }
      }
    } else {
      HANG_X.forEach((x, i) => {
        const w = L.ornSize;
        quad(x, edgeY(CANOPY, x) - 1, -w / 2, 0, w / 2, (w * 224) / 128, ORN[i % L.orn.length], 1, rnd(i + 1), white);
      });
    }
    if (L.poles) {
      POLE_X.forEach((x, i) => {
        const h = 146;
        const flip = x > 829 ? -1 : 1;
        quad(x, 733 - Math.abs(x - 829) * 0.012, -2 * flip, -h, flip * h * (120 / 640) * 1.15, 0, FLAG, 2, rnd(i + 5), white);
      });
    }

    // lampu hias: kabel melengkung antartitik
    let n = 0;
    const string = (paths: Pt[][], sag: number, gap: number) => {
      for (const p of paths) {
        for (let i = 0; i < p.length - 1; i++) {
          const [x0, y0] = p[i];
          const [x1, y1] = p[i + 1];
          const count = Math.max(2, Math.round((x1 - x0) / gap));
          for (let k = 0; k < count; k++) {
            const t = k / count;
            const c2 = new THREE.Color().setStyle(L.bulbs[n % L.bulbs.length], THREE.LinearSRGBColorSpace);
            quad(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + sag * 4 * t * (1 - t), -5.5, -5.5, 5.5, 5.5, ORN[0], 3, rnd(n++ + 9), c2);
          }
        }
      }
    };
    string(CANOPY, 5, 9);
    string(PARAPET, 5, 10);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute("aPivot", new THREE.Float32BufferAttribute(piv, 2));
    geo.setAttribute("aMeta", new THREE.Float32BufferAttribute(meta, 4));
    geo.setAttribute("aColor", new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    mesh.geometry.dispose();
    mesh.geometry = geo;
    look = L;
  }

  return {
    wash,
    update(dt: number, season: Season | null, year: number, hijriYear: number, l: DecorLight) {
      const key = season ? `${season}:${year}:${hijriYear}` : "";
      const f = uniforms.uFade;
      if (key !== shown) {
        // hiasan lama memudar dulu sebelum diganti
        f.value = Math.max(0, f.value - dt * 1.6);
        if (f.value === 0) {
          shown = key;
          if (season) build(season, year, hijriYear);
          else {
            look = null;
            freeTextures();
          }
        }
      } else if (season) f.value = Math.min(1, f.value + dt * 1.2);
      mesh.visible = look !== null && f.value > 0;
      const k = look ? l.on * f.value : 0;
      wash.set(...(look?.wash ?? [0, 0, 0])).multiplyScalar(k);
      if (!mesh.visible) return;
      uniforms.uAmbient.value.copy(l.ambient);
      uniforms.uFogColor.value.copy(l.fogColor);
      uniforms.uFogAmt.value = l.fog;
      uniforms.uLampK.value = l.lampK;
      uniforms.uOn.value = l.on;
      uniforms.uSat.value = l.sat;
      uniforms.uWind.value = l.wind;
    },
    dispose() {
      scene.remove(mesh);
      mesh.geometry.dispose();
      freeTextures();
      mat.dispose();
    },
  };
}
