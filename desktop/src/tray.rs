//! the linux status notifier and its dbusmenu

use std::future::Future;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use ksni::{
    Handle, Icon, MenuItem, ToolTip, TrayMethods,
    menu::{CheckmarkItem, StandardItem, SubMenu},
};
use tauri::{AppHandle, Listener, Manager};

use crate::{
    controls,
    menubar::{
        account, atproto, daemon,
        devices::{self, LinkedDevice},
        inference::{self, Power},
        remote, sessions,
    },
    window,
};

type Item = MenuItem<Tray>;

struct Tray {
    app: AppHandle,
    icon: Icon,
    devices: Option<Vec<LinkedDevice>>,
    busy: bool,
    feedback: Option<String>,
    refreshing: bool,
}

fn action(
    label: impl Into<String>,
    icon: &str,
    activate: impl Fn(&mut Tray) + Send + 'static,
) -> Item {
    StandardItem {
        label: label.into(),
        icon_name: icon.into(),
        activate: Box::new(activate),
        ..Default::default()
    }
    .into()
}

fn info(label: impl Into<String>) -> Item {
    StandardItem {
        label: label.into(),
        enabled: false,
        ..Default::default()
    }
    .into()
}

fn sub(label: impl Into<String>, icon: &str, items: Vec<Item>) -> Item {
    SubMenu {
        label: label.into(),
        icon_name: icon.into(),
        submenu: items,
        ..Default::default()
    }
    .into()
}

fn check(
    label: &str,
    checked: bool,
    enabled: bool,
    activate: impl Fn(&mut Tray) + Send + 'static,
) -> Item {
    CheckmarkItem {
        label: label.into(),
        checked,
        enabled,
        activate: Box::new(activate),
        ..Default::default()
    }
    .into()
}

// dbusmenu treats underscores as mnemonics
fn caption(value: &str) -> String {
    let text = value.split_whitespace().collect::<Vec<_>>().join(" ");
    let mut chars = text.chars().filter(|c| !c.is_control());
    let mut label = chars.by_ref().take(36).collect::<String>();
    if chars.next().is_some() {
        label.push('…')
    }
    label.replace('_', "__")
}

fn copy(label: &str, text: String) -> Item {
    action(label, "edit-copy", move |tray| {
        let text = text.clone();
        let _ = tray.app.run_on_main_thread(move || {
            gtk::Clipboard::get(&gtk::gdk::SELECTION_CLIPBOARD).set_text(&text);
        });
    })
}

fn open_path(label: impl Into<String>, icon: &str, path: &'static str) -> Item {
    action(label, icon, move |tray| tray.open_at(path))
}

async fn update(app: &AppHandle, f: impl FnOnce(&mut Tray) + Send) {
    if let Some(handle) = app.try_state::<Handle<Tray>>() {
        handle.update(f).await;
    }
}

impl Tray {
    fn open(&mut self) {
        let app = self.app.clone();
        let _ = self.app.run_on_main_thread(move || window::open(&app));
    }

    fn open_at(&mut self, path: impl Into<String>) {
        let app = self.app.clone();
        let path = path.into();
        let _ = self
            .app
            .run_on_main_thread(move || window::open_at(&app, &path));
    }

    fn refresh(&mut self) {
        if self.refreshing {
            return;
        }
        self.refreshing = true;
        let app = self.app.clone();
        tauri::async_runtime::spawn(async move {
            sessions::refresh(&app).await;
            let devices = devices::linked_devices().await.ok();
            update(&app, move |tray| {
                tray.devices = devices;
                tray.refreshing = false;
            })
            .await;
        });
    }

