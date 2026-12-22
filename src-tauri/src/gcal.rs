use crate::storage::{CalendarEvent, DataStore, GoogleAuthTokens};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use chrono::{Duration, Local, Utc};
use rand::RngCore;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::net::TcpListener;
use std::sync::Arc;
use url::Url;

#[derive(Debug, Deserialize)]
struct TokenResponse {
    access_token: String,
    refresh_token: Option<String>,
    expires_in: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct UserInfoResponse {
    email: Option<String>,
}

#[derive(Debug, Deserialize)]
struct GoogleCalendarListResponse {
    items: Option<Vec<GoogleEventItem>>,
}

#[derive(Debug, Deserialize)]
struct GoogleEventItem {
    id: Option<String>,
    summary: Option<String>,
    location: Option<String>,
    description: Option<String>,
    start: Option<GoogleEventDateTime>,
    end: Option<GoogleEventDateTime>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GoogleEventDateTime {
    date_time: Option<String>,
    date: Option<String>,
}

fn generate_pkce_pair() -> (String, String) {
    let mut bytes = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut bytes);
    let verifier = URL_SAFE_NO_PAD.encode(bytes);
    let digest = Sha256::digest(verifier.as_bytes());
    let challenge = URL_SAFE_NO_PAD.encode(digest);
    (verifier, challenge)
}

fn open_browser(url: &str) -> Result<(), String> {
    #[cfg(windows)]
    {
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", url])
            .spawn()
            .map_err(|e| format!("Gagal membuka browser: {e}"))?;
        Ok(())
    }
    #[cfg(not(windows))]
    {
        let _ = url;
        Err("Browser launch only configured for Windows".to_string())
    }
}

pub fn start_oauth_pkce_flow(
    store: Arc<DataStore>,
    client_id: String,
    client_secret: Option<String>,
) -> Result<GoogleAuthTokens, String> {
    let trimmed_id = client_id.trim();
    if trimmed_id.is_empty() {
        return Err("Masukkan Google OAuth Client ID terlebih dahulu (tipe Desktop App).".to_string());
    }

    let listener = TcpListener::bind("127.0.0.1:0")
        .map_err(|e| format!("Gagal membuka port loopback OAuth: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("Port error: {e}"))?
        .port();
    let redirect_uri = format!("http://127.0.0.1:{port}/callback");

    let (verifier, challenge) = generate_pkce_pair();
    let mut state_bytes = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut state_bytes);
    let state = URL_SAFE_NO_PAD.encode(state_bytes);

    let mut auth_url = Url::parse("https://accounts.google.com/o/oauth2/v2/auth")
        .map_err(|e| e.to_string())?;
    auth_url
        .query_pairs_mut()
        .append_pair("client_id", trimmed_id)
        .append_pair("redirect_uri", &redirect_uri)
        .append_pair("response_type", "code")
        .append_pair(
            "scope",
            "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/userinfo.email",
        )
        .append_pair("code_challenge", &challenge)
        .append_pair("code_challenge_method", "S256")
        .append_pair("access_type", "offline")
        .append_pair("prompt", "consent")
        .append_pair("state", &state);

    open_browser(auth_url.as_str())?;

    listener
        .set_nonblocking(false)
        .map_err(|e| format!("Socket error: {e}"))?;

    let (mut stream, _) = listener
        .accept()
        .map_err(|e| format!("Gagal menerima callback OAuth: {e}"))?;

    let mut buffer = [0u8; 4096];
    let bytes_read = stream
        .read(&mut buffer)
        .map_err(|e| format!("Gagal membaca request callback: {e}"))?;
    let req_str = String::from_utf8_lossy(&buffer[..bytes_read]);
    let first_line = req_str.lines().next().unwrap_or("");
    let path_part = first_line.split_whitespace().nth(1).unwrap_or("/");
    let parsed_callback = Url::parse(&format!("http://127.0.0.1:{port}{path_part}"))
        .map_err(|e| format!("Callback URL invalid: {e}"))?;

    let mut code: Option<String> = None;
    let mut returned_state: Option<String> = None;
    let mut error_msg: Option<String> = None;

    for (k, v) in parsed_callback.query_pairs() {
        match k.as_ref() {
            "code" => code = Some(v.into_owned()),
            "state" => returned_state = Some(v.into_owned()),
            "error" => error_msg = Some(v.into_owned()),
            _ => {}
        }
    }

    let html_resp = if error_msg.is_none() && code.is_some() {
        "<html><body style='font-family:sans-serif;background:#1e1e24;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh'><div><h2>RetroDesk Pack terhubung ke Google Calendar!</h2><p>Kamu bisa menutup tab browser ini dan kembali ke desktop.</p></div></body></html>"
    } else {
        "<html><body style='font-family:sans-serif;background:#241818;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh'><div><h2>Otorisasi dibatalkan atau gagal.</h2><p>Silakan tutup tab ini dan coba lagi di RetroDesk Pack.</p></div></body></html>"
    };

    let response = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        html_resp.len(),
        html_resp
    );
    let _ = stream.write_all(response.as_bytes());
    let _ = stream.flush();

    if let Some(err) = error_msg {
        return Err(format!("Google OAuth error: {err}"));
    }
    if returned_state.as_deref() != Some(&state) {
        return Err("OAuth state mismatch.".to_string());
    }
    let auth_code = code.ok_or_else(|| "Kode otorisasi tidak ditemukan.".to_string())?;

    let mut form_params: Vec<(&str, String)> = vec![
        ("client_id", trimmed_id.to_string()),
        ("code", auth_code),
        ("code_verifier", verifier),
        ("grant_type", "authorization_code".to_string()),
        ("redirect_uri", redirect_uri),
    ];
    if let Some(secret) = client_secret.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        form_params.push(("client_secret", secret.to_string()));
    }

