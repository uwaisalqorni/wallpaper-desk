// Tata letak bawaan: dua kolom di tepi layar supaya papan nama & pintu utama RS
// tetap terlihat. Posisi AUTO dihitung dari lebar layar, jadi ikut menyesuaikan
// saat resolusi berubah; begitu digeser pengguna, posisinya menjadi tetap.
import type { RetroDeskSnapshot, WidgetPosition } from "./types";

export const AUTO = -1;
export const WIDGET_IDS = ["clock", "prayer", "todo", "calendar", "pomodoro", "journal"];
const LEFT = ["clock", "prayer", "todo"];
const RIGHT = ["calendar", "pomodoro", "journal"];
const MARGIN = 24;
/** Lebar kolom kanan = widget terlebar (kalender, w-80). */
const RIGHT_W = 320;

export function resolvePosition(id: string, pos: WidgetPosition | undefined, vw: number, top: number) {
  if (pos && pos.x !== AUTO) return { x: pos.x, y: pos.y };
  const left = LEFT.indexOf(id);
  // Selisih 1px hanya menentukan urutan; jaraknya diatur susunan otomatis
  if (left >= 0) return { x: MARGIN, y: top + left };
  return { x: Math.max(MARGIN, vw - RIGHT_W - MARGIN), y: top + RIGHT.indexOf(id) };
}

/** Semua widget kembali ke kolomnya; yang jarang dipakai dilipat. */
export function tidyPositions(cur: Record<string, WidgetPosition>, vh: number): Record<string, WidgetPosition> {
  const out = { ...cur };
  for (const id of WIDGET_IDS) {
    const collapsed = id === "pomodoro" || id === "journal" || (id === "todo" && vh < 900);
    out[id] = { x: AUTO, y: AUTO, visible: cur[id]?.visible ?? true, collapsed };
  }
  return out;
}

// Posisi bawaan versi lama: [web/Lively, aplikasi Windows]
const OLD: Record<string, Array<[number, number]>> = {
  clock: [[36, 32], [40, 36]],
  todo: [[36, 230], [40, 240]],
  pomodoro: [[368, 32], [375, 36]],
  calendar: [[905, 32], [910, 36]],
  journal: [[368, 320], [375, 325]],
};
const OLD_NOTES: Record<string, { from: Array<[number, number]>; to: [number, number] }> = {
  "note-1": { from: [[690, 340], [695, 345]], to: [352, 30] },
  "note-2": { from: [[705, 512], [710, 515]], to: [580, 34] },
};
const at = (p: { x: number; y: number } | undefined, list: Array<[number, number]>) =>
  Boolean(p) && list.some(([x, y]) => p!.x === x && p!.y === y);

/**
 * Pindahkan ke tata letak baru hanya bila SEMUA widget masih di posisi bawaan
 * lama. Susunan yang pernah diubah pengguna tidak disentuh.
 */
export function migrateLayout(snap: RetroDeskSnapshot, vh: number): boolean {
  const pos = snap.settings.widget_positions;
  if (!Object.entries(OLD).every(([id, list]) => at(pos[id], list))) return false;
  snap.settings.widget_positions = tidyPositions(pos, vh);
  snap.sticky_notes = snap.sticky_notes.map((n) => {
    const m = OLD_NOTES[n.id];
    return m && at(n, m.from) ? { ...n, x: m.to[0], y: m.to[1] } : n;
  });
  return true;
}