    fn run(
        &mut self,
        what: &'static str,
        task: impl Future<Output = Result<(), String>> + Send + 'static,
    ) {
        if self.busy {
            return;
        }
        self.busy = true;
        self.feedback = Some(format!("{what}…"));
        let app = self.app.clone();
        tauri::async_runtime::spawn(async move {
            let result = task.await;
            update(&app, move |tray| {
                tray.busy = false;
                tray.feedback = match result {
                    Err(_) => Some(format!("{what} failed")),
                    Ok(()) if what == "Sync chats" => Some("Chats synced".into()),
                    Ok(()) => None,
                };
                tray.refresh();
            })
            .await;
        });
    }

    fn confirm_stop(&self) {
        use gtk::prelude::*;
        let app = self.app.clone();
        let _ = self.app.run_on_main_thread(move || {
            let dialog = gtk::MessageDialog::new(
                None::<&gtk::Window>,
                gtk::DialogFlags::MODAL,
                gtk::MessageType::Question,
                gtk::ButtonsType::None,
                "Stop sharing compute?",
            );
            dialog.set_title("Tiles");
            dialog.set_secondary_text(Some(
                "Shared tasks will stop. Devices stay paired and chat sync stays available.",
            ));
            dialog.add_button("Cancel", gtk::ResponseType::Cancel);
            dialog.add_button("Stop sharing", gtk::ResponseType::Accept);
            dialog.set_default_response(gtk::ResponseType::Cancel);
            dialog.connect_response(move |dlg, response| {
                if response == gtk::ResponseType::Accept {
                    let app = app.clone();
                    tauri::async_runtime::spawn(async move {
                        update(&app, |tray| {
                            tray.run("Stop sharing", remote::remote_set(tray.app.clone(), false))
                        })
                        .await;
                    });
                }
                dlg.hide();
                dlg.close();
            });
            dialog.show_all();
            dialog.present();
        });
    }

    fn accounts(&self) -> Vec<Item> {
        let mut items = Vec::new();
        match account::account_state(self.app.clone()) {
            account::State::Local { nickname, did } => {
                items.push(info(format!("Tiles · {}", caption(&nickname))));
                items.push(copy("Copy Tiles DID", did));
            }
            _ => items.push(info("No Tiles account")),
        }
        items.push(action("Open data folder", "folder-open", |t| {
            t.run("Open data folder", async {
                let body = reqwest::Client::new()
                    .get(daemon::url("/v1/tilekit/config/data/path"))
                    .timeout(Duration::from_secs(4))
                    .send()
                    .await
                    .and_then(reqwest::Response::error_for_status)
                    .map_err(|e| e.to_string())?
                    .text()
                    .await
                    .map_err(|e| e.to_string())?;
                let data: serde_json::Value =
                    serde_json::from_str(&body).map_err(|e| e.to_string())?;
                let path = data["data"]["path"].as_str().ok_or("Missing data folder")?;
                controls::reveal_path(path.into()).await
            });
        }));
        items.push(Item::Separator);
        if let atproto::State::Session {
            handle, did, pds, ..
        } = atproto::atproto_state(self.app.clone())
        {
            items.push(info(format!("@{}", caption(&handle))));
            items.push(copy("Copy handle", handle));
            items.push(copy("Copy Atmosphere ID", did));
            if let Some(server) = pds {
                items.push(copy(
                    &format!(
                        "Copy PDS · {}",
                        caption(server.trim_start_matches("https://"))
                    ),
                    server,
                ));
            }
        } else {
            items.push(open_path(
                "Connect Atmosphere…",
                "network-workgroup",
                "/?view=account",
            ));
        }
        items.push(open_path(
            "Account settings…",
            "preferences-system",
            "/?view=account",
        ));
        items
    }

    fn chats(&self) -> Vec<Item> {
        let mut items = Vec::new();
        if let sessions::State::Ready { sessions } = sessions::sessions_state(self.app.clone()) {
            for chat in sessions
                .into_iter()
                .filter(|s| {
                    !s.id.is_empty() && s.id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
                })
                .take(3)
            {
                let path = format!("/chat/{}", chat.id);
                let title = caption(&chat.name);
                let label = if title.is_empty() {
                    "Untitled chat".into()
                } else {
                    title
                };
                items.push(action(label, "", move |t| t.open_at(&path)));
            }
        }
        if items.is_empty() {
            items.push(info("No recent chats"))
        }
        items.push(open_path(
            "All chats",
            "document-open-recent",
            "/?view=chats",
        ));
        items
    }
}

