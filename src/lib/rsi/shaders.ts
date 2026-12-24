// GLSL untuk tema RSI Gondanglegi.
// Koordinat "p" = piksel foto (0..1659, 0..948), y ke bawah.

export const common = /* glsl */ `
vec3 toLin(vec3 c) { return pow(max(c, 0.0), vec3(2.2)); }
vec3 tonemap(vec3 c) {
  vec3 x = max(c, 0.0);
  vec3 s = 0.8 + 0.2 * (1.0 - exp(-(x - 0.8) / 0.2));
  return mix(x, s, step(0.8, x));
}
vec3 encode(vec3 c) { return pow(tonemap(c), vec3(1.0 / 2.2)); }
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
             mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) { v += a * vnoise(p); p = m * p; a *= 0.5; }
  return v;
}
// Color grading: warna bayangan & sorotan terpisah per suasana
uniform vec3 uGradeLo;
uniform vec3 uGradeHi;
vec3 grade(vec3 c) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return c * mix(uGradeLo, uGradeHi, smoothstep(0.0, 0.42, l));
}
`;

export const fullscreenVert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const baseFrag = /* glsl */ `
uniform sampler2D tPhoto;
uniform sampler2D tMaskA;
uniform sampler2D tMaskB;
uniform sampler2D tGlow;
uniform sampler2D tLight;
uniform sampler2D tBolt;
uniform sampler2D tInterior;
uniform vec2 uRes;
uniform float uTime;
uniform float uHorizonY;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uAmbient;
uniform vec3 uSunColor;
uniform vec3 uCloudLit;
uniform vec3 uCloudShadow;
uniform vec3 uFogColor;
uniform float uSat;
uniform float uContrast;
uniform float uStars;
uniform float uCloudCover;
uniform float uCloudSpeed;
uniform vec2 uSunPos;
uniform float uSunVis;
uniform vec3 uKey;
uniform float uKeySide;
uniform float uGlowLow;
uniform float uCloudSh;
uniform vec3 uFwPos[3];
uniform vec3 uFwCol[3];
uniform float uFwOn;
uniform vec2 uMoonPos;
uniform float uMoonPhase;
uniform float uMoonVis;
uniform float uLamp;
uniform float uLampDir;
uniform float uLampAge;
uniform float uDay;
uniform float uWet;
uniform float uRain;
uniform float uFog;
uniform float uFlash;
uniform float uBolt;
uniform vec3 uTraffic;
uniform float uWind;
uniform float uDoor;
uniform vec3 uWash;
varying vec2 vUv;
${common}

// Daun: 1 di dalam tajuk, 0 di luar. x = pusat, z = jari-jari
float crown(vec2 p, vec4 e) { return 1.0 - smoothstep(0.62, 1.12, length((p - e.xy) / e.zw)); }
float leafy(vec3 c) { return step(c.b * 1.12, c.g) * step(c.r, c.g * 1.1); }

// Geser titik sampel foto agar tajuk pohon bergoyang ditiup angin
vec2 sway(vec2 p, vec2 uv) {
  if (p.y < 340.0 || p.y > 668.0) return uv;
  float big = max(crown(p, vec4(60.0, 500.0, 145.0, 165.0)), crown(p, vec4(1622.0, 508.0, 100.0, 158.0)));
  float palm = max(crown(p, vec4(506.0, 607.0, 50.0, 36.0)), crown(p, vec4(1342.0, 605.0, 58.0, 38.0)));
  float w = max(big, palm);
  if (w <= 0.0) return uv;
  float gust = 0.45 + 0.75 * vnoise(vec2(p.x * 0.0016 - uTime * 0.22, uTime * 0.13));
  vec2 lean = vec2(sin(uTime * 0.9 + p.x * 0.008), 0.0) * smoothstep(680.0, 380.0, p.y) * 1.5;
  vec2 flutter = vec2(vnoise(p * 0.055 + vec2(uTime * 0.9, 0.0)), vnoise(p * 0.055 + vec2(7.0, uTime * 0.8))) - 0.5;
  vec2 off = (lean + flutter * vec2(5.0, 3.6)) * gust * uWind * mix(0.7, 1.0, step(palm, big));
  vec2 uv2 = uv + off * smoothstep(0.0, 0.5, w) * vec2(1.0, -1.0) / uRes;
  // Tepi tajuk: hanya daun yang bergerak, dinding di belakangnya tetap diam
  float k = max(leafy(texture2D(tPhoto, uv).rgb), leafy(texture2D(tPhoto, uv2).rgb));
  return w > 0.85 || k > 0.5 ? uv2 : uv;
}

float lampOn(float seed) {
  float d = fract(seed * 7.31) * 1.2;
  if (uLampDir > 0.5) {
    float t = uLampAge - d;
    if (t < 0.0) return 0.0;
    if (t < 0.5) return step(0.42, hash12(vec2(floor(t * 24.0), seed * 91.7)));
    return 1.0;
  }
  return step(uLampAge, d * 0.4);
}

vec3 skyColor(vec2 p) {
  float dy = max(uHorizonY - p.y, 2.0);
  float h = clamp(dy / uHorizonY, 0.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(h, 0.6));

  vec2 sv = (p - uSunPos) / uRes.y;
  float sd = length(sv);
  // Fajar/senja: cahaya keemasan melebar di kaki langit dekat matahari
  float low = exp(-abs(sv.x) * 1.15) * exp(-max(-sv.y, 0.0) * 3.4);
  col += uSunColor * uGlowLow * low * 0.95;
  // Berkas cahaya lembut
  float ang = atan(sv.x, -sv.y + 0.02);
  float rays = smoothstep(0.35, 0.85, vnoise(vec2(ang * 7.0, uTime * 0.03)) * 0.65 + vnoise(vec2(ang * 17.0, 9.0 - uTime * 0.05)) * 0.35);
  col += uSunColor * uGlowLow * rays * exp(-sd * 1.9) * 0.28;
  col += uSunColor * uSunVis * (0.45 * exp(-sd * 4.0) + 0.8 * exp(-sd * 16.0));
  col += uSunColor * uSunVis * uSunVis * smoothstep(0.032, 0.027, sd) * 5.0;

  if (uStars > 0.01) {
    vec2 g = p / 3.0;
    vec2 cell = floor(g);
    float r = hash12(cell);
    if (r > 0.986) {
      vec2 c = fract(g) - 0.5;
      float tw = 0.55 + 0.45 * sin(uTime * (1.3 + r * 3.0) + r * 50.0);
      col += vec3(0.85, 0.9, 1.0) * smoothstep(0.42, 0.0, length(c)) * tw * uStars * h * (r - 0.986) * 70.0;
    }
  }

  if (uMoonVis > 0.001) {
    vec2 m = (p - uMoonPos) / 15.0;
    float md = length(m);
    float side = uMoonPhase < 0.5 ? 1.0 : -1.0;
    float k = cos(uMoonPhase * 6.2831853);
    float term = k * sqrt(max(0.0, 1.0 - m.y * m.y));
    float litSide = smoothstep(-0.06, 0.06, m.x * side - term);
    float disc = smoothstep(1.0, 0.92, md);
    vec3 moonCol = vec3(0.95, 0.93, 0.86) * (0.78 + 0.22 * vnoise(m * 2.7 + 11.0));
    col = mix(col, moonCol * (0.04 + 0.96 * litSide) * 1.6 + col * 0.15, disc * uMoonVis);
    float illum = 0.5 - 0.5 * k;
    col += vec3(0.55, 0.62, 0.8) * exp(-md * 0.45) * 0.09 * uMoonVis * illum;
  }

  // Awan kumulus pada bidang perspektif
  float pd = dy + 330.0;
  vec2 cuv = vec2((p.x - uRes.x * 0.5) / pd, 1050.0 / pd) * 2.3;
  cuv.x += uTime * 0.010 * uCloudSpeed;
  cuv.y -= uTime * 0.0016 * uCloudSpeed;
  vec2 cp = cuv + (vec2(vnoise(cuv * 2.1 + vec2(0.0, uTime * 0.004)), vnoise(cuv * 2.1 + 7.3)) - 0.5) * 0.30;
  float shape = fbm(cp * 1.25);
  float puff = abs(2.0 * vnoise(cp * 5.2) - 1.0) * 0.6 + abs(2.0 * vnoise(cp * 11.0 + 4.0) - 1.0) * 0.4;
  float n = shape + (puff - 0.38) * 0.16;
  // contoh kedua digeser ke arah matahari: sisi terang vs sisi teduh
  vec2 sdir = normalize(vec2(sv.x * -0.7, 0.9));
  float n2 = fbm(cp * 1.25 + sdir * vec2(1.0, 1.0) * 0.2);
  float edge = 1.0 - uCloudCover;
  float dens = smoothstep(edge - 0.05, edge + 0.20, n);
  float lit = clamp(0.66 + (n2 - shape) * -3.2 + (puff - 0.38) * 0.4 - smoothstep(edge + 0.1, edge + 0.42, n) * 0.35, 0.0, 1.0);
  vec3 cloud = mix(uCloudShadow, uCloudLit, lit);
  cloud += uSunColor * uSunVis * exp(-sd * 3.2) * (1.0 - dens) * 2.0;
  cloud += uSunColor * uGlowLow * low * (0.35 + 0.65 * lit) * 0.7;
  cloud = mix(cloud, uHorizon, pow(1.0 - h, 3.0) * 0.55);
  col = mix(col, cloud, dens * 0.97);

  col += vec3(0.72, 0.78, 1.0) * uFlash * (0.35 + 0.65 * dens);
  col += texture2D(tBolt, vUv).rgb * uBolt * 2.2;
  return col;
}

vec3 emission(vec2 p, vec2 uv, vec4 ma, vec4 mb, vec4 gw) {
  float night = 1.0 - uDay;
  float wid = ma.b;
  // Sesekali ada ruangan atas yang lampunya dimatikan
  float occ = mix(1.0, step(0.12, fract(wid * 17.31 + floor(uTime / 300.0 + wid * 7.0) * 0.618)), step(0.5, ma.g));
  float onW = lampOn(wid);
  vec3 room = pow(texture2D(tInterior, uv).rgb, vec3(2.2)) * 1.6;
  vec3 em = room * vec3(1.3, 1.0, 0.68) * onW * mix(0.07, 1.0, occ);

  em += mb.b * vec3(1.0, 0.56, 0.24) * lampOn(0.47) * 0.30;

  float onSign = lampOn(0.93);
  vec3 mint = vec3(0.10, 1.0, 0.50);
  em += mb.r * vec3(0.30, 1.0, 0.62) * onSign * 2.4;
  em += gw.r * mint * onSign * 0.42;
  float on = lampOn(0.35);
  em += gw.g * vec3(1.0, 0.55, 0.22) * on * 0.24;
  em += gw.b * vec3(1.0, 0.66, 0.36) * on * 0.16;
  return em * (0.12 + 0.88 * night);
}

float tlDot(vec2 p, vec2 c) {
  float d = length(p - c);
  return smoothstep(3.2, 2.0, d) * 2.2 + exp(-d * 0.16) * 0.55 * (0.25 + 0.75 * (1.0 - uDay));
}

void main() {
  vec2 p = vec2(vUv.x * uRes.x, (1.0 - vUv.y) * uRes.y);
  vec2 suv = sway(p, vUv);
  // Pintu geser otomatis: dua daun tengah bergeser ke samping
  float gap = 0.0;
  if (uDoor > 0.002 && p.y > 651.5 && p.y < 708.5 && abs(p.x - 828.0) < 48.0) {
    float s = 23.0 * uDoor;
    float d = abs(p.x - 828.0);
    gap = 1.0 - smoothstep(s - 0.6, s + 0.6, d);
    if (d < 24.0 + s && d >= s) suv.x -= sign(p.x - 828.0) * s / uRes.x;
  }
  vec4 ma = texture2D(tMaskA, suv);
  vec4 mb = texture2D(tMaskB, vUv);
  vec4 gw = texture2D(tGlow, vUv);
  gw *= gw;
  float night = 1.0 - uDay;

  vec3 alb = toLin(texture2D(tPhoto, suv).rgb);
  vec2 iuv = suv;
  if (gap > 0.0) {
    // lobi di balik pintu yang terbuka: lebih terang ke arah lantai depan
    float fy = smoothstep(690.0, 708.0, p.y);
    vec3 lobby = mix(vec3(0.050, 0.052, 0.046), vec3(0.26, 0.24, 0.20), fy * fy);
    lobby += vec3(0.16, 0.14, 0.10) * smoothstep(662.0, 652.0, p.y);
    lobby = mix(lobby, vec3(0.10, 0.085, 0.07), smoothstep(16.0, 14.0, abs(p.x - 828.0)) * step(681.0, p.y) * step(p.y, 698.0));
    alb = mix(alb, lobby, gap);
    iuv.x = mix(iuv.x, (814.0 + (p.x - 828.0) * 0.12) / uRes.x, step(0.5, gap));
  }
  vec3 L = texture2D(tLight, vUv).rgb * 2.0;
  float lampK = uLamp * (0.12 + 0.88 * night);
  // Cahaya matahari rendah: sisi yang menghadap matahari keemasan, sisi lain teduh
  float facing = (mb.g - 0.5) * 2.0 * uKeySide;
  float keyK = smoothstep(-0.55, 0.95, facing) * mix(0.55, 1.0, smoothstep(720.0, 400.0, p.y));
  vec3 amb = uAmbient * (1.0 - 0.22 * uGlowLow * smoothstep(0.2, -0.9, facing)) + uKey * keyK;
  // Bayangan awan melintas pelan
  float csh = vnoise(p * vec2(0.0032, 0.0055) + vec2(uTime * 0.035 * uCloudSpeed, 0.0));
  amb *= 1.0 - uCloudSh * smoothstep(0.48, 0.8, csh);
  vec3 col = alb * (amb + vec3(0.55, 0.6, 0.8) * uFlash + L * lampK * 1.35);
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = max(mix(vec3(l), col, uSat), 0.0);
  col = max((col - 0.18) * uContrast + 0.18, 0.0);
  col += emission(p, iuv, ma, mb, gw);
  // Hari besar: dinding disorot warna dari bawah
  if (uWash.r + uWash.g + uWash.b > 0.001 && p.y < 640.0) {
    float k = smoothstep(485.0, 596.0, p.y) * smoothstep(612.0, 598.0, p.y) * step(496.0, p.x) * step(p.x, 1180.0);
    float side = smoothstep(350.0, 590.0, p.y) * smoothstep(604.0, 588.0, p.y) * step(196.0, p.x) * step(p.x, 1540.0) * (1.0 - step(496.0, p.x) * step(p.x, 1180.0));
    col += alb * uWash * (k * 2.2 + side * 1.5) * (0.65 + 0.35 * cos(p.x * 0.131));
  }

  // Cahaya kembang api pada fasad, jalan, dan pantulan jalan basah
  if (uFwOn > 0.5) {
    for (int i = 0; i < 3; i++) {
      float dx = abs(p.x - uFwPos[i].x);
      vec3 fl = uFwCol[i] * uFwPos[i].z;
      col += alb * fl * exp(-length(p - uFwPos[i].xy) / 330.0) * 1.5;
      if (p.y > 712.0) col += fl * (exp(-dx / 90.0) * uWet * 0.10 + alb * exp(-dx / 380.0) * 0.28);
    }
  }

  // Lampu lalu lintas
  col += vec3(1.0, 0.06, 0.04) * uTraffic.r * tlDot(p, vec2(1494.5, 466.5));
  col += vec3(1.0, 0.55, 0.04) * uTraffic.g * tlDot(p, vec2(1497.0, 477.5));
  col += vec3(0.08, 1.0, 0.45) * uTraffic.b * tlDot(p, vec2(1499.5, 488.5));

  // Permukaan basah + pantulan cahaya gedung
  if (uWet > 0.01 && p.y > 708.0) {
    float groundK = smoothstep(708.0, 716.0, p.y);
    float pud = smoothstep(0.42, 0.64, fbm(p * vec2(0.011, 0.032)));
    float wet = uWet * groundK * mix(0.22, 1.0, pud);
    col *= mix(1.0, 0.56, wet);
    float rip = (vnoise(vec2(p.x * 0.06, p.y * 0.5 + uTime * 4.0)) - 0.5) * (3.0 + uRain * 6.0);
    float ry = 707.0 - (p.y - 707.0) * 0.9;
    if (ry > 1.0) {
      vec2 ruv = vec2((p.x + rip) / uRes.x, 1.0 - ry / uRes.y);
      vec4 rma = texture2D(tMaskA, ruv);
      vec4 rmb = texture2D(tMaskB, ruv);
      vec4 rgl = texture2D(tGlow, ruv);
      rgl *= rgl;
      vec3 rLit = toLin(texture2D(tPhoto, ruv).rgb) * (uAmbient + texture2D(tLight, ruv).rgb * 2.0 * lampK);
      float rh = clamp((uHorizonY - ry) / uHorizonY, 0.0, 1.0);
      vec3 rSky = mix(uHorizon, uZenith, pow(rh, 0.6));
      vec3 refl = mix(rLit * 0.18, rSky * 0.45, rma.r) + emission(vec2(p.x + rip, ry), ruv, rma, rmb, rgl) * 1.15;
      float fade = 1.0 - smoothstep(712.0, 948.0, p.y) * 0.75;
      col += refl * wet * 0.42 * fade;
    }
  }

  // Langit
  float skyK = ma.r;
  if (skyK > 0.003) {
    vec3 sky = skyColor(p) + gw.r * vec3(0.10, 1.0, 0.50) * lampOn(0.93) * 0.16 * night;
    if (uFwOn > 0.5) {
      for (int i = 0; i < 3; i++) sky += uFwCol[i] * uFwPos[i].z * exp(-length(p - uFwPos[i].xy) / 95.0) * 0.16;
    }
    col = mix(col, sky, skyK);
  }

  // Kabut / hujan berkabut
  float fogAmt = p.y < 708.0 ? mix(0.72, 1.3, skyK) : mix(0.6, 0.22, smoothstep(708.0, 948.0, p.y));
  col = mix(col, uFogColor, clamp(uFog * fogAmt, 0.0, 0.92));

  col = grade(col);

  // Vinyet halus saat gelap
  vec2 vq = vUv - 0.5;
  col *= 1.0 - dot(vq, vq) * 0.55 * night;

  gl_FragColor = vec4(encode(col), 1.0);
}
`;

