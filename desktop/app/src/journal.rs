//! Keeps the journal in a real SQLite file. The page has all the SQL and all the rules, the same ones as on
//! the iPhone. This only opens files and runs what it is given. `src/storage/desktop-driver.ts` is the other end.

use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;

use rusqlite::types::{Value, ValueRef};
use rusqlite::{Connection, params_from_iter};
use serde_json::{Map, Number, Value as Json};
use tauri::State;

/// Another program, such as one that makes backups, may hold the file for a moment.
const PATIENCE: Duration = Duration::from_secs(5);
const COPIES: &str = "copies";

type Said<T> = Result<T, String>;

pub fn say(error: impl std::fmt::Display) -> String {
    error.to_string()
}

fn lock<T>(what: &Mutex<T>) -> MutexGuard<'_, T> {
    what.lock().unwrap_or_else(|broken| broken.into_inner())
}

/// The page never gives a path, only a name, so it can't reach another file of the player.
pub fn plain(name: &str) -> Said<&str> {
    let fits = |letter: char| letter.is_ascii_alphanumeric() || matches!(letter, '-' | '_' | '.');
    if name.is_empty() || name.starts_with('.') || !name.chars().all(fits) {
        return Err(format!("Not a name for a file: {name}"));
    }
    Ok(name)
}

pub struct Journals {
    folder: PathBuf,
    open: Mutex<HashMap<u32, Arc<Mutex<Connection>>>>,
    next: AtomicU32,
}

impl Journals {
    pub fn new(folder: PathBuf) -> Self {
        Journals {
            folder,
            open: Mutex::default(),
            next: AtomicU32::new(1),
        }
    }

    pub fn folder(&self) -> &Path {
        &self.folder
    }

    /// A page that is loaded again knows nothing of what the last one had open. What wasn't saved in full
    /// is taken back by SQLite, as after a power cut.
    pub fn close_all(&self) {
        lock(&self.open).clear();
    }

    /// Opens a database file and gives it a number, by which the page asks for it.
    fn open(&self, name: &str, in_copies: bool) -> Said<u32> {
        let folder = if in_copies {
            self.folder.join(COPIES)
        } else {
            self.folder.clone()
        };
        fs::create_dir_all(&folder).map_err(say)?;
        let connection = Connection::open(folder.join(plain(name)?)).map_err(say)?;
        connection.busy_timeout(PATIENCE).map_err(say)?;
        let id = self.next.fetch_add(1, Ordering::Relaxed);
        lock(&self.open).insert(id, Arc::new(Mutex::new(connection)));
        Ok(id)
    }

    /// Does something with an open database, or says that it isn't open.
    fn with<T>(&self, id: u32, work: impl FnOnce(&Connection) -> Said<T>) -> Said<T> {
        let connection = lock(&self.open)
            .get(&id)
            .cloned()
            .ok_or("This journal was closed.")?;
        let connection = lock(&connection);
        work(&connection)
    }
}

/// From what the page sends to what the database takes.
fn to_sql(value: Json) -> Said<Value> {
    Ok(match value {
        Json::Null => Value::Null,
        Json::Bool(is_on) => Value::Integer(is_on.into()),
        Json::Number(number) => match number.as_i64() {
            Some(whole) => Value::Integer(whole),
            None => Value::Real(number.as_f64().ok_or("Not a number for the journal.")?),
        },
        Json::String(text) => Value::Text(text),
        _ => return Err("The journal only takes text, numbers and nothing.".into()),
    })
}

/// And back.
fn to_json(value: ValueRef) -> Said<Json> {
    Ok(match value {
        ValueRef::Null => Json::Null,
        ValueRef::Integer(whole) => Json::from(whole),
        ValueRef::Real(number) => Number::from_f64(number).map_or(Json::Null, Json::Number),
        ValueRef::Text(text) => Json::String(String::from_utf8_lossy(text).into_owned()),
        ValueRef::Blob(_) => return Err("The journal has no use for raw bytes.".into()),
    })
}

/// Runs one statement to its end, and gives the rows if there are any.
fn rows(connection: &Connection, sql: &str, params: Vec<Json>) -> Said<Vec<Map<String, Json>>> {
    let params = params.into_iter().map(to_sql).collect::<Said<Vec<_>>>()?;
    let mut statement = connection.prepare_cached(sql).map_err(say)?;
    let names: Vec<String> = statement
        .column_names()
        .into_iter()
        .map(Into::into)
        .collect();
    let mut found = Vec::new();
    let mut rows = statement.query(params_from_iter(params)).map_err(say)?;
    while let Some(row) = rows.next().map_err(say)? {
        let mut one = Map::with_capacity(names.len());
        for (at, name) in names.iter().enumerate() {
            one.insert(name.clone(), to_json(row.get_ref(at).map_err(say)?)?);
        }
        found.push(one);
    }
    Ok(found)
}

