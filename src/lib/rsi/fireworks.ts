// Kembang api tema RSI: percikan dihitung di GPU (posisi analitis), hanya
// tampak di area langit sehingga selalu berada di belakang gedung.
import * as THREE from "three";
import type { RGB } from "./atmosphere";

const SLOTS = 14;
const SPARKS = 110;
const TRAIL = 9;
const LAG = 0.026; // jeda antar titik ekor (detik)
const PER_SLOT = SPARKS * TRAIL;
const TOTAL = SLOTS * PER_SLOT;
export const FW_LIGHTS = 3;

const COLORS: RGB[] = [
  [0.25, 1.0, 0.5], // hijau RSI
  [1.0, 0.72, 0.25],
  [1.0, 0.42, 0.12],
  [1.0, 0.22, 0.28],
  [0.35, 0.6, 1.0],
  [0.85, 0.45, 1.0],
  [1.0, 0.92, 0.75],
];

const vert = /* glsl */ `
attribute vec2 aVel;
attribute vec3 aColor;
attribute vec4 aTime; // lahir, umur, hambatan, gravitasi
attribute vec2 aMisc; // jeda ekor, ukuran
uniform float uTime;
uniform float uPx;
uniform vec2 uRes;
varying vec3 vColor;
varying vec2 vPhotoUv;
void main() {
  float age = uTime - aTime.x - aMisc.x * ${LAG};
  float k = age / aTime.y;
  if (age < 0.0 || k >= 1.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  vec2 p = position.xy + aVel * (1.0 - exp(-aTime.z * age)) / aTime.z;
  p.y += 0.5 * aTime.w * age * age;
  float twinkle = mix(1.0, 0.55 + 0.45 * sin(uTime * 38.0 + position.x + aVel.x * 3.1), smoothstep(0.5, 0.8, k));
  float fade = pow(1.0 - k, 1.4) * (1.0 - aMisc.x * 0.1) * twinkle;
  vColor = mix(aColor, vec3(1.0, 0.95, 0.85), 0.75 * exp(-age * 5.0)) * fade;
  vPhotoUv = vec2(p.x / uRes.x, 1.0 - p.y / uRes.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x, -p.y, 0.0, 1.0);
  gl_PointSize = max(1.5, aMisc.y * uPx * (1.0 - aMisc.x * 0.06));
}
`;

const frag = /* glsl */ `
uniform sampler2D tMaskA;
varying vec3 vColor;
varying vec2 vPhotoUv;
void main() {
  float r2 = dot(gl_PointCoord - 0.5, gl_PointCoord - 0.5) * 4.0;
  float g = exp(-r2 * 8.0) * 1.7 + exp(-r2 * 2.4) * 0.45 * (1.0 - smoothstep(0.6, 1.0, r2));
  gl_FragColor = vec4(vColor * g * texture2D(tMaskA, vPhotoUv).r, 1.0);
}
`;

