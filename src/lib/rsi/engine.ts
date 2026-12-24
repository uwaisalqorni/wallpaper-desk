// Engine three.js tema RSI Gondanglegi: foto di-relight dengan shader,
// langit prosedural, cuaca, lampu RS, pejalan kaki & kendaraan.
import * as THREE from "three";

import glowUrl from "../../assets/rsi/glow.png?inline";
import interiorUrl from "../../assets/rsi/interior.webp?inline";
import lightUrl from "../../assets/rsi/lightmap.png?inline";
import maskAUrl from "../../assets/rsi/masks_a.png?inline";
import maskBUrl from "../../assets/rsi/masks_b.png?inline";
import photoUrl from "../../assets/rsi/photo.webp?inline";
import { computeAtmosphere, type Atmosphere, type RGB } from "./atmosphere";
import { baseFrag, fullscreenVert, glowFrag, rainFrag, spriteFrag, spriteVert } from "./shaders";
import { toHijriJS } from "../hijri";
import { createBirds } from "./birds";
import { createDecor } from "./decor";
import {
  buildPersonAtlas,
  buildUmbrellaAtlas,
  buildWheelchairAtlas,
  FRAME_H,
  FRAME_W,
  FRAMES_PER_LOOK,
  FRONT_FRAMES,
  GROUND_Y,
  GUARD_LOOK,
  LOOKS,
  MEDIC_LOOK,
  PERSON_M,
  PERSON_PX,
  SIDE_FRAMES,
  UMB_H,
  UMB_W,
  UMBRELLA_COLORS,
  WC_FRAMES,
  WC_ORIGIN,
  WC_W,
} from "./people";
import {
  buildVehicle,
  buildWheelAtlas,
  vehicleSpriteSize,
  WHEEL_TILES,
  type VehicleKind,
  type VehicleVariant,
} from "./vehicles";
import { createFireworks } from "./fireworks";
import { activeSeason, anniversaryFireworks, isNewYearSeason, newYearFireworks, previewYear, type Season } from "./season";
import { QUALITY, rsi, TIME_HOURS, type WeatherKind } from "./state.svelte";
import { CAT_Y, catCover, groundY, HORIZON_Y, IMG_H, IMG_W, photoView } from "./view";

export const PHOTO_URL: string = photoUrl;
const DOOR_Y = 708;
const SIDEWALK_YS = [740, 745, 750];
const CURB_Y = 757;
const STOP_LINE_X = 1325;
const DOOR_X = 828;
const LANES = [
  { base: 786, dir: 1 },
  { base: 874, dir: -1 },
];
const FRAME_PPM = PERSON_PX / PERSON_M; // px frame per meter

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ppmAt = (y: number) => 34 + 0.25 * (y - 707);

function laneY(lane: number, x: number) {
  return groundY(LANES[lane].base, x);
}
function laneSlope(lane: number, x: number) {
  return (laneY(lane, x + 2) - laneY(lane, x - 2)) / 4;
}

// ------------------------------------------------------------ tipe entitas
interface Ped {
  kind: "person" | "wheelchair";
  look: number;
  wc: number;
  path: Array<[number, number]>;
  seg: number;
  x: number;
  y: number;
  speed: number;
  phase: number;
  dir: number;
  view: "side" | "front" | "back";
  fadeIn: boolean;
  enter: boolean;
  opacity: number;
  idle: boolean;
  idleTimer: number;
  umbrella: number | null;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  refl: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  umb?: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  dead: boolean;
}

interface Glow {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
}

interface Veh {
  variant: VehicleVariant;
  lane: number;
  dir: number;
  x: number;
  v: number;
  v0: number;
  wheelAng: number;
  /** Badan menunduk saat mengerem, mendongak saat menarik gas (radian). */
  pitch: number;
  dropX: number | null;
  dwell: number;
  dropped: boolean;
  brake: boolean;
  body: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  refl: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  wheels: Array<THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>>;
  head: Glow;
  beam: Glow;
  tail: Glow;
  headRefl: Glow;
  tailRefl: Glow;
  beacons: Glow[];
  dead: boolean;
}

export interface RsiEngine {
  setPaused(p: boolean): void;
  dispose(): void;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Gagal memuat aset tema RSI"));
    img.src = url;
  });
}

function rawTexture(img: HTMLImageElement | HTMLCanvasElement, opts: { mip?: boolean } = {}) {
  const t = img instanceof HTMLCanvasElement ? new THREE.CanvasTexture(img) : new THREE.Texture(img);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = Boolean(opts.mip);
  t.minFilter = opts.mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 1;
  t.needsUpdate = true;
  return t;
}

const v3 = (c: RGB) => new THREE.Vector3(c[0], c[1], c[2]);