// All of these are `async`, which here means: not on the thread that draws the window.

#[tauri::command(async)]
pub fn journal_open(journals: State<Journals>, name: &str, in_copies: bool) -> Said<u32> {
    journals.open(name, in_copies)
}

#[tauri::command(async)]
pub fn journal_exec(journals: State<Journals>, id: u32, sql: &str) -> Said<()> {
    journals.with(id, |connection| connection.execute_batch(sql).map_err(say))
}

#[tauri::command(async)]
pub fn journal_run(journals: State<Journals>, id: u32, sql: &str, params: Vec<Json>) -> Said<()> {
    journals.with(id, |connection| rows(connection, sql, params).map(drop))
}

#[tauri::command(async)]
pub fn journal_all(
    journals: State<Journals>,
    id: u32,
    sql: &str,
    params: Vec<Json>,
) -> Said<Vec<Map<String, Json>>> {
    journals.with(id, |connection| rows(connection, sql, params))
}

#[tauri::command(async)]
pub fn journal_close(journals: State<Journals>, id: u32) {
    lock(&journals.open).remove(&id);
}

/// Where the journal and its copies are. SQLite needs the whole path to look into a second file.
#[tauri::command(async)]
pub fn journal_folder(journals: State<Journals>) -> Said<String> {
    let folder = journals
        .folder
        .to_str()
        .ok_or("The folder of the journal has a name that can't be read.")?;
    Ok(folder.into())
}

/// Takes a copy away with what SQLite keeps beside it. Fine when it isn't there.
#[tauri::command(async)]
pub fn copy_remove(journals: State<Journals>, name: &str) -> Said<()> {
    let folder = journals.folder.join(COPIES);
    let name = plain(name)?;
    for end in ["", "-wal", "-shm", "-journal"] {
        remove(&folder.join(format!("{name}{end}")))?;
    }
    Ok(())
}

pub fn remove(file: &Path) -> Said<()> {
    match fs::remove_file(file) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(say(error)),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// A folder of its own, which goes when the test ends.
    struct Place(PathBuf);
    impl Drop for Place {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }
    fn place(name: &str) -> Place {
        let folder =
            std::env::temp_dir().join(format!("press-pause-{name}-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        Place(folder)
    }

    #[test]
    fn gives_back_what_was_saved() {
        let place = place("values");
        let journals = Journals::new(place.0.clone());
        let id = journals.open("journal.db", false).unwrap();
        journals
            .with(id, |db| {
                db.execute_batch("CREATE TABLE t (a TEXT, b INTEGER, c REAL, d TEXT)")
                    .map_err(say)?;
                let row = vec![
                    json!("Ōkami 🐺"),
                    json!(1798565352758i64),
                    json!(4.35),
                    Json::Null,
                ];
                rows(db, "INSERT INTO t VALUES (?, ?, ?, ?)", row)?;
                let found = rows(
                    db,
                    "SELECT * FROM t WHERE b = ?",
                    vec![json!(1798565352758i64)],
                )?;
                let wanted =
                    json!([{ "a": "Ōkami 🐺", "b": 1798565352758i64, "c": 4.35, "d": null }]);
                assert_eq!(json!(found), wanted);
                Ok(())
            })
            .unwrap();
    }

    #[test]
    fn takes_back_what_a_page_left_half_done() {
        let place = place("half");
        let journals = Journals::new(place.0.clone());
        let id = journals.open("journal.db", false).unwrap();
        let exec = |id, sql: &str| journals.with(id, |db| db.execute_batch(sql).map_err(say));
        exec(id, "PRAGMA journal_mode = WAL; CREATE TABLE t (a)").unwrap();
        exec(id, "BEGIN IMMEDIATE; INSERT INTO t VALUES (1)").unwrap();
        journals.close_all();
        assert!(exec(id, "COMMIT").is_err());
        let id = journals.open("journal.db", false).unwrap();
        exec(id, "BEGIN IMMEDIATE; COMMIT").unwrap();
        let found = journals
            .with(id, |db| rows(db, "SELECT count(*) AS n FROM t", vec![]))
            .unwrap();
        assert_eq!(json!(found), json!([{ "n": 0 }]));
    }

    #[test]
    fn stays_in_its_folder() {
        for name in ["", "../journal.db", "a/b", "a\\b", "C:x", ".hidden"] {
            assert!(plain(name).is_err(), "{name}");
        }
        assert_eq!(
            plain("before-restore.1a-2b.json"),
            Ok("before-restore.1a-2b.json")
        );
    }
}
