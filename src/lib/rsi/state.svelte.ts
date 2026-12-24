// State bersama tema "RSI Gondanglegi": pengaturan suasana (jam, cuaca, lampu,
// keramaian) + status langsung yang dilaporkan engine three.js.
// Disimpan di localStorage agar bertahan di Tauri maupun Lively Wallpaper.

import type { PrayerAdjust } from "../prayer";
import type { Season } from "./season";

export type TimeMode =
  | "auto"
  | "pagi"
  | "siang"
  | "sore"
  | "senja"
  | "malam"
  | "demo";
export type WeatherKind = "cerah" | "berawan" | "hujan" | "badai" | "kabut";
export type WeatherMode = "auto" | WeatherKind;
export type LightsMode = "auto" | "on" | "off";
export type CrowdLevel = "sepi" | "normal" | "ramai";
export type Quality = "hemat" | "seimbang" | "tinggi";

export interface RsiSettings {
  time: TimeMode;
  weather: WeatherMode;
  lights: LightsMode;
  crowd: CrowdLevel;
  people: boolean;
  vehicles: boolean;
  /** Kehalusan gerak & ketajaman; lihat QUALITY. */
  quality: Quality;
  /** Hiasan hari besar & kembang api otomatis. */
  seasonal: boolean;
  /** Mode Tenang: sembunyikan semua widget, hanya pemandangan RS. */
  quiet: boolean;
  /** Koreksi menit jadwal salat per waktu. */
  prayerAdjust: PrayerAdjust;
  /** Lokasi cuaca live (default: Gondanglegi, Kab. Malang). */
  lat: number;
  lon: number;
}

export interface LiveWeather {
  kind: WeatherKind;
  /** 0..1, intensitas hujan (0 jika tidak hujan). */
  rain: number;
  cloudCover: number;
  tempC: number | null;
  code: number;
  label: string;
  fetchedAt: number;
}

export interface RsiStatus {
  hour: number;
  isNight: boolean;
  weather: WeatherKind;
  lampsOn: boolean;
  phaseLabel: string;
  webgl: boolean;
}

const LS_KEY = "retrodesk_rsi_scene_v1";

export const TIME_HOURS: Record<Exclude<TimeMode, "auto" | "demo">, number> = {
  pagi: 7.1,
  siang: 12.2,
  sore: 16.95,
  senja: 17.85,
  malam: 21.2,
};

/** fps, batas jumlah piksel, dan kerapatan piksel tertinggi per pilihan kualitas. */
export const QUALITY: Record<Quality, { fps: number; pixels: number; dpr: number }> = {
  hemat: { fps: 20, pixels: 1_200_000, dpr: 1 },
  seimbang: { fps: 30, pixels: 2_000_000, dpr: 1.5 },
  tinggi: { fps: 60, pixels: 4_000_000, dpr: 2 },
};

const DEFAULTS: RsiSettings = {
  time: "auto",
  weather: "auto",
  lights: "auto",
  crowd: "normal",
  people: true,
  vehicles: true,
  quality: "seimbang",
  seasonal: true,
  quiet: false,
  prayerAdjust: {},
  lat: -8.1756,
  lon: 112.6352,
};

function load(): RsiSettings {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const { fps, ...saved } = JSON.parse(raw) as Partial<RsiSettings> & { fps?: number };
      const merged = { ...DEFAULTS, ...saved };
      // Versi lama hanya punya pilihan "60 fps"
      if (!saved.quality && fps === 60) merged.quality = "tinggi";
      if (!(merged.quality in QUALITY)) merged.quality = DEFAULTS.quality;
      return merged;
    }
  } catch {
    // abaikan
  }
  return { ...DEFAULTS };
}

export const rsi = $state({
  settings: load(),
  live: null as LiveWeather | null,
  liveError: null as string | null,
  /** Pratinjau kembang api sampai waktu ini (epoch ms); tidak disimpan. */
  fireworksUntil: 0,
  /** Hiasan yang sedang dipratinjau; tidak disimpan. */
  seasonPreview: null as Season | null,
  /** Koreksi hari kalender Hijriah, disalin dari pengaturan aplikasi. */
  hijriOffset: 0,
  status: {
    hour: 12,
    isNight: false,
    weather: "cerah",
    lampsOn: false,
    phaseLabel: "Siang",
    webgl: true,
  } as RsiStatus,
});