export async function createRsiEngine(canvas: HTMLCanvasElement): Promise<RsiEngine> {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: "low-power",
    preserveDrawingBuffer: false,
  });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0x0b1020, 1);

  const [photo, maskA, maskB, glowImg, lightImg, interiorImg] = await Promise.all(
    [photoUrl, maskAUrl, maskBUrl, glowUrl, lightUrl, interiorUrl].map(loadImage),
  );

  // Lightmap di CPU untuk mencahayai sprite sesuai posisi kakinya
  const lmCanvas = document.createElement("canvas");
  lmCanvas.width = lightImg.width;
  lmCanvas.height = lightImg.height;
  const lmCtx = lmCanvas.getContext("2d", { willReadFrequently: true })!;
  lmCtx.drawImage(lightImg, 0, 0);
  const lmData = lmCtx.getImageData(0, 0, lmCanvas.width, lmCanvas.height).data;
  const lightAt = (x: number, y: number): RGB => {
    const lx = clamp(Math.round((x / IMG_W) * lmCanvas.width), 0, lmCanvas.width - 1);
    const ly = clamp(Math.round((y / IMG_H) * lmCanvas.height), 0, lmCanvas.height - 1);
    const i = (ly * lmCanvas.width + lx) * 4;
    return [(lmData[i] / 255) * 2, (lmData[i + 1] / 255) * 2, (lmData[i + 2] / 255) * 2];
  };

  const boltCanvas = document.createElement("canvas");
  boltCanvas.width = 830;
  boltCanvas.height = 474;
  const boltCtx = boltCanvas.getContext("2d")!;

  const textures = {
    photo: rawTexture(photo),
    maskA: rawTexture(maskA),
    maskB: rawTexture(maskB),
    glow: rawTexture(glowImg),
    light: rawTexture(lightImg),
    bolt: rawTexture(boltCanvas),
    interior: rawTexture(interiorImg),
    people: rawTexture(buildPersonAtlas(), { mip: true }),
    wheelchair: rawTexture(buildWheelchairAtlas(), { mip: true }),
    umbrella: rawTexture(buildUmbrellaAtlas(), { mip: true }),
    wheels: rawTexture(buildWheelAtlas(), { mip: true }),
  };

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, IMG_W, 0, -IMG_H, -10, 10);

  const gFull = new THREE.PlaneGeometry(IMG_W, IMG_H);
  const gBottom = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const gTop = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0);
  const gCenter = new THREE.PlaneGeometry(1, 1);

  const gradeUniforms = {
    uGradeLo: { value: new THREE.Vector3(1, 1, 1) },
    uGradeHi: { value: new THREE.Vector3(1, 1, 1) },
  };
  const uRes = new THREE.Vector2(IMG_W, IMG_H);
  const fireworks = createFireworks(scene, textures.maskA, uRes);
  const birds = createBirds(scene, textures.maskA, uRes, IMG_W);
  const baseUniforms = {
    uFwPos: { value: fireworks.lightPos },
    uFwCol: { value: fireworks.lightCol },
    uFwOn: { value: 0 },
    ...gradeUniforms,
    tInterior: { value: textures.interior },
    uKey: { value: new THREE.Vector3() },
    uKeySide: { value: 1 },
    uGlowLow: { value: 0 },
    uCloudSh: { value: 0 },
    tPhoto: { value: textures.photo },
    tMaskA: { value: textures.maskA },
    tMaskB: { value: textures.maskB },
    tGlow: { value: textures.glow },
    tLight: { value: textures.light },
    tBolt: { value: textures.bolt },
    uRes: { value: uRes },
    uTime: { value: 0 },
    uHorizonY: { value: HORIZON_Y },
    uZenith: { value: new THREE.Vector3() },
    uHorizon: { value: new THREE.Vector3() },
    uAmbient: { value: new THREE.Vector3(1, 1, 1) },
    uSunColor: { value: new THREE.Vector3() },
    uCloudLit: { value: new THREE.Vector3(1, 1, 1) },
    uCloudShadow: { value: new THREE.Vector3(0.7, 0.75, 0.85) },
    uFogColor: { value: new THREE.Vector3(0.6, 0.6, 0.6) },
    uSat: { value: 1 },
    uContrast: { value: 1 },
    uStars: { value: 0 },
    uCloudCover: { value: 0.4 },
    uCloudSpeed: { value: 1 },
    uSunPos: { value: new THREE.Vector2(800, 100) },
    uSunVis: { value: 0 },
    uMoonPos: { value: new THREE.Vector2(1200, 160) },
    uMoonPhase: { value: 0.5 },
    uMoonVis: { value: 0 },
    uLamp: { value: 0 },
    uLampDir: { value: 0 },
    uLampAge: { value: 100 },
    uDay: { value: 1 },
    uWet: { value: 0 },
    uRain: { value: 0 },
    uFog: { value: 0 },
    uFlash: { value: 0 },
    uBolt: { value: 0 },
    uTraffic: { value: new THREE.Vector3(0, 0, 1) },
    uWind: { value: 0.8 },
    uDoor: { value: 0 },
    uWash: { value: new THREE.Vector3() },
  };
  const decor = createDecor(scene, textures.light, uRes, gradeUniforms, baseUniforms.uTime);
  baseUniforms.uWash.value = decor.wash;
  const baseMat = new THREE.ShaderMaterial({
    uniforms: baseUniforms,
    vertexShader: fullscreenVert,
    fragmentShader: baseFrag,
    depthTest: false,
    depthWrite: false,
  });
  const base = new THREE.Mesh(gFull, baseMat);
  base.position.set(IMG_W / 2, -IMG_H / 2, 0);
  base.renderOrder = 0;
  scene.add(base);

  const rainUniforms = {
    uRes: baseUniforms.uRes,
    uTime: baseUniforms.uTime,
    uRain: { value: 0 },
    uTint: { value: new THREE.Vector3(0.8, 0.85, 0.92) },
  };
  const rainMat = new THREE.ShaderMaterial({
    uniforms: rainUniforms,
    vertexShader: fullscreenVert,
    fragmentShader: rainFrag,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const rainMesh = new THREE.Mesh(gFull, rainMat);
  rainMesh.position.copy(base.position);
  rainMesh.renderOrder = 9000;
  rainMesh.visible = false;
  scene.add(rainMesh);

  // ------------------------------------------------------------ material sprite
  const shared = {
    uSat: { value: 1 },
    uFogColor: { value: new THREE.Vector3(0.6, 0.6, 0.6) },
  };

  function spriteMat(map: THREE.Texture, reflect = false) {
    return new THREE.ShaderMaterial({
      uniforms: {
        map: { value: map },
        uFrame: { value: new THREE.Vector4(0, 0, 1, 1) },
        uFlip: { value: 0 },
        uLight: { value: new THREE.Vector3(1, 1, 1) },
        uSat: shared.uSat,
        uFogColor: shared.uFogColor,
        ...gradeUniforms,
        uFogAmt: { value: 0 },
        uOpacity: { value: 1 },
        uReflect: { value: reflect ? 1 : 0 },
        uShadow: { value: 0 },
        uShear: { value: 0 },
      },
      vertexShader: spriteVert,
      fragmentShader: spriteFrag,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
  }

  function glow(color: [number, number, number], core = 0.6): Glow {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Vector3(...color) },
        uIntensity: { value: 0 },
        uCore: { value: core },
      },
      vertexShader: spriteVert,
      fragmentShader: glowFrag,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(gCenter, mat);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh };
  }

  function setGlow(g: Glow, x: number, y: number, w: number, h: number, intensity: number, order: number) {
    g.mesh.visible = intensity > 0.004;
    if (!g.mesh.visible) return;
    g.mesh.position.set(x, -y, 0);
    g.mesh.scale.set(w, h, 1);
    g.mesh.material.uniforms.uIntensity.value = intensity;
    g.mesh.renderOrder = order;
  }

  function disposeMesh(m: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>) {
    scene.remove(m);
    m.material.dispose();
  }

  // ------------------------------------------------------------ varian kendaraan
  const variantPool: Record<VehicleKind, Array<{ v: VehicleVariant; tex: THREE.Texture }>> = {
    motor: [],
    mpv: [],
    hatch: [],
    angkot: [],
    ambulance: [],
    pickup: [],
  };
  const addVariant = (v: VehicleVariant) => {
    variantPool[v.kind].push({ v, tex: rawTexture(v.canvas, { mip: true }) });
  };
  const MOTOR_COL = ["#d0262d", "#25272c", "#dcdedd", "#2a62c4", "#c9651f", "#b4b9be", "#22242a"];
  const JACKETS = ["#2d3f5c", "#5a3a2a", "#1f1f24", "#7a1f2a", "#3d5a3a", "#6b6f78", "#1f8a4a"];
  const HELMETS = ["#c93030", "#1a1a1c", "#e6e6e2", "#1f5fc8", "#e0a020", "#7a7f88", "#1f8a4a"];
  MOTOR_COL.forEach((c, i) => {
    addVariant(buildVehicle("motor", c, { jacket: JACKETS[i % JACKETS.length], helmet: HELMETS[i % HELMETS.length], passenger: i % 3 === 1, bebek: i % 3 === 2 }));
  });
  ["#b9bdc1", "#dcdedd", "#24272c", "#7d1d23", "#1f4650", "#5f676e"].forEach((c) => addVariant(buildVehicle("mpv", c)));
  ["#dcdedd", "#b3262c", "#c4c8cb", "#c78a1e"].forEach((c) => addVariant(buildVehicle("hatch", c)));
  for (const mirror of [false, true]) {
    addVariant(buildVehicle("angkot", "#2f86d8", { mirror }));
    addVariant(buildVehicle("ambulance", "#b4babf", { mirror }));
  }
  addVariant(buildVehicle("pickup", "#cfd2d4"));
  addVariant(buildVehicle("pickup", "#2c5e9e"));

  // ------------------------------------------------------------ status simulasi
  const peds: Ped[] = [];
  const vehs: Veh[] = [];
  let pedTimer = 2;
  const laneTimers = [1, 3];
  let guard: Ped | null = null;

  let atm: Atmosphere = computeAtmosphere(new Date(), 12, rsi.settings.lat, rsi.settings.lon, { kind: "cerah", rain: 0 });
  // nilai yang dihaluskan (transisi cuaca/jam)
  const sm = {
    ready: false,
    zenith: [0, 0, 0] as RGB,
    horizon: [0, 0, 0] as RGB,
    ambient: [1, 1, 1] as RGB,
    sun: [0, 0, 0] as RGB,
    lit: [1, 1, 1] as RGB,
    shadow: [0.7, 0.7, 0.8] as RGB,
    fogColor: [0.6, 0.6, 0.6] as RGB,
    sat: 1,
    contrast: 1,
    stars: 0,
    cover: 0.4,
    cloudSpeed: 1,
    sunVis: 0,
    moonVis: 0,
    rain: 0,
    fog: 0,
    day: 1,
    key: [0, 0, 0] as RGB,
    gradeLo: [1, 1, 1] as RGB,
    gradeHi: [1, 1, 1] as RGB,
    keySide: 1,
    glowLow: 0,
    cloudSh: 0,
  };
  let wet = 0;
  let displayHour = -1;
  let demoHour = 6;
  let lampTarget: boolean | null = null;
  let lampAge = 100;
  let lampLevel = 0;
  let flash = 0;
  let boltLevel = 0;
  let nextStrike = 4;
  let trafficT = 0;
  let doorLevel = 0;
  let doorHold = 0;
  let season: Season | null = null;
  let seasonYear = 0;
  let hijriYear = 0;
  let statusTimer = 0;
  let simTime = 0;

  const smoothRGB = (cur: RGB, target: RGB, k: number) => {
    cur[0] += (target[0] - cur[0]) * k;
    cur[1] += (target[1] - cur[1]) * k;
    cur[2] += (target[2] - cur[2]) * k;
  };

  function currentWeather(): { kind: WeatherKind; rain: number; cloudCover?: number } {
    const s = rsi.settings;
    if (s.weather === "auto") {
      const live = rsi.live;
      if (live) return { kind: live.kind, rain: live.rain, cloudCover: live.cloudCover };
      return { kind: "cerah", rain: 0 };
    }
    return { kind: s.weather, rain: s.weather === "badai" ? 1 : s.weather === "hujan" ? 0.7 : 0 };
  }

  function targetHour(dt: number): number {
    const s = rsi.settings;
    const now = new Date();
    if (now.getTime() < rsi.fireworksUntil) return TIME_HOURS.malam;
    if (s.time === "auto") return now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
    if (s.time === "demo") {
      demoHour = (demoHour + dt * (24 / 150)) % 24;
      return demoHour;
    }
    return TIME_HOURS[s.time];
  }

  function updateSeason(date: Date) {
    const h = toHijriJS(date, rsi.hijriOffset);
    hijriYear = h.year;
    season = rsi.seasonPreview ?? (rsi.settings.seasonal ? activeSeason(date, h) : null);
    seasonYear = rsi.seasonPreview ? previewYear(rsi.seasonPreview, date) : date.getFullYear();
  }

  function fireworksLevel(now: Date): number {
    if (now.getTime() < rsi.fireworksUntil) return 0.6;
    const s = rsi.settings;
    if (!s.seasonal || sm.day > 0.35) return 0;
    // Waktu tampilan dikunci ke malam: tetap meriah walau jam asli masih siang
    const level = s.time === "auto" ? newYearFireworks(now) : isNewYearSeason(now) ? Math.max(0.15, newYearFireworks(now)) : 0;
    if (level === 0) return sm.rain > 0.5 ? 0 : anniversaryFireworks(now);
    return sm.rain > 0.5 ? level * 0.5 : level;
  }

  // ------------------------------------------------------------ pejalan kaki
  function crowdMul() {
    return rsi.settings.crowd === "sepi" ? 0.45 : rsi.settings.crowd === "ramai" ? 1.9 : 1;
  }
  function busyness(h: number) {
    if (h < 4.5) return 0.15;
    if (h < 6) return 0.4;
    if (h < 9) return 1;
    if (h < 12) return 0.9;
    if (h < 14) return 0.6;
    if (h < 17) return 0.85;
    if (h < 19) return 0.7;
    if (h < 21) return 0.45;
    return 0.22;
  }

  function weightedLook(): number {
    const pool: number[] = [];
    LOOKS.forEach((l, i) => {
      for (let k = 0; k < l.weight; k++) pool.push(i);
    });
    return pick(pool);
  }

  function makePed(opts: Partial<Ped> & { path: Array<[number, number]> }): Ped {
    const kind = opts.kind ?? "person";
    const look = opts.look ?? weightedLook();
    const map = kind === "wheelchair" ? textures.wheelchair : textures.people;
    const mesh = new THREE.Mesh(gBottom, spriteMat(map));
    const refl = new THREE.Mesh(gTop, spriteMat(map, true));
    refl.visible = false;
    scene.add(mesh);
    scene.add(refl);
    const raining = sm.rain > 0.25;
    const ped: Ped = {
      kind,
      look,
      wc: opts.wc ?? 0,
      path: opts.path,
      seg: 0,
      x: opts.path[0][0],
      y: opts.path[0][1],
      speed: (opts.speed ?? LOOKS[look].speed) * (raining ? 1.15 : 1) * rand(0.92, 1.08),
      phase: Math.random(),
      dir: 1,
      view: "side",
      fadeIn: opts.fadeIn ?? false,
      enter: opts.enter ?? false,
      opacity: opts.fadeIn ? 0 : 1,
      idle: opts.idle ?? false,
      idleTimer: rand(4, 9),
      umbrella: null,
      mesh,
      refl,
      dead: false,
    };
    if (raining && kind === "person" && !ped.idle && Math.random() < 0.8) {
      ped.umbrella = Math.floor(Math.random() * UMBRELLA_COLORS.length);
      const um = new THREE.Mesh(gBottom, spriteMat(textures.umbrella));
      um.material.uniforms.uFrame.value.set(ped.umbrella / UMBRELLA_COLORS.length, 0, 1 / UMBRELLA_COLORS.length, 1);
      scene.add(um);
      ped.umb = um;
    }
    peds.push(ped);
    return ped;
  }

  function doorX() {
    return rand(806, 852);
  }

  function spawnPedestrian() {
    const y = pick(SIDEWALK_YS);
    const fromLeft = Math.random() < 0.5;
    const edge = fromLeft ? -40 : IMG_W + 40;
    const other = fromLeft ? IMG_W + 40 : -40;
    const turn = fromLeft ? rand(600, 720) : rand(930, 1060);
    const dx = doorX();
    const r = Math.random();
    if (r < 0.45) {
      makePed({ path: [[edge, y], [turn, y], [dx, 717], [dx, DOOR_Y]], enter: true });
    } else if (r < 0.75) {
      makePed({ path: [[dx, DOOR_Y], [dx, 717], [turn, y], [edge, y]], fadeIn: true });
    } else if (r < 0.92) {
      makePed({ path: [[edge, y], [other, y]] });
    } else {
      const variant = Math.floor(Math.random() * 2);
      const toDoor = Math.random() < 0.6;
      const path: Array<[number, number]> = toDoor
        ? [[edge, y], [turn, y], [dx, 717], [dx, DOOR_Y]]
        : [[dx, DOOR_Y], [dx, 717], [turn, y], [edge, y]];
      makePed({ kind: "wheelchair", wc: variant, look: variant === 0 ? 9 : 4, path, enter: toDoor, fadeIn: !toDoor, speed: 0.95 });
    }
  }

  function ensureGuard(on: boolean) {
    if (on && !guard) {
      guard = makePed({ look: GUARD_LOOK, path: [[742, 718]], idle: true });
      guard.view = "front";
    } else if (!on && guard) {
      guard.dead = true;
      guard = null;
    }
  }

  function updatePed(p: Ped, dt: number) {
    if (p.idle) {
      p.idleTimer -= dt;
      if (p.idleTimer < 0) {
        if (p.view === "front") {
          p.view = "side";
          p.dir = Math.random() < 0.5 ? -1 : 1;
          p.idleTimer = rand(2.5, 4.5);
        } else {
          p.view = "front";
          p.idleTimer = rand(6, 14);
        }
      }
      return;
    }
    const ppm = ppmAt(p.y);
    let move = p.speed * ppm * dt;
    p.phase = (p.phase + (p.speed * dt) / (1.45 * LOOKS[p.look].height)) % 1;
    while (move > 0 && p.seg < p.path.length - 1) {
      const [tx, ty] = p.path[p.seg + 1];
      const dx = tx - p.x;
      const dy = ty - p.y;
      const d = Math.hypot(dx, dy);
      if (Math.abs(dy) > Math.abs(dx) * 0.55) p.view = dy < 0 ? "back" : "front";
      else {
        p.view = "side";
        p.dir = dx >= 0 ? 1 : -1;
      }
      if (d <= move) {
        p.x = tx;
        p.y = ty;
        move -= d;
        p.seg++;
      } else {
        p.x += (dx / d) * move;
        p.y += (dy / d) * move;
        move = 0;
      }
    }
    if (p.fadeIn) p.opacity = Math.min(1, p.opacity + dt * 1.6);
    if (p.enter && p.seg >= p.path.length - 2) {
      const [tx, ty] = p.path[p.path.length - 1];
      const d = Math.hypot(tx - p.x, ty - p.y);
      p.opacity = Math.min(p.opacity, clamp(d / 9, 0, 1));
    }
    if (p.seg >= p.path.length - 1) p.dead = true;
  }

  // Matahari ada di atas-belakang gedung: bayangan jatuh ke arah penonton
  const sun = { ped: 0, veh: 0, cot: 0, x: 0 };
  function updateSun() {
    const e = Math.max(atm.sunElev, 8);
    const k = sm.sunVis * (1 - sm.fog) * 0.5;
    // Saat matahari rendah, trotoar & jalan ikut teduh oleh gedung
    sun.ped = k * clamp((atm.sunElev - 22) / 16, 0, 1);
    sun.veh = k * clamp((atm.sunElev - 12) / 14, 0, 1);
    sun.cot = Math.min(2.2, 1 / Math.tan((e * Math.PI) / 180));
    sun.x = atm.sunX * IMG_W;
  }
  function castShadow(mesh: Ped["refl"], x: number, y: number, w: number, h: number, below: number, opacity: number) {
    const u = mesh.material.uniforms;
    const len = 0.07 + sun.cot * 0.15;
    const away = clamp((x - sun.x) / 700, -1, 1) * (0.1 + sun.cot * 0.5) * h;
    u.uShadow.value = 1;
    u.uOpacity.value = opacity;
    u.uShear.value = -away / w;
    mesh.position.set(x, -(y - below * len), 0);
    mesh.scale.set(w, h * len, 1);
    mesh.renderOrder = 60;
  }

  function renderPed(p: Ped, light: RGB, fogAmt: number, wetK: number) {
    const ppm = ppmAt(p.y);
    const m = p.mesh.material.uniforms;
    let frame = 0;
    const step = Math.floor(p.phase * FRONT_FRAMES) % FRONT_FRAMES;
    if (p.view === "side") frame = p.idle ? 0 : Math.floor(p.phase * SIDE_FRAMES) % SIDE_FRAMES;
    else if (p.view === "front") frame = SIDE_FRAMES + (p.idle ? 0 : step);
    else frame = SIDE_FRAMES + FRONT_FRAMES + step;
    let w: number;
    let h: number;
    let ox = 0;
    if (p.kind === "wheelchair") {
      const f = Math.floor(p.phase * WC_FRAMES) % WC_FRAMES;
      m.uFrame.value.set(f / WC_FRAMES, 1 - (p.wc + 1) / 3, 1 / WC_FRAMES, 1 / 3);
      w = (WC_W / FRAME_PPM) * ppm;
      h = (FRAME_H / FRAME_PPM) * ppm;
      ox = ((WC_W / 2 - WC_ORIGIN) / FRAME_PPM) * ppm * (p.dir >= 0 ? 1 : -1);
    } else {
      const rows = LOOKS.length;
      m.uFrame.value.set(frame / FRAMES_PER_LOOK, 1 - (p.look + 1) / rows, 1 / FRAMES_PER_LOOK, 1 / rows);
      w = (FRAME_W / FRAME_PPM) * ppm;
      h = (FRAME_H / FRAME_PPM) * ppm;
    }
    const below = ((FRAME_H - GROUND_Y) / FRAME_PPM) * ppm;
    const flip = p.view === "side" && p.dir < 0 ? 1 : 0;
    m.uFlip.value = flip;
    m.uLight.value.set(light[0], light[1], light[2]);
    m.uFogAmt.value = fogAmt;
    m.uOpacity.value = p.opacity;
    p.mesh.position.set(p.x + ox, -(p.y + below), 0);
    p.mesh.scale.set(w, h, 1);
    p.mesh.renderOrder = 100 + p.y;

    const r = p.refl.material.uniforms;
    const sunK = wetK > 0.12 ? 0 : sun.ped;
    p.refl.visible = wetK > 0.12 || sunK > 0.03;
    if (sunK > 0.03) {
      r.uFrame.value.copy(m.uFrame.value);
      r.uFlip.value = flip;
      castShadow(p.refl, p.x + ox, p.y, w, h, below, sunK * p.opacity);
    } else if (p.refl.visible) {
      r.uShadow.value = 0;
      r.uShear.value = 0;
      r.uFrame.value.copy(m.uFrame.value);
      r.uFlip.value = flip;
      r.uLight.value.copy(m.uLight.value);
      r.uFogAmt.value = fogAmt;
      r.uOpacity.value = p.opacity * wetK;
      p.refl.position.set(p.x + ox, -(p.y + below * 0.2), 0);
      p.refl.scale.set(w, h, 1);
      p.refl.renderOrder = 60;
    }
    if (p.umb) {
      const u = p.umb.material.uniforms;
      const s = LOOKS[p.look].height;
      const uw = (UMB_W / 88) * 0.98 * ppm;
      const uh = (UMB_H / 88) * 0.98 * ppm;
      u.uLight.value.copy(m.uLight.value);
      u.uFogAmt.value = fogAmt;
      u.uOpacity.value = p.opacity;
      u.uFlip.value = flip;
      const side = p.view === "side" ? (p.dir >= 0 ? 0.08 : -0.08) : 0.1;
      p.umb.position.set(p.x + side * ppm, -(p.y - 0.98 * s * ppm), 0);
      p.umb.scale.set(uw, uh, 1);
      p.umb.renderOrder = 100 + p.y + 0.05;
    }
  }

  function killPed(p: Ped) {
    disposeMesh(p.mesh);
    disposeMesh(p.refl);
    if (p.umb) disposeMesh(p.umb);
  }

  // ------------------------------------------------------------ kendaraan
  function pickKind(lane: number): VehicleKind {
    const r = Math.random();
    if (r < 0.46) return "motor";
    if (r < 0.66) return "mpv";
    if (r < 0.76) return "hatch";
    if (r < 0.86) return "angkot";
    if (r < 0.94) return "pickup";
    return lane === 0 || Math.random() < 0.4 ? "ambulance" : "mpv";
  }

  function spawnVehicle(lane: number): boolean {
    const L = LANES[lane];
    const kind = pickKind(lane);
    const wantMirror = L.dir < 0;
    const pool = variantPool[kind].filter((e) => !e.v.mirrored || wantMirror);
    const textPool = pool.filter((e) => Boolean(e.v.mirrored) === wantMirror);
    const { v: variant, tex } = pick(kind === "angkot" || kind === "ambulance" ? textPool : pool);
    const spec = variant.spec;
    const ppm = ppmAt(L.base);
    const startX = L.dir > 0 ? -spec.len * ppm * 0.7 - 30 : IMG_W + spec.len * ppm * 0.7 + 30;
    for (const o of vehs) {
      if (o.lane !== lane) continue;
      const half = (o.variant.spec.len * ppm) / 2;
      if (Math.abs(o.x - startX) < half + spec.len * ppm + 2.5 * ppm) return false;
    }
    const body = new THREE.Mesh(gBottom, spriteMat(tex));
    const refl = new THREE.Mesh(gTop, spriteMat(tex, true));
    refl.visible = false;
    scene.add(body);
    scene.add(refl);
    const wheels = spec.wheels.map(() => {
      const wm = new THREE.Mesh(gCenter, spriteMat(textures.wheels));
      wm.material.uniforms.uFrame.value.set(spec.wheelTile / WHEEL_TILES, 0, 1 / WHEEL_TILES, 1);
      scene.add(wm);
      return wm;
    });
    const warm: [number, number, number] = [1.0, 0.93, 0.8];
    const red: [number, number, number] = [1.0, 0.1, 0.07];
    let dropX: number | null = null;
    if (L.dir > 0) {
      const p = kind === "ambulance" ? 0.85 : kind === "angkot" ? 0.32 : kind === "motor" ? 0.1 : 0.16;
      if (Math.random() < p) dropX = rand(812, 872);
    }
    const v0 = rand(spec.speed[0], spec.speed[1]);
    vehs.push({
      variant,
      lane,
      dir: L.dir,
      x: startX,
      v: v0,
      v0,
      wheelAng: 0,
      pitch: 0,
      dropX,
      dwell: 0,
      dropped: false,
      brake: false,
      body,
      refl,
      wheels,
      head: glow(warm, 1.2),
      beam: glow([1.0, 0.92, 0.75], 0.2),
      tail: glow(red, 1.0),
      headRefl: glow(warm, 0.2),
      tailRefl: glow(red, 0.2),
      beacons: kind === "ambulance" ? [glow([1, 0.12, 0.1], 1.5), glow([0.15, 0.35, 1], 1.5), glow([1, 0.2, 0.25], 0)] : [],
      dead: false,
    });
    return true;
  }

  function lightPhase() {
    // 0..14 hijau, 14..17 kuning, 17..28 merah
    const t = trafficT % 28;
    return t < 14 ? "green" : t < 17 ? "yellow" : "red";
  }

  function updateVehicles(dt: number) {
    const phase = lightPhase();
    for (let lane = 0; lane < 2; lane++) {
      const list = vehs.filter((v) => v.lane === lane).sort((a, b) => b.dir * b.x - a.dir * a.x);
      const ppm = ppmAt(LANES[lane].base);
      list.forEach((v, i) => {
        const half = (v.variant.spec.len * ppm) / 2;
        const front = v.x + v.dir * half;
        let gap = Infinity;
        if (i > 0) {
          const lead = list[i - 1];
          const leadRear = lead.x - lead.dir * (lead.variant.spec.len * ppm) / 2;
          gap = ((leadRear - front) * v.dir) / ppm;
        }
        let vt = Math.min(v.v0, Math.max(0, (gap - 2.0) * 1.15));
        if (lane === 0 && phase !== "green" && !v.dropX) {
          const dist = (STOP_LINE_X - front) / ppm;
          const canStop = phase === "red" || dist > 5;
          if (dist > -0.5 && canStop) vt = Math.min(vt, Math.max(0, (dist - 0.3) * 0.9));
        }
        if (v.dropX !== null) {
          const dist = ((v.dropX - v.x) * v.dir) / ppm;
          if (dist > -0.2) vt = Math.min(vt, Math.max(0, dist * 0.75));
          if (v.v < 0.08 && dist < 0.6) {
            v.dwell += dt;
            if (!v.dropped && v.dwell > 1.3) {
              v.dropped = true;
              dropPassengers(v);
            }
            const need = v.variant.kind === "ambulance" ? 9 : v.variant.kind === "motor" ? 3.5 : 5;
            if (v.dwell > need) v.dropX = null;
          }
        }
        const acc = vt > v.v ? 2.2 : 5.5;
        const dv = clamp(vt - v.v, -acc * dt, acc * dt);
        v.v += dv;
        v.pitch += (clamp((dv / Math.max(dt, 0.001)) * 0.0035, -0.016, 0.008) - v.pitch) * Math.min(1, dt * 5);
        v.brake = vt < v.v - 0.15 || (v.v < 0.25 && vt < 0.3);
        v.x += v.dir * v.v * ppm * dt;
        v.wheelAng += (v.v * dt) / v.variant.spec.wheelR;
        const off = v.dir > 0 ? v.x - half > IMG_W + 40 : v.x + half < -40;
        if (off) v.dead = true;
      });
    }
  }

  function dropPassengers(v: Veh) {
    const n = v.variant.kind === "motor" ? 1 : v.variant.kind === "ambulance" ? 1 : 1 + Math.floor(Math.random() * 2);
    const ppm = ppmAt(LANES[v.lane].base);
    for (let k = 0; k < n; k++) {
      const sx = v.x - v.dir * (0.6 + k * 0.7) * ppm * 0.6;
      const dx = doorX();
      if (v.variant.kind === "ambulance") {
        makePed({ kind: "wheelchair", wc: 2, look: MEDIC_LOOK, path: [[sx, CURB_Y], [sx + 30, 744], [dx, 717], [dx, DOOR_Y]], enter: true, fadeIn: true, speed: 1.1 });
      } else {
        makePed({ path: [[sx, CURB_Y], [sx + rand(-10, 30), 744], [dx, 717], [dx, DOOR_Y]], enter: true, fadeIn: true });
      }
    }
  }

  function renderVehicle(v: Veh, lampsDark: number, wetK: number, fogAmt: number) {
    const spec = v.variant.spec;
    const ppm = ppmAt(LANES[v.lane].base);
    const cy = laneY(v.lane, v.x);
    const size = vehicleSpriteSize(spec);
    const flip = v.dir < 0 && !v.variant.mirrored ? 1 : 0;
    const wheelFlip = v.dir < 0 ? 1 : 0;
    const L = lightAt(v.x, cy);
    const lampK = lampLevel * (0.12 + 0.88 * (1 - sm.day)) * 1.15;
    const light: RGB = [
      sm.ambient[0] + flash * 0.55 + L[0] * lampK,
      sm.ambient[1] + flash * 0.6 + L[1] * lampK,
      sm.ambient[2] + flash * 0.8 + L[2] * lampK,
    ];
    const order = 100 + cy;
    const b = v.body.material.uniforms;
    b.uFlip.value = flip;
    b.uLight.value.set(light[0], light[1], light[2]);
    b.uFogAmt.value = fogAmt;
    v.body.position.set(v.x, -(cy + size.bottom * ppm), 0);
    v.body.scale.set(size.w * ppm, size.h * ppm, 1);
    v.body.rotation.z = -Math.atan(laneSlope(v.lane, v.x)) + v.pitch * v.dir;
    v.body.renderOrder = order;

    const r = v.refl.material.uniforms;
    const sunK = wetK > 0.12 ? 0 : sun.veh;
    v.refl.visible = wetK > 0.12 || sunK > 0.03;
    v.refl.rotation.z = v.body.rotation.z;
    if (sunK > 0.03) {
      r.uFlip.value = flip;
      castShadow(v.refl, v.x, cy, size.w * ppm, size.h * ppm, size.bottom * ppm, sunK);
    } else if (v.refl.visible) {
      r.uShadow.value = 0;
      r.uShear.value = 0;
      r.uFlip.value = flip;
      r.uLight.value.copy(b.uLight.value);
      r.uFogAmt.value = fogAmt;
      r.uOpacity.value = wetK;
      v.refl.position.set(v.x, -(cy - size.bottom * ppm), 0);
      v.refl.scale.set(size.w * ppm, size.h * ppm, 1);
      v.refl.renderOrder = 60;
    }

    spec.wheels.forEach((wx, i) => {
      const wm = v.wheels[i];
      const px = v.x + v.dir * (wx - spec.len / 2) * ppm;
      const wy = laneY(v.lane, px) - spec.wheelR * ppm;
      const u = wm.material.uniforms;
      u.uLight.value.copy(b.uLight.value);
      u.uFogAmt.value = fogAmt;
      u.uFlip.value = wheelFlip;
      wm.position.set(px, -wy, 0);
      const d = spec.wheelR * 2 * ppm * 1.02;
      wm.scale.set(d, d, 1);
      wm.rotation.z = -v.wheelAng * v.dir;
      // Roda motor di belakang garpu, sepatbor, dan knalpot
      wm.renderOrder = order + (spec.kind === "motor" ? -0.05 : 0.1);
    });

    const night = 1 - sm.day;
    const headOn = v.variant.kind === "motor" ? 0.25 + night : lampsDark;
    const hx = v.x + v.dir * (spec.head[0] - spec.len / 2) * ppm;
    const hy = cy - spec.head[1] * ppm;
    const tx = v.x + v.dir * (spec.tail[0] - spec.len / 2) * ppm;
    const ty = cy - spec.tail[1] * ppm;
    // Di atas badan sendiri, tetapi tertutup kendaraan yang lebih dekat
    const go = order + 0.5;
    const fogDim = 1 - fogAmt * 0.5;
    setGlow(v.head, hx, hy, 0.9 * ppm, 0.6 * ppm, headOn * 0.9 * fogDim, go);
    const beamX = hx + v.dir * 1.9 * ppm;
    setGlow(v.beam, beamX, laneY(v.lane, beamX) - 0.04 * ppm, 5.2 * ppm, 0.6 * ppm, lampsDark * 0.2 * night, go - 0.2);
    const tailK = lampsDark * 0.55 + (v.brake ? 0.55 + lampsDark * 0.6 : 0);
    setGlow(v.tail, tx, ty, 0.6 * ppm, 0.45 * ppm, tailK * fogDim, go);
    setGlow(v.headRefl, hx, cy + 0.85 * ppm, 0.35 * ppm, 1.9 * ppm, headOn * wetK * 0.45, go - 0.3);
    setGlow(v.tailRefl, tx, cy + 0.85 * ppm, 0.3 * ppm, 1.6 * ppm, tailK * wetK * 0.4, go - 0.3);

    if (v.beacons.length && spec.beacon) {
      const bt = simTime * 3.2;
      const ph = bt % 1;
      const strobe = (on: number) => (ph > on && ph < on + 0.1) || (ph > on + 0.16 && ph < on + 0.26) ? 1 : 0;
      const red = strobe(0);
      const blue = strobe(0.5);
      const bx = v.x + v.dir * (spec.beacon[0] - spec.len / 2) * ppm;
      const by = cy - spec.beacon[1] * ppm;
      const k = 0.55 + night * 0.9;
      setGlow(v.beacons[0], bx - v.dir * 0.2 * ppm, by, 1.2 * ppm, 0.7 * ppm, red * k, go + 0.1);
      setGlow(v.beacons[1], bx + v.dir * 0.2 * ppm, by, 1.2 * ppm, 0.7 * ppm, blue * k, go + 0.1);
      const amb = v.beacons[2];
      amb.mesh.material.uniforms.uColor.value.set(red ? 1 : 0.15, red ? 0.12 : 0.3, red ? 0.12 : 1);
      setGlow(amb, v.x, cy - 1.2 * ppm, 12 * ppm, 5 * ppm, (red || blue ? 1 : 0) * night * 0.22, 2900);
    }
  }

  function killVeh(v: Veh) {
    disposeMesh(v.body);
    disposeMesh(v.refl);
    v.wheels.forEach(disposeMesh);
    [v.head, v.beam, v.tail, v.headRefl, v.tailRefl, ...v.beacons].forEach((g) => disposeMesh(g.mesh));
  }

  // ------------------------------------------------------------ penutup kucing
  type Sprite = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  let coverDirty = false;

  /** Gambar ulang di atas kucing semua yang berdiri lebih dekat ke penonton. */
  function coverCat() {
    const el = catCover.canvas;
    const box = el?.getBoundingClientRect();
    if (!el || !box || box.width < 1) return;
    const r = canvas.width / Math.max(1, canvas.clientWidth);
    const k = canvas.width / (camera.right - camera.left); // px kanvas per px foto
    const w = Math.ceil(box.width * r);
    const h = Math.ceil(box.height * r);
    const x0 = camera.left + (box.left * r) / k;
    const y0 = -camera.top + (box.top * r) / k;
    const x1 = x0 + w / k;
    const y1 = y0 + h / k;
    const catY = groundY(CAT_Y, (x0 + x1) / 2);

    const front: Array<[Sprite, number]> = []; // [sprite, jangkar: 0 bawah, 0.5 tengah]
    const add = (m: Sprite, anchor: number) => {
      const top = -m.position.y - m.scale.y * (1 - anchor);
      const half = m.scale.x / 2;
      if (m.position.x + half > x0 && m.position.x - half < x1 && top < y1 && top + m.scale.y > y0) front.push([m, anchor]);
    };
    for (const v of vehs) {
      if (v.dead) continue;
      add(v.body, 0);
      v.wheels.forEach((wm) => add(wm, 0.5));
    }
    for (const p of peds) {
      if (p.dead || p.y <= catY) continue;
      add(p.mesh, 0);
      if (p.umb) add(p.umb, 0);
    }
    if (!front.length && !coverDirty) return;
    const c = el.getContext("2d");
    if (!c) return;
    if (el.width !== w || el.height !== h) {
      el.width = w;
      el.height = h;
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = "source-over";
    c.globalAlpha = 1;
    c.clearRect(0, 0, w, h);
    coverDirty = front.length > 0;
    if (!coverDirty) return;
    // Siluet dulu, lalu isi dengan piksel adegan yang baru saja dirender
    for (const [m, anchor] of front) {
      const u = m.material.uniforms;
      const img = (u.map.value as THREE.Texture).image as HTMLCanvasElement;
      const f = u.uFrame.value as THREE.Vector4;
      const { x: sw, y: sh } = m.scale;
      c.setTransform(k, 0, 0, k, (m.position.x - x0) * k, (-m.position.y - y0) * k);
      c.rotate(-m.rotation.z);
      if (u.uFlip.value > 0.5) c.scale(-1, 1);
      c.globalAlpha = u.uOpacity.value;
      c.drawImage(img, f.x * img.width, (1 - f.y - f.w) * img.height, f.z * img.width, f.w * img.height, -sw / 2, -sh * (1 - anchor), sw, sh);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-in";
    c.drawImage(canvas, box.left * r, box.top * r, w, h, 0, 0, w, h);
  }

  // ------------------------------------------------------------ petir
  function drawBolt() {
    const c = boltCtx;
    c.clearRect(0, 0, boltCanvas.width, boltCanvas.height);
    const branch = (x: number, y: number, len: number, w: number, depth: number) => {
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(x, y);
      let cx = x;
      let cy = y;
      for (let i = 0; i < len; i++) {
        cx += rand(-14, 14);
        cy += rand(8, 18);
        c.lineTo(cx, cy);
        if (depth < 2 && Math.random() < 0.12) {
          c.stroke();
          branch(cx, cy, Math.floor(len * 0.4), w * 0.5, depth + 1);
          c.lineWidth = w;
          c.beginPath();
          c.moveTo(cx, cy);
        }
      }
      c.stroke();
    };
    c.strokeStyle = "rgba(220,230,255,0.95)";
    c.shadowColor = "rgba(150,170,255,1)";
    c.shadowBlur = 14;
    c.lineCap = "round";
    const x0 = Math.random() < 0.5 ? rand(60, 300) : rand(520, 780);
    branch(x0, 0, 16, 2.2, 0);
    textures.bolt.needsUpdate = true;
  }

  // ------------------------------------------------------------ ukuran & kamera
  let quality = rsi.settings.quality;
  function resize() {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    // Foto aslinya hanya 1659 px: di atas ~2 MP yang bertambah tajam hanya orang,
    // kendaraan, dan hiasan, sedangkan beban GPU naik sebanding jumlah piksel.
    quality = rsi.settings.quality;
    const q = QUALITY[quality];
    const maxDpr = Math.min(window.devicePixelRatio || 1, q.dpr, Math.sqrt(q.pixels / (w * h)));
    renderer.setPixelRatio(Math.max(quality === "hemat" ? 0.35 : 0.5, maxDpr));
    renderer.setSize(w, h, false);
    const view = photoView(w, h);
    camera.left = view.x;
    camera.right = view.x + view.w;
    camera.top = -view.y;
    camera.bottom = -(view.y + view.h);
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(() => {
    resize();
    // Mengubah ukuran mengosongkan kanvas; saat jeda tidak ada frame berikutnya
    if (sm.ready) {
      renderer.render(scene, camera);
      coverCat();
    }
  });
  ro.observe(canvas);
  resize();

  // ------------------------------------------------------------ loop
  let raf = 0;
  let last = performance.now();
  let lastRender = 0;
  let paused = false;
  let disposed = false;

  // Prioritaskan input: saat pengguna klik/mengetik di widget, adegan
  // diturunkan ke ~12 fps sebentar supaya main thread & GPU lega.
  let interactUntil = 0;
  const onInteract = () => {
    interactUntil = performance.now() + 900;
  };
  const isTyping = () => {
    const a = document.activeElement;
    return a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement;
  };
  window.addEventListener("pointerdown", onInteract, { capture: true, passive: true });
  window.addEventListener("keydown", onInteract, { capture: true, passive: true });
  window.addEventListener("wheel", onInteract, { capture: true, passive: true });

  function frame(now: number) {
    raf = 0;
    if (disposed || paused) return;
    raf = requestAnimationFrame(frame);
    if (quality !== rsi.settings.quality) resize();
    const target = QUALITY[quality].fps;
    const fps = now < interactUntil ? 12 : isTyping() ? Math.min(20, target) : target;
    const minDt = 1000 / fps - 2;
    if (now - lastRender < minDt) return;
    lastRender = now;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    step(dt);
    renderer.render(scene, camera);
    coverCat();
  }

  function step(dt: number) {
    simTime += dt;
    const s = rsi.settings;
    const date = new Date();

    // jam tampilan: transisi "time-lapse" saat mode berubah
    const th = targetHour(dt);
    if (displayHour < 0 || s.time === "demo" || s.time === "auto") {
      if (displayHour < 0 || s.time === "demo") displayHour = th;
      else {
        let d = th - displayHour;
        if (d > 12) d -= 24;
        if (d < -12) d += 24;
        displayHour = (displayHour + clamp(d, -dt * 8, dt * 8) + 24) % 24;
      }
    } else {
      let d = th - displayHour;
      if (d > 12) d -= 24;
      if (d < -12) d += 24;
      displayHour = (displayHour + clamp(d, -dt * 8, dt * 8) + 24) % 24;
    }

    const weather = currentWeather();
    atm = computeAtmosphere(date, displayHour, s.lat, s.lon, weather);
    const k = sm.ready ? 1 - Math.exp(-dt * 1.4) : 1;
    if (!sm.ready) {
      // Dibuka saat hujan: jalan langsung basah, tidak menunggu 20 detik
      sm.rain = atm.rain;
      sm.fog = atm.fog;
      sm.cover = atm.cloudCover;
      if (atm.rain > 0.2) wet = 1;
    }
    sm.ready = true;
    smoothRGB(sm.zenith, atm.zenith, k);
    smoothRGB(sm.horizon, atm.horizon, k);
    smoothRGB(sm.ambient, atm.ambient, k);
    smoothRGB(sm.sun, atm.sunColor, k);
    smoothRGB(sm.lit, atm.cloudLit, k);
    smoothRGB(sm.shadow, atm.cloudShadow, k);
    smoothRGB(sm.fogColor, atm.fogColor, k);
    sm.sat += (atm.saturation - sm.sat) * k;
    sm.contrast += (atm.contrast - sm.contrast) * k;
    sm.stars += (atm.stars - sm.stars) * k;
    sm.cover += (atm.cloudCover - sm.cover) * k * 0.6;
    sm.cloudSpeed += (atm.cloudSpeed - sm.cloudSpeed) * k;
    sm.sunVis += (atm.sunVis - sm.sunVis) * k;
    sm.moonVis += (atm.moonVis - sm.moonVis) * k;
    sm.rain += (atm.rain - sm.rain) * k * 0.7;
    sm.fog += (atm.fog - sm.fog) * k * 0.6;
    sm.day += (atm.day - sm.day) * k;
    smoothRGB(sm.key, atm.key, k);
    smoothRGB(sm.gradeLo, atm.gradeLo, k);
    smoothRGB(sm.gradeHi, atm.gradeHi, k);
    sm.keySide += (atm.keySide - sm.keySide) * k;
    sm.glowLow += (atm.glowLow - sm.glowLow) * k;
    sm.cloudSh += (atm.cloudShadowAmt - sm.cloudSh) * k;

    if (sm.rain > 0.2) wet = Math.min(1, wet + dt / 20);
    else wet = Math.max(0, wet - dt / 90);

    // lampu RS
    const autoOn = atm.sunElev < 4 || (atm.rain > 0.5 && atm.sunElev < 14) || (atm.fog > 0.4 && atm.sunElev < 10);
    const want = s.lights === "on" ? true : s.lights === "off" ? false : autoOn;
    if (lampTarget === null) {
      lampTarget = want;
      lampAge = 100;
      lampLevel = want ? 1 : 0;
    } else if (want !== lampTarget) {
      lampTarget = want;
      lampAge = 0;
    }
    lampAge += dt;
    if (lampTarget) {
      lampLevel = lampAge < 0.55 ? (Math.sin(lampAge * 90) > 0.2 ? 0.75 : 0.15) * Math.min(1, lampAge * 3) : Math.min(1, lampLevel + dt * 4);
    } else {
      lampLevel = Math.max(0, lampLevel - dt * 3.5);
    }

    // petir
    if (atm.lightning) {
      nextStrike -= dt;
      if (nextStrike < 0) {
        nextStrike = rand(5, 16);
        flash = 1;
        if (Math.random() < 0.7) {
          drawBolt();
          boltLevel = 1;
        }
      }
    }
    const flashVal = flash > 0 ? flash * (0.6 + 0.4 * Math.sin(simTime * 60)) : 0;
    flash = Math.max(0, flash - dt * 3.2);
    boltLevel = Math.max(0, boltLevel - dt * 4.5);

    const pxPerPhoto = canvas.width / (camera.right - camera.left);
    fireworks.update(dt, fireworksLevel(date), pxPerPhoto);

    // Pagi & sore burung sering melintas, siang jarang, malam & hujan tidak ada
    const h = displayHour;
    const calm = sm.rain < 0.15 && sm.fog < 0.5 && sm.day > 0.25;
    const flocking = (h > 5 && h < 8.5) || (h > 15.5 && h < 18.3);
    birds.update(dt, calm ? (flocking ? 24 : 150) : 0, sm.day);

    trafficT += dt;
    const tp = lightPhase();

    const u = baseUniforms;
    u.uTime.value = simTime;
    u.uFwOn.value = fireworks.lightPos.some((p) => p.z > 0) ? 1 : 0;
    u.uZenith.value.copy(v3(sm.zenith));
    u.uHorizon.value.copy(v3(sm.horizon));
    u.uAmbient.value.copy(v3(sm.ambient));
    u.uSunColor.value.copy(v3(sm.sun));
    u.uCloudLit.value.copy(v3(sm.lit));
    u.uCloudShadow.value.copy(v3(sm.shadow));
    u.uFogColor.value.copy(v3(sm.fogColor));
    u.uSat.value = sm.sat;
    u.uKey.value.copy(v3(sm.key));
    u.uKeySide.value = sm.keySide;
    u.uGlowLow.value = sm.glowLow;
    u.uCloudSh.value = sm.cloudSh;
    u.uGradeLo.value.copy(v3(sm.gradeLo));
    u.uGradeHi.value.copy(v3(sm.gradeHi));
    u.uContrast.value = sm.contrast;
    u.uStars.value = sm.stars;
    u.uCloudCover.value = sm.cover;
    u.uCloudSpeed.value = sm.cloudSpeed;
    u.uSunPos.value.set(atm.sunX * IMG_W, atm.sunY);
    u.uSunVis.value = sm.sunVis;
    u.uMoonPos.value.set(atm.moonX * IMG_W, atm.moonY);
    u.uMoonPhase.value = atm.moonPhase;
    u.uMoonVis.value = sm.moonVis;
    u.uLamp.value = lampLevel;
    u.uLampDir.value = lampTarget ? 1 : 0;
    u.uLampAge.value = lampAge;
    u.uDay.value = sm.day;
    u.uWet.value = wet;
    u.uRain.value = sm.rain;
    u.uFog.value = sm.fog;
    u.uFlash.value = flashVal;
    u.uBolt.value = boltLevel;
    u.uTraffic.value.set(tp === "red" ? 1 : 0, tp === "yellow" ? 1 : 0, tp === "green" ? 1 : 0);
    rainUniforms.uRain.value = sm.rain;
    rainMesh.visible = sm.rain > 0.02;
    const tint = 0.35 + sm.day * 0.45 + lampLevel * (1 - sm.day) * 0.2;
    rainUniforms.uTint.value.set(tint * 0.92, tint * 0.96, tint);
    shared.uSat.value = sm.sat;
    shared.uFogColor.value.copy(v3(sm.fogColor));

    // ---- simulasi
    const hour = displayHour;
    const cm = crowdMul();
    ensureGuard(s.people);
    if (s.people) {
      const maxPeds = Math.round(9 * cm) + 1;
      const rate = busyness(hour) * cm * (sm.rain > 0.5 ? 0.6 : 1) * 0.42;
      pedTimer -= dt * rate;
      if (pedTimer <= 0) {
        pedTimer = rand(0.6, 1.6);
        if (peds.filter((p) => !p.idle).length < maxPeds) spawnPedestrian();
      }
    } else {
      peds.forEach((p) => (p.dead = true));
    }
    if (s.vehicles) {
      const traffic = (0.35 + busyness(hour) * 0.75) * (0.6 + cm * 0.4);
      for (let lane = 0; lane < 2; lane++) {
        laneTimers[lane] -= dt * traffic;
        if (laneTimers[lane] <= 0) {
          laneTimers[lane] = spawnVehicle(lane) ? rand(2.2, 6.5) : 0.8;
        }
      }
      updateVehicles(dt);
    } else {
      vehs.forEach((v) => (v.dead = true));
    }
    peds.forEach((p) => updatePed(p, dt));
    // Sensor pintu: terbuka saat ada orang di depannya, menutup pelan sesudahnya
    if (peds.some((p) => !p.idle && !p.dead && Math.abs(p.x - DOOR_X) < 62 && p.y < 730)) doorHold = 1.1;
    doorHold = Math.max(0, doorHold - dt);
    doorLevel += clamp((doorHold > 0 ? 1 : 0) - doorLevel, -dt * 0.9, dt * 1.6);
    baseUniforms.uDoor.value = doorLevel * doorLevel * (3 - 2 * doorLevel);
    baseUniforms.uWind.value = 0.75 + sm.rain * 0.9 + (atm.lightning ? 0.7 : 0);
    updateSun();
    const decorLamp = lampLevel * (0.12 + 0.88 * (1 - sm.day));
    decor.update(dt, season, seasonYear, hijriYear, {
      ambient: u.uAmbient.value,
      fogColor: u.uFogColor.value,
      fog: sm.fog * 0.5,
      lampK: decorLamp,
      on: decorLamp,
      sat: sm.sat,
      wind: baseUniforms.uWind.value,
    });

    // ---- render entitas
    const lampsDark = clamp((0.7 - sm.day) / 0.4, 0, 1) + (sm.rain > 0.4 ? 0.5 : 0) + sm.fog * 0.6;
    const lampsDarkC = clamp(lampsDark, 0, 1);
    const lampK = lampLevel * (0.12 + 0.88 * (1 - sm.day)) * 1.15;
    const reflK = wet * clamp(0.35 + (1 - sm.day) * 0.65, 0, 1);
    for (let i = peds.length - 1; i >= 0; i--) {
      const p = peds[i];
      if (p.dead) {
        killPed(p);
        peds.splice(i, 1);
        continue;
      }
      const L = lightAt(p.x, Math.max(p.y, 712));
      const light: RGB = [
        sm.ambient[0] + flashVal * 0.55 + L[0] * lampK,
        sm.ambient[1] + flashVal * 0.6 + L[1] * lampK,
        sm.ambient[2] + flashVal * 0.8 + L[2] * lampK,
      ];
      renderPed(p, light, sm.fog * 0.55, reflK);
    }
    for (let i = vehs.length - 1; i >= 0; i--) {
      const v = vehs[i];
      if (v.dead) {
        killVeh(v);
        vehs.splice(i, 1);
        continue;
      }
      const fogAmt = sm.fog * (v.lane === 0 ? 0.45 : 0.3);
      renderVehicle(v, lampsDarkC, reflK, fogAmt);
    }

    statusTimer -= dt;
    if (statusTimer <= 0) {
      statusTimer = 0.5;
      updateSeason(date);
      const st = rsi.status;
      const isNight = sm.day < 0.4;
      if (st.isNight !== isNight) st.isNight = isNight;
      if (st.weather !== weather.kind) st.weather = weather.kind;
      if (st.lampsOn !== lampTarget) st.lampsOn = Boolean(lampTarget);
      if (st.phaseLabel !== atm.phaseLabel) st.phaseLabel = atm.phaseLabel;
      if (Math.abs(st.hour - displayHour) > 0.01) st.hour = displayHour;
    }
  }

  const onVisibility = () => {
    if (document.hidden) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    } else if (!paused && !raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };
  document.addEventListener("visibilitychange", onVisibility);

  // render pertama langsung (tanpa menunggu loop) agar tidak ada layar kosong
  step(0.016);
  renderer.render(scene, camera);
  raf = requestAnimationFrame(frame);

  return {
    setPaused(p: boolean) {
      paused = p;
      if (!p && !raf && !disposed && !document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    },
    dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointerdown", onInteract, { capture: true });
      window.removeEventListener("keydown", onInteract, { capture: true });
      window.removeEventListener("wheel", onInteract, { capture: true });
      peds.forEach(killPed);
      vehs.forEach(killVeh);
      Object.values(textures).forEach((t) => t.dispose());
      Object.values(variantPool).forEach((arr) => arr.forEach((e) => e.tex.dispose()));
      fireworks.dispose();
      birds.dispose();
      decor.dispose();
      baseMat.dispose();
      rainMat.dispose();
      gFull.dispose();
      gBottom.dispose();
      gTop.dispose();
      gCenter.dispose();
      renderer.dispose();
    },
  };
}
