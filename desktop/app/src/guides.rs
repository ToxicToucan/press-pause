//! Manuals and guides: the PDFs kept beside the journal, and the website of a guide inside the window.
//! `src/state/files/guide-files.web.ts` and `src/components/guides/site-view.web.tsx` are the other ends.
//!
//! The website is a page of its own that lies on top of the journal, in the spot the journal leaves for it.
//! It can't ask the program for anything. Tauri refuses every page that isn't the app's own, and what the
//! website says is fetched by us from a list on the page.

use std::fs;
use std::io::Read;
use std::path::PathBuf;
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::channel;
use std::time::Duration;

use sha2::{Digest, Sha256};
use tauri::ipc::{Request, Response};
use tauri::webview::{NewWindowResponse, WebviewBuilder};
use tauri::{
    AppHandle, Manager, PhysicalPosition, PhysicalSize, Rect, State, Url, Webview, WebviewUrl,
};

use crate::files::{bytes_of, write_whole};
use crate::journal::{Journals, remove, say};
use crate::lock::Lock;

type Said<T> = Result<T, String>;

/// A PDF is named by what is in it, so the same one twice is kept once.
fn file_of(journals: &Journals, sha256: &str) -> Said<PathBuf> {
    let is_name = sha256.len() == 64
        && sha256
            .bytes()
            .all(|letter| matches!(letter, b'0'..=b'9' | b'a'..=b'f'));
    if !is_name {
        return Err("Not the name of a guide.".into());
    }
    Ok(journals
        .folder()
        .join("guides")
        .join(format!("{sha256}.pdf")))
}

fn keep(journals: &Journals, bytes: &[u8]) -> Said<String> {
    let name: String = Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect();
    let file = file_of(journals, &name)?;
    fs::create_dir_all(journals.folder().join("guides")).map_err(say)?;
    write_whole(&file, bytes)?;
    Ok(name)
}

/// Keeps a PDF and gives its name.
#[tauri::command(async)]
pub fn guide_keep(journals: State<Journals>, request: Request) -> Said<String> {
    keep(&journals, bytes_of(&request)?)
}

/// Scans of thick guides are large, and more than this is no manual.
const LARGEST_PDF: u64 = 400 * 1024 * 1024;

/// Gets the PDF behind a link and keeps it. A page can't do that, because other sites don't let it read theirs.
/// Empty when what came isn't a PDF.
#[tauri::command(async)]
pub fn guide_fetch(journals: State<Journals>, url: Url) -> Said<String> {
    if !may_open(&url) || url.scheme() == "about" {
        return Err("That isn't a website.".into());
    }
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_connect(Some(Duration::from_secs(20)))
        .timeout_global(Some(Duration::from_secs(600)))
        .build()
        .into();
    let mut answer = agent.get(url.as_str()).call().map_err(say)?;
    let mut bytes = Vec::new();
    let mut body = answer.body_mut().as_reader();
    // The start tells a PDF from a page, so a page isn't fetched to its end.
    (&mut body)
        .take(1024)
        .read_to_end(&mut bytes)
        .map_err(say)?;
    if !bytes.windows(5).any(|part| part == b"%PDF-") {
        return Ok(String::new());
    }
    body.take(LARGEST_PDF)
        .read_to_end(&mut bytes)
        .map_err(say)?;
    if bytes.len() as u64 >= LARGEST_PDF {
        return Err("That PDF is too large.".into());
    }
    keep(&journals, &bytes)
}

#[tauri::command(async)]
pub fn guide_read(journals: State<Journals>, sha256: &str) -> Said<Response> {
    fs::read(file_of(&journals, sha256)?)
        .map(Response::new)
        .map_err(say)
}

#[tauri::command(async)]
pub fn guide_drop(journals: State<Journals>, sha256: &str) -> Said<()> {
    remove(&file_of(&journals, sha256)?)
}

/// The website that is open. Each gets a label of its own, which its page in the journal has to name. So a
/// page that lies under another one never moves or closes the website of that one.
#[derive(Default)]
pub struct Site {
    label: Mutex<Option<String>>,
    /// Whether the journal wants it seen. The lock may still hide it.
    is_shown: AtomicBool,
    count: Mutex<u32>,
}

