// Jadwal salat dihitung lokal (tanpa internet) dengan kriteria Kemenag RI:
// Subuh -20°, Isya -18°, Asar bayangan 1x, ihtiyat 2 menit. Zona waktu WIB.

export type PrayerId = "imsak" | "subuh" | "terbit" | "dzuhur" | "ashar" | "maghrib" | "isya";
export type PrayerAdjust = Partial<Record<PrayerId, number>>;

export interface PrayerTime {
  id: PrayerId;
  label: string;
  /** Saat sebenarnya (epoch ms), dibulatkan ke menit. */
  at: number;
  /** Jam WIB "HH:MM". */
  text: string;
}

const LABEL: Record<PrayerId, string> = {
  imsak: "Imsak",
  subuh: "Subuh",
  terbit: "Terbit",
  dzuhur: "Dzuhur",
  ashar: "Ashar",
  maghrib: "Maghrib",
  isya: "Isya",
};
export const FARDHU: PrayerId[] = ["subuh", "dzuhur", "ashar", "maghrib", "isya"];
/** Titik acuan jadwal Kemenag "KAB. MALANG", yang mencakup Gondanglegi. */
export const KAB_MALANG = { lat: -8.13, lon: 112.57, horizon: -1 };
const WIB = 7;
const IHTIYAT = 2;
const DAY = 86_400_000;
const R = Math.PI / 180;

/** Deklinasi (derajat) & perata waktu (menit) untuk saat UTC tertentu. */
function sun(ms: number) {
  const d = ms / DAY + 2440587.5 - 2451545;
  const g = (357.529 + 0.98560028 * d) * R;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R;
  const e = (23.439 - 0.00000036 * d) * R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / R / 15;
  let eqt = q / 15 - ra;
  eqt -= 24 * Math.round(eqt / 24);
  return { decl: Math.asin(Math.sin(e) * Math.sin(L)) / R, eqt: eqt * 60 };
}

/** Tanggal kalender WIB "YYYY-MM-DD" untuk saat ini, apa pun zona komputer. */
export function wibDateKey(ms: number): string {
  return new Date(ms + WIB * 3_600_000).toISOString().slice(0, 10);
}

export function prayerTimes(key: string, adjust: PrayerAdjust = {}, place = KAB_MALANG): PrayerTime[] {
  const { lat, lon, horizon } = place;
  const midnight = Date.parse(`${key}T00:00:00Z`) - WIB * 3_600_000;
  /** Menit sejak 00.00 WIB saat matahari di ketinggian alt (null = transit). */
  const solve = (alt: ((decl: number) => number) | null, side: number, guess: number) => {
    let t = guess;
    for (let i = 0; i < 3; i++) {
      const s = sun(midnight + t * 60_000);
      const noon = 720 + (WIB * 15 - lon) * 4 - s.eqt;
      if (!alt) t = noon;
      else {
        const a = alt(s.decl) * R;
        const c = (Math.sin(a) - Math.sin(lat * R) * Math.sin(s.decl * R)) / (Math.cos(lat * R) * Math.cos(s.decl * R));
        t = noon + (side * Math.acos(Math.max(-1, Math.min(1, c)))) / R * 4;
      }
    }
    return t;
  };
  const ashar = (decl: number) => Math.atan(1 / (1 + Math.tan(Math.abs(lat - decl) * R))) / R;
  const subuh = Math.ceil(solve(() => -20, -1, 260) + IHTIYAT);
  const raw: Array<[PrayerId, number]> = [
    ["imsak", subuh - 10],
    ["subuh", subuh],
    ["terbit", Math.floor(solve(() => horizon, -1, 340) - IHTIYAT)],
    ["dzuhur", Math.ceil(solve(null, 0, 700) + IHTIYAT + 1)],
    ["ashar", Math.ceil(solve(ashar, 1, 900) + IHTIYAT)],
    ["maghrib", Math.ceil(solve(() => horizon, 1, 1070) + IHTIYAT)],
    ["isya", Math.ceil(solve(() => -18, 1, 1140) + IHTIYAT)],
  ];
  return raw.map(([id, base]) => {
    const m = base + (adjust[id] ?? 0);
    const text = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    return { id, label: LABEL[id], at: midnight + m * 60_000, text };
  });
}
