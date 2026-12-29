//! One folder of the player's own, such as a vault of Obsidian. It answers the same questions as
//! `modules/vault-folder` does on the iPhone, so `src/storage/vault.ts` can't tell them apart.

use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};
use std::time::UNIX_EPOCH;

use serde::Serialize;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

use crate::files::{bytes_of, header, write_whole};
use crate::journal::{Journals, remove, say};

type Said<T> = Result<T, String>;

/// Which folder it is belongs to this PC and not to the journal, because its path often has a person's name in it.
const PLACE: &str = "obsidian-folder.txt";

#[derive(Default)]
pub struct Vault {
    /// The app's folder in the vault, once it is open.
    root: Mutex<Option<PathBuf>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Opened {
    is_open: bool,
    name: Option<String>,
    is_vault: bool,
}

#[derive(Serialize)]
pub struct Found {
    path: String,
    size: u64,
    modified: u64,
}

#[derive(Serialize)]
pub struct Listed {
    files: Vec<Found>,
    /// Files that only iCloud has, on the iPhone. A PC fetches those by itself when they are read.
    waiting: Vec<String>,
}

impl Vault {
    fn lock(&self) -> MutexGuard<'_, Option<PathBuf>> {
        self.root
            .lock()
            .unwrap_or_else(|broken| broken.into_inner())
    }

    fn root(&self) -> Said<PathBuf> {
        self.lock().clone().ok_or("The folder isn't open.".into())
    }

    /// Never outside of the folder, whatever a name in it says.
    fn at(&self, path: &str) -> Said<PathBuf> {
        let is_plain = |part: &str| {
            !matches!(part, "" | "." | "..") && !part.contains(['\\', ':']) && !part.contains('\0')
        };
        if !path.split('/').all(is_plain) {
            return Err("This file isn't in the folder.".into());
        }
        Ok(path
            .split('/')
            .fold(self.root()?, |folder, part| folder.join(part)))
    }
}

fn is_hidden(name: &str) -> bool {
    name.starts_with('.')
}

/// Every file in the folder. Links are left alone, because they can lead out of it or around in a circle.
fn walk(folder: &Path, inside: &str, files: &mut Vec<Found>) -> std::io::Result<()> {
    for file in fs::read_dir(folder)? {
        let file = file?;
        let Ok(name) = file.file_name().into_string() else {
            continue;
        };
        let kind = file.file_type()?;
        if is_hidden(&name) || kind.is_symlink() {
            continue;
        }
        let path = if inside.is_empty() {
            name
        } else {
            format!("{inside}/{name}")
        };
        if kind.is_dir() {
            walk(&file.path(), &path, files)?;
            continue;
        }
        let about = file.metadata()?;
        let modified = about
            .modified()
            .ok()
            .and_then(|time| time.duration_since(UNIX_EPOCH).ok());
        files.push(Found {
            path,
            size: about.len(),
            modified: modified.map_or(0, |time| time.as_millis() as u64),
        });
    }
    Ok(())
}

fn or_none<T>(result: std::io::Result<T>) -> Said<Option<T>> {
    match result {
        Ok(found) => Ok(Some(found)),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
        Err(error) => Err(say(error)),
    }
}

#[tauri::command(async)]
pub fn vault_pick(
    app: AppHandle,
    journals: State<Journals>,
    vault: State<Vault>,
) -> Said<&'static str> {
    let Some(picked) = app.dialog().file().blocking_pick_folder() else {
        return Ok("cancelled");
    };
    let picked = picked.into_path().map_err(say)?;
    let Some(path) = picked.to_str() else {
        return Ok("blocked");
    };
    write_whole(&journals.folder().join(PLACE), path.as_bytes())?;
    *vault.lock() = None;
    Ok("picked")
}