fn device_menu(devices: Option<&[LinkedDevice]>) -> Vec<Item> {
    let mut items = Vec::new();
    if let Some(devices) = devices {
        for d in devices {
            let id = &d.user_id;
            let name = d
                .username
                .as_deref()
                .filter(|s| !s.trim().is_empty())
                .unwrap_or(id);
            let label = caption(name);
            let suffix = id
                .chars()
                .rev()
                .take(8)
                .collect::<Vec<_>>()
                .into_iter()
                .rev()
                .collect::<String>();
            let sync = id.clone();
            let revoke = id.clone();
            let icon = if ["tablet", "ipad"]
                .iter()
                .any(|s| name.to_lowercase().contains(s))
            {
                "tablet"
            } else {
                "computer"
            };
            items.push(
                StandardItem {
                    label,
                    icon_name: icon.into(),
                    enabled: false,
                    ..Default::default()
                }
                .into(),
            );
            items.push(info(format!("Trusted · {}", caption(&suffix))));
            items.push(copy("Copy device ID", id.clone()));
            items.push(action("Sync chats", "view-refresh", move |t| {
                t.run(
                    "Sync chats",
                    devices::sync_device(t.app.clone(), sync.clone()),
                )
            }));
            items.push(action("Revoke access", "user-trash", move |t| {
                t.run("Revoke access", devices::revoke_device(revoke.clone()))
            }));
            items.push(Item::Separator);
        }
        if items.is_empty() {
            items.push(info("No linked devices"))
        }
    } else {
        items.push(info("Devices unavailable"))
    }
    items.push(open_path("Connect a device…", "list-add", "/devices"));
    items
}

fn model_menu(state: inference::State) -> Item {
    let mut rows = vec![];
    let mut label = "Models".to_string();
    if let Some(spec) = state.model {
        let base = spec.rsplit('/').next().unwrap_or(&spec);
        let stem = base.strip_suffix(".gguf").unwrap_or(base);
        let (name, quant) = stem
            .rsplit_once([':', '-'])
            .filter(|(_, q)| {
                q.starts_with(['Q', 'q', 'F', 'f'])
                    && q.as_bytes().get(1).is_some_and(u8::is_ascii_digit)
            })
            .unwrap_or((stem, ""));
        label = caption(&name.replace('-', " "));
        if !quant.is_empty() {
            label.push_str(" · ");
            label.push_str(&caption(quant.split('_').next().unwrap_or(quant)))
        }
        rows.push(copy("Copy model name", spec));
        if let Some(l) = state.llama {
            if let Some(v) = l.context_length {
                rows.push(info(format!("Context window · {v}")))
            }
            if let Some(v) = l.batch_size {
                rows.push(info(format!("Batch size · {v}")))
            }
            if let Some(v) = l.gpu_layers {
                rows.push(info(format!("GPU layers · {v}")))
            }
            if let Some(v) = l.n_cpu_moe {
                rows.push(info(format!("Expert layers on CPU · {v}")))
            }
            for (name, value) in [
                ("Flash attention", l.flash_attn),
                ("KQV offload", l.offload_kqv),
                ("Multi-token prediction", l.mtp),
            ] {
                if let Some(v) = value {
                    rows.push(info(format!("{name} · {}", if v { "On" } else { "Off" })))
                }
            }
            if let Some(v) = l.load_mode {
                rows.push(info(format!("Load mode · {}", caption(&v))))
            }
        }
        rows.push(Item::Separator);
    }
    rows.push(open_path("Manage models…", "preferences-system", "/models"));
    sub(label, "system-run", rows)
}

