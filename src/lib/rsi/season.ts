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
