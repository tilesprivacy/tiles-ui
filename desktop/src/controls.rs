//! controls for the Linux window's panel, see Controls.svelte

use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::sync::{Mutex, MutexGuard};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Serialize;
use tauri::{AppHandle, Listener, Manager};

use crate::login;
use crate::menubar::inference::{self, Power};
use crate::menubar::{daemon, remote};

const INHIBIT: &str = "systemd-inhibit";

// systemd-inhibit process for Keep Awake
#[derive(Default)]
struct Awake(Mutex<Option<Session>>);

struct Session {
    child: Option<Child>,
    until: Option<u64>,
    remaining: Option<u32>,
}

#[derive(Serialize)]
pub struct Controls {
    // None if systemd-inhibit is missing
    pub awake: Option<bool>,
    pub paused: bool,
    pub until: Option<u64>,
    login: bool,
}

pub fn init(app: &AppHandle) {
    app.manage(Awake::default());
    for event in [inference::STATE_EVENT, remote::STATE_EVENT] {
        let app = app.clone();
        app.clone().listen_any(event, move |_| end_dead_share(&app));
    }
}

// stop sharing once the model is off
fn end_dead_share(app: &AppHandle) {
    let off = inference::inference_state(app.clone()).power == Power::Off;
    let sharing = matches!(remote::remote_state(app.clone()), remote::State::Sharing);
    if off && sharing {
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            let _ = remote::remote_set(app, false).await;
        });
    }
}

#[tauri::command]
pub fn controls(app: AppHandle) -> Controls {
    let mut session = held(&app);
    if session
        .as_mut()
        .is_some_and(|s| matches!(s.child.as_mut().map(Child::try_wait), Some(Ok(Some(_)))))
    {
        *session = None;
    }
    Controls {
        awake: can_inhibit().then(|| session.as_ref().is_some_and(|s| s.child.is_some())),
        paused: session.as_ref().is_some_and(|s| s.child.is_none()),
        until: session.as_ref().and_then(|s| s.until),
        login: login::enabled(&app),
    }
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

fn start(seconds: Option<u32>) -> Result<Session, String> {
    let child = inhibit(seconds).map_err(|err| err.to_string())?;
    Ok(Session {
        child: Some(child),
        until: seconds.map(|s| now_ms() + u64::from(s) * 1000),
        remaining: None,
    })
}

fn release(mut child: Child) {
    drop(child.stdin.take());
    std::thread::spawn(move || child.wait());
}

#[tauri::command]
pub fn keep_awake(app: AppHandle, on: bool, seconds: Option<u32>) -> Result<bool, String> {
    let mut session = held(&app);
    let next = if on { Some(start(seconds)?) } else { None };
    if let Some(child) = std::mem::replace(&mut *session, next).and_then(|s| s.child) {
        release(child);
    }
    Ok(on)
}

pub fn pause_awake(app: &AppHandle, pause: bool) -> Result<(), String> {
    let mut guard = held(app);
    let Some(session) = guard.as_mut() else {
        return Ok(());
    };
    if pause {
        if let Some(child) = session.child.take() {
            release(child);
            session.remaining = session
                .until
                .take()
                .map(|until| until.saturating_sub(now_ms()).div_ceil(1000) as u32);
            if session.remaining == Some(0) {
                *guard = None;
            }
        }
    } else if session.child.is_none() {
        *session = start(session.remaining)?;
    }
    Ok(())
}

#[tauri::command]
pub async fn reveal_path(path: String) -> Result<(), String> {
    let dir = Path::new(&path);
    if !dir.is_absolute() || !dir.is_dir() {
        return Err("The data folder is unavailable".into());
    }
    let status = Command::new("xdg-open")
        .arg(dir)
        .status()
        .map_err(|err| err.to_string())?;
    status
        .success()
        .then_some(())
        .ok_or_else(|| "Couldn’t open the data folder".into())
}

// returns the new state
#[tauri::command]
pub fn start_at_login(app: AppHandle, on: bool) -> bool {
    if login::enabled(&app) == on {
        return on;
    }
    login::toggle(&app)
}

// stops the daemon too
#[tauri::command]
pub fn quit_app(app: AppHandle) {
    daemon::quit(&app);
}

fn held(app: &AppHandle) -> MutexGuard<'_, Option<Session>> {
    app.state::<Awake>()
        .inner()
        .0
        .lock()
        .expect("the awake lock is never poisoned")
}

fn can_inhibit() -> bool {
    std::env::var_os("PATH").is_some_and(|path| {
        std::env::split_paths(&path).any(|dir| Path::new(&dir).join(INHIBIT).is_file())
    })
}

// the lock is held until cat's stdin closes
fn inhibit(seconds: Option<u32>) -> std::io::Result<Child> {
    let mut command = Command::new(INHIBIT);
    command.args([
        "--what=sleep:idle",
        "--who=Tiles",
        "--why=Keeping your model reachable",
    ]);
    // the timer keeps running when the window closes to the tray
    if let Some(seconds) = seconds {
        command.arg("timeout").arg(seconds.max(1).to_string());
    }
    command
        .arg("cat")
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .spawn()
}
