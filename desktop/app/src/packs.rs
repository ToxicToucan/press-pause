//! What the player downloads for the app: voices for Listen, and what types up speech. Each is a folder of
//! files beside the journal. `src/state/pc-packs.ts` is the other end, and knows the address, the size and
//! the SHA-256 of every file.

use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::Mutex;
use std::sync::atomic::{AtomicU32, Ordering};
use std::time::Duration;

use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter, State};

use crate::journal::{Journals, plain, remove, say};

type Said<T> = Result<T, String>;

/// The only place they come from. It sends each request on to its own store, and the SHA-256 shows that
/// what comes from there is the right file.
const SOURCE: &str = "https://huggingface.co/";
/// How often the page hears how far it is.
const STEP: u64 = 500_000;

#[derive(serde::Deserialize)]
pub struct PackFile {
    /// Where it goes in the folder of the pack.
    path: String,
    url: String,
    bytes: u64,
    sha256: String,
}

#[derive(Clone, serde::Serialize)]
struct Progress<'a> {
    name: &'a str,
    bytes: u64,
}

/// The download that counts for each pack. Another number means that it was stopped or started anew.
#[derive(Default)]
pub struct Downloads {
    current: Mutex<HashMap<String, u32>>,
    next: AtomicU32,
}

impl Downloads {
    fn start(&self, name: &str) -> Said<u32> {
        let mine = self.next.fetch_add(1, Ordering::Relaxed);
        self.current.lock().map_err(say)?.insert(name.into(), mine);
        Ok(mine)
    }
    fn is_wanted(&self, name: &str, mine: u32) -> bool {
        self.current
            .lock()
            .is_ok_and(|current| current.get(name) == Some(&mine))
    }
    fn stop(&self, name: &str) {
        if let Ok(mut current) = self.current.lock() {
            current.remove(name);
        }
    }
}

fn packs(journals: &Journals) -> PathBuf {
    journals.folder().join("downloads")
}

pub fn folder_of(journals: &Journals, name: &str) -> Said<PathBuf> {
    Ok(packs(journals).join(plain(name)?))
}

fn place_of(journals: &Journals, name: &str, file: &PackFile) -> Said<PathBuf> {
    let mut place = folder_of(journals, name)?;
    for part in file.path.split('/') {
        place.push(plain(part)?);
    }
    Ok(place)
}

fn is_there(journals: &Journals, name: &str, file: &PackFile) -> Said<bool> {
    let found = fs::metadata(place_of(journals, name, file)?);
    Ok(found.is_ok_and(|found| found.len() == file.bytes))
}

/// Whether all of its files are there.
#[tauri::command(async)]
pub fn pack_has(journals: State<Journals>, name: &str, files: Vec<PackFile>) -> Said<bool> {
    for file in &files {
        if !is_there(&journals, name, file)? {
            return Ok(false);
        }
    }
    Ok(true)
}

/// Gets what is missing. False when it was stopped on the way.
#[tauri::command(async)]
pub fn pack_fetch(
    app: AppHandle,
    journals: State<Journals>,
    downloads: State<Downloads>,
    name: &str,
    files: Vec<PackFile>,
) -> Said<bool> {
    let mine = downloads.start(name)?;
    let is_wanted = || downloads.is_wanted(name, mine);
    let mut done = 0;
    for file in &files {
        // What arrived before the connection broke is kept.
        if !is_there(&journals, name, file)? {
            let place = place_of(&journals, name, file)?;
            fs::create_dir_all(place.parent().ok_or("That isn't a file.")?).map_err(say)?;
            // Under another name until it is known to be whole.
            let part = packs(&journals).join(format!("{name}-{mine}.part"));
            let tell = |bytes| {
                let bytes = done + bytes;
                let _ = app.emit("pack", Progress { name, bytes });
            };
            let mut fetched = fetch(file, &part, &is_wanted, tell);
            for wait in [1, 4] {
                if fetched.is_ok() || !is_wanted() {
                    break;
                }
                // A connection often breaks for a moment only.
                std::thread::sleep(Duration::from_secs(wait));
                fetched = fetch(file, &part, &is_wanted, tell);
            }
            match fetched {
                Ok(true) => fs::rename(&part, &place).map_err(say)?,
                other => {
                    remove(&part)?;
                    return other;
                }
            }
        }
        done += file.bytes;
        let _ = app.emit("pack", Progress { name, bytes: done });
    }
    Ok(is_wanted())
}

