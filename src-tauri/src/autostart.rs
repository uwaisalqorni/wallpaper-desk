//! Menyala otomatis saat masuk Windows, lewat daftar "Run" milik pengguna.
//! Nama nilainya sama dengan nama produk: uninstaller Tauri menghapusnya sendiri.

use std::path::Path;

#[cfg(windows)]
mod imp {
    use windows::core::{w, HSTRING, PCWSTR};
    use windows::Win32::Foundation::ERROR_FILE_NOT_FOUND;
    use windows::Win32::System::Registry::{
        RegDeleteKeyValueW, RegGetValueW, RegSetKeyValueW, HKEY_CURRENT_USER, REG_SZ,
        RRF_RT_REG_BINARY, RRF_RT_REG_SZ,
    };

    const RUN: PCWSTR = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
    /// Pilihan pengguna di Task Manager / Pengaturan Windows; bait pertama ganjil = dimatikan.
    const APPROVED: PCWSTR =
        w!("Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run");
    const NAME: PCWSTR = w!("RetroDesk Pack");

    pub fn is_enabled() -> bool {
        unsafe {
            if RegGetValueW(HKEY_CURRENT_USER, RUN, NAME, RRF_RT_REG_SZ, None, None, None).is_err() {
                return false;
            }
            let mut data = [0u8; 32];
            let mut len = data.len() as u32;
            let read = RegGetValueW(
                HKEY_CURRENT_USER,
                APPROVED,
                NAME,
                RRF_RT_REG_BINARY,
                None,
                Some(data.as_mut_ptr().cast()),
                Some(&mut len),
            );
            read.is_err() || data[0] & 1 == 0
        }
    }

    pub fn set(on: bool) -> Result<(), String> {
        unsafe {
            // Tanpa catatan ini Windows memakai bawaannya: aktif
            let _ = RegDeleteKeyValueW(HKEY_CURRENT_USER, APPROVED, NAME);
            let res = if on {
                let exe = std::env::current_exe().map_err(|e| e.to_string())?;
                let cmd = HSTRING::from(format!("\"{}\"", exe.display()));
                let bytes = (cmd.len() as u32 + 1) * 2;
                RegSetKeyValueW(HKEY_CURRENT_USER, RUN, NAME, REG_SZ.0, Some(cmd.as_ptr().cast()), bytes)
            } else {
                match RegDeleteKeyValueW(HKEY_CURRENT_USER, RUN, NAME) {
                    ERROR_FILE_NOT_FOUND => return Ok(()),
                    other => other,
                }
            };
            res.ok().map_err(|e| format!("Gagal mengubah pengaturan menyala otomatis: {e}"))
        }
    }
}

#[cfg(not(windows))]
mod imp {
    pub fn is_enabled() -> bool {
        false
    }
    pub fn set(_on: bool) -> Result<(), String> {
        Ok(())
    }
}

const MARKER: &str = "autostart_set";

pub fn is_enabled() -> bool {
    imp::is_enabled()
}

/// Pilihan pengguna. Dicatat supaya tidak pernah diubah lagi secara otomatis.
pub fn set(data_dir: &Path, on: bool) -> Result<(), String> {
    imp::set(on)?;
    let _ = std::fs::write(data_dir.join(MARKER), b"1");
    Ok(())
}

/// Aktifkan saat pertama kali dijadikan wallpaper; `true` bila baru saja diaktifkan.
pub fn enable_once(data_dir: &Path) -> bool {
    !data_dir.join(MARKER).exists() && set(data_dir, true).is_ok()
}
