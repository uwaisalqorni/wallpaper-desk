// Jadwal suasana musiman RSI. Fungsi murni: mudah diuji tanpa engine.

/** 31 Desember s.d. 2 Januari. */
export function isNewYearSeason(d: Date): boolean {
  const m = d.getMonth();
  const day = d.getDate();
  return (m === 11 && day === 31) || (m === 0 && day <= 2);
}

/**
 * Kepadatan kembang api 0..1 menurut jam sungguhan.
 * Puncaknya pergantian tahun: 31 Des 23:59:30 s.d. 1 Jan 00:10.
 */
export function newYearFireworks(d: Date): number {
  if (!isNewYearSeason(d)) return 0;
  const h = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  if (d.getMonth() === 11) {
    if (h >= 24 - 30 / 3600) return 1;
    if (h >= 23.5) return 0.4;
    return h >= 18.5 ? 0.15 : 0;
  }
  if (d.getDate() === 1 && h < 1) return h < 10 / 60 ? 1 : 0.4;
  return h >= 18.5 && h < 23 ? 0.15 : 0;
}

/** Malam HUT RSI (14 September): kembang api ringan pukul 18.30-21.00. */
export function anniversaryFireworks(d: Date): number {
  if (d.getMonth() !== 8 || d.getDate() !== 14) return 0;
  const h = d.getHours() + d.getMinutes() / 60;
  return h >= 18.5 && h < 21 ? 0.3 : 0;
}

// ------------------------------------------------------------ hiasan hari besar
/** HUT RSI Gondanglegi: 14 September, ke-42 pada 2027. */
const RSI_FOUNDED = 1985;
export const rsiAge = (year: number) => year - RSI_FOUNDED;

export type Season = "hutrsi" | "ramadhan" | "idulfitri" | "iduladha" | "merdeka" | "hkn";

export const SEASON_LABEL: Record<Season, string> = {
  hutrsi: "HUT RSI",
  ramadhan: "Ramadhan",
  idulfitri: "Idulfitri",
  iduladha: "Iduladha",
  merdeka: "17 Agustus",
  hkn: "Hari Kesehatan",
};

/** Hiasan yang terpasang pada tanggal itu. `h` = tanggal Hijriah (sudah dikoreksi). */
export function activeSeason(d: Date, h: { month: number; day: number }): Season | null {
  if (h.month === 9) return "ramadhan";
  if (h.month === 10 && h.day <= 7) return "idulfitri";
  // 10 Dzulhijjah dan hari tasyrik
  if (h.month === 12 && h.day >= 10 && h.day <= 13) return "iduladha";
  if (d.getMonth() === 7) return "merdeka"; // sepanjang Agustus
  // seminggu sebelum s.d. seminggu sesudah 14 September
  if (d.getMonth() === 8 && d.getDate() >= 7 && d.getDate() <= 21) return "hutrsi";
  if (d.getMonth() === 10 && d.getDate() === 12) return "hkn";
  return null;
}

/** Tahun yang ditulis pada pratinjau: perayaan berikutnya bila tahun ini sudah lewat. */
export function previewYear(s: Season, d: Date): number {
  const last: Partial<Record<Season, [number, number]>> = { merdeka: [7, 31], hutrsi: [8, 21], hkn: [10, 12] };
  const end = last[s];
  const y = d.getFullYear();
  return end && d > new Date(y, end[0], end[1], 23, 59, 59) ? y + 1 : y;
}

/** Dua spanduk di kiri & kanan papan nama. */
export function seasonBanners(s: Season, year: number, hijriYear: number): [string, string] {
  switch (s) {
    case "hutrsi":
      return ["Dirgahayu RSI Gondanglegi", `HUT ke-${rsiAge(year)}`];
    case "ramadhan":
      return ["Marhaban ya Ramadhan", `${hijriYear} Hijriah`];
    case "idulfitri":
      return [`Selamat Idulfitri ${hijriYear} H`, "Mohon Maaf Lahir Batin"];
    case "iduladha":
      return ["Selamat Hari Raya", `Iduladha ${hijriYear} H`];
    case "merdeka":
      return ["Dirgahayu Indonesia", `HUT ke-${year - 1945} RI`];
    case "hkn":
      return ["Hari Kesehatan Nasional", `HKN ke-${year - 1964}`];
  }
}

/** Ucapan pada hari utamanya saja; hari biasa dalam musim itu = null. */
export function seasonGreeting(d: Date, h: { year: number; month: number; day: number }): string | null {
  const m = d.getMonth() + 1;
  const day = d.getDate();
  if (h.month === 9 && h.day === 1) return `🌙 Marhaban ya Ramadhan ${h.year} H. Selamat menunaikan ibadah puasa.`;
  if (h.month === 10 && h.day <= 2) return `Selamat Hari Raya Idulfitri ${h.year} H. Mohon maaf lahir dan batin.`;
  if (h.month === 12 && h.day === 10) return `Selamat Hari Raya Iduladha ${h.year} H dari RSI Gondanglegi.`;
  if (m === 9 && day === 14) return `🎂 Dirgahayu RSI Gondanglegi ke-${rsiAge(d.getFullYear())}! Terima kasih atas pengabdiannya.`;
  if (m === 8 && day === 17) return `🎉 Dirgahayu Republik Indonesia ke-${d.getFullYear() - 1945}!`;
  if (m === 11 && day === 12) return `💚 Selamat Hari Kesehatan Nasional ke-${d.getFullYear() - 1964}.`;
  if (m === 1 && day === 1) return `🎆 Selamat Tahun Baru ${d.getFullYear()} dari RSI Gondanglegi!`;
  return null;
}
