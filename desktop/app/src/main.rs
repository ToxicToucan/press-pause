//! Press Pause for Windows: the journal itself in a window, and the timer that watches games beside it.
//! The journal is the same code as on the iPhone. `src/state/play-watch.ts` is what listens to this.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod timer;

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};

const WINDOW: &str = "main";

fn show(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(WINDOW) {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show(app)))
        .invoke_handler(tauri::generate_handler![
            timer::play_settings,
            timer::save_play_settings,
            timer::hold,
            timer::left_over
        ])
        .setup(|app| {
            let folder = app.path().app_local_data_dir()?;
            std::fs::create_dir_all(&folder)?;
            app.manage(timer::Shared::open(folder));

            let name = app.package_info().name.clone();
            let window = WebviewWindowBuilder::new(app, WINDOW, WebviewUrl::default())
                .title(&name)
                .inner_size(1000.0, 780.0)
                .min_inner_size(380.0, 560.0)
                // The journal is stored under this address. Another one would start an empty journal.
                .use_https_scheme(true)
                // Pages about a game open in the player's own browser.
                .on_new_window(|url, _| {
                    open_in_browser(url.as_str());
                    NewWindowResponse::Deny
                })
                .build()?;

            // The X keeps the timer going, in the corner beside the clock.
            let hidden = window.clone();
            window.on_window_event(move |event| {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = hidden.hide();
                }
            });

            let open = MenuItem::with_id(app, "open", format!("Open {name}"), true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let mut tray = TrayIconBuilder::with_id("tray")
                .tooltip(&name)
                .menu(&Menu::with_items(app, &[&open, &quit])?)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "open" => show(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show(tray.app_handle());
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;

            timer::start(app.handle().clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("the window could not open");
}

#[cfg(windows)]
fn open_in_browser(url: &str) {
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
    use windows::core::{HSTRING, w};

    // Nothing but web pages, or a link could start a program.
    if url.starts_with("https://") || url.starts_with("http://") {
        unsafe { ShellExecuteW(None, w!("open"), &HSTRING::from(url), None, None, SW_SHOWNORMAL) };
    }
}

#[cfg(not(windows))]
fn open_in_browser(_url: &str) {}
