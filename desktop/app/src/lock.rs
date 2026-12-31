//! Covers the journal until Windows says that its owner is there. `src/state/app-lock.web.ts` is the other end.
//!
//! The cover is a page of its own that takes the place of the journal's page in the window. That one is out of
//! sight meanwhile and goes on, because it also times games. It locks when the app starts and when its window is
//! closed, and not when a game comes to the front, or it would have to be opened again all the time.
//!
//! Nobody can be locked out. Windows Hello itself offers the PIN, and a PC without either opens the app and
//! turns the lock off. The lock keeps people out of the app. It doesn't lock the file of the journal.

use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};

use tauri::webview::{Color, WebviewBuilder};
use tauri::{AppHandle, Emitter, LogicalPosition, Manager, State, WebviewUrl, http};

use crate::files::write_whole;
use crate::journal::{Journals, say};

type Said<T> = Result<T, String>;

const FILE: &str = "lock.json";
const COVER: &str = "lock";
/// The address of the cover. Windows makes `https://lock.localhost` of it.
pub const SCHEME: &str = "lock";

/// What Windows said to the question who it is.
#[derive(Clone, Copy, PartialEq, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Answer {
    Yes,
    /// A click on Cancel, or an answer that came too late.
    No,
    /// Windows has no PIN and nothing else to ask for.
    NoPasscode,
    #[cfg_attr(not(windows), allow(dead_code))]
    Failed,
}

#[derive(Clone, Default, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Kept {
    is_on: bool,
    /// The colors of the theme.
    look: HashMap<String, String>,
}

struct Now {
    kept: Kept,
    is_locked: bool,
    is_asking: bool,
    /// Changes each time it locks, so an answer to a question from before doesn't open it.
    turn: u32,
}

pub struct Lock {
    file: PathBuf,
    now: Mutex<Now>,
}

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    is_on: bool,
    is_locked: bool,
}

impl Lock {
    pub fn open(folder: PathBuf) -> Self {
        let file = folder.join(FILE);
        let kept: Kept = fs::read(&file)
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default();
        let is_locked = kept.is_on;
        Lock {
            file,
            now: Mutex::new(Now {
                kept,
                is_locked,
                is_asking: false,
                turn: 0,
            }),
        }
    }

    fn now(&self) -> MutexGuard<'_, Now> {
        self.now.lock().unwrap_or_else(|broken| broken.into_inner())
    }

    pub fn is_locked(&self) -> bool {
        self.now().is_locked
    }

    fn status(&self) -> Status {
        let now = self.now();
        Status {
            is_on: now.kept.is_on,
            is_locked: now.is_locked,
        }
    }

    fn keep(&self, change: impl FnOnce(&mut Kept)) -> Said<()> {
        let mut now = self.now();
        let mut next = now.kept.clone();
        change(&mut next);
        write_whole(&self.file, &serde_json::to_vec(&next).map_err(say)?)?;
        now.kept = next;
        Ok(())
    }

    /// Locks it, if the player wants that. False when there is nothing to do.
    fn close(&self) -> bool {
        let mut now = self.now();
        now.turn += 1;
        now.is_asking = false;
        now.is_locked = now.kept.is_on;
        now.is_locked
    }

    /// The number of this question, or `None` when it is open or was asked already.
    fn begin(&self) -> Option<u32> {
        let mut now = self.now();
        if !now.is_locked || now.is_asking {
            return None;
        }
        now.is_asking = true;
        Some(now.turn)
    }

    /// Whether that answer opens it.
    fn end(&self, turn: u32, answer: Answer) -> bool {
        let mut now = self.now();
        if now.turn != turn {
            return false;
        }
        now.is_asking = false;
        if matches!(answer, Answer::Yes | Answer::NoPasscode) {
            now.is_locked = false;
        }
        !now.is_locked
    }
}

/// The background of the theme, for the moment before a page is drawn. It is white otherwise.
pub fn backdrop(app: &AppHandle) -> Color {
    let lock = app.state::<Lock>();
    let kept = lock.now().kept.look.get("background").cloned();
    kept.filter(|color| is_color(color))
        .and_then(|color| color.parse().ok())
        .unwrap_or(Color(0xcb, 0xc2, 0xa9, 0xff))
}

fn tell(app: &AppHandle) {
    let _ = app.emit("lock", app.state::<Lock>().status());
}

/// Puts the cover in place. Never call it from an event of the window, because Windows would wait for itself.
fn make_cover(app: &AppHandle) -> Said<()> {
    if app.get_webview(COVER).is_some() {
        return Ok(());
    }
    let window = app
        .get_window(crate::WINDOW)
        .ok_or("The window is closed.")?;
    let asking = app.clone();
    let address = format!("{SCHEME}://localhost/").parse().map_err(say)?;
    let page = WebviewBuilder::new(COVER, WebviewUrl::CustomProtocol(address))
        .use_https_scheme(true)
        .background_color(backdrop(app))
        .auto_resize()
        .on_navigation(move |url| {
            if url.path() == "/unlock" {
                ask_to_open(&asking);
            }
            url.path() == "/"
        });
    let size = window.inner_size().map_err(say)?;
    let cover = window
        .add_child(page, LogicalPosition::new(0, 0), size)
        .map_err(say)?;
    if !app.state::<Lock>().is_locked() {
        cover.hide().map_err(say)?;
    }
    Ok(())
}

