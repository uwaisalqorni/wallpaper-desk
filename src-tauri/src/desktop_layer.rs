use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum DesktopMode {
    /// Windowed preview mode with standard resizing/movement for quick testing
    Windowed,
    /// Interactive Desktop Mode: pinned to HWND_BOTTOM across desktop work area,
    /// hidden from Alt+Tab/Taskbar (WS_EX_TOOLWINDOW), widgets 100% clickable & editable
    InteractiveDesktop,
    /// Pure WorkerW Wallpaper Mode: parented inside Windows WorkerW behind desktop icons
    WorkerW,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PowerStatePayload {
    pub paused: bool,
    pub reason: String,
}

static FULLSCREEN_WATCHER_RUNNING: AtomicBool = AtomicBool::new(false);

#[cfg(windows)]
mod win32_impl {
    use super::DesktopMode;
    use std::ffi::c_void;
    use windows::core::w;
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM, RECT, WPARAM};
    use windows::Win32::Graphics::Gdi::{
        EnumDisplayMonitors, GetMonitorInfoW, HDC, HMONITOR, MONITORINFO,
    };
    use windows::Win32::UI::Shell::{
        SHQueryUserNotificationState, QUNS_ACCEPTS_NOTIFICATIONS, QUNS_BUSY,
        QUNS_PRESENTATION_MODE, QUNS_RUNNING_D3D_FULL_SCREEN,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, FindWindowExW, FindWindowW, GetWindowLongPtrW, SendMessageTimeoutW,
        SetParent, SetWindowLongPtrW, SetWindowPos, SystemParametersInfoW, GWL_EXSTYLE,
        GWL_STYLE, HWND_BOTTOM, HWND_NOTOPMOST, SMTO_NORMAL, SPI_GETWORKAREA, SWP_FRAMECHANGED,
        SWP_NOACTIVATE, SWP_SHOWWINDOW, WS_CAPTION, WS_CHILD, WS_EX_APPWINDOW,
        WS_EX_TOOLWINDOW, WS_POPUP, WS_THICKFRAME,
    };

    struct WorkerWSearch {
        worker_w: HWND,
        def_view_parent: HWND,
    }

    unsafe extern "system" fn enum_windows_find_defview(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let state = &mut *(lparam.0 as *mut WorkerWSearch);
        let def_view = FindWindowExW(hwnd, HWND::default(), w!("SHELLDLL_DefView"), None);
        if let Ok(dv) = def_view {
            if !dv.is_invalid() && dv.0 != std::ptr::null_mut() {
                state.def_view_parent = hwnd;
                if let Ok(worker) = FindWindowExW(HWND::default(), hwnd, w!("WorkerW"), None) {
                    if !worker.is_invalid() && worker.0 != std::ptr::null_mut() {
                        state.worker_w = worker;
                        return BOOL(0);
                    }
                }
            }
        }
        BOOL(1)
    }

    /// Locate WorkerW on Windows 10 and Windows 11 (including 24H2 Progman-child layout)
    fn find_worker_w() -> Option<HWND> {
        unsafe {
            let progman = FindWindowW(w!("Progman"), None).ok()?;
            if progman.is_invalid() || progman.0.is_null() {
                return None;
            }

            let mut result: usize = 0;
            let _ = SendMessageTimeoutW(
                progman,
                0x052C,
                WPARAM(0xD),
                LPARAM(0x1),
                SMTO_NORMAL,
                1000,
                Some(&mut result),
            );

            let mut search = WorkerWSearch {
                worker_w: HWND::default(),
                def_view_parent: HWND::default(),
            };
            let _ = EnumWindows(
                Some(enum_windows_find_defview),
                LPARAM(&mut search as *mut _ as isize),
            );

            if !search.worker_w.is_invalid() && !search.worker_w.0.is_null() {
                return Some(search.worker_w);
            }

            // Windows 11 24H2 fallback: WorkerW can be a direct child of Progman
            if let Ok(child_worker) = FindWindowExW(progman, HWND::default(), w!("WorkerW"), None) {
                if !child_worker.is_invalid() && !child_worker.0.is_null() {
                    return Some(child_worker);
                }
            }

            Some(progman)
        }
    }

    pub fn get_primary_work_area() -> RECT {
        unsafe {
            let mut rect = RECT {
                left: 0,
                top: 0,
                right: 1920,
                bottom: 1080,
            };
            let _ = SystemParametersInfoW(
                SPI_GETWORKAREA,
                0,
                Some(&mut rect as *mut RECT as *mut c_void),
                Default::default(),
            );
            rect
        }
    }

    pub fn get_virtual_monitor_bounds() -> Vec<(i32, i32, i32, i32)> {
        unsafe extern "system" fn enum_mon(
            hmon: HMONITOR,
            _hdc: HDC,
            _rect: *mut RECT,
            lparam: LPARAM,
        ) -> BOOL {
            let list = &mut *(lparam.0 as *mut Vec<(i32, i32, i32, i32)>);
            let mut info = MONITORINFO {
                cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                ..Default::default()
            };
            if GetMonitorInfoW(hmon, &mut info).as_bool() {
                let r = info.rcWork;
                list.push((r.left, r.top, r.right - r.left, r.bottom - r.top));
            }
            BOOL(1)
        }

        let mut monitors = Vec::new();
        unsafe {
            let _ = EnumDisplayMonitors(
                HDC::default(),
                None,
                Some(enum_mon),
                LPARAM(&mut monitors as *mut _ as isize),
            );
        }
        monitors
    }

    pub fn apply_mode(hwnd_raw: isize, mode: DesktopMode) -> Result<String, String> {
        unsafe {
            let hwnd = HWND(hwnd_raw as *mut c_void);
            let work = get_primary_work_area();
            let width = work.right - work.left;
            let height = work.bottom - work.top;

            match mode {
                DesktopMode::Windowed => {
                    let _ = SetParent(hwnd, HWND::default());
                    let style = GetWindowLongPtrW(hwnd, GWL_STYLE);
                    let new_style = (style & !(WS_CHILD.0 as isize)) | (WS_POPUP.0 as isize) | (WS_THICKFRAME.0 as isize);
                    SetWindowLongPtrW(hwnd, GWL_STYLE, new_style);

                    let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
                    let new_ex = (ex_style & !(WS_EX_TOOLWINDOW.0 as isize)) | (WS_EX_APPWINDOW.0 as isize);
                    SetWindowLongPtrW(hwnd, GWL_EXSTYLE, new_ex);

                    let w = (width as f64 * 0.82) as i32;
                    let h = (height as f64 * 0.84) as i32;
                    let x = work.left + (width - w) / 2;
                    let y = work.top + (height - h) / 2;

                    let _ = SetWindowPos(
                        hwnd,
                        HWND_NOTOPMOST,
                        x,
                        y,
                        w,
                        h,
                        SWP_FRAMECHANGED | SWP_SHOWWINDOW,
                    );
                    Ok("Mode Jendela (Preview) aktif".to_string())
                }
                DesktopMode::InteractiveDesktop => {
                    let _ = SetParent(hwnd, HWND::default());
                    let style = GetWindowLongPtrW(hwnd, GWL_STYLE);
                    let new_style =
                        (style & !(WS_CHILD.0 as isize) & !(WS_CAPTION.0 as isize) & !(WS_THICKFRAME.0 as isize))
                            | (WS_POPUP.0 as isize);
                    SetWindowLongPtrW(hwnd, GWL_STYLE, new_style);

                    let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
                    let new_ex = (ex_style & !(WS_EX_APPWINDOW.0 as isize)) | (WS_EX_TOOLWINDOW.0 as isize);
                    SetWindowLongPtrW(hwnd, GWL_EXSTYLE, new_ex);

                    let _ = SetWindowPos(
                        hwnd,
                        HWND_BOTTOM,
                        work.left,
                        work.top,
                        width,
                        height,
                        SWP_FRAMECHANGED | SWP_NOACTIVATE | SWP_SHOWWINDOW,
                    );
                    Ok("Mode Desktop Interaktif aktif (di belakang aplikasi, semua widget bisa diklik)".to_string())
                }
                DesktopMode::WorkerW => {
                    let worker = find_worker_w()
                        .ok_or_else(|| "Gagal menemukan WorkerW desktop Windows".to_string())?;

                    let style = GetWindowLongPtrW(hwnd, GWL_STYLE);
                    let new_style = (style & !(WS_POPUP.0 as isize) & !(WS_CAPTION.0 as isize) & !(WS_THICKFRAME.0 as isize))
                        | (WS_CHILD.0 as isize);
                    SetWindowLongPtrW(hwnd, GWL_STYLE, new_style);

                    let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
                    let new_ex = (ex_style & !(WS_EX_APPWINDOW.0 as isize)) | (WS_EX_TOOLWINDOW.0 as isize);
                    SetWindowLongPtrW(hwnd, GWL_EXSTYLE, new_ex);

                    let _ = SetParent(hwnd, worker);
                    let _ = SetWindowPos(
                        hwnd,
                        HWND_BOTTOM,
                        0,
                        0,
                        width,
                        height,
                        SWP_FRAMECHANGED | SWP_NOACTIVATE | SWP_SHOWWINDOW,
                    );
                    Ok("Mode Wallpaper WorkerW aktif (di belakang ikon desktop)".to_string())
                }
            }
        }
    }

    pub fn send_to_bottom(hwnd_raw: isize) {
        unsafe {
            let hwnd = HWND(hwnd_raw as *mut c_void);
            let work = get_primary_work_area();
            let _ = SetWindowPos(
                hwnd,
                HWND_BOTTOM,
                work.left,
                work.top,
                work.right - work.left,
                work.bottom - work.top,
                SWP_NOACTIVATE,
            );
        }
    }

    pub fn check_fullscreen_app() -> (bool, String) {
        unsafe {
            match SHQueryUserNotificationState() {
                Ok(state) => {
                    if state == QUNS_RUNNING_D3D_FULL_SCREEN {
                        (true, "Game / Direct3D fullscreen aktif".to_string())
                    } else if state == QUNS_PRESENTATION_MODE {
                        (true, "Mode presentasi aktif".to_string())
                    } else if state == QUNS_BUSY {
                        (true, "Aplikasi fullscreen aktif".to_string())
                    } else if state == QUNS_ACCEPTS_NOTIFICATIONS {
                        (false, "Desktop normal".to_string())
                    } else {
                        (false, "Desktop normal".to_string())
                    }
                }
                Err(_) => (false, "Desktop normal".to_string()),
            }
        }
    }
}

