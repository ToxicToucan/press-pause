//! Files beside the journal: the copy from before a restore, and what the player saves or gets from the web.
//! `src/state/desktop-files.ts` is the other end.

use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

use sha2::{Digest, Sha256};
use tauri::http::Uri;
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

use crate::journal::{Journals, plain, remove, say};

type Said<T> = Result<T, String>;

const KEPT: &str = "before-restore.json";
const STAGED: &str = "before-restore.";

/// Writes the whole file under another name first. A full disk or a power cut then leaves the old one.
pub fn write_whole(file: &Path, bytes: &[u8]) -> Said<()> {
    let mut name = file.file_name().ok_or("That isn't a file.")?.to_os_string();
    name.push(".new");
    let new = file.with_file_name(name);
    let written = (|| {
        let mut open = File::create(&new)?;
        open.write_all(bytes)?;
        open.sync_all()?;
        fs::rename(&new, file)
    })();
    if written.is_err() {
        let _ = fs::remove_file(&new);
    }
    written.map_err(say)
}

pub fn bytes_of<'a>(request: &'a Request<'a>) -> Said<&'a [u8]> {
    match request.body() {
        InvokeBody::Raw(bytes) => Ok(bytes),
        InvokeBody::Json(_) => Err("The file came in the wrong shape.".into()),
    }
}

/// A header can only hold plain letters, so the page sends `%C5%8D` for ō.
pub fn header(request: &Request, name: &str) -> Said<String> {
    let text = request
        .headers()
        .get(name)
        .and_then(|value| value.to_str().ok())
        .ok_or("The file has no name.")?;
    let mut bytes = Vec::new();
    let mut rest = text.bytes();
    while let Some(byte) = rest.next() {
        if byte != b'%' {
            bytes.push(byte);
            continue;
        }
        let digits = [rest.next().unwrap_or(0), rest.next().unwrap_or(0)];
        let digits = std::str::from_utf8(&digits).map_err(say)?;
        bytes.push(u8::from_str_radix(digits, 16).map_err(say)?);
    }
    String::from_utf8(bytes).map_err(say)
}

/// The names the copies from before a restore can have, and no others.
fn staged_name(name: &str) -> Said<&str> {
    let name = plain(name)?;
    if name == KEPT || !name.starts_with(STAGED) || !name.ends_with(".json") {
        return Err(format!("Not a copy from before a restore: {name}"));
    }
    Ok(name)
}

#[tauri::command(async)]
pub fn safety_stage(journals: State<Journals>, request: Request) -> Said<()> {
    let bytes = bytes_of(&request)?;
    let name = header(&request, "name")?;
    let file = journals.folder().join(staged_name(&name)?);
    write_whole(&file, bytes)?;
    // What the disk gives back is what counts.
    if Sha256::digest(fs::read(&file).map_err(say)?) != Sha256::digest(bytes) {
        remove(&file)?;
        return Err("The copy was cut short.".into());
    }
    Ok(())
}

/// All copies from before a restore, the finished one too.
#[tauri::command(async)]
pub fn safety_list(journals: State<Journals>) -> Said<Vec<String>> {
    let names = fs::read_dir(journals.folder()).map_err(say)?;
    let names = names.filter_map(|file| file.ok()?.file_name().into_string().ok());
    Ok(names
        .filter(|name| name == KEPT || staged_name(name).is_ok())
        .collect())
}

#[tauri::command(async)]
pub fn safety_promote(journals: State<Journals>, name: &str) -> Said<()> {
    let folder = journals.folder();
    fs::rename(folder.join(staged_name(name)?), folder.join(KEPT)).map_err(say)
}

#[tauri::command(async)]
pub fn safety_drop(journals: State<Journals>, name: &str) -> Said<()> {
    let name = if name == KEPT {
        name
    } else {
        staged_name(name)?
    };
    remove(&journals.folder().join(name))
}

#[tauri::command(async)]
pub fn safety_read(journals: State<Journals>) -> Said<Response> {
    fs::read(journals.folder().join(KEPT))
        .map(Response::new)
        .map_err(say)
}

/// Asks where the file should go and saves it there. False when the player closes the window.
#[tauri::command(async)]
pub fn save_file(app: AppHandle, request: Request) -> Said<bool> {
    let bytes = bytes_of(&request)?;
    let name = header(&request, "name")?;
    let kind = Path::new(&name)
        .extension()
        .and_then(|end| end.to_str())
        .unwrap_or_default()
        .to_owned();
    let mut window = app.dialog().file().set_file_name(&name);
    if !kind.is_empty() {
        window = window.add_filter(kind.to_uppercase(), &[&kind]);
    }
    let Some(place) = window.blocking_save_file() else {
        return Ok(false);
    };
    let place: PathBuf = place.into_path().map_err(say)?;
    write_whole(&place, bytes)?;
    Ok(true)
}

/// The only places the app asks for something: the lookup server and the pictures it points to.
const PLACES: [&str; 2] = [
    "press-pause-lookup.presspausejournal.workers.dev",
    "images.igdb.com",
];
const LARGEST: u64 = 12 * 1024 * 1024;

fn is_known(address: &str) -> bool {
    address.parse::<Uri>().is_ok_and(|uri| {
        uri.scheme_str() == Some("https")
            && uri
                .authority()
                .is_some_and(|place| PLACES.contains(&place.as_str()))
    })
}

/// The web view may not read an answer from another site, so the app asks instead, as the iPhone does.
#[tauri::command(async)]
pub fn look_up(address: &str) -> Said<Response> {
    if !is_known(address) {
        return Err("The app doesn't ask there.".into());
    }
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(12)))
        // An answer that sends us on could lead anywhere.
        .max_redirects(0)
        .http_status_as_error(false)
        .user_agent("")
        .build()
        .into();
    let mut answer = agent.get(address).call().map_err(say)?;
    if !answer.status().is_success() {
        // `web-answer.web.ts` waits and asks again when the number says that the server is busy.
        return Err(answer.status().as_u16().to_string());
    }
    let mut bytes = Vec::new();
    answer
        .body_mut()
        .as_reader()
        .take(LARGEST)
        .read_to_end(&mut bytes)
        .map_err(say)?;
    Ok(Response::new(bytes))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_asks_the_places_it_knows() {
        assert!(is_known(
            "https://press-pause-lookup.presspausejournal.workers.dev/v1/games?q=okami"
        ));
        assert!(is_known(
            "https://images.igdb.com/igdb/image/upload/t_720p/co1.jpg"
        ));
        for address in [
            "http://images.igdb.com/a.jpg",
            "https://images.igdb.com.example.org/a.jpg",
            "https://images.igdb.com@example.org/a.jpg",
            "https://example.org/images.igdb.com",
            "file:///etc/passwd",
        ] {
            assert!(!is_known(address), "{address}");
        }
    }

    #[test]
    fn only_touches_its_own_copies() {
        assert!(staged_name("before-restore.1a-2b.json").is_ok());
        for name in [
            "journal.db",
            KEPT,
            "before-restore.x",
            "before-restore./../a.json",
        ] {
            assert!(staged_name(name).is_err(), "{name}");
        }
    }

    #[test]
    fn replaces_a_file_as_a_whole() {
        let file =
            std::env::temp_dir().join(format!("press-pause-whole-{}.json", std::process::id()));
        write_whole(&file, b"one").unwrap();
        write_whole(&file, b"two").unwrap();
        assert_eq!(fs::read(&file).unwrap(), b"two");
        assert!(!file.with_extension("json.new").exists());
        fs::remove_file(file).unwrap();
    }
}