export function updateRsi(patch: Partial<RsiSettings>) {
  rsi.settings = { ...rsi.settings, ...patch };
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(rsi.settings));
  } catch {
    // abaikan
  }
  if (patch.weather === "auto" || patch.lat !== undefined || patch.lon !== undefined) {
    void refreshLiveWeather(true);
  }
}

/** Pratinjau kembang api selama 45 detik (langit ikut menjadi malam). */
export function previewFireworks() {
  rsi.fireworksUntil = Date.now() + 45_000;
}

let previewTimer: ReturnType<typeof setTimeout> | null = null;

/** Tampilkan hiasan hari besar tertentu; kembali otomatis setelah 10 menit. */
export function previewSeason(season: Season | null) {
  if (previewTimer) clearTimeout(previewTimer);
  rsi.seasonPreview = season;
  previewTimer = season ? setTimeout(() => (rsi.seasonPreview = null), 10 * 60_000) : null;
}

/** Toggle cepat lampu RS berdasarkan kondisi yang sedang tampil. */
export function toggleLamps() {
  updateRsi({ lights: rsi.status.lampsOn ? "off" : "on" });
}

// ------------------------------------------------------------ cuaca live
// Open-Meteo: gratis, tanpa API key. Hanya koordinat lokasi yang dikirim.

function mapWmo(code: number): { kind: WeatherKind; rain: number; label: string } {
  if (code === 0) return { kind: "cerah", rain: 0, label: "Cerah" };
  if (code === 1) return { kind: "cerah", rain: 0, label: "Cerah berawan" };
  if (code === 2) return { kind: "berawan", rain: 0, label: "Berawan sebagian" };
  if (code === 3) return { kind: "berawan", rain: 0, label: "Mendung" };
  if (code === 45 || code === 48) return { kind: "kabut", rain: 0, label: "Berkabut" };
  if (code >= 51 && code <= 57)
    return { kind: "hujan", rain: 0.3 + (code - 51) * 0.06, label: "Gerimis" };
  if (code >= 61 && code <= 67) {
    const lvl = code === 61 || code === 66 ? 0.5 : code === 63 ? 0.75 : 1.0;
    return { kind: "hujan", rain: lvl, label: lvl < 0.6 ? "Hujan ringan" : lvl < 0.9 ? "Hujan sedang" : "Hujan lebat" };
  }
  if (code >= 71 && code <= 77) return { kind: "hujan", rain: 0.5, label: "Hujan" };
  if (code >= 80 && code <= 82) {
    const lvl = code === 80 ? 0.55 : code === 81 ? 0.8 : 1.0;
    return { kind: "hujan", rain: lvl, label: "Hujan lokal" };
  }
  if (code >= 95) return { kind: "badai", rain: 1, label: "Hujan petir" };
  return { kind: "berawan", rain: 0, label: "Berawan" };
}

let inflight: Promise<void> | null = null;

export async function refreshLiveWeather(force = false): Promise<void> {
  if (rsi.settings.weather !== "auto") return;
  const fresh = rsi.live && Date.now() - rsi.live.fetchedAt < 14 * 60 * 1000;
  if (fresh && !force) return;
  if (inflight) return inflight;
  const { lat, lon } = rsi.settings;
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&current=temperature_2m,weather_code,cloud_cover&timezone=auto`;
  inflight = (async () => {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        current?: { temperature_2m?: number; weather_code?: number; cloud_cover?: number };
      };
      const code = data.current?.weather_code ?? 0;
      const mapped = mapWmo(code);
      rsi.live = {
        ...mapped,
        code,
        tempC: data.current?.temperature_2m ?? null,
        cloudCover: (data.current?.cloud_cover ?? 30) / 100,
        fetchedAt: Date.now(),
      };
      rsi.liveError = null;
    } catch (err) {
      rsi.liveError = `Cuaca live tidak tersedia (${String((err as Error)?.message ?? err)}). Memakai cuaca cerah.`;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}