pub fn apply_desktop_mode(window: &WebviewWindow, mode: DesktopMode) -> Result<String, String> {
    #[cfg(windows)]
    {
        let hwnd = window.hwnd().map_err(|e| format!("HWND error: {e}"))?;
        win32_impl::apply_mode(hwnd.0 as isize, mode)
    }
    #[cfg(not(windows))]
    {
        let _ = (window, mode);
        Ok("Non-Windows preview mode".to_string())
    }
}

pub fn pin_to_bottom_if_needed(window: &WebviewWindow, mode: DesktopMode) {
    #[cfg(windows)]
    if mode == DesktopMode::InteractiveDesktop {
        if let Ok(hwnd) = window.hwnd() {
            win32_impl::send_to_bottom(hwnd.0 as isize);
        }
    }
    #[cfg(not(windows))]
    let _ = (window, mode);
}

pub fn get_monitors() -> Vec<(i32, i32, i32, i32)> {
    #[cfg(windows)]
    {
        win32_impl::get_virtual_monitor_bounds()
    }
    #[cfg(not(windows))]
    {
        vec![(0, 0, 1920, 1080)]
    }
}

pub fn start_power_and_zorder_watcher(app: AppHandle) {
    if FULLSCREEN_WATCHER_RUNNING.swap(true, Ordering::SeqCst) {
        return;
    }

    std::thread::spawn(move || {
        let mut last_paused = false;
        loop {
            std::thread::sleep(std::time::Duration::from_secs(2));

            #[cfg(windows)]
            {
                let (paused, reason) = win32_impl::check_fullscreen_app();
                if paused != last_paused {
                    last_paused = paused;
                    let _ = app.emit(
                        "retrodesk://power-state",
                        PowerStatePayload { paused, reason },
                    );
                }

                // Keep interactive desktop mode neatly below regular windows if unfocused
                if let Some(state) = app.try_state::<crate::AppState>() {
                    let current_mode = state.current_desktop_mode();
                    if current_mode == DesktopMode::InteractiveDesktop {
                        if let Some(win) = app.get_webview_window("main") {
                            if !win.is_focused().unwrap_or(false) {
                                pin_to_bottom_if_needed(&win, current_mode);
                            }
                        }
                    }
                }
            }
        }
    });
}
