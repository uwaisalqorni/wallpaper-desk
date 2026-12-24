mod autostart;
mod desktop_layer;
mod gcal;
mod seasonal;
mod storage;

use desktop_layer::DesktopMode;
use seasonal::SeasonalResolution;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use storage::{
    AppSettings, CalendarEvent, DailyStats, DataStore, JournalEntry, RetroDeskSnapshot, StickyNote,
    TodoItem,
};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State};

pub struct AppState {
    pub store: Arc<DataStore>,
    pub desktop_mode: Mutex<DesktopMode>,
    pub preview_season: Mutex<Option<String>>,
}

impl AppState {
    pub fn current_desktop_mode(&self) -> DesktopMode {
        *self.desktop_mode.lock().unwrap_or_else(|e| e.into_inner())
    }
}

#[tauri::command]
fn get_snapshot(state: State<AppState>) -> Result<RetroDeskSnapshot, String> {
    state.store.load_snapshot()
}

#[tauri::command]
fn save_settings(
    app: AppHandle,
    state: State<AppState>,
    settings: AppSettings,
) -> Result<SeasonalResolution, String> {
    state.store.save_settings(&settings)?;
    {
        let mut mode_guard = state.desktop_mode.lock().map_err(|_| "Lock error".to_string())?;
        *mode_guard = settings.desktop_mode;
    }
    let preview = state
        .preview_season
        .lock()
        .map_err(|_| "Lock error".to_string())?
        .clone();
    let resolution = seasonal::resolve_season(
        settings.follow_season,
        settings.hijri_offset_days,
        preview.as_deref(),
    );
    let _ = app.emit("retrodesk://season-updated", &resolution);
    Ok(resolution)
}

#[tauri::command]
fn get_seasonal_resolution(
    state: State<AppState>,
    preview_season: Option<String>,
) -> Result<SeasonalResolution, String> {
    {
        let mut p = state.preview_season.lock().map_err(|_| "Lock error".to_string())?;
        *p = preview_season.clone();
    }
    let settings = state.store.load_settings();
    Ok(seasonal::resolve_season(
        settings.follow_season,
        settings.hijri_offset_days,
        preview_season.as_deref(),
    ))
}

#[tauri::command]
fn save_todos(state: State<AppState>, todos: Vec<TodoItem>) -> Result<(), String> {
    state.store.save_todos(&todos)
}

#[tauri::command]
fn save_sticky_notes(state: State<AppState>, notes: Vec<StickyNote>) -> Result<(), String> {
    state.store.save_sticky_notes(&notes)
}

#[tauri::command]
fn save_journal_entry(
    state: State<AppState>,
    entry: JournalEntry,
) -> Result<HashMap<String, JournalEntry>, String> {
    state.store.save_journal_entry(entry)
}

#[tauri::command]
fn record_pomodoro(
    state: State<AppState>,
    minutes: u32,
) -> Result<HashMap<String, DailyStats>, String> {
    state.store.record_pomodoro_session(minutes)
}

#[tauri::command]
fn save_calendar_events(
    state: State<AppState>,
    events: Vec<CalendarEvent>,
) -> Result<(), String> {
    state.store.save_calendar_events(&events)
}

#[tauri::command]
fn set_desktop_mode(
    app: AppHandle,
    state: State<AppState>,
    mode: DesktopMode,
) -> Result<String, String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Main window tidak ditemukan".to_string())?;
    let mut msg = desktop_layer::apply_desktop_mode(&window, mode)?;
    if mode != DesktopMode::Windowed && autostart::enable_once(state.store.data_dir_path()) {
        msg = "Wallpaper aktif, dan akan menyala otomatis bersama Windows".to_string();
    }
    {
        let mut m = state.desktop_mode.lock().map_err(|_| "Lock error".to_string())?;
        *m = mode;
    }
    let mut settings = state.store.load_settings();
    settings.desktop_mode = mode;
    let _ = state.store.save_settings(&settings);
    let _ = app.emit("retrodesk://desktop-mode-changed", mode);
    Ok(msg)
}

#[tauri::command]
fn get_monitors() -> Vec<(i32, i32, i32, i32)> {
    desktop_layer::get_monitors()
}

#[tauri::command]
fn get_autostart() -> bool {
    autostart::is_enabled()
}

#[tauri::command]
fn set_autostart(state: State<AppState>, on: bool) -> Result<bool, String> {
    autostart::set(state.store.data_dir_path(), on)?;
    Ok(autostart::is_enabled())
}

#[tauri::command]
fn get_power_paused() -> bool {
    desktop_layer::is_paused()
}

#[tauri::command]
fn get_data_dir(state: State<AppState>) -> String {
    state.store.data_dir_path().to_string_lossy().to_string()
}

#[tauri::command]
fn connect_google_calendar(
    state: State<AppState>,
    client_id: String,
    client_secret: Option<String>,
) -> Result<Option<String>, String> {
    let mut settings = state.store.load_settings();
    settings.gcal_client_id = client_id.trim().to_string();
    state.store.save_settings(&settings)?;

    let store_clone = Arc::clone(&state.store);
    let tokens = gcal::start_oauth_pkce_flow(store_clone.clone(), client_id, client_secret)?;
    let _ = gcal::sync_google_calendar(store_clone);
    Ok(tokens.user_email)
}

