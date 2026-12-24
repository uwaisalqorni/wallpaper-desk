import { invoke } from "@tauri-apps/api/core";
import { resolveSeasonJS } from "./hijri";
import type {
  AppSettings,
  CalendarEvent,
  DailyStats,
  DesktopMode,
  JournalEntry,
  RetroDeskSnapshot,
  SeasonalResolution,
  StickyNote,
  TodoItem,
} from "./types";

const isTauriRuntime = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const LS_KEY = "retrodesk_fallback_snapshot_v1";

function todayStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function defaultFallbackSnapshot(): RetroDeskSnapshot {
  const today = todayStr();
  return {
    settings: {
      theme_id: "rsi_gondanglegi",
      follow_season: true,
      hijri_offset_days: 0,
      desktop_mode: "windowed",
      clock_24h: true,
      clock_style: "auto",
      show_particles: true,
      auto_pause_fullscreen: true,
      cat: {
        enabled: true,
        name: "Mochi",
        fur_preset: "oren",
        x_percent: 68,
        sound_enabled: true,
      },
      pomodoro: {
        focus_minutes: 25,
        short_break_minutes: 5,
        long_break_minutes: 15,
        sound_enabled: true,
        ambient_sound: "none",
        long_break_every: 4,
        auto_start: false,
        daily_target: 4,
      },
      widget_positions: {
        clock: { x: 36, y: 32, visible: true, collapsed: false },
        todo: { x: 36, y: 230, visible: true, collapsed: false },
        pomodoro: { x: 368, y: 32, visible: true, collapsed: false },
        calendar: { x: 905, y: 32, visible: true, collapsed: false },
        journal: { x: 368, y: 320, visible: true, collapsed: false },
      },
      gcal_client_id: "",
    },
    todos: [
      {
        id: "todo-1",
        text: "Coba klik & centang tugas langsung di wallpaper",
        completed: false,
        priority: "high",
        created_at: today,
        completed_date: null,
      },
      {
        id: "todo-2",
        text: "Geser sticky note & tulis catatan singkat",
        completed: false,
        priority: "normal",
        created_at: today,
        completed_date: null,
      },
      {
        id: "todo-3",
        text: "Coba ganti suasana RS & elus kucing",
        completed: true,
        priority: "low",
        created_at: today,
        completed_date: today,
      },
    ],
    sticky_notes: [
      {
        id: "note-1",
        text: "Selamat datang di RetroDesk Pack!\nKlik untuk menulis, drag bagian atas untuk pindah posisi.",
        color: "#FFF3A1",
        x: 690,
        y: 340,
        width: 205,
        height: 155,
        rotation: -2,
        pinned: true,
      },
      {
        id: "note-2",
        text: "Fokus hari ini:\n• Minum air putih\n• 2 sesi Pomodoro",
        color: "#FFD1DC",
        x: 705,
        y: 512,
        width: 195,
        height: 135,
        rotation: 1.8,
        pinned: false,
      },
    ],
    journal_entries: {},
    calendar_events: [
      {
        id: "evt-1",
        title: "Mulai hari produktif bersama RetroDesk",
        date: today,
        start_time: "09:00",
        end_time: "09:30",
        source: "local",
        location: "Meja Kerja",
        description: null,
      },
    ],
    daily_stats: {},
    gcal_connected: false,
    gcal_email: null,
  };
}

function readLocalFallback(): RetroDeskSnapshot {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return JSON.parse(raw) as RetroDeskSnapshot;
  } catch {
    // ignore
  }
  const snap = defaultFallbackSnapshot();
  localStorage.setItem(LS_KEY, JSON.stringify(snap));
  return snap;
}

function writeLocalFallback(snap: RetroDeskSnapshot) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(snap));
  } catch {
    // ignore
  }
}

export async function getSnapshot(): Promise<RetroDeskSnapshot> {
  if (isTauriRuntime()) {
    return invoke<RetroDeskSnapshot>("get_snapshot");
  }
  return readLocalFallback();
}

export async function saveSettings(
  settings: AppSettings,
): Promise<SeasonalResolution> {
  if (isTauriRuntime()) {
    return invoke<SeasonalResolution>("save_settings", { settings });
  }
  const snap = readLocalFallback();
  snap.settings = settings;
  writeLocalFallback(snap);
  return getSeasonalResolution(null);
}