fn fetch(
    file: &PackFile,
    part: &PathBuf,
    is_wanted: &impl Fn() -> bool,
    tell: impl Fn(u64),
) -> Said<bool> {
    if !file.url.starts_with(SOURCE) {
        return Err("The app doesn't download from there.".into());
    }
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_connect(Some(Duration::from_secs(20)))
        .timeout_recv_response(Some(Duration::from_secs(30)))
        .https_only(true)
        .user_agent("")
        .build()
        .into();
    let mut answer = agent.get(&file.url).call().map_err(say)?;
    // One byte more than it should have shows that it is another file.
    let mut arriving = answer.body_mut().as_reader().take(file.bytes + 1);
    let mut out = File::create(part).map_err(say)?;
    let mut digest = Sha256::new();
    let mut buffer = vec![0; 64 * 1024];
    let (mut bytes, mut told) = (0, 0);
    loop {
        if !is_wanted() {
            return Ok(false);
        }
        let count = arriving.read(&mut buffer).map_err(say)?;
        if count == 0 {
            break;
        }
        digest.update(&buffer[..count]);
        out.write_all(&buffer[..count]).map_err(say)?;
        bytes += count as u64;
        if bytes - told >= STEP {
            told = bytes;
            tell(bytes);
        }
    }
    out.sync_all().map_err(say)?;
    let found: String = digest
        .finalize()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect();
    if found != file.sha256 {
        return Err("The file did not arrive whole.".into());
    }
    Ok(true)
}

#[tauri::command(async)]
pub fn pack_stop(downloads: State<Downloads>, name: &str) {
    downloads.stop(name);
}

fn drop_folder(place: PathBuf) -> Said<()> {
    match fs::remove_dir_all(place) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(say(error)),
        _ => Ok(()),
    }
}

#[tauri::command(async)]
pub fn pack_drop(
    journals: State<Journals>,
    downloads: State<Downloads>,
    voice: State<crate::voice::Voice>,
    hearing: State<crate::hearing::Hearing>,
    name: &str,
) -> Said<()> {
    downloads.stop(name);
    // Windows keeps a file that is open.
    voice.rest();
    hearing.rest();
    drop_folder(folder_of(&journals, name)?)
}

/// Frees the room of packs this version of the app doesn't have, and of downloads that were cut off.
#[tauri::command(async)]
pub fn pack_tidy(journals: State<Journals>, names: Vec<String>) -> Said<()> {
    let Ok(found) = fs::read_dir(packs(&journals)) else {
        return Ok(());
    };
    for entry in found.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        if entry.path().is_file() {
            remove(&entry.path())?;
        } else if !names.contains(&name) {
            drop_folder(entry.path())?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn file(path: &str, url: &str) -> PackFile {
        PackFile {
            path: path.into(),
            url: url.into(),
            bytes: 3,
            sha256: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad".into(),
        }
    }

    #[test]
    fn stays_in_its_own_folder() {
        let folder = std::env::temp_dir().join(format!("packs-{}", std::process::id()));
        let journals = Journals::new(folder.clone());
        let ask = |name: &str, path: &str| place_of(&journals, name, &file(path, ""));
        assert_eq!(
            ask("phonon-1", "voices/a.bin").unwrap(),
            folder.join("downloads/phonon-1/voices/a.bin")
        );
        for (name, path) in [
            ("..", "a"),
            ("a", "../a"),
            ("a", "/etc/a"),
            ("a", "b//c"),
            ("a", "C:\\a"),
        ] {
            assert!(ask(name, path).is_err(), "{name} {path}");
        }
        let place = ask("a", "b/c.bin").unwrap();
        fs::create_dir_all(place.parent().unwrap()).unwrap();
        fs::write(&place, "ab").unwrap();
        assert!(!is_there(&journals, "a", &file("b/c.bin", "")).unwrap());
        fs::write(&place, "abc").unwrap();
        assert!(is_there(&journals, "a", &file("b/c.bin", "")).unwrap());
        fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn only_downloads_from_the_place_it_knows() {
        let part = std::env::temp_dir().join("never.part");
        for url in [
            "http://huggingface.co/a",
            "https://huggingface.co.example.org/a",
            "https://example.org/a",
        ] {
            assert!(fetch(&file("a", url), &part, &|| true, |_| ()).is_err());
        }
        assert!(!part.exists());
    }

    #[test]
    fn a_new_download_ends_the_one_before() {
        let downloads = Downloads::default();
        let first = downloads.start("a").unwrap();
        assert!(downloads.is_wanted("a", first));
        let second = downloads.start("a").unwrap();
        assert!(!downloads.is_wanted("a", first));
        assert!(downloads.is_wanted("a", second));
        downloads.stop("a");
        assert!(!downloads.is_wanted("a", second));
    }
}
