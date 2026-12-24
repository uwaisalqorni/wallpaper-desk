export type DesktopMode = "windowed" | "interactive_desktop" | "worker_w";

export interface TodoItem {
  id: string;
  text: string;
  completed: boolean;
  priority: "low" | "normal" | "high";
  created_at: string;
  completed_date: string | null;
  /** Tenggat opsional (YYYY-MM-DD). */
  due_date?: string | null;
}

export interface StickyNote {
  id: string;
  text: string;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  pinned: boolean;
}

export interface JournalEntry {
  date: string;
  mood: "happy" | "calm" | "focused" | "tired" | "grateful";
  content: string;
  updated_at: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  date: string;
  start_time: string | null;
  end_time: string | null;
  source: "local" | "google";
  location: string | null;
  description: string | null;
}

export interface WidgetPosition {
  x: number;
  y: number;
  visible: boolean;
  collapsed: boolean;
}

export type CatFurPreset =
  | "oren"
  | "tuxedo"
  | "putih"
  | "abu"
  | "calico"
  | "hitam"
  | "siamese";

export interface CatConfig {
  enabled: boolean;
  name: string;
  fur_preset: CatFurPreset;
  x_percent: number;
  sound_enabled: boolean;
}

export interface PomodoroSettings {
  focus_minutes: number;
  short_break_minutes: number;
  long_break_minutes: number;
  sound_enabled: boolean;
  ambient_sound: "none" | "rain" | "cafe" | "brown";
  /** Istirahat panjang setiap N sesi fokus (bawaan 4). */
  long_break_every?: number;
  /** Lanjut otomatis ke fase berikutnya. */
  auto_start?: boolean;
  /** Target sesi fokus per hari (bawaan 4). */
  daily_target?: number;
}

export interface DailyStats {
  date: string;
  pomodoro_sessions: number;
  focus_minutes_total: number;
}

export interface AppSettings {
  /** Peninggalan versi multi-tema; dipertahankan agar data lama tetap terbaca. */
  theme_id: string;
  follow_season: boolean;
  hijri_offset_days: number;
  desktop_mode: DesktopMode;
  clock_24h: boolean;
  clock_style: "auto" | "flip" | "digital" | "analog";
  /** Peninggalan versi multi-tema (tidak dipakai lagi). */
  show_particles: boolean;
  auto_pause_fullscreen: boolean;
  cat: CatConfig;
  pomodoro: PomodoroSettings;
  widget_positions: Record<string, WidgetPosition>;
  gcal_client_id: string;
}

export interface HijriDate {
  year: number;
  month: number;
  day: number;
  month_name: string;
  formatted: string;
}

export interface SeasonalResolution {
  season: "ramadhan" | "tahun_baru" | null;
  season_reason: string | null;
  hijri: HijriDate;
  is_ramadhan: boolean;
  is_new_year: boolean;
}

export interface RetroDeskSnapshot {
  settings: AppSettings;
  todos: TodoItem[];
  sticky_notes: StickyNote[];
  journal_entries: Record<string, JournalEntry>;
  calendar_events: CalendarEvent[];
  daily_stats: Record<string, DailyStats>;
  gcal_connected: boolean;
  gcal_email: string | null;
}

export type ClockVariant = "flip" | "digital" | "analog";

export interface ThemeDefinition {
  isDark: boolean;
  accent: string;
  accentSoft: string;
  widgetBg: string;
  /** Latar kaca tipis untuk widget di atas foto. */
  glassBg: string;
  widgetBorder: string;
  textPrimary: string;
  textMuted: string;
  clockVariant: ClockVariant;
  catZoneYPercent: number;
  stickyPalette: string[];
  /** Palet widget pengganti saat adegan sedang malam (tema dinamis). */
  nightVariant?: Partial<
    Pick<
      ThemeDefinition,
      "isDark" | "accent" | "accentSoft" | "widgetBg" | "glassBg" | "widgetBorder" | "textPrimary" | "textMuted"
    >
  >;
}
