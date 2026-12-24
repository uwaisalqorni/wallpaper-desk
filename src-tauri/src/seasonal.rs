use chrono::{Datelike, Duration, Local, NaiveDate};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HijriDate {
    pub year: i32,
    pub month: u32,
    pub day: u32,
    pub month_name: String,
    pub formatted: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SeasonalResolution {
    /// "ramadhan", "tahun_baru", atau None.
    pub season: Option<String>,
    pub season_reason: Option<String>,
    pub hijri: HijriDate,
    pub is_ramadhan: bool,
    pub is_new_year: bool,
}

const HIJRI_MONTHS_ID: [&str; 12] = [
    "Muharram",
    "Safar",
    "Rabiul Awal",
    "Rabiul Akhir",
    "Jumadil Awal",
    "Jumadil Akhir",
    "Rajab",
    "Syaban",
    "Ramadhan",
    "Syawal",
    "Dzulqaidah",
    "Dzulhijjah",
];

fn gregorian_to_jdn(year: i32, month: i32, day: i32) -> i64 {
    let a = (14 - month) / 12;
    let y = (year + 4800 - a) as i64;
    let m = (month + 12 * a - 3) as i64;
    day as i64 + (153 * m + 2) / 5 + 365 * y + y / 4 - y / 100 + y / 400 - 32045
}

pub fn to_hijri(date: NaiveDate, offset_days: i32) -> HijriDate {
    let adjusted = date + Duration::days(offset_days as i64);
    let jdn = gregorian_to_jdn(
        adjusted.year(),
        adjusted.month() as i32,
        adjusted.day() as i32,
    );

    let l0 = jdn - 1948440 + 10632;
    let n = (l0 - 1) / 10631;
    let l1 = l0 - 10631 * n + 354;
    let j = ((10985 - l1) / 5316) * ((50 * l1) / 17719)
        + (l1 / 5670) * ((43 * l1) / 15238);
    let l2 = l1
        - ((30 - j) / 15) * ((17719 * j) / 50)
        - (j / 16) * ((15238 * j) / 43)
        + 29;
    let month = ((24 * l2) / 709).clamp(1, 12) as u32;
    let day = (l2 - (709 * month as i64) / 24).max(1) as u32;
    let year = (30 * n + j - 30) as i32;

    let month_name = HIJRI_MONTHS_ID[(month - 1) as usize].to_string();
    let formatted = format!("{day} {month_name} {year} H");

    HijriDate {
        year,
        month,
        day,
        month_name,
        formatted,
    }
}

/// Status musim untuk suasana gedung RSI (tidak mengganti tema).
pub fn resolve_season(
    follow_season: bool,
    hijri_offset_days: i32,
    preview_season: Option<&str>,
) -> SeasonalResolution {
    let today = Local::now().date_naive();
    let hijri = to_hijri(today, hijri_offset_days);

    let is_ramadhan = preview_season == Some("ramadhan") || hijri.month == 9;
    let is_new_year = preview_season == Some("tahun_baru")
        || (today.month() == 12 && today.day() == 31)
        || (today.month() == 1 && today.day() <= 2);

    if follow_season {
        if is_ramadhan {
            return SeasonalResolution {
                season: Some("ramadhan".to_string()),
                season_reason: Some(format!("Mode Ikut Musim: Bulan Suci Ramadhan ({})", hijri.formatted)),
                hijri,
                is_ramadhan: true,
                is_new_year,
            };
        }
        if is_new_year {
            return SeasonalResolution {
                season: Some("tahun_baru".to_string()),
                season_reason: Some("Mode Ikut Musim: Perayaan Tahun Baru".to_string()),
                hijri,
                is_ramadhan: false,
                is_new_year: true,
            };
        }
    }

    SeasonalResolution {
        season: None,
        season_reason: None,
        hijri,
        is_ramadhan,
        is_new_year,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_hijri_conversion_rajab_2026() {
        let date = NaiveDate::from_ymd_opt(2026, 12, 16).unwrap();
        let hijri = to_hijri(date, 0);
        assert_eq!(hijri.year, 1448);
        assert_eq!(hijri.month, 7);
        assert_eq!(hijri.month_name, "Rajab");
    }

    #[test]
    fn test_seasonal_preview_ramadhan() {
        let r1 = resolve_season(true, 0, Some("ramadhan"));
        assert_eq!(r1.season.as_deref(), Some("ramadhan"));
        assert!(r1.is_ramadhan);

        let r2 = resolve_season(false, 0, Some("ramadhan"));
        assert_eq!(r2.season, None);
        assert!(r2.is_ramadhan);
    }

    #[test]
    fn test_seasonal_preview_new_year() {
        // Di luar Ramadhan; saat Ramadhan, Ramadhan yang diutamakan
        let r = resolve_season(true, 0, Some("tahun_baru"));
        assert!(r.is_new_year);
        let expected = if r.is_ramadhan { "ramadhan" } else { "tahun_baru" };
        assert_eq!(r.season.as_deref(), Some(expected));
    }
}
