//! Press Pause for Windows: the journal itself in a window, and the timer that watches games beside it.
//! The journal is the same code as on the iPhone. `src/state/play-watch.ts` is what listens to this.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod files;
mod guides;
mod hearing;
mod journal;
mod lock;
mod packs;
mod timer;
mod vault;
mod voice;

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::webview::{NewWindowResponse, PageLoadEvent, PermissionKind, PermissionResponse};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder, Window, WindowEvent};
use tauri_plugin_window_state::StateFlags;

const WINDOW: &str = "main";

fn show(app: &AppHandle) {
    if let Some(window) = app.get_window(WINDOW) {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
        lock::ask_to_open(app);
    }
}

/// Fills the whole screen, or gives it back.
#[tauri::command]
fn window_fill(window: Window) -> tauri::Result<()> {
    window.set_fullscreen(!window.is_fullscreen()?)
}

fn main() {
    // For the voice. It has to be said before anything else runs.
    xn::set_num_threads(hearing::threads() as usize);
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show(app)))
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri_plugin_window_state::Builder::default()
                // Not whether it was hidden, or it would open without a window.
                .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
                .build(),
        )
        .register_uri_scheme_protocol(lock::SCHEME, |context, request| {
            lock::serve(context.app_handle(), request.uri().path())
        })
        .invoke_handler(tauri::generate_handler![
            window_fill,
            timer::play_settings,
            timer::save_play_settings,
            timer::hold,
            timer::left_over,
            timer::play_game,
            timer::pick_game,
            journal::journal_open,
            journal::journal_exec,
            journal::journal_run,
            journal::journal_all,
            journal::journal_close,
            journal::journal_folder,
            journal::copy_remove,
            files::safety_stage,
            files::safety_list,
            files::safety_promote,
            files::safety_drop,
            files::safety_read,
            files::save_file,
            files::look_up,
            guides::guide_keep,
            guides::guide_fetch,
            guides::guide_read,
            guides::guide_drop,
            guides::site_open,
            guides::site_place,
            guides::site_run,
            guides::site_hear,
            guides::site_close,
            guides::site_save,
            lock::lock_status,
            lock::lock_can_ask,
            lock::lock_set,
            lock::lock_dress,
            packs::pack_has,
            packs::pack_fetch,
            packs::pack_stop,
            packs::pack_drop,
            packs::pack_tidy,
            voice::voice_say,
            voice::voice_stop,
            voice::voice_rest,
            hearing::hearing_start,
            hearing::hearing_sound,
            hearing::hearing_stop,
            hearing::hearing_rest,
            vault::vault_pick,
            vault::vault_open,
            vault::vault_forget,
            vault::vault_list,
            vault::vault_read,
            vault::vault_size,
            vault::vault_write,
            vault::vault_remove
        ])
        .setup(|app| {
            let folder = app.path().app_local_data_dir()?;
            std::fs::create_dir_all(&folder)?;
            let journals = journal::Journals::new(folder.clone());
            app.manage(lock::new(&journals));
            app.manage(journals);
            app.manage(vault::Vault::default());
            app.manage(guides::Site::default());
            app.manage(packs::Downloads::default());
            app.manage(voice::Voice::default());
            app.manage(hearing::Hearing::default());
            app.manage(timer::Shared::open(folder));

            let name = app.package_info().name.clone();
            let window = WebviewWindowBuilder::new(app, WINDOW, WebviewUrl::default())
                .title(&name)
                .inner_size(1000.0, 780.0)
                .min_inner_size(380.0, 560.0)
                .background_color(lock::backdrop(app.handle()))
                // Shown at the end, so nothing of a locked journal is seen.
                .visible(false)
                // Ctrl with plus and minus.
                .zoom_hotkeys_enabled(true)
                // Some of what a browser can do, such as the microphone, needs a safe address.
                .use_https_scheme(true)
                .on_page_load(|window, page| {
                    if page.event() == PageLoadEvent::Started {
                        window.state::<journal::Journals>().close_all();
                        guides::close(window.app_handle());
                    }
                })
                // The player clicked the microphone, so Edge doesn't have to ask again. Windows still can say no.
                // The website of a guide is a page of its own and gets nothing from this.
                .on_permission_request(|_, kind| match kind {
                    PermissionKind::Microphone => PermissionResponse::Allow,
                    _ => PermissionResponse::Default,
                })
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
                    // Nothing goes on talking or listening. `src/state/when-put-away.ts` hears this.
                    let _ = hidden.emit("put-away", ());
                    lock::close(hidden.app_handle());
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

            lock::start(app.handle(), show);
            timer::start(app.handle().clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("the window could not open");
}

fn open_in_browser(url: &str) {
    // Nothing but web pages, or a link could start a program.
    if url.starts_with("https://") || url.starts_with("http://") {
        let _ = open_with_windows(url, None);
    }
}

/// The same as a double click on it in Explorer. `folder` is where a program finds its own files.
#[cfg(windows)]
fn open_with_windows(what: &str, folder: Option<&std::path::Path>) -> Result<(), String> {
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
    use windows::core::{HSTRING, w};

    let folder = HSTRING::from(folder.unwrap_or(std::path::Path::new("")).as_os_str());
    let answer = unsafe {
        ShellExecuteW(
            None,
            w!("open"),
            &HSTRING::from(what),
            None,
            &folder,
            SW_SHOWNORMAL,
        )
    };
    // Windows answers with a number, and up to 32 is an error.
    match answer.0 as usize {
        0..=32 => Err(format!("Windows said {}", answer.0 as usize)),
        _ => Ok(()),
    }
}

#[cfg(not(windows))]
fn open_with_windows(_what: &str, _folder: Option<&std::path::Path>) -> Result<(), String> {
    Ok(())
}
