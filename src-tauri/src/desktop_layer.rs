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
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
    use windows::Win32::Graphics::Gdi::{
        EnumDisplayMonitors, GetMonitorInfoW, MonitorFromWindow, HDC, HMONITOR, MONITORINFO,
        MONITOR_DEFAULTTONEAREST,
    };
    use windows::Win32::UI::Shell::{
        SHQueryUserNotificationState, QUNS_ACCEPTS_NOTIFICATIONS, QUNS_BUSY,
        QUNS_PRESENTATION_MODE, QUNS_RUNNING_D3D_FULL_SCREEN,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, FindWindowExW, FindWindowW, GetClassNameW, GetWindowLongPtrW,
        GetWindowRect, IsIconic, IsWindowVisible, SendMessageTimeoutW,
        SetParent, SetWindowLongPtrW, SetWindowPos, SystemParametersInfoW, GWL_EXSTYLE,
        GWL_STYLE, HWND_BOTTOM, HWND_NOTOPMOST, SMTO_NORMAL, SPI_GETWORKAREA, SWP_FRAMECHANGED,
        SWP_NOACTIVATE, SWP_SHOWWINDOW, WS_CAPTION, WS_CHILD, WS_EX_APPWINDOW,
        WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT, WS_POPUP, WS_THICKFRAME,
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

    struct CoverSearch {
        own: HWND,
        area: RECT,
        covered: bool,
    }

    /// Jendela diperiksa dari yang paling depan; berhenti di jendela kita sendiri
    /// atau di desktop, karena yang di belakangnya tidak menutupi apa pun.
    unsafe extern "system" fn enum_windows_find_cover(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let state = &mut *(lparam.0 as *mut CoverSearch);
        if hwnd == state.own {
            return BOOL(0);
        }
        if !IsWindowVisible(hwnd).as_bool() || IsIconic(hwnd).as_bool() {
            return BOOL(1);
        }
        let mut name = [0u16; 32];
        let len = GetClassNameW(hwnd, &mut name).max(0) as usize;
        let class = String::from_utf16_lossy(&name[..len]);
        if class == "Progman" || class == "WorkerW" {
            return BOOL(0);
        }
        // Lapisan transparan (overlay kartu grafis, alat tangkap layar) bukan penutup
        let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
        if ex & (WS_EX_TRANSPARENT.0 | WS_EX_TOOLWINDOW.0 | WS_EX_NOACTIVATE.0) != 0 {
            return BOOL(1);
        }
        // Aplikasi Store yang ditangguhkan tetap "terlihat" tetapi disembunyikan Windows
        let mut cloaked = 0u32;
        let _ = DwmGetWindowAttribute(
            hwnd,
            DWMWA_CLOAKED,
            &mut cloaked as *mut u32 as *mut c_void,
            std::mem::size_of::<u32>() as u32,
        );
        let mut r = RECT::default();
        if cloaked != 0 || GetWindowRect(hwnd, &mut r).is_err() {
            return BOOL(1);
        }
        if super::covers(
            (r.left, r.top, r.right, r.bottom),
            (state.area.left, state.area.top, state.area.right, state.area.bottom),
        ) {
            state.covered = true;
            return BOOL(0);
        }
        BOOL(1)
    }

    /// Benar bila aplikasi lain (layar penuh atau dimaksimalkan) menutupi
    /// seluruh area kerja monitor tempat wallpaper berada.
    pub fn is_covered(hwnd_raw: isize) -> bool {
        unsafe {
            let own = HWND(hwnd_raw as *mut c_void);
            let mut info = MONITORINFO {
                cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                ..Default::default()
            };
            let monitor = MonitorFromWindow(own, MONITOR_DEFAULTTONEAREST);
            if !GetMonitorInfoW(monitor, &mut info).as_bool() {
                return false;
            }
            let mut search = CoverSearch { own, area: info.rcWork, covered: false };
            let _ = EnumWindows(
                Some(enum_windows_find_cover),
                LPARAM(&mut search as *mut _ as isize),
            );
            search.covered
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
        // Bayangan jendela tanpa bingkai menyisakan celah 8 px di tepi wallpaper.
        // Diatur sebelum hwnd(), yang menunggu thread utama selesai menerapkannya.
        let _ = window.set_shadow(mode == DesktopMode::Windowed);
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

/// Benar bila RetroDesk lain sudah berjalan; jendelanya dimunculkan.
pub fn already_running() -> bool {
    #[cfg(windows)]
    unsafe {
        use windows::core::w;
        use windows::Win32::Foundation::{GetLastError, ERROR_ALREADY_EXISTS};
        use windows::Win32::System::Threading::CreateMutexW;
        use windows::Win32::UI::WindowsAndMessaging::{
            FindWindowW, SetForegroundWindow, ShowWindow, SW_SHOWNOACTIVATE,
        };
        // Handle sengaja tidak ditutup: berlaku selama aplikasi berjalan
        let mutex = CreateMutexW(None, false, w!("Local\\com.retrodesk.pack"));
        if mutex.is_ok() && GetLastError() == ERROR_ALREADY_EXISTS {
            if let Ok(win) = FindWindowW(None, w!("RetroDesk Pack")) {
                let _ = ShowWindow(win, SW_SHOWNOACTIVATE);
                let _ = SetForegroundWindow(win);
            }
            return true;
        }
    }
    false
}

/// `outer` menutupi seluruh `inner` (kiri, atas, kanan, bawah).
#[cfg_attr(not(windows), allow(dead_code))]
fn covers(outer: (i32, i32, i32, i32), inner: (i32, i32, i32, i32)) -> bool {
    outer.0 <= inner.0 && outer.1 <= inner.1 && outer.2 >= inner.2 && outer.3 >= inner.3
}

static PAUSED: AtomicBool = AtomicBool::new(false);

/// Status jeda terakhir, untuk tampilan yang baru selesai dimuat.
pub fn is_paused() -> bool {
    PAUSED.load(Ordering::SeqCst)
}

pub fn start_power_and_zorder_watcher(app: AppHandle) {
    if FULLSCREEN_WATCHER_RUNNING.swap(true, Ordering::SeqCst) {
        return;
    }

    std::thread::spawn(move || {
        loop {
            std::thread::sleep(std::time::Duration::from_secs(1));

            #[cfg(windows)]
            {
                let (mut paused, mut reason) = win32_impl::check_fullscreen_app();
                if !paused {
                    let hwnd = app.get_webview_window("main").and_then(|w| w.hwnd().ok());
                    if hwnd.is_some_and(|h| win32_impl::is_covered(h.0 as isize)) {
                        paused = true;
                        reason = "Tertutup aplikasi lain".to_string();
                    }
                }
                if PAUSED.swap(paused, Ordering::SeqCst) != paused {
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

#[cfg(test)]
mod tests {
    use super::covers;

    #[test]
    fn covers_work_area() {
        let work = (0, 0, 1920, 1032);
        assert!(covers((0, 0, 1920, 1080), work)); // layar penuh
        assert!(covers((-8, -8, 1928, 1040), work)); // dimaksimalkan
        assert!(!covers((0, 0, 960, 1032), work)); // setengah layar
        assert!(!covers((1920, 0, 3840, 1080), work)); // monitor kedua
    }
}