export async function getSeasonalResolution(
  previewSeason: string | null,
): Promise<SeasonalResolution> {
  if (isTauriRuntime()) {
    return invoke<SeasonalResolution>("get_seasonal_resolution", {
      previewSeason,
    });
  }
  const snap = readLocalFallback();
  return resolveSeasonJS(
    snap.settings.follow_season,
    snap.settings.hijri_offset_days,
    previewSeason,
  );
}

export async function saveTodos(todos: TodoItem[]): Promise<void> {
  if (isTauriRuntime()) {
    return invoke("save_todos", { todos });
  }
  const snap = readLocalFallback();
  snap.todos = todos;
  writeLocalFallback(snap);
}

export async function saveStickyNotes(notes: StickyNote[]): Promise<void> {
  if (isTauriRuntime()) {
    return invoke("save_sticky_notes", { notes });
  }
  const snap = readLocalFallback();
  snap.sticky_notes = notes;
  writeLocalFallback(snap);
}

export async function saveJournalEntry(
  entry: JournalEntry,
): Promise<Record<string, JournalEntry>> {
  if (isTauriRuntime()) {
    return invoke<Record<string, JournalEntry>>("save_journal_entry", {
      entry,
    });
  }
  const snap = readLocalFallback();
  snap.journal_entries[entry.date] = entry;
  writeLocalFallback(snap);
  return snap.journal_entries;
}

export async function recordPomodoro(
  minutes: number,
): Promise<Record<string, DailyStats>> {
  if (isTauriRuntime()) {
    return invoke<Record<string, DailyStats>>("record_pomodoro", { minutes });
  }
  const snap = readLocalFallback();
  const today = todayStr();
  const cur = snap.daily_stats[today] ?? {
    date: today,
    pomodoro_sessions: 0,
    focus_minutes_total: 0,
  };
  cur.pomodoro_sessions += 1;
  cur.focus_minutes_total += minutes;
  snap.daily_stats[today] = cur;
  writeLocalFallback(snap);
  return snap.daily_stats;
}

export async function saveCalendarEvents(
  events: CalendarEvent[],
): Promise<void> {
  if (isTauriRuntime()) {
    return invoke("save_calendar_events", { events });
  }
  const snap = readLocalFallback();
  snap.calendar_events = events;
  writeLocalFallback(snap);
}

export async function getAutostart(): Promise<boolean> {
  return isTauriRuntime() ? invoke<boolean>("get_autostart") : false;
}

export async function setAutostart(on: boolean): Promise<boolean> {
  return isTauriRuntime() ? invoke<boolean>("set_autostart", { on }) : false;
}

export async function getPowerPaused(): Promise<boolean> {
  return isTauriRuntime() ? invoke<boolean>("get_power_paused") : false;
}

export async function setDesktopMode(mode: DesktopMode): Promise<string> {
  if (isTauriRuntime()) {
    return invoke<string>("set_desktop_mode", { mode });
  }
  const snap = readLocalFallback();
  snap.settings.desktop_mode = mode;
  writeLocalFallback(snap);
  return `Preview mode: ${mode}`;
}

export async function connectGoogleCalendar(
  clientId: string,
  clientSecret: string | null,
): Promise<string | null> {
  if (isTauriRuntime()) {
    return invoke<string | null>("connect_google_calendar", {
      clientId,
      clientSecret,
    });
  }
  throw new Error(
    "Integrasi Google Calendar OAuth hanya aktif pada aplikasi desktop RetroDesk Pack.",
  );
}

export async function syncGoogleCalendar(): Promise<CalendarEvent[]> {
  if (isTauriRuntime()) {
    return invoke<CalendarEvent[]>("sync_google_calendar");
  }
  return readLocalFallback().calendar_events;
}

export async function createGoogleCalendarEvent(
  event: CalendarEvent,
): Promise<CalendarEvent[]> {
  if (isTauriRuntime()) {
    return invoke<CalendarEvent[]>("create_google_calendar_event", { event });
  }
  const snap = readLocalFallback();
  snap.calendar_events.push(event);
  writeLocalFallback(snap);
  return snap.calendar_events;
}

export async function disconnectGoogleCalendar(): Promise<CalendarEvent[]> {
  if (isTauriRuntime()) {
    return invoke<CalendarEvent[]>("disconnect_google_calendar");
  }
  const snap = readLocalFallback();
  snap.gcal_connected = false;
  snap.gcal_email = null;
  snap.calendar_events = snap.calendar_events.filter(
    (e) => e.source !== "google",
  );
  writeLocalFallback(snap);
  return snap.calendar_events;
}