    let form_refs: Vec<(&str, &str)> = form_params
        .iter()
        .map(|(k, v)| (*k, v.as_str()))
        .collect();

    let token_resp: TokenResponse = ureq::post("https://oauth2.googleapis.com/token")
        .send_form(&form_refs)
        .map_err(|e| format!("Gagal menukar token Google: {e}"))?
        .into_json()
        .map_err(|e| format!("Format token Google tidak valid: {e}"))?;

    let user_email = ureq::get("https://www.googleapis.com/oauth2/v2/userinfo")
        .set("Authorization", &format!("Bearer {}", token_resp.access_token))
        .call()
        .ok()
        .and_then(|r| r.into_json::<UserInfoResponse>().ok())
        .and_then(|u| u.email);

    let expires_in = token_resp.expires_in.unwrap_or(3600);
    let tokens = GoogleAuthTokens {
        access_token: token_resp.access_token,
        refresh_token: token_resp.refresh_token,
        expires_at_epoch: Utc::now().timestamp() + expires_in - 60,
        user_email,
    };

    store.save_gcal_tokens(Some(&tokens))?;
    Ok(tokens)
}

fn ensure_valid_access_token(
    store: &DataStore,
    client_id: &str,
) -> Result<GoogleAuthTokens, String> {
    let mut tokens = store
        .load_gcal_tokens()
        .ok_or_else(|| "Belum terhubung ke Google Calendar.".to_string())?;

    if Utc::now().timestamp() < tokens.expires_at_epoch {
        return Ok(tokens);
    }

    let refresh_token = tokens
        .refresh_token
        .clone()
        .ok_or_else(|| "Sesi Google habis, silakan hubungkan ulang.".to_string())?;

    if client_id.trim().is_empty() {
        return Err("Google Client ID belum diisi.".to_string());
    }

    let resp: TokenResponse = ureq::post("https://oauth2.googleapis.com/token")
        .send_form(&[
            ("client_id", client_id.trim()),
            ("refresh_token", refresh_token.as_str()),
            ("grant_type", "refresh_token"),
        ])
        .map_err(|e| format!("Gagal memperbarui token Google: {e}"))?
        .into_json()
        .map_err(|e| format!("Token refresh parse error: {e}"))?;

    tokens.access_token = resp.access_token;
    tokens.expires_at_epoch = Utc::now().timestamp() + resp.expires_in.unwrap_or(3600) - 60;
    store.save_gcal_tokens(Some(&tokens))?;
    Ok(tokens)
}

