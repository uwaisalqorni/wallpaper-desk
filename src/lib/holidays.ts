// Hari libur nasional Indonesia yang bisa dihitung tanpa internet.
// Hari besar Islam dihitung dari kalender Hijriah tabular (bisa bergeser ±1 hari
// dari keputusan pemerintah/sidang isbat) sehingga ditandai "perkiraan".
// Imlek, Nyepi dan Waisak tidak disertakan (butuh kalender lunisolar).

import { dateKey } from "./clock.svelte";
import { toHijriJS } from "./hijri";

export interface Holiday {
  name: string;
  approx?: boolean;
}

const FIXED: Record<string, string> = {
  "01-01": "Tahun Baru Masehi",
  "05-01": "Hari Buruh Internasional",
  "06-01": "Hari Lahir Pancasila",
  "08-17": "Hari Kemerdekaan RI",
  "12-25": "Hari Raya Natal",
};

const HIJRI: Record<string, string> = {
  "1-1": "Tahun Baru Islam",
  "3-12": "Maulid Nabi Muhammad SAW",
  "7-27": "Isra Mikraj",
  "10-1": "Hari Raya Idulfitri",
  "10-2": "Hari Raya Idulfitri (hari ke-2)",
  "12-10": "Hari Raya Iduladha",
};

/** Minggu Paskah (algoritma Meeus/Jones/Butcher). */
function easter(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

const cache = new Map<string, Map<string, Holiday>>();

export function holidaysForYear(year: number, hijriOffset = 0): Map<string, Holiday> {
  const ck = `${year}:${hijriOffset}`;
  const hit = cache.get(ck);
  if (hit) return hit;
  const out = new Map<string, Holiday>();

  for (const [md, name] of Object.entries(FIXED)) out.set(`${year}-${md}`, { name });

  const ez = easter(year);
  const shift = (days: number) => {
    const d = new Date(ez);
    d.setDate(d.getDate() + days);
    return dateKey(d);
  };
  out.set(shift(-2), { name: "Wafat Yesus Kristus" });
  out.set(shift(0), { name: "Hari Paskah" });
  out.set(shift(39), { name: "Kenaikan Yesus Kristus" });

  const d = new Date(year, 0, 1);
  while (d.getFullYear() === year) {
    const h = toHijriJS(d, hijriOffset);
    const name = HIJRI[`${h.month}-${h.day}`];
    if (name) {
      const key = dateKey(d);
      if (!out.has(key)) out.set(key, { name, approx: true });
    }
    d.setDate(d.getDate() + 1);
  }

  cache.set(ck, out);
  return out;
}

export function holidayOn(key: string, hijriOffset = 0): Holiday | undefined {
  return holidaysForYear(Number(key.slice(0, 4)), hijriOffset).get(key);
}