export const spriteVert = /* glsl */ `
uniform float uShear;
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x + uShear * position.y, position.yz, 1.0);
}
`;

export const spriteFrag = /* glsl */ `
uniform sampler2D map;
uniform vec4 uFrame;
uniform float uFlip;
uniform vec3 uLight;
uniform float uSat;
uniform vec3 uFogColor;
uniform float uFogAmt;
uniform float uOpacity;
uniform float uReflect;
uniform float uShadow;
varying vec2 vUv;
${common}
void main() {
  vec2 uv = vUv;
  if (uFlip > 0.5) uv.x = 1.0 - uv.x;
  if (uReflect > 0.5) uv.y = 1.0 - uv.y;
  if (uShadow > 0.5) {
    // Bayangan matahari: siluet sprite direbahkan ke aspal, makin jauh makin pudar
    float s = texture2D(map, uFrame.xy + uv * uFrame.zw, 1.6).a * uOpacity * mix(0.45, 1.0, vUv.y);
    gl_FragColor = vec4(0.015, 0.02, 0.035, s);
    return;
  }
  vec4 c = texture2D(map, uFrame.xy + uv * uFrame.zw);
  float a = c.a * uOpacity;
  if (uReflect > 0.5) {
    float ny = vUv.y; // 1 di garis kontak, 0 di bawah
    a *= smoothstep(0.45, 1.0, ny) * 0.38;
  }
  if (a < 0.004) discard;
  vec3 col = toLin(c.rgb) * uLight;
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = max(mix(vec3(l), col, uSat), 0.0);
  col = grade(mix(col, uFogColor, uFogAmt));
  gl_FragColor = vec4(encode(col), a);
}
`;