/// Shows either the cover or the journal, never both.
fn show_right_page(app: &AppHandle) {
    let is_locked = app.state::<Lock>().is_locked();
    let cover = app.get_webview(COVER);
    let journal = app.get_webview(crate::WINDOW);
    let (front, back) = if is_locked {
        (cover, journal)
    } else {
        (journal, cover)
    };
    if let Some(page) = back {
        let _ = page.hide();
    }
    crate::guides::cover(app, is_locked);
    if let Some(page) = front {
        let _ = page.show();
        let _ = page.set_focus();
    }
}

/// For the start of the app, before its window is shown. `then` shows it.
pub fn start(app: &AppHandle, then: impl FnOnce(&AppHandle) + Send + 'static) {
    if !app.state::<Lock>().is_locked() {
        return then(app);
    }
    let app = app.clone();
    std::thread::spawn(move || {
        if let Err(error) = make_cover(&app) {
            eprintln!("The cover of the lock: {error}");
        }
        // Without a cover the journal stays out of sight all the same.
        show_right_page(&app);
        then(&app);
    });
}

/// The window was closed.
pub fn close(app: &AppHandle) {
    if app.state::<Lock>().close() {
        show_right_page(app);
        tell(app);
    }
}

/// Asks Windows, and opens the journal when it says yes. The window calls it each time it comes back.
pub fn ask_to_open(app: &AppHandle) {
    let Some(turn) = app.state::<Lock>().begin() else {
        return;
    };
    let app = app.clone();
    std::thread::spawn(move || {
        // `try-app.mjs` looks at the cover this way. It can only keep the app shut.
        let answer = match std::env::var_os("PRESS_PAUSE_STAYS_LOCKED") {
            Some(_) => Answer::No,
            None => ask(&app, "Open your journal"),
        };
        let lock = app.state::<Lock>();
        if !lock.end(turn, answer) {
            return;
        }
        if answer == Answer::NoPasscode {
            let _ = lock.keep(|kept| kept.is_on = false);
        }
        show_right_page(&app);
        tell(&app);
    });
}

#[tauri::command(async)]
pub fn lock_status(lock: State<Lock>) -> Status {
    lock.status()
}

/// Whether Windows has something to ask for.
#[tauri::command(async)]
pub fn lock_can_ask() -> bool {
    can_ask()
}

/// Asks first, both ways, so it is known to work and only the owner can turn it off.
#[tauri::command(async)]
pub fn lock_set(app: AppHandle, lock: State<Lock>, is_on: bool, reason: &str) -> Said<Answer> {
    let answer = ask(&app, reason);
    if answer == Answer::Yes {
        if is_on {
            make_cover(&app)?;
        }
        lock.keep(|kept| kept.is_on = is_on)?;
        tell(&app);
    }
    Ok(answer)
}

#[tauri::command(async)]
pub fn lock_dress(app: AppHandle, lock: State<Lock>, look: HashMap<String, String>) -> Said<()> {
    if lock.now().kept.look == look {
        return Ok(());
    }
    lock.keep(|kept| kept.look = look)?;
    if let Some(cover) = app.get_webview(COVER) {
        cover.eval("location.reload()").map_err(say)?;
    }
    Ok(())
}

const PAGE: &str = include_str!("lock.html");
/// Beige, for a cover that was never dressed.
const LOOK: [(&str, &str); 6] = [
    ("background", "#cbc2a9"),
    ("text", "#1d1b16"),
    ("mark", "#1d1b16"),
    ("button", "#f4efe2"),
    ("onButton", "#1d1b16"),
    ("line", "#1d1b16"),
];

/// Nothing but a color may get into the page.
fn is_color(text: &str) -> bool {
    text.strip_prefix('#').is_some_and(|digits| {
        matches!(digits.len(), 3 | 6 | 8) && digits.bytes().all(|digit| digit.is_ascii_hexdigit())
    })
}

fn page(look: &HashMap<String, String>) -> String {
    LOOK.iter().fold(PAGE.to_string(), |page, (name, usual)| {
        let color = look.get(*name).filter(|color| is_color(color));
        page.replace(&format!("{{{name}}}"), color.map_or(usual, |color| color))
    })
}