/// Where the website lies in the window, in dots of the screen.
#[derive(serde::Deserialize)]
pub struct Spot {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

impl Spot {
    fn rect(&self) -> Rect {
        Rect {
            position: PhysicalPosition::new(self.x.round() as i32, self.y.round() as i32).into(),
            size: PhysicalSize::new(
                self.width.round().max(1.0) as u32,
                self.height.round().max(1.0) as u32,
            )
            .into(),
        }
    }
}

/// Web pages only. The app's own address has to stay shut, or a website could turn into the app.
fn may_open(url: &Url) -> bool {
    match url.scheme() {
        "about" => matches!(url.as_str(), "about:blank" | "about:srcdoc"),
        "http" | "https" => url
            .host_str()
            .is_some_and(|host| host != "localhost" && !host.ends_with(".localhost")),
        _ => false,
    }
}

fn open_one(app: &AppHandle, site: &Site, label: &str) -> Said<Webview> {
    if site.label.lock().map_err(say)?.as_deref() != Some(label) {
        return Err("That website is closed.".into());
    }
    app.get_webview(label)
        .ok_or("That website is closed.".into())
}

pub fn close(app: &AppHandle) {
    let site = app.state::<Site>();
    let label = site.label.lock().ok().and_then(|mut label| label.take());
    if let Some(page) = label.and_then(|label| app.get_webview(&label)) {
        let _ = page.close();
    }
}

/// Takes it out of sight while the journal is locked, and back when that is over.
pub fn cover(app: &AppHandle, is_locked: bool) {
    let site = app.state::<Site>();
    let label = site.label.lock().ok().and_then(|label| label.clone());
    if let Some(page) = label.and_then(|label| app.get_webview(&label)) {
        let _ = match site.is_shown.load(Ordering::Relaxed) && !is_locked {
            true => page.show(),
            false => page.hide(),
        };
    }
}

/// Opens a website in place of the last one and gives its label. `script` runs on each of its pages once it has
/// loaded.
#[tauri::command(async)]
pub fn site_open(
    app: AppHandle,
    site: State<Site>,
    url: Url,
    script: String,
    spot: Spot,
) -> Said<String> {
    if !may_open(&url) {
        return Err("That isn't a website.".into());
    }
    close(&app);
    let label = {
        let mut count = site.count.lock().map_err(say)?;
        *count += 1;
        format!("site-{count}")
    };
    let start = format!(
        "(() => {{
            if (window.top !== window) return;
            const said = [];
            Object.defineProperty(window, 'pressPauseSaid', {{ value: said }});
            window.ReactNativeWebView = {{ postMessage: (words) => said.length < 200 && said.push(String(words)) }};
            const run = () => {{ {script} }};
            if (document.readyState === 'complete') return run();
            // A page that waits for its ads isn't done for a long time.
            addEventListener('DOMContentLoaded', () => setTimeout(run, 3000));
            addEventListener('load', run);
        }})();"
    );
    let page = WebviewBuilder::new(&label, WebviewUrl::External(url))
        .initialization_script(start)
        .on_navigation(may_open)
        .on_new_window(|url, _| {
            crate::open_in_browser(url.as_str());
            NewWindowResponse::Deny
        })
        .on_download(|_, _| false);
    let window = app
        .get_window(crate::WINDOW)
        .ok_or("The window is closed.")?;
    let Rect { position, size } = spot.rect();
    let page = window.add_child(page, position, size).map_err(say)?;
    *site.label.lock().map_err(say)? = Some(label.clone());
    site.is_shown.store(true, Ordering::Relaxed);
    if app.state::<Lock>().is_locked() {
        page.hide().map_err(say)?;
    }
    Ok(label)
}

/// Moves it, or takes it out of sight while something of the app lies there.
#[tauri::command(async)]
pub fn site_place(app: AppHandle, site: State<Site>, label: &str, spot: Option<Spot>) -> Said<()> {
    let page = open_one(&app, &site, label)?;
    site.is_shown.store(spot.is_some(), Ordering::Relaxed);
    match spot {
        Some(spot) => {
            page.set_bounds(spot.rect()).map_err(say)?;
            if app.state::<Lock>().is_locked() {
                return Ok(());
            }
            page.show().map_err(say)
        }
        None => page.hide().map_err(say),
    }
}

/// Runs something of ours on the page, such as what reads it for notes.
#[tauri::command(async)]
pub fn site_run(app: AppHandle, site: State<Site>, label: &str, script: String) -> Said<()> {
    open_one(&app, &site, label)?.eval(script).map_err(say)
}

const HEAR: &str =
    "(() => ({ url: location.href, said: (window.pressPauseSaid || []).splice(0) }))()";
