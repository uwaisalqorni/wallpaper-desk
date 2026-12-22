use crate::desktop_layer::DesktopMode;
use chrono::Local;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TodoItem {
    pub id: String,
    pub text: String,
    pub completed: bool,
    pub priority: String, // "low" | "normal" | "high"
    pub created_at: String,
    pub completed_date: Option<String>,
    #[serde(default)]
    pub due_date: Option<String>, // YYYY-MM-DD (opsional)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StickyNote {
    pub id: String,
    pub text: String,
    pub color: String, // hex or preset key
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub rotation: f64,
    pub pinned: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JournalEntry {
    pub date: String, // YYYY-MM-DD
    pub mood: String, // "happy" | "calm" | "focused" | "tired" | "grateful"
    pub content: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CalendarEvent {
    pub id: String,
    pub title: String,
    pub date: String, // YYYY-MM-DD
    pub start_time: Option<String>, // HH:MM
    pub end_time: Option<String>,
    pub source: String, // "local" | "google"
    pub location: Option<String>,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WidgetPosition {
    pub x: f64,
    pub y: f64,
    pub visible: bool,
    pub collapsed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CatConfig {
    pub enabled: bool,
    pub name: String,
    pub fur_preset: String, // "oren" | "tuxedo" | "putih" | "abu" | "calico" | "hitam" | "siamese"
    pub x_percent: f64,
    pub sound_enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PomodoroSettings {
    pub focus_minutes: u32,
    pub short_break_minutes: u32,
    pub long_break_minutes: u32,
    pub sound_enabled: bool,
    pub ambient_sound: String, // "none" | "rain" | "cafe" | "brown"
    #[serde(default = "default_long_every")]
    pub long_break_every: u32,
    #[serde(default)]
    pub auto_start: bool,
    #[serde(default = "default_daily_target")]
    pub daily_target: u32,
}

fn default_long_every() -> u32 {
    4
}

fn default_daily_target() -> u32 {
    4
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DailyStats {
    pub date: String,
    pub pomodoro_sessions: u32,
    pub focus_minutes_total: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSettings {
    pub theme_id: String,
    pub follow_season: bool,
    pub hijri_offset_days: i32,
    pub desktop_mode: DesktopMode,
    pub clock_24h: bool,
    pub clock_style: String, // "auto" | "flip" | "digital" | "analog"
    pub show_particles: bool,
    pub auto_pause_fullscreen: bool,
    pub cat: CatConfig,
    pub pomodoro: PomodoroSettings,
    pub widget_positions: HashMap<String, WidgetPosition>,
    pub gcal_client_id: String,
}

impl Default for AppSettings {
    fn default() -> Self {
        let mut widget_positions = HashMap::new();
        widget_positions.insert(
            "clock".to_string(),
            WidgetPosition { x: 40.0, y: 36.0, visible: true, collapsed: false },
        );
        widget_positions.insert(
            "todo".to_string(),
            WidgetPosition { x: 40.0, y: 240.0, visible: true, collapsed: false },
        );
        widget_positions.insert(
            "pomodoro".to_string(),
            WidgetPosition { x: 375.0, y: 36.0, visible: true, collapsed: false },
        );
        widget_positions.insert(
            "calendar".to_string(),
            WidgetPosition { x: 910.0, y: 36.0, visible: true, collapsed: false },
        );
        widget_positions.insert(
            "journal".to_string(),
            WidgetPosition { x: 375.0, y: 325.0, visible: true, collapsed: false },
        );

        Self {
            theme_id: "pegboard_kuning".to_string(),
            follow_season: true,
            hijri_offset_days: 0,
            desktop_mode: DesktopMode::Windowed,
            clock_24h: true,
            clock_style: "auto".to_string(),
            show_particles: true,
            auto_pause_fullscreen: true,
            cat: CatConfig {
                enabled: true,
                name: "Mochi".to_string(),
                fur_preset: "oren".to_string(),
                x_percent: 68.0,
                sound_enabled: true,
            },
            pomodoro: PomodoroSettings {
                focus_minutes: 25,
                short_break_minutes: 5,
                long_break_minutes: 15,
                sound_enabled: true,
                ambient_sound: "none".to_string(),
                long_break_every: 4,
                auto_start: false,
                daily_target: 4,
            },
            widget_positions,
            gcal_client_id: String::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GoogleAuthTokens {
    pub access_token: String,
    pub refresh_token: Option<String>,
    pub expires_at_epoch: i64,
    pub user_email: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RetroDeskSnapshot {
    pub settings: AppSettings,
    pub todos: Vec<TodoItem>,
    pub sticky_notes: Vec<StickyNote>,
    pub journal_entries: HashMap<String, JournalEntry>,
    pub calendar_events: Vec<CalendarEvent>,
    pub daily_stats: HashMap<String, DailyStats>,
    pub gcal_connected: bool,
    pub gcal_email: Option<String>,
}

pub struct DataStore {
    base_dir: PathBuf,
    lock: Mutex<()>,
}

impl DataStore {
    pub fn new(base_dir: PathBuf) -> Result<Self, String> {
        fs::create_dir_all(&base_dir).map_err(|e| format!("Gagal membuat folder data: {e}"))?;
        let store = Self {
            base_dir,
            lock: Mutex::new(()),
        };
        store.ensure_defaults()?;
        Ok(store)
    }

    fn path(&self, name: &str) -> PathBuf {
        self.base_dir.join(name)
    }

    fn read_json_or<T: serde::de::DeserializeOwned>(&self, name: &str, default_val: T) -> T {
        let p = self.path(name);
        if !p.exists() {
            return default_val;
        }
        match fs::read_to_string(&p) {
            Ok(raw) => serde_json::from_str(&raw).unwrap_or(default_val),
            Err(_) => default_val,
        }
    }

    fn write_atomic<T: Serialize>(&self, name: &str, value: &T) -> Result<(), String> {
        let target = self.path(name);
        let tmp = self.path(&format!("{name}.tmp"));
        let json = serde_json::to_string_pretty(value)
            .map_err(|e| format!("Serialize error ({name}): {e}"))?;
        fs::write(&tmp, json).map_err(|e| format!("Write error ({name}): {e}"))?;
        if target.exists() {
            let _ = fs::remove_file(&target);
        }
        fs::rename(&tmp, &target).map_err(|e| format!("Rename error ({name}): {e}"))?;
        Ok(())
    }

    fn ensure_defaults(&self) -> Result<(), String> {
        let _guard = self.lock.lock().map_err(|_| "Lock error".to_string())?;
        let today = Local::now().format("%Y-%m-%d").to_string();

        if !self.path("settings.json").exists() {
            self.write_atomic("settings.json", &AppSettings::default())?;
        }
        if !self.path("todos.json").exists() {
            let starter_todos = vec![
                TodoItem {
                    id: "todo-1".to_string(),
                    text: "Coba klik & centang tugas langsung di wallpaper".to_string(),
                    completed: false,
                    priority: "high".to_string(),
                    created_at: today.clone(),
                    completed_date: None,
                    due_date: None,
                },
                TodoItem {
                    id: "todo-2".to_string(),
                    text: "Geser sticky note & tulis catatan singkat".to_string(),
                    completed: false,
                    priority: "normal".to_string(),
                    created_at: today.clone(),
                    completed_date: None,
                    due_date: None,
                },
                TodoItem {
                    id: "todo-3".to_string(),
                    text: "Coba ganti 25 tema & elus kucing di meja".to_string(),
                    completed: true,
                    priority: "low".to_string(),
                    created_at: today.clone(),
                    completed_date: Some(today.clone()),
                    due_date: None,
                },
            ];
            self.write_atomic("todos.json", &starter_todos)?;
        }
        if !self.path("sticky_notes.json").exists() {
            let starter_notes = vec![
                StickyNote {
                    id: "note-1".to_string(),
                    text: "Selamat datang di RetroDesk Pack!\nKlik untuk menulis, drag pinggir atas untuk pindah posisi.".to_string(),
                    color: "#FFF3A1".to_string(),
                    x: 695.0,
                    y: 345.0,
                    width: 205.0,
                    height: 155.0,
                    rotation: -2.0,
                    pinned: true,
                },
                StickyNote {
                    id: "note-2".to_string(),
                    text: "Fokus hari ini:\n• Minum air putih\n• 2 sesi Pomodoro".to_string(),
                    color: "#FFD1DC".to_string(),
                    x: 710.0,
                    y: 515.0,
                    width: 195.0,
                    height: 135.0,
                    rotation: 1.8,
                    pinned: false,
                },
            ];
            self.write_atomic("sticky_notes.json", &starter_notes)?;
        }
        if !self.path("calendar.json").exists() {
            let starter_events = vec![CalendarEvent {
                id: "evt-1".to_string(),
                title: "Mulai hari produktif bersama RetroDesk".to_string(),
                date: today,
                start_time: Some("09:00".to_string()),
                end_time: Some("09:30".to_string()),
                source: "local".to_string(),
                location: Some("Meja Kerja".to_string()),
                description: None,
            }];
            self.write_atomic("calendar.json", &starter_events)?;
        }
        Ok(())
    }

    pub fn load_snapshot(&self) -> Result<RetroDeskSnapshot, String> {
        let _guard = self.lock.lock().map_err(|_| "Lock error".to_string())?;
        let settings: AppSettings = self.read_json_or("settings.json", AppSettings::default());
        let todos: Vec<TodoItem> = self.read_json_or("todos.json", Vec::new());
        let sticky_notes: Vec<StickyNote> = self.read_json_or("sticky_notes.json", Vec::new());
        let journal_entries: HashMap<String, JournalEntry> =
            self.read_json_or("journal.json", HashMap::new());
        let calendar_events: Vec<CalendarEvent> = self.read_json_or("calendar.json", Vec::new());
        let daily_stats: HashMap<String, DailyStats> =
            self.read_json_or("daily_stats.json", HashMap::new());
        let gcal_tokens: Option<GoogleAuthTokens> = self.read_json_or("gcal_tokens.json", None);

        Ok(RetroDeskSnapshot {
            settings,
            todos,
            sticky_notes,
            journal_entries,
            calendar_events,
            daily_stats,
            gcal_connected: gcal_tokens.is_some(),
            gcal_email: gcal_tokens.and_then(|t| t.user_email),
        })
    }

    pub fn load_settings(&self) -> AppSettings {
        let _guard = self.lock.lock();
        self.read_json_or("settings.json", AppSettings::default())
    }

    pub fn save_settings(&self, settings: &AppSettings) -> Result<(), String> {
        let _guard = self.lock.lock().map_err(|_| "Lock error".to_string())?;
        self.write_atomic("settings.json", settings)
    }

    pub fn save_todos(&self, todos: &[TodoItem]) -> Result<(), String> {
        let _guard = self.lock.lock().map_err(|_| "Lock error".to_string())?;
        self.write_atomic("todos.json", &todos)
    }

    pub fn save_sticky_notes(&self, notes: &[StickyNote]) -> Result<(), String> {
        let _guard = self.lock.lock().map_err(|_| "Lock error".to_string())?;
        self.write_atomic("sticky_notes.json", &notes)
    }

    pub fn save_journal_entry(&self, entry: JournalEntry) -> Result<HashMap<String, JournalEntry>, String> {
        let _guard = self.lock.lock().map_err(|_| "Lock error".to_string())?;
        let mut map: HashMap<String, JournalEntry> =
            self.read_json_or("journal.json", HashMap::new());
        map.insert(entry.date.clone(), entry);
        self.write_atomic("journal.json", &map)?;
        Ok(map)
    }

    pub fn record_pomodoro_session(&self, minutes: u32) -> Result<HashMap<String, DailyStats>, String> {
        let _guard = self.lock.lock().map_err(|_| "Lock error".to_string())?;
        let today = Local::now().format("%Y-%m-%d").to_string();
        let mut stats: HashMap<String, DailyStats> =
            self.read_json_or("daily_stats.json", HashMap::new());
        let entry = stats.entry(today.clone()).or_insert(DailyStats {
            date: today,
            pomodoro_sessions: 0,
            focus_minutes_total: 0,
        });
        entry.pomodoro_sessions += 1;
        entry.focus_minutes_total += minutes;
        self.write_atomic("daily_stats.json", &stats)?;
        Ok(stats)
    }

    pub fn load_calendar_events(&self) -> Vec<CalendarEvent> {
        let _guard = self.lock.lock();
        self.read_json_or("calendar.json", Vec::new())
    }

    pub fn save_calendar_events(&self, events: &[CalendarEvent]) -> Result<(), String> {
        let _guard = self.lock.lock().map_err(|_| "Lock error".to_string())?;
        self.write_atomic("calendar.json", &events)
    }

    pub fn load_gcal_tokens(&self) -> Option<GoogleAuthTokens> {
        let _guard = self.lock.lock();
        self.read_json_or("gcal_tokens.json", None)
    }

    pub fn save_gcal_tokens(&self, tokens: Option<&GoogleAuthTokens>) -> Result<(), String> {
        let _guard = self.lock.lock().map_err(|_| "Lock error".to_string())?;
        match tokens {
            Some(t) => self.write_atomic("gcal_tokens.json", t),
            None => {
                let p = self.path("gcal_tokens.json");
                if p.exists() {
                    let _ = fs::remove_file(p);
                }
                Ok(())
            }
        }
    }

    pub fn data_dir_path(&self) -> &Path {
        &self.base_dir
    }
}
