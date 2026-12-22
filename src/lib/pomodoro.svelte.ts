// Mesin Pomodoro global.
// - Berbasis timestamp (endAt), jadi tidak melenceng walau tab/wallpaper
//   di-throttle dan tetap akurat setelah komputer bangun dari sleep.
// - Hidup di luar komponen: melipat widget tidak menghentikan timer.
// - Disimpan ke localStorage: Lively memuat ulang wallpaper → timer lanjut.

import {
  playBreakOverChime,
  playPomodoroChime,
  setAmbientSound,
  stopAmbientSound,
  unlockAudio,
} from "./audio";
import { dateKey } from "./clock.svelte";
import type { PomodoroSettings } from "./types";

export type Phase = "focus" | "short" | "long";

const KEY = "retrodesk_pomodoro_state_v1";

const DEFAULTS: PomodoroSettings = {
  focus_minutes: 25,
  short_break_minutes: 5,
  long_break_minutes: 15,
  sound_enabled: true,
  ambient_sound: "none",
  long_break_every: 4,
  auto_start: false,
  daily_target: 4,
};

export const pomo = $state({
  phase: "focus" as Phase,
  running: false,
  remainingMs: 25 * 60_000,
  totalMs: 25 * 60_000,
  /** Sesi fokus yang selesai dalam set ini (menuju istirahat panjang). */
  cycle: 0,
  /** Belum dimulai: durasinya mengikuti pengaturan. */
  fresh: true,
});

interface Persisted {
  phase: Phase;
  running: boolean;
  endAt: number | null;
  remainingMs: number;
  totalMs: number;
  cycle: number;
  fresh: boolean;
  day: string;
}

interface Hooks {
  onFocusComplete?: (minutes: number) => void;
  onPhaseEnd?: (ended: Phase, next: Phase, autoStarted: boolean) => void;
}

let settings: PomodoroSettings = DEFAULTS;
let hooks: Hooks = {};
let endAt: number | null = null;
let cycleDay = "";
let ticker: ReturnType<typeof setInterval> | null = null;
let initialized = false;

export const longEvery = () => Math.max(2, settings.long_break_every ?? 4);

function durationOf(p: Phase): number {
  const m =
    p === "focus"
      ? settings.focus_minutes
      : p === "short"
        ? settings.short_break_minutes
        : settings.long_break_minutes;
  return Math.max(1, Math.round(m || 1)) * 60_000;
}

function persist() {
  if (!initialized) return;
  try {
    const data: Persisted = {
      phase: pomo.phase,
      running: pomo.running,
      endAt,
      remainingMs: pomo.remainingMs,
      totalMs: pomo.totalMs,
      cycle: pomo.cycle,
      fresh: pomo.fresh,
      day: cycleDay,
    };
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

function syncAmbient() {
  const kind = settings.ambient_sound;
  if (pomo.running && pomo.phase === "focus" && kind !== "none") {
    setAmbientSound(kind);
  } else {
    stopAmbientSound();
  }
}

function startTicker() {
  if (ticker) return;
  ticker = setInterval(tick, 250);
}

function stopTicker() {
  if (ticker) clearInterval(ticker);
  ticker = null;
}

function tick() {
  if (!pomo.running || endAt === null) return;
  const left = endAt - Date.now();
  if (left <= 0) {
    complete(endAt);
  } else {
    pomo.remainingMs = left;
  }
}

function complete(finishedAt: number, silent = false) {
  const ended = pomo.phase;
  let next: Phase;
  if (ended === "focus") {
    hooks.onFocusComplete?.(Math.round(pomo.totalMs / 60_000));
    pomo.cycle += 1;
    next = pomo.cycle >= longEvery() ? "long" : "short";
  } else {
    if (ended === "long") pomo.cycle = 0;
    next = "focus";
  }

  if (settings.sound_enabled && !silent) {
    if (ended === "focus") playPomodoroChime();
    else playBreakOverChime();
  }

  pomo.phase = next;
  pomo.totalMs = durationOf(next);
  pomo.remainingMs = pomo.totalMs;

  const auto = Boolean(settings.auto_start) && !silent;
  if (auto) {
    // Mulai dari saat fase sebelumnya selesai (atau sekarang bila sudah lama lewat)
    const base = Date.now() - finishedAt < 5_000 ? finishedAt : Date.now();
    endAt = base + pomo.totalMs;
    pomo.running = true;
    pomo.fresh = false;
    startTicker();
  } else {
    endAt = null;
    pomo.running = false;
    pomo.fresh = true;
    stopTicker();
  }
  hooks.onPhaseEnd?.(ended, next, auto);
  syncAmbient();
  persist();
}

/** Daftarkan callback lalu pulihkan status tersimpan. Panggil sekali dari App. */
export function initPomodoro(s: PomodoroSettings, h: Hooks) {
  settings = { ...DEFAULTS, ...s };
  hooks = h;
  if (initialized) return;
  initialized = true;

  let saved: Persisted | null = null;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) saved = JSON.parse(raw) as Persisted;
  } catch {
    saved = null;
  }

  const today = dateKey(new Date());
  if (saved && (saved.phase === "focus" || saved.phase === "short" || saved.phase === "long")) {
    pomo.phase = saved.phase;
    pomo.cycle = saved.day === today ? Math.max(0, saved.cycle | 0) : 0;
    cycleDay = today;
    pomo.totalMs = saved.totalMs > 0 ? saved.totalMs : durationOf(saved.phase);
    if (saved.running && saved.endAt) {
      endAt = saved.endAt;
      pomo.running = true;
      pomo.fresh = false;
      if (endAt <= Date.now()) {
        // Selesai saat wallpaper/aplikasi tertutup: catat tanpa bunyi.
        complete(endAt, true);
      } else {
        pomo.remainingMs = endAt - Date.now();
        startTicker();
      }
    } else {
      pomo.running = false;
      pomo.fresh = saved.fresh !== false;
      if (pomo.fresh) {
        pomo.totalMs = durationOf(pomo.phase);
        pomo.remainingMs = pomo.totalMs;
      } else {
        pomo.remainingMs = Math.min(saved.remainingMs, pomo.totalMs);
      }
    }
  } else {
    cycleDay = today;
    pomo.totalMs = durationOf("focus");
    pomo.remainingMs = pomo.totalMs;
  }
  syncAmbient();
  persist();

  // Sesudah sleep/hibernate, perbarui segera tanpa menunggu interval berikut
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") tick();
  });
}

