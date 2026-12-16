//! the linux tray, with primary activation and an open / quit menu

use ksni::{Handle, Icon, MenuItem, ToolTip, TrayMethods, menu::StandardItem};
use tauri::{AppHandle, Manager};

use crate::{menubar::daemon, window};

struct Tray {
    app: AppHandle,
    icon: Icon,
}

impl Tray {
    fn open(&mut self) {
        // return the dbus reply without waiting for gtk to build the window
        let app = self.app.clone();
        if let Err(err) = self.app.run_on_main_thread(move || window::open(&app)) {
            eprintln!("[tray] couldn't open Tiles: {err}");
        }
    }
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
            ..Default::default()
        }
    }

    fn icon_pixmap(&self) -> Vec<Icon> {
        vec![self.icon.clone()]
    }

    fn activate(&mut self, _x: i32, _y: i32) {
        self.open();
    }

    fn menu(&self) -> Vec<MenuItem<Self>> {
        vec![
            StandardItem {
                label: "Open Tiles".into(),
                activate: Box::new(Self::open),
                ..Default::default()
            }
            .into(),
            StandardItem {
                label: "Quit Tiles".into(),
                activate: Box::new(|tray: &mut Self| daemon::quit(&tray.app)),
                ..Default::default()
            }
            .into(),
        ]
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
        icon: Icon {
            width: image.width() as i32,
            height: image.height() as i32,
            data,
        },
    };
    match tauri::async_runtime::block_on(tray.spawn()) {
        Ok(handle) => app.manage(handle),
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
