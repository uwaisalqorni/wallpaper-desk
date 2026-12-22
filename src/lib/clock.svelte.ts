// Jam bersama untuk semua widget: satu detak yang selaras dengan pergantian
// detik, sehingga jam, tanggal "hari ini", kalender dan jurnal ikut berganti
// tepat tengah malam walaupun wallpaper berjalan berhari-hari.

export const clock = $state({ now: new Date() });

let timer: ReturnType<typeof setTimeout> | null = null;

function tick() {
  clock.now = new Date();
  // Jadwalkan tepat di awal detik berikutnya (anti drift / lompat detik)
  timer = setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
}

if (typeof window !== "undefined" && timer === null) {
  tick();
  // Setelah komputer bangun dari sleep / tab kembali terlihat, segarkan segera
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      if (timer) clearTimeout(timer);
      tick();
    }
  });
}

export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function parseKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(key: string, delta: number): string {
  const d = parseKey(key);
  d.setDate(d.getDate() + delta);
  return dateKey(d);
}

/** "Kamis, 17 Des" */
export function shortDateLabel(key: string): string {
  return parseKey(key).toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
}

export function greeting(hour: number): string {
  if (hour < 4) return "Selamat malam";
  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 18) return "Selamat sore";
  return "Selamat malam";
}