fn parse_google_datetime(dt: &GoogleEventDateTime) -> (String, Option<String>) {
    if let Some(iso) = &dt.date_time {
        if let Ok(parsed) = chrono::DateTime::parse_from_rfc3339(iso) {
            let local_dt = parsed.with_timezone(&Local);
            return (
                local_dt.format("%Y-%m-%d").to_string(),
                Some(local_dt.format("%H:%M").to_string()),
            );
        }
        let date_part = iso.chars().take(10).collect::<String>();
        let time_part = iso.get(11..16).map(|s| s.to_string());
        return (date_part, time_part);
    }
    if let Some(d) = &dt.date {
        return (d.clone(), None);
    }
    (Local::now().format("%Y-%m-%d").to_string(), None)
}

pub fn sync_google_calendar(store: Arc<DataStore>) -> Result<Vec<CalendarEvent>, String> {
    let settings = store.load_settings();
    let tokens = ensure_valid_access_token(&store, &settings.gcal_client_id)?;

    let time_min = (Utc::now() - Duration::days(7)).to_rfc3339();
    let time_max = (Utc::now() + Duration::days(45)).to_rfc3339();

    let mut url = Url::parse("https://www.googleapis.com/calendar/v3/calendars/primary/events")
        .map_err(|e| e.to_string())?;
    url.query_pairs_mut()
        .append_pair("singleEvents", "true")
        .append_pair("orderBy", "startTime")
        .append_pair("maxResults", "100")
        .append_pair("timeMin", &time_min)
        .append_pair("timeMax", &time_max);

    let gcal_resp: GoogleCalendarListResponse = ureq::get(url.as_str())
        .set("Authorization", &format!("Bearer {}", tokens.access_token))
        .call()
        .map_err(|e| format!("Gagal sinkronisasi Google Calendar: {e}"))?
        .into_json()
        .map_err(|e| format!("Format respons Google Calendar error: {e}"))?;

    let mut local_events: Vec<CalendarEvent> = store
        .load_calendar_events()
        .into_iter()
        .filter(|e| e.source != "google")
        .collect();

    if let Some(items) = gcal_resp.items {
        for item in items {
            let Some(start) = item.start.as_ref() else {
                continue;
            };
            let (date, start_time) = parse_google_datetime(start);
            let end_time = item
                .end
                .as_ref()
                .and_then(|e| parse_google_datetime(e).1);

            local_events.push(CalendarEvent {
                id: format!("gcal-{}", item.id.unwrap_or_else(|| rand::random::<u64>().to_string())),
                title: item.summary.unwrap_or_else(|| "(Tanpa judul)".to_string()),
                date,
                start_time,
                end_time,
                source: "google".to_string(),
                location: item.location,
                description: item.description,
            });
        }
    }

    local_events.sort_by(|a, b| {
        a.date
            .cmp(&b.date)
            .then_with(|| a.start_time.cmp(&b.start_time))
    });
    store.save_calendar_events(&local_events)?;
    Ok(local_events)
}

pub fn push_event_to_google(
    store: Arc<DataStore>,
    event: &CalendarEvent,
) -> Result<(), String> {
    let settings = store.load_settings();
    let tokens = ensure_valid_access_token(&store, &settings.gcal_client_id)?;

    let body = if let Some(start_t) = &event.start_time {
        let end_t = event.end_time.as_deref().unwrap_or(start_t.as_str());
        let tz = Local::now().format("%:z").to_string();
        serde_json::json!({
            "summary": event.title,
            "location": event.location,
            "description": event.description,
            "start": { "dateTime": format!("{}T{}:00{}", event.date, start_t, tz) },
            "end": { "dateTime": format!("{}T{}:00{}", event.date, end_t, tz) }
        })
    } else {
        serde_json::json!({
            "summary": event.title,
            "location": event.location,
            "description": event.description,
            "start": { "date": event.date },
            "end": { "date": event.date }
        })
    };

    ureq::post("https://www.googleapis.com/calendar/v3/calendars/primary/events")
        .set("Authorization", &format!("Bearer {}", tokens.access_token))
        .send_json(body)
        .map_err(|e| format!("Gagal mengirim event ke Google Calendar: {e}"))?;

    Ok(())
}
