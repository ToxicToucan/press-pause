//! Runs the watch once a second and tells the journal about it. The journal is what counts the time.

use std::fs;
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};

#[cfg(windows)]
use play_watch::windows::{Settings, Watch};

/// Only Windows is watched. Elsewhere the app still builds, for whoever works on it there.
#[cfg(not(windows))]
type Settings = serde_json::Value;

/// The game that was being timed, and when it was last seen. Without it a power cut would leave the timer
/// on until the app opens again.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LeftOver {
    journal_id: String,
    at: i64,
}

pub struct Shared {
    folder: PathBuf,
    settings: Mutex<Settings>,
    left_over: Mutex<Option<LeftOver>>,
    /// What the player pressed last, until the watch has done it.
    wish: Mutex<Option<bool>>,
}

const SETTINGS: &str = "games-on-this-pc.json";
const LAST_SEEN: &str = "last-seen.json";

fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |time| time.as_millis() as i64)
}

/// A panic while it was held changes nothing about what is inside.
fn lock<T>(what: &Mutex<T>) -> MutexGuard<'_, T> {
    what.lock().unwrap_or_else(|broken| broken.into_inner())
}

impl Shared {
    pub fn open(folder: PathBuf) -> Self {
        let read = |name: &str| fs::read_to_string(folder.join(name)).unwrap_or_default();
        Shared {
            settings: Mutex::new(serde_json::from_str(&read(SETTINGS)).unwrap_or_default()),
            left_over: Mutex::new(serde_json::from_str(&read(LAST_SEEN)).ok()),
            wish: Mutex::new(None),
            folder,
        }
    }

    /// The old file stays until the new one is whole.
    fn write(&self, name: &str, what: &impl Serialize) -> std::io::Result<()> {
        let new = self.folder.join(format!("{name}.new"));
        fs::write(&new, serde_json::to_vec_pretty(what)?)?;
        fs::rename(new, self.folder.join(name))
    }
}

#[tauri::command]
pub fn play_settings(shared: State<Shared>) -> Settings {
    lock(&shared.settings).clone()
}

#[tauri::command]
pub fn save_play_settings(shared: State<Shared>, settings: Settings) -> Result<(), String> {
    shared
        .write(SETTINGS, &settings)
        .map_err(|error| error.to_string())?;
    *lock(&shared.settings) = settings;
    Ok(())
}

/// Answers when it was held, so the journal can tell older news from newer.
#[tauri::command]
pub fn hold(shared: State<Shared>, is_held: bool) -> i64 {
    let mut wish = lock(&shared.wish);
    *wish = Some(is_held);
    now()
}

#[tauri::command]
pub fn left_over(shared: State<Shared>) -> Option<LeftOver> {
    lock(&shared.left_over).take()
}

#[cfg(not(windows))]
pub fn start(_app: AppHandle) {}

#[cfg(windows)]
pub fn start(app: AppHandle) {
    use std::thread;
    use std::time::Duration;

    use play_watch::rules::Phase;
    use tauri::{Emitter, Manager};

    const SAVE_EVERY: u32 = 5;

    let run = move || {
        let shared = app.state::<Shared>();
        let mut watch = Watch::new();
        let mut seconds = 0u32;
        let mut is_noted = shared.folder.join(LAST_SEEN).exists();
        loop {
            thread::sleep(Duration::from_secs(1));
            seconds = seconds.wrapping_add(1);
            let settings = lock(&shared.settings).clone();
            // The time comes first. So news from before a press is always older than the press, and the
            // journal leaves it out.
            let at = now();
            if let Some(is_held) = lock(&shared.wish).take() {
                watch.hold(at, is_held);
            }
            let status = watch.look(at, &settings);
            let timed = match (&status.game, status.phase) {
                (Some(game), Some(Phase::Playing { .. })) => game.journal_id.clone(),
                _ => None,
            };
            match timed {
                Some(journal_id) if !is_noted || seconds % SAVE_EVERY == 0 => {
                    is_noted = shared
                        .write(
                            LAST_SEEN,
                            &LeftOver {
                                journal_id,
                                at: status.at,
                            },
                        )
                        .is_ok();
                }
                None if is_noted => {
                    is_noted = fs::remove_file(shared.folder.join(LAST_SEEN)).is_err()
                }
                _ => {}
            }
            let _ = app.emit("play", status);
        }
    };
    thread::Builder::new()
        .name("timer".into())
        .spawn(run)
        .expect("a thread for the timer");
}
