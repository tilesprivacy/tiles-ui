//! the local inference server, published to peers over iroh

use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use super::daemon;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

/// binding an endpoint and reaching a relay, not a loopback read
const SHARE_TIMEOUT: Duration = Duration::from_secs(20);
pub const STATE_EVENT: &str = "remote://state";

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "state", rename_all = "lowercase")]
pub enum State {
    /// no daemon to ask through
    Unknown,
    Off,
    Sharing,
}

struct Remote {
    state: Mutex<State>,
    in_flight: AtomicBool,
}

pub fn init(app: &AppHandle) {
    app.manage(Remote {
        state: Mutex::new(State::Unknown),
        in_flight: AtomicBool::new(false),
    });
}

fn current(app: &AppHandle) -> State {
    app.state::<Remote>().state.lock().unwrap().clone()
}

/// emits on change only, same as the daemon's health
fn set(app: &AppHandle, next: State) {
    let remote = app.state::<Remote>();
    let mut state = remote.state.lock().unwrap();
    if *state == next {
        return;
    }
    *state = next.clone();
    drop(state);

    let _ = app.emit(STATE_EVENT, next);
}

/// the daemon stopped answering, and it is the only way in
pub fn unknown(app: &AppHandle) {
    set(app, State::Unknown);
}

/// one supervisor tick, only while the daemon answers. the status route reads
/// two in-memory mutexes, so unlike sessions this is cheap enough to poll
pub async fn poll(app: &AppHandle, client: &reqwest::Client) {
    // a share or unshare owns the state until it lands
    if app.state::<Remote>().in_flight.load(Ordering::SeqCst) {
        return;
    }

    let status = "/v1/tilekit/net/inference/status";
    let Ok(res) = client.get(daemon::url(status)).send().await else {
        set(app, State::Unknown);
        return;
    };

    if res.status() == reqwest::StatusCode::SERVICE_UNAVAILABLE {
        // tilekit returns 503 when the network is stopped
        set(app, State::Off);
        return;
    }
    if !res.status().is_success() {
        set(app, State::Unknown);
        return;
    }

    let next = match res.text().await {
        Ok(body) => parse(&body),
        Err(_) => State::Unknown,
    };
    set(app, next);
}

fn parse(body: &str) -> State {
    let Ok(response) = serde_json::from_str::<serde_json::Value>(body) else {
        return State::Unknown;
    };
    match response["data"]["running"].as_bool() {
        Some(true) => State::Sharing,
        Some(false) => State::Off,
        None => State::Unknown,
    }
}

#[tauri::command]
pub fn remote_state(app: AppHandle) -> State {
    current(&app)
}

#[tauri::command]
pub async fn remote_set(app: AppHandle, on: bool) -> Result<(), String> {
    if !on && !matches!(current(&app), State::Sharing) {
        return Ok(());
    }

    if app.state::<Remote>().in_flight.swap(true, Ordering::SeqCst) {
        return Err("a share or unshare is already in flight".into());
    }

    let outcome = request(&app, on).await;

    app.state::<Remote>()
        .in_flight
        .store(false, Ordering::SeqCst);

    outcome
}

pub(super) async fn post(path: &str, data: serde_json::Value) -> Result<reqwest::Response, String> {
    reqwest::Client::new()
        .post(daemon::url(&format!("/v1/tilekit/{path}")))
        .header("content-type", "application/json")
        .body(data.to_string())
        .timeout(SHARE_TIMEOUT)
        .send()
        .await
        .and_then(reqwest::Response::error_for_status)
        .map_err(|err| err.to_string())
}

async fn request(app: &AppHandle, on: bool) -> Result<(), String> {
    use serde_json::json;
    if on {
        post("net/start-network", json!({})).await?;
        post("net/inference/share", json!({})).await?;
        set(app, State::Sharing);
    } else {
        post("net/inference/unshare", json!({})).await?;
        set(app, State::Off);
    }
    Ok(())
}

#[cfg(test)]
#[test]
fn tilekit_sharing_needs_no_ticket() {
    assert_eq!(parse(r#"{"data":{"running":true}}"#), State::Sharing);
    assert_eq!(parse(r#"{"data":{"running":false}}"#), State::Off);
    assert_eq!(parse(r#"{"data":{}}"#), State::Unknown);
}
