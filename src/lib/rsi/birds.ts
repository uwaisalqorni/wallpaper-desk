// Kawanan burung yang melintas di langit pagi dan sore, di belakang gedung & pohon.
import * as THREE from "three";

const MAX = 14;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

const vert = /* glsl */ `
uniform vec4 uBird[${MAX}]; // x, y, lebar sayap, fase kepak
uniform vec2 uRes;
attribute float aIndex;
varying vec2 vQ;
varying vec2 vPhoto;
varying float vPhase;
void main() {
  vec4 b = uBird[int(aIndex + 0.5)];
  vQ = position.xy;
  vPhase = b.w;
  vec2 p = b.xy + position.xy * b.z * vec2(0.5, -0.5);
  vPhoto = p / uRes;
  gl_Position = projectionMatrix * viewMatrix * vec4(p.x, -p.y, 0.0, 1.0);
}
`;

const frag = /* glsl */ `
uniform sampler2D tMaskA;
uniform vec3 uColor;
uniform float uAlpha;
varying vec2 vQ;
varying vec2 vPhoto;
varying float vPhase;
void main() {
  float x = abs(vQ.x);
  float flap = sin(vPhase);
  // pangkal sayap terangkat, ujungnya tertinggal sedikit
  float wing = flap * (0.75 * x - 0.35 * x * x) + 0.12 * sin(x * 3.1416);
  float th = 0.12 * (1.0 - x) + 0.035;
  float a = (1.0 - smoothstep(th, th + 0.12, abs(vQ.y - wing))) * (1.0 - smoothstep(0.86, 1.0, x));
  a = max(a, 1.0 - smoothstep(0.10, 0.22, length(vec2(vQ.x * 0.8, vQ.y * 1.3))));
  a *= texture2D(tMaskA, vec2(vPhoto.x, 1.0 - vPhoto.y)).r * uAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor, a);
}
`;

interface Bird {
  ox: number;
  oy: number;
  size: number;
  phase: number;
  rate: number;
  wob: number;
}

export function createBirds(scene: THREE.Scene, maskA: THREE.Texture, res: THREE.Vector2, width: number) {
  const pos: number[] = [];
  const idx: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < MAX; i++) {
    pos.push(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0);
    idx.push(i, i, i, i);
    const o = i * 4;
    index.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("aIndex", new THREE.Float32BufferAttribute(idx, 1));
  geo.setIndex(index);
  const slots = Array.from({ length: MAX }, () => new THREE.Vector4(-100, -100, 0, 0));
  const uniforms = {
    uBird: { value: slots },
    uRes: { value: res },
    tMaskA: { value: maskA },
    uColor: { value: new THREE.Vector3(0.1, 0.11, 0.13) },
    uAlpha: { value: 0.85 },
  };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag, transparent: true, depthTest: false, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 5;
  scene.add(mesh);

  let flock: Bird[] = [];
  let x = 0;
  let y = 0;
  let vx = 0;
  let vy = 0;
  let age = 0;
  let wait = 5;

  function launch() {
    const n = Math.floor(rand(5, MAX + 1));
    const dir = Math.random() < 0.5 ? 1 : -1;
    vx = dir * rand(42, 64);
    vy = rand(-3.5, 1.5);
    x = dir > 0 ? -60 : width + 60;
    y = rand(130, 300);
    age = 0;
    const size = rand(9, 13);
    flock = Array.from({ length: n }, (_, i) => {
      // formasi V longgar
      const rank = Math.ceil(i / 2);
      const side = i % 2 ? 1 : -1;
      return { ox: -dir * rank * rand(11, 17), oy: side * rank * rand(5, 9), size: size * rand(0.85, 1.12), phase: rand(0, 6.28), rate: rand(8.5, 11), wob: rand(0, 6.28) };
    });
    slots.forEach((s) => s.set(-100, -100, 0, 0));
    mesh.visible = true;
  }

  return {
    /** interval = jeda rata-rata antarkawanan (detik); 0 = tidak ada burung. */
    update(dt: number, interval: number, light: number) {
      if (!flock.length) {
        if (interval <= 0) return;
        // Jangan mewarisi jeda panjang dari suasana sebelumnya
        wait = Math.min(wait, interval * 1.4) - dt;
        if (wait > 0) return;
        launch();
        wait = interval * rand(0.6, 1.4);
      }
      age += dt;
      x += vx * dt;
      y += (vy + Math.sin(age * 0.45) * 5) * dt;
      const c = 0.05 + 0.12 * light;
      uniforms.uColor.value.set(c * 1.05, c, c * 1.02);
      let alive = false;
      flock.forEach((b, i) => {
        // kepak beberapa kali lalu melayang sebentar
        const glide = Math.sin(age * 0.8 + b.wob) > 0.55;
        b.phase += dt * (glide ? 1.2 : b.rate);
        const bx = x + b.ox + Math.sin(age * 0.7 + b.wob) * 5;
        const by = y + b.oy + Math.cos(age * 0.9 + b.wob) * 4;
        slots[i].set(bx, by, b.size, b.phase);
        if (vx > 0 ? bx < width + 30 : bx > -30) alive = true;
      });
      if (!alive) {
        flock = [];
        mesh.visible = false;
      }
    },
    dispose() {
      scene.remove(mesh);
      geo.dispose();
      mat.dispose();
    },
  };
}
