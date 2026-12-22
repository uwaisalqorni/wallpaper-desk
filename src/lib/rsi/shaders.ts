// GLSL untuk tema RSI Gondanglegi.
// Koordinat "p" = piksel foto (0..1659, 0..948), y ke bawah.

const common = /* glsl */ `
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
varying vec2 vUv;
${common}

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

  float sd = length((p - uSunPos) / uRes.y);
  col += uSunColor * uSunVis * (0.45 * exp(-sd * 4.0) + 0.8 * exp(-sd * 16.0));
  col += uSunColor * uSunVis * smoothstep(0.032, 0.027, sd) * 5.0;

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

  // Awan prosedural pada bidang perspektif
  float pd = dy + 320.0;
  vec2 cuv = vec2((p.x - uRes.x * 0.5) / pd, 1250.0 / pd) * 1.9;
  cuv.x += uTime * 0.010 * uCloudSpeed;
  cuv.y -= uTime * 0.0016 * uCloudSpeed;
  vec2 q = vec2(fbm(cuv * 1.1 + vec2(0.0, uTime * 0.003)), fbm(cuv * 1.1 + vec2(5.2, 1.3)));
  float n = fbm(cuv * 1.7 + q * 0.85);
  float n2 = fbm(cuv * 1.7 + q * 0.85 + vec2(0.0, 0.16));
  float cov = uCloudCover;
  float dens = smoothstep(1.0 - cov - 0.06, 1.0 - cov + 0.3, n);
  float lit = clamp(0.58 + (n2 - n) * 4.5, 0.0, 1.0);
  vec3 cloud = mix(uCloudShadow, uCloudLit, lit);
  cloud += uSunColor * uSunVis * exp(-sd * 4.5) * (1.0 - dens) * 1.4;
  cloud = mix(cloud, uHorizon, pow(1.0 - h, 3.0) * 0.55);
  col = mix(col, cloud, dens * 0.96);

  col += vec3(0.72, 0.78, 1.0) * uFlash * (0.35 + 0.65 * dens);
  col += texture2D(tBolt, vUv).rgb * uBolt * 2.2;
  return col;
}

vec3 emission(vec2 p, vec4 ma, vec4 mb, vec4 gw) {
  float night = 1.0 - uDay;
  float wid = ma.b;
  float occ = step(0.14, fract(wid * 17.31 + floor(uTime / 300.0 + wid * 7.0) * 0.618));
  float onW = lampOn(wid);
  vec3 warm = vec3(1.0, 0.66, 0.36);
  vec3 cool = vec3(0.8, 0.9, 1.0);
  vec3 wcol = mix(warm, cool, step(0.62, fract(wid * 9.7)));
  float room = fract((p.y + wid * 23.0) / 52.0);
  float ceilLight = 0.5 + 0.75 * exp(-room * 3.2);
  float curtain = 0.62 + 0.5 * vnoise(vec2(p.x * 0.32, wid * 31.0 + floor((p.y + wid * 23.0) / 52.0)));
  vec3 em = ma.g * wcol * onW * occ * (0.4 + 0.45 * wid) * ceilLight * curtain * 0.5;

  float bay = hash12(vec2(floor(p.x / 64.0), 3.0));
  float onG = lampOn(0.2 + bay * 0.5);
  float ent = step(750.0, p.x) * step(p.x, 906.0) * step(627.0, p.y) * step(p.y, 707.0);
  vec3 gcol = mix(vec3(1.0, 0.82, 0.56), vec3(0.88, 0.95, 1.0), ent);
  em += mb.g * gcol * onG * (0.6 + 0.5 * vnoise(p * vec2(0.05, 0.12))) * (0.3 + ent * 0.7);

  float onS = lampOn(0.47);
  em += mb.b * vec3(1.0, 0.68, 0.38) * onS * 0.18;

  float onSign = lampOn(0.93);
  vec3 mint = vec3(0.22, 1.0, 0.62);
  em += mb.r * mint * onSign * 2.6;
  em += gw.r * mint * onSign * 0.55;
  em += gw.g * vec3(1.0, 0.74, 0.48) * onW * 0.2;
  em += gw.b * vec3(1.0, 0.8, 0.58) * onG * 0.16;
  return em * (0.18 + 0.82 * night);
}

float tlDot(vec2 p, vec2 c) {
  float d = length(p - c);
  return smoothstep(3.2, 2.0, d) * 2.2 + exp(-d * 0.16) * 0.55 * (0.25 + 0.75 * (1.0 - uDay));
}

void main() {
  vec2 p = vec2(vUv.x * uRes.x, (1.0 - vUv.y) * uRes.y);
  vec4 ma = texture2D(tMaskA, vUv);
  vec4 mb = texture2D(tMaskB, vUv);
  vec4 gw = texture2D(tGlow, vUv);
  float night = 1.0 - uDay;

  vec3 alb = toLin(texture2D(tPhoto, vUv).rgb);
  vec3 L = texture2D(tLight, vUv).rgb * 2.0;
  float lampK = uLamp * (0.12 + 0.88 * night);
  vec3 col = alb * (uAmbient + vec3(0.55, 0.6, 0.8) * uFlash + L * lampK * 1.15);
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = max(mix(vec3(l), col, uSat), 0.0);
  col = max((col - 0.18) * uContrast + 0.18, 0.0);
  col += emission(p, ma, mb, gw);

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
      vec3 rLit = toLin(texture2D(tPhoto, ruv).rgb) * (uAmbient + texture2D(tLight, ruv).rgb * 2.0 * lampK);
      float rh = clamp((uHorizonY - ry) / uHorizonY, 0.0, 1.0);
      vec3 rSky = mix(uHorizon, uZenith, pow(rh, 0.6));
      vec3 refl = mix(rLit * 0.18, rSky * 0.45, rma.r) + emission(vec2(p.x + rip, ry), rma, rmb, rgl) * 1.15;
      float fade = 1.0 - smoothstep(712.0, 948.0, p.y) * 0.75;
      col += refl * wet * 0.42 * fade;
    }
  }

  // Langit
  float skyK = ma.r;
  if (skyK > 0.003) col = mix(col, skyColor(p), skyK);

  // Kabut / hujan berkabut
  float fogAmt = p.y < 708.0 ? mix(0.72, 0.95, skyK) : mix(0.6, 0.22, smoothstep(708.0, 948.0, p.y));
  col = mix(col, uFogColor, clamp(uFog * fogAmt, 0.0, 0.92));

  // Vinyet halus saat gelap
  vec2 vq = vUv - 0.5;
  col *= 1.0 - dot(vq, vq) * 0.55 * night;

  gl_FragColor = vec4(encode(col), 1.0);
}
`;

export const spriteVert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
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
varying vec2 vUv;
${common}
void main() {
  vec2 uv = vUv;
  if (uFlip > 0.5) uv.x = 1.0 - uv.x;
  if (uReflect > 0.5) uv.y = 1.0 - uv.y;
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
  col = mix(col, uFogColor, uFogAmt);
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