fn awake_menu(app: &AppHandle) -> Item {
    let state = controls::controls(app.clone());
    let mut items = vec![];
    let mut label = "Keep awake".to_string();
    let Some(active) = state.awake else {
        return info("Keep awake unavailable");
    };
    if active || state.paused {
        label.push_str(" · ");
        if state.paused {
            label.push_str("Paused")
        } else if let Some(end) = state.until {
            let now = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_millis() as u64;
            label.push_str(&format!("{} min", end.saturating_sub(now).div_ceil(60000)));
        } else {
            label.push_str("On")
        }
        items.push(action(
            if active { "Pause" } else { "Resume" },
            "",
            move |t| {
                if controls::pause_awake(&t.app, active).is_err() {
                    t.feedback = Some("Couldn’t update keep awake".into())
                }
            },
        ));
        items.push(action("Turn off", "", |t| {
            let _ = controls::keep_awake(t.app.clone(), false, None);
        }));
        items.push(Item::Separator);
    }
    for (name, seconds) in [
        ("15 minutes", Some(900)),
        ("30 minutes", Some(1800)),
        ("1 hour", Some(3600)),
        ("2 hours", Some(7200)),
        ("4 hours", Some(14400)),
        ("Indefinitely", None),
    ] {
        items.push(action(name, "", move |t| {
            if controls::keep_awake(t.app.clone(), true, seconds).is_err() {
                t.feedback = Some("Couldn’t keep awake".into())
            }
        }));
    }
    sub(label, "appointment-soon", items)
}

impl ksni::Tray for Tray {
    fn id(&self) -> String {
        "tiles".into()
    }

    fn title(&self) -> String {
        "Tiles".into()
    }

    fn tool_tip(&self) -> ToolTip {
        ToolTip {
            title: self.title(),
            description: match daemon::daemon_health(self.app.clone()) {
                daemon::Health::Up { version } => format!(
                    "Tiles {} · {}",
                    version,
                    if inference::inference_state(self.app.clone()).power == Power::On {
                        "Inference running"
                    } else {
                        "Idle"
                    }
                ),
                daemon::Health::Down { .. } => "Daemon unavailable".into(),
                daemon::Health::Starting => "Connecting…".into(),
            },
            ..Default::default()
        }
    }

    fn icon_pixmap(&self) -> Vec<Icon> {
        vec![self.icon.clone()]
    }

    fn activate(&mut self, _x: i32, _y: i32) {
        self.open();
    }

    fn menu_about_to_show(&mut self) {
        self.refresh();
    }

    fn menu(&self) -> Vec<Item> {
        let engine = inference::inference_state(self.app.clone());
        let on = engine.power == Power::On;
        let ready = matches!(engine.power, Power::On | Power::Off);
        let sharing = remote::remote_state(self.app.clone());
        let mut items = vec![
            action("Open Tiles", "window-new", Self::open),
            check(
                if engine.power == Power::Starting {
                    "Starting inference…"
                } else {
                    "Local inference"
                },
                on,
                ready && !self.busy,
                move |t| {
                    t.run(
                        "Local inference",
                        inference::inference_set(t.app.clone(), !on),
                    )
                },
            ),
            model_menu(engine),
            Item::Separator,
        ];
        items.push(sub("Accounts", "system-users", self.accounts()));
        items.push(Item::Separator);
        items.extend(self.chats());
        items.push(Item::Separator);
        items.push(sub(
            "Linked devices",
            "network-workgroup",
            device_menu(self.devices.as_deref()),
        ));
        let shared = sharing == remote::State::Sharing;
        items.push(check(
            "Share compute",
            shared,
            !self.busy && (shared || (on && sharing == remote::State::Off)),
            move |tray| {
                if shared {
                    tray.confirm_stop();
                } else {
                    tray.run("Share compute", remote::remote_set(tray.app.clone(), true));
                }
            },
        ));
        items.push(Item::Separator);
        if let Some(message) = &self.feedback {
            items.push(info(message))
        }
        items.push(awake_menu(&self.app));
        items.push(action("Quit Tiles", "application-exit", |t| {
            daemon::quit(&t.app)
        }));
        items
    }
}