/** Ikuti perubahan pengaturan (durasi, suara latar, dsb). */
export function configurePomodoro(s: PomodoroSettings) {
  settings = { ...DEFAULTS, ...s };
  // Jangan menimpa status tersimpan sebelum initPomodoro memulihkannya
  if (!initialized) return;
  if (!pomo.running && pomo.fresh) {
    pomo.totalMs = durationOf(pomo.phase);
    pomo.remainingMs = pomo.totalMs;
    persist();
  }
  syncAmbient();
}

export function startPomodoro() {
  if (pomo.running) return;
  unlockAudio();
  const today = dateKey(new Date());
  if (cycleDay !== today) {
    cycleDay = today;
    if (pomo.phase === "focus") pomo.cycle = 0;
  }
  if (pomo.remainingMs <= 0) pomo.remainingMs = pomo.totalMs;
  endAt = Date.now() + pomo.remainingMs;
  pomo.running = true;
  pomo.fresh = false;
  startTicker();
  syncAmbient();
  persist();
}

export function pausePomodoro() {
  if (!pomo.running) return;
  pomo.remainingMs = Math.max(0, (endAt ?? Date.now()) - Date.now());
  endAt = null;
  pomo.running = false;
  stopTicker();
  syncAmbient();
  persist();
}

export function togglePomodoro() {
  if (pomo.running) pausePomodoro();
  else startPomodoro();
}

export function resetPomodoro() {
  endAt = null;
  pomo.running = false;
  stopTicker();
  pomo.totalMs = durationOf(pomo.phase);
  pomo.remainingMs = pomo.totalMs;
  pomo.fresh = true;
  syncAmbient();
  persist();
}

export function switchPhase(p: Phase) {
  endAt = null;
  pomo.running = false;
  stopTicker();
  pomo.phase = p;
  pomo.totalMs = durationOf(p);
  pomo.remainingMs = pomo.totalMs;
  pomo.fresh = true;
  syncAmbient();
  persist();
}

/** Lewati fase sekarang tanpa mencatat sesi. */
export function skipPhase() {
  const next: Phase =
    pomo.phase === "focus" ? (pomo.cycle + 1 >= longEvery() ? "long" : "short") : "focus";
  if (pomo.phase === "long") pomo.cycle = 0;
  switchPhase(next);
}

/** Tambah 1 menit ke fase berjalan. */
export function addMinute() {
  pomo.totalMs += 60_000;
  pomo.remainingMs += 60_000;
  if (endAt !== null) endAt += 60_000;
  pomo.fresh = false;
  persist();
}

export function formatMs(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export const PHASE_LABEL: Record<Phase, string> = {
  focus: "Fokus",
  short: "Istirahat",
  long: "Istirahat Panjang",
};
