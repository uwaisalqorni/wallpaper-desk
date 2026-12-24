// Model suasana: posisi matahari/bulan + palet warna langit & cahaya sesuai
// elevasi matahari dan cuaca. Semua warna dalam ruang linear (0..1).
import type { WeatherKind } from "./state.svelte";

export type RGB = [number, number, number];

export interface Atmosphere {
  sunElev: number; // derajat
  morning: boolean;
  day: number; // 0 malam .. 1 siang penuh
  zenith: RGB;
  horizon: RGB;
  ambient: RGB;
  sunColor: RGB;
  cloudLit: RGB;
  cloudShadow: RGB;
  stars: number;
  saturation: number;
  contrast: number;
  /** Color grading: pengali bayangan & sorotan. */
  gradeLo: RGB;
  gradeHi: RGB;
  /** Cahaya matahari rendah pada fasad & arah datangnya (-1 kiri, 1 kanan). */
  key: RGB;
  keySide: number;
  glowLow: number;
  cloudShadowAmt: number;
  sunX: number; // 0..1 lebar foto
  sunY: number; // piksel foto
  sunVis: number;
  moonX: number;
  moonY: number;
  moonPhase: number; // 0 bulan baru .. 0.5 purnama .. 1
  moonVis: number;
  cloudCover: number;
  cloudSpeed: number;
  rain: number;
  fog: number;
  fogColor: RGB;
  lightning: boolean;
  phaseLabel: string;
}

const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  const c = (v: number) => Math.pow(v / 255, 2.2);
  return [c((n >> 16) & 255), c((n >> 8) & 255), c(n & 255)];
};
const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const mul = (a: RGB, k: number | RGB): RGB =>
  typeof k === "number" ? [a[0] * k, a[1] * k, a[2] * k] : [a[0] * k[0], a[1] * k[1], a[2] * k[2]];