pub fn init(app: &AppHandle) -> bool {
    let image = tauri::include_image!("icons/tray.png");
    let mut data = image.rgba().to_vec();
    // status notifier pixmaps use argb
    for pixel in data.chunks_exact_mut(4) {
        pixel.rotate_right(1);
    }
    let tray = Tray {
        app: app.clone(),
        devices: None,
        busy: false,
        feedback: None,
        refreshing: false,
        icon: Icon {
            width: image.width() as i32,
            height: image.height() as i32,
            data,
        },
    };
    match tauri::async_runtime::block_on(tray.spawn()) {
        Ok(handle) => {
            app.manage(handle.clone());
            for event in [
                account::STATE_EVENT,
                atproto::STATE_EVENT,
                daemon::HEALTH_EVENT,
                inference::STATE_EVENT,
                remote::STATE_EVENT,
                sessions::STATE_EVENT,
            ] {
                let handle = handle.clone();
                app.listen_any(event, move |_| {
                    let handle = handle.clone();
                    tauri::async_runtime::spawn(async move {
                        handle.update(|_| {}).await;
                    });
                });
            }
            tauri::async_runtime::spawn(async move {
                handle.update(Tray::refresh).await;
            });
            true
        }
        Err(err) => {
            eprintln!("[tray] couldn't add the tray icon: {err}");
            false
        }
    }
}

pub fn running(app: &AppHandle) -> bool {
    app.try_state::<Handle<Tray>>()
        .is_some_and(|handle| !handle.is_closed())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn chat_labels_are_single_line_and_preserve_literal_underscores() {
        assert_eq!(
            caption(
                "   a_b
  c	  d "
            ),
            "a__b c d"
        );
        assert_eq!(
            caption("界".repeat(37).as_str()),
            format!("{}…", "界".repeat(36))
        );
    }
    #[test]
    fn linked_device_actions_are_one_level_deep() {
        let devices = ["Laptop", "Tablet"].map(|name| LinkedDevice {
            user_id: format!("did:key:{name}"),
            username: Some(name.into()),
        });
        let rows = device_menu(Some(&devices));
        assert!(
            matches!(rows.last(), Some(Item::Standard(row)) if row.label == "Connect a device…")
        );
        assert_eq!(rows.len(), 13);
        for (group, name) in rows[..rows.len() - 1].chunks(6).zip(["Laptop", "Tablet"]) {
            let [
                Item::Standard(header),
                Item::Standard(trust),
                Item::Standard(copy),
                Item::Standard(sync),
                Item::Standard(revoke),
                Item::Separator,
            ] = group
            else {
                panic!("expected expanded device actions")
            };
            assert_eq!(header.label, name);
            assert!(!header.enabled && !trust.enabled);
            assert_eq!(copy.label, "Copy device ID");
            assert_eq!(sync.label, "Sync chats");
            assert_eq!(revoke.label, "Revoke access");
            assert!(copy.enabled && sync.enabled && revoke.enabled);
        }
    }

    #[test]
    fn model_details_come_from_the_live_configuration() {
        let item = model_menu(inference::State {
            power: Power::On,
            model: Some("org/Gemma-4-12B-Q4_K_M.gguf".into()),
            llama: Some(inference::Llama {
                context_length: Some(65536),
                ..Default::default()
            }),
        });
        let Item::SubMenu(menu) = item else { panic!() };
        assert_eq!(menu.label, "Gemma 4 12B · Q4");
        assert!(
            menu.submenu
                .iter()
                .any(|item| matches!(item, Item::Standard(row) if row.label.contains("65536")))
        );
    }
}