interface Rocket {
  t: number;
  x: number;
  y: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

export function createFireworks(scene: THREE.Scene, maskA: THREE.Texture, res: THREE.Vector2) {
  const geo = new THREE.BufferGeometry();
  const mk = (n: number) => new THREE.BufferAttribute(new Float32Array(TOTAL * n), n).setUsage(THREE.DynamicDrawUsage);
  const attrs = { position: mk(3), aVel: mk(2), aColor: mk(3), aTime: mk(4), aMisc: mk(2) };
  for (const [name, a] of Object.entries(attrs)) geo.setAttribute(name, a);
  const uniforms = {
    uTime: { value: 0 },
    uPx: { value: 1 },
    uRes: { value: res },
    tMaskA: { value: maskA },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: vert,
    fragmentShader: frag,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 10; // di atas foto, di bawah orang & kendaraan
  points.visible = false;
  scene.add(points);

  /** x, y, kekuatan cahaya ledakan terbaru (menerangi fasad & jalan). */
  const lightPos = Array.from({ length: FW_LIGHTS }, () => new THREE.Vector3());
  const lightCol = Array.from({ length: FW_LIGHTS }, () => new THREE.Vector3());
  let nextLight = 0;

  const freeAt = new Array<number>(SLOTS).fill(0);
  let rockets: Rocket[] = [];
  let time = 0;
  let timer = 0.4;

  function fill(
    x: number,
    y: number,
    dur: number,
    spark: (i: number) => { vx: number; vy: number; c: RGB; life: number; drag: number; grav: number; size: number } | null,
  ) {
    const slot = freeAt.findIndex((t) => t <= time);
    if (slot < 0) return;
    freeAt[slot] = time + dur + TRAIL * LAG;
    const base = slot * PER_SLOT;
    for (let i = 0; i < SPARKS; i++) {
      const s = spark(i);
      for (let j = 0; j < TRAIL; j++) {
        const n = base + i * TRAIL + j;
        attrs.position.setXYZ(n, x, y, 0);
        if (!s) {
          attrs.aTime.setXYZW(n, -100, 0.001, 1, 0);
          continue;
        }
        attrs.aVel.setXY(n, s.vx, s.vy);
        attrs.aColor.setXYZ(n, s.c[0], s.c[1], s.c[2]);
        attrs.aTime.setXYZW(n, time, s.life, s.drag, s.grav);
        attrs.aMisc.setXY(n, j, s.size);
      }
    }
    for (const a of Object.values(attrs)) {
      a.addUpdateRange(base * a.itemSize, PER_SLOT * a.itemSize);
      a.needsUpdate = true;
    }
  }

  function launch() {
    const x = rand(260, 1400);
    const y = rand(125, 290);
    const y0 = 500;
    const drag = 1.3;
    const rise = 1.15;
    const v = (y - y0) / ((1 - Math.exp(-drag * rise)) / drag);
    const drift = rand(-14, 14);
    fill(x - drift, y0, rise, (i) =>
      i < 3
        ? { vx: drift + rand(-2, 2), vy: v * rand(0.985, 1), c: [1, 0.75, 0.4], life: rise * 1.05, drag, grav: 0, size: 5 }
        : null,
    );
    rockets.push({ t: time + rise, x, y });
  }

  function burst(x: number, y: number) {
    const kind = pick(["bola", "bola", "duaWarna", "cincin", "willow"] as const);
    const main = kind === "willow" ? COLORS[1] : pick(COLORS);
    const second = pick(COLORS);
    const R = rand(125, 205);
    const drag = kind === "willow" ? 1.25 : 2.1;
    const life = kind === "willow" ? 3.1 : 2.2;
    const tilt = rand(0.3, 0.8);
    const spin = rand(0, Math.PI);
    fill(x, y, life, (i) => {
      let ux: number;
      let uy: number;
      let c = main;
      if (kind === "cincin") {
        const a = (i / SPARKS) * Math.PI * 2;
        const ex = Math.cos(a);
        const ey = Math.sin(a) * tilt;
        ux = ex * Math.cos(spin) - ey * Math.sin(spin);
        uy = ex * Math.sin(spin) + ey * Math.cos(spin);
      } else {
        // titik merata di permukaan bola, diproyeksikan ke layar
        const z = 1 - (2 * (i + 0.5)) / SPARKS;
        const a = i * 2.39996 + spin;
        const r = Math.sqrt(1 - z * z);
        const inner = kind === "duaWarna" && i % 3 === 0;
        const k = (inner ? 0.5 : 1) * rand(0.92, 1.05);
        if (inner) c = second;
        ux = Math.cos(a) * r * k;
        uy = z * k;
      }
      return { vx: ux * R * drag, vy: uy * R * drag, c, life: life * rand(0.75, 1), drag, grav: kind === "willow" ? 34 : 22, size: rand(7, 10) };
    });
    lightPos[nextLight].set(x, y, 1);
    lightCol[nextLight].set(main[0], main[1], main[2]);
    nextLight = (nextLight + 1) % FW_LIGHTS;
  }

  return {
    lightPos,
    lightCol,
    /** px = piksel layar per piksel foto; level 0 = tidak meluncurkan lagi. */
    update(dt: number, level: number, px: number) {
      const busy = rockets.length > 0 || freeAt.some((t) => t > time);
      points.visible = busy || level > 0;
      for (const p of lightPos) p.z = p.z < 0.01 ? 0 : p.z * Math.exp(-dt * 2.3);
      if (!points.visible) {
        // Mulai dari nol lagi supaya presisi waktu di GPU tetap terjaga
        if (time > 0) {
          time = 0;
          freeAt.fill(0);
          for (let i = 0; i < TOTAL; i++) attrs.aTime.setX(i, -100);
          attrs.aTime.addUpdateRange(0, TOTAL * 4);
          attrs.aTime.needsUpdate = true;
        }
        return;
      }
      time += dt;
      uniforms.uTime.value = time;
      uniforms.uPx.value = px;
      if (level > 0) {
        timer -= dt;
        if (timer <= 0) {
          timer = rand(0.6, 1.4) * (4.6 + (0.45 - 4.6) * Math.sqrt(level));
          launch();
        }
      }
      const due = rockets.filter((r) => r.t <= time);
      if (due.length) {
        rockets = rockets.filter((r) => r.t > time);
        due.forEach((r) => burst(r.x, r.y));
      }
    },
    dispose() {
      scene.remove(points);
      geo.dispose();
      mat.dispose();
    },
  };
}