#[tauri::command]
fn sync_google_calendar(state: State<AppState>) -> Result<Vec<CalendarEvent>, String> {
    gcal::sync_google_calendar(Arc::clone(&state.store))
}

#[tauri::command]
fn create_google_calendar_event(
    state: State<AppState>,
    event: CalendarEvent,
) -> Result<Vec<CalendarEvent>, String> {
    gcal::push_event_to_google(Arc::clone(&state.store), &event)?;
    gcal::sync_google_calendar(Arc::clone(&state.store))
}

#[tauri::command]
fn disconnect_google_calendar(state: State<AppState>) -> Result<Vec<CalendarEvent>, String> {
    state.store.save_gcal_tokens(None)?;
    let local_only: Vec<CalendarEvent> = state
        .store
        .load_calendar_events()
        .into_iter()
        .filter(|e| e.source != "google")
        .collect();
    state.store.save_calendar_events(&local_only)?;
    Ok(local_only)
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let mode_interactive =
        MenuItem::with_id(app, "mode_interactive", "Mode Desktop Interaktif", true, None::<&str>)?;
    let mode_workerw =
        MenuItem::with_id(app, "mode_workerw", "Mode Wallpaper (Di Belakang Ikon)", true, None::<&str>)?;
    let mode_windowed =
        MenuItem::with_id(app, "mode_windowed", "Mode Jendela (Preview)", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let show_item = MenuItem::with_id(app, "show", "Tampilkan RetroDesk", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", "Keluar", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &mode_interactive,
            &mode_workerw,
            &mode_windowed,
            &sep1,
            &show_item,
            &quit_item,
        ],
    )?;

    let mut builder = TrayIconBuilder::new()
        .menu(&menu)
        .tooltip("RetroDesk Pack — Interactive Desktop")
        .on_menu_event(|app, event| {
            let id = event.id.as_ref();
            let switch_mode = |mode: DesktopMode| {
                if let Some(win) = app.get_webview_window("main") {
                    if desktop_layer::apply_desktop_mode(&win, mode).is_ok() {
                        if let Some(st) = app.try_state::<AppState>() {
                            if let Ok(mut g) = st.desktop_mode.lock() {
                                *g = mode;
                            }
                            if mode != DesktopMode::Windowed {
                                autostart::enable_once(st.store.data_dir_path());
                            }
                            let mut s = st.store.load_settings();
                            s.desktop_mode = mode;
                            let _ = st.store.save_settings(&s);
                        }
                        let _ = app.emit("retrodesk://desktop-mode-changed", mode);
                    }
                }
            };

            match id {
                "mode_interactive" => switch_mode(DesktopMode::InteractiveDesktop),
                "mode_workerw" => switch_mode(DesktopMode::WorkerW),
                "mode_windowed" => switch_mode(DesktopMode::Windowed),
                "show" => {
                    if let Some(win) = app.get_webview_window("main") {
                        let _ = win.show();
                        let _ = win.set_focus();
                    }
                }
                "quit" => {
                    app.exit(0);
                }
                _ => {}
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.set_focus();
                }
            }
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }

    builder.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Sudah menyala otomatis lalu ikonnya diklik lagi: cukup satu yang berjalan
    if desktop_layer::already_running() {
        return;
    }
    tauri::Builder::default()
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("retrodesk-pack"));
            let store = Arc::new(
                DataStore::new(data_dir).map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))?,
            );
            let initial_settings = store.load_settings();
            let initial_mode = initial_settings.desktop_mode;

            app.manage(AppState {
                store,
                desktop_mode: Mutex::new(initial_mode),
                preview_season: Mutex::new(None),
            });

            setup_tray(app.handle())?;

            if let Some(win) = app.get_webview_window("main") {
                if initial_mode != DesktopMode::Windowed {
                    if desktop_layer::apply_desktop_mode(&win, initial_mode).is_err() {
                        // Baru masuk Windows: desktop mungkin belum siap, coba lagi sebentar
                        std::thread::spawn(move || {
                            for _ in 0..15 {
                                std::thread::sleep(std::time::Duration::from_secs(2));
                                if desktop_layer::apply_desktop_mode(&win, initial_mode).is_ok() {
                                    break;
                                }
                            }
                        });
                    }
                }
            }

            desktop_layer::start_power_and_zorder_watcher(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_snapshot,
            save_settings,
            get_seasonal_resolution,
            save_todos,
            save_sticky_notes,
            save_journal_entry,
            record_pomodoro,
            save_calendar_events,
            set_desktop_mode,
            get_monitors,
            get_power_paused,
            get_autostart,
            set_autostart,
            get_data_dir,
            connect_google_calendar,
            sync_google_calendar,
            create_google_calendar_event,
            disconnect_google_calendar,
        ])
        .run(tauri::generate_context!())
        .expect("error while running RetroDesk Pack");
}