/// Opens the folder from last time. `name` is the folder in it that belongs to this app. Nothing when none
/// was picked, and `is_open` is false when it can't be reached.
#[tauri::command(async)]
pub fn vault_open(
    journals: State<Journals>,
    vault: State<Vault>,
    name: &str,
    record_file: &str,
) -> Said<Option<Opened>> {
    let Some(path) = or_none(fs::read_to_string(journals.folder().join(PLACE)))? else {
        return Ok(None);
    };
    let picked = PathBuf::from(path);
    *vault.lock() = None;
    let Ok(inside) = fs::read_dir(&picked) else {
        return Ok(Some(Opened {
            is_open: false,
            name: None,
            is_vault: false,
        }));
    };
    let inside: Vec<_> = inside
        .filter_map(|file| file.ok()?.file_name().into_string().ok())
        .collect();
    let has = |wanted: &str| inside.iter().any(|one| one == wanted);
    // Picking the app's own folder means the same as picking the vault around it.
    let is_ours = has(record_file);
    let is_vault = is_ours || has(".obsidian");
    *vault.lock() = Some(if is_ours {
        picked.clone()
    } else {
        picked.join(name)
    });
    let name = picked
        .file_name()
        .unwrap_or(picked.as_os_str())
        .to_string_lossy()
        .into_owned();
    Ok(Some(Opened {
        is_open: true,
        name: Some(name),
        is_vault,
    }))
}

#[tauri::command(async)]
pub fn vault_forget(journals: State<Journals>, vault: State<Vault>) -> Said<()> {
    *vault.lock() = None;
    remove(&journals.folder().join(PLACE))
}

#[tauri::command(async)]
pub fn vault_list(vault: State<Vault>) -> Said<Listed> {
    let root = vault.root()?;
    let mut files = Vec::new();
    // A folder that isn't there yet has nothing in it. One that can't be read is a problem.
    if root.try_exists().map_err(say)? {
        walk(&root, "", &mut files).map_err(say)?;
    }
    Ok(Listed {
        files,
        waiting: Vec::new(),
    })
}

/// What isn't text gets a sign in it that says so.
#[tauri::command(async)]
pub fn vault_read(vault: State<Vault>, path: &str) -> Said<Option<String>> {
    let bytes = or_none(fs::read(vault.at(path)?))?;
    Ok(bytes.map(|bytes| String::from_utf8_lossy(&bytes).into_owned()))
}

#[tauri::command(async)]
pub fn vault_size(vault: State<Vault>, path: &str) -> Said<Option<u64>> {
    Ok(or_none(fs::metadata(vault.at(path)?))?.map(|about| about.len()))
}

#[tauri::command(async)]
pub fn vault_write(vault: State<Vault>, request: tauri::ipc::Request) -> Said<()> {
    let file = vault.at(&header(&request, "name")?)?;
    fs::create_dir_all(file.parent().ok_or("That isn't a file.")?).map_err(say)?;
    write_whole(&file, bytes_of(&request)?)
}

/// Takes a file away, and the folders that are empty without it.
#[tauri::command(async)]
pub fn vault_remove(vault: State<Vault>, path: &str) -> Said<()> {
    let root = vault.root()?;
    let file = vault.at(path)?;
    remove(&file)?;
    let mut above = file.parent();
    while let Some(folder) = above.filter(|folder| *folder != root && folder.starts_with(&root)) {
        // Fails as soon as something is left in it, which is the point.
        if fs::remove_dir(folder).is_err() {
            break;
        }
        above = folder.parent();
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn never_leaves_the_folder() {
        let vault = Vault {
            root: Mutex::new(Some(PathBuf::from("/vault/Press Pause"))),
        };
        assert_eq!(
            vault.at("Ōkami/Notes.md"),
            Ok(PathBuf::from("/vault/Press Pause/Ōkami/Notes.md"))
        );
        for path in [
            "",
            "../a.md",
            "a/../../b.md",
            "/etc/passwd",
            "a//b",
            "C:/x",
            "a\\..\\b",
            "./a",
        ] {
            assert!(vault.at(path).is_err(), "{path}");
        }
        assert!(Vault::default().at("a.md").is_err());
    }
}