const LONGEST: usize = 4_000_000;

/// What the website said since the last time, and where it is, as JSON. `null` when it doesn't answer.
#[tauri::command(async)]
pub fn site_hear(app: AppHandle, site: State<Site>, label: &str) -> Said<String> {
    let (tell, hear) = channel();
    open_one(&app, &site, label)?
        .eval_with_callback(HEAR, move |answer| {
            let _ = tell.send(answer);
        })
        .map_err(say)?;
    let answer = hear
        .recv_timeout(Duration::from_secs(3))
        .unwrap_or_default();
    Ok(if answer.is_empty() || answer.len() > LONGEST {
        "null".into()
    } else {
        answer
    })
}

#[tauri::command(async)]
pub fn site_close(app: AppHandle, site: State<Site>, label: &str) {
    if open_one(&app, &site, label).is_ok() {
        close(&app);
    }
}

/// Keeps the website that is open as a PDF and gives its name. The browser of Windows prints it.
#[tauri::command(async)]
pub fn site_save(app: AppHandle, site: State<Site>, journals: State<Journals>) -> Said<String> {
    let label = site.label.lock().map_err(say)?.clone().unwrap_or_default();
    let page = open_one(&app, &site, &label)?;
    let folder = journals.folder().join("guides");
    fs::create_dir_all(&folder).map_err(say)?;
    let file = folder.join("printing.part");
    let kept = print(&page, &file)
        .and_then(|()| fs::read(&file).map_err(say))
        .and_then(|bytes| keep(&journals, &bytes));
    remove(&file)?;
    kept
}

#[cfg(windows)]
fn print(page: &Webview, file: &std::path::Path) -> Said<()> {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_7;
    use webview2_com::PrintToPdfCompletedHandler;
    use windows::core::{HSTRING, Interface};

    let (tell, hear) = channel::<Said<()>>();
    let file = HSTRING::from(file.as_os_str());
    page.with_webview(move |page| {
        let done = tell.clone();
        let handler = PrintToPdfCompletedHandler::create(Box::new(move |result, is_saved| {
            let _ = done.send(match result {
                Err(error) => Err(say(error)),
                Ok(()) if !is_saved => Err("The page wasn't printed.".into()),
                Ok(()) => Ok(()),
            });
            Ok(())
        }));
        let started = unsafe {
            page.controller()
                .CoreWebView2()
                .and_then(|page| page.cast::<ICoreWebView2_7>())
                .and_then(|page| page.PrintToPdf(&file, None, &handler))
        };
        if let Err(error) = started {
            let _ = tell.send(Err(say(error)));
        }
    })
    .map_err(say)?;
    hear.recv_timeout(Duration::from_secs(60))
        .map_err(|_| "The page took too long.".to_string())?
}

#[cfg(not(windows))]
fn print(_page: &Webview, _file: &std::path::Path) -> Said<()> {
    Err("Only on Windows so far.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_website_never_turns_into_the_app() {
        let may = |url: &str| may_open(&Url::parse(url).unwrap());
        assert!(may("https://guides.example/walkthrough#boss"));
        assert!(may("http://guides.example/"));
        assert!(may("about:blank"));
        for url in [
            "https://tauri.localhost/",
            "http://ipc.localhost/journal_open",
            "http://localhost:4173/",
            "tauri://localhost/",
            "file:///C:/Users/",
            "javascript:alert(1)",
            "steam://run/1",
        ] {
            assert!(!may(url), "{url}");
        }
    }

    #[test]
    fn keeps_a_pdf_once_and_by_what_is_in_it() {
        let folder = std::env::temp_dir().join(format!("guides-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        let journals = Journals::new(folder.clone());
        let name = keep(&journals, b"%PDF-1.7 a").unwrap();
        assert_eq!(keep(&journals, b"%PDF-1.7 a").unwrap(), name);
        assert_ne!(keep(&journals, b"%PDF-1.7 b").unwrap(), name);
        assert_eq!(fs::read_dir(folder.join("guides")).unwrap().count(), 2);
        assert_eq!(
            fs::read(file_of(&journals, &name).unwrap()).unwrap(),
            b"%PDF-1.7 a"
        );
        for other in ["", "../journal", &name.to_uppercase(), &name[1..]] {
            assert!(file_of(&journals, other).is_err(), "{other}");
        }
        fs::remove_dir_all(folder).unwrap();
    }
}