const grey = (a: RGB, t: number): RGB => {
  const l = a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
  return mix(a, [l, l, l], t);
};
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (e0: number, e1: number, v: number) => {
  const t = clamp01((v - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

interface Key {
  e: number;
  zenith: RGB;
  horizon: RGB;
  ambient: RGB;
  sun: RGB;
  lit: RGB;
  shadow: RGB;
  stars: number;
  sat: number;
}

const lin = (r: number, g: number, b: number): RGB => [r, g, b];

// Kunci palet berdasarkan elevasi matahari (sore/senja). Pagi memakai versi lebih sejuk.
const KEYS: Key[] = [
  { e: -18, zenith: hex("#040a1e"), horizon: hex("#16264f"), ambient: lin(0.036, 0.056, 0.125), sun: hex("#000000"), lit: hex("#2a3763"), shadow: hex("#0b1228"), stars: 1, sat: 1 },
  { e: -9, zenith: hex("#0c1a48"), horizon: hex("#3f4684"), ambient: lin(0.065, 0.08, 0.17), sun: hex("#301a40"), lit: hex("#3a3f6e"), shadow: hex("#151838"), stars: 0.6, sat: 1 },
  { e: -4, zenith: hex("#1a2a5e"), horizon: hex("#d9705f"), ambient: lin(0.17, 0.155, 0.25), sun: hex("#ff6a4a"), lit: hex("#e57a6a"), shadow: hex("#43385f"), stars: 0.12, sat: 1.04 },
  { e: 1, zenith: hex("#36569a"), horizon: hex("#ff9a55"), ambient: lin(0.36, 0.31, 0.36), sun: hex("#ff8a3c"), lit: hex("#ffb27a"), shadow: hex("#7d5f7c"), stars: 0, sat: 1.08 },
  { e: 7, zenith: hex("#3f78c8"), horizon: hex("#ffcf98"), ambient: lin(0.66, 0.58, 0.54), sun: hex("#ffb060"), lit: hex("#ffe2bd"), shadow: hex("#a796a6"), stars: 0, sat: 1.1 },
  { e: 18, zenith: hex("#3178d2"), horizon: hex("#c8d8e8"), ambient: lin(0.97, 0.86, 0.72), sun: hex("#ffe2b0"), lit: hex("#fffaf0"), shadow: hex("#c0c7d8"), stars: 0, sat: 1.05 },
  { e: 40, zenith: hex("#1f6fd6"), horizon: hex("#8fc5f2"), ambient: lin(1, 1, 1), sun: hex("#fff6e0"), lit: hex("#ffffff"), shadow: hex("#c6d2e4"), stars: 0, sat: 1 },
];

function sampleKeys(e: number): Key {
  if (e <= KEYS[0].e) return KEYS[0];
  for (let i = 1; i < KEYS.length; i++) {
    const a = KEYS[i - 1];
    const b = KEYS[i];
    if (e <= b.e) {
      const t = smooth(0, 1, (e - a.e) / (b.e - a.e));
      return {
        e,
        zenith: mix(a.zenith, b.zenith, t),
        horizon: mix(a.horizon, b.horizon, t),
        ambient: mix(a.ambient, b.ambient, t),
        sun: mix(a.sun, b.sun, t),
        lit: mix(a.lit, b.lit, t),
        shadow: mix(a.shadow, b.shadow, t),
        stars: a.stars + (b.stars - a.stars) * t,
        sat: a.sat + (b.sat - a.sat) * t,
      };
    }
  }
  return KEYS[KEYS.length - 1];
}

/** Elevasi & sudut jam matahari (perkiraan cukup akurat untuk tampilan). */
export function solar(date: Date, hour: number, lat: number, lon: number) {
  const start = Date.UTC(date.getFullYear(), 0, 0);
  const doy = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - start) / 86400000);
  const decl = (23.44 * Math.PI) / 180 * Math.sin((2 * Math.PI * (284 + doy)) / 365);
  const tz = -date.getTimezoneOffset() / 60;
  const solarNoon = 12 + (tz * 15 - lon) / 15;
  const ha = ((hour - solarNoon) * 15 * Math.PI) / 180;
  const la = (lat * Math.PI) / 180;
  const sinE = Math.sin(la) * Math.sin(decl) + Math.cos(la) * Math.cos(decl) * Math.cos(ha);
  return { elev: (Math.asin(sinE) * 180) / Math.PI, hourAngle: ha, solarNoon };
}

/** Fase bulan 0..1 (0 = bulan baru, 0.5 = purnama). */
export function moonPhase(date: Date): number {
  const ref = Date.UTC(2000, 0, 6, 18, 14);
  const days = (date.getTime() - ref) / 86400000;
  const p = (days % 29.530588853) / 29.530588853;
  return p < 0 ? p + 1 : p;
}

export function phaseLabel(hour: number, elev: number): string {
  if (elev < -7) return hour < 12 ? "Dini Hari" : "Malam";
  if (elev < 2) return hour < 12 ? "Subuh" : "Senja";
  if (hour < 10.5) return "Pagi";
  if (hour < 14.5) return "Siang";
  return "Sore";
}

export interface WeatherInput {
  kind: WeatherKind;
  rain: number; // 0..1
  cloudCover?: number;
}

export function computeAtmosphere(
  date: Date,
  hour: number,
  lat: number,
  lon: number,
  weather: WeatherInput,
): Atmosphere {
  const s = solar(date, hour, lat, lon);
  const morning = hour < s.solarNoon;
  const k = sampleKeys(s.elev);
  let { zenith, horizon, ambient, sun, lit, shadow } = k;

  // Pagi sedikit lebih sejuk & merah muda dibanding sore yang keemasan
  if (morning && s.elev > -10 && s.elev < 25) {
    const w = 1 - smooth(10, 25, s.elev);
    ambient = mix(ambient, mul(ambient, [0.95, 0.98, 1.06]), w);
    horizon = mix(horizon, mul(horizon, [1.0, 0.9, 1.08]), w * 0.6);
    lit = mix(lit, mul(lit, [1.0, 0.94, 1.04]), w * 0.5);
  }

  const day = smooth(-7, 14, s.elev);
  let cover = 0.4;
  let cloudSpeed = 1;
  let rain = 0;
  let fog = 0;
  let ambMul = 1;
  let satMul = 1;
  let greyAmt = 0;
  let lightning = false;
  switch (weather.kind) {
    case "cerah":
      cover = weather.cloudCover !== undefined ? 0.22 + weather.cloudCover * 0.35 : 0.4;
      break;
    case "berawan":
      cover = 0.72;
      ambMul = 0.86;
      satMul = 0.82;
      greyAmt = 0.35;
      cloudSpeed = 1.3;
      break;
    case "hujan":
      cover = 0.94;
      rain = Math.max(0.35, weather.rain || 0.7);
      ambMul = 0.62;
      satMul = 0.68;
      greyAmt = 0.65;
      fog = 0.14;
      cloudSpeed = 1.6;
      break;
    case "badai":
      cover = 0.99;
      rain = 1;
      ambMul = 0.46;
      satMul = 0.6;
      greyAmt = 0.8;
      fog = 0.2;
      cloudSpeed = 2.6;
      lightning = true;
      break;
    case "kabut":
      cover = 0.6;
      ambMul = 0.82;
      satMul = 0.62;
      greyAmt = 0.55;
      fog = 0.68;
      cloudSpeed = 0.5;
      break;
  }

  // Malam: lampu gedung tetap berwarna walau hujan
  satMul = 1 - (1 - satMul) * (0.3 + 0.7 * day);

  const overcast = greyAmt;
  zenith = mul(grey(zenith, overcast), 1 - overcast * 0.35);
  horizon = mul(grey(horizon, overcast * 0.85), 1 - overcast * 0.2);
  ambient = mul(grey(ambient, overcast * 0.5), ambMul);
  lit = mul(grey(lit, overcast * 0.8), 1 - overcast * 0.38);
  shadow = mul(grey(shadow, overcast * 0.6), 1 - overcast * 0.35);
  sun = mul(sun, 1 - overcast * 0.85);

  // Matahari bergerak kiri (timur) → kanan (barat)
  const sunX = 0.5 + Math.sin(s.hourAngle) * 0.46;
  const sunY = 575 - s.elev * 13;
  const sunVis = smooth(-6, 2, s.elev) * (1 - overcast * 0.85);

  // Bulan: muncul malam hari, bergerak pelan berlawanan dengan matahari
  const mp = moonPhase(date);
  const illum = 0.5 - 0.5 * Math.cos(mp * Math.PI * 2);
  const nightT = ((hour + 24 - 18) % 24) / 12; // 0 pukul 18 → 1 pukul 06
  const moonX = 0.18 + nightT * 0.64;
  const moonY = 160 + Math.pow(Math.abs(nightT - 0.5) * 2, 2) * 170;
  const moonVis = (1 - day) * smooth(0.06, 0.3, illum) * (1 - smooth(0.2, 0.6, overcast));

  const clear = 1 - overcast * 0.95;
  const glowLow = smooth(-9, -1, s.elev) * (1 - smooth(7, 20, s.elev)) * clear;
  const keyAmt = smooth(-5, 3, s.elev) * (1 - smooth(14, 34, s.elev)) * clear;
  const key = mul(mix([1, 0.36, 0.13], [1, 0.66, 0.36], smooth(0, 12, s.elev)), keyAmt * 0.95);
  const dusk = smooth(-11, -3, s.elev) * (1 - smooth(8, 22, s.elev)) * clear;
  const night = 1 - day;
  const gradeLo = mix(mix([0.97, 1, 1.04], [0.8, 0.95, 1.22], night), [0.98, 0.9, 1.16], dusk);
  const gradeHi = mix(mix([1.03, 1.01, 0.97], [1.06, 1, 0.94], night), [1.1, 0.99, 0.88], dusk);

  const fogColor = mix(mul(horizon, 0.9), mul(ambient, 0.75), 0.5);

  return {
    sunElev: s.elev,
    morning,
    day,
    zenith,
    horizon,
    ambient,
    sunColor: sun,
    cloudLit: lit,
    cloudShadow: shadow,
    stars: k.stars * (1 - overcast),
    saturation: k.sat * satMul,
    contrast: 1 + (1 - day) * 0.05 - overcast * 0.08,
    gradeLo,
    gradeHi,
    key,
    keySide: s.hourAngle < 0 ? -1 : 1,
    glowLow,
    cloudShadowAmt: weather.kind === "cerah" || weather.kind === "berawan" ? 0.24 * smooth(8, 25, s.elev) : 0,
    sunX,
    sunY,
    sunVis,
    moonX,
    moonY,
    moonPhase: mp,
    moonVis,
    cloudCover: cover,
    cloudSpeed,
    rain,
    fog,
    fogColor,
    lightning,
    phaseLabel: phaseLabel(hour, s.elev),
  };
}
