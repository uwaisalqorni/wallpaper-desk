import type { HijriDate, SeasonalResolution } from "./types";

const HIJRI_MONTHS_ID = [
  "Muharram",
  "Safar",
  "Rabiul Awal",
  "Rabiul Akhir",
  "Jumadil Awal",
  "Jumadil Akhir",
  "Rajab",
  "Syaban",
  "Ramadhan",
  "Syawal",
  "Dzulqaidah",
  "Dzulhijjah",
];

function gregorianToJdn(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

export function toHijriJS(date: Date, offsetDays = 0): HijriDate {
  const adjusted = new Date(date.getTime() + offsetDays * 86400000);
  const jdn = gregorianToJdn(
    adjusted.getFullYear(),
    adjusted.getMonth() + 1,
    adjusted.getDate(),
  );

  const l0 = jdn - 1948440 + 10632;
  const n = Math.floor((l0 - 1) / 10631);
  const l1 = l0 - 10631 * n + 354;
  const j =
    Math.floor((10985 - l1) / 5316) * Math.floor((50 * l1) / 17719) +
    Math.floor(l1 / 5670) * Math.floor((43 * l1) / 15238);
  const l2 =
    l1 -
    Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
    29;

  const month = Math.min(12, Math.max(1, Math.floor((24 * l2) / 709)));
  const day = Math.max(1, l2 - Math.floor((709 * month) / 24));
  const year = 30 * n + j - 30;
  const month_name = HIJRI_MONTHS_ID[month - 1] ?? "Muharram";

  return {
    year,
    month,
    day,
    month_name,
    formatted: `${day} ${month_name} ${year} H`,
  };
}

export function resolveSeasonalThemeJS(
  selectedThemeId: string,
  followSeason: boolean,
  hijriOffsetDays: number,
  previewSeason: string | null,
): SeasonalResolution {
  const today = new Date();
  const hijri = toHijriJS(today, hijriOffsetDays);
  const m = today.getMonth() + 1;
  const d = today.getDate();

  const is_ramadhan = previewSeason === "ramadhan" || hijri.month === 9;
  const is_new_year =
    previewSeason === "tahun_baru" ||
    (m === 12 && d === 31) ||
    (m === 1 && d <= 2);

  if (followSeason) {
    if (is_ramadhan) {
      return {
        active_theme_id: "ramadhan",
        season_reason: `Mode Ikut Musim: Bulan Suci Ramadhan (${hijri.formatted})`,
        hijri,
        is_ramadhan: true,
        is_new_year,
      };
    }
    if (is_new_year) {
      return {
        active_theme_id: "tahun_baru",
        season_reason: "Mode Ikut Musim: Perayaan Tahun Baru",
        hijri,
        is_ramadhan: false,
        is_new_year: true,
      };
    }
  }

  return {
    active_theme_id: selectedThemeId,
    season_reason: null,
    hijri,
    is_ramadhan,
    is_new_year,
  };
}