/// What the cover gets when it loads: itself, and the font of the app's titles.
pub fn serve(app: &AppHandle, path: &str) -> http::Response<Vec<u8>> {
    let (kind, body) = match path {
        "/font" => {
            let fonts = app.asset_resolver();
            let name = fonts
                .iter()
                .map(|(name, _)| name.to_string())
                .find(|name| name.contains("DepartureMono"));
            let font = name.and_then(|name| fonts.get(name));
            ("font/otf", font.map(|font| font.bytes).unwrap_or_default())
        }
        _ => {
            let page = page(&app.state::<Lock>().now().kept.look);
            ("text/html", page.into_bytes())
        }
    };
    http::Response::builder()
        .header("Content-Type", kind)
        .header("Cache-Control", "no-store")
        .body(body)
        .unwrap_or_default()
}

pub fn new(journals: &Journals) -> Lock {
    Lock::open(journals.folder().into())
}

#[cfg(windows)]
fn can_ask() -> bool {
    use windows::Security::Credentials::UI::{
        UserConsentVerifier, UserConsentVerifierAvailability,
    };
    let found = UserConsentVerifier::CheckAvailabilityAsync().and_then(|asked| asked.join());
    matches!(
        found,
        Ok(UserConsentVerifierAvailability::Available
            | UserConsentVerifierAvailability::DeviceBusy)
    )
}

/// The window of Windows Hello, over ours. It takes a face, a finger or the PIN.
#[cfg(windows)]
fn ask(app: &AppHandle, reason: &str) -> Answer {
    use windows::Security::Credentials::UI::{UserConsentVerificationResult, UserConsentVerifier};
    use windows::Win32::System::WinRT::IUserConsentVerifierInterop;
    use windows::core::{HSTRING, factory};
    use windows_future::IAsyncOperation;

    let asked = (|| {
        let window = app.get_window(crate::WINDOW).and_then(|w| w.hwnd().ok());
        let window = window.ok_or(windows::core::Error::empty())?;
        let hello = factory::<UserConsentVerifier, IUserConsentVerifierInterop>()?;
        let asking: IAsyncOperation<UserConsentVerificationResult> =
            unsafe { hello.RequestVerificationForWindowAsync(window, &HSTRING::from(reason))? };
        asking.join()
    })();
    match asked {
        Ok(UserConsentVerificationResult::Verified) => Answer::Yes,
        Ok(UserConsentVerificationResult::Canceled) => Answer::No,
        Ok(
            UserConsentVerificationResult::NotConfiguredForUser
            | UserConsentVerificationResult::DeviceNotPresent
            | UserConsentVerificationResult::DisabledByPolicy,
        ) => Answer::NoPasscode,
        Ok(_) => Answer::Failed,
        Err(error) => {
            // Only the number, for when someone reports it.
            eprintln!("Windows Hello said {}", error.code());
            Answer::Failed
        }
    }
}

#[cfg(not(windows))]
fn can_ask() -> bool {
    false
}

#[cfg(not(windows))]
fn ask(_app: &AppHandle, _reason: &str) -> Answer {
    Answer::NoPasscode
}

#[cfg(test)]
mod tests {
    use super::*;

    fn lock(name: &str) -> Lock {
        let folder = std::env::temp_dir().join(format!("lock-{name}-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        let _ = fs::remove_file(folder.join(FILE));
        Lock::open(folder)
    }

    #[test]
    fn is_off_until_it_is_turned_on_and_locked_at_the_next_start() {
        let lock = lock("start");
        assert!(!lock.is_locked() && !lock.close());
        lock.keep(|kept| kept.is_on = true).unwrap();
        assert!(!lock.is_locked());
        let again = Lock::open(lock.file.parent().unwrap().into());
        assert!(again.is_locked());
    }

    #[test]
    fn only_the_answer_to_the_last_question_opens_it() {
        let lock = lock("answers");
        lock.keep(|kept| kept.is_on = true).unwrap();
        assert!(lock.close());
        let first = lock.begin().unwrap();
        assert!(lock.begin().is_none(), "one question at a time");
        // The window was closed meanwhile.
        assert!(lock.close());
        assert!(!lock.end(first, Answer::Yes) && lock.is_locked());
        let second = lock.begin().unwrap();
        assert!(!lock.end(second, Answer::No) && lock.is_locked());
        let third = lock.begin().unwrap();
        assert!(!lock.end(third, Answer::Failed) && lock.is_locked());
        let fourth = lock.begin().unwrap();
        assert!(lock.end(fourth, Answer::Yes) && !lock.is_locked());
        assert!(lock.begin().is_none(), "nothing to ask once it is open");
    }

    #[test]
    fn takes_only_colors_into_its_page() {
        let look = HashMap::from([
            ("background".to_string(), "#123abc".to_string()),
            ("text".to_string(), "red;}</style><script>".to_string()),
        ]);
        let page = page(&look);
        assert!(page.contains("background: #123abc") && !page.contains("red;"));
        for (name, _) in LOOK {
            assert!(!page.contains(&format!("{{{name}}}")), "{name}");
        }
    }
}