export const glowFrag = /* glsl */ `
uniform vec3 uColor;
uniform float uIntensity;
uniform float uCore;
varying vec2 vUv;
void main() {
  vec2 d = vUv * 2.0 - 1.0;
  float r2 = dot(d, d);
  float g = exp(-r2 * 3.2) * (1.0 - smoothstep(0.7, 1.0, r2)) + exp(-r2 * 40.0) * uCore;
  gl_FragColor = vec4(uColor * g * uIntensity, 1.0);
}
`;

export const rainFrag = /* glsl */ `
uniform vec2 uRes;
uniform float uTime;
uniform float uRain;
uniform vec3 uTint;
varying vec2 vUv;
${common}

float rainLayer(vec2 p, float cw, float P, float speed, float len, float thick, float density, float seed) {
  p.x += p.y * 0.14;
  float col = floor(p.x / cw);
  float r1 = hash12(vec2(col, seed));
  float yy = p.y - uTime * speed * (0.85 + 0.3 * r1) + r1 * P;
  float id = floor(yy / P);
  float f = fract(yy / P) * P;
  float r2 = hash12(vec2(col + seed * 3.0, id));
  if (r2 > density) return 0.0;
  float cx = (0.15 + 0.7 * hash12(vec2(id, col))) * cw;
  float dx = abs(fract(p.x / cw) * cw - cx);
  float line = 1.0 - smoothstep(0.0, thick, dx);
  float s = smoothstep(0.0, len * 0.25, f) * (1.0 - smoothstep(len * 0.55, len, f));
  return line * s;
}

float splash(vec2 p) {
  if (p.y < 712.0) return 0.0;
  float depth = 0.55 + (p.y - 708.0) / 240.0;
  vec2 cs = vec2(30.0, 10.0) * depth;
  vec2 c = floor(p / cs);
  vec2 f = fract(p / cs) - 0.5;
  float r = hash12(c);
  if (hash12(c + 3.1) > uRain * 0.85) return 0.0;
  float ph = fract(uTime * (1.4 + r) + r * 10.0);
  vec2 o = (vec2(hash12(c + 1.7), hash12(c + 2.3)) - 0.5) * 0.45;
  vec2 d = (f - o) * vec2(1.0, 2.6);
  float rad = ph * 0.32;
  float ring = 1.0 - smoothstep(0.0, 0.05, abs(length(d) - rad));
  return ring * (1.0 - ph) * 0.9;
}

void main() {
  vec2 p = vec2(vUv.x * uRes.x, (1.0 - vUv.y) * uRes.y);
  float d = uRain;
  float a = 0.0;
  a += rainLayer(p, 6.0, 150.0, 760.0, 16.0, 0.55, 0.30 * d + 0.08, 1.0) * 0.22;
  a += rainLayer(p, 10.0, 210.0, 1150.0, 30.0, 0.8, 0.28 * d + 0.06, 2.0) * 0.32;
  a += rainLayer(p, 17.0, 300.0, 1650.0, 58.0, 1.25, 0.22 * d + 0.04, 3.0) * 0.42;
  a += splash(p) * 0.35;
  a = clamp(a, 0.0, 1.0) * smoothstep(0.0, 0.15, uRain);
  gl_FragColor = vec4(uTint, a);
}
`;
